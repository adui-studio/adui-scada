import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import {
  GATEWAY_ACQUISITION_VERSION,
  GatewayAcquisitionSession,
  parseGatewayAcquisitionBatch,
} from "../../../packages/core/src/gateway-acquisition.ts";
import type { GatewayAcquisitionBatch } from "../../../packages/core/src/gateway-acquisition.ts";
import type { TagDefinitionCatalog } from "../../../packages/core/src/tag-definition.ts";
import type { ReadonlyGatewayDriver } from "./readonly-driver.ts";

type OperationResult<T> =
  | { kind: "ok"; value: T }
  | { kind: "error" }
  | { kind: "timeout" | "cancelled"; settled: boolean };

type Interrupted = { kind: "timeout" | "cancelled" };

/** 截止后拒绝迟到结果；仅在原操作确认结束后才允许复用资源。 */
async function bounded<T>(
  operation: (signal: AbortSignal) => T | Promise<T>,
  timeoutMs: number,
  graceMs: number,
  parent?: AbortSignal,
): Promise<OperationResult<T>> {
  if (parent?.aborted) return { kind: "cancelled", settled: true };
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let interrupt: (outcome: Interrupted) => void = () => {};
  const interrupted = new Promise<Interrupted>((resolve) => {
    interrupt = resolve;
    timer = setTimeout(() => resolve({ kind: "timeout" }), timeoutMs);
  });
  const cancel = () => interrupt({ kind: "cancelled" });
  parent?.addEventListener("abort", cancel, { once: true });
  const task = Promise.resolve()
    .then(() => {
      if (parent?.aborted) throw new Error("网关操作已取消");
      return operation(controller.signal);
    })
    .then<OperationResult<T>, OperationResult<T>>(
      (value) => ({ kind: "ok", value }),
      () => ({ kind: "error" }),
    );
  const result = await Promise.race([task, interrupted]);
  clearTimeout(timer);
  parent?.removeEventListener("abort", cancel);
  if (result.kind === "ok" || result.kind === "error") {
    return parent?.aborted ? { kind: "cancelled", settled: true } : result;
  }
  controller.abort();
  let graceTimer: ReturnType<typeof setTimeout> | undefined;
  const settled = await Promise.race([
    task.then(() => true),
    new Promise<boolean>((resolve) => {
      graceTimer = setTimeout(() => resolve(false), graceMs);
    }),
  ]);
  clearTimeout(graceTimer);
  return { kind: result.kind, settled };
}

export interface GatewayScheduleOptions {
  readonly intervalMs: number;
  readonly operationTimeoutMs: number;
  readonly cancellationGraceMs: number;
  readonly retryBaseMs: number;
  readonly retryMaxMs: number;
  readonly maxRetries: number;
  readonly batchLimit: number | null;
}

export const LOCAL_GATEWAY_SCHEDULE: GatewayScheduleOptions = Object.freeze({
  intervalMs: 1000,
  operationTimeoutMs: 2000,
  cancellationGraceMs: 250,
  retryBaseMs: 250,
  retryMaxMs: 2000,
  maxRetries: 3,
  batchLimit: null,
});

export type GatewayRunCode =
  | "COMPLETED"
  | "STOPPED"
  | "DRIVER_CREATION_FAILED"
  | "INTERNAL_FAILED"
  | "CONNECT_FAILED"
  | "CONNECT_TIMEOUT"
  | "READ_FAILED"
  | "READ_TIMEOUT"
  | "OUTPUT_FAILED"
  | "OUTPUT_TIMEOUT"
  | "INVALID_BATCH"
  | "SEQUENCE_EXHAUSTED";

export interface GatewayRunResult {
  readonly code: GatewayRunCode;
  readonly deliveredBatches: number;
  readonly retries: number;
  readonly cleanup: "NOT_OPENED" | "CLOSED" | "FAILED" | "TIMEOUT" | "SKIPPED_PENDING";
  readonly quarantined: boolean;
}

type Attempt = {
  code: GatewayRunCode;
  pending: "driver" | "output" | null;
};

export type GatewayAcquisitionSink = (
  batch: GatewayAcquisitionBatch,
  signal: AbortSignal,
) => void | Promise<void>;

export interface GatewayAcquisitionRunnerOptions {
  readonly sourceId: string;
  readonly catalog: TagDefinitionCatalog;
  readonly mappedTagIds: readonly string[];
  readonly schedule: GatewayScheduleOptions;
}

