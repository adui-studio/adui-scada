import assert from "node:assert/strict";
import test from "node:test";
import { verifyGatewayTrustNativeControlSession } from "./gateway-trust-db-native-session.mjs";

const cluster = "18446744073709551615";
const owner = "adui_scada_gateway_lab_owner";
const expectedFailure = /可信采集原生控制会话核验失败/u;
const begin = "BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY";
const rollback = "ROLLBACK";

function identity() {
  return {
    database: "adui_scada_gateway_trust_lab", role: owner, sessionRole: owner, version: "190000", systemIdentifier: cluster,
    backendPid: 42, backendStartMicros: "1796947200000001", transactionStartMicros: "1796947200000002",
    scramAuthenticated: true, loopback: true, readBoundaryMatched: true, serverSettingsMatched: true,
  };
}

/** @typedef {ReturnType<typeof identity>} Identity 合成身份行。 */
/** @typedef {{query?: (sql: string, index: number) => Promise<{rows: unknown[]}>, close?: () => Promise<void>}} Hooks 独立故障替身。 */
/** @param {Hooks} [hooks] 本次故障替身。 */
function fixture(hooks = {}) {
  /** @type {string[]} 实际命令调用名册。 */
  const calls = [];
  const driver = {
    familyId: "sql", targetId: "postgres",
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
  return fixture({ query: async (sql, index) => ({ rows: sql === begin || sql === rollback ? [] : [{ ...identity(), ...(index === at ? patch : {}) }] }) });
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
  for (const fragment of ["system_user = 'scram-sha-256:", "pg_catalog.pg_control_system()", "pg_catalog.pg_backend_pid()", "activity.backend_start", "transaction_timestamp()", "pg_current_xact_id_if_assigned() IS NULL", "default_transaction_read_only", "transaction_read_only", "repeatable read", "127.0.0.1", "pg_hba.conf"]) assert.ok(sql.includes(fragment));
  assert.equal(report.scramIdentityRowMatched, true);
  assert.equal(report.sameBackendMatched, true);
  assert.equal(report.sameTransactionMatched, true);
  assert.equal(report.rollbackResponseMatched, true);
  assert.equal(report.driverCloseResolved, true);
  assert.equal(report.systemIdentifier, cluster);
  assert.ok(Object.isFrozen(report));
  for (const name of ["clientScramRequired", "nativeConnectionVerified", "planningConnectionVerified", "databaseAuthenticated", "databaseBackendsReclaimed", "baselineCatalogVerified", "baselineAclVerified", "databaseAdmissionPassed", "planAdmitted", "databaseWriteAdmitted", "startupAdmitted", "productionAdmitted"]) assert.equal(Object.getOwnPropertyDescriptor(report, name)?.value, false);
  await assert.rejects(f.run(), /独占控制驱动不可用或已消费/u);
  assert.equal(f.calls.length, 5);
});

void test("首次身份拒绝明文、MD5、无认证、未知或空值的结果", async () => {
  for (const value of [false, null, "md5", "password", "trust", undefined]) {
    const f = changed({ scramAuthenticated: /** @type {boolean} 故意非法认证字段。 */ (/** @type {unknown} */ (value)) });
    await assert.rejects(f.run(), /首次同连接身份/u);
    assert.equal(f.calls.length, 4);
    assert.deepEqual(f.calls.slice(-2), [rollback, "关闭"]);
  }
});

void test("拒绝错误角色、数据库、集群、版本及只读启动边界", async () => {
  for (const patch of [{ database: "postgres" }, { role: "其他角色" }, { sessionRole: "其他角色" }, { version: "180000" }, { systemIdentifier: "1" }, { loopback: false }, { readBoundaryMatched: false }, { serverSettingsMatched: false }]) {
    const f = changed(patch);
    await assert.rejects(f.run(), /首次同连接身份/u);
    assert.deepEqual(f.calls.slice(-2), [rollback, "关闭"]);
  }
});

void test("拒绝同 PID 复用、不同 PID 或事务代次变化", async () => {
  for (const patch of [{ backendPid: 43 }, { backendStartMicros: "1796947200000000" }, { transactionStartMicros: "1796947200000003" }]) {
    const f = changed(patch, 3);
    await assert.rejects(f.run(), /末次同连接身份/u);
    assert.deepEqual(f.calls.slice(-2), [rollback, "关闭"]);
  }
});

void test("拒绝不合法的 PID、时间整数、时间倒序及额外身份字段", async () => {
  for (const patch of [{ backendPid: 0 }, { backendPid: 2147483648 }, { backendPid: 1.5 }, { backendStartMicros: "001" }, { transactionStartMicros: "1796947200000000" }, { transactionStartMicros: "9223372036854775808" }, { secret: "不应回显" }]) {
    const f = changed(patch);
    await assert.rejects(f.run(), (error) => error instanceof Error && /首次同连接身份/u.test(error.message) && !error.message.includes("不应回显"));
  }
});

void test("独立集群标识非法时消费并关闭驱动但不发出查询", async () => {
  for (const value of ["", "0", "01", "18446744073709551616", "1\n", "其他集群"]) {
    const f = fixture();
    await assert.rejects(verifyGatewayTrustNativeControlSession(f.driver, value), /固定集群或预算/u);
    assert.deepEqual(f.calls, ["关闭"]);
    await assert.rejects(f.run(), /已消费/u);
  }
});

