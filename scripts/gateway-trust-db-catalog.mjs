import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { gatewayTrustDbTarget as target } from "./gateway-trust-db-host.mjs";
import { gatewayTrustMarkerColumnNames, loadGatewayTrustBaselineQueries } from "./gateway-trust-db-baseline.mjs";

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

// pg_shdepend 是全集群共享目录；先分类全部检查角色依赖，不按当前库预过滤。
const dependencySql = `SELECT d.deptype::text AS kind,
  CASE
    WHEN d.dbid = 0 AND d.classid = 'pg_catalog.pg_database'::regclass AND d.objsubid = 0
      AND d.objid = (SELECT oid FROM pg_catalog.pg_database WHERE datname = '${target.database}') THEN 'database'
    WHEN d.dbid = (SELECT oid FROM pg_catalog.pg_database WHERE datname = current_database()) THEN
      CASE
        WHEN d.classid = 'pg_catalog.pg_namespace'::regclass AND d.objsubid = 0
          AND d.objid = 'public'::regnamespace THEN 'public-schema'
        WHEN d.classid = 'pg_catalog.pg_namespace'::regclass AND d.objsubid = 0
          AND d.objid = 'prisma_contract'::regnamespace THEN 'marker-schema'
        WHEN d.classid = 'pg_catalog.pg_class'::regclass AND d.objid = 'prisma_contract.marker'::regclass
          AND d.objsubid = (SELECT a.attnum FROM pg_catalog.pg_attribute a
            WHERE a.attrelid = d.objid AND a.attname = 'space' AND NOT a.attisdropped) THEN 'marker-space'
        WHEN d.classid = 'pg_catalog.pg_class'::regclass AND d.objid = 'prisma_contract.marker'::regclass
          AND d.objsubid = (SELECT a.attnum FROM pg_catalog.pg_attribute a
            WHERE a.attrelid = d.objid AND a.attname = 'core_hash' AND NOT a.attisdropped) THEN 'marker-hash'
        WHEN d.classid = 'pg_catalog.pg_proc'::regclass AND d.objsubid = 0
          AND d.objid = 'pg_catalog.pg_control_system()'::regprocedure THEN 'cluster-function'
        ELSE 'unexpected'
      END
    ELSE 'unexpected'
  END AS object
FROM pg_catalog.pg_shdepend d
WHERE d.refclassid = 'pg_catalog.pg_authid'::regclass AND d.refobjid = ${inspectorOid}`;

// 固定 PG19 初始化成员关系：安装身份只作为三项预定义监控角色的授权者。
const membershipSql = `SELECT r.rolname::text AS role, m.rolname::text AS member, g.rolname::text AS grantor,
  a.admin_option AS admin, a.inherit_option AS inherit, a.set_option AS "setRole"
FROM pg_catalog.pg_auth_members a
LEFT JOIN pg_catalog.pg_roles r ON r.oid = a.roleid
LEFT JOIN pg_catalog.pg_roles m ON m.oid = a.member
LEFT JOIN pg_catalog.pg_roles g ON g.oid = a.grantor`;
const expectedDependencies = ["database", "public-schema", "marker-schema", "marker-space", "marker-hash", "cluster-function"]
  .map((object) => ({ kind: "a", object }));
const expectedMemberships = ["pg_read_all_settings", "pg_read_all_stats", "pg_stat_scan_tables"]
  .map((role) => ({ role, member: "pg_monitor", grantor: target.owner, admin: false, inherit: true, setRole: true }));

// 当前库系统对象 ACL 与 initdb/扩展初始 ACL 比较；控制函数的唯一额外授权由单独查询核验。
const systemAclSql = `SELECT NOT EXISTS (
  WITH system_objects AS (
    SELECT 'pg_catalog.pg_namespace'::regclass AS classid, n.oid AS objid, 0 AS subid,
      'n'::"char" AS kind, n.nspowner AS owner, n.nspacl AS acl
    FROM pg_catalog.pg_namespace n WHERE n.nspname IN ('pg_catalog','pg_toast','information_schema')
    UNION ALL
    SELECT 'pg_catalog.pg_class'::regclass, c.oid, 0,
      CASE WHEN c.relkind = 'S' THEN 's'::"char" ELSE 'r'::"char" END, c.relowner, c.relacl
    FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname IN ('pg_catalog','pg_toast','information_schema') AND c.relkind IN ('r','p','v','m','f','S','t')
    UNION ALL
    SELECT 'pg_catalog.pg_class'::regclass, c.oid, a.attnum::int, 'c'::"char", c.relowner, a.attacl
    FROM pg_catalog.pg_attribute a JOIN pg_catalog.pg_class c ON c.oid = a.attrelid
    JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname IN ('pg_catalog','pg_toast','information_schema') AND c.relkind IN ('r','p','v','m','f','t')
      AND a.attnum <> 0 AND NOT a.attisdropped
    UNION ALL
    SELECT 'pg_catalog.pg_proc'::regclass, p.oid, 0, 'f'::"char", p.proowner, p.proacl
    FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname IN ('pg_catalog','pg_toast','information_schema')
      AND p.oid <> 'pg_catalog.pg_control_system()'::regprocedure
    UNION ALL
    SELECT 'pg_catalog.pg_type'::regclass, t.oid, 0, 'T'::"char", t.typowner, t.typacl
    FROM pg_catalog.pg_type t JOIN pg_catalog.pg_namespace n ON n.oid = t.typnamespace
    WHERE n.nspname IN ('pg_catalog','pg_toast','information_schema')
    UNION ALL
    SELECT 'pg_catalog.pg_language'::regclass, l.oid, 0, 'l'::"char", l.lanowner, l.lanacl
    FROM pg_catalog.pg_language l
  )
  SELECT 1 FROM system_objects o
  LEFT JOIN pg_catalog.pg_init_privs i ON i.classoid = o.classid AND i.objoid = o.objid AND i.objsubid = o.subid
  CROSS JOIN LATERAL (SELECT pg_catalog.acldefault(o.kind, o.owner) AS acl) f
  WHERE EXISTS (
    SELECT * FROM pg_catalog.aclexplode(COALESCE(o.acl, f.acl))
    EXCEPT ALL
    SELECT * FROM pg_catalog.aclexplode(COALESCE(i.initprivs, f.acl))
  ) OR EXISTS (
    SELECT * FROM pg_catalog.aclexplode(COALESCE(i.initprivs, f.acl))
    EXCEPT ALL
    SELECT * FROM pg_catalog.aclexplode(COALESCE(o.acl, f.acl))
  )
) AS "systemAclMatched"`;

