import { Buffer } from "node:buffer";
import type { GatewayAcquisitionSample } from "../../../../../packages/core/src/gateway-acquisition.ts";

export const SPARKPLUG_LAB_TAG_ID = "lab.sparkplug.level";
export const SPARKPLUG_LAB_TOPICS = Object.freeze({
  NBIRTH: "spBv1.0/ADuiLab/NBIRTH/Node",
  DBIRTH: "spBv1.0/ADuiLab/DBIRTH/Node/Device",
  DDATA: "spBv1.0/ADuiLab/DDATA/Node/Device",
  NDEATH: "spBv1.0/ADuiLab/NDEATH/Node",
  DDEATH: "spBv1.0/ADuiLab/DDEATH/Node/Device",
});

type Field = { id: number; wire: number; value: number | Buffer };
const MAX_BYTES = 512;
const MAX_MESSAGES = 512;

function invalid(): never {
  throw new Error("Sparkplug B 固定实验报文无效");
}

/** 有界的固定 Protobuf 子集，不接受未知扩展、非最短整数或任意嵌套。 */
function fields(input: Buffer): Field[] {
  if (!Buffer.isBuffer(input) || input.length === 0 || input.length > MAX_BYTES) invalid();
  let offset = 0;
  function varint(): number {
    let value = 0;
    for (let index = 0; index < 8; index += 1) {
      if (offset >= input.length) invalid();
      const byte = input.readUInt8(offset);
      offset += 1;
      value += (byte & 127) * 2 ** (7 * index);
      if (!Number.isSafeInteger(value)) invalid();
      if (byte < 128) {
        if (index > 0 && byte === 0) invalid();
        return value;
      }
    }
    return invalid();
  }
  const result: Field[] = [];
  while (offset < input.length) {
    if (result.length >= 8) invalid();
    const key = varint();
    const id = Math.floor(key / 8);
    const wire = key % 8;
    if (id < 1 || id > 14) invalid();
    if (wire === 0) {
      result.push({ id, wire, value: varint() });
    } else if (wire === 2 || wire === 5) {
      const size = wire === 2 ? varint() : 4;
      if (size > input.length - offset) invalid();
      result.push({ id, wire, value: input.subarray(offset, offset + size) });
      offset += size;
    } else {
      invalid();
    }
  }
  return result;
}

function one(list: Field[], id: number, wire: number): Field {
  const matching = list.filter((field) => field.id === id);
  const field = matching[0];
  if (matching.length !== 1 || !field || field.wire !== wire) return invalid();
  return field;
}

function uint(list: Field[], id: number): number {
  const value = one(list, id, 0).value;
  return typeof value === "number" ? value : invalid();
}

function bytes(list: Field[], id: number, wire = 2): Buffer {
  const value = one(list, id, wire).value;
  return Buffer.isBuffer(value) ? value : invalid();
}

function exact(list: Field[], ids: readonly number[]): void {
  if (
    list.length !== ids.length ||
    ids.some((id) => list.filter((field) => field.id === id).length !== 1)
  )
    invalid();
}

function named(list: Field[], name: string): boolean {
  return bytes(list, 1).equals(Buffer.from(name, "utf8"));
}

function sample(value: number | null): readonly GatewayAcquisitionSample[] {
  return Object.freeze([
    Object.freeze({
      tagId: SPARKPLUG_LAB_TAG_ID,
      value,
      quality: value === null ? ("BAD" as const) : ("GOOD" as const),
      sourceTimestamp: null,
    }),
  ]);
}

/** 固定节点和设备的离线接收门禁；不发送控制、重生请求或网络订阅。 */
export class SparkplugLabFrameGate {
  private state: "NEW" | "NODE" | "DEVICE" | "CLOSED" = "NEW";
  private bdSeq = -1;
  private seq = -1;
  private timestamp = 0;
  private messages = 0;

  get terminal(): boolean {
    return this.state === "CLOSED";
  }

  close(): void {
    this.state = "CLOSED";
  }

