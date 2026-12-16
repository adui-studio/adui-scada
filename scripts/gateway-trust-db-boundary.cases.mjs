import assert from "node:assert/strict";
import test from "node:test";
import { listGatewayTrustExpectedSystemAcl } from "./gateway-trust-db-native-system-acl.mjs";
import { gatewayTrustDbTarget as target } from "./gateway-trust-db-host.mjs";
import {
  listGatewayTrustReadStatements,
  verifyGatewayTrustDbReadBoundaries,
} from "./gateway-trust-db-boundary.mjs";
import { loadGatewayTrustBaselineQueries } from "./gateway-trust-db-baseline.mjs";

const cluster = "7654321098765432101";
const storageHash = "9ab29293ba3d8ce61b05d057a1bfe85acd0b730793971d16dfaa199d4a514436";
const begin = "BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY";

function identity(role) {
  const owner = role === target.owner;
  return {
    database: target.database,
    role,
    sessionRole: role,
    schema: "pg_catalog",
    version: "190000",
    systemIdentifier: cluster,
    backendPid: owner ? 101 : 102,
    recovery: false,
    scramAuthenticated: true,
    loopback: true,
    readOnly: "on",
    isolation: "repeatable read",
    searchPath: "pg_catalog",
    timezone: "UTC",
    serverEncoding: "UTF8",
    clientEncoding: "UTF8",
    standardStrings: "on",
    statementTimeout: "5s",
    lockTimeout: "1s",
    idleTimeout: "5s",
    login: true,
    superuser: owner,
    createDatabase: owner,
    createRole: owner,
    replication: owner,
    bypassRls: owner,
    inherit: owner,
    databaseOwner: owner,
    // 初始化角色可作为系统预定义角色授权者；检查角色不得参与成员关系。
    noMemberships: !owner,
    candidateRolesAbsent: true,
  };
}

const baselineColumns = Object.freeze({
  scada_projects: "tenant_id project_id head_revision created_at updated_at",
  scada_project_grants: "tenant_id project_id subject_id permission",
  scada_project_versions:
    "tenant_id project_id revision snapshot content_hash created_by created_at",
  scada_project_audit: "event_id tenant_id project_id revision actor_id action created_at",
  scada_project_release_state:
    "tenant_id project_id released_revision released_content_hash release_generation last_release_event_id updated_at",
  scada_project_release_events:
    "event_id tenant_id project_id generation action from_revision from_content_hash to_revision to_content_hash actor_id idempotency_key request_semantic_hash created_at",
  scada_identities: "tenant_id subject_id status created_at updated_at",
  scada_auth_sessions:
    "session_id tenant_id subject_id token_hash issued_at expires_at revoked_at csrf_token_hash",
  scada_external_identities: "issuer subject tenant_id subject_id created_at",
  scada_oidc_transactions:
    "state_hash issuer nonce verifier_ciphertext browser_binding_hash return_path created_at expires_at consumed_at",
  scada_tag_history_batches:
    "tenant_id project_id stream_id batch_sequence format_version record_count created_at",
  scada_tag_history_records:
    "tenant_id project_id stream_id batch_sequence ordinal tag_id timestamp_ms payload",
});

