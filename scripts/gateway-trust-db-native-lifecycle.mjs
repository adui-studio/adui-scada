import { performance } from "node:perf_hooks";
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

const phaseLabels = Object.freeze({ created: "创建态", running: "运行态", exited: "退出态" });
const constraintFields = Object.freeze([
  "投影结构",
  "数据库状态及准入",
  "工具生命周期",
  "HostConfig.OomKillDisable",
  "工具时间顺序",
  "固定内存挂载",
  "共享网络身份",
  "Config.Hostname",
  "Config.Domainname",
  "HostnamePath",
  "HostsPath",
  "ResolvConfPath",
]);

// 仅允许固定路径；动态键、秘密、实际值及外部异常文本均不进入报告。
const comparisonPaths = Object.freeze([
  "db.container.ports",
  "db.container.networks",
  "db.container.bindings",
  "db.container.mounts",
  "db.container",
  "db.network.members",
  "db.network",
  "db.volume",
  "db.image",
  "db",
  "roster",
  "tool.NetworkSettings.Ports",
  "tool.NetworkSettings.Networks",
  "tool.NetworkSettings.SandboxID",
  "tool.NetworkSettings.SandboxKey",
  "tool.NetworkSettings",
  "tool.HostConfig.NetworkMode",
  "tool.HostConfig.PortBindings",
  "tool.HostConfig.ReadonlyRootfs",
  "tool.HostConfig.SecurityOpt",
  "tool.HostConfig.CapDrop",
  "tool.HostConfig.OomKillDisable",
  "tool.HostConfig",
  "tool.Config.Env",
  "tool.Config.Labels",
  "tool.Config",
  "tool.State.Health",
  "tool.State",
  "tool.GraphDriver.Data",
  "tool.GraphDriver",
  "tool.Storage",
  "tool.ExecIDs",
  "tool.AppArmorProfile",
  "tool.MountLabel",
  "tool.ProcessLabel",
  "tool.ShmPath",
  "tool.LogPath",
  "tool",
  "proof",
]);
const emptyShapes = Object.freeze(["null", "空字符串", "空数组", "空对象"]);
const comparisonKinds = Object.freeze([
  "存在性不同",
  "类型不同",
  "值不同",
  ...emptyShapes.flatMap((before) =>
    emptyShapes
      .filter((after) => before !== after)
      .map((after) => "空值形态不同（" + before + "→" + after + "）"),
  ),
]);
const transitionDiagnostics = new Set([
  "过渡顺序不一致",
  "工具启动代次变化",
  "深比较：其他投影字段不同",
  ...Object.values(phaseLabels).flatMap((phase) =>
    constraintFields.map((field) => phase + "约束：" + field),
  ),
  ...comparisonPaths.flatMap((path) =>
    comparisonKinds.map((kind) => "深比较：" + path + "，" + kind),
  ),
]);

/** @type {WeakMap<object, string>} 仅本模块签发的固定过渡拒绝诊断。 */
const transitionFailures = new WeakMap();

/** @param {unknown} value 待核验的固定诊断标签。 @returns {value is string} 是否属于固定词表。 */
export function isGatewayTrustNativeProbeTransitionDiagnostic(value) {
  if (typeof value !== "string" || value.length > 4096) return false;
  const labels = value.split("；");
  return (
    labels.length <= comparisonPaths.length + 1 &&
    new Set(labels).size === labels.length &&
    labels.every((label) => transitionDiagnostics.has(label)) &&
    (labels.length === 1 || labels.every((label) => label.startsWith("深比较：")))
  );
}

/** @param {unknown} error 原拒绝对象，不接受外部自报诊断。 */
export function classifyGatewayTrustNativeProbeTransitionFailure(error) {
  return error !== null && typeof error === "object" ? transitionFailures.get(error) : undefined;
}

/** @param {string} diagnostic 固定脱敏标签。 @returns {never} 始终拒绝。 */
function rejectTransition(diagnostic) {
  const error = new Error(failure);
  if (isGatewayTrustNativeProbeTransitionDiagnostic(diagnostic))
    transitionFailures.set(error, diagnostic);
  throw error;
}

/** @param {unknown} root 已核验规范化投影。 @param {string} path 固定白名单路径。 */
function readComparisonPath(root, path) {
  let value = root;
  for (const key of path.split(".")) {
    if (value === null || typeof value !== "object") return { present: false, value: undefined };
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (!descriptor) return { present: false, value: undefined };
    value = descriptor.value;
  }
  return { present: true, value };
}

/** @param {unknown} value 仅分类空值表示，不输出原值。 */
function emptyShape(value) {
  if (value === null) return "null";
  if (value === "") return "空字符串";
  if (Array.isArray(value)) return value.length === 0 ? "空数组" : undefined;
  if (typeof value === "object" && Object.keys(value).length === 0) return "空对象";
  return undefined;
}

