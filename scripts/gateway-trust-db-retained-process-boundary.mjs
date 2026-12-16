import { performance } from "node:perf_hooks";
import { isDeepStrictEqual, types } from "node:util";
import { gatewayTrustRetainedAuthTarget as target } from "./gateway-trust-db-retained-auth-state.mjs";
import { createGatewayTrustRetainedDeadline } from "./gateway-trust-db-retained-deadline.mjs";
import { reviewGatewayTrustRetainedIdentityResult } from "./gateway-trust-db-retained-identity.mjs";

/** @typedef {ReturnType<typeof import("./gateway-trust-db-retained-auth-state.mjs").createGatewayTrustRetainedAuthRegistry>["beginCluster"]} ConsumeHost 原宿主范围消费端口。 */
/** @typedef {Parameters<ConsumeHost>[0]} DockerRun 原宿主绑定端口。 */
/** @typedef {{creationId: string, databaseId: string, hostFingerprint: string, syntheticOnly: true}} Request 固定合成请求。 */
/** @typedef {"primary-bind" | "primary-check" | "primary-reaped" | "observer-bind" | "observer-check" | "primary-final" | "observer-reaped" | "release"} Phase 固定离线阶段。 */
/** @typedef {(phase: Phase, request: Readonly<Request>, timeoutMs: number) => unknown} ReadFixture 独立合成投影端口，不执行真实命令。 */

/** @param {unknown} condition 固定安全约束。 */
function requireMatch(condition) {
  if (!condition) throw new Error("可信采集持续进程身份候选证据不一致");
}

/** @param {unknown} value 原始普通数据对象。 @param {readonly string[]} keys 精确字段。 @returns {Record<string, unknown>} 私有数据快照。 */
function data(value, keys) {
  if (!value || typeof value !== "object" || types.isProxy(value) || Array.isArray(value))
    throw new Error("可信采集持续进程身份候选形状不一致");
  requireMatch(
    Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null,
  );
  const descriptors = Object.getOwnPropertyDescriptors(value);
  const names = Reflect.ownKeys(descriptors);
  requireMatch(names.length === keys.length && keys.every((key) => names.includes(key)));
  /** @type {Record<string, unknown>} 仅复制普通数据属性。 */
  const result = {};
  for (const key of keys) {
    const descriptor = descriptors[key];
    if (!descriptor || !descriptor.enumerable || !("value" in descriptor))
      throw new Error("可信采集持续进程身份候选拒绝访问器或隐藏属性");
    result[key] = descriptor.value;
  }
  return result;
}

/** @param {unknown} value 正整数内核标识。 @returns {value is string} 受限十进制文本。 */
function positive(value) {
  return (
    typeof value === "string" &&
    /^[1-9][0-9]{0,19}$/u.test(value) &&
    BigInt(value) <= 18446744073709551615n
  );
}

/** @param {unknown} value 容器内 PID。 */
function pid(value) {
  return (
    typeof value === "number" && Number.isSafeInteger(value) && value > 0 && value <= 2147483647
  );
}

/** @param {unknown} value 冻结合成句柄，不是实际内核描述符。 */
function handle(value) {
  return (
    value !== null &&
    typeof value === "object" &&
    !types.isProxy(value) &&
    Object.getPrototypeOf(value) === Object.prototype &&
    Object.isFrozen(value) &&
    Reflect.ownKeys(value).length === 0
  );
}

/** @param {unknown} value 固定事务结果。 */
function identity(value) {
  const result = data(value, ["command", "rows"]);
  const rows = result.rows;
  if (
    !Array.isArray(rows) ||
    types.isProxy(rows) ||
    Object.getPrototypeOf(rows) !== Array.prototype ||
    rows.length !== 1 ||
    Reflect.ownKeys(rows).length !== 2
  )
    throw new Error("可信采集持续进程身份候选事务行不一致");
  const row = Object.getOwnPropertyDescriptor(rows, "0");
  requireMatch(row?.enumerable === true && "value" in row);
  return reviewGatewayTrustRetainedIdentityResult({
    command: result.command,
    rows: [
      data(row?.value, [
        "database",
        "role",
        "sessionRole",
        "version",
        "systemIdentifier",
        "backendPid",
        "backendStartMicros",
        "transactionStartMicros",
        "scramAuthenticated",
        "loopback",
        "readBoundaryMatched",
        "serverSettingsMatched",
      ]),
    ],
  });
}

