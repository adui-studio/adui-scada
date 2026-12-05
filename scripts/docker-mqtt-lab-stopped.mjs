import { resolve } from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";

const CONFIRMATION = "--confirm-stopped-only";
const PREPARED = { verified: true, runningServices: [] };
const EMPTY = { containers: 0, networks: 0, volumes: 0 };
const STAGE_LABELS = new Map([
  ["preflight", "只读预检"],
  ["paths", "占位文件路径"],
  ["baseline", "项目残留及名称检查"],
  ["prior-resources", "前次实验具名资源检查"],
  ["mqtt-broker", "本地镜像检查：broker"],
  ["acl-probe", "本地镜像检查：acl-probe"],
  ["mqtt-publisher", "本地镜像检查：publisher"],
  ["gateway", "本地镜像检查：gateway"],
  ["environment", "临时环境文件"],
  ["config", "Compose 配置核验"],
  ["create", "停止态资源创建"],
  ["ledger", "资源身份台账"],
  ["isolation", "停止态隔离核验"],
]);

const CLEANUP_LABELS = new Map([
  ["create-unconfirmed", "资源创建结果未确认"],
  ["ledger", "资源身份台账发现失败"],
  ["container-query", "容器删除前查询"],
  ["container-identity", "容器归属或停止状态核验"],
  ["container-remove", "容器删除命令"],
  ["container-confirm", "容器删除后查询"],
  ["network-query", "网络删除前查询"],
  ["network-identity", "网络归属或连接状态核验"],
  ["network-remove", "网络删除命令"],
  ["network-confirm", "网络删除后查询"],
  ["residual-container", "项目标签容器残留检查"],
  ["residual-network", "项目标签网络残留检查"],
  ["residual-volume", "项目标签卷残留检查"],
  ["name-container", "项目同名容器残留检查"],
  ["name-network", "项目同名网络残留检查"],
  ["environment", "临时环境文件回收"],
]);
const CLEANUP_ROLES = ["mqtt-broker", "acl-probe", "mqtt-publisher", "gateway"];

class MqttStoppedCheckError extends AggregateError {
  constructor(messages) {
    super(
      messages.map((message) => new Error(message)),
      "MQTT Docker 停止态验收未通过",
    );
    this.messages = Object.freeze([...messages]);
  }
}

/** 仅映射固定阶段；未知阶段及原始第三方错误均不回显。 */
function describePreparationFailure(port) {
  let label;
  try {
    label = STAGE_LABELS.get(port.getPreparationStage?.());
  } catch {
    // 诊断失败不得影响后续资源回收。
  }
  return label ? "MQTT Docker 停止态准备未通过：" + label : "MQTT Docker 停止态准备未通过";
}

/** 只接受固定清理阶段及容器角色；原始异常、任意值和路径均不输出。 */
function describeCleanupFailures(port) {
  const messages = [];
  try {
    const codes = port.getCleanupFailures?.();
    if (!Array.isArray(codes)) return messages;
    for (const code of codes) {
      if (typeof code !== "string") continue;
      const parts = code.split(":");
      const [stage, role] = parts;
      const label = CLEANUP_LABELS.get(stage);
      if (!label) continue;
      const containerStage = stage.startsWith("container-");
      if (
        containerStage ? parts.length !== 2 || !CLEANUP_ROLES.includes(role) : parts.length !== 1
      ) {
        continue;
      }
      messages.push("MQTT Docker 停止态回收阶段：" + label + (containerStage ? "：" + role : ""));
    }
  } catch {
    // 诊断不可用仍保留原回收失败。
  }
  return messages;
}

/** 仅输出本入口构造的固定诊断，不输出外部 AggregateError 内容。 */
export function formatMqttStoppedFailure(error) {
  if (error instanceof MqttStoppedCheckError) {
    return "MQTT Docker 停止态验收未通过。\n" + error.messages.join("\n") + "\n";
  }
  return "MQTT Docker 停止态验收未完成，请检查显式确认及本机 Docker。\n";
}

/** 仅允许维护者显式确认停止态准备，不接受其他命令或参数。 */
export function assertStoppedConfirmation(args) {
  if (!isDeepStrictEqual(args, [CONFIRMATION])) {
    throw new Error("MQTT Docker 停止态验收必须显式确认且不接受其他参数");
  }
}

/** 仅调用停止态准备与精确回收端口，不接入完整运行会话。 */
export async function runMqttLabStoppedCheck(port, createLease) {
  const failures = [];
  let lease;
  let entered = false;
  try {
    lease = createLease();
    entered = true;
    if (!isDeepStrictEqual(await port.prepareAndVerifyIsolation(lease.paths), PREPARED)) {
      throw new Error("MQTT Docker 停止态隔离未确认");
    }
  } catch {
    failures.push(
      entered ? describePreparationFailure(port) : "MQTT Docker 停止态占位文件创建未确认",
    );
  }
  if (entered) {
    try {
      if (!isDeepStrictEqual(await port.cleanupOwnedResources(), EMPTY)) {
        throw new Error("MQTT Docker 停止态资源仍有残留");
      }
    } catch {
      failures.push("MQTT Docker 停止态资源回收未确认", ...describeCleanupFailures(port));
    }
  }
  if (lease) {
    try {
      lease.release();
    } catch {
      failures.push("MQTT Docker 停止态占位文件回收未确认");
    }
  }
  if (failures.length) throw new MqttStoppedCheckError(failures);
  return Object.freeze({
    status: "STOPPED_PREPARATION_PASS",
    serviceCount: 4,
    brokerStarted: false,
    startupAdmitted: false,
    resourcesReclaimed: true,
    placeholdersReclaimed: true,
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    assertStoppedConfirmation(process.argv.slice(2));
    const { createLocalMqttLabPreparation } = await import("./docker-mqtt-lab-prepare.mjs");
    const { createMqttLabMountProbeLease } = await import("./docker-mqtt-lab-session.mjs");
    const port = await createLocalMqttLabPreparation();
    const result = await runMqttLabStoppedCheck(port, createMqttLabMountProbeLease);
    process.stdout.write(JSON.stringify(result) + "\n");
  } catch (error) {
    process.stderr.write(formatMqttStoppedFailure(error));
    process.exitCode = 1;
  }
}
