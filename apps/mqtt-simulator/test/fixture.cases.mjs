import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  createMqttLabFrame,
  createMqttPublisherConnection,
  MQTT_LAB_MAX_PAYLOAD_BYTES,
  MQTT_LAB_TOPIC,
} from "../src/fixture.mjs";

const sessionId = "12345678-1234-4123-8123-123456789abc";
const password = "x".repeat(43);

void test("MQTT 六步完整遥测帧保留序号、质量、类型与空源时间", () => {
  const qualities = ["GOOD", "GOOD", "UNCERTAIN", "BAD", "GOOD", "GOOD"];
  for (let sequence = 1; sequence <= 18; sequence += 1) {
    const phase = (sequence - 1) % 6;
    const frame = createMqttLabFrame(sessionId, sequence);
    assert.deepEqual(frame, {
      version: 1,
      publisherSessionId: sessionId,
      sequence,
      samples: [
        {
          tagId: "lab.mqtt.running",
          value: phase % 2 === 0,
          quality: "GOOD",
          sourceTimestamp: null,
        },
        { tagId: "lab.mqtt.alarm", value: phase === 4, quality: "GOOD", sourceTimestamp: null },
        {
          tagId: "lab.mqtt.level",
          value: phase === 3 ? null : 40 + phase,
          quality: qualities[phase],
          sourceTimestamp: null,
        },
        {
          tagId: "lab.mqtt.pressure",
          value: 12 + phase * 0.25,
          quality: "GOOD",
          sourceTimestamp: null,
        },
      ],
    });
    assert.ok(Object.isFrozen(frame));
    assert.ok(Object.isFrozen(frame.samples));
    assert.ok(frame.samples.every(Object.isFrozen));
    assert.ok(Buffer.byteLength(JSON.stringify(frame)) <= MQTT_LAB_MAX_PAYLOAD_BYTES);
  }
});

void test("MQTT 帧拒绝无效会话和非正安全序号", () => {
  for (const sequence of [0, -1, 1.5, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
    assert.throws(() => createMqttLabFrame(sessionId, sequence), /正安全整数/u);
  }
  for (const value of [null, "", "not-a-uuid", sessionId + "\n"]) {
    assert.throws(() => createMqttLabFrame(value, 1), /UUID v4/u);
  }
  assert.equal(
    createMqttLabFrame(sessionId, Number.MAX_SAFE_INTEGER).sequence,
    Number.MAX_SAFE_INTEGER,
  );
});

void test("MQTT 发布配置仅允许固定端点与实验身份，不启用自动重连或重订阅", () => {
  assert.equal(MQTT_LAB_TOPIC, "adui/lab/mqtt/telemetry/v1");
  for (const [profile, expectedUrl] of [
    ["local", "mqtt://127.0.0.1:18883"],
    ["docker", "mqtt://mqtt-broker:1883"],
  ]) {
    const { url, options } = createMqttPublisherConnection(profile, password, sessionId);
    assert.equal(url, expectedUrl);
    assert.equal(options.protocolVersion, 5);
    assert.equal(options.username, "lab-publisher");
    assert.equal(options.clientId, `adui-pub-${sessionId}`);
    assert.equal(options.clean, true);
    assert.equal(options.reconnectPeriod, 0);
    assert.equal(options.resubscribe, false);
    assert.equal(options.queueQoSZero, false);
    assert.equal(options.socksProxy, "");
    assert.equal(options.properties.sessionExpiryInterval, 0);
  }
  assert.throws(
    () => createMqttPublisherConnection("mqtt://other", password, sessionId),
    /profile 无效/u,
  );
  assert.throws(() => createMqttPublisherConnection("local", "", sessionId), /凭据格式无效/u);
  assert.throws(
    () => createMqttPublisherConnection("local", password + "\n", sessionId),
    /凭据格式无效/u,
  );
});

void test("MQTT Broker 候选静态配置固定摘要、身份权限与资源边界", () => {
  const read = (path) =>
    readFileSync(new URL("../../../deploy/docker/" + path, import.meta.url), "utf8");
  const lines = (text) =>
    text.split(/\r?\n/u).filter((line) => line.trim() && !line.startsWith("#"));
  assert.deepEqual(lines(read("mqtt-broker/scada-mqtt.acl")), [
    "user lab-publisher",
    "topic write " + MQTT_LAB_TOPIC,
    "user lab-gateway",
    "topic read " + MQTT_LAB_TOPIC,
  ]);
  const config = lines(read("mqtt-broker/mosquitto.conf"));
  for (const entry of [
    "listener 1883",
    "protocol mqtt",
    "allow_anonymous false",
    "persistence false",
    "retain_available false",
    "max_qos 1",
    "max_packet_size 4096",
    "max_connections 4",
    "max_inflight_messages 1",
    "max_queued_messages 8",
    "global_plugin /usr/lib/mosquitto_password_file.so",
    "global_plugin /usr/lib/mosquitto_acl_file.so",
  ])
    assert.ok(config.includes(entry), `Broker 缺少固定配置：${entry}`);
  assert.equal(config.filter((line) => line.startsWith("listener ")).length, 1);
  const dockerfile = lines(read("Dockerfile.mqtt-broker-lab"));
  assert.ok(
    dockerfile.includes(
      "FROM eclipse-mosquitto:2.1.4-alpine@sha256:fa12172a051310efe5bcb7a6a11b77bd5faacb82cbacd7742aa758bf024fd8e4",
    ),
  );
  assert.ok(dockerfile.includes("USER 1883:1883"));
  const startup = read("mqtt-broker/start.sh");
  assert.ok(startup.includes("for directory in /tmp /mosquitto/data /mosquitto/log; do"));
  assert.ok(startup.includes(' $3 == "tmpfs"'.trimStart()));
  assert.ok(startup.includes("/proc/mounts || fail"));
});
