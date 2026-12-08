import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { isDeepStrictEqual } from "node:util";

import {
  fail,
  SparkplugMountError,
  sparkplugCredentialMountArgument,
  sparkplugCredentialSource,
  SPARKPLUG_CREDENTIAL_TARGET,
  verifySparkplugCredentialMount,
} from "./sparkplug-broker-mount-contract.mjs";

export {
  SparkplugMountError,
  sparkplugCredentialMountArgument,
  sparkplugCredentialSource,
  SPARKPLUG_CREDENTIAL_TARGET,
  verifySparkplugCredentialMount,
};

/** 真实调用者使用固定权限租约和停止态 Runner；注入端口只供回归。 */
export function runSparkplugMountSession(createLease, checkStopped) {
  const lease = createLease();
  let report;
  let failure;
  let failed = false;
  try {
    lease.assertCurrent();
    const source = sparkplugCredentialSource(lease.paths.credentials);
    report = checkStopped(source);
    if (
      report?.status !== "SPARKPLUG_BROKER_STOPPED_ISOLATION_VERIFIED" ||
      report.dockerMountVerified !== true ||
      report.stoppedIsolationVerified !== true ||
      report.resourcesReclaimed !== true ||
      report.residualResources !== false ||
      report.containersCreated !== 1 ||
      report.networksCreated !== 1 ||
      report.brokerStarted !== false ||
      report.startupAdmitted !== false
    )
      fail("停止态挂载及回收证据不完整");
    lease.assertCurrent();
  } catch (error) {
    failure = error;
    failed = true;
  }
  try {
    lease.release();
  } catch {
    fail(failed ? "停止态验收失败且秘密回收未确认" : "秘密回收未确认");
  }
  if (failed) {
    if (failure instanceof Error) throw failure;
    fail("停止态挂载未确认");
  }
  return Object.freeze({
    ...report,
    status: "SPARKPLUG_BROKER_CREDENTIAL_MOUNT_VERIFIED",
    secretFilesCreated: true,
    secretsReclaimed: true,
    credentialMountCount: 1,
    plaintextRolePasswordsMounted: false,
    credentialReadVerified: false,
    runtimeIsolationVerified: false,
    licenseReviewComplete: false,
    imageSecurityVerified: false,
    extensionCompatibilityVerified: false,
    startupAdmitted: false,
    brokerStarted: false,
  });
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    if (!isDeepStrictEqual(process.argv.slice(2), ["--confirm-sparkplug-credential-mount"]))
      fail("需要唯一固定凭据挂载确认参数");
    const { createLocalDockerRunner } = await import("./docker-opcua-lab.mjs");
    const { inspectFixedSparkplugImage, runSparkplugStoppedCheck, SparkplugIsolationError } =
      await import("./sparkplug-broker-isolation.mjs");
    const { createSparkplugSecretLease, SparkplugSecretError } =
      await import("./sparkplug-broker-secrets.mjs");
    const { run } = createLocalDockerRunner();
    const image = await inspectFixedSparkplugImage(run);
    try {
      const report = runSparkplugMountSession(createSparkplugSecretLease, (source) =>
        runSparkplugStoppedCheck(run, image, undefined, source),
      );
      process.stdout.write(JSON.stringify(report) + "\n");
    } catch (error) {
      if (error instanceof SparkplugIsolationError || error instanceof SparkplugSecretError)
        fail(error.message);
      throw error;
    }
  } catch (error) {
    const message =
      error instanceof SparkplugMountError
        ? error.message
        : "Sparkplug 只读凭据挂载验收未完成，外部异常已脱敏";
    process.stderr.write(message + "\n");
    process.exitCode = 1;
  }
}
