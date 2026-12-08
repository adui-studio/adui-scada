import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { spawnSync } from "node:child_process";
import { createConnection, createServer } from "node:net";
import process from "node:process";
import { test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { startAdsLabSimulator } from "../lab/ads-lab-simulator.mjs";
import { createAdsLabGatewayDriver, ADS_LAB_PORT } from "../src/drivers/ads-lab/ads-lab-driver.ts";

const SIGNAL = () => new AbortController().signal;
const REQUEST = "00002c0000007f000001010120037f00000101023075020004000c0000000000000001000000204000006400000002000000";
const RESPONSE = "00002a0000007f000001010230757f00000101012003020005000a00000000000000010000000000000002000000d200";
const sample = (value) => ({ tagId: "lab.ads.level", value, quality: "GOOD", sourceTimestamp: null });

/** 使用独立固定报文夹具验证真实 TCP 传输，并回收所有监听及连接。 */
async function withFixture(handler, run) {
  const sockets = new Set();
  const server = createServer((socket) => {
    sockets.add(socket);
    socket.on("error", () => undefined);
    socket.once("close", () => sockets.delete(socket));
    let pending = Buffer.alloc(0);
    socket.on("data", (chunk) => {
      if (pending.length + chunk.length > 50) {
        socket.destroy();
        return;
      }
      pending = Buffer.concat([pending, chunk]);
      if (pending.length < 50) return;
      if (pending.toString("hex") !== REQUEST) {
        socket.destroy();
        return;
      }
      pending = Buffer.alloc(0);
      handler(socket);
    });
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(ADS_LAB_PORT, "127.0.0.1", () => resolve(undefined));
  });
  const driver = createAdsLabGatewayDriver("local");
  try {
    await run(driver);
  } finally {
    await driver.close();
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve(undefined)));
      for (const socket of sockets) socket.destroy();
    });
  }
}

void test("ADS 驱动只允许固定本机配置，关闭前后拒绝非法生命周期", async () => {
  for (const profile of [undefined, null, "docker", "remote", { host: "127.0.0.1" }]) {
    assert.throws(() => createAdsLabGatewayDriver(profile), /配置无效/u);
  }
  const driver = createAdsLabGatewayDriver("local");
  await assert.rejects(() => driver.read(SIGNAL()), /读取状态无效/u);
  const stop = new AbortController();
  stop.abort();
  await assert.rejects(() => driver.connect(stop.signal), /连接状态无效/u);
  await driver.close();
  await driver.close();
  await assert.rejects(() => driver.connect(SIGNAL()), /连接状态无效/u);
});

void test("ADS 实际模拟器完成两次固定存储字读取并限制会话预算", { timeout: 5000 }, async () => {
  const simulator = await startAdsLabSimulator("normal");
  const driver = createAdsLabGatewayDriver("local");
  try {
    await driver.connect(SIGNAL());
    await assert.rejects(() => driver.connect(SIGNAL()), /连接状态无效/u);
    assert.deepEqual(await driver.read(SIGNAL()), [sample(21)]);
    assert.deepEqual(await driver.read(SIGNAL()), [sample(22)]);
    await assert.rejects(() => driver.read(SIGNAL()), /读取次数耗尽/u);
    await assert.rejects(() => driver.read(SIGNAL()), /读取状态无效/u);
    assert.equal(simulator.snapshot().reads, 2);
    assert.equal(simulator.snapshot().rejected, 0);
  } finally {
    await driver.close();
    await simulator.close();
  }
  assert.equal(simulator.snapshot().activeConnections, 0);
  const next = await startAdsLabSimulator("normal");
  await next.close();
});

void test("ADS 独立模拟器拒绝任意启动模式且不接管冲突监听", { timeout: 5000 }, async () => {
  const entry = fileURLToPath(new URL("../lab/ads-lab-simulator.mjs", import.meta.url));
  for (const args of [[], ["--confirm-ads-lab", "remote"]]) {
    const result = spawnSync(process.execPath, [entry, ...args], { encoding: "utf8", timeout: 3000, windowsHide: true });
    assert.equal(result.status, 1);
    assert.equal(result.stdout, "");
    assert.match(result.stderr, /模拟器启动或关闭失败/u);
  }
  const simulator = await startAdsLabSimulator("normal");
  const driver = createAdsLabGatewayDriver("local");
  try {
    await assert.rejects(() => startAdsLabSimulator("normal"), /固定端口绑定失败/u);
    await driver.connect(SIGNAL());
    assert.deepEqual(await driver.read(SIGNAL()), [sample(21)]);
  } finally {
    await driver.close();
    await simulator.close();
  }
});

