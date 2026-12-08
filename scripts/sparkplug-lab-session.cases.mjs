import assert from "node:assert/strict";
import test from "node:test";
import {
  createSparkplugInteropPlan,
  verifySparkplugInteropTrace,
} from "./sparkplug-lab-session.mjs";

const SESSION = "a".repeat(32);
const OTHER = "b".repeat(32);
const plan = createSparkplugInteropPlan(SESSION);
const roles = ["broker", "edge", "gateway"];
const ids = ["1", "2", "3", "4"].map((value) => value.repeat(64));

function flow(mode) {
  const will = mode === "will";
  const suffix = will ? "000000000002" : "000000000001";
  return {
    edgeClientId: "adui-edge-11111111-1111-4111-8111-" + suffix,
    gatewayClientId: "adui-gw-22222222-2222-4222-8222-" + suffix,
    subscriptions: plan.topics.map((topic) => ({ topic, granted: 1 })),
    deliveries: [
      { topic: plan.topics[0], qos: 0, retain: false, bdSeq: 7, seq: 0 },
      { topic: plan.topics[1], qos: 0, retain: false, seq: 1, value: 21 },
      { topic: plan.topics[2], qos: 0, retain: false, seq: 2, value: 22 },
      ...(will ? [{ topic: plan.topics[3], qos: 1, retain: false, bdSeq: 7 }] : []),
    ],
    samples: [
      { value: 21, quality: "GOOD" },
      { value: 22, quality: "GOOD" },
      ...(will ? [{ value: null, quality: "BAD" }] : []),
    ],
    edgePublishedDeath: 0,
    disconnectObserved: !will,
    socketClosed: true,
    oldGoodAfterClose: 0,
    reconnects: 0,
  };
}

function fixture() {
  return [
    {
      session: SESSION,
      stage: "prepared",
      elapsedMs: 100,
      payload: {
        imageId: plan.imageId,
        platformManifestDigest: plan.platformManifestDigest,
        riskReportSha256: plan.riskReportSha256,
        networkId: ids[0],
        networkName: plan.networkName,
        internal: true,
        hostPorts: [],
        volumes: [],
        containers: roles.map((role, index) => ({
          role,
          id: ids[index + 1],
          name: plan.names[role],
          running: false,
        })),
      },
    },
    {
      session: SESSION,
      stage: "authentication",
      elapsedMs: 200,
      payload: {
        edge: { reasonCode: 0, sessionPresent: false },
        gateway: { reasonCode: 0, sessionPresent: false },
        anonymousReasonCode: 0x87,
        wrongPasswordReasonCode: 0x86,
      },
    },
    {
      session: SESSION,
      stage: "acl",
      elapsedMs: 300,
      payload: plan.aclCases.map((probe) => ({
        probe,
        unauthorizedDeliveries: 0,
        positiveControlDeliveries: 1,
      })),
    },
    { session: SESSION, stage: "graceful", elapsedMs: 400, payload: flow("graceful") },
    { session: SESSION, stage: "will", elapsedMs: 500, payload: flow("will") },
    {
      session: SESSION,
      stage: "closed",
      elapsedMs: 600,
      payload: {
        removedContainerIds: ids.slice(1).reverse(),
        removedNetworkId: ids[0],
        remainingContainers: 0,
        remainingNetworks: 0,
        remainingVolumes: 0,
        secretsReleased: true,
      },
    },
  ];
}

void test("Sparkplug 固定会话计划不可变且不授权启动", () => {
  assert.equal(plan.startupAdmitted, false);
  assert.ok(Object.isFrozen(plan) && Object.isFrozen(plan.names) && Object.isFrozen(plan.topics));
  assert.notEqual(createSparkplugInteropPlan(OTHER).networkName, plan.networkName);
  for (const invalid of [null, "", "a".repeat(31), "A".repeat(32), "../" + SESSION])
    assert.throws(() => createSparkplugInteropPlan(invalid), /会话标识/u);
});

void test("Sparkplug 六阶段离线夹具通过仍不宣称真实互操作或启动", () => {
  assert.deepEqual(verifySparkplugInteropTrace(SESSION, fixture()), {
    status: "SPARKPLUG_INTEROP_OFFLINE_CONTRACT_VERIFIED",
    stageCount: 6,
    aclCaseCount: 12,
    startupAdmitted: false,
    brokerStarted: false,
    runtimeIsolationVerified: false,
    protocolInteropVerified: false,
  });
});

