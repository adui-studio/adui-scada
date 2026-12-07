import {
  createRtuLabRequest,
  readRtuLabResponse,
  respondRtuLabRequest,
} from "./modbus-rtu-wire.ts";
import { createSnmpV3LabWire } from "./snmpv3-wire.ts";
import type { GatewayAcquisitionSample } from "../../../../../packages/core/src/gateway-acquisition.ts";
import type { ReadonlyGatewayDriver } from "../../readonly-driver.ts";

export const RTU_LAB_TAG_ID = "lab.modbus-rtu.level";
export const SNMP_V3_LAB_TAG_ID = "lab.snmpv3.uptime";
type PeripheralLabProtocol = "modbus-rtu" | "snmpv3";

/** 仅在进程内交换固定协议帧，不创建串口、Socket 或设备发现。 */
export function createPeripheralLabGatewayDriver(
  protocol: PeripheralLabProtocol,
  profile: unknown,
): ReadonlyGatewayDriver {
  if ((protocol !== "modbus-rtu" && protocol !== "snmpv3") || profile !== "offline") {
    throw new TypeError("外围协议离线实验配置无效");
  }
  const tagId = protocol === "modbus-rtu" ? RTU_LAB_TAG_ID : SNMP_V3_LAB_TAG_ID;
  let state: "NEW" | "OPEN" | "CLOSED" = "NEW";
  let reading = false;
  let count = 0;
  let snmp: ReturnType<typeof createSnmpV3LabWire> | undefined;
  function end(): void {
    state = "CLOSED";
    snmp?.close();
    snmp = undefined;
  }
  return {
    connect(signal: AbortSignal): Promise<void> {
      if (state !== "NEW" || signal.aborted) {
        return Promise.reject(new Error("外围协议离线连接状态无效"));
      }
      try {
        if (protocol === "snmpv3") snmp = createSnmpV3LabWire();
        state = "OPEN";
        return Promise.resolve();
      } catch {
        end();
        return Promise.reject(new Error("外围协议离线连接失败"));
      }
    },
    async read(signal: AbortSignal): Promise<readonly GatewayAcquisitionSample[]> {
      if (state !== "OPEN" || reading || signal.aborted) {
        throw new Error("外围协议离线读取状态无效");
      }
      reading = true;
      try {
        // 让同一轮取消或关闭在采样交付之前生效。
        await Promise.resolve();
        if (state !== "OPEN" || signal.aborted) throw new Error("外围协议离线读取已取消");
        if (count >= 64) throw new Error("外围协议离线会话采样次数耗尽");
        count += 1;
        const value = snmp
          ? snmp.read(snmp.respond(snmp.request(), 10000 + count * 100))
          : readRtuLabResponse(respondRtuLabRequest(createRtuLabRequest(), 200 + count * 10));
        return Object.freeze([
          Object.freeze({ tagId, value, quality: "GOOD" as const, sourceTimestamp: null }),
        ]);
      } catch (error) {
        end();
        throw error;
      } finally {
        reading = false;
      }
    },
    close(): Promise<void> {
      end();
      return Promise.resolve();
    },
  };
}
