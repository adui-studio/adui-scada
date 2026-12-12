import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import {
  readPinnedNativeToolLock,
  readPinnedNativeToolInstallationLock,
} from "./gateway-trust-db-native-lock.mjs";
import { runGatewayTrustNativeToolInstallationRoster } from "./gateway-trust-db-native-installation-roster-run.mjs";
import {
  readNativeToolBaseMaterials,
  reviewNativeToolBaseMaterials,
} from "./gateway-trust-db-native-base.mjs";

const confirmation = "--confirm-review-gateway-trust-native-tool-package-files";
class NativeToolPackageFilesRunError extends Error {}

/** @param {string} reason 固定脱敏阶段 @returns {never} 不返回 */
function fail(reason) {
  throw new NativeToolPackageFilesRunError("可信采集原生工具包文件复验失败：" + reason);
}

/** @param {string[]} args 唯一显式确认参数 */
export function requireNativeToolPackageFilesConfirmation(args) {
  if (args.length !== 1 || args[0] !== confirmation) fail("需要唯一固定确认参数");
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    requireNativeToolPackageFilesConfirmation(process.argv.slice(2));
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
      { fixedDirectory, readBounded },
    );
    process.stdout.write(JSON.stringify(report) + "\n");
  } catch (error) {
    process.stderr.write(
      (error instanceof NativeToolPackageFilesRunError
        ? error.message
        : "可信采集原生工具包文件复验未完成，外部异常已脱敏") + "\n",
    );
    process.exitCode = 1;
  }
}
