import { performance } from "node:perf_hooks";
import { isDeepStrictEqual } from "node:util";
import { gatewayTrustBootstrap as bootstrap } from "./gateway-trust-db-bootstrap.mjs";
import {
  listGatewayTrustInitialStatements,
  readGatewayTrustInitialCatalog,
} from "./gateway-trust-db-initial.mjs";
import { buildGatewayTrustPsqlArgs, openGatewayTrustPsql } from "./gateway-trust-db-psql.mjs";
import { gatewayTrustRetainedAuthTarget as target } from "./gateway-trust-db-retained-auth-state.mjs";
import { createGatewayTrustRetainedDeadline } from "./gateway-trust-db-retained-deadline.mjs";
import {
  consumeGatewayTrustRetainedIdentityCandidate,
  gatewayTrustRetainedIdentitySql,
  reviewGatewayTrustRetainedIdentityPair,
  reviewGatewayTrustRetainedIdentityResult,
} from "./gateway-trust-db-retained-identity.mjs";

/** @typedef {ReturnType<typeof reviewGatewayTrustRetainedIdentityResult>} Identity 私有事务四元身份。 */
/** @typedef {Awaited<ReturnType<typeof openGatewayTrustPsql>>} Connection 本地受控管道。 */
/** @typedef {ReturnType<typeof createGatewayTrustRetainedDeadline>} Deadline 本次统一截止。 */
/** @typedef {ReturnType<typeof import("./gateway-trust-db-retained-auth-state.mjs").createGatewayTrustRetainedAuthRegistry>["beginCluster"]} ConsumeHost 原宿主登记消费端口。 */
/** @typedef {Parameters<ConsumeHost>[0]} DockerRun 原宿主固定端口，仅供绑定。 */
/** @typedef {"primary" | "observer"} Phase 两次串行离线事务。 */
/** @typedef {(args: readonly string[], phase: Phase) => ReturnType<Parameters<typeof openGatewayTrustPsql>[0]>} StartFixture 只启动本地测试替身，不装配真实执行端口。 */
/** @typedef {{creationId: string, databaseId: string, hostFingerprint: string, pid: number}} ProcessRequest 固定容器及内部后端 PID。 */
/** @typedef {{namespaceInode: string, postmasterPid: number, postmasterStartTicks: string}} ProcessBoundary 容器内命名空间及主进程投影。 */
/** @typedef {{boundary: Readonly<ProcessBoundary>, startTicks: string}} LiveProcess 内部存活后端投影。 */
/** @typedef {(request: Readonly<ProcessRequest>, timeout: number) => unknown} ReadProcessFixture 仅限离线进程证据替身，尚无真实读取器。 */
/** @typedef {(identity: Identity) => LiveProcess} Capture 在当前事务内读取已核验后端的进程投影。 */

class RecoveryCandidateError extends Error {
  /** @param {string} stage 固定脱敏阶段。 */
  constructor(stage) {
    super("可信采集保留集群回收候选失败：" + stage + "；保留现场，禁止重试");
    this.stage = stage;
  }
}

/** @param {string} stage 固定脱敏阶段。 */
function failure(stage) {
  return new RecoveryCandidateError(stage);
}

/** @param {unknown} condition 固定审核条件。 @param {string} stage 固定诊断阶段。 */
function requireMatch(condition, stage) {
  if (!condition) throw failure(stage);
}

/** @param {unknown} value 无符号整数文本。 @returns {value is string} 严格整数文本。 */
function ticks(value) {
  return (
    typeof value === "string" &&
    /^(0|[1-9][0-9]{0,19})$/u.test(value) &&
    BigInt(value) <= 18446744073709551615n
  );
}

/** @param {unknown} value PostgreSQL 或容器内 PID。 @returns {value is number} 有效 PID。 */
function pid(value) {
  return (
    typeof value === "number" && Number.isSafeInteger(value) && value > 0 && value <= 2147483647
  );
}

/**
 * 复用旧初始事务的全部目录与设置，只替换第一条身份 SELECT。
 * 不修改旧审核器、旧登记报告或通用 SQL 传输白名单规则。
 */
