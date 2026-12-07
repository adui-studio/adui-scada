import { expect, test } from "vite-plus/test";
import {
  decideGatewayMappingReplacement,
  decideGatewayRegistrationTransition,
  decideGatewaySessionStart,
  decideGatewayTrustedBatch,
} from "./gateway-trust-policy.js";
import type {
  GatewayAuthorizationMapping,
  GatewayMachineRegistration,
  GatewaySessionChallenge,
  GatewaySessionStartRequest,
  GatewayTrustRejectCode,
  GatewayTrustSnapshot,
  GatewayTrustedBatchRequest,
  GatewayTrustedSession,
} from "./gateway-trust-policy.js";
import type { GatewayAcquisitionSample } from "@adui/scada-core";

const at = "2026-12-07T01:00:00.000Z";
const later = "2026-12-07T01:00:01.000Z";
const expires = "2026-12-07T01:01:00.000Z";
const earlier = "2026-12-07T00:59:59.000Z";
const scope = Object.freeze({ tenantId: "tenant-a", projectId: "project-a", mappingVersion: 1 });
const connection = Object.freeze({
  gatewayId: "gateway-a",
  certificateId: "certificate-a",
  connectionId: "connection-a",
  startupGeneration: 1,
});
const registration: GatewayMachineRegistration = Object.freeze({
  gatewayId: connection.gatewayId,
  tenantId: scope.tenantId,
  certificateId: connection.certificateId,
  certificateNotBefore: earlier,
  certificateNotAfter: expires,
  status: "ACTIVE",
  generation: 1,
});
const mapping: GatewayAuthorizationMapping = Object.freeze({
  ...scope,
  gatewayId: registration.gatewayId,
  tags: Object.freeze([
    Object.freeze({ tagId: "level", dataType: "number" as const }),
    Object.freeze({ tagId: "running", dataType: "boolean" as const }),
    Object.freeze({ tagId: "unknown", dataType: "unknown" as const }),
  ]),
});
const challenge: GatewaySessionChallenge = Object.freeze({
  ...scope,
  ...connection,
  challengeId: "challenge-a",
  registrationGeneration: registration.generation,
  issuedAt: earlier,
  expiresAt: expires,
  consumed: false,
});

function authority(overrides: Partial<GatewayTrustSnapshot> = {}): GatewayTrustSnapshot {
  return Object.freeze({
    startupGeneration: 1,
    registrations: Object.freeze([registration]),
    mappings: Object.freeze([mapping]),
    sessions: Object.freeze([]),
    challenges: Object.freeze([challenge]),
    ...overrides,
  });
}

function request(overrides: Partial<GatewaySessionStartRequest> = {}): GatewaySessionStartRequest {
  return {
    connection,
    scope,
    now: at,
    presentedChallengeId: challenge.challengeId,
    nextSessionId: "session-a",
    ...overrides,
  };
}

function deny(code: GatewayTrustRejectCode, requiresResync = false) {
  return { status: "REJECTED", code, requiresResync };
}

function start(snapshot = authority(), startRequest = request()): GatewayTrustSnapshot {
  const result = decideGatewaySessionStart(snapshot, startRequest);
  if (result.status !== "ACCEPTED") throw new Error("离线会话夹具建立失败：" + result.code);
  return Object.freeze({
    ...snapshot,
    registrations: Object.freeze(
      snapshot.registrations.map((record) =>
        record.gatewayId === result.registration.gatewayId ? result.registration : record,
      ),
    ),
    sessions: Object.freeze([
      ...snapshot.sessions.filter((session) => session.gatewayId !== result.session.gatewayId),
      result.session,
    ]),
    challenges: Object.freeze(
      snapshot.challenges.map((item) =>
        item.challengeId === result.consumedChallenge.challengeId ? result.consumedChallenge : item,
      ),
    ),
  });
}

function sample(overrides: Partial<GatewayAcquisitionSample> = {}): GatewayAcquisitionSample {
  return { tagId: "level", value: 42, quality: "GOOD", sourceTimestamp: null, ...overrides };
}

function full(): GatewayAcquisitionSample[] {
  return [
    sample(),
    sample({ tagId: "running", value: false }),
    sample({ tagId: "unknown", value: null, quality: "BAD" }),
  ];
}

function batch(
  samples: readonly GatewayAcquisitionSample[] = full(),
  sequence = 1,
  kind: "snapshot" | "delta" = "snapshot",
  sessionId = "session-a",
) {
  return { contractVersion: 1, sessionId, batchSequence: sequence, kind, samples };
}

