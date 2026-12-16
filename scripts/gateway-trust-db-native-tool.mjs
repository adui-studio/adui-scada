import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import {
  gatewayTrustNativeProbeCommand,
  reviewGatewayTrustNativeProbeLifecycle,
  reviewGatewayTrustNativeFailedProbeLifecycle,
} from "./gateway-trust-db-native-lifecycle.mjs";

const digestPattern = /^sha256:[0-9a-f]{64}$/u;
const containerIdPattern = /^[0-9a-f]{64}$/u;
const manifestTypes = [
  "application/vnd.oci.image.manifest.v1+json",
  "application/vnd.docker.distribution.manifest.v2+json",
];
const indexTypes = [
  "application/vnd.oci.image.index.v1+json",
  "application/vnd.docker.distribution.manifest.list.v2+json",
];
const configTypes = [
  "application/vnd.oci.image.config.v1+json",
  "application/vnd.docker.container.image.v1+json",
];
const layerTypes = [
  "application/vnd.oci.image.layer.v1.tar",
  "application/vnd.oci.image.layer.v1.tar+gzip",
  "application/vnd.oci.image.layer.v1.tar+zstd",
  "application/vnd.docker.image.rootfs.diff.tar.gzip",
];
const scope = "org.adui.scada.scope";
const toolScope = "gateway-trust-native-tool";
const project = "adui-scada-gateway-trust-lab";
const creationLabel = "com.adui-studio.gateway-trust.creation";
const tmpfs = "rw,noexec,nosuid,nodev,size=67108864,mode=0700,uid=10000,gid=10000";
const reviews = new WeakMap();
export const gatewayTrustNativeToolStoppedLimits = Object.freeze({
  memory: 256 * 1024 * 1024,
  nanoCpus: 1000000000,
  pids: 64,
  shmSize: 16 * 1024 * 1024,
});

function requireMatch(condition, reason) {
  if (!condition) throw new Error("可信采集原生工具审核失败：" + reason);
}

function readJson(raw) {
  requireMatch(
    Buffer.isBuffer(raw) && raw.length > 0 && raw.length <= 2 * 1024 * 1024,
    "元数据字节范围",
  );
  const bytes = Buffer.from(raw);
  const text = bytes.toString("utf8");
  requireMatch(Buffer.from(text).equals(bytes), "元数据编码");
  let value;
  try {
    value = JSON.parse(text);
  } catch {
    requireMatch(false, "元数据格式");
  }
  requireMatch(value !== null && typeof value === "object" && !Array.isArray(value), "元数据对象");
  return {
    value,
    digest: "sha256:" + createHash("sha256").update(bytes).digest("hex"),
    size: bytes.length,
  };
}

function descriptorValid(descriptor, types) {
  return (
    descriptor &&
    types.includes(descriptor.mediaType) &&
    typeof descriptor.digest === "string" &&
    digestPattern.test(descriptor.digest) &&
    Number.isSafeInteger(descriptor.size) &&
    descriptor.size > 0 &&
    descriptor.urls === undefined &&
    descriptor.data === undefined
  );
}

function binds(descriptor, raw, types) {
  return (
    descriptorValid(descriptor, types) &&
    descriptor.digest === raw.digest &&
    descriptor.size === raw.size
  );
}

function emptyList(value) {
  return value == null || (Array.isArray(value) && value.length === 0);
}

function emptyMap(value) {
  return (
    value == null ||
    (typeof value === "object" && !Array.isArray(value) && Object.keys(value).length === 0)
  );
}

