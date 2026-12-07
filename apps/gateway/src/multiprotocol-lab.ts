import { Buffer } from "node:buffer";
import type { GatewayAcquisitionBatch } from "../../../packages/core/src/gateway-acquisition.ts";
import type { TagDefinitionCatalog } from "../../../packages/core/src/tag-definition.ts";
import type { GatewayAcquisitionHostResult, GatewayAcquisitionSource } from "./acquisition-host.ts";
import type { GatewayScheduleOptions } from "./acquisition-runner.ts";
import { MODBUS_GATEWAY_TAG_IDS } from "./drivers/modbus/modbus-bindings.ts";
import { MqttLabEvidence, MQTT_LAB_BATCH_COUNT } from "./drivers/mqtt/mqtt-lab-evidence.ts";
import { MQTT_LAB_TAG_IDS } from "./drivers/mqtt/mqtt-lab-frame.ts";
import type { ReadonlyGatewayDriver } from "./readonly-driver.ts";

const BATCH_COUNT = 18;
const MAX_LINE_BYTES = 4096;
const SOURCE_IDS = ["opcua", "modbus", "mqtt"] as const;
const REQUIRED_QUALITIES = ["BAD", "GOOD", "UNCERTAIN"] as const;
const SESSION_SUFFIX = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u;
const TRANSPORTS = { opcua: "OPCUA", modbus: "MODBUS_TCP", mqtt: "MQTT" } as const;
const TAG_IDS = {
  opcua: ["lab.gateway.level", "lab.gateway.running", "lab.gateway.status", "lab.gateway.unknown"],
  modbus: MODBUS_GATEWAY_TAG_IDS,
  mqtt: MQTT_LAB_TAG_IDS,
} as const;

export type MultiprotocolLabSourceId = (typeof SOURCE_IDS)[number];

const pollSchedule: GatewayScheduleOptions = Object.freeze({
  intervalMs: 1100,
  operationTimeoutMs: 7000,
  cancellationGraceMs: 500,
  retryBaseMs: 100,
  retryMaxMs: 500,
  maxRetries: 0,
  batchLimit: BATCH_COUNT,
});
const mqttSchedule: GatewayScheduleOptions = Object.freeze({
  ...pollSchedule,
  intervalMs: 0,
  operationTimeoutMs: 4000,
  batchLimit: MQTT_LAB_BATCH_COUNT,
});

function invalidEvidence(): never {
  throw new Error("三协议实验来源采集证据不符合固定契约");
}

function inRange(value: unknown): boolean {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 100;
}

function checkPolledSamples(
  sourceId: "opcua" | "modbus",
  batch: GatewayAcquisitionBatch,
  times: Map<string, number>,
): void {
  for (const [index, sample] of batch.samples.entries()) {
    if (
      (sample.quality !== "GOOD" && sample.quality !== "UNCERTAIN" && sample.quality !== "BAD") ||
      (sample.quality === "BAD" && sample.value !== null)
    )
      invalidEvidence();
    if (sourceId === "opcua") {
      if (sample.quality === "BAD") {
        if (sample.sourceTimestamp !== null) invalidEvidence();
      } else {
        if (typeof sample.sourceTimestamp !== "string") invalidEvidence();
        const timestamp = Date.parse(sample.sourceTimestamp);
        if (
          !Number.isFinite(timestamp) ||
          new Date(timestamp).toISOString() !== sample.sourceTimestamp ||
          timestamp <= (times.get(sample.tagId) ?? -Infinity)
        )
          invalidEvidence();
        times.set(sample.tagId, timestamp);
      }
      if (
        index === 0 &&
        sample.quality !== "BAD" &&
        (typeof sample.value !== "number" || !Number.isFinite(sample.value))
      )
        invalidEvidence();
      if (index === 1 && (sample.quality !== "GOOD" || typeof sample.value !== "boolean"))
        invalidEvidence();
      if (index === 2 && (sample.quality !== "GOOD" || typeof sample.value !== "string"))
        invalidEvidence();
      if (index === 3 && sample.quality !== "BAD") invalidEvidence();
    } else {
      if (sample.sourceTimestamp !== null) invalidEvidence();
      if (index < 2 && (sample.quality !== "GOOD" || typeof sample.value !== "boolean"))
        invalidEvidence();
      if (index === 2 && sample.quality !== "BAD" && !inRange(sample.value)) invalidEvidence();
      if (index === 3 && (sample.quality !== "GOOD" || !inRange(sample.value))) invalidEvidence();
    }
  }
}

