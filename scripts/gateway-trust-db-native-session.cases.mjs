import assert from "node:assert/strict";
import test from "node:test";
import { listGatewayTrustExpectedSystemAcl } from "./gateway-trust-db-native-system-acl.mjs";
import {
  verifyGatewayTrustNativeControlSession,
  verifyGatewayTrustNativeInitialControlSession,
} from "./gateway-trust-db-native-session.mjs";
import { listGatewayTrustInitialStatements } from "./gateway-trust-db-initial.mjs";
import { emptyKeys } from "./prisma8-fresh-empty-preflight.mjs";
import {
  listGatewayTrustNativeInitialEvidenceSql,
  gatewayTrustMemberships,
  gatewayTrustBaselineSystemAclSql,
  gatewayTrustInitialSystemAclSql,
} from "./gateway-trust-db-native-initial-evidence.mjs";

const cluster = "18446744073709551615";
const owner = "adui_scada_gateway_lab_owner";
const expectedFailure = /可信采集原生控制会话核验失败/u;
const begin = "BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY";
const rollback = "ROLLBACK";

function identity() {
  return {
    database: "adui_scada_gateway_trust_lab",
    role: owner,
    sessionRole: owner,
    version: "190000",
    systemIdentifier: cluster,
    backendPid: 42,
    backendStartMicros: "1796947200000001",
    transactionStartMicros: "1796947200000002",
    scramAuthenticated: true,
    loopback: true,
    readBoundaryMatched: true,
    serverSettingsMatched: true,
  };
}

/** @typedef {ReturnType<typeof identity>} Identity 合成身份行。 */
/** @typedef {{query?: (sql: string, index: number) => Promise<{rows: unknown[]}>, close?: () => Promise<void>}} Hooks 独立故障替身。 */
/** @param {Hooks} [hooks] 本次故障替身。 */
function fixture(hooks = {}) {
  /** @type {string[]} 实际命令调用名册。 */
  const calls = [];
  const driver = {
    familyId: "sql",
    targetId: "postgres",
    /** @param {string} sql 本次实际固定语句。 */
    async query(sql) {
      assert.equal(this, driver);
      calls.push(sql);
      if (hooks.query) return hooks.query(sql, calls.length);
      return { rows: sql === begin || sql === rollback ? [] : [identity()] };
    },
    async close() {
      assert.equal(this, driver);
      calls.push("关闭");
      await hooks.close?.();
    },
  };
  return { driver, calls, run: () => verifyGatewayTrustNativeControlSession(driver, cluster) };
}

/** @param {Partial<Identity>} patch 身份漂移的合成字段。 @param {number} at 目标查询序号。 */
function changed(patch, at = 2) {
  return fixture({
    query: async (sql, index) => ({
      rows:
        sql === begin || sql === rollback
          ? []
          : [{ ...identity(), ...(index === at ? patch : {}) }],
    }),
  });
}

void test("固定原生控制会话只执行四条内部语句并关闭同一对象", async () => {
  const f = fixture();
  const report = await f.run();
  assert.equal(f.calls.length, 5);
  assert.equal(f.calls[0], begin);
  assert.equal(f.calls[1], f.calls[2]);
  assert.equal(f.calls[3], rollback);
  assert.equal(f.calls[4], "关闭");
  const sql = f.calls[1];
  for (const fragment of [
    "system_user = 'scram-sha-256:",
    "pg_catalog.pg_control_system()",
    "pg_catalog.pg_backend_pid()",
    "activity.backend_start",
    "transaction_timestamp()",
    "pg_current_xact_id_if_assigned() IS NULL",
    "default_transaction_read_only",
    "transaction_read_only",
    "repeatable read",
    "127.0.0.1",
    "pg_hba.conf",
  ])
    assert.ok(sql.includes(fragment));
  assert.equal(report.scramIdentityRowMatched, true);
  assert.equal(report.sameBackendMatched, true);
  assert.equal(report.sameTransactionMatched, true);
  assert.equal(report.rollbackResponseMatched, true);
  assert.equal(report.driverCloseResolved, true);
  assert.equal(report.systemIdentifier, cluster);
  assert.ok(Object.isFrozen(report));
  for (const name of [
    "clientScramRequired",
    "nativeConnectionVerified",
    "planningConnectionVerified",
    "databaseAuthenticated",
    "databaseBackendsReclaimed",
    "baselineCatalogVerified",
    "baselineAclVerified",
    "databaseAdmissionPassed",
    "planAdmitted",
    "databaseWriteAdmitted",
    "startupAdmitted",
    "productionAdmitted",
  ])
    assert.equal(Object.getOwnPropertyDescriptor(report, name)?.value, false);
  await assert.rejects(f.run(), /独占控制驱动不可用或已消费/u);
  assert.equal(f.calls.length, 5);
});

