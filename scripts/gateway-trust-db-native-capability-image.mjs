import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { gunzipSync } from "node:zlib";

export const capabilitySourceSha256 =
  "03891c38578423412323a0dbdda9ba07eb60fef696f17c332471509557fd1eda";
export const capabilityRecipeBlob = "05b1e958d0d8c62c3c24f44beb2da76acf547c71";
const sourceBlob = "e46f72e4e920b0ff3d44693ad3584ee47f8d1f60";
export const capabilityV3SourceSha256 =
  "12aac96f07c82a3dbeb9fd903f221c92521670c7d89dba9129b0627e80eb613b";
const v3SourceBlob = "d4655322c7ed2f81b742ebb2afbb34225d4d7f69";
const v3RecipeBlob = "cb7c088e7f9bff206003c567392d881b147e42e0";
const maxLayer = 8 * 1024 * 1024;
export const capabilityArchiveLimit = 24 * 1024 * 1024;
const manifestType = "application/vnd.oci.image.manifest.v1+json";
const indexType = "application/vnd.oci.image.index.v1+json";
const manifestTypes = [manifestType, "application/vnd.docker.distribution.manifest.v2+json"];
const indexTypes = [indexType, "application/vnd.docker.distribution.manifest.list.v2+json"];
const configTypes = [
  "application/vnd.oci.image.config.v1+json",
  "application/vnd.docker.container.image.v1+json",
];
const rawLayer = "application/vnd.oci.image.layer.v1.tar";
const compressedLayers = [rawLayer + "+gzip", "application/vnd.docker.image.rootfs.diff.tar.gzip"];
const digestPattern = /^sha256:[0-9a-f]{64}$/u;
const labels = {
  "org.adui.scada.scope": "gateway-trust-native-capability",
  "org.adui.scada.source.sha256": capabilitySourceSha256,
};
const v3Labels = {
  "org.adui.scada.scope": "gateway-trust-native-capability-v3",
  "org.adui.scada.source.sha256": capabilityV3SourceSha256,
};

/** @type {WeakMap<Error, string>} 仅登记审核器自身签发的固定拒绝阶段。 */
const imageFailures = new WeakMap();

/** @param {string} stage 固定内部审核阶段 @returns {never} 固定拒绝。 */
function rejectImage(stage) {
  const error = new Error("可信采集原生能力镜像审核失败：" + stage);
  imageFailures.set(error, stage);
  throw error;
}

/** 只读取本模块签发的阶段，不信任外部异常正文。 */
export function gatewayTrustCapabilityImageFailure(error) {
  return error instanceof Error ? imageFailures.get(error) : undefined;
}

function requireMatch(condition, stage) {
  if (!condition) rejectImage(stage);
}

function sha(bytes) {
  return "sha256:" + createHash("sha256").update(bytes).digest("hex");
}

function gitBlob(bytes) {
  return createHash("sha1").update(`blob ${bytes.length}\0`).update(bytes).digest("hex");
}

/** 固定构建材料必须精确匹配已提交并验收的原始字节。 */
export function reviewGatewayTrustCapabilityMaterials(source, recipe) {
  requireMatch(
    Buffer.isBuffer(source) &&
      source.length <= 65536 &&
      sha(source) === "sha256:" + capabilitySourceSha256 &&
      gitBlob(source) === sourceBlob,
    "固定源码",
  );
  requireMatch(
    Buffer.isBuffer(recipe) && recipe.length <= 16384 && gitBlob(recipe) === capabilityRecipeBlob,
    "固定构建配方",
  );
  return Object.freeze({
    sourceSha256: sha(source),
    recipeSha256: sha(recipe),
    sourceBlob,
    recipeBlob: capabilityRecipeBlob,
  });
}

