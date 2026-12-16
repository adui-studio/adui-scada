import { isDeepStrictEqual } from "node:util";

// 固定 REL_19_0 源码名册，见 ADR-0080 §11.8.76；不是实际镜像验收。
// 函数列为 OID、名称、输入类型 OID、附加授权角色；关系列为名称、类别、PUBLIC。
const procedureRoster = `764|lo_import|25|
767|lo_import|25 26|
765|lo_export|26 25|
6230|pg_stat_have_stats|25 26 20|
2274|pg_stat_reset||
3775|pg_stat_reset_shared|25|
3776|pg_stat_reset_single_table_counters|26|
3777|pg_stat_reset_single_function_counters|26|
6387|pg_stat_reset_backend_stats|23|
2307|pg_stat_reset_slru|25|
6170|pg_stat_reset_replication_slot|25|
6232|pg_stat_reset_subscription_stats|26|
3329|pg_show_all_file_settings||
3401|pg_hba_file_rules||
6250|pg_ident_file_mappings||
2172|pg_backup_start|25 16|
2739|pg_backup_stop|16|
3436|pg_promote|16 23|
2848|pg_switch_wal||
6305|pg_log_standby_snapshot||
3098|pg_create_restore_point|25|
3071|pg_wal_replay_pause||
3072|pg_wal_replay_resume||
2621|pg_reload_conf||
2622|pg_rotate_logfile||
3800|pg_current_logfile||3373
3801|pg_current_logfile|25|3373
2623|pg_stat_file|25|
3307|pg_stat_file|25 16|
2624|pg_read_file|25 20 20|
3293|pg_read_file|25 20 20 16|
3826|pg_read_file|25|
6208|pg_read_file|25 16|
3827|pg_read_binary_file|25 20 20|
3295|pg_read_binary_file|25 20 20 16|
3828|pg_read_binary_file|25|
6209|pg_read_binary_file|25 16|
2625|pg_ls_dir|25|
3297|pg_ls_dir|25 16 16|
5052|pg_get_shmem_allocations||3375
4100|pg_get_shmem_allocations_numa||3375
6508|pg_get_dsm_registry_allocations||3375
2282|pg_get_backend_memory_contexts||3375
4543|pg_log_backend_memory_contexts|23|
6003|pg_replication_origin_create|25|
6004|pg_replication_origin_drop|25|
6005|pg_replication_origin_oid|25|
6006|pg_replication_origin_session_setup|25 23|
6007|pg_replication_origin_session_reset||
6008|pg_replication_origin_session_is_setup||
6009|pg_replication_origin_session_progress|16|
6010|pg_replication_origin_xact_setup|3220 1184|
6011|pg_replication_origin_xact_reset||
6012|pg_replication_origin_advance|25 3220|
6013|pg_replication_origin_progress|25 16|
6014|pg_show_replication_origin_status||
3400|pg_config||
3353|pg_ls_logdir||3373
3354|pg_ls_waldir||3373
6400|pg_ls_summariesdir||3373
5031|pg_ls_archive_statusdir||3373
5029|pg_ls_tmpdir||3373
5030|pg_ls_tmpdir|26|3373
6270|pg_ls_logicalsnapdir||3373
6271|pg_ls_logicalmapdir||3373
6272|pg_ls_replslotdir|25|3373
6399|pg_get_aios||3375`;
const relationRoster = `information_schema_catalog_name|v|0
applicable_roles|v|0
administrable_role_authorizations|v|0
attributes|v|0
character_sets|v|0
check_constraint_routine_usage|v|0
check_constraints|v|0
collations|v|0
collation_character_set_applicability|v|0
column_column_usage|v|0
column_domain_usage|v|0
column_privileges|v|0
column_udt_usage|v|0
columns|v|0
constraint_column_usage|v|0
constraint_table_usage|v|0
domain_constraints|v|0
domain_udt_usage|v|0
domains|v|0
enabled_roles|v|0
key_column_usage|v|0
parameters|v|0
referential_constraints|v|0
role_column_grants|v|0
routine_column_usage|v|0
routine_privileges|v|0
role_routine_grants|v|0
routine_routine_usage|v|0
routine_sequence_usage|v|0
routine_table_usage|v|0
routines|v|0
schemata|v|0
sequences|v|0
sql_features|r|0
sql_implementation_info|r|0
sql_parts|r|
sql_sizing|r|0
table_constraints|v|0
table_privileges|v|0
role_table_grants|v|0
tables|v|0
transforms|v|
triggered_update_columns|v|0
triggers|v|0
udt_privileges|v|0
role_udt_grants|v|0
usage_privileges|v|0
role_usage_grants|v|0
user_defined_types|v|0
view_column_usage|v|0
view_routine_usage|v|0
view_table_usage|v|0
views|v|0
data_type_privileges|v|0
element_types|v|0
_pg_foreign_table_columns|v|
column_options|v|0
_pg_foreign_data_wrappers|v|
foreign_data_wrapper_options|v|0
foreign_data_wrappers|v|0
_pg_foreign_servers|v|
foreign_server_options|v|0
foreign_servers|v|0
_pg_foreign_tables|v|
foreign_table_options|v|0
foreign_tables|v|0
_pg_user_mappings|v|
user_mapping_options|v|0
user_mappings|v|0`;
const procedureOids = procedureRoster
  .split("\n")
  .map((row) => row.split("|")[0])
  .concat("3441")
  .join(", ");

