import { Buffer } from "node:buffer";
import { resolve } from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";
import { MQTT_BROKER_ENTRYPOINT } from "./docker-mqtt-lab-admission.mjs";

const PROJECT = "adui-scada-mqtt-lab";
const NETWORK = "mqtt-lab";
const PUBLISHER = "scada_mqtt_publisher_password";
const GATEWAY = "scada_mqtt_gateway_password";
const REFUSAL = ["/bin/sh", "-c", "printf '%s\\n' 'MQTT 实验尚未取得启动准入。' >&2; exit 1"];
const SERVICE_NAMES = ["mqtt-broker", "acl-probe", "mqtt-publisher", "gateway"];
const SECRET_FILES = {
  [PUBLISHER]: ".local/mqtt-preflight/publisher-not-created",
  [GATEWAY]: ".local/mqtt-preflight/gateway-not-created",
};
const CONFIG_ARGS = Object.freeze([
  "compose",
  "--project-name",
  PROJECT,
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
]);
const LABEL = "label=com.docker.compose.project=" + PROJECT;

class MqttPreflightError extends Error {}

function requireEqual(actual, expected, stage) {
  if (!isDeepStrictEqual(actual, expected)) {
    throw new MqttPreflightError("MQTT 预检配置不符合固定契约：" + stage);
  }
}

/** 只报告固定契约中的字段名，未知键及所有配置值均不回显。 */
function requireServiceEqual(actual, expected, serviceName) {
  if (isDeepStrictEqual(actual, expected)) return;
  const fields = Object.keys(expected).filter(
    (field) => !Object.hasOwn(actual, field) || !isDeepStrictEqual(actual[field], expected[field]),
  );
  if (Object.keys(actual).some((field) => !Object.hasOwn(expected, field))) {
    fields.push("额外字段");
  }
  throw new MqttPreflightError(
    "MQTT 预检配置不符合固定契约：" + serviceName + "；差异字段：" + fields.join("、"),
  );
}

function object(value) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new MqttPreflightError("MQTT 预检配置对象无效");
  }
  return value;
}

function expectedService(name, admittedBroker) {
  const broker = name === "mqtt-broker";
  const target = name === "mqtt-publisher" ? "publisher" : name;
  const secrets =
    name === "gateway" ? [GATEWAY] : name === "mqtt-publisher" ? [PUBLISHER] : [PUBLISHER, GATEWAY];
  return {
    image: PROJECT + "/" + (broker ? "broker" : target) + ":local",
    platform: "linux/amd64",
    profiles: broker
      ? ["mqtt-acl", "mqtt-acquisition"]
      : [name === "acl-probe" ? "mqtt-acl" : "mqtt-acquisition"],
    build: {
      context: "../..",
      dockerfile: broker
        ? "deploy/docker/Dockerfile.mqtt-broker-lab"
        : "deploy/docker/Dockerfile.mqtt-lab",
      ...(broker ? {} : { target }),
    },
    command: null,
    entrypoint: broker ? (admittedBroker ? MQTT_BROKER_ENTRYPOINT : REFUSAL) : null,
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
    networks: { [NETWORK]: null },
  };
}