/** @param {unknown} value 存活进程投影。 @param {unknown} namespace 固定容器内命名空间。 */
function live(value, namespace) {
  const item = data(value, [
    "pid",
    "parentPid",
    "namespaceInode",
    "startTicks",
    "name",
    "pidfd",
    "directory",
    "lookupBefore",
    "lookupAfter",
    "events",
    "state",
  ]);
  requireMatch(
    pid(item.pid) &&
      positive(item.startTicks) &&
      item.namespaceInode === namespace &&
      item.name === "postgres" &&
      handle(item.pidfd) &&
      handle(item.directory) &&
      item.pidfd !== item.directory &&
      item.lookupBefore === item.directory &&
      item.lookupAfter === item.directory &&
      item.events === 0 &&
      (item.state === "R" || item.state === "S" || item.state === "D"),
  );
  // 状态可在合法存活范围变化；其他身份字段及两个句柄必须保持原值。
  return {
    pid: item.pid,
    parentPid: item.parentPid,
    namespaceInode: item.namespaceInode,
    startTicks: item.startTicks,
    pidfd: item.pidfd,
    directory: item.directory,
  };
}

/** @typedef {ReturnType<typeof live>} ProcessIdentity 持续持有的合成身份。 */
/** @param {ProcessIdentity} first 原进程投影。 @param {ProcessIdentity} next 后续投影。 */
function same(first, next) {
  return (
    first.pidfd === next.pidfd &&
    first.directory === next.directory &&
    isDeepStrictEqual(first, next)
  );
}

/** @param {unknown} value 主进程及读取边界。 */
function boundary(value) {
  const item = data(value, [
    "filesystem",
    "mountId",
    "namespaceInode",
    "readerNamespaceInode",
    "postmaster",
  ]);
  requireMatch(
    item.filesystem === "proc" &&
      positive(item.mountId) &&
      positive(item.namespaceInode) &&
      item.readerNamespaceInode === item.namespaceInode,
  );
  const main = live(item.postmaster, item.namespaceInode);
  // 固定引导通过 exec 交接容器 PID 1；不接受宿主 PID 或其他父进程。
  requireMatch(main.pid === 1 && main.parentPid === 0);
  return { ...main, procMountId: item.mountId };
}

/** @param {unknown} value 固定消失证据。 @param {ProcessIdentity} original 原始持有身份。 */
function reaped(value, original) {
  const item = data(value, ["pid", "pidfd", "directory", "events", "lookupBefore", "lookupAfter"]);
  requireMatch(
    item.pid === original.pid &&
      item.pidfd === original.pidfd &&
      item.directory === original.directory &&
      item.events === 17 &&
      item.lookupBefore === "ENOENT" &&
      item.lookupAfter === "ENOENT",
  );
}

/** @param {unknown} value 释放名册。 @param {unknown[]} expected 原始合成句柄。 @param {boolean} exact 成功路径要求完整逆序名册。 */
function released(value, expected, exact) {
  if (
    !Array.isArray(value) ||
    types.isProxy(value) ||
    Object.getPrototypeOf(value) !== Array.prototype ||
    value.length > 6 ||
    Reflect.ownKeys(value).length !== value.length + 1
  )
    throw new Error("可信采集持续进程身份候选释放名册不一致");
  /** @type {unknown[]} 不经访问器读取的释放投影。 */
  const actual = [];
  for (let index = 0; index < value.length; index++) {
    const descriptor = Object.getOwnPropertyDescriptor(value, String(index));
    requireMatch(
      descriptor?.enumerable === true && "value" in descriptor && handle(descriptor.value),
    );
    actual.push(descriptor?.value);
  }
  requireMatch(
    new Set(actual).size === actual.length && expected.every((entry) => actual.includes(entry)),
  );
  if (exact)
    requireMatch(
      actual.length === expected.length &&
        expected.every((entry, index) => actual[index] === entry),
    );
}

