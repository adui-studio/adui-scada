import { spawnSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { isDeepStrictEqual } from "node:util";
import { prepareSameBootstrapGlobals } from "./docker-db-role-b4-restore-bootstrap.mjs";
import {
  compareRestoreDifferenceCatalogs,
  restoreDifferenceCatalogSql,
} from "./docker-db-role-b4-restore-difference.mjs";

import { buildInitialAclRepair } from "./docker-db-role-b4-restore-initial-acl.mjs";

const confirm = "--confirm-create-and-restore-same-bootstrap";
const resumeConfirm = "--confirm-resume-same-bootstrap";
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
  "scada-sha256",
  "keycloak-sha256",
  "globals-sha256",
];
const databases = ["adui_scada", "adui_scada_keycloak"];
const initialDatabases = ["postgres", "template0", "template1"];
const allDatabases = [...databases, ...initialDatabases];
const kinds = ["SCADA", "Keycloak", "Globals"];
const digestNames = ["scada-sha256", "keycloak-sha256", "globals-sha256"];
const hexId = /^[a-f0-9]{64}$/u;
const comparisonKey = "ADuiB4Compare20261130";
const manager = "adui_scada";
const maxBuffer = 64 * 1024 * 1024;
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
const markerSql = "SELECT space::text, core_hash::text FROM prisma_contract.marker ORDER BY space;";
const emptySql =
  "SELECT pg_catalog.pg_try_advisory_xact_lock(839572941652::bigint), " +
  tables.map((table) => "(SELECT count(*) FROM public." + table + ")").join(", ") +
  ";";
const identitySql = `SELECT concat_ws('|', current_database(), current_user, session_user,
  current_setting('server_version_num'), current_setting('transaction_read_only'),
  current_setting('default_transaction_read_only'),
  (SELECT system_identifier::text FROM pg_catalog.pg_control_system()), NOT EXISTS (
  SELECT 1 FROM pg_catalog.pg_stat_activity WHERE backend_type = 'client backend' AND pid <> pg_catalog.pg_backend_pid()));`;
const metadataSql = `SELECT json_build_object(
  'databases', (SELECT json_agg(json_build_array(d.datname::text, r.rolname::text,
    pg_catalog.pg_encoding_to_char(d.encoding), d.datlocprovider::text, d.datcollate, d.datctype,
    d.datlocale, d.daticurules, d.datcollversion, t.spcname::text, d.datistemplate,
    d.datallowconn, d.datconnlimit, d.datacl::text) ORDER BY d.datname::text COLLATE "C")
    FROM pg_catalog.pg_database d JOIN pg_catalog.pg_roles r ON r.oid = d.datdba
    JOIN pg_catalog.pg_tablespace t ON t.oid = d.dattablespace),
  'tablespaces', (SELECT count(*)::int FROM pg_catalog.pg_tablespace),
  'bootstrap', EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE oid = 10 AND rolname = 'adui_scada' AND rolsuper AND rolcanlogin),
  'roleCount', (SELECT count(*)::int FROM pg_catalog.pg_roles WHERE left(rolname, 3) <> 'pg_'));`;

class RestoreError extends Error {}
function requireMatch(condition, message) {
  if (!condition) throw new RestoreError(message);
}
const digest = (value) => createHash("sha256").update(value).digest("hex");
const decode = (value) => new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(value);

export function parseRestoreRebuildArgs(args) {
  const resume = args[0] === resumeConfirm;
  const allowed = resume ? [...argsNames, "target-id", "target-host-fingerprint"] : argsNames;
  requireMatch(
    (args[0] === confirm || resume) && args.length === allowed.length + 1,
    "必须明确确认新隔离恢复或续作及全部身份、指纹和摘要",
  );
  const values = new Map();
  for (const arg of args.slice(1)) {
    const match = /^--([a-z-0-9]+)=([a-f0-9]+)$/u.exec(arg);
    requireMatch(
      match &&
        allowed.includes(match[1]) &&
        !values.has(match[1]) &&
        match[2].length === (match[1] === "expected-head" ? 40 : 64),
      "恢复重建参数未知、重复或格式无效",
    );
    values.set(match[1], match[2]);
  }
  requireMatch(
    new Set([
      values.get("source-id"),
      values.get("restore-id"),
      ...(resume ? [values.get("target-id")] : []),
    ]).size === (resume ? 3 : 2),
    "原库、旧恢复和新目标身份必须不同",
  );
  return values;
}