  accept(
    topic: string,
    payload: Buffer,
    qos: number,
    retain: boolean,
  ): readonly GatewayAcquisitionSample[] | null {
    if (this.state === "CLOSED") throw new Error("Sparkplug B 固定实验会话已关闭");
    try {
      if (this.messages >= MAX_MESSAGES) throw new Error("Sparkplug B 固定实验消息预算耗尽");
      this.messages += 1;
      if (retain !== false || qos !== (topic === SPARKPLUG_LAB_TOPICS.NDEATH ? 1 : 0)) invalid();
      const list = fields(payload);
      if (list.some((field) => ![1, 2, 3].includes(field.id))) invalid();
      const metrics = list
        .filter((field) => field.id === 2)
        .map((field) => {
          if (field.wire !== 2 || !Buffer.isBuffer(field.value)) return invalid();
          return fields(field.value);
        });
      if (topic === SPARKPLUG_LAB_TOPICS.NDEATH) {
        if (this.state === "NEW" || list.some((field) => field.id === 3) || metrics.length !== 1)
          invalid();
        if (list.some((field) => field.id === 1)) uint(list, 1);
        const metric = metrics[0];
        if (!metric) return invalid();
        exact(metric, metric.some((field) => field.id === 3) ? [1, 3, 4, 11] : [1, 4, 11]);
        if (metric.some((field) => field.id === 3)) uint(metric, 3);
        if (!named(metric, "bdSeq") || uint(metric, 4) !== 8) invalid();
        const bdSeq = uint(metric, 11);
        if (bdSeq > 255) invalid();
        // Will 的时间可能早于当前数据；仅使用 bdSeq 关联，不刷新数据水位。
        if (bdSeq !== this.bdSeq) return null;
        const active = this.state === "DEVICE";
        this.close();
        return active ? sample(null) : null;
      }
      const seq = uint(list, 3);
      const timestamp = uint(list, 1);
      if (seq > 255 || seq !== (this.seq + 1) % 256 || timestamp <= this.timestamp) invalid();
      if (topic === SPARKPLUG_LAB_TOPICS.NBIRTH) {
        if (this.state !== "NEW" || metrics.length !== 2) invalid();
        const bd = metrics.find((metric) => named(metric, "bdSeq"));
        const rebirth = metrics.find((metric) => named(metric, "Node Control/Rebirth"));
        if (!bd || !rebirth) return invalid();
        exact(bd, [1, 2, 3, 4, 11]);
        exact(rebirth, [1, 2, 3, 4, 14]);
        const bdSeq = uint(bd, 11);
        if (
          bdSeq > 255 ||
          uint(bd, 2) !== 1 ||
          uint(bd, 3) !== timestamp ||
          uint(bd, 4) !== 8 ||
          uint(rebirth, 2) !== 2 ||
          uint(rebirth, 3) !== timestamp ||
          uint(rebirth, 4) !== 11 ||
          uint(rebirth, 14) !== 0
        )
          invalid();
        this.bdSeq = bdSeq;
        this.state = "NODE";
        this.seq = seq;
        this.timestamp = timestamp;
        return null;
      }
      if (topic === SPARKPLUG_LAB_TOPICS.DDEATH) {
        if (this.state !== "DEVICE" || metrics.length !== 0) invalid();
        this.close();
        return sample(null);
      }
      const birth = topic === SPARKPLUG_LAB_TOPICS.DBIRTH;
      if (
        (!birth && topic !== SPARKPLUG_LAB_TOPICS.DDATA) ||
        this.state !== (birth ? "NODE" : "DEVICE") ||
        metrics.length !== 1
      )
        invalid();
      const metric = metrics[0];
      if (!metric) return invalid();
      exact(metric, birth ? [1, 2, 3, 4, 12] : [2, 3, 12]);
      if (birth && (!named(metric, "Level") || uint(metric, 4) !== 9)) invalid();
      if (uint(metric, 2) !== 3 || uint(metric, 3) !== timestamp) invalid();
      const value = bytes(metric, 12, 5).readFloatLE(0);
      if (!Number.isFinite(value) || value < 0 || value > 100) invalid();
      this.state = "DEVICE";
      this.seq = seq;
      this.timestamp = timestamp;
      return sample(value);
    } catch (error) {
      this.close();
      throw error;
    }
  }
}
