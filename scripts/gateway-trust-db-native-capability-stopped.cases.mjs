import assert from "node:assert/strict";
import { test } from "node:test";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import {
  createStopped,
  requireStoppedConfirmation,
  reviewStopped,
  stoppedCreateArgs,
} from "./gateway-trust-db-native-capability-stopped.mjs";

const id = "a".repeat(64);
const image = "sha256:aa590d3524bd337ad3bb527ea14df6c34ed565cf320c6929507ccf9d67b39a57";
const planSha256 = "sha256:25acbaed73a1b4d2d78426e42c76b3b943083c81d3df78171ca2afcb16ef1c9b";
const scope = "org.adui.scada.lab=gateway-trust-native-capability-selftest";
const name = "adui-scada-gateway-trust-native-capability-selftest";
const tmpfs = "rw,nosuid,nodev,noexec,size=1m,mode=1777";
const zero = "0001-01-01T00:00:00Z";
const accepted = {
  status: "GATEWAY_TRUST_NATIVE_CAPABILITY_ISOLATION_PLAN",
  imageId: image,
  planSha256,
  archiveSha256: "sha256:" + "1".repeat(64),
  elfSha256: "sha256:" + "2".repeat(64),
  observedInspectSha256: "sha256:" + "3".repeat(64),
  retainedReceiptSha256: "sha256:" + "4".repeat(64),
  engineIdSha256: "sha256:" + "5".repeat(64),
  securityOptionsSha256: "sha256:" + "6".repeat(64),
  archiveReverified: true,
  retainedReceiptReverified: true,
  localImageIdentityBound: true,
  dedicatedResourcesAbsent: true,
  planOnly: true,
  executionAuthorized: false,
  containersCreated: false,
  containersStarted: false,
  fixedImageVerified: false,
  historicalBuildReceiptRestored: false,
  sourceAuthenticated: false,
  runtimeIsolationVerified: false,
  imageSecurityVerified: false,
  actualCredentialAccessed: false,
  databaseAccessed: false,
  databaseAuthenticated: false,
  startupAdmitted: false,
  productionAdmitted: false,
};

/** 构造合成 Docker 停止态观察，不是实机 inspect 金样。 */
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
        "org.adui.scada.lab": "gateway-trust-native-capability-selftest",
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
      LogConfig: { Type: "local", Config: { "max-size": "1m", "max-file": "1" } },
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

/** @param {string} raw 合成观察原文 */
function sha(raw) {
  return "sha256:" + createHash("sha256").update(raw, "utf8").digest("hex");
}

/** @param {string} fault 固定故障 @param {Record<string, unknown>} [plan] 合成同次计划 */
function fixture(fault = "", plan = accepted) {
  /** @type {string[]} 调用顺序 */
  const calls = [];
  /** @type {Record<string, unknown>[]} 独立回执留存 */
  const receipts = [];
  let inspections = 0;
  const raw = JSON.stringify(snapshot()) + "\n";
  const ports = {
    plan() {
      calls.push("计划");
      return plan;
    },
    reserve() {
      calls.push("意图");
      if (fault === "reserve") throw new Error("不可公开外部诊断");
    },
    /** @param {Record<string, unknown>} report 停止态回执 */
    retain(report) {
      calls.push("回执");
      if (fault === "retain") throw new Error("不可公开外部诊断");
      receipts.push(report);
    },
    /** @param {string} actualId 本次容器身份 */
    recheck(actualId) {
      calls.push("宿主");
      assert.equal(actualId, id);
      return fault === "host" ? { ...plan, engineIdSha256: "漂移" } : plan;
    },
    /** @param {string[]} args 固定参数 @param {boolean} show 是否回显 @param {number} timeout 查询上限 */
    run(args, show, timeout) {
      assert.equal(show, false);
      assert.equal(timeout, 30000);
      if (args[1] === "create") {
        calls.push("创建");
        assert.deepEqual(args, stoppedCreateArgs());
        return {
          status: fault === "create" ? 1 : 0,
          stdout: fault === "id" ? "不完整" : id + "\n",
        };
      }
      calls.push("观察");
      inspections++;
      assert.deepEqual(args, ["container", "inspect", "--format", "{{json .}}", id]);
      if (fault === "first" && inspections === 1) return { status: 0, stdout: "非法观察" };
      if (fault === "last" && inspections === 2) return { status: 0, stdout: raw + "\n" };
      return { status: 0, stdout: raw };
    },
  };
  return { calls, receipts, raw, create: () => createStopped(ports) };
}

