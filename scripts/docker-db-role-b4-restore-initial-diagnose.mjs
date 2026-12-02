import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { isDeepStrictEqual } from "node:util";
import { readRestoreHost, runRestoreHostCli } from "./docker-db-role-b4-restore-host.mjs";

const confirm = "--confirm-readonly-initial-catalog";
const fingerprints = [
  "isolation-fingerprint",
  "scada-catalog-fingerprint",
  "keycloak-plan-fingerprint",
  "projection-fingerprint",
  "dual-catalog-fingerprint",
  "schema-policy-fingerprint",
];
const argsNames = [
  "expected-head",
  "source-id",
  "restore-id",
  "host-fingerprint",
  ...fingerprints,
  "target-id",
  "target-host-fingerprint",
];
const manager = "adui_scada";
const databases = ["postgres", "template0", "template1"];
const fields = [
  "datname",
  "owner",
  "encoding",
  "datlocprovider",
  "datcollate",
  "datctype",
  "datlocale",
  "daticurules",
  "datcollversion",
  "tablespace",
  "datistemplate",
  "datallowconn",
  "datconnlimit",
  "datacl",
];
const roles = new Set([
  manager,
  "adui_scada_runtime",
  "adui_scada_keycloak_runtime",
  "adui_scada_lock_owner",
  "adui_scada_project_create_owner",
  "adui_scada_oidc_cleanup_owner",
]);
const stopped = "exited|false|false|false";
const stateFormat = "{{.State.Status}}|{{.State.Running}}|{{.State.Paused}}|{{.State.Restarting}}";
const hash = (value) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
class DiagnosisError extends Error {}
function requireMatch(condition, message) {
  if (!condition) throw new DiagnosisError(message);
}

export function parseInitialDiagnosisArgs(args) {
  requireMatch(
    args[0] === confirm && args.length === argsNames.length + 1,
    "必须明确确认只读诊断并提供全部实际身份及指纹",
  );
  const values = new Map();
  for (const arg of args.slice(1)) {
    const match = /^--([a-z-]+)=([a-f0-9]+)$/u.exec(arg);
    requireMatch(
      match &&
        argsNames.includes(match[1]) &&
        !values.has(match[1]) &&
        match[2].length === (match[1] === "expected-head" ? 40 : 64),
      "只读诊断参数重复、未知或格式无效",
    );
    values.set(match[1], match[2]);
  }
  requireMatch(
    new Set([values.get("source-id"), values.get("restore-id"), values.get("target-id")]).size ===
      3,
    "原库、旧恢复和新目标必须为三个不同容器",
  );
  return values;
}

function canonicalAcl(entries) {
  return entries.map((entry) => JSON.stringify(entry)).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}
function publicAcl(entries) {
  return entries.map(([grantor, grantee, privilege, grantable]) => ({
    grantor: roles.has(grantor) ? grantor : "OTHER",
    grantee: grantee === null ? "PUBLIC" : roles.has(grantee) ? grantee : "OTHER",
    privilege,
    grantable,
  }));
}
function publicValue(value, field) {
  if (value === null || typeof value === "boolean" || typeof value === "number") return value;
  if (!["datacl", "daticurules"].includes(field) && /^[a-zA-Z0-9_.@-]{1,80}$/u.test(value))
    return value;
  return { redacted: true, sha256: hash(value) };
}
function validRow(row, index) {
  return (
    Array.isArray(row) &&
    row.length === 15 &&
    row[0] === databases[index] &&
    row[1] === manager &&
    row[2] === "UTF8" &&
    row[9] === "pg_default" &&
    [3, 4, 5].every((i) => typeof row[i] === "string" && row[i].length > 0) &&
    [6, 7, 8, 13].every((i) => row[i] === null || typeof row[i] === "string") &&
    typeof row[10] === "boolean" &&
    typeof row[11] === "boolean" &&
    Number.isSafeInteger(row[12]) &&
    row[12] >= -1 &&
    Array.isArray(row[14]) &&
    row[14].length <= 512 &&
    row[14].every(
      (entry) =>
        Array.isArray(entry) &&
        entry.length === 4 &&
        typeof entry[0] === "string" &&
        entry[0].length > 0 &&
        (entry[1] === null || (typeof entry[1] === "string" && entry[1].length > 0)) &&
        ["CONNECT", "CREATE", "TEMPORARY"].includes(entry[2]) &&
        typeof entry[3] === "boolean",
    )
  );
}

