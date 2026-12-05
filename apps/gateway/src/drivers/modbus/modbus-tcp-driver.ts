import modbusSerial from "modbus-serial";
import type {
  GatewayAcquisitionQuality,
  GatewayAcquisitionSample,
} from "../../../../../packages/core/src/gateway-acquisition.ts";
import type { ReadonlyGatewayDriver } from "../../readonly-driver.ts";
import {
  MODBUS_GATEWAY_TAG_IDS,
  MODBUS_READ_PLAN,
  MODBUS_TCP_PORT,
  MODBUS_UNIT_ID,
} from "./modbus-bindings.ts";

// 固定版本 CommonJS 同时导出构造器及其 default 别名，NodeNext 使用声明中的 default 类型。
const ModbusRTU = modbusSerial.default;

const CLIENT_TIMEOUT_MS = 1500;
const LEVEL_RAW_MAX = 1000;
const PRESSURE_RAW_MAX = 10000;

export type ModbusTcpProfile = "local" | "docker";
type DriverState = "NEW" | "CONNECTING" | "OPEN" | "CLOSED";

interface ModbusDataResult {
  readonly data: readonly unknown[];
}

const ENDPOINTS: Readonly<
  Record<ModbusTcpProfile, { readonly host: string; readonly port: number }>
> = Object.freeze({
  local: Object.freeze({ host: "127.0.0.1", port: MODBUS_TCP_PORT }),
  docker: Object.freeze({ host: "modbus-simulator", port: MODBUS_TCP_PORT }),
});

function assertActive(signal: AbortSignal): void {
  if (signal.aborted) throw new Error("Modbus TCP 操作已取消");
}

/** 将上游 Promise 与采集取消信号绑定；底层 Socket 由取消监听器销毁。 */
function withAbort<T>(operation: Promise<T>, signal: AbortSignal): Promise<T> {
  if (signal.aborted) return Promise.reject(new Error("Modbus TCP 操作已取消"));
  return new Promise<T>((resolve, reject) => {
    let settled = false;
    let onAbort = (): void => undefined;
    const cleanup = (): void => signal.removeEventListener("abort", onAbort);
    onAbort = (): void => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error("Modbus TCP 操作已取消"));
    };
    signal.addEventListener("abort", onAbort, { once: true });
    void operation.then(
      (value) => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve(value);
      },
      (error: unknown) => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(error);
      },
    );
  });
}

/** modbus-serial 将单个 Coil/Discrete Input 响应展开为完整的 8 位数据字节。 */
function readSingleBit(result: ModbusDataResult): boolean {
  if (
    !result ||
    typeof result !== "object" ||
    !Array.isArray(result.data) ||
    result.data.length !== 8
  ) {
    throw new TypeError("Modbus TCP 位读取响应长度无效");
  }
  for (let index = 0; index < 8; index += 1) {
    if (!Object.hasOwn(result.data, index) || typeof result.data[index] !== "boolean") {
      throw new TypeError("Modbus TCP 位读取响应类型无效");
    }
    if (index > 0 && result.data[index] !== false) {
      throw new TypeError("Modbus TCP 位读取响应填充位非零");
    }
  }
  return result.data[0] as boolean;
}

function readRegisters(result: ModbusDataResult, quantity: number): readonly number[] {
  if (
    !result ||
    typeof result !== "object" ||
    !Array.isArray(result.data) ||
    result.data.length !== quantity
  ) {
    throw new TypeError("Modbus TCP 寄存器响应数量无效");
  }
  const values: number[] = [];
  for (let index = 0; index < quantity; index += 1) {
    const value = result.data[index];
    if (
      !Object.hasOwn(result.data, index) ||
      typeof value !== "number" ||
      !Number.isSafeInteger(value) ||
      value < 0 ||
      value > 0xffff
    ) {
      throw new TypeError("Modbus TCP 寄存器响应值无效");
    }
    values.push(value);
  }
  return Object.freeze(values);
}

function qualityFromCode(code: number): GatewayAcquisitionQuality {
  if (code === 0) return "GOOD";
  if (code === 1) return "UNCERTAIN";
  if (code === 2) return "BAD";
  throw new RangeError("Modbus TCP 质量码无效");
}

