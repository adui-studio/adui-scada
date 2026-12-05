import assert from "node:assert/strict";
import { test } from "node:test";
import { validateMultiprotocolGatewayEvidence } from "./docker-multiprotocol-evidence.mjs";
import {
  createMultiprotocolEvidenceRecords,
  serializeMultiprotocolEvidence,
} from "./docker-multiprotocol-evidence-fixture.mjs";

const validate = (records) =>
  validateMultiprotocolGatewayEvidence(serializeMultiprotocolEvidence(records));
const fresh = () => createMultiprotocolEvidenceRecords();

void test("联合外部证据按三来源复核五十四批、二百一十六样本及十二个独立 Tag", () => {
  for (let start = 1; start <= 6; start += 1) {
    const records = createMultiprotocolEvidenceRecords(start);
    const expected = { ...records.at(-1).verification, tagCount: 12, sessionCount: 3 };
    assert.deepEqual(validate(records), expected);
    assert.deepEqual(
      validateMultiprotocolGatewayEvidence(serializeMultiprotocolEvidence(records, "\r\n")),
      expected,
    );
  }
});

void test("联合外部证据拒绝缺批、额外批、仅有汇总和来源顺序漂移", () => {
  const original = fresh();
  for (const records of [
    original.slice(1),
    [...original, original.at(-1)],
    [original.at(-1)],
    [...original.slice(19, 38), ...original.slice(0, 19), ...original.slice(38)],
    [original[18], ...original.slice(1, 18), original[0], ...original.slice(19)],
  ])
    assert.throws(() => validate(records), /三协议联合采集证据/u);
});

void test("联合外部证据拒绝额外字段、非紧凑编码、重复键和额外日志", () => {
  const original = fresh();
  const log = serializeMultiprotocolEvidence(original);
  const line = log.split("\n")[0];
  const extra = fresh();
  extra[0].verification = extra[18].verification;
  assert.throws(() => validate(extra), /来源记录/u);
  for (const text of [
    log + "额外日志\n",
    log + "\n",
    log.replace(line, " " + line),
    log.replace(
      line,
      line.replace('"mode":"SIMULATION"', '"mode":"SIMULATION","mode":"SIMULATION"'),
    ),
    log.replace(line, "{" + line),
    log.replace(line, line + " ".repeat(4096)),
    "中".repeat(90000),
  ])
    assert.throws(() => validateMultiprotocolGatewayEvidence(text), /三协议联合采集证据/u);
});

void test("联合外部证据拒绝序号、快照类型及来源会话漂移", () => {
  for (const offset of [1, 20, 39]) {
    for (const patch of [
      { batchSequence: 1 },
      { kind: "snapshot" },
      { sessionId: "opcua-22345678-1234-4123-8123-123456789abc" },
    ]) {
      const records = fresh();
      Object.assign(records[offset].batch, patch);
      assert.throws(() => validate(records), /单协议复核/u);
    }
  }
});

void test("联合外部证据独立拒绝 OPC UA 源时间倒退和未知节点伪造", () => {
  const records = fresh();
  records[1].batch.samples[0].sourceTimestamp = records[0].batch.samples[0].sourceTimestamp;
  assert.throws(() => validate(records), /单协议复核：opcua/u);
  const unknown = fresh();
  unknown[0].batch.samples[3].value = 1;
  assert.throws(() => validate(unknown), /单协议复核：opcua/u);
});

void test("联合外部证据独立拒绝 Modbus 源时间伪造与非法数值", () => {
  const records = fresh();
  records[19].batch.samples[0].sourceTimestamp = "2026-12-05T00:00:00.000Z";
  assert.throws(() => validate(records), /单协议复核：modbus/u);
  const value = fresh();
  value[19].batch.samples[3].value = 101;
  assert.throws(() => validate(value), /单协议复核：modbus/u);
});

void test("联合外部证据独立拒绝 MQTT 周期跳步和跨来源 Tag", () => {
  const records = fresh();
  records[39].batch.samples = records[40].batch.samples;
  assert.throws(() => validate(records), /单协议复核：mqtt/u);
  const cross = fresh();
  cross[38].batch.samples[0].tagId = "lab.modbus.running";
  assert.throws(() => validate(cross), /单协议复核：mqtt/u);
});

void test("联合外部证据拒绝来源汇总及联合汇总中的伪造完成、计数和关闭状态", () => {
  for (const [offset, patch] of [
    [18, { sampleCount: 71 }],
    [37, { levelQualities: ["GOOD", "BAD", "UNCERTAIN"] }],
    [56, { cleanup: "TIMEOUT" }],
    [57, { readCount: 53 }],
    [57, { sampleCount: 215 }],
    [57, { sourceCount: 2 }],
    [57, { quarantined: true }],
    [57, { status: "FAILED" }],
  ]) {
    const records = fresh();
    Object.assign(records[offset].verification, patch);
    assert.throws(() => validate(records), /三协议联合采集证据/u);
  }
  for (const patch of [
    { cleanup: "TIMEOUT" },
    { quarantined: true },
    { retries: 1 },
    { runCode: "READ_FAILED" },
    { extra: true },
  ]) {
    const records = fresh();
    Object.assign(records[57].verification.sources[1], patch);
    assert.throws(() => validate(records), /联合汇总/u);
  }
});
