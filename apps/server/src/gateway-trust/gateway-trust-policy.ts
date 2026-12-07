import {
  evaluateGatewayAcquisitionBatch,
  MAX_GATEWAY_BATCH_SAMPLES,
  parseGatewayAcquisitionBatch,
  TAG_DATA_TYPES,
} from "@adui/scada-core";
import type {
  GatewayAcquisitionBatch,
  GatewayAcquisitionRejectCode,
  GatewayAcquisitionSessionState,
  TagDataType,
} from "@adui/scada-core";

/** 服务端离线决策候选，不是证书验证器、网络入口或持久化仓储。 */
export type GatewayRegistrationStatus = "PENDING" | "ACTIVE" | "SUSPENDED" | "REVOKED";

export interface GatewayMachineRegistration {
  readonly gatewayId: string;
  readonly tenantId: string;
  readonly certificateId: string;
  readonly certificateNotBefore: string;
  readonly certificateNotAfter: string;
  readonly status: GatewayRegistrationStatus;
  readonly generation: number;
}

export interface GatewayTrustScope {
  readonly tenantId: string;
  readonly projectId: string;
  readonly mappingVersion: number;
}

export interface GatewayAuthorizationMapping extends GatewayTrustScope {
  readonly gatewayId: string;
  readonly tags: readonly { readonly tagId: string; readonly dataType: TagDataType }[];
}

/** 仅由未来可信 TLS 边界构造；本阶段只使用离线夹具，禁止从外部请求构造。 */
export interface VerifiedGatewayConnection {
  readonly gatewayId: string;
  readonly certificateId: string;
  readonly connectionId: string;
  readonly startupGeneration: number;
}

export interface GatewaySessionChallenge extends GatewayTrustScope {
  readonly challengeId: string;
  readonly gatewayId: string;
  readonly certificateId: string;
  readonly connectionId: string;
  readonly registrationGeneration: number;
  readonly startupGeneration: number;
  readonly issuedAt: string;
  readonly expiresAt: string;
  readonly consumed: boolean;
}

export interface GatewayTrustedSession extends GatewayTrustScope {
  readonly gatewayId: string;
  readonly certificateId: string;
  readonly connectionId: string;
  readonly registrationGeneration: number;
  readonly startupGeneration: number;
  readonly establishedAt: string;
  readonly acquisition: GatewayAcquisitionSessionState;
}

/** 权威事务读取的完整当前登记、映射、活动会话和挑战快照，不是客户端输入。 */
export interface GatewayTrustSnapshot {
  readonly startupGeneration: number;
  readonly registrations: readonly GatewayMachineRegistration[];
  readonly mappings: readonly GatewayAuthorizationMapping[];
  readonly sessions: readonly GatewayTrustedSession[];
  readonly challenges: readonly GatewaySessionChallenge[];
}

export type GatewayTrustRejectCode =
  | GatewayAcquisitionRejectCode
  | "INVALID_AUTHORITY"
  | "INVALID_CONNECTION"
  | "UNKNOWN_GATEWAY"
  | "IDENTITY_MISMATCH"
  | "INACTIVE_REGISTRATION"
  | "CERTIFICATE_NOT_CURRENT"
  | "OWNERSHIP_CONFLICT"
  | "SCOPE_MISMATCH"
  | "STALE_STARTUP"
  | "INVALID_TRANSITION"
  | "INVALID_MAPPING_VERSION"
  | "GENERATION_EXHAUSTED"
  | "INVALID_CHALLENGE"
  | "SESSION_REUSE"
  | "STALE_SESSION";

interface Rejected {
  readonly status: "REJECTED";
  readonly code: GatewayTrustRejectCode;
  readonly requiresResync: boolean;
}

type Decision<T> = Rejected | (Readonly<T> & { readonly status: "ACCEPTED" });

function rejected(code: GatewayTrustRejectCode, requiresResync = false): Rejected {
  return Object.freeze({ status: "REJECTED", code, requiresResync });
}

const ID_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/;
const UTC_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

function validId(value: unknown): value is string {
  return typeof value === "string" && ID_PATTERN.test(value);
}

function positiveInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

// 保留权威只读数组的静态元素类型，不让 Array.isArray 将其收窄为 any[]。
function isList(value: unknown): boolean {
  return Array.isArray(value);
}

function validTimestamp(value: unknown): value is string {
  if (typeof value !== "string" || !UTC_PATTERN.test(value)) return false;
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString() === value;
}