void test("Sparkplug 拒绝旧会话、阶段缺失、顺序错乱与超时", () => {
  const variants = [fixture().slice(1), fixture().reverse(), fixture(), fixture(), fixture()];
  variants[2][2].session = OTHER;
  variants[3][3].elapsedMs = 300;
  variants[4][5].elapsedMs = 120001;
  for (const trace of variants)
    assert.throws(() => verifySparkplugInteropTrace(SESSION, trace), /证据不匹配/u);
});

void test("Sparkplug 拒绝镜像与报告漂移、额外容器、重复身份、端口和卷", () => {
  for (const patch of [
    { imageId: "sha256:" + ids[0] },
    { platformManifestDigest: "sha256:" + ids[0] },
    { riskReportSha256: ids[0] },
    { internal: false },
    { hostPorts: [1883] },
    { volumes: ["其他卷"] },
    { containers: [] },
  ]) {
    const trace = fixture();
    Object.assign(trace[0].payload, patch);
    assert.throws(() => verifySparkplugInteropTrace(SESSION, trace), /隔离资源/u);
  }
  const trace = fixture();
  trace[0].payload.containers[1].id = ids[1];
  assert.throws(() => verifySparkplugInteropTrace(SESSION, trace), /隔离资源/u);
});

void test("Sparkplug 正向认证与匿名错误密码实际原因码不可用超时替代", () => {
  for (const patch of [
    { anonymousReasonCode: 0 },
    { wrongPasswordReasonCode: null },
    { gateway: { reasonCode: 0, sessionPresent: true } },
    { edge: { reasonCode: 0x87, sessionPresent: false } },
  ]) {
    const trace = fixture();
    Object.assign(trace[1].payload, patch);
    assert.throws(() => verifySparkplugInteropTrace(SESSION, trace), /正反向认证/u);
  }
});

void test("Sparkplug 越权观察必须完整且有合法正向对照", () => {
  for (const patch of [
    { unauthorizedDeliveries: 1 },
    { positiveControlDeliveries: 0 },
    { probe: "未知" },
  ]) {
    const trace = fixture();
    Object.assign(trace[2].payload[0], patch);
    assert.throws(() => verifySparkplugInteropTrace(SESSION, trace), /越权零交付/u);
  }
  const trace = fixture();
  trace[2].payload.pop();
  assert.throws(() => verifySparkplugInteropTrace(SESSION, trace), /越权零交付/u);
});

void test("Sparkplug 拒绝部分订阅、错误序号和正常断开出现死亡", () => {
  const variants = [fixture(), fixture(), fixture()];
  variants[0][3].payload.subscriptions[1].granted = 0;
  variants[1][3].payload.deliveries[2].seq = 3;
  variants[2][3].payload.deliveries.push(flow("will").deliveries[3]);
  for (const trace of variants)
    assert.throws(() => verifySparkplugInteropTrace(SESSION, trace), /正常断开/u);
});

void test("Sparkplug Will 必须关联独立客户端、匹配死亡与唯一 BAD 样本", () => {
  const variants = [fixture(), fixture(), fixture(), fixture(), fixture(), fixture()];
  variants[0][4].payload.edgeClientId = variants[0][3].payload.edgeClientId;
  variants[1][4].payload.deliveries[3].bdSeq = 6;
  variants[2][4].payload.deliveries[3].qos = 0;
  variants[3][4].payload.edgePublishedDeath = 1;
  variants[4][4].payload.samples.push({ value: null, quality: "BAD" });
  variants[5][4].payload.oldGoodAfterClose = 1;
  for (const trace of variants)
    assert.throws(() => verifySparkplugInteropTrace(SESSION, trace), /异常断开/u);
});

void test("Sparkplug 资源回收仅接受本会话确切身份且不能遗漏秘密", () => {
  for (const patch of [
    { removedContainerIds: [ids[1], ids[2]] },
    { removedNetworkId: "f".repeat(64) },
    { remainingContainers: 1 },
    { secretsReleased: false },
  ]) {
    const trace = fixture();
    Object.assign(trace[5].payload, patch);
    assert.throws(() => verifySparkplugInteropTrace(SESSION, trace), /精确回收/u);
  }
});
