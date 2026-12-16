import assert from "node:assert/strict";
import test from "node:test";
import {
  executeGatewayTrustDualRetirement,
  parseGatewayTrustDualRetirementRequest,
} from "./gateway-trust-db-dual-retirement-runner.mjs";
import { gatewayTrustDualRetirementFingerprint } from "./gateway-trust-db-dual-retirement.mjs";
import { selectGatewayTrustDualRetirementTarget } from "./gateway-trust-db-dual-retirement-target.mjs";

const db = "a".repeat(64);
const tool = "b".repeat(64);
const net = "c".repeat(64);
const vol = "adui-scada-gateway-trust-data";
const never = "0001-01-01T00:00:00Z";
const started = "2026-12-13T23:52:51.472839974Z";
const finished = "2026-12-14T01:20:00Z";
/** @typedef {Parameters<typeof gatewayTrustDualRetirementFingerprint>[0]} Snapshot 完整审核投影。 */

/** @param {boolean} running 数据库初始状态。 @returns {Snapshot} 独立合成现场。 */
function fixture(running) {
  return {
    creationId: "d".repeat(32),
    images: {
      database: "sha256:" + "1".repeat(64),
      tool: "sha256:" + "2".repeat(64),
      buildMetadata: "sha256:" + "3".repeat(64),
      buildReport: "sha256:" + "4".repeat(64),
    },
    database: {
      id: db,
      fingerprint: "5".repeat(64),
      state: running ? "running" : "exited",
      pid: running ? 12449 : 0,
      startedAt: started,
      finishedAt: running ? never : finished,
      exitCode: 0,
      oomKilled: false,
      errorFree: true,
      process: running ? "postgres" : null,
    },
    tool: {
      id: tool,
      fingerprint: "6".repeat(64),
      state: "created",
      pid: 0,
      startedAt: never,
      finishedAt: never,
      exitCode: 0,
      oomKilled: false,
      errorFree: true,
    },
    network: { id: net, fingerprint: "7".repeat(64), name: "adui-scada-gateway-trust-net" },
    volume: { name: vol, createdAt: "2026-12-13T23:51:00Z", fingerprint: "8".repeat(64) },
    roster: {
      projectContainerIds: [db, tool],
      creationContainerIds: [db, tool],
      databaseNameIds: [db],
      toolNameIds: [tool],
      networkNameIds: [net],
      networkProjectIds: [net],
      networkCreationIds: [net],
      volumeNameIds: [vol],
      volumeProjectIds: [vol],
      volumeCreationIds: [vol],
      volumeReferenceIds: [db],
      networkMemberIds: running ? [db] : [],
    },
  };
}

