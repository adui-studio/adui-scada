import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
import { connect } from "mqtt";
import {
  createMqttLabFrame,
  createMqttPublisherConnection,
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

/** 独立模拟发布进程：同一会话串行 QoS 1，断线或失败即停止，不补发旧帧。 */
export async function runMqttLabPublisher(profile, password, signal) {
  if (signal.aborted) return;
  const sessionId = randomUUID();
  const { url, options } = createMqttPublisherConnection(profile, password, sessionId);
  const client = connect(url, options);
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
    if (!signal.aborted) throw new Error("MQTT 模拟发布失败");
  } finally {
    stop();
    try {
      await bounded(client.endAsync(true), undefined, 3000);
    } catch {
      client.stream?.destroy();
      throw new Error("MQTT 模拟发布端关闭失败");
    } finally {
      signal.removeEventListener("abort", stop);
      client.off("error", stop);
      client.off("close", stop);
      client.off("disconnect", stop);
    }
  }
}
