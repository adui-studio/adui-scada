import assert from "node:assert/strict";
import { test } from "node:test";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import {
  acceptedCapabilityHostIdentity as host,
  acceptedCapabilityStoppedBinding as original,
  capabilityStoppedReceipt,
} from "./gateway-trust-db-native-capability-runtime.mjs";
import {
  reviewStopped,
  reviewStoppedV2,
  stoppedCreateArgs,
  stoppedCreateArgsV2,
} from "./gateway-trust-db-native-capability-stopped.mjs";
import { capabilityIsolationContract } from "./gateway-trust-db-native-capability-isolation.mjs";
import {
  createCapabilityStoppedV2,
  planCapabilityV2,
  requireV2Confirmation,
  reviewV2Roster,
  runCapabilityV2Candidate,
} from "./gateway-trust-db-native-capability-v2.mjs";

const id = "a".repeat(64);
const image = original.imageId;
const name = "adui-scada-gateway-trust-native-capability-selftest-v2";
const scope = "org.adui.scada.lab=gateway-trust-native-capability-selftest-v2";
const tmpfs = "rw,nosuid,nodev,noexec,size=1m,mode=1777";
const zero = "0001-01-01T00:00:00Z";
const frame =
  '{"status":"GATEWAY_TRUST_NATIVE_CAPABILITY_SELF_TEST","syntheticOnly":true,"identityMatched":true,"restrictedOpenMatched":true,"sealMatched":true,"forkInheritanceMatched":true,"ownChildRecoveryMatched":true,"fixedImageVerified":false,"actualCredentialAccessed":false,"databaseAccessed":false,"databaseAuthenticated":false,"databaseBackendsReclaimed":false,"productionAdmitted":false}\n';

/** @param {string} value 原始合成文本 */
function sha(value) {
  return "sha256:" + createHash("sha256").update(value, "utf8").digest("hex");
}

/** 复用原停止态合成结构，仅变更 V2 名称、实验标签和日志配置。 */
function snapshot() {
  return {
    Id: id,
    Name: "/" + name,
    Image: image,
    Path: "/capability-selftest",
    Args: ["--self-test"],
    RestartCount: 0,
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
      StartedAt: zero,
      FinishedAt: zero,
    },
    ImageManifestDescriptor: {
      digest: image,
      size: 668,
      mediaType: "application/vnd.oci.image.manifest.v1+json",
      platform: { os: "linux", architecture: "amd64" },
    },
    Config: {
      User: "999:999",
      Image: image,
      Entrypoint: ["/capability-selftest"],
      Cmd: ["--self-test"],
      Labels: {
        "org.adui.scada.scope": "gateway-trust-native-capability",
        "org.adui.scada.lab": "gateway-trust-native-capability-selftest-v2",
        "org.adui.scada.source.sha256":
          "03891c38578423412323a0dbdda9ba07eb60fef696f17c332471509557fd1eda",
      },
      OpenStdin: false,
      StdinOnce: false,
      AttachStdin: false,
      Tty: false,
      Volumes: null,
      ExposedPorts: null,
      OnBuild: null,
      Shell: null,
      WorkingDir: "",
      Healthcheck: { Test: ["NONE"] },
      Env: ["PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"],
    },
    HostConfig: {
      ReadonlyRootfs: true,
      Privileged: false,
      AutoRemove: false,
      NetworkMode: "none",
      PidMode: "",
      IpcMode: "none",
      CgroupnsMode: "private",
      UTSMode: "",
      UsernsMode: "",
      Init: false,
      Runtime: "runc",
      CapAdd: null,
      CapDrop: ["ALL"],
      SecurityOpt: ["no-new-privileges=true"],
      MaskedPaths: ["/proc/kcore"],
      ReadonlyPaths: ["/proc/sys"],
      PidsLimit: 16,
      Memory: 67108864,
      MemorySwap: 67108864,
      NanoCpus: 500000000,
      OomKillDisable: false,
      RestartPolicy: { Name: "no", MaximumRetryCount: 0 },
      LogConfig: {
        Type: "local",
        Config: { "max-size": "1m", "max-file": "1", compress: "false" },
      },
      Tmpfs: { "/tmp": tmpfs },
      Binds: null,
      Mounts: null,
      VolumesFrom: null,
      Devices: [],
      DeviceRequests: null,
      DeviceCgroupRules: null,
      GroupAdd: null,
      Links: null,
      ExtraHosts: null,
      Sysctls: null,
      PublishAllPorts: false,
      PortBindings: {},
    },
    Mounts: [],
    NetworkSettings: {
      Ports: {},
      Networks: {
        none: {
          IPAddress: "",
          GlobalIPv6Address: "",
          Gateway: "",
          IPv6Gateway: "",
          Aliases: null,
          Links: null,
        },
      },
    },
  };
}

