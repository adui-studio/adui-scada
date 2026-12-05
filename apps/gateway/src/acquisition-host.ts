import type { TagDefinitionCatalog } from "../../../packages/core/src/tag-definition.ts";
import type { ReadonlyGatewayDriver } from "./readonly-driver.ts";
import {
  GatewayAcquisitionRunner,
  type GatewayAcquisitionSink,
  type GatewayRunResult,
  type GatewayScheduleOptions,
} from "./acquisition-runner.ts";

export const MAX_GATEWAY_ACQUISITION_SOURCES = 16;

export interface GatewayAcquisitionSource {
  readonly sourceId: string;
  readonly catalog: TagDefinitionCatalog;
  readonly mappedTagIds: readonly string[];
  readonly schedule: GatewayScheduleOptions;
  readonly createDriver: () => ReadonlyGatewayDriver;
  readonly emit: GatewayAcquisitionSink;
}

export interface GatewayAcquisitionHostResult {
  readonly sourceId: string;
  readonly result: GatewayRunResult;
}

/**
 * 固定来源集合的本地采集主机。
 * 来源数量和并发数均有上限；每个来源独立拥有运行器和资源。
 */
export class GatewayAcquisitionHost {
  private readonly runners: readonly {
    readonly sourceId: string;
    readonly runner: GatewayAcquisitionRunner;
  }[];
  private readonly maxConcurrentSources: number;
  private started = false;

  constructor(
    sources: readonly GatewayAcquisitionSource[],
    maxConcurrentSources = MAX_GATEWAY_ACQUISITION_SOURCES,
  ) {
    if (
      !Array.isArray(sources) ||
      sources.length === 0 ||
      sources.length > MAX_GATEWAY_ACQUISITION_SOURCES ||
      !Number.isSafeInteger(maxConcurrentSources) ||
      maxConcurrentSources < 1 ||
      maxConcurrentSources > MAX_GATEWAY_ACQUISITION_SOURCES
    ) {
      throw new RangeError("网关来源数量超出本地资源限制");
    }
    const sourceIds = new Set<string>();
    this.runners = Object.freeze(
      sources.map((source) => {
        if (sourceIds.has(source.sourceId)) throw new TypeError("网关来源标识重复");
        sourceIds.add(source.sourceId);
        const runner = new GatewayAcquisitionRunner(
          {
            sourceId: source.sourceId,
            catalog: source.catalog,
            mappedTagIds: source.mappedTagIds,
            schedule: source.schedule,
          },
          source.createDriver,
          source.emit,
        );
        return Object.freeze({ sourceId: source.sourceId, runner });
      }),
    );
    this.maxConcurrentSources = maxConcurrentSources;
  }

  stop(): void {
    for (const source of this.runners) source.runner.stop();
  }

  async run(): Promise<readonly GatewayAcquisitionHostResult[]> {
    if (this.started) throw new Error("网关采集主机不能重复运行");
    this.started = true;
    const results: GatewayAcquisitionHostResult[] = [];
    let nextIndex = 0;
    const worker = async (): Promise<void> => {
      while (true) {
        const index = nextIndex;
        nextIndex += 1;
        if (index >= this.runners.length) return;
        const source = this.runners[index]!;
        let result: GatewayRunResult;
        try {
          result = await source.runner.run();
        } catch {
          result = source.runner.reportUnexpectedFailure();
        }
        results[index] = Object.freeze({ sourceId: source.sourceId, result });
      }
    };
    const workerCount = Math.min(this.maxConcurrentSources, this.runners.length);
    const workers = Array.from({ length: workerCount }, () => worker());
    await Promise.allSettled(workers);
    for (let index = 0; index < this.runners.length; index += 1) {
      if (Object.hasOwn(results, String(index))) continue;
      const source = this.runners[index]!;
      results[index] = Object.freeze({
        sourceId: source.sourceId,
        result: source.runner.reportUnexpectedFailure(),
      });
    }
    return Object.freeze(results);
  }
}
