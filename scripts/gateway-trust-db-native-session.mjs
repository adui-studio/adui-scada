import { performance } from "node:perf_hooks";
import { isDeepStrictEqual } from "node:util";
import {
  listGatewayTrustInitialStatements,
  readGatewayTrustInitialCatalog,
} from "./gateway-trust-db-initial.mjs";
import { readGatewayTrustNativeInitialEvidence } from "./gateway-trust-db-native-initial-evidence.mjs";

// 固定隔离安装身份，与 gateway-trust-db-bootstrap.mjs 的目标契约独立对照。
const database = "adui_scada_gateway_trust_lab";
const owner = "adui_scada_gateway_lab_owner";
const begin = "BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY";
const rollback = "ROLLBACK";
const identity = `SELECT current_database()::text AS database, current_user::text AS role,
  session_user::text AS "sessionRole", current_setting('server_version_num') AS version,
  (SELECT system_identifier::text FROM pg_catalog.pg_control_system()) AS "systemIdentifier",
  pg_catalog.pg_backend_pid() AS "backendPid",
  (extract(epoch FROM activity.backend_start) * 1000000)::bigint::text AS "backendStartMicros",
  (extract(epoch FROM pg_catalog.transaction_timestamp()) * 1000000)::bigint::text AS "transactionStartMicros",
  system_user = 'scram-sha-256:${owner}' AS "scramAuthenticated",
  pg_catalog.inet_client_addr() = '127.0.0.1'::inet AND pg_catalog.inet_server_addr() = '127.0.0.1'::inet
    AND pg_catalog.inet_server_port() = 5432 AS loopback,
  activity.backend_type = 'client backend' AND activity.xact_start IS NOT NULL
    AND pg_catalog.pg_current_xact_id_if_assigned() IS NULL
    AND NOT pg_catalog.pg_is_in_recovery() AND current_schema() = 'pg_catalog'
    AND current_setting('default_transaction_read_only') = 'on'
    AND current_setting('transaction_read_only') = 'on'
    AND current_setting('transaction_isolation') = 'repeatable read'
    AND current_setting('search_path') = 'pg_catalog' AND current_setting('TimeZone') = 'UTC'
    AND current_setting('server_encoding') = 'UTF8' AND current_setting('client_encoding') = 'UTF8'
    AND current_setting('standard_conforming_strings') = 'on'
    AND current_setting('statement_timeout') = '5s' AND current_setting('lock_timeout') = '1s'
    AND current_setting('idle_in_transaction_session_timeout') = '5s' AS "readBoundaryMatched",
  current_setting('listen_addresses') = '127.0.0.1' AND current_setting('port') = '5432'
    AND current_setting('unix_socket_directories') = '' AND current_setting('ssl') = 'off'
    AND current_setting('password_encryption') = 'scram-sha-256'
    AND current_setting('data_directory') = '/var/lib/postgresql/19/docker'
    AND current_setting('hba_file') = '/var/lib/postgresql/19/docker/pg_hba.conf' AS "serverSettingsMatched"
FROM pg_catalog.pg_stat_activity activity WHERE activity.pid = pg_catalog.pg_backend_pid()`;

const defaults = Object.freeze({ runMs: 15000, queryMs: 5000, cleanupMs: 3000 });
const consumed = new WeakSet();

/** @typedef {{familyId: string, targetId: string, query: (sql: string) => Promise<{readonly rows: unknown[]}>, close: () => Promise<void>}} ControlDriver 固定原生控制驱动形状，不是连接池。 */
/** @typedef {{runMs: number, queryMs: number, cleanupMs: number}} Limits 内部测试仅允许收紧的预算。 */

/** @param {string} stage 固定脱敏阶段。 */
function failure(stage) {
  return new Error("可信采集原生控制会话核验失败：" + stage);
}

/** @param {unknown} value 实际集群标识或时间整数文本。 @param {bigint} maximum 对应类型上限。 @returns {value is string} 正整数文本。 */
function integerText(value, maximum) {
  return typeof value === "string" && /^[1-9][0-9]{0,19}$/u.test(value) && BigInt(value) <= maximum;
}

/** @param {unknown} result 固定控制 Driver 的返回对象。 @param {number} length 固定行数。 */
function rowsOf(result, length) {
  if (
    result === null ||
    typeof result !== "object" ||
    !isDeepStrictEqual(Object.keys(result), ["rows"]) ||
    !("rows" in result) ||
    !Array.isArray(result.rows) ||
    result.rows.length !== length
  ) {
    throw failure("控制驱动结果形状");
  }
  return /** @type {unknown[]} 固定查询结果行。 */ (result.rows);
}