void test("ADS 模拟器拒绝写命令、非固定地址及额外连接且不返回数据", { timeout: 5000 }, async () => {
  for (const change of [
    (bytes) => bytes.writeUInt16LE(0x0003, 22),
    (bytes) => bytes.writeUInt16LE(0x0009, 22),
    (bytes) => bytes.writeUInt32LE(101, 42),
    (bytes) => bytes.writeUInt32LE(0x4021, 38),
  ]) {
    const simulator = await startAdsLabSimulator("normal");
    try {
      const bytes = Buffer.from(REQUEST, "hex");
      change(bytes);
      const rejected = () => new Promise((resolve) => {
        let received = 0;
        const socket = createConnection({ host: "127.0.0.1", port: ADS_LAB_PORT });
        socket.on("error", () => undefined);
        socket.on("data", (chunk) => { received += chunk.length; });
        socket.once("close", () => resolve(received));
        socket.once("connect", () => socket.write(bytes));
        socket.setTimeout(1000, () => socket.destroy());
      });
      assert.equal(await rejected(), 0);
      assert.equal(await rejected(), 0);
      assert.equal(simulator.snapshot().reads, 0);
      assert.equal(simulator.snapshot().rejected, 2);
    } finally {
      await simulator.close();
    }
  }
});

void test("ADS 真实第二次读响应重放旧序号时关闭且不交付旧值", { timeout: 5000 }, async () => {
  const simulator = await startAdsLabSimulator("replay");
  const driver = createAdsLabGatewayDriver("local");
  try {
    await driver.connect(SIGNAL());
    assert.deepEqual(await driver.read(SIGNAL()), [sample(21)]);
    await assert.rejects(() => driver.read(SIGNAL()), /响应头、序号、长度或结束码无效/u);
    await assert.rejects(() => driver.connect(SIGNAL()), /连接状态无效/u);
    assert.equal(simulator.snapshot().reads, 2);
  } finally {
    await driver.close();
    await simulator.close();
  }
});

void test("ADS 实际 TCP 分片响应可完整读取固定字", { timeout: 5000 }, async () => {
  await withFixture((socket) => {
    const response = Buffer.from(RESPONSE, "hex");
    socket.write(response.subarray(0, 3));
    void delay(10).then(() => {
      if (!socket.destroyed) socket.write(response.subarray(3));
    });
  }, async (driver) => {
    await driver.connect(SIGNAL());
    assert.deepEqual(await driver.read(SIGNAL()), [sample(21)]);
  });
});

void test("ADS 拒绝错误帧型、保留字段、路由、长度、结束码和超限响应", { timeout: 5000 }, async () => {
  const invalid = Array.from({ length: 46 }, (_, index) => {
    const bytes = Buffer.from(RESPONSE, "hex");
    bytes[index] ^= 1;
    return bytes.toString("hex");
  });
  invalid.push(RESPONSE + "00");
  for (const response of invalid) {
    await withFixture((socket) => socket.write(Buffer.from(response, "hex")), async (driver) => {
      await driver.connect(SIGNAL());
      await assert.rejects(() => driver.read(SIGNAL()), /响应头、序号、长度或结束码无效|响应超过预期长度/u);
      await assert.rejects(() => driver.read(SIGNAL()), /读取状态无效/u);
    });
  }
});

void test("ADS 拒绝越界字值和提前断线的截断响应", { timeout: 5000 }, async () => {
  await withFixture((socket) => socket.write(Buffer.from("00002a0000007f000001010230757f00000101012003020005000a00000000000000010000000000000002000000e903", "hex")), async (driver) => {
    await driver.connect(SIGNAL());
    await assert.rejects(() => driver.read(SIGNAL()), /响应数值或读取状态无效/u);
  });
  await withFixture((socket) => socket.end(Buffer.from(RESPONSE, "hex").subarray(0, 47)), async (driver) => {
    await driver.connect(SIGNAL());
    await assert.rejects(() => driver.read(SIGNAL()), /连接已关闭/u);
  });
});

