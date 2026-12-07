import { Buffer } from "node:buffer";
import { randomBytes } from "node:crypto";
import { lstatSync, mkdtempSync, rmdirSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { isAbsolute, join, resolve, win32 } from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";
import { ACCEPTED_RISK_IMAGE_ID, MQTT_BROKER_ENTRYPOINT } from "./docker-mqtt-lab-admission.mjs";
import { validateMqttAclEvidence } from "./docker-mqtt-evidence.mjs";
import { runMultiprotocolReadFaultAction } from "./docker-multiprotocol-fault-action.mjs";
import {
  assertMultiprotocolFreshIdentity,
  collectMultiprotocolSessionIds,
  runMultiprotocolAbortAction,
  validateMultiprotocolAbortedEvidence,
} from "./docker-multiprotocol-recovery.mjs";
import {
  validateMultiprotocolProgressPrefix,
  validateMultiprotocolReadFaultTimeline,
} from "./docker-multiprotocol-progress.mjs";
import {
  formatMultiprotocolEvidenceFailure,
  validateMultiprotocolGatewayEvidence,
  validateMultiprotocolFaultEvidence,
} from "./docker-multiprotocol-evidence.mjs";
import {
  assertMqttLiveImage,
  createEvidenceLease,
  verifyBrokerFiles,
} from "./docker-mqtt-lab-live.mjs";

const PROJECT = "adui-scada-multiprotocol-lab";
const NETWORKS = ["opcua-lab", "modbus-lab", "mqtt-lab"];
const PUB = "scada_mqtt_publisher_password";
const GW = "scada_mqtt_gateway_password";
const ROLES = {
  "opcua-simulator": { networks: [NETWORKS[0]], secrets: [] },
  "modbus-simulator": { networks: [NETWORKS[1]], secrets: [] },
  "mqtt-broker": { networks: [NETWORKS[2]], secrets: [PUB, GW] },
  "acl-probe": { networks: [NETWORKS[2]], secrets: [PUB, GW] },
  "mqtt-publisher": { networks: [NETWORKS[2]], secrets: [PUB] },
  gateway: { networks: NETWORKS, secrets: [GW] },
};
const ID = /^[0-9a-f]{64}$/u;
const DIGEST = /^sha256:[0-9a-f]{64}$/u;
const REFUSAL = ["/bin/sh", "-c", "printf '%s\\n' '三协议联合实验尚未取得运行准入。' >&2; exit 1"];
const ACL_ENTRY = ["docker-entrypoint.sh"];
const ACL_COMMAND = ["node", "apps/mqtt-simulator/src/acl-probe-main.mjs"];
const ACL_OVERRIDE = {
  services: {
    "mqtt-broker": { entrypoint: MQTT_BROKER_ENTRYPOINT },
    "acl-probe": { entrypoint: ACL_ENTRY, command: ACL_COMMAND },
  },
};
const ACQUISITION_ROLES = ["opcua-simulator", "modbus-simulator", "mqtt-publisher", "gateway"];
const ACQUISITION_OVERRIDE = {
  services: {
    ...ACL_OVERRIDE.services,
    "opcua-simulator": {
      entrypoint: ACL_ENTRY,
      command: ["node", "apps/opcua-simulator/src/server-main.mjs"],
    },
    "modbus-simulator": {
      entrypoint: ACL_ENTRY,
      command: ["node", "apps/modbus-simulator/src/server-main.mjs"],
    },
    "mqtt-publisher": {
      entrypoint: ACL_ENTRY,
      command: ["node", "apps/mqtt-simulator/src/publisher-main.mjs"],
    },
    gateway: {
      entrypoint: ACL_ENTRY,
      command: [
        "/bin/sh",
        "apps/gateway/src/multiprotocol-lab-entry.sh",
        "--confirm-multiprotocol-lab",
      ],
    },
  },
};
function faultRoleForSource(source) {
  switch (source) {
    case "opcua":
      return "opcua-simulator";
    case "modbus":
      return "modbus-simulator";
    case "mqtt":
      return "mqtt-broker";
    default:
      throw new StoppedError("三协议连接故障必须指定固定来源");
  }
}

function createFaultOverride(source, readFault) {
  faultRoleForSource(source);
  return {
    services: {
      ...ACQUISITION_OVERRIDE.services,
      gateway: {
        entrypoint: ACL_ENTRY,
        command: [
          "/bin/sh",
          "apps/gateway/src/multiprotocol-lab-entry.sh",
          (readFault ? "--confirm-multiprotocol-read-fault-" : "--confirm-multiprotocol-fault-") +
            source,
        ],
      },
    },
  };
}

const SIMULATOR_PORTS = { "opcua-simulator": "12E8", "modbus-simulator": "05DE" };
// 只查询本容器监听表，不连接设备或网络目标；端口来自固定角色白名单。
const LISTEN_SCRIPT =
  "const fs=require('node:fs');const port=process.argv[1];const ready=()=>['/proc/net/tcp','/proc/net/tcp6'].some(p=>fs.existsSync(p)&&fs.readFileSync(p,'utf8').split('\\n').some(l=>{const f=l.trim().split(/\\s+/);return f[1]?.endsWith(':'+port)&&f[3]==='0A'}));let n=0;function poll(){if(ready())return;if(++n>=30){process.exitCode=1;return}setTimeout(poll,500)}poll()";
class StoppedError extends Error {}
function requireEvidence(condition, stage) {
  if (!condition) throw new StoppedError("三协议联合停止态：" + stage);
}
function equal(left, right) {
  return isDeepStrictEqual(left, right);
}
function empty(value) {
  return value == null || equal(value, []) || equal(value, {});
}
function sameSet(left, right) {
  return (
    left.length === right.length &&
    new Set(left).size === left.length &&
    right.every((item) => left.includes(item))
  );
}
function secretPath(path) {
  requireEvidence(
    typeof path === "string" &&
      (isAbsolute(path) || win32.isAbsolute(path)) &&
      !/[\r\n\0'$]/u.test(path),
    "占位路径无效",
  );
  return path.replaceAll("\\", "/");
}
function sourceMatches(source, expected) {
  if (typeof source !== "string") return false;
  const actual = source.replaceAll("\\", "/");
  if (actual === expected) return true;
  const match = /^([a-z]):\/(.+)$/iu.exec(expected);
  if (!match) return false;
  const drive = match[1].toLowerCase();
  const tail = match[2];
  return [
    drive + ":/" + tail,
    drive.toUpperCase() + ":/" + tail,
    "/run/desktop/mnt/host/" + drive + "/" + tail,
    "/host_mnt/" + drive + "/" + tail,
  ].includes(actual);
}

export function assertMultiprotocolStoppedConfirmation(args, platform = process.platform) {
  requireEvidence(
    platform === "win32" && equal(args, ["--confirm-multiprotocol-stopped"]),
    "仅允许 Windows 本机显式确认",
  );
}

export function assertMultiprotocolAclConfirmation(args, platform = process.platform) {
  requireEvidence(
    platform === "win32" && equal(args, ["--confirm-multiprotocol-acl"]),
    "联合 ACL 仅允许 Windows 本机显式确认",
  );
}

export function assertMultiprotocolAcquisitionConfirmation(args, platform = process.platform) {
  requireEvidence(
    platform === "win32" && equal(args, ["--confirm-multiprotocol-session"]),
    "联合采集仅允许 Windows 本机显式确认",
  );
}

/** 独立故障入口只接受 Windows 及三个固定确认参数之一。 */
export function assertMultiprotocolConnectionFaultConfirmation(args, platform = process.platform) {
  requireEvidence(platform === "win32" && args.length === 1, "连接故障仅允许 Windows 本机显式确认");
  switch (args[0]) {
    case "--confirm-multiprotocol-fault-opcua":
      return "opcua";
    case "--confirm-multiprotocol-fault-modbus":
      return "modbus";
    case "--confirm-multiprotocol-fault-mqtt":
      return "mqtt";
    default:
      throw new StoppedError("三协议连接故障必须指定固定显式确认");
  }
}

/** 中途故障使用独立确认，不能复用连接故障或正常采集参数。 */
export function assertMultiprotocolReadFaultConfirmation(args, platform = process.platform) {
  requireEvidence(platform === "win32" && args.length === 1, "中途故障仅允许 Windows 本机显式确认");
  switch (args[0]) {
    case "--confirm-multiprotocol-read-fault-opcua":
      return "opcua";
    case "--confirm-multiprotocol-read-fault-modbus":
      return "modbus";
    case "--confirm-multiprotocol-read-fault-mqtt":
      return "mqtt";
    default:
      throw new StoppedError("三协议中途故障必须指定固定显式确认");
  }
}

/** 异常恢复只允许独立 Windows 确认，不接收容器 ID 或其他操作参数。 */
export function assertMultiprotocolRecoveryConfirmation(args, platform = process.platform) {
  requireEvidence(
    platform === "win32" && equal(args, ["--confirm-multiprotocol-recovery"]),
    "异常恢复仅允许 Windows 本机显式确认",
  );
}

/** 只允许固定 Broker 和 ACL 探针入口；其余配置仍由原拒绝态校验器完整核验。 */
export function validateMultiprotocolAclConfig(output, project, files, validateFixed) {
  validateAdmittedConfig(output, project, files, validateFixed, ACL_OVERRIDE);
}

/** 六角色入口仅供独立联合采集会话，普通 Compose 仍拒绝启动。 */
export function validateMultiprotocolAcquisitionConfig(output, project, files, validateFixed) {
  validateAdmittedConfig(output, project, files, validateFixed, ACQUISITION_OVERRIDE);
}

function validateAdmittedConfig(output, project, files, validateFixed, override) {
  requireEvidence(
    typeof output === "string" && Buffer.byteLength(output) <= 128 * 1024,
    "联合 ACL 配置大小无效",
  );
  const model = JSON.parse(output);
  for (const [role, expected] of Object.entries(override.services)) {
    const service = model?.services?.[role];
    requireEvidence(
      equal(service?.entrypoint, expected.entrypoint) &&
        (role === "mqtt-broker"
          ? service.command == null
          : equal(service.command, expected.command)),
      "联合 ACL 入口覆盖不一致",
    );
    service.entrypoint = REFUSAL;
    service.command = null;
  }
  validateMultiprotocolStoppedConfig(JSON.stringify(model), project, files, validateFixed);
}

/** 只转换经精确核验的随机项目名称与秘密文件路径，其他字段完整交给既有拒绝态校验。 */
export function validateMultiprotocolStoppedConfig(output, project, files, validateFixed) {
  requireEvidence(/^adui-scada-multiprotocol-lab-[0-9a-f]{32}$/u.test(project), "随机项目无效");
  requireEvidence(
    typeof output === "string" && Buffer.byteLength(output) <= 128 * 1024,
    "配置大小无效",
  );
  const model = JSON.parse(output);
  requireEvidence(model?.name === project, "项目名称不一致");
  model.name = PROJECT;
  for (const network of NETWORKS) {
    requireEvidence(model.networks?.[network]?.name === project + "_" + network, "网络名称不一致");
    model.networks[network].name = PROJECT + "_" + network;
  }
  for (const [name, placeholder] of [
    [PUB, "publisher"],
    [GW, "gateway"],
  ]) {
    const secret = model.secrets?.[name];
    requireEvidence(
      secret?.name === project + "_" + name && secret.file === files[name],
      "占位文件不一致",
    );
    secret.name = PROJECT + "_" + name;
    secret.file = ".local/multiprotocol-preflight/" + placeholder + "-not-created";
  }
  validateFixed(JSON.stringify(model));
}

/** 临时环境文件仅保存秘密文件路径，不保存内容，按身份回收。 */
function createEnvLease(files) {
  const directory = mkdtempSync(join(tmpdir(), "adui-scada-multiprotocol-config-"));
  const path = join(directory, "lab.env");
  const original = lstatSync(directory, { bigint: true });
  let identity;
  try {
    writeFileSync(
      path,
      "SCADA_MQTT_LAB_PUBLISHER_SECRET_FILE='" +
        files[PUB] +
        "'\nSCADA_MQTT_LAB_GATEWAY_SECRET_FILE='" +
        files[GW] +
        "'\n",
      { flag: "wx", mode: 0o600 },
    );
    identity = lstatSync(path, { bigint: true });
  } catch {
    try {
      rmdirSync(directory);
    } catch {
      /* 保留未确认文件。 */
    }
    throw new StoppedError("三协议联合停止态：环境文件创建未确认");
  }
  return {
    path,
    release: () => {
      const dir = lstatSync(directory, { bigint: true });
      const file = lstatSync(path, { bigint: true });
      requireEvidence(
        dir.isDirectory() &&
          dir.dev === original.dev &&
          dir.ino === original.ino &&
          file.isFile() &&
          file.dev === identity.dev &&
          file.ino === identity.ino,
        "环境文件身份变化",
      );
      unlinkSync(path);
      rmdirSync(directory);
    },
  };
}

function verifyContainer(role, value, image, project, networkIds, files, allowedStates, override) {
  const broker = role === "mqtt-broker";
  const gateway = role === "gateway";
  const expected = ROLES[role];
  const entry = override?.services[role];
  const h = value.HostConfig;
  const c = value.Config;
  const tmpfs = broker
    ? {
        "/tmp": "rw,noexec,nosuid,nodev,size=16m,mode=1777",
        "/mosquitto/data": "rw,noexec,nosuid,nodev,size=16m,mode=0700,uid=1883,gid=1883",
        "/mosquitto/log": "rw,noexec,nosuid,nodev,size=16m,mode=0700,uid=1883,gid=1883",
      }
    : { "/tmp": "rw,noexec,nosuid,nodev,size=64m,mode=1777" };
  const names = expected.networks.map((name) => project + "_" + name);
  requireEvidence(
    allowedStates.includes(value.State?.Status) &&
      value.State.Running === (value.State.Status === "running") &&
      value.State.OOMKilled === false,
    "容器阶段状态不一致",
  );
  requireEvidence(
    c?.User === (broker ? "1883:1883" : "1000:1000") &&
      c.Tty === false &&
      equal(c.Entrypoint, entry?.entrypoint ?? REFUSAL) &&
      (entry?.command ? equal(c.Cmd, entry.command) : empty(c.Cmd)) &&
      equal(c.Env, image.Config?.Env) &&
      (!entry ||
        (equal(image.Config?.Entrypoint, entry.entrypoint) &&
          (entry.command
            ? equal(
                image.Config?.Cmd,
                gateway ? ACQUISITION_OVERRIDE.services.gateway.command : entry.command,
              )
            : empty(image.Config?.Cmd)))),
    "入口、用户、TTY 或环境不一致",
  );
  requireEvidence(
    h?.ReadonlyRootfs === true &&
      h.Privileged === false &&
      h.Init === true &&
      h.PublishAllPorts === false &&
      names.includes(h.NetworkMode) &&
      equal(h.CapDrop, ["ALL"]) &&
      (equal(h.SecurityOpt, ["no-new-privileges:true"]) ||
        equal(h.SecurityOpt, ["no-new-privileges"])) &&
      h.Memory === (broker ? 134217728 : gateway ? 1073741824 : 536870912) &&
      h.NanoCpus === (broker ? 500000000 : gateway ? 2000000000 : 1000000000) &&
      h.PidsLimit === (broker ? 64 : gateway ? 192 : 128) &&
      h.RestartPolicy?.Name === "no" &&
      equal(h.Tmpfs, tmpfs),
    "容器隔离或资源限制不一致",
  );
  requireEvidence(
    [
      h.CapAdd,
      h.PortBindings,
      h.Devices,
      h.DeviceRequests,
      h.DeviceCgroupRules,
      h.VolumesFrom,
      h.ExtraHosts,
      h.Links,
      h.GroupAdd,
    ].every(empty) &&
      h.PidMode === "" &&
      h.UTSMode === "" &&
      ["", "private"].includes(h.IpcMode),
    "容器额外权限或连接",
  );
  requireEvidence(
    gateway
      ? equal(h.Sysctls, { "net.ipv4.ip_forward": "0", "net.ipv6.conf.all.forwarding": "0" })
      : empty(h.Sysctls),
    "转发配置不一致",
  );
  const attached = value.NetworkSettings?.Networks;
  requireEvidence(
    attached &&
      sameSet(Object.keys(attached), names) &&
      expected.networks.every((name) => {
        const actualId = attached[project + "_" + name]?.NetworkID;
        return (
          actualId === networkIds.get(name) || (value.State.Running === false && actualId === "")
        );
      }),
    "容器网络身份不一致",
  );
  const mounts = value.Mounts;
  requireEvidence(Array.isArray(mounts), "挂载证据无效");
  requireEvidence(
    new Set(mounts.map((mount) => mount.Destination)).size === mounts.length,
    "挂载目标重复",
  );
  const binds = mounts.filter((mount) => mount.Type === "bind");
  requireEvidence(
    binds.length === expected.secrets.length &&
      expected.secrets.every((name) =>
        binds.some(
          (mount) =>
            mount.Destination === "/run/secrets/" + name &&
            mount.RW === false &&
            sourceMatches(mount.Source, files[name]),
        ),
      ) &&
      mounts.every(
        (mount) =>
          mount.Type === "bind" ||
          (mount.Type === "tmpfs" && Object.hasOwn(tmpfs, mount.Destination)),
      ),
    "角色秘密或额外挂载不一致",
  );
}

/** 原停止态入口保持拒绝态；不能通过其参数启用 ACL 启动。 */
export function runMultiprotocolStoppedCheck(run, deps) {
  return runMultiprotocolLabCheck(run, deps, "stopped", null);
}

/** 独立 ACL 单次会话仅允许固定两角色，采集角色保持拒绝入口。 */
export function runMultiprotocolAclCheck(run, deps) {
  return runMultiprotocolLabCheck(run, deps, "acl", null);
}

/** 同一会话先完成真实 ACL，之后才允许四个采集角色启动。 */
export function runMultiprotocolAcquisitionCheck(run, deps) {
  return runMultiprotocolLabCheck(run, deps, "acquisition", null);
}

/** 固定故障来源独立执行；普通采集入口不能选择故障模式。 */
export function runMultiprotocolConnectionFaultCheck(run, deps, source) {
  faultRoleForSource(source);
  return runMultiprotocolLabCheck(run, deps, "fault", source);
}

/** 仅允许固定三来源中途故障，不接受外部容器台账。 */
export function runMultiprotocolReadFaultCheck(run, deps, source) {
  faultRoleForSource(source);
  return runMultiprotocolLabCheck(run, deps, "read-fault", source);
}

/** 第一会话全部回收后才开始独立恢复会话；不重启原容器，不自动重试。 */
export function runMultiprotocolRecoveryCheck(run, deps) {
  const previous = {};
  const current = {};
  const abortedSession = runMultiprotocolLabCheck(run, deps, "abort", null, previous);
  const recoveredSession = runMultiprotocolLabCheck(run, deps, "acquisition", null, current);
  try {
    assertMultiprotocolFreshIdentity(previous.value, current.value);
  } catch {
    throw new StoppedError("三协议异常恢复：新旧项目、资源、秘密路径或采集会话身份不独立");
  }
  return Object.freeze({
    status: "MULTIPROTOCOL_RECOVERY_PASS",
    abortedSession,
    recoveredSession,
    freshProjectVerified: true,
    freshResourcesVerified: true,
    freshSecretPathsVerified: true,
    freshSourceSessionsVerified: true,
    nonProductionOnly: true,
  });
}

/** 仅返回由本模块生成的固定阶段诊断，拒绝第三方原始错误。 */
export function formatMultiprotocolAclFailure(error) {
  return (error instanceof StoppedError ? error.message : "三协议联合 ACL 未完成。") + "\n";
}

function runMultiprotocolLabCheck(run, deps, mode, faultSource, identity) {
  const acl = mode !== "stopped";
  const connectionFaultMode = mode === "fault";
  const readFaultMode = mode === "read-fault";
  const abortMode = mode === "abort";
  const faultMode = connectionFaultMode || readFaultMode;
  const acquisition = mode === "acquisition" || faultMode || abortMode;
  const expectedGatewayExitCode = abortMode ? 137 : faultMode ? 1 : 0;
  const faultRole = faultMode ? faultRoleForSource(faultSource) : undefined;
  // 仅复用已验收的实时证据入口；异常终止不停止任何协议服务、不发送动作通知。
  const override = abortMode
    ? createFaultOverride("opcua", true)
    : faultMode
      ? createFaultOverride(faultSource, readFaultMode)
      : acquisition
        ? ACQUISITION_OVERRIDE
        : acl
          ? ACL_OVERRIDE
          : undefined;
  const project = PROJECT + "-" + randomBytes(16).toString("hex");
  const label = "label=com.docker.compose.project=" + project;
  const containers = new Map();
  const networks = new Map();
  const failures = [];
  let images;
  let lease;
  let environment;
  let evidenceLease;
  let aclEvidence;
  let acquisitionEvidence;
  let faultAction;
  let beforeFaultLogs;
  let faultTimeline;
  let mqttPublisherFailureVerified = false;
  let abortIssued = false;
  let abortEvidence;
  let sourceSessions;
  let files;
  let attempted = false;
  let stage = acl ? "风险准入" : "只读预检";
  const started = new Set();
  const retired = new Set();
  function checked(args, timeout = 30000) {
    const result = run(args, false, timeout);
    requireEvidence(
      !result?.error &&
        result?.status === 0 &&
        typeof result.stdout === "string" &&
        Buffer.byteLength(result.stdout) <= 1024 * 1024,
      "Docker 命令未确认",
    );
    return result.stdout;
  }
  function list(kind, filter) {
    const output = checked([
      kind,
      "ls",
      ...(kind === "container" ? ["--all"] : []),
      "--quiet",
      ...(kind === "volume" ? [] : ["--no-trunc"]),
      "--filter",
      filter,
    ]).trim();
    const ids = output ? output.split(/\r?\n/u) : [];
    requireEvidence(
      new Set(ids).size === ids.length && (kind === "volume" || ids.every((id) => ID.test(id))),
      "资源列表无效",
    );
    return ids;
  }
  function inspect(kind, id, timeout) {
    const values = JSON.parse(checked([kind, "inspect", id], timeout));
    requireEvidence(
      Array.isArray(values) && values.length === 1 && values[0]?.Id === id,
      "资源身份不一致",
    );
    return values[0];
  }
  function ownedContainer(value, role) {
    const labels = value.Config?.Labels;
    return (
      value.Image === images[role] &&
      value.Name === "/" + project + "-" + role + "-1" &&
      labels?.["com.docker.compose.project"] === project &&
      labels?.["com.docker.compose.service"] === role &&
      labels?.["com.docker.compose.oneoff"] === "False"
    );
  }
  function ownedNetwork(value, name) {
    return (
      value.Name === project + "_" + name &&
      value.Labels?.["com.docker.compose.project"] === project &&
      value.Labels?.["com.docker.compose.network"] === name
    );
  }
  function assertEmpty(prefix) {
    for (const kind of ["container", "network", "volume"]) {
      requireEvidence(
        list(kind, "name=" + prefix).length === 0 && list(kind, label).length === 0,
        "实验资源残留",
      );
    }
  }
  try {
    if (acl) assertMqttLiveImage(deps.review(run));
    stage = "只读预检";
    const proof = deps.preflight();
    images = proof?.images;
    requireEvidence(
      proof?.status === "MULTIPROTOCOL_PREFLIGHT_PASS" &&
        proof.startupAdmitted === false &&
        proof.brokerStarted === false &&
        proof.containersCreated === false &&
        proof.residualResources === false &&
        proof.forwardingDisabledInConfig === true &&
        proof.serviceCount === 6 &&
        proof.networkCount === 3 &&
        proof.localImageCount === 6 &&
        images &&
        sameSet(Object.keys(images), Object.keys(ROLES)) &&
        Object.values(images).every((id) => typeof id === "string" && DIGEST.test(id)) &&
        new Set(Object.values(images)).size === 6,
      "预检证据不完整",
    );
    if (acl) {
      requireEvidence(images["mqtt-broker"] === ACCEPTED_RISK_IMAGE_ID, "Broker 身份漂移");
    }
    stage = acl ? "临时凭据" : "占位文件";
    lease = deps.createLease();
    files = { [PUB]: secretPath(lease.paths.publisher), [GW]: secretPath(lease.paths.gateway) };
    requireEvidence(
      !sourceMatches(files[PUB], files[GW]) && !sourceMatches(files[GW], files[PUB]),
      "占位文件重复",
    );
    environment = createEnvLease(files);
    let overridePath;
    if (acl) {
      stage = "固定 ACL 入口";
      evidenceLease = createEvidenceLease();
      overridePath = evidenceLease.createPath("compose.acl.json");
      writeFileSync(overridePath, JSON.stringify(override) + "\n", { flag: "wx", mode: 0o600 });
      evidenceLease.capture(overridePath);
    }
    const compose = [
      "compose",
      "--project-name",
      project,
      "--env-file",
      environment.path,
      "--file",
      "deploy/docker/compose.multiprotocol-lab.yaml",
      ...(overridePath === undefined ? [] : ["--file", overridePath]),
      "--profile",
      "multiprotocol",
    ];
    stage = "规范化配置";
    const normalized = checked([
      ...compose,
      "config",
      "--format",
      "json",
      "--no-path-resolution",
      "--no-env-resolution",
    ]);
    if (faultMode || abortMode) {
      validateAdmittedConfig(normalized, project, files, deps.validateFixed, override);
    } else {
      const validateConfig = acquisition
        ? validateMultiprotocolAcquisitionConfig
        : acl
          ? validateMultiprotocolAclConfig
          : validateMultiprotocolStoppedConfig;
      validateConfig(normalized, project, files, deps.validateFixed);
    }
    stage = "创建前残留";
    assertEmpty(PROJECT);
    stage = "停止态创建";
    attempted = true;
    checked([...compose, "create", "--no-build", "--pull", "never", "--no-recreate"], 120000);
  } catch {
    failures.push(stage);
  }
  if (attempted) {
    // 仅发现一次；创建失败也尝试回收已确认归属的停止资源。
    for (const kind of ["container", "network"]) {
      try {
        const ids = list(kind, label);
        for (const id of ids) {
          try {
            const value = inspect(kind, id);
            const name =
              kind === "container"
                ? Object.keys(ROLES).find((role) => ownedContainer(value, role))
                : NETWORKS.find((network) => ownedNetwork(value, network));
            requireEvidence(name, "资源归属不一致");
            const ledger = kind === "container" ? containers : networks;
            const matches = ledger.get(name) ?? [];
            ledger.set(name, [...matches, id]);
          } catch {
            failures.push("资源归属核验");
          }
        }
      } catch {
        failures.push("资源台账查询");
      }
    }
    if (failures.length === 0) {
      try {
        stage = "停止态隔离核验";
        requireEvidence(
          containers.size === 6 &&
            networks.size === 3 &&
            [...containers.values(), ...networks.values()].every((ids) => ids.length === 1),
          "资源集合不一致",
        );
        const networkIds = new Map([...networks].map(([name, ids]) => [name, ids[0]]));
        const verifySnapshot = (states) => {
          const active = [...containers].filter(([role]) => !retired.has(role));
          requireEvidence(
            sameSet(
              list("container", label),
              active.map(([, ids]) => ids[0]),
            ) &&
              sameSet(list("network", label), [...networkIds.values()]) &&
              list("volume", label).length === 0,
            "阶段资源集合不一致",
          );
          const running = [];
          for (const [role, ids] of active) {
            const value = inspect("container", ids[0]);
            requireEvidence(ownedContainer(value, role), "容器归属变化");
            verifyContainer(
              role,
              value,
              inspect("image", images[role]),
              project,
              networkIds,
              files,
              states[role] ?? ["created"],
              override,
            );
            if (faultAction && role === faultRole) {
              requireEvidence(value.State.ExitCode === 0, "故障角色退出码变化");
            }
            if (mqttPublisherFailureVerified && role === "mqtt-publisher") {
              requireEvidence(value.State.ExitCode === 1, "MQTT 发布端退出码变化");
            }
            if (abortIssued && role === "gateway") {
              requireEvidence(value.State.ExitCode === 137, "异常终止 Gateway 退出码变化");
            }
            if (value.State.Running) running.push(role);
          }
          for (const [name, id] of networkIds) {
            const value = inspect("network", id);
            const members = active
              .filter(([role]) => ROLES[role].networks.includes(name))
              .map(([, ids]) => ids[0]);
            const actualMembers = Object.keys(value.Containers ?? {});
            if (faultAction && faultRole !== undefined) {
              requireEvidence(
                !actualMembers.includes(containers.get(faultRole)[0]),
                "故障角色仍具有活动网络成员身份",
              );
            }
            if (mqttPublisherFailureVerified) {
              requireEvidence(
                !actualMembers.includes(containers.get("mqtt-publisher")[0]),
                "异常退出发布端仍具有活动网络成员身份",
              );
            }
            if (abortIssued) {
              requireEvidence(
                !actualMembers.includes(containers.get("gateway")[0]),
                "异常终止 Gateway 仍具有活动网络成员身份",
              );
            }
            requireEvidence(
              ownedNetwork(value, name) &&
                value.Driver === "bridge" &&
                value.Internal === true &&
                value.Ingress === false &&
                value.Attachable === false &&
                value.EnableIPv6 === false &&
                actualMembers.every((member) => members.includes(member)) &&
                running
                  .filter((role) => ROLES[role].networks.includes(name))
                  .every((role) => actualMembers.includes(containers.get(role)[0])),
              "网络隔离不一致",
            );
          }
        };
        verifySnapshot({});
        if (acl) {
          const brokerId = containers.get("mqtt-broker")[0];
          const probeId = containers.get("acl-probe")[0];
          stage = "Broker 配置取证";
          verifyBrokerFiles(run, evidenceLease, brokerId);
          verifySnapshot({});
          stage = "Broker 启动与就绪";
          started.add("mqtt-broker");
          checked(["container", "start", brokerId]);
          const brokerOnly = { "mqtt-broker": ["running"] };
          verifySnapshot(brokerOnly);
          // 仅在本次 Broker 内以固定非特权用户查询监听状态，不访问口令或发布报文。
          checked([
            "container",
            "exec",
            "--user",
            "1883:1883",
            brokerId,
            "/bin/sh",
            "-c",
            "for i in $(seq 1 20); do awk '$2 ~ /:075B$/ && $4 == \"0A\" {found=1} END {exit !found}' /proc/net/tcp && exit 0; sleep 0.5; done; exit 1",
          ]);
          verifySnapshot(brokerOnly);
          stage = "ACL 探针";
          started.add("acl-probe");
          checked(["container", "start", probeId]);
          verifySnapshot({ ...brokerOnly, "acl-probe": ["running", "exited"] });
          const waitCode = checked(["container", "wait", probeId], 60000).trim();
          verifySnapshot({ ...brokerOnly, "acl-probe": ["exited"] });
          const exited = inspect("container", probeId);
          requireEvidence(
            ownedContainer(exited, "acl-probe") &&
              waitCode === "0" &&
              exited.State.ExitCode === 0 &&
              exited.State.OOMKilled === false,
            "ACL 退出证据不一致",
          );
          stage = "ACL 日志核验";
          aclEvidence = validateMqttAclEvidence(checked(["container", "logs", probeId]));
          stage = "ACL 探针退出隔离";
          verifySnapshot({ ...brokerOnly, "acl-probe": ["exited"] });
          checked(["container", "rm", probeId]);
          requireEvidence(list("container", "id=" + probeId).length === 0, "ACL 探针移除未确认");
          retired.add("acl-probe");
          verifySnapshot(brokerOnly);
          const states = { ...brokerOnly };
          if (acquisition) {
            for (const role of ACQUISITION_ROLES) {
              // MQTT Broker 故障场景保持发布端未启动，禁止将发布端异常当作连接故障。
              if (connectionFaultMode && faultSource === "mqtt" && role === "mqtt-publisher")
                continue;
              if (connectionFaultMode && role === "gateway" && faultRole !== undefined) {
                stage = "连接故障动作：" + faultRole;
                verifySnapshot(states);
                const faultId = containers.get(faultRole)[0];
                requireEvidence(
                  started.has(faultRole) && states[faultRole]?.includes("running"),
                  "故障角色尚未完成启动与就绪",
                );
                checked(["container", "stop", "--time", "10", faultId]);
                states[faultRole] = ["exited"];
                const stopped = inspect("container", faultId);
                requireEvidence(
                  ownedContainer(stopped, faultRole) &&
                    stopped.State?.Status === "exited" &&
                    stopped.State.Running === false &&
                    stopped.State.ExitCode === 0 &&
                    stopped.State.OOMKilled === false,
                  "故障角色停止及正常退出未确认",
                );
                faultAction = Object.freeze({
                  sourceId: faultSource,
                  role: faultRole,
                  action: "STOP_BEFORE_GATEWAY",
                  exitCode: 0,
                });
                verifySnapshot(states);
              }
              stage = "联合采集启动：" + role;
              verifySnapshot(states);
              const id = containers.get(role)[0];
              started.add(role);
              checked(["container", "start", id]);
              states[role] = ["running"];
              verifySnapshot(states);
              const port = SIMULATOR_PORTS[role];
              if (port) {
                requireEvidence(
                  checked([
                    "container",
                    "exec",
                    "--user",
                    "1000:1000",
                    id,
                    "node",
                    "-e",
                    LISTEN_SCRIPT,
                    port,
                  ]) === "",
                  "模拟器监听证据不一致",
                );
                verifySnapshot(states);
              }
            }
            const gatewayId = containers.get("gateway")[0];
            stage = "运行中 Gateway 转发核验";
            const forwarding = checked([
              "container",
              "exec",
              "--user",
              "1000:1000",
              gatewayId,
              "cat",
              "/proc/sys/net/ipv4/ip_forward",
              "/proc/sys/net/ipv6/conf/all/forwarding",
            ]);
            requireEvidence(/^0\r?\n0\r?\n$/u.test(forwarding), "运行中 Gateway 转发未禁用");
            verifySnapshot(states);
            if (readFaultMode) {
              stage = "中途故障动作与运行中采样确认";
              const faultId = containers.get(faultRole)[0];
              requireEvidence(
                started.has(faultRole) && started.has("gateway"),
                "故障动作角色尚未启动",
              );
              const result = runMultiprotocolReadFaultAction({
                sourceId: faultSource,
                gatewayId,
                faultId,
                publisherId: containers.get("mqtt-publisher")[0],
                checked,
                inspectOwned: (role, id, timeout) => {
                  requireEvidence(
                    started.has(role) && equal(containers.get(role), [id]),
                    "故障动作角色台账变化",
                  );
                  const value = inspect("container", id, timeout);
                  requireEvidence(ownedContainer(value, role), "故障动作容器归属变化");
                  return value;
                },
                verifyStoppedNetwork: (role, id, timeout) => {
                  for (const name of ROLES[role].networks) {
                    const value = inspect("network", networkIds.get(name), timeout);
                    requireEvidence(
                      ownedNetwork(value, name) &&
                        value.Driver === "bridge" &&
                        value.Internal === true &&
                        value.Ingress === false &&
                        value.Attachable === false &&
                        value.EnableIPv6 === false &&
                        !Object.hasOwn(value.Containers ?? {}, id),
                      "中途故障角色活动网络身份仍存在或隔离漂移",
                    );
                  }
                },
                validatePrefix: validateMultiprotocolProgressPrefix,
                verifyPublisherFailure: (id, timeout) => {
                  const output = run(["container", "logs", id], false, timeout);
                  requireEvidence(
                    !output?.error &&
                      output?.status === 0 &&
                      output.stdout === "" &&
                      typeof output.stderr === "string" &&
                      /^MQTT 模拟发布端执行失败。\r?\n$/u.test(output.stderr),
                    "MQTT 发布端独立失败诊断未确认",
                  );
                },
              });
              beforeFaultLogs = result.before;
              faultAction = result.action;
              states[faultRole] = ["exited"];
              mqttPublisherFailureVerified = result.mqttPublisherFailureVerified;
              if (mqttPublisherFailureVerified) states["mqtt-publisher"] = ["exited"];
            }
            if (abortMode) {
              stage = "Gateway 异常终止动作";
              beforeFaultLogs = runMultiprotocolAbortAction({
                gatewayId,
                checked,
                inspectGateway: (id, timeout) => {
                  requireEvidence(
                    started.has("gateway") && equal(containers.get("gateway"), [id]),
                    "异常终止 Gateway 台账变化",
                  );
                  const value = inspect("container", id, timeout);
                  requireEvidence(ownedContainer(value, "gateway"), "异常终止 Gateway 归属变化");
                  return value;
                },
                validatePrefix: validateMultiprotocolProgressPrefix,
              });
              abortIssued = true;
            }
            stage = abortMode
              ? "Gateway 异常终止退出核验"
              : faultMode
                ? "联合 Gateway 预期故障退出"
                : "联合 Gateway 正常退出";
            const code = checked(
              ["container", "wait", gatewayId],
              abortMode ? 15000 : 180000,
            ).trim();
            states.gateway = ["exited"];
            verifySnapshot(states);
            const gatewayExited = inspect("container", gatewayId);
            requireEvidence(
              ownedContainer(gatewayExited, "gateway") &&
                code === String(expectedGatewayExitCode) &&
                gatewayExited.State?.Status === "exited" &&
                gatewayExited.State.Running === false &&
                gatewayExited.State.ExitCode === expectedGatewayExitCode &&
                gatewayExited.State.OOMKilled === false,
              "联合 Gateway 退出未确认",
            );
            stage = "联合采集日志读取";
            const gatewayLogs = checked(["container", "logs", gatewayId]);
            stage = "联合采集日志复核";
            try {
              if (abortMode) {
                requireEvidence(
                  abortIssued && beforeFaultLogs !== undefined,
                  "缺少异常终止动作证据",
                );
                abortEvidence = validateMultiprotocolAbortedEvidence(
                  beforeFaultLogs,
                  gatewayLogs,
                  validateMultiprotocolProgressPrefix,
                );
              } else if (readFaultMode) {
                requireEvidence(
                  faultAction !== undefined &&
                    beforeFaultLogs !== undefined &&
                    (faultSource !== "mqtt" || mqttPublisherFailureVerified),
                  "缺少中途故障动作或发布端证据",
                );
                const timeline = validateMultiprotocolReadFaultTimeline(
                  beforeFaultLogs,
                  gatewayLogs,
                  faultSource,
                );
                acquisitionEvidence = timeline.faultEvidence;
                faultTimeline = Object.freeze({
                  beforeSources: timeline.beforeSources,
                  afterSources: timeline.afterSources,
                  actionMarkerVerified: timeline.actionMarkerVerified,
                });
              } else if (faultMode) {
                requireEvidence(faultAction !== undefined, "缺少独立故障动作证据");
                acquisitionEvidence = validateMultiprotocolFaultEvidence(gatewayLogs, faultSource);
              } else {
                acquisitionEvidence = validateMultiprotocolGatewayEvidence(gatewayLogs);
              }
              if (identity) sourceSessions = collectMultiprotocolSessionIds(gatewayLogs);
            } catch (error) {
              stage +=
                "：" +
                (abortMode
                  ? "异常终止前缀或会话证据未通过"
                  : readFaultMode
                    ? "中途故障时序或终态证据未通过"
                    : formatMultiprotocolEvidenceFailure(error));
              throw error;
            }
            stage = "联合采集日志后资源复核";
            verifySnapshot(states);
            for (const role of ["mqtt-publisher", "modbus-simulator", "opcua-simulator"]) {
              if (
                role === faultRole ||
                (role === "mqtt-publisher" &&
                  ((connectionFaultMode && faultSource === "mqtt") || mqttPublisherFailureVerified))
              )
                continue;
              stage = "联合采集正常退出：" + role;
              const id = containers.get(role)[0];
              verifySnapshot(states);
              checked(["container", "stop", "--time", "10", id]);
              states[role] = ["exited"];
              verifySnapshot(states);
              const exited = inspect("container", id);
              requireEvidence(
                ownedContainer(exited, role) &&
                  exited.State?.Status === "exited" &&
                  exited.State.Running === false &&
                  exited.State.ExitCode === 0 &&
                  exited.State.OOMKilled === false,
                "采集角色正常退出未确认",
              );
            }
          }
          stage = "Broker 正常退出";
          verifySnapshot(states);
          if (faultRole !== "mqtt-broker") {
            checked(["container", "stop", "--time", "10", brokerId]);
            states["mqtt-broker"] = ["exited"];
          }
          verifySnapshot(states);
          const brokerExited = inspect("container", brokerId);
          requireEvidence(
            ownedContainer(brokerExited, "mqtt-broker") &&
              brokerExited.State?.Status === "exited" &&
              brokerExited.State.Running === false &&
              brokerExited.State.ExitCode === 0 &&
              brokerExited.State.OOMKilled === false,
            "Broker 正常退出未确认",
          );
        }
      } catch {
        failures.push(stage);
      }
    }
    // 联合采集失败时先停止采集端，再独立回收各模拟端与 Broker。
    const cleanupContainers = acquisition
      ? new Map(
          [
            "gateway",
            "mqtt-publisher",
            "modbus-simulator",
            "opcua-simulator",
            "acl-probe",
            "mqtt-broker",
          ]
            .filter((role) => containers.has(role))
            .map((role) => [role, containers.get(role)]),
        )
      : containers;
    for (const { kind, ledger } of [
      { kind: "container", ledger: cleanupContainers },
      { kind: "network", ledger: networks },
    ]) {
      for (const [name, ids] of ledger) {
        try {
          requireEvidence(ids.length === 1, "资源角色重复");
          const id = ids[0];
          const present = list(kind, "id=" + id);
          if (present.length === 0) continue;
          requireEvidence(equal(present, [id]), "删除前身份变化");
          let value = inspect(kind, id);
          if (kind === "container" && acl && started.has(name)) {
            requireEvidence(ownedContainer(value, name), "启动容器归属变化");
            if (value.State?.Running === true && value.State.Status === "running") {
              checked(["container", "stop", "--time", "10", id]);
              value = inspect(kind, id);
              requireEvidence(
                ownedContainer(value, name) &&
                  value.State?.Status === "exited" &&
                  value.State.Running === false,
                "启动容器停止未确认",
              );
            }
            if (
              name === "mqtt-broker" &&
              value.State?.Status === "exited" &&
              (value.State.ExitCode !== 0 || value.State.OOMKilled !== false)
            ) {
              failures.push("Broker 退出异常");
            }
          }
          requireEvidence(
            kind === "container"
              ? ownedContainer(value, name) &&
                  value.State?.Running === false &&
                  (value.State.Status === "created" ||
                    (acl && started.has(name) && value.State.Status === "exited"))
              : ownedNetwork(value, name) && Object.keys(value.Containers ?? {}).length === 0,
            "删除前归属或停止状态变化",
          );
          checked([kind, "rm", id]);
          requireEvidence(list(kind, "id=" + id).length === 0, "删除未确认");
        } catch {
          failures.push("资源回收：" + name);
        }
      }
    }
    for (const kind of ["container", "network", "volume"]) {
      try {
        requireEvidence(
          list(kind, label).length === 0 && list(kind, "name=" + project).length === 0,
          "实验残留",
        );
      } catch {
        failures.push("资源残留：" + kind);
      }
    }
  }
  for (const { name, resource } of [
    { name: "证据文件", resource: evidenceLease },
    { name: "环境文件", resource: environment },
    { name: acl ? "临时凭据" : "占位文件", resource: lease },
  ]) {
    try {
      resource?.release();
    } catch {
      failures.push(name + "回收");
    }
  }
  if (failures.length > 0) {
    const prefix = abortMode
      ? "三协议异常恢复："
      : readFaultMode
        ? "三协议中途故障："
        : faultMode
          ? "三协议连接故障："
          : acquisition
            ? "三协议联合采集："
            : acl
              ? "三协议联合 ACL："
              : "三协议联合停止态：";
    throw new StoppedError(prefix + failures.join("；"));
  }
  if (identity) {
    identity.value = Object.freeze({
      project,
      resourceIds: [...containers.values(), ...networks.values()].flat(),
      secretPaths: [files[PUB].toLowerCase(), files[GW].toLowerCase()],
      sourceSessions,
    });
  }
  if (acquisition) {
    return Object.freeze({
      status: abortMode
        ? "MULTIPROTOCOL_ABORT_PASS"
        : readFaultMode
          ? "MULTIPROTOCOL_READ_FAULT_PASS"
          : faultMode
            ? "MULTIPROTOCOL_CONNECT_FAULT_PASS"
            : "MULTIPROTOCOL_SESSION_PASS",
      serviceCount: 6,
      networkCount: 3,
      brokerFilesVerified: 3,
      aclVerified: true,
      aclEvidence,
      probeRemoved: true,
      brokerExitCode: 0,
      gatewayExitCode: expectedGatewayExitCode,
      simulatorExitCodes: {
        opcua: 0,
        modbus: 0,
        mqttPublisher:
          connectionFaultMode && faultSource === "mqtt"
            ? null
            : mqttPublisherFailureVerified
              ? 1
              : 0,
      },
      brokerStarted: true,
      startupAdmitted: true,
      acquisitionStarted: true,
      gatewayStarted: true,
      forwardingDisabledInConfig: true,
      runningGatewayForwardingVerified: true,
      runningNetworkMembershipVerified: true,
      ...(faultMode
        ? {
            faultAction,
            faultEvidence: acquisitionEvidence,
            mqttPublisherStarted: !connectionFaultMode || faultSource !== "mqtt",
            ...(readFaultMode ? { faultTimeline, mqttPublisherFailureVerified } : {}),
          }
        : abortMode
          ? {
              abortAction: Object.freeze({ role: "gateway", action: "SIGKILL_DURING_ACQUISITION" }),
              abortEvidence,
              mqttPublisherStarted: true,
            }
          : { acquisitionEvidence }),
      resourcesReclaimed: true,
      secretsReclaimed: true,
      nonProductionOnly: true,
    });
  }
  if (acl) {
    return Object.freeze({
      status: "MULTIPROTOCOL_ACL_PASS",
      serviceCount: 6,
      networkCount: 3,
      brokerFilesVerified: 3,
      aclVerified: true,
      aclEvidence,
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
  }
  return Object.freeze({
    status: "MULTIPROTOCOL_STOPPED_PASS",
    serviceCount: 6,
    networkCount: 3,
    forwardingDisabledInConfig: true,
    brokerStarted: false,
    startupAdmitted: false,
    resourcesReclaimed: true,
    placeholdersReclaimed: true,
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    assertMultiprotocolStoppedConfirmation(process.argv.slice(2));
    const { createLocalDockerRunner } = await import("./docker-opcua-lab.mjs");
    const { reviewLocalMqttBrokerAdmission } = await import("./docker-mqtt-lab-admission.mjs");
    const { preflightMultiprotocolLab, validateMultiprotocolPreflightConfig } =
      await import("./docker-multiprotocol-lab-preflight.mjs");
    const { createMqttLabMountProbeLease } = await import("./docker-mqtt-lab-session.mjs");
    const { createWindowsMqttNtfsGuard } = await import("./docker-mqtt-lab-ntfs-guard.mjs");
    const { run } = createLocalDockerRunner();
    const result = runMultiprotocolStoppedCheck(run, {
      preflight: () => preflightMultiprotocolLab(run, reviewLocalMqttBrokerAdmission),
      validateFixed: validateMultiprotocolPreflightConfig,
      createLease: () => createMqttLabMountProbeLease(createWindowsMqttNtfsGuard()),
    });
    process.stdout.write(JSON.stringify(result) + "\n");
  } catch (error) {
    process.stderr.write(
      (error instanceof StoppedError ? error.message : "三协议联合停止态未完成。") + "\n",
    );
    process.exitCode = 1;
  }
}
