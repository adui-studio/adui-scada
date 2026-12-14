import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";

const project = "adui-scada-gateway-trust-lab";
const databaseName = "adui-scada-gateway-trust-postgres";
const toolName = "adui-scada-gateway-trust-native-tool";
const networkName = "adui-scada-gateway-trust-net";
const volumeName = "adui-scada-gateway-trust-data";
const projectLabel = "com.docker.compose.project";
const creationLabel = "com.adui-studio.gateway-trust.creation";
const idPattern = /^[0-9a-f]{64}$/u;
const creationPattern = /^[0-9a-f]{32}$/u;
const reads = 24;

// 固定 Moby 54cd494 的 HostConfig 与内嵌 Resources 字段；未知键始终脱敏。
const fields = new Set(
  (
    "Binds ContainerIDFile LogConfig NetworkMode PortBindings RestartPolicy AutoRemove VolumeDriver " +
    "VolumesFrom ConsoleSize Annotations CapAdd CapDrop CgroupnsMode Dns DnsOptions DnsSearch " +
    "ExtraHosts GroupAdd IpcMode Cgroup Links OomScoreAdj PidMode Privileged PublishAllPorts " +
    "ReadonlyRootfs SecurityOpt StorageOpt Tmpfs UTSMode UsernsMode ShmSize Sysctls Runtime Umask " +
    "Isolation Mounts MaskedPaths ReadonlyPaths Init CpuShares Memory NanoCpus CgroupParent " +
    "BlkioWeight BlkioWeightDevice BlkioDeviceReadBps BlkioDeviceWriteBps BlkioDeviceReadIOps " +
    "BlkioDeviceWriteIOps CpuPeriod CpuQuota CpuRealtimePeriod CpuRealtimeRuntime CpusetCpus " +
    "CpusetMems Devices DeviceCgroupRules DeviceRequests MemoryReservation MemorySwap " +
    "MemorySwappiness OomKillDisable PidsLimit Ulimits CpuCount CpuPercent IOMaximumIOps " +
    "IOMaximumBandwidth"
  ).split(" "),
);

const identityFormat = [
  '{"id":{{json .Id}},"name":{{json .Name}},"image":{{json .Image}},',
  '"createdAt":{{json .Created}},"project":{{json (index .Config.Labels "' + projectLabel + '")}},',
  '"creation":{{json (index .Config.Labels "' + creationLabel + '")}},',
  '"service":{{json (index .Config.Labels "com.docker.compose.service")}},',
  '"networkMode":{{json .HostConfig.NetworkMode}},"restartCount":{{json .RestartCount}},',
  '"status":{{json .State.Status}},"running":{{json .State.Running}},',
  '"paused":{{json .State.Paused}},"restarting":{{json .State.Restarting}},',
  '"dead":{{json .State.Dead}},"oomKilled":{{json .State.OOMKilled}},',
  '"error":{{json .State.Error}},"exitCode":{{json .State.ExitCode}},',
  '"pid":{{json .State.Pid}},"startedAt":{{json .State.StartedAt}},',
  '"finishedAt":{{json .State.FinishedAt}}}',
].join("");
const hostFormat = identityFormat.slice(0, -1) + ',"hostConfig":{{json .HostConfig}}}';
const networkFormat = [
  '{"id":{{json .Id}},"name":{{json .Name}},"driver":{{json .Driver}},',
  '"scope":{{json .Scope}},"internal":{{json .Internal}},"members":{{json .Containers}},',
  '"project":{{json (index .Labels "' + projectLabel + '")}},',
  '"creation":{{json (index .Labels "' + creationLabel + '")}}}',
].join("");
const volumeFormat = [
  '{"name":{{json .Name}},"createdAt":{{json .CreatedAt}},"driver":{{json .Driver}},',
  '"scope":{{json .Scope}},"options":{{json .Options}},',
  '"project":{{json (index .Labels "' + projectLabel + '")}},',
  '"creation":{{json (index .Labels "' + creationLabel + '")}}}',
].join("");

class ObservationError extends Error {}

/** @typedef {Record<string, unknown>} Projection 私有目录投影。 */
/** @typedef {(args: string[], showOutput: boolean, timeout: number) => {status: number | null, stdout: string, error?: unknown}} DockerRun 已核验的本机查询端口。 */
/** @param {unknown} condition 固定证据约束。 @param {string} message 固定脱敏说明。 */
function requireMatch(condition, message) {
  if (!condition) throw new ObservationError(message);
}

