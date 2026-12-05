import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { preflightMqttLab, validateMqttPreflightConfig } from "./docker-mqtt-lab-preflight.mjs";

const project = "adui-scada-mqtt-lab";
const publisher = "scada_mqtt_publisher_password";
const gateway = "scada_mqtt_gateway_password";
const label = "label=com.docker.compose.project=" + project;

// 按固定 Compose 配置及上游 JSON 字段类型构造替身；不冒充实际 Docker 输出。
function canonicalFixture() {
  const services = {};
  for (const [name, image, profiles, secrets] of [
    ["mqtt-broker", "broker", ["mqtt-acl", "mqtt-acquisition"], [publisher, gateway]],
    ["acl-probe", "acl-probe", ["mqtt-acl"], [publisher, gateway]],
    ["mqtt-publisher", "publisher", ["mqtt-acquisition"], [publisher]],
    ["gateway", "gateway", ["mqtt-acquisition"], [gateway]],
  ]) {
    const broker = name === "mqtt-broker";
    services[name] = {
      image: project + "/" + image + ":local",
      platform: "linux/amd64",
      profiles,
      build: {
        context: "../..",
        dockerfile: broker
          ? "deploy/docker/Dockerfile.mqtt-broker-lab"
          : "deploy/docker/Dockerfile.mqtt-lab",
        ...(broker ? {} : { target: image }),
      },
      command: null,
      entrypoint: broker
        ? ["/bin/sh", "-c", "printf '%s\\n' 'MQTT 实验尚未取得启动准入。' >&2; exit 1"]
        : null,
      user: broker ? "1883:1883" : "1000:1000",
      read_only: true,
      tmpfs: broker
        ? [
            "/tmp:rw,noexec,nosuid,nodev,size=16m,mode=1777",
            "/mosquitto/data:rw,noexec,nosuid,nodev,size=16m,mode=0700,uid=1883,gid=1883",
            "/mosquitto/log:rw,noexec,nosuid,nodev,size=16m,mode=0700,uid=1883,gid=1883",
          ]
        : ["/tmp:rw,noexec,nosuid,nodev,size=64m,mode=1777"],
      cap_drop: ["ALL"],
      security_opt: ["no-new-privileges:true"],
      pids_limit: broker ? 64 : 128,
      mem_limit: broker ? "134217728" : "536870912",
      cpus: broker ? 0.5 : 1,
      init: true,
      restart: "no",
      stop_grace_period: "10s",
      secrets: secrets.map((source) => ({ source })),
      networks: { "mqtt-lab": null },
    };
  }
  return {
    name: project,
    services,
    networks: {
      "mqtt-lab": { name: project + "_mqtt-lab", driver: "bridge", internal: true, ipam: {} },
    },
    secrets: {
      [publisher]: {
        name: project + "_" + publisher,
        file: ".local/mqtt-preflight/publisher-not-created",
      },
      [gateway]: {
        name: project + "_" + gateway,
        file: ".local/mqtt-preflight/gateway-not-created",
      },
    },
  };
}

function fixtureRunner(overrides = {}) {
  const calls = [];
  const outputs = ["x86_64\n", "", "", "", JSON.stringify(canonicalFixture())];
  return {
    calls,
    run: (args, showOutput, timeout) => {
      const index = calls.length;
      calls.push(args);
      assert.equal(showOutput, false);
      assert.equal(timeout, 30000);
      assert.ok(index < outputs.length, "不得执行额外 Docker 命令");
      return overrides[index] ?? { status: 0, stdout: outputs[index] };
    },
  };
}

void test("MQTT 本机预检接受固定规范化模型和明确等价默认表示", () => {
  const model = canonicalFixture();
  validateMqttPreflightConfig(JSON.stringify(model));
  delete model.networks["mqtt-lab"].ipam;
  for (const service of Object.values(model.services)) {
    delete service.command;
    if (service.entrypoint === null) delete service.entrypoint;
    service.mem_limit = Number(service.mem_limit);
    service.networks = { "mqtt-lab": {} };
  }
  validateMqttPreflightConfig(JSON.stringify(model));
});

void test("MQTT 本机预检接受 Compose 自动补全的固定秘密目标", () => {
  const model = canonicalFixture();
  for (const service of Object.values(model.services)) {
    service.secrets = service.secrets.map((secret) => ({
      source: secret.source,
      target: "/run/secrets/" + secret.source,
    }));
  }
  validateMqttPreflightConfig(JSON.stringify(model));
  delete model.services.gateway.secrets[0].target;
  validateMqttPreflightConfig(JSON.stringify(model));
});

