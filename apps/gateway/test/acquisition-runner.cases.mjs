import assert from "node:assert/strict";
import { test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { GatewayAcquisitionRunner } from "../src/acquisition-runner.ts";
import { createSyntheticGatewayCatalog, SyntheticGatewayDriver } from "../src/synthetic-driver.ts";

const schedule = Object.freeze({
  intervalMs: 0,
  operationTimeoutMs: 50,
  cancellationGraceMs: 50,
  retryBaseMs: 5,
  retryMaxMs: 20,
  maxRetries: 2,
  batchLimit: 3,
});

function deferred() {
  let resolve = () => {};
  let reject = () => {};
  const promise = new Promise((done, fail) => {
    resolve = done;
    reject = fail;
  });
  return { promise, resolve, reject };
}

function options(sourceId, overrides = {}) {
  const catalog = createSyntheticGatewayCatalog();
  return {
    sourceId,
    catalog,
    mappedTagIds: catalog.snapshot().map((tag) => tag.tagId),
    schedule: { ...schedule, ...overrides },
  };
}

void test("通用运行器输出完整快照和连续增量", async () => {
  const records = [];
  const runner = new GatewayAcquisitionRunner(
    options("runner-test"),
    () => new SyntheticGatewayDriver(),
    (batch) => {
      records.push(batch);
    },
  );
  assert.deepEqual(await runner.run(), {
    code: "COMPLETED",
    cleanup: "CLOSED",
    quarantined: false,
    deliveredBatches: 3,
    retries: 0,
  });
  assert.deepEqual(
    records.map((batch) => batch.kind),
    ["snapshot", "delta", "delta"],
  );
  assert.deepEqual(
    records.map((batch) => batch.batchSequence),
    [1, 2, 3],
  );
  assert.ok(records.every((batch) => batch.sessionId.startsWith("runner-test-")));
});

void test("读取失败后重试必须建立新会话并重新发送完整快照", async () => {
  const records = [];
  let created = 0;
  let reads = 0;
  const runner = new GatewayAcquisitionRunner(
    options("retry-source"),
    () => {
      created += 1;
      if (created !== 1) return new SyntheticGatewayDriver();
      const driver = new SyntheticGatewayDriver();
      return {
        connect: (signal) => driver.connect(signal),
        read: (signal) => {
          reads += 1;
          return reads === 2 ? Promise.reject(new Error("模拟断开")) : driver.read(signal);
        },
        close: () => driver.close(),
      };
    },
    (batch) => {
      records.push(batch);
    },
  );
  const result = await runner.run();
  assert.equal(result.code, "COMPLETED");
  assert.equal(result.retries, 1);
  assert.deepEqual(
    records.map((batch) => batch.kind),
    ["snapshot", "snapshot", "delta"],
  );
  assert.deepEqual(
    records.map((batch) => batch.batchSequence),
    [1, 1, 2],
  );
  assert.notEqual(records[0].sessionId, records[1].sessionId);
  assert.equal(records[1].sessionId, records[2].sessionId);
});

void test("输出未完成前不会开始下一次读取", async () => {
  const entered = deferred();
  const release = deferred();
  let reads = 0;
  const driver = new SyntheticGatewayDriver();
  const runner = new GatewayAcquisitionRunner(
    options("backpressure-source", { batchLimit: 2 }),
    () => ({
      connect: (signal) => driver.connect(signal),
      read: async (signal) => {
        reads += 1;
        return driver.read(signal);
      },
      close: () => driver.close(),
    }),
    () => {
      entered.resolve();
      return release.promise;
    },
  );
  const running = runner.run();
  await entered.promise;
  await delay(5);
  assert.equal(reads, 1);
  release.resolve();
  const result = await running;
  assert.equal(result.code, "COMPLETED");
  assert.equal(reads, 2);
});

void test("首个快照映射不完整时拒绝输出且不重试", async () => {
  const driver = new SyntheticGatewayDriver();
  let emitted = 0;
  const runner = new GatewayAcquisitionRunner(
    options("invalid-source"),
    () => ({
      connect: (signal) => driver.connect(signal),
      read: async (signal) => (await driver.read(signal)).slice(0, 1),
      close: () => driver.close(),
    }),
    () => {
      emitted += 1;
    },
  );
  const result = await runner.run();
  assert.equal(result.code, "INVALID_BATCH");
  assert.equal(result.cleanup, "CLOSED");
  assert.equal(result.retries, 0);
  assert.equal(emitted, 0);
});

void test("输出失败不会自动重放或重连", async () => {
  let created = 0;
  const runner = new GatewayAcquisitionRunner(
    options("output-source"),
    () => {
      created += 1;
      return new SyntheticGatewayDriver();
    },
    () => Promise.reject(new Error("模拟输出失败")),
  );
  const result = await runner.run();
  assert.equal(result.code, "OUTPUT_FAILED");
  assert.equal(result.cleanup, "CLOSED");
  assert.equal(result.retries, 0);
  assert.equal(created, 1);
});

void test("启动前停止不会创建驱动且运行器不可重复启动", async () => {
  let created = 0;
  const runner = new GatewayAcquisitionRunner(
    options("stopped-source"),
    () => {
      created += 1;
      return new SyntheticGatewayDriver();
    },
    () => {},
  );
  runner.stop();
  const result = await runner.run();
  assert.equal(result.code, "STOPPED");
  assert.equal(result.cleanup, "NOT_OPENED");
  assert.equal(created, 0);
  await assert.rejects(runner.run(), /网关运行器不能重复运行/);
});

void test("不响应取消的读取必须隔离，迟到结果不得输出或触发关闭", async () => {
  const pending = deferred();
  let closed = 0;
  let emitted = 0;
  const runner = new GatewayAcquisitionRunner(
    options("hung-source"),
    () => ({
      connect: async () => {},
      read: () => pending.promise,
      close: async () => {
        closed += 1;
      },
    }),
    () => {
      emitted += 1;
    },
  );
  const result = await runner.run();
  assert.deepEqual(result, {
    code: "READ_TIMEOUT",
    cleanup: "SKIPPED_PENDING",
    quarantined: true,
    deliveredBatches: 0,
    retries: 0,
  });
  pending.reject(new Error("模拟迟到拒绝"));
  await delay(5);
  assert.deepEqual([closed, emitted], [0, 0]);
});
