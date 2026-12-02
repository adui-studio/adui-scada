import assert from "node:assert/strict";
import { test } from "node:test";
import {
  compareLogicalDumps,
  parseRestoreCompareArgs,
  runRestoreComparison,
} from "./docker-db-role-b4-restore-compare.mjs";
import { restoreDifferenceCatalogSql } from "./docker-db-role-b4-restore-difference.mjs";

const head = "a".repeat(40);
const sourceId = "b".repeat(64);
const restoreId = "c".repeat(64);
const hostFingerprint = "d".repeat(64);
const fingerprints = ["1", "2", "3", "4", "5", "6"].map((value) => value.repeat(64));
const names = [
  "isolation-fingerprint",
  "scada-catalog-fingerprint",
  "keycloak-plan-fingerprint",
  "projection-fingerprint",
  "dual-catalog-fingerprint",
  "schema-policy-fingerprint",
];
const args = [
  "--confirm-restore-logical-comparison",
  "--expected-head=" + head,
  "--source-id=" + sourceId,
  "--restore-id=" + restoreId,
  "--host-fingerprint=" + hostFingerprint,
  ...names.map((name, index) => "--" + name + "=" + fingerprints[index]),
];
const stopped = "exited|false|false|false";
const empty = ["t", ...Array.from({ length: 12 }, () => "0")].join("|");
const privateText = "模拟敏感目录正文";

function fixture(options = {}) {
  let running = false;
  let originalCalls = 0;
  let hostCalls = 0;
  let attempts = 0;
  const calls = [];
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
    readHost: (id) => {
      hostCalls++;
      assert.equal(id, restoreId);
      assert.equal(running, false);
      return {
        status: "B4_RESTORE_HOST_METADATA_VERIFIED",
        restoreContainerId: restoreId,
        hostFingerprint,
        databaseWritten: false,
        restoreStopped: true,
      };
    },
    readOriginal: (input) => {
      originalCalls++;
      assert.deepEqual(
        input,
        names.slice(0, 4).map((name, index) => "--" + name + "=" + fingerprints[index]),
      );
      return options.postOriginalFailure && originalCalls === 2
        ? { ...original, isolationFingerprint: "无效" }
        : original;
    },
    wait: async () => {},
    docker: (command) => {
      calls.push(command);
      if (command[0] === "start") {
        assert.deepEqual(command, ["start", restoreId]);
        running = true;
        return restoreId;
      }
      if (command[0] === "stop") {
        assert.deepEqual(command, ["stop", "--timeout", "30", restoreId]);
        if (options.stopFailure) return null;
        running = false;
        return restoreId;
      }
      if (command[0] === "container") {
        if (command[4] === "adui-scada-postgres-1") return options.badSource ? restoreId : sourceId;
        if (command[4] === restoreId)
          return command[3] === "{{.State.Running}}"
            ? String(running)
            : running
              ? "running|true|false|false"
              : stopped;
        return stopped;
      }
      assert.equal(command[0], "exec");
      assert.ok([sourceId, restoreId].includes(command[3]));
      if (command.includes("pg_isready")) return ++attempts === 2 ? "" : null;
      assert.ok(command.includes("env"));
      assert.ok(command.includes("-i"));
      assert.ok(command.some((arg) => arg.includes("default_transaction_read_only=on")));
      const id = command[3];
      if (command.includes("psql")) {
        const sql = command.at(-1);
        assert.ok(sql.startsWith("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;"));
        assert.ok(sql.endsWith(" ROLLBACK;"));
        if (sql.includes("pg_try_advisory_xact_lock")) return empty;
        if (sql.includes("current_database()")) {
          const db = command[command.indexOf("-d") + 1];
          return [
            db,
            "adui_scada",
            "adui_scada",
            "190000",
            "on",
            "on",
            id === sourceId ? "123" : "456",
            "t",
          ].join("|");
        }
        if (sql.includes("prisma_contract.marker")) return "space|hash";
        if (sql.includes(restoreDifferenceCatalogSql)) {
          if (options.catalogFailure) throw new Error(privateText);
          const manager = [
            "adui_scada",
            id === sourceId,
            true,
            true,
            true,
            true,
            true,
            true,
            true,
            -1,
            0,
            0,
            0,
            2,
          ];
          const roles =
            id === sourceId
              ? [manager]
              : [
                  manager,
                  ["postgres", true, true, true, true, true, true, true, true, -1, 0, 0, 0, 3],
                ];
          const owner = id === sourceId ? "adui_scada" : "postgres";
          return JSON.stringify({
            roles,
            controlFunction: { owner, explicitAcl: true, acl: [[owner, owner, "EXECUTE", false]] },
          });
        }
        if (sql.includes("pg_roles")) return "t";
        if (sql.includes("has_function_privilege")) return "t|f|f|f|f";
        assert.fail("出现未知只读 SQL");
      }
      assert.ok(command.includes("--restrict-key=ADuiB4Compare20261130"));
      if (command.includes("pg_dumpall")) assert.ok(command.includes("--no-role-passwords"));
      else assert.ok(command.includes("--schema-only"));
      if (options.dumpFailure) throw new Error(privateText);
      if (options.mismatch && id === restoreId && !command.includes("--dbname=adui_scada_keycloak"))
        return "GRANT " + privateText + ";\n";
      return "-- 目录\nCREATE ROLE example;\n";
    },
  };
  return { deps, calls, state: () => ({ running, originalCalls, hostCalls, attempts }) };
}

