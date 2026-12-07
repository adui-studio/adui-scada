import { Buffer } from "node:buffer";
import { isDeepStrictEqual } from "node:util";
import { validateGatewayEvidence, validateGatewayReadPrefix } from "./docker-opcua-lab.mjs";
import { validateModbusEvidence, validateModbusReadPrefix } from "./docker-modbus-lab.mjs";
import { validateMqttGatewayEvidence, validateMqttReadPrefix } from "./docker-mqtt-evidence.mjs";

const BATCH_COUNT = 18;
const GROUP_COUNT = BATCH_COUNT + 1;
const MAX_LINE_BYTES = 4096;
const RECORD_COUNT = 3 * GROUP_COUNT + 1;
const SOURCES = [
  {
    sourceId: "opcua",
    transport: "OPCUA",
    validate: validateGatewayEvidence,
    validatePrefix: validateGatewayReadPrefix,
  },
  {
    sourceId: "modbus",
    transport: "MODBUS_TCP",
    validate: validateModbusEvidence,
    validatePrefix: validateModbusReadPrefix,
  },
  {
    sourceId: "mqtt",
    transport: "MQTT",
    validate: validateMqttGatewayEvidence,
    validatePrefix: validateMqttReadPrefix,
  },
];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u;

class MultiprotocolEvidenceError extends Error {}

// 只允许转发已审查的固定单协议错误；第三方原始异常不得进入终端诊断。
const SOURCE_FAILURES = {
  opcua: new Set([
    "Gateway 采样证据必须为文本",
    "Gateway 日志包含无效 JSON 记录",
    "Gateway 采样证据不完整：必须完成 18 次 OPC UA 只读读取",
    "Gateway 采样会话标识无效",
    "Gateway 采样批次契约不完整或序列异常",
    "Gateway 采样 Tag 或质量状态不符合固定白名单",
    "BAD 样本必须使用 null 值且不携带源时间",
    "GOOD/UNCERTAIN 样本必须保留有效值和规范 UTC 源时间",
    "Gateway 设备源时间未随连续采样递增",
    "液位样本类型不符合数值 Tag 契约",
    "运行状态样本不符合布尔 GOOD 契约",
    "状态文本样本不符合文本 GOOD 契约",
    "未知节点样本必须保持 BAD 质量",
    "液位样本未覆盖 GOOD、UNCERTAIN、BAD 三种质量",
    "Gateway 汇总证据与实际采样记录不一致",
  ]),
  modbus: new Set([
    "Modbus TCP 采样证据必须为文本",
    "Modbus TCP Gateway 日志包含无效 JSON 记录",
    "Modbus TCP 采样证据不完整：必须完成 18 次只读采样",
    "Modbus TCP 采样会话标识无效",
    "Modbus TCP 采样批次契约或序列无效",
    "Modbus TCP Tag、质量或空源时间不符合固定契约",
    "Modbus TCP 布尔 Tag 必须保持 GOOD 质量",
    "Modbus TCP 液位值或质量映射无效",
    "Modbus TCP 压力值或质量映射无效",
    "Modbus TCP 液位样本未覆盖 GOOD、UNCERTAIN、BAD 三种质量",
    "Modbus TCP 汇总证据与实际采样记录不一致",
  ]),
  mqtt: new Set([
    "MQTT 采集证据文本无效或超过字节上限",
    "MQTT 采集证据必须包含十八批及唯一末尾汇总",
    "MQTT 采集证据批次外层无效",
    "MQTT 采集证据会话、契约或序号无效",
    "MQTT 采集证据样本或六步周期不一致",
    "MQTT 采集证据末尾汇总外层无效",
    "MQTT 采集证据汇总与实际采样或关闭结果不一致",
  ]),
};

function requireEvidence(condition, stage) {
  if (!condition) throw new MultiprotocolEvidenceError("三协议联合采集证据未通过：" + stage);
}

/** 只返回本模块构造的固定诊断，未知错误保持脱敏。 */
export function formatMultiprotocolEvidenceFailure(error) {
  return error instanceof MultiprotocolEvidenceError
    ? error.message
    : "三协议联合采集证据未通过：未知校验异常";
}

function hasFields(value, fields) {
  return (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    Object.keys(value).length === fields.length &&
    fields.every((field) => Object.hasOwn(value, field))
  );
}

