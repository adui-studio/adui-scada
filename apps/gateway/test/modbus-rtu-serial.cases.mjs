import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import process from "node:process";
import { test } from "node:test";
import { createSyntheticGatewayCatalog } from "../../../packages/core/src/gateway-lab-catalog.ts";
import { GatewayAcquisitionHost } from "../src/acquisition-host.ts";
import { SyntheticGatewayDriver } from "../src/synthetic-driver.ts";
import { createPeripheralLabCatalog } from "../src/drivers/peripheral-lab/peripheral-lab-catalog.ts";
import { readRtuSerialResponse } from "../src/drivers/peripheral-lab/modbus-rtu-wire.ts";
import { createModbusRtuSerialGatewayDriver } from "../src/drivers/modbus-rtu/modbus-rtu-serial-driver.ts";
import {
  loadNativeSerialPortBinding,
  readSerialPortBytes,
  resolveModbusRtuSerialPortPath,
} from "../src/drivers/modbus-rtu/serialport-binding.ts";

const TEST_PORT_PATH = process.platform === "win32" ? "COM10" : "/dev/ttyUSB0";

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((done, fail) => {
    resolve = done;
    reject = fail;
  });
  return { promise, resolve, reject };
}

class FakePort {
  constructor({ response, chunkSize = 7, closeError = false } = {}) {
    this.isOpen = true;
    this.response = response;
    this.chunkSize = chunkSize;
    this.closeError = closeError;
    this.queue = Buffer.alloc(0);
    this.waiters = [];
    this.writes = [];
    this.closeCalls = 0;
    this.flushCalls = 0;
  }

  enqueue(buffer) {
    this.queue = Buffer.concat([this.queue, buffer]);
    this.pump();
  }

  pump() {
    while (this.waiters.length > 0 && this.queue.length > 0) {
      const waiter = this.waiters.shift();
      const count = Math.min(waiter.length, this.chunkSize, this.queue.length);
      this.queue.copy(waiter.buffer, waiter.offset, 0, count);
      this.queue = this.queue.subarray(count);
      waiter.resolve({ buffer: waiter.buffer, bytesRead: count });
    }
  }

  async read(buffer, offset, length) {
    if (!this.isOpen) throw new Error("closed");
    if (this.queue.length > 0) {
      const count = Math.min(length, this.chunkSize, this.queue.length);
      this.queue.copy(buffer, offset, 0, count);
      this.queue = this.queue.subarray(count);
      return { buffer, bytesRead: count };
    }
    return new Promise((resolve, reject) => {
      this.waiters.push({ buffer, offset, length, resolve, reject });
    });
  }

  async write(buffer) {
    if (!this.isOpen) throw new Error("closed");
    this.writes.push(Buffer.from(buffer));
    if (this.response) this.enqueue(this.response(this.writes.length));
  }

  async drain() {}

  async flush() {
    this.flushCalls += 1;
    this.queue = Buffer.alloc(0);
  }

  async close() {
    this.closeCalls += 1;
    if (this.closeError) throw new Error("close failed");
    this.isOpen = false;
    for (const waiter of this.waiters.splice(0)) waiter.reject(new Error("closed"));
  }
}

class FakeBinding {
  constructor(port, openGate) {
    this.port = port;
    this.openGate = openGate;
    this.options = [];
    this.openCalls = 0;
  }

  async open(options) {
    this.openCalls += 1;
    this.options.push(options);
    if (this.openGate) return this.openGate.promise;
    return this.port;
  }
}

function frame(bodyValues) {
  const body = Buffer.from(bodyValues);
  let crc = 0xffff;
  for (const byte of body) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ ((crc & 1) === 1 ? 0xa001 : 0);
  }
  return Buffer.concat([body, Buffer.from([crc & 255, crc >>> 8])]);
}

function normalResponse(raw = 250) {
  return frame([1, 4, 2, (raw >> 8) & 255, raw & 255]);
}

function driverFor(port, options = {}) {
  const binding = new FakeBinding(port, options.openGate);
  return {
    binding,
    driver: createModbusRtuSerialGatewayDriver(TEST_PORT_PATH, () => binding),
  };
}

function schedule(batchLimit, operationTimeoutMs = 1000, cancellationGraceMs = 200) {
  return {
    intervalMs: 0,
    operationTimeoutMs,
    cancellationGraceMs,
    retryBaseMs: 5,
    retryMaxMs: 20,
    maxRetries: 0,
    batchLimit,
  };
}

void test(
  "固定 SerialPort 原生绑定只加载底层 API，不枚举或打开设备",
  { skip: process.platform !== "win32" && process.platform !== "linux" },
  () => {
    const binding = loadNativeSerialPortBinding();
    assert.equal(typeof binding.open, "function");
  },
);

