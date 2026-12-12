import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import {
  bindNativeToolFixedPatchMaterial,
  deriveNativeToolFixedPatchInventory,
  nativeToolFixedPatchHash,
} from "./gateway-trust-db-native-package-patch.mjs";
import { reviewNativeToolPackageFiles } from "./gateway-trust-db-native-package-files.mjs";

/** @typedef {Parameters<typeof reviewNativeToolPackageFiles>[0]} Graph 固定候选图 */
/** @typedef {ReturnType<Parameters<typeof reviewNativeToolPackageFiles>[4]>} Selection 独立原件选择报告 */
/** @typedef {NonNullable<Selection["originals"][number]["original"]>} Original 原件报告 */
/** @typedef {Parameters<typeof reviewNativeToolPackageFiles>[3]} Model 封存模型 */

const identity = Object.freeze({
  name: "@mapbox/node-pre-gyp",
  version: "2.0.3",
  integrity:
    "sha512-uwPAhccfFJlsfCxMYTwOdVfOz3xqyj8xYL3zJj8f0pb30tLohnnFPhLuqp4/qoEz8sNxe4SESZedcBojRefIzg==",
  patchHash: nativeToolFixedPatchHash,
});
const sourceCommit = "380b605e2f292128df17b0db56c5062bd3f4bf08";
const patch = {
  path: "patches/@mapbox__node-pre-gyp@2.0.3.patch",
  blob: "a6ab3f8af21e1dcdaec38da6bf509cc130d9119d",
  size: 3666,
  sha256: nativeToolFixedPatchHash,
};
const snapshot =
  identity.name + "@" + identity.version + "(patch_hash=" + nativeToolFixedPatchHash + ")";
const location = "workspace/node_modules/.pnpm/fixed-slot/node_modules/" + identity.name;
const rosterSha256 = "8".repeat(64);

/** @param {unknown} value 规范摘要输入 */
function sha(value) {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}

/** 合成原件元数据金样，仅测试固定摘要变换和封存接口，不是假冒取得真实 npm 归档。 */
function fixture() {
  const input = { sourceCommit, files: [structuredClone(patch)] };
  const material = bindNativeToolFixedPatchMaterial(input, identity);
  /** @type {Original["entries"][number][]} 原件清单元数据金样 */
  const entries = [
    { path: "lib", kind: "directory", size: 0, sha256: null, mode: null },
    {
      path: "lib/install.js",
      kind: "file",
      size: 10875,
      sha256: "d8aa09d97ea682525b8921d9974cd668015234625a03c73b215379cc260a5ccb",
      mode: 0o644,
    },
    {
      path: "lib/package.js",
      kind: "file",
      size: 2309,
      sha256: "f252a3fac0dd1b36bbbb160b5fadaedefeff20b74eaeb82f496ac39c039e2d9d",
      mode: 0o755,
    },
    { path: "package.json", kind: "file", size: 42, sha256: "1".repeat(64), mode: 0o644 },
    { path: "readme.md", kind: "file", size: 9, sha256: "2".repeat(64), mode: 0o644 },
  ];
  /** @type {Original} 原件审核报告的合成元数据 */
  const original = {
    ...identity,
    patchHash: null,
    status: "GATEWAY_TRUST_NATIVE_TOOL_PACKAGE_ORIGINAL_REVIEWED",
    archiveBytes: 100,
    archiveSha256: "3".repeat(64),
    expandedBytes: 20000,
    fileCount: 4,
    inventorySha256: sha(entries),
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
  };
  /** @type {Graph} 单快照合成锁图 */
  const graph = {
    scope: "FIVE_IMPORTER_CANDIDATE",
    targetPlatform: { os: "linux", cpu: "x64", libc: "glibc" },
    importers: [".", "apps/server", "packages/core", "packages/tooling", "packages/tsconfig"],
    nodes: [
      {
        ...identity,
        snapshot,
        required: true,
        markedOptional: false,
        platforms: {},
        peers: [],
        transitivePeers: [],
        edges: [],
      },
    ],
    rootReferences: [],
    workspaceLinks: [],
    excludedSnapshots: [],
    counts: {
      reachableSnapshots: 1,
      requiredSnapshots: 1,
      optionalOnlySnapshots: 0,
      compatibleEdges: 0,
      compatiblePeerEdges: 0,
      compatibleOptionalEdges: 0,
      platformExcludedSnapshots: 0,
      platformExcludedEdges: 0,
      workspaceLinks: 0,
      directExternalReferences: 0,
      distinctDirectSnapshots: 0,
      platformExcludedDirectReferences: 0,
    },
  };
  /** @type {Original["entries"][number][]} 独立预期补丁后清单金样 */
  const installed = [
    { ...entries[0] },
    {
      ...entries[1],
      size: 10608,
      sha256: "cd71fedeadb84516a7615c136df895ebd5ecb9ad7f054f225e623fde5163cd2e",
    },
    {
      ...entries[2],
      size: 2268,
      sha256: "6f87e8dbe293eeef54fc0b556020fe51219d7983c6dbdca6730e36d854447f1c",
    },
    { ...entries[3] },
    { ...entries[4] },
  ];
  /** @type {Selection} 内部原件端口合成报告，不通过真实 SRI 读取冒充原件 */
  const selection = {
    status: "GATEWAY_TRUST_NATIVE_TOOL_PACKAGE_ORIGINAL_SELECTION_REVIEWED",
    sourceCommit,
    expectedInstallationGraphSha256: sha(graph),
    selectionSha256: "4".repeat(64),
    originalSelectionSha256: "",
    selectedSnapshotCount: 1,
    unselectedCandidateSnapshotCount: 0,
    selectedPatchedSnapshotCount: 1,
    selectedArchiveCount: 1,
    reviewedArchiveCount: 1,
    missingArchiveCount: 0,
    missingSelectedSnapshotCount: 0,
    missingRequiredCandidateSnapshotCount: 0,
    missingOptionalCandidateSnapshotCount: 0,
    archiveBytes: 100,
    expandedBytes: 20000,
    entryCount: 5,
    pathBytes: 50,
    originals: [
      {
        name: identity.name,
        version: identity.version,
        integrity: identity.integrity,
        archiveName:
          "sha512-" + Buffer.from(identity.integrity.slice(7), "base64").toString("hex") + ".tgz",
        snapshots: [{ snapshot, patchHash: nativeToolFixedPatchHash, required: true }],
        original,
        fixedPatchMaterial: material,
      },
    ],
    selectedOriginalsComplete: true,
    sourceAuthenticated: false,
    actualInstallationRosterVerified: false,
    actualDependencyGraphVerified: false,
    dependencyClosureVerified: false,
    packageFilesVerified: false,
    patchAppliedVerified: false,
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
  };
  /** @param {Selection} [proof] 可变外层报告 */
  const reseal = (proof = selection) => ({
    ...proof,
    originalSelectionSha256: sha({
      selectionSha256: proof.selectionSha256,
      originals: proof.originals,
    }),
  });
  /** @type {Model} 合成封存文件系统元数据接口 */
  const model = {
    inspect: (path) => {
      if (path === location) return { kind: "directory", size: 0, digest: null };
      const entry = installed.find((row) => location + "/" + row.path === path);
      if (!entry) return undefined;
      return {
        kind: entry.kind,
        size: entry.size,
        digest: entry.sha256 === null ? null : "sha256:" + entry.sha256,
        mode: entry.mode,
      };
    },
    listDependencyChildren: (path) => {
      const relative = path === location ? "" : path.slice(location.length + 1) + "/";
      return installed
        .filter(
          (row) => row.path.startsWith(relative) && !row.path.slice(relative.length).includes("/"),
        )
        .map((row) => row.path.slice(relative.length));
    },
  };
  /** @param {Selection} [proof] 原件选择夹具 */
  const run = (proof = selection) =>
    reviewNativeToolPackageFiles(
      graph,
      [
        {
          location,
          name: identity.name,
          version: identity.version,
          snapshot,
          digest: "sha256:" + entries[3].sha256,
        },
      ],
      rosterSha256,
      model,
      () => reseal(proof),
    );
  return { input, material, original, entries, installed, selection, graph, reseal, run };
}

