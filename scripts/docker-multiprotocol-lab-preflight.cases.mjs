import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  assertMultiprotocolPreflightConfirmation,
  preflightMultiprotocolLab,
  validateMultiprotocolPreflightConfig,
} from "./docker-multiprotocol-lab-preflight.mjs";

const project = "adui-scada-multiprotocol-lab";
const publisher = "scada_mqtt_publisher_password";
const gateway = "scada_mqtt_gateway_password";
const networks = ["opcua-lab", "modbus-lab", "mqtt-lab"];
const brokerId = "sha256:f1aaf11dabef92f8719302e4fedfff6eb85a497ef98740638f87ddf9e2323b42";
const roles = [
  [
    "opcua-simulator",
    "adui-scada-opcua-lab/opcua-simulator:local",
    [networks[0]],
    [],
    "apps/opcua-simulator/src/server-main.mjs",
  ],
  [
    "modbus-simulator",
    "adui-scada-modbus-lab/modbus-simulator:local",
    [networks[1]],
    [],
    "apps/modbus-simulator/src/server-main.mjs",
  ],
  ["mqtt-broker", "adui-scada-mqtt-lab/broker:local", [networks[2]], [publisher, gateway], null],
  [
    "acl-probe",
    "adui-scada-mqtt-lab/acl-probe:local",
    [networks[2]],
    [publisher, gateway],
    "apps/mqtt-simulator/src/acl-probe-main.mjs",
  ],
  [
    "mqtt-publisher",
    "adui-scada-mqtt-lab/publisher:local",
    [networks[2]],
    [publisher],
    "apps/mqtt-simulator/src/publisher-main.mjs",
  ],
  [
    "gateway",
    project + "/gateway:local",
    networks,
    [gateway],
    "apps/gateway/src/multiprotocol-lab-entry.sh",
  ],
];

// 构造规范化模型替身，不将其当成真实 Compose 输出。
function fixtureModel() {
  const services = Object.fromEntries(
    roles.map(([name, image, memberNetworks, secrets]) => {
      const broker = name === "mqtt-broker";
      const joint = name === "gateway";
      return [
        name,
        {
          image,
          platform: "linux/amd64",
          profiles: ["multiprotocol"],
          pull_policy: "never",
          entrypoint: [
            "/bin/sh",
            "-c",
            "printf '%s\\n' '三协议联合实验尚未取得运行准入。' >&2; exit 1",
          ],
          command: null,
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
          pids_limit: broker ? 64 : joint ? 192 : 128,
          mem_limit: broker ? "134217728" : joint ? "1073741824" : "536870912",
          cpus: broker ? 0.5 : joint ? 2 : 1,
          init: true,
          restart: "no",
          stop_grace_period: "10s",
          ...(secrets.length ? { secrets: secrets.map((source) => ({ source })) } : {}),
          ...(joint
            ? { sysctls: { "net.ipv4.ip_forward": "0", "net.ipv6.conf.all.forwarding": "0" } }
            : {}),
          networks: Object.fromEntries(memberNetworks.map((network) => [network, null])),
        },
      ];
    }),
  );
  return {
    name: project,
    services,
    networks: Object.fromEntries(
      networks.map((network) => [
        network,
        { name: project + "_" + network, driver: "bridge", internal: true, ipam: {} },
      ]),
    ),
    secrets: {
      [publisher]: {
        name: project + "_" + publisher,
        file: ".local/multiprotocol-preflight/publisher-not-created",
      },
      [gateway]: {
        name: project + "_" + gateway,
        file: ".local/multiprotocol-preflight/gateway-not-created",
      },
    },
  };
}

