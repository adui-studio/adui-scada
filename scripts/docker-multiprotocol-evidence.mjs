import { Buffer } from "node:buffer";
import { isDeepStrictEqual } from "node:util";
import { validateGatewayEvidence } from "./docker-opcua-lab.mjs";
import { validateModbusEvidence } from "./docker-modbus-lab.mjs";
import { validateMqttGatewayEvidence } from "./docker-mqtt-evidence.mjs";

const BATCH_COUNT = 18;
const GROUP_COUNT = BATCH_COUNT + 1;
const MAX_LINE_BYTES = 4096;
const RECORD_COUNT = 3 * GROUP_COUNT + 1;
const SOURCES = [
  { sourceId: "opcua", transport: "OPCUA", validate: validateGatewayEvidence },
  { sourceId: "modbus", transport: "MODBUS_TCP", validate: validateModbusEvidence },
  { sourceId: "mqtt", transport: "MQTT", validate: validateMqttGatewayEvidence },
];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u;

function requireEvidence(condition, stage) {
  if (!condition) throw new Error("三协议联合采集证据未通过：" + stage);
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

function parseLine(line) {
  requireEvidence(Buffer.byteLength(line) <= MAX_LINE_BYTES, "单行超过字节上限");
  let record;
  try {
    record = JSON.parse(line);
  } catch {
    throw new Error("三协议联合采集证据包含无效 JSON");
  }
  requireEvidence(JSON.stringify(record) === line, "非紧凑编码或重复键");
  return record;
}

/** 外部严格复核全部原始批次；复用单协议校验器，不信任 Gateway 自报的联合 PASS。 */
export function validateMultiprotocolGatewayEvidence(output) {
  requireEvidence(
    typeof output === "string" && Buffer.byteLength(output) <= RECORD_COUNT * (MAX_LINE_BYTES + 2),
    "文本无效或超过字节上限",
  );
  const lines = output.split(/\r?\n/u);
  if (lines.at(-1) === "") lines.pop();
  requireEvidence(lines.length === RECORD_COUNT, "必须恰有五十四批、三个来源汇总和唯一联合汇总");
  const records = lines.map(parseLine);
  const sessions = new Set();
  const tags = new Set();
  const sources = [];
  for (const [index, source] of SOURCES.entries()) {
    const { sourceId, transport, validate } = source;
    const offset = index * GROUP_COUNT;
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
        "来源记录顺序或外层不一致：" + sourceId,
      );
    }
    let evidence;
    try {
      evidence = validate(lines.slice(offset, offset + GROUP_COUNT).join("\n"));
    } catch {
      throw new Error("三协议联合采集证据未通过：单协议复核：" + sourceId);
    }
    const first = group[0].batch;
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
    sources.push(Object.freeze({ sourceId, ...summary, ...lifecycle }));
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
