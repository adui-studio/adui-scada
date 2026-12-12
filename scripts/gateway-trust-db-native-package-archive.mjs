import { createHash } from "node:crypto";
import { crc32, inflateRawSync } from "node:zlib";

const archiveLimit = 128 * 1024 * 1024;
const expandedLimit = 256 * 1024 * 1024;
const manifestLimit = 256 * 1024;
const entryLimit = 100000;
const pathLimit = 16 * 1024 * 1024;
const block = 512;
const namePattern = /^(?:@[a-z0-9_.-]+\/)?[a-z0-9_.-]+$/u;
const versionPattern = /^[0-9]+\.[0-9]+\.[0-9]+(?:[-+][a-zA-Z0-9.+-]+)?$/u;
const integrityPattern = /^sha512-[A-Za-z0-9+/]{85}[AQgw]==$/u;
const patchPattern = /^[a-f0-9]{64}$/u;

/** @typedef {{path: string, kind: "file" | "directory", mode: number | null, size: number, sha256: string | null}} InventoryEntry 包原件相对路径记录 */

/** @param {string} reason 固定脱敏原因 @returns {never} 拒绝取证 */
function fail(reason) {
  throw new Error("可信采集原生工具包归档审核失败：" + reason);
}

/** @param {unknown} value 待核对对象 @returns {value is Record<string, unknown>} 普通记录形状 */
function record(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** @param {Buffer|string} value 原始字节或规范记录 */
function sha(value) {
  return createHash("sha256").update(value).digest("hex");
}

/** @param {Buffer} bytes 待核对填充 */
function zero(bytes) {
  return bytes.every((value) => value === 0);
}

/** @param {string} value 待核对路径文本 */
function unsafeText(value) {
  if (value.includes("\\") || value.includes(":")) return true;
  for (let index = 0; index < value.length; index++) {
    const code = value.charCodeAt(index);
    if (code < 32 || code === 127) return true;
  }
  return false;
}

/** @param {Buffer} bytes 原始文本字段 */
function text(bytes) {
  const value = bytes.toString("utf8");
  if (!Buffer.from(value).equals(bytes)) fail("文本编码");
  return value;
}

/** @param {Buffer} bytes 固定长度字段 */
function field(bytes) {
  const end = bytes.indexOf(0);
  if (end >= 0 && !zero(bytes.subarray(end))) fail("TAR 字段填充");
  return text(bytes.subarray(0, end < 0 ? bytes.length : end));
}

/** @param {Buffer} bytes 八进制数值字段 */
function octal(bytes) {
  const value = bytes.toString("latin1").replaceAll("\0", " ").trim();
  if (!/^[0-7]+$/u.test(value)) fail("TAR 数值字段");
  const number = Number.parseInt(value, 8);
  if (!Number.isSafeInteger(number)) fail("TAR 数值范围");
  return number;
}

/** 单个无扩展头 gzip 成员；核对原始 DEFLATE 消费、CRC32 和 ISIZE。
 * @param {Buffer} bytes 已核对固定 SHA-512 的独立副本
 */
function unpack(bytes) {
  if (bytes.length < 20 || bytes[0] !== 31 || bytes[1] !== 139 || bytes[2] !== 8 || bytes[3] !== 0)
    fail("gzip 头或扩展不支持");
  const compressed = bytes.subarray(10, bytes.length - 8);
  /** @type {unknown} 原生解压返回形状 */
  let result;
  try {
    result = inflateRawSync(compressed, { info: true, maxOutputLength: expandedLimit });
  } catch {
    fail("gzip 解压失败或超限");
  }
  if (
    !record(result) ||
    !Buffer.isBuffer(result.buffer) ||
    !record(result.engine) ||
    result.engine.bytesWritten !== compressed.length
  )
    fail("gzip 成员边界");
  const raw = result.buffer;
  if (
    raw.length > expandedLimit ||
    raw.length !== bytes.readUInt32LE(bytes.length - 4) ||
    crc32(raw) !== bytes.readUInt32LE(bytes.length - 8)
  )
    fail("gzip 尾部完整性");
  return raw;
}

/** 仅接受 package 根下的规范 USTAR 普通目录和文件，不复用 OCI 层语义。
 * @param {Buffer} raw 已核对完整性的解压原文
 * @param {string} name 固定锁包名称
 * @param {string} version 固定锁包版本
 */
function inventory(raw, name, version) {
  if (raw.length < 2 * block || raw.length % block !== 0) fail("TAR 字节范围");
  /** @type {Map<string, InventoryEntry>} 规范清单及隐式祖先目录 */
  const entries = new Map();
  let paths = 0;
  let headers = 0;
  let rootSeen = false;
  let ended = false;
  let manifestSeen = false;

  /** @param {InventoryEntry} entry 已验证条目 */
  function add(entry) {
    if (entries.size >= entryLimit || (paths += Buffer.byteLength(entry.path)) > pathLimit)
      fail("TAR 清单预算");
    entries.set(entry.path, entry);
  }

  let offset = 0;
  while (offset + block <= raw.length) {
    const header = raw.subarray(offset, offset + block);
    if (zero(header)) {
      if (raw.length - offset < 2 * block || !zero(raw.subarray(offset))) fail("TAR 结束标记");
      ended = true;
      break;
    }
    if (++headers > entryLimit) fail("TAR 条目预算");
    let checksum = 0;
    for (let index = 0; index < block; index++)
      checksum += index >= 148 && index < 156 ? 32 : header[index];
    if (checksum !== octal(header.subarray(148, 156))) fail("TAR 校验和");
    if (
      !header.subarray(257, 263).equals(Buffer.from("ustar\0")) ||
      field(header.subarray(263, 265)) !== "00" ||
      !zero(header.subarray(157, 257)) ||
      !zero(header.subarray(500, 512))
    )
      fail("TAR 格式或链接不支持");
    const type = header[156];
    const directory = type === 53;
    if (!directory && type !== 0 && type !== 48) fail("TAR 条目类型不支持");
    const mode = octal(header.subarray(100, 108));
    const size = octal(header.subarray(124, 136));
    if (mode > 0o777 || (directory && size !== 0)) fail("TAR 权限或目录大小");
    const prefix = field(header.subarray(345, 500));
    const filename = field(header.subarray(0, 100));
    if (!filename) fail("TAR 包根或路径");
    let path = prefix ? prefix + "/" + filename : filename;
    if (directory && path.endsWith("/")) path = path.slice(0, -1);
    const start = offset + block;
    const end = start + size;
    offset = start + Math.ceil(size / block) * block;
    if (!Number.isSafeInteger(offset) || offset > raw.length || !zero(raw.subarray(end, offset)))
      fail("TAR 数据边界");
    if (directory && path === "package") {
      if (rootSeen) fail("TAR 重复包根");
      rootSeen = true;
      continue;
    }
    if (!path.startsWith("package/") || unsafeText(path)) fail("TAR 包根或路径");
    path = path.slice(8);
    const parts = path.split("/");
    if (
      parts.length > 128 ||
      parts.some(
        (part) =>
          !part ||
          part === "." ||
          part === ".." ||
          part === "node_modules" ||
          part.startsWith(".wh."),
      )
    )
      fail("TAR 非规范或不支持路径");
    let parent = "";
    for (const part of parts.slice(0, -1)) {
      parent = parent ? parent + "/" + part : part;
      const previous = entries.get(parent);
      if (previous?.kind === "file") fail("TAR 文件祖先冲突");
      if (!previous) add({ path: parent, kind: "directory", mode: null, size: 0, sha256: null });
    }
    const previous = entries.get(path);
    if (previous && (!directory || previous.kind !== "directory" || previous.mode !== null))
      fail("TAR 重复路径或类型冲突");
    const payload = raw.subarray(start, end);
    /** @type {InventoryEntry} 当前原件条目 */
    const entry = {
      path,
      kind: directory ? "directory" : "file",
      mode,
      size,
      sha256: directory ? null : sha(payload),
    };
    if (previous) entries.set(path, entry);
    else add(entry);
    if (path === "package.json") {
      if (directory || size === 0 || size > manifestLimit) fail("包清单大小或类型");
      const source = text(payload);
      /** @type {unknown} 独立原件包清单 */
      let manifest;
      try {
        manifest = JSON.parse(source);
      } catch {
        fail("包清单 JSON 格式");
      }
      if (!record(manifest) || manifest.name !== name || manifest.version !== version)
        fail("包清单名称或版本");
      manifestSeen = true;
    }
  }
  if (!ended || !manifestSeen) fail("TAR 结束标记或包清单缺失");
  return Object.freeze(
    [...entries.values()]
      .sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))
      .map((entry) => Object.freeze(entry)),
  );
}

