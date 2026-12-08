import { Buffer } from "node:buffer";
import { createServer } from "node:net";
import { resolve } from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";

const PORT = 14898;
const REQUESTS = Object.freeze([
  "00002c0000007f000001010120037f00000101023075020004000c0000000000000001000000204000006400000002000000",
  "00002c0000007f000001010120037f00000101023075020004000c0000000000000002000000204000006400000002000000",
]);
const RESPONSES = Object.freeze([
  "00002a0000007f000001010230757f00000101012003020005000a00000000000000010000000000000002000000d200",
  "00002a0000007f000001010230757f00000101012003020005000a00000000000000020000000000000002000000dc00",
]);

/** 独立固定金样模拟器，只允许一个连接和两次读字，不解释其他命令。 */
export async function startAdsLabSimulator(mode) {
  if (mode !== "normal" && mode !== "replay") throw new TypeError("ADS 实验模拟模式无效");
  const sockets = new Set();
  let accepted = false;
  let reads = 0;
  let rejected = 0;
  const server = createServer((socket) => {
    sockets.add(socket);
    socket.on("error", () => undefined);
    socket.once("close", () => sockets.delete(socket));
    socket.setTimeout(2000, () => socket.destroy());
    if (accepted) {
      rejected += 1;
      socket.destroy();
      return;
    }
    accepted = true;
    let pending = Buffer.alloc(0);
    socket.on("data", (chunk) => {
      const expected = REQUESTS[reads];
      if (!expected || pending.length + chunk.length > 50) {
        rejected += 1;
        socket.destroy();
        return;
      }
      pending = Buffer.concat([pending, chunk]);
      if (!pending.equals(Buffer.from(expected, "hex").subarray(0, pending.length))) {
        rejected += 1;
        socket.destroy();
        return;
      }
      if (pending.length !== 50) return;
      const response = RESPONSES[mode === "replay" && reads === 1 ? 0 : reads];
      reads += 1;
      pending = Buffer.alloc(0);
      socket.write(Buffer.from(response, "hex"));
    });
  });
  server.maxConnections = 4;
  await new Promise((resolve, reject) => {
    const onError = () => reject(new Error("ADS 实验模拟器固定端口绑定失败"));
    server.once("error", onError);
    server.listen(PORT, "127.0.0.1", () => {
      server.off("error", onError);
      resolve(undefined);
    });
  });
  let closing;
  return {
    snapshot: () => Object.freeze({ accepted, reads, rejected, activeConnections: sockets.size }),
    close() {
      if (!closing) {
        const connections = Array.from(sockets, (socket) =>
          new Promise((resolve) => socket.once("close", () => resolve(undefined))),
        );
        const listener = new Promise((resolve, reject) => {
          server.close((error) => {
            if (error) reject(new Error("ADS 实验模拟器关闭失败"));
            else resolve(undefined);
          });
        });
        for (const socket of sockets) socket.destroy();
        closing = Promise.all([listener, ...connections]).then(() => undefined);
      }
      return closing;
    },
  };
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    if (process.argv.length !== 4 || process.argv[2] !== "--confirm-ads-lab") {
      throw new Error("ADS 实验模拟器需要固定确认参数和实验模式");
    }
    const simulator = await startAdsLabSimulator(process.argv[3]);
    process.stdout.write("ADS 实验模拟器已就绪，最长运行三十秒。\n");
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
    process.stderr.write("ADS 实验模拟器启动或关闭失败。\n");
    process.exitCode = 1;
  }
}
