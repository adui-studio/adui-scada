import { createServer } from "node:http";
import { resolve } from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";

const PORT = 18485;
const CONFIRM = "--confirm-http-rest-lab";
const READINGS = Object.freeze([
  Object.freeze({ sequence: 1, value: 21, quality: "GOOD" }),
  Object.freeze({ sequence: 2, value: 22, quality: "UNCERTAIN" }),
  Object.freeze({ sequence: 3, value: null, quality: "BAD" }),
]);

/** 固定本机独立模拟对端，只允许一次就绪和三次只读采样。 */
export async function startHttpRestLabSimulator(mode) {
  if (mode !== "normal" && mode !== "replay") throw new TypeError("HTTP 实验模拟模式无效");
  let ready = false;
  let reads = 0;
  let rejected = 0;
  const server = createServer(
    { maxHeaderSize: 8192, requestTimeout: 2000, headersTimeout: 2000, keepAliveTimeout: 100 },
    (request, response) => {
      response.setHeader("Connection", "close");
      response.setHeader("Cache-Control", "no-store");
      response.setHeader("Content-Type", "application/json; charset=utf-8");
      if (
        request.method !== "GET" ||
        request.headers.host !== "127.0.0.1:18485" ||
        request.headers.authorization !== undefined ||
        request.headers["transfer-encoding"] !== undefined ||
        (request.headers["content-length"] !== undefined &&
          request.headers["content-length"] !== "0")
      ) {
        rejected += 1;
        response.writeHead(400).end('{"error":"请求被拒绝"}');
        return;
      }
      if (request.url === "/health" && !ready) {
        ready = true;
        response.end('{"status":"ready"}');
        return;
      }
      if (request.url === "/v1/telemetry" && ready && reads < READINGS.length) {
        const index = mode === "replay" && reads === 1 ? 0 : reads;
        reads += 1;
        response.end(JSON.stringify(READINGS[index]));
        return;
      }
      rejected += 1;
      response.writeHead(404).end('{"error":"请求被拒绝"}');
    },
  );
  server.maxConnections = 8;
  server.maxRequestsPerSocket = 1;
  server.setTimeout(2000, (socket) => socket.destroy());
  await new Promise((resolve, reject) => {
    const onError = () => reject(new Error("HTTP 实验模拟器固定端口绑定失败"));
    server.once("error", onError);
    server.listen(PORT, "127.0.0.1", () => {
      server.off("error", onError);
      resolve(undefined);
    });
  });
  let closing;
  return {
    snapshot: () => Object.freeze({ ready, reads, rejected }),
    close() {
      closing ??= new Promise((resolve, reject) => {
        server.close((error) => {
          if (error) reject(new Error("HTTP 实验模拟器关闭失败"));
          else resolve(undefined);
        });
        server.closeAllConnections();
      });
      return closing;
    },
  };
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    if (process.argv.length !== 4 || process.argv[2] !== CONFIRM) {
      throw new Error("HTTP 实验模拟器需要固定确认参数和实验模式");
    }
    const simulator = await startHttpRestLabSimulator(process.argv[3]);
    process.stdout.write("HTTP 实验模拟器已就绪，最长运行三十秒。\n");
    await new Promise((resolve) => {
      const stop = () => {
        clearTimeout(timer);
        process.off("SIGINT", stop);
        process.off("SIGTERM", stop);
        resolve(undefined);
      };
      const timer = setTimeout(stop, 30000);
      process.once("SIGINT", stop);
      process.once("SIGTERM", stop);
    });
    await simulator.close();
  } catch {
    process.stderr.write("HTTP 实验模拟器启动或关闭失败。\n");
    process.exitCode = 1;
  }
}
