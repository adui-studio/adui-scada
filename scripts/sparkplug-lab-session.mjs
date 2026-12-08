import { isDeepStrictEqual } from "node:util";

const IMAGE_ID = "sha256:43e47ec92787b437e9695763ef86e901bf8ff50816a5c7e541206ceb49d6fa7f";
const MANIFEST = "sha256:c37f41fef9e7790d107eb5b81108b8b388913d99f0a6a96ce534f06bf2a6cdc5";
const REPORT = "afec01304ef7609c9e5bd4c2e843e0bc85670ace94f6b92392f4332337ee327a";
const ROOT = "spBv1.0/ADuiLab";
const TOPICS = Object.freeze([
  ROOT + "/NBIRTH/Node",
  ROOT + "/DBIRTH/Node/Device",
  ROOT + "/DDATA/Node/Device",
  ROOT + "/NDEATH/Node",
  ROOT + "/DDEATH/Node/Device",
]);
const ROLES = Object.freeze(["broker", "edge", "gateway"]);
const STAGES = Object.freeze(["prepared", "authentication", "acl", "graceful", "will", "closed"]);
const ACL_CASES = Object.freeze([
  "gateway-data-publish",
  "gateway-ncmd-publish",
  "gateway-dcmd-publish",
  "edge-cross-group-publish",
  "edge-ncmd-publish",
  "edge-dcmd-publish",
  "edge-subscribe",
  "gateway-wildcard-subscribe",
  "gateway-shared-subscribe",
  "gateway-cross-group-subscribe",
  "edge-retained-publish",
  "edge-disallowed-qos",
]);
const SESSION_MS = 120000;
const ID = /^[0-9a-f]{64}$/u;
const SESSION_ID = /^[0-9a-f]{32}$/u;
const CLIENT_ID =
  /^adui-(?:edge|gw)-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u;

function requireEvidence(condition, stage) {
  if (!condition) throw new Error("Sparkplug 离线会话证据不匹配：" + stage);
}

function exact(actual, expected, stage) {
  requireEvidence(isDeepStrictEqual(actual, expected), stage);
}

function validId(value) {
  return typeof value === "string" && ID.test(value);
}

/** 固定会话描述不包含启动命令，也不是风险接受或真实执行授权。 */
export function createSparkplugInteropPlan(session) {
  requireEvidence(typeof session === "string" && SESSION_ID.test(session), "会话标识");
  const prefix = "adui-scada-sparkplug-lab-" + session;
  return Object.freeze({
    session,
    imageId: IMAGE_ID,
    platformManifestDigest: MANIFEST,
    riskReportSha256: REPORT,
    networkName: prefix + "-network",
    names: Object.freeze({
      broker: prefix + "-broker",
      edge: prefix + "-edge",
      gateway: prefix + "-gateway",
    }),
    labels: Object.freeze({
      "org.adui.scada.sparkplug.scope": "interop-candidate",
      "org.adui.scada.sparkplug.session": session,
    }),
    topics: TOPICS,
    aclCases: ACL_CASES,
    sessionTimeoutMs: SESSION_MS,
    startupAdmitted: false,
  });
}

function verifyPrepared(plan, payload) {
  const stage = "隔离资源";
  requireEvidence(validId(payload?.networkId), stage);
  requireEvidence(
    Array.isArray(payload?.containers) && payload.containers.length === ROLES.length,
    stage,
  );
  const ids = [payload.networkId];
  for (const [index, role] of ROLES.entries()) {
    const row = payload.containers[index];
    requireEvidence(validId(row?.id), stage);
    exact(row, { role, id: row.id, name: plan.names[role], running: false }, stage);
    ids.push(row.id);
  }
  requireEvidence(new Set(ids).size === ids.length, stage);
  exact(
    payload,
    {
      imageId: plan.imageId,
      platformManifestDigest: plan.platformManifestDigest,
      riskReportSha256: plan.riskReportSha256,
      networkId: payload.networkId,
      networkName: plan.networkName,
      internal: true,
      hostPorts: [],
      volumes: [],
      containers: payload.containers,
    },
    stage,
  );
  return ids;
}

