import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import test from "node:test";
import {
  claimGatewayTrustRetainedConnection,
  createGatewayTrustRetainedDeadline,
} from "./gateway-trust-db-retained-deadline.mjs";
import {
  consumeGatewayTrustRetainedIdentityCandidate,
  gatewayTrustRetainedIdentitySql,
  reviewGatewayTrustRetainedIdentityPair,
} from "./gateway-trust-db-retained-identity.mjs";
import { openGatewayTrustPsql } from "./gateway-trust-db-psql.mjs";

const deadlineFailure = /保留连接截止无效或已耗尽/u;
const identityFailure = /保留事务身份不一致/u;
const limits = { openMs: 1000, queryMs: 500, closeMs: 500, maxBytes: 2048 };
const sql = "SELECT 1 AS value";
/** @type {readonly import("./gateway-trust-db-psql.mjs").Statement[]} 固定替身语句。 */
const statements = [{ sql, command: "SELECT" }];

function clock() {
  let current = 100;
  return {
    deadline: createGatewayTrustRetainedDeadline({ totalMs: 2000, cleanupMs: 800 }, () => current),
    /** @param {number} ms 推进的测试时钟。 */
    advance: (ms) => {
      current += ms;
    },
  };
}

// 真实本地 Node 子进程模拟固定 psql 协议，不使用 Docker 或数据库。
const fixture = String.raw`
const readline = require("node:readline");
const input = readline.createInterface({ input: process.stdin });
const mode = process.argv[1];
input.on("line", (line) => {
  if (line === "\\q") {
    if (mode === "hang-close") setInterval(() => {}, 1000);
    else process.exit(0);
    return;
  }
  if (!line.startsWith("\\echo ")) return;
  const [, token, phase] = line.split(" ");
  if (phase === "ready") {
    process.stdout.write(token + " ready\n");
    return;
  }
  if (mode === "hang-query") return;
  const row = mode === "identity" ? process.argv[2] : '{"value":1}';
  process.stdout.write(row + "\n" + token + " 00000 1\n");
});
input.on("close", () => { if (mode !== "hang-close") process.exit(0); });
`;

function processFixture(mode = "normal") {
  /** @type {import("node:child_process").ChildProcessWithoutNullStreams | undefined} 已启动的测试进程。 */
  let child;
  /** @type {Promise<unknown[]> | undefined} 实际进程退出事件。 */
  let completion;
  let starts = 0;
  let closed = false;
  return {
    start: () => {
      starts++;
      child = spawn(process.execPath, ["-e", fixture, mode, JSON.stringify(identity())], {
        stdio: ["pipe", "pipe", "pipe"],
        shell: false,
        windowsHide: true,
      });
      completion = once(child, "close");
      child.once("close", () => {
        closed = true;
      });
      return child;
    },
    getStarts: () => starts,
    isClosed: () => closed,
    cleanup: async () => {
      if (child && !closed) child.kill("SIGKILL");
      if (completion) await completion;
    },
  };
}

void test("统一截止共享同一时钟且保留清理预算，不随第二次连接重置", () => {
  const f = clock();
  assert.equal(f.deadline.workRemaining(8000), 1200);
  const first = claimGatewayTrustRetainedConnection(f.deadline);
  f.advance(400);
  assert.equal(first.workRemaining(8000), 800);
  assert.equal(first.cleanupRemaining(3000), 1600);
  assert.throws(() => claimGatewayTrustRetainedConnection(f.deadline), deadlineFailure);
  first.finish(true);
  const second = claimGatewayTrustRetainedConnection(f.deadline);
  f.advance(800);
  assert.equal(second.workRemaining(8000), 0);
  assert.equal(second.cleanupRemaining(3000), 800);
  second.finish(true);
  assert.throws(() => claimGatewayTrustRetainedConnection(f.deadline), deadlineFailure);
  assert.equal(first.workRemaining(8000), 0);
});