void test("首次身份拒绝明文、MD5、无认证、未知或空值的结果", async () => {
  for (const value of [false, null, "md5", "password", "trust", undefined]) {
    const f = changed({
      scramAuthenticated: /** @type {boolean} 故意非法认证字段。 */ (
        /** @type {unknown} */ (value)
      ),
    });
    await assert.rejects(f.run(), /首次同连接身份/u);
    assert.equal(f.calls.length, 4);
    assert.deepEqual(f.calls.slice(-2), [rollback, "关闭"]);
  }
});

void test("拒绝错误角色、数据库、集群、版本及只读启动边界", async () => {
  for (const patch of [
    { database: "postgres" },
    { role: "其他角色" },
    { sessionRole: "其他角色" },
    { version: "180000" },
    { systemIdentifier: "1" },
    { loopback: false },
    { readBoundaryMatched: false },
    { serverSettingsMatched: false },
  ]) {
    const f = changed(patch);
    await assert.rejects(f.run(), /首次同连接身份/u);
    assert.deepEqual(f.calls.slice(-2), [rollback, "关闭"]);
  }
});

void test("拒绝同 PID 复用、不同 PID 或事务代次变化", async () => {
  for (const patch of [
    { backendPid: 43 },
    { backendStartMicros: "1796947200000000" },
    { transactionStartMicros: "1796947200000003" },
  ]) {
    const f = changed(patch, 3);
    await assert.rejects(f.run(), /末次同连接身份/u);
    assert.deepEqual(f.calls.slice(-2), [rollback, "关闭"]);
  }
});

void test("拒绝不合法的 PID、时间整数、时间倒序及额外身份字段", async () => {
  for (const patch of [
    { backendPid: 0 },
    { backendPid: 2147483648 },
    { backendPid: 1.5 },
    { backendStartMicros: "001" },
    { transactionStartMicros: "1796947200000000" },
    { transactionStartMicros: "9223372036854775808" },
    { secret: "不应回显" },
  ]) {
    const f = changed(patch);
    await assert.rejects(
      f.run(),
      (error) =>
        error instanceof Error &&
        /首次同连接身份/u.test(error.message) &&
        !error.message.includes("不应回显"),
    );
  }
});

void test("独立集群标识非法时消费并关闭驱动但不发出查询", async () => {
  for (const value of ["", "0", "01", "18446744073709551616", "1\n", "其他集群"]) {
    const f = fixture();
    await assert.rejects(
      verifyGatewayTrustNativeControlSession(f.driver, value),
      /固定集群或预算/u,
    );
    assert.deepEqual(f.calls, ["关闭"]);
    await assert.rejects(f.run(), /已消费/u);
  }
});

void test("控制驱动形状与原生返回行数必须精确匹配", async () => {
  for (const rows of [[], [identity(), identity()], [null], ["非法行"]]) {
    const f = fixture({
      query: async (sql) => ({ rows: sql === begin || sql === rollback ? [] : rows }),
    });
    await assert.rejects(f.run(), /首次同连接身份/u);
  }
  const f = fixture({
    query: async (sql) =>
      sql === begin || sql === rollback ? { rows: [] } : { rows: [identity()], command: "SELECT" },
  });
  await assert.rejects(f.run(), /首次同连接身份/u);
  const g = fixture();
  g.driver.targetId = "其他目标";
  await assert.rejects(g.run(), /独占控制驱动不可用/u);
  assert.deepEqual(g.calls, []);
});

void test("驱动方法替换时不发送后续查询或调用替换的关闭端口", async () => {
  const f = fixture({
    query: async (sql) => {
      f.driver.query = async () => {
        throw new Error("不应调用替换端口");
      };
      return { rows: sql === begin ? [] : [identity()] };
    },
  });
  await assert.rejects(f.run(), /开启只读事务；回滚响应未确认；控制驱动关闭未确认/u);
  assert.deepEqual(f.calls, [begin, "关闭"]);
});

void test("并发调用只能消费一次且不得恢复旧驱动", async () => {
  const f = fixture();
  const first = f.run();
  await assert.rejects(f.run(), /已消费/u);
  await first;
  await assert.rejects(f.run(), /已消费/u);
  assert.equal(f.calls.length, 5);
});

void test("驱动查询拒绝视为未知在途状态且关闭失败不泄露原文", async () => {
  const f = fixture({
    query: async (sql) => {
      if (sql === begin) return { rows: [] };
      throw new Error("合成秘密");
    },
    close: async () => {
      throw new Error("外部连接串");
    },
  });
  await assert.rejects(
    f.run(),
    (error) =>
      error instanceof Error &&
      /首次同连接身份；在途查询状态未知，回滚未确认；控制驱动关闭未确认/u.test(error.message) &&
      !/合成秘密|外部连接串/u.test(error.message),
  );
  assert.equal(f.calls.includes(rollback), false);
  assert.equal(f.calls.at(-1), "关闭");
});

