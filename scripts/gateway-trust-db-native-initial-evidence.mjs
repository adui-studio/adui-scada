import { isDeepStrictEqual } from "node:util";
import { gatewayTrustBootstrap as target } from "./gateway-trust-db-bootstrap.mjs";

// 初始与安装后共用固定成员关系；不从受检数据库生成预期名册。
export const gatewayTrustMembershipSql = `SELECT r.rolname::text AS role, m.rolname::text AS member, g.rolname::text AS grantor,
  a.admin_option AS admin, a.inherit_option AS inherit, a.set_option AS "setRole"
FROM pg_catalog.pg_auth_members a
LEFT JOIN pg_catalog.pg_roles r ON r.oid = a.roleid
LEFT JOIN pg_catalog.pg_roles m ON m.oid = a.member
LEFT JOIN pg_catalog.pg_roles g ON g.oid = a.grantor`;
export const gatewayTrustMemberships = Object.freeze(["pg_read_all_settings", "pg_read_all_stats", "pg_stat_scan_tables"]
  .map((role) => Object.freeze({ role, member: "pg_monitor", grantor: target.owner, admin: false, inherit: true, setRole: true })));

// 安装后控制函数授权单独核查；初始阶段不得跳过该函数的初始 ACL。
/** @param {boolean} baseline 是否为安装后的固定基准阶段。 */
const systemAclSql = (baseline) => `SELECT NOT EXISTS (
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
    WHERE n.nspname IN ('pg_catalog','pg_toast','information_schema')${baseline ? "\n      AND p.oid <> 'pg_catalog.pg_control_system()'::regprocedure" : ""}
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

export const gatewayTrustBaselineSystemAclSql = systemAclSql(true);
export const gatewayTrustInitialSystemAclSql = systemAclSql(false);

// PostgreSQL REL_19_0 独立源码推导的候选条件，尚未证明实际镜像与该源码一致。
const extensionSql = `SELECT e.extname::text AS name, n.nspname::text AS schema,
  e.extowner = 10 AS "ownerMatched", e.extversion::text AS version
FROM pg_catalog.pg_extension e JOIN pg_catalog.pg_namespace n ON n.oid = e.extnamespace`;

// 展开全部 ACL，不按允许角色或权限过滤；文本 JSON 避免依赖驱动的 JSON 类型解码。
const databaseAclSql = `SELECT d.datname::text AS name, d.datdba = 10 AS "ownerMatched",
  d.datacl IS NULL AS "rawAclNull",
  COALESCE((SELECT jsonb_agg(jsonb_build_object(
    'grantor', g.grantor::text, 'grantee', g.grantee::text,
    'privilege', g.privilege_type, 'grantable', g.is_grantable))
    FROM pg_catalog.aclexplode(COALESCE(d.datacl, pg_catalog.acldefault('d', d.datdba))) g),
    '[]'::jsonb)::text AS "expandedAcl"
