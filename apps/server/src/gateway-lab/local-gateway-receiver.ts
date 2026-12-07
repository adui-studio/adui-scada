import { TextDecoder } from "node:util";
import {
  createSyntheticGatewayCatalog,
  GATEWAY_LAB_SCOPE,
  GatewayAcquisitionSession,
  MAX_GATEWAY_BATCH_BYTES,
  parseGatewayAcquisitionBatch,
  TagStore,
} from "@adui/scada-core";
import type { GatewayAcquisitionBatch, TagChange, TagValue } from "@adui/scada-core";

/** 固定本地实验作用域，不对应正式租户、工程授权或机器登记。 */
export const LOCAL_GATEWAY_SCOPE = GATEWAY_LAB_SCOPE;
export interface GatewayLabScope {
  readonly tenantId: string;
  readonly projectId: string;
  readonly mappingVersion: number;
}
export interface GatewayLabEvent {
  readonly mode: "SIMULATION";
  readonly scope: typeof LOCAL_GATEWAY_SCOPE;
  readonly machineIdentityAuthenticated: false;
  readonly change: TagChange;
  readonly lastSampleAt: Readonly<Record<string, string>>;
}
export interface GatewayLabTransport {
  push(chunk: Uint8Array): boolean;
  end(): "CLOSED" | "TRUNCATED" | "INACTIVE";
}
type Listener = (event: GatewayLabEvent) => void;
type Channel = {
  buffer: Buffer | null;
  length: number;
  session: GatewayAcquisitionSession | null;
  sessions: number;
};
const SESSION_PATTERN = /^simulation-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const MAX_SESSIONS = 256;
const MAX_CHANNEL_SESSIONS = 4;
const MAX_LISTENERS = 16;
export const LOCAL_GATEWAY_MAX_AGE_MS = 5000;

function requireScope(scope: GatewayLabScope): void {
  if (
    scope.tenantId !== LOCAL_GATEWAY_SCOPE.tenantId ||
    scope.projectId !== LOCAL_GATEWAY_SCOPE.projectId ||
    scope.mappingVersion !== LOCAL_GATEWAY_SCOPE.mappingVersion
  ) {
    throw new Error("网关实验作用域不匹配");
  }
}

/** 仅接受 A4 固定子进程的规范 UTF-8 JSON；拒绝额外字段及重复 JSON 键。 */
function parseFrame(bytes: Uint8Array): GatewayAcquisitionBatch {
  const text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
  const input: unknown = JSON.parse(text);
  if (input === null || typeof input !== "object" || Array.isArray(input)) {
    throw new TypeError("网关实验帧无效");
  }
  const record = input as Record<string, unknown>;
  if (
    Object.keys(record).length !== 2 ||
    !Object.hasOwn(record, "mode") ||
    !Object.hasOwn(record, "batch") ||
    record.mode !== "SIMULATION"
  ) {
    throw new TypeError("网关实验来源标记无效");
  }
  const batch = parseGatewayAcquisitionBatch(record.batch);
  if (
    !SESSION_PATTERN.test(batch.sessionId) ||
    batch.samples.some((sample) => sample.sourceTimestamp !== null) ||
    JSON.stringify({ mode: "SIMULATION", batch }) !== text
  ) {
    throw new TypeError("网关实验帧不符合规范编码");
  }
  return batch;
}

/** 私有管道接收候选；无 HTTP 写入口，不对正式身份、历史或报警提供可信证明。 */
export class LocalGatewayReceiver {
  private readonly catalog = createSyntheticGatewayCatalog();
  private readonly mapped = this.catalog.snapshot().map((tag) => tag.tagId);
  private readonly store = new TagStore(this.catalog);
  private readonly listeners = new Set<Listener>();
  private readonly usedSessions = new Set<string>();
  private readonly sampleTimes = new Map<string, string>();
  private readonly now: () => number;
  private active: Channel | null = null;
  private lastClock: number | null = null;
  private destroyed = false;
  private busy = false;

  constructor(now: () => number = Date.now) {
    this.now = now;
  }

  private mutate<T>(operation: () => T): T {
    if (this.busy) throw new Error("网关实验接收不允许同步重入");
    this.busy = true;
    try {
      return operation();
    } finally {
      this.busy = false;
    }
  }

  private event(kind: TagChange["kind"], values: readonly TagValue[]): GatewayLabEvent {
    return Object.freeze({
      mode: "SIMULATION",
      scope: LOCAL_GATEWAY_SCOPE,
      machineIdentityAuthenticated: false,
      change: Object.freeze({
        kind,
        values: Object.freeze(values.map((value) => Object.freeze({ ...value }))),
      }),
      lastSampleAt: Object.freeze(Object.fromEntries(this.sampleTimes)),
    });
  }

  private publish(kind: TagChange["kind"], values: readonly TagValue[]): void {
    if (kind === "delta" && values.length === 0) return;
    const event = this.event(kind, values);
    // 固定本轮通知快照，仍按当前成员资格跳过已取消的监听器。
    const listeners = Array.from(this.listeners);
    for (const listener of listeners) {
      if (!this.listeners.has(listener)) continue;
      try {
        listener(event);
      } catch {
        // 消费方异常不能回滚已确认批次，也不能阻断其他订阅。
        this.listeners.delete(listener);
      }
    }
  }

  private closeChannel(channel: Channel): void {
    if (this.active !== channel) return;
    // 先撤销旧管道身份，再关闭会话和通知订阅者。
    this.active = null;
    channel.session?.close();
    channel.session = null;
    channel.buffer = null;
    channel.length = 0;
    if (this.lastClock !== null) {
      this.publish("delta", this.store.markDisconnected(this.lastClock));
    }
  }

