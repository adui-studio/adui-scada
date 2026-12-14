import assert from "node:assert/strict";
import { test } from "node:test";
import {
  assertGatewayTrustRetainedAuthLifecycle,
  createGatewayTrustRetainedAuthRegistry,
  gatewayTrustRetainedAuthTarget as target,
} from "./gateway-trust-db-retained-auth-state.mjs";

const fingerprint = "a".repeat(64);
const drift = "b".repeat(64);
const makeRun = () => () => ({ status: 0, stdout: "" });
const database = {
  id: "8ba2601f11b7e770aae7df1cb1c5f0905851bb2a3199db1edc95ad81f02ce45b",
  image: "sha256:4ea94de574c17f0372722806c949757050fbb1cd7648410fe45d6bba275cc00e",
  status: "running",
  running: true,
  pid: 84108,
  createdAt: "2026-12-14T07:38:01.207294797Z",
  startedAt: "2026-12-14T07:38:32.555813376Z",
  finishedAt: "0001-01-01T00:00:00Z",
  exitCode: 0,
  oomKilled: false,
  errorFree: true,
  restartCount: 0,
};
const tool = {
  id: "97774ad0433ec17e59de7f723e385a3132d152998eb55ccc9546806f7364c528",
  image: "sha256:09e3758be961e89b9109b7fcceffc62ff47b871db8fb7130fff4da0f5532429e",
  status: "exited",
  running: false,
  pid: 0,
  createdAt: "2026-12-14T07:38:11.749778357Z",
  startedAt: "2026-12-14T07:38:55.221218889Z",
  finishedAt: "2026-12-14T07:38:59.908933127Z",
  exitCode: 0,
  oomKilled: false,
  errorFree: true,
  restartCount: 0,
};
const lifecycleFailure = /成功代次生命周期或固定身份不一致/u;
const consumeFailure = /登记缺失、已消费或来源不一致/u;
const readFailure = /宿主消费复核失败；登记已废止，禁止重试/u;

void test("固定成功代次只接受已取证的原数据库运行与工具零退出", () => {
  assert.equal(Object.isFrozen(target), true);
  assert.equal(target.creationId, "69f7cf837d51a25cf627bbfa91a452eb");
  assert.doesNotThrow(() => assertGatewayTrustRetainedAuthLifecycle(database, tool));
  for (const changed of [
    { id: "c".repeat(64) },
    { image: "sha256:" + "c".repeat(64) },
    { status: "exited", running: false },
    { pid: 84109 },
    { startedAt: "2026-12-14T07:38:32.555813377Z" },
    { restartCount: 1 },
  ]) {
    assert.throws(
      () => assertGatewayTrustRetainedAuthLifecycle({ ...database, ...changed }, tool),
      lifecycleFailure,
    );
  }
  for (const changed of [
    { id: "d".repeat(64) },
    { exitCode: 1 },
    { status: "running", running: true },
    { oomKilled: true },
    { errorFree: false },
    { finishedAt: "2026-12-14T07:38:59.908933128Z" },
    { extra: true },
  ]) {
    assert.throws(
      () => assertGatewayTrustRetainedAuthLifecycle(database, { ...tool, ...changed }),
      lifecycleFailure,
    );
  }
});

void test("双次登记和双次消费复核只返回冻结证据，不授予数据库权限", () => {
  const registry = createGatewayTrustRetainedAuthRegistry();
  const run = makeRun();
  let reads = 0;
  const record = registry.register(run, () => {
    reads++;
    return fingerprint;
  });
  assert.equal(reads, 2);
  assert.equal(record.status, "GATEWAY_TRUST_RETAINED_AUTH_HOST_REGISTERED");
  assert.equal(Object.isFrozen(record), true);
  assert.equal(record.hostFingerprint, fingerprint);
  assert.equal(record.registrationConsumed, false);
  const result = registry.consume(run, record);
  assert.equal(reads, 4);
  assert.equal(result.status, "GATEWAY_TRUST_RETAINED_AUTH_HOST_CONSUMED");
  assert.equal(result.registrationConsumed, true);
  assert.equal(Object.isFrozen(result), true);
  for (const item of [record, result]) {
    assert.equal(item.databaseAuthenticated, false);
    assert.equal(item.databaseAccessed, false);
    assert.equal(item.databaseWritten, false);
    assert.equal(item.clusterIdentityVerified, false);
    assert.equal(item.reusableSession, false);
    assert.equal(item.productionAdmitted, false);
    assert.equal(item.databaseAdmissionPassed, false);
  }
  assert.throws(() => registry.consume(run, record), consumeFailure);
  assert.throws(() => registry.consume(run, result), consumeFailure);
  assert.throws(() => registry.register(run, () => fingerprint), /已使用/u);
  assert.equal(reads, 4);
});

void test("登记拒绝两次读取漂移、异常指纹及读取错误，并封闭原端口", () => {
  const reads = [
    () => {
      throw new Error("内部敏感异常样例");
    },
    () => "invalid",
    (() => {
      let count = 0;
      return () => (++count === 1 ? fingerprint : drift);
    })(),
  ];
  for (const read of reads) {
    const registry = createGatewayTrustRetainedAuthRegistry();
    const run = makeRun();
    assert.throws(() => registry.register(run, read), {
      message: "可信采集成功代次宿主登记失败；保留现场，禁止重试",
    });
    assert.throws(() => registry.register(run, () => fingerprint), /已使用/u);
  }
});

void test("拒绝复制、序列化、其他登记器及其他端口，错误端口永久废止原记录", () => {
  const registry = createGatewayTrustRetainedAuthRegistry();
  const other = createGatewayTrustRetainedAuthRegistry();
  const run = makeRun();
  let reads = 0;
  const record = registry.register(run, () => {
    reads++;
    return fingerprint;
  });
  assert.throws(() => registry.consume(run, { ...record }), consumeFailure);
  assert.throws(() => registry.consume(run, JSON.parse(JSON.stringify(record))), consumeFailure);
  assert.throws(() => other.consume(run, record), consumeFailure);
  assert.throws(() => registry.consume(makeRun(), record), consumeFailure);
  assert.throws(() => registry.consume(run, record), consumeFailure);
  assert.equal(reads, 2);
});

void test("消费拒绝稳定但已变化的指纹、双读漂移及读取失败，不恢复旧记录", () => {
  const readers = [
    () => drift,
    (() => {
      let count = 0;
      return () => (++count === 1 ? fingerprint : drift);
    })(),
    () => {
      throw new Error("内部敏感异常样例");
    },
  ];
  for (const after of readers) {
    const registry = createGatewayTrustRetainedAuthRegistry();
    const run = makeRun();
    let reads = 0;
    const record = registry.register(run, () => (++reads <= 2 ? fingerprint : after()));
    assert.throws(() => registry.consume(run, record), readFailure);
    const failedReads = reads;
    assert.throws(() => registry.consume(run, record), consumeFailure);
    assert.equal(reads, failedReads);
  }
});
