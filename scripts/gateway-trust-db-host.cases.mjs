import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  gatewayTrustDbTarget as target,
  preflightGatewayTrustDbHost,
  verifyPreparedGatewayTrustDbHost,
  createGatewayTrustRetainedClusterHostCandidate,
  verifyGatewayTrustRetainedCredentialHostCandidate,
} from "./gateway-trust-db-host.mjs";

import { verifyPreparedGatewayTrustDbReadBoundaries } from "./gateway-trust-db-boundary.mjs";

const containerId = "a".repeat(64);
const networkId = "b".repeat(64);
const volumeCreatedAt = "2026-12-09T00:00:00Z";
const mountpoint = "/var/lib/docker/volumes/fixture/_data";
const projectLabel = "label=com.docker.compose.project=" + target.project;

function fixture(prepared = false) {
  const record = { containerId, networkId, volumeCreatedAt, imageId: target.configDigest };
  const image = {
    id: record.imageId,
    /** @type {{digest: string, size: number, mediaType: string, platform?: {os: string, architecture: string}} | null} 本地实际平台描述符。 */
    descriptor: null,
    os: "linux",
    arch: "amd64",
  };
  const container = {
    id: containerId,
    name: "/" + target.container,
    image: record.imageId,
    /** @type {{digest: string, size: number, mediaType: string, platform?: {os: string, architecture: string}} | null} 容器实际平台描述符。 */
    imageManifestDescriptor: null,
    project: target.project,
    service: "postgres",
    running: true,
    paused: false,
    restarting: false,
    status: "running",
    networkMode: target.network,
    networks: { [target.network]: { NetworkID: networkId } },
    bindings: {},
    ports: { "5432/tcp": null },
    publishAll: false,
    privileged: false,
    pidMode: "",
    ipcMode: "private",
    capAdd: null,
    devices: [],
    mounts: [
      {
        Type: "volume",
        Name: target.volume,
        Destination: target.dataTarget,
        Driver: "local",
        RW: true,
        Source: mountpoint,
      },
    ],
  };
  const network = {
    id: networkId,
    name: target.network,
    driver: "bridge",
    scope: "local",
    internal: true,
    ipv4: true,
    ipv6: false,
    ingress: false,
    attachable: false,
    options: {},
    members: { [containerId]: { Name: target.container } },
    project: target.project,
  };
  const volume = {
    name: target.volume,
    createdAt: volumeCreatedAt,
    driver: "local",
    scope: "local",
    options: null,
    mountpoint,
    project: target.project,
  };
  const rows = { container: containerId, network: networkId, volume: target.volume };
  const calls = [];
  const state = {
    platform: "linux/x86_64",
    image,
    container,
    network,
    volume,
    record,
    calls,
    override: () => undefined,
  };
  const run = (args) => {
    calls.push(args);
    const altered = state.override(args);
    if (altered !== undefined) return altered;
    const [kind, action] = args;
    let stdout;
    if (kind === "info") stdout = state.platform;
    else if (action === "inspect") {
      assert.equal(args[2], "--format");
      assert.ok(!args[3].includes(".Env"));
      assert.ok(!args[3].includes("{{json .}}"));
      assert.deepEqual(args.slice(4, -1), kind === "image" ? ["--platform", "linux/amd64"] : []);
      assert.equal(
        args.at(-1),
        { image: target.image, container: containerId, network: networkId, volume: target.volume }[
          kind
        ],
      );
      stdout = JSON.stringify(state[kind]);
    } else {
      assert.equal(action, "ls");
      assert.equal(args.at(-2), "--filter");
      assert.ok(
        [projectLabel, "name=" + target[kind], "volume=" + target.volume].includes(args.at(-1)),
      );
      if (kind === "container") assert.ok(args.includes("--all"));
      if (kind !== "volume") assert.ok(args.includes("--no-trunc"));
      stdout = prepared ? rows[kind] : "";
    }
    return { status: 0, stdout };
  };
  return { ...state, state, run };
}