/** 新代次单独绑定固定材料，不能采用旧版源码或配方。 */
export function reviewGatewayTrustCapabilityV3Materials(source, recipe) {
  requireMatch(
    Buffer.isBuffer(source) &&
      source.length <= 65536 &&
      sha(source) === "sha256:" + capabilityV3SourceSha256 &&
      gitBlob(source) === v3SourceBlob,
    "V3 固定源码",
  );
  requireMatch(
    Buffer.isBuffer(recipe) &&
      recipe.length <= 16384 &&
      gitBlob(recipe) === v3RecipeBlob &&
      sha(recipe) === "sha256:a37d65d929c9192adb63602bde948be7805ab1a0510fa5fab9e8b016e173a828",
    "V3 固定构建配方",
  );
  return Object.freeze({
    sourceSha256: sha(source),
    recipeSha256: sha(recipe),
    sourceBlob: v3SourceBlob,
    recipeBlob: v3RecipeBlob,
  });
}

function json(bytes) {
  requireMatch(
    Buffer.isBuffer(bytes) && bytes.length > 0 && bytes.length <= 1024 * 1024,
    "元数据字节范围",
  );
  const text = bytes.toString("utf8");
  requireMatch(Buffer.from(text).equals(bytes), "元数据编码");
  try {
    return JSON.parse(text);
  } catch {
    rejectImage("元数据格式");
  }
}

function descriptor(item, types) {
  return (
    item &&
    types.includes(item.mediaType) &&
    typeof item.digest === "string" &&
    digestPattern.test(item.digest) &&
    Number.isSafeInteger(item.size) &&
    item.size > 0 &&
    !Object.hasOwn(item, "urls") &&
    !Object.hasOwn(item, "data")
  );
}

function same(left, right) {
  return (
    left?.digest === right.digest && left.mediaType === right.mediaType && left.size === right.size
  );
}

const emptyList = (value) => value == null || (Array.isArray(value) && value.length === 0);
const emptyMap = (value) =>
  value == null ||
  (typeof value === "object" && !Array.isArray(value) && Object.keys(value).length === 0);

function configuration(config, expectedLabels) {
  requireMatch(
    config?.User === "999:999" &&
      isDeepStrictEqual(config.Entrypoint, ["/capability-selftest"]) &&
      emptyList(config.Cmd) &&
      emptyList(config.OnBuild) &&
      emptyMap(config.Volumes) &&
      emptyMap(config.ExposedPorts) &&
      emptyList(config.Shell) &&
      (config.Healthcheck == null || isDeepStrictEqual(config.Healthcheck, { Test: ["NONE"] })) &&
      (config.WorkingDir == null || config.WorkingDir === "" || config.WorkingDir === "/") &&
      (config.StopSignal == null || config.StopSignal === "") &&
      isDeepStrictEqual(config.Labels, expectedLabels),
    "固定非执行配置",
  );
  requireMatch(
    emptyList(config.Env) ||
      isDeepStrictEqual(config.Env, [
        "PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin",
      ]),
    "环境白名单",
  );
  // 两处调用均已核验 Linux AMD64；固定 exec 入口和空 CMD 不使用 Windows 命令行转义语义。
  requireMatch(
    config.ArgsEscaped === undefined || typeof config.ArgsEscaped === "boolean",
    "参数转义属性类型",
  );
  for (const key of [
    "Tty",
    "OpenStdin",
    "StdinOnce",
    "AttachStdin",
    "AttachStdout",
    "AttachStderr",
  ])
    requireMatch(config[key] == null || config[key] === false, "入口运行属性");
  return { env: config.Env ?? [], argsEscaped: config.ArgsEscaped ?? false };
}

/** 只审核构建回执，尚未取得实际归档或 ELF。 */
export function reviewGatewayTrustCapabilityReceipt(metadataRaw, inspectRaw, iid) {
  return reviewReceipt(metadataRaw, inspectRaw, iid, labels);
}

/** 仅接受 V3 固定标签和原始构建身份，不放宽旧版审核。 */
export function reviewGatewayTrustCapabilityV3Receipt(metadataRaw, inspectRaw, iid) {
  return reviewReceipt(metadataRaw, inspectRaw, iid, v3Labels);
}