void test("非法预算、伪造截止、失败及倒退时钟永久拒绝新连接", () => {
  for (const budget of [
    { totalMs: 60001, cleanupMs: 12000 },
    { totalMs: 60000, cleanupMs: 12001 },
    { totalMs: 100, cleanupMs: 100 },
    { totalMs: 500, cleanupMs: 0 },
    { totalMs: 500.5, cleanupMs: 100 },
  ])
    assert.throws(() => createGatewayTrustRetainedDeadline(budget), deadlineFailure);
  const f = clock();
  assert.throws(() => claimGatewayTrustRetainedConnection({ ...f.deadline }), deadlineFailure);
  const scope = claimGatewayTrustRetainedConnection(f.deadline);
  scope.finish(false);
  assert.throws(() => scope.finish(true), deadlineFailure);
  assert.throws(() => claimGatewayTrustRetainedConnection(f.deadline), deadlineFailure);
  const other = clock();
  other.advance(-1);
  assert.equal(other.deadline.workRemaining(100), 0);
  other.advance(500);
  assert.equal(other.deadline.cleanupRemaining(100), 0);
  assert.throws(() => claimGatewayTrustRetainedConnection(other.deadline), deadlineFailure);
});

void test("清理截止耗尽不能签发正常结束且不重置预算", () => {
  const f = clock();
  const scope = claimGatewayTrustRetainedConnection(f.deadline);
  f.advance(2000);
  assert.equal(scope.cleanupRemaining(100), 0);
  assert.throws(() => scope.finish(true), deadlineFailure);
  assert.throws(() => claimGatewayTrustRetainedConnection(f.deadline), deadlineFailure);
});

void test("真实本地传输使用同一截止串行打开两次并拒绝第三次", async (t) => {
  const f = clock();
  const a = processFixture();
  const b = processFixture();
  const c = processFixture();
  t.after(async () => {
    await a.cleanup();
    await b.cleanup();
    await c.cleanup();
  });
  const first = await openGatewayTrustPsql(a.start, statements, limits, f.deadline);
  await assert.rejects(
    openGatewayTrustPsql(b.start, statements, limits, f.deadline),
    deadlineFailure,
  );
  assert.equal(b.getStarts(), 0);
  assert.deepEqual(await first.query(sql), { command: "SELECT", rows: [{ value: 1 }] });
  f.advance(200);
  await first.close();
  assert.equal(a.isClosed(), true);
  const second = await openGatewayTrustPsql(b.start, statements, limits, f.deadline);
  assert.deepEqual(await second.query(sql), { command: "SELECT", rows: [{ value: 1 }] });
  await second.close();
  assert.equal(b.isClosed(), true);
  await assert.rejects(
    openGatewayTrustPsql(c.start, statements, limits, f.deadline),
    deadlineFailure,
  );
  assert.equal(c.getStarts(), 0);
});

void test("已耗尽工作预算在打开前拒绝且不启动子进程", async () => {
  const f = clock();
  const child = processFixture();
  f.advance(1200);
  await assert.rejects(
    openGatewayTrustPsql(child.start, statements, limits, f.deadline),
    deadlineFailure,
  );
  assert.equal(child.getStarts(), 0);
});

void test("在途结果迟到时拒绝，关闭后不能打开观察连接", async (t) => {
  const f = clock();
  const child = processFixture();
  const next = processFixture();
  t.after(async () => {
    await child.cleanup();
    await next.cleanup();
  });
  const connection = await openGatewayTrustPsql(child.start, statements, limits, f.deadline);
  const pending = connection.query(sql);
  f.advance(1200);
  await assert.rejects(pending, /统一连接工作预算耗尽/u);
  await assert.rejects(connection.query(sql), /连接状态无效/u);
  await assert.rejects(connection.close(), /正常关闭未确认/u);
  assert.equal(child.isClosed(), true);
  await assert.rejects(
    openGatewayTrustPsql(next.start, statements, limits, f.deadline),
    deadlineFailure,
  );
  assert.equal(next.getStarts(), 0);
});

