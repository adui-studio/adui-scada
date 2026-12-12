import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { isDeepStrictEqual } from "node:util";
import { bindNativeToolDependencyLock } from "./gateway-trust-db-native-dependencies.mjs";
import { bindNativeToolInstallationLock } from "./gateway-trust-db-native-installation-roster.mjs";
import {
  readPinnedNativeToolLock,
  readPinnedNativeToolInstallationLock,
} from "./gateway-trust-db-native-lock.mjs";
import { runGatewayTrustNativeToolPackageOriginals } from "./gateway-trust-db-native-package-originals.mjs";
import { sealNativeToolComponentInventory } from "./gateway-trust-db-native-sbom.mjs";
import { runGatewayTrustNativeToolPayload } from "./gateway-trust-db-native-payload-run.mjs";
import {
  readNativeToolBaseMaterials,
  reviewNativeToolBaseMaterials,
} from "./gateway-trust-db-native-base.mjs";

const confirmation = "--confirm-review-gateway-trust-native-tool-installation-roster";
class NativeToolInstallationRosterRunError extends Error {}

/** @param {string} reason 固定脱敏阶段 @returns {never} 不返回 */
function fail(reason) {
  throw new NativeToolInstallationRosterRunError("可信采集原生工具安装名册复验失败：" + reason);
}

/** @typedef {Parameters<typeof runGatewayTrustNativeToolPayload>[2] & {readLock: (root: string) => Parameters<typeof bindNativeToolDependencyLock>[1], readInstallationLock: (root: string) => Parameters<typeof bindNativeToolInstallationLock>[1]}} InstallationPorts 固定内部取证依赖 */

/** @typedef {Pick<Parameters<typeof runGatewayTrustNativeToolPackageOriginals>[2], "fixedDirectory" | "readBounded">} PackageOriginalPorts 固定独立原件文件读取端口 */

/**
 * 同次归档保留三工具审核，再枚举五导入器候选范围，并可选独立复核原件。
 * @param {string} root 固定仓库根目录
 * @param {Buffer} originalReport 原构建报告
 * @param {InstallationPorts} ports 内部固定装配及离线测试依赖
 * @param {PackageOriginalPorts} [originalPorts] 独立原件目录端口，省略时保持原名册语义
 */