void test("只接受明确确认、完整身份和六项指纹且拒绝重复参数", () => {
  assert.equal(parseRestoreCompareArgs(args).get("isolation-fingerprint"), fingerprints[0]);
  for (const invalid of [
    [],
    args.slice(0, -1),
    [...args.slice(0, -1), args[5]],
    args.map((arg) => (arg === "--restore-id=" + restoreId ? "--restore-id=" + sourceId : arg)),
  ]) {
    assert.throws(() => parseRestoreCompareArgs(invalid), /必须|重复|不同/u);
  }
});

void test("原始摘要相同才匹配，行顺序改变仍不通过", () => {
  const first = "CREATE ROLE example;\nGRANT example TO another;\n";
  assert.equal(compareLogicalDumps(first, first).matched, true);
  const reordered = compareLogicalDumps(first, "GRANT example TO another;\nCREATE ROLE example;\n");
  assert.equal(reordered.matched, false);
  assert.equal(reordered.sameLineMultiset, true);
  assert.equal(reordered.firstDifferentLine, 1);
  assert.throws(() => compareLogicalDumps("", first), /导出为空/u);
});

void test("差异分类保留重复行计数且不回显未知目录内容", () => {
  const source =
    "GRANT " + privateText + ";\nGRANT " + privateText + ";\nALTER ROLE example NOLOGIN;\n";
  const result = compareLogicalDumps(
    source,
    "GRANT " + privateText + ";\nALTER ROLE example LOGIN;\n",
  );
  assert.equal(result.matched, false);
  assert.equal(result.sameLineMultiset, false);
  assert.deepEqual(result.differences.grantOrRevoke, { sourceOnly: 1, restoreOnly: 0 });
  assert.deepEqual(result.differences.role, { sourceOnly: 1, restoreOnly: 1 });
  assert.equal(JSON.stringify(result).includes(privateText), false);
});

void test("完整匹配时复核全部指纹并仅启停独立恢复容器", async () => {
  const f = fixture();
  const report = await runRestoreComparison(parseRestoreCompareArgs(args), f.deps);
  assert.equal(report.status, "B4_RESTORE_LOGICAL_COMPARISON_MATCHED");
  assert.equal(report.comparisons.length, 3);
  assert.equal(report.catalogDifferenceEvidence, null);
  assert.equal(
    f.calls.some((command) => command.at(-1)?.includes(restoreDifferenceCatalogSql)),
    false,
  );
  assert.equal(report.originalCatalogUnchanged, true);
  assert.equal(report.hostReverified, true);
  assert.equal(report.restoreStopped, true);
  assert.equal(report.restoreCatalogVerified, false);
  assert.equal(report.rowAuthorizationVerified, false);
  assert.equal(report.admissionPassed, false);
  assert.deepEqual(f.state(), { running: false, originalCalls: 2, hostCalls: 2, attempts: 2 });
});

