import { Buffer } from "node:buffer";
import { Socket } from "node:net";
import type { GatewayAcquisitionSample } from "../../../../../packages/core/src/gateway-acquisition.ts";
import type { ReadonlyGatewayDriver } from "../../readonly-driver.ts";

export const S7_LAB_PORT = 15102;
export const ENIP_LAB_PORT = 44819;
export const S7_LAB_TAG_ID = "lab.s7.level";
export const ENIP_LAB_TAG_ID = "lab.enip.level";
const TIMEOUT_MS = 1500;

type PlcLabProtocol = "s7" | "enip";

function invalidResponse(): never {
  throw new Error("PLC 固定实验响应不符合契约");
}

/** 单连接、单在途操作、固定回环端点；失败后只能销毁，不重用连接。 */
function createLabTransport(port: number) {
  const socket = new Socket();
  let pendingFailure: ((message: string) => void) | undefined;
  let receiver: ((chunk: Buffer) => void) | undefined;
  let connected = false;
  const closed = new Promise<void>((resolve) => {
    socket.once("close", () => {
      connected = false;
      pendingFailure?.("PLC 固定实验连接已关闭");
      resolve();
    });
  });
  socket.on("error", () => {
    pendingFailure?.("PLC 固定实验网络操作失败");
    socket.destroy();
  });
  socket.on("data", (chunk: Buffer) => {
    if (receiver) receiver(chunk);
    else socket.destroy();
  });

  function bounded<T>(signal: AbortSignal, start: (done: (value: T) => void) => void): Promise<T> {
    if (signal.aborted || socket.destroyed || pendingFailure) {
      return Promise.reject(new Error("PLC 固定实验操作状态无效"));
    }
    return new Promise<T>((resolve, reject) => {
      let settled = false;
      const cleanup = (): void => {
        clearTimeout(timer);
        signal.removeEventListener("abort", onAbort);
        pendingFailure = undefined;
        receiver = undefined;
      };
      const fail = (message: string): void => {
        if (settled) return;
        settled = true;
        cleanup();
        socket.destroy();
        reject(new Error(message));
      };
      const onAbort = (): void => fail("PLC 固定实验操作已取消");
      const timer = setTimeout(() => fail("PLC 固定实验操作超时"), TIMEOUT_MS);
      pendingFailure = fail;
      signal.addEventListener("abort", onAbort, { once: true });
      try {
        start((value) => {
          if (settled) return;
          settled = true;
          cleanup();
          resolve(value);
        });
      } catch {
        fail("PLC 固定实验网络操作失败");
      }
    });
  }

  return {
    async connect(signal: AbortSignal): Promise<void> {
      await bounded<void>(signal, (done) => {
        socket.once("connect", () => {
          connected = true;
          done();
        });
        socket.connect({ host: "127.0.0.1", port });
      });
    },
    exchange(request: Buffer, length: number, signal: AbortSignal): Promise<Buffer> {
      if (!connected || length < 1 || length > 256) {
        return Promise.reject(new Error("PLC 固定实验报文状态无效"));
      }
      return bounded<Buffer>(signal, (done) => {
        const response = Buffer.alloc(length);
        let offset = 0;
        receiver = (chunk) => {
          if (chunk.length > length - offset) {
            pendingFailure?.("PLC 固定实验响应超过预期长度");
            return;
          }
          chunk.copy(response, offset);
          offset += chunk.length;
          if (offset === length) done(response);
        };
        socket.write(request);
      });
    },
    close(): Promise<void> {
      connected = false;
      pendingFailure?.("PLC 固定实验连接已关闭");
      socket.destroy();
      return closed;
    },
  };
}

type LabTransport = ReturnType<typeof createLabTransport>;

/** 固定 ISO-on-TCP 实验：仅协商及读取单个模拟 INT，不支持地址配置。 */
function createS7Protocol(transport: LabTransport) {
  let reference = 1;
  function nextReference(): number {
    if (reference === 0xffff) throw new Error("S7 固定实验会话序号耗尽");
    reference += 1;
    return reference;
  }
  return {
    async initialize(signal: AbortSignal): Promise<void> {
      const connection = await transport.exchange(
        Buffer.from("0300001611e00000000100c1020100c2020102c0010a", "hex"),
        22,
        signal,
      );
      if (!connection.equals(Buffer.from("0300001611d00001000200c1020100c2020102c0010a", "hex"))) {
        invalidResponse();
      }
      const setup = await transport.exchange(
        Buffer.from("0300001902f08032010000000100080000f0000001000101e0", "hex"),
        27,
        signal,
      );
      if (
        !setup.equals(Buffer.from("0300001b02f080320300000001000800000000f0000001000101e0", "hex"))
      ) {
        invalidResponse();
      }
    },
    async read(signal: AbortSignal): Promise<number> {
      const ref = nextReference();
      const request = Buffer.from(
        "0300001f02f080320100000000000e00000401120a10020002000184000000",
        "hex",
      );
      request.writeUInt16BE(ref, 11);
      const response = await transport.exchange(request, 27, signal);
      const expected = Buffer.from("0300001b02f0803203000000000002000600000401ff040010", "hex");
      expected.writeUInt16BE(ref, 11);
      if (!response.subarray(0, 25).equals(expected)) invalidResponse();
      return response.readInt16BE(25) / 10;
    },
  };
}

