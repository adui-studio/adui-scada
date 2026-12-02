import { spawn } from "node:child_process";
import type { ChildProcessByStdio } from "node:child_process";
import type { Readable } from "node:stream";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import process from "node:process";
import { GATEWAY_LAB_SCOPE } from "@adui/scada-core";
import type { LocalGatewayReceiver } from "./local-gateway-receiver.js";

const RESTART_LIMIT = 2;
const RESTART_DELAY_MS = 1500;
const FRESHNESS_INTERVAL_MS = 250;
const PIPE_IDLE_LIMIT_MS = 10_000;
const STOP_GRACE_MS = 1000;
const EXIT_CONFIRM_LIMIT_MS = 2500;

type GatewayChild = ChildProcessByStdio<null, Readable, null>;
export type GatewaySupervisorResult =
  | "STOPPED"
  | "RETRY_EXHAUSTED"
  | "UNCONFIRMED_EXIT"
  | "RECEIVER_REJECTED";
type AttemptResult = "CLOSED" | "UNCONFIRMED_EXIT" | "RECEIVER_REJECTED";

/** 只启动固定合成入口，不接受外部命令、地址或业务环境。 */
export function spawnLocalGateway(): GatewayChild {
  const entry = fileURLToPath(new URL("../../../gateway/src/main.ts", import.meta.url));
  const flags = process.execArgv.filter(
    (flag) =>
      flag === "--experimental-strip-types" || flag === "--disable-warning=ExperimentalWarning",
  );
  const env =
    process.platform === "win32" && process.env.SystemRoot
      ? { SystemRoot: process.env.SystemRoot }
      : {};
  return spawn(process.execPath, [...flags, entry, "--continuous"], {
    env,
    stdio: ["ignore", "pipe", "ignore"],
    windowsHide: true,
  });
}

/** 单次实验生命周期；只有确认旧进程 close 后才允许下一次启动。 */
export class LocalGatewaySupervisor {
  private readonly controller = new AbortController();
  private readonly receiver: LocalGatewayReceiver;
  private readonly launch: () => GatewayChild;
  private started = false;
  private running: Promise<GatewaySupervisorResult> | null = null;

  constructor(receiver: LocalGatewayReceiver, launch: () => GatewayChild = spawnLocalGateway) {
    this.receiver = receiver;
    this.launch = launch;
  }

  start(): Promise<GatewaySupervisorResult> {
    if (this.started || this.controller.signal.aborted) {
      throw new Error("网关实验监督器不可重复启动");
    }
    this.started = true;
    this.running = this.run();
    return this.running;
  }

  stop(): Promise<GatewaySupervisorResult> {
    this.controller.abort();
    return this.running ?? Promise.resolve("STOPPED");
  }

  private async run(): Promise<GatewaySupervisorResult> {
    const signal = this.controller.signal;
    for (let attempt = 0; attempt <= RESTART_LIMIT; attempt += 1) {
      if (signal.aborted) return "STOPPED";
      const result = await this.runChild(signal);
      if (result !== "CLOSED") return result;
      if (signal.aborted) return "STOPPED";
      if (attempt < RESTART_LIMIT) {
        try {
          await delay(RESTART_DELAY_MS, undefined, { signal });
        } catch {
          return "STOPPED";
        }
      }
    }
    return "RETRY_EXHAUSTED";
  }

  private async runChild(signal: AbortSignal): Promise<AttemptResult> {
    let channel;
    try {
      channel = this.receiver.open(GATEWAY_LAB_SCOPE);
    } catch {
      return "RECEIVER_REJECTED";
    }
    let child: GatewayChild;
    try {
      child = this.launch();
    } catch {
      channel.end();
      return "CLOSED";
    }
    return new Promise<AttemptResult>((resolve) => {
      let phase: "ACTIVE" | "STOPPING" | "DONE" = "ACTIVE";
      let lastOutput = performance.now();
      let grace: ReturnType<typeof setTimeout> | undefined;
      let deadline: ReturnType<typeof setTimeout> | undefined;
      const sendSignal = (name: NodeJS.Signals): void => {
        try {
          child.kill(name);
        } catch {
          // 仍须等待 close；发送信号失败不能作为退出确认。
        }
      };
      const finish = (confirmed: boolean): void => {
        if (phase === "DONE") return;
        phase = "DONE";
        clearInterval(watchdog);
        clearTimeout(grace);
        clearTimeout(deadline);
        signal.removeEventListener("abort", onAbort);
        channel.end();
        if (!confirmed) {
          child.stdout.destroy();
          child.unref();
        }
        resolve(confirmed ? "CLOSED" : "UNCONFIRMED_EXIT");
      };
      const terminate = (graceful: boolean): void => {
        if (phase !== "ACTIVE") return;
        phase = "STOPPING";
        // 先撤销采集身份；旧子进程的迟到字节不得进入接收器。
        channel.end();
        sendSignal(graceful ? "SIGTERM" : "SIGKILL");
        if (graceful) grace = setTimeout(() => sendSignal("SIGKILL"), STOP_GRACE_MS);
        deadline = setTimeout(() => finish(false), EXIT_CONFIRM_LIMIT_MS);
      };
      // 停止可能由同步订阅回调请求，延迟到接收器当前提交结束后撤销。
      const onAbort = (): void => queueMicrotask(() => terminate(true));
      const watchdog = setInterval(() => {
        if (phase !== "ACTIVE") return;
        this.receiver.checkFreshness();
        if (performance.now() - lastOutput > PIPE_IDLE_LIMIT_MS) terminate(false);
      }, FRESHNESS_INTERVAL_MS);
      child.stdout.on("data", (chunk: Buffer) => {
        if (phase !== "ACTIVE" || signal.aborted) return;
        if (!channel.push(chunk)) terminate(false);
        else lastOutput = performance.now();
      });
      child.stdout.once("error", () => terminate(false));
      child.stdout.once("end", () => terminate(false));
      child.once("error", () => terminate(false));
      child.once("close", () => finish(true));
      signal.addEventListener("abort", onAbort, { once: true });
      if (signal.aborted) onAbort();
    });
  }
}
