import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import {
  buildInitArgs,
  parseRestoreRebuildArgs,
  runRestoreRebuild,
} from "./docker-db-role-b4-restore-rebuild.mjs";
import { restoreDifferenceCatalogSql } from "./docker-db-role-b4-restore-difference.mjs";

const head = "a".repeat(40);
const source = "b".repeat(64);
const old = "c".repeat(64);
const target = "d".repeat(64);
const hostHash = "e".repeat(64);
const newHash = "f".repeat(64);
const image = "sha256:" + "9".repeat(64);
const key = "8".repeat(64);
const token = "8".repeat(24);
const name = "adui-scada-b4-bootstrap-" + token;
const volume = name + "-data";
const comparisonKey = "ADuiB4Compare20261130";
const roles = [
  "adui_scada",
  "adui_scada_runtime",
  "adui_scada_keycloak_runtime",
  "adui_scada_lock_owner",
  "adui_scada_project_create_owner",
  "adui_scada_oidc_cleanup_owner",
];
const globals = [
  "-- 固定模拟导出",
  "\\restrict " + comparisonKey,
  ...roles.map((role) => 'CREATE ROLE "' + role + '";'),
  "\\unrestrict " + comparisonKey,
  "",
].join("\n");
const schemas = ["-- SCADA 模拟结构\n", "-- Keycloak 模拟结构\n", globals];
const hash = (value) => createHash("sha256").update(value).digest("hex");
const fingerprints = [
  "isolation-fingerprint",
  "scada-catalog-fingerprint",
  "keycloak-plan-fingerprint",
  "projection-fingerprint",
  "dual-catalog-fingerprint",
  "schema-policy-fingerprint",
];
const fingerprintValues = fingerprints.map((_, index) => String(index + 1).repeat(64));
const args = [
  "--confirm-create-and-restore-same-bootstrap",
  "--expected-head=" + head,
  "--source-id=" + source,
  "--restore-id=" + old,
  "--host-fingerprint=" + hostHash,
  ...fingerprints.map((field, index) => "--" + field + "=" + fingerprintValues[index]),
  ...["scada", "keycloak", "globals"].map(
    (field, index) => "--" + field + "-sha256=" + hash(schemas[index]),
  ),
];
const initialNames = ["postgres", "template0", "template1"];
const allNames = ["adui_scada", "adui_scada_keycloak", ...initialNames];
const row = (db) => [
  db,
  "adui_scada",
  "UTF8",
  "c",
  "C.UTF-8",
  "C.UTF-8",
  null,
  null,
  null,
  "pg_default",
  db.startsWith("template"),
  db !== "template0",
  -1,
  null,
];
const original = {
  status: "B4_DUAL_INSTALLED_STATE_VERIFIED",
  isolationFingerprint: fingerprintValues[0],
  scadaCatalogFingerprint: fingerprintValues[1],
  keycloakPlanFingerprint: fingerprintValues[2],
  keycloakCatalogFingerprint: fingerprintValues[3],
  dualCatalogFingerprint: fingerprintValues[4],
  keycloakSchemaPolicy: { planFingerprint: fingerprintValues[5] },
  independentConnectionsClosed: true,
  databaseWritten: false,
  businessDataWritten: false,
  runtimeLoginAllowed: false,
  admissionPassed: false,
};
const roleCatalog = JSON.stringify({
  roles: roles.map((role, index) => [
    role,
    index === 0,
    index === 0,
    index === 0,
    index === 0,
    index === 0,
    index === 0,
    index === 0,
    index === 0,
    -1,
    0,
    0,
    0,
    index === 0 ? 5 : 0,
  ]),
  controlFunction: {
    owner: "adui_scada",
    explicitAcl: true,
    acl: [
      ["adui_scada", "adui_scada", "EXECUTE", false],
      ["adui_scada", "adui_scada_runtime", "EXECUTE", false],
    ],
  },
});
const empty = ["t", ...Array.from({ length: 12 }, () => "0")].join("|");
const stopped = "exited|false|false|false";
const privateText = "模拟敏感档案正文";