void test("固定补丁只接受同一构建输入、完整补丁和包身份", () => {
  const f = fixture();
  assert.ok(Object.isFrozen(f.material) && Object.isFrozen(f.material.patch));
  for (const input of [
    { ...f.input, sourceCommit: "0".repeat(40) },
    { ...f.input, files: [] },
    { ...f.input, files: [patch, patch] },
    { ...f.input, files: [{ ...patch, size: 3667 }] },
    { ...f.input, files: [{ ...patch, blob: "0".repeat(40) }] },
    { ...f.input, files: [{ ...patch, sha256: "0".repeat(64) }] },
  ]) {
    assert.throws(() => bindNativeToolFixedPatchMaterial(input, identity), /固定补丁/u);
  }
  for (const altered of [
    { ...identity, name: "other" },
    { ...identity, version: "2.0.4" },
    { ...identity, integrity: "错误原件" },
    { ...identity, patchHash: "0".repeat(64) },
  ]) {
    assert.throws(() => bindNativeToolFixedPatchMaterial(f.input, altered), /固定补丁包身份/u);
  }
});

void test("固定补丁只替换两个精确前置文件，保留原清单和执行位", () => {
  const f = fixture();
  const before = structuredClone(f.original);
  const derived = deriveNativeToolFixedPatchInventory(f.original, f.material, identity);
  assert.deepEqual(derived.entries, f.installed);
  assert.equal(derived.originalInventorySha256, before.inventorySha256);
  assert.equal(derived.inventorySha256, sha(f.installed));
  assert.equal(derived.fileCount, 4);
  assert.equal(derived.replacedFileCount, 2);
  assert.equal(derived.patchAppliedVerified, false);
  assert.deepEqual(f.original, before);
  assert.ok(Object.isFrozen(derived.entries) && derived.entries.every(Object.isFrozen));
});

