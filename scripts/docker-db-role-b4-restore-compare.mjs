import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  compareRestoreDifferenceCatalogs,
  describeDumpDifferenceLines,
  restoreDifferenceCatalogSql,
} from "./docker-db-role-b4-restore-difference.mjs";

const fingerprintNames = [
  "isolation-fingerprint",
  "scada-catalog-fingerprint",
  "keycloak-plan-fingerprint",
  "projection-fingerprint",
  "dual-catalog-fingerprint",
  "schema-policy-fingerprint",
];
const argumentNames = [
  "expected-head",
  "source-id",
  "restore-id",
  "host-fingerprint",
  ...fingerprintNames,
];
const contractConfirm = "--confirm-restore-permission-catalog";
const digestNames = ["scada-sha256", "keycloak-sha256", "globals-sha256"];
const databases = ["adui_scada", "adui_scada_keycloak"];
const tables = [
  "scada_projects",
  "scada_project_grants",
  "scada_project_versions",
  "scada_project_audit",
  "scada_project_release_state",
  "scada_project_release_events",
  "scada_identities",
  "scada_auth_sessions",
  "scada_external_identities",
  "scada_oidc_transactions",
  "scada_tag_history_batches",
  "scada_tag_history_records",
];
const roles = [
  "adui_scada_runtime",
  "adui_scada_keycloak_runtime",
  "adui_scada_lock_owner",
  "adui_scada_project_create_owner",
  "adui_scada_oidc_cleanup_owner",
];
const kinds = ["SCADA", "Keycloak", "Globals"];
const categories = [
  "defaultPrivileges",
  "grantOrRevoke",
  "ownership",
  "role",
  "configuration",
  "comment",
  "other",
];
const stopped = "exited|false|false|false";
const stateFormat = "{{.State.Status}}|{{.State.Running}}|{{.State.Paused}}|{{.State.Restarting}}";

class CompareError extends Error {}

function requireMatch(condition, message) {
  if (!condition) throw new CompareError(message);
}

export function parseRestoreCompareArgs(args) {
  const contract = args[0] === contractConfirm;
  const allowed = contract
    ? [...argumentNames, "target-id", "target-host-fingerprint", ...digestNames]
    : argumentNames;
  requireMatch(
    (args[0] === "--confirm-restore-logical-comparison" || contract) &&
      args.length === allowed.length + 1,
    "必须独立确认恢复库逻辑对照并提供全部实际身份及指纹",
  );
  const values = new Map();
  for (const arg of args.slice(1)) {
    const match = /^--([a-z0-9-]+)=([a-f0-9]+)$/u.exec(arg);
    if (!match) throw new CompareError("恢复库对照参数格式无效");
    const [, name, value] = match;
    requireMatch(
      allowed.includes(name) &&
        !values.has(name) &&
        value.length === (name === "expected-head" ? 40 : 64),
      "恢复库对照参数重复、未知或长度无效",
    );
    values.set(name, value);
  }
  requireMatch(
    new Set([
      values.get("source-id"),
      values.get("restore-id"),
      ...(contract ? [values.get("target-id")] : []),
    ]).size === (contract ? 3 : 2),
    "原库与恢复容器身份必须不同",
  );
  return values;
}

function category(line) {
  const value = line.trimStart();
  if (value.startsWith("ALTER DEFAULT PRIVILEGES ")) return "defaultPrivileges";
  if (/^(GRANT|REVOKE) /u.test(value)) return "grantOrRevoke";
  if (/^ALTER .* OWNER TO /u.test(value)) return "ownership";
  if (/^(CREATE|ALTER|DROP) ROLE /u.test(value)) return "role";
  if (/^(SET |ALTER (DATABASE|SYSTEM) )/u.test(value)) return "configuration";
  if (value.startsWith("--") || value.startsWith("COMMENT ON ")) return "comment";
  return "other";
}

