import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import {
  assertMultiprotocolStoppedConfirmation,
  runMultiprotocolStoppedCheck,
  validateMultiprotocolStoppedConfig,
} from "./docker-multiprotocol-lab-stopped.mjs";
import { validateMultiprotocolPreflightConfig } from "./docker-multiprotocol-lab-preflight.mjs";

const project = "adui-scada-multiprotocol-lab";
const publisher = "scada_mqtt_publisher_password";
const gateway = "scada_mqtt_gateway_password";
const networks = ["opcua-lab", "modbus-lab", "mqtt-lab"];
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
    "apps/gateway/src/multiprotocol-lab-main.ts",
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

const paths = { publisher: "C:/lab/publisher.invalid", gateway: "C:/lab/gateway.invalid" };
const files = { [publisher]: paths.publisher, [gateway]: paths.gateway };
const fixedProject = project + "-" + "a".repeat(32);
const images = Object.fromEntries(
  roles.map(([role], index) => [role, "sha256:" + String(index + 1).repeat(64)]),
);
const proof = {
  status: "MULTIPROTOCOL_PREFLIGHT_PASS",
  serviceCount: 6,
  networkCount: 3,
  localImageCount: 6,
  images,
  forwardingDisabledInConfig: true,
  residualResources: false,
  containersCreated: false,
  brokerStarted: false,
  startupAdmitted: false,
};

function stoppedModel(name) {
  const model = fixtureModel();
  model.name = name;
  for (const network of networks) model.networks[network].name = name + "_" + network;
  for (const secret of [publisher, gateway]) {
    model.secrets[secret].name = name + "_" + secret;
    model.secrets[secret].file = files[secret];
  }
  return model;
}

// 模拟 Docker 命令及资源副作用；环境文件由实际 Node 文件系统创建和回收。
function fixture(options = {}) {
  const calls = [];
  const containers = new Map();
  const networkObjects = new Map();
  const envPaths = [];
  let leaseReleased = 0;
  let name;
  const networkIds = Object.fromEntries(
    networks.map((network, index) => [network, ["a", "b", "c"][index].repeat(64)]),
  );
  const buildResources = () => {
    const model = fixtureModel();
    for (const network of networks) {
      const id = networkIds[network];
      networkObjects.set(id, {
        Id: id,
        Name: name + "_" + network,
        Driver: "bridge",
        Internal: true,
        Ingress: false,
        Attachable: false,
        EnableIPv6: false,
        Containers: {},
        Labels: { "com.docker.compose.project": name, "com.docker.compose.network": network },
      });
    }
    for (const [index, [role, , memberNetworks, secrets]] of roles.entries()) {
      if (options.partial && index >= 2) break;
      const id = String(index + 1).repeat(64);
      const service = model.services[role];
      containers.set(id, {
        Id: id,
        Image: images[role],
        Name: "/" + name + "-" + role + "-1",
        State: { Status: "created", Running: false, OOMKilled: false },
        Config: {
          User: service.user,
          Entrypoint: service.entrypoint,
          Cmd: null,
          Env: ["PATH=/usr/bin"],
          Labels: {
            "com.docker.compose.project": name,
            "com.docker.compose.service": role,
            "com.docker.compose.oneoff": "False",
          },
        },
        HostConfig: {
          ReadonlyRootfs: true,
          Privileged: false,
          Init: true,
          PublishAllPorts: false,
          NetworkMode: name + "_" + memberNetworks[0],
          CapDrop: ["ALL"],
          SecurityOpt: ["no-new-privileges:true"],
          Memory: Number(service.mem_limit),
          NanoCpus: service.cpus * 1000000000,
          PidsLimit: service.pids_limit,
          RestartPolicy: { Name: "no" },
          Tmpfs: Object.fromEntries(
            service.tmpfs.map((entry) => {
              const separator = entry.indexOf(":");
              return [entry.slice(0, separator), entry.slice(separator + 1)];
            }),
          ),
          PidMode: "",
          UTSMode: "",
          IpcMode: "private",
          Sysctls: service.sysctls,
        },
        NetworkSettings: {
          Networks: Object.fromEntries(
            memberNetworks.map((network) => [name + "_" + network, { NetworkID: "" }]),
          ),
        },
        Mounts: secrets.map((secret) => ({
          Type: "bind",
          Source: files[secret],
          Destination: "/run/secrets/" + secret,
          RW: false,
        })),
      });
    }
    options.mutate?.(containers, networkObjects);
  };
  const run = (args, showOutput, timeout) => {
    calls.push(args);
    assert.equal(showOutput, false);
    const success = (stdout = "") => ({ status: 0, stdout });
    if (args[0] === "compose") {
      name = args[args.indexOf("--project-name") + 1];
      const path = args[args.indexOf("--env-file") + 1];
      assert.match(name, /^adui-scada-multiprotocol-lab-[0-9a-f]{32}$/u);
      assert.equal(
        readFileSync(path, "utf8"),
        "SCADA_MQTT_LAB_PUBLISHER_SECRET_FILE='" +
          paths.publisher +
          "'\n" +
          "SCADA_MQTT_LAB_GATEWAY_SECRET_FILE='" +
          paths.gateway +
          "'\n",
      );
      envPaths.push(path);
      if (args.includes("config")) {
        assert.equal(timeout, 30000);
        const model = stoppedModel(name);
        options.config?.(model);
        return success(JSON.stringify(model));
      }
      assert.deepEqual(args.slice(-5), [
        "create",
        "--no-build",
        "--pull",
        "never",
        "--no-recreate",
      ]);
      assert.equal(timeout, 120000);
      buildResources();
      return options.partial ? { status: 1, stdout: "不应输出的创建异常" } : success();
    }
    assert.equal(timeout, 30000);
    const [kind, action, id] = args;
    const store = kind === "container" ? containers : networkObjects;
    if (action === "ls") {
      const filter = args.at(-1);
      if (kind === "volume") return success();
      if (options.prior && filter === "name=" + project) return success("f".repeat(64));
      const ids = [...store.keys()].filter(
        (key) => !filter.startsWith("id=") || filter === "id=" + key,
      );
      return success(ids.join("\n"));
    }
    if (action === "inspect") {
      if (kind === "image")
        return success(JSON.stringify([{ Id: id, Config: { Env: ["PATH=/usr/bin"] } }]));
      assert.ok(store.has(id), "仅检查存在的实验对象");
      return success(JSON.stringify([store.get(id)]));
    }
    assert.equal(action, "rm", "禁止启动、强制清理或其他 Docker 命令");
    assert.equal(args.length, 3);
    if (options.failRemove === id) return { status: 1, stdout: "不应输出的回收异常" };
    assert.ok(store.delete(id));
    return success();
  };
  const deps = {
    preflight: () => ({ ...proof, ...options.proof }),
    validateFixed: validateMultiprotocolPreflightConfig,
    createLease: () => ({
      paths,
      release: () => {
        leaseReleased += 1;
      },
    }),
  };
  return {
    run,
    deps,
    calls,
    containers,
    networkObjects,
    envPaths,
    leaseReleased: () => leaseReleased,
  };
}

