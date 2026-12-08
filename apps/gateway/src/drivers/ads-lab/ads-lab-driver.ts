import { Buffer } from "node:buffer";
import { Socket } from "node:net";
import type { GatewayAcquisitionSample } from "../../../../../packages/core/src/gateway-acquisition.ts";
import type { ReadonlyGatewayDriver } from "../../readonly-driver.ts";

export const ADS_LAB_PORT = 14898;
export const ADS_LAB_TAG_ID = "lab.ads.level";
const TIMEOUT_MS = 1500;
const MAX_READS = 2;

/** 固定 AMS/TCP 二进制读字实验，仅允许本机单连接和单在途操作。 */
export function createAdsLabGatewayDriver(profile: unknown): ReadonlyGatewayDriver {
  if (profile !== "local") throw new TypeError("ADS 固定实验配置无效");
  const socket = new Socket();
  let state: "NEW" | "CONNECTING" | "OPEN" | "CLOSED" = "NEW";
  let invokeId = 1;
  let reading = false;
  let failPending: ((message: string) => void) | undefined;
  let receive: ((chunk: Buffer) => void) | undefined;
  const closed = new Promise<void>((resolve) => {
    socket.once("close", () => {
      state = "CLOSED";
      failPending?.("ADS 固定实验连接已关闭");
      resolve();
    });
  });
  socket.on("error", () => {
    failPending?.("ADS 固定实验网络操作失败");
    socket.destroy();
  });
  socket.on("data", (chunk: Buffer) => {
    if (receive) receive(chunk);
    else socket.destroy();
  });

  function close(): Promise<void> {
    state = "CLOSED";
    failPending?.("ADS 固定实验操作已取消");
    socket.destroy();
    return closed;
  }

  function bounded<T>(signal: AbortSignal, start: (done: (value: T) => void) => void): Promise<T> {
    if (signal.aborted || socket.destroyed || failPending) {
      return Promise.reject(new Error("ADS 固定实验操作状态无效"));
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
      const onAbort = (): void => fail("ADS 固定实验操作已取消");
      const timer = setTimeout(() => fail("ADS 固定实验操作超时"), TIMEOUT_MS);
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
        fail("ADS 固定实验网络操作失败");
      }
    });
  }

  function readWord(signal: AbortSignal): Promise<number> {
    // 固定 AMSNetId/Port、ADS Read (0x0002)、Index Group 0x4020、Offset 100、两字节。
    const request = Buffer.from("00002c0000007f000001010120037f00000101023075020004000c0000000000000000000000204000006400000002000000", "hex");
    request.writeUInt32LE(invokeId, 34);
    const header = Buffer.from("00002a0000007f000001010230757f00000101012003020005000a00000000000000000000000000000002000000", "hex");
    header.writeUInt32LE(invokeId, 34);
    return bounded<number>(signal, (done) => {
      const response = Buffer.alloc(48);
      let offset = 0;
      receive = (chunk) => {
        if (chunk.length > response.length - offset) {
          failPending?.("ADS 固定实验响应超过预期长度");
          return;
        }
        chunk.copy(response, offset);
        offset += chunk.length;
        const prefixLength = Math.min(offset, header.length);
        if (!response.subarray(0, prefixLength).equals(header.subarray(0, prefixLength))) {
          failPending?.("ADS 固定实验响应头、序号、长度或结束码无效");
          return;
        }
        if (offset === response.length) done(response.readUInt16LE(46) / 10);
      };
      socket.write(request);
    });
  }

  return {
    async connect(signal: AbortSignal): Promise<void> {
      if (state !== "NEW" || signal.aborted) throw new Error("ADS 固定实验连接状态无效");
      state = "CONNECTING";
      try {
        await bounded<void>(signal, (done) => {
          socket.connect(ADS_LAB_PORT, "127.0.0.1", () => done());
        });
        if (state !== "CONNECTING" || signal.aborted || socket.destroyed) {
          throw new Error("ADS 固定实验连接已取消");
        }
        state = "OPEN";
      } catch (error) {
        await close();
        throw error;
      }
    },
    async read(signal: AbortSignal): Promise<readonly GatewayAcquisitionSample[]> {
      if (state !== "OPEN" || reading || signal.aborted) {
        throw new Error("ADS 固定实验读取状态无效");
      }
      reading = true;
      try {
        if (invokeId > MAX_READS) throw new Error("ADS 固定实验会话读取次数耗尽");
        const value = await readWord(signal);
        if (state !== "OPEN" || signal.aborted || socket.destroyed || value > 100) {
          throw new Error("ADS 固定实验响应数值或读取状态无效");
        }
        invokeId += 1;
        return Object.freeze([
          Object.freeze({ tagId: ADS_LAB_TAG_ID, value, quality: "GOOD" as const, sourceTimestamp: null }),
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