/** @param {boolean} running 数据库初始状态。 @param {boolean} [failedProbe] 本代失败工具。 */
function lab(running, failedProbe = false) {
  const disposition = failedProbe ? "failed-probe" : "never-started";
  /** @param {boolean} active 数据库状态。 */
  function snapshot(active) {
    const value = fixture(active);
    if (failedProbe)
      Object.assign(value.tool, {
        state: "exited",
        exitCode: 1,
        startedAt: "2026-12-13T23:53:00Z",
        finishedAt: "2026-12-13T23:53:02.6Z",
      });
    return value;
  }
  let current = snapshot(running);
  let completed = 0;
  /** @type {string[][]} 实际命令记录。 */
  const commands = [];
  /** @type {((value: Snapshot, reads: number) => void) | undefined} 可注入的观察差异。 */
  let onRead;
  /** @type {((args: string[]) => string | undefined) | undefined} 可注入命令失败。 */
  let onCommand;
  let reads = 0;
  const ports = {
    /** @param {"running" | "exited"} state 预期数据库状态。 @param {number} step 预期完成步骤。 */
    read(state, step) {
      assert.equal(step, completed);
      assert.equal(current.database?.state ?? "exited", state);
      const observed = structuredClone(current);
      reads++;
      onRead?.(observed, reads);
      return observed;
    },
    /** @param {string[]} args 固定实际命令。 */
    command(args) {
      commands.push(args);
      const result = onCommand?.(args);
      if (result !== undefined) return result;
      if (args[1] === "kill") {
        assert.deepEqual(args, ["container", "kill", "--signal", "SIGINT", db]);
        current = snapshot(false);
        return db;
      }
      if (args[1] === "wait") return "0";
      completed++;
      if (completed === 1) {
        assert.deepEqual(args, ["container", "rm", tool]);
        current.tool = null;
        current.roster.toolNameIds = [];
        current.roster.projectContainerIds = [db];
        current.roster.creationContainerIds = [db];
      } else if (completed === 2) {
        assert.deepEqual(args, ["container", "rm", db]);
        current.database = null;
        current.roster.databaseNameIds = [];
        current.roster.projectContainerIds = [];
        current.roster.creationContainerIds = [];
        current.roster.volumeReferenceIds = [];
      } else if (completed === 3) {
        assert.deepEqual(args, ["volume", "rm", vol]);
        current.volume = null;
        current.roster.volumeNameIds = [];
        current.roster.volumeProjectIds = [];
        current.roster.volumeCreationIds = [];
      } else if (completed === 4) {
        assert.deepEqual(args, ["network", "rm", net]);
        current.network = null;
        current.roster.networkNameIds = [];
        current.roster.networkProjectIds = [];
        current.roster.networkCreationIds = [];
      } else assert.fail("禁止重复删除");
      return args.at(-1) ?? "";
    },
  };
  return {
    ports,
    commands,
    reads: () => reads,
    stopArgs: [
      "--stop",
      failedProbe ? "--confirm-stop-retained-failed-probe-lab" : "--confirm-stop-retained-dual-lab",
      running
        ? gatewayTrustDualRetirementFingerprint(current, "stop", disposition)
        : "0".repeat(64),
    ],
    retireArgs: [
      "--retire",
      failedProbe
        ? "--confirm-delete-disposable-retained-failed-probe-lab"
        : "--confirm-delete-disposable-retained-dual-lab",
      running
        ? "0".repeat(64)
        : gatewayTrustDualRetirementFingerprint(current, "retire", disposition),
    ],
    /** @param {((value: Snapshot, reads: number) => void) | undefined} hook 读取差异。 */
    changeRead(hook) {
      onRead = hook;
    },
    /** @param {((args: string[]) => string | undefined) | undefined} hook 命令差异。 */
    changeCommand(hook) {
      onCommand = hook;
    },
  };
}

void test("两个只读计划分别绑定现场摘要且不调用命令", () => {
  const a = lab(true);
  const b = lab(false);
  const stop = executeGatewayTrustDualRetirement(["--plan-stop"], a.ports);
  const retire = executeGatewayTrustDualRetirement(["--plan-retirement"], b.ports);
  assert.ok("stopFingerprint" in stop && "retirementFingerprint" in retire);
  assert.equal(stop.stopFingerprint, a.stopArgs[2]);
  assert.equal(retire.retirementFingerprint, b.retireArgs[2]);
  assert.notEqual(stop.stopFingerprint, retire.retirementFingerprint);
  assert.deepEqual(a.commands, []);
  assert.deepEqual(b.commands, []);
  assert.equal(a.reads(), 2);
  assert.equal(b.reads(), 2);
});

void test("入口拒绝旧单库参数、缺失确认、额外参数及未知操作", () => {
  for (const args of [
    [],
    ["--plan-stop", "额外"],
    ["--stop"],
    ["--retire", "--confirm-stop-retained-dual-lab", "a".repeat(64)],
    ["--stop", "--confirm-stop-retained-lab", "a".repeat(64)],
    ["--cleanup"],
    ["--stop", "--confirm-stop-retained-dual-lab", "A".repeat(64)],
  ]) {
    const f = lab(true);
    assert.throws(() => parseGatewayTrustDualRetirementRequest(args), /固定独立操作/u);
    assert.throws(() => executeGatewayTrustDualRetirement(args, f.ports));
    assert.equal(f.reads(), 0);
    assert.deepEqual(f.commands, []);
  }
});

void test("错误摘要与计划后现场漂移均在命令之前拒绝", () => {
  const a = lab(true);
  a.stopArgs[2] = "0".repeat(64);
  assert.throws(() => executeGatewayTrustDualRetirement(a.stopArgs, a.ports), /独立确认/u);
  assert.deepEqual(a.commands, []);
  const b = lab(true);
  b.changeRead((snapshot, reads) => {
    if (reads >= 3 && snapshot.database) snapshot.database.pid++;
  });
  assert.throws(() => executeGatewayTrustDualRetirement(b.stopArgs, b.ports), /独立确认/u);
  assert.deepEqual(b.commands, []);
});

