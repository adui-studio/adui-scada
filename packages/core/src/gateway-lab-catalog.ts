import { TagDefinitionCatalog } from "./tag-definition.ts";

/** 固定实验作用域，不是正式租户、工程授权或机器登记。 */
export const GATEWAY_LAB_SCOPE = Object.freeze({
  tenantId: "lab-gateway-tenant",
  projectId: "lab-gateway-project",
  mappingVersion: 1,
});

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
