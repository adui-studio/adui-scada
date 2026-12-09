import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { gatewayTrustDbTarget as target } from "./gateway-trust-db-host.mjs";
import { loadGatewayTrustBaselineQueries } from "./gateway-trust-db-baseline.mjs";

// 固定物理清单与十二表原生契约、既有 B4 物理列清单一致；不从数据库自报名称生成预期权限。
const businessColumns = Object.freeze({
  scada_projects: "tenant_id project_id head_revision created_at updated_at",
  scada_project_grants: "tenant_id project_id subject_id permission",
  scada_project_versions: "tenant_id project_id revision snapshot content_hash created_by created_at",
  scada_project_audit: "event_id tenant_id project_id revision actor_id action created_at",
  scada_project_release_state: "tenant_id project_id released_revision released_content_hash release_generation last_release_event_id updated_at",
  scada_project_release_events: "event_id tenant_id project_id generation action from_revision from_content_hash to_revision to_content_hash actor_id idempotency_key request_semantic_hash created_at",
  scada_identities: "tenant_id subject_id status created_at updated_at",
  scada_auth_sessions: "session_id tenant_id subject_id token_hash issued_at expires_at revoked_at csrf_token_hash",
  scada_external_identities: "issuer subject tenant_id subject_id created_at",
  scada_oidc_transactions: "state_hash issuer nonce verifier_ciphertext browser_binding_hash return_path created_at expires_at consumed_at",
  scada_tag_history_batches: "tenant_id project_id stream_id batch_sequence format_version record_count created_at",
  scada_tag_history_records: "tenant_id project_id stream_id batch_sequence ordinal tag_id timestamp_ms payload",
});
const inspectorOid = `(SELECT oid FROM pg_catalog.pg_roles WHERE rolname = '${target.inspector}')`;
const userSchema = "n.nspname NOT IN ('pg_catalog','pg_toast','information_schema')";
const marker = "n.nspname = 'prisma_contract' AND c.relname = 'marker'";
const markerColumn = `(${marker} AND a.attname IN ('space','core_hash'))`;
const tablePrivileges = "SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN";
const columnPrivileges = "INSERT,UPDATE,REFERENCES,SELECT WITH GRANT OPTION,INSERT WITH GRANT OPTION,UPDATE WITH GRANT OPTION,REFERENCES WITH GRANT OPTION";

export class GatewayTrustCatalogError extends Error {}

function requireMatch(condition, message) {
  if (!condition) throw new GatewayTrustCatalogError(message);
}

// NULL 使用对象默认 ACL，显式空数组不回退；列权限的默认 ACL 为空。
function aclSql(acl, kind, owner, permission, allowed) {
  const grants = `pg_catalog.aclexplode(COALESCE(${acl}, pg_catalog.acldefault('${kind}', ${owner}))) g`;
  const inspectorGrant = `g.grantee = ${inspectorOid} AND g.grantor = ${owner} AND g.privilege_type = '${permission}' AND NOT g.is_grantable`;
  return `(NOT EXISTS (SELECT 1 FROM ${grants} WHERE NOT (
    (g.grantee = ${owner} AND g.grantor = ${owner}) OR ((${allowed}) AND ${inspectorGrant})))
    AND (SELECT count(*) FROM ${grants} WHERE ${inspectorGrant}) = CASE WHEN ${allowed} THEN 1 ELSE 0 END)`;
}

