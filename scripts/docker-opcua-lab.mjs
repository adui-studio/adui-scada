import { spawn, spawnSync } from "node:child_process";
import process from "node:process";
import { basename, dirname, isAbsolute, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const PROJECT = "adui-scada-opcua-lab";
const COMPOSE_ARGS = Object.freeze([
  "compose",
  "--project-name",
  PROJECT,
  "--env-file",
  "deploy/docker/opcua-lab.env",
  "--file",
  "deploy/docker/compose.opcua-lab.yaml",
]);
const CLEANUP_CONFIRMATION = "--confirm-cleanup-opcua-lab";
const LOCAL_DOCKER_ENDPOINTS = Object.freeze([
  "npipe:////./pipe/dockerDesktopLinuxEngine",
  "npipe:////./pipe/docker_engine",
]);
const DOCKER_CONTEXT_LOOKUP_BLOCKED_ENV = new Set([
  "DOCKER_HOST",
  "DOCKER_TLS",
  "DOCKER_TLS_VERIFY",
  "DOCKER_CERT_PATH",
]);
const DOCKER_CONNECTION_BLOCKED_ENV = new Set([
  ...DOCKER_CONTEXT_LOOKUP_BLOCKED_ENV,
  "DOCKER_CONTEXT",
]);
const SAFE_DOCKER_ERROR_CODE = /^[A-Z0-9_]{1,40}$/u;
const EXPECTED_GATEWAY_BATCH_COUNT = 18;
const EXPECTED_GATEWAY_TAG_IDS = Object.freeze([
  "lab.gateway.level",
  "lab.gateway.running",
  "lab.gateway.status",
  "lab.gateway.unknown",
]);
const EXPECTED_LEVEL_QUALITIES = Object.freeze(["BAD", "GOOD", "UNCERTAIN"]);

class DockerLabError extends Error {
  constructor(message) {
    super(message);
    this.name = "DockerLabError";
  }
}

export function parseCommand(args) {
  const [command, ...rest] = args;
  if (!["run", "status", "logs", "down"].includes(command)) {
    throw new TypeError("OPC UA Docker 命令无效");
  }
  if (command === "down") {
    if (rest.length !== 1 || rest[0] !== CLEANUP_CONFIRMATION) {
      throw new Error("清理实验容器必须显式确认");
    }
  } else if (rest.length !== 0) {
    throw new TypeError("OPC UA Docker 命令不接受额外参数");
  }
  return command;
}

/** 按 Docker CLI 优先级解析连接选择，不在此处连接 Docker Engine。 */
export function resolveDockerConnectionSelection(env) {
  const contextName = typeof env.DOCKER_CONTEXT === "string" ? env.DOCKER_CONTEXT.trim() : "";
  if (contextName) {
    if (!/^[a-zA-Z0-9_.-]+$/u.test(contextName)) {
      throw new TypeError("Docker Context 名称无效");
    }
    return Object.freeze({ kind: "context", contextName });
  }

  const host = typeof env.DOCKER_HOST === "string" ? env.DOCKER_HOST.trim() : "";
  if (host) {
    if (!isLocalDockerEndpoint(host)) {
      throw new TypeError("DOCKER_HOST 仅允许本机 Docker Desktop Linux 命名管道");
    }
    return Object.freeze({ kind: "host", endpoint: host });
  }

  return Object.freeze({ kind: "default-context" });
}

export function isLocalDockerEndpoint(endpoint) {
  return LOCAL_DOCKER_ENDPOINTS.includes(endpoint);
}

/** Compose V5 与 V2 使用相同的 Compose Specification 和 CLI 行为。 */
export function isSupportedComposeVersion(version) {
  if (typeof version !== "string") return false;
  return /^v?(?:2|5)\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/u.test(version.trim());
}

function isCanonicalUtcTimestamp(value) {
  if (typeof value !== "string") return false;
  const timestamp = new Date(value);
  return Number.isFinite(timestamp.getTime()) && timestamp.toISOString() === value;
}

/** 按 UTF-16 码元顺序比较字符串，保持默认字典序。 */
function compareStringCodeUnits(left, right) {
  if (left < right) return -1;
  if (left > right) return 1;
  return 0;
}

/** 严格核对 Gateway 的实际 Docker 日志，不以容器退出码代替协议采样证据。 */
export function validateGatewayEvidence(output) {
  return validateGatewayEvidenceInternal(output, false);
}

/** 仅复核一至十七个实际批次，不返回完整采集成功结论。 */
export function validateGatewayReadPrefix(output) {
  return validateGatewayEvidenceInternal(output, true);
}

function validateGatewayEvidenceInternal(output, prefixOnly) {
  if (typeof output !== "string") throw new TypeError("Gateway 采样证据必须为文本");
  const records = [];
  const lines = output.split(/\r?\n/u);
  if (prefixOnly && lines.at(-1) === "") lines.pop();
  for (const line of lines) {
    if (prefixOnly && (!line.startsWith("{") || line !== line.trim()))
      throw new DockerLabError("中途读故障前缀包含未知或非紧凑记录");
    const value = line.trim();
    if (!value.startsWith("{")) continue;
    let record;
    try {
      record = JSON.parse(value);
    } catch {
      throw new DockerLabError("Gateway 日志包含无效 JSON 记录");
    }
    if (
      prefixOnly &&
      (record === null ||
        typeof record !== "object" ||
        Array.isArray(record) ||
        JSON.stringify(record) !== line ||
        Object.keys(record).length !== 3 ||
        record.mode !== "SIMULATION" ||
        record.transport !== "OPCUA" ||
        !Object.hasOwn(record, "batch") ||
        !record.batch ||
        typeof record.batch !== "object" ||
        Array.isArray(record.batch))
    )
      throw new DockerLabError("中途读故障前缀外层不符合固定契约");
    if (
      record &&
      typeof record === "object" &&
      record.mode === "SIMULATION" &&
      record.transport === "OPCUA"
    )
      records.push(record);
  }
  const batches = records.filter((record) => record.batch && typeof record.batch === "object");
  const summaries = records.filter(
    (record) => record.verification && typeof record.verification === "object",
  );
  if (prefixOnly) {
    if (
      batches.length < 1 ||
      batches.length >= EXPECTED_GATEWAY_BATCH_COUNT ||
      records.length !== batches.length ||
      summaries.length !== 0
    )
      throw new DockerLabError("中途读故障前缀必须包含一至十七批");
  } else if (
    records.length !== EXPECTED_GATEWAY_BATCH_COUNT + 1 ||
    batches.length !== EXPECTED_GATEWAY_BATCH_COUNT ||
    summaries.length !== 1
  ) {
    throw new DockerLabError("Gateway 采样证据不完整：必须完成 18 次 OPC UA 只读读取");
  }
  const sessionId = batches[0].batch.sessionId;
  if (
    typeof sessionId !== "string" ||
    !/^opcua-[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu.test(sessionId)
  ) {
    throw new DockerLabError("Gateway 采样会话标识无效");
  }
  const batchKeys = ["batchSequence", "contractVersion", "kind", "samples", "sessionId"];
  const sampleKeys = ["quality", "sourceTimestamp", "tagId", "value"];
  const summaryKeys = ["levelQualities", "readCount", "sampleCount", "status"];
  const lastTimes = new Map();
  const levelQualities = new Set();
  let sampleCount = 0;
  for (const [index, record] of batches.entries()) {
    const batch = record.batch;
    if (
      Object.keys(batch).sort(compareStringCodeUnits).join("|") !== batchKeys.join("|") ||
      batch.contractVersion !== 1 ||
      batch.sessionId !== sessionId ||
      batch.batchSequence !== index + 1 ||
      batch.kind !== (index === 0 ? "snapshot" : "delta") ||
      !Array.isArray(batch.samples) ||
      batch.samples.length !== EXPECTED_GATEWAY_TAG_IDS.length
    ) {
      throw new DockerLabError("Gateway 采样批次契约不完整或序列异常");
    }
    for (const [sampleIndex, sample] of batch.samples.entries()) {
      if (
        !sample ||
        typeof sample !== "object" ||
        Object.keys(sample).sort(compareStringCodeUnits).join("|") !== sampleKeys.join("|") ||
        sample.tagId !== EXPECTED_GATEWAY_TAG_IDS[sampleIndex] ||
        !["GOOD", "UNCERTAIN", "BAD"].includes(sample.quality)
      ) {
        throw new DockerLabError("Gateway 采样 Tag 或质量状态不符合固定白名单");
      }
      if (sample.quality === "BAD") {
        if (sample.value !== null || sample.sourceTimestamp !== null)
          throw new DockerLabError("BAD 样本必须使用 null 值且不携带源时间");
      } else {
        if (sample.value === null || !isCanonicalUtcTimestamp(sample.sourceTimestamp))
          throw new DockerLabError("GOOD/UNCERTAIN 样本必须保留有效值和规范 UTC 源时间");
        const timestamp = Date.parse(sample.sourceTimestamp);
        const previous = lastTimes.get(sample.tagId);
        if (previous !== undefined && timestamp <= previous)
          throw new DockerLabError("Gateway 设备源时间未随连续采样递增");
        lastTimes.set(sample.tagId, timestamp);
      }
      if (sampleIndex === 0) {
        if (sample.quality !== "BAD" && typeof sample.value !== "number")
          throw new DockerLabError("液位样本类型不符合数值 Tag 契约");
        levelQualities.add(sample.quality);
      } else if (
        sampleIndex === 1 &&
        (sample.quality !== "GOOD" || typeof sample.value !== "boolean")
      ) {
        throw new DockerLabError("运行状态样本不符合布尔 GOOD 契约");
      } else if (
        sampleIndex === 2 &&
        (sample.quality !== "GOOD" || typeof sample.value !== "string")
      ) {
        throw new DockerLabError("状态文本样本不符合文本 GOOD 契约");
      } else if (sampleIndex === 3 && sample.quality !== "BAD")
        throw new DockerLabError("未知节点样本必须保持 BAD 质量");
    }
    sampleCount += batch.samples.length;
  }
  const observed = [...levelQualities].sort(compareStringCodeUnits);
  if (prefixOnly)
    return Object.freeze({
      readCount: batches.length,
      sampleCount,
      levelQualities: Object.freeze(observed),
    });
  if (
    observed.length !== EXPECTED_LEVEL_QUALITIES.length ||
    observed.some((q, i) => q !== EXPECTED_LEVEL_QUALITIES[i])
  ) {
    throw new DockerLabError("液位样本未覆盖 GOOD、UNCERTAIN、BAD 三种质量");
  }
  const summary = summaries[0].verification;
  const reported =
    Array.isArray(summary.levelQualities) &&
    summary.levelQualities.every((quality) => typeof quality === "string")
      ? [...summary.levelQualities].sort(compareStringCodeUnits)
      : [];
  if (
    Object.keys(summary).sort(compareStringCodeUnits).join("|") !== summaryKeys.join("|") ||
    summary.status !== "PASS" ||
    summary.readCount !== EXPECTED_GATEWAY_BATCH_COUNT ||
    summary.sampleCount !== sampleCount ||
    sampleCount !== EXPECTED_GATEWAY_BATCH_COUNT * EXPECTED_GATEWAY_TAG_IDS.length ||
    reported.length !== observed.length ||
    reported.some((q, i) => q !== observed[i])
  ) {
    throw new DockerLabError("Gateway 汇总证据与实际采样记录不一致");
  }
  return Object.freeze({
    readCount: batches.length,
    sampleCount,
    levelQualities: Object.freeze(observed),
  });
}

/** 只输出固定阶段、退出码和系统错误码，不输出原始 stderr/stdout。 */
export function dockerCommandFailureMessage(stage, result) {
  const status = Number.isInteger(result.status) ? String(result.status) : "未取得";
  const errorCode =
    typeof result.error?.code === "string" && SAFE_DOCKER_ERROR_CODE.test(result.error.code)
      ? result.error.code
      : "";
  return (
    "Docker " +
    stage +
    "失败（退出码 " +
    status +
    (errorCode ? "；系统错误 " + errorCode : "") +
    "）"
  );
}

/** @param {string} value 待核验的归档路径。 */
function hasArchiveControlCharacter(value) {
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    if (code <= 0x1f || code === 0x7f) return true;
  }
  return false;
}

/** 仅固定形式的本地 CycloneDX 查询使用较大捕获容量，其他 Docker 调用保持原上限。 */
export function dockerCommandOutputLimit(args) {
  const archivePath = args[6]?.startsWith("archive://") ? args[6].slice(10) : "";
  const nativeArchive =
    isAbsolute(archivePath) &&
    !hasArchiveControlCharacter(archivePath) &&
    basename(archivePath) === "image.tar" &&
    /^adui-native-export-[a-zA-Z0-9]{6}$/u.test(basename(dirname(archivePath)));
  return args.length === 7 &&
    args[0] === "scout" &&
    args[1] === "sbom" &&
    args[2] === "--format" &&
    args[3] === "cyclonedx" &&
    args[4] === "--platform" &&
    args[5] === "linux/amd64" &&
    (/^local:\/\/sha256:[0-9a-f]{64}$/u.test(args[6]) ||
      /^local:\/\/adui-scada-lab\/sparkplug-risk:sha256-[0-9a-f]{64}$/u.test(args[6]) ||
      nativeArchive)
    ? 8 * 1024 * 1024
    : 1024 * 1024;
}

function spawnDocker(args, env, showOutput, timeout, maxBuffer = 1024 * 1024) {
  const result = spawnSync("docker", args, {
    cwd: ROOT,
    shell: false,
    windowsHide: true,
    encoding: "utf8",
    env,
    timeout,
    stdio: showOutput ? ["ignore", "inherit", "inherit"] : ["ignore", "pipe", "pipe"],
    maxBuffer,
  });
  return {
    status: result.status,
    stdout: result.stdout ?? "",
    stderr: result.stderr ?? "",
    error: result.error,
  };
}

/** 只用于读取 Docker CLI 当前 Context；保留 DOCKER_CONTEXT/DOCKER_CONFIG 选择。 */
function dockerContext(args, showOutput = false, timeout = 30000) {
  const env = Object.fromEntries(
    Object.entries(process.env).filter(
      ([key]) => !/^(SCADA_|COMPOSE_)/u.test(key) && !DOCKER_CONTEXT_LOOKUP_BLOCKED_ENV.has(key),
    ),
  );
  return spawnDocker(args, env, showOutput, timeout);
}

/** 实际操作始终使用已核验的 --host，剥离所有连接覆盖变量。 */
function docker(args, showOutput = false, timeout = 30000, maxBuffer = 1024 * 1024) {
  const env = Object.fromEntries(
    Object.entries(process.env).filter(
      ([key]) => !/^(SCADA_|COMPOSE_)/u.test(key) && !DOCKER_CONNECTION_BLOCKED_ENV.has(key),
    ),
  );
  return spawnDocker(args, env, showOutput, timeout, maxBuffer);
}

function checked(run, args, stage, showOutput = false, timeout = 30000) {
  const result = run(args, showOutput, timeout);
  if (result.status !== 0) {
    throw new DockerLabError(dockerCommandFailureMessage(stage, result));
  }
  return result.stdout.trim();
}

/** 只允许 Windows 本机 Docker Desktop Linux 引擎，最终以命名管道端点为准。 */
function requireLocalDocker() {
  if (process.platform !== "win32") {
    throw new DockerLabError("平台预检失败：OPC UA Docker 实验仅允许 Windows 本机 Docker Desktop");
  }

  let selection;
  try {
    selection = resolveDockerConnectionSelection(process.env);
  } catch (error) {
    throw new DockerLabError(error instanceof Error ? error.message : "Docker 连接选择无效");
  }

  let endpoint;
  if (selection.kind === "host") {
    endpoint = selection.endpoint;
  } else {
    const contextName =
      selection.kind === "context"
        ? selection.contextName
        : checked(dockerContext, ["context", "show"], "Context 选择查询");
    if (!/^[a-zA-Z0-9_.-]+$/u.test(contextName)) {
      throw new DockerLabError("Docker Context 名称无效");
    }
    endpoint = checked(
      dockerContext,
      ["context", "inspect", contextName, "--format", "{{.Endpoints.docker.Host}}"],
      "Context 端点查询",
    );
  }

  if (!isLocalDockerEndpoint(endpoint)) {
    throw new DockerLabError(
      "Docker 连接预检失败：当前连接不是允许的 Windows 本机 Docker Desktop Linux 命名管道",
    );
  }

  const run = (args, showOutput, timeout) =>
    docker(["--host", endpoint, ...args], showOutput, timeout, dockerCommandOutputLimit(args));

  if (checked(run, ["info", "--format", "{{.OSType}}"], "引擎类型查询") !== "linux") {
    throw new DockerLabError("Docker 引擎检查失败：必须使用 Linux 容器引擎");
  }
  const composeVersion = checked(run, ["compose", "version", "--short"], "Compose 版本查询");
  if (!isSupportedComposeVersion(composeVersion)) {
    throw new DockerLabError("Docker Compose 版本检查失败：仅支持 Docker Compose V2 或兼容的 V5");
  }
  const engineVersion = checked(
    run,
    ["version", "--format", "{{.Server.Version}}"],
    "Engine 版本查询",
  );
  // 持续管道仅供受控内部装配，同步核验与异步进程绑定同一本机命名管道。
  /** @param {string[]} args 已由调用方固定白名单核验的内部 Docker 参数。 */
  const startPiped = (args) =>
    spawn("docker", ["--host", endpoint, ...args], {
      cwd: ROOT,
      shell: false,
      windowsHide: true,
      stdio: ["pipe", "pipe", "pipe"],
      env: Object.fromEntries(
        Object.entries(process.env).filter(([key]) => {
          const normalized = key.toUpperCase();
          return (
            !/^(SCADA_|COMPOSE_|PG)/u.test(normalized) &&
            normalized !== "DATABASE_URL" &&
            !DOCKER_CONNECTION_BLOCKED_ENV.has(normalized)
          );
        }),
      ),
    });
  return Object.freeze({ run, startPiped, composeVersion, engineVersion });
}

/** 复用严格限定 Windows 本机 Docker Desktop 的连接预检，供独立协议实验调用。 */
export function createLocalDockerRunner() {
  return requireLocalDocker();
}

function compose(args) {
  return [...COMPOSE_ARGS, ...args];
}

function residualResources(run) {
  const label = "label=com.docker.compose.project=" + PROJECT;
  return {
    containers: checked(run, compose(["ps", "--all", "--quiet"]), "实验容器残留检查"),
    networks: checked(run, ["network", "ls", "--quiet", "--filter", label], "实验网络残留检查"),
    volumes: checked(run, ["volume", "ls", "--quiet", "--filter", label], "实验卷残留检查"),
  };
}

function hasResources(resources) {
  return Boolean(resources.containers || resources.networks || resources.volumes);
}

function imageId(run, image) {
  return checked(run, ["image", "inspect", "--format", "{{.Id}}", image], "本地镜像 ID 查询");
}

async function runLab() {
  const { run, composeVersion, engineVersion } = requireLocalDocker();
  const existing = residualResources(run);
  if (hasResources(existing)) {
    throw new DockerLabError("隔离 OPC UA 实验项目仍有资源，请先查看状态与日志");
  }
  checked(run, compose(["config", "--quiet"]), "Compose 配置校验");
  const result = run(
    compose(["up", "--build", "--abort-on-container-exit", "--exit-code-from", "gateway"]),
    true,
    300000,
  );
  if (result.status !== 0) {
    process.stderr.write(
      "OPC UA Docker 实验未通过，保留隔离容器现场；可查看 docker:opcua:lab:logs，" +
        "确认后再清理。" +
        dockerCommandFailureMessage("Compose 启动", result) +
        "。\n",
    );
    process.exitCode = result.status ?? 1;
    return;
  }

  const gatewayLogs = checked(
    run,
    compose(["logs", "--no-color", "--no-log-prefix", "gateway"]),
    "Gateway 采样证据读取",
  );
  const evidence = validateGatewayEvidence(gatewayLogs);
  process.stdout.write(
    "Gateway 采样证据通过：" +
      evidence.readCount +
      " 次 OPC UA 只读读取、" +
      evidence.sampleCount +
      " 个 Tag 样本；液位质量覆盖 GOOD/UNCERTAIN/BAD。\n",
  );
  const simulatorImage = imageId(run, "adui-scada-opcua-lab/opcua-simulator:local");
  const gatewayImage = imageId(run, "adui-scada-opcua-lab/gateway:local");
  checked(run, compose(["down", "--remove-orphans"]), "实验容器与网络清理", true, 60000);
  if (hasResources(residualResources(run))) {
    throw new DockerLabError("OPC UA 实验通过但容器或网络未完全清理");
  }
  process.stdout.write(
    "OPC UA Docker 实验通过；Engine " +
      engineVersion +
      "；" +
      composeVersion +
      "；模拟器镜像 " +
      simulatorImage +
      "；Gateway 镜像 " +
      gatewayImage +
      "；容器与网络已清理，未创建持久化卷。\n",
  );
}

function showStatus() {
  const { run } = requireLocalDocker();
  const output = checked(run, compose(["ps", "--all"]), "实验容器状态读取");
  if (output) process.stdout.write(output + "\n");
  else process.stdout.write("OPC UA 隔离实验当前没有容器。\n");
}

function showLogs() {
  const { run } = requireLocalDocker();
  checked(run, compose(["logs", "--no-color", "--timestamps"]), "实验日志读取", true);
}

function cleanupLab() {
  const { run } = requireLocalDocker();
  checked(run, compose(["down", "--remove-orphans"]), "实验容器与网络清理", true, 60000);
  const remaining = residualResources(run);
  if (hasResources(remaining)) {
    throw new DockerLabError("OPC UA 隔离实验资源仍未清理");
  }
  process.stdout.write("OPC UA 隔离实验容器与网络已清理，未删除镜像或持久化卷。\n");
}

async function main() {
  const command = parseCommand(process.argv.slice(2));
  if (command === "run") await runLab();
  else if (command === "status") showStatus();
  else if (command === "logs") showLogs();
  else cleanupLab();
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    await main();
  } catch (error) {
    if (error instanceof DockerLabError) {
      process.stderr.write(error.message + "\n");
    } else {
      process.stderr.write("OPC UA Docker 实验未执行或未完成，请检查本机 Docker Desktop 状态。\n");
    }
    process.exitCode = 1;
  }
}