// 未选中对象继续执行原双向比较；安装后控制函数保留原专用核验。
/** @param {boolean} baseline 安装后阶段。 */
const systemAclSql = (
  baseline,
) => `SELECT evidence."systemAclMatched", evidence."independentAcl" FROM (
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
  ), selected_objects AS (
    SELECT 'pg_catalog.pg_namespace'::regclass AS classid, n.oid AS objid, 0 AS subid,
      'n'::"char" AS aclkind, n.nspowner AS owner, n.nspacl AS acl,
      n.nspname::text AS schema, n.nspname::text AS name, 'schema'::text AS kind, NULL::text AS oid, NULL::text AS args
    FROM pg_catalog.pg_namespace n WHERE n.nspname = 'information_schema'
    UNION ALL
    SELECT 'pg_catalog.pg_class'::regclass, c.oid, 0,
      CASE WHEN c.relkind = 'S' THEN 's'::"char" ELSE 'r'::"char" END, c.relowner, c.relacl,
      n.nspname::text, c.relname::text, c.relkind::text, NULL::text, NULL::text
    FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'information_schema' AND c.relkind IN ('r','p','v','m','f','S','t')
    UNION ALL
    SELECT 'pg_catalog.pg_proc'::regclass, p.oid, 0, 'f'::"char", p.proowner, p.proacl,
      n.nspname::text, p.proname::text, p.prokind::text, p.oid::text, p.proargtypes::text
    FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'pg_catalog'
      AND (p.oid IN (${procedureOids}) OR p.proacl IS NOT NULL OR EXISTS (
        SELECT 1 FROM pg_catalog.pg_init_privs i
        WHERE i.classoid = 'pg_catalog.pg_proc'::regclass AND i.objoid = p.oid
      ))${baseline ? "\n      AND p.oid <> 'pg_catalog.pg_control_system()'::regprocedure" : ""}
  )
  SELECT NOT EXISTS (
    SELECT 1 FROM system_objects o
    LEFT JOIN pg_catalog.pg_init_privs i ON i.classoid = o.classid AND i.objoid = o.objid AND i.objsubid = o.subid
    CROSS JOIN LATERAL (SELECT pg_catalog.acldefault(o.kind, o.owner) AS acl) f
    WHERE NOT EXISTS (
      SELECT 1 FROM selected_objects s WHERE s.classid = o.classid AND s.objid = o.objid AND s.subid = o.subid
    ) AND (EXISTS (
      SELECT * FROM pg_catalog.aclexplode(COALESCE(o.acl, f.acl))
      EXCEPT ALL
      SELECT * FROM pg_catalog.aclexplode(COALESCE(i.initprivs, f.acl))
    ) OR EXISTS (
      SELECT * FROM pg_catalog.aclexplode(COALESCE(i.initprivs, f.acl))
      EXCEPT ALL
      SELECT * FROM pg_catalog.aclexplode(COALESCE(o.acl, f.acl))
    ))
  ) AS "systemAclMatched",
  (SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'schema', o.schema, 'name', o.name, 'kind', o.kind, 'oid', o.oid, 'args', o.args,
    'owner', o.owner::text, 'rawAclNull', o.acl IS NULL,
    'grants', COALESCE((SELECT jsonb_agg(jsonb_build_array(g.grantor::text, g.grantee::text, g.privilege_type, g.is_grantable))
      FROM pg_catalog.aclexplode(COALESCE(o.acl, pg_catalog.acldefault(o.aclkind, o.owner))) g), '[]'::jsonb),
    'initial', COALESCE((SELECT jsonb_agg(jsonb_build_array(i.objsubid, i.privtype::text,
      COALESCE((SELECT jsonb_agg(jsonb_build_array(g.grantor::text, g.grantee::text, g.privilege_type, g.is_grantable))
        FROM pg_catalog.aclexplode(i.initprivs) g), '[]'::jsonb)))
      FROM pg_catalog.pg_init_privs i WHERE i.classoid = o.classid AND i.objoid = o.objid), '[]'::jsonb)
  )), '[]'::jsonb)::text FROM selected_objects o) AS "independentAcl"
) evidence`;

export const gatewayTrustBaselineSystemAclSql = systemAclSql(true);
export const gatewayTrustInitialSystemAclSql = systemAclSql(false);

