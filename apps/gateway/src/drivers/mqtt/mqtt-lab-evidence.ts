import type { GatewayAcquisitionBatch } from "../../../../../packages/core/src/gateway-acquisition.ts";
import type { GatewayRunResult } from "../../acquisition-runner.ts";
import { MQTT_LAB_TAG_IDS } from "./mqtt-lab-frame.ts";

export const MQTT_LAB_BATCH_COUNT = 18;
const LEVEL_CYCLE = ["GOOD", "GOOD", "UNCERTAIN", "BAD", "GOOD", "GOOD"] as const;
const REQUIRED_QUALITIES = ["BAD", "GOOD", "UNCERTAIN"] as const;
const SESSION_ID = /^mqtt-[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u;

/** 只验证固定模拟发布端的采集证据；不能作为通用生产 MQTT 数据规则。 */
export class MqttLabEvidence {
  private sessionId: string | null = null;
  private nextPhase: number | null = null;
  private readCount = 0;
  private failed = false;
  private readonly qualities = new Set<string>();

  private reject(): never {
    this.failed = true;
    throw new Error("MQTT 实验采集证据不符合固定契约");
  }

  accept(batch: GatewayAcquisitionBatch): void {
    if (
      this.failed ||
      this.readCount >= MQTT_LAB_BATCH_COUNT ||
      batch.contractVersion !== 1 ||
      batch.sessionId.length !== 41 ||
      !SESSION_ID.test(batch.sessionId) ||
      (this.sessionId !== null && batch.sessionId !== this.sessionId) ||
      batch.batchSequence !== this.readCount + 1 ||
      batch.kind !== (this.readCount === 0 ? "snapshot" : "delta") ||
      batch.samples.length !== MQTT_LAB_TAG_IDS.length ||
      batch.samples.some(
        (sample, index) =>
          sample.tagId !== MQTT_LAB_TAG_IDS[index] || sample.sourceTimestamp !== null,
      )
    ) {
      this.reject();
    }
    const running = batch.samples[0]!;
    const alarm = batch.samples[1]!;
    const level = batch.samples[2]!;
    const pressure = batch.samples[3]!;
    if (typeof pressure.value !== "number") this.reject();
    // 订阅可在六步周期中途开始；首帧从压力确定相位，后续必须连续推进。
    const phase = (pressure.value - 12) * 4;
    if (
      !Number.isInteger(phase) ||
      phase < 0 ||
      phase >= LEVEL_CYCLE.length ||
      (this.nextPhase !== null && phase !== this.nextPhase) ||
      pressure.quality !== "GOOD" ||
      running.quality !== "GOOD" ||
      running.value !== (phase % 2 === 0) ||
      alarm.quality !== "GOOD" ||
      alarm.value !== (phase === 4) ||
      level.quality !== LEVEL_CYCLE[phase] ||
      level.value !== (phase === 3 ? null : 40 + phase)
    ) {
      this.reject();
    }
    this.sessionId = batch.sessionId;
    this.nextPhase = (phase + 1) % LEVEL_CYCLE.length;
    this.readCount += 1;
    this.qualities.add(level.quality);
  }

  /** 必须与共享运行器的实际交付及关闭结果同时一致，才能报告通过。 */
  finish(result: GatewayRunResult | undefined, interrupted: boolean) {
    const levelQualities = REQUIRED_QUALITIES.filter((quality) => this.qualities.has(quality));
    const passed =
      !this.failed &&
      !interrupted &&
      this.readCount === MQTT_LAB_BATCH_COUNT &&
      levelQualities.length === REQUIRED_QUALITIES.length &&
      result?.code === "COMPLETED" &&
      result.cleanup === "CLOSED" &&
      !result.quarantined &&
      result.deliveredBatches === this.readCount &&
      result.retries === 0;
    return {
      status: passed ? "PASS" : "FAILED",
      readCount: this.readCount,
      sampleCount: this.readCount * MQTT_LAB_TAG_IDS.length,
      levelQualities,
      runCode: result?.code ?? null,
      cleanup: result?.cleanup ?? null,
      quarantined: result?.quarantined ?? null,
      retries: result?.retries ?? null,
    };
  }
}