function configuration(config) {
  requireMatch(
    config?.User === "10000:10000" &&
      config.WorkingDir === "/workspace" &&
      isDeepStrictEqual(config.Entrypoint, ["/bin/false"]) &&
      emptyList(config.Cmd) &&
      emptyMap(config.Volumes) &&
      emptyMap(config.ExposedPorts) &&
      emptyList(config.OnBuild) &&
      (config.Healthcheck == null || isDeepStrictEqual(config.Healthcheck, { Test: ["NONE"] })) &&
      config.Labels?.[scope] === toolScope,
    "非执行镜像配置",
  );
  const env = config.Env;
  requireMatch(Array.isArray(env) && env.every((entry) => typeof entry === "string"), "环境白名单");
  const expected = new Set([
    "PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin",
    "NODE_VERSION=24.18.0",
    "HOME=/tmp",
  ]);
  const names = new Set();
  for (const entry of env) {
    const name = entry.split("=")[0];
    requireMatch(
      !names.has(name) &&
        (expected.has(entry) || /^YARN_VERSION=[0-9]+\.[0-9]+\.[0-9]+$/u.test(entry)),
      "环境白名单",
    );
    names.add(name);
  }
  requireMatch(
    [...expected].every((entry) => env.includes(entry)),
    "环境白名单",
  );
  return env.slice();
}

/** 只审查调用方提供的原始元数据，不认证来源、镜像层内容或批准启动。 */
export function reviewGatewayTrustNativeToolImage(manifestRaw, configRaw, inspectRaw, indexRaw) {
  const manifest = readJson(manifestRaw);
  const config = readJson(configRaw);
  const inspect = readJson(inspectRaw).value;
  const m = manifest.value;
  const c = config.value;
  requireMatch(
    m.schemaVersion === 2 &&
      manifestTypes.includes(m.mediaType) &&
      binds(m.config, config, configTypes) &&
      Array.isArray(m.layers) &&
      m.layers.length > 0 &&
      m.layers.every((layer) => descriptorValid(layer, layerTypes)),
    "清单和配置绑定",
  );
  requireMatch(
    c.os === "linux" &&
      c.architecture === "amd64" &&
      inspect.Os === "linux" &&
      inspect.Architecture === "amd64",
    "平台不匹配",
  );
  requireMatch(
    c.rootfs?.type === "layers" &&
      Array.isArray(c.rootfs.diff_ids) &&
      c.rootfs.diff_ids.length === m.layers.length &&
      c.rootfs.diff_ids.every((id) => typeof id === "string" && digestPattern.test(id)) &&
      inspect.RootFS?.Type === "layers" &&
      isDeepStrictEqual(inspect.RootFS.Layers, c.rootfs.diff_ids),
    "文件系统层标识",
  );
  const env = configuration(c.config);
  requireMatch(isDeepStrictEqual(configuration(inspect.Config), env), "镜像检查配置漂移");
  let target = manifest;
  let targetTypes = manifestTypes;
  if (indexRaw !== undefined) {
    const index = readJson(indexRaw);
    const entries = index.value.manifests;
    requireMatch(
      index.value.schemaVersion === 2 &&
        indexTypes.includes(index.value.mediaType) &&
        Array.isArray(entries),
      "目标索引格式",
    );
    const platforms = entries.filter(
      (entry) =>
        entry?.platform?.os === "linux" &&
        entry.platform.architecture === "amd64" &&
        entry.platform.variant === undefined,
    );
    requireMatch(
      platforms.length === 1 &&
        binds(platforms[0], manifest, manifestTypes) &&
        entries.every(
          (entry) =>
            entry === platforms[0] ||
            (descriptorValid(entry, manifestTypes) &&
              entry.platform?.os === "unknown" &&
              entry.platform.architecture === "unknown" &&
              entry.annotations?.["vnd.docker.reference.type"] === "attestation-manifest" &&
              entry.annotations?.["vnd.docker.reference.digest"] === manifest.digest),
        ) &&
        new Set(entries.map((entry) => entry.digest)).size === entries.length,
      "目标索引平台绑定",
    );
    target = index;
    targetTypes = indexTypes;
  }
  const legacy = inspect.Descriptor == null;
  requireMatch(
    legacy
      ? indexRaw === undefined && inspect.Id === config.digest
      : inspect.Id === target.digest && binds(inspect.Descriptor, target, targetTypes),
    "本地镜像身份",
  );
  const report = Object.freeze({
    status: "GATEWAY_TRUST_NATIVE_TOOL_METADATA_REVIEWED",
    imageId: inspect.Id,
    imageIdKind: legacy ? "CONFIG_DIGEST" : "TARGET_DESCRIPTOR",
    manifestDigest: manifest.digest,
    configDigest: config.digest,
    targetDigest: target.digest,
    layerCount: m.layers.length,
    imageContentVerified: false,
    imageSecurityVerified: false,
    toolImageApproved: false,
    startupAdmitted: false,
    baselineCatalogVerified: false,
    baselineAclVerified: false,
    databaseAdmissionPassed: false,
    planAdmitted: false,
    databaseWriteAdmitted: false,
    productionAdmitted: false,
  });
  reviews.set(report, { env, inspect });
  return report;
}

