import { isDeepStrictEqual } from "node:util";

const names = ["postgres", "template0", "template1"];
const ownerAcl = "{adui_scada=CTc/adui_scada}";
const templateAcl = "{=c/adui_scada,adui_scada=CTc/adui_scada}";

function requireMatch(condition, message) {
  if (!condition) throw new Error(message);
}

// 只接受已经实测的三个 ACL 差异，不把其他目录漂移解释为默认授权。
export function buildInitialAclRepair(source, target, cluster) {
  requireMatch(
    Array.isArray(source) &&
      Array.isArray(target) &&
      source.length === names.length &&
      target.length === names.length &&
      names.every((name, index) => {
        const left = source[index];
        const right = target[index];
        return (
          Array.isArray(left) &&
          Array.isArray(right) &&
          left.length === 14 &&
          right.length === 14 &&
          left[0] === name &&
          left[1] === "adui_scada" &&
          isDeepStrictEqual(left.slice(0, 13), right.slice(0, 13)) &&
          left[13] === ownerAcl &&
          right[13] === (index === 0 ? null : templateAcl)
        );
      }) &&
      typeof cluster === "string" &&
      /^[1-9][0-9]{0,19}$/u.test(cluster),
    "初始目录不是已确认的默认 ACL 差异，禁止续作",
  );
  // 同一事务内确认连接身份及实际前后 ACL；调用方仍须核对宿主和完整目录。
  const guard = (after) => `DO $b4_acl$
BEGIN
  IF current_database() <> 'postgres' OR current_user <> 'adui_scada'
    OR session_user <> 'adui_scada' OR current_setting('server_version_num') <> '190000'
    OR current_setting('transaction_read_only') <> 'off'
    OR (SELECT system_identifier::text FROM pg_catalog.pg_control_system()) <> '${cluster}'
    OR EXISTS (SELECT 1 FROM pg_catalog.pg_stat_activity WHERE backend_type = 'client backend' AND pid <> pg_catalog.pg_backend_pid())
    OR NOT EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE oid = 10 AND rolname = 'adui_scada' AND rolsuper AND rolcanlogin)
    OR (SELECT count(*) FROM pg_catalog.pg_roles WHERE left(rolname, 3) <> 'pg_') <> 1
    OR (SELECT count(*) FROM pg_catalog.pg_database) <> 3
    OR (SELECT count(*) FROM pg_catalog.pg_tablespace) <> 2
    OR (SELECT count(*) FROM pg_catalog.pg_database WHERE datname IN ('postgres','template0','template1') AND datdba = 10 AND datacl::text IS NOT DISTINCT FROM CASE WHEN datname = 'postgres' THEN ${after ? "'" + ownerAcl + "'" : "NULL"} ELSE '${after ? ownerAcl : templateAcl}' END) <> 3
  THEN RAISE EXCEPTION '新目标初始权限事务门禁不一致'; END IF;
END;
$b4_acl$;`;
  return [
    "SET LOCAL search_path TO pg_catalog;",
    guard(false),
    'REVOKE CONNECT, TEMPORARY ON DATABASE "postgres" FROM PUBLIC RESTRICT;',
    'REVOKE CONNECT ON DATABASE "template0", "template1" FROM PUBLIC RESTRICT;',
    guard(true),
    "",
  ].join("\n");
}
