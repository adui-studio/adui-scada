import { isDeepStrictEqual } from "node:util";

export const gatewayTrustNativeProbeCommand = Object.freeze({
  executable: "/usr/local/bin/node",
  script: "/workspace/native-entry.mjs",
});
const never = "0001-01-01T00:00:00Z";
const failure = "可信采集固定工具生命周期证据不一致";

/** @typedef {"created" | "running" | "exited"} Phase 固定工具生命周期。 */
/** @param {unknown} value 待核验对象。 @returns {Record<string, unknown>} 对象投影。 */
function object(value) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) throw new Error(failure);
  return Object.fromEntries(Object.entries(value));
}

/** @param {unknown} condition 固定证据约束。 */
function requireMatch(condition) {
  if (!condition) throw new Error(failure);
}

/** @param {unknown} value Docker UTC 时间。 @returns {value is string} 有效的非零启动或结束时间。 */
function timestamp(value) {
  return (
    typeof value === "string" &&
    value !== never &&
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?Z$/u.test(value) &&
    Number.isFinite(Date.parse(value))
  );
}

/** @param {string} value 已核验的 UTC 时间。 @returns {string} 九位小数的可排序时间。 */
function orderedTimestamp(value) {
  const [seconds, fraction = ""] = value.slice(0, -1).split(".");
  return seconds + "." + fraction.padEnd(9, "0");
}

/**
 * 核对固定执行命令及单次附着的容器配置，独立于镜像默认入口。
 * 仅审核宿主快照；不证明真实进程、内核隔离或操作授权。
 * @param {unknown} raw 原工具容器检查对象。
 * @param {Phase} phase 当前预期生命周期。
 */
export function reviewGatewayTrustNativeProbeLifecycle(raw, phase) {
  reviewLifecycle(raw, phase, 0);
}

/**
 * 仅用于已明确独立授权处置的失败探针，不产生正常退出或运行准入。
 * @param {unknown} raw 原工具容器检查对象。
 */
export function reviewGatewayTrustNativeFailedProbeLifecycle(raw) {
  reviewLifecycle(raw, "exited", 1);
}

/** @param {unknown} raw 原工具容器检查对象。 @param {Phase} phase 固定生命周期。 @param {0 | 1} exitCode 固定预期退出码。 */
function reviewLifecycle(raw, phase, exitCode) {
  const item = object(raw);
  const config = object(item.Config);
  const state = object(item.State);
  const { executable, script } = gatewayTrustNativeProbeCommand;
  requireMatch(["created", "running", "exited"].includes(phase));
  requireMatch(
    item.Path === executable &&
      isDeepStrictEqual(item.Args, [script]) &&
      isDeepStrictEqual(config.Entrypoint, [executable]) &&
      isDeepStrictEqual(config.Cmd, [script]) &&
      config.OpenStdin === true &&
      config.StdinOnce === true &&
      config.Tty === false &&
      config.AttachStdin === true &&
      config.AttachStdout === true &&
      config.AttachStderr === true,
  );
  requireMatch(
    state.Status === phase &&
      state.Running === (phase === "running") &&
      state.Paused === false &&
      state.Restarting === false &&
      state.Dead === false &&
      state.OOMKilled === false &&
      state.Error === "" &&
      state.ExitCode === exitCode &&
      item.RestartCount === 0,
  );
  if (phase === "created") {
    requireMatch(state.Pid === 0 && state.StartedAt === never && state.FinishedAt === never);
  } else if (phase === "running") {
    requireMatch(
      typeof state.Pid === "number" &&
        Number.isSafeInteger(state.Pid) &&
        state.Pid > 0 &&
        timestamp(state.StartedAt) &&
        state.FinishedAt === never,
    );
  } else {
    requireMatch(
      state.Pid === 0 &&
        timestamp(state.StartedAt) &&
        timestamp(state.FinishedAt) &&
        orderedTimestamp(String(state.FinishedAt)) >= orderedTimestamp(String(state.StartedAt)),
    );
  }
}

/** @param {Record<string, unknown>} value 已审核对象。 @param {string[]} fields 允许的固定变化字段。 */
function omit(value, fields) {
  return Object.fromEntries(Object.entries(value).filter(([key]) => !fields.includes(key)));
}

const sharedPathFields = ["HostnamePath", "HostsPath", "ResolvConfPath"];

