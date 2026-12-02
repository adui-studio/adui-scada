import {
  createSyntheticGatewayCatalog,
  GATEWAY_LAB_SCOPE,
  TagStore,
  validateTagValue,
} from "@adui/scada-core";
import type { TagChange, TagValue } from "@adui/scada-core";
import { subscribeSseEvents } from "./tag-source.ts";
import type { ReadonlyTagSourceHandlers, ReadonlyTagSubscription } from "./tag-source.ts";

const catalog = createSyntheticGatewayCatalog();
const ids = catalog.snapshot().map((tag) => tag.tagId);
export const GATEWAY_LAB_SAMPLE_MAX_AGE_MS = 5000;
const MAX_EVENT_BYTES = 65536;

interface GatewayLabEvent {
  readonly change: TagChange;
  readonly lastSampleAt: Readonly<Record<string, string>>;
}

function record(input: unknown, keys?: readonly string[]): Record<string, unknown> {
  if (input === null || typeof input !== "object" || Array.isArray(input)) {
    throw new TypeError("网关实验事件对象无效");
  }
  const value = input as Record<string, unknown>;
  if (
    keys &&
    (Object.keys(value).length !== keys.length || keys.some((key) => !Object.hasOwn(value, key)))
  ) {
    throw new TypeError("网关实验事件字段无效");
  }
  return value;
}

function timestamp(input: unknown): string {
  if (
    typeof input !== "string" ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(input) ||
    !Number.isFinite(Date.parse(input)) ||
    new Date(input).toISOString() !== input
  ) {
    throw new TypeError("网关实验时间无效");
  }
  return input;
}

/** 只接受固定实验 HTTP 服务输出的规范 JSON，先整体校验再交给私有 TagStore。 */
export function parseGatewayLabEvent(raw: unknown): GatewayLabEvent {
  if (
    typeof raw !== "string" ||
    raw.length > MAX_EVENT_BYTES ||
    new TextEncoder().encode(raw).byteLength > MAX_EVENT_BYTES
  ) {
    throw new TypeError("网关实验事件超过限制或格式无效");
  }
  const input: unknown = JSON.parse(raw);
  if (JSON.stringify(input) !== raw) throw new TypeError("网关实验事件编码无效");
  const event = record(input, [
    "mode",
    "scope",
    "machineIdentityAuthenticated",
    "change",
    "lastSampleAt",
  ]);
  const scope = record(event.scope, ["tenantId", "projectId", "mappingVersion"]);
  if (
    event.mode !== "SIMULATION" ||
    event.machineIdentityAuthenticated !== false ||
    scope.tenantId !== GATEWAY_LAB_SCOPE.tenantId ||
    scope.projectId !== GATEWAY_LAB_SCOPE.projectId ||
    scope.mappingVersion !== GATEWAY_LAB_SCOPE.mappingVersion
  ) {
    throw new TypeError("网关实验来源或作用域无效");
  }
  const change = record(event.change, ["kind", "values"]);
  if (
    (change.kind !== "snapshot" && change.kind !== "delta") ||
    !Array.isArray(change.values) ||
    change.values.length > ids.length ||
    (change.kind === "delta" && change.values.length === 0) ||
    (change.kind === "snapshot" &&
      change.values.length !== 0 &&
      change.values.length !== ids.length)
  ) {
    throw new TypeError("网关实验快照或增量范围无效");
  }
  const times = record(event.lastSampleAt, change.values.length === 0 ? [] : ids);
  const lastSampleAt = Object.fromEntries(
    Object.entries(times).map(([id, time]) => [id, timestamp(time)]),
  );
  const seen = new Set<string>();
  const values = change.values.map((rawValue: unknown) => {
    const value = record(rawValue, [
      "tagId",
      "value",
      "quality",
      "sourceTimestamp",
      "serverTimestamp",
      "sequence",
    ]);
    if (
      typeof value.tagId !== "string" ||
      !ids.includes(value.tagId) ||
      seen.has(value.tagId) ||
      value.sourceTimestamp !== null ||
      typeof value.sequence !== "number" ||
      !Number.isSafeInteger(value.sequence) ||
      value.sequence < 1 ||
      value.sequence >= Number.MAX_SAFE_INTEGER
    ) {
      throw new TypeError("网关实验 Tag 标识、序列或来源时间无效");
    }
    seen.add(value.tagId);
    const tag = validateTagValue(value as unknown as TagValue);
    catalog.validateValueType(tag);
    const serverTime = timestamp(tag.serverTimestamp);
    const sampleTime = lastSampleAt[tag.tagId]!;
    if (
      sampleTime > serverTime ||
      (tag.quality !== "STALE" && sampleTime !== serverTime) ||
      ((tag.quality === "GOOD" || tag.quality === "UNCERTAIN") && tag.value === null) ||
      (catalog.get(tag.tagId)?.dataType === "unknown" &&
        (tag.quality !== "BAD" || tag.value !== null))
    ) {
      throw new TypeError("网关实验采样时间或质量无效");
    }
    return Object.freeze(tag);
  });
  return Object.freeze({
    change: Object.freeze({ kind: change.kind, values: Object.freeze(values) }),
    lastSampleAt: Object.freeze(lastSampleAt),
  });
}

