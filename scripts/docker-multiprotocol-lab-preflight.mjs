import { Buffer } from "node:buffer";
import { resolve } from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";

const PROJECT = "adui-scada-multiprotocol-lab";
const PROFILE = "multiprotocol";
const NETWORKS = ["opcua-lab", "modbus-lab", "mqtt-lab"];
const PUBLISHER = "scada_mqtt_publisher_password";
const GATEWAY = "scada_mqtt_gateway_password";
const SECRET_FILES = {
  [PUBLISHER]: ".local/multiprotocol-preflight/publisher-not-created",
  [GATEWAY]: ".local/multiprotocol-preflight/gateway-not-created",
};
const REFUSAL = ["/bin/sh", "-c", "printf '%s\\n' '三协议联合实验尚未取得运行准入。' >&2; exit 1"];
const FORWARDING = { "net.ipv4.ip_forward": "0", "net.ipv6.conf.all.forwarding": "0" };
const DIGEST = /^sha256:[0-9a-f]{64}$/u;
const ROLES = [
  {
    name: "opcua-simulator",
    image: "adui-scada-opcua-lab/opcua-simulator:local",
    networks: ["opcua-lab"],
    secrets: [],
    command: ["node", "apps/opcua-simulator/src/server-main.mjs"],
  },
  {
    name: "modbus-simulator",
    image: "adui-scada-modbus-lab/modbus-simulator:local",
    networks: ["modbus-lab"],
    secrets: [],
    command: ["node", "apps/modbus-simulator/src/server-main.mjs"],
  },
  {
    name: "mqtt-broker",
    image: "adui-scada-mqtt-lab/broker:local",
    networks: ["mqtt-lab"],
    secrets: [PUBLISHER, GATEWAY],
    command: null,
  },
  {
    name: "acl-probe",
    image: "adui-scada-mqtt-lab/acl-probe:local",
    networks: ["mqtt-lab"],
    secrets: [PUBLISHER, GATEWAY],
    command: ["node", "apps/mqtt-simulator/src/acl-probe-main.mjs"],
  },
  {
    name: "mqtt-publisher",
    image: "adui-scada-mqtt-lab/publisher:local",
    networks: ["mqtt-lab"],
    secrets: [PUBLISHER],
    command: ["node", "apps/mqtt-simulator/src/publisher-main.mjs"],
  },
  {
    name: "gateway",
    image: PROJECT + "/gateway:local",
    networks: NETWORKS,
    secrets: [GATEWAY],
    command: [
      "/bin/sh",
      "apps/gateway/src/multiprotocol-lab-entry.sh",
      "--confirm-multiprotocol-lab",
    ],
  },
];

class MultiprotocolPreflightError extends Error {}

function requireEvidence(condition, stage) {
  if (!condition) throw new MultiprotocolPreflightError("三协议联合预检未通过：" + stage);
}

function equal(actual, expected, stage) {
  requireEvidence(isDeepStrictEqual(actual, expected), stage);
}

function object(value, stage) {
  requireEvidence(value !== null && typeof value === "object" && !Array.isArray(value), stage);
  return value;
}

function parse(output, stage) {
  requireEvidence(typeof output === "string" && Buffer.byteLength(output) <= 128 * 1024, stage);
  try {
    return JSON.parse(output);
  } catch {
    throw new MultiprotocolPreflightError("三协议联合预检 JSON 无效：" + stage);
  }
}

function expectedService(role) {
  const broker = role.name === "mqtt-broker";
  const gateway = role.name === "gateway";
  return {
    image: role.image,
    platform: "linux/amd64",
    profiles: [PROFILE],
    pull_policy: "never",
    entrypoint: REFUSAL,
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
    pids_limit: broker ? 64 : gateway ? 192 : 128,
    mem_limit: broker ? "134217728" : gateway ? "1073741824" : "536870912",
    cpus: broker ? 0.5 : gateway ? 2 : 1,
    init: true,
    restart: "no",
    stop_grace_period: "10s",
    ...(role.secrets.length ? { secrets: role.secrets.map((source) => ({ source })) } : {}),
    ...(gateway ? { sysctls: FORWARDING } : {}),
    networks: Object.fromEntries(role.networks.map((name) => [name, null])),
  };
}