function reviewReceipt(metadataRaw, inspectRaw, iid, expectedLabels) {
  const metadata = json(metadataRaw);
  const inspect = json(inspectRaw);
  const target = metadata?.["containerimage.descriptor"];
  requireMatch(
    descriptor(target, [...manifestTypes, ...indexTypes]) &&
      target.digest === metadata["containerimage.digest"],
    "构建目标描述符",
  );
  const configDigest = metadata["containerimage.config.digest"];
  const legacy = inspect?.Descriptor == null;
  requireMatch(
    typeof iid === "string" &&
      digestPattern.test(iid) &&
      inspect?.Id === iid &&
      (legacy
        ? manifestTypes.includes(target.mediaType) && configDigest === iid
        : descriptor(inspect.Descriptor, [...manifestTypes, ...indexTypes]) &&
          same(inspect.Descriptor, target) &&
          iid === target.digest),
    "本机镜像身份",
  );
  requireMatch(
    configDigest === undefined
      ? !legacy
      : typeof configDigest === "string" && digestPattern.test(configDigest),
    "构建配置摘要",
  );
  requireMatch(
    inspect.Os === "linux" &&
      inspect.Architecture === "amd64" &&
      !inspect.Variant &&
      inspect.RootFS?.Type === "layers" &&
      Array.isArray(inspect.RootFS.Layers) &&
      inspect.RootFS.Layers.length === 2 &&
      inspect.RootFS.Layers.every((id) => typeof id === "string" && digestPattern.test(id)) &&
      new Set(inspect.RootFS.Layers).size === 2,
    "固定平台及双层身份",
  );
  configuration(inspect.Config, expectedLabels);
  return Object.freeze({
    imageId: iid,
    imageIdKind: legacy ? "CONFIG_DIGEST" : "TARGET_DESCRIPTOR",
    targetDigest: target.digest,
    reportedConfigDigest: configDigest ?? null,
    diffIds: Object.freeze(inspect.RootFS.Layers.slice()),
    metadataSha256: sha(metadataRaw),
    inspectSha256: sha(inspectRaw),
    archivePayloadVerified: false,
    sourceAuthenticated: false,
    fixedImageVerified: false,
    productionAdmitted: false,
  });
}

function zero(bytes) {
  return bytes.every((byte) => byte === 0);
}
function field(bytes) {
  const end = bytes.indexOf(0);
  requireMatch(end === -1 || zero(bytes.subarray(end)), "归档字段填充");
  return bytes.subarray(0, end === -1 ? bytes.length : end).toString("latin1");
}
function octal(bytes) {
  const value = bytes.toString("latin1").replaceAll("\0", " ").trim();
  requireMatch(/^[0-7]+$/u.test(value), "归档数值字段");
  const number = Number.parseInt(value, 8);
  requireMatch(Number.isSafeInteger(number), "归档数值范围");
  return number;
}

