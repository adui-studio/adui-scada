import { createHash, randomBytes } from "node:crypto";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";
import { performance } from "node:perf_hooks";
import {
  buildGatewayTrustContainerArgs,
  gatewayTrustBootstrap,
  gatewayTrustBootstrapCommand,
} from "./gateway-trust-db-bootstrap.mjs";
import { startGatewayTrustBootstrap } from "./gateway-trust-db-start.mjs";
import { executeGatewayTrustNativeStoppedCreation } from "./gateway-trust-db-native-create.mjs";
import { reviewGatewayTrustDualDatabaseTransition } from "./gateway-trust-db-dual-runtime.mjs";
import {
  buildGatewayTrustNativeToolStoppedArgs,
  reviewGatewayTrustNativeToolSnapshot,
  verifyGatewayTrustNativeToolLocalImage,
} from "./gateway-trust-db-native-tool.mjs";
import {
  captureGatewayTrustNativeOomCapability,
  classifyGatewayTrustNativeProbeTransitionFailure,
  reviewGatewayTrustNativeProbeTransition,
} from "./gateway-trust-db-native-lifecycle.mjs";
import {
  classifyGatewayTrustNativeProbeFailure,
  executeGatewayTrustNativeProbe,
} from "./gateway-trust-db-native-probe.mjs";
import {
  executeGatewayTrustDualLabCandidate,
  GatewayTrustDualLabError,
} from "./gateway-trust-db-dual-lab.mjs";
import {
  assertGatewayTrustDualOperationRequest,
  assertGatewayTrustDualReviewedImage,
  createGatewayTrustDualOperationApproval,
} from "./gateway-trust-db-dual-approval.mjs";
import { createGatewayTrustSecretLease } from "./gateway-trust-db-secrets.mjs";
import {
  assertGatewayTrustRetainedAuthLifecycle,
  createGatewayTrustRetainedAuthRegistry,
  gatewayTrustRetainedAuthTarget,
} from "./gateway-trust-db-retained-auth-state.mjs";
import { createGatewayTrustRetainedClusterCandidate } from "./gateway-trust-db-retained-cluster-session.mjs";
import { verifyGatewayTrustRetainedCredentialMetadataCandidate } from "./gateway-trust-db-retained-credential-metadata.mjs";

const indexDigest = "sha256:4ea94de574c17f0372722806c949757050fbb1cd7648410fe45d6bba275cc00e";
const manifestDigest = "sha256:3fb624f672a1cb628d0bdc0f533cffad31345421eedf16ab1f85ed1ea0d07d2e";
const configDigest = "sha256:d4bc84774caeb69f85d1453368c340824392d6ca9bca20ba8594b7f47ffa39e2";

// 固定候选资源名称并不代表资源已创建或已获得操作授权。
export const gatewayTrustDbTarget = Object.freeze({
  project: "adui-scada-gateway-trust-lab",
  container: "adui-scada-gateway-trust-postgres",
  network: "adui-scada-gateway-trust-net",
  volume: "adui-scada-gateway-trust-data",
  database: "adui_scada_gateway_trust_lab",
  owner: "adui_scada_gateway_lab_owner",
  inspector: "adui_scada_gateway_lab_inspector",
  image: "docker.io/library/postgres@" + indexDigest,
  indexDigest,
  manifestDigest,
  configDigest,
  platform: "linux/amd64",
  serverVersion: 190000,
  dataTarget: "/var/lib/postgresql",
});

const target = gatewayTrustDbTarget;
const nativeToolName = "adui-scada-gateway-trust-native-tool";
const projectLabel = "label=com.docker.compose.project=" + target.project;
const hexId = /^[0-9a-f]{64}$/u;
const imageFormat =
  '{"id":{{json .Id}},"descriptor":{{json .Descriptor}},"os":{{json .Os}},"arch":{{json .Architecture}}}';
const containerFormat = [
  '{"id":{{json .Id}},"name":{{json .Name}},"image":{{json .Image}},',
  '"imageManifestDescriptor":{{json .ImageManifestDescriptor}},',
  '"project":{{json (index .Config.Labels "com.docker.compose.project")}},',
  '"service":{{json (index .Config.Labels "com.docker.compose.service")}},',
  '"running":{{json .State.Running}},"paused":{{json .State.Paused}},',
  '"restarting":{{json .State.Restarting}},"status":{{json .State.Status}},',
  '"networkMode":{{json .HostConfig.NetworkMode}},"networks":{{json .NetworkSettings.Networks}},',
  '"bindings":{{json .HostConfig.PortBindings}},"ports":{{json .NetworkSettings.Ports}},',
  '"publishAll":{{json .HostConfig.PublishAllPorts}},"privileged":{{json .HostConfig.Privileged}},',
  '"pidMode":{{json .HostConfig.PidMode}},"ipcMode":{{json .HostConfig.IpcMode}},',
  '"capAdd":{{json .HostConfig.CapAdd}},"devices":{{json .HostConfig.Devices}},',
  '"mounts":{{json .Mounts}}}',
].join("");
const networkFormat = [
  '{"id":{{json .Id}},"name":{{json .Name}},"driver":{{json .Driver}},',
  '"scope":{{json .Scope}},"internal":{{json .Internal}},"ipv4":{{json .EnableIPv4}},',
  '"ipv6":{{json .EnableIPv6}},"ingress":{{json .Ingress}},"attachable":{{json .Attachable}},',
  '"options":{{json .Options}},"members":{{json .Containers}},',
  '"project":{{json (index .Labels "com.docker.compose.project")}}}',
].join("");
const volumeFormat = [
  '{"name":{{json .Name}},"createdAt":{{json .CreatedAt}},"driver":{{json .Driver}},',
  '"scope":{{json .Scope}},"options":{{json .Options}},"mountpoint":{{json .Mountpoint}},',
  '"project":{{json (index .Labels "com.docker.compose.project")}}}',
].join("");

class GatewayTrustHostError extends Error {}

function requireMatch(condition, message) {
  if (!condition) throw new GatewayTrustHostError(message);
}

function checked(run, args, stage) {
  let result;
  try {
    result = run(args, false, 30000);
  } catch {
    throw new GatewayTrustHostError("可信采集宿主查询失败：" + stage);
  }
  requireMatch(
    result?.status === 0 && !result.error && typeof result.stdout === "string",
    "可信采集宿主查询失败：" + stage,
  );
  return result.stdout.trim();
}

function inspect(run, kind, name, format, stage) {
  const platformArgs = kind === "image" ? ["--platform", target.platform] : [];
  const output = checked(run, [kind, "inspect", "--format", format, ...platformArgs, name], stage);
  try {
    return JSON.parse(output);
  } catch {
    throw new GatewayTrustHostError("可信采集宿主目录格式无效：" + stage);
  }
}

function isId(value) {
  return typeof value === "string" && hexId.test(value);
}

function emptyMap(value) {
  return (
    value === null ||
    (value && typeof value === "object" && !Array.isArray(value) && Object.keys(value).length === 0)
  );
}

function emptyArray(value) {
  return value === null || (Array.isArray(value) && value.length === 0);
}

function noPublishedPorts(value) {
  return (
    value === null ||
    (value &&
      typeof value === "object" &&
      !Array.isArray(value) &&
      Object.values(value).every((entry) => entry === null))
  );
}

function readImage(run) {
  const image = inspect(run, "image", target.image, imageFormat, "固定本地镜像");
  requireMatch(image?.os === "linux" && image.arch === "amd64", "可信采集固定镜像平台不一致");
  const descriptor = image.descriptor;
  if (image.id === configDigest && (descriptor === null || descriptor === undefined)) {
    return {
      imageId: image.id,
      imageIdKind: "CONFIG_DIGEST",
      descriptorSize: null,
      descriptorMediaType: null,
    };
  }
  requireMatch(
    image.id === manifestDigest &&
      descriptor?.digest === manifestDigest &&
      Number.isSafeInteger(descriptor.size) &&
      descriptor.size > 0 &&
      [
        "application/vnd.oci.image.manifest.v1+json",
        "application/vnd.docker.distribution.manifest.v2+json",
      ].includes(descriptor.mediaType),
    "可信采集固定镜像身份不一致",
  );
  return {
    imageId: image.id,
    imageIdKind: "TARGET_DESCRIPTOR",
    descriptorSize: descriptor.size,
    descriptorMediaType: descriptor.mediaType,
  };
}

// 容器镜像引用与选定平台内容身份不能混为一谈；固定索引本身不证明实际平台。
/** @param {{image?: string, imageManifestDescriptor?: {digest?: string, size?: number, mediaType?: string, platform?: {os?: string, architecture?: string} | null} | null} | null | undefined} container 容器同一次目录投影。 @param {ReturnType<typeof readImage>} image 已核验的本地平台镜像。 */
function matchesContainerImage(container, image) {
  const descriptor = container?.imageManifestDescriptor;
  if (image.imageIdKind === "CONFIG_DIGEST") {
    return (
      image.imageId === configDigest &&
      container?.image === configDigest &&
      (descriptor === null || descriptor === undefined)
    );
  }
  return (
    image.imageIdKind === "TARGET_DESCRIPTOR" &&
    image.imageId === manifestDigest &&
    (container?.image === indexDigest || container?.image === manifestDigest) &&
    descriptor !== null &&
    typeof descriptor === "object" &&
    !Array.isArray(descriptor) &&
    descriptor.digest === manifestDigest &&
    descriptor.size === image.descriptorSize &&
    typeof descriptor.size === "number" &&
    Number.isSafeInteger(descriptor.size) &&
    descriptor.size > 0 &&
    typeof descriptor.mediaType === "string" &&
    descriptor.mediaType === image.descriptorMediaType &&
    [
      "application/vnd.oci.image.manifest.v1+json",
      "application/vnd.docker.distribution.manifest.v2+json",
    ].includes(descriptor.mediaType) &&
    (descriptor.platform === null ||
      descriptor.platform === undefined ||
      (descriptor.platform.os === "linux" && descriptor.platform.architecture === "amd64"))
  );
}

function list(run, kind, filter) {
  const args =
    kind === "container"
      ? [kind, "ls", "--all", "--no-trunc", "--quiet"]
      : kind === "network"
        ? [kind, "ls", "--no-trunc", "--quiet"]
        : [kind, "ls", "--quiet"];
  const output = checked(run, [...args, "--filter", filter], "隔离资源列表");
  return output ? output.split(/\r?\n/u) : [];
}

/** @param {DockerRun} run 已核验本机端口。 @param {{containerId?: string, networkId?: string, toolId?: string}} [expected] 已登记资源。 */
function requireResources(run, expected, volumeExpected = Boolean(expected)) {
  if (expected?.toolId !== undefined) {
    requireMatch(
      isId(expected.containerId) &&
        isId(expected.toolId) &&
        expected.containerId !== expected.toolId,
      "可信采集双容器身份不一致",
    );
    requireMatch(
      isDeepStrictEqual(
        list(run, "container", projectLabel).sort(compareCodeUnits),
        [expected.containerId, expected.toolId].sort(compareCodeUnits),
      ) &&
        isDeepStrictEqual(list(run, "container", "name=" + target.container), [
          expected.containerId,
        ]) &&
        isDeepStrictEqual(list(run, "container", "name=" + nativeToolName), [expected.toolId]),
      "可信采集双容器资源名册不一致，禁止接管",
    );
  }
  for (const { kind, name, id } of [
    { kind: "container", name: target.container, id: expected?.containerId },
    { kind: "network", name: target.network, id: expected?.networkId },
    { kind: "volume", name: target.volume, id: volumeExpected ? target.volume : undefined },
  ]) {
    if (kind === "container" && expected?.toolId !== undefined) continue;
    const ids = id === undefined ? [] : [id];
    requireMatch(
      isDeepStrictEqual(list(run, kind, projectLabel), ids) &&
        isDeepStrictEqual(list(run, kind, "name=" + name), ids),
      "可信采集隔离资源身份或数量不一致，禁止接管",
    );
  }
}

function requireArchitecture(run) {
  const platform = checked(run, ["info", "--format", "{{.OSType}}/{{.Architecture}}"], "引擎平台");
  requireMatch(
    ["linux/amd64", "linux/x86_64"].includes(platform),
    "可信采集仅允许 Linux AMD64 引擎",
  );
}

/** @param {string} left 左侧标识。 @param {string} right 右侧标识。 */
function compareCodeUnits(left, right) {
  return left < right ? -1 : left > right ? 1 : 0;
}

function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(
      Object.keys(value)
        .sort((left, right) => (left < right ? -1 : left > right ? 1 : 0))
        .map((key) => [key, canonical(value[key])]),
    );
  }
  return value;
}

function report(status, evidence) {
  return Object.freeze({
    version: 1,
    status,
    ...evidence,
    imageManifestDigest: manifestDigest,
    databaseAccessed: false,
    databaseWritten: false,
    resourcesCreated: false,
    resourcesRemoved: false,
    databaseAdmissionPassed: false,
    planAdmitted: false,
    databaseWriteAdmitted: false,
    productionAdmitted: false,
  });
}

/** 新建前只读检查；不拉取镜像、不创建或接管资源。 */
export function preflightGatewayTrustDbHost(run) {
  requireArchitecture(run);
  requireResources(run);
  const image = readImage(run);
  requireResources(run);
  requireMatch(isDeepStrictEqual(readImage(run), image), "可信采集镜像身份在宿主核验期间变化");
  return report("GATEWAY_TRUST_HOST_PREFLIGHT_PASS", {
    ...image,
    resourcesAbsent: true,
    preparedHostVerified: false,
  });
}

function safeNetworkOptions(options) {
  if (emptyMap(options)) return true;
  if (!options || typeof options !== "object" || Array.isArray(options)) return false;
  return Object.entries(options).every(([key, value]) => {
    if (key === "com.docker.network.bridge.host_binding_ipv4")
      return ["127.0.0.1", "0.0.0.0"].includes(value);
    if (key === "com.docker.network.driver.mtu")
      return (
        typeof value === "string" &&
        /^\d{1,5}$/u.test(value) &&
        (value === "0" || (Number(value) >= 576 && Number(value) <= 65535))
      );
    return false;
  });
}

// 一次性创建标签只由本进程产生，不能凭名称或操作者提供的 JSON 接管资源。
const creationLabel = "com.adui-studio.gateway-trust.creation";
const reservedNetworkFormat =
  networkFormat.slice(0, -1) + ',"creation":{{json (index .Labels "' + creationLabel + '")}}}';
const reservedVolumeFormat =
  volumeFormat.slice(0, -1) + ',"creation":{{json (index .Labels "' + creationLabel + '")}}}';

/** @typedef {(args: string[], showOutput: boolean, timeout: number) => {status: number | null, stdout: string, error?: unknown}} DockerRun 已核验本机 Docker 运行端口。 */
/** @typedef {{networkId: string, volumeCreatedAt: string, imageId: string, creationId: string, fingerprint: string}} Reservation 同进程实际创建记录，不是授权凭据。 */
/** @type {WeakMap<Readonly<Reservation>, DockerRun>} 创建记录与原本机运行端口绑定。 */
const reservations = new WeakMap();

/** @param {DockerRun} run 已核验本机端口。 @param {Pick<Reservation, "networkId" | "imageId" | "creationId"> & {volumeCreatedAt?: string}} record 本次实际创建身份。 @param {boolean} volumeExpected 是否已创建固定卷。 @param {string} [containerId] 本次已创建的停止态容器。 @param {string} [toolId] 仅独立双容器登记路径传入。 */
function reserveSnapshot(run, record, volumeExpected, containerId, toolId) {
  requireArchitecture(run);
  requireResources(run, { networkId: record.networkId, containerId, toolId }, volumeExpected);
  const filter = "label=" + creationLabel + "=" + record.creationId;
  const containerIds = containerId === undefined ? [] : [containerId];
  requireMatch(
    isDeepStrictEqual(
      list(run, "container", filter).sort(compareCodeUnits),
      (toolId === undefined ? containerIds : [...containerIds, toolId]).sort(compareCodeUnits),
    ) &&
      isDeepStrictEqual(list(run, "network", filter), [record.networkId]) &&
      isDeepStrictEqual(list(run, "volume", filter), volumeExpected ? [target.volume] : []) &&
      isDeepStrictEqual(list(run, "container", "volume=" + target.volume), containerIds),
    "可信采集本次创建标签或独占资源不一致",
  );
  const image = readImage(run);
  requireMatch(image.imageId === record.imageId, "可信采集准备期间镜像身份漂移");
  const network = inspect(run, "network", record.networkId, reservedNetworkFormat, "本次创建网络");
  requireMatch(
    network?.id === record.networkId &&
      network.name === target.network &&
      network.project === target.project &&
      network.creation === record.creationId &&
      network.driver === "bridge" &&
      network.scope === "local" &&
      network.internal === true &&
      network.ipv4 === true &&
      network.ipv6 === false &&
      network.ingress === false &&
      network.attachable === false &&
      (emptyMap(network.members) ||
        (containerId !== undefined &&
          isDeepStrictEqual(Object.keys(network.members ?? {}), [containerId]) &&
          network.members[containerId]?.Name === target.container)) &&
      safeNetworkOptions(network.options),
    "可信采集新建网络身份或隔离属性不一致",
  );
  let volume = null;
  if (volumeExpected) {
    volume = inspect(run, "volume", target.volume, reservedVolumeFormat, "本次创建卷");
    requireMatch(
      volume?.name === target.volume &&
        volume.project === target.project &&
        volume.creation === record.creationId &&
        volume.driver === "local" &&
        volume.scope === "local" &&
        emptyMap(volume.options) &&
        typeof volume.mountpoint === "string" &&
        volume.mountpoint.startsWith("/") &&
        typeof volume.createdAt === "string" &&
        Number.isFinite(Date.parse(volume.createdAt)) &&
        (record.volumeCreatedAt === undefined || volume.createdAt === record.volumeCreatedAt),
      "可信采集新建卷身份或属性不一致",
    );
  }
  return { image, network, volume };
}