function upload(overrides: Partial<GatewayTrustedBatchRequest> = {}): GatewayTrustedBatchRequest {
  return { connection, scope, receivedAt: at, input: batch(), ...overrides };
}

function commitCandidate(snapshot: GatewayTrustSnapshot, input = upload()): GatewayTrustSnapshot {
  const result = decideGatewayTrustedBatch(snapshot, input);
  if (result.status !== "ACCEPTED") throw new Error("离线批次夹具接受失败：" + result.code);
  return Object.freeze({ ...snapshot, sessions: Object.freeze([result.session]) });
}

function other(status: GatewayMachineRegistration["status"] = "ACTIVE") {
  return { ...registration, gatewayId: "gateway-b", certificateId: "certificate-b", status };
}

function otherMapping(
  overrides: Partial<GatewayAuthorizationMapping> = {},
): GatewayAuthorizationMapping {
  return { ...mapping, gatewayId: "gateway-b", ...overrides };
}

test("已绑定机器和有效挑战仅返回冻结会话签发候选，原权威快照不变", () => {
  const snapshot = authority();
  const before = JSON.stringify(snapshot);
  const result = decideGatewaySessionStart(snapshot, request());
  expect(result.status).toBe("ACCEPTED");
  if (result.status !== "ACCEPTED") throw new Error("会话候选未生成");
  expect(result.registration.generation).toBe(2);
  expect(result.consumedChallenge.consumed).toBe(true);
  expect(result.session).toEqual({
    ...scope,
    ...connection,
    registrationGeneration: 2,
    establishedAt: at,
    acquisition: {
      sessionId: "session-a",
      status: "WAITING_SNAPSHOT",
      lastBatchSequence: 0,
      lastReceivedAt: null,
    },
  });
  expect(Object.isFrozen(result)).toBe(true);
  expect(Object.isFrozen(result.registration)).toBe(true);
  expect(Object.isFrozen(result.consumedChallenge)).toBe(true);
  expect(Object.isFrozen(result.session.acquisition)).toBe(true);
  expect(JSON.stringify(snapshot)).toBe(before);
});

test("未知机器、证书绑定不符和未生效登记全部拒绝", () => {
  expect(
    decideGatewaySessionStart(
      authority(),
      request({
        connection: { ...connection, gatewayId: "missing" },
      }),
    ),
  ).toEqual(deny("UNKNOWN_GATEWAY"));
  expect(
    decideGatewaySessionStart(
      authority(),
      request({
        connection: { ...connection, certificateId: "wrong" },
      }),
    ),
  ).toEqual(deny("IDENTITY_MISMATCH"));
  expect(
    decideGatewaySessionStart(
      authority({
        registrations: [{ ...registration, status: "PENDING" }],
      }),
      request(),
    ),
  ).toEqual(deny("INACTIVE_REGISTRATION"));
  expect(
    decideGatewaySessionStart(
      authority({
        registrations: [{ ...registration, status: "SUSPENDED" }],
      }),
      request(),
    ),
  ).toEqual(deny("INACTIVE_REGISTRATION"));
  expect(
    decideGatewaySessionStart(
      authority({
        registrations: [{ ...registration, status: "REVOKED" }],
      }),
      request(),
    ),
  ).toEqual(deny("INACTIVE_REGISTRATION"));
});

test("证书时间左闭右开并拒绝非法平台时钟", () => {
  expect(decideGatewaySessionStart(authority(), request({ now: earlier })).status).toBe("ACCEPTED");
  expect(
    decideGatewaySessionStart(
      authority(),
      request({
        now: "2026-12-07T00:59:58.999Z",
      }),
    ),
  ).toEqual(deny("CERTIFICATE_NOT_CURRENT"));
  expect(decideGatewaySessionStart(authority(), request({ now: expires }))).toEqual(
    deny("CERTIFICATE_NOT_CURRENT"),
  );
  expect(
    decideGatewaySessionStart(
      authority(),
      request({
        now: "2026-02-30T00:00:00.000Z",
      }),
    ),
  ).toEqual(deny("INVALID_RECEIVED_AT"));
});

