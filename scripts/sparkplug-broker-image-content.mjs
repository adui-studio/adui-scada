import { Buffer } from "node:buffer";
import { createHash } from "node:crypto";
import { TextDecoder } from "node:util";
import { gunzipSync, zstdDecompressSync } from "node:zlib";
import { verifySparkplugBuildImage } from "./sparkplug-broker-build-identity.mjs";

export const SPARKPLUG_ARCHIVE_LIMIT = 512 * 1024 * 1024;
const JSON_LIMIT = 2 * 1024 * 1024;
const EXPANDED_LIMIT = 1024 * 1024 * 1024;
const HEADER_SIZE = 512;
const FILE_LIMIT = 100000;
const decoder = new TextDecoder("utf-8", { fatal: true });
const MANIFEST = new Set([
  "application/vnd.oci.image.manifest.v1+json",
  "application/vnd.docker.distribution.manifest.v2+json",
]);
const INDEX = new Set([
  "application/vnd.oci.image.index.v1+json",
  "application/vnd.docker.distribution.manifest.list.v2+json",
]);
const CONFIG = new Set([
  "application/vnd.oci.image.config.v1+json",
  "application/vnd.docker.container.image.v1+json",
]);

export class SparkplugContentError extends Error {}

/** @param {string} reason - 固定脱敏失败原因。 */
function fail(reason) {
  throw new SparkplugContentError("Sparkplug 镜像内容核验失败：" + reason);
}

function sha(bytes) {
  return "sha256:" + createHash("sha256").update(bytes).digest("hex");
}

function isDigest(value) {
  return typeof value === "string" && /^sha256:[0-9a-f]{64}$/u.test(value);
}

function utf8(bytes) {
  try {
    return decoder.decode(bytes);
  } catch {
    fail("归档文本编码无效");
  }
}

function field(bytes) {
  const end = bytes.indexOf(0);
  return utf8(end < 0 ? bytes : bytes.subarray(0, end));
}

function octal(bytes) {
  const value = field(bytes).trim();
  if (!/^[0-7]*$/u.test(value)) fail("归档数字字段无效");
  const result = value === "" ? 0 : Number.parseInt(value, 8);
  if (!Number.isSafeInteger(result)) fail("归档数字超出范围");
  return result;
}

function decimal(value) {
  if (!/^[0-9]+$/u.test(value)) fail("扩展归档数字字段无效");
  const result = Number(value);
  if (!Number.isSafeInteger(result)) fail("扩展归档数字超出范围");
  return result;
}

function normalizedPath(value) {
  let path = value;
  while (path.startsWith("./")) path = path.slice(2);
  if (path === "." || path === "") return "";
  if (path.endsWith("/")) path = path.slice(0, -1);
  if (
    path.length > 4096 ||
    path.includes("\\") ||
    path.split("/").some((part) => part === "" || part === "." || part === "..") ||
    [...path].some((character) => character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127)
  ) {
    fail("归档路径不规范");
  }
  return path;
}

function zero(bytes) {
  return bytes.every((byte) => byte === 0);
}

/** 仅解析有限的 POSIX 扩展记录，不将归档名称作为宿主路径使用。 */
function paxFields(bytes) {
  if (bytes.length > JSON_LIMIT) fail("扩展归档记录超出范围");
  const fields = new Map();
  let offset = 0;
  while (offset < bytes.length) {
    const separator = bytes.indexOf(32, offset);
    if (separator < 0 || separator - offset > 12) fail("扩展归档记录长度无效");
    const length = decimal(utf8(bytes.subarray(offset, separator)));
    const end = offset + length;
    if (end <= separator + 2 || end > bytes.length || bytes[end - 1] !== 10) {
      fail("扩展归档记录边界无效");
    }
    const equals = bytes.indexOf(61, separator + 1);
    if (equals <= separator + 1 || equals >= end - 1) fail("扩展归档记录无效");
    const key = utf8(bytes.subarray(separator + 1, equals));
    if (fields.has(key)) fail("扩展归档记录重复或无效");
    if (
      ![
        "path",
        "linkpath",
        "size",
        "uid",
        "gid",
        "uname",
        "gname",
        "mtime",
        "atime",
        "ctime",
      ].includes(key) &&
      !key.startsWith("SCHILY.xattr.")
    ) {
      fail("归档存在未支持的扩展语义");
    }
    fields.set(
      key,
      key.startsWith("SCHILY.xattr.") ? "" : utf8(bytes.subarray(equals + 1, end - 1)),
    );
    offset = end;
  }
  return fields;
}