/**
 * 仅规范化 Docker 共享网络启动时继承的五个字段；值必须来自同一数据库代次。
 * 创建态只接受空值、默认自身主机名或已经继承的值，运行与退出态必须精确匹配。
 * @param {Record<string, unknown>} tool 已审核工具投影。
 * @param {Record<string, unknown>} container 已审核数据库投影。
 * @param {Phase} phase 当前工具状态。
 * @param {unknown} rawNetwork 本次固定数据库网络派生字段投影。
 */
function sharedNetwork(tool, container, phase, rawNetwork) {
  const network = object(rawNetwork);
  const config = object(tool.Config);
  requireMatch(
    typeof container.id === "string" &&
      /^[0-9a-f]{64}$/u.test(container.id) &&
      typeof tool.Id === "string" &&
      /^[0-9a-f]{64}$/u.test(tool.Id) &&
      tool.Id !== container.id &&
      network.Id === container.id &&
      network.StartedAt === container.startedAt &&
      object(tool.HostConfig).NetworkMode === "container:" + container.id &&
      typeof network.Hostname === "string" &&
      network.Hostname.length > 0 &&
      typeof network.Domainname === "string",
  );
  for (const field of ["Hostname", "Domainname"]) {
    const value = config[field];
    requireMatch(
      typeof value === "string" &&
        (value === network[field] ||
          (phase === "created" &&
            (value === "" || (field === "Hostname" && value === String(tool.Id).slice(0, 12))))),
    );
  }
  for (const field of sharedPathFields) {
    const value = tool[field];
    const expected = network[field];
    requireMatch(
      typeof expected === "string" &&
        expected.startsWith("/") &&
        typeof value === "string" &&
        (value === expected || (phase === "created" && value === "")),
    );
  }
  return {
    ...omit(tool, sharedPathFields),
    Config: omit(config, ["Hostname", "Domainname"]),
  };
}

/** @param {unknown} raw 已独立严格审核的双容器快照。 @param {Phase} phase 当前预期工具状态。 @param {unknown} network 同代次数据库网络派生字段。 */
function stable(raw, phase, network) {
  const snapshot = object(raw);
  const tool = object(snapshot.tool);
  const state = object(tool.State);
  const proof = object(snapshot.proof);
  const db = object(snapshot.db);
  const container = object(db.container);
  requireMatch(
    container.status === "running" &&
      container.running === true &&
      container.paused === false &&
      container.restarting === false &&
      container.dead === false &&
      container.restartCount === 0 &&
      timestamp(container.startedAt) &&
      proof.startupAdmitted === false &&
      proof.actualToolIsolationVerified === false,
  );
  reviewGatewayTrustNativeProbeLifecycle(tool, phase);
  if (phase !== "created")
    requireMatch(
      orderedTimestamp(String(state.StartedAt)) >= orderedTimestamp(String(container.startedAt)),
    );
  requireMatch(
    Array.isArray(tool.Mounts) &&
      tool.Mounts.length <= 1 &&
      tool.Mounts.every((rawMount) => {
        const mount = object(rawMount);
        return (
          mount.Type === "tmpfs" &&
          mount.Destination === "/tmp" &&
          mount.RW === true &&
          !mount.Source
        );
      }),
  );
  // 仅允许已核验的共享网络派生字段、生命周期及固定内存挂载展示变化。
  return {
    ...snapshot,
    tool: {
      ...omit(sharedNetwork(tool, container, phase, network), ["State", "Mounts"]),
      State: omit(state, ["Status", "Running", "Pid", "StartedAt", "FinishedAt"]),
    },
    proof: omit(proof, ["status"]),
  };
}

/**
 * 比较已经分别通过宿主审核的数据库交接、双运行或工具退出快照。
 * 不允许数据库状态、启动时刻、网络、名册、其他配置或持久挂载变化。
 * @param {unknown} before 已审核前置快照。
 * @param {unknown} after 已审核后置快照。
 * @param {"running" | "exited"} next 工具唯一允许的下一状态。
 * @param {unknown} network 经同进程反复核验的数据库网络派生字段。
 */
export function reviewGatewayTrustNativeProbeTransition(before, after, next, network) {
  requireMatch(next === "running" || next === "exited");
  requireMatch(
    isDeepStrictEqual(
      stable(before, next === "running" ? "created" : "running", network),
      stable(after, next, network),
    ),
  );
  if (next === "exited") {
    const previous = object(object(object(before).tool).State);
    const current = object(object(object(after).tool).State);
    requireMatch(previous.StartedAt === current.StartedAt);
  }
}