test("重复机器、重复证书、重复映射和非法 Tag 类型拒绝", () => {
  expect(
    decideGatewaySessionStart(
      authority({ registrations: [registration, registration] }),
      request(),
    ),
  ).toEqual(deny("INVALID_AUTHORITY"));
  expect(
    decideGatewaySessionStart(
      authority({
        registrations: [registration, { ...other(), certificateId: registration.certificateId }],
      }),
      request(),
    ),
  ).toEqual(deny("INVALID_AUTHORITY"));
  expect(decideGatewaySessionStart(authority({ mappings: [mapping, mapping] }), request())).toEqual(
    deny("INVALID_AUTHORITY"),
  );
  expect(
    decideGatewaySessionStart(
      authority({
        mappings: [{ ...mapping, tags: [mapping.tags[0], mapping.tags[0]] }],
      }),
      request(),
    ),
  ).toEqual(deny("INVALID_AUTHORITY"));
  expect(
    decideGatewaySessionStart(
      authority({
        mappings: [{ ...mapping, tags: [] }],
      }),
      request(),
    ),
  ).toEqual(deny("INVALID_AUTHORITY"));
});

test("不信任请求自报的租户、工程、映射版本和跨租户授权记录", () => {
  expect(
    decideGatewaySessionStart(
      authority(),
      request({
        scope: { ...scope, tenantId: "tenant-b" },
      }),
    ),
  ).toEqual(deny("SCOPE_MISMATCH"));
  expect(
    decideGatewaySessionStart(
      authority(),
      request({
        scope: { ...scope, projectId: "project-b" },
      }),
    ),
  ).toEqual(deny("SCOPE_MISMATCH"));
  expect(
    decideGatewaySessionStart(
      authority(),
      request({
        scope: { ...scope, mappingVersion: 2 },
      }),
    ),
  ).toEqual(deny("SCOPE_MISMATCH"));
  expect(
    decideGatewaySessionStart(
      authority({
        mappings: [{ ...mapping, tenantId: "tenant-b" }],
      }),
      request(),
    ),
  ).toEqual(deny("INVALID_AUTHORITY"));
});

test("同租户工程 Tag 跨当前映射版本仍禁止重复活动所有者", () => {
  const snapshot = authority({
    registrations: [registration, other()],
    mappings: [mapping, otherMapping({ mappingVersion: 2 })],
  });
  expect(decideGatewaySessionStart(snapshot, request())).toEqual(deny("OWNERSHIP_CONFLICT"));
});

test("同名 Tag 跨不同租户或工程隔离，停用来源不具有活动所有权", () => {
  expect(
    decideGatewaySessionStart(
      authority({
        registrations: [registration, other()],
        mappings: [mapping, otherMapping({ projectId: "project-b" })],
      }),
      request(),
    ).status,
  ).toBe("ACCEPTED");
  expect(
    decideGatewaySessionStart(
      authority({
        registrations: [registration, { ...other(), tenantId: "tenant-b" }],
        mappings: [mapping, otherMapping({ tenantId: "tenant-b" })],
      }),
      request(),
    ).status,
  ).toBe("ACCEPTED");
  expect(
    decideGatewaySessionStart(
      authority({
        registrations: [registration, other("SUSPENDED")],
        mappings: [mapping, otherMapping()],
      }),
      request(),
    ).status,
  ).toBe("ACCEPTED");
});

test("登记只能经明确状态迁移并推进代次，撤销状态不可恢复", () => {
  const pending = authority({ registrations: [{ ...registration, status: "PENDING" }] });
  const activated = decideGatewayRegistrationTransition(pending, "gateway-a", "ACTIVE", at);
  expect(activated).toEqual({
    status: "ACCEPTED",
    registration: { ...registration, generation: 2 },
  });
  expect(decideGatewayRegistrationTransition(authority(), "gateway-a", "SUSPENDED", at)).toEqual({
    status: "ACCEPTED",
    registration: { ...registration, status: "SUSPENDED", generation: 2 },
  });
  expect(
    decideGatewayRegistrationTransition(
      authority({
        registrations: [{ ...registration, status: "SUSPENDED" }],
      }),
      "gateway-a",
      "ACTIVE",
      at,
    ),
  ).toEqual({ status: "ACCEPTED", registration: { ...registration, generation: 2 } });
  expect(
    decideGatewayRegistrationTransition(
      authority({
        registrations: [{ ...registration, status: "REVOKED" }],
      }),
      "gateway-a",
      "ACTIVE",
      at,
    ),
  ).toEqual(deny("INVALID_TRANSITION"));
  expect(decideGatewayRegistrationTransition(authority(), "gateway-a", "PENDING", at)).toEqual(
    deny("INVALID_TRANSITION"),
  );
  expect(pending.registrations[0].status).toBe("PENDING");
});

