import { createHash } from "node:crypto";
import { lstatSync, realpathSync } from "node:fs";
import { join } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { bindNativeToolInstallationLock } from "./gateway-trust-db-native-installation-roster.mjs";
import { reviewNativeToolPackageArchive } from "./gateway-trust-db-native-package-archive.mjs";
import {
  bindNativeToolFixedPatchMaterial,
  nativeToolFixedPatchHash,
} from "./gateway-trust-db-native-package-patch.mjs";

const archiveLimit = 128 * 1024 * 1024;
const totalArchiveLimit = 512 * 1024 * 1024;
const totalExpandedLimit = 1024 * 1024 * 1024;
const totalEntryLimit = 300000;
const totalPathLimit = 64 * 1024 * 1024;
const snapshotLimit = 3000;
const selectionLimit = 1024 * 1024;
const namePattern = /^(?:@[a-z0-9_.-]+\/)?[a-z0-9_.-]+$/u;
const versionPattern = /^[0-9]+\.[0-9]+\.[0-9]+(?:[-+][a-zA-Z0-9.+-]+)?$/u;

/** @typedef {Parameters<typeof bindNativeToolInstallationLock>[1]} InstallationProof 独立锁报告 */
/** @typedef {{snapshot: string, patchHash: string | null, required: boolean}} SnapshotReference 选中完整快照 */
/** @typedef {{archiveName: string, name: string, version: string, integrity: string, snapshots: SnapshotReference[]}} ArchiveRequest 独立原件请求 */
/** @typedef {(archiveName: string, limit: number) => unknown} ArchiveReader 受限原件读取端口，undefined 仅表示明确缺失 */
/** @typedef {{readInput: (root: string) => unknown, readInstallationLock: (root: string) => InstallationProof, fixedDirectory: (path: string) => string, readBounded: (path: string, limit: number) => unknown}} OriginalPorts 固定材料和原件读取端口 */

class NativeToolPackageOriginalsError extends Error {}

/** @param {string} reason 固定脱敏原因 @returns {never} 不返回 */
function fail(reason) {
  throw new NativeToolPackageOriginalsError("可信采集原生工具包原件绑定失败：" + reason);
}

/** @param {string} left 左侧文本 @param {string} right 右侧文本 */
function compare(left, right) {
  return left < right ? -1 : left > right ? 1 : 0;
}

/** @param {unknown} value 规范 SHA-512 SRI */
function archiveName(value) {
  if (typeof value !== "string" || value.length !== 95 || !value.startsWith("sha512-"))
    fail("锁原件完整性格式");
  const digest = Buffer.from(value.slice(7), "base64");
  if (digest.length !== 64 || "sha512-" + digest.toString("base64") !== value)
    fail("锁原件完整性格式");
  return "sha512-" + digest.toString("hex") + ".tgz";
}

/** 仅选择完整锁快照，不根据包名、版本或安装槽位拼写猜测 peer 或补丁身份。
 * @param {unknown} input 独立固定构建输入
 * @param {InstallationProof} proof 独立固定锁证据
 * @param {unknown} selectedSnapshots 待核对的完整快照集合，尚不证明实际安装
 * @param {ArchiveReader} readOriginal 内部原件读取端口
 */
