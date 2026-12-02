import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, existsSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { enableLocalRuntimeLogins } from "./docker-db-runtime-login.mjs";

const identity = { version: "190000", systemIdentifier: "123456789" };
const storageHash = "a".repeat(64);
const confirm = "--confirm-enable-local-runtime-logins";
const installed = {
  status: "B4_DUAL_INSTALLED_STATE_VERIFIED",
  scadaCatalogMatched: true,
  keycloakOwnerProjectionMatched: true,
  keycloakMaintenanceVerified: true,
  runtimeLoginAllowed: false,
};
const bindingDir = (root) => join(root, ".local", "docker-runtime");

function fixture(t, changes = {}) {
  const root = mkdtempSync(join(tmpdir(), "scada-login-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const events = [];
  const login = [];
  const client = (label) => ({
    connect: async () => {
      events.push(label + ":connect");
    },
    end: async () => {
      events.push(label + ":end");
    },
    query: async (sql) => {
      const command = sql.split(" ")[0];
      events.push(sql);
      if (changes.busy && sql.includes("NOT EXISTS (SELECT 1 FROM pg_catalog.pg_stat_activity")) {
        return { command, rows: [{ ok: false }] };
      }
      if (changes.roleDrift && sql.includes("FROM pg_catalog.pg_authid")) {
        return { command, rows: [{ ok: false }] };
      }
      if (changes.failAlter && sql.startsWith("ALTER ROLE adui_scada_keycloak_runtime")) {
        throw new Error("模拟底层异常");
      }
      return { command, rows: [{ ok: true }] };
    },
  });
  return {
    root,
    events,
    login,
    run: (overrides = {}) =>
      enableLocalRuntimeLogins({
        confirm,
        root,
        identity,
        storageHash,
        managerPassword: "b".repeat(43),
        readInstalledState: async () => changes.installed ?? installed,
        readHostBoundary: async () => ({
          systemIdentifier: identity.systemIdentifier,
          storageHash,
          strictContractVerified: true,
          commentsVerified: true,
        }),
        createManager: () => client("manager"),
        createRuntime: (credential) => {
          login.push(credential);
          return client(credential.role);
        },
        ...overrides,
      }),
  };
}

void test("独立凭据先落盘，仅固定角色登录事务提交后才连接，不输出密码", async (t) => {
  const f = fixture(t);
  const report = await f.run();
  assert.equal(report.status, "LOCAL_RUNTIME_LOGINS_READY");
  assert.equal(report.admissionPassed, false);
  const bindings = ["server-business-database.json", "keycloak-business-database.json"].map(
    (file) => JSON.parse(readFileSync(join(bindingDir(f.root), file), "utf8")),
  );
  assert.notEqual(bindings[0].password, bindings[1].password);
  assert.equal(f.login.length, 2);
  const alters = f.events.filter((sql) => sql.startsWith("ALTER ROLE"));
  assert.equal(alters.length, 2);
  for (let index = 0; index < 2; index++) {
    assert.equal(f.login[index].password, bindings[index].password);
    assert.ok(
      alters[index].startsWith(
        "ALTER ROLE " + f.login[index].role + " LOGIN PASSWORD 'SCRAM-SHA-256$4096:",
      ),
    );
    assert.ok(!alters[index].includes(bindings[index].password));
    assert.ok(!JSON.stringify(report).includes(bindings[index].password));
  }
  assert.ok(f.events.indexOf("COMMIT") < f.events.indexOf("adui_scada_runtime:connect"));
  await assert.rejects(f.run(), /独立秘密文件准备/u);
  assert.equal(f.events.filter((sql) => sql.startsWith("ALTER ROLE")).length, 2);
});

void test("缺少确认或实际目录证据时不生成文件或连接数据库", async (t) => {
  const f = fixture(t, { installed: { ...installed, scadaCatalogMatched: false } });
  await assert.rejects(f.run({ confirm: "" }), /本机运行角色登录准备失败/u);
  await assert.rejects(f.run(), /双库已安装权限核验/u);
  assert.equal(existsSync(bindingDir(f.root)), false);
  assert.deepEqual(f.events, []);
});

void test("第二角色变更失败回滚整个事务并保留凭据，不连接运行角色", async (t) => {
  const f = fixture(t, { failAlter: true });
  await assert.rejects(f.run(), /运行角色事务/u);
  assert.ok(f.events.includes("ROLLBACK"));
  assert.ok(!f.events.includes("COMMIT"));
  assert.deepEqual(f.login, []);
  assert.equal(existsSync(join(bindingDir(f.root), "server-business-database.json")), true);
  assert.equal(existsSync(join(bindingDir(f.root), "keycloak-business-database.json")), true);
});

void test("双库仍有客户端或运行角色状态漂移时不落盘凭据也不修改角色", async (t) => {
  for (const changes of [{ busy: true }, { roleDrift: true }]) {
    const f = fixture(t, changes);
    await assert.rejects(f.run(), /运行角色事务.*已确认回滚/u);
    assert.equal(existsSync(bindingDir(f.root)), false);
    assert.ok(!f.events.some((sql) => sql.startsWith("ALTER ROLE")));
  }
});

void test("明确续作仅复用两个完整匹配的既有凭据，不覆盖原文件", async (t) => {
  const changes = { failAlter: true };
  const f = fixture(t, changes);
  await assert.rejects(f.run(), /运行角色事务.*已确认回滚/u);
  const files = ["server-business-database.json", "keycloak-business-database.json"].map((file) =>
    join(bindingDir(f.root), file),
  );
  const before = files.map((file) => readFileSync(file, "utf8"));
  changes.failAlter = false;
  f.events.length = 0;
  const report = await f.run({ confirm: "--confirm-resume-local-runtime-logins" });
  assert.equal(report.status, "LOCAL_RUNTIME_LOGINS_READY");
  assert.deepEqual(
    files.map((file) => readFileSync(file, "utf8")),
    before,
  );
  assert.deepEqual(
    f.login.map(({ password }) => password),
    before.map((text) => JSON.parse(text).password),
  );
  assert.equal(f.events.filter((sql) => sql.startsWith("ALTER ROLE")).length, 2);
});

void test("续作拒绝残缺凭据、跨集群标记与已启用角色，不补写或覆盖文件", async (t) => {
  const changes = { failAlter: true };
  const f = fixture(t, changes);
  await assert.rejects(f.run(), /运行角色事务/u);
  const first = join(bindingDir(f.root), "server-business-database.json");
  const second = join(bindingDir(f.root), "keycloak-business-database.json");
  const original = readFileSync(second, "utf8");
  const resume = { confirm: "--confirm-resume-local-runtime-logins" };
  changes.failAlter = false;
  f.events.length = 0;
  changes.roleDrift = true;
  await assert.rejects(f.run(resume), /未登录属性核验/u);
  changes.roleDrift = false;
  writeFileSync(second, JSON.stringify({ ...JSON.parse(original), systemIdentifier: "999" }));
  await assert.rejects(f.run(resume), /独立秘密文件准备/u);
  rmSync(second);
  await assert.rejects(f.run(resume), /独立秘密文件准备/u);
  assert.equal(existsSync(first), true);
  assert.equal(existsSync(second), false);
  assert.ok(!f.events.some((sql) => sql.startsWith("ALTER ROLE")));
});
