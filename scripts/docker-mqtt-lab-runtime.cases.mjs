import assert from "node:assert/strict";
import test from "node:test";
import { createMqttDockerRuntime } from "./docker-mqtt-lab-runtime.mjs";
import { ACCEPTED_RISK_IMAGE_ID, MQTT_BROKER_ENTRYPOINT } from "./docker-mqtt-lab-admission.mjs";

const project = "adui-scada-mqtt-lab-" + "a".repeat(32);
const networkId = "b".repeat(64);
const networkName = project + "_mqtt-lab";
const publisher = "scada_mqtt_publisher_password";
const gateway = "scada_mqtt_gateway_password";
const paths = { publisher: "C:\\Temp\\mqtt\\publisher", gateway: "C:\\Temp\\mqtt\\gateway" };
const services = ["mqtt-broker", "acl-probe", "mqtt-publisher", "gateway"];
const unknown = "f".repeat(64);

/** 仅模拟 Docker 返回对象及副作用，不连接引擎。 */
function fixture(admittedBroker = false) {
  const containers = new Map();
  const images = new Map();
  const network = {
    Id: networkId,
    Name: networkName,
    Driver: "bridge",
    Internal: true,
    Ingress: false,
    Attachable: false,
    EnableIPv6: false,
    Labels: {
      "com.docker.compose.project": project,
      "com.docker.compose.network": "mqtt-lab",
    },
    Containers: {},
  };
  const ownership = { project, networkId, paths, containers: {} };
  for (const [index, name] of services.entries()) {
    const id = (index + 1).toString().repeat(64);
    const broker = name === "mqtt-broker";
    const imageId =
      broker && admittedBroker
        ? ACCEPTED_RISK_IMAGE_ID
        : "sha256:" + (index + 5).toString().repeat(64);
    const entrypoint = broker
      ? admittedBroker
        ? MQTT_BROKER_ENTRYPOINT
        : ["/bin/sh", "-c", "printf '%s\\n' 'MQTT 实验尚未取得启动准入。' >&2; exit 1"]
      : ["docker-entrypoint.sh"];
    const cmd = broker ? [] : ["node", "fixture.mjs"];
    const env = ["PATH=/usr/bin"];
    images.set(imageId, { Id: imageId, Config: { Env: env, Entrypoint: entrypoint, Cmd: cmd } });
    ownership.containers[name] = { id, imageId };
    const names =
      name === "gateway"
        ? [gateway]
        : name === "mqtt-publisher"
          ? [publisher]
          : [publisher, gateway];
    containers.set(id, {
      Id: id,
      Image: imageId,
      Name: "/" + project + "-" + name + "-1",
      Config: {
        User: broker ? "1883:1883" : "1000:1000",
        Env: [...env],
        Entrypoint: [...entrypoint],
        Cmd: [...cmd],
        Labels: {
          "com.docker.compose.project": project,
          "com.docker.compose.service": name,
          "com.docker.compose.oneoff": "False",
        },
      },
      HostConfig: {
        ReadonlyRootfs: true,
        Privileged: false,
        Init: true,
        PublishAllPorts: false,
        NetworkMode: networkName,
        CapDrop: ["ALL"],
        SecurityOpt: ["no-new-privileges:true"],
        Memory: broker ? 134217728 : 536870912,
        NanoCpus: broker ? 500000000 : 1000000000,
        PidsLimit: broker ? 64 : 128,
        RestartPolicy: { Name: "no" },
        Tmpfs: broker
          ? {
              "/tmp": "rw,noexec,nosuid,nodev,size=16m,mode=1777",
              "/mosquitto/data": "rw,noexec,nosuid,nodev,size=16m,mode=0700,uid=1883,gid=1883",
              "/mosquitto/log": "rw,noexec,nosuid,nodev,size=16m,mode=0700,uid=1883,gid=1883",
            }
          : { "/tmp": "rw,noexec,nosuid,nodev,size=64m,mode=1777" },
        PidMode: "",
        UTSMode: "",
        IpcMode: "private",
      },
      Mounts: names.map((secret) => ({
        Type: "bind",
        Destination: "/run/secrets/" + secret,
        Source:
          "/run/desktop/mnt/host/c/Temp/mqtt/" + (secret === publisher ? "publisher" : "gateway"),
        RW: false,
      })),
      NetworkSettings: { Networks: { [networkName]: { NetworkID: "" } } },
      State: { Status: "created", Running: false, OOMKilled: false, ExitCode: 0 },
    });
  }
  const calls = [];
  const options = {
    networkPresent: true,
    volumes: [],
    waitCode: "0",
    logs: "证据\n",
    keep: false,
    fail: false,
    readyFailure: false,
  };
  const get = (name) => containers.get(ownership.containers[name].id);
  const setState = (name, status, exitCode = 0, oomKilled = false) => {
    const value = get(name);
    value.State = {
      Status: status,
      Running: status === "running",
      ExitCode: exitCode,
      OOMKilled: oomKilled,
    };
    value.NetworkSettings.Networks[networkName].NetworkID = networkId;
    if (status === "running") network.Containers[value.Id] = {};
    else delete network.Containers[value.Id];
  };
  const run = (args, showOutput, timeout) => {
    calls.push({ args, showOutput, timeout });
    if (options.fail) return { status: null, stdout: "不应回显", error: new Error("不应回显") };
    const [kind, action] = args;
    const id = args.at(-1);
    let stdout = "";
    if (action === "ls") {
      const values =
        kind === "container"
          ? [...containers.keys()]
          : kind === "network"
            ? options.networkPresent
              ? [networkId]
              : []
            : options.volumes;
      stdout = (
        id.startsWith("id=") ? values.filter((value) => value === id.slice(3)) : values
      ).join("\n");
    } else if (action === "inspect") {
      const value =
        kind === "container" ? containers.get(id) : kind === "network" ? network : images.get(id);
      assert.ok(value);
      stdout = JSON.stringify([value]);
    } else if (action === "wait") {
      stdout = options.waitCode;
    } else if (action === "logs") {
      stdout = options.logs;
    } else if (action === "start" || action === "stop") {
      const name = services.find((service) => ownership.containers[service].id === id);
      assert.ok(name);
      setState(name, action === "start" ? "running" : "exited");
    } else if (action === "exec") {
      assert.deepEqual(args.slice(0, 7), [
        "container",
        "exec",
        "--user",
        "1883:1883",
        ownership.containers["mqtt-broker"].id,
        "/bin/sh",
        "-c",
      ]);
      assert.equal(timeout, 3000);
      if (options.readyFailure) return { status: 2, stdout: "" };
    } else if (action === "rm") {
      if (!options.keep) {
        if (kind === "container") {
          containers.delete(id);
          delete network.Containers[id];
        } else options.networkPresent = false;
      }
    } else assert.fail("执行了不允许的命令");
    return { status: 0, stdout };
  };
  const runtime = createMqttDockerRuntime(run, ownership, admittedBroker);
  return { runtime, run, ownership, containers, calls, options, network, get, setState };
}