void test("回滚响应或关闭返回值异常均不得返回成功", async () => {
  const f = fixture({
    query: async (sql) => ({
      rows: sql === begin ? [] : sql === rollback ? [identity()] : [identity()],
    }),
  });
  await assert.rejects(f.run(), /回滚响应未确认/u);
  assert.equal(f.calls.at(-1), "关闭");
  const g = fixture();
  g.driver.close = /** @type {typeof g.driver.close} 故意违反关闭返回契约。 */ (
    /** @type {unknown} */ (async () => true)
  );
  await assert.rejects(g.run(), /控制驱动关闭未确认/u);
});

void test("在途查询超时不并发发送回滚，仍尝试关闭且不签发证据", async () => {
  const f = fixture({
    query: async (sql) => (sql === begin ? { rows: [] } : new Promise(() => {})),
  });
  await assert.rejects(
    verifyGatewayTrustNativeControlSession(f.driver, cluster, {
      runMs: 200,
      queryMs: 40,
      cleanupMs: 100,
    }),
    /在途查询状态未知，回滚未确认/u,
  );
  assert.equal(f.calls.length, 3);
  assert.equal(f.calls.includes(rollback), false);
  assert.equal(f.calls.at(-1), "关闭");
});

void test("关闭等待超时不会误报后端回收且旧驱动不可重试", async () => {
  const f = fixture({ close: async () => new Promise(() => {}) });
  await assert.rejects(
    verifyGatewayTrustNativeControlSession(f.driver, cluster, {
      runMs: 200,
      queryMs: 100,
      cleanupMs: 40,
    }),
    /控制驱动关闭未确认/u,
  );
  assert.deepEqual(f.calls.slice(-2), [rollback, "关闭"]);
  await assert.rejects(f.run(), /已消费/u);
});

void test("同步驱动阻塞超过预算也不得继续发送身份或回滚查询", async () => {
  const f = fixture({
    query: async () => {
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 60);
      return { rows: [] };
    },
  });
  await assert.rejects(
    verifyGatewayTrustNativeControlSession(f.driver, cluster, {
      runMs: 40,
      queryMs: 30,
      cleanupMs: 100,
    }),
    /开启只读事务；在途查询状态未知/u,
  );
  assert.deepEqual(f.calls, [begin, "关闭"]);
});

void test("预算不能由外部扩大或使用非整数", async () => {
  for (const limits of [
    { runMs: 15001, queryMs: 5000, cleanupMs: 3000 },
    { runMs: 15000, queryMs: 5001, cleanupMs: 3000 },
    { runMs: 15000, queryMs: 5000, cleanupMs: 3001 },
    { runMs: 0, queryMs: 5000, cleanupMs: 3000 },
    { runMs: 100, queryMs: 1.5, cleanupMs: 100 },
  ]) {
    const f = fixture();
    await assert.rejects(
      verifyGatewayTrustNativeControlSession(f.driver, cluster, limits),
      /固定集群或预算/u,
    );
    assert.deepEqual(f.calls, ["关闭"]);
  }
});

void test("固定控制端口必须返回异步结果且拒绝同步替代", async () => {
  const f = fixture();
  f.driver.query = /** @type {typeof f.driver.query} 故意替换异步契约。 */ (
    /** @type {unknown} */ (() => ({ rows: [] }))
  );
  await assert.rejects(f.run(), /开启只读事务；在途查询状态未知/u);
  assert.deepEqual(f.calls, ["关闭"]);
  const g = fixture();
  g.driver.close = /** @type {typeof g.driver.close} 故意替换异步契约。 */ (
    /** @type {unknown} */ (() => {})
  );
  await assert.rejects(g.run(), /控制驱动关闭未确认/u);
});

void test("预算在异步操作前固定，拒绝通过外部修改延长等待", async () => {
  const limits = { runMs: 200, queryMs: 40, cleanupMs: 100 };
  const f = fixture({
    query: async (sql) => {
      if (sql === begin) {
        limits.runMs = 15000;
        limits.queryMs = 5000;
        return { rows: [] };
      }
      return new Promise(() => {});
    },
  });
  await assert.rejects(
    verifyGatewayTrustNativeControlSession(f.driver, cluster, limits),
    /在途查询状态未知/u,
  );
  assert.equal(f.calls.length, 3);
  assert.equal(f.calls.includes(rollback), false);
});

