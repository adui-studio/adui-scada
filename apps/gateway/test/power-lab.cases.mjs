import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { createServer } from "node:net";
import { test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import {
  createIec104LabGatewayDriver,
  IEC104_LAB_PORT,
} from "../src/drivers/power-lab/iec104-lab-driver.ts";
import {
  createIec61850LabGatewayDriver,
  createMmsLabRequest,
  readMmsLabResponse,
  respondMmsLabRequest,
} from "../src/drivers/power-lab/iec61850-mms-lab-driver.ts";

/** 独立模拟器只接受固定启动、读取和接收确认帧。 */
async function withSimulator(scenario, run) {
  const sockets = new Set();
  let reads = 0;
  let acks = 0;
  let invalid = false;
  let notify;
  const received = new Promise((resolve) => {
    notify = resolve;
  });
  const server = createServer((socket) => {
    sockets.add(socket);
    socket.on("error", () => undefined);
    socket.on("close", () => sockets.delete(socket));
    let pending = Buffer.alloc(0);
    let started = false;
    socket.on("data", (chunk) => {
      if (pending.length + chunk.length > 256) {
        invalid = true;
        socket.destroy();
        return;
      }
      pending = Buffer.concat([pending, chunk]);
      while (pending.length >= 2) {
        const size = pending[1] + 2;
        if (pending[0] !== 0x68 || (size !== 6 && size !== 15)) {
          invalid = true;
          socket.destroy();
          return;
        }
        if (pending.length < size) return;
        const frame = pending.subarray(0, size);
        pending = pending.subarray(size);
        try {
          if (!started) {
            assert.equal(frame.toString("hex"), "680407000000");
            started = true;
            socket.write(
              Buffer.from(scenario === "handshake" ? "680423000000" : "68040b000000", "hex"),
            );
          } else if (size === 6) {
            assert.equal(frame.subarray(0, 4).toString("hex"), "68040100");
            assert.equal(frame.readUInt16LE(4), (acks + 1) * 2);
            assert.equal(reads, acks + 1);
            acks += 1;
          } else {
            assert.equal(reads, acks);
            assert.equal(frame.readUInt16LE(2), reads * 2);
            assert.equal(frame.readUInt16LE(4), reads * 2);
            assert.equal(frame.subarray(6).toString("hex"), "660105000100010000");
            const response = Buffer.from("6812000002000d01050001000100000000cc4100", "hex");
            response.writeUInt16LE(reads * 2, 2);
            response.writeUInt16LE((reads + 1) * 2, 4);
            response.writeFloatLE(25.5 + reads, 15);
            reads += 1;
            notify();
            if (scenario === "silent") continue;
            if (scenario === "peer-close") {
              socket.destroy();
              return;
            }
            if (scenario === "sequence") response[2] ^= 2;
            if (scenario === "ack-sequence") response[4] ^= 2;
            if (scenario === "cause") response[8] = 3;
            if (scenario === "address") response[12] = 2;
            if (scenario === "type") response[6] = 9;
            if (scenario === "quality") response[19] = 0x80;
            if (scenario === "range") response.writeFloatLE(101, 15);
            if (scenario === "nan") response.writeFloatLE(Number.NaN, 15);
            if (scenario === "oversize") response[1] += 1;
            if (scenario === "fragment") {
              socket.write(response.subarray(0, 3));
              void delay(5).then(() => {
                if (!socket.destroyed) socket.write(response.subarray(3));
              });
            } else {
              socket.write(response);
            }
          }
        } catch {
          invalid = true;
          socket.destroy();
        }
      }
    });
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(IEC104_LAB_PORT, "127.0.0.1", resolve);
  });
  try {
    await run({
      received,
      readCount: () => reads,
      ackCount: () => acks,
      waitForAcks: async (count) => {
        for (let index = 0; index < 100 && acks < count; index += 1) await delay(5);
        assert.equal(acks, count);
      },
    });
    assert.equal(invalid, false, "模拟器不得接收非预期报文");
  } finally {
    for (const socket of sockets) socket.destroy();
    await new Promise((resolve) => server.close(resolve));
  }
}

void test("IEC 104 真实回环启动、分片读取与接收确认", { timeout: 5000 }, async () => {
  await withSimulator("fragment", async ({ readCount, waitForAcks }) => {
    const driver = createIec104LabGatewayDriver("local");
    const signal = new AbortController().signal;
    try {
      await driver.connect(signal);
      const first = await driver.read(signal);
      assert.deepEqual(first, [
        { tagId: "lab.iec104.level", value: 25.5, quality: "GOOD", sourceTimestamp: null },
      ]);
      assert.ok(Object.isFrozen(first));
      assert.ok(Object.isFrozen(first[0]));
      assert.equal((await driver.read(signal))[0].value, 26.5);
      await waitForAcks(2);
      assert.equal(readCount(), 2);
    } finally {
      await driver.close();
    }
    await driver.close();
    await assert.rejects(() => driver.read(signal), /读取状态无效/u);
  });
});

for (const scenario of [
  "sequence",
  "ack-sequence",
  "cause",
  "address",
  "type",
  "quality",
  "range",
  "nan",
  "oversize",
]) {
  void test(`IEC 104 拒绝异常响应：${scenario}`, { timeout: 5000 }, async () => {
    await withSimulator(scenario, async ({ ackCount }) => {
      const driver = createIec104LabGatewayDriver("local");
      const signal = new AbortController().signal;
      try {
        await driver.connect(signal);
        await assert.rejects(() => driver.read(signal), /响应/u);
        assert.equal(ackCount(), 0);
        await assert.rejects(() => driver.read(signal), /读取状态无效/u);
      } finally {
        await driver.close();
      }
    });
  });
}

void test("IEC 104 错误启动确认不得进入读取状态", { timeout: 5000 }, async () => {
  await withSimulator("handshake", async ({ readCount }) => {
    const driver = createIec104LabGatewayDriver("local");
    const signal = new AbortController().signal;
    try {
      await assert.rejects(() => driver.connect(signal), /启动确认无效/u);
      await assert.rejects(() => driver.read(signal), /读取状态无效/u);
      assert.equal(readCount(), 0);
    } finally {
      await driver.close();
    }
  });
});

for (const scenario of ["silent", "peer-close"]) {
  void test(`IEC 104 故障连接关闭：${scenario}`, { timeout: 5000 }, async () => {
    await withSimulator(scenario, async ({ ackCount }) => {
      const driver = createIec104LabGatewayDriver("local");
      const signal = new AbortController().signal;
      try {
        await driver.connect(signal);
        await assert.rejects(
          () => driver.read(signal),
          scenario === "silent" ? /操作超时/u : /连接已关闭/u,
        );
        assert.equal(ackCount(), 0);
        await assert.rejects(() => driver.read(signal), /读取状态无效/u);
      } finally {
        await driver.close();
      }
    });
  });
}

for (const action of ["abort", "close"]) {
  void test(`IEC 104 在途操作撤销与并发拒绝：${action}`, { timeout: 5000 }, async () => {
    await withSimulator("silent", async ({ received, readCount, ackCount }) => {
      const driver = createIec104LabGatewayDriver("local");
      const controller = new AbortController();
      try {
        await driver.connect(controller.signal);
        const rejected = assert.rejects(
          driver.read(controller.signal),
          action === "abort" ? /操作已取消/u : /连接已关闭/u,
        );
        await received;
        await assert.rejects(() => driver.read(controller.signal), /读取状态无效/u);
        if (action === "abort") controller.abort();
        else await driver.close();
        await rejected;
        assert.equal(readCount(), 1);
        assert.equal(ackCount(), 0);
        await assert.rejects(() => driver.connect(new AbortController().signal), /连接状态无效/u);
      } finally {
        await driver.close();
      }
    });
  });
}

void test("IEC 104 序号耗尽拒绝新读取且关闭", { timeout: 10000 }, async () => {
  await withSimulator("normal", async ({ readCount, waitForAcks }) => {
    const driver = createIec104LabGatewayDriver("local");
    const signal = new AbortController().signal;
    try {
      await driver.connect(signal);
      for (let index = 0; index < 64; index += 1) {
        assert.equal((await driver.read(signal))[0].value, 25.5 + index);
      }
      await waitForAcks(64);
      await assert.rejects(() => driver.read(signal), /会话序号耗尽/u);
      assert.equal(readCount(), 64);
      await assert.rejects(() => driver.read(signal), /读取状态无效/u);
    } finally {
      await driver.close();
    }
  });
});

void test("IEC 104 拒绝任意 profile 且未连接关闭不可复活", async () => {
  assert.throws(() => createIec104LabGatewayDriver("docker"), /配置无效/u);
  assert.throws(() => createIec104LabGatewayDriver({ host: "127.0.0.1" }), /配置无效/u);
  const driver = createIec104LabGatewayDriver("local");
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(() => driver.connect(controller.signal), /连接状态无效/u);
  await driver.close();
  await assert.rejects(() => driver.connect(new AbortController().signal), /连接状态无效/u);
});

/** 由独立 Python BER 拼接与 struct 浮点编码生成的固定金样。 */
const mmsRequest =
  "a033020101a42ea12ca02a3028a026a1241a064c41424c44301a1a4d4d585531244d5824412470687341246356616c246d61672466";
const mmsResponse = "a10e020101a409a10787050841cc0000";

void test("MMS 固定读请求与浮点响应逐字匹配独立金样", () => {
  assert.equal(createMmsLabRequest(1).toString("hex"), mmsRequest);
  assert.equal(
    respondMmsLabRequest(Buffer.from(mmsRequest, "hex"), 1, 25.5).toString("hex"),
    mmsResponse,
  );
  assert.equal(readMmsLabResponse(Buffer.from(mmsResponse, "hex"), 1), 25.5);
  const next = createMmsLabRequest(64);
  assert.equal(next[4], 64);
  assert.equal(readMmsLabResponse(respondMmsLabRequest(next, 64, 100), 64), 100);
});

for (const { name, hex } of [
  { name: "调用标识", hex: "a10e020102a409a10787050841cc0000" },
  { name: "服务类型", hex: "a10e020101a509a10787050841cc0000" },
  { name: "数据类型", hex: "a10e020101a409a10785050841cc0000" },
  { name: "指数宽度", hex: "a10e020101a409a10787050b41cc0000" },
  { name: "访问失败", hex: "a10a020101a405a103800103" },
  { name: "截断", hex: "a10e020101a409a10787050841cc00" },
  { name: "附加字节", hex: "a10e020101a409a10787050841cc000000" },
  { name: "长度字段", hex: "a10f020101a409a10787050841cc0000" },
]) {
  void test(`MMS 拒绝错误${name}`, () => {
    assert.throws(() => readMmsLabResponse(Buffer.from(hex, "hex"), 1), /调用标识或 PDU 无效/u);
  });
}

for (const { name, hex } of [
  { name: "非数", hex: "7fc00000" },
  { name: "无限值", hex: "7f800000" },
  { name: "负数", hex: "bf800000" },
  { name: "超量程", hex: "42ca0000" },
]) {
  void test(`MMS 拒绝${name}`, () => {
    assert.throws(
      () => readMmsLabResponse(Buffer.from("a10e020101a409a107870508" + hex, "hex"), 1),
      /响应数值无效/u,
    );
  });
}

void test("MMS 模拟器拒绝非固定对象、非只读服务和错误调用标识", () => {
  for (const offset of [4, 5, 52]) {
    const request = Buffer.from(mmsRequest, "hex");
    request[offset] ^= 1;
    assert.throws(() => respondMmsLabRequest(request, 1, 25.5), /只读请求无效/u);
  }
  for (const id of [0, 65, 1.5, Number.NaN]) {
    assert.throws(() => createMmsLabRequest(id), /调用标识无效/u);
  }
});

void test("IEC 61850 离线采样、调用标识上限及关闭", async () => {
  const driver = createIec61850LabGatewayDriver("offline");
  const signal = new AbortController().signal;
  try {
    await driver.connect(signal);
    for (let id = 1; id <= 64; id += 1) {
      const samples = await driver.read(signal);
      assert.deepEqual(samples, [
        { tagId: "lab.iec61850.current", value: 24.5 + id, quality: "GOOD", sourceTimestamp: null },
      ]);
      assert.ok(Object.isFrozen(samples));
      assert.ok(Object.isFrozen(samples[0]));
    }
    await assert.rejects(() => driver.read(signal), /调用标识耗尽/u);
    await assert.rejects(() => driver.read(signal), /读取状态无效/u);
  } finally {
    await driver.close();
  }
});

for (const action of ["abort", "close"]) {
  void test(`IEC 61850 离线并发拒绝及撤销：${action}`, async () => {
    const driver = createIec61850LabGatewayDriver("offline");
    const controller = new AbortController();
    try {
      await driver.connect(controller.signal);
      const rejected = assert.rejects(driver.read(controller.signal), /读取已取消/u);
      const concurrent = assert.rejects(() => driver.read(controller.signal), /读取状态无效/u);
      if (action === "abort") controller.abort();
      else await driver.close();
      await concurrent;
      await rejected;
      await assert.rejects(() => driver.connect(new AbortController().signal), /连接状态无效/u);
    } finally {
      await driver.close();
    }
  });
}

void test("IEC 61850 仅允许离线 profile，不开放网络地址", async () => {
  assert.throws(() => createIec61850LabGatewayDriver("local"), /配置无效/u);
  assert.throws(() => createIec61850LabGatewayDriver({ host: "127.0.0.1" }), /配置无效/u);
  const driver = createIec61850LabGatewayDriver("offline");
  await driver.close();
  await assert.rejects(() => driver.connect(new AbortController().signal), /连接状态无效/u);
});
