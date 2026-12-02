import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { prepareSameBootstrapGlobals } from "./docker-db-role-b4-restore-bootstrap.mjs";

const randomKey = "a".repeat(64);
const comparisonKey = "ADuiB4Compare20261130";
const roles = [
  "adui_scada",
  "adui_scada_runtime",
  "adui_scada_keycloak_runtime",
  "adui_scada_lock_owner",
  "adui_scada_project_create_owner",
  "adui_scada_oidc_cleanup_owner",
];
const bootstrapCreate = 'CREATE ROLE "adui_scada";\n';
const sql = [
  "-- 全局目录模拟导出",
  "",
  "\\restrict " + randomKey,
  "",
  ...roles.flatMap((name) => [
    'CREATE ROLE "' + name + '";',
    'ALTER ROLE "' +
      name +
      '" WITH ' +
      (name === "adui_scada" ? "SUPERUSER LOGIN;" : "NOSUPERUSER NOLOGIN;"),
  ]),
  'GRANT "pg_monitor" TO "adui_scada";',
  "",
  "\\unrestrict " + randomKey,
  "",
  "-- 导出结束",
  "",
].join("\n");
const hash = (value) => createHash("sha256").update(value, "utf8").digest("hex");
const canonicalHash = (value, key = randomKey) =>
  hash(
    value
      .replace("\\restrict " + key, "\\restrict " + comparisonKey)
      .replace("\\unrestrict " + key, "\\unrestrict " + comparisonKey),
  );
const expected = canonicalHash(sql);

void test("新限制键只在摘要投影中替换并精确省略一条初始化角色创建", () => {
  const result = prepareSameBootstrapGlobals(sql, expected, randomKey);
  assert.equal(result.preparedSql, sql.replace(bootstrapCreate, ""));
  assert.equal(result.canonicalSha256, expected);
  assert.equal(result.sourceSha256, hash(sql));
  assert.equal(result.preparedSha256, hash(result.preparedSql));
  assert.equal(result.omittedBootstrapCreateCount, 1);
  assert.equal(result.bootstrapRole, "adui_scada");
  assert.ok(result.preparedSql.includes('ALTER ROLE "adui_scada" WITH SUPERUSER LOGIN;'));
  assert.ok(result.preparedSql.includes("\\restrict " + randomKey));
  assert.ok(result.preparedSql.includes('GRANT "pg_monitor" TO "adui_scada";'));
});

void test("不同的新限制键得到相同已确认摘要但保留各自执行材料", () => {
  const secondKey = "b".repeat(64);
  const second = sql.replaceAll(randomKey, secondKey);
  const result = prepareSameBootstrapGlobals(second, expected, secondKey);
  assert.equal(result.canonicalSha256, expected);
  assert.ok(result.preparedSql.includes("\\unrestrict " + secondKey));
  assert.notEqual(result.sourceSha256, hash(sql));
});

void test("任何角色属性或授权变化都拒绝复用原目录摘要", () => {
  for (const drift of [
    sql.replace("NOSUPERUSER NOLOGIN", "SUPERUSER LOGIN"),
    sql.replace("GRANT", "REVOKE"),
  ]) {
    assert.throws(() => prepareSameBootstrapGlobals(drift, expected, randomKey), /原库摘要不一致/u);
  }
});

void test("即使提供匹配摘要也拒绝缺失、重复或未知角色创建", () => {
  for (const invalid of [
    sql.replace(bootstrapCreate, ""),
    sql.replace(bootstrapCreate, bootstrapCreate + bootstrapCreate),
    sql.replace(bootstrapCreate, 'CREATE ROLE "other";\n'),
  ]) {
    assert.throws(
      () => prepareSameBootstrapGlobals(invalid, canonicalHash(invalid), randomKey),
      /角色/u,
    );
  }
});

void test("拒绝额外元命令、限制键错配及边界外语句", () => {
  for (const invalid of [
    sql.replace(bootstrapCreate, "\\echo 不允许\n" + bootstrapCreate),
    sql.replace("\\unrestrict " + randomKey, "\\unrestrict " + comparisonKey),
    sql + "SELECT 1;\n",
    "SELECT 1;\n" + sql,
  ]) {
    assert.throws(
      () => prepareSameBootstrapGlobals(invalid, canonicalHash(invalid), randomKey),
      /元命令边界/u,
    );
  }
});

void test("拒绝错误编码、过大材料、空输入及不合法摘要或限制键", () => {
  for (const invalid of [
    "",
    "\uFEFF" + sql,
    sql.replaceAll("\n", "\r\n"),
    sql + "\0",
    "x".repeat(1024 * 1024 + 1),
  ]) {
    assert.throws(() => prepareSameBootstrapGlobals(invalid, expected, randomKey), /编码或大小/u);
  }
  assert.throws(
    () => prepareSameBootstrapGlobals(sql, "错误摘要", randomKey),
    /摘要及新的随机限制键/u,
  );
  assert.throws(
    () => prepareSameBootstrapGlobals(sql, expected, comparisonKey),
    /摘要及新的随机限制键/u,
  );
});
