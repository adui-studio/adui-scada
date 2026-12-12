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
      state.ExitCode === 0 &&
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

/** @param {unknown} raw 已独立严格审核的双容器快照。 @param {Phase} phase 当前预期工具状态。 */
function stable(raw, phase) {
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
  // 只有生命周期字段和固定内存挂载的展示可变化；其余宿主证据严格比较。
  return {
    ...snapshot,
    tool: {
      ...omit(tool, ["State", "Mounts"]),
      State: omit(state, ["Status", "Running", "Pid", "StartedAt", "FinishedAt"]),
    },
    proof: omit(proof, ["status"]),
  };
}

/**
 * 比较已经分别通过宿主审核的数据库交接、双运行或工具退出快照。
 * 不允许数据库状态、启动时刻、网络、名册、配置或持久挂载变化。
 * @param {unknown} before 已审核前置快照。
 * @param {unknown} after 已审核后置快照。
 * @param {"running" | "exited"} next 工具唯一允许的下一状态。
 */
export function reviewGatewayTrustNativeProbeTransition(before, after, next) {
  requireMatch(next === "running" || next === "exited");
  requireMatch(
    isDeepStrictEqual(
      stable(before, next === "running" ? "created" : "running"),
      stable(after, next),
    ),
  );
  if (next === "exited") {
    const previous = object(object(object(before).tool).State);
    const current = object(object(object(after).tool).State);
    requireMatch(previous.StartedAt === current.StartedAt);
  }
}
