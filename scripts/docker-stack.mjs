import { spawnSync } from "node:child_process";
import { lstatSync, readFileSync, writeFileSync } from "node:fs";
import { X509Certificate } from "node:crypto";
import { readLocalCa } from "./docker-web-https-smoke.mjs";
import {
  resolveDockerBusinessHost,
  resolveDockerBusinessIdentityTarget,
} from "./docker-business-host.mjs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { validateLabSecrets } from "./prepare-oidc-lab.mjs";
import { freshStorageHash, requireKeycloakMaintenanceContainer } from "./prisma8-fresh-install.mjs";
import { parseDockerDatabaseBinding } from "../apps/server/src/database/docker-readonly-config.ts";
import { DockerOidcProbeError, verifyDockerOidc } from "./docker-oidc-probe.mjs";
import { ensureDockerDatabaseBinding } from "./docker-runtime-binding.mjs";
import {
  DOCKER_TRANSACTION_CONFIRMATION,
  requireDockerTransactionConfirmation,
} from "../apps/server/src/database/docker-native-transaction-probe.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const COMPOSE_ARGS = Object.freeze([
  "compose",
  "-p",
  "adui-scada",
  "--env-file",
  ".env",
  "--env-file",
  ".local/docker/compose.env",
  "-f",
  "deploy/docker/compose.yaml",
]);
const OLD_PROJECTS = Object.freeze([
  "adui-scada-v01-demo",
  "adui-scada-postgres-dev",
  "adui-scada-oidc-lab",
]);
const MODES = new Set([
  "plan",
  "infra",
  "up",
  "down",
  "ps",
  "logs",
  "oidc",
  "transaction-probe",
  "keycloak-business",
  "business-up",
  "business-stop",
]);
const KEYCLOAK_BUSINESS_CONFIRMATION = "--confirm-start-local-keycloak";
const KEYCLOAK_BUSINESS_FAILURE = "本机低权限 Keycloak 启动失败，保留现场";
const BUSINESS_CONFIRMATION = "--confirm-start-local-business";
const BUSINESS_FAILURE = "本机低权限业务启动失败，保留现场";
const KEYCLOAK_ARGS = [
  "start-dev",
  "--spi-connections-jpa--quarkus--migration-strategy=validate",
  "--spi-connections-jpa--quarkus--initialize-empty=false",
  "--spi-connections-jpa--quarkus--auto-create-missing-indexes=false",
];

function docker(args, showOutput = false, input, timeout, runtimePassword) {
  const result = spawnSync("docker", args, {
    cwd: ROOT,
    shell: false,
    windowsHide: true,
    encoding: "utf8",
    timeout,
    // Compose 只使用已验证的两个环境文件，终端残留同名变量不得覆盖端口和凭据。
    env: {
      ...Object.fromEntries(
        Object.entries(process.env).filter(([key]) => !/^(SCADA_|COMPOSE_)/iu.test(key)),
      ),
      ...(runtimePassword === undefined
        ? {}
        : {
            SCADA_KEYCLOAK_RUNTIME_PASSWORD: runtimePassword,
          }),
    },
    input,
    stdio: [
      input === undefined ? "ignore" : "pipe",
      showOutput ? "inherit" : "pipe",
      showOutput ? "inherit" : "pipe",
    ],
    maxBuffer: 1024 * 1024,
  });
  return { status: result.status ?? 1, stdout: result.stdout ?? "" };
}

function checked(run, args, showOutput = false, input) {
  const result = run(args, showOutput, input);
  if (result.status !== 0) throw new Error("Docker 执行失败，请检查配置与 Docker Desktop");
  return result.stdout.trim();
}