function fixtureRunner(options = {}) {
  const calls = [];
  let brokerReviews = 0;
  const run = (args, showOutput, timeout) => {
    assert.equal(showOutput, false);
    assert.equal(timeout, 30000);
    calls.push(args);
    if (options.reply) {
      const response = options.reply(args);
      if (response !== undefined) return response;
    }
    if (args[0] === "info") return { status: 0, stdout: "x86_64\n" };
    if (args[1] === "ls") return { status: 0, stdout: "" };
    if (args[0] === "compose") return { status: 0, stdout: JSON.stringify(fixtureModel()) };
    assert.deepEqual(args.slice(0, 2), ["image", "inspect"]);
    const index = roles.findIndex((role) => role[1] === args[2]);
    assert.ok(index >= 0 && index !== 2, "不得绕开固定 Broker 核查或检查其他镜像");
    const role = roles[index];
    const image = {
      Id: "sha256:" + String(index + 1).repeat(64),
      Os: "linux",
      Architecture: "amd64",
      RepoTags: [role[1]],
      Config: {
        User: index < 2 ? "node" : "1000:1000",
        Entrypoint: ["docker-entrypoint.sh"],
        Cmd: index === 5 ? ["/bin/sh", role[4], "--confirm-multiprotocol-lab"] : ["node", role[4]],
        Volumes: null,
      },
    };
    options.mutateImage?.(image, role[0]);
    return { status: 0, stdout: JSON.stringify([image]) };
  };
  const review = (actualRun) => {
    assert.equal(actualRun, run);
    brokerReviews += 1;
    return {
      status: "ADMISSION_BLOCKED",
      riskAccepted: true,
      acceptedRiskCount: 22,
      localIdentityVerified: true,
      localImageId: brokerId,
      riskAcceptanceImageId: brokerId,
      platform: "linux/amd64",
      brokerStarted: false,
      startupAdmitted: false,
      ...options.broker,
    };
  };
  return { run, review, calls, brokerReviews: () => brokerReviews };
}

void test("三协议联合预检仅允许 Windows 本机唯一显式确认", () => {
  assert.doesNotThrow(() =>
    assertMultiprotocolPreflightConfirmation(["--confirm-multiprotocol-preflight"], "win32"),
  );
  for (const args of [[], ["--confirm-multiprotocol-preflight", "--run"], ["--run"]]) {
    assert.throws(() => assertMultiprotocolPreflightConfirmation(args, "win32"), /显式确认/u);
  }
  assert.throws(
    () => assertMultiprotocolPreflightConfirmation(["--confirm-multiprotocol-preflight"], "linux"),
    /显式确认/u,
  );
});

void test("三协议联合预检接受固定六服务三网络及等价默认表示", () => {
  const model = fixtureModel();
  validateMultiprotocolPreflightConfig(JSON.stringify(model));
  for (const service of Object.values(model.services)) {
    delete service.command;
    service.mem_limit = Number(service.mem_limit);
    service.networks = Object.fromEntries(Object.keys(service.networks).map((name) => [name, {}]));
    if (service.secrets)
      service.secrets = service.secrets.map(({ source }) => ({
        source,
        target: "/run/secrets/" + source,
      }));
  }
  delete model.networks["mqtt-lab"].ipam;
  model.services.gateway.sysctls = { "net.ipv4.ip_forward": 0, "net.ipv6.conf.all.forwarding": 0 };
  validateMultiprotocolPreflightConfig(JSON.stringify(model));
});

void test("三协议联合预检拒绝协议网络串线、外部网络、额外地址及转发", () => {
  for (const mutate of [
    (model) => {
      model.services["opcua-simulator"].networks["mqtt-lab"] = null;
    },
    (model) => {
      delete model.services.gateway.networks["modbus-lab"];
    },
    (model) => {
      model.networks["opcua-lab"].internal = false;
    },
    (model) => {
      model.networks["modbus-lab"].external = true;
    },
    (model) => {
      model.networks["mqtt-lab"].ipam = { config: [{ subnet: "10.0.0.0/24" }] };
    },
    (model) => {
      model.services.gateway.sysctls["net.ipv4.ip_forward"] = "1";
    },
    (model) => {
      model.services.gateway.sysctls["net.ipv6.conf.all.forwarding"] = "1";
    },
    (model) => {
      model.services.gateway.networks["mqtt-lab"] = { aliases: ["opcua-simulator"] };
    },
    (model) => {
      model.services.extra = {};
    },
  ]) {
    const model = fixtureModel();
    mutate(model);
    assert.throws(
      () => validateMultiprotocolPreflightConfig(JSON.stringify(model)),
      /联合预检未通过/u,
    );
  }
});

void test("三协议联合预检禁止启动入口覆盖、宿主挂载、特权与自动拉取", () => {
  for (const patch of [
    { entrypoint: ["/bin/sh"] },
    { command: ["--run"] },
    { pull_policy: "always" },
    { build: { context: "../.." } },
    { ports: [{ target: 1883, published: "1883" }] },
    { volumes: [{ source: "/var/run/docker.sock", target: "/var/run/docker.sock" }] },
    { privileged: true },
    { cap_add: ["NET_ADMIN"] },
    { user: "0:0" },
    { read_only: false },
    { network_mode: "host" },
    { restart: "always" },
    { mem_limit: "2147483648" },
    { pids_limit: 0 },
    { environment: { PASSWORD: "不应输出的秘密" } },
  ]) {
    const model = fixtureModel();
    Object.assign(model.services.gateway, patch);
    assert.throws(() => validateMultiprotocolPreflightConfig(JSON.stringify(model)), {
      message: "三协议联合预检未通过：固定服务：gateway",
    });
  }
});

