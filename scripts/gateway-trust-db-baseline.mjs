import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

// 固定源文件逐字节绑定已审阅的十二表契约，不从数据库自报定义构造预期。
const contractHash = "e35bc6e946220df310ce39bdc61e3072ac00630c76efdbb449770e6606e8d61b";
const commentsHash = "06a47418f3477c263cb19c7a3550a6be3810a4ffd9c22afada7ecd28f6322fb7";

function readFixedSource(path, hash) {
  const content = readFileSync(new URL(path, import.meta.url), "utf8");
  requireBaseline(createHash("sha256").update(content).digest("hex") === hash);
  return content;
}

function requireBaseline(condition) {
  if (!condition) throw new Error("可信采集固定基准源结构不一致");
}

// 只解析已通过固定哈希的当前 PSL 形状；任何源变更须重新审阅，不作通用 PSL 解释器。
/** @param {string} source 已固定的十二表契约原文。 */
function parseContract(source) {
  const models = new Map();
  for (const [, model, body] of source.matchAll(/^model (\w+) \{\n([\s\S]*?)^\}$/gmu)) {
    const table = /^\s*@@map\("([a-z_]+)"\)$/mu.exec(body)?.[1];
    requireBaseline(table && !models.has(model));
    const fields = new Map();
    for (const line of body.split("\n")) {
      const match = /^  (\w+) (?:String|BigInt|DateTime|Json|Uuid|Int)(?:[?( ]|$)/u.exec(line);
      if (match) fields.set(match[1], /@map\("([a-z_]+)"\)/u.exec(line)?.[1] ?? match[1]);
    }
    models.set(model, { table, fields, body });
  }
  requireBaseline(
    models.size === 12 &&
      [...models.values()].reduce((sum, model) => sum + model.fields.size, 0) === 85,
  );
  const constraints = [];
  const indexes = [];
  function columns(model, list) {
    return list.split(",").map((field) => {
      const name = model.fields.get(field.trim());
      if (typeof name !== "string") throw new Error("可信采集固定基准字段映射缺失");
      return name;
    });
  }
  for (const model of models.values()) {
    const { table, body } = model;
    const base = {
      table,
      columns: null,
      expression: null,
      targetSchema: null,
      targetTable: null,
      targetColumns: null,
      updateAction: null,
      deleteAction: null,
      matchType: null,
      valid: true,
    };
    const id = /@@id\(\[([^\]]+)\], map: "([^"]+)"\)/u.exec(body);
    if (!id) throw new Error("可信采集固定基准主键定义缺失");
    const primary = columns(model, id[1]);
    constraints.push({ ...base, name: id[2], kind: "p", columns: primary });
    indexes.push({
      table,
      name: id[2],
      columns: primary,
      primary: true,
      unique: true,
      valid: true,
    });
    for (const [, list, unique, name] of body.matchAll(
      /@@index\(\[([^\]]+)\], (unique: true, )?map: "([^"]+)"\)/gu,
    )) {
      indexes.push({
        table,
        name,
        columns: columns(model, list),
        primary: false,
        unique: Boolean(unique),
        valid: true,
      });
    }
    for (const [, expression, name] of body.matchAll(
      /@@check\(expression: sql`([^`]+)`, map: "([^"]+)"\)/gu,
    )) {
      constraints.push({ ...base, name, kind: "c", expression });
    }
    for (const [, target, local, remote, name] of body.matchAll(
      /^  \w+ (\w+)\?? @relation\((?:"[^"]+", )?fields: \[([^\]]+)\], references: \[([^\]]+)\], onDelete: Restrict, onUpdate: Cascade, map: "([^"]+)", index: (?:false|"[^"]+")\)$/gmu,
    )) {
      const parent = models.get(target);
      if (!parent) throw new Error("可信采集固定基准外键目标缺失");
      constraints.push({
        ...base,
        name,
        kind: "f",
        columns: columns(model, local),
        targetSchema: "public",
        targetTable: parent.table,
        targetColumns: columns(parent, remote),
        updateAction: "c",
        deleteAction: "r",
        matchType: "s",
      });
    }
  }
  requireBaseline(
    constraints.filter((row) => row.kind === "p").length === 12 &&
      constraints.filter((row) => row.kind === "c").length === 36 &&
      constraints.filter((row) => row.kind === "f").length === 13 &&
      indexes.length === 32 &&
      new Set(indexes.map((row) => row.name)).size === 32 &&
      new Set(constraints.map((row) => row.table + "." + row.name)).size === 61,
  );
  return { constraints, indexes };
}

/** @param {string} source 已固定的初始注释 SQL 原文。 */
function parseComments(source) {
  const comments = [];
  for (const line of source.trimEnd().split("\n")) {
    const match =
      /^COMMENT ON (TABLE|COLUMN|INDEX) "public"\."([a-z_]+)"(?:\."([a-z_]+)")? IS '((?:[^']|'')+)';$/u.exec(
        line,
      );
    if (!match || (match[1] === "COLUMN") !== Boolean(match[3]))
      throw new Error("可信采集固定基准注释结构不一致");
    comments.push({
      kind: match[1],
      name: match[2],
      column: match[3] ?? null,
      description: match[4].replaceAll("''", "'"),
    });
  }
  requireBaseline(
    comments.length === 119 &&
      comments.filter((row) => row.kind === "TABLE").length === 12 &&
      comments.filter((row) => row.kind === "COLUMN").length === 85 &&
      comments.filter((row) => row.kind === "INDEX").length === 22 &&
      new Set(comments.map((row) => [row.kind, row.name, row.column].join("."))).size === 119,
  );
  return comments;
}

// 仅支持固定源中已审阅的六种 PSL 标量及物理参数映射；运行时生成规则不是数据库默认值。
/** @param {string} source 已核验哈希的基准契约。 */
function parsePhysicalColumns(source) {
  const columns = [];
  for (const [, , body] of source.matchAll(/^model (\w+) \{\n([\s\S]*?)^\}$/gmu)) {
    const table = /^\s*@@map\("([a-z_]+)"\)$/mu.exec(body)?.[1];
    requireBaseline(typeof table === "string");
    for (const line of body.split("\n")) {
      const match =
        /^  (\w+) (String(?:\(storage: varchar, length: \d+\))?|BigInt|Int|DateTime\(precision: 6\)|Json\(storage: jsonb\)|Uuid)(\?)?(?: |$)/u.exec(
          line,
        );
      if (!match) continue;
      const [, field, type, nullable] = match;
      const name = /@map\("([a-z_]+)"\)/u.exec(line)?.[1] ?? field;
      const length = /^String\(storage: varchar, length: (\d+)\)$/u.exec(type)?.[1];
      let physicalType;
      let typeModifier = -1;
      if (length) {
        physicalType = "varchar";
        typeModifier = Number(length) + 4;
      } else if (type === "DateTime(precision: 6)") {
        physicalType = "timestamptz";
        typeModifier = 6;
      } else {
        physicalType = {
          String: "text",
          BigInt: "int8",
          Int: "int4",
          Uuid: "uuid",
          "Json(storage: jsonb)": "jsonb",
        }[type];
      }
      requireBaseline(typeof physicalType === "string");
      let defaultKind = "none";
      if (line.includes("@default(")) {
        if (line.includes("@default(0)") && type === "BigInt") defaultKind = "bigint-zero";
        else if (line.includes("@default(now())") && physicalType === "timestamptz")
          defaultKind = "now";
        else if (line.includes('@default("active")') && physicalType === "varchar")
          defaultKind = "active";
        else throw new Error("可信采集固定基准列默认值不受支持");
      }
      columns.push({
        table,
        name,
        physicalType,
        typeModifier,
        notNull: nullable === undefined,
        defaultKind,
        valid: true,
      });
    }
  }
  requireBaseline(
    columns.length === 85 && new Set(columns.map((row) => row.table + "." + row.name)).size === 85,
  );
  return columns;
}

// PostgreSQL 19 的 NOT NULL 目录约束在物理列查询内独立核对，不计入 61 项。
const constraintSql = `SELECT con.conname::text AS name, c.relname::text AS "table",
  con.contype::text AS kind,
  CASE WHEN con.contype IN ('p','f') THEN ARRAY(
    SELECT a.attname::text FROM pg_catalog.unnest(con.conkey) WITH ORDINALITY AS k(attnum, pos)
    JOIN pg_catalog.pg_attribute a ON a.attrelid = con.conrelid AND a.attnum = k.attnum AND NOT a.attisdropped
    ORDER BY k.pos) ELSE NULL END AS columns,
  CASE WHEN con.contype = 'c' THEN pg_catalog.pg_get_expr(con.conbin, con.conrelid, false) ELSE NULL END AS expression,
  CASE WHEN con.contype = 'f' THEN pn.nspname::text ELSE NULL END AS "targetSchema",
  CASE WHEN con.contype = 'f' THEN p.relname::text ELSE NULL END AS "targetTable",
  CASE WHEN con.contype = 'f' THEN ARRAY(
    SELECT a.attname::text FROM pg_catalog.unnest(con.confkey) WITH ORDINALITY AS k(attnum, pos)
    JOIN pg_catalog.pg_attribute a ON a.attrelid = con.confrelid AND a.attnum = k.attnum AND NOT a.attisdropped
    ORDER BY k.pos) ELSE NULL END AS "targetColumns",
  CASE WHEN con.contype = 'f' THEN con.confupdtype::text ELSE NULL END AS "updateAction",
  CASE WHEN con.contype = 'f' THEN con.confdeltype::text ELSE NULL END AS "deleteAction",
  CASE WHEN con.contype = 'f' THEN con.confmatchtype::text ELSE NULL END AS "matchType",
  (c.relkind = 'r' AND con.convalidated AND con.conenforced AND NOT con.condeferrable AND NOT con.condeferred
    AND con.conislocal AND con.coninhcount = 0 AND con.conparentid = 0 AND NOT con.conperiod
    AND (con.contype <> 'c' OR NOT con.connoinherit)) AS valid
FROM pg_catalog.pg_constraint con
JOIN pg_catalog.pg_namespace n ON n.oid = con.connamespace
LEFT JOIN pg_catalog.pg_class c ON c.oid = con.conrelid
LEFT JOIN pg_catalog.pg_class p ON p.oid = con.confrelid
LEFT JOIN pg_catalog.pg_namespace pn ON pn.oid = p.relnamespace
WHERE n.nspname = 'public' AND con.contype <> 'n'`;
const indexSql = `SELECT idx.relname::text AS name, c.relname::text AS "table",
  ARRAY(SELECT a.attname::text FROM pg_catalog.unnest(i.indkey::smallint[]) WITH ORDINALITY AS k(attnum, pos)
    JOIN pg_catalog.pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = k.attnum AND NOT a.attisdropped
    ORDER BY k.pos) AS columns,
  i.indisprimary AS "primary", i.indisunique AS "unique",
  (c.relkind = 'r' AND idx.relkind = 'i' AND idx.relnamespace = c.relnamespace
    AND idx.relowner = c.relowner AND am.amname = 'btree'
    AND i.indisvalid AND i.indisready AND i.indislive AND NOT i.indcheckxmin AND (NOT i.indisunique OR i.indimmediate)
    AND NOT i.indisexclusion AND NOT i.indnullsnotdistinct AND NOT i.indisreplident
    AND NOT i.indisclustered AND i.indnatts = i.indnkeyatts
    AND i.indexprs IS NULL AND i.indpred IS NULL AND idx.reloptions IS NULL AND idx.reltablespace = 0
    AND NOT EXISTS (SELECT 1 FROM pg_catalog.unnest(i.indoption::smallint[]) AS opt(value) WHERE opt.value <> 0)
    AND NOT EXISTS (
      SELECT 1 FROM pg_catalog.unnest(i.indkey::smallint[]) WITH ORDINALITY AS k(attnum, pos)
      JOIN pg_catalog.pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = k.attnum
      LEFT JOIN pg_catalog.unnest(i.indcollation::oid[]) WITH ORDINALITY AS col(oid, pos) ON col.pos = k.pos
      WHERE col.oid IS DISTINCT FROM a.attcollation)
    AND NOT EXISTS (SELECT 1 FROM pg_catalog.unnest(i.indclass::oid[]) AS cls(oid)
      LEFT JOIN pg_catalog.pg_opclass opc ON opc.oid = cls.oid
      WHERE opc.oid IS NULL OR NOT opc.opcdefault OR opc.opcmethod <> idx.relam
        OR opc.opcnamespace <> 'pg_catalog'::pg_catalog.regnamespace)) AS valid
FROM pg_catalog.pg_index i
JOIN pg_catalog.pg_class idx ON idx.oid = i.indexrelid
JOIN pg_catalog.pg_class c ON c.oid = i.indrelid
JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
JOIN pg_catalog.pg_am am ON am.oid = idx.relam
WHERE n.nspname = 'public'`;
// 物理类型及默认值依据固定 PSL，未批准的表达式不归一化为允许值。
const columnSql = `SELECT c.relname::text AS "table", a.attname::text AS name, t.typname::text AS "physicalType",
  CASE WHEN t.typname = 'timestamptz' AND a.atttypmod = -1 THEN 6 ELSE a.atttypmod END AS "typeModifier",
  a.attnotnull AS "notNull",
  CASE
    WHEN d.oid IS NULL AND NOT a.atthasdef THEN 'none'
    WHEN a.atthasdef AND t.typname = 'int8' AND pg_catalog.pg_get_expr(d.adbin, d.adrelid, false) IN ('0', '0::bigint', '''0''::bigint') THEN 'bigint-zero'
    WHEN a.atthasdef AND t.typname = 'timestamptz' AND pg_catalog.pg_get_expr(d.adbin, d.adrelid, false) = 'now()' THEN 'now'
    WHEN a.atthasdef AND t.typname = 'varchar' AND pg_catalog.pg_get_expr(d.adbin, d.adrelid, false) = '''active''::character varying' THEN 'active'
    ELSE 'unexpected'
  END AS "defaultKind",
  (c.relkind = 'r' AND c.relpersistence = 'p' AND NOT c.relispartition AND am.amname = 'heap'
    AND t.typnamespace = 'pg_catalog'::pg_catalog.regnamespace AND t.typtype = 'b'
    AND a.attndims = 0 AND a.attidentity = '' AND a.attgenerated = ''
    AND a.attislocal AND a.attinhcount = 0 AND NOT a.atthasmissing
    AND a.attstorage = t.typstorage AND a.attcompression = ''
    AND a.attcollation = t.typcollation AND a.attoptions IS NULL AND a.attfdwoptions IS NULL
    AND NOT EXISTS (SELECT 1 FROM pg_catalog.pg_inherits h WHERE c.oid IN (h.inhrelid, h.inhparent))
    AND (SELECT count(*) FROM pg_catalog.pg_constraint nn
      WHERE nn.conrelid = c.oid AND nn.contype = 'n' AND nn.conkey = ARRAY[a.attnum]) =
      CASE WHEN a.attnotnull THEN 1 ELSE 0 END
    AND NOT EXISTS (SELECT 1 FROM pg_catalog.pg_constraint nn
      WHERE nn.conrelid = c.oid AND nn.contype = 'n' AND (
        nn.conkey IS NULL OR pg_catalog.cardinality(nn.conkey) <> 1
        OR NOT nn.convalidated OR NOT nn.conenforced OR nn.condeferrable OR nn.condeferred
        OR NOT nn.conislocal OR nn.coninhcount <> 0 OR nn.conparentid <> 0 OR nn.connoinherit
        OR NOT EXISTS (SELECT 1 FROM pg_catalog.pg_attribute na
          WHERE na.attrelid = c.oid AND na.attnum = nn.conkey[1]
            AND na.attnum > 0 AND NOT na.attisdropped AND na.attnotnull)))) AS valid
FROM pg_catalog.pg_attribute a
JOIN pg_catalog.pg_class c ON c.oid = a.attrelid
JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
JOIN pg_catalog.pg_type t ON t.oid = a.atttypid
JOIN pg_catalog.pg_am am ON am.oid = c.relam
LEFT JOIN pg_catalog.pg_attrdef d ON d.adrelid = c.oid AND d.adnum = a.attnum
WHERE n.nspname = 'public' AND c.relkind = 'r' AND a.attnum > 0 AND NOT a.attisdropped`;
const commentSql = `SELECT CASE WHEN d.objsubid > 0 AND c.relkind = 'r' THEN 'COLUMN'
    WHEN d.objsubid = 0 AND c.relkind = 'r' THEN 'TABLE'
    WHEN d.objsubid = 0 AND c.relkind = 'i' THEN 'INDEX' ELSE 'OTHER' END AS kind,
  c.relname::text AS name, a.attname::text AS "column", d.description AS description
FROM pg_catalog.pg_description d
JOIN pg_catalog.pg_class c ON d.classoid = 'pg_catalog.pg_class'::pg_catalog.regclass AND c.oid = d.objoid
JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
LEFT JOIN pg_catalog.pg_attribute a ON a.attrelid = c.oid AND a.attnum = d.objsubid AND d.objsubid > 0 AND NOT a.attisdropped
WHERE n.nspname = 'public'`;

// 固定 Prisma PostgreSQL RC25 control-bootstrap.ts 的签名 marker 定义，不包含迁移账本。
/** @type {readonly (readonly [string, string, boolean, string])[]} 固定标记列名、类型、非空状态和默认值类别。 */
const markerDefinitions = [
  ["space", "text", true, "app"],
  ["core_hash", "text", true, "none"],
  ["profile_hash", "text", true, "none"],
  ["contract_json", "jsonb", false, "none"],
  ["canonical_version", "int4", false, "none"],
  ["updated_at", "timestamptz", true, "now"],
  ["app_tag", "text", false, "none"],
  ["meta", "jsonb", true, "empty-jsonb"],
  ["invariants", "_text", true, "empty-text-array"],
];
export const gatewayTrustMarkerColumnNames = Object.freeze(markerDefinitions.map(([name]) => name));

function markerQueries() {
  const markerConstraint = {
    table: "marker",
    name: "marker_pkey",
    kind: "p",
    columns: ["space"],
    expression: null,
    targetSchema: null,
    targetTable: null,
    targetColumns: null,
    updateAction: null,
    deleteAction: null,
    matchType: null,
    valid: true,
  };
  const markerIndex = {
    table: "marker",
    name: "marker_pkey",
    columns: ["space"],
    primary: true,
    unique: true,
    valid: true,
  };
  const markerColumns = markerDefinitions.map(([name, physicalType, notNull, defaultKind]) => ({
    table: "marker",
    name,
    physicalType,
    typeModifier: physicalType === "timestamptz" ? 6 : -1,
    notNull,
    defaultKind,
    valid: true,
  }));
  return [
    {
      stage: "基准标记约束",
      sql: constraintSql.replace("n.nspname = 'public'", "n.nspname = 'prisma_contract'"),
      expected: [markerConstraint],
    },
    {
      stage: "基准标记索引",
      sql: indexSql.replace("n.nspname = 'public'", "n.nspname = 'prisma_contract'"),
      expected: [markerIndex],
    },
    {
      stage: "基准标记列定义",
      sql: columnSql
        .replace("n.nspname = 'public'", "n.nspname = 'prisma_contract'")
        .replace("a.attndims = 0", "a.attndims = CASE WHEN t.typname = '_text' THEN 1 ELSE 0 END")
        .replace(
          "    ELSE 'unexpected'",
          `    WHEN a.atthasdef AND t.typname = 'text' AND pg_catalog.pg_get_expr(d.adbin, d.adrelid, false) = '''app''::text' THEN 'app'
    WHEN a.atthasdef AND t.typname = 'jsonb' AND pg_catalog.pg_get_expr(d.adbin, d.adrelid, false) = '''{}''::jsonb' THEN 'empty-jsonb'
    WHEN a.atthasdef AND t.typname = '_text' AND pg_catalog.pg_get_expr(d.adbin, d.adrelid, false) = '''{}''::text[]' THEN 'empty-text-array'
    ELSE 'unexpected'`,
        ),
      expected: markerColumns,
    },
  ];
}

/** 从固定仓库原文构造独立的查询预期；不产生或执行 DDL。 */
export function loadGatewayTrustBaselineQueries() {
  const contract = readFixedSource("../apps/server/prisma/contract.prisma", contractHash);
  const comments = readFixedSource("../apps/server/prisma/initial-comments.sql", commentsHash);
  const expected = parseContract(contract);
  return [
    { stage: "基准主键、约束与外键", sql: constraintSql, expected: expected.constraints },
    { stage: "基准物理索引", sql: indexSql, expected: expected.indexes },
    { stage: "基准中文注释", sql: commentSql, expected: parseComments(comments) },
    { stage: "基准物理列定义", sql: columnSql, expected: parsePhysicalColumns(contract) },
    ...markerQueries(),
  ];
}

/** 从固定十二表源独立推导实际空库预览的对象标识，不生成任何 SQL。 */
export function loadGatewayTrustBaselineOperationIds() {
  const source = readFixedSource("../apps/server/prisma/contract.prisma", contractHash);
  const { constraints, indexes } = parseContract(source);
  const ids = [
    ...constraints.filter((row) => row.kind === "p").map((row) => "table." + row.table),
    ...indexes.filter((row) => !row.primary).map((row) => "index." + row.table + "." + row.name),
    ...constraints
      .filter((row) => row.kind === "f")
      .map((row) => "foreignKey." + row.table + "." + row.name),
  ];
  requireBaseline(ids.length === 45 && new Set(ids).size === 45);
  return Object.freeze(ids.sort((left, right) => (left < right ? -1 : left > right ? 1 : 0)));
}