const SOURCE_ID_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/;

function validateScheduleOptions(input: GatewayScheduleOptions): GatewayScheduleOptions {
  const options = { ...input };
  const integer = (value: number, min: number, max: number) =>
    Number.isSafeInteger(value) && value >= min && value <= max;
  if (
    !integer(options.intervalMs, 0, 60000) ||
    !integer(options.operationTimeoutMs, 1, 60000) ||
    !integer(options.cancellationGraceMs, 1, 5000) ||
    !integer(options.retryBaseMs, 1, 60000) ||
    !integer(options.retryMaxMs, options.retryBaseMs, 60000) ||
    !integer(options.maxRetries, 0, 10) ||
    (options.batchLimit !== null && !integer(options.batchLimit, 1, 10000)) ||
    (options.batchLimit === null && options.intervalMs === 0)
  ) {
    throw new RangeError("网关调度参数超出本地实验限制");
  }
  return Object.freeze(options);
}

function validateRunnerOptions(
  input: GatewayAcquisitionRunnerOptions,
): GatewayAcquisitionRunnerOptions {
  if (!SOURCE_ID_PATTERN.test(input.sourceId) || !Array.isArray(input.mappedTagIds)) {
    throw new TypeError("网关运行器配置无效");
  }
  const mappedTagIds = Object.freeze([...input.mappedTagIds]);
  const schedule = validateScheduleOptions(input.schedule);
  const validationSession = new GatewayAcquisitionSession(
    input.sourceId + "-validation",
    input.catalog,
    mappedTagIds,
  );
  validationSession.close();
  return Object.freeze({
    sourceId: input.sourceId,
    catalog: input.catalog,
    mappedTagIds,
    schedule,
  });
}

function failure<T>(
  result: Exclude<OperationResult<T>, { kind: "ok" }>,
  failed: GatewayRunCode,
  timeout: GatewayRunCode,
  pending: "driver" | "output",
): Attempt {
  return {
    code: result.kind === "cancelled" ? "STOPPED" : result.kind === "timeout" ? timeout : failed,
    pending: result.kind !== "error" && !result.settled ? pending : null,
  };
}

/**
 * 单个来源的一次性只读采集运行器。
 * 每次重连创建独立会话；输出严格串行等待，不建立无界队列。
 */
export class GatewayAcquisitionRunner {
  private readonly options: GatewayAcquisitionRunnerOptions;
  private readonly createDriver: () => ReadonlyGatewayDriver;
  private readonly emit: GatewayAcquisitionSink;
  private readonly controller = new AbortController();
  private started = false;
  private delivered = 0;
  private retries = 0;
  private cleanupState: GatewayRunResult["cleanup"] = "NOT_OPENED";
  private cleanupQuarantined = false;

  constructor(
    options: GatewayAcquisitionRunnerOptions,
    createDriver: () => ReadonlyGatewayDriver,
    emit: GatewayAcquisitionSink,
  ) {
    this.options = validateRunnerOptions(options);
    this.createDriver = createDriver;
    this.emit = emit;
  }

  stop(): void {
    this.controller.abort();
  }

  private result(
    code: GatewayRunCode,
    cleanup: GatewayRunResult["cleanup"],
    quarantined = false,
  ): GatewayRunResult {
    this.cleanupState = cleanup;
    this.cleanupQuarantined = quarantined;
    return Object.freeze({
      code,
      cleanup,
      quarantined,
      deliveredBatches: this.delivered,
      retries: this.retries,
    });
  }

  /** Host 捕获运行器边界之外的异常时，保守保留资源清理状态。 */
  reportUnexpectedFailure(): GatewayRunResult {
    this.controller.abort();
    const cleanup = this.cleanupState;
    const quarantined =
      this.cleanupQuarantined || (cleanup !== "NOT_OPENED" && cleanup !== "CLOSED");
    return this.result("INTERNAL_FAILED", cleanup, quarantined);
  }

  private operation<T>(fn: (signal: AbortSignal) => T | Promise<T>): Promise<OperationResult<T>> {
    return bounded(
      fn,
      this.options.schedule.operationTimeoutMs,
      this.options.schedule.cancellationGraceMs,
      this.controller.signal,
    );
  }

  private async pause(ms: number): Promise<void> {
    try {
      await delay(ms, undefined, { signal: this.controller.signal });
    } catch (error) {
      if (!this.controller.signal.aborted) throw error;
    }
  }

