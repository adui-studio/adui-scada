import process from "node:process";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createLocalDockerRunner } from "./docker-opcua-lab.mjs";

const PROJECT = "adui-scada-modbus-lab";
const COMPOSE_ARGS = Object.freeze([
  "compose",
  "--project-name",
  PROJECT,
  "--env-file",
  "deploy/docker/modbus-lab.env",
  "--file",
  "deploy/docker/compose.modbus-lab.yaml",
]);
const CLEANUP_CONFIRMATION = "--confirm-cleanup-modbus-lab";
const SAFE_DOCKER_ERROR_CODE = /^[A-Z0-9_]{1,40}$/u;
const EXPECTED_BATCH_COUNT = 18;
const EXPECTED_TAG_IDS = Object.freeze([
  "lab.modbus.running",
  "lab.modbus.alarm",
  "lab.modbus.level",
  "lab.modbus.pressure",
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
    throw new TypeError("Modbus TCP Docker 命令无效");
  }
  if (command === "down") {
    if (rest.length !== 1 || rest[0] !== CLEANUP_CONFIRMATION) {
      throw new Error("清理 Modbus TCP 实验容器必须显式确认");
    }
  } else if (rest.length !== 0) {
    throw new TypeError("Modbus TCP Docker 命令不接受额外参数");
  }
  return command;
}

function compareStringCodeUnits(left, right) {
  if (left < right) return -1;
  if (left > right) return 1;
  return 0;
}

/** 严格核对 18 批 Modbus TCP 真实回环响应及统一采集批次，不接受源时间伪造。 */
export function validateModbusEvidence(output) {
  return validateModbusEvidenceInternal(output, false);
}

/** 仅复核一至十七个实际批次，不返回完整采集成功结论。 */
export function validateModbusReadPrefix(output) {
  return validateModbusEvidenceInternal(output, true);
}

function validateModbusEvidenceInternal(output, prefixOnly) {
  if (typeof output !== "string") throw new TypeError("Modbus TCP 采样证据必须为文本");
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
      throw new DockerLabError("Modbus TCP Gateway 日志包含无效 JSON 记录");
    }
    if (
      prefixOnly &&
      (record === null ||
        typeof record !== "object" ||
        Array.isArray(record) ||
        JSON.stringify(record) !== line ||
        Object.keys(record).length !== 3 ||
        record.mode !== "SIMULATION" ||
        record.transport !== "MODBUS_TCP" ||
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
      record.transport === "MODBUS_TCP"
    ) {
      records.push(record);
    }
  }

  const batches = records.filter((record) => record.batch && typeof record.batch === "object");
  const summaries = records.filter(
    (record) => record.verification && typeof record.verification === "object",
  );
  if (prefixOnly) {
    if (
      batches.length < 1 ||
      batches.length >= EXPECTED_BATCH_COUNT ||
      records.length !== batches.length ||
      summaries.length !== 0
    )
      throw new DockerLabError("中途读故障前缀必须包含一至十七批");
  } else if (
    records.length !== EXPECTED_BATCH_COUNT + 1 ||
    batches.length !== EXPECTED_BATCH_COUNT ||
    summaries.length !== 1
  ) {
    throw new DockerLabError("Modbus TCP 采样证据不完整：必须完成 18 次只读采样");
  }

  const sessionId = batches[0].batch.sessionId;
  if (
    typeof sessionId !== "string" ||
    !/^modbus-[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu.test(
      sessionId,
    )
  ) {
    throw new DockerLabError("Modbus TCP 采样会话标识无效");
  }

  const batchKeys = ["batchSequence", "contractVersion", "kind", "samples", "sessionId"];
  const sampleKeys = ["quality", "sourceTimestamp", "tagId", "value"];
  const summaryKeys = ["levelQualities", "readCount", "sampleCount", "status"];
  const observedQualities = new Set();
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
      batch.samples.length !== EXPECTED_TAG_IDS.length
    ) {
      throw new DockerLabError("Modbus TCP 采样批次契约或序列无效");
    }

    for (const [sampleIndex, sample] of batch.samples.entries()) {
      if (
        !sample ||
        typeof sample !== "object" ||
        Object.keys(sample).sort(compareStringCodeUnits).join("|") !== sampleKeys.join("|") ||
        sample.tagId !== EXPECTED_TAG_IDS[sampleIndex] ||
        !["GOOD", "UNCERTAIN", "BAD"].includes(sample.quality) ||
        sample.sourceTimestamp !== null
      ) {
        throw new DockerLabError("Modbus TCP Tag、质量或空源时间不符合固定契约");
      }

      if (sampleIndex === 0 || sampleIndex === 1) {
        if (sample.quality !== "GOOD" || typeof sample.value !== "boolean") {
          throw new DockerLabError("Modbus TCP 布尔 Tag 必须保持 GOOD 质量");
        }
      } else if (sampleIndex === 2) {
        if (
          sample.quality === "BAD"
            ? sample.value !== null
            : typeof sample.value !== "number" ||
              !Number.isFinite(sample.value) ||
              sample.value < 0 ||
              sample.value > 100
        ) {
          throw new DockerLabError("Modbus TCP 液位值或质量映射无效");
        }
        observedQualities.add(sample.quality);
      } else if (
        sample.quality !== "GOOD" ||
        typeof sample.value !== "number" ||
        !Number.isFinite(sample.value) ||
        sample.value < 0 ||
        sample.value > 100
      ) {
        throw new DockerLabError("Modbus TCP 压力值或质量映射无效");
      }
    }
    sampleCount += batch.samples.length;
  }

  const observed = [...observedQualities].sort(compareStringCodeUnits);
  if (prefixOnly)
    return Object.freeze({
      readCount: batches.length,
      sampleCount,
      levelQualities: Object.freeze(observed),
    });
  if (
    observed.length !== EXPECTED_LEVEL_QUALITIES.length ||
    observed.some((quality, index) => quality !== EXPECTED_LEVEL_QUALITIES[index])
  ) {
    throw new DockerLabError("Modbus TCP 液位样本未覆盖 GOOD、UNCERTAIN、BAD 三种质量");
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
    summary.readCount !== EXPECTED_BATCH_COUNT ||
    summary.sampleCount !== sampleCount ||
    sampleCount !== EXPECTED_BATCH_COUNT * EXPECTED_TAG_IDS.length ||
    reported.length !== observed.length ||
    reported.some((quality, index) => quality !== observed[index])
  ) {
    throw new DockerLabError("Modbus TCP 汇总证据与实际采样记录不一致");
  }

  return Object.freeze({
    readCount: batches.length,
    sampleCount,
    levelQualities: Object.freeze(observed),
  });
}

