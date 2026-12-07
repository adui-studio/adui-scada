import { Buffer } from "node:buffer";
import { Socket } from "node:net";
import type { GatewayAcquisitionSample } from "../../../../../packages/core/src/gateway-acquisition.ts";
import type { ReadonlyGatewayDriver } from "../../readonly-driver.ts";

export const IEC104_LAB_PORT = 12404;
export const IEC104_LAB_TAG_ID = "lab.iec104.level";
const TIMEOUT_MS = 1500;
const MAX_READS = 64;

/** 固定回环实验：仅启动数据传输、读取单个模拟量并确认接收。 */
export function createIec104LabGatewayDriver(profile: unknown): ReadonlyGatewayDriver {
  if (profile !== "local") throw new TypeError("IEC 104 固定实验配置无效");
  const socket = new Socket();
  let state: "NEW" | "CONNECTING" | "OPEN" | "CLOSED" = "NEW";
  let reading = false;
  let count = 0;
  let failPending: ((message: string) => void) | undefined;
  let receive: ((chunk: Buffer) => void) | undefined;
  const closed = new Promise<void>((resolve) => {
    socket.once("close", () => {
      state = "CLOSED";
      failPending?.("IEC 104 固定实验连接已关闭");
      resolve();
    });
  });
  socket.on("error", () => {
    failPending?.("IEC 104 固定实验网络操作失败");
    socket.destroy();
  });
  socket.on("data", (chunk: Buffer) => {
    if (receive) receive(chunk);
    else socket.destroy();
  });

  function close(): Promise<void> {
    state = "CLOSED";
    failPending?.("IEC 104 固定实验连接已关闭");
    socket.destroy();
    return closed;
  }

  function bounded<T>(signal: AbortSignal, start: (done: (value: T) => void) => void): Promise<T> {
    if (signal.aborted || socket.destroyed || failPending) {
      return Promise.reject(new Error("IEC 104 固定实验操作状态无效"));
    }
    return new Promise<T>((resolve, reject) => {
      let settled = false;
      const cleanup = (): void => {
        clearTimeout(timer);
        signal.removeEventListener("abort", onAbort);
        receive = undefined;
        failPending = undefined;
      };
      const fail = (message: string): void => {
        if (settled) return;
        settled = true;
        cleanup();
        socket.destroy();
        reject(new Error(message));
      };
      const onAbort = (): void => fail("IEC 104 固定实验操作已取消");
      const timer = setTimeout(() => fail("IEC 104 固定实验操作超时"), TIMEOUT_MS);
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
        fail("IEC 104 固定实验网络操作失败");
      }
    });
  }

  function exchange(request: Buffer, length: number, signal: AbortSignal): Promise<Buffer> {
    return bounded<Buffer>(signal, (done) => {
      const response = Buffer.alloc(length);
      let offset = 0;
      receive = (chunk) => {
        if (chunk.length > length - offset) {
          failPending?.("IEC 104 固定实验响应长度无效");
          return;
        }
        chunk.copy(response, offset);
        offset += chunk.length;
        if (offset >= 2 && (response[0] !== 0x68 || response[1] !== length - 2)) {
          failPending?.("IEC 104 固定实验响应头无效");
          return;
        }
        if (offset === length) done(response);
      };
      socket.write(request);
    });
  }

  return {
    async connect(signal: AbortSignal): Promise<void> {
      if (state !== "NEW" || signal.aborted) throw new Error("IEC 104 固定实验连接状态无效");
      state = "CONNECTING";
      try {
        await bounded<void>(signal, (done) => {
          socket.connect(IEC104_LAB_PORT, "127.0.0.1", () => done());
        });
        const response = await exchange(Buffer.from("680407000000", "hex"), 6, signal);
        if (!response.equals(Buffer.from("68040b000000", "hex"))) {
          throw new Error("IEC 104 固定实验启动确认无效");
        }
        if (state !== "CONNECTING" || signal.aborted || socket.destroyed) {
          throw new Error("IEC 104 固定实验连接已取消");
        }
        state = "OPEN";
      } catch (error) {
        await close();
        throw error;
      }
    },
    async read(signal: AbortSignal): Promise<readonly GatewayAcquisitionSample[]> {
      if (state !== "OPEN" || reading || signal.aborted) {
        throw new Error("IEC 104 固定实验读取状态无效");
      }
      reading = true;
      try {
        if (count >= MAX_READS) throw new Error("IEC 104 固定实验会话序号耗尽");
        const request = Buffer.from("680d00000000660105000100010000", "hex");
        request.writeUInt16LE(count * 2, 2);
        request.writeUInt16LE(count * 2, 4);
        const response = await exchange(request, 20, signal);
        const expected = Buffer.from("6812000000000d0105000100010000", "hex");
        expected.writeUInt16LE(count * 2, 2);
        expected.writeUInt16LE((count + 1) * 2, 4);
        if (!response.subarray(0, 15).equals(expected)) {
          throw new Error("IEC 104 固定实验响应序号或信息对象无效");
        }
        if (response[19] !== 0) throw new Error("IEC 104 固定实验响应质量无效");
        const value = response.readFloatLE(15);
        if (!Number.isFinite(value) || value < 0 || value > 100) {
          throw new Error("IEC 104 固定实验响应数值无效");
        }
        const ack = Buffer.from("680401000000", "hex");
        ack.writeUInt16LE((count + 1) * 2, 4);
        await bounded<void>(signal, (done) => {
          socket.write(ack, (error) => {
            if (error) failPending?.("IEC 104 固定实验接收确认失败");
            else done();
          });
        });
        if (state !== "OPEN" || signal.aborted || socket.destroyed) {
          throw new Error("IEC 104 固定实验读取已取消");
        }
        count += 1;
        return Object.freeze([
          Object.freeze({
            tagId: IEC104_LAB_TAG_ID,
            value,
            quality: "GOOD" as const,
            sourceTimestamp: null,
          }),
        ]);
      } catch (error) {
        await close();
        throw error;
      } finally {
        reading = false;
      }
    },
    close,
  };
}