  private async attempt(driver: ReadonlyGatewayDriver): Promise<Attempt> {
    const sessionId = this.options.sourceId + "-" + randomUUID();
    const gate = new GatewayAcquisitionSession(
      sessionId,
      this.options.catalog,
      this.options.mappedTagIds,
    );
    try {
      const connected = await this.operation((signal) => driver.connect(signal));
      if (connected.kind !== "ok") {
        return failure(connected, "CONNECT_FAILED", "CONNECT_TIMEOUT", "driver");
      }
      for (let sequence = 1; !this.controller.signal.aborted; sequence += 1) {
        const read = await this.operation((signal) => driver.read(signal));
        if (read.kind !== "ok") return failure(read, "READ_FAILED", "READ_TIMEOUT", "driver");
        let batch: GatewayAcquisitionBatch;
        try {
          const parsed = parseGatewayAcquisitionBatch({
            contractVersion: GATEWAY_ACQUISITION_VERSION,
            sessionId,
            batchSequence: sequence,
            kind: sequence === 1 ? "snapshot" : "delta",
            samples: read.value,
          });
          const accepted = gate.accept(JSON.stringify(parsed), new Date().toISOString());
          if (accepted.status !== "ACCEPTED") {
            return { code: "INVALID_BATCH", pending: null };
          }
          batch = accepted.batch;
        } catch {
          return { code: "INVALID_BATCH", pending: null };
        }
        const output = await this.operation((signal) => this.emit(batch, signal));
        if (output.kind !== "ok") {
          return failure(output, "OUTPUT_FAILED", "OUTPUT_TIMEOUT", "output");
        }
        this.delivered += 1;
        if (
          this.options.schedule.batchLimit !== null &&
          this.delivered === this.options.schedule.batchLimit
        ) {
          return { code: "COMPLETED", pending: null };
        }
        if (sequence === Number.MAX_SAFE_INTEGER || this.delivered === Number.MAX_SAFE_INTEGER) {
          return { code: "SEQUENCE_EXHAUSTED", pending: null };
        }
        if (this.options.schedule.intervalMs > 0) {
          await this.pause(this.options.schedule.intervalMs);
        }
      }
      return { code: "STOPPED", pending: null };
    } finally {
      gate.close();
    }
  }

  async run(): Promise<GatewayRunResult> {
    if (this.started) throw new Error("网关运行器不能重复运行");
    this.started = true;
    if (this.controller.signal.aborted) return this.result("STOPPED", "NOT_OPENED");
    while (true) {
      let driver: ReadonlyGatewayDriver;
      try {
        driver = this.createDriver();
      } catch {
        return this.result("DRIVER_CREATION_FAILED", "NOT_OPENED");
      }
      this.cleanupState = "SKIPPED_PENDING";
      this.cleanupQuarantined = true;
      let attempt: Attempt;
      try {
        attempt = await this.attempt(driver);
      } catch {
        return this.result("INTERNAL_FAILED", "SKIPPED_PENDING", true);
      }
      if (attempt.pending === "driver") {
        return this.result(attempt.code, "SKIPPED_PENDING", true);
      }
      const closed = await bounded(
        () => driver.close(),
        this.options.schedule.operationTimeoutMs,
        this.options.schedule.cancellationGraceMs,
      );
      if (closed.kind !== "ok") {
        return this.result(attempt.code, closed.kind === "error" ? "FAILED" : "TIMEOUT", true);
      }
      this.cleanupState = "CLOSED";
      this.cleanupQuarantined = false;
      if (attempt.pending === "output") return this.result(attempt.code, "CLOSED", true);
      const retryable = [
        "CONNECT_FAILED",
        "CONNECT_TIMEOUT",
        "READ_FAILED",
        "READ_TIMEOUT",
      ].includes(attempt.code);
      if (
        !retryable ||
        this.retries >= this.options.schedule.maxRetries ||
        this.controller.signal.aborted
      ) {
        return this.result(attempt.code, "CLOSED");
      }
      const waitMs = Math.min(
        this.options.schedule.retryMaxMs,
        this.options.schedule.retryBaseMs * 2 ** this.retries,
      );
      await this.pause(waitMs);
      if (this.controller.signal.aborted) return this.result("STOPPED", "CLOSED");
      this.retries += 1;
    }
  }
}