/**
 * 独立合成身份持有契约，不打开实际 pidfd、不读取 procfs、不连接数据库。
 * @param {ConsumeHost} consumeHost 原宿主范围消费替身。
 * @param {ReadFixture} readFixture 固定阶段合成取证端口。
 * @param {() => number} now 仅供离线确定性时钟。
 */
export function createGatewayTrustRetainedProcessBoundaryCandidate(
  consumeHost,
  readFixture,
  now = () => performance.now(),
) {
  if (
    typeof consumeHost !== "function" ||
    typeof readFixture !== "function" ||
    typeof now !== "function"
  )
    throw new Error("可信采集持续进程身份候选装配无效");
  /** @type {WeakSet<DockerRun>} 原端口一次性尝试。 */
  const attempted = new WeakSet();
  return Object.freeze({
    /** @param {DockerRun} run 原本机端口，仅绑定身份。 @param {unknown} record 原宿主登记。 */
    verify(run, record) {
      if (typeof run !== "function" || attempted.has(run))
        throw new Error("可信采集持续进程身份候选入口无效或已使用");
      attempted.add(run);
      let scope;
      try {
        scope = consumeHost(run, record);
      } catch {
        throw new Error("可信采集持续进程身份候选宿主消费失败；保留现场，禁止重试");
      }
      /** @type {Readonly<Request> | undefined} 本次冻结请求。 */
      let request;
      /** @type {ReturnType<typeof createGatewayTrustRetainedDeadline> | undefined} 独立候选截止。 */
      let deadline;
      /** @type {unknown[]} 原始已登记合成句柄。 */
      const handles = [];
      let stage = "宿主身份";
      let failed = "";
      let cleanupFailed = false;
      let invoked = false;
      /** @param {Phase} phase 固定读取阶段。 @param {readonly string[]} fields 阶段专属字段。 */
      function read(phase, fields) {
        if (!request || !deadline) throw new Error("可信采集持续进程身份候选请求未建立");
        const remaining = phase === "release" ? deadline.cleanupRemaining : deadline.workRemaining;
        const budget = remaining(5000);
        requireMatch(budget > 0);
        const start = now();
        requireMatch(Number.isFinite(start));
        invoked = true;
        const value = readFixture(phase, request, budget);
        const end = now();
        requireMatch(
          Number.isFinite(end) && end >= start && end - start < budget && remaining(1) > 0,
        );
        const item = data(value, ["request", "phase", ...fields]);
        requireMatch(item.request === request && item.phase === phase);
        return item;
      }
      /** @param {ProcessIdentity} process 已核验的独立合成进程身份。 */
      function track(process) {
        requireMatch(!handles.includes(process.pidfd) && !handles.includes(process.directory));
        handles.push(process.pidfd, process.directory);
      }
      try {
        const host = scope.evidence;
        requireMatch(
          host.status === "GATEWAY_TRUST_RETAINED_AUTH_HOST_CONSUMED" &&
            host.creationId === target.creationId &&
            host.databaseId === target.databaseId &&
            host.toolId === target.toolId &&
            host.networkId === target.networkId &&
            host.registrationConsumed === true &&
            /^[0-9a-f]{64}$/u.test(host.hostFingerprint),
        );
        request = Object.freeze({
          creationId: target.creationId,
          databaseId: target.databaseId,
          hostFingerprint: host.hostFingerprint,
          syntheticOnly: true,
        });
        deadline = createGatewayTrustRetainedDeadline(undefined, now);
        stage = "主后端首次绑定";
        const first = read("primary-bind", ["boundary", "backend", "transaction"]);
        const main = boundary(first.boundary);
        track(main);
        const primaryIdentity = identity(first.transaction);
        const primary = live(first.backend, main.namespaceInode);
        requireMatch(
          primary.pid === primaryIdentity.backendPid &&
            primary.pid !== main.pid &&
            primary.parentPid === main.pid &&
            BigInt(String(primary.startTicks)) >= BigInt(String(main.startTicks)),
        );
        track(primary);
        /** @param {"primary-check" | "observer-check"} phase 事务末次存活检查。 @param {ProcessIdentity} original 原进程身份。 @param {ReturnType<typeof identity>} transaction 原事务身份。 */
        function check(phase, original, transaction) {
          const next = read(phase, ["boundary", "backend", "transaction"]);
          requireMatch(
            same(main, boundary(next.boundary)) &&
              same(original, live(next.backend, main.namespaceInode)) &&
              isDeepStrictEqual(transaction, identity(next.transaction)),
          );
        }
        /** @param {"primary-reaped" | "primary-final" | "observer-reaped"} phase 固定消失检查。 @param {ProcessIdentity} original 原持有身份。 */
        function absent(phase, original) {
          const next = read(phase, ["boundary", "backend"]);
          requireMatch(same(main, boundary(next.boundary)));
          reaped(next.backend, original);
        }
        stage = "主后端末次存活";
        check("primary-check", primary, primaryIdentity);
        stage = "主后端独立回收";
        absent("primary-reaped", primary);
        stage = "观察后端首次绑定";
        const second = read("observer-bind", ["boundary", "backend", "transaction"]);
        requireMatch(same(main, boundary(second.boundary)));
        const observerIdentity = identity(second.transaction);
        const observer = live(second.backend, main.namespaceInode);
        requireMatch(
          observer.pid === observerIdentity.backendPid &&
            observer.pid !== primary.pid &&
            observer.pid !== main.pid &&
            observer.parentPid === main.pid &&
            BigInt(String(observer.startTicks)) >= BigInt(String(main.startTicks)) &&
            observerIdentity.systemIdentifier === primaryIdentity.systemIdentifier &&
            BigInt(observerIdentity.backendStartMicros) >=
              BigInt(primaryIdentity.transactionStartMicros),
        );
        track(observer);
        stage = "观察后端末次存活";
        check("observer-check", observer, observerIdentity);
        stage = "两后端末次独立回收";
        absent("primary-final", primary);
        absent("observer-reaped", observer);
      } catch {
        failed = stage;
      }
      if (invoked) {
        try {
          const end = read("release", ["closed", "remaining", "released"]);
          requireMatch(end.closed === true && end.remaining === 0);
          // 失败路径仍请求释放全部，未知或未确认的句柄不产生成功报告。
          released(end.released, handles.slice().reverse(), !failed);
        } catch {
          cleanupFailed = true;
        }
      }
      try {
        scope.finish();
      } catch {
        throw new Error("可信采集持续进程身份候选末次宿主复核失败；保留现场，禁止重试");
      }
      if (failed || cleanupFailed || handles.length !== 6)
        throw new Error(
          "可信采集持续进程身份候选失败：" +
            (failed || "句柄释放") +
            (cleanupFailed ? "；释放未确认" : "") +
            "；保留现场，禁止重试",
        );
      return Object.freeze({
        status: "GATEWAY_TRUST_RETAINED_PROCESS_BOUNDARY_CANDIDATE_CHECKED",
        creationId: target.creationId,
        databaseId: target.databaseId,
        hostFingerprint: scope.evidence.hostFingerprint,
        registrationConsumed: true,
        processIdentityCandidateMatched: true,
        recoveryEvidenceCandidateMatched: true,
        releaseEvidenceCandidateMatched: true,
        diagnosticOnly: true,
        actualCredentialMetadataVerified: false,
        credentialContentsRead: false,
        credentialContentVerified: false,
        credentialAccessAdmitted: false,
        atomicOpenVerified: false,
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
    },
  });
}

// 统一离线范围复用原身份和释放审核器，不获取实际进程句柄。
export const gatewayTrustRetainedProcessReview = Object.freeze({
  data,
  identity,
  live,
  same,
  boundary,
  reaped,
  released,
});