function reservationFingerprint(snapshot) {
  return createHash("sha256")
    .update(JSON.stringify(canonical(snapshot)))
    .digest("hex");
}

/**
 * 未来独立授权准备器的内部创建步骤：仅创建固定 internal 网络及本地空卷。
 * 不创建或启动容器、不连接数据库、不拉取镜像；失败保留现场，不重试或自动删除。
 * @param {DockerRun} run 已核验本机 Docker 运行端口。
 * @returns {Readonly<Reservation>} 仅在当前进程和同一端口有效的内部创建记录。
 */
export function reserveGatewayTrustDbResources(run) {
  let stage = "新建前核验";
  try {
    const preflight = preflightGatewayTrustDbHost(run);
    const creationId = randomBytes(16).toString("hex");
    const label = creationLabel + "=" + creationId;
    for (const kind of ["container", "network", "volume"]) {
      requireMatch(list(run, kind, "label=" + label).length === 0, "可信采集本次标签已存在");
    }
    requireResources(run);
    stage = "固定网络创建";
    const networkId = checked(
      run,
      [
        "network",
        "create",
        "--driver",
        "bridge",
        "--internal",
        "--ipv4=true",
        "--ipv6=false",
        "--label",
        projectLabel.slice(6),
        "--label",
        label,
        target.network,
      ],
      stage,
    );
    requireMatch(isId(networkId), "可信采集创建网络 ID 无效");
    const partial = { networkId, imageId: preflight.imageId, creationId };
    stage = "网络归属及隔离核验";
    const networkOnly = reserveSnapshot(run, partial, false);
    requireMatch(
      isDeepStrictEqual(reserveSnapshot(run, partial, false), networkOnly),
      "可信采集创建网络证据漂移",
    );
    stage = "固定卷创建";
    requireMatch(
      checked(
        run,
        [
          "volume",
          "create",
          "--driver",
          "local",
          "--label",
          projectLabel.slice(6),
          "--label",
          label,
          "--name",
          target.volume,
        ],
        stage,
      ) === target.volume,
      "可信采集创建卷名称无效",
    );
    stage = "新建资源双次核验";
    const complete = reserveSnapshot(run, partial, true);
    requireMatch(
      isDeepStrictEqual(complete.network, networkOnly.network) &&
        isDeepStrictEqual(complete.image, networkOnly.image) &&
        isDeepStrictEqual(reserveSnapshot(run, partial, true), complete),
      "可信采集创建资源证据漂移",
    );
    const record = Object.freeze({
      ...partial,
      volumeCreatedAt: complete.volume.createdAt,
      fingerprint: reservationFingerprint(complete),
    });
    reservations.set(record, run);
    return record;
  } catch {
    // 创建返回不确定时不可根据名称清理，保留实际现场供另行核验。
    throw new GatewayTrustHostError("可信采集资源准备失败：" + stage + "；禁止重试或自动删除");
  }
}

/** 在未来容器创建前复核同进程的实际创建记录，不接受复制、序列化或更换运行端口。 */
export function verifyGatewayTrustDbReservation(run, record) {
  requireMatch(record && reservations.get(record) === run, "可信采集缺少本次资源创建记录");
  const before = reserveSnapshot(run, record, true);
  requireMatch(
    reservationFingerprint(before) === record.fingerprint &&
      isDeepStrictEqual(reserveSnapshot(run, record, true), before),
    "可信采集创建记录或隔离资源已漂移",
  );
}

// 停止态额外审核实际命令、非持久凭据挂载、数据卷禁止复制及启动隔离属性。
const stoppedContainerFormat =
  containerFormat.slice(0, -1) +
  [
    ',"creation":{{json (index .Config.Labels "' + creationLabel + '")}},',
    '"entrypoint":{{json .Config.Entrypoint}},"command":{{json .Config.Cmd}},',
    '"user":{{json .Config.User}},"openStdin":{{json .Config.OpenStdin}},"tty":{{json .Config.Tty}},',
    '"startedAt":{{json .State.StartedAt}},"dead":{{json .State.Dead}},"restartCount":{{json .RestartCount}},',
    '"restartPolicy":{{json .HostConfig.RestartPolicy}},"securityOptions":{{json .HostConfig.SecurityOpt}},',
    '"logConfig":{{json .HostConfig.LogConfig}},"tmpfs":{{json .HostConfig.Tmpfs}},',
    '"mountConfigs":{{json .HostConfig.Mounts}},"binds":{{json .HostConfig.Binds}},',
    '"deviceRequests":{{json .HostConfig.DeviceRequests}}}',
  ].join("");

/** @typedef {Reservation & {containerId: string, stoppedFingerprint: string}} StoppedRecord 停止态一次性创建证据。 */
/** @type {WeakMap<Readonly<StoppedRecord>, DockerRun>} 停止态记录只绑定创建端口。 */
const stoppedRecords = new WeakMap();

/** @type {WeakMap<object, string>} 仅本模块签发的真实创建失败分类，不信任外部异常文本。 */
const stoppedCreationFailures = new WeakMap();

/** @param {unknown} error 原始失败对象。 */
export function classifyGatewayTrustStoppedCreationFailure(error) {
  return error !== null && typeof error === "object"
    ? stoppedCreationFailures.get(error)
    : undefined;
}

/** @param {DockerRun} run 同一运行端口。 @param {Pick<Reservation, "networkId" | "imageId" | "creationId"> & {volumeCreatedAt?: string, containerId: string}} record 只读快照比较身份。 @param {"created" | "running" | "exited"} state 预期容器状态，退出态仅供独立只读诊断。 @param {string} [toolId] 仅独立双容器核验使用，工具必须另行证明仍为停止态。 */
function registeredSnapshot(run, record, state = "created", toolId) {
  const running = state === "running";
  const exited = state === "exited";
  const resources = reserveSnapshot(run, record, true, record.containerId, toolId);
  const container = inspect(
    run,
    "container",
    record.containerId,
    stoppedContainerFormat,
    running ? "本次运行态容器" : exited ? "本次退出态容器" : "本次停止态容器",
  );
  const secretDirectory = gatewayTrustBootstrap.secretDirectory;
  requireMatch(
    container?.id === record.containerId &&
      container.name === "/" + target.container &&
      matchesContainerImage(container, resources.image) &&
      container.project === target.project &&
      container.service === "postgres" &&
      container.creation === record.creationId &&
      container.paused === false &&
      container.restarting === false &&
      container.dead === false &&
      container.restartCount === 0 &&
      (running || exited
        ? container.status === state &&
          container.running === running &&
          typeof container.startedAt === "string" &&
          Number.isFinite(Date.parse(container.startedAt)) &&
          Date.parse(container.startedAt) > Date.parse("0001-01-01T00:00:00Z")
        : container.status === "created" &&
          container.running === false &&
          container.startedAt === "0001-01-01T00:00:00Z"),
    running || exited
      ? "可信采集容器运行身份或状态不一致"
      : "可信采集容器不是本次新建且从未启动的停止态",
  );
  requireMatch(
    isDeepStrictEqual(container.entrypoint, [gatewayTrustBootstrap.entrypoint]) &&
      isDeepStrictEqual(container.command, [...gatewayTrustBootstrapCommand]) &&
      container.user === "0:0" &&
      container.openStdin === true &&
      container.tty === false &&
      isDeepStrictEqual(container.restartPolicy, { Name: "no", MaximumRetryCount: 0 }) &&
      isDeepStrictEqual(container.securityOptions, ["no-new-privileges=true"]) &&
      container.logConfig?.Type === "none" &&
      emptyMap(container.logConfig.Config),
    "可信采集固定引导命令或启动策略不一致",
  );
  requireMatch(
    [target.network, record.networkId].includes(container.networkMode) &&
      (!exited || emptyMap(resources.network.members)) &&
      (running
        ? isDeepStrictEqual(Object.keys(resources.network.members ?? {}), [record.containerId]) &&
          resources.network.members[record.containerId]?.Name === target.container &&
          isDeepStrictEqual(Object.keys(container.networks ?? {}), [target.network]) &&
          container.networks[target.network]?.NetworkID === record.networkId
        : emptyMap(container.networks) ||
          (isDeepStrictEqual(Object.keys(container.networks ?? {}), [target.network]) &&
            ["", record.networkId].includes(container.networks[target.network]?.NetworkID))) &&
      emptyMap(container.bindings) &&
      noPublishedPorts(container.ports) &&
      container.publishAll === false &&
      container.privileged === false &&
      container.pidMode === "" &&
      ["", "private"].includes(container.ipcMode) &&
      emptyArray(container.capAdd) &&
      emptyArray(container.devices) &&
      emptyArray(container.deviceRequests) &&
      emptyArray(container.binds),
    running ? "可信采集运行态容器网络或权限隔离不一致" : "可信采集停止态容器网络或权限隔离不一致",
  );
  const mounts = Array.isArray(container.mounts) ? container.mounts : [];
  const volumes = mounts.filter((item) => item?.Type === "volume");
  const memory = mounts.filter((item) => item?.Type === "tmpfs");
  const mount = volumes[0];
  const configs = Array.isArray(container.mountConfigs) ? container.mountConfigs : [];
  const config = configs[0];
  requireMatch(
    volumes.length === 1 &&
      memory.length <= 1 &&
      mounts.length === volumes.length + memory.length &&
      mount.Name === target.volume &&
      mount.Destination === target.dataTarget &&
      mount.Driver === "local" &&
      mount.RW === true &&
      mount.Source === resources.volume?.mountpoint &&
      memory.every(
        (item) => item.Destination === secretDirectory && item.RW === true && !item.Source,
      ) &&
      isDeepStrictEqual(container.tmpfs, {
        [secretDirectory]: gatewayTrustBootstrap.tmpfsOptions,
      }) &&
      configs.length === 1 &&
      config?.Type === "volume" &&
      config.Source === target.volume &&
      config.Target === target.dataTarget &&
      config.ReadOnly !== true &&
      config.VolumeOptions?.NoCopy === true,
    running
      ? "可信采集运行态数据卷或非持久凭据挂载不一致"
      : "可信采集停止态数据卷或非持久凭据挂载不一致",
  );
  return { ...resources, container };
}

/**
 * 消费当前进程实际创建的网络及卷记录，只创建固定停止态容器。
 * 不启动容器、不读口令、不执行数据库操作；任何结果未知时保留现场且禁止重试。
 * @param {DockerRun} run 同一本机 Docker 运行端口。
 * @param {Readonly<Reservation>} record 当前进程登记的资源。
 * @returns {Readonly<StoppedRecord>} 本次实际创建的停止态记录。
 */
export function createStoppedGatewayTrustDbContainer(run, record) {
  requireMatch(record && reservations.get(record) === run, "可信采集缺少本次资源创建记录");
  let stage = "创建前资源复核";
  try {
    verifyGatewayTrustDbReservation(run, record);
    const before = reserveSnapshot(run, record, true);
    requireMatch(reservationFingerprint(before) === record.fingerprint, "可信采集创建前资源已漂移");
    stage = "固定停止态容器创建";
    const containerId = checked(run, buildGatewayTrustContainerArgs(record), stage);
    requireMatch(isId(containerId), "可信采集容器创建 ID 无效");
    stage = "停止态容器双次核验";
    const partial = { ...record, containerId };
    const after = registeredSnapshot(run, partial);
    const networkWithoutMembers = (network) =>
      Object.fromEntries(Object.entries(network).filter(([key]) => key !== "members"));
    requireMatch(
      isDeepStrictEqual(before.image, after.image) &&
        isDeepStrictEqual(before.volume, after.volume) &&
        isDeepStrictEqual(
          networkWithoutMembers(before.network),
          networkWithoutMembers(after.network),
        ) &&
        isDeepStrictEqual(registeredSnapshot(run, partial), after),
      "可信采集容器创建证据漂移",
    );
    const stopped = Object.freeze({
      ...partial,
      stoppedFingerprint: reservationFingerprint(after),
    });
    stoppedRecords.set(stopped, run);
    return stopped;
  } catch {
    const failure = new GatewayTrustHostError(
      "可信采集停止态容器准备失败：" + stage + "；禁止重试或自动删除",
    );
    const category =
      stage === "创建前资源复核"
        ? "CREATE_PRECHECK"
        : stage === "固定停止态容器创建"
          ? "CREATE_COMMAND"
          : "CREATE_POSTCHECK";
    stoppedCreationFailures.set(failure, category);
    throw failure;
  } finally {
    // 即使创建结果未知或后置检查失败，也不可再次消费原记录。
    reservations.delete(record);
  }
}

/** 后续固定启动装配前只读复核实际停止态，不接受复制记录或更换端口。
 * @param {DockerRun} run 同一本机运行端口。 @param {Readonly<StoppedRecord>} record 本次停止态创建记录。 */
export function verifyStoppedGatewayTrustDbContainer(run, record) {
  requireMatch(record && stoppedRecords.get(record) === run, "可信采集缺少本次停止态容器记录");
  requireStoppedSnapshot(run, record);
}

/** @param {DockerRun} run 同一运行端口。 @param {Readonly<StoppedRecord>} record 原停止态创建记录。 @param {string} [toolId] 仅独立双容器登记路径的工具身份。 */
function requireStoppedSnapshot(run, record, toolId) {
  const before = registeredSnapshot(run, record, "created", toolId);
  requireMatch(
    reservationFingerprint(before) === record.stoppedFingerprint &&
      isDeepStrictEqual(registeredSnapshot(run, record, "created", toolId), before),
    "可信采集停止态容器证据已漂移",
  );
  return before;
}

/** @typedef {Parameters<typeof buildGatewayTrustNativeToolStoppedArgs>[0]} NativeImageProof 同模块原始构建元数据审核记录。 */
/** @typedef {{databaseId: string, imageId: string, creationId: string, createArgs: readonly string[], startupAdmitted: false}} DualStoppedPlan 未获授权的内部停止态创建候选。 */
/** @typedef {{run: DockerRun, database: Readonly<StoppedRecord>, image: NativeImageProof}} DualStoppedContext 原端口及独立证据引用。 */
/** @typedef {{status: string, databaseId: string, toolId: string, imageId: string, hostFingerprint: string, stoppedHostSnapshotMatched: true, toolCreationVerified: boolean, startupAdmitted: false}} DualStoppedRecord 有限停止态宿主登记。 */
/** @type {WeakMap<Readonly<DualStoppedPlan>, DualStoppedContext>} 一次性候选登记，不构成创建授权。 */
const dualStoppedPlans = new WeakMap();
/** @type {WeakMap<Readonly<DualStoppedRecord>, DualStoppedContext>} 只读登记与原端口及证据绑定。 */
const dualStoppedRecords = new WeakMap();

/** @typedef {ReturnType<typeof createGatewayTrustDualOperationApproval>} DualOperationApproval 本次有限操作审批。 */
/** @type {WeakMap<Readonly<StoppedRecord>, {approval: DualOperationApproval, runner: Runner}>} 私有审批仅绑定真实新建的原数据库登记。 */
const dualOperationApprovals = new WeakMap();

