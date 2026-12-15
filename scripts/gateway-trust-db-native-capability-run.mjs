import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmdirSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { isDeepStrictEqual } from "node:util";
import {
  capabilityArchiveLimit,
  gatewayTrustCapabilityImageFailure,
  reviewGatewayTrustCapabilityArchive,
  reviewGatewayTrustCapabilityMaterials,
  reviewGatewayTrustCapabilityReceipt,
  reviewGatewayTrustCapabilityV3Archive,
  reviewGatewayTrustCapabilityV3Materials,
  reviewGatewayTrustCapabilityV3Receipt,
} from "./gateway-trust-db-native-capability-image.mjs";

const buildConfirmation = "--confirm-build-gateway-trust-native-capability";
const reviewConfirmation = "--confirm-review-gateway-trust-native-capability";
const retainedConfirmation = "--confirm-review-retained-gateway-trust-native-capability";
const evidenceName = "gateway-trust-native-capability";
const retainedEvidenceName = evidenceName + "-retained-review";
// 仅绑定维护者已完成的本次只读观察；不接受 CLI 自选镜像或替换摘要。
const retainedObservation = Object.freeze({
  imageId: "sha256:aa590d3524bd337ad3bb527ea14df6c34ed565cf320c6929507ccf9d67b39a57",
  metadataSha256: "sha256:50fa916c6e0489acd23e8ea4c87b3ed568dfde08c2bf65a5e771a974244c856f",
  iidSha256: "sha256:e38fa0b2412ea0660d15c2db3a5eb3845dfc81dc0b9caa37a1eb766ecff968fa",
  inspectSha256: "sha256:4146bbb051563f63f0c7ed2262bf8dc3c0cd2e7136bb9ee8cc32c3f27e97dba5",
});
const metadataLimit = 1024 * 1024;
const sourcePath = "scripts/gateway-trust-db-native-capabilities.c";
const recipePath = "deploy/docker/Dockerfile.gateway-trust-native-capability";
const originalProfile = Object.freeze({
  sourcePath,
  recipePath,
  evidenceName,
  reviewMaterials: reviewGatewayTrustCapabilityMaterials,
  reviewReceipt: reviewGatewayTrustCapabilityReceipt,
  reviewArchive: reviewGatewayTrustCapabilityArchive,
  buildStatus: "GATEWAY_TRUST_NATIVE_CAPABILITY_BUILD_RECORDED",
  previousFailure: {},
});
const v3Profile = Object.freeze({
  sourcePath: "scripts/gateway-trust-db-native-capabilities-v3.c",
  recipePath: "deploy/docker/Dockerfile.gateway-trust-native-capability-v3",
  evidenceName: "gateway-trust-native-capability-v3",
  reviewMaterials: reviewGatewayTrustCapabilityV3Materials,
  reviewReceipt: reviewGatewayTrustCapabilityV3Receipt,
  reviewArchive: reviewGatewayTrustCapabilityV3Archive,
  buildStatus: "GATEWAY_TRUST_NATIVE_CAPABILITY_V3_BUILD_RECORDED",
  previousFailure: Object.freeze({
    previousV2ContainerId: "f161c21c4e2bf23da5fea61a0f63bb64f45b0be6d45baf2ff3a8c20e8ae3e8c7",
    previousV2AttachSha256:
      "sha256:deec4ac6446638ebdabc28ca64f74d1d909ed2cf79d62d63aa9213d885e404c3",
    previousV2ExitInspectSha256:
      "sha256:f06e716c019289dfecc8440ca4bc44534e7c4fe54e1a66d234d0273f3e51a182",
    previousV2FailureProjectionSha256:
      "sha256:1579afab6bc025ebf8b378f123b528cd8f906055f66d3c67b9577b513dc0653d",
  }),
});
const blocked = new Set([
  "BUILDX_BUILDER",
  "BUILDX_CONFIG",
  "BUILDKIT_HOST",
  "DOCKER_BUILDKIT",
  "BUILDX_METADATA_PROVENANCE",
  "BUILDX_NO_DEFAULT_ATTESTATIONS",
  "BUILDX_GIT_INFO",
  "BUILDX_GIT_LABELS",
  "BUILDX_GIT_CHECK_DIRTY",
  "BUILDKIT_SYNTAX",
  "EXPERIMENTAL_BUILDKIT_SOURCE_POLICY",
]);
const buildFiles = ["metadata.json", "iid.txt", "inspect.json", "build-receipt.json"];
export class CapabilityRunError extends Error {}