export async function runGatewayTrustNativeToolInstallationRoster(
  root,
  originalReport,
  ports,
  originalPorts,
) {
  let stage = "独立固定锁与构建输入复验";
  try {
    const before = structuredClone(ports.readLock(root));
    const installationBefore = structuredClone(ports.readInstallationLock(root));
    const input = structuredClone(ports.readInput(root));
    const graph = bindNativeToolDependencyLock(input, before);
    const installationGraph = bindNativeToolInstallationLock(input, installationBefore);
    /** @type {string | null} 同次已选原件集合摘要，零绑定时保持空值 */
    let originalSelectionSha256 = null;
    /** @type {Parameters<typeof runGatewayTrustNativeToolPayload>[5]} 同步封存原件端口 */
    const loadOriginals =
      originalPorts === undefined
        ? undefined
        : (snapshots) => {
            if (originalSelectionSha256 !== null) fail("重复同次原件审核");
            const selection = runGatewayTrustNativeToolPackageOriginals(root, snapshots, {
              fixedDirectory: originalPorts.fixedDirectory,
              readBounded: originalPorts.readBounded,
              readInput: (path) => {
                const current = ports.readInput(path);
                if (!isDeepStrictEqual(input, current)) fail("独立原件构建输入变化");
                return current;
              },
              readInstallationLock: (path) => {
                const current = ports.readInstallationLock(path);
                if (!isDeepStrictEqual(installationBefore, current)) fail("独立原件固定锁变化");
                return current;
              },
            });
            if (
              selection.fixedInputEvidenceRechecked !== true ||
              selection.expectedInstallationLockEvidenceRechecked !== true ||
              selection.localOriginalDirectoryRechecked !== true ||
              selection.expectedInstallationGraphSha256 !==
                installationBefore.installationGraphSha256
            )
              fail("缺少独立原件复验证据");
            originalSelectionSha256 = selection.originalSelectionSha256;
            return selection;
          };
    stage =
      originalPorts === undefined
        ? "同次原始 OCI 三工具图及安装名册复验"
        : "同次原始 OCI 三工具图、安装名册及包文件比较";
    const report = await runGatewayTrustNativeToolPayload(
      root,
      originalReport,
      { ...ports, readInput: () => input },
      graph,
      installationGraph,
      loadOriginals,
    );
    if (
      report.actualToolGraphMatched !== true ||
      report.actualInstallationRosterEnumerated !== true ||
      report.actualInstallationRosterVerified !== false ||
      report.runtimeBaseLayerPrefixVerified !== true ||
      report.baseEvidenceRechecked !== true ||
      Object.getOwnPropertyDescriptor(report, "archiveReclaimed")?.value !== true ||
      Object.getOwnPropertyDescriptor(report, "retainedEvidenceRechecked")?.value !== true
    )
      fail("缺少同次工具图、安装名册或后置证据");
    if (originalPorts !== undefined) {
      const roster = report.installationRosterEvidence;
      const evidence = roster?.packageFileEvidence;
      if (
        !roster ||
        !evidence ||
        evidence.status !== "GATEWAY_TRUST_NATIVE_TOOL_PACKAGE_FILES_COMPARED" ||
        evidence.installationRosterSha256 !== report.installationRosterSha256 ||
        evidence.expectedInstallationGraphSha256 !== installationBefore.installationGraphSha256 ||
        evidence.originalSelectionSha256 !== originalSelectionSha256 ||
        evidence.selectedSnapshotCount !== roster.boundSnapshotCount ||
        (evidence.selectedSnapshotCount === 0) !== (originalSelectionSha256 === null) ||
        evidence.unboundSlotCount !== roster.unboundCandidateSlotCount ||
        evidence.matchedUnpatchedSlotCount +
          evidence.missingOriginalSlotCount +
          evidence.patchedSlotCount !==
          roster.boundSnapshotCount ||
        evidence.matchedPatchedSlotCount + evidence.pendingPatchedSlotCount !==
          evidence.patchedSlotCount ||
        evidence.missingPatchedOriginalSlotCount > evidence.pendingPatchedSlotCount ||
        evidence.packageFilesVerified !== false ||
        evidence.patchAppliedVerified !== false
      )
        fail("缺少同次包文件分类或独立原件证据");
      const components = evidence.npmComponentEvidence;
      if (
        !components ||
        components.componentCount !== roster.actualSlotCount ||
        components.matchedComponentCount !==
          evidence.matchedUnpatchedSlotCount + evidence.matchedPatchedSlotCount ||
        components.licenseEvidenceCount !== components.matchedComponentCount ||
        !isDeepStrictEqual(
          components,
          sealNativeToolComponentInventory(
            components.components,
            evidence.packageFileComparisonSha256,
          ),
        )
      )
        fail("缺少同次组件或许可证据");
    }
    stage = "独立固定锁与构建输入后置复验";
    const after = ports.readLock(root);
    const installationAfter = ports.readInstallationLock(root);
    const inputAfter = ports.readInput(root);
    if (
      !isDeepStrictEqual(before, after) ||
      !isDeepStrictEqual(installationBefore, installationAfter) ||
      !isDeepStrictEqual(input, inputAfter)
    )
      fail("独立固定锁或构建输入证据变化");
    return Object.freeze({
      ...report,
      status:
        originalPorts === undefined
          ? "GATEWAY_TRUST_NATIVE_TOOL_INSTALLATION_ROSTER_REVIEWED"
          : "GATEWAY_TRUST_NATIVE_TOOL_PACKAGE_FILES_REVIEWED",
      ...(originalPorts === undefined
        ? {}
        : {
            packageOriginalEvidenceRechecked: originalSelectionSha256 !== null,
            patchAppliedVerified: false,
            sbomComplete: false,
            licenseReviewComplete: false,
            vulnerabilityReviewComplete: false,
            supplyChainVerified: false,
          }),
      expectedLockGraphSha256: before.graphSha256,
      expectedInstallationGraphSha256: installationBefore.installationGraphSha256,
      expectedLockEvidenceRechecked: true,
      expectedInstallationLockEvidenceRechecked: true,
      fixedInputEvidenceRechecked: true,
      actualInstallationRosterVerified: false,
      actualDependencyGraphVerified: false,
      dependencyClosureVerified: false,
      packageFilesVerified: false,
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
  } catch (error) {
    if (error instanceof NativeToolInstallationRosterRunError) throw error;
    fail(stage);
  }
}

/** @param {string[]} args 唯一显式确认参数 */
export function requireNativeToolInstallationRosterConfirmation(args) {
  if (args.length !== 1 || args[0] !== confirmation) fail("需要唯一固定确认参数");
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    requireNativeToolInstallationRosterConfirmation(process.argv.slice(2));
    const {
      readOriginalReport,
      reviewRetainedNativeToolBuildEvidence,
      readNativeToolBuildInputEvidence,
    } = await import("./gateway-trust-db-native-receipt.mjs");
    let original;
    try {
      original = readOriginalReport();
    } catch {
      fail("原构建报告标准输入");
    }
    const { fixedDirectory, readBounded } = await import("./gateway-trust-db-native-build-run.mjs");
    const { createLocalDockerRunner } = await import("./docker-opcua-lab.mjs");
    const report = await runGatewayTrustNativeToolInstallationRoster(
      resolve(import.meta.dirname, ".."),
      original,
      {
        readLock: readPinnedNativeToolLock,
        readInstallationLock: readPinnedNativeToolInstallationLock,
        readInput: (root) => readNativeToolBuildInputEvidence(root).report,
        readBases: (root) => readNativeToolBaseMaterials(root, fixedDirectory, readBounded),
        reviewBases: reviewNativeToolBaseMaterials,
        exportPorts: {
          reviewReceipt: reviewRetainedNativeToolBuildEvidence,
          createRunner: createLocalDockerRunner,
          readBounded,
        },
      },
    );
    process.stdout.write(JSON.stringify(report) + "\n");
  } catch (error) {
    process.stderr.write(
      (error instanceof NativeToolInstallationRosterRunError
        ? error.message
        : "可信采集原生工具安装名册复验未完成，外部异常已脱敏") + "\n",
    );
    process.exitCode = 1;
  }
}
