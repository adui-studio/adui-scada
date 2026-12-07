import assert from "node:assert/strict";
import test from "node:test";
import {
  MQTT_LAB_MAX_PAYLOAD_BYTES,
  MQTT_LAB_TOPIC,
  MqttLabFrameGate,
  parseMqttLabFrame,
} from "../src/drivers/mqtt/mqtt-lab-frame.ts";
import {
  createMqttLabFrame,
  MQTT_LAB_MAX_PAYLOAD_BYTES as PUBLISHER_MAX_PAYLOAD_BYTES,
  MQTT_LAB_TOPIC as PUBLISHER_TOPIC,
} from "../../mqtt-simulator/src/fixture.mjs";

const session = "12345678-1234-4123-8123-123456789abc";
const nextSession = "12345678-1234-4123-8123-123456789abd";
const encode = (value) => Buffer.from(JSON.stringify(value), "utf8");
const payload = (sequence = 1, publisherSessionId = session) =>
  encode(createMqttLabFrame(publisherSessionId, sequence));
const parse = (bytes) => parseMqttLabFrame(MQTT_LAB_TOPIC, bytes, 1, false);
const accept = (gate, bytes) => gate.accept(MQTT_LAB_TOPIC, bytes, 1, false);

void test("MQTT 接收契约与真实模拟发布端十八帧及质量周期一致", () => {
  assert.equal(MQTT_LAB_TOPIC, PUBLISHER_TOPIC);
  assert.equal(MQTT_LAB_MAX_PAYLOAD_BYTES, PUBLISHER_MAX_PAYLOAD_BYTES);
  const gate = new MqttLabFrameGate();
  for (let sequence = 1; sequence <= 18; sequence += 1) {
    const expected = createMqttLabFrame(session, sequence);
    const samples = accept(gate, payload(sequence));
    assert.deepEqual(samples, expected.samples);
    assert.ok(Object.isFrozen(samples));
    assert.ok(samples.every(Object.isFrozen));
  }
});

void test("MQTT 接收拒绝跨 Topic、非 QoS 一及保留消息", () => {
  for (const [topic, qos, retain] of [
    ["其他主题", 1, false],
    [MQTT_LAB_TOPIC, 0, false],
    [MQTT_LAB_TOPIC, 2, false],
    [MQTT_LAB_TOPIC, 1, true],
  ]) {
    assert.throws(() => parseMqttLabFrame(topic, payload(), qos, retain), /固定契约/u);
  }
});

void test("MQTT 接收拒绝超长、非法 UTF-8、重复键和非紧凑 JSON", () => {
  const text = payload().toString("utf8");
  for (const bytes of [
    Buffer.alloc(0),
    Buffer.alloc(MQTT_LAB_MAX_PAYLOAD_BYTES + 1),
    Buffer.from([0xc0, 0xaf]),
    Buffer.from("\uFEFF" + text),
    Buffer.from(text.replace('"version":1', '"version":2,"version":1')),
    Buffer.from(text.replace('"quality":"GOOD"', '"quality":"BAD","quality":"GOOD"')),
    Buffer.from(" " + text),
  ]) {
    assert.throws(() => parse(bytes), /固定契约/u);
  }
});

void test("MQTT 接收拒绝额外字段、非法会话、无效序号和缺失样本", () => {
  const frame = createMqttLabFrame(session, 1);
  for (const invalid of [
    { ...frame, version: 2 },
    { ...frame, publisherSessionId: "非法" },
    { ...frame, sequence: 0 },
    { ...frame, sequence: Number.MAX_SAFE_INTEGER + 1 },
    { ...frame, serverTimestamp: null },
    { ...frame, samples: frame.samples.slice(1) },
    { ...frame, samples: [frame.samples[0], ...frame.samples.slice(0, 3)] },
  ]) {
    assert.throws(() => parse(encode(invalid)), /固定契约/u);
  }
});

void test("MQTT 接收拒绝未知 Tag、类型、质量、源时间和不一致空值", () => {
  const frame = createMqttLabFrame(session, 1);
  const sample = frame.samples[0];
  for (const invalid of [
    { ...sample, tagId: "lab.mqtt.unknown" },
    { ...sample, value: 1 },
    { ...sample, quality: "STALE" },
    { ...sample, quality: "BAD" },
    { ...sample, value: null },
    { ...sample, quality: "UNCERTAIN", value: null },
    { ...sample, sourceTimestamp: "2026-12-05T00:00:00.000Z" },
    { ...sample, raw: 1 },
  ]) {
    assert.throws(
      () => parse(encode({ ...frame, samples: [invalid, ...frame.samples.slice(1)] })),
      /固定契约/u,
    );
  }
});

void test("MQTT 订阅中途建立基线，重复帧不再次交付或推进水位", () => {
  const gate = new MqttLabFrameGate();
  assert.equal(accept(gate, payload(10)).length, 4);
  assert.equal(accept(gate, payload(10)), null);
  assert.equal(accept(gate, payload(11)).length, 4);
});

void test("MQTT 重复序号内容冲突锁定旧连接", () => {
  const gate = new MqttLabFrameGate();
  accept(gate, payload());
  const frame = createMqttLabFrame(session, 1);
  const changed = { ...frame.samples[0], value: !frame.samples[0].value };
  assert.throws(
    () => accept(gate, encode({ ...frame, samples: [changed, ...frame.samples.slice(1)] })),
    /内容冲突/u,
  );
  assert.throws(() => accept(gate, payload(2)), /会话已失效/u);
});

void test("MQTT 序号缺口、乱序及发布端重启必须创建新接收实例", () => {
  for (const bytes of [payload(12), payload(9), payload(1, nextSession)]) {
    const gate = new MqttLabFrameGate();
    accept(gate, payload(10));
    assert.throws(() => accept(gate, bytes), /乱序或存在缺口|发布会话已变化/u);
    assert.throws(() => accept(gate, payload(11)), /会话已失效/u);
    assert.equal(accept(new MqttLabFrameGate(), payload(1, nextSession)).length, 4);
  }
});

void test("MQTT 畸形帧使本连接失效，其他连接仍独立接收", () => {
  const gate = new MqttLabFrameGate();
  const other = new MqttLabFrameGate();
  accept(gate, payload());
  assert.throws(() => accept(gate, Buffer.from("{}")), /固定契约/u);
  assert.throws(() => accept(gate, payload(2)), /会话已失效/u);
  assert.equal(accept(other, payload(2)).length, 4);
});
