import { isDeepStrictEqual } from "node:util";
import { gatewayTrustDbTarget as target } from "./gateway-trust-db-host.mjs";
import { verifyRegisteredGatewayTrustDbInitial } from "./gateway-trust-db-initial-session.mjs";
import {
  GatewayTrustCatalogError,
  listGatewayTrustCatalogSql,
  readGatewayTrustDbCatalog,
} from "./gateway-trust-db-catalog.mjs";
import { buildGatewayTrustPsqlArgs, openGatewayTrustPsql } from "./gateway-trust-db-psql.mjs";

const storageHash = "9ab29293ba3d8ce61b05d057a1bfe85acd0b730793971d16dfaa199d4a514436";
const begin = "BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY";
const settings = Object.freeze([
  "SET LOCAL statement_timeout = '5s'",
  "SET LOCAL lock_timeout = '1s'",
  "SET LOCAL idle_in_transaction_session_timeout = '5s'",
  "SET LOCAL TIME ZONE 'UTC'",
  "SET LOCAL search_path = pg_catalog",
  "SET LOCAL standard_conforming_strings = on",
]);
const identitySql = `SELECT current_database()::text AS database,
  current_user::text AS role, session_user::text AS "sessionRole",
  current_schema()::text AS schema, current_setting('server_version_num') AS version,
  (SELECT system_identifier::text FROM pg_catalog.pg_control_system()) AS "systemIdentifier",
  pg_catalog.pg_backend_pid() AS "backendPid", pg_catalog.pg_is_in_recovery() AS recovery,
  system_user = ('scram-sha-256:' || current_user::text) AS "scramAuthenticated",
  pg_catalog.inet_client_addr() = '127.0.0.1'::inet AND pg_catalog.inet_server_addr() = '127.0.0.1'::inet
    AND pg_catalog.inet_server_port() = 5432 AS loopback,
  current_setting('transaction_read_only') AS "readOnly",
  current_setting('transaction_isolation') AS isolation,
  current_setting('search_path') AS "searchPath", current_setting('TimeZone') AS timezone,
  current_setting('server_encoding') AS "serverEncoding", current_setting('client_encoding') AS "clientEncoding",
  current_setting('standard_conforming_strings') AS "standardStrings",
  current_setting('statement_timeout') AS "statementTimeout",
  current_setting('lock_timeout') AS "lockTimeout",
  current_setting('idle_in_transaction_session_timeout') AS "idleTimeout",
  r.rolcanlogin AS login, r.rolsuper AS superuser, r.rolcreatedb AS "createDatabase",
  r.rolcreaterole AS "createRole", r.rolreplication AS replication,
  r.rolbypassrls AS "bypassRls", r.rolinherit AS inherit,
  d.datdba = r.oid AS "databaseOwner",
  NOT EXISTS (SELECT 1 FROM pg_catalog.pg_auth_members m
    WHERE r.oid IN (m.roleid, m.member, m.grantor)) AS "noMemberships",
  NOT EXISTS (SELECT 1 FROM pg_catalog.pg_roles c WHERE c.rolname IN (
    'adui_scada_gateway_owner', 'adui_scada_gateway_admin',
    'adui_scada_gateway_ingest', 'adui_scada_gateway_reader')) AS "candidateRolesAbsent"
FROM pg_catalog.pg_roles r JOIN pg_catalog.pg_database d ON d.datname = current_database()
WHERE r.rolname = current_user`;
const markerSql = `SELECT space::text AS space, core_hash::text AS "storageHash"
FROM prisma_contract.marker`;
const databasesSql = `SELECT d.datname::text AS name,
  pg_catalog.has_database_privilege(d.oid, 'CONNECT') AS connect,
  pg_catalog.has_database_privilege(d.oid, 'CREATE, TEMPORARY, CONNECT WITH GRANT OPTION') AS "extraPrivilege",
  d.datdba = (SELECT oid FROM pg_catalog.pg_roles WHERE rolname = current_user) AS owner
FROM pg_catalog.pg_database d`;

export class GatewayTrustBoundaryError extends Error {}

/** @typedef {{command: string, rows: Record<string, unknown>[]}} QueryResult 查询命令标签及行。 */
/** @typedef {{query: (sql: string) => Promise<QueryResult>, close: () => Promise<void>}} ReadConnection 独立只读连接端口。 */
/** @typedef {(role: string) => Promise<ReadConnection>} OpenConnection 受控连接工厂。 */

function requireMatch(condition, message) {
  if (!condition) throw new GatewayTrustBoundaryError(message);
}

/** @param {ReadConnection} connection 当前连接。 */
async function query(connection, sql, command, stage) {
  let result;
  try {
    result = await connection.query(sql);
  } catch {
    throw new GatewayTrustBoundaryError("可信采集只读查询失败：" + stage);
  }
  requireMatch(
    result?.command === command &&
      Array.isArray(result.rows) &&
      (command === "SELECT" || result.rows.length === 0),
    "可信采集只读命令结果不一致：" + stage,
  );
  return result.rows;
}