function assertNoAdmission(result) {
  for (const key of [
    "databaseAccessed",
    "databaseWritten",
    "resourcesCreated",
    "resourcesRemoved",
    "databaseAdmissionPassed",
    "planAdmitted",
    "databaseWriteAdmitted",
    "productionAdmitted",
  ]) {
    assert.equal(result[key], false);
  }
}

void test("新建前固定镜像及名称和项目标签双重检查均通过", () => {
  const f = fixture();
  const result = preflightGatewayTrustDbHost(f.run);
  assert.equal(result.status, "GATEWAY_TRUST_HOST_PREFLIGHT_PASS");
  assert.equal(result.imageIdKind, "CONFIG_DIGEST");
  assert.equal(
    target.image,
    "docker.io/library/postgres@sha256:4ea94de574c17f0372722806c949757050fbb1cd7648410fe45d6bba275cc00e",
  );
  assert.equal(result.resourcesAbsent, true);
  assert.equal(result.preparedHostVerified, false);
  assert.equal(f.calls.length, 15);
  assert.ok(f.calls.every((args) => args[0] === "info" || ["ls", "inspect"].includes(args[1])));
  assertNoAdmission(result);
});

void test("平台或固定本地镜像缺失和查询失败均拒绝且不回显外部内容", () => {
  const f = fixture();
  f.state.platform = "linux/arm64";
  assert.throws(() => preflightGatewayTrustDbHost(f.run), /仅允许 Linux AMD64/u);
  f.state.platform = "linux/amd64";
  f.state.override = (args) =>
    args[0] === "image" ? { status: 1, stdout: "secret", stderr: "secret" } : undefined;
  assert.throws(() => preflightGatewayTrustDbHost(f.run), {
    message: "可信采集宿主查询失败：固定本地镜像",
  });
  f.state.override = (args) => (args[0] === "image" ? { status: 0, stdout: "secret" } : undefined);
  assert.throws(() => preflightGatewayTrustDbHost(f.run), {
    message: "可信采集宿主目录格式无效：固定本地镜像",
  });
});

void test("传统镜像与容器存储后端分别绑定固定摘要和描述符", () => {
  const f = fixture();
  f.image.id = target.manifestDigest;
  f.image.descriptor = {
    digest: target.manifestDigest,
    mediaType: "application/vnd.oci.image.manifest.v1+json",
    size: 1024,
  };
  assert.equal(preflightGatewayTrustDbHost(f.run).imageIdKind, "TARGET_DESCRIPTOR");
  for (const patch of [
    { digest: target.indexDigest },
    { size: 0 },
    { mediaType: "application/vnd.oci.image.index.v1+json" },
  ]) {
    const previous = f.image.descriptor;
    f.image.descriptor = { ...previous, ...patch };
    assert.throws(() => preflightGatewayTrustDbHost(f.run), /固定镜像身份不一致/u);
    f.image.descriptor = previous;
  }
  f.image.id = target.configDigest;
  assert.throws(() => preflightGatewayTrustDbHost(f.run), /固定镜像身份不一致/u);
  f.image.descriptor = null;
  f.image.arch = "arm64";
  assert.throws(() => preflightGatewayTrustDbHost(f.run), /固定镜像平台不一致/u);
});

void test("固定镜像索引按 AMD64 解析实际描述符且不接受索引身份替代平台身份", () => {
  const f = fixture();
  f.state.override = (args) => {
    if (args[0] !== "image") return;
    assert.deepEqual(args.slice(4), [
      "--platform",
      "linux/amd64",
      "docker.io/library/postgres@sha256:4ea94de574c17f0372722806c949757050fbb1cd7648410fe45d6bba275cc00e",
    ]);
    return {
      status: 0,
      stdout: JSON.stringify({
        id: "sha256:3fb624f672a1cb628d0bdc0f533cffad31345421eedf16ab1f85ed1ea0d07d2e",
        descriptor: {
          digest: "sha256:3fb624f672a1cb628d0bdc0f533cffad31345421eedf16ab1f85ed1ea0d07d2e",
          mediaType: "application/vnd.oci.image.manifest.v1+json",
          size: 3251,
          platform: { os: "linux", architecture: "amd64" },
          annotations: { "org.opencontainers.image.version": "19.0" },
        },
        os: "linux",
        arch: "amd64",
      }),
    };
  };
  const result = preflightGatewayTrustDbHost(f.run);
  assert.equal(result.imageId, target.manifestDigest);
  assert.equal(result.imageIdKind, "TARGET_DESCRIPTOR");
  assert.equal(result.descriptorSize, 3251);
  assertNoAdmission(result);
  assert.equal(f.calls.filter((args) => args[0] === "image").length, 2);

  const invalid = fixture();
  invalid.image.id = target.indexDigest;
  invalid.image.descriptor = {
    digest: target.indexDigest,
    mediaType: "application/vnd.oci.image.index.v1+json",
    size: 3251,
  };
  assert.throws(() => preflightGatewayTrustDbHost(invalid.run), /固定镜像身份不一致/u);
});

