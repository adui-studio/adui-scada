import { createHash } from "node:crypto";
import { resolve } from "node:path";
import {
  parseGatewayTrustDualRetirementRequest,
  executeGatewayTrustDualRetirement,
} from "./gateway-trust-db-dual-retirement-runner.mjs";
import { assertGatewayTrustDualReviewedImage } from "./gateway-trust-db-dual-approval.mjs";

// 仅 §11.8.100 已取证的保留现场，不接受名称接管、替换 ID 或任意资源参数。
const originalExpected = Object.freeze({
  databaseId: "52a3c7ae4673c251e39a6d0435c3afbc296c8f91edbc9973684002581e8ba286",
  toolId: "6a1bbfed35dbfb44f6811366c8d0e7359773a805bbf93419a7945097073b175c",
  networkId: "e9a26f58e47107c3c08b33a218849821c2d4b0c354de40f2d0cc9d24a9c1ea1e",
  startedAt: "2026-12-13T23:52:51.472839974Z",
  pid: 12449,
});

// 仅 §11.8.109 已取证的新一代失败探针现场；不能由参数覆盖任何资源身份。
const failedExpected = Object.freeze({
  databaseId: "c28f760b98b2270fd4ae7bdd24a3c3e0784841838d39135599a34dcf9b1e63a1",
  toolId: "cf04ad81f7804423e297816d7312ab22ac1723bedf3d57a6ec00c24b8dcd7ceb",
  networkId: "aad85fe56e1d55096e19ee31f7d05ae03f775167f39662f06b0017c6cfcde43d",
  startedAt: "2026-12-14T01:16:33.22121972Z",
  pid: 84752,
  failedProbe: Object.freeze({
    creationId: "9f3d86cade2754b9f4718a2f03d0fcc6",
    volumeCreatedAt: "2026-12-14T01:15:55Z",
    toolStartedAt: "2026-12-14T01:16:56.112132359Z",
    toolFinishedAt: "2026-12-14T01:16:58.712467319Z",
    buildReportDigest: "sha256:95cb540c79ee34ff43128b5d9d390fce9db9dbeb7b4bcc0a73e6e2ddc502611f",
  }),
});

async function main() {
  const rawArgs = process.argv.slice(2);
  const failedProbe = rawArgs[0] === "--failed-probe";
  const disposition = failedProbe ? "failed-probe" : "never-started";
  const args = failedProbe ? rawArgs.slice(1) : rawArgs;
  const expected = failedProbe ? failedExpected : originalExpected;
  parseGatewayTrustDualRetirementRequest(args, disposition);
  if (process.platform !== "win32")
    throw new Error("可信采集双容器退役仅允许 Windows 本机 Docker Desktop");
  let stage = "固定入口模块装配";
  try {
    const root = resolve(import.meta.dirname, "..");
    const { readOriginalReport, reviewRetainedNativeToolBuildEvidence } =
      await import("./gateway-trust-db-native-receipt.mjs");
    const { readBounded } = await import("./gateway-trust-db-native-build-run.mjs");
    const { createLocalDockerRunner } = await import("./docker-opcua-lab.mjs");
    const { runGatewayTrustNativeToolIdentityExport } =
      await import("./gateway-trust-db-native-export.mjs");
    const { createGatewayTrustDualRetirementReader } = await import("./gateway-trust-db-host.mjs");
    stage = "独立原构建报告";
    const original = readOriginalReport();
    const buildReportDigest = "sha256:" + createHash("sha256").update(original).digest("hex");
    if (failedProbe && buildReportDigest !== failedExpected.failedProbe.buildReportDigest)
      throw new Error("可信采集失败工具原构建报告不一致");
    /** @type {{runner?: ReturnType<typeof createLocalDockerRunner>}} 本次固定本机端口。 */
    const session = {};
    stage = "原生工具原回执及固定本机镜像身份";
    const { image, report } = await runGatewayTrustNativeToolIdentityExport(root, original, {
      reviewReceipt: reviewRetainedNativeToolBuildEvidence,
      readBounded,
      createRunner: () => {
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
      throw new Error("可信采集原生工具镜像身份未完成");
    }
    assertGatewayTrustDualReviewedImage(image);
    const { run } = session.runner;
    const recheckBuildEvidence = () => {
      const retained = reviewRetainedNativeToolBuildEvidence(root, original);
      if (
        "sha256:" + createHash("sha256").update(original).digest("hex") !== buildReportDigest ||
        retained.iid !== image.imageId ||
        retained.report.targetDigest !== image.targetDigest ||
        retained.report.buildMetadataDigest !== image.buildMetadataDigest ||
        retained.report.retainedEvidenceMatched !== true ||
        retained.report.pinnedInputsMatched !== true
      )
        throw new Error("可信采集双容器原构建证据已漂移");
    };
    stage = "固定保留现场绑定";
    const read = createGatewayTrustDualRetirementReader(
      run,
      image,
      expected,
      buildReportDigest,
      recheckBuildEvidence,
    );
    // 编排器已经将所有外部异常转换为固定阶段；不打印 Docker 原始输出。
    let result;
    try {
      result = executeGatewayTrustDualRetirement(
        args,
        {
          read,
          command: (command) => {
            const response = run(command, false, 30000);
            if (response?.status !== 0 || response.error || typeof response.stdout !== "string") {
              throw new Error("可信采集双容器固定命令未确认");
            }
            return response.stdout.trim();
          },
        },
        disposition,
      );
    } catch (error) {
      process.stderr.write(
        (error instanceof Error ? error.message : "可信采集双容器独立处置未完成") + "\n",
      );
      process.exitCode = 1;
      return;
    }
    process.stdout.write(JSON.stringify(result) + "\n");
  } catch {
    process.stderr.write(
      "可信采集双容器独立处置未完成：" + stage + "；保留现场，禁止重试或自动删除\n",
    );
    process.exitCode = 1;
  }
}

try {
  await main();
} catch {
  process.stderr.write("可信采集双容器独立处置未执行：需要固定操作、独立确认及 Windows 本机环境\n");
  process.exitCode = 1;
}