/** 固定拒绝态模型，仅规范化已知等价默认表示，不接受运行入口覆盖。 */
export function validateMultiprotocolPreflightConfig(output) {
  const { name, services, networks, secrets, ...extra } = object(
    parse(output, "Compose 配置"),
    "项目对象",
  );
  equal(extra, {}, "项目额外字段");
  equal(name, PROJECT, "项目名称");
  equal(
    secrets,
    Object.fromEntries(
      Object.entries(SECRET_FILES).map(([key, file]) => [key, { name: PROJECT + "_" + key, file }]),
    ),
    "占位秘密文件",
  );
  const expectedNetworks = Object.fromEntries(
    NETWORKS.map((network) => [
      network,
      { name: PROJECT + "_" + network, driver: "bridge", internal: true },
    ]),
  );
  const actualNetworks = Object.fromEntries(
    Object.entries(object(networks, "网络集合")).map(([key, item]) => {
      const { ipam = {}, ...rest } = object(item, "网络配置");
      equal(ipam, {}, "网络地址配置");
      return [key, rest];
    }),
  );
  equal(actualNetworks, expectedNetworks, "三个独立隔离网络");
  const actualServices = object(services, "服务集合");
  equal(Object.keys(actualServices).length, ROLES.length, "服务数量");
  for (const role of ROLES) {
    requireEvidence(Object.hasOwn(actualServices, role.name), "固定服务集合");
    const actual = { ...object(actualServices[role.name], "服务对象") };
    if (!Object.hasOwn(actual, "command")) actual.command = null;
    if (Number.isSafeInteger(actual.mem_limit)) actual.mem_limit = String(actual.mem_limit);
    if (Array.isArray(actual.secrets)) {
      actual.secrets = actual.secrets.map((item) => {
        if (
          typeof item?.source === "string" &&
          isDeepStrictEqual(item, { source: item.source, target: "/run/secrets/" + item.source })
        )
          return { source: item.source };
        return item;
      });
    }
    actual.networks = Object.fromEntries(
      Object.entries(object(actual.networks, "服务网络")).map(([key, value]) => [
        key,
        isDeepStrictEqual(value, {}) ? null : value,
      ]),
    );
    if (
      role.name === "gateway" &&
      isDeepStrictEqual(actual.sysctls, {
        "net.ipv4.ip_forward": 0,
        "net.ipv6.conf.all.forwarding": 0,
      })
    )
      actual.sysctls = FORWARDING;
    equal(actual, expectedService(role), "固定服务：" + role.name);
  }
}

export function assertMultiprotocolPreflightConfirmation(args, platform = process.platform) {
  requireEvidence(
    platform === "win32" && isDeepStrictEqual(args, ["--confirm-multiprotocol-preflight"]),
    "必须在 Windows 本机显式确认",
  );
}

function checked(run, args, stage) {
  let result;
  try {
    result = run(args, false, 30000);
  } catch {
    throw new MultiprotocolPreflightError("三协议联合 Docker 查询失败：" + stage);
  }
  requireEvidence(
    !result?.error &&
      result?.status === 0 &&
      typeof result.stdout === "string" &&
      Buffer.byteLength(result.stdout) <= 128 * 1024,
    stage,
  );
  return result.stdout;
}

