import process from "node:process";
import { startModbusLabServer } from "./server.mjs";

if (process.argv.length !== 2) {
  process.stderr.write("Modbus TCP 模拟器不接受额外参数。\n");
  process.exit(1);
}

let simulator;
let interval;
let stopRequested = false;
let closing;

function stop() {
  stopRequested = true;
  if (interval) clearInterval(interval);
  if (!simulator) return Promise.resolve();
  closing ??= simulator.close();
  return closing;
}

function requestStop() {
  void stop().catch(() => {
    process.stderr.write("Modbus TCP 模拟器关闭失败。\n");
    process.exitCode = 1;
  });
}

process.once("SIGINT", requestStop);
process.once("SIGTERM", requestStop);

try {
  simulator = await startModbusLabServer("docker");
  if (stopRequested) {
    await stop();
  } else {
    interval = setInterval(() => {
      try {
        simulator.advance();
      } catch {
        process.stderr.write("Modbus TCP 模拟采样推进失败。\n");
        process.exitCode = 1;
        requestStop();
      }
    }, 1000);
    process.stdout.write("Modbus TCP 只读模拟器已启动。\n");
  }
} catch {
  process.stderr.write("Modbus TCP 只读模拟器启动失败。\n");
  process.exitCode = 1;
}
