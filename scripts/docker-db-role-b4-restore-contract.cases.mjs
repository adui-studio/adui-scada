import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createCatalogSnapshot,
  logicalKeycloakGraph,
  verifyRestoredCatalogContract,
} from "./docker-db-role-b4-restore-contract.mjs";

const marker = "a".repeat(64);
const sourcePlan = "b".repeat(64);
const scadaFingerprint = "c".repeat(64);
const targetPlan = "d".repeat(64);
const targetIsolation = "e".repeat(64);
const db = "adui_scada";
function guard(database, cluster) {
  return [
    {
      database,
      user: "adui_scada",
      sessionUser: "adui_scada",
      version: "190000",
      readOnly: "on",
      defaultReadOnly: "on",
      isolation: "repeatable read",
      cluster,
      primary: true,
      exclusive: true,
      locked: true,
    },
  ];
}
function output(database, cluster, script, rows, options = {}) {
  assert.ok(script.startsWith("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;\n"));
  assert.ok(script.endsWith("ROLLBACK;\n"));
  assert.equal(script.split("pg_try_advisory_xact_lock_shared").length, 3);
  const first = guard(database, cluster);
  const last = guard(database, cluster);
  if (options.badGuard) last[0].locked = false;
  const payloads = script.split("SELECT COALESCE(json_agg(row_to_json(q))").slice(2, -1);
  return (
    [first, ...payloads.map((sql, index) => rows(sql, index)), last]
      .map((row) => JSON.stringify(row))
      .join("\n") + "\n"
  );
}

void test("目录查询计划整批在只读事务复验并允许结果行顺序变化", () => {
  const calls = [];
  const snapshot = createCatalogSnapshot({
    database: db,
    cluster: "123",
    execute: (script) => {
      calls.push(script);
      return output(db, "123", script, (sql) =>
        sql.includes("SELECT 2")
          ? [{ v: 2 }]
          : calls.length === 3
            ? [{ v: 3 }, { v: 1 }]
            : [{ v: 1 }, { v: 3 }],
      );
    },
  });
  assert.deepEqual(snapshot.client.query("SELECT 1").rows, [{ v: 1 }, { v: 3 }]);
  snapshot.query("第二项", "SELECT 2;");
  assert.equal(snapshot.confirm(), 2);
  assert.ok(calls[2].includes("(SELECT 1) q;") && calls[2].includes("(SELECT 2) q;"));
  assert.throws(() => snapshot.client.query("SELECT 1"), /已结束/u);
});

void test("整批查询返回不同目录证据时拒绝核验", () => {
  let count = 0;
  const snapshot = createCatalogSnapshot({
    database: db,
    cluster: "123",
    execute: (script) => output(db, "123", script, () => [{ v: ++count }]),
  });
  snapshot.client.query("SELECT 1");
  assert.throws(() => snapshot.confirm(), /复验发生变化/u);
});

void test("固定查询参数、只读语句边界和独占维护锁均失败关闭", () => {
  const snapshot = createCatalogSnapshot({
    database: db,
    cluster: "123",
    execute: (script) => {
      assert.ok(script.includes("ARRAY['public','prisma_contract']::text[]"));
      return output(db, "123", script, () => [], { badGuard: true });
    },
  });
  for (const sql of ["UPDATE x SET y=1", "SELECT 1; SELECT 2", "SELECT $2"])
    assert.throws(() => snapshot.client.query(sql), /只读查询/u);
  assert.throws(() => snapshot.client.query("SELECT $1::text[]", [["其他"]]), /参数超出/u);
  assert.throws(
    () => snapshot.client.query("SELECT $1::text[]", [["public", "prisma_contract"]]),
    /维护锁/u,
  );
});

function graph(base, parent = "realm") {
  const object = (kind, offset, name, parentOffset) => ({
    kind,
    oid: String(base + offset),
    name,
    owner: "adui_scada",
    clean: true,
    parent: parentOffset === null ? null : String(base + parentOffset),
  });
  return [
    object("table", 0, parent, null),
    object("index", 1, parent + "_idx", 0),
    object("toast", 2, "pg_toast_" + base, 0),
    object("toastIndex", 3, "pg_toast_" + base + "_index", 2),
    object("rowType", 4, parent, 0),
    object("arrayType", 5, "_" + parent, 4),
  ];
}