function parseLine(line, index) {
  const position = "（第 " + (index + 1) + " 行）";
  requireEvidence(Buffer.byteLength(line) <= MAX_LINE_BYTES, "单行超过字节上限" + position);
  let record;
  try {
    record = JSON.parse(line);
  } catch {
    throw new MultiprotocolEvidenceError("三协议联合采集证据包含无效 JSON" + position);
  }
  requireEvidence(JSON.stringify(record) === line, "非紧凑编码或重复键" + position);
  return record;
}

/** 共用固定来源会话和 Tag 隔离核验。 */
function registerSourceIdentity(first, sourceId, sessions, tags) {
  const sessionId = first.sessionId;
  requireEvidence(
    typeof sessionId === "string" &&
      sessionId.startsWith(sourceId + "-") &&
      UUID.test(sessionId.slice(sourceId.length + 1)) &&
      !sessions.has(sessionId),
    "来源会话身份不一致",
  );
  sessions.add(sessionId);
  for (const sample of first.samples) {
    requireEvidence(!tags.has(sample.tagId), "跨来源或重复 Tag");
    tags.add(sample.tagId);
  }
}

/** 正常与故障证据共用完整健康来源复核，不为故障专项降低单协议断言。 */
function validateSourceGroup(lines, records, offset, source, sessions, tags) {
  const { sourceId, transport, validate } = source;
  const group = records.slice(offset, offset + GROUP_COUNT);
  for (const [position, record] of group.entries()) {
    requireEvidence(
      hasFields(record, [
        "mode",
        "transport",
        position === BATCH_COUNT ? "verification" : "batch",
      ]) &&
        record.mode === "SIMULATION" &&
        record.transport === transport,
      "来源记录顺序或外层不一致：" + sourceId + "（来源内第 " + (position + 1) + " 行）",
    );
  }
  let evidence;
  try {
    evidence = validate(lines.slice(offset, offset + GROUP_COUNT).join("\n"));
  } catch (error) {
    const detail =
      error instanceof Error && SOURCE_FAILURES[sourceId].has(error.message)
        ? error.message
        : "未知单协议校验异常";
    throw new MultiprotocolEvidenceError(
      "三协议联合采集证据未通过：单协议复核：" + sourceId + "：" + detail,
    );
  }
  registerSourceIdentity(group[0].batch, sourceId, sessions, tags);
  const summary = {
    status: "PASS",
    readCount: evidence.readCount,
    sampleCount: evidence.sampleCount,
    levelQualities: evidence.levelQualities,
  };
  const lifecycle = { runCode: "COMPLETED", cleanup: "CLOSED", quarantined: false, retries: 0 };
  requireEvidence(
    isDeepStrictEqual(
      group[BATCH_COUNT].verification,
      sourceId === "mqtt" ? { ...summary, ...lifecycle } : summary,
    ),
    "来源汇总不一致：" + sourceId,
  );
  return Object.freeze({ sourceId, ...summary, ...lifecycle });
}

/** 外部严格复核全部原始批次；复用单协议校验器，不信任 Gateway 自报的联合 PASS。 */
export function validateMultiprotocolGatewayEvidence(output) {
  requireEvidence(
    typeof output === "string" && Buffer.byteLength(output) <= RECORD_COUNT * (MAX_LINE_BYTES + 2),
    "文本无效或超过字节上限",
  );
  const lines = output.split(/\r?\n/u);
  if (lines.at(-1) === "") lines.pop();
  if (lines.length !== RECORD_COUNT) {
    // 仅计数，不解析、保留或输出任何未知日志正文。
    const objectPrefixCount = lines.filter((line) => line.startsWith("{")).length;
    const blankCount = lines.filter((line) => line.trim() === "").length;
    const otherCount = lines.length - objectPrefixCount - blankCount;
    requireEvidence(
      false,
      "必须恰有五十四批、三个来源汇总和唯一联合汇总（预期 58 行，实际 " +
        lines.length +
        " 行；对象前缀 " +
        objectPrefixCount +
        "，空行 " +
        blankCount +
        "，其他 " +
        otherCount +
        "）",
    );
  }
  const records = lines.map(parseLine);
  const sessions = new Set();
  const tags = new Set();
  const sources = [];
  for (const [index, source] of SOURCES.entries()) {
    sources.push(validateSourceGroup(lines, records, index * GROUP_COUNT, source, sessions, tags));
  }
  const readCount = sources.reduce((sum, source) => sum + source.readCount, 0);
  const sampleCount = sources.reduce((sum, source) => sum + source.sampleCount, 0);
  const joint = {
    status: "PASS",
    sourceCount: SOURCES.length,
    readCount,
    sampleCount,
    quarantined: false,
    sources: Object.freeze(sources),
  };
  const last = records.at(-1);
  requireEvidence(
    readCount === 54 &&
      sampleCount === 216 &&
      tags.size === 12 &&
      sessions.size === 3 &&
      hasFields(last, ["mode", "transport", "verification"]) &&
      last.mode === "SIMULATION" &&
      last.transport === "MULTIPROTOCOL" &&
      isDeepStrictEqual(last.verification, joint),
    "联合汇总、独立来源、Tag 数量或生命周期不一致",
  );
  return Object.freeze({ ...joint, tagCount: tags.size, sessionCount: sessions.size });
}

