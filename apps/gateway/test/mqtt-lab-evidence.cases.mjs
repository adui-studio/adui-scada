import assert from "node:assert/strict";
import test from "node:test";
import { createMqttLabFrame, MQTT_LAB_TOPIC } from "../../mqtt-simulator/src/fixture.mjs";
import { GatewayAcquisitionHost } from "../src/acquisition-host.ts";
import { LOCAL_GATEWAY_SCHEDULE } from "../src/acquisition-runner.ts";
import { createMqttLabCatalog } from "../src/drivers/mqtt/mqtt-lab-catalog.ts";
import { MqttLabReceiveDriver } from "../src/drivers/mqtt/mqtt-lab-receive-driver.ts";
import { MqttLabEvidence, MQTT_LAB_BATCH_COUNT } from "../src/drivers/mqtt/mqtt-lab-evidence.ts";
import { MqttLabFrameGate, MQTT_LAB_TAG_IDS } from "../src/drivers/mqtt/mqtt-lab-frame.ts";

const publisherId = "12345678-1234-4123-8123-123456789abc";
const sessionId = "mqtt-" + publisherId;
const result = {
  code: "COMPLETED",
  cleanup: "CLOSED",
  quarantined: false,
  deliveredBatches: MQTT_LAB_BATCH_COUNT,
  retries: 0,
};

function batch(sequence, publisherSequence = sequence) {
  return {
    contractVersion: 1,
    sessionId,
    batchSequence: sequence,
    kind: sequence === 1 ? "snapshot" : "delta",
    samples: createMqttLabFrame(publisherId, publisherSequence).samples,
  };
}

function complete(evidence, count = MQTT_LAB_BATCH_COUNT) {
  for (let sequence = 1; sequence <= count; sequence += 1) evidence.accept(batch(sequence));
}

void test("MQTT 实验任意首相位均须连续交付十八批和三类质量", () => {
  for (let start = 1; start <= 6; start += 1) {
    const evidence = new MqttLabEvidence();
    const gate = new MqttLabFrameGate();
    for (let sequence = 1; sequence <= MQTT_LAB_BATCH_COUNT; sequence += 1) {
      const frame = createMqttLabFrame(publisherId, start + sequence - 1);
      const samples = gate.accept(MQTT_LAB_TOPIC, Buffer.from(JSON.stringify(frame)), 1, false);
      assert.ok(samples);
      assert.deepEqual(
        samples.map((sample) => sample.tagId),
        MQTT_LAB_TAG_IDS,
      );
      evidence.accept({ ...batch(sequence), samples });
    }
    assert.deepEqual(evidence.finish(result, false), {
      status: "PASS",
      readCount: 18,
      sampleCount: 72,
      levelQualities: ["BAD", "GOOD", "UNCERTAIN"],
      runCode: "COMPLETED",
      cleanup: "CLOSED",
      quarantined: false,
      retries: 0,
    });
  }
});

void test("MQTT 实验拒绝不完整、错误顺序、旧会话和超量批次", () => {
  const first = batch(1);
  for (const invalid of [
    { ...first, contractVersion: 2 },
    { ...first, sessionId: publisherId },
    { ...first, batchSequence: 2 },
    { ...first, kind: "delta" },
    { ...first, samples: first.samples.slice(0, 3) },
    { ...first, samples: [...first.samples].reverse() },
  ]) {
    const evidence = new MqttLabEvidence();
    assert.throws(() => evidence.accept(invalid), /采集证据不符合固定契约/u);
    assert.throws(() => evidence.accept(first), /采集证据不符合固定契约/u);
    assert.equal(evidence.finish(result, false).readCount, 0);
  }
  const switched = new MqttLabEvidence();
  switched.accept(first);
  assert.throws(
    () => switched.accept({ ...batch(2), sessionId: "mqtt-22345678-1234-4123-8123-123456789abc" }),
    /采集证据不符合固定契约/u,
  );
  const overflow = new MqttLabEvidence();
  complete(overflow);
  assert.throws(() => overflow.accept(batch(19)), /采集证据不符合固定契约/u);
  assert.equal(overflow.finish(result, false).status, "FAILED");
});

void test("MQTT 实验拒绝重复相位、跳步和错误质量值", () => {
  for (const publisherSequence of [1, 3]) {
    const evidence = new MqttLabEvidence();
    evidence.accept(batch(1));
    assert.throws(() => evidence.accept(batch(2, publisherSequence)), /采集证据不符合固定契约/u);
    assert.equal(evidence.finish(result, false).readCount, 1);
  }
  const valid = batch(1, 4);
  for (const patch of [
    { index: 0, value: 0 },
    { index: 1, quality: "BAD", value: null },
    { index: 2, value: 43 },
    { index: 2, quality: "GOOD", value: 43 },
    { index: 3, value: Infinity },
    { index: 3, value: 12.1 },
    { index: 3, sourceTimestamp: "2026-12-05T00:00:00.000Z" },
  ]) {
    const evidence = new MqttLabEvidence();
    const { index, ...fields } = patch;
    const samples = valid.samples.map((sample, position) =>
      position === index ? { ...sample, ...fields } : sample,
    );
    assert.throws(() => evidence.accept({ ...valid, samples }), /采集证据不符合固定契约/u);
  }
});