/** @param {unknown} result 单行原生控制查询结果。 @param {string} systemIdentifier 独立登记的实际集群标识。 */
function reviewIdentity(result, systemIdentifier) {
  const [row] = rowsOf(result, 1);
  if (row === null || typeof row !== "object" || Array.isArray(row)) throw failure("连接身份");
  const item = Object.fromEntries(Object.entries(row));
  const { backendPid, backendStartMicros, transactionStartMicros } = item;
  if (
    typeof backendPid !== "number" ||
    !Number.isSafeInteger(backendPid) ||
    backendPid <= 0 ||
    backendPid > 2147483647 ||
    !integerText(backendStartMicros, 9223372036854775807n) ||
    !integerText(transactionStartMicros, 9223372036854775807n) ||
    BigInt(transactionStartMicros) < BigInt(backendStartMicros) ||
    !isDeepStrictEqual(row, {
      database,
      role: owner,
      sessionRole: owner,
      version: "190000",
      systemIdentifier,
      backendPid,
      backendStartMicros,
      transactionStartMicros,
      scramAuthenticated: true,
      loopback: true,
      readBoundaryMatched: true,
      serverSettingsMatched: true,
    })
  )
    throw failure("连接身份");
  return Object.freeze({
    systemIdentifier,
    backendPid,
    backendStartMicros,
    transactionStartMicros,
  });
}

