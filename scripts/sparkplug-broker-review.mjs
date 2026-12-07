import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import {
  readVerifiedSparkplugBrokerSources,
  SparkplugSourceError,
} from "./sparkplug-broker-source.mjs";
import {
  inspectSparkplugZipDirectory,
  reviewSparkplugArchiveLayout,
  SparkplugLayoutError,
} from "./sparkplug-broker-layout.mjs";
import {
  collectSparkplugJreEvidence,
  scanSparkplugJreEvidence,
  SparkplugJreReviewError,
} from "./sparkplug-broker-jre.mjs";

/** 使用同次已校验字节生成布局证据；从不执行、解压或修改归档。 */
export function reviewSparkplugBrokerArchives(root) {
  const { artifacts, brokerBytes, rbacBytes } = readVerifiedSparkplugBrokerSources(root);
  return Object.freeze({
    status: "SPARKPLUG_ARCHIVE_LAYOUT_REVIEWED",
    artifacts,
    artifactBytesVerified: true,
    ...reviewSparkplugArchiveLayout(
      inspectSparkplugZipDirectory(brokerBytes),
      inspectSparkplugZipDirectory(rbacBytes),
    ),
  });
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  let stage = "参数";
  try {
    if (
      process.argv.length !== 3 ||
      !["--confirm-review-sparkplug-archives", "--confirm-review-sparkplug-jre"].includes(
        process.argv[2],
      )
    ) {
      throw new SparkplugLayoutError("Sparkplug 独立审核需要唯一固定确认参数");
    }
    if (process.argv[2] === "--confirm-review-sparkplug-archives") {
      stage = "发行包布局";
      const report = reviewSparkplugBrokerArchives(resolve(import.meta.dirname, ".."));
      process.stdout.write(`${JSON.stringify(report)}\n`);
    } else {
      stage = "本机 Docker 预检";
      const { createLocalDockerRunner } = await import("./docker-opcua-lab.mjs");
      const { run } = createLocalDockerRunner();
      stage = "JRE 平台清单";
      const evidence = collectSparkplugJreEvidence(run);
      process.stdout.write(
        `${JSON.stringify({ status: "SPARKPLUG_JRE_PLATFORM_VERIFIED", ...evidence })}\n`,
      );
      stage = "JRE 漏洞扫描";
      const report = scanSparkplugJreEvidence(run, evidence);
      process.stdout.write(`${JSON.stringify(report)}\n`);
      process.exitCode = report.scannerExitCode;
    }
  } catch (error) {
    const known =
      error instanceof SparkplugSourceError ||
      error instanceof SparkplugLayoutError ||
      error instanceof SparkplugJreReviewError;
    const message = known ? error.message : "Sparkplug 独立审核失败，外部异常已脱敏";
    process.stderr.write(`Sparkplug 独立审核阶段：${stage}；${message}\n`);
    process.exitCode = 1;
  }
}
