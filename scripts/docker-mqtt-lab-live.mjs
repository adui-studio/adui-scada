import { createHash } from "node:crypto";
import {
  existsSync,
  lstatSync,
  mkdtempSync,
  readFileSync,
  rmdirSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";

import { ACCEPTED_RISK_IMAGE_ID, MQTT_BROKER_ENTRYPOINT } from "./docker-mqtt-lab-admission.mjs";

const MQTT_LAB_ACCEPTED_IMAGE = ACCEPTED_RISK_IMAGE_ID;
const MQTT_LAB_BROKER_ENTRY = MQTT_BROKER_ENTRYPOINT;
const MANIFEST = "sha256:339bc867f81aff6a22c106563858b2b52612b38e4aa783d8a8e018202168d984";
const FILES = Object.freeze([
  ["scada-mqtt.conf", "0f0d4601fa9b8d92a8f5fdaba754d60937c1489feb6b7c8db54207215da6d7fa"],
  ["scada-mqtt.acl", "9d8226e3d51a90096c679b97bfa056a0475cb4f973c350cb75247a96b39f1b34"],
  ["scada-mqtt-start.sh", "1b1f7a6b78d9bd95d8d4ba20c1369104fd39384f8911ffa18c0a4b56203ccaff"],
]);
const EMPTY = { containers: 0, networks: 0, volumes: 0 };
const BROKER_ONLY = ["mqtt-broker"];
class LiveError extends Error {}
function requireEvidence(condition, message) {
  if (!condition) throw new LiveError(`MQTT 真实实验：${message}`);
}

export function assertMqttLiveConfirmation(args, platform = process.platform) {
  requireEvidence(
    platform === "win32" && isDeepStrictEqual(args, ["--confirm-mqtt-session"]),
    "仅允许 Windows 本机显式单次确认",
  );
}

/** 只接受本次已评审的实验镜像，不把局部来源核验当作生产构建证明。 */
export function assertMqttLiveImage(evidence) {
  requireEvidence(
    evidence?.riskAccepted === true &&
      evidence.localIdentityVerified === true &&
      evidence.localImageId === MQTT_LAB_ACCEPTED_IMAGE &&
      evidence.riskAcceptanceImageId === MQTT_LAB_ACCEPTED_IMAGE &&
      evidence.configuredPlatformManifest === MANIFEST &&
      evidence.platform === "linux/amd64" &&
      evidence.startupAdmitted === false,
    "镜像风险接受或身份不一致",
  );
}

function sameIdentity(left, right) {
  return left.dev === right.dev && left.ino === right.ino;
}

/** 非秘密临时覆盖文件和三份镜像配置证据，按身份精确回收。 */
export function createEvidenceLease() {
  const directory = mkdtempSync(join(tmpdir(), "adui-scada-mqtt-live-"));
  const original = lstatSync(directory, { bigint: true });
  const owned = new Map();
  let released = false;
  function assertDirectory() {
    const current = lstatSync(directory, { bigint: true });
    requireEvidence(current.isDirectory() && sameIdentity(current, original), "证据目录身份变化");
  }
  function capture(path) {
    assertDirectory();
    const info = lstatSync(path, { bigint: true });
    requireEvidence(info.isFile(), "证据文件类型无效");
    const prior = owned.get(path);
    requireEvidence(!prior || sameIdentity(prior, info), "证据文件身份变化");
    owned.set(path, info);
    return info;
  }
  function createPath(name) {
    assertDirectory();
    const path = join(directory, name);
    requireEvidence(!existsSync(path), "证据文件已存在");
    return path;
  }
  function release() {
    if (released) return;
    assertDirectory();
    let failed = false;
    for (const [path, info] of owned) {
      try {
        const current = lstatSync(path, { bigint: true });
        requireEvidence(current.isFile() && sameIdentity(current, info), "证据文件身份变化");
        unlinkSync(path);
        owned.delete(path);
      } catch {
        failed = true;
      }
    }
    try {
      rmdirSync(directory);
    } catch {
      failed = true;
    }
    requireEvidence(!failed, "证据文件回收未确认");
    released = true;
  }
  return { createPath, capture, release };
}

function writeOverride(lease) {
  const path = lease.createPath("compose.live.json");
  writeFileSync(
    path,
    JSON.stringify({ services: { "mqtt-broker": { entrypoint: MQTT_LAB_BROKER_ENTRY } } }) + "\n",
    { flag: "wx", mode: 0o600 },
  );
  lease.capture(path);
  return path;
}

/** 仅从已核验的停止态 Broker 复制固定非秘密文件，不执行镜像内程序。 */
export function verifyBrokerFiles(run, lease, id) {
  requireEvidence(typeof id === "string" && /^[0-9a-f]{64}$/u.test(id), "Broker 容器身份无效");
  for (const [name, expected] of FILES) {
    const path = lease.createPath(name);
    let result;
    try {
      result = run(["container", "cp", `${id}:/mosquitto/config/${name}`, path], false, 30000);
    } finally {
      if (existsSync(path)) lease.capture(path);
    }
    requireEvidence(!result?.error && result?.status === 0, "Broker 配置取证失败");
    const info = lease.capture(path);
    requireEvidence(
      info.size > 0n &&
        info.size <= 65536n &&
        createHash("sha256").update(readFileSync(path)).digest("hex") === expected,
      "Broker 配置内容与已评审源码不一致",
    );
  }
}

/** 仅在显式获准的 CLI 装配中调用，所有 Docker 身份与隔离核验复用现有端口。 */
export function createMqttLivePort(run, deps) {
  let lease;
  let preparation;
  let runtime;
  let admitted = false;
  let prepared = false;
  let aclRetired = false;
  const assertAdmission = () => {
    requireEvidence(!admitted, "不得重复使用单次准入");
    assertMqttLiveImage(deps.review(run));
    admitted = true;
    return true;
  };
  const preflight = () => {
    requireEvidence(admitted, "尚未确认单次准入");
    return deps.preflight(run);
  };
  const prepareAndVerifyIsolation = (paths) => {
    requireEvidence(admitted && !lease, "隔离资源准备未获准或重复进入");
    lease = createEvidenceLease();
    const overridePath = writeOverride(lease);
    preparation = deps.createPreparation(
      run,
      {
        preflight,
        validateConfig: (output, project, files) =>
          deps.validateConfig(output, project, files, true),
        verifyPrepared: (ownership) => {
          const candidate = deps.createRuntime(run, ownership, true);
          const result = candidate.verifyPrepared();
          requireEvidence(
            isDeepStrictEqual(result, { verified: true, runningServices: [] }),
            "停止态隔离未确认",
          );
          verifyBrokerFiles(run, lease, ownership.containers["mqtt-broker"].id);
          requireEvidence(
            isDeepStrictEqual(candidate.verifyPrepared(), result),
            "配置取证后停止态隔离变化",
          );
          runtime = candidate;
          return result;
        },
      },
      overridePath,
    );
    const result = preparation.prepareAndVerifyIsolation(paths);
    prepared = true;
    return result;
  };
  const startBroker = async () => {
    requireEvidence(prepared && runtime, "Broker 启动前置证据缺失");
    runtime.startService("mqtt-broker");
    await runtime.waitBrokerReady();
    return { ready: true, runningServices: runtime.runningServices() };
  };
  const runAcl = () => {
    requireEvidence(prepared && runtime, "ACL 阶段尚未准备");
    runtime.startService("acl-probe");
    const exit = runtime.waitForExit("acl-probe");
    return { ...exit, stdout: runtime.readLogs("acl-probe") };
  };
  const retireAcl = () => {
    runtime.retireAcl();
    const runningServices = runtime.runningServices();
    requireEvidence(isDeepStrictEqual(runningServices, BROKER_ONLY), "ACL 退出后角色集合不一致");
    aclRetired = true;
    return { probeRemoved: true, runningServices };
  };
  const runAcquisition = () => {
    requireEvidence(aclRetired, "ACL 尚未退出隔离");
    runtime.startService("mqtt-publisher");
    runtime.startService("gateway");
    const gateway = runtime.waitForExit("gateway");
    const stdout = runtime.readLogs("gateway");
    const publisher = runtime.stopPublisher();
    return {
      gateway: { ...gateway, stdout },
      publisher,
      brokerRunning: isDeepStrictEqual(runtime.runningServices(), BROKER_ONLY),
    };
  };
  const cleanupOwnedResources = () => {
    let failed = false;
    for (const port of [runtime, preparation]) {
      if (!port) continue;
      try {
        requireEvidence(
          isDeepStrictEqual(port.cleanupOwnedResources(), EMPTY),
          "Docker 资源回收未确认",
        );
      } catch {
        failed = true;
      }
    }
    try {
      lease?.release();
    } catch {
      failed = true;
    }
    requireEvidence(!failed, "会话资源或证据回收未确认");
    return { ...EMPTY };
  };
  return Object.freeze({
    assertAdmission,
    preflight,
    prepareAndVerifyIsolation,
    startBroker,
    runAcl,
    retireAcl,
    runAcquisition,
    cleanupOwnedResources,
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    assertMqttLiveConfirmation(process.argv.slice(2));
    const { createLocalDockerRunner } = await import("./docker-opcua-lab.mjs");
    const { reviewLocalMqttBrokerAdmission } = await import("./docker-mqtt-lab-admission.mjs");
    const { preflightMqttLab, validateMqttPreflightConfig } =
      await import("./docker-mqtt-lab-preflight.mjs");
    const { createMqttLabPreparation } = await import("./docker-mqtt-lab-prepare.mjs");
    const { createMqttDockerRuntime } = await import("./docker-mqtt-lab-runtime.mjs");
    const { runMqttLabSession } = await import("./docker-mqtt-lab-session.mjs");
    const { run } = createLocalDockerRunner();
    const port = createMqttLivePort(run, {
      review: reviewLocalMqttBrokerAdmission,
      preflight: preflightMqttLab,
      validateConfig: validateMqttPreflightConfig,
      createPreparation: createMqttLabPreparation,
      createRuntime: createMqttDockerRuntime,
    });
    const result = await runMqttLabSession(port);
    process.stdout.write(
      JSON.stringify({
        ...result,
        brokerImageId: MQTT_LAB_ACCEPTED_IMAGE,
        brokerFilesVerified: 3,
        aclVerified: true,
        brokerStarted: true,
        startupAdmitted: true,
        nonProductionOnly: true,
      }) + "\n",
    );
  } catch (error) {
    const messages =
      error instanceof AggregateError
        ? error.errors.map((item) => (item instanceof Error ? item.message : "MQTT 实验会话未通过"))
        : [];
    process.stderr.write(
      (error instanceof LiveError
        ? error.message
        : messages.length
          ? messages.join("；")
          : "MQTT 真实实验未完成。") + "\n",
    );
    process.exitCode = 1;
  }
}