/** 只支持固定小镜像的 USTAR 普通条目及时间 PAX；不实现通用解包、链接或覆盖。 */
function tar(bytes, limit) {
  requireMatch(
    Buffer.isBuffer(bytes) &&
      !(bytes.buffer instanceof SharedArrayBuffer) &&
      bytes.length >= 1024 &&
      bytes.length <= limit &&
      bytes.length % 512 === 0,
    "归档字节范围",
  );
  const entries = new Map();
  let pax = false;
  let headers = 0;
  for (let offset = 0; offset < bytes.length;) {
    const header = bytes.subarray(offset, offset + 512);
    if (zero(header)) {
      requireMatch(
        !pax && bytes.length - offset >= 1024 && zero(bytes.subarray(offset)),
        "归档结束标记",
      );
      return entries;
    }
    requireMatch(++headers <= 64, "归档条目预算");
    let sum = 0;
    for (let index = 0; index < 512; index++)
      sum += index >= 148 && index < 156 ? 32 : header[index];
    requireMatch(
      sum === octal(header.subarray(148, 156)) &&
        field(header.subarray(257, 263)) === "ustar" &&
        field(header.subarray(263, 265)) === "00" &&
        zero(header.subarray(157, 257)) &&
        zero(header.subarray(345, 512)),
      "归档头或扩展",
    );
    for (const device of [header.subarray(329, 337), header.subarray(337, 345)])
      requireMatch(zero(device) || octal(device) === 0, "归档设备字段");
    const size = octal(header.subarray(124, 136));
    const mode = octal(header.subarray(100, 108));
    const uid = octal(header.subarray(108, 116));
    const gid = octal(header.subarray(116, 124));
    const type = header[156];
    let name = field(header.subarray(0, 100));
    if (name.startsWith("./")) name = name.slice(2);
    if (type === 53 && name.endsWith("/")) name = name.slice(0, -1);
    if (type === 53 && name === ".") name = "";
    const start = offset + 512;
    const end = start + size;
    offset = start + Math.ceil(size / 512) * 512;
    requireMatch(
      Number.isSafeInteger(offset) && offset <= bytes.length && zero(bytes.subarray(end, offset)),
      "归档数据边界",
    );
    const payload = bytes.subarray(start, end);
    if (type === 120) {
      requireMatch(!pax && size > 0 && size <= 4096, "归档时间扩展");
      for (let cursor = 0; cursor < payload.length;) {
        const space = payload.indexOf(32, cursor);
        const length = payload.subarray(cursor, space).toString("latin1");
        requireMatch(space > cursor && /^[1-9][0-9]{0,3}$/u.test(length), "归档时间扩展长度");
        const stop = cursor + Number(length);
        requireMatch(
          stop > space + 2 &&
            stop <= payload.length &&
            /^(?:mtime|atime|ctime)=-?[0-9]{1,20}(?:\.[0-9]{1,20})?\n$/u.test(
              payload.subarray(space + 1, stop).toString("latin1"),
            ),
          "归档时间扩展字段",
        );
        cursor = stop;
      }
      pax = true;
      continue;
    }
    pax = false;
    requireMatch(
      !entries.has(name) &&
        ((type === 53 && size === 0) || ((type === 0 || type === 48) && size > 0)),
      "归档普通条目或重复路径",
    );
    entries.set(name, { directory: type === 53, bytes: payload, mode, uid, gid });
  }
  rejectImage("归档结束标记");
}

/** 仅核验 ELF64 AMD64 静态执行结构，不执行二进制或认证来源。 */
export function reviewGatewayTrustCapabilityElf(bytes) {
  requireMatch(
    Buffer.isBuffer(bytes) &&
      bytes.length >= 64 &&
      bytes.length <= maxLayer &&
      bytes.subarray(0, 7).equals(Buffer.from([127, 69, 76, 70, 2, 1, 1])) &&
      bytes.readUInt16LE(16) === 2 &&
      bytes.readUInt16LE(18) === 62 &&
      bytes.readUInt32LE(20) === 1 &&
      bytes.readUInt32LE(48) === 0 &&
      bytes.readUInt16LE(52) === 64 &&
      bytes.readUInt16LE(54) === 56,
    "静态 ELF 头",
  );
  const offset = bytes.readBigUInt64LE(32);
  const count = bytes.readUInt16LE(56);
  requireMatch(
    offset >= 64n &&
      count > 0 &&
      count <= 64 &&
      offset + BigInt(count * 56) <= BigInt(bytes.length),
    "ELF 程序头范围",
  );
  const entry = bytes.readBigUInt64LE(24);
  let executable = false;
  let stack = 0;
  for (let index = 0; index < count; index++) {
    const at = Number(offset) + index * 56;
    const type = bytes.readUInt32LE(at);
    const flags = bytes.readUInt32LE(at + 4);
    const fileOffset = bytes.readBigUInt64LE(at + 8);
    const address = bytes.readBigUInt64LE(at + 16);
    const fileSize = bytes.readBigUInt64LE(at + 32);
    const memorySize = bytes.readBigUInt64LE(at + 40);
    requireMatch(
      type !== 2 && type !== 3 && fileOffset + fileSize <= BigInt(bytes.length),
      "ELF 动态依赖或文件范围",
    );
    if (type === 1) {
      requireMatch(memorySize >= fileSize && (flags & 3) !== 3, "ELF 加载权限或长度");
      if ((flags & 1) !== 0 && entry >= address && entry < address + fileSize) executable = true;
    }
    if (type === 0x6474e551) {
      requireMatch((flags & 1) === 0, "ELF 可执行栈");
      stack++;
    }
  }
  requireMatch(executable && stack === 1, "ELF 入口或栈证据");
  return sha(bytes);
}

