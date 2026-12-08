import { Buffer } from "node:buffer";
import { createSocket } from "node:dgram";
import type { GatewayAcquisitionSample } from "../../../../../packages/core/src/gateway-acquisition.ts";
import type { ReadonlyGatewayDriver } from "../../readonly-driver.ts";

export const FINS_LAB_PORT = 19617;
export const FINS_LAB_TAG_ID = "lab.fins.level";
const TIMEOUT_MS = 1500;
const MAX_READS = 2;

/** 固定回环 FINS/UDP 实验，只允许单在途字读取，不提供设备地址或写入端口。 */
export function createFinsLabGatewayDriver(profile: unknown): ReadonlyGatewayDriver {
  if (profile !== "local") throw new TypeError("FINS 固定实验配置无效");
  const socket = createSocket("udp4");
  let state: "NEW" | "CONNECTING" | "OPEN" | "CLOSED" = "NEW";
  let closing = false;
  let reading = false;
  let sid = 1;
  let failPending: ((message: string) => void) | undefined;
  let receive: ((message: Buffer) => void) | undefined;
  const closed = new Promise<void>((resolve) => {
    socket.once("close", () => {
      state = "CLOSED";
      closing = true;
      failPending?.("FINS 固定实验套接字已关闭");
      resolve();
    });
  });

  function close(): Promise<void> {
    state = "CLOSED";
    if (!closing) {
      closing = true;
      failPending?.("FINS 固定实验操作已取消");
      socket.close();
    }
    return closed;
  }
  socket.on("error", () => {
    failPending?.("FINS 固定实验网络操作失败");
    void close();
  });
  socket.on("message", (message) => {
    if (receive) receive(message);
    else void close();
  });

  function bounded<T>(signal: AbortSignal, start: (done: (value: T) => void) => void): Promise<T> {
    if (signal.aborted || closing || failPending) {
      return Promise.reject(new Error("FINS 固定实验操作状态无效"));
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
      const onAbort = (): void => fail("FINS 固定实验操作已取消");
      const timer = setTimeout(() => fail("FINS 固定实验操作超时"), TIMEOUT_MS);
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
        fail("FINS 固定实验网络操作失败");
      }
    });
  }

  function readWord(signal: AbortSignal): Promise<number> {
    // 固定逻辑节点 2 到 1，0101 内存区读取，DM100 一个字。
    const request = Buffer.from("800002000100000200000101820064000001", "hex");
    request[9] = sid;
    const header = Buffer.from("c000020002000001000001010000", "hex");
    header[9] = sid;
    return bounded<number>(signal, (done) => {
      receive = (message) => {
        if (message.length !== 16 || !message.subarray(0, 14).equals(header)) {
          failPending?.("FINS 固定实验响应头、序号、长度或结束码无效");
          return;
        }
        done(message.readUInt16BE(14) / 10);
      };
      socket.send(request, (error) => {
        if (error) failPending?.("FINS 固定实验网络发送失败");
      });
    });
  }

  return {
    async connect(signal: AbortSignal): Promise<void> {
      if (state !== "NEW" || signal.aborted) throw new Error("FINS 固定实验连接状态无效");
      state = "CONNECTING";
      try {
        await bounded<void>(signal, (done) => {
          socket.bind(0, "127.0.0.1", () => {
            if (!closing) socket.connect(FINS_LAB_PORT, "127.0.0.1", () => done());
          });
        });
        if (state !== "CONNECTING" || signal.aborted || closing) {
          throw new Error("FINS 固定实验连接已取消");
        }
        state = "OPEN";
      } catch (error) {
        await close();
        throw error;
      }
    },
    async read(signal: AbortSignal): Promise<readonly GatewayAcquisitionSample[]> {
      if (state !== "OPEN" || reading || signal.aborted) {
        throw new Error("FINS 固定实验读取状态无效");
      }
      reading = true;
      try {
        if (sid > MAX_READS) throw new Error("FINS 固定实验会话读取次数耗尽");
        const value = await readWord(signal);
        if (state !== "OPEN" || signal.aborted || closing || value > 100) {
          throw new Error("FINS 固定实验响应数值或读取状态无效");
        }
        sid += 1;
        return Object.freeze([
          Object.freeze({
            tagId: FINS_LAB_TAG_ID,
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