/** @returns {never} 固定拒绝，不返回。 */
function fail(stage) {
  throw new CapabilityRunError("可信采集原生能力镜像编排失败：" + stage);
}

/**
 * @template T 阶段返回值
 * @param {string} stage 固定内部阶段
 * @param {() => T} action 同步受控操作
 * @returns {T} 成功阶段返回值
 */
function checkedStage(stage, action) {
  try {
    return action();
  } catch (error) {
    if (error instanceof CapabilityRunError) throw error;
    fail(imageFailureDetail(stage, error));
  }
}

/** 固定三个独立确认，不接受外部路径、镜像 ID、构建器或额外参数。 */
export function requireGatewayTrustCapabilityConfirmation(args, env) {
  if (
    args.length !== 1 ||
    ![buildConfirmation, reviewConfirmation, retainedConfirmation].includes(args[0])
  )
    fail("需要唯一固定确认参数");
  if (Object.entries(env).some(([key, value]) => value && blocked.has(key.toUpperCase())))
    fail("拒绝外部构建器或证据覆盖");
  if (args[0] === buildConfirmation) return "build";
  return args[0] === reviewConfirmation ? "review" : "retained-review";
}

function imageFailureDetail(stage, error) {
  const detail = gatewayTrustCapabilityImageFailure(error);
  return detail === undefined ? stage : stage + "：" + detail;
}

function materials(root, ports, profile = originalProfile) {
  const source = checkedStage("固定 C 源码读取", () =>
    ports.readBounded(join(root, profile.sourcePath), 65536),
  );
  const recipe = checkedStage("固定构建配方读取", () =>
    ports.readBounded(join(root, profile.recipePath), 16384),
  );
  const proof = checkedStage("固定材料字节审核", () =>
    profile.reviewMaterials(source, recipe),
  );
  return { source, recipe, proof };
}

function checked(run, args, stage, timeout) {
  const result = run(args, false, timeout);
  if (result.error || result.status !== 0 || typeof result.stdout !== "string") fail(stage);
  return result.stdout;
}

function inspect(run, iid) {
  if (!/^sha256:[0-9a-f]{64}$/u.test(iid)) fail("完整镜像标识");
  return Buffer.from(
    checked(run, ["image", "inspect", "--format", "{{json .}}", iid], "固定镜像检查", 30000),
  );
}

function receipt(material, metadata, image, iid, profile = originalProfile) {
  return Object.freeze({
    ...profile.reviewReceipt(metadata, image, iid),
    ...material,
    ...profile.previousFailure,
    status: profile.buildStatus,
    evidenceDirectory: ".artifacts/" + profile.evidenceName,
    contextReclaimed: true,
    candidateImageRetained: true,
    containersCreated: false,
    actualCredentialAccessed: false,
    databaseAccessed: false,
    startupAdmitted: false,
  });
}

/** 固定构建仅创建新镜像及独立回执，不导出、不创建运行容器。 */
export function buildGatewayTrustCapability(root, ports) {
  return buildCapability(root, ports, originalProfile, null);
}

/** 新代次固定构建端口必须提供历史证据复验，不接收任意代次或镜像。 */
export function buildGatewayTrustCapabilityV3(root, ports, recheckHistory) {
  if (typeof recheckHistory !== "function") fail("缺少 V3 历史证据复验");
  return buildCapability(root, ports, v3Profile, recheckHistory);
}