export function listGatewayTrustRetainedInitialStatements() {
  const original = listGatewayTrustInitialStatements();
  requireMatch(
    isDeepStrictEqual(
      original.map((statement) => statement.command),
      [
        "BEGIN",
        "SET",
        "SET",
        "SET",
        "SET",
        "SET",
        "SET",
        "SELECT",
        "SELECT",
        "SELECT",
        "SELECT",
        "ROLLBACK",
      ],
    ),
    "固定初始语句名册",
  );
  const firstSelect = original.findIndex((statement) => statement.command === "SELECT");
  return Object.freeze(
    original.map((statement, index) =>
      Object.freeze({
        sql: index === firstSelect ? gatewayTrustRetainedIdentitySql : statement.sql,
        command: statement.command,
      }),
    ),
  );
}

/** @param {unknown} value 仅限离线进程替身输出。 @param {ProcessRequest} request 本次固定目标。 @param {"present" | "absent"} state 预期状态。 */
function reviewProcess(value, request, state) {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw failure("进程证据形状");
  const item = Object.fromEntries(Object.entries(value));
  const { namespaceInode, postmasterPid, postmasterStartTicks } = item;
  if (
    !ticks(namespaceInode) ||
    namespaceInode === "0" ||
    !pid(postmasterPid) ||
    postmasterPid === request.pid ||
    !ticks(postmasterStartTicks)
  )
    throw failure("进程命名空间或主进程身份");
  const boundary = Object.freeze({ namespaceInode, postmasterPid, postmasterStartTicks });
  const common = { ...request, ...boundary, state, postmasterName: "postgres" };
  if (state === "absent") {
    requireMatch(isDeepStrictEqual(value, { ...common, absence: "ENOENT" }), "后端消失证据");
    return { boundary, startTicks: "" };
  }
  const { startTicks } = item;
  if (!ticks(startTicks) || BigInt(startTicks) < BigInt(postmasterStartTicks))
    throw failure("后端启动标识");
  requireMatch(
    isDeepStrictEqual(value, {
      ...common,
      parentPid: postmasterPid,
      startTicks,
      processName: "postgres",
    }),
    "存活后端父进程或身份",
  );
  return { boundary, startTicks };
}

/** @param {Connection} connection 本次已打开的独占本地管道。 @param {string} sql 内部固定语句。 @param {string} command 固定命令标签。 */
async function checkedQuery(connection, sql, command) {
  const result = await connection.query(sql);
  requireMatch(
    result?.command === command &&
      Array.isArray(result.rows) &&
      result.rows.length === (command === "SELECT" ? 1 : 0),
    "固定事务结果",
  );
  return result;
}

/**
 * 同一管道内完成两轮身份与初始目录审核，成功回滚并关闭之后才移交私有证据。
 * 查询失败不再进入下一轮或观察连接；已确认 BEGIN 时仍尝试固定回滚。
 * @param {Connection} connection 本次受控连接。
 * @param {readonly Readonly<import("./gateway-trust-db-psql.mjs").Statement>[]} statements 固定初始名册。
 * @param {Capture} capture 当前事务内的进程候选读取。
 */