/** 绑定同次构建报告与原始镜像元数据；不证明构建来源、层内容或启动许可。 */
export function reviewGatewayTrustNativeToolBuildOutput(
  metadataRaw,
  manifestRaw,
  configRaw,
  inspectRaw,
  indexRaw,
) {
  const metadata = readJson(metadataRaw);
  const image = reviewGatewayTrustNativeToolImage(manifestRaw, configRaw, inspectRaw, indexRaw);
  const target = readJson(indexRaw ?? manifestRaw);
  const descriptor = metadata.value["containerimage.descriptor"];
  const types = indexRaw === undefined ? manifestTypes : indexTypes;
  requireMatch(
    Object.hasOwn(metadata.value, "containerimage.digest") &&
      metadata.value["containerimage.digest"] === target.digest &&
      Object.hasOwn(metadata.value, "containerimage.descriptor") &&
      binds(descriptor, target, types) &&
      descriptor.mediaType === target.value.mediaType,
    "构建目标描述符绑定",
  );
  const hasConfigDigest = Object.hasOwn(metadata.value, "containerimage.config.digest");
  const reportedConfigDigest = hasConfigDigest
    ? metadata.value["containerimage.config.digest"]
    : null;
  requireMatch(
    hasConfigDigest
      ? reportedConfigDigest === image.configDigest
      : image.imageIdKind === "TARGET_DESCRIPTOR",
    "构建配置摘要绑定",
  );
  if (Object.hasOwn(descriptor, "annotations")) {
    const annotations = descriptor.annotations;
    requireMatch(
      annotations !== null &&
        typeof annotations === "object" &&
        !Array.isArray(annotations) &&
        (!Object.hasOwn(annotations, "containerimage.config.digest") ||
          annotations["containerimage.config.digest"] === image.configDigest),
      "构建配置摘要注解",
    );
  }
  const inspect = readJson(inspectRaw).value;
  requireMatch(
    image.imageIdKind === "CONFIG_DIGEST" || inspect.Descriptor?.mediaType === descriptor.mediaType,
    "构建与本地描述符绑定",
  );
  const report = Object.freeze({
    ...image,
    status: "GATEWAY_TRUST_NATIVE_TOOL_BUILD_METADATA_REVIEWED",
    buildMetadataBound: true,
    buildMetadataDigest: metadata.digest,
    reportedConfigDigest,
  });
  reviews.set(report, reviews.get(image));
  return report;
}

