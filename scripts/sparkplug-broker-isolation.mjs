import { Buffer } from "node:buffer";
import { randomBytes } from "node:crypto";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { isDeepStrictEqual } from "node:util";
import {
  SparkplugMountError,
  sparkplugCredentialMountArgument,
  verifySparkplugCredentialMount,
} from "./sparkplug-broker-mount-contract.mjs";

const FAILURE_PREFIX = "Sparkplug 停止态验收失败：";
const PREFIX = "adui-scada-sparkplug-lab-";
const SCOPE = "org.adui.scada.sparkplug.scope";
const SESSION = "org.adui.scada.sparkplug.session";
const SCOPE_VALUE = "stopped-only";
const ID = /^[0-9a-f]{64}$/u;
const MEMORY = 536870912;
const CPUS = 1000000000;
const PIDS = 128;
const TMPFS = Object.freeze({
  "/tmp": "rw,noexec,nosuid,nodev,size=32m,mode=1777",
  "/opt/hivemq/data": "rw,noexec,nosuid,nodev,size=64m,mode=0700,uid=10000,gid=10000",
  "/opt/hivemq/log": "rw,noexec,nosuid,nodev,size=32m,mode=0700,uid=10000,gid=10000",
});

export class SparkplugIsolationError extends Error {}

/** @param {string} reason - 固定中文诊断，不输出 Docker 原始内容。 */
function fail(reason) {
  throw new SparkplugIsolationError(FAILURE_PREFIX + reason);
}

function empty(value) {
  return value == null || isDeepStrictEqual(value, []) || isDeepStrictEqual(value, {});
}

function validId(value) {
  return typeof value === "string" && ID.test(value);
}

/** 只构造停止态资源，不接受命令、镜像标签、宿主挂载或秘密覆盖。 */
export function createSparkplugStoppedPlan(session, imageId) {
  if (
    typeof session !== "string" ||
    !/^[0-9a-f]{32}$/u.test(session) ||
    typeof imageId !== "string" ||
    !/^sha256:[0-9a-f]{64}$/u.test(imageId)
  )
    fail("会话或镜像身份无效");
  const prefix = PREFIX + session;
  return Object.freeze({
    session,
    imageId,
    networkName: prefix + "-network",
    containerName: prefix + "-broker",
    labels: Object.freeze({ [SCOPE]: SCOPE_VALUE, [SESSION]: session }),
  });
}

function labelArgs(plan) {
  return Object.entries(plan.labels).flatMap(([key, value]) => ["--label", key + "=" + value]);
}

/** 固定停止态 Docker 参数仅供内部 Runner 和回归使用，不提供启动入口。
 * @param {string | null} [credentialSource] - 仅独立租约的固定凭据来源。 */
export function sparkplugStoppedArguments(plan, credentialSource = null) {
  const labels = labelArgs(plan);
  return {
    network: [
      "network",
      "create",
      "--driver=bridge",
      "--internal",
      "--ipv6=false",
      "--ipv4=true",
      ...labels,
      plan.networkName,
    ],
    container: [
      "container",
      "create",
      "--pull=never",
      "--platform=linux/amd64",
      "--name=" + plan.containerName,
      "--network=" + plan.networkName,
      ...labels,
      "--entrypoint=/bin/false",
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
      "--cpus=1",
      "--pids-limit=" + PIDS,
      "--restart=no",
      "--init",
      "--no-healthcheck",
      "--log-driver=none",
      ...Object.entries(TMPFS).flatMap(([path, options]) => ["--tmpfs", path + ":" + options]),
      ...(credentialSource === null
        ? []
        : ["--mount", sparkplugCredentialMountArgument(credentialSource)]),
      plan.imageId,
    ],
  };
}

function labelsMatch(labels, plan) {
  return Object.entries(plan.labels).every(([key, value]) => labels?.[key] === value);
}

function ownedNetwork(value, plan, id) {
  return (
    value?.Id === id &&
    validId(id) &&
    value.Name === plan.networkName &&
    labelsMatch(value.Labels, plan)
  );
}

function ownedStoppedContainer(value, plan, id, manifestDigest) {
  return (
    value?.Id === id &&
    validId(id) &&
    value.Name === "/" + plan.containerName &&
    labelsMatch(value.Config?.Labels, plan) &&
    value.Config?.Image === plan.imageId &&
    value.Image === plan.imageId &&
    value.ImageManifestDescriptor?.digest === manifestDigest &&
    value.State?.Status === "created" &&
    value.State.Running === false &&
    value.State.Paused === false &&
    value.State.Restarting === false &&
    value.State.Dead === false &&
    value.State.Pid === 0 &&
    value.State.OOMKilled === false &&
    value.State.StartedAt === "0001-01-01T00:00:00Z"
  );
}