void test("MQTT 实验不接受不足十八批或仅有成功汇总", () => {
  const empty = new MqttLabEvidence();
  assert.equal(empty.finish(result, false).status, "FAILED");
  const incomplete = new MqttLabEvidence();
  complete(incomplete, 17);
  const verification = incomplete.finish(result, false);
  assert.equal(verification.status, "FAILED");
  assert.equal(verification.readCount, 17);
  assert.equal(verification.sampleCount, 68);
});

void test("MQTT 实验真实交付、关闭与无重连结果必须一致", () => {
  const evidence = new MqttLabEvidence();
  complete(evidence);
  for (const invalid of [
    undefined,
    { ...result, code: "READ_FAILED" },
    { ...result, cleanup: "TIMEOUT" },
    { ...result, quarantined: true },
    { ...result, deliveredBatches: 17 },
    { ...result, retries: 1 },
  ]) {
    assert.equal(evidence.finish(invalid, false).status, "FAILED");
  }
  assert.equal(evidence.finish(result, true).status, "FAILED");
  assert.equal(evidence.finish(result, false).status, "PASS");
});

void test("MQTT 实验目录与接收帧映射一致且不推断物理单位", () => {
  const catalog = createMqttLabCatalog();
  assert.deepEqual(
    catalog.snapshot().map(({ tagId, dataType, unit }) => ({ tagId, dataType, unit })),
    MQTT_LAB_TAG_IDS.map((tagId, index) => ({
      tagId,
      dataType: index < 2 ? "boolean" : "number",
      unit: null,
    })),
  );
  assert.equal(catalog.get("lab.modbus.running"), undefined);
});

function acquisitionFixture(gap) {
  const evidence = new MqttLabEvidence();
  const records = [];
  let listener;
  let sequence = 4;
  let starts = 0;
  let closes = 0;
  const send = () => {
    const frame = createMqttLabFrame(publisherId, sequence);
    listener.message(MQTT_LAB_TOPIC, Buffer.from(JSON.stringify(frame)), 1, false);
  };
  const host = new GatewayAcquisitionHost(
    [
      {
        sourceId: "mqtt",
        catalog: createMqttLabCatalog(),
        mappedTagIds: MQTT_LAB_TAG_IDS,
        schedule: {
          ...LOCAL_GATEWAY_SCHEDULE,
          intervalMs: 0,
          operationTimeoutMs: 4000,
          cancellationGraceMs: 500,
          maxRetries: 0,
          batchLimit: MQTT_LAB_BATCH_COUNT,
        },
        createDriver: () =>
          new MqttLabReceiveDriver({
            start(callbacks) {
              starts += 1;
              listener = callbacks;
              listener.ready();
              send();
            },
            close() {
              closes += 1;
              return Promise.resolve();
            },
          }),
        emit(batch) {
          evidence.accept(batch);
          records.push(batch);
          if (records.length < MQTT_LAB_BATCH_COUNT) {
            sequence += gap ? 2 : 1;
            send();
          }
        },
      },
    ],
    1,
  );
  return { host, records, evidence, starts: () => starts, closes: () => closes };
}

void test("MQTT 接收驱动经共享 Host 和 Runner 输出十八批并确认关闭", async () => {
  const fixture = acquisitionFixture(false);
  const outcomes = await fixture.host.run();
  assert.deepEqual(outcomes, [{ sourceId: "mqtt", result }]);
  assert.equal(fixture.starts(), 1);
  assert.equal(fixture.closes(), 1);
  assert.equal(fixture.records.length, 18);
  assert.equal(fixture.records[0].kind, "snapshot");
  assert.ok(fixture.records.slice(1).every((record) => record.kind === "delta"));
  assert.equal(new Set(fixture.records.map((record) => record.sessionId)).size, 1);
  assert.equal(fixture.evidence.finish(outcomes[0].result, false).status, "PASS");
});

void test("MQTT 发布序号缺口经共享 Runner 拒绝交付且不隐式重连", async () => {
  const fixture = acquisitionFixture(true);
  const outcomes = await fixture.host.run();
  assert.deepEqual(outcomes, [
    { sourceId: "mqtt", result: { ...result, code: "READ_FAILED", deliveredBatches: 1 } },
  ]);
  assert.equal(fixture.records.length, 1);
  assert.equal(fixture.starts(), 1);
  assert.equal(fixture.closes(), 1);
  assert.equal(fixture.evidence.finish(outcomes[0].result, false).status, "FAILED");
});