void test("逻辑对象图不依赖跨集群物理标识，但保留名称、所有者和依赖", () => {
  const source = graph(100);
  const target = graph(200).reverse();
  assert.deepEqual(logicalKeycloakGraph(source), logicalKeycloakGraph(target));
  assert.notDeepEqual(logicalKeycloakGraph(source), logicalKeycloakGraph(graph(200, "client")));
  const changed = graph(200);
  changed[1].owner = "其他角色";
  assert.notDeepEqual(logicalKeycloakGraph(source), logicalKeycloakGraph(changed));
  changed[1].parent = "999";
  assert.throws(() => logicalKeycloakGraph(changed), /依赖缺失/u);
});

function fixture(options = {}) {
  const calls = [];
  const values = new Map([
    ["isolation-fingerprint", "f".repeat(64)],
    ["keycloak-plan-fingerprint", sourcePlan],
    ["scada-catalog-fingerprint", scadaFingerprint],
  ]);
  const helpers = {
    async readInstalledCandidate(query, context) {
      await query("固定图", "SELECT 1 AS graph");
      const source = context.identity.systemIdentifier === "123";
      return {
        report: {
          planFingerprint: source ? (options.badSource ? "0".repeat(64) : sourcePlan) : targetPlan,
        },
        inventory: source
          ? (options.sourceInventory ?? graph(100))
          : (options.targetInventory ?? graph(200, options.badGraph ? "client" : "realm")),
      };
    },
    async verifyIdentity(client) {
      await client.query("SELECT 2 AS identity");
    },
    async readBusinessDirectory(client) {
      await client.query("SELECT $1::text[] AS schemas", [["public", "prisma_contract"]]);
    },
    async readIsolation(query) {
      await query("固定隔离", "SELECT 3 AS isolation");
      return [];
    },
    reviewIsolation() {
      return { planFingerprint: targetIsolation };
    },
    async verifyCompleted({ scadaQuery, keycloakQuery, context, expectedKeycloakPlanFingerprint }) {
      assert.equal(context.identity.systemIdentifier, "456");
      assert.equal(context.isolationFingerprint, targetIsolation);
      assert.equal(expectedKeycloakPlanFingerprint, targetPlan);
      await scadaQuery("固定权限", "SELECT 4 AS permissions");
      await keycloakQuery("固定所有权", "SELECT 5 AS ownership");
      return {
        status: "B4_DUAL_CATALOG_PROJECTION_MATCHED",
        scada: {
          baseCatalogFingerprint: options.badScada ? marker : scadaFingerprint,
          installedCatalogMatched: true,
        },
        keycloak: {
          ownerProjectionMatched: true,
          rolePrivilegesMatched: true,
          catalogFingerprint: targetPlan,
        },
        catalogFingerprint: targetIsolation,
        databaseWritten: false,
        admissionPassed: false,
      };
    },
  };
  const execute = (side, database, script) => {
    calls.push({ side, database, script });
    const graphReads = calls.filter(
      (call) => call.side === side && call.script.includes("SELECT 1 AS graph"),
    ).length;
    return output(database, side === "source" ? "123" : "456", script, (sql) => {
      if (sql.includes("prisma_contract.marker")) return [{ hash: marker }];
      const changed =
        side === options.unstableGraphSide && graphReads > 1 && sql.includes("SELECT 1 AS graph");
      return [{ ok: !changed }];
    });
  };
  const run = () =>
    verifyRestoredCatalogContract(
      { sourceCluster: "123", targetCluster: "456", values, port: "18443", execute },
      helpers,
    );
  return { calls, run };
}

void test("复用既有契约检查并按目标物理身份生成新指纹，四组只读快照均复验", async () => {
  const f = fixture();
  const report = await f.run();
  assert.equal(report.status, "B4_RESTORED_PERMISSION_CATALOG_MATCHED");
  assert.equal(report.targetKeycloakPlanFingerprint, targetPlan);
  assert.equal(report.targetScadaCatalogFingerprint, scadaFingerprint);
  assert.deepEqual(report.snapshotQueryCounts, [1, 1, 6, 4]);
  assert.equal(report.targetNativeStrictVerificationExecuted, false);
  assert.equal(report.admissionPassed, false);
  assert.equal(JSON.stringify(report).includes("realm"), false);
});

