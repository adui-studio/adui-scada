import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const compose = read("deploy/docker/compose.mqtt-lab.yaml").replaceAll("\r\n", "\n");
const dockerfile = read("deploy/docker/Dockerfile.mqtt-lab");
const aclEntry = read("apps/mqtt-simulator/src/acl-probe-main.mjs");
const publisherEntry = read("apps/mqtt-simulator/src/publisher-main.mjs");
const gatewayEntry = read("apps/gateway/src/mqtt-lab-main.ts");
const publisherSecret = "scada_mqtt_publisher_password";
const gatewaySecret = "scada_mqtt_gateway_password";

function service(name) {
  const lines = compose.split(/\r?\n/u);
  const start = lines.indexOf("  " + name + ":");
  assert.ok(start >= 0, "必须存在固定实验服务");
  const next = lines.findIndex((line, index) => index > start && /^(?:  \S|\S)/u.test(line));
  return lines.slice(start + 1, next < 0 ? undefined : next).join("\n");
}

function serviceSecrets(block) {
  const lines = block.split("\n");
  const start = lines.indexOf("    secrets:");
  assert.ok(start >= 0);
  const values = [];
  for (let index = start + 1; lines[index]?.startsWith("      - "); index += 1) {
    values.push(lines[index].trim().slice(2));
  }
  return values;
}

void test("MQTT 编排只包含固定四服务及独立两阶段，不默认启动", () => {
  const services = compose.split("\nservices:\n")[1].split("\nnetworks:\n")[0];
  assert.deepEqual(
    [...services.matchAll(/^  ([a-z-]+):\r?$/gmu)].map((match) => match[1]),
    ["mqtt-broker", "acl-probe", "mqtt-publisher", "gateway"],
  );
  assert.match(service("mqtt-broker"), /profiles: \["mqtt-acl", "mqtt-acquisition"\]/u);
  assert.match(service("acl-probe"), /profiles: \["mqtt-acl"\]/u);
  for (const name of ["mqtt-publisher", "gateway"]) {
    assert.match(service(name), /profiles: \["mqtt-acquisition"\]/u);
  }
});

void test("MQTT 编排保留未获准 Broker 的确定性拒绝入口", () => {
  assert.match(service("mqtt-broker"), /entrypoint:\s+- \/bin\/sh\s+- -c\s+- ".*exit 1"/u);
  assert.match(service("mqtt-broker"), /dockerfile: deploy\/docker\/Dockerfile\.mqtt-broker-lab/u);
  assert.match(service("mqtt-broker"), /user: "1883:1883"/u);
  assert.match(service("mqtt-broker"), /MQTT 实验尚未取得启动准入/u);
});

void test("MQTT 编排仅使用 internal 网络、非特权只读容器和有界资源", () => {
  assert.match(compose, /networks:\s+  mqtt-lab:\s+    driver: bridge\s+    internal: true/u);
  assert.doesNotMatch(
    compose,
    /^\s*(?:ports|volumes|network_mode|privileged|devices|pid|ipc|extra_hosts|env_file|environment):/mu,
  );
  assert.doesNotMatch(compose, /docker\.sock/u);
  for (const name of ["mqtt-broker", "acl-probe", "mqtt-publisher", "gateway"]) {
    const block = service(name);
    for (const expected of [
      "platform: linux/amd64",
      "read_only: true",
      'cap_drop: ["ALL"]',
      'security_opt: ["no-new-privileges:true"]',
      'restart: "no"',
      "init: true",
      "pids_limit:",
      "mem_limit:",
      "cpus:",
      "stop_grace_period: 10s",
    ])
      assert.ok(block.includes(expected), "缺少容器隔离或资源门禁");
    assert.match(block, /networks:\s+      - mqtt-lab/u);
    assert.match(block, /\/tmp:rw,noexec,nosuid,nodev,size=/u);
    if (name !== "mqtt-broker") assert.match(block, /user: "1000:1000"/u);
  }
  for (const path of ["/mosquitto/data:", "/mosquitto/log:"]) {
    assert.ok(
      service("mqtt-broker").includes(
        path + "rw,noexec,nosuid,nodev,size=16m,mode=0700,uid=1883,gid=1883",
      ),
    );
  }
});

