import assert from "node:assert/strict";
import { test } from "node:test";
import { createGatewayTrustRetainedAuthRegistry } from "./gateway-trust-db-retained-auth-state.mjs";
import { createGatewayTrustRetainedClusterRegistry } from "./gateway-trust-db-retained-cluster-state.mjs";

const fingerprint = "a".repeat(64);
const identifier = "7654321098765432101";
const makeRun = () => () => ({ status: 0, stdout: "" });
const hostFailure = /宿主消费失败；保留现场，禁止重试/u;
const initialFailure = /初始核验失败；保留现场，禁止重试/u;
const afterFailure = /查询后宿主复核失败；保留现场，禁止重试/u;
const consumedFailure = /缺失、已消费或来源不一致/u;

function initialEvidence() {
  return {
    status: "GATEWAY_TRUST_INITIAL_DATABASE_CHECKED",
    systemIdentifier: identifier,
    ownerScramVerified: true,
    initialClusterCatalogChecked: true,
    hbaFileChecked: true,
    initialSchemasChecked: true,
    initialPublicAclChecked: true,
    initialLocaleChecked: true,
    checkedEmptyCategories: 23,
    transactionRolledBack: true,
    transportClosed: true,
    inspectorAuthenticated: false,
    baselineCatalogVerified: false,
    baselineAclVerified: false,
    databaseBackendsReclaimed: false,
    databaseAdmissionPassed: false,
    planAdmitted: false,
    databaseWriteAdmitted: false,
    productionAdmitted: false,
  };
}

/** @param {(count: number) => string} read 固定宿主读取替身。 @param {() => Promise<unknown>} verify 固定初始查询替身。 */
function fixture(read = () => fingerprint, verify = async () => initialEvidence()) {
  const host = createGatewayTrustRetainedAuthRegistry();
  const run = makeRun();
  const counts = { reads: 0, queries: 0 };
  const record = host.register(run, () => read(++counts.reads));
  const registry = createGatewayTrustRetainedClusterRegistry(
    (port, original) => host.beginCluster(port, original),
    async (port) => {
      assert.equal(port, run);
      counts.queries++;
      assert.equal(counts.reads, 4);
      return verify();
    },
  );
  return { host, run, counts, record, registry };
}

void test("候选登记复用原宿主六次读取且仅从一次固定查询取得标识", async () => {
  const f = fixture();
  const record = await f.registry.register(f.run, f.record);
  assert.deepEqual(f.counts, { reads: 6, queries: 1 });
  assert.equal(Object.isFrozen(record), true);
  assert.equal(record.systemIdentifier, identifier);
  assert.equal(record.hostFingerprint, fingerprint);
  assert.equal(record.initialQueryEvidenceMatched, true);
  assert.equal(record.hostBoundaryMatched, true);
  assert.equal(record.diagnosticOnly, true);
  assert.equal(record.registrationConsumed, false);
  const consumed = f.registry.consume(f.run, record);
  assert.equal(consumed.registrationConsumed, true);
  assert.equal(Object.isFrozen(consumed), true);
  assert.equal(consumed.systemIdentifier, identifier);
  for (const item of [record, consumed]) {
    assert.equal(item.clusterIdentityVerified, false);
    assert.equal(item.databaseAuthenticated, false);
    assert.equal(item.databaseAccessed, false);
    assert.equal(item.databaseWritten, false);
    assert.equal(item.databaseBackendsReclaimed, false);
    assert.equal(item.reusableSession, false);
    assert.equal(item.startupAdmitted, false);
    assert.equal(item.databaseAdmissionPassed, false);
    assert.equal(item.planAdmitted, false);
    assert.equal(item.databaseWriteAdmitted, false);
    assert.equal(item.productionAdmitted, false);
  }
  assert.throws(() => f.host.consume(f.run, f.record), consumedFailure);
  assert.throws(() => f.registry.consume(f.run, record), consumedFailure);
  assert.throws(() => f.registry.consume(f.run, consumed), consumedFailure);
  assert.deepEqual(f.counts, { reads: 6, queries: 1 });
});

void test("伪造宿主记录、序列化记录或其他端口在查询前拒绝", async () => {
  for (const change of ["copy", "json", "other"]) {
    const f = fixture();
    const record =
      change === "copy"
        ? { ...f.record }
        : change === "json"
          ? JSON.parse(JSON.stringify(f.record))
          : f.record;
    const port = change === "other" ? makeRun() : f.run;
    await assert.rejects(f.registry.register(port, record), hostFailure);
    await assert.rejects(f.registry.register(port, f.record), /已使用/u);
    assert.deepEqual(f.counts, { reads: 2, queries: 0 });
  }
});

