import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
import {
  createMqttLabFrame,
  MQTT_LAB_INTERVAL_MS,
  MQTT_LAB_MAX_PAYLOAD_BYTES,
  MQTT_LAB_TOPIC,
} from "./fixture.mjs";

/** 为连接、发布确认和关闭设置独立门限，并清理本地计时器与取消监听。 */
async function bounded(operation, signal, timeoutMs) {
  let timer;
  let onAbort;
  try {
    return await Promise.race([
      operation,
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error("MQTT 实验操作超时")), timeoutMs);
        onAbort = () => reject(new Error("MQTT 实验操作已停止"));
        signal?.addEventListener("abort", onAbort, { once: true });
        if (signal?.aborted) onAbort();
      }),
    ]);
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", onAbort);
  }
}

/** 同一会话串行发布；分别保留运行故障与关闭故障，清理阶段不覆盖原始诊断。 */
export async function runMqttPublisherSession(client, sessionId, signal) {
  const failures = [];
  const lifetime = new AbortController();
  const stop = () => lifetime.abort();
  signal.addEventListener("abort", stop, { once: true });
  client.on("error", stop);
  client.on("close", stop);
  client.on("disconnect", stop);
  if (signal.aborted) stop();

  try {
    await bounded(once(client, "connect", { signal: lifetime.signal }), lifetime.signal, 3000);
    let sequence = 1;
    while (!lifetime.signal.aborted) {
      if (!client.connected) throw new Error("MQTT 实验连接已断开");
      const payload = Buffer.from(JSON.stringify(createMqttLabFrame(sessionId, sequence)));
      if (payload.length > MQTT_LAB_MAX_PAYLOAD_BYTES) {
        throw new Error("MQTT 模拟帧超过消息大小上限");
      }
      await bounded(
        client.publishAsync(MQTT_LAB_TOPIC, payload, { qos: 1, retain: false }),
        lifetime.signal,
        3000,
      );
      sequence += 1;
      await delay(MQTT_LAB_INTERVAL_MS, undefined, { signal: lifetime.signal });
    }
    if (!signal.aborted) throw new Error("MQTT 实验连接已停止");
  } catch {
    if (!signal.aborted) failures.push(new Error("MQTT 模拟发布失败"));
  }

  stop();
  try {
    await bounded(client.endAsync(true), undefined, 3000);
  } catch {
    failures.push(new Error("MQTT 模拟发布端关闭失败"));
    try {
      client.stream?.destroy();
    } catch {
      failures.push(new Error("MQTT 模拟发布端强制释放失败"));
    }
  } finally {
    signal.removeEventListener("abort", stop);
    client.off("error", stop);
    client.off("close", stop);
    client.off("disconnect", stop);
  }

  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) {
    throw new AggregateError(failures, "MQTT 模拟发布端发生多个故障");
  }
}