/** 仅兼容已审核的 Docker 默认 MTU 和端口绑定选项，不接受任意驱动配置。 */
function networkOptionIssues(options) {
  if (options == null) return [];
  if (typeof options !== "object" || Array.isArray(options)) return ["Options.结构"];
  const issues = [];
  for (const [key, value] of Object.entries(options)) {
    if (key === "com.docker.network.driver.mtu") {
      if (
        typeof value !== "string" ||
        (value !== "0" &&
          (!/^[1-9][0-9]{0,4}$/u.test(value) || Number(value) < 576 || Number(value) > 65535))
      )
        issues.push("Options.MTU");
    } else if (key === "com.docker.network.bridge.host_binding_ipv4") {
      if (value !== "127.0.0.1" && value !== "0.0.0.0") issues.push("Options.host_binding_ipv4");
    } else {
      if (!issues.includes("Options.未知选项")) issues.push("Options.未知选项");
    }
  }
  return issues;
}

function verifyNetwork(plan, network, networkId, containerId) {
  const issues = [];
  if (!ownedNetwork(network, plan, networkId)) issues.push("Id/Name/Labels");
  if (network?.Driver !== "bridge") issues.push("Driver");
  if (network?.Scope !== "local") issues.push("Scope");
  if (network?.Internal !== true) issues.push("Internal");
  if (network?.Ingress !== false) issues.push("Ingress");
  if (network?.Attachable !== false) issues.push("Attachable");
  if (network?.EnableIPv6 !== false) issues.push("EnableIPv6");
  if (network?.EnableIPv4 !== true) issues.push("EnableIPv4");
  issues.push(...networkOptionIssues(network?.Options));
  const attached = network?.Containers;
  if (
    attached != null &&
    (typeof attached !== "object" ||
      Array.isArray(attached) ||
      !Object.keys(attached).every((id) => id === containerId))
  )
    issues.push("Containers");
  if (issues.length) fail("独立网络身份或隔离不匹配：" + issues.join("、"));
}

/** 只验证创建态检查报告；不以空 NetworkID 或挂载声明证明运行态隔离。
 * @param {string | null} [credentialSource] - 独立租约来源，默认禁止任何宿主挂载。 */
export function verifySparkplugStoppedIsolation(
  plan,
  network,
  container,
  networkId,
  containerId,
  image,
  credentialSource = null,
) {
  verifyNetwork(plan, network, networkId, containerId);
  if (!ownedStoppedContainer(container, plan, containerId, image.platformManifestDigest))
    fail("容器身份或未启动状态不匹配");
  const h = container.HostConfig;
  const c = container.Config;
  if (
    c.User !== "10000:10000" ||
    c.WorkingDir !== "/opt/hivemq" ||
    !isDeepStrictEqual(c.Entrypoint, ["/bin/false"]) ||
    !empty(c.Cmd) ||
    !isDeepStrictEqual(c.Env, image.env) ||
    !empty(c.Volumes) ||
    !empty(c.ExposedPorts) ||
    !isDeepStrictEqual(c.Healthcheck?.Test, ["NONE"])
  )
    fail("容器入口、用户或环境配置不匹配");
  if (
    h?.ReadonlyRootfs !== true ||
    h.Privileged !== false ||
    h.Init !== true ||
    h.PublishAllPorts !== false ||
    h.AutoRemove !== false ||
    h.NetworkMode !== plan.networkName ||
    !isDeepStrictEqual(h.CapDrop, ["ALL"]) ||
    !(
      isDeepStrictEqual(h.SecurityOpt, ["no-new-privileges:true"]) ||
      isDeepStrictEqual(h.SecurityOpt, ["no-new-privileges"])
    ) ||
    h.Memory !== MEMORY ||
    h.MemorySwap !== MEMORY ||
    h.NanoCpus !== CPUS ||
    h.PidsLimit !== PIDS ||
    h.RestartPolicy?.Name !== "no" ||
    h.RestartPolicy.MaximumRetryCount !== 0 ||
    h.Runtime !== "runc" ||
    h.LogConfig?.Type !== "none" ||
    !isDeepStrictEqual(h.Tmpfs, TMPFS)
  )
    fail("容器权限、资源限制或临时目录不匹配");
  if (
    ![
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
    ].every(empty) ||
    (credentialSource === null && !empty(h.Mounts)) ||
    h.PidMode !== "" ||
    h.UTSMode !== "" ||
    h.IpcMode !== "private" ||
    h.CgroupnsMode !== "private" ||
    !["", "private"].includes(h.UsernsMode) ||
    !empty(container.NetworkSettings?.Ports)
  )
    fail("容器存在额外权限、端口或宿主挂载");
  const attached = container.NetworkSettings?.Networks;
  if (
    !attached ||
    !isDeepStrictEqual(Object.keys(attached), [plan.networkName]) ||
    ![networkId, ""].includes(attached[plan.networkName]?.NetworkID)
  )
    fail("容器网络配置不匹配");
  if (credentialSource !== null) {
    verifySparkplugCredentialMount(container, credentialSource, Object.keys(TMPFS));
  } else if (
    !Array.isArray(container.Mounts) ||
    !container.Mounts.every(
      (mount) => mount.Type === "tmpfs" && Object.hasOwn(TMPFS, mount.Destination),
    )
  ) {
    fail("容器存在未知挂载");
  }
}