/** 与原生安装入口一致，只操作 Windows 本机 Linux Docker 引擎。 */
function localDocker() {
  if (
    process.platform !== "win32" ||
    Object.entries(process.env).some(
      ([key, value]) =>
        /^(DOCKER_HOST|DOCKER_CONTEXT|DOCKER_CONFIG|DOCKER_TLS|DOCKER_TLS_VERIFY|DOCKER_CERT_PATH)$/iu.test(
          key,
        ) && value,
    )
  ) {
    throw new Error("仅允许 Windows 本机 Docker Desktop，禁止连接环境覆盖");
  }
  const context = checked(docker, ["context", "show"]);
  if (!/^[a-zA-Z0-9_.-]+$/u.test(context)) throw new Error("Docker 上下文名称无效");
  const endpoint = checked(docker, [
    "context",
    "inspect",
    context,
    "--format",
    "{{.Endpoints.docker.Host}}",
  ]);
  if (
    !["npipe:////./pipe/dockerDesktopLinuxEngine", "npipe:////./pipe/docker_engine"].includes(
      endpoint,
    )
  ) {
    throw new Error("仅允许 Windows 本机 Docker Desktop，禁止连接环境覆盖");
  }
  const run = (args, showOutput, input, timeout, runtimePassword) =>
    docker(["--host", endpoint, ...args], showOutput, input, timeout, runtimePassword);
  if (checked(run, ["info", "--format", "{{.OSType}}"]) !== "linux") {
    throw new Error("Docker 必须使用 Linux 容器引擎");
  }
  return run;
}

/** 严格复核既有数据库，不执行初始化、迁移或其他数据库写入。 */
function verifyDockerDatabase() {
  const result = spawnSync(
    process.execPath,
    ["apps/server/prisma8-fresh-install.mjs", "--status"],
    {
      cwd: ROOT,
      shell: false,
      windowsHide: true,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      maxBuffer: 1024 * 1024,
    },
  );
  try {
    if (result.status !== 0) throw new Error("原生数据库严格验证失败");
    const report = JSON.parse(result.stdout);
    const secrets = validateLabSecrets(
      readFileSync(resolve(ROOT, ".local/docker/secrets.env"), "utf8"),
    );
    if (
      report.status !== "FRESH_DATABASE_VERIFIED" ||
      report.databaseInitialized !== true ||
      report.storageHash !== freshStorageHash ||
      typeof report.systemIdentifier !== "string" ||
      !/^[1-9][0-9]{0,19}$/u.test(report.systemIdentifier) ||
      !/^19[0-9]{4}$/u.test(report.serverVersion) ||
      report.tables !== 12 ||
      report.columns !== 85 ||
      report.checks !== 36 ||
      report.indexes !== 20 ||
      report.foreignKeys !== 13 ||
      report.comments !== 119
    )
      throw new Error("原生数据库严格验证失败");
    return {
      password: secrets.SCADA_LAB_DB_PASSWORD,
      systemIdentifier: report.systemIdentifier,
      storageHash: report.storageHash,
    };
  } catch {
    throw new Error("原生数据库严格验证失败，未执行本次应用启动；请单独核对数据库状态");
  }
}

/** 解析唯一根环境文件，不读取终端覆盖变量。 */
function parseDockerEnv(text) {
  const env = new Map();
  for (const line of text.split(/\r?\n/)) {
    const raw = line.trim();
    if (!raw || raw.startsWith("#")) continue;
    const parsed = /^([A-Z][A-Z0-9_]*)=([^\r\n]*)$/.exec(raw);
    if (!parsed || env.has(parsed[1])) throw new Error("本机 Docker 环境变量格式无效或重复");
    env.set(parsed[1], parsed[2]);
  }
  return env;
}