function buildCapability(root, ports, profile, recheckHistory) {
  const input = materials(root, ports, profile);
  if (recheckHistory) checkedStage("V3 构建前历史复验", recheckHistory);
  checkedStage("默认内置构建器审核", () => ports.requireBuilder(ports.run));
  const parent = join(root, ".artifacts");
  checkedStage("证据父目录准备", () => {
    if (!existsSync(parent)) mkdirSync(parent, { mode: 0o700 });
  });
  checkedStage("证据父目录身份核验", () => ports.fixedDirectory(parent));
  const directory = join(parent, profile.evidenceName);
  if (existsSync(directory)) fail("固定候选证据目录已存在，禁止覆盖或自动重试");
  checkedStage("候选证据目录独占创建", () => mkdirSync(directory, { mode: 0o700 }));
  checkedStage("候选证据目录身份核验", () => ports.fixedDirectory(directory));
  let context;
  let report;
  let stage = "独立上下文创建";
  const failures = [];
  try {
    context = mkdtempSync(join(tmpdir(), "adui-capability-context-"));
    const source = join(context, "probe.c");
    const recipe = join(context, "Dockerfile");
    stage = "独立上下文材料写入";
    writeFileSync(source, input.source, { flag: "wx", mode: 0o600 });
    writeFileSync(recipe, input.recipe, { flag: "wx", mode: 0o600 });
    stage = "独立上下文材料复核";
    if (readdirSync(context).length !== 2) fail("固定上下文文件名册");
    profile.reviewMaterials(
      ports.readBounded(source, 65536),
      ports.readBounded(recipe, 16384),
    );
    if (recheckHistory) checkedStage("V3 构建操作前历史复验", recheckHistory);
    stage = "固定镜像构建";
    const metadataPath = join(directory, "metadata.json");
    const iidPath = join(directory, "iid.txt");
    const proxyArgs = ["HTTP_PROXY", "HTTPS_PROXY", "FTP_PROXY", "ALL_PROXY", "NO_PROXY"].flatMap(
      (key) => ["--build-arg", key + "=", "--build-arg", key.toLowerCase() + "="],
    );
    checked(
      ports.run,
      [
        "build",
        "--builder",
        "default",
        "--platform",
        "linux/amd64",
        "--network",
        "none",
        "--pull=false",
        "--load",
        "--provenance=false",
        "--sbom=false",
        "--metadata-file",
        metadataPath,
        "--iidfile",
        iidPath,
        "--progress=quiet",
        ...proxyArgs,
        context,
      ],
      stage,
      900000,
    );
    stage = "构建材料后置复核";
    profile.reviewMaterials(
      ports.readBounded(source, 65536),
      ports.readBounded(recipe, 16384),
    );
    if (readdirSync(context).length !== 2) fail("固定上下文名册漂移");
    stage = "原始构建元数据读取";
    const metadata = ports.readBounded(metadataPath, metadataLimit);
    stage = "原始构建镜像标识读取";
    const iid = ports.readBounded(iidPath, 128).toString("utf8").trim();
    stage = "固定镜像检查";
    const image = inspect(ports.run, iid);
    stage = "构建回执及本地身份";
    report = receipt(input.proof, metadata, image, iid, profile);
    stage = "原始镜像证据写入";
    ports.fixedDirectory(directory);
    writeFileSync(join(directory, "inspect.json"), image, { flag: "wx", mode: 0o600 });
  } catch (error) {
    failures.push(
      error instanceof CapabilityRunError ? error.message : imageFailureDetail(stage, error),
    );
  }
  if (context !== undefined) {
    try {
      ports.fixedDirectory(context);
      for (const name of ["probe.c", "Dockerfile"]) {
        const path = join(context, name);
        if (existsSync(path)) unlinkSync(path);
      }
      rmdirSync(context);
    } catch {
      failures.push("独立上下文回收未确认");
    }
  }
  if (failures.length || report === undefined) fail(failures.join("；") || "构建回执缺失");
  if (recheckHistory) {
    checkedStage("V3 构建后历史复验", recheckHistory);
    if (!isDeepStrictEqual(materials(root, ports, profile).proof, input.proof))
      fail("V3 固定构建材料漂移");
    const metadata = ports.readBounded(join(directory, "metadata.json"), metadataLimit);
    const image = ports.readBounded(join(directory, "inspect.json"), metadataLimit);
    const iid = ports.readBounded(join(directory, "iid.txt"), 128).toString("utf8").trim();
    if (
      iid === retainedObservation.imageId ||
      !image.equals(inspect(ports.run, iid)) ||
      !isDeepStrictEqual(receipt(input.proof, metadata, image, iid, profile), report)
    )
      fail("V3 构建后新镜像或原始回执漂移");
    const names = readdirSync(ports.fixedDirectory(directory));
    if (names.length !== 3 || !buildFiles.slice(0, 3).every((name) => names.includes(name)))
      fail("V3 构建证据名册漂移");
  }
  checkedStage("固定成功回执写入", () => {
    ports.fixedDirectory(parent);
    ports.fixedDirectory(directory);
    writeFileSync(join(directory, "build-receipt.json"), JSON.stringify(report) + "\n", {
      flag: "wx",
      mode: 0o600,
    });
  });
  return report;
}

