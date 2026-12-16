import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import test from "node:test";
import { buildGatewayTrustPsqlArgs, openGatewayTrustPsql } from "./gateway-trust-db-psql.mjs";

const begin = "BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY";
const select = "SELECT 1 AS value";
const settings = "SET LOCAL search_path = pg_catalog";
/** @type {readonly import("./gateway-trust-db-psql.mjs").Statement[]} 固定测试白名单。 */
const statements = [
  { sql: begin, command: "BEGIN" },
  { sql: settings, command: "SET" },
  { sql: select, command: "SELECT" },
  { sql: "ROLLBACK", command: "ROLLBACK" },
];
// 使用真实 Node 子进程和管道模拟 psql 帧，不启动 Docker 或连接数据库。
const fixture = String.raw`
const readline = require("node:readline");
const mode = process.argv[1];
let last = "";
const input = readline.createInterface({ input: process.stdin });
input.on("line", (line) => {
  if (line === "\\q") {
    if (mode === "hang-close") setInterval(() => {}, 1000);
    else process.exit(0);
    return;
  }
  if (!line.startsWith("\\echo ")) { last = line; return; }
  const [, token, phase] = line.split(" ");
  if (phase === "ready") {
    if (mode === "hang-open") return;
    if (mode === "exit-open") process.exit(2);
    process.stdout.write(token + " ready\n");
    return;
  }
  if (mode === "hang-query") return;
  if (mode === "stderr") { process.stderr.write("模拟敏感密码 secret"); return; }
  if (mode === "huge") { process.stdout.write("x".repeat(4096)); return; }
  if (mode === "encoding") { process.stdout.write(Buffer.from([255, 10])); return; }
  if (mode === "exit-query") process.exit(3);
  if (last.startsWith("SELECT pg_catalog.row_to_json(q)::text FROM (")) {
    let row = JSON.stringify({ value: 1, note: "中文\n多行", ok: true, items: [1, null] });
    if (mode === "invalid-json") row = "{invalid";
    if (mode === "array") row = "[]";
    const output = row + "\n" + token + (mode === "state" ? " 42501 1" : mode === "count" ? " 00000 2" : " 00000 1") + "\n";
    if (mode === "extra") process.stdout.write(output + "unexpected\n");
    else if (mode === "fragment") {
      const bytes = Buffer.from(output);
      const i = bytes.indexOf(Buffer.from("中文")) + 1;
      process.stdout.write(bytes.subarray(0, i));
      setTimeout(() => process.stdout.write(bytes.subarray(i)), 10);
    } else process.stdout.write(output);
  } else {
    const tag = last.split(" ")[0].replace(";", "");
    process.stdout.write((mode === "tag" ? "COMMIT" : tag) + "\n" + token + " 00000 0\n");
  }
});
input.on("close", () => { if (mode !== "hang-close") process.exit(0); });
`;

function childFixture(mode) {
  /** @type {import("node:child_process").ChildProcessWithoutNullStreams | undefined} 本次实际子进程。 */
  let child;
  let closed = false;
  return {
    start: () => {
      child = spawn(process.execPath, ["-e", fixture, mode], {
        stdio: ["pipe", "pipe", "pipe"],
        shell: false,
        windowsHide: true,
      });
      child.once("close", () => {
        closed = true;
      });
      return child;
    },
    isClosed: () => closed,
    stop: () => {
      if (child && !closed) child.kill("SIGKILL");
    },
  };
}
const limits = { openMs: 1000, queryMs: 500, closeMs: 500, maxBytes: 2048 };

void test("真实子进程分片 UTF8 与固定命令标签保持同一会话", async (t) => {
  const f = childFixture("fragment");
  t.after(() => f.stop());
  const connection = await openGatewayTrustPsql(f.start, statements, limits);
  assert.deepEqual(await connection.query(begin), { command: "BEGIN", rows: [] });
  assert.deepEqual(await connection.query(settings), { command: "SET", rows: [] });
  assert.deepEqual(await connection.query(select), {
    command: "SELECT",
    rows: [{ value: 1, note: "中文\n多行", ok: true, items: [1, null] }],
  });
  assert.deepEqual(await connection.query("ROLLBACK"), { command: "ROLLBACK", rows: [] });
  await connection.close();
  await connection.close();
  assert.equal(f.isClosed(), true);
  await assert.rejects(connection.query(select), /连接状态无效/u);
});

