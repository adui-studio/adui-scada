import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import {
  bindNativeToolImageRisk,
  collectNativeToolImageRisk,
} from "./gateway-trust-db-native-image-risk.mjs";

const confirmation = "--confirm-review-gateway-trust-native-tool-image-risk";
class NativeToolImageRiskRunError extends Error {}

/** @param {string} reason 固定脱敏阶段 @returns {never} 不返回 */
function fail(reason) {
  throw new NativeToolImageRiskRunError("可信采集原生工具镜像风险审核失败：" + reason);
}

/** @param {string[]} args 唯一显式确认参数 */
export function requireNativeToolImageRiskConfirmation(args) {
  if (args.length !== 1 || args[0] !== confirmation) fail("需要唯一固定确认参数");
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    requireNativeToolImageRiskConfirmation(process.argv.slice(2));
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
    // 只修改本次 CLI 进程环境，不清除全局缓存或宿主配置。
    for (const key of Object.keys(process.env)) {
      const normalized = key.toUpperCase();
      if (/^(SCADA_|COMPOSE_|PG)/u.test(normalized) || normalized === "DATABASE_URL")
        delete process.env[key];
    }
    process.env.DOCKER_SCOUT_NO_CACHE = "true";
    const { fixedDirectory, readBounded } = await import("./gateway-trust-db-native-build-run.mjs");
    const { createLocalDockerRunner } = await import("./docker-opcua-lab.mjs");
    const { readPinnedNativeToolLock, readPinnedNativeToolInstallationLock } =
      await import("./gateway-trust-db-native-lock.mjs");
    const { runGatewayTrustNativeToolInstallationRoster } =
      await import("./gateway-trust-db-native-installation-roster-run.mjs");
    const { readNativeToolBaseMaterials, reviewNativeToolBaseMaterials } =
      await import("./gateway-trust-db-native-base.mjs");
    /** @type {{run?: Parameters<typeof collectNativeToolImageRisk>[2], report?: ReturnType<typeof collectNativeToolImageRisk>}} 同次固定扫描端口与未交付证据 */
    const scan = {};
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
          readBounded,
          createRunner: () => {
            if (scan.run) fail("重复本机连接装配");
            const runner = createLocalDockerRunner();
            scan.run = runner.run;
            return runner;
          },
          reviewRetainedArchive: (path, archive, recheck) => {
            if (!scan.run || scan.report) fail("缺少同次本机扫描端口或重复审核");
            scan.report = collectNativeToolImageRisk(
              bindNativeToolImageRisk(archive),
              path,
              scan.run,
              recheck,
            );
          },
        },
      },
      { fixedDirectory, readBounded },
    );
    const binding = bindNativeToolImageRisk(report);
    const evidence = scan.report;
    if (
      !evidence ||
      evidence.imageId !== binding.imageId ||
      evidence.archiveDigest !== binding.archiveDigest ||
      evidence.componentInventorySha256 !== binding.componentInventorySha256 ||
      Object.getOwnPropertyDescriptor(report, "retainedArchiveReviewRechecked")?.value !== true ||
      Object.getOwnPropertyDescriptor(report, "archiveReclaimed")?.value !== true
    )
      fail("缺少完整同次后置复验证据");
    process.stdout.write(
      JSON.stringify({ ...report, status: evidence.status, scannerEvidence: evidence }) + "\n",
    );
    process.exitCode = evidence.scannerExitCode === 2 ? 2 : 0;
  } catch (error) {
    process.stderr.write(
      (error instanceof NativeToolImageRiskRunError
        ? error.message
        : "可信采集原生工具镜像风险审核未完成，外部异常已脱敏") + "\n",
    );
    process.exitCode = 1;
  }
}
