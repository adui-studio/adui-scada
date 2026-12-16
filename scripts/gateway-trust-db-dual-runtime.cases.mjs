import assert from "node:assert/strict";
import test from "node:test";
import { reviewGatewayTrustDualDatabaseTransition } from "./gateway-trust-db-dual-runtime.mjs";

const id = "a".repeat(64);
const toolId = "b".repeat(64);
const networkId = "c".repeat(64);
const neverStarted = "0001-01-01T00:00:00Z";
const name = "adui-scada-gateway-trust-postgres";
const network = "adui-scada-gateway-trust-net";
const reject = /双容器数据库交接证据不一致/u;

function fixture() {
  const before = {
    db: {
      image: { id: "固定数据库镜像" },
      volume: { name: "固定卷", createdAt: "固定创建时刻" },
      network: { id: networkId, name: network, internal: true, members: {} },
      container: {
        id,
        name: "/" + name,
        status: "created",
        running: false,
        startedAt: neverStarted,
        paused: false,
        restarting: false,
        dead: false,
        restartCount: 0,
        networks: { [network]: { NetworkID: "" } },
        ports: /** @type {unknown} 固定数据库端口映射投影。 */ ({}),
        bindings: /** @type {unknown} 宿主端口绑定配置。 */ (null),
        mounts: [{ Type: "volume", Destination: "/var/lib/postgresql", RW: true }],
        privileged: false,
        user: "0:0",
        command: ["固定引导"],
      },
    },
    roster: {
      projectContainerIds: [id, toolId],
      creationContainerIds: [id, toolId],
      databaseNameIds: [id],
      toolNameIds: [toolId],
      networkMemberIds: /** @type {string[]} 网络成员名册。 */ ([]),
      volumeReferenceIds: [id],
    },
    tool: {
      Id: toolId,
      RestartCount: 0,
      State: {
        Status: "created",
        Running: false,
        Paused: false,
        Restarting: false,
        Dead: false,
        StartedAt: neverStarted,
      },
      Config: { Entrypoint: ["/bin/false"] },
      HostConfig: { NetworkMode: "container:" + id, ReadonlyRootfs: true },
    },
    proof: { startupAdmitted: false },
  };
  const after = structuredClone(before);
  after.db.container.status = "running";
  after.db.container.running = true;
  after.db.container.startedAt = "2026-12-11T00:00:00Z";
  after.db.container.networks[network].NetworkID = networkId;
  Object.assign(after.db.network.members, { [id]: { Name: name } });
  after.roster.networkMemberIds = [id];
  return { before, after };
}

void test("数据库交接只允许固定生命周期及独占网络端点变化", () => {
  const { before, after } = fixture();
  assert.equal(reviewGatewayTrustDualDatabaseTransition(before, after), undefined);
  assert.equal(before.db.container.running, false);
  assert.equal(after.tool.State.Running, false);
  assert.equal(after.proof.startupAdmitted, false);
});

void test("仅固定凭据内存挂载的显示差异允许通过", () => {
  const { before, after } = fixture();
  after.db.container.mounts.push({
    Type: "tmpfs",
    Destination: "/run/adui-scada-gateway-trust",
    RW: true,
  });
  reviewGatewayTrustDualDatabaseTransition(before, after);
  before.db.container.mounts.push({
    Type: "tmpfs",
    Destination: "/run/adui-scada-gateway-trust",
    RW: true,
  });
  reviewGatewayTrustDualDatabaseTransition(before, after);
});

void test("工具必须从未启动且完整停止态配置保持不变", () => {
  const { before, after } = fixture();
  after.tool.State.Running = true;
  assert.throws(() => reviewGatewayTrustDualDatabaseTransition(before, after), reject);
  after.tool.State.Running = false;
  after.tool.Config.Entrypoint = ["/bin/sh"];
  assert.throws(() => reviewGatewayTrustDualDatabaseTransition(before, after), reject);
});

void test("拒绝数据库未交接、重启、暂停或无效启动时间", () => {
  const changes = [
    { running: false },
    { status: "exited" },
    { restartCount: 1 },
    { paused: true },
    { restarting: true },
    { dead: true },
    { startedAt: neverStarted },
    { startedAt: "非法时间" },
  ];
  for (const change of changes) {
    const { before, after } = fixture();
    Object.assign(after.db.container, change);
    assert.throws(() => reviewGatewayTrustDualDatabaseTransition(before, after), reject);
  }
});