void test("两类摘要不一致仍完成第三类对照、停机和原库独立复核", async () => {
  const f = fixture({ mismatch: true });
  const report = await runRestoreComparison(parseRestoreCompareArgs(args), f.deps);
  assert.equal(report.status, "B4_RESTORE_LOGICAL_COMPARISON_DIFFERENT");
  assert.deepEqual(
    report.comparisons.map((entry) => entry.matched),
    [false, true, false],
  );
  assert.equal(report.restoreStopped, true);
  assert.equal(report.originalCatalogUnchanged, true);
  assert.equal(report.failures.length, 0);
  assert.equal(report.catalogDifferenceEvidence.roles.restoreOnly[0].role, "postgres");
  assert.equal(report.catalogDifferenceEvidence.controlFunction.ownerMatched, false);
  assert.equal(
    f.calls.filter((command) => command.at(-1)?.includes(restoreDifferenceCatalogSql)).length,
    2,
  );
  assert.equal(JSON.stringify(report).includes(privateText), false);
});

void test("导出失败仍停机和复核原库且第三方错误脱敏", async () => {
  const f = fixture({ dumpFailure: true });
  const report = await runRestoreComparison(parseRestoreCompareArgs(args), f.deps);
  assert.equal(report.status, "B4_RESTORE_LOGICAL_COMPARISON_FAILED");
  assert.equal(report.failures[0].stage, "logicalComparison");
  assert.equal(report.restoreStopped, true);
  assert.equal(report.originalCatalogUnchanged, true);
  assert.equal(JSON.stringify(report).includes(privateText), false);
});

void test("停机失败和原库后置错误分别保留且不掩盖摘要差异", async () => {
  const f = fixture({ mismatch: true, stopFailure: true, postOriginalFailure: true });
  const report = await runRestoreComparison(parseRestoreCompareArgs(args), f.deps);
  assert.equal(report.status, "B4_RESTORE_LOGICAL_COMPARISON_FAILED");
  assert.deepEqual(
    report.failures.map((failure) => failure.stage),
    ["stop", "postHost", "postOriginal"],
  );
  assert.deepEqual(
    report.comparisons.map((entry) => entry.matched),
    [false, true, false],
  );
  assert.equal(report.restoreStopped, false);
  assert.equal(report.originalCatalogUnchanged, false);
  assert.equal(f.state().originalCalls, 2);
});

void test("原容器身份不一致时拒绝启动恢复容器和访问数据库", async () => {
  const f = fixture({ badSource: true });
  const report = await runRestoreComparison(parseRestoreCompareArgs(args), f.deps);
  assert.equal(report.status, "B4_RESTORE_LOGICAL_COMPARISON_FAILED");
  assert.equal(report.failures[0].stage, "original");
  assert.equal(
    f.calls.some((command) => ["start", "exec", "stop"].includes(command[0])),
    false,
  );
  assert.equal(f.state().originalCalls, 0);
});

void test("定向目录查询失败保留原始摘要差异并继续停机与独立复核", async () => {
  const f = fixture({ mismatch: true, catalogFailure: true });
  const report = await runRestoreComparison(parseRestoreCompareArgs(args), f.deps);
  assert.equal(report.status, "B4_RESTORE_LOGICAL_COMPARISON_FAILED");
  assert.deepEqual(
    report.comparisons.map((entry) => entry.matched),
    [false, true, false],
  );
  assert.equal(report.catalogDifferenceEvidence, null);
  assert.equal(report.failures[0].stage, "catalogDifferenceEvidence");
  assert.equal(report.restoreStopped, true);
  assert.equal(report.originalCatalogUnchanged, true);
  assert.equal(JSON.stringify(report).includes(privateText), false);
});