/** @param {DualStoppedContext} context 原双容器上下文。 @param {string} message 固定拒绝诊断。 @param {Runner} [runner] 原附着端口。 */
function getDualOperationApproval(context, message, runner) {
  const entry = dualOperationApprovals.get(context.database);
  if (
    !entry ||
    entry.runner.run !== context.run ||
    (runner !== undefined && entry.runner !== runner)
  ) {
    entry?.approval.close();
    throw new GatewayTrustHostError(message);
  }
  return entry.approval;
}

/** @param {Pick<DualStoppedContext, "run" | "image">} context 原端口与同模块镜像证据。 */
function verifyNativeImageOnHost(context) {
  const raw = checked(
    context.run,
    ["image", "inspect", "--format", "{{json .}}", context.image.imageId],
    "固定本机工具镜像",
  );
  verifyGatewayTrustNativeToolLocalImage(context.image, Buffer.from(raw, "utf8"));
}

/** @param {DualStoppedContext} context 原同进程上下文。 */
function requireDualPlanSnapshot(context) {
  verifyNativeImageOnHost(context);
  requireStoppedSnapshot(context.run, context.database);
  requireMatch(
    list(context.run, "container", "name=" + nativeToolName).length === 0,
    "可信采集已有同名工具容器，禁止接管",
  );
  verifyNativeImageOnHost(context);
}

/**
 * 消费原单库停止态记录，生成只读双容器创建候选。本函数不创建或启动工具。
 * @param {DockerRun} run 同一本机端口。
 * @param {Readonly<StoppedRecord>} database 本进程实际登记的数据库停止态记录。
 * @param {NativeImageProof} image 同模块原始构建元数据审核记录。
 * @returns {Readonly<DualStoppedPlan>} 内部一次性候选，不能作为实际操作授权。
 */
export function prepareGatewayTrustDbDualStoppedPlan(run, database, image) {
  requireMatch(database && stoppedRecords.get(database) === run, "可信采集缺少本次停止态容器记录");
  // 即使准备失败也废止单库入口，不能在双容器流程中回退旧启动门禁。
  stoppedRecords.delete(database);
  try {
    const createArgs = buildGatewayTrustNativeToolStoppedArgs(
      image,
      database.containerId,
      database.creationId,
    );
    const context = { run, database, image };
    requireDualPlanSnapshot(context);
    /** @type {Readonly<DualStoppedPlan>} 固定创建候选。 */
    const plan = Object.freeze({
      databaseId: database.containerId,
      imageId: image.imageId,
      creationId: database.creationId,
      createArgs,
      startupAdmitted: false,
    });
    dualStoppedPlans.set(plan, context);
    return plan;
  } catch {
    throw new GatewayTrustHostError(
      "可信采集双容器候选准备失败；未创建或启动工具，禁止回退旧启动记录",
    );
  }
}

/** @param {DockerRun} run 同一本机端口。 @param {Readonly<DualStoppedPlan>} plan 原候选对象。 */
export function verifyGatewayTrustDbDualStoppedPlan(run, plan) {
  const context = dualStoppedPlans.get(plan);
  requireMatch(context && context.run === run, "可信采集缺少本次双容器候选记录");
  // 复验期间暂停登记，防止宿主端口重入消费或复验同一对象。
  dualStoppedPlans.delete(plan);
  try {
    requireDualPlanSnapshot(context);
  } catch {
    throw new GatewayTrustHostError("可信采集双容器创建候选证据已漂移");
  }
  dualStoppedPlans.set(plan, context);
}

/**
 * 仅消费私有原数据库登记绑定的本次有限工具创建审批。
 * 不接受外部确认值或可注入审批器；缺失、错代次或已消费均拒绝。
 * @param {DualStoppedContext} context 原双容器上下文。
 */
function requireDualCreationApproval(context) {
  getDualOperationApproval(
    context,
    "可信采集原生工具镜像风险与操作授权尚未获批准；未创建或启动容器",
  ).consumeToolCreation(context.run, context.image, context.database);
}

/**
 * 同进程一次性固定停止态创建编排；没有私有本次审批时拒绝实际创建。
 * 不接受任意命令、容器标识或调用方审批器；只有独立批准后才可能进入固定创建步骤。
 * @param {DockerRun} run 同一本机端口。
 * @param {Readonly<DualStoppedPlan>} plan 原候选对象。
 * @returns {Readonly<DualStoppedRecord>} 未来获批准且完整后置核验后的停止态记录。
 */
export function requestGatewayTrustDbDualStoppedCreation(run, plan) {
  const context = dualStoppedPlans.get(plan);
  requireMatch(context && context.run === run, "可信采集缺少本次双容器候选记录");
  dualStoppedPlans.delete(plan);
  return executeGatewayTrustNativeStoppedCreation({
    databaseId: context.database.containerId,
    verifyBefore: () => {
      requireDualPlanSnapshot(context);
      requireMatch(
        isDeepStrictEqual(
          buildGatewayTrustNativeToolStoppedArgs(
            context.image,
            context.database.containerId,
            context.database.creationId,
          ),
          plan.createArgs,
        ),
        "可信采集固定工具创建参数已漂移",
      );
    },
    assertApproved: () => requireDualCreationApproval(context),
    createStopped: () => checked(run, [...plan.createArgs], "固定原生工具停止态创建"),
    verifyCreated: (toolId) => {
      const record = captureDualStoppedRecord(context, toolId, true);
      getDualOperationApproval(context, "可信采集工具创建审批登记缺失").bindStopped(record);
      return record;
    },
  });
}

/**
 * 仅撤销本进程未消费的候选登记，不调用 Docker，不代表资源已回收。
 * @param {DockerRun} run 同一本机端口。
 * @param {Readonly<DualStoppedPlan>} plan 原候选对象。
 */
export function discardGatewayTrustDbDualStoppedPlan(run, plan) {
  const context = dualStoppedPlans.get(plan);
  requireMatch(context && context.run === run, "可信采集缺少本次双容器候选记录");
  dualStoppedPlans.delete(plan);
}

/** @param {DualStoppedContext} context 原上下文。 @param {string} toolId 完整候选工具容器 ID。 */
function dualStoppedSnapshot(context, toolId) {
  return dualHostSnapshot(context, toolId, false);
}

/** @param {DualStoppedContext} context 原上下文。 @param {string} toolId 完整工具标识。 @param {boolean} databaseRunning 数据库是否已完成引导交接。 @param {"created" | "running" | "exited"} [toolPhase] 固定工具预期状态。 */
function dualHostSnapshot(context, toolId, databaseRunning, toolPhase = "created") {
  requireMatch(
    databaseRunning || toolPhase === "created",
    "可信采集数据库未交接时工具必须从未启动",
  );
  const { run, database, image } = context;
  verifyNativeImageOnHost(context);
  const db = databaseRunning
    ? registeredSnapshot(run, database, "running", toolId)
    : requireStoppedSnapshot(run, database, toolId);
  const roster = {
    projectContainerIds: list(run, "container", projectLabel).sort(compareCodeUnits),
    creationContainerIds: list(
      run,
      "container",
      "label=" + creationLabel + "=" + database.creationId,
    ).sort(compareCodeUnits),
    databaseNameIds: list(run, "container", "name=" + target.container),
    toolNameIds: list(run, "container", "name=" + nativeToolName),
    networkMemberIds: Object.keys(db.network.members ?? {}),
    volumeReferenceIds: list(run, "container", "volume=" + target.volume),
  };
  const raw = checked(
    run,
    ["container", "inspect", "--format", "{{json .}}", toolId],
    "本次固定工具容器",
  );
  const proof = reviewGatewayTrustNativeToolSnapshot(
    image,
    { databaseId: database.containerId, toolId, creationId: database.creationId },
    roster,
    Buffer.from(raw, "utf8"),
    toolPhase,
  );
  verifyNativeImageOnHost(context);
  return { db, roster, tool: JSON.parse(raw), proof };
}

/**
 * 未来经独立授权创建器返回工具 ID 后，只读登记两角色快照；不认证工具创建来源。
 * @param {DockerRun} run 同一本机端口。
 * @param {Readonly<DualStoppedPlan>} plan 原进程一次性创建候选。
 * @param {string} toolId 未来创建器返回的完整工具 ID，不是授权凭据。
 * @returns {Readonly<DualStoppedRecord>} 仅停止态匹配证据。
 */
export function registerGatewayTrustDbDualStopped(run, plan, toolId) {
  const context = dualStoppedPlans.get(plan);
  requireMatch(context && context.run === run, "可信采集缺少本次双容器候选记录");
  dualStoppedPlans.delete(plan);
  try {
    return captureDualStoppedRecord(context, toolId, false);
  } catch {
    throw new GatewayTrustHostError(
      "可信采集双容器停止态登记失败；未执行启动或删除，禁止重试或接管",
    );
  }
}

/**
 * 仅内部生成同次停止态记录，外部传入标识的只读登记不证明创建来源。
 * @param {DualStoppedContext} context 已消费候选的原上下文。
 * @param {string} toolId 完整工具标识。
 * @param {boolean} toolCreationVerified 是否由本次固定创建命令返回且经后置审核。
 * @returns {Readonly<DualStoppedRecord>} 有限停止态宿主记录。
 */
function captureDualStoppedRecord(context, toolId, toolCreationVerified) {
  requireMatch(isId(toolId) && toolId !== context.database.containerId, "可信采集工具容器 ID 无效");
  const before = dualStoppedSnapshot(context, toolId);
  requireMatch(
    isDeepStrictEqual(dualStoppedSnapshot(context, toolId), before),
    "可信采集双容器停止态证据漂移",
  );
  /** @type {Readonly<DualStoppedRecord>} 有限宿主登记。 */
  const record = Object.freeze({
    ...before.proof,
    status: toolCreationVerified
      ? "GATEWAY_TRUST_DUAL_STOPPED_CREATION_VERIFIED"
      : "GATEWAY_TRUST_DUAL_STOPPED_SNAPSHOT_MATCHED",
    databaseId: context.database.containerId,
    toolId,
    imageId: context.image.imageId,
    hostFingerprint: reservationFingerprint(before),
    stoppedHostSnapshotMatched: true,
    toolCreationVerified,
    runtimeIsolationVerified: false,
    databaseAccessed: false,
    databaseWritten: false,
    startupAdmitted: false,
  });
  dualStoppedRecords.set(record, context);
  return record;
}

/** @param {DockerRun} run 同一本机端口。 @param {Readonly<DualStoppedRecord>} record 原双容器登记对象。 */
export function verifyGatewayTrustDbDualStopped(run, record) {
  const context = dualStoppedRecords.get(record);
  requireMatch(context && context.run === run, "可信采集缺少本次双容器停止态记录");
  // 复验期间记录不可使用；只有两次快照均通过才恢复原登记。
  dualStoppedRecords.delete(record);
  try {
    const before = dualStoppedSnapshot(context, record.toolId);
    requireMatch(
      reservationFingerprint(before) === record.hostFingerprint &&
        isDeepStrictEqual(dualStoppedSnapshot(context, record.toolId), before),
      "可信采集双容器停止态证据漂移",
    );
  } catch {
    throw new GatewayTrustHostError("可信采集双容器停止态记录已失效；禁止启动或自动删除");
  }
  dualStoppedRecords.set(record, context);
  return record;
}

/**
 * 仅撤销本进程停止态记录，不启动、停止或删除任何宿主资源。
 * @param {DockerRun} run 同一本机端口。
 * @param {Readonly<DualStoppedRecord>} record 原停止态记录。
 */
export function discardGatewayTrustDbDualStopped(run, record) {
  const context = dualStoppedRecords.get(record);
  requireMatch(context && context.run === run, "可信采集缺少本次双容器停止态记录");
  dualStoppedRecords.delete(record);
}

/** @typedef {ReturnType<typeof import("./docker-opcua-lab.mjs").createLocalDockerRunner>} Runner 同一本机 Docker 端口。 */
/** @typedef {import("./gateway-trust-db-start.mjs").SecretLease} SecretLease 独立凭据租约。 */
/** @typedef {Awaited<ReturnType<typeof startGatewayTrustBootstrap>>} Attachment 本机附着生命周期。 */
/** @typedef {{databaseId: string, toolId: string, imageId: string, runtimeHostFingerprint: string, bootstrapHandoff: true, toolStopped: true, toolStarted: false, toolCreationVerified: true, runtimeIsolationVerified: false, databaseAuthenticated: false, databaseAdmissionPassed: false, databaseWriteAdmitted: false, startupAdmitted: false, productionAdmitted: false, closeLocalAttachment: () => Promise<void>}} DualDatabaseRunningRecord 有限数据库交接记录，工具保持停止态。 */
/** @type {WeakMap<Readonly<DualDatabaseRunningRecord>, {context: DualStoppedContext, runner: Runner, lease: SecretLease, attachment: Attachment, closing: boolean}>} 独立双容器交接登记。 */
const dualDatabaseRunningRecords = new WeakMap();

/** @type {WeakMap<object, Readonly<{stage: string, attachmentReclaimFailed: boolean}>>} 仅本模块签发的数据库引导失败诊断。 */
const dualDatabaseStartupFailures = new WeakMap();

/** @param {unknown} error 原失败对象，不接受外部自报诊断文本。 */
export function classifyGatewayTrustDualDatabaseStartupFailure(error) {
  return error !== null && typeof error === "object"
    ? dualDatabaseStartupFailures.get(error)
    : undefined;
}

/**
 * 仅消费本次真实双停止态登记的专用空库引导审批，不接受调用方覆盖。
 * @param {DualStoppedContext} context 原双容器上下文。
 * @param {Runner} runner 本次原宿主及附着端口。
 * @param {Readonly<DualStoppedRecord>} record 本次真实创建登记。
 */
function requireDualDatabaseStartupApproval(context, runner, record) {
  getDualOperationApproval(
    context,
    "可信采集双容器数据库初始化操作尚未获批准",
    runner,
  ).consumeDatabaseStartup(context.run, context.image, context.database, record);
}

/**
 * 未来只启动本次已验证创建来源的数据库容器，固定探针工具仍处于从未启动的停止态。
 * 使用原引导和凭据租约，不签发工具启动、认证或业务数据库准入。
 * @param {Runner} runner 同一本机端口。
 * @param {Readonly<DualStoppedRecord>} record 本次真实创建来源及停止态核验记录。
 * @param {SecretLease} lease 独立凭据租约，所有权归调用方。
 * @returns {Promise<Readonly<DualDatabaseRunningRecord>>} 有限数据库交接记录。
 */
export async function startGatewayTrustDbDualDatabase(runner, record, lease) {
  const run = runner.run;
  const context = dualStoppedRecords.get(record);
  requireMatch(context && context.run === run, "可信采集缺少本次双容器停止态记录");
  dualStoppedRecords.delete(record);
  let stage = "工具创建来源核验";
  /** @type {Attachment | undefined} 本次数据库附着。 */
  let attachment;
  try {
    requireMatch(
      record.toolCreationVerified === true &&
        record.status === "GATEWAY_TRUST_DUAL_STOPPED_CREATION_VERIFIED",
      "可信采集只读登记不得启动数据库",
    );
    stage = "启动前停止态复核";
    const before = dualStoppedSnapshot(context, record.toolId);
    requireMatch(
      reservationFingerprint(before) === record.hostFingerprint &&
        isDeepStrictEqual(dualStoppedSnapshot(context, record.toolId), before),
      "可信采集双容器停止态证据漂移",
    );
    stage = "镜像风险及数据库初始化操作审批";
    requireDualDatabaseStartupApproval(context, runner, record);
    stage = "固定数据库引导交接";
    attachment = await startGatewayTrustBootstrap(() => {
      requireMatch(
        runner.run === run &&
          isDeepStrictEqual(dualStoppedSnapshot(context, record.toolId), before) &&
          isDeepStrictEqual(dualStoppedSnapshot(context, record.toolId), before),
        "可信采集启动前证据漂移",
      );
      return runner.startPiped([
        "container",
        "start",
        "--attach",
        "--interactive",
        record.databaseId,
      ]);
    }, lease);
    stage = "双容器数据库运行态目录核验";
    const after = dualHostSnapshot(context, record.toolId, true);
    stage = "双容器数据库启动前后过渡比较";
    reviewGatewayTrustDualDatabaseTransition(before, after);
    stage = "双容器数据库运行态再次复核";
    requireMatch(
      isDeepStrictEqual(dualHostSnapshot(context, record.toolId, true), after) &&
        runner.run === run,
      "可信采集双容器数据库交接态漂移",
    );
    stage = "数据库附着及租约复核";
    attachment.assertCurrent();
    lease.assertCurrent();
    stage = "数据库审批交接登记";
    const registration = { context, runner, lease, attachment, closing: false };
    /** @type {Readonly<DualDatabaseRunningRecord>} 本次数据库交接记录。 */
    const running = Object.freeze({
      databaseId: record.databaseId,
      toolId: record.toolId,
      imageId: record.imageId,
      runtimeHostFingerprint: reservationFingerprint(after),
      bootstrapHandoff: true,
      toolStopped: true,
      toolStarted: false,
      toolCreationVerified: true,
      runtimeIsolationVerified: false,
      databaseAuthenticated: false,
      databaseAdmissionPassed: false,
      databaseWriteAdmitted: false,
      startupAdmitted: false,
      productionAdmitted: false,
      closeLocalAttachment() {
        registration.closing = true;
        dualDatabaseRunningRecords.delete(running);
        return registration.attachment.closeLocalAttachment();
      },
    });
    // 在附着仍受本函数失败回收保护时绑定原交接记录。
    getDualOperationApproval(context, "可信采集数据库引导审批登记缺失", runner).bindRunning(
      running,
    );
    dualDatabaseRunningRecords.set(running, registration);
    return running;
  } catch {
    let attachmentReclaimFailed = false;
    if (attachment) {
      try {
        await attachment.closeLocalAttachment();
      } catch {
        attachmentReclaimFailed = true;
      }
    }
    const error = new GatewayTrustHostError(
      attachmentReclaimFailed
        ? "可信采集双容器数据库启动失败且本地附着回收未确认；禁止重试或自动删除"
        : "可信采集双容器数据库启动失败：" +
            stage +
            "；附着及远端状态需独立确认；禁止重试或自动删除",
    );
    dualDatabaseStartupFailures.set(error, Object.freeze({ stage, attachmentReclaimFailed }));
    throw error;
  }
}