/** @param {string} fault 固定创建故障 */
function fixture(fault = "") {
  /** @type {string[]} 调用名册 */
  const calls = [];
  /** @type {Record<string, unknown>[]} 独立回执 */
  const receipts = [];
  let inspections = 0;
  const raw = JSON.stringify(snapshot()) + "\n";
  const ports = {
    /** @param {string} actualId 当前完整身份或空名册 */
    recheck(actualId) {
      calls.push("宿主:" + actualId);
      return fault === "host-before" ||
        (fault === "host-after" && actualId !== "") ||
        (fault === "host-reserved" && calls.includes("意图"))
        ? { ...host, engineIdSha256: sha("漂移") }
        : host;
    },
    /** @param {{imageId: string, planSha256: string}} intent 新固定意图 */
    reserve(intent) {
      calls.push("意图");
      assert.equal(intent.imageId, image);
      if (fault === "reserve") throw new Error("外部诊断");
    },
    /** @param {Record<string, unknown>} report 新回执 */
    retain(report) {
      calls.push("回执");
      if (fault === "retain") throw new Error("外部诊断");
      receipts.push(report);
    },
    /** @param {string[]} args 固定参数 @param {boolean} show 是否回显 @param {number} timeout 超时 */
    run(args, show, timeout) {
      assert.equal(show, false);
      assert.equal(timeout, 30000);
      const result = { status: 0, stdout: "", stderr: "" };
      if (args[1] === "create") {
        assert.deepEqual(args, stoppedCreateArgsV2());
        calls.push("创建");
        return {
          ...result,
          stdout:
            fault === "old-id" ? original.containerId : fault === "bad-id" ? "不完整" : id + "\n",
          status: fault === "create" ? 1 : 0,
        };
      }
      if (args[1] === "logs") {
        assert.deepEqual(args, ["container", "logs", id]);
        calls.push("日志");
        return {
          ...result,
          status: fault === "log-exit" ? 1 : 0,
          stdout: fault === "log-output" ? "旧日志" : "",
          stderr: fault === "log-stderr" ? "外部诊断" : "",
          error: fault === "log-error" ? new Error("超时") : undefined,
        };
      }
      assert.deepEqual(args, ["container", "inspect", "--format", "{{json .}}", id]);
      calls.push("观察");
      inspections++;
      return {
        ...result,
        stdout: fault === "inspect-drift" && inspections === 2 ? raw + "\n" : raw,
      };
    },
  };
  return {
    calls,
    receipts,
    raw,
    plan: () => planCapabilityV2(ports),
    create: () => createCapabilityStoppedV2(ports),
  };
}

void test("V2 只允许独立计划与停止态创建确认而无真实启动入口", () => {
  assert.equal(
    requireV2Confirmation(["--confirm-plan-gateway-trust-native-capability-v2"]),
    "plan",
  );
  assert.equal(
    requireV2Confirmation(["--confirm-create-stopped-gateway-trust-native-capability-v2"]),
    "create",
  );
  for (const args of [
    [],
    ["--confirm-run-gateway-trust-native-capability-selftest-v2"],
    ["--confirm-create-stopped-gateway-trust-native-capability-v2", id],
  ]) {
    assert.throws(() => requireV2Confirmation(args), /唯一固定 V2/u);
    const result = spawnSync(
      process.execPath,
      [
        fileURLToPath(new URL("./gateway-trust-db-native-capability-v2.mjs", import.meta.url)),
        ...args,
      ],
      { encoding: "utf8", timeout: 10000 },
    );
    assert.equal(result.status, 1);
    assert.equal(result.stdout, "");
    assert.match(result.stderr, /唯一固定 V2/u);
  }
});

