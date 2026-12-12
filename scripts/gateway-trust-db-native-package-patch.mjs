import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";

// 只支持已经独立重建的唯一固定补丁，不接受动态路径、补丁命令或外部清单。
export const nativeToolFixedPatchHash =
  "fc6dc26d54c0ffdfb451761e6c999eb6b15138a2e67c3d417e277a6bd34b57c8";
const fixedMaterial = Object.freeze({
  sourceCommit: "380b605e2f292128df17b0db56c5062bd3f4bf08",
  name: "@mapbox/node-pre-gyp",
  version: "2.0.3",
  integrity:
    "sha512-uwPAhccfFJlsfCxMYTwOdVfOz3xqyj8xYL3zJj8f0pb30tLohnnFPhLuqp4/qoEz8sNxe4SESZedcBojRefIzg==",
  patchHash: nativeToolFixedPatchHash,
  patch: Object.freeze({
    path: "patches/@mapbox__node-pre-gyp@2.0.3.patch",
    blob: "a6ab3f8af21e1dcdaec38da6bf509cc130d9119d",
    size: 3666,
    sha256: nativeToolFixedPatchHash,
  }),
});
const targets = Object.freeze([
  Object.freeze({
    path: "lib/install.js",
    beforeSize: 10875,
    beforeSha256: "d8aa09d97ea682525b8921d9974cd668015234625a03c73b215379cc260a5ccb",
    afterSize: 10608,
    afterSha256: "cd71fedeadb84516a7615c136df895ebd5ecb9ad7f054f225e623fde5163cd2e",
  }),
  Object.freeze({
    path: "lib/package.js",
    beforeSize: 2309,
    beforeSha256: "f252a3fac0dd1b36bbbb160b5fadaedefeff20b74eaeb82f496ac39c039e2d9d",
    afterSize: 2268,
    afterSha256: "6f87e8dbe293eeef54fc0b556020fe51219d7983c6dbdca6730e36d854447f1c",
  }),
]);

/** @typedef {{name: string, version: string, integrity: string, patchHash: string}} PatchIdentity 固定快照的补丁身份 */
/** @typedef {Pick<ReturnType<typeof import("./gateway-trust-db-native-package-archive.mjs").reviewNativeToolPackageArchive>, "status"|"name"|"version"|"integrity"|"patchHash"|"entries"|"inventorySha256"|"fileCount"|"packageArchiveIntegrityMatched"|"packageArchiveInventoryReviewed"|"packageFilesVerified"|"patchAppliedVerified">} OriginalInventory 已独立审核的原件清单 */

/** @param {string} reason 固定脱敏原因 @returns {never} 拒绝交付 */
function fail(reason) {
  throw new Error("可信采集原生工具固定补丁审核失败：" + reason);
}

/** @param {unknown} value 待核验记录 @returns {value is Record<string, unknown>} 对象形状 */
function record(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** @param {unknown} value 规范证据 */
function sha(value) {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}

/** @param {PatchIdentity} identity 已绑定的完整快照身份 */
function requireIdentity(identity) {
  if (
    identity.name !== fixedMaterial.name ||
    identity.version !== fixedMaterial.version ||
    identity.integrity !== fixedMaterial.integrity ||
    identity.patchHash !== nativeToolFixedPatchHash
  )
    fail("固定补丁包身份");
}

/** 固定输入必须来自原独立 Git 材料读取器，不能由镜像或安装名册提供。
 * @param {unknown} input 本次独立构建输入
 * @param {PatchIdentity} identity 已绑定快照的补丁身份
 */
export function bindNativeToolFixedPatchMaterial(input, identity) {
  requireIdentity(identity);
  if (
    !record(input) ||
    input.sourceCommit !== fixedMaterial.sourceCommit ||
    !Array.isArray(input.files)
  )
    fail("固定补丁构建输入");
  const rows = input.files.filter((row) => record(row) && row.path === fixedMaterial.patch.path);
  if (rows.length !== 1 || !isDeepStrictEqual(rows[0], fixedMaterial.patch))
    fail("固定补丁原件身份");
  return fixedMaterial;
}

/** @param {unknown} material 已绑定的独立补丁材料 @param {PatchIdentity} identity 完整快照身份 */
export function verifyNativeToolFixedPatchMaterial(material, identity) {
  requireIdentity(identity);
  if (!isDeepStrictEqual(material, fixedMaterial)) fail("固定补丁材料证据");
  return fixedMaterial;
}

/** 由固定补丁重建摘要和原始归档清单推导完整预期清单，不执行包或补丁。
 * @param {OriginalInventory} original 已核验 SHA-512 的原始包清单
 * @param {unknown} material 已绑定独立补丁材料
 * @param {PatchIdentity} identity 同次已绑定完整快照身份
 */
export function deriveNativeToolFixedPatchInventory(original, material, identity) {
  const pinned = verifyNativeToolFixedPatchMaterial(material, identity);
  if (
    original.status !== "GATEWAY_TRUST_NATIVE_TOOL_PACKAGE_ORIGINAL_REVIEWED" ||
    original.name !== pinned.name ||
    original.version !== pinned.version ||
    original.integrity !== pinned.integrity ||
    original.patchHash !== null ||
    original.packageArchiveIntegrityMatched !== true ||
    original.packageArchiveInventoryReviewed !== true ||
    original.packageFilesVerified !== false ||
    original.patchAppliedVerified !== false ||
    !Array.isArray(original.entries) ||
    original.entries.length === 0 ||
    original.entries.length > 100000 ||
    sha(original.entries) !== original.inventorySha256
  )
    fail("固定补丁原始包清单");
  const paths = new Set();
  let replaced = 0;
  let files = 0;
  const entries = original.entries.map((entry) => {
    if (paths.has(entry.path)) fail("原始包清单重复路径");
    paths.add(entry.path);
    if (entry.kind === "file") files++;
    const target = targets.find((row) => row.path === entry.path);
    if (!target) return Object.freeze({ ...entry });
    if (
      entry.kind !== "file" ||
      entry.size !== target.beforeSize ||
      entry.sha256 !== target.beforeSha256 ||
      typeof entry.mode !== "number" ||
      !Number.isInteger(entry.mode) ||
      entry.mode < 0 ||
      entry.mode > 0o777
    )
      fail("固定补丁前置文件身份");
    replaced++;
    return Object.freeze({ ...entry, size: target.afterSize, sha256: target.afterSha256 });
  });
  if (replaced !== targets.length || files !== original.fileCount)
    fail("固定补丁目标缺失或清单计数");
  return Object.freeze({
    status: "GATEWAY_TRUST_NATIVE_TOOL_FIXED_PATCH_INVENTORY_DERIVED",
    patchHash: pinned.patchHash,
    originalInventorySha256: original.inventorySha256,
    inventorySha256: sha(entries),
    entries: Object.freeze(entries),
    fileCount: files,
    replacedFileCount: replaced,
    patchAppliedVerified: false,
  });
}