type GatewayLabStatus = "idle" | "connecting" | "live" | "stale" | "reconnecting" | "error";
export interface GatewayLabState {
  readonly mode: "SIMULATION";
  readonly machineIdentityAuthenticated: false;
  readonly status: GatewayLabStatus;
  readonly values: readonly TagValue[];
  readonly lastSampleAt: Readonly<Record<string, string>>;
}
export const initialGatewayLabState: GatewayLabState = Object.freeze({
  mode: "SIMULATION",
  machineIdentityAuthenticated: false,
  status: "idle",
  values: Object.freeze([]),
  lastSampleAt: Object.freeze({}),
});
export const GATEWAY_LAB_STATUS_LABELS: Record<GatewayLabStatus, string> = {
  idle: "尚未连接",
  connecting: "等待完整实验快照",
  live: "模拟采集已连接",
  stale: "存在过期模拟读数",
  reconnecting: "连接中断，等待新快照",
  error: "实验数据无效或连接失败，已停止订阅",
};

type Subscribe = (handlers: ReadonlyTagSourceHandlers) => ReadonlyTagSubscription;

/** 独立只读实验 Runtime，不写入工程、历史、报警或正式发布状态。 */
export class GatewayLabRuntime {
  private readonly listener: (state: GatewayLabState) => void;
  private readonly subscribe: Subscribe;
  private readonly now: () => number;
  private readonly store = new TagStore(catalog);
  private readonly invalidated = new Map<string, string>();
  private lastSampleAt: Readonly<Record<string, string>> = {};
  private subscription: ReadonlyTagSubscription | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private visibilityCleanup: (() => void) | null = null;
  private started = false;
  private active = false;
  private awaitingSnapshot = true;
  private status: GatewayLabStatus = "idle";
  private lastState = initialGatewayLabState;

  constructor(
    listener: (state: GatewayLabState) => void,
    subscribe: Subscribe = (handlers) => subscribeSseEvents("/gateway-lab/events", handlers),
    now: () => number = Date.now,
  ) {
    this.listener = listener;
    this.subscribe = subscribe;
    this.now = now;
  }

  private publish(force = true): void {
    const now = this.now();
    const values = this.store.snapshot().map((tag) => {
      const sample = this.lastSampleAt[tag.tagId]!;
      const at = Date.parse(sample);
      const expired =
        this.awaitingSnapshot ||
        !Number.isFinite(now) ||
        now < at ||
        now - at > GATEWAY_LAB_SAMPLE_MAX_AGE_MS;
      if (tag.quality === "STALE" || expired) {
        const old = this.invalidated.get(tag.tagId);
        if (old === undefined || sample > old) this.invalidated.set(tag.tagId, sample);
      }
      const floor = this.invalidated.get(tag.tagId);
      if (!expired && tag.quality !== "STALE" && floor !== undefined && sample > floor) {
        this.invalidated.delete(tag.tagId);
      }
      const stale = expired || this.invalidated.has(tag.tagId);
      return Object.freeze(
        stale && (tag.quality === "GOOD" || tag.quality === "UNCERTAIN")
          ? { ...tag, quality: "STALE" as const }
          : tag,
      );
    });
    if (this.status === "live" || this.status === "stale") {
      this.status = values.some((tag) => tag.quality === "STALE") ? "stale" : "live";
    }
    if (
      !force &&
      this.status === this.lastState.status &&
      values.every((tag, index) => tag.quality === this.lastState.values[index]?.quality)
    ) {
      return;
    }
    this.lastState = Object.freeze({
      mode: "SIMULATION",
      machineIdentityAuthenticated: false,
      status: this.status,
      values: Object.freeze(values),
      lastSampleAt: Object.freeze({ ...this.lastSampleAt }),
    });
    this.listener(this.lastState);
  }