// 两个真实连接分别查询同一固定检查角色；低权限连接使用自身 current_user。
function catalogQueries(role) {
  const who = role === target.inspector ? "current_user" : `'${target.inspector}'::name`;
  return [
    { stage: "数据库直接授权", sql: `SELECT r.rolname::text AS owner, d.datname::text AS name,
      ${aclSql("d.datacl", "d", "d.datdba", "CONNECT", `d.datname = '${target.database}'`)} AS "aclMatched"
      FROM pg_catalog.pg_database d JOIN pg_catalog.pg_roles r ON r.oid = d.datdba` },
    { stage: "用户 Schema 权限", sql: `SELECT n.nspname::text AS name, r.rolname::text AS owner,
      pg_catalog.has_schema_privilege(${who}, n.oid, 'USAGE') AS usage,
      pg_catalog.has_schema_privilege(${who}, n.oid, 'CREATE,USAGE WITH GRANT OPTION') AS "extraPrivilege",
      ${aclSql("n.nspacl", "n", "n.nspowner", "USAGE", "true")} AS "aclMatched"
      FROM pg_catalog.pg_namespace n JOIN pg_catalog.pg_roles r ON r.oid = n.nspowner WHERE ${userSchema}` },
    { stage: "业务关系与表权限", sql: `SELECT n.nspname::text AS schema, c.relname::text AS name,
      c.relkind::text AS kind, r.rolname::text AS owner, c.relrowsecurity AS rls, c.relforcerowsecurity AS "forceRls",
      CASE WHEN c.relkind = 'r' THEN pg_catalog.has_table_privilege(${who}, c.oid, '${tablePrivileges}') ELSE false END AS access,
      CASE WHEN c.relkind = 'r' THEN ${aclSql("c.relacl", "r", "c.relowner", "SELECT", "false")} ELSE false END AS "aclMatched"
      FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
      JOIN pg_catalog.pg_roles r ON r.oid = c.relowner WHERE ${userSchema} AND c.relkind NOT IN ('i','I')` },
    { stage: "物理列与列级权限", sql: `SELECT n.nspname::text AS schema, c.relname::text AS "table", a.attname::text AS name,
      CASE WHEN c.relkind = 'r' THEN pg_catalog.has_column_privilege(${who}, c.oid, a.attnum, 'SELECT') ELSE false END AS select,
      CASE WHEN c.relkind = 'r' THEN pg_catalog.has_column_privilege(${who}, c.oid, a.attnum, '${columnPrivileges}') ELSE false END AS "extraPrivilege",
      CASE WHEN c.relkind = 'r' THEN ${aclSql("a.attacl", "c", "c.relowner", "SELECT", markerColumn)} ELSE false END AS "aclMatched"
      FROM pg_catalog.pg_attribute a JOIN pg_catalog.pg_class c ON c.oid = a.attrelid
      JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
      WHERE ${userSchema} AND c.relkind NOT IN ('i','I') AND a.attnum > 0 AND NOT a.attisdropped` },
    { stage: "集群身份函数权限", sql: `SELECT r.rolname::text AS owner, p.prosecdef AS "securityDefiner",
      pg_catalog.has_function_privilege(${who}, p.oid, 'EXECUTE') AS execute,
      pg_catalog.has_function_privilege(${who}, p.oid, 'EXECUTE WITH GRANT OPTION') AS grantable,
      ${aclSql("p.proacl", "f", "p.proowner", "EXECUTE", "true")} AS "aclMatched"
      FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_roles r ON r.oid = p.proowner
      WHERE p.oid = 'pg_catalog.pg_control_system()'::pg_catalog.regprocedure` },
  ];
}

const ownerSecuritySql = `SELECT
  (SELECT count(*) FROM pg_catalog.pg_authid WHERE left(rolname, 3) <> 'pg_') = 2
    AND (SELECT count(*) FROM pg_catalog.pg_authid WHERE rolname IN ('${target.owner}','${target.inspector}') AND rolpassword IS NOT NULL) = 2 AS "fixedRolesWithPasswords",
  NOT EXISTS (SELECT 1 FROM pg_catalog.pg_default_acl) AS "noDefaultAcl",
  NOT EXISTS (SELECT 1 FROM pg_catalog.pg_db_role_setting) AS "noRoleSettings",
  NOT EXISTS (SELECT 1 FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace WHERE ${userSchema}) AS "noUserRoutines",
  NOT EXISTS (SELECT 1 FROM pg_catalog.pg_trigger t JOIN pg_catalog.pg_class c ON c.oid = t.tgrelid JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace WHERE ${userSchema} AND NOT t.tgisinternal) AS "noUserTriggers",
  NOT EXISTS (SELECT 1 FROM pg_catalog.pg_policy) AS "noPolicies",
  NOT EXISTS (SELECT 1 FROM pg_catalog.pg_event_trigger) AS "noEventTriggers",
  NOT EXISTS (SELECT 1 FROM pg_catalog.pg_foreign_data_wrapper) AND NOT EXISTS (SELECT 1 FROM pg_catalog.pg_foreign_server) AS "noForeignObjects",
  NOT EXISTS (SELECT 1 FROM pg_catalog.pg_publication) AND NOT EXISTS (SELECT 1 FROM pg_catalog.pg_subscription) AS "noReplicationObjects",
  (SELECT count(*) FROM pg_catalog.pg_extension) = 1 AND EXISTS (SELECT 1 FROM pg_catalog.pg_extension WHERE extname = 'plpgsql') AS "fixedExtension",
  NOT EXISTS (SELECT 1 FROM pg_catalog.pg_attribute a JOIN pg_catalog.pg_class c ON c.oid = a.attrelid JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace WHERE ${userSchema} AND c.relkind = 'r' AND a.attnum > 0 AND a.attisdropped) AS "noDroppedColumns"`;

