import { TagDefinitionCatalog } from "../../../../../packages/core/src/tag-definition.ts";
import { IEC104_LAB_TAG_ID } from "./iec104-lab-driver.ts";
import { IEC61850_LAB_TAG_ID } from "./iec61850-mms-lab-driver.ts";

/** 独立固定实验目录，只包含规范 Tag 元数据。 */
export function createPowerLabCatalog(protocol: "iec104" | "iec61850"): TagDefinitionCatalog {
  if (protocol !== "iec104" && protocol !== "iec61850") {
    throw new TypeError("电力协议固定实验目录协议无效");
  }
  return new TagDefinitionCatalog([
    {
      tagId: protocol === "iec104" ? IEC104_LAB_TAG_ID : IEC61850_LAB_TAG_ID,
      displayName: protocol === "iec104" ? "IEC 104 模拟液位" : "IEC 61850 模拟电流",
      dataType: "number",
      unit: protocol === "iec104" ? "%" : "A",
      description: "固定实验模拟数值，不包含现场地址、源时间或设备凭据。",
    },
  ]);
}
