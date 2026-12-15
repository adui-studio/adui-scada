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
  reviewGatewayTrustCapabilityArchive,
  reviewGatewayTrustCapabilityMaterials,
  reviewGatewayTrustCapabilityReceipt,
} from "./gateway-trust-db-native-capability-image.mjs";

const buildConfirmation = "--confirm-build-gateway-trust-native-capability";
const reviewConfirmation = "--confirm-review-gateway-trust-native-capability";
const evidenceName = "gateway-trust-native-capability";
const metadataLimit = 1024 * 1024;
const sourcePath = "scripts/gateway-trust-db-native-capabilities.c";
const recipePath = "deploy/docker/Dockerfile.gateway-trust-native-capability";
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
class CapabilityRunError extends Error {}

function fail(stage) {
  throw new CapabilityRunError("可信采集原生能力镜像编排失败：" + stage);
}

/** 固定两个独立确认，不接受外部路径、镜像 ID、构建器或额外参数。 */
export function requireGatewayTrustCapabilityConfirmation(args, env) {
  if (args.length !== 1 || ![buildConfirmation, reviewConfirmation].includes(args[0]))
    fail("需要唯一固定确认参数");
  if (Object.entries(env).some(([key, value]) => value && blocked.has(key.toUpperCase())))
    fail("拒绝外部构建器或证据覆盖");
  return args[0] === buildConfirmation ? "build" : "review";
}

function materials(root, ports) {
  const source = ports.readBounded(join(root, sourcePath), 65536);
  const recipe = ports.readBounded(join(root, recipePath), 16384);
  return { source, recipe, proof: reviewGatewayTrustCapabilityMaterials(source, recipe) };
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

function receipt(material, metadata, image, iid) {
  return Object.freeze({
    ...reviewGatewayTrustCapabilityReceipt(metadata, image, iid),
    ...material,
    status: "GATEWAY_TRUST_NATIVE_CAPABILITY_BUILD_RECORDED",
    evidenceDirectory: ".artifacts/" + evidenceName,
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
  const input = materials(root, ports);
  ports.requireBuilder(ports.run);
  const parent = join(root, ".artifacts");
  if (!existsSync(parent)) mkdirSync(parent, { mode: 0o700 });
  ports.fixedDirectory(parent);
  const directory = join(parent, evidenceName);
  if (existsSync(directory)) fail("固定候选证据目录已存在，禁止覆盖或自动重试");
  mkdirSync(directory, { mode: 0o700 });
  ports.fixedDirectory(directory);
  let context;
  let report;
  let stage = "独立上下文准备";
  const failures = [];
  try {
    context = mkdtempSync(join(tmpdir(), "adui-capability-context-"));
    const source = join(context, "probe.c");
    const recipe = join(context, "Dockerfile");
    writeFileSync(source, input.source, { flag: "wx", mode: 0o600 });
    writeFileSync(recipe, input.recipe, { flag: "wx", mode: 0o600 });
    if (readdirSync(context).length !== 2) fail("固定上下文文件名册");
    reviewGatewayTrustCapabilityMaterials(
      ports.readBounded(source, 65536),
      ports.readBounded(recipe, 16384),
    );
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
    reviewGatewayTrustCapabilityMaterials(
      ports.readBounded(source, 65536),
      ports.readBounded(recipe, 16384),
    );
    if (readdirSync(context).length !== 2) fail("固定上下文名册漂移");
    stage = "构建回执及本地身份";
    const metadata = ports.readBounded(metadataPath, metadataLimit);
    const iid = ports.readBounded(iidPath, 128).toString("utf8").trim();
    const image = inspect(ports.run, iid);
    report = receipt(input.proof, metadata, image, iid);
    ports.fixedDirectory(directory);
    writeFileSync(join(directory, "inspect.json"), image, { flag: "wx", mode: 0o600 });
  } catch (error) {
    failures.push(error instanceof CapabilityRunError ? error.message : stage);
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
  writeFileSync(join(directory, "build-receipt.json"), JSON.stringify(report) + "\n", {
    flag: "wx",
    mode: 0o600,
  });
  return report;
}

/** 仅复验本批固定候选的已有回执并读取镜像归档；不重新构建或运行容器。 */
export async function reviewGatewayTrustCapability(root, ports) {
  const input = materials(root, ports);
  const directory = ports.fixedDirectory(
    join(ports.fixedDirectory(join(root, ".artifacts")), evidenceName),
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
  const original = receipt(input.proof, metadata, image, iid);
  if (!isDeepStrictEqual(JSON.parse(reportBytes.toString("utf8")), original))
    fail("原构建回执复验");
  const before = inspect(ports.run, iid);
  if (!isDeepStrictEqual(JSON.parse(before.toString("utf8")), JSON.parse(image.toString("utf8"))))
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
  const audited = reviewGatewayTrustCapabilityArchive(archive, metadata, before, iid);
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
  if (!isDeepStrictEqual(materials(root, ports).proof, input.proof)) fail("原构建材料复验期间变化");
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

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    const mode = requireGatewayTrustCapabilityConfirmation(process.argv.slice(2), process.env);
    const { createLocalDockerRunner } = await import("./docker-opcua-lab.mjs");
    const { fixedDirectory, readBounded, requireBuiltinBuilder } =
      await import("./gateway-trust-db-native-build-run.mjs");
    const { collectNativeToolOutput } = await import("./gateway-trust-db-native-export.mjs");
    const runner = createLocalDockerRunner();
    const ports = {
      ...runner,
      fixedDirectory,
      readBounded,
      requireBuilder: requireBuiltinBuilder,
      collect: collectNativeToolOutput,
    };
    const root = resolve(import.meta.dirname, "..");
    const report =
      mode === "build"
        ? buildGatewayTrustCapability(root, ports)
        : await reviewGatewayTrustCapability(root, ports);
    process.stdout.write(JSON.stringify(report) + "\n");
  } catch (error) {
    process.stderr.write(
      (error instanceof CapabilityRunError
        ? error.message
        : "可信采集原生能力镜像操作未完成，外部诊断已脱敏；保留证据，禁止自动重试") + "\n",
    );
    process.exitCode = 1;
  }
}
