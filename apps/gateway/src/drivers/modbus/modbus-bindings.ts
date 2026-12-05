export const MODBUS_UNIT_ID = 1;
export const MODBUS_TCP_PORT = 1502;

export const MODBUS_READ_PLAN = Object.freeze({
  coils: Object.freeze({ address: 0, quantity: 1 }),
  discreteInputs: Object.freeze({ address: 0, quantity: 1 }),
  holdingRegisters: Object.freeze({ address: 0, quantity: 2 }),
  inputRegisters: Object.freeze({ address: 0, quantity: 1 }),
});

export const MODBUS_GATEWAY_BINDINGS = Object.freeze([
  Object.freeze({
    tagId: "lab.modbus.running",
    displayName: "Modbus 运行状态",
    dataType: "boolean" as const,
    unit: null,
    description: "FC01 Coil 地址 0，表示设备运行状态。",
  }),
  Object.freeze({
    tagId: "lab.modbus.alarm",
    displayName: "Modbus 报警状态",
    dataType: "boolean" as const,
    unit: null,
    description: "FC02 Discrete Input 地址 0，表示设备报警输入。",
  }),
  Object.freeze({
    tagId: "lab.modbus.level",
    displayName: "Modbus 液位",
    dataType: "number" as const,
    unit: "%",
    description: "FC03 Holding Register 地址 0，按 0.1 缩放；地址 1 为模拟器质量码。",
  }),
  Object.freeze({
    tagId: "lab.modbus.pressure",
    displayName: "Modbus 压力",
    dataType: "number" as const,
    unit: "bar",
    description: "FC04 Input Register 地址 0，按 0.01 缩放。",
  }),
]);

export const MODBUS_GATEWAY_TAG_IDS = Object.freeze([
  "lab.modbus.running",
  "lab.modbus.alarm",
  "lab.modbus.level",
  "lab.modbus.pressure",
]);