function exactRows(rows, expected, message) {
  requireMatch(Array.isArray(rows) && rows.length === expected.length && expected.every((item) => rows.filter((row) => isDeepStrictEqual(row, item)).length === 1), message);
}

function columnRows(rows) {
  const expected = Object.entries(businessColumns).flatMap(([table, names]) => names.split(" ").map((name) => ({ schema: "public", table, name, select: false, extraPrivilege: false, aclMatched: true })));
  const markerRows = rows.filter((row) => row?.schema === "prisma_contract" && row.table === "marker");
  requireMatch(expected.length === 85 && markerRows.length >= 2 && markerRows.length <= 1600 && markerRows.every((row) =>
    typeof row.name === "string" && row.name.length > 0 && row.name.length <= 63 && isDeepStrictEqual(row, {
      schema: "prisma_contract", table: "marker", name: row.name,
      select: ["space", "core_hash"].includes(row.name), extraPrivilege: false, aclMatched: true,
    })) && new Set(markerRows.map((row) => row.name)).size === markerRows.length &&
    ["space", "core_hash"].every((name) => markerRows.some((row) => row.name === name)),
    "可信采集标记列权限或物理目录不一致");
  exactRows(rows, [...expected, ...markerRows], "可信采集十二表物理列或有效列权限不一致");
}

/** @param {string} a 左侧文本。 @param {string} b 右侧文本。 */
function compareText(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}

function canonicalRows(rows) {
  return rows.map((row) => JSON.stringify(Object.fromEntries(Object.keys(row).sort(compareText).map((key) => [key, row[key]])))).sort(compareText);
}

/** @param {(sql: string, stage: string) => Promise<Record<string, unknown>[]>} read 当前已验证只读事务中的固定查询端口。 */
export async function readGatewayTrustDbCatalog(read, role) {
  requireMatch([target.owner, target.inspector].includes(role), "可信采集目录查询身份无效");
  const queries = catalogQueries(role);
  const rows = [];
  for (const { sql, stage } of queries) {
    const result = await read(sql, stage);
    requireMatch(Array.isArray(result) && result.length <= 1685, "可信采集目录证据数量或结构无效");
    rows.push(structuredClone(result));
  }
  const [databases, schemas, relations, columns, routines] = rows;
  exactRows(databases, [target.database, "postgres", "template0", "template1"].map((name) => ({ name, owner: target.owner, aclMatched: true })), "可信采集数据库直接授权不一致");
  const publicSchema = schemas.find((row) => row?.name === "public");
  requireMatch(typeof publicSchema?.owner === "string" && [target.owner, "pg_database_owner"].includes(publicSchema.owner), "可信采集用户 Schema 所有权不一致");
  exactRows(schemas, [
    { name: "public", owner: publicSchema.owner, usage: true, extraPrivilege: false, aclMatched: true },
    { name: "prisma_contract", owner: target.owner, usage: true, extraPrivilege: false, aclMatched: true },
  ], "可信采集用户 Schema 或有效权限不一致");
  exactRows(relations, [...Object.keys(businessColumns).map((name) => ({ schema: "public", name })), { schema: "prisma_contract", name: "marker" }].map((item) => ({ ...item, kind: "r", owner: target.owner, rls: false, forceRls: false, access: false, aclMatched: true })), "可信采集业务关系目录或表权限不一致");
  columnRows(columns);
  exactRows(routines, [{ owner: target.owner, securityDefiner: false, execute: true, grantable: false, aclMatched: true }], "可信采集集群身份函数权限不一致");
  let baselineQueries;
  try {
    baselineQueries = loadGatewayTrustBaselineQueries();
  } catch {
    throw new GatewayTrustCatalogError("可信采集固定基准源读取或内容核验失败");
  }
  for (const { sql, stage, expected } of baselineQueries) {
    const result = await read(sql, stage);
    exactRows(result, expected, "可信采集目录不一致：" + stage);
    rows.push(structuredClone(result));
  }
  // 复制并规范化全部已核验目录证据，保留有序列及精确注释，避免驱动复用行对象影响后置比较。
  const fingerprint = createHash("sha256").update(JSON.stringify(rows.map(canonicalRows))).digest("hex");
  if (role === target.owner) {
    exactRows(await read(ownerSecuritySql, "安装身份目录防漂移"), [{
      fixedRolesWithPasswords: true, noDefaultAcl: true, noRoleSettings: true,
      noUserRoutines: true, noUserTriggers: true, noPolicies: true, noEventTriggers: true,
      noForeignObjects: true, noReplicationObjects: true, fixedExtension: true, noDroppedColumns: true,
    }], "可信采集安装身份发现未批准角色或目录对象");
  }
  return fingerprint;
}