/** @template T 返回值。 @param {() => Promise<T>} operation 单一内部操作。 @param {number} ms 剩余等待预算。 @param {() => void} onTimeout 等待失效回调。 */
async function bounded(operation, ms, onTimeout) {
  if (ms < 1) {
    onTimeout();
    throw failure("等待预算耗尽");
  }
  const deadline = performance.now() + ms;
  /** @type {ReturnType<typeof setTimeout> | undefined} 本次等待计时器。 */
  let timer;
  try {
    const value = await Promise.race([
      Promise.resolve().then(() => {
        const pending = operation();
        if (!pending || typeof pending.then !== "function") throw failure("控制驱动异步响应");
        return pending;
      }),
      new Promise((_, reject) => {
        timer = setTimeout(() => {
          onTimeout();
          reject(failure("等待预算耗尽"));
        }, ms);
      }),
    ]);
    // 同步阻塞可能使定时器迟到；不能据此放宽预算。
    if (performance.now() >= deadline) {
      onTimeout();
      throw failure("等待预算耗尽");
    }
    return value;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * 消费一个已打开的原生控制驱动，只执行固定只读身份专项，无连接工厂或任意 SQL 入口。
 * 两次身份查询在同一驱动、后端和事务上核对。尚不接入真实凭据、规划或宿主启动。
 * 驱动 close 返回不证明后端已消失，控制 Driver 的 rows 也不包含命令标签。
 * @param {ControlDriver} driver 未来由独立批准入口建立并独占的驱动；当前仅候选测试。
 * @param {string} systemIdentifier 独立初始化登记的预期集群；不能作为单独准入凭据。
 * @param {Limits} limits 仅内部测试可收紧的预算。
 */
export async function verifyGatewayTrustNativeControlSession(
  driver,
  systemIdentifier,
  limits = defaults,
) {
  return verifySession(driver, systemIdentifier, limits, false);
}

/**
 * 初始空库原生身份、目录、选定 ACL 与输出设置候选；仍无真实连接、原生规划或授权入口。
 * 与原身份入口共用一次性消费、事务和清理生命周期。
 * @param {ControlDriver} driver 当前仅候选测试的独占驱动。
 * @param {string} systemIdentifier 独立登记的预期集群标识。
 * @param {Limits} limits 仅内部测试可收紧的预算。
 */
export async function verifyGatewayTrustNativeInitialControlSession(
  driver,
  systemIdentifier,
  limits = defaults,
) {
  return verifySession(driver, systemIdentifier, limits, true);
}

/** @param {ControlDriver} driver 独占驱动。 @param {string} systemIdentifier 固定集群。 @param {Limits} limits 操作预算。 @param {boolean} initial 是否核验初始空库候选。 */
async function verifySession(driver, systemIdentifier, limits, initial) {
  if (
    !driver ||
    typeof driver !== "object" ||
    consumed.has(driver) ||
    driver.familyId !== "sql" ||
    driver.targetId !== "postgres" ||
    typeof driver.query !== "function" ||
    typeof driver.close !== "function"
  ) {
    throw failure("独占控制驱动不可用或已消费");
  }
  // 接受后永久消费；即使输入错误或关闭失败，也禁止从旧驱动重试。
  consumed.add(driver);
  const query = driver.query;
  const close = driver.close;
  const budget = { ...limits };
  const cleanupMs =
    Number.isSafeInteger(budget.cleanupMs) &&
    budget.cleanupMs >= 1 &&
    budget.cleanupMs <= defaults.cleanupMs
      ? budget.cleanupMs
      : defaults.cleanupMs;
  const errors = [];
  let started = false;
  let pendingUnknown = false;
  let stage = "固定集群或预算";
  /** @type {ReturnType<typeof reviewIdentity> | undefined} 本次实际候选行证据。 */
  let evidence;

  function assertCurrent() {
    if (
      driver.familyId !== "sql" ||
      driver.targetId !== "postgres" ||
      driver.query !== query ||
      driver.close !== close
    ) {
      throw failure("控制驱动身份漂移");
    }
  }
  try {
    if (
      !integerText(systemIdentifier, 18446744073709551615n) ||
      !limits ||
      !Object.entries(defaults).every(([key, upper]) => {
        const value = budget[/** @type {keyof Limits} 固定预算字段。 */ (key)];
        return Number.isSafeInteger(value) && value >= 1 && value <= upper;
      })
    )
      throw failure(stage);
    const deadline = performance.now() + budget.runMs;
    /** @param {string} sql 固定内部语句。 */
    async function send(sql) {
      assertCurrent();
      let result;
      try {
        result = await bounded(
          () => query.call(driver, sql),
          Math.min(budget.queryMs, Math.floor(deadline - performance.now())),
          () => {
            pendingUnknown = true;
          },
        );
      } catch (error) {
        // 驱动拒绝也可能是客户端查询超时，不能证明服务器已停止执行。
        pendingUnknown = true;
        throw error;
      }
      assertCurrent();
      return result;
    }
    stage = "开启只读事务";
    started = true;
    rowsOf(await send(begin), 0);
    if (initial) {
      stage = "固定初始事务设置";
      for (const { sql, command } of listGatewayTrustInitialStatements()) {
        if (command === "SET") rowsOf(await send(sql), 0);
      }
    }
    /** @param {string} label 本轮固定阶段。 */
    async function readInitial(label) {
      stage = label + "初始目录";
      await readGatewayTrustInitialCatalog(async (sql, name) => {
        stage = label + name;
        return rowsOf(await send(sql), 1)[0];
      });
      return readGatewayTrustNativeInitialEvidence(async (sql, name, length) => {
        stage = label + name;
        return rowsOf(await send(sql), length);
      });
    }
    stage = "首次同连接身份";
    const before = reviewIdentity(await send(identity), systemIdentifier);
    const beforeInitial = initial ? await readInitial("首次") : undefined;
    // 当前仅双次观察，尚无真实原生规划接线；不得用替身证明预览或实际 GUC 恢复。
    const afterInitial = initial ? await readInitial("末次") : undefined;
    if (initial) {
      stage = "初始目录或输出设置观察漂移";
      if (!isDeepStrictEqual(beforeInitial, afterInitial)) throw failure(stage);
    }
    stage = "末次同连接身份";
    const after = reviewIdentity(await send(identity), systemIdentifier);
    if (!isDeepStrictEqual(before, after)) throw failure("后端或事务身份漂移");
    evidence = after;
  } catch {
    errors.push(stage);
  }

  if (started && !pendingUnknown) {
    try {
      assertCurrent();
      rowsOf(
        await bounded(
          () => query.call(driver, rollback),
          cleanupMs,
          () => {
            pendingUnknown = true;
          },
        ),
        0,
      );
      assertCurrent();
    } catch {
      errors.push("回滚响应未确认");
    }
  } else if (started) {
    // 未知在途查询不能再并发发送回滚；关闭后仍须独立验证远端后端。
    errors.push("在途查询状态未知，回滚未确认");
  }
  try {
    const result = await bounded(
      () => close.call(driver),
      cleanupMs,
      () => {},
    );
    if (result !== undefined) throw failure("控制驱动关闭响应");
    assertCurrent();
  } catch {
    errors.push("控制驱动关闭未确认");
  }
  if (errors.length || !evidence) throw failure(errors.join("；") || "身份凭据缺失");
  return Object.freeze({
    status: initial
      ? "GATEWAY_TRUST_NATIVE_INITIAL_CONTROL_CANDIDATE_CHECKED"
      : "GATEWAY_TRUST_NATIVE_CONTROL_IDENTITY_CANDIDATE_CHECKED",
    ...(initial
      ? {
          initialCatalogRowsMatched: true,
          initialSelectedAclRowsMatched: true,
          initialExtensionRowMatched: true,
          initialOutputSettingsStable: true,
          initialIndependentBaselineVerified: false,
        }
      : {}),
    ...evidence,
    scramIdentityRowMatched: true,
    sameBackendMatched: true,
    sameTransactionMatched: true,
    rollbackResponseMatched: true,
    driverCloseResolved: true,
    clientScramRequired: false,
    nativeConnectionVerified: false,
    planningConnectionVerified: false,
    databaseAuthenticated: false,
    databaseBackendsReclaimed: false,
    baselineCatalogVerified: false,
    baselineAclVerified: false,
    databaseAdmissionPassed: false,
    planAdmitted: false,
    databaseWriteAdmitted: false,
    startupAdmitted: false,
    productionAdmitted: false,
  });
}