function validScope(scope: unknown): scope is GatewayTrustScope {
  return (
    scope !== null &&
    typeof scope === "object" &&
    "tenantId" in scope &&
    validId(scope.tenantId) &&
    "projectId" in scope &&
    validId(scope.projectId) &&
    "mappingVersion" in scope &&
    positiveInteger(scope.mappingVersion)
  );
}

function sameScope(left: GatewayTrustScope, right: GatewayTrustScope): boolean {
  return (
    left.tenantId === right.tenantId &&
    left.projectId === right.projectId &&
    left.mappingVersion === right.mappingVersion
  );
}

function validRegistration(record: GatewayMachineRegistration): boolean {
  return (
    validId(record.gatewayId) &&
    validId(record.tenantId) &&
    validId(record.certificateId) &&
    positiveInteger(record.generation) &&
    (record.status === "PENDING" ||
      record.status === "ACTIVE" ||
      record.status === "SUSPENDED" ||
      record.status === "REVOKED") &&
    validTimestamp(record.certificateNotBefore) &&
    validTimestamp(record.certificateNotAfter) &&
    record.certificateNotBefore < record.certificateNotAfter
  );
}

function certificateCurrent(record: GatewayMachineRegistration, now: string): boolean {
  return record.certificateNotBefore <= now && now < record.certificateNotAfter;
}

function tagTypes(mapping: GatewayAuthorizationMapping): Map<string, TagDataType> | null {
  if (
    !validScope(mapping) ||
    !isList(mapping.tags) ||
    mapping.tags.length === 0 ||
    mapping.tags.length > MAX_GATEWAY_BATCH_SAMPLES
  ) {
    return null;
  }
  const result = new Map<string, TagDataType>();
  for (const tag of mapping.tags) {
    if (
      !tag ||
      !validId(tag.tagId) ||
      !TAG_DATA_TYPES.includes(tag.dataType) ||
      result.has(tag.tagId)
    ) {
      return null;
    }
    result.set(tag.tagId, tag.dataType);
  }
  return result;
}

function ownershipKey(scope: GatewayTrustScope, tagId: string): string {
  return JSON.stringify([scope.tenantId, scope.projectId, tagId]);
}

interface Authority {
  readonly registrations: ReadonlyMap<string, GatewayMachineRegistration>;
  readonly mappings: ReadonlyMap<string, GatewayAuthorizationMapping>;
  readonly owners: ReadonlyMap<string, string>;
}

/** 只读全量夹具检查；后续真实事务仍须有唯一约束和锁内复核，不能使用进程内 Map 替代。 */
function readAuthority(snapshot: GatewayTrustSnapshot): Decision<Authority> {
  if (
    !positiveInteger(snapshot.startupGeneration) ||
    !isList(snapshot.registrations) ||
    !isList(snapshot.mappings) ||
    !isList(snapshot.sessions) ||
    !isList(snapshot.challenges)
  ) {
    return rejected("INVALID_AUTHORITY");
  }
  const registrations = new Map<string, GatewayMachineRegistration>();
  const certificates = new Set<string>();
  for (const record of snapshot.registrations) {
    if (
      !record ||
      !validRegistration(record) ||
      registrations.has(record.gatewayId) ||
      certificates.has(record.certificateId)
    ) {
      return rejected("INVALID_AUTHORITY");
    }
    registrations.set(record.gatewayId, record);
    certificates.add(record.certificateId);
  }
  const mappings = new Map<string, GatewayAuthorizationMapping>();
  const owners = new Map<string, string>();
  for (const mapping of snapshot.mappings) {
    if (!mapping || !validId(mapping.gatewayId)) return rejected("INVALID_AUTHORITY");
    const registration = registrations.get(mapping.gatewayId);
    const types = tagTypes(mapping);
    if (
      !registration ||
      registration.tenantId !== mapping.tenantId ||
      mappings.has(mapping.gatewayId) ||
      !types
    ) {
      return rejected("INVALID_AUTHORITY");
    }
    mappings.set(mapping.gatewayId, mapping);
    if (registration.status !== "ACTIVE") continue;
    for (const tagId of types.keys()) {
      const key = ownershipKey(mapping, tagId);
      if (owners.has(key)) return rejected("OWNERSHIP_CONFLICT");
      owners.set(key, mapping.gatewayId);
    }
  }
  return { status: "ACCEPTED", registrations, mappings, owners };
}

interface Authorized {
  readonly registration: GatewayMachineRegistration;
  readonly mapping: GatewayAuthorizationMapping;
}