/** 端口注入仅用于测试；真实入口只传已登记的固定镜像和本机 Docker Runner。
 * @param {string | null} [credentialSource] - 仅独立租约的固定凭据来源。 */
export function runSparkplugStoppedCheck(
  run,
  image,
  session = randomBytes(16).toString("hex"),
  credentialSource = null,
) {
  const plan = createSparkplugStoppedPlan(session, image.imageId);
  const args = sparkplugStoppedArguments(plan, credentialSource);
  function checked(command, stage, timeout = 30000) {
    let result;
    try {
      result = run(command, false, timeout);
    } catch {
      fail(stage + "未确认完成");
    }
    if (
      result?.error ||
      result?.status !== 0 ||
      typeof result.stdout !== "string" ||
      Buffer.byteLength(result.stdout) > 1024 * 1024
    )
      fail(stage + "未确认完成");
    return result.stdout.trim();
  }
  function list(kind, filter) {
    const result = checked(
      [
        kind,
        "ls",
        ...(kind === "container" ? ["--all"] : []),
        "--quiet",
        ...(kind === "volume" ? [] : ["--no-trunc"]),
        "--filter",
        filter,
      ],
      "资源列表查询",
    );
    const ids = result ? result.split(/\r?\n/u) : [];
    if (new Set(ids).size !== ids.length || (kind !== "volume" && !ids.every(validId)))
      fail("资源列表格式无效");
    return ids;
  }
  function inspect(kind, id) {
    const output = checked([kind, "inspect", "--format", "{{json .}}", id], "资源身份查询");
    try {
      return JSON.parse(output);
    } catch {
      fail("资源身份报告格式无效");
    }
  }
  function residual() {
    for (const kind of ["container", "network", "volume"]) {
      if (
        list(kind, "label=" + SCOPE + "=" + SCOPE_VALUE).length ||
        list(kind, "name=" + PREFIX).length
      )
        fail("实验资源残留或同名前缀冲突");
    }
  }
  function sessionIds(kind) {
    return list(kind, "label=" + SESSION + "=" + session);
  }
  function createdId(command, stage, timeout) {
    const id = checked(command, stage, timeout);
    if (!validId(id)) fail(stage + "返回身份无效");
    return id;
  }
  if (
    !["amd64", "x86_64"].includes(
      checked(["info", "--format", "{{.Architecture}}"], "引擎架构查询"),
    )
  )
    fail("仅允许 Linux AMD64 引擎");
  residual();
  const failures = [];
  let networkAttempted = false;
  let containerAttempted = false;
  let networkId;
  let containerId;
  let containerReclaimed = true;
  try {
    networkAttempted = true;
    networkId = createdId(args.network, "独立网络创建", 30000);
    verifyNetwork(plan, inspect("network", networkId), networkId, undefined);
    containerAttempted = true;
    containerReclaimed = false;
    containerId = createdId(args.container, "停止态容器创建", 120000);
    if (
      !isDeepStrictEqual(sessionIds("container"), [containerId]) ||
      !isDeepStrictEqual(sessionIds("network"), [networkId]) ||
      sessionIds("volume").length
    )
      fail("本次资源台账不匹配");
    verifySparkplugStoppedIsolation(
      plan,
      inspect("network", networkId),
      inspect("container", containerId),
      networkId,
      containerId,
      image,
      credentialSource,
    );
  } catch (error) {
    failures.push(
      error instanceof SparkplugIsolationError
        ? error.message.slice(FAILURE_PREFIX.length)
        : error instanceof SparkplugMountError
          ? error.message
          : "Sparkplug 停止态创建未确认完成",
    );
  }
  // 仅回收本次已尝试创建、唯一标签命中且身份重新核实的资源；不强制删除或清理其他实验。
  if (containerAttempted) {
    try {
      const ids = sessionIds("container");
      if (ids.length > 1 || (containerId && ids.length && ids[0] !== containerId))
        fail("容器回收身份冲突");
      if (ids.length === 1) {
        const id = ids[0];
        if (
          !ownedStoppedContainer(inspect("container", id), plan, id, image.platformManifestDigest)
        )
          fail("容器归属或未启动状态未确认，拒绝删除");
        checked(["container", "rm", id], "停止态容器回收");
      }
      if (sessionIds("container").length) fail("容器回收未确认");
      containerReclaimed = true;
    } catch {
      failures.push("Sparkplug 停止态容器回收未确认");
    }
  }
  if (networkAttempted) {
    try {
      if (!containerReclaimed) fail("容器回收未确认，拒绝删除网络");
      const ids = sessionIds("network");
      if (ids.length > 1 || (networkId && ids.length && ids[0] !== networkId))
        fail("网络回收身份冲突");
      if (ids.length === 1) {
        const id = ids[0];
        const value = inspect("network", id);
        if (
          !ownedNetwork(value, plan, id) ||
          !empty(value.Containers) ||
          sessionIds("container").length
        )
          fail("网络归属或连接状态未确认，拒绝删除");
        checked(["network", "rm", id], "独立网络回收");
      }
      if (sessionIds("network").length) fail("网络回收未确认");
    } catch {
      failures.push("Sparkplug 独立网络回收未确认");
    }
  }
  try {
    residual();
  } catch {
    failures.push("Sparkplug 实验残留查询未确认");
  }
  if (failures.length) fail(failures.join("；"));
  return Object.freeze({
    status: "SPARKPLUG_BROKER_STOPPED_ISOLATION_VERIFIED",
    imageId: plan.imageId,
    containersCreated: 1,
    networksCreated: 1,
    resourcesReclaimed: true,
    residualResources: false,
    stoppedIsolationVerified: true,
    ...(credentialSource === null ? {} : { dockerMountVerified: true }),
    runtimeIsolationVerified: false,
    secretFilesCreated: false,
    licenseReviewComplete: false,
    imageSecurityVerified: false,
    extensionCompatibilityVerified: false,
    startupAdmitted: false,
    brokerStarted: false,
  });
}

