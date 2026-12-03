import { spawnSync } from "node:child_process";
import process from "node:process";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const PROJECT = "adui-scada-opcua-lab";
const COMPOSE_ARGS = Object.freeze([
  "compose",
  "--project-name",
  PROJECT,
  "--env-file",
  "deploy/docker/opcua-lab.env",
  "--file",
  "deploy/docker/compose.opcua-lab.yaml",
]);
const CLEANUP_CONFIRMATION = "--confirm-cleanup-opcua-lab";
const FORBIDDEN_DOCKER_ENV = new Set([
  "DOCKER_HOST",
  "DOCKER_CONTEXT",
  "DOCKER_CONFIG",
  "DOCKER_TLS",
  "DOCKER_TLS_VERIFY",
  "DOCKER_CERT_PATH",
]);

export function parseCommand(args) {
  const [command, ...rest] = args;
  if (!["run", "status", "logs", "down"].includes(command)) {
    throw new TypeError("OPC UA Docker 命令无效");
  }
  if (command === "down") {
    if (rest.length !== 1 || rest[0] !== CLEANUP_CONFIRMATION) {
      throw new Error("清理实验容器必须显式确认");
    }
  } else if (rest.length !== 0) {
    throw new TypeError("OPC UA Docker 命令不接受额外参数");
  }
  return command;
}

function docker(args, showOutput = false, timeout = 30000) {
  const env = Object.fromEntries(
    Object.entries(process.env).filter(
      ([key]) => !/^(SCADA_|COMPOSE_|DOCKER_)/u.test(key),
    ),
  );
  const result = spawnSync("docker", args, {
    cwd: ROOT,
    shell: false,
    windowsHide: true,
    encoding: "utf8",
    env,
    timeout,
    stdio: showOutput ? ["ignore", "inherit", "inherit"] : ["ignore", "pipe", "pipe"],
    maxBuffer: 1024 * 1024,
  });
  return {
    status: result.status,
    stdout: result.stdout ?? "",
    error: result.error,
  };
}

function checked(run, args, showOutput = false, timeout = 30000) {
  const result = run(args, showOutput, timeout);
  if (result.status !== 0) throw new Error("Docker OPC UA 实验命令执行失败");
  return result.stdout.trim();
}

/** 只允许 Windows 本机 Docker Desktop Linux 引擎，不接受远程上下文覆盖。 */
function requireLocalDocker() {
  if (process.platform !== "win32") {
    throw new Error("OPC UA Docker 实验仅允许 Windows 本机 Docker Desktop");
  }
  for (const [key, value] of Object.entries(process.env)) {
    if (FORBIDDEN_DOCKER_ENV.has(key) && value) {
      throw new Error("检测到 Docker 连接覆盖变量，已拒绝执行");
    }
  }
  const context = checked(docker, ["context", "show"]);
  if (!/^[a-zA-Z0-9_.-]+$/u.test(context)) {
    throw new Error("Docker 上下文名称无效");
  }
  const endpoint = checked(docker, [
    "context",
    "inspect",
    context,
    "--format",
    "{{.Endpoints.docker.Host}}",
  ]);
  if (
    ![
      "npipe:////./pipe/dockerDesktopLinuxEngine",
      "npipe:////./pipe/docker_engine",
    ].includes(endpoint)
  ) {
    throw new Error("仅允许 Windows 本机 Docker Desktop Linux 引擎");
  }
  const run = (args, showOutput, timeout) =>
    docker(["--host", endpoint, ...args], showOutput, timeout);
  if (checked(run, ["info", "--format", "{{.OSType}}"]) !== "linux") {
    throw new Error("Docker 必须使用 Linux 容器引擎");
  }
  const composeVersion = checked(run, ["compose", "version"]);
  if (!/\bDocker Compose version v?2\./u.test(composeVersion)) {
    throw new Error("需要 Docker Compose V2");
  }
  const engineVersion = checked(run, ["version", "--format", "{{.Server.Version}}"]);
  return Object.freeze({ run, composeVersion, engineVersion });
}

function compose(args) {
  return [...COMPOSE_ARGS, ...args];
}

function residualResources(run) {
  return {
    containers: checked(run, compose(["ps", "--all", "--quiet"])),
    networks: checked(run, [
      "network",
      "ls",
      "--quiet",
      "--filter",
      \`label=com.docker.compose.project=\${PROJECT}\`,
    ]),
    volumes: checked(run, [
      "volume",
      "ls",
      "--quiet",
      "--filter",
      \`label=com.docker.compose.project=\${PROJECT}\`,
    ]),
  };
}

function hasResources(resources) {
  return Boolean(resources.containers || resources.networks || resources.volumes);
}

function imageId(run, image) {
  return checked(run, ["image", "inspect", "--format", "{{.Id}}", image]);
}

async function runLab() {
  const { run, composeVersion, engineVersion } = requireLocalDocker();
  const existing = residualResources(run);
  if (hasResources(existing)) {
    throw new Error("隔离 OPC UA 实验项目仍有资源，请先查看状态与日志");
  }
  checked(run, compose(["config", "--quiet"]));
  const result = run(
    compose(["up", "--build", "--abort-on-container-exit", "--exit-code-from", "gateway"]),
    true,
    300000,
  );
  if (result.status !== 0) {
    process.stderr.write(
      "OPC UA Docker 实验未通过，保留隔离容器现场；可查看 docker:opcua:lab:logs，确认后再清理。\n",
    );
    process.exitCode = result.status ?? 1;
    return;
  }

  const simulatorImage = imageId(run, "adui-scada-opcua-lab/opcua-simulator:local");
  const gatewayImage = imageId(run, "adui-scada-opcua-lab/gateway:local");
  checked(run, compose(["down", "--remove-orphans"]), true, 60000);
  if (hasResources(residualResources(run))) {
    throw new Error("OPC UA 实验通过但容器或网络未完全清理");
  }
  process.stdout.write(
    \`OPC UA Docker 实验通过；Engine \${engineVersion}；\${composeVersion}；模拟器镜像 \${simulatorImage}；Gateway 镜像 \${gatewayImage}；容器与网络已清理，未创建持久化卷。\n\`,
  );
}

function showStatus() {
  const { run } = requireLocalDocker();
  const output = checked(run, compose(["ps", "--all"]));
  if (output) process.stdout.write(output + "\n");
  else process.stdout.write("OPC UA 隔离实验当前没有容器。\n");
}

function showLogs() {
  const { run } = requireLocalDocker();
  checked(run, compose(["logs", "--no-color", "--timestamps"]), true);
}

function cleanupLab() {
  const { run } = requireLocalDocker();
  checked(run, compose(["down", "--remove-orphans"]), true, 60000);
  const remaining = residualResources(run);
  if (hasResources(remaining)) throw new Error("OPC UA 隔离实验资源仍未清理");
  process.stdout.write("OPC UA 隔离实验容器与网络已清理，未删除镜像或持久化卷。\n");
}

async function main() {
  const command = parseCommand(process.argv.slice(2));
  if (command === "run") await runLab();
  else if (command === "status") showStatus();
  else if (command === "logs") showLogs();
  else cleanupLab();
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    await main();
  } catch {
    process.stderr.write("OPC UA Docker 实验未执行或未完成，请检查本机 Docker Desktop 状态。\n");
    process.exitCode = 1;
  }
}