test("激活必须有映射、有效证书且不得抢占活动 Tag 所有权", () => {
  expect(
    decideGatewayRegistrationTransition(
      authority({
        registrations: [registration, other("PENDING")],
        mappings: [mapping, otherMapping()],
      }),
      "gateway-b",
      "ACTIVE",
      at,
    ),
  ).toEqual(deny("OWNERSHIP_CONFLICT"));
  expect(
    decideGatewayRegistrationTransition(
      authority({
        registrations: [{ ...registration, status: "PENDING" }],
        mappings: [],
      }),
      "gateway-a",
      "ACTIVE",
      at,
    ),
  ).toEqual(deny("SCOPE_MISMATCH"));
  expect(
    decideGatewayRegistrationTransition(
      authority({
        registrations: [{ ...registration, status: "PENDING" }],
      }),
      "gateway-a",
      "ACTIVE",
      expires,
    ),
  ).toEqual(deny("CERTIFICATE_NOT_CURRENT"));
});

test("登记安全代次耗尽拒绝活动或新会话，不发生整数回绕", () => {
  const exhausted = authority({
    registrations: [{ ...registration, generation: Number.MAX_SAFE_INTEGER }],
  });
  expect(decideGatewaySessionStart(exhausted, request())).toEqual(deny("GENERATION_EXHAUSTED"));
  expect(decideGatewayRegistrationTransition(exhausted, "gateway-a", "SUSPENDED", at)).toEqual(
    deny("GENERATION_EXHAUSTED"),
  );
  const limit = Number.MAX_SAFE_INTEGER - 1;
  expect(
    decideGatewaySessionStart(
      authority({
        registrations: [{ ...registration, generation: limit }],
        challenges: [{ ...challenge, registrationGeneration: limit }],
      }),
      request(),
    ),
  ).toEqual(deny("GENERATION_EXHAUSTED"));
});

test("映射替换只接受连续新版本，复制 Tag 类型并推进安全代次", () => {
  const snapshot = authority();
  const before = JSON.stringify(snapshot);
  const tags: GatewayAuthorizationMapping["tags"][number][] = [
    { tagId: "level", dataType: "number" },
  ];
  const result = decideGatewayMappingReplacement(snapshot, { ...mapping, mappingVersion: 2, tags });
  if (result.status !== "ACCEPTED") throw new Error("映射替换候选未生成");
  tags.push({ tagId: "extra", dataType: "string" });
  expect(result.registration.generation).toBe(2);
  expect(result.mapping.tags).toEqual([{ tagId: "level", dataType: "number" }]);
  expect(Object.isFrozen(result.mapping.tags[0])).toBe(true);
  expect(JSON.stringify(snapshot)).toBe(before);
  expect(decideGatewayMappingReplacement(snapshot, mapping)).toEqual(
    deny("INVALID_MAPPING_VERSION"),
  );
  expect(decideGatewayMappingReplacement(snapshot, { ...mapping, mappingVersion: 3 })).toEqual(
    deny("INVALID_MAPPING_VERSION"),
  );
  expect(
    decideGatewayMappingReplacement(snapshot, {
      ...mapping,
      tenantId: "tenant-b",
      mappingVersion: 2,
    }),
  ).toEqual(deny("SCOPE_MISMATCH"));
});

test("首次映射必须从版本一开始，撤销及冲突映射不能替换", () => {
  expect(decideGatewayMappingReplacement(authority({ mappings: [] }), mapping).status).toBe(
    "ACCEPTED",
  );
  expect(
    decideGatewayMappingReplacement(authority({ mappings: [] }), { ...mapping, mappingVersion: 2 }),
  ).toEqual(deny("INVALID_MAPPING_VERSION"));
  expect(
    decideGatewayMappingReplacement(
      authority({
        registrations: [{ ...registration, status: "REVOKED" }],
      }),
      { ...mapping, mappingVersion: 2 },
    ),
  ).toEqual(deny("INACTIVE_REGISTRATION"));
  expect(
    decideGatewayMappingReplacement(
      authority({
        registrations: [registration, other()],
        mappings: [mapping, otherMapping({ projectId: "project-b" })],
      }),
      { ...mapping, projectId: "project-b", mappingVersion: 2 },
    ),
  ).toEqual(deny("OWNERSHIP_CONFLICT"));
});

