import "reflect-metadata";
import process from "node:process";
import type { Server } from "node:http";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { applyHttpSecurityHeaders } from "../security/http-security.js";
import { applyHttpServerPolicy } from "../security/http-server-policy.js";
import { LocalGatewayLabModule } from "./local-gateway-lab.module.js";
import { LocalGatewayReceiver } from "./local-gateway-receiver.js";
import { GATEWAY_LAB_HTTP_PORT, LocalGatewayHttp } from "./local-gateway-http.js";
import { LocalGatewaySupervisor } from "./local-gateway-supervisor.js";

/** 独立显式实验入口；不加载根 .env、默认 AppModule、身份或数据库模块。 */
async function bootstrap(): Promise<void> {
  if (
    process.env.NODE_ENV === "production" ||
    process.argv.length !== 3 ||
    process.argv[2] !== "--local-gateway-lab"
  ) {
    throw new Error("网关实验必须在非生产环境显式启动");
  }
  const app = await NestFactory.create<NestExpressApplication>(LocalGatewayLabModule, {
    logger: false,
    cors: false,
    bodyParser: false,
  });
  const receiver = app.get(LocalGatewayReceiver);
  const supervisor = new LocalGatewaySupervisor(receiver);
  const http = new LocalGatewayHttp(receiver);
  const server: Server = app.getHttpServer();
  const controller = new AbortController();
  const stop = (): void => controller.abort();
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
  try {
    applyHttpServerPolicy(server);
    applyHttpSecurityHeaders(app, false);
    app.use(http.handle);
    await app.listen(GATEWAY_LAB_HTTP_PORT, "127.0.0.1");
    if (controller.signal.aborted) return;
    process.stdout.write("本地合成网关只读 SSE 实验已启动。\n");
    const stopped = new Promise<"SIGNAL">((resolve) => {
      controller.signal.addEventListener("abort", () => resolve("SIGNAL"), { once: true });
    });
    const result = await Promise.race([supervisor.start(), stopped]);
    if (result !== "SIGNAL" && result !== "STOPPED") process.exitCode = 1;
  } finally {
    try {
      // 先失效采集并确认子进程结束，再清理实验 SSE 和 HTTP 连接。
      const result = await supervisor.stop();
      if (result !== "STOPPED") process.exitCode = 1;
    } finally {
      http.close();
      server.closeAllConnections();
      try {
        await app.close();
      } finally {
        process.off("SIGINT", stop);
        process.off("SIGTERM", stop);
      }
    }
  }
}

void bootstrap().catch(() => {
  process.stderr.write("本地合成网关只读 SSE 实验启动或关闭失败。\n");
  process.exitCode = 1;
});
