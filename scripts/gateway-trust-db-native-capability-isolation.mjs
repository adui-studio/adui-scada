import { createHash } from "node:crypto";
import { readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { isDeepStrictEqual } from "node:util";

const confirmation = "--confirm-plan-gateway-trust-native-capability-isolation";
const originalName = "gateway-trust-native-capability";
const retainedName = originalName + "-retained-review";
const containerName = "adui-scada-gateway-trust-native-capability-selftest";
const scope = "org.adui.scada.lab=gateway-trust-native-capability-selftest";
const archiveLimit = 24 * 1024 * 1024;
const metadataLimit = 1024 * 1024;

/** @typedef {{imageId: string, metadataSha256: string, iidSha256: string, inspectSha256: string, archiveSha256: string, configDigest: string, elfSha256: string, sourceSha256: string, recipeSha256: string}} AcceptedObservation 已验收归档及固定材料摘要。 */
/** @type {AcceptedObservation} 固定维护者实际通过的保留归档身份。 */
const accepted = Object.freeze({
  imageId: "sha256:aa590d3524bd337ad3bb527ea14df6c34ed565cf320c6929507ccf9d67b39a57",
  metadataSha256: "sha256:50fa916c6e0489acd23e8ea4c87b3ed568dfde08c2bf65a5e771a974244c856f",
  iidSha256: "sha256:e38fa0b2412ea0660d15c2db3a5eb3845dfc81dc0b9caa37a1eb766ecff968fa",
  inspectSha256: "sha256:4146bbb051563f63f0c7ed2262bf8dc3c0cd2e7136bb9ee8cc32c3f27e97dba5",
  archiveSha256: "sha256:8c15db9682b8bafe613099d2d6b8af3eba1e77eb5df9e22c74ad6d3415ff817d",
  configDigest: "sha256:d1792bbbb60329d8e6744985b9e53bdba22e8e724612588180b6b4de390bf12f",
  elfSha256: "sha256:2daaf5fb7e8b2013af733f557e56ab363d72bccb1251bb7dd0688d36a74d01bb",
  sourceSha256: "sha256:03891c38578423412323a0dbdda9ba07eb60fef696f17c332471509557fd1eda",
  recipeSha256: "sha256:8fa92c04f79642187a8b507bcd20a94bffda38eb120901c4b9d5e47fde40d499",
});

/**
 * @typedef {object} IsolationPorts 独立隔离计划只读端口。
 * @property {(path: string) => string} fixedDirectory 核验固定目录。
 * @property {(path: string, limit: number) => Buffer} readBounded 有界读取原始字节。
 * @property {(args: string[], showOutput: boolean, timeout: number) => {status: number | null, stdout: string, error?: unknown}} run 执行固定只读查询。
 * @property {(source: Buffer, recipe: Buffer) => Record<string, unknown>} reviewMaterials 复验固定源码与构建配方。
 * @property {(archive: Buffer, metadata: Buffer, inspect: Buffer, iid: string) => Record<string, unknown>} reviewArchive 复验固定镜像归档及原始身份。
 */

class IsolationPlanError extends Error {}

/** @param {string} stage 固定内部拒绝阶段 @returns {never} 不返回。 */
function fail(stage) {
  throw new IsolationPlanError("可信采集原生能力隔离计划失败：" + stage);
}

/**
 * @template T
 * @param {string} stage 固定内部阶段
 * @param {() => T} action 同步只读操作
 * @returns {T} 阶段结果
 */
function step(stage, action) {
  try {
    return action();
  } catch (error) {
    if (error instanceof IsolationPlanError) throw error;
    fail(stage);
  }
}

/** @param {Buffer} bytes 原始字节 */
function sha(bytes) {
  return "sha256:" + createHash("sha256").update(bytes).digest("hex");
}

/** @param {string[]} args 仅接受固定计划确认，不提供资源操作入口。 */
export function requireGatewayTrustCapabilityIsolationConfirmation(args) {
  if (args.length !== 1 || args[0] !== confirmation) fail("需要唯一固定只读计划确认参数");
}

/** @param {string} directory 固定目录 @param {string[]} files 固定名册 */
function roster(directory, files) {
  const names = readdirSync(directory);
  if (names.length !== files.length || !files.every((name) => names.includes(name)))
    fail("保留证据名册");
}

/** @param {string} root 仓库固定根目录 @param {IsolationPorts} ports 只读端口 */
function evidence(root, ports) {
  const parent = ports.fixedDirectory(join(root, ".artifacts"));
  const original = ports.fixedDirectory(join(parent, originalName));
  const retained = ports.fixedDirectory(join(parent, retainedName));
  roster(original, ["metadata.json", "iid.txt"]);
  roster(retained, ["observed-inspect.json", "image.tar", "retained-archive-receipt.json"]);
  return {
    source: ports.readBounded(join(root, "scripts/gateway-trust-db-native-capabilities.c"), 65536),
    recipe: ports.readBounded(
      join(root, "deploy/docker/Dockerfile.gateway-trust-native-capability"),
      16384,
    ),
    metadata: ports.readBounded(join(original, "metadata.json"), metadataLimit),
    iid: ports.readBounded(join(original, "iid.txt"), 128),
    inspect: ports.readBounded(join(retained, "observed-inspect.json"), metadataLimit),
    archive: ports.readBounded(join(retained, "image.tar"), archiveLimit),
    receipt: ports.readBounded(join(retained, "retained-archive-receipt.json"), metadataLimit),
  };
}

/**
 * @param {ReturnType<typeof evidence>} saved 原始证据
 * @param {IsolationPorts} ports 只读端口
 * @param {AcceptedObservation} expected 固定已验收身份
 */
function verifyEvidence(saved, ports, expected) {
  const iid = saved.iid.toString("utf8").trim();
  if (
    iid !== expected.imageId ||
    sha(saved.iid) !== expected.iidSha256 ||
    sha(saved.metadata) !== expected.metadataSha256 ||
    sha(saved.inspect) !== expected.inspectSha256 ||
    sha(saved.archive) !== expected.archiveSha256 ||
    sha(saved.source) !== expected.sourceSha256 ||
    sha(saved.recipe) !== expected.recipeSha256
  )
    fail("已验收原件摘要漂移");
  const material = step("固定构建材料复验", () =>
    ports.reviewMaterials(saved.source, saved.recipe),
  );
  const audited = step("已验收归档复验", () =>
    ports.reviewArchive(saved.archive, saved.metadata, saved.inspect, iid),
  );
  const denied = [
    "fixedImageVerified",
    "sourceAuthenticated",
    "productionAdmitted",
    "containersCreated",
    "actualCredentialAccessed",
    "databaseAccessed",
    "databaseAuthenticated",
    "runtimeIsolationVerified",
    "imageSecurityVerified",
    "startupAdmitted",
  ];
  if (
    material.sourceSha256 !== expected.sourceSha256 ||
    material.recipeSha256 !== expected.recipeSha256 ||
    audited.status !== "GATEWAY_TRUST_NATIVE_CAPABILITY_ARCHIVE_REVIEWED" ||
    audited.imageId !== iid ||
    audited.imageIdKind !== "TARGET_DESCRIPTOR" ||
    audited.targetDigest !== iid ||
    audited.reportedConfigDigest !== null ||
    audited.manifestDigest !== iid ||
    audited.configDigest !== expected.configDigest ||
    audited.archiveSha256 !== expected.archiveSha256 ||
    audited.elfSha256 !== expected.elfSha256 ||
    audited.metadataSha256 !== expected.metadataSha256 ||
    audited.inspectSha256 !== expected.inspectSha256 ||
    audited.archivePayloadVerified !== true ||
    audited.staticElfStructureVerified !== true ||
    !denied.every((key) => audited[key] === false)
  )
    fail("已验收归档身份或准入边界");
  const reconstructed = {
    ...material,
    ...audited,
    status: "GATEWAY_TRUST_NATIVE_CAPABILITY_RETAINED_ARCHIVE_REVIEWED",
    evidenceDirectory: ".artifacts/" + retainedName,
    originalMetadataSha256: expected.metadataSha256,
    originalIidFileSha256: expected.iidSha256,
    originalObservationInspectSha256: expected.inspectSha256,
    originalBuildReceiptPresent: false,
    originalBuildInspectPresent: false,
    historicalBuildReceiptRestored: false,
    originalContextReclaimVerified: false,
    localImageIdentityBound: true,
    retainedEvidenceRechecked: true,
    archiveRetained: true,
  };
  // 原入口使用 JSON.stringify(report) 加 LF 独占写入；逐字节复验而非仅比较解析值。
  if (!saved.receipt.equals(Buffer.from(JSON.stringify(reconstructed) + "\n")))
    fail("保留归档回执复验");
}

/** @param {IsolationPorts} ports 固定只读端口 @param {string[]} args 固定命令 */
function query(ports, args) {
  const result = step("本机 Docker 只读查询", () => ports.run(args, false, 30000));
  if (
    result.error ||
    result.status !== 0 ||
    typeof result.stdout !== "string" ||
    Buffer.byteLength(result.stdout, "utf8") > metadataLimit
  )
    fail("本机 Docker 只读查询");
  return result.stdout;
}

/** @param {IsolationPorts} ports 固定只读端口 @param {Buffer} inspect 已验收镜像检查字节 @param {string} iid 固定镜像 @param {string} [containerId] 创建后唯一容器身份 */
function host(ports, inspect, iid, containerId = "") {
  const engineId = query(ports, ["info", "--format", "{{.ID}}"]).trim();
  if (!/^[A-Za-z0-9:_-]{1,256}$/u.test(engineId)) fail("本机引擎身份");
  const options = query(ports, ["info", "--format", "{{json .SecurityOptions}}"]);
  const parsed = step("本机安全选项解析", () => JSON.parse(options));
  if (
    !Array.isArray(parsed) ||
    !parsed.every((value) => typeof value === "string") ||
    !isDeepStrictEqual(
      parsed.filter((value) => value.startsWith("name=seccomp")),
      ["name=seccomp,profile=builtin"],
    )
  )
    fail("本机内置 seccomp 未确认");
  const current = Buffer.from(query(ports, ["image", "inspect", "--format", "{{json .}}", iid]));
  if (!inspect.equals(current)) fail("当前候选镜像身份漂移");
  const filters = [
    [
      "container",
      "ls",
      "--all",
      "--quiet",
      "--no-trunc",
      "--filter",
      "name=^/" + containerName + "$",
    ],
    ["container", "ls", "--all", "--quiet", "--no-trunc", "--filter", "label=" + scope],
    ["network", "ls", "--quiet", "--filter", "label=" + scope],
    ["volume", "ls", "--quiet", "--filter", "label=" + scope],
  ];
  if (filters.some((args, index) => query(ports, args).trim() !== (index < 2 ? containerId : "")))
    fail(containerId ? "独立合成实验资源名册漂移" : "独立合成实验资源残留");
  return {
    engineIdSha256: sha(Buffer.from(engineId)),
    securityOptionsSha256: sha(Buffer.from(options)),
  };
}

/** 返回原已验收隔离契约的新副本，不进行宿主操作。 */
export function capabilityIsolationContract() {
  return {
    containerName,
    scope,
    platform: "linux/amd64",
    user: "999:999",
    entrypoint: ["/capability-selftest"],
    command: ["--self-test"],
    network: "none",
    pidNamespace: "private",
    ipc: "none",
    cgroupNamespace: "private",
    readOnlyRoot: true,
    capDrop: ["ALL"],
    noNewPrivileges: true,
    seccomp: "builtin",
    privileged: false,
    additionalGroups: [],
    environmentOverrides: [],
    binds: [],
    volumes: [],
    devices: [],
    publishedPorts: [],
    tmpfs: { path: "/tmp", options: "rw,nosuid,nodev,noexec,size=1m,mode=1777" },
    pidsLimit: 16,
    memoryBytes: 64 * 1024 * 1024,
    memorySwapBytes: 64 * 1024 * 1024,
    cpuQuota: 0.5,
    restartPolicy: "no",
    pullPolicy: "never",
    logDriver: "local",
    logMaxSize: "1m",
    logMaxFiles: 1,
    runtimeDeadlineMs: 10000,
    autoRemove: false,
    automaticRetry: false,
  };
}

/**
 * 只构造候选隔离计划，不创建或启动任何容器，不恢复历史授权。
 * @param {string} root 仓库固定根目录
 * @param {IsolationPorts} ports 只读端口
 * @param {AcceptedObservation} [expected] 合成回归可注入身份，真实入口固定维护者证据
 */
export function planGatewayTrustCapabilityIsolation(root, ports, expected = accepted) {
  const saved = step("保留原件读取", () => evidence(root, ports));
  verifyEvidence(saved, ports, expected);
  const before = host(ports, saved.inspect, expected.imageId);
  const after = host(ports, saved.inspect, expected.imageId);
  if (!isDeepStrictEqual(before, after)) fail("本机引擎或安全选项漂移");
  const again = step("保留原件复读", () => evidence(root, ports));
  const buffers = Object.values(again);
  if (!Object.values(saved).every((bytes, index) => buffers[index]?.equals(bytes)))
    fail("保留原件观察期间变化");

  // 仅供下一阶段独立审批；不是 Docker 命令，也不作为实际启动授权。
  const contract = capabilityIsolationContract();
  const binding = {
    imageId: expected.imageId,
    archiveSha256: expected.archiveSha256,
    elfSha256: expected.elfSha256,
    observedInspectSha256: expected.inspectSha256,
    retainedReceiptSha256: sha(saved.receipt),
    ...before,
    contract,
  };
  return Object.freeze({
    status: "GATEWAY_TRUST_NATIVE_CAPABILITY_ISOLATION_PLAN",
    ...binding,
    planSha256: sha(Buffer.from(JSON.stringify(binding))),
    archiveReverified: true,
    retainedReceiptReverified: true,
    localImageIdentityBound: true,
    dedicatedResourcesAbsent: true,
    planOnly: true,
    executionAuthorized: false,
    historicalBuildReceiptRestored: false,
    fixedImageVerified: false,
    sourceAuthenticated: false,
    runtimeIsolationVerified: false,
    imageSecurityVerified: false,
    containersCreated: false,
    containersStarted: false,
    actualCredentialAccessed: false,
    databaseAccessed: false,
    databaseAuthenticated: false,
    startupAdmitted: false,
    productionAdmitted: false,
  });
}

/**
 * 创建后仍使用原固定原件、同一镜像及本机宿主双次复验。
 * 不接受旧容器作为创建来源，不签发启动授权。
 * @param {string} root 仓库固定根目录
 * @param {IsolationPorts} ports 固定只读端口
 * @param {string} containerId 本次创建返回完整身份
 * @param {AcceptedObservation} [expected] 合成回归身份，真实入口使用固定值
 */
export function recheckGatewayTrustCapabilityStoppedHost(
  root,
  ports,
  containerId,
  expected = accepted,
) {
  if (!/^[0-9a-f]{64}$/u.test(containerId)) fail("创建后完整容器身份");
  const saved = step("创建后保留原件读取", () => evidence(root, ports));
  verifyEvidence(saved, ports, expected);
  const before = host(ports, saved.inspect, expected.imageId, containerId);
  const after = host(ports, saved.inspect, expected.imageId, containerId);
  if (!isDeepStrictEqual(before, after)) fail("本机引擎或安全选项漂移");
  const again = step("创建后保留原件复读", () => evidence(root, ports));
  const buffers = Object.values(again);
  if (!Object.values(saved).every((bytes, index) => buffers[index]?.equals(bytes)))
    fail("保留原件观察期间变化");
  return Object.freeze({
    imageId: expected.imageId,
    archiveSha256: expected.archiveSha256,
    elfSha256: expected.elfSha256,
    observedInspectSha256: expected.inspectSha256,
    retainedReceiptSha256: sha(saved.receipt),
    ...before,
  });
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  let stage = "固定确认";
  try {
    requireGatewayTrustCapabilityIsolationConfirmation(process.argv.slice(2));
    stage = "加载原固定审核模块";
    const { reviewGatewayTrustCapabilityArchive, reviewGatewayTrustCapabilityMaterials } =
      await import("./gateway-trust-db-native-capability-image.mjs");
    const { fixedDirectory, readBounded } = await import("./gateway-trust-db-native-build-run.mjs");
    const { createLocalDockerRunner } = await import("./docker-opcua-lab.mjs");
    stage = "本机 Docker 连接预检";
    const { run } = createLocalDockerRunner();
    stage = "固定隔离计划";
    const report = planGatewayTrustCapabilityIsolation(resolve(import.meta.dirname, ".."), {
      run,
      fixedDirectory,
      readBounded,
      reviewArchive: reviewGatewayTrustCapabilityArchive,
      reviewMaterials: reviewGatewayTrustCapabilityMaterials,
    });
    process.stdout.write(JSON.stringify(report) + "\n");
  } catch (error) {
    process.stderr.write(
      (error instanceof IsolationPlanError
        ? error.message
        : "可信采集原生能力隔离计划失败：" + stage) + "；外部诊断已脱敏；未授权资源操作\n",
    );
    process.exitCode = 1;
  }
}
