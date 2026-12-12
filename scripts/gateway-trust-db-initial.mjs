import { isDeepStrictEqual } from "node:util";
import { gatewayTrustBootstrap as target } from "./gateway-trust-db-bootstrap.mjs";
import { emptySql, emptyKeys } from "./prisma8-fresh-empty-preflight.mjs";

const begin = "BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY";
const settings = Object.freeze([
  "SET LOCAL statement_timeout = '5s'",
  "SET LOCAL lock_timeout = '1s'",
  "SET LOCAL idle_in_transaction_session_timeout = '5s'",
  "SET LOCAL TIME ZONE 'UTC'",
  "SET LOCAL search_path = pg_catalog",
  "SET LOCAL standard_conforming_strings = on",
]);
const identitySql = `SELECT current_database()::text AS database, current_user::text AS role,
  session_user::text AS "sessionRole", current_setting('server_version_num') AS version,
  (SELECT system_identifier::text FROM pg_catalog.pg_control_system()) AS "systemIdentifier",
  pg_catalog.pg_backend_pid() AS "backendPid",
  system_user = 'scram-sha-256:${target.owner}' AS "scramAuthenticated",
  pg_catalog.inet_client_addr() = '127.0.0.1'::inet AND pg_catalog.inet_server_addr() = '127.0.0.1'::inet
    AND pg_catalog.inet_server_port() = 5432 AS loopback,
  NOT pg_catalog.pg_is_in_recovery() AND current_schema() = 'pg_catalog'
    AND current_setting('transaction_read_only') = 'on' AND current_setting('default_transaction_read_only') = 'on'
    AND current_setting('transaction_isolation') = 'repeatable read' AND current_setting('search_path') = 'pg_catalog'
    AND current_setting('TimeZone') = 'UTC' AND current_setting('server_encoding') = 'UTF8'
    AND current_setting('client_encoding') = 'UTF8' AND current_setting('standard_conforming_strings') = 'on'
    AND current_setting('statement_timeout') = '5s' AND current_setting('lock_timeout') = '1s'
    AND current_setting('idle_in_transaction_session_timeout') = '5s' AS "readBoundaryMatched",
  current_setting('listen_addresses') = '127.0.0.1' AND current_setting('port') = '5432'
    AND current_setting('unix_socket_directories') = '' AND current_setting('ssl') = 'off'
    AND current_setting('password_encryption') = 'scram-sha-256'
    AND current_setting('data_directory') = '/var/lib/postgresql/19/docker'
    AND current_setting('hba_file') = '/var/lib/postgresql/19/docker/pg_hba.conf' AS "serverSettingsMatched"`;

// 只返回固定布尔量，不输出密码验证器、其他角色名称或外部连接信息。
const clusterSql = `SELECT
  (SELECT count(*) FROM pg_catalog.pg_authid WHERE left(rolname, 3) <> 'pg_') = 1
    AND (SELECT count(*) FROM pg_catalog.pg_authid WHERE rolcanlogin) = 1
    AND EXISTS (SELECT 1 FROM pg_catalog.pg_authid WHERE oid = 10 AND rolname = '${target.owner}'
      AND rolcanlogin AND rolsuper AND rolcreatedb AND rolcreaterole AND rolreplication AND rolbypassrls AND rolinherit
      AND left(rolpassword, 14) = 'SCRAM-SHA-256$' AND rolvaliduntil IS NULL) AS "initialRolesMatched",
  (SELECT count(*) FROM pg_catalog.pg_database) = 4
    AND (SELECT count(*) FROM pg_catalog.pg_database WHERE datname IN ('${target.database}', 'postgres', 'template0', 'template1')
      AND datdba = 10 AND pg_catalog.pg_encoding_to_char(encoding) = 'UTF8' AND datlocprovider = 'c'
      AND datallowconn = (datname <> 'template0') AND datistemplate = (datname IN ('template0', 'template1'))
      AND datconnlimit = -1 AND NOT dathasloginevt) = 4 AS "initialDatabasesMatched",
  (SELECT count(*) FROM pg_catalog.pg_database WHERE datname IN ('${target.database}', 'postgres', 'template0', 'template1')
    AND datlocprovider = 'c' AND datcollate = 'en_US.utf8' AND datctype = 'en_US.utf8'
    AND datlocale IS NULL AND daticurules IS NULL) = 4 AS "initialLocaleMatched",
  (SELECT count(*) FROM pg_catalog.pg_namespace) = 4
    AND (SELECT count(*) FROM pg_catalog.pg_namespace WHERE nspname IN ('pg_catalog', 'pg_toast', 'information_schema')
      AND nspowner = 10) = 3
    AND EXISTS (SELECT 1 FROM pg_catalog.pg_namespace n WHERE n.nspname = 'public'
      AND pg_catalog.pg_get_userbyid(n.nspowner) = 'pg_database_owner') AS "initialSchemasMatched",
  EXISTS (SELECT 1 FROM pg_catalog.pg_namespace n WHERE n.nspname = 'public' AND n.nspacl IS NOT NULL
    AND (SELECT count(*) = 3
      AND count(*) FILTER (WHERE a.grantor = n.nspowner AND a.grantee = n.nspowner
        AND a.privilege_type IN ('USAGE', 'CREATE') AND NOT a.is_grantable) = 2
      AND count(*) FILTER (WHERE a.grantor = n.nspowner AND a.grantee = n.nspowner
        AND a.privilege_type = 'USAGE' AND NOT a.is_grantable) = 1
      AND count(*) FILTER (WHERE a.grantor = n.nspowner AND a.grantee = 0
        AND a.privilege_type = 'USAGE' AND NOT a.is_grantable) = 1
      FROM pg_catalog.aclexplode(n.nspacl) a)) AS "initialPublicAclMatched",
  NOT EXISTS (SELECT 1 FROM pg_catalog.pg_db_role_setting) AS "noRoleSettings",
  NOT EXISTS (SELECT 1 FROM pg_catalog.pg_stat_activity WHERE backend_type = 'client backend' AND pid <> pg_catalog.pg_backend_pid())
    AS "noOtherClientSessions",
  NOT EXISTS (SELECT 1 FROM pg_catalog.pg_prepared_xacts) AS "noPreparedTransactions",
  NOT EXISTS (SELECT 1 FROM pg_catalog.pg_replication_slots) AS "noReplicationSlots"`;

