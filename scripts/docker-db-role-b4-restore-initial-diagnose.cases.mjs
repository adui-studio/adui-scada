import assert from "node:assert/strict";
import { test } from "node:test";
import {
  compareInitialRows,
  parseInitialDiagnosisArgs,
  runInitialDiagnosis,
} from "./docker-db-role-b4-restore-initial-diagnose.mjs";

const head = "a".repeat(40);
const sourceId = "b".repeat(64);
const oldId = "c".repeat(64);
const targetId = "d".repeat(64);
const oldHash = "e".repeat(64);
const targetHash = "f".repeat(64);
const names = [
  "isolation-fingerprint",
  "scada-catalog-fingerprint",
  "keycloak-plan-fingerprint",
  "projection-fingerprint",
  "dual-catalog-fingerprint",
  "schema-policy-fingerprint",
];
const fingerprints = names.map((_, index) => String(index + 1).repeat(64));
const args = [
  "--confirm-readonly-initial-catalog",
  "--expected-head=" + head,
  "--source-id=" + sourceId,
  "--restore-id=" + oldId,
  "--host-fingerprint=" + oldHash,
  ...names.map((name, index) => "--" + name + "=" + fingerprints[index]),
  "--target-id=" + targetId,
  "--target-host-fingerprint=" + targetHash,
];
const stopped = "exited|false|false|false";
const secret = "private_role_name";
function rows() {
  return ["postgres", "template0", "template1"].map((db) => [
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
    [
      ["adui_scada", "adui_scada", "CONNECT", false],
      ["adui_scada", null, "CONNECT", false],
    ],
  ]);
}
function fixture(options = {}) {
  let running = false;
  let originalCalls = 0;
  let sourceReads = 0;
  const calls = [];
  const sourceRows = rows();
  const targetRows = rows();
  targetRows[0][13] = "{private_role_name=c/adui_scada}";
  targetRows[0][14].push(["adui_scada", secret, "CONNECT", false]);
  const original = {
    status: "B4_DUAL_INSTALLED_STATE_VERIFIED",
    isolationFingerprint: fingerprints[0],
    scadaCatalogFingerprint: fingerprints[1],
    keycloakPlanFingerprint: fingerprints[2],
    keycloakCatalogFingerprint: fingerprints[3],
    dualCatalogFingerprint: fingerprints[4],
    keycloakSchemaPolicy: { planFingerprint: fingerprints[5] },
    independentConnectionsClosed: true,
    databaseWritten: false,
    businessDataWritten: false,
    runtimeLoginAllowed: false,
    admissionPassed: false,
  };
  const deps = {
    git: (command) => (command[0] === "rev-parse" ? head : ""),
    wait: async () => {},
    readHost: (id, phase) => {
      assert.ok([oldId, targetId].includes(id));
      assert.equal(phase, id === targetId && running ? "running" : "exited");
      return {
        status: "B4_RESTORE_HOST_METADATA_VERIFIED",
        restoreContainerId: id,
        restoreStopped: phase === "exited",
        hostFingerprint: id === oldId ? oldHash : options.badHost ? oldHash : targetHash,
        imageId: "sha256:" + "9".repeat(64),
        databaseWritten: false,
      };
    },
    readOriginal: (command) => {
      originalCalls++;
      assert.deepEqual(
        command,
        names.slice(0, 4).map((name, index) => "--" + name + "=" + fingerprints[index]),
      );
      return options.postFailure && originalCalls === 2
        ? { ...original, isolationFingerprint: "错误" }
        : original;
    },
    docker: (command) => {
      calls.push(command);
      if (command[0] === "container") {
        if (command[4] === "adui-scada-postgres-1") return options.badSource ? oldId : sourceId;
        if (command[4] === targetId) return String(running);
        assert.ok(["adui-scada-server-1", "adui-scada-keycloak-1"].includes(command[4]));
        return stopped;
      }
      if (command[0] === "start") {
        assert.deepEqual(command, ["start", targetId]);
        running = true;
        return targetId;
      }
      if (command[0] === "stop") {
        assert.deepEqual(command, ["stop", "--timeout", "30", targetId]);
        if (options.stopFailure) return null;
        running = false;
        return targetId;
      }
      assert.equal(command[0], "exec");
      if (command[1] === targetId) {
        assert.deepEqual(command, ["exec", targetId, "cat", "/proc/1/comm"]);
        return "postgres";
      }
      if (command.includes("pg_isready")) {
        assert.equal(command[3], targetId);
        return "";
      }
      assert.ok(command.includes("psql"));
      const isSource = command[3] === sourceId;
      assert.ok(isSource || command[3] === targetId);
      assert.ok(command.some((arg) => arg.includes("default_transaction_read_only=on")));
      assert.ok(
        command
          .at(-1)
          .startsWith("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY; SELECT json_build_object("),
      );
      assert.ok(command.at(-1).endsWith(" ROLLBACK;"));
      if (!isSource && options.queryFailure) throw new Error(secret);
      if (isSource && ++sourceReads === 2 && options.drift) sourceRows[0][12] = 5;
      return JSON.stringify({
        db: isSource ? "adui_scada" : "postgres",
        user: "adui_scada",
        sessionUser: "adui_scada",
        version: "190000",
        readOnly: "on",
        defaultReadOnly: "on",
        exclusive: true,
        bootstrap: true,
        cluster: isSource || options.sameCluster ? "123" : "456",
        roles: isSource ? 6 : 1,
        databaseCount: isSource ? 5 : 3,
        tablespaces: 2,
        rows: isSource ? sourceRows : targetRows,
      });
    },
  };
  return { deps, calls, state: () => ({ running, originalCalls, sourceReads }) };
}

