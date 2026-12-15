import assert from "node:assert/strict";
import test from "node:test";
import {
  createGatewayTrustRetainedAuthRegistry,
  gatewayTrustRetainedAuthTarget as target,
} from "./gateway-trust-db-retained-auth-state.mjs";
import { createGatewayTrustRetainedProcessBoundaryCandidate } from "./gateway-trust-db-retained-process-boundary.mjs";

/** @typedef {Parameters<typeof createGatewayTrustRetainedProcessBoundaryCandidate>[1]} ReadFixture 合成读取端口。 */
/** @typedef {Parameters<ReadFixture>[0]} Phase 固定阶段。 */
const fingerprint = "a".repeat(64);
const phases = [
  "primary-bind",
  "primary-check",
  "primary-reaped",
  "observer-bind",
  "observer-check",
  "primary-final",
  "observer-reaped",
  "release",
];
const namespace = "4026533000";
const owner = "adui_scada_gateway_lab_owner";

/** @param {number} pid 固定容器内合成 PID。 @param {number} parentPid 父进程。 */
function processFixture(pid, parentPid) {
  const pidfd = Object.freeze({});
  const directory = Object.freeze({});
  return {
    pid,
    parentPid,
    namespaceInode: namespace,
    startTicks: String(10000 + pid),
    name: "postgres",
    pidfd,
    directory,
    lookupBefore: directory,
    lookupAfter: directory,
    events: 0,
    state: "S",
  };
}

/** @param {number} pid 合成事务 PID。 */
function transaction(pid) {
  return {
    command: "SELECT",
    rows: [
      {
        database: "adui_scada_gateway_trust_lab",
        role: owner,
        sessionRole: owner,
        version: "190000",
        systemIdentifier: "7654321098765432101",
        backendPid: pid,
        backendStartMicros: pid === 101 ? "1797240000000000" : "1797240002000000",
        transactionStartMicros: pid === 101 ? "1797240001000000" : "1797240003000000",
        scramAuthenticated: true,
        loopback: true,
        readBoundaryMatched: true,
        serverSettingsMatched: true,
      },
    ],
  };
}

/** @param {ReturnType<typeof processFixture>} process 原始进程替身。 */
function gone(process) {
  return {
    pid: process.pid,
    pidfd: process.pidfd,
    directory: process.directory,
    events: 17,
    lookupBefore: "ENOENT",
    lookupAfter: "ENOENT",
  };
}