/** @param {unknown} value 私有输入。 @returns {Projection} 对象投影。 */
function object(value) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new ObservationError("E-296 目录对象形态无效");
  }
  return Object.fromEntries(Object.entries(value));
}

/** @param {unknown} value 待核验时间。 */
function timestamp(value) {
  return (
    typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?(?:Z|[+-]\d{2}:\d{2})$/u.test(value) &&
    Number.isFinite(Date.parse(value)) &&
    Date.parse(value) > 0
  );
}

/** @param {unknown} value 待核验身份。 @returns {value is string} 是否为完整容器或网络 ID。 */
function isId(value) {
  return typeof value === "string" && idPattern.test(value);
}

/** @param {DockerRun} run 已核验端口。 @param {string[]} args 内部固定查询参数。 */
function checked(run, args) {
  try {
    const result = run(args, false, 30000);
    if (result.status === 0 && !result.error && typeof result.stdout === "string") {
      return result.stdout.trim();
    }
  } catch {
    // 不传播 Docker 原始错误、命令或返回值。
  }
  throw new ObservationError("E-296 本机只读查询失败");
}

/** @param {DockerRun} run 已核验端口。 @param {string[]} args 内部固定查询参数。 */
function json(run, args) {
  try {
    return object(JSON.parse(checked(run, args)));
  } catch {
    throw new ObservationError("E-296 本机只读目录不可用");
  }
}

/** @param {DockerRun} run 已核验端口。 @param {string} kind 固定资源类别。 @param {string} target 固定名称或完整 ID。 @param {string} format 固定投影。 */
function inspect(run, kind, target, format) {
  return json(run, [kind, "inspect", "--format", format, target]);
}

/** @param {string} left 左侧字段。 @param {string} right 右侧字段。 */
function compareCodeUnits(left, right) {
  return left < right ? -1 : left > right ? 1 : 0;
}

/** @param {DockerRun} run 已核验端口。 @param {string} kind 固定资源类别。 @param {string} filter 固定名册过滤器。 @param {string[]} expected 预期身份集合。 */
function roster(run, kind, filter, expected) {
  const args = [kind, "ls", "--quiet"];
  if (kind === "container") args.push("--all", "--no-trunc");
  if (kind === "network") args.push("--no-trunc");
  const output = checked(run, [...args, "--filter", filter]);
  const actual = output ? output.split(/\r?\n/u) : [];
  requireMatch(
    isDeepStrictEqual(actual.sort(compareCodeUnits), [...expected].sort(compareCodeUnits)),
    "E-296 资源名册不一致",
  );
}

/** @param {Projection} item 私有容器投影。 @param {boolean} database 是否为数据库。 */
function reviewIdentity(item, database) {
  requireMatch(
    isId(item.id) &&
      item.name === "/" + (database ? databaseName : toolName) &&
      typeof item.image === "string" &&
      /^sha256:[0-9a-f]{64}$/u.test(item.image) &&
      item.project === project &&
      typeof item.creation === "string" &&
      creationPattern.test(item.creation) &&
      item.service === (database ? "postgres" : "native-tool") &&
      item.status === (database ? "running" : "exited") &&
      item.running === database &&
      item.paused === false &&
      item.restarting === false &&
      item.dead === false &&
      item.oomKilled === false &&
      item.error === "" &&
      item.restartCount === 0 &&
      item.exitCode === (database ? 0 : 1) &&
      typeof item.pid === "number" &&
      Number.isSafeInteger(item.pid) &&
      (database ? item.pid > 0 : item.pid === 0) &&
      timestamp(item.createdAt) &&
      timestamp(item.startedAt) &&
      (database ? item.finishedAt === "0001-01-01T00:00:00Z" : timestamp(item.finishedAt)),
    "E-296 固定容器身份或生命周期不一致",
  );
}

