import { Buffer } from "node:buffer";
import { createHash } from "node:crypto";

export class SparkplugLayoutError extends Error {}

function reject() {
  throw new SparkplugLayoutError("Sparkplug ZIP 目录结构不符合固定审核范围");
}

function nameOf(bytes) {
  if (bytes.length === 0 || bytes.length > 512) reject();
  for (const byte of bytes) {
    if (byte < 32 || byte > 126) reject();
  }
  const name = bytes.toString("ascii");
  const key = name.endsWith("/") ? name.slice(0, -1) : name;
  for (const part of key.split("/")) {
    if (
      !part ||
      part === "." ||
      part === ".." ||
      part.trim() !== part ||
      part.endsWith(".") ||
      /[<>:"|?*\\]/u.test(part) ||
      /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/iu.test(part)
    )
      reject();
  }
  return name;
}

/** 只读固定 ZIP 的中央目录及对应本地头，不解压数据，也不作为通用解包器。 */
export function inspectSparkplugZipDirectory(bytes) {
  if (!Buffer.isBuffer(bytes) || bytes.length < 22 || bytes.length > 128 * 1024 * 1024) reject();
  // 固定 Gradle 发行包仅接受无归档注释的单卷非 ZIP64 结构。
  const end = bytes.length - 22;
  if (
    bytes.readUInt32LE(end) !== 0x06054b50 ||
    bytes.readUInt16LE(end + 4) !== 0 ||
    bytes.readUInt16LE(end + 6) !== 0 ||
    bytes.readUInt16LE(end + 20) !== 0
  )
    reject();
  const count = bytes.readUInt16LE(end + 10);
  const size = bytes.readUInt32LE(end + 12);
  const start = bytes.readUInt32LE(end + 16);
  if (
    count === 0 ||
    count > 4096 ||
    bytes.readUInt16LE(end + 8) !== count ||
    size > 4 * 1024 * 1024 ||
    start + size !== end
  )
    reject();
  let offset = start;
  let expanded = 0;
  const entries = [];
  const paths = new Map();
  const ranges = [];
  for (let index = 0; index < count; index += 1) {
    if (offset + 46 > end || bytes.readUInt32LE(offset) !== 0x02014b50) reject();
    const flags = bytes.readUInt16LE(offset + 8);
    const method = bytes.readUInt16LE(offset + 10);
    const compressed = bytes.readUInt32LE(offset + 20);
    const length = bytes.readUInt32LE(offset + 24);
    const nameLength = bytes.readUInt16LE(offset + 28);
    const next =
      offset + 46 + nameLength + bytes.readUInt16LE(offset + 30) + bytes.readUInt16LE(offset + 32);
    const mode = (bytes.readUInt32LE(offset + 38) >>> 16) & 0o170000;
    const local = bytes.readUInt32LE(offset + 42);
    if (
      next > end ||
      bytes.readUInt16LE(offset + 34) !== 0 ||
      (flags & ~0x080e) !== 0 ||
      (method !== 0 && method !== 8) ||
      (method === 0 && compressed !== length) ||
      local + 30 > start ||
      bytes.readUInt32LE(local) !== 0x04034b50
    )
      reject();
    const name = nameOf(bytes.subarray(offset + 46, offset + 46 + nameLength));
    const directory = name.endsWith("/");
    const key = (directory ? name.slice(0, -1) : name).toLowerCase();
    if (
      paths.has(key) ||
      (mode !== 0 && mode !== (directory ? 0o040000 : 0o100000)) ||
      (directory && length !== 0)
    )
      reject();
    const localNameLength = bytes.readUInt16LE(local + 26);
    const data = local + 30 + localNameLength + bytes.readUInt16LE(local + 28);
    if (
      data + compressed > start ||
      localNameLength !== nameLength ||
      bytes.readUInt16LE(local + 6) !== flags ||
      bytes.readUInt16LE(local + 8) !== method ||
      !bytes
        .subarray(local + 30, local + 30 + localNameLength)
        .equals(bytes.subarray(offset + 46, offset + 46 + nameLength))
    )
      reject();
    if (
      (flags & 8) === 0 &&
      (bytes.readUInt32LE(local + 14) !== bytes.readUInt32LE(offset + 16) ||
        bytes.readUInt32LE(local + 18) !== compressed ||
        bytes.readUInt32LE(local + 22) !== length)
    )
      reject();
    expanded += length;
    if (expanded > 512 * 1024 * 1024) reject();
    paths.set(key, directory);
    ranges.push({ local, end: data + compressed });
    entries.push(Object.freeze({ name, directory, size: length, compressedSize: compressed }));
    offset = next;
  }
  if (offset !== end) reject();
  ranges.sort((a, b) => a.local - b.local);
  for (let index = 1; index < ranges.length; index += 1) {
    if (ranges[index].local < ranges[index - 1].end) reject();
  }
  for (const key of paths.keys()) {
    const parts = key.split("/");
    for (let depth = 1; depth < parts.length; depth += 1) {
      if (paths.get(parts.slice(0, depth).join("/")) === false) reject();
    }
  }
  return Object.freeze(entries);
}

function requireFiles(entries, names) {
  const files = new Set(
    entries.filter((entry) => !entry.directory && entry.size > 0).map((entry) => entry.name),
  );
  if (names.some((name) => !files.has(name)))
    throw new SparkplugLayoutError("Sparkplug 固定发行包关键文件缺失");
}

/** 仅按固定上游构建布局记录公开发行包的关键路径，示例扩展及凭据不得进入最终镜像。 */
export function reviewSparkplugArchiveLayout(broker, rbac) {
  const root = "hivemq-ce-2026.5/";
  requireFiles(
    broker,
    [
      "bin/hivemq.jar",
      "conf/config.xml",
      "conf/config.xsd",
      "bin/run.sh",
      "sbom/bom.json",
      "sbom/bom.xml",
      "third-party-licenses/NOTICE",
      "extensions/hivemq-allow-all-extension/hivemq-extension.xml",
    ].map((name) => root + name),
  );
  if (broker.some((entry) => !entry.name.startsWith(root)))
    throw new SparkplugLayoutError("Sparkplug Broker 归档根目录不一致");
  const descriptors = rbac.filter(
    (entry) => !entry.directory && entry.name.endsWith("hivemq-extension.xml"),
  );
  if (descriptors.length !== 1) throw new SparkplugLayoutError("Sparkplug RBAC 扩展描述符不唯一");
  const extensionRoot = descriptors[0].name.slice(0, -"hivemq-extension.xml".length);
  if (
    !/^(?:hivemq-file-rbac-extension(?:-4\.6\.20)?\/)?$/u.test(extensionRoot) ||
    rbac.some((entry) => !entry.name.startsWith(extensionRoot))
  )
    throw new SparkplugLayoutError("Sparkplug RBAC 归档根目录不一致");
  requireFiles(
    rbac,
    [
      "hivemq-extension.xml",
      "hivemq-file-rbac-extension-4.6.20.jar",
      "conf/config.xml",
      "conf/credentials.xml",
      "LICENSE",
    ].map((name) => extensionRoot + name),
  );
  const inventory = (entries) =>
    Object.freeze({
      entryCount: entries.length,
      directorySha256: createHash("sha256").update(JSON.stringify(entries)).digest("hex"),
      jarPaths: Object.freeze(
        entries
          .filter((entry) => !entry.directory && entry.name.endsWith(".jar"))
          .map((entry) => entry.name),
      ),
    });
  return Object.freeze({
    broker: inventory(broker),
    rbac: inventory(rbac),
    extensionRoot,
    brokerSbomPaths: Object.freeze([root + "sbom/bom.json", root + "sbom/bom.xml"]),
    defaultAllowAllMustBeExcluded: true,
    exampleCredentialsMustBeExcluded: true,
    archiveLayoutReviewed: true,
    archiveContentsExtracted: false,
    imageSecurityVerified: false,
    extensionCompatibilityVerified: false,
    startupAdmitted: false,
    brokerStarted: false,
  });
}
