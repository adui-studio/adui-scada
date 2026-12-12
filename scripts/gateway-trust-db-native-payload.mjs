import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import {
  nativeToolEntryFile,
  nativeToolEntryPath,
  reviewNativeToolEntryFile,
} from "./gateway-trust-db-native-build.mjs";
import { createNativeToolFilesystemModel } from "./gateway-trust-db-native-filesystem.mjs";
import { createNativeToolDependencyAudit } from "./gateway-trust-db-native-dependencies.mjs";
import { createNativeToolInstallationRoster } from "./gateway-trust-db-native-installation-roster.mjs";

const root = "workspace/node_modules";
const server = "workspace/apps/server/node_modules";
const store = root + "/.pnpm/";
const manifestPath = "workspace/apps/server/package.json";
const inputPath = "workspace/input-evidence.json";
const probePath = "workspace/evidence/tool-payload.json";
const probeDirectory = "workspace/evidence";
const serverBlob = "58880a329e51501bbcb4b72d0288da1f4e30d2af";
const serverSize = 1848;
const sourceCommit = "380b605e2f292128df17b0db56c5062bd3f4bf08";
const shaPattern = /^[0-9a-f]{64}$/u;
const packages = Object.freeze([
  Object.freeze({ name: "prisma", version: "8.0.0-rc.35" }),
  Object.freeze({ name: "@prisma/orm-postgres", version: "8.0.0-rc.25" }),
  Object.freeze({ name: "pg", version: "8.23.1" }),
]);
const fixedDirectories = [
  "workspace",
  "workspace/apps",
  "workspace/apps/server",
  probeDirectory,
  root,
  server,
];
const entryPath = nativeToolEntryPath.slice(1);
const fixedFiles = [manifestPath, inputPath, probePath, entryPath];

/** @param {string} reason 固定脱敏拒绝原因 @returns {never} 不返回 */
function fail(reason) {
  throw new Error("可信采集原生工具载荷审核失败：" + reason);
}