// HBA 视图是文件内容证据；实际连接的 SCRAM 证据另由 SYSTEM_USER 和客户端强制认证取得。
const hbaSql = `SELECT count(*) = 4
  AND count(*) FILTER (WHERE error IS NULL AND rule_number = line_number
    AND file_name = '/var/lib/postgresql/19/docker/pg_hba.conf' AND COALESCE(cardinality(options), 0) = 0) = 4
  AND count(*) FILTER (WHERE rule_number = 1 AND type = 'local' AND database = ARRAY['all']::text[]
    AND user_name = ARRAY['all']::text[] AND address IS NULL AND netmask IS NULL AND auth_method = 'reject') = 1
  AND count(*) FILTER (WHERE rule_number = 2 AND type = 'host' AND database = ARRAY['${target.database}']::text[]
    AND user_name = ARRAY['${target.owner}', '${target.inspector}']::text[] AND address = '127.0.0.1'
    AND netmask = '255.255.255.255' AND auth_method = 'scram-sha-256') = 1
  AND count(*) FILTER (WHERE rule_number = 3 AND type = 'host' AND database = ARRAY['all']::text[]
    AND user_name = ARRAY['all']::text[] AND address = '0.0.0.0' AND netmask = '0.0.0.0' AND auth_method = 'reject') = 1
  AND count(*) FILTER (WHERE rule_number = 4 AND type = 'host' AND database = ARRAY['all']::text[]
    AND user_name = ARRAY['all']::text[] AND address = '::' AND netmask = '::' AND auth_method = 'reject') = 1
  AS "hbaFileMatched" FROM pg_catalog.pg_hba_file_rules`;

const expectedCluster = Object.freeze({
  initialRolesMatched: true,
  initialDatabasesMatched: true,
  initialLocaleMatched: true,
  initialSchemasMatched: true,
  initialPublicAclMatched: true,
  noRoleSettings: true,
  noOtherClientSessions: true,
  noPreparedTransactions: true,
  noReplicationSlots: true,
});
const expectedEmpty = Object.freeze(Object.fromEntries(emptyKeys.map((key) => [key, false])));

class InitialError extends Error {}
function requireMatch(condition, stage) {
  if (!condition) throw new InitialError("可信采集初始数据库核验失败：" + stage);
}

/** @returns {import("./gateway-trust-db-psql.mjs").Statement[]} 固定安装身份只读语句。 */
export function listGatewayTrustInitialStatements() {
  return [
    { sql: begin, command: "BEGIN" },
    ...settings.map((sql) => ({ sql, command: /** @type {const} 固定设置。 */ ("SET") })),
    ...[identitySql, clusterSql, hbaSql, emptySql].map((sql) => ({
      sql,
      command: /** @type {const} 固定查询。 */ ("SELECT"),
    })),
    { sql: "ROLLBACK", command: "ROLLBACK" },
  ];
}