const ownerSecuritySql = `SELECT
  (SELECT count(*) FROM pg_catalog.pg_authid WHERE left(rolname, 3) <> 'pg_') = 2
    AND (SELECT count(*) FROM pg_catalog.pg_authid WHERE rolname IN ('${target.owner}','${target.inspector}') AND rolpassword IS NOT NULL) = 2 AS "fixedRolesWithPasswords",
  EXISTS (SELECT 1 FROM pg_catalog.pg_roles r WHERE r.oid = 10 AND r.rolname = '${target.owner}' AND r.rolsuper) AS "bootstrapOwner",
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

// 仅安装身份读取十二表是否存在行，绝不返回业务行或扩大检查身份授权。
const emptyDataSql = Object.keys(businessColumns).map((name) =>
  `SELECT '${name}'::text AS name, NOT EXISTS (SELECT 1 FROM ONLY public."${name}") AS "empty"`
).join("\nUNION ALL\n");

/** 供固定 psql 传输构造内部精确白名单，不接受操作者 SQL。 */
export function listGatewayTrustCatalogSql(role) {
  requireMatch([target.owner, target.inspector].includes(role), "可信采集目录查询身份无效");
  return [
    ...catalogQueries(role).map((query) => query.sql),
    ...loadGatewayTrustBaselineQueries().map((query) => query.sql),
    membershipSql, dependencySql,
    ...(role === target.owner ? [ownerSecuritySql, systemAclSql, emptyDataSql] : []),
  ];
}

function exactRows(rows, expected, message) {
  requireMatch(Array.isArray(rows) && rows.length === expected.length && expected.every((item) => rows.filter((row) => isDeepStrictEqual(row, item)).length === 1), message);
}

function columnRows(rows) {
  const expected = Object.entries(businessColumns).flatMap(([table, names]) => names.split(" ").map((name) => ({ schema: "public", table, name, select: false, extraPrivilege: false, aclMatched: true })));
  const markerRows = gatewayTrustMarkerColumnNames.map((name) => ({
    schema: "prisma_contract", table: "marker", name,
    select: ["space", "core_hash"].includes(name), extraPrivilege: false, aclMatched: true,
  }));
  requireMatch(expected.length === 85 && markerRows.length === 9, "可信采集固定物理清单无效");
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
  for (const { sql, stage, expected } of [
    { sql: membershipSql, stage: "全集群角色成员关系", expected: expectedMemberships },
    { sql: dependencySql, stage: "检查身份共享依赖", expected: expectedDependencies },
  ]) {
    const result = await read(sql, stage);
    exactRows(result, expected, "可信采集目录不一致：" + stage);
    rows.push(structuredClone(result));
  }
  // 复制并规范化全部已核验目录证据，保留有序列及精确注释，避免驱动复用行对象影响后置比较。
  const fingerprint = createHash("sha256").update(JSON.stringify(rows.map(canonicalRows))).digest("hex");
  if (role === target.owner) {
    exactRows(await read(ownerSecuritySql, "安装身份目录防漂移"), [{
      fixedRolesWithPasswords: true, bootstrapOwner: true, noDefaultAcl: true, noRoleSettings: true,
      noUserRoutines: true, noUserTriggers: true, noPolicies: true, noEventTriggers: true,
      noForeignObjects: true, noReplicationObjects: true, fixedExtension: true, noDroppedColumns: true,
    }], "可信采集安装身份发现未批准角色或目录对象");
    exactRows(await read(systemAclSql, "当前库选定系统对象初始授权"), [{ systemAclMatched: true }], "可信采集当前库系统对象授权漂移");
    exactRows(await read(emptyDataSql, "十二表空数据检查"), Object.keys(businessColumns).map((name) => ({ name, empty: true })), "可信采集十二表存在业务数据或空数据证据不一致");
  }
  return fingerprint;
}