/** @param {string} mode 单个固定故障场景。 */
function fixture(mode = "normal") {
  const registry = createGatewayTrustRetainedAuthRegistry();
  let hostReads = 0;
  let time = 0;
  let getterCalls = 0;
  /** @type {() => void} 可选重入回调。 */
  let reenter = () => {};
  /** @type {Parameters<typeof registry.register>[0]} 只用身份绑定，不执行宿主命令。 */
  const run = () => {
    throw new Error("合成测试禁止实际命令");
  };
  const record = registry.register(run, () =>
    ++hostReads > 4 && mode === "host-drift" ? "b".repeat(64) : fingerprint,
  );
  const main = processFixture(1, 0);
  const primary = processFixture(101, 1);
  const observer = processFixture(102, 1);
  /** @type {Phase[]} 实际读取顺序。 */
  const calls = [];
  /** @type {ReadFixture} 固定合成读取函数。 */
  const read = (phase, request, budget) => {
    calls.push(phase);
    assert.ok(Object.isFrozen(request));
    assert.deepEqual(request, {
      creationId: target.creationId,
      databaseId: target.databaseId,
      hostFingerprint: fingerprint,
      syntheticOnly: true,
    });
    assert.ok(Number.isSafeInteger(budget) && budget > 0 && budget <= 5000);
    if (mode === "late" && phase === "primary-check") time += budget;
    if (mode === "release-late" && phase === "release") time += budget;
    if (mode === "read-failed" && phase === "primary-reaped")
      throw new Error("不可公开的原始诊断 secret");
    if (mode === "reentrant" && phase === "primary-bind") reenter();
    if (phase === "release") {
      const released = [
        observer.directory,
        observer.pidfd,
        primary.directory,
        primary.pidfd,
        main.directory,
        main.pidfd,
      ];
      if (mode === "release-copy") released[0] = Object.freeze({});
      if (mode === "failure-release-copy") released[2] = Object.freeze({});
      return { phase, request, closed: mode !== "release-failed", remaining: 0, released };
    }
    const boundary = {
      filesystem: "proc",
      mountId: "123",
      namespaceInode: namespace,
      readerNamespaceInode: namespace,
      postmaster: { ...main },
    };
    if (phase === "observer-bind" && mode === "namespace-drift")
      boundary.readerNamespaceInode = "4026533001";
    if (phase === "primary-final" && mode === "mount-drift") boundary.mountId = "124";
    if (phase === "observer-reaped" && mode === "main-handle")
      boundary.postmaster.pidfd = Object.freeze({});
    const frame = { phase, request, boundary };
    if (phase === "primary-reaped" || phase === "primary-final" || phase === "observer-reaped") {
      const backend = gone(phase === "observer-reaped" ? observer : primary);
      if (phase === "primary-reaped" && mode === "zombie") backend.events = 1;
      if (phase === "primary-reaped" && mode === "permission") backend.lookupAfter = "EACCES";
      if (phase === "primary-final" && mode === "reappeared") backend.lookupBefore = "present";
      if (phase === "observer-reaped" && mode === "gone-copy") backend.pidfd = Object.freeze({});
      return { ...frame, backend };
    }
    const backend = { ...(phase.startsWith("primary") ? primary : observer) };
    const result = transaction(backend.pid);
    if (
      phase === "primary-check" &&
      (mode === "same-tick-reuse" || mode === "failure-release-copy")
    )
      backend.pidfd = Object.freeze({});
    if (phase === "primary-bind" && mode === "bind-race") backend.lookupAfter = Object.freeze({});
    if (phase === "primary-check" && mode === "directory-reuse") {
      backend.directory = Object.freeze({});
      backend.lookupBefore = backend.directory;
      backend.lookupAfter = backend.directory;
    }
    if (phase === "primary-bind" && mode === "parent") backend.parentPid = 2;
    if (phase === "primary-bind" && mode === "old-tick") backend.startTicks = "1";
    if (phase === "primary-check" && mode === "state-change") backend.state = "R";
    if (phase === "observer-bind" && mode === "same-pid") {
      backend.pid = 101;
      result.rows = transaction(101).rows;
    }
    if (phase === "observer-bind" && mode === "handle-reuse") backend.pidfd = primary.pidfd;
    const row = result.rows[0];
    assert.ok(row);
    if (phase === "observer-bind" && mode === "cluster-drift")
      row.systemIdentifier = "7654321098765432102";
    if (phase === "observer-check" && mode === "transaction-drift")
      row.transactionStartMicros = "1797240003000001";
    if (phase === "primary-bind" && mode === "getter")
      Object.defineProperty(backend, "pid", {
        enumerable: true,
        get() {
          getterCalls++;
          return 101;
        },
      });
    if (phase === "primary-bind" && mode === "proxy")
      return {
        ...frame,
        backend: new Proxy(backend, {
          get() {
            getterCalls++;
            throw new Error("敏感访问器");
          },
        }),
        transaction: result,
      };
    if (phase === "primary-bind" && mode === "request-copy")
      return { ...frame, request: { ...request }, backend, transaction: result };
    return { ...frame, backend, transaction: result };
  };
  const candidate = createGatewayTrustRetainedProcessBoundaryCandidate(
    (port, original) => registry.beginCluster(port, original),
    read,
    () => time,
  );
  reenter = () => assert.throws(() => candidate.verify(run, record), /已使用/u);
  return {
    candidate,
    run,
    record,
    calls,
    hostReads: () => hostReads,
    getterCalls: () => getterCalls,
  };
}