/** 复用固定 Broker 审核，只读检查六个本地镜像身份及固定拒绝态；不创建资源。 */
export function preflightMultiprotocolLab(run, reviewBroker) {
  requireEvidence(
    ["amd64", "x86_64"].includes(
      checked(run, ["info", "--format", "{{.Architecture}}"], "引擎架构").trim(),
    ),
    "仅允许 Linux AMD64 引擎",
  );
  for (const [kind, stage] of [
    ["container", "容器"],
    ["network", "网络"],
    ["volume", "卷"],
  ]) {
    for (const filter of ["name=" + PROJECT, "label=com.docker.compose.project=" + PROJECT]) {
      const output = checked(
        run,
        [kind, "ls", ...(kind === "container" ? ["--all"] : []), "--quiet", "--filter", filter],
        stage + "残留查询",
      );
      requireEvidence(output.trim() === "", stage + "存在联合实验残留");
    }
  }
  validateMultiprotocolPreflightConfig(
    checked(
      run,
      [
        "compose",
        "--project-name",
        PROJECT,
        "--env-file",
        "deploy/docker/multiprotocol-lab.preflight.env",
        "--file",
        "deploy/docker/compose.multiprotocol-lab.yaml",
        "--profile",
        PROFILE,
        "config",
        "--format",
        "json",
        "--no-path-resolution",
        "--no-env-resolution",
      ],
      "Compose 规范化配置",
    ),
  );
  let broker;
  try {
    broker = reviewBroker(run);
  } catch {
    throw new MultiprotocolPreflightError("三协议联合预检未通过：固定 Broker 审核");
  }
  requireEvidence(
    broker?.status === "ADMISSION_BLOCKED" &&
      broker.localIdentityVerified === true &&
      broker.riskAccepted === true &&
      broker.acceptedRiskCount === 22 &&
      broker.platform === "linux/amd64" &&
      typeof broker.localImageId === "string" &&
      DIGEST.test(broker.localImageId) &&
      broker.localImageId === broker.riskAcceptanceImageId &&
      broker.brokerStarted === false &&
      broker.startupAdmitted === false,
    "固定 Broker 风险范围",
  );
  const images = {};
  for (const role of ROLES) {
    if (role.name === "mqtt-broker") {
      images[role.name] = broker.localImageId;
      continue;
    }
    const stage = "本地镜像：" + role.name;
    const values = parse(checked(run, ["image", "inspect", role.image], stage), stage);
    requireEvidence(Array.isArray(values) && values.length === 1, stage);
    const image = object(values[0], stage);
    const allowedUsers =
      role.name === "opcua-simulator" || role.name === "modbus-simulator"
        ? ["node", "1000:1000"]
        : ["1000:1000"];
    requireEvidence(
      typeof image.Id === "string" &&
        DIGEST.test(image.Id) &&
        image.Os === "linux" &&
        image.Architecture === "amd64" &&
        Array.isArray(image.RepoTags) &&
        image.RepoTags.includes(role.image) &&
        allowedUsers.includes(image.Config?.User) &&
        isDeepStrictEqual(image.Config?.Entrypoint, ["docker-entrypoint.sh"]) &&
        isDeepStrictEqual(image.Config?.Cmd, role.command) &&
        (image.Config?.Volumes == null || isDeepStrictEqual(image.Config.Volumes, {})),
      stage,
    );
    images[role.name] = image.Id;
  }
  requireEvidence(new Set(Object.values(images)).size === ROLES.length, "镜像身份重复");
  return Object.freeze({
    status: "MULTIPROTOCOL_PREFLIGHT_PASS",
    serviceCount: 6,
    networkCount: 3,
    localImageCount: 6,
    images: Object.freeze(images),
    forwardingDisabledInConfig: true,
    residualResources: false,
    containersCreated: false,
    brokerStarted: false,
    startupAdmitted: false,
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    assertMultiprotocolPreflightConfirmation(process.argv.slice(2));
    const { createLocalDockerRunner } = await import("./docker-opcua-lab.mjs");
    const { reviewLocalMqttBrokerAdmission } = await import("./docker-mqtt-lab-admission.mjs");
    const { run } = createLocalDockerRunner();
    const result = preflightMultiprotocolLab(run, reviewLocalMqttBrokerAdmission);
    process.stdout.write(JSON.stringify(result) + "\n");
  } catch (error) {
    process.stderr.write(
      error instanceof MultiprotocolPreflightError
        ? error.message + "\n"
        : "三协议联合本机预检未完成。\n",
    );
    process.exitCode = 1;
  }
}
