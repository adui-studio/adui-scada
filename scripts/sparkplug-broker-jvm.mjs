import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { isDeepStrictEqual } from "node:util";
import { runSparkplugJvmProbe, SparkplugReadError } from "./sparkplug-broker-read.mjs";

export function assertSparkplugJvmConfirmation(args, platform = process.platform) {
  if (platform !== "win32" || !isDeepStrictEqual(args, ["--confirm-sparkplug-jvm-preflight"]))
    throw new SparkplugReadError("Sparkplug JVM 预检必须在 Windows 使用唯一固定确认参数");
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    assertSparkplugJvmConfirmation(process.argv.slice(2));
    const { createLocalDockerRunner } = await import("./docker-opcua-lab.mjs");
    const { inspectFixedSparkplugImage } = await import("./sparkplug-broker-isolation.mjs");
    const { createSparkplugSecretLease } = await import("./sparkplug-broker-secrets.mjs");
    const { run } = createLocalDockerRunner();
    const image = await inspectFixedSparkplugImage(run);
    process.stdout.write(
      JSON.stringify(runSparkplugJvmProbe(run, image, createSparkplugSecretLease)) + "\n",
    );
  } catch (error) {
    process.stderr.write(
      (error instanceof SparkplugReadError
        ? error.message
        : "Sparkplug JVM 预检未完成，外部异常已脱敏") + "\n",
    );
    process.exitCode = 1;
  }
}