function dockerCommandFailureMessage(stage, result) {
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

function compose(args) {
  return [...COMPOSE_ARGS, ...args];
}

function checked(run, args, stage, showOutput = false, timeout = 30000) {
  const result = run(args, showOutput, timeout);
  if (result.status !== 0) {
    throw new DockerLabError(dockerCommandFailureMessage(stage, result));
  }
  return result.stdout.trim();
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
  const { run, composeVersion, engineVersion } = createLocalDockerRunner();
  const existing = residualResources(run);
  if (hasResources(existing)) {
    throw new DockerLabError("隔离 Modbus TCP 实验项目仍有资源，请先查看状态与日志");
  }

  checked(run, compose(["config", "--quiet"]), "Compose 配置校验");
  const result = run(
    compose(["up", "--build", "--abort-on-container-exit", "--exit-code-from", "gateway"]),
    true,
    300000,
  );
  if (result.status !== 0) {
    process.stderr.write(
      "Modbus TCP Docker 实验未通过，保留隔离容器现场；可查看 docker:modbus:lab:logs，" +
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
  const evidence = validateModbusEvidence(gatewayLogs);
  process.stdout.write(
    "Modbus TCP 采样证据通过：" +
      evidence.readCount +
      " 次只读采样、" +
      evidence.sampleCount +
      " 个 Tag 样本；液位质量覆盖 GOOD/UNCERTAIN/BAD。\n",
  );

  const simulatorImage = imageId(run, "adui-scada-modbus-lab/modbus-simulator:local");
  const gatewayImage = imageId(run, "adui-scada-modbus-lab/gateway:local");
  checked(run, compose(["down", "--remove-orphans"]), "实验容器与网络清理", true, 60000);
  if (hasResources(residualResources(run))) {
    throw new DockerLabError("Modbus TCP 实验通过但容器或网络未完全清理");
  }
  process.stdout.write(
    "Modbus TCP Docker 实验通过；Engine " +
      engineVersion +
      "；Compose " +
      composeVersion +
      "；模拟器镜像 " +
      simulatorImage +
      "；Gateway 镜像 " +
      gatewayImage +
      "；容器与网络已清理，未创建持久化卷。\n",
  );
}

function showStatus() {
  const { run } = createLocalDockerRunner();
  const resources = residualResources(run);
  if (!hasResources(resources)) {
    process.stdout.write("Modbus TCP 隔离实验当前没有容器、网络或卷。\n");
    return;
  }
  process.stdout.write("Modbus TCP 隔离实验资源状态：\n");
  for (const [kind, value] of Object.entries(resources)) {
    process.stdout.write(kind + "：" + (value || "无") + "\n");
  }
}

function showLogs() {
  const { run } = createLocalDockerRunner();
  checked(run, compose(["logs", "--no-color", "--timestamps"]), "实验日志读取", true);
}

function cleanupLab() {
  const { run } = createLocalDockerRunner();
  checked(run, compose(["down", "--remove-orphans"]), "实验容器与网络清理", true, 60000);
  if (hasResources(residualResources(run))) {
    throw new DockerLabError("Modbus TCP 隔离实验资源仍未清理");
  }
  process.stdout.write("Modbus TCP 隔离实验容器与网络已清理，未删除镜像或持久化卷。\n");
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
      process.stderr.write(
        "Modbus TCP Docker 实验未执行或未完成，请检查本机 Docker Desktop 状态。\n",
      );
    }
    process.exitCode = 1;
  }
}
