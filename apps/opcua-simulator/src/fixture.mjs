/** 固定实验命名空间；实际 OPC UA 会话须按 URI 解析命名空间索引。 */
export const OPCUA_LAB_NAMESPACE_URI = "urn:adui:scada:lab:opcua";

/** 仅定义模拟节点预期元数据，不代表协议服务端已经强制执行访问权限。 */
export const OPCUA_LAB_NODES = Object.freeze([
  Object.freeze({
    identifier: "Level",
    tagId: "lab.gateway.level",
    dataType: "Double",
    accessLevel: "CurrentRead",
    userAccessLevel: "CurrentRead",
  }),
  Object.freeze({
    identifier: "Running",
    tagId: "lab.gateway.running",
    dataType: "Boolean",
    accessLevel: "CurrentRead",
    userAccessLevel: "CurrentRead",
  }),
  Object.freeze({
    identifier: "Status",
    tagId: "lab.gateway.status",
    dataType: "String",
    accessLevel: "CurrentRead",
    userAccessLevel: "CurrentRead",
  }),
  Object.freeze({
    identifier: "Unknown",
    tagId: "lab.gateway.unknown",
    dataType: "Double",
    accessLevel: "CurrentRead",
    userAccessLevel: "CurrentRead",
  }),
]);

/** 生成固定六步模拟帧；不读取时钟、不联网、不提供写入接口。 */
export function createOpcUaLabFrame(step, sourceTimestamp) {
  if (!Number.isSafeInteger(step) || step < 0) {
    throw new RangeError("模拟采样步骤必须为非负安全整数");
  }
  if (
    sourceTimestamp !== null &&
    (typeof sourceTimestamp !== "string" ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(sourceTimestamp) ||
      !Number.isFinite(Date.parse(sourceTimestamp)) ||
      new Date(sourceTimestamp).toISOString() !== sourceTimestamp)
  ) {
    throw new TypeError("模拟源时间必须为规范 UTC 毫秒时间或空值");
  }
  const phase = step % 6;
  const running = phase % 2 === 0;
  const levelStatus = phase === 2 ? "Uncertain" : phase === 3 ? "BadNoData" : "Good";
  const readings = [
    {
      value: phase === 3 ? null : 40 + phase * 2,
      statusCode: levelStatus,
      sourceTimestamp: phase === 3 ? null : sourceTimestamp,
    },
    { value: running, statusCode: "Good", sourceTimestamp },
    { value: running ? "模拟运行" : "模拟停止", statusCode: "Good", sourceTimestamp },
    { value: null, statusCode: "BadNoData", sourceTimestamp: null },
  ];
  return Object.freeze(
    OPCUA_LAB_NODES.map((node, index) => Object.freeze({ ...node, ...readings[index] })),
  );
}
