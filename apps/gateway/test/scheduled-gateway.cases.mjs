import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import process from "node:process";
import { test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { ScheduledGateway } from "../src/scheduled-gateway.ts";
import { SyntheticGatewayDriver } from "../src/synthetic-driver.ts";

const options = Object.freeze({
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

function driverWith(overrides = {}) {
  const driver = new SyntheticGatewayDriver();
  return {
    connect: (signal) => driver.connect(signal),
    read: (signal) => driver.read(signal),
    close: () => driver.close(),
    ...overrides,
  };
}

void test("调度配置拒绝无间隔持续采集和超出本地预算的参数", () => {
  const create = () => new SyntheticGatewayDriver();
  const emit = () => {};
  assert.throws(
    () => new ScheduledGateway({ ...options, batchLimit: null }, create, emit),
    /网关调度参数超出本地实验限制/,
  );
  assert.throws(
    () => new ScheduledGateway({ ...options, maxRetries: 11 }, create, emit),
    /网关调度参数超出本地实验限制/,
  );
  assert.throws(
    () => new ScheduledGateway({ ...options, operationTimeoutMs: Infinity }, create, emit),
    /网关调度参数超出本地实验限制/,
  );
});

void test("有限调度按完整快照和连续增量输出且实例不可重复运行", async () => {
  const records = [];
  const gateway = new ScheduledGateway(
    options,
    () => new SyntheticGatewayDriver(),
    (record) => {
      records.push(record);
    },
  );
  assert.deepEqual(await gateway.run(), {
    code: "COMPLETED",
    cleanup: "CLOSED",
    quarantined: false,
    deliveredBatches: 3,
    retries: 0,
  });
  assert.deepEqual(
    records.map(({ batch }) => batch.kind),
    ["snapshot", "delta", "delta"],
  );
  assert.deepEqual(
    records.map(({ batch }) => batch.batchSequence),
    [1, 2, 3],
  );
  assert.equal(new Set(records.map(({ batch }) => batch.sessionId)).size, 1);
  await assert.rejects(gateway.run(), /网关调度实例不能重复运行/);
});

void test("启动前停止不会创建驱动且重复停止幂等", async () => {
  let created = 0;
  const gateway = new ScheduledGateway(
    options,
    () => {
      created += 1;
      return new SyntheticGatewayDriver();
    },
    () => {},
  );
  gateway.stop();
  gateway.stop();
  const result = await gateway.run();
  assert.equal(result.code, "STOPPED");
  assert.equal(result.cleanup, "NOT_OPENED");
  assert.equal(created, 0);
});

void test("活动调度拒绝并发运行，停止取消等待并关闭驱动", async () => {
  const entered = deferred();
  let closed = 0;
  const gateway = new ScheduledGateway(
    options,
    () =>
      driverWith({
        connect: (signal) =>
          new Promise((_, reject) => {
            signal.addEventListener("abort", () => reject(new Error("模拟取消")), { once: true });
            entered.resolve();
          }),
        close: async () => {
          closed += 1;
        },
      }),
    () => {},
  );
  const running = gateway.run();
  await entered.promise;
  await assert.rejects(gateway.run(), /网关调度实例不能重复运行/);
  gateway.stop();
  gateway.stop();
  const result = await running;
  assert.equal(result.code, "STOPPED");
  assert.equal(result.quarantined, false);
  assert.equal(closed, 1);
});

void test("连接超时且取消后结束，关闭旧驱动才允许重连", async () => {
  const events = [];
  let created = 0;
  const gateway = new ScheduledGateway(
    options,
    () => {
      created += 1;
      events.push("创建" + created);
      if (created !== 1) return new SyntheticGatewayDriver();
      return driverWith({
        connect: (signal) =>
          new Promise((_, reject) => {
            signal.addEventListener(
              "abort",
              () => {
                events.push("取消");
                reject(new Error("模拟连接取消"));
              },
              { once: true },
            );
          }),
        close: async () => {
          events.push("关闭");
        },
      });
    },
    () => {},
  );
  const result = await gateway.run();
  assert.deepEqual(events, ["创建1", "取消", "关闭", "创建2"]);
  assert.equal(result.code, "COMPLETED");
  assert.equal(result.retries, 1);
});

void test("读取故障重连使用新会话完整快照，不延续旧批次号", async () => {
  const records = [];
  let created = 0;
  let reads = 0;
  const gateway = new ScheduledGateway(
    options,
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
    (record) => {
      records.push(record);
    },
  );
  const result = await gateway.run();
  assert.equal(result.code, "COMPLETED");
  assert.equal(result.retries, 1);
  assert.deepEqual(
    records.map(({ batch }) => batch.kind),
    ["snapshot", "snapshot", "delta"],
  );
  assert.deepEqual(
    records.map(({ batch }) => batch.batchSequence),
    [1, 1, 2],
  );
  assert.notEqual(records[0].batch.sessionId, records[1].batch.sessionId);
  assert.equal(records[1].batch.sessionId, records[2].batch.sessionId);
});

void test("迟到读取在取消宽限期内结束也不得输出，重连后才产生新快照", async () => {
  const records = [];
  let created = 0;
  const gateway = new ScheduledGateway(
    options,
    () => {
      created += 1;
      if (created !== 1) return new SyntheticGatewayDriver();
      const driver = new SyntheticGatewayDriver();
      return {
        connect: (signal) => driver.connect(signal),
        read: async (signal) => {
          const samples = await driver.read(signal);
          return new Promise((resolve) => {
            signal.addEventListener("abort", () => resolve(samples), { once: true });
          });
        },
        close: () => driver.close(),
      };
    },
    (record) => {
      records.push(record);
    },
  );
  const result = await gateway.run();
  assert.equal(result.retries, 1);
  assert.equal(result.deliveredBatches, 3);
  assert.deepEqual(
    records.map(({ batch }) => batch.batchSequence),
    [1, 2, 3],
  );
  assert.equal(new Set(records.map(({ batch }) => batch.sessionId)).size, 1);
});

void test("不响应取消的读取必须隔离，迟到拒绝不会触发重连或输出", async () => {
  const pending = deferred();
  let created = 0;
  let closed = 0;
  let emitted = 0;
  const gateway = new ScheduledGateway(
    options,
    () => {
      created += 1;
      return driverWith({
        read: () => pending.promise,
        close: async () => {
          closed += 1;
        },
      });
    },
    () => {
      emitted += 1;
    },
  );
  const result = await gateway.run();
  assert.equal(result.code, "READ_TIMEOUT");
  assert.equal(result.cleanup, "SKIPPED_PENDING");
  assert.equal(result.quarantined, true);
  pending.reject(new Error("模拟迟到拒绝"));
  await delay(5);
  assert.deepEqual([created, closed, emitted], [1, 0, 0]);
});

void test("连接连续失败时重试有界，每次都关闭旧驱动", async () => {
  let created = 0;
  let closed = 0;
  const gateway = new ScheduledGateway(
    options,
    () => {
      created += 1;
      return driverWith({
        connect: () => Promise.reject(new Error("模拟连接失败")),
        close: async () => {
          closed += 1;
        },
      });
    },
    () => {},
  );
  const result = await gateway.run();
  assert.equal(result.code, "CONNECT_FAILED");
  assert.equal(result.retries, 2);
  assert.deepEqual([created, closed], [3, 3]);
});

void test("退避过程中停止不建立新驱动", async () => {
  const closed = deferred();
  let created = 0;
  const gateway = new ScheduledGateway(
    { ...options, retryBaseMs: 100, retryMaxMs: 100 },
    () => {
      created += 1;
      return driverWith({
        connect: () => Promise.reject(new Error("模拟连接失败")),
        close: async () => {
          closed.resolve();
        },
      });
    },
    () => {},
  );
  const running = gateway.run();
  await closed.promise;
  await delay(10);
  gateway.stop();
  const result = await running;
  assert.equal(result.code, "STOPPED");
  assert.equal(result.retries, 0);
  assert.equal(created, 1);
});

void test("输出阻塞期间不启动新采样，宽限期后停止且不重发", async () => {
  const pending = deferred();
  let reads = 0;
  let emitted = 0;
  let closed = 0;
  const driver = new SyntheticGatewayDriver();
  const gateway = new ScheduledGateway(
    options,
    () => ({
      connect: (signal) => driver.connect(signal),
      read: (signal) => {
        reads += 1;
        return driver.read(signal);
      },
      close: async () => {
        closed += 1;
        await driver.close();
      },
    }),
    () => {
      emitted += 1;
      return pending.promise;
    },
  );
  const result = await gateway.run();
  assert.equal(result.code, "OUTPUT_TIMEOUT");
  assert.equal(result.cleanup, "CLOSED");
  assert.equal(result.quarantined, true);
  assert.equal(result.deliveredBatches, 0);
  pending.resolve();
  await delay(5);
  assert.deepEqual([reads, emitted, closed], [1, 1, 1]);
});

void test("输出拒绝不会自动重放或重连", async () => {
  let created = 0;
  const gateway = new ScheduledGateway(
    options,
    () => {
      created += 1;
      return new SyntheticGatewayDriver();
    },
    () => Promise.reject(new Error("模拟输出失败")),
  );
  const result = await gateway.run();
  assert.equal(result.code, "OUTPUT_FAILED");
  assert.equal(result.cleanup, "CLOSED");
  assert.equal(result.retries, 0);
  assert.equal(created, 1);
});

void test("关闭失败保留原连接故障并禁止新驱动", async () => {
  let created = 0;
  const gateway = new ScheduledGateway(
    options,
    () => {
      created += 1;
      return driverWith({
        connect: () => Promise.reject(new Error("模拟连接失败")),
        close: () => Promise.reject(new Error("模拟关闭失败")),
      });
    },
    () => {},
  );
  const result = await gateway.run();
  assert.equal(result.code, "CONNECT_FAILED");
  assert.equal(result.cleanup, "FAILED");
  assert.equal(result.quarantined, true);
  assert.equal(created, 1);
});

void test("关闭长期挂起也必须隔离，不报告正常完成", async () => {
  const pending = deferred();
  const gateway = new ScheduledGateway(
    { ...options, batchLimit: 1 },
    () =>
      driverWith({
        close: () => pending.promise,
      }),
    () => {},
  );
  const result = await gateway.run();
  assert.equal(result.code, "COMPLETED");
  assert.equal(result.cleanup, "TIMEOUT");
  assert.equal(result.quarantined, true);
  pending.resolve();
});

void test("首批映射不完整时拒绝输出并停止，不重试非法契约", async () => {
  let emitted = 0;
  const driver = new SyntheticGatewayDriver();
  const gateway = new ScheduledGateway(
    options,
    () => ({
      connect: (signal) => driver.connect(signal),
      read: async (signal) => (await driver.read(signal)).slice(0, 1),
      close: () => driver.close(),
    }),
    () => {
      emitted += 1;
    },
  );
  const result = await gateway.run();
  assert.equal(result.code, "INVALID_BATCH");
  assert.equal(result.cleanup, "CLOSED");
  assert.equal(result.retries, 0);
  assert.equal(emitted, 0);
});

void test("持续采集收到停止请求后取消间隔并正常释放", async () => {
  const entered = deferred();
  let count = 0;
  const gateway = new ScheduledGateway(
    { ...options, batchLimit: null, intervalMs: 1000 },
    () => new SyntheticGatewayDriver(),
    () => {
      count += 1;
      entered.resolve();
    },
  );
  const running = gateway.run();
  await entered.promise;
  await delay(5);
  gateway.stop();
  const result = await running;
  assert.equal(result.code, "STOPPED");
  assert.equal(result.cleanup, "CLOSED");
  assert.equal(result.quarantined, false);
  assert.equal(count, 1);
});

void test(
  "真实持续子进程超过三批后通过 SIGTERM 正常退出",
  {
    skip: process.platform === "win32" ? "Windows 信号退出须在实际控制台专项验收" : false,
    timeout: 12000,
  },
  async () => {
    const entry = fileURLToPath(new URL("../src/main.ts", import.meta.url));
    const flags = process.execArgv.filter(
      (flag) =>
        flag === "--experimental-strip-types" || flag === "--disable-warning=ExperimentalWarning",
    );
    const child = spawn(process.execPath, [...flags, entry, "--continuous"], {
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
    });
    let stdout = "";
    let stderr = "";
    const exited = new Promise((resolve, reject) => {
      child.once("error", reject);
      child.once("close", (code, signal) => resolve({ code, signal }));
    });
    const watchdog = setTimeout(() => {
      child.kill("SIGKILL");
    }, 10000);
    try {
      child.stdout.setEncoding("utf8");
      child.stderr.setEncoding("utf8");
      child.stdout.on("data", (chunk) => {
        stdout += chunk;
        if (stdout.split("\n").length >= 5) child.kill("SIGTERM");
      });
      child.stderr.on("data", (chunk) => {
        stderr += chunk;
      });
      assert.deepEqual(await exited, { code: 0, signal: null });
      const records = stdout
        .trimEnd()
        .split("\n")
        .map((line) => JSON.parse(line));
      assert.equal(records.length, 4);
      assert.deepEqual(
        records.map(({ batch }) => batch.batchSequence),
        [1, 2, 3, 4],
      );
      assert.ok(records.every(({ mode }) => mode === "SIMULATION"));
      assert.equal(stderr, "");
    } finally {
      clearTimeout(watchdog);
      if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
    }
  },
);
