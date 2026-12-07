import { createMqttLabFrame } from "../apps/mqtt-simulator/src/fixture.mjs";

const sourceIds = ["opcua", "modbus", "mqtt"];
const transports = ["OPCUA", "MODBUS_TCP", "MQTT"];
const id = "12345678-1234-4123-8123-123456789abc";
const lifecycle = { runCode: "COMPLETED", cleanup: "CLOSED", quarantined: false, retries: 0 };

/** 独立构造固定来源日志夹具，不调用被测联合校验器或 Gateway 汇总代码。 */
export function createMultiprotocolEvidenceRecords(mqttStart = 1) {
  const records = [];
  const sources = [];
  for (const [index, sourceId] of sourceIds.entries()) {
    const envelope = { mode: "SIMULATION", transport: transports[index] };
    for (let offset = 0; offset < 18; offset += 1) {
      const phase = offset % 6;
      const timestamp = new Date(Date.UTC(2026, 11, 5, 0, 0, offset)).toISOString();
      const quality = ["GOOD", "GOOD", "UNCERTAIN", "BAD", "GOOD", "GOOD"][phase];
      const level = phase === 3 ? null : 40 + phase;
      const sample = (tagId, value, quality, sourceTimestamp) => ({
        tagId,
        value,
        quality,
        sourceTimestamp,
      });
      const samples =
        sourceId === "opcua"
          ? [
              sample("lab.gateway.level", level, quality, level === null ? null : timestamp),
              sample("lab.gateway.running", phase % 2 === 0, "GOOD", timestamp),
              sample("lab.gateway.status", "模拟运行", "GOOD", timestamp),
              sample("lab.gateway.unknown", null, "BAD", null),
            ]
          : sourceId === "modbus"
            ? [
                sample("lab.modbus.running", phase % 2 === 0, "GOOD", null),
                sample("lab.modbus.alarm", phase === 4, "GOOD", null),
                sample("lab.modbus.level", level, quality, null),
                sample("lab.modbus.pressure", 12 + phase * 0.25, "GOOD", null),
              ]
            : createMqttLabFrame(id, mqttStart + offset).samples.map((item) => ({ ...item }));
      records.push({
        ...envelope,
        batch: {
          contractVersion: 1,
          sessionId: sourceId + "-" + id,
          batchSequence: offset + 1,
          kind: offset === 0 ? "snapshot" : "delta",
          samples,
        },
      });
    }
    const summary = {
      status: "PASS",
      readCount: 18,
      sampleCount: 72,
      levelQualities: ["BAD", "GOOD", "UNCERTAIN"],
    };
    records.push({
      ...envelope,
      verification: sourceId === "mqtt" ? { ...summary, ...lifecycle } : summary,
    });
    sources.push({ sourceId, ...summary, ...lifecycle });
  }
  records.push({
    mode: "SIMULATION",
    transport: "MULTIPROTOCOL",
    verification: {
      status: "PASS",
      sourceCount: 3,
      readCount: 54,
      sampleCount: 216,
      quarantined: false,
      sources,
    },
  });
  return records;
}

export function serializeMultiprotocolEvidence(records, separator = "\n") {
  return records.map((record) => JSON.stringify(record)).join(separator) + separator;
}

export function createMultiprotocolFaultEvidenceRecords(id, code = "CONNECT_FAILED") {
  // 独立从固定正常夹具移除故障来源，不调用被测联合校验器。
  const records = createMultiprotocolEvidenceRecords();
  const index = sourceIds.indexOf(id);
  records.splice(index * 19, 19);
  const last = records.at(-1);
  last.transport = "MULTIPROTOCOL_FAULT";
  Object.assign(last.verification, {
    status: "FAILED",
    readCount: 36,
    sampleCount: 144,
    faultContractVersion: 1,
    scenario: "CONNECT_FAILURE",
    faultSourceId: id,
  });
  Object.assign(last.verification.sources[index], {
    status: "FAILED",
    readCount: 0,
    sampleCount: 0,
    levelQualities: [],
    runCode: code,
  });
  return records;
}

/** 独立构造中途读故障夹具，保留实际前缀并复算液位质量。 */
export function createMultiprotocolReadFaultEvidenceRecords(sourceId, count, code = "READ_FAILED") {
  const records = createMultiprotocolEvidenceRecords();
  const index = sourceIds.indexOf(sourceId);
  const start = index * 19;
  const prefix = records.slice(start, start + count);
  const levelQualities = ["BAD", "GOOD", "UNCERTAIN"].filter((quality) =>
    prefix.some((record) => record.batch.samples[index === 0 ? 0 : 2].quality === quality),
  );
  records.splice(start + count, 18 - count);
  const last = records.at(-1);
  last.transport = "MULTIPROTOCOL_FAULT";
  const summary = Object.assign(last.verification.sources[index], {
    status: "FAILED",
    readCount: count,
    sampleCount: count * 4,
    levelQualities,
    runCode: code,
  });
  records[start + count].verification = { ...summary };
  Object.assign(last.verification, {
    status: "FAILED",
    readCount: 36 + count,
    sampleCount: 144 + count * 4,
    faultContractVersion: 1,
    scenario: "READ_FAILURE",
    faultSourceId: sourceId,
  });
  return records;
}