void test("七次固定观察持有三个原进程身份并逆序释放六个合成句柄", () => {
  const f = fixture("state-change");
  const report = f.candidate.verify(f.run, f.record);
  assert.deepEqual(f.calls, phases);
  assert.equal(f.hostReads(), 6);
  assert.equal(report.status, "GATEWAY_TRUST_RETAINED_PROCESS_BOUNDARY_CANDIDATE_CHECKED");
  assert.equal(report.processIdentityCandidateMatched, true);
  assert.equal(report.recoveryEvidenceCandidateMatched, true);
  assert.equal(report.releaseEvidenceCandidateMatched, true);
  assert.equal(report.databaseBackendsReclaimed, false);
  assert.equal(report.databaseAuthenticated, false);
  assert.equal(report.credentialContentsRead, false);
  assert.equal(report.productionAdmitted, false);
  assert.ok(Object.isFrozen(report));
  assert.throws(() => f.candidate.verify(f.run, f.record), /已使用/u);
});

for (const [
  mode,
  stage,
  count,
] of /** @type {readonly [string, string, number][]} 固定故障与预期读取次数。 */ ([
  ["same-tick-reuse", "主后端末次存活", 3],
  ["directory-reuse", "主后端末次存活", 3],
  ["bind-race", "主后端首次绑定", 2],
  ["parent", "主后端首次绑定", 2],
  ["old-tick", "主后端首次绑定", 2],
  ["zombie", "主后端独立回收", 4],
  ["permission", "主后端独立回收", 4],
  ["read-failed", "主后端独立回收", 4],
  ["namespace-drift", "观察后端首次绑定", 5],
  ["same-pid", "观察后端首次绑定", 5],
  ["handle-reuse", "观察后端首次绑定", 5],
  ["cluster-drift", "观察后端首次绑定", 5],
  ["transaction-drift", "观察后端末次存活", 6],
  ["reappeared", "两后端末次独立回收", 7],
  ["mount-drift", "两后端末次独立回收", 7],
  ["gone-copy", "两后端末次独立回收", 8],
  ["main-handle", "两后端末次独立回收", 8],
  ["request-copy", "主后端首次绑定", 2],
  ["getter", "主后端首次绑定", 2],
  ["proxy", "主后端首次绑定", 2],
  ["late", "主后端末次存活", 3],
])) {
  void test("固定进程身份拒绝场景：" + mode, () => {
    const f = fixture(mode);
    assert.throws(() => f.candidate.verify(f.run, f.record), {
      message: "可信采集持续进程身份候选失败：" + stage + "；保留现场，禁止重试",
    });
    assert.deepEqual(f.calls, [...phases.slice(0, count - 1), "release"]);
    assert.equal(f.hostReads(), 6);
    assert.equal(f.getterCalls(), 0);
    assert.throws(() => f.candidate.verify(f.run, f.record), /已使用/u);
  });
}

void test("释放未确认、复制释放句柄及迟到释放均永久拒绝", () => {
  for (const mode of ["release-failed", "release-copy", "release-late"]) {
    const f = fixture(mode);
    assert.throws(() => f.candidate.verify(f.run, f.record), /句柄释放；释放未确认/u);
    assert.deepEqual(f.calls, phases);
    assert.equal(f.hostReads(), 6);
  }
});

void test("末次宿主漂移否决全部已匹配进程证据", () => {
  const f = fixture("host-drift");
  assert.throws(() => f.candidate.verify(f.run, f.record), /末次宿主复核失败/u);
  assert.deepEqual(f.calls, phases);
});

void test("复制宿主登记不读取任何进程且不能重试", () => {
  const f = fixture();
  assert.throws(() => f.candidate.verify(f.run, { ...f.record }), /宿主消费失败/u);
  assert.deepEqual(f.calls, []);
  assert.throws(() => f.candidate.verify(f.run, f.record), /已使用/u);
});

void test("原端口重入立即拒绝而原候选继续释放", () => {
  const f = fixture("reentrant");
  assert.equal(f.candidate.verify(f.run, f.record).releaseEvidenceCandidateMatched, true);
  assert.deepEqual(f.calls, phases);
});

void test("工作失败后释放名册缺少原已登记句柄必须额外报告释放未确认", () => {
  const f = fixture("failure-release-copy");
  assert.throws(() => f.candidate.verify(f.run, f.record), /主后端末次存活；释放未确认/u);
  assert.deepEqual(f.calls, ["primary-bind", "primary-check", "release"]);
  assert.equal(f.hostReads(), 6);
});
