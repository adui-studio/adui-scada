import assert from "node:assert/strict";
import test from "node:test";
import { createMqttLabFrame } from "../apps/mqtt-simulator/src/fixture.mjs";
import { validateMqttAclEvidence, validateMqttGatewayEvidence } from "./docker-mqtt-evidence.mjs";

const id = "12345678-1234-4123-8123-123456789abc";
const envelope = { mode: "SIMULATION", transport: "MQTT" };

function records(start = 1) {
  return [
    ...Array.from({ length: 18 }, (_, index) => ({
      ...envelope,
      batch: {
        contractVersion: 1,
        sessionId: "mqtt-" + id,
        batchSequence: index + 1,
        kind: index === 0 ? "snapshot" : "delta",
        samples: createMqttLabFrame(id, start + index).samples.map((sample) => ({ ...sample })),
      },
    })),
    {
      ...envelope,
      verification: {
        status: "PASS",
        readCount: 18,
        sampleCount: 72,
        levelQualities: ["BAD", "GOOD", "UNCERTAIN"],
        runCode: "COMPLETED",
        cleanup: "CLOSED",
        quarantined: false,
        retries: 0,
      },
    },
  ];
}

function log(input, separator = "\n") {
  return input.map((record) => JSON.stringify(record)).join(separator) + separator;
}

void test("MQTT 外部证据独立复算任意首相位和十八批七十二样本", () => {
  for (let start = 1; start <= 6; start += 1) {
    const expected = {
      readCount: 18,
      sampleCount: 72,
      levelQualities: ["BAD", "GOOD", "UNCERTAIN"],
    };
    assert.deepEqual(validateMqttGatewayEvidence(log(records(start))), expected);
    assert.deepEqual(validateMqttGatewayEvidence(log(records(start), "\r\n")), expected);
  }
});

void test("MQTT 外部证据拒绝缺批、超量、汇总错位及额外日志", () => {
  const original = records();
  for (const invalid of [
    original.slice(1),
    [...original, original.at(-1)],
    [original.at(-1), ...original.slice(0, -1)],
    [original.at(-1)],
  ]) {
    assert.throws(() => validateMqttGatewayEvidence(log(invalid)), /采集证据/u);
  }
  assert.throws(() => validateMqttGatewayEvidence(log(original) + "额外日志\n"), /采集证据/u);
  assert.throws(() => validateMqttGatewayEvidence(log(original) + "\n"), /采集证据/u);
});

void test("MQTT 外部证据拒绝跨会话、批次缺口、重复快照和额外字段", () => {
  for (const patch of [
    { sessionId: "mqtt-22345678-1234-4123-8123-123456789abc" },
    { batchSequence: 1 },
    { batchSequence: 3 },
    { kind: "snapshot" },
    { contractVersion: 2 },
    { serverTimestamp: "2026-12-05T00:00:00.000Z" },
  ]) {
    const input = records();
    Object.assign(input[1].batch, patch);
    assert.throws(() => validateMqttGatewayEvidence(log(input)), /会话、契约或序号无效/u);
  }
});

void test("MQTT 外部证据拒绝错误映射、类型、质量、源时间和周期跳步", () => {
  for (const patch of [
    { tagId: "lab.modbus.running" },
    { value: 1 },
    { quality: "UNCERTAIN" },
    { sourceTimestamp: "2026-12-05T00:00:00.000Z" },
    { extra: true },
  ]) {
    const input = records();
    Object.assign(input[1].batch.samples[0], patch);
    assert.throws(() => validateMqttGatewayEvidence(log(input)), /样本或六步周期不一致/u);
  }
  const skipped = records();
  skipped[1].batch.samples = skipped[2].batch.samples;
  assert.throws(() => validateMqttGatewayEvidence(log(skipped)), /六步周期/u);
  const bad = records();
  bad[3].batch.samples[2].value = 43;
  assert.throws(() => validateMqttGatewayEvidence(log(bad)), /六步周期/u);
});

