import {
  DataType,
  DataValue,
  MessageSecurityMode,
  SecurityPolicy,
  StatusCodes,
  UserTokenType,
  Variant,
} from "node-opcua-client";
import { OPCUAServer, RegisterServerMethod } from "node-opcua-server";
import { createOpcUaLabFrame, OPCUA_LAB_NAMESPACE_URI, OPCUA_LAB_NODES } from "./fixture.mjs";

/** 仅供本机隔离协议实验；传输模式由固定入口显式指定，不读取环境变量。 */
export async function startOpcUaLabServer(transport = "local") {
  if (transport !== "local" && transport !== "docker") {
    throw new TypeError("OPC UA 模拟服务器传输模式无效");
  }
  const isDocker = transport === "docker";
  const server = new OPCUAServer({
    host: isDocker ? "0.0.0.0" : "127.0.0.1",
    hostname: isDocker ? "opcua-simulator" : "127.0.0.1",
    alternateHostname: isDocker ? ["opcua-simulator"] : [],
    port: isDocker ? 4840 : 14840,
    resourcePath: "/UA/ADuiLab",
    securityModes: [MessageSecurityMode.None],
    securityPolicies: [SecurityPolicy.None],
    allowAnonymous: true,
    userTokenTypes: [UserTokenType.Anonymous],
    registerServerMethod: RegisterServerMethod.HIDDEN,
    maxConnectionsPerEndpoint: 4,
    serverCapabilities: {
      maxSessions: 2,
      maxSubscriptions: 2,
      maxMonitoredItems: 16,
      maxSubscriptionsPerSession: 1,
      maxMonitoredItemsPerSubscription: 8,
      operationLimits: { maxNodesPerRead: 16, maxNodesPerWrite: 4 },
    },
  });
  let step = 0;
  let frame = createOpcUaLabFrame(step, new Date().toISOString());
  try {
    await server.initialize();
    if (isDocker && server.checkCertificateSAN().includes("opcua-simulator")) {
      throw new Error("模拟服务器证书未覆盖固定实验端点主机名");
    }
    const addressSpace = server.engine.addressSpace;
    if (!addressSpace) throw new Error("模拟服务器地址空间未初始化");
    const namespace = addressSpace.registerNamespace(OPCUA_LAB_NAMESPACE_URI);
    const root = namespace.addObject({
      organizedBy: addressSpace.rootFolder.objects,
      browseName: "ADuiLab",
      nodeId: `ns=${namespace.index};s=ADuiLab`,
    });
    for (const [index, node] of OPCUA_LAB_NODES.entries()) {
      namespace.addVariable({
        componentOf: root,
        browseName: node.identifier,
        nodeId: `ns=${namespace.index};s=${node.identifier}`,
        dataType: node.dataType,
        valueRank: -1,
        accessLevel: node.accessLevel,
        userAccessLevel: node.userAccessLevel,
        minimumSamplingInterval: 1000,
        value: {
          timestamped_get: () => {
            const sample = frame[index];
            return new DataValue({
              value: new Variant({
                dataType: sample.value === null ? DataType.Null : DataType[node.dataType],
                value: sample.value,
              }),
              statusCode: StatusCodes[sample.statusCode],
              sourceTimestamp:
                sample.sourceTimestamp === null ? null : new Date(sample.sourceTimestamp),
            });
          },
        },
      });
    }
    await server.start();
  } catch (error) {
    try {
      await server.shutdown(0);
    } catch (cleanupError) {
      throw new AggregateError([error, cleanupError], "模拟服务器启动及清理失败");
    }
    throw error;
  }
  let closing;
  return Object.freeze({
    // 仅供独立测试子进程内部采样控制，不注册 OPC UA Method。
    advance() {
      if (closing) throw new Error("模拟服务器已停止");
      step = (step + 1) % 6;
      frame = createOpcUaLabFrame(step, new Date().toISOString());
    },
    close() {
      closing ??= server.shutdown(0);
      return closing;
    },
  });
}