async function reviewTransaction(connection, statements, capture) {
  let begun = false;
  let stage = "开启初始只读事务";
  let evidence;
  const failures = [];
  try {
    for (const { sql, command } of statements) {
      if (command !== "BEGIN" && command !== "SET") break;
      await checkedQuery(connection, sql, command);
      if (command === "BEGIN") begun = true;
      stage = "固定事务设置";
    }
    stage = "首次四元身份及存活后端";
    const before = await checkedQuery(connection, gatewayTrustRetainedIdentitySql, "SELECT");
    const first = reviewGatewayTrustRetainedIdentityResult(before);
    const firstProcess = capture(first);
    stage = "首次初始目录、HBA 及二十三类空库";
    await readGatewayTrustInitialCatalog(
      async (sql) => (await checkedQuery(connection, sql, "SELECT")).rows[0],
    );
    stage = "末次初始目录、HBA 及二十三类空库";
    await readGatewayTrustInitialCatalog(
      async (sql) => (await checkedQuery(connection, sql, "SELECT")).rows[0],
    );
    stage = "末次四元身份及存活后端";
    const after = await checkedQuery(connection, gatewayTrustRetainedIdentitySql, "SELECT");
    const identity = consumeGatewayTrustRetainedIdentityCandidate(
      reviewGatewayTrustRetainedIdentityPair(before, after),
    );
    const observedProcess = capture(identity);
    requireMatch(isDeepStrictEqual(firstProcess, observedProcess), "存活后端启动标识漂移");
    evidence = { identity, process: observedProcess };
  } catch (error) {
    failures.push(error instanceof RecoveryCandidateError ? stage + "：" + error.stage : stage);
  }
  if (begun) {
    try {
      await checkedQuery(connection, "ROLLBACK", "ROLLBACK");
    } catch {
      failures.push("回滚未确认");
    }
  }
  try {
    await connection.close();
  } catch {
    failures.push("本地传输关闭未确认");
  }
  if (failures.length || !evidence) throw failure(failures.join("、") || "初始事务证据缺失");
  return evidence;
}

/**
 * 仅装配离线管道与进程证据替身，禁止接线真实 Docker/psql。
 * 所有通过字段只表示候选契约匹配，不证明实际数据库访问、认证或远端回收。
 * @param {ConsumeHost} consumeHost 原始宿主范围消费端口。
 * @param {StartFixture} startFixture 本地模拟子进程工厂。
 * @param {ReadProcessFixture} readProcessFixture 同容器进程元数据替身。
 */
