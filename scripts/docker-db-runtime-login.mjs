import { createHash, createHmac, pbkdf2Sync, randomBytes } from "node:crypto";
import { lstatSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const roles = [
  { role: "adui_scada_runtime", database: "adui_scada", file: "server-business-database.json" },
  {
    role: "adui_scada_keycloak_runtime",
    database: "adui_scada_keycloak",
    file: "keycloak-business-database.json",
  },
];
const confirmation = "--confirm-enable-local-runtime-logins";
const resumeConfirmation = "--confirm-resume-local-runtime-logins";
const failure = "本机运行角色登录准备失败";

export class LocalRuntimeLoginError extends Error {}

function requireMatch(condition, message = failure) {
  if (!condition) throw new LocalRuntimeLoginError(message);
}

/** 使用 PostgreSQL 支持的 SCRAM 验证器，避免将明文密码放入 SQL。 */
function createRuntimeVerifier(password) {
  requireMatch(typeof password === "string" && /^[A-Za-z0-9_-]{43}$/u.test(password));
  const salt = randomBytes(16);
  const salted = pbkdf2Sync(password, salt, 4096, 32, "sha256");
  const key = (label) => createHmac("sha256", salted).update(label).digest();
  const stored = createHash("sha256").update(key("Client Key")).digest("base64");
  return (
    "SCRAM-SHA-256$4096:" +
    salt.toString("base64") +
    "$" +
    stored +
    ":" +
    key("Server Key").toString("base64")
  );
}

/** 秘密只写固定 Git 忽略目录；先完整落盘，再允许数据库变更，绝不覆盖已有文件。 */
function stageRuntimeCredentials(root, identity, storageHash, resume, managerPassword) {
  requireMatch(
    typeof identity.systemIdentifier === "string" &&
      /^[1-9][0-9]{0,19}$/u.test(identity.systemIdentifier),
  );
  requireMatch(typeof storageHash === "string" && /^[a-f0-9]{64}$/u.test(storageHash));
  const dir = join(root, ".local", "docker-runtime");
  const parent = join(root, ".local");
  mkdirSync(parent, { recursive: true, mode: 0o700 });
  requireMatch(lstatSync(parent).isDirectory() && realpathSync(parent) === parent);
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  requireMatch(lstatSync(dir).isDirectory() && realpathSync(dir) === dir);
  const credentials = roles.map(({ role, database, file }) => {
    const path = join(dir, file);
    const stat = lstatSync(path, { throwIfNoEntry: false });
    if (resume) {
      requireMatch(stat?.isFile() && stat.size > 0 && stat.size <= 1024);
      const binding = JSON.parse(readFileSync(path, "utf8"));
      requireMatch(
        binding !== null &&
          typeof binding === "object" &&
          !Array.isArray(binding) &&
          Object.keys(binding).length === 3 &&
          ["password", "systemIdentifier", "storageHash"].every((key) =>
            Object.hasOwn(binding, key),
          ) &&
          binding.systemIdentifier === identity.systemIdentifier &&
          binding.storageHash === storageHash &&
          typeof binding.password === "string" &&
          /^[A-Za-z0-9_-]{43}$/u.test(binding.password),
      );
      return { role, database, path, password: binding.password };
    }
    requireMatch(!stat);
    return { role, database, path, password: randomBytes(32).toString("base64url") };
  });
  requireMatch(
    new Set([managerPassword, ...credentials.map(({ password }) => password)]).size === 3,
  );
  if (!resume) {
    for (const { path, password } of credentials) {
      writeFileSync(
        path,
        JSON.stringify({ password, systemIdentifier: identity.systemIdentifier, storageHash }) +
          "\n",
        { encoding: "utf8", mode: 0o600, flag: "wx", flush: true },
      );
    }
  }
  return credentials.map(({ role, database, password }) => ({
    role,
    database,
    password,
    verifier: createRuntimeVerifier(password),
  }));
}

const boundarySql = `SELECT current_user = 'adui_scada' AND session_user = 'adui_scada'
  AND current_database() = 'adui_scada' AND current_setting('server_version_num') = '190000'
  AND current_setting('transaction_read_only') = 'off'
  AND current_setting('transaction_isolation') = 'serializable'
  AND NOT pg_catalog.pg_is_in_recovery()
  AND (SELECT system_identifier::text FROM pg_catalog.pg_control_system()) = $1
  AND (SELECT core_hash::text FROM prisma_contract.marker WHERE space = 'app') = $2 AS ok`;
const quietSql = `SELECT NOT EXISTS (SELECT 1 FROM pg_catalog.pg_stat_activity
  WHERE datname IN ('adui_scada', 'adui_scada_keycloak') AND backend_type = 'client backend'
    AND pid <> pg_catalog.pg_backend_pid()) AS ok`;
const roleSql = `SELECT rolcanlogin = $3 AND rolpassword IS NOT DISTINCT FROM $4::text
  AND NOT (rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication OR rolbypassrls OR rolinherit)
  AND NOT EXISTS (SELECT 1 FROM pg_catalog.pg_auth_members m WHERE r.oid IN (m.roleid, m.member, m.grantor))
  AND NOT EXISTS (SELECT 1 FROM pg_catalog.pg_db_role_setting s WHERE s.setrole = r.oid)
  AND NOT EXISTS (SELECT 1 FROM pg_catalog.pg_database d WHERE
    pg_catalog.has_database_privilege(r.oid, d.oid, 'CONNECT') <> (d.datname = $2)) AS ok
  FROM pg_catalog.pg_authid r WHERE rolname = $1`;

async function check(client, sql, values) {
  const result = await client.query(sql, values);
  requireMatch(
    result.command === "SELECT" && result.rows.length === 1 && result.rows[0]?.ok === true,
  );
}

/** 只修改两个已安装运行角色的登录属性；不创建角色、授权、业务行或切换服务。 */
export async function enableLocalRuntimeLogins({
  confirm,
  root,
  identity,
  storageHash,
  managerPassword,
  readInstalledState,
  readHostBoundary,
  createManager,
  createRuntime,
}) {
  requireMatch(
    (confirm === confirmation || confirm === resumeConfirmation) &&
      identity.version === "190000" &&
      typeof managerPassword === "string" &&
      /^[A-Za-z0-9_-]{43}$/u.test(managerPassword),
  );
  const resume = confirm === resumeConfirmation;
  let stage = "双库已安装权限核验";
  let committed = false;
  let commitAttempted = false;
  let begun = false;
  let rolledBack = false;
  const checkQuiet = async (client) => {
    requireMatch(
      (await client.query("SELECT pg_catalog.pg_stat_clear_snapshot()")).command === "SELECT",
    );
    await check(client, quietSql, []);
  };
  let credentials;
  try {
    const installed = await readInstalledState();
    requireMatch(
      installed.status === "B4_DUAL_INSTALLED_STATE_VERIFIED" &&
        installed.scadaCatalogMatched === true &&
        installed.keycloakOwnerProjectionMatched === true &&
        installed.keycloakMaintenanceVerified === true &&
        installed.runtimeLoginAllowed === false,
    );
    stage = "运行角色事务启动";
    const manager = createManager();
    try {
      await manager.connect();
      requireMatch(
        (await manager.query("BEGIN ISOLATION LEVEL SERIALIZABLE READ WRITE")).command === "BEGIN",
      );
      begun = true;
      stage = "运行角色事务锁";
      await check(
        manager,
        "SELECT pg_catalog.pg_try_advisory_xact_lock(839572941652::bigint) AS ok",
        [],
      );
      stage = "运行角色事务身份";
      await check(manager, boundarySql, [identity.systemIdentifier, storageHash]);
      stage = "运行角色事务双库空闲检查，请先停止 NestJS 与 Keycloak";
      await checkQuiet(manager);
      stage = "运行角色事务未登录属性核验";
      for (const { role, database } of roles) {
        await check(manager, roleSql, [role, database, false, null]);
      }
      stage = "独立秘密文件准备";
      credentials = stageRuntimeCredentials(root, identity, storageHash, resume, managerPassword);
      stage = "运行角色事务登录属性变更";
      for (const { role, database, verifier } of credentials) {
        requireMatch(
          (await manager.query("ALTER ROLE " + role + " LOGIN PASSWORD '" + verifier + "'"))
            .command === "ALTER",
        );
        await check(manager, roleSql, [role, database, true, verifier]);
      }
      stage = "运行角色事务后置空闲检查";
      await check(manager, boundarySql, [identity.systemIdentifier, storageHash]);
      await checkQuiet(manager);
      stage = "运行角色事务提交";
      commitAttempted = true;
      requireMatch((await manager.query("COMMIT")).command === "COMMIT");
      committed = true;
    } finally {
      try {
        if (begun && !committed && !commitAttempted) {
          requireMatch((await manager.query("ROLLBACK")).command === "ROLLBACK");
          rolledBack = true;
        }
      } finally {
        await manager.end();
      }
    }
    stage = "实际独立连接核验";
    for (const { role, database, password } of credentials) {
      const client = createRuntime({ role, database, password });
      try {
        await client.connect();
        await check(
          client,
          `SELECT current_user = $1 AND session_user = $1
          AND current_database() = $2 AND current_setting('server_version_num') = '190000'
          AND NOT pg_catalog.pg_is_in_recovery() AS ok`,
          [role, database],
        );
        if (database === "adui_scada") {
          await check(
            client,
            `SELECT (SELECT system_identifier::text FROM pg_catalog.pg_control_system()) = $1
            AND (SELECT core_hash::text FROM prisma_contract.marker WHERE space = 'app') = $2 AS ok`,
            [identity.systemIdentifier, storageHash],
          );
        }
      } finally {
        await client.end();
      }
    }
    stage = "宿主后置核验";
    const host = await readHostBoundary();
    requireMatch(
      host.systemIdentifier === identity.systemIdentifier &&
        host.storageHash === storageHash &&
        host.strictContractVerified === true &&
        host.commentsVerified === true,
    );
    return {
      status: "LOCAL_RUNTIME_LOGINS_READY",
      runtimeLoginAllowed: true,
      businessDataWritten: false,
      rowAuthorizationVerified: false,
      admissionPassed: false,
      serviceSwitched: false,
    };
  } catch {
    throw new LocalRuntimeLoginError(
      failure +
        "：" +
        stage +
        (committed
          ? "；角色事务已提交"
          : commitAttempted
            ? "；提交结果待确认"
            : rolledBack
              ? "；角色事务已确认回滚"
              : begun
                ? "；角色事务回滚未确认"
                : "") +
        "；保留现场，禁止自动重试",
    );
  }
}
