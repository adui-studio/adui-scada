import { TagDefinitionCatalog } from "../../../../../packages/core/src/tag-definition.ts";
import { BACNET_LAB_TAG_ID, DNP3_LAB_TAG_ID } from "./telemetry-lab-driver.ts";

/** 独立固定实验目录，只包含规范 Tag 元数据。 */
export function createTelemetryLabCatalog(protocol: "dnp3" | "bacnet"): TagDefinitionCatalog {
  if (protocol !== "dnp3" && protocol !== "bacnet") {
    throw new TypeError("遥测固定实验目录协议无效");
  }
  return new TagDefinitionCatalog([
    {
      tagId: protocol === "dnp3" ? DNP3_LAB_TAG_ID : BACNET_LAB_TAG_ID,
      displayName: protocol === "dnp3" ? "DNP3 模拟液位" : "BACnet/IP 模拟液位",
      dataType: "number",
      unit: "%",
      description: "固定实验单点数值，不包含现场地址或设备源时间。",
    },
  ]);
}
