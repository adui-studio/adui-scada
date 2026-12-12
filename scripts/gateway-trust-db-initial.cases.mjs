import assert from "node:assert/strict";
import test from "node:test";
import { gatewayTrustBootstrap as target } from "./gateway-trust-db-bootstrap.mjs";
import { emptySql, emptyKeys } from "./prisma8-fresh-empty-preflight.mjs";
import {
  listGatewayTrustInitialStatements,
  verifyGatewayTrustInitialConnection,
} from "./gateway-trust-db-initial.mjs";

const cluster = "7654321098765432101";
const selects = listGatewayTrustInitialStatements().filter(
  (statement) => statement.command === "SELECT",
);
function identity() {
  return {
    database: target.database,
    role: target.owner,
    sessionRole: target.owner,
    version: "190000",
    systemIdentifier: cluster,
    backendPid: 101,
    scramAuthenticated: true,
    loopback: true,
    readBoundaryMatched: true,
    serverSettingsMatched: true,
  };
}
function fixture() {
  const calls = [];
  const state = { closes: 0, modify: (sql, result) => result, closeFails: false };
  return {
    calls,
    state,
    connection: {
      async query(sql) {
        calls.push(sql);
        const entry = listGatewayTrustInitialStatements().find((item) => item.sql === sql);
        assert.ok(entry);
        let rows = [];
        if (sql === selects[0]?.sql) rows = [identity()];
        else if (sql === selects[1]?.sql)
          rows = [
            {
              initialRolesMatched: true,
              initialDatabasesMatched: true,
              initialLocaleMatched: true,
              initialSchemasMatched: true,
              initialPublicAclMatched: true,
              noRoleSettings: true,
              noOtherClientSessions: true,
              noPreparedTransactions: true,
              noReplicationSlots: true,
            },
          ];
        else if (sql === selects[2]?.sql) rows = [{ hbaFileMatched: true }];
        else if (sql === emptySql)
          rows = [Object.fromEntries(emptyKeys.map((key) => [key, false]))];
        return state.modify(sql, { command: entry.command, rows });
      },
      async close() {
        state.closes += 1;
        if (state.closeFails) throw new Error("模拟敏感诊断 secret");
      },
    },
  };
}

void test("初始核验仅使用固定只读语句并复用二十三类空库目录", () => {
  const statements = listGatewayTrustInitialStatements();
  assert.equal(statements.length, 12);
  assert.equal(new Set(statements.map((item) => item.sql)).size, statements.length);
  assert.equal(statements[0]?.command, "BEGIN");
  assert.equal(statements.at(-1)?.sql, "ROLLBACK");
  assert.equal(selects.length, 4);
  assert.equal(selects[3]?.sql, emptySql);
  assert.equal(emptyKeys.length, 23);
  assert.ok(selects[0]?.sql.includes("system_user = 'scram-sha-256:" + target.owner));
  assert.ok(selects[1]?.sql.includes("left(rolpassword, 14) = 'SCRAM-SHA-256$'"));
  assert.ok(selects[2]?.sql.includes("pg_catalog.pg_hba_file_rules"));
  assert.ok(selects[1]?.sql.includes("pg_catalog.pg_namespace"));
  assert.ok(selects[1]?.sql.includes("pg_database_owner"));
  assert.ok(selects[1]?.sql.includes("pg_catalog.aclexplode(n.nspacl)"));
  assert.ok(selects[1]?.sql.includes("datcollate = 'en_US.utf8' AND datctype = 'en_US.utf8'"));
  assert.ok(statements.every(({ sql }) => !sql.includes(";") && !sql.includes("\\")));
});

void test("替身查询端口的两次证据一致且回滚关闭后才返回有限初始报告", async () => {
  const f = fixture();
  const report = await verifyGatewayTrustInitialConnection(f.connection);
  assert.equal(report.systemIdentifier, cluster);
  assert.equal(report.ownerScramVerified, true);
  assert.equal(report.checkedEmptyCategories, 23);
  assert.equal(report.hbaFileChecked, true);
  assert.equal(report.initialSchemasChecked, true);
  assert.equal(report.initialPublicAclChecked, true);
  assert.equal(report.initialLocaleChecked, true);
  assert.equal(report.transactionRolledBack, true);
  assert.equal(report.transportClosed, true);
  assert.deepEqual(f.calls, [
    ...listGatewayTrustInitialStatements()
      .filter((item) => item.command !== "ROLLBACK")
      .map((item) => item.sql),
    ...selects.map((item) => item.sql),
    "ROLLBACK",
  ]);
  assert.equal(f.state.closes, 1);
  for (const field of [
    "inspectorAuthenticated",
    "baselineCatalogVerified",
    "baselineAclVerified",
    "databaseBackendsReclaimed",
    "databaseAdmissionPassed",
    "planAdmitted",
    "databaseWriteAdmitted",
    "productionAdmitted",
  ])
    assert.equal(report[field], false);
});

