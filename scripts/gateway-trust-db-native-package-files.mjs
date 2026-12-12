import { createHash } from "node:crypto";
import {
  projectNativeToolComponent,
  sealNativeToolComponentInventory,
} from "./gateway-trust-db-native-sbom.mjs";
import {
  deriveNativeToolFixedPatchInventory,
  nativeToolFixedPatchHash,
  verifyNativeToolFixedPatchMaterial,
} from "./gateway-trust-db-native-package-patch.mjs";

const store = "workspace/node_modules/.pnpm/";
const entryLimit = 300000;
const pathLimit = 64 * 1024 * 1024;
const shaPattern = /^[0-9a-f]{64}$/u;

/** @typedef {ReturnType<typeof import("./gateway-trust-db-native-lock-graph.mjs").deriveNativeToolInstallationGraph>} InstallationGraph 固定候选图 */
/** @typedef {ReturnType<typeof import("./gateway-trust-db-native-package-originals.mjs").reviewNativeToolPackageOriginals>} OriginalSelection 已审核的独立原件集合 */
/** @typedef {NonNullable<OriginalSelection["originals"][number]["original"]>} OriginalArchive 独立包归档证据 */
/** @typedef {(snapshots: readonly string[]) => OriginalSelection} OriginalLoader 内部独立原件读取与审核端口 */
/** @typedef {{location: string, name: string, version: string, snapshot: string | null, digest: string, licenseDeclaration?: Parameters<typeof projectNativeToolComponent>[0]["licenseDeclaration"]}} RosterRow 同次名册中的槽位与快照 */
/** @typedef {{kind: string, size: number, digest: string | null, mode?: number | null}} NodeIdentity 最终节点元数据，旧名册不要求模式 */
/** @typedef {{inspect: (path: string) => NodeIdentity | undefined, listDependencyChildren: (path: string) => readonly string[]}} FilesystemView 已封存的同次文件系统 */

/** @param {string} reason 固定脱敏原因 @returns {never} 拒绝交付 */
function fail(reason) {
  throw new Error("可信采集原生工具包文件比较失败：" + reason);
}

/** @param {unknown} value 规范证据记录 */
function sha(value) {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}

/** @param {string} left 左侧字符串 @param {string} right 右侧字符串 */
function compare(left, right) {
  return left < right ? -1 : left > right ? 1 : 0;
}

/** @param {string} part 单个普通路径分量 */
function validPart(part) {
  if (
    !part ||
    part === "." ||
    part === ".." ||
    part.includes("/") ||
    part.includes("\\") ||
    part.includes(":") ||
    Buffer.byteLength(part) > 255
  )
    return false;
  for (let i = 0; i < part.length; i++)
    if (part.charCodeAt(i) < 32 || part.charCodeAt(i) === 127) return false;
  return true;
}

/** @param {string} part 包内路径分量 */
function validPackagePart(part) {
  return validPart(part) && part !== "node_modules" && !part.startsWith(".wh.");
}

/** @param {RosterRow} row 已绑定槽位记录 */
function validLocation(row) {
  const suffix = "/node_modules/" + row.name;
  if (!row.location.startsWith(store) || !row.location.endsWith(suffix)) return false;
  const slot = row.location.slice(store.length, -suffix.length);
  return slot !== "node_modules" && validPart(slot) && row.name.split("/").every(validPart);
}

