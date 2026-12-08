import { TagDefinitionCatalog } from "../../../packages/core/src/tag-definition.ts";
import type { TagDefinition } from "../../../packages/core/src/tag-definition.ts";
import { createSyntheticGatewayCatalog } from "../../../packages/core/src/gateway-lab-catalog.ts";
import type { GatewayAdapterConfiguration } from "./adapter-registry.ts";
import { createModbusLabCatalog } from "./drivers/modbus/modbus-lab-catalog.ts";
import { createMqttLabCatalog } from "./drivers/mqtt/mqtt-lab-catalog.ts";
import { createPlcLabCatalog } from "./drivers/plc-lab/plc-lab-catalog.ts";
import { createTelemetryLabCatalog } from "./drivers/telemetry-lab/telemetry-lab-catalog.ts";
import { createPeripheralLabCatalog } from "./drivers/peripheral-lab/peripheral-lab-catalog.ts";
import { createPowerLabCatalog } from "./drivers/power-lab/power-lab-catalog.ts";
import { SPARKPLUG_LAB_TAG_ID } from "./drivers/sparkplug-lab/sparkplug-lab-frame.ts";
import { HTTP_REST_LAB_TAG_ID } from "./drivers/http-rest-lab/http-rest-lab-driver.ts";
import { MC_LAB_TAG_ID } from "./drivers/mc-lab/mc-lab-driver.ts";
import { FINS_LAB_TAG_ID } from "./drivers/fins-lab/fins-lab-driver.ts";
import { ADS_LAB_TAG_ID } from "./drivers/ads-lab/ads-lab-driver.ts";

type Configuration = Exclude<GatewayAdapterConfiguration, { readonly protocol: "synthetic" }>;

export interface GatewayLabTemplate {
  readonly templateId: string;
  readonly version: 1;
  readonly displayName: string;
  readonly experimental: true;
  readonly readOnly: true;
  readonly configuration: Configuration;
  readonly tags: readonly TagDefinition[];
}

type Entry = {
  readonly configuration: Configuration;
  readonly displayName: string;
  readonly createCatalog: () => TagDefinitionCatalog;
};

/** Sparkplug B 固定设备的规范 Tag，不携带原生别名或 Topic。 */
export function createSparkplugLabCatalog(): TagDefinitionCatalog {
  return new TagDefinitionCatalog([
    {
      tagId: SPARKPLUG_LAB_TAG_ID,
      displayName: "Sparkplug B 模拟液位",
      dataType: "number",
      unit: "%",
      description: "固定实验设备浮点数值，不包含现场地址、源时间或凭据。",
    },
  ]);
}

/** HTTP / REST 固定只读实验目录，不包含 URL、请求头或凭据。 */
export function createHttpRestLabCatalog(): TagDefinitionCatalog {
  return new TagDefinitionCatalog([
    {
      tagId: HTTP_REST_LAB_TAG_ID,
      displayName: "HTTP / REST 模拟液位",
      dataType: "number",
      unit: "%",
      description: "固定实验液位，响应未提供设备源时间。",
    },
  ]);
}

/** 三菱 MC / SLMP 固定只读实验目录，不包含现场设备地址。 */
export function createMcLabCatalog(): TagDefinitionCatalog {
  return new TagDefinitionCatalog([
    {
      tagId: MC_LAB_TAG_ID,
      displayName: "MC / SLMP 模拟液位",
      dataType: "number",
      unit: "%",
      description: "固定实验无符号字按 0.1 缩放，不包含设备源时间。",
    },
  ]);
}

/** 欧姆龙 FINS 固定只读实验目录，不包含现场设备地址。 */
export function createFinsLabCatalog(): TagDefinitionCatalog {
  return new TagDefinitionCatalog([
    {
      tagId: FINS_LAB_TAG_ID,
      displayName: "FINS 模拟液位",
      dataType: "number",
      unit: "%",
      description: "固定实验无符号字按 0.1 缩放，不包含设备源时间。",
    },
  ]);
}

/** 倍福 ADS 固定只读实验目录，不包含现场设备地址。 */
export function createAdsLabCatalog(): TagDefinitionCatalog {
  return new TagDefinitionCatalog([
    {
      tagId: ADS_LAB_TAG_ID,
      displayName: "ADS 模拟液位",
      dataType: "number",
      unit: "%",
      description: "固定实验无符号字按 0.1 缩放，不包含设备源时间。",
    },
  ]);
}

function entry(
  configuration: Configuration,
  displayName: string,
  createCatalog: () => TagDefinitionCatalog,
): Entry {
  return { configuration, displayName, createCatalog };
}