void test("MQTT 本机预检不将其他秘密目标或属性视为默认表示", () => {
  for (const secrets of [
    [],
    [null],
    [gateway],
    [{ source: gateway, target: null }],
    [{ source: gateway, target: "" }],
    [{ source: gateway, target: "/run/secrets/" + publisher }],
    [{ source: publisher, target: "/run/secrets/" + publisher }],
    [{ source: gateway, target: "/run/secrets/../secrets/" + gateway }],
    [{ source: gateway, target: "/run/secrets/" + gateway, uid: "0" }],
    [{ source: gateway, target: "/run/secrets/" + gateway, gid: "0" }],
    [{ source: gateway, target: "/run/secrets/" + gateway, mode: 511 }],
    [{ source: gateway }, { source: gateway, target: "/run/secrets/" + gateway }],
  ]) {
    const model = canonicalFixture();
    model.services.gateway.secrets = secrets;
    assert.throws(() => validateMqttPreflightConfig(JSON.stringify(model)), {
      message: "MQTT 预检配置不符合固定契约：gateway；差异字段：secrets",
    });
  }
});

void test("MQTT 本机预检差异诊断只报告固定字段而不回显配置或未知键", () => {
  const model = canonicalFixture();
  const broker = model.services["mqtt-broker"];
  broker.entrypoint = ["不应输出的入口"];
  broker.secrets[0].target = "不应输出的路径";
  broker["不应输出的键"] = "不应输出的值";
  assert.throws(() => validateMqttPreflightConfig(JSON.stringify(model)), {
    message: "MQTT 预检配置不符合固定契约：mqtt-broker；差异字段：entrypoint、secrets、额外字段",
  });
});

void test("MQTT 本机预检拒绝未知项目字段和外部网络", () => {
  for (const mutate of [
    (model) => {
      model.name = "other-project";
    },
    (model) => {
      model.volumes = { production: {} };
    },
    (model) => {
      model.services.extra = {};
    },
    (model) => {
      delete model.services.gateway;
    },
    (model) => {
      model.networks["mqtt-lab"].internal = false;
    },
    (model) => {
      model.networks["mqtt-lab"].external = true;
    },
    (model) => {
      model.networks.external = {};
    },
    (model) => {
      model.networks["mqtt-lab"].ipam = { driver: "other" };
    },
  ]) {
    const model = canonicalFixture();
    mutate(model);
    assert.throws(() => validateMqttPreflightConfig(JSON.stringify(model)), /MQTT 预检配置/u);
  }
});

void test("MQTT 本机预检拒绝端口、挂载、特权和未知执行配置", () => {
  for (const patch of [
    { ports: [{ target: 1883, published: "1883" }] },
    { volumes: [{ type: "bind", source: "/var/run/docker.sock", target: "/var/run/docker.sock" }] },
    { use_api_socket: true },
    { privileged: true },
    { user: "0:0" },
    { read_only: false },
    { cap_drop: [] },
    { cap_add: ["ALL"] },
    { security_opt: [] },
    { restart: "always" },
    { pids_limit: 0 },
    { mem_limit: "0" },
    { cpus: 4 },
    { tmpfs: [] },
    { environment: { SECRET: "不应输出" } },
    { command: ["sh"] },
    { build: { context: "https://example.invalid/repo" } },
    { networks: { "mqtt-lab": null, external: null } },
  ]) {
    const model = canonicalFixture();
    Object.assign(model.services.gateway, patch);
    assert.throws(() => validateMqttPreflightConfig(JSON.stringify(model)), /固定契约：gateway/u);
  }
});

void test("MQTT 本机预检拒绝启动门禁漂移和跨角色秘密文件", () => {
  for (const mutate of [
    (model) => {
      model.services["mqtt-broker"].entrypoint = null;
    },
    (model) => {
      model.services["mqtt-broker"].entrypoint[2] = "exit 0";
    },
    (model) => {
      model.services.gateway.secrets.push({ source: publisher });
    },
    (model) => {
      model.services.gateway.secrets[0].target = "/other";
    },
    (model) => {
      model.secrets[gateway].file = "/other/secret";
    },
    (model) => {
      model.secrets[gateway].environment = "SECRET";
    },
    (model) => {
      model.services["acl-probe"].profiles = ["mqtt-acquisition"];
    },
  ]) {
    const model = canonicalFixture();
    mutate(model);
    assert.throws(() => validateMqttPreflightConfig(JSON.stringify(model)), /MQTT 预检配置/u);
  }
});