/** @param {ReturnType<typeof readComparisonPath>} a 前置字段。 @param {ReturnType<typeof readComparisonPath>} b 后置字段。 */
function comparisonKind(a, b) {
  if (a.present !== b.present) return "存在性不同";
  const left = emptyShape(a.value);
  const right = emptyShape(b.value);
  if (left !== undefined && right !== undefined && left !== right)
    return "空值形态不同（" + left + "→" + right + "）";
  if (
    typeof a.value !== typeof b.value ||
    (a.value === null) !== (b.value === null) ||
    Array.isArray(a.value) !== Array.isArray(b.value)
  )
    return "类型不同";
  return "值不同";
}

/** @param {string} path 固定父路径，空字符串表示根。 */
function directComparisonChildren(path) {
  const prefix = path === "" ? "" : path + ".";
  return comparisonPaths
    .filter((candidate) => candidate.startsWith(prefix))
    .map((candidate) => candidate.slice(prefix.length))
    .filter((candidate) => candidate !== "" && !candidate.includes("."));
}

/** @param {unknown} value 比较投影中的非数组对象。 */
function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** @param {unknown} before 规范化前置投影。 @param {unknown} after 规范化后置投影。 @returns {never} 完整比较失败后报告全部固定差异及未列出字段的固定父级。 */
function rejectComparison(before, after) {
  /** @type {string[]} 固定差异词表，数量由白名单路径限制。 */
  const labels = [];
  for (const path of comparisonPaths) {
    const a = readComparisonPath(before, path);
    const b = readComparisonPath(after, path);
    if (isDeepStrictEqual(a, b)) continue;
    const children = directComparisonChildren(path);
    // 已由子路径报告的变化不重复输出父级；未知子键仍由固定父级报告。
    if (
      children.length > 0 &&
      isRecord(a.value) &&
      isRecord(b.value) &&
      isDeepStrictEqual(omit(object(a.value), children), omit(object(b.value), children))
    )
      continue;
    labels.push("深比较：" + path + "，" + comparisonKind(a, b));
  }
  const roots = directComparisonChildren("");
  if (
    labels.length === 0 ||
    !isDeepStrictEqual(omit(object(before), roots), omit(object(after), roots))
  )
    labels.push("深比较：其他投影字段不同");
  rejectTransition(labels.join("；"));
}

/** @typedef {(args: string[], showOutput: boolean, timeout: number) => {status: number | null, stdout: string, error?: unknown}} OomReadPort 固定本机只读端口。 */
/** @type {WeakMap<object, OomReadPort>} 仅保存本模块签发的同进程能力证据与原端口。 */
const oomCapabilityReads = new WeakMap();

/**
 * 仅识别 E-296 已实机复现的固定引擎能力，不签发任何运行许可。
 * 每次独立只读查询；失败或其他版本返回无证据，不允许兼容转换。
 * @param {OomReadPort} run 同一固定本机端口。
 * @param {string} toolId 本次已审核工具完整 ID。
 * @param {number} [deadline] 原运行态观察的绝对单调时间预算。
 */
export function captureGatewayTrustNativeOomCapability(run, toolId, deadline) {
  if (!/^[0-9a-f]{64}$/u.test(toolId)) return undefined;
  /** @param {string[]} args 内部固定只读参数。 */
  function read(args) {
    const timeout =
      deadline === undefined ? 30000 : Math.min(30000, Math.floor(deadline - performance.now()));
    requireMatch(Number.isFinite(timeout) && timeout > 0);
    const result = run(args, false, timeout);
    requireMatch(
      result?.status === 0 &&
        !result.error &&
        typeof result.stdout === "string" &&
        (deadline === undefined || performance.now() < deadline),
    );
    return object(JSON.parse(result.stdout));
  }
  try {
    const server = read(["version", "--format", "{{json .Server}}"]);
    const info = read([
      "info",
      "--format",
      '{"cgroupVersion":{{json .CgroupVersion}},"oomKillDisableSupported":{{json .OomKillDisable}}}',
    ]);
    requireMatch(
      server.Version === "29.10.1" &&
        server.ApiVersion === "1.57" &&
        server.GitCommit === "54cd494" &&
        server.Os === "linux" &&
        server.Arch === "amd64" &&
        info.cgroupVersion === "2" &&
        info.oomKillDisableSupported === false,
    );
    const evidence = Object.freeze({ toolId });
    oomCapabilityReads.set(evidence, run);
    return evidence;
  } catch {
    // 不传播查询原值或异常；未取证时保留原严格比较。
    return undefined;
  }
}

/** @param {unknown} before 启动前能力证据。 @param {unknown} after 运行态能力证据。 @param {unknown} toolId 已审核工具完整 ID。 */
function sameOomCapability(before, after, toolId) {
  if (
    before === null ||
    typeof before !== "object" ||
    after === null ||
    typeof after !== "object" ||
    before === after
  )
    return false;
  const run = oomCapabilityReads.get(before);
  return (
    run !== undefined &&
    oomCapabilityReads.get(after) === run &&
    readComparisonPath(before, "toolId").value === toolId &&
    readComparisonPath(after, "toolId").value === toolId
  );
}

