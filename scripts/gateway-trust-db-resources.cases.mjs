import assert from "node:assert/strict";
import test from "node:test";
import { gatewayTrustDbTarget as target, reserveGatewayTrustDbResources, verifyGatewayTrustDbReservation, createStoppedGatewayTrustDbContainer, verifyStoppedGatewayTrustDbContainer } from "./gateway-trust-db-host.mjs";
import { gatewayTrustBootstrap, gatewayTrustBootstrapCommand } from "./gateway-trust-db-bootstrap.mjs";

const project = "com.docker.compose.project=" + target.project;
const prefix = "com.adui-studio.gateway-trust.creation=";
const networkId = "a".repeat(64);
const containerId = "c".repeat(64);
const createdAt = "2026-12-09T00:00:00Z";

function fixture() {
  const calls = [];
  const state = {
    network: null, volume: null, container: null, creation: "", platform: "linux/amd64", occupied: false,
    alter: (args, value) => value,
  };
  const run = (args, showOutput, timeout) => {
    calls.push(args);
    assert.equal(showOutput, false);
    assert.equal(timeout, 30000);
    const [kind, action] = args;
    let stdout;
    if (kind === "info") stdout = state.platform;
    else if (kind === "image" && action === "inspect") {
      assert.equal(args.at(-1), target.image);
      stdout = JSON.stringify({ id: target.configDigest, os: "linux", arch: "amd64", descriptor: null });
    } else if (action === "ls") {
      const filter = args.at(-1);
      if (kind === "container") stdout = state.occupied ? "b".repeat(64) : state.container && ["label=" + project, "name=" + target.container, "label=" + prefix + state.creation, "volume=" + target.volume].includes(filter) ? containerId : "";
      else {
        const item = state[kind];
        const id = kind === "network" ? networkId : target.volume;
        stdout = item && [ "label=" + project, "name=" + target[kind], "label=" + prefix + state.creation ].includes(filter) ? id : "";
      }
    } else if (action === "create") {
      const label = args.find((arg) => arg.startsWith(prefix));
      assert.match(label, /^com\.adui-studio\.gateway-trust\.creation=[0-9a-f]{32}$/u);
      assert.ok(args.includes(project));
      const creation = label.slice(prefix.length);
      if (kind === "network") {
        assert.equal(state.network, null);
        assert.ok(args.includes("--internal"));
        assert.ok(args.includes("--ipv4=true"));
        assert.ok(args.includes("--ipv6=false"));
        assert.equal(args.at(-1), target.network);
        state.creation = creation;
        state.network = { id: networkId, name: target.network, driver: "bridge", scope: "local",
          internal: true, ipv4: true, ipv6: false, ingress: false, attachable: false,
          options: {}, members: {}, project: target.project, creation };
        stdout = networkId;
      } else if (kind === "volume") {
        assert.equal(state.volume, null);
        assert.equal(creation, state.creation);
        assert.equal(args.at(-1), target.volume);
        state.volume = { name: target.volume, createdAt, driver: "local", scope: "local", options: null,
          mountpoint: "/var/lib/docker/volumes/fixture/_data", project: target.project, creation };
        stdout = target.volume;
      } else {
        assert.equal(kind, "container");
        assert.equal(creation, state.creation);
        assert.equal(state.container, null);
        assert.ok(args.includes("--pull") && args.includes("never"));
        assert.ok(args.includes(networkId));
        assert.deepEqual(args.slice(-gatewayTrustBootstrapCommand.length), [...gatewayTrustBootstrapCommand]);
        state.container = { id: containerId, name: "/" + target.container, image: target.configDigest,
          project: target.project, service: "postgres", creation, status: "created", running: false, paused: false,
          restarting: false, dead: false, restartCount: 0, startedAt: "0001-01-01T00:00:00Z",
          entrypoint: [gatewayTrustBootstrap.entrypoint], command: [...gatewayTrustBootstrapCommand],
          user: "0:0", openStdin: true, tty: false, restartPolicy: { Name: "no", MaximumRetryCount: 0 },
          securityOptions: ["no-new-privileges=true"], logConfig: { Type: "none", Config: {} },
          networkMode: networkId, networks: { [target.network]: { NetworkID: "" } }, bindings: {}, ports: null,
          publishAll: false, privileged: false, pidMode: "", ipcMode: "private", capAdd: null, devices: [], deviceRequests: null,
          binds: null, mounts: [{ Type: "volume", Name: target.volume, Destination: target.dataTarget, Driver: "local", RW: true, Source: state.volume.mountpoint }],
          tmpfs: { [gatewayTrustBootstrap.secretDirectory]: gatewayTrustBootstrap.tmpfsOptions },
          mountConfigs: [{ Type: "volume", Source: target.volume, Target: target.dataTarget, ReadOnly: false, VolumeOptions: { NoCopy: true } }],
        };
        stdout = containerId;
      }
    } else if (action === "inspect") {
      assert.equal(args[2], "--format");
      assert.equal(args.at(-1), kind === "network" ? networkId : kind === "container" ? containerId : target.volume);
      assert.ok(args[3].includes("creation"));
      stdout = JSON.stringify(state[kind]);
    } else throw new Error("未批准的资源命令");
    return state.alter(args, { status: 0, stdout });
  };
  return { state, run, calls };
}
const writes = (f) => f.calls.filter((args) => args[1] === "create").map((args) => args[0]);