// 初始空库候选夹具与既有身份夹具独立；不启动数据库或加载原生 SDK。
const initialStatements = listGatewayTrustInitialStatements();
const initialSettings = initialStatements
  .filter((item) => item.command === "SET")
  .map((item) => item.sql);
const initialSelects = initialStatements
  .filter((item) => item.command === "SELECT")
  .slice(1)
  .map((item) => item.sql);
const supplementalSelects = listGatewayTrustNativeInitialEvidenceSql();
const initialReads = [...initialSelects, ...supplementalSelects];

// 独立合成 ACL 名册：两个普通库各五项，两个模板库各四项。
function initialDatabaseRows() {
  return ["adui_scada_gateway_trust_lab", "postgres", "template0", "template1"].map((name) => {
    const template = name === "template0" || name === "template1";
    const entries = [
      { grantor: "10", grantee: "10", privilege: "CREATE", grantable: false },
      { grantor: "10", grantee: "10", privilege: "CONNECT", grantable: false },
      { grantor: "10", grantee: "10", privilege: "TEMPORARY", grantable: false },
      { grantor: "10", grantee: "0", privilege: "CONNECT", grantable: false },
    ];
    if (!template)
      entries.push({ grantor: "10", grantee: "0", privilege: "TEMPORARY", grantable: false });
    return {
      name,
      ownerMatched: true,
      rawAclNull: !template,
      expandedAcl: JSON.stringify(entries),
    };
  });
}

// 独立合成扩展成员：OID 仅为夹具值，不能冒充真实镜像目录。
function initialExtensionRow() {
  const functions = [
    { oid: "17001", name: "plpgsql_call_handler", args: "", returns: "2280", strict: false },
    { oid: "17002", name: "plpgsql_inline_handler", args: "2281", returns: "2278", strict: true },
    { oid: "17003", name: "plpgsql_validator", args: "26", returns: "2278", strict: true },
  ].map(({ oid, name, args, returns, strict }) => ({
    oid,
    subId: 0,
    refSubId: 0,
    dependency: "e",
    kind: "function",
    name,
    definition: {
      schema: "pg_catalog",
      ownerMatched: true,
      arguments: args,
      returns,
      language: "13",
      kind: "f",
      strict,
      securityDefiner: false,
      binary: "$libdir/plpgsql",
      source: name,
    },
  }));
  const language = {
    oid: "17004",
    subId: 0,
    refSubId: 0,
    dependency: "e",
    kind: "language",
    name: "plpgsql",
    definition: {
      ownerMatched: true,
      trusted: true,
      procedural: true,
      handler: "17001",
      inlineHandler: "17002",
      validator: "17003",
    },
  };
  return {
    name: "plpgsql",
    schema: "pg_catalog",
    ownerMatched: true,
    version: "1.0",
    relocatable: false,
    configurationAbsent: true,
    members: JSON.stringify([...functions, language]),
  };
}

/** @typedef {{oid: string, subId: number, refSubId: number, dependency: string, kind: string, name: string, definition: Record<string, unknown>}} ExtensionMember 独立合成成员行。 */
function initialExtensionMembers() {
  /** @type {ExtensionMember[]} 固定合成目录。 */
  const members = JSON.parse(initialExtensionRow().members);
  return members;
}

function initialRows() {
  return [
    [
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
    ],
    [{ hbaFileMatched: true }],
    [Object.fromEntries(emptyKeys.map((key) => [key, false]))],
    [initialExtensionRow()],
    initialDatabaseRows(),
    ["pg_read_all_settings", "pg_read_all_stats", "pg_stat_scan_tables"].map((role) => ({
      role,
      member: "pg_monitor",
      grantor: owner,
      admin: false,
      inherit: true,
      setRole: true,
    })),
    [
      {
        systemAclMatched: true,
        independentAcl: JSON.stringify(listGatewayTrustExpectedSystemAcl(false)),
      },
    ],
    [
      {
        timeZone: "UTC",
        dateStyle: "ISO, DMY",
        intervalStyle: "postgres",
        byteaOutput: "hex",
        lcMonetary: "en_US.utf8",
      },
    ],
  ];
}

/** @typedef {(index: number, round: number, rows: unknown[]) => unknown[]} Modify 初始目录故障替身。 */
/** @param {Modify} [modify] 固定响应变更。 @param {() => Promise<void>} [close] 关闭故障替身。 */
function initialFixture(modify = (_index, _round, rows) => rows, close) {
  let reads = 0;
  const f = fixture({
    query: async (sql) => {
      if (sql === begin || sql === rollback || initialSettings.includes(sql)) return { rows: [] };
      const index = initialReads.indexOf(sql);
      if (index < 0) return { rows: [identity()] };
      const round = Math.floor(reads++ / initialReads.length);
      return { rows: modify(index, round, initialRows()[index]) };
    },
    close,
  });
  return { ...f, run: () => verifyGatewayTrustNativeInitialControlSession(f.driver, cluster) };
}