test("挑战拒绝缺失、消费、重复标识、过期和未来签发", () => {
  expect(decideGatewaySessionStart(authority({ challenges: [] }), request())).toEqual(
    deny("INVALID_CHALLENGE"),
  );
  expect(
    decideGatewaySessionStart(
      authority({ challenges: [{ ...challenge, consumed: true }] }),
      request(),
    ),
  ).toEqual(deny("INVALID_CHALLENGE"));
  expect(
    decideGatewaySessionStart(authority({ challenges: [challenge, challenge] }), request()),
  ).toEqual(deny("INVALID_CHALLENGE"));
  expect(
    decideGatewaySessionStart(
      authority({ challenges: [{ ...challenge, expiresAt: at }] }),
      request(),
    ),
  ).toEqual(deny("INVALID_CHALLENGE"));
  expect(
    decideGatewaySessionStart(
      authority({ challenges: [{ ...challenge, issuedAt: later }] }),
      request(),
    ),
  ).toEqual(deny("INVALID_CHALLENGE"));
});

test("挑战绑定机器证书、连接、登记代次、映射和启动代次", () => {
  expect(
    decideGatewaySessionStart(
      authority({ challenges: [{ ...challenge, gatewayId: "gateway-b" }] }),
      request(),
    ),
  ).toEqual(deny("INVALID_CHALLENGE"));
  expect(
    decideGatewaySessionStart(
      authority({ challenges: [{ ...challenge, certificateId: "certificate-b" }] }),
      request(),
    ),
  ).toEqual(deny("INVALID_CHALLENGE"));
  expect(
    decideGatewaySessionStart(
      authority({ challenges: [{ ...challenge, connectionId: "connection-b" }] }),
      request(),
    ),
  ).toEqual(deny("INVALID_CHALLENGE"));
  expect(
    decideGatewaySessionStart(
      authority({ challenges: [{ ...challenge, registrationGeneration: 2 }] }),
      request(),
    ),
  ).toEqual(deny("INVALID_CHALLENGE"));
  expect(
    decideGatewaySessionStart(
      authority({ challenges: [{ ...challenge, mappingVersion: 2 }] }),
      request(),
    ),
  ).toEqual(deny("INVALID_CHALLENGE"));
  expect(
    decideGatewaySessionStart(
      authority({ challenges: [{ ...challenge, startupGeneration: 2 }] }),
      request(),
    ),
  ).toEqual(deny("INVALID_CHALLENGE"));
});

test("已提交挑战不得重放，当前会话标识和连接不能复用", () => {
  const snapshot = start();
  expect(decideGatewaySessionStart(snapshot, request())).toEqual(deny("SESSION_REUSE"));
  expect(
    decideGatewaySessionStart(
      snapshot,
      request({
        connection: { ...connection, connectionId: "connection-b" },
        nextSessionId: "session-b",
      }),
    ),
  ).toEqual(deny("INVALID_CHALLENGE"));
  expect(
    decideGatewaySessionStart(
      snapshot,
      request({
        connection: { ...connection, connectionId: "connection-b" },
      }),
    ),
  ).toEqual(deny("SESSION_REUSE"));
});

test("新连接新挑战原子替换旧会话，旧连接及旧会话报文均不能推进", () => {
  const previous = commitCandidate(start());
  const nextConnection = { ...connection, connectionId: "connection-b" };
  const nextChallenge = {
    ...challenge,
    ...nextConnection,
    challengeId: "challenge-b",
    registrationGeneration: 2,
  };
  const snapshot = start(
    authority({
      ...previous,
      challenges: [...previous.challenges, nextChallenge],
    }),
    request({
      connection: nextConnection,
      presentedChallengeId: "challenge-b",
      nextSessionId: "session-b",
    }),
  );
  expect(snapshot.registrations[0].generation).toBe(3);
  expect(decideGatewayTrustedBatch(snapshot, upload())).toEqual(deny("STALE_SESSION"));
  expect(decideGatewayTrustedBatch(snapshot, upload({ connection: nextConnection }))).toEqual(
    deny("SESSION_MISMATCH"),
  );
  expect(
    decideGatewayTrustedBatch(
      snapshot,
      upload({
        connection: nextConnection,
        input: batch(full(), 1, "snapshot", "session-b"),
      }),
    ).status,
  ).toBe("ACCEPTED");
});