function assertReclaimed(f) {
  assert.equal(f.containers.size, 0);
  assert.equal(f.networkObjects.size, 0);
  assert.equal(f.leaseReleased(), 1);
  assert.ok(f.envPaths.every((path) => !existsSync(path)));
}

void test("联合停止态仅允许 Windows 唯一显式确认", () => {
  assert.doesNotThrow(() =>
    assertMultiprotocolStoppedConfirmation(["--confirm-multiprotocol-stopped"], "win32"),
  );
  assert.throws(() => assertMultiprotocolStoppedConfirmation([], "win32"), /显式确认/u);
  assert.throws(
    () =>
      assertMultiprotocolStoppedConfirmation(["--confirm-multiprotocol-stopped", "--run"], "win32"),
    /显式确认/u,
  );
  assert.throws(
    () => assertMultiprotocolStoppedConfirmation(["--confirm-multiprotocol-stopped"], "linux"),
    /显式确认/u,
  );
});

void test("随机项目仅允许精确秘密路径并继续完整拒绝态模型校验", () => {
  const model = stoppedModel(fixedProject);
  assert.doesNotThrow(() =>
    validateMultiprotocolStoppedConfig(
      JSON.stringify(model),
      fixedProject,
      files,
      validateMultiprotocolPreflightConfig,
    ),
  );
  for (const mutate of [
    (value) => {
      value.secrets[publisher].file = "C:/other";
    },
    (value) => {
      value.networks["mqtt-lab"].name = "other";
    },
    (value) => {
      value.services.gateway.entrypoint = ["node"];
    },
    (value) => {
      value.services["opcua-simulator"].networks["mqtt-lab"] = null;
    },
  ]) {
    const candidate = stoppedModel(fixedProject);
    mutate(candidate);
    assert.throws(
      () =>
        validateMultiprotocolStoppedConfig(
          JSON.stringify(candidate),
          fixedProject,
          files,
          validateMultiprotocolPreflightConfig,
        ),
      /三协议联合/u,
    );
  }
});