void test("MQTT Docker 准备核验只允许停止状态四服务及固定秘密挂载", () => {
  const f = fixture();
  assert.deepEqual(f.runtime.verifyPrepared(), { verified: true, runningServices: [] });
  assert.ok(
    f.calls.every(
      ({ args, showOutput, timeout }) =>
        ["ls", "inspect"].includes(args[1]) && !showOutput && timeout === 30000,
    ),
  );
});

void test("MQTT Docker 拒绝无效项目与重复容器身份", () => {
  const f = fixture();
  assert.throws(
    () => createMqttDockerRuntime(f.run, { ...f.ownership, project: "default" }),
    /项目身份无效/u,
  );
  f.ownership.containers.gateway = f.ownership.containers["acl-probe"];
  assert.throws(() => createMqttDockerRuntime(f.run, f.ownership), /容器身份重复/u);
  assert.equal(f.calls.length, 0);
});

void test("MQTT Docker 拒绝镜像漂移及额外环境覆盖", () => {
  const f = fixture();
  f.get("gateway").Image = "sha256:" + unknown;
  assert.throws(f.runtime.verifyPrepared, /容器归属未确认/u);
  const g = fixture();
  g.get("gateway").Config.Env.push("SECRET=不应回显");
  assert.throws(g.runtime.verifyPrepared, /^Error: MQTT Docker 容器环境覆盖未获准$/u);
});

