import { randomBytes } from "node:crypto";
import { performance } from "node:perf_hooks";
import { claimGatewayTrustRetainedConnection } from "./gateway-trust-db-retained-deadline.mjs";

const defaults = Object.freeze({
  openMs: 8000,
  queryMs: 8000,
  closeMs: 3000,
  maxBytes: 1024 * 1024,
});
const maxRows = 1685;

/** @typedef {{sql: string, command: "BEGIN" | "SET" | "SELECT" | "ROLLBACK"}} Statement 固定事务语句及预期命令类别。 */
/** @typedef {{command: string, rows: Record<string, unknown>[]}} Result 已核验的结果帧。 */
/** @typedef {import("node:child_process").ChildProcessWithoutNullStreams} Child 带三个独立管道的受控子进程。 */
/** @typedef {{openMs: number, queryMs: number, closeMs: number, maxBytes: number}} Limits 内部测试可收紧的固定预算。 */
/** @typedef {{token: string, command: string, bytes: number, lines: string[], deadline: number, resolve: (value: Result) => void, reject: (error: Error) => void, timer: ReturnType<typeof setTimeout>}} Pending 当前唯一在途请求。 */

/** @param {string} stage 固定脱敏阶段。 */
function failure(stage) {
  return new Error("可信采集 psql 传输失败：" + stage);
}

/** @param {string[]} lines 单帧完整输出行。 @param {string} command 固定命令类别。 @param {string} count 文本行数。 */
function decodeResult(lines, command, count) {
  if (!/^(0|[1-9][0-9]{0,3})$/u.test(count)) throw failure("结果行数无效");
  if (command !== "SELECT") {
    if (count !== "0" || lines.length !== 1 || lines[0] !== command)
      throw failure("命令标签不一致");
    return { command, rows: [] };
  }
  if (lines.length !== Number(count) || lines.length > maxRows) throw failure("结果行数不一致");
  const rows = lines.map((line) => {
    const row = JSON.parse(line);
    if (!row || typeof row !== "object" || Array.isArray(row)) throw failure("结果行结构无效");
    return row;
  });
  return { command, rows };
}

/**
 * 固定目标由宿主模块传入，凭据文件由未来经批准的独立准备流程生成。
 * @param {{database: string, owner: string, inspector: string}} target 已固定的目标配置。
 * @param {string} containerId 实际创建并核验的完整容器 ID。
 * @param {string} role 安装或检查身份。
 */
export function buildGatewayTrustPsqlArgs(target, containerId, role) {
  if (
    !/^[0-9a-f]{64}$/u.test(containerId) ||
    ![target.owner, target.inspector].includes(role) ||
    ![target.database, target.owner, target.inspector].every((name) =>
      /^[a-z][a-z0-9_]{0,62}$/u.test(name),
    )
  ) {
    throw failure("固定连接目标无效");
  }
  // 直接执行固定程序，清除容器环境继承；只传凭据文件路径，不传口令或连接串。
  return [
    "exec",
    "--interactive",
    "--user",
    "postgres",
    containerId,
    "/usr/bin/env",
    "-i",
    "PATH=/usr/lib/postgresql/19/bin:/usr/bin:/bin",
    "LC_ALL=C",
    "PGCLIENTENCODING=UTF8",
    "PGCONNECT_TIMEOUT=5",
    "PGSSLMODE=disable",
    "PGGSSENCMODE=disable",
    "PGREQUIREAUTH=scram-sha-256",
    "PGPASSFILE=/run/adui-scada-gateway-trust/" + role + ".pgpass",
    "PGOPTIONS=-c default_transaction_read_only=on -c statement_timeout=5000 -c lock_timeout=1000 -c idle_in_transaction_session_timeout=5000 -c search_path=pg_catalog",
    "/usr/lib/postgresql/19/bin/psql",
    "--no-psqlrc",
    "--no-password",
    "--no-align",
    "--tuples-only",
    "--pset=pager=off",
    "--set=ON_ERROR_STOP=1",
    "--set=ON_ERROR_ROLLBACK=off",
    "--set=AUTOCOMMIT=on",
    "--set=ECHO=none",
    "--host=127.0.0.1",
    "--port=5432",
    "--username=" + role,
    "--dbname=" + target.database,
    "--file=-",
  ];
}

