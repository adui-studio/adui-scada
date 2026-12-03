import process from "node:process";
import { startOpcUaLabServer } from "../src/server.mjs";

if (!process.send || process.argv.length !== 2) {
  throw new Error("只允许由隔离协议测试启动模拟器子进程");
}
const watchdog = setTimeout(() => process.exit(1), 150000);
watchdog.unref();
let lab;
let stopped = false;
let closing = false;
function stop() {
  stopped = true;
  if (!lab || closing) return;
  closing = true;
  void lab.close().then(
    () => {
      if (process.connected) process.disconnect();
    },
    () => {
      process.stderr.write("模拟服务器关闭失败。\n");
      process.exit(1);
    },
  );
}
process.once("disconnect", stop);
process.once("SIGINT", stop);
process.once("SIGTERM", stop);
try {
  lab = await startOpcUaLabServer("local");
  if (stopped) {
    stop();
  } else {
    process.on("message", (message) => {
      if (message === "stop") stop();
      else if (message === "advance" && !closing && process.connected) {
        lab.advance();
        process.send("advanced");
      } else stop();
    });
    process.send("ready");
  }
} catch {
  process.stderr.write("模拟服务器初始化或回环端口监听失败。\n");
  if (process.connected) process.send("failed");
  process.exit(1);
}
