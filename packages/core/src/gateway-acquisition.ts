import type { TagDataType, TagDefinitionCatalog } from "./tag-definition.ts";
import type { TagQuality, TagScalar } from "./tag-store.ts";

/** 独立采集契约，不改变工程 Schema 或平台实时 TagValue。 */
export const GATEWAY_ACQUISITION_VERSION = 1;
export const MAX_GATEWAY_BATCH_SAMPLES = 256;
export const MAX_GATEWAY_BATCH_BYTES = 1024 * 1024;

export type GatewayAcquisitionQuality = Exclude<TagQuality, "STALE">;

export interface GatewayAcquisitionSample {
  readonly tagId: string;
  readonly value: TagScalar;
  readonly quality: GatewayAcquisitionQuality;
  readonly sourceTimestamp: string | null;
}

export interface GatewayAcquisitionBatch {
  readonly contractVersion: typeof GATEWAY_ACQUISITION_VERSION;
  readonly sessionId: string;
  readonly batchSequence: number;
  readonly kind: "snapshot" | "delta";
  readonly samples: readonly GatewayAcquisitionSample[];
}

const ID_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/;
const UTC_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
const BATCH_FIELDS = ["contractVersion", "sessionId", "batchSequence", "kind", "samples"];
const SAMPLE_FIELDS = ["tagId", "value", "quality", "sourceTimestamp"];

function validId(value: unknown): value is string {
  return typeof value === "string" && ID_PATTERN.test(value);
}

function validTimestamp(value: unknown): value is string {
  if (typeof value !== "string" || !UTC_PATTERN.test(value)) return false;
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString() === value;
}

/** 纯文本 UTF-8 预算检查；传输层仍须在解码前限制实际原始字节。 */
function assertTextBudget(text: string): void {
  if (typeof text !== "string") throw new TypeError("采集报文必须为文本");
  if (text.length > MAX_GATEWAY_BATCH_BYTES) throw new RangeError("采集报文超过字节上限");
  let bytes = 0;
  for (const character of text) {
    const code = character.codePointAt(0)!;
    if (code <= 0x7f) bytes += 1;
    else if (code <= 0x7ff) bytes += 2;
    else if (code <= 0xffff) bytes += 3;
    else bytes += 4;
    if (bytes > MAX_GATEWAY_BATCH_BYTES) throw new RangeError("采集报文超过字节上限");
  }
}

function ownValue(input: object, key: string): unknown {
  const descriptor = Object.getOwnPropertyDescriptor(input, key);
  if (!descriptor?.enumerable || !Object.hasOwn(descriptor, "value")) {
    throw new TypeError("采集字段必须为自有数据属性");
  }
  const value: unknown = descriptor.value;
  return value;
}

function record(input: unknown, fields: readonly string[]): Record<string, unknown> {
  if (input === null || typeof input !== "object" || Array.isArray(input)) {
    throw new TypeError("采集记录必须为普通对象");
  }
  const prototype: unknown = Object.getPrototypeOf(input);
  if (prototype !== Object.prototype && prototype !== null) {
    throw new TypeError("采集记录必须为普通对象");
  }
  const keys = Reflect.ownKeys(input);
  if (
    keys.length !== fields.length ||
    keys.some((key) => typeof key !== "string" || !fields.includes(key))
  ) {
    throw new TypeError("采集记录字段不符合契约");
  }
  const output: Record<string, unknown> = {};
  for (const field of fields) output[field] = ownValue(input, field);
  return output;
}

function parseSample(input: unknown): GatewayAcquisitionSample {
  const { tagId, value, quality, sourceTimestamp } = record(input, SAMPLE_FIELDS);
  if (!validId(tagId)) throw new TypeError("采集 Tag ID 无效");
  if (quality !== "GOOD" && quality !== "UNCERTAIN" && quality !== "BAD") {
    throw new TypeError("采集质量状态无效");
  }
  if (value !== null && typeof value !== "string" && typeof value !== "boolean") {
    if (typeof value !== "number" || !Number.isFinite(value)) {
      throw new TypeError("采集数值类型无效");
    }
  }
  if (typeof value === "string" && value.length > 8192) {
    throw new RangeError("采集文本值过长");
  }
  if (quality === "GOOD" && value === null) {
    throw new TypeError("正常采样必须具有有效非空值");
  }
  if (sourceTimestamp !== null && !validTimestamp(sourceTimestamp)) {
    throw new TypeError("采集源时间必须为规范 UTC 毫秒时间或空值");
  }
  return Object.freeze({ tagId, value, quality, sourceTimestamp });
}