const oldId = "e".repeat(64);
const oldFingerprint = "f".repeat(64);
const expectedDigest = compareLogicalDumps(
  "-- 目录\nCREATE ROLE example;\n",
  "-- 目录\nCREATE ROLE example;\n",
).sourceHash;
const contractArgs = [
  "--confirm-restore-permission-catalog",
  ...args
    .slice(1)
    .map((arg) =>
      arg === "--restore-id=" + restoreId
        ? "--restore-id=" + oldId
        : arg === "--host-fingerprint=" + hostFingerprint
          ? "--host-fingerprint=" + oldFingerprint
          : arg,
    ),
  "--target-id=" + restoreId,
  "--target-host-fingerprint=" + hostFingerprint,
  ...["scada-sha256", "keycloak-sha256", "globals-sha256"].map(
    (name) => "--" + name + "=" + expectedDigest,
  ),
];
function contractFixture(options = {}) {
  const f = fixture(options);
  const originalHost = f.deps.readHost;
  let reviews = 0;
  let oldChecks = 0;
  f.deps.readHost = (id) => {
    if (id !== oldId) return originalHost(id);
    oldChecks++;
    return {
      status: "B4_RESTORE_HOST_METADATA_VERIFIED",
      restoreContainerId: oldId,
      hostFingerprint: options.badOld ? hostFingerprint : oldFingerprint,
      databaseWritten: false,
      restoreStopped: true,
    };
  };
  f.deps.reviewContract = async (context) => {
    reviews++;
    assert.equal(context.sourceId, sourceId);
    assert.equal(context.targetId, restoreId);
    assert.equal(context.sourceCluster, "123");
    assert.equal(context.targetCluster, "456");
    assert.equal(f.state().running, true);
    if (options.reviewFailure) throw new Error(privateText);
    return {
      status: "B4_RESTORED_PERMISSION_CATALOG_MATCHED",
      databaseWritten: false,
      admissionPassed: false,
    };
  };
  return { ...f, stats: () => ({ reviews, oldChecks }) };
}

void test("恢复权限目录明确绑定原库、旧恢复及新目标三个身份", () => {
  assert.equal(parseRestoreCompareArgs(contractArgs).get("target-id"), restoreId);
  assert.throws(() => parseRestoreCompareArgs(contractArgs.slice(0, -1)));
  assert.throws(
    () =>
      parseRestoreCompareArgs(
        contractArgs.map((arg) =>
          arg === "--target-id=" + restoreId ? "--target-id=" + oldId : arg,
        ),
      ),
    /必须不同/u,
  );
});

void test("三摘要及完整权限目录通过后仅停止新目标并复核原旧两侧", async () => {
  const f = contractFixture();
  const report = await runRestoreComparison(parseRestoreCompareArgs(contractArgs), f.deps);
  assert.equal(report.status, "B4_RESTORE_PERMISSION_CATALOG_MATCHED");
  assert.equal(report.restoreCatalogVerified, true);
  assert.equal(report.rowAuthorizationVerified, false);
  assert.equal(report.admissionPassed, false);
  assert.deepEqual(f.stats(), { reviews: 1, oldChecks: 2 });
  assert.equal(report.originalCatalogUnchanged, true);
  assert.equal(report.restoreStopped, true);
  assert.equal(
    f.calls.some((call) => call.includes(oldId)),
    false,
  );
});

void test("原摘要、旧宿主、权限核验或后置复核失败不允许权限通过", async () => {
  for (const options of [
    { mismatch: true },
    { badOld: true },
    { reviewFailure: true },
    { postOriginalFailure: true },
    { wrongDigest: true },
  ]) {
    const f = contractFixture(options);
    const input = options.wrongDigest
      ? contractArgs.map((arg) =>
          arg.startsWith("--scada-sha256=") ? "--scada-sha256=" + oldFingerprint : arg,
        )
      : contractArgs;
    const report = await runRestoreComparison(parseRestoreCompareArgs(input), f.deps);
    assert.equal(report.restoreCatalogVerified, false);
    assert.equal(report.status, "B4_RESTORE_LOGICAL_COMPARISON_FAILED");
    assert.equal(f.stats().reviews, options.reviewFailure || options.postOriginalFailure ? 1 : 0);
    assert.equal(f.state().running, false);
    assert.equal(JSON.stringify(report).includes(privateText), false);
  }
});
