import { createHash } from "node:crypto";
import { lstatSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { isDeepStrictEqual } from "node:util";
import {
  acceptedV3Binding,
  verifyV3RuntimeEvidence,
} from "./gateway-trust-db-native-capability-runtime-evidence-v3.mjs";

const confirmation = "--confirm-plan-gateway-trust-native-capability-v3";
const evidenceName = "gateway-trust-native-capability-v3";
const name = "adui-scada-gateway-trust-native-capability-selftest-v3";
const scope = "org.adui.scada.lab=gateway-trust-native-capability-selftest-v3";
const limit = 1024 * 1024;
const imageId = "sha256:f12ceb8bc1226fce0d352c5ab08e2214bfb8f77e525923649be2d0ed432bc331";
const buildSha = "sha256:b82f976a96c4c44bd5b64143f850d666d9bc8d36f83f8c3ddc1919ef4c07c6d7";
const receiptSha = "sha256:dc1af69a287702d17c25e96fd8e39b0757a232724f006dbcc7d255971ee2b35a";
const historySha = "sha256:1579afab6bc025ebf8b378f123b528cd8f906055f66d3c67b9577b513dc0653d";
const engineSha = "sha256:ad2dbc4ed8903183d86703dcc6a911d5c423e8e35102a0157b7f68cd09f21480";
const securitySha = "sha256:4ee116007ae00bf2c86ad040e719a37b68c0dd08160d5667bf9458b7a5678566";
const priorIds = new Set([
  "b00efba55aad60ac8c16d49c52683696ac3c77d88e6656676748914fac48a5ef",
  "f161c21c4e2bf23da5fea61a0f63bb64f45b0be6d45baf2ff3a8c20e8ae3e8c7",
]);
const files = [
  "metadata.json",
  "iid.txt",
  "inspect.json",
  "build-receipt.json",
  "image.tar",
  "archive-receipt.json",
];
const denied = Object.freeze({
  executionAuthorized: false,
  containersCreated: false,
  containersStarted: false,
  fixedImageVerified: false,
  sourceAuthenticated: false,
  imageSecurityVerified: false,
  runtimeIsolationVerified: false,
  actualCredentialAccessed: false,
  databaseAccessed: false,
  databaseAuthenticated: false,
  startupAdmitted: false,
  productionAdmitted: false,
});

class V3PlanError extends Error {}

/** @param {string} stage 固定拒绝阶段 @returns {never} 不继续。 */
function fail(stage) {
  throw new V3PlanError("可信采集原生能力 V3 隔离计划失败：" + stage);
}

/** @template T @param {string} stage 固定阶段 @param {() => T} action 当前操作 @returns {T} 结果 */
function step(stage, action) {
  try {
    return action();
  } catch (error) {
    if (error instanceof V3PlanError) throw error;
    fail(stage);
  }
}

/** @param {Buffer | string} bytes 原始字节或文本 */
function sha(bytes) {
  return "sha256:" + createHash("sha256").update(bytes).digest("hex");
}

/** @param {string[]} args 仅允许只读计划，不提供创建或启动入口。 */
export function requireV3PlanConfirmation(args) {
  if (args.length !== 1 || args[0] !== confirmation) fail("需要唯一固定 V3 只读计划确认参数");
}

/** @param {Buffer} build 原构建回执 @param {Buffer} archive 原归档回执 */
export function reviewV3ReceiptBytes(build, archive) {
  if (sha(build) !== buildSha || sha(archive) !== receiptSha) fail("已验收回执原始字节漂移");
  const b = JSON.parse(build.toString("utf8"));
  const a = JSON.parse(archive.toString("utf8"));
  if (
    !build.equals(Buffer.from(JSON.stringify(b) + "\n")) ||
    !archive.equals(Buffer.from(JSON.stringify(a) + "\n")) ||
    b.status !== "GATEWAY_TRUST_NATIVE_CAPABILITY_V3_BUILD_RECORDED" ||
    a.status !== "GATEWAY_TRUST_NATIVE_CAPABILITY_V3_ARCHIVE_REVIEWED" ||
    b.imageId !== imageId ||
    a.imageId !== imageId
  )
    fail("固定回执格式或身份");
  return { build: b, archive: a };
}

/** @typedef {(args: string[], show: boolean, timeout: number) => {status: number | null, stdout: string, stderr: string, error?: unknown}} DockerRun 固定本机端口。 */
/**
 * @typedef {object} PlanPorts 只读计划固定装配。
 * @property {DockerRun} run 本机命令。
 * @property {(path: string) => string} fixedDirectory 固定目录审核。
 * @property {(path: string, limit: number) => Buffer} readBounded 固定文件读取。
 * @property {(source: Buffer, recipe: Buffer) => Record<string, unknown>} reviewMaterials 固定源码配方审核。
 * @property {(archive: Buffer, metadata: Buffer, inspect: Buffer, iid: string) => Record<string, unknown>} reviewArchive 固定原始归档审核。
 * @property {() => void} verifyHistory 原 V1/V2 冻结历史复验。
 * @property {() => Record<string, unknown>} contract 原固定隔离契约副本。
 */

/** @param {DockerRun} run 固定端口 @param {string[]} args 固定参数 @param {string} stage 固定阶段 */
function query(run, args, stage) {
  const r = step(stage, () => run(args, false, 30000));
  if (
    r.error ||
    r.status !== 0 ||
    typeof r.stdout !== "string" ||
    r.stderr !== "" ||
    Buffer.byteLength(r.stdout) > limit
  )
    fail(stage);
  return r.stdout;
}

/** @param {DockerRun} run 固定名册观察 @param {string} [id] 创建前为空，创建后只允许完整新身份 */
export function reviewV3PlanRoster(run, id = "") {
  if (id !== "" && (!/^[0-9a-f]{64}$/u.test(id) || priorIds.has(id))) fail("V3 完整新容器身份");
  const commands = [
    ["container", "ls", "--all", "--quiet", "--no-trunc", "--filter", "name=^/" + name + "$"],
    ["container", "ls", "--all", "--quiet", "--no-trunc", "--filter", "label=" + scope],
    ["network", "ls", "--quiet", "--filter", "label=" + scope],
    ["volume", "ls", "--quiet", "--filter", "label=" + scope],
  ];
  for (const [index, args] of commands.entries())
    if (query(run, args, "V3 专用名册观察").trim() !== (index < 2 ? id : ""))
      fail("V3 专用名册漂移");
}

/** @param {string} path 固定后续目录必须不存在。 */
function absent(path) {
  try {
    lstatSync(path);
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") return;
    fail("后续证据目录观察");
  }
  fail("V3 后续证据目录已存在");
}

/** @param {string} path 固定目录 @param {string[]} expected 精确文件名册 */
function roster(path, expected) {
  const names = readdirSync(path);
  if (names.length !== expected.length || !expected.every((file) => names.includes(file)))
    fail("V3 六文件证据名册");
}

/** @param {string} path 固定路径 @param {boolean} directory 是否为目录 */
function identity(path, directory) {
  const s = lstatSync(path);
  if (directory ? !s.isDirectory() : !s.isFile() || s.nlink !== 1) fail("固定原件身份");
  return JSON.stringify([s.dev, s.ino, s.size, s.mtimeMs, s.ctimeMs]);
}

/** @param {string} root 仓库固定根目录 @param {PlanPorts} ports 只读端口 */
function evidence(root, ports) {
  const parent = ports.fixedDirectory(join(root, ".artifacts"));
  const dir = ports.fixedDirectory(join(parent, evidenceName));
  const parentIdentity = identity(parent, true);
  const directoryIdentity = identity(dir, true);
  roster(dir, files);
  /** @param {string} path 固定文件 @param {number} max 字节预算 */
  function read(path, max) {
    const before = identity(path, false);
    const bytes = ports.readBounded(path, max);
    if (identity(path, false) !== before) fail("V3 原件身份漂移");
    return { bytes, identity: before };
  }
  const saved = {
    source: read(join(root, "scripts/gateway-trust-db-native-capabilities-v3.c"), 65536),
    recipe: read(join(root, "deploy/docker/Dockerfile.gateway-trust-native-capability-v3"), 16384),
    metadata: read(join(dir, "metadata.json"), limit),
    iid: read(join(dir, "iid.txt"), 128),
    inspect: read(join(dir, "inspect.json"), limit),
    build: read(join(dir, "build-receipt.json"), limit),
    archive: read(join(dir, "image.tar"), 24 * limit),
    receipt: read(join(dir, "archive-receipt.json"), limit),
    parentIdentity,
    directoryIdentity,
  };
  roster(ports.fixedDirectory(dir), files);
  if (
    identity(ports.fixedDirectory(parent), true) !== parentIdentity ||
    identity(dir, true) !== directoryIdentity
  )
    fail("V3 原件目录漂移");
  return saved;
}

/** @param {ReturnType<typeof evidence>} saved 原始字节 @param {PlanPorts} ports 固定审核端口 */
function verifyEvidence(saved, ports) {
  const receipts = reviewV3ReceiptBytes(saved.build.bytes, saved.receipt.bytes);
  const accepted = receipts.archive;
  const iid = saved.iid.bytes.toString("utf8").trim();
  if (
    iid !== imageId ||
    sha(saved.source.bytes) !== accepted.sourceSha256 ||
    sha(saved.recipe.bytes) !== accepted.recipeSha256 ||
    sha(saved.metadata.bytes) !== accepted.metadataSha256 ||
    sha(saved.inspect.bytes) !== accepted.inspectSha256 ||
    sha(saved.archive.bytes) !== accepted.archiveSha256
  )
    fail("V3 固定原件摘要漂移");
  const material = step("固定 V3 材料复验", () =>
    ports.reviewMaterials(saved.source.bytes, saved.recipe.bytes),
  );
  for (const [key, value] of Object.entries(material))
    if (receipts.build[key] !== value) fail("固定 V3 材料回执漂移");
  const audited = step("固定 V3 OCI 归档及 ELF 复验", () =>
    ports.reviewArchive(saved.archive.bytes, saved.metadata.bytes, saved.inspect.bytes, iid),
  );
  const reconstructed = {
    ...receipts.build,
    ...audited,
    localImageIdentityBound: true,
    retainedEvidenceRechecked: true,
    archiveRetained: true,
  };
  if (!saved.receipt.bytes.equals(Buffer.from(JSON.stringify(reconstructed) + "\n")))
    fail("V3 归档回执重建漂移");
  // 实际目标就是平台 Manifest；长度与媒体类型来自重新审核的原始描述符。
  const descriptor = JSON.parse(saved.metadata.bytes.toString("utf8"))["containerimage.descriptor"];
  if (
    descriptor?.digest !== imageId ||
    accepted.manifestDigest !== imageId ||
    accepted.imageIdKind !== "TARGET_DESCRIPTOR" ||
    ![
      "application/vnd.oci.image.manifest.v1+json",
      "application/vnd.docker.distribution.manifest.v2+json",
    ].includes(descriptor.mediaType) ||
    !Number.isSafeInteger(descriptor.size) ||
    descriptor.size <= 0
  )
    fail("V3 实际平台描述符");
  return {
    imageId,
    imageIdKind: "TARGET_DESCRIPTOR",
    manifestDigest: accepted.manifestDigest,
    manifestSize: descriptor.size,
    manifestMediaType: descriptor.mediaType,
    configDigest: accepted.configDigest,
    diffIds: accepted.diffIds,
    layerDigests: accepted.layerDigests,
    elfSha256: accepted.elfSha256,
    sourceSha256: accepted.sourceSha256,
    recipeSha256: accepted.recipeSha256,
    sourceBlob: accepted.sourceBlob,
    recipeBlob: accepted.recipeBlob,
    metadataSha256: accepted.metadataSha256,
    inspectSha256: accepted.inspectSha256,
    iidSha256: sha(saved.iid.bytes),
    buildReceiptSha256: buildSha,
    archiveSha256: accepted.archiveSha256,
    archiveReceiptSha256: receiptSha,
    previousV2FailureProjectionSha256: historySha,
  };
}

/** @param {DockerRun} run 固定宿主端口 @param {Buffer} inspect 已审核镜像原始观察 */
export function reviewV3PlanHost(run, inspect) {
  const engine = query(run, ["info", "--format", "{{.ID}}"], "固定引擎观察").trim();
  const options = query(run, ["info", "--format", "{{json .SecurityOptions}}"], "固定安全选项观察");
  if (sha(engine) !== engineSha || sha(options) !== securitySha) fail("原引擎或安全选项漂移");
  const parsed = JSON.parse(options);
  if (
    !Array.isArray(parsed) ||
    !parsed.every((value) => typeof value === "string") ||
    !isDeepStrictEqual(
      parsed.filter((value) => value.startsWith("name=seccomp")),
      ["name=seccomp,profile=builtin"],
    )
  )
    fail("内置 seccomp 未确认");
  const current = query(
    run,
    ["image", "inspect", "--format", "{{json .}}", imageId],
    "V3 实时镜像身份",
  );
  if (!inspect.equals(Buffer.from(current))) fail("V3 实时镜像观察漂移");
  return { engineIdSha256: engineSha, securityOptionsSha256: securitySha };
}

/**
 * @param {string} root 固定仓库根目录
 * @param {PlanPorts} ports 固定只读观察端口
 * @param {string} id 创建前空名册或创建后完整身份
 * @param {(() => void) | null} verifyIntent 独占意图复验，计划阶段不得存在意图
 */
function creationBoundary(root, ports, id, verifyIntent) {
  ports.fixedDirectory(join(root, ".artifacts"));
  absent(join(root, ".artifacts", "gateway-trust-native-capability-runtime-review-v3"));
  if (verifyIntent) verifyIntent();
  else absent(join(root, ".artifacts", "gateway-trust-native-capability-stopped-review-v3"));
  reviewV3PlanRoster(ports.run, id);
}

/** @param {string} root 固定仓库根目录 @param {PlanPorts} ports 固定只读观察端口 @param {() => void} boundary 本模块固定阶段边界 */
function observeCapabilityV3(root, ports, boundary) {
  step("V3 计划前专用边界", boundary);
  const saved = step("V3 原件读取", () => evidence(root, ports));
  const proof = verifyEvidence(saved, ports);
  step("冻结 V1/V2 历史复验", () => ports.verifyHistory());
  const host = reviewV3PlanHost(ports.run, saved.inspect.bytes);
  step("冻结 V1/V2 历史末次复验", () => ports.verifyHistory());
  const after = reviewV3PlanHost(ports.run, saved.inspect.bytes);
  step("V3 计划后专用边界", boundary);
  if (
    !isDeepStrictEqual(host, after) ||
    !isDeepStrictEqual(
      saved,
      step("V3 原件复读", () => evidence(root, ports)),
    )
  )
    fail("V3 计划观察期间漂移");
  return {
    ...proof,
    ...host,
    contract: {
      ...ports.contract(),
      containerName: name,
      scope,
      logCompress: false,
      runtime: "runc",
      init: false,
      healthcheckDisabled: true,
    },
  };
}

/** @param {string} root 固定仓库根目录 @param {PlanPorts} ports 只读计划端口 */
export function planCapabilityV3(root, ports) {
  const binding = observeCapabilityV3(root, ports, () => creationBoundary(root, ports, "", null));
  return Object.freeze({
    status: "GATEWAY_TRUST_NATIVE_CAPABILITY_ISOLATION_V3_PLAN",
    ...binding,
    planSha256: sha(JSON.stringify(binding)),
    planOnly: true,
    archiveReverified: true,
    retainedReceiptReverified: true,
    originalHistoryReverified: true,
    localImageIdentityBound: true,
    dedicatedResourcesAbsent: true,
    ...denied,
  });
}

/**
 * @param {string} root 固定仓库根目录
 * @param {PlanPorts} ports 固定只读端口
 * @param {string} id 创建前空名册或创建后新完整身份
 * @param {() => void} verifyIntent 独占创建意图复验
 */
export function recheckCapabilityV3(root, ports, id, verifyIntent) {
  if (typeof verifyIntent !== "function") fail("缺少 V3 独占意图复验");
  return observeCapabilityV3(root, ports, () => creationBoundary(root, ports, id, verifyIntent));
}

/** @param {string} root 固定仓库根目录 @param {PlanPorts} ports 固定只读端口 @param {unknown} evidence 当前模块登记的 V3 运行证据 */
export function recheckCapabilityRuntimeV3(root, ports, evidence) {
  const binding = observeCapabilityV3(root, ports, () => {
    verifyV3RuntimeEvidence(root, evidence);
    reviewV3PlanRoster(ports.run, acceptedV3Binding.containerId);
  });
  if (sha(JSON.stringify(binding)) !== acceptedV3Binding.planSha256)
    fail("V3 固定运行计划绑定漂移");
  return binding;
}

/** @param {string} root 固定仓库根目录，复用原实际端口装配。 */
export async function loadV3PlanPorts(root) {
  const { createLocalDockerRunner } = await import("./docker-opcua-lab.mjs");
  const { fixedDirectory, readBounded } = await import("./gateway-trust-db-native-build-run.mjs");
  const { reviewGatewayTrustCapabilityV3Materials, reviewGatewayTrustCapabilityV3Archive } =
    await import("./gateway-trust-db-native-capability-image.mjs");
  const { createAcceptedV2FailureObserver } =
    await import("./gateway-trust-db-native-capability-failure-v2.mjs");
  const { verifyFrozenV2Failure } =
    await import("./gateway-trust-db-native-capability-build-v3.mjs");
  const { capabilityIsolationContract } =
    await import("./gateway-trust-db-native-capability-isolation.mjs");
  const { run } = createLocalDockerRunner();
  const observe = await createAcceptedV2FailureObserver(root, run);
  return {
    run,
    fixedDirectory,
    readBounded,
    reviewMaterials: reviewGatewayTrustCapabilityV3Materials,
    reviewArchive: reviewGatewayTrustCapabilityV3Archive,
    verifyHistory: () => verifyFrozenV2Failure(observe()),
    contract: capabilityIsolationContract,
  };
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  let stage = "固定确认";
  try {
    requireV3PlanConfirmation(process.argv.slice(2));
    stage = "加载固定本机只读端口";
    const root = resolve(import.meta.dirname, "..");
    const ports = await loadV3PlanPorts(root);
    stage = "V3 固定只读计划";
    const report = planCapabilityV3(root, ports);
    process.stdout.write(JSON.stringify(report) + "\n");
  } catch (error) {
    process.stderr.write(
      (error instanceof V3PlanError
        ? error.message
        : "可信采集原生能力 V3 隔离计划失败：" + stage) +
        "；外部诊断已脱敏；不授权创建或启动，保留现场\n",
    );
    process.exitCode = 1;
  }
}