/** 仅核对构建回执与本机检查快照；仍须独立取得原始 OCI 字节。 */
export function reviewGatewayTrustNativeToolBuildReceipt(metadataRaw, inspectRaw, iid) {
  const metadata = readJson(metadataRaw);
  const inspect = readJson(inspectRaw).value;
  const target = metadata.value["containerimage.digest"];
  const descriptor = metadata.value["containerimage.descriptor"];
  const hasConfig = Object.hasOwn(metadata.value, "containerimage.config.digest");
  const configDigest = hasConfig ? metadata.value["containerimage.config.digest"] : null;
  requireMatch(
    typeof target === "string" &&
      digestPattern.test(target) &&
      descriptorValid(descriptor, [...manifestTypes, ...indexTypes]) &&
      descriptor.digest === target &&
      (!hasConfig || (typeof configDigest === "string" && digestPattern.test(configDigest))),
    "构建回执形状",
  );
  const legacy = inspect.Descriptor == null;
  requireMatch(
    typeof iid === "string" &&
      digestPattern.test(iid) &&
      inspect.Id === iid &&
      (legacy
        ? hasConfig && iid === configDigest && manifestTypes.includes(descriptor.mediaType)
        : iid === target &&
          descriptorValid(inspect.Descriptor, [...manifestTypes, ...indexTypes]) &&
          inspect.Descriptor.digest === target &&
          inspect.Descriptor.size === descriptor.size &&
          inspect.Descriptor.mediaType === descriptor.mediaType),
    "构建回执本机身份",
  );
  requireMatch(inspect.Os === "linux" && inspect.Architecture === "amd64", "平台不匹配");
  configuration(inspect.Config);
  requireMatch(
    inspect.RootFS?.Type === "layers" &&
      Array.isArray(inspect.RootFS.Layers) &&
      inspect.RootFS.Layers.length > 0 &&
      inspect.RootFS.Layers.every((id) => typeof id === "string" && digestPattern.test(id)),
    "文件系统层标识",
  );
  return Object.freeze({
    imageId: iid,
    imageIdKind: legacy ? "CONFIG_DIGEST" : "TARGET_DESCRIPTOR",
    targetDigest: target,
    reportedConfigDigest: configDigest,
    buildMetadataDigest: metadata.digest,
    localBuildReceiptMatched: true,
    buildMetadataBound: false,
    imageContentVerified: false,
    imageSecurityVerified: false,
    toolImageApproved: false,
    startupAdmitted: false,
    baselineCatalogVerified: false,
    baselineAclVerified: false,
    databaseAdmissionPassed: false,
    planAdmitted: false,
    databaseWriteAdmitted: false,
    productionAdmitted: false,
  });
}

/** 只接受同模块原始构建元数据审核记录，核对完整本机检查对象，不签发创建或启动许可。
 * @param {ReturnType<typeof reviewGatewayTrustNativeToolBuildOutput>} image 原始构建元数据记录
 * @param {Buffer} inspectRaw 本次本机镜像检查原文
 */
export function verifyGatewayTrustNativeToolLocalImage(image, inspectRaw) {
  const proof = reviews.get(image);
  requireMatch(
    proof !== undefined &&
      image.buildMetadataBound === true &&
      isDeepStrictEqual(readJson(inspectRaw).value, proof.inspect),
    "本机工具镜像原始构建身份",
  );
}

/** 只生成未来显式授权的停止态创建参数；本函数不调用 Docker。
 * @param {ReturnType<typeof reviewGatewayTrustNativeToolBuildOutput>} image 同模块原始构建元数据记录
 * @param {string} databaseId 完整数据库容器 ID
 * @param {string} creationId 同进程资源创建标签
 */