// 保留原十四项严格比较；展开默认 ACL 只用于定位，不代表角色继承后的有效权限。
export function compareInitialRows(source, target) {
  for (const rows of [source, target]) {
    requireMatch(
      Array.isArray(rows) && rows.length === 3 && rows.every(validRow),
      "初始三库目录格式或固定身份不一致",
    );
  }
  const differences = [];
  const aclComparison = [];
  for (const [index, database] of databases.entries()) {
    const left = source[index];
    const right = target[index];
    for (const [fieldIndex, field] of fields.entries()) {
      if (!isDeepStrictEqual(left[fieldIndex], right[fieldIndex]))
        differences.push({
          database,
          field,
          source: publicValue(left[fieldIndex], field),
          target: publicValue(right[fieldIndex], field),
        });
    }
    aclComparison.push({
      database,
      sourceExplicit: left[13] !== null,
      targetExplicit: right[13] !== null,
      rawAclMatched: left[13] === right[13],
      defaultExpandedEntriesMatched: isDeepStrictEqual(
        canonicalAcl(left[14]),
        canonicalAcl(right[14]),
      ),
      sourceEntries: publicAcl(left[14]),
      targetEntries: publicAcl(right[14]),
    });
  }
  return { initialCatalogMatched: differences.length === 0, differences, aclComparison };
}

const sql = `SELECT json_build_object(
  'db', current_database(), 'user', current_user, 'sessionUser', session_user,
  'version', current_setting('server_version_num'), 'readOnly', current_setting('transaction_read_only'),
  'defaultReadOnly', current_setting('default_transaction_read_only'),
  'cluster', (SELECT system_identifier::text FROM pg_catalog.pg_control_system()),
  'exclusive', NOT EXISTS (SELECT 1 FROM pg_catalog.pg_stat_activity WHERE backend_type='client backend' AND pid<>pg_catalog.pg_backend_pid()),
  'bootstrap', EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE oid=10 AND rolname='adui_scada' AND rolsuper AND rolcanlogin),
  'roles', (SELECT count(*)::int FROM pg_catalog.pg_roles WHERE left(rolname,3)<>'pg_'),
  'databaseCount', (SELECT count(*)::int FROM pg_catalog.pg_database),
  'tablespaces', (SELECT count(*)::int FROM pg_catalog.pg_tablespace),
  'rows', (SELECT json_agg(json_build_array(d.datname::text,r.rolname::text,
    pg_catalog.pg_encoding_to_char(d.encoding),d.datlocprovider::text,d.datcollate,d.datctype,
    d.datlocale,d.daticurules,d.datcollversion,t.spcname::text,d.datistemplate,d.datallowconn,d.datconnlimit,d.datacl::text,
    COALESCE((SELECT json_agg(json_build_array(COALESCE(g.rolname::text,''),CASE WHEN a.grantee=0 THEN NULL ELSE COALESCE(h.rolname::text,'') END,a.privilege_type,a.is_grantable))
      FROM pg_catalog.aclexplode(COALESCE(d.datacl,pg_catalog.acldefault('d',d.datdba))) a
      LEFT JOIN pg_catalog.pg_roles g ON g.oid=a.grantor
      LEFT JOIN pg_catalog.pg_roles h ON h.oid=a.grantee),'[]'::json)) ORDER BY d.datname::text COLLATE "C")
    FROM pg_catalog.pg_database d JOIN pg_catalog.pg_roles r ON r.oid=d.datdba
    JOIN pg_catalog.pg_tablespace t ON t.oid=d.dattablespace WHERE d.datname IN ('postgres','template0','template1')));`;