/** 验证实际 Compose 规范化模型，仅接受明确的等价默认表示，不放行未知字段。 */
export function validateMqttPreflightConfig(
  output,
  project = PROJECT,
  secretFiles = SECRET_FILES,
  admittedBroker = false,
) {
  requireEqual(typeof admittedBroker, "boolean", "真实会话入口模式");
  if (admittedBroker) requireEqual(project !== PROJECT, true, "真实会话独立项目");
  if (project === PROJECT) {
    requireEqual(secretFiles, SECRET_FILES, "占位秘密文件");
  } else {
    requireEqual(
      typeof project === "string" && /^adui-scada-mqtt-lab-[0-9a-f]{32}$/u.test(project),
      true,
      "独立会话项目",
    );
    requireEqual(
      Object.keys(object(secretFiles)).sort(),
      Object.keys(SECRET_FILES).sort(),
      "秘密文件集合",
    );
    requireEqual(
      Object.values(secretFiles).every((file) => typeof file === "string" && file.length > 0) &&
        secretFiles[PUBLISHER] !== secretFiles[GATEWAY],
      true,
      "独立秘密文件路径",
    );
  }
  if (typeof output !== "string" || Buffer.byteLength(output) > 128 * 1024) {
    throw new MqttPreflightError("MQTT 预检配置文本无效或超限");
  }
  let model;
  try {
    model = JSON.parse(output);
  } catch {
    throw new MqttPreflightError("MQTT 预检配置 JSON 无效");
  }
  const { name, services, networks, secrets, ...extra } = object(model);
  requireEqual(extra, {}, "项目额外字段");
  requireEqual(name, project, "项目名称");
  const serviceKeys = Object.keys(object(services));
  requireEqual(serviceKeys.length, SERVICE_NAMES.length, "服务集合数量");
  requireEqual(
    SERVICE_NAMES.every((serviceName) => Object.hasOwn(services, serviceName)),
    true,
    "服务集合",
  );
  requireEqual(Object.keys(object(networks)), [NETWORK], "网络集合");
  const { ipam = {}, ...network } = object(networks[NETWORK]);
  requireEqual(ipam, {}, "网络地址配置");
  requireEqual(
    network,
    { name: project + "_" + NETWORK, driver: "bridge", internal: true },
    "隔离网络",
  );
  requireEqual(
    secrets,
    Object.fromEntries(
      Object.entries(secretFiles).map(([key, file]) => [key, { name: project + "_" + key, file }]),
    ),
    "占位秘密文件",
  );
  for (const serviceName of SERVICE_NAMES) {
    const service = object(services[serviceName]);
    const expected = expectedService(serviceName, admittedBroker);
    const actual = { ...service };
    // 兼容 Compose V2/V5 的空网络配置、默认命令以及字节值 JSON 表示。
    if (isDeepStrictEqual(actual.networks, { [NETWORK]: {} }))
      actual.networks = { [NETWORK]: null };
    if (!Object.hasOwn(actual, "command")) actual.command = null;
    if (!Object.hasOwn(actual, "entrypoint")) actual.entrypoint = null;
    if (Number.isSafeInteger(actual.mem_limit)) actual.mem_limit = String(actual.mem_limit);
    // Compose 会为短格式 secret 补全默认容器目标；仅接受精确等价表示。
    if (Array.isArray(actual.secrets)) {
      actual.secrets = actual.secrets.map((secret) => {
        if (
          typeof secret?.source === "string" &&
          isDeepStrictEqual(secret, {
            source: secret.source,
            target: "/run/secrets/" + secret.source,
          })
        ) {
          return { source: secret.source };
        }
        return secret;
      });
    }
    requireServiceEqual(actual, expected, serviceName);
  }
}

function checked(run, args, stage) {
  const result = run([...args], false, 30000);
  if (result?.error || result?.status !== 0 || typeof result.stdout !== "string") {
    throw new MqttPreflightError("MQTT Docker 只读查询失败：" + stage);
  }
  return result.stdout;
}

/** 仅查询本机架构、指定项目残留和配置；不创建秘密文件、容器、网络或镜像。 */
export function preflightMqttLab(run) {
  if (
    !["amd64", "x86_64"].includes(
      checked(run, ["info", "--format", "{{.Architecture}}"], "引擎架构").trim(),
    )
  ) {
    throw new MqttPreflightError("MQTT 实验仅允许 Linux AMD64 引擎");
  }
  for (const [args, stage] of [
    [["container", "ls", "--all", "--quiet", "--filter", LABEL], "容器"],
    [["network", "ls", "--quiet", "--filter", LABEL], "网络"],
    [["volume", "ls", "--quiet", "--filter", LABEL], "卷"],
  ]) {
    if (checked(run, args, stage + "残留检查").trim()) {
      throw new MqttPreflightError("MQTT 实验项目存在残留" + stage + "，禁止继续");
    }
  }
  validateMqttPreflightConfig(checked(run, CONFIG_ARGS, "Compose 规范化配置"));
  return Object.freeze({
    status: "PREFLIGHT_PASS",
    serviceCount: 4,
    residualResources: false,
    brokerStarted: false,
    startupAdmitted: false,
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    if (process.argv.length !== 2) throw new MqttPreflightError("MQTT Docker 预检不接受额外参数");
    const { createLocalDockerRunner } = await import("./docker-opcua-lab.mjs");
    const { run } = createLocalDockerRunner();
    const result = preflightMqttLab(run);
    process.stdout.write(JSON.stringify(result) + "\n");
  } catch (error) {
    process.stderr.write(
      error instanceof MqttPreflightError
        ? error.message + "\n"
        : "MQTT Docker 本机预检未完成，请检查 Docker Desktop。\n",
    );
    process.exitCode = 1;
  }
}
