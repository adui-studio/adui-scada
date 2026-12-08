import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { spawnSync } from "node:child_process";
import { createSocket } from "node:dgram";
import process from "node:process";
import { test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { startFinsLabSimulator } from "../lab/fins-lab-simulator.mjs";
import {
  createFinsLabGatewayDriver,
  FINS_LAB_PORT,
} from "../src/drivers/fins-lab/fins-lab-driver.ts";

const SIGNAL = () => new AbortController().signal;
const REQUEST = "800002000100000200010101820064000001";
const SECOND = "800002000100000200020101820064000001";
const RESPONSE = "c00002000200000100010101000000d2";
const sample = (value) => ({
  tagId: "lab.fins.level",
  value,
  quality: "GOOD",
  sourceTimestamp: null,
});

async function bind(socket, port = 0) {
  await new Promise((resolve, reject) => {
    socket.once("error", reject);
    socket.bind(port, "127.0.0.1", () => {
      socket.off("error", reject);
      resolve(undefined);
    });
  });
}

function closeSocket(socket) {
  return new Promise((resolve) => socket.close(() => resolve(undefined)));
}

/** 真实回环报文夹具，不复用驱动的帧编码。 */
async function withFixture(handler, run) {
  const socket = createSocket("udp4");
  await bind(socket, FINS_LAB_PORT);
  let invalid = false;
  socket.on("message", (message, peer) => {
    if (message.toString("hex") !== REQUEST) {
      invalid = true;
      return;
    }
    handler((bytes) => socket.send(bytes, peer.port, "127.0.0.1"));
  });
  const driver = createFinsLabGatewayDriver("local");
  try {
    await run(driver);
    assert.equal(invalid, false);
  } finally {
    await Promise.all([driver.close(), closeSocket(socket)]);
  }
}

void test("FINS 只允许固定本机配置及合法生命周期", async () => {
  for (const profile of [undefined, null, "docker", "remote", { host: "127.0.0.1" }]) {
    assert.throws(() => createFinsLabGatewayDriver(profile), /配置无效/u);
  }
  const driver = createFinsLabGatewayDriver("local");
  await assert.rejects(() => driver.read(SIGNAL()), /读取状态无效/u);
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(() => driver.connect(controller.signal), /连接状态无效/u);
  await driver.close();
  await driver.close();
  await assert.rejects(() => driver.connect(SIGNAL()), /连接状态无效/u);
});

void test("FINS 真实 UDP 固定字读取及会话次数限制", { timeout: 5000 }, async () => {
  const simulator = await startFinsLabSimulator("normal");
  const driver = createFinsLabGatewayDriver("local");
  try {
    await driver.connect(SIGNAL());
    await assert.rejects(() => driver.connect(SIGNAL()), /连接状态无效/u);
    assert.deepEqual(await driver.read(SIGNAL()), [sample(21)]);
    assert.deepEqual(await driver.read(SIGNAL()), [sample(22)]);
    await assert.rejects(() => driver.read(SIGNAL()), /读取次数耗尽/u);
    assert.deepEqual(simulator.snapshot(), {
      reads: 2,
      rejected: 0,
      peerLocked: true,
      failed: false,
    });
  } finally {
    await Promise.all([driver.close(), simulator.close()]);
  }
  const next = await startFinsLabSimulator("normal");
  await next.close();
});

void test("FINS 模拟器拒绝非法入口且不接管冲突端口", { timeout: 5000 }, async () => {
  const entry = fileURLToPath(new URL("../lab/fins-lab-simulator.mjs", import.meta.url));
  for (const args of [[], ["--confirm-fins-lab", "remote"]]) {
    const result = spawnSync(process.execPath, [entry, ...args], {
      encoding: "utf8",
      timeout: 3000,
      windowsHide: true,
    });
    assert.equal(result.status, 1);
    assert.equal(result.stdout, "");
    assert.match(result.stderr, /模拟器启动或关闭失败/u);
  }
  const simulator = await startFinsLabSimulator("normal");
  const driver = createFinsLabGatewayDriver("local");
  try {
    await assert.rejects(() => startFinsLabSimulator("normal"), /固定端口绑定失败/u);
    await driver.connect(SIGNAL());
    assert.deepEqual(await driver.read(SIGNAL()), [sample(21)]);
  } finally {
    await Promise.all([driver.close(), simulator.close()]);
  }
});

void test("FINS 模拟器拒绝写入、其他地址、其他对端与超量请求", { timeout: 5000 }, async () => {
  const simulator = await startFinsLabSimulator("normal");
  const foreign = createSocket("udp4");
  const driver = createFinsLabGatewayDriver("local");
  let received = 0;
  foreign.on("message", () => {
    received += 1;
  });
  try {
    await bind(foreign);
    const sendRejected = async (bytes, count) => {
      await new Promise((resolve, reject) =>
        foreign.send(bytes, FINS_LAB_PORT, "127.0.0.1", (error) =>
          error ? reject(error) : resolve(undefined),
        ),
      );
      for (let attempt = 0; attempt < 100 && simulator.snapshot().rejected < count; attempt += 1)
        await delay(10);
      assert.equal(simulator.snapshot().rejected, count);
    };
    const write = Buffer.from(REQUEST, "hex");
    write[11] = 2;
    await sendRejected(write, 1);
    const other = Buffer.from(REQUEST, "hex");
    other[14] = 101;
    await sendRejected(other, 2);
    assert.equal(simulator.snapshot().reads, 0);
    await driver.connect(SIGNAL());
    assert.deepEqual(await driver.read(SIGNAL()), [sample(21)]);
    await sendRejected(Buffer.from(SECOND, "hex"), 3);
    assert.deepEqual(await driver.read(SIGNAL()), [sample(22)]);
    await sendRejected(Buffer.from(SECOND, "hex"), 4);
    assert.equal(simulator.snapshot().reads, 2);
    assert.equal(received, 0);
  } finally {
    await Promise.all([driver.close(), simulator.close(), closeSocket(foreign)]);
  }
  const next = await startFinsLabSimulator("normal");
  await next.close();
});

void test("FINS 第二次实际响应重放旧 SID 时拒绝交付", { timeout: 5000 }, async () => {
  const simulator = await startFinsLabSimulator("replay");
  const driver = createFinsLabGatewayDriver("local");
  try {
    await driver.connect(SIGNAL());
    assert.deepEqual(await driver.read(SIGNAL()), [sample(21)]);
    await assert.rejects(() => driver.read(SIGNAL()), /响应头、序号、长度或结束码无效/u);
    await assert.rejects(() => driver.connect(SIGNAL()), /连接状态无效/u);
    assert.equal(simulator.snapshot().reads, 2);
  } finally {
    await Promise.all([driver.close(), simulator.close()]);
  }
});

void test("FINS 拒绝错误方向、路由、SID、命令、结束码与数据报长度", { timeout: 5000 }, async () => {
  for (const offset of [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]) {
    const bytes = Buffer.from(RESPONSE, "hex");
    bytes[offset] ^= 1;
    await withFixture(
      (send) => send(bytes),
      async (driver) => {
        await driver.connect(SIGNAL());
        await assert.rejects(() => driver.read(SIGNAL()), /响应头、序号、长度或结束码无效/u);
        await assert.rejects(() => driver.read(SIGNAL()), /读取状态无效/u);
      },
    );
  }
  for (const body of [RESPONSE + "00", RESPONSE.slice(0, -2), "00"]) {
    await withFixture(
      (send) => send(Buffer.from(body, "hex")),
      async (driver) => {
        await driver.connect(SIGNAL());
        await assert.rejects(() => driver.read(SIGNAL()), /响应头、序号、长度或结束码无效/u);
      },
    );
  }
});

void test("FINS 拒绝越界数值且不接受拆分的数据报", { timeout: 5000 }, async () => {
  await withFixture(
    (send) => send(Buffer.from(RESPONSE.slice(0, -4) + "03e9", "hex")),
    async (driver) => {
      await driver.connect(SIGNAL());
      await assert.rejects(() => driver.read(SIGNAL()), /响应数值或读取状态无效/u);
    },
  );
  await withFixture(
    (send) => send(Buffer.from(RESPONSE.slice(0, 20), "hex")),
    async (driver) => {
      await driver.connect(SIGNAL());
      await assert.rejects(() => driver.read(SIGNAL()), /响应头、序号、长度或结束码无效/u);
    },
  );
});

void test("FINS 整次读取截止拒绝静默对端且不重试", { timeout: 5000 }, async () => {
  await withFixture(
    () => undefined,
    async (driver) => {
      await driver.connect(SIGNAL());
      await assert.rejects(() => driver.read(SIGNAL()), /操作超时/u);
      await assert.rejects(() => driver.connect(SIGNAL()), /连接状态无效/u);
    },
  );
});

void test("FINS 在途读取支持取消、主动关闭和并发拒绝", { timeout: 5000 }, async () => {
  for (const mode of ["abort", "close"]) {
    let received;
    const ready = new Promise((resolve) => {
      received = resolve;
    });
    await withFixture(
      () => received(undefined),
      async (driver) => {
        await driver.connect(SIGNAL());
        const controller = new AbortController();
        const reading = driver.read(controller.signal);
        const rejected = assert.rejects(reading, /操作已取消/u);
        await ready;
        await assert.rejects(() => driver.read(SIGNAL()), /读取状态无效/u);
        if (mode === "abort") controller.abort();
        else await driver.close();
        await rejected;
      },
    );
  }
});

void test("FINS 连接阶段立即取消或关闭可回收套接字", { timeout: 5000 }, async () => {
  for (const mode of ["abort", "close"]) {
    const driver = createFinsLabGatewayDriver("local");
    const controller = new AbortController();
    const connecting = driver.connect(controller.signal);
    const rejected = assert.rejects(connecting, /操作已取消|连接已取消/u);
    if (mode === "abort") controller.abort();
    else await driver.close();
    await rejected;
    await driver.close();
    await assert.rejects(() => driver.connect(SIGNAL()), /连接状态无效/u);
  }
});

for (const mode of ["normal", "replay"]) {
  void test(
    `共享 Host 联合 FINS 与两种既有协议采集及故障隔离：${mode}`,
    { timeout: 15000 },
    async () => {
      const { GatewayAcquisitionHost } = await import("../src/acquisition-host.ts");
      const { createGatewayAdapter } = await import("../src/adapter-registry.ts");
      const { getGatewayLabTemplate } = await import("../src/device-lab-templates.ts");
      const { TagDefinitionCatalog } = await import("../../../packages/core/src/tag-definition.ts");
      const simulator = await startFinsLabSimulator(mode);
      try {
        const inputs = ["fins-local-v1", "modbus-rtu-offline-v1", "sparkplug-offline-v1"].map(
          (id) => {
            const template = getGatewayLabTemplate(id);
            const batches = [];
            return {
              batches,
              definition: {
                sourceId: template.configuration.protocol,
                catalog: new TagDefinitionCatalog(template.tags),
                mappedTagIds: template.tags.map(({ tagId }) => tagId),
                schedule: {
                  intervalMs: 0,
                  operationTimeoutMs: 3000,
                  cancellationGraceMs: 250,
                  retryBaseMs: 5,
                  retryMaxMs: 20,
                  maxRetries: 0,
                  batchLimit: 2,
                },
                createDriver: () => createGatewayAdapter(template.configuration),
                emit: (batch) => {
                  batches.push(batch);
                },
              },
            };
          },
        );
        const host = new GatewayAcquisitionHost(
          inputs.map(({ definition }) => definition),
          3,
        );
        const results = await host.run();
        const sessions = new Set();
        for (const [index, { definition, batches }] of inputs.entries()) {
          const failed = mode === "replay" && definition.sourceId === "fins";
          assert.deepEqual(results[index], {
            sourceId: definition.sourceId,
            result: {
              code: failed ? "READ_FAILED" : "COMPLETED",
              cleanup: "CLOSED",
              quarantined: false,
              deliveredBatches: failed ? 1 : 2,
              retries: 0,
            },
          });
          assert.equal(batches.length, failed ? 1 : 2);
          const sessionId = batches[0].sessionId;
          assert.ok(sessionId.startsWith(definition.sourceId + "-"));
          assert.equal(sessions.has(sessionId), false);
          sessions.add(sessionId);
          for (const [offset, batch] of batches.entries()) {
            assert.deepEqual(batch, {
              contractVersion: 1,
              sessionId,
              batchSequence: offset + 1,
              kind: offset === 0 ? "snapshot" : "delta",
              samples: [
                {
                  tagId: definition.mappedTagIds[0],
                  value: 21 + offset,
                  quality: "GOOD",
                  sourceTimestamp: null,
                },
              ],
            });
          }
        }
        assert.equal(simulator.snapshot().reads, 2);
        assert.equal(simulator.snapshot().rejected, 0);
      } finally {
        await simulator.close();
      }
    },
  );
}