export async function runInitialDiagnosis(values, deps) {
  const sourceId = values.get("source-id");
  const oldId = values.get("restore-id");
  const targetId = values.get("target-id");
  const report = {
    status: "B4_INITIAL_CATALOG_DIAGNOSIS_FAILED",
    failures: [],
    differences: null,
    aclComparison: null,
    initialCatalogMatched: null,
    independentClusterVerified: false,
    targetBootstrapIdentityVerified: false,
    newRestoreStopped: false,
    oldRestoreUnchanged: false,
    originalCatalogUnchanged: false,
    databaseWritten: false,
    restoreExecuted: false,
    restoreCatalogVerified: false,
    admissionPassed: false,
    serviceSwitched: false,
  };
  let imageId;
  function read(command) {
    const result = deps.docker(command);
    requireMatch(typeof result === "string", "本机固定 Docker 操作失败");
    return result.trim();
  }
  function verifyGit() {
    requireMatch(
      deps.git(["rev-parse", "HEAD"])?.trim() === values.get("expected-head") &&
        deps.git(["status", "--porcelain"])?.trim() === "",
      "Git 提交或工作区不一致",
    );
  }
  function verifySource() {
    requireMatch(
      read(["container", "inspect", "--format", "{{.Id}}", "adui-scada-postgres-1"]) === sourceId,
      "原 PostgreSQL 完整身份不一致",
    );
    for (const name of ["adui-scada-server-1", "adui-scada-keycloak-1"])
      requireMatch(
        read(["container", "inspect", "--format", stateFormat, name]) === stopped,
        "原应用未保持维护停机",
      );
  }
  function verifyHost(id, fingerprint, state = "exited") {
    const host = deps.readHost(id, state);
    requireMatch(
      host?.status === "B4_RESTORE_HOST_METADATA_VERIFIED" &&
        host.restoreContainerId === id &&
        host.restoreStopped === (state === "exited") &&
        host.databaseWritten === false &&
        /^sha256:[a-f0-9]{64}$/u.test(host.imageId) &&
        (!imageId || imageId === host.imageId) &&
        /^[a-f0-9]{64}$/u.test(host.hostFingerprint) &&
        (state !== "exited" || host.hostFingerprint === fingerprint),
      "恢复宿主身份、指纹或维护状态不一致",
    );
    imageId = host.imageId;
  }
  function verifyOriginal() {
    verifySource();
    const result = deps.readOriginal(
      fingerprints.slice(0, 4).map((name) => "--" + name + "=" + values.get(name)),
    );
    const keys = [
      "isolationFingerprint",
      "scadaCatalogFingerprint",
      "keycloakPlanFingerprint",
      "keycloakCatalogFingerprint",
      "dualCatalogFingerprint",
    ];
    requireMatch(
      result?.status === "B4_DUAL_INSTALLED_STATE_VERIFIED" &&
        keys.every((key, index) => result[key] === values.get(fingerprints[index])) &&
        result.keycloakSchemaPolicy?.planFingerprint === values.get(fingerprints[5]) &&
        result.independentConnectionsClosed === true &&
        result.databaseWritten === false &&
        result.businessDataWritten === false &&
        result.runtimeLoginAllowed === false &&
        result.admissionPassed === false,
      "原双库六指纹或维护边界不一致",
    );
  }
  function query(id) {
    verifySource();
    const isSource = id === sourceId;
    requireMatch(isSource || id === targetId, "只读查询目标不在固定边界内");
    const database = isSource ? "adui_scada" : "postgres";
    const raw = read([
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
      manager,
      "-d",
      database,
      "-v",
      "ON_ERROR_STOP=1",
      "-c",
      "BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY; " + sql + " ROLLBACK;",
    ]);
    const value = JSON.parse(raw);
    requireMatch(
      value.db === database &&
        value.user === manager &&
        value.sessionUser === manager &&
        value.version === "190000" &&
        value.readOnly === "on" &&
        value.defaultReadOnly === "on" &&
        value.exclusive === true &&
        value.bootstrap === true &&
        value.roles === (isSource ? 6 : 1) &&
        value.databaseCount === (isSource ? 5 : 3) &&
        value.tablespaces === 2 &&
        /^[1-9][0-9]{0,19}$/u.test(value.cluster) &&
        Array.isArray(value.rows) &&
        value.rows.length === 3 &&
        value.rows.every(validRow),
      "集群身份、只读事务、初始角色或数据库边界不一致",
    );
    return value;
  }
  function failure(stage, error) {
    report.failures.push({
      stage,
      message: error instanceof DiagnosisError ? error.message : "操作失败，内部诊断已脱敏",
    });
  }
  let source;
  let startAttempted = false;
  let stage = "preflight";
  try {
    requireMatch(
      new Set([sourceId, oldId, targetId]).size === 3 &&
        [sourceId, oldId, targetId].every(
          (id) => typeof id === "string" && /^[a-f0-9]{64}$/u.test(id),
        ),
      "三个容器完整身份无效或重复",
    );
    verifyGit();
    verifyHost(oldId, values.get("host-fingerprint"));
    verifyHost(targetId, values.get("target-host-fingerprint"));
    verifyOriginal();
    stage = "sourceCatalog";
    source = query(sourceId);
    stage = "startTarget";
    verifyHost(targetId, values.get("target-host-fingerprint"));
    verifySource();
    startAttempted = true;
    requireMatch(read(["start", targetId]) === targetId, "新目标启动回执不一致");
    let ready = false;
    for (let attempt = 0; attempt < 30; attempt++) {
      if (
        deps.docker(["exec", targetId, "cat", "/proc/1/comm"])?.trim() === "postgres" &&
        typeof deps.docker([
          "exec",
          "--user",
          "postgres",
          targetId,
          "pg_isready",
          "-q",
          "-h",
          "/var/run/postgresql",
          "-p",
          "5432",
          "-U",
          manager,
          "-d",
          "postgres",
          "-t",
          "2",
        ]) === "string"
      ) {
        ready = true;
        break;
      }
      await deps.wait(1000);
    }
    requireMatch(ready, "新目标 PostgreSQL 未就绪");
    stage = "targetCatalog";
    verifyHost(targetId, values.get("target-host-fingerprint"), "running");
    const target = query(targetId);
    requireMatch(source.cluster !== target.cluster, "新目标与原库集群身份相同");
    report.independentClusterVerified = true;
    report.targetBootstrapIdentityVerified = true;
    Object.assign(report, compareInitialRows(source.rows, target.rows));
  } catch (error) {
    failure(stage, error);
  }
  if (startAttempted) {
    try {
      const running = read(["container", "inspect", "--format", "{{.State.Running}}", targetId]);
      requireMatch(running === "true" || running === "false", "新目标状态未确认");
      if (running === "true")
        requireMatch(
          read(["stop", "--timeout", "30", targetId]) === targetId,
          "新目标停止回执不一致",
        );
      verifyHost(targetId, values.get("target-host-fingerprint"));
      report.newRestoreStopped = true;
    } catch (error) {
      failure("stopTarget", error);
    }
    try {
      verifyHost(oldId, values.get("host-fingerprint"));
      report.oldRestoreUnchanged = true;
    } catch (error) {
      failure("postOld", error);
    }
    try {
      verifyOriginal();
      const after = query(sourceId);
      const compared = compareInitialRows(source.rows, after.rows);
      requireMatch(
        after.cluster === source.cluster &&
          compared.initialCatalogMatched &&
          compared.aclComparison.every((entry) => entry.defaultExpandedEntriesMatched),
        "原库初始三库目录或 ACL 后置复核不一致",
      );
      verifyGit();
      report.originalCatalogUnchanged = true;
    } catch (error) {
      failure("postOriginal", error);
    }
  }
  if (
    report.failures.length === 0 &&
    report.newRestoreStopped &&
    report.oldRestoreUnchanged &&
    report.originalCatalogUnchanged &&
    Array.isArray(report.differences)
  )
    report.status = "B4_INITIAL_CATALOG_DIAGNOSED";
  return report;
}

