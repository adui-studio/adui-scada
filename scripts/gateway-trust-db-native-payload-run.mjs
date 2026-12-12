import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { reviewGatewayTrustNativeToolPayloadArchive } from "./gateway-trust-db-native-archive.mjs";
import {
  readNativeToolBaseMaterials,
  reviewNativeToolBaseMaterials,
  runGatewayTrustNativeToolBase,
} from "./gateway-trust-db-native-base.mjs";

const confirmation = "--confirm-review-gateway-trust-native-tool-payload";
class NativeToolPayloadRunError extends Error {}

/** @param {string} reason 固定脱敏阶段 @returns {never} 不返回 */
function fail(reason) {
  throw new NativeToolPayloadRunError("可信采集原生工具载荷复验失败：" + reason);
}

/** @typedef {Parameters<typeof runGatewayTrustNativeToolBase>[2]} BasePorts 既有基础层编排接口 */
/** @typedef {Omit<BasePorts, "exportPorts"> & {exportPorts: Omit<BasePorts["exportPorts"], "reviewArchive">, readInput: (root: string) => unknown}} PayloadPorts 固定内部取证依赖，不允许替换归档载荷审核器 */

/** 独立固定输入、基础层、同次镜像字节及回执全部复验后才返回有限载荷证据。
 * @param {string} root 固定仓库根目录
 * @param {Buffer} originalReport 原构建报告
 * @param {PayloadPorts} ports 内部装配及离线测试依赖
 * @param {Parameters<typeof reviewGatewayTrustNativeToolPayloadArchive>[5]} [expectedGraph] 独立固定锁预期图
 * @param {Parameters<typeof reviewGatewayTrustNativeToolPayloadArchive>[6]} [expectedInstallationGraph] 独立五导入器候选图
 * @param {Parameters<typeof reviewGatewayTrustNativeToolPayloadArchive>[7]} [loadOriginals] 内部独立包原件审核端口
 */
export async function runGatewayTrustNativeToolPayload(
  root,
  originalReport,
  ports,
  expectedGraph,
  expectedInstallationGraph,
  loadOriginals,
) {
  let stage = "独立固定构建输入复验";
  /** @type {readonly string[] | undefined} 独立运行基础层 DiffID */
  let baseDiffIds;
  /** @type {ReturnType<typeof reviewGatewayTrustNativeToolPayloadArchive> | undefined} 同次实际归档载荷证据 */
  let proof;
  try {
    if (
      loadOriginals !== undefined &&
      (typeof loadOriginals !== "function" || expectedInstallationGraph === undefined)
    )
      fail("包文件比较缺少独立安装名册");
    if (expectedInstallationGraph !== undefined && expectedGraph === undefined)
      fail("安装名册审核缺少独立三工具图");
    const input = ports.readInput(root);
    stage = "原构建及独立基础镜像证据复验";
    const report = await runGatewayTrustNativeToolBase(root, originalReport, {
      ...ports,
      reviewBases: (materials) => {
        const bases = ports.reviewBases(materials);
        baseDiffIds = Object.freeze([...bases.runtime.diffIds]);
        return bases;
      },
      exportPorts: {
        ...ports.exportPorts,
        reviewArchive: (archive, metadata, inspect) => {
          stage = "同次原始 OCI 与固定新增载荷审核";
          if (proof || !baseDiffIds) fail("缺少独立基础层或重复审核");
          proof = reviewGatewayTrustNativeToolPayloadArchive(
            archive,
            metadata,
            inspect,
            baseDiffIds,
            input,
            expectedGraph,
            expectedInstallationGraph,
            loadOriginals,
          );
          stage = "镜像身份、原始回执与基础证据后置复核及归档回收";
          return proof;
        },
      },
    });
    if (
      !proof ||
      proof.addedPayloadPolicyVerified !== true ||
      proof.fixedInputEvidenceMatched !== true ||
      proof.fixedToolFilesMatched !== true ||
      proof.fixedEntryFileMatched !== true ||
      proof.addedPayloadLayerCount !== report.candidateAddedLayerCount ||
      report.runtimeBaseLayerPrefixVerified !== true
    )
      fail("缺少同次固定载荷证据");
    if (expectedGraph !== undefined && proof.actualToolGraphMatched !== true)
      fail("缺少同次实际工具依赖图证据");
    if (
      expectedInstallationGraph !== undefined &&
      proof.actualInstallationRosterEnumerated !== true
    )
      fail("缺少同次安装名册证据");
    if (loadOriginals !== undefined && !proof.installationRosterEvidence?.packageFileEvidence)
      fail("缺少同次包文件比较证据");
    return Object.freeze({
      ...proof,
      ...report,
      status: "GATEWAY_TRUST_NATIVE_TOOL_FIXED_PAYLOAD_REVIEWED",
      filesystemSemanticsVerified: false,
      dependencyClosureVerified: false,
      imageContentVerified: false,
      imageSecurityVerified: false,
      toolImageApproved: false,
      startupAdmitted: false,
      databaseAdmissionPassed: false,
      databaseWriteAdmitted: false,
      productionAdmitted: false,
    });
  } catch (error) {
    if (error instanceof NativeToolPayloadRunError) throw error;
    fail(stage);
  }
}

/** @param {string[]} args 唯一显式确认参数 */
export function requireNativeToolPayloadConfirmation(args) {
  if (args.length !== 1 || args[0] !== confirmation) fail("需要唯一固定确认参数");
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    requireNativeToolPayloadConfirmation(process.argv.slice(2));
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
    const report = await runGatewayTrustNativeToolPayload(
      resolve(import.meta.dirname, ".."),
      original,
      {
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
      (error instanceof NativeToolPayloadRunError
        ? error.message
        : "可信采集原生工具载荷复验未完成，外部异常已脱敏") + "\n",
    );
    process.exitCode = 1;
  }
}