/** @typedef {[string, string, string, boolean]} Grant 直接授权四元组。 */
/** @typedef {{schema: string, name: string, kind: string, oid: string|null, args: string|null, owner: string, rawAclNull: boolean, grants: Grant[], initial: [number, string, Grant[]][]}} ExpectedAcl 固定候选对象。 */

/** @param {string} grantee 授权角色 OID。 @param {string} privilege 权限。 @returns {Grant} 固定授权。 */
function grant(grantee, privilege) {
  return ["10", grantee, privilege, false];
}

/** @param {boolean} baseline 安装后阶段。 @returns {ExpectedAcl[]} 每次重新构造的独立名册。 */
export function listGatewayTrustExpectedSystemAcl(baseline) {
  /** @type {ExpectedAcl[]} 固定候选名册。 */
  const result = procedureRoster.split("\n").map((line) => {
    const [oid, name, args, extra] = line.split("|");
    const grants = [grant("10", "EXECUTE")];
    if (extra) grants.push(grant(extra, "EXECUTE"));
    return {
      schema: "pg_catalog",
      name,
      kind: "f",
      oid,
      args,
      owner: "10",
      rawAclNull: false,
      grants,
      initial: [[0, "i", structuredClone(grants)]],
    };
  });
  if (!baseline)
    result.push({
      schema: "pg_catalog",
      name: "pg_control_system",
      kind: "f",
      oid: "3441",
      args: "",
      owner: "10",
      rawAclNull: true,
      grants: [grant("10", "EXECUTE"), grant("0", "EXECUTE")],
      initial: [],
    });
  result.push({
    schema: "information_schema",
    name: "information_schema",
    kind: "schema",
    oid: null,
    args: null,
    owner: "10",
    rawAclNull: false,
    grants: [grant("10", "CREATE"), grant("10", "USAGE"), grant("0", "USAGE")],
    initial: [],
  });
  for (const line of relationRoster.split("\n")) {
    const [name, kind, publicSelect] = line.split("|");
    const grants = [
      "INSERT",
      "SELECT",
      "UPDATE",
      "DELETE",
      "TRUNCATE",
      "REFERENCES",
      "TRIGGER",
      "MAINTAIN",
    ].map((privilege) => grant("10", privilege));
    if (publicSelect === "0") grants.push(grant("0", "SELECT"));
    result.push({
      schema: "information_schema",
      name,
      kind,
      oid: null,
      args: null,
      owner: "10",
      rawAclNull: publicSelect !== "0",
      grants,
      initial: [],
    });
  }
  return result;
}

/** @param {unknown} value 待检查对象。 @returns {value is Record<string, unknown>} 对象结构。 */
function record(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** @param {unknown} actual 受检集合。 @param {unknown[]} expected 固定集合。 */
function sameSet(actual, expected) {
  return (
    Array.isArray(actual) &&
    actual.length === expected.length &&
    expected.every((entry) => actual.filter((item) => isDeepStrictEqual(item, entry)).length === 1)
  );
}

/** @param {unknown} actual 受检对象。 @param {ExpectedAcl} expected 独立预期。 */
function sameObject(actual, expected) {
  if (!record(actual)) return false;
  const { grants, initial, ...identity } = actual;
  const { grants: expectedGrants, initial: expectedInitial, ...expectedIdentity } = expected;
  if (
    !isDeepStrictEqual(identity, expectedIdentity) ||
    !sameSet(grants, expectedGrants) ||
    !Array.isArray(initial) ||
    initial.length !== expectedInitial.length
  )
    return false;
  if (expectedInitial.length === 0) return true;
  const entry = initial[0];
  return (
    Array.isArray(entry) &&
    entry.length === 3 &&
    entry[0] === 0 &&
    entry[1] === "i" &&
    sameSet(entry[2], expectedInitial[0][2])
  );
}

/**
 * 只接受固定阶段的完整 ACL 名册，不返回原始目录或签发数据库准入。
 * @param {unknown} rows 单行只读目录观察。
 * @param {boolean} baseline 安装后阶段。
 */
export function matchGatewayTrustSystemAcl(rows, baseline) {
  if (!Array.isArray(rows) || rows.length !== 1 || !record(rows[0])) return false;
  const row = rows[0];
  if (
    typeof row.independentAcl !== "string" ||
    row.independentAcl.length > 256 * 1024 ||
    !isDeepStrictEqual(row, { systemAclMatched: true, independentAcl: row.independentAcl })
  )
    return false;
  /** @type {unknown} 未信任目录。 */
  let actual;
  try {
    actual = JSON.parse(row.independentAcl);
  } catch {
    return false;
  }
  const expected = listGatewayTrustExpectedSystemAcl(baseline);
  return (
    Array.isArray(actual) &&
    actual.length === expected.length &&
    expected.every((entry) => actual.filter((item) => sameObject(item, entry)).length === 1)
  );
}
