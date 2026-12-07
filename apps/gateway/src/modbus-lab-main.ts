import { write } from "node:fs";
import process from "node:process";
import type { GatewayAcquisitionBatch } from "../../../packages/core/src/gateway-acquisition.ts";
import { GatewayAcquisitionHost } from "./acquisition-host.ts";
import { LOCAL_GATEWAY_SCHEDULE, type GatewayScheduleOptions } from "./acquisition-runner.ts";
import { createGatewayAdapter } from "./adapter-registry.ts";
import { createModbusLabCatalog } from "./drivers/modbus/modbus-lab-catalog.ts";
import { MODBUS_GATEWAY_TAG_IDS } from "./drivers/modbus/modbus-bindings.ts";

const BATCH_COUNT = 18;
const SAMPLE_INTERVAL_MS = 1100;
const REQUIRED_QUALITIES = Object.freeze(["BAD", "GOOD", "UNCERTAIN"]);
const schedule: GatewayScheduleOptions = Object.freeze({
  ...LOCAL_GATEWAY_SCHEDULE,
  intervalMs: SAMPLE_INTERVAL_MS,
  operationTimeoutMs: 7000,
  cancellationGraceMs: 500,
  retryBaseMs: 100,
  retryMaxMs: 500,
  maxRetries: 0,
  batchLimit: BATCH_COUNT,
});

let readCount = 0;
let sampleCount = 0;
let sessionId: string | null = null;
const observedQualities = new Set<string>();

function compareStringCodeUnits(left: string, right: string): number {
  if (left < right) return -1;
  if (left > right) return 1;
  return 0;
}

/** 完整写入 JSON 记录；输出失败由 Runner 识别，不重放已尝试批次。 */
async function writeRecord(record: unknown): Promise<void> {
  const bytes = Buffer.from(JSON.stringify(record) + "\n");
  let offset = 0;
  while (offset < bytes.length) {
    const written = await new Promise<number>((resolve, reject) => {
      write(1, bytes, offset, bytes.length - offset, null, (error, bytesWritten) => {
        if (error) reject(error);
        else resolve(bytesWritten);
      });
    });
    if (written <= 0) throw new Error("Modbus TCP 实验输出未能继续写入");
    offset += written;
  }
}

function verifyBatch(batch: GatewayAcquisitionBatch): void {
  if (
    batch.samples.length !== MODBUS_GATEWAY_TAG_IDS.length ||
    batch.samples.some((sample, index) => sample.tagId !== MODBUS_GATEWAY_TAG_IDS[index]) ||
    batch.samples.some((sample) => sample.sourceTimestamp !== null)
  ) {
    throw new Error("Modbus TCP 采集样本不符合固定映射");
  }
  if (
    batch.batchSequence !== readCount + 1 ||
    batch.kind !== (batch.batchSequence === 1 ? "snapshot" : "delta") ||
    (sessionId !== null && batch.sessionId !== sessionId)
  ) {
    throw new Error("Modbus TCP 快照、增量或会话顺序无效");
  }
  sessionId ??= batch.sessionId;

  const running = batch.samples[0]!;
  const alarm = batch.samples[1]!;
  const level = batch.samples[2]!;
  const pressure = batch.samples[3]!;
  if (
    running.quality !== "GOOD" ||
    typeof running.value !== "boolean" ||
    alarm.quality !== "GOOD" ||
    typeof alarm.value !== "boolean" ||
    !["GOOD", "UNCERTAIN", "BAD"].includes(level.quality) ||
    (level.quality === "BAD" ? level.value !== null : typeof level.value !== "number") ||
    (typeof level.value === "number" &&
      (!Number.isFinite(level.value) || level.value < 0 || level.value > 100)) ||
    pressure.quality !== "GOOD" ||
    typeof pressure.value !== "number" ||
    !Number.isFinite(pressure.value) ||
    pressure.value < 0 ||
    pressure.value > 100
  ) {
    throw new Error("Modbus TCP Tag 类型、量程或质量不符合固定契约");
  }
  observedQualities.add(level.quality);
}

const catalog = createModbusLabCatalog();
const host = new GatewayAcquisitionHost(
  [
    {
      sourceId: "modbus",
      catalog,
      mappedTagIds: MODBUS_GATEWAY_TAG_IDS,
      schedule,
      createDriver: () => createGatewayAdapter({ protocol: "modbus", profile: "docker" }),
      emit: async (batch, signal) => {
        if (signal.aborted) throw new Error("Modbus TCP 输出已取消");
        verifyBatch(batch);
        await writeRecord({ mode: "SIMULATION", transport: "MODBUS_TCP", batch });
        readCount += 1;
        sampleCount += batch.samples.length;
      },
    },
  ],
  1,
);

let interrupted = false;
const stop = (): void => {
  interrupted = true;
  host.stop();
};
process.once("SIGINT", stop);
process.once("SIGTERM", stop);

try {
  const results = await host.run();
  const result = results[0]?.result;
  if (result?.quarantined) {
    process.stderr.write("Modbus TCP Gateway 存在未确认资源，实验进程将隔离退出。\n");
    process.exit(1);
  }

  const levelQualities = [...observedQualities].sort(compareStringCodeUnits);
  const passed =
    !interrupted &&
    results.length === 1 &&
    result?.code === "COMPLETED" &&
    result.cleanup === "CLOSED" &&
    !result.quarantined &&
    result.deliveredBatches === BATCH_COUNT &&
    result.retries === 0 &&
    readCount === BATCH_COUNT &&
    sampleCount === BATCH_COUNT * MODBUS_GATEWAY_TAG_IDS.length &&
    levelQualities.length === REQUIRED_QUALITIES.length &&
    levelQualities.every((quality, index) => quality === REQUIRED_QUALITIES[index]);

  await writeRecord({
    mode: "SIMULATION",
    transport: "MODBUS_TCP",
    verification: {
      status: passed ? "PASS" : "FAILED",
      readCount,
      sampleCount,
      levelQualities,
    },
  });
  if (!passed) process.exitCode = 1;
} catch {
  process.stderr.write("Modbus TCP Gateway 实验失败。\n");
  process.exitCode = 1;
} finally {
  process.off("SIGINT", stop);
  process.off("SIGTERM", stop);
}