void test("联合停止态实际环境文件和六容器三网络台账按身份回收", () => {
  const f = fixture();
  const result = runMultiprotocolStoppedCheck(f.run, f.deps);
  assert.deepEqual(result, {
    status: "MULTIPROTOCOL_STOPPED_PASS",
    serviceCount: 6,
    networkCount: 3,
    forwardingDisabledInConfig: true,
    brokerStarted: false,
    startupAdmitted: false,
    resourcesReclaimed: true,
    placeholdersReclaimed: true,
  });
  const removed = f.calls.filter((args) => args[1] === "rm");
  assert.deepEqual(
    removed.map((args) => args[0]),
    [
      "container",
      "container",
      "container",
      "container",
      "container",
      "container",
      "network",
      "network",
      "network",
    ],
  );
  assertReclaimed(f);
});

void test("预检失败不创建占位文件或 Docker 资源", () => {
  const f = fixture({ proof: { startupAdmitted: true } });
  assert.throws(() => runMultiprotocolStoppedCheck(f.run, f.deps), /只读预检/u);
  assert.equal(f.calls.length, 0);
  assert.equal(f.leaseReleased(), 0);
});

void test("规范化配置漂移和前次具名残留均阻断创建", () => {
  for (const options of [
    {
      config: (model) => {
        model.services.gateway.privileged = true;
      },
    },
    { prior: true },
  ]) {
    const f = fixture(options);
    assert.throws(() => runMultiprotocolStoppedCheck(f.run, f.deps), /规范化配置|创建前残留/u);
    assert.ok(!f.calls.some((args) => args.includes("create")));
    assertReclaimed(f);
  }
});

void test("容器网络、转发、额外挂载及网络成员漂移均拒绝", () => {
  for (const mutate of [
    (c) => {
      c.get("1".repeat(64)).NetworkSettings.Networks.foreign = { NetworkID: "" };
    },
    (c) => {
      c.get("6".repeat(64)).HostConfig.Sysctls["net.ipv4.ip_forward"] = "1";
    },
    (c) => {
      c.get("1".repeat(64)).Mounts.push({ Type: "bind", Destination: "/tmp/extra", RW: true });
    },
    (c, n) => {
      n.get("a".repeat(64)).Containers["3".repeat(64)] = {};
    },
  ]) {
    const f = fixture({ mutate });
    assert.throws(() => runMultiprotocolStoppedCheck(f.run, f.deps), /停止态隔离核验/u);
    // 连接仍存在的网络必须保留，其他安全归属资源继续尝试回收。
    assert.equal(f.containers.size, 0);
    assert.equal(f.leaseReleased(), 1);
    assert.ok(f.envPaths.every((path) => !existsSync(path)));
  }
});

void test("镜像替换和运行中容器不会被自动删除", () => {
  for (const mutate of [
    (c) => {
      c.get("1".repeat(64)).Image = "sha256:" + "f".repeat(64);
    },
    (c) => {
      c.get("1".repeat(64)).State = { Status: "running", Running: true, OOMKilled: false };
    },
  ]) {
    const f = fixture({ mutate });
    assert.throws(() => runMultiprotocolStoppedCheck(f.run, f.deps), /三协议联合停止态/u);
    assert.ok(f.containers.has("1".repeat(64)));
    assert.ok(!f.calls.some((args) => args[1] === "rm" && args[2] === "1".repeat(64)));
    assert.equal(f.leaseReleased(), 1);
  }
});

void test("部分创建失败仍回收已确认资源且不报告成功", () => {
  const f = fixture({ partial: true });
  assert.throws(() => runMultiprotocolStoppedCheck(f.run, f.deps), {
    message: "三协议联合停止态：停止态创建",
  });
  assertReclaimed(f);
});

void test("删除失败继续独立回收且诊断不泄露原始异常", () => {
  const f = fixture({ failRemove: "1".repeat(64) });
  assert.throws(() => runMultiprotocolStoppedCheck(f.run, f.deps), {
    message: "三协议联合停止态：资源回收：opcua-simulator；资源残留：container",
  });
  assert.equal(f.containers.size, 1);
  assert.equal(f.networkObjects.size, 0);
  assert.equal(f.leaseReleased(), 1);
  assert.ok(f.envPaths.every((path) => !existsSync(path)));
});