export function createGatewayTrustRetainedRecoveryCandidate(
  consumeHost,
  startFixture,
  readProcessFixture,
) {
  if (
    typeof consumeHost !== "function" ||
    typeof startFixture !== "function" ||
    typeof readProcessFixture !== "function"
  )
    throw failure("离线装配端口");
  /** @type {WeakSet<DockerRun>} 每个原端口仅允许一次尝试，含失败及并发。 */
  const attempted = new WeakSet();
  return Object.freeze({
    /** @param {DockerRun} run 原宿主端口。 @param {unknown} record 原私有宿主登记。 */
    async verify(run, record) {
      if (typeof run !== "function" || attempted.has(run)) throw failure("原端口无效或已使用");
      attempted.add(run);
      let scope;
      try {
        scope = consumeHost(run, record);
      } catch {
        throw failure("宿主登记消费");
      }
      let result;
      let stage = "原宿主证据";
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
          stage,
        );
        const hostFingerprint = host.hostFingerprint;
        const deadline = createGatewayTrustRetainedDeadline();
        const statements = listGatewayTrustRetainedInitialStatements();
        const args = Object.freeze(
          buildGatewayTrustPsqlArgs(bootstrap, target.databaseId, bootstrap.owner),
        );

        /** @param {number} backendPid 已核验的容器内 PID。 @param {"present" | "absent"} state 固定预期。 */
        function readProcess(backendPid, state) {
          const ms = deadline.workRemaining(5000);
          if (ms < 1) throw failure("进程观察预算耗尽");
          const until = performance.now() + ms;
          const request = Object.freeze({
            creationId: target.creationId,
            databaseId: target.databaseId,
            hostFingerprint,
            pid: backendPid,
          });
          const value = readProcessFixture(request, ms);
          requireMatch(
            performance.now() < until && deadline.workRemaining(1) > 0,
            "进程观察预算耗尽",
          );
          return reviewProcess(value, request, state);
        }

        /** @param {Identity} identity 当前已核验身份。 */
        function live(identity) {
          return readProcess(identity.backendPid, "present");
        }

        /** @param {Phase} phase 固定串行连接阶段。 */
        function open(phase) {
          return openGatewayTrustPsql(
            () => startFixture(args, phase),
            statements,
            undefined,
            deadline,
          );
        }

        /** @param {Identity} identity 原后端身份。 @param {ProcessBoundary} boundary 原命名空间及主进程。 */
        function absent(identity, boundary) {
          const observation = readProcess(identity.backendPid, "absent");
          requireMatch(
            isDeepStrictEqual(observation.boundary, boundary),
            "消失证据命名空间或主进程漂移",
          );
        }

        stage = "主连接初始只读事务及关闭";
        const primary = await reviewTransaction(await open("primary"), statements, live);
        stage = "主后端关闭后独立消失证据";
        absent(primary.identity, primary.process.boundary);
        stage = "独立观察连接初始只读事务及关闭";
        const observer = await reviewTransaction(await open("observer"), statements, (identity) => {
          requireMatch(
            identity.systemIdentifier === primary.identity.systemIdentifier &&
              identity.backendPid !== primary.identity.backendPid &&
              BigInt(identity.backendStartMicros) >=
                BigInt(primary.identity.transactionStartMicros),
            "观察连接不是原集群的新后端",
          );
          const observedProcess = live(identity);
          requireMatch(
            isDeepStrictEqual(observedProcess.boundary, primary.process.boundary),
            "观察连接命名空间或主进程漂移",
          );
          return observedProcess;
        });
        // 原初始目录查询已在观察事务内两次要求无其他 client backend；没有动态 SQL。
        stage = "两后端末次独立消失证据";
        absent(primary.identity, primary.process.boundary);
        absent(observer.identity, primary.process.boundary);
        requireMatch(deadline.workRemaining(1) > 0, "统一工作预算耗尽");
        result = Object.freeze({
          status: "GATEWAY_TRUST_RETAINED_RECOVERY_CANDIDATE_CHECKED",
          creationId: target.creationId,
          databaseId: target.databaseId,
          hostFingerprint,
          systemIdentifier: primary.identity.systemIdentifier,
          registrationConsumed: true,
          transactionIdentityMatched: true,
          initialQueryEvidenceMatched: true,
          checkedEmptyCategories: 23,
          primaryLocalCloseConfirmed: true,
          observerLocalCloseConfirmed: true,
          recoveryEvidenceCandidateMatched: true,
          hostBoundaryMatched: true,
          diagnosticOnly: true,
          clusterIdentityVerified: false,
          credentialContentsRead: false,
          credentialContentVerified: false,
          credentialAccessAdmitted: false,
          atomicOpenVerified: false,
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
      } catch (error) {
        // 仅保留模块自身固定事务子阶段，不回显外部异常；失败仍须复核宿主。
        if (
          error instanceof RecoveryCandidateError &&
          (stage === "主连接初始只读事务及关闭" || stage === "独立观察连接初始只读事务及关闭")
        ) {
          stage += "：" + error.stage;
        }
      }
      try {
        scope.finish();
      } catch {
        throw failure("末次宿主复核");
      }
      if (!result) throw failure(stage);
      return result;
    },
  });
}

// 仅供统一离线范围复用原固定事务审核，不提供实际连接入口。
export const gatewayTrustRetainedTransactionReview = Object.freeze({
  review: reviewTransaction,
  /** @param {unknown} error 仅投影本模块固定事务诊断，禁止回显外部值。 */
  diagnostic(error) {
    try {
      if (!(error instanceof RecoveryCandidateError)) return "";
      const descriptor = Object.getOwnPropertyDescriptor(error, "stage");
      const value = descriptor?.value;
      if (typeof value !== "string") return "";
      const stages = [
        "开启初始只读事务",
        "固定事务设置",
        "首次四元身份及存活后端",
        "首次初始目录、HBA 及二十三类空库",
        "末次初始目录、HBA 及二十三类空库",
        "末次四元身份及存活后端",
      ];
      const matched = stages.find(
        (stage) =>
          value === stage || value.startsWith(stage + "：") || value.startsWith(stage + "、"),
      );
      return [
        matched,
        value.includes("回滚未确认") ? "回滚未确认" : "",
        value.includes("本地传输关闭未确认") ? "本地传输关闭未确认" : "",
      ]
        .filter(Boolean)
        .join("、");
    } catch {
      return "";
    }
  },
});
