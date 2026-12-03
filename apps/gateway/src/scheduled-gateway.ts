import { GatewayAcquisitionRunner } from "./acquisition-runner.ts";
import type {
  GatewayRunResult,
  GatewayScheduleOptions,
} from "./acquisition-runner.ts";
import { createSyntheticGatewayCatalog } from "./synthetic-driver.ts";
import type { ReadonlyGatewayDriver } from "./readonly-driver.ts";
import type { SyntheticGatewayRecord } from "./synthetic-gateway.ts";

export { LOCAL_GATEWAY_SCHEDULE } from "./acquisition-runner.ts";
export type {
  GatewayRunCode,
  GatewayRunResult,
  GatewayScheduleOptions,
} from "./acquisition-runner.ts";

export type ScheduledGatewaySink = (
  record: SyntheticGatewayRecord,
  signal: AbortSignal,
) => void | Promise<void>;

/** A8 本地合成入口兼容层；保留 SIMULATION 外层与原有一次性调度语义。 */
export class ScheduledGateway {
  private readonly runner: GatewayAcquisitionRunner;
  private started = false;

  constructor(
    options: GatewayScheduleOptions,
    createDriver: () => ReadonlyGatewayDriver,
    emit: ScheduledGatewaySink,
  ) {
    const catalog = createSyntheticGatewayCatalog();
    this.runner = new GatewayAcquisitionRunner(
      {
        sourceId: "simulation",
        catalog,
        mappedTagIds: catalog.snapshot().map((tag) => tag.tagId),
        schedule: options,
      },
      createDriver,
      (batch, signal) => emit(Object.freeze({ mode: "SIMULATION", batch }), signal),
    );
  }

  stop(): void {
    this.runner.stop();
  }

  async run(): Promise<GatewayRunResult> {
    if (this.started) throw new Error("网关调度实例不能重复运行");
    this.started = true;
    return this.runner.run();
  }
}
