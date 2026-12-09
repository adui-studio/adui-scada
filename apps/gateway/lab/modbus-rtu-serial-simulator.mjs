import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { existsSync } from "node:fs";
import process from "node:process";

const confirmation = "--confirm-modbus-rtu-serial-simulator";
const rootEnv = new URL("../../../.env", import.meta.url);
let stage = "启动确认";

function crc16(data) {
  let crc = 0xffff;
  for (const byte of data) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ ((crc & 1) === 1 ? 0xa001 : 0);
    }
  }
  return crc;
}

function response(raw) {
  const body = Buffer.from([1, 4, 2, (raw >> 8) & 255, raw & 255]);
  const crc = crc16(body);
  return Buffer.concat([body, Buffer.from([crc & 255, crc >>> 8])]);
}

function writeEvent(event, extra = {}) {
  process.stdout.write(JSON.stringify({ event, ...extra }) + "\n");
}

async function run() {
  if (process.argv.length !== 3 || process.argv[2] !== confirmation) {
    throw new Error("必须显式确认启动 Modbus RTU 串口模拟器");
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error("Modbus RTU 本机串口模拟器禁止在生产环境运行");
  }
  stage = "读取根环境配置";
  if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);
  if (process.env.NODE_ENV === "production") {
    throw new Error("Modbus RTU 本机串口模拟器禁止在生产环境运行");
  }
  if (process.env.SCADA_GATEWAY_MODBUS_RTU_LAB_ENABLED !== "true") {
    throw new Error("必须显式启用 Modbus RTU 本机实验");
  }

  stage = "串口模块加载";
  const {
    createSerialPortOpenOptions,
    loadNativeSerialPortBinding,
    readSerialPortBytes,
    resolveModbusRtuSerialPortPath,
  } = await import("../src/drivers/modbus-rtu/serialport-binding.ts");
  stage = "端点配置";
  const driverPath = resolveModbusRtuSerialPortPath(process.env.SCADA_GATEWAY_MODBUS_RTU_PORT);
  const path = resolveModbusRtuSerialPortPath(process.env.SCADA_GATEWAY_MODBUS_RTU_SIMULATOR_PORT);
  const comparableDriverPath = process.platform === "win32" ? driverPath.toUpperCase() : driverPath;
  const comparableSimulatorPath = process.platform === "win32" ? path.toUpperCase() : path;
  stage = "双端点校验";
  if (comparableDriverPath === comparableSimulatorPath) {
    throw new Error("Modbus RTU 驱动与模拟器必须使用不同串口");
  }
  stage = "原生绑定加载";
  const binding = loadNativeSerialPortBinding();
  const controller = new AbortController();
  let port;
  let openPromise;
  let closePromise;

  function closePort() {
    if (closePromise) return closePromise;
    closePromise = (async () => {
      let active = port;
      if (!active && openPromise) {
        try {
          active = await openPromise;
        } catch {
          active = undefined;
        }
      }
      if (active?.isOpen) await active.close();
      if (port === active) port = undefined;
    })();
    return closePromise;
  }

  const cancel = () => {
    void closePort().catch(() => {});
  };
  const stop = () => controller.abort();
  controller.signal.addEventListener("abort", cancel, { once: true });
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);

  try {
    stage = "串口打开";
    openPromise = Promise.resolve()
      .then(() => binding.open(createSerialPortOpenOptions(path)))
      .then((opened) => {
        port = opened;
        return opened;
      });
    const watchdog = setTimeout(() => controller.abort(), 30000);
    try {
      port = await openPromise;
      if (!port?.isOpen || controller.signal.aborted) {
        await closePort();
        throw new Error("模拟串口未能安全打开");
      }
      writeEvent("READY");
      const expectedRequest = Buffer.from("01040000000131ca", "hex");
      for (const raw of [250, 260]) {
        stage = "等待固定请求";
        const request = await readSerialPortBytes(port, 8, controller.signal);
        stage = "校验固定请求";
        assert.ok(request.equals(expectedRequest), "模拟器只接受独立金样 FC04 请求");
        const reply = response(raw);
        stage = "发送固定响应";
        await port.write(reply);
        stage = "响应排空";
        await port.drain();
      }
      stage = "串口关闭";
      await closePort();
      writeEvent("COMPLETED", { requests: 2 });
    } finally {
      clearTimeout(watchdog);
    }
  } catch {
    try {
      await closePort();
    } catch {
      stage = "串口关闭未确认";
      throw new Error("模拟器资源关闭未确认");
    }
    throw new Error("Modbus RTU 串口模拟器执行失败");
  } finally {
    controller.signal.removeEventListener("abort", cancel);
    process.removeListener("SIGINT", stop);
    process.removeListener("SIGTERM", stop);
  }
}

run().catch((error) => {
  const safeMessage =
    error instanceof Error &&
    [
      "必须显式确认启动 Modbus RTU 串口模拟器",
      "Modbus RTU 本机串口模拟器禁止在生产环境运行",
      "必须显式启用 Modbus RTU 本机实验",
    ].includes(error.message)
      ? error.message
      : `Modbus RTU 串口模拟器失败阶段：${stage}`;
  process.stderr.write(safeMessage + "\n");
  process.exitCode = 1;
});