void test("MQTT Docker 固定拒绝 Broker 入口被替换", () => {
  const f = fixture();
  f.get("mqtt-broker").Config.Entrypoint = ["/bin/sh", "-c", "exit 0"];
  assert.throws(f.runtime.verifyPrepared, /容器入口或命令未获准/u);
});

void test("MQTT Docker 拒绝跨角色秘密和额外挂载及写权限", () => {
  for (const change of [
    (value) => {
      value.Mounts[0].Source = paths.publisher;
    },
    (value) => {
      value.Mounts[0].RW = true;
    },
    (value) => {
      value.Mounts.push({ Type: "volume", Destination: "/extra" });
    },
  ]) {
    const f = fixture();
    change(f.get("gateway"));
    assert.throws(f.runtime.verifyPrepared, /秘密挂载或额外挂载不一致/u);
  }
});

void test("MQTT Docker 拒绝外部网络和非本次网络连接", () => {
  const f = fixture();
  f.network.Internal = false;
  assert.throws(f.runtime.verifyPrepared, /实验网络隔离未确认/u);
  const g = fixture();
  g.network.Containers[unknown] = {};
  assert.throws(g.runtime.verifyPrepared, /实验网络隔离未确认/u);
});

void test("MQTT Docker 拒绝特权与已启动资源", () => {
  const f = fixture();
  f.get("gateway").HostConfig.Privileged = true;
  assert.throws(f.runtime.verifyPrepared, /容器隔离或资源限制不一致/u);
  const g = fixture();
  g.setState("gateway", "running");
  assert.throws(g.runtime.verifyPrepared, /准备阶段存在已启动容器/u);
});

void test("MQTT Docker 等待退出必须交叉核对实际状态及门限", () => {
  const f = fixture();
  assert.throws(() => f.runtime.waitForExit("gateway"), /容器尚未启动/u);
  f.setState("gateway", "exited");
  assert.deepEqual(f.runtime.waitForExit("gateway"), { exitCode: 0, oomKilled: false });
  assert.equal(f.calls.find(({ args }) => args[1] === "wait")?.timeout, 60000);
  f.options.waitCode = "1";
  assert.throws(() => f.runtime.waitForExit("gateway"), /等待与退出证据不一致/u);
  f.setState("gateway", "running");
  assert.throws(() => f.runtime.waitForExit("gateway"), /退出状态未确认/u);
});

void test("MQTT Docker 日志须正常退出且不得超过证据上限", () => {
  const f = fixture();
  f.setState("acl-probe", "exited", 0, true);
  assert.throws(() => f.runtime.readLogs("acl-probe"), /未正常退出/u);
  f.setState("acl-probe", "exited");
  assert.equal(f.runtime.readLogs("acl-probe"), "证据\n");
  f.options.logs = "中".repeat(22000);
  assert.throws(() => f.runtime.readLogs("acl-probe"), /超过证据上限/u);
});

void test("MQTT Docker 仅停止指定发布端且核验探针移除", () => {
  const f = fixture();
  assert.throws(f.runtime.stopPublisher, /退出状态未确认/u);
  f.setState("gateway", "exited");
  f.setState("mqtt-publisher", "running");
  assert.deepEqual(f.runtime.stopPublisher(), { exitCode: 0, oomKilled: false });
  assert.deepEqual(f.calls.find(({ args }) => args[1] === "stop")?.args, [
    "container",
    "stop",
    "--time",
    "10",
    f.get("mqtt-publisher").Id,
  ]);
  f.setState("acl-probe", "exited");
  f.runtime.retireAcl();
  assert.deepEqual(f.runtime.runningServices(), []);
  assert.equal(f.get("acl-probe"), undefined);
});

