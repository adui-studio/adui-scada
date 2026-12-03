import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  dockerCommandFailureMessage,
  isLocalDockerEndpoint,
  isSupportedComposeVersion,
  parseCommand,
  resolveDockerConnectionSelection,
} from "./docker-opcua-lab.mjs";

const compose = readFileSync(
  new URL("../deploy/docker/compose.opcua-lab.yaml", import.meta.url),
  "utf8",
);
const dockerfile = readFileSync(
  new URL("../deploy/docker/Dockerfile.opcua-lab", import.meta.url),
  "utf8",
);
const runner = readFileSync(new URL("./docker-opcua-lab.mjs", import.meta.url), "utf8");
const simulatorServer = readFileSync(
  new URL("../apps/opcua-simulator/src/server.mjs", import.meta.url),
  "utf8",
);
const simulatorEntry = readFileSync(
  new URL("../apps/opcua-simulator/src/server-main.mjs", import.meta.url),
  "utf8",
);
const localSimulatorEntry = readFileSync(
  new URL("../apps/opcua-simulator/test/server-process.mjs", import.meta.url),
  "utf8",
);
const dockerignore = readFileSync(new URL("../.dockerignore", import.meta.url), "utf8");

void test("隔离 Compose 只定义模拟器与 Gateway 且网络不连接外部", () => {
  assert.match(compose, /name:\s*adui-scada-opcua-lab/u);
  assert.match(compose, /opcua-simulator:/u);
  assert.match(compose, /gateway:/u);
  assert.match(compose, /internal:\s*true/u);
  assert.doesNotMatch(compose, /^\s+ports:/mu);
  assert.doesNotMatch(compose, /^\s+volumes:/mu);
  assert.doesNotMatch(compose, /docker\.sock|privileged:|network_mode:\s*host|cap_add:/iu);
});

void test("两个容器均采用只读根文件系统和最小权限", () => {
  assert.equal((compose.match(/read_only:\s*true/gu) ?? []).length, 2);
  assert.equal((compose.match(/cap_drop:\s*\["ALL"\]/gu) ?? []).length, 2);
  assert.equal((compose.match(/no-new-privileges:true/gu) ?? []).length, 2);
  assert.equal((compose.match(/pids_limit:\s*128/gu) ?? []).length, 2);
  assert.equal((compose.match(/mem_limit:\s*512m/gu) ?? []).length, 2);
  assert.equal((compose.match(/\/tmp:rw,noexec,nosuid/gu) ?? []).length, 2);
  assert.match(dockerfile, /USER node/u);
});

void test("Gateway 必须等待模拟器健康并以有限实验进程运行", () => {
  assert.match(compose, /condition:\s*service_healthy/u);
  assert.equal((compose.match(/restart:\s*"no"/gu) ?? []).length, 2);
  assert.equal((compose.match(/stop_grace_period:\s*10s/gu) ?? []).length, 2);
  assert.match(runner, /--abort-on-container-exit/u);
  assert.match(
    runner,
    /compose\(\[\s*"up",\s*"--build",\s*"--abort-on-container-exit",\s*"--exit-code-from",\s*"gateway"\s*\]\)/u,
  );
});