/**
 * 独立连接故障证据：指定来源零批失败，另外两来源必须完整通过原单协议契约。
 * 仅验证证据内容；真实故障动作、进程退出与资源归属由后续宿主会话独立验证。
 */
export function validateMultiprotocolFaultEvidence(output, expectedFaultSource) {
  requireEvidence(
    SOURCES.some((source) => source.sourceId === expectedFaultSource),
    "故障专项必须指定固定来源",
  );
  const expectedCount = 2 * GROUP_COUNT + 1;
  requireEvidence(
    typeof output === "string" && Buffer.byteLength(output) <= expectedCount * (MAX_LINE_BYTES + 2),
    "故障证据文本无效或超过字节上限",
  );
  const lines = output.split(/\r?\n/u);
  if (lines.at(-1) === "") lines.pop();
  requireEvidence(lines.length === expectedCount, "故障证据必须恰有三十九行");
  const records = lines.map(parseLine);
  const last = records.at(-1);
  requireEvidence(
    hasFields(last, ["mode", "transport", "verification"]) &&
      last.mode === "SIMULATION" &&
      last.transport === "MULTIPROTOCOL_FAULT" &&
      Array.isArray(last.verification?.sources) &&
      last.verification.sources.length === SOURCES.length,
    "故障证据末尾汇总不一致",
  );
  const sessions = new Set();
  const tags = new Set();
  const sources = [];
  let offset = 0;
  for (const [index, source] of SOURCES.entries()) {
    if (source.sourceId === expectedFaultSource) {
      const runCode = last.verification.sources[index]?.runCode;
      requireEvidence(
        runCode === "CONNECT_FAILED" || runCode === "CONNECT_TIMEOUT",
        "故障来源必须在连接阶段失败",
      );
      sources.push(
        Object.freeze({
          sourceId: source.sourceId,
          status: "FAILED",
          readCount: 0,
          sampleCount: 0,
          levelQualities: [],
          runCode,
          cleanup: "CLOSED",
          quarantined: false,
          retries: 0,
        }),
      );
    } else {
      sources.push(validateSourceGroup(lines, records, offset, source, sessions, tags));
      offset += GROUP_COUNT;
    }
  }
  const verification = {
    status: "FAILED",
    sourceCount: SOURCES.length,
    readCount: sources.reduce((sum, source) => sum + source.readCount, 0),
    sampleCount: sources.reduce((sum, source) => sum + source.sampleCount, 0),
    quarantined: false,
    sources: Object.freeze(sources),
    faultContractVersion: 1,
    scenario: "CONNECT_FAILURE",
    faultSourceId: expectedFaultSource,
  };
  requireEvidence(
    offset === expectedCount - 1 &&
      verification.readCount === 36 &&
      verification.sampleCount === 144 &&
      tags.size === 8 &&
      sessions.size === 2 &&
      isDeepStrictEqual(last.verification, verification),
    "故障汇总、独立健康来源或生命周期不一致",
  );
  return Object.freeze({ ...verification, tagCount: tags.size, sessionCount: sessions.size });
}