void test("任一名称冲突或带项目标签的残留均拒绝且不接管", () => {
  for (const kind of ["container", "network", "volume"]) {
    for (const filter of [projectLabel, "name=" + target[kind]]) {
      const f = fixture();
      f.state.override = (args) =>
        args[0] === kind && args.at(-1) === filter ? { status: 0, stdout: "unknown" } : undefined;
      assert.throws(() => preflightGatewayTrustDbHost(f.run), /禁止接管/u);
      assert.ok(!f.calls.some((args) => args[0] === "image"));
    }
  }
});

void test("重复检查拒绝新出现的资源或镜像身份漂移", () => {
  const f = fixture();
  let reads = 0;
  f.state.override = (args) => {
    if (args[0] === "container" && args.at(-1) === projectLabel && ++reads === 2)
      return { status: 0, stdout: containerId };
  };
  assert.throws(() => preflightGatewayTrustDbHost(f.run), /禁止接管/u);
  const g = fixture();
  let images = 0;
  g.state.override = (args) => {
    if (args[0] === "image" && ++images === 2)
      return {
        status: 0,
        stdout: JSON.stringify({
          ...g.image,
          id: target.manifestDigest,
          descriptor: {
            digest: target.manifestDigest,
            size: 1024,
            mediaType: "application/vnd.oci.image.manifest.v1+json",
          },
        }),
      };
  };
  assert.throws(() => preflightGatewayTrustDbHost(g.run), /镜像身份在宿主核验期间变化/u);
});

void test("实际创建记录及独占宿主双次核验产生固定指纹但不准入数据库", () => {
  const f = fixture(true);
  const result = verifyPreparedGatewayTrustDbHost(f.run, f.record);
  assert.equal(result.status, "GATEWAY_TRUST_PREPARED_HOST_VERIFIED");
  assert.equal(result.preparedHostVerified, true);
  assert.equal(result.resourcesAbsent, false);
  assert.match(result.hostFingerprint, /^[0-9a-f]{64}$/u);
  assert.deepEqual(verifyPreparedGatewayTrustDbHost(f.run, f.record), result);
  f.network.options = { "com.docker.network.driver.mtu": "1500" };
  assert.notEqual(
    verifyPreparedGatewayTrustDbHost(f.run, f.record).hostFingerprint,
    result.hostFingerprint,
  );
  assertNoAdmission(result);
  assert.ok(!JSON.stringify(result).includes(mountpoint));
});

void test("缺少真实创建记录或容器身份漂移拒绝", () => {
  const f = fixture(true);
  for (const record of [
    {},
    { ...f.record, containerId: "abcd" },
    { ...f.record, imageId: "unknown" },
    { ...f.record, volumeCreatedAt: "invalid" },
  ]) {
    assert.throws(() => verifyPreparedGatewayTrustDbHost(f.run, record), /缺少实际创建资源身份/u);
  }
  assert.equal(f.calls.length, 0);
  f.container.project = "unknown";
  assert.throws(() => verifyPreparedGatewayTrustDbHost(f.run, f.record), /容器身份或状态不一致/u);
});

