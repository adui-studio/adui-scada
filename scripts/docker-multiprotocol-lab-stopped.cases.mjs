import assert from "node:assert/strict";
import { copyFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { ACCEPTED_RISK_IMAGE_ID, MQTT_BROKER_ENTRYPOINT } from "./docker-mqtt-lab-admission.mjs";
import { test } from "node:test";
import {
  assertMultiprotocolAclConfirmation,
  assertMultiprotocolAcquisitionConfirmation,
  assertMultiprotocolConnectionFaultConfirmation,
  assertMultiprotocolReadFaultConfirmation,
  runMultiprotocolConnectionFaultCheck,
  runMultiprotocolReadFaultCheck,
  assertMultiprotocolRecoveryConfirmation,
  runMultiprotocolRecoveryCheck,
  runMultiprotocolAcquisitionCheck,
  validateMultiprotocolAcquisitionConfig,
  assertMultiprotocolStoppedConfirmation,
  runMultiprotocolAclCheck,
  validateMultiprotocolAclConfig,
  runMultiprotocolStoppedCheck,
  validateMultiprotocolStoppedConfig,
} from "./docker-multiprotocol-lab-stopped.mjs";
import { validateMultiprotocolPreflightConfig } from "./docker-multiprotocol-lab-preflight.mjs";
import {
  createMultiprotocolEvidenceRecords,
  createMultiprotocolFaultEvidenceRecords,
  createMultiprotocolReadFaultEvidenceRecords,
  serializeMultiprotocolEvidence,
} from "./docker-multiprotocol-evidence-fixture.mjs";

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

const paths = { publisher: "C:/lab/publisher.invalid", gateway: "C:/lab/gateway.invalid" };
const files = { [publisher]: paths.publisher, [gateway]: paths.gateway };
const fixedProject = project + "-" + "a".repeat(32);
const images = Object.fromEntries(
  roles.map(([role], index) => [role, "sha256:" + String(index + 1).repeat(64)]),
);
const brokerContainerId = "3".repeat(64);
const probeContainerId = "4".repeat(64);
const admittedImages = { ...images, "mqtt-broker": ACCEPTED_RISK_IMAGE_ID };
const aclEntry = ["docker-entrypoint.sh"];
const aclCommand = ["node", "apps/mqtt-simulator/src/acl-probe-main.mjs"];
const aclOverride = {
  services: {
    "mqtt-broker": { entrypoint: MQTT_BROKER_ENTRYPOINT },
    "acl-probe": { entrypoint: aclEntry, command: aclCommand },
  },
};
const gatewayContainerId = "6".repeat(64);
const publisherContainerId = "5".repeat(64);
const opcuaContainerId = "1".repeat(64);
const modbusContainerId = "2".repeat(64);
const acquisitionIds = [
  opcuaContainerId,
  modbusContainerId,
  publisherContainerId,
  gatewayContainerId,
];
const sessionOverride = {
  services: {
    ...aclOverride.services,
    "opcua-simulator": {
      entrypoint: aclEntry,
      command: ["node", "apps/opcua-simulator/src/server-main.mjs"],
    },
    "modbus-simulator": {
      entrypoint: aclEntry,
      command: ["node", "apps/modbus-simulator/src/server-main.mjs"],
    },
    "mqtt-publisher": {
      entrypoint: aclEntry,
      command: ["node", "apps/mqtt-simulator/src/publisher-main.mjs"],
    },
    gateway: {
      entrypoint: aclEntry,
      command: [
        "/bin/sh",
        "apps/gateway/src/multiprotocol-lab-entry.sh",
        "--confirm-multiprotocol-lab",
      ],
    },
  },
};
const admission = {
  riskAccepted: true,
  localIdentityVerified: true,
  localImageId: ACCEPTED_RISK_IMAGE_ID,
  riskAcceptanceImageId: ACCEPTED_RISK_IMAGE_ID,
  configuredPlatformManifest:
    "sha256:339bc867f81aff6a22c106563858b2b52612b38e4aa783d8a8e018202168d984",
  platform: "linux/amd64",
  startupAdmitted: false,
};
const aclSummary = {
  status: "PASS",
  anonymous: 134,
  wrongPassword: 135,
  gatewaySubscribe: 1,
  publisherSubscribe: 1,
  wildcardSubscribe: 1,
  gatewayPublish: 135,
  publisherOtherTopic: 135,
  authorizedPublish: 0,
  authorizedDeliveries: 1,
  unauthorizedDeliveries: 0,
  observationMs: 1000,
  cleanup: "CLOSED",
};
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

function stoppedModel(name, secretFiles = files) {
  const model = fixtureModel();
  model.name = name;
  for (const network of networks) model.networks[network].name = name + "_" + network;
  for (const secret of [publisher, gateway]) {
    model.secrets[secret].name = name + "_" + secret;
    model.secrets[secret].file = secretFiles[secret];
  }
  return model;
}

function aclModel(name, override = aclOverride, secretFiles = files) {
  const model = stoppedModel(name, secretFiles);
  for (const [role, entry] of Object.entries(override.services)) {
    Object.assign(model.services[role], structuredClone(entry));
  }
  return model;
}

/** 从独立终态逐批复制实时证据，避免测试记录共享引用。 */
function createReadFaultTimelineFixture(sourceId) {
  const terminal = createMultiprotocolReadFaultEvidenceRecords(sourceId, 6);
  const groups = ["opcua", "modbus", "mqtt"].map((id, index) =>
    terminal
      .filter(
        (record) =>
          record.transport === ["OPCUA", "MODBUS_TCP", "MQTT"][index] &&
          Object.hasOwn(record, "batch"),
      )
      .map((record) => ({
        mode: "SIMULATION",
        transport: "MULTIPROTOCOL_PROGRESS",
        sourceId: id,
        batch: structuredClone(record.batch),
      })),
  );
  const first = groups.map((group) => group[0]);
  const before = [...first, ...groups.map((group) => group[1])];
  const faultIndex = ["opcua", "modbus", "mqtt"].indexOf(sourceId);
  const middle = groups[faultIndex].slice(2);
  const after = groups.flatMap((group, index) => (index === faultIndex ? [] : group.slice(2)));
  const marker = {
    mode: "SIMULATION",
    transport: "MULTIPROTOCOL_PROGRESS",
    event: "HOST_ACTION_ACK",
  };
  return { first, before, middle, after, marker, terminal };
}

// 模拟 Docker 命令及资源副作用；环境和证据文件由实际 Node 文件系统创建和回收。
function fixture(options = {}) {
  const resourceId = (digit) => (options.freshIdentity ? "f".repeat(63) + digit : digit.repeat(64));
  const opcuaContainerId = resourceId("1");
  const modbusContainerId = resourceId("2");
  const brokerContainerId = resourceId("3");
  const probeContainerId = resourceId("4");
  const publisherContainerId = resourceId("5");
  const gatewayContainerId = resourceId("6");
  const brokerNetworkId = resourceId("c");
  const acquisitionIds = [
    opcuaContainerId,
    modbusContainerId,
    publisherContainerId,
    gatewayContainerId,
  ];
  const sessionPaths =
    options.freshIdentity && !options.reuseSecretPaths
      ? {
          publisher: "C:/lab/recovery/publisher.invalid",
          gateway: "C:/lab/recovery/gateway.invalid",
        }
      : paths;
  const sessionFiles = { [publisher]: sessionPaths.publisher, [gateway]: sessionPaths.gateway };
  const calls = [];
  const containers = new Map();
  const networkObjects = new Map();
  const envPaths = [];
  const evidencePaths = [];
  const expectedImages = options.acl ? admittedImages : images;
  const expectedOverride = options.faultSource
    ? {
        services: {
          ...sessionOverride.services,
          gateway: {
            entrypoint: aclEntry,
            command: [
              "/bin/sh",
              "apps/gateway/src/multiprotocol-lab-entry.sh",
              (options.readFault
                ? "--confirm-multiprotocol-read-fault-"
                : "--confirm-multiprotocol-fault-") + options.faultSource,
            ],
          },
        },
      }
    : options.session
      ? sessionOverride
      : aclOverride;
  let leaseReleased = 0;
  let name;
  let progressQueries = 0;
  let actionNotified = false;
  const faultTarget = {
    opcua: opcuaContainerId,
    modbus: modbusContainerId,
    mqtt: brokerContainerId,
  }[options.faultSource];
  const faultFixture = options.readFault
    ? createReadFaultTimelineFixture(options.faultLogSource ?? options.faultSource)
    : null;
  const networkIds = Object.fromEntries(
    networks.map((network, index) => [network, resourceId(["a", "b", "c"][index])]),
  );
  const buildResources = () => {
    const model = options.acl ? aclModel(name, expectedOverride, sessionFiles) : fixtureModel();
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
      const id = resourceId(String(index + 1));
      const service = model.services[role];
      containers.set(id, {
        Id: id,
        Image: expectedImages[role],
        Name: "/" + name + "-" + role + "-1",
        State: { Status: "created", Running: false, OOMKilled: false },
        Config: {
          User: service.user,
          Entrypoint: service.entrypoint,
          Cmd: service.command,
          Tty: false,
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
          Source: sessionFiles[secret],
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
          sessionPaths.publisher +
          "'\n" +
          "SCADA_MQTT_LAB_GATEWAY_SECRET_FILE='" +
          sessionPaths.gateway +
          "'\n",
      );
      envPaths.push(path);
      if (options.acl) {
        const file = args[args.lastIndexOf("--file") + 1];
        assert.deepEqual(JSON.parse(readFileSync(file, "utf8")), expectedOverride);
        evidencePaths.push(file);
      }
      if (args.includes("config")) {
        assert.equal(timeout, 30000);
        const model = options.acl
          ? aclModel(name, expectedOverride, sessionFiles)
          : stoppedModel(name, sessionFiles);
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
    const [kind, action, id] = args;
    if (options.readFault && action === "inspect") {
      assert.ok([3000, 30000].includes(timeout));
    } else if (options.abort && action === "wait" && id === gatewayContainerId) {
      assert.equal(timeout, 15000);
    } else if (options.readFault && action === "wait" && id === publisherContainerId) {
      assert.equal(timeout, 15000);
    } else if (options.readFault && action === "stop" && timeout === 15000) {
      assert.equal(args.at(-1), faultTarget);
    } else if (options.readFault && action === "kill") {
      assert.equal(timeout, 3000);
    } else if (
      options.readFault &&
      action === "logs" &&
      (id === publisherContainerId ||
        (id === gatewayContainerId && containers.get(id)?.State.Running))
    ) {
      assert.ok(timeout > 0 && timeout <= 3000);
    } else {
      assert.equal(
        timeout,
        action === "wait" ? (id === gatewayContainerId ? 180000 : 60000) : 30000,
      );
    }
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
      if (kind === "image") {
        const role = Object.keys(expectedImages).find((key) => expectedImages[key] === id);
        const override = options.acl
          ? role === "gateway" && options.session
            ? sessionOverride.services.gateway
            : expectedOverride.services[role]
          : undefined;
        return success(
          JSON.stringify([
            {
              Id: id,
              Config: {
                Env: ["PATH=/usr/bin"],
                Entrypoint: override?.entrypoint,
                Cmd: override?.command ?? null,
              },
            },
          ]),
        );
      }
      assert.ok(store.has(id), "仅检查存在的实验对象");
      return success(JSON.stringify([store.get(id)]));
    }
    if (options.acl && kind === "container") {
      if (action === "cp") {
        const [containerId, source] = id.split(":");
        assert.equal(containerId, brokerContainerId);
        const filename = source.split("/").at(-1);
        const names = {
          "scada-mqtt.conf": "mosquitto.conf",
          "scada-mqtt.acl": "scada-mqtt.acl",
          "scada-mqtt-start.sh": "start.sh",
        };
        assert.ok(Object.hasOwn(names, filename), "仅复制固定非秘密 Broker 配置");
        assert.equal(source, "/mosquitto/config/" + filename);
        const path = args[3];
        evidencePaths.push(path);
        if (options.tamper === filename) {
          writeFileSync(path, "测试篡改", { flag: "wx" });
        } else {
          copyFileSync(
            new URL("../deploy/docker/mqtt-broker/" + names[filename], import.meta.url),
            path,
          );
        }
        return success();
      }
      if (action === "start") {
        assert.ok(
          [
            brokerContainerId,
            probeContainerId,
            ...(options.session ? acquisitionIds : []),
          ].includes(id),
          "仅允许当前会话的固定角色启动",
        );
        const value = containers.get(id);
        assert.equal(value.State.Status, "created");
        value.State.Status = "running";
        value.State.Running = true;
        if (acquisitionIds.includes(id))
          assert.ok(!containers.has(probeContainerId), "必须先移除 ACL 探针");
        for (const [network, networkId] of Object.entries(networkIds)) {
          const endpoint = value.NetworkSettings.Networks[name + "_" + network];
          if (endpoint) {
            endpoint.NetworkID = networkId;
            networkObjects.get(networkId).Containers[id] = {};
          }
        }
        if (options.gatewayNetworkDrift && id === gatewayContainerId) {
          delete networkObjects.get(brokerNetworkId).Containers[id];
        }
        if (options.drift && id === brokerContainerId) {
          networkObjects.get(resourceId("a")).Containers[id] = {};
        }
        if (options.unexpected && id === brokerContainerId) {
          const gatewayValue = containers.get(gatewayContainerId);
          gatewayValue.State.Status = "running";
          gatewayValue.State.Running = true;
        }
        if (options.fastExit && id === probeContainerId) {
          value.State = { Status: "exited", Running: false, OOMKilled: false, ExitCode: 0 };
          delete networkObjects.get(brokerNetworkId).Containers[id];
        }
        return options.failStart === id ? { status: 1, stdout: "不应输出的启动异常" } : success();
      }
      if (action === "exec") {
        if (options.session && args[4] === gatewayContainerId) {
          assert.deepEqual(args, [
            "container",
            "exec",
            "--user",
            "1000:1000",
            gatewayContainerId,
            "cat",
            "/proc/sys/net/ipv4/ip_forward",
            "/proc/sys/net/ipv6/conf/all/forwarding",
          ]);
          assert.equal(containers.get(gatewayContainerId).State.Running, true);
          return success(options.forwarding ?? "0\n0\n");
        }
        if (options.session && [opcuaContainerId, modbusContainerId].includes(args[4])) {
          assert.deepEqual(args.slice(0, 4), ["container", "exec", "--user", "1000:1000"]);
          assert.deepEqual(args.slice(5, 7), ["node", "-e"]);
          assert.match(args[7], /\/proc\/net\/tcp/u);
          assert.equal(args[8], args[4] === opcuaContainerId ? "12E8" : "05DE");
          assert.equal(args.length, 9);
          assert.equal(containers.get(args[4]).State.Running, true);
          return options.simulatorNotReady === args[4] ? { status: 1, stdout: "" } : success();
        }
        assert.deepEqual(args.slice(0, 7), [
          "container",
          "exec",
          "--user",
          "1883:1883",
          brokerContainerId,
          "/bin/sh",
          "-c",
        ]);
        assert.match(args[7], /\/proc\/net\/tcp/u);
        assert.equal(args.length, 8);
        assert.equal(containers.get(brokerContainerId).State.Running, true);
        return options.notReady ? { status: 1, stdout: "不应输出的就绪异常" } : success();
      }
      if (action === "kill" && options.abort) {
        assert.deepEqual(args, ["container", "kill", "--signal", "SIGKILL", gatewayContainerId]);
        assert.equal(actionNotified, false, "只允许单次异常终止");
        const value = containers.get(gatewayContainerId);
        assert.equal(value.State.Status, "running");
        for (const role of [
          opcuaContainerId,
          modbusContainerId,
          brokerContainerId,
          publisherContainerId,
        ])
          assert.equal(containers.get(role).State.Status, "running");
        if (options.signalFailed) return { status: 1, stdout: "测试秘密内容" };
        actionNotified = true;
        value.State = {
          Status: "exited",
          Running: false,
          OOMKilled: options.abortOom ?? false,
          ExitCode: options.gatewayExitCode ?? 137,
        };
        for (const network of networkObjects.values()) {
          if (options.staleFaultMember !== gatewayContainerId)
            delete network.Containers[gatewayContainerId];
        }
        return success();
      }
      if (action === "kill" && options.readFault) {
        assert.deepEqual(args, ["container", "kill", "--signal", "SIGUSR2", gatewayContainerId]);
        assert.equal(actionNotified, false, "只允许单次动作通知");
        assert.equal(containers.get(faultTarget).State.Status, "exited");
        assert.equal(containers.get(gatewayContainerId).State.Status, "running");
        if (options.signalFailed) return { status: 1, stdout: "测试秘密内容" };
        actionNotified = true;
        return success();
      }
      if (action === "wait" || action === "stop") {
        const target = action === "wait" ? id : args.at(-1);
        assert.ok(
          action === "wait"
            ? [
                probeContainerId,
                ...(options.session ? [gatewayContainerId] : []),
                ...(options.readFault && options.faultSource === "mqtt"
                  ? [publisherContainerId]
                  : []),
              ].includes(target)
            : [
                brokerContainerId,
                probeContainerId,
                ...(options.session ? acquisitionIds : []),
              ].includes(target),
        );
        if (action === "stop")
          assert.deepEqual(args.slice(0, 4), ["container", "stop", "--time", "10"]);
        if (options.failStop === target && action === "stop")
          return { status: 1, stdout: "不应输出的停止异常" };
        if (options.abort && action === "wait" && target === gatewayContainerId) {
          assert.equal(actionNotified, true);
          const value = containers.get(target);
          assert.equal(value.State.Status, "exited");
          return success(options.gatewayExitMismatch ? "0\n" : String(value.State.ExitCode) + "\n");
        }
        if (options.readFault && action === "wait" && target === publisherContainerId) {
          assert.equal(actionNotified, true);
          assert.equal(containers.get(brokerContainerId).State.Status, "exited");
          assert.ok(
            !calls.some((call) => call[1] === "stop" && call.at(-1) === publisherContainerId),
          );
        }
        const value = containers.get(target);
        value.State = {
          Status: "exited",
          Running: false,
          OOMKilled: false,
          ExitCode:
            target === gatewayContainerId
              ? (options.gatewayExitCode ?? (options.faultSource ? 1 : 0))
              : target === brokerContainerId
                ? (options.brokerExitCode ?? 0)
                : target === publisherContainerId
                  ? (options.publisherExitCode ??
                    (options.readFault && options.faultSource === "mqtt" && action === "wait"
                      ? 1
                      : 0))
                  : options.failedFaultStop === target
                    ? 137
                    : 0,
        };
        for (const network of networkObjects.values()) {
          if (options.staleFaultMember !== target) delete network.Containers[target];
        }
        if (target === brokerContainerId && options.brokerGone) containers.delete(target);
        return success(
          action === "wait"
            ? options.exitMismatch ||
              (target === gatewayContainerId && options.gatewayExitMismatch) ||
              (target === publisherContainerId && options.publisherExitMismatch)
              ? value.State.ExitCode === 0
                ? "1\n"
                : "0\n"
              : value.State.ExitCode.toString() + "\n"
            : "",
        );
      }
      if (action === "logs") {
        if (options.readFault && id === publisherContainerId) {
          assert.equal(containers.get(id).State.Status, "exited");
          return {
            status: 0,
            stdout: "",
            stderr: options.publisherDiagnostic ?? "MQTT 模拟发布端执行失败。\n",
          };
        }
        if (options.readFault && id === gatewayContainerId && faultFixture) {
          if (containers.get(id).State.Running) {
            progressQueries += 1;
            if (options.invalidProgress) return success("测试秘密内容\n");
            if (options.driftProgress && progressQueries > 1)
              return success(serializeMultiprotocolEvidence(faultFixture.first.slice(1)));
            return success(
              serializeMultiprotocolEvidence(
                progressQueries === 1 ? faultFixture.first : faultFixture.before,
              ),
            );
          }
          assert.equal(containers.get(id).State.Status, "exited");
          if (options.gatewayLogsFailed) return { status: 1, stdout: "测试秘密内容" };
          if (options.abort) {
            assert.equal(actionNotified, true);
            const records = options.normalLog
              ? [...faultFixture.before, ...createMultiprotocolEvidenceRecords()]
              : options.driftFinal
                ? faultFixture.before.slice(1)
                : faultFixture.before;
            return success(serializeMultiprotocolEvidence(records));
          }
          const terminal = options.normalLog
            ? createMultiprotocolEvidenceRecords()
            : faultFixture.terminal;
          if (options.invalidJoint) terminal.pop();
          return success(
            serializeMultiprotocolEvidence([
              ...faultFixture.before,
              ...faultFixture.middle,
              ...(actionNotified && !options.missingMarker ? [faultFixture.marker] : []),
              ...faultFixture.after,
              ...(options.duplicateMarker ? [faultFixture.marker] : []),
              ...terminal,
            ]),
          );
        }
        if (options.session && id === gatewayContainerId) {
          assert.equal(containers.get(id).State.Status, "exited");
          if (options.gatewayLogsFailed) return { status: 1, stdout: "测试秘密内容" };
          const records =
            options.faultSource && !options.normalLog
              ? createMultiprotocolFaultEvidenceRecords(
                  options.faultLogSource ?? options.faultSource,
                )
              : createMultiprotocolEvidenceRecords();
          if (options.invalidJoint) records.pop();
          if (options.freshIdentity && !options.reuseSessions) {
            for (const record of records) {
              if (record.batch) record.batch.sessionId = record.batch.sessionId.replace(/c$/u, "d");
            }
          }
          return success((options.extraGatewayLog ?? "") + serializeMultiprotocolEvidence(records));
        }
        assert.equal(id, probeContainerId);
        assert.equal(containers.get(id).State.Status, "exited");
        return success(
          JSON.stringify({
            mode: "SIMULATION",
            transport: "MQTT",
            aclVerification: { ...aclSummary, ...options.aclSummary },
          }) + "\n",
        );
      }
    }
    assert.equal(action, "rm", "禁止未获准启动、强制清理或其他 Docker 命令");
    assert.equal(args.length, 3);
    if (options.failRemove === id) return { status: 1, stdout: "不应输出的回收异常" };
    assert.ok(store.delete(id));
    if (kind === "container" && options.staleFaultMember === id) {
      for (const network of networkObjects.values()) delete network.Containers[id];
    }
    return success();
  };
  const deps = {
    review: () => ({ ...admission, ...options.admission }),
    preflight: () => ({ ...proof, images: expectedImages, ...options.proof }),
    validateFixed: validateMultiprotocolPreflightConfig,
    createLease: () => ({
      paths: sessionPaths,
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
    evidencePaths,
    leaseReleased: () => leaseReleased,
  };
}

function assertReclaimed(f) {
  assert.equal(f.containers.size, 0);
  assert.equal(f.networkObjects.size, 0);
  assert.equal(f.leaseReleased(), 1);
  assert.ok([...f.envPaths, ...f.evidencePaths].every((path) => !existsSync(path)));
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

void test("联合 ACL 必须独立 Windows 显式确认且只允许两角色固定入口", () => {
  assert.doesNotThrow(() =>
    assertMultiprotocolAclConfirmation(["--confirm-multiprotocol-acl"], "win32"),
  );
  for (const args of [
    [],
    ["--confirm-multiprotocol-stopped"],
    ["--confirm-multiprotocol-acl", "--run"],
  ]) {
    assert.throws(() => assertMultiprotocolAclConfirmation(args, "win32"), /显式确认/u);
  }
  assert.throws(
    () => assertMultiprotocolAclConfirmation(["--confirm-multiprotocol-acl"], "linux"),
    /显式确认/u,
  );
  const validate = (model) =>
    validateMultiprotocolAclConfig(
      JSON.stringify(model),
      fixedProject,
      files,
      validateMultiprotocolPreflightConfig,
    );
  assert.doesNotThrow(() => validate(aclModel(fixedProject)));
  for (const mutate of [
    (model) => {
      model.services.gateway.entrypoint = ["node"];
    },
    (model) => {
      model.services["acl-probe"].command = ["node", "other.mjs"];
    },
    (model) => {
      model.services["mqtt-broker"].command = ["extra"];
    },
    (model) => {
      model.services["mqtt-publisher"].networks["opcua-lab"] = null;
    },
  ]) {
    const model = aclModel(fixedProject);
    mutate(model);
    assert.throws(() => validate(model), /三协议联合/u);
  }
});

void test("联合 ACL 固定镜像取证后只启动 Broker 和探针并先移除探针", () => {
  for (const fastExit of [false, true]) {
    const f = fixture({ acl: true, fastExit });
    const result = runMultiprotocolAclCheck(f.run, f.deps);
    assert.deepEqual(result, {
      status: "MULTIPROTOCOL_ACL_PASS",
      serviceCount: 6,
      networkCount: 3,
      brokerFilesVerified: 3,
      aclVerified: true,
      aclEvidence: aclSummary,
      probeRemoved: true,
      brokerExitCode: 0,
      brokerStarted: true,
      startupAdmitted: true,
      acquisitionStarted: false,
      gatewayStarted: false,
      forwardingDisabledInConfig: true,
      runningGatewayForwardingVerified: false,
      resourcesReclaimed: true,
      secretsReclaimed: true,
      nonProductionOnly: true,
    });
    const operations = f.calls.filter((args) =>
      ["cp", "start", "exec", "wait", "logs", "stop", "rm"].includes(args[1]),
    );
    assert.deepEqual(
      operations.filter((args) => args[1] === "start").map((args) => args[2]),
      [brokerContainerId, probeContainerId],
    );
    assert.equal(operations.filter((args) => args[1] === "cp").length, 3);
    assert.ok(
      operations.findIndex((args) => args[1] === "cp") <
        operations.findIndex((args) => args[1] === "start"),
    );
    assert.ok(
      operations.findIndex((args) => args[1] === "logs") <
        operations.findIndex((args) => args[1] === "rm" && args[2] === probeContainerId),
    );
    assert.ok(
      operations.findIndex((args) => args[1] === "rm" && args[2] === probeContainerId) <
        operations.findIndex((args) => args[1] === "stop"),
    );
    assertReclaimed(f);
  }
});

void test("联合 ACL 准入风险或 Broker 镜像漂移不得创建凭据与资源", () => {
  for (const options of [{ admission: { riskAccepted: false } }, { proof: { images } }]) {
    const f = fixture({ acl: true, ...options });
    assert.throws(() => runMultiprotocolAclCheck(f.run, f.deps), /风险准入|只读预检/u);
    assert.equal(f.calls.length, 0);
    assert.equal(f.leaseReleased(), 0);
  }
});

void test("联合 ACL 固定 Broker 配置哈希失败不得启动任何容器", () => {
  const f = fixture({ acl: true, tamper: "scada-mqtt.acl" });
  assert.throws(() => runMultiprotocolAclCheck(f.run, f.deps), /Broker 配置取证/u);
  assert.ok(!f.calls.some((args) => args[1] === "start"));
  assertReclaimed(f);
});

void test("联合 ACL 运行时串网、Broker 未就绪及启动结果不确认均阻断探针", () => {
  for (const options of [{ drift: true }, { notReady: true }, { failStart: brokerContainerId }]) {
    const f = fixture({ acl: true, ...options });
    assert.throws(() => runMultiprotocolAclCheck(f.run, f.deps), /Broker 启动与就绪/u);
    assert.deepEqual(
      f.calls.filter((args) => args[1] === "start").map((args) => args[2]),
      [brokerContainerId],
    );
    assert.ok(f.calls.some((args) => args[1] === "stop" && args.at(-1) === brokerContainerId));
    assert.equal(f.containers.size, 0);
    assert.equal(f.leaseReleased(), 1);
    assert.ok([...f.envPaths, ...f.evidencePaths].every((path) => !existsSync(path)));
  }
});

void test("联合 ACL 不接受退出码漂移或越权消息交付", () => {
  for (const options of [{ exitMismatch: true }, { aclSummary: { unauthorizedDeliveries: 1 } }]) {
    const f = fixture({ acl: true, ...options });
    assert.throws(() => runMultiprotocolAclCheck(f.run, f.deps), /ACL 探针|ACL 日志核验/u);
    assertReclaimed(f);
  }
});

void test("联合 ACL 仅停止本次获准尝试启动的角色且保留未知运行资源", () => {
  const f = fixture({ acl: true, unexpected: true });
  assert.throws(() => runMultiprotocolAclCheck(f.run, f.deps), /Broker 启动与就绪/u);
  assert.ok(f.containers.has("6".repeat(64)));
  assert.ok(
    !f.calls.some((args) => ["stop", "rm"].includes(args[1]) && args.at(-1) === "6".repeat(64)),
  );
  assert.equal(f.leaseReleased(), 1);
  assert.ok([...f.envPaths, ...f.evidencePaths].every((path) => !existsSync(path)));
});

void test("联合 ACL 回收失败不得报告成功且不回显原始停止异常", () => {
  const f = fixture({ acl: true, failStop: brokerContainerId });
  assert.throws(
    () => runMultiprotocolAclCheck(f.run, f.deps),
    (error) => /资源回收：mqtt-broker/u.test(error.message) && !error.message.includes("不应输出"),
  );
  assert.ok(f.containers.has(brokerContainerId));
  assert.ok(!f.calls.some((args) => args[1] === "rm" && args[2] === brokerContainerId));
  assert.equal(f.leaseReleased(), 1);
  assert.ok([...f.envPaths, ...f.evidencePaths].every((path) => !existsSync(path)));
});

void test("联合 ACL 不能以 Broker 消失或异常退出代替正常退出证据", () => {
  for (const options of [{ brokerExitCode: 137 }, { brokerGone: true }]) {
    const f = fixture({ acl: true, ...options });
    assert.throws(() => runMultiprotocolAclCheck(f.run, f.deps), /Broker 正常退出/u);
    assertReclaimed(f);
  }
});

void test("真实联合采集独立确认及固定六角色模型不能用于 ACL 或停止态入口", () => {
  assert.doesNotThrow(() =>
    assertMultiprotocolAcquisitionConfirmation(["--confirm-multiprotocol-session"], "win32"),
  );
  assert.throws(
    () => assertMultiprotocolAcquisitionConfirmation(["--confirm-multiprotocol-session"], "linux"),
    /显式确认/u,
  );
  for (const args of [
    [],
    ["--confirm-multiprotocol-acl"],
    ["--confirm-multiprotocol-session", "--run"],
  ]) {
    assert.throws(() => assertMultiprotocolAcquisitionConfirmation(args, "win32"), /显式确认/u);
  }
  const model = aclModel(fixedProject, sessionOverride);
  const validate = (candidate) =>
    validateMultiprotocolAcquisitionConfig(
      JSON.stringify(candidate),
      fixedProject,
      files,
      validateMultiprotocolPreflightConfig,
    );
  assert.doesNotThrow(() => validate(model));
  assert.throws(() =>
    validateMultiprotocolAclConfig(
      JSON.stringify(model),
      fixedProject,
      files,
      validateMultiprotocolPreflightConfig,
    ),
  );
  assert.throws(() =>
    validateMultiprotocolStoppedConfig(
      JSON.stringify(model),
      fixedProject,
      files,
      validateMultiprotocolPreflightConfig,
    ),
  );
  for (const mutate of [
    (value) => {
      value.services.gateway.command.pop();
    },
    (value) => {
      value.services["mqtt-publisher"].entrypoint = ["sh"];
    },
    (value) => {
      value.services["opcua-simulator"].networks["mqtt-lab"] = null;
    },
  ]) {
    const candidate = aclModel(fixedProject, sessionOverride);
    mutate(candidate);
    assert.throws(() => validate(candidate), /三协议联合/u);
  }
});

void test("真实联合采集在同一 ACL 会话内完成六角色顺序、转发及全部采集证据", () => {
  const f = fixture({ acl: true, session: true });
  const result = runMultiprotocolAcquisitionCheck(f.run, f.deps);
  assert.equal(result.status, "MULTIPROTOCOL_SESSION_PASS");
  assert.equal(result.aclVerified, true);
  assert.equal(result.acquisitionStarted, true);
  assert.equal(result.gatewayStarted, true);
  assert.equal(result.runningGatewayForwardingVerified, true);
  assert.equal(result.runningNetworkMembershipVerified, true);
  assert.equal(result.acquisitionEvidence.readCount, 54);
  assert.equal(result.acquisitionEvidence.sampleCount, 216);
  assert.equal(result.acquisitionEvidence.tagCount, 12);
  assert.equal(result.acquisitionEvidence.sessionCount, 3);
  assert.equal(result.gatewayExitCode, 0);
  assert.deepEqual(result.simulatorExitCodes, { opcua: 0, modbus: 0, mqttPublisher: 0 });
  assert.equal(result.brokerExitCode, 0);
  assert.deepEqual(
    f.calls.filter((args) => args[1] === "start").map((args) => args[2]),
    [brokerContainerId, probeContainerId, ...acquisitionIds],
  );
  assert.deepEqual(
    f.calls.filter((args) => args[1] === "stop").map((args) => args.at(-1)),
    [publisherContainerId, modbusContainerId, opcuaContainerId, brokerContainerId],
  );
  assert.equal(
    f.calls.filter((args) => args[1] === "exec" && args[4] === gatewayContainerId).length,
    1,
  );
  assertReclaimed(f);
});

void test("真实联合采集禁止 ACL 未通过时启动任何采集角色", () => {
  const f = fixture({ acl: true, session: true, aclSummary: { unauthorizedDeliveries: 1 } });
  assert.throws(() => runMultiprotocolAcquisitionCheck(f.run, f.deps), /ACL 日志核验/u);
  assert.deepEqual(
    f.calls.filter((args) => args[1] === "start").map((args) => args[2]),
    [brokerContainerId, probeContainerId],
  );
  assertReclaimed(f);
});

void test("真实联合采集拒绝模拟器未监听及 Gateway 三网成员漂移", () => {
  for (const options of [{ simulatorNotReady: opcuaContainerId }, { gatewayNetworkDrift: true }]) {
    const f = fixture({ acl: true, session: true, ...options });
    assert.throws(() => runMultiprotocolAcquisitionCheck(f.run, f.deps), /联合采集启动/u);
    assert.ok(!f.calls.some((args) => args[1] === "wait" && args[2] === gatewayContainerId));
    assertReclaimed(f);
  }
});

void test("真实联合采集拒绝转发未禁用或不完整的运行时证据并先停止 Gateway", () => {
  for (const forwarding of ["1\n0\n", "0\n1\n", "0\n"]) {
    const f = fixture({ acl: true, session: true, forwarding });
    assert.throws(
      () => runMultiprotocolAcquisitionCheck(f.run, f.deps),
      /运行中 Gateway 转发核验/u,
    );
    assert.equal(f.calls.find((args) => args[1] === "stop").at(-1), gatewayContainerId);
    assertReclaimed(f);
  }
});

void test("真实联合采集必须复核正常退出和完整五十四批证据", () => {
  for (const options of [
    { gatewayExitMismatch: true },
    { invalidJoint: true },
    { publisherExitCode: 137 },
  ]) {
    const f = fixture({ acl: true, session: true, ...options });
    assert.throws(
      () => runMultiprotocolAcquisitionCheck(f.run, f.deps),
      /联合 Gateway 正常退出|联合采集日志复核|联合采集正常退出/u,
    );
    assertReclaimed(f);
  }
});

void test("联合采集分别诊断日志读取失败与行数异常，失败仍精确回收且不泄露日志", () => {
  const unreadable = fixture({ acl: true, session: true, gatewayLogsFailed: true });
  assert.throws(
    () => runMultiprotocolAcquisitionCheck(unreadable.run, unreadable.deps),
    (error) => {
      assert.match(error.message, /联合采集日志读取/u);
      assert.doesNotMatch(error.message, /联合采集日志复核|测试秘密内容/u);
      return true;
    },
  );
  assertReclaimed(unreadable);
  const extra = fixture({ acl: true, session: true, extraGatewayLog: "测试秘密内容\n" });
  assert.throws(
    () => runMultiprotocolAcquisitionCheck(extra.run, extra.deps),
    (error) => {
      assert.match(error.message, /联合采集日志复核：三协议联合采集证据未通过/u);
      assert.match(error.message, /预期 58 行，实际 59 行；对象前缀 58，空行 0，其他 1/u);
      assert.doesNotMatch(error.message, /测试秘密内容/u);
      return true;
    },
  );
  assertReclaimed(extra);
});

void test("联合采集拒绝 Gateway TTY 合并日志通道且禁止旧镜像入口", () => {
  const model = aclModel(fixedProject, sessionOverride);
  model.services.gateway.command = [
    "node",
    "apps/gateway/src/multiprotocol-lab-main.ts",
    "--confirm-multiprotocol-lab",
  ];
  assert.throws(
    () =>
      validateMultiprotocolAcquisitionConfig(
        JSON.stringify(model),
        fixedProject,
        files,
        validateMultiprotocolPreflightConfig,
      ),
    /三协议联合/u,
  );
  const f = fixture({
    acl: true,
    session: true,
    mutate: (containers) => {
      containers.get(gatewayContainerId).Config.Tty = true;
    },
  });
  assert.throws(() => runMultiprotocolAcquisitionCheck(f.run, f.deps), /停止态隔离核验/u);
  assert.ok(!f.calls.some((args) => args.includes("start")));
  assertReclaimed(f);
});

void test("连接故障入口仅接受三个固定 Windows 显式确认", () => {
  for (const source of ["opcua", "modbus", "mqtt"]) {
    assert.equal(
      assertMultiprotocolConnectionFaultConfirmation(
        ["--confirm-multiprotocol-fault-" + source],
        "win32",
      ),
      source,
    );
  }
  for (const args of [
    [],
    ["--confirm-multiprotocol-session"],
    ["--confirm-multiprotocol-fault-unknown"],
    ["--confirm-multiprotocol-fault-opcua", "extra"],
  ]) {
    assert.throws(() => assertMultiprotocolConnectionFaultConfirmation(args, "win32"), /显式确认/u);
  }
  assert.throws(
    () =>
      assertMultiprotocolConnectionFaultConfirmation(
        ["--confirm-multiprotocol-fault-mqtt"],
        "linux",
      ),
    /显式确认/u,
  );
  const f = fixture({ acl: true, session: true });
  assert.throws(() => runMultiprotocolConnectionFaultCheck(f.run, f.deps, "unknown"), /固定来源/u);
  assert.equal(f.calls.length, 0);
  const drift = fixture({
    acl: true,
    session: true,
    faultSource: "opcua",
    config: (model) => {
      model.services.gateway.command = sessionOverride.services.gateway.command;
    },
  });
  assert.throws(
    () => runMultiprotocolConnectionFaultCheck(drift.run, drift.deps, "opcua"),
    /规范化配置/u,
  );
  assert.ok(!drift.calls.some((args) => args.includes("create")));
  assertReclaimed(drift);
});

void test("连接故障逐个停止已就绪的固定角色，再启动 Gateway 并独立核验两健康来源", () => {
  const targets = [
    { source: "opcua", id: opcuaContainerId, role: "opcua-simulator" },
    { source: "modbus", id: modbusContainerId, role: "modbus-simulator" },
    { source: "mqtt", id: brokerContainerId, role: "mqtt-broker" },
  ];
  for (const { source, id, role } of targets) {
    const f = fixture({ acl: true, session: true, faultSource: source });
    const result = runMultiprotocolConnectionFaultCheck(f.run, f.deps, source);
    assert.equal(result.status, "MULTIPROTOCOL_CONNECT_FAULT_PASS");
    assert.equal(result.gatewayExitCode, 1);
    assert.equal(result.aclVerified, true);
    assert.equal(result.probeRemoved, true);
    assert.equal(result.runningGatewayForwardingVerified, true);
    assert.equal(result.runningNetworkMembershipVerified, true);
    assert.deepEqual(result.faultAction, {
      sourceId: source,
      role,
      action: "STOP_BEFORE_GATEWAY",
      exitCode: 0,
    });
    assert.equal(result.faultEvidence.status, "FAILED");
    assert.equal(result.faultEvidence.faultSourceId, source);
    assert.equal(result.faultEvidence.readCount, 36);
    assert.equal(result.faultEvidence.sampleCount, 144);
    assert.equal(result.faultEvidence.tagCount, 8);
    assert.equal(result.faultEvidence.sessionCount, 2);
    assert.equal(Object.hasOwn(result, "acquisitionEvidence"), false);
    const stopped = f.calls.findIndex((args) => args[1] === "stop" && args.at(-1) === id);
    const started = f.calls.findIndex((args) => args[1] === "start" && args[2] === id);
    const gatewayStarted = f.calls.findIndex(
      (args) => args[1] === "start" && args[2] === gatewayContainerId,
    );
    const probeRemoved = f.calls.findIndex(
      (args) => args[1] === "rm" && args[2] === probeContainerId,
    );
    assert.ok(
      started >= 0 &&
        probeRemoved >= 0 &&
        stopped > started &&
        stopped > probeRemoved &&
        gatewayStarted > stopped,
    );
    assert.equal(f.calls.filter((args) => args[1] === "stop" && args.at(-1) === id).length, 1);
    assert.equal(result.mqttPublisherStarted, source !== "mqtt");
    assert.equal(result.simulatorExitCodes.mqttPublisher, source === "mqtt" ? null : 0);
    assert.equal(
      f.calls.some((args) => args[1] === "start" && args[2] === publisherContainerId),
      source !== "mqtt",
    );
    assertReclaimed(f);
  }
});

void test("连接故障拒绝 ACL 失败、故障角色异常退出和活动网络成员残留，不启动 Gateway", () => {
  for (const options of [
    { aclSummary: { unauthorizedDeliveries: 1 } },
    { failedFaultStop: opcuaContainerId },
    { staleFaultMember: opcuaContainerId },
    { simulatorNotReady: opcuaContainerId },
  ]) {
    const f = fixture({ acl: true, session: true, faultSource: "opcua", ...options });
    assert.throws(
      () => runMultiprotocolConnectionFaultCheck(f.run, f.deps, "opcua"),
      /三协议连接故障/u,
    );
    assert.ok(!f.calls.some((args) => args[1] === "start" && args[2] === gatewayContainerId));
    assertReclaimed(f);
  }
});

void test("连接故障拒绝 Gateway 成功或异常退出、正常日志及错源故障日志", () => {
  for (const options of [
    { gatewayExitCode: 0 },
    { gatewayExitCode: 2 },
    { gatewayExitMismatch: true },
    { normalLog: true },
    { faultLogSource: "mqtt" },
    { invalidJoint: true },
  ]) {
    const f = fixture({ acl: true, session: true, faultSource: "modbus", ...options });
    assert.throws(
      () => runMultiprotocolConnectionFaultCheck(f.run, f.deps, "modbus"),
      /联合 Gateway 预期故障退出|联合采集日志复核/u,
    );
    assertReclaimed(f);
  }
});

void test("中途故障入口仅接受固定三来源的 Windows 独立显式确认", () => {
  for (const source of ["opcua", "modbus", "mqtt"]) {
    assert.equal(
      assertMultiprotocolReadFaultConfirmation(
        ["--confirm-multiprotocol-read-fault-" + source],
        "win32",
      ),
      source,
    );
  }
  for (const args of [
    [],
    ["--confirm-multiprotocol-session"],
    ["--confirm-multiprotocol-fault-opcua"],
    ["--confirm-multiprotocol-read-fault-unknown"],
    ["--confirm-multiprotocol-read-fault-mqtt", "extra"],
  ]) {
    assert.throws(() => assertMultiprotocolReadFaultConfirmation(args, "win32"), /显式确认/u);
  }
  assert.throws(
    () =>
      assertMultiprotocolReadFaultConfirmation(
        ["--confirm-multiprotocol-read-fault-mqtt"],
        "linux",
      ),
    /显式确认/u,
  );
  const f = fixture({ acl: true, session: true });
  assert.throws(() => runMultiprotocolReadFaultCheck(f.run, f.deps, "unknown"), /固定来源/u);
  assert.equal(f.calls.length, 0);
});

void test("中途故障逐来源独立采样、实际停止、动作通知、时序及回收", () => {
  for (const [source, id, role] of [
    ["opcua", opcuaContainerId, "opcua-simulator"],
    ["modbus", modbusContainerId, "modbus-simulator"],
    ["mqtt", brokerContainerId, "mqtt-broker"],
  ]) {
    const f = fixture({ acl: true, session: true, readFault: true, faultSource: source });
    const result = runMultiprotocolReadFaultCheck(f.run, f.deps, source);
    assert.equal(result.status, "MULTIPROTOCOL_READ_FAULT_PASS");
    assert.deepEqual(result.faultAction, {
      sourceId: source,
      role,
      action: "STOP_DURING_ACQUISITION",
      exitCode: 0,
    });
    assert.equal(result.gatewayExitCode, 1);
    assert.equal(result.brokerExitCode, 0);
    assert.equal(result.faultEvidence.scenario, "READ_FAILURE");
    assert.equal(result.faultEvidence.faultSourceId, source);
    assert.equal(result.faultEvidence.status, "FAILED");
    assert.equal(result.faultEvidence.readCount, 42);
    assert.equal(result.faultEvidence.sampleCount, 168);
    assert.equal(result.faultEvidence.tagCount, 12);
    assert.equal(result.faultEvidence.sessionCount, 3);
    assert.equal(result.faultTimeline.actionMarkerVerified, true);
    assert.deepEqual(
      result.faultTimeline.beforeSources.map((item) => item.readCount),
      [2, 2, 2],
    );
    assert.ok(
      result.faultTimeline.afterSources
        .filter((item) => item.sourceId !== source)
        .every((item) => item.confirmedLaterReadCount >= 1),
    );
    assert.equal(result.mqttPublisherStarted, true);
    assert.equal(result.mqttPublisherFailureVerified, source === "mqtt");
    assert.equal(result.simulatorExitCodes.mqttPublisher, source === "mqtt" ? 1 : 0);
    const started = f.calls.findIndex(
      (args) => args[1] === "start" && args[2] === gatewayContainerId,
    );
    const observed = f.calls.findIndex(
      (args) => args[1] === "logs" && args[2] === gatewayContainerId,
    );
    const stopped = f.calls.findIndex((args) => args[1] === "stop" && args.at(-1) === id);
    const marked = f.calls.findIndex((args) => args[1] === "kill");
    assert.ok(started >= 0 && observed > started && stopped > observed && marked > stopped);
    assert.equal(f.calls.filter((args) => args[1] === "stop" && args.at(-1) === id).length, 1);
    assert.equal(f.calls.filter((args) => args[1] === "kill").length, 1);
    assert.equal(
      f.calls.some((args) => args[1] === "stop" && args.at(-1) === publisherContainerId),
      source !== "mqtt",
    );
    assertReclaimed(f);
  }
});

void test("中途故障拒绝入口漂移、ACL 失败、无效或回退采样，不发送动作通知", () => {
  for (const options of [
    {
      config: (model) => {
        model.services.gateway.command = sessionOverride.services.gateway.command;
      },
    },
    { aclSummary: { unauthorizedDeliveries: 1 } },
    { invalidProgress: true },
    { driftProgress: true },
  ]) {
    const f = fixture({
      acl: true,
      session: true,
      readFault: true,
      faultSource: "opcua",
      ...options,
    });
    assert.throws(() => runMultiprotocolReadFaultCheck(f.run, f.deps, "opcua"), /三协议中途故障/u);
    assert.ok(!f.calls.some((args) => args[1] === "kill"));
    // 失败清理可能停止本次已启动角色，但必须先回收 Gateway。
    const targetStop = f.calls.findIndex(
      (args) => args[1] === "stop" && args.at(-1) === opcuaContainerId,
    );
    const gatewayStop = f.calls.findIndex(
      (args) => args[1] === "stop" && args.at(-1) === gatewayContainerId,
    );
    assert.ok(targetStop < 0 || (gatewayStop >= 0 && gatewayStop < targetStop));
    assertReclaimed(f);
  }
});

void test("中途故障拒绝目标停止异常、网络身份残留及通知异常", () => {
  for (const options of [
    { failedFaultStop: opcuaContainerId },
    { staleFaultMember: opcuaContainerId },
    { signalFailed: true },
  ]) {
    const f = fixture({
      acl: true,
      session: true,
      readFault: true,
      faultSource: "opcua",
      ...options,
    });
    assert.throws(() => runMultiprotocolReadFaultCheck(f.run, f.deps, "opcua"), /中途故障动作/u);
    assert.equal(f.calls.filter((args) => args[1] === "kill").length, options.signalFailed ? 1 : 0);
    assertReclaimed(f);
  }
});

void test("中途故障不得用错误终态、错源、缺少通知或成功退出代替时序证据", () => {
  for (const options of [
    { gatewayExitCode: 0 },
    { gatewayExitCode: 2 },
    { gatewayExitMismatch: true },
    { missingMarker: true },
    { duplicateMarker: true },
    { normalLog: true },
    { faultLogSource: "mqtt" },
    { invalidJoint: true },
  ]) {
    const f = fixture({
      acl: true,
      session: true,
      readFault: true,
      faultSource: "modbus",
      ...options,
    });
    assert.throws(
      () => runMultiprotocolReadFaultCheck(f.run, f.deps, "modbus"),
      /联合 Gateway 预期故障退出|联合采集日志复核/u,
    );
    assertReclaimed(f);
  }
});

void test("MQTT 中途故障拒绝发布端正常退出、退出码漂移、诊断不符及网络残留", () => {
  for (const options of [
    { publisherExitCode: 0 },
    { publisherExitMismatch: true },
    { publisherDiagnostic: "测试秘密内容\n" },
    { staleFaultMember: publisherContainerId },
  ]) {
    const f = fixture({
      acl: true,
      session: true,
      readFault: true,
      faultSource: "mqtt",
      ...options,
    });
    assert.throws(
      () => runMultiprotocolReadFaultCheck(f.run, f.deps, "mqtt"),
      (error) => {
        assert.match(error.message, /中途故障动作/u);
        assert.doesNotMatch(error.message, /测试秘密内容/u);
        return true;
      },
    );
    assert.ok(!f.calls.some((args) => args[1] === "stop" && args.at(-1) === publisherContainerId));
    assertReclaimed(f);
  }
});

/** 两轮真实编排替身使用独立资源台账，只有前一轮完整回收后才切换。 */
function recoveryFixture(abortOptions = {}, recoveryOptions = {}) {
  const first = fixture({
    acl: true,
    session: true,
    readFault: true,
    faultSource: "opcua",
    abort: true,
    ...abortOptions,
  });
  const second = fixture({
    acl: true,
    session: true,
    freshIdentity: true,
    ...recoveryOptions,
  });
  let active = first;
  let attempts = 0;
  return {
    first,
    second,
    attempts: () => attempts,
    run: (args, showOutput, timeout) => active.run(args, showOutput, timeout),
    deps: {
      review: (run) => {
        if (attempts === 1) {
          assertReclaimed(first);
          active = second;
        }
        attempts += 1;
        assert.ok(attempts <= 2);
        return active.deps.review(run);
      },
      preflight: () => active.deps.preflight(),
      validateFixed: validateMultiprotocolPreflightConfig,
      createLease: () => active.deps.createLease(),
    },
  };
}

void test("异常恢复仅允许独立 Windows 确认，拒绝额外参数、目标和其他模式", () => {
  assert.doesNotThrow(() =>
    assertMultiprotocolRecoveryConfirmation(["--confirm-multiprotocol-recovery"], "win32"),
  );
  for (const args of [
    [],
    ["--confirm-multiprotocol-session"],
    ["--confirm-multiprotocol-read-fault-opcua"],
    ["--confirm-multiprotocol-recovery", gatewayContainerId],
  ]) {
    assert.throws(() => assertMultiprotocolRecoveryConfirmation(args, "win32"), /显式确认/u);
  }
  assert.throws(
    () => assertMultiprotocolRecoveryConfirmation(["--confirm-multiprotocol-recovery"], "linux"),
    /显式确认/u,
  );
});

void test("异常终止及恢复：原会话仅终止 Gateway，完整回收后全新会话重新 ACL 与三协议采集", () => {
  const f = recoveryFixture();
  const result = runMultiprotocolRecoveryCheck(f.run, f.deps);
  assert.equal(f.attempts(), 2);
  assert.equal(result.status, "MULTIPROTOCOL_RECOVERY_PASS");
  assert.equal(result.abortedSession.status, "MULTIPROTOCOL_ABORT_PASS");
  assert.equal(result.abortedSession.gatewayExitCode, 137);
  assert.equal(result.abortedSession.abortEvidence.status, "INTERRUPTED");
  assert.equal(result.abortedSession.abortEvidence.readCount, 6);
  assert.equal(result.abortedSession.abortEvidence.sampleCount, 24);
  assert.equal(result.abortedSession.abortEvidence.terminalAbsent, true);
  assert.equal(result.abortedSession.abortEvidence.driverCleanupVerified, false);
  assert.deepEqual(result.abortedSession.abortAction, {
    role: "gateway",
    action: "SIGKILL_DURING_ACQUISITION",
  });
  assert.equal(Object.hasOwn(result.abortedSession, "acquisitionEvidence"), false);
  assert.equal(result.recoveredSession.status, "MULTIPROTOCOL_SESSION_PASS");
  assert.equal(result.recoveredSession.gatewayExitCode, 0);
  assert.equal(result.recoveredSession.acquisitionEvidence.readCount, 54);
  assert.equal(result.recoveredSession.acquisitionEvidence.sampleCount, 216);
  assert.equal(result.recoveredSession.acquisitionEvidence.tagCount, 12);
  assert.equal(result.recoveredSession.acquisitionEvidence.sessionCount, 3);
  for (const key of [
    "freshProjectVerified",
    "freshResourcesVerified",
    "freshSecretPathsVerified",
    "freshSourceSessionsVerified",
  ]) {
    assert.equal(result[key], true);
  }
  for (const session of [result.abortedSession, result.recoveredSession]) {
    assert.equal(session.aclVerified, true);
    assert.equal(session.resourcesReclaimed, true);
    assert.equal(session.secretsReclaimed, true);
  }
  assert.equal(f.first.calls.filter((args) => args[1] === "kill").length, 1);
  assert.equal(
    f.first.calls.filter((args) => args[1] === "start" && args[2] === gatewayContainerId).length,
    1,
  );
  assert.ok(
    !f.first.calls.some((args) => args[1] === "stop" && args.at(-1) === gatewayContainerId),
  );
  assert.ok(!f.second.calls.some((args) => args[1] === "kill"));
  assertReclaimed(f.first);
  assertReclaimed(f.second);
});

void test("异常终止失败或证据不完整阻断第二会话，仍按原台账回收", () => {
  for (const options of [
    { invalidProgress: true },
    { driftProgress: true },
    { signalFailed: true },
    { gatewayExitCode: 0 },
    { gatewayExitMismatch: true },
    { abortOom: true },
    { staleFaultMember: gatewayContainerId },
    { normalLog: true },
    { driftFinal: true },
  ]) {
    const f = recoveryFixture(options);
    assert.throws(() => runMultiprotocolRecoveryCheck(f.run, f.deps), /三协议异常恢复/u);
    assert.equal(f.attempts(), 1);
    assert.equal(f.second.calls.length, 0);
    assertReclaimed(f.first);
  }
});

void test("异常终止回收失败时禁止新建恢复会话，保留未回收对象", () => {
  const f = recoveryFixture({ failRemove: gatewayContainerId });
  assert.throws(() => runMultiprotocolRecoveryCheck(f.run, f.deps), /资源回收/u);
  assert.equal(f.attempts(), 1);
  assert.equal(f.second.calls.length, 0);
  assert.ok(f.first.containers.has(gatewayContainerId));
  assert.equal(f.first.leaseReleased(), 1);
});

void test("新会话必须重新通过 ACL、完整采集及独立身份，禁止把旧会话当成恢复成功", () => {
  for (const options of [
    { aclSummary: { unauthorizedDeliveries: 1 } },
    { invalidJoint: true },
    { reuseSessions: true },
    { reuseSecretPaths: true },
    { freshIdentity: false },
  ]) {
    const f = recoveryFixture({}, options);
    assert.throws(() => runMultiprotocolRecoveryCheck(f.run, f.deps));
    assert.equal(f.attempts(), 2);
    assertReclaimed(f.first);
    assertReclaimed(f.second);
  }
});
