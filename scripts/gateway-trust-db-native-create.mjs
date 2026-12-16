/**
 * 内部停止态创建编排，不提供 Docker 端口、授权签发或命令输入。
 * 宿主必须绑定原候选与独立审批；本函数只规定同步操作的顺序及失败边界。
 * @template {{toolId: string, startupAdmitted: false}} T 停止态后置审核记录。
 * @param {{databaseId: string, verifyBefore: () => void, assertApproved: () => void, createStopped: () => string, verifyCreated: (toolId: string) => T}} ports 已绑定的内部执行端口。
 * @returns {T} 后置审核返回的原记录。
 */
export function executeGatewayTrustNativeStoppedCreation(ports) {
  let failure = "可信采集双容器创建前证据已漂移；禁止重试或接管";
  try {
    if (
      typeof ports.databaseId !== "string" ||
      ports.databaseId.length !== 64 ||
      !/^[0-9a-f]{64}$/u.test(ports.databaseId) ||
      ports.verifyBefore() !== undefined
    ) {
      throw new Error(failure);
    }
    failure = "可信采集原生工具镜像风险与操作授权尚未获批准；未创建或启动容器";
    if (ports.assertApproved() !== undefined) {
      throw new Error(failure);
    }
    failure = "可信采集双容器创建前证据已漂移；禁止重试或接管";
    if (ports.verifyBefore() !== undefined) {
      throw new Error(failure);
    }
    failure = "可信采集双容器创建结果未确认；禁止重试或自动删除";
    const toolId = ports.createStopped();
    if (
      typeof toolId !== "string" ||
      toolId.length !== 64 ||
      !/^[0-9a-f]{64}$/u.test(toolId) ||
      toolId === ports.databaseId
    ) {
      throw new Error(failure);
    }
    failure = "可信采集双容器创建后证据未通过；禁止启动、重试或自动删除";
    const record = ports.verifyCreated(toolId);
    if (
      record === null ||
      typeof record !== "object" ||
      Array.isArray(record) ||
      "then" in record ||
      !Object.isFrozen(record) ||
      record.toolId !== toolId ||
      record.startupAdmitted !== false
    ) {
      throw new Error(failure);
    }
    return record;
  } catch {
    // 外部端口的错误可能包含路径、口令或原始 Docker 输出。
    throw new Error(failure);
  }
}