/** 同次绑定 OCI 原始描述符、双层 DiffID 与唯一两份静态载荷。 */
export function reviewGatewayTrustCapabilityArchive(archive, metadataRaw, inspectRaw, iid) {
  return reviewArchive(archive, metadataRaw, inspectRaw, iid, labels);
}

/** 新代次归档仍使用相同的双层、原始描述符、ELF 和权限门禁。 */
export function reviewGatewayTrustCapabilityV3Archive(archive, metadataRaw, inspectRaw, iid) {
  return reviewArchive(archive, metadataRaw, inspectRaw, iid, v3Labels);
}

function reviewArchive(archive, metadataRaw, inspectRaw, iid, expectedLabels) {
  const receipt = reviewReceipt(metadataRaw, inspectRaw, iid, expectedLabels);
  const metadata = json(metadataRaw);
  const outer = tar(archive, capabilityArchiveLimit);
  const used = new Set();
  for (const [name, entry] of outer)
    requireMatch(
      entry.directory
        ? ["", "blobs", "blobs/sha256"].includes(name)
        : ["oci-layout", "index.json", "manifest.json", "repositories"].includes(name) ||
            /^blobs\/sha256\/[0-9a-f]{64}$/u.test(name),
      "外层归档名册",
    );
  const layout = json(outer.get("oci-layout")?.bytes);
  const index = json(outer.get("index.json")?.bytes);
  const target = metadata["containerimage.descriptor"];
  requireMatch(
    layout?.imageLayoutVersion === "1.0.0" &&
      index?.schemaVersion === 2 &&
      !Object.hasOwn(index, "subject") &&
      (index.mediaType === undefined || index.mediaType === indexType) &&
      Array.isArray(index.manifests) &&
      index.manifests.length === 1 &&
      descriptor(index.manifests[0], [...manifestTypes, ...indexTypes]) &&
      same(index.manifests[0], target),
    "外层 OCI 绑定",
  );
  function blob(item, types) {
    requireMatch(descriptor(item, types), "归档描述符");
    const name = "blobs/sha256/" + item.digest.slice(7);
    const entry = outer.get(name);
    requireMatch(
      entry &&
        !entry.directory &&
        entry.bytes.length === item.size &&
        sha(entry.bytes) === item.digest,
      "归档 Blob 摘要或长度",
    );
    used.add(name);
    return entry.bytes;
  }
  const targetRaw = blob(target, [...manifestTypes, ...indexTypes]);
  const targetValue = json(targetRaw);
  requireMatch(
    targetValue?.schemaVersion === 2 &&
      targetValue.mediaType === target.mediaType &&
      !Object.hasOwn(targetValue, "subject"),
    "目标类型",
  );
  let platform = target;
  if (indexTypes.includes(target.mediaType)) {
    requireMatch(
      Array.isArray(targetValue.manifests) && targetValue.manifests.length === 1,
      "唯一平台清单",
    );
    platform = targetValue.manifests[0];
    requireMatch(
      platform?.platform?.os === "linux" &&
        platform.platform.architecture === "amd64" &&
        !platform.platform.variant,
      "平台清单身份",
    );
  }
  const manifest = json(platform === target ? targetRaw : blob(platform, manifestTypes));
  requireMatch(
    manifest?.schemaVersion === 2 &&
      manifest.mediaType === platform.mediaType &&
      !Object.hasOwn(manifest, "subject") &&
      !Object.hasOwn(manifest, "artifactType") &&
      Array.isArray(manifest.layers) &&
      manifest.layers.length === 2,
    "固定双层清单",
  );
  const config = json(blob(manifest.config, configTypes));
  requireMatch(
    config?.os === "linux" &&
      config.architecture === "amd64" &&
      !config.variant &&
      config.rootfs?.type === "layers" &&
      isDeepStrictEqual(config.rootfs.diff_ids, receipt.diffIds) &&
      (receipt.reportedConfigDigest === null ||
        receipt.reportedConfigDigest === manifest.config.digest) &&
      (receipt.imageIdKind !== "CONFIG_DIGEST" || receipt.imageId === manifest.config.digest),
    "配置摘要及 DiffID 绑定",
  );
  requireMatch(
    isDeepStrictEqual(
      configuration(config.config, expectedLabels),
      configuration(json(inspectRaw).Config, expectedLabels),
    ),
    "镜像检查环境及参数转义属性漂移",
  );
  const annotation = target.annotations?.["containerimage.config.digest"];
  requireMatch(
    annotation === undefined || annotation === manifest.config.digest,
    "构建配置摘要注解",
  );
  const layerDigests = [];
  let elfSha256 = "";
  let checksum;
  for (const [position, item] of manifest.layers.entries()) {
    const raw = blob(item, [rawLayer, ...compressedLayers]);
    let decoded = raw;
    if (compressedLayers.includes(item.mediaType)) {
      /** @type {unknown} 解压器返回值，先核对完整输入及输出形状。 */
      let result;
      try {
        result = gunzipSync(raw, { info: true, maxOutputLength: maxLayer });
      } catch {
        rejectImage("压缩层解压");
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
        result.engine.bytesWritten !== raw.length
      )
        rejectImage("压缩层完整输入");
      decoded = result.buffer;
    }
    requireMatch(
      decoded.length <= maxLayer && sha(decoded) === receipt.diffIds[position],
      "层 DiffID",
    );
    const entries = tar(decoded, maxLayer);
    const name = position === 0 ? "capability-selftest" : "capability.sha256";
    for (const [path, entry] of entries)
      requireMatch(
        entry.uid === 0 &&
          entry.gid === 0 &&
          (entry.directory
            ? path === "" && entry.mode === 0o755
            : path === name && entry.mode === (position === 0 ? 0o555 : 0o444)),
        "固定双文件及权限",
      );
    const file = entries.get(name);
    requireMatch(file && !file.directory, "固定载荷缺失");
    if (position === 0) elfSha256 = reviewGatewayTrustCapabilityElf(file.bytes);
    else checksum = file.bytes;
    layerDigests.push(item.digest);
  }
  for (const name of outer.keys())
    requireMatch(!name.startsWith("blobs/sha256/") || used.has(name), "额外 Blob");
  const legacy = outer.get("manifest.json");
  if (legacy) {
    const legacyValue = json(legacy.bytes);
    requireMatch(
      Array.isArray(legacyValue) &&
        legacyValue.length === 1 &&
        legacyValue[0]?.Config === "blobs/sha256/" + manifest.config.digest.slice(7) &&
        isDeepStrictEqual(
          legacyValue[0].Layers,
          manifest.layers.map((item) => "blobs/sha256/" + item.digest.slice(7)),
        ),
      "辅助 Docker 清单绑定",
    );
  }
  requireMatch(
    checksum?.equals(Buffer.from(elfSha256.slice(7) + "  capability-selftest\n")),
    "独立 ELF 摘要文件",
  );
  return Object.freeze({
    ...receipt,
    status:
      expectedLabels === labels
        ? "GATEWAY_TRUST_NATIVE_CAPABILITY_ARCHIVE_REVIEWED"
        : "GATEWAY_TRUST_NATIVE_CAPABILITY_V3_ARCHIVE_REVIEWED",
    archiveSha256: sha(archive),
    manifestDigest: platform.digest,
    configDigest: manifest.config.digest,
    layerDigests: Object.freeze(layerDigests),
    elfSha256,
    archivePayloadVerified: true,
    staticElfStructureVerified: true,
    containersCreated: false,
    actualCredentialAccessed: false,
    databaseAccessed: false,
    databaseAuthenticated: false,
    runtimeIsolationVerified: false,
    imageSecurityVerified: false,
    startupAdmitted: false,
  });
}
