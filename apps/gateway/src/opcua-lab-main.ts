import { randomUUID } from "node:crypto";
import { write } from "node:fs";
import process from "node:process";
import {
  GatewayAcquisitionSession,
  parseGatewayAcquisitionBatch,
} from "../../../packages/core/src/gateway-acquisition.ts";
import { createSyntheticGatewayCatalog } from "./synthetic-driver.ts";
import { createOpcUaLabGatewayDriver } from "./drivers/opcua/opcua-driver.ts";

const BATCH_COUNT = 3;
const SESSION_ID = "opcua-" + randomUUID();

async function writeRecord(record: unknown): Promise<void> {
  const line = Buffer.from(JSON.stringify(record) + "\n", "utf8");
  await new Promise<void>((resolve, reject) => {
    write(1, line, (error) => {
      if (error) reject(error);
      else resolve();
    });
  });
}

const controller = new AbortController();
const stop = () => controller.abort();
process.once("SIGINT", stop);
process.once("SIGTERM", stop);

const catalog = createSyntheticGatewayCatalog();
const mappedTagIds = catalog.snapshot().map((tag) => tag.tagId);
const gate = new GatewayAcquisitionSession(SESSION_ID, catalog, mappedTagIds);
const driver = createOpcUaLabGatewayDriver("docker");

try {
  await driver.connect(controller.signal);
  for (let sequence = 1; sequence <= BATCH_COUNT; sequence += 1) {
    if (controller.signal.aborted) break;
    const samples = await driver.read(controller.signal);
    const batch = parseGatewayAcquisitionBatch({
      contractVersion: 1,
      sessionId: SESSION_ID,
      batchSequence: sequence,
      kind: sequence === 1 ? "snapshot" : "delta",
      samples,
    });
    const accepted = gate.accept(JSON.stringify(batch), new Date().toISOString());
    if (accepted.status !== "ACCEPTED") {
      throw new Error("OPC UA 采集批次未通过共享会话门禁");
    }
    await writeRecord({ mode: "SIMULATION", batch: accepted.batch });
  }
  if (controller.signal.aborted) process.exitCode = 1;
} catch {
  process.stderr.write("OPC UA Docker 实验 Gateway 采集失败。\n");
  process.exitCode = 1;
} finally {
  gate.close();
  try {
    await driver.close();
  } catch {
    process.stderr.write("OPC UA Docker 实验 Gateway 资源关闭失败。\n");
    process.exitCode = 1;
  }
  process.off("SIGINT", stop);
  process.off("SIGTERM", stop);
}
