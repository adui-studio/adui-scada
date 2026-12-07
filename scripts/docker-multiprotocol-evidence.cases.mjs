import assert from "node:assert/strict";
import { test } from "node:test";
import {
  formatMultiprotocolEvidenceFailure,
  validateMultiprotocolGatewayEvidence,
  validateMultiprotocolFaultEvidence,
  validateMultiprotocolReadFaultEvidence,
} from "./docker-multiprotocol-evidence.mjs";
import {
  createMultiprotocolEvidenceRecords,
  createMultiprotocolFaultEvidenceRecords as faultFixture,
  createMultiprotocolReadFaultEvidenceRecords as readFaultFixture,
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

void test("联合证据日志行数诊断只输出计数，不泄露额外日志正文", () => {
  const log = serializeMultiprotocolEvidence(fresh());
  const sensitive = "测试秘密内容";
  assert.throws(
    () => validateMultiprotocolGatewayEvidence(sensitive + "\n\n" + log),
    (error) => {
      const diagnostic = formatMultiprotocolEvidenceFailure(error);
      assert.match(diagnostic, /预期 58 行，实际 60 行；对象前缀 58，空行 1，其他 1/u);
      assert.ok(!diagnostic.includes(sensitive));
      return true;
    },
  );
  assert.throws(
    () =>
      validateMultiprotocolGatewayEvidence(serializeMultiprotocolEvidence(fresh().slice(0, -1))),
    (error) =>
      /预期 58 行，实际 57 行；对象前缀 57，空行 0，其他 0/u.test(
        formatMultiprotocolEvidenceFailure(error),
      ),
  );
});

void test("联合证据格式与单协议拒绝保留固定位置及具体原因", () => {
  const log = serializeMultiprotocolEvidence(fresh());
  const lines = log.split("\n");
  lines[5] = "测试秘密内容";
  assert.throws(
    () => validateMultiprotocolGatewayEvidence(lines.join("\n")),
    (error) => {
      const diagnostic = formatMultiprotocolEvidenceFailure(error);
      assert.match(diagnostic, /无效 JSON（第 6 行）/u);
      assert.ok(!diagnostic.includes("测试秘密内容"));
      return true;
    },
  );
  const opcua = fresh();
  opcua[1].batch.samples[0].sourceTimestamp = opcua[0].batch.samples[0].sourceTimestamp;
  assert.throws(() => validate(opcua), /单协议复核：opcua：Gateway 设备源时间未随连续采样递增/u);
  const modbus = fresh();
  modbus[19].batch.samples[0].sourceTimestamp = "2026-12-05T00:00:00.000Z";
  assert.throws(() => validate(modbus), /单协议复核：modbus：Modbus TCP Tag、质量或空源时间/u);
  const mqtt = fresh();
  mqtt[39].batch.samples = mqtt[40].batch.samples;
  assert.throws(() => validate(mqtt), /单协议复核：mqtt：MQTT 采集证据样本或六步周期不一致/u);
});

void test("联合证据诊断拒绝普通异常冒充可信诊断", () => {
  for (const error of [new Error("三协议联合采集证据未通过：测试秘密内容"), "测试秘密内容", null]) {
    assert.equal(
      formatMultiprotocolEvidenceFailure(error),
      "三协议联合采集证据未通过：未知校验异常",
    );
  }
});

const faultIds = ["opcua", "modbus", "mqtt"];

const validateFault = (records, id) =>
  validateMultiprotocolFaultEvidence(serializeMultiprotocolEvidence(records), id);

void test("连接故障外部证据：逐个指定来源复核两个健康来源三十六批及一百四十四样本", () => {
  for (const id of faultIds) {
    for (const code of ["CONNECT_FAILED", "CONNECT_TIMEOUT"]) {
      const records = faultFixture(id, code);
      const expected = { ...records.at(-1).verification, tagCount: 8, sessionCount: 2 };
      assert.deepEqual(validateFault(records, id), expected);
      assert.deepEqual(
        validateMultiprotocolFaultEvidence(serializeMultiprotocolEvidence(records, "\r\n"), id),
        expected,
      );
    }
  }
});

void test("连接故障外部证据：正常及故障契约互相拒绝且必须独立指定预期来源", () => {
  const records = faultFixture("modbus");
  assert.throws(() => validate(records), /预期 58 行/u);
  assert.throws(() => validateFault(fresh(), "modbus"), /三十九行/u);
  for (const id of [undefined, "unknown", "opcua", "mqtt"]) {
    assert.throws(() => validateFault(records, id), /三协议联合采集证据/u);
  }
});

void test("连接故障外部证据：拒绝缺行、额外行、未知日志及健康来源错序", () => {
  const records = faultFixture("modbus");
  for (const value of [
    records.slice(1),
    [...records, records[0]],
    [records.at(-1)],
    [...records.slice(19, 38), ...records.slice(0, 19), records.at(-1)],
  ]) {
    assert.throws(() => validateFault(value, "modbus"), /三协议联合采集证据/u);
  }
  const log = serializeMultiprotocolEvidence(records);
  assert.throws(
    () =>
      validateMultiprotocolFaultEvidence(log.replace(log.split("\n")[0], "测试秘密内容"), "modbus"),
    (error) => {
      assert.match(formatMultiprotocolEvidenceFailure(error), /无效 JSON/u);
      assert.doesNotMatch(formatMultiprotocolEvidenceFailure(error), /测试秘密内容/u);
      return true;
    },
  );
});

void test("连接故障外部证据：健康来源仍逐批使用原单协议校验规则", () => {
  for (const id of faultIds) {
    const records = faultFixture(id);
    records[1].batch.batchSequence = 1;
    assert.throws(() => validateFault(records, id), /单协议复核/u);
    const other = faultFixture(id);
    other[0].batch.samples[0].tagId = "unknown-tag";
    assert.throws(() => validateFault(other, id), /单协议复核/u);
    const summary = faultFixture(id);
    summary[18].verification.sampleCount = 71;
    assert.throws(() => validateFault(summary, id), /单协议复核|来源汇总/u);
  }
});

void test("连接故障外部证据：拒绝故障阶段、退出状态、计数、来源及额外字段漂移", () => {
  for (const patch of [
    { status: "PASS" },
    { readCount: 1 },
    { sampleCount: 4 },
    { levelQualities: ["GOOD"] },
    { runCode: "READ_FAILED" },
    { cleanup: "TIMEOUT" },
    { quarantined: true },
    { retries: 1 },
    { sourceId: "mqtt" },
    { extra: true },
  ]) {
    const records = faultFixture("modbus");
    Object.assign(records.at(-1).verification.sources[1], patch);
    assert.throws(() => validateFault(records, "modbus"), /三协议联合采集证据/u);
  }
  for (const patch of [
    { status: "PASS" },
    { readCount: 54 },
    { sampleCount: 216 },
    { quarantined: true },
    { faultContractVersion: 2 },
    { scenario: "READ_FAILURE" },
    { faultSourceId: "mqtt" },
    { extra: true },
  ]) {
    const records = faultFixture("modbus");
    Object.assign(records.at(-1).verification, patch);
    assert.throws(() => validateFault(records, "modbus"), /故障汇总/u);
  }
});

const validateReadFault = (records, id) =>
  validateMultiprotocolReadFaultEvidence(serializeMultiprotocolEvidence(records), id);

void test("中途读故障外部证据：逐来源复核真实前缀及两个完整健康来源", () => {
  for (const id of faultIds) {
    for (const count of [1, 6, 17]) {
      for (const code of ["READ_FAILED", "READ_TIMEOUT"]) {
        const records = readFaultFixture(id, count, code);
        assert.deepEqual(validateReadFault(records, id), {
          ...records.at(-1).verification,
          tagCount: 12,
          sessionCount: 3,
        });
      }
    }
  }
});

void test("中途读故障外部证据：三个契约相互拒绝且不得自行选择故障来源", () => {
  const records = readFaultFixture("modbus", 6);
  assert.throws(() => validate(records), /三协议联合采集证据/u);
  assert.throws(() => validateFault(records, "modbus"), /三十九行/u);
  assert.throws(() => validateReadFault(fresh(), "modbus"), /一至十七批/u);
  assert.throws(() => validateReadFault(faultFixture("modbus"), "modbus"), /一至十七批/u);
  for (const id of [undefined, "unknown", "opcua", "mqtt"])
    assert.throws(() => validateReadFault(records, id), /三协议联合采集证据/u);
});

void test("中途读故障外部证据：故障前缀仍拒绝源时间、值域、周期及身份漂移", () => {
  const opcua = readFaultFixture("opcua", 6);
  opcua[1].batch.samples[0].sourceTimestamp = opcua[0].batch.samples[0].sourceTimestamp;
  assert.throws(() => validateReadFault(opcua, "opcua"), /单协议前缀/u);
  const modbus = readFaultFixture("modbus", 6);
  modbus[19].batch.samples[3].value = 101;
  assert.throws(() => validateReadFault(modbus, "modbus"), /单协议前缀/u);
  const mqtt = readFaultFixture("mqtt", 6);
  mqtt[39].batch.samples = mqtt[40].batch.samples;
  assert.throws(() => validateReadFault(mqtt, "mqtt"), /单协议前缀/u);
  for (const id of faultIds) {
    const start = faultIds.indexOf(id) * 19;
    const records = readFaultFixture(id, 6);
    records[start + 1].batch.batchSequence = 1;
    assert.throws(() => validateReadFault(records, id), /单协议前缀/u);
    const cross = readFaultFixture(id, 6);
    cross[start].batch.samples[0].tagId = "unknown-tag";
    assert.throws(() => validateReadFault(cross, id), /单协议前缀/u);
  }
});

void test("中途读故障外部证据：拒绝缺行、额外行、错误阶段、关闭及汇总伪造", () => {
  const records = readFaultFixture("modbus", 6);
  for (const changed of [records.slice(1), [...records, records[0]], [records.at(-1)]])
    assert.throws(() => validateReadFault(changed, "modbus"), /三协议联合采集证据/u);
  for (const patch of [
    { runCode: "CONNECT_FAILED" },
    { status: "PASS" },
    { readCount: 7 },
    { sampleCount: 28 },
    { cleanup: "FAILED" },
    { quarantined: true },
    { retries: 1 },
    { levelQualities: ["GOOD"] },
    { extra: true },
  ]) {
    const changed = readFaultFixture("modbus", 6);
    Object.assign(changed[25].verification, patch);
    Object.assign(changed.at(-1).verification.sources[1], patch);
    assert.throws(() => validateReadFault(changed, "modbus"), /三协议联合采集证据/u);
  }
  for (const patch of [
    { status: "PASS" },
    { scenario: "CONNECT_FAILURE" },
    { faultSourceId: "mqtt" },
    { faultContractVersion: 2 },
    { readCount: 41 },
  ]) {
    const changed = readFaultFixture("modbus", 6);
    Object.assign(changed.at(-1).verification, patch);
    assert.throws(() => validateReadFault(changed, "modbus"), /三协议联合采集证据/u);
  }
});

void test("中途读故障外部证据：健康来源仍执行原十八批完整核验", () => {
  const records = readFaultFixture("modbus", 6);
  records[1].batch.batchSequence = 1;
  assert.throws(() => validateReadFault(records, "modbus"), /单协议复核：opcua/u);
  const summary = readFaultFixture("modbus", 6);
  summary[18].verification.sampleCount = 71;
  assert.throws(() => validateReadFault(summary, "modbus"), /单协议复核|来源汇总/u);
});