void test("MQTT Docker 精确清理幂等且保留未知容器与卷", () => {
  const f = fixture();
  assert.deepEqual(f.runtime.cleanupOwnedResources(), { containers: 0, networks: 0, volumes: 0 });
  assert.deepEqual(f.runtime.cleanupOwnedResources(), { containers: 0, networks: 0, volumes: 0 });
  const g = fixture();
  g.containers.set(unknown, { Id: unknown });
  g.options.volumes.push("unknown-volume");
  assert.throws(g.runtime.cleanupOwnedResources, /资源回收未确认/u);
  assert.equal(g.containers.has(unknown), true);
  assert.deepEqual(g.options.volumes, ["unknown-volume"]);
  assert.ok(
    g.calls
      .filter(({ args }) => args[1] === "rm")
      .every(({ args }) => args.at(-1) !== unknown && args[0] !== "volume"),
  );
});

void test("MQTT Docker 删除未确认、归属漂移与命令超时不得报告成功", () => {
  const f = fixture();
  f.options.keep = true;
  assert.throws(f.runtime.cleanupOwnedResources, /资源回收未确认/u);
  const g = fixture();
  const id = g.get("gateway").Id;
  g.get("gateway").Config.Labels["com.docker.compose.project"] = "other";
  assert.throws(g.runtime.cleanupOwnedResources, /资源回收未确认/u);
  assert.ok(g.containers.has(id));
  const h = fixture();
  h.options.fail = true;
  assert.throws(h.runtime.verifyPrepared, /^Error: MQTT Docker 命令未确认完成$/u);
});

void test("MQTT Docker 资源枚举顺序变化不影响核验且拒绝同数量身份漂移", () => {
  const f = fixture();
  const entries = [...f.containers].toReversed();
  f.containers.clear();
  for (const [id, value] of entries) f.containers.set(id, value);
  assert.deepEqual(f.runtime.verifyPrepared(), { verified: true, runningServices: [] });
  f.setState("mqtt-broker", "running");
  assert.deepEqual(f.runtime.runningServices(), ["mqtt-broker"]);
  const id = f.get("gateway").Id;
  f.containers.delete(id);
  f.containers.set(unknown, { Id: unknown });
  assert.throws(f.runtime.verifyPrepared, /准备资源集合不一致/u);
  assert.throws(f.runtime.runningServices, /运行资源集合不一致/u);
});

void test("MQTT Docker 默认模式禁止启动且真实模式拒绝未接受镜像", () => {
  const f = fixture();
  assert.throws(() => f.runtime.startService("mqtt-broker"), /尚未准入/u);
  assert.throws(
    () => createMqttDockerRuntime((...args) => f.run(...args), f.ownership, true),
    /镜像未接受/u,
  );
  assert.equal(f.calls.length, 0);
});

void test("MQTT Docker 真实运行按角色顺序启动并确认正常停止回收", async () => {
  const f = fixture(true);
  f.runtime.verifyPrepared();
  assert.throws(() => f.runtime.startService("gateway"), /顺序或隔离/u);
  f.runtime.startService("mqtt-broker");
  await f.runtime.waitBrokerReady();
  assert.throws(() => f.runtime.startService("mqtt-publisher"), /顺序或隔离/u);
  f.runtime.startService("acl-probe");
  f.setState("acl-probe", "exited");
  f.runtime.retireAcl();
  f.runtime.startService("mqtt-publisher");
  f.runtime.startService("gateway");
  f.setState("gateway", "exited");
  assert.deepEqual(f.runtime.stopPublisher(), { exitCode: 0, oomKilled: false });
  assert.deepEqual(f.runtime.runningServices(), ["mqtt-broker"]);
  assert.deepEqual(f.runtime.cleanupOwnedResources(), { containers: 0, networks: 0, volumes: 0 });
  assert.ok(f.calls.every(({ args }) => !args.includes("--force")));
});

void test("MQTT Docker 真实 Broker 就绪查询失败不得继续通过", async () => {
  const f = fixture(true);
  f.runtime.startService("mqtt-broker");
  f.options.readyFailure = true;
  await assert.rejects(f.runtime.waitBrokerReady, /就绪查询失败/u);
  assert.deepEqual(f.runtime.cleanupOwnedResources(), { containers: 0, networks: 0, volumes: 0 });
});