void test("固定资源创建仅产生独占网络和空卷并复核实际创建记录", () => {
  const f = fixture();
  const record = reserveGatewayTrustDbResources(f.run);
  assert.deepEqual(writes(f), ["network", "volume"]);
  assert.equal(record.networkId, networkId);
  assert.equal(record.volumeCreatedAt, createdAt);
  assert.equal(record.imageId, target.configDigest);
  assert.equal(record.creationId, f.state.creation);
  assert.match(record.fingerprint, /^[0-9a-f]{64}$/u);
  assert.ok(Object.isFrozen(record));
  verifyGatewayTrustDbReservation(f.run, record);
  assert.deepEqual(writes(f), ["network", "volume"]);
  assert.ok(f.calls.every((args) => args[0] === "info" || ["ls", "inspect", "create"].includes(args[1])));
});

void test("资源存在或平台不符时不得创建或接管", () => {
  for (const field of ["occupied", "platform", "network", "volume"]) {
    const f = fixture();
    if (field === "occupied") f.state.occupied = true;
    else if (field === "platform") f.state.platform = "linux/arm64";
    else f.state[field] = {};
    assert.throws(() => reserveGatewayTrustDbResources(f.run), /新建前核验/u);
    assert.deepEqual(writes(f), []);
  }
});

void test("网络创建结果未知或隔离属性异常时保留现场且不创建卷", () => {
  for (const patch of [
    (f) => { f.state.alter = (args, value) => args[1] === "create" ? { status: 1, stdout: "模拟秘密" } : value; },
    (f) => { f.state.alter = (args, value) => { if (args[0] === "network" && args[1] === "create") f.state.network.creation = "foreign"; return value; }; },
    (f) => { f.state.alter = (args, value) => { if (args[0] === "network" && args[1] === "create") f.state.network.internal = false; return value; }; },
    (f) => { f.state.alter = (args, value) => { if (args[0] === "network" && args[1] === "create") f.state.network.members = { foreign: {} }; return value; }; },
  ]) {
    const f = fixture();
    patch(f);
    assert.throws(() => reserveGatewayTrustDbResources(f.run), /禁止重试或自动删除/u);
    assert.deepEqual(writes(f), ["network"]);
    assert.ok(f.state.network);
    assert.equal(f.state.volume, null);
  }
});

void test("卷同名接管、选项或创建时间异常和网络漂移均拒绝", () => {
  for (const change of [
    (f) => { f.state.volume.creation = "foreign"; },
    (f) => { f.state.volume.options = { device: "/foreign" }; },
    (f) => { f.state.volume.createdAt = "invalid"; },
    (f) => { f.state.network.options = { "com.docker.network.driver.mtu": "1500" }; },
    (f) => { f.state.occupied = true; },
  ]) {
    const f = fixture();
    f.state.alter = (args, value) => { if (args[0] === "volume" && args[1] === "create") change(f); return value; };
    assert.throws(() => reserveGatewayTrustDbResources(f.run), /新建资源双次核验/u);
    assert.deepEqual(writes(f), ["network", "volume"]);
    assert.ok(f.state.volume);
  }
});

void test("创建记录不能复制或换端口且后置资源漂移不得继续", () => {
  const f = fixture();
  const record = reserveGatewayTrustDbResources(f.run);
  assert.throws(() => verifyGatewayTrustDbReservation(f.run, { ...record }), /缺少本次资源创建记录/u);
  assert.throws(() => verifyGatewayTrustDbReservation((...args) => f.run(...args), record), /缺少本次资源创建记录/u);
  f.state.volume.createdAt = "2026-12-09T01:00:00Z";
  assert.throws(() => verifyGatewayTrustDbReservation(f.run, record), /新建卷身份或属性不一致/u);
  assert.deepEqual(writes(f), ["network", "volume"]);
});