void test("原审批指纹、目标对象图或 SCADA 契约不一致均拒绝通过", async () => {
  for (const options of [{ badSource: true }, { badGraph: true }, { badScada: true }])
    await assert.rejects(fixture(options).run());
});

const graphDiagnosticPrefix =
  "恢复权限契约目标 Keycloak 对象图失败；恢复库 Keycloak 逻辑对象图不一致；差异计数：";
const graphQueryCount = (f, side) =>
  f.calls.filter((call) => call.side === side && call.script.includes("SELECT 1 AS graph")).length;
const withoutToast = (inventory) =>
  inventory.filter((row) => !["toast", "toastIndex"].includes(row.kind));

async function readGraphDiagnostic(f) {
  let evidence;
  await assert.rejects(f.run(), (error) => {
    assert.ok(error.message.startsWith(graphDiagnosticPrefix));
    assert.doesNotMatch(error.message, /realm|client|pg_toast_|adui_scada|隐藏索引/u);
    evidence = JSON.parse(error.message.slice(graphDiagnosticPrefix.length));
    return true;
  });
  assert.equal(graphQueryCount(f, "source"), 2);
  assert.equal(graphQueryCount(f, "target"), 2);
  assert.equal(
    f.calls.some((call) => call.script.includes("SELECT 4 AS permissions")),
    false,
  );
  assert.ok(Array.isArray(evidence));
  assert.deepEqual(
    evidence.map((entry) => entry.kind),
    ["table", "index", "toast", "toastIndex", "rowType", "arrayType"],
  );
  return Object.fromEntries(evidence.map((entry) => [entry.kind, entry]));
}

void test("缺失 TOAST 对象只报告固定类型数量与依赖差异且不放宽门禁", async () => {
  const evidence = await readGraphDiagnostic(
    fixture({ targetInventory: withoutToast(graph(200)) }),
  );
  for (const kind of ["toast", "toastIndex"]) {
    assert.deepEqual(evidence[kind], {
      kind,
      sourceCount: 1,
      targetCount: 0,
      graph: { sourceOnly: 1, targetOnly: 0 },
      names: null,
      parents: { sourceOnly: 1, targetOnly: 0 },
    });
  }
  for (const kind of ["table", "index", "rowType", "arrayType"])
    assert.deepEqual(evidence[kind].graph, { sourceOnly: 0, targetOnly: 0 });
});

void test("对象总数相等仍能区分名称与父对象差异且不回显目录名称", async () => {
  const sourceInventory = [...graph(100), ...withoutToast(graph(300, "client"))];
  const targetInventory = [...withoutToast(graph(200)), ...graph(400, "client")];
  const targetIndex = targetInventory.find((row) => row.kind === "index" && row.parent === "200");
  assert.ok(targetIndex);
  targetIndex.name = "隐藏索引";
  const evidence = await readGraphDiagnostic(fixture({ sourceInventory, targetInventory }));
  assert.deepEqual(evidence.index.graph, { sourceOnly: 1, targetOnly: 1 });
  assert.deepEqual(evidence.index.names, { sourceOnly: 1, targetOnly: 1 });
  assert.deepEqual(evidence.index.parents, { sourceOnly: 0, targetOnly: 0 });
  for (const kind of ["toast", "toastIndex"]) {
    assert.equal(evidence[kind].sourceCount, evidence[kind].targetCount);
    assert.deepEqual(evidence[kind].graph, { sourceOnly: 1, targetOnly: 1 });
    assert.deepEqual(evidence[kind].parents, { sourceOnly: 1, targetOnly: 1 });
    assert.equal(evidence[kind].names, null);
  }
});

void test("任一侧差异证据复验漂移仍独立复核两侧且拒绝输出计数", async () => {
  for (const unstableGraphSide of ["source", "target"]) {
    const f = fixture({ badGraph: true, unstableGraphSide });
    await assert.rejects(f.run(), (error) => {
      assert.match(error.message, /逻辑对象图不一致；差异证据未通过只读复验/u);
      assert.doesNotMatch(error.message, /差异计数|realm|client/u);
      return true;
    });
    assert.equal(graphQueryCount(f, "source"), 2);
    assert.equal(graphQueryCount(f, "target"), 2);
    assert.equal(
      f.calls.some((call) => call.script.includes("SELECT 4 AS permissions")),
      false,
    );
  }
});