function verifyAuthentication(payload) {
  const stage = "正反向认证";
  const denied = (code) => code === 0x86 || code === 0x87;
  requireEvidence(
    denied(payload?.anonymousReasonCode) && denied(payload?.wrongPasswordReasonCode),
    stage,
  );
  exact(
    payload,
    {
      edge: { reasonCode: 0, sessionPresent: false },
      gateway: { reasonCode: 0, sessionPresent: false },
      anonymousReasonCode: payload.anonymousReasonCode,
      wrongPasswordReasonCode: payload.wrongPasswordReasonCode,
    },
    stage,
  );
}

function verifyAcl(payload) {
  const stage = "越权零交付";
  requireEvidence(Array.isArray(payload) && payload.length === ACL_CASES.length, stage);
  // 仅核对归一化观察；零交付本身不能替代真实 Broker 拒绝报文。
  for (const [index, probe] of ACL_CASES.entries()) {
    exact(
      payload[index],
      { probe, unauthorizedDeliveries: 0, positiveControlDeliveries: 1 },
      stage,
    );
  }
}

function verifyFlow(payload, mode, usedClients) {
  const stage = mode === "graceful" ? "正常断开" : "异常断开";
  for (const role of ["edge", "gateway"]) {
    const id = payload?.[role + "ClientId"];
    const prefix = role === "edge" ? "adui-edge-" : "adui-gw-";
    requireEvidence(
      typeof id === "string" && CLIENT_ID.test(id) && id.startsWith(prefix) && !usedClients.has(id),
      stage,
    );
    usedClients.add(id);
  }
  const will = mode === "will";
  exact(
    payload,
    {
      edgeClientId: payload.edgeClientId,
      gatewayClientId: payload.gatewayClientId,
      subscriptions: TOPICS.map((topic) => ({ topic, granted: 1 })),
      deliveries: [
        { topic: TOPICS[0], qos: 0, retain: false, bdSeq: 7, seq: 0 },
        { topic: TOPICS[1], qos: 0, retain: false, seq: 1, value: 21 },
        { topic: TOPICS[2], qos: 0, retain: false, seq: 2, value: 22 },
        ...(will ? [{ topic: TOPICS[3], qos: 1, retain: false, bdSeq: 7 }] : []),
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
    },
    stage,
  );
}

/** 只校验固定顺序的离线观察夹具；没有真实执行端口，不验证外部证据真实性。 */
export function verifySparkplugInteropTrace(session, trace) {
  const plan = createSparkplugInteropPlan(session);
  requireEvidence(Array.isArray(trace) && trace.length === STAGES.length, "阶段数量");
  const usedClients = new Set();
  let previous = -1;
  let ids = [];
  for (const [index, stage] of STAGES.entries()) {
    const row = trace[index];
    requireEvidence(
      Number.isSafeInteger(row?.elapsedMs) &&
        row.elapsedMs > previous &&
        row.elapsedMs <= SESSION_MS,
      "会话时限",
    );
    exact(
      row,
      { session, stage, elapsedMs: row.elapsedMs, payload: row.payload },
      "阶段身份与顺序",
    );
    previous = row.elapsedMs;
    const payload = row.payload;
    if (stage === "prepared") ids = verifyPrepared(plan, payload);
    else if (stage === "authentication") verifyAuthentication(payload);
    else if (stage === "acl") verifyAcl(payload);
    else if (stage === "graceful" || stage === "will") verifyFlow(payload, stage, usedClients);
    else
      exact(
        payload,
        {
          removedContainerIds: ids.slice(1).reverse(),
          removedNetworkId: ids[0],
          remainingContainers: 0,
          remainingNetworks: 0,
          remainingVolumes: 0,
          secretsReleased: true,
        },
        "精确回收",
      );
  }
  return Object.freeze({
    status: "SPARKPLUG_INTEROP_OFFLINE_CONTRACT_VERIFIED",
    stageCount: STAGES.length,
    aclCaseCount: ACL_CASES.length,
    startupAdmitted: false,
    brokerStarted: false,
    runtimeIsolationVerified: false,
    protocolInteropVerified: false,
  });
}
