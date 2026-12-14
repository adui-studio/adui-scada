import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import test from "node:test";
import { gatewayTrustBootstrap as bootstrap } from "./gateway-trust-db-bootstrap.mjs";
import { listGatewayTrustInitialStatements } from "./gateway-trust-db-initial.mjs";
import { buildGatewayTrustPsqlArgs } from "./gateway-trust-db-psql.mjs";
import {
  createGatewayTrustRetainedAuthRegistry,
  gatewayTrustRetainedAuthTarget as target,
} from "./gateway-trust-db-retained-auth-state.mjs";
import { gatewayTrustRetainedIdentitySql } from "./gateway-trust-db-retained-identity.mjs";
import {
  createGatewayTrustRetainedRecoveryCandidate,
  listGatewayTrustRetainedInitialStatements,
} from "./gateway-trust-db-retained-recovery.mjs";
import { emptyKeys } from "./prisma8-fresh-empty-preflight.mjs";

const fingerprint = "a".repeat(64);
const identifier = "7654321098765432101";
const statements = listGatewayTrustRetainedInitialStatements();
const selects = statements.filter((statement) => statement.command === "SELECT");
const opening = statements.filter(
  (statement) => statement.command === "BEGIN" || statement.command === "SET",
);
/** @param {number} index 固定查询索引。 */
function selectAt(index) {
  const statement = selects[index];
  assert.ok(statement);
  return statement;
}
const catalog = Object.freeze({
  initialRolesMatched: true,
  initialDatabasesMatched: true,
  initialLocaleMatched: true,
  initialSchemasMatched: true,
  initialPublicAclMatched: true,
  noRoleSettings: true,
  noOtherClientSessions: true,
  noPreparedTransactions: true,
  noReplicationSlots: true,
});
/** @typedef {Parameters<typeof createGatewayTrustRetainedRecoveryCandidate>[1]} StartFixture 本地子进程工厂。 */
/** @typedef {Parameters<typeof createGatewayTrustRetainedRecoveryCandidate>[2]} ReadProcessFixture 固定进程证据替身。 */
/** @typedef {Parameters<StartFixture>[1]} Phase 固定两次连接阶段。 */
/** @typedef {{sql: string, command: string, row?: Record<string, unknown>, badTag?: boolean}} Step 模拟管道预期请求及结果。 */

/** @param {Phase} phase 当前模拟连接。 */
function identity(phase) {
  return {
    database: bootstrap.database,
    role: bootstrap.owner,
    sessionRole: bootstrap.owner,
    version: "190000",
    systemIdentifier: identifier,
    backendPid: phase === "primary" ? 101 : 102,
    backendStartMicros: phase === "primary" ? "1797240000000000" : "1797240002000000",
    transactionStartMicros: phase === "primary" ? "1797240001000000" : "1797240003000000",
    scramAuthenticated: true,
    loopback: true,
    readBoundaryMatched: true,
    serverSettingsMatched: true,
  };
}

/** @param {Phase} phase 当前模拟连接。 @param {string} mode 故障类型。 @returns {Step[]} 固定十六条查询计划。 */
function plan(phase, mode) {
  const first = identity(phase);
  if (phase === "primary" && mode === "invalid-first") first.scramAuthenticated = false;
  if (phase === "observer" && mode === "other-cluster")
    first.systemIdentifier = "7654321098765432102";
  if (phase === "observer" && mode === "reused-pid") first.backendPid = 101;
  const last = { ...first };
  if (phase === "primary" && mode === "identity-drift")
    last.transactionStartMicros = "1797240001000001";
  /** @type {Record<string, boolean>} 末次目录替身可注入单字段异常。 */
  const secondCatalog = { ...catalog };
  if (phase === "primary" && mode === "catalog-drift")
    secondCatalog.initialPublicAclMatched = false;
  if (phase === "observer" && mode === "other-session") secondCatalog.noOtherClientSessions = false;
  return [
    ...opening,
    { ...selectAt(0), row: first },
    { ...selectAt(1), row: catalog },
    { ...selectAt(2), row: { hbaFileMatched: true } },
    { ...selectAt(3), row: Object.fromEntries(emptyKeys.map((key) => [key, false])) },
    { ...selectAt(1), row: secondCatalog },
    { ...selectAt(2), row: { hbaFileMatched: true } },
    { ...selectAt(3), row: Object.fromEntries(emptyKeys.map((key) => [key, false])) },
    { ...selectAt(0), row: last },
    {
      sql: "ROLLBACK",
      command: "ROLLBACK",
      badTag: phase === "primary" && mode === "rollback-failed",
    },
  ];
}