function authorize(
  snapshot: GatewayTrustSnapshot,
  connection: VerifiedGatewayConnection,
  scope: GatewayTrustScope,
  now: string,
): Decision<Authorized> {
  if (!validTimestamp(now)) return rejected("INVALID_RECEIVED_AT");
  if (
    !validId(connection.gatewayId) ||
    !validId(connection.certificateId) ||
    !validId(connection.connectionId) ||
    !positiveInteger(connection.startupGeneration)
  ) {
    return rejected("INVALID_CONNECTION");
  }
  if (connection.startupGeneration !== snapshot.startupGeneration) {
    return rejected("STALE_STARTUP");
  }
  const authority = readAuthority(snapshot);
  if (authority.status === "REJECTED") return authority;
  const registration = authority.registrations.get(connection.gatewayId);
  if (!registration) return rejected("UNKNOWN_GATEWAY");
  if (registration.certificateId !== connection.certificateId) return rejected("IDENTITY_MISMATCH");
  if (registration.status !== "ACTIVE") return rejected("INACTIVE_REGISTRATION");
  if (registration.generation === Number.MAX_SAFE_INTEGER) return rejected("GENERATION_EXHAUSTED");
  if (!certificateCurrent(registration, now)) return rejected("CERTIFICATE_NOT_CURRENT");
  const mapping = authority.mappings.get(registration.gatewayId);
  if (!mapping || !validScope(scope) || !sameScope(mapping, scope))
    return rejected("SCOPE_MISMATCH");
  return { status: "ACCEPTED", registration, mapping };
}

/** 管理侧状态迁移候选；不包含操作者认证、审批或真实撤销事务。 */
export function decideGatewayRegistrationTransition(
  snapshot: GatewayTrustSnapshot,
  gatewayId: string,
  nextStatus: GatewayRegistrationStatus,
  now: string,
): Decision<{ readonly registration: GatewayMachineRegistration }> {
  if (!validTimestamp(now)) return rejected("INVALID_RECEIVED_AT");
  const authority = readAuthority(snapshot);
  if (authority.status === "REJECTED") return authority;
  const record = authority.registrations.get(gatewayId);
  if (!record) return rejected("UNKNOWN_GATEWAY");
  const allowed =
    (record.status === "PENDING" && (nextStatus === "ACTIVE" || nextStatus === "REVOKED")) ||
    (record.status === "ACTIVE" && (nextStatus === "SUSPENDED" || nextStatus === "REVOKED")) ||
    (record.status === "SUSPENDED" && (nextStatus === "ACTIVE" || nextStatus === "REVOKED"));
  if (!allowed) return rejected("INVALID_TRANSITION");
  if (record.generation === Number.MAX_SAFE_INTEGER) return rejected("GENERATION_EXHAUSTED");
  if (nextStatus === "ACTIVE") {
    if (record.generation >= Number.MAX_SAFE_INTEGER - 1) return rejected("GENERATION_EXHAUSTED");
    if (!certificateCurrent(record, now)) return rejected("CERTIFICATE_NOT_CURRENT");
    const mapping = authority.mappings.get(gatewayId);
    if (!mapping) return rejected("SCOPE_MISMATCH");
    for (const tag of mapping.tags) {
      const owner = authority.owners.get(ownershipKey(mapping, tag.tagId));
      if (owner !== undefined && owner !== gatewayId) return rejected("OWNERSHIP_CONFLICT");
    }
  }
  return Object.freeze({
    status: "ACCEPTED",
    registration: Object.freeze({
      ...record,
      status: nextStatus,
      generation: record.generation + 1,
    }),
  });
}

/** 管理侧映射替换候选：版本严格递增，原子推进登记代次才可使旧会话失效。 */
export function decideGatewayMappingReplacement(
  snapshot: GatewayTrustSnapshot,
  replacement: GatewayAuthorizationMapping,
): Decision<{
  readonly registration: GatewayMachineRegistration;
  readonly mapping: GatewayAuthorizationMapping;
}> {
  const authority = readAuthority(snapshot);
  if (authority.status === "REJECTED") return authority;
  if (!replacement || !validId(replacement.gatewayId)) return rejected("INVALID_AUTHORITY");
  const record = authority.registrations.get(replacement.gatewayId);
  if (!record) return rejected("UNKNOWN_GATEWAY");
  if (record.status === "REVOKED") return rejected("INACTIVE_REGISTRATION");
  const types = tagTypes(replacement);
  if (!types || replacement.tenantId !== record.tenantId) return rejected("SCOPE_MISMATCH");
  const previousVersion = authority.mappings.get(record.gatewayId)?.mappingVersion ?? 0;
  if (replacement.mappingVersion - previousVersion !== 1) {
    return rejected("INVALID_MAPPING_VERSION");
  }
  if (record.generation >= Number.MAX_SAFE_INTEGER - 1) return rejected("GENERATION_EXHAUSTED");
  for (const tagId of types.keys()) {
    const owner = authority.owners.get(ownershipKey(replacement, tagId));
    if (owner !== undefined && owner !== record.gatewayId) return rejected("OWNERSHIP_CONFLICT");
  }
  const mapping: GatewayAuthorizationMapping = Object.freeze({
    gatewayId: record.gatewayId,
    tenantId: record.tenantId,
    projectId: replacement.projectId,
    mappingVersion: replacement.mappingVersion,
    tags: Object.freeze(
      Array.from(types, ([tagId, dataType]) => Object.freeze({ tagId, dataType })),
    ),
  });
  return Object.freeze({
    status: "ACCEPTED",
    registration: Object.freeze({ ...record, generation: record.generation + 1 }),
    mapping,
  });
}

