import { Buffer } from "node:buffer";
import { createSocket } from "node:dgram";
import { Socket } from "node:net";
import type { GatewayAcquisitionSample } from "../../../../../packages/core/src/gateway-acquisition.ts";
import type { ReadonlyGatewayDriver } from "../../readonly-driver.ts";

export const DNP3_LAB_PORT = 22001;
export const BACNET_LAB_PORT = 47818;
export const DNP3_LAB_TAG_ID = "lab.dnp3.level";
export const BACNET_LAB_TAG_ID = "lab.bacnet.level";
const TIMEOUT_MS = 1500;
type TelemetryLabProtocol = "dnp3" | "bacnet";

function invalidResponse(): never {
  throw new Error("遥测固定实验响应不符合契约");
}

/** 固定回环传输，每次仅允许一个操作，任何传输故障永久销毁实例。 */
function createTransport(protocol: TelemetryLabProtocol) {
  const tcp = protocol === "dnp3" ? new Socket() : undefined;
  const udp = protocol === "bacnet" ? createSocket("udp4") : undefined;
  let closing = false;
  let connected = false;
  let failPending: ((message: string) => void) | undefined;
  let receive: ((chunk: Buffer) => void) | undefined;
  const closed = new Promise<void>((resolve) => {
    const onClose = (): void => {
      closing = true;
      connected = false;
      failPending?.("遥测固定实验连接已关闭");
      resolve();
    };
    tcp?.once("close", onClose);
    udp?.once("close", onClose);
  });
  function close(): Promise<void> {
    if (!closing) {
      closing = true;
      connected = false;
      failPending?.("遥测固定实验连接已关闭");
      tcp?.destroy();
      udp?.close();
    }
    return closed;
  }
  const onError = (): void => {
    failPending?.("遥测固定实验网络操作失败");
    void close();
  };
  const onData = (chunk: Buffer): void => {
    if (receive) receive(chunk);
    else void close();
  };
  tcp?.on("error", onError);
  udp?.on("error", onError);
  tcp?.on("data", onData);
  udp?.on("message", onData);

  function bounded<T>(signal: AbortSignal, start: (done: (value: T) => void) => void): Promise<T> {
    if (closing || failPending || signal.aborted) {
      return Promise.reject(new Error("遥测固定实验操作状态无效"));
    }
    return new Promise<T>((resolve, reject) => {
      let settled = false;
      const cleanup = (): void => {
        clearTimeout(timer);
        signal.removeEventListener("abort", onAbort);
        failPending = undefined;
        receive = undefined;
      };
      const fail = (message: string): void => {
        if (settled) return;
        settled = true;
        cleanup();
        void close();
        reject(new Error(message));
      };
      const onAbort = (): void => fail("遥测固定实验操作已取消");
      const timer = setTimeout(() => fail("遥测固定实验操作超时"), TIMEOUT_MS);
      failPending = fail;
      signal.addEventListener("abort", onAbort, { once: true });
      try {
        start((value) => {
          if (settled) return;
          settled = true;
          cleanup();
          resolve(value);
        });
      } catch {
        fail("遥测固定实验网络操作失败");
      }
    });
  }
  return {
    async connect(signal: AbortSignal): Promise<void> {
      await bounded<void>(signal, (done) => {
        const ready = (): void => {
          if (closing) return;
          connected = true;
          done();
        };
        if (tcp) tcp.connect(DNP3_LAB_PORT, "127.0.0.1", ready);
        else udp?.connect(BACNET_LAB_PORT, "127.0.0.1", ready);
      });
    },
    exchange(request: Buffer, length: number, signal: AbortSignal): Promise<Buffer> {
      if (!connected || length < 1 || length > 256) {
        return Promise.reject(new Error("遥测固定实验报文状态无效"));
      }
      return bounded<Buffer>(signal, (done) => {
        const response = Buffer.alloc(length);
        let offset = 0;
        receive = (chunk) => {
          if (chunk.length > length - offset || (udp && chunk.length !== length)) {
            failPending?.("遥测固定实验响应长度无效");
            return;
          }
          chunk.copy(response, offset);
          offset += chunk.length;
          if (offset === length) done(response);
        };
        if (tcp) tcp.write(request);
        else udp?.send(request);
      });
    },
    close,
  };
}