/**
 * 复核中途读故障的真实前缀与两个完整健康来源。
 * 仅证明日志内容；宿主仍须独立证明故障动作发生在已确认采样之后。
 */
export function validateMultiprotocolReadFaultEvidence(output, expectedFaultSource) {
  requireEvidence(
    SOURCES.some((source) => source.sourceId === expectedFaultSource),
    "中途读故障专项必须指定固定来源",
  );
  requireEvidence(
    typeof output === "string" &&
      Buffer.byteLength(output) <= (RECORD_COUNT - 1) * (MAX_LINE_BYTES + 2),
    "中途读故障证据文本无效或超过字节上限",
  );
  const lines = output.split(/\r?\n/u);
  if (lines.at(-1) === "") lines.pop();
  const partialCount = lines.length - (2 * GROUP_COUNT + 2);
  requireEvidence(
    partialCount >= 1 && partialCount < BATCH_COUNT,
    "中途读故障必须包含一至十七批前缀",
  );
  const records = lines.map(parseLine);
  const last = records.at(-1);
  requireEvidence(
    hasFields(last, ["mode", "transport", "verification"]) &&
      last.mode === "SIMULATION" &&
      last.transport === "MULTIPROTOCOL_FAULT" &&
      Array.isArray(last.verification?.sources) &&
      last.verification.sources.length === SOURCES.length,
    "中途读故障末尾汇总不一致",
  );
  const sessions = new Set();
  const tags = new Set();
  const sources = [];
  let offset = 0;
  for (const [index, source] of SOURCES.entries()) {
    if (source.sourceId !== expectedFaultSource) {
      sources.push(validateSourceGroup(lines, records, offset, source, sessions, tags));
      offset += GROUP_COUNT;
      continue;
    }
    const group = records.slice(offset, offset + partialCount + 1);
    for (const [position, record] of group.entries()) {
      requireEvidence(
        hasFields(record, [
          "mode",
          "transport",
          position === partialCount ? "verification" : "batch",
        ]) &&
          record.mode === "SIMULATION" &&
          record.transport === source.transport,
        "中途读故障来源前缀顺序或外层不一致",
      );
    }
    let evidence;
    try {
      evidence = source.validatePrefix(lines.slice(offset, offset + partialCount).join("\n"));
    } catch {
      throw new MultiprotocolEvidenceError(
        "三协议联合采集证据未通过：中途读故障单协议前缀：" + source.sourceId,
      );
    }
    registerSourceIdentity(group[0].batch, source.sourceId, sessions, tags);
    const runCode = last.verification.sources[index]?.runCode;
    requireEvidence(
      runCode === "READ_FAILED" || runCode === "READ_TIMEOUT",
      "中途读故障来源必须在读取阶段失败",
    );
    const summary = Object.freeze({
      sourceId: source.sourceId,
      status: "FAILED",
      readCount: evidence.readCount,
      sampleCount: evidence.sampleCount,
      levelQualities: evidence.levelQualities,
      runCode,
      cleanup: "CLOSED",
      quarantined: false,
      retries: 0,
    });
    requireEvidence(
      summary.readCount === partialCount &&
        summary.sampleCount === partialCount * 4 &&
        isDeepStrictEqual(group[partialCount].verification, summary),
      "中途读故障来源汇总与前缀不一致",
    );
    sources.push(summary);
    offset += partialCount + 1;
  }
  const verification = {
    status: "FAILED",
    sourceCount: SOURCES.length,
    readCount: sources.reduce((sum, source) => sum + source.readCount, 0),
    sampleCount: sources.reduce((sum, source) => sum + source.sampleCount, 0),
    quarantined: false,
    sources: Object.freeze(sources),
    faultContractVersion: 1,
    scenario: "READ_FAILURE",
    faultSourceId: expectedFaultSource,
  };
  requireEvidence(
    offset === records.length - 1 &&
      verification.readCount === 36 + partialCount &&
      verification.sampleCount === 144 + partialCount * 4 &&
      tags.size === 12 &&
      sessions.size === 3 &&
      isDeepStrictEqual(last.verification, verification),
    "中途读故障汇总、来源、Tag 或生命周期不一致",
  );
  return Object.freeze({ ...verification, tagCount: tags.size, sessionCount: sessions.size });
}