void test("独立停止仅发送一次快速关闭信号并等待零退出", () => {
  const f = lab(true);
  const report = executeGatewayTrustDualRetirement(f.stopArgs, f.ports);
  assert.deepEqual(f.commands, [
    ["container", "kill", "--signal", "SIGINT", db],
    ["container", "wait", db],
  ]);
  assert.equal(report.status, "GATEWAY_TRUST_DUAL_RETAINED_LAB_STOPPED");
  assert.equal(report.resourcesRemoved, false);
  assert.equal(report.databaseAuthenticated, false);
  assert.equal(report.databaseWritten, false);
});

void test("停止信号结果未知不等待、不追加信号或删除", () => {
  const f = lab(true);
  f.changeCommand(() => "未知");
  assert.throws(
    () => executeGatewayTrustDualRetirement(f.stopArgs, f.ports),
    /单次 PostgreSQL 快速关闭信号/u,
  );
  assert.equal(f.commands.length, 1);
});

void test("等待非零退出或异常不追加命令且脱敏", () => {
  for (const failure of ["1", "外部秘密"]) {
    const f = lab(true);
    f.changeCommand((args) => {
      if (args[1] !== "wait") return undefined;
      if (failure === "外部秘密") throw new Error(failure);
      return failure;
    });
    assert.throws(() => executeGatewayTrustDualRetirement(f.stopArgs, f.ports), {
      message: "可信采集双容器独立处置失败：等待固定数据库零退出；保留剩余现场，禁止重试或自动删除",
    });
    assert.equal(f.commands.length, 2);
  }
});

void test("停止后工具或原启动代次变化拒绝成功报告", () => {
  const f = lab(true);
  f.changeRead((snapshot, reads) => {
    if (reads >= 5 && snapshot.database) snapshot.database.startedAt = "2026-12-13T23:53:00Z";
  });
  assert.throws(
    () => executeGatewayTrustDualRetirement(f.stopArgs, f.ports),
    /零退出及原启动代次/u,
  );
  assert.equal(f.commands.length, 2);
});

void test("退役只按四步精确删除并验证完整剩余名册", () => {
  const f = lab(false);
  const report = executeGatewayTrustDualRetirement(f.retireArgs, f.ports);
  assert.deepEqual(f.commands, [
    ["container", "rm", tool],
    ["container", "rm", db],
    ["volume", "rm", vol],
    ["network", "rm", net],
  ]);
  assert.equal(report.status, "GATEWAY_TRUST_DUAL_RETAINED_LAB_REMOVED");
  assert.equal(report.resourcesRemoved, true);
  assert.equal(report.productionAdmitted, false);
  assert.equal(f.reads(), 20);
});

void test("任一步删除命令失败立即终止且不回显原始异常", () => {
  for (const index of [1, 2, 3, 4]) {
    const f = lab(false);
    f.changeCommand(() => {
      if (f.commands.length === index) throw new Error("外部秘密");
      return undefined;
    });
    assert.throws(() => executeGatewayTrustDualRetirement(f.retireArgs, f.ports), /保留剩余现场/u);
    assert.equal(f.commands.length, index);
  }
});

void test("每步删除后的额外引用或证据漂移阻断后续操作", () => {
  for (const index of [1, 2, 3, 4]) {
    const f = lab(false);
    f.changeRead((snapshot) => {
      if (f.commands.length === index) snapshot.roster.volumeReferenceIds.push("外部容器");
    });
    assert.throws(() => executeGatewayTrustDualRetirement(f.retireArgs, f.ports), /后复核/u);
    assert.equal(f.commands.length, index);
  }
});

void test("后置复核通过但下一步前漂移仍停止删除", () => {
  const f = lab(false);
  f.changeRead((snapshot, reads) => {
    if (reads === 9 || reads === 10) snapshot.images.buildReport = "sha256:" + "9".repeat(64);
  });
  assert.throws(
    () => executeGatewayTrustDualRetirement(f.retireArgs, f.ports),
    /数据库删除前复核/u,
  );
  assert.equal(f.commands.length, 1);
});