void test("Windows 与 Linux 串口路径只接受固定设备命名", () => {
  assert.equal(resolveModbusRtuSerialPortPath("COM10", "win32"), "COM10");
  assert.equal(resolveModbusRtuSerialPortPath("COM256", "win32"), "COM256");
  assert.equal(resolveModbusRtuSerialPortPath("/dev/ttyUSB0", "linux"), "/dev/ttyUSB0");
  for (const [value, platform] of [
    ["COM0", "win32"],
    ["COM257", "win32"],
    ["COM10\\\\..", "win32"],
    ["/dev/../etc/passwd", "linux"],
    ["/dev/ttyS9999", "linux"],
    ["/dev/ttyUSB0", "darwin"],
    ["", "linux"],
    [" COM1", "win32"],
  ]) {
    assert.throws(() => resolveModbusRtuSerialPortPath(value, platform));
  }
});

void test("串口读取只接受有进展且未越界的底层字节数", async () => {
  const signal = new AbortController().signal;
  await assert.rejects(
    () =>
      readSerialPortBytes(
        { read: async (buffer) => ({ buffer, bytesRead: 0 }) },
        1,
        signal,
      ),
    /接收字节数无效/u,
  );
  await assert.rejects(
    () =>
      readSerialPortBytes(
        { read: async (buffer) => ({ buffer, bytesRead: 2 }) },
        1,
        signal,
      ),
    /接收字节数无效/u,
  );
  await assert.rejects(
    () =>
      readSerialPortBytes(
        { read: async (buffer) => ({ buffer: Buffer.from(buffer), bytesRead: 1 }) },
        1,
        signal,
      ),
    /接收字节数无效/u,
  );
  await assert.rejects(
    () => readSerialPortBytes({ read: async () => ({ buffer: Buffer.alloc(1), bytesRead: 1 }) }, 257, signal),
    /读取长度超出限制/u,
  );
});

void test("异常响应 CRC 无效或异常功能码不生成正常采样", () => {
  assert.throws(
    () => readRtuSerialResponse(Buffer.from("018402c2c0", "hex")),
    /串口响应 CRC 无效/u,
  );
  const wrongException = frame([1, 0x83, 2]);
  assert.throws(
    () => readRtuSerialResponse(wrongException),
    /异常响应功能码无效/u,
  );
});

void test("固定 19200 8E1 独占串口分片读取并输出 RTU Tag", async () => {
  const port = new FakePort({ response: () => normalResponse(250), chunkSize: 1 });
  const { driver, binding } = driverFor(port);
  const signal = new AbortController().signal;
  await driver.connect(signal);
  const samples = await driver.read(signal);
  assert.deepEqual(samples, [
    { tagId: "lab.modbus-rtu.level", value: 25, quality: "GOOD", sourceTimestamp: null },
  ]);
  assert.ok(Object.isFrozen(samples));
  assert.ok(Object.isFrozen(samples[0]));
  assert.equal(port.writes.length, 1);
  assert.equal(port.writes[0].toString("hex"), "01040000000131ca");
  assert.deepEqual(binding.options[0], {
    path: TEST_PORT_PATH,
    baudRate: 19200,
    dataBits: 8,
    parity: "even",
    stopBits: 1,
    lock: true,
    rtscts: false,
    xon: false,
    xoff: false,
    xany: false,
    hupcl: false,
  });
  assert.equal(port.flushCalls, 1);
  await driver.close();
  await driver.close();
  assert.equal(port.closeCalls, 1);
});

void test("五字节异常响应先校验 CRC 再拒绝，不生成 GOOD 样本", async () => {
  const exception = Buffer.from("018402c2c1", "hex");
  assert.throws(() => readRtuSerialResponse(exception), /设备返回异常响应/u);
  const port = new FakePort({ response: () => exception, chunkSize: 2 });
  const { driver } = driverFor(port);
  const signal = new AbortController().signal;
  await driver.connect(signal);
  await assert.rejects(() => driver.read(signal), /设备返回异常响应/u);
  assert.equal(port.closeCalls, 1);
  await assert.rejects(() => driver.read(signal), /读取状态无效/u);
});

void test("CRC、站号、功能码、字节数和量程错误均拒绝样本并关闭串口", async () => {
  const invalid = [
    Buffer.from("01040200fa3972", "hex"),
    frame([2, 4, 2, 0, 250]),
    frame([1, 3, 2, 0, 250]),
    frame([1, 4, 3, 0, 250]),
    normalResponse(1001),
  ];
  for (const response of invalid) {
    const port = new FakePort({ response: () => response, chunkSize: 2 });
    const { driver } = driverFor(port);
    const signal = new AbortController().signal;
    await driver.connect(signal);
    await assert.rejects(() => driver.read(signal));
    assert.equal(port.closeCalls, 1);
  }
});