function validSession(session: GatewayTrustedSession): boolean {
  const state = session.acquisition;
  if (
    !state ||
    !validId(session.gatewayId) ||
    !validId(session.certificateId) ||
    !validId(session.connectionId) ||
    !validScope(session) ||
    !positiveInteger(session.registrationGeneration) ||
    !positiveInteger(session.startupGeneration) ||
    !validTimestamp(session.establishedAt) ||
    !validId(state.sessionId) ||
    !Number.isSafeInteger(state.lastBatchSequence) ||
    state.lastBatchSequence < 0
  ) {
    return false;
  }
  if (state.lastBatchSequence === 0) {
    return (
      state.lastReceivedAt === null &&
      (state.status === "WAITING_SNAPSHOT" ||
        state.status === "RESYNC_REQUIRED" ||
        state.status === "CLOSED")
    );
  }
  return (
    validTimestamp(state.lastReceivedAt) &&
    state.lastReceivedAt >= session.establishedAt &&
    ((state.status === "ACTIVE" && state.lastBatchSequence < Number.MAX_SAFE_INTEGER) ||
      state.status === "RESYNC_REQUIRED" ||
      state.status === "CLOSED")
  );
}

function currentSessions(
  snapshot: GatewayTrustSnapshot,
): Decision<{ readonly sessions: ReadonlyMap<string, GatewayTrustedSession> }> {
  const sessions = new Map<string, GatewayTrustedSession>();
  const ids = new Set<string>();
  const connections = new Set<string>();
  for (const session of snapshot.sessions) {
    const registration = snapshot.registrations.find(
      (record) => record.gatewayId === session?.gatewayId,
    );
    if (
      !session ||
      !validSession(session) ||
      !registration ||
      session.tenantId !== registration.tenantId ||
      session.registrationGeneration > registration.generation ||
      session.startupGeneration > snapshot.startupGeneration ||
      sessions.has(session.gatewayId) ||
      ids.has(session.acquisition.sessionId) ||
      connections.has(session.connectionId)
    ) {
      return rejected("INVALID_AUTHORITY");
    }
    sessions.set(session.gatewayId, session);
    ids.add(session.acquisition.sessionId);
    connections.add(session.connectionId);
  }
  return { status: "ACCEPTED", sessions };
}

export interface GatewaySessionStartRequest {
  readonly connection: VerifiedGatewayConnection;
  readonly scope: GatewayTrustScope;
  readonly now: string;
  readonly presentedChallengeId: unknown;
  /** 服务端生成的新会话标识，不接受网关指定。 */
  readonly nextSessionId: string;
}