function catalogMetadata(text, names, roleCount) {
  const value = JSON.parse(text);
  requireMatch(
    value.bootstrap === true &&
      value.tablespaces === 2 &&
      value.roleCount === roleCount &&
      Array.isArray(value.databases) &&
      value.databases.length === names.length &&
      value.databases.every(
        (row, index) =>
          Array.isArray(row) &&
          row.length === 14 &&
          row[0] === names[index] &&
          row[1] === manager &&
          row[2] === "UTF8" &&
          row[9] === "pg_default",
      ),
    "数据库初始化身份、数据库集合、编码或表空间不符合固定边界",
  );
  return value.databases;
}

// 只允许可安全传入官方镜像初始化参数的简单 locale；定制规则必须另行审阅。
export function buildInitArgs(rows) {
  const template = rows.find((row) => row[0] === "template1");
  requireMatch(
    template &&
      initialDatabases.every((name) => {
        const row = rows.find((entry) => entry[0] === name);
        return row && isDeepStrictEqual(row.slice(2, 8), template.slice(2, 8));
      }),
    "初始数据库 locale 属性不一致",
  );
  const [, , encoding, provider, collate, ctype, locale, rules] = template;
  const validLocale = (value) =>
    typeof value === "string" && /^[a-zA-Z0-9][a-zA-Z0-9_.@-]{0,63}$/u.test(value);
  requireMatch(
    encoding === "UTF8" && validLocale(collate) && validLocale(ctype) && rules === null,
    "初始化 locale 含未审阅属性",
  );
  const providers = { c: "libc", b: "builtin", i: "icu" };
  requireMatch(
    Object.hasOwn(providers, provider) &&
      (provider === "c" ? locale === null : validLocale(locale)),
    "初始化 locale provider 或 locale 不受支持",
  );
  return [
    "--encoding=UTF8",
    "--locale-provider=" + providers[provider],
    "--lc-collate=" + collate,
    "--lc-ctype=" + ctype,
    ...(provider === "c" ? [] : ["--" + providers[provider] + "-locale=" + locale]),
    "--auth-local=trust",
    "--auth-host=scram-sha-256",
  ].join(" ");
}

function verifyOriginalReport(report, values) {
  const fields = [
    "isolationFingerprint",
    "scadaCatalogFingerprint",
    "keycloakPlanFingerprint",
    "keycloakCatalogFingerprint",
    "dualCatalogFingerprint",
  ];
  requireMatch(
    report?.status === "B4_DUAL_INSTALLED_STATE_VERIFIED" &&
      fields.every((field, index) => report[field] === values.get(fingerprints[index])) &&
      report.keycloakSchemaPolicy?.planFingerprint === values.get(fingerprints[5]) &&
      report.independentConnectionsClosed === true &&
      report.databaseWritten === false &&
      report.businessDataWritten === false &&
      report.runtimeLoginAllowed === false &&
      report.admissionPassed === false,
    "原库六指纹或维护边界不一致",
  );
}

