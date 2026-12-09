import assert from "node:assert/strict";
import test from "node:test";
import { gatewayTrustDbTarget as target } from "./gateway-trust-db-host.mjs";
import { verifyGatewayTrustDbReadBoundaries } from "./gateway-trust-db-boundary.mjs";

const cluster = "7654321098765432101";
const storageHash = "9ab29293ba3d8ce61b05d057a1bfe85acd0b730793971d16dfaa199d4a514436";
const begin = "BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY";

function identity(role) {
  const owner = role === target.owner;
  return {
    database: target.database, role, sessionRole: role, schema: "pg_catalog",
    version: "190000", systemIdentifier: cluster, backendPid: owner ? 101 : 102,
    recovery: false, readOnly: "on", isolation: "repeatable read", searchPath: "pg_catalog",
    timezone: "UTC", serverEncoding: "UTF8", clientEncoding: "UTF8", standardStrings: "on",
    statementTimeout: "5s", lockTimeout: "1s", idleTimeout: "5s", login: true,
    superuser: owner, createDatabase: owner, createRole: owner, replication: owner,
    bypassRls: owner, inherit: owner, databaseOwner: owner,
    // 初始化角色可作为系统预定义角色授权者；检查角色不得参与成员关系。
    noMemberships: !owner, candidateRolesAbsent: true,
  };
}

function fixture() {
  const calls = [];
  const roles = [];
  const closed = [];
  const state = {
    modify: (role, sql, result) => result,
    close: (role) => {},
    failOpen: false,
    reuse: false,
  };
  let first;
  const open = async (role) => {
    roles.push(role);
    if (state.failOpen) throw new Error("模拟敏感连接串 secret");
    if (state.reuse && first) return first;
    const connection = {
      query: async (sql) => {
        calls.push({ role, sql });
        let result;
        if (sql === begin) result = { command: "BEGIN", rows: [] };
        else if (sql.startsWith("SET LOCAL ")) result = { command: "SET", rows: [] };
        else if (sql.startsWith("SELECT current_database()")) result = { command: "SELECT", rows: [identity(role)] };
        else if (sql.startsWith("SELECT space::text")) result = { command: "SELECT", rows: [{ space: "app", storageHash }] };
        else if (sql.startsWith("SELECT d.datname::text")) {
          assert.equal(role, target.inspector);
          result = { command: "SELECT", rows: ["template1", target.database, "postgres", "template0"].map((name) => ({
            name, connect: name === target.database, extraPrivilege: false, owner: false,
          })) };
        } else if (sql === "ROLLBACK") result = { command: "ROLLBACK", rows: [] };
        else throw new Error("未批准的 SQL");
        return state.modify(role, sql, result);
      },
      close: async () => {
        closed.push(role);
        state.close(role);
      },
    };
    first ??= connection;
    return connection;
  };
  return { calls, roles, closed, state, open };
}

function run(f) {
  return verifyGatewayTrustDbReadBoundaries(f.open, cluster);
}

void test("两种独立连接端口分别执行固定只读事务并确认回滚关闭", async () => {
  const f = fixture();
  const report = await run(f);
  assert.deepEqual(f.roles, [target.owner, target.inspector]);
  assert.deepEqual(f.closed, f.roles);
  for (const role of f.roles) {
    const sql = f.calls.filter((call) => call.role === role).map((call) => call.sql);
    assert.equal(sql[0], begin);
    assert.deepEqual(sql.slice(1, 7), [
      "SET LOCAL statement_timeout = '5s'", "SET LOCAL lock_timeout = '1s'",
      "SET LOCAL idle_in_transaction_session_timeout = '5s'", "SET LOCAL TIME ZONE 'UTC'",
      "SET LOCAL search_path = pg_catalog", "SET LOCAL standard_conforming_strings = on",
    ]);
    assert.equal(sql.at(-1), "ROLLBACK");
    assert.equal(sql.filter((value) => value.startsWith("SELECT current_database()")).length, 2);
    assert.equal(sql.filter((value) => value.startsWith("SELECT space::text")).length, 2);
    assert.equal(sql.length, role === target.owner ? 12 : 14);
    assert.ok(sql.slice(7, -1).every((value) => value.startsWith("SELECT ")));
  }
  assert.equal(report.transactionsRolledBack, true);
  assert.equal(report.connectionsClosed, true);
  assert.equal(report.inspectorDatabasePrivilegesVerified, true);
  for (const key of ["baselineCatalogVerified", "baselineAclVerified", "databaseAdmissionPassed", "planAdmitted", "databaseWriteAdmitted", "productionAdmitted"]) {
    assert.equal(report[key], false);
  }
  assert.ok(!JSON.stringify(report).includes(cluster));
});

