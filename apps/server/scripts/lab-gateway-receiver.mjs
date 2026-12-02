import { spawn } from "node:child_process";
import process from "node:process";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  LOCAL_GATEWAY_SCOPE,
  LocalGatewayReceiver,
} from "../src/gateway-lab/local-gateway-receiver.ts";

/** 只启动固定合成入口，私有管道不接受外部设备配置或任意命令。 */
export async function runGatewayReceiverLab() {
  const receiver = new LocalGatewayReceiver();
  const channel = receiver.open(LOCAL_GATEWAY_SCOPE);
  const sampleEvents = [];
  let overflow = false;
  const unsubscribe = receiver.subscribe(LOCAL_GATEWAY_SCOPE, ({ change }) => {
    if (change.values.some((value) => value.quality === "GOOD")) {
      if (sampleEvents.length < 3) sampleEvents.push(change.kind);
      else overflow = true;
    }
  });
  const entry = fileURLToPath(new URL("../../gateway/src/main.ts", import.meta.url));
  const flags = process.execArgv.filter(
    (flag) =>
      flag === "--experimental-strip-types" || flag === "--disable-warning=ExperimentalWarning",
  );
  const env =
    process.platform === "win32" && process.env.SystemRoot
      ? { SystemRoot: process.env.SystemRoot }
      : {};
  let failed = false;
  let closed = false;
  let ended = false;
  let child;
  let timer;
  let cleanupTimer;
  try {
    child = spawn(process.execPath, [...flags, entry], {
      env,
      stdio: ["ignore", "pipe", "ignore"],
      windowsHide: true,
    });
    const exit = await new Promise((done) => {
      const fail = () => {
        failed = true;
        channel.end();
        if (!closed) child.kill("SIGKILL");
      };
      child.stdout.on("data", (chunk) => {
        if (!failed && (!channel.push(chunk) || overflow)) fail();
      });
      child.stdout.once("error", fail);
      child.stdout.once("end", () => {
        ended = true;
        if (!failed && channel.end() !== "CLOSED") fail();
      });
      child.once("error", fail);
      child.once("close", (code, signal) => {
        closed = true;
        done({ code, signal });
      });
      timer = setTimeout(() => {
        fail();
        // 终止没有获得确认时也不得宣告实验成功。
        cleanupTimer = setTimeout(() => done({ code: null, signal: null }), 1000);
      }, 5000);
    });
    const final = receiver.snapshot(LOCAL_GATEWAY_SCOPE);
    if (
      failed ||
      !ended ||
      exit.code !== 0 ||
      exit.signal !== null ||
      sampleEvents.join(",") !== "snapshot,delta,delta" ||
      final.change.values.length !== 4 ||
      final.change.values.some((value) => value.quality === "GOOD" || value.quality === "UNCERTAIN")
    ) {
      throw new Error("本地网关接收实验失败");
    }
    return Object.freeze({
      mode: "SIMULATION",
      machineIdentityAuthenticated: false,
      sampleEvents,
      final,
    });
  } finally {
    clearTimeout(timer);
    clearTimeout(cleanupTimer);
    if (child && !closed) {
      child.kill("SIGKILL");
      child.stdout.destroy();
      child.unref();
    }
    unsubscribe();
    receiver.onModuleDestroy();
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const result = await runGatewayReceiverLab();
    process.stdout.write(JSON.stringify(result) + "\n");
  } catch {
    process.stderr.write("本地网关接收实验失败。\n");
    process.exitCode = 1;
  }
}