/** 全新栈只允许固定回环数据库，拒绝已废弃的旧项目和远程库。 */
export function validateDockerEnv(text) {
  const env = parseDockerEnv(text);
  if (
    env.get("SCADA_WEB_HOST") !== "127.0.0.1" ||
    env.get("SCADA_SERVER_HOST") !== "127.0.0.1" ||
    env.get("SCADA_OIDC_ALLOW_INSECURE_LOOPBACK") !== "false" ||
    env.get("NODE_ENV") === "production" ||
    process.env.NODE_ENV === "production" ||
    process.env.NODE_TLS_REJECT_UNAUTHORIZED === "0"
  ) {
    throw new Error("Docker 仅允许安全的本机回环开发配置");
  }
  const ports = new Set();
  for (const [key, fallback] of [
    ["SCADA_REACT_PORT", "18080"],
    ["SCADA_VUE_PORT", "18081"],
    ["SCADA_REACT_HTTPS_PORT", "18480"],
    ["SCADA_VUE_HTTPS_PORT", "18481"],
    ["SCADA_LAB_POSTGRES_PORT", "15432"],
    ["SCADA_LAB_REDIS_PORT", "16379"],
    ["SCADA_LAB_KEYCLOAK_PORT", "18443"],
  ]) {
    const raw = env.get(key) ?? fallback;
    if (!/^[1-9][0-9]{0,4}$/.test(raw) || Number(raw) > 65535 || ports.has(Number(raw))) {
      throw new Error("本机 Docker 端口无效或冲突");
    }
    ports.add(Number(raw));
  }
  const dbPort = env.get("SCADA_LAB_POSTGRES_PORT") ?? "15432";
  for (const [key, expected] of [
    ["SCADA_DB_HOST", "127.0.0.1"],
    ["SCADA_DB_PORT", dbPort],
    ["SCADA_DB_NAME", "adui_scada"],
    ["SCADA_DB_USER", "adui_scada"],
  ]) {
    if (env.has(key) && env.get(key) !== expected) {
      throw new Error("请先备份旧 .env 并复制最新 .env.example，禁止连接历史数据库");
    }
  }
  const configuredUrl = env.get("SCADA_DATABASE_URL");
  if (configuredUrl) {
    let url;
    try {
      url = new URL(configuredUrl);
    } catch {
      throw new Error("数据库连接字符串无效");
    }
    if (
      url.protocol !== "postgresql:" ||
      url.hostname !== "127.0.0.1" ||
      url.port !== dbPort ||
      url.pathname !== "/adui_scada" ||
      url.username !== "adui_scada" ||
      !url.password ||
      url.hash ||
      [...url.searchParams].length !== 1 ||
      url.searchParams.get("schema") !== "public"
    ) {
      throw new Error("数据库连接字符串必须指向全新的本机 adui_scada");
    }
  }
  return true;
}

/** 双端浏览器及管理工具共用实际 Docker 发布地址，不读取 Vite 开发配置。 */
export function readDockerBusinessHost(envText) {
  validateDockerEnv(envText);
  return resolveDockerBusinessHost(parseDockerEnv(envText));
}

/** 仅显式身份维护工具使用实际管理凭据，运行服务和浏览器不调用此入口。 */
export function readDockerBusinessIdentityTarget(envText) {
  const host = readDockerBusinessHost(envText);
  const database = verifyDockerDatabase();
  const binding = parseDockerDatabaseBinding(readServerBusinessBinding(), freshStorageHash);
  return resolveDockerBusinessIdentityTarget(host, database, binding);
}

/** 仅从通过既有安全校验的根环境文件读取固定公开 Issuer 端口。 */
export function readDockerOidcPort(envText) {
  validateDockerEnv(envText);
  return parseDockerEnv(envText).get("SCADA_LAB_KEYCLOAK_PORT") ?? "18443";
}

/** 复用已有宿主与容器 Discovery/JWKS 核验，不启动或修改服务。 */
export function verifyLocalDockerOidcBoundary(envText) {
  const port = readDockerOidcPort(envText);
  manageDockerStack("oidc", envText, localDocker());
  return {
    issuer: new URL("https://127.0.0.1:" + port).origin + "/realms/adui-scada",
    formalDiscoveryVerified: true,
  };
}

/** 通过独立宿主进程校验真实发布端口和本机可信根证书。 */
function verifyDockerHttps(ports, business = false) {
  const result = spawnSync(
    process.execPath,
    ["scripts/docker-web-https-smoke.mjs", ...(business ? ["--business"] : []), ...ports],
    {
      cwd: ROOT,
      shell: false,
      windowsHide: true,
      encoding: "utf8",
      timeout: 80_000,
      stdio: ["ignore", "pipe", "pipe"],
      maxBuffer: 1024 * 1024,
    },
  );
  if (result.status !== 0 || result.stdout.trim() !== "DOCKER_WEB_HTTPS_READY") {
    throw new Error("双端 Docker HTTPS 验证失败，请检查本机端口和 mkcert 可信证书，保留现场");
  }
}