export function buildGatewayTrustNativeToolStoppedArgs(image, databaseId, creationId) {
  requireMatch(
    reviews.has(image) &&
      image.buildMetadataBound === true &&
      digestPattern.test(image.imageId) &&
      containerIdPattern.test(databaseId) &&
      /^[0-9a-f]{32}$/u.test(creationId),
    "停止态工具创建候选身份",
  );
  const limits = gatewayTrustNativeToolStoppedLimits;
  return Object.freeze([
    "container",
    "create",
    "--name",
    "adui-scada-gateway-trust-native-tool",
    "--platform",
    "linux/amd64",
    "--pull",
    "never",
    "--network",
    "container:" + databaseId,
    "--label",
    "com.docker.compose.project=" + project,
    "--label",
    "com.docker.compose.service=native-tool",
    "--label",
    creationLabel + "=" + creationId,
    "--interactive",
    "--attach",
    "stdin",
    "--attach",
    "stdout",
    "--attach",
    "stderr",
    "--user",
    "10000:10000",
    "--workdir",
    "/workspace",
    "--read-only",
    "--cap-drop",
    "ALL",
    "--security-opt",
    "no-new-privileges=true",
    "--ipc",
    "private",
    "--cgroupns",
    "private",
    "--runtime",
    "runc",
    "--memory",
    String(limits.memory),
    "--memory-swap",
    String(limits.memory),
    "--cpus",
    "1",
    "--pids-limit",
    String(limits.pids),
    "--shm-size",
    String(limits.shmSize),
    "--tmpfs",
    "/tmp:" + tmpfs,
    "--restart",
    "no",
    "--log-driver",
    "none",
    "--no-healthcheck",
    "--entrypoint",
    gatewayTrustNativeProbeCommand.executable,
    image.imageId,
    gatewayTrustNativeProbeCommand.script,
  ]);
}

function exactIds(actual, expected) {
  return (
    Array.isArray(actual) &&
    actual.length === expected.length &&
    new Set(actual).size === expected.length &&
    expected.every((id) => actual.includes(id))
  );
}

/** 仅审核候选双容器名册及工具快照，不变更原单库宿主门禁。
 * @param {"created" | "running" | "exited" | "failed-probe-exited"} phase 固定工具预期状态；非零退出仅用于独立退役。
 */