function catalogRows(sql, role) {
  const flags = { aclMatched: true };
  if (sql.startsWith("SELECT r.rolname::text AS owner, d.datname")) {
    return [target.database, "postgres", "template0", "template1"].map((name) => ({
      name,
      owner: target.owner,
      ...flags,
    }));
  }
  if (sql.startsWith("SELECT n.nspname::text AS name")) {
    return ["public", "prisma_contract"].map((name) => ({
      name,
      owner: name === "public" ? "pg_database_owner" : target.owner,
      usage: true,
      extraPrivilege: false,
      ...flags,
    }));
  }
  if (sql.startsWith("SELECT n.nspname::text AS schema, c.relname::text AS name")) {
    return [
      ...Object.keys(baselineColumns).map((name) => ({ schema: "public", name })),
      { schema: "prisma_contract", name: "marker" },
    ].map((item) => ({
      ...item,
      kind: "r",
      owner: target.owner,
      rls: false,
      forceRls: false,
      access: false,
      ...flags,
    }));
  }
  if (sql.startsWith('SELECT n.nspname::text AS schema, c.relname::text AS "table"')) {
    return [
      ...Object.entries(baselineColumns).flatMap(([table, names]) =>
        names.split(" ").map((name) => ({
          schema: "public",
          table,
          name,
          select: false,
          extraPrivilege: false,
          ...flags,
        })),
      ),
      ...[
        "space",
        "core_hash",
        "profile_hash",
        "contract_json",
        "canonical_version",
        "updated_at",
        "app_tag",
        "meta",
        "invariants",
      ].map((name) => ({
        schema: "prisma_contract",
        table: "marker",
        name,
        select: ["space", "core_hash"].includes(name),
        extraPrivilege: false,
        ...flags,
      })),
    ];
  }
  if (sql.startsWith("SELECT r.rolname::text AS owner, p.prosecdef")) {
    return [
      { owner: target.owner, securityDefiner: false, execute: true, grantable: false, ...flags },
    ];
  }
  if (sql.startsWith("SELECT d.deptype::text AS kind")) {
    return [
      "database",
      "public-schema",
      "marker-schema",
      "marker-space",
      "marker-hash",
      "cluster-function",
    ].map((object) => ({ kind: "a", object }));
  }
  if (sql.startsWith("SELECT r.rolname::text AS role, m.rolname")) {
    return ["pg_read_all_settings", "pg_read_all_stats", "pg_stat_scan_tables"].map((role) => ({
      role,
      member: "pg_monitor",
      grantor: target.owner,
      admin: false,
      inherit: true,
      setRole: true,
    }));
  }
  if (sql.includes('AS "empty"') && sql.includes("FROM ONLY public.")) {
    assert.equal(role, target.owner);
    return Object.keys(baselineColumns).map((name) => ({ name, empty: true }));
  }
  if (sql.includes('AS "systemAclMatched"')) {
    assert.equal(role, target.owner);
    return [
      {
        systemAclMatched: true,
        independentAcl: JSON.stringify(listGatewayTrustExpectedSystemAcl(true)),
      },
    ];
  }
  if (sql.includes('AS "fixedRolesWithPasswords"')) {
    assert.equal(role, target.owner);
    return [
      {
        fixedRolesWithPasswords: true,
        bootstrapOwner: true,
        noDefaultAcl: true,
        noRoleSettings: true,
        noUserRoutines: true,
        noUserTriggers: true,
        noPolicies: true,
        noEventTriggers: true,
        noForeignObjects: true,
        noReplicationObjects: true,
        fixedExtension: true,
        noDroppedColumns: true,
      },
    ];
  }
  const baseline = loadGatewayTrustBaselineQueries().find((query) => query.sql === sql);
  if (baseline) return baseline.expected;
  throw new Error("未批准的 SQL");
}

function fixture() {
  const calls = [];
  const roles = [];
  const closed = [];
  const state = {
    modify: (role, sql, result) => result,
    close: (_role) => {},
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
        else if (sql.startsWith("SELECT current_database()"))
          result = { command: "SELECT", rows: [identity(role)] };
        else if (sql.startsWith("SELECT space::text"))
          result = { command: "SELECT", rows: [{ space: "app", storageHash }] };
        else if (sql.startsWith("SELECT d.datname::text")) {
          assert.equal(role, target.inspector);
          result = {
            command: "SELECT",
            rows: ["template1", target.database, "postgres", "template0"].map((name) => ({
              name,
              connect: name === target.database,
              extraPrivilege: false,
              owner: false,
            })),
          };
        } else if (sql === "ROLLBACK") result = { command: "ROLLBACK", rows: [] };
        else result = { command: "SELECT", rows: catalogRows(sql, role) };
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
      "SET LOCAL statement_timeout = '5s'",
      "SET LOCAL lock_timeout = '1s'",
      "SET LOCAL idle_in_transaction_session_timeout = '5s'",
      "SET LOCAL TIME ZONE 'UTC'",
      "SET LOCAL search_path = pg_catalog",
      "SET LOCAL standard_conforming_strings = on",
    ]);
    assert.equal(sql.at(-1), "ROLLBACK");
    assert.equal(sql.filter((value) => value.startsWith("SELECT current_database()")).length, 2);
    assert.equal(sql.filter((value) => value.startsWith("SELECT space::text")).length, 2);
    assert.equal(sql.length, role === target.owner ? 46 : 42);
    const allowed = listGatewayTrustReadStatements(role).map((statement) => statement.sql);
    assert.equal(new Set(allowed).size, allowed.length);
    assert.ok(sql.every((statement) => allowed.includes(statement)));
    assert.ok(allowed.every((statement) => sql.includes(statement)));
    assert.ok(allowed.every((statement) => !statement.includes(";") && !statement.includes("\\")));
    for (const query of loadGatewayTrustBaselineQueries()) {
      assert.equal(sql.filter((value) => value === query.sql).length, 2);
    }
    assert.ok(sql.slice(7, -1).every((value) => /^SELECT\s/u.test(value)));
  }
  assert.equal(report.transactionsRolledBack, true);
  assert.equal(report.connectionsClosed, true);
  assert.equal(report.inspectorDatabasePrivilegesVerified, true);
  assert.equal(report.physicalInventoryChecked, true);
  assert.equal(report.selectedAclChecked, true);
  assert.equal(report.ownerCatalogGuardChecked, true);
  assert.equal(report.baselineConstraintsIndexesCommentsChecked, true);
  assert.equal(report.baselinePhysicalColumnDefinitionsChecked, true);
  assert.equal(report.markerDefinitionChecked, true);
  assert.equal(report.inspectorSharedDependenciesChecked, true);
  assert.equal(report.clusterMembershipsChecked, true);
  assert.equal(report.selectedSystemAclChecked, true);
  assert.equal(report.ownerEmptyDataChecked, true);
  assert.match(report.catalogFingerprint, /^[0-9a-f]{64}$/u);
  for (const key of [
    "baselineCatalogVerified",
    "baselineAclVerified",
    "databaseAdmissionPassed",
    "planAdmitted",
    "databaseWriteAdmitted",
    "productionAdmitted",
  ]) {
    assert.equal(report[key], false);
  }
  assert.ok(!JSON.stringify(report).includes(cluster));
});