/** 仅读取独立 Keycloak 秘密文件，不回退管理凭据。 */
function readKeycloakBusinessBinding() {
  const path = resolve(ROOT, ".local/docker-runtime/keycloak-business-database.json");
  const stat = lstatSync(path);
  if (!stat.isFile() || stat.size > 1024) throw new Error(KEYCLOAK_BUSINESS_FAILURE);
  return readFileSync(path, "utf8");
}

/** 只启动既有安装的 Keycloak，固定已停止容器与当前本地镜像，不启动其他服务。 */
function startBusinessKeycloak(run, verifyDatabase, readBinding, allowRunning = false) {
  try {
    const database = verifyDatabase();
    const binding = parseDockerDatabaseBinding(readBinding(), freshStorageHash);
    if (
      binding.systemIdentifier !== database.systemIdentifier ||
      binding.storageHash !== database.storageHash ||
      binding.password === database.password
    ) {
      throw new Error(KEYCLOAK_BUSINESS_FAILURE);
    }
    const ids = checked(run, [
      "ps",
      "-a",
      "--no-trunc",
      "--filter",
      "label=com.docker.compose.project=adui-scada",
      "--filter",
      "label=com.docker.compose.service=keycloak",
      "--format",
      "{{.ID}}",
    ]);
    const fields = [
      ".Id",
      ".State.Status",
      ".State.Running",
      ".State.Paused",
      ".State.Restarting",
      ".Config.Image",
      ".Config.Labels",
      ".HostConfig.RestartPolicy.Name",
    ];
    const format = "[" + fields.map((field) => "{{json " + field + "}}").join(",") + "]";
    const details = JSON.parse(checked(run, ["container", "inspect", "--format", format, ids]));
    const running = details[2] === true;
    if (allowRunning && running) {
      const [id, status, , paused, restarting, imageName, labels, restart] = details;
      if (
        !/^[a-f0-9]{64}$/u.test(ids) ||
        id !== ids ||
        status !== "running" ||
        paused !== false ||
        restarting !== false ||
        imageName !== "quay.io/keycloak/keycloak:latest" ||
        labels?.["com.docker.compose.project"] !== "adui-scada" ||
        labels?.["com.docker.compose.service"] !== "keycloak" ||
        restart !== "no"
      )
        throw new Error(KEYCLOAK_BUSINESS_FAILURE);
    } else {
      requireKeycloakMaintenanceContainer(ids, details);
    }
    const image = checked(run, ["container", "inspect", "--format", "{{.Image}}", ids]);
    const tagged = checked(run, [
      "image",
      "inspect",
      "quay.io/keycloak/keycloak:latest",
      "--format",
      "{{.Id}}",
    ]);
    if (!/^sha256:[a-f0-9]{64}$/u.test(image) || image !== tagged) {
      throw new Error(KEYCLOAK_BUSINESS_FAILURE);
    }
    if (allowRunning && running) {
      const [env, cmd] = JSON.parse(
        checked(run, [
          "container",
          "inspect",
          "--format",
          "[{{json .Config.Env}},{{json .Config.Cmd}}]",
          ids,
        ]),
      );
      if (
        !Array.isArray(env) ||
        !env.includes("KC_DB_USERNAME=adui_scada_keycloak_runtime") ||
        !env.includes("KC_DB_PASSWORD=" + binding.password) ||
        !env.includes("KC_DB_URL=jdbc:postgresql://postgres:5432/adui_scada_keycloak") ||
        JSON.stringify(cmd) !== JSON.stringify(KEYCLOAK_ARGS)
      )
        throw new Error(KEYCLOAK_BUSINESS_FAILURE);
      return "本机低权限 Keycloak 已运行";
    }
    const args = [...COMPOSE_ARGS, "-f", "deploy/docker/compose.business-keycloak.yaml"];
    const execute = (command, timeout) => {
      const result = run([...args, ...command], false, undefined, timeout, binding.password);
      if (result.status !== 0) throw new Error(KEYCLOAK_BUSINESS_FAILURE);
    };
    execute(["config", "--quiet"], 30_000);
    execute(
      ["up", "-d", "--no-deps", "--pull", "never", "--wait", "--wait-timeout", "180", "keycloak"],
      200_000,
    );
    return "本机低权限 Keycloak 容器启动命令成功；真实 OIDC 登录与 Schema 验证结果待联调";
  } catch {
    throw new Error(KEYCLOAK_BUSINESS_FAILURE);
  }
}

