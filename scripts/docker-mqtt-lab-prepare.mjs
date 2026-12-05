import { Buffer } from "node:buffer";
import { randomBytes } from "node:crypto";
import { mkdtempSync, lstatSync, writeFileSync, unlinkSync, rmdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { isAbsolute, join, win32 } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { ACCEPTED_RISK_IMAGE_ID } from "./docker-mqtt-lab-admission.mjs";

const SERVICES = ["mqtt-broker", "acl-probe", "mqtt-publisher", "gateway"];
const PROJECT = "adui-scada-mqtt-lab";
const PUBLISHER = "scada_mqtt_publisher_password";
const GATEWAY = "scada_mqtt_gateway_password";
const ID = /^[0-9a-f]{64}$/u;
const IMAGE_ID = /^sha256:[0-9a-f]{64}$/u;
const PREFLIGHT = {
  status: "PREFLIGHT_PASS",
  serviceCount: 4,
  residualResources: false,
  brokerStarted: false,
  startupAdmitted: false,
};
const EMPTY = { containers: 0, networks: 0, volumes: 0 };

function requireEvidence(condition, message) {
  if (!condition) throw new Error("MQTT Docker 准备" + message);
}

function secretPath(path) {
  requireEvidence(
    typeof path === "string" &&
      (isAbsolute(path) || win32.isAbsolute(path)) &&
      !/[\r\n\0'$]/u.test(path),
    "秘密路径无效",
  );
  return path.replaceAll("\\", "/");
}

/** 独立环境文件仅包含秘密文件路径，按文件身份回收，不写入根 .env。 */
function createEnvLease(files) {
  const directory = mkdtempSync(join(tmpdir(), "adui-scada-mqtt-config-"));
  const path = join(directory, "mqtt-lab.env");
  const dirIdentity = lstatSync(directory, { bigint: true });
  let fileIdentity;
  let released = false;
  try {
    writeFileSync(
      path,
      "SCADA_MQTT_LAB_PUBLISHER_SECRET_FILE='" +
        files[PUBLISHER] +
        "'\n" +
        "SCADA_MQTT_LAB_GATEWAY_SECRET_FILE='" +
        files[GATEWAY] +
        "'\n",
      { flag: "wx", mode: 0o600 },
    );
    fileIdentity = lstatSync(path, { bigint: true });
  } catch {
    // 无法确认已创建文件的身份时保留现场，不递归删除。
    try {
      rmdirSync(directory);
    } catch {
      /* 保留未确认目录。 */
    }
    throw new Error("MQTT Docker 准备环境文件创建未确认");
  }
  const release = () => {
    if (released) return;
    const dir = lstatSync(directory, { bigint: true });
    const file = lstatSync(path, { bigint: true });
    requireEvidence(
      dir.isDirectory() &&
        dir.dev === dirIdentity.dev &&
        dir.ino === dirIdentity.ino &&
        file.isFile() &&
        file.dev === fileIdentity.dev &&
        file.ino === fileIdentity.ino,
      "环境文件身份变化，禁止删除",
    );
    unlinkSync(path);
    rmdirSync(directory);
    released = true;
  };
  return { path, release };
}

/**
 * 停止态准备端口；真实会话仅传入独立固定入口覆盖文件，仍不执行启动、构建或拉取。
 * @param {string} [overridePath] 独立真实会话的临时覆盖文件。
 */
export function createMqttLabPreparation(run, checks, overridePath = undefined) {
  requireEvidence(
    overridePath === undefined ||
      (typeof overridePath === "string" &&
        (isAbsolute(overridePath) || win32.isAbsolute(overridePath))),
    "会话覆盖路径无效",
  );
  const project = PROJECT + "-" + randomBytes(16).toString("hex");
  const label = "label=com.docker.compose.project=" + project;
  const networkName = project + "_mqtt-lab";
  const images = new Map();
  let entered = false;
  let preparationStage = "preflight";
  let cleanupFailures = [];
  let createAttempted = false;
  let createConfirmed = false;
  let envLease;
  let ledger;

  function checked(args, timeout = 30000) {
    let result;
    try {
      result = run(args, false, timeout);
    } catch {
      throw new Error("MQTT Docker 准备命令未确认完成");
    }
    requireEvidence(
      !result?.error &&
        result?.status === 0 &&
        typeof result.stdout === "string" &&
        Buffer.byteLength(result.stdout) <= 1024 * 1024,
      "命令未确认完成",
    );
    return result.stdout;
  }

  function list(kind, filter) {
    const text = checked([
      kind,
      "ls",
      ...(kind === "container" ? ["--all"] : []),
      "--quiet",
      ...(kind === "volume" ? [] : ["--no-trunc"]),
      "--filter",
      filter,
    ]).trim();
    const ids = text ? text.split(/\r?\n/u) : [];
    requireEvidence(
      new Set(ids).size === ids.length && (kind === "volume" || ids.every((id) => ID.test(id))),
      "资源列表无效",
    );
    return ids;
  }

  function inspect(kind, id) {
    let value;
    try {
      value = JSON.parse(checked([kind, "inspect", id]));
    } catch {
      throw new Error("MQTT Docker 准备对象检查失败");
    }
    requireEvidence(Array.isArray(value) && value.length === 1 && value[0], "对象证据无效");
    return value[0];
  }

  function assertEmpty() {
    for (const kind of ["container", "network", "volume"]) {
      requireEvidence(list(kind, label).length === 0, "项目存在残留资源");
    }
    requireEvidence(list("container", "name=" + project).length === 0, "容器名称冲突");
    requireEvidence(list("network", "name=" + networkName).length === 0, "网络名称冲突");
  }

  function containerOwned(value, id, service) {
    const labels = value.Config?.Labels;
    return (
      value.Id === id &&
      value.Image === images.get(service) &&
      value.Name === "/" + project + "-" + service + "-1" &&
      labels?.["com.docker.compose.project"] === project &&
      labels?.["com.docker.compose.service"] === service &&
      labels?.["com.docker.compose.oneoff"] === "False"
    );
  }

  function networkOwned(value, id) {
    return (
      value.Id === id &&
      value.Name === networkName &&
      value.Labels?.["com.docker.compose.project"] === project &&
      value.Labels?.["com.docker.compose.network"] === "mqtt-lab"
    );
  }

  // 仅在本次随机项目的空基线和创建尝试后发现一次资源；未知、重复对象不进入台账。
  function discover() {
    const containers = new Map();
    let networkId;
    for (const id of list("container", label)) {
      const value = inspect("container", id);
      const service = SERVICES.find((name) => containerOwned(value, id, name));
      if (!service) continue;
      const matches = containers.get(service) ?? [];
      matches.push(id);
      containers.set(service, matches);
    }
    const networks = list("network", label).filter((id) =>
      networkOwned(inspect("network", id), id),
    );
    if (networks.length === 1) networkId = networks[0];
    return {
      containers: Object.fromEntries(
        [...containers]
          .filter(([, ids]) => ids.length === 1)
          .map(([service, ids]) => [service, { id: ids[0], imageId: images.get(service) }]),
      ),
      networkId,
    };
  }

  function prepareAndVerifyIsolation(paths) {
    requireEvidence(!entered, "会话不得重复准备");
    entered = true;
    requireEvidence(isDeepStrictEqual(checks.preflight(), PREFLIGHT), "只读预检未通过");
    preparationStage = "paths";
    const files = {
      [PUBLISHER]: secretPath(paths.publisher),
      [GATEWAY]: secretPath(paths.gateway),
    };
    requireEvidence(files[PUBLISHER] !== files[GATEWAY], "秘密文件不得相同");
    preparationStage = "baseline";
    assertEmpty();
    for (const service of SERVICES) {
      preparationStage = service;
      const target =
        service === "mqtt-broker" ? "broker" : service === "mqtt-publisher" ? "publisher" : service;
      const value = inspect("image", PROJECT + "/" + target + ":local");
      requireEvidence(
        typeof value.Id === "string" &&
          IMAGE_ID.test(value.Id) &&
          value.Os === "linux" &&
          value.Architecture === "amd64",
        "本地镜像身份或平台无效",
      );
      requireEvidence(
        overridePath === undefined ||
          service !== "mqtt-broker" ||
          value.Id === ACCEPTED_RISK_IMAGE_ID,
        "真实会话 Broker 镜像不在已接受范围",
      );
      images.set(service, value.Id);
    }
    preparationStage = "environment";
    envLease = createEnvLease(files);
    const args = [
      "compose",
      "--project-name",
      project,
      "--env-file",
      envLease.path,
      "--file",
      "deploy/docker/compose.mqtt-lab.yaml",
      ...(overridePath === undefined ? [] : ["--file", overridePath]),
      "--profile",
      "mqtt-acl",
      "--profile",
      "mqtt-acquisition",
    ];
    preparationStage = "config";
    checks.validateConfig(
      checked([
        ...args,
        "config",
        "--format",
        "json",
        "--no-path-resolution",
        "--no-env-resolution",
      ]),
      project,
      files,
    );
    // 上一次随机项目若仍有具名资源，禁止开始新的创建；只查询、不接管或删除。
    preparationStage = "prior-resources";
    for (const kind of ["container", "network", "volume"]) {
      requireEvidence(list(kind, "name=" + PROJECT).length === 0, "存在前次实验具名资源");
    }
    preparationStage = "baseline";
    assertEmpty();
    preparationStage = "create";
    createAttempted = true;
    checked([...args, "create", "--no-build", "--pull", "never", "--no-recreate"], 120000);
    createConfirmed = true;
    preparationStage = "ledger";
    ledger = discover();
    requireEvidence(
      Object.keys(ledger.containers).length === SERVICES.length && ledger.networkId,
      "创建资源身份不完整",
    );
    const preparation = Object.freeze({ project, ...ledger, paths: Object.freeze({ ...paths }) });
    preparationStage = "isolation";
    return checks.verifyPrepared(preparation);
  }

  function cleanupOwnedResources() {
    cleanupFailures = [];
    if (createAttempted && !createConfirmed) cleanupFailures.push("create-unconfirmed");
    if (createAttempted) {
      try {
        ledger ??= discover();
      } catch {
        cleanupFailures.push("ledger");
      }
      if (ledger) {
        for (const [service, entry] of Object.entries(ledger.containers)) {
          let stage = "container-query";
          try {
            const present = list("container", "id=" + entry.id);
            if (present.length === 0) continue;
            stage = "container-identity";
            requireEvidence(isDeepStrictEqual(present, [entry.id]), "容器查询身份不一致");
            const value = inspect("container", entry.id);
            requireEvidence(
              containerOwned(value, entry.id, service) &&
                value.State?.Status === "created" &&
                value.State.Running === false,
              "容器归属或停止状态未确认",
            );
            stage = "container-remove";
            checked(["container", "rm", entry.id]);
            stage = "container-confirm";
            requireEvidence(list("container", "id=" + entry.id).length === 0, "容器移除未确认");
          } catch {
            cleanupFailures.push(stage + ":" + service);
          }
        }
        if (ledger.networkId) {
          let stage = "network-query";
          try {
            const present = list("network", "id=" + ledger.networkId);
            if (present.length > 0) {
              stage = "network-identity";
              requireEvidence(isDeepStrictEqual(present, [ledger.networkId]), "网络查询身份不一致");
              const value = inspect("network", ledger.networkId);
              requireEvidence(
                networkOwned(value, ledger.networkId) &&
                  Object.keys(value.Containers ?? {}).length === 0,
                "网络归属或连接未确认",
              );
              stage = "network-remove";
              checked(["network", "rm", ledger.networkId]);
              stage = "network-confirm";
              requireEvidence(
                list("network", "id=" + ledger.networkId).length === 0,
                "网络移除未确认",
              );
            }
          } catch {
            cleanupFailures.push(stage);
          }
        }
      }
      // 即使某个删除或查询失败，也独立复核其余残留和环境文件。
      for (const kind of ["container", "network", "volume"]) {
        try {
          requireEvidence(list(kind, label).length === 0, "项目存在残留资源");
        } catch {
          cleanupFailures.push("residual-" + kind);
        }
      }
      for (const [kind, name] of [
        ["container", project],
        ["network", networkName],
      ]) {
        try {
          requireEvidence(list(kind, "name=" + name).length === 0, "项目存在同名资源");
        } catch {
          cleanupFailures.push("name-" + kind);
        }
      }
    }
    if (envLease) {
      try {
        envLease.release();
      } catch {
        cleanupFailures.push("environment");
      }
    }
    requireEvidence(cleanupFailures.length === 0, "资源回收未确认");
    return Object.freeze({ ...EMPTY });
  }

  return Object.freeze({
    prepareAndVerifyIsolation,
    cleanupOwnedResources,
    getPreparationStage: () => preparationStage,
    getCleanupFailures: () => Object.freeze([...cleanupFailures]),
  });
}

/** 实际端口复用本机连接、严格 Compose 配置及运行时核验；当前不接入启动 CLI。 */
export async function createLocalMqttLabPreparation() {
  const { createLocalDockerRunner } = await import("./docker-opcua-lab.mjs");
  const { preflightMqttLab, validateMqttPreflightConfig } =
    await import("./docker-mqtt-lab-preflight.mjs");
  const { createMqttDockerRuntime } = await import("./docker-mqtt-lab-runtime.mjs");
  const { run } = createLocalDockerRunner();
  return createMqttLabPreparation(run, {
    preflight: () => preflightMqttLab(run),
    validateConfig: (output, project, files) => validateMqttPreflightConfig(output, project, files),
    verifyPrepared: (ownership) => createMqttDockerRuntime(run, ownership).verifyPrepared(),
  });
}