/** 只计算挑战消费、代次推进和会话替换候选，三者须由未来事务一起提交。 */
export function decideGatewaySessionStart(
  snapshot: GatewayTrustSnapshot,
  request: GatewaySessionStartRequest,
): Decision<{
  readonly registration: GatewayMachineRegistration;
  readonly consumedChallenge: GatewaySessionChallenge;
  readonly session: GatewayTrustedSession;
}> {
  const { connection, scope, now, presentedChallengeId, nextSessionId } = request;
  const auth = authorize(snapshot, connection, scope, now);
  if (auth.status === "REJECTED") return auth;
  const { registration, mapping } = auth;
  const current = currentSessions(snapshot);
  if (current.status === "REJECTED") return current;
  if (
    !validId(nextSessionId) ||
    Array.from(current.sessions.values()).some(
      (session) =>
        session.connectionId === connection.connectionId ||
        session.acquisition.sessionId === nextSessionId,
    )
  ) {
    return rejected("SESSION_REUSE");
  }
  if (!validId(presentedChallengeId)) return rejected("INVALID_CHALLENGE");
  const matches = snapshot.challenges.filter(
    (challenge) => challenge?.challengeId === presentedChallengeId,
  );
  const challenge = matches[0];
  if (
    matches.length !== 1 ||
    !challenge ||
    challenge.consumed !== false ||
    challenge.gatewayId !== registration.gatewayId ||
    challenge.certificateId !== registration.certificateId ||
    challenge.connectionId !== connection.connectionId ||
    challenge.registrationGeneration !== registration.generation ||
    challenge.startupGeneration !== snapshot.startupGeneration ||
    !sameScope(challenge, mapping) ||
    !validTimestamp(challenge.issuedAt) ||
    !validTimestamp(challenge.expiresAt) ||
    challenge.issuedAt > now ||
    now >= challenge.expiresAt
  ) {
    return rejected("INVALID_CHALLENGE");
  }
  if (registration.generation >= Number.MAX_SAFE_INTEGER - 1) {
    return rejected("GENERATION_EXHAUSTED");
  }
  const nextRegistration = Object.freeze({
    ...registration,
    generation: registration.generation + 1,
  });
  const session: GatewayTrustedSession = Object.freeze({
    gatewayId: registration.gatewayId,
    certificateId: registration.certificateId,
    connectionId: connection.connectionId,
    tenantId: mapping.tenantId,
    projectId: mapping.projectId,
    mappingVersion: mapping.mappingVersion,
    registrationGeneration: nextRegistration.generation,
    startupGeneration: snapshot.startupGeneration,
    establishedAt: now,
    acquisition: Object.freeze({
      sessionId: nextSessionId,
      status: "WAITING_SNAPSHOT",
      lastBatchSequence: 0,
      lastReceivedAt: null,
    }),
  });
  return Object.freeze({
    status: "ACCEPTED",
    registration: nextRegistration,
    consumedChallenge: Object.freeze({ ...challenge, consumed: true }),
    session,
  });
}

export interface GatewayTrustedBatchRequest {
  readonly connection: VerifiedGatewayConnection;
  readonly scope: GatewayTrustScope;
  /** 已受传输边界限制并严格解码的 JSON 对象；重复键须在解码前拒绝。 */
  readonly input: unknown;
  /** 平台权威接收时间，不从报文读取。 */
  readonly receivedAt: string;
}

/** 只返回待提交候选，不推进输入水位、不刷新 TagStore、不发布事件。 */
export function decideGatewayTrustedBatch(
  snapshot: GatewayTrustSnapshot,
  request: GatewayTrustedBatchRequest,
): Decision<{
  readonly session: GatewayTrustedSession;
  readonly batch: GatewayAcquisitionBatch;
  readonly receivedAt: string;
}> {
  const { connection, scope, input, receivedAt } = request;
  const auth = authorize(snapshot, connection, scope, receivedAt);
  if (auth.status === "REJECTED") return auth;
  const { registration, mapping } = auth;
  const current = currentSessions(snapshot);
  if (current.status === "REJECTED") return current;
  const session = current.sessions.get(registration.gatewayId);
  if (
    !session ||
    session.certificateId !== registration.certificateId ||
    session.connectionId !== connection.connectionId ||
    session.registrationGeneration !== registration.generation ||
    session.startupGeneration !== snapshot.startupGeneration ||
    !sameScope(session, mapping)
  ) {
    return rejected("STALE_SESSION");
  }
  if (receivedAt < session.establishedAt) return rejected("CLOCK_ROLLBACK", true);
  if (session.acquisition.status === "CLOSED") return rejected("SESSION_CLOSED");
  if (session.acquisition.status === "RESYNC_REQUIRED") return rejected("RESYNC_REQUIRED", true);
  const types = tagTypes(mapping);
  if (!types) return rejected("INVALID_AUTHORITY");
  let batch: GatewayAcquisitionBatch;
  try {
    batch = parseGatewayAcquisitionBatch(input);
  } catch {
    return rejected("INVALID_BATCH");
  }
  const decision = evaluateGatewayAcquisitionBatch(session.acquisition, types, batch, receivedAt);
  if (decision.result.status === "REJECTED") {
    return rejected(decision.result.code, decision.nextState.status === "RESYNC_REQUIRED");
  }
  return Object.freeze({
    status: "ACCEPTED",
    session: Object.freeze({ ...session, acquisition: decision.nextState }),
    batch: decision.result.batch,
    receivedAt: decision.result.receivedAt,
  });
}