export function reviewNativeToolPackageOriginals(input, proof, selectedSnapshots, readOriginal) {
  let graph;
  try {
    graph = bindNativeToolInstallationLock(input, proof);
  } catch {
    fail("独立固定锁与构建输入");
  }
  if (
    !Array.isArray(graph.nodes) ||
    graph.nodes.length === 0 ||
    graph.nodes.length > snapshotLimit ||
    !Array.isArray(graph.excludedSnapshots)
  )
    fail("锁候选范围");
  const nodes = new Map(graph.nodes.map((node) => [node.snapshot, node]));
  if (
    nodes.size !== graph.nodes.length ||
    !Array.isArray(selectedSnapshots) ||
    selectedSnapshots.length === 0 ||
    selectedSnapshots.length > snapshotLimit
  )
    fail("快照选择范围");
  /** @type {Set<string>} 选定完整快照 */
  const selected = new Set();
  /** @type {Map<string, ArchiveRequest>} 按原始 SHA-512 合并重复上下文 */
  const requests = new Map();
  let selectionBytes = 0;
  let patchedSnapshotCount = 0;
  for (const snapshot of selectedSnapshots) {
    if (
      typeof snapshot !== "string" ||
      snapshot.length === 0 ||
      snapshot.length > 8192 ||
      (selectionBytes += Buffer.byteLength(snapshot)) > selectionLimit ||
      selected.has(snapshot)
    )
      fail("重复或非法快照选择");
    const node = nodes.get(snapshot);
    if (!node || graph.excludedSnapshots.includes(snapshot)) fail("快照不在兼容候选范围");
    const { name, version, integrity, patchHash, required } = node;
    if (
      typeof name !== "string" ||
      name.length > 214 ||
      name.match(namePattern)?.[0] !== name ||
      name.split("/").some((part) => part === "." || part === "..") ||
      typeof version !== "string" ||
      version.length > 128 ||
      version.match(versionPattern)?.[0] !== version ||
      typeof required !== "boolean" ||
      !(
        patchHash === null ||
        (typeof patchHash === "string" &&
          patchHash.length === 64 &&
          /^[a-f0-9]{64}$/u.test(patchHash))
      )
    )
      fail("锁包身份或补丁标识");
    const filename = archiveName(integrity);
    const request = requests.get(filename) ?? {
      archiveName: filename,
      name,
      version,
      integrity,
      snapshots: [],
    };
    if (request.name !== name || request.version !== version || request.integrity !== integrity)
      fail("相同原件摘要的包身份冲突");
    request.snapshots.push({ snapshot, patchHash, required });
    requests.set(filename, request);
    selected.add(snapshot);
    if (patchHash !== null) patchedSnapshotCount++;
  }
  // 先完整检查所有请求，再读取任何原件；输入顺序不影响绑定摘要。
  const plan = [...requests.values()]
    .sort((a, b) => compare(a.archiveName, b.archiveName))
    .map((request) => {
      const fixedPatchMaterial = request.snapshots.some(
        (row) => row.patchHash === nativeToolFixedPatchHash,
      )
        ? bindNativeToolFixedPatchMaterial(input, {
            name: request.name,
            version: request.version,
            integrity: request.integrity,
            patchHash: nativeToolFixedPatchHash,
          })
        : undefined;
      return Object.freeze({
        ...request,
        snapshots: Object.freeze(
          request.snapshots
            .sort((a, b) => compare(a.snapshot, b.snapshot))
            .map((row) => Object.freeze(row)),
        ),
        ...(fixedPatchMaterial === undefined ? {} : { fixedPatchMaterial }),
      });
    });
  const selectionSha256 = createHash("sha256")
    .update(
      JSON.stringify({
        sourceCommit: proof.sourceCommit,
        lock: proof.lock,
        graphSha256: proof.installationGraphSha256,
        plan,
      }),
    )
    .digest("hex");
  const sourceCommit = proof.sourceCommit;
  const expectedInstallationGraphSha256 = proof.installationGraphSha256;
  let archiveBytes = 0;
  let expandedBytes = 0;
  let entryCount = 0;
  let pathBytes = 0;
  let missingRequiredCandidateSnapshotCount = 0;
  let missingOptionalCandidateSnapshotCount = 0;
  const originals = plan.map((request) => {
    let raw;
    const limit = Math.min(archiveLimit, totalArchiveLimit - archiveBytes);
    try {
      raw = readOriginal(request.archiveName, limit);
    } catch (error) {
      if (error instanceof NativeToolPackageOriginalsError) throw error;
      fail("独立原件读取");
    }
    if (raw === undefined) {
      for (const reference of request.snapshots) {
        if (reference.required) missingRequiredCandidateSnapshotCount++;
        else missingOptionalCandidateSnapshotCount++;
      }
      return Object.freeze({ ...request, original: null });
    }
    if (
      !Buffer.isBuffer(raw) ||
      raw.buffer instanceof SharedArrayBuffer ||
      raw.length === 0 ||
      raw.length > limit
    )
      fail("原件字节预算或类型");
    let original;
    try {
      // 原始归档只核验未应用补丁的字节；每个快照仍独立保留补丁标识。
      original = reviewNativeToolPackageArchive(raw, {
        name: request.name,
        version: request.version,
        integrity: request.integrity,
        patchHash: null,
      });
    } catch {
      fail("独立原件摘要或内容审核");
    }
    archiveBytes += original.archiveBytes;
    expandedBytes += original.expandedBytes;
    entryCount += original.entries.length;
    for (const entry of original.entries) pathBytes += Buffer.byteLength(entry.path);
    if (
      expandedBytes > totalExpandedLimit ||
      entryCount > totalEntryLimit ||
      pathBytes > totalPathLimit
    )
      fail("累计原件清单或解压预算");
    return Object.freeze({ ...request, original });
  });
  const reviewedArchiveCount = originals.filter((row) => row.original !== null).length;
  const missingArchiveCount = originals.length - reviewedArchiveCount;
  const missingSelectedSnapshotCount =
    missingRequiredCandidateSnapshotCount + missingOptionalCandidateSnapshotCount;
  return Object.freeze({
    status: "GATEWAY_TRUST_NATIVE_TOOL_PACKAGE_ORIGINAL_SELECTION_REVIEWED",
    sourceCommit,
    expectedInstallationGraphSha256,
    selectionSha256,
    originalSelectionSha256: createHash("sha256")
      .update(JSON.stringify({ selectionSha256, originals }))
      .digest("hex"),
    selectedSnapshotCount: selected.size,
    unselectedCandidateSnapshotCount: nodes.size - selected.size,
    selectedPatchedSnapshotCount: patchedSnapshotCount,
    selectedArchiveCount: plan.length,
    reviewedArchiveCount,
    missingArchiveCount,
    missingSelectedSnapshotCount,
    missingRequiredCandidateSnapshotCount,
    missingOptionalCandidateSnapshotCount,
    archiveBytes,
    expandedBytes,
    entryCount,
    pathBytes,
    originals: Object.freeze(originals),
    selectedOriginalsComplete: missingArchiveCount === 0,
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

/** 仅在固定独立目录逐项读取选中原件；不扫描安装目录或缓存，不下载或创建文件。
 * @param {string} root 仓库根目录
 * @param {unknown} selectedSnapshots 待核对完整快照集合
 * @param {OriginalPorts} ports 内部固定装配或离线回归端口
 */
export function runGatewayTrustNativeToolPackageOriginals(root, selectedSnapshots, ports) {
  let stage = "独立固定锁与构建输入复验";
  try {
    const input = structuredClone(ports.readInput(root));
    const proof = structuredClone(ports.readInstallationLock(root));
    stage = "固定独立原件目录";
    const artifacts = join(realpathSync(root), ".artifacts");
    const parent = join(artifacts, "gateway-trust-native-tool");
    const directory = join(parent, "package-originals");
    const directories = [artifacts, parent, directory];
    function identities() {
      return directories.map((path) => {
        ports.fixedDirectory(path);
        const stat = lstatSync(path);
        return [stat.dev, stat.ino, stat.mtimeMs, stat.ctimeMs];
      });
    }
    const before = identities();
    function recheck() {
      if (!isDeepStrictEqual(before, identities())) fail("独立原件目录变化");
    }
    stage = "选定原件绑定与读取";
    const result = reviewNativeToolPackageOriginals(
      input,
      proof,
      selectedSnapshots,
      (filename, limit) => {
        recheck();
        const path = join(directory, filename);
        const raw =
          lstatSync(path, { throwIfNoEntry: false }) === undefined
            ? undefined
            : ports.readBounded(path, limit);
        recheck();
        return raw;
      },
    );
    stage = "独立固定锁、构建输入与目录后置复验";
    const inputAfter = ports.readInput(root);
    const proofAfter = ports.readInstallationLock(root);
    if (!isDeepStrictEqual(input, inputAfter) || !isDeepStrictEqual(proof, proofAfter))
      fail("独立固定锁或构建输入变化");
    recheck();
    return Object.freeze({
      ...result,
      fixedInputEvidenceRechecked: true,
      expectedInstallationLockEvidenceRechecked: true,
      localOriginalDirectoryRechecked: true,
    });
  } catch (error) {
    if (error instanceof NativeToolPackageOriginalsError) throw error;
    fail(stage);
  }
}

/** 固定真实材料读取器由后续同次名册编排调用，不新增独立真实操作入口。
 * @param {string} root 仓库根目录
 * @param {unknown} selectedSnapshots 同次已绑定待核对快照，仍须上层证明其归属
 */
export async function readGatewayTrustNativeToolPackageOriginals(root, selectedSnapshots) {
  try {
    const { readPinnedNativeToolInstallationLock } =
      await import("./gateway-trust-db-native-lock.mjs");
    const { readNativeToolBuildInputEvidence } =
      await import("./gateway-trust-db-native-receipt.mjs");
    const { fixedDirectory, readBounded } = await import("./gateway-trust-db-native-build-run.mjs");
    return runGatewayTrustNativeToolPackageOriginals(root, selectedSnapshots, {
      readInput: (path) => readNativeToolBuildInputEvidence(path).report,
      readInstallationLock: readPinnedNativeToolInstallationLock,
      fixedDirectory,
      readBounded,
    });
  } catch (error) {
    if (error instanceof NativeToolPackageOriginalsError) throw error;
    fail("固定原件读取装配");
  }
}
