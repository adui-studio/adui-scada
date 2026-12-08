import { Buffer } from "node:buffer";
import { createSocket } from "node:dgram";
import { resolve } from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";

const PORT = 19617;
const REQUESTS = Object.freeze([
  "800002000100000200010101820064000001",
  "800002000100000200020101820064000001",
]);
const RESPONSES = Object.freeze([
  "c00002000200000100010101000000d2",
  "c00002000200000100020101000000dc",
]);

/** 独立固定金样模拟器，仅接收回环 UDP 单一对端的两次读字请求。 */
export async function startFinsLabSimulator(mode) {
  if (mode !== "normal" && mode !== "replay") throw new TypeError("FINS 实验模拟模式无效");
  const socket = createSocket("udp4");
  let peerPort;
  let reads = 0;
  let rejected = 0;
  let closing = false;
  let failed = false;
  const closed = new Promise((resolve) => socket.once("close", () => resolve(undefined)));
  function close() {
    if (!closing) {
      closing = true;
      socket.close();
    }
    return closed;
  }
  try {
    await new Promise((resolve, reject) => {
      const onError = () => reject(new Error("FINS 实验模拟器固定端口绑定失败"));
      socket.once("error", onError);
      socket.bind(PORT, "127.0.0.1", () => {
        socket.off("error", onError);
        resolve(undefined);
      });
    });
  } catch (error) {
    await close();
    throw error;
  }
  socket.on("error", () => {
    failed = true;
    void close();
  });
  socket.on("message", (message, peer) => {
    if (closing) return;
    const expected = REQUESTS[reads];
    if (
      peer.address !== "127.0.0.1" ||
      (peerPort !== undefined && peerPort !== peer.port) ||
      !expected ||
      message.length !== 18 ||
      !message.equals(Buffer.from(expected, "hex"))
    ) {
      rejected += 1;
      if (rejected >= 4) void close();
      return;
    }
    peerPort = peer.port;
    const response = RESPONSES[mode === "replay" && reads === 1 ? 0 : reads];
    reads += 1;
    socket.send(Buffer.from(response, "hex"), peer.port, "127.0.0.1", (error) => {
      if (error) {
        failed = true;
        void close();
      }
    });
  });
  return {
    snapshot: () => Object.freeze({ reads, rejected, peerLocked: peerPort !== undefined, failed }),
    async close() {
      await close();
      if (failed) throw new Error("FINS 实验模拟器网络操作失败");
    },
  };
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    if (process.argv.length !== 4 || process.argv[2] !== "--confirm-fins-lab") {
      throw new Error("FINS 实验模拟器需要固定确认参数和实验模式");
    }
    const simulator = await startFinsLabSimulator(process.argv[3]);
    process.stdout.write("FINS 实验模拟器已就绪，最长运行三十秒。\n");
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
    process.stderr.write("FINS 实验模拟器启动或关闭失败。\n");
    process.exitCode = 1;
  }
}