void test("多余字节在下一次请求前清理，不污染后续固定响应", async () => {
  const port = new FakePort({
    response: () => Buffer.concat([normalResponse(250), Buffer.from([0xff])]),
    chunkSize: 2,
  });
  const { driver } = driverFor(port);
  const signal = new AbortController().signal;
  await driver.connect(signal);
  assert.equal((await driver.read(signal))[0]?.value, 25);
  assert.equal((await driver.read(signal))[0]?.value, 25);
  assert.equal(port.flushCalls, 2);
  assert.equal(port.writes.length, 2);
  await driver.close();
});

void test("读取开始前已取消也必须关闭已打开的串口", async () => {
  const port = new FakePort({ response: () => normalResponse() });
  const { driver } = driverFor(port);
  await driver.connect(new AbortController().signal);
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(() => driver.read(controller.signal), /读取已取消/u);
  assert.equal(port.closeCalls, 1);
  assert.equal(port.isOpen, false);
});

void test("读取取消会关闭句柄并拒绝迟到数据", async () => {
  const port = new FakePort({ chunkSize: 1 });
  const { driver } = driverFor(port);
  const controller = new AbortController();
  await driver.connect(controller.signal);
  const pending = driver.read(controller.signal);
  await new Promise((resolve) => setImmediate(resolve));
  controller.abort();
  await assert.rejects(pending, /读取已取消/u);
  assert.equal(port.closeCalls, 1);
  port.enqueue(normalResponse(260));
  await assert.rejects(() => driver.read(new AbortController().signal), /读取状态无效/u);
});

void test("打开阶段取消会等待晚到句柄并实际关闭", async () => {
  const gate = deferred();
  const port = new FakePort();
  const binding = new FakeBinding(port, gate);
  const driver = createModbusRtuSerialGatewayDriver(TEST_PORT_PATH, () => binding);
  const controller = new AbortController();
  const connecting = driver.connect(controller.signal);
  await new Promise((resolve) => setImmediate(resolve));
  controller.abort();
  gate.resolve(port);
  await assert.rejects(connecting);
  assert.equal(port.closeCalls, 1);
  await driver.close();
});

void test("Runner 打开超时先隔离来源，晚到句柄仍必须关闭", async () => {
  const gate = deferred();
  const port = new FakePort();
  const binding = new FakeBinding(port, gate);
  const driver = createModbusRtuSerialGatewayDriver(TEST_PORT_PATH, () => binding);
  const catalog = createPeripheralLabCatalog("modbus-rtu");
  const host = new GatewayAcquisitionHost(
    [
      {
        sourceId: "rtu-late-open",
        catalog,
        mappedTagIds: catalog.snapshot().map((tag) => tag.tagId),
        schedule: schedule(1, 20, 10),
        createDriver: () => driver,
        emit: async () => {
          throw new Error("打开超时不得交付样本");
        },
      },
    ],
    1,
  );
  const results = await host.run();
  assert.equal(results[0]?.result.code, "CONNECT_TIMEOUT");
  assert.equal(results[0]?.result.cleanup, "SKIPPED_PENDING");
  assert.equal(results[0]?.result.quarantined, true);
  assert.equal(results[0]?.result.deliveredBatches, 0);
  assert.equal(binding.openCalls, 1);
  gate.resolve(port);
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.equal(port.closeCalls, 1);
  assert.equal(port.isOpen, false);
});

void test("底层关闭失败必须向 Host 暴露且不得假报回收成功", async () => {
  const port = new FakePort({ response: () => normalResponse(), closeError: true });
  const { driver } = driverFor(port);
  const signal = new AbortController().signal;
  await driver.connect(signal);
  await driver.read(signal);
  await assert.rejects(() => driver.close());
  await assert.rejects(() => driver.close());
  assert.equal(port.closeCalls, 1);
});

void test("并发读取拒绝且失败后同一驱动不能复活", async () => {
  const port = new FakePort({ chunkSize: 1 });
  const { driver } = driverFor(port);
  const controller = new AbortController();
  await driver.connect(controller.signal);
  const pending = driver.read(controller.signal);
  await assert.rejects(() => driver.read(controller.signal), /读取状态无效/u);
  controller.abort();
  await assert.rejects(pending);
  await assert.rejects(() => driver.connect(new AbortController().signal), /连接状态无效/u);
});