void test("只读入口拒绝重复身份、缺失指纹和写入确认参数", () => {
  assert.equal(parseInitialDiagnosisArgs(args).get("target-id"), targetId);
  for (const input of [
    args.slice(0, -1),
    ["--confirm-create-and-restore-same-bootstrap", ...args.slice(1)],
    args.map((arg) => (arg === "--target-id=" + targetId ? "--target-id=" + oldId : arg)),
    [...args.slice(0, -1), args[5]],
  ])
    assert.throws(() => parseInitialDiagnosisArgs(input), /确认|重复|不同/u);
});

void test("逐字段保留严格差异，默认 ACL 展开一致也不认定原始目录一致", () => {
  const source = rows();
  const target = rows();
  target[0][13] = "{adui_scada=c/adui_scada,=c/adui_scada}";
  target[0][14].reverse();
  target[2][8] = "2.36";
  const result = compareInitialRows(source, target);
  assert.equal(result.initialCatalogMatched, false);
  assert.deepEqual(
    result.differences.map((entry) => [entry.database, entry.field]),
    [
      ["postgres", "datacl"],
      ["template1", "datcollversion"],
    ],
  );
  assert.equal(result.aclComparison[0].defaultExpandedEntriesMatched, true);
  assert.equal(result.aclComparison[0].rawAclMatched, false);
  assert.equal(result.differences[0].target.redacted, true);
});

void test("授权来源、授权选项、未知角色名称按真实条目比较且脱敏", () => {
  const source = rows();
  const target = rows();
  source[0][14][0][0] = secret;
  target[0][14][0][0] = secret + "_other";
  target[0][14][0][3] = true;
  const result = compareInitialRows(source, target);
  assert.equal(result.aclComparison[0].defaultExpandedEntriesMatched, false);
  assert.equal(result.aclComparison[0].targetEntries[0].grantor, "OTHER");
  assert.equal(result.aclComparison[0].targetEntries[0].grantable, true);
  assert.doesNotMatch(JSON.stringify(result), /private_role_name/u);
  const malformed = rows();
  malformed[0][14][0][0] = "";
  assert.throws(() => compareInitialRows(rows(), malformed), /目录格式/u);
});

void test("成功诊断差异只启停指定目标并独立复核原库，绝不恢复或创建资源", async () => {
  const f = fixture();
  const report = await runInitialDiagnosis(parseInitialDiagnosisArgs(args), f.deps);
  assert.equal(report.status, "B4_INITIAL_CATALOG_DIAGNOSED");
  assert.equal(report.initialCatalogMatched, false);
  assert.equal(report.newRestoreStopped, true);
  assert.equal(report.oldRestoreUnchanged, true);
  assert.equal(report.originalCatalogUnchanged, true);
  assert.equal(report.targetBootstrapIdentityVerified, true);
  assert.equal(report.databaseWritten, false);
  assert.equal(report.restoreExecuted, false);
  assert.equal(report.admissionPassed, false);
  assert.deepEqual(
    f.calls.filter((command) => ["start", "stop"].includes(command[0])),
    [
      ["start", targetId],
      ["stop", "--timeout", "30", targetId],
    ],
  );
  assert.equal(
    f.calls.some(
      (command) =>
        ["volume", "create", "run", "rm"].includes(command[0]) || command.includes("pg_restore"),
    ),
    false,
  );
  assert.deepEqual(f.state(), { running: false, originalCalls: 2, sourceReads: 2 });
  assert.doesNotMatch(JSON.stringify(report), /private_role_name/u);
});

void test("宿主指纹或原容器身份错误时拒绝启动目标", async () => {
  for (const options of [{ badHost: true }, { badSource: true }]) {
    const f = fixture(options);
    const report = await runInitialDiagnosis(parseInitialDiagnosisArgs(args), f.deps);
    assert.equal(report.status, "B4_INITIAL_CATALOG_DIAGNOSIS_FAILED");
    assert.equal(
      f.calls.some((command) => ["start", "exec", "stop"].includes(command[0])),
      false,
    );
  }
});

void test("查询失败或集群身份相同仍独立停机和复核，第三方错误脱敏", async () => {
  for (const options of [{ queryFailure: true }, { sameCluster: true }]) {
    const f = fixture(options);
    const report = await runInitialDiagnosis(parseInitialDiagnosisArgs(args), f.deps);
    assert.equal(report.status, "B4_INITIAL_CATALOG_DIAGNOSIS_FAILED");
    assert.equal(report.failures[0].stage, "targetCatalog");
    assert.equal(report.newRestoreStopped, true);
    assert.equal(report.originalCatalogUnchanged, true);
    assert.doesNotMatch(JSON.stringify(report), /private_role_name/u);
  }
});

void test("停机失败及原库后置漂移保留各自失败，不掩盖已采集差异", async () => {
  const f = fixture({ stopFailure: true, postFailure: true });
  const report = await runInitialDiagnosis(parseInitialDiagnosisArgs(args), f.deps);
  assert.equal(report.status, "B4_INITIAL_CATALOG_DIAGNOSIS_FAILED");
  assert.deepEqual(
    report.failures.map((entry) => entry.stage),
    ["stopTarget", "postOriginal"],
  );
  assert.equal(report.initialCatalogMatched, false);
  assert.equal(report.newRestoreStopped, false);
  assert.equal(report.originalCatalogUnchanged, false);
  const drift = fixture({ drift: true });
  const driftReport = await runInitialDiagnosis(parseInitialDiagnosisArgs(args), drift.deps);
  assert.equal(driftReport.failures[0].stage, "postOriginal");
  assert.equal(driftReport.newRestoreStopped, true);
});
