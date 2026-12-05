const QUALITY_CODES = Object.freeze([0, 0, 1, 2, 0, 0]);

/** 六步确定性模拟帧；不伪造 Modbus 标准未提供的设备源时间。 */
export function createModbusLabFrame(step = 0) {
  if (!Number.isSafeInteger(step) || step < 0) {
    throw new RangeError("Modbus 模拟步数必须为非负安全整数");
  }
  const phase = step % QUALITY_CODES.length;
  return Object.freeze({
    coils: Object.freeze([phase % 2 === 0]),
    discreteInputs: Object.freeze([phase === 4]),
    holdingRegisters: Object.freeze([400 + phase * 10, QUALITY_CODES[phase]]),
    inputRegisters: Object.freeze([1200 + phase * 25]),
  });
}
