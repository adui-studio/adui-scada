import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { isDeepStrictEqual } from "node:util";

export const SPARKPLUG_CREDENTIAL_TARGET =
  "/opt/hivemq/extensions/hivemq-file-rbac-extension/conf/credentials.xml";

export class SparkplugMountError extends Error {}

/** @param {string} reason - 固定中文诊断，不输出路径或凭据。 */
function fail(reason) {
  throw new SparkplugMountError("Sparkplug 只读凭据挂载验收失败：" + reason);
}

/** 仅允许独立租约的 Windows 本机固定文件，不接受目录、旧路径或 CSV 参数注入。 */
export function sparkplugCredentialSource(value) {
  if (typeof value !== "string" || /[\u0000-\u001f\u007f,"<>|?*]/u.test(value))
    fail("凭据来源路径无效");
  const source = value.replaceAll("\\", "/");
  const match = /^([A-Za-z]):\/(.+)$/u.exec(source);
  if (!match || match[2].includes(":")) fail("凭据来源路径无效");
  const parts = match[2].split("/");
  if (
    parts.length < 2 ||
    parts.some((part) => !part || part === "." || part === ".." || /[. ]$/u.test(part)) ||
    parts.at(-1) !== "credentials.xml" ||
    !/^adui-scada-sparkplug-secret-[A-Za-z0-9]{6}$/u.test(parts.at(-2))
  )
    fail("凭据来源路径无效");
  return source;
}

function sourceMatches(actual, source) {
  if (typeof actual !== "string") return false;
  const drive = source[0].toLowerCase();
  const tail = source.slice(3);
  return [
    drive + ":/" + tail,
    drive.toUpperCase() + ":/" + tail,
    "/run/desktop/mnt/host/" + drive + "/" + tail,
    "/host_mnt/" + drive + "/" + tail,
  ].includes(actual.replaceAll("\\", "/"));
}

/** 固定单文件绑定，不自动创建源路径，不发布明文角色口令。 */
export function sparkplugCredentialMountArgument(value) {
  const source = sparkplugCredentialSource(value);
  return (
    "type=bind,src=" +
    source +
    ",dst=" +
    SPARKPLUG_CREDENTIAL_TARGET +
    ",readonly,bind-propagation=rprivate"
  );
}

/** 独立核对 Docker 创建请求与实际挂载记录；不声称已在容器内读取。 */
export function verifySparkplugCredentialMount(container, value, tmpfsTargets) {
  const source = sparkplugCredentialSource(value);
  const requested = container?.HostConfig?.Mounts;
  if (!Array.isArray(requested) || requested.length !== 1) fail("HostConfig.Mounts 数量无效");
  const entry = requested[0];
  if (
    entry?.Type !== "bind" ||
    entry.Target !== SPARKPLUG_CREDENTIAL_TARGET ||
    entry.ReadOnly !== true ||
    !sourceMatches(entry.Source, source) ||
    entry.BindOptions?.Propagation !== "rprivate" ||
    (entry.BindOptions.CreateMountpoint !== undefined &&
      entry.BindOptions.CreateMountpoint !== false) ||
    entry.VolumeOptions != null ||
    entry.TmpfsOptions != null ||
    entry.ImageOptions != null
  )
    fail("HostConfig.Mounts 凭据绑定不匹配");
  const mounts = container?.Mounts;
  if (!Array.isArray(mounts)) fail("Mounts 结构无效");
  const seen = new Set();
  let credentials = 0;
  for (const mount of mounts) {
    if (typeof mount?.Destination !== "string" || seen.has(mount.Destination))
      fail("Mounts 目标重复或无效");
    seen.add(mount.Destination);
    if (mount.Type === "tmpfs" && tmpfsTargets.includes(mount.Destination)) continue;
    if (
      mount.Type !== "bind" ||
      mount.Destination !== SPARKPLUG_CREDENTIAL_TARGET ||
      mount.RW !== false ||
      mount.Propagation !== "rprivate" ||
      !sourceMatches(mount.Source, source)
    )
      fail("Mounts 存在额外或不匹配的挂载");
    credentials += 1;
  }
  if (credentials !== 1) fail("Mounts 缺少唯一凭据挂载");
}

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