void test("V2 新计划绑定原回执和失败摘要并仅改变固定代次及压缩配置", () => {
  const f = fixture();
  const plan = f.plan();
  assert.deepEqual(f.calls, ["宿主:"]);
  assert.deepEqual(plan.contract, {
    ...capabilityIsolationContract(),
    containerName: name,
    scope,
    logCompress: false,
  });
  assert.equal(plan.originalStopped.containerId, original.containerId);
  assert.equal(
    plan.originalStopped.stoppedReceiptSha256,
    capabilityStoppedReceipt(original).stoppedReceiptSha256,
  );
  assert.equal(
    plan.originalStopped.logRejectionSha256,
    "sha256:73cd41bda8d98d78c6c4122d7b314135fc53d000c8fd060b86ccb721efb31ec6",
  );
  assert.notEqual(plan.planSha256, original.planSha256);
  assert.equal(plan.planSha256, fixture().plan().planSha256);
  assert.equal(plan.executionAuthorized, false);
  assert.equal(plan.productionAdmitted, false);
  assert.deepEqual(
    stoppedCreateArgsV2(),
    stoppedCreateArgs().flatMap((arg) =>
      arg === name.slice(0, -3) || arg === scope.slice(0, -3)
        ? [arg + "-v2"]
        : arg === "max-file=1"
          ? [arg, "--log-opt", "compress=false"]
          : [arg],
    ),
  );
});

void test("V2 停止态审核拒绝旧代次、缺失或非法压缩值和额外日志选项", () => {
  const item = snapshot();
  const raw = JSON.stringify(item);
  assert.equal(reviewStoppedV2(raw, id), sha(raw));
  assert.throws(() => reviewStopped(raw, id), /完整身份/u);
  for (const config of [
    { "max-size": "1m", "max-file": "1" },
    { "max-size": "1m", "max-file": "1", compress: "true" },
    { "max-size": "1m", "max-file": "1", compress: false },
    { "max-size": "1m", "max-file": "2", compress: "false" },
    { "max-size": "1m", "max-file": "1", compress: "false", extra: "其他" },
  ]) {
    const changed = snapshot();
    Object.assign(changed.HostConfig.LogConfig, { Config: config });
    assert.throws(() => reviewStoppedV2(JSON.stringify(changed), id), /资源预算/u);
  }
  const privileged = snapshot();
  privileged.HostConfig.Privileged = true;
  assert.throws(() => reviewStoppedV2(JSON.stringify(privileged), id), /安全配置/u);
});

void test("V2 专用名册仅接受新固定容器且拒绝旧容器和额外网络卷", () => {
  for (const fault of ["", "容器", "网络", "卷", "错误输出"]) {
    /** @param {string[]} args 固定只读名册参数 */
    const run = (args) => {
      assert.equal(args[1], "ls");
      const stdout =
        args[0] === "container"
          ? (fault === "容器" ? original.containerId : id) + "\n"
          : fault === (args[0] === "network" ? "网络" : "卷")
            ? "额外资源\n"
            : "";
      return { status: 0, stdout, stderr: fault === "错误输出" ? "外部诊断" : "" };
    };
    if (fault === "") reviewV2Roster(run, id);
    else assert.throws(() => reviewV2Roster(run, id), /V2 核验失败/u);
  }
  assert.throws(
    () => reviewV2Roster(() => ({ status: 0, stdout: "", stderr: "" }), original.containerId),
    /V2 容器身份/u,
  );
});

void test("V2 创建仅一次并在独立空日志及末次观察后保留回执", () => {
  const f = fixture();
  const report = f.create();
  assert.deepEqual(f.calls, [
    "宿主:",
    "意图",
    "宿主:",
    "创建",
    "观察",
    "日志",
    "宿主:" + id,
    "观察",
    "回执",
  ]);
  assert.deepEqual(f.receipts, [report]);
  assert.equal(report.status, "GATEWAY_TRUST_NATIVE_CAPABILITY_STOPPED_V2_CREATED");
  assert.equal(report.containerId, id);
  assert.equal(report.inspectSha256, sha(f.raw));
  assert.equal(report.logReadabilityVerified, true);
  assert.equal(report.containersStarted, false);
  assert.equal(report.databaseAccessed, false);
  assert.equal(report.productionAdmitted, false);
});

