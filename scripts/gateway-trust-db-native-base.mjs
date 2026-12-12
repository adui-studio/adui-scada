import { createHash } from "node:crypto";
import { readdirSync, realpathSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { isDeepStrictEqual } from "node:util";
import { runGatewayTrustNativeToolExport } from "./gateway-trust-db-native-export.mjs";

export const nativeToolBaseIndexes = Object.freeze({
  bookworm: "sha256:5711a0d445a1af54af9589066c646df387d1831a608226f4cd694fc59e745059",
  "bookworm-slim": "sha256:6f7b03f7c2c8e2e784dcf9295400527b9b1270fd37b7e9a7285cf83b6951452d",
});
const indexTypes = [
  "application/vnd.oci.image.index.v1+json",
  "application/vnd.docker.distribution.manifest.list.v2+json",
];
const manifestTypes = [
  "application/vnd.oci.image.manifest.v1+json",
  "application/vnd.docker.distribution.manifest.v2+json",
];
const configTypes = [
  "application/vnd.oci.image.config.v1+json",
  "application/vnd.docker.container.image.v1+json",
];
const layerTypes = [
  "application/vnd.oci.image.layer.v1.tar",
  "application/vnd.oci.image.layer.v1.tar+gzip",
  "application/vnd.oci.image.layer.v1.tar+zstd",
  "application/vnd.docker.image.rootfs.diff.tar.gzip",
];
const digestPattern = /^sha256:[0-9a-f]{64}$/u;
const jsonLimit = 2 * 1024 * 1024;
const confirmation = "--confirm-review-gateway-trust-native-tool-base";

class NativeToolBaseError extends Error {}

/**
 * @param {string} reason 固定脱敏拒绝原因
 * @returns {never} 固定拒绝，不返回
 */
function fail(reason) {
  throw new NativeToolBaseError("可信采集原生工具基础层复验失败：" + reason);
}

/** @param {Buffer} bytes 原始证据字节 */
function digest(bytes) {
  return "sha256:" + createHash("sha256").update(bytes).digest("hex");
}

/**
 * @param {unknown} value 待审核的外部值
 * @returns {value is Record<string, unknown>} 是否为对象
 */
function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/**
 * @param {Buffer} bytes 有界原始 JSON 字节
 * @param {string} reason 固定阶段
 */
function readJson(bytes, reason) {
  if (
    !Buffer.isBuffer(bytes) ||
    bytes.buffer instanceof SharedArrayBuffer ||
    bytes.length === 0 ||
    bytes.length > jsonLimit
  )
    fail(reason);
  /** @type {unknown} 外部 JSON 值 */
  let value;
  try {
    const text = bytes.toString("utf8");
    if (!Buffer.from(text).equals(bytes)) fail(reason);
    value = JSON.parse(text);
  } catch {
    fail(reason);
  }
  if (!isRecord(value)) fail(reason);
  return value;
}

/**
 * @param {unknown} value 外部 OCI 描述符
 * @param {string[]} types 固定媒体类型
 * @param {string} reason 固定阶段
 */
function descriptor(value, types, reason) {
  if (
    !isRecord(value) ||
    typeof value.mediaType !== "string" ||
    !types.includes(value.mediaType) ||
    typeof value.digest !== "string" ||
    !digestPattern.test(value.digest) ||
    typeof value.size !== "number" ||
    !Number.isSafeInteger(value.size) ||
    value.size <= 0 ||
    Object.hasOwn(value, "urls") ||
    Object.hasOwn(value, "data")
  )
    fail(reason);
  return Object.freeze({ mediaType: value.mediaType, digest: value.digest, size: value.size });
}

/** @typedef {{index: Buffer, manifest: Buffer, config: Buffer}} BaseMaterial 三份独立原始元数据 */
/** @typedef {{bookworm: BaseMaterial, "bookworm-slim": BaseMaterial}} BaseMaterials 固定两种基础镜像证据 */

/**
 * 从固定索引摘要开始绑定原始平台清单和配置；不下载或信任候选自报基础层。
 * @param {string} expectedIndexDigest 受信固定索引摘要，真实入口只使用仓库固定值
 * @param {BaseMaterial} raw 独立保留的原始字节
 */
export function reviewNativeToolBaseMetadata(expectedIndexDigest, raw) {
  const index = readJson(raw.index, "固定基础镜像索引格式");
  if (!digestPattern.test(expectedIndexDigest) || digest(raw.index) !== expectedIndexDigest)
    fail("固定基础镜像索引摘要");
  if (
    index.schemaVersion !== 2 ||
    typeof index.mediaType !== "string" ||
    !indexTypes.includes(index.mediaType) ||
    Object.hasOwn(index, "subject") ||
    !Array.isArray(index.manifests) ||
    index.manifests.length === 0 ||
    index.manifests.length > 64
  )
    fail("固定基础镜像索引结构");
  /** @type {unknown[]} 仅从原始索引选择唯一平台 */
  const entries = index.manifests;
  const selected = [];
  const seen = new Set();
  for (const entry of entries) {
    const item = descriptor(entry, manifestTypes, "基础镜像平台描述符");
    if (seen.has(item.digest)) fail("基础镜像索引重复描述符");
    seen.add(item.digest);
    if (
      isRecord(entry) &&
      isRecord(entry.platform) &&
      entry.platform.os === "linux" &&
      entry.platform.architecture === "amd64"
    ) {
      if (entry.platform.variant !== undefined) fail("基础镜像平台变体");
      selected.push(item);
    }
  }
  if (selected.length !== 1) fail("基础镜像 AMD64 平台数量");
  const platform = selected[0];
  const manifest = readJson(raw.manifest, "基础镜像平台清单格式");
  if (raw.manifest.length !== platform.size || digest(raw.manifest) !== platform.digest)
    fail("基础镜像平台清单摘要或长度");
  if (
    manifest.schemaVersion !== 2 ||
    manifest.mediaType !== platform.mediaType ||
    Object.hasOwn(manifest, "subject") ||
    Object.hasOwn(manifest, "artifactType") ||
    !Array.isArray(manifest.layers) ||
    manifest.layers.length === 0 ||
    manifest.layers.length >= 128
  )
    fail("基础镜像平台清单结构");
  const configDescriptor = descriptor(manifest.config, configTypes, "基础镜像配置描述符");
  const config = readJson(raw.config, "基础镜像配置格式");
  if (raw.config.length !== configDescriptor.size || digest(raw.config) !== configDescriptor.digest)
    fail("基础镜像配置摘要或长度");
  if (
    config.os !== "linux" ||
    config.architecture !== "amd64" ||
    config.variant !== undefined ||
    !isRecord(config.rootfs) ||
    config.rootfs.type !== "layers" ||
    !Array.isArray(config.rootfs.diff_ids) ||
    config.rootfs.diff_ids.length !== manifest.layers.length
  )
    fail("基础镜像配置平台或层数量");
  /** @type {unknown[]} 先核对每个 DiffID 的实际类型 */
  const rawDiffIds = config.rootfs.diff_ids;
  const diffIds = rawDiffIds.map((id) => {
    if (typeof id !== "string" || !digestPattern.test(id)) fail("基础镜像 DiffID 格式");
    return id;
  });
  /** @type {unknown[]} 逐项校验层描述符 */
  const rawLayers = manifest.layers;
  const layers = rawLayers.map((item) => descriptor(item, layerTypes, "基础镜像文件系统层描述符"));
  return Object.freeze({
    indexDigest: expectedIndexDigest,
    manifestDigest: platform.digest,
    configDigest: configDescriptor.digest,
    diffIds: Object.freeze(diffIds),
    layers: Object.freeze(layers),
    layerCount: layers.length,
  });
}

/** @param {BaseMaterials} materials 两种独立基础镜像证据，固定角色不能互换 */
export function reviewNativeToolBaseMaterials(materials) {
  return Object.freeze({
    build: reviewNativeToolBaseMetadata(nativeToolBaseIndexes.bookworm, materials.bookworm),
    runtime: reviewNativeToolBaseMetadata(
      nativeToolBaseIndexes["bookworm-slim"],
      materials["bookworm-slim"],
    ),
  });
}

/** @typedef {{digest: string, size: number, diffId: string, expandedBytes: number}} LayerEvidence 已实际核验归档的层摘要 */
/** @typedef {{imageId: string, archiveDigest: string, archiveBytes: number, buildMetadataBound: boolean, layerDigestsVerified: boolean, layerCount: number, layers: readonly LayerEvidence[]}} CandidateArchiveEvidence 候选原始归档审核证据 */

/**
 * 仅按顺序比较实际解压层 DiffID；压缩格式可能改变，因此压缩摘要比较独立记录。
 * @param {ReturnType<typeof reviewNativeToolBaseMetadata>} runtime 独立运行基础镜像元数据
 * @param {CandidateArchiveEvidence} candidate 同次候选归档审核结果
 */
export function reviewNativeToolBasePrefix(runtime, candidate) {
  if (
    candidate.layerDigestsVerified !== true ||
    candidate.buildMetadataBound !== true ||
    !Array.isArray(candidate.layers) ||
    candidate.layerCount !== candidate.layers.length ||
    candidate.layers.length > 128 ||
    candidate.layers.length <= runtime.layerCount ||
    runtime.layerCount <= 0 ||
    runtime.diffIds.length !== runtime.layerCount ||
    runtime.layers.length !== runtime.layerCount
  )
    fail("候选归档基础层数量或审核状态");
  for (const item of candidate.layers) {
    if (
      !item ||
      typeof item.digest !== "string" ||
      !digestPattern.test(item.digest) ||
      typeof item.diffId !== "string" ||
      !digestPattern.test(item.diffId) ||
      !Number.isSafeInteger(item.size) ||
      item.size <= 0 ||
      !Number.isSafeInteger(item.expandedBytes) ||
      item.expandedBytes <= 0
    )
      fail("候选归档层摘要格式");
  }
  for (const [index, id] of runtime.diffIds.entries()) {
    if (candidate.layers[index]?.diffId !== id) fail("运行基础层 DiffID 前缀");
  }
  const compressedBaseDescriptorsMatched = runtime.layers.every(
    (layer, index) =>
      candidate.layers[index].digest === layer.digest &&
      candidate.layers[index].size === layer.size,
  );
  return Object.freeze({
    runtimeBaseLayerPrefixVerified: true,
    runtimeBaseLayerCount: runtime.layerCount,
    candidateAddedLayerCount: candidate.layers.length - runtime.layerCount,
    compressedBaseDescriptorsMatched,
  });
}

/**
 * 固定忽略目录仅允许两组索引、清单、配置；复用既有普通单链接有界文件读取器。
 * @param {string} root 仓库根目录
 * @param {(path: string) => string} fixedDirectory 已有固定目录身份门禁
 * @param {(path: string, limit: number) => Buffer} readBounded 已有文件身份及长度门禁
 * @returns {BaseMaterials} 两组原始证据
 */
export function readNativeToolBaseMaterials(root, fixedDirectory, readBounded) {
  const artifacts = fixedDirectory(join(realpathSync(root), ".artifacts"));
  const parent = fixedDirectory(join(artifacts, "gateway-trust-native-tool"));
  const directory = fixedDirectory(join(parent, "base-evidence"));
  /**
   * @param {string} path 固定目录
   * @param {string[]} expected 固定名册
   */
  const roster = (path, expected) => {
    fixedDirectory(path);
    const names = readdirSync(path);
    if (names.length !== expected.length || !expected.every((name) => names.includes(name)))
      fail("固定基础镜像证据名册");
  };
  const roles = ["bookworm", "bookworm-slim"];
  roster(directory, roles);
  /** @param {string} role 内部固定角色 */
  const readRole = (role) => {
    const path = fixedDirectory(join(directory, role));
    const names = ["index.json", "manifest.json", "config.json"];
    roster(path, names);
    const result = {
      index: readBounded(join(path, names[0]), jsonLimit),
      manifest: readBounded(join(path, names[1]), jsonLimit),
      config: readBounded(join(path, names[2]), jsonLimit),
    };
    roster(path, names);
    return result;
  };
  const materials = { bookworm: readRole(roles[0]), "bookworm-slim": readRole(roles[1]) };
  roster(directory, roles);
  return materials;
}

/** @typedef {Omit<Parameters<typeof runGatewayTrustNativeToolExport>[2], "reviewArchive"> & {reviewArchive: (archive: Buffer, metadata: Buffer, inspect: Buffer) => CandidateArchiveEvidence}} BaseExportPorts 原导出接口附加实际层证据 */
/** @typedef {{readBases: (root: string) => BaseMaterials, reviewBases: (materials: BaseMaterials) => ReturnType<typeof reviewNativeToolBaseMaterials>, exportPorts: BaseExportPorts}} BasePorts 内部固定依赖，替身仅用于离线测试 */

/**
 * 独立基础证据先于 Docker；同次归档审核期间绑定基础前缀，返回前重新读取基础证据。
 * @param {string} root 仓库根目录
 * @param {Buffer} originalReport 独立原构建报告
 * @param {BasePorts} ports 内部固定装配
 */
export async function runGatewayTrustNativeToolBase(root, originalReport, ports) {
  let stage = "固定基础镜像证据读取";
  /** @type {{prefix?: ReturnType<typeof reviewNativeToolBasePrefix>, failure?: NativeToolBaseError}} 同次归档审核结果 */
  const proof = {};
  try {
    const materials = ports.readBases(root);
    stage = "固定基础镜像元数据复验";
    const bases = ports.reviewBases(materials);
    stage = "候选镜像导出与基础层前缀复验";
    const report = await runGatewayTrustNativeToolExport(root, originalReport, {
      ...ports.exportPorts,
      reviewArchive: (archive, metadata, inspect) => {
        const reviewed = ports.exportPorts.reviewArchive(archive, metadata, inspect);
        try {
          proof.prefix = reviewNativeToolBasePrefix(bases.runtime, reviewed);
        } catch (error) {
          // 先让原只读导出完成后置复核和回收，再报告固定前缀拒绝。
          if (!(error instanceof NativeToolBaseError)) throw error;
          proof.failure = error;
        }
        return reviewed;
      },
    });
    if (proof.failure) throw proof.failure;
    if (!proof.prefix) fail("缺少同次基础层前缀证据");
    stage = "固定基础镜像证据后置复验";
    if (!isDeepStrictEqual(materials, ports.readBases(root))) fail("基础镜像原始证据变化");
    return Object.freeze({
      ...report,
      ...proof.prefix,
      status: "GATEWAY_TRUST_NATIVE_TOOL_BASE_PREFIX_REVIEWED",
      buildBaseMetadataVerified: true,
      runtimeBaseMetadataVerified: true,
      baseEvidenceRechecked: true,
      buildBase: bases.build,
      runtimeBase: bases.runtime,
      baseImageVerified: false,
      buildStageExecutionVerified: false,
    });
  } catch (error) {
    if (error instanceof NativeToolBaseError) throw error;
    fail(stage);
  }
}

/** @param {string[]} args 仅允许唯一显式确认参数 */
export function requireNativeToolBaseConfirmation(args) {
  if (args.length !== 1 || args[0] !== confirmation) fail("需要唯一固定确认参数");
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    requireNativeToolBaseConfirmation(process.argv.slice(2));
    const { readOriginalReport, reviewRetainedNativeToolBuildEvidence } =
      await import("./gateway-trust-db-native-receipt.mjs");
    let original;
    try {
      original = readOriginalReport();
    } catch {
      fail("原构建报告标准输入");
    }
    const { fixedDirectory, readBounded } = await import("./gateway-trust-db-native-build-run.mjs");
    const { reviewGatewayTrustNativeToolArchive } =
      await import("./gateway-trust-db-native-archive.mjs");
    const { createLocalDockerRunner } = await import("./docker-opcua-lab.mjs");
    const report = await runGatewayTrustNativeToolBase(
      resolve(import.meta.dirname, ".."),
      original,
      {
        readBases: (root) => readNativeToolBaseMaterials(root, fixedDirectory, readBounded),
        reviewBases: reviewNativeToolBaseMaterials,
        exportPorts: {
          reviewReceipt: reviewRetainedNativeToolBuildEvidence,
          createRunner: createLocalDockerRunner,
          readBounded,
          reviewArchive: reviewGatewayTrustNativeToolArchive,
        },
      },
    );
    process.stdout.write(JSON.stringify(report) + "\n");
  } catch (error) {
    process.stderr.write(
      (error instanceof NativeToolBaseError
        ? error.message
        : "可信采集原生工具基础层复验未完成，外部异常已脱敏") + "\n",
    );
    process.exitCode = 1;
  }
}