void test("拒绝额外网络成员、端点漂移及名册不一致", () => {
  const { before, after } = fixture();
  Object.assign(after.db.network.members, { [toolId]: { Name: "工具" } });
  after.roster.networkMemberIds.push(toolId);
  assert.throws(() => reviewGatewayTrustDualDatabaseTransition(before, after), reject);
  const next = fixture();
  next.after.db.container.networks[network].NetworkID = toolId;
  assert.throws(() => reviewGatewayTrustDualDatabaseTransition(next.before, next.after), reject);
  const last = fixture();
  last.after.roster.networkMemberIds = [];
  assert.throws(() => reviewGatewayTrustDualDatabaseTransition(last.before, last.after), reject);
});

void test("拒绝数据库卷、固定引导、工具配置及额外资源漂移", () => {
  for (const change of [
    (/** @type {ReturnType<typeof fixture>["after"]} 交接快照。 */ a) => {
      a.db.volume.createdAt = "其他创建时刻";
    },
    (/** @type {ReturnType<typeof fixture>["after"]} 交接快照。 */ a) => {
      a.db.container.command = ["其他入口"];
    },
    (/** @type {ReturnType<typeof fixture>["after"]} 交接快照。 */ a) => {
      a.tool.HostConfig.ReadonlyRootfs = false;
    },
    (/** @type {ReturnType<typeof fixture>["after"]} 交接快照。 */ a) => {
      a.roster.volumeReferenceIds.push(toolId);
    },
  ]) {
    const { before, after } = fixture();
    change(after);
    assert.throws(() => reviewGatewayTrustDualDatabaseTransition(before, after), reject);
  }
});

void test("拒绝额外挂载及其他内存目录", () => {
  for (const mount of [
    { Type: "bind", Destination: "/其他", RW: true },
    { Type: "tmpfs", Destination: "/tmp", RW: true },
    { Type: "volume", Destination: "/其他", RW: true },
  ]) {
    const { before, after } = fixture();
    after.db.container.mounts.push(mount);
    assert.throws(() => reviewGatewayTrustDualDatabaseTransition(before, after), reject);
  }
});

void test("拒绝无效快照和相同容器标识", () => {
  const { before, after } = fixture();
  assert.throws(() => reviewGatewayTrustDualDatabaseTransition(null, after), reject);
  assert.throws(() => reviewGatewayTrustDualDatabaseTransition(before, {}), reject);
  after.tool.Id = id;
  assert.throws(() => reviewGatewayTrustDualDatabaseTransition(before, after), reject);
});

void test("双容器交接不得漂移数据库的实际镜像描述符或索引引用", () => {
  const { before, after } = fixture();
  const identity = {
    image: "sha256:" + "1".repeat(64),
    imageManifestDescriptor: {
      digest: "sha256:" + "2".repeat(64),
      size: 3251,
      mediaType: "application/vnd.oci.image.manifest.v1+json",
    },
  };
  Object.assign(before.db.container, structuredClone(identity));
  Object.assign(after.db.container, structuredClone(identity));
  reviewGatewayTrustDualDatabaseTransition(before, after);
  Object.assign(after.db.container, {
    imageManifestDescriptor: { ...identity.imageManifestDescriptor, size: 3252 },
  });
  assert.throws(() => reviewGatewayTrustDualDatabaseTransition(before, after), reject);
  Object.assign(after.db.container, structuredClone(identity), {
    image: identity.imageManifestDescriptor.digest,
  });
  assert.throws(() => reviewGatewayTrustDualDatabaseTransition(before, after), reject);
});

void test("固定未发布数据库端口的三种展示形态可以在交接时变化", () => {
  for (const initial of [null, {}, { "5432/tcp": null }]) {
    for (const current of [null, {}, { "5432/tcp": null }]) {
      const { before, after } = fixture();
      before.db.container.ports = initial;
      after.db.container.ports = current;
      assert.equal(reviewGatewayTrustDualDatabaseTransition(before, after), undefined);
    }
  }
});

void test("实际端口发布、未知端口或不合法映射即使前后一致也拒绝", () => {
  for (const ports of [
    { "5432/tcp": [{ HostIp: "127.0.0.1", HostPort: "15432" }] },
    { "5432/tcp": [] },
    { "5433/tcp": null },
    { "5432/tcp": null, "5433/tcp": null },
    [],
    false,
    undefined,
  ]) {
    const { before, after } = fixture();
    before.db.container.ports = ports;
    after.db.container.ports = ports;
    assert.throws(() => reviewGatewayTrustDualDatabaseTransition(before, after), reject);
  }
});

void test("未发布端口展示兼容不放宽实际宿主端口配置比较", () => {
  const { before, after } = fixture();
  after.db.container.ports = { "5432/tcp": null };
  after.db.container.bindings = { "5432/tcp": [{ HostIp: "127.0.0.1", HostPort: "15432" }] };
  assert.throws(() => reviewGatewayTrustDualDatabaseTransition(before, after), reject);
});
