import { captureMultiprotocolFaultPrefix } from "./docker-multiprotocol-fault-action.mjs";

const ID = /^[0-9a-f]{64}$/u;
const PROJECT = /^adui-scada-multiprotocol-lab-[0-9a-f]{32}$/u;
const SOURCES = ["opcua", "modbus", "mqtt"];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u;

function requireEvidence(condition, reason) {
  if (!condition) throw new Error("三协议异常恢复：" + reason);
}

function verifyRunning(value) {
  requireEvidence(
    value?.State?.Status === "running" &&
      value.State.Running === true &&
      value.State.OOMKilled === false,
    "动作前 Gateway 未处于正常运行状态",
  );
}

/** 只在同会话已验证 ACL、资源归属及隔离之后调用；不接受用户指定目标。 */
export function runMultiprotocolAbortAction({
  gatewayId,
  checked,
  inspectGateway,
  validatePrefix,
}) {
  requireEvidence(typeof gatewayId === "string" && ID.test(gatewayId), "Gateway 身份无效");
  const readLogs = (timeout) => checked(["container", "logs", gatewayId], timeout);
  const observed = captureMultiprotocolFaultPrefix(readLogs, validatePrefix);
  verifyRunning(inspectGateway(gatewayId, 3000));
  const before = readLogs(3000);
  requireEvidence(
    typeof before === "string" &&
      before.startsWith(observed) &&
      before.endsWith("\n") &&
      validatePrefix(before).ready === true,
    "终止前采样快照未确认",
  );
  verifyRunning(inspectGateway(gatewayId, 3000));
  // 仅终止本次已确认归属的 Gateway；禁止重试或重启原容器。
  checked(["container", "kill", "--signal", "SIGKILL", gatewayId], 3000);
  return before;
}

/** 仅接受已验证的证据文本；提取会话身份供内部跨会话复核，不写入报告。 */
export function collectMultiprotocolSessionIds(output) {
  const sessions = new Set();
  for (const line of output.split(/\r?\n/u)) {
    if (line === "") continue;
    const record = JSON.parse(line);
    if (Object.hasOwn(record, "batch")) sessions.add(record.batch.sessionId);
  }
  const ids = [...sessions];
  requireEvidence(validSessions(ids), "采集会话身份不完整");
  return Object.freeze(ids);
}

function validSessions(ids) {
  return (
    Array.isArray(ids) &&
    ids.length === SOURCES.length &&
    SOURCES.every(
      (source) =>
        ids.filter(
          (id) =>
            typeof id === "string" &&
            id.startsWith(source + "-") &&
            UUID.test(id.slice(source.length + 1)),
        ).length === 1,
    )
  );
}

/** 强制终止不是采集完成或驱动正常关闭；保留可独立验证的真实采样前缀。 */
export function validateMultiprotocolAbortedEvidence(before, output, validatePrefix) {
  const prefix = validatePrefix(before);
  requireEvidence(prefix.ready === true && before.endsWith("\n"), "终止前证据不完整");
  requireEvidence(
    typeof output === "string" && output.startsWith(before) && output.endsWith("\n"),
    "终止后快照漂移或尾行不完整",
  );
  // 原前缀校验器拒绝动作标记、任何终态汇总、超窗及非法协议数据。
  const final = validatePrefix(output);
  requireEvidence(final.ready === true, "终止后采样前缀不完整");
  const readCount = final.sources.reduce((sum, source) => sum + source.readCount, 0);
  return Object.freeze({
    status: "INTERRUPTED",
    sourceCount: 3,
    readCount,
    sampleCount: readCount * 4,
    beforeSources: prefix.sources,
    finalSources: final.sources,
    terminalAbsent: true,
    driverCleanupVerified: false,
  });
}

function disjoint(left, right, count, valid) {
  return (
    Array.isArray(left) &&
    Array.isArray(right) &&
    left.length === count &&
    right.length === count &&
    left.every(valid) &&
    right.every(valid) &&
    new Set([...left, ...right]).size === count * 2
  );
}

/** 只比较内部台账与已复核采集会话，不公开容器 ID、会话 ID 或秘密路径。 */
export function assertMultiprotocolFreshIdentity(previous, current) {
  requireEvidence(
    typeof previous?.project === "string" &&
      typeof current?.project === "string" &&
      PROJECT.test(previous.project) &&
      PROJECT.test(current.project) &&
      previous.project !== current.project,
    "新旧项目身份不独立",
  );
  requireEvidence(
    disjoint(
      previous.resourceIds,
      current.resourceIds,
      9,
      (id) => typeof id === "string" && ID.test(id),
    ),
    "新旧资源身份不独立",
  );
  requireEvidence(
    disjoint(
      previous.secretPaths,
      current.secretPaths,
      2,
      (path) => typeof path === "string" && path.length > 0,
    ),
    "新旧秘密文件路径不独立",
  );
  requireEvidence(
    validSessions(previous.sourceSessions) &&
      validSessions(current.sourceSessions) &&
      disjoint(previous.sourceSessions, current.sourceSessions, 3, (id) => typeof id === "string"),
    "新旧采集会话不独立",
  );
}
