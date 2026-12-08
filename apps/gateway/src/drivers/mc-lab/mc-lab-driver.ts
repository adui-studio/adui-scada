import { Buffer } from "node:buffer";
import { Socket } from "node:net";
import type { GatewayAcquisitionSample } from "../../../../../packages/core/src/gateway-acquisition.ts";
import type { ReadonlyGatewayDriver } from "../../readonly-driver.ts";

export const MC_LAB_PORT = 15016;
export const MC_LAB_TAG_ID = "lab.mc.level";
const TIMEOUT_MS = 1500;
const MAX_READS = 2;

/** 固定 SLMP 4E 二进制读字实验，仅允许本机单连接和单在途操作。 */
export function createMcLabGatewayDriver(profile: unknown): ReadonlyGatewayDriver {
  if (profile !== "local") throw new TypeError("MC 固定实验配置无效");
  const socket = new Socket();
  let state: "NEW" | "CONNECTING" | "OPEN" | "CLOSED" = "NEW";
  let serial = 1;
  let reading = false;
  let failPending: ((message: string) => void) | undefined;
  let receive: ((chunk: Buffer) => void) | undefined;
  const closed = new Promise<void>((resolve) => {
    socket.once("close", () => {
      state = "CLOSED";
      failPending?.("MC 固定实验连接已关闭");
      resolve();
    });
  });
  socket.on("error", () => {
    failPending?.("MC 固定实验网络操作失败");
    socket.destroy();
  });
  socket.on("data", (chunk: Buffer) => {
    if (receive) receive(chunk);
    else socket.destroy();
  });

  function close(): Promise<void> {
    state = "CLOSED";
    failPending?.("MC 固定实验操作已取消");
    socket.destroy();
    return closed;
  }

  function bounded<T>(signal: AbortSignal, start: (done: (value: T) => void) => void): Promise<T> {
    if (signal.aborted || socket.destroyed || failPending) {
      return Promise.reject(new Error("MC 固定实验操作状态无效"));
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
        socket.destroy();
        reject(new Error(message));
      };
      const onAbort = (): void => fail("MC 固定实验操作已取消");
      const timer = setTimeout(() => fail("MC 固定实验操作超时"), TIMEOUT_MS);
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
        fail("MC 固定实验网络操作失败");
      }
    });
  }

  function readWord(signal: AbortSignal): Promise<number> {
    // 固定自身站路由、监视定时器一秒、0401/0000、D100 一个字。
    const request = Buffer.from("54000000000000ffff03000c00040001040000640000a80100", "hex");
    request.writeUInt16LE(serial, 2);
    const header = Buffer.from("d4000000000000ffff030004000000", "hex");
    header.writeUInt16LE(serial, 2);
    return bounded<number>(signal, (done) => {
      const response = Buffer.alloc(17);
      let offset = 0;
      receive = (chunk) => {
        if (chunk.length > response.length - offset) {
          failPending?.("MC 固定实验响应超过预期长度");
          return;
        }
        chunk.copy(response, offset);
        offset += chunk.length;
        const prefixLength = Math.min(offset, header.length);
        if (!response.subarray(0, prefixLength).equals(header.subarray(0, prefixLength))) {
          failPending?.("MC 固定实验响应头、序号、长度或结束码无效");
          return;
        }
        if (offset === response.length) done(response.readUInt16LE(15) / 10);
      };
      socket.write(request);
    });
  }

  return {
    async connect(signal: AbortSignal): Promise<void> {
      if (state !== "NEW" || signal.aborted) throw new Error("MC 固定实验连接状态无效");
      state = "CONNECTING";
      try {
        await bounded<void>(signal, (done) => {
          socket.connect(MC_LAB_PORT, "127.0.0.1", () => done());
        });
        if (state !== "CONNECTING" || signal.aborted || socket.destroyed) {
          throw new Error("MC 固定实验连接已取消");
        }
        state = "OPEN";
      } catch (error) {
        await close();
        throw error;
      }
    },
    async read(signal: AbortSignal): Promise<readonly GatewayAcquisitionSample[]> {
      if (state !== "OPEN" || reading || signal.aborted) {
        throw new Error("MC 固定实验读取状态无效");
      }
      reading = true;
      try {
        if (serial > MAX_READS) throw new Error("MC 固定实验会话读取次数耗尽");
        const value = await readWord(signal);
        if (state !== "OPEN" || signal.aborted || socket.destroyed || value > 100) {
          throw new Error("MC 固定实验响应数值或读取状态无效");
        }
        serial += 1;
        return Object.freeze([
          Object.freeze({
            tagId: MC_LAB_TAG_ID,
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