void test("非法或缺失集群身份在打开连接之前拒绝", async () => {
  const f = fixture();
  for (const value of ["", "0", "01", "18446744073709551616", "1e10", "secret", null]) {
    await assert.rejects(
      verifyGatewayTrustDbReadBoundaries(f.open, value),
      /缺少有效的实际创建集群身份/u,
    );
  }
  assert.deepEqual(f.roles, []);
});

void test("实际库名、角色、主从、版本、事务和会话设置逐项拒绝漂移", async () => {
  const patches = [
    { database: "adui_scada" },
    { role: target.inspector },
    { sessionRole: target.inspector },
    { schema: "public" },
    { systemIdentifier: "1" },
    { backendPid: 0 },
    { version: "190001" },
    { recovery: true },
    { scramAuthenticated: false },
    { loopback: false },
    { readOnly: "off" },
    { isolation: "read committed" },
    { searchPath: "public" },
    { timezone: "Asia/Shanghai" },
    { serverEncoding: "LATIN1" },
    { clientEncoding: "LATIN1" },
    { standardStrings: "off" },
    { statementTimeout: "0" },
    { lockTimeout: "0" },
    { idleTimeout: "0" },
    { login: false },
    { databaseOwner: false },
    { candidateRolesAbsent: false },
    { superuser: "true" },
    { noMemberships: null },
    { unknown: "secret" },
  ];
  for (const patch of patches) {
    const f = fixture();
    f.state.modify = (role, sql, result) =>
      sql.startsWith("SELECT current_database()")
        ? { ...result, rows: [{ ...identity(role), ...patch }] }
        : result;
    await assert.rejects(run(f), { message: "可信采集数据库身份、角色或只读事务边界不一致" });
    assert.deepEqual(f.roles, [target.owner]);
    assert.deepEqual(f.closed, f.roles);
    assert.equal(f.calls.at(-1).sql, "ROLLBACK");
    assert.ok(!f.calls.some((call) => call.sql.startsWith("SELECT space::text")));
  }
});

void test("低权限检查身份的高权限、成员关系和数据库所有权逐项拒绝", async () => {
  for (const patch of [
    { superuser: true },
    { createDatabase: true },
    { createRole: true },
    { replication: true },
    { bypassRls: true },
    { inherit: true },
    { noMemberships: false },
    { databaseOwner: true },
    { scramAuthenticated: false },
    { loopback: false },
  ]) {
    const f = fixture();
    f.state.modify = (role, sql, result) =>
      role === target.inspector && sql.startsWith("SELECT current_database()")
        ? { ...result, rows: [{ ...identity(role), ...patch }] }
        : result;
    await assert.rejects(run(f), /数据库身份、角色或只读事务边界不一致/u);
    assert.deepEqual(f.closed, [target.owner, target.inspector]);
    assert.equal(f.calls.at(-1).sql, "ROLLBACK");
  }
});

void test("基准标记缺失、重复、额外空间、异常字段或存储指纹漂移均拒绝", async () => {
  const good = { space: "app", storageHash };
  for (const rows of [
    [],
    [good, good],
    [good, { space: "other", storageHash }],
    [{ ...good, storageHash: "bad" }],
    [{ ...good, unknown: "secret" }],
  ]) {
    const f = fixture();
    f.state.modify = (_role, sql, result) =>
      sql.startsWith("SELECT space::text") ? { ...result, rows } : result;
    await assert.rejects(run(f), { message: "可信采集基准标记缺失、重复或存储指纹不一致" });
    assert.deepEqual(f.closed, [target.owner]);
    assert.equal(f.calls.at(-1).sql, "ROLLBACK");
  }
});

