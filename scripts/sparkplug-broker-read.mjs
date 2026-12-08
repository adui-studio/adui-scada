import { Buffer } from "node:buffer";
import { createHash, randomBytes } from "node:crypto";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { isDeepStrictEqual } from "node:util";
import {
  sparkplugCredentialMountArgument,
  sparkplugCredentialSource,
  SPARKPLUG_CREDENTIAL_TARGET,
  verifySparkplugCredentialMount,
} from "./sparkplug-broker-mount-contract.mjs";
import { SPARKPLUG_RBAC_EXTENSION_CONFIG } from "./sparkplug-broker-rbac.mjs";

const PREFIX = "adui-scada-sparkplug-lab-";
const SCOPE = "org.adui.scada.sparkplug.scope";
const SESSION = "org.adui.scada.sparkplug.session";
const SCOPE_VALUE = "credential-read-only";
const ID = /^[0-9a-f]{64}$/u;
const MEMORY = 67108864;
const CPUS = 500000000;
const PIDS = 32;
const ENTRY = "/bin/sh";
const EXTENSION = "/opt/hivemq/extensions/hivemq-file-rbac-extension";
const CONFIG = EXTENSION + "/conf/config.xml";
const CONFIG_SIZE = Buffer.byteLength(SPARKPLUG_RBAC_EXTENSION_CONFIG);
const CONFIG_DIGEST = createHash("sha256").update(SPARKPLUG_RBAC_EXTENSION_CONFIG).digest("hex");

/** 固定容器内探针，不接收外部命令、路径或口令，不执行 Java 或 Broker。 */
export const SPARKPLUG_READ_PROBE = [
  "set -eu",
  "exec 2>/dev/null",
  '[ "$(/usr/bin/id -u)" = 10000 ]',
  '[ "$(/usr/bin/id -g)" = 10000 ]',
  'extension="' + EXTENSION + '"',
  'credential="' + SPARKPLUG_CREDENTIAL_TARGET + '"',
  '[ -d "$extension" ] && [ -r "$extension" ] && [ -x "$extension" ] || exit 1',
  '[ -d "$extension/conf" ] && [ -x "$extension/conf" ] || exit 1',
  '[ ! -e "$extension/credentials.xml" ] && [ ! -L "$extension/credentials.xml" ] || exit 1',
  '[ ! -e "$extension/extension-config.xml" ] && [ ! -L "$extension/extension-config.xml" ] || exit 1',
  '[ -f "$extension/conf/config.xml" ] && [ ! -L "$extension/conf/config.xml" ] || exit 1',
  '[ "$(/usr/bin/stat -c %s -- "$extension/conf/config.xml")" = ' + CONFIG_SIZE + " ]",
  '[ -f "$credential" ] && [ ! -L "$credential" ] || exit 1',
  'size=$(/usr/bin/stat -c %s -- "$credential")',
  '[ "$size" -gt 0 ] && [ "$size" -le 65536 ] || exit 1',
  'exec /usr/bin/sha256sum -- "$credential" "$extension/conf/config.xml"',
].join("\n");
const COMMAND = Object.freeze(["-c", SPARKPLUG_READ_PROBE]);

export class SparkplugReadError extends Error {}

function requireEvidence(condition) {
  if (!condition) throw new SparkplugReadError("Sparkplug 凭据读取探针证据不匹配");
}

function empty(value) {
  return value == null || isDeepStrictEqual(value, []) || isDeepStrictEqual(value, {});
}

export function assertSparkplugReadConfirmation(args, platform = process.platform) {
  if (platform !== "win32" || !isDeepStrictEqual(args, ["--confirm-sparkplug-credential-read"]))
    throw new SparkplugReadError("Sparkplug 凭据读取必须在 Windows 使用唯一固定确认参数");
}