/** 仅列出已有静态 Registry 允许的实验组合；不引入真实设备地址、凭据或可执行配置。 */
const entries: readonly Entry[] = [
  entry(
    { protocol: "opcua", profile: "local" },
    "OPC UA 本机模拟设备",
    createSyntheticGatewayCatalog,
  ),
  entry(
    { protocol: "opcua", profile: "docker" },
    "OPC UA 容器模拟设备",
    createSyntheticGatewayCatalog,
  ),
  entry(
    { protocol: "modbus", profile: "local" },
    "Modbus TCP 本机模拟设备",
    createModbusLabCatalog,
  ),
  entry(
    { protocol: "modbus", profile: "docker" },
    "Modbus TCP 容器模拟设备",
    createModbusLabCatalog,
  ),
  entry({ protocol: "mqtt", profile: "local" }, "MQTT 本机模拟设备", createMqttLabCatalog),
  entry({ protocol: "mqtt", profile: "docker" }, "MQTT 容器模拟设备", createMqttLabCatalog),
  entry({ protocol: "s7", profile: "local" }, "S7 本机模拟设备", () => createPlcLabCatalog("s7")),
  entry({ protocol: "enip", profile: "local" }, "EtherNet/IP 本机模拟设备", () =>
    createPlcLabCatalog("enip"),
  ),
  entry({ protocol: "dnp3", profile: "local" }, "DNP3 本机模拟设备", () =>
    createTelemetryLabCatalog("dnp3"),
  ),
  entry({ protocol: "bacnet", profile: "local" }, "BACnet/IP 本机模拟设备", () =>
    createTelemetryLabCatalog("bacnet"),
  ),
  entry({ protocol: "modbus-rtu", profile: "offline" }, "Modbus RTU 离线模拟设备", () =>
    createPeripheralLabCatalog("modbus-rtu"),
  ),
  entry({ protocol: "snmpv3", profile: "offline" }, "SNMPv3 离线模拟设备", () =>
    createPeripheralLabCatalog("snmpv3"),
  ),
  entry({ protocol: "iec104", profile: "local" }, "IEC 104 本机模拟设备", () =>
    createPowerLabCatalog("iec104"),
  ),
  entry({ protocol: "iec61850", profile: "offline" }, "IEC 61850/MMS 离线模拟设备", () =>
    createPowerLabCatalog("iec61850"),
  ),
  entry(
    { protocol: "sparkplug", profile: "offline" },
    "Sparkplug B 离线模拟设备",
    createSparkplugLabCatalog,
  ),
  entry(
    { protocol: "sparkplug", profile: "broker-local" },
    "Sparkplug B 本机 MQTT 接收实验",
    createSparkplugLabCatalog,
  ),
  entry(
    { protocol: "http-rest", profile: "local" },
    "HTTP / REST 本机模拟设备",
    createHttpRestLabCatalog,
  ),
  entry({ protocol: "mc", profile: "local" }, "MC / SLMP 本机模拟设备", createMcLabCatalog),
  entry({ protocol: "fins", profile: "local" }, "FINS 本机模拟设备", createFinsLabCatalog),
  entry({ protocol: "ads", profile: "local" }, "ADS 本机模拟设备", createAdsLabCatalog),
];

function idOf(configuration: Configuration): string {
  return configuration.protocol + "-" + configuration.profile + "-v1";
}

function snapshot(item: Entry): GatewayLabTemplate {
  return Object.freeze({
    templateId: idOf(item.configuration),
    version: 1,
    displayName: item.displayName,
    experimental: true,
    readOnly: true,
    configuration: Object.freeze({ ...item.configuration }),
    tags: Object.freeze(
      item
        .createCatalog()
        .snapshot()
        .map((tag) => Object.freeze(tag)),
    ),
  });
}

/** 返回独立冻结的模板元数据；查询不创建驱动、不连接设备。 */
export function listGatewayLabTemplates(): readonly GatewayLabTemplate[] {
  return Object.freeze(entries.map((item) => snapshot(item)));
}

/** 严格匹配版本化白名单，不执行输入转换、访问器、用户模板或未知版本。 */
export function getGatewayLabTemplate(templateId: unknown): GatewayLabTemplate {
  if (typeof templateId !== "string") throw new TypeError("网关实验设备模板标识无效");
  const item = entries.find((candidate) => idOf(candidate.configuration) === templateId);
  if (!item) throw new TypeError("网关实验设备模板标识无效");
  return snapshot(item);
}