void test("安装身份、SCRAM、回环、事务及集群 ID 异常均拒绝并回滚关闭", async () => {
  for (const patch of [
    { database: "postgres" },
    { role: target.inspector },
    { sessionRole: target.inspector },
    { version: "190001" },
    { systemIdentifier: "0" },
    { systemIdentifier: "18446744073709551616" },
    { systemIdentifier: 1 },
    { backendPid: 0 },
    { scramAuthenticated: false },
    { loopback: null },
    { readBoundaryMatched: false },
    { serverSettingsMatched: false },
    { extra: "secret" },
  ]) {
    const f = fixture();
    f.state.modify = (sql, result) =>
      sql === selects[0]?.sql ? { ...result, rows: [{ ...identity(), ...patch }] } : result;
    await assert.rejects(verifyGatewayTrustInitialConnection(f.connection), /实际安装身份与集群/u);
    assert.equal(f.calls.at(-1), "ROLLBACK");
    assert.equal(f.state.closes, 1);
  }
});

void test("初始角色、四库、HBA 或其他集群目录状态异常拒绝", async () => {
  for (const key of [
    "initialRolesMatched",
    "initialDatabasesMatched",
    "initialLocaleMatched",
    "initialSchemasMatched",
    "initialPublicAclMatched",
    "noRoleSettings",
    "noOtherClientSessions",
    "noPreparedTransactions",
    "noReplicationSlots",
    "hbaFileMatched",
  ]) {
    const f = fixture();
    f.state.modify = (sql, result) =>
      result.rows[0] && key in result.rows[0]
        ? { ...result, rows: [{ ...result.rows[0], [key]: false }] }
        : result;
    await assert.rejects(
      verifyGatewayTrustInitialConnection(f.connection),
      /初始集群目录|固定 HBA 文件/u,
    );
    assert.equal(f.state.closes, 1);
  }
});

void test("二十三类空库目录逐项拒绝且不允许缺项或额外字段", async () => {
  for (const key of [...emptyKeys, "unknown"]) {
    const f = fixture();
    f.state.modify = (sql, result) =>
      sql === emptySql ? { ...result, rows: [{ ...result.rows[0], [key]: true }] } : result;
    await assert.rejects(verifyGatewayTrustInitialConnection(f.connection), /二十三类空库目录/u);
    assert.equal(f.state.closes, 1);
  }
  const f = fixture();
  f.state.modify = (sql, result) => (sql === emptySql ? { ...result, rows: [{}] } : result);
  await assert.rejects(verifyGatewayTrustInitialConnection(f.connection), /二十三类空库目录/u);
});

void test("同一事务第二次集群或后端身份变化拒绝", async () => {
  for (const patch of [{ systemIdentifier: "7654321098765432102" }, { backendPid: 102 }]) {
    const f = fixture();
    let reads = 0;
    f.state.modify = (sql, result) =>
      sql === selects[0]?.sql && ++reads === 2
        ? { ...result, rows: [{ ...identity(), ...patch }] }
        : result;
    await assert.rejects(verifyGatewayTrustInitialConnection(f.connection), /同一事务身份漂移/u);
    assert.equal(f.state.closes, 1);
  }
});

void test("查询及回滚关闭异常保留固定诊断，不回显原始异常或冒充成功", async () => {
  const f = fixture();
  f.state.closeFails = true;
  f.state.modify = (sql, result) => {
    if (sql === selects[0]?.sql || sql === "ROLLBACK") throw new Error("模拟敏感诊断 secret");
    return result;
  };
  await assert.rejects(verifyGatewayTrustInitialConnection(f.connection), {
    message:
      "可信采集初始数据库查询失败：实际安装身份与集群；可信采集初始数据库回滚未确认；可信采集初始数据库传输关闭未确认",
  });
  assert.equal(f.calls.at(-1), "ROLLBACK");
  assert.equal(f.state.closes, 1);
});

void test("第二轮初始目录缺失或漂移不能沿用第一轮通过证据", async () => {
  for (const key of ["initialSchemasMatched", "initialPublicAclMatched", "initialLocaleMatched"]) {
    const f = fixture();
    let reads = 0;
    f.state.modify = (sql, result) =>
      sql === selects[1]?.sql && ++reads === 2
        ? { ...result, rows: [{ ...result.rows[0], [key]: null }] }
        : result;
    await assert.rejects(verifyGatewayTrustInitialConnection(f.connection), /初始集群目录/u);
    assert.equal(f.calls.at(-1), "ROLLBACK");
    assert.equal(f.state.closes, 1);
  }
});
