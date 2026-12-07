import { performance } from "node:perf_hooks";
import type { GatewayAcquisitionSample } from "../../../../../packages/core/src/gateway-acquisition.ts";
import type { ReadonlyGatewayDriver } from "../../readonly-driver.ts";
import { MqttLabFrameGate } from "./mqtt-lab-frame.ts";

export const MQTT_LAB_QUEUE_LIMIT = 4;
export const MQTT_LAB_MAX_QUEUE_AGE_MS = 2000;
const OPERATION_TIMEOUT_MS = 3000;

type Samples = readonly GatewayAcquisitionSample[];
type State = "IDLE" | "CONNECTING" | "READY" | "FAILED" | "CLOSED";
type Pending<T> = { resolve(value: T): void; reject(error: Error): void };
type Buffered = { readonly samples: Samples; readonly receivedAt: number };

/** 内部固定报文门禁：终态通知不得保留正常缓存或恢复旧会话。 */
export interface MqttLabReceiveGate {
  accept(topic: string, payload: Uint8Array, qos: number, retain: boolean): Samples | null;
  readonly terminal?: boolean;
}

/** 内部只读传输端口；就绪必须由实际订阅确认触发，关闭完成必须确认资源释放。 */
export interface MqttLabSubscription {
  start(listener: {
    ready(): void;
    message(topic: string, payload: Uint8Array, qos: number, retain: boolean): void;
    failed(): void;
  }): void;
  close(): Promise<void>;
}

/** 将单次 MQTT 推送会话适配为共享只读读取端口，不重放缓存或隐式重连。 */
export class MqttLabReceiveDriver implements ReadonlyGatewayDriver {
  private readonly transport: MqttLabSubscription;
  private readonly now: () => number;
  private readonly gate: MqttLabReceiveGate;
  private terminal = false;
  private readonly queue: Buffered[] = [];
  private state: State = "IDLE";
  private failure: Error | null = null;
  private connecting: Pending<void> | null = null;
  private reading: Pending<Samples> | null = null;
  private started = false;
  private closing: Promise<void> | null = null;

  constructor(
    transport: MqttLabSubscription,
    now = () => performance.now(),
    gate: MqttLabReceiveGate = new MqttLabFrameGate(),
  ) {
    this.transport = transport;
    this.now = now;
    this.gate = gate;
  }

  private terminate(state: "FAILED" | "CLOSED", error: Error): void {
    this.state = state;
    this.failure = error;
    this.queue.length = 0;
    const connecting = this.connecting;
    const reading = this.reading;
    this.connecting = null;
    this.reading = null;
    connecting?.reject(error);
    reading?.reject(error);
  }

  private fail(message: string): void {
    if (this.state !== "FAILED" && this.state !== "CLOSED") {
      this.terminate("FAILED", new Error(message));
    }
  }

  private wait<T>(
    signal: AbortSignal,
    assign: (pending: Pending<T>) => void,
    timeoutMessage: string,
  ): Promise<T> {
    return new Promise((resolve, reject) => {
      const cancel = () => this.fail("MQTT 实验操作已取消");
      const timer = setTimeout(() => this.fail(timeoutMessage), OPERATION_TIMEOUT_MS);
      const cleanup = () => {
        clearTimeout(timer);
        signal.removeEventListener("abort", cancel);
      };
      assign({
        resolve(value) {
          cleanup();
          resolve(value);
        },
        reject(error) {
          cleanup();
          reject(error);
        },
      });
      signal.addEventListener("abort", cancel, { once: true });
      if (signal.aborted) cancel();
    });
  }

  private ready(): void {
    if (this.state === "READY") {
      this.fail("MQTT 实验订阅重复就绪");
    } else if (this.state === "CONNECTING") {
      this.state = "READY";
      const connecting = this.connecting;
      this.connecting = null;
      connecting?.resolve(undefined);
    }
  }