// 真实本地 Node 子进程，仅模拟固定 psql 结果帧；不连接 Docker 或 PostgreSQL。
const program = String.raw`
const readline = require("node:readline");
const { steps, allowEarlyRollback, badClose } = JSON.parse(process.argv[1]);
const input = readline.createInterface({ input: process.stdin });
let lines = [];
let index = 0;
let rolledBack = false;
input.on("line", (line) => {
  if (line === "\\q") {
    process.exit(rolledBack && (allowEarlyRollback || index === steps.length) && !badClose ? 0 : 7);
    return;
  }
  if (!line.startsWith("\\echo ")) { lines.push(line); return; }
  const [, token, state] = line.split(" ");
  if (state === "ready" && lines.length === 0 && index === 0) {
    process.stdout.write(token + " ready\n");
    return;
  }
  if (rolledBack) process.exit(8);
  const text = lines.join("\n");
  lines = [];
  let step = steps[index];
  if (allowEarlyRollback && text === "ROLLBACK;") step = steps.at(-1);
  if (!step) process.exit(9);
  const expected = step.command === "SELECT"
    ? "SELECT pg_catalog.row_to_json(q)::text FROM (" + step.sql + ") AS q;"
    : step.sql + ";";
  if (text !== expected) process.exit(10);
  index++;
  if (step.command === "ROLLBACK") rolledBack = true;
  const row = step.command === "SELECT" ? JSON.stringify(step.row) : step.badTag ? "COMMIT" : step.command;
  process.stdout.write(row + "\n" + token + " 00000 " + (step.command === "SELECT" ? "1" : "0") + "\n");
});
`;

/** @param {string} mode 故障类型。 */
function fixture(mode = "normal") {
  const host = createGatewayTrustRetainedAuthRegistry();
  const run = () => ({ status: 0, stdout: "" });
  let reads = 0;
  const record = host.register(run, () => {
    reads++;
    return mode === "host-drift" && reads >= 5 ? "b".repeat(64) : fingerprint;
  });
  /** @type {Phase[]} 实际本地子进程启动顺序。 */
  const starts = [];
  /** @type {Phase[]} 实际本地子进程关闭顺序。 */
  const closes = [];
  /** @type {number[]} 固定进程读取 PID 顺序。 */
  const processReads = [];
  /** @type {{child: import("node:child_process").ChildProcessWithoutNullStreams, done: Promise<unknown[]>}[]} 测试进程台账。 */
  const children = [];

  /** @type {StartFixture} 本地模拟进程工厂。 */
  const start = (args, phase) => {
    assert.deepEqual(
      args,
      buildGatewayTrustPsqlArgs(bootstrap, target.databaseId, bootstrap.owner),
    );
    assert.ok(Object.isFrozen(args));
    assert.equal(phase, starts.length === 0 ? "primary" : "observer");
    if (phase === "observer") {
      assert.deepEqual(closes, ["primary"]);
      assert.deepEqual(processReads, [101, 101, 101]);
      if (mode === "observer-open-failed") throw new Error("模拟敏感诊断 secret");
    }
    starts.push(phase);
    const child = spawn(
      process.execPath,
      [
        "-e",
        program,
        JSON.stringify({
          steps: plan(phase, mode),
          allowEarlyRollback: mode !== "normal" && mode !== "host-drift",
          badClose: mode === phase + "-close-failed",
        }),
      ],
      { stdio: ["pipe", "pipe", "pipe"], shell: false, windowsHide: true },
    );
    child.once("close", () => {
      closes.push(phase);
    });
    const done = once(child, "close");
    children.push({ child, done });
    return child;
  };

  /** @type {ReadProcessFixture} 仅模拟固定 PID 元数据，严格区分明确不存在与读取失败。 */
  const readProcess = (request, timeout) => {
    processReads.push(request.pid);
    const index = processReads.length;
    assert.ok(Object.isFrozen(request));
    assert.ok(Number.isSafeInteger(timeout) && timeout > 0 && timeout <= 5000);
    assert.deepEqual(request, {
      creationId: target.creationId,
      databaseId: target.databaseId,
      hostFingerprint: fingerprint,
      pid: [1, 2, 3, 6].includes(index) ? 101 : 102,
    });
    assert.deepEqual(closes, index < 3 ? [] : index < 6 ? ["primary"] : ["primary", "observer"]);
    const common = {
      ...request,
      namespaceInode: "4026533000",
      postmasterPid: 1,
      postmasterStartTicks: "10000",
      postmasterName: "postgres",
    };
    const present = {
      ...common,
      state: "present",
      parentPid: 1,
      startTicks: request.pid === 101 ? "10100" : "10200",
      processName: "postgres",
    };
    if (mode === "permission" && index === 3) throw new Error("模拟不可读取 secret");
    if (mode === "wrong-generation" && index === 1)
      return { ...present, creationId: "f".repeat(32) };
    if (mode === "parent-drift" && index === 1) return { ...present, parentPid: 2 };
    if (mode === "process-reuse" && index === 2) return { ...present, startTicks: "10101" };
    if (mode === "namespace-drift" && index === 4)
      return { ...present, namespaceInode: "4026533001" };
    if (mode === "postmaster-drift" && index === 6)
      return { ...common, state: "absent", absence: "ENOENT", postmasterStartTicks: "10001" };
    if (mode === "extra-process-field" && index === 1) return { ...present, extra: "secret" };
    if ((mode === "primary-present" && index === 3) || (mode === "observer-present" && index === 7))
      return present;
    return [1, 2, 4, 5].includes(index)
      ? present
      : { ...common, state: "absent", absence: "ENOENT" };
  };
  const candidate = createGatewayTrustRetainedRecoveryCandidate(
    (port, original) => host.beginCluster(port, original),
    start,
    readProcess,
  );
  return {
    run,
    record,
    candidate,
    starts,
    closes,
    processReads,
    getReads: () => reads,
    async cleanup() {
      for (const { child, done } of children) {
        if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
        await done;
      }
    },
  };
}

