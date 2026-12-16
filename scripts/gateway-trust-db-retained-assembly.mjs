import { performance } from "node:perf_hooks";
import { isDeepStrictEqual } from "node:util";
import { gatewayTrustBootstrap as bootstrap } from "./gateway-trust-db-bootstrap.mjs";
import { openGatewayTrustPsql } from "./gateway-trust-db-psql.mjs";
import { gatewayTrustRetainedAuthTarget as target } from "./gateway-trust-db-retained-auth-state.mjs";
import { gatewayTrustRetainedCredentialReview as credentials } from "./gateway-trust-db-retained-credential-boundary.mjs";
import { createGatewayTrustRetainedDeadline } from "./gateway-trust-db-retained-deadline.mjs";
import { gatewayTrustRetainedProcessReview as processes } from "./gateway-trust-db-retained-process-boundary.mjs";
import {
  gatewayTrustRetainedTransactionReview as transactions,
  listGatewayTrustRetainedInitialStatements,
} from "./gateway-trust-db-retained-recovery.mjs";

/** @typedef {ReturnType<typeof import("./gateway-trust-db-retained-auth-state.mjs").createGatewayTrustRetainedAuthRegistry>["beginCluster"]} ConsumeHost 原宿主一次性消费端口。 */
/** @typedef {Parameters<ConsumeHost>[0]} DockerRun 原宿主端口身份，不执行命令。 */
/** @typedef {Parameters<typeof import("./gateway-trust-db-retained-credential-boundary.mjs").createGatewayTrustRetainedCredentialBoundaryCandidate>[1]} ReadCredential 固定合成凭据取证端口。 */
/** @typedef {Parameters<typeof import("./gateway-trust-db-retained-process-boundary.mjs").createGatewayTrustRetainedProcessBoundaryCandidate>[1]} ReadProcess 固定合成进程取证端口。 */
/** @typedef {Parameters<ReadCredential>[1]} CredentialRequest 原凭据请求。 */
/** @typedef {Parameters<ReadProcess>[1]} ProcessRequest 原进程请求。 */
/** @typedef {ReturnType<typeof createGatewayTrustRetainedDeadline>} Deadline 共享绝对截止。 */
/** @typedef {ReturnType<typeof processes.identity>} Identity 固定事务四元身份。 */
/** @typedef {ReturnType<typeof processes.live>} ProcessIdentity 原合成进程身份。 */
/** @typedef {"primary" | "observer"} Phase 固定串行连接顺序。 */
/** @typedef {{request: CredentialRequest, credentialHandle: unknown, syntheticOnly: true}} Binding 私有封印合成对象交接，不含路径、实际描述符或凭据。 */
/** @typedef {(binding: Readonly<Binding>, phase: Phase) => ReturnType<Parameters<typeof openGatewayTrustPsql>[0]>} StartFixture 仅启动本地合成管道。 */

/** @param {unknown} condition 固定内部约束。 */
function requireMatch(condition) {
  if (!condition) throw new Error("可信采集统一取证候选证据不一致");
}

/**
 * 仅供离线联合验证：单一宿主范围和截止贯穿凭据、两次事务、进程及释放。
 * 不构造旧源路径连接参数，不读取文件，不接入真实 Docker、psql 或 PostgreSQL。
 * @param {ConsumeHost} consumeHost 原宿主登记消费替身。
 * @param {ReadCredential} readCredentialFixture 合成凭据阶段。
 * @param {StartFixture} startFixture 本地合成连接工厂。
 * @param {ReadProcess} readProcessFixture 合成持续进程阶段。
 * @param {() => number} now 仅用于确定性离线时钟。
 */
