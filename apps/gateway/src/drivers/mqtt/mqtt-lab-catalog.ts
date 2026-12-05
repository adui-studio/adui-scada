import { TagDefinitionCatalog } from "../../../../../packages/core/src/tag-definition.ts";
import { MQTT_LAB_TAG_IDS } from "./mqtt-lab-frame.ts";

/** 固定 MQTT 实验 Tag 目录，不携带协议地址或连接凭据。 */
export function createMqttLabCatalog(): TagDefinitionCatalog {
  return new TagDefinitionCatalog([
    {
      tagId: MQTT_LAB_TAG_IDS[0],
      displayName: "MQTT 运行状态",
      dataType: "boolean",
      unit: null,
      description: "模拟设备运行状态。",
    },
    {
      tagId: MQTT_LAB_TAG_IDS[1],
      displayName: "MQTT 报警状态",
      dataType: "boolean",
      unit: null,
      description: "模拟设备报警状态。",
    },
    {
      tagId: MQTT_LAB_TAG_IDS[2],
      displayName: "MQTT 液位",
      dataType: "number",
      unit: null,
      description: "模拟液位数值及六步质量周期，暂未定义物理单位。",
    },
    {
      tagId: MQTT_LAB_TAG_IDS[3],
      displayName: "MQTT 压力",
      dataType: "number",
      unit: null,
      description: "模拟压力数值，暂未定义物理单位。",
    },
  ]);
}