void test("三协议联合预检拒绝跨角色秘密、路径漂移与额外挂载属性", () => {
  for (const mutate of [
    (model) => {
      model.secrets[publisher].file = ".local/other";
    },
    (model) => {
      model.services["opcua-simulator"].secrets = [{ source: publisher }];
    },
    (model) => {
      model.services.gateway.secrets.push({ source: publisher });
    },
    (model) => {
      model.services.gateway.secrets[0].target = "/tmp/secret";
    },
    (model) => {
      model.services.gateway.secrets[0].mode = 511;
    },
  ]) {
    const model = fixtureModel();
    mutate(model);
    assert.throws(
      () => validateMultiprotocolPreflightConfig(JSON.stringify(model)),
      /联合预检未通过/u,
    );
  }
});

void test("三协议联合预检拒绝畸形或超限配置且不回显未知字段", () => {
  for (const input of ["不应输出的配置", "null", "[]", "中".repeat(50000)]) {
    assert.throws(
      () => validateMultiprotocolPreflightConfig(input),
      (error) => !error.message.includes("不应输出"),
    );
  }
  const model = fixtureModel();
  model["不应输出的键"] = "不应输出的值";
  assert.throws(() => validateMultiprotocolPreflightConfig(JSON.stringify(model)), {
    message: "三协议联合预检未通过：项目额外字段",
  });
});

void test("三协议联合预检只读取固定项目、规范化模型及六个本地镜像", () => {
  const f = fixtureRunner();
  const result = preflightMultiprotocolLab(f.run, f.review);
  assert.deepEqual(f.calls.slice(0, 8), [
    ["info", "--format", "{{.Architecture}}"],
    ["container", "ls", "--all", "--quiet", "--filter", "name=" + project],
    [
      "container",
      "ls",
      "--all",
      "--quiet",
      "--filter",
      "label=com.docker.compose.project=" + project,
    ],
    ["network", "ls", "--quiet", "--filter", "name=" + project],
    ["network", "ls", "--quiet", "--filter", "label=com.docker.compose.project=" + project],
    ["volume", "ls", "--quiet", "--filter", "name=" + project],
    ["volume", "ls", "--quiet", "--filter", "label=com.docker.compose.project=" + project],
    [
      "compose",
      "--project-name",
      project,
      "--env-file",
      "deploy/docker/multiprotocol-lab.preflight.env",
      "--file",
      "deploy/docker/compose.multiprotocol-lab.yaml",
      "--profile",
      "multiprotocol",
      "config",
      "--format",
      "json",
      "--no-path-resolution",
      "--no-env-resolution",
    ],
  ]);
  assert.deepEqual(
    f.calls.slice(8),
    roles.filter((role) => role[0] !== "mqtt-broker").map((role) => ["image", "inspect", role[1]]),
  );
  assert.equal(f.brokerReviews(), 1);
  assert.equal(result.status, "MULTIPROTOCOL_PREFLIGHT_PASS");
  assert.equal(result.serviceCount, 6);
  assert.equal(result.networkCount, 3);
  assert.equal(result.localImageCount, 6);
  assert.equal(result.images["mqtt-broker"], brokerId);
  assert.equal(result.forwardingDisabledInConfig, true);
  assert.equal(result.residualResources, false);
  assert.equal(result.containersCreated, false);
  assert.equal(result.brokerStarted, false);
  assert.equal(result.startupAdmitted, false);
  assert.ok(Object.isFrozen(result) && Object.isFrozen(result.images));
});

void test("三协议联合预检残留、引擎或查询失败时不继续检查镜像", () => {
  for (const [match, response] of [
    [(args) => args[0] === "info", { status: 0, stdout: "arm64" }],
    [(args) => args[0] === "container", { status: 0, stdout: "不应输出的容器" }],
    [(args) => args[0] === "network", { status: 1, stdout: "不应输出的网络" }],
    [(args) => args[0] === "volume", { status: 0, stdout: "", error: new Error("不应输出的错误") }],
    [(args) => args[0] === "compose", { status: 0, stdout: "中".repeat(50000) }],
  ]) {
    const f = fixtureRunner({ reply: (args) => (match(args) ? response : undefined) });
    assert.throws(
      () => preflightMultiprotocolLab(f.run, f.review),
      (error) => !error.message.includes("不应输出"),
    );
    assert.equal(f.brokerReviews(), 0);
    assert.ok(!f.calls.some((args) => args[0] === "image"));
  }
});

