import process from "node:process";
import { createOpcUaLabGatewayDriver } from "./drivers/opcua/opcua-driver.ts";
import { createModbusTcpGatewayDriver } from "./drivers/modbus/modbus-tcp-driver.ts";
import { createMqttLabGatewayDriver } from "./drivers/mqtt/mqtt-lab-driver.ts";
import { createPlcLabGatewayDriver } from "./drivers/plc-lab/plc-lab-driver.ts";
import { createTelemetryLabGatewayDriver } from "./drivers/telemetry-lab/telemetry-lab-driver.ts";
import { createPeripheralLabGatewayDriver } from "./drivers/peripheral-lab/peripheral-lab-driver.ts";
import { createModbusRtuSerialGatewayDriver } from "./drivers/modbus-rtu/modbus-rtu-serial-driver.ts";
import { resolveModbusRtuSerialPortPath } from "./drivers/modbus-rtu/serialport-binding.ts";
import { createIec104LabGatewayDriver } from "./drivers/power-lab/iec104-lab-driver.ts";
import { createIec61850LabGatewayDriver } from "./drivers/power-lab/iec61850-mms-lab-driver.ts";
import { createSparkplugLabGatewayDriver } from "./drivers/sparkplug-lab/sparkplug-lab-driver.ts";
import { createSparkplugMqttLabGatewayDriver } from "./drivers/sparkplug-lab/sparkplug-mqtt-lab-driver.ts";
import { createHttpRestLabGatewayDriver } from "./drivers/http-rest-lab/http-rest-lab-driver.ts";
import { createMcLabGatewayDriver } from "./drivers/mc-lab/mc-lab-driver.ts";
import { createFinsLabGatewayDriver } from "./drivers/fins-lab/fins-lab-driver.ts";
import { SyntheticGatewayDriver } from "./synthetic-driver.ts";
import type { ReadonlyGatewayDriver } from "./readonly-driver.ts";

export type GatewayAdapterConfiguration =
  | { readonly protocol: "synthetic" }
  | { readonly protocol: "opcua"; readonly profile: "local" | "docker" }
  | { readonly protocol: "modbus"; readonly profile: "local" | "docker" }
  | { readonly protocol: "mqtt"; readonly profile: "local" | "docker" }
  | { readonly protocol: "s7" | "enip"; readonly profile: "local" }
  | { readonly protocol: "dnp3" | "bacnet"; readonly profile: "local" }
  | { readonly protocol: "modbus-rtu"; readonly profile: "offline" | "local" }
  | { readonly protocol: "snmpv3"; readonly profile: "offline" }
  | { readonly protocol: "iec104"; readonly profile: "local" }
  | { readonly protocol: "iec61850"; readonly profile: "offline" }
  | { readonly protocol: "sparkplug"; readonly profile: "offline" | "broker-local" }
  | { readonly protocol: "http-rest"; readonly profile: "local" }
  | { readonly protocol: "mc"; readonly profile: "local" }
  | { readonly protocol: "fins"; readonly profile: "local" };

function invalidConfiguration(): never {
  throw new TypeError("网关适配器配置无效");
}

function readOwnDataValue(input: object, key: string): unknown {
  const descriptor = Object.getOwnPropertyDescriptor(input, key);
  if (!descriptor?.enumerable || !Object.hasOwn(descriptor, "value")) {
    throw new TypeError("网关适配器配置无效");
  }
  return descriptor.value;
}

/** 只在显式启用的非生产实验中解析两个互不相同的串口端点。 */
function resolveModbusRtuSerialLabPortPath(): string {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Modbus RTU 本机串口实验禁止在生产环境运行");
  }
  if (process.env.SCADA_GATEWAY_MODBUS_RTU_LAB_ENABLED !== "true") {
    throw new Error("Modbus RTU 本机串口实验未显式启用");
  }
  const driverPath = resolveModbusRtuSerialPortPath(
    process.env.SCADA_GATEWAY_MODBUS_RTU_PORT,
  );
  const simulatorPath = resolveModbusRtuSerialPortPath(
    process.env.SCADA_GATEWAY_MODBUS_RTU_SIMULATOR_PORT,
  );
  const comparableDriverPath =
    process.platform === "win32" ? driverPath.toUpperCase() : driverPath;
  const comparableSimulatorPath =
    process.platform === "win32" ? simulatorPath.toUpperCase() : simulatorPath;
  if (comparableDriverPath === comparableSimulatorPath) {
    throw new Error("Modbus RTU 驱动与模拟器必须使用不同串口");
  }
  return driverPath;
}

