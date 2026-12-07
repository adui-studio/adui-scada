import { Buffer } from "node:buffer";
import { createMqttLabFrame } from "../apps/mqtt-simulator/src/fixture.mjs";

const BATCH_COUNT = 18;
const MAX_LOG_BYTES = 64 * 1024;
const MAX_LINE_BYTES = 4096;
const SESSION_ID = /^mqtt-[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u;
const FIXTURE_SESSION = "12345678-1234-4123-8123-123456789abc";
const CYCLE = Array.from(
  { length: 6 },
  (_, index) => createMqttLabFrame(FIXTURE_SESSION, index + 1).samples,
);
const QUALITIES = ["BAD", "GOOD", "UNCERTAIN"];

function hasFields(value, fields) {
  return (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    Object.keys(value).length === fields.length &&
    fields.every((field) => Object.hasOwn(value, field))
  );
}

function sameSamples(actual, expected) {
  return (
    Array.isArray(actual) &&
    actual.length === expected.length &&
    actual.every(
      (sample, index) =>
        hasFields(sample, ["tagId", "value", "quality", "sourceTimestamp"]) &&
        sample.tagId === expected[index].tagId &&
        sample.value === expected[index].value &&
        sample.quality === expected[index].quality &&
        sample.sourceTimestamp === null,
    )
  );
}

function parseLine(line) {
  if (Buffer.byteLength(line) > MAX_LINE_BYTES) {
    throw new Error("MQTT 采集证据单行超过字节上限");
  }
  let record;
  try {
    record = JSON.parse(line);
  } catch {
    throw new Error("MQTT 采集证据包含无效 JSON");
  }
  // 实际 Gateway 输出紧凑 JSON；拒绝重复键、额外前缀及替代编码。
  if (JSON.stringify(record) !== line) throw new Error("MQTT 采集证据编码不符合契约");
  return record;
}

/** 独立复算发布端夹具周期及 Gateway 日志；不依赖 Gateway 内部 PASS 判定。 */
export function validateMqttGatewayEvidence(output) {
  return validateMqttGatewayEvidenceInternal(output, false);
}

/** 仅复核实际中途读故障前缀，不允许以部分批次报告正常采集。 */
export function validateMqttReadPrefix(output) {
  return validateMqttGatewayEvidenceInternal(output, true);
}

function validateMqttGatewayEvidenceInternal(output, prefixOnly) {
  if (typeof output !== "string" || Buffer.byteLength(output) > MAX_LOG_BYTES) {
    throw new TypeError("MQTT 采集证据文本无效或超过字节上限");
  }
  const lines = output.split(/\r?\n/u);
  if (lines.at(-1) === "") lines.pop();
  if (prefixOnly) {
    if (lines.length < 1 || lines.length >= BATCH_COUNT)
      throw new Error("MQTT 中途读故障前缀必须包含一至十七批");
  } else if (lines.length !== BATCH_COUNT + 1) {
    throw new Error("MQTT 采集证据必须包含十八批及唯一末尾汇总");
  }
  let sessionId = null;
  let firstPhase = -1;
  let sampleCount = 0;
  const qualities = new Set();
  const batchCount = prefixOnly ? lines.length : BATCH_COUNT;
  for (let index = 0; index < batchCount; index += 1) {
    const record = parseLine(lines[index]);
    if (
      !hasFields(record, ["mode", "transport", "batch"]) ||
      record.mode !== "SIMULATION" ||
      record.transport !== "MQTT"
    ) {
      throw new Error("MQTT 采集证据批次外层无效");
    }
    const batch = record.batch;
    if (
      !hasFields(batch, ["contractVersion", "sessionId", "batchSequence", "kind", "samples"]) ||
      batch.contractVersion !== 1 ||
      typeof batch.sessionId !== "string" ||
      batch.sessionId.length !== 41 ||
      !SESSION_ID.test(batch.sessionId) ||
      (sessionId !== null && sessionId !== batch.sessionId) ||
      batch.batchSequence !== index + 1 ||
      batch.kind !== (index === 0 ? "snapshot" : "delta")
    ) {
      throw new Error("MQTT 采集证据会话、契约或序号无效");
    }
    sessionId ??= batch.sessionId;
    if (index === 0) {
      firstPhase = CYCLE.findIndex((samples) => sameSamples(batch.samples, samples));
    }
    if (firstPhase < 0 || !sameSamples(batch.samples, CYCLE[(firstPhase + index) % CYCLE.length])) {
      throw new Error("MQTT 采集证据样本或六步周期不一致");
    }
    sampleCount += batch.samples.length;
    qualities.add(batch.samples[2].quality);
  }
  const levelQualities = QUALITIES.filter((quality) => qualities.has(quality));
  if (prefixOnly)
    return Object.freeze({
      readCount: batchCount,
      sampleCount,
      levelQualities: Object.freeze(levelQualities),
    });
  const record = parseLine(lines[BATCH_COUNT]);
  if (
    !hasFields(record, ["mode", "transport", "verification"]) ||
    record.mode !== "SIMULATION" ||
    record.transport !== "MQTT"
  ) {
    throw new Error("MQTT 采集证据末尾汇总外层无效");
  }
  const summary = record.verification;
  if (
    !hasFields(summary, [
      "status",
      "readCount",
      "sampleCount",
      "levelQualities",
      "runCode",
      "cleanup",
      "quarantined",
      "retries",
    ]) ||
    summary.status !== "PASS" ||
    summary.readCount !== BATCH_COUNT ||
    summary.sampleCount !== sampleCount ||
    sampleCount !== 72 ||
    levelQualities.length !== QUALITIES.length ||
    !Array.isArray(summary.levelQualities) ||
    summary.levelQualities.length !== levelQualities.length ||
    !levelQualities.every((quality, index) => summary.levelQualities[index] === quality) ||
    summary.runCode !== "COMPLETED" ||
    summary.cleanup !== "CLOSED" ||
    summary.quarantined !== false ||
    summary.retries !== 0
  ) {
    throw new Error("MQTT 采集证据汇总与实际采样或关闭结果不一致");
  }
  return Object.freeze({
    readCount: BATCH_COUNT,
    sampleCount,
    levelQualities: Object.freeze(levelQualities),
  });
}

/** 核对独立 ACL 探针末尾证据；不能代替真实 Broker 网络及容器检查。 */
export function validateMqttAclEvidence(output) {
  if (typeof output !== "string" || Buffer.byteLength(output) > MAX_LINE_BYTES) {
    throw new TypeError("MQTT ACL 证据文本无效或超过字节上限");
  }
  const line = output.replace(/\r?\n$/u, "");
  const record = parseLine(line);
  if (
    !hasFields(record, ["mode", "transport", "aclVerification"]) ||
    record.mode !== "SIMULATION" ||
    record.transport !== "MQTT"
  ) {
    throw new Error("MQTT ACL 证据外层无效");
  }
  const summary = record.aclVerification;
  if (
    !hasFields(summary, [
      "status",
      "anonymous",
      "wrongPassword",
      "gatewaySubscribe",
      "publisherSubscribe",
      "wildcardSubscribe",
      "gatewayPublish",
      "publisherOtherTopic",
      "authorizedPublish",
      "authorizedDeliveries",
      "unauthorizedDeliveries",
      "observationMs",
      "cleanup",
    ]) ||
    summary.status !== "PASS" ||
    ![134, 135].includes(summary.anonymous) ||
    ![134, 135].includes(summary.wrongPassword) ||
    summary.gatewaySubscribe !== 1 ||
    ![1, 135].includes(summary.publisherSubscribe) ||
    ![1, 135].includes(summary.wildcardSubscribe) ||
    summary.gatewayPublish !== 135 ||
    summary.publisherOtherTopic !== 135 ||
    summary.authorizedPublish !== 0 ||
    summary.authorizedDeliveries !== 1 ||
    summary.unauthorizedDeliveries !== 0 ||
    summary.observationMs !== 1000 ||
    summary.cleanup !== "CLOSED"
  ) {
    throw new Error("MQTT ACL 证据与固定拒绝码、授权交付或关闭要求不一致");
  }
  return Object.freeze({ ...summary });
}