void test("ADS 整次读取截止拒绝静默对端且不重连", { timeout: 5000 }, async () => {
  await withFixture(() => undefined, async (driver) => {
    await driver.connect(SIGNAL());
    await assert.rejects(() => driver.read(SIGNAL()), /操作超时/u);
    await assert.rejects(() => driver.connect(SIGNAL()), /连接状态无效/u);
  });
});

void test("ADS 在途读取拒绝并发并支持取消及主动关闭", { timeout: 5000 }, async () => {
  for (const mode of ["abort", "close"]) {
    let received;
    const ready = new Promise((resolve) => { received = resolve; });
    await withFixture(() => received(undefined), async (driver) => {
      await driver.connect(SIGNAL());
      const stop = new AbortController();
      const reading = driver.read(stop.signal);
      const rejected = assert.rejects(reading, /操作已取消/u);
      await ready;
      await assert.rejects(() => driver.read(SIGNAL()), /读取状态无效/u);
      if (mode === "abort") stop.abort();
      else await driver.close();
      await rejected;
      await assert.rejects(() => driver.read(SIGNAL()), /读取状态无效/u);
    });
  }
});

for (const mode of ["normal", "replay"]) {
  void test(`共享 Host 联合 ADS 与两种既有协议采集及故障隔离：${mode}`, { timeout: 15000 }, async () => {
    const { GatewayAcquisitionHost } = await import("../src/acquisition-host.ts");
    const { createGatewayAdapter } = await import("../src/adapter-registry.ts");
    const { getGatewayLabTemplate } = await import("../src/device-lab-templates.ts");
    const { TagDefinitionCatalog } = await import("../../../packages/core/src/tag-definition.ts");
    const simulator = await startAdsLabSimulator(mode);
    try {
      const inputs = ["mc-local-v1", "modbus-rtu-offline-v1", "sparkplug-offline-v1"].map((id) => {
        const template = getGatewayLabTemplate(id);
        const batches = [];
        return {
          batches,
          definition: {
            sourceId: template.configuration.protocol,
            catalog: new TagDefinitionCatalog(template.tags),
            mappedTagIds: template.tags.map(({ tagId }) => tagId),
            schedule: {
              intervalMs: 0, operationTimeoutMs: 3000, cancellationGraceMs: 250,
              retryBaseMs: 5, retryMaxMs: 20, maxRetries: 0, batchLimit: 2,
            },
            createDriver: () => createGatewayAdapter(template.configuration),
            emit: (batch) => { batches.push(batch); },
          },
        };
      });
      const host = new GatewayAcquisitionHost(inputs.map(({ definition }) => definition), 3);
      const results = await host.run();
      const sessions = new Set();
      for (const [index, { definition, batches }] of inputs.entries()) {
        const failed = mode === "replay" && definition.sourceId === "ads";
        assert.deepEqual(results[index], { sourceId: definition.sourceId, result: {
          code: failed ? "READ_FAILED" : "COMPLETED", cleanup: "CLOSED", quarantined: false,
          deliveredBatches: failed ? 1 : 2, retries: 0,
        } });
        assert.equal(batches.length, failed ? 1 : 2);
        const sessionId = batches[0].sessionId;
        assert.ok(sessionId.startsWith(definition.sourceId + "-"));
        assert.equal(sessions.has(sessionId), false);
        sessions.add(sessionId);
        for (const [offset, batch] of batches.entries()) {
          assert.deepEqual(batch, {
            contractVersion: 1, sessionId, batchSequence: offset + 1, kind: offset === 0 ? "snapshot" : "delta",
            samples: [{ tagId: definition.mappedTagIds[0], value: 21 + offset, quality: "GOOD", sourceTimestamp: null }],
          });
        }
      }
      assert.equal(simulator.snapshot().reads, 2);
      assert.equal(simulator.snapshot().rejected, 0);
    } finally {
      await simulator.close();
    }
  });
}
