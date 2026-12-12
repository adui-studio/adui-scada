import { createHash } from "node:crypto";
import { constants, gunzipSync, zstdDecompressSync } from "node:zlib";
import { reviewGatewayTrustNativeToolBuildOutput } from "./gateway-trust-db-native-tool.mjs";
import { createNativeToolFilesystemModel } from "./gateway-trust-db-native-filesystem.mjs";
import { createNativeToolPayloadModel } from "./gateway-trust-db-native-payload.mjs";

const manifestTypes = [
  "application/vnd.oci.image.manifest.v1+json",
  "application/vnd.docker.distribution.manifest.v2+json",
];
const indexTypes = [
  "application/vnd.oci.image.index.v1+json",
  "application/vnd.docker.distribution.manifest.list.v2+json",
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
const archiveLimit = 512 * 1024 * 1024;
const layerLimit = 512 * 1024 * 1024;
const expandedLimit = 1024 * 1024 * 1024;
const jsonLimit = 2 * 1024 * 1024;
const block = 512;

function requireMatch(condition, reason) {
  if (!condition) throw new Error("可信采集原生工具归档审核失败：" + reason);
}

function digest(bytes) {
  return "sha256:" + createHash("sha256").update(bytes).digest("hex");
}

function zero(bytes) {
  return bytes.every((value) => value === 0);
}

function field(bytes) {
  const end = bytes.indexOf(0);
  requireMatch(end === -1 || zero(bytes.subarray(end)), "外层 TAR 字段填充");
  return bytes.subarray(0, end === -1 ? bytes.length : end).toString("latin1");
}

function octal(bytes) {
  const value = bytes.toString("latin1").replaceAll("\0", " ").trim();
  requireMatch(/^[0-7]+$/u.test(value), "外层 TAR 数值字段");
  const number = Number.parseInt(value, 8);
  requireMatch(Number.isSafeInteger(number), "外层 TAR 数值字段");
  return number;
}

/** 只读取有界 OCI 外层普通文件，不解包到磁盘；未知 TAR 扩展一律拒绝。 */
function readArchive(raw) {
  requireMatch(
    Buffer.isBuffer(raw) &&
      !(raw.buffer instanceof SharedArrayBuffer) &&
      raw.length >= 2 * block &&
      raw.length <= archiveLimit &&
      raw.length % block === 0,
    "外层 TAR 字节范围",
  );
  const files = new Map();
  const seen = new Set();
  let offset = 0;
  while (offset + block <= raw.length) {
    const header = raw.subarray(offset, offset + block);
    if (zero(header)) {
      requireMatch(
        raw.length - offset >= 2 * block && zero(raw.subarray(offset)),
        "外层 TAR 结束标记",
      );
      return files;
    }
    let checksum = 0;
    for (let i = 0; i < block; i++) checksum += i >= 148 && i < 156 ? 32 : header[i];
    requireMatch(checksum === octal(header.subarray(148, 156)), "外层 TAR 校验和");
    requireMatch(
      header.subarray(257, 263).equals(Buffer.from("ustar\0")) &&
        field(header.subarray(263, 265)) === "00" &&
        zero(header.subarray(157, 257)) &&
        zero(header.subarray(345, 512)),
      "外层 TAR 类型或扩展",
    );
    const size = octal(header.subarray(124, 136));
    const type = header[156];
    let name = field(header.subarray(0, 100));
    if (name.startsWith("./")) name = name.slice(2);
    if (type === 53 && name.endsWith("/")) name = name.slice(0, -1);
    if (type === 53 && name === ".") name = "";
    const isDirectory = type === 53 && size === 0 && ["", "blobs", "blobs/sha256"].includes(name);
    const isFile =
      (type === 0 || type === 48) &&
      size > 0 &&
      (["oci-layout", "index.json", "manifest.json", "repositories"].includes(name) ||
        /^blobs\/sha256\/[0-9a-f]{64}$/u.test(name));
    requireMatch(
      (isDirectory || isFile) && !seen.has(name) && seen.size < 1024,
      "外层 TAR 条目或重复路径",
    );
    seen.add(name);
    const start = offset + block;
    const end = start + size;
    offset = start + Math.ceil(size / block) * block;
    requireMatch(
      Number.isSafeInteger(offset) && offset <= raw.length && zero(raw.subarray(end, offset)),
      "外层 TAR 数据边界",
    );
    if (isFile) files.set(name, raw.subarray(start, end));
  }
  requireMatch(false, "外层 TAR 结束标记");
}

function readJson(raw) {
  requireMatch(
    Buffer.isBuffer(raw) && raw.length > 0 && raw.length <= jsonLimit,
    "归档 JSON 字节范围",
  );
  const text = raw.toString("utf8");
  requireMatch(Buffer.from(text).equals(raw), "归档 JSON 编码");
  let value;
  try {
    value = JSON.parse(text);
  } catch {
    requireMatch(false, "归档 JSON 格式");
  }
  requireMatch(
    value !== null && typeof value === "object" && !Array.isArray(value),
    "归档 JSON 对象",
  );
  return value;
}

function descriptorValid(value, types) {
  return (
    value &&
    types.includes(value.mediaType) &&
    typeof value.digest === "string" &&
    digestPattern.test(value.digest) &&
    Number.isSafeInteger(value.size) &&
    value.size > 0 &&
    !Object.hasOwn(value, "urls") &&
    !Object.hasOwn(value, "data")
  );
}

function sameDescriptor(left, right) {
  return (
    left?.digest === right.digest && left.mediaType === right.mediaType && left.size === right.size
  );
}

function blob(files, used, descriptor, types) {
  requireMatch(descriptorValid(descriptor, types), "归档 Blob 描述符");
  const name = "blobs/sha256/" + descriptor.digest.slice(7);
  const bytes = files.get(name);
  requireMatch(
    Buffer.isBuffer(bytes) &&
      bytes.length === descriptor.size &&
      digest(bytes) === descriptor.digest,
    "归档 Blob 摘要或长度",
  );
  used.add(name);
  return bytes;
}

// RFC 8878：只接受一个无外部字典的完整普通帧，不依赖解压器将截断视为错误。
function requireCompleteZstdFrame(bytes, budget) {
  const reason = "文件系统层 Zstd 帧边界";
  requireMatch(bytes.length >= 9 && bytes.readUInt32LE(0) === 0xfd2fb528, reason);
  const flags = bytes[4];
  requireMatch((flags & 0x1b) === 0, reason);
  const single = (flags & 0x20) !== 0;
  const checksumBytes = (flags & 4) !== 0 ? 4 : 0;
  const sizeFlag = flags >> 6;
  const sizeBytes = sizeFlag === 0 ? (single ? 1 : 0) : 2 ** sizeFlag;
  let offset = single ? 5 : 6;
  requireMatch(offset + sizeBytes <= bytes.length, reason);
  if (!single) {
    const window = bytes[5];
    const windowBytes = 2 ** (10 + (window >> 3)) * (1 + (window & 7) / 8);
    requireMatch(windowBytes <= layerLimit, reason);
  }
  if (sizeBytes > 0) {
    const size =
      sizeBytes === 8
        ? bytes.readBigUInt64LE(offset)
        : BigInt(bytes.readUIntLE(offset, sizeBytes) + (sizeBytes === 2 ? 256 : 0));
    requireMatch(size <= BigInt(budget), reason);
  }
  offset += sizeBytes;
  let last = false;
  let blocks = 0;
  while (!last) {
    requireMatch(++blocks <= 131072 && offset + 3 <= bytes.length - checksumBytes, reason);
    const header = bytes.readUIntLE(offset, 3);
    const type = (header >> 1) & 3;
    const size = header >> 3;
    requireMatch(type !== 3 && size <= 128 * 1024, reason);
    last = (header & 1) !== 0;
    offset += 3 + (type === 1 ? 1 : size);
    requireMatch(offset <= bytes.length - checksumBytes, reason);
  }
  requireMatch(offset + checksumBytes === bytes.length, reason);
}

function unpackLayer(bytes, mediaType, budget) {
  requireMatch(budget > 0, "文件系统层解压预算");
  if (mediaType === layerTypes[0]) {
    requireMatch(bytes.length <= budget, "文件系统层解压预算");
    return bytes;
  }
  if (mediaType === layerTypes[2]) requireCompleteZstdFrame(bytes, budget);
  /** @type {unknown} Node 解压器实际返回形状，先核对再使用。 */
  let result;
  try {
    const options = { info: true, maxOutputLength: budget };
    result =
      mediaType === layerTypes[2]
        ? zstdDecompressSync(bytes, { ...options, params: { [constants.ZSTD_d_windowLogMax]: 29 } })
        : gunzipSync(bytes, options);
  } catch {
    requireMatch(false, "文件系统层解压失败或超限");
  }
  if (
    !result ||
    typeof result !== "object" ||
    !("buffer" in result) ||
    !Buffer.isBuffer(result.buffer) ||
    !("engine" in result) ||
    !result.engine ||
    typeof result.engine !== "object" ||
    !("bytesWritten" in result.engine) ||
    result.engine.bytesWritten !== bytes.length ||
    result.buffer.length > budget
  ) {
    throw new Error("可信采集原生工具归档审核失败：文件系统层压缩输入边界");
  }
  return result.buffer;
}

/** @param {Buffer} archiveRaw 原始归档 @param {Buffer} metadataRaw 原构建证据 @param {Buffer} inspectRaw 本机镜像检查 */
function readArchiveIdentity(archiveRaw, metadataRaw, inspectRaw) {
  const files = readArchive(archiveRaw);
  const used = new Set();
  const layout = readJson(files.get("oci-layout"));
  const outer = readJson(files.get("index.json"));
  const metadata = readJson(metadataRaw);
  const target = metadata["containerimage.descriptor"];
  requireMatch(
    layout.imageLayoutVersion === "1.0.0" &&
      outer.schemaVersion === 2 &&
      !Object.hasOwn(outer, "subject") &&
      (outer.mediaType === undefined || outer.mediaType === indexTypes[0]) &&
      Array.isArray(outer.manifests) &&
      outer.manifests.length === 1 &&
      descriptorValid(target, [...manifestTypes, ...indexTypes]) &&
      descriptorValid(outer.manifests[0], [...manifestTypes, ...indexTypes]) &&
      sameDescriptor(outer.manifests[0], target),
    "外层 OCI 目标绑定",
  );
  const targetRaw = blob(files, used, target, [...manifestTypes, ...indexTypes]);
  const targetValue = readJson(targetRaw);
  const isIndex = indexTypes.includes(target.mediaType);
  requireMatch(
    targetValue.mediaType === target.mediaType &&
      targetValue.schemaVersion === 2 &&
      !Object.hasOwn(targetValue, "subject"),
    "原始 OCI 目标类型",
  );
  let manifestDescriptor = target;
  let attestations = [];
  if (isIndex) {
    requireMatch(
      Array.isArray(targetValue.manifests) &&
        targetValue.manifests.length > 0 &&
        targetValue.manifests.length <= 16,
      "原始 OCI 索引范围",
    );
    const platforms = targetValue.manifests.filter(
      (item) => item?.platform?.os === "linux" && item.platform.architecture === "amd64",
    );
    requireMatch(platforms.length === 1, "原始 OCI 平台数量");
    manifestDescriptor = platforms[0];
    attestations = targetValue.manifests.filter((item) => item !== manifestDescriptor);
  }
  const manifestRaw = isIndex ? blob(files, used, manifestDescriptor, manifestTypes) : targetRaw;
  const manifest = readJson(manifestRaw);
  requireMatch(
    manifest.mediaType === manifestDescriptor.mediaType &&
      manifest.schemaVersion === 2 &&
      !Object.hasOwn(manifest, "subject") &&
      !Object.hasOwn(manifest, "artifactType") &&
      Array.isArray(manifest.layers) &&
      manifest.layers.length > 0 &&
      manifest.layers.length <= 128,
    "平台清单范围",
  );
  const configRaw = blob(files, used, manifest.config, configTypes);
  const config = readJson(configRaw);
  const identity = reviewGatewayTrustNativeToolBuildOutput(
    metadataRaw,
    manifestRaw,
    configRaw,
    inspectRaw,
    isIndex ? targetRaw : undefined,
  );
  return { files, used, manifest, config, manifestDescriptor, attestations, identity };
}

/**
 * 仅核验原始 OCI 元数据与构建回执身份，返回同模块登记的原对象。
 * 不读取层内容、签发完整归档证据或授予创建与启动许可。
 * @param {Buffer} archiveRaw 原始归档。
 * @param {Buffer} metadataRaw 原构建证据。
 * @param {Buffer} inspectRaw 本机镜像检查。
 */
export function reviewGatewayTrustNativeToolArchiveIdentity(archiveRaw, metadataRaw, inspectRaw) {
  return readArchiveIdentity(archiveRaw, metadataRaw, inspectRaw).identity;
}

/** @param {Buffer} archiveRaw 原始归档 @param {Buffer} metadataRaw 原构建证据 @param {Buffer} inspectRaw 本机镜像检查 @param {Pick<ReturnType<typeof createNativeToolFilesystemModel>, "apply">} [model] 可选的同次内层文件系统模型 */
function reviewArchive(archiveRaw, metadataRaw, inspectRaw, model) {
  const { files, used, manifest, config, manifestDescriptor, attestations, identity } =
    readArchiveIdentity(archiveRaw, metadataRaw, inspectRaw);
  let expandedBytes = 0;
  const layers = [];
  for (const [index, descriptor] of manifest.layers.entries()) {
    const compressed = blob(files, used, descriptor, layerTypes);
    const decoded = unpackLayer(
      compressed,
      descriptor.mediaType,
      Math.min(layerLimit, expandedLimit - expandedBytes),
    );
    const diffId = digest(decoded);
    requireMatch(
      decoded.length > 0 && diffId === config.rootfs.diff_ids[index],
      "文件系统层 DiffID",
    );
    model?.apply(decoded);
    expandedBytes += decoded.length;
    layers.push(
      Object.freeze({
        digest: descriptor.digest,
        size: compressed.length,
        diffId,
        expandedBytes: decoded.length,
      }),
    );
  }
  for (const descriptor of attestations) {
    const proof = readJson(blob(files, used, descriptor, manifestTypes));
    requireMatch(
      proof.schemaVersion === 2 &&
        proof.mediaType === descriptor.mediaType &&
        (!Object.hasOwn(proof, "subject") ||
          (descriptorValid(proof.subject, manifestTypes) &&
            sameDescriptor(proof.subject, manifestDescriptor))) &&
        Array.isArray(proof.layers) &&
        proof.layers.length > 0 &&
        proof.layers.length <= 32,
      "证明清单范围",
    );
    readJson(blob(files, used, proof.config, configTypes));
    for (const layer of proof.layers) blob(files, used, layer, ["application/vnd.in-toto+json"]);
  }
  for (const name of files.keys())
    requireMatch(!name.startsWith("blobs/") || used.has(name), "归档存在额外 Blob");
  return Object.freeze({
    ...identity,
    status: "GATEWAY_TRUST_NATIVE_TOOL_ARCHIVE_DIGESTS_REVIEWED",
    archiveDigest: digest(archiveRaw),
    archiveBytes: archiveRaw.length,
    layerDigestsVerified: true,
    layers: Object.freeze(layers),
    expandedBytes,
    attestationCount: attestations.length,
    attestationBlobDigestsVerified: attestations.length > 0,
    attestationTrustVerified: false,
    baseImageVerified: false,
    filesystemSemanticsVerified: false,
    dependencyClosureVerified: false,
  });
}

/** 审核传入的归档与构建证据原始字节，不认证其来源或签发内容及运行准入。 */
export function reviewGatewayTrustNativeToolArchive(archiveRaw, metadataRaw, inspectRaw) {
  return reviewArchive(archiveRaw, metadataRaw, inspectRaw);
}

/** 仅在同次完整归档摘要审核通过后签发受支持的内层模型与依赖链接证据。 */
export function reviewGatewayTrustNativeToolFilesystemArchive(archiveRaw, metadataRaw, inspectRaw) {
  const model = createNativeToolFilesystemModel();
  const archive = reviewArchive(archiveRaw, metadataRaw, inspectRaw, model);
  return Object.freeze({
    ...archive,
    ...model.finish(),
    status: "GATEWAY_TRUST_NATIVE_TOOL_FILESYSTEM_MODEL_REVIEWED",
  });
}

/** 同次归档绑定独立基础层、固定新增路径及实际工具文件，不执行归档内容。
 * @param {Buffer} archiveRaw 原始归档
 * @param {Buffer} metadataRaw 原构建元数据
 * @param {Buffer} inspectRaw 镜像检查原文
 * @param {readonly string[]} baseDiffIds 独立运行基础证据中的有序 DiffID
 * @param {unknown} expectedInput 独立固定输入报告
 * @param {Parameters<typeof createNativeToolPayloadModel>[2]} [expectedGraph] 独立固定锁预期图
 * @param {Parameters<typeof createNativeToolPayloadModel>[3]} [expectedInstallationGraph] 独立五导入器候选图
 * @param {Parameters<typeof createNativeToolPayloadModel>[4]} [loadOriginals] 内部独立包原件审核端口
 */
export function reviewGatewayTrustNativeToolPayloadArchive(
  archiveRaw,
  metadataRaw,
  inspectRaw,
  baseDiffIds,
  expectedInput,
  expectedGraph,
  expectedInstallationGraph,
  loadOriginals,
) {
  requireMatch(
    Array.isArray(baseDiffIds) && baseDiffIds.length > 0 && baseDiffIds.length < 128,
    "固定载荷基础层范围",
  );
  for (const id of baseDiffIds)
    requireMatch(typeof id === "string" && digestPattern.test(id), "固定载荷基础层摘要");
  const model = createNativeToolPayloadModel(
    baseDiffIds.length,
    expectedInput,
    expectedGraph,
    expectedInstallationGraph,
    loadOriginals,
  );
  const archive = reviewArchive(archiveRaw, metadataRaw, inspectRaw, model);
  requireMatch(
    baseDiffIds.every((id, index) => id === archive.layers[index]?.diffId),
    "固定载荷基础层前缀",
  );
  return Object.freeze({
    ...archive,
    ...model.finish(),
    status: "GATEWAY_TRUST_NATIVE_TOOL_FIXED_PAYLOAD_REVIEWED",
  });
}
