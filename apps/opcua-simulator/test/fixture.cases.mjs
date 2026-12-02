import assert from "node:assert/strict";
import { test } from "node:test";
import { createOpcUaLabFrame, OPCUA_LAB_NAMESPACE_URI, OPCUA_LAB_NODES } from "../src/fixture.mjs";

const at = "2026-12-02T00:00:00.000Z";

void test("模拟命名空间与四个节点标识及映射固定且唯一", () => {
  assert.equal(OPCUA_LAB_NAMESPACE_URI, "urn:adui:scada:lab:opcua");
  assert.deepEqual(
    OPCUA_LAB_NODES.map((node) => [node.identifier, node.tagId, node.dataType]),
    [
      ["Level", "lab.gateway.level", "Double"],
      ["Running", "lab.gateway.running", "Boolean"],
      ["Status", "lab.gateway.status", "String"],
      ["Unknown", "lab.gateway.unknown", "Double"],
    ],
  );
  assert.equal(new Set(OPCUA_LAB_NODES.map((node) => node.identifier)).size, 4);
  assert.equal(new Set(OPCUA_LAB_NODES.map((node) => node.tagId)).size, 4);
  assert.ok(OPCUA_LAB_NODES.every((node) => node.accessLevel === "CurrentRead"));
  assert.ok(OPCUA_LAB_NODES.every((node) => node.userAccessLevel === "CurrentRead"));
});

void test("首帧提供正常数值布尔文本及固定坏质量空值", () => {
  const frame = createOpcUaLabFrame(0, at);
  assert.deepEqual(
    frame.map((node) => node.value),
    [40, true, "模拟运行", null],
  );
  assert.deepEqual(
    frame.map((node) => node.statusCode),
    ["Good", "Good", "Good", "BadNoData"],
  );
  assert.deepEqual(
    frame.map((node) => node.sourceTimestamp),
    [at, at, at, null],
  );
});

void test("六步液位覆盖正常不确定坏质量及恢复并确定性循环", () => {
  const frames = Array.from({ length: 6 }, (_, step) => createOpcUaLabFrame(step, at));
  assert.deepEqual(
    frames.map((frame) => frame[0].value),
    [40, 42, 44, null, 48, 50],
  );
  assert.deepEqual(
    frames.map((frame) => frame[0].statusCode),
    ["Good", "Good", "Uncertain", "BadNoData", "Good", "Good"],
  );
  assert.equal(frames[3][0].sourceTimestamp, null);
  assert.equal(frames[4][0].sourceTimestamp, at);
  assert.deepEqual(createOpcUaLabFrame(6, at), frames[0]);
  assert.deepEqual(createOpcUaLabFrame(7, at), frames[1]);
});

void test("重复读取同一步骤不消耗采样或修改其他节点", () => {
  const first = createOpcUaLabFrame(1, at);
  const second = createOpcUaLabFrame(1, at);
  assert.deepEqual(first, second);
  assert.notEqual(first, second);
  assert.notEqual(first[0], second[0]);
  assert.deepEqual(
    first.map((node) => node.value),
    [42, false, "模拟停止", null],
  );
  assert.deepEqual(
    createOpcUaLabFrame(0, at).map((node) => node.value),
    [40, true, "模拟运行", null],
  );
});

void test("缺失源时间保留空值且非法时间拒绝而非自动修正", () => {
  assert.ok(createOpcUaLabFrame(0, null).every((node) => node.sourceTimestamp === null));
  for (const invalid of [
    undefined,
    "2026-12-02T00:00:00Z",
    "2026-12-02T00:00:00.000",
    "2026-02-30T00:00:00.000Z",
    "2026-12-02T24:00:00.000Z",
    "2026-12-02T00:00:00.0001Z",
  ]) {
    assert.throws(() => createOpcUaLabFrame(0, invalid), {
      name: "TypeError",
      message: "模拟源时间必须为规范 UTC 毫秒时间或空值",
    });
  }
});

void test("非法步骤被拒绝且最大安全整数仍生成有界帧", () => {
  for (const invalid of [-1, 0.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1, "0"]) {
    assert.throws(() => createOpcUaLabFrame(invalid, at), {
      name: "RangeError",
      message: "模拟采样步骤必须为非负安全整数",
    });
  }
  assert.equal(createOpcUaLabFrame(Number.MAX_SAFE_INTEGER, at).length, 4);
});

void test("固定节点目录及每次采样帧均不可被外部修改", () => {
  const frame = createOpcUaLabFrame(0, at);
  assert.ok(Object.isFrozen(OPCUA_LAB_NODES));
  assert.ok(OPCUA_LAB_NODES.every((node) => Object.isFrozen(node)));
  assert.ok(Object.isFrozen(frame));
  assert.ok(frame.every((node) => Object.isFrozen(node)));
  assert.equal(Reflect.set(frame[0], "value", 99), false);
  assert.equal(Reflect.set(OPCUA_LAB_NODES[0], "accessLevel", "CurrentWrite"), false);
  assert.equal(createOpcUaLabFrame(0, at)[0].value, 40);
});