  private checkAge(now: number): void {
    const oldest = this.queue.at(0);
    if (
      !Number.isFinite(now) ||
      (oldest && (now < oldest.receivedAt || now - oldest.receivedAt >= MQTT_LAB_MAX_QUEUE_AGE_MS))
    ) {
      throw new Error("MQTT 实验接收缓存已过期或时钟无效");
    }
  }

  private message(topic: string, payload: Uint8Array, qos: number, retain: boolean): void {
    if ((this.state !== "CONNECTING" && this.state !== "READY") || this.terminal) return;
    let samples: Samples | null;
    try {
      samples = this.gate.accept(topic, payload, qos, retain);
      if (this.gate.terminal === true) {
        this.terminal = true;
        this.queue.length = 0;
        if (
          samples === null ||
          samples.length === 0 ||
          samples.some((sample) => sample.quality !== "BAD" || sample.value !== null)
        ) {
          this.fail("MQTT 实验发布会话已终止");
          return;
        }
      }
    } catch {
      this.fail("MQTT 实验接收帧或发布会话无效");
      return;
    }
    let now: number;
    try {
      now = this.now();
      this.checkAge(now);
    } catch {
      this.fail("MQTT 实验接收缓存已过期或时钟无效");
      return;
    }
    if (samples === null) return;
    if (this.reading) {
      const reading = this.reading;
      this.reading = null;
      reading.resolve(samples);
      return;
    }
    if (this.queue.length >= MQTT_LAB_QUEUE_LIMIT) {
      this.fail("MQTT 实验接收缓存已满");
      return;
    }
    this.queue.push({ samples, receivedAt: now });
  }

  connect(signal: AbortSignal): Promise<void> {
    if (this.state !== "IDLE") return Promise.reject(new Error("MQTT 实验驱动不能重复连接"));
    this.state = "CONNECTING";
    const waiting = this.wait<void>(
      signal,
      (pending) => {
        this.connecting = pending;
      },
      "MQTT 实验订阅确认超时",
    );
    if (signal.aborted) return waiting;
    this.started = true;
    try {
      this.transport.start({
        ready: () => this.ready(),
        message: (topic, payload, qos, retain) => this.message(topic, payload, qos, retain),
        failed: () => this.fail("MQTT 实验订阅连接已失效"),
      });
    } catch {
      this.fail("MQTT 实验订阅启动失败");
    }
    return waiting;
  }

  read(signal: AbortSignal): Promise<Samples> {
    if (this.state !== "READY") {
      return Promise.reject(this.failure ?? new Error("MQTT 实验订阅尚未就绪"));
    }
    if (signal.aborted) {
      const error = new Error("MQTT 实验操作已取消");
      this.terminate("FAILED", error);
      return Promise.reject(error);
    }
    if (this.reading) return Promise.reject(new Error("MQTT 实验驱动不允许并发读取"));
    try {
      this.checkAge(this.now());
    } catch {
      const error = new Error("MQTT 实验接收缓存已过期或时钟无效");
      this.terminate("FAILED", error);
      return Promise.reject(error);
    }
    const buffered = this.queue.shift();
    if (buffered) return Promise.resolve(buffered.samples);
    if (this.terminal) {
      const error = new Error("MQTT 实验发布会话已终止");
      this.terminate("FAILED", error);
      return Promise.reject(error);
    }
    return this.wait<Samples>(
      signal,
      (pending) => {
        this.reading = pending;
      },
      "MQTT 实验等待新帧超时",
    );
  }

  close(): Promise<void> {
    if (this.closing) return this.closing;
    this.terminate("CLOSED", new Error("MQTT 实验驱动已关闭"));
    this.closing = this.started ? this.closeTransport() : Promise.resolve();
    return this.closing;
  }

  private async closeTransport(): Promise<void> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      await Promise.race([
        Promise.resolve().then(() => this.transport.close()),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error("MQTT 实验关闭超时")), OPERATION_TIMEOUT_MS);
        }),
      ]);
    } catch {
      throw new Error("MQTT 实验订阅资源未确认关闭");
    } finally {
      clearTimeout(timer);
    }
  }
}
