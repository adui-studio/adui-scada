import assert from "node:assert/strict";
import { test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { GatewayAcquisitionSession } from "../../../packages/core/src/gateway-acquisition.ts";
import { GatewayAcquisitionHost } from "../src/acquisition-host.ts";
import { GatewayAcquisitionRunner } from "../src/acquisition-runner.ts";
import { createSyntheticGatewayCatalog, SyntheticGatewayDriver } from "../src/synthetic-driver.ts";

const schedule = Object.freeze({
  intervalMs: 0,
  operationTimeoutMs: 500,
  cancellationGraceMs: 50,
  retryBaseMs: 5,
  retryMaxMs: 20,
  maxRetries: 1,
  batchLimit: 1,
});
const receivedAt = "2026-12-03T00:00:00.000Z";

function deferred() {
  let resolve = () => {};
  const promise = new Promise((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

function source(sourceId, overrides = {}) {
  const catalog = createSyntheticGatewayCatalog();
  const mappedTagIds = catalog.snapshot().map((tag) => tag.tagId);
  const records = [];
  return {
    records,
    catalog,
    mappedTagIds,
    definition: {
      sourceId,
      catalog,
      mappedTagIds,
      schedule: { ...schedule },
      createDriver: overrides.createDriver ?? (() => new SyntheticGatewayDriver()),
      emit:
        overrides.emit ??
        ((batch) => {
          records.push(batch);
        }),
    },
  };
}

void test("多来源并发运行使用独立会话和独立批次水位", async () => {
  const first = source("source-a");
  const second = source("source-b");
  const host = new GatewayAcquisitionHost([first.definition, second.definition], 2);
  const results = await host.run();
  assert.deepEqual(
    results.map(({ sourceId, result }) => [sourceId, result.code]),
    [
      ["source-a", "COMPLETED"],
      ["source-b", "COMPLETED"],
    ],
  );
  const firstBatch = first.records[0];
  const secondBatch = second.records[0];
  assert.ok(firstBatch.sessionId.startsWith("source-a-"));
  assert.ok(secondBatch.sessionId.startsWith("source-b-"));
  assert.notEqual(firstBatch.sessionId, secondBatch.sessionId);

  const firstSession = new GatewayAcquisitionSession(
    firstBatch.sessionId,
    first.catalog,
    first.mappedTagIds,
  );
  const secondSession = new GatewayAcquisitionSession(
    secondBatch.sessionId,
    second.catalog,
    second.mappedTagIds,
  );
  assert.equal(firstSession.accept(JSON.stringify(firstBatch), receivedAt).status, "ACCEPTED");
  assert.deepEqual(firstSession.accept(JSON.stringify(secondBatch), receivedAt), {
    status: "REJECTED",
    code: "SESSION_MISMATCH",
  });
  assert.equal(secondSession.accept(JSON.stringify(secondBatch), receivedAt).status, "ACCEPTED");
  firstSession.close();
  secondSession.close();
  await assert.rejects(host.run(), /网关采集主机不能重复运行/);
});

void test("来源并发预算限制实际同时运行数量", async () => {
  const firstTwoEntered = deferred();
  const release = deferred();
  const entered = [];
  let active = 0;
  let peak = 0;
  const makeSource = (sourceId) =>
    source(sourceId, {
      emit: async () => {
        active += 1;
        peak = Math.max(peak, active);
        entered.push(sourceId);
        if (entered.length === 2) firstTwoEntered.resolve();
        await release.promise;
        active -= 1;
      },
    });
  const sources = ["source-a", "source-b", "source-c"].map(makeSource);
  const host = new GatewayAcquisitionHost(
    sources.map((item) => item.definition),
    2,
  );
  const running = host.run();
  await firstTwoEntered.promise;
  await delay(5);
  assert.equal(entered.length, 2);
  assert.equal(peak, 2);
  release.resolve();
  const results = await running;
  assert.equal(entered.length, 3);
  assert.equal(results.length, 3);
  assert.deepEqual(Object.keys(results), ["0", "1", "2"]);
  assert.deepEqual(
    results.map((item) => item.sourceId),
    ["source-a", "source-b", "source-c"],
  );
});

void test("单个来源失败不会污染其他来源或触发其他来源重试", async () => {
  const brokenDriver = new SyntheticGatewayDriver();
  const broken = source("broken-source", {
    createDriver: () => ({
      connect: (signal) => brokenDriver.connect(signal),
      read: async (signal) => (await brokenDriver.read(signal)).slice(0, 1),
      close: () => brokenDriver.close(),
    }),
  });
  const healthy = source("healthy-source");
  const host = new GatewayAcquisitionHost([broken.definition, healthy.definition], 2);
  const results = await host.run();
  assert.deepEqual(
    results.map(({ sourceId, result }) => [sourceId, result.code, result.retries]),
    [
      ["broken-source", "INVALID_BATCH", 0],
      ["healthy-source", "COMPLETED", 0],
    ],
  );
  assert.equal(broken.records.length, 0);
  assert.equal(healthy.records.length, 1);
});

void test("来源数量、并发预算和重复来源标识在启动前受限", () => {
  const first = source("duplicate-source");
  const second = source("duplicate-source");
  assert.throws(
    () => new GatewayAcquisitionHost([first.definition, second.definition], 2),
    /网关来源标识重复/,
  );
  assert.throws(
    () => new GatewayAcquisitionHost([source("one").definition], 0),
    /网关来源数量超出本地资源限制/,
  );
  assert.throws(
    () => new GatewayAcquisitionHost([source("one").definition], 17),
    /网关来源数量超出本地资源限制/,
  );
  const tooMany = Array.from({ length: 17 }, (_, index) => source("source-" + index).definition);
  assert.throws(() => new GatewayAcquisitionHost(tooMany, 16), /网关来源数量超出本地资源限制/);
});

void test("停止未启动的主机不会创建任何驱动", async () => {
  let created = 0;
  const pending = source("stopped-host", {
    createDriver: () => {
      created += 1;
      return new SyntheticGatewayDriver();
    },
  });
  const host = new GatewayAcquisitionHost([pending.definition], 1);
  host.stop();
  const results = await host.run();
  assert.equal(results[0].result.code, "STOPPED");
  assert.equal(results[0].result.cleanup, "NOT_OPENED");
  assert.equal(created, 0);
});

void test("单个来源运行器意外拒绝不会终止其他来源的并行调度", async () => {
  const descriptor = Object.getOwnPropertyDescriptors(GatewayAcquisitionRunner.prototype).run;
  const originalRun = descriptor.value;
  assert.ok(originalRun);
  let runIndex = 0;
  GatewayAcquisitionRunner.prototype.run = async function () {
    const currentIndex = runIndex;
    runIndex += 1;
    const result = await originalRun.call(this);
    if (currentIndex === 0) throw new Error("模拟运行器意外拒绝");
    return result;
  };

  try {
    const failed = source("unexpected-source");
    const healthy = source("healthy-source");
    const host = new GatewayAcquisitionHost([failed.definition, healthy.definition], 2);
    const results = await host.run();

    assert.deepEqual(
      results.map(({ sourceId, result }) => [
        sourceId,
        result.code,
        result.cleanup,
        result.quarantined,
      ]),
      [
        ["unexpected-source", "INTERNAL_FAILED", "CLOSED", false],
        ["healthy-source", "COMPLETED", "CLOSED", false],
      ],
    );
    assert.equal(runIndex, 2);
    assert.equal(failed.records.length, 1);
    assert.equal(healthy.records.length, 1);
    assert.equal(results.length, 2);
    assert.deepEqual(Object.keys(results), ["0", "1"]);
  } finally {
    GatewayAcquisitionRunner.prototype.run = originalRun;
  }
});