void test("保留初始语句只替换旧身份投影且完整复用六项设置和三类目录", () => {
  const original = listGatewayTrustInitialStatements();
  assert.equal(statements.length, 12);
  assert.equal(selects[0]?.sql, gatewayTrustRetainedIdentitySql);
  assert.notEqual(selects[0]?.sql, original[7]?.sql);
  assert.deepEqual(
    statements.filter((_, index) => index !== 7),
    original.filter((_, index) => index !== 7),
  );
  assert.ok(
    Object.isFrozen(statements) && statements.every((statement) => Object.isFrozen(statement)),
  );
  assert.equal(emptyKeys.length, 23);
});

void test("两个真实本地管道串行完成完整事务、四元身份和七次独立进程投影", async (t) => {
  const f = fixture();
  t.after(() => f.cleanup());
  const report = await f.candidate.verify(f.run, f.record);
  assert.deepEqual(f.starts, ["primary", "observer"]);
  assert.deepEqual(f.closes, ["primary", "observer"]);
  assert.deepEqual(f.processReads, [101, 101, 101, 102, 102, 101, 102]);
  assert.equal(f.getReads(), 6);
  assert.deepEqual(report, {
    status: "GATEWAY_TRUST_RETAINED_RECOVERY_CANDIDATE_CHECKED",
    creationId: target.creationId,
    databaseId: target.databaseId,
    hostFingerprint: fingerprint,
    systemIdentifier: identifier,
    registrationConsumed: true,
    transactionIdentityMatched: true,
    initialQueryEvidenceMatched: true,
    checkedEmptyCategories: 23,
    primaryLocalCloseConfirmed: true,
    observerLocalCloseConfirmed: true,
    recoveryEvidenceCandidateMatched: true,
    hostBoundaryMatched: true,
    diagnosticOnly: true,
    clusterIdentityVerified: false,
    credentialContentsRead: false,
    credentialContentVerified: false,
    credentialAccessAdmitted: false,
    atomicOpenVerified: false,
    databaseAccessed: false,
    databaseAuthenticated: false,
    databaseWritten: false,
    databaseBackendsReclaimed: false,
    reusableSession: false,
    startupAdmitted: false,
    databaseAdmissionPassed: false,
    planAdmitted: false,
    databaseWriteAdmitted: false,
    productionAdmitted: false,
  });
  assert.ok(Object.isFrozen(report));
  await assert.rejects(f.candidate.verify(f.run, f.record), /已使用/u);
});

void test("复制宿主登记在启动前拒绝且失败不得重复消费", async () => {
  const f = fixture();
  await assert.rejects(f.candidate.verify(f.run, { ...f.record }), /宿主登记消费/u);
  await assert.rejects(f.candidate.verify(f.run, f.record), /已使用/u);
  assert.deepEqual(f.starts, []);
  assert.equal(f.getReads(), 2);
});

void test("主连接首次认证、末次四元身份或第二轮目录漂移阻断观察连接", async (t) => {
  for (const mode of ["invalid-first", "identity-drift", "catalog-drift"]) {
    const f = fixture(mode);
    t.after(() => f.cleanup());
    await assert.rejects(f.candidate.verify(f.run, f.record), /主连接初始只读事务及关闭/u);
    assert.deepEqual(f.starts, ["primary"]);
    assert.deepEqual(f.closes, ["primary"]);
    assert.deepEqual(f.processReads, mode === "invalid-first" ? [] : [101]);
    assert.equal(f.getReads(), 6);
  }
});