/** 严格解析已解码的普通 JSON 数据，不信任报文提供平台时间、序列或来源。 */
export function parseGatewayAcquisitionBatch(input: unknown): GatewayAcquisitionBatch {
  const { contractVersion, sessionId, batchSequence, kind, samples } = record(input, BATCH_FIELDS);
  if (contractVersion !== GATEWAY_ACQUISITION_VERSION) {
    throw new TypeError("采集契约版本不受支持");
  }
  if (!validId(sessionId)) throw new TypeError("采集会话 ID 无效");
  if (
    typeof batchSequence !== "number" ||
    !Number.isSafeInteger(batchSequence) ||
    batchSequence <= 0
  ) {
    throw new TypeError("采集批次序列号无效");
  }
  if (kind !== "snapshot" && kind !== "delta") throw new TypeError("采集批次类型无效");
  if (
    !Array.isArray(samples) ||
    samples.length === 0 ||
    samples.length > MAX_GATEWAY_BATCH_SAMPLES
  ) {
    throw new RangeError("采集样本数量无效");
  }
  if (
    Object.getPrototypeOf(samples) !== Array.prototype ||
    Reflect.ownKeys(samples).length !== samples.length + 1
  ) {
    throw new TypeError("采集样本必须为稠密普通数组");
  }
  const unique = new Set<string>();
  const parsed: GatewayAcquisitionSample[] = [];
  for (let index = 0; index < samples.length; index += 1) {
    const sample = parseSample(ownValue(samples, String(index)));
    if (unique.has(sample.tagId)) throw new TypeError("采集批次存在重复 Tag");
    unique.add(sample.tagId);
    parsed.push(sample);
  }
  const batch: GatewayAcquisitionBatch = Object.freeze({
    contractVersion,
    sessionId,
    batchSequence,
    kind,
    samples: Object.freeze(parsed),
  });
  assertTextBudget(JSON.stringify(batch));
  return batch;
}

/** 在 JSON 解析前限制文本预算；仅接收完整且已严格解码的 UTF-8 报文。 */
export function parseGatewayAcquisitionJson(text: string): GatewayAcquisitionBatch {
  assertTextBudget(text);
  let input: unknown;
  try {
    input = JSON.parse(text);
  } catch {
    throw new TypeError("采集报文 JSON 无效");
  }
  return parseGatewayAcquisitionBatch(input);
}

export type GatewayAcquisitionSessionStatus =
  | "WAITING_SNAPSHOT"
  | "ACTIVE"
  | "RESYNC_REQUIRED"
  | "CLOSED";

export interface GatewayAcquisitionSessionState {
  readonly sessionId: string;
  readonly status: GatewayAcquisitionSessionStatus;
  readonly lastBatchSequence: number;
  readonly lastReceivedAt: string | null;
}

export type GatewayAcquisitionRejectCode =
  | "SESSION_CLOSED"
  | "RESYNC_REQUIRED"
  | "INVALID_RECEIVED_AT"
  | "INVALID_BATCH"
  | "SESSION_MISMATCH"
  | "OUT_OF_ORDER"
  | "SEQUENCE_GAP"
  | "SNAPSHOT_REQUIRED"
  | "SNAPSHOT_ALREADY_ACCEPTED"
  | "TAG_NOT_MAPPED"
  | "TAG_TYPE_MISMATCH"
  | "INCOMPLETE_SNAPSHOT"
  | "CLOCK_ROLLBACK";

export type GatewayAcquisitionResult =
  | {
      readonly status: "ACCEPTED";
      readonly batch: GatewayAcquisitionBatch;
      readonly receivedAt: string;
    }
  | { readonly status: "REJECTED"; readonly code: GatewayAcquisitionRejectCode };

function rejected(code: GatewayAcquisitionRejectCode): GatewayAcquisitionResult {
  return Object.freeze({ status: "REJECTED", code });
}

/** 纯批次决策，下一状态仅供调用方在权威事务成功后采用。 */
export interface GatewayAcquisitionDecision {
  readonly result: GatewayAcquisitionResult;
  readonly nextState: GatewayAcquisitionSessionState;
}

/**
 * 复用采集会话语义，不修改输入状态或映射。批次须先经严格 Core 解析，
 * 状态及 Tag 类型须由受信调用方提供；本函数不验证机器身份或提交事务。
 */