void test("MQTT 外部证据拒绝伪造汇总和未确认关闭", () => {
  for (const patch of [
    { status: "FAILED" },
    { readCount: 17 },
    { sampleCount: 71 },
    { levelQualities: ["GOOD", "BAD", "UNCERTAIN"] },
    { levelQualities: ["BAD", "GOOD", 1] },
    { runCode: "READ_FAILED" },
    { cleanup: "TIMEOUT" },
    { quarantined: true },
    { retries: 1 },
    { extra: true },
  ]) {
    const input = records();
    Object.assign(input.at(-1).verification, patch);
    assert.throws(() => validateMqttGatewayEvidence(log(input)), /汇总与实际采样或关闭结果/u);
  }
});

void test("MQTT 外部证据拒绝超限、畸形 JSON、重复键及非紧凑编码", () => {
  assert.throws(() => validateMqttGatewayEvidence(null), /文本无效/u);
  assert.throws(() => validateMqttGatewayEvidence("中".repeat(22000)), /字节上限/u);
  const valid = log(records());
  const line = valid.split("\n")[0];
  for (const invalid of [
    "{" + line,
    line.replace('"mode":"SIMULATION"', '"mode":"SIMULATION","mode":"SIMULATION"'),
    " " + line,
    line + " ".repeat(4096),
  ]) {
    assert.throws(() => validateMqttGatewayEvidence(valid.replace(line, invalid)), /采集证据/u);
  }
});

function aclRecord(patch = {}) {
  return {
    ...envelope,
    aclVerification: {
      status: "PASS",
      anonymous: 135,
      wrongPassword: 134,
      gatewaySubscribe: 1,
      publisherSubscribe: 1,
      wildcardSubscribe: 135,
      gatewayPublish: 135,
      publisherOtherTopic: 135,
      authorizedPublish: 0,
      authorizedDeliveries: 1,
      unauthorizedDeliveries: 0,
      observationMs: 1000,
      cleanup: "CLOSED",
      ...patch,
    },
  };
}

void test("MQTT 外部 ACL 证据接受明确拒绝和非授权过滤器零交付", () => {
  for (const patch of [
    {},
    { anonymous: 134, wrongPassword: 135, publisherSubscribe: 135, wildcardSubscribe: 1 },
  ]) {
    const record = aclRecord(patch);
    assert.deepEqual(validateMqttAclEvidence(log([record])), record.aclVerification);
    assert.deepEqual(validateMqttAclEvidence(log([record], "\r\n")), record.aclVerification);
  }
});

void test("MQTT 外部 ACL 证据拒绝虚假成功、错误拒绝码或缺少正向交付", () => {
  for (const patch of [
    { status: "FAILED" },
    { anonymous: 0 },
    { wrongPassword: 128 },
    { gatewaySubscribe: 0 },
    { publisherSubscribe: 128 },
    { wildcardSubscribe: 0 },
    { gatewayPublish: 0 },
    { publisherOtherTopic: 0 },
    { authorizedPublish: 16 },
    { authorizedDeliveries: 0 },
    { unauthorizedDeliveries: 1 },
    { observationMs: 999 },
    { cleanup: "TIMEOUT" },
    { extra: true },
  ]) {
    assert.throws(() => validateMqttAclEvidence(log([aclRecord(patch)])), /固定拒绝码/u);
  }
});

void test("MQTT 外部 ACL 证据拒绝额外记录、重复键、缺失字段与超限", () => {
  const record = aclRecord();
  const valid = log([record]);
  const incomplete = aclRecord();
  delete incomplete.aclVerification.cleanup;
  for (const input of [
    log([record, record]),
    valid + "\n",
    valid.replace('"status":"PASS"', '"status":"PASS","status":"PASS"'),
    log([incomplete]),
    log([{ ...record, transport: "MODBUS_TCP" }]),
    "中".repeat(1500),
    null,
  ])
    assert.throws(() => validateMqttAclEvidence(input), /证据/u);
});
