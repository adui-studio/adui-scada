import { randomUUID } from "node:crypto";
import { write } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import process from "node:process";
import {
  GatewayAcquisitionSession,
  parseGatewayAcquisitionBatch,
} from "../../../packages/core/src/gateway-acquisition.ts";
import { createSyntheticGatewayCatalog } from "./synthetic-driver.ts";
import { createOpcUaLabGatewayDriver } from "./drivers/opcua/opcua-driver.ts";

const BATCH_COUNT = 18;
const SAMPLE_INTERVAL_MS = 1100;
const REQUIRED_LEVEL_QUALITIES = Object.freeze(["GOOD", "UNCERTAIN", "BAD"]);
const SESSION_ID = "opcua-" + randomUUID();

/** 按 UTF-16 码元顺序比较字符串，保持默认字典序。 */
function compareStringCodeUnits(left: string, right: string): number {
  if (left < right) return -1;
  if (left > right) return 1;
  return 0;
}

async function writeRecord(record: unknown): Promise<void> {
  const line = Buffer.from(JSON.stringify(record) + "\n", "utf8");
  await new Promise<void>((resolve, reject) =>
    write(1, line, (error) => (error ? reject(error) : resolve())),
  );
}

const controller = new AbortController();
const stop = () => controller.abort();
process.once("SIGINT", stop);
process.once("SIGTERM", stop);
const catalog = createSyntheticGatewayCatalog();
const mappedTagIds = catalog.snapshot().map((tag) => tag.tagId);
const gate = new GatewayAcquisitionSession(SESSION_ID, catalog, mappedTagIds);
const driver = createOpcUaLabGatewayDriver("docker");
let verification: { readCount: number; sampleCount: number; levelQualities: string[] } | undefined;
let failed = false;

try {
  await driver.connect(controller.signal);
  const levelQualities = new Set<string>();
  let sampleCount = 0;
  for (let sequence = 1; sequence <= BATCH_COUNT; sequence += 1) {
    if (controller.signal.aborted) throw new Error("OPC UA Docker 实验已取消");
    const samples = await driver.read(controller.signal);
    if (
      samples.length !== mappedTagIds.length ||
      mappedTagIds.some((tagId, index) => samples[index]?.tagId !== tagId)
    ) {
      throw new Error("OPC UA 只读采样未完整覆盖固定 Tag 白名单");
    }
    const level = samples.find((sample) => sample.tagId === "lab.gateway.level");
    if (!level) throw new Error("OPC UA 液位样本缺失");
    levelQualities.add(level.quality);
    sampleCount += samples.length;
    const batch = parseGatewayAcquisitionBatch({
      contractVersion: 1,
      sessionId: SESSION_ID,
      batchSequence: sequence,
      kind: sequence === 1 ? "snapshot" : "delta",
      samples,
    });
    const accepted = gate.accept(JSON.stringify(batch), new Date().toISOString());
    if (accepted.status !== "ACCEPTED") throw new Error("OPC UA 采集批次未通过共享会话门禁");
    await writeRecord({ mode: "SIMULATION", transport: "OPCUA", batch: accepted.batch });
    if (sequence < BATCH_COUNT)
      await delay(SAMPLE_INTERVAL_MS, undefined, { signal: controller.signal });
  }
  if (controller.signal.aborted) throw new Error("OPC UA Docker 实验已取消");
  if (sampleCount !== BATCH_COUNT * mappedTagIds.length)
    throw new Error("OPC UA Docker 实验采样总数不符合固定契约");
  if (REQUIRED_LEVEL_QUALITIES.some((quality) => !levelQualities.has(quality)))
    throw new Error("OPC UA 液位样本未覆盖 GOOD、UNCERTAIN、BAD 三种质量");
  verification = {
    readCount: BATCH_COUNT,
    sampleCount,
    levelQualities: [...levelQualities].sort(compareStringCodeUnits),
  };
} catch {
  failed = true;
  process.stderr.write("OPC UA Docker 实验 Gateway 采集或证据校验失败。\n");
  process.exitCode = 1;
} finally {
  try {
    gate.close();
  } catch {
    failed = true;
    process.stderr.write("OPC UA Docker 实验 Gateway 会话门禁关闭失败。\n");
    process.exitCode = 1;
  }
  try {
    await driver.close();
  } catch {
    failed = true;
    process.stderr.write("OPC UA Docker 实验 Gateway 资源关闭失败。\n");
    process.exitCode = 1;
  }
  process.off("SIGINT", stop);
  process.off("SIGTERM", stop);
}
if (!failed && verification) {
  try {
    await writeRecord({
      mode: "SIMULATION",
      transport: "OPCUA",
      verification: { status: "PASS", ...verification },
    });
  } catch {
    process.stderr.write("OPC UA Docker 实验 Gateway 汇总证据输出失败。\n");
    process.exitCode = 1;
  }
}
