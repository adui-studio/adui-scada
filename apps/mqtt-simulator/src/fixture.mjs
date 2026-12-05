export const MQTT_LAB_TOPIC = "adui/lab/mqtt/telemetry/v1";
export const MQTT_LAB_MAX_PAYLOAD_BYTES = 2048;
export const MQTT_LAB_INTERVAL_MS = 1000;
const LEVEL_QUALITY = Object.freeze(["GOOD", "GOOD", "UNCERTAIN", "BAD", "GOOD", "GOOD"]);
const SESSION_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u;

/** 生成固定六步完整帧，序号从 1 开始，不伪造设备源时间。 */
export function createMqttLabFrame(publisherSessionId, sequence) {
  if (
    typeof publisherSessionId !== "string" ||
    publisherSessionId.length !== 36 ||
    !SESSION_ID.test(publisherSessionId)
  ) {
    throw new TypeError("MQTT 发布会话必须为规范 UUID v4");
  }
  if (!Number.isSafeInteger(sequence) || sequence < 1) {
    throw new RangeError("MQTT 发布序号必须为正安全整数");
  }
  const phase = (sequence - 1) % LEVEL_QUALITY.length;
  const sample = (tagId, value, quality = "GOOD") =>
    Object.freeze({ tagId, value, quality, sourceTimestamp: null });
  return Object.freeze({
    version: 1,
    publisherSessionId,
    sequence,
    samples: Object.freeze([
      sample("lab.mqtt.running", phase % 2 === 0),
      sample("lab.mqtt.alarm", phase === 4),
      sample("lab.mqtt.level", phase === 3 ? null : 40 + phase, LEVEL_QUALITY[phase]),
      sample("lab.mqtt.pressure", 12 + phase * 0.25),
    ]),
  });
}

/** 只允许固定实验端点、发布身份和 MQTT 5 会话，不接受外部 URL 或 Topic。 */
export function createMqttPublisherConnection(profile, password, publisherSessionId) {
  if (profile !== "local" && profile !== "docker") {
    throw new TypeError("MQTT 模拟发布端 profile 无效");
  }
  if (
    typeof password !== "string" ||
    password.length !== 43 ||
    !/^[A-Za-z0-9_-]{43}$/u.test(password)
  ) {
    throw new TypeError("MQTT 实验凭据格式无效");
  }
  if (
    typeof publisherSessionId !== "string" ||
    publisherSessionId.length !== 36 ||
    !SESSION_ID.test(publisherSessionId)
  ) {
    throw new TypeError("MQTT 发布会话必须为规范 UUID v4");
  }
  return {
    url: profile === "local" ? "mqtt://127.0.0.1:18883" : "mqtt://mqtt-broker:1883",
    options: {
      protocolVersion: 5,
      clientId: `adui-pub-${publisherSessionId}`,
      username: "lab-publisher",
      password,
      clean: true,
      keepalive: 10,
      connectTimeout: 3000,
      reconnectPeriod: 0,
      resubscribe: false,
      queueQoSZero: false,
      socksProxy: "",
      properties: { sessionExpiryInterval: 0 },
      log: () => undefined,
    },
  };
}