// 仅比较原始文本和行多重集合，分类用于诊断，不是 SQL 语义解析。
export function compareLogicalDumps(source, restore) {
  requireMatch(
    typeof source === "string" && source.trim() && typeof restore === "string" && restore.trim(),
    "逻辑目录导出为空或格式无效",
  );
  const sourceHash = createHash("sha256").update(source).digest("hex");
  const restoreHash = createHash("sha256").update(restore).digest("hex");
  const sourceLines = source.split("\n");
  const restoreLines = restore.split("\n");
  const difference = new Map();
  for (const line of sourceLines) difference.set(line, (difference.get(line) ?? 0) + 1);
  for (const line of restoreLines) difference.set(line, (difference.get(line) ?? 0) - 1);
  const counts = Object.fromEntries(
    categories.map((name) => [name, { sourceOnly: 0, restoreOnly: 0 }]),
  );
  let sourceOnly = 0;
  let restoreOnly = 0;
  for (const [line, count] of difference) {
    if (count > 0) {
      counts[category(line)].sourceOnly += count;
      sourceOnly += count;
    } else if (count < 0) {
      counts[category(line)].restoreOnly -= count;
      restoreOnly -= count;
    }
  }
  const matched = sourceHash === restoreHash;
  const firstDifference = sourceLines.findIndex((line, index) => line !== restoreLines[index]);
  return {
    sourceHash,
    restoreHash,
    matched,
    sourceLineCount: sourceLines.length,
    restoreLineCount: restoreLines.length,
    sourceOnly,
    restoreOnly,
    sameLineMultiset: sourceOnly === 0 && restoreOnly === 0,
    firstDifferentLine: matched
      ? null
      : firstDifference === -1
        ? sourceLines.length + 1
        : firstDifference + 1,
    differences: counts,
    differenceEvidence: describeDumpDifferenceLines(difference),
  };
}

function checked(run, args, message) {
  const value = run(args);
  requireMatch(typeof value === "string", message);
  return value;
}

function checkOriginalReport(report, values) {
  const fields = [
    "isolationFingerprint",
    "scadaCatalogFingerprint",
    "keycloakPlanFingerprint",
    "keycloakCatalogFingerprint",
    "dualCatalogFingerprint",
  ];
  requireMatch(
    report?.status === "B4_DUAL_INSTALLED_STATE_VERIFIED" &&
      fields.every((field, index) => report[field] === values.get(fingerprintNames[index])) &&
      report.keycloakSchemaPolicy?.planFingerprint === values.get(fingerprintNames[5]) &&
      report.independentConnectionsClosed === true &&
      report.databaseWritten === false &&
      report.businessDataWritten === false &&
      report.runtimeLoginAllowed === false &&
      report.admissionPassed === false,
    "原双库六项指纹或维护边界不一致",
  );
}

