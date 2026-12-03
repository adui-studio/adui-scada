import process from "node:process";
import { startOpcUaLabServer } from "./server.mjs";

if (process.argv.length !== 2) {
  process.stderr.write("OPC UA 模拟服务器不接受额外参数。\n");
  process.exit(1);
}

let lab;
let interval;
let stopRequested = false;
let closing = false;

function stop() {
  stopRequested = true;
  if (!lab || closing) return;
  closing = true;
  if (interval) clearInterval(interval);
  void lab.close().then(
    () => {
      process.stdout.write("OPC UA 模拟服务器已停止。\n");
    },
    () => {
      process.stderr.write("OPC UA 模拟服务器关闭失败。\n");
      process.exitCode = 1;
    },
  );
}

process.once("SIGINT", stop);
process.once("SIGTERM", stop);

try {
  lab = await startOpcUaLabServer("docker");
  if (stopRequested) {
    stop();
  } else {
    interval = setInterval(() => {
      try {
        lab.advance();
      } catch {
        process.stderr.write("OPC UA 模拟采样推进失败。\n");
        stop();
        process.exitCode = 1;
      }
    }, 1000);
    process.stdout.write("OPC UA 模拟服务器已就绪。\n");
  }
} catch {
  process.stderr.write("OPC UA 模拟服务器启动失败。\n");
  process.exitCode = 1;
}