void test("初始候选复用六项设置、原身份及固定目录并在同一事务双次核验", async () => {
  const f = initialFixture();
  const report = await f.run();
  const identitySql = f.calls[7];
  assert.ok(identitySql.includes("backendStartMicros"));
  assert.deepEqual(f.calls, [
    begin,
    ...initialSettings,
    identitySql,
    ...initialReads,
    ...initialReads,
    identitySql,
    rollback,
    "关闭",
  ]);
  assert.equal(initialSettings.length, 6);
  assert.equal(initialReads.length, 8);
  assert.equal(report.status, "GATEWAY_TRUST_NATIVE_INITIAL_CONTROL_CANDIDATE_CHECKED");
  assert.equal(report.initialCatalogRowsMatched, true);
  assert.equal(report.initialSelectedAclRowsMatched, true);
  assert.equal(report.initialExtensionRowMatched, true);
  assert.equal(report.initialOutputSettingsStable, true);
  for (const key of [
    "initialIndependentBaselineVerified",
    "baselineCatalogVerified",
    "baselineAclVerified",
    "nativeConnectionVerified",
    "planningConnectionVerified",
    "databaseBackendsReclaimed",
    "databaseAdmissionPassed",
    "planAdmitted",
    "databaseWriteAdmitted",
    "startupAdmitted",
    "productionAdmitted",
  ]) {
    assert.equal(Object.getOwnPropertyDescriptor(report, key)?.value, false);
  }
  assert.ok(
    !JSON.stringify(report).includes("rawAcl") && !JSON.stringify(report).includes("en_US.utf8"),
  );
  await assert.rejects(verifyGatewayTrustNativeControlSession(f.driver, cluster), /已消费/u);
  assert.ok(initialReads.every((sql) => /^SELECT\s/u.test(sql) && !sql.includes(";")));
});

void test("初始系统授权查询必须包含控制函数且固定成员关系不可修改", () => {
  const exclusion = "\n      AND p.oid <> 'pg_catalog.pg_control_system()'::regprocedure";
  assert.ok(gatewayTrustBaselineSystemAclSql.includes(exclusion));
  assert.equal(
    gatewayTrustInitialSystemAclSql,
    gatewayTrustBaselineSystemAclSql.replaceAll(exclusion, ""),
  );
  assert.ok(gatewayTrustInitialSystemAclSql.includes("pg_catalog.pg_init_privs"));
  for (const fragment of [
    "FROM pg_catalog.pg_depend d",
    "LEFT JOIN pg_catalog.pg_proc",
    "LEFT JOIN pg_catalog.pg_language",
    "ELSE 'other' END",
    "d.refclassid = 'pg_catalog.pg_extension'::regclass AND d.refobjid = e.oid AND d.deptype = 'e'",
  ]) {
    assert.ok(supplementalSelects[0].includes(fragment));
  }
  assert.ok(!/WHERE e\.extname|\bLIMIT\b/u.test(supplementalSelects[0]));
  assert.ok(supplementalSelects[1].includes('d.datacl IS NULL AS "rawAclNull"'));
  assert.ok(supplementalSelects[1].includes("jsonb_agg(jsonb_build_object("));
  assert.ok(
    supplementalSelects[1].includes("'grantor', g.grantor::text, 'grantee', g.grantee::text"),
  );
  assert.ok(
    supplementalSelects[1].includes("'privilege', g.privilege_type, 'grantable', g.is_grantable"),
  );
  assert.ok(!/\bWHERE\b/u.test(supplementalSelects[1]));
  assert.ok(supplementalSelects[1].includes("COALESCE(d.datacl, pg_catalog.acldefault"));
  assert.ok(Object.isFrozen(gatewayTrustMemberships));
  assert.ok(gatewayTrustMemberships.every(Object.isFrozen));
  assert.equal(Reflect.set(gatewayTrustMemberships[0], "member", "未批准成员"), false);
});

void test("初始三类原有目录在前后任一轮漂移均拒绝", async () => {
  for (const round of [0, 1]) {
    for (const index of [0, 1, 2]) {
      const f = initialFixture((i, r, rows) => (i === index && r === round ? [{}] : rows));
      await assert.rejects(f.run(), /初始集群目录|固定 HBA 文件|二十三类空库目录/u);
      assert.deepEqual(f.calls.slice(-2), [rollback, "关闭"]);
    }
  }
});

