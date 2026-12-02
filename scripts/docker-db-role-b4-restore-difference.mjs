import { isDeepStrictEqual } from "node:util";

const knownRoles = new Set([
  "postgres",
  "adui_scada",
  "adui_scada_runtime",
  "adui_scada_keycloak_runtime",
  "adui_scada_lock_owner",
  "adui_scada_project_create_owner",
  "adui_scada_oidc_cleanup_owner",
  "pg_database_owner",
]);
const knownSchemas = new Set([
  "pg_catalog",
  "public",
  "prisma_contract",
  "information_schema",
  "-",
]);
const knownTypes = new Set([
  "ACL",
  "COMMENT",
  "FUNCTION",
  "TABLE",
  "SCHEMA",
  "DATABASE",
  "DEFAULT ACL",
  "INDEX",
  "CONSTRAINT",
  "FK CONSTRAINT",
  "SEQUENCE",
  "TYPE",
]);
const roleFields = [
  "bootstrap",
  "superuser",
  "inherit",
  "createRole",
  "createDatabase",
  "login",
  "replication",
  "bypassRls",
  "connectionLimit",
  "membershipCount",
  "settingCount",
  "sharedDependencyCount",
  "databaseOwnerCount",
];

function requireEvidence(condition) {
  if (!condition) throw new Error("恢复目录定向证据格式无效");
}

function knownRole(name) {
  return knownRoles.has(name) ? name : "OTHER";
}

function parseHeader(line) {
  return /^-- Name: (.+); Type: ([^;]+); Schema: ([^;]+); Owner: (.+)$/u.exec(line);
}

function describeLine(line, count) {
  const header = parseHeader(line);
  if (header) {
    const [, name, type, schema, owner] = header;
    return {
      kind: "objectHeader",
      count,
      objectType: knownTypes.has(type) ? type : "OTHER",
      schema: knownSchemas.has(schema) ? schema : "OTHER",
      owner: owner === "-" ? "NONE" : knownRole(owner),
      object:
        schema === "pg_catalog" &&
        /^(?:FUNCTION )?(?:"pg_control_system"|pg_control_system)\(\)$/u.test(name)
          ? "pg_control_system()"
          : "OTHER",
    };
  }
  const role = /^(CREATE|ALTER|DROP) ROLE (?:"([a-z_][a-z0-9_]*)"|([a-z_][a-z0-9_]*))(?:;| )/u.exec(
    line,
  );
  if (role)
    return { kind: "roleStatement", count, action: role[1], role: knownRole(role[2] ?? role[3]) };
  if (line.startsWith("COMMENT ON ")) return { kind: "sqlCommentStatement", count };
  if (line.startsWith("--")) return { kind: "otherDumpComment", count };
  return { kind: "unclassified", count };
}

// 仅输出固定类别与白名单名称，绝不返回差异正文或未知对象名称。
export function describeDumpDifferenceLines(difference) {
  const source = [];
  const restore = [];
  for (const [line, count] of difference) {
    if (count > 0) source.push({ line, count });
    else if (count < 0) restore.push({ line, count: -count });
  }
  const sourceHeader =
    source.length === 1 && source[0].count === 1 ? parseHeader(source[0].line) : null;
  const restoreHeader =
    restore.length === 1 && restore[0].count === 1 ? parseHeader(restore[0].line) : null;
  const headerPair =
    sourceHeader && restoreHeader
      ? {
          sameObjectName: sourceHeader[1] === restoreHeader[1],
          sameObjectType: sourceHeader[2] === restoreHeader[2],
          sameSchema: sourceHeader[3] === restoreHeader[3],
          sameOwner: sourceHeader[4] === restoreHeader[4],
        }
      : null;
  return {
    sourceOnly: source.slice(0, 12).map(({ line, count }) => describeLine(line, count)),
    restoreOnly: restore.slice(0, 12).map(({ line, count }) => describeLine(line, count)),
    truncated: source.length > 12 || restore.length > 12,
    headerPair,
  };
}

// 固定只读目录；角色密码、配置值和业务表均不读取。角色名仅在进程内用于精确比较。
export const restoreDifferenceCatalogSql = `SELECT json_build_object(
  'roles', COALESCE((SELECT json_agg(json_build_array(r.rolname::text, r.oid = 10,
    r.rolsuper, r.rolinherit, r.rolcreaterole, r.rolcreatedb, r.rolcanlogin, r.rolreplication,
    r.rolbypassrls, r.rolconnlimit,
    (SELECT count(*)::int FROM pg_catalog.pg_auth_members m WHERE r.oid IN (m.roleid, m.member, m.grantor)),
    (SELECT count(*)::int FROM pg_catalog.pg_db_role_setting s WHERE s.setrole = r.oid),
    (SELECT count(*)::int FROM pg_catalog.pg_shdepend d WHERE d.refclassid = 'pg_catalog.pg_authid'::regclass AND d.refobjid = r.oid),
    (SELECT count(*)::int FROM pg_catalog.pg_database d WHERE d.datdba = r.oid)) ORDER BY r.rolname)
    FROM pg_catalog.pg_roles r WHERE left(r.rolname, 3) <> 'pg_'), '[]'::json),
  'controlFunction', (SELECT json_build_object('owner', r.rolname::text, 'explicitAcl', p.proacl IS NOT NULL,
    'acl', COALESCE((SELECT json_agg(json_build_array(grantor.rolname::text,
      CASE WHEN a.grantee = 0 THEN NULL ELSE COALESCE(grantee.rolname::text, '') END, a.privilege_type, a.is_grantable))
      FROM pg_catalog.aclexplode(COALESCE(p.proacl, pg_catalog.acldefault('f', p.proowner))) a
      LEFT JOIN pg_catalog.pg_roles grantor ON grantor.oid = a.grantor
      LEFT JOIN pg_catalog.pg_roles grantee ON grantee.oid = a.grantee), '[]'::json))
    FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_roles r ON r.oid = p.proowner
    WHERE p.oid = 'pg_catalog.pg_control_system()'::regprocedure));`;