void test("累计截止不足时不再写入新查询，清理不冒充正常成功", async (t) => {
  const f = clock();
  const child = processFixture();
  t.after(() => child.cleanup());
  const connection = await openGatewayTrustPsql(child.start, statements, limits, f.deadline);
  f.advance(1200);
  await assert.rejects(connection.query(sql), /统一连接工作预算耗尽/u);
  await assert.rejects(connection.close(), /正常关闭未确认/u);
  assert.equal(child.isClosed(), true);
});

void test("清理预算已经耗尽时拒绝正常关闭且不允许后续连接", async (t) => {
  const f = clock();
  const child = processFixture("hang-close");
  const next = processFixture();
  t.after(async () => {
    await child.cleanup();
    await next.cleanup();
  });
  const connection = await openGatewayTrustPsql(child.start, statements, limits, f.deadline);
  f.advance(2000);
  await assert.rejects(connection.close(), /子进程回收未确认/u);
  await child.cleanup();
  assert.equal(child.isClosed(), true);
  await assert.rejects(
    openGatewayTrustPsql(next.start, statements, limits, f.deadline),
    deadlineFailure,
  );
  assert.equal(next.getStarts(), 0);
});

function identity() {
  return {
    database: "adui_scada_gateway_trust_lab",
    role: "adui_scada_gateway_lab_owner",
    sessionRole: "adui_scada_gateway_lab_owner",
    version: "190000",
    systemIdentifier: "7654321098765432101",
    backendPid: 123,
    backendStartMicros: "1797240000000000",
    transactionStartMicros: "1797240001000000",
    scramAuthenticated: true,
    loopback: true,
    readBoundaryMatched: true,
    serverSettingsMatched: true,
  };
}

/** @param {object} row 固定查询合成行。 */
const result = (row = identity()) => ({ command: "SELECT", rows: [row] });

void test("固定事务四元身份查询复用严格原生投影，不接收任意 SQL", () => {
  assert.match(gatewayTrustRetainedIdentitySql, /^SELECT /u);
  assert.match(
    gatewayTrustRetainedIdentitySql,
    /pg_catalog\.pg_stat_activity activity WHERE activity\.pid = pg_catalog\.pg_backend_pid\(\)/u,
  );
  assert.match(gatewayTrustRetainedIdentitySql, /activity\.backend_start/u);
  assert.match(gatewayTrustRetainedIdentitySql, /pg_catalog\.transaction_timestamp\(\)/u);
  assert.match(
    gatewayTrustRetainedIdentitySql,
    /pg_catalog\.pg_current_xact_id_if_assigned\(\) IS NULL/u,
  );
  assert.match(
    gatewayTrustRetainedIdentitySql,
    /system_user = 'scram-sha-256:adui_scada_gateway_lab_owner'/u,
  );
  assert.equal(gatewayTrustRetainedIdentitySql.includes(";"), false);
});

void test("四元身份一致仅签发脱敏候选且私有后端身份只能消费一次", () => {
  const report = reviewGatewayTrustRetainedIdentityPair(result(), result());
  assert.deepEqual(report, {
    systemIdentifier: identity().systemIdentifier,
    transactionIdentityMatched: true,
    diagnosticOnly: true,
    clusterIdentityVerified: false,
    databaseAccessed: false,
    databaseAuthenticated: false,
    databaseBackendsReclaimed: false,
    databaseAdmissionPassed: false,
    planAdmitted: false,
    databaseWriteAdmitted: false,
    productionAdmitted: false,
  });
  assert.throws(() => consumeGatewayTrustRetainedIdentityCandidate({ ...report }), identityFailure);
  assert.throws(
    () => consumeGatewayTrustRetainedIdentityCandidate(JSON.parse(JSON.stringify(report))),
    identityFailure,
  );
  const saved = consumeGatewayTrustRetainedIdentityCandidate(report);
  assert.deepEqual(saved, {
    systemIdentifier: identity().systemIdentifier,
    backendPid: 123,
    backendStartMicros: identity().backendStartMicros,
    transactionStartMicros: identity().transactionStartMicros,
  });
  assert.equal(Object.isFrozen(saved), true);
  assert.throws(() => consumeGatewayTrustRetainedIdentityCandidate(report), identityFailure);
});