void test("缺失、额外或错误所有者和命名空间的初始扩展均拒绝", async () => {
  const extension = initialExtensionRow();
  for (const rows of [
    [],
    [{ ...extension, schema: "public" }],
    [{ ...extension, ownerMatched: false }],
    [{ ...extension, version: "" }],
    [{ ...extension, relocatable: true }],
    [{ ...extension, configurationAbsent: false }],
    [...initialRows()[3], ...initialRows()[3]],
  ]) {
    const f = initialFixture((index, _round, value) => (index === 3 ? rows : value));
    await assert.rejects(f.run(), /首次固定初始扩展/u);
    assert.deepEqual(f.calls.slice(-2), [rollback, "关闭"]);
  }
  const drift = initialFixture((index, round, rows) =>
    index === 3 && round === 1 ? [{ ...extension, version: "2.0" }] : rows,
  );
  await assert.rejects(drift.run(), /末次固定初始扩展/u);
  const stableWrong = initialFixture((index, _round, rows) =>
    index === 3 ? [{ ...extension, version: "2.0" }] : rows,
  );
  await assert.rejects(stableWrong.run(), /首次固定初始扩展/u);
  assert.deepEqual(stableWrong.calls.slice(-2), [rollback, "关闭"]);
});

void test("初始扩展四成员精确匹配且目录行顺序不影响前后复核", async () => {
  const extension = initialExtensionRow();
  const reversed = { ...extension, members: JSON.stringify(initialExtensionMembers().reverse()) };
  const f = initialFixture((index, round, rows) =>
    index === 3 && round === 1 ? [reversed] : rows,
  );
  const report = await f.run();
  assert.equal(report.initialExtensionRowMatched, true);
  assert.equal(report.initialIndependentBaselineVerified, false);
  assert.equal(report.baselineAclVerified, false);
  assert.ok(!/17001|17002|17003|17004|plpgsql_call_handler|members/u.test(JSON.stringify(report)));
  assert.deepEqual(f.calls.slice(-2), [rollback, "关闭"]);
});

void test("初始扩展稳定但缺项、重复、额外成员或定义和依赖错误均拒绝", async () => {
  const extension = initialExtensionRow();
  const members = initialExtensionMembers();
  /** @param {number} index 待改变成员。 @param {Record<string, unknown>} patch 非法成员属性。 */
  const changed = (index, patch) =>
    members.map((member, i) => (i === index ? { ...member, ...patch } : member));
  /** @param {number} index 待改变成员。 @param {Record<string, unknown>} patch 非法定义属性。 */
  const definition = (index, patch) =>
    changed(index, { definition: { ...members[index].definition, ...patch } });
  const invalid = [
    members.slice(1),
    [...members, members[0]],
    [members[0], members[0], ...members.slice(2)],
    ...[
      { kind: "other" },
      { subId: 1 },
      { refSubId: 1 },
      { dependency: "n" },
      { name: "其他成员" },
      { oid: "0" },
      { oid: "4294967296" },
      { oid: "017001" },
      { extra: true },
    ].map((patch) => changed(0, patch)),
    changed(1, { oid: "17001" }),
    ...[
      { schema: "public" },
      { ownerMatched: false },
      { arguments: "26" },
      { returns: "2278" },
      { language: "14" },
      { kind: "p" },
      { strict: true },
      { securityDefiner: true },
      { binary: "其他路径" },
      { source: "其他符号" },
      { extra: true },
    ].map((patch) => definition(0, patch)),
    ...[
      { ownerMatched: false },
      { trusted: false },
      { procedural: false },
      { handler: "17002" },
      { inlineHandler: "17001" },
      { validator: "17005" },
      { extra: true },
    ].map((patch) => definition(3, patch)),
    definition(1, { strict: false }),
    definition(2, { arguments: "2281" }),
  ];
  for (const members of [
    ...invalid.map((entries) => JSON.stringify(entries)),
    null,
    [],
    "",
    "{}",
    "[null,null,null,null]",
    "非法 JSON",
    "x".repeat(8193),
  ]) {
    const f = initialFixture((index, _round, rows) =>
      index === 3 ? [{ ...extension, members }] : rows,
    );
    await assert.rejects(f.run(), /首次固定初始扩展/u);
    assert.deepEqual(f.calls.slice(-2), [rollback, "关闭"]);
    assert.equal(f.calls.filter((sql) => sql === supplementalSelects[0]).length, 1);
  }
});