void test("MQTT 本机预检仅执行固定五项只读命令且不批准启动", () => {
  const fixture = fixtureRunner();
  assert.deepEqual(preflightMqttLab(fixture.run), {
    status: "PREFLIGHT_PASS",
    serviceCount: 4,
    residualResources: false,
    brokerStarted: false,
    startupAdmitted: false,
  });
  assert.deepEqual(fixture.calls, [
    ["info", "--format", "{{.Architecture}}"],
    ["container", "ls", "--all", "--quiet", "--filter", label],
    ["network", "ls", "--quiet", "--filter", label],
    ["volume", "ls", "--quiet", "--filter", label],
    [
      "compose",
      "--project-name",
      project,
      "--env-file",
      "deploy/docker/mqtt-lab.preflight.env",
      "--file",
      "deploy/docker/compose.mqtt-lab.yaml",
      "--profile",
      "mqtt-acl",
      "--profile",
      "mqtt-acquisition",
      "config",
      "--format",
      "json",
      "--no-path-resolution",
      "--no-env-resolution",
    ],
  ]);
});

void test("MQTT 本机预检遇到非目标架构或残留立即停止且不清理", () => {
  for (const [index, stdout] of [
    [0, "aarch64"],
    [1, "容器"],
    [2, "网络"],
    [3, "卷"],
  ]) {
    const fixture = fixtureRunner({ [index]: { status: 0, stdout } });
    assert.throws(() => preflightMqttLab(fixture.run), /仅允许 Linux AMD64|存在残留/u);
    assert.equal(fixture.calls.length, index + 1);
  }
});

void test("MQTT 本机预检拒绝查询失败和畸形或超限模型且不泄露原始输出", () => {
  for (const result of [
    { status: 1, stdout: "不应输出" },
    { status: 0, stdout: "不应输出", error: new Error("不应输出") },
    { status: null, stdout: "不应输出" },
    { status: 0, stdout: null },
  ]) {
    const fixture = fixtureRunner({ 4: result });
    assert.throws(
      () => preflightMqttLab(fixture.run),
      /^Error: MQTT Docker 只读查询失败：Compose 规范化配置$/u,
    );
  }
  for (const input of [null, "{", "null", "[]", "中".repeat(50000)]) {
    assert.throws(() => validateMqttPreflightConfig(input), /MQTT 预检配置/u);
  }
});

void test("MQTT 本机预检环境仅保存两个固定占位路径", () => {
  const text = readFileSync(
    new URL("../deploy/docker/mqtt-lab.preflight.env", import.meta.url),
    "utf8",
  );
  assert.deepEqual(
    text.split(/\r?\n/u).filter((line) => line && !line.startsWith("#")),
    [
      "SCADA_MQTT_LAB_PUBLISHER_SECRET_FILE=.local/mqtt-preflight/publisher-not-created",
      "SCADA_MQTT_LAB_GATEWAY_SECRET_FILE=.local/mqtt-preflight/gateway-not-created",
    ],
  );
});

void test("MQTT 独立准备项目仅替换项目资源名称和本次秘密文件路径", () => {
  const model = canonicalFixture();
  const sessionProject = project + "-" + "a".repeat(32);
  const files = { [publisher]: "C:/Temp/mqtt/publisher", [gateway]: "C:/Temp/mqtt/gateway" };
  model.name = sessionProject;
  model.networks["mqtt-lab"].name = sessionProject + "_mqtt-lab";
  for (const secret of [publisher, gateway]) {
    model.secrets[secret] = { name: sessionProject + "_" + secret, file: files[secret] };
  }
  validateMqttPreflightConfig(JSON.stringify(model), sessionProject, files);
  assert.throws(() => validateMqttPreflightConfig(JSON.stringify(model)), /项目名称/u);
  model.services["mqtt-broker"].entrypoint = null;
  assert.throws(
    () => validateMqttPreflightConfig(JSON.stringify(model), sessionProject, files),
    /固定契约：mqtt-broker/u,
  );
});

void test("MQTT 独立准备模型拒绝错误项目身份、秘密集合及路径漂移", () => {
  const model = canonicalFixture();
  const sessionProject = project + "-" + "a".repeat(32);
  const files = { [publisher]: "C:/Temp/mqtt/publisher", [gateway]: "C:/Temp/mqtt/gateway" };
  assert.throws(
    () => validateMqttPreflightConfig(JSON.stringify(model), "other", files),
    /独立会话项目/u,
  );
  assert.throws(
    () =>
      validateMqttPreflightConfig(JSON.stringify(model), sessionProject, {
        [publisher]: files[publisher],
      }),
    /秘密文件集合/u,
  );
  assert.throws(
    () => validateMqttPreflightConfig(JSON.stringify(model), project, files),
    /占位秘密文件/u,
  );
  model.name = sessionProject;
  model.networks["mqtt-lab"].name = sessionProject + "_mqtt-lab";
  for (const secret of [publisher, gateway]) {
    model.secrets[secret] = { name: sessionProject + "_" + secret, file: files[secret] };
  }
  model.secrets[gateway].file = files[publisher];
  assert.throws(
    () => validateMqttPreflightConfig(JSON.stringify(model), sessionProject, files),
    /占位秘密文件/u,
  );
});