/** 仅复验本批固定候选的已有回执并读取镜像归档；不重新构建或运行容器。 */
export async function reviewGatewayTrustCapability(root, ports) {
  return reviewCapability(root, ports, originalProfile, null);
}

/** V3 独立归档审核必须再次复验冻结历史，不执行容器操作。 */
export async function reviewGatewayTrustCapabilityV3(root, ports, recheckHistory) {
  if (typeof recheckHistory !== "function") fail("缺少 V3 历史证据复验");
  return reviewCapability(root, ports, v3Profile, recheckHistory);
}

async function reviewCapability(root, ports, profile, recheckHistory) {
  const input = materials(root, ports, profile);
  if (recheckHistory) checkedStage("V3 归档前历史复验", recheckHistory);
  const directory = ports.fixedDirectory(
    join(ports.fixedDirectory(join(root, ".artifacts")), profile.evidenceName),
  );
  const names = readdirSync(directory);
  if (names.length !== buildFiles.length || !buildFiles.every((name) => names.includes(name)))
    fail("原构建证据名册不一致或已审核");
  const saved = new Map(
    buildFiles.map((name) => [
      name,
      ports.readBounded(join(directory, name), name === "iid.txt" ? 128 : metadataLimit),
    ]),
  );
  const metadata = saved.get("metadata.json");
  const image = saved.get("inspect.json");
  const iidBytes = saved.get("iid.txt");
  const reportBytes = saved.get("build-receipt.json");
  if (!metadata || !image || !iidBytes || !reportBytes) fail("原构建证据缺失");
  const iid = iidBytes.toString("utf8").trim();
  const original = receipt(input.proof, metadata, image, iid, profile);
  if (
    !isDeepStrictEqual(JSON.parse(reportBytes.toString("utf8")), original) ||
    (recheckHistory && !reportBytes.equals(Buffer.from(JSON.stringify(original) + "\n")))
  )
    fail("原构建回执复验");
  const before = inspect(ports.run, iid);
  if (
    !isDeepStrictEqual(JSON.parse(before.toString("utf8")), JSON.parse(image.toString("utf8"))) ||
    (recheckHistory && (iid === retainedObservation.imageId || !before.equals(image)))
  )
    fail("导出前镜像身份漂移");
  /** @type {Buffer[]} 同次有界归档原始分块。 */
  const chunks = [];
  const output = await ports.collect(
    ports.startPiped(["image", "save", iid]),
    capabilityArchiveLimit,
    900000,
    (chunk) => chunks.push(chunk),
  );
  const archive = Buffer.concat(chunks, output.size);
  const audited = profile.reviewArchive(archive, metadata, before, iid);
  if (archive.length !== output.size || audited.archiveSha256 !== "sha256:" + output.sha256)
    fail("归档管道原始字节不一致");
  const after = inspect(ports.run, iid);
  if (!isDeepStrictEqual(JSON.parse(before.toString("utf8")), JSON.parse(after.toString("utf8"))))
    fail("导出后镜像身份漂移");
  ports.fixedDirectory(directory);
  for (const [name, bytes] of saved)
    if (
      !ports
        .readBounded(join(directory, name), name === "iid.txt" ? 128 : metadataLimit)
        .equals(bytes)
    )
      fail("原构建证据复验期间变化");
  if (recheckHistory) {
    checkedStage("V3 归档后历史复验", recheckHistory);
    if (!after.equals(before) || !inspect(ports.run, iid).equals(before))
      fail("V3 归档后新镜像身份漂移");
    const names = readdirSync(ports.fixedDirectory(directory));
    if (names.length !== buildFiles.length || !buildFiles.every((name) => names.includes(name)))
      fail("V3 归档证据名册漂移");
    for (const [name, bytes] of saved)
      if (!ports.readBounded(join(directory, name), name === "iid.txt" ? 128 : metadataLimit).equals(bytes))
        fail("V3 归档后原件漂移");
  }
  if (!isDeepStrictEqual(materials(root, ports, profile).proof, input.proof))
    fail("原构建材料复验期间变化");
  const report = Object.freeze({
    ...original,
    ...audited,
    localImageIdentityBound: true,
    retainedEvidenceRechecked: true,
    archiveRetained: true,
  });
  writeFileSync(join(directory, "image.tar"), archive, { flag: "wx", mode: 0o600 });
  writeFileSync(join(directory, "archive-receipt.json"), JSON.stringify(report) + "\n", {
    flag: "wx",
    mode: 0o600,
  });
  return report;
}