/** 固定 EtherNet/IP 非连接实验：仅登记会话和读取单个模拟 DINT。 */
function createEnipProtocol(transport: LabTransport) {
  let session = 0;
  let sequence = 0;
  function packet(command: number, payload: Buffer): Buffer {
    if (sequence === 0xffffffff) throw new Error("EtherNet/IP 固定实验会话序号耗尽");
    sequence += 1;
    const header = Buffer.alloc(24);
    header.writeUInt16LE(command, 0);
    header.writeUInt16LE(payload.length, 2);
    header.writeUInt32LE(session, 4);
    header.writeUInt32LE(sequence, 12);
    return Buffer.concat([header, payload]);
  }
  function validateHeader(response: Buffer, command: number, payloadLength: number): number {
    const handle = response.readUInt32LE(4);
    if (
      response.readUInt16LE(0) !== command ||
      response.readUInt16LE(2) !== payloadLength ||
      handle === 0 ||
      (session !== 0 && handle !== session) ||
      response.readUInt32LE(8) !== 0 ||
      response.readUInt32LE(12) !== sequence ||
      response.readUInt32LE(16) !== 0 ||
      response.readUInt32LE(20) !== 0
    ) {
      invalidResponse();
    }
    return handle;
  }
  return {
    async initialize(signal: AbortSignal): Promise<void> {
      const payload = Buffer.from("01000000", "hex");
      const response = await transport.exchange(packet(0x65, payload), 28, signal);
      session = validateHeader(response, 0x65, 4);
      if (!response.subarray(24).equals(payload)) invalidResponse();
    },
    async read(signal: AbortSignal): Promise<number> {
      const payload = Buffer.from(
        "000000000000020000000000b2000e004c0591084c616256616c75650100",
        "hex",
      );
      const response = await transport.exchange(packet(0x6f, payload), 50, signal);
      validateHeader(response, 0x6f, 26);
      const expected = Buffer.from("000000000000020000000000b2000a00cc000000c400", "hex");
      if (!response.subarray(24, 46).equals(expected)) invalidResponse();
      return response.readInt32LE(46) / 10;
    },
  };
}

/** 只允许仓库内本机实验，不接受现场端点、地址、凭据或写入请求。 */
export function createPlcLabGatewayDriver(
  protocol: PlcLabProtocol,
  profile: unknown,
): ReadonlyGatewayDriver {
  if ((protocol !== "s7" && protocol !== "enip") || profile !== "local") {
    throw new TypeError("PLC 固定实验配置无效");
  }
  const transport = createLabTransport(protocol === "s7" ? S7_LAB_PORT : ENIP_LAB_PORT);
  const adapter = protocol === "s7" ? createS7Protocol(transport) : createEnipProtocol(transport);
  const tagId = protocol === "s7" ? S7_LAB_TAG_ID : ENIP_LAB_TAG_ID;
  let state: "NEW" | "CONNECTING" | "OPEN" | "CLOSED" = "NEW";
  let reading = false;
  return {
    async connect(signal: AbortSignal): Promise<void> {
      if (state !== "NEW" || signal.aborted) throw new Error("PLC 固定实验连接状态无效");
      state = "CONNECTING";
      try {
        await transport.connect(signal);
        await adapter.initialize(signal);
        if (state !== "CONNECTING" || signal.aborted) throw new Error("PLC 固定实验连接已取消");
        state = "OPEN";
      } catch (error) {
        state = "CLOSED";
        await transport.close();
        throw error;
      }
    },
    async read(signal: AbortSignal): Promise<readonly GatewayAcquisitionSample[]> {
      if (state !== "OPEN" || reading || signal.aborted)
        throw new Error("PLC 固定实验读取状态无效");
      reading = true;
      try {
        const value = await adapter.read(signal);
        if (state !== "OPEN" || signal.aborted || value < 0 || value > 100) invalidResponse();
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