/** @param {unknown} value 外部 JSON 对象 @returns {value is Record<string, unknown>} 是否为普通 JSON 对象 */
function record(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** @param {Buffer} bytes 原始文件字节 */
function sha(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

/** @param {Buffer} bytes 已有界保留的原始 JSON 字节 */
function json(bytes) {
  const text = bytes.toString("utf8");
  if (!Buffer.from(text).equals(bytes)) fail("固定载荷 JSON 编码");
  /** @type {unknown} 原始 JSON 解析对象 */
  let value;
  try {
    value = JSON.parse(text);
  } catch {
    fail("固定载荷 JSON 格式");
  }
  if (!record(value)) fail("固定载荷 JSON 对象");
  return value;
}

/** @param {string} path 归档中的规范路径 */
function dependency(path) {
  return path.startsWith(root + "/") || path.startsWith(server + "/");
}

/** @param {string} path 仅拒绝明确敏感名称，不声称完成秘密内容扫描 */
function sensitive(path) {
  return path.split("/").some((part) => {
    const name = part.toLowerCase();
    return (
      [".git", ".env", ".npmrc", "id_rsa", "id_ed25519", "id_ecdsa"].includes(name) ||
      name.startsWith(".env.")
    );
  });
}

/** @param {string} path 仅收集三个固定依赖的候选清单 */
function selectedManifest(path) {
  return (
    path.startsWith(store) &&
    packages.some(({ name }) => path.endsWith("/node_modules/" + name + "/package.json"))
  );
}

/** @param {unknown} value Prisma 包清单的入口字段 */
function relativeEntry(value) {
  if (
    typeof value !== "string" ||
    Buffer.byteLength(value) > 4096 ||
    value.includes("\\") ||
    value.includes(":")
  )
    fail("固定 Prisma 入口路径");
  const path = value.startsWith("./") ? value.slice(2) : value;
  if (
    path
      .split("/")
      .some((part) => !part || part === "." || part === ".." || Buffer.byteLength(part) > 255)
  )
    fail("固定 Prisma 入口路径");
  for (let i = 0; i < path.length; i++)
    if (path.charCodeAt(i) < 32 || path.charCodeAt(i) === 127) fail("固定 Prisma 入口路径");
  return path;
}

/** 只对独立运行基础镜像之后的层实施固定载荷策略；仍不签发完整依赖闭包、安全或运行准入。
 * @param {number} baseLayerCount 独立运行基础证据中的层数
 * @param {unknown} expectedInput 独立复验得到的构建输入报告对象
 * @param {ReturnType<typeof import("./gateway-trust-db-native-lock-graph.mjs").deriveNativeToolLockGraph>} [expectedGraph] 独立固定锁预期图
 * @param {Parameters<typeof createNativeToolInstallationRoster>[0]} [expectedInstallationGraph] 独立五导入器候选图
 * @param {Parameters<typeof createNativeToolInstallationRoster>[1]} [loadOriginals] 内部独立包原件审核端口
 */
export function createNativeToolPayloadModel(
  baseLayerCount,
  expectedInput,
  expectedGraph,
  expectedInstallationGraph,
  loadOriginals,
) {
  if (
    loadOriginals !== undefined &&
    (typeof loadOriginals !== "function" || expectedInstallationGraph === undefined)
  )
    fail("包文件比较缺少独立安装名册");
  if (expectedInstallationGraph !== undefined && expectedGraph === undefined)
    fail("安装名册审核缺少独立三工具图");
  if (
    !Number.isSafeInteger(baseLayerCount) ||
    baseLayerCount < 1 ||
    baseLayerCount >= 128 ||
    !record(expectedInput) ||
    expectedInput.sourceCommit !== sourceCommit ||
    !Array.isArray(expectedInput.files)
  )
    fail("独立基础层或构建输入证据");
  const rows = expectedInput.files.filter(
    (row) => record(row) && row.path === "apps/server/package.json",
  );
  const pinned = rows[0];
  if (
    rows.length !== 1 ||
    !record(pinned) ||
    pinned.blob !== serverBlob ||
    pinned.size !== serverSize ||
    typeof pinned.sha256 !== "string" ||
    !shaPattern.test(pinned.sha256)
  )
    fail("固定 Server 清单证据");
  const pinnedSha256 = pinned.sha256;
  const model = createNativeToolFilesystemModel();
  const dependencies =
    expectedGraph === undefined ? undefined : createNativeToolDependencyAudit(expectedGraph);
  const roster =
    expectedInstallationGraph === undefined
      ? undefined
      : createNativeToolInstallationRoster(expectedInstallationGraph, loadOriginals);
  /** @type {Map<string, Buffer>} 有界原始载荷清单和证据字节 */
  const retained = new Map();
  let retainedBytes = 0;
  let layerCount = 0;
  let addedEntries = 0;
  let addedExecutables = 0;
  let failed = false;
  let sealed = false;

  /** @param {Buffer} raw 同次 OCI 已核验的解压层 */
  function apply(raw) {
    if (failed || sealed) fail("载荷模型已失效或封存");
    failed = true;
    if (++layerCount === baseLayerCount + 1 && model.inspect("workspace"))
      fail("基础镜像已包含候选工作区");
    if (layerCount <= baseLayerCount) model.apply(raw);
    else
      model.apply(raw, (entry, bytes) => {
        const { path, kind, mode, uid, gid } = entry;
        const inDependencies = dependency(path);
        if (
          kind === "whiteout" ||
          kind === "opaque" ||
          (!inDependencies && !fixedDirectories.includes(path) && !fixedFiles.includes(path)) ||
          sensitive(path)
        )
          fail("新增层路径或删除标记");
        if (
          (fixedDirectories.includes(path) && kind !== "directory") ||
          (fixedFiles.includes(path) && kind !== "file")
        )
          fail("新增层固定条目类型");
        if (path === probeDirectory || path === probePath) {
          if (!((uid === 0 && gid === 0) || (uid === 10000 && gid === 10000))) fail("新增层所有者");
        } else if (uid !== 0 || gid !== 0) fail("新增层所有者");
        if ((mode & 0o7000) !== 0 || (kind !== "symlink" && (mode & 0o022) !== 0))
          fail("新增层权限");
        addedEntries++;
        if (kind === "file" && (mode & 0o111) !== 0) addedExecutables++;
        dependencies?.observe(entry, bytes);
        roster?.observe(entry, bytes);
        if (fixedFiles.includes(path) || selectedManifest(path)) {
          const limit =
            path === inputPath ? 2 * 1024 * 1024 : path === probePath ? 64 * 1024 : 256 * 1024;
          if (
            kind !== "file" ||
            bytes.length === 0 ||
            bytes.length > limit ||
            retained.has(path) ||
            (retainedBytes += bytes.length) > 16 * 1024 * 1024 ||
            retained.size >= 64
          )
            fail("固定载荷原始字节范围或重复路径");
          retained.set(path, Buffer.from(bytes));
        }
      });
    failed = false;
  }

  /** @param {string} path 固定文件路径 */
  function original(path) {
    const bytes = retained.get(path);
    const node = model.inspect(path);
    if (
      !bytes ||
      node?.kind !== "file" ||
      node.digest !== "sha256:" + sha(bytes) ||
      node.size !== bytes.length
    )
      fail("固定载荷原文与最终文件身份");
    return bytes;
  }

  function finish() {
    if (failed || sealed || layerCount <= baseLayerCount || !addedEntries)
      fail("新增层数量或模型状态");
    failed = true;
    const filesystem = model.finish();
    for (const path of fixedDirectories) {
      const directory = model.inspect(path);
      if (
        directory?.kind !== "directory" ||
        directory.mode === null ||
        directory.uid === null ||
        directory.gid === null
      )
        fail("固定目录缺少显式属性");
    }
    const manifest = original(manifestPath);
    if (
      manifest.length !== serverSize ||
      createHash("sha1")
        .update("blob " + manifest.length + "\0")
        .update(manifest)
        .digest("hex") !== serverBlob ||
      sha(manifest) !== pinnedSha256 ||
      model.inspect(manifestPath)?.mode !== 0o444
    )
      fail("固定 Server 清单原文或权限");
    const entry = original(entryPath);
    const entryNode = model.inspect(entryPath);
    if (
      entryNode?.mode !== 0o444 ||
      entryNode.uid !== 0 ||
      entryNode.gid !== 0 ||
      entry.length !== nativeToolEntryFile.size ||
      sha(entry) !== nativeToolEntryFile.sha256
    )
      fail("固定工具入口原文或权限");
    const entryProof = reviewNativeToolEntryFile(entry);
    const input = original(inputPath);
    if (!isDeepStrictEqual(json(input), expectedInput)) fail("镜像输入证据与独立原件不一致");
    const probe = json(original(probePath));
    for (const path of [probeDirectory, probePath]) {
      const node = model.inspect(path);
      if (!node || node.uid !== 10000 || node.gid !== 10000) fail("版本探针证据所有者");
    }
    const node = model.inspect("usr/local/bin/node");
    if (
      node?.kind !== "file" ||
      !node.digest ||
      !node.size ||
      node.mode === null ||
      (node.mode & 0o111) === 0 ||
      (node.mode & 0o7022) !== 0
    )
      fail("基础 Node 文件身份");
    let cliSha256 = "";
    const reviewedPackages = packages.map(({ name, version }) => {
      const location = model.resolveDependencyPath(server + "/" + name);
      const suffix = "/node_modules/" + name;
      if (
        !location.startsWith(store) ||
        !location.endsWith(suffix) ||
        location.slice(store.length, -suffix.length).includes("/") ||
        !location.slice(store.length, -suffix.length) ||
        model.inspect(location)?.kind !== "directory"
      )
        fail("固定依赖虚拟存储位置");
      const bytes = original(location + "/package.json");
      const actual = json(bytes);
      if (actual.name !== name || actual.version !== version) fail("固定依赖名称或版本");
      if (name === "prisma") {
        const bin =
          typeof actual.bin === "string"
            ? actual.bin
            : record(actual.bin)
              ? actual.bin.prisma
              : undefined;
        const cli = model.inspect(location + "/" + relativeEntry(bin));
        if (cli?.kind !== "file" || !cli.digest || !cli.size) fail("固定 Prisma 入口文件身份");
        cliSha256 = cli.digest.slice(7);
      }
      return Object.freeze({ name, version, manifestSha256: sha(bytes) });
    });
    const nodeSha256 = node.digest.slice(7);
    const { versionStdoutSha256, versionStderrSha256 } = probe;
    if (
      typeof versionStdoutSha256 !== "string" ||
      !shaPattern.test(versionStdoutSha256) ||
      typeof versionStderrSha256 !== "string" ||
      !shaPattern.test(versionStderrSha256) ||
      !isDeepStrictEqual(probe, {
        nodeVersion: "24.18.0",
        nodeSha256,
        nativeEntrySha256: entryProof.sha256,
        packages: reviewedPackages,
        cliSha256,
        versionStdoutSha256,
        versionStderrSha256,
        imageContentVerified: false,
        baselineCatalogVerified: false,
        baselineAclVerified: false,
        planAdmitted: false,
        databaseAdmissionPassed: false,
        databaseWriteAdmitted: false,
        productionAdmitted: false,
      })
    )
      fail("版本探针与实际镜像文件摘要不一致");
    const dependencyProof = dependencies?.finish(model);
    const rosterProof = roster?.finish(model);
    retained.clear();
    failed = false;
    sealed = true;
    return Object.freeze({
      ...filesystem,
      addedPayloadLayerCount: layerCount - baseLayerCount,
      addedPayloadEntryCount: addedEntries,
      addedPayloadExecutableFileCount: addedExecutables,
      serverManifestSha256: sha(manifest),
      inputEvidenceSha256: sha(input),
      nodeSha256,
      cliSha256,
      nativeEntrySha256: entryProof.sha256,
      fixedEntryFileMatched: true,
      packages: Object.freeze(reviewedPackages),
      addedPayloadPolicyVerified: true,
      fixedInputEvidenceMatched: true,
      fixedToolFilesMatched: true,
      versionProbeOutputVerified: false,
      dependencyClosureVerified: false,
      imageContentVerified: false,
      imageSecurityVerified: false,
      ...dependencyProof,
      ...(rosterProof === undefined
        ? {}
        : {
            actualInstallationRosterEnumerated: rosterProof.actualInstallationRosterEnumerated,
            actualInstallationRosterVerified: rosterProof.actualInstallationRosterVerified,
            installationRosterSha256: rosterProof.installationRosterSha256,
            installationRosterEvidence: rosterProof,
          }),
    });
  }
  return Object.freeze({ apply, finish });
}
