import { Buffer } from "node:buffer";
import { isAbsolute, win32 } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { setTimeout as delay } from "node:timers/promises";
import { ACCEPTED_RISK_IMAGE_ID, MQTT_BROKER_ENTRYPOINT } from "./docker-mqtt-lab-admission.mjs";

const SERVICES = ["mqtt-broker", "acl-probe", "mqtt-publisher", "gateway"];
const PROJECT = /^adui-scada-mqtt-lab-[0-9a-f]{32}$/u;
const ID = /^[0-9a-f]{64}$/u;
const IMAGE_ID = /^sha256:[0-9a-f]{64}$/u;
const PUBLISHER = "scada_mqtt_publisher_password";
const GATEWAY = "scada_mqtt_gateway_password";
const REFUSAL = ["/bin/sh", "-c", "printf '%s\\n' 'MQTT 实验尚未取得启动准入。' >&2; exit 1"];
const QUERY_TIMEOUT = 30000;
const EXIT_TIMEOUT = 60000;
const LOG_LIMIT = 64 * 1024;

function requireEvidence(condition, message) {
  if (!condition) throw new Error("MQTT Docker " + message);
}

/** 按 UTF-16 码元比较字符串，保持原默认字典序。 */
function compareStringCodeUnits(left, right) {
  if (left < right) return -1;
  if (left > right) return 1;
  return 0;
}

function empty(value) {
  return value == null || isDeepStrictEqual(value, []) || isDeepStrictEqual(value, {});
}

function secretSourceMatches(source, expected) {
  if (typeof source !== "string" || typeof expected !== "string") return false;
  if (source === expected) return true;
  // 仅允许精确 Windows 盘符路径与 Docker Desktop 已知主机挂载表示。
  const match = /^([a-z]):\/(.+)$/iu.exec(expected.replaceAll("\\", "/"));
  if (!match) return false;
  const drive = match[1].toLowerCase();
  const tail = match[2];
  return [
    drive + ":/" + tail,
    match[1].toUpperCase() + ":/" + tail,
    "/run/desktop/mnt/host/" + drive + "/" + tail,
    "/host_mnt/" + drive + "/" + tail,
  ].includes(source.replaceAll("\\", "/"));
}

function secretNames(service) {
  if (service === "gateway") return [GATEWAY];
  if (service === "mqtt-publisher") return [PUBLISHER];
  return [PUBLISHER, GATEWAY];
}

function tmpfsFor(service) {
  const broker = service === "mqtt-broker";
  return broker
    ? {
        "/tmp": "rw,noexec,nosuid,nodev,size=16m,mode=1777",
        "/mosquitto/data": "rw,noexec,nosuid,nodev,size=16m,mode=0700,uid=1883,gid=1883",
        "/mosquitto/log": "rw,noexec,nosuid,nodev,size=16m,mode=0700,uid=1883,gid=1883",
      }
    : { "/tmp": "rw,noexec,nosuid,nodev,size=64m,mode=1777" };
}