test("服务启动代次变化后旧连接、旧会话及旧挑战均失效", () => {
  const snapshot = authority({ ...start(), startupGeneration: 2 });
  expect(decideGatewayTrustedBatch(snapshot, upload())).toEqual(deny("STALE_STARTUP"));
  const restarted = { ...connection, startupGeneration: 2 };
  expect(decideGatewayTrustedBatch(snapshot, upload({ connection: restarted }))).toEqual(
    deny("STALE_SESSION"),
  );
  expect(
    decideGatewaySessionStart(
      snapshot,
      request({
        connection: { ...restarted, connectionId: "connection-b" },
        nextSessionId: "session-b",
      }),
    ),
  ).toEqual(deny("INVALID_CHALLENGE"));
});

test("登记停用、撤销、代次推进和映射版本替换均阻断既有会话", () => {
  const current = commitCandidate(start());
  expect(
    decideGatewayTrustedBatch(
      authority({
        ...current,
        registrations: [{ ...current.registrations[0], status: "SUSPENDED", generation: 3 }],
      }),
      upload(),
    ),
  ).toEqual(deny("INACTIVE_REGISTRATION"));
  expect(
    decideGatewayTrustedBatch(
      authority({
        ...current,
        registrations: [{ ...current.registrations[0], status: "REVOKED", generation: 3 }],
      }),
      upload(),
    ),
  ).toEqual(deny("INACTIVE_REGISTRATION"));
  expect(
    decideGatewayTrustedBatch(
      authority({
        ...current,
        registrations: [{ ...current.registrations[0], generation: 3 }],
      }),
      upload(),
    ),
  ).toEqual(deny("STALE_SESSION"));
  const replaced = decideGatewayMappingReplacement(current, { ...mapping, mappingVersion: 2 });
  if (replaced.status !== "ACCEPTED") throw new Error("映射替换候选未生成");
  const snapshot = authority({
    ...current,
    registrations: [replaced.registration],
    mappings: [replaced.mapping],
  });
  expect(decideGatewayTrustedBatch(snapshot, upload())).toEqual(deny("SCOPE_MISMATCH"));
  expect(
    decideGatewayTrustedBatch(
      snapshot,
      upload({
        scope: { ...scope, mappingVersion: 2 },
      }),
    ),
  ).toEqual(deny("STALE_SESSION"));
});

test("首份完整快照返回候选水位但不修改权威快照，确定回滚后可重新决策", () => {
  const snapshot = start();
  const before = JSON.stringify(snapshot);
  const first = decideGatewayTrustedBatch(snapshot, upload());
  if (first.status !== "ACCEPTED") throw new Error("快照候选未生成");
  expect(first.session.acquisition).toEqual({
    sessionId: "session-a",
    status: "ACTIVE",
    lastBatchSequence: 1,
    lastReceivedAt: at,
  });
  expect(Object.isFrozen(first.session)).toBe(true);
  expect(Object.isFrozen(first.batch.samples[0])).toBe(true);
  expect(JSON.stringify(snapshot)).toBe(before);
  expect(decideGatewayTrustedBatch(snapshot, upload())).toEqual(first);
  const committed = authority({ ...snapshot, sessions: [first.session] });
  expect(decideGatewayTrustedBatch(committed, upload())).toEqual(deny("OUT_OF_ORDER"));
});

test("连续增量、同毫秒接收及源时间独立，接受后水位来自平台时钟", () => {
  const snapshot = commitCandidate(start());
  const original = JSON.stringify(snapshot);
  const result = decideGatewayTrustedBatch(
    snapshot,
    upload({
      receivedAt: later,
      input: batch([sample({ value: 0, sourceTimestamp: earlier })], 2, "delta"),
    }),
  );
  if (result.status !== "ACCEPTED") throw new Error("增量候选未生成");
  expect(result.session.acquisition.lastBatchSequence).toBe(2);
  expect(result.session.acquisition.lastReceivedAt).toBe(later);
  expect(result.batch.samples[0].value).toBe(0);
  expect(JSON.stringify(snapshot)).toBe(original);
  expect(
    decideGatewayTrustedBatch(snapshot, upload({ input: batch([sample()], 2, "delta") })).status,
  ).toBe("ACCEPTED");
});

