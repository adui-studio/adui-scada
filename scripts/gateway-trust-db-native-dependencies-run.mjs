import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { isDeepStrictEqual } from "node:util";
import { bindNativeToolDependencyLock } from "./gateway-trust-db-native-dependencies.mjs";
import { readPinnedNativeToolLock } from "./gateway-trust-db-native-lock.mjs";
import { runGatewayTrustNativeToolPayload } from "./gateway-trust-db-native-payload-run.mjs";
import {
  readNativeToolBaseMaterials,
  reviewNativeToolBaseMaterials,
} from "./gateway-trust-db-native-base.mjs";

const confirmation = "--confirm-review-gateway-trust-native-tool-dependencies";
class NativeToolDependenciesError extends Error {}

/** @param {string} reason 固定脱敏阶段 @returns {never} 不返回 */
function fail(reason) {
  throw new NativeToolDependenciesError("可信采集原生工具实际依赖图复验失败：" + reason);
}

/** @typedef {Parameters<typeof runGatewayTrustNativeToolPayload>[2] & {readLock: typeof readPinnedNativeToolLock}} DependencyPorts 固定内部取证依赖 */

/** 复用同次原始 OCI、基础层、载荷与回执审核，独立绑定固定锁前后证据。
 * @param {string} root 固定仓库根目录
 * @param {Buffer} originalReport 原构建报告
 * @param {DependencyPorts} ports 固定内部装配及离线测试依赖
 */
export async function runGatewayTrustNativeToolDependencies(root, originalReport, ports) {
  let stage = "独立固定锁与构建输入复验";
  try {
    const before = structuredClone(ports.readLock(root));
    const input = ports.readInput(root);
    const graph = bindNativeToolDependencyLock(input, before);
    stage = "同次原始镜像依赖图、载荷及回执复验";
    const report = await runGatewayTrustNativeToolPayload(
      root,
      originalReport,
      { ...ports, readInput: () => input },
      graph,
    );
    if (
      report.actualToolGraphMatched !== true ||
      Object.getOwnPropertyDescriptor(report, "archiveReclaimed")?.value !== true ||
      report.runtimeBaseLayerPrefixVerified !== true
    )
      fail("缺少同次实际工具图或归档回收证据");
    stage = "独立固定锁后置复验";
    if (!isDeepStrictEqual(before, ports.readLock(root))) fail("独立固定锁证据变化");
    return Object.freeze({
      ...report,
      status: "GATEWAY_TRUST_NATIVE_TOOL_ACTUAL_GRAPH_REVIEWED",
      expectedLockGraphSha256: before.graphSha256,
      expectedLockEvidenceRechecked: true,
      actualDependencyGraphVerified: false,
      dependencyClosureVerified: false,
      packageFilesVerified: false,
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
    if (error instanceof NativeToolDependenciesError) throw error;
    fail(stage);
  }
}

/** @param {string[]} args 唯一显式确认参数 */
export function requireNativeToolDependenciesConfirmation(args) {
  if (args.length !== 1 || args[0] !== confirmation) fail("需要唯一固定确认参数");
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    requireNativeToolDependenciesConfirmation(process.argv.slice(2));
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
    const report = await runGatewayTrustNativeToolDependencies(
      resolve(import.meta.dirname, ".."),
      original,
      {
        readLock: readPinnedNativeToolLock,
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
      (error instanceof NativeToolDependenciesError
        ? error.message
        : "可信采集原生工具实际依赖图复验未完成，外部异常已脱敏") + "\n",
    );
    process.exitCode = 1;
  }
}