  private accept(raw: unknown): void {
    const event = parseGatewayLabEvent(raw);
    const { change, lastSampleAt } = event;
    const previous = this.store.snapshot();
    if (this.awaitingSnapshot && change.kind !== "snapshot") {
      throw new TypeError("网关实验新订阅必须从快照开始");
    }
    if (!this.awaitingSnapshot) {
      if (change.values.length === 0 || (previous.length === 0 && change.kind !== "snapshot")) {
        throw new TypeError("网关实验缺少完整采样基线");
      }
      const changed = new Set(change.values.map((tag) => tag.tagId));
      for (const old of previous) {
        if (!changed.has(old.tagId) && lastSampleAt[old.tagId] !== this.lastSampleAt[old.tagId]) {
          throw new TypeError("网关实验未更新 Tag 的采样时间发生变化");
        }
      }
      for (const tag of change.values) {
        const old = this.store.get(tag.tagId);
        const oldSample = this.lastSampleAt[tag.tagId];
        if (
          tag.sequence !== (old?.sequence ?? 0) + 1 ||
          (old && tag.serverTimestamp < old.serverTimestamp) ||
          (oldSample !== undefined && lastSampleAt[tag.tagId]! < oldSample) ||
          (tag.quality === "STALE" &&
            (!old ||
              (old.quality !== "GOOD" && old.quality !== "UNCERTAIN") ||
              tag.value !== old.value ||
              lastSampleAt[tag.tagId] !== oldSample))
        ) {
          throw new TypeError("网关实验平台序列、时间或质量转换无效");
        }
      }
    }
    if (change.kind === "snapshot") this.store.replaceSnapshot(change.values);
    else this.store.apply(change.values);
    this.lastSampleAt = lastSampleAt;
    this.awaitingSnapshot = false;
    this.status = change.values.length === 0 ? "connecting" : "live";
    this.publish();
  }

  private fail(): void {
    this.awaitingSnapshot = true;
    this.status = "error";
    try {
      this.stop();
    } finally {
      this.publish();
    }
  }

  start(): void {
    if (this.started) return;
    this.started = true;
    this.active = true;
    this.status = "connecting";
    this.publish();
    if (!this.active) return;
    try {
      const subscription = this.subscribe({
        onMessage: (raw) => {
          if (!this.active) return;
          try {
            this.accept(raw);
          } catch {
            this.fail();
          }
        },
        onDisconnected: () => {
          if (!this.active) return;
          this.awaitingSnapshot = true;
          this.status = "reconnecting";
          this.publish();
        },
      });
      if (!this.active) {
        subscription.close();
        return;
      }
      this.subscription = subscription;
      const refresh = () => {
        if (this.active) this.publish(false);
      };
      this.timer = setInterval(refresh, 1000);
      if (typeof document !== "undefined") {
        const visibilityDocument = document;
        const onVisible = () => {
          if (visibilityDocument.visibilityState === "visible") refresh();
        };
        visibilityDocument.addEventListener("visibilitychange", onVisible);
        this.visibilityCleanup = () =>
          visibilityDocument.removeEventListener("visibilitychange", onVisible);
      }
    } catch {
      if (this.active) this.fail();
    }
  }

  stop(): void {
    this.started = true;
    this.active = false;
    clearInterval(this.timer ?? undefined);
    this.timer = null;
    this.visibilityCleanup?.();
    this.visibilityCleanup = null;
    const subscription = this.subscription;
    this.subscription = null;
    subscription?.close();
  }
}