void test("主连接回滚标签或本地关闭异常不能进入观察连接", async (t) => {
  for (const mode of ["rollback-failed", "primary-close-failed"]) {
    const f = fixture(mode);
    t.after(() => f.cleanup());
    await assert.rejects(f.candidate.verify(f.run, f.record), /主连接初始只读事务及关闭/u);
    assert.deepEqual(f.starts, ["primary"]);
    assert.deepEqual(f.closes, ["primary"]);
    assert.deepEqual(f.processReads, [101, 101]);
    assert.equal(f.getReads(), 6);
  }
});

void test("存活进程错误代次、父进程、额外字段及启动标识漂移均拒绝", async (t) => {
  for (const mode of ["wrong-generation", "parent-drift", "extra-process-field", "process-reuse"]) {
    const f = fixture(mode);
    t.after(() => f.cleanup());
    await assert.rejects(f.candidate.verify(f.run, f.record), /主连接初始只读事务及关闭/u);
    assert.deepEqual(f.starts, ["primary"]);
    assert.deepEqual(f.closes, ["primary"]);
    assert.deepEqual(f.processReads, mode === "process-reuse" ? [101, 101] : [101]);
    assert.equal(f.getReads(), 6);
  }
});

void test("主后端未消失或读取权限失败均不启动观察连接且诊断脱敏", async (t) => {
  for (const mode of ["primary-present", "permission"]) {
    const f = fixture(mode);
    t.after(() => f.cleanup());
    await assert.rejects(f.candidate.verify(f.run, f.record), {
      message: "可信采集保留集群回收候选失败：主后端关闭后独立消失证据；保留现场，禁止重试",
    });
    assert.deepEqual(f.starts, ["primary"]);
    assert.deepEqual(f.processReads, [101, 101, 101]);
    assert.equal(f.getReads(), 6);
  }
});

void test("观察连接错集群、复用 PID、命名空间漂移及存在其他客户端均拒绝", async (t) => {
  for (const mode of ["other-cluster", "reused-pid", "namespace-drift", "other-session"]) {
    const f = fixture(mode);
    t.after(() => f.cleanup());
    await assert.rejects(f.candidate.verify(f.run, f.record), /独立观察连接初始只读事务及关闭/u);
    assert.deepEqual(f.starts, ["primary", "observer"]);
    assert.deepEqual(f.closes, ["primary", "observer"]);
    assert.deepEqual(
      f.processReads,
      mode === "other-cluster" || mode === "reused-pid" ? [101, 101, 101] : [101, 101, 101, 102],
    );
    assert.equal(f.getReads(), 6);
  }
});

void test("观察连接打开或正常关闭未确认不能进入最终回收候选", async (t) => {
  for (const mode of ["observer-open-failed", "observer-close-failed"]) {
    const f = fixture(mode);
    t.after(() => f.cleanup());
    await assert.rejects(f.candidate.verify(f.run, f.record), /独立观察连接初始只读事务及关闭/u);
    assert.equal(f.getReads(), 6);
    assert.deepEqual(
      f.processReads,
      mode === "observer-open-failed" ? [101, 101, 101] : [101, 101, 101, 102, 102],
    );
    await assert.rejects(f.candidate.verify(f.run, f.record), /已使用/u);
  }
});

void test("两个本地进程均关闭仍须证明末次主进程稳定与观察后端消失", async (t) => {
  for (const mode of ["postmaster-drift", "observer-present"]) {
    const f = fixture(mode);
    t.after(() => f.cleanup());
    await assert.rejects(f.candidate.verify(f.run, f.record), /两后端末次独立消失证据/u);
    assert.deepEqual(f.closes, ["primary", "observer"]);
    assert.deepEqual(
      f.processReads,
      mode === "postmaster-drift"
        ? [101, 101, 101, 102, 102, 101]
        : [101, 101, 101, 102, 102, 101, 102],
    );
    assert.equal(f.getReads(), 6);
  }
});

void test("末次宿主漂移拒绝已匹配的全部离线进程证据", async (t) => {
  const f = fixture("host-drift");
  t.after(() => f.cleanup());
  await assert.rejects(f.candidate.verify(f.run, f.record), /末次宿主复核/u);
  assert.deepEqual(f.processReads, [101, 101, 101, 102, 102, 101, 102]);
  assert.equal(f.getReads(), 6);
});

void test("同一宿主并发登记立即拒绝且只有原两次串行本地连接", async (t) => {
  const f = fixture();
  t.after(() => f.cleanup());
  const pending = f.candidate.verify(f.run, f.record);
  await assert.rejects(f.candidate.verify(f.run, f.record), /已使用/u);
  await pending;
  assert.deepEqual(f.starts, ["primary", "observer"]);
  assert.deepEqual(f.closes, ["primary", "observer"]);
  assert.equal(f.getReads(), 6);
});