void test("固定语句与预算在启动前拒绝非法配置，不执行任意 SQL", async (t) => {
  const f = childFixture("normal");
  t.after(() => f.stop());
  let starts = 0;
  const start = () => {
    starts++;
    return f.start();
  };
  await assert.rejects(openGatewayTrustPsql(start, [], limits), /白名单为空/u);
  await assert.rejects(
    openGatewayTrustPsql(start, [statements[0], statements[0]], limits),
    /白名单无效/u,
  );
  await assert.rejects(
    openGatewayTrustPsql(start, [{ sql: "SELECT 1; DELETE FROM test", command: "SELECT" }], limits),
    /白名单无效/u,
  );
  await assert.rejects(
    openGatewayTrustPsql(start, [{ sql: "SELECT 1\n\\q", command: "SELECT" }], limits),
    /白名单无效/u,
  );
  await assert.rejects(
    openGatewayTrustPsql(start, statements, { ...limits, openMs: 8001 }),
    /预算无效/u,
  );
  assert.equal(starts, 0);
  const connection = await openGatewayTrustPsql(start, statements, limits);
  await assert.rejects(connection.query("SELECT 2"), /拒绝非固定语句/u);
  await assert.rejects(connection.query("COMMIT"), /拒绝非固定语句/u);
  await connection.close();
  assert.equal(f.isClosed(), true);
});

void test("握手超时与提前退出均回收实际子进程", async (t) => {
  for (const mode of ["hang-open", "exit-open"]) {
    const f = childFixture(mode);
    t.after(() => f.stop());
    await assert.rejects(
      openGatewayTrustPsql(f.start, statements, { ...limits, openMs: 200 }),
      /可信采集 psql 传输失败/u,
    );
    assert.equal(f.isClosed(), true);
  }
});

void test("命令标签、SQLSTATE、行数、JSON 形状及额外输出漂移均拒绝", async (t) => {
  for (const mode of ["tag", "state", "count", "invalid-json", "array", "extra"]) {
    const f = childFixture(mode);
    t.after(() => f.stop());
    const connection = await openGatewayTrustPsql(f.start, statements, limits);
    await assert.rejects(connection.query(mode === "tag" ? begin : select), /结果帧核验/u);
    await assert.rejects(connection.close(), /正常关闭未确认/u);
    assert.equal(f.isClosed(), true);
  }
});

void test("查询超时、超限、坏编码、诊断输出及退出均拒绝且不回显敏感内容", async (t) => {
  for (const mode of ["hang-query", "huge", "encoding", "stderr", "exit-query"]) {
    const f = childFixture(mode);
    t.after(() => f.stop());
    const connection = await openGatewayTrustPsql(f.start, statements, { ...limits, queryMs: 200 });
    await assert.rejects(connection.query(select), (error) => {
      assert.ok(error instanceof Error && error.message.startsWith("可信采集 psql 传输失败："));
      assert.ok(!error.message.includes("secret"));
      return true;
    });
    await assert.rejects(connection.close(), /正常关闭未确认/u);
    assert.equal(f.isClosed(), true);
  }
});

void test("并发查询拒绝且关闭超时强制终止不能冒充正常关闭", async (t) => {
  const f = childFixture("hang-close");
  t.after(() => f.stop());
  const connection = await openGatewayTrustPsql(f.start, statements, { ...limits, closeMs: 100 });
  const active = connection.query(select);
  await assert.rejects(connection.query(select), /连接状态无效/u);
  await active;
  await assert.rejects(connection.close(), /正常关闭未确认/u);
  assert.equal(f.isClosed(), true);
});

void test("固定容器内回环连接参数隔离角色、环境与凭据路径", () => {
  const target = {
    database: "adui_scada_gateway_trust_lab",
    owner: "adui_scada_gateway_lab_owner",
    inspector: "adui_scada_gateway_lab_inspector",
  };
  const id = "a".repeat(64);
  for (const role of [target.owner, target.inspector]) {
    const args = buildGatewayTrustPsqlArgs(target, id, role);
    assert.deepEqual(args.slice(0, 7), [
      "exec",
      "--interactive",
      "--user",
      "postgres",
      id,
      "/usr/bin/env",
      "-i",
    ]);
    assert.ok(args.includes("--host=127.0.0.1") && args.includes("--port=5432"));
    assert.ok(args.includes("--username=" + role) && args.includes("--dbname=" + target.database));
    assert.ok(args.includes("PGPASSFILE=/run/adui-scada-gateway-trust/" + role + ".pgpass"));
    assert.ok(args.includes("PGREQUIREAUTH=scram-sha-256"));
    assert.ok(
      args.includes("--no-password") && args.includes("--file=-") && args.includes("--no-psqlrc"),
    );
    assert.ok(
      !args.some(
        (arg) =>
          arg.startsWith("PGPASSWORD=") ||
          arg.includes("://") ||
          arg === "--tty" ||
          arg === "-q" ||
          arg === "--quiet",
      ),
    );
  }
  assert.throws(
    () => buildGatewayTrustPsqlArgs(target, "容器名称", target.owner),
    /固定连接目标无效/u,
  );
  assert.throws(() => buildGatewayTrustPsqlArgs(target, id, "postgres"), /固定连接目标无效/u);
  assert.throws(
    () =>
      buildGatewayTrustPsqlArgs({ ...target, database: "postgresql://secret" }, id, target.owner),
    /固定连接目标无效/u,
  );
});
