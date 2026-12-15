import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import {
  requireRuntimeConfirmation,
  runCapabilityCandidate,
} from "./gateway-trust-db-native-capability-runtime.mjs";

/** @param {string} value 合成文本摘要 */
function sha(value) {
  return "sha256:" + createHash("sha256").update(value, "utf8").digest("hex");
}
const id = "a".repeat(64);
const imageId = sha("镜像");
const planSha256 = sha("计划");
const frame =
  '{"status":"GATEWAY_TRUST_NATIVE_CAPABILITY_SELF_TEST","syntheticOnly":true,"identityMatched":true,"restrictedOpenMatched":true,"sealMatched":true,"forkInheritanceMatched":true,"ownChildRecoveryMatched":true,"fixedImageVerified":false,"actualCredentialAccessed":false,"databaseAccessed":false,"databaseAuthenticated":false,"databaseBackendsReclaimed":false,"productionAdmitted":false}\n';
const hostIdentity = {
  imageId,
  archiveSha256: sha("归档"),
  elfSha256: sha("载荷"),
  observedInspectSha256: sha("镜像观察"),
  retainedReceiptSha256: sha("回执"),
  engineIdSha256: sha("引擎"),
  securityOptionsSha256: sha("安全"),
};
const stopped = {
  Id: id,
  Name: "/固定合成容器",
  Image: imageId,
  Created: "2026-12-15T00:00:00Z",
  RestartCount: 0,
  Path: "/capability-selftest",
  Args: ["--self-test"],
  ImageManifestDescriptor: { digest: imageId },
  Config: { User: "999:999" },
  HostConfig: { OomKillDisable: false, Privileged: false },
  Mounts: [],
  NetworkSettings: { Ports: {} },
  State: {
    Status: "created",
    Running: false,
    Paused: false,
    Restarting: false,
    OOMKilled: false,
    Dead: false,
    Pid: 0,
    ExitCode: 0,
    Error: "",
    StartedAt: "0001-01-01T00:00:00Z",
    FinishedAt: "0001-01-01T00:00:00Z",
  },
};
const raw = JSON.stringify(stopped) + "\n";
const binding = { imageId, planSha256, containerId: id, inspectSha256: sha(raw) };
const receipt = {
  status: "GATEWAY_TRUST_NATIVE_CAPABILITY_STOPPED_CREATED",
  ...binding,
  stoppedReceiptSha256: sha(JSON.stringify(binding)),
  stoppedConfigurationVerified: true,
  containersCreated: true,
  containersStarted: false,
  resourcesRetained: true,
  postHostReverified: true,
  executionAuthorized: false,
  historicalBuildReceiptRestored: false,
  fixedImageVerified: false,
  startupAdmitted: false,
  runtimeIsolationVerified: false,
  actualCredentialAccessed: false,
  databaseAccessed: false,
  databaseAuthenticated: false,
  sourceAuthenticated: false,
  imageSecurityVerified: false,
  productionAdmitted: false,
};

/** @param {string} fault 固定合成故障 */
function fixture(fault = "") {
  /** @type {string[]} 调用名册 */
  const calls = [];
  /** @type {Record<string, unknown>[]} 独立观察 */
  const observations = [];
  /** @type {Record<string, unknown>[]} 成功回执 */
  const receipts = [];
  let started = false;
  let hostReads = 0;
  let reads = 0;
  let exitReads = 0;
  const exited = structuredClone(stopped);
  exited.State.Status = fault === "running" ? "running" : "exited";
  exited.State.StartedAt = "2026-12-15T00:01:00Z";
  exited.State.FinishedAt = fault === "duration" ? "2026-12-15T00:01:11Z" : "2026-12-15T00:01:01Z";
  if (fault === "exit-code") exited.State.ExitCode = 5;
  if (fault === "oom-transition" || fault === "oom-unknown")
    Object.assign(exited.HostConfig, { OomKillDisable: null });
  if (fault === "config") exited.Config.User = "0:0";
  if (fault === "host-config") exited.HostConfig.Privileged = true;
  const ports = {
    readStopped() {
      reads++;
      return {
        intent: Buffer.from(JSON.stringify({ imageId, planSha256 }) + "\n"),
        receipt: Buffer.from(
          JSON.stringify(receipt) +
            (fault === "receipt" || (fault === "receipt-drift" && reads === 3) ? "\n\n" : "\n"),
        ),
      };
    },
    recheck() {
      hostReads++;
      return fault === "host-before" || (fault === "host-after" && hostReads === 2)
        ? { ...hostIdentity, engineIdSha256: sha("其他引擎") }
        : hostIdentity;
    },
    /** @param {string} text 合成观察 @param {string} actualId 固定容器 */
    reviewStopped(text, actualId) {
      assert.equal(actualId, id);
      assert.equal(JSON.parse(text).State.Status, "created");
      return sha(text);
    },
    reserve() {
      calls.push("意图");
      if (fault === "reserve") throw new Error("不可公开诊断");
    },
    /** @param {Record<string, unknown>} value 合成观察 */
    observe(value) {
      calls.push("附着观察");
      observations.push(value);
    },
    /** @param {Record<string, unknown>} value 合成回执 */
    retain(value) {
      calls.push("回执");
      receipts.push(value);
    },
    /** @param {string[]} args 固定 Docker 参数 @param {boolean} show 是否回显 @param {number} timeout 超时 */
    run(args, show, timeout) {
      assert.equal(show, false);
      assert.equal(timeout, args[1] === "start" ? 10000 : 30000);
      const result = { status: 0, stdout: "", stderr: "" };
      if (args[0] === "version")
        return {
          ...result,
          stdout: JSON.stringify({
            Version: fault === "oom-unknown" ? "其他版本" : "29.10.1",
            ApiVersion: "1.57",
            GitCommit: "54cd494",
            Os: "linux",
            Arch: "amd64",
          }),
        };
      if (args[0] === "info")
        return { ...result, stdout: '{"cgroupVersion":"2","oomKillDisableSupported":false}' };
      assert.equal(args[0], "container");
      assert.equal(args.at(-1), id);
      if (args[1] === "inspect") {
        if (!started) return { ...result, stdout: raw + (fault === "before" ? "\n" : "") };
        exitReads++;
        return {
          ...result,
          stdout: JSON.stringify(exited) + (fault === "exit-drift" && exitReads === 2 ? "\n" : ""),
        };
      }
      if (args[1] === "logs")
        return {
          ...result,
          stdout: started
            ? fault === "logs"
              ? "其他输出"
              : frame
            : fault === "old-logs"
              ? "旧日志"
              : "",
        };
      assert.deepEqual(args, ["container", "start", "--attach", id]);
      assert.equal(started, false);
      started = true;
      calls.push("启动");
      if (fault === "timeout") return { ...result, status: null, error: new Error("超时") };
      return {
        ...result,
        status: fault === "attach-exit" ? 4 : 0,
        stdout: fault === "frame" ? frame + "\n" : frame,
        stderr: fault === "stderr" ? "不可公开诊断" : "",
      };
    },
  };
  return {
    run: () => runCapabilityCandidate(ports, binding, hostIdentity),
    calls,
    observations,
    receipts,
  };
}

