import ModbusSerial from "modbus-serial";
import { createModbusLabFrame } from "./fixture.mjs";

const ServerTCP = ModbusSerial.ServerTCP;
const MODBUS_PORT = 1502;
const MODBUS_UNIT_ID = 1;

function modbusException(code, message) {
  const error = new Error(message);
  error.modbusErrorCode = code;
  return error;
}

function readValue(values, address, unitId) {
  if (unitId !== MODBUS_UNIT_ID) {
    throw modbusException(0x02, "Modbus Unit ID 不受支持");
  }
  if (!Number.isSafeInteger(address) || address < 0 || address >= values.length) {
    throw modbusException(0x02, "Modbus 地址不受支持");
  }
  const value = values[address];
  if (value === undefined) throw modbusException(0x02, "Modbus 地址未映射");
  return value;
}

function rejectWrite(_address, _value, _unitId, callback) {
  callback(modbusException(0x01, "Modbus 模拟器只允许只读功能码"));
}

function createVector(readFrame) {
  return Object.freeze({
    getCoil(address, unitId) {
      return readValue(readFrame().coils, address, unitId);
    },
    getDiscreteInput(address, unitId) {
      return readValue(readFrame().discreteInputs, address, unitId);
    },
    getHoldingRegister(address, unitId) {
      return readValue(readFrame().holdingRegisters, address, unitId);
    },
    getInputRegister(address, unitId) {
      return readValue(readFrame().inputRegisters, address, unitId);
    },
    // FC05/06/15/16 必须显式返回非法功能码，不能让请求无响应。
    setCoil: rejectWrite,
    setRegister: rejectWrite,
    setRegisterArray: rejectWrite,
  });
}

function closeServer(server) {
  return new Promise((resolve, reject) => {
    server.close((error) => {
      if (error) reject(error);
      else resolve();
    });
  });
}

/** 仅开放固定 local / docker profile，不接收任意监听地址或端口。 */
export async function startModbusLabServer(profile = "local") {
  if (profile !== "local" && profile !== "docker") {
    throw new TypeError("Modbus 模拟器 profile 无效");
  }

  let step = 0;
  let frame = createModbusLabFrame(step);
  let closing;
  const server = new ServerTCP(
    createVector(() => frame),
    {
      host: profile === "local" ? "127.0.0.1" : "0.0.0.0",
      port: MODBUS_PORT,
      unitID: MODBUS_UNIT_ID,
    },
  );

  server.on("socketError", () => undefined);
  server.on("error", () => undefined);
  try {
    await new Promise((resolve, reject) => {
      let initialized = false;
      server.once("initialized", () => {
        initialized = true;
        resolve();
      });
      server.once("serverError", () => {
        if (!initialized) reject(new Error("Modbus TCP 模拟器启动失败"));
      });
    });
  } catch {
    try {
      await closeServer(server);
    } catch {
      // 监听失败时底层 Server 可能尚未进入可关闭状态。
    }
    throw new Error("Modbus TCP 模拟器启动失败");
  }

  return Object.freeze({
    advance() {
      if (closing) throw new Error("Modbus TCP 模拟器已关闭");
      step = (step + 1) % 6;
      frame = createModbusLabFrame(step);
      return frame;
    },
    close() {
      closing ??= closeServer(server);
      return closing;
    },
  });
}