FROM pg_catalog.pg_database d`;

const outputSettingsSql = `SELECT current_setting('TimeZone') AS "timeZone",
  current_setting('DateStyle') AS "dateStyle", current_setting('IntervalStyle') AS "intervalStyle",
  current_setting('bytea_output') AS "byteaOutput", current_setting('lc_monetary') AS "lcMonetary"`;

const queries = Object.freeze([
  { sql: extensionSql, stage: "固定初始扩展" },
  { sql: databaseAclSql, stage: "初始四库直接授权" },
  { sql: gatewayTrustMembershipSql, stage: "初始角色成员关系" },
  { sql: gatewayTrustInitialSystemAclSql, stage: "初始选定系统对象授权" },
  { sql: outputSettingsSql, stage: "初始原生输出设置" },
]);

/** 返回内部固定只读 SQL 副本，不接收外部 SQL 或预期权限。 */
export function listGatewayTrustNativeInitialEvidenceSql() {
  return queries.map(({ sql }) => sql);
}

/** @param {unknown} condition 固定候选条件。 @param {string} stage 固定脱敏阶段。 */
function requireMatch(condition, stage) {
  if (!condition) throw new Error("可信采集初始原生证据不一致：" + stage);
}

/** @param {unknown} value 待核验的行。 @param {string} stage 固定脱敏阶段。 @returns {Record<string, unknown>} 独立行投影。 */
function object(value, stage) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) throw new Error("可信采集初始原生证据不一致：" + stage);
  return Object.fromEntries(Object.entries(value));
}

/** @param {unknown} value 有界实际观察文本。 @param {number} maximum 字符数上限。 @returns {value is string} 是否为合法观察文本。 */
function text(value, maximum) {
  if (typeof value !== "string" || value.length === 0 || value.length > maximum) return false;
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    if (code <= 31 || code === 127) return false;
  }
  return true;
}

/** @param {boolean} template 是否为模板数据库。 */
function expectedDatabaseAcl(template) {
  const owner = ["CREATE", "CONNECT", "TEMPORARY"].map((privilege) =>
    ({ grantor: "10", grantee: "10", privilege, grantable: false }));
  const publicPrivileges = (template ? ["CONNECT"] : ["CONNECT", "TEMPORARY"]).map((privilege) =>
    ({ grantor: "10", grantee: "0", privilege, grantable: false }));
  return [...owner, ...publicPrivileges];
}

/** @param {unknown} value 完整展开授权的文本投影。 @param {boolean} template 是否为模板数据库。 */
function databaseAclMatched(value, template) {
  if (!text(value, 4096)) return false;
  /** @type {unknown} 未信任的目录 JSON。 */
  let actual;
  try {
    actual = JSON.parse(value);
  } catch {
    return false;
  }
  const expected = expectedDatabaseAcl(template);
  return Array.isArray(actual) && actual.length === expected.length &&
    expected.every((entry) => actual.filter((row) => isDeepStrictEqual(row, entry)).length === 1);
}

/**
 * 只读候选目录补充：仅锁定独立源码已证实的初始权限及版本条件，不签发实际镜像或数据库基准。
 * 权限集合按语义比较，不依赖数组顺序；实际输出设置仅在同一事务内部比较。
 * @param {(sql: string, stage: string, length: number) => Promise<unknown[]>} read 同一驱动内部固定读取端口。
 */
export async function readGatewayTrustNativeInitialEvidence(read) {
  const extension = object((await read(queries[0].sql, queries[0].stage, 1))[0], queries[0].stage);
  requireMatch(isDeepStrictEqual(extension, {
    name: "plpgsql", schema: "pg_catalog", ownerMatched: true, version: "1.0",
  }), queries[0].stage);

  const databases = await read(queries[1].sql, queries[1].stage, 4);
  const databaseAcls = [target.database, "postgres", "template0", "template1"].map((name) => {
    const matches = databases.map((row) => object(row, queries[1].stage)).filter((row) => row.name === name);
    requireMatch(matches.length === 1, queries[1].stage);
    const item = matches[0];
    const template = name === "template0" || name === "template1";
    // 普通库要求原始 NULL；模板库要求显式 ACL。空数组不得回退到默认授权。
    requireMatch(isDeepStrictEqual(item, {
      name, ownerMatched: true, rawAclNull: !template, expandedAcl: item.expandedAcl,
    }) && databaseAclMatched(item.expandedAcl, template), queries[1].stage);
    return { name, rawAclNull: !template, expandedAclCount: template ? 4 : 5 };
  });

  const members = await read(queries[2].sql, queries[2].stage, gatewayTrustMemberships.length);
  requireMatch(gatewayTrustMemberships.every((expected) =>
    members.filter((row) => isDeepStrictEqual(row, expected)).length === 1), queries[2].stage);
  requireMatch(isDeepStrictEqual(await read(queries[3].sql, queries[3].stage, 1),
    [{ systemAclMatched: true }]), queries[3].stage);

  const settings = object((await read(queries[4].sql, queries[4].stage, 1))[0], queries[4].stage);
  const { dateStyle, intervalStyle, byteaOutput, lcMonetary } = settings;
  requireMatch(typeof dateStyle === "string" && /^ISO, (MDY|DMY|YMD)$/u.test(dateStyle) &&
    intervalStyle === "postgres" && byteaOutput === "hex" && text(lcMonetary, 128) &&
    isDeepStrictEqual(settings, { timeZone: "UTC", dateStyle, intervalStyle, byteaOutput, lcMonetary }), queries[4].stage);
  return { version: "1.0", databaseAcls, settings: { timeZone: "UTC", dateStyle, intervalStyle, byteaOutput, lcMonetary } };
}
