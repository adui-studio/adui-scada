import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { reviewGatewayTrustNativeToolFilesystemArchive } from "./gateway-trust-db-native-archive.mjs";
import {
  readNativeToolBaseMaterials,
  reviewNativeToolBaseMaterials,
  runGatewayTrustNativeToolBase,
} from "./gateway-trust-db-native-base.mjs";

const confirmation = "--confirm-review-gateway-trust-native-tool-filesystem";
class NativeToolFilesystemRunError extends Error {}

/** @param {string} reason 固定脱敏阶段 @returns {never} 不返回 */
function fail(reason) {
  throw new NativeToolFilesystemRunError("可信采集原生工具文件系统复验失败：" + reason);
}

/** @typedef {Parameters<typeof runGatewayTrustNativeToolBase>[2]} BasePorts 既有基础层编排接口 */
/** @typedef {Omit<BasePorts, "exportPorts"> & {exportPorts: Omit<BasePorts["exportPorts"], "reviewArchive">}} FilesystemPorts 只允许既有证据及导出依赖，不接受可替换的文件系统审核器 */

/** 同次导出及基础证据全部复核、临时归档回收后才返回有限文件系统模型证据。
 * @param {string} root 固定仓库根目录
 * @param {Buffer} originalReport 原构建报告
 * @param {FilesystemPorts} ports 内部装配及离线测试依赖
 */
export async function runGatewayTrustNativeToolFilesystem(root, originalReport, ports) {
  let stage = "原构建及独立基础镜像证据复验";
  /** @type {ReturnType<typeof reviewGatewayTrustNativeToolFilesystemArchive> | undefined} 同次实际归档审核结果 */
  let proof;
  try {
    const report = await runGatewayTrustNativeToolBase(root, originalReport, {
      ...ports,
      exportPorts: {
        ...ports.exportPorts,
        reviewArchive: (archive, metadata, inspect) => {
          stage = "同次原始 OCI 与内层文件系统审核";
          if (proof) fail("同次归档重复审核");
          proof = reviewGatewayTrustNativeToolFilesystemArchive(archive, metadata, inspect);
          stage = "镜像身份、基础层前缀、原始证据后置复核及归档回收";
          return proof;
        },
      },
    });
    if (
      !proof ||
      proof.modeledLayerCount !== proof.layerCount ||
      proof.innerTarModelVerified !== true ||
      proof.dependencyLinkTargetsVerified !== true
    )
      fail("缺少同次内层文件系统证据");
    return Object.freeze({
      ...proof,
      ...report,
      status: "GATEWAY_TRUST_NATIVE_TOOL_FILESYSTEM_MODEL_REVIEWED",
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
    if (error instanceof NativeToolFilesystemRunError) throw error;
    fail(stage);
  }
}

/** @param {string[]} args 仅允许唯一显式确认参数 */
export function requireNativeToolFilesystemConfirmation(args) {
  if (args.length !== 1 || args[0] !== confirmation) fail("需要唯一固定确认参数");
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    requireNativeToolFilesystemConfirmation(process.argv.slice(2));
    const { readOriginalReport, reviewRetainedNativeToolBuildEvidence } =
      await import("./gateway-trust-db-native-receipt.mjs");
    let original;
    try {
      original = readOriginalReport();
    } catch {
      fail("原构建报告标准输入");
    }
    const { fixedDirectory, readBounded } = await import("./gateway-trust-db-native-build-run.mjs");
    const { createLocalDockerRunner } = await import("./docker-opcua-lab.mjs");
    const report = await runGatewayTrustNativeToolFilesystem(
      resolve(import.meta.dirname, ".."),
      original,
      {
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
      (error instanceof NativeToolFilesystemRunError
        ? error.message
        : "可信采集原生工具文件系统复验未完成，外部异常已脱敏") + "\n",
    );
    process.exitCode = 1;
  }
}
