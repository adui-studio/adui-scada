import type { GatewayAcquisitionSample } from "../../../packages/core/src/gateway-acquisition.ts";

/** 所有工业协议共享的只读生命周期端口，不包含任何协议原生地址或写入能力。 */
export interface ReadonlyGatewayDriver {
  connect(signal: AbortSignal): Promise<void>;
  read(signal: AbortSignal): Promise<readonly GatewayAcquisitionSample[]>;
  close(): Promise<void>;
}