/** 固定会话的实际 Docker 命令层；默认拒绝启动，真实会话仅接受已评审 Broker 身份。 */
export function createMqttDockerRuntime(run, ownership, admittedBroker = false) {
  requireEvidence(typeof admittedBroker === "boolean", "会话启动模式无效");
  const { project, networkId, containers, paths } = ownership;
  requireEvidence(typeof project === "string" && PROJECT.test(project), "会话项目身份无效");
  requireEvidence(typeof networkId === "string" && ID.test(networkId), "网络身份无效");
  requireEvidence(
    isDeepStrictEqual(
      Object.keys(containers).sort(compareStringCodeUnits),
      [...SERVICES].sort(compareStringCodeUnits),
    ),
    "容器身份集合无效",
  );
  const owned = new Map();
  for (const service of SERVICES) {
    const entry = containers[service];
    requireEvidence(
      typeof entry?.id === "string" &&
        ID.test(entry.id) &&
        typeof entry.imageId === "string" &&
        IMAGE_ID.test(entry.imageId),
      "容器或镜像身份无效",
    );
    owned.set(service, Object.freeze({ id: entry.id, imageId: entry.imageId }));
  }
  requireEvidence(
    new Set([...owned.values()].map((entry) => entry.id)).size === SERVICES.length,
    "容器身份重复",
  );
  requireEvidence(
    !admittedBroker || owned.get("mqtt-broker").imageId === ACCEPTED_RISK_IMAGE_ID,
    "真实会话 Broker 镜像未接受",
  );
  const sources = Object.freeze({ [PUBLISHER]: paths.publisher, [GATEWAY]: paths.gateway });
  requireEvidence(
    Object.values(sources).every(
      (path) => typeof path === "string" && (isAbsolute(path) || win32.isAbsolute(path)),
    ) &&
      !secretSourceMatches(paths.publisher, paths.gateway) &&
      !secretSourceMatches(paths.gateway, paths.publisher),
    "秘密文件路径无效",
  );
  const networkName = project + "_mqtt-lab";
  const label = "label=com.docker.compose.project=" + project;
  const retired = new Set();

  function checked(args, timeout = QUERY_TIMEOUT) {
    let result;
    try {
      result = run(args, false, timeout);
    } catch {
      throw new Error("MQTT Docker 命令未确认完成");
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

  function inspect(kind, id) {
    let value;
    try {
      value = JSON.parse(checked([kind, "inspect", id]));
    } catch {
      throw new Error("MQTT Docker 对象检查失败");
    }
    requireEvidence(
      Array.isArray(value) && value.length === 1 && value[0]?.Id === id,
      "对象身份不一致",
    );
    return value[0];
  }

  function container(service) {
    const entry = owned.get(service);
    requireEvidence(entry && !retired.has(service), "容器未归属本次会话");
    const value = inspect("container", entry.id);
    const labels = value.Config?.Labels;
    requireEvidence(
      value.Image === entry.imageId &&
        value.Name === "/" + project + "-" + service + "-1" &&
        labels?.["com.docker.compose.project"] === project &&
        labels?.["com.docker.compose.service"] === service &&
        labels?.["com.docker.compose.oneoff"] === "False",
      "容器归属未确认",
    );
    return value;
  }

  function network() {
    const value = inspect("network", networkId);
    requireEvidence(
      value.Name === networkName &&
        value.Labels?.["com.docker.compose.project"] === project &&
        value.Labels?.["com.docker.compose.network"] === "mqtt-lab",
      "网络归属未确认",
    );
    return value;
  }

  function ids(kind, filter) {
    const output = checked([
      kind,
      "ls",
      ...(kind === "container" ? ["--all"] : []),
      "--quiet",
      ...(kind === "volume" ? [] : ["--no-trunc"]),
      "--filter",
      filter,
    ]).trim();
    const values = output ? output.split(/\r?\n/u) : [];
    requireEvidence(
      new Set(values).size === values.length &&
        (kind === "volume" || values.every((id) => ID.test(id))),
      "资源列表无效",
    );
    return values;
  }

  function inventory() {
    return {
      containers: ids("container", label),
      networks: ids("network", label),
      volumes: ids("volume", label),
    };
  }

  function verifyIsolation(service, value) {
    const broker = service === "mqtt-broker";
    const h = value.HostConfig;
    const c = value.Config;
    requireEvidence(c?.User === (broker ? "1883:1883" : "1000:1000"), "运行用户不一致");
    const image = inspect("image", owned.get(service).imageId);
    requireEvidence(isDeepStrictEqual(c.Env, image.Config?.Env), "容器环境覆盖未获准");
    requireEvidence(
      broker
        ? isDeepStrictEqual(c.Entrypoint, admittedBroker ? MQTT_BROKER_ENTRYPOINT : REFUSAL) &&
            empty(c.Cmd) &&
            (!admittedBroker ||
              (isDeepStrictEqual(image.Config?.Entrypoint, MQTT_BROKER_ENTRYPOINT) &&
                empty(image.Config?.Cmd)))
        : isDeepStrictEqual(c.Entrypoint, image.Config?.Entrypoint) &&
            isDeepStrictEqual(c.Cmd, image.Config?.Cmd),
      "容器入口或命令未获准",
    );
    requireEvidence(
      h?.ReadonlyRootfs === true &&
        h.Privileged === false &&
        h.Init === true &&
        h.PublishAllPorts === false &&
        h.NetworkMode === networkName &&
        isDeepStrictEqual(h.CapDrop, ["ALL"]) &&
        (isDeepStrictEqual(h.SecurityOpt, ["no-new-privileges:true"]) ||
          isDeepStrictEqual(h.SecurityOpt, ["no-new-privileges"])) &&
        h.Memory === (broker ? 134217728 : 536870912) &&
        h.NanoCpus === (broker ? 500000000 : 1000000000) &&
        h.PidsLimit === (broker ? 64 : 128) &&
        h.RestartPolicy?.Name === "no" &&
        isDeepStrictEqual(h.Tmpfs, tmpfsFor(service)),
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
      "容器存在额外权限或外部连接",
    );
    const attached = value.NetworkSettings?.Networks;
    requireEvidence(
      attached &&
        isDeepStrictEqual(Object.keys(attached), [networkName]) &&
        (attached[networkName].NetworkID === networkId ||
          (value.State?.Status === "created" && attached[networkName].NetworkID === "")),
      "容器网络身份不一致",
    );
    const mounts = value.Mounts;
    const expected = secretNames(service);
    requireEvidence(Array.isArray(mounts), "容器挂载证据无效");
    const binds = mounts.filter((mount) => mount.Type === "bind");
    requireEvidence(
      binds.length === expected.length &&
        expected.every((name) =>
          binds.some(
            (mount) =>
              mount.Destination === "/run/secrets/" + name &&
              mount.RW === false &&
              secretSourceMatches(mount.Source, sources[name]),
          ),
        ) &&
        mounts.every(
          (mount) =>
            mount.Type === "bind" ||
            (mount.Type === "tmpfs" && Object.hasOwn(tmpfsFor(service), mount.Destination)),
        ),
      "容器秘密挂载或额外挂载不一致",
    );
  }

  function verifyNetworkIsolation(value, snapshot) {
    requireEvidence(
      value.Driver === "bridge" &&
        value.Internal === true &&
        value.Ingress === false &&
        value.Attachable === false &&
        value.EnableIPv6 === false &&
        Object.keys(value.Containers ?? {}).every((id) => snapshot.containers.includes(id)),
      "实验网络隔离未确认",
    );
  }

  function verifyPrepared() {
    const snapshot = inventory();
    requireEvidence(
      isDeepStrictEqual(
        [...snapshot.containers].sort(compareStringCodeUnits),
        [...owned.values()].map((entry) => entry.id).sort(compareStringCodeUnits),
      ) &&
        isDeepStrictEqual(snapshot.networks, [networkId]) &&
        snapshot.volumes.length === 0,
      "准备资源集合不一致",
    );
    const n = network();
    verifyNetworkIsolation(n, snapshot);
    for (const service of SERVICES) {
      const value = container(service);
      verifyIsolation(service, value);
      requireEvidence(
        value.State?.Status === "created" &&
          value.State.Running === false &&
          value.State.OOMKilled === false,
        "准备阶段存在已启动容器",
      );
    }
    return Object.freeze({ verified: true, runningServices: [] });
  }

  function exitEvidence(service) {
    const value = container(service);
    requireEvidence(
      value.State?.Status === "exited" &&
        value.State.Running === false &&
        Number.isInteger(value.State.ExitCode) &&
        typeof value.State.OOMKilled === "boolean",
      "容器退出状态未确认",
    );
    return { exitCode: value.State.ExitCode, oomKilled: value.State.OOMKilled };
  }

  function waitForExit(service) {
    requireEvidence(service === "acl-probe" || service === "gateway", "等待角色不在白名单");
    const value = container(service);
    requireEvidence(["running", "exited"].includes(value.State?.Status), "容器尚未启动");
    const code = checked(["container", "wait", value.Id], EXIT_TIMEOUT).trim();
    const evidence = exitEvidence(service);
    requireEvidence(
      /^(?:0|[1-9][0-9]{0,2})$/u.test(code) && Number(code) === evidence.exitCode,
      "容器等待与退出证据不一致",
    );
    return evidence;
  }

  function readLogs(service) {
    requireEvidence(service === "acl-probe" || service === "gateway", "日志角色不在白名单");
    const evidence = exitEvidence(service);
    requireEvidence(evidence.exitCode === 0 && evidence.oomKilled === false, "日志容器未正常退出");
    const value = container(service);
    const output = checked(["container", "logs", value.Id]);
    requireEvidence(Buffer.byteLength(output) <= LOG_LIMIT, "容器日志超过证据上限");
    return output;
  }

  function stopPublisher() {
    const gateway = exitEvidence("gateway");
    requireEvidence(gateway.exitCode === 0 && gateway.oomKilled === false, "Gateway 未正常退出");
    const value = container("mqtt-publisher");
    requireEvidence(value.State?.Running === true, "发布端未运行");
    checked(["container", "stop", "--time", "10", value.Id]);
    return exitEvidence("mqtt-publisher");
  }

  function retireAcl() {
    const evidence = exitEvidence("acl-probe");
    requireEvidence(evidence.exitCode === 0 && evidence.oomKilled === false, "ACL 探针未正常退出");
    const value = container("acl-probe");
    checked(["container", "rm", value.Id]);
    requireEvidence(ids("container", "id=" + value.Id).length === 0, "ACL 探针移除未确认");
    retired.add("acl-probe");
  }

  /** 单次会话只按固定角色顺序启动本次已核验的确切容器 ID。 */
  function startService(service) {
    requireEvidence(admittedBroker && SERVICES.includes(service), "容器启动尚未准入");
    const before =
      service === "mqtt-broker"
        ? []
        : service === "gateway"
          ? ["mqtt-broker", "mqtt-publisher"]
          : ["mqtt-broker"];
    requireEvidence(
      isDeepStrictEqual(runningServices(), before) &&
        (!(service === "mqtt-publisher" || service === "gateway") || retired.has("acl-probe")),
      "容器启动顺序或隔离不一致",
    );
    const value = container(service);
    verifyIsolation(service, value);
    requireEvidence(
      value.State?.Status === "created" && value.State.Running === false,
      "容器启动前状态无效",
    );
    checked(["container", "start", value.Id]);
    const started = container(service);
    verifyIsolation(service, started);
    requireEvidence(
      (started.State?.Status === "running" ||
        ((service === "acl-probe" || service === "gateway") &&
          started.State?.Status === "exited")) &&
        started.State.Running === (started.State.Status === "running") &&
        started.State.OOMKilled === false,
      "容器启动结果未确认",
    );
  }

  /** 固定 IPv4 监听就绪探针不发送协议报文、不读取凭据；随后必须通过真实 ACL。 */
  async function waitBrokerReady() {
    requireEvidence(admittedBroker, "Broker 就绪检查尚未准入");
    for (let attempt = 0; attempt < 20; attempt += 1) {
      requireEvidence(
        isDeepStrictEqual(runningServices(), ["mqtt-broker"]),
        "Broker 就绪阶段容器集合不一致",
      );
      const value = container("mqtt-broker");
      let result;
      try {
        result = run(
          [
            "container",
            "exec",
            "--user",
            "1883:1883",
            value.Id,
            "/bin/sh",
            "-c",
            "awk '$2 ~ /:075B$/ && $4 == \"0A\" {found=1} END {exit !found}' /proc/net/tcp",
          ],
          false,
          3000,
        );
      } catch {
        throw new Error("MQTT Docker Broker 就绪查询失败");
      }
      requireEvidence(
        !result?.error && [0, 1].includes(result?.status) && result.stdout === "",
        "Broker 就绪查询失败",
      );
      if (result.status === 0) return;
      if (attempt < 19) await delay(500);
    }
    throw new Error("MQTT Docker Broker 监听未就绪");
  }

  function cleanupOwnedResources() {
    const before = inventory();
    let failed = false;
    for (const [service, entry] of owned) {
      try {
        if (!before.containers.includes(entry.id)) {
          requireEvidence(ids("container", "id=" + entry.id).length === 0, "已知容器归属变化");
          continue;
        }
        const value = container(service);
        if (admittedBroker && value.State?.Running === true) {
          checked(["container", "stop", "--time", "10", value.Id]);
          const exited = container(service);
          requireEvidence(
            exited.State?.Status === "exited" && exited.State.Running === false,
            "容器停止未确认",
          );
          if (
            service === "mqtt-broker" &&
            (exited.State.ExitCode !== 0 || exited.State.OOMKilled !== false)
          ) {
            failed = true;
          }
        }
        checked(["container", "rm", ...(admittedBroker ? [] : ["--force"]), value.Id]);
        requireEvidence(ids("container", "id=" + value.Id).length === 0, "容器移除未确认");
        retired.add(service);
      } catch {
        failed = true;
      }
    }
    try {
      if (before.networks.includes(networkId)) {
        const value = network();
        requireEvidence(empty(value.Containers), "网络仍有容器连接");
        checked(["network", "rm", networkId]);
        requireEvidence(ids("network", "id=" + networkId).length === 0, "网络移除未确认");
      } else {
        requireEvidence(ids("network", "id=" + networkId).length === 0, "已知网络归属变化");
      }
    } catch {
      failed = true;
    }
    const after = inventory();
    requireEvidence(
      !failed &&
        after.containers.length === 0 &&
        after.networks.length === 0 &&
        after.volumes.length === 0,
      "本次资源回收未确认",
    );
    return Object.freeze({ containers: 0, networks: 0, volumes: 0 });
  }

  function runningServices() {
    const snapshot = inventory();
    const expectedIds = [...owned]
      .filter(([service]) => !retired.has(service))
      .map(([, entry]) => entry.id);
    requireEvidence(
      isDeepStrictEqual(
        [...snapshot.containers].sort(compareStringCodeUnits),
        expectedIds.sort(compareStringCodeUnits),
      ) &&
        isDeepStrictEqual(snapshot.networks, [networkId]) &&
        snapshot.volumes.length === 0,
      "运行资源集合不一致",
    );
    const n = network();
    verifyNetworkIsolation(n, snapshot);
    const running = [];
    for (const service of SERVICES) {
      if (retired.has(service)) continue;
      const value = container(service);
      verifyIsolation(service, value);
      requireEvidence(
        ["created", "running", "exited"].includes(value.State?.Status) &&
          value.State.Running === (value.State.Status === "running") &&
          value.State.OOMKilled === false,
        "容器运行状态未确认",
      );
      if (value.State.Running) {
        requireEvidence(Object.hasOwn(n.Containers ?? {}, value.Id), "运行容器未连接本次网络");
        running.push(service);
      }
    }
    return running;
  }

  return Object.freeze({
    verifyPrepared,
    startService,
    waitBrokerReady,
    runningServices,
    waitForExit,
    readLogs,
    stopPublisher,
    retireAcl,
    cleanupOwnedResources,
  });
}

/** 后续仅供独立获准会话装配；复用现有 Windows 本机 Docker 连接限制。 */
export async function createLocalMqttDockerRuntime(ownership) {
  const { createLocalDockerRunner } = await import("./docker-opcua-lab.mjs");
  const { run } = createLocalDockerRunner();
  return createMqttDockerRuntime(run, ownership);
}