test("首批增量、缺口、活动会话重复快照和倒退时钟要求重同步但不推进水位", () => {
  const waiting = start();
  expect(
    decideGatewayTrustedBatch(waiting, upload({ input: batch([sample()], 1, "delta") })),
  ).toEqual(deny("SNAPSHOT_REQUIRED", true));
  const current = commitCandidate(waiting, upload({ receivedAt: later }));
  const before = JSON.stringify(current);
  expect(
    decideGatewayTrustedBatch(
      current,
      upload({ receivedAt: later, input: batch([sample()], 3, "delta") }),
    ),
  ).toEqual(deny("SEQUENCE_GAP", true));
  expect(
    decideGatewayTrustedBatch(current, upload({ receivedAt: later, input: batch(full(), 2) })),
  ).toEqual(deny("SNAPSHOT_ALREADY_ACCEPTED", true));
  expect(
    decideGatewayTrustedBatch(current, upload({ input: batch([sample()], 2, "delta") })),
  ).toEqual(deny("CLOCK_ROLLBACK", true));
  expect(JSON.stringify(current)).toBe(before);
});

test("不完整快照、越权 Tag、错误类型及未知类型伪正常整批拒绝", () => {
  const snapshot = start();
  const before = JSON.stringify(snapshot);
  expect(decideGatewayTrustedBatch(snapshot, upload({ input: batch([sample()]) }))).toEqual(
    deny("INCOMPLETE_SNAPSHOT"),
  );
  expect(
    decideGatewayTrustedBatch(
      snapshot,
      upload({ input: batch([...full(), sample({ tagId: "extra" })]) }),
    ),
  ).toEqual(deny("TAG_NOT_MAPPED"));
  expect(
    decideGatewayTrustedBatch(
      snapshot,
      upload({
        input: batch([
          sample(),
          sample({ tagId: "running", value: 1 }),
          sample({ tagId: "unknown", value: null, quality: "BAD" }),
        ]),
      }),
    ),
  ).toEqual(deny("TAG_TYPE_MISMATCH"));
  expect(
    decideGatewayTrustedBatch(
      snapshot,
      upload({
        input: batch([
          sample(),
          sample({ tagId: "running", value: false }),
          sample({ tagId: "unknown", value: 1 }),
        ]),
      }),
    ),
  ).toEqual(deny("TAG_TYPE_MISMATCH"));
  expect(JSON.stringify(snapshot)).toBe(before);
});

test("非法采集对象、重复 Tag、平台自报字段和非有限数统一拒绝", () => {
  const snapshot = start();
  expect(decideGatewayTrustedBatch(snapshot, upload({ input: null }))).toEqual(
    deny("INVALID_BATCH"),
  );
  expect(
    decideGatewayTrustedBatch(snapshot, upload({ input: batch([sample(), sample()]) })),
  ).toEqual(deny("INVALID_BATCH"));
  expect(
    decideGatewayTrustedBatch(snapshot, upload({ input: { ...batch(), receivedAt: later } })),
  ).toEqual(deny("INVALID_BATCH"));
  expect(
    decideGatewayTrustedBatch(snapshot, upload({ input: batch([sample({ value: Number.NaN })]) })),
  ).toEqual(deny("INVALID_BATCH"));
});

test("旧连接不应通过伪造会话 ID 或异常大序列使当前会话失效", () => {
  const snapshot = start();
  const before = JSON.stringify(snapshot);
  expect(
    decideGatewayTrustedBatch(
      snapshot,
      upload({
        connection: { ...connection, connectionId: "connection-b" },
        input: batch(full(), 99),
      }),
    ),
  ).toEqual(deny("STALE_SESSION"));
  expect(
    decideGatewayTrustedBatch(
      snapshot,
      upload({ input: batch(full(), 99, "snapshot", "session-b") }),
    ),
  ).toEqual(deny("SESSION_MISMATCH"));
  expect(JSON.stringify(snapshot)).toBe(before);
});

test("已关闭或已要求重同步的权威会话不能在同一代次复活", () => {
  const current = commitCandidate(start());
  const session = current.sessions[0];
  const closed: GatewayTrustedSession = {
    ...session,
    acquisition: { ...session.acquisition, status: "CLOSED" },
  };
  const resync: GatewayTrustedSession = {
    ...session,
    acquisition: { ...session.acquisition, status: "RESYNC_REQUIRED" },
  };
  const input = upload({ input: batch([sample()], 2, "delta") });
  expect(decideGatewayTrustedBatch(authority({ ...current, sessions: [closed] }), input)).toEqual(
    deny("SESSION_CLOSED"),
  );
  expect(decideGatewayTrustedBatch(authority({ ...current, sessions: [resync] }), input)).toEqual(
    deny("RESYNC_REQUIRED", true),
  );
});