void test("卷创建失败不重试不删除网络且固定诊断不回显外部秘密", () => {
  const f = fixture();
  f.state.alter = (args, value) => args[0] === "volume" && args[1] === "create" ? { status: 1, stderr: "模拟秘密" } : value;
  assert.throws(() => reserveGatewayTrustDbResources(f.run), { message: "可信采集资源准备失败：固定卷创建；禁止重试或自动删除" });
  assert.deepEqual(writes(f), ["network", "volume"]);
  assert.ok(f.state.network);
});

void test("固定容器仅消费本次资源记录一次且停止态复核不启动数据库", () => {
  const f = fixture();
  const reservation = reserveGatewayTrustDbResources(f.run);
  assert.throws(() => createStoppedGatewayTrustDbContainer(f.run, { ...reservation }), /缺少本次资源创建记录/u);
  assert.deepEqual(writes(f), ["network", "volume"]);
  const record = createStoppedGatewayTrustDbContainer(f.run, reservation);
  assert.equal(record.containerId, containerId);
  assert.match(record.stoppedFingerprint, /^[0-9a-f]{64}$/u);
  assert.ok(Object.isFrozen(record));
  verifyStoppedGatewayTrustDbContainer(f.run, record);
  assert.throws(() => verifyStoppedGatewayTrustDbContainer(f.run, { ...record }), /缺少本次停止态容器记录/u);
  assert.throws(() => verifyStoppedGatewayTrustDbContainer((...args) => f.run(...args), record), /缺少本次停止态容器记录/u);
  assert.throws(() => createStoppedGatewayTrustDbContainer(f.run, reservation), /缺少本次资源创建记录/u);
  assert.deepEqual(writes(f), ["network", "volume", "container"]);
  assert.ok(f.calls.every((args) => args[0] === "info" || ["ls", "inspect", "create"].includes(args[1])));
});

void test("容器创建返回失败或无效 ID 后保留现场并拒绝重试", () => {
  for (const value of [{ status: 1, stderr: "模拟敏感错误" }, { status: 0, stdout: "无效标识" }]) {
    const f = fixture();
    const reservation = reserveGatewayTrustDbResources(f.run);
    f.state.alter = (args, result) => args[0] === "container" && args[1] === "create" ? value : result;
    assert.throws(() => createStoppedGatewayTrustDbContainer(f.run, reservation), { message: "可信采集停止态容器准备失败：固定停止态容器创建；禁止重试或自动删除" });
    assert.throws(() => createStoppedGatewayTrustDbContainer(f.run, reservation), /缺少本次资源创建记录/u);
    assert.deepEqual(writes(f), ["network", "volume", "container"]);
    assert.ok(f.state.container);
  }
});

void test("停止态容器拒绝任何启动、命令、身份、网络及挂载漂移", () => {
  for (const change of [
    (f) => { f.state.container.creation = "foreign"; },
    (f) => { f.state.container.status = "running"; },
    (f) => { f.state.container.startedAt = createdAt; },
    (f) => { f.state.container.command.push("unknown"); },
    (f) => { f.state.container.entrypoint = ["/bin/sh"]; },
    (f) => { f.state.container.tty = true; },
    (f) => { f.state.container.logConfig.Type = "json-file"; },
    (f) => { f.state.container.securityOptions = []; },
    (f) => { f.state.container.ports = { "5432/tcp": [{ HostPort: "15432" }] }; },
    (f) => { f.state.container.networkMode = "host"; },
    (f) => { f.state.container.tmpfs = {}; },
    (f) => { f.state.container.mountConfigs[0].VolumeOptions.NoCopy = false; },
    (f) => { f.state.container.mounts.push({ Type: "bind", Destination: "/foreign" }); },
    (f) => { f.state.volume.createdAt = "2026-12-09T01:00:00Z"; },
  ]) {
    const f = fixture();
    const reservation = reserveGatewayTrustDbResources(f.run);
    f.state.alter = (args, result) => { if (args[0] === "container" && args[1] === "create") change(f); return result; };
    assert.throws(() => createStoppedGatewayTrustDbContainer(f.run, reservation), /停止态容器双次核验/u);
    assert.deepEqual(writes(f), ["network", "volume", "container"]);
    assert.throws(() => createStoppedGatewayTrustDbContainer(f.run, reservation), /缺少本次资源创建记录/u);
  }
});

void test("停止态记录复核拒绝后续目录漂移且不删除资源", () => {
  const f = fixture();
  const record = createStoppedGatewayTrustDbContainer(f.run, reserveGatewayTrustDbResources(f.run));
  f.state.container.networks[target.network].NetworkID = networkId;
  assert.throws(() => verifyStoppedGatewayTrustDbContainer(f.run, record), /证据已漂移/u);
  assert.deepEqual(writes(f), ["network", "volume", "container"]);
});