/** 固定 OCI 实验的有界 TAR 读取器；只读取内存字节，不执行或解包到文件系统。 */
export function scanSparkplugTar(bytes, visit) {
  if (
    !Buffer.isBuffer(bytes) ||
    bytes.length > SPARKPLUG_ARCHIVE_LIMIT ||
    bytes.length % HEADER_SIZE !== 0
  ) {
    fail("归档长度无效");
  }
  let offset = 0;
  let count = 0;
  let pax = new Map();
  let longPath;
  let longLink = false;
  while (offset + HEADER_SIZE <= bytes.length) {
    const header = bytes.subarray(offset, offset + HEADER_SIZE);
    if (zero(header)) {
      if (
        offset + 2 * HEADER_SIZE > bytes.length ||
        !zero(bytes.subarray(offset)) ||
        pax.size ||
        longPath !== undefined ||
        longLink
      ) {
        fail("归档结束标记或尾部无效");
      }
      return;
    }
    count += 1;
    if (count > FILE_LIMIT) fail("归档条目超出范围");
    let checksum = 0;
    for (let index = 0; index < HEADER_SIZE; index += 1) {
      checksum += index >= 148 && index < 156 ? 32 : header[index];
    }
    if (checksum !== octal(header.subarray(148, 156))) fail("归档头校验和无效");
    const size = octal(header.subarray(124, 136));
    const start = offset + HEADER_SIZE;
    const end = start + size;
    const next = start + Math.ceil(size / HEADER_SIZE) * HEADER_SIZE;
    if (next > bytes.length) fail("归档载荷越界");
    const data = bytes.subarray(start, end);
    const type = header[156] === 0 ? "0" : String.fromCharCode(header[156]);
    offset = next;
    if (type === "x") {
      if (pax.size || longPath !== undefined || longLink) fail("归档扩展记录冲突");
      pax = paxFields(data);
      if (pax.size === 0) fail("归档扩展记录为空");
      continue;
    }
    if (type === "L" || type === "K") {
      if (pax.size || data.length > 4096 || data.length === 0 || data.at(-1) !== 0)
        fail("归档长名称记录无效");
      if (type === "L") {
        if (longPath !== undefined) fail("归档长路径记录重复");
        longPath = field(data);
      } else {
        if (longLink) fail("归档长链接记录重复");
        longLink = true;
      }
      continue;
    }
    if (!["0", "1", "2", "3", "4", "5", "6"].includes(type)) fail("归档存在未支持的条目类型");
    if ((longLink || pax.has("linkpath")) && type !== "1" && type !== "2")
      fail("归档链接扩展语义无效");
    if (pax.has("size") && decimal(pax.get("size")) !== size) fail("扩展归档长度不匹配");
    const prefix = header.subarray(257, 263).equals(Buffer.from("ustar\0"))
      ? field(header.subarray(345, 500))
      : "";
    const name = field(header.subarray(0, 100));
    const path = normalizedPath(
      pax.get("path") ?? longPath ?? (prefix ? prefix + "/" + name : name),
    );
    if ((!path && type !== "5") || (type !== "0" && size !== 0)) fail("归档条目结构无效");
    const uid = pax.has("uid") ? decimal(pax.get("uid")) : octal(header.subarray(108, 116));
    const gid = pax.has("gid") ? decimal(pax.get("gid")) : octal(header.subarray(116, 124));
    const mode = octal(header.subarray(100, 108));
    const extendedAttributes = [...pax.keys()].some((key) => key.startsWith("SCHILY.xattr."));
    visit({ path, type, data, uid, gid, mode, extendedAttributes });
    pax = new Map();
    longPath = undefined;
    longLink = false;
  }
  fail("归档缺少完整结束标记");
}

function readJson(bytes) {
  if (!Buffer.isBuffer(bytes) || bytes.length === 0 || bytes.length > JSON_LIMIT)
    fail("OCI 文档长度无效");
  let parsed;
  try {
    parsed = JSON.parse(utf8(bytes));
  } catch {
    fail("OCI 文档解析失败");
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) fail("OCI 文档结构无效");
  return parsed;
}