void test("失败探针停止及退役使用独立审批并保留真实非零退出状态", () => {
  const mode = "failed-probe";
  const a = lab(true, true);
  const b = lab(false, true);
  const plan = executeGatewayTrustDualRetirement(["--plan-stop"], a.ports, mode);
  assert.ok("stopFingerprint" in plan);
  assert.equal(plan.stopFingerprint, a.stopArgs[2]);
  assert.equal(plan.toolDisposition, "FAILED_PROBE_EXITED");
  assert.equal(plan.toolExitCode, 1);
  assert.equal(plan.toolNeverStarted, false);
  assert.deepEqual(a.commands, []);
  assert.throws(() => executeGatewayTrustDualRetirement(a.stopArgs, a.ports), /固定独立操作/u);
  const stopped = executeGatewayTrustDualRetirement(a.stopArgs, a.ports, mode);
  assert.equal(stopped.status, "GATEWAY_TRUST_DUAL_RETAINED_LAB_STOPPED");
  assert.equal(stopped.toolNeverStarted, false);
  assert.deepEqual(a.commands, [
    ["container", "kill", "--signal", "SIGINT", db],
    ["container", "wait", db],
  ]);
  const retire = executeGatewayTrustDualRetirement(["--plan-retirement"], b.ports, mode);
  assert.ok("retirementFingerprint" in retire);
  assert.equal(retire.retirementFingerprint, b.retireArgs[2]);
  assert.notEqual(plan.stopFingerprint, retire.retirementFingerprint);
  assert.deepEqual(b.commands, []);
  const removed = executeGatewayTrustDualRetirement(b.retireArgs, b.ports, mode);
  assert.equal(removed.status, "GATEWAY_TRUST_DUAL_RETAINED_LAB_REMOVED");
  assert.equal(removed.toolExitCode, 1);
  assert.deepEqual(b.commands, [
    ["container", "rm", tool],
    ["container", "rm", db],
    ["volume", "rm", vol],
    ["network", "rm", net],
  ]);
  assert.equal(removed.productionAdmitted, false);
});

void test("失败探针拒绝旧确认、错误摘要及停止后工具代次漂移", () => {
  const mode = "failed-probe";
  const f = lab(true, true);
  assert.throws(
    () =>
      executeGatewayTrustDualRetirement(
        ["--stop", "--confirm-stop-retained-dual-lab", f.stopArgs[2]],
        f.ports,
        mode,
      ),
    /固定独立操作/u,
  );
  assert.throws(
    () =>
      executeGatewayTrustDualRetirement(
        [f.stopArgs[0], f.stopArgs[1], "0".repeat(64)],
        f.ports,
        mode,
      ),
    /独立确认与现场摘要复核/u,
  );
  assert.deepEqual(f.commands, []);
  const drift = lab(true, true);
  drift.changeRead((value, reads) => {
    if (reads >= 5 && value.tool) value.tool.finishedAt = finished;
  });
  assert.throws(
    () => executeGatewayTrustDualRetirement(drift.stopArgs, drift.ports, mode),
    /零退出及原启动代次/u,
  );
  assert.equal(drift.commands.length, 2);
});

void test("复验失败现场独立选择完整固定身份且旧入口保持原代次", () => {
  const a = selectGatewayTrustDualRetirementTarget(["--plan-stop"]);
  const b = selectGatewayTrustDualRetirementTarget(["--failed-probe", "--plan-stop"]);
  const c = selectGatewayTrustDualRetirementTarget(["--failed-probe-recheck", "--plan-stop"]);
  assert.equal(a.disposition, "never-started");
  assert.equal(
    a.expected.databaseId,
    "52a3c7ae4673c251e39a6d0435c3afbc296c8f91edbc9973684002581e8ba286",
  );
  assert.ok(b.disposition === "failed-probe");
  assert.equal(b.expected.failedProbe.creationId, "9f3d86cade2754b9f4718a2f03d0fcc6");
  assert.ok(c.disposition === "failed-probe");
  assert.deepEqual(c.expected, {
    databaseId: "d460c2ada0547a9c072568440d660fd1c6b8a294cfdf39686600a7cdc5802b79",
    toolId: "4f1510de5393c0d73b7746b4b2312c5b47e5463ebbd4bca37450466ce4c55fee",
    networkId: "cb28d04533793997c520af52b220480ebab13418cd28277638659ddc2167a937",
    startedAt: "2026-12-14T02:17:35.135001375Z",
    pid: 32857,
    failedProbe: {
      creationId: "760f6b1a45312ec4ba831ea2ac9e2441",
      volumeCreatedAt: "2026-12-14T02:16:55Z",
      toolStartedAt: "2026-12-14T02:17:59.042151947Z",
      toolFinishedAt: "2026-12-14T02:18:01.606758376Z",
      buildReportDigest: "sha256:95cb540c79ee34ff43128b5d9d390fce9db9dbeb7b4bcc0a73e6e2ddc502611f",
    },
  });
  assert.deepEqual(c.args, ["--plan-stop"]);
  assert.equal(Object.isFrozen(c.expected), true);
  assert.equal(Object.isFrozen(c.expected.failedProbe), true);
  assert.notEqual(c.expected.databaseId, b.expected.databaseId);
  assert.notEqual(c.expected.toolId, b.expected.toolId);
  assert.notEqual(c.expected.networkId, b.expected.networkId);
});

