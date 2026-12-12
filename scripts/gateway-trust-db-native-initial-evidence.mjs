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

// 仅选定初始目录条件；版本与原始 ACL 保留为两次观察值，不自行宣告完整基准。
const extensionSql = `SELECT e.extname::text AS name, n.nspname::text AS schema,
  e.extowner = 10 AS "ownerMatched", e.extversion::text AS version
FROM pg_catalog.pg_extension e JOIN pg_catalog.pg_namespace n ON n.oid = e.extnamespace`;

const databaseAclSql = `SELECT d.datname::text AS name, d.datdba = 10 AS "ownerMatched",
  d.datacl::text AS "rawAcl",
  NOT EXISTS (SELECT 1 FROM pg_catalog.aclexplode(COALESCE(d.datacl, pg_catalog.acldefault('d', d.datdba))) g
    WHERE NOT (g.grantor = d.datdba AND NOT g.is_grantable AND
      ((g.grantee = d.datdba AND g.privilege_type IN ('CREATE','CONNECT','TEMPORARY')) OR
        (g.grantee = 0 AND g.privilege_type IN ('CONNECT','TEMPORARY'))))) AS "selectedAclMatched"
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

/** @param {unknown} value 待核验的行。 @param {string} stage 固定脱敏阶段。 */
function object(value, stage) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) throw new Error("可信采集初始原生证据不一致：" + stage);
  return Object.fromEntries(Object.entries(value));
}

/** @param {unknown} value 有界实际观察文本。 @param {number} maximum 字符数上限。 */
function text(value, maximum) {
  return typeof value === "string" && value.length > 0 && value.length <= maximum && !/[\u0000-\u001f\u007f]/u.test(value);
}

/**
 * 只读候选目录补充：实际初始版本和四库原始 ACL 需另行固定，不能以数据库自报值作授权。
 * 原始 ACL 与输出设置仅在本次事务内部比较，成功报告不回显这些值。
 * @param {(sql: string, stage: string, length: number) => Promise<unknown[]>} read 同一驱动内部固定读取端口。
 */
export async function readGatewayTrustNativeInitialEvidence(read) {
  const extension = object((await read(queries[0].sql, queries[0].stage, 1))[0], queries[0].stage);
  const version = extension.version;
  requireMatch(text(version, 64) && isDeepStrictEqual(extension, {
    name: "plpgsql", schema: "pg_catalog", ownerMatched: true, version,
  }), queries[0].stage);

  const databases = await read(queries[1].sql, queries[1].stage, 4);
  const databaseAcls = [target.database, "postgres", "template0", "template1"].map((name) => {
    const matches = databases.map((row) => object(row, queries[1].stage)).filter((row) => row.name === name);
    requireMatch(matches.length === 1, queries[1].stage);
    const item = matches[0];
    const rawAcl = item.rawAcl;
    // NULL、显式空数组及其他显式 ACL 保持区别；绝不以默认展开值代替原始值。
    requireMatch((rawAcl === null || (typeof rawAcl === "string" && text(rawAcl, 4096) &&
      rawAcl.startsWith("{") && rawAcl.endsWith("}"))) && isDeepStrictEqual(item, {
      name, ownerMatched: true, rawAcl, selectedAclMatched: true,
    }), queries[1].stage);
    return { name, rawAcl };
  });

  const members = await read(queries[2].sql, queries[2].stage, gatewayTrustMemberships.length);
  requireMatch(gatewayTrustMemberships.every((expected) =>
    members.filter((row) => isDeepStrictEqual(row, expected)).length === 1), queries[2].stage);
  requireMatch(isDeepStrictEqual(await read(queries[3].sql, queries[3].stage, 1),
    [{ systemAclMatched: true }]), queries[3].stage);

  const settings = object((await read(queries[4].sql, queries[4].stage, 1))[0], queries[4].stage);
  const { dateStyle, intervalStyle, byteaOutput, lcMonetary } = settings;
  requireMatch(typeof dateStyle === "string" && /^ISO, (MDY|DMY|YMD)$/u.test(dateStyle) &&
    typeof intervalStyle === "string" && ["postgres", "postgres_verbose", "sql_standard", "iso_8601"].includes(intervalStyle) &&
    typeof byteaOutput === "string" && ["hex", "escape"].includes(byteaOutput) && text(lcMonetary, 128) &&
    isDeepStrictEqual(settings, { timeZone: "UTC", dateStyle, intervalStyle, byteaOutput, lcMonetary }), queries[4].stage);
  return { version, databaseAcls, settings: { timeZone: "UTC", dateStyle, intervalStyle, byteaOutput, lcMonetary } };
}