void test("端口发布、共享网络、宿主权限和未知网络选项均拒绝", () => {
  const cases = [
    {
      change: (f) => {
        f.container.ports = { "5432/tcp": [{ HostPort: "15432" }] };
      },
    },
    {
      change: (f) => {
        f.container.bindings = { "5432/tcp": [] };
      },
    },
    {
      change: (f) => {
        f.container.privileged = true;
      },
    },
    {
      change: (f) => {
        f.container.capAdd = ["SYS_ADMIN"];
      },
    },
    {
      change: (f) => {
        f.network.internal = false;
      },
    },
    {
      change: (f) => {
        f.network.members["c".repeat(64)] = {};
      },
    },
    {
      change: (f) => {
        f.container.networks.bridge = {};
      },
    },
    {
      change: (f) => {
        f.network.options = { "com.docker.network.bridge.gateway_mode_ipv4": "nat-unprotected" };
      },
    },
  ];
  for (const { change } of cases) {
    const f = fixture(true);
    change(f);
    assert.throws(
      () => verifyPreparedGatewayTrustDbHost(f.run, f.record),
      /网络、端口或运行隔离不一致/u,
    );
  }
  const f = fixture(true);
  f.network.options = {
    "com.docker.network.driver.mtu": "1500",
    "com.docker.network.bridge.host_binding_ipv4": "127.0.0.1",
  };
  assert.equal(verifyPreparedGatewayTrustDbHost(f.run, f.record).preparedHostVerified, true);
});

void test("数据卷时间、额外挂载、本地卷路径或其他容器引用漂移均拒绝", () => {
  for (const change of [
    (f) => {
      f.volume.createdAt = "2026-12-08T00:00:00Z";
    },
    (f) => {
      f.container.mounts.push({ Type: "bind" });
    },
    (f) => {
      f.container.mounts[0].Source = "/other";
    },
    (f) => {
      f.volume.options = { device: "/other" };
    },
  ]) {
    const f = fixture(true);
    change(f);
    assert.throws(
      () => verifyPreparedGatewayTrustDbHost(f.run, f.record),
      /数据卷身份或独占挂载不一致/u,
    );
  }
  const f = fixture(true);
  f.state.override = (args) =>
    args.at(-1) === "volume=" + target.volume
      ? { status: 0, stdout: containerId + "\n" + "c".repeat(64) }
      : undefined;
  assert.throws(
    () => verifyPreparedGatewayTrustDbHost(f.run, f.record),
    /数据卷身份或独占挂载不一致/u,
  );
});

void test("第二次目录读取检测已创建目标的挂载元数据漂移", () => {
  const f = fixture(true);
  let reads = 0;
  f.state.override = (args) => {
    if (args[0] === "network" && args[1] === "inspect" && ++reads === 2)
      return {
        status: 0,
        stdout: JSON.stringify({
          ...f.network,
          options: { "com.docker.network.driver.mtu": "1500" },
        }),
      };
  };
  assert.throws(() => verifyPreparedGatewayTrustDbHost(f.run, f.record), /两次核验之间变化/u);
});

void test("真实子进程拒绝额外参数且不进入 Docker", () => {
  const script = fileURLToPath(new URL("./gateway-trust-db-host.mjs", import.meta.url));
  for (const args of [
    ["--create"],
    ["--diagnose-retained-lab", "其他参数"],
    ["--plan-retained-stop", "其他参数"],
    ["--stop-retained-lab"],
    ["--stop-retained-lab", "--confirm-stop-retained-lab"],
    ["--stop-retained-lab", "--confirm-stop-retained-lab", "其他参数"],
    ["--stop-retained-lab", "--confirm-stop-retained-lab", "a".repeat(64), "其他参数"],
    ["--plan-retained-retirement", "其他参数"],
    ["--retire-retained-lab"],
    ["--retire-retained-lab", "--confirm-delete-disposable-retained-lab"],
    ["--retire-retained-lab", "--confirm-delete-disposable-retained-lab", "其他参数"],
    [
      "--retire-retained-lab",
      "--confirm-delete-disposable-retained-lab",
      "a".repeat(64),
      "其他参数",
    ],
    ["--cleanup-stopped-lab"],
    ["--cleanup-stopped-lab", "--confirm-delete-disposable-stopped-lab", "其他参数"],
    ["--confirm-delete-disposable-stopped-lab"],
  ]) {
    const result = spawnSync(process.execPath, [script, ...args], { encoding: "utf8" });
    assert.equal(result.status, 1);
    assert.equal(result.stdout, "");
    assert.equal(result.stderr.trim(), "可信采集宿主只读入口不接受额外参数");
  }
});