export function reviewGatewayTrustNativeToolSnapshot(image, expected, roster, toolRaw, phase) {
  const proof = reviews.get(image);
  requireMatch(proof !== undefined, "镜像元数据记录来源");
  const env = proof.env;
  const db = expected?.databaseId;
  const tool = expected?.toolId;
  const creation = expected?.creationId;
  requireMatch(
    typeof db === "string" &&
      containerIdPattern.test(db) &&
      typeof tool === "string" &&
      containerIdPattern.test(tool) &&
      db !== tool &&
      typeof creation === "string" &&
      /^[0-9a-f]{32}$/u.test(creation),
    "候选资源身份",
  );
  requireMatch(
    exactIds(roster?.projectContainerIds, [db, tool]) &&
      exactIds(roster?.creationContainerIds, [db, tool]) &&
      exactIds(roster?.databaseNameIds, [db]) &&
      exactIds(roster?.toolNameIds, [tool]) &&
      (exactIds(roster?.networkMemberIds, [db]) ||
        ((phase === "created" || phase === "failed-probe-exited") &&
          exactIds(roster?.networkMemberIds, []))) &&
      exactIds(roster?.volumeReferenceIds, [db]),
    "候选双容器名册",
  );
  const item = readJson(toolRaw).value;
  const h = item.HostConfig;
  requireMatch(
    item.Id === tool &&
      item.Name === "/adui-scada-gateway-trust-native-tool" &&
      item.Image === image.imageId &&
      item.Config?.Labels?.["com.docker.compose.project"] === project &&
      item.Config.Labels["com.docker.compose.service"] === "native-tool" &&
      item.Config.Labels[creationLabel] === creation,
    "工具容器身份",
  );
  if (phase === "failed-probe-exited") reviewGatewayTrustNativeFailedProbeLifecycle(item);
  else reviewGatewayTrustNativeProbeLifecycle(item, phase);
  // 容器命令已独立精确核验；其余配置沿用原非执行镜像白名单。
  requireMatch(
    isDeepStrictEqual(
      configuration({ ...item.Config, Entrypoint: ["/bin/false"], Cmd: null }),
      env,
    ),
    "工具容器身份",
  );
  requireMatch(
    h?.NetworkMode === "container:" + db &&
      emptyMap(item.NetworkSettings?.Networks) &&
      emptyMap(item.NetworkSettings?.Ports) &&
      emptyMap(h.PortBindings) &&
      h.PublishAllPorts === false &&
      h.ReadonlyRootfs === true &&
      h.Privileged === false &&
      h.PidMode === "" &&
      h.IpcMode === "private" &&
      h.UTSMode === "" &&
      h.UsernsMode === "" &&
      emptyList(h.Links) &&
      emptyList(h.CapAdd) &&
      isDeepStrictEqual(h.CapDrop, ["ALL"]) &&
      emptyList(h.Devices) &&
      emptyList(h.DeviceRequests) &&
      emptyList(h.DeviceCgroupRules) &&
      emptyList(h.GroupAdd) &&
      emptyList(h.ExtraHosts) &&
      emptyMap(h.Sysctls) &&
      isDeepStrictEqual(h.SecurityOpt, ["no-new-privileges=true"]) &&
      isDeepStrictEqual(h.RestartPolicy, { Name: "no", MaximumRetryCount: 0 }) &&
      h.AutoRemove === false &&
      h.LogConfig?.Type === "none" &&
      emptyMap(h.LogConfig.Config),
    "候选网络与权限隔离",
  );
  const limits = gatewayTrustNativeToolStoppedLimits;
  requireMatch(
    h.CgroupnsMode === "private" &&
      h.Runtime === "runc" &&
      h.Memory === limits.memory &&
      h.MemorySwap === limits.memory &&
      h.NanoCpus === limits.nanoCpus &&
      h.PidsLimit === limits.pids &&
      h.ShmSize === limits.shmSize &&
      (h.OomKillDisable == null || h.OomKillDisable === false) &&
      (h.Init == null || h.Init === false) &&
      (h.CgroupParent == null || h.CgroupParent === "") &&
      (h.CpuQuota == null || h.CpuQuota === 0) &&
      (h.CpuPeriod == null || h.CpuPeriod === 0) &&
      (h.MemoryReservation == null || h.MemoryReservation === 0) &&
      (h.CpusetCpus == null || h.CpusetCpus === "") &&
      (h.CpusetMems == null || h.CpusetMems === ""),
    "候选资源与运行时隔离",
  );
  requireMatch(
    emptyList(h.Binds) &&
      emptyList(h.Mounts) &&
      emptyList(h.VolumesFrom) &&
      isDeepStrictEqual(h.Tmpfs, { "/tmp": tmpfs }) &&
      Array.isArray(item.Mounts) &&
      item.Mounts.length <= 1 &&
      item.Mounts.every(
        (mount) =>
          mount.Type === "tmpfs" &&
          mount.Destination === "/tmp" &&
          mount.RW === true &&
          !mount.Source,
      ),
    "候选非持久挂载",
  );
  return Object.freeze({
    status:
      phase === "created"
        ? "GATEWAY_TRUST_NATIVE_TOOL_STOPPED_CANDIDATE_REVIEWED"
        : phase === "running"
          ? "GATEWAY_TRUST_NATIVE_TOOL_RUNNING_CANDIDATE_REVIEWED"
          : phase === "failed-probe-exited"
            ? "GATEWAY_TRUST_NATIVE_TOOL_FAILED_PROBE_RETIREMENT_REVIEWED"
            : "GATEWAY_TRUST_NATIVE_TOOL_EXITED_CANDIDATE_REVIEWED",
    candidateRosterMatched: true,
    candidateIsolationMatched: true,
    databaseHostVerified: false,
    actualToolIsolationVerified: false,
    toolImageApproved: false,
    startupAdmitted: false,
    baselineCatalogVerified: false,
    baselineAclVerified: false,
    databaseAdmissionPassed: false,
    planAdmitted: false,
    databaseWriteAdmitted: false,
    productionAdmitted: false,
  });
}

/** 保留从未启动的独立停止态入口，不允许调用方替换预期状态。 */
export function reviewGatewayTrustNativeToolStopped(image, expected, roster, toolRaw) {
  return reviewGatewayTrustNativeToolSnapshot(image, expected, roster, toolRaw, "created");
}