void test("初始扩展末次定义漂移或结构合法但动态成员身份变化均拒绝", async () => {
  const extension = initialExtensionRow();
  const members = initialExtensionMembers();
  const invalid = members.map((member, i) =>
    i === 3 ? { ...member, definition: { ...member.definition, trusted: false } } : member,
  );
  const drift = initialFixture((index, round, rows) =>
    index === 3 && round === 1 ? [{ ...extension, members: JSON.stringify(invalid) }] : rows,
  );
  await assert.rejects(drift.run(), /末次固定初始扩展/u);
  assert.deepEqual(drift.calls.slice(-2), [rollback, "关闭"]);

  const different = members.map((member, i) => ({
    ...member,
    oid: String(18001 + i),
    ...(i === 3
      ? {
          definition: {
            ...member.definition,
            handler: "18001",
            inlineHandler: "18002",
            validator: "18003",
          },
        }
      : {}),
  }));
  const changed = { ...extension, members: JSON.stringify(different) };
  const stable = initialFixture((index, _round, rows) => (index === 3 ? [changed] : rows));
  assert.equal((await stable.run()).initialExtensionRowMatched, true);
  const f = initialFixture((index, round, rows) => (index === 3 && round === 1 ? [changed] : rows));
  await assert.rejects(f.run(), /初始目录或输出设置观察漂移/u);
  assert.deepEqual(f.calls.slice(-2), [rollback, "关闭"]);
});

void test("初始四库授权拒绝额外库、重复库、错误所有者和越权结果", async () => {
  const db = initialDatabaseRows();
  for (const rows of [
    db.slice(1),
    [db[0], db[0], ...db.slice(2)],
    [...db, db[0]],
    db.map((row, index) => (index === 0 ? { ...row, ownerMatched: false } : row)),
    db.map((row, index) => (index === 0 ? { ...row, expandedAcl: "非法原始授权" } : row)),
    db.map((row, index) => (index === 0 ? { ...row, expandedAcl: "[]" } : row)),
    db.map((row, index) => (index === 0 ? { ...row, extra: true } : row)),
  ]) {
    const f = initialFixture((index, _round, value) => (index === 4 ? rows : value));
    await assert.rejects(f.run(), /首次初始四库直接授权/u);
  }
});

void test("四库原始 ACL 区分普通库 NULL、模板显式授权与空数组，稳定错误亦拒绝", async () => {
  const db = initialDatabaseRows();
  for (const wrong of [
    db.map((row) => ({ ...row, rawAclNull: true })),
    db.map((row) => ({ ...row, rawAclNull: false })),
    db.map((row) => ({ ...row, rawAclNull: false, expandedAcl: "[]" })),
    db.map((row, index) => (index === 2 ? { ...row, expandedAcl: "[]" } : row)),
  ]) {
    for (const round of [0, 1]) {
      const f = initialFixture((index, r, rows) => (index === 4 && r === round ? wrong : rows));
      await assert.rejects(f.run(), /初始四库直接授权/u);
      assert.deepEqual(f.calls.slice(-2), [rollback, "关闭"]);
    }
    const stable = initialFixture((index, _round, rows) => (index === 4 ? wrong : rows));
    await assert.rejects(stable.run(), /首次初始四库直接授权/u);
  }
});

void test("四库完整授权共十八项且与数据库和 ACL 条目顺序无关", async () => {
  const db = initialDatabaseRows();
  const expanded = db.map((row) => JSON.parse(row.expandedAcl));
  assert.deepEqual(
    expanded.map((entries) => entries.length),
    [5, 5, 4, 4],
  );
  const reverse = db
    .map((row) => ({ ...row, expandedAcl: JSON.stringify(JSON.parse(row.expandedAcl).reverse()) }))
    .reverse();
  const f = initialFixture((index, round, rows) => (index === 4 && round === 1 ? reverse : rows));
  const report = await f.run();
  assert.equal(report.initialSelectedAclRowsMatched, true);
  assert.equal(report.initialIndependentBaselineVerified, false);
  assert.equal(report.baselineAclVerified, false);
  assert.ok(!JSON.stringify(report).includes("expandedAcl"));
});