/** @typedef {import("./gateway-trust-db-boundary.mjs").ReadConnection} ReadConnection 已打开的内部只读连接。 */
/** @param {ReadConnection} connection 固定安装身份连接。 @param {string} sql 内部固定语句。 @param {string} command 预期命令标签。 @param {string} stage 固定诊断阶段。 */
async function query(connection, sql, command, stage) {
  let result;
  try {
    result = await connection.query(sql);
  } catch {
    throw new InitialError("可信采集初始数据库查询失败：" + stage);
  }
  requireMatch(
    result?.command === command &&
      Array.isArray(result.rows) &&
      (command === "SELECT" ? result.rows.length === 1 : result.rows.length === 0),
    stage,
  );
  return result.rows[0];
}

/**
 * 复用固定初始目录查询和结果核验，不开启、回滚或关闭事务。
 * @param {(sql: string, stage: string) => Promise<unknown>} read 当前事务内固定单行读取端口。
 */
export async function readGatewayTrustInitialCatalog(read) {
  requireMatch(
    isDeepStrictEqual(await read(clusterSql, "初始集群目录"), expectedCluster),
    "初始集群目录",
  );
  requireMatch(
    isDeepStrictEqual(await read(hbaSql, "固定 HBA 文件"), { hbaFileMatched: true }),
    "固定 HBA 文件",
  );
  requireMatch(
    emptyKeys.length === 23 &&
      isDeepStrictEqual(await read(emptySql, "二十三类空库目录"), expectedEmpty),
    "二十三类空库目录",
  );
}

/** @param {ReadConnection} connection 当前只读连接。 */
async function readInitial(connection) {
  const row = await query(connection, identitySql, "SELECT", "实际安装身份与集群");
  const systemIdentifier = row?.systemIdentifier;
  const backendPid = row?.backendPid;
  if (
    typeof systemIdentifier !== "string" ||
    !/^[1-9][0-9]{0,19}$/u.test(systemIdentifier) ||
    BigInt(systemIdentifier) > 18446744073709551615n ||
    typeof backendPid !== "number" ||
    !Number.isSafeInteger(backendPid) ||
    backendPid <= 0
  )
    throw new InitialError("可信采集初始数据库核验失败：实际安装身份与集群");
  requireMatch(
    isDeepStrictEqual(row, {
      database: target.database,
      role: target.owner,
      sessionRole: target.owner,
      version: "190000",
      systemIdentifier,
      backendPid,
      scramAuthenticated: true,
      loopback: true,
      readBoundaryMatched: true,
      serverSettingsMatched: true,
    }),
    "实际安装身份与集群",
  );
  await readGatewayTrustInitialCatalog((sql, stage) => query(connection, sql, "SELECT", stage));
  // 比较两次实际查询得到的集群及后端身份；不接受外部提供的预期集群 ID。
  return { systemIdentifier, backendPid };
}

/**
 * 仅核验固定初始化后的空库，必须回滚并关闭传输后才返回证据；不签发准入。
 * @param {ReadConnection} connection 已打开的固定安装身份连接。
 */
export async function verifyGatewayTrustInitialConnection(connection) {
  const failures = [];
  let evidence;
  try {
    await query(connection, begin, "BEGIN", "开启只读事务");
    for (const sql of settings) await query(connection, sql, "SET", "固定事务设置");
    const before = await readInitial(connection);
    const after = await readInitial(connection);
    requireMatch(isDeepStrictEqual(after, before), "同一事务身份漂移");
    evidence = after;
  } catch (error) {
    failures.push(
      error instanceof InitialError ? error.message : "可信采集初始数据库核验失败，内部诊断已脱敏",
    );
  }
  try {
    await query(connection, "ROLLBACK", "ROLLBACK", "回滚确认");
  } catch {
    failures.push("可信采集初始数据库回滚未确认");
  }
  try {
    await connection.close();
  } catch {
    failures.push("可信采集初始数据库传输关闭未确认");
  }
  if (failures.length || !evidence)
    throw new InitialError(failures.join("；") || "可信采集初始数据库证据缺失");
  return Object.freeze({
    status: "GATEWAY_TRUST_INITIAL_DATABASE_CHECKED",
    systemIdentifier: evidence.systemIdentifier,
    ownerScramVerified: true,
    initialClusterCatalogChecked: true,
    hbaFileChecked: true,
    initialSchemasChecked: true,
    initialPublicAclChecked: true,
    initialLocaleChecked: true,
    checkedEmptyCategories: 23,
    transactionRolledBack: true,
    transportClosed: true,
    inspectorAuthenticated: false,
    baselineCatalogVerified: false,
    baselineAclVerified: false,
    databaseBackendsReclaimed: false,
    databaseAdmissionPassed: false,
    planAdmitted: false,
    databaseWriteAdmitted: false,
    productionAdmitted: false,
  });
}