void test("非法或缺失集群身份在打开连接之前拒绝", async () => {
  const f = fixture();
  for (const value of ["", "0", "01", "18446744073709551616", "1e10", "secret", null]) {
    await assert.rejects(verifyGatewayTrustDbReadBoundaries(f.open, value), /缺少有效的实际创建集群身份/u);
  }
  assert.deepEqual(f.roles, []);
});

void test("实际库名、角色、主从、版本、事务和会话设置逐项拒绝漂移", async () => {
  const patches = [
    { database: "adui_scada" }, { role: target.inspector }, { sessionRole: target.inspector },
    { schema: "public" }, { systemIdentifier: "1" }, { backendPid: 0 }, { version: "190001" },
    { recovery: true }, { readOnly: "off" }, { isolation: "read committed" },
    { searchPath: "public" }, { timezone: "Asia/Shanghai" }, { serverEncoding: "LATIN1" },
    { clientEncoding: "LATIN1" }, { standardStrings: "off" }, { statementTimeout: "0" },
    { lockTimeout: "0" }, { idleTimeout: "0" }, { login: false }, { databaseOwner: false },
    { candidateRolesAbsent: false }, { superuser: "true" }, { noMemberships: null }, { unknown: "secret" },
  ];
  for (const patch of patches) {
    const f = fixture();
    f.state.modify = (role, sql, result) => sql.startsWith("SELECT current_database()") ? { ...result, rows: [{ ...identity(role), ...patch }] } : result;
    await assert.rejects(run(f), { message: "可信采集数据库身份、角色或只读事务边界不一致" });
    assert.deepEqual(f.roles, [target.owner]);
    assert.deepEqual(f.closed, f.roles);
    assert.equal(f.calls.at(-1).sql, "ROLLBACK");
    assert.ok(!f.calls.some((call) => call.sql.startsWith("SELECT space::text")));
  }
});

void test("低权限检查身份的高权限、成员关系和数据库所有权逐项拒绝", async () => {
  for (const patch of [{ superuser: true }, { createDatabase: true }, { createRole: true },
    { replication: true }, { bypassRls: true }, { inherit: true }, { noMemberships: false }, { databaseOwner: true }]) {
    const f = fixture();
    f.state.modify = (role, sql, result) => role === target.inspector && sql.startsWith("SELECT current_database()") ? { ...result, rows: [{ ...identity(role), ...patch }] } : result;
    await assert.rejects(run(f), /数据库身份、角色或只读事务边界不一致/u);
    assert.deepEqual(f.closed, [target.owner, target.inspector]);
    assert.equal(f.calls.at(-1).sql, "ROLLBACK");
  }
});

void test("基准标记缺失、重复、额外空间、异常字段或存储指纹漂移均拒绝", async () => {
  const good = { space: "app", storageHash };
  for (const rows of [[], [good, good], [good, { space: "other", storageHash }], [{ ...good, storageHash: "bad" }], [{ ...good, unknown: "secret" }]]) {
    const f = fixture();
    f.state.modify = (_role, sql, result) => sql.startsWith("SELECT space::text") ? { ...result, rows } : result;
    await assert.rejects(run(f), { message: "可信采集基准标记缺失、重复或存储指纹不一致" });
    assert.deepEqual(f.closed, [target.owner]);
    assert.equal(f.calls.at(-1).sql, "ROLLBACK");
  }
});

void test("检查身份禁止跨库连接、数据库创建、临时权限和未知数据库", async () => {
  for (const change of [
    (rows) => { rows[0].connect = true; },
    (rows) => { rows[1].connect = false; },
    (rows) => { rows[1].extraPrivilege = true; },
    (rows) => { rows[1].owner = true; },
    (rows) => { rows[0].name = "adui_scada"; },
    (rows) => { rows.push(rows[0]); },
    (rows) => { rows.pop(); },
  ]) {
    const f = fixture();
    f.state.modify = (_role, sql, result) => {
      if (sql.startsWith("SELECT d.datname::text")) change(result.rows);
      return result;
    };
    await assert.rejects(run(f), { message: "可信采集检查身份数据库范围或有效权限不一致" });
    assert.deepEqual(f.closed, f.roles);
    assert.equal(f.calls.at(-1).sql, "ROLLBACK");
  }
});