void test("三协议联合预检拒绝 Broker 风险范围变化及镜像配置漂移", () => {
  for (const broker of [
    { riskAccepted: false },
    { localImageId: "sha256:" + "b".repeat(64) },
    { acceptedRiskCount: 0 },
    { startupAdmitted: true },
  ]) {
    const f = fixtureRunner({ broker });
    assert.throws(() => preflightMultiprotocolLab(f.run, f.review), /固定 Broker 风险范围/u);
    assert.ok(!f.calls.some((args) => args[0] === "image"));
  }
  for (const mutate of [
    (image) => {
      image.Id = "sha256:invalid";
    },
    (image) => {
      image.Architecture = "arm64";
    },
    (image) => {
      image.Config.User = "0:0";
    },
    (image) => {
      image.Config.Entrypoint = ["/bin/sh"];
    },
    (image) => {
      image.Config.Cmd = ["node", "apps/gateway/src/mqtt-lab-main.ts"];
    },
    (image) => {
      image.Config.Cmd = [
        "node",
        "apps/gateway/src/multiprotocol-lab-main.ts",
        "--confirm-multiprotocol-lab",
      ];
    },
    (image) => {
      image.Config.Volumes = { "/data": {} };
    },
    (image) => {
      image.RepoTags = ["other:local"];
    },
    (image) => {
      image.Id = brokerId;
    },
  ]) {
    const f = fixtureRunner({
      mutateImage: (image, name) => {
        if (name === "gateway") mutate(image);
      },
    });
    assert.throws(() => preflightMultiprotocolLab(f.run, f.review), /联合预检未通过/u);
  }
});

void test("三协议联合构建目标只复用 Gateway 生产依赖与固定占位路径", () => {
  const dockerfile = readFileSync(
    new URL("../deploy/docker/Dockerfile.mqtt-lab", import.meta.url),
    "utf8",
  );
  assert.ok(
    dockerfile.endsWith(
      'FROM gateway AS multiprotocol-gateway\nCMD ["/bin/sh", "apps/gateway/src/multiprotocol-lab-entry.sh", "--confirm-multiprotocol-lab"]\n',
    ),
  );
  const env = readFileSync(
    new URL("../deploy/docker/multiprotocol-lab.preflight.env", import.meta.url),
    "utf8",
  );
  assert.deepEqual(
    env.split(/\r?\n/u).filter((line) => line && !line.startsWith("#")),
    [
      "SCADA_MQTT_LAB_PUBLISHER_SECRET_FILE=.local/multiprotocol-preflight/publisher-not-created",
      "SCADA_MQTT_LAB_GATEWAY_SECRET_FILE=.local/multiprotocol-preflight/gateway-not-created",
    ],
  );
});

void test("联合 Gateway 固定启动脚本独占证据通道并保持进程退出语义", () => {
  const launcher = readFileSync(
    new URL("../apps/gateway/src/multiprotocol-lab-entry.sh", import.meta.url),
    "utf8",
  );
  const main = readFileSync(
    new URL("../apps/gateway/src/multiprotocol-lab-main.ts", import.meta.url),
    "utf8",
  );
  assert.match(launcher, /if \[ "\$#" -ne 1 \]/u);
  assert.ok(
    launcher.includes(
      "--confirm-multiprotocol-lab|--confirm-multiprotocol-fault-opcua|--confirm-multiprotocol-fault-modbus|--confirm-multiprotocol-fault-mqtt) ;;",
    ),
  );
  assert.ok(
    launcher.endsWith('exec node apps/gateway/src/multiprotocol-lab-main.ts "$1" 3>&1 1>&2\n'),
  );
  assert.ok(
    launcher.includes(
      "--confirm-multiprotocol-read-fault-opcua|--confirm-multiprotocol-read-fault-modbus|--confirm-multiprotocol-read-fault-mqtt) ;;",
    ),
  );
  assert.ok(main.includes('process.on("SIGUSR2", acknowledgeHostAction)'));
  assert.ok(main.includes('process.off("SIGUSR2", acknowledgeHostAction)'));
  assert.match(main, /write\(3, bytes, offset, bytes\.length - offset, null,/u);
  assert.doesNotMatch(main, /write\(1,/u);
});
