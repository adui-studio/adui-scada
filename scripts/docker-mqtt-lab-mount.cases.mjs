import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { existsSync, mkdtempSync, writeFileSync, unlinkSync, rmdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import process from "node:process";
import { test } from "node:test";
import {
  assertMountProbeConfirmation,
  MOUNT_PROBE_SOURCE,
  runMqttMountProbe,
} from "./docker-mqtt-lab-mount.mjs";

const NAMES = {
  publisher: "scada_mqtt_publisher_password",
  gateway: "scada_mqtt_gateway_password",
};
const PASS = {
  status: "PREFLIGHT_PASS",
  serviceCount: 4,
  residualResources: false,
  brokerStarted: false,
  startupAdmitted: false,
};
const ENV = ["NODE_ENV=production"];
const IMAGES = new Map(
  ["publisher", "gateway", "acl-probe"].map((role, index) => [
    role,
    {
      Id: "sha256:" + String(index + 1).repeat(64),
      Os: "linux",
      Architecture: "amd64",
      Config: { User: "1000:1000", Env: ENV },
    },
  ]),
);
const LABEL = "org.adui.scada.mqtt.mount-probe";
const result = (stdout = "", status = 0) => ({ stdout, status });

function fixture(t, options = {}) {
  const directory = mkdtempSync(join(tmpdir(), "adui-mqtt-mount-test-"));
  const paths = Object.fromEntries(
    Object.entries(NAMES).map(([key, name]) => [key, join(directory, name)]),
  );
  const values = {
    publisher: randomBytes(32).toString("base64url"),
    gateway: randomBytes(32).toString("base64url"),
  };
  const digests = Object.fromEntries(
    Object.entries(values).map(([key, value]) => [
      key,
      createHash("sha256").update(value).digest("hex"),
    ]),
  );
  const containers = new Map();
  const calls = [];
  let leases = 0;
  let released = false;
  let count = 0;
  const release = () => {
    for (const path of Object.values(paths)) if (existsSync(path)) unlinkSync(path);
    if (existsSync(directory)) rmdirSync(directory);
    released = true;
  };
  t.after(release);
  function createLease() {
    leases++;
    for (const [key, path] of Object.entries(paths))
      writeFileSync(path, values[key], { flag: "wx", mode: 0o600 });
    return {
      paths,
      release: () => {
        if (options.releaseFailure) throw new Error("测试回收失败");
        release();
      },
    };
  }
  function run(args, show, timeout) {
    calls.push(args);
    assert.equal(show, false);
    assert.equal(timeout, 30000);
    const [kind, action, id] = args;
    if (action === "ls") {
      const filter = args.at(-1);
      if (options.residual && filter === "name=adui-scada-mqtt-lab") return result("已有资源\n");
      if (kind !== "container") return result();
      const present = [...containers.values()].filter((value) => {
        if (filter.startsWith("id=")) return value.Id === filter.slice(3);
        if (filter.startsWith("name=")) return value.Name.includes(filter.slice(5));
        return filter === "label=" + LABEL + "=" + value.Config.Labels[LABEL];
      });
      return result(present.map((value) => value.Id).join("\n"));
    }
    if (kind === "image" && action === "inspect") {
      const image = [...IMAGES].find(([role]) => id.endsWith("/" + role + ":local"))?.[1];
      return result(JSON.stringify(image && !options.missingImage ? [image] : []));
    }
    if (kind === "container" && action === "create") {
      const flag = (name) => args[args.indexOf(name) + 1];
      const role = args.at(-1);
      const name = flag("--name");
      const image = args.find((arg) => arg.startsWith("sha256:"));
      const mountArgs = args.flatMap((arg, index) => (arg === "--mount" ? [args[index + 1]] : []));
      const mounts = mountArgs.map((arg) => {
        const fields = Object.fromEntries(
          arg
            .split(",")
            .filter((part) => part.includes("="))
            .map((part) => part.split("=")),
        );
        return {
          Type: fields.type,
          Source: fields.source,
          Destination: fields.target,
          RW: !arg.endsWith(",readonly"),
        };
      });
      const newId = String(++count).repeat(64);
      const cmd = args.slice(-4);
      const value = {
        Id: newId,
        Name: "/" + name,
        Image: image,
        Path: flag("--entrypoint"),
        Args: cmd,
        Config: {
          User: flag("--user"),
          WorkingDir: flag("--workdir"),
          Entrypoint: [flag("--entrypoint")],
          Cmd: cmd,
          Env: ENV,
          Healthcheck: { Test: args.includes("--no-healthcheck") ? ["NONE"] : [] },
          Labels: { [LABEL]: flag("--label").slice(LABEL.length + 1) },
        },
        HostConfig: {
          NetworkMode: flag("--network"),
          ReadonlyRootfs: args.includes("--read-only"),
          Privileged: false,
          AutoRemove: false,
          PublishAllPorts: false,
          LogConfig: { Type: flag("--log-driver") },
          RestartPolicy: { Name: flag("--restart") },
          Memory: flag("--memory") === "64m" ? 67108864 : 0,
          NanoCpus: Number(flag("--cpus")) * 1000000000,
          PidsLimit: Number(flag("--pids-limit")),
          CapDrop: [flag("--cap-drop")],
          SecurityOpt: [flag("--security-opt")],
          PidMode: "",
          UTSMode: "",
          IpcMode: "private",
        },
        NetworkSettings: { Networks: { none: {} } },
        Mounts: mounts,
        State: { Status: "created", Running: false, ExitCode: 0, OOMKilled: false },
        role,
      };
      if (options.extraMount)
        value.Mounts.push({ Type: "bind", Destination: "/foreign", RW: true });
      if (options.foreign) value.Config.Labels[LABEL] = "未知项目";
      containers.set(newId, value);
      return options.createUnconfirmed ? result("", 1) : result(newId + "\n");
    }
    const value = containers.get(id === "--attach" || id === "--time" ? args.at(-1) : id);
    if (kind === "container" && action === "inspect")
      return result(JSON.stringify(value ? [value] : []));
    if (action === "start") {
      assert.equal(id, "--attach");
      if (options.startTimeout) {
        value.State = { Status: "running", Running: true, OOMKilled: false };
        return { status: null, stdout: "", error: new Error("测试超时") };
      }
      value.State = {
        Status: "exited",
        Running: false,
        ExitCode: options.badExit ? 1 : 0,
        OOMKilled: false,
      };
      const role = value.role;
      const keys = role === "publisher" || role === "gateway" ? [role] : ["publisher", "gateway"];
      const uid = role === "broker-uid" ? 1883 : 1000;
      const evidence = {
        uid: options.badUid ? 0 : uid,
        gid: uid,
        digests: Object.fromEntries(
          keys.map((key) => [key, options.badDigest ? "0".repeat(64) : digests[key]]),
        ),
      };
      return result(JSON.stringify(evidence) + "\n");
    }
    if (action === "stop") {
      value.State = { Status: "exited", Running: false, ExitCode: 143, OOMKilled: false };
      return result(id);
    }
    if (action === "rm") {
      if (options.removeFailure) return result("", 1);
      containers.delete(id);
      return result(id);
    }
    throw new Error("测试出现未知 Docker 命令");
  }
  return {
    run: () => runMqttMountProbe(run, () => (options.badPreflight ? {} : PASS), createLease),
    calls,
    containers,
    paths,
    values,
    leases: () => leases,
    released: () => released,
  };
}

void test("MQTT 挂载验收仅允许 Windows 唯一显式确认", () => {
  assert.doesNotThrow(() => assertMountProbeConfirmation(["--confirm-mount-probe"], "win32"));
  for (const [args, platform] of [
    [[], "win32"],
    [["--confirm-mount-probe", "额外"], "win32"],
    [["--confirm-mount-probe"], "linux"],
  ]) {
    assert.throws(() => assertMountProbeConfirmation(args, platform), /必须在 Windows 显式确认/u);
  }
});

void test("MQTT 四个固定只读探针读取六份角色挂载并完整回收", (t) => {
  const f = fixture(t);
  assert.deepEqual(f.run(), {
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
  const creates = f.calls.filter((args) => args[1] === "create");
  assert.equal(creates.length, 4);
  assert.deepEqual(
    creates.map((args) => args.filter((arg) => arg === "--mount").length),
    [1, 1, 2, 2],
  );
  assert.equal(creates[3][creates[3].indexOf("--user") + 1], "1883:1883");
  assert.ok(
    creates.every(
      (args) => args[args.indexOf("--pull") + 1] === "never" && !args.includes("--privileged"),
    ),
  );
  assert.ok(
    !JSON.stringify(f.calls).includes(f.values.publisher) &&
      !JSON.stringify(f.calls).includes(f.values.gateway),
  );
  assert.equal(f.containers.size, 0);
  assert.equal(f.released(), true);
});

void test("MQTT 预检、旧资源或本地镜像失败不得创建临时凭据和容器", (t) => {
  for (const options of [{ badPreflight: true }, { residual: true }, { missingImage: true }]) {
    const f = fixture(t, options);
    assert.throws(() => f.run(), /验收未通过/u);
    assert.equal(f.leases(), 0);
    assert.equal(
      f.calls.some((args) => args[1] === "create" || args[1] === "start"),
      false,
    );
  }
});

void test("MQTT 额外挂载不得启动且仅回收确认归属的停止态探针", (t) => {
  const f = fixture(t, { extraMount: true });
  assert.throws(() => f.run(), /读取探针：publisher/u);
  assert.equal(
    f.calls.some((args) => args[1] === "start"),
    false,
  );
  assert.equal(f.containers.size, 0);
  assert.equal(f.released(), true);
});

void test("MQTT 容器摘要、运行身份或退出证据不匹配均拒绝通过", (t) => {
  for (const options of [{ badDigest: true }, { badUid: true }, { badExit: true }]) {
    const f = fixture(t, options);
    assert.throws(() => f.run(), /读取探针：publisher/u);
    assert.equal(f.calls.filter((args) => args[1] === "start").length, 1);
    assert.equal(f.containers.size, 0);
    assert.equal(f.released(), true);
  }
});

void test("MQTT 启动超时不能通过且只停止本次已确认运行的探针", (t) => {
  const f = fixture(t, { startTimeout: true });
  assert.throws(() => f.run(), /验收未通过/u);
  assert.equal(f.calls.filter((args) => args[1] === "stop").length, 1);
  assert.equal(
    f.calls.some((args) => args.includes("--force")),
    false,
  );
  assert.equal(f.containers.size, 0);
  assert.equal(f.released(), true);
});

void test("MQTT 未确认创建或陌生归属不得接管删除且必须报告回收失败", (t) => {
  for (const options of [{ createUnconfirmed: true }, { foreign: true }]) {
    const f = fixture(t, options);
    assert.throws(() => f.run(), /资源或凭据回收未确认/u);
    assert.equal(
      f.calls.some((args) => args[1] === "rm" || args[1] === "stop" || args[1] === "start"),
      false,
    );
    assert.equal(f.released(), true);
  }
});

void test("MQTT 资源或凭据回收失败不得报告通过且诊断不包含凭据路径", (t) => {
  for (const options of [{ removeFailure: true }, { releaseFailure: true }]) {
    const f = fixture(t, options);
    assert.throws(
      () => f.run(),
      (error) => {
        assert.match(error.message, /资源或凭据回收未确认/u);
        assert.equal(
          error.message.includes(f.values.publisher) || error.message.includes(f.paths.publisher),
          false,
        );
        return true;
      },
    );
  }
});

void test("MQTT 固定容器程序实际读取文件并拒绝错误内容和未授权角色文件", (t) => {
  const directory = mkdtempSync(join(tmpdir(), "adui-mqtt-node-probe-"));
  const path = join(directory, NAMES.publisher);
  const other = join(directory, NAMES.gateway);
  t.after(() => {
    for (const file of [path, other]) if (existsSync(file)) unlinkSync(file);
    rmdirSync(directory);
  });
  const secret = randomBytes(32).toString("base64url");
  writeFileSync(path, secret);
  // 仅替换测试目录；真实容器入口保持固定 /run/secrets。
  const source = MOUNT_PROBE_SOURCE.replace('"/run/secrets"', JSON.stringify(directory));
  const run = () =>
    spawnSync(process.execPath, ["--input-type=module", "-e", source, "publisher"], {
      encoding: "utf8",
      timeout: 5000,
      windowsHide: true,
    });
  const good = run();
  assert.equal(good.status, 0);
  assert.deepEqual(JSON.parse(good.stdout), {
    uid: process.getuid?.() ?? null,
    gid: process.getgid?.() ?? null,
    digests: { publisher: createHash("sha256").update(secret).digest("hex") },
  });
  assert.equal(good.stdout.includes(secret), false);
  writeFileSync(other, secret);
  const crossRole = run();
  assert.equal(crossRole.status, 1);
  assert.equal(crossRole.stdout, "");
  unlinkSync(other);
  writeFileSync(path, "非法内容");
  const invalid = run();
  assert.equal(invalid.status, 1);
  assert.equal(invalid.stdout, "");
});
