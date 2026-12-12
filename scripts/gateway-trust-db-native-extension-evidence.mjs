import { isDeepStrictEqual } from "node:util";

// 固定 PG19.0 源码候选；不是已验收的镜像目录。所有扩展成员均参与比较。
export const gatewayTrustInitialExtensionSql = `SELECT e.extname::text AS name, n.nspname::text AS schema,
  e.extowner = 10 AS "ownerMatched", e.extversion::text AS version,
  e.extrelocatable AS relocatable, e.extconfig IS NULL AND e.extcondition IS NULL AS "configurationAbsent",
  COALESCE((SELECT jsonb_agg(jsonb_build_object(
    'oid', d.objid::text, 'subId', d.objsubid, 'refSubId', d.refobjsubid, 'dependency', d.deptype::text,
    'kind', CASE WHEN d.classid = 'pg_catalog.pg_proc'::regclass THEN 'function'
      WHEN d.classid = 'pg_catalog.pg_language'::regclass THEN 'language' ELSE 'other' END,
    'name', COALESCE(p.proname::text, l.lanname::text),
    'definition', CASE WHEN d.classid = 'pg_catalog.pg_proc'::regclass THEN jsonb_build_object(
      'schema', pn.nspname::text, 'ownerMatched', p.proowner = 10, 'arguments', p.proargtypes::text,
      'returns', p.prorettype::text, 'language', p.prolang::text, 'kind', p.prokind::text,
      'strict', p.proisstrict, 'securityDefiner', p.prosecdef, 'binary', p.probin, 'source', p.prosrc)
    WHEN d.classid = 'pg_catalog.pg_language'::regclass THEN jsonb_build_object(
      'ownerMatched', l.lanowner = 10, 'trusted', l.lanpltrusted, 'procedural', l.lanispl,
      'handler', l.lanplcallfoid::text, 'inlineHandler', l.laninline::text, 'validator', l.lanvalidator::text)
    ELSE NULL END))
    FROM pg_catalog.pg_depend d
    LEFT JOIN pg_catalog.pg_proc p ON d.classid = 'pg_catalog.pg_proc'::regclass AND d.objid = p.oid
    LEFT JOIN pg_catalog.pg_namespace pn ON pn.oid = p.pronamespace
    LEFT JOIN pg_catalog.pg_language l ON d.classid = 'pg_catalog.pg_language'::regclass AND d.objid = l.oid
    WHERE d.refclassid = 'pg_catalog.pg_extension'::regclass AND d.refobjid = e.oid AND d.deptype = 'e'),
    '[]'::jsonb)::text AS members
FROM pg_catalog.pg_extension e LEFT JOIN pg_catalog.pg_namespace n ON n.oid = e.extnamespace`;

// 签名与 C 语言 OID 来自固定上游安装脚本及目录定义，不来自受检数据库。
const signatures = [
  { name: "plpgsql_call_handler", arguments: "", returns: "2280", strict: false },
  { name: "plpgsql_inline_handler", arguments: "2281", returns: "2278", strict: true },
  { name: "plpgsql_validator", arguments: "26", returns: "2278", strict: true },
];

/** @param {unknown} value 外部目录对象。 @returns {value is Record<string, unknown>} 是否为记录对象。 */
function record(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** @param {unknown} value 动态目录 OID 文本。 @returns {value is string} 是否为合法非零 OID。 */
function oid(value) {
  return (
    typeof value === "string" && /^[1-9][0-9]{0,9}$/u.test(value) && Number(value) <= 4294967295
  );
}

/**
 * 固定四成员名册逐项匹配，返回规范顺序的动态对象身份供同事务前后复核。
 * 仅核验指向扩展的 e 类成员依赖，不证明所有其他依赖边或共享库实际字节。
 * @param {unknown} value 单条扩展目录行。
 * @returns {string[] | null} 固定顺序的三个函数与一个语言 OID，或拒绝。
 */
export function matchGatewayTrustInitialExtension(value) {
  if (!record(value)) return null;
  const { members } = value;
  if (
    typeof members !== "string" ||
    members.length === 0 ||
    members.length > 8192 ||
    !isDeepStrictEqual(value, {
      name: "plpgsql",
      schema: "pg_catalog",
      ownerMatched: true,
      version: "1.0",
      relocatable: false,
      configurationAbsent: true,
      members,
    })
  )
    return null;
  /** @type {unknown} 未信任的成员 JSON。 */
  let parsed;
  try {
    parsed = JSON.parse(members);
  } catch {
    return null;
  }
  if (!Array.isArray(parsed) || parsed.length !== 4) return null;
  /** @type {unknown[]} 外部成员行。 */
  const rows = parsed;
  /** @type {string[]} 固定顺序的三个函数身份。 */
  const functionOids = [];
  for (const signature of signatures) {
    const matches = rows.filter(
      (row) => record(row) && row.kind === "function" && row.name === signature.name,
    );
    const member = matches[0];
    if (
      matches.length !== 1 ||
      !record(member) ||
      !oid(member.oid) ||
      functionOids.includes(member.oid) ||
      !isDeepStrictEqual(member, {
        oid: member.oid,
        subId: 0,
        refSubId: 0,
        dependency: "e",
        kind: "function",
        name: signature.name,
        definition: {
          schema: "pg_catalog",
          ownerMatched: true,
          arguments: signature.arguments,
          returns: signature.returns,
          language: "13",
          kind: "f",
          strict: signature.strict,
          securityDefiner: false,
          binary: "$libdir/plpgsql",
          source: signature.name,
        },
      })
    )
      return null;
    functionOids.push(member.oid);
  }
  const languages = rows.filter((row) => record(row) && row.kind === "language");
  const language = languages[0];
  if (
    languages.length !== 1 ||
    !record(language) ||
    !oid(language.oid) ||
    !isDeepStrictEqual(language, {
      oid: language.oid,
      subId: 0,
      refSubId: 0,
      dependency: "e",
      kind: "language",
      name: "plpgsql",
      definition: {
        ownerMatched: true,
        trusted: true,
        procedural: true,
        handler: functionOids[0],
        inlineHandler: functionOids[1],
        validator: functionOids[2],
      },
    })
  )
    return null;
  return [...functionOids, language.oid];
}