export async function runRestoreComparison(
  values,
  { docker, git, readHost, readOriginal, wait, reviewContract },
) {
  const sourceId = values.get("source-id");
  const contract = values.has("target-id");
  const restoreId = contract ? values.get("target-id") : values.get("restore-id");
  const report = {
    status: "B4_RESTORE_LOGICAL_COMPARISON_FAILED",
    comparisons: [],
    failures: [],
    catalogDifferenceEvidence: null,
    independentClusterVerified: false,
    emptyBusinessTablesVerified: false,
    storageMarkerMatched: false,
    dedicatedRoleAttributesMatched: false,
    clusterFunctionPermissionsMatched: false,
    originalCatalogUnchanged: false,
    restoreStopped: false,
    hostReverified: false,
    databaseWritten: false,
    businessDataWritten: false,
    restoreCatalogVerified: false,
    permissionCatalog: null,
    rowAuthorizationVerified: false,
    schemaEvolutionVerified: false,
    admissionPassed: false,
    serviceSwitched: false,
  };
  function verifyGit() {
    requireMatch(
      checked(git, ["rev-parse", "HEAD"], "Git 提交读取失败").trim() ===
        values.get("expected-head") &&
        checked(git, ["status", "--porcelain"], "Git 工作区读取失败").trim() === "",
      "Git 提交或工作区不符合验收边界",
    );
  }
  function verifyHost() {
    if (contract) {
      const old = readHost(values.get("restore-id"));
      requireMatch(
        old?.status === "B4_RESTORE_HOST_METADATA_VERIFIED" &&
          old.restoreContainerId === values.get("restore-id") &&
          old.hostFingerprint === values.get("host-fingerprint") &&
          old.restoreStopped === true &&
          old.databaseWritten === false,
        "旧恢复宿主指纹或维护状态不一致",
      );
    }
    const host = readHost(restoreId);
    requireMatch(
      host?.status === "B4_RESTORE_HOST_METADATA_VERIFIED" &&
        host.restoreContainerId === restoreId &&
        host.hostFingerprint ===
          values.get(contract ? "target-host-fingerprint" : "host-fingerprint") &&
        host.databaseWritten === false &&
        host.restoreStopped === true,
      "恢复宿主指纹或维护边界不一致",
    );
  }
  function verifyApps() {
    requireMatch(
      checked(
        docker,
        ["container", "inspect", "--format", "{{.Id}}", "adui-scada-postgres-1"],
        "原容器身份读取失败",
      ).trim() === sourceId,
      "原 PostgreSQL 容器身份不一致",
    );
    for (const name of ["adui-scada-server-1", "adui-scada-keycloak-1"]) {
      requireMatch(
        checked(
          docker,
          ["container", "inspect", "--format", stateFormat, name],
          "原应用状态读取失败",
        ).trim() === stopped,
        "原应用未保持维护停机",
      );
    }
  }
  function pg(id, database, sql) {
    verifyApps();
    return checked(
      docker,
      [
        "exec",
        "--user",
        "postgres",
        id,
        "env",
        "-i",
        "PATH=/usr/local/bin:/usr/bin:/bin",
        "PGCLIENTENCODING=UTF8",
        "PGCONNECT_TIMEOUT=5",
        "PGOPTIONS=-c default_transaction_read_only=on -c statement_timeout=30000 -c lock_timeout=5000",
        "psql",
        "-X",
        "-w",
        "-q",
        "-A",
        "-t",
        "-h",
        "/var/run/postgresql",
        "-p",
        "5432",
        "-U",
        "adui_scada",
        "-d",
        database,
        "-v",
        "ON_ERROR_STOP=1",
        "-c",
        "BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY; " + sql + " ROLLBACK;",
      ],
      "数据库只读查询失败",
    ).trim();
  }
  function empty(id) {
    const columns = tables.map((name) => "(SELECT count(*) FROM public." + name + ")").join(", ");
    requireMatch(
      pg(
        id,
        databases[0],
        "SELECT pg_catalog.pg_try_advisory_xact_lock(839572941652::bigint), " + columns + ";",
      ) === ["t", ...tables.map(() => "0")].join("|"),
      "业务空基线或维护锁不一致",
    );
  }
  function identity(id, database) {
    const fields = pg(
      id,
      database,
      `SELECT concat_ws('|', current_database(), current_user, session_user,
      current_setting('server_version_num'), current_setting('transaction_read_only'), current_setting('default_transaction_read_only'),
      (SELECT system_identifier::text FROM pg_catalog.pg_control_system()), NOT EXISTS (
      SELECT 1 FROM pg_catalog.pg_stat_activity WHERE datname = current_database() AND pid <> pg_catalog.pg_backend_pid()));`,
    ).split("|");
    requireMatch(
      fields.length === 8 &&
        fields.slice(0, 6).join("|") ===
          [database, "adui_scada", "adui_scada", "190000", "on", "on"].join("|") &&
        /^[1-9][0-9]{0,19}$/u.test(fields[6]) &&
        fields[7] === "t",
      "数据库身份、版本、只读模式或会话边界异常",
    );
    return fields[6];
  }
  function dump(id, kind) {
    verifyApps();
    const common = [
      "-w",
      "-h",
      "/var/run/postgresql",
      "-p",
      "5432",
      "-U",
      "adui_scada",
      "--quote-all-identifiers",
      "--restrict-key=ADuiB4Compare20261130",
    ];
    const command =
      kind === "Globals"
        ? [
            "pg_dumpall",
            ...common,
            "--globals-only",
            "--no-role-passwords",
            "--database=adui_scada",
          ]
        : [
            "pg_dump",
            ...common,
            "--schema-only",
            "--create",
            "--lock-wait-timeout=5s",
            "--dbname=" + (kind === "SCADA" ? databases[0] : databases[1]),
          ];
    return checked(
      docker,
      [
        "exec",
        "--user",
        "postgres",
        id,
        "env",
        "-i",
        "PATH=/usr/local/bin:/usr/bin:/bin",
        "LC_ALL=C",
        "PGCLIENTENCODING=UTF8",
        "PGCONNECT_TIMEOUT=5",
        "PGOPTIONS=-c default_transaction_read_only=on -c lock_timeout=5000",
        "timeout",
        "120",
        ...command,
      ],
      "逻辑目录导出失败",
    );
  }
  function original() {
    verifyApps();
    checkOriginalReport(
      readOriginal(
        fingerprintNames.slice(0, 4).map((name) => "--" + name + "=" + values.get(name)),
      ),
      values,
    );
  }
  function recordFailure(stage, error) {
    report.failures.push({
      stage,
      message: error instanceof CompareError ? error.message : "操作失败，内部诊断已脱敏",
    });
  }
  let startAttempted = false;
  let stage = "git";
  try {
    verifyGit();
    stage = "host";
    verifyHost();
    stage = "original";
    original();
    stage = "sourceEmpty";
    empty(sourceId);
    stage = "start";
    startAttempted = true;
    requireMatch(
      checked(docker, ["start", restoreId], "恢复容器启动失败").trim() === restoreId,
      "恢复容器启动回执不一致",
    );
    let ready = false;
    for (let attempt = 0; attempt < 30; attempt++) {
      if (
        typeof docker([
          "exec",
          "--user",
          "postgres",
          restoreId,
          "pg_isready",
          "-q",
          "-h",
          "/var/run/postgresql",
          "-p",
          "5432",
          "-U",
          "adui_scada",
          "-d",
          databases[0],
          "-t",
          "2",
        ]) === "string"
      ) {
        ready = true;
        break;
      }
      await wait(1000);
    }
    requireMatch(ready, "独立恢复数据库未就绪");
    stage = "identity";
    const sourceCluster = identity(sourceId, databases[0]);
    const restoreCluster = identity(restoreId, databases[0]);
    requireMatch(
      sourceCluster !== restoreCluster &&
        identity(sourceId, databases[1]) === sourceCluster &&
        identity(restoreId, databases[1]) === restoreCluster,
      "双库集群身份不独立或不一致",
    );
    report.independentClusterVerified = true;
    empty(restoreId);
    stage = "marker";
    const markerSql =
      "SELECT space::text, core_hash::text FROM prisma_contract.marker ORDER BY space;";
    const marker = pg(sourceId, databases[0], markerSql);
    requireMatch(marker && marker === pg(restoreId, databases[0], markerSql), "原生存储标记不一致");
    report.storageMarkerMatched = true;
    stage = "roles";
    const roleList = roles.map((role) => "'" + role + "'").join(", ");
    const roleSql =
      "SELECT count(*) = 5 AND bool_and(NOT rolcanlogin AND NOT rolsuper AND NOT rolcreatedb AND NOT rolcreaterole AND NOT rolreplication AND NOT rolbypassrls AND NOT rolinherit) FROM pg_catalog.pg_roles WHERE rolname IN (" +
      roleList +
      ");";
    const functionSql =
      "SELECT concat_ws('|', " +
      roles
        .map(
          (role) =>
            "pg_catalog.has_function_privilege('" +
            role +
            "', 'pg_catalog.pg_control_system()', 'EXECUTE')",
        )
        .join(", ") +
      ");";
    for (const id of [sourceId, restoreId])
      requireMatch(pg(id, databases[0], roleSql) === "t", "专用角色安全属性不一致");
    report.dedicatedRoleAttributesMatched = true;
    for (const id of [sourceId, restoreId])
      requireMatch(pg(id, databases[0], functionSql) === "t|f|f|f|f", "集群控制函数权限不一致");
    report.clusterFunctionPermissionsMatched = true;
    stage = "logicalComparison";
    for (const kind of kinds)
      report.comparisons.push({
        category: kind,
        ...compareLogicalDumps(dump(sourceId, kind), dump(restoreId, kind)),
      });
    if (
      report.comparisons.some(
        (entry) => !entry.matched && ["SCADA", "Globals"].includes(entry.category),
      )
    ) {
      stage = "catalogDifferenceEvidence";
      report.catalogDifferenceEvidence = compareRestoreDifferenceCatalogs(
        pg(sourceId, databases[0], restoreDifferenceCatalogSql),
        pg(restoreId, databases[0], restoreDifferenceCatalogSql),
      );
    }
    stage = "restoreEmpty";
    empty(restoreId);
    report.emptyBusinessTablesVerified = true;
    if (contract) {
      stage = "permissionCatalog";
      requireMatch(
        typeof reviewContract === "function" &&
          report.comparisons.every(
            (entry, index) => entry.matched && entry.sourceHash === values.get(digestNames[index]),
          ),
        "恢复权限核验缺少已确认的三类原始摘要",
      );
      report.permissionCatalog = await reviewContract({
        sourceId,
        targetId: restoreId,
        sourceCluster,
        targetCluster: restoreCluster,
        values,
      });
      requireMatch(
        report.permissionCatalog?.status === "B4_RESTORED_PERMISSION_CATALOG_MATCHED" &&
          report.permissionCatalog.databaseWritten === false &&
          report.permissionCatalog.admissionPassed === false,
        "恢复库权限目录契约未通过",
      );
    }
  } catch (error) {
    recordFailure(stage, error);
  }
  if (startAttempted) {
    try {
      const state = checked(
        docker,
        ["container", "inspect", "--format", "{{.State.Running}}", restoreId],
        "恢复容器状态读取失败",
      ).trim();
      requireMatch(state === "true" || state === "false", "恢复容器运行状态无效");
      if (state === "true")
        checked(docker, ["stop", "--timeout", "30", restoreId], "恢复容器停止失败");
      requireMatch(
        checked(
          docker,
          ["container", "inspect", "--format", stateFormat, restoreId],
          "恢复容器停机状态读取失败",
        ).trim() === stopped,
        "恢复实例停机未确认",
      );
      report.restoreStopped = true;
    } catch (error) {
      recordFailure("stop", error);
    }
    try {
      verifyHost();
      report.hostReverified = true;
    } catch (error) {
      recordFailure("postHost", error);
    }
    try {
      original();
      empty(sourceId);
      verifyGit();
      report.originalCatalogUnchanged = true;
    } catch (error) {
      recordFailure("postOriginal", error);
    }
  }
  if (
    report.failures.length === 0 &&
    report.comparisons.length === kinds.length &&
    report.restoreStopped &&
    report.hostReverified &&
    report.originalCatalogUnchanged
  ) {
    if (contract) {
      report.restoreCatalogVerified =
        report.permissionCatalog?.status === "B4_RESTORED_PERMISSION_CATALOG_MATCHED";
      if (report.restoreCatalogVerified) report.status = "B4_RESTORE_PERMISSION_CATALOG_MATCHED";
    } else {
      report.status = report.comparisons.every((entry) => entry.matched)
        ? "B4_RESTORE_LOGICAL_COMPARISON_MATCHED"
        : "B4_RESTORE_LOGICAL_COMPARISON_DIFFERENT";
    }
  }
  return report;
}

