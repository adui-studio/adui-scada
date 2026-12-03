import { write } from "node:fs";
import process from "node:process";
import { GatewayAcquisitionHost } from "./acquisition-host.ts";
import {
  LOCAL_GATEWAY_SCHEDULE,
  type GatewayScheduleOptions,
} from "./acquisition-runner.ts";
import { createGatewayAdapter } from "./adapter-registry.ts";
import { createSyntheticGatewayCatalog } from "./synthetic-driver.ts";

const BATCH_COUNT = 18;
const SAMPLE_INTERVAL_MS = 1100;
const REQUIRED_LEVEL_QUALITIES = Object.freeze(["GOOD", "UNCERTAIN", "BAD"]);

function compareStringCodeUnits(left: string, right: string): number {
  if (left < right) return -1;
  if (left > right) return 1;
  return 0;
}

/** 按序写入完整 UTF-8 记录，处理部分写入并响应取消。 */
async function writeRecord(record: unknown, signal: AbortSignal): Promise<void> {
  const bytes = Buffer.from(JSON.stringify(record) + "\n", "utf8");
  let offset = 0;
  while (offset < bytes.length) {
    if (signal.aborted) throw new Error("OPC UA Docker 实验输出已取消");
    const written = await new Promise<number>((resolve, reject) => {
      write(1, bytes, offset, bytes.length - offset, null, (error, count) => {
        if (error) reject(error);
        else resolve(count);
      });
    });
    if (written <= 0) throw new Error("OPC UA Docker 实验输出未推进");
    offset += written;
  }
}

/** 操作超出取消宽限仍未结束时，终止隔离进程而不是复用未确认资源。 */
function terminateIsolated(message: string): Promise<never> {
  return new Promise<never>(() => {
    const watchdog = setTimeout(() => process.exit(1), 100);
    write(2, message, () => {
      clearTimeout(watchdog);
      process.exit(1);
    });
  });
}

async function main(): Promise<void> {
  const catalog = createSyntheticGatewayCatalog();
  const mappedTagIds = catalog.snapshot().map((tag) => tag.tagId);
  const schedule: GatewayScheduleOptions = Object.freeze({
    ...LOCAL_GATEWAY_SCHEDULE,
    intervalMs: SAMPLE_INTERVAL_MS,
    operationTimeoutMs: 7000,
    maxRetries: 0,
    batchLimit: BATCH_COUNT,
  });
  const levelQualities = new Set<string>();
  let readCount = 0;
  let sampleCount = 0;
  let sessionId: string | null = null;
  let verification:
    | { readCount: number; sampleCount: number; levelQualities: string[] }
    | undefined;

  const host = new GatewayAcquisitionHost(
    [
      {
        sourceId: "opcua",
        catalog,
        mappedTagIds,
        schedule,
        createDriver: () =>
          createGatewayAdapter({ protocol: "opcua", profile: "docker" }),
        emit: async (batch, signal) => {
          if (signal.aborted) throw new Error("OPC UA Docker 实验已取消");
          if (
            batch.samples.length !== mappedTagIds.length ||
            mappedTagIds.some((tagId, index) => batch.samples[index]?.tagId !== tagId)
          ) {
            throw new Error("OPC UA 只读采样未完整覆盖固定 Tag 白名单");
          }
          if (sessionId === null) sessionId = batch.sessionId;
          else if (batch.sessionId !== sessionId) throw new Error("OPC UA 采集会话发生变化");
          const expectedSequence = readCount + 1;
          if (
            batch.batchSequence !== expectedSequence ||
            batch.kind !== (expectedSequence === 1 ? "snapshot" : "delta")
          ) {
            throw new Error("OPC UA 采集批次序列不连续");
          }
          const level = batch.samples.find((sample) => sample.tagId === "lab.gateway.level");
          if (!level) throw new Error("OPC UA 液位样本缺失");
          await writeRecord({ mode: "SIMULATION", transport: "OPCUA", batch }, signal);
          readCount += 1;
          sampleCount += batch.samples.length;
          levelQualities.add(level.quality);
        },
      },
    ],
    1,
  );

  const stop = () => host.stop();
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
  try {
    const results = await host.run();
    const result = results[0]?.result;
    if (!result) throw new Error("OPC UA Docker 实验未返回来源结果");
    if (result.quarantined) {
      await terminateIsolated(
        "OPC UA Docker 实验 Gateway 已隔离：" + result.code + "/" + result.cleanup + "。\n",
      );
    }
    if (
      result.code !== "COMPLETED" ||
      result.cleanup !== "CLOSED" ||
      result.deliveredBatches !== BATCH_COUNT ||
      result.retries !== 0
    ) {
      throw new Error("OPC UA Docker 实验运行结果不符合固定预算");
    }
    if (
      sessionId === null ||
      readCount !== BATCH_COUNT ||
      sampleCount !== BATCH_COUNT * mappedTagIds.length
    ) {
      throw new Error("OPC UA Docker 实验采样总数不符合固定契约");
    }
    if (REQUIRED_LEVEL_QUALITIES.some((quality) => !levelQualities.has(quality))) {
      throw new Error("OPC UA 液位样本未覆盖 GOOD、UNCERTAIN、BAD 三种质量");
    }
    verification = {
      readCount,
      sampleCount,
      levelQualities: [...levelQualities].sort(compareStringCodeUnits),
    };
  } catch {
    process.stderr.write("OPC UA Docker 实验 Gateway 采集或证据校验失败。\n");
    process.exitCode = 1;
  } finally {
    process.off("SIGINT", stop);
    process.off("SIGTERM", stop);
  }

  if (verification && process.exitCode !== 1) {
    try {
      await writeRecord(
        {
          mode: "SIMULATION",
          transport: "OPCUA",
          verification: { status: "PASS", ...verification },
        },
        new AbortController().signal,
      );
    } catch {
      process.stderr.write("OPC UA Docker 实验 Gateway 汇总证据输出失败。\n");
      process.exitCode = 1;
    }
  }
}

await main();