void test("检查身份禁止跨库连接、数据库创建、临时权限和未知数据库", async () => {
  for (const change of [
    (rows) => {
      rows[0].connect = true;
    },
    (rows) => {
      rows[1].connect = false;
    },
    (rows) => {
      rows[1].extraPrivilege = true;
    },
    (rows) => {
      rows[1].owner = true;
    },
    (rows) => {
      rows[0].name = "adui_scada";
    },
    (rows) => {
      rows.push(rows[0]);
    },
    (rows) => {
      rows.pop();
    },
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
      const matches =
        kind === "identity"
          ? sql.startsWith("SELECT current_database()")
          : kind === "marker"
            ? sql.startsWith("SELECT space::text")
            : sql.startsWith("SELECT d.datname::text");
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
    if (sql.startsWith("SELECT current_database()") || sql === "ROLLBACK")
      throw new Error("模拟敏感异常 secret");
    return result;
  };
  f.state.close = () => {
    throw new Error("模拟敏感关闭 secret");
  };
  await assert.rejects(run(f), {
    message:
      "可信采集只读查询失败：身份与事务边界；可信采集只读事务回滚未确认；可信采集数据库连接关闭未确认",
  });
  assert.deepEqual(f.closed, [target.owner]);
  assert.deepEqual(f.roles, [target.owner]);
});

void test("单独回滚标签或连接关闭失败不产生成功报告", async () => {
  for (const mode of ["rollback", "close"]) {
    const f = fixture();
    if (mode === "rollback")
      f.state.modify = (_role, sql, result) =>
        sql === "ROLLBACK" ? { command: "COMMIT", rows: [] } : result;
    else
      f.state.close = () => {
        throw new Error("模拟敏感关闭 secret");
      };
    await assert.rejects(run(f), {
      message: mode === "rollback" ? "可信采集只读事务回滚未确认" : "可信采集数据库连接关闭未确认",
    });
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

void test("直接 ACL 展开保留显式空数组并用对象种类保护权限函数", async () => {
  const f = fixture();
  await run(f);
  const sql = f.calls.filter((call) => call.role === target.inspector).map((call) => call.sql);
  for (const [field, kind] of [
    ["d.datacl", "d"],
    ["n.nspacl", "n"],
    ["c.relacl", "r"],
    ["a.attacl", "c"],
    ["p.proacl", "f"],
  ]) {
    assert.ok(
      sql.some((value) =>
        value.includes(
          "pg_catalog.aclexplode(COALESCE(" + field + ", pg_catalog.acldefault('" + kind + "',",
        ),
      ),
    );
  }
  assert.ok(
    sql.some((value) =>
      value.includes("CASE WHEN c.relkind = 'r' THEN pg_catalog.has_table_privilege(current_user"),
    ),
  );
  assert.ok(
    sql.some((value) =>
      value.includes("CASE WHEN c.relkind = 'r' THEN pg_catalog.has_column_privilege(current_user"),
    ),
  );
  // 允许共享依赖查询引用 pg_authid 的目录身份，但禁止检查角色读取敏感目录。
  assert.ok(
    sql.every(
      (value) => !/\b(?:FROM|JOIN)\s+pg_catalog\.(?:pg_authid|pg_subscription)\b/iu.test(value),
    ),
  );
  assert.ok(sql.some((value) => value.includes("d.refclassid = 'pg_catalog.pg_authid'::regclass")));
});

void test("直接 ACL、用户 Schema、关系与物理列出现任何未批准变化均拒绝", async () => {
  const cases = [
    {
      prefix: "SELECT r.rolname::text AS owner, d.datname",
      change: (rows) => {
        rows[0].aclMatched = false;
      },
    },
    {
      prefix: "SELECT n.nspname::text AS name",
      change: (rows) => {
        rows[0].extraPrivilege = true;
      },
    },
    {
      prefix: "SELECT n.nspname::text AS name",
      change: (rows) => {
        rows[0].owner = target.inspector;
      },
    },
    {
      prefix: "SELECT n.nspname::text AS name",
      change: (rows) => {
        rows.push({ ...rows[0], name: "other" });
      },
    },
    {
      prefix: "SELECT n.nspname::text AS schema, c.relname::text AS name",
      change: (rows) => {
        rows[0].access = true;
      },
    },
    {
      prefix: "SELECT n.nspname::text AS schema, c.relname::text AS name",
      change: (rows) => {
        rows[0].rls = true;
      },
    },
    {
      prefix: "SELECT n.nspname::text AS schema, c.relname::text AS name",
      change: (rows) => {
        rows[0].kind = "S";
      },
    },
    {
      prefix: "SELECT n.nspname::text AS schema, c.relname::text AS name",
      change: (rows) => {
        rows.push({ ...rows[0], name: "scada_gateway_receipts" });
      },
    },
    {
      prefix: 'SELECT n.nspname::text AS schema, c.relname::text AS "table"',
      change: (rows) => {
        rows[0].select = true;
      },
    },
    {
      prefix: 'SELECT n.nspname::text AS schema, c.relname::text AS "table"',
      change: (rows) => {
        rows[0].extraPrivilege = true;
      },
    },
    {
      prefix: 'SELECT n.nspname::text AS schema, c.relname::text AS "table"',
      change: (rows) => {
        rows[0].aclMatched = false;
      },
    },
    {
      prefix: 'SELECT n.nspname::text AS schema, c.relname::text AS "table"',
      change: (rows) => {
        rows[0].name = "unknown";
      },
    },
    {
      prefix: 'SELECT n.nspname::text AS schema, c.relname::text AS "table"',
      change: (rows) => {
        rows[0] = rows[1];
      },
    },
    {
      prefix: 'SELECT n.nspname::text AS schema, c.relname::text AS "table"',
      change: (rows) => {
        rows.at(-1).select = true;
      },
    },
    {
      prefix: 'SELECT n.nspname::text AS schema, c.relname::text AS "table"',
      change: (rows) => {
        rows.splice(rows.length - 3, 1);
      },
    },
    {
      prefix: "SELECT r.rolname::text AS owner, p.prosecdef",
      change: (rows) => {
        rows[0].grantable = true;
      },
    },
    {
      prefix: "SELECT r.rolname::text AS owner, p.prosecdef",
      change: (rows) => {
        rows[0].aclMatched = false;
      },
    },
  ];
  for (const { prefix, change } of cases) {
    const f = fixture();
    f.state.modify = (role, sql, result) => {
      if (role === target.inspector && sql.startsWith(prefix)) change(result.rows);
      return result;
    };
    await assert.rejects(run(f), /可信采集/u);
    assert.deepEqual(f.closed, f.roles);
    assert.equal(f.calls.at(-1).sql, "ROLLBACK");
  }
});

void test("安装身份发现额外角色、默认 ACL、角色设置或未批准目录对象时不进入检查身份", async () => {
  const fields = [
    "fixedRolesWithPasswords",
    "bootstrapOwner",
    "noDefaultAcl",
    "noRoleSettings",
    "noUserRoutines",
    "noUserTriggers",
    "noPolicies",
    "noEventTriggers",
    "noForeignObjects",
    "noReplicationObjects",
    "fixedExtension",
    "noDroppedColumns",
  ];
  for (const field of fields) {
    const f = fixture();
    f.state.modify = (_role, sql, result) => {
      if (sql.includes('AS "fixedRolesWithPasswords"')) result.rows[0][field] = false;
      return result;
    };
    await assert.rejects(run(f), { message: "可信采集安装身份发现未批准角色或目录对象" });
    assert.deepEqual(f.closed, [target.owner]);
    assert.deepEqual(f.roles, [target.owner]);
  }
});

void test("目录规范指纹与行顺序无关但拒绝事务内或跨身份目录漂移", async () => {
  const f = fixture();
  const first = await run(f);
  const g = fixture();
  g.state.modify = (_role, sql, result) => {
    if (sql.includes('AS "aclMatched"')) result.rows.reverse();
    return result;
  };
  assert.equal((await run(g)).catalogFingerprint, first.catalogFingerprint);
  for (const mode of ["same", "cross"]) {
    const h = fixture();
    let reads = 0;
    h.state.modify = (role, sql, result) => {
      if (sql.startsWith("SELECT n.nspname::text AS name")) {
        if (mode === "same" ? role === target.owner && ++reads === 2 : role === target.inspector) {
          result.rows[0].owner = target.owner;
        }
      }
      return result;
    };
    await assert.rejects(run(h), {
      message:
        mode === "same" ? "可信采集同一事务前后目录发生漂移" : "可信采集两种身份目录证据不一致",
    });
    assert.deepEqual(h.closed, h.roles);
  }
});

void test("固定基准源逐项提取主键、CHECK、外键、物理索引与中文注释", () => {
  const [constraints, indexes, comments, columns] = loadGatewayTrustBaselineQueries().map(
    (query) => query.expected,
  );
  assert.equal(constraints.length, 61);
  assert.equal(indexes.length, 32);
  assert.equal(comments.length, 119);
  assert.equal(columns.length, 85);
  assert.deepEqual(
    columns.find((row) => row.table === "scada_projects" && row.name === "tenant_id"),
    {
      table: "scada_projects",
      name: "tenant_id",
      physicalType: "varchar",
      typeModifier: 132,
      notNull: true,
      defaultKind: "none",
      valid: true,
    },
  );
  assert.deepEqual(
    columns.find(
      (row) => row.table === "scada_project_release_state" && row.name === "released_revision",
    ),
    {
      table: "scada_project_release_state",
      name: "released_revision",
      physicalType: "int8",
      typeModifier: -1,
      notNull: false,
      defaultKind: "none",
      valid: true,
    },
  );
  assert.equal(
    columns.find((row) => row.table === "scada_projects" && row.name === "head_revision")
      ?.defaultKind,
    "bigint-zero",
  );
  assert.equal(
    columns.find((row) => row.table === "scada_projects" && row.name === "created_at")?.defaultKind,
    "now",
  );
  assert.equal(
    columns.find((row) => row.table === "scada_identities" && row.name === "status")?.defaultKind,
    "active",
  );
  assert.equal(
    columns.find((row) => row.table === "scada_project_audit" && row.name === "event_id")
      ?.defaultKind,
    "none",
  );
  assert.ok(
    constraints.some(
      (row) =>
        row.name === "scada_projects_pkey" &&
        row.kind === "p" &&
        JSON.stringify(row.columns) === '["tenant_id","project_id"]',
    ),
  );
  assert.ok(
    constraints.some(
      (row) =>
        row.name === "scada_projects_head_revision_check" &&
        row.expression ===
          "((head_revision >= 0) AND (head_revision <= '9007199254740991'::bigint))",
    ),
  );
  assert.ok(
    constraints.some(
      (row) =>
        row.name === "scada_project_grants_tenant_id_project_id_fkey" &&
        row.targetTable === "scada_projects" &&
        row.updateAction === "c" &&
        row.deleteAction === "r",
    ),
  );
  assert.ok(
    indexes.some(
      (row) =>
        row.name === "scada_project_release_event_generation_key" &&
        row.unique === true &&
        row.primary === false &&
        JSON.stringify(row.columns) === '["tenant_id","project_id","generation"]',
    ),
  );
  assert.ok(
    comments.some(
      (row) =>
        row.name === "scada_auth_sessions" &&
        row.column === "csrf_token_hash" &&
        row.description === "Cookie 会话的 CSRF 令牌 SHA-256 摘要；原有 Bearer 会话保持空值。",
    ),
  );
});

void test("约束、索引、注释及物理列定义的缺失、重复、额外或语义漂移均拒绝并确认资源关闭", async () => {
  const [constraints, indexes, comments, columns] = loadGatewayTrustBaselineQueries();
  const changes = [
    {
      query: constraints,
      change: (rows) => {
        rows[0].columns.reverse();
      },
    },
    {
      query: constraints,
      change: (rows) => {
        rows.find((row) => row.kind === "c").expression = "(true)";
      },
    },
    {
      query: constraints,
      change: (rows) => {
        rows.find((row) => row.kind === "f").targetColumns.reverse();
      },
    },
    {
      query: constraints,
      change: (rows) => {
        rows.find((row) => row.kind === "f").deleteAction = "c";
      },
    },
    {
      query: constraints,
      change: (rows) => {
        rows[0].valid = false;
      },
    },
    {
      query: indexes,
      change: (rows) => {
        rows[0].columns.reverse();
      },
    },
    {
      query: indexes,
      change: (rows) => {
        rows[0].unique = false;
      },
    },
    {
      query: indexes,
      change: (rows) => {
        rows[0].valid = false;
      },
    },
    {
      query: comments,
      change: (rows) => {
        rows[0].description += " ";
      },
    },
    {
      query: comments,
      change: (rows) => {
        rows[0].column = "unknown";
      },
    },
    {
      query: columns,
      change: (rows) => {
        rows[0].physicalType = "text";
      },
    },
    {
      query: columns,
      change: (rows) => {
        rows[0].typeModifier = -1;
      },
    },
    {
      query: columns,
      change: (rows) => {
        rows[0].notNull = false;
      },
    },
    {
      query: columns,
      change: (rows) => {
        rows[0].defaultKind = "unexpected";
      },
    },
    {
      query: columns,
      change: (rows) => {
        rows[0].valid = false;
      },
    },
    ...[constraints, indexes, comments, columns].flatMap((query) => [
      {
        query,
        change: (rows) => {
          rows.pop();
        },
      },
      {
        query,
        change: (rows) => {
          rows[0] = rows[1];
        },
      },
      {
        query,
        change: (rows) => {
          rows.push({ ...rows[0], name: "unknown" });
        },
      },
      {
        query,
        change: (rows) => {
          rows[0].unexpected = "模拟敏感字段";
        },
      },
    ]),
  ];
  for (const { query, change } of changes) {
    const f = fixture();
    f.state.modify = (role, sql, result) => {
      if (role === target.owner && sql === query.sql) change(result.rows);
      return result;
    };
    await assert.rejects(run(f), { message: "可信采集目录不一致：" + query.stage });
    assert.deepEqual(f.roles, [target.owner]);
    assert.deepEqual(f.closed, f.roles);
    assert.equal(f.calls.at(-1).sql, "ROLLBACK");
  }
});

void test("固定语义目录两种身份及事务后置均复核，允许行重排但拒绝定义变化", async () => {
  const good = await run(fixture());
  const g = fixture();
  const queries = loadGatewayTrustBaselineQueries();
  g.state.modify = (_role, sql, result) => {
    if (queries.some((query) => query.sql === sql)) result.rows.reverse();
    return result;
  };
  assert.equal((await run(g)).catalogFingerprint, good.catalogFingerprint);
  for (const query of queries) {
    for (const mode of ["same", "cross"]) {
      const f = fixture();
      let reads = 0;
      f.state.modify = (role, sql, result) => {
        if (
          sql === query.sql &&
          (mode === "same" ? role === target.owner && ++reads === 2 : role === target.inspector)
        ) {
          result.rows[0].name = "unknown";
        }
        return result;
      };
      await assert.rejects(run(f), { message: "可信采集目录不一致：" + query.stage });
      assert.deepEqual(f.closed, f.roles);
      assert.equal(f.calls.at(-1).sql, "ROLLBACK");
    }
  }
});

void test("物理列与索引查询保留 PostgreSQL 19 的非空约束、生成规则及排序规则检查", () => {
  const [, indexes, , columns] = loadGatewayTrustBaselineQueries();
  for (const fragment of [
    "nn.convalidated",
    "nn.conenforced",
    "nn.conkey = ARRAY[a.attnum]",
    "a.attgenerated = ''",
    "a.attidentity = ''",
    "a.attcollation = t.typcollation",
    "pg_catalog.pg_get_expr",
    "pg_catalog.pg_inherits",
  ]) {
    assert.ok(columns.sql.includes(fragment));
  }
  for (const fragment of [
    "i.indisvalid",
    "i.indcheckxmin",
    "i.indnullsnotdistinct",
    "i.indcollation",
    "col.oid IS DISTINCT FROM a.attcollation",
    "i.indexprs IS NULL",
    "i.indpred IS NULL",
  ]) {
    assert.ok(indexes.sql.includes(fragment));
  }
});

void test("固定原生标记九列、主键、索引及默认值必须在读取标记数据前通过核查", async () => {
  const markerQueries = loadGatewayTrustBaselineQueries().slice(4);
  assert.deepEqual(
    markerQueries[0].expected.map((row) => row.columns),
    [["space"]],
  );
  assert.deepEqual(
    markerQueries[1].expected.map((row) => [row.name, row.primary, row.unique]),
    [["marker_pkey", true, true]],
  );
  assert.deepEqual(
    markerQueries[2].expected.map((row) => [
      row.name,
      row.physicalType,
      row.notNull,
      row.defaultKind,
    ]),
    [
      ["space", "text", true, "app"],
      ["core_hash", "text", true, "none"],
      ["profile_hash", "text", true, "none"],
      ["contract_json", "jsonb", false, "none"],
      ["canonical_version", "int4", false, "none"],
      ["updated_at", "timestamptz", true, "now"],
      ["app_tag", "text", false, "none"],
      ["meta", "jsonb", true, "empty-jsonb"],
      ["invariants", "_text", true, "empty-text-array"],
    ],
  );
  for (const query of markerQueries) {
    for (const change of [
      (rows) => {
        rows.pop();
      },
      (rows) => {
        rows.push({ ...rows[0], name: "unexpected" });
      },
      (rows) => {
        rows[0].valid = false;
      },
    ]) {
      const f = fixture();
      f.state.modify = (_role, sql, result) => {
        if (sql === query.sql) change(result.rows);
        return result;
      };
      await assert.rejects(run(f), { message: "可信采集目录不一致：" + query.stage });
      assert.ok(!f.calls.some((call) => call.sql.startsWith("SELECT space::text")));
      assert.deepEqual(f.closed, [target.owner]);
      assert.equal(f.calls.at(-1).sql, "ROLLBACK");
    }
  }
});

void test("全集群角色成员与检查身份依赖不得缺失、重复或扩大至其他对象", async () => {
  for (const [prefix, stage] of [
    ["SELECT d.deptype::text AS kind", "检查身份共享依赖"],
    ["SELECT r.rolname::text AS role, m.rolname", "全集群角色成员关系"],
  ]) {
    for (const change of [
      (rows) => {
        rows.pop();
      },
      (rows) => {
        rows.push(rows[0]);
      },
      (rows) => {
        rows[0].unexpected = "模拟敏感字段";
      },
      (rows) => {
        if ("kind" in rows[0]) rows[0].kind = "o";
        else rows[0].admin = true;
      },
      (rows) => {
        if ("object" in rows[0]) rows[0].object = "unexpected";
        else rows[0].member = "unexpected";
      },
    ]) {
      for (const role of [target.owner, target.inspector]) {
        const f = fixture();
        f.state.modify = (actualRole, sql, result) => {
          if (actualRole === role && sql.startsWith(prefix)) change(result.rows);
          return result;
        };
        await assert.rejects(run(f), { message: "可信采集目录不一致：" + stage });
        assert.deepEqual(f.closed, f.roles);
        assert.equal(f.calls.at(-1).sql, "ROLLBACK");
      }
    }
  }
});

void test("系统初始授权漂移拒绝且检查身份不读取安装身份专用查询", async () => {
  const f = fixture();
  await run(f);
  const acl = f.calls.filter((call) => call.sql.includes('AS "systemAclMatched"'));
  assert.equal(acl.length, 2);
  assert.ok(acl.every((call) => call.role === target.owner));
  assert.ok(acl[0].sql.includes("pg_catalog.pg_init_privs"));
  assert.equal(acl[0].sql.split("EXCEPT ALL").length, 3);
  const forged = listGatewayTrustExpectedSystemAcl(true);
  forged[0].grants[0][1] = "0";
  forged[0].initial[0][2][0][1] = "0";
  for (const rows of [
    [],
    [{ systemAclMatched: false }],
    [{ systemAclMatched: true, unexpected: true }],
    [{ systemAclMatched: true, independentAcl: JSON.stringify(forged) }],
    [
      {
        systemAclMatched: true,
        independentAcl: JSON.stringify(listGatewayTrustExpectedSystemAcl(false)),
      },
    ],
  ]) {
    const g = fixture();
    g.state.modify = (_role, sql, result) =>
      sql.includes('AS "systemAclMatched"') ? { ...result, rows } : result;
    await assert.rejects(run(g), { message: "可信采集当前库系统对象授权漂移" });
    assert.deepEqual(g.closed, [target.owner]);
    assert.equal(g.calls.at(-1).sql, "ROLLBACK");
  }
});

void test("安装身份须为固定初始化权限组合，拒绝任意属性漂移", async () => {
  for (const key of [
    "superuser",
    "createDatabase",
    "createRole",
    "replication",
    "bypassRls",
    "inherit",
  ]) {
    const f = fixture();
    f.state.modify = (role, sql, result) =>
      role === target.owner && sql.startsWith("SELECT current_database()")
        ? { ...result, rows: [{ ...identity(role), [key]: false }] }
        : result;
    await assert.rejects(run(f), { message: "可信采集数据库身份、角色或只读事务边界不一致" });
    assert.deepEqual(f.closed, [target.owner]);
    assert.ok(!f.calls.some((call) => call.sql.startsWith("SELECT space::text")));
  }
});

void test("安装身份两次核对十二张业务表空数据而检查身份不读取业务表", async () => {
  const f = fixture();
  await run(f);
  const reads = f.calls.filter(
    (call) => call.sql.includes('AS "empty"') && call.sql.includes("FROM ONLY public."),
  );
  assert.equal(reads.length, 2);
  assert.ok(reads.every((call) => call.role === target.owner));
  assert.equal(reads[0].sql.split("UNION ALL").length, 12);
  for (const change of [
    (rows) => {
      rows[0].empty = false;
    },
    (rows) => {
      rows.pop();
    },
    (rows) => {
      rows.push(rows[0]);
    },
    (rows) => {
      rows[0].unexpected = "模拟敏感业务值";
    },
  ]) {
    const g = fixture();
    g.state.modify = (_role, sql, result) => {
      if (sql.includes('AS "empty"') && sql.includes("FROM ONLY public.")) change(result.rows);
      return result;
    };
    await assert.rejects(run(g), { message: "可信采集十二表存在业务数据或空数据证据不一致" });
    assert.deepEqual(g.closed, [target.owner]);
    assert.equal(g.calls.at(-1).sql, "ROLLBACK");
  }
});
