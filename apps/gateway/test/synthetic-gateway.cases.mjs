import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import process from "node:process";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { GatewayAcquisitionSession } from "../../../packages/core/src/gateway-acquisition.ts";
import { createSyntheticGatewayCatalog, SyntheticGatewayDriver } from "../src/synthetic-driver.ts";
import { runSyntheticGateway } from "../src/synthetic-gateway.ts";

const at = "2026-12-02T00:00:00.000Z";
const tagIds = [
  "lab.gateway.level",
  "lab.gateway.running",
  "lab.gateway.status",
  "lab.gateway.unknown",
];
const entry = fileURLToPath(new URL("../src/main.ts", import.meta.url));

function launch(args = []) {
  const flags = process.execArgv.filter(
    (flag) =>
      flag === "--experimental-strip-types" || flag === "--disable-warning=ExperimentalWarning",
  );
  return spawnSync(process.execPath, [...flags, entry, ...args], {
    encoding: "utf8",
    timeout: 5000,
    maxBuffer: 64 * 1024,
    windowsHide: true,
  });
}

/** 读取有限子进程的真实输出，不将退出码或模拟模式等同于生产采集认证。 */
function readRecords(result) {
  assert.equal(result.error, undefined);
  assert.equal(result.signal, null);
  assert.equal(result.status, 0);
  assert.equal(result.stderr, "");
  return result.stdout
    .trimEnd()
    .split("\n")
    .map((line) => JSON.parse(line));
}

void test("固定目录包含四种声明类型并使用独立实验 Tag 标识", () => {
  const catalog = createSyntheticGatewayCatalog();
  assert.deepEqual(
    catalog.snapshot().map((tag) => tag.tagId),
    tagIds,
  );
  assert.deepEqual(
    catalog.snapshot().map((tag) => tag.dataType),
    ["number", "boolean", "string", "unknown"],
  );
});

void test("合成驱动先连接再读取四种样本且不伪造设备时间", async () => {
  const driver = new SyntheticGatewayDriver();
  const signal = new AbortController().signal;
  await assert.rejects(driver.read(signal), /模拟驱动未连接/);
  await driver.connect(signal);
  const samples = await driver.read(signal);
  assert.deepEqual(
    samples.map((sample) => sample.tagId),
    tagIds,
  );
  assert.deepEqual(
    samples.map((sample) => sample.value),
    [40, true, "模拟运行", null],
  );
  assert.deepEqual(
    samples.map((sample) => sample.quality),
    ["GOOD", "GOOD", "GOOD", "BAD"],
  );
  assert.ok(samples.every((sample) => sample.sourceTimestamp === null));
  await driver.close();
});

void test("合成读数按固定步骤变化且独立实例不共享读数水位", async () => {
  const first = new SyntheticGatewayDriver();
  const second = new SyntheticGatewayDriver();
  const signal = new AbortController().signal;
  await first.connect(signal);
  await second.connect(signal);
  const initial = await first.read(signal);
  const next = await first.read(signal);
  assert.deepEqual(
    next.map((sample) => sample.value),
    [42, false, "模拟停止", null],
  );
  assert.deepEqual(await second.read(signal), initial);
  await first.close();
  await second.close();
});

void test("重复连接被拒绝，关闭幂等且不能复活旧驱动", async () => {
  const driver = new SyntheticGatewayDriver();
  const signal = new AbortController().signal;
  await driver.connect(signal);
  await assert.rejects(driver.connect(signal), /模拟驱动不能重复连接/);
  await driver.close();
  await driver.close();
  await assert.rejects(driver.read(signal), /模拟驱动未连接/);
  await assert.rejects(driver.connect(signal), /模拟驱动不能重复连接/);
});

void test("已取消的连接与读取不消耗固定采样步骤", async () => {
  const driver = new SyntheticGatewayDriver();
  const cancelled = new AbortController();
  cancelled.abort();
  const signal = new AbortController().signal;
  await assert.rejects(driver.connect(cancelled.signal), /模拟采集已取消/);
  await driver.connect(signal);
  await assert.rejects(driver.read(cancelled.signal), /模拟采集已取消/);
  const samples = await driver.read(signal);
  assert.equal(samples[0].value, 40);
  await driver.close();
});

void test("关闭未连接驱动同样永久结束生命周期", async () => {
  const driver = new SyntheticGatewayDriver();
  await driver.close();
  await assert.rejects(
    driver.connect(new AbortController().signal),
    /模拟驱动不能重复连接/,
  );
});