function fixture(options = {}) {
  let state = "absent";
  let writes = 0;
  let originalCalls = 0;
  let oldCalls = 0;
  const calls = [];
  const reply = (value = "") => Buffer.from(value);
  const deps = {
    git: (command) => (command[0] === "rev-parse" ? head : ""),
    randomHex: (size) => "8".repeat(size * 2),
    wait: async () => {},
    readOldHost: (id) => {
      assert.equal(id, old);
      oldCalls++;
      return {
        status: "B4_RESTORE_HOST_METADATA_VERIFIED",
        restoreContainerId: old,
        hostFingerprint: hostHash,
        restoreStopped: true,
        databaseWritten: false,
        imageId: image,
      };
    },
    readTargetHost: (id, phase) => {
      assert.equal(id, target);
      assert.equal(phase, state);
      return {
        status: "B4_RESTORE_HOST_METADATA_VERIFIED",
        restoreContainerId: target,
        hostFingerprint: newHash,
        restoreStopped: phase === "exited",
        databaseWritten: false,
        imageId: options.badTarget ? "错误镜像" : image,
      };
    },
    readOriginal: (input) => {
      originalCalls++;
      assert.deepEqual(
        input,
        fingerprints
          .slice(0, 4)
          .map((field, index) => "--" + field + "=" + fingerprintValues[index]),
      );
      return options.postFailure && originalCalls === 3
        ? { ...original, isolationFingerprint: "错误" }
        : original;
    },
    docker: (command, invocation = {}) => {
      calls.push(command);
      if (command[0] === "container") {
        const format = command[3];
        const id = command[4];
        if (id === "adui-scada-postgres-1") return reply(options.badSource ? old : source);
        if (["adui-scada-server-1", "adui-scada-keycloak-1"].includes(id)) return reply(stopped);
        assert.equal(id, target);
        if (format.includes(".Mounts")) return reply(options.badMount ? "错误卷" : volume);
        if (format.includes(".Labels")) return reply(token);
        if (format === "{{.State.Running}}") return reply(String(state === "running"));
        return reply(state === "exited" ? stopped : "running|true|false|false");
      }
      if (command[0] === "volume") {
        if (command[1] === "ls") return reply(options.collision ? volume : "");
        if (command[1] === "create") {
          assert.equal(command.at(-1), volume);
          return reply(volume);
        }
        assert.equal(command.at(-1), volume);
        return reply(token);
      }
      if (command[0] === "ps") return reply();
      if (command[0] === "create") {
        assert.ok(command.includes("--network") && command.includes("none"));
        assert.ok(command.includes("POSTGRES_USER=adui_scada"));
        assert.ok(command.includes(image));
        assert.ok(command.includes("type=volume,source=" + volume + ",target=/var/lib/postgresql"));
        assert.equal(invocation.env.POSTGRES_PASSWORD, key);
        assert.ok(!command.includes(key));
        state = "created";
        return reply(target);
      }
      if (command[0] === "start") {
        assert.deepEqual(command, ["start", target]);
        state = "running";
        return reply(target);
      }
      if (command[0] === "stop") {
        assert.deepEqual(command, ["stop", "--timeout", "30", target]);
        state = "exited";
        return reply(target);
      }
      assert.equal(command[0], "exec");
      if (command.includes("/proc/1/comm")) return reply("postgres");
      if (command.includes("pg_isready")) return reply();
      const id = command[command.indexOf("--user") + 2];
      assert.ok(id === source || id === target);
      assert.ok(command.includes("env") && command.includes("-i"));
      if (invocation.input !== undefined) {
        assert.equal(id, target);
        assert.equal(state, "running");
        assert.ok(Buffer.isBuffer(invocation.input));
        assert.ok(!command.some((entry) => entry.includes("default_transaction_read_only=on")));
        writes++;
        if (command.includes("pg_restore")) {
          assert.ok(command.includes("--create") && command.includes("--exit-on-error"));
          assert.equal(invocation.input.subarray(0, 5).toString(), "PGDMP");
        } else {
          assert.ok(command.includes("ON_ERROR_STOP=1"));
          const sql = invocation.input.toString();
          assert.ok(!sql.includes('CREATE ROLE "adui_scada";'));
          assert.ok(sql.includes("\\restrict " + key));
        }
        if (options.restoreFailure && writes === 2) throw new Error(privateText);
        return reply();
      }
      assert.ok(command.some((entry) => entry.includes("default_transaction_read_only=on")));
      if (command.includes("psql")) {
        const sql = command.at(-1);
        assert.ok(sql.startsWith("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;"));
        assert.ok(sql.endsWith(" ROLLBACK;"));
        if (sql.includes("pg_try_advisory_xact_lock")) return reply(empty);
        if (sql.includes("current_database()")) {
          const db = command[command.indexOf("-d") + 1];
          return reply(
            [
              db,
              "adui_scada",
              "adui_scada",
              "190000",
              "on",
              "on",
              id === source || options.sameCluster ? "123" : "456",
              "t",
            ].join("|"),
          );
        }
        if (sql.includes("prisma_contract.marker")) return reply("space|hash");
        if (sql.includes(restoreDifferenceCatalogSql)) return reply(roleCatalog);
        if (sql.includes("'databases'")) {
          const fresh = id === target && writes === 0;
          return reply(
            JSON.stringify({
              databases: (fresh ? initialNames : allNames).map(row),
              tablespaces: 2,
              bootstrap: !fresh || !options.badBootstrap,
              roleCount: fresh ? 1 : 6,
            }),
          );
        }
        assert.fail("未知只读查询");
      }
      if (command.includes("--format=custom")) return reply("PGDMP" + privateText);
      const index = command.includes("pg_dumpall")
        ? 2
        : command.includes("--dbname=adui_scada_keycloak")
          ? 1
          : 0;
      let content = schemas[index];
      if (index === 2) {
        assert.ok(command.includes("--no-role-passwords"));
        const restrict = command.find((entry) => entry.startsWith("--restrict-key="));
        content = content.replaceAll(comparisonKey, restrict.slice("--restrict-key=".length));
      }
      if (
        ((options.sourceDrift && id === source) || (options.targetDrift && id === target)) &&
        index === 0
      )
        content += privateText;
      return reply(content);
    },
  };
  return { deps, calls, stats: () => ({ state, writes, originalCalls, oldCalls }) };
}
const run = (f) => runRestoreRebuild(parseRestoreRebuildArgs(args), f.deps);

