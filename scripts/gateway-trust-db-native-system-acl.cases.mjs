import assert from "node:assert/strict";
import test from "node:test";
import {
  gatewayTrustBaselineSystemAclSql,
  gatewayTrustInitialSystemAclSql,
  listGatewayTrustExpectedSystemAcl,
  matchGatewayTrustSystemAcl,
} from "./gateway-trust-db-native-system-acl.mjs";

/** @param {unknown} entries 合成目录。 */
function rows(entries) {
  return [{ systemAclMatched: true, independentAcl: JSON.stringify(entries) }];
}

/** @param {ReturnType<typeof listGatewayTrustExpectedSystemAcl>[number][]} entries 合成名册。 @param {string} name 固定名称。 */
function find(entries, name) {
  const entry = entries.find((item) => item.name === name);
  assert.ok(entry);
  return entry;
}

void test("系统 ACL 源码候选完整名册、代表授权及独立副本", () => {
  const entries = listGatewayTrustExpectedSystemAcl(false);
  assert.equal(entries.length, 138);
  const functions = entries.filter((entry) => entry.kind === "f" && entry.oid !== "3441");
  assert.equal(functions.length, 67);
  assert.equal(new Set(functions.map((entry) => entry.oid)).size, 67);
  assert.equal(
    functions.reduce((count, entry) => count + entry.grants.length, 0),
    83,
  );
  assert.equal(
    functions.filter((entry) => entry.grants.some((grant) => grant[1] === "3373")).length,
    11,
  );
  assert.equal(
    functions.filter((entry) => entry.grants.some((grant) => grant[1] === "3375")).length,
    5,
  );
  assert.ok(
    functions.every((entry) =>
      entry.grants.every(
        (grant) => grant[0] === "10" && grant[1] !== "0" && grant[2] === "EXECUTE" && !grant[3],
      ),
    ),
  );
  const relations = entries.filter((entry) => entry.kind === "r" || entry.kind === "v");
  assert.equal(relations.length, 69);
  assert.equal(relations.filter((entry) => entry.kind === "r").length, 4);
  assert.equal(relations.filter((entry) => !entry.rawAclNull).length, 62);
  assert.ok(
    relations.every(
      (entry) => entry.grants.length === (entry.rawAclNull ? 8 : 9) && entry.initial.length === 0,
    ),
  );
  assert.deepEqual(find(entries, "lo_import"), {
    schema: "pg_catalog",
    name: "lo_import",
    kind: "f",
    oid: "764",
    args: "25",
    owner: "10",
    rawAclNull: false,
    grants: [["10", "10", "EXECUTE", false]],
    initial: [[0, "i", [["10", "10", "EXECUTE", false]]]],
  });
  assert.deepEqual(find(entries, "pg_control_system"), {
    schema: "pg_catalog",
    name: "pg_control_system",
    kind: "f",
    oid: "3441",
    args: "",
    owner: "10",
    rawAclNull: true,
    grants: [
      ["10", "10", "EXECUTE", false],
      ["10", "0", "EXECUTE", false],
    ],
    initial: [],
  });
  assert.deepEqual(find(entries, "information_schema").grants, [
    ["10", "10", "CREATE", false],
    ["10", "10", "USAGE", false],
    ["10", "0", "USAGE", false],
  ]);
  assert.equal(find(entries, "sql_parts").rawAclNull, true);
  assert.equal(find(entries, "sql_features").rawAclNull, false);
  find(entries, "lo_import").grants[0][1] = "0";
  assert.equal(find(entries, "lo_import").initial[0][2][0][1], "10");
  assert.equal(find(listGatewayTrustExpectedSystemAcl(false), "lo_import").grants[0][1], "10");
});

void test("两阶段精确 ACL 与各授权集合顺序无关", () => {
  for (const baseline of [false, true]) {
    const entries = listGatewayTrustExpectedSystemAcl(baseline);
    assert.equal(matchGatewayTrustSystemAcl(rows(entries), baseline), true);
    for (const entry of entries) {
      entry.grants.reverse();
      for (const initial of entry.initial) initial[2].reverse();
    }
    assert.equal(matchGatewayTrustSystemAcl(rows(entries.reverse()), baseline), true);
  }
});

void test("稳定错误对象、缺项、重复和额外对象均拒绝", () => {
  for (const baseline of [false, true]) {
    const entries = listGatewayTrustExpectedSystemAcl(baseline);
    for (const candidate of [
      entries.slice(1),
      [...entries, entries[0]],
      [entries[0], entries[0], ...entries.slice(2)],
    ]) {
      assert.equal(matchGatewayTrustSystemAcl(rows(candidate), baseline), false);
    }
    for (const patch of [
      { schema: "public" },
      { name: "其他函数" },
      { kind: "p" },
      { oid: "0" },
      { args: "26" },
      { owner: "11" },
      { extra: true },
    ]) {
      const candidate = entries.map((entry, i) => (i === 0 ? { ...entry, ...patch } : entry));
      assert.equal(matchGatewayTrustSystemAcl(rows(candidate), baseline), false);
    }
    const unknown = entries.map((entry) =>
      entry.name === "sql_parts" ? { ...entry, name: "其他关系" } : entry,
    );
    assert.equal(matchGatewayTrustSystemAcl(rows(unknown), baseline), false);
  }
});

