import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import {
  reviewStopped,
  reviewStoppedV2,
  reviewStoppedV3,
  stoppedCreateArgsV3,
} from "./gateway-trust-db-native-capability-stopped.mjs";
import { recheckCapabilityV3 } from "./gateway-trust-db-native-capability-plan-v3.mjs";
import {
  createCapabilityStoppedV3,
  createV3StoppedEvidence,
  requireV3StoppedConfirmation,
  verifyAcceptedV3Plan,
} from "./gateway-trust-db-native-capability-stopped-v3.mjs";

const confirmation = "--confirm-create-stopped-gateway-trust-native-capability-v3";
const id = "a".repeat(64);
const oldId = "b00efba55aad60ac8c16d49c52683696ac3c77d88e6656676748914fac48a5ef";
const oldV2Id = "f161c21c4e2bf23da5fea61a0f63bb64f45b0be6d45baf2ff3a8c20e8ae3e8c7";
const name = "adui-scada-gateway-trust-native-capability-selftest";
const image = "sha256:f12ceb8bc1226fce0d352c5ab08e2214bfb8f77e525923649be2d0ed432bc331";
const oldImage = "sha256:aa590d3524bd337ad3bb527ea14df6c34ed565cf320c6929507ccf9d67b39a57";
const planSha = "sha256:5443e20a2347f145cf9e1db96faca74b9c32ae61e0048eb005300d040494de9f";
const scope = "org.adui.scada.lab=gateway-trust-native-capability-selftest-v3";
const tmpfs = "rw,nosuid,nodev,noexec,size=1m,mode=1777";
const zero = "0001-01-01T00:00:00Z";

/** 维护者实际计划投影，仅供合成编排回归，不是可执行授权文件。 */
function plan() {
  return JSON.parse(
    '{"status":"GATEWAY_TRUST_NATIVE_CAPABILITY_ISOLATION_V3_PLAN","imageId":"sha256:f12ceb8bc1226fce0d352c5ab08e2214bfb8f77e525923649be2d0ed432bc331","imageIdKind":"TARGET_DESCRIPTOR","manifestDigest":"sha256:f12ceb8bc1226fce0d352c5ab08e2214bfb8f77e525923649be2d0ed432bc331","manifestSize":668,"manifestMediaType":"application/vnd.oci.image.manifest.v1+json","configDigest":"sha256:1ff8fced667c9392bead689e4f21b0b25c651e412b49e9f9555f238360206cc3","diffIds":["sha256:69925eba5e75457ec6d147738e929c5fe8aa30853c3241a9c85351fb5fc9c7a2","sha256:27daa55fef3db0b559ef9577d555001c748d134c2223b70f0e93956d06874a09"],"layerDigests":["sha256:cd634f76ff9a99a24e560052ae4f268f8fe57c19fcc342046e368240db6e8173","sha256:4afe25d69b77c45381208144ee3de3613c44edc81bb506af47583b1d6670e8f3"],"elfSha256":"sha256:169dfeb9240fb467933c799df2ccbef699180669d4c94757cc10b0ace42860d8","sourceSha256":"sha256:12aac96f07c82a3dbeb9fd903f221c92521670c7d89dba9129b0627e80eb613b","recipeSha256":"sha256:a37d65d929c9192adb63602bde948be7805ab1a0510fa5fab9e8b016e173a828","sourceBlob":"d4655322c7ed2f81b742ebb2afbb34225d4d7f69","recipeBlob":"cb7c088e7f9bff206003c567392d881b147e42e0","metadataSha256":"sha256:45c4957a0676d6f92a31d0912a9a7214d1df7b7e1b9e5ecdedb2b0eb6bb89e04","inspectSha256":"sha256:c2e482521d7a3e6ca18a7bd3cdb9d7cebecbfc8279b42d47909a326fb7f7c0a7","iidSha256":"sha256:8c295a2964835741532d993684df12815f876409e86fa22592a31814423d415c","buildReceiptSha256":"sha256:b82f976a96c4c44bd5b64143f850d666d9bc8d36f83f8c3ddc1919ef4c07c6d7","archiveSha256":"sha256:04362f44d67745969a67ff8c711801b75f1c305a0e26b97e188435a6043dc6fa","archiveReceiptSha256":"sha256:dc1af69a287702d17c25e96fd8e39b0757a232724f006dbcc7d255971ee2b35a","previousV2FailureProjectionSha256":"sha256:1579afab6bc025ebf8b378f123b528cd8f906055f66d3c67b9577b513dc0653d","engineIdSha256":"sha256:ad2dbc4ed8903183d86703dcc6a911d5c423e8e35102a0157b7f68cd09f21480","securityOptionsSha256":"sha256:4ee116007ae00bf2c86ad040e719a37b68c0dd08160d5667bf9458b7a5678566","contract":{"containerName":"adui-scada-gateway-trust-native-capability-selftest-v3","scope":"org.adui.scada.lab=gateway-trust-native-capability-selftest-v3","platform":"linux/amd64","user":"999:999","entrypoint":["/capability-selftest"],"command":["--self-test"],"network":"none","pidNamespace":"private","ipc":"none","cgroupNamespace":"private","readOnlyRoot":true,"capDrop":["ALL"],"noNewPrivileges":true,"seccomp":"builtin","privileged":false,"additionalGroups":[],"environmentOverrides":[],"binds":[],"volumes":[],"devices":[],"publishedPorts":[],"tmpfs":{"path":"/tmp","options":"rw,nosuid,nodev,noexec,size=1m,mode=1777"},"pidsLimit":16,"memoryBytes":67108864,"memorySwapBytes":67108864,"cpuQuota":0.5,"restartPolicy":"no","pullPolicy":"never","logDriver":"local","logMaxSize":"1m","logMaxFiles":1,"runtimeDeadlineMs":10000,"autoRemove":false,"automaticRetry":false,"logCompress":false,"runtime":"runc","init":false,"healthcheckDisabled":true},"planSha256":"sha256:5443e20a2347f145cf9e1db96faca74b9c32ae61e0048eb005300d040494de9f","planOnly":true,"archiveReverified":true,"retainedReceiptReverified":true,"originalHistoryReverified":true,"localImageIdentityBound":true,"dedicatedResourcesAbsent":true,"executionAuthorized":false,"containersCreated":false,"containersStarted":false,"fixedImageVerified":false,"sourceAuthenticated":false,"imageSecurityVerified":false,"runtimeIsolationVerified":false,"actualCredentialAccessed":false,"databaseAccessed":false,"databaseAuthenticated":false,"startupAdmitted":false,"productionAdmitted":false}',
  );
}

