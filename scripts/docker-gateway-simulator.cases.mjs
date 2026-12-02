import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const root = new URL("../", import.meta.url);

function read(path) {
  return readFileSync(new URL(path, root), "utf8");
}

const compose = read("deploy/docker/compose.gateway-simulator.yaml");
const dockerfile = read("deploy/docker/Dockerfile.gateway-simulator");
const dockerignore = read(".dockerignore");
const packageJson = JSON.parse(read("package.json"));
const main = read("apps/gateway/src/main.ts");
const scheduled = read("apps/gateway/src/scheduled-gateway.ts");
const driver = read("apps/gateway/src/synthetic-driver.ts");

void test("模拟网关 Compose 只定义一个无网络服务且不暴露宿主资源", () => {
  assert.match(compose, /^name: adui-scada-gateway-simulator$/m);
  assert.deepEqual(compose.match(/^  [a-z][a-z0-9-]*:$/gm), ["  gateway-simulator:"]);
  assert.match(compose, /^    network_mode: none$/m);
  assert.match(compose, /^    read_only: true$/m);
  assert.match(compose, /^    restart: "no"$/m);
  assert.match(compose, /^    stop_grace_period: 5s$/m);
  assert.match(compose, /^    pids_limit: 64$/m);
  assert.match(compose, /^    mem_limit: 128m$/m);
  assert.match(compose, /^    cpus: 0\.5$/m);
  assert.match(compose, /^    cap_drop:\n      - ALL$/m);
  assert.match(compose, /^    security_opt:\n      - no-new-privileges:true$/m);
  assert.match(compose, /^        max-size: 10m$/m);
  assert.match(compose, /^        max-file: "3"$/m);
  assert.doesNotMatch(
    compose,
    /^\s+(?:ports|volumes|environment|env_file|secrets|devices|privileged):/m,
  );
  assert.doesNotMatch(compose, /\$\{[^}]+\}/);
});

void test("模拟网关镜像只复制必要源码并以非 root 用户运行", () => {
  assert.match(dockerfile, /^FROM node:24\.18\.0-bookworm-slim$/m);
  assert.match(dockerfile, /^USER node$/m);
  assert.match(
    dockerfile,
    /^CMD \["node", "apps\/gateway\/src\/main\.ts", "--continuous"\]$/m,
  );
  assert.match(
    dockerfile,
    /^COPY --chown=node:node package\.json \.\/package\.json$/m,
  );
  assert.match(
    dockerfile,
    /^COPY --chown=node:node apps\/gateway\/src\/ \.\/apps\/gateway\/src\/$/m,
  );
  for (const source of [
    "packages/core/src/gateway-acquisition.ts",
    "packages/core/src/gateway-lab-catalog.ts",
    "packages/core/src/tag-definition.ts",
  ]) {
    assert.ok(dockerfile.includes(source), `Dockerfile 未复制必要源文件：${source}`);
  }
  assert.doesNotMatch(dockerfile, /^\s*(?:RUN|ENV|EXPOSE|VOLUME|ENTRYPOINT)\b/m);
  assert.doesNotMatch(dockerfile, /(?:\.env|\.pem|\.key|secret|apps\/server|apps\/web)/i);
  assert.doesNotMatch(dockerfile, /^COPY\s+\.\s+/m);
  assert.match(dockerignore, /^\.env$/m);
  assert.match(dockerignore, /^\.local\/docker\/$/m);
  assert.match(dockerignore, /^\*\*\/\*\.pem$/m);
  assert.match(dockerignore, /^\*\*\/\*\.key$/m);
});

void test("模拟网关命令固定使用独立 Compose 项目且纳入完整质量链", () => {
  const scripts = packageJson.scripts;
  const base = [
    "docker compose",
    "--project-name adui-scada-gateway-simulator",
    "--project-directory deploy/docker",
    "-f deploy/docker/compose.gateway-simulator.yaml",
  ].join(" ");

  assert.equal(packageJson.type, "module");
  assert.equal(packageJson.engines.node, "24.18.0");
  assert.equal(
    scripts["test:docker:gateway"],
    "node --test scripts/docker-gateway-simulator.cases.mjs",
  );
  assert.equal(scripts["docker:gateway:simulator:config"], base + " config --quiet");
  assert.equal(
    scripts["docker:gateway:simulator"],
    "pnpm run docker:gateway:simulator:config && " + base + " up --build --detach",
  );
  assert.equal(
    scripts["docker:gateway:simulator:logs"],
    base + " logs --follow --no-color gateway-simulator",
  );
  assert.equal(
    scripts["docker:gateway:simulator:stop"],
    base + " stop --timeout 5 gateway-simulator",
  );
  assert.equal(
    scripts["docker:gateway:simulator:down"],
    base + " down --remove-orphans",
  );
  assert.doesNotMatch(scripts["docker:gateway:simulator:down"], /(?:-v|--volumes)\b/);
  assert.match(scripts.ready, /pnpm run test:docker:gateway/);
});

void test("模拟入口只实例化合成驱动并保留 SIMULATION 标记", () => {
  assert.match(main, /--continuous/);
  assert.match(main, /new SyntheticGatewayDriver\(\)/);
  assert.doesNotMatch(main, /from\s+["']node:(?:net|tls|http|https)["']/);
  assert.match(scheduled, /SIMULATION/);
  assert.match(driver, /class SyntheticGatewayDriver/);
});