async function main() {
  const values = parseInitialDiagnosisArgs(process.argv.slice(2));
  const cwd = fileURLToPath(new URL("../", import.meta.url));
  let endpoint;
  function run(command, args, timeout = 45000) {
    const result = spawnSync(command, args, {
      cwd,
      shell: false,
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
      timeout,
      maxBuffer: 4 * 1024 * 1024,
    });
    return result.status === 0 && !result.error && result.stdout
      ? new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(result.stdout)
      : null;
  }
  const docker = (args) => {
    requireMatch(endpoint, "未通过本机 Docker 宿主门禁");
    return run("docker", ["--host", endpoint, ...args]);
  };
  const readHost = (id, state) =>
    state === "exited"
      ? runRestoreHostCli(
          ["--confirm-readonly-restore-host", "--restore-id=" + id],
          process.platform,
          process.env,
          (args) => {
            if (args[0] === "--host") {
              requireMatch(!endpoint || endpoint === args[1], "本机 Docker 端点发生变化");
              endpoint = args[1];
            }
            return run("docker", args);
          },
        )
      : readRestoreHost({ restoreId: id }, docker, state);
  const report = await runInitialDiagnosis(values, {
    docker,
    readHost,
    wait: delay,
    git: (args) => run("git", args),
    readOriginal: (args) => {
      const raw = run(
        process.execPath,
        [
          "apps/server/prisma8-fresh-install.mjs",
          "--role-b4-status",
          "--phase=dual-installed",
          ...args,
        ],
        180000,
      );
      requireMatch(raw, "原双库状态入口失败");
      return JSON.parse(raw);
    },
  });
  process.stdout.write(JSON.stringify(report, null, 2) + "\n");
  if (report.status !== "B4_INITIAL_CATALOG_DIAGNOSED") process.exitCode = 1;
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    await main();
  } catch (error) {
    process.stderr.write(
      (error instanceof DiagnosisError ? error.message : "只读目录诊断失败，内部诊断已脱敏") + "\n",
    );
    process.exitCode = 1;
  }
}