void test("三个合成批次顺序输出并通过共享会话门禁", async () => {
  const records = [];
  await runSyntheticGateway(
    "simulation-test",
    (record) => {
      records.push(record);
    },
    new AbortController().signal,
  );
  assert.deepEqual(
    records.map(({ mode }) => mode),
    ["SIMULATION", "SIMULATION", "SIMULATION"],
  );
  assert.deepEqual(
    records.map(({ batch }) => batch.kind),
    ["snapshot", "delta", "delta"],
  );
  assert.deepEqual(
    records.map(({ batch }) => batch.batchSequence),
    [1, 2, 3],
  );
  assert.deepEqual(
    records.map(({ batch }) => batch.samples.map((sample) => sample.tagId)),
    [tagIds, tagIds, tagIds],
  );
  const session = new GatewayAcquisitionSession(
    "simulation-test",
    createSyntheticGatewayCatalog(),
    tagIds,
  );
  const statuses = records.map(({ batch }) => session.accept(JSON.stringify(batch), at).status);
  assert.deepEqual(statuses, ["ACCEPTED", "ACCEPTED", "ACCEPTED"]);
  assert.equal(session.snapshot().lastBatchSequence, 3);
  assert.ok(
    records.every((record) => Object.isFrozen(record) && Object.isFrozen(record.batch.samples)),
  );
  session.close();
});

void test("等待异步输出完成再发下一批，不重叠输出", async () => {
  const events = [];
  await runSyntheticGateway(
    "simulation-test",
    async ({ batch }) => {
      events.push(batch.batchSequence);
      await new Promise((resolve) => setImmediate(resolve));
      events.push(-batch.batchSequence);
    },
    new AbortController().signal,
  );
  assert.deepEqual(events, [1, -1, 2, -2, 3, -3]);
});

void test("首批输出后取消则停止后续采样和输出", async () => {
  const controller = new AbortController();
  const records = [];
  await assert.rejects(
    runSyntheticGateway(
      "simulation-test",
      (record) => {
        records.push(record);
        controller.abort();
      },
      controller.signal,
    ),
    /模拟采集已取消/,
  );
  assert.deepEqual(
    records.map(({ batch }) => batch.batchSequence),
    [1],
  );
});

void test("输出失败立即结束有限采集，不补发或跳过失败批次", async () => {
  const sequences = [];
  await assert.rejects(
    runSyntheticGateway(
      "simulation-test",
      ({ batch }) => {
        sequences.push(batch.batchSequence);
        return Promise.reject(new Error("模拟输出失败"));
      },
      new AbortController().signal,
    ),
    /模拟输出失败/,
  );
  assert.deepEqual(sequences, [1]);
});

void test("非法会话标识不能产生任何输出", async () => {
  const records = [];
  await assert.rejects(
    runSyntheticGateway(
      "",
      (record) => {
        records.push(record);
      },
      new AbortController().signal,
    ),
    /采集会话 ID 无效/,
  );
  assert.deepEqual(records, []);
});

void test("实际独立 Node 进程输出三个模拟批次后正常退出", () => {
  const records = readRecords(launch());
  assert.equal(records.length, 3);
  assert.deepEqual(
    records.map(({ mode }) => mode),
    ["SIMULATION", "SIMULATION", "SIMULATION"],
  );
  const id = records[0].batch.sessionId;
  assert.match(id, /^simulation-[a-f0-9-]{36}$/);
  const session = new GatewayAcquisitionSession(id, createSyntheticGatewayCatalog(), tagIds);
  assert.deepEqual(
    records.map(({ batch }) => session.accept(JSON.stringify(batch), at).status),
    ["ACCEPTED", "ACCEPTED", "ACCEPTED"],
  );
  assert.equal(session.snapshot().lastBatchSequence, 3);
  session.close();
});

void test("重新启动实际进程使用不同会话，旧报文不能进入新会话", () => {
  const first = readRecords(launch());
  const next = readRecords(launch());
  assert.notEqual(first[0].batch.sessionId, next[0].batch.sessionId);
  assert.deepEqual(
    first.map(({ batch }) => batch.samples),
    next.map(({ batch }) => batch.samples),
  );
  const session = new GatewayAcquisitionSession(
    next[0].batch.sessionId,
    createSyntheticGatewayCatalog(),
    tagIds,
  );
  assert.deepEqual(session.accept(JSON.stringify(first[0].batch), at), {
    status: "REJECTED",
    code: "SESSION_MISMATCH",
  });
  assert.equal(session.snapshot().lastBatchSequence, 0);
  assert.equal(session.accept(JSON.stringify(next[0].batch), at).status, "ACCEPTED");
  session.close();
});

void test("实际进程拒绝额外参数且不回显输入或产生采样", () => {
  const result = launch(["--unapproved-device=fixture-only"]);
  assert.equal(result.error, undefined);
  assert.equal(result.signal, null);
  assert.equal(result.status, 1);
  assert.equal(result.stdout, "");
  assert.equal(result.stderr.trim(), "本地合成网关不接受额外参数。");
});