/**
 * 只供受控装配使用，固定语句须来自既有事务/目录模块，不是通用 SQL 接口。
 * @param {() => Child} start 仅启动已核验目标的非交互 psql 子进程，不接受用户命令。
 * @param {readonly Statement[]} statements 按身份生成的内部精确白名单。
 * @param {Limits} limits 仅供内部收紧预算及测试，不允许扩大默认上限。
 * @param {import("./gateway-trust-db-retained-deadline.mjs").Deadline} [retainedDeadline] 保留代次候选的统一连接截止。
 */
export async function openGatewayTrustPsql(start, statements, limits = defaults, retainedDeadline) {
  for (const key of /** @type {(keyof Limits)[]} 预算字段。 */ (Object.keys(defaults))) {
    if (!Number.isSafeInteger(limits[key]) || limits[key] < 1 || limits[key] > defaults[key])
      throw failure("预算无效");
  }
  const budget = { ...limits };
  const allowed = new Map();
  for (const { sql, command } of statements) {
    if (
      typeof sql !== "string" ||
      sql.length > 65536 ||
      sql.includes(";") ||
      sql.includes("\\") ||
      !(
        (command === "SELECT" && /^SELECT\s/u.test(sql)) ||
        (command === "SET" && sql.startsWith("SET LOCAL ")) ||
        (command === "BEGIN" && sql === "BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY") ||
        (command === "ROLLBACK" && sql === "ROLLBACK")
      ) ||
      allowed.has(sql)
    ) {
      throw failure("固定语句白名单无效");
    }
    allowed.set(sql, command);
  }
  if (!allowed.size) throw failure("固定语句白名单为空");
  const nonce = "adui_" + randomBytes(16).toString("hex");
  const scope =
    retainedDeadline === undefined
      ? undefined
      : claimGatewayTrustRetainedConnection(retainedDeadline);
  const openDeadline = performance.now() + budget.openMs;
  /** @type {Child} 本次受控子进程。 */
  let child;
  try {
    if (scope && scope.workRemaining(1) < 1) throw failure("统一连接工作预算耗尽");
    child = start();
  } catch {
    scope?.finish(false);
    throw failure("打开子进程");
  }
  /** @type {Pending | undefined} 当前请求。 */
  let pending;
  let serial = 0;
  let failed = false;
  let closing = false;
  let closed = false;
  let buffer = Buffer.alloc(0);
  /** @type {Promise<void> | undefined} 唯一关闭操作。 */
  let closePromise;
  /** @type {{code: number | null, signal: NodeJS.Signals | null} | undefined} 实际进程关闭证据。 */
  let exit;
  const completed = new Promise((resolve) =>
    child.once("close", (code, signal) => {
      closed = true;
      exit = { code, signal };
      if (!closing || pending) fail("子进程提前退出");
      resolve(undefined);
    }),
  );

  function terminate() {
    if (!closed) {
      try {
        child.kill("SIGKILL");
      } catch {
        /* 关闭阶段仍必须取得实际 close 事件。 */
      }
    }
  }
  /** @param {string} stage 固定脱敏阶段。 */
  function fail(stage) {
    failed = true;
    const request = pending;
    pending = undefined;
    if (request) {
      clearTimeout(request.timer);
      request.reject(failure(stage));
    }
    terminate();
  }
  child.on("error", () => fail("子进程异常"));
  child.stdin.on("error", () => fail("输入管道异常"));
  child.stdout.on("error", () => fail("输出管道异常"));
  child.stderr.on("error", () => fail("诊断管道异常"));
  // 原始 stderr 可能含 SQL、凭据或对象名，只记录固定阶段。
  child.stderr.on("data", () => fail("收到外部诊断"));
  child.stdout.on("data", (chunk) => {
    if (failed) return;
    const request = pending;
    if (!request) {
      fail("非预期输出");
      return;
    }
    request.bytes += chunk.length;
    if (request.bytes > budget.maxBytes) {
      fail("输出超限");
      return;
    }
    buffer = Buffer.concat([buffer, chunk]);
    let newline;
    while ((newline = buffer.indexOf(10)) >= 0) {
      const part = buffer.subarray(0, newline);
      buffer = buffer.subarray(newline + 1);
      let line;
      try {
        line = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(part);
      } catch {
        fail("输出编码无效");
        return;
      }
      if (line.endsWith("\r")) line = line.slice(0, -1);
      if (line.startsWith(request.token + " ")) {
        try {
          if (buffer.length !== 0) throw failure("结果帧尾存在额外输出");
          const fields = line.split(" ");
          let result;
          if (request.command === "READY") {
            if (fields.length !== 2 || fields[1] !== "ready" || request.lines.length)
              throw failure("打开握手不一致");
            result = { command: "READY", rows: [] };
          } else {
            if (fields.length !== 3 || fields[1] !== "00000") throw failure("SQLSTATE 不一致");
            result = decodeResult(request.lines, request.command, fields[2]);
          }
          if (
            scope &&
            (performance.now() >= request.deadline || scope.workRemaining(1) < 1)
          ) {
            fail("统一连接工作预算耗尽");
            return;
          }
          clearTimeout(request.timer);
          pending = undefined;
          request.resolve(result);
        } catch {
          fail("结果帧核验");
        }
        return;
      }
      request.lines.push(line);
      if (request.lines.length > maxRows) {
        fail("输出行数超限");
        return;
      }
    }
  });

  /** @param {string} sql 已批准 SQL 或空握手。 @param {string} command 预期命令。 @param {number} ms 本次等待上限。 @returns {Promise<Result>} 结果帧。 */
  function send(sql, command, ms) {
    if (failed || closing || closed || pending || buffer.length)
      return Promise.reject(failure("连接状态无效"));
    const remaining = scope ? scope.workRemaining(Math.max(1, ms)) : ms;
    const waitMs = Math.min(ms, remaining);
    if (waitMs < 1) {
      fail("统一连接工作预算耗尽");
      return Promise.reject(failure("统一连接工作预算耗尽"));
    }
    const deadline = performance.now() + waitMs;
    const token = nonce + "_" + ++serial;
    const frame =
      command === "READY"
        ? "\\echo " + token + " ready\n"
        : (command === "SELECT"
            ? "SELECT pg_catalog.row_to_json(q)::text FROM (" + sql + ") AS q"
            : sql) +
          ";\n\\echo " +
          token +
          " :SQLSTATE :ROW_COUNT\n";
    return new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => fail(command === "READY" ? "打开超时" : "查询超时"),
        waitMs,
      );
      pending = { token, command, bytes: 0, lines: [], deadline, resolve, reject, timer };
      try {
        child.stdin.write(frame, (error) => {
          if (error) fail("输入写入失败");
        });
      } catch {
        fail("输入写入失败");
      }
    });
  }

  /** @param {number} ms 关闭确认上限。 */
  async function waitClosed(ms) {
    const waitMs = scope ? scope.cleanupRemaining(ms) : ms;
    if (waitMs < 1) return false;
    const deadline = performance.now() + waitMs;
    let timer;
    try {
      const done = await Promise.race([
        completed.then(() => true),
        new Promise((resolve) => {
          timer = setTimeout(() => resolve(false), waitMs);
        }),
      ]);
      return done && (!scope || (performance.now() < deadline && scope.cleanupRemaining(1) > 0));
    } finally {
      clearTimeout(timer);
    }
  }
  function close() {
    closePromise ??= (async () => {
      let success = false;
      try {
        closing = true;
        if (pending) fail("关闭时仍有请求");
        if (scope && scope.cleanupRemaining(1) < 1) fail("统一连接清理预算耗尽");
        if (!failed && !closed) {
          try {
            child.stdin.end("\\q\n");
          } catch {
            fail("关闭输入失败");
          }
        } else terminate();
        if (!(await waitClosed(budget.closeMs))) {
          fail("关闭超时");
          if (!(await waitClosed(budget.closeMs))) throw failure("子进程回收未确认");
        }
        if (failed || exit?.code !== 0 || exit.signal !== null)
          throw failure("子进程正常关闭未确认");
        success = true;
      } finally {
        scope?.finish(success);
      }
    })();
    return closePromise;
  }
  try {
    const remaining = scope ? Math.floor(openDeadline - performance.now()) : budget.openMs;
    await send("", "READY", remaining);
  } catch (error) {
    try {
      await close();
    } catch {
      if (!closed) throw failure("打开失败且子进程回收未确认");
    }
    throw error;
  }
  return Object.freeze({
    /** @param {string} sql 内部事务模块提供的精确固定语句。 */
    query(sql) {
      const command = allowed.get(sql);
      if (!command) return Promise.reject(failure("拒绝非固定语句"));
      return send(sql, command, budget.queryMs);
    },
    close,
  });
}