void test("新恢复必须明确确认且原库、旧实例和全部摘要独立绑定", () => {
  assert.equal(parseRestoreRebuildArgs(args).get("source-id"), source);
  for (const invalid of [
    [],
    args.slice(0, -1),
    [...args.slice(0, -1), args[1]],
    args.map((arg) => (arg === "--restore-id=" + old ? "--restore-id=" + source : arg)),
  ]) {
    assert.throws(() => parseRestoreRebuildArgs(invalid));
  }
});

void test("初始化参数按原模板读取且拒绝定制规则、非法 locale 与不一致模板", () => {
  assert.match(
    buildInitArgs(initialNames.map(row)),
    /--locale-provider=libc --lc-collate=C.UTF-8 --lc-ctype=C.UTF-8/u,
  );
  for (const change of [
    (rows) => {
      rows[0][4] = "其他";
    },
    (rows) => {
      for (const entry of rows) entry[4] = "C;不允许";
    },
    (rows) => {
      for (const entry of rows) entry[7] = "定制规则";
    },
  ]) {
    const rows = initialNames.map(row);
    change(rows);
    assert.throws(() => buildInitArgs(rows));
  }
});

void test("原库全部导出先核验，再仅向新容器恢复并完成独立后置复核", async () => {
  const f = fixture();
  const report = await run(f);
  assert.equal(report.status, "B4_SAME_BOOTSTRAP_RESTORE_LOGICAL_MATCHED");
  assert.deepEqual(report.restoreStepsCompleted, ["Globals", "SCADA", "Keycloak"]);
  assert.ok(report.comparisons.every((entry) => entry.matched));
  assert.equal(report.targetRoleCatalogMatched, true);
  assert.equal(report.targetDatabaseCatalogMatched, true);
  assert.equal(report.newRestoreStopped, true);
  assert.equal(report.oldRestoreUnchanged, true);
  assert.equal(report.originalCatalogUnchanged, true);
  assert.equal(report.restoreCatalogVerified, false);
  assert.equal(report.sourceDatabaseWritten, false);
  assert.equal(f.stats().writes, 3);
  assert.deepEqual(
    report.sourceArchives.map((entry) => entry.category),
    ["Globals", "SCADA", "Keycloak"],
  );
  assert.ok(
    report.sourceArchives.every(
      (entry) => entry.bytes > 0 && /^[a-f0-9]{64}$/u.test(entry.sourceSha256),
    ),
  );
  assert.equal(f.stats().state, "exited");
  const create = f.calls.findIndex((call) => call[0] === "volume" && call[1] === "create");
  assert.equal(
    f.calls.slice(0, create).filter((call) => call.includes("--format=custom")).length,
    2,
  );
  assert.equal(JSON.stringify(report).includes(privateText), false);
  assert.equal(JSON.stringify(report).includes(key), false);
});