void test("Node 构建与运行镜像固定摘要且只复制筛选后的生产依赖", () => {
  assert.match(
    dockerfile,
    /node:24\.18\.0-bookworm@sha256:5711a0d445a1af54af9589066c646df387d1831a608226f4cd694fc59e745059/u,
  );
  assert.match(
    dockerfile,
    /node:24\.18\.0-bookworm-slim@sha256:6f7b03f7c2c8e2e784dcf9295400527b9b1270fd37b7e9a7285cf83b6951452d/u,
  );
  assert.match(dockerfile, /pnpm@12\.23\.0/u);
  assert.match(
    dockerfile,
    /^FROM node:24\.18\.0-bookworm@sha256:5711a0d445a1af54af9589066c646df387d1831a608226f4cd694fc59e745059 AS build$/mu,
  );
  assert.match(dockerfile, /RUN npm install --global pnpm@12\.23\.0/u);
  assert.match(
    dockerfile,
    /RUN pnpm install --prod --filter @adui\/scada-gateway --filter @adui\/scada-opcua-simulator --frozen-lockfile --ignore-scripts/u,
  );
  assert.match(
    dockerfile,
    /^FROM node:24\.18\.0-bookworm-slim@sha256:6f7b03f7c2c8e2e784dcf9295400527b9b1270fd37b7e9a7285cf83b6951452d AS runtime$/mu,
  );
  assert.match(dockerfile, /COPY --from=build --chown=node:node \/workspace\/node_modules\//u);
  assert.match(
    dockerfile,
    /COPY --from=build --chown=node:node \/workspace\/apps\/gateway\/node_modules\//u,
  );
  assert.match(
    dockerfile,
    /COPY --from=build --chown=node:node \/workspace\/apps\/opcua-simulator\/node_modules\//u,
  );
  assert.match(dockerfile, /^FROM runtime AS simulator$/mu);
  assert.match(dockerfile, /^FROM runtime AS gateway$/mu);
  assert.doesNotMatch(dockerfile, /OPCUA_LAB_TRANSPORT/u);
  assert.match(simulatorServer, /startOpcUaLabServer\(transport = "local"\)/u);
  assert.match(simulatorServer, /transport === "docker"/u);
  assert.doesNotMatch(simulatorServer, /process\.env/u);
  assert.match(simulatorEntry, /startOpcUaLabServer\("docker"\)/u);
  assert.match(localSimulatorEntry, /startOpcUaLabServer\("local"\)/u);
});

void test("实验命令参数固定且清理必须显式确认", () => {
  assert.equal(parseCommand(["run"]), "run");
  assert.equal(parseCommand(["status"]), "status");
  assert.equal(parseCommand(["logs"]), "logs");
  assert.equal(parseCommand(["down", "--confirm-cleanup-opcua-lab"]), "down");
  assert.throws(() => parseCommand(["down"]), /清理实验容器必须显式确认/u);
  assert.throws(() => parseCommand(["run", "--anything"]), /不接受额外参数/u);
  assert.doesNotMatch(runner, /["']-v["']|--volumes/u);
});

void test("Docker 构建上下文排除宿主凭据和证书", () => {
  for (const pattern of [
    ".npmrc",
    "**/.npmrc",
    ".env",
    ".env.*",
    "**/.env",
    "**/.env.*",
    "*.pem",
    "**/*.pem",
    "*.key",
    "**/*.key",
    "*.p12",
    "**/*.p12",
    "*.pfx",
    "**/*.pfx",
    ".local",
    "**/.local",
  ]) {
    assert.ok(
      dockerignore.split(String.fromCharCode(10)).includes(pattern),
      "构建上下文必须排除 " + pattern,
    );
  }
});

void test("本机 Docker Context 与自定义配置目录只在端点核验后使用", () => {
  assert.deepEqual(resolveDockerConnectionSelection({}), { kind: "default-context" });
  assert.deepEqual(
    resolveDockerConnectionSelection({
      DOCKER_CONTEXT: "desktop-linux",
      DOCKER_CONFIG: "C:\\private\\docker-config",
    }),
    { kind: "context", contextName: "desktop-linux" },
  );
  assert.deepEqual(
    resolveDockerConnectionSelection({
      DOCKER_CONTEXT: "desktop-linux",
      DOCKER_HOST: "tcp://remote.example:2376",
    }),
    { kind: "context", contextName: "desktop-linux" },
  );
  assert.deepEqual(
    resolveDockerConnectionSelection({
      DOCKER_CONFIG: "C:\\private\\docker-config",
    }),
    { kind: "default-context" },
  );
});

void test("DOCKER_HOST 只接受固定的 Windows 本机 Docker Desktop 命名管道", () => {
  for (const endpoint of [
    "npipe:////./pipe/dockerDesktopLinuxEngine",
    "npipe:////./pipe/docker_engine",
  ]) {
    assert.equal(isLocalDockerEndpoint(endpoint), true);
    assert.deepEqual(resolveDockerConnectionSelection({ DOCKER_HOST: endpoint }), {
      kind: "host",
      endpoint,
    });
  }
  assert.equal(isLocalDockerEndpoint("tcp://remote.example:2376"), false);
  assert.throws(
    () => resolveDockerConnectionSelection({ DOCKER_HOST: "tcp://user:secret@remote:2376" }),
    {
      name: "TypeError",
      message: "DOCKER_HOST 仅允许本机 Docker Desktop Linux 命名管道",
    },
  );
});

void test("Docker Context 名称必须是固定安全字符且不回显输入", () => {
  assert.throws(
    () => resolveDockerConnectionSelection({ DOCKER_CONTEXT: "remote context;secret" }),
    { name: "TypeError", message: "Docker Context 名称无效" },
  );
  assert.throws(
    () => resolveDockerConnectionSelection({ DOCKER_CONTEXT: "remote context;secret" }),
    (error) => !error.message.includes("secret"),
  );
});

void test("Docker 预检错误只输出阶段、退出码及安全系统错误码", () => {
  const message = dockerCommandFailureMessage("Context 端点查询", {
    status: 1,
    stdout: "",
    stderr: "private-token-and-host",
    error: { code: "ENOENT" },
  });
  assert.equal(message, "Docker Context 端点查询失败（退出码 1；系统错误 ENOENT）");
  assert.equal(message.includes("private-token-and-host"), false);
  assert.equal(message.includes("private-token"), false);

  const timeoutMessage = dockerCommandFailureMessage("Engine 版本查询", {
    status: null,
    error: { code: "ETIMEDOUT" },
  });
  assert.equal(timeoutMessage, "Docker Engine 版本查询失败（退出码 未取得；系统错误 ETIMEDOUT）");
});

void test("Docker Compose 版本解析兼容 V2 与功能等价的 V5", () => {
  for (const version of [
    "v2.39.4",
    "2.39.4",
    "v2.0.0",
    "v5.0.0",
    "5.6.0",
    "v5.6.0-desktop.1",
    "v5.6.0-rc.1",
    "v5.6.0+build.7",
  ]) {
    assert.equal(isSupportedComposeVersion(version), true, version);
  }

  for (const version of [
    "",
    "v1.29.2",
    "v3.0.0",
    "v4.0.0",
    "v6.0.0",
    "v5",
    "Docker Compose version v5.6.0",
    "v5.x.y",
  ]) {
    assert.equal(isSupportedComposeVersion(version), false, version);
  }

  assert.match(runner, /"compose",\s*"version",\s*"--short"/u);
  assert.match(runner, /仅支持 Docker Compose V2 或兼容的 V5/u);
});