/** 固定镜像身份由真实入口先核验；这里只构造单次无网络读取探针。 */
export function createSparkplugReadPlan(session, image, source) {
  requireEvidence(
    typeof session === "string" &&
      /^[0-9a-f]{32}$/u.test(session) &&
      typeof image?.imageId === "string" &&
      /^sha256:[0-9a-f]{64}$/u.test(image.imageId) &&
      typeof image.platformManifestDigest === "string" &&
      /^sha256:[0-9a-f]{64}$/u.test(image.platformManifestDigest) &&
      Array.isArray(image.env) &&
      image.env.every((value) => typeof value === "string"),
  );
  const name = PREFIX + "read-" + session;
  return Object.freeze({
    session,
    name,
    imageId: image.imageId,
    manifest: image.platformManifestDigest,
    env: Object.freeze([...image.env]),
    source: sparkplugCredentialSource(source),
  });
}

export function sparkplugReadArguments(plan) {
  return [
    "container",
    "create",
    "--pull=never",
    "--platform=linux/amd64",
    "--name=" + plan.name,
    "--label",
    SCOPE + "=" + SCOPE_VALUE,
    "--label",
    SESSION + "=" + plan.session,
    "--network=none",
    "--entrypoint=" + ENTRY,
    "--user=10000:10000",
    "--workdir=/opt/hivemq",
    "--read-only",
    "--cap-drop=ALL",
    "--security-opt=no-new-privileges:true",
    "--ipc=private",
    "--cgroupns=private",
    "--runtime=runc",
    "--memory=" + MEMORY,
    "--memory-swap=" + MEMORY,
    "--cpus=0.5",
    "--pids-limit=" + PIDS,
    "--restart=no",
    "--init",
    "--no-healthcheck",
    "--log-driver=none",
    "--mount",
    sparkplugCredentialMountArgument(plan.source),
    plan.imageId,
    ...COMMAND,
  ];
}

function owned(plan, value, id) {
  return (
    typeof id === "string" &&
    ID.test(id) &&
    value?.Id === id &&
    value.Name === "/" + plan.name &&
    value.Image === plan.imageId &&
    value.ImageManifestDescriptor?.digest === plan.manifest &&
    value.Config?.Image === plan.imageId &&
    value.Config.Labels?.[SCOPE] === SCOPE_VALUE &&
    value.Config.Labels?.[SESSION] === plan.session
  );
}

function inactive(state, status) {
  return (
    state?.Status === status &&
    state.Running === false &&
    state.Paused === false &&
    state.Restarting === false &&
    state.Dead === false &&
    state.Pid === 0
  );
}

/** 创建态和退出态均核对固定命令与全部安全配置，不把探针隔离冒充 Broker 运行准入。 */
export function verifySparkplugReadIsolation(plan, value, id) {
  requireEvidence(owned(plan, value, id));
  const c = value.Config;
  const h = value.HostConfig;
  requireEvidence(
    c.User === "10000:10000" &&
      c.WorkingDir === "/opt/hivemq" &&
      isDeepStrictEqual(c.Entrypoint, [ENTRY]) &&
      isDeepStrictEqual(c.Cmd, COMMAND) &&
      isDeepStrictEqual(c.Env, plan.env) &&
      isDeepStrictEqual(c.Healthcheck?.Test, ["NONE"]) &&
      c.Tty === false &&
      c.OpenStdin === false &&
      c.StdinOnce === false &&
      empty(c.Volumes) &&
      empty(c.ExposedPorts) &&
      value.Path === ENTRY &&
      isDeepStrictEqual(value.Args, COMMAND),
  );
  requireEvidence(
    h?.NetworkMode === "none" &&
      h.ReadonlyRootfs === true &&
      h.Privileged === false &&
      h.Init === true &&
      h.PublishAllPorts === false &&
      h.AutoRemove === false &&
      h.Runtime === "runc" &&
      h.LogConfig?.Type === "none" &&
      h.RestartPolicy?.Name === "no" &&
      h.RestartPolicy.MaximumRetryCount === 0 &&
      h.Memory === MEMORY &&
      h.MemorySwap === MEMORY &&
      h.NanoCpus === CPUS &&
      h.PidsLimit === PIDS &&
      isDeepStrictEqual(h.CapDrop, ["ALL"]) &&
      (isDeepStrictEqual(h.SecurityOpt, ["no-new-privileges:true"]) ||
        isDeepStrictEqual(h.SecurityOpt, ["no-new-privileges"])) &&
      h.PidMode === "" &&
      h.UTSMode === "" &&
      h.IpcMode === "private" &&
      h.CgroupnsMode === "private" &&
      ["", "private"].includes(h.UsernsMode) &&
      [
        h.CapAdd,
        h.PortBindings,
        h.Devices,
        h.DeviceRequests,
        h.DeviceCgroupRules,
        h.VolumesFrom,
        h.Binds,
        h.ExtraHosts,
        h.Links,
        h.GroupAdd,
        h.Dns,
        h.DnsOptions,
        h.DnsSearch,
        h.Sysctls,
        h.Tmpfs,
      ].every(empty),
  );
  const networks = value.NetworkSettings?.Networks;
  requireEvidence(
    networks &&
      typeof networks === "object" &&
      !Array.isArray(networks) &&
      Object.keys(networks).every((name) => name === "none") &&
      empty(value.NetworkSettings.Ports),
  );
  verifySparkplugCredentialMount(value, plan.source, []);
}

