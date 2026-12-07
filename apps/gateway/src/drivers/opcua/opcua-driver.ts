import {
  AttributeIds,
  DataType,
  MessageSecurityMode,
  OPCUAClient,
  SecurityPolicy,
} from "node-opcua-client";
import type { ClientSession, DataValue } from "node-opcua-client";
import type { GatewayAcquisitionSample } from "../../../../../packages/core/src/gateway-acquisition.ts";
import type { ReadonlyGatewayDriver } from "../../readonly-driver.ts";

const NAMESPACE_URI = "urn:adui:scada:lab:opcua";
const UNCERTAIN_SEVERITY_MIN = 0x40000000;
const BAD_SEVERITY_MIN = 0x80000000;

export const OPCUA_GATEWAY_BINDINGS = Object.freeze([
  Object.freeze({ identifier: "Level", tagId: "lab.gateway.level", dataType: DataType.Double }),
  Object.freeze({
    identifier: "Running",
    tagId: "lab.gateway.running",
    dataType: DataType.Boolean,
  }),
  Object.freeze({ identifier: "Status", tagId: "lab.gateway.status", dataType: DataType.String }),
  Object.freeze({ identifier: "Unknown", tagId: "lab.gateway.unknown", dataType: DataType.Double }),
]);

const ENDPOINTS = Object.freeze({
  local: "opc.tcp://127.0.0.1:14840/UA/ADuiLab",
  docker: "opc.tcp://opcua-simulator:4840/UA/ADuiLab",
});

type Profile = keyof typeof ENDPOINTS;
type State = "NEW" | "CONNECTING" | "OPEN" | "CLOSED";

function assertActive(signal: AbortSignal): void {
  if (signal.aborted) throw new Error("OPC UA 连接已取消");
}

function mapDataValue(
  binding: (typeof OPCUA_GATEWAY_BINDINGS)[number],
  dataValue: DataValue,
): GatewayAcquisitionSample {
  const status = dataValue.statusCode;
  const variant = dataValue.value;
  const raw = variant.value;

  if (status.isBad()) {
    return Object.freeze({
      tagId: binding.tagId,
      value: null,
      quality: "BAD",
      sourceTimestamp: null,
    });
  }

  const quality = status.isGoodish()
    ? "GOOD"
    : status.value >= UNCERTAIN_SEVERITY_MIN && status.value < BAD_SEVERITY_MIN
      ? "UNCERTAIN"
      : null;
  if (quality === null) throw new TypeError("OPC UA 状态码严重级别无法识别");

  if (raw !== null && raw !== undefined && variant.dataType !== binding.dataType) {
    throw new TypeError("OPC UA 变量类型与固定映射不一致");
  }
  if (quality === "GOOD" && (raw === null || raw === undefined)) {
    throw new TypeError("OPC UA 正常质量不能返回空值");
  }
  if (
    raw !== null &&
    raw !== undefined &&
    typeof raw !== "number" &&
    typeof raw !== "boolean" &&
    typeof raw !== "string"
  ) {
    throw new TypeError("OPC UA 变量不是受支持的标量类型");
  }
  if (typeof raw === "number" && !Number.isFinite(raw)) {
    throw new TypeError("OPC UA 数值必须为有限数");
  }

  const timestamp = dataValue.sourceTimestamp;
  if (timestamp !== null && timestamp !== undefined && !Number.isFinite(timestamp.getTime())) {
    throw new TypeError("OPC UA 源时间无效");
  }
  return Object.freeze({
    tagId: binding.tagId,
    value: raw ?? null,
    quality,
    sourceTimestamp: timestamp ? timestamp.toISOString() : null,
  });
}

/** 仅连接两个固定实验端点之一，不接受任意 URL、NodeId 或用户映射。 */
export function createOpcUaLabGatewayDriver(profile: Profile): ReadonlyGatewayDriver {
  const endpoint = ENDPOINTS[profile];
  if (!endpoint) throw new TypeError("OPC UA 实验配置无效");

  let state: State = "NEW";
  let client: ReturnType<typeof OPCUAClient.create> | undefined;
  let session: ClientSession | undefined;
  let nodeIds: string[] = [];
  let closing: Promise<void> | undefined;

  async function release(): Promise<void> {
    const currentSession = session;
    const currentClient = client;
    session = undefined;
    client = undefined;
    nodeIds = [];
    const failures: unknown[] = [];
    if (currentSession) {
      try {
        await currentSession.close();
      } catch (error) {
        failures.push(error);
      }
    }
    if (currentClient) {
      try {
        await currentClient.disconnect();
      } catch (error) {
        failures.push(error);
      }
    }
    if (failures.length === 1) throw failures[0];
    if (failures.length > 1) throw new AggregateError(failures, "OPC UA 会话和客户端关闭失败");
  }

  return {
    async connect(signal) {
      assertActive(signal);
      if (state !== "NEW") throw new Error("OPC UA 驱动不能重复连接");
      state = "CONNECTING";
      const created = OPCUAClient.create({
        securityMode: MessageSecurityMode.None,
        securityPolicy: SecurityPolicy.None,
        endpointMustExist: true,
        connectionStrategy: { maxRetry: 0 },
        defaultTransactionTimeout: 5000,
        keepSessionAlive: false,
        requestedSessionTimeout: 10000,
      });
      client = created;
      try {
        await created.connect(endpoint);
        assertActive(signal);
        const opened = await created.createSession();
        session = opened;
        assertActive(signal);
        const namespaces = await opened.readNamespaceArray();
        const matches = namespaces
          .map((uri, index) => (uri === NAMESPACE_URI ? index : -1))
          .filter((index) => index >= 0);
        if (matches.length !== 1 || matches[0] <= 0) {
          throw new Error("OPC UA 固定命名空间不存在或重复");
        }
        nodeIds = OPCUA_GATEWAY_BINDINGS.map(
          (binding) => "ns=" + matches[0] + ";s=" + binding.identifier,
        );
        const permissions = await opened.read(
          nodeIds.flatMap((nodeId) => [
            { nodeId, attributeId: AttributeIds.AccessLevel },
            { nodeId, attributeId: AttributeIds.UserAccessLevel },
          ]),
          0,
        );
        assertActive(signal);
        if (
          permissions.length !== OPCUA_GATEWAY_BINDINGS.length * 2 ||
          permissions.some((item) => !item.statusCode.isGood() || item.value.value !== 1)
        ) {
          throw new Error("OPC UA 节点未满足 CurrentRead 只读权限");
        }
        state = "OPEN";
      } catch (error) {
        state = "CLOSED";
        try {
          await release();
        } catch (cleanupError) {
          throw new AggregateError([error, cleanupError], "OPC UA 连接失败且资源清理失败");
        }
        throw error;
      }
    },

    async read(signal) {
      assertActive(signal);
      if (state !== "OPEN" || !session || nodeIds.length !== OPCUA_GATEWAY_BINDINGS.length) {
        throw new Error("OPC UA 驱动未连接");
      }
      const current = session;
      const values = await current.read(
        nodeIds.map((nodeId) => ({ nodeId, attributeId: AttributeIds.Value })),
        0,
      );
      assertActive(signal);
      if (values.length !== OPCUA_GATEWAY_BINDINGS.length) {
        throw new Error("OPC UA 返回的节点数量不完整");
      }
      return Object.freeze(
        values.map((value, index) => mapDataValue(OPCUA_GATEWAY_BINDINGS[index], value)),
      );
    },

    close() {
      if (closing) return closing;
      state = "CLOSED";
      closing = release();
      return closing;
    },
  };
}
