import { resolve } from "node:path";
import {
  assertGatewayTrustRetainedCredentialObservationReport,
  assertGatewayTrustRetainedCredentialObservationRequest,
  createGatewayTrustRetainedCredentialObservationReader,
} from "./gateway-trust-db-retained-credential-observation.mjs";

async function main() {
  assertGatewayTrustRetainedCredentialObservationRequest(process.argv.slice(2), process.platform);
  let stage = "原构建报告";
  try {
    const root = resolve(import.meta.dirname, "..");
    const { readOriginalReport, reviewRetainedNativeToolBuildEvidence } =
      await import("./gateway-trust-db-native-receipt.mjs");
    const original = readOriginalReport();
    const buildReportDigest = assertGatewayTrustRetainedCredentialObservationReport(original);
    stage = "原回执及固定本机镜像身份";
    const { readBounded } = await import("./gateway-trust-db-native-build-run.mjs");
    const { createLocalDockerRunner } = await import("./docker-opcua-lab.mjs");
    const { runGatewayTrustNativeToolIdentityExport } =
      await import("./gateway-trust-db-native-export.mjs");
    const { assertGatewayTrustDualReviewedImage } =
      await import("./gateway-trust-db-dual-approval.mjs");
    const { registerGatewayTrustRetainedAuthHost, verifyGatewayTrustRetainedCredentialHostCandidate } =
      await import("./gateway-trust-db-host.mjs");
    /** @type {{runner?: ReturnType<typeof createLocalDockerRunner>}} 本次唯一固定本机端口。 */
    const session = {};
    const { image, report } = await runGatewayTrustNativeToolIdentityExport(root, original, {
      reviewReceipt: reviewRetainedNativeToolBuildEvidence,
      readBounded,
      createRunner: () => {
        if (session.runner) throw new Error("可信采集实际观察本机端口不可重复装配");
        const runner = createLocalDockerRunner();
        session.runner = runner;
        return runner;
      },
    });
    if (
      !session.runner ||
      report.status !== "GATEWAY_TRUST_NATIVE_TOOL_IDENTITY_EXPORT_REVIEWED" ||
      report.localImageIdentityBound !== true ||
      report.retainedEvidenceRechecked !== true ||
      report.archiveReclaimed !== true ||
      report.layerDigestsVerified !== false
    ) {
      throw new Error("可信采集实际观察原生工具镜像身份未完成");
    }
    assertGatewayTrustDualReviewedImage(image);
    const { run } = session.runner;
    const recheckBuildEvidence = () => {
      const retained = reviewRetainedNativeToolBuildEvidence(root, original);
      if (
        assertGatewayTrustRetainedCredentialObservationReport(original) !== buildReportDigest ||
        retained.iid !== image.imageId ||
        retained.report.targetDigest !== image.targetDigest ||
        retained.report.buildMetadataDigest !== image.buildMetadataDigest ||
        retained.report.retainedEvidenceMatched !== true ||
        retained.report.pinnedInputsMatched !== true
      ) {
        throw new Error("可信采集实际观察原构建证据已漂移");
      }
    };
    stage = "固定成功代次宿主登记";
    const record = registerGatewayTrustRetainedAuthHost(
      run,
      image,
      buildReportDigest,
      recheckBuildEvidence,
    );
    stage = "固定元数据双读及宿主末次复核";
    const candidate = verifyGatewayTrustRetainedCredentialHostCandidate(
      run,
      record,
      createGatewayTrustRetainedCredentialObservationReader(run),
    );
    // 仅此实际 CLI 绑定原回执、本机端口及私有宿主登记后输出实际观察状态。
    const result = Object.freeze({
      ...candidate,
      status: "GATEWAY_TRUST_RETAINED_CREDENTIAL_METADATA_OBSERVED",
      actualCredentialMetadataVerified: true,
      metadataObservationAuthorized: true,
    });
    process.stdout.write(JSON.stringify(result) + "\n");
  } catch {
    process.stderr.write(
      "可信采集实际凭据元数据观察未完成：" + stage + "；保留现场，禁止重试\n",
    );
    process.exitCode = 1;
  }
}

try {
  await main();
} catch {
  process.stderr.write("可信采集实际凭据元数据观察未执行：需要独立固定确认及 Windows 本机环境\n");
  process.exitCode = 1;
}