void test("同一事务后置身份、标记及检查角色权限重新读取并拒绝漂移", async () => {
  for (const kind of ["identity", "marker", "database"]) {
    const f = fixture();
    let reads = 0;
    f.state.modify = (role, sql, result) => {
      const matches = kind === "identity" ? sql.startsWith("SELECT current_database()") :
        kind === "marker" ? sql.startsWith("SELECT space::text") : sql.startsWith("SELECT d.datname::text");
      if (role === target.inspector && matches && ++reads === 2) {
        if (kind === "identity") result.rows[0].backendPid = 999;
        else if (kind === "marker") result.rows[0].storageHash = "bad";
        else result.rows[0].connect = true;
      }
      return result;
    };
    await assert.rejects(run(f), /可信采集/u);
    assert.equal(reads, 2);
    assert.deepEqual(f.closed, f.roles);
    assert.equal(f.calls.at(-1).sql, "ROLLBACK");
  }
});

void test("打开失败和重复连接拒绝，不读取下一身份的目录", async () => {
  const f = fixture();
  f.state.failOpen = true;
  await assert.rejects(run(f), { message: "可信采集独立数据库连接打开失败，内部诊断已脱敏" });
  assert.deepEqual(f.calls, []);
  const g = fixture();
  g.state.reuse = true;
  await assert.rejects(run(g), /两种身份必须使用独立连接/u);
  assert.deepEqual(g.closed, [target.owner]);
  assert.ok(g.calls.every((call) => call.role === target.owner));
});

void test("查询及命令标签异常仍尝试回滚关闭，不回显敏感异常", async () => {
  for (const stage of [begin, "SET LOCAL", "SELECT current_database()", "SELECT space::text"]) {
    for (const mode of ["throw", "tag", "shape"]) {
      const f = fixture();
      f.state.modify = (_role, sql, result) => {
        if (!sql.startsWith(stage)) return result;
        if (mode === "throw") throw new Error("模拟敏感数据 secret");
        if (mode === "tag") return { ...result, command: "COMMIT" };
        return { ...result, rows: null };
      };
      await assert.rejects(run(f), /可信采集只读(?:查询失败|命令结果不一致)/u);
      assert.equal(f.calls.at(-1).sql, "ROLLBACK");
      assert.deepEqual(f.closed, [target.owner]);
      assert.deepEqual(f.roles, [target.owner]);
    }
  }
});

void test("主查询、回滚及关闭故障独立保留固定诊断并禁止继续", async () => {
  const f = fixture();
  f.state.modify = (_role, sql, result) => {
    if (sql.startsWith("SELECT current_database()") || sql === "ROLLBACK") throw new Error("模拟敏感异常 secret");
    return result;
  };
  f.state.close = () => { throw new Error("模拟敏感关闭 secret"); };
  await assert.rejects(run(f), {
    message: "可信采集只读查询失败：身份与事务边界；可信采集只读事务回滚未确认；可信采集数据库连接关闭未确认",
  });
  assert.deepEqual(f.closed, [target.owner]);
  assert.deepEqual(f.roles, [target.owner]);
});

void test("单独回滚标签或连接关闭失败不产生成功报告", async () => {
  for (const mode of ["rollback", "close"]) {
    const f = fixture();
    if (mode === "rollback") f.state.modify = (_role, sql, result) => sql === "ROLLBACK" ? { command: "COMMIT", rows: [] } : result;
    else f.state.close = () => { throw new Error("模拟敏感关闭 secret"); };
    await assert.rejects(run(f), { message: mode === "rollback" ? "可信采集只读事务回滚未确认" : "可信采集数据库连接关闭未确认" });
    assert.deepEqual(f.closed, [target.owner]);
    assert.deepEqual(f.roles, [target.owner]);
  }
});

void test("适配器复用同一行对象也不能掩盖后置连接身份漂移", async () => {
  const f = fixture();
  const shared = identity(target.owner);
  let reads = 0;
  f.state.modify = (role, sql, result) => {
    if (role !== target.owner || !sql.startsWith("SELECT current_database()")) return result;
    if (++reads === 2) shared.backendPid = 999;
    return { ...result, rows: [shared] };
  };
  await assert.rejects(run(f), { message: "可信采集同一事务前后身份发生漂移" });
  assert.equal(reads, 2);
  assert.deepEqual(f.closed, [target.owner]);
  assert.equal(f.calls.at(-1).sql, "ROLLBACK");
});