void test("原始 NULL、权限和初始记录必须独立精确匹配，拒绝同步伪造", () => {
  for (const baseline of [false, true]) {
    const entries = listGatewayTrustExpectedSystemAcl(baseline);
    for (const patch of [
      { rawAclNull: true },
      { grants: [] },
      { initial: [] },
      { grants: [["11", "10", "EXECUTE", false]] },
      { grants: [["10", "0", "EXECUTE", false]] },
      { grants: [["10", "10", "EXECUTE", true]] },
      { grants: [["10", "10", "USAGE", false]] },
      { initial: [[0, "e", entries[0].grants]] },
      { initial: [[1, "i", entries[0].grants]] },
      { initial: [[0, "i", []]] },
      { initial: [...entries[0].initial, ...entries[0].initial] },
      { grants: [...entries[0].grants, ...entries[0].grants] },
      {
        grants: [["10", "0", "EXECUTE", false]],
        initial: [[0, "i", [["10", "0", "EXECUTE", false]]]],
      },
    ]) {
      const candidate = entries.map((entry, i) => (i === 0 ? { ...entry, ...patch } : entry));
      assert.equal(matchGatewayTrustSystemAcl(rows(candidate), baseline), false);
    }
    for (const name of ["information_schema", "sql_features", "sql_parts"]) {
      const original = find(entries, name);
      for (const patch of [
        { rawAclNull: !original.rawAclNull },
        { grants: [] },
        { initial: [[0, "i", original.grants]] },
        { initial: [[1, "e", original.grants]] },
        { grants: [...original.grants, ["10", "0", "UPDATE", false]] },
      ]) {
        const candidate = entries.map((entry) =>
          entry.name === name ? { ...entry, ...patch } : entry,
        );
        assert.equal(matchGatewayTrustSystemAcl(rows(candidate), baseline), false);
      }
    }
  }
});

void test("阶段控制函数、其他系统对象核验和有界行结构均不得绕过", () => {
  const initial = listGatewayTrustExpectedSystemAcl(false);
  const installed = listGatewayTrustExpectedSystemAcl(true);
  assert.equal(installed.length, 137);
  assert.deepEqual(
    installed,
    initial.filter((entry) => entry.oid !== "3441"),
  );
  assert.equal(matchGatewayTrustSystemAcl(rows(initial), true), false);
  assert.equal(matchGatewayTrustSystemAcl(rows(installed), false), false);
  const candidate = initial.map((entry) =>
    entry.oid === "3441"
      ? { ...entry, rawAclNull: false, grants: [["10", "10", "EXECUTE", false]] }
      : entry,
  );
  assert.equal(matchGatewayTrustSystemAcl(rows(candidate), false), false);
  const valid = rows(initial)[0];
  for (const value of [
    null,
    [],
    [valid, valid],
    [{ ...valid, systemAclMatched: false }],
    [{ ...valid, unexpected: true }],
    [{ systemAclMatched: true }],
    ...[null, [], "", "{}", "[null]", "非法 JSON", "x".repeat(256 * 1024 + 1)].map(
      (independentAcl) => [{ systemAclMatched: true, independentAcl }],
    ),
  ]) {
    assert.equal(matchGatewayTrustSystemAcl(value, false), false);
  }
});

void test("固定系统 ACL SQL 保留其余对象比较且读取未经权限过滤的独立证据", () => {
  const exclusion = "\n      AND p.oid <> 'pg_catalog.pg_control_system()'::regprocedure";
  assert.equal(gatewayTrustBaselineSystemAclSql.split(exclusion).length, 3);
  assert.equal(
    gatewayTrustInitialSystemAclSql,
    gatewayTrustBaselineSystemAclSql.replaceAll(exclusion, ""),
  );
  for (const sql of [gatewayTrustInitialSystemAclSql, gatewayTrustBaselineSystemAclSql]) {
    assert.ok(/^SELECT\s/u.test(sql) && !sql.includes(";"));
    assert.equal(sql.split("EXCEPT ALL").length, 3);
    for (const fragment of [
      "s.classid = o.classid AND s.objid = o.objid AND s.subid = o.subid",
      "OR p.proacl IS NOT NULL OR EXISTS",
      "p.proargtypes::text",
      "p.prokind::text",
      "'owner', o.owner::text, 'rawAclNull', o.acl IS NULL",
      "g.grantor::text, g.grantee::text, g.privilege_type, g.is_grantable",
      "i.objsubid, i.privtype::text",
      "WHERE i.classoid = o.classid AND i.objoid = o.objid",
      "FROM pg_catalog.aclexplode(i.initprivs)",
      "n.nspname = 'information_schema'",
      'AS "independentAcl"',
    ])
      assert.ok(sql.includes(fragment), fragment);
  }
});
