import { TextDecoder } from "node:util";
import type { GatewayAcquisitionSample } from "../../../../../packages/core/src/gateway-acquisition.ts";

export const MQTT_LAB_TOPIC = "adui/lab/mqtt/telemetry/v1";
export const MQTT_LAB_MAX_PAYLOAD_BYTES = 2048;
const SESSION_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u;
export const MQTT_LAB_TAG_IDS = Object.freeze([
  "lab.mqtt.running",
  "lab.mqtt.alarm",
  "lab.mqtt.level",
  "lab.mqtt.pressure",
] as const);
const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });

interface MqttLabFrame {
  readonly publisherSessionId: string;
  readonly sequence: number;
  readonly samples: readonly GatewayAcquisitionSample[];
}

function invalidFrame(): never {
  throw new TypeError("MQTT 实验遥测帧不符合固定契约");
}

function hasFields(input: unknown, fields: readonly string[]): input is Record<string, unknown> {
  return (
    input !== null &&
    typeof input === "object" &&
    !Array.isArray(input) &&
    Object.keys(input).length === fields.length &&
    fields.every((field) => Object.hasOwn(input, field))
  );
}

/** 仅解析自有模拟发布端的紧凑 JSON 帧；不是任意生产 MQTT 数据映射器。 */
export function parseMqttLabFrame(
  topic: string,
  payload: Uint8Array,
  qos: number,
  retain: boolean,
): MqttLabFrame {
  if (topic !== MQTT_LAB_TOPIC || qos !== 1 || retain !== false) invalidFrame();
  if (
    !(payload instanceof Uint8Array) ||
    payload.byteLength === 0 ||
    payload.byteLength > MQTT_LAB_MAX_PAYLOAD_BYTES
  ) {
    invalidFrame();
  }
  let input: unknown;
  try {
    const text = decoder.decode(payload);
    input = JSON.parse(text);
    // 固定发布端使用 JSON.stringify；往返不一致拒绝重复键、替代编码和非紧凑输入。
    if (JSON.stringify(input) !== text) invalidFrame();
  } catch {
    return invalidFrame();
  }
  if (!hasFields(input, ["version", "publisherSessionId", "sequence", "samples"])) invalidFrame();
  const { version, publisherSessionId, sequence, samples } = input;
  if (
    version !== 1 ||
    typeof publisherSessionId !== "string" ||
    publisherSessionId.length !== 36 ||
    !SESSION_ID.test(publisherSessionId) ||
    typeof sequence !== "number" ||
    !Number.isSafeInteger(sequence) ||
    sequence < 1 ||
    !Array.isArray(samples) ||
    samples.length !== MQTT_LAB_TAG_IDS.length
  ) {
    invalidFrame();
  }
  const parsed: GatewayAcquisitionSample[] = [];
  for (const [index, tagId] of MQTT_LAB_TAG_IDS.entries()) {
    const sample: unknown = samples[index];
    if (!hasFields(sample, ["tagId", "value", "quality", "sourceTimestamp"])) invalidFrame();
    const { value, quality, sourceTimestamp } = sample;
    if (
      sample.tagId !== tagId ||
      sourceTimestamp !== null ||
      (quality !== "GOOD" && quality !== "UNCERTAIN" && quality !== "BAD") ||
      (quality === "BAD"
        ? value !== null
        : index < 2
          ? typeof value !== "boolean"
          : typeof value !== "number" || !Number.isFinite(value))
    ) {
      invalidFrame();
    }
    if (value !== null && typeof value !== "boolean" && typeof value !== "number") invalidFrame();
    parsed.push(Object.freeze({ tagId, value, quality, sourceTimestamp }));
  }
  return Object.freeze({ publisherSessionId, sequence, samples: Object.freeze(parsed) });
}

/** 每个订阅连接独立持有水位；错误锁定，必须由上层关闭并创建新实例。 */
export class MqttLabFrameGate {
  private last: MqttLabFrame | null = null;
  private failed = false;

  accept(
    topic: string,
    payload: Uint8Array,
    qos: number,
    retain: boolean,
  ): readonly GatewayAcquisitionSample[] | null {
    if (this.failed) throw new Error("MQTT 实验接收会话已失效");
    try {
      const frame = parseMqttLabFrame(topic, payload, qos, retain);
      if (this.last !== null) {
        if (frame.publisherSessionId !== this.last.publisherSessionId) {
          throw new Error("MQTT 实验发布会话已变化");
        }
        if (frame.sequence === this.last.sequence) {
          if (JSON.stringify(frame) === JSON.stringify(this.last)) return null;
          throw new Error("MQTT 实验重复序号内容冲突");
        }
        if (frame.sequence - this.last.sequence !== 1) {
          throw new Error("MQTT 实验发布序号乱序或存在缺口");
        }
      }
      // 订阅可能在发布中途建立，首个完整帧建立本连接基线。
      this.last = frame;
      return frame.samples;
    } catch (error) {
      this.failed = true;
      throw error;
    }
  }
}