void test("固定自检确认拒绝额外参数及真实非法 CLI", () => {
  const confirm = "--confirm-run-gateway-trust-native-capability-selftest";
  requireRuntimeConfirmation([confirm]);
  for (const args of [[], ["--confirm-start"], [confirm, id]]) {
    assert.throws(() => requireRuntimeConfirmation(args), /唯一固定自检/u);
    const result = spawnSync(
      process.execPath,
      [
        fileURLToPath(new URL("./gateway-trust-db-native-capability-runtime.mjs", import.meta.url)),
        ...args,
      ],
      { encoding: "utf8", timeout: 10000 },
    );
    assert.equal(result.status, 1);
    assert.equal(result.stdout, "");
    assert.match(result.stderr, /唯一固定自检/u);
  }
});

void test("同次固定自检仅启动一次并绑定附着及退出回执", () => {
  const f = fixture();
  const result = f.run();
  assert.deepEqual(f.calls, ["意图", "启动", "附着观察", "回执"]);
  assert.equal(result.syntheticKernelCapabilitiesVerified, true);
  assert.equal(result.exitVerified, true);
  assert.equal(result.runtimeIsolationVerified, false);
  assert.equal(result.databaseAuthenticated, false);
  assert.equal(result.startupAdmitted, false);
  assert.equal(result.productionAdmitted, false);
  assert.equal(result.stdoutSha256, sha(frame));
  assert.equal(f.observations[0].protocolMatched, true);
  assert.deepEqual(f.receipts, [result]);
});

void test("启动前原件、停止态、宿主、旧日志及独占冲突全部拒绝", () => {
  for (const fault of ["receipt", "before", "host-before", "old-logs", "reserve"]) {
    const f = fixture(fault);
    assert.throws(f.run, /运行核验失败/u);
    assert.ok(!f.calls.includes("启动"));
    assert.equal(f.receipts.length, 0);
  }
});

void test("附着失败、超时、非法成功帧和额外错误输出不签发回执", () => {
  for (const fault of ["timeout", "attach-exit", "frame", "stderr"]) {
    const f = fixture(fault);
    assert.throws(f.run, /远端退出状态未确认/u);
    assert.deepEqual(f.calls, ["意图", "启动", "附着观察"]);
    assert.equal(f.receipts.length, 0);
  }
});

void test("退出态生命周期、配置、日志和末次证据漂移均拒绝", () => {
  for (const fault of [
    "running",
    "duration",
    "exit-code",
    "config",
    "host-config",
    "logs",
    "host-after",
    "receipt-drift",
    "exit-drift",
  ]) {
    const f = fixture(fault);
    assert.throws(f.run, /运行核验失败/u);
    assert.equal(f.observations.length, 1);
    assert.equal(f.receipts.length, 0);
  }
});

void test("仅固定引擎双次能力证据允许已实证的 OOM 默认展示转换", () => {
  assert.equal(fixture("oom-transition").run().exitVerified, true);
  assert.throws(fixture("oom-unknown").run, /退出宿主配置漂移/u);
});
