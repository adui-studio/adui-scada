import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { createSocket } from "node:dgram";
import { createServer } from "node:net";
import { test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import {
  BACNET_LAB_PORT,
  createTelemetryLabGatewayDriver,
  DNP3_LAB_PORT,
} from "../src/drivers/telemetry-lab/telemetry-lab-driver.ts";

const dnpRequests = [
  "05640dc4010000042d37c0c0011e010000003e07",
  "05640dc4010000042d37c1c1011e010000004e4e",
  "05640dc4010000042d37c2c2011e01000000de95",
  "05640dc4010000042d37c3c3011e01000000aedc",
  "05640dc4010000042d37c4c4011e01000000876f",
  "05640dc4010000042d37c5c5011e01000000f726",
  "05640dc4010000042d37c6c6011e0100000067fd",
  "05640dc4010000042d37c7c7011e0100000017b4",
  "05640dc4010000042d37c8c8011e010000004cd6",
  "05640dc4010000042d37c9c9011e010000003c9f",
  "05640dc4010000042d37caca011e01000000ac44",
  "05640dc4010000042d37cbcb011e01000000dc0d",
  "05640dc4010000042d37cccc011e01000000f5be",
  "05640dc4010000042d37cdcd011e0100000085f7",
  "05640dc4010000042d37cece011e01000000152c",
  "05640dc4010000042d37cfcf011e010000006565",
];
const dnpResponses = [
  "05641444000401009dd7c0c08100001e0100000001fa0000006732",
  "05641444000401009dd7c1c18100001e01000000015e010000f7a8",
  "05641444000401009dd7c2c28100001e01000000015e010000cf59",
  "05641444000401009dd7c3c38100001e01000000015e0100002709",
  "05641444000401009dd7c4c48100001e01000000015e010000c6f6",
  "05641444000401009dd7c5c58100001e01000000015e0100002ea6",
  "05641444000401009dd7c6c68100001e01000000015e0100001657",
  "05641444000401009dd7c7c78100001e01000000015e010000fe07",
  "05641444000401009dd7c8c88100001e01000000015e010000ade5",
  "05641444000401009dd7c9c98100001e01000000015e01000045b5",
  "05641444000401009dd7caca8100001e01000000015e0100007d44",
  "05641444000401009dd7cbcb8100001e01000000015e0100009514",
  "05641444000401009dd7cccc8100001e01000000015e01000074eb",
  "05641444000401009dd7cdcd8100001e01000000015e0100009cbb",
  "05641444000401009dd7cece8100001e01000000015e010000a44a",
  "05641444000401009dd7cfcf8100001e01000000015e0100004c1a",
];
const dnpInvalid = Object.freeze({
  identity: "05641444000401009dd7c1c18100001e0100000001fa0000008f62",
  status: "05641444000401009dd7c0c08101001e0100000001fa00000080de",
  quality: "05641444000401009dd7c0c08100001e0100000002fa0000006d57",
  range: "05641444000401009dd7c0c08100001e0100000001e9030000c9b5",
  address: "05641444000402003667c0c08100001e0100000001fa0000006732",
});

/** 独立固定报文夹具，不导入驱动编码器。 */
function reply(protocol, scenario, request, sequence) {
  if (protocol === "dnp3") {
    assert.equal(request.toString("hex"), dnpRequests[sequence]);
    const response = Buffer.from(dnpInvalid[scenario] ?? dnpResponses[sequence], "hex");
    if (scenario === "crc") response[25] ^= 1;
    if (scenario === "header-crc") response[8] ^= 1;
    return response;
  }
  const expected = Buffer.from("810a001101040002000c0c000000011955", "hex");
  expected[8] = sequence;
  assert.deepEqual(request, expected);
  const response = Buffer.from("810a0017010030000c0c0000000119553e44000000003f", "hex");
  response[7] = sequence;
  response.writeFloatBE(sequence === 0 ? 25 : 35, 18);
  if (scenario === "identity") response[7] ^= 1;
  if (scenario === "status") response[6] = 0x50;
  if (scenario === "address") response[13] ^= 1;
  if (scenario === "range") response.writeFloatBE(101, 18);
  if (scenario === "nan") response.writeFloatBE(Number.NaN, 18);
  if (scenario === "length") response[3] ^= 1;
  return response;
}

async function withSimulator(protocol, scenario, run) {
  const sockets = new Set();
  let requests = 0;
  let invalid = false;
  let notify;
  const received = new Promise((resolve) => {
    notify = resolve;
  });
  function handle(request, send) {
    try {
      const response = reply(protocol, scenario, request, requests);
      requests += 1;
      notify();
      if (scenario === "silent") return;
      if (scenario === "oversize") {
        send(Buffer.concat([response, Buffer.from([0])]));
        return;
      }
      if (scenario === "fragment" && protocol === "dnp3") {
        send(response.subarray(0, 3));
        void delay(10).then(() => send(response.subarray(3)));
        return;
      }
      send(response);
    } catch {
      invalid = true;
    }
  }
  const tcp =
    protocol === "dnp3"
      ? createServer((socket) => {
          sockets.add(socket);
          socket.on("error", () => undefined);
          socket.on("close", () => sockets.delete(socket));
          let buffered = Buffer.alloc(0);
          socket.on("data", (chunk) => {
            if (buffered.length + chunk.length > 20) {
              invalid = true;
              socket.destroy();
              return;
            }
            buffered = Buffer.concat([buffered, chunk]);
            if (buffered.length === 20) {
              handle(buffered, (response) => {
                if (!socket.destroyed) socket.write(response);
              });
              buffered = Buffer.alloc(0);
            }
          });
        })
      : undefined;
  const udp = protocol === "bacnet" ? createSocket("udp4") : undefined;
  udp?.on("message", (request, peer) => {
    handle(request, (response) => udp.send(response, peer.port, peer.address));
  });
  await new Promise((resolve, reject) => {
    if (tcp) {
      tcp.once("error", reject);
      tcp.listen(DNP3_LAB_PORT, "127.0.0.1", resolve);
    } else {
      udp.once("error", reject);
      udp.bind(BACNET_LAB_PORT, "127.0.0.1", resolve);
    }
  });
  try {
    await run({ received, requestCount: () => requests });
    assert.equal(invalid, false, "模拟器不得收到非固定只读请求");
  } finally {
    for (const socket of sockets) socket.destroy();
    await new Promise((resolve) => {
      if (tcp) tcp.close(resolve);
      else udp.close(resolve);
    });
  }
}

for (const protocol of ["dnp3", "bacnet"]) {
  void test(`${protocol} 固定回环只读连续采样`, async () => {
    await withSimulator(protocol, "fragment", async ({ requestCount }) => {
      const driver = createTelemetryLabGatewayDriver(protocol, "local");
      const signal = new AbortController().signal;
      try {
        await driver.connect(signal);
        const first = await driver.read(signal);
        const second = await driver.read(signal);
        assert.deepEqual(first, [
          { tagId: `lab.${protocol}.level`, value: 25, quality: "GOOD", sourceTimestamp: null },
        ]);
        assert.equal(second[0].value, 35);
        assert.equal(requestCount(), 2);
        assert.ok(Object.isFrozen(first));
        assert.ok(Object.isFrozen(first[0]));
      } finally {
        await driver.close();
      }
      await driver.close();
      await assert.rejects(() => driver.read(signal), /读取状态无效/u);
    });
  });
  const scenarios =
    protocol === "dnp3"
      ? ["identity", "status", "quality", "range", "address", "crc", "header-crc", "oversize"]
      : ["identity", "status", "range", "address", "nan", "length", "oversize"];
  for (const scenario of scenarios) {
    void test(`${protocol} 拒绝异常响应：${scenario}`, async () => {
      await withSimulator(protocol, scenario, async ({ requestCount }) => {
        const driver = createTelemetryLabGatewayDriver(protocol, "local");
        const signal = new AbortController().signal;
        try {
          await driver.connect(signal);
          await assert.rejects(() => driver.read(signal), /响应/u);
          assert.equal(requestCount(), 1);
          await assert.rejects(() => driver.read(signal), /读取状态无效/u);
        } finally {
          await driver.close();
        }
      });
    });
  }
  void test(`${protocol} 静默响应超时后永久关闭`, async () => {
    await withSimulator(protocol, "silent", async () => {
      const driver = createTelemetryLabGatewayDriver(protocol, "local");
      const signal = new AbortController().signal;
      try {
        await driver.connect(signal);
        await assert.rejects(() => driver.read(signal), /操作超时/u);
        await assert.rejects(() => driver.read(signal), /读取状态无效/u);
      } finally {
        await driver.close();
      }
    });
  });
  void test(`${protocol} 并发读取拒绝及取消在途操作`, async () => {
    await withSimulator(protocol, "silent", async ({ received, requestCount }) => {
      const driver = createTelemetryLabGatewayDriver(protocol, "local");
      const controller = new AbortController();
      try {
        await driver.connect(controller.signal);
        const rejected = assert.rejects(driver.read(controller.signal), /已取消/u);
        await received;
        await assert.rejects(() => driver.read(controller.signal), /读取状态无效/u);
        controller.abort();
        await rejected;
        assert.equal(requestCount(), 1);
        await assert.rejects(() => driver.connect(new AbortController().signal), /连接状态无效/u);
      } finally {
        await driver.close();
      }
    });
  });
  void test(`${protocol} 主动关闭终止在途读取`, async () => {
    await withSimulator(protocol, "silent", async ({ received }) => {
      const driver = createTelemetryLabGatewayDriver(protocol, "local");
      const signal = new AbortController().signal;
      try {
        await driver.connect(signal);
        const rejected = assert.rejects(driver.read(signal), /连接已关闭/u);
        await received;
        await driver.close();
        await rejected;
        await assert.rejects(() => driver.read(signal), /读取状态无效/u);
      } finally {
        await driver.close();
      }
    });
  });
  void test(`${protocol} 会话序号耗尽后拒绝复用并关闭`, async () => {
    await withSimulator(protocol, "exhaustion", async ({ requestCount }) => {
      const driver = createTelemetryLabGatewayDriver(protocol, "local");
      const signal = new AbortController().signal;
      const limit = protocol === "dnp3" ? 16 : 256;
      try {
        await driver.connect(signal);
        for (let index = 0; index < limit; index += 1) {
          const samples = await driver.read(signal);
          assert.equal(samples[0].value, index === 0 ? 25 : 35);
        }
        await assert.rejects(() => driver.read(signal), /会话序号耗尽/u);
        assert.equal(requestCount(), limit);
        await assert.rejects(() => driver.read(signal), /读取状态无效/u);
      } finally {
        await driver.close();
      }
    });
  });
  void test(`${protocol} 未连接关闭和预取消不得打开新会话`, async () => {
    const driver = createTelemetryLabGatewayDriver(protocol, "local");
    const controller = new AbortController();
    controller.abort();
    await assert.rejects(() => driver.connect(controller.signal), /连接状态无效/u);
    await driver.close();
    await driver.close();
    await assert.rejects(() => driver.connect(new AbortController().signal), /连接状态无效/u);
    assert.throws(() => createTelemetryLabGatewayDriver(protocol, "docker"), /配置无效/u);
    assert.throws(
      () => createTelemetryLabGatewayDriver(protocol, { host: "127.0.0.1" }),
      /配置无效/u,
    );
  });
}
void test("未知协议不得创建实验驱动", () => {
  assert.throws(() => createTelemetryLabGatewayDriver("unknown", "local"), /配置无效/u);
});