function evidenceSha256(bytes) {
  return "sha256:" + createHash("sha256").update(bytes).digest("hex");
}

/** 原失败目录只允许两份真实保留材料，不允许补造历史回执。 */
function retainedInputs(directory, ports) {
  ports.fixedDirectory(directory);
  const names = readdirSync(directory);
  if (names.length !== 2 || !names.includes("metadata.json") || !names.includes("iid.txt"))
    fail("保留构建证据名册");
  return {
    metadata: ports.readBounded(join(directory, "metadata.json"), metadataLimit),
    iidBytes: ports.readBounded(join(directory, "iid.txt"), 128),
  };
}

/**
 * 对已失败但仍保留的固定镜像执行一次独立归档审核，不恢复原构建回执。
 * CLI 仅使用内置观察摘要；第三个参数用于独立合成回归，不来自命令行。
 * @param {{imageId: string, metadataSha256: string, iidSha256: string, inspectSha256: string}} [expected] 固定观察摘要
 */
export async function reviewRetainedGatewayTrustCapability(
  root,
  ports,
  expected = retainedObservation,
) {
  const input = materials(root, ports);
  const parent = checkedStage("保留证据父目录", () =>
    ports.fixedDirectory(join(root, ".artifacts")),
  );
  const directory = join(parent, evidenceName);
  const destination = join(parent, retainedEvidenceName);
  if (existsSync(destination)) fail("保留镜像审核证据已存在，禁止覆盖或自动重试");
  const saved = checkedStage("保留构建证据读取", () => retainedInputs(directory, ports));
  const iid = saved.iidBytes.toString("utf8").trim();
  if (
    iid !== expected.imageId ||
    evidenceSha256(saved.metadata) !== expected.metadataSha256 ||
    evidenceSha256(saved.iidBytes) !== expected.iidSha256
  )
    fail("原只读观察摘要不匹配");
  const before = checkedStage("保留镜像导出前检查", () => inspect(ports.run, iid));
  if (evidenceSha256(before) !== expected.inspectSha256) fail("原只读镜像观察摘要不匹配");
  checkedStage("保留镜像当前配置审核", () =>
    reviewGatewayTrustCapabilityReceipt(saved.metadata, before, iid),
  );
  /** @type {Buffer[]} 同次有界归档分块。 */
  const chunks = [];
  let output;
  try {
    output = await ports.collect(
      ports.startPiped(["image", "save", iid]),
      capabilityArchiveLimit,
      900000,
      (chunk) => chunks.push(chunk),
    );
  } catch {
    fail("保留镜像归档读取");
  }
  if (
    !Number.isSafeInteger(output.size) ||
    output.size <= 0 ||
    output.size > capabilityArchiveLimit
  )
    fail("保留镜像归档字节范围");
  const size = chunks.reduce((total, chunk) => total + chunk.length, 0);
  if (size !== output.size) fail("保留镜像归档分块长度不一致");
  const archive = Buffer.concat(chunks, size);
  if (archive.length !== output.size || evidenceSha256(archive) !== "sha256:" + output.sha256)
    fail("保留镜像归档管道原始字节不一致");
  const after = checkedStage("保留镜像导出后检查", () => inspect(ports.run, iid));
  if (!before.equals(after)) fail("保留镜像导出后身份漂移");
  const again = checkedStage("保留构建证据复读", () => retainedInputs(directory, ports));
  if (!saved.metadata.equals(again.metadata) || !saved.iidBytes.equals(again.iidBytes))
    fail("保留构建证据复验期间变化");
  if (!isDeepStrictEqual(materials(root, ports).proof, input.proof))
    fail("保留构建材料复验期间变化");

  // 已完成同次身份及原件复核，原始观察和归档写入不同目录；审核失败也保留原始字节。
  checkedStage("保留镜像审核证据独占创建", () => {
    ports.fixedDirectory(parent);
    mkdirSync(destination, { mode: 0o700 });
    ports.fixedDirectory(destination);
    writeFileSync(join(destination, "observed-inspect.json"), before, { flag: "wx", mode: 0o600 });
    writeFileSync(join(destination, "image.tar"), archive, { flag: "wx", mode: 0o600 });
  });
  const audited = checkedStage("保留镜像归档审核", () =>
    reviewGatewayTrustCapabilityArchive(archive, saved.metadata, before, iid),
  );
  if (audited.archiveSha256 !== evidenceSha256(archive)) fail("保留镜像归档审核摘要不一致");
  const report = Object.freeze({
    ...input.proof,
    ...audited,
    status: "GATEWAY_TRUST_NATIVE_CAPABILITY_RETAINED_ARCHIVE_REVIEWED",
    evidenceDirectory: ".artifacts/" + retainedEvidenceName,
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
  });
  checkedStage("保留镜像审核回执写入", () => {
    ports.fixedDirectory(parent);
    ports.fixedDirectory(destination);
    writeFileSync(
      join(destination, "retained-archive-receipt.json"),
      JSON.stringify(report) + "\n",
      {
        flag: "wx",
        mode: 0o600,
      },
    );
  });
  return report;
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  let stage = "确认参数及环境覆盖检查";
  try {
    const mode = requireGatewayTrustCapabilityConfirmation(process.argv.slice(2), process.env);
    stage = "加载本机 Docker Runner";
    const { createLocalDockerRunner } = await import("./docker-opcua-lab.mjs");
    stage = "加载固定文件及构建器审核模块";
    const { fixedDirectory, readBounded, requireBuiltinBuilder } =
      await import("./gateway-trust-db-native-build-run.mjs");
    stage = "加载归档管道模块";
    const { collectNativeToolOutput } = await import("./gateway-trust-db-native-export.mjs");
    stage = "本机 Docker 连接预检";
    const runner = createLocalDockerRunner();
    const ports = {
      ...runner,
      fixedDirectory,
      readBounded,
      requireBuilder: requireBuiltinBuilder,
      collect: collectNativeToolOutput,
    };
    stage = "仓库固定根目录解析";
    const root = resolve(import.meta.dirname, "..");
    stage = mode === "build" ? "固定构建编排" : "固定镜像归档审核";
    const report =
      mode === "build"
        ? buildGatewayTrustCapability(root, ports)
        : mode === "review"
          ? await reviewGatewayTrustCapability(root, ports)
          : await reviewRetainedGatewayTrustCapability(root, ports);
    stage = "结果输出";
    process.stdout.write(JSON.stringify(report) + "\n");
  } catch (error) {
    process.stderr.write(
      (error instanceof CapabilityRunError
        ? error.message
        : "可信采集原生能力镜像编排失败：" + imageFailureDetail(stage, error)) +
        "；外部诊断已脱敏；保留证据，禁止自动重试\n",
    );
    process.exitCode = 1;
  }
}