export function createGatewayTrustRetainedAssemblyCandidate(
  consumeHost,
  readCredentialFixture,
  startFixture,
  readProcessFixture,
  now = () => performance.now(),
) {
  if (
    [consumeHost, readCredentialFixture, startFixture, readProcessFixture, now].some(
      (fn) => typeof fn !== "function",
    )
  )
    throw new Error("可信采集统一取证候选装配无效");
  /** @type {WeakSet<DockerRun>} 每个原端口仅允许一次尝试。 */
  const attempted = new WeakSet();
  return Object.freeze({
    /** @param {DockerRun} run 原端口身份。 @param {unknown} record 原宿主登记。 */
    async verify(run, record) {
      if (typeof run !== "function" || attempted.has(run))
        throw new Error("可信采集统一取证候选入口无效或已使用");
      attempted.add(run);
      let scope;
      try {
        scope = consumeHost(run, record);
      } catch {
        throw new Error("可信采集统一取证候选宿主登记消费失败；保留现场，禁止重试");
      }
      /** @type {Deadline | undefined} 唯一内部截止。 */
      let deadline;
      /** @type {CredentialRequest | undefined} 本次原凭据请求。 */
      let credentialRequest;
      /** @type {ProcessRequest | undefined} 本次原进程请求。 */
      let processRequest;
      /** @type {unknown[]} 原凭据句柄名册。 */
      const credentialHandles = [];
      /** @type {unknown[]} 原进程句柄名册。 */
      const processHandles = [];
      /** @type {Set<unknown>} 两类原句柄不得交叉复用。 */
      const allHandles = new Set();
      /** @type {ReturnType<typeof processes.boundary> | undefined} 原主进程身份。 */
      let main;
      /** @type {ProcessIdentity | undefined} 原主后端。 */
      let primary;
      /** @type {ProcessIdentity | undefined} 原观察后端。 */
      let observer;
      /** @type {Identity | undefined} 原主事务身份。 */
      let primaryIdentity;
      let credentialInvoked = false;
      let processInvoked = false;
      let workComplete = false;
      let stage = "原宿主证据";
      /** @type {string[]} 固定脱敏失败阶段。 */
      const failures = [];

      /** @param {unknown[]} roster 本类原句柄名册。 @param {unknown[]} handles 已审核的原句柄。 */
      function track(roster, handles) {
        requireMatch(
          new Set(handles).size === handles.length &&
            handles.every((handle) => !allHandles.has(handle)),
        );
        for (const handle of handles) {
          allHandles.add(handle);
          roster.push(handle);
        }
      }

      /** @param {(budget: number) => unknown} action 固定合成阶段。 @param {boolean} cleanup 是否为释放。 */
      function timed(action, cleanup = false) {
        if (!deadline) throw new Error("可信采集统一取证候选截止未建立");
        const remaining = cleanup ? deadline.cleanupRemaining : deadline.workRemaining;
        const budget = remaining(5000);
        requireMatch(budget > 0);
        const start = now();
        requireMatch(Number.isFinite(start));
        const value = action(budget);
        const end = now();
        requireMatch(
          Number.isFinite(end) && end >= start && end - start < budget && remaining(1) > 0,
        );
        return value;
      }

      /** @param {Parameters<ReadCredential>[0]} phase 固定凭据阶段。 */
      function readCredential(phase) {
        const request = credentialRequest;
        if (!request) throw new Error("可信采集统一取证候选凭据请求未建立");
        return timed((budget) => {
          credentialInvoked = true;
          return readCredentialFixture(phase, request, budget);
        }, phase === "release");
      }

      /** @param {Parameters<ReadProcess>[0]} phase 固定进程阶段。 @param {readonly string[]} fields 精确投影字段。 */
      function readProcess(phase, fields) {
        const request = processRequest;
        if (!request) throw new Error("可信采集统一取证候选进程请求未建立");
        const value = timed((budget) => {
          processInvoked = true;
          return readProcessFixture(phase, request, budget);
        }, phase === "release");
        const item = processes.data(value, ["request", "phase", ...fields]);
        requireMatch(item.request === request && item.phase === phase);
        return item;
      }

      /** @param {Phase} phase 当前实际事务阶段。 @param {Identity} identity 同一管道已核验的四元身份。 */
      function capture(phase, identity) {
        const previous = phase === "primary" ? primary : observer;
        const step =
          phase === "primary"
            ? previous
              ? "primary-check"
              : "primary-bind"
            : previous
              ? "observer-check"
              : "observer-bind";
        const item = readProcess(step, ["boundary", "backend", "transaction"]);
        const nextMain = processes.boundary(item.boundary);
        if (main) {
          requireMatch(processes.same(main, nextMain));
        } else {
          requireMatch(phase === "primary" && !previous);
          track(processHandles, [nextMain.pidfd, nextMain.directory]);
          main = nextMain;
        }
        const current = processes.live(item.backend, main.namespaceInode);
        requireMatch(
          current.pid === identity.backendPid &&
            current.pid !== main.pid &&
            current.parentPid === main.pid &&
            BigInt(String(current.startTicks)) >= BigInt(String(main.startTicks)),
        );
        if (previous) {
          requireMatch(processes.same(previous, current));
        } else {
          track(processHandles, [current.pidfd, current.directory]);
        }
        // 独立进程投影的事务必须等于本次实际固定管道查询，而非仅自报前后一致。
        requireMatch(isDeepStrictEqual(identity, processes.identity(item.transaction)));
        if (phase === "primary") {
          primary = current;
          primaryIdentity = identity;
        } else {
          requireMatch(
            primary &&
              primaryIdentity &&
              current.pid !== primary.pid &&
              identity.systemIdentifier === primaryIdentity.systemIdentifier &&
              BigInt(identity.backendStartMicros) >= BigInt(primaryIdentity.transactionStartMicros),
          );
          observer = current;
        }
        return {
          boundary: {
            namespaceInode: String(main.namespaceInode),
            postmasterPid: 1,
            postmasterStartTicks: String(main.startTicks),
          },
          startTicks: String(current.startTicks),
        };
      }

      /** @param {"primary-reaped" | "primary-final" | "observer-reaped"} phase 固定回收阶段。 @param {ProcessIdentity | undefined} original 原持续持有身份。 */
      function absent(phase, original) {
        if (!main || !original) throw new Error("可信采集统一取证候选缺少原进程身份");
        const item = readProcess(phase, ["boundary", "backend"]);
        requireMatch(processes.same(main, processes.boundary(item.boundary)));
        processes.reaped(item.backend, original);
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
        deadline = createGatewayTrustRetainedDeadline(undefined, now);
        const common = {
          creationId: target.creationId,
          databaseId: target.databaseId,
          hostFingerprint: host.hostFingerprint,
        };
        credentialRequest = Object.freeze({
          ...common,
          role: bootstrap.owner,
          syntheticOnly: true,
        });
        processRequest = Object.freeze({ ...common, syntheticOnly: true });
        stage = "原子打开投影";
        const original = credentials.open(readCredential("open"), credentialRequest);
        track(credentialHandles, [
          original.parent.handle,
          original.directory.handle,
          original.opened.handle,
        ]);
        stage = "封印副本";
        const copy = credentials.seal(readCredential("seal"), credentialRequest, original);
        track(credentialHandles, [copy.handle]);
        stage = "同一封印对象重新打开";
        const reopened = credentials.reopen(
          readCredential("reopen"),
          credentialRequest,
          original,
          copy,
        );
        track(credentialHandles, [reopened.handle]);
        /** @type {Readonly<Binding>} 仅在两次合成连接内部使用的同一冻结绑定。 */
        const binding = Object.freeze({
          request: credentialRequest,
          credentialHandle: reopened.handle,
          syntheticOnly: true,
        });
        const statements = listGatewayTrustRetainedInitialStatements();
        /** @param {Phase} phase 固定串行连接。 */
        function open(phase) {
          if (!deadline) throw new Error("可信采集统一取证候选截止未建立");
          return openGatewayTrustPsql(
            () => startFixture(binding, phase),
            statements,
            undefined,
            deadline,
          );
        }

        stage = "主连接初始只读事务及关闭";
        await transactions.review(await open("primary"), statements, (identity) =>
          capture("primary", identity),
        );
        stage = "主后端独立回收";
        absent("primary-reaped", primary);
        stage = "观察连接初始只读事务及关闭";
        await transactions.review(await open("observer"), statements, (identity) =>
          capture("observer", identity),
        );
        stage = "两后端末次独立回收";
        absent("primary-final", primary);
        absent("observer-reaped", observer);
        requireMatch(
          deadline.workRemaining(1) > 0 &&
            credentialHandles.length === 5 &&
            processHandles.length === 6,
        );
        workComplete = true;
      } catch (error) {
        // 只在固定连接阶段保留审核器投影的固定子阶段，不回显外部异常。
        const diagnostic =
          stage === "主连接初始只读事务及关闭" || stage === "观察连接初始只读事务及关闭"
            ? transactions.diagnostic(error)
            : "";
        failures.push(stage + (diagnostic ? "：" + diagnostic : ""));
      }

      if (processInvoked) {
        try {
          const end = readProcess("release", ["closed", "remaining", "released"]);
          requireMatch(end.closed === true && end.remaining === 0);
          processes.released(end.released, processHandles.slice().reverse(), workComplete);
        } catch {
          failures.push("进程句柄释放未确认");
        }
      }
      if (credentialInvoked && credentialRequest) {
        try {
          const end = credentials.frame(readCredential("release"), credentialRequest, "release", [
            "closed",
            "remaining",
            "released",
          ]);
          requireMatch(end.closed === true && end.remaining === 0);
          credentials.released(end.released, credentialHandles, workComplete);
        } catch {
          failures.push("凭据描述符释放未确认");
        }
      }
      try {
        scope.finish();
      } catch {
        failures.push("末次宿主复核失败");
      }
      if (!workComplete || failures.length)
        throw new Error(
          "可信采集统一取证候选失败：" +
            (failures.join("、") || "工作未完成") +
            "；保留现场，禁止重试",
        );

      return Object.freeze({
        status: "GATEWAY_TRUST_RETAINED_ASSEMBLY_CANDIDATE_CHECKED",
        registrationConsumed: true,
        sharedDeadlineCandidateMatched: true,
        descriptorEvidenceCandidateMatched: true,
        sealedCopyEvidenceCandidateMatched: true,
        transactionIdentityMatched: true,
        initialQueryEvidenceMatched: true,
        checkedEmptyCategories: 23,
        primaryLocalCloseConfirmed: true,
        observerLocalCloseConfirmed: true,
        processIdentityCandidateMatched: true,
        recoveryEvidenceCandidateMatched: true,
        releaseEvidenceCandidateMatched: true,
        hostBoundaryMatched: true,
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
