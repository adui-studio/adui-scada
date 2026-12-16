import { isDeepStrictEqual } from "node:util";

// 与固定引导目标及既有原生身份查询保持独立对照；不提供实际执行入口。
const database = "adui_scada_gateway_trust_lab";
const owner = "adui_scada_gateway_lab_owner";

export const gatewayTrustRetainedIdentitySql = `SELECT current_database()::text AS database, current_user::text AS role,
  session_user::text AS "sessionRole", current_setting('server_version_num') AS version,
  (SELECT system_identifier::text FROM pg_catalog.pg_control_system()) AS "systemIdentifier",
  pg_catalog.pg_backend_pid() AS "backendPid",
  (extract(epoch FROM activity.backend_start) * 1000000)::bigint::text AS "backendStartMicros",
  (extract(epoch FROM pg_catalog.transaction_timestamp()) * 1000000)::bigint::text AS "transactionStartMicros",
  system_user = 'scram-sha-256:${owner}' AS "scramAuthenticated",
  pg_catalog.inet_client_addr() = '127.0.0.1'::inet AND pg_catalog.inet_server_addr() = '127.0.0.1'::inet
    AND pg_catalog.inet_server_port() = 5432 AS loopback,
  activity.backend_type = 'client backend' AND activity.xact_start IS NOT NULL
    AND pg_catalog.pg_current_xact_id_if_assigned() IS NULL
    AND NOT pg_catalog.pg_is_in_recovery() AND current_schema() = 'pg_catalog'
    AND current_setting('default_transaction_read_only') = 'on'
    AND current_setting('transaction_read_only') = 'on'
    AND current_setting('transaction_isolation') = 'repeatable read'
    AND current_setting('search_path') = 'pg_catalog' AND current_setting('TimeZone') = 'UTC'
    AND current_setting('server_encoding') = 'UTF8' AND current_setting('client_encoding') = 'UTF8'
    AND current_setting('standard_conforming_strings') = 'on'
    AND current_setting('statement_timeout') = '5s' AND current_setting('lock_timeout') = '1s'
    AND current_setting('idle_in_transaction_session_timeout') = '5s' AS "readBoundaryMatched",
  current_setting('listen_addresses') = '127.0.0.1' AND current_setting('port') = '5432'
    AND current_setting('unix_socket_directories') = '' AND current_setting('ssl') = 'off'
    AND current_setting('password_encryption') = 'scram-sha-256'
    AND current_setting('data_directory') = '/var/lib/postgresql/19/docker'
    AND current_setting('hba_file') = '/var/lib/postgresql/19/docker/pg_hba.conf' AS "serverSettingsMatched"
FROM pg_catalog.pg_stat_activity activity WHERE activity.pid = pg_catalog.pg_backend_pid()`;

/** @param {unknown} value 正整数文本。 @param {bigint} max 对应 PostgreSQL 类型上限。 @returns {value is string} 严格整数文本。 */
function integerText(value, max) {
  return typeof value === "string" && /^[1-9][0-9]{0,19}$/u.test(value) && BigInt(value) <= max;
}

function failure() {
  return new Error("可信采集保留事务身份不一致");
}

/**
 * 审核固定单行 SELECT 的内部四元身份，不接受调用方预期集群，不公开原始行。
 * 仅为离线候选，不能证明真实认证、后端回收或签发准入。
 * @param {unknown} result 固定传输结果。
 */
export function reviewGatewayTrustRetainedIdentityResult(result) {
  if (
    !result ||
    typeof result !== "object" ||
    Object.keys(result).length !== 2 ||
    !Object.hasOwn(result, "command") ||
    !Object.hasOwn(result, "rows") ||
    !("command" in result) ||
    result.command !== "SELECT" ||
    !("rows" in result) ||
    !Array.isArray(result.rows) ||
    result.rows.length !== 1
  )
    throw failure();
  const row = result.rows[0];
  if (!row || typeof row !== "object" || Array.isArray(row)) throw failure();
  const { systemIdentifier, backendPid, backendStartMicros, transactionStartMicros } =
    Object.fromEntries(Object.entries(row));
  if (
    !integerText(systemIdentifier, 18446744073709551615n) ||
    typeof backendPid !== "number" ||
    !Number.isSafeInteger(backendPid) ||
    backendPid <= 0 ||
    backendPid > 2147483647 ||
    !integerText(backendStartMicros, 9223372036854775807n) ||
    !integerText(transactionStartMicros, 9223372036854775807n) ||
    BigInt(transactionStartMicros) < BigInt(backendStartMicros) ||
    !isDeepStrictEqual(row, {
      database,
      role: owner,
      sessionRole: owner,
      version: "190000",
      systemIdentifier,
      backendPid,
      backendStartMicros,
      transactionStartMicros,
      scramAuthenticated: true,
      loopback: true,
      readBoundaryMatched: true,
      serverSettingsMatched: true,
    })
  )
    throw failure();
  return Object.freeze({
    systemIdentifier,
    backendPid,
    backendStartMicros,
    transactionStartMicros,
  });
}

/** @typedef {ReturnType<typeof reviewGatewayTrustRetainedIdentityResult>} Identity 内部已核验四元身份。 */
/** @type {WeakMap<object, Identity>} 候选报告绑定的原始内部身份，不能从 JSON 恢复。 */
const registered = new WeakMap();

/** @param {unknown} before 首次固定查询结果。 @param {unknown} after 末次固定查询结果。 */
export function reviewGatewayTrustRetainedIdentityPair(before, after) {
  let identity;
  try {
    identity = reviewGatewayTrustRetainedIdentityResult(before);
    if (!isDeepStrictEqual(identity, reviewGatewayTrustRetainedIdentityResult(after)))
      throw failure();
  } catch {
    throw failure();
  }
  const report = Object.freeze({
    systemIdentifier: identity.systemIdentifier,
    transactionIdentityMatched: true,
    diagnosticOnly: true,
    clusterIdentityVerified: false,
    databaseAccessed: false,
    databaseAuthenticated: false,
    databaseBackendsReclaimed: false,
    databaseAdmissionPassed: false,
    planAdmitted: false,
    databaseWriteAdmitted: false,
    productionAdmitted: false,
  });
  registered.set(report, identity);
  return report;
}

/** 仅供下一步离线回收审核使用，不恢复真实会话。 @param {unknown} report 原候选四元身份报告。 */
export function consumeGatewayTrustRetainedIdentityCandidate(report) {
  if (!report || typeof report !== "object") throw failure();
  const identity = registered.get(report);
  registered.delete(report);
  if (!identity) throw failure();
  return identity;
}
