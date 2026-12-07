import { Buffer } from "node:buffer";
import type { GatewayAcquisitionSample } from "../../../../../packages/core/src/gateway-acquisition.ts";
import type { ReadonlyGatewayDriver } from "../../readonly-driver.ts";

export const IEC61850_LAB_TAG_ID = "lab.iec61850.current";
const MAX_READS = 64;

function checkInvokeId(invokeId: number): void {
  if (!Number.isInteger(invokeId) || invokeId < 1 || invokeId > MAX_READS) {
    throw new RangeError("MMS 固定实验调用标识无效");
  }
}

/** 固定 Confirmed Read PDU，只读取模拟逻辑设备的一个浮点属性。 */
export function createMmsLabRequest(invokeId: number): Buffer {
  checkInvokeId(invokeId);
  const request = Buffer.from(
    "a033020101a42ea12ca02a3028a026a1241a064c41424c44301a1a4d4d585531244d5824412470687341246356616c246d61672466",
    "hex",
  );
  request[4] = invokeId;
  return request;
}

/** 离线设备角色，只接受预期调用标识及固定只读 PDU。 */
export function respondMmsLabRequest(request: Buffer, invokeId: number, value: number): Buffer {
  if (!Buffer.isBuffer(request) || !request.equals(createMmsLabRequest(invokeId))) {
    throw new Error("MMS 固定实验只读请求无效");
  }
  if (!Number.isFinite(value) || value < 0 || value > 100) {
    throw new RangeError("MMS 固定实验响应数值无效");
  }
  const response = Buffer.from("a10e020101a409a10787050800000000", "hex");
  response[4] = invokeId;
  response.writeFloatBE(value, 12);
  return response;
}

/** 仅验证规范固定形状的单个成功浮点 Read 响应，不支持通用 BER 解析。 */
export function readMmsLabResponse(response: Buffer, invokeId: number): number {
  checkInvokeId(invokeId);
  const expected = Buffer.from("a10e020101a409a107870508", "hex");
  expected[4] = invokeId;
  if (
    !Buffer.isBuffer(response) ||
    response.length !== 16 ||
    !response.subarray(0, 12).equals(expected)
  ) {
    throw new Error("MMS 固定实验响应调用标识或 PDU 无效");
  }
  const value = response.readFloatBE(12);
  if (!Number.isFinite(value) || value < 0 || value > 100) {
    throw new RangeError("MMS 固定实验响应数值无效");
  }
  return value;
}

/** IEC 61850 的 MMS 应用层离线夹具，不创建网络关联或发现真实设备。 */
export function createIec61850LabGatewayDriver(profile: unknown): ReadonlyGatewayDriver {
  if (profile !== "offline") throw new TypeError("IEC 61850 离线实验配置无效");
  let state: "NEW" | "OPEN" | "CLOSED" = "NEW";
  let reading = false;
  let count = 0;
  return {
    connect(signal: AbortSignal): Promise<void> {
      if (state !== "NEW" || signal.aborted) {
        return Promise.reject(new Error("IEC 61850 离线实验连接状态无效"));
      }
      state = "OPEN";
      return Promise.resolve();
    },
    async read(signal: AbortSignal): Promise<readonly GatewayAcquisitionSample[]> {
      if (state !== "OPEN" || reading || signal.aborted) {
        throw new Error("IEC 61850 离线实验读取状态无效");
      }
      reading = true;
      try {
        await Promise.resolve();
        if (state !== "OPEN" || signal.aborted) throw new Error("IEC 61850 离线实验读取已取消");
        if (count >= MAX_READS) throw new Error("IEC 61850 离线实验调用标识耗尽");
        const invokeId = count + 1;
        const request = createMmsLabRequest(invokeId);
        const response = respondMmsLabRequest(request, invokeId, 24.5 + invokeId);
        const value = readMmsLabResponse(response, invokeId);
        count = invokeId;
        return Object.freeze([
          Object.freeze({
            tagId: IEC61850_LAB_TAG_ID,
            value,
            quality: "GOOD" as const,
            sourceTimestamp: null,
          }),
        ]);
      } catch (error) {
        state = "CLOSED";
        throw error;
      } finally {
        reading = false;
      }
    },
    close(): Promise<void> {
      state = "CLOSED";
      return Promise.resolve();
    },
  };
}