function encodeRecord(record: unknown): string {
  const line = JSON.stringify(record);
  if (Buffer.byteLength(line, "utf8") > MAX_LINE_BYTES) invalidEvidence();
  return line;
}

/**
 * 固定三来源实验装配。调用者只提供内部目录和驱动工厂，不解析用户网络配置。
 * 每个来源最多保留十八条有限证据，全部正常关闭后才按来源输出，避免并发部分写入交错。
 */
export function createMultiprotocolLab(
  catalogs: Readonly<Record<MultiprotocolLabSourceId, TagDefinitionCatalog>>,
  createDriver: (sourceId: MultiprotocolLabSourceId) => ReadonlyGatewayDriver,
) {
  let finished = false;
  const mqttEvidence = new MqttLabEvidence();
  const states = SOURCE_IDS.map((sourceId) => ({
    sourceId,
    sessionId: null as string | null,
    records: [] as string[],
    qualities: new Set<string>(),
    times: new Map<string, number>(),
    failed: false,
  }));
  const sources: readonly GatewayAcquisitionSource[] = Object.freeze(
    states.map((state) => {
      const { sourceId } = state;
      const mappedTagIds = TAG_IDS[sourceId];
      const catalog = catalogs[sourceId];
      const actualTagIds = catalog.snapshot().map((tag) => tag.tagId);
      if (
        actualTagIds.length !== mappedTagIds.length ||
        mappedTagIds.some((tagId, index) => actualTagIds[index] !== tagId)
      )
        invalidEvidence();
      const source: GatewayAcquisitionSource = {
        sourceId,
        catalog,
        mappedTagIds: Object.freeze([...mappedTagIds]),
        schedule: sourceId === "mqtt" ? mqttSchedule : pollSchedule,
        createDriver: () => createDriver(sourceId),
        emit: (batch, signal) => {
          try {
            const next = state.records.length + 1;
            if (
              finished ||
              state.failed ||
              signal.aborted ||
              next > BATCH_COUNT ||
              batch.contractVersion !== 1 ||
              !batch.sessionId.startsWith(sourceId + "-") ||
              !SESSION_SUFFIX.test(batch.sessionId.slice(sourceId.length + 1)) ||
              (state.sessionId !== null && batch.sessionId !== state.sessionId) ||
              batch.batchSequence !== next ||
              batch.kind !== (next === 1 ? "snapshot" : "delta") ||
              batch.samples.length !== mappedTagIds.length ||
              mappedTagIds.some((tagId, index) => batch.samples[index]?.tagId !== tagId)
            )
              invalidEvidence();
            if (sourceId === "mqtt") mqttEvidence.accept(batch);
            else checkPolledSamples(sourceId, batch, state.times);
            const level = batch.samples[sourceId === "opcua" ? 0 : 2]!;
            const line = encodeRecord({
              mode: "SIMULATION",
              transport: TRANSPORTS[sourceId],
              batch,
            });
            state.records.push(line);
            state.sessionId = batch.sessionId;
            state.qualities.add(level.quality);
          } catch {
            state.failed = true;
            invalidEvidence();
          }
        },
      };
      return Object.freeze(source);
    }),
  );

  function finish(
    results: readonly GatewayAcquisitionHostResult[],
    interrupted: boolean,
    expectedFaultSource?: MultiprotocolLabSourceId,
    expectedFaultScenario: "CONNECT_FAILURE" | "READ_FAILURE" = "CONNECT_FAILURE",
  ) {
    if (finished) throw new Error("三协议实验不得重复完成");
    finished = true;
    const validResults =
      results.length === states.length &&
      states.every((state, index) => results[index]?.sourceId === state.sourceId);
    const records: string[] = [];
    const summaries = states.map((state, index) => {
      const result = validResults ? results[index]?.result : undefined;
      const readCount = state.records.length;
      const levelQualities = REQUIRED_QUALITIES.filter((quality) => state.qualities.has(quality));
      const sampleCount = readCount * TAG_IDS[state.sourceId].length;
      const mqttVerification =
        state.sourceId === "mqtt" ? mqttEvidence.finish(result, interrupted) : null;
      const passed =
        !interrupted &&
        !state.failed &&
        validResults &&
        readCount === BATCH_COUNT &&
        levelQualities.length === REQUIRED_QUALITIES.length &&
        result?.code === "COMPLETED" &&
        result.cleanup === "CLOSED" &&
        result.quarantined === false &&
        result.deliveredBatches === readCount &&
        result.retries === 0 &&
        (mqttVerification === null || mqttVerification.status === "PASS");
      const status = passed ? "PASS" : "FAILED";
      if (passed) {
        records.push(
          ...state.records,
          encodeRecord({
            mode: "SIMULATION",
            transport: TRANSPORTS[state.sourceId],
            verification: mqttVerification ?? { status, readCount, sampleCount, levelQualities },
          }),
        );
      }
      return Object.freeze({
        sourceId: state.sourceId,
        status,
        readCount,
        sampleCount,
        levelQualities: Object.freeze(levelQualities),
        runCode: result?.code ?? null,
        cleanup: result?.cleanup ?? null,
        quarantined: result?.quarantined ?? null,
        retries: result?.retries ?? null,
      });
    });
    const passed = summaries.every((summary) => summary.status === "PASS");
    const verification = Object.freeze({
      status: passed ? "PASS" : "FAILED",
      sourceCount: states.length,
      readCount: summaries.reduce((sum, item) => sum + item.readCount, 0),
      sampleCount: summaries.reduce((sum, item) => sum + item.sampleCount, 0),
      quarantined: !validResults || results.some((item) => item.result.quarantined),
      sources: Object.freeze(summaries),
    });
    // 故障证据仅供独立显式专项使用；正常入口仍不会输出部分成功记录。
    const faultIndex = states.findIndex((state) => state.sourceId === expectedFaultSource);
    const faultSummary = summaries[faultIndex];
    const faultResult = validResults ? results[faultIndex]?.result : undefined;
    const faultEligible =
      expectedFaultScenario === "CONNECT_FAILURE" &&
      !interrupted &&
      validResults &&
      !verification.quarantined &&
      faultIndex >= 0 &&
      states[faultIndex]?.failed === false &&
      faultSummary?.status === "FAILED" &&
      faultSummary.readCount === 0 &&
      faultSummary.sampleCount === 0 &&
      faultSummary.levelQualities.length === 0 &&
      (faultResult?.code === "CONNECT_FAILED" || faultResult?.code === "CONNECT_TIMEOUT") &&
      faultResult.deliveredBatches === 0 &&
      faultResult.cleanup === "CLOSED" &&
      faultResult.quarantined === false &&
      faultResult.retries === 0 &&
      summaries.every(
        (summary, index) => summary.status === (index === faultIndex ? "FAILED" : "PASS"),
      ) &&
      verification.readCount === 36 &&
      verification.sampleCount === 144;
    let faultRecords = faultEligible
      ? [
          ...records,
          encodeRecord({
            mode: "SIMULATION",
            transport: "MULTIPROTOCOL_FAULT",
            verification: {
              ...verification,
              faultContractVersion: 1,
              scenario: "CONNECT_FAILURE",
              faultSourceId: expectedFaultSource,
            },
          }),
        ]
      : [];
    // 中途读故障保留真实前缀，不允许把零批连接故障或完整采集冒充断线。
    const faultState = states[faultIndex];
    if (
      expectedFaultScenario === "READ_FAILURE" &&
      !interrupted &&
      validResults &&
      !verification.quarantined &&
      faultState !== undefined &&
      !faultState.failed &&
      faultSummary?.status === "FAILED" &&
      faultSummary.readCount > 0 &&
      faultSummary.readCount < BATCH_COUNT &&
      faultSummary.sampleCount === faultSummary.readCount * 4 &&
      (faultResult?.code === "READ_FAILED" || faultResult?.code === "READ_TIMEOUT") &&
      faultResult.deliveredBatches === faultSummary.readCount &&
      faultResult.cleanup === "CLOSED" &&
      faultResult.quarantined === false &&
      faultResult.retries === 0 &&
      summaries.every(
        (summary, index) => summary.status === (index === faultIndex ? "FAILED" : "PASS"),
      ) &&
      verification.readCount === 36 + faultSummary.readCount &&
      verification.sampleCount === 144 + faultSummary.sampleCount
    ) {
      const groupStart = faultIndex * (BATCH_COUNT + 1);
      faultRecords = [
        ...records.slice(0, groupStart),
        ...faultState.records,
        encodeRecord({
          mode: "SIMULATION",
          transport: TRANSPORTS[faultState.sourceId],
          verification: faultSummary,
        }),
        ...records.slice(groupStart),
        encodeRecord({
          mode: "SIMULATION",
          transport: "MULTIPROTOCOL_FAULT",
          verification: {
            ...verification,
            faultContractVersion: 1,
            scenario: "READ_FAILURE",
            faultSourceId: expectedFaultSource,
          },
        }),
      ];
    }
    return Object.freeze({
      records: Object.freeze(passed ? records : []),
      verification,
      faultRecords: Object.freeze(faultRecords),
    });
  }
  return Object.freeze({ sources, finish });
}
