import { Buffer } from "node:buffer";
import { request } from "node:http";
import type { Socket } from "node:net";
import { TextDecoder } from "node:util";
import type { GatewayAcquisitionSample } from "../../../../../packages/core/src/gateway-acquisition.ts";
import type { ReadonlyGatewayDriver } from "../../readonly-driver.ts";

export const HTTP_REST_LAB_PORT = 18485;
export const HTTP_REST_LAB_TAG_ID = "lab.http-rest.level";
const MAX_BYTES = 4096;
const TIMEOUT_MS = 1500;
const MAX_READS = 3;

/** 单次直连固定回环端点，拒绝重定向和压缩；完成必须等待请求及底层 Socket 关闭。 */
function getJson(path: "/health" | "/v1/telemetry", signal: AbortSignal): Promise<unknown> {
  if (signal.aborted) return Promise.reject(new Error("HTTP 实验操作已取消"));
  return new Promise((resolve, reject) => {
    let socket: Socket | undefined;
    let requestClosed = false;
    let socketClosed = true;
    let result: { value: unknown } | undefined;
    let failure: Error | undefined;
    const req = request({
      hostname: "127.0.0.1",
      port: HTTP_REST_LAB_PORT,
      method: "GET",
      path,
      agent: false,
      maxHeaderSize: 8192,
      headers: { Accept: "application/json", "Accept-Encoding": "identity", Connection: "close" },
    });
    const finish = (): void => {
      if (!requestClosed || !socketClosed) return;
      clearTimeout(timer);
      signal.removeEventListener("abort", onAbort);
      if (failure) reject(failure);
      else if (result) resolve(result.value);
      else reject(new Error("HTTP 实验响应未完整接收"));
    };
    const fail = (message: string): void => {
      failure ??= new Error(message);
      req.destroy();
      socket?.destroy();
    };
    const onAbort = (): void => fail("HTTP 实验操作已取消");
    const timer = setTimeout(() => fail("HTTP 实验操作超时"), TIMEOUT_MS);
    req.once("socket", (assigned) => {
      socket = assigned;
      socketClosed = false;
      assigned.once("close", () => {
        socketClosed = true;
        finish();
      });
      if (failure) assigned.destroy();
    });
    req.once("close", () => {
      requestClosed = true;
      finish();
    });
    req.on("error", () => fail("HTTP 实验网络请求失败"));
    req.once("response", (response) => {
      response.on("error", () => fail("HTTP 实验响应传输失败"));
      const types = response.headersDistinct["content-type"];
      const length = response.headers["content-length"];
      if (
        response.statusCode !== 200 ||
        types?.length !== 1 ||
        !/^application\/json(?:;\s*charset=utf-8)?$/iu.test(types[0] ?? "") ||
        response.headers["content-encoding"] !== undefined ||
        (length !== undefined && (!/^\d+$/u.test(length) || Number(length) > MAX_BYTES))
      ) {
        fail("HTTP 实验响应状态、类型或长度无效");
        return;
      }
      const chunks: Buffer[] = [];
      let bytes = 0;
      response.on("data", (chunk: Buffer) => {
        if (failure) return;
        bytes += chunk.length;
        if (bytes > MAX_BYTES) fail("HTTP 实验响应超过字节上限");
        else chunks.push(chunk);
      });
      response.once("end", () => {
        if (failure) return;
        if (!response.complete || bytes === 0 || response.rawTrailers.length !== 0) {
          fail("HTTP 实验响应未完整接收");
          return;
        }
        try {
          const value: unknown = JSON.parse(
            new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks, bytes)),
          );
          result = { value };
          socket?.destroy();
        } catch {
          fail("HTTP 实验响应 JSON 或编码无效");
        }
      });
    });
    signal.addEventListener("abort", onAbort, { once: true });
    if (signal.aborted) onAbort();
    else req.end();
  });
}

function record(input: unknown, keys: readonly string[]): Record<string, unknown> {
  if (input === null || typeof input !== "object" || Array.isArray(input)) {
    throw new Error("HTTP 实验响应字段无效");
  }
  const actual = Object.keys(input);
  if (actual.length !== keys.length || keys.some((key) => !Object.hasOwn(input, key))) {
    throw new Error("HTTP 实验响应字段无效");
  }
  return input as Record<string, unknown>;
}

/** 仅接受本机实验 profile，不接收 URL、请求头、凭据或写入方法。 */
export function createHttpRestLabGatewayDriver(profile: unknown): ReadonlyGatewayDriver {
  if (profile !== "local") throw new TypeError("HTTP 实验配置无效");
  let state: "NEW" | "CONNECTING" | "OPEN" | "CLOSED" = "NEW";
  const lifetime = new AbortController();
  let pending: Promise<unknown> | undefined;
  let sequence = 1;

  function exchange(path: "/health" | "/v1/telemetry", signal: AbortSignal): Promise<unknown> {
    pending = getJson(path, AbortSignal.any([signal, lifetime.signal]));
    return pending;
  }

  async function close(): Promise<void> {
    state = "CLOSED";
    lifetime.abort();
    await pending?.then(
      () => undefined,
      () => undefined,
    );
  }

  return {
    async connect(signal: AbortSignal): Promise<void> {
      if (state !== "NEW" || signal.aborted) throw new Error("HTTP 实验连接状态无效");
      state = "CONNECTING";
      try {
        const response = record(await exchange("/health", signal), ["status"]);
        if (response.status !== "ready" || state !== "CONNECTING" || signal.aborted) {
          throw new Error("HTTP 实验就绪响应无效");
        }
        state = "OPEN";
      } catch (error) {
        await close();
        throw error;
      } finally {
        pending = undefined;
      }
    },
    async read(signal: AbortSignal): Promise<readonly GatewayAcquisitionSample[]> {
      if (state !== "OPEN" || pending || signal.aborted) {
        throw new Error("HTTP 实验读取状态无效");
      }
      try {
        if (sequence > MAX_READS) throw new Error("HTTP 实验会话读取次数耗尽");
        const {
          sequence: received,
          value,
          quality,
        } = record(await exchange("/v1/telemetry", signal), ["sequence", "value", "quality"]);
        if (
          state !== "OPEN" ||
          signal.aborted ||
          received !== sequence ||
          (quality !== "GOOD" && quality !== "UNCERTAIN" && quality !== "BAD") ||
          (quality === "BAD"
            ? value !== null
            : typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 100)
        ) {
          throw new Error("HTTP 实验响应序号、质量或数值无效");
        }
        sequence += 1;
        return Object.freeze([
          Object.freeze({
            tagId: HTTP_REST_LAB_TAG_ID,
            value: value as number | null,
            quality,
            sourceTimestamp: null,
          }),
        ]);
      } catch (error) {
        await close();
        throw error;
      } finally {
        pending = undefined;
      }
    },
    close,
  };
}