/** @param {DockerRun} run 已核验端口。 */
function readSite(run) {
  const server = json(run, ["version", "--format", "{{json .Server}}"]);
  const engine = {
    version: server.Version,
    apiVersion: server.ApiVersion,
    gitCommit: server.GitCommit,
  };
  requireMatch(
    typeof engine.version === "string" &&
      /^\d+\.\d+\.\d+(?:[-+][a-zA-Z0-9.-]+)?$/u.test(engine.version) &&
      typeof engine.apiVersion === "string" &&
      /^\d+\.\d+$/u.test(engine.apiVersion) &&
      typeof engine.gitCommit === "string" &&
      /^[0-9a-f]{7,40}$/u.test(engine.gitCommit) &&
      server.Os === "linux" &&
      server.Arch === "amd64",
    "E-296 本机引擎身份无效",
  );
  const database = inspect(run, "container", databaseName, identityFormat);
  const tool = inspect(run, "container", toolName, identityFormat);
  reviewIdentity(database, true);
  reviewIdentity(tool, false);
  const network = inspect(run, "network", networkName, networkFormat);
  const volume = inspect(run, "volume", volumeName, volumeFormat);
  const { id: databaseId, creation } = database;
  const { id: toolId } = tool;
  const { id: networkId } = network;
  if (!isId(databaseId) || !isId(toolId) || !isId(networkId) || typeof creation !== "string") {
    throw new ObservationError("E-296 资源完整身份无效");
  }
  requireMatch(
    new Set([databaseId, toolId, networkId]).size === 3 &&
      tool.creation === creation &&
      network.creation === creation &&
      volume.creation === creation &&
      tool.networkMode === "container:" + databaseId &&
      network.name === networkName &&
      network.project === project &&
      network.driver === "bridge" &&
      network.scope === "local" &&
      network.internal === true &&
      isDeepStrictEqual(Object.keys(object(network.members)), [databaseId]) &&
      object(object(network.members)[databaseId]).Name === databaseName &&
      volume.name === volumeName &&
      volume.project === project &&
      volume.driver === "local" &&
      volume.scope === "local" &&
      timestamp(volume.createdAt) &&
      (volume.options === null || Object.keys(object(volume.options)).length === 0),
    "E-296 共享网络、创建标签或专用卷不一致",
  );
  const containers = [databaseId, toolId];
  for (const label of [
    "label=" + projectLabel + "=" + project,
    "label=" + creationLabel + "=" + creation,
  ]) {
    roster(run, "container", label, containers);
    roster(run, "network", label, [networkId]);
    roster(run, "volume", label, [volumeName]);
  }
  roster(run, "container", "name=" + databaseName, [databaseId]);
  roster(run, "container", "name=" + toolName, [toolId]);
  roster(run, "network", "name=" + networkName, [networkId]);
  roster(run, "volume", "name=" + volumeName, [volumeName]);
  roster(run, "container", "volume=" + volumeName, [databaseId]);
  return { engine, database, tool, network, volume, creationId: creation, toolId };
}

/** @param {unknown} value 原始 Ulimits。 @returns {Projection[] | null} 仅严格三字段且名称唯一时返回规范集合。 */
function normalizedUlimits(value) {
  if (!Array.isArray(value)) return null;
  const names = new Set();
  /** @type {Projection[]} 规范化后的资源限制集合。 */
  const result = [];
  for (const entry of value) {
    if (entry === null || typeof entry !== "object" || Array.isArray(entry)) return null;
    const row = object(entry);
    if (
      Object.keys(row).length !== 3 ||
      typeof row.Name !== "string" ||
      row.Name.length === 0 ||
      !Object.hasOwn(row, "Soft") ||
      !Object.hasOwn(row, "Hard") ||
      !Number.isSafeInteger(row.Soft) ||
      !Number.isSafeInteger(row.Hard) ||
      names.has(row.Name)
    )
      return null;
    names.add(row.Name);
    result.push(row);
  }
  return result.sort((left, right) => compareCodeUnits(String(left.Name), String(right.Name)));
}

/** @param {Projection} item 私有 HostConfig。 @param {string} key 固定字段。 */
function shape(item, key) {
  if (!Object.hasOwn(item, key)) return "missing";
  const value = item[key];
  if (value === null) return "null";
  if (Array.isArray(value)) return "array:" + value.length;
  if (typeof value === "object") return "object:" + Object.keys(object(value)).length;
  if (typeof value === "string") return value.length === 0 ? "string:empty" : "string:nonempty";
  return typeof value;
}