function binding() {
  const entries = Object.entries(plan());
  return Object.fromEntries(
    entries.slice(
      1,
      entries.findIndex(([key]) => key === "planSha256"),
    ),
  );
}

/** @param {string} raw 原始观察文本 */
function sha(raw) {
  return "sha256:" + createHash("sha256").update(raw).digest("hex");
}

/** @param {1 | 2 | 3} generation 合成代次，非实际容器观察。 */
function snapshot(generation = 3) {
  const suffix = generation === 1 ? "" : "-v" + generation;
  const imageId = generation === 3 ? image : oldImage;
  return {
    Id: id,
    Name: "/" + name + suffix,
    Image: imageId,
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
      digest: imageId,
      size: 668,
      mediaType: "application/vnd.oci.image.manifest.v1+json",
      platform: { os: "linux", architecture: "amd64" },
    },
    Config: {
      User: "999:999",
      Image: imageId,
      Entrypoint: ["/capability-selftest"],
      Cmd: ["--self-test"],
      Labels: {
        "org.adui.scada.scope":
          generation === 3
            ? "gateway-trust-native-capability-v3"
            : "gateway-trust-native-capability",
        "org.adui.scada.source.sha256":
          generation === 3
            ? "12aac96f07c82a3dbeb9fd903f221c92521670c7d89dba9129b0627e80eb613b"
            : "03891c38578423412323a0dbdda9ba07eb60fef696f17c332471509557fd1eda",
        "org.adui.scada.lab": "gateway-trust-native-capability-selftest" + suffix,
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
        Config: {
          "max-size": "1m",
          "max-file": "1",
          ...(generation === 1 ? {} : { compress: "false" }),
        },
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
    NetworkSettings: { Ports: {}, Networks: {} },
  };
}

/** @param {string} [stdout] 合成命令输出 */
function ok(stdout = "") {
  return { status: 0, stdout, stderr: "" };
}

/** @param {Partial<Parameters<typeof createCapabilityStoppedV3>[0]>} [overrides] 单项替身故障 */
function fixture(overrides = {}) {
  /** @type {string[]} 阶段调用名册。 */
  const events = [];
  /** @type {string[][]} 合成命令名册。 */
  const commands = [];
  /** @type {Record<string, unknown>[]} 成功回执名册。 */
  const reports = [];
  const raw = JSON.stringify(snapshot()) + "\n";
  /** @type {Parameters<typeof createCapabilityStoppedV3>[0]} 合成编排端口。 */
  const ports = {
    plan() {
      events.push("计划");
      return plan();
    },
    reserve() {
      events.push("登记");
    },
    recheck(value) {
      events.push("复验:" + value);
      return binding();
    },
    run(args, show, timeout) {
      assert.equal(show, false);
      assert.equal(timeout, 30000);
      commands.push(args);
      events.push(args[1] ?? "");
      if (args[1] === "create") return ok(id + "\n");
      if (args[1] === "inspect") return ok(raw);
      assert.deepEqual(args, ["container", "logs", id]);
      return ok();
    },
    retain(report) {
      events.push("回执");
      reports.push(report);
    },
    ...overrides,
  };
  return { ports, events, commands, reports, raw };
}

void test("V3 固定创建确认拒绝计划、运行、额外身份及真实非法 CLI", () => {
  requireV3StoppedConfirmation([confirmation]);
  for (const args of [
    [],
    [confirmation, image],
    ["--confirm-plan-gateway-trust-native-capability-v3"],
    ["--confirm-run-gateway-trust-native-capability-selftest-v3"],
  ])
    assert.throws(() => requireV3StoppedConfirmation(args), /唯一固定/u);
  const path = fileURLToPath(
    new URL("./gateway-trust-db-native-capability-stopped-v3.mjs", import.meta.url),
  );
  const result = spawnSync(process.execPath, [path, "--self-test"], {
    encoding: "utf8",
    timeout: 10000,
    shell: false,
  });
  assert.equal(result.status, 1);
  assert.equal(result.error, undefined);
  assert.equal(result.stdout, "");
  assert.match(result.stderr, /唯一固定 V3 停止态创建确认/u);
});

void test("V3 绑定维护者实际完整计划和全部契约而非自报摘要", () => {
  verifyAcceptedV3Plan(plan());
  assert.equal(sha(JSON.stringify(binding())), planSha);
  for (const bad of [
    { ...plan(), planSha256: "sha256:" + "0".repeat(64) },
    { ...plan(), containersStarted: true },
    { ...plan(), manifestSize: 669 },
    { ...plan(), contract: { ...plan().contract, logCompress: true } },
    { ...plan(), extra: false },
  ])
    assert.throws(() => verifyAcceptedV3Plan(bad), /完整计划漂移/u);
});

void test("V3 唯一固定创建命令完整保留隔离和日志边界", () => {
  assert.deepEqual(stoppedCreateArgsV3(), [
    "container",
    "create",
    "--name",
    name + "-v3",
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
    "--log-opt",
    "compress=false",
    "--runtime",
    "runc",
    "--init=false",
    "--no-healthcheck",
    image,
    "--self-test",
  ]);
});

void test("三代完整停止态审核保持各自镜像、标签及原字节摘要", () => {
  for (const [generation, review] of /** @type {const} 三代固定审核对应。 */ ([
    [1, reviewStopped],
    [2, reviewStoppedV2],
    [3, reviewStoppedV3],
  ])) {
    const raw = JSON.stringify(snapshot(generation)) + "\n";
    assert.equal(review(raw, id), sha(raw));
  }
  for (const generation of /** @type {const} 旧代次名册。 */ ([1, 2]))
    assert.throws(() => reviewStoppedV3(JSON.stringify(snapshot(generation)), id), /完整身份/u);
  for (const prior of [oldId, oldV2Id])
    assert.throws(
      () => reviewStoppedV3(JSON.stringify({ ...snapshot(), Id: prior }), prior),
      /禁止旧容器身份/u,
    );
});

void test("V3 容器拒绝描述符、标签、启动状态及宿主安全漂移", () => {
  const base = snapshot();
  for (const bad of [
    { ...base, Image: oldImage },
    { ...base, ImageManifestDescriptor: { ...base.ImageManifestDescriptor, size: 669 } },
    {
      ...base,
      ImageManifestDescriptor: { ...base.ImageManifestDescriptor, mediaType: "合成类型" },
    },
    { ...base, Config: { ...base.Config, Labels: snapshot(2).Config.Labels } },
    { ...base, State: { ...base.State, StartedAt: "2026-12-15T00:00:00Z" } },
    { ...base, HostConfig: { ...base.HostConfig, Privileged: true } },
    { ...base, HostConfig: { ...base.HostConfig, GroupAdd: ["999"] } },
    { ...base, HostConfig: { ...base.HostConfig, LogConfig: snapshot(1).HostConfig.LogConfig } },
    { ...base, Mounts: [{ Source: "合成挂载" }] },
  ])
    assert.throws(() => reviewStoppedV3(JSON.stringify(bad), id), /停止态创建失败/u);
});

void test("V3 合成成功仅创建一次并独立复验日志、名册及两次停止态", () => {
  const f = fixture();
  const result = createCapabilityStoppedV3(f.ports);
  assert.deepEqual(f.events, [
    "计划",
    "登记",
    "复验:",
    "create",
    "inspect",
    "logs",
    "复验:" + id,
    "inspect",
    "回执",
  ]);
  assert.deepEqual(f.commands, [
    stoppedCreateArgsV3(),
    ["container", "inspect", "--format", "{{json .}}", id],
    ["container", "logs", id],
    ["container", "inspect", "--format", "{{json .}}", id],
  ]);
  assert.deepEqual(f.reports, [result]);
  assert.equal(result.status, "GATEWAY_TRUST_NATIVE_CAPABILITY_STOPPED_V3_CREATED");
  assert.equal(result.inspectSha256, sha(f.raw));
  assert.equal(
    result.stoppedReceiptSha256,
    sha(
      JSON.stringify({
        imageId: image,
        planSha256: planSha,
        containerId: id,
        inspectSha256: sha(f.raw),
      }),
    ),
  );
  assert.equal(result.containersCreated, true);
  assert.equal(result.logReadabilityVerified, true);
  for (const value of [
    result.containersStarted,
    result.executionAuthorized,
    result.runtimeIsolationVerified,
    result.databaseAccessed,
    result.databaseAuthenticated,
    result.startupAdmitted,
    result.productionAdmitted,
  ])
    assert.equal(value, false);
});

void test("V3 计划或登记失败不触发创建，登记后原件漂移也不创建", () => {
  const wrong = fixture({ plan: () => ({ ...plan(), manifestSize: 669 }) });
  assert.throws(() => createCapabilityStoppedV3(wrong.ports), /完整计划漂移/u);
  assert.deepEqual(wrong.events, []);
  const reserved = fixture({
    reserve() {
      throw new Error("外部诊断");
    },
  });
  assert.throws(() => createCapabilityStoppedV3(reserved.ports), /独占 V3 创建意图留存/u);
  assert.equal(reserved.commands.length, 0);
  const drift = fixture({ recheck: () => ({ ...binding(), manifestSize: 669 }) });
  assert.throws(() => createCapabilityStoppedV3(drift.ports), /固定计划绑定漂移/u);
  assert.equal(drift.commands.length, 0);
});

void test("V3 创建失败或返回旧身份时不重试、不观察未知资源", () => {
  for (const result of [
    { ...ok(), status: 1 },
    ok(oldId),
    ok(oldV2Id),
    ok("a"),
    { ...ok(id), stderr: "外部诊断" },
  ]) {
    let calls = 0;
    const f = fixture({
      run(args) {
        calls++;
        assert.equal(args[1], "create");
        return result;
      },
    });
    assert.throws(() => createCapabilityStoppedV3(f.ports), /创建命令结果未知|完整新身份未知/u);
    assert.equal(calls, 1);
    assert.equal(f.reports.length, 0);
  }
});

void test("V3 日志拒绝不签发停止态回执或继续操作", () => {
  for (const result of [
    { ...ok(), status: 1 },
    { ...ok(), stderr: "外部诊断" },
    { ...ok(), error: new Error("外部诊断") },
    ok("\n"),
  ]) {
    const f = fixture();
    const run = f.ports.run.bind(f.ports);
    f.ports.run = (args, show, timeout) => (args[1] === "logs" ? result : run(args, show, timeout));
    assert.throws(() => createCapabilityStoppedV3(f.ports), /日志可读性|日志非空/u);
    assert.equal(f.reports.length, 0);
    assert.equal(f.events.includes("复验:" + id), false);
  }
});

void test("V3 创建后绑定变化或末次 inspect 原字节变化均拒绝", () => {
  const f = fixture({
    recheck: (value) => (value ? { ...binding(), manifestSize: 669 } : binding()),
  });
  assert.throws(() => createCapabilityStoppedV3(f.ports), /固定计划绑定漂移/u);
  assert.equal(f.reports.length, 0);
  const drift = fixture();
  let count = 0;
  const run = drift.ports.run.bind(drift.ports);
  drift.ports.run = (args, show, timeout) =>
    args[1] === "inspect" && ++count === 2 ? ok(drift.raw + "\n") : run(args, show, timeout);
  assert.throws(() => createCapabilityStoppedV3(drift.ports), /停止态观察期间漂移/u);
  assert.equal(drift.reports.length, 0);
});

/** @param {import("node:test").TestContext} t 独立临时证据目录。 */
function temporary(t) {
  const root = mkdtempSync(join(tmpdir(), "adui-capability-v3-stopped-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const parent = join(root, ".artifacts");
  mkdirSync(parent);
  const directory = join(parent, "gateway-trust-native-capability-stopped-review-v3");
  const ports = {
    fixedDirectory: (/** @type {string} 固定测试路径。 */ path) => path,
    readBounded: (/** @type {string} 固定测试路径。 */ path) => readFileSync(path),
  };
  return { root, parent, directory, ports };
}

void test("V3 实际临时目录独占登记、留存及禁止再次消费", (t) => {
  const { root, directory, ports } = temporary(t);
  const evidence = createV3StoppedEvidence(root, ports);
  evidence.reserve();
  evidence.verify();
  assert.deepEqual(readdirSync(directory), ["create-intent.json"]);
  assert.equal(
    readFileSync(join(directory, "create-intent.json"), "utf8"),
    JSON.stringify({ imageId: image, planSha256: planSha }) + "\n",
  );
  assert.throws(() => evidence.reserve(), /已消费/u);
  assert.throws(() => createV3StoppedEvidence(root, ports).reserve(), /目录已存在/u);
  evidence.retain({ syntheticOnly: true });
  assert.deepEqual(readdirSync(directory).sort(), ["create-intent.json", "stopped-receipt.json"]);
  assert.throws(() => evidence.retain({ syntheticOnly: false }), /名册漂移/u);
});

void test("V3 独占意图篡改、额外名册和运行目录拒绝", (t) => {
  const { root, parent, directory, ports } = temporary(t);
  const evidence = createV3StoppedEvidence(root, ports);
  evidence.reserve();
  const extra = join(directory, "extra.json");
  writeFileSync(extra, "合成额外文件");
  assert.throws(() => evidence.verify(), /名册漂移/u);
  rmSync(extra);
  mkdirSync(join(parent, "gateway-trust-native-capability-runtime-review-v3"));
  assert.throws(() => evidence.verify(), /目录已存在/u);
  rmSync(join(parent, "gateway-trust-native-capability-runtime-review-v3"), { recursive: true });
  writeFileSync(join(directory, "create-intent.json"), "合成篡改");
  assert.throws(() => evidence.verify(), /创建意图漂移/u);
});

void test("V3 创建后观察先复验独占意图及新完整名册，不接受运行目录", (t) => {
  const { root, parent, ports } = temporary(t);
  const evidence = createV3StoppedEvidence(root, ports);
  evidence.reserve();
  let count = 0;
  /** @type {Parameters<typeof recheckCapabilityV3>[1]} 固定只读替身。 */
  const observer = {
    ...ports,
    run(args) {
      count++;
      return ok(args[0] === "container" ? id + "\n" : "");
    },
    reviewMaterials() {
      throw new Error("不应审核");
    },
    reviewArchive() {
      throw new Error("不应审核");
    },
    verifyHistory() {
      throw new Error("不应复验");
    },
    contract() {
      throw new Error("不应签发");
    },
  };
  assert.throws(
    () => recheckCapabilityV3(root, observer, id, () => evidence.verify()),
    /V3 原件读取/u,
  );
  assert.equal(count, 4);
  mkdirSync(join(parent, "gateway-trust-native-capability-runtime-review-v3"));
  assert.throws(
    () => recheckCapabilityV3(root, observer, id, () => evidence.verify()),
    /后续证据目录已存在/u,
  );
  assert.equal(count, 4);
});