/**
 * 只复核原交接记录及当前附着，工具不得启动；任何漂移永久废止登记。
 * @param {Runner} runner 同一本机端口。
 * @param {Readonly<DualDatabaseRunningRecord>} record 本次数据库交接记录。
 */
export function verifyGatewayTrustDbDualDatabaseRunning(runner, record) {
  const registration = dualDatabaseRunningRecords.get(record);
  requireMatch(
    registration && registration.runner === runner && registration.context.run === runner.run,
    "可信采集缺少本次双容器数据库交接记录",
  );
  dualDatabaseRunningRecords.delete(record);
  try {
    registration.attachment.assertCurrent();
    registration.lease.assertCurrent();
    const before = dualHostSnapshot(registration.context, record.toolId, true);
    requireMatch(
      reservationFingerprint(before) === record.runtimeHostFingerprint &&
        isDeepStrictEqual(dualHostSnapshot(registration.context, record.toolId, true), before),
      "可信采集双容器数据库交接证据漂移",
    );
    registration.lease.assertCurrent();
    registration.attachment.assertCurrent();
    requireMatch(
      !registration.closing && registration.context.run === runner.run,
      "可信采集双容器数据库交接记录已关闭",
    );
  } catch {
    throw new GatewayTrustHostError("可信采集双容器数据库交接记录已失效；禁止启动工具或自动删除");
  }
  dualDatabaseRunningRecords.set(record, registration);
  return record;
}

/**
 * 仅消费本次原数据库交接登记绑定的固定工具探针审批。
 * @param {DualStoppedContext} context 原双容器上下文。
 * @param {Runner} runner 本次原宿主及附着端口。
 * @param {Readonly<DualDatabaseRunningRecord>} record 本次原交接记录。
 */
function requireDualNativeProbeApproval(context, runner, record) {
  getDualOperationApproval(
    context,
    "可信采集固定工具启动操作尚未获批准",
    runner,
  ).consumeProbeStartup(context.run, context.image, context.database, record);
}

/** @type {WeakMap<object, Readonly<{stage: string, probeStage: string | undefined, attachmentReclaimFailed: boolean, transitionDiagnostic?: string}>>} 仅本模块签发的工具启动失败诊断。 */
const dualNativeProbeFailures = new WeakMap();

/** @param {unknown} error 原失败对象，不接受外部自报诊断文本。 */
export function classifyGatewayTrustDualNativeProbeFailure(error) {
  return error !== null && typeof error === "object"
    ? dualNativeProbeFailures.get(error)
    : undefined;
}

const dualProbeDatabaseNetworkFormat = [
  '{"Id":{{json .Id}},"StartedAt":{{json .State.StartedAt}},',
  '"Running":{{json .State.Running}},"Status":{{json .State.Status}},',
  '"Hostname":{{json .Config.Hostname}},"Domainname":{{json .Config.Domainname}},',
  '"HostnamePath":{{json .HostnamePath}},"HostsPath":{{json .HostsPath}},',
  '"ResolvConfPath":{{json .ResolvConfPath}}}',
].join("");

/**
 * 仅查询已登记数据库完整 ID 的共享网络派生字段，不读取环境、凭据或文件内容。
 * @param {DockerRun} run 同一固定本机端口。
 * @param {string} databaseId 已登记数据库完整 ID。
 * @param {string} startedAt 已审核数据库启动代次。
 */
function readDualProbeDatabaseNetwork(run, databaseId, startedAt) {
  const network = inspect(
    run,
    "container",
    databaseId,
    dualProbeDatabaseNetworkFormat,
    "固定数据库共享网络来源",
  );
  requireMatch(
    network?.Id === databaseId &&
      network.StartedAt === startedAt &&
      network.Running === true &&
      network.Status === "running" &&
      typeof network.Hostname === "string" &&
      network.Hostname.length > 0 &&
      typeof network.Domainname === "string" &&
      ["HostnamePath", "HostsPath", "ResolvConfPath"].every(
        (field) => typeof network[field] === "string" && network[field].startsWith("/"),
      ),
    "可信采集数据库共享网络来源不一致",
  );
  return network;
}

/**
 * 消费原同进程数据库交接记录，未来仅启动本次固定工具 ID 并等待唯一退出。
 * 不接受命令或审批器；缺少私有审批即拒绝。失败后不恢复旧记录，数据库附着仍归原调用方。
 * @param {Runner} runner 同一本机端口。
 * @param {Readonly<DualDatabaseRunningRecord>} record 原真实创建来源及交接记录。
 */
export async function startGatewayTrustDbDualNativeProbe(runner, record) {
  const registration = dualDatabaseRunningRecords.get(record);
  requireMatch(
    registration && registration.runner === runner && registration.context.run === runner.run,
    "可信采集缺少本次双容器数据库交接记录",
  );
  dualDatabaseRunningRecords.delete(record);
  const { context, lease, attachment } = registration;
  let stage = "工具启动前双容器复验";
  /** @type {{transitionDiagnostic?: string}} 本次失败过渡的固定诊断，不保留原始值或异常文本。 */
  const transitionEvidence = {};
  /** @param {unknown} before 前置快照。 @param {unknown} after 后置快照。 @param {"running" | "exited"} next 固定下一状态。 @param {unknown} network 同代次共享网络来源。 @param {unknown} [oomBefore] 启动前引擎能力。 @param {unknown} [oomAfter] 运行态引擎能力。 */
  function reviewTransition(before, after, next, network, oomBefore, oomAfter) {
    try {
      reviewGatewayTrustNativeProbeTransition(before, after, next, network, oomBefore, oomAfter);
    } catch (error) {
      const diagnostic = classifyGatewayTrustNativeProbeTransitionFailure(error);
      if (diagnostic !== undefined) transitionEvidence.transitionDiagnostic = diagnostic;
      throw error;
    }
  }
  function assertCurrent() {
    requireMatch(
      !registration.closing && registration.runner === runner && context.run === runner.run,
      "可信采集数据库交接登记已失效",
    );
    attachment.assertCurrent();
    lease.assertCurrent();
  }
  try {
    assertCurrent();
    const before = dualHostSnapshot(context, record.toolId, true);
    requireMatch(
      Object.hasOwn(before.tool.HostConfig, "OomKillDisable") &&
        (before.tool.HostConfig.OomKillDisable === false ||
          before.tool.HostConfig.OomKillDisable === null),
      "可信采集工具启动前 OomKillDisable 证据无效",
    );
    requireMatch(
      reservationFingerprint(before) === record.runtimeHostFingerprint &&
        isDeepStrictEqual(dualHostSnapshot(context, record.toolId, true), before),
      "可信采集工具启动前证据漂移",
    );
    stage = "工具镜像风险及启动审批";
    requireDualNativeProbeApproval(context, runner, record);
    stage = "审批后固定启动前复验";
    assertCurrent();
    requireMatch(
      isDeepStrictEqual(dualHostSnapshot(context, record.toolId, true), before) &&
        isDeepStrictEqual(dualHostSnapshot(context, record.toolId, true), before),
      "可信采集工具启动前证据漂移",
    );
    assertCurrent();
    stage = "工具共享网络来源复验";
    const databaseNetwork = readDualProbeDatabaseNetwork(
      context.run,
      record.databaseId,
      before.db.container.startedAt,
    );
    /** @param {DockerRun} run 本次固定本机端口。 */
    function assertNetworkCurrent(run) {
      requireMatch(
        isDeepStrictEqual(
          readDualProbeDatabaseNetwork(run, record.databaseId, before.db.container.startedAt),
          databaseNetwork,
        ),
        "可信采集数据库共享网络来源漂移",
      );
    }
    assertNetworkCurrent(context.run);
    const oomBefore =
      before.tool.HostConfig.OomKillDisable === false
        ? captureGatewayTrustNativeOomCapability(context.run, record.toolId)
        : undefined;
    assertCurrent();
    stage = "固定工具附着及双运行态观察";
    const deadline = performance.now() + 15000;
    /** @type {DualStoppedContext} 只在固定观察期间限制每个宿主查询的剩余预算。 */
    const bounded = {
      ...context,
      run: (args, show, timeout) => {
        const remaining = Math.floor(deadline - performance.now());
        requireMatch(remaining > 0 && context.run === runner.run, "可信采集工具运行态核验预算耗尽");
        return context.run(args, show, Math.min(timeout, remaining));
      },
    };
    /** @type {ReturnType<typeof dualHostSnapshot> | undefined} 本次独立双运行态证据。 */
    let observed;
    /** @type {ReturnType<typeof dualHostSnapshot> | undefined} 本次独立退出态证据。 */
    let exited;
    const proof = await executeGatewayTrustNativeProbe(
      () => {
        assertCurrent();
        return runner.startPiped([
          "container",
          "start",
          "--attach",
          "--interactive",
          record.toolId,
        ]);
      },
      () => {
        stage = "工具双运行态目录核验";
        assertCurrent();
        const current = dualHostSnapshot(bounded, record.toolId, true, "running");
        stage = "工具运行态共享网络来源复验";
        assertNetworkCurrent(bounded.run);
        stage = "工具运行态共享网络过渡比较";
        const oomAfter =
          oomBefore !== undefined && current.tool.HostConfig.OomKillDisable === null
            ? captureGatewayTrustNativeOomCapability(context.run, record.toolId, deadline)
            : undefined;
        reviewTransition(before, current, "running", databaseNetwork, oomBefore, oomAfter);
        stage = "工具运行态再次复核";
        requireMatch(
          isDeepStrictEqual(dualHostSnapshot(bounded, record.toolId, true, "running"), current),
          "可信采集双运行态证据漂移",
        );
        assertNetworkCurrent(bounded.run);
        assertCurrent();
        observed = current;
        stage = "工具完成输入及本地附着退出";
      },
      () => {
        stage = "工具远端退出态目录核验";
        assertCurrent();
        if (!observed) throw new GatewayTrustHostError("可信采集缺少本次双运行态证据");
        const current = dualHostSnapshot(context, record.toolId, true, "exited");
        stage = "工具退出态共享网络来源复验";
        assertNetworkCurrent(context.run);
        stage = "工具退出态共享网络过渡比较";
        reviewTransition(observed, current, "exited", databaseNetwork);
        stage = "工具退出态再次复核";
        requireMatch(
          isDeepStrictEqual(dualHostSnapshot(context, record.toolId, true, "exited"), current),
          "可信采集工具退出态证据漂移",
        );
        assertNetworkCurrent(context.run);
        assertCurrent();
        exited = current;
      },
    );
    stage = "最终工具退出证据";
    if (!observed || !exited) throw new GatewayTrustHostError("可信采集工具退出证据未完成");
    assertCurrent();
    return Object.freeze({
      ...proof,
      databaseId: record.databaseId,
      toolId: record.toolId,
      imageId: record.imageId,
      runtimeHostFingerprint: reservationFingerprint(observed),
      exitHostFingerprint: reservationFingerprint(exited),
      dualRuntimeSnapshotMatched: true,
      toolExited: true,
      databaseAuthenticated: false,
      baselineCatalogVerified: false,
      baselineAclVerified: false,
      planAdmitted: false,
      closeLocalAttachment: () => record.closeLocalAttachment(),
    });
  } catch (cause) {
    const detail = classifyGatewayTrustNativeProbeFailure(cause);
    const error = new GatewayTrustHostError(
      "可信采集固定工具启动失败：" + stage + "；禁止重试或自动删除，远端状态需独立确认",
    );
    dualNativeProbeFailures.set(
      error,
      Object.freeze({
        stage,
        probeStage: detail?.stage,
        attachmentReclaimFailed: detail?.attachmentReclaimFailed === true,
        ...transitionEvidence,
      }),
    );
    throw error;
  }
}

/**
 * 固定双镜像及空资源名册只读预检，不创建记录或签发操作许可。
 * @param {DockerRun} run 原本机 Docker 端口。
 * @param {NativeImageProof} image 同模块原始镜像审核对象。
 */
export function preflightGatewayTrustDbDualHost(run, image) {
  const context = { run, image };
  verifyNativeImageOnHost(context);
  requireMatch(
    list(run, "container", "name=" + nativeToolName).length === 0,
    "可信采集已有同名工具容器，禁止接管",
  );
  preflightGatewayTrustDbHost(run);
  requireMatch(
    list(run, "container", "name=" + nativeToolName).length === 0,
    "可信采集已有同名工具容器，禁止接管",
  );
  verifyNativeImageOnHost(context);
}

/**
 * 原候选入口保持默认拒绝，不接收外部审批器、命令或凭据。
 * @param {Runner} runner 原本机 Docker 端口。
 * @param {NativeImageProof} image 同模块原始镜像审核对象。
 */
export function runGatewayTrustDbDualLab(runner, image) {
  return runGatewayTrustDbDualLabInternal(runner, image);
}

/**
 * 仅内部固定接线允许私有本次审批；本地秘密及远端资源创建前须通过。
 * @param {Runner} runner 原本机 Docker 端口。
 * @param {NativeImageProof} image 同模块原始镜像审核对象。
 * @param {DualOperationApproval} [approval] 仅固定实际入口生成的审批。
 */
async function runGatewayTrustDbDualLabInternal(runner, image, approval) {
  const run = runner.run;
  /** @type {Readonly<StoppedRecord> | undefined} 本次审批绑定的原数据库记录。 */
  let approvedDatabase;
  function currentRun() {
    requireMatch(runner.run === run, "可信采集双容器宿主端口已漂移");
    return run;
  }
  try {
    return await executeGatewayTrustDualLabCandidate(runner, image, {
      preflight: (_runner, proof) => {
        preflightGatewayTrustDbDualHost(currentRun(), proof);
        currentRun();
      },
      assertApproved: () => {
        requireMatch(
          process.platform === "win32",
          "可信采集双容器仅允许 Windows 本机 Docker Desktop",
        );
        if (!approval) {
          throw new GatewayTrustHostError(
            "可信采集原生工具镜像风险与操作授权尚未获批准；未创建或启动容器",
          );
        }
        approval.assertReady();
      },
      createLease: createGatewayTrustSecretLease,
      reserve: () => {
        if (!approval) throw new GatewayTrustHostError("可信采集双容器资源创建审批缺失");
        approval.beginReservation();
        return reserveGatewayTrustDbResources(currentRun());
      },
      createDatabase: (_runner, reserved) => {
        if (!approval) throw new GatewayTrustHostError("可信采集双容器数据库创建审批缺失");
        const database = createStoppedGatewayTrustDbContainer(currentRun(), reserved);
        approval.bindDatabase(database);
        approvedDatabase = database;
        dualOperationApprovals.set(database, { approval, runner });
        return database;
      },
      prepareTool: (_runner, database, proof) =>
        prepareGatewayTrustDbDualStoppedPlan(currentRun(), database, proof),
      discardPlan: (_runner, plan) => discardGatewayTrustDbDualStoppedPlan(run, plan),
      createTool: (_runner, plan) => requestGatewayTrustDbDualStoppedCreation(currentRun(), plan),
      discardStopped: (_runner, stopped) => discardGatewayTrustDbDualStopped(run, stopped),
      startDatabase: (r, stopped, lease) => startGatewayTrustDbDualDatabase(r, stopped, lease),
      classifyDatabaseStartupFailure: classifyGatewayTrustDualDatabaseStartupFailure,
      verifyRunning: verifyGatewayTrustDbDualDatabaseRunning,
      startProbe: startGatewayTrustDbDualNativeProbe,
      classifyNativeProbeFailure: classifyGatewayTrustDualNativeProbeFailure,
    });
  } finally {
    // 只撤销本地审批，不改变原编排的附着、租约或远端现场所有权。
    if (approvedDatabase !== undefined) dualOperationApprovals.delete(approvedDatabase);
    approval?.close();
  }
}