async function main() {
  const cliArgs = process.argv.slice(2);
  if (cliArgs[0] === "--contract-entry") {
    requireMatch(cliArgs[1] === contractConfirm, "权限目录入口必须明确确认核验");
    cliArgs.shift();
  }
  const values = parseRestoreCompareArgs(cliArgs);
  const { runRestoreHostCli, readRestoreHost } =
    await import("./docker-db-role-b4-restore-host.mjs");
  const cwd = fileURLToPath(new URL("../", import.meta.url));
  let endpoint;
  function run(command, args, timeout = 10000, input) {
    const result = spawnSync(command, args, {
      cwd,
      shell: false,
      windowsHide: true,
      input,
      stdio: [input === undefined ? "ignore" : "pipe", "pipe", "pipe"],
      timeout,
      maxBuffer: 16 * 1024 * 1024,
    });
    if (result.status !== 0 || result.error || !result.stdout) return null;
    // 严格解码 UTF-8，保持原始换行及字节摘要，不将导出 SQL 写入文件或终端。
    return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(result.stdout);
  }
  const docker = (args, input) => {
    requireMatch(endpoint, "未通过本机 Docker 宿主门禁");
    return run(
      "docker",
      ["--host", endpoint, ...args],
      args.includes("timeout") ? 195000 : 45000,
      input,
    );
  };
  const readHost = (restoreId) =>
    runRestoreHostCli(
      ["--confirm-readonly-restore-host", "--restore-id=" + restoreId],
      process.platform,
      process.env,
      (args) => {
        if (args[0] === "--host") {
          requireMatch(!endpoint || endpoint === args[1], "本机 Docker 端点发生变化");
          endpoint = args[1];
        }
        return run("docker", args);
      },
    );
  const readOriginal = (args) =>
    JSON.parse(
      checked(
        (command) => run(process.execPath, command, 180000),
        [
          "apps/server/prisma8-fresh-install.mjs",
          "--role-b4-status",
          "--phase=dual-installed",
          ...args,
        ],
        "原双库状态入口执行失败",
      ),
    );
  const reviewContract = async (context) => {
    const { RestoreContractError, verifyRestoredCatalogContract } =
      await import("./docker-db-role-b4-restore-contract.mjs");
    const { readKeycloakInstalledPlanCandidate } =
      await import("./docker-db-role-keycloak-plan.mjs");
    const { verifyScadaB4CompletedCatalog } =
      await import("./docker-db-role-b4-permission-review.mjs");
    const { readDockerIsolationDirectory } = await import("./docker-db-role-isolation.mjs");
    const { reviewDockerB4IsolationInventory } =
      await import("./docker-db-role-isolation-plan.mjs");
    const { readDockerBusinessRoleDirectory, verifyDockerRoleObjectIdentity } =
      await import("./docker-db-role-review.mjs");
    const { readDockerOidcPort } = await import("./docker-stack.mjs");
    const { readFileSync } = await import("node:fs");
    const envPath = resolve(cwd, ".env");
    const envText = readFileSync(envPath, "utf8");
    const port = readDockerOidcPort(envText);
    const checkRunning = () => {
      const host = readRestoreHost({ restoreId: context.targetId }, docker, "running");
      requireMatch(
        host.restoreContainerId === context.targetId &&
          host.networkIsolated === true &&
          host.restoreVolumeExclusive === true &&
          host.databaseWritten === false &&
          docker([
            "container",
            "inspect",
            "--format",
            "{{.Id}}",
            "adui-scada-postgres-1",
          ])?.trim() === context.sourceId,
        "恢复权限目录运行宿主边界不一致",
      );
    };
    checkRunning();
    let review;
    try {
      review = await verifyRestoredCatalogContract(
        {
          ...context,
          port,
          execute: (side, database, sql) => {
            requireMatch(
              ["source", "target"].includes(side) && databases.includes(database),
              "权限目录查询目标无效",
            );
            requireMatch(
              docker([
                "container",
                "inspect",
                "--format",
                "{{.Id}}",
                "adui-scada-postgres-1",
              ])?.trim() === context.sourceId &&
                ["adui-scada-server-1", "adui-scada-keycloak-1"].every(
                  (name) =>
                    docker(["container", "inspect", "--format", stateFormat, name])?.trim() ===
                    stopped,
                ),
              "权限目录维护边界变化",
            );
            return checked(
              (args) => docker(args, Buffer.from(sql, "utf8")),
              [
                "exec",
                "-i",
                "--user",
                "postgres",
                side === "source" ? context.sourceId : context.targetId,
                "env",
                "-i",
                "PATH=/usr/local/bin:/usr/bin:/bin",
                "LC_ALL=C",
                "PGCLIENTENCODING=UTF8",
                "PGCONNECT_TIMEOUT=5",
                "PGOPTIONS=-c default_transaction_read_only=on -c statement_timeout=30000 -c lock_timeout=5000",
                "timeout",
                "180",
                "psql",
                "-X",
                "-w",
                "-q",
                "-A",
                "-t",
                "-h",
                "/var/run/postgresql",
                "-p",
                "5432",
                "-U",
                "adui_scada",
                "-d",
                database,
                "-v",
                "ON_ERROR_STOP=1",
                "-f",
                "-",
              ],
              "恢复权限目录只读查询失败",
            );
          },
        },
        {
          readInstalledCandidate: readKeycloakInstalledPlanCandidate,
          verifyIdentity: verifyDockerRoleObjectIdentity,
          readBusinessDirectory: readDockerBusinessRoleDirectory,
          readIsolation: readDockerIsolationDirectory,
          reviewIsolation: reviewDockerB4IsolationInventory,
          verifyCompleted: verifyScadaB4CompletedCatalog,
        },
      );
    } catch (error) {
      throw new CompareError(
        error instanceof RestoreContractError
          ? error.message
          : "恢复权限目录核验未通过，内部诊断已脱敏",
      );
    }
    checkRunning();
    requireMatch(readFileSync(envPath, "utf8") === envText, "权限目录核验期间本机配置变化");
    return review;
  };
  const report = await runRestoreComparison(values, {
    docker,
    git: (args) => run("git", args),
    readHost,
    readOriginal,
    wait: delay,
    reviewContract,
  });
  process.stdout.write(JSON.stringify(report, null, 2) + "\n");
  const expectedStatus = values.has("target-id")
    ? "B4_RESTORE_PERMISSION_CATALOG_MATCHED"
    : "B4_RESTORE_LOGICAL_COMPARISON_MATCHED";
  if (report.status !== expectedStatus) process.exitCode = 1;
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    await main();
  } catch (error) {
    process.stderr.write(
      (error instanceof CompareError ? error.message : "恢复库逻辑对照失败，内部诊断已脱敏") + "\n",
    );
    process.exitCode = 1;
  }
}
