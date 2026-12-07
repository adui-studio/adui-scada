import { Buffer } from "node:buffer";
import type { GatewayAcquisitionSample } from "../../../../../packages/core/src/gateway-acquisition.ts";
import type { ReadonlyGatewayDriver } from "../../readonly-driver.ts";
import { SparkplugLabFrameGate, SPARKPLUG_LAB_TOPICS } from "./sparkplug-lab-frame.ts";

const FIXTURE_TIME = 1700000000000;
const MAX_READS = 64;

/** 固定离线发布角色使用 Protobuf 字段编码，不开放任意 Topic 或控制报文。 */
function varint(value: number): Buffer {
  const bytes: number[] = [];
  while (value >= 128) {
    bytes.push((value % 128) | 128);
    value = Math.floor(value / 128);
  }
  bytes.push(value);
  return Buffer.from(bytes);
}

function uint(id: number, value: number): Buffer {
  return Buffer.concat([varint(id * 8), varint(value)]);
}

function blob(id: number, value: Buffer): Buffer {
  return Buffer.concat([varint(id * 8 + 2), varint(value.length), value]);
}

function payload(seq: number, metrics: Buffer[]): Buffer {
  return Buffer.concat([
    uint(1, FIXTURE_TIME + seq),
    ...metrics.map((metric) => blob(2, metric)),
    uint(3, seq),
  ]);
}

function nodeBirth(): Buffer {
  return payload(0, [
    Buffer.concat([
      blob(1, Buffer.from("bdSeq")),
      uint(2, 1),
      uint(3, FIXTURE_TIME),
      uint(4, 8),
      uint(11, 0),
    ]),
    Buffer.concat([
      blob(1, Buffer.from("Node Control/Rebirth")),
      uint(2, 2),
      uint(3, FIXTURE_TIME),
      uint(4, 11),
      uint(14, 0),
    ]),
  ]);
}

function deviceData(seq: number): Buffer {
  const metric = [uint(2, 3), uint(3, FIXTURE_TIME + seq)];
  if (seq === 1) {
    metric.unshift(blob(1, Buffer.from("Level")));
    metric.push(uint(4, 9));
  }
  const value = Buffer.alloc(5);
  value[0] = 0x65;
  value.writeFloatLE(20 + seq, 1);
  metric.push(value);
  return payload(seq, [Buffer.concat(metric)]);
}

/** 仅在进程内验证固定报文，未装配 MQTT 客户端、Broker 或生产设备。 */
export function createSparkplugLabGatewayDriver(profile: unknown): ReadonlyGatewayDriver {
  if (profile !== "offline") throw new TypeError("Sparkplug B 离线实验配置无效");
  const gate = new SparkplugLabFrameGate();
  let state: "NEW" | "OPEN" | "CLOSED" = "NEW";
  let count = 0;
  let reading = false;
  function close(): Promise<void> {
    state = "CLOSED";
    gate.close();
    return Promise.resolve();
  }
  return {
    connect(signal: AbortSignal): Promise<void> {
      if (state !== "NEW" || signal.aborted)
        return Promise.reject(new Error("Sparkplug B 离线连接状态无效"));
      try {
        gate.accept(SPARKPLUG_LAB_TOPICS.NBIRTH, nodeBirth(), 0, false);
        state = "OPEN";
        return Promise.resolve();
      } catch {
        state = "CLOSED";
        gate.close();
        return Promise.reject(new Error("Sparkplug B 离线启动失败"));
      }
    },
    async read(signal: AbortSignal): Promise<readonly GatewayAcquisitionSample[]> {
      if (state !== "OPEN" || reading || signal.aborted)
        throw new Error("Sparkplug B 离线读取状态无效");
      reading = true;
      try {
        await Promise.resolve();
        if (state !== "OPEN" || signal.aborted) throw new Error("Sparkplug B 离线读取已取消");
        if (count >= MAX_READS) throw new Error("Sparkplug B 离线采样次数耗尽");
        const seq = count + 1;
        const samples = gate.accept(
          seq === 1 ? SPARKPLUG_LAB_TOPICS.DBIRTH : SPARKPLUG_LAB_TOPICS.DDATA,
          deviceData(seq),
          0,
          false,
        );
        if (!samples) throw new Error("Sparkplug B 离线样本缺失");
        count = seq;
        return samples;
      } catch (error) {
        await close();
        throw error;
      } finally {
        reading = false;
      }
    },
    close,
  };
}