let approvedDualInvocationStarted = false;

/**
 * 固定 Windows 真实入口，无可注入端口、镜像对象或审批器。
 * 三项明确操作确认与原构建报告均来自本次 CLI，不能恢复先前进程的登记。
 */
export async function runGatewayTrustDbDualLabApproved() {
  requireMatch(
    process.argv[1] &&
      resolve(process.argv[1]) === resolve(import.meta.dirname, "gateway-trust-db-dual-run.mjs") &&
      !approvedDualInvocationStarted,
    "可信采集双容器仅允许固定实验入口单次执行",
  );
  const args = process.argv.slice(2);
  assertGatewayTrustDualOperationRequest(args, process.platform);
  approvedDualInvocationStarted = true;
  let stage = "独立原构建报告";
  try {
    const { readOriginalReport, reviewRetainedNativeToolBuildEvidence } =
      await import("./gateway-trust-db-native-receipt.mjs");
    const { readBounded } = await import("./gateway-trust-db-native-build-run.mjs");
    const { createLocalDockerRunner } = await import("./docker-opcua-lab.mjs");
    const { runGatewayTrustNativeToolIdentityExport } =
      await import("./gateway-trust-db-native-export.mjs");
    /** @type {{runner?: Runner}} 仅本次固定本机端口。 */
    const session = {};
    const original = readOriginalReport();
    stage = "原生工具镜像身份与保留回执复验";
    const { image, report } = await runGatewayTrustNativeToolIdentityExport(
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
    if (
      !session.runner ||
      report.status !== "GATEWAY_TRUST_NATIVE_TOOL_IDENTITY_EXPORT_REVIEWED" ||
      report.localImageIdentityBound !== true ||
      report.retainedEvidenceRechecked !== true ||
      report.archiveReclaimed !== true ||
      report.layerDigestsVerified !== false
    ) {
      throw new GatewayTrustHostError("可信采集本次镜像原始证据或回收未确认");
    }
    stage = "已评审镜像范围与三项独立操作确认";
    const approval = createGatewayTrustDualOperationApproval(
      args,
      process.platform,
      session.runner,
      image,
    );
    stage = "双容器固定同进程实验";
    const result = await runGatewayTrustDbDualLabInternal(session.runner, image, approval);
    return Object.freeze({
      ...result,
      status: "GATEWAY_TRUST_DUAL_LAB_PROBE_COMPLETE",
      limitedNonProductionOperationsConfirmed: true,
      nativeImageId: image.imageId,
      nativeManifestDigest: image.manifestDigest,
      nativeConfigDigest: image.configDigest,
      nativeTargetDigest: image.targetDigest,
      buildMetadataDigest: image.buildMetadataDigest,
      buildMetadataBound: true,
      retainedEvidenceRechecked: true,
      localImageIdentityBound: true,
      archiveReclaimed: true,
      layerDigestsVerified: false,
      imageContentVerified: false,
      imageSecurityVerified: false,
      toolImageApproved: false,
      resourcesCreated: true,
      resourcesRemoved: false,
      experimentDatabaseInitialized: true,
      databaseAccessed: true,
      databaseWritten: true,
    });
  } catch (error) {
    if (error instanceof GatewayTrustDualLabError) throw error;
    throw new GatewayTrustHostError(
      "可信采集双容器实验未完成：" + stage + "；内部诊断已脱敏，禁止重试或自动删除",
    );
  }
}

/** @param {unknown} error 只公开本模块及固定编排生成的脱敏错误。 */
export function gatewayTrustDbDualOperationErrorMessage(error) {
  return error instanceof GatewayTrustHostError || error instanceof GatewayTrustDualLabError
    ? error.message
    : "内部诊断已脱敏，禁止重试或自动删除";
}

/** @typedef {StoppedRecord & {runningFingerprint: string, closeLocalAttachment: () => Promise<void>}} RunningRecord 仅交接与宿主证据，不含数据库认证证明。 */
/** @type {WeakMap<Readonly<RunningRecord>, {runner: Runner, lease: SecretLease, attachment: Attachment}>} 运行记录绑定原端口及租约。 */
const runningRecords = new WeakMap();

/**
 * 内部候选装配：同进程停止态记录仅消费一次；交接不代表数据库就绪或准入。
 * 不提供 CLI，不允许任意启动参数；失败仅回收本机附着，禁止停止或删除远端资源。
 * @param {Runner} runner 已核验本机端口。
 * @param {Readonly<StoppedRecord>} record 本次停止态记录。
 * @param {SecretLease} lease 本次独立凭据租约，所有权归调用方。
 * @returns {Promise<Readonly<RunningRecord>>} 已交接且宿主配置复核的内部记录。
 */
export async function startGatewayTrustDbContainer(runner, record, lease) {
  const run = runner.run;
  requireMatch(record && stoppedRecords.get(record) === run, "可信采集缺少本次停止态容器记录");
  stoppedRecords.delete(record);
  /** @type {Attachment | undefined} 本次附着。 */
  let attachment;
  try {
    const before = requireStoppedSnapshot(run, record);
    attachment = await startGatewayTrustBootstrap(() => {
      // 凭据读取可能耗时；实际启动前再次核对原停止态。
      requireStoppedSnapshot(run, record);
      return runner.startPiped([
        "container",
        "start",
        "--attach",
        "--interactive",
        record.containerId,
      ]);
    }, lease);
    const after = registeredSnapshot(run, record, "running");
    const networkWithoutMembers = (network) =>
      Object.fromEntries(Object.entries(network).filter(([key]) => key !== "members"));
    requireMatch(
      isDeepStrictEqual(before.image, after.image) &&
        isDeepStrictEqual(before.volume, after.volume) &&
        before.container.image === after.container.image &&
        isDeepStrictEqual(
          before.container.imageManifestDescriptor,
          after.container.imageManifestDescriptor,
        ) &&
        isDeepStrictEqual(
          networkWithoutMembers(before.network),
          networkWithoutMembers(after.network),
        ) &&
        isDeepStrictEqual(registeredSnapshot(run, record, "running"), after),
      "可信采集启动前后资源证据漂移",
    );
    attachment.assertCurrent();
    lease.assertCurrent();
    const currentAttachment = attachment;
    /** @type {Readonly<RunningRecord>} 本次运行态记录。 */
    const running = Object.freeze({
      ...record,
      runningFingerprint: reservationFingerprint(after),
      closeLocalAttachment() {
        runningRecords.delete(running);
        return currentAttachment.closeLocalAttachment();
      },
    });
    runningRecords.set(running, { runner, lease, attachment: currentAttachment });
    return running;
  } catch {
    if (attachment) {
      try {
        await attachment.closeLocalAttachment();
      } catch {
        throw new GatewayTrustHostError("可信采集启动失败且本地附着回收未确认；禁止重试或自动删除");
      }
    }
    throw new GatewayTrustHostError(
      "可信采集受控启动或运行态核验失败；附着及远端状态需独立确认；禁止重试或自动删除",
    );
  }
}

/**
 * 运行态目录只接受本次实际交接记录；任一漂移永久废止该记录。
 * @param {Runner} runner 同一本机端口。
 * @param {Readonly<RunningRecord>} record 本次运行态记录。
 */
export function verifyRunningGatewayTrustDbContainer(runner, record) {
  const registered = runningRecords.get(record);
  if (!registered || registered.runner !== runner)
    throw new GatewayTrustHostError("可信采集缺少本次运行态容器记录");
  try {
    registered.attachment.assertCurrent();
    registered.lease.assertCurrent();
    const before = registeredSnapshot(runner.run, record, "running");
    requireMatch(
      reservationFingerprint(before) === record.runningFingerprint &&
        isDeepStrictEqual(registeredSnapshot(runner.run, record, "running"), before),
      "可信采集运行态容器证据已漂移",
    );
    registered.lease.assertCurrent();
    registered.attachment.assertCurrent();
    return report("GATEWAY_TRUST_RUNNING_HOST_VERIFIED", {
      ...before.image,
      hostFingerprint: record.runningFingerprint,
      resourcesAbsent: false,
      runningHostVerified: true,
      preparedHostVerified: false,
      bootstrapHandoff: true,
      databaseAuthenticated: false,
      databaseBackendsReclaimed: false,
    });
  } catch {
    runningRecords.delete(record);
    throw new GatewayTrustHostError("可信采集运行态容器或附着证据已失效；禁止重试或自动删除");
  }
}

/** 仅供未来经批准的创建流程内部传递实际资源记录；不是用户输入或授权入口。 */
export function verifyPreparedGatewayTrustDbHost(run, record) {
  requireMatch(
    isId(record?.containerId) &&
      isId(record?.networkId) &&
      typeof record.volumeCreatedAt === "string" &&
      Number.isFinite(Date.parse(record.volumeCreatedAt)) &&
      [configDigest, manifestDigest].includes(record.imageId),
    "可信采集缺少实际创建资源身份",
  );
  const expected = {
    containerId: record.containerId,
    networkId: record.networkId,
    volumeCreatedAt: record.volumeCreatedAt,
    imageId: record.imageId,
  };
  requireArchitecture(run);
  function snapshot() {
    requireResources(run, expected);
    const image = readImage(run);
    const container = inspect(run, "container", expected.containerId, containerFormat, "目标容器");
    const network = inspect(run, "network", expected.networkId, networkFormat, "目标网络");
    const volume = inspect(run, "volume", target.volume, volumeFormat, "目标数据卷");
    requireMatch(
      image.imageId === expected.imageId &&
        container?.id === expected.containerId &&
        container.name === "/" + target.container &&
        matchesContainerImage(container, image) &&
        container.project === target.project &&
        container.service === "postgres" &&
        container.running === true &&
        container.status === "running" &&
        container.paused === false &&
        container.restarting === false,
      "可信采集目标容器身份或状态不一致",
    );
    requireMatch(
      network?.id === expected.networkId &&
        network.name === target.network &&
        network.project === target.project &&
        network.driver === "bridge" &&
        network.scope === "local" &&
        network.internal === true &&
        network.ipv4 === true &&
        network.ipv6 === false &&
        network.ingress === false &&
        network.attachable === false &&
        safeNetworkOptions(network.options) &&
        isDeepStrictEqual(Object.keys(network.members ?? {}), [expected.containerId]) &&
        network.members[expected.containerId]?.Name === target.container &&
        [target.network, expected.networkId].includes(container.networkMode) &&
        isDeepStrictEqual(Object.keys(container.networks ?? {}), [target.network]) &&
        container.networks[target.network]?.NetworkID === expected.networkId &&
        emptyMap(container.bindings) &&
        noPublishedPorts(container.ports) &&
        container.publishAll === false &&
        container.privileged === false &&
        container.pidMode === "" &&
        ["", "private"].includes(container.ipcMode) &&
        emptyArray(container.capAdd) &&
        emptyArray(container.devices),
      "可信采集目标网络、端口或运行隔离不一致",
    );
    const mount =
      Array.isArray(container.mounts) && container.mounts.length === 1 ? container.mounts[0] : null;
    requireMatch(
      volume?.name === target.volume &&
        volume.createdAt === expected.volumeCreatedAt &&
        volume.project === target.project &&
        volume.driver === "local" &&
        volume.scope === "local" &&
        emptyMap(volume.options) &&
        typeof volume.mountpoint === "string" &&
        volume.mountpoint.startsWith("/") &&
        mount?.Type === "volume" &&
        mount.Name === target.volume &&
        mount.Destination === target.dataTarget &&
        mount.Driver === "local" &&
        mount.RW === true &&
        mount.Source === volume.mountpoint &&
        isDeepStrictEqual(list(run, "container", "volume=" + target.volume), [
          expected.containerId,
        ]),
      "可信采集目标数据卷身份或独占挂载不一致",
    );
    return { image, container, network, volume };
  }
  const before = snapshot();
  requireMatch(isDeepStrictEqual(snapshot(), before), "可信采集宿主目录在两次核验之间变化");
  const hostFingerprint = createHash("sha256")
    .update(JSON.stringify(canonical(before)))
    .digest("hex");
  return report("GATEWAY_TRUST_PREPARED_HOST_VERIFIED", {
    ...before.image,
    hostFingerprint,
    resourcesAbsent: false,
    preparedHostVerified: true,
  });
}

// 仅将本模块已知拒绝类别映射为固定代码；不得传播 Docker 或外部异常原文。
const stoppedDiagnosticChecks = new Map([
  ["可信采集隔离资源身份或数量不一致，禁止接管", "RESOURCE_ROSTER"],
  ["可信采集本次创建标签或独占资源不一致", "CREATION_OR_VOLUME_REFERENCES"],
  ["可信采集准备期间镜像身份漂移", "LOCAL_IMAGE_DRIFT"],
  ["可信采集新建网络身份或隔离属性不一致", "NETWORK_IDENTITY"],
  ["可信采集新建卷身份或属性不一致", "VOLUME_IDENTITY"],
  ["可信采集容器不是本次新建且从未启动的停止态", "CONTAINER_IDENTITY_OR_STATE"],
  ["可信采集容器运行身份或状态不一致", "CONTAINER_IDENTITY_OR_STATE"],
  ["可信采集固定引导命令或启动策略不一致", "BOOTSTRAP_OR_START_POLICY"],
  ["可信采集停止态容器网络或权限隔离不一致", "NETWORK_OR_PRIVILEGES"],
  ["可信采集运行态容器网络或权限隔离不一致", "NETWORK_OR_PRIVILEGES"],
  ["可信采集停止态数据卷或非持久凭据挂载不一致", "MOUNTS"],
  ["可信采集运行态数据卷或非持久凭据挂载不一致", "MOUNTS"],
]);

/** @param {unknown} value 仅比较已锁定摘要，不输出实际未知标识。 */
function diagnosticImageKind(value) {
  if (value === manifestDigest) return "TARGET_DESCRIPTOR";
  if (value === configDigest) return "CONFIG_DIGEST";
  if (value === indexDigest) return "INDEX_DIGEST";
  return "OTHER";
}

/**
 * 失败现场只读观察，不恢复任何原登记、凭据、指纹或授权。
 * 使用现场目录构造的临时比较条件仅传入私有只读快照函数，不进入登记 WeakMap。
 * @param {DockerRun} run 固定本机执行端口。
 * @param {{snapshot?: ReturnType<typeof registeredSnapshot>}} [matched] 仅供私有处置预检持有本次实际只读快照。
 * @param {boolean} retained 是否观察保留现场；公开诊断不传入私有快照接收器。
 */
function observeGatewayTrustDbStoppedLab(run, matched, retained = false) {
  let stage = "ENGINE";
  let observedState = "UNKNOWN";
  /** @type {{namedContainers: number | null, projectContainers: number | null, namedNetworks: number | null, namedVolumes: number | null, volumeReferencesMatch: boolean | null, creationLabelsMatch: boolean | null, neverStarted: boolean | null, localImageKind: string | null, containerImageKind: string | null, containerImageMatches: boolean | null, containerImageIdentityVerified: boolean | null, containerManifestKind: string | null, bootstrapMatches: boolean | null, securityOptionsMatch: boolean | null, tmpfsMatches: boolean | null, dataMountMatches: boolean | null}} 仅允许固定脱敏观察字段。 */
  const observations = {
    namedContainers: null,
    projectContainers: null,
    namedNetworks: null,
    namedVolumes: null,
    volumeReferencesMatch: null,
    creationLabelsMatch: null,
    neverStarted: null,
    localImageKind: null,
    containerImageKind: null,
    containerImageMatches: null,
    containerImageIdentityVerified: null,
    containerManifestKind: null,
    bootstrapMatches: null,
    securityOptionsMatch: null,
    tmpfsMatches: null,
    dataMountMatches: null,
  };
  /** @param {string} outcome 固定观察结果。 @param {string} rejectedCheck 固定差异类别。 */
  const finish = (outcome, rejectedCheck) =>
    report(
      retained ? "GATEWAY_TRUST_RETAINED_LAB_DIAGNOSTIC" : "GATEWAY_TRUST_STOPPED_LAB_DIAGNOSTIC",
      {
        diagnosticOnly: true,
        ...(retained
          ? {
              containerState: observedState,
              retirementAdmitted: false,
              clusterIdentityVerified: false,
              databaseAuthenticated: false,
              databaseBackendsReclaimed: false,
            }
          : {}),
        outcome,
        rejectedCheck,
        ...observations,
        preparedHostVerified: false,
        startupAdmitted: false,
        recordRecreated: false,
        reusableSession: false,
      },
    );
  try {
    requireArchitecture(run);
    stage = "RESOURCE_ROSTER";
    const containers = list(run, "container", "name=" + target.container);
    const projectContainers = list(run, "container", projectLabel);
    const networks = list(run, "network", "name=" + target.network);
    const volumes = list(run, "volume", "name=" + target.volume);
    observations.namedContainers = containers.length;
    observations.projectContainers = projectContainers.length;
    observations.namedNetworks = networks.length;
    observations.namedVolumes = volumes.length;
    if (retained && list(run, "container", "name=" + nativeToolName).length !== 0) {
      return finish("MISMATCH", "RESOURCE_ROSTER");
    }
    if (containers.length === 0 && projectContainers.length === 0) {
      if (!retained) return finish("CONTAINER_ABSENT", "CREATE_RESULT_UNKNOWN");
      if (networks.length !== 0 || volumes.length !== 0) {
        return finish("MISMATCH", "RESOURCE_ROSTER");
      }
      try {
        requireResources(run);
        if (list(run, "container", "name=" + nativeToolName).length !== 0) {
          return finish("MISMATCH", "RESOURCE_ROSTER");
        }
        requireResources(run);
      } catch (error) {
        const category =
          error instanceof GatewayTrustHostError
            ? stoppedDiagnosticChecks.get(error.message)
            : undefined;
        return finish(category ? "MISMATCH" : "READ_FAILED", category ?? stage);
      }
      return finish("RESOURCES_ABSENT", "NONE");
    }
    if (
      containers.length !== 1 ||
      !isId(containers[0]) ||
      !isDeepStrictEqual(projectContainers, containers) ||
      networks.length !== 1 ||
      !isId(networks[0]) ||
      !isDeepStrictEqual(list(run, "network", projectLabel), networks) ||
      !isDeepStrictEqual(volumes, [target.volume]) ||
      !isDeepStrictEqual(list(run, "volume", projectLabel), volumes)
    ) {
      return finish("MISMATCH", stage);
    }
    stage = "LOCAL_IMAGE";
    const image = readImage(run);
    observations.localImageKind = image.imageIdKind;
    stage = "NETWORK";
    const network = inspect(run, "network", networks[0], reservedNetworkFormat, "诊断网络");
    stage = "VOLUME";
    const volume = inspect(run, "volume", target.volume, reservedVolumeFormat, "诊断数据卷");
    stage = "CONTAINER";
    const container = inspect(
      run,
      "container",
      containers[0],
      stoppedContainerFormat,
      retained ? "诊断保留容器" : "诊断停止态容器",
    );
    if (
      !container ||
      container.id !== containers[0] ||
      container.name !== "/" + target.container ||
      container.project !== target.project ||
      container.service !== "postgres"
    ) {
      return finish("MISMATCH", "CONTAINER_IDENTITY_OR_STATE");
    }
    observations.creationLabelsMatch =
      typeof network?.creation === "string" &&
      /^[a-f0-9]{32}$/u.test(network.creation) &&
      network.creation === volume?.creation &&
      network.creation === container.creation;
    observations.neverStarted =
      container.status === "created" &&
      container.running === false &&
      container.startedAt === "0001-01-01T00:00:00Z";
    if (retained) {
      observedState =
        container.status === "created" && container.running === false
          ? "CREATED"
          : container.status === "running" && container.running === true
            ? "RUNNING"
            : container.status === "exited" && container.running === false
              ? "EXITED"
              : "OTHER";
    }
    observations.containerImageKind = diagnosticImageKind(container.image);
    observations.containerImageMatches = container.image === image.imageId;
    observations.containerImageIdentityVerified = matchesContainerImage(container, image);
    observations.containerManifestKind =
      container.imageManifestDescriptor?.digest === undefined
        ? "UNAVAILABLE"
        : diagnosticImageKind(container.imageManifestDescriptor.digest);
    observations.bootstrapMatches =
      isDeepStrictEqual(container.entrypoint, [gatewayTrustBootstrap.entrypoint]) &&
      isDeepStrictEqual(container.command, [...gatewayTrustBootstrapCommand]);
    observations.securityOptionsMatch = isDeepStrictEqual(container.securityOptions, [
      "no-new-privileges=true",
    ]);
    observations.tmpfsMatches = isDeepStrictEqual(container.tmpfs, {
      [gatewayTrustBootstrap.secretDirectory]: gatewayTrustBootstrap.tmpfsOptions,
    });
    observations.dataMountMatches =
      Array.isArray(container.mounts) &&
      container.mounts.filter((item) => item?.Type === "volume").length === 1 &&
      container.mounts.some(
        (item) =>
          item?.Type === "volume" &&
          item.Name === target.volume &&
          item.Destination === target.dataTarget &&
          item.Source === volume?.mountpoint &&
          item.Driver === "local" &&
          item.RW === true,
      );
    stage = "VOLUME_REFERENCES";
    observations.volumeReferencesMatch = isDeepStrictEqual(
      list(run, "container", "volume=" + target.volume),
      containers,
    );
    if (!observations.creationLabelsMatch || !observations.volumeReferencesMatch) {
      return finish("MISMATCH", "CREATION_OR_VOLUME_REFERENCES");
    }
    if (
      !observations.neverStarted &&
      (!retained || !["RUNNING", "EXITED"].includes(observedState))
    ) {
      return finish("MISMATCH", "CONTAINER_IDENTITY_OR_STATE");
    }
    stage = retained ? "RETAINED_SNAPSHOT" : "STOPPED_SNAPSHOT";
    const expectedState =
      observedState === "RUNNING" ? "running" : observedState === "EXITED" ? "exited" : "created";
    const comparison = {
      containerId: containers[0],
      networkId: networks[0],
      creationId: network.creation,
      imageId: image.imageId,
      volumeCreatedAt: volume.createdAt,
    };
    try {
      const before = registeredSnapshot(run, comparison, expectedState);
      if (
        !isDeepStrictEqual(before, { image, network, volume, container }) ||
        !isDeepStrictEqual(registeredSnapshot(run, comparison, expectedState), before) ||
        (retained && list(run, "container", "name=" + nativeToolName).length !== 0)
      ) {
        return finish("MISMATCH", "SNAPSHOT_DRIFT");
      }
      if (matched) matched.snapshot = before;
    } catch (error) {
      const category =
        error instanceof GatewayTrustHostError
          ? stoppedDiagnosticChecks.get(error.message)
          : undefined;
      return finish(category ? "MISMATCH" : "READ_FAILED", category ?? stage);
    }
    return finish("METADATA_MATCH_ONLY", "NONE");
  } catch {
    return finish("READ_FAILED", stage);
  }
}

/** @param {DockerRun} run 固定本机执行端口。 */
export function diagnoseGatewayTrustDbStoppedLab(run) {
  return observeGatewayTrustDbStoppedLab(run);
}

/** 保留现场独立只读观察，不证明集群仍为空或可恢复，不签发退役许可。
 * @param {DockerRun} run 固定本机执行端口。 */
export function diagnoseGatewayTrustDbRetainedLab(run) {
  return observeGatewayTrustDbStoppedLab(run, undefined, true);
}

// 退役只核验固定状态字段，不读取环境、日志、凭据或外部错误原文。
const retainedLifecycleFormat = [
  '{"id":{{json .Id}},"status":{{json .State.Status}},"running":{{json .State.Running}},',
  '"pid":{{json .State.Pid}},"startedAt":{{json .State.StartedAt}},',
  '"finishedAt":{{json .State.FinishedAt}},"exitCode":{{json .State.ExitCode}},',
  '"oomKilled":{{json .State.OOMKilled}},"errorFree":{{json (eq .State.Error "")}}}',
].join("");
const neverStartedAt = "0001-01-01T00:00:00Z";

/** @param {DockerRun} run 固定本机端口。 @param {"running" | "exited"} state 本次预期状态。 */
function readRetainedRetirementSnapshot(run, state) {
  /** @type {{snapshot?: ReturnType<typeof registeredSnapshot>}} 仅本次退役预检私有快照。 */
  const matched = {};
  const observation = observeGatewayTrustDbStoppedLab(run, matched, true);
  const snapshot = matched.snapshot;
  requireMatch(
    observation.outcome === "METADATA_MATCH_ONLY" &&
      "containerState" in observation &&
      observation.containerState === state.toUpperCase() &&
      observation.neverStarted === false &&
      snapshot,
    "可信采集退役现场未通过固定资源及状态复核",
  );
  if (!snapshot || !snapshot.volume) {
    throw new GatewayTrustHostError("可信采集退役现场缺少完整资源快照");
  }
  const record = {
    containerId: snapshot.container.id,
    networkId: snapshot.network.id,
    creationId: snapshot.network.creation,
    imageId: snapshot.image.imageId,
    volumeCreatedAt: snapshot.volume.createdAt,
  };
  const readLifecycle = () =>
    inspect(run, "container", record.containerId, retainedLifecycleFormat, "退役容器生命周期");
  const lifecycle = readLifecycle();
  requireMatch(
    lifecycle?.id === record.containerId &&
      lifecycle.status === state &&
      lifecycle.running === (state === "running") &&
      lifecycle.startedAt === snapshot.container.startedAt &&
      typeof lifecycle.startedAt === "string" &&
      Number.isFinite(Date.parse(lifecycle.startedAt)) &&
      Date.parse(lifecycle.startedAt) > Date.parse(neverStartedAt) &&
      lifecycle.exitCode === 0 &&
      lifecycle.oomKilled === false &&
      lifecycle.errorFree === true &&
      (state === "running"
        ? Number.isSafeInteger(lifecycle.pid) &&
          lifecycle.pid > 0 &&
          lifecycle.finishedAt === neverStartedAt
        : lifecycle.pid === 0 &&
          typeof lifecycle.finishedAt === "string" &&
          Number.isFinite(Date.parse(lifecycle.finishedAt)) &&
          Date.parse(lifecycle.finishedAt) >= Date.parse(lifecycle.startedAt)),
    "可信采集退役容器生命周期证据不一致",
  );
  requireMatch(
    isDeepStrictEqual(registeredSnapshot(run, record, state), snapshot) &&
      isDeepStrictEqual(readLifecycle(), lifecycle) &&
      list(run, "container", "name=" + nativeToolName).length === 0,
    "可信采集退役现场在复核期间漂移",
  );
  return { snapshot, lifecycle, record };
}

/** @param {ReturnType<typeof readRetainedRetirementSnapshot>} current 已核验的本次运行现场。 */
function retainedStopFingerprint(current) {
  // 摘要绑定完整元数据及实际进程代次，不作为数据库身份或操作授权。
  return reservationFingerprint({
    purpose: "GATEWAY_TRUST_RETAINED_STOP_V1",
    snapshot: current.snapshot,
    lifecycle: current.lifecycle,
  });
}

/** @param {DockerRun} run 固定本机端口。 */
export function planGatewayTrustDbRetainedStop(run) {
  const current = readRetainedRetirementSnapshot(run, "running");
  return report("GATEWAY_TRUST_RETAINED_STOP_PLAN", {
    ...current.snapshot.image,
    diagnosticOnly: true,
    containerState: "RUNNING",
    stopFingerprint: retainedStopFingerprint(current),
    resourcesRetained: true,
    stopAdmitted: false,
    retirementAdmitted: false,
    containerStopped: false,
    clusterIdentityVerified: false,
    databaseAuthenticated: false,
    databaseBackendsReclaimed: false,
    recordRecreated: false,
    reusableSession: false,
  });
}

/** @param {Record<string, unknown>} network 已核验的网络快照。 */
function retainedNetworkIdentity(network) {
  return Object.fromEntries(Object.entries(network).filter(([key]) => key !== "members"));
}

/** @param {Record<string, unknown>} container 已核验的容器快照。 */
function retainedContainerIdentity(container) {
  // 仅排除经过完整状态快照核验的生命周期、端点及内存挂载表示。
  const identity = Object.fromEntries(
    Object.entries(container).filter(
      ([key]) => !["status", "running", "networks", "ports", "mounts"].includes(key),
    ),
  );
  const mounts = Array.isArray(container.mounts) ? container.mounts : [];
  return { ...identity, dataMounts: mounts.filter((mount) => mount?.Type === "volume") };
}

/**
 * 独立停止入口仅发送一次 PostgreSQL 快速关闭信号并核验退出，保留全部资源。
 * 维护者须独占本机实验；重复快照不能提供对抗外部并发操作的原子锁。
 * @param {DockerRun} run 固定本机端口。
 * @param {readonly string[]} args 固定确认参数及维护者核对的当次停止摘要。
 */
export function stopGatewayTrustDbRetainedLab(run, args) {
  requireMatch(
    args.length === 2 &&
      args[0] === "--confirm-stop-retained-lab" &&
      typeof args[1] === "string" &&
      /^[a-f0-9]{64}$/u.test(args[1]),
    "可信采集保留现场停止必须明确确认并提供本次停止摘要",
  );
  let stage = "停止前现场复核";
  try {
    const before = readRetainedRetirementSnapshot(run, "running");
    requireMatch(
      retainedStopFingerprint(before) === args[1],
      "可信采集本次停止摘要与实际现场不一致",
    );
    const id = before.record.containerId;
    stage = "单次快速关闭信号";
    requireMatch(
      checked(run, ["container", "kill", "--signal", "SIGINT", id], stage) === id,
      "可信采集停止信号结果未确认",
    );
    // Docker wait 只等待退出，不追加信号；原执行端口有固定单命令超时。
    stage = "等待固定容器零退出";
    requireMatch(
      checked(run, ["container", "wait", id], stage) === "0",
      "可信采集固定容器未报告零退出",
    );
    stage = "退出后资源与生命周期复核";
    const after = readRetainedRetirementSnapshot(run, "exited");
    requireMatch(
      isDeepStrictEqual(after.record, before.record) &&
        isDeepStrictEqual(after.snapshot.image, before.snapshot.image) &&
        isDeepStrictEqual(after.snapshot.volume, before.snapshot.volume) &&
        isDeepStrictEqual(
          retainedNetworkIdentity(after.snapshot.network),
          retainedNetworkIdentity(before.snapshot.network),
        ) &&
        isDeepStrictEqual(
          retainedContainerIdentity(after.snapshot.container),
          retainedContainerIdentity(before.snapshot.container),
        ) &&
        after.lifecycle.startedAt === before.lifecycle.startedAt,
      "可信采集停止前后固定资源或启动代次变化",
    );
    return report("GATEWAY_TRUST_RETAINED_LAB_STOPPED", {
      ...after.snapshot.image,
      containerState: "EXITED",
      containerStopped: true,
      containerExitCode: 0,
      fastShutdownSignalSent: true,
      exitMetadataVerified: true,
      resourcesRetained: true,
      // 关闭数据库可能持久化内部状态，不声称磁盘内容不变。
      postgresMayFlushData: true,
      retirementAdmitted: false,
      clusterIdentityVerified: false,
      databaseAuthenticated: false,
      databaseBackendsReclaimed: false,
      recordRecreated: false,
      reusableSession: false,
    });
  } catch {
    throw new GatewayTrustHostError(
      "可信采集保留现场停止失败：" + stage + "；保留资源，禁止重试或强制终止",
    );
  }
}

/** @typedef {{creationId: string, volumeCreatedAt: string, toolStartedAt: string, toolFinishedAt: string, buildReportDigest: string}} RetainedFailedProbeIdentity 本代已取证的失败工具及原构建证据。 */
/** @typedef {{databaseId: string, toolId: string, networkId: string, startedAt: string, pid: number, failedProbe?: Readonly<RetainedFailedProbeIdentity>}} RetainedDualIdentity 已经独立取证的保留现场标识。 */
/** @typedef {Parameters<typeof import("./gateway-trust-db-dual-retirement.mjs").gatewayTrustDualRetirementFingerprint>[0]} RetainedDualProjection 独立退役证据投影。 */

const retainedDualLifecycleFormat =
  retainedLifecycleFormat.slice(0, -1) +
  ',"exposedPorts":{{json .Config.ExposedPorts}},"autoRemove":{{json .HostConfig.AutoRemove}}}';
const retainedDualReferenceFormat = [
  '{"id":{{json .Id}},"networkMode":{{json .HostConfig.NetworkMode}},',
  '"networks":{{json .NetworkSettings.Networks}},"pidMode":{{json .HostConfig.PidMode}},',
  '"ipcMode":{{json .HostConfig.IpcMode}},"volumesFrom":{{json .HostConfig.VolumesFrom}},',
  '"links":{{json .HostConfig.Links}}}',
].join("");

/** @param {unknown} value 容器或网络的固定引用。 @param {string} id 完整标识。 @param {string} name 固定名称。 */
function matchesRetainedDualReference(value, id, name) {
  if (typeof value !== "string") return false;
  const reference = value.startsWith("/") ? value.slice(1) : value;
  return reference === name || (/^[0-9a-f]{1,64}$/u.test(reference) && id.startsWith(reference));
}

/**
 * 仅观察其他容器对固定实验资源的引用，不读取环境、命令、日志或业务内容。
 * 不允许外部容器引用本次网络、容器命名空间或卷；不能提供对抗外部并发的原子锁。
 * @param {DockerRun} run 固定本机端口。
 * @param {RetainedDualIdentity} expected 独立取证的固定资源身份。
 */
function verifyRetainedDualExternalReferences(run, expected) {
  const output = checked(
    run,
    ["container", "ls", "--all", "--no-trunc", "--quiet"],
    "固定资源外部引用名册",
  );
  const ids = output ? output.split(/\r?\n/u) : [];
  requireMatch(
    ids.length <= 128 && ids.every(isId) && new Set(ids).size === ids.length,
    "可信采集外部引用名册无效",
  );
  const foreign = ids.filter((id) => id !== expected.databaseId && id !== expected.toolId);
  if (foreign.length === 0) return;
  const raw = checked(
    run,
    ["container", "inspect", "--format", retainedDualReferenceFormat, ...foreign],
    "固定资源外部引用",
  );
  const rows = raw.split(/\r?\n/u).map((line) => JSON.parse(line));
  requireMatch(
    isDeepStrictEqual(
      rows.map((row) => row?.id).sort(compareCodeUnits),
      [...foreign].sort(compareCodeUnits),
    ),
    "可信采集外部引用查询不完整",
  );
  /** @param {unknown} value 待比较的容器引用。 */
  const pointsToContainer = (value) =>
    matchesRetainedDualReference(value, expected.databaseId, target.container) ||
    matchesRetainedDualReference(value, expected.toolId, nativeToolName);
  for (const row of rows) {
    requireMatch(
      typeof row.networkMode === "string" &&
        typeof row.pidMode === "string" &&
        typeof row.ipcMode === "string" &&
        (row.networks === null ||
          (row.networks &&
            typeof row.networks === "object" &&
            !Array.isArray(row.networks) &&
            Object.values(row.networks).every(
              (endpoint) =>
                endpoint !== null &&
                typeof endpoint === "object" &&
                !Array.isArray(endpoint) &&
                "NetworkID" in endpoint &&
                typeof endpoint.NetworkID === "string",
            ))) &&
        [row.volumesFrom, row.links].every(
          (items) =>
            items === null ||
            (Array.isArray(items) && items.every((item) => typeof item === "string")),
        ),
      "可信采集外部引用目录格式无效",
    );
    requireMatch(
      ![row.networkMode, row.pidMode, row.ipcMode].some(
        (mode) => mode.startsWith("container:") && pointsToContainer(mode.slice(10)),
      ) &&
        !matchesRetainedDualReference(row.networkMode, expected.networkId, target.network) &&
        !Object.entries(row.networks ?? {}).some(
          ([name, endpoint]) =>
            matchesRetainedDualReference(name, expected.networkId, target.network) ||
            (endpoint !== null &&
              typeof endpoint === "object" &&
              "NetworkID" in endpoint &&
              endpoint.NetworkID === expected.networkId),
        ) &&
        ![...(row.volumesFrom ?? []), ...(row.links ?? [])].some((item) =>
          pointsToContainer(item.split(":")[0]),
        ),
      "可信采集存在外部实验资源引用",
    );
  }
}

/** @param {DockerRun} run 固定本机端口。 @param {string} id 原数据库完整标识。 @param {number} pid 已独立核验的原主进程。 */
function requireRetainedDualPostgresProcess(run, id, pid) {
  const lines = checked(run, ["container", "top", id, "-eo", "pid,comm"], "数据库主进程").split(
    /\r?\n/u,
  );
  requireMatch(
    lines.length >= 2 && /^PID\s+COMMAND$/u.test(lines[0].trim()),
    "可信采集主进程目录格式无效",
  );
  const matches = lines
    .slice(1)
    .map((line) => line.trim().split(/\s+/u))
    .filter((fields) => fields[0] === String(pid));
  requireMatch(
    isDeepStrictEqual(matches, [[String(pid), "postgres"]]),
    "可信采集保留数据库尚未确认 PostgreSQL 主进程",
  );
}

const retainedAuthLifecycleFormat =
  retainedDualLifecycleFormat.slice(0, -1) +
  ',"image":{{json .Image}},"createdAt":{{json .Created}},"restartCount":{{json .RestartCount}}}';
const retainedAuthRegistry = createGatewayTrustRetainedAuthRegistry();

/**
 * 独立登记成功代次，只读复核原始镜像证据、固定宿主与两容器生命周期。
 * 不恢复原创建、启动、凭据或连接记录，不签发任何操作许可；尚无真实 CLI 接线。
 * @param {DockerRun} run 固定本机端口。
 * @param {NativeImageProof} image 原构建元数据审核对象。
 * @param {string} buildReportDigest 原构建报告标准输入字节摘要。
 * @param {() => void} recheckBuildEvidence 原始回执及构建材料复验。
 */
export function registerGatewayTrustRetainedAuthHost(
  run,
  image,
  buildReportDigest,
  recheckBuildEvidence,
) {
  const fixed = gatewayTrustRetainedAuthTarget;
  return retainedAuthRegistry.register(run, () => {
    requireMatch(
      buildReportDigest === fixed.buildReportDigest && typeof recheckBuildEvidence === "function",
      "可信采集成功代次原构建证据不一致",
    );
    assertGatewayTrustDualReviewedImage(image);
    recheckBuildEvidence();
    requireMatch(
      captureGatewayTrustNativeOomCapability(run, fixed.toolId) !== undefined,
      "可信采集成功代次固定引擎能力不一致",
    );
    verifyNativeImageOnHost({ run, image });
    const selected = readImage(run);
    const db = registeredSnapshot(
      run,
      {
        containerId: fixed.databaseId,
        networkId: fixed.networkId,
        creationId: fixed.creationId,
        imageId: selected.imageId,
        volumeCreatedAt: fixed.volumeCreatedAt,
      },
      "running",
      fixed.toolId,
    );
    requireMatch(isDeepStrictEqual(selected, db.image), "可信采集成功代次数据库镜像漂移");
    const filter = "label=" + creationLabel + "=" + fixed.creationId;
    const roster = {
      projectContainerIds: list(run, "container", projectLabel).sort(compareCodeUnits),
      creationContainerIds: list(run, "container", filter).sort(compareCodeUnits),
      databaseNameIds: list(run, "container", "name=" + target.container),
      toolNameIds: list(run, "container", "name=" + nativeToolName),
      networkMemberIds: Object.keys(db.network.members ?? {}),
      volumeReferenceIds: list(run, "container", "volume=" + target.volume),
    };
    const raw = checked(
      run,
      ["container", "inspect", "--format", "{{json .}}", fixed.toolId],
      "成功代次固定工具容器",
    );
    reviewGatewayTrustNativeToolSnapshot(image, fixed, roster, Buffer.from(raw, "utf8"), "exited");
    const tool = JSON.parse(raw);
    const lifecycle = inspect(
      run,
      "container",
      fixed.databaseId,
      retainedAuthLifecycleFormat,
      "成功代次数据库生命周期",
    );
    const { exposedPorts, autoRemove, ...database } = lifecycle;
    assertGatewayTrustRetainedAuthLifecycle(database, {
      id: tool.Id,
      image: tool.Image,
      status: tool.State.Status,
      running: tool.State.Running,
      pid: tool.State.Pid,
      createdAt: tool.Created,
      startedAt: tool.State.StartedAt,
      finishedAt: tool.State.FinishedAt,
      exitCode: tool.State.ExitCode,
      oomKilled: tool.State.OOMKilled,
      errorFree: tool.State.Error === "",
      restartCount: tool.RestartCount,
    });
    requireMatch(
      database.startedAt === db.container.startedAt &&
        database.image === db.container.image &&
        autoRemove === false &&
        isDeepStrictEqual(exposedPorts, { "5432/tcp": {} }) &&
        (db.container.ports === null ||
          isDeepStrictEqual(db.container.ports, {}) ||
          isDeepStrictEqual(db.container.ports, { "5432/tcp": null })),
      "可信采集成功代次数据库生命周期或端口证据不一致",
    );
    const source = readDualProbeDatabaseNetwork(run, fixed.databaseId, database.startedAt);
    requireMatch(
      source.Hostname === tool.Config.Hostname &&
        source.Domainname === tool.Config.Domainname &&
        ["HostnamePath", "HostsPath", "ResolvConfPath"].every(
          (field) => source[field] === tool[field],
        ),
      "可信采集成功代次工具共享网络来源不一致",
    );
    requireRetainedDualPostgresProcess(run, fixed.databaseId, database.pid);
    verifyRetainedDualExternalReferences(run, {
      ...fixed,
      startedAt: database.startedAt,
      pid: database.pid,
    });
    verifyNativeImageOnHost({ run, image });
    recheckBuildEvidence();
    return reservationFingerprint({
      purpose: "retained-success-auth-host-v1",
      buildReportDigest,
      buildMetadataDigest: image.buildMetadataDigest,
      db,
      roster,
      lifecycle,
      tool,
      source,
    });
  });
}

/** 消费同进程登记并再次双读复核；结果仅为宿主元数据证据。 @param {DockerRun} run 原本机端口。 @param {unknown} record 原始登记对象。 */
export function consumeGatewayTrustRetainedAuthHost(run, record) {
  return retainedAuthRegistry.consume(run, record);
}

/**
 * 绑定原成功代次宿主登记器和固定初始审核器的离线候选，不提供真实连接或 CLI。
 * @param {import("./gateway-trust-db-retained-cluster-session.mjs").OpenFixture} openFixture 离线连接替身。
 */
export function createGatewayTrustRetainedClusterHostCandidate(openFixture) {
  return createGatewayTrustRetainedClusterCandidate(
    (run, record) => retainedAuthRegistry.beginCluster(run, record),
    openFixture,
  );
}

/**
 * 绑定原成功代次宿主登记器，仅装配离线元数据观察替身，不提供 Docker 执行入口。
 * @param {Parameters<typeof verifyGatewayTrustRetainedCredentialMetadataCandidate>[1]} run 原本机端口。
 * @param {unknown} record 原始宿主登记。
 * @param {import("./gateway-trust-db-retained-credential-metadata.mjs").ReadFixture} readFixture 离线观察替身。
 */
export function verifyGatewayTrustRetainedCredentialHostCandidate(run, record, readFixture) {
  return verifyGatewayTrustRetainedCredentialMetadataCandidate(
    (port, original) => retainedAuthRegistry.beginCluster(port, original),
    run,
    record,
    readFixture,
  );
}

/**
 * 只构造独立退役读取器，不恢复任何原创建/启动登记，不操作 Docker。
 * 真正的 Windows CLI 只绑定已独立取证的完整资源及启动代次；本函数的参数便于离线测试。
 * @param {DockerRun} run 固定本机端口。
 * @param {NativeImageProof} image 原构建元数据审核对象。
 * @param {Readonly<RetainedDualIdentity>} expected 独立取证的原容器及网络身份。
 * @param {string} buildReportDigest 独立原构建报告字节摘要。
 * @param {() => void} recheckBuildEvidence 原始回执及固定构建材料复验，不接受普通自报结果。
 */
export function createGatewayTrustDualRetirementReader(
  run,
  image,
  expected,
  buildReportDigest,
  recheckBuildEvidence,
) {
  const failedProbe = expected.failedProbe ? Object.freeze({ ...expected.failedProbe }) : undefined;
  const fixed = Object.freeze({ ...expected, failedProbe });
  requireMatch(
    [fixed.databaseId, fixed.toolId, fixed.networkId].every(isId) &&
      new Set([fixed.databaseId, fixed.toolId, fixed.networkId]).size === 3 &&
      typeof fixed.startedAt === "string" &&
      Date.parse(fixed.startedAt) > Date.parse(neverStartedAt) &&
      Number.isSafeInteger(fixed.pid) &&
      fixed.pid > 0 &&
      /^sha256:[0-9a-f]{64}$/u.test(buildReportDigest) &&
      (failedProbe === undefined ||
        (/^[0-9a-f]{32}$/u.test(failedProbe.creationId) &&
          Number.isFinite(Date.parse(failedProbe.volumeCreatedAt)) &&
          Date.parse(failedProbe.toolStartedAt) >= Date.parse(fixed.startedAt) &&
          Date.parse(failedProbe.toolFinishedAt) >= Date.parse(failedProbe.toolStartedAt) &&
          failedProbe.buildReportDigest === buildReportDigest)),
    "可信采集保留双容器固定身份无效",
  );
  /** @type {{containerId: string, networkId: string, creationId: string, imageId: string, volumeCreatedAt: string, imageIdentity: ReturnType<typeof readImage>} | undefined} 本次只读比较记录，绝不加入原进程登记。 */
  let record;
  /** @param {"running" | "exited"} state 当前预期数据库状态。 @param {number} completed 已完成的精确删除步骤数。 @returns {RetainedDualProjection} 实际独立审核投影。 */
  return (state, completed) => {
    requireMatch(
      (state === "running" || state === "exited") &&
        Number.isInteger(completed) &&
        completed >= 0 &&
        completed <= 4 &&
        (completed === 0 || (record && state === "exited")),
      "可信采集保留双容器复核阶段无效",
    );
    recheckBuildEvidence();
    requireArchitecture(run);
    verifyNativeImageOnHost({ run, image });
    if (record === undefined) {
      requireResources(
        run,
        { containerId: fixed.databaseId, toolId: fixed.toolId, networkId: fixed.networkId },
        true,
      );
      const network = inspect(
        run,
        "network",
        fixed.networkId,
        reservedNetworkFormat,
        "双容器保留网络",
      );
      const volume = inspect(run, "volume", target.volume, reservedVolumeFormat, "双容器保留卷");
      requireMatch(
        typeof network?.creation === "string" &&
          /^[0-9a-f]{32}$/u.test(network.creation) &&
          network.creation === volume?.creation &&
          typeof volume.createdAt === "string" &&
          Number.isFinite(Date.parse(volume.createdAt)) &&
          (failedProbe === undefined ||
            (network.creation === failedProbe.creationId &&
              volume.createdAt === failedProbe.volumeCreatedAt)),
        "可信采集保留双容器创建标签或数据卷无效",
      );
      const imageIdentity = readImage(run);
      record = {
        containerId: fixed.databaseId,
        networkId: fixed.networkId,
        creationId: network.creation,
        imageId: imageIdentity.imageId,
        volumeCreatedAt: volume.createdAt,
        imageIdentity,
      };
    }
    const resources =
      completed < 2
        ? registeredSnapshot(run, record, state, completed === 0 ? fixed.toolId : undefined)
        : completed < 4
          ? { ...reserveSnapshot(run, record, completed < 3), container: null }
          : { image: readImage(run), network: null, volume: null, container: null };
    requireMatch(
      isDeepStrictEqual(resources.image, record.imageIdentity),
      "可信采集退役数据库镜像漂移",
    );
    if (completed === 4) requireResources(run);
    const filter = "label=" + creationLabel + "=" + record.creationId;
    const roster = {
      projectContainerIds: list(run, "container", projectLabel).sort(compareCodeUnits),
      creationContainerIds: list(run, "container", filter).sort(compareCodeUnits),
      databaseNameIds: list(run, "container", "name=" + target.container),
      toolNameIds: list(run, "container", "name=" + nativeToolName),
      networkNameIds: list(run, "network", "name=" + target.network),
      networkProjectIds: list(run, "network", projectLabel),
      networkCreationIds: list(run, "network", filter),
      volumeNameIds: list(run, "volume", "name=" + target.volume),
      volumeProjectIds: list(run, "volume", projectLabel),
      volumeCreationIds: list(run, "volume", filter),
      volumeReferenceIds: list(run, "container", "volume=" + target.volume),
      networkMemberIds: Object.keys(resources.network?.members ?? {}).sort(compareCodeUnits),
    };
    /** @type {RetainedDualProjection["database"]} 数据库实际状态。 */
    let database = null;
    if (resources.container !== null) {
      const container = resources.container;
      const readLifecycle = () =>
        inspect(
          run,
          "container",
          fixed.databaseId,
          retainedDualLifecycleFormat,
          "双容器保留数据库生命周期",
        );
      const lifecycle = readLifecycle();
      requireMatch(
        lifecycle?.id === fixed.databaseId &&
          lifecycle.status === state &&
          lifecycle.running === (state === "running") &&
          lifecycle.startedAt === fixed.startedAt &&
          lifecycle.startedAt === container.startedAt &&
          lifecycle.pid === (state === "running" ? fixed.pid : 0) &&
          lifecycle.autoRemove === false &&
          isDeepStrictEqual(lifecycle.exposedPorts, { "5432/tcp": {} }) &&
          (container.ports === null ||
            isDeepStrictEqual(container.ports, {}) ||
            isDeepStrictEqual(container.ports, { "5432/tcp": null })),
        "可信采集保留数据库生命周期或端口证据不一致",
      );
      if (state === "running") requireRetainedDualPostgresProcess(run, fixed.databaseId, fixed.pid);
      requireMatch(isDeepStrictEqual(readLifecycle(), lifecycle), "可信采集保留数据库生命周期漂移");
      database = {
        id: fixed.databaseId,
        fingerprint: reservationFingerprint({
          identity: retainedContainerIdentity(container),
          exposedPorts: lifecycle.exposedPorts,
          autoRemove: lifecycle.autoRemove,
        }),
        state: lifecycle.status,
        startedAt: lifecycle.startedAt,
        finishedAt: lifecycle.finishedAt,
        pid: lifecycle.pid,
        exitCode: lifecycle.exitCode,
        oomKilled: lifecycle.oomKilled,
        errorFree: lifecycle.errorFree,
        process: state === "running" ? "postgres" : null,
      };
    }
    /** @type {RetainedDualProjection["tool"]} 原工具实际状态。 */
    let tool = null;
    if (completed === 0) {
      const raw = checked(
        run,
        ["container", "inspect", "--format", "{{json .}}", fixed.toolId],
        "双容器保留工具",
      );
      reviewGatewayTrustNativeToolSnapshot(
        image,
        { databaseId: fixed.databaseId, toolId: fixed.toolId, creationId: record.creationId },
        roster,
        Buffer.from(raw, "utf8"),
        failedProbe === undefined ? "created" : "failed-probe-exited",
      );
      const value = JSON.parse(raw);
      if (failedProbe !== undefined) {
        requireMatch(
          value.State.StartedAt === failedProbe.toolStartedAt &&
            value.State.FinishedAt === failedProbe.toolFinishedAt,
          "可信采集保留失败工具启动或退出代次不一致",
        );
        const source = inspect(
          run,
          "container",
          fixed.databaseId,
          dualProbeDatabaseNetworkFormat,
          "保留失败工具共享网络来源",
        );
        requireMatch(
          source?.Id === fixed.databaseId &&
            source.StartedAt === fixed.startedAt &&
            source.Status === state &&
            source.Running === (state === "running") &&
            typeof source.Hostname === "string" &&
            source.Hostname.length > 0 &&
            typeof source.Domainname === "string" &&
            source.Hostname === value.Config.Hostname &&
            source.Domainname === value.Config.Domainname &&
            ["HostnamePath", "HostsPath", "ResolvConfPath"].every(
              (field) =>
                typeof source[field] === "string" &&
                source[field].startsWith("/") &&
                source[field] === value[field],
            ),
          "可信采集保留失败工具共享网络来源不一致",
        );
      }
      tool = {
        id: fixed.toolId,
        fingerprint: reservationFingerprint(value),
        state: value.State.Status,
        startedAt: value.State.StartedAt,
        finishedAt: value.State.FinishedAt,
        pid: value.State.Pid,
        exitCode: value.State.ExitCode,
        oomKilled: value.State.OOMKilled,
        errorFree: value.State.Error === "",
      };
    }
    verifyRetainedDualExternalReferences(run, fixed);
    verifyNativeImageOnHost({ run, image });
    recheckBuildEvidence();
    return {
      creationId: record.creationId,
      images: {
        database: resources.image.imageId,
        tool: image.imageId,
        buildMetadata: image.buildMetadataDigest,
        buildReport: buildReportDigest,
      },
      database,
      tool,
      network: resources.network
        ? {
            id: resources.network.id,
            name: resources.network.name,
            fingerprint: reservationFingerprint(retainedNetworkIdentity(resources.network)),
          }
        : null,
      volume: resources.volume
        ? {
            name: resources.volume.name,
            createdAt: resources.volume.createdAt,
            fingerprint: reservationFingerprint(resources.volume),
          }
        : null,
      roster,
    };
  };
}

/** @param {ReturnType<typeof readRetainedRetirementSnapshot>} current 已核验的本次退出现场。 */
function retainedRetirementFingerprint(current) {
  return reservationFingerprint({
    purpose: "GATEWAY_TRUST_RETAINED_RETIREMENT_V1",
    snapshot: current.snapshot,
    lifecycle: current.lifecycle,
  });
}

/** 已退出现场只读退役计划，不读取卷内容或签发删除授权。
 * @param {DockerRun} run 固定本机端口。 */
export function planGatewayTrustDbRetainedRetirement(run) {
  const current = readRetainedRetirementSnapshot(run, "exited");
  return report("GATEWAY_TRUST_RETAINED_RETIREMENT_PLAN", {
    ...current.snapshot.image,
    diagnosticOnly: true,
    containerState: "EXITED",
    containerExitCode: 0,
    exitMetadataVerified: true,
    retirementFingerprint: retainedRetirementFingerprint(current),
    resourcesRetained: true,
    retirementAdmitted: false,
    dataVolumeDeletionRequired: true,
    dataVolumeContentVerified: false,
    clusterIdentityVerified: false,
    databaseAuthenticated: false,
    databaseBackendsReclaimed: false,
    recordRecreated: false,
    reusableSession: false,
  });
}

/** @param {DockerRun} run 固定本机端口。 @param {ReturnType<typeof readRetainedRetirementSnapshot>} before 本次已核验的退出快照。 @param {boolean} volumeExpected 专用卷是否仍应存在。 */
function verifyRetainedRetirementRemainder(run, before, volumeExpected) {
  const remaining = reserveSnapshot(run, before.record, volumeExpected);
  requireMatch(
    isDeepStrictEqual(remaining.image, before.snapshot.image) &&
      isDeepStrictEqual(remaining.volume, volumeExpected ? before.snapshot.volume : null) &&
      emptyMap(remaining.network.members) &&
      isDeepStrictEqual(
        retainedNetworkIdentity(remaining.network),
        retainedNetworkIdentity(before.snapshot.network),
      ) &&
      list(run, "container", "name=" + nativeToolName).length === 0,
    "可信采集保留现场退役剩余资源漂移",
  );
}

/**
 * 仅在维护者明确接受本次已初始化专用数据卷不可恢复删除后，精确退役零退出现场。
 * 不恢复原登记，不读卷内容，不停止或启动容器，不强制删除或在失败后重试。
 * 维护者须独占本机 Docker；卷按名称删除，重复快照不能消除外部并发替换风险。
 * @param {DockerRun} run 固定本机端口。
 * @param {readonly string[]} args 固定永久删除确认及本次退出现场摘要。
 */
export function removeGatewayTrustDbRetainedLab(run, args) {
  requireMatch(
    args.length === 2 &&
      args[0] === "--confirm-delete-disposable-retained-lab" &&
      typeof args[1] === "string" &&
      /^[a-f0-9]{64}$/u.test(args[1]),
    "可信采集保留现场退役必须明确确认永久删除专用数据卷并提供本次退役摘要",
  );
  let stage = "已退出现场复核";
  try {
    const before = readRetainedRetirementSnapshot(run, "exited");
    requireMatch(
      retainedRetirementFingerprint(before) === args[1],
      "可信采集本次退役摘要与实际现场不一致",
    );
    const { record } = before;
    stage = "专用已退出容器删除";
    checked(run, ["container", "rm", record.containerId], stage);
    stage = "容器删除后及专用卷删除前复核";
    verifyRetainedRetirementRemainder(run, before, true);
    stage = "专用已初始化数据卷删除";
    checked(run, ["volume", "rm", target.volume], stage);
    stage = "专用卷删除后及网络删除前复核";
    verifyRetainedRetirementRemainder(run, before, false);
    stage = "专用隔离网络删除";
    checked(run, ["network", "rm", record.networkId], stage);
    stage = "退役资源删除后复核";
    const absent = preflightGatewayTrustDbHost(run);
    requireMatch(
      isDeepStrictEqual(readImage(run), before.snapshot.image) &&
        list(run, "container", "name=" + nativeToolName).length === 0,
      "可信采集退役后固定镜像或工具名册漂移",
    );
    for (const kind of ["container", "network", "volume"]) {
      requireMatch(
        list(run, kind, "label=" + creationLabel + "=" + record.creationId).length === 0,
        "可信采集退役后仍有本次标签资源",
      );
    }
    requireResources(run);
    return Object.freeze({
      ...report("GATEWAY_TRUST_RETAINED_LAB_REMOVED", {
        resourcesAbsent: absent.resourcesAbsent,
        containerRemoved: true,
        volumeRemoved: true,
        networkRemoved: true,
        imageRetained: true,
        retirementCompleted: true,
        retirementAdmitted: false,
        dataVolumeContentVerified: false,
        clusterIdentityVerified: false,
        databaseAuthenticated: false,
        databaseBackendsReclaimed: false,
        recordRecreated: false,
        reusableSession: false,
        startupAdmitted: false,
      }),
      resourcesRemoved: true,
    });
  } catch {
    throw new GatewayTrustHostError(
      "可信采集保留现场退役失败：" + stage + "；保留剩余现场，禁止重试或自动删除",
    );
  }
}

/**
 * 独立维护者处置，仅删除本次重新核验且从未启动的专用实验资源。
 * 明确确认表示维护者接受专用数据卷的不可恢复删除；元数据不能证明卷内无数据。
 * 不恢复创建记录、不启动或新建资源、不使用强制删除、不在失败后重试。
 * @param {DockerRun} run 固定本机执行端口。
 * @param {readonly string[]} args 唯一明确处置确认参数。
 */
export function removeGatewayTrustDbStoppedLab(run, args) {
  requireMatch(
    isDeepStrictEqual(args, ["--confirm-delete-disposable-stopped-lab"]),
    "可信采集遗留实验处置必须明确确认删除专用容器、网络及可丢弃数据卷",
  );
  let stage = "停止态现场复核";
  try {
    /** @type {{snapshot?: ReturnType<typeof registeredSnapshot>}} 本次私有现场快照，不是创建或启动记录。 */
    const matched = {};
    const observed = observeGatewayTrustDbStoppedLab(run, matched);
    const before = matched.snapshot;
    requireMatch(
      observed.outcome === "METADATA_MATCH_ONLY" && before,
      "可信采集遗留现场不满足独立处置条件",
    );
    if (!before) throw new GatewayTrustHostError("可信采集遗留现场缺少实际快照");
    const comparison = {
      containerId: before.container.id,
      networkId: before.network.id,
      creationId: before.network.creation,
      imageId: before.image.imageId,
      volumeCreatedAt: before.volume.createdAt,
    };
    requireMatch(
      isDeepStrictEqual(registeredSnapshot(run, comparison), before),
      "可信采集处置前现场已漂移",
    );
    // 只允许原容器删除导致网络成员变化，其余网络、镜像和卷身份必须保持。
    /** @param {Record<string, unknown>} network 已核验的网络元数据。 */
    const withoutMembers = (network) =>
      Object.fromEntries(Object.entries(network).filter(([key]) => key !== "members"));
    stage = "专用停止态容器删除";
    checked(run, ["container", "rm", comparison.containerId], stage);
    stage = "容器删除后及数据卷删除前复核";
    const afterContainer = reserveSnapshot(run, comparison, true);
    requireMatch(
      isDeepStrictEqual(afterContainer.image, before.image) &&
        isDeepStrictEqual(afterContainer.volume, before.volume) &&
        isDeepStrictEqual(withoutMembers(afterContainer.network), withoutMembers(before.network)),
      "可信采集容器删除后剩余资源漂移",
    );
    stage = "专用数据卷删除";
    checked(run, ["volume", "rm", target.volume], stage);
    stage = "数据卷删除后及网络删除前复核";
    const afterVolume = reserveSnapshot(run, comparison, false);
    requireMatch(
      isDeepStrictEqual(afterVolume.image, before.image) &&
        isDeepStrictEqual(withoutMembers(afterVolume.network), withoutMembers(before.network)),
      "可信采集数据卷删除后剩余资源漂移",
    );
    stage = "专用网络删除";
    checked(run, ["network", "rm", comparison.networkId], stage);
    stage = "资源删除后复核";
    for (const kind of ["container", "network", "volume"]) {
      requireMatch(
        list(run, kind, "label=" + creationLabel + "=" + comparison.creationId).length === 0,
        "可信采集处置后仍有本次标签资源",
      );
    }
    const absent = preflightGatewayTrustDbHost(run);
    return Object.freeze({
      ...report("GATEWAY_TRUST_STOPPED_LAB_REMOVED", {
        resourcesAbsent: absent.resourcesAbsent,
        containerRemoved: true,
        volumeRemoved: true,
        networkRemoved: true,
        startupAdmitted: false,
        recordRecreated: false,
      }),
      resourcesRemoved: true,
    });
  } catch {
    throw new GatewayTrustHostError(
      "可信采集遗留实验处置失败：" + stage + "；保留剩余现场，禁止重试或自动删除",
    );
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const diagnose = process.argv.length === 3 && process.argv[2] === "--diagnose-stopped-lab";
    const diagnoseRetained =
      process.argv.length === 3 && process.argv[2] === "--diagnose-retained-lab";
    const stopPlan = process.argv.length === 3 && process.argv[2] === "--plan-retained-stop";
    const stopRetained =
      process.argv.length === 5 &&
      process.argv[2] === "--stop-retained-lab" &&
      process.argv[3] === "--confirm-stop-retained-lab" &&
      /^[a-f0-9]{64}$/u.test(process.argv[4]);
    const retirementPlan =
      process.argv.length === 3 && process.argv[2] === "--plan-retained-retirement";
    const retire =
      process.argv.length === 5 &&
      process.argv[2] === "--retire-retained-lab" &&
      process.argv[3] === "--confirm-delete-disposable-retained-lab" &&
      /^[a-f0-9]{64}$/u.test(process.argv[4]);
    const cleanup =
      process.argv.length === 4 &&
      process.argv[2] === "--cleanup-stopped-lab" &&
      process.argv[3] === "--confirm-delete-disposable-stopped-lab";
    requireMatch(
      process.argv.length === 2 ||
        diagnose ||
        diagnoseRetained ||
        stopPlan ||
        stopRetained ||
        retirementPlan ||
        retire ||
        cleanup,
      "可信采集宿主只读入口不接受额外参数",
    );
    requireMatch(process.platform === "win32", "可信采集宿主仅允许 Windows 本机 Docker Desktop");
    const { createLocalDockerRunner } = await import("./docker-opcua-lab.mjs");
    const { run } = createLocalDockerRunner();
    const result = cleanup
      ? removeGatewayTrustDbStoppedLab(run, process.argv.slice(3))
      : diagnose
        ? diagnoseGatewayTrustDbStoppedLab(run)
        : diagnoseRetained
          ? diagnoseGatewayTrustDbRetainedLab(run)
          : stopPlan
            ? planGatewayTrustDbRetainedStop(run)
            : stopRetained
              ? stopGatewayTrustDbRetainedLab(run, process.argv.slice(3))
              : retirementPlan
                ? planGatewayTrustDbRetainedRetirement(run)
                : retire
                  ? removeGatewayTrustDbRetainedLab(run, process.argv.slice(3))
                  : preflightGatewayTrustDbHost(run);
    process.stdout.write(JSON.stringify(result) + "\n");
    if ((diagnose || diagnoseRetained) && "outcome" in result && result.outcome === "READ_FAILED") {
      process.exitCode = 1;
    }
  } catch (error) {
    const message =
      error instanceof GatewayTrustHostError
        ? error.message
        : "可信采集宿主预检未完成，内部诊断已脱敏";
    process.stderr.write(message + "\n");
    process.exitCode = 1;
  }
}