test("批次安全整数最后一位只生成需重同步候选，下一批不能回绕", () => {
  const current = commitCandidate(start());
  const session = current.sessions[0];
  const limit = Number.MAX_SAFE_INTEGER;
  const snapshot = authority({
    ...current,
    sessions: [
      {
        ...session,
        acquisition: { ...session.acquisition, lastBatchSequence: limit - 1 },
      },
    ],
  });
  const result = decideGatewayTrustedBatch(
    snapshot,
    upload({ input: batch([sample()], limit, "delta") }),
  );
  if (result.status !== "ACCEPTED") throw new Error("序列末位候选未生成");
  expect(result.session.acquisition.lastBatchSequence).toBe(limit);
  expect(result.session.acquisition.status).toBe("RESYNC_REQUIRED");
  expect(
    decideGatewayTrustedBatch(authority({ ...snapshot, sessions: [result.session] }), upload()),
  ).toEqual(deny("RESYNC_REQUIRED", true));
});

test("异常权威会话结构和重复活动会话拒绝而不采用错误水位", () => {
  const current = start();
  const session = current.sessions[0];
  expect(
    decideGatewayTrustedBatch(authority({ ...current, sessions: [session, session] }), upload()),
  ).toEqual(deny("INVALID_AUTHORITY"));
  expect(
    decideGatewayTrustedBatch(
      authority({
        ...current,
        sessions: [{ ...session, acquisition: { ...session.acquisition, status: "ACTIVE" } }],
      }),
      upload(),
    ),
  ).toEqual(deny("INVALID_AUTHORITY"));
  expect(
    decideGatewayTrustedBatch(
      authority({
        ...current,
        sessions: [{ ...session, registrationGeneration: 3 }],
      }),
      upload(),
    ),
  ).toEqual(deny("INVALID_AUTHORITY"));
});

test("批次接受前重新核对证书有效期、证书绑定及授权作用域", () => {
  const snapshot = commitCandidate(start());
  const delta = batch([sample()], 2, "delta");
  expect(
    decideGatewayTrustedBatch(snapshot, upload({ input: delta, receivedAt: expires })),
  ).toEqual(deny("CERTIFICATE_NOT_CURRENT"));
  expect(
    decideGatewayTrustedBatch(
      snapshot,
      upload({
        input: delta,
        connection: { ...connection, certificateId: "certificate-b" },
      }),
    ),
  ).toEqual(deny("IDENTITY_MISMATCH"));
  expect(
    decideGatewayTrustedBatch(
      snapshot,
      upload({
        input: delta,
        scope: { ...scope, tenantId: "tenant-b" },
      }),
    ),
  ).toEqual(deny("SCOPE_MISMATCH"));
  expect(
    decideGatewayTrustedBatch(
      snapshot,
      upload({
        input: delta,
        scope: { ...scope, projectId: "project-b" },
      }),
    ),
  ).toEqual(deny("SCOPE_MISMATCH"));
});

test("权威映射出现重复活动所有者后，原有效会话也必须拒绝整批", () => {
  const current = commitCandidate(start());
  const snapshot = authority({
    ...current,
    registrations: [...current.registrations, other()],
    mappings: [...current.mappings, otherMapping({ mappingVersion: 2 })],
  });
  const before = JSON.stringify(snapshot);
  expect(
    decideGatewayTrustedBatch(
      snapshot,
      upload({
        input: batch([sample()], 2, "delta"),
      }),
    ),
  ).toEqual(deny("OWNERSHIP_CONFLICT"));
  expect(JSON.stringify(snapshot)).toBe(before);
});

test("严格解析产生独立冻结批次，外部输入改变不能篡改待提交候选", () => {
  const snapshot = start();
  const samples = [
    { ...sample() },
    { ...sample({ tagId: "running", value: false }) },
    { ...sample({ tagId: "unknown", quality: "BAD", value: null }) },
  ];
  const result = decideGatewayTrustedBatch(snapshot, upload({ input: batch(samples) }));
  if (result.status !== "ACCEPTED") throw new Error("采集候选未生成");
  samples[0].value = 99;
  samples.push({ ...sample({ tagId: "extra" }) });
  expect(result.batch.samples[0].value).toBe(42);
  expect(result.batch.samples.length).toBe(3);
  expect(Object.isFrozen(result.batch)).toBe(true);
  expect(Object.isFrozen(result.batch.samples)).toBe(true);
});