/** 只解析普通对象的自有数据属性，不执行 getter 或接受额外网络参数。 */
function parseConfiguration(input: unknown): GatewayAdapterConfiguration {
  try {
    if (input === null || typeof input !== "object" || Array.isArray(input)) {
      return invalidConfiguration();
    }
    const prototype = Object.getPrototypeOf(input);
    if (prototype !== Object.prototype && prototype !== null) return invalidConfiguration();
    const keys = Reflect.ownKeys(input);
    if (keys.some((key) => typeof key !== "string")) return invalidConfiguration();
    const protocol = readOwnDataValue(input, "protocol");
    if (protocol === "synthetic" && keys.length === 1 && keys.includes("protocol")) {
      return Object.freeze({ protocol: "synthetic" });
    }
    if (
      (protocol === "iec104" || protocol === "iec61850") &&
      keys.length === 2 &&
      keys.includes("protocol") &&
      keys.includes("profile")
    ) {
      const profile = readOwnDataValue(input, "profile");
      if (protocol === "iec104" && profile === "local") {
        return Object.freeze({ protocol, profile });
      }
      if (protocol === "iec61850" && profile === "offline") {
        return Object.freeze({ protocol, profile });
      }
      return invalidConfiguration();
    }
    if (
      protocol === "sparkplug" &&
      keys.length === 2 &&
      keys.includes("protocol") &&
      keys.includes("profile")
    ) {
      const profile = readOwnDataValue(input, "profile");
      if (profile === "offline" || profile === "broker-local")
        return Object.freeze({ protocol, profile });
      return invalidConfiguration();
    }
    if (
      protocol === "modbus-rtu" &&
      keys.length === 2 &&
      keys.includes("protocol") &&
      keys.includes("profile")
    ) {
      const profile = readOwnDataValue(input, "profile");
      if (profile === "offline" || profile === "local") {
        return Object.freeze({ protocol, profile });
      }
      return invalidConfiguration();
    }
    if (
      protocol === "snmpv3" &&
      keys.length === 2 &&
      keys.includes("protocol") &&
      keys.includes("profile") &&
      readOwnDataValue(input, "profile") === "offline"
    ) {
      return Object.freeze({ protocol, profile: "offline" });
    }
    if (
      (protocol === "s7" || protocol === "enip" || protocol === "dnp3" || protocol === "bacnet") &&
      keys.length === 2 &&
      keys.includes("protocol") &&
      keys.includes("profile") &&
      readOwnDataValue(input, "profile") === "local"
    ) {
      return Object.freeze({ protocol, profile: "local" });
    }
    if (
      protocol === "http-rest" &&
      keys.length === 2 &&
      keys.includes("protocol") &&
      keys.includes("profile") &&
      readOwnDataValue(input, "profile") === "local"
    ) {
      return Object.freeze({ protocol, profile: "local" });
    }
    if (
      (protocol === "mc" || protocol === "fins") &&
      keys.length === 2 &&
      keys.includes("protocol") &&
      keys.includes("profile") &&
      readOwnDataValue(input, "profile") === "local"
    ) {
      return Object.freeze({ protocol, profile: "local" });
    }
    if (
      protocol === "opcua" &&
      keys.length === 2 &&
      keys.includes("protocol") &&
      keys.includes("profile")
    ) {
      const profile = readOwnDataValue(input, "profile");
      if (profile === "local" || profile === "docker") {
        return Object.freeze({ protocol: "opcua", profile });
      }
    }
    if (
      protocol === "mqtt" &&
      keys.length === 2 &&
      keys.includes("protocol") &&
      keys.includes("profile")
    ) {
      const profile = readOwnDataValue(input, "profile");
      if (profile === "local" || profile === "docker") {
        return Object.freeze({ protocol: "mqtt", profile });
      }
    }
    if (
      protocol === "modbus" &&
      keys.length === 2 &&
      keys.includes("protocol") &&
      keys.includes("profile")
    ) {
      const profile = readOwnDataValue(input, "profile");
      if (profile === "local" || profile === "docker") {
        return Object.freeze({ protocol: "modbus", profile });
      }
    }
  } catch {
    return invalidConfiguration();
  }
  return invalidConfiguration();
}

/** 静态适配器装配；工业协议仅开放仓库内固定实验 profile。 */
export function createGatewayAdapter(
  input: unknown,
  mqttPassword?: unknown,
): ReadonlyGatewayDriver {
  const configuration = parseConfiguration(input);
  if (configuration.protocol === "mqtt") {
    return createMqttLabGatewayDriver(configuration.profile, mqttPassword);
  }
  if (configuration.protocol === "sparkplug" && configuration.profile === "broker-local") {
    return createSparkplugMqttLabGatewayDriver(configuration.profile, mqttPassword);
  }
  if (mqttPassword !== undefined) return invalidConfiguration();
  if (configuration.protocol === "synthetic") return new SyntheticGatewayDriver();
  if (configuration.protocol === "http-rest") {
    return createHttpRestLabGatewayDriver(configuration.profile);
  }
  if (configuration.protocol === "mc") {
    return createMcLabGatewayDriver(configuration.profile);
  }
  if (configuration.protocol === "fins") {
    return createFinsLabGatewayDriver(configuration.profile);
  }
  if (configuration.protocol === "opcua") {
    return createOpcUaLabGatewayDriver(configuration.profile);
  }
  if (configuration.protocol === "s7" || configuration.protocol === "enip") {
    return createPlcLabGatewayDriver(configuration.protocol, configuration.profile);
  }
  if (configuration.protocol === "dnp3" || configuration.protocol === "bacnet") {
    return createTelemetryLabGatewayDriver(configuration.protocol, configuration.profile);
  }
  if (configuration.protocol === "modbus-rtu") {
    if (configuration.profile === "local") {
      return createModbusRtuSerialGatewayDriver(resolveModbusRtuSerialLabPortPath());
    }
    return createPeripheralLabGatewayDriver("modbus-rtu", "offline");
  }
  if (configuration.protocol === "snmpv3") {
    return createPeripheralLabGatewayDriver("snmpv3", "offline");
  }
  if (configuration.protocol === "iec104") {
    return createIec104LabGatewayDriver(configuration.profile);
  }
  if (configuration.protocol === "iec61850") {
    return createIec61850LabGatewayDriver(configuration.profile);
  }
  if (configuration.protocol === "sparkplug") {
    return createSparkplugLabGatewayDriver(configuration.profile);
  }
  return createModbusTcpGatewayDriver(configuration.profile);
}
