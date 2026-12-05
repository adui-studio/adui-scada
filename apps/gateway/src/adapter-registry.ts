import { createOpcUaLabGatewayDriver } from "./drivers/opcua/opcua-driver.ts";
import { createModbusTcpGatewayDriver } from "./drivers/modbus/modbus-tcp-driver.ts";
import { createMqttLabGatewayDriver } from "./drivers/mqtt/mqtt-lab-driver.ts";
import { SyntheticGatewayDriver } from "./synthetic-driver.ts";
import type { ReadonlyGatewayDriver } from "./readonly-driver.ts";

export type GatewayAdapterConfiguration =
  | { readonly protocol: "synthetic" }
  | { readonly protocol: "opcua"; readonly profile: "local" | "docker" }
  | { readonly protocol: "modbus"; readonly profile: "local" | "docker" }
  | { readonly protocol: "mqtt"; readonly profile: "local" | "docker" };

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
  if (mqttPassword !== undefined) return invalidConfiguration();
  if (configuration.protocol === "synthetic") return new SyntheticGatewayDriver();
  if (configuration.protocol === "opcua") {
    return createOpcUaLabGatewayDriver(configuration.profile);
  }
  return createModbusTcpGatewayDriver(configuration.profile);
}
