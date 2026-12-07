import { TagDefinitionCatalog } from "../../../../../packages/core/src/tag-definition.ts";
import { RTU_LAB_TAG_ID, SNMP_V3_LAB_TAG_ID } from "./peripheral-lab-driver.ts";

/** 两种离线实验拥有独立规范 Tag，不保存串口、OID 或密钥。 */
export function createPeripheralLabCatalog(
  protocol: "modbus-rtu" | "snmpv3",
): TagDefinitionCatalog {
  if (protocol !== "modbus-rtu" && protocol !== "snmpv3") {
    throw new TypeError("外围协议离线目录协议无效");
  }
  return new TagDefinitionCatalog([
    {
      tagId: protocol === "modbus-rtu" ? RTU_LAB_TAG_ID : SNMP_V3_LAB_TAG_ID,
      displayName: protocol === "modbus-rtu" ? "RTU 模拟液位" : "SNMPv3 模拟运行时长",
      dataType: "number",
      unit: protocol === "modbus-rtu" ? "%" : "s",
      description: "固定离线模拟值，不包含真实设备地址、源时间或凭据。",
    },
  ]);
}