/** @param {DockerRun} run 已核验端口；仅调用固定只读命令。 */
export function observeE296HostConfig(run) {
  const before = readSite(run);
  /** @type {Projection | undefined} 首次采样的配置基准。 */
  let baseline;
  let hostConfigDifferentReads = 0;
  let unknownChanged = false;
  let orderOnlyReads = 0;
  let otherChangedReads = 0;
  const changedFields = new Set();
  /** @type {Map<string, Set<string>>} 固定字段的观测形态集合。 */
  const shapes = new Map();
  for (const field of fields) shapes.set(field, new Set());
  for (let index = 0; index < reads; index++) {
    const { hostConfig, ...identity } = inspect(run, "container", before.toolId, hostFormat);
    requireMatch(isDeepStrictEqual(identity, before.tool), "E-296 采样期间工具身份或生命周期漂移");
    const current = object(hostConfig);
    requireMatch(current.NetworkMode === before.tool.networkMode, "E-296 采样期间共享网络漂移");
    for (const [field, observed] of shapes) observed.add(shape(current, field));
    if (baseline === undefined) {
      baseline = current;
      continue;
    }
    if (isDeepStrictEqual(baseline, current)) continue;
    hostConfigDifferentReads++;
    const first = baseline;
    const changed = [...new Set([...Object.keys(first), ...Object.keys(current)])].filter(
      (key) =>
        Object.hasOwn(first, key) !== Object.hasOwn(current, key) ||
        !isDeepStrictEqual(first[key], current[key]),
    );
    for (const key of changed) {
      if (fields.has(key)) changedFields.add(key);
      else unknownChanged = true;
    }
    if (changed.includes("Ulimits")) {
      const left = normalizedUlimits(baseline.Ulimits);
      const right = normalizedUlimits(current.Ulimits);
      if (left !== null && right !== null && isDeepStrictEqual(left, right)) {
        orderOnlyReads++;
      } else otherChangedReads++;
    }
  }
  requireMatch(isDeepStrictEqual(before, readSite(run)), "E-296 采样前后引擎或现场身份漂移");
  return {
    status: "GATEWAY_TRUST_E296_HOSTCONFIG_OBSERVED",
    creationId: before.creationId,
    engine: before.engine,
    database: {
      id: before.database.id,
      image: before.database.image,
      pid: before.database.pid,
      startedAt: before.database.startedAt,
    },
    tool: {
      id: before.tool.id,
      image: before.tool.image,
      startedAt: before.tool.startedAt,
      finishedAt: before.tool.finishedAt,
      exitCode: before.tool.exitCode,
    },
    network: { id: before.network.id },
    volume: { createdAt: before.volume.createdAt },
    reads,
    hostConfigDifferentReads,
    changedFields: [...changedFields].sort(compareCodeUnits),
    unknownChanged,
    onlyUlimitOrderDifference:
      hostConfigDifferentReads > 0 &&
      orderOnlyReads === hostConfigDifferentReads &&
      changedFields.size === 1 &&
      changedFields.has("Ulimits") &&
      !unknownChanged,
    ulimits: { orderOnlyReads, otherChangedReads },
    fieldShapes: Object.fromEntries(
      [...shapes].map(([field, values]) => [field, [...values].sort(compareCodeUnits)]),
    ),
    readOnly: true,
    resourcesCreated: false,
    resourcesRemoved: false,
    resourcesStarted: false,
    resourcesStopped: false,
    databaseAccessed: false,
    databaseWritten: false,
    baselineCatalogVerified: false,
    baselineAclVerified: false,
    databaseAdmissionPassed: false,
    planAdmitted: false,
    databaseWriteAdmitted: false,
    productionAdmitted: false,
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    requireMatch(process.argv.length === 2, "E-296 只读取证不接受额外参数");
    const { createLocalDockerRunner } = await import("./docker-opcua-lab.mjs");
    const { run } = createLocalDockerRunner();
    process.stdout.write(JSON.stringify(observeE296HostConfig(run), null, 2) + "\n");
  } catch (error) {
    const message = error instanceof ObservationError ? error.message : "E-296 本机只读取证未完成";
    process.stderr.write(message + "；保留现场，禁止自动清理或重试\n");
    process.exitCode = 1;
  }
}