void test("V2 前置漂移及独占失败拒绝创建，创建后失败不签发回执或重试", () => {
  for (const fault of [
    "host-before",
    "reserve",
    "host-reserved",
    "create",
    "old-id",
    "bad-id",
    "log-exit",
    "log-output",
    "log-stderr",
    "log-error",
    "host-after",
    "inspect-drift",
    "retain",
  ]) {
    const f = fixture(fault);
    assert.throws(f.create, /V2 核验失败/u);
    assert.equal(
      f.calls.filter((call) => call === "创建").length,
      ["host-before", "reserve", "host-reserved"].includes(fault) ? 0 : 1,
    );
    assert.equal(f.receipts.length, 0);
  }
});

/** @param {string} fault 固定合成运行故障 */
function runtimeFixture(fault = "") {
  const f = fixture();
  const stoppedReceipt = f.create();
  const binding = {
    imageId: image,
    planSha256: stoppedReceipt.planSha256,
    containerId: id,
    inspectSha256: sha(f.raw),
  };
  let started = false;
  /** @type {string[]} 运行调用名册 */
  const calls = [];
  /** @type {Record<string, unknown>[]} 独立运行回执 */
  const receipts = [];
  const exited = snapshot();
  Object.assign(exited.State, {
    Status: "exited",
    StartedAt: "2026-12-15T01:00:00Z",
    FinishedAt: "2026-12-15T01:00:01Z",
  });
  const ports = {
    readStopped() {
      return {
        intent: Buffer.from(
          JSON.stringify({ imageId: binding.imageId, planSha256: binding.planSha256 }) + "\n",
        ),
        receipt: Buffer.from(
          JSON.stringify(
            fault === "old-receipt" ? capabilityStoppedReceipt(binding) : stoppedReceipt,
          ) + "\n",
        ),
      };
    },
    recheck: () => host,
    reviewStopped: reviewStoppedV2,
    reserve() {
      calls.push("意图");
    },
    observe() {
      calls.push("附着观察");
    },
    /** @param {Record<string, unknown>} report 独立运行回执 */
    retain(report) {
      receipts.push(report);
    },
    /** @param {string[]} args 固定命令 @param {boolean} show 是否回显 @param {number} timeout 超时 */
    run(args, show, timeout) {
      assert.equal(show, false);
      assert.equal(timeout, args[1] === "start" ? 10000 : 30000);
      const result = { status: 0, stdout: "", stderr: "" };
      if (args[0] === "version")
        return {
          ...result,
          stdout:
            '{"Version":"29.10.1","ApiVersion":"1.57","GitCommit":"54cd494","Os":"linux","Arch":"amd64"}',
        };
      if (args[0] === "info")
        return { ...result, stdout: '{"cgroupVersion":"2","oomKillDisableSupported":false}' };
      assert.equal(args.at(-1), id);
      if (args[1] === "inspect")
        return { ...result, stdout: started ? JSON.stringify(exited) : f.raw };
      if (args[1] === "logs")
        return { ...result, stdout: started ? frame : fault === "old-logs" ? "旧日志" : "" };
      assert.deepEqual(args, ["container", "start", "--attach", id]);
      assert.equal(started, false);
      started = true;
      calls.push("启动");
      return { ...result, stdout: frame };
    },
  };
  return {
    calls,
    receipts,
    run: () => runCapabilityV2Candidate(ports, fault === "old-binding" ? original : binding),
  };
}

void test("V2 合成运行候选绑定新回执并复用原退出及独立日志门禁", () => {
  const f = runtimeFixture();
  const report = f.run();
  assert.equal(report.status, "GATEWAY_TRUST_NATIVE_CAPABILITY_RUNTIME_V2_REVIEWED");
  assert.equal(report.syntheticKernelCapabilitiesVerified, true);
  assert.equal(report.exitVerified, true);
  assert.equal(report.runtimeIsolationVerified, false);
  assert.equal(report.productionAdmitted, false);
  assert.deepEqual(f.calls, ["意图", "启动", "附着观察"]);
  assert.deepEqual(f.receipts, [report]);
  for (const fault of ["old-receipt", "old-binding", "old-logs"]) {
    const rejected = runtimeFixture(fault);
    assert.throws(rejected.run, /核验失败/u);
    assert.deepEqual(rejected.calls, []);
    assert.equal(rejected.receipts.length, 0);
  }
});