void test("初始数据库 ACL 拒绝缺项、重复、额外权限、错误来源和授权选项", async () => {
  const db = initialDatabaseRows();
  /** @type {{grantor: string, grantee: string, privilege: string, grantable: boolean}[]} 独立合成授权条目。 */
  const entries = JSON.parse(db[0].expandedAcl);
  const invalid = [
    entries.slice(1),
    [...entries, entries[0]],
    [entries[0], entries[0], ...entries.slice(2)],
    entries.map((entry, index) => (index === 0 ? { ...entry, grantor: "11" } : entry)),
    entries.map((entry, index) => (index === 0 ? { ...entry, grantee: "11" } : entry)),
    entries.map((entry, index) => (index === 0 ? { ...entry, grantable: true } : entry)),
    entries.map((entry, index) => (index === 0 ? { ...entry, privilege: "USAGE" } : entry)),
    entries.map((entry, index) => (index === 0 ? { ...entry, extra: true } : entry)),
  ];
  for (const expanded of [
    ...invalid.map((entry) => JSON.stringify(entry)),
    "null",
    "{}",
    "[null]",
    "x".repeat(4097),
  ]) {
    const wrong = db.map((row, index) => (index === 0 ? { ...row, expandedAcl: expanded } : row));
    const f = initialFixture((index, _round, rows) => (index === 4 ? wrong : rows));
    await assert.rejects(f.run(), /首次初始四库直接授权/u);
    assert.deepEqual(f.calls.slice(-2), [rollback, "关闭"]);
  }
  // 模板不能额外保留 PUBLIC TEMPORARY，普通库不能缺少该项。
  for (const wrong of [
    db.map((row, index) => (index === 2 ? { ...row, expandedAcl: db[0].expandedAcl } : row)),
    db.map((row, index) => (index === 0 ? { ...row, expandedAcl: db[2].expandedAcl } : row)),
  ]) {
    const f = initialFixture((index, _round, rows) => (index === 4 ? wrong : rows));
    await assert.rejects(f.run(), /首次初始四库直接授权/u);
  }
});

void test("安装后额外角色成员关系和初始系统 ACL 漂移均拒绝", async () => {
  for (const index of [5, 6]) {
    for (const round of [0, 1]) {
      const f = initialFixture((i, r, rows) =>
        i === index && r === round
          ? index === 5
            ? [{ role: "未批准角色" }, ...rows.slice(1)]
            : [{ systemAclMatched: false }]
          : rows,
      );
      await assert.rejects(f.run(), /初始角色成员关系|初始选定系统对象授权/u);
    }
  }
});

void test("初始输出设置五项逐个漂移均拒绝且原始值不进入报告", async () => {
  const settings = initialRows()[7][0];
  for (const patch of [
    { timeZone: "Asia/Shanghai" },
    { dateStyle: "ISO, MDY" },
    { intervalStyle: "iso_8601" },
    { byteaOutput: "escape" },
    { lcMonetary: "C" },
  ]) {
    const f = initialFixture((index, round, rows) =>
      index === 7 && round === 1 ? [{ ...settings, ...patch }] : rows,
    );
    await assert.rejects(f.run(), /末次初始原生输出设置|初始目录或输出设置观察漂移/u);
  }
});

void test("初始输出设置稳定但违反已证实默认值时拒绝", async () => {
  const settings = initialRows()[7][0];
  for (const patch of [
    { intervalStyle: "iso_8601" },
    { byteaOutput: "escape" },
    { lcMonetary: "C" + String.fromCharCode(0) },
  ]) {
    const f = initialFixture((index, _round, rows) =>
      index === 7 ? [{ ...settings, ...patch }] : rows,
    );
    await assert.rejects(f.run(), /首次初始原生输出设置/u);
    assert.deepEqual(f.calls.slice(-2), [rollback, "关闭"]);
  }
});

void test("初始候选查询拒绝后不并发回滚且关闭错误不泄露原文", async () => {
  const f = initialFixture(
    (index, _round, rows) => {
      if (index === 4) throw new Error("模拟敏感连接信息");
      return rows;
    },
    async () => {
      throw new Error("模拟敏感关闭信息");
    },
  );
  await assert.rejects(
    f.run(),
    (error) =>
      error instanceof Error &&
      /在途查询状态未知，回滚未确认；控制驱动关闭未确认/u.test(error.message) &&
      !error.message.includes("模拟敏感"),
  );
  assert.ok(!f.calls.includes(rollback));
  assert.equal(f.calls.at(-1), "关闭");
});

void test("原身份入口和初始候选入口并发只能消费同一驱动一次", async () => {
  const f = initialFixture();
  const pending = f.run();
  await assert.rejects(verifyGatewayTrustNativeControlSession(f.driver, cluster), /已消费/u);
  await pending;
  await assert.rejects(f.run(), /已消费/u);
});

void test("初始系统 ACL 前后稳定错误或末次漂移仍拒绝且回滚关闭", async () => {
  const entries = listGatewayTrustExpectedSystemAcl(false);
  entries[0].grants[0][1] = "0";
  entries[0].initial[0][2][0][1] = "0";
  const wrong = [{ systemAclMatched: true, independentAcl: JSON.stringify(entries) }];
  for (const late of [false, true]) {
    const f = initialFixture((index, round, value) =>
      index === 6 && (!late || round === 1) ? wrong : value,
    );
    await assert.rejects(f.run(), /初始选定系统对象授权/u);
    assert.deepEqual(f.calls.slice(-2), [rollback, "关闭"]);
  }
});
