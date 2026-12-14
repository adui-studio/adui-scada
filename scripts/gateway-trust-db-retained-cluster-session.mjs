import { gatewayTrustBootstrap as target } from "./gateway-trust-db-bootstrap.mjs";
import { gatewayTrustRetainedAuthTarget as retained } from "./gateway-trust-db-retained-auth-state.mjs";
import { createGatewayTrustRetainedClusterRegistry } from "./gateway-trust-db-retained-cluster-state.mjs";
import {
  listGatewayTrustInitialStatements,
  verifyGatewayTrustInitialConnection,
} from "./gateway-trust-db-initial.mjs";
import { buildGatewayTrustPsqlArgs } from "./gateway-trust-db-psql.mjs";

/** @typedef {Parameters<typeof createGatewayTrustRetainedClusterRegistry>[0]} ConsumeHost 原宿主一次性范围消费端口。 */
/** @typedef {import("./gateway-trust-db-psql.mjs").Statement} Statement 固定只读语句。 */
/** @typedef {import("./gateway-trust-db-boundary.mjs").ReadConnection} ReadConnection 内部只读连接替身。 */
/** @typedef {(args: readonly string[], statements: readonly Readonly<Statement>[]) => Promise<ReadConnection>} OpenFixture 仅限离线验证的连接替身工厂。 */

/**
 * 复用原固定连接参数及初始事务审核器，仅装配离线替身，不启动 psql 或 Docker。
 * 不接受调用方指定数据库、角色、SQL 或实际集群标识；不签发真实访问许可。
 * @param {ConsumeHost} consumeHost 固定宿主登记消费端口。
 * @param {OpenFixture} openFixture 离线连接替身，不是实际执行端口。
 */
export function createGatewayTrustRetainedClusterCandidate(consumeHost, openFixture) {
  if (typeof consumeHost !== "function" || typeof openFixture !== "function")
    throw new Error("可信采集集群离线装配端口无效");
  return createGatewayTrustRetainedClusterRegistry(consumeHost, async () => {
    const args = Object.freeze(
      buildGatewayTrustPsqlArgs(target, retained.databaseId, target.owner),
    );
    const statements = Object.freeze(
      listGatewayTrustInitialStatements().map((statement) => Object.freeze(statement)),
    );
    const connection = await openFixture(args, statements);
    return verifyGatewayTrustInitialConnection(connection);
  });
}
