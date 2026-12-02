import { TagDefinitionCatalog } from "../../../packages/core/src/tag-definition.ts";
import type { GatewayAcquisitionSample } from "../../../packages/core/src/gateway-acquisition.ts";

/** 只读驱动端口；真实协议实现及超时策略留待后续评审。 */
export interface ReadonlyGatewayDriver {
  connect(signal: AbortSignal): Promise<void>;
  read(signal: AbortSignal): Promise<readonly GatewayAcquisitionSample[]>;
  close(): Promise<void>;
}

/** 固定隔离夹具，不引用用户工程或真实设备配置。 */
export function createSyntheticGatewayCatalog(): TagDefinitionCatalog {
  return new TagDefinitionCatalog([
    {
      tagId: "lab.gateway.level",
      displayName: "模拟液位",
      dataType: "number",
      unit: "%",
      description: "本地合成数值",
    },
    {
      tagId: "lab.gateway.running",
      displayName: "模拟运行状态",
      dataType: "boolean",
      unit: null,
      description: "本地合成布尔值",
    },
    {
      tagId: "lab.gateway.status",
      displayName: "模拟状态文本",
      dataType: "string",
      unit: null,
      description: "本地合成文本",
    },
    {
      tagId: "lab.gateway.unknown",
      displayName: "未知类型夹具",
      dataType: "unknown",
      unit: null,
      description: "固定坏质量空值",
    },
  ]);
}

/** 单次生命周期的确定性合成驱动；不建立任何网络或设备连接。 */
export class SyntheticGatewayDriver implements ReadonlyGatewayDriver {
  private state: "NEW" | "OPEN" | "CLOSED" = "NEW";
  private step = 0;

  connect(signal: AbortSignal): Promise<void> {
    if (signal.aborted) return Promise.reject(new Error("模拟采集已取消"));
    if (this.state !== "NEW") return Promise.reject(new Error("模拟驱动不能重复连接"));
    this.state = "OPEN";
    return Promise.resolve();
  }

  read(signal: AbortSignal): Promise<readonly GatewayAcquisitionSample[]> {
    if (signal.aborted) return Promise.reject(new Error("模拟采集已取消"));
    if (this.state !== "OPEN") return Promise.reject(new Error("模拟驱动未连接"));
    const step = this.step;
    this.step = (step + 1) % 6;
    const running = step % 2 === 0;
    return Promise.resolve([
      { tagId: "lab.gateway.level", value: 40 + step * 2, quality: "GOOD", sourceTimestamp: null },
      { tagId: "lab.gateway.running", value: running, quality: "GOOD", sourceTimestamp: null },
      {
        tagId: "lab.gateway.status",
        value: running ? "模拟运行" : "模拟停止",
        quality: "GOOD",
        sourceTimestamp: null,
      },
      { tagId: "lab.gateway.unknown", value: null, quality: "BAD", sourceTimestamp: null },
    ]);
  }

  close(): Promise<void> {
    this.state = "CLOSED";
    return Promise.resolve();
  }
}