void test("控制驱动形状与原生返回行数必须精确匹配", async () => {
  for (const rows of [[], [identity(), identity()], [null], ["非法行"]]) {
    const f = fixture({ query: async (sql) => ({ rows: sql === begin || sql === rollback ? [] : rows }) });
    await assert.rejects(f.run(), /首次同连接身份/u);
  }
  const f = fixture({ query: async (sql) => sql === begin || sql === rollback ? { rows: [] } : { rows: [identity()], command: "SELECT" } });
  await assert.rejects(f.run(), /首次同连接身份/u);
  const g = fixture();
  g.driver.targetId = "其他目标";
  await assert.rejects(g.run(), /独占控制驱动不可用/u);
  assert.deepEqual(g.calls, []);
});

void test("驱动方法替换时不发送后续查询或调用替换的关闭端口", async () => {
  const f = fixture({ query: async (sql) => {
    f.driver.query = async () => { throw new Error("不应调用替换端口"); };
    return { rows: sql === begin ? [] : [identity()] };
  } });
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
  const f = fixture({ query: async (sql) => {
    if (sql === begin) return { rows: [] };
    throw new Error("合成秘密");
  }, close: async () => { throw new Error("外部连接串"); } });
  await assert.rejects(f.run(), (error) => error instanceof Error && /首次同连接身份；在途查询状态未知，回滚未确认；控制驱动关闭未确认/u.test(error.message) && !/合成秘密|外部连接串/u.test(error.message));
  assert.equal(f.calls.includes(rollback), false);
  assert.equal(f.calls.at(-1), "关闭");
});

void test("回滚响应或关闭返回值异常均不得返回成功", async () => {
  const f = fixture({ query: async (sql) => ({ rows: sql === begin ? [] : sql === rollback ? [identity()] : [identity()] }) });
  await assert.rejects(f.run(), /回滚响应未确认/u);
  assert.equal(f.calls.at(-1), "关闭");
  const g = fixture();
  g.driver.close = /** @type {typeof g.driver.close} 故意违反关闭返回契约。 */ (/** @type {unknown} */ (async () => true));
  await assert.rejects(g.run(), /控制驱动关闭未确认/u);
});

void test("在途查询超时不并发发送回滚，仍尝试关闭且不签发证据", async () => {
  const f = fixture({ query: async (sql) => sql === begin ? { rows: [] } : new Promise(() => {}) });
  await assert.rejects(verifyGatewayTrustNativeControlSession(f.driver, cluster, { runMs: 200, queryMs: 40, cleanupMs: 100 }), /在途查询状态未知，回滚未确认/u);
  assert.equal(f.calls.length, 3);
  assert.equal(f.calls.includes(rollback), false);
  assert.equal(f.calls.at(-1), "关闭");
});

void test("关闭等待超时不会误报后端回收且旧驱动不可重试", async () => {
  const f = fixture({ close: async () => new Promise(() => {}) });
  await assert.rejects(verifyGatewayTrustNativeControlSession(f.driver, cluster, { runMs: 200, queryMs: 100, cleanupMs: 40 }), /控制驱动关闭未确认/u);
  assert.deepEqual(f.calls.slice(-2), [rollback, "关闭"]);
  await assert.rejects(f.run(), /已消费/u);
});

void test("同步驱动阻塞超过预算也不得继续发送身份或回滚查询", async () => {
  const f = fixture({ query: async () => {
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 60);
    return { rows: [] };
  } });
  await assert.rejects(verifyGatewayTrustNativeControlSession(f.driver, cluster, { runMs: 40, queryMs: 30, cleanupMs: 100 }), /开启只读事务；在途查询状态未知/u);
  assert.deepEqual(f.calls, [begin, "关闭"]);
});

void test("预算不能由外部扩大或使用非整数", async () => {
  for (const limits of [{ runMs: 15001, queryMs: 5000, cleanupMs: 3000 }, { runMs: 15000, queryMs: 5001, cleanupMs: 3000 }, { runMs: 15000, queryMs: 5000, cleanupMs: 3001 }, { runMs: 0, queryMs: 5000, cleanupMs: 3000 }, { runMs: 100, queryMs: 1.5, cleanupMs: 100 }]) {
    const f = fixture();
    await assert.rejects(verifyGatewayTrustNativeControlSession(f.driver, cluster, limits), /固定集群或预算/u);
    assert.deepEqual(f.calls, ["关闭"]);
  }
});

void test("固定控制端口必须返回异步结果且拒绝同步替代", async () => {
  const f = fixture();
  f.driver.query = /** @type {typeof f.driver.query} 故意替换异步契约。 */ (/** @type {unknown} */ (() => ({ rows: [] })));
  await assert.rejects(f.run(), /开启只读事务；在途查询状态未知/u);
  assert.deepEqual(f.calls, ["关闭"]);
  const g = fixture();
  g.driver.close = /** @type {typeof g.driver.close} 故意替换异步契约。 */ (/** @type {unknown} */ (() => {}));
  await assert.rejects(g.run(), /控制驱动关闭未确认/u);
});

void test("预算在异步操作前固定，拒绝通过外部修改延长等待", async () => {
  const limits = { runMs: 200, queryMs: 40, cleanupMs: 100 };
  const f = fixture({ query: async (sql) => {
    if (sql === begin) {
      limits.runMs = 15000;
      limits.queryMs = 5000;
      return { rows: [] };
    }
    return new Promise(() => {});
  } });
  await assert.rejects(verifyGatewayTrustNativeControlSession(f.driver, cluster, limits), /在途查询状态未知/u);
  assert.equal(f.calls.length, 3);
  assert.equal(f.calls.includes(rollback), false);
});