void test("停止态命令仅接受固定确认并拒绝真实 CLI 的非法参数", () => {
  const confirm = "--confirm-create-stopped-gateway-trust-native-capability";
  requireStoppedConfirmation([confirm]);
  for (const args of [[], ["--confirm-start"], [confirm, "--image"]]) {
    assert.throws(() => requireStoppedConfirmation(args), /唯一固定停止态创建确认/u);
    const result = spawnSync(
      process.execPath,
      [
        fileURLToPath(new URL("./gateway-trust-db-native-capability-stopped.mjs", import.meta.url)),
        ...args,
      ],
      { encoding: "utf8", timeout: 10000 },
    );
    assert.equal(result.error, undefined);
    assert.equal(result.status, 1);
    assert.equal(result.stdout, "");
    assert.match(result.stderr, /唯一固定停止态创建确认/u);
  }
});

void test("停止态命令精确绑定镜像和隔离配置且不启动拉取或挂载宿主资源", () => {
  assert.deepEqual(stoppedCreateArgs(), [
    "container",
    "create",
    "--name",
    name,
    "--label",
    scope,
    "--platform",
    "linux/amd64",
    "--pull",
    "never",
    "--user",
    "999:999",
    "--entrypoint",
    "/capability-selftest",
    "--network",
    "none",
    "--ipc",
    "none",
    "--cgroupns",
    "private",
    "--read-only",
    "--cap-drop",
    "ALL",
    "--security-opt",
    "no-new-privileges=true",
    "--tmpfs",
    "/tmp:" + tmpfs,
    "--pids-limit",
    "16",
    "--memory",
    "64m",
    "--memory-swap",
    "64m",
    "--cpus",
    "0.5",
    "--restart",
    "no",
    "--log-driver",
    "local",
    "--log-opt",
    "max-size=1m",
    "--log-opt",
    "max-file=1",
    "--runtime",
    "runc",
    "--init=false",
    "--no-healthcheck",
    image,
    "--self-test",
  ]);
});

void test("停止态审核绑定完整容器观察原文及固定配置", () => {
  const raw = JSON.stringify(snapshot());
  assert.equal(reviewStopped(raw, id), sha(raw));
  assert.throws(() => reviewStopped(raw, "b".repeat(64)), /完整身份/u);
  assert.throws(() => reviewStopped("{}", id), /完整身份/u);
  assert.throws(() => reviewStopped(" ".repeat(1024 * 1024 + 1), id), /观察边界/u);
});

void test("停止态审核拒绝曾运行过或实际镜像身份漂移", () => {
  for (const patch of [
    { Status: "running" },
    { Pid: 1 },
    { StartedAt: "其他时间" },
    { OOMKilled: true },
    { Running: true },
  ]) {
    const item = snapshot();
    Object.assign(item.State, patch);
    assert.throws(() => reviewStopped(JSON.stringify(item), id), /从未启动状态/u);
  }
  for (const patch of [
    { digest: "其他摘要" },
    { size: 667 },
    { platform: { os: "linux", architecture: "arm64" } },
    { mediaType: "其他类型" },
  ]) {
    const item = snapshot();
    Object.assign(item.ImageManifestDescriptor, patch);
    assert.throws(() => reviewStopped(JSON.stringify(item), id), /平台镜像描述符/u);
  }
});