function requireClusterId(value) {
  requireMatch(
    typeof value === "string" &&
      /^[1-9][0-9]{0,19}$/u.test(value) &&
      BigInt(value) <= 18446744073709551615n,
    "可信采集缺少有效的实际创建集群身份",
  );
}

function verifyIdentity(rows, role, systemIdentifier) {
  const row = rows[0];
  const expected = {
    database: target.database,
    role,
    sessionRole: role,
    schema: "pg_catalog",
    version: String(target.serverVersion),
    systemIdentifier,
    backendPid: row?.backendPid,
    recovery: false,
    scramAuthenticated: true,
    loopback: true,
    readOnly: "on",
    isolation: "repeatable read",
    searchPath: "pg_catalog",
    timezone: "UTC",
    serverEncoding: "UTF8",
    clientEncoding: "UTF8",
    standardStrings: "on",
    statementTimeout: "5s",
    lockTimeout: "1s",
    idleTimeout: "5s",
    login: true,
    superuser: row?.superuser,
    createDatabase: row?.createDatabase,
    createRole: row?.createRole,
    replication: row?.replication,
    bypassRls: row?.bypassRls,
    inherit: row?.inherit,
    databaseOwner: role === target.owner,
    noMemberships: role === target.owner ? row?.noMemberships : true,
    candidateRolesAbsent: true,
  };
  const flags = [
    row?.superuser,
    row?.createDatabase,
    row?.createRole,
    row?.replication,
    row?.bypassRls,
    row?.inherit,
  ];
  requireMatch(
    rows.length === 1 &&
      typeof row?.backendPid === "number" &&
      Number.isSafeInteger(row.backendPid) &&
      row.backendPid > 0 &&
      typeof row.noMemberships === "boolean" &&
      flags.every((flag) => typeof flag === "boolean") &&
      flags.every((flag) => flag === (role === target.owner)) &&
      isDeepStrictEqual(row, expected),
    "可信采集数据库身份、角色或只读事务边界不一致",
  );
  return Object.freeze({ ...row });
}

function verifyMarker(rows) {
  requireMatch(
    isDeepStrictEqual(rows, [{ space: "app", storageHash }]),
    "可信采集基准标记缺失、重复或存储指纹不一致",
  );
}

function verifyInspectorDatabases(rows) {
  const expected = [target.database, "postgres", "template0", "template1"].map((name) => ({
    name,
    connect: name === target.database,
    extraPrivilege: false,
    owner: false,
  }));
  requireMatch(
    rows.length === expected.length &&
      expected.every((entry) => rows.filter((row) => isDeepStrictEqual(row, entry)).length === 1),
    "可信采集检查身份数据库范围或有效权限不一致",
  );
}

/** @param {ReadConnection} connection 当前独立连接。 */
async function readBoundary(connection, role, systemIdentifier) {
  const identity = verifyIdentity(
    await query(connection, identitySql, "SELECT", "身份与事务边界"),
    role,
    systemIdentifier,
  );
  if (role === target.inspector) {
    verifyInspectorDatabases(await query(connection, databasesSql, "SELECT", "检查身份数据库权限"));
  }
  const catalogFingerprint = await readGatewayTrustDbCatalog(
    (sql, stage) => query(connection, sql, "SELECT", stage),
    role,
  );
  // 先确认 marker 是固定原生表且列为内置类型，再读取两列数据。
  verifyMarker(await query(connection, markerSql, "SELECT", "十二表基准标记"));
  return { identity, catalogFingerprint };
}

/** @param {ReadConnection} connection 当前独立连接。 */
async function verifyConnection(connection, role, systemIdentifier) {
  const failures = [];
  let fingerprint = "";
  try {
    await query(connection, begin, "BEGIN", "开启只读事务");
    for (const sql of settings) await query(connection, sql, "SET", "固定事务设置");
    const before = await readBoundary(connection, role, systemIdentifier);
    const after = await readBoundary(connection, role, systemIdentifier);
    requireMatch(
      isDeepStrictEqual(after.identity, before.identity),
      "可信采集同一事务前后身份发生漂移",
    );
    requireMatch(
      after.catalogFingerprint === before.catalogFingerprint,
      "可信采集同一事务前后目录发生漂移",
    );
    fingerprint = after.catalogFingerprint;
  } catch (error) {
    failures.push(
      error instanceof GatewayTrustBoundaryError || error instanceof GatewayTrustCatalogError
        ? error.message
        : "可信采集只读事务失败，内部诊断已脱敏",
    );
  }
  // 即使 BEGIN 结果未知，也尝试回滚并独立关闭；失败不重试、不进入下一身份。
  try {
    await query(connection, "ROLLBACK", "ROLLBACK", "回滚确认");
  } catch {
    failures.push("可信采集只读事务回滚未确认");
  }
  try {
    await connection.close();
  } catch {
    failures.push("可信采集数据库连接关闭未确认");
  }
  if (failures.length) throw new GatewayTrustBoundaryError(failures.join("；"));
  return fingerprint;
}

