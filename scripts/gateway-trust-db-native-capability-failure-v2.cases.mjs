import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  observeFailureV2,
  requireFailureConfirmation,
} from "./gateway-trust-db-native-capability-failure-v2.mjs";

/** @param {string} value 合成文本摘要 */
function sha(value) {
  return "sha256:" + createHash("sha256").update(value).digest("hex");
}
const binding = {
  imageId: sha("镜像"),
  planSha256: sha("计划"),
  containerId: "a".repeat(64),
  inspectSha256: sha("停止态"),
  stoppedReceiptSha256: sha("回执"),
};
const inspect = ["container", "inspect", "--format", "{{json .}}", binding.containerId];
const logs = ["container", "logs", binding.containerId];
const confirmation = "--confirm-observe-failed-gateway-trust-native-capability-v2";
/** @param {string} fault 固定合成故障 */
function fixture(fault = "") {
  const attach = {
    ...binding,
    cliExitCode: 5,
    cliError: false,
    elapsedMs: 100,
    protocolMatched: false,
    stdoutSha256: sha(""),
  };
  const state = {
    Status: "exited",
    Running: false,
    OOMKilled: false,
    Dead: false,
    ExitCode: 5,
    Error: "",
    StartedAt: "2026-12-15T00:00:00.123456789Z",
    FinishedAt: "2026-12-15T00:00:01.123456789Z",
  };
  if (fault === "运行中")
    Object.assign(state, {
      Status: "running",
      Running: true,
      ExitCode: 0,
      FinishedAt: "0001-01-01T00:00:00Z",
    });
  if (fault === "守护进程错误") state.Error = "不应回显的外部诊断";
  if (fault === "内存不足") state.OOMKilled = true;
  if (fault === "异常时间") state.StartedAt = "December 15 2026";
  /** @type {string[]} 固定调用名册。 */
  const calls = [];
  let reads = 0;
  let inspections = 0;
  let hosts = 0;
  /** @type {Parameters<typeof observeFailureV2>[0]} 合成只读端口。 */
  const ports = {
    readEvidence() {
      reads++;
      return {
        intent: Buffer.from(
          JSON.stringify(fault === "错误意图" ? { ...binding, containerId: "漂移" } : binding) +
            "\n",
        ),
        observation: Buffer.from(
          JSON.stringify(
            fault === "错误观察" || (fault === "原件漂移" && reads > 1)
              ? { ...attach, cliExitCode: 4, containerId: "漂移" }
              : fault === "额外字段"
                ? { ...attach, extra: "外部内容" }
                : attach,
          ) + "\n",
        ),
      };
    },
    recheckHost() {
      hosts++;
      calls.push("宿主");
      if (fault === "宿主漂移" && hosts > 1) throw new Error("宿主漂移");
    },
    run(args, show, timeout) {
      assert.equal(show, false);
      assert.equal(timeout, 30000);
      if (args[1] === "inspect") {
        assert.deepEqual(args, inspect);
        calls.push("观察");
        inspections++;
        return {
          status: 0,
          stderr: "",
          stdout: JSON.stringify({
            Id: fault === "身份漂移" ? "其他" : binding.containerId,
            Image: binding.imageId,
            Name: "/adui-scada-gateway-trust-native-capability-selftest-v2",
            State: fault === "状态漂移" && inspections > 1 ? { ...state, ExitCode: 6 } : state,
          }),
        };
      }
      assert.deepEqual(args, logs);
      calls.push("日志");
      return {
        status: fault === "日志失败" ? 1 : 0,
        stdout: "",
        stderr: fault === "日志失败" ? "不应回显的外部诊断" : "",
      };
    },
  };
  return { attach, state, calls, observe: () => observeFailureV2(ports, binding) };
}

void test("失败观察只接受唯一固定确认，真实非法 CLI 在加载依赖前拒绝", () => {
  requireFailureConfirmation([confirmation]);
  for (const args of [
    [],
    [confirmation, binding.containerId],
    ["--confirm-run-gateway-trust-native-capability-selftest-v2"],
  ]) {
    assert.throws(() => requireFailureConfirmation(args), /唯一固定只读/u);
    const result = spawnSync(
      process.execPath,
      [
        fileURLToPath(
          new URL("./gateway-trust-db-native-capability-failure-v2.mjs", import.meta.url),
        ),
        ...args,
      ],
      { encoding: "utf8", timeout: 10000 },
    );
    assert.equal(result.status, 1);
    assert.equal(result.stdout, "");
    assert.match(result.stderr, /唯一固定只读/u);
  }
});

void test("失败观察绑定附着回执、稳定退出状态及独立日志且不签发成功回执", () => {
  const f = fixture();
  const report = f.observe();
  assert.equal(report.status, "GATEWAY_TRUST_NATIVE_CAPABILITY_FAILURE_V2_OBSERVED");
  assert.equal(report.container.nativeExitStageCandidate, "封印与继承");
  assert.equal(report.attach.cliExitCode, 5);
  assert.equal(report.logs?.stdoutMatchesAttach, true);
  assert.equal(report.logs?.successFrameMatched, false);
  assert.equal(report.runtimeReceiptPresent, false);
  assert.equal(report.syntheticKernelCapabilitiesVerified, false);
  assert.equal(report.databaseAccessed, false);
  assert.equal(report.productionAdmitted, false);
  assert.deepEqual(f.calls, ["宿主", "观察", "日志", "宿主", "观察"]);
});

void test("运行中只观察状态，不读取变化中的日志或认定退出阶段", () => {
  const f = fixture("运行中");
  const report = f.observe();
  assert.equal(report.container.running, true);
  assert.equal(report.logs, null);
  assert.equal(report.container.nativeExitStageCandidate, null);
  assert.deepEqual(f.calls, ["宿主", "观察", "宿主", "观察"]);
});

void test("守护进程错误和内存不足不能映射为原生程序阶段", () => {
  for (const fault of ["守护进程错误", "内存不足"]) {
    const report = fixture(fault).observe();
    assert.equal(report.container.nativeExitStageCandidate, null);
    assert.ok(!JSON.stringify(report).includes("不应回显"));
  }
});

void test("日志查询失败只报告有界诊断摘要，不误报成功", () => {
  const report = fixture("日志失败").observe();
  assert.equal(report.logs?.cliExitCode, 1);
  assert.equal(report.logs?.stderrSha256, sha("不应回显的外部诊断"));
  assert.equal(report.logs?.successFrameMatched, false);
  assert.ok(!JSON.stringify(report).includes("不应回显"));
});

void test("错误原件、额外字段和非失败回执在 Docker 观察前拒绝", () => {
  for (const fault of ["错误意图", "错误观察", "额外字段"]) {
    const f = fixture(fault);
    assert.throws(f.observe, /身份|失败契约/u);
    assert.deepEqual(f.calls, []);
  }
  const f = fixture();
  Object.assign(f.attach, { cliExitCode: 0, protocolMatched: true });
  assert.throws(f.observe, /失败契约/u);
  assert.deepEqual(f.calls, []);
});

void test("容器身份、状态、宿主或附着原件漂移均拒绝观察结果", () => {
  for (const fault of ["身份漂移", "异常时间", "状态漂移", "宿主漂移", "原件漂移"]) {
    assert.throws(fixture(fault).observe, /身份|状态|漂移/u);
  }
});