/** 复用已验收固定镜像身份，供无挂载及只读凭据停止态入口使用。 */
export async function inspectFixedSparkplugImage(run) {
  const { SPARKPLUG_CANDIDATE_ID } = await import("./sparkplug-broker-content.mjs");
  const { SPARKPLUG_BUILD_BASE, verifySparkplugBuildImage } =
    await import("./sparkplug-broker-build-identity.mjs");
  function inspect(id) {
    const result = run(["image", "inspect", "--format", "{{json .}}", id], false, 30000);
    if (
      result?.error ||
      result?.status !== 0 ||
      typeof result.stdout !== "string" ||
      Buffer.byteLength(result.stdout) > 1024 * 1024
    )
      fail("固定镜像查询失败");
    try {
      return JSON.parse(result.stdout);
    } catch {
      fail("固定镜像报告格式无效");
    }
  }
  const base = inspect(SPARKPLUG_BUILD_BASE);
  const image = inspect(SPARKPLUG_CANDIDATE_ID);
  if (image?.Id !== SPARKPLUG_CANDIDATE_ID) fail("固定镜像身份不匹配");
  const identity = verifySparkplugBuildImage(base, image, {
    "containerimage.digest": SPARKPLUG_CANDIDATE_ID,
    "containerimage.descriptor": image.Descriptor,
  });
  if (
    identity.imageIdKind !== "TARGET_DESCRIPTOR" ||
    identity.addedLayers !== 2 ||
    !Array.isArray(image.Config?.Env)
  )
    fail("固定镜像存储或配置不匹配");
  // 固定目标及平台清单均来自已验收 OCI 证据；不将配置摘要冒充平台清单。
  return Object.freeze({
    imageId: SPARKPLUG_CANDIDATE_ID,
    platformManifestDigest:
      "sha256:c37f41fef9e7790d107eb5b81108b8b388913d99f0a6a96ce534f06bf2a6cdc5",
    env: Object.freeze([...image.Config.Env]),
  });
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    if (!isDeepStrictEqual(process.argv.slice(2), ["--confirm-sparkplug-stopped-only"]))
      fail("需要唯一固定停止态确认参数");
    const { createLocalDockerRunner } = await import("./docker-opcua-lab.mjs");
    const { run } = createLocalDockerRunner();
    const report = runSparkplugStoppedCheck(run, await inspectFixedSparkplugImage(run));
    process.stdout.write(JSON.stringify(report) + "\n");
  } catch (error) {
    const message =
      error instanceof SparkplugIsolationError
        ? error.message
        : "Sparkplug 固定停止态验收未完成，外部异常已脱敏";
    process.stderr.write(message + "\n");
    process.exitCode = 1;
  }
}