/** @param {Pick<OriginalArchive, "entries"|"fileCount">} original 独立原件或固定补丁派生清单 @param {RosterRow} row 同次名册记录 @param {FilesystemView} model 已封存模型 @param {(path: string) => void} account 累计比较预算 */
function matchPackage(original, row, model, account) {
  const expected = new Map(original.entries.map((entry) => [entry.path, entry]));
  if (
    expected.size !== original.entries.length ||
    model.inspect(row.location)?.kind !== "directory"
  )
    fail("原件清单或实际包根");
  const manifest = expected.get("package.json");
  if (manifest?.kind !== "file" || row.digest !== "sha256:" + manifest.sha256)
    fail("实际包清单原文不一致");
  /** @type {string[]} 待枚举的普通相对目录 */
  const directories = [""];
  /** @type {Set<string>} 已逐项核对路径 */
  const seen = new Set();
  let fileCount = 0;
  for (let index = 0; index < directories.length; index++) {
    const parent = directories[index];
    const directory = parent ? row.location + "/" + parent : row.location;
    for (const child of model.listDependencyChildren(directory)) {
      if (!validPackagePart(child)) fail("实际包路径或链接区域");
      const relative = parent ? parent + "/" + child : child;
      if (relative.split("/").length > 128 || seen.has(relative)) fail("实际包路径重复或超限");
      account(relative);
      const entry = expected.get(relative);
      const node = model.inspect(row.location + "/" + relative);
      if (!entry || !node || node.kind !== entry.kind) fail("实际包额外条目或类型不一致");
      seen.add(relative);
      if (entry.kind === "directory") {
        directories.push(relative);
      } else {
        if (node.size !== entry.size || node.digest !== "sha256:" + entry.sha256)
          fail("实际包文件字节不一致");
        const mode = node.mode;
        if (
          typeof mode !== "number" ||
          !Number.isInteger(mode) ||
          mode < 0 ||
          mode > 0o777 ||
          entry.mode === null ||
          (mode & 0o111) !== (entry.mode & 0o111)
        )
          fail("实际包文件执行位不一致");
        fileCount++;
      }
    }
  }
  if (seen.size !== expected.size || fileCount !== original.fileCount) fail("实际包缺少原件条目");
  return fileCount;
}

/** 只供同次名册封存使用；原件读取端口必须独立核验固定锁与原始压缩字节，不接受外部自报 JSON。
 * @param {InstallationGraph} graph 独立绑定的候选图
 * @param {readonly RosterRow[]} rows 同次实际槽位及精确拓扑绑定
 * @param {string} rosterSha256 同次完整名册摘要
 * @param {FilesystemView} model 同一已封存模型
 * @param {OriginalLoader} loadOriginals 内部独立原件读取与审核端口
 */
