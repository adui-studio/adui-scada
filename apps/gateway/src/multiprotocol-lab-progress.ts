import { Buffer } from "node:buffer";
import type { GatewayAcquisitionBatch } from "../../../packages/core/src/gateway-acquisition.ts";

/** 三来源各自串行等待，最多三个采样写入和一个动作标记同时排队。 */
export function createMultiprotocolProgressWriter(writeRecord: (line: string) => Promise<void>) {
  let tail = Promise.resolve();
  let pending = 0;
  let batchCount = 0;
  let marked = false;
  let sealed = false;
  let failed = false;

  function reject(): never {
    failed = true;
    throw new Error("三协议运行中证据通道无效");
  }

  async function enqueue(record: object, signal?: AbortSignal): Promise<void> {
    if (sealed || failed || signal?.aborted || pending >= 4) reject();
    const line = JSON.stringify(record);
    if (Buffer.byteLength(line, "utf8") > 4096) reject();
    pending += 1;
    const task = tail.then(async () => {
      if (failed || signal?.aborted) reject();
      await writeRecord(line);
      if (signal?.aborted) reject();
    });
    tail = task.then(
      () => {
        pending -= 1;
      },
      () => {
        pending -= 1;
        failed = true;
      },
    );
    await task;
  }

  async function batch(sourceId: string, value: GatewayAcquisitionBatch, signal: AbortSignal) {
    if (sourceId !== "opcua" && sourceId !== "modbus" && sourceId !== "mqtt") reject();
    if (batchCount >= 54) reject();
    batchCount += 1;
    await enqueue(
      { mode: "SIMULATION", transport: "MULTIPROTOCOL_PROGRESS", sourceId, batch: value },
      signal,
    );
  }

  /** 仅表示收到宿主动作通知；宿主仍需独立证明实际停止动作。 */
  async function mark() {
    if (marked) reject();
    marked = true;
    await enqueue({
      mode: "SIMULATION",
      transport: "MULTIPROTOCOL_PROGRESS",
      event: "HOST_ACTION_ACK",
    });
  }

  async function seal() {
    if (sealed) reject();
    sealed = true;
    await tail;
    if (failed || !marked) reject();
  }

  return Object.freeze({ batch, mark, seal });
}
