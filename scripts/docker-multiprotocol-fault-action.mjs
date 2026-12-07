import { performance } from "node:perf_hooks";

const WINDOW_MS = 12000;
const POLL_MS = 200;
const COMMAND_MS = 3000;
const ID = /^[0-9a-f]{64}$/u;
const FAULT_ROLES = Object.freeze({
  opcua: "opcua-simulator",
  modbus: "modbus-simulator",
  mqtt: "mqtt-broker",
});

function requireEvidence(condition, message) {
  if (!condition) throw new Error("三协议中途故障：" + message);
}

function validateSnapshot(output, previous, validatePrefix) {
  requireEvidence(
    typeof output === "string" && output.startsWith(previous),
    "运行中采集快照发生漂移",
  );
  requireEvidence(output === "" || output.endsWith("\n"), "运行中采集快照尾行不完整");
  return validatePrefix(output);
}

/** 仅等待证据，不注入故障；单调时钟和命令超时共同限定等待窗口。 */
export function captureMultiprotocolFaultPrefix(readLogs, validatePrefix) {
  const deadline = performance.now() + WINDOW_MS;
  const sleeper = new Int32Array(new SharedArrayBuffer(4));
  let previous = "";
  while (performance.now() < deadline) {
    const remaining = Math.floor(deadline - performance.now());
    if (remaining < 1) break;
    const output = readLogs(Math.min(COMMAND_MS, remaining));
    const proof = validateSnapshot(output, previous, validatePrefix);
    if (performance.now() >= deadline) break;
    if (proof.ready === true) return output;
    previous = output;
    const wait = Math.floor(deadline - performance.now());
    if (wait > 0) Atomics.wait(sleeper, 0, 0, Math.min(POLL_MS, wait));
  }
  throw new Error("三协议中途故障：运行中采集前缀等待超时");
}

/**
 * 仅供已完成同会话 ACL、身份及隔离门禁的宿主编排调用。
 * 所有对象查询必须经调用方的本次精确资源台账和归属校验。
 */
export function runMultiprotocolReadFaultAction({
  sourceId,
  gatewayId,
  faultId,
  publisherId,
  checked,
  inspectOwned,
  verifyStoppedNetwork,
  validatePrefix,
  verifyPublisherFailure,
}) {
  requireEvidence(Object.hasOwn(FAULT_ROLES, sourceId), "必须指定固定来源");
  const role = FAULT_ROLES[sourceId];
  const mqtt = sourceId === "mqtt";
  const ids = mqtt ? [gatewayId, faultId, publisherId] : [gatewayId, faultId];
  requireEvidence(
    ids.every((id) => typeof id === "string" && ID.test(id)) && new Set(ids).size === ids.length,
    "故障动作资源身份无效",
  );
  const running = (name, id) => {
    const state = inspectOwned(name, id, COMMAND_MS).State;
    requireEvidence(
      state?.Status === "running" && state.Running === true && state.OOMKilled === false,
      "动作前角色未处于正常运行状态",
    );
  };
  const exited = (name, id, code) => {
    const state = inspectOwned(name, id, COMMAND_MS).State;
    requireEvidence(
      state?.Status === "exited" &&
        state.Running === false &&
        state.OOMKilled === false &&
        state.ExitCode === code,
      "故障动作或发布端退出未确认",
    );
  };
  const readLogs = (timeout) => checked(["container", "logs", gatewayId], timeout);
  const observed = captureMultiprotocolFaultPrefix(readLogs, validatePrefix);
  running("gateway", gatewayId);
  running(role, faultId);
  if (mqtt) running("mqtt-publisher", publisherId);
  const before = readLogs(COMMAND_MS);
  requireEvidence(
    validateSnapshot(before, observed, validatePrefix).ready === true,
    "动作前采样未确认",
  );

  // 唯一故障动作；不重试，不以命令返回成功代替正常停止和网络退出证据。
  checked(["container", "stop", "--time", "10", faultId], 15000);
  exited(role, faultId, 0);
  verifyStoppedNetwork(role, faultId, COMMAND_MS);
  running("gateway", gatewayId);
  checked(["container", "kill", "--signal", "SIGUSR2", gatewayId], COMMAND_MS);

  if (mqtt) {
    // 必须自然退出，不能先由宿主停止发布端，再宣称观察到断线。
    requireEvidence(
      checked(["container", "wait", publisherId], 15000).trim() === "1",
      "MQTT 发布端未自行异常退出",
    );
    exited("mqtt-publisher", publisherId, 1);
    verifyStoppedNetwork("mqtt-publisher", publisherId, COMMAND_MS);
    verifyPublisherFailure(publisherId, COMMAND_MS);
  }
  return Object.freeze({
    before,
    action: Object.freeze({ sourceId, role, action: "STOP_DURING_ACQUISITION", exitCode: 0 }),
    mqttPublisherFailureVerified: mqtt,
  });
}