function archiveFiles(bytes) {
  const files = new Map();
  scanSparkplugTar(bytes, (entry) => {
    if (entry.type === "5") return;
    if (entry.type !== "0" || entry.extendedAttributes || files.has(entry.path))
      fail("OCI 外层归档条目不唯一或不是普通文件");
    files.set(entry.path, entry.data);
  });
  return files;
}

function readBlob(files, descriptor) {
  if (
    !isDigest(descriptor?.digest) ||
    !Number.isSafeInteger(descriptor.size) ||
    descriptor.size <= 0
  )
    fail("OCI 描述符无效");
  const bytes = files.get("blobs/sha256/" + descriptor.digest.slice(7));
  if (
    !Buffer.isBuffer(bytes) ||
    bytes.length !== descriptor.size ||
    sha(bytes) !== descriptor.digest
  )
    fail("OCI 内容摘要或长度不匹配");
  return bytes;
}

function descriptorEqual(left, right) {
  return (
    left?.digest === right?.digest &&
    left?.mediaType === right?.mediaType &&
    left?.size === right?.size
  );
}

function platformManifest(files, target) {
  let descriptor = target;
  const root = readJson(readBlob(files, target));
  if (
    root.schemaVersion !== 2 ||
    (root.mediaType !== undefined && root.mediaType !== target.mediaType)
  )
    fail("OCI 目标文档类型不匹配");
  if (INDEX.has(target.mediaType)) {
    if (!Array.isArray(root.manifests) || root.manifests.length > 16) fail("OCI 索引结构无效");
    const matches = root.manifests.filter(
      (item) => item?.platform?.os === "linux" && item.platform.architecture === "amd64",
    );
    if (matches.length !== 1) fail("OCI Linux AMD64 平台清单不唯一");
    descriptor = matches[0];
    if (!MANIFEST.has(descriptor.mediaType)) fail("OCI 平台描述符类型无效");
    const manifest = readJson(readBlob(files, descriptor));
    if (
      manifest.schemaVersion !== 2 ||
      (manifest.mediaType !== undefined && manifest.mediaType !== descriptor.mediaType)
    )
      fail("OCI 平台清单结构无效");
    return { descriptor, manifest };
  }
  if (!MANIFEST.has(target.mediaType)) fail("OCI 目标描述符类型无效");
  return { descriptor, manifest: root };
}

function layerBytes(files, descriptor) {
  const bytes = readBlob(files, descriptor);
  try {
    switch (descriptor.mediaType) {
      case "application/vnd.oci.image.layer.v1.tar":
      case "application/vnd.docker.image.rootfs.diff.tar":
        return bytes;
      case "application/vnd.oci.image.layer.v1.tar+gzip":
      case "application/vnd.docker.image.rootfs.diff.tar.gzip":
        return gunzipSync(bytes, { maxOutputLength: SPARKPLUG_ARCHIVE_LIMIT });
      case "application/vnd.oci.image.layer.v1.tar+zstd":
        return zstdDecompressSync(bytes, { maxOutputLength: SPARKPLUG_ARCHIVE_LIMIT });
      default:
        break;
    }
  } catch {
    fail("OCI 文件系统层解码失败");
  }
  fail("OCI 文件系统层类型不支持");
}

function matchesBasePath(path) {
  return (
    path === "opt/hivemq" ||
    path.startsWith("opt/hivemq/") ||
    [".wh.opt", ".wh..wh..opq", "opt/.wh.hivemq", "opt/.wh..wh..opq"].includes(path)
  );
}

/** 仅允许基础层不含 Broker 目录、追加层仅含固定普通文件与其祖先目录。 */
function verifyLayerContents(bytes, index, expected, directories, seen) {
  const paths = new Set();
  scanSparkplugTar(bytes, (entry) => {
    if (index < 5) {
      if (
        matchesBasePath(entry.path) ||
        ((entry.path === "opt" || entry.path === "") &&
          (entry.type !== "5" || entry.extendedAttributes))
      )
        fail("基础层包含 Broker 路径或其祖先存在特殊语义");
      return;
    }
    if (paths.has(entry.path) || entry.extendedAttributes || (entry.mode & 0o7000) !== 0)
      fail("追加层条目重复或存在特殊属性");
    paths.add(entry.path);
    if (entry.type === "5" && directories.has(entry.path)) return;
    const item = expected.get(entry.path);
    if (
      entry.type !== "0" ||
      !item ||
      seen.has(entry.path) ||
      entry.uid !== 10000 ||
      entry.gid !== 10000
    )
      fail("追加层载荷路径、类型或所有者不符合白名单");
    if (entry.data.length !== item.size || sha(entry.data) !== "sha256:" + item.sha256)
      fail("追加层载荷长度或摘要不匹配");
    seen.add(entry.path);
  });
}