void test("原始包前置字节、文件类型和执行位非法即使重算清单摘要也拒绝", () => {
  const f = fixture();
  for (const change of [
    { size: 10874 },
    { sha256: "0".repeat(64) },
    { kind: "directory" },
    { mode: null },
    { mode: 0o4755 },
  ]) {
    const entries = f.entries.map((entry, index) =>
      index === 1 ? { ...entry, ...change } : entry,
    );
    // 非法元数据专门绕过静态类型以验证运行时拒绝。
    const invalid = /** @type {Original} 非法原件报告。 */ (
      /** @type {unknown} 故意绕过静态类型。 */ ({
        ...f.original,
        entries,
        inventorySha256: sha(entries),
      })
    );
    assert.throws(
      () => deriveNativeToolFixedPatchInventory(invalid, f.material, identity),
      /固定补丁前置文件身份/u,
    );
  }
});

void test("缺少补丁目标、重复路径、清单摘要或原件状态不一致拒绝", () => {
  const f = fixture();
  for (const entries of [
    f.entries.slice(1).filter((entry) => entry.path !== "lib/package.js"),
    [...f.entries, f.entries[1]],
  ]) {
    assert.throws(
      () =>
        deriveNativeToolFixedPatchInventory(
          { ...f.original, entries, inventorySha256: sha(entries) },
          f.material,
          identity,
        ),
      /固定补丁|原始包清单/u,
    );
  }
  assert.throws(
    () =>
      deriveNativeToolFixedPatchInventory(
        { ...f.original, inventorySha256: "0".repeat(64) },
        f.material,
        identity,
      ),
    /原始包清单/u,
  );
  assert.throws(
    () =>
      deriveNativeToolFixedPatchInventory(
        /** @type {Original} 非法原件报告。 */ (
          /** @type {unknown} 故意绕过静态类型。 */ ({ ...f.original, patchAppliedVerified: true })
        ),
        f.material,
        identity,
      ),
    /原始包清单/u,
  );
  assert.throws(
    () =>
      deriveNativeToolFixedPatchInventory(
        f.original,
        { ...f.material, patchHash: "0".repeat(64) },
        identity,
      ),
    /材料证据/u,
  );
});

void test("同次包文件比较仅把固定补丁槽位记为匹配，整体准入仍拒绝", () => {
  const f = fixture();
  const report = f.run();
  assert.equal(report.patchedSlotCount, 1);
  assert.equal(report.matchedPatchedSlotCount, 1);
  assert.equal(report.matchedPatchedFileCount, 4);
  assert.equal(report.pendingPatchedSlotCount, 0);
  assert.equal(report.matchedUnpatchedSlotCount, 0);
  assert.equal(report.matchedFileCount, 0);
  assert.equal(report.comparedEntryCount, 5);
  assert.equal(report.patchAppliedVerified, false);
  assert.equal(report.packageFilesVerified, false);
  assert.equal(report.productionAdmitted, false);
  assert.deepEqual(f.run(), report);
});

void test("实际未应用补丁、非补丁文件篡改和额外条目均拒绝", () => {
  for (const mode of ["原件", "其他文件", "额外文件", "缺失文件", "执行位"]) {
    const f = fixture();
    if (mode === "原件") f.installed[1] = { ...f.entries[1] };
    if (mode === "其他文件") f.installed[4] = { ...f.installed[4], sha256: "0".repeat(64) };
    if (mode === "额外文件") f.installed.push({ ...f.installed[4], path: "extra.js" });
    if (mode === "缺失文件") f.installed.pop();
    if (mode === "执行位") f.installed[2] = { ...f.installed[2], mode: 0o644 };
    assert.throws(() => f.run(), /实际包/u);
  }
});

void test("独立固定补丁材料不可遗漏、替换或跨构建来源重算外层摘要", () => {
  const f = fixture();
  const row = f.selection.originals[0];
  for (const proof of [
    { ...f.selection, originals: [{ ...row, fixedPatchMaterial: undefined }] },
    {
      ...f.selection,
      originals: [
        { ...row, fixedPatchMaterial: { ...f.material, patch: { ...patch, size: 3667 } } },
      ],
    },
    { ...f.selection, sourceCommit: "0".repeat(40) },
  ])
    assert.throws(
      () =>
        f.run(
          /** @type {Selection} 非法选择证明。 */ (
            /** @type {unknown} 故意绕过静态类型。 */ (proof)
          ),
        ),
      /固定补丁/u,
    );
});

void test("固定补丁原件缺失仅保留待审核，不能计作匹配", () => {
  const f = fixture();
  const report = f.run({
    ...f.selection,
    originals: [{ ...f.selection.originals[0], original: null }],
    reviewedArchiveCount: 0,
    missingArchiveCount: 1,
    missingSelectedSnapshotCount: 1,
    missingRequiredCandidateSnapshotCount: 1,
    selectedOriginalsComplete: false,
  });
  assert.equal(report.patchedSlotCount, 1);
  assert.equal(report.missingPatchedOriginalSlotCount, 1);
  assert.equal(report.matchedPatchedSlotCount, 0);
  assert.equal(report.pendingPatchedSlotCount, 1);
  assert.equal(report.comparedEntryCount, 0);
});
