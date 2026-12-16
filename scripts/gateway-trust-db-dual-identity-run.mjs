import { resolve } from "node:path";

const confirmation = "--confirm-review-gateway-trust-dual-identity";

async function main() {
  if (process.argv.length !== 3 || process.argv[2] !== confirmation)
    throw new Error("可信采集双容器身份预检需要唯一固定确认参数");
  if (process.platform !== "win32")
    throw new Error("可信采集双容器身份预检仅允许 Windows 本机 Docker Desktop");

  const { readOriginalReport, reviewRetainedNativeToolBuildEvidence } =
    await import("./gateway-trust-db-native-receipt.mjs");
  const { readBounded } = await import("./gateway-trust-db-native-build-run.mjs");
  const { createLocalDockerRunner } = await import("./docker-opcua-lab.mjs");
  const { runGatewayTrustNativeToolIdentityExport, gatewayTrustNativeToolExportErrorMessage } =
    await import("./gateway-trust-db-native-export.mjs");
  const { preflightGatewayTrustDbDualHost } = await import("./gateway-trust-db-host.mjs");
  /** @type {{runner?: ReturnType<typeof createLocalDockerRunner>}} 同次本机端口。 */
  const session = {};
  let stage = "独立原构建报告";
  try {
    const original = readOriginalReport();
    stage = "原生工具镜像身份装配";
    const { image } = await runGatewayTrustNativeToolIdentityExport(
      resolve(import.meta.dirname, ".."),
      original,
      {
        reviewReceipt: reviewRetainedNativeToolBuildEvidence,
        createRunner: () => {
          const runner = createLocalDockerRunner();
          session.runner = runner;
          return runner;
        },
        readBounded,
      },
    );
    stage = "双镜像与空资源名册复核";
    if (!session.runner) throw new Error("可信采集缺少本次固定本机端口");
    preflightGatewayTrustDbDualHost(session.runner.run, image);
    process.stdout.write(
      JSON.stringify({
        version: 1,
        status: "GATEWAY_TRUST_DUAL_IDENTITY_PREFLIGHT_PASS",
        nativeImageId: image.imageId,
        nativeManifestDigest: image.manifestDigest,
        nativeConfigDigest: image.configDigest,
        nativeTargetDigest: image.targetDigest,
        buildMetadataDigest: image.buildMetadataDigest,
        buildMetadataBound: true,
        retainedEvidenceRechecked: true,
        localImageIdentityBound: true,
        archiveReclaimed: true,
        resourcesAbsent: true,
        layerDigestsVerified: false,
        imageContentVerified: false,
        imageSecurityVerified: false,
        toolImageApproved: false,
        resourcesCreated: false,
        resourcesRemoved: false,
        databaseAccessed: false,
        databaseWritten: false,
        startupAdmitted: false,
        databaseAdmissionPassed: false,
        planAdmitted: false,
        databaseWriteAdmitted: false,
        productionAdmitted: false,
      }) + "\n",
    );
  } catch (error) {
    process.stderr.write(
      "可信采集双容器身份预检失败：" +
        stage +
        "；" +
        gatewayTrustNativeToolExportErrorMessage(error) +
        "\n",
    );
    process.exitCode = 1;
  }
}

try {
  await main();
} catch {
  process.stderr.write(
    "可信采集双容器身份预检未执行：需要唯一固定确认参数及 Windows 本机 Docker Desktop；内部诊断已脱敏\n",
  );
  process.exitCode = 1;
}