void test("原库身份错误或目录摘要漂移不得创建任何新资源", async () => {
  for (const options of [{ badSource: true }, { sourceDrift: true }]) {
    const f = fixture(options);
    const report = await run(f);
    assert.equal(report.status, "B4_SAME_BOOTSTRAP_RESTORE_FAILED");
    assert.equal(
      f.calls.some(
        (call) => call[0] === "create" || (call[0] === "volume" && call[1] === "create"),
      ),
      false,
    );
    assert.equal(f.stats().writes, 0);
  }
});

void test("名称冲突、目标镜像或卷不一致时拒绝启动新容器", async () => {
  for (const options of [{ collision: true }, { badTarget: true }, { badMount: true }]) {
    const f = fixture(options);
    const report = await run(f);
    assert.equal(report.status, "B4_SAME_BOOTSTRAP_RESTORE_FAILED");
    assert.equal(
      f.calls.some((call) => call[0] === "start"),
      false,
    );
    assert.equal(f.stats().writes, 0);
  }
});

void test("目标集群身份相同或初始化角色错误时停止新实例且不执行恢复", async () => {
  for (const options of [{ sameCluster: true }, { badBootstrap: true }]) {
    const f = fixture(options);
    const report = await run(f);
    assert.equal(report.status, "B4_SAME_BOOTSTRAP_RESTORE_FAILED");
    assert.equal(report.targetBootstrapVerified, false);
    assert.equal(report.newRestoreStopped, true);
    assert.equal(report.originalCatalogUnchanged, true);
    assert.equal(f.stats().writes, 0);
  }
});

void test("部分恢复失败时不继续写入，保留阶段并独立停机和复核原库", async () => {
  const f = fixture({ restoreFailure: true });
  const report = await run(f);
  assert.equal(report.status, "B4_SAME_BOOTSTRAP_RESTORE_FAILED");
  assert.deepEqual(report.restoreStepsCompleted, ["Globals"]);
  assert.equal(report.failures[0].stage, "restoreSCADA");
  assert.equal(report.newRestoreStopped, true);
  assert.equal(report.originalCatalogUnchanged, true);
  assert.equal(f.stats().writes, 2);
  assert.equal(JSON.stringify(report).includes(privateText), false);
});

void test("目标摘要差异和原库后置错误分别保留，禁止成功状态", async () => {
  const f = fixture({ targetDrift: true, postFailure: true });
  const report = await run(f);
  assert.equal(report.status, "B4_SAME_BOOTSTRAP_RESTORE_FAILED");
  assert.deepEqual(
    report.comparisons.map((entry) => entry.matched),
    [false, true, true],
  );
  assert.deepEqual(
    report.failures.map((failure) => failure.stage),
    ["targetVerification", "postOriginal"],
  );
  assert.equal(report.newRestoreStopped, true);
  assert.equal(report.originalCatalogUnchanged, false);
  assert.equal(report.oldRestoreUnchanged, true);
});
