import { isDeepStrictEqual } from "node:util";
import { gatewayTrustRetainedAuthTarget as target } from "./gateway-trust-db-retained-auth-state.mjs";

/** @typedef {(args: string[], showOutput: boolean, timeout: number) => {status: number | null, stdout: string, error?: unknown}} DockerRun 固定本机端口。 */
/** @typedef {ReturnType<ReturnType<typeof import("./gateway-trust-db-retained-auth-state.mjs").createGatewayTrustRetainedAuthRegistry>["beginCluster"]>} HostScope 一次性宿主复核范围。 */
/** @typedef {(run: DockerRun, record: unknown) => HostScope} ConsumeHost 固定宿主登记消费端口。 */
/** @typedef {(run: DockerRun) => Promise<unknown>} VerifyInitial 固定初始查询审核端口。 */

/** @param {unknown} value 固定初始查询报告。 */
function readIdentifier(value) {
  if (!value || typeof value !== "object" || !("systemIdentifier" in value))
    throw new Error("可信采集集群候选缺少初始查询证据");
  const systemIdentifier = value.systemIdentifier;
  if (
    typeof systemIdentifier !== "string" ||
    !/^[1-9][0-9]{0,19}$/u.test(systemIdentifier) ||
    BigInt(systemIdentifier) > 18446744073709551615n ||
    !isDeepStrictEqual(value, {
      status: "GATEWAY_TRUST_INITIAL_DATABASE_CHECKED",
      systemIdentifier,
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
    })
  )
    throw new Error("可信采集集群候选初始查询证据不一致");
  return systemIdentifier;
}

/** @param {string} systemIdentifier 初始查询候选集群标识。 @param {string} hostFingerprint 原宿主指纹。 @param {boolean} consumed 候选是否已消费。 */
function evidence(systemIdentifier, hostFingerprint, consumed) {
  return Object.freeze({
    status: consumed
      ? "GATEWAY_TRUST_RETAINED_CLUSTER_CANDIDATE_CONSUMED"
      : "GATEWAY_TRUST_RETAINED_CLUSTER_CANDIDATE_REGISTERED",
    creationId: target.creationId,
    databaseId: target.databaseId,
    toolId: target.toolId,
    networkId: target.networkId,
    systemIdentifier,
    hostFingerprint,
    registrationConsumed: consumed,
    initialQueryEvidenceMatched: true,
    hostBoundaryMatched: true,
    diagnosticOnly: true,
    clusterIdentityVerified: false,
    databaseAccessed: false,
    databaseAuthenticated: false,
    databaseWritten: false,
    databaseBackendsReclaimed: false,
    reusableSession: false,
    startupAdmitted: false,
    databaseAdmissionPassed: false,
    planAdmitted: false,
    databaseWriteAdmitted: false,
    productionAdmitted: false,
  });
}

/**
 * 独立候选登记器只装配内部替身端口，不签发真实集群或数据库权限。
 * 原宿主范围必须消费一次并在查询后复核，即使查询失败也不能恢复。
 * @param {ConsumeHost} consumeHost 原宿主登记的固定消费端口。
 * @param {VerifyInitial} verifyInitial 现有固定初始查询审核端口。
 */
export function createGatewayTrustRetainedClusterRegistry(consumeHost, verifyInitial) {
  /** @type {WeakSet<DockerRun>} 每个原端口只允许一次尝试，包含并发和失败。 */
  const attempted = new WeakSet();
  /** @type {WeakMap<object, {run: DockerRun, systemIdentifier: string, hostFingerprint: string}>} 本实例的原始候选记录。 */
  const registered = new WeakMap();
  return Object.freeze({
    /** @param {DockerRun} run 原本机端口。 @param {unknown} hostRecord 原始宿主登记。 */
    async register(run, hostRecord) {
      if (typeof run !== "function" || attempted.has(run))
        throw new Error("可信采集集群候选登记入口无效或已使用");
      attempted.add(run);
      /** @type {HostScope} 原宿主一次性复核范围。 */
      let scope;
      try {
        scope = consumeHost(run, hostRecord);
      } catch {
        throw new Error("可信采集集群候选宿主消费失败；保留现场，禁止重试");
      }
      let systemIdentifier;
      let hostFingerprint;
      try {
        const host = scope.evidence;
        if (
          host.status !== "GATEWAY_TRUST_RETAINED_AUTH_HOST_CONSUMED" ||
          host.creationId !== target.creationId ||
          host.databaseId !== target.databaseId ||
          host.toolId !== target.toolId ||
          host.networkId !== target.networkId ||
          host.registrationConsumed !== true ||
          !/^[0-9a-f]{64}$/u.test(host.hostFingerprint)
        )
          throw new Error("可信采集集群候选宿主证据不一致");
        hostFingerprint = host.hostFingerprint;
        systemIdentifier = readIdentifier(await verifyInitial(run));
      } catch {
        // 查询端口内部负责回滚及传输关闭；此处仍须完成独立宿主复核。
      }
      try {
        scope.finish();
      } catch {
        throw new Error("可信采集集群候选查询后宿主复核失败；保留现场，禁止重试");
      }
      if (!systemIdentifier || !hostFingerprint)
        throw new Error("可信采集集群候选初始核验失败；保留现场，禁止重试");
      const record = evidence(systemIdentifier, hostFingerprint, false);
      registered.set(record, { run, systemIdentifier, hostFingerprint });
      return record;
    },
    /** @param {DockerRun} run 原本机端口。 @param {unknown} record 本实例原始候选对象。 */
    consume(run, record) {
      if (!record || typeof record !== "object")
        throw new Error("可信采集集群候选缺失、已消费或来源不一致");
      const saved = registered.get(record);
      registered.delete(record);
      if (!saved || saved.run !== run)
        throw new Error("可信采集集群候选缺失、已消费或来源不一致");
      // 仅返回历史候选，不恢复宿主范围；后续真实连接必须独立重新取证。
      return evidence(saved.systemIdentifier, saved.hostFingerprint, true);
    },
  });
}