export async function runRestoreRebuild(values, deps) {
  const sourceId = values.get("source-id");
  const oldId = values.get("restore-id");
  const resume = values.has("target-id");
  const report = {
    reusedExistingTarget: resume,
    initialAclRepairAttempted: false,
    initialAclRepairCompleted: false,
    status: "B4_SAME_BOOTSTRAP_RESTORE_FAILED",
    failures: [],
    comparisons: [],
    sourceArchivesVerified: false,
    sourceArchives: [],
    newVolumeName: null,
    newContainerName: null,
    newContainerId: null,
    newHostFingerprint: null,
    targetBootstrapVerified: false,
    targetWriteAttempted: false,
    restoreStepsCompleted: [],
    targetRoleCatalogMatched: false,
    targetDatabaseCatalogMatched: false,
    emptyBusinessTablesVerified: false,
    storageMarkerMatched: false,
    newRestoreStopped: false,
    oldRestoreUnchanged: false,
    originalCatalogUnchanged: false,
    sourceDatabaseWritten: false,
    restoreCatalogVerified: false,
    rowAuthorizationVerified: false,
    admissionPassed: false,
    serviceSwitched: false,
  };
  let stage = "preflight";
  let imageId;
  let sourceCluster;
  let sourceRows;
  let newCluster;
  let runId;
  let startAttempted = false;
  let volumeCreated = false;
  const buffers = [];
  function raw(args, options) {
    const result = deps.docker(args, options);
    requireMatch(Buffer.isBuffer(result), "Docker 固定操作执行失败，内部诊断已脱敏");
    return result;
  }
  const str = (args, options) => decode(raw(args, options)).trim();
  function verifyGit() {
    requireMatch(
      deps.git(["rev-parse", "HEAD"])?.trim() === values.get("expected-head") &&
        deps.git(["status", "--porcelain"])?.trim() === "",
      "Git 提交或工作区不一致",
    );
  }
  function verifyOld() {
    const host = deps.readOldHost(oldId);
    requireMatch(
      host?.status === "B4_RESTORE_HOST_METADATA_VERIFIED" &&
        host.restoreContainerId === oldId &&
        host.hostFingerprint === values.get("host-fingerprint") &&
        host.restoreStopped === true &&
        host.databaseWritten === false &&
        typeof host.imageId === "string" &&
        /^sha256:[a-f0-9]{64}$/u.test(host.imageId) &&
        (!imageId || imageId === host.imageId),
      "旧恢复宿主指纹、镜像或维护状态不一致",
    );
    verifySource();
    imageId = host.imageId;
  }
  function verifySource() {
    requireMatch(
      str(["container", "inspect", "--format", "{{.Id}}", "adui-scada-postgres-1"]) === sourceId,
      "原 PostgreSQL 完整身份不一致",
    );
    for (const name of ["adui-scada-server-1", "adui-scada-keycloak-1"]) {
      requireMatch(
        str([
          "container",
          "inspect",
          "--format",
          "{{.State.Status}}|{{.State.Running}}|{{.State.Paused}}|{{.State.Restarting}}",
          name,
        ]) === "exited|false|false|false",
        "原应用未保持维护停机",
      );
    }
  }
  function verifyOriginal() {
    verifySource();
    verifyOriginalReport(
      deps.readOriginal(
        fingerprints.slice(0, 4).map((name) => "--" + name + "=" + values.get(name)),
      ),
      values,
    );
  }
  function pgCommand(id, readOnly, command, input) {
    const env = [
      "env",
      "-i",
      "PATH=/usr/local/bin:/usr/bin:/bin",
      "LC_ALL=C",
      "PGCLIENTENCODING=UTF8",
      "PGCONNECT_TIMEOUT=5",
      readOnly
        ? "PGOPTIONS=-c default_transaction_read_only=on -c statement_timeout=120000 -c lock_timeout=5000"
        : "PGOPTIONS=-c statement_timeout=120000 -c lock_timeout=5000",
    ];
    requireMatch(
      id === sourceId ? readOnly : id === report.newContainerId && id !== oldId,
      "拒绝非固定源或新目标数据库操作",
    );
    verifySource();
    return raw(
      [
        "exec",
        ...(input === undefined ? [] : ["-i"]),
        "--user",
        "postgres",
        id,
        ...env,
        "timeout",
        "180",
        ...command,
      ],
      { input },
    );
  }
  const connection = ["-w", "-h", "/var/run/postgresql", "-p", "5432", "-U", manager];
  function pg(id, database, sql) {
    return decode(
      pgCommand(id, true, [
        "psql",
        "-X",
        "-q",
        "-A",
        "-t",
        ...connection,
        "-d",
        database,
        "-v",
        "ON_ERROR_STOP=1",
        "-c",
        "BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY; " + sql + " ROLLBACK;",
      ]),
    ).trim();
  }
  function identity(id, database) {
    const fields = pg(id, database, identitySql).split("|");
    requireMatch(
      fields.length === 8 &&
        fields.slice(0, 6).join("|") ===
          [database, manager, manager, "190000", "on", "on"].join("|") &&
        /^[1-9][0-9]{0,19}$/u.test(fields[6]) &&
        fields[7] === "t",
      "数据库版本、身份、只读事务或独占会话不一致",
    );
    return fields[6];
  }
  function empty(id) {
    requireMatch(
      pg(id, databases[0], emptySql) === ["t", ...tables.map(() => "0")].join("|"),
      "十二表空基线或维护锁不一致",
    );
  }
  function dump(id, kind, key = comparisonKey, archive = false) {
    const common = [...connection, "--quote-all-identifiers"];
    const command =
      kind === "Globals"
        ? [
            "pg_dumpall",
            ...common,
            "--restrict-key=" + key,
            "--globals-only",
            "--no-role-passwords",
            "--database=adui_scada",
          ]
        : [
            "pg_dump",
            ...common,
            "--lock-wait-timeout=5s",
            ...(archive
              ? ["--format=custom"]
              : ["--schema-only", "--create", "--restrict-key=" + key]),
            "--dbname=" + databases[kinds.indexOf(kind)],
          ];
    const result = pgCommand(id, true, command);
    requireMatch(
      result.length > 0 &&
        result.length <= maxBuffer &&
        (!archive || result.subarray(0, 5).toString("ascii") === "PGDMP"),
      "逻辑导出为空、超限或档案格式无效",
    );
    return result;
  }
  function verifySourceDigests() {
    for (const [index, kind] of kinds.entries()) {
      requireMatch(
        digest(dump(sourceId, kind)) === values.get(digestNames[index]),
        "原库逻辑目录摘要与已确认值不一致",
      );
    }
  }
  function verifyNew(state) {
    verifyOld();
    const id = report.newContainerId;
    requireMatch(hexId.test(id ?? "") && id !== sourceId && id !== oldId, "新目标完整容器身份无效");
    const host = deps.readTargetHost(id, state);
    requireMatch(
      host?.status === "B4_RESTORE_HOST_METADATA_VERIFIED" &&
        host.restoreContainerId === id &&
        host.imageId === imageId &&
        host.restoreStopped === (state === "exited") &&
        host.databaseWritten === false &&
        hexId.test(host.hostFingerprint),
      "新目标宿主隔离核验失败",
    );
    const mount = str([
      "container",
      "inspect",
      "--format",
      "{{range .Mounts}}{{.Name}}{{end}}",
      id,
    ]);
    requireMatch(
      mount === report.newVolumeName &&
        str(["volume", "inspect", "--format", '{{index .Labels "adui.b4.restore-run"}}', mount]) ===
          runId &&
        str([
          "container",
          "inspect",
          "--format",
          '{{index .Config.Labels "adui.b4.restore-run"}}',
          id,
        ]) === runId,
      "新目标创建标签或独占卷身份不一致",
    );
    if (resume && state === "exited") {
      requireMatch(
        host.hostFingerprint === values.get("target-host-fingerprint"),
        "续作目标停止宿主指纹不一致",
      );
    }
    return host;
  }
  function record(at, error) {
    report.failures.push({
      stage: at,
      message: error instanceof RestoreError ? error.message : "操作失败，内部诊断已脱敏",
    });
  }
  try {
    verifyGit();
    verifyOld();
    verifyOriginal();
    stage = "sourceCatalog";
    sourceCluster = identity(sourceId, databases[0]);
    requireMatch(identity(sourceId, databases[1]) === sourceCluster, "原双库集群身份不一致");
    empty(sourceId);
    sourceRows = catalogMetadata(pg(sourceId, databases[0], metadataSql), allDatabases, 6);
    const initArgs = buildInitArgs(sourceRows);
    const marker = pg(sourceId, databases[0], markerSql);
    requireMatch(marker.length > 0, "原库存储标记缺失");
    stage = "sourceArchives";
    verifySourceDigests();
    const freshKey = deps.randomHex(32);
    const globals = prepareSameBootstrapGlobals(
      decode(dump(sourceId, "Globals", freshKey)),
      values.get("globals-sha256"),
      freshKey,
    );
    const globalInput = Buffer.from(globals.preparedSql, "utf8");
    buffers.push(globalInput);
    report.sourceArchives.push({
      category: "Globals",
      sourceSha256: globals.sourceSha256,
      canonicalSha256: globals.canonicalSha256,
      preparedSha256: globals.preparedSha256,
      bytes: globalInput.length,
    });
    const archives = databases.map((_, index) => {
      const archive = dump(sourceId, kinds[index], comparisonKey, true);
      buffers.push(archive);
      report.sourceArchives.push({
        category: kinds[index],
        sourceSha256: digest(archive),
        bytes: archive.length,
      });
      return archive;
    });
    verifyOld();
    verifyOriginal();
    empty(sourceId);
    verifySourceDigests();
    requireMatch(identity(sourceId, databases[0]) === sourceCluster, "导出后原库身份变化");
    report.sourceArchivesVerified = true;
    if (resume) {
      stage = "resumeTarget";
      report.newContainerId = values.get("target-id");
      requireMatch(
        hexId.test(report.newContainerId ?? "") &&
          report.newContainerId !== sourceId &&
          report.newContainerId !== oldId,
        "续作目标完整身份无效",
      );
      runId = str([
        "container",
        "inspect",
        "--format",
        '{{index .Config.Labels "adui.b4.restore-run"}}',
        report.newContainerId,
      ]);
      requireMatch(/^[a-f0-9]{24}$/u.test(runId), "续作目标创建标签无效");
      report.newContainerName = "adui-scada-b4-bootstrap-" + runId;
      report.newVolumeName = report.newContainerName + "-data";
      requireMatch(
        str(["container", "inspect", "--format", "{{.Name}}", report.newContainerId]) ===
          "/" + report.newContainerName,
        "续作目标名称不一致",
      );
      verifyNew("exited");
    } else {
      stage = "createVolume";
      runId = deps.randomHex(12);
      requireMatch(/^[a-f0-9]{24}$/u.test(runId), "新资源随机标识无效");
      report.newContainerName = "adui-scada-b4-bootstrap-" + runId;
      report.newVolumeName = report.newContainerName + "-data";
      requireMatch(
        !str(["volume", "ls", "--format", "{{.Name}}"])
          .split(/\r?\n/u)
          .includes(report.newVolumeName) &&
          !str(["ps", "-a", "--format", "{{.Names}}"])
            .split(/\r?\n/u)
            .includes(report.newContainerName),
        "新资源名称已存在，拒绝复用",
      );
      const label = "adui.b4.restore-run=" + runId;
      requireMatch(
        str(["volume", "create", "--driver", "local", "--label", label, report.newVolumeName]) ===
          report.newVolumeName,
        "新独立卷创建回执不一致",
      );
      volumeCreated = true;
      stage = "createContainer";
      const password = deps.randomHex(32);
      requireMatch(hexId.test(password), "独立测试凭据生成失败");
      const id = str(
        [
          "create",
          "--name",
          report.newContainerName,
          "--label",
          label,
          "--network",
          "none",
          "--restart",
          "no",
          "--ipc",
          "private",
          "--mount",
          "type=volume,source=" + report.newVolumeName + ",target=/var/lib/postgresql",
          "--env",
          "POSTGRES_USER=" + manager,
          "--env",
          "POSTGRES_DB=postgres",
          "--env",
          "POSTGRES_PASSWORD",
          "--env",
          "POSTGRES_INITDB_ARGS=" + initArgs,
          imageId,
          "postgres",
        ],
        { env: { POSTGRES_PASSWORD: password } },
      );
      requireMatch(hexId.test(id) && id !== sourceId && id !== oldId, "新容器创建回执身份无效");
      report.newContainerId = id;
      verifyNew("created");
    }
    const id = report.newContainerId;
    stage = "initialize";
    startAttempted = true;
    report.targetWriteAttempted = true;
    requireMatch(str(["start", id]) === id, "新独立实例启动回执不一致");
    let ready = false;
    for (let attempt = 0; attempt < 90; attempt++) {
      const pid = deps.docker(["exec", id, "cat", "/proc/1/comm"]);
      if (
        Buffer.isBuffer(pid) &&
        decode(pid).trim() === "postgres" &&
        Buffer.isBuffer(
          deps.docker([
            "exec",
            "--user",
            "postgres",
            id,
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
          ]),
        )
      ) {
        ready = true;
        break;
      }
      await deps.wait(1000);
    }
    requireMatch(ready, "新独立 PostgreSQL 未完成初始化");
    verifyNew("running");
    newCluster = identity(id, "postgres");
    requireMatch(newCluster !== sourceCluster, "新实例集群身份与原库相同");
    const expectedInitial = sourceRows.filter((row) => initialDatabases.includes(row[0]));
    let initial = catalogMetadata(pg(id, "postgres", metadataSql), initialDatabases, 1);
    if (resume) {
      stage = "repairInitialAcl";
      let repair;
      try {
        repair = buildInitialAclRepair(expectedInitial, initial, newCluster);
      } catch {
        throw new RestoreError("初始目录不是已确认的默认 ACL 差异，禁止续作");
      }
      verifyNew("running");
      verifyOriginal();
      requireMatch(identity(id, "postgres") === newCluster, "新目标权限修复前身份变化");
      requireMatch(
        isDeepStrictEqual(
          catalogMetadata(pg(sourceId, databases[0], metadataSql), allDatabases, 6),
          sourceRows,
        ),
        "原库目录在权限修复前变化",
      );
      report.initialAclRepairAttempted = true;
      pgCommand(
        id,
        false,
        [
          "psql",
          "-X",
          "-q",
          ...connection,
          "-d",
          "postgres",
          "-v",
          "ON_ERROR_STOP=1",
          "--single-transaction",
          "-f",
          "-",
        ],
        Buffer.from(repair, "utf8"),
      );
      initial = catalogMetadata(pg(id, "postgres", metadataSql), initialDatabases, 1);
      requireMatch(
        isDeepStrictEqual(initial, expectedInitial),
        "新目标权限修复后完整目录仍不一致",
      );
      report.initialAclRepairCompleted = true;
    }
    requireMatch(
      isDeepStrictEqual(initial, expectedInitial),
      "新实例初始数据库目录与原库模板不一致",
    );
    report.targetBootstrapVerified = true;
    stage = "restoreGlobals";
    verifyNew("running");
    requireMatch(identity(id, "postgres") === newCluster, "新目标写入前身份变化");
    requireMatch(digest(globalInput) === globals.preparedSha256, "全局恢复材料摘要变化");
    pgCommand(
      id,
      false,
      [
        "psql",
        "-X",
        "-q",
        ...connection,
        "-d",
        "postgres",
        "-v",
        "ON_ERROR_STOP=1",
        "--single-transaction",
        "-f",
        "-",
      ],
      globalInput,
    );
    report.restoreStepsCompleted.push("Globals");
    for (const [index, archive] of archives.entries()) {
      stage = "restore" + kinds[index];
      verifyNew("running");
      requireMatch(identity(id, "postgres") === newCluster, "新目标写入前身份变化");
      requireMatch(
        digest(archive) === report.sourceArchives[index + 1].sourceSha256,
        "恢复档案摘要变化",
      );
      pgCommand(
        id,
        false,
        ["pg_restore", ...connection, "--create", "--exit-on-error", "--dbname=postgres"],
        archive,
      );
      report.restoreStepsCompleted.push(kinds[index]);
    }
    stage = "targetVerification";
    verifyNew("running");
    for (const database of databases)
      requireMatch(identity(id, database) === newCluster, "恢复后双库集群身份不一致");
    report.targetDatabaseCatalogMatched = isDeepStrictEqual(
      catalogMetadata(pg(id, databases[0], metadataSql), allDatabases, 6),
      sourceRows,
    );
    const roleComparison = compareRestoreDifferenceCatalogs(
      pg(sourceId, databases[0], restoreDifferenceCatalogSql),
      pg(id, databases[0], restoreDifferenceCatalogSql),
    );
    report.targetRoleCatalogMatched =
      roleComparison.roles.sourceCount === 6 &&
      roleComparison.roles.restoreCount === 6 &&
      roleComparison.roles.sourceBootstrapRole === manager &&
      roleComparison.roles.restoreBootstrapRole === manager &&
      roleComparison.roles.bootstrapRoleNameMatched &&
      roleComparison.roles.sourceOnly.length === 0 &&
      roleComparison.roles.restoreOnly.length === 0 &&
      roleComparison.roles.changed.length === 0 &&
      roleComparison.controlFunction.ownerMatched &&
      roleComparison.controlFunction.explicitAclMatched &&
      roleComparison.controlFunction.aclEntriesMatched;
    for (const [index, kind] of kinds.entries()) {
      const expected = values.get(digestNames[index]);
      const actual = digest(dump(id, kind));
      report.comparisons.push({
        category: kind,
        expectedSha256: expected,
        restoreSha256: actual,
        matched: expected === actual,
      });
    }
    empty(id);
    report.emptyBusinessTablesVerified = true;
    report.storageMarkerMatched = pg(id, databases[0], markerSql) === marker;
    requireMatch(
      report.targetDatabaseCatalogMatched &&
        report.targetRoleCatalogMatched &&
        report.storageMarkerMatched &&
        report.comparisons.every((entry) => entry.matched),
      "新恢复库逻辑目录、角色或存储标记仍不一致",
    );
  } catch (error) {
    record(stage, error);
  } finally {
    for (const buffer of buffers) buffer.fill(0);
  }
  if (startAttempted) {
    try {
      const id = report.newContainerId;
      const running = str(["container", "inspect", "--format", "{{.State.Running}}", id]);
      requireMatch(running === "true" || running === "false", "新恢复实例运行状态无效");
      if (running === "true") str(["stop", "--timeout", "30", id]);
      requireMatch(
        str([
          "container",
          "inspect",
          "--format",
          "{{.State.Status}}|{{.State.Running}}|{{.State.Paused}}|{{.State.Restarting}}",
          id,
        ]) === "exited|false|false|false",
        "新恢复实例未确认停止",
      );
      report.newRestoreStopped = true;
      const host = verifyNew("exited");
      report.newHostFingerprint = host.hostFingerprint;
    } catch (error) {
      record("stopNew", error);
    }
  }
  if (imageId) {
    try {
      verifyOld();
      report.oldRestoreUnchanged = true;
    } catch (error) {
      record("postOldHost", error);
    }
    try {
      verifyOriginal();
      empty(sourceId);
      verifySourceDigests();
      requireMatch(
        sourceCluster && identity(sourceId, databases[0]) === sourceCluster,
        "原库后置身份未确认",
      );
      if (resume && sourceRows) {
        requireMatch(
          isDeepStrictEqual(
            catalogMetadata(pg(sourceId, databases[0], metadataSql), allDatabases, 6),
            sourceRows,
          ),
          "原库后置完整数据库目录变化",
        );
      }
      verifyGit();
      report.originalCatalogUnchanged = true;
    } catch (error) {
      record("postOriginal", error);
    }
  }
  report.newVolumeCreated = volumeCreated;
  if (
    report.failures.length === 0 &&
    report.restoreStepsCompleted.length === 3 &&
    report.newRestoreStopped &&
    report.newHostFingerprint &&
    report.oldRestoreUnchanged &&
    report.originalCatalogUnchanged
  ) {
    report.status = "B4_SAME_BOOTSTRAP_RESTORE_LOGICAL_MATCHED";
  }
  return report;
}