/** 只证明独立原件与调用方已固定的锁记录匹配；不负责取得或认证锁与归档来源。
 * @param {unknown} raw 独立包原始压缩字节
 * @param {unknown} expected 独立绑定锁图的名称、版本、integrity 与 patchHash
 */
export function reviewNativeToolPackageArchive(raw, expected) {
  if (
    !record(expected) ||
    typeof expected.name !== "string" ||
    expected.name.length > 214 ||
    !namePattern.test(expected.name) ||
    unsafeText(expected.name) ||
    expected.name.split("/").some((part) => part === "." || part === "..") ||
    typeof expected.version !== "string" ||
    !versionPattern.test(expected.version) ||
    expected.version.length > 128 ||
    unsafeText(expected.version) ||
    typeof expected.integrity !== "string" ||
    !integrityPattern.test(expected.integrity) ||
    !(
      expected.patchHash === null ||
      (typeof expected.patchHash === "string" &&
        expected.patchHash.length === 64 &&
        patchPattern.test(expected.patchHash))
    )
  )
    fail("固定锁包身份");
  if (
    !Buffer.isBuffer(raw) ||
    raw.buffer instanceof SharedArrayBuffer ||
    raw.length === 0 ||
    raw.length > archiveLimit
  )
    fail("包原件字节预算或类型");
  const bytes = Buffer.from(raw);
  const { name, version, integrity, patchHash } = expected;
  if ("sha512-" + createHash("sha512").update(bytes).digest("base64") !== integrity)
    fail("固定锁 SHA-512 不匹配");
  const expanded = unpack(bytes);
  const entries = inventory(expanded, name, version);
  return Object.freeze({
    status: "GATEWAY_TRUST_NATIVE_TOOL_PACKAGE_ORIGINAL_REVIEWED",
    name,
    version,
    integrity,
    patchHash,
    archiveBytes: bytes.length,
    archiveSha256: sha(bytes),
    expandedBytes: expanded.length,
    fileCount: entries.filter((entry) => entry.kind === "file").length,
    inventorySha256: sha(JSON.stringify(entries)),
    entries,
    packageArchiveIntegrityMatched: true,
    packageArchiveInventoryReviewed: true,
    sourceAuthenticated: false,
    packageFilesVerified: false,
    patchAppliedVerified: false,
    actualInstallationRosterVerified: false,
    actualDependencyGraphVerified: false,
    dependencyClosureVerified: false,
    auxiliaryContentsVerified: false,
    imageContentVerified: false,
    imageSecurityVerified: false,
    toolImageApproved: false,
    startupAdmitted: false,
    baselineCatalogVerified: false,
    baselineAclVerified: false,
    planAdmitted: false,
    databaseAdmissionPassed: false,
    databaseWriteAdmitted: false,
    productionAdmitted: false,
  });
}