/**
 * 仅供未来受控真实连接工厂调用；不接受用户 SQL，不创建连接、不签发准入。
 * @param {OpenConnection} open 受控工厂须建立独立连接并自行处理打开失败的资源回收。
 * @param {string} systemIdentifier 从实际创建记录获取的集群身份，不接受操作者自报证据。
 */
export async function verifyGatewayTrustDbReadBoundaries(open, systemIdentifier) {
  requireClusterId(systemIdentifier);
  const connections = new Set();
  let ownerFingerprint = "";
  for (const role of [target.owner, target.inspector]) {
    let connection;
    try {
      connection = await open(role);
    } catch {
      throw new GatewayTrustBoundaryError("可信采集独立数据库连接打开失败，内部诊断已脱敏");
    }
    requireMatch(connection && !connections.has(connection), "可信采集两种身份必须使用独立连接");
    connections.add(connection);
    const fingerprint = await verifyConnection(connection, role, systemIdentifier);
    if (role === target.owner) ownerFingerprint = fingerprint;
    else requireMatch(fingerprint === ownerFingerprint, "可信采集两种身份目录证据不一致");
  }
  return Object.freeze({
    status: "GATEWAY_TRUST_READ_BOUNDARY_CHECKED",
    storageHash,
    ownerBoundaryVerified: true,
    inspectorBoundaryVerified: true,
    inspectorDatabasePrivilegesVerified: true,
    transactionsRolledBack: true,
    connectionsClosed: true,
    physicalInventoryChecked: true,
    selectedAclChecked: true,
    ownerCatalogGuardChecked: true,
    baselineConstraintsIndexesCommentsChecked: true,
    baselinePhysicalColumnDefinitionsChecked: true,
    markerDefinitionChecked: true,
    inspectorSharedDependenciesChecked: true,
    clusterMembershipsChecked: true,
    selectedSystemAclChecked: true,
    ownerEmptyDataChecked: true,
    catalogFingerprint: ownerFingerprint,
    baselineCatalogVerified: false,
    baselineAclVerified: false,
    databaseAdmissionPassed: false,
    planAdmitted: false,
    databaseWriteAdmitted: false,
    productionAdmitted: false,
  });
}

/** @returns {import("./gateway-trust-db-psql.mjs").Statement[]} 固定事务与目录语句的内部精确白名单。 */
export function listGatewayTrustReadStatements(role) {
  requireMatch([target.owner, target.inspector].includes(role), "可信采集连接身份无效");
  return [
    { sql: begin, command: "BEGIN" },
    ...settings.map((sql) => ({ sql, command: /** @type {const} 固定设置命令。 */ ("SET") })),
    ...[
      identitySql,
      markerSql,
      ...(role === target.inspector ? [databasesSql] : []),
      ...listGatewayTrustCatalogSql(role),
    ].map((sql) => ({ sql, command: /** @type {const} 固定读取命令。 */ ("SELECT") })),
    { sql: "ROLLBACK", command: "ROLLBACK" },
  ];
}

/**
 * 仅供未来独立授权的准备编排调用，不提供 CLI，不接受外部创建记录或任意连接参数。
 * @param {ReturnType<typeof import("./docker-opcua-lab.mjs").createLocalDockerRunner>} runner 同一已核验本机 Docker 连接的受控端口。
 * @param {unknown} record 同进程实际查询登记的集群记录。
 */
export async function verifyPreparedGatewayTrustDbReadBoundaries(runner, record) {
  let fixed;
  try {
    fixed = verifyRegisteredGatewayTrustDbInitial(runner, record);
  } catch {
    throw new GatewayTrustBoundaryError("可信采集连接前实际集群及宿主核验失败");
  }
  requireClusterId(fixed.systemIdentifier);
  const before = fixed.hostFingerprint;
  const readHost = () => verifyRegisteredGatewayTrustDbInitial(runner, record).hostFingerprint;
  const checkHost = () => {
    requireMatch(readHost() === before, "可信采集连接期间宿主身份漂移");
  };
  let result;
  const failures = [];
  try {
    result = await verifyGatewayTrustDbReadBoundaries(async (role) => {
      checkHost();
      const statements = listGatewayTrustReadStatements(role);
      const args = buildGatewayTrustPsqlArgs(target, fixed.containerId, role);
      return openGatewayTrustPsql(() => runner.startPiped(args), statements);
    }, fixed.systemIdentifier);
  } catch (error) {
    failures.push(
      error instanceof GatewayTrustBoundaryError
        ? error.message
        : "可信采集隔离连接核验失败，内部诊断已脱敏",
    );
  }
  try {
    checkHost();
  } catch {
    failures.push("可信采集连接后宿主核验失败");
  }
  if (failures.length || !result)
    throw new GatewayTrustBoundaryError(failures.join("；") || "可信采集隔离连接未完成");
  // 本机 Docker CLI 正常退出不等同于独立确认远端 psql 与数据库后端消失。
  return Object.freeze({
    ...result,
    status: "GATEWAY_TRUST_PSQL_BOUNDARY_CHECKED",
    hostFingerprint: before,
    preparedHostVerified: true,
    hostRechecked: true,
    transportProcessesClosed: true,
    connectionsClosed: false,
    databaseBackendsReclaimed: false,
  });
}