export function evaluateGatewayAcquisitionBatch(
  state: GatewayAcquisitionSessionState,
  tagTypes: ReadonlyMap<string, TagDataType>,
  batch: GatewayAcquisitionBatch,
  receivedAt: string,
): GatewayAcquisitionDecision {
  function deny(
    code: GatewayAcquisitionRejectCode,
    resync = false,
  ): GatewayAcquisitionDecision {
    return Object.freeze({
      result: rejected(code),
      nextState: Object.freeze({
        ...state,
        status: resync ? "RESYNC_REQUIRED" : state.status,
      }),
    });
  }

  if (state.status === "CLOSED") return deny("SESSION_CLOSED");
  if (state.status === "RESYNC_REQUIRED") return deny("RESYNC_REQUIRED");
  if (!validTimestamp(receivedAt)) return deny("INVALID_RECEIVED_AT");
  if (batch.sessionId !== state.sessionId) return deny("SESSION_MISMATCH");
  if (batch.batchSequence <= state.lastBatchSequence) return deny("OUT_OF_ORDER");
  if (batch.batchSequence - state.lastBatchSequence !== 1) return deny("SEQUENCE_GAP", true);
  if (state.status === "WAITING_SNAPSHOT" && batch.kind !== "snapshot") {
    return deny("SNAPSHOT_REQUIRED", true);
  }
  if (state.status === "ACTIVE" && batch.kind === "snapshot") {
    return deny("SNAPSHOT_ALREADY_ACCEPTED", true);
  }

  for (const sample of batch.samples) {
    const type = tagTypes.get(sample.tagId);
    if (type === undefined) return deny("TAG_NOT_MAPPED");
    if (
      type === "unknown"
        ? sample.quality !== "BAD" || sample.value !== null
        : sample.value !== null && typeof sample.value !== type
    ) {
      return deny("TAG_TYPE_MISMATCH");
    }
  }
  if (batch.kind === "snapshot" && batch.samples.length !== tagTypes.size) {
    return deny("INCOMPLETE_SNAPSHOT");
  }
  if (state.lastReceivedAt !== null && receivedAt < state.lastReceivedAt) {
    return deny("CLOCK_ROLLBACK", true);
  }

  const result: GatewayAcquisitionResult = Object.freeze({
    status: "ACCEPTED",
    batch,
    receivedAt,
  });
  const nextState: GatewayAcquisitionSessionState = Object.freeze({
    sessionId: state.sessionId,
    status: batch.batchSequence === Number.MAX_SAFE_INTEGER ? "RESYNC_REQUIRED" : "ACTIVE",
    lastBatchSequence: batch.batchSequence,
    lastReceivedAt: receivedAt,
  });
  return Object.freeze({ result, nextState });
}

/**
 * 单个已隔离会话的同步接收门禁，仅保存批次水位，不保存可冒充实时值的旧样本。
 * 会话 ID、目录、映射和接收时钟必须由受信调用方提供；本类不证明机器身份。
 * 新会话由上层先关闭旧实例再建立，不允许在本实例内重置水位。
 */
export class GatewayAcquisitionSession {
  private readonly sessionId: string;
  private readonly tagTypes = new Map<string, TagDataType>();
  private status: GatewayAcquisitionSessionStatus = "WAITING_SNAPSHOT";
  private lastBatchSequence = 0;
  private lastReceivedAt: string | null = null;

  constructor(sessionId: string, catalog: TagDefinitionCatalog, mappedTagIds: readonly string[]) {
    if (!validId(sessionId)) throw new TypeError("采集会话 ID 无效");
    if (
      !Array.isArray(mappedTagIds) ||
      mappedTagIds.length === 0 ||
      mappedTagIds.length > MAX_GATEWAY_BATCH_SAMPLES
    ) {
      throw new RangeError("采集会话映射数量无效");
    }
    this.sessionId = sessionId;
    for (const tagId of mappedTagIds) {
      if (!validId(tagId) || this.tagTypes.has(tagId)) {
        throw new TypeError("采集会话映射 Tag 无效或重复");
      }
      const definition = catalog.get(tagId);
      if (!definition) throw new TypeError("采集会话映射包含未定义 Tag");
      this.tagTypes.set(tagId, definition.dataType);
    }
  }

  snapshot(): GatewayAcquisitionSessionState {
    return Object.freeze({
      sessionId: this.sessionId,
      status: this.status,
      lastBatchSequence: this.lastBatchSequence,
      lastReceivedAt: this.lastReceivedAt,
    });
  }

  close(): void {
    this.status = "CLOSED";
  }

  /** 整批验证成功才推进水位；返回值尚未进入平台 TagStore、历史或报警。 */
  accept(text: string, receivedAt: string): GatewayAcquisitionResult {
    if (this.status === "CLOSED") return rejected("SESSION_CLOSED");
    if (this.status === "RESYNC_REQUIRED") return rejected("RESYNC_REQUIRED");
    if (!validTimestamp(receivedAt)) return rejected("INVALID_RECEIVED_AT");

    let batch: GatewayAcquisitionBatch;
    try {
      batch = parseGatewayAcquisitionJson(text);
    } catch {
      return rejected("INVALID_BATCH");
    }
    const decision = evaluateGatewayAcquisitionBatch(
      this.snapshot(),
      this.tagTypes,
      batch,
      receivedAt,
    );
    this.status = decision.nextState.status;
    this.lastBatchSequence = decision.nextState.lastBatchSequence;
    this.lastReceivedAt = decision.nextState.lastReceivedAt;
    return decision.result;
  }
}