/** 仅解析固定两行摘要并核对扩展配置原始字节；不输出摘要。 */
export function parseSparkplugReadDigest(output) {
  requireEvidence(typeof output === "string");
  const digest = output.slice(0, 64);
  const lines = [digest + "  " + SPARKPLUG_CREDENTIAL_TARGET, CONFIG_DIGEST + "  " + CONFIG];
  requireEvidence(
    ID.test(digest) && [lines.join("\n") + "\n", lines.join("\r\n") + "\r\n"].includes(output),
  );
  return digest;
}

/** 注入端口仅供回归；真实入口仅装配固定镜像和 Windows 权限租约。 */
export function runSparkplugReadProbe(
  run,
  image,
  createLease,
  session = randomBytes(16).toString("hex"),
) {
  let stage = "无残留预检";
  let failure = "";
  let cleanupFailed = false;
  let lease;
  let plan;
  let id;
  let attempted = false;
  let startAttempted = false;

  function checked(args, timeout = 30000) {
    const result = run(args, false, timeout);
    requireEvidence(
      !result?.error &&
        result?.status === 0 &&
        typeof result.stdout === "string" &&
        Buffer.byteLength(result.stdout) <= 1024 * 1024,
    );
    return result.stdout;
  }

  function list(kind, filter) {
    const raw = checked([
      kind,
      "ls",
      ...(kind === "container" ? ["--all"] : []),
      "--quiet",
      ...(kind === "volume" ? [] : ["--no-trunc"]),
      "--filter",
      filter,
    ]).trim();
    const ids = raw ? raw.split(/\r?\n/u) : [];
    requireEvidence(
      new Set(ids).size === ids.length &&
        (kind === "volume" || ids.every((value) => ID.test(value))),
    );
    return ids;
  }

  function residual() {
    for (const kind of ["container", "network", "volume"]) {
      for (const filter of [
        "name=" + PREFIX,
        "label=" + SCOPE + "=" + SCOPE_VALUE,
        "label=" + SCOPE + "=stopped-only",
      ])
        requireEvidence(list(kind, filter).length === 0);
    }
  }

  function inspect(containerId) {
    return JSON.parse(checked(["container", "inspect", "--format", "{{json .}}", containerId]));
  }

  function sessionIds() {
    return list("container", "label=" + SESSION + "=" + session);
  }

  try {
    requireEvidence(
      ["amd64", "x86_64"].includes(checked(["info", "--format", "{{.Architecture}}"]).trim()),
    );
    residual();
    stage = "独立凭据租约";
    lease = createLease();
    lease.assertCurrent();
    plan = createSparkplugReadPlan(session, image, lease.paths.credentials);
    stage = "固定读取探针创建";
    attempted = true;
    const created = checked(sparkplugReadArguments(plan), 120000).trim();
    requireEvidence(ID.test(created));
    id = created;
    requireEvidence(isDeepStrictEqual(sessionIds(), [id]));
    const prepared = inspect(id);
    verifySparkplugReadIsolation(plan, prepared, id);
    requireEvidence(
      inactive(prepared.State, "created") &&
        prepared.State.StartedAt === "0001-01-01T00:00:00Z" &&
        prepared.State.OOMKilled === false,
    );
    lease.assertCurrent();
    stage = "固定读取探针执行";
    startAttempted = true;
    const output = checked(["container", "start", "--attach", id]);
    const exited = inspect(id);
    verifySparkplugReadIsolation(plan, exited, id);
    requireEvidence(
      inactive(exited.State, "exited") &&
        exited.State.OOMKilled === false &&
        exited.State.ExitCode === 0 &&
        typeof exited.State.StartedAt === "string" &&
        exited.State.StartedAt !== "" &&
        exited.State.StartedAt !== "0001-01-01T00:00:00Z",
    );
    stage = "同一凭据内容比对";
    lease.assertCredentialDigest(parseSparkplugReadDigest(output));
  } catch {
    failure = stage;
  }

  // 创建响应丢失时也仅接管唯一会话、固定名称及镜像身份均匹配的容器。
  if (attempted) {
    try {
      const ids = sessionIds();
      requireEvidence(ids.length <= 1 && (!id || ids.length === 0 || ids[0] === id));
      if (ids.length === 1) {
        const currentId = ids[0];
        let current = inspect(currentId);
        requireEvidence(owned(plan, current, currentId));
        if (
          startAttempted &&
          current.State?.Status === "running" &&
          current.State.Running === true
        ) {
          verifySparkplugReadIsolation(plan, current, currentId);
          checked(["container", "stop", "--time", "3", currentId]);
          current = inspect(currentId);
          requireEvidence(owned(plan, current, currentId));
        }
        requireEvidence(
          (inactive(current.State, "created") &&
            current.State.StartedAt === "0001-01-01T00:00:00Z") ||
            (startAttempted && inactive(current.State, "exited")),
        );
        checked(["container", "rm", currentId]);
      }
      requireEvidence(sessionIds().length === 0);
      residual();
    } catch {
      cleanupFailed = true;
    }
  }
  if (lease && !failure && !cleanupFailed) {
    try {
      lease.assertCurrent();
    } catch {
      failure = "回收后的租约复核";
    }
  }
  if (lease) {
    try {
      lease.release();
    } catch {
      cleanupFailed = true;
    }
  }
  if (failure || cleanupFailed)
    throw new SparkplugReadError(
      "Sparkplug 凭据读取验收未通过" +
        (failure ? "：" + failure : "") +
        (cleanupFailed ? "；本次资源或秘密回收未确认" : ""),
    );

  return Object.freeze({
    status: "SPARKPLUG_BROKER_CREDENTIAL_READ_VERIFIED",
    imageId: plan.imageId,
    probeUid: 10000,
    probeGid: 10000,
    probeContainersCreated: 1,
    networksCreated: 0,
    credentialMountCount: 1,
    dockerMountVerified: true,
    credentialReadVerified: true,
    legacyCredentialAbsent: true,
    legacyExtensionConfigAbsent: true,
    extensionConfigReadVerified: true,
    plaintextRolePasswordsMounted: false,
    resourcesReclaimed: true,
    secretsReclaimed: true,
    residualResources: false,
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
    assertSparkplugReadConfirmation(process.argv.slice(2));
    const { createLocalDockerRunner } = await import("./docker-opcua-lab.mjs");
    const { inspectFixedSparkplugImage } = await import("./sparkplug-broker-isolation.mjs");
    const { createSparkplugSecretLease } = await import("./sparkplug-broker-secrets.mjs");
    const { run } = createLocalDockerRunner();
    const image = await inspectFixedSparkplugImage(run);
    process.stdout.write(
      JSON.stringify(runSparkplugReadProbe(run, image, createSparkplugSecretLease)) + "\n",
    );
  } catch (error) {
    process.stderr.write(
      (error instanceof SparkplugReadError
        ? error.message
        : "Sparkplug 凭据读取验收未完成，外部异常已脱敏") + "\n",
    );
    process.exitCode = 1;
  }
}
