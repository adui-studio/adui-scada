import { Buffer } from "node:buffer";
import { createHash, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { isAbsolute, resolve, win32 } from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";

const PREFIX = "adui-scada-mqtt-lab";
const LABEL = "org.adui.scada.mqtt.mount-probe";
const ID = /^[0-9a-f]{64}$/u;
const IMAGE_ID = /^sha256:[0-9a-f]{64}$/u;
const NAMES = Object.freeze({
  publisher: "scada_mqtt_publisher_password",
  gateway: "scada_mqtt_gateway_password",
});
const ROLES = Object.freeze([
  { name: "publisher", image: "publisher", uid: 1000, files: ["publisher"] },
  { name: "gateway", image: "gateway", uid: 1000, files: ["gateway"] },
  { name: "acl-probe", image: "acl-probe", uid: 1000, files: ["publisher", "gateway"] },
  { name: "broker-uid", image: "acl-probe", uid: 1883, files: ["publisher", "gateway"] },
]);
const PREFLIGHT = {
  status: "PREFLIGHT_PASS",
  serviceCount: 4,
  residualResources: false,
  brokerStarted: false,
  startupAdmitted: false,
};

/** 固定容器程序，只读取本次挂载，不运行协议入口，不输出凭据或异常。 */
export const MOUNT_PROBE_SOURCE = String.raw`
import { createHash } from "node:crypto";
import { lstatSync, readFileSync } from "node:fs";
import { join } from "node:path";
import process from "node:process";
const roles = { publisher: ["publisher"], gateway: ["gateway"], "acl-probe": ["publisher", "gateway"], "broker-uid": ["publisher", "gateway"] };
const names = { publisher: "scada_mqtt_publisher_password", gateway: "scada_mqtt_gateway_password" };
try {
  const role = process.argv[1];
  if (process.argv.length !== 2 || !Object.hasOwn(roles, role)) throw new Error();
  const digests = {};
  for (const key of Object.keys(names)) {
    const path = join("/run/secrets", names[key]);
    if (!roles[role].includes(key)) {
      let absent = false;
      try { lstatSync(path); } catch (error) { absent = error?.code === "ENOENT"; }
      if (!absent) throw new Error();
      continue;
    }
    const stat = lstatSync(path);
    if (!stat.isFile() || stat.size !== 43) throw new Error();
    const value = readFileSync(path);
    if (value.length !== 43 || !/^[A-Za-z0-9_-]{43}$/u.test(value.toString("utf8"))) throw new Error();
    digests[key] = createHash("sha256").update(value).digest("hex");
  }
  process.stdout.write(JSON.stringify({ uid: process.getuid?.() ?? null, gid: process.getgid?.() ?? null, digests }) + "\n");
} catch {
  process.exitCode = 1;
}
`;

class MountProbeError extends Error {}

function requireEvidence(condition) {
  if (!condition) throw new MountProbeError("MQTT Docker 凭据挂载证据不一致");
}

function empty(value) {
  return value == null || isDeepStrictEqual(value, []) || isDeepStrictEqual(value, {});
}

function mountSource(path) {
  requireEvidence(typeof path === "string" && (isAbsolute(path) || win32.isAbsolute(path)));
  // Docker --mount 为 CSV 语法，不允许分隔符、引号或控制字符进入来源字段。
  for (let index = 0; index < path.length; index++) {
    const code = path.charCodeAt(index);
    requireEvidence(code >= 32 && code !== 127 && path[index] !== "," && path[index] !== '"');
  }
  return path.replaceAll("\\", "/");
}

function sourceMatches(actual, expected) {
  if (typeof actual !== "string") return false;
  const source = actual.replaceAll("\\", "/");
  if (source === expected) return true;
  const drive = /^([a-z]):\/(.+)$/iu.exec(expected);
  return Boolean(
    drive &&
    [
      drive[1].toLowerCase() + ":/" + drive[2],
      drive[1].toUpperCase() + ":/" + drive[2],
      "/run/desktop/mnt/host/" + drive[1].toLowerCase() + "/" + drive[2],
      "/host_mnt/" + drive[1].toLowerCase() + "/" + drive[2],
    ].includes(source),
  );
}

export function assertMountProbeConfirmation(args, platform = process.platform) {
  if (platform !== "win32" || !isDeepStrictEqual(args, ["--confirm-mount-probe"])) {
    throw new MountProbeError("MQTT Docker 凭据挂载验收必须在 Windows 显式确认");
  }
}

/** 仅装配固定读取探针；注入端口供无 Docker 回归使用。 */
export function runMqttMountProbe(run, preflight, createLease) {
  const project = PREFIX + "-mount-" + randomBytes(16).toString("hex");
  const owned = [];
  const images = new Map();
  let lease;
  let leaseRequested = false;
  let stage = "只读预检";
  let failure;
  let cleanupFailed = false;
  let entered = false;

  function checked(args, timeout = 30000) {
    const result = run(args, false, timeout);
    requireEvidence(
      !result?.error &&
        result?.status === 0 &&
        typeof result.stdout === "string" &&
        Buffer.byteLength(result.stdout) <= 1024 * 1024,
    );
    return result.stdout;
  }

  function inspect(kind, id) {
    const values = JSON.parse(checked([kind, "inspect", id]));
    requireEvidence(Array.isArray(values) && values.length === 1 && values[0]);
    return values[0];
  }

  function list(kind, filter) {
    return checked([
      kind,
      "ls",
      ...(kind === "container" ? ["--all"] : []),
      "--quiet",
      ...(kind === "volume" ? [] : ["--no-trunc"]),
      "--filter",
      filter,
    ]).trim();
  }

  function container(entry) {
    const value = inspect("container", entry.id);
    requireEvidence(
      value.Id === entry.id &&
        value.Image === entry.image.Id &&
        value.Name === "/" + entry.name &&
        value.Config?.Labels?.[LABEL] === project,
    );
    return value;
  }

  function verifyIsolation(entry, value, paths) {
    const h = value.HostConfig;
    const c = value.Config;
    const role = entry.role;
    const cmd = ["--input-type=module", "-e", MOUNT_PROBE_SOURCE, role.name];
    requireEvidence(
      c?.User === role.uid + ":" + role.uid &&
        c.WorkingDir === "/" &&
        isDeepStrictEqual(c.Entrypoint, ["/usr/local/bin/node"]) &&
        isDeepStrictEqual(c.Cmd, cmd) &&
        isDeepStrictEqual(c.Env, entry.image.Config.Env) &&
        isDeepStrictEqual(c.Healthcheck?.Test, ["NONE"]) &&
        value.Path === "/usr/local/bin/node" &&
        isDeepStrictEqual(value.Args, cmd),
    );
    requireEvidence(
      h?.NetworkMode === "none" &&
        h.ReadonlyRootfs === true &&
        h.Privileged === false &&
        h.AutoRemove === false &&
        h.PublishAllPorts === false &&
        h.LogConfig?.Type === "none" &&
        h.RestartPolicy?.Name === "no" &&
        h.Memory === 67108864 &&
        h.NanoCpus === 500000000 &&
        h.PidsLimit === 32 &&
        isDeepStrictEqual(h.CapDrop, ["ALL"]) &&
        (isDeepStrictEqual(h.SecurityOpt, ["no-new-privileges:true"]) ||
          isDeepStrictEqual(h.SecurityOpt, ["no-new-privileges"])) &&
        h.PidMode === "" &&
        h.UTSMode === "" &&
        ["", "private"].includes(h.IpcMode) &&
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
          h.Tmpfs,
        ].every(empty),
    );
    requireEvidence(
      Object.keys(value.NetworkSettings?.Networks ?? {}).every((name) => name === "none") &&
        Array.isArray(value.Mounts) &&
        value.Mounts.length === role.files.length &&
        role.files.every((key) =>
          value.Mounts.some(
            (mount) =>
              mount.Type === "bind" &&
              mount.RW === false &&
              mount.Destination === "/run/secrets/" + NAMES[key] &&
              sourceMatches(mount.Source, paths[key]),
          ),
        ),
    );
  }

  try {
    requireEvidence(isDeepStrictEqual(preflight(), PREFLIGHT));
    for (const kind of ["container", "network", "volume"]) {
      requireEvidence(list(kind, "name=" + PREFIX) === "");
    }
    stage = "本地客户端镜像";
    for (const target of ["publisher", "gateway", "acl-probe"]) {
      const image = inspect("image", PREFIX + "/" + target + ":local");
      requireEvidence(
        IMAGE_ID.test(image.Id) &&
          image.Os === "linux" &&
          image.Architecture === "amd64" &&
          image.Config?.User === "1000:1000" &&
          empty(image.Config.Volumes) &&
          Array.isArray(image.Config.Env),
      );
      images.set(target, image);
    }
    stage = "受保护临时凭据";
    leaseRequested = true;
    lease = createLease();
    const paths = {
      publisher: mountSource(lease.paths.publisher),
      gateway: mountSource(lease.paths.gateway),
    };
    requireEvidence(paths.publisher !== paths.gateway);
    const digests = {};
    for (const key of Object.keys(NAMES)) {
      const value = readFileSync(lease.paths[key]);
      requireEvidence(value.length === 43 && /^[A-Za-z0-9_-]{43}$/u.test(value.toString("utf8")));
      digests[key] = createHash("sha256").update(value).digest("hex");
    }
    requireEvidence(digests.publisher !== digests.gateway);
    for (const role of ROLES) {
      stage = "读取探针：" + role.name;
      const name = project + "-" + role.name;
      requireEvidence(list("container", "name=" + name) === "");
      const image = images.get(role.image);
      const mounts = role.files.flatMap((key) => [
        "--mount",
        "type=bind,source=" + paths[key] + ",target=/run/secrets/" + NAMES[key] + ",readonly",
      ]);
      entered = true;
      const id = checked([
        "container",
        "create",
        "--name",
        name,
        "--label",
        LABEL + "=" + project,
        "--pull",
        "never",
        "--network",
        "none",
        "--read-only",
        "--cap-drop",
        "ALL",
        "--security-opt",
        "no-new-privileges:true",
        "--pids-limit",
        "32",
        "--memory",
        "64m",
        "--cpus",
        "0.5",
        "--user",
        role.uid + ":" + role.uid,
        "--workdir",
        "/",
        "--log-driver",
        "none",
        "--restart",
        "no",
        "--no-healthcheck",
        "--entrypoint",
        "/usr/local/bin/node",
        ...mounts,
        image.Id,
        "--input-type=module",
        "-e",
        MOUNT_PROBE_SOURCE,
        role.name,
      ]).trim();
      requireEvidence(ID.test(id) && !owned.some((entry) => entry.id === id));
      const entry = { id, image, name, role, startAttempted: false };
      owned.push(entry);
      const prepared = container(entry);
      verifyIsolation(entry, prepared, paths);
      requireEvidence(prepared.State?.Status === "created" && prepared.State.Running === false);
      entry.startAttempted = true;
      const output = checked(["container", "start", "--attach", id], 30000);
      const exited = container(entry);
      verifyIsolation(entry, exited, paths);
      requireEvidence(
        exited.State?.Status === "exited" &&
          exited.State.Running === false &&
          exited.State.ExitCode === 0 &&
          exited.State.OOMKilled === false &&
          Buffer.byteLength(output) <= 1024 &&
          isDeepStrictEqual(JSON.parse(output), {
            uid: role.uid,
            gid: role.uid,
            digests: Object.fromEntries(role.files.map((key) => [key, digests[key]])),
          }),
      );
    }
  } catch {
    failure = stage;
  }

  // 未取得确切 ID 的创建不接管；仅清理本次已知且再次确认归属的探针。
  for (const entry of owned) {
    try {
      const present = list("container", "id=" + entry.id);
      if (present === "") continue;
      requireEvidence(present === entry.id);
      let value = container(entry);
      if (
        entry.startAttempted &&
        value.State?.Status === "running" &&
        value.State.Running === true
      ) {
        checked(["container", "stop", "--time", "3", entry.id]);
        value = container(entry);
      }
      requireEvidence(
        ["created", "exited"].includes(value.State?.Status) && value.State.Running === false,
      );
      checked(["container", "rm", entry.id]);
      requireEvidence(list("container", "id=" + entry.id) === "");
    } catch {
      cleanupFailed = true;
    }
  }
  if (entered) {
    for (const kind of ["container", "network", "volume"]) {
      try {
        requireEvidence(list(kind, "name=" + project) === "");
      } catch {
        cleanupFailed = true;
      }
    }
    try {
      requireEvidence(list("container", "label=" + LABEL + "=" + project) === "");
    } catch {
      cleanupFailed = true;
    }
  }
  if (lease) {
    try {
      lease.release();
    } catch {
      cleanupFailed = true;
    }
  } else if (leaseRequested) {
    cleanupFailed = true;
  }
  if (failure || cleanupFailed) {
    throw new MountProbeError(
      "MQTT Docker 凭据挂载验收未通过" +
        (failure ? "：" + failure : "") +
        (cleanupFailed ? "；本次资源或凭据回收未确认" : ""),
    );
  }
  return Object.freeze({
    status: "DOCKER_MOUNT_PASS",
    probeCount: 4,
    roleReadsVerified: 6,
    clientImagesVerified: 3,
    brokerUidSimulated: true,
    roleIsolationVerified: true,
    resourcesReclaimed: true,
    secretsReclaimed: true,
    brokerStarted: false,
    startupAdmitted: false,
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    assertMountProbeConfirmation(process.argv.slice(2));
    const { createLocalDockerRunner } = await import("./docker-opcua-lab.mjs");
    const { preflightMqttLab } = await import("./docker-mqtt-lab-preflight.mjs");
    const { createMqttLabSecretLease } = await import("./docker-mqtt-lab-session.mjs");
    const { run } = createLocalDockerRunner();
    const result = runMqttMountProbe(run, () => preflightMqttLab(run), createMqttLabSecretLease);
    process.stdout.write(JSON.stringify(result) + "\n");
  } catch (error) {
    process.stderr.write(
      error instanceof MountProbeError
        ? error.message + "\n"
        : "MQTT Docker 凭据挂载验收未完成。\n",
    );
    process.exitCode = 1;
  }
}
