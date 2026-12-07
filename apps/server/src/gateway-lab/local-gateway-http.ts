import type { IncomingMessage, ServerResponse } from "node:http";
import { GATEWAY_LAB_SCOPE } from "@adui/scada-core";
import type { LocalGatewayReceiver } from "./local-gateway-receiver.js";

export const GATEWAY_LAB_HTTP_PORT = 4181;
const MAX_STREAMS = 16;
const HEARTBEAT_MS = 5000;

/** 仅用于独立回环实验服务；没有设备控制、写入接口或跨域授权。 */
export class LocalGatewayHttp {
  private readonly receiver: LocalGatewayReceiver;
  private readonly port: number;
  private readonly streams = new Set<() => void>();
  private closed = false;

  constructor(receiver: LocalGatewayReceiver, port = GATEWAY_LAB_HTTP_PORT) {
    this.receiver = receiver;
    this.port = port;
  }

  private json(response: ServerResponse, status: number, value: unknown): void {
    response.statusCode = status;
    response.setHeader("Content-Type", "application/json; charset=utf-8");
    response.end(JSON.stringify(value));
  }

  readonly handle = (request: IncomingMessage, response: ServerResponse): void => {
    response.setHeader("Cache-Control", "no-store");
    response.setHeader("X-Content-Type-Options", "nosniff");
    const site = request.headers["sec-fetch-site"];
    const origin = request.headers.origin;
    if (
      request.socket.remoteAddress !== "127.0.0.1" ||
      request.headers.host !== `127.0.0.1:${this.port}` ||
      (site !== undefined && site !== "same-origin" && site !== "none") ||
      (origin !== undefined && !/^http:\/\/(?:127\.0\.0\.1|localhost):[0-9]{1,5}$/.test(origin))
    ) {
      this.json(response, 403, { message: "网关实验仅允许受控本机访问" });
      return;
    }
    if (this.closed) {
      this.json(response, 503, { message: "网关实验已关闭" });
      return;
    }
    if (request.method !== "GET") {
      response.setHeader("Allow", "GET");
      response.setHeader("Connection", "close");
      this.json(response, 405, { message: "网关实验仅允许只读请求" });
      return;
    }
    if (
      request.headers["transfer-encoding"] ||
      (request.headers["content-length"] ?? "0") !== "0"
    ) {
      response.setHeader("Connection", "close");
      this.json(response, 400, { message: "网关实验不接收请求体" });
      return;
    }
    if (request.url === "/gateway-lab/tags") {
      this.json(response, 200, this.receiver.snapshot(GATEWAY_LAB_SCOPE));
      return;
    }
    if (request.url !== "/gateway-lab/events") {
      this.json(response, 404, { message: "网关实验接口不存在" });
      return;
    }
    if (this.streams.size >= MAX_STREAMS) {
      this.json(response, 503, { message: "网关实验订阅已达上限" });
      return;
    }
    this.subscribe(response);
  };

  private subscribe(response: ServerResponse): void {
    let disposed = false;
    let unsubscribe: (() => void) | undefined;
    let heartbeat: ReturnType<typeof setInterval> | undefined;
    const dispose = (): void => {
      if (disposed) return;
      disposed = true;
      this.streams.delete(dispose);
      clearInterval(heartbeat);
      unsubscribe?.();
      response.destroy();
    };
    const write = (frame: string): void => {
      if (disposed) return;
      try {
        // 不排队等待慢客户端；一次写入发生背压即关闭该订阅。
        if (!response.write(frame)) dispose();
      } catch {
        dispose();
      }
    };
    this.streams.add(dispose);
    response.once("close", dispose);
    response.once("error", dispose);
    response.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    response.setHeader("X-Accel-Buffering", "no");
    try {
      unsubscribe = this.receiver.subscribe(GATEWAY_LAB_SCOPE, (event) => {
        write("data: " + JSON.stringify(event) + "\n\n");
      });
      // 初始快照同步送达，背压关闭可能早于 unsubscribe 返回。
      if (disposed) {
        unsubscribe();
        return;
      }
      heartbeat = setInterval(() => write("event: heartbeat\ndata: {}\n\n"), HEARTBEAT_MS);
    } catch {
      if (!response.headersSent && !response.destroyed) {
        response.removeHeader("X-Accel-Buffering");
        this.json(response, 503, { message: "网关实验订阅不可用" });
      } else {
        dispose();
      }
    }
  }

  close(): void {
    this.closed = true;
    // 固定本轮关闭快照，允许释放回调移除当前集合成员。
    const streams = Array.from(this.streams);
    for (const dispose of streams) dispose();
  }
}