void test("任一四元身份漂移均拒绝，不使用外部预期集群标识", () => {
  for (const change of [
    { systemIdentifier: "7654321098765432102" },
    { backendPid: 124 },
    { backendStartMicros: "1797240000000001" },
    { transactionStartMicros: "1797240001000001" },
  ])
    assert.throws(
      () => reviewGatewayTrustRetainedIdentityPair(result(), result({ ...identity(), ...change })),
      identityFailure,
    );
});

void test("身份范围、固定认证、事务边界及额外字段异常均拒绝", () => {
  for (const change of [
    { systemIdentifier: "18446744073709551616" },
    { systemIdentifier: "01" },
    { backendPid: 2147483648 },
    { backendPid: 0 },
    { backendStartMicros: "9223372036854775808" },
    { transactionStartMicros: "1797239999999999" },
    { transactionStartMicros: 1797240001000000 },
    { role: "postgres" },
    { scramAuthenticated: false },
    { loopback: false },
    { readBoundaryMatched: false },
    { serverSettingsMatched: false },
    { version: "190001" },
    { unexpected: "不应回显的内容" },
  ])
    assert.throws(
      () => reviewGatewayTrustRetainedIdentityPair(result({ ...identity(), ...change }), result()),
      identityFailure,
    );
  for (const invalid of [
    null,
    { command: "SELECT", rows: [] },
    { command: "ROLLBACK", rows: [identity()] },
    { ...result(), extra: true },
  ]) {
    assert.throws(() => reviewGatewayTrustRetainedIdentityPair(invalid, result()), identityFailure);
  }
});

void test("固定身份查询通过同一实际本地管道双读并仅产生离线候选", async (t) => {
  const f = clock();
  const child = processFixture("identity");
  t.after(() => child.cleanup());
  const connection = await openGatewayTrustPsql(
    child.start,
    [{ sql: gatewayTrustRetainedIdentitySql, command: "SELECT" }],
    limits,
    f.deadline,
  );
  const before = await connection.query(gatewayTrustRetainedIdentitySql);
  const after = await connection.query(gatewayTrustRetainedIdentitySql);
  await connection.close();
  const report = reviewGatewayTrustRetainedIdentityPair(before, after);
  assert.equal(report.transactionIdentityMatched, true);
  assert.equal(report.databaseAuthenticated, false);
  assert.equal(report.databaseBackendsReclaimed, false);
  assert.equal(child.isClosed(), true);
  assert.equal(child.getStarts(), 1);
});

void test("打开期间同步耗尽工作预算时拒绝握手并回收本地进程", async (t) => {
  const f = clock();
  const child = processFixture();
  t.after(() => child.cleanup());
  await assert.rejects(
    openGatewayTrustPsql(
      () => {
        const started = child.start();
        f.advance(1200);
        return started;
      },
      statements,
      limits,
      f.deadline,
    ),
    /统一连接工作预算耗尽/u,
  );
  assert.equal(child.isClosed(), true);
  assert.throws(() => claimGatewayTrustRetainedConnection(f.deadline), deadlineFailure);
});

void test("挂起查询受累计剩余时间限制并且不能继续查询", async (t) => {
  const f = clock();
  const child = processFixture("hang-query");
  t.after(() => child.cleanup());
  const connection = await openGatewayTrustPsql(child.start, statements, limits, f.deadline);
  f.advance(1175);
  await assert.rejects(connection.query(sql), /查询超时/u);
  await assert.rejects(connection.query(sql), /连接状态无效/u);
  await assert.rejects(connection.close(), /正常关闭未确认/u);
  assert.equal(child.isClosed(), true);
  assert.throws(() => claimGatewayTrustRetainedConnection(f.deadline), deadlineFailure);
});