/**
 * 仅规范化 Docker 共享网络启动时继承的五个字段；值必须来自同一数据库代次。
 * 创建态只接受空值、默认自身主机名或已经继承的值，运行与退出态必须精确匹配。
 * @param {Record<string, unknown>} tool 已审核工具投影。
 * @param {Record<string, unknown>} container 已审核数据库投影。
 * @param {Phase} phase 当前工具状态。
 * @param {unknown} rawNetwork 本次固定数据库网络派生字段投影。
 * @param {(field: string) => void} mark 固定约束定位。
 */
function sharedNetwork(tool, container, phase, rawNetwork, mark) {
  mark("共享网络身份");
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
    mark("Config." + field);
    const value = config[field];
    requireMatch(
      typeof value === "string" &&
        (value === network[field] ||
          (phase === "created" &&
            (value === "" || (field === "Hostname" && value === String(tool.Id).slice(0, 12))))),
    );
  }
  for (const field of sharedPathFields) {
    mark(field);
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

/** @param {unknown} raw 已独立严格审核的双容器快照。 @param {Phase} phase 当前预期工具状态。 @param {unknown} network 同代次数据库网络派生字段。 @param {(field: string) => void} mark 固定约束定位。 */
function stable(raw, phase, network, mark) {
  mark("投影结构");
  const snapshot = object(raw);
  const tool = object(snapshot.tool);
  const state = object(tool.State);
  const proof = object(snapshot.proof);
  const db = object(snapshot.db);
  const container = object(db.container);
  mark("数据库状态及准入");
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
  mark("工具生命周期");
  reviewGatewayTrustNativeProbeLifecycle(tool, phase);
  mark("HostConfig.OomKillDisable");
  const oom = readComparisonPath(tool, "HostConfig.OomKillDisable");
  requireMatch(oom.present && (oom.value === false || oom.value === null));
  mark("工具时间顺序");
  if (phase !== "created")
    requireMatch(
      orderedTimestamp(String(state.StartedAt)) >= orderedTimestamp(String(container.startedAt)),
    );
  mark("固定内存挂载");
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
      ...omit(sharedNetwork(tool, container, phase, network, mark), ["State", "Mounts"]),
      State: omit(state, ["Status", "Running", "Pid", "StartedAt", "FinishedAt"]),
    },
    proof: omit(proof, ["status"]),
  };
}

/** @param {unknown} raw 已审核快照。 @param {Phase} phase 固定生命周期。 @param {unknown} network 同代次共享网络来源。 */
function stableWithDiagnostic(raw, phase, network) {
  let field = "投影结构";
  try {
    return stable(raw, phase, network, (value) => {
      field = value;
    });
  } catch {
    rejectTransition(phaseLabels[phase] + "约束：" + field);
  }
}

/**
 * 比较已经分别通过宿主审核的数据库交接、双运行或工具退出快照。
 * 不允许数据库状态、启动时刻、网络、名册、其他配置或持久挂载变化。
 * @param {unknown} before 已审核前置快照。
 * @param {unknown} after 已审核后置快照。
 * @param {"running" | "exited"} next 工具唯一允许的下一状态。
 * @param {unknown} network 经同进程反复核验的数据库网络派生字段。
 * @param {unknown} [oomBefore] 本次启动前固定引擎能力证据。
 * @param {unknown} [oomAfter] 本次运行态固定引擎能力证据。
 */
export function reviewGatewayTrustNativeProbeTransition(
  before,
  after,
  next,
  network,
  oomBefore,
  oomAfter,
) {
  if (next !== "running" && next !== "exited") rejectTransition("过渡顺序不一致");
  const previousStable = stableWithDiagnostic(
    before,
    next === "running" ? "created" : "running",
    network,
  );
  const currentStable = stableWithDiagnostic(after, next, network);
  const oomPath = "tool.HostConfig.OomKillDisable";
  const toolId = readComparisonPath(previousStable, "tool.Id").value;
  const compatibleOom =
    next === "running" &&
    readComparisonPath(currentStable, "tool.Id").value === toolId &&
    readComparisonPath(previousStable, oomPath).value === false &&
    readComparisonPath(currentStable, oomPath).value === null &&
    sameOomCapability(oomBefore, oomAfter, toolId);
  // 仅在比较副本中单向规范已实证字段，不修改原快照或指纹。
  const comparableBefore = compatibleOom
    ? {
        ...previousStable,
        tool: {
          ...previousStable.tool,
          HostConfig: {
            ...object(object(previousStable.tool).HostConfig),
            OomKillDisable: null,
          },
        },
      }
    : previousStable;
  if (!isDeepStrictEqual(comparableBefore, currentStable))
    rejectComparison(comparableBefore, currentStable);
  if (next === "exited") {
    const previous = object(object(object(before).tool).State);
    const current = object(object(object(after).tool).State);
    if (previous.StartedAt !== current.StartedAt) rejectTransition("工具启动代次变化");
  }
}