/** 仅复制公开根证书至独立本机目录；已有信任锚不得静默替换。 */
function prepareBusinessCa() {
  const ca = new X509Certificate(readLocalCa());
  if (!ca.ca || !ca.checkIssued(ca) || !ca.verify(ca.publicKey)) {
    throw new Error(BUSINESS_FAILURE);
  }
  const path = resolve(ROOT, ".local/docker-runtime/keycloak-root-ca.pem");
  const stat = lstatSync(path, { throwIfNoEntry: false });
  if (stat) {
    if (
      !stat.isFile() ||
      stat.size > 32 * 1024 ||
      new X509Certificate(readFileSync(path)).fingerprint256 !== ca.fingerprint256
    ) {
      throw new Error(BUSINESS_FAILURE);
    }
  } else {
    writeFileSync(path, ca.toString(), { encoding: "utf8", mode: 0o644, flag: "wx" });
  }
}

function readServerBusinessBinding() {
  const path = resolve(ROOT, ".local/docker-runtime/server-business-database.json");
  const stat = lstatSync(path);
  if (!stat.isFile() || stat.size > 1024) throw new Error(BUSINESS_FAILURE);
  return readFileSync(path, "utf8");
}

/** 从已准备的本机低权限角色启动同一项目，不初始化、迁移或重新创建数据库。 */
function startBusinessStack(
  envText,
  run,
  verifyDatabase,
  verifyHttps,
  verifyOidc,
  readKeycloakBinding,
  readServerBinding,
  prepareCa,
) {
  try {
    const database = verifyDatabase();
    const keycloakText = readKeycloakBinding();
    const keycloak = parseDockerDatabaseBinding(keycloakText, freshStorageHash);
    const server = parseDockerDatabaseBinding(readServerBinding(), freshStorageHash);
    if (
      [keycloak, server].some(
        (binding) =>
          binding.systemIdentifier !== database.systemIdentifier ||
          binding.storageHash !== database.storageHash ||
          binding.password === database.password,
      ) ||
      server.password === keycloak.password
    )
      throw new Error(BUSINESS_FAILURE);
    prepareCa();
    const args = [
      ...COMPOSE_ARGS,
      "-f",
      "deploy/docker/compose.business-keycloak.yaml",
      "-f",
      "deploy/docker/compose.business.yaml",
    ];
    const boundRun = (command, showOutput, input, timeout) =>
      run(command, showOutput, input, timeout, keycloak.password);
    // 配置输出可能包含秘密，仅在进程内核对最终合并后的挂载及角色。
    const config = JSON.parse(checked(boundRun, [...args, "config", "--format", "json"]));
    const app = config.services?.server;
    const mounts = app?.volumes ?? [];
    if (
      app?.environment?.SCADA_DOCKER_DB_BUSINESS !== "true" ||
      app.environment.SCADA_DOCKER_DB_READONLY !== "false" ||
      config.services?.keycloak?.environment?.KC_DB_USERNAME !== "adui_scada_keycloak_runtime" ||
      config.services.keycloak.environment.KC_DB_PASSWORD !== keycloak.password ||
      !Array.isArray(mounts) ||
      mounts.length !== 2 ||
      !mounts.some(
        (mount) =>
          mount.target === "/run/secrets/adui-scada-server-database.json" &&
          mount.read_only === true &&
          typeof mount.source === "string" &&
          mount.source
            .replaceAll("\\", "/")
            .endsWith("/.local/docker-runtime/server-business-database.json"),
      ) ||
      !mounts.some(
        (mount) =>
          mount.target === "/run/secrets/adui-scada-keycloak-ca.pem" &&
          mount.read_only === true &&
          typeof mount.source === "string" &&
          mount.source
            .replaceAll("\\", "/")
            .endsWith("/.local/docker-runtime/keycloak-root-ca.pem"),
      )
    )
      throw new Error(BUSINESS_FAILURE);
    startBusinessKeycloak(
      run,
      () => database,
      () => keycloakText,
      true,
    );
    checked(boundRun, [
      ...args,
      "up",
      "--build",
      "--pull",
      "never",
      "-d",
      "--no-deps",
      "--wait",
      "--wait-timeout",
      "180",
      "redis",
      "server",
      "demo",
      "web-react",
      "web-vue",
    ]);
    const env = parseDockerEnv(envText);
    verifyOidc(env.get("SCADA_LAB_KEYCLOAK_PORT") ?? "18443", boundRun, args);
    verifyHttps(
      [env.get("SCADA_REACT_HTTPS_PORT") ?? "18480", env.get("SCADA_VUE_HTTPS_PORT") ?? "18481"],
      true,
    );
    return "ADui SCADA 本机业务服务启动、OIDC 发现与双端未登录接口验证通过；真实用户登录与工程互通待验收";
  } catch {
    throw new Error(BUSINESS_FAILURE);
  }
}

