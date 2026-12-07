import { TagDefinitionCatalog } from "../../../../../packages/core/src/tag-definition.ts";
import { ENIP_LAB_TAG_ID, S7_LAB_TAG_ID } from "./plc-lab-driver.ts";

/** 固定实验目录只包含规范 Tag 元数据，不包含工业原生地址。 */
export function createPlcLabCatalog(protocol: "s7" | "enip"): TagDefinitionCatalog {
  if (protocol !== "s7" && protocol !== "enip") {
    throw new TypeError("PLC 固定实验目录协议无效");
  }
  return new TagDefinitionCatalog([
    {
      tagId: protocol === "s7" ? S7_LAB_TAG_ID : ENIP_LAB_TAG_ID,
      displayName: protocol === "s7" ? "S7 模拟液位" : "EtherNet/IP 模拟液位",
      dataType: "number",
      unit: "%",
      description: "固定实验整数按 0.1 缩放，不包含现场地址或设备源时间。",
    },
  ]);
}