void test("MQTT 编排只将固定秘密文件授予必要角色，不嵌入口令", () => {
  assert.deepEqual(serviceSecrets(service("mqtt-broker")), [publisherSecret, gatewaySecret]);
  assert.deepEqual(serviceSecrets(service("acl-probe")), [publisherSecret, gatewaySecret]);
  assert.deepEqual(serviceSecrets(service("mqtt-publisher")), [publisherSecret]);
  assert.deepEqual(serviceSecrets(service("gateway")), [gatewaySecret]);
  assert.match(compose, /file: \$\{SCADA_MQTT_LAB_PUBLISHER_SECRET_FILE:\?/u);
  assert.match(compose, /file: \$\{SCADA_MQTT_LAB_GATEWAY_SECRET_FILE:\?/u);
  assert.equal(
    read("deploy/docker/mqtt-lab.env")
      .split(/\r?\n/u)
      .filter((line) => line.trim() && !line.startsWith("#")).length,
    0,
  );
  assert.ok(read(".dockerignore").split(/\r?\n/u).includes(".local"));
});

void test("MQTT 客户端镜像固定工具链且分离模拟器和 Gateway 源码", () => {
  assert.match(dockerfile, /FROM node:24\.18\.0-bookworm@sha256:[0-9a-f]{64} AS build/u);
  assert.match(dockerfile, /FROM node:24\.18\.0-bookworm-slim@sha256:[0-9a-f]{64} AS runtime/u);
  assert.match(dockerfile, /pnpm@12\.23\.0/u);
  assert.match(
    dockerfile,
    /pnpm install --prod --filter @adui\/scada-gateway --filter @adui\/scada-mqtt-simulator --frozen-lockfile --ignore-scripts/u,
  );
  assert.match(dockerfile, /USER 1000:1000/u);
  for (const [target, entry] of [
    ["publisher", "apps/mqtt-simulator/src/publisher-main.mjs"],
    ["acl-probe", "apps/mqtt-simulator/src/acl-probe-main.mjs"],
    ["gateway", "apps/gateway/src/mqtt-lab-main.ts"],
  ]) {
    assert.ok(dockerfile.includes('CMD ["node", "' + entry + '"]'));
    assert.ok(
      service(target === "publisher" ? "mqtt-publisher" : target).includes("target: " + target),
    );
  }
  assert.doesNotMatch(dockerfile.split("FROM runtime AS gateway")[1], /apps\/mqtt-simulator/u);
});

void test("MQTT ACL 真实 SDK 入口只读固定秘密文件并输出脱敏证据", () => {
  assert.match(aclEntry, /import \{ connect \} from "mqtt"/u);
  assert.match(aclEntry, /process\.argv\.length !== 2/u);
  assert.ok(aclEntry.includes('readFile("/run/secrets/' + publisherSecret + '", "utf8")'));
  assert.ok(aclEntry.includes('readFile("/run/secrets/' + gatewaySecret + '", "utf8")'));
  assert.match(aclEntry, /runMqttLabAclProbe\(connect, publisherPassword, gatewayPassword\)/u);
  assert.match(aclEntry, /mode: "SIMULATION", transport: "MQTT", aclVerification/u);
  assert.match(aclEntry, /process\.exitCode = 1/u);
  assert.doesNotMatch(aclEntry, /process\.env|console\.|catch\s*\(/u);
  assert.ok(publisherEntry.includes("/run/secrets/" + publisherSecret));
  assert.ok(!publisherEntry.includes("/run/secrets/" + gatewaySecret));
  assert.ok(gatewayEntry.includes("/run/secrets/" + gatewaySecret));
  assert.ok(!gatewayEntry.includes("/run/secrets/" + publisherSecret));
});

void test("Sparkplug 客户端镜像复用固定依赖层且默认不授权连接", () => {
  const stages = dockerfile.split(/^FROM /mu);
  for (const [base, target, entry] of [
    ["simulator-runtime", "sparkplug-edge", "apps/mqtt-simulator/src/sparkplug-client-main.mjs"],
    ["gateway", "sparkplug-gateway", "apps/gateway/src/sparkplug-client-main.mjs"],
  ]) {
    const stage = stages.find((value) => value.startsWith(base + " AS " + target + "\n"));
    assert.ok(stage);
    assert.equal(
      stage
        .split(/\r?\n/u)
        .filter((line) => /^(?:COPY|CMD) /u.test(line))
        .join("\n"),
      "COPY --from=build --chown=node:node /workspace/scripts/sparkplug-client-session.mjs /workspace/scripts/sparkplug-client-session.mjs\n" +
        'CMD ["node", "' +
        entry +
        '"]',
    );
    assert.doesNotMatch(stage, /--confirm-sparkplug-client-candidate|^USER |^ENTRYPOINT |^ENV /mu);
  }
  assert.ok(stages.at(-1)?.startsWith("gateway AS multiprotocol-gateway\n"));
  assert.doesNotMatch(compose, /sparkplug-edge|sparkplug-gateway/u);
});
