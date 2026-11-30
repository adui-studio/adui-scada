import assert from "node:assert/strict";
import { test } from "node:test";
import {
  compareRestoreDifferenceCatalogs,
  describeDumpDifferenceLines,
  restoreDifferenceCatalogSql,
} from "./docker-db-role-b4-restore-difference.mjs";

const secret = "private_role_name";
const admin = (name, bootstrap) => [
  name,
  bootstrap,
  true,
  true,
  true,
  true,
  true,
  true,
  true,
  -1,
  0,
  0,
  0,
  3,
];
const restricted = (name) => [
  name,
  false,
  false,
  false,
  false,
  false,
  false,
  false,
  false,
  -1,
  0,
  0,
  1,
  0,
];
const fixture = (owner = "adui_scada") => ({
  roles: [admin("adui_scada", true), restricted("adui_scada_runtime")],
  controlFunction: {
    owner,
    explicitAcl: true,
    acl: [
      [owner, owner, "EXECUTE", false],
      [owner, "adui_scada_runtime", "EXECUTE", false],
    ],
  },
});
const compare = (source, restore) =>
  compareRestoreDifferenceCatalogs(JSON.stringify(source), JSON.stringify(restore));

void test("识别同一控制函数导出对象头的所有者差异而不认定语义等价", () => {
  const source =
    "-- Name: FUNCTION pg_control_system(); Type: ACL; Schema: pg_catalog; Owner: adui_scada";
  const restore =
    "-- Name: FUNCTION pg_control_system(); Type: ACL; Schema: pg_catalog; Owner: postgres";
  const result = describeDumpDifferenceLines(
    new Map([
      [source, 1],
      [restore, -1],
    ]),
  );
  assert.deepEqual(result.headerPair, {
    sameObjectName: true,
    sameObjectType: true,
    sameSchema: true,
    sameOwner: false,
  });
  assert.deepEqual(result.sourceOnly, [
    {
      kind: "objectHeader",
      count: 1,
      objectType: "ACL",
      schema: "pg_catalog",
      owner: "adui_scada",
      object: "pg_control_system()",
    },
  ]);
  assert.equal(result.restoreOnly[0].owner, "postgres");
});

void test("区分实际 COMMENT ON 语句及普通注释且不泄漏正文", () => {
  const result = describeDumpDifferenceLines(
    new Map([
      ["COMMENT ON TABLE x IS '" + secret + "';", 1],
      ["-- " + secret, -1],
    ]),
  );
  assert.equal(result.headerPair, null);
  assert.deepEqual(result.sourceOnly, [{ kind: "sqlCommentStatement", count: 1 }]);
  assert.deepEqual(result.restoreOnly, [{ kind: "otherDumpComment", count: 1 }]);
  assert.equal(JSON.stringify(result).includes(secret), false);
});

void test("角色语句只报告固定动作和白名单名称，保留重复计数及截断状态", () => {
  const diff = new Map([
    ['CREATE ROLE "postgres";', -1],
    ['ALTER ROLE "postgres" WITH SUPERUSER;', -1],
    ["ALTER ROLE " + secret + " WITH PASSWORD '隐藏';", 2],
  ]);
  for (let index = 0; index < 13; index++) diff.set("-- " + secret + index, 1);
  const result = describeDumpDifferenceLines(diff);
  assert.deepEqual(result.restoreOnly, [
    { kind: "roleStatement", count: 1, action: "CREATE", role: "postgres" },
    { kind: "roleStatement", count: 1, action: "ALTER", role: "postgres" },
  ]);
  assert.deepEqual(result.sourceOnly[0], {
    kind: "roleStatement",
    count: 2,
    action: "ALTER",
    role: "OTHER",
  });
  assert.equal(result.sourceOnly.length, 12);
  assert.equal(result.truncated, true);
  assert.equal(JSON.stringify(result).includes(secret), false);
});

void test("区分额外超级用户与原有管理角色的初始化身份变化", () => {
  const source = fixture();
  const restore = fixture("postgres");
  restore.roles = [
    admin("adui_scada", false),
    restricted("adui_scada_runtime"),
    admin("postgres", true),
  ];
  const result = compare(source, restore);
  assert.equal(result.roles.sourceCount, 2);
  assert.equal(result.roles.restoreCount, 3);
  assert.equal(result.roles.sourceBootstrapRole, "adui_scada");
  assert.equal(result.roles.restoreBootstrapRole, "postgres");
  assert.equal(result.roles.bootstrapRoleNameMatched, false);
  assert.equal(result.roles.restoreOnly[0].role, "postgres");
  assert.equal(result.roles.restoreOnly[0].superuser, true);
  assert.equal(result.roles.restoreOnly[0].login, true);
  assert.deepEqual(result.roles.changed, [
    { role: "adui_scada", changes: [{ field: "bootstrap", source: true, restore: false }] },
  ]);
  assert.equal(result.controlFunction.ownerMatched, false);
  assert.equal(result.controlFunction.aclEntriesMatched, false);
});

void test("ACL 条目顺序不影响定向比较，但授权来源和授权选项变化可见", () => {
  const source = fixture();
  const restore = fixture();
  restore.controlFunction.acl.reverse();
  assert.equal(compare(source, restore).controlFunction.aclEntriesMatched, true);
  restore.controlFunction.acl[0][3] = true;
  assert.equal(compare(source, restore).controlFunction.aclEntriesMatched, false);
  restore.controlFunction.acl.push([secret, null, "EXECUTE", false]);
  const result = compare(source, restore);
  assert.equal(result.controlFunction.restore.entries.at(-1).grantor, "OTHER");
  assert.equal(result.controlFunction.restore.entries.at(-1).grantee, "PUBLIC");
  assert.equal(JSON.stringify(result).includes(secret), false);
});

void test("未知角色按真实身份比较，公开报告不返回未知名称", () => {
  const source = fixture();
  const restore = fixture();
  source.roles.push(restricted(secret));
  restore.roles.push(restricted(secret + "_different"));
  const result = compare(source, restore);
  assert.equal(result.roles.sourceOnly[0].role, "OTHER");
  assert.equal(result.roles.restoreOnly[0].role, "OTHER");
  assert.equal(result.roles.changed.length, 0);
  assert.equal(JSON.stringify(result).includes(secret), false);
});

void test("拒绝重复角色、缺失初始化身份、非法 ACL 或错误 JSON", () => {
  const source = fixture();
  for (const change of [
    (value) => value.roles.push(value.roles[0]),
    (value) => {
      value.roles[0][1] = false;
    },
    (value) => {
      value.controlFunction.acl[0][1] = "";
    },
    (value) => {
      value.controlFunction.acl[0][2] = secret;
    },
  ]) {
    const invalid = fixture();
    change(invalid);
    assert.throws(() => compare(source, invalid), { message: "恢复目录定向证据格式无效" });
  }
  assert.throws(() => compareRestoreDifferenceCatalogs(secret, "{}"), {
    message: "恢复目录定向证据 JSON 无效",
  });
  assert.ok(restoreDifferenceCatalogSql.startsWith("SELECT json_build_object("));
  assert.doesNotMatch(
    restoreDifferenceCatalogSql,
    /rolpassword|pg_authid\s+\w+\s+WHERE|\b(?:INSERT|UPDATE|DELETE|GRANT|REVOKE|ALTER|DROP)\b/u,
  );
});