void test("同一端口并发登记立即拒绝且不打开第二次查询", async () => {
  /** @type {() => void} 释放固定查询替身。 */
  let release = () => {};
  const gate = new Promise((resolve) => {
    release = () => resolve(undefined);
  });
  const f = fixture(
    () => fingerprint,
    async () => {
      await gate;
      return initialEvidence();
    },
  );
  const pending = f.registry.register(f.run, f.record);
  try {
    await assert.rejects(f.registry.register(f.run, f.record), /已使用/u);
    assert.deepEqual(f.counts, { reads: 4, queries: 1 });
  } finally {
    release();
  }
  const record = await pending;
  assert.equal(record.systemIdentifier, identifier);
  assert.deepEqual(f.counts, { reads: 6, queries: 1 });
});

void test("初始证据逐项拒绝且查询异常也执行末次宿主复核", async () => {
  const patches = [
    { systemIdentifier: "0" },
    { systemIdentifier: "18446744073709551616" },
    { systemIdentifier: 1 },
    { ownerScramVerified: false },
    { initialClusterCatalogChecked: false },
    { hbaFileChecked: false },
    { initialSchemasChecked: false },
    { initialPublicAclChecked: false },
    { initialLocaleChecked: false },
    { checkedEmptyCategories: 22 },
    { transactionRolledBack: false },
    { transportClosed: false },
    { databaseBackendsReclaimed: true },
    { productionAdmitted: true },
    { extra: "内部敏感诊断" },
  ];
  for (const patch of patches) {
    const f = fixture(
      () => fingerprint,
      async () => ({ ...initialEvidence(), ...patch }),
    );
    await assert.rejects(f.registry.register(f.run, f.record), initialFailure);
    assert.deepEqual(f.counts, { reads: 6, queries: 1 });
    await assert.rejects(f.registry.register(f.run, f.record), /已使用/u);
  }
  const f = fixture(
    () => fingerprint,
    async () => {
      throw new Error("内部敏感诊断");
    },
  );
  await assert.rejects(f.registry.register(f.run, f.record), {
    message: "可信采集集群候选初始核验失败；保留现场，禁止重试",
  });
  assert.deepEqual(f.counts, { reads: 6, queries: 1 });
});

void test("查询前宿主漂移或查询后稳定漂移和读取异常均封闭候选", async () => {
  const before = fixture((count) => (count <= 2 ? fingerprint : "b".repeat(64)));
  await assert.rejects(before.registry.register(before.run, before.record), hostFailure);
  assert.deepEqual(before.counts, { reads: 4, queries: 0 });
  for (const read of [
    /** @param {number} count 读取次数。 */
    (count) => (count <= 4 ? fingerprint : "b".repeat(64)),
    /** @param {number} count 读取次数。 */
    (count) => (count === 6 ? "b".repeat(64) : fingerprint),
    /** @param {number} count 读取次数。 */
    (count) => {
      if (count === 5) throw new Error("内部敏感诊断");
      return fingerprint;
    },
  ]) {
    const f = fixture(read);
    await assert.rejects(f.registry.register(f.run, f.record), {
      message: "可信采集集群候选查询后宿主复核失败；保留现场，禁止重试",
    });
    assert.equal(f.counts.queries, 1);
    await assert.rejects(f.registry.register(f.run, f.record), /已使用/u);
  }
});

void test("候选拒绝复制、跨登记器及换端口消费，换端口后永久废止", async () => {
  const f = fixture();
  const other = fixture();
  const record = await f.registry.register(f.run, f.record);
  assert.throws(() => f.registry.consume(f.run, { ...record }), consumedFailure);
  assert.throws(
    () => f.registry.consume(f.run, JSON.parse(JSON.stringify(record))),
    consumedFailure,
  );
  assert.throws(() => other.registry.consume(f.run, record), consumedFailure);
  assert.throws(() => f.registry.consume(other.run, record), consumedFailure);
  assert.throws(() => f.registry.consume(f.run, record), consumedFailure);
  assert.deepEqual(f.counts, { reads: 6, queries: 1 });
});

void test("宿主复核范围一次结束，失败后也不能恢复或重复消费", () => {
  for (const drift of [false, true]) {
    const host = createGatewayTrustRetainedAuthRegistry();
    const run = makeRun();
    let reads = 0;
    const record = host.register(run, () =>
      ++reads > 4 && drift ? "b".repeat(64) : fingerprint,
    );
    const scope = host.beginCluster(run, record);
    assert.equal(Object.isFrozen(scope), true);
    assert.equal(scope.evidence.registrationConsumed, true);
    assert.throws(() => host.consume(run, record), consumedFailure);
    if (drift) assert.throws(() => scope.finish(), /消费复核失败/u);
    else assert.doesNotThrow(() => scope.finish());
    assert.throws(() => scope.finish(), /复核范围已结束/u);
    assert.equal(reads, 6);
  }
});
