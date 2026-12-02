import {
  GATEWAY_ACQUISITION_VERSION,
  parseGatewayAcquisitionBatch,
} from "../../../packages/core/src/gateway-acquisition.ts";
import type { GatewayAcquisitionBatch } from "../../../packages/core/src/gateway-acquisition.ts";
import { SyntheticGatewayDriver } from "./synthetic-driver.ts";

export const SYNTHETIC_GATEWAY_BATCH_COUNT = 3;

/** 本地诊断外层记录；模式标记不是网关认证或正式采集报文的一部分。 */
export interface SyntheticGatewayRecord {
  readonly mode: "SIMULATION";
  readonly batch: GatewayAcquisitionBatch;
}

export type SyntheticGatewaySink = (record: SyntheticGatewayRecord) => void | Promise<void>;

/** 有限顺序采集；等待输出完成，不建立队列、不启动常驻调度或网络服务。 */
export async function runSyntheticGateway(
  sessionId: string,
  emit: SyntheticGatewaySink,
  signal: AbortSignal,
): Promise<void> {
  const driver = new SyntheticGatewayDriver();
  try {
    await driver.connect(signal);
    for (let sequence = 1; sequence <= SYNTHETIC_GATEWAY_BATCH_COUNT; sequence += 1) {
      const samples = await driver.read(signal);
      const batch = parseGatewayAcquisitionBatch({
        contractVersion: GATEWAY_ACQUISITION_VERSION,
        sessionId,
        batchSequence: sequence,
        kind: sequence === 1 ? "snapshot" : "delta",
        samples,
      });
      if (signal.aborted) throw new Error("模拟采集已取消");
      await emit(Object.freeze({ mode: "SIMULATION", batch }));
    }
  } finally {
    // 当前仅调用不会抛错的合成驱动关闭；真实驱动故障聚合留待 A4。
    await driver.close();
  }
}
