import { Buffer } from "node:buffer";
import { validateGatewayReadPrefix } from "./docker-opcua-lab.mjs";
import { validateModbusReadPrefix } from "./docker-modbus-lab.mjs";
import { validateMqttReadPrefix } from "./docker-mqtt-evidence.mjs";
import { validateMultiprotocolReadFaultEvidence } from "./docker-multiprotocol-evidence.mjs";

const SOURCES = [
  { id: "opcua", transport: "OPCUA", validate: validateGatewayReadPrefix },
  { id: "modbus", transport: "MODBUS_TCP", validate: validateModbusReadPrefix },
  { id: "mqtt", transport: "MQTT", validate: validateMqttReadPrefix },
];
const PROGRESS = "MULTIPROTOCOL_PROGRESS";
const MAX_LINE_BYTES = 4096;
const MAX_LINES = 111;
const SESSION_SUFFIX = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u;

function requireEvidence(condition, stage) {
  if (!condition) throw new Error("三协议运行中证据未通过：" + stage);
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

function parse(output) {
  requireEvidence(
    typeof output === "string" && Buffer.byteLength(output) <= MAX_LINES * (MAX_LINE_BYTES + 2),
    "文本超出限制",
  );
  const lines = output.split(/\r?\n/u);
  if (lines.at(-1) === "") lines.pop();
  requireEvidence(lines.length <= MAX_LINES, "记录数超出限制");
  const records = lines.map((line) => {
    requireEvidence(Buffer.byteLength(line) <= MAX_LINE_BYTES, "单行超出限制");
    let record;
    try {
      record = JSON.parse(line);
    } catch {
      throw new Error("三协议运行中证据包含无效 JSON");
    }
    requireEvidence(JSON.stringify(record) === line, "记录非紧凑编码或存在重复键");
    return record;
  });
  return { lines, records };
}

function parseProgress(records) {
  const groups = SOURCES.map((source) => ({ source, lines: [], after: 0 }));
  let markerIndex = -1;
  for (const [index, record] of records.entries()) {
    requireEvidence(
      record?.mode === "SIMULATION" && record.transport === PROGRESS,
      "运行中记录外层无效",
    );
    if (hasFields(record, ["mode", "transport", "event"])) {
      requireEvidence(markerIndex < 0 && record.event === "HOST_ACTION_ACK", "动作标记重复或未知");
      markerIndex = index;
      continue;
    }
    requireEvidence(
      hasFields(record, ["mode", "transport", "sourceId", "batch"]),
      "采样记录外层无效",
    );
    const group = groups.find((item) => item.source.id === record.sourceId);
    requireEvidence(group !== undefined && group.lines.length < 18, "来源或批次上限无效");
    const sessionId = record.batch?.sessionId;
    requireEvidence(
      typeof sessionId === "string" &&
        sessionId.startsWith(group.source.id + "-") &&
        SESSION_SUFFIX.test(sessionId.slice(group.source.id.length + 1)),
      "来源会话身份无效",
    );
    group.lines.push(
      JSON.stringify({
        mode: "SIMULATION",
        transport: group.source.transport,
        batch: record.batch,
      }),
    );
    if (markerIndex >= 0) group.after += 1;
  }
  return { groups, markerIndex };
}

/** 宿主停止服务前必须取得三来源已验证前缀，并留出故障后采集窗口。 */
export function validateMultiprotocolProgressPrefix(output) {
  const { records } = parse(output);
  const { groups, markerIndex } = parseProgress(records);
  requireEvidence(markerIndex === -1, "动作前不允许出现动作标记");
  const sources = groups.map(({ source, lines }) => {
    requireEvidence(lines.length <= 16, "已错过安全故障注入窗口");
    if (lines.length > 0) {
      try {
        requireEvidence(
          source.validate(lines.join("\n")).readCount === lines.length,
          "前缀计数不一致",
        );
      } catch {
        throw new Error("三协议运行中证据未通过：单协议前缀：" + source.id);
      }
    }
    return Object.freeze({ sourceId: source.id, readCount: lines.length });
  });
  return Object.freeze({
    ready: sources.every((source) => source.readCount > 0),
    sources: Object.freeze(sources),
  });
}

/** 比较动作前快照、唯一动作通知及完整终态，不依赖宿主与容器墙钟。 */
export function validateMultiprotocolReadFaultTimeline(before, output, expectedFaultSource) {
  const prefix = validateMultiprotocolProgressPrefix(before);
  requireEvidence(prefix.ready, "动作前未确认三个来源均已采样");
  const original = parse(before).lines;
  const { lines, records } = parse(output);
  requireEvidence(
    original.every((line, index) => line === lines[index]),
    "动作前快照发生漂移",
  );
  const finalOffset = records.findIndex((record) => record?.transport !== PROGRESS);
  requireEvidence(finalOffset > original.length, "缺少独立终态证据");
  const { groups, markerIndex } = parseProgress(records.slice(0, finalOffset));
  requireEvidence(markerIndex >= original.length, "动作标记缺失或早于动作前快照");
  const faultEvidence = validateMultiprotocolReadFaultEvidence(
    lines.slice(finalOffset).join("\n"),
    expectedFaultSource,
  );
  const finalRecords = records.slice(finalOffset);
  const sources = groups.map(({ source, lines: progress, after }) => {
    const terminal = finalRecords
      .filter((record) => record?.transport === source.transport && Object.hasOwn(record, "batch"))
      .map((record) => JSON.stringify(record));
    requireEvidence(
      progress.length === terminal.length &&
        progress.every((line, index) => line === terminal[index]),
      "实时批次与终态批次不一致",
    );
    if (source.id !== expectedFaultSource)
      requireEvidence(after >= 2, "健康来源在动作标记后缺少连续采集证据");
    // 第一条可能来自标记前已经开始的读取；只保守确认后续批次。
    return Object.freeze({
      sourceId: source.id,
      afterMarkerCount: after,
      confirmedLaterReadCount: source.id === expectedFaultSource ? 0 : after - 1,
    });
  });
  return Object.freeze({
    faultEvidence,
    beforeSources: prefix.sources,
    afterSources: Object.freeze(sources),
    actionMarkerVerified: true,
  });
}