/** 已删除旧 Compose 项目并不代表旧卷消失；脚本绝不触碰旧容器和卷。 */
export function manageDockerStack(
  mode,
  envText,
  run = docker,
  verifyDatabase = verifyDockerDatabase,
  verifyHttps = verifyDockerHttps,
  verifyOidc = verifyDockerOidc,
  prepareBinding = (input) => ensureDockerDatabaseBinding(ROOT, input, freshStorageHash),
  confirmation = [],
  readBusinessBinding = readKeycloakBusinessBinding,
  readServerBinding = readServerBusinessBinding,
  prepareCa = prepareBusinessCa,
) {
  if (!MODES.has(mode)) throw new Error("不支持的 Docker 操作");
  if (mode === "transaction-probe") requireDockerTransactionConfirmation(confirmation);
  if (
    mode === "business-up" &&
    (confirmation.length !== 1 || confirmation[0] !== BUSINESS_CONFIRMATION)
  ) {
    throw new Error("本机低权限业务启动需要单独明确确认");
  }
  if (
    mode === "keycloak-business" &&
    (confirmation.length !== 1 || confirmation[0] !== KEYCLOAK_BUSINESS_CONFIRMATION)
  ) {
    throw new Error("本机低权限 Keycloak 启动需要单独明确确认");
  }
  if (
    mode === "plan" ||
    mode === "up" ||
    mode === "infra" ||
    mode === "oidc" ||
    mode === "transaction-probe" ||
    mode === "keycloak-business" ||
    mode === "business-up"
  ) {
    validateDockerEnv(envText);
    checked(run, [...COMPOSE_ARGS, "config", "--quiet"]);
    for (const name of OLD_PROJECTS) {
      const ids = checked(run, [
        "ps",
        "-a",
        "--filter",
        `label=com.docker.compose.project=${name}`,
        "--format",
        "{{.ID}}",
      ]);
      if (ids) throw new Error("仍检测到旧项目容器；请人工确认后处理，禁止自动清理");
    }
    if (mode === "plan") {
      return "全新安装预检通过：旧持久化卷不参与挂载，新的 adui-scada 卷将由 Docker 创建";
    }
    if (mode === "keycloak-business") {
      return startBusinessKeycloak(run, verifyDatabase, readBusinessBinding);
    }
    if (mode === "business-up") {
      return startBusinessStack(
        envText,
        run,
        verifyDatabase,
        verifyHttps,
        verifyOidc,
        readBusinessBinding,
        readServerBinding,
        prepareCa,
      );
    }
    if (mode === "transaction-probe") {
      const input = verifyDatabase();
      const result = run(
        [
          ...COMPOSE_ARGS,
          "exec",
          "-T",
          "server",
          "node",
          "apps/server/container-native-transaction-probe.mjs",
          DOCKER_TRANSACTION_CONFIRMATION,
        ],
        false,
        JSON.stringify(input),
        80_000,
      );
      const failure = "容器原生临时事务探针失败，保留现场";
      let report;
      try {
        report = JSON.parse(result.stdout.trim());
      } catch {
        throw new Error(failure);
      }
      if (
        result.status !== 0 ||
        report?.status !== "DOCKER_NATIVE_TRANSACTION_READY" ||
        report.commitVerified !== true ||
        report.rollbackVerified !== true ||
        report.sameBackendVerified !== true ||
        report.temporaryTableRemoved !== true ||
        report.businessDataWritten !== false ||
        report.providerClosed !== true ||
        Object.keys(report).length !== 7
      ) {
        const stages = new Map([
          ["CONFIG", "容器临时事务配置验证失败，保留现场"],
          ["START", "容器临时事务原生连接启动失败，保留现场"],
          ["TRANSACTION", "容器临时事务提交或回滚验证失败，保留现场"],
          ["CLOSE", "容器临时事务连接关闭失败，保留现场"],
        ]);
        if (
          result.status !== 0 &&
          report?.status === "DOCKER_NATIVE_TRANSACTION_FAILED" &&
          typeof report.stage === "string"
        ) {
          throw new Error(stages.get(report.stage) ?? failure);
        }
        throw new Error(failure);
      }
      return "原生临时表提交、回滚及清理验证通过；未写入正式业务表，常驻服务仍为只读";
    }
    if (mode === "oidc") {
      const port = parseDockerEnv(envText).get("SCADA_LAB_KEYCLOAK_PORT") ?? "18443";
      return verifyOidc(port, run, COMPOSE_ARGS);
    }
    if (mode === "infra" || mode === "up") {
      checked(
        run,
        [
          ...COMPOSE_ARGS,
          "up",
          "-d",
          "--pull",
          "never",
          "--wait",
          "--wait-timeout",
          "180",
          "postgres",
          "redis",
          "keycloak",
        ],
        true,
      );
      if (mode === "infra") {
        return "ADui SCADA 基础设施已启动，原生数据库初始化需显式确认";
      }
    }
    const probeInput = verifyDatabase();
    prepareBinding(probeInput);
    checked(
      run,
      [
        ...COMPOSE_ARGS,
        "up",
        "--build",
        "--pull",
        "never",
        "-d",
        "--no-deps",
        "--wait",
        "--wait-timeout",
        "180",
        "server",
        "demo",
        "web-react",
        "web-vue",
      ],
      true,
    );
    // 独立烟测仍只经标准输入接收凭据；常驻服务只读取独立只读文件挂载。
    const output = checked(
      run,
      [...COMPOSE_ARGS, "exec", "-T", "server", "node", "apps/server/container-prisma8-smoke.mjs"],
      false,
      JSON.stringify(probeInput),
    );
    try {
      const result = JSON.parse(output);
      if (
        result.status !== "DOCKER_NATIVE_PROVIDER_READY" ||
        result.providerReady !== true ||
        result.providerClosed !== true ||
        result.readOnlyBoundaryVerified !== true ||
        result.authorizationReadVerified !== true ||
        result.sessionReadVerified !== true ||
        result.identityWriteDenied !== true ||
        result.oidcDiscoverySkipped !== true ||
        result.projectListReadVerified !== true ||
        result.projectLockedReadDenied !== true ||
        result.projectWriteDenied !== true ||
        result.releaseLockedReadDenied !== true ||
        result.releaseWriteDenied !== true ||
        result.rollbackWriteDenied !== true ||
        result.missingProjectDenied !== true ||
        result.nativeRootAssemblyVerified !== true ||
        result.singleNativeProviderVerified !== true ||
        result.legacyProviderAbsent !== true ||
        result.providerSwitched !== true ||
        result.runningDatabaseReadOnlyVerified !== true ||
        result.reactHttpVerified !== true ||
        result.vueHttpVerified !== true
      )
        throw new Error("容器验证结果不完整");
    } catch {
      throw new Error("容器原生数据库或双端 HTTP 验证失败，保留现场");
    }
    const env = parseDockerEnv(envText);
    verifyHttps([
      env.get("SCADA_REACT_HTTPS_PORT") ?? "18480",
      env.get("SCADA_VUE_HTTPS_PORT") ?? "18481",
    ]);
    return "ADui SCADA 七服务启动完成：一个 PostgreSQL，容器原生只读及双端 HTTP 验证通过，常驻服务原生只读连接验证通过，宿主 HTTPS 验证通过；OIDC 登录尚未启用";
  }
  const action = {
    down: ["down"],
    ps: ["ps"],
    logs: ["logs", "-f"],
    "business-stop": ["stop", "web-react", "web-vue", "server", "demo", "keycloak", "redis"],
  }[mode];
  checked(run, [...COMPOSE_ARGS, ...action], true);
  return "ADui SCADA Docker 命令执行完成";
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const text = readFileSync(resolve(ROOT, ".env"), "utf8");
    if (!MODES.has(process.argv[2])) throw new Error("不支持的 Docker 操作");
    const mode = process.argv[2];
    const confirmation = process.argv.slice(3);
    if (
      ["up", "infra"].includes(mode) &&
      ["server-business-database.json", "keycloak-business-database.json"].some((file) =>
        lstatSync(resolve(ROOT, ".local/docker-runtime", file), { throwIfNoEntry: false }),
      )
    ) {
      throw new Error("独立运行角色凭据已准备，禁止使用旧管理身份演示启动");
    }
    if (mode === "transaction-probe") requireDockerTransactionConfirmation(confirmation);
    console.log(
      manageDockerStack(
        mode,
        text,
        localDocker(),
        undefined,
        undefined,
        undefined,
        undefined,
        confirmation,
      ),
    );
  } catch (error) {
    const known = new Set([
      "Docker 执行失败，请检查配置与 Docker Desktop",
      "本机 Docker 环境变量格式无效或重复",
      "Docker 仅允许安全的本机回环开发配置",
      "本机 Docker 端口无效或冲突",
      "请先备份旧 .env 并复制最新 .env.example，禁止连接历史数据库",
      "数据库连接字符串无效",
      "数据库连接字符串必须指向全新的本机 adui_scada",
      "仍检测到旧项目容器；请人工确认后处理，禁止自动清理",
      "不支持的 Docker 操作",
      "本机低权限 Keycloak 启动需要单独明确确认",
      KEYCLOAK_BUSINESS_FAILURE,
      BUSINESS_FAILURE,
      "本机低权限业务启动需要单独明确确认",
      "独立运行角色凭据已准备，禁止使用旧管理身份演示启动",
      "仅允许 Windows 本机 Docker Desktop，禁止连接环境覆盖",
      "Docker 上下文名称无效",
      "Docker 必须使用 Linux 容器引擎",
      "原生数据库严格验证失败，未执行本次应用启动；请单独核对数据库状态",
      "容器原生数据库或双端 HTTP 验证失败，保留现场",
      "临时事务探针需要单独明确确认",
      "容器原生临时事务探针失败，保留现场",
      "容器临时事务配置验证失败，保留现场",
      "容器临时事务原生连接启动失败，保留现场",
      "容器临时事务提交或回滚验证失败，保留现场",
      "容器临时事务连接关闭失败，保留现场",
      "Docker 正式只读数据库绑定无效",
      "Docker 正式只读数据库绑定文件不一致或无法读取，保留现场",
      "双端 Docker HTTPS 验证失败，请检查本机端口和 mkcert 可信证书，保留现场",
    ]);
    console.error(
      error instanceof DockerOidcProbeError || (error instanceof Error && known.has(error.message))
        ? error.message
        : "Docker 操作失败，已隐藏内部错误及敏感配置",
    );
    process.exitCode = 1;
  }
}