/** 仅接受两个仓库内固定 profile；不接受用户提供的 Host、端口或 Unit ID。 */
export function createModbusTcpGatewayDriver(profile: unknown): ReadonlyGatewayDriver {
  if (profile !== "local" && profile !== "docker") {
    throw new TypeError("Modbus TCP profile 无效");
  }
  const endpoint = ENDPOINTS[profile];

  let state: DriverState = "NEW";
  let client: InstanceType<typeof ModbusRTU> | null = null;
  let destroying: Promise<void> | null = null;
  let closing: Promise<void> | null = null;

  function destroyClient(): Promise<void> {
    if (!client) return Promise.resolve();
    if (!destroying) {
      const current = client;
      destroying = new Promise<void>((resolve, reject) => {
        current.destroy((error?: Error) => {
          if (error) reject(new Error("Modbus TCP 客户端销毁失败"));
          else resolve();
        });
      });
    }
    return destroying;
  }

  return {
    async connect(signal: AbortSignal): Promise<void> {
      assertActive(signal);
      if (state !== "NEW") throw new Error("Modbus TCP 驱动不能重复连接");
      state = "CONNECTING";

      const current = new ModbusRTU();
      client = current;
      current.setID(MODBUS_UNIT_ID);
      current.setTimeout(CLIENT_TIMEOUT_MS);
      current.on("error", () => {
        state = "CLOSED";
        void destroyClient().catch(() => undefined);
      });
      current.on("close", () => {
        state = "CLOSED";
      });

      const onAbort = (): void => {
        state = "CLOSED";
        void destroyClient().catch(() => undefined);
      };
      signal.addEventListener("abort", onAbort, { once: true });

      try {
        await withAbort(
          current.connectTCP(endpoint.host, {
            port: endpoint.port,
            timeout: CLIENT_TIMEOUT_MS,
          }),
          signal,
        );
        assertActive(signal);
        if (state !== "CONNECTING") throw new Error("Modbus TCP 连接已关闭");
        state = "OPEN";
      } catch {
        state = "CLOSED";
        try {
          await destroyClient();
        } catch {
          throw new Error("Modbus TCP 连接失败且客户端清理未确认");
        }
        if (signal.aborted) throw new Error("Modbus TCP 操作已取消");
        throw new Error("Modbus TCP 连接失败");
      } finally {
        signal.removeEventListener("abort", onAbort);
      }
    },

    async read(signal: AbortSignal): Promise<readonly GatewayAcquisitionSample[]> {
      assertActive(signal);
      if (state !== "OPEN" || !client) throw new Error("Modbus TCP 尚未连接");

      const current = client;
      const onAbort = (): void => {
        state = "CLOSED";
        void destroyClient().catch(() => undefined);
      };
      signal.addEventListener("abort", onAbort, { once: true });

      try {
        // 单连接顺序读取；只有四个区域全部成功后才返回完整 Tag 样本。
        const coils = readSingleBit(
          await withAbort(
            current.readCoils(MODBUS_READ_PLAN.coils.address, MODBUS_READ_PLAN.coils.quantity),
            signal,
          ),
        );
        assertActive(signal);
        if (state !== "OPEN") throw new Error("Modbus TCP 连接已关闭");

        const discreteInput = readSingleBit(
          await withAbort(
            current.readDiscreteInputs(
              MODBUS_READ_PLAN.discreteInputs.address,
              MODBUS_READ_PLAN.discreteInputs.quantity,
            ),
            signal,
          ),
        );
        assertActive(signal);
        if (state !== "OPEN") throw new Error("Modbus TCP 连接已关闭");

        const holdingRegisters = readRegisters(
          await withAbort(
            current.readHoldingRegisters(
              MODBUS_READ_PLAN.holdingRegisters.address,
              MODBUS_READ_PLAN.holdingRegisters.quantity,
            ),
            signal,
          ),
          MODBUS_READ_PLAN.holdingRegisters.quantity,
        );
        assertActive(signal);
        if (state !== "OPEN") throw new Error("Modbus TCP 连接已关闭");

        const inputRegisters = readRegisters(
          await withAbort(
            current.readInputRegisters(
              MODBUS_READ_PLAN.inputRegisters.address,
              MODBUS_READ_PLAN.inputRegisters.quantity,
            ),
            signal,
          ),
          MODBUS_READ_PLAN.inputRegisters.quantity,
        );
        assertActive(signal);
        if (state !== "OPEN") throw new Error("Modbus TCP 连接已关闭");

        const levelRaw = holdingRegisters[0]!;
        const quality = qualityFromCode(holdingRegisters[1]!);
        const pressureRaw = inputRegisters[0]!;
        if (levelRaw > LEVEL_RAW_MAX || pressureRaw > PRESSURE_RAW_MAX) {
          throw new RangeError("Modbus TCP 模拟寄存器值超出固定量程");
        }

        const samples: GatewayAcquisitionSample[] = [
          Object.freeze({
            tagId: MODBUS_GATEWAY_TAG_IDS[0]!,
            value: coils,
            quality: "GOOD",
            sourceTimestamp: null,
          }),
          Object.freeze({
            tagId: MODBUS_GATEWAY_TAG_IDS[1]!,
            value: discreteInput,
            quality: "GOOD",
            sourceTimestamp: null,
          }),
          Object.freeze({
            tagId: MODBUS_GATEWAY_TAG_IDS[2]!,
            value: quality === "BAD" ? null : levelRaw / 10,
            quality,
            sourceTimestamp: null,
          }),
          Object.freeze({
            tagId: MODBUS_GATEWAY_TAG_IDS[3]!,
            value: pressureRaw / 100,
            quality: "GOOD",
            sourceTimestamp: null,
          }),
        ];
        return Object.freeze(samples);
      } catch (error) {
        if (signal.aborted) throw new Error("Modbus TCP 操作已取消");
        if (error instanceof TypeError || error instanceof RangeError) throw error;
        throw new Error("Modbus TCP 读取失败");
      } finally {
        signal.removeEventListener("abort", onAbort);
      }
    },

    close(): Promise<void> {
      if (closing) return closing;
      if (!client) {
        state = "CLOSED";
        return Promise.resolve();
      }
      if (destroying) {
        closing = destroying;
        return closing;
      }

      const current = client;
      state = "CLOSED";
      if (!current.isOpen) {
        closing = destroyClient();
        return closing;
      }
      closing = new Promise<void>((resolve, reject) => {
        current.close((error?: Error) => {
          if (error) {
            reject(new Error("Modbus TCP 客户端关闭失败"));
            return;
          }
          resolve();
        });
      });
      return closing;
    },
  };
}