void test("事务连接装配拒绝操作者自报的容器或集群身份，即使宿主目录形状正确", async () => {
  const f = fixture(true);
  let starts = 0;
  const runner = {
    run: (args) => f.run(args),
    startPiped: () => {
      starts += 1;
      throw new Error("模拟敏感连接错误");
    },
    composeVersion: "5.8.1",
    engineVersion: "29.10.1",
  };
  const record = { ...f.record, systemIdentifier: "7654321098765432101" };
  for (const value of [
    null,
    {},
    { ...record, containerId: "unknown" },
    record,
    Object.freeze({ ...record }),
  ]) {
    await assert.rejects(
      verifyPreparedGatewayTrustDbReadBoundaries(runner, value),
      /连接前实际集群及宿主核验失败/u,
    );
  }
  assert.equal(starts, 0);
  assert.equal(f.calls.length, 0);
});

void test("事务连接装配不接受仅有运行指纹或声称认证完成的记录", async () => {
  const f = fixture(true);
  const runner = {
    run: (args) => f.run(args),
    startPiped: () => {
      throw new Error("禁止打开连接");
    },
    composeVersion: "5.8.1",
    engineVersion: "29.10.1",
  };
  await assert.rejects(
    verifyPreparedGatewayTrustDbReadBoundaries(
      runner,
      Object.freeze({
        ...f.record,
        systemIdentifier: "7654321098765432101",
        hostFingerprint: "a".repeat(64),
        ownerScramVerified: true,
        initialClusterCatalogChecked: true,
        checkedEmptyCategories: 23,
      }),
    ),
    /连接前实际集群及宿主核验失败/u,
  );
  assert.equal(f.calls.length, 0);
});

void test("宿主运行态核验接受固定索引与实际平台描述符绑定，拒绝描述符漂移", () => {
  const f = fixture(true);
  const descriptor = {
    digest: target.manifestDigest,
    size: 3251,
    mediaType: "application/vnd.oci.image.manifest.v1+json",
  };
  f.record.imageId = target.manifestDigest;
  f.image.id = target.manifestDigest;
  f.image.descriptor = descriptor;
  f.container.image = target.indexDigest;
  f.container.imageManifestDescriptor = { ...descriptor };
  const report = verifyPreparedGatewayTrustDbHost(f.run, f.record);
  assert.equal(report.preparedHostVerified, true);
  assert.equal(report.imageId, target.manifestDigest);
  assertNoAdmission(report);
  f.container.imageManifestDescriptor = null;
  assert.throws(() => verifyPreparedGatewayTrustDbHost(f.run, f.record), /容器身份或状态不一致/u);
  f.container.imageManifestDescriptor = { ...descriptor, size: 3252 };
  assert.throws(() => verifyPreparedGatewayTrustDbHost(f.run, f.record), /容器身份或状态不一致/u);
});

void test("保留集群正式宿主接线拒绝伪造登记且不调用任何执行端口", async () => {
  let opens = 0;
  let reads = 0;
  const run = () => {
    reads++;
    return { status: 0, stdout: "" };
  };
  const registry = createGatewayTrustRetainedClusterHostCandidate(async () => {
    opens++;
    throw new Error("不应打开离线连接替身");
  });
  await assert.rejects(registry.register(run, {}), /宿主消费失败/u);
  await assert.rejects(registry.register(run, {}), /已使用/u);
  assert.equal(opens, 0);
  assert.equal(reads, 0);
});

void test("保留凭据元数据宿主接线拒绝伪造登记且不执行观察", () => {
  let reads = 0;
  let observations = 0;
  const run = () => {
    reads++;
    return { status: 0, stdout: "" };
  };
  const readFixture = () => {
    observations++;
    throw new Error("不应执行离线观察替身");
  };
  assert.throws(
    () => verifyGatewayTrustRetainedCredentialHostCandidate(run, {}, readFixture),
    /宿主消费失败/u,
  );
  assert.equal(reads, 0);
  assert.equal(observations, 0);
});