/** 将真实 OCI 文件内容与已验收本地镜像和固定载荷绑定；不证明签名、XSD 或运行安全。 */
export function verifySparkplugImageArchive(bytes, base, image, inventory) {
  const identity = verifySparkplugBuildImage(base, image, {
    "containerimage.digest": image.Id,
    "containerimage.descriptor": image.Descriptor,
  });
  if (identity.imageIdKind !== "TARGET_DESCRIPTOR" || identity.addedLayers !== 2)
    fail("本地候选存储模式或层数漂移");
  const files = archiveFiles(bytes);
  if (readJson(files.get("oci-layout")).imageLayoutVersion !== "1.0.0") fail("OCI 布局版本无效");
  const index = readJson(files.get("index.json"));
  if (index.schemaVersion !== 2 || !Array.isArray(index.manifests)) fail("OCI 外层索引无效");
  const targets = index.manifests.filter((item) => descriptorEqual(item, image.Descriptor));
  if (targets.length !== 1) fail("OCI 外层索引未精确绑定已验收目标");
  const { descriptor, manifest } = platformManifest(files, targets[0]);
  if (
    !CONFIG.has(manifest.config?.mediaType) ||
    !Array.isArray(manifest.layers) ||
    manifest.layers.length !== 7
  )
    fail("OCI 配置或文件系统层结构无效");
  const config = readJson(readBlob(files, manifest.config));
  const archivedImage = {
    Id: image.Id,
    Descriptor: image.Descriptor,
    Os: config.os,
    Architecture: config.architecture,
    Config: config.config,
    RootFS: { Type: config.rootfs?.type, Layers: config.rootfs?.diff_ids },
  };
  verifySparkplugBuildImage(base, archivedImage, {
    "containerimage.digest": image.Id,
    "containerimage.descriptor": image.Descriptor,
  });
  if (JSON.stringify(archivedImage.RootFS.Layers) !== JSON.stringify(image.RootFS.Layers))
    fail("OCI 配置与本地 DiffID 不匹配");
  const expected = new Map();
  const directories = new Set([""]);
  for (const item of inventory) {
    const path = "opt/hivemq/" + item.path;
    if (
      normalizedPath(path) !== path ||
      expected.has(path) ||
      !isDigest("sha256:" + item.sha256) ||
      !Number.isSafeInteger(item.size) ||
      item.size <= 0
    )
      fail("固定载荷证据结构无效");
    expected.set(path, item);
    const parts = path.split("/");
    for (let depth = 1; depth < parts.length; depth += 1)
      directories.add(parts.slice(0, depth).join("/"));
  }
  if (expected.size !== 15) fail("固定载荷证据数量无效");
  const seen = new Set();
  let expandedBytes = 0;
  for (const [layerIndex, layer] of manifest.layers.entries()) {
    try {
      const decoded = layerBytes(files, layer);
      expandedBytes += decoded.length;
      if (expandedBytes > EXPANDED_LIMIT) fail("OCI 文件系统总解码长度超出范围");
      if (sha(decoded) !== archivedImage.RootFS.Layers[layerIndex])
        fail("OCI 实际文件系统层 DiffID 不匹配");
      verifyLayerContents(decoded, layerIndex, expected, directories, seen);
    } catch (error) {
      if (!(error instanceof SparkplugContentError)) throw error;
      throw new SparkplugContentError(
        "Sparkplug OCI 第 " + String(layerIndex + 1) + " 层：" + error.message,
      );
    }
  }
  if (seen.size !== expected.size) fail("追加层固定载荷缺失");
  return Object.freeze({
    imageId: image.Id,
    platformManifestDigest: descriptor.digest,
    platformConfigDigest: manifest.config.digest,
    baseLayers: 5,
    addedLayers: 2,
    verifiedFileCount: seen.size,
    verifiedPayloadBytes: inventory.reduce((sum, item) => sum + item.size, 0),
    imageContentVerified: true,
    imageSecurityVerified: false,
    extensionCompatibilityVerified: false,
    startupAdmitted: false,
    brokerStarted: false,
  });
}
