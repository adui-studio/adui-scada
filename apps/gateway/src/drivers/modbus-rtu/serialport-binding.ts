import { createRequire } from "node:module";
import process from "node:process";
import type { BindingPortInterface, OpenOptions } from "@serialport/bindings-cpp";

export type SerialPortHandle = BindingPortInterface;

export type SerialPortOpenOptions = Omit<
  Required<OpenOptions>,
  "baudRate" | "dataBits" | "parity" | "stopBits"
> & {
  readonly baudRate: 19200;
  readonly dataBits: 8;
  readonly parity: "even";
  readonly stopBits: 1;
};

export interface SerialPortBinding {
  open(options: SerialPortOpenOptions): Promise<SerialPortHandle>;
}

function isAutoDetect(value: unknown): value is () => unknown {
  return typeof value === "function";
}

function isSerialPortBinding(value: unknown): value is SerialPortBinding {
  return (
    value !== null &&
    typeof value === "object" &&
    "open" in value &&
    typeof value.open === "function"
  );
}

/** 只接受明确支持的本机设备命名，不枚举或扫描串口。 */
export function resolveModbusRtuSerialPortPath(
  value: unknown,
  platform: NodeJS.Platform = process.platform,
): string {
  if (
    typeof value !== "string" ||
    value.length === 0 ||
    value.length > 64 ||
    value.trim() !== value
  ) {
    throw new TypeError("Modbus RTU 串口路径配置无效");
  }
  if (platform === "win32") {
    const match = /^COM([1-9][0-9]{0,2})$/iu.exec(value);
    const number = match ? Number(match[1]) : 0;
    if (!match || number > 256) throw new TypeError("Modbus RTU Windows 串口配置无效");
    return "COM" + number;
  }
  if (platform === "linux" && /^\/dev\/tty(?:USB|ACM|S)(?:0|[1-9][0-9]{0,2})$/u.test(value)) {
    return value;
  }
  throw new TypeError("当前系统或 Modbus RTU 串口路径不受支持");
}

/** 固定 19200、8E1 独占打开及关闭硬件/软件流控。 */
export function createSerialPortOpenOptions(path: string): SerialPortOpenOptions {
  return Object.freeze({
    path,
    baudRate: 19200,
    dataBits: 8,
    parity: "even",
    stopBits: 1,
    lock: true,
    rtscts: false,
    xon: false,
    xoff: false,
    xany: false,
    hupcl: false,
  });
}

/** 延迟加载固定版本原生模块，使纯协议和替身测试不依赖本机串口驱动。 */
export function loadNativeSerialPortBinding(): SerialPortBinding {
  const require = createRequire(import.meta.url);
  const loaded: unknown = require("@serialport/bindings-cpp");
  if (loaded === null || typeof loaded !== "object" || !("autoDetect" in loaded)) {
    throw new Error("SerialPort 原生绑定加载失败");
  }
  const autoDetect = loaded.autoDetect;
  if (!isAutoDetect(autoDetect)) throw new Error("SerialPort 原生绑定接口无效");
  const binding = autoDetect();
  if (!isSerialPortBinding(binding)) throw new Error("SerialPort 原生绑定接口无效");
  return binding;
}

/** 累计接收指定长度，不能把一次底层 read 当作完整 RTU 帧。 */
export async function readSerialPortBytes(
  port: SerialPortHandle,
  length: number,
  signal: AbortSignal,
): Promise<Buffer> {
  if (!Number.isSafeInteger(length) || length < 1 || length > 256) {
    throw new RangeError("Modbus RTU 串口读取长度超出限制");
  }
  const buffer = Buffer.alloc(length);
  let offset = 0;
  while (offset < length) {
    if (signal.aborted) throw new Error("Modbus RTU 串口读取已取消");
    const result = await port.read(buffer, offset, length - offset);
    if (signal.aborted) throw new Error("Modbus RTU 串口读取已取消");
    if (
      result === null ||
      typeof result !== "object" ||
      result.buffer !== buffer ||
      !Number.isSafeInteger(result.bytesRead) ||
      result.bytesRead < 1 ||
      result.bytesRead > length - offset
    ) {
      throw new Error("Modbus RTU 串口接收字节数无效");
    }
    offset += result.bytesRead;
  }
  return buffer;
}
