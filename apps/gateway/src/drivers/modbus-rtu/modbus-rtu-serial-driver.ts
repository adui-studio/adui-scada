import { Buffer } from "node:buffer";
import process from "node:process";
import { setTimeout as delay } from "node:timers/promises";
import type { GatewayAcquisitionSample } from "../../../../../packages/core/src/gateway-acquisition.ts";
import type { ReadonlyGatewayDriver } from "../../readonly-driver.ts";
import { createRtuLabRequest, readRtuSerialResponse } from "../peripheral-lab/modbus-rtu-wire.ts";
import {
  createSerialPortOpenOptions,
  loadNativeSerialPortBinding,
  readSerialPortBytes,
  resolveModbusRtuSerialPortPath,
} from "./serialport-binding.ts";
import type { SerialPortBinding, SerialPortHandle } from "./serialport-binding.ts";

export const MODBUS_RTU_SERIAL_TAG_ID = "lab.modbus-rtu.level";

/** 依据固定 FC04 响应头确定长度，不使用任意帧长或可变功能码。 */
async function readFixedResponse(
  port: SerialPortHandle,
  signal: AbortSignal,
): Promise<Buffer> {
  const header = await readSerialPortBytes(port, 2, signal);
  if (header[0] !== 1) throw new Error("Modbus RTU 串口响应站号无效");
  if (header[1] === 0x84) {
    const tail = await readSerialPortBytes(port, 3, signal);
    return Buffer.concat([header, tail]);
  }
  if (header[1] !== 4) throw new Error("Modbus RTU 串口响应功能码无效");
  const byteCount = await readSerialPortBytes(port, 1, signal);
  if (byteCount[0] !== 2) throw new Error("Modbus RTU 串口响应字节数无效");
  const tail = await readSerialPortBytes(port, 4, signal);
  return Buffer.concat([header, byteCount, tail]);
}

/**
 * 固定 FC04 本机串口驱动。
 * 串口路径只来自受控进程环境，不来自工程、Tag、请求或协议报文。
 */
export function createModbusRtuSerialGatewayDriver(
  portPath: unknown,
  bindingFactory: () => SerialPortBinding = loadNativeSerialPortBinding,
): ReadonlyGatewayDriver {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Modbus RTU 本机串口驱动禁止在生产环境运行");
  }
  const path = resolveModbusRtuSerialPortPath(portPath);
  let state: "NEW" | "OPENING" | "OPEN" | "CLOSING" | "CLOSED" = "NEW";
  let port: SerialPortHandle | undefined;
  let openPromise: Promise<SerialPortHandle> | undefined;
  let closePromise: Promise<void> | undefined;
  let reading = false;

  /** 同一关闭 Promise 供取消处理和 Runner 清理共用，关闭失败不得伪报成功。 */
  function close(): Promise<void> {
    if (closePromise) return closePromise;
    state = "CLOSING";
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
      state = "CLOSED";
    })();
    return closePromise;
  }

  return {
    async connect(signal: AbortSignal): Promise<void> {
      if (state !== "NEW" || signal.aborted) {
        state = "CLOSED";
        throw new Error("Modbus RTU 串口连接状态无效");
      }
      state = "OPENING";
      let binding: SerialPortBinding;
      try {
        binding = bindingFactory();
      } catch {
        state = "CLOSED";
        throw new Error("Modbus RTU 串口绑定加载失败");
      }
      const cancel = (): void => {
        void close().catch(() => {});
      };
      signal.addEventListener("abort", cancel, { once: true });
      try {
        openPromise = Promise.resolve()
          .then(() => binding.open(createSerialPortOpenOptions(path)))
          .then((opened) => {
            port = opened;
            return opened;
          });
        const opened = await openPromise;
        if (!opened || opened.isOpen !== true) {
          await close();
          throw new Error("串口未成功打开");
        }
        if (signal.aborted || state !== "OPENING") {
          await close();
          throw new Error("Modbus RTU 串口连接已取消");
        }
        state = "OPEN";
      } catch {
        try {
          await close();
        } catch {
          throw new Error("Modbus RTU 串口打开失败且资源关闭未确认");
        }
        throw new Error("Modbus RTU 串口打开失败");
      } finally {
        signal.removeEventListener("abort", cancel);
      }
    },

    async read(signal: AbortSignal): Promise<readonly GatewayAcquisitionSample[]> {
      if (state !== "OPEN" || !port || reading) {
        throw new Error("Modbus RTU 串口读取状态无效");
      }
      if (signal.aborted) {
        try {
          await close();
        } catch {
          throw new Error("Modbus RTU 串口读取取消且资源关闭未确认");
        }
        throw new Error("Modbus RTU 串口读取已取消");
      }
      const active = port;
      reading = true;
      const cancel = (): void => {
        void close().catch(() => {});
      };
      signal.addEventListener("abort", cancel, { once: true });
      try {
        if (signal.aborted) throw new Error("Modbus RTU 串口读取已取消");
        // 每次请求前清除残留输入；RTU 无事务 ID，故失败会话不复用、不自动重连。
        await active.flush();
        if (signal.aborted) throw new Error("Modbus RTU 串口读取已取消");
        await active.write(createRtuLabRequest());
        await active.drain();
        if (signal.aborted) throw new Error("Modbus RTU 串口读取已取消");
        const response = await readFixedResponse(active, signal);
        const value = readRtuSerialResponse(response);
        // 19200 baud 采用保守的 5ms 帧间等待；不宣称 JavaScript 可证明物理层微秒时序。
        await delay(5, undefined, { signal });
        if (signal.aborted) throw new Error("Modbus RTU 串口读取已取消");
        return Object.freeze([
          Object.freeze({
            tagId: MODBUS_RTU_SERIAL_TAG_ID,
            value,
            quality: "GOOD" as const,
            sourceTimestamp: null,
          }),
        ]);
      } catch (error) {
        try {
          await close();
        } catch {
          throw new Error("Modbus RTU 串口读取失败且资源关闭未确认");
        }
        if (signal.aborted) throw new Error("Modbus RTU 串口读取已取消");
        if (error instanceof Error && error.message.startsWith("Modbus RTU ")) throw error;
        throw new Error("Modbus RTU 串口读取失败");
      } finally {
        signal.removeEventListener("abort", cancel);
        reading = false;
      }
    },

    close,
  };
}
