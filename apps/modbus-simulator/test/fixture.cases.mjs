import assert from "node:assert/strict";
import test from "node:test";
import { createModbusLabFrame } from "../src/fixture.mjs";

void test("Modbus 模拟帧使用固定地址、缩放及六步质量周期", () => {
  const expectedQuality = [0, 0, 1, 2, 0, 0];
  for (let step = 0; step < expectedQuality.length; step += 1) {
    const frame = createModbusLabFrame(step);
    assert.deepEqual(frame.coils, [step % 2 === 0]);
    assert.deepEqual(frame.discreteInputs, [step === 4]);
    assert.deepEqual(frame.holdingRegisters, [400 + step * 10, expectedQuality[step]]);
    assert.deepEqual(frame.inputRegisters, [1200 + step * 25]);
    assert.ok(Object.isFrozen(frame));
    assert.ok(Object.isFrozen(frame.coils));
  }
});

void test("Modbus 模拟步数拒绝负数、小数和非安全整数", () => {
  assert.throws(() => createModbusLabFrame(-1), /非负安全整数/u);
  assert.throws(() => createModbusLabFrame(1.5), /非负安全整数/u);
  assert.throws(
    () => createModbusLabFrame(Number.MAX_SAFE_INTEGER + 1),
    /非负安全整数/u,
  );
});