void test("复验失败入口拒绝任意选择、错确认及额外资源标识", () => {
  const scope = "--failed-probe-recheck";
  const hash = "a".repeat(64);
  for (const args of [
    ["--其他代次", "--plan-stop"],
    [scope],
    [scope, "--failed-probe", "--plan-stop"],
    [scope, "--plan-stop", db],
    [scope, "--stop", "--confirm-stop-retained-dual-lab", hash],
    [scope, "--retire", "--confirm-delete-disposable-retained-dual-lab", hash],
    [scope, "--stop", "--confirm-stop-retained-failed-probe-lab"],
    [scope, "--retire", "--confirm-delete-disposable-retained-failed-probe-lab", hash, net],
  ]) {
    assert.throws(() => selectGatewayTrustDualRetirementTarget(args), /固定独立操作/u);
  }
  for (const args of [
    ["--plan-stop"],
    ["--plan-retirement"],
    ["--stop", "--confirm-stop-retained-failed-probe-lab", hash],
    ["--retire", "--confirm-delete-disposable-retained-failed-probe-lab", hash],
  ]) {
    const selected = selectGatewayTrustDualRetirementTarget([scope, ...args]);
    assert.equal(selected.disposition, "failed-probe");
    assert.deepEqual(selected.args, args);
  }
});

void test("同一失败类型的旧代次摘要不能停止或删除复验新代次", () => {
  const mode = "failed-probe";
  const oldRunning = lab(true, true);
  const newRunning = lab(true, true);
  const oldExited = lab(false, true);
  const newExited = lab(false, true);
  const oldStop = executeGatewayTrustDualRetirement(["--plan-stop"], oldRunning.ports, mode);
  const oldRetire = executeGatewayTrustDualRetirement(["--plan-retirement"], oldExited.ports, mode);
  assert.ok("stopFingerprint" in oldStop);
  assert.ok("retirementFingerprint" in oldRetire);
  for (const f of [newRunning, newExited]) {
    f.changeRead((value) => {
      value.creationId = "e".repeat(32);
      if (value.volume) value.volume.createdAt = "2026-12-13T23:51:01Z";
    });
  }
  const newStop = executeGatewayTrustDualRetirement(["--plan-stop"], newRunning.ports, mode);
  const newRetire = executeGatewayTrustDualRetirement(["--plan-retirement"], newExited.ports, mode);
  assert.ok("stopFingerprint" in newStop);
  assert.ok("retirementFingerprint" in newRetire);
  assert.notEqual(oldStop.stopFingerprint, newStop.stopFingerprint);
  assert.notEqual(oldRetire.retirementFingerprint, newRetire.retirementFingerprint);
  assert.throws(
    () =>
      executeGatewayTrustDualRetirement(
        ["--stop", "--confirm-stop-retained-failed-probe-lab", oldStop.stopFingerprint],
        newRunning.ports,
        mode,
      ),
    /独立确认与现场摘要复核/u,
  );
  assert.throws(
    () =>
      executeGatewayTrustDualRetirement(
        [
          "--retire",
          "--confirm-delete-disposable-retained-failed-probe-lab",
          oldRetire.retirementFingerprint,
        ],
        newExited.ports,
        mode,
      ),
    /独立确认与现场摘要复核/u,
  );
  assert.deepEqual(newRunning.commands, []);
  assert.deepEqual(newExited.commands, []);
});