function parseCatalog(text) {
  let value;
  try {
    value = JSON.parse(text);
  } catch {
    throw new Error("恢复目录定向证据 JSON 无效");
  }
  requireEvidence(
    Array.isArray(value?.roles) && value.roles.length > 0 && value.roles.length <= 512,
  );
  const roles = new Map();
  for (const row of value.roles) {
    requireEvidence(Array.isArray(row) && row.length === roleFields.length + 1);
    const [name, ...fields] = row;
    requireEvidence(typeof name === "string" && name.length > 0 && !roles.has(name));
    requireEvidence(fields.slice(0, 8).every((field) => typeof field === "boolean"));
    requireEvidence(Number.isSafeInteger(fields[8]) && fields[8] >= -1);
    requireEvidence(fields.slice(9).every((field) => Number.isSafeInteger(field) && field >= 0));
    roles.set(name, fields);
  }
  const bootstrapRoles = [...roles].filter(([, fields]) => fields[0]);
  requireEvidence(bootstrapRoles.length === 1);
  const fn = value.controlFunction;
  requireEvidence(
    typeof fn?.owner === "string" &&
      fn.owner.length > 0 &&
      typeof fn.explicitAcl === "boolean" &&
      Array.isArray(fn.acl) &&
      fn.acl.length <= 512,
  );
  for (const entry of fn.acl) {
    requireEvidence(
      Array.isArray(entry) &&
        entry.length === 4 &&
        typeof entry[0] === "string" &&
        entry[0].length > 0 &&
        (entry[1] === null || (typeof entry[1] === "string" && entry[1].length > 0)) &&
        entry[2] === "EXECUTE" &&
        typeof entry[3] === "boolean",
    );
  }
  const acl = fn.acl
    .map((entry) => JSON.stringify(entry))
    .sort((left, right) => (left < right ? -1 : left > right ? 1 : 0));
  return { roles, bootstrap: bootstrapRoles[0][0], fn, acl };
}

function roleSummary(name, fields) {
  return {
    role: knownRole(name),
    ...Object.fromEntries(roleFields.map((field, index) => [field, fields[index]])),
  };
}

function functionSummary(fn) {
  return {
    owner: knownRole(fn.owner),
    explicitAcl: fn.explicitAcl,
    entries: fn.acl.map(([grantor, grantee, privilege, grantable]) => ({
      grantor: knownRole(grantor),
      grantee: grantee === null ? "PUBLIC" : knownRole(grantee),
      privilege,
      grantable,
    })),
  };
}

// 同名角色按实际名称比较，未知名称只在输出中脱敏；OID 10 标记不用于权限放行。
export function compareRestoreDifferenceCatalogs(sourceText, restoreText) {
  const source = parseCatalog(sourceText);
  const restore = parseCatalog(restoreText);
  const sourceOnly = [];
  const restoreOnly = [];
  const changed = [];
  for (const [name, fields] of source.roles) {
    const other = restore.roles.get(name);
    if (!other) sourceOnly.push(roleSummary(name, fields));
    else if (!isDeepStrictEqual(fields, other))
      changed.push({
        role: knownRole(name),
        changes: roleFields.flatMap((field, index) =>
          fields[index] === other[index]
            ? []
            : [{ field, source: fields[index], restore: other[index] }],
        ),
      });
  }
  for (const [name, fields] of restore.roles) {
    if (!source.roles.has(name)) restoreOnly.push(roleSummary(name, fields));
  }
  return {
    roles: {
      sourceCount: source.roles.size,
      restoreCount: restore.roles.size,
      sourceBootstrapRole: knownRole(source.bootstrap),
      restoreBootstrapRole: knownRole(restore.bootstrap),
      bootstrapRoleNameMatched: source.bootstrap === restore.bootstrap,
      sourceOnly,
      restoreOnly,
      changed,
    },
    controlFunction: {
      source: functionSummary(source.fn),
      restore: functionSummary(restore.fn),
      ownerMatched: source.fn.owner === restore.fn.owner,
      explicitAclMatched: source.fn.explicitAcl === restore.fn.explicitAcl,
      aclEntriesMatched: isDeepStrictEqual(source.acl, restore.acl),
    },
  };
}