  private clock(): number | null {
    let now: number;
    try {
      now = this.now();
      if (!Number.isSafeInteger(now) || !/^\d{4}-/.test(new Date(now).toISOString())) {
        throw new Error("网关实验时钟无效");
      }
      if (this.lastClock !== null && now < this.lastClock) {
        throw new Error("网关实验时钟倒退");
      }
    } catch {
      if (this.active) this.closeChannel(this.active);
      return null;
    }
    this.lastClock = now;
    return now;
  }

  private refresh(): number | null {
    const now = this.clock();
    if (now !== null) this.publish("delta", this.store.markStale(now, LOCAL_GATEWAY_MAX_AGE_MS));
    return now;
  }

  checkFreshness(): void {
    this.mutate(() => {
      this.refresh();
    });
  }

  snapshot(scope: GatewayLabScope): GatewayLabEvent {
    requireScope(scope);
    return this.mutate(() => {
      this.refresh();
      return this.event("snapshot", this.store.snapshot());
    });
  }

  subscribe(scope: GatewayLabScope, listener: Listener): () => void {
    requireScope(scope);
    return this.mutate(() => {
      if (this.destroyed || this.listeners.size >= MAX_LISTENERS || this.listeners.has(listener)) {
        throw new Error("网关实验订阅不可用或超过上限");
      }
      this.refresh();
      listener(this.event("snapshot", this.store.snapshot()));
      this.listeners.add(listener);
      return () => {
        this.listeners.delete(listener);
      };
    });
  }

  /** 仅受控进程所有者可调用；新管道令牌使旧闭包立即失效。 */
  open(scope: GatewayLabScope): GatewayLabTransport {
    requireScope(scope);
    return this.mutate(() => {
      if (this.destroyed || this.refresh() === null || this.usedSessions.size >= MAX_SESSIONS) {
        throw new Error("网关实验接收已停止或容量耗尽");
      }
      if (this.active) this.closeChannel(this.active);
      const channel: Channel = {
        buffer: Buffer.alloc(MAX_GATEWAY_BATCH_BYTES),
        length: 0,
        session: null,
        sessions: 0,
      };
      this.active = channel;
      return Object.freeze({
        push: (chunk: Uint8Array) => this.mutate(() => this.push(channel, chunk)),
        end: () =>
          this.mutate(() => {
            if (this.active !== channel) return "INACTIVE";
            const truncated = channel.length !== 0;
            this.clock();
            this.closeChannel(channel);
            return truncated ? "TRUNCATED" : "CLOSED";
          }),
      });
    });
  }

  private accept(channel: Channel, bytes: Uint8Array): boolean {
    const now = this.refresh();
    if (now === null || this.active !== channel) return false;
    const at = new Date(now).toISOString();
    const batch = parseFrame(bytes);
    let session = channel.session;
    const newSession = session?.snapshot().sessionId !== batch.sessionId;
    if (newSession) {
      if (
        batch.kind !== "snapshot" ||
        batch.batchSequence !== 1 ||
        this.usedSessions.has(batch.sessionId) ||
        this.usedSessions.size >= MAX_SESSIONS ||
        channel.sessions >= MAX_CHANNEL_SESSIONS
      )
        return false;
      session = new GatewayAcquisitionSession(batch.sessionId, this.catalog, this.mapped);
    }
    if (!session || session.accept(JSON.stringify(batch), at).status !== "ACCEPTED") return false;
    if (batch.batchSequence === Number.MAX_SAFE_INTEGER) return false;
    const updates = batch.samples.map((sample): TagValue => {
      const sequence = (this.store.get(sample.tagId)?.sequence ?? 0) + 1;
      if (sequence >= Number.MAX_SAFE_INTEGER) throw new RangeError("网关实验平台序列耗尽");
      return { ...sample, serverTimestamp: at, sequence };
    });
    // 私有 TagStore 不挂外部订阅；先整体提交，再发布已确认事件。
    const values =
      batch.kind === "snapshot" ? this.store.replaceSnapshot(updates) : this.store.apply(updates);
    if (values.length !== updates.length) return false;
    if (newSession) {
      channel.session?.close();
      channel.session = session;
      channel.sessions += 1;
      this.usedSessions.add(batch.sessionId);
    }
    for (const sample of batch.samples) this.sampleTimes.set(sample.tagId, at);
    this.publish(batch.kind, values);
    return true;
  }

  private push(channel: Channel, chunk: Uint8Array): boolean {
    if (this.active !== channel || !channel.buffer) return false;
    try {
      if (this.refresh() === null || this.active !== channel) return false;
      if (!(chunk instanceof Uint8Array) || chunk.byteLength > MAX_GATEWAY_BATCH_BYTES + 1) {
        throw new RangeError("网关实验输入块超过限制");
      }
      const data = Buffer.from(chunk.buffer, chunk.byteOffset, chunk.byteLength);
      let offset = 0;
      while (offset < data.length) {
        const newline = data.indexOf(10, offset);
        const end = newline === -1 ? data.length : newline;
        const size = end - offset;
        if (channel.length + size > MAX_GATEWAY_BATCH_BYTES) {
          throw new RangeError("网关实验原始帧超过字节限制");
        }
        data.copy(channel.buffer, channel.length, offset, end);
        channel.length += size;
        if (newline === -1) break;
        if (!this.accept(channel, channel.buffer.subarray(0, channel.length))) {
          throw new Error("网关实验批次拒绝");
        }
        channel.length = 0;
        offset = newline + 1;
      }
      return true;
    } catch {
      this.closeChannel(channel);
      return false;
    }
  }

  onModuleDestroy(): void {
    this.mutate(() => {
      this.destroyed = true;
      if (this.active) this.closeChannel(this.active);
      this.listeners.clear();
    });
  }
}