void test("HostConfig 失败现场固定身份与前两代及独立复现容器隔离", () => {
  const current = selectGatewayTrustDualRetirementTarget([
    "--failed-probe-hostconfig",
    "--plan-stop",
  ]);
  assert.ok(current.disposition === "failed-probe");
  assert.deepEqual(current.expected, {
    databaseId: "ee41cfeb22786ec532af3e3119bdf5a1285b35e3d4ed15c6f31da6e4ecca7cb9",
    toolId: "d88652e6cdc23dbc1dd58893de35873b62c190e23a30d6376d0b26fdffbf1544",
    networkId: "15130eec8382106e1875713b96a248fba86ae84368b4280d26f67af5e6e5cb2c",
    startedAt: "2026-12-14T03:15:00.441736873Z",
    pid: 77550,
    failedProbe: {
      creationId: "0b5c1577b9e24bbf852462c166380c09",
      volumeCreatedAt: "2026-12-14T03:14:24Z",
      toolStartedAt: "2026-12-14T03:15:22.425370535Z",
      toolFinishedAt: "2026-12-14T03:15:24.728086839Z",
      buildReportDigest: "sha256:95cb540c79ee34ff43128b5d9d390fce9db9dbeb7b4bcc0a73e6e2ddc502611f",
    },
  });
  assert.deepEqual(current.args, ["--plan-stop"]);
  assert.equal(Object.isFrozen(current.expected), true);
  assert.equal(Object.isFrozen(current.expected.failedProbe), true);
  for (const selector of ["--failed-probe", "--failed-probe-recheck"]) {
    const old = selectGatewayTrustDualRetirementTarget([selector, "--plan-stop"]);
    assert.ok(old.disposition === "failed-probe");
    assert.notEqual(old.expected.databaseId, current.expected.databaseId);
    assert.notEqual(old.expected.toolId, current.expected.toolId);
    assert.notEqual(old.expected.networkId, current.expected.networkId);
    assert.notEqual(old.expected.failedProbe.creationId, current.expected.failedProbe.creationId);
  }
  assert.notEqual(
    current.expected.toolId,
    "59741c48b9958eaf0490d153e9ebae06d677eeb4cca58ce9812fd4aac72a1955",
  );
});

void test("HostConfig 本代只接受四项固定操作并拒绝混合选择和错误确认", () => {
  const scope = "--failed-probe-hostconfig";
  const hash = "a".repeat(64);
  for (const args of [
    [scope],
    [scope, "--failed-probe", "--plan-stop"],
    [scope, "--failed-probe-recheck", "--plan-stop"],
    ["--failed-probe-recheck", scope, "--plan-stop"],
    [scope, "--plan-stop", db],
    [scope, "--plan-retirement", net],
    [scope, "--stop", "--confirm-stop-retained-dual-lab", hash],
    [scope, "--retire", "--confirm-delete-disposable-retained-dual-lab", hash],
    [scope, "--stop", "--confirm-stop-retained-failed-probe-lab"],
    [scope, "--retire", "--confirm-delete-disposable-retained-failed-probe-lab", hash, net],
    [scope, "--stop", "--confirm-stop-retained-failed-probe-lab", "A".repeat(64)],
  ]) {
    assert.throws(() => selectGatewayTrustDualRetirementTarget(args), /固定独立操作/u);
  }
  for (const args of [
    ["--plan-stop"],
    ["--plan-retirement"],
    ["--stop", "--confirm-stop-retained-failed-probe-lab", hash],
    ["--retire", "--confirm-delete-disposable-retained-failed-probe-lab", hash],
  ]) {
    const selected = selectGatewayTrustDualRetirementTarget([scope, ...args]);
    assert.equal(selected.disposition, "failed-probe");
    assert.deepEqual(selected.args, args);
  }
});