/** CRC-16/DNP，当前固定实验帧只有一个不超过十六字节的数据块。 */
function crc16(data: Buffer): number {
  let crc = 0;
  for (const byte of data) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ ((crc & 1) === 1 ? 0xa6bc : 0);
    }
  }
  return crc ^ 0xffff;
}

function dnp3Request(sequence: number): Buffer {
  const header = Buffer.from("05640dc4010000040000", "hex");
  header.writeUInt16LE(crc16(header.subarray(0, 8)), 8);
  const body = Buffer.from([0xc0 | sequence, 0xc0 | sequence, 1, 30, 1, 0, 0, 0, 0, 0]);
  body.writeUInt16LE(crc16(body.subarray(0, 8)), 8);
  return Buffer.concat([header, body]);
}

function dnp3Value(response: Buffer, sequence: number): number {
  const body = response.subarray(10, 25);
  const expected = Buffer.from([0xc0 | sequence, 0xc0 | sequence, 0x81, 0, 0, 30, 1, 0, 0, 0, 1]);
  if (
    response.length !== 27 ||
    !response.subarray(0, 8).equals(Buffer.from("0564144400040100", "hex")) ||
    response.readUInt16LE(8) !== crc16(response.subarray(0, 8)) ||
    response.readUInt16LE(25) !== crc16(body) ||
    !body.subarray(0, 11).equals(expected)
  ) {
    return invalidResponse();
  }
  return body.readInt32LE(11) / 10;
}

function bacnetRequest(sequence: number): Buffer {
  const request = Buffer.from("810a001101040002000c0c000000011955", "hex");
  request[8] = sequence;
  return request;
}

function bacnetValue(response: Buffer, sequence: number): number {
  const expected = Buffer.from("810a0017010030000c0c0000000119553e44", "hex");
  expected[7] = sequence;
  if (
    response.length !== 23 ||
    !response.subarray(0, 18).equals(expected) ||
    response[22] !== 0x3f
  ) {
    return invalidResponse();
  }
  return response.readFloatBE(18);
}

/** 固定本机单点读取，序号用尽后关闭，不开放地址、发现、写入或控制。 */
export function createTelemetryLabGatewayDriver(
  protocol: TelemetryLabProtocol,
  profile: unknown,
): ReadonlyGatewayDriver {
  if ((protocol !== "dnp3" && protocol !== "bacnet") || profile !== "local") {
    throw new TypeError("遥测固定实验配置无效");
  }
  const transport = createTransport(protocol);
  const tagId = protocol === "dnp3" ? DNP3_LAB_TAG_ID : BACNET_LAB_TAG_ID;
  const limit = protocol === "dnp3" ? 16 : 256;
  let state: "NEW" | "CONNECTING" | "OPEN" | "CLOSED" = "NEW";
  let sequence = 0;
  let reading = false;
  return {
    async connect(signal: AbortSignal): Promise<void> {
      if (state !== "NEW" || signal.aborted) throw new Error("遥测固定实验连接状态无效");
      state = "CONNECTING";
      try {
        await transport.connect(signal);
        if (state !== "CONNECTING" || signal.aborted) throw new Error("遥测固定实验连接已取消");
        state = "OPEN";
      } catch (error) {
        state = "CLOSED";
        await transport.close();
        throw error;
      }
    },
    async read(signal: AbortSignal): Promise<readonly GatewayAcquisitionSample[]> {
      if (state !== "OPEN" || reading || signal.aborted) {
        throw new Error("遥测固定实验读取状态无效");
      }
      reading = true;
      try {
        if (sequence >= limit) throw new Error("遥测固定实验会话序号耗尽");
        const request = protocol === "dnp3" ? dnp3Request(sequence) : bacnetRequest(sequence);
        const response = await transport.exchange(request, protocol === "dnp3" ? 27 : 23, signal);
        const value =
          protocol === "dnp3" ? dnp3Value(response, sequence) : bacnetValue(response, sequence);
        if (
          state !== "OPEN" ||
          signal.aborted ||
          !Number.isFinite(value) ||
          value < 0 ||
          value > 100
        ) {
          return invalidResponse();
        }
        sequence += 1;
        return Object.freeze([
          Object.freeze({ tagId, value, quality: "GOOD" as const, sourceTimestamp: null }),
        ]);
      } catch (error) {
        state = "CLOSED";
        await transport.close();
        throw error;
      } finally {
        reading = false;
      }
    },
    close(): Promise<void> {
      state = "CLOSED";
      return transport.close();
    },
  };
}