async function main() {
  const cliArgs = process.argv.slice(2);
  if (cliArgs[0] === "--resume-entry") {
    requireMatch(cliArgs[1] === resumeConfirm, "续作入口禁止创建新恢复实例");
    cliArgs.shift();
  }
  const values = parseRestoreRebuildArgs(cliArgs);
  const { runRestoreHostCli, readRestoreHost } =
    await import("./docker-db-role-b4-restore-host.mjs");
  const cwd = fileURLToPath(new URL("../", import.meta.url));
  let endpoint;
  function run(command, args, options = {}) {
    const result = spawnSync(command, args, {
      cwd,
      shell: false,
      windowsHide: true,
      env: options.env ? { ...process.env, ...options.env } : process.env,
      input: options.input,
      stdio: [options.input === undefined ? "ignore" : "pipe", "pipe", "pipe"],
      maxBuffer,
      timeout: options.timeout ?? 45000,
    });
    return result.status === 0 && !result.error && Buffer.isBuffer(result.stdout)
      ? result.stdout
      : null;
  }
  function docker(args, options) {
    requireMatch(endpoint, "本机 Docker 宿主门禁未通过");
    return run("docker", ["--host", endpoint, ...args], {
      ...options,
      timeout: args.includes("timeout") ? 195000 : 45000,
    });
  }
  const dockerText = (args) => {
    const result = docker(args);
    return result === null ? null : decode(result);
  };
  const readOldHost = (id) =>
    runRestoreHostCli(
      ["--confirm-readonly-restore-host", "--restore-id=" + id],
      process.platform,
      process.env,
      (args) => {
        if (args[0] === "--host") {
          requireMatch(!endpoint || endpoint === args[1], "本机 Docker 端点发生变化");
          endpoint = args[1];
        }
        const result = run("docker", args);
        return result === null ? null : decode(result);
      },
    );
  const report = await runRestoreRebuild(values, {
    docker,
    readOldHost,
    readTargetHost: (id, state) => readRestoreHost({ restoreId: id }, dockerText, state),
    readOriginal: (args) => {
      const result = run(
        process.execPath,
        [
          "apps/server/prisma8-fresh-install.mjs",
          "--role-b4-status",
          "--phase=dual-installed",
          ...args,
        ],
        { timeout: 180000 },
      );
      requireMatch(result, "原双库只读状态入口执行失败");
      return JSON.parse(decode(result));
    },
    git: (args) => {
      const result = run("git", args);
      return result === null ? null : decode(result);
    },
    randomHex: (size) => randomBytes(size).toString("hex"),
    wait: delay,
  });
  process.stdout.write(JSON.stringify(report, null, 2) + "\n");
  if (report.status !== "B4_SAME_BOOTSTRAP_RESTORE_LOGICAL_MATCHED") process.exitCode = 1;
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    await main();
  } catch (error) {
    process.stderr.write(
      (error instanceof RestoreError ? error.message : "恢复重建失败，内部诊断已脱敏") + "\n",
    );
    process.exitCode = 1;
  }
}