void test("HostConfig 本代合成投影拒绝前两代审批及跨用途摘要且不发送命令", () => {
  /** @param {string} selector 固定已取证代次。 @param {boolean} running 合成数据库状态。 */
  function generation(selector, running) {
    const selected = selectGatewayTrustDualRetirementTarget([selector, "--plan-stop"]);
    assert.ok(selected.disposition === "failed-probe");
    const { databaseId, toolId, networkId, startedAt, pid, failedProbe } = selected.expected;
    const snapshot = fixture(running);
    assert.ok(snapshot.database && snapshot.tool && snapshot.network && snapshot.volume);
    snapshot.creationId = failedProbe.creationId;
    snapshot.images.buildReport = failedProbe.buildReportDigest;
    Object.assign(snapshot.database, {
      id: databaseId,
      startedAt,
      pid: running ? pid : 0,
      finishedAt: running ? never : "2026-12-14T04:00:00Z",
    });
    Object.assign(snapshot.tool, {
      id: toolId,
      state: "exited",
      exitCode: 1,
      startedAt: failedProbe.toolStartedAt,
      finishedAt: failedProbe.toolFinishedAt,
    });
    snapshot.network.id = networkId;
    snapshot.volume.createdAt = failedProbe.volumeCreatedAt;
    const containers = databaseId < toolId ? [databaseId, toolId] : [toolId, databaseId];
    Object.assign(snapshot.roster, {
      projectContainerIds: containers,
      creationContainerIds: containers,
      databaseNameIds: [databaseId],
      toolNameIds: [toolId],
      networkNameIds: [networkId],
      networkProjectIds: [networkId],
      networkCreationIds: [networkId],
      volumeReferenceIds: [databaseId],
      networkMemberIds: running ? [databaseId] : [],
    });
    let commands = 0;
    return {
      ports: {
        read: () => snapshot,
        command: () => {
          commands++;
          return "";
        },
      },
      commands: () => commands,
    };
  }
  const mode = "failed-probe";
  const scope = "--failed-probe-hostconfig";
  const running = generation(scope, true);
  const exited = generation(scope, false);
  const stop = executeGatewayTrustDualRetirement(["--plan-stop"], running.ports, mode);
  const retire = executeGatewayTrustDualRetirement(["--plan-retirement"], exited.ports, mode);
  assert.ok("stopFingerprint" in stop && "retirementFingerprint" in retire);
  assert.notEqual(stop.stopFingerprint, retire.retirementFingerprint);
  for (const selector of ["--failed-probe", "--failed-probe-recheck"]) {
    const oldRunning = generation(selector, true);
    const oldExited = generation(selector, false);
    const oldStop = executeGatewayTrustDualRetirement(["--plan-stop"], oldRunning.ports, mode);
    const oldRetire = executeGatewayTrustDualRetirement(
      ["--plan-retirement"],
      oldExited.ports,
      mode,
    );
    assert.ok("stopFingerprint" in oldStop && "retirementFingerprint" in oldRetire);
    assert.notEqual(oldStop.stopFingerprint, stop.stopFingerprint);
    assert.notEqual(oldRetire.retirementFingerprint, retire.retirementFingerprint);
    for (const hash of [oldStop.stopFingerprint, oldRetire.retirementFingerprint]) {
      assert.throws(
        () =>
          executeGatewayTrustDualRetirement(
            ["--stop", "--confirm-stop-retained-failed-probe-lab", hash],
            running.ports,
            mode,
          ),
        /独立确认与现场摘要复核/u,
      );
      assert.throws(
        () =>
          executeGatewayTrustDualRetirement(
            ["--retire", "--confirm-delete-disposable-retained-failed-probe-lab", hash],
            exited.ports,
            mode,
          ),
        /独立确认与现场摘要复核/u,
      );
    }
    assert.equal(oldRunning.commands(), 0);
    assert.equal(oldExited.commands(), 0);
  }
  assert.throws(
    () =>
      executeGatewayTrustDualRetirement(
        ["--stop", "--confirm-stop-retained-failed-probe-lab", retire.retirementFingerprint],
        running.ports,
        mode,
      ),
    /独立确认与现场摘要复核/u,
  );
  assert.throws(
    () =>
      executeGatewayTrustDualRetirement(
        ["--retire", "--confirm-delete-disposable-retained-failed-probe-lab", stop.stopFingerprint],
        exited.ports,
        mode,
      ),
    /独立确认与现场摘要复核/u,
  );
  assert.equal(running.commands(), 0);
  assert.equal(exited.commands(), 0);
});