void test("生产环境禁止创建本机串口驱动且不加载原生绑定", () => {
  const previous = process.env.NODE_ENV;
  let loaded = false;
  try {
    process.env.NODE_ENV = "production";
    assert.throws(
      () =>
        createModbusRtuSerialGatewayDriver(TEST_PORT_PATH, () => {
          loaded = true;
          throw new Error("不应加载原生绑定");
        }),
      /生产环境/u,
    );
    assert.equal(loaded, false);
  } finally {
    if (previous === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previous;
  }
});

void test("未连接即关闭不会加载原生绑定且不能再次连接", async () => {
  let loaded = 0;
  const driver = createModbusRtuSerialGatewayDriver(TEST_PORT_PATH, () => {
    loaded += 1;
    throw new Error("must not load");
  });
  await driver.close();
  assert.equal(loaded, 0);
  await assert.rejects(() => driver.connect(new AbortController().signal), /连接状态无效/u);
});

void test("真实串口驱动通过共享 Host 输出连续 snapshot 与 delta", async () => {
  const port = new FakePort({ response: (count) => normalResponse(240 + count * 10), chunkSize: 3 });
  const { driver, binding } = driverFor(port);
  const catalog = createPeripheralLabCatalog("modbus-rtu");
  const batches = [];
  const host = new GatewayAcquisitionHost(
    [
      {
        sourceId: "rtu-serial",
        catalog,
        mappedTagIds: catalog.snapshot().map((tag) => tag.tagId),
        schedule: schedule(2),
        createDriver: () => driver,
        emit: async (batch) => batches.push(batch),
      },
    ],
    1,
  );
  const results = await host.run();
  assert.equal(results[0]?.result.code, "COMPLETED");
  assert.equal(results[0]?.result.cleanup, "CLOSED");
  assert.equal(results[0]?.result.quarantined, false);
  assert.equal(results[0]?.result.retries, 0);
  assert.deepEqual(
    batches.map((batch) => [batch.batchSequence, batch.kind, batch.samples[0]?.value]),
    [
      [1, "snapshot", 25],
      [2, "delta", 26],
    ],
  );
  assert.equal(binding.openCalls, 1);
  assert.equal(port.closeCalls, 1);
});

void test("串口无响应超时后关闭资源且不交付旧值", async () => {
  const port = new FakePort();
  const { driver } = driverFor(port);
  const catalog = createPeripheralLabCatalog("modbus-rtu");
  const batches = [];
  const host = new GatewayAcquisitionHost(
    [
      {
        sourceId: "rtu-timeout",
        catalog,
        mappedTagIds: catalog.snapshot().map((tag) => tag.tagId),
        schedule: schedule(1, 20, 200),
        createDriver: () => driver,
        emit: async (batch) => batches.push(batch),
      },
    ],
    1,
  );
  const results = await host.run();
  assert.equal(results[0]?.result.code, "READ_TIMEOUT");
  assert.equal(results[0]?.result.cleanup, "CLOSED");
  assert.equal(results[0]?.result.quarantined, false);
  assert.equal(results[0]?.result.deliveredBatches, 0);
  assert.equal(results[0]?.result.retries, 0);
  assert.equal(batches.length, 0);
  assert.equal(port.closeCalls, 1);
});

void test("RTU 串口失败来源不影响共享 Host 内其他来源完成", async () => {
  const badPort = new FakePort({ response: () => Buffer.from("01040200fa3972", "hex") });
  const { driver: badDriver, binding } = driverFor(badPort);
  const rtuCatalog = createPeripheralLabCatalog("modbus-rtu");
  const syntheticCatalog = createSyntheticGatewayCatalog();
  const goodBatches = [];
  const host = new GatewayAcquisitionHost(
    [
      {
        sourceId: "rtu-failure",
        catalog: rtuCatalog,
        mappedTagIds: rtuCatalog.snapshot().map((tag) => tag.tagId),
        schedule: schedule(1),
        createDriver: () => badDriver,
        emit: async () => {
          throw new Error("不应交付 RTU 失败样本");
        },
      },
      {
        sourceId: "synthetic-good",
        catalog: syntheticCatalog,
        mappedTagIds: syntheticCatalog.snapshot().map((tag) => tag.tagId),
        schedule: schedule(1),
        createDriver: () => new SyntheticGatewayDriver(),
        emit: async (batch) => goodBatches.push(batch),
      },
    ],
    2,
  );
  const results = await host.run();
  assert.equal(results[0]?.result.code, "READ_FAILED");
  assert.equal(results[0]?.result.cleanup, "CLOSED");
  assert.equal(results[0]?.result.deliveredBatches, 0);
  assert.equal(results[0]?.result.retries, 0);
  assert.equal(results[1]?.result.code, "COMPLETED");
  assert.equal(results[1]?.result.cleanup, "CLOSED");
  assert.equal(goodBatches.length, 1);
  assert.equal(binding.openCalls, 1);
  assert.equal(badPort.closeCalls, 1);
});