void test("停止态审核拒绝用户入口环境与安全配置或资源预算变化", () => {
  for (const patch of [
    { User: "0:0" },
    { Cmd: [] },
    { Env: ["外部值"] },
    { Labels: {} },
    { Tty: true },
  ]) {
    const item = snapshot();
    Object.assign(item.Config, patch);
    assert.throws(() => reviewStopped(JSON.stringify(item), id), /入口用户标签或环境/u);
  }
  for (const patch of [
    { Privileged: true },
    { PidMode: "host" },
    { CapAdd: ["SYS_ADMIN"] },
    { SecurityOpt: ["seccomp=unconfined"] },
    { ReadonlyRootfs: false },
    { Init: true },
    { MaskedPaths: [] },
    { Memory: 0 },
    { NanoCpus: 0 },
    { RestartPolicy: { Name: "always" } },
  ]) {
    const item = snapshot();
    Object.assign(item.HostConfig, patch);
    assert.throws(
      () => reviewStopped(JSON.stringify(item), id),
      /宿主命名空间或安全配置|资源预算/u,
    );
  }
});

void test("停止态审核拒绝额外绑定卷设备端口及外部网络", () => {
  for (const patch of [
    { Binds: ["外部路径"] },
    { Mounts: [{}] },
    { Devices: [{}] },
    { Tmpfs: {} },
    { PublishAllPorts: true },
    { PortBindings: { "80/tcp": [] } },
  ]) {
    const item = snapshot();
    Object.assign(item.HostConfig, patch);
    assert.throws(() => reviewStopped(JSON.stringify(item), id), /挂载设备或端口/u);
  }
  const item = snapshot();
  Object.assign(item.NetworkSettings.Networks, { bridge: {} });
  assert.throws(() => reviewStopped(JSON.stringify(item), id), /独立网络端点/u);
  const extra = snapshot();
  Object.assign(extra, { Mounts: [{}] });
  assert.throws(() => reviewStopped(JSON.stringify(extra), id), /挂载设备或端口/u);
});

void test("停止态成功仅创建一次并留存同次双观察和独立回执", () => {
  const f = fixture();
  const report = f.create();
  assert.deepEqual(f.calls, ["计划", "意图", "创建", "观察", "宿主", "观察", "回执"]);
  assert.deepEqual(f.receipts, [report]);
  assert.equal(report.containerId, id);
  assert.equal(report.inspectSha256, sha(f.raw));
  assert.equal(report.stoppedConfigurationVerified, true);
  assert.equal(report.containersCreated, true);
  assert.equal(report.containersStarted, false);
  assert.equal(report.startupAdmitted, false);
  assert.equal(report.runtimeIsolationVerified, false);
  assert.equal(report.productionAdmitted, false);
  assert.equal(report.databaseAccessed, false);
});

void test("停止态拒绝计划身份准入漂移或独占意图冲突且不创建", () => {
  for (const patch of [
    { planSha256: "其他计划" },
    { executionAuthorized: true },
    { productionAdmitted: true },
    { archiveReverified: false },
    { dedicatedResourcesAbsent: false },
  ]) {
    const f = fixture("", { ...accepted, ...patch });
    assert.throws(f.create, /计划身份或准入边界/u);
    assert.deepEqual(f.calls, ["计划"]);
  }
  const f = fixture("reserve");
  assert.throws(f.create, /独占创建意图留存/u);
  assert.deepEqual(f.calls, ["计划", "意图"]);
});

void test("停止态创建失败或身份未知时不重试不核验其他容器", () => {
  for (const fault of ["create", "id"]) {
    const f = fixture(fault);
    assert.throws(f.create, /创建命令结果未知|创建返回完整身份未知/u);
    assert.deepEqual(f.calls, ["计划", "意图", "创建"]);
    assert.equal(f.receipts.length, 0);
  }
});

void test("停止态创建后失败保留现场且不签发成功回执或自动清理", () => {
  for (const fault of ["first", "host", "last", "retain"]) {
    const f = fixture(fault);
    assert.throws(f.create, /容器观察格式|原件或引擎身份漂移|观察期间漂移|回执留存/u);
    assert.equal(f.calls.filter((x) => x === "创建").length, 1);
    assert.equal(f.receipts.length, 0);
  }
});