export function reviewNativeToolPackageFiles(graph, rows, rosterSha256, model, loadOriginals) {
  if (
    graph.scope !== "FIVE_IMPORTER_CANDIDATE" ||
    graph.nodes.length === 0 ||
    graph.nodes.length > 3000 ||
    rows.length === 0 ||
    rows.length > 3000 ||
    rosterSha256.length !== 64 ||
    !shaPattern.test(rosterSha256)
  )
    fail("名册或候选范围");
  const graphSha256 = sha(graph);
  const expected = new Map(graph.nodes.map((node) => [node.snapshot, node]));
  if (expected.size !== graph.nodes.length) fail("重复候选快照");
  /** @type {Set<string>} 已登记实际槽位目录 */
  const locations = new Set();
  /** @type {Map<string, InstallationGraph["nodes"][number]>} 同次已绑定快照 */
  const selected = new Map();
  const ordered = [...rows].sort((a, b) => compare(a.location, b.location));
  for (const row of ordered) {
    if (!validLocation(row) || locations.has(row.location)) fail("重复或非法实际槽位");
    locations.add(row.location);
    if (row.snapshot === null) continue;
    const node = expected.get(row.snapshot);
    if (
      !node ||
      graph.excludedSnapshots.includes(row.snapshot) ||
      node.name !== row.name ||
      node.version !== row.version ||
      selected.has(row.snapshot)
    )
      fail("实际槽位与候选快照不一致");
    selected.set(row.snapshot, node);
  }
  /** @type {OriginalSelection | null} 已选原件独立证据 */
  let selection = null;
  if (selected.size) {
    try {
      selection = loadOriginals(Object.freeze([...selected.keys()].sort(compare)));
    } catch {
      fail("独立原件读取与审核");
    }
    if (
      !selection ||
      sha(graph) !== graphSha256 ||
      selection.status !== "GATEWAY_TRUST_NATIVE_TOOL_PACKAGE_ORIGINAL_SELECTION_REVIEWED" ||
      selection.expectedInstallationGraphSha256 !== graphSha256 ||
      selection.selectedSnapshotCount !== selected.size ||
      selection.packageFilesVerified !== false ||
      selection.patchAppliedVerified !== false ||
      !Array.isArray(selection.originals) ||
      selection.originals.length > selected.size ||
      sha({ selectionSha256: selection.selectionSha256, originals: selection.originals }) !==
        selection.originalSelectionSha256
    )
      fail("独立原件选择证据变化");
  }
  /** @type {Map<string, OriginalArchive | null>} 精确快照到原始归档证据 */
  const originals = new Map();
  /** @type {Map<string, ReturnType<typeof deriveNativeToolFixedPatchInventory>>} 已独立绑定的固定补丁预期清单 */
  const fixedPatched = new Map();
  /** @type {Set<string>} 已登记原始归档完整性 */
  const archives = new Set();
  for (const request of selection?.originals ?? []) {
    if (
      archives.has(request.integrity) ||
      request.snapshots.length === 0 ||
      request.snapshots.length > selected.size
    )
      fail("重复原件或空快照");
    archives.add(request.integrity);
    const original = request.original;
    if (
      original &&
      (original.status !== "GATEWAY_TRUST_NATIVE_TOOL_PACKAGE_ORIGINAL_REVIEWED" ||
        original.name !== request.name ||
        original.version !== request.version ||
        original.integrity !== request.integrity ||
        original.patchHash !== null ||
        original.packageArchiveIntegrityMatched !== true ||
        original.packageArchiveInventoryReviewed !== true ||
        original.packageFilesVerified !== false ||
        original.patchAppliedVerified !== false ||
        sha(original.entries) !== original.inventorySha256)
    )
      fail("独立原件清单证据不一致");
    const fixedPatchSelected = request.snapshots.some(
      (reference) => reference.patchHash === nativeToolFixedPatchHash,
    );
    const patchIdentity = {
      name: request.name,
      version: request.version,
      integrity: request.integrity,
      patchHash: nativeToolFixedPatchHash,
    };
    /** @type {ReturnType<typeof deriveNativeToolFixedPatchInventory> | undefined} 固定补丁派生清单 */
    let patchedInventory;
    if (fixedPatchSelected) {
      const material = verifyNativeToolFixedPatchMaterial(
        request.fixedPatchMaterial,
        patchIdentity,
      );
      if (selection?.sourceCommit !== material.sourceCommit) fail("固定补丁与选定构建来源不一致");
      if (original)
        patchedInventory = deriveNativeToolFixedPatchInventory(original, material, patchIdentity);
    } else if (request.fixedPatchMaterial !== undefined) fail("未选定固定补丁却存在补丁材料");
    for (const reference of request.snapshots) {
      const node = selected.get(reference.snapshot);
      if (
        !node ||
        originals.has(reference.snapshot) ||
        node.name !== request.name ||
        node.version !== request.version ||
        node.integrity !== request.integrity ||
        node.patchHash !== reference.patchHash ||
        node.required !== reference.required
      )
        fail("独立原件与已绑定快照不一致");
      originals.set(reference.snapshot, original);
      if (reference.patchHash === nativeToolFixedPatchHash && patchedInventory)
        fixedPatched.set(reference.snapshot, patchedInventory);
    }
  }
  if (originals.size !== selected.size) fail("独立原件选择缺少已绑定快照");
  let matchedUnpatchedSlotCount = 0;
  let matchedFileCount = 0;
  let unboundSlotCount = 0;
  let missingOriginalSlotCount = 0;
  let patchedSlotCount = 0;
  let missingPatchedOriginalSlotCount = 0;
  let matchedPatchedSlotCount = 0;
  let matchedPatchedFileCount = 0;
  let comparedEntryCount = 0;
  let comparedPathBytes = 0;
  /** @param {string} path 已比较的相对路径 */
  function account(path) {
    if (
      ++comparedEntryCount > entryLimit ||
      (comparedPathBytes += Buffer.byteLength(path)) > pathLimit
    )
      fail("累计实际包比较预算");
  }
  /** @type {Array<readonly [string, string|null, string, string|null, number]>} 仅用于同次比较摘要的分类记录 */
  const evidence = [];
  for (const row of ordered) {
    if (row.snapshot === null) {
      unboundSlotCount++;
      evidence.push([row.location, null, "UNBOUND", null, 0]);
      continue;
    }
    const node = selected.get(row.snapshot);
    const original = originals.get(row.snapshot);
    if (!node || original === undefined) fail("已绑定快照缺少原件状态");
    if (node.patchHash !== null) {
      patchedSlotCount++;
      if (!original) missingPatchedOriginalSlotCount++;
      const expectedPatch = fixedPatched.get(row.snapshot);
      if (expectedPatch) {
        const count = matchPackage(expectedPatch, row, model, account);
        matchedPatchedSlotCount++;
        matchedPatchedFileCount += count;
        evidence.push([
          row.location,
          row.snapshot,
          "MATCHED_FIXED_PATCH",
          expectedPatch.inventorySha256,
          count,
        ]);
      } else {
        if (original && node.patchHash === nativeToolFixedPatchHash) fail("固定补丁缺少派生清单");
        evidence.push([
          row.location,
          row.snapshot,
          "PATCH_PENDING",
          original?.inventorySha256 ?? null,
          0,
        ]);
      }
    } else if (!original) {
      missingOriginalSlotCount++;
      evidence.push([row.location, row.snapshot, "ORIGINAL_MISSING", null, 0]);
    } else {
      const count = matchPackage(original, row, model, account);
      matchedUnpatchedSlotCount++;
      matchedFileCount += count;
      evidence.push([
        row.location,
        row.snapshot,
        "MATCHED_UNPATCHED",
        original.inventorySha256,
        count,
      ]);
    }
  }
  const originalSelectionSha256 = selection?.originalSelectionSha256 ?? null;
  const packageFileComparisonSha256 = sha({
    rosterSha256,
    graphSha256,
    originalSelectionSha256,
    evidence,
  });
  const components = ordered.map((row, index) => {
    const [location, snapshot, comparison, inventorySha256] = evidence[index];
    if (location !== row.location || snapshot !== row.snapshot) fail("同次组件身份");
    const node = snapshot === null ? undefined : selected.get(snapshot);
    const original = snapshot === null ? undefined : originals.get(snapshot);
    const matched =
      comparison === "MATCHED_UNPATCHED"
        ? (original ?? undefined)
        : comparison === "MATCHED_FIXED_PATCH" && snapshot !== null
          ? fixedPatched.get(snapshot)
          : undefined;
    if (matched && matched.inventorySha256 !== inventorySha256) fail("同次组件清单身份");
    return projectNativeToolComponent(row, comparison, node, original, matched);
  });
  const npmComponentEvidence = sealNativeToolComponentInventory(
    components,
    packageFileComparisonSha256,
  );
  return Object.freeze({
    status: "GATEWAY_TRUST_NATIVE_TOOL_PACKAGE_FILES_COMPARED",
    installationRosterSha256: rosterSha256,
    expectedInstallationGraphSha256: graphSha256,
    originalSelectionSha256,
    packageFileComparisonSha256,
    npmComponentEvidence,
    selectedSnapshotCount: selected.size,
    matchedUnpatchedSlotCount,
    matchedFileCount,
    comparedEntryCount,
    comparedPathBytes,
    unboundSlotCount,
    missingOriginalSlotCount,
    patchedSlotCount,
    missingPatchedOriginalSlotCount,
    matchedPatchedSlotCount,
    matchedPatchedFileCount,
    pendingPatchedSlotCount: patchedSlotCount - matchedPatchedSlotCount,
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
  });
}
