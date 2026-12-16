import assert from "node:assert/strict";
import test from "node:test";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { listGatewayTrustInitialStatements } from "./gateway-trust-db-initial.mjs";
import {
  registerGatewayTrustDbInitial,
  verifyRegisteredGatewayTrustDbInitial,
  refreshGatewayTrustDbInitial,
} from "./gateway-trust-db-initial-session.mjs";
import { buildGatewayTrustPsqlArgs } from "./gateway-trust-db-psql.mjs";
import { emptyKeys } from "./prisma8-fresh-empty-preflight.mjs";
import {
  gatewayTrustDbTarget as target,
  reserveGatewayTrustDbResources,
  verifyGatewayTrustDbReservation,
  createStoppedGatewayTrustDbContainer,
  classifyGatewayTrustStoppedCreationFailure,
  diagnoseGatewayTrustDbStoppedLab,
  diagnoseGatewayTrustDbRetainedLab,
  planGatewayTrustDbRetainedStop,
  stopGatewayTrustDbRetainedLab,
  planGatewayTrustDbRetainedRetirement,
  removeGatewayTrustDbRetainedLab,
  removeGatewayTrustDbStoppedLab,
  verifyStoppedGatewayTrustDbContainer,
  startGatewayTrustDbContainer,
  verifyRunningGatewayTrustDbContainer,
  prepareGatewayTrustDbDualStoppedPlan,
  verifyGatewayTrustDbDualStoppedPlan,
  registerGatewayTrustDbDualStopped,
  verifyGatewayTrustDbDualStopped,
  requestGatewayTrustDbDualStoppedCreation,
  discardGatewayTrustDbDualStoppedPlan,
  discardGatewayTrustDbDualStopped,
  startGatewayTrustDbDualDatabase,
  classifyGatewayTrustDualDatabaseStartupFailure,
  verifyGatewayTrustDbDualDatabaseRunning,
  startGatewayTrustDbDualNativeProbe,
  runGatewayTrustDbDualLab,
  runGatewayTrustDbDualLabApproved,
  createGatewayTrustDualRetirementReader,
} from "./gateway-trust-db-host.mjs";
import { executeGatewayTrustDualRetirement } from "./gateway-trust-db-dual-retirement-runner.mjs";
import {
  gatewayTrustBootstrap,
  gatewayTrustBootstrapCommand,
} from "./gateway-trust-db-bootstrap.mjs";
import { reviewGatewayTrustNativeToolBuildOutput } from "./gateway-trust-db-native-tool.mjs";

const project = "com.docker.compose.project=" + target.project;
const prefix = "com.adui-studio.gateway-trust.creation=";
const networkId = "a".repeat(64);
const containerId = "c".repeat(64);
const createdAt = "2026-12-09T00:00:00Z";

const platformDescriptor = Object.freeze({
  digest: target.manifestDigest,
  size: 3251,
  mediaType: "application/vnd.oci.image.manifest.v1+json",
  platform: Object.freeze({ os: "linux", architecture: "amd64" }),
});

function fixture(indexBacked = false) {
  const calls = [];
  const state = {
    network: null,
    volume: null,
    container: null,
    creation: "",
    platform: "linux/amd64",
    occupied: false,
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
      assert.deepEqual(args.slice(4, -1), ["--platform", "linux/amd64"]);
      stdout = JSON.stringify({
        id: indexBacked ? target.manifestDigest : target.configDigest,
        os: "linux",
        arch: "amd64",
        descriptor: indexBacked ? platformDescriptor : null,
      });
    } else if (action === "ls") {
      const filter = args.at(-1);
      if (kind === "container")
        stdout = state.occupied
          ? "b".repeat(64)
          : state.container &&
              [
                "label=" + project,
                "name=" + target.container,
                "label=" + prefix + state.creation,
                "volume=" + target.volume,
              ].includes(filter)
            ? containerId
            : "";
      else {
        const item = state[kind];
        const id = kind === "network" ? networkId : target.volume;
        stdout =
          item &&
          ["label=" + project, "name=" + target[kind], "label=" + prefix + state.creation].includes(
            filter,
          )
            ? id
            : "";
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
        state.network = {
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
          members: {},
          project: target.project,
          creation,
        };
        stdout = networkId;
      } else if (kind === "volume") {
        assert.equal(state.volume, null);
        assert.equal(creation, state.creation);
        assert.equal(args.at(-1), target.volume);
        state.volume = {
          name: target.volume,
          createdAt,
          driver: "local",
          scope: "local",
          options: null,
          mountpoint: "/var/lib/docker/volumes/fixture/_data",
          project: target.project,
          creation,
        };
        stdout = target.volume;
      } else {
        assert.equal(kind, "container");
        assert.equal(creation, state.creation);
        assert.equal(state.container, null);
        assert.equal(args[args.indexOf("--pull") + 1], "never");
        assert.equal(args[args.indexOf("--platform") + 1], "linux/amd64");
        assert.equal(args.at(-gatewayTrustBootstrapCommand.length - 1), target.image);
        assert.ok(args.includes(networkId));
        assert.deepEqual(args.slice(-gatewayTrustBootstrapCommand.length), [
          ...gatewayTrustBootstrapCommand,
        ]);
        state.container = {
          id: containerId,
          name: "/" + target.container,
          image: indexBacked ? target.indexDigest : target.configDigest,
          imageManifestDescriptor: indexBacked ? structuredClone(platformDescriptor) : null,
          project: target.project,
          service: "postgres",
          creation,
          status: "created",
          running: false,
          paused: false,
          restarting: false,
          dead: false,
          restartCount: 0,
          startedAt: "0001-01-01T00:00:00Z",
          entrypoint: [gatewayTrustBootstrap.entrypoint],
          command: [...gatewayTrustBootstrapCommand],
          user: "0:0",
          openStdin: true,
          tty: false,
          restartPolicy: { Name: "no", MaximumRetryCount: 0 },
          securityOptions: ["no-new-privileges=true"],
          logConfig: { Type: "none", Config: {} },
          networkMode: networkId,
          networks: { [target.network]: { NetworkID: "" } },
          bindings: {},
          ports: null,
          publishAll: false,
          privileged: false,
          pidMode: "",
          ipcMode: "private",
          capAdd: null,
          devices: [],
          deviceRequests: null,
          binds: null,
          mounts: [
            {
              Type: "volume",
              Name: target.volume,
              Destination: target.dataTarget,
              Driver: "local",
              RW: true,
              Source: state.volume.mountpoint,
            },
          ],
          tmpfs: { [gatewayTrustBootstrap.secretDirectory]: gatewayTrustBootstrap.tmpfsOptions },
          mountConfigs: [
            {
              Type: "volume",
              Source: target.volume,
              Target: target.dataTarget,
              ReadOnly: false,
              VolumeOptions: { NoCopy: true },
            },
          ],
        };
        stdout = containerId;
      }
    } else if (action === "inspect") {
      assert.equal(args[2], "--format");
      assert.equal(
        args.at(-1),
        kind === "network" ? networkId : kind === "container" ? containerId : target.volume,
      );
      assert.ok(args[3].includes("creation"));
      if (kind === "container") assert.ok(args[3].includes(".ImageManifestDescriptor"));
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
  assert.ok(
    f.calls.every((args) => args[0] === "info" || ["ls", "inspect", "create"].includes(args[1])),
  );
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
    (f) => {
      f.state.alter = (args, value) =>
        args[1] === "create" ? { status: 1, stdout: "模拟秘密" } : value;
    },
    (f) => {
      f.state.alter = (args, value) => {
        if (args[0] === "network" && args[1] === "create") f.state.network.creation = "foreign";
        return value;
      };
    },
    (f) => {
      f.state.alter = (args, value) => {
        if (args[0] === "network" && args[1] === "create") f.state.network.internal = false;
        return value;
      };
    },
    (f) => {
      f.state.alter = (args, value) => {
        if (args[0] === "network" && args[1] === "create")
          f.state.network.members = { foreign: {} };
        return value;
      };
    },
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
    (f) => {
      f.state.volume.creation = "foreign";
    },
    (f) => {
      f.state.volume.options = { device: "/foreign" };
    },
    (f) => {
      f.state.volume.createdAt = "invalid";
    },
    (f) => {
      f.state.network.options = { "com.docker.network.driver.mtu": "1500" };
    },
    (f) => {
      f.state.occupied = true;
    },
  ]) {
    const f = fixture();
    f.state.alter = (args, value) => {
      if (args[0] === "volume" && args[1] === "create") change(f);
      return value;
    };
    assert.throws(() => reserveGatewayTrustDbResources(f.run), /新建资源双次核验/u);
    assert.deepEqual(writes(f), ["network", "volume"]);
    assert.ok(f.state.volume);
  }
});

void test("创建记录不能复制或换端口且后置资源漂移不得继续", () => {
  const f = fixture();
  const record = reserveGatewayTrustDbResources(f.run);
  assert.throws(
    () => verifyGatewayTrustDbReservation(f.run, { ...record }),
    /缺少本次资源创建记录/u,
  );
  assert.throws(
    () => verifyGatewayTrustDbReservation((...args) => f.run(...args), record),
    /缺少本次资源创建记录/u,
  );
  f.state.volume.createdAt = "2026-12-09T01:00:00Z";
  assert.throws(() => verifyGatewayTrustDbReservation(f.run, record), /新建卷身份或属性不一致/u);
  assert.deepEqual(writes(f), ["network", "volume"]);
});

void test("卷创建失败不重试不删除网络且固定诊断不回显外部秘密", () => {
  const f = fixture();
  f.state.alter = (args, value) =>
    args[0] === "volume" && args[1] === "create" ? { status: 1, stderr: "模拟秘密" } : value;
  assert.throws(() => reserveGatewayTrustDbResources(f.run), {
    message: "可信采集资源准备失败：固定卷创建；禁止重试或自动删除",
  });
  assert.deepEqual(writes(f), ["network", "volume"]);
  assert.ok(f.state.network);
});

void test("固定容器仅消费本次资源记录一次且停止态复核不启动数据库", () => {
  const f = fixture();
  const reservation = reserveGatewayTrustDbResources(f.run);
  assert.throws(
    () => createStoppedGatewayTrustDbContainer(f.run, { ...reservation }),
    /缺少本次资源创建记录/u,
  );
  assert.deepEqual(writes(f), ["network", "volume"]);
  const record = createStoppedGatewayTrustDbContainer(f.run, reservation);
  assert.equal(record.containerId, containerId);
  assert.match(record.stoppedFingerprint, /^[0-9a-f]{64}$/u);
  assert.ok(Object.isFrozen(record));
  verifyStoppedGatewayTrustDbContainer(f.run, record);
  assert.throws(
    () => verifyStoppedGatewayTrustDbContainer(f.run, { ...record }),
    /缺少本次停止态容器记录/u,
  );
  assert.throws(
    () => verifyStoppedGatewayTrustDbContainer((...args) => f.run(...args), record),
    /缺少本次停止态容器记录/u,
  );
  assert.throws(
    () => createStoppedGatewayTrustDbContainer(f.run, reservation),
    /缺少本次资源创建记录/u,
  );
  assert.deepEqual(writes(f), ["network", "volume", "container"]);
  assert.ok(
    f.calls.every((args) => args[0] === "info" || ["ls", "inspect", "create"].includes(args[1])),
  );
});

void test("容器创建返回失败或无效 ID 后保留现场并拒绝重试", () => {
  for (const value of [
    { status: 1, stderr: "模拟敏感错误" },
    { status: 0, stdout: "无效标识" },
  ]) {
    const f = fixture();
    const reservation = reserveGatewayTrustDbResources(f.run);
    f.state.alter = (args, result) =>
      args[0] === "container" && args[1] === "create" ? value : result;
    assert.throws(() => createStoppedGatewayTrustDbContainer(f.run, reservation), {
      message: "可信采集停止态容器准备失败：固定停止态容器创建；禁止重试或自动删除",
    });
    assert.throws(
      () => createStoppedGatewayTrustDbContainer(f.run, reservation),
      /缺少本次资源创建记录/u,
    );
    assert.deepEqual(writes(f), ["network", "volume", "container"]);
    assert.ok(f.state.container);
  }
});

void test("停止态容器拒绝任何启动、命令、身份、网络及挂载漂移", () => {
  for (const change of [
    (f) => {
      f.state.container.creation = "foreign";
    },
    (f) => {
      f.state.container.status = "running";
    },
    (f) => {
      f.state.container.startedAt = createdAt;
    },
    (f) => {
      f.state.container.command.push("unknown");
    },
    (f) => {
      f.state.container.entrypoint = ["/bin/sh"];
    },
    (f) => {
      f.state.container.tty = true;
    },
    (f) => {
      f.state.container.logConfig.Type = "json-file";
    },
    (f) => {
      f.state.container.securityOptions = [];
    },
    (f) => {
      f.state.container.ports = { "5432/tcp": [{ HostPort: "15432" }] };
    },
    (f) => {
      f.state.container.networkMode = "host";
    },
    (f) => {
      f.state.container.tmpfs = {};
    },
    (f) => {
      f.state.container.mountConfigs[0].VolumeOptions.NoCopy = false;
    },
    (f) => {
      f.state.container.mounts.push({ Type: "bind", Destination: "/foreign" });
    },
    (f) => {
      f.state.volume.createdAt = "2026-12-09T01:00:00Z";
    },
  ]) {
    const f = fixture();
    const reservation = reserveGatewayTrustDbResources(f.run);
    f.state.alter = (args, result) => {
      if (args[0] === "container" && args[1] === "create") change(f);
      return result;
    };
    assert.throws(
      () => createStoppedGatewayTrustDbContainer(f.run, reservation),
      /停止态容器双次核验/u,
    );
    assert.deepEqual(writes(f), ["network", "volume", "container"]);
    assert.throws(
      () => createStoppedGatewayTrustDbContainer(f.run, reservation),
      /缺少本次资源创建记录/u,
    );
  }
});

void test("停止态记录复核拒绝后续目录漂移且不删除资源", () => {
  const f = fixture();
  const record = createStoppedGatewayTrustDbContainer(f.run, reserveGatewayTrustDbResources(f.run));
  f.state.container.networks[target.network].NetworkID = networkId;
  assert.throws(() => verifyStoppedGatewayTrustDbContainer(f.run, record), /证据已漂移/u);
  assert.deepEqual(writes(f), ["network", "volume", "container"]);
});

// 本地子进程模拟固定引导交接；资源目录仍为替身，不连接 Docker 或数据库。
function startup(f) {
  /** @type {{calls: string[][], child: import("node:child_process").ChildProcessWithoutNullStreams | undefined, mutate: () => void, duringRead: () => void}} 本次模拟启动状态。 */
  const state = { calls: [], child: undefined, mutate: () => {}, duringRead: () => {} };
  const lease = {
    assertCurrent() {},
    async withPassword(role, consume) {
      const bytes = Buffer.from((role === "owner" ? "a" : "b").repeat(43));
      try {
        await consume(bytes);
        state.duringRead();
      } finally {
        bytes.fill(0);
      }
    },
  };
  const runner = {
    run: f.run,
    composeVersion: "5.8.1",
    engineVersion: "29.10.1",
    startPiped(args) {
      state.calls.push(args);
      assert.deepEqual(args, ["container", "start", "--attach", "--interactive", containerId]);
      Object.assign(f.state.container, { running: true, status: "running", startedAt: createdAt });
      f.state.container.networks[target.network].NetworkID = networkId;
      f.state.network.members = { [containerId]: { Name: target.container } };
      f.state.container.mounts.push({
        Type: "tmpfs",
        Destination: gatewayTrustBootstrap.secretDirectory,
        RW: true,
        Source: "",
      });
      state.mutate();
      state.child = spawn(
        process.execPath,
        [
          "-e",
          'process.stdin.resume(); process.stdin.on("end", () => { process.stdout.write("GATEWAY_TRUST_BOOTSTRAP_HANDOFF\\n"); setInterval(() => {}, 1000); });',
        ],
        { stdio: ["pipe", "pipe", "pipe"], shell: false, windowsHide: true },
      );
      return state.child;
    },
  };
  return { state, lease, runner };
}

void test("停止态记录仅允许同一端口启动一次，运行态交接不代表数据库准入", async () => {
  const f = fixture();
  const s = startup(f);
  const stopped = createStoppedGatewayTrustDbContainer(
    f.run,
    reserveGatewayTrustDbResources(f.run),
  );
  await assert.rejects(
    startGatewayTrustDbContainer(s.runner, { ...stopped }, s.lease),
    /缺少本次停止态容器记录/u,
  );
  await assert.rejects(
    startGatewayTrustDbContainer(
      { ...s.runner, run: (...args) => f.run(...args) },
      stopped,
      s.lease,
    ),
    /缺少本次停止态容器记录/u,
  );
  assert.deepEqual(s.state.calls, []);
  const record = await startGatewayTrustDbContainer(s.runner, stopped, s.lease);
  try {
    const report = verifyRunningGatewayTrustDbContainer(s.runner, record);
    assert.equal(report.runningHostVerified, true);
    assert.equal(report.bootstrapHandoff, true);
    for (const field of [
      "preparedHostVerified",
      "databaseAuthenticated",
      "databaseBackendsReclaimed",
      "databaseAdmissionPassed",
      "planAdmitted",
      "databaseWriteAdmitted",
      "productionAdmitted",
    ])
      assert.equal(report[field], false);
    assert.match(record.runningFingerprint, /^[a-f0-9]{64}$/u);
    assert.throws(
      () => verifyRunningGatewayTrustDbContainer(s.runner, { ...record }),
      /缺少本次运行态容器记录/u,
    );
    assert.throws(
      () => verifyRunningGatewayTrustDbContainer({ ...s.runner }, record),
      /缺少本次运行态容器记录/u,
    );
    assert.throws(
      () => verifyStoppedGatewayTrustDbContainer(f.run, stopped),
      /缺少本次停止态容器记录/u,
    );
    await assert.rejects(
      startGatewayTrustDbContainer(s.runner, stopped, s.lease),
      /缺少本次停止态容器记录/u,
    );
    assert.equal(s.state.calls.length, 1);
  } finally {
    await record.closeLocalAttachment();
  }
  assert.throws(
    () => verifyRunningGatewayTrustDbContainer(s.runner, record),
    /缺少本次运行态容器记录/u,
  );
  assert.ok(s.state.child);
  assert.notEqual(s.state.child.signalCode ?? s.state.child.exitCode, null);
});

void test("口令读取期间停止态漂移时拒绝启动，原记录永久消费", async () => {
  const f = fixture();
  const s = startup(f);
  const stopped = createStoppedGatewayTrustDbContainer(
    f.run,
    reserveGatewayTrustDbResources(f.run),
  );
  s.state.duringRead = () => {
    f.state.container.tmpfs = {};
  };
  await assert.rejects(
    startGatewayTrustDbContainer(s.runner, stopped, s.lease),
    /禁止重试或自动删除/u,
  );
  assert.deepEqual(s.state.calls, []);
  f.state.container.tmpfs = {
    [gatewayTrustBootstrap.secretDirectory]: gatewayTrustBootstrap.tmpfsOptions,
  };
  await assert.rejects(
    startGatewayTrustDbContainer(s.runner, stopped, s.lease),
    /缺少本次停止态容器记录/u,
  );
});

void test("交接后网络、固定挂载或启动策略漂移拒绝记录并回收本地附着", async () => {
  for (const change of [
    (f) => {
      f.state.container.tmpfs = {};
    },
    (f) => {
      f.state.container.mounts.push({ Type: "tmpfs", Destination: "/foreign", RW: true });
    },
    (f) => {
      f.state.container.mounts.push({ Type: "bind", Destination: "/foreign" });
    },
    (f) => {
      f.state.container.mountConfigs[0].VolumeOptions.NoCopy = false;
    },
    (f) => {
      f.state.container.networks[target.network].NetworkID = "";
    },
    (f) => {
      f.state.network.members = {};
    },
    (f) => {
      f.state.container.restartCount = 1;
    },
    (f) => {
      f.state.container.logConfig.Type = "json-file";
    },
    (f) => {
      f.state.container.command.push("unknown");
    },
  ]) {
    const f = fixture();
    const s = startup(f);
    const stopped = createStoppedGatewayTrustDbContainer(
      f.run,
      reserveGatewayTrustDbResources(f.run),
    );
    s.state.mutate = () => change(f);
    await assert.rejects(
      startGatewayTrustDbContainer(s.runner, stopped, s.lease),
      /禁止重试或自动删除/u,
    );
    assert.ok(s.state.child);
    assert.notEqual(s.state.child.signalCode ?? s.state.child.exitCode, null);
    assert.equal(s.state.calls.length, 1);
    await assert.rejects(
      startGatewayTrustDbContainer(s.runner, stopped, s.lease),
      /缺少本次停止态容器记录/u,
    );
  }
});

void test("运行态二次核验漂移后恢复目录也不能恢复原准入记录", async () => {
  const f = fixture();
  const s = startup(f);
  const stopped = createStoppedGatewayTrustDbContainer(
    f.run,
    reserveGatewayTrustDbResources(f.run),
  );
  const record = await startGatewayTrustDbContainer(s.runner, stopped, s.lease);
  try {
    f.state.container.startedAt = "2026-12-09T01:00:00Z";
    assert.throws(() => verifyRunningGatewayTrustDbContainer(s.runner, record), /证据已失效/u);
    f.state.container.startedAt = createdAt;
    assert.throws(
      () => verifyRunningGatewayTrustDbContainer(s.runner, record),
      /缺少本次运行态容器记录/u,
    );
  } finally {
    await record.closeLocalAttachment();
  }
});

// 实际 Node 管道中的合成 psql 对端，仅接受预期语句序列，不运行任何 SQL。
const initialPsqlFixture = String.raw`
const { createHash } = require("node:crypto");
const readline = require("node:readline");
const frames = JSON.parse(process.argv[1]);
let index = 0;
let lines = [];
const input = readline.createInterface({ input: process.stdin });
input.on("line", (line) => {
  if (line === "\\q") { process.exit(index === frames.length && !lines.length ? 0 : 2); }
  if (!line.startsWith("\\echo ")) { lines.push(line); return; }
  const [, token, phase] = line.split(" ");
  if (phase === "ready") {
    if (lines.length || index) process.exit(2);
    process.stdout.write(token + " ready\n");
    return;
  }
  const sql = lines.join("\n");
  lines = [];
  if (sql === "ROLLBACK;") index = frames.length - 1;
  const frame = frames[index++];
  if (!frame || frame.digest !== createHash("sha256").update(sql).digest("hex")) process.exit(2);
  if (frame.command === "SELECT") {
    process.stdout.write(JSON.stringify(frame.row) + "\n" + token + " 00000 1\n");
  } else process.stdout.write(frame.command + "\n" + token + " 00000 0\n");
});
`;

function installInitialProbe(s) {
  const start = s.runner.startPiped.bind(s.runner);
  /** @type {string[][]} 实际模拟连接命令。 */
  const calls = [];
  /** @type {import("node:child_process").ChildProcessWithoutNullStreams[]} 本次模拟 psql 子进程。 */
  const children = [];
  const state = {
    scram: true,
    systemIdentifier: "7654321098765432101",
    schemaMatched: true,
    empty: true,
    afterOpen: () => {},
  };
  s.runner.startPiped = (args) => {
    if (args[0] !== "exec") return start(args);
    calls.push(args);
    assert.deepEqual(args, buildGatewayTrustPsqlArgs(target, containerId, target.owner));
    const statements = listGatewayTrustInitialStatements();
    const selects = statements.filter((statement) => statement.command === "SELECT");
    const rows = [
      {
        database: target.database,
        role: target.owner,
        sessionRole: target.owner,
        version: "190000",
        systemIdentifier: state.systemIdentifier,
        backendPid: 101,
        scramAuthenticated: state.scram,
        loopback: true,
        readBoundaryMatched: true,
        serverSettingsMatched: true,
      },
      {
        initialRolesMatched: true,
        initialDatabasesMatched: true,
        initialLocaleMatched: true,
        initialSchemasMatched: state.schemaMatched,
        initialPublicAclMatched: true,
        noRoleSettings: true,
        noOtherClientSessions: true,
        noPreparedTransactions: true,
        noReplicationSlots: true,
      },
      { hbaFileMatched: true },
      Object.fromEntries(emptyKeys.map((key) => [key, key === "relations" && !state.empty])),
    ];
    const frames = [...statements.slice(0, -1), ...selects, ...statements.slice(-1)].map(
      (statement) => ({
        command: statement.command,
        digest: createHash("sha256")
          .update(
            statement.command === "SELECT"
              ? "SELECT pg_catalog.row_to_json(q)::text FROM (" + statement.sql + ") AS q;"
              : statement.sql + ";",
          )
          .digest("hex"),
        row: rows[selects.findIndex((entry) => entry.sql === statement.sql)],
      }),
    );
    state.afterOpen();
    const child = spawn(process.execPath, ["-e", initialPsqlFixture, JSON.stringify(frames)], {
      stdio: ["pipe", "pipe", "pipe"],
      shell: false,
      windowsHide: true,
    });
    children.push(child);
    return child;
  };
  return { calls, children, state };
}

void test("实际集群登记绑定原运行记录和固定安装身份，拒绝复制及重复登记", async () => {
  const f = fixture();
  const s = startup(f);
  const probe = installInitialProbe(s);
  const running = await startGatewayTrustDbContainer(
    s.runner,
    createStoppedGatewayTrustDbContainer(f.run, reserveGatewayTrustDbResources(f.run)),
    s.lease,
  );
  try {
    await assert.rejects(
      registerGatewayTrustDbInitial(s.runner, { ...running }),
      /缺少本次有效运行记录/u,
    );
    assert.equal(probe.calls.length, 0);
    const record = await registerGatewayTrustDbInitial(s.runner, running);
    assert.equal(record.ownerScramVerified, true);
    assert.equal(record.systemIdentifier, "7654321098765432101");
    assert.equal(record.databaseAdmissionPassed, false);
    assert.equal(record.databaseBackendsReclaimed, false);
    assert.deepEqual(verifyRegisteredGatewayTrustDbInitial(s.runner, record), {
      containerId,
      systemIdentifier: record.systemIdentifier,
      hostFingerprint: running.runningFingerprint,
    });
    assert.throws(
      () => verifyRegisteredGatewayTrustDbInitial(s.runner, { ...record }),
      /缺少实际集群记录/u,
    );
    assert.throws(
      () => verifyRegisteredGatewayTrustDbInitial({ ...s.runner }, record),
      /缺少实际集群记录/u,
    );
    await assert.rejects(registerGatewayTrustDbInitial(s.runner, running), /运行记录不可重复消费/u);
    assert.equal(probe.calls.length, 1);
    assert.equal(probe.children[0]?.exitCode, 0);
  } finally {
    await running.closeLocalAttachment();
  }
});

void test("安装身份认证证据异常时关闭本地传输并禁止再次登记", async () => {
  const f = fixture();
  const s = startup(f);
  const probe = installInitialProbe(s);
  probe.state.scram = false;
  const running = await startGatewayTrustDbContainer(
    s.runner,
    createStoppedGatewayTrustDbContainer(f.run, reserveGatewayTrustDbResources(f.run)),
    s.lease,
  );
  try {
    await assert.rejects(
      registerGatewayTrustDbInitial(s.runner, running),
      /安装身份连接或初始核验未完成/u,
    );
    assert.equal(probe.children[0]?.exitCode, 0);
    probe.state.scram = true;
    await assert.rejects(registerGatewayTrustDbInitial(s.runner, running), /运行记录不可重复消费/u);
    assert.equal(probe.calls.length, 1);
  } finally {
    await running.closeLocalAttachment();
  }
});

void test("安装身份核验后的宿主漂移不能登记集群", async () => {
  const f = fixture();
  const s = startup(f);
  const probe = installInitialProbe(s);
  probe.state.afterOpen = () => {
    f.state.container.startedAt = "2026-12-09T01:00:00Z";
  };
  const running = await startGatewayTrustDbContainer(
    s.runner,
    createStoppedGatewayTrustDbContainer(f.run, reserveGatewayTrustDbResources(f.run)),
    s.lease,
  );
  try {
    await assert.rejects(registerGatewayTrustDbInitial(s.runner, running), /连接后宿主核验未完成/u);
    assert.equal(probe.children[0]?.exitCode, 0);
    await assert.rejects(registerGatewayTrustDbInitial(s.runner, running), /运行记录不可重复消费/u);
    assert.equal(probe.calls.length, 1);
  } finally {
    await running.closeLocalAttachment();
  }
});

void test("实际集群记录在运行态漂移或关闭后永久失效", async () => {
  const f = fixture();
  const s = startup(f);
  installInitialProbe(s);
  const running = await startGatewayTrustDbContainer(
    s.runner,
    createStoppedGatewayTrustDbContainer(f.run, reserveGatewayTrustDbResources(f.run)),
    s.lease,
  );
  try {
    const record = await registerGatewayTrustDbInitial(s.runner, running);
    f.state.container.startedAt = "2026-12-09T01:00:00Z";
    assert.throws(
      () => verifyRegisteredGatewayTrustDbInitial(s.runner, record),
      /实际集群记录已失效/u,
    );
    f.state.container.startedAt = createdAt;
    assert.throws(
      () => verifyRegisteredGatewayTrustDbInitial(s.runner, record),
      /缺少实际集群记录/u,
    );
  } finally {
    await running.closeLocalAttachment();
  }
});

void test("原生预览阶段必须重新查询当前空库，同一登记的并行复核被拒绝", async () => {
  const f = fixture();
  const s = startup(f);
  const probe = installInitialProbe(s);
  const running = await startGatewayTrustDbContainer(
    s.runner,
    createStoppedGatewayTrustDbContainer(f.run, reserveGatewayTrustDbResources(f.run)),
    s.lease,
  );
  try {
    const record = await registerGatewayTrustDbInitial(s.runner, running);
    await assert.rejects(
      refreshGatewayTrustDbInitial(s.runner, { ...record }),
      /缺少实际集群记录/u,
    );
    const pending = refreshGatewayTrustDbInitial(s.runner, record);
    await assert.rejects(refreshGatewayTrustDbInitial(s.runner, record), /空库复核正在进行/u);
    const current = await pending;
    assert.equal(current.status, "GATEWAY_TRUST_INITIAL_DATABASE_RECHECKED");
    assert.equal(current.systemIdentifier, record.systemIdentifier);
    assert.equal(current.initialSchemasChecked, true);
    assert.equal(current.databaseAdmissionPassed, false);
    assert.equal(current.databaseBackendsReclaimed, false);
    assert.throws(
      () => verifyRegisteredGatewayTrustDbInitial(s.runner, current),
      /缺少实际集群记录/u,
    );
    assert.equal(probe.calls.length, 2);
    assert.equal(probe.children[1]?.exitCode, 0);
    await refreshGatewayTrustDbInitial(s.runner, record);
    assert.equal(probe.calls.length, 3);
  } finally {
    await running.closeLocalAttachment();
  }
});

void test("当前空库、初始 Schema 或实际集群变化永久废止原登记", async () => {
  for (const change of [
    (probe) => {
      probe.state.empty = false;
    },
    (probe) => {
      probe.state.schemaMatched = false;
    },
    (probe) => {
      probe.state.systemIdentifier = "7654321098765432102";
    },
  ]) {
    const f = fixture();
    const s = startup(f);
    const probe = installInitialProbe(s);
    const running = await startGatewayTrustDbContainer(
      s.runner,
      createStoppedGatewayTrustDbContainer(f.run, reserveGatewayTrustDbResources(f.run)),
      s.lease,
    );
    try {
      const record = await registerGatewayTrustDbInitial(s.runner, running);
      change(probe);
      await assert.rejects(
        refreshGatewayTrustDbInitial(s.runner, record),
        /本次空库连接或核验未完成|实际集群身份漂移/u,
      );
      assert.equal(probe.children[1]?.exitCode, 0);
      assert.throws(
        () => verifyRegisteredGatewayTrustDbInitial(s.runner, record),
        /缺少实际集群记录/u,
      );
      await assert.rejects(refreshGatewayTrustDbInitial(s.runner, record), /缺少实际集群记录/u);
      assert.equal(probe.calls.length, 2);
    } finally {
      await running.closeLocalAttachment();
    }
  }
});

const nativeId = "d".repeat(64);
const nativeName = "adui-scada-gateway-trust-native-tool";

function dualFixture() {
  const f = fixture();
  const encode = (value) => Buffer.from(JSON.stringify(value));
  const digest = (bytes) => "sha256:" + createHash("sha256").update(bytes).digest("hex");
  const descriptor = (mediaType, bytes) => ({
    mediaType,
    digest: digest(bytes),
    size: bytes.length,
  });
  const config = {
    os: "linux",
    architecture: "amd64",
    rootfs: { type: "layers", diff_ids: ["sha256:" + "1".repeat(64)] },
    config: {
      User: "10000:10000",
      WorkingDir: "/workspace",
      Entrypoint: ["/bin/false"],
      Cmd: null,
      Labels: { "org.adui.scada.scope": "gateway-trust-native-tool" },
      Env: [
        "PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin",
        "NODE_VERSION=24.18.0",
        "HOME=/tmp",
      ],
    },
  };
  const configRaw = encode(config);
  const manifest = {
    schemaVersion: 2,
    mediaType: "application/vnd.oci.image.manifest.v1+json",
    config: descriptor("application/vnd.oci.image.config.v1+json", configRaw),
    layers: [descriptor("application/vnd.oci.image.layer.v1.tar+gzip", Buffer.from("合成层"))],
  };
  const manifestRaw = encode(manifest);
  const targetDescriptor = descriptor(manifest.mediaType, manifestRaw);
  const imageInspect = {
    Id: targetDescriptor.digest,
    Descriptor: targetDescriptor,
    Os: "linux",
    Architecture: "amd64",
    RootFS: { Type: "layers", Layers: config.rootfs.diff_ids },
    Config: config.config,
  };
  const metadata = encode({
    "containerimage.digest": targetDescriptor.digest,
    "containerimage.descriptor": targetDescriptor,
    "containerimage.config.digest": digest(configRaw),
  });
  const image = reviewGatewayTrustNativeToolBuildOutput(
    metadata,
    manifestRaw,
    configRaw,
    encode(imageInspect),
  );
  const state = {
    /** @type {ReturnType<typeof makeTool>|null} 未来创建器的合成工具快照。 */
    tool: null,
    foreignName: false,
    foreignProject: false,
    toolVolume: false,
    changedImage: false,
    /** @type {(() => void) | null} 单次宿主复验重入探针。 */
    onRead: null,
  };
  const calls = [];
  const run = (args, show, timeout) => {
    calls.push(args);
    const hook = state.onRead;
    state.onRead = null;
    hook?.();
    assert.equal(show, false);
    assert.equal(timeout, 30000);
    const [kind, action] = args;
    const end = args.at(-1);
    if (kind === "image" && action === "inspect" && end === image.imageId) {
      return {
        status: 0,
        stdout: JSON.stringify(
          state.changedImage ? { ...imageInspect, RepoTags: ["changed:latest"] } : imageInspect,
        ),
      };
    }
    if (kind === "container" && action === "inspect" && end === nativeId)
      return { status: 0, stdout: JSON.stringify(state.tool) };
    if (kind === "container" && action === "ls") {
      if (end === "name=" + nativeName)
        return {
          status: 0,
          stdout: state.foreignName ? "f".repeat(64) : state.tool ? nativeId : "",
        };
      if (state.tool && ["label=" + project, "label=" + prefix + f.state.creation].includes(end)) {
        return {
          status: 0,
          stdout:
            nativeId + "\n" + containerId + (state.foreignProject ? "\n" + "f".repeat(64) : ""),
        };
      }
      if (state.tool && state.toolVolume && end === "volume=" + target.volume)
        return { status: 0, stdout: containerId + "\n" + nativeId };
    }
    return f.run(args, show, timeout);
  };
  const db = createStoppedGatewayTrustDbContainer(run, reserveGatewayTrustDbResources(run));
  const prepare = () => prepareGatewayTrustDbDualStoppedPlan(run, db, image);
  // 仅模拟未来独立授权创建器的结果，不执行任何真实 Docker 创建。
  function makeTool() {
    return {
      Id: nativeId,
      Name: "/" + nativeName,
      Image: image.imageId,
      RestartCount: 0,
      Path: "/usr/local/bin/node",
      Args: ["/workspace/native-entry.mjs"],
      Config: {
        ...structuredClone(config.config),
        Healthcheck: { Test: ["NONE"] },
        Entrypoint: ["/usr/local/bin/node"],
        Cmd: ["/workspace/native-entry.mjs"],
        OpenStdin: true,
        StdinOnce: true,
        Tty: false,
        AttachStdin: true,
        AttachStdout: true,
        AttachStderr: true,
        Labels: {
          ...config.config.Labels,
          "com.docker.compose.project": target.project,
          "com.docker.compose.service": "native-tool",
          "com.adui-studio.gateway-trust.creation": db.creationId,
        },
      },
      State: {
        Status: "created",
        Running: false,
        Paused: false,
        Restarting: false,
        Dead: false,
        OOMKilled: false,
        Error: "",
        ExitCode: 0,
        Pid: 0,
        StartedAt: "0001-01-01T00:00:00Z",
        FinishedAt: "0001-01-01T00:00:00Z",
      },
      HostConfig: {
        NetworkMode: "container:" + db.containerId,
        PublishAllPorts: false,
        ReadonlyRootfs: true,
        Privileged: false,
        PidMode: "",
        IpcMode: "private",
        UTSMode: "",
        UsernsMode: "",
        CapDrop: ["ALL"],
        SecurityOpt: ["no-new-privileges=true"],
        RestartPolicy: { Name: "no", MaximumRetryCount: 0 },
        AutoRemove: false,
        LogConfig: { Type: "none", Config: {} },
        CgroupnsMode: "private",
        Runtime: "runc",
        Memory: 268435456,
        MemorySwap: 268435456,
        NanoCpus: 1000000000,
        PidsLimit: 64,
        ShmSize: 16777216,
        Tmpfs: { "/tmp": "rw,noexec,nosuid,nodev,size=67108864,mode=0700,uid=10000,gid=10000" },
      },
      NetworkSettings: { Networks: {}, Ports: {} },
      Mounts: [],
    };
  }
  const materialize = () => {
    const tool = makeTool();
    state.tool = tool;
    return tool;
  };
  const mutationCount = () =>
    calls.filter((args) => !["ls", "inspect"].includes(args[1]) && args[0] !== "info").length;
  return { f, state, calls, run, db, image, prepare, materialize, mutationCount };
}

void test("同进程双容器候选只读准备并消费单库停止态记录", () => {
  const d = dualFixture();
  const before = d.mutationCount();
  const plan = d.prepare();
  assert.ok(Object.isFrozen(plan) && Object.isFrozen(plan.createArgs));
  assert.equal(plan.databaseId, containerId);
  assert.equal(plan.imageId, d.image.imageId);
  assert.equal(plan.startupAdmitted, false);
  verifyGatewayTrustDbDualStoppedPlan(d.run, plan);
  assert.throws(
    () => verifyGatewayTrustDbDualStoppedPlan(d.run, { ...plan }),
    /缺少本次双容器候选/u,
  );
  assert.throws(
    () => verifyGatewayTrustDbDualStoppedPlan((...args) => d.run(...args), plan),
    /缺少本次双容器候选/u,
  );
  assert.throws(() => verifyStoppedGatewayTrustDbContainer(d.run, d.db), /缺少本次停止态容器记录/u);
  assert.throws(d.prepare, /缺少本次停止态容器记录/u);
  assert.equal(d.mutationCount(), before);
});

void test("同名工具或原本机镜像漂移拒绝候选且不得回退单库入口", () => {
  for (const field of /** @type {const} 候选准备拒绝场景。 */ (["foreignName", "changedImage"])) {
    const d = dualFixture();
    d.state[field] = true;
    const before = d.mutationCount();
    assert.throws(d.prepare, /双容器候选准备失败/u);
    assert.throws(
      () => verifyStoppedGatewayTrustDbContainer(d.run, d.db),
      /缺少本次停止态容器记录/u,
    );
    assert.equal(d.mutationCount(), before);
  }
  const d = dualFixture();
  const plan = d.prepare();
  const before = d.mutationCount();
  d.state.changedImage = true;
  assert.throws(() => verifyGatewayTrustDbDualStoppedPlan(d.run, plan), /候选证据已漂移/u);
  d.state.changedImage = false;
  assert.throws(() => verifyGatewayTrustDbDualStoppedPlan(d.run, plan), /缺少本次双容器候选/u);
  assert.equal(d.mutationCount(), before);
});

void test("双容器登记绑定实际两角色及独占卷，保持所有操作准入拒绝", () => {
  const d = dualFixture();
  const plan = d.prepare();
  const before = d.mutationCount();
  d.materialize();
  const record = registerGatewayTrustDbDualStopped(d.run, plan, nativeId);
  assert.equal(record.status, "GATEWAY_TRUST_DUAL_STOPPED_SNAPSHOT_MATCHED");
  assert.equal(record.stoppedHostSnapshotMatched, true);
  assert.equal(record.toolCreationVerified, false);
  assert.equal(record.startupAdmitted, false);
  assert.equal(Object.getOwnPropertyDescriptor(record, "databaseAdmissionPassed")?.value, false);
  assert.equal(
    Object.getOwnPropertyDescriptor(record, "actualToolIsolationVerified")?.value,
    false,
  );
  assert.equal(Object.getOwnPropertyDescriptor(record, "runtimeIsolationVerified")?.value, false);
  assert.equal(verifyGatewayTrustDbDualStopped(d.run, record), record);
  assert.throws(
    () => verifyGatewayTrustDbDualStopped(d.run, { ...record }),
    /缺少本次双容器停止态记录/u,
  );
  assert.throws(
    () => registerGatewayTrustDbDualStopped(d.run, plan, nativeId),
    /缺少本次双容器候选/u,
  );
  assert.equal(d.mutationCount(), before);
});

void test("双容器额外资源、数据卷复用或工具隔离漂移拒绝且候选永久消费", () => {
  for (const mode of ["foreignProject", "toolVolume", "network", "memory", "started", "image"]) {
    const d = dualFixture();
    const plan = d.prepare();
    const tool = d.materialize();
    if (mode === "foreignProject" || mode === "toolVolume") d.state[mode] = true;
    else if (mode === "network") tool.HostConfig.NetworkMode = "host";
    else if (mode === "memory") tool.HostConfig.MemorySwap = -1;
    else if (mode === "started") tool.State.StartedAt = "2026-12-11T00:00:00Z";
    else d.state.changedImage = true;
    const before = d.mutationCount();
    assert.throws(
      () => registerGatewayTrustDbDualStopped(d.run, plan, nativeId),
      /双容器停止态登记失败/u,
    );
    assert.throws(
      () => registerGatewayTrustDbDualStopped(d.run, plan, nativeId),
      /缺少本次双容器候选/u,
    );
    assert.equal(d.mutationCount(), before);
  }
});

void test("已登记双容器后置数据库或工具变化永久废止记录且不执行删除", () => {
  for (const mode of ["数据库卷", "工具权限"]) {
    const d = dualFixture();
    const plan = d.prepare();
    const tool = d.materialize();
    const record = registerGatewayTrustDbDualStopped(d.run, plan, nativeId);
    if (mode === "数据库卷") d.f.state.volume.createdAt = "2026-12-11T01:00:00Z";
    else tool.HostConfig.Privileged = true;
    const before = d.mutationCount();
    assert.throws(() => verifyGatewayTrustDbDualStopped(d.run, record), /停止态记录已失效/u);
    assert.throws(
      () => verifyGatewayTrustDbDualStopped(d.run, record),
      /缺少本次双容器停止态记录/u,
    );
    assert.equal(d.mutationCount(), before);
  }
});

void test("双容器候选复验期间拒绝重入消费，成功后仍可只读复验", () => {
  const d = dualFixture();
  const plan = d.prepare();
  const before = d.mutationCount();
  d.state.onRead = () => {
    assert.throws(() => verifyGatewayTrustDbDualStoppedPlan(d.run, plan), /缺少本次双容器候选/u);
    assert.throws(
      () => registerGatewayTrustDbDualStopped(d.run, plan, nativeId),
      /缺少本次双容器候选/u,
    );
    assert.throws(
      () => requestGatewayTrustDbDualStoppedCreation(d.run, plan),
      /缺少本次双容器候选/u,
    );
    assert.throws(() => discardGatewayTrustDbDualStoppedPlan(d.run, plan), /缺少本次双容器候选/u);
  };
  verifyGatewayTrustDbDualStoppedPlan(d.run, plan);
  verifyGatewayTrustDbDualStoppedPlan(d.run, plan);
  assert.equal(d.state.onRead, null);
  assert.equal(d.mutationCount(), before);
});

void test("双容器创建请求缺少风险审批时只读拒绝并永久消费候选", () => {
  const d = dualFixture();
  const plan = d.prepare();
  const before = d.mutationCount();
  const calls = d.calls.length;
  assert.throws(
    () => requestGatewayTrustDbDualStoppedCreation(d.run, { ...plan }),
    /缺少本次双容器候选/u,
  );
  assert.throws(
    () => requestGatewayTrustDbDualStoppedCreation((...args) => d.run(...args), plan),
    /缺少本次双容器候选/u,
  );
  assert.equal(d.calls.length, calls);
  assert.throws(
    () => requestGatewayTrustDbDualStoppedCreation(d.run, plan),
    /风险与操作授权尚未获批准/u,
  );
  assert.ok(d.calls.length > calls);
  assert.throws(() => requestGatewayTrustDbDualStoppedCreation(d.run, plan), /缺少本次双容器候选/u);
  assert.throws(() => verifyGatewayTrustDbDualStoppedPlan(d.run, plan), /缺少本次双容器候选/u);
  assert.throws(
    () => registerGatewayTrustDbDualStopped(d.run, plan, nativeId),
    /缺少本次双容器候选/u,
  );
  assert.throws(() => verifyStoppedGatewayTrustDbContainer(d.run, d.db), /缺少本次停止态容器记录/u);
  assert.equal(d.mutationCount(), before);
  assert.equal(d.state.tool, null);
});

void test("双容器创建前漂移永久失效，拒绝后不自动接管或删除", () => {
  const d = dualFixture();
  const plan = d.prepare();
  const before = d.mutationCount();
  d.state.changedImage = true;
  assert.throws(() => requestGatewayTrustDbDualStoppedCreation(d.run, plan), /创建前证据已漂移/u);
  d.state.changedImage = false;
  assert.throws(() => requestGatewayTrustDbDualStoppedCreation(d.run, plan), /缺少本次双容器候选/u);
  assert.throws(
    () => registerGatewayTrustDbDualStopped(d.run, plan, nativeId),
    /缺少本次双容器候选/u,
  );
  assert.equal(d.mutationCount(), before);
});

void test("主动撤销双容器候选不访问宿主且不可回退或再次消费", () => {
  const d = dualFixture();
  const plan = d.prepare();
  const calls = d.calls.length;
  assert.throws(
    () => discardGatewayTrustDbDualStoppedPlan(d.run, { ...plan }),
    /缺少本次双容器候选/u,
  );
  assert.throws(
    () => discardGatewayTrustDbDualStoppedPlan((...args) => d.run(...args), plan),
    /缺少本次双容器候选/u,
  );
  discardGatewayTrustDbDualStoppedPlan(d.run, plan);
  assert.throws(() => discardGatewayTrustDbDualStoppedPlan(d.run, plan), /缺少本次双容器候选/u);
  assert.throws(() => requestGatewayTrustDbDualStoppedCreation(d.run, plan), /缺少本次双容器候选/u);
  assert.throws(
    () => registerGatewayTrustDbDualStopped(d.run, plan, nativeId),
    /缺少本次双容器候选/u,
  );
  assert.throws(() => verifyGatewayTrustDbDualStoppedPlan(d.run, plan), /缺少本次双容器候选/u);
  assert.throws(() => verifyStoppedGatewayTrustDbContainer(d.run, d.db), /缺少本次停止态容器记录/u);
  assert.equal(d.calls.length, calls);
});

void test("双容器停止态记录复验期间拒绝重入与撤销，成功后仍保持原对象", () => {
  const d = dualFixture();
  const plan = d.prepare();
  d.materialize();
  const record = registerGatewayTrustDbDualStopped(d.run, plan, nativeId);
  const before = d.mutationCount();
  d.state.onRead = () => {
    assert.throws(
      () => verifyGatewayTrustDbDualStopped(d.run, record),
      /缺少本次双容器停止态记录/u,
    );
    assert.throws(
      () => discardGatewayTrustDbDualStopped(d.run, record),
      /缺少本次双容器停止态记录/u,
    );
  };
  assert.equal(verifyGatewayTrustDbDualStopped(d.run, record), record);
  assert.equal(verifyGatewayTrustDbDualStopped(d.run, record), record);
  assert.equal(d.state.onRead, null);
  assert.equal(d.mutationCount(), before);
});

void test("主动撤销双容器停止态记录仅结束本地登记并保留资源现场", () => {
  const d = dualFixture();
  const plan = d.prepare();
  const tool = d.materialize();
  const record = registerGatewayTrustDbDualStopped(d.run, plan, nativeId);
  const calls = d.calls.length;
  assert.throws(
    () => discardGatewayTrustDbDualStopped(d.run, { ...record }),
    /缺少本次双容器停止态记录/u,
  );
  assert.throws(
    () => discardGatewayTrustDbDualStopped((...args) => d.run(...args), record),
    /缺少本次双容器停止态记录/u,
  );
  discardGatewayTrustDbDualStopped(d.run, record);
  assert.throws(() => discardGatewayTrustDbDualStopped(d.run, record), /缺少本次双容器停止态记录/u);
  assert.throws(() => verifyGatewayTrustDbDualStopped(d.run, record), /缺少本次双容器停止态记录/u);
  assert.equal(d.state.tool, tool);
  assert.equal(d.calls.length, calls);
});

void test("外部附加审批参数不能替换固定宿主审批或进入创建步骤", () => {
  const d = dualFixture();
  const plan = d.prepare();
  const before = d.mutationCount();
  let invoked = false;
  const externalApproval = {
    toolImageApproved: true,
    startupAdmitted: true,
    assertApproved: () => {
      invoked = true;
    },
    createStopped: () => {
      invoked = true;
      return nativeId;
    },
  };
  assert.throws(
    () =>
      Reflect.apply(requestGatewayTrustDbDualStoppedCreation, undefined, [
        d.run,
        plan,
        externalApproval,
      ]),
    /风险与操作授权尚未获批准/u,
  );
  assert.equal(invoked, false);
  assert.equal(d.state.tool, null);
  assert.equal(d.mutationCount(), before);
  assert.throws(
    () => registerGatewayTrustDbDualStopped(d.run, plan, nativeId),
    /缺少本次双容器候选/u,
  );
});

void test("只读双容器登记不能启动数据库、读取凭据或恢复旧记录", async () => {
  const d = dualFixture();
  const plan = d.prepare();
  d.materialize();
  const record = registerGatewayTrustDbDualStopped(d.run, plan, nativeId);
  const calls = d.calls.length;
  const runner = {
    run: d.run,
    startPiped: () => {
      throw new Error("不应启动容器");
    },
  };
  const lease = {
    assertCurrent: () => {
      throw new Error("不应读取租约");
    },
    withPassword: async () => {
      throw new Error("不应读取口令");
    },
  };
  await assert.rejects(
    () =>
      Reflect.apply(startGatewayTrustDbDualDatabase, undefined, [
        runner,
        { ...record, toolCreationVerified: true },
        lease,
      ]),
    /缺少本次双容器停止态记录/u,
  );
  await assert.rejects(
    () =>
      Reflect.apply(startGatewayTrustDbDualDatabase, undefined, [
        { ...runner, run: d.run.bind(undefined) },
        record,
        lease,
      ]),
    /缺少本次双容器停止态记录/u,
  );
  await assert.rejects(
    () => Reflect.apply(startGatewayTrustDbDualDatabase, undefined, [runner, record, lease]),
    (error) => {
      assert.ok(error instanceof Error);
      assert.match(error.message, /工具创建来源核验/u);
      assert.deepEqual(classifyGatewayTrustDualDatabaseStartupFailure(error), {
        stage: "工具创建来源核验",
        attachmentReclaimFailed: false,
      });
      assert.equal(
        classifyGatewayTrustDualDatabaseStartupFailure(new Error(error.message)),
        undefined,
      );
      return true;
    },
  );
  await assert.rejects(
    () => Reflect.apply(startGatewayTrustDbDualDatabase, undefined, [runner, record, lease]),
    /缺少本次双容器停止态记录/u,
  );
  assert.throws(() => verifyGatewayTrustDbDualStopped(d.run, record), /缺少本次双容器停止态记录/u);
  assert.throws(() => verifyStoppedGatewayTrustDbContainer(d.run, d.db), /缺少本次停止态容器记录/u);
  assert.equal(d.calls.length, calls);
});

void test("数据库交接态核验不接受外部构造或停止态记录", () => {
  const d = dualFixture();
  const plan = d.prepare();
  d.materialize();
  const record = registerGatewayTrustDbDualStopped(d.run, plan, nativeId);
  const calls = d.calls.length;
  const runner = {
    run: d.run,
    startPiped: () => {
      throw new Error("不应启动容器");
    },
  };
  assert.throws(
    () => Reflect.apply(verifyGatewayTrustDbDualDatabaseRunning, undefined, [runner, record]),
    /缺少本次双容器数据库交接记录/u,
  );
  assert.throws(
    () =>
      Reflect.apply(verifyGatewayTrustDbDualDatabaseRunning, undefined, [
        runner,
        { ...record, bootstrapHandoff: true },
      ]),
    /缺少本次双容器数据库交接记录/u,
  );
  assert.equal(d.calls.length, calls);
  assert.equal(verifyGatewayTrustDbDualStopped(d.run, record), record);
});

void test("固定工具探针拒绝外部记录和附加审批参数，不进入任何宿主端口", async () => {
  const d = dualFixture();
  const plan = d.prepare();
  d.materialize();
  const record = registerGatewayTrustDbDualStopped(d.run, plan, nativeId);
  const calls = d.calls.length;
  let invoked = false;
  const runner = {
    run: d.run,
    startPiped: () => {
      invoked = true;
      throw new Error("不应启动容器");
    },
  };
  const approval = {
    assertApproved: () => {
      invoked = true;
    },
    startupAdmitted: true,
  };
  await assert.rejects(
    () => Reflect.apply(startGatewayTrustDbDualNativeProbe, undefined, [runner, record, approval]),
    /缺少本次双容器数据库交接记录/u,
  );
  await assert.rejects(
    () =>
      Reflect.apply(startGatewayTrustDbDualNativeProbe, undefined, [
        runner,
        { ...record, bootstrapHandoff: true, toolCreationVerified: true },
        approval,
      ]),
    /缺少本次双容器数据库交接记录/u,
  );
  assert.equal(invoked, false);
  assert.equal(d.calls.length, calls);
  assert.equal(verifyGatewayTrustDbDualStopped(d.run, record), record);
});

/** @param {ReturnType<typeof diagnoseGatewayTrustDbStoppedLab>} report 只读现场报告。 */
function assertStoppedDiagnosticOnly(report) {
  assert.equal(report.status, "GATEWAY_TRUST_STOPPED_LAB_DIAGNOSTIC");
  assert.equal(report.diagnosticOnly, true);
  assert.equal(report.preparedHostVerified, false);
  assert.equal(report.startupAdmitted, false);
  assert.equal(report.recordRecreated, false);
  assert.equal(report.reusableSession, false);
  assert.equal(report.resourcesCreated, false);
  assert.equal(report.resourcesRemoved, false);
  assert.equal(report.databaseAccessed, false);
  assert.equal(report.databaseWritten, false);
  assert.equal(report.databaseAdmissionPassed, false);
  assert.equal(report.planAdmitted, false);
  assert.equal(report.databaseWriteAdmitted, false);
  assert.equal(report.productionAdmitted, false);
  assert.doesNotMatch(JSON.stringify(report), /模拟秘密/u);
}

void test("失败现场无目标容器时仅报告创建结果未知，不重新创建", () => {
  const f = fixture();
  reserveGatewayTrustDbResources(f.run);
  const previous = f.calls.length;
  const report = diagnoseGatewayTrustDbStoppedLab(f.run);
  assertStoppedDiagnosticOnly(report);
  assert.equal(report.outcome, "CONTAINER_ABSENT");
  assert.equal(report.rejectedCheck, "CREATE_RESULT_UNKNOWN");
  assert.equal(report.namedNetworks, 1);
  assert.equal(report.namedVolumes, 1);
  assert.equal(report.namedContainers, 0);
  assert.ok(
    f.calls
      .slice(previous)
      .every((args) => args[0] === "info" || ["ls", "inspect"].includes(args[1])),
  );
  assert.deepEqual(writes(f), ["network", "volume"]);
});

void test("停止态目录全部匹配也仅是观察，绝不恢复同进程登记", () => {
  const f = fixture();
  const stopped = createStoppedGatewayTrustDbContainer(
    f.run,
    reserveGatewayTrustDbResources(f.run),
  );
  const previous = f.calls.length;
  const report = diagnoseGatewayTrustDbStoppedLab(f.run);
  assertStoppedDiagnosticOnly(report);
  assert.equal(report.outcome, "METADATA_MATCH_ONLY");
  assert.equal(report.rejectedCheck, "NONE");
  assert.equal(report.containerImageMatches, true);
  assert.equal(report.neverStarted, true);
  assert.ok(
    f.calls
      .slice(previous)
      .every((args) => args[0] === "info" || ["ls", "inspect"].includes(args[1])),
  );
  assert.throws(
    () => verifyStoppedGatewayTrustDbContainer(f.run, { ...stopped }),
    /缺少本次停止态容器记录/u,
  );
  verifyStoppedGatewayTrustDbContainer(f.run, stopped);
});

void test("停止态现场区分镜像摘要类别及容器实际平台描述符，不放宽原身份门禁", () => {
  const f = fixture();
  const stopped = createStoppedGatewayTrustDbContainer(
    f.run,
    reserveGatewayTrustDbResources(f.run),
  );
  f.state.container.image = target.manifestDigest;
  f.state.container.imageManifestDescriptor = structuredClone(platformDescriptor);
  const report = diagnoseGatewayTrustDbStoppedLab(f.run);
  assertStoppedDiagnosticOnly(report);
  assert.equal(report.outcome, "MISMATCH");
  assert.equal(report.rejectedCheck, "CONTAINER_IDENTITY_OR_STATE");
  assert.equal(report.localImageKind, "CONFIG_DIGEST");
  assert.equal(report.containerImageKind, "TARGET_DESCRIPTOR");
  assert.equal(report.containerManifestKind, "TARGET_DESCRIPTOR");
  assert.equal(report.containerImageMatches, false);
  assert.equal(report.containerImageIdentityVerified, false);
  assert.throws(
    () => verifyStoppedGatewayTrustDbContainer(f.run, stopped),
    /容器不是本次新建且从未启动的停止态/u,
  );
});

void test("固定索引引用与实际 AMD64 描述符匹配时允许停止态核验，现场仍不可接管", () => {
  for (const image of [target.indexDigest, target.manifestDigest]) {
    const f = fixture(true);
    const reservation = reserveGatewayTrustDbResources(f.run);
    f.state.alter = (args, result) => {
      if (args[0] === "container" && args[1] === "create") f.state.container.image = image;
      return result;
    };
    const stopped = createStoppedGatewayTrustDbContainer(f.run, reservation);
    assert.equal(stopped.imageId, target.manifestDigest);
    verifyStoppedGatewayTrustDbContainer(f.run, stopped);
    const report = diagnoseGatewayTrustDbStoppedLab(f.run);
    assertStoppedDiagnosticOnly(report);
    assert.equal(report.outcome, "METADATA_MATCH_ONLY");
    assert.equal(
      report.containerImageKind,
      image === target.indexDigest ? "INDEX_DIGEST" : "TARGET_DESCRIPTOR",
    );
    assert.equal(report.containerImageMatches, image === target.manifestDigest);
    assert.equal(report.containerImageIdentityVerified, true);
    assert.equal(report.containerManifestKind, "TARGET_DESCRIPTOR");
    assert.deepEqual(writes(f), ["network", "volume", "container"]);
    assert.throws(
      () => verifyStoppedGatewayTrustDbContainer(f.run, { ...stopped }),
      /缺少本次停止态容器记录/u,
    );
  }
});

void test("固定索引不能替代实际平台描述符，拒绝摘要、媒体类型、长度及平台异常", () => {
  for (const change of [
    { imageManifestDescriptor: null },
    { imageManifestDescriptor: { ...platformDescriptor, digest: target.indexDigest } },
    { imageManifestDescriptor: { ...platformDescriptor, digest: target.configDigest } },
    {
      imageManifestDescriptor: {
        ...platformDescriptor,
        mediaType: "application/vnd.oci.image.index.v1+json",
      },
    },
    { imageManifestDescriptor: { ...platformDescriptor, size: 3252 } },
    { imageManifestDescriptor: { ...platformDescriptor, size: 0 } },
    {
      imageManifestDescriptor: {
        ...platformDescriptor,
        platform: { os: "linux", architecture: "arm64" },
      },
    },
    { image: "sha256:" + "f".repeat(64) },
    { image: target.configDigest },
    { image: target.manifestDigest, imageManifestDescriptor: null },
  ]) {
    const f = fixture(true);
    const reservation = reserveGatewayTrustDbResources(f.run);
    f.state.alter = (args, result) => {
      if (args[0] === "container" && args[1] === "create") Object.assign(f.state.container, change);
      return result;
    };
    assert.throws(
      () => createStoppedGatewayTrustDbContainer(f.run, reservation),
      /停止态容器双次核验/u,
    );
    const report = diagnoseGatewayTrustDbStoppedLab(f.run);
    assertStoppedDiagnosticOnly(report);
    assert.equal(report.rejectedCheck, "CONTAINER_IDENTITY_OR_STATE");
    assert.equal(report.containerImageIdentityVerified, false);
    assert.throws(
      () => createStoppedGatewayTrustDbContainer(f.run, reservation),
      /缺少本次资源创建记录/u,
    );
  }
});

void test("固定索引数据库交接保持平台描述符及原停止态记录，运行后漂移永久拒绝", async () => {
  const f = fixture(true);
  const s = startup(f);
  const stopped = createStoppedGatewayTrustDbContainer(
    f.run,
    reserveGatewayTrustDbResources(f.run),
  );
  const running = await startGatewayTrustDbContainer(s.runner, stopped, s.lease);
  try {
    assert.equal(verifyRunningGatewayTrustDbContainer(s.runner, running).runningHostVerified, true);
    f.state.container.imageManifestDescriptor = { ...platformDescriptor, size: 3252 };
    assert.throws(() => verifyRunningGatewayTrustDbContainer(s.runner, running), /证据已失效/u);
    f.state.container.imageManifestDescriptor = structuredClone(platformDescriptor);
    assert.throws(
      () => verifyRunningGatewayTrustDbContainer(s.runner, running),
      /缺少本次运行态容器记录/u,
    );
  } finally {
    await running.closeLocalAttachment();
  }
});

void test("数据库启动交接不得改变已登记的镜像引用，即使两种引用各自合法", async () => {
  const f = fixture(true);
  const s = startup(f);
  const stopped = createStoppedGatewayTrustDbContainer(
    f.run,
    reserveGatewayTrustDbResources(f.run),
  );
  s.state.mutate = () => {
    f.state.container.image = target.manifestDigest;
  };
  await assert.rejects(
    startGatewayTrustDbContainer(s.runner, stopped, s.lease),
    /禁止重试或自动删除/u,
  );
  assert.ok(s.state.child);
  assert.notEqual(s.state.child.signalCode ?? s.state.child.exitCode, null);
  assert.deepEqual(writes(f), ["network", "volume", "container"]);
});

void test("现场诊断区分启动策略、卷引用及挂载拒绝且不回显外部数据", () => {
  const policy = fixture();
  createStoppedGatewayTrustDbContainer(policy.run, reserveGatewayTrustDbResources(policy.run));
  policy.state.container.securityOptions = ["模拟秘密"];
  const policyReport = diagnoseGatewayTrustDbStoppedLab(policy.run);
  assertStoppedDiagnosticOnly(policyReport);
  assert.equal(policyReport.rejectedCheck, "BOOTSTRAP_OR_START_POLICY");
  assert.equal(policyReport.securityOptionsMatch, false);
  const volume = fixture();
  createStoppedGatewayTrustDbContainer(volume.run, reserveGatewayTrustDbResources(volume.run));
  volume.state.alter = (args, result) =>
    args[1] === "ls" && args.at(-1) === "volume=" + target.volume
      ? { status: 0, stdout: "" }
      : result;
  const volumeReport = diagnoseGatewayTrustDbStoppedLab(volume.run);
  assertStoppedDiagnosticOnly(volumeReport);
  assert.equal(volumeReport.rejectedCheck, "CREATION_OR_VOLUME_REFERENCES");
  assert.equal(volumeReport.volumeReferencesMatch, false);
  const mounts = fixture();
  createStoppedGatewayTrustDbContainer(mounts.run, reserveGatewayTrustDbResources(mounts.run));
  mounts.state.container.tmpfs = {};
  const mountsReport = diagnoseGatewayTrustDbStoppedLab(mounts.run);
  assertStoppedDiagnosticOnly(mountsReport);
  assert.equal(mountsReport.rejectedCheck, "MOUNTS");
  assert.equal(mountsReport.tmpfsMatches, false);
});

void test("现场读取失败、启动过的容器及初次观察后的目录漂移均不得签发准入", () => {
  const failed = fixture();
  createStoppedGatewayTrustDbContainer(failed.run, reserveGatewayTrustDbResources(failed.run));
  failed.state.alter = (args, result) => {
    if (args[0] === "network" && args[1] === "inspect") throw new Error("模拟秘密");
    return result;
  };
  const failedReport = diagnoseGatewayTrustDbStoppedLab(failed.run);
  assertStoppedDiagnosticOnly(failedReport);
  assert.equal(failedReport.outcome, "READ_FAILED");
  assert.equal(failedReport.rejectedCheck, "NETWORK");
  const started = fixture();
  createStoppedGatewayTrustDbContainer(started.run, reserveGatewayTrustDbResources(started.run));
  started.state.container.running = true;
  started.state.container.status = "running";
  const startedReport = diagnoseGatewayTrustDbStoppedLab(started.run);
  assertStoppedDiagnosticOnly(startedReport);
  assert.equal(startedReport.rejectedCheck, "CONTAINER_IDENTITY_OR_STATE");
  assert.equal(startedReport.neverStarted, false);
  const drift = fixture();
  createStoppedGatewayTrustDbContainer(drift.run, reserveGatewayTrustDbResources(drift.run));
  let reads = 0;
  drift.state.alter = (args, result) => {
    if (args[0] === "network" && args[1] === "inspect" && ++reads === 2) {
      drift.state.network.options = { "com.docker.network.driver.mtu": "1500" };
      return { status: 0, stdout: JSON.stringify(drift.state.network) };
    }
    return result;
  };
  const driftReport = diagnoseGatewayTrustDbStoppedLab(drift.run);
  assertStoppedDiagnosticOnly(driftReport);
  assert.equal(driftReport.rejectedCheck, "SNAPSHOT_DRIFT");
});

/** @param {ReturnType<typeof fixture>} f 已创建的实验夹具。 @param {"running" | "exited"} state 已使用的固定状态。 */
function setRetainedFixtureState(f, state) {
  const running = state === "running";
  f.state.container.status = state;
  f.state.container.running = running;
  f.state.container.startedAt = createdAt;
  f.state.network.members = running ? { [containerId]: { Name: target.container } } : {};
  f.state.container.networks = {
    [target.network]: { NetworkID: running ? networkId : "" },
  };
}

/** @param {ReturnType<typeof fixture>} f 独立只读现场夹具。 */
function observeRetainedFixture(f) {
  const previous = f.calls.length;
  const report = diagnoseGatewayTrustDbRetainedLab(f.run);
  assert.equal(report.status, "GATEWAY_TRUST_RETAINED_LAB_DIAGNOSTIC");
  assert.equal(report.diagnosticOnly, true);
  assert.equal(report.retirementAdmitted, false);
  assert.equal(report.clusterIdentityVerified, false);
  assert.equal(report.databaseAuthenticated, false);
  assert.equal(report.databaseBackendsReclaimed, false);
  assert.equal(report.preparedHostVerified, false);
  assert.equal(report.startupAdmitted, false);
  assert.equal(report.recordRecreated, false);
  assert.equal(report.reusableSession, false);
  assert.equal(report.resourcesCreated, false);
  assert.equal(report.resourcesRemoved, false);
  assert.equal(report.databaseAccessed, false);
  assert.equal(report.databaseWritten, false);
  assert.equal(report.databaseAdmissionPassed, false);
  assert.equal(report.planAdmitted, false);
  assert.equal(report.databaseWriteAdmitted, false);
  assert.equal(report.productionAdmitted, false);
  assert.ok(
    f.calls
      .slice(previous)
      .every((args) => args[0] === "info" || ["ls", "inspect"].includes(args[1])),
  );
  assert.doesNotMatch(JSON.stringify(report), /模拟秘密|\/var\/lib\/docker/u);
  assert.ok(!JSON.stringify(report).includes(containerId));
  assert.ok(!JSON.stringify(report).includes(networkId));
  return report;
}

void test("保留现场诊断区分新建、运行及退出状态，两种镜像存储均只读观察", () => {
  for (const indexBacked of [false, true]) {
    const f = fixture(indexBacked);
    const stopped = createStoppedGatewayTrustDbContainer(
      f.run,
      reserveGatewayTrustDbResources(f.run),
    );
    const created = observeRetainedFixture(f);
    assert.equal(created.outcome, "METADATA_MATCH_ONLY");
    assert.equal(created.containerState, "CREATED");
    assert.equal(created.neverStarted, true);
    verifyStoppedGatewayTrustDbContainer(f.run, stopped);
    for (const state of /** @type {const} 固定状态名册。 */ (["running", "exited"])) {
      setRetainedFixtureState(f, state);
      const report = observeRetainedFixture(f);
      assert.equal(report.outcome, "METADATA_MATCH_ONLY");
      assert.equal(report.rejectedCheck, "NONE");
      assert.equal(report.containerState, state.toUpperCase());
      assert.equal(report.neverStarted, false);
      assert.equal(report.containerImageIdentityVerified, true);
      assert.equal(report.volumeReferencesMatch, true);
      assert.equal(diagnoseGatewayTrustDbStoppedLab(f.run).outcome, "MISMATCH");
      const previous = f.calls.length;
      assert.throws(
        () => removeGatewayTrustDbStoppedLab(f.run, ["--confirm-delete-disposable-stopped-lab"]),
        /停止态现场复核/u,
      );
      assert.ok(
        f.calls
          .slice(previous)
          .every((args) => args[0] === "info" || ["ls", "inspect"].includes(args[1])),
      );
    }
  }
});

void test("保留现场诊断区分完整无残留、部分残留和同名工具冲突", () => {
  const empty = observeRetainedFixture(fixture());
  assert.equal(empty.outcome, "RESOURCES_ABSENT");
  assert.equal(empty.containerState, "UNKNOWN");
  const partial = fixture();
  reserveGatewayTrustDbResources(partial.run);
  const residual = observeRetainedFixture(partial);
  assert.equal(residual.outcome, "MISMATCH");
  assert.equal(residual.rejectedCheck, "RESOURCE_ROSTER");
  assert.equal(residual.namedNetworks, 1);
  assert.equal(residual.namedVolumes, 1);
  const conflict = fixture();
  conflict.state.alter = (args, result) =>
    args.at(-1) === "name=adui-scada-gateway-trust-native-tool"
      ? { status: 0, stdout: "b".repeat(64) }
      : result;
  const tool = observeRetainedFixture(conflict);
  assert.equal(tool.outcome, "MISMATCH");
  assert.equal(tool.rejectedCheck, "RESOURCE_ROSTER");
  const projectOnly = fixture();
  projectOnly.state.alter = (args, result) =>
    args[0] === "volume" && args.at(-1) === "label=" + project
      ? { status: 0, stdout: "模拟秘密" }
      : result;
  const hidden = observeRetainedFixture(projectOnly);
  assert.equal(hidden.outcome, "MISMATCH");
  assert.equal(hidden.rejectedCheck, "RESOURCE_ROSTER");
});

void test("保留现场诊断拒绝暂停、重启、死亡、未知状态及启动时间异常", () => {
  for (const change of [
    { status: "paused", paused: true },
    { status: "restarting", restarting: true },
    { status: "dead", dead: true },
    { status: "模拟秘密" },
    { startedAt: "0001-01-01T00:00:00Z" },
    { startedAt: "模拟秘密" },
    { restartCount: 1 },
    { status: "exited", running: true },
  ]) {
    const f = fixture();
    createStoppedGatewayTrustDbContainer(f.run, reserveGatewayTrustDbResources(f.run));
    setRetainedFixtureState(f, "running");
    Object.assign(f.state.container, change);
    const report = observeRetainedFixture(f);
    assert.equal(report.outcome, "MISMATCH");
    assert.equal(report.rejectedCheck, "CONTAINER_IDENTITY_OR_STATE");
  }
});

void test("保留现场诊断仍拒绝外部卷引用、网络成员及权限挂载漂移", () => {
  const references = fixture();
  createStoppedGatewayTrustDbContainer(
    references.run,
    reserveGatewayTrustDbResources(references.run),
  );
  setRetainedFixtureState(references, "running");
  references.state.alter = (args, result) =>
    args[1] === "ls" && args.at(-1) === "volume=" + target.volume
      ? { status: 0, stdout: containerId + "\n" + "b".repeat(64) }
      : result;
  const shared = observeRetainedFixture(references);
  assert.equal(shared.outcome, "MISMATCH");
  assert.equal(shared.rejectedCheck, "CREATION_OR_VOLUME_REFERENCES");
  assert.equal(shared.volumeReferencesMatch, false);
  const network = fixture();
  createStoppedGatewayTrustDbContainer(network.run, reserveGatewayTrustDbResources(network.run));
  setRetainedFixtureState(network, "exited");
  network.state.network.members = { [containerId]: { Name: target.container } };
  const attached = observeRetainedFixture(network);
  assert.equal(attached.outcome, "MISMATCH");
  assert.equal(attached.rejectedCheck, "NETWORK_OR_PRIVILEGES");
  const privilege = fixture();
  createStoppedGatewayTrustDbContainer(
    privilege.run,
    reserveGatewayTrustDbResources(privilege.run),
  );
  setRetainedFixtureState(privilege, "running");
  privilege.state.container.privileged = true;
  const unsafe = observeRetainedFixture(privilege);
  assert.equal(unsafe.outcome, "MISMATCH");
  assert.equal(unsafe.rejectedCheck, "NETWORK_OR_PRIVILEGES");
  const mount = fixture();
  createStoppedGatewayTrustDbContainer(mount.run, reserveGatewayTrustDbResources(mount.run));
  setRetainedFixtureState(mount, "exited");
  mount.state.container.tmpfs = {};
  const changed = observeRetainedFixture(mount);
  assert.equal(changed.outcome, "MISMATCH");
  assert.equal(changed.rejectedCheck, "MOUNTS");
});

void test("保留现场诊断拒绝状态变化、读取失败及空资源名册漂移", () => {
  const drift = fixture();
  createStoppedGatewayTrustDbContainer(drift.run, reserveGatewayTrustDbResources(drift.run));
  setRetainedFixtureState(drift, "running");
  let reads = 0;
  drift.state.alter = (args, result) => {
    if (args[0] === "container" && args[1] === "inspect" && ++reads === 2) {
      setRetainedFixtureState(drift, "exited");
      return { status: 0, stdout: JSON.stringify(drift.state.container) };
    }
    return result;
  };
  const changed = observeRetainedFixture(drift);
  assert.equal(changed.outcome, "MISMATCH");
  assert.equal(changed.containerState, "RUNNING");
  const failed = fixture();
  createStoppedGatewayTrustDbContainer(failed.run, reserveGatewayTrustDbResources(failed.run));
  setRetainedFixtureState(failed, "exited");
  failed.state.alter = (args, result) => {
    if (args[0] === "volume" && args[1] === "inspect") throw new Error("模拟秘密");
    return result;
  };
  const unreadable = observeRetainedFixture(failed);
  assert.equal(unreadable.outcome, "READ_FAILED");
  assert.equal(unreadable.rejectedCheck, "VOLUME");
  const absent = fixture();
  let lists = 0;
  absent.state.alter = (args, result) =>
    args[0] === "container" && args.at(-1) === "name=" + target.container && ++lists === 3
      ? { status: 0, stdout: containerId }
      : result;
  const appeared = observeRetainedFixture(absent);
  assert.equal(appeared.outcome, "MISMATCH");
  assert.equal(appeared.rejectedCheck, "RESOURCE_ROSTER");
});

function retainedStopFixture(indexBacked = false) {
  const f = fixture(indexBacked);
  createStoppedGatewayTrustDbContainer(f.run, reserveGatewayTrustDbResources(f.run));
  setRetainedFixtureState(f, "running");
  const lifecycle = {
    pid: 123,
    finishedAt: "0001-01-01T00:00:00Z",
    exitCode: 0,
    oomKilled: false,
    errorFree: true,
  };
  const options = {
    alter: (args, result) => result,
    afterSignal: () => {},
  };
  /** @type {string[][]} 本次停止入口实际调用。 */
  const calls = [];
  const run = (args, showOutput, timeout) => {
    calls.push(args);
    assert.equal(showOutput, false);
    assert.equal(timeout, 30000);
    let result;
    if (args[0] === "container" && args[1] === "inspect" && args[3].includes(".State.Pid")) {
      assert.equal(args.at(-1), containerId);
      assert.ok(args[3].includes(".State.FinishedAt"));
      assert.ok(args[3].includes(".State.ExitCode"));
      assert.ok(!args[3].includes(".Config.Env"));
      result = {
        status: 0,
        stdout: JSON.stringify({
          id: containerId,
          status: f.state.container.status,
          running: f.state.container.running,
          startedAt: f.state.container.startedAt,
          ...lifecycle,
        }),
      };
    } else if (args[0] === "container" && args[1] === "kill") {
      assert.deepEqual(args, ["container", "kill", "--signal", "SIGINT", containerId]);
      setRetainedFixtureState(f, "exited");
      lifecycle.pid = 0;
      lifecycle.finishedAt = "2026-12-12T00:00:00Z";
      options.afterSignal();
      result = { status: 0, stdout: containerId + "\n" };
    } else if (args[0] === "container" && args[1] === "wait") {
      assert.deepEqual(args, ["container", "wait", containerId]);
      result = { status: 0, stdout: "0\n" };
    } else {
      result = f.run(args, showOutput, timeout);
    }
    return options.alter(args, result);
  };
  return { f, lifecycle, options, run, calls };
}

/** @param {ReturnType<typeof retainedStopFixture>} f 停止场景。 */
function stopFingerprint(f) {
  const plan = planGatewayTrustDbRetainedStop(f.run);
  assert.equal(plan.status, "GATEWAY_TRUST_RETAINED_STOP_PLAN");
  assert.equal(plan.containerState, "RUNNING");
  assert.equal(plan.stopAdmitted, false);
  assert.equal(plan.retirementAdmitted, false);
  assert.equal(plan.containerStopped, false);
  assert.equal(plan.resourcesRetained, true);
  assert.match(plan.stopFingerprint, /^[0-9a-f]{64}$/u);
  assert.ok(!JSON.stringify(plan).includes(containerId));
  assert.ok(!JSON.stringify(plan).includes(networkId));
  assert.doesNotMatch(JSON.stringify(plan), /模拟秘密|\/var\/lib\/docker/u);
  assert.equal(plan.databaseAccessed, false);
  assert.equal(plan.databaseWritten, false);
  assert.equal(plan.recordRecreated, false);
  assert.equal(plan.reusableSession, false);
  return plan.stopFingerprint;
}

/** @param {ReturnType<typeof retainedStopFixture>} f 停止场景。 */
function stopActions(f) {
  return f.calls.filter((args) => args[0] !== "info" && !["ls", "inspect"].includes(args[1]));
}

void test("保留现场停止计划只读绑定完整资源及当前进程代次，不提供操作准入", () => {
  for (const indexBacked of [false, true]) {
    const f = retainedStopFixture(indexBacked);
    const first = stopFingerprint(f);
    assert.equal(stopFingerprint(f), first);
    assert.deepEqual(stopActions(f), []);
    f.lifecycle.pid += 1;
    assert.notEqual(stopFingerprint(f), first);
    assert.deepEqual(stopActions(f), []);
  }
});

void test("保留现场停止缺少独立确认或摘要格式错误时不得读取 Docker", () => {
  const f = retainedStopFixture();
  for (const args of [
    [],
    ["--confirm-stop-retained-lab"],
    ["--confirm-stop-retained-lab", "模拟秘密"],
    ["--confirm-stop-retained-lab", "a".repeat(64), "其他参数"],
    ["--confirm-delete-disposable-stopped-lab", "a".repeat(64)],
  ]) {
    assert.throws(
      () => stopGatewayTrustDbRetainedLab(f.run, args),
      /必须明确确认并提供本次停止摘要/u,
    );
  }
  assert.deepEqual(f.calls, []);
});

void test("保留现场停止计划拒绝运行身份、启动代次、网络或数据卷变化", () => {
  for (const change of [
    (/** @type {ReturnType<typeof retainedStopFixture>} 夹具。 */ f) => {
      f.lifecycle.pid += 1;
    },
    (/** @type {ReturnType<typeof retainedStopFixture>} 夹具。 */ f) => {
      f.f.state.container.startedAt = "2026-12-10T00:00:00Z";
    },
    (/** @type {ReturnType<typeof retainedStopFixture>} 夹具。 */ f) => {
      f.f.state.network.options = { "com.docker.network.driver.mtu": "1500" };
    },
    (/** @type {ReturnType<typeof retainedStopFixture>} 夹具。 */ f) => {
      f.f.state.volume.createdAt = "2026-12-10T00:00:00Z";
    },
  ]) {
    const f = retainedStopFixture();
    const fingerprint = stopFingerprint(f);
    change(f);
    assert.throws(
      () => stopGatewayTrustDbRetainedLab(f.run, ["--confirm-stop-retained-lab", fingerprint]),
      /停止前现场复核/u,
    );
    assert.deepEqual(stopActions(f), []);
  }
});

void test("保留现场停止只发送一次固定快速关闭信号及一次等待，退出后保留全部资源", () => {
  for (const indexBacked of [false, true]) {
    const f = retainedStopFixture(indexBacked);
    const fingerprint = stopFingerprint(f);
    const report = stopGatewayTrustDbRetainedLab(f.run, [
      "--confirm-stop-retained-lab",
      fingerprint,
    ]);
    assert.equal(report.status, "GATEWAY_TRUST_RETAINED_LAB_STOPPED");
    assert.equal(report.containerState, "EXITED");
    assert.equal(report.containerStopped, true);
    assert.equal(report.containerExitCode, 0);
    assert.equal(report.fastShutdownSignalSent, true);
    assert.equal(report.exitMetadataVerified, true);
    assert.equal(report.resourcesRetained, true);
    assert.equal(report.resourcesRemoved, false);
    assert.equal(report.resourcesCreated, false);
    assert.equal(report.postgresMayFlushData, true);
    assert.equal(report.retirementAdmitted, false);
    assert.equal(report.clusterIdentityVerified, false);
    assert.equal(report.databaseAuthenticated, false);
    assert.equal(report.databaseBackendsReclaimed, false);
    assert.equal(report.recordRecreated, false);
    assert.equal(report.reusableSession, false);
    assert.equal(report.databaseAccessed, false);
    assert.equal(report.databaseWritten, false);
    assert.equal(report.databaseAdmissionPassed, false);
    assert.equal(report.planAdmitted, false);
    assert.equal(report.databaseWriteAdmitted, false);
    assert.equal(report.productionAdmitted, false);
    assert.ok(f.f.state.container && f.f.state.network && f.f.state.volume);
    assert.deepEqual(stopActions(f), [
      ["container", "kill", "--signal", "SIGINT", containerId],
      ["container", "wait", containerId],
    ]);
    assert.throws(
      () => stopGatewayTrustDbRetainedLab(f.run, ["--confirm-stop-retained-lab", fingerprint]),
      /停止前现场复核/u,
    );
    assert.throws(
      () => removeGatewayTrustDbStoppedLab(f.run, ["--confirm-delete-disposable-stopped-lab"]),
      /停止态现场复核/u,
    );
    assert.equal(stopActions(f).length, 2);
  }
});

void test("快速关闭信号结果未知时禁止等待、重试、强制终止或回显外部诊断", () => {
  for (const invalid of [
    { status: 1, stdout: "模拟秘密" },
    { status: 0, stdout: "模拟秘密" },
    { status: null, stdout: "", error: new Error("模拟秘密") },
  ]) {
    const f = retainedStopFixture();
    const fingerprint = stopFingerprint(f);
    f.options.alter = (args, result) => (args[1] === "kill" ? invalid : result);
    assert.throws(
      () => stopGatewayTrustDbRetainedLab(f.run, ["--confirm-stop-retained-lab", fingerprint]),
      { message: "可信采集保留现场停止失败：单次快速关闭信号；保留资源，禁止重试或强制终止" },
    );
    assert.deepEqual(stopActions(f), [["container", "kill", "--signal", "SIGINT", containerId]]);
  }
});

void test("容器等待超时、失败或非零退出时保留全部资源且不再次发送信号", () => {
  for (const invalid of [
    { status: 0, stdout: "137" },
    { status: 0, stdout: "0\n0" },
    { status: 1, stdout: "模拟秘密" },
    { status: null, stdout: "", error: new Error("模拟秘密") },
  ]) {
    const f = retainedStopFixture();
    const fingerprint = stopFingerprint(f);
    f.options.alter = (args, result) => (args[1] === "wait" ? invalid : result);
    assert.throws(
      () => stopGatewayTrustDbRetainedLab(f.run, ["--confirm-stop-retained-lab", fingerprint]),
      { message: "可信采集保留现场停止失败：等待固定容器零退出；保留资源，禁止重试或强制终止" },
    );
    assert.deepEqual(stopActions(f), [
      ["container", "kill", "--signal", "SIGINT", containerId],
      ["container", "wait", containerId],
    ]);
    assert.ok(f.f.state.container && f.f.state.network && f.f.state.volume);
  }
});

void test("等待零退出不能替代同次进程退出、资源身份及挂载后置复核", () => {
  for (const change of [
    (/** @type {ReturnType<typeof retainedStopFixture>} 夹具。 */ f) => {
      f.lifecycle.pid = 1;
    },
    (/** @type {ReturnType<typeof retainedStopFixture>} 夹具。 */ f) => {
      f.lifecycle.exitCode = 1;
    },
    (/** @type {ReturnType<typeof retainedStopFixture>} 夹具。 */ f) => {
      f.lifecycle.oomKilled = true;
    },
    (/** @type {ReturnType<typeof retainedStopFixture>} 夹具。 */ f) => {
      f.lifecycle.errorFree = false;
    },
    (/** @type {ReturnType<typeof retainedStopFixture>} 夹具。 */ f) => {
      f.lifecycle.finishedAt = "0001-01-01T00:00:00Z";
    },
    (/** @type {ReturnType<typeof retainedStopFixture>} 夹具。 */ f) => {
      f.f.state.container.startedAt = "2026-12-11T00:00:00Z";
    },
    (/** @type {ReturnType<typeof retainedStopFixture>} 夹具。 */ f) => {
      f.f.state.volume.createdAt = "2026-12-11T00:00:00Z";
    },
    (/** @type {ReturnType<typeof retainedStopFixture>} 夹具。 */ f) => {
      f.f.state.container.tmpfs = {};
    },
    (/** @type {ReturnType<typeof retainedStopFixture>} 夹具。 */ f) => {
      setRetainedFixtureState(f.f, "running");
    },
  ]) {
    const f = retainedStopFixture();
    const fingerprint = stopFingerprint(f);
    f.options.afterSignal = () => change(f);
    assert.throws(
      () => stopGatewayTrustDbRetainedLab(f.run, ["--confirm-stop-retained-lab", fingerprint]),
      /退出后资源与生命周期复核/u,
    );
    assert.equal(stopActions(f).length, 2);
    assert.ok(f.f.state.container && f.f.state.network && f.f.state.volume);
  }
});

void test("停止计划拒绝异常进程字段和生命周期二次读取漂移", () => {
  for (const change of [
    { pid: 0 },
    { pid: -1 },
    { exitCode: 1 },
    { finishedAt: "2026-12-12T00:00:00Z" },
    { oomKilled: true },
    { errorFree: false },
  ]) {
    const f = retainedStopFixture();
    Object.assign(f.lifecycle, change);
    assert.throws(() => planGatewayTrustDbRetainedStop(f.run), /生命周期证据不一致/u);
    assert.deepEqual(stopActions(f), []);
  }
  const f = retainedStopFixture();
  let reads = 0;
  f.options.alter = (args, result) =>
    args[0] === "container" &&
    args[1] === "inspect" &&
    args[3].includes(".State.Pid") &&
    ++reads === 2
      ? { status: 0, stdout: JSON.stringify({ ...JSON.parse(result.stdout), pid: 999 }) }
      : result;
  assert.throws(() => planGatewayTrustDbRetainedStop(f.run), /现场在复核期间漂移/u);
  assert.deepEqual(stopActions(f), []);
});

function retainedRetirementFixture(indexBacked = false) {
  const f = retainedStopFixture(indexBacked);
  setRetainedFixtureState(f.f, "exited");
  f.lifecycle.pid = 0;
  f.lifecycle.finishedAt = "2026-12-12T00:00:00Z";
  /** @type {string[][]} 本次退役执行端口全部调用。 */
  const calls = [];
  /** @type {string[][]} 本次退役删除调用。 */
  const removals = [];
  const changes = {
    fail: "",
    unknown: "",
    /** @type {(kind: string) => void} 删除后的现场漂移探针。 */
    afterRemove: () => {},
  };
  /** @type {Parameters<typeof removeGatewayTrustDbRetainedLab>[0]} 本次固定退役执行端口。 */
  const run = (args, showOutput, timeout) => {
    calls.push(args);
    assert.equal(showOutput, false);
    assert.equal(timeout, 30000);
    if (args[1] !== "rm") return f.run(args, showOutput, timeout);
    const kind = args[0];
    removals.push(args);
    if (kind === changes.fail) return { status: 1, stdout: "模拟秘密" };
    if (kind === "container") {
      assert.deepEqual(args, ["container", "rm", containerId]);
      f.f.state.container = null;
      f.f.state.network.members = {};
    } else if (kind === "volume") {
      assert.deepEqual(args, ["volume", "rm", target.volume]);
      f.f.state.volume = null;
    } else if (kind === "network") {
      assert.deepEqual(args, ["network", "rm", networkId]);
      f.f.state.network = null;
    } else throw new Error("禁止删除其他资源");
    changes.afterRemove(kind);
    if (kind === changes.unknown) return { status: null, stdout: "", error: new Error("模拟秘密") };
    return { status: 0, stdout: args[2] };
  };
  return { f, calls, removals, changes, run };
}

/** @param {ReturnType<typeof retainedRetirementFixture>} f 已退出现场夹具。 */
function retirementFingerprint(f) {
  const plan = planGatewayTrustDbRetainedRetirement(f.run);
  assert.equal(plan.status, "GATEWAY_TRUST_RETAINED_RETIREMENT_PLAN");
  assert.equal(plan.diagnosticOnly, true);
  assert.equal(plan.containerState, "EXITED");
  assert.equal(plan.containerExitCode, 0);
  assert.equal(plan.exitMetadataVerified, true);
  assert.equal(plan.resourcesRetained, true);
  assert.equal(plan.retirementAdmitted, false);
  assert.equal(plan.dataVolumeDeletionRequired, true);
  assert.equal(plan.dataVolumeContentVerified, false);
  assert.equal(plan.databaseAccessed, false);
  assert.equal(plan.databaseWritten, false);
  assert.equal(plan.resourcesCreated, false);
  assert.equal(plan.resourcesRemoved, false);
  assert.equal(plan.clusterIdentityVerified, false);
  assert.equal(plan.databaseAuthenticated, false);
  assert.equal(plan.databaseBackendsReclaimed, false);
  assert.equal(plan.recordRecreated, false);
  assert.equal(plan.reusableSession, false);
  assert.equal(plan.databaseAdmissionPassed, false);
  assert.equal(plan.planAdmitted, false);
  assert.equal(plan.databaseWriteAdmitted, false);
  assert.equal(plan.productionAdmitted, false);
  assert.match(plan.retirementFingerprint, /^[0-9a-f]{64}$/u);
  assert.ok(!JSON.stringify(plan).includes(containerId));
  assert.ok(!JSON.stringify(plan).includes(networkId));
  assert.doesNotMatch(JSON.stringify(plan), /模拟秘密|\/var\/lib\/docker/u);
  return plan.retirementFingerprint;
}

/** @param {string} fingerprint 本次实际计划摘要。 */
const retirementArgs = (fingerprint) => ["--confirm-delete-disposable-retained-lab", fingerprint];

void test("保留现场退役计划只读取零退出代次，绑定独立用途摘要且不准入删除", () => {
  for (const indexBacked of [false, true]) {
    const f = retainedRetirementFixture(indexBacked);
    const first = retirementFingerprint(f);
    assert.equal(retirementFingerprint(f), first);
    assert.ok(f.calls.every((args) => args[0] === "info" || ["ls", "inspect"].includes(args[1])));
    assert.deepEqual(f.removals, []);
    f.f.lifecycle.finishedAt = "2026-12-12T01:00:00Z";
    assert.notEqual(retirementFingerprint(f), first);
  }
});

void test("保留现场退役缺少永久删除确认、摘要或存在额外参数时不访问 Docker", () => {
  const f = retainedRetirementFixture();
  for (const args of [
    [],
    ["--confirm-delete-disposable-retained-lab"],
    ["--confirm-delete-disposable-retained-lab", "模拟秘密"],
    [...retirementArgs("a".repeat(64)), "其他参数"],
    ["--confirm-stop-retained-lab", "a".repeat(64)],
    ["--confirm-delete-disposable-stopped-lab", "a".repeat(64)],
  ]) {
    assert.throws(
      () => removeGatewayTrustDbRetainedLab(f.run, args),
      /必须明确确认永久删除专用数据卷/u,
    );
  }
  assert.deepEqual(f.calls, []);
  assert.deepEqual(f.removals, []);
});

void test("退役计划拒绝非零退出、非零 PID、异常结束时间及从未启动或仍运行的现场", () => {
  for (const change of [
    { pid: 1 },
    { exitCode: 137 },
    { oomKilled: true },
    { errorFree: false },
    { finishedAt: "0001-01-01T00:00:00Z" },
  ]) {
    const f = retainedRetirementFixture();
    Object.assign(f.f.lifecycle, change);
    assert.throws(() => planGatewayTrustDbRetainedRetirement(f.run), /生命周期证据不一致/u);
    assert.deepEqual(f.removals, []);
  }
  const running = retainedRetirementFixture();
  setRetainedFixtureState(running.f.f, "running");
  assert.throws(() => planGatewayTrustDbRetainedRetirement(running.run), /状态复核/u);
  const created = cleanupFixture();
  assert.throws(() => planGatewayTrustDbRetainedRetirement(created.run), /状态复核/u);
  assert.deepEqual(running.removals, []);
  assert.deepEqual(created.removals, []);
});

void test("保留现场退役拒绝错误用途摘要、结束代次及卷身份变化，不删除任何资源", () => {
  const f = retainedRetirementFixture();
  const fingerprint = retirementFingerprint(f);
  assert.throws(
    () => removeGatewayTrustDbRetainedLab(f.run, retirementArgs("f".repeat(64))),
    /已退出现场复核/u,
  );
  f.f.lifecycle.finishedAt = "2026-12-12T01:00:00Z";
  assert.throws(
    () => removeGatewayTrustDbRetainedLab(f.run, retirementArgs(fingerprint)),
    /已退出现场复核/u,
  );
  const changed = retirementFingerprint(f);
  f.f.f.state.volume.createdAt = "2026-12-10T00:00:00Z";
  assert.throws(
    () => removeGatewayTrustDbRetainedLab(f.run, retirementArgs(changed)),
    /已退出现场复核/u,
  );
  assert.deepEqual(f.removals, []);
  const running = retainedStopFixture();
  const wrongPurpose = stopFingerprint(running);
  const exited = retainedRetirementFixture();
  assert.throws(
    () => removeGatewayTrustDbRetainedLab(exited.run, retirementArgs(wrongPurpose)),
    /已退出现场复核/u,
  );
  assert.deepEqual(exited.removals, []);
});

void test("保留现场退役仅按容器、专用卷、网络顺序删除并复核无残留，旧入口仍拒绝", () => {
  for (const indexBacked of [false, true]) {
    const f = retainedRetirementFixture(indexBacked);
    const fingerprint = retirementFingerprint(f);
    assert.throws(
      () => removeGatewayTrustDbStoppedLab(f.run, ["--confirm-delete-disposable-stopped-lab"]),
      /停止态现场复核/u,
    );
    assert.deepEqual(f.removals, []);
    const result = removeGatewayTrustDbRetainedLab(f.run, retirementArgs(fingerprint));
    assert.equal(result.status, "GATEWAY_TRUST_RETAINED_LAB_REMOVED");
    assert.equal(result.resourcesAbsent, true);
    assert.equal(result.resourcesRemoved, true);
    assert.equal(result.retirementCompleted, true);
    assert.equal(result.containerRemoved, true);
    assert.equal(result.volumeRemoved, true);
    assert.equal(result.networkRemoved, true);
    assert.equal(result.imageRetained, true);
    assert.equal(result.dataVolumeContentVerified, false);
    assert.equal(result.retirementAdmitted, false);
    assert.equal(result.clusterIdentityVerified, false);
    assert.equal(result.databaseAuthenticated, false);
    assert.equal(result.databaseBackendsReclaimed, false);
    assert.equal(result.recordRecreated, false);
    assert.equal(result.reusableSession, false);
    assert.equal(result.startupAdmitted, false);
    assert.equal(result.databaseAccessed, false);
    assert.equal(result.databaseWritten, false);
    assert.equal(result.resourcesCreated, false);
    assert.equal(result.databaseAdmissionPassed, false);
    assert.equal(result.planAdmitted, false);
    assert.equal(result.databaseWriteAdmitted, false);
    assert.equal(result.productionAdmitted, false);
    assert.deepEqual(f.removals, [
      ["container", "rm", containerId],
      ["volume", "rm", target.volume],
      ["network", "rm", networkId],
    ]);
    assert.ok(
      f.calls.every((args) => args[0] === "info" || ["ls", "inspect", "rm"].includes(args[1])),
    );
    assert.equal(f.f.f.state.container, null);
    assert.equal(f.f.f.state.volume, null);
    assert.equal(f.f.f.state.network, null);
    assert.throws(
      () => removeGatewayTrustDbRetainedLab(f.run, retirementArgs(fingerprint)),
      /已退出现场复核/u,
    );
    assert.equal(f.removals.length, 3);
  }
});

void test("保留现场退役任一删除失败或结果未知时不继续、不重试且诊断脱敏", () => {
  for (const kind of ["container", "volume", "network"]) {
    for (const mode of ["fail", "unknown"]) {
      const f = retainedRetirementFixture();
      const fingerprint = retirementFingerprint(f);
      if (mode === "fail") f.changes.fail = kind;
      else f.changes.unknown = kind;
      assert.throws(
        () => removeGatewayTrustDbRetainedLab(f.run, retirementArgs(fingerprint)),
        /可信采集保留现场退役失败：专用.+删除；保留剩余现场，禁止重试或自动删除/u,
      );
      assert.equal(f.removals.length, ["container", "volume", "network"].indexOf(kind) + 1);
      if (kind === "container") assert.ok(f.f.f.state.volume && f.f.f.state.network);
      if (kind === "volume") assert.ok(f.f.f.state.network);
    }
  }
});

void test("已退出容器删除后拒绝外部卷引用、卷身份或同名工具变化，保留数据卷", () => {
  for (const mode of ["reference", "volume", "tool"]) {
    const f = retainedRetirementFixture();
    const fingerprint = retirementFingerprint(f);
    f.changes.afterRemove = (kind) => {
      if (kind !== "container") return;
      if (mode === "volume") f.f.f.state.volume.createdAt = "2026-12-10T00:00:00Z";
      else {
        f.f.f.state.alter = (args, result) =>
          args[0] === "container" &&
          args[1] === "ls" &&
          args.at(-1) ===
            (mode === "tool"
              ? "name=adui-scada-gateway-trust-native-tool"
              : "volume=" + target.volume)
            ? { status: 0, stdout: "f".repeat(64) }
            : result;
      }
    };
    assert.throws(
      () => removeGatewayTrustDbRetainedLab(f.run, retirementArgs(fingerprint)),
      /容器删除后及专用卷删除前复核/u,
    );
    assert.deepEqual(f.removals, [["container", "rm", containerId]]);
    assert.ok(f.f.f.state.volume && f.f.f.state.network);
  }
});

void test("专用卷删除后网络漂移或最终创建标签和同名工具残留拒绝成功报告", () => {
  for (const mode of ["network", "label", "tool"]) {
    const f = retainedRetirementFixture();
    const fingerprint = retirementFingerprint(f);
    f.changes.afterRemove = (kind) => {
      if (mode === "network" && kind === "volume") f.f.f.state.network.internal = false;
      if (mode !== "network" && kind === "network") {
        f.f.f.state.alter = (args, result) =>
          args[1] === "ls" &&
          (mode === "tool"
            ? args[0] === "container" && args.at(-1) === "name=adui-scada-gateway-trust-native-tool"
            : args[0] === "volume" && args.at(-1) === "label=" + prefix + f.f.f.state.creation)
            ? { status: 0, stdout: "f".repeat(64) }
            : result;
      }
    };
    assert.throws(
      () => removeGatewayTrustDbRetainedLab(f.run, retirementArgs(fingerprint)),
      mode === "network" ? /专用卷删除后及网络删除前复核/u : /退役资源删除后复核/u,
    );
    assert.equal(f.removals.length, mode === "network" ? 2 : 3);
  }
});

void test("仅本模块实际签发的停止态失败对象可分类，外部伪造消息无效", () => {
  for (const category of ["CREATE_PRECHECK", "CREATE_COMMAND", "CREATE_POSTCHECK"]) {
    const f = fixture();
    const reserved = reserveGatewayTrustDbResources(f.run);
    if (category === "CREATE_PRECHECK") {
      f.state.network.internal = false;
    } else if (category === "CREATE_COMMAND") {
      f.state.alter = (args, result) =>
        args[0] === "container" && args[1] === "create"
          ? { status: 1, stdout: "模拟秘密" }
          : result;
    } else {
      f.state.alter = (args, result) => {
        if (args[0] === "container" && args[1] === "create") f.state.container.tmpfs = {};
        return result;
      };
    }
    let caught;
    assert.throws(() => {
      try {
        createStoppedGatewayTrustDbContainer(f.run, reserved);
      } catch (error) {
        caught = error;
        throw error;
      }
    }, /禁止重试或自动删除/u);
    assert.equal(classifyGatewayTrustStoppedCreationFailure(caught), category);
    assert.equal(classifyGatewayTrustStoppedCreationFailure(new Error(String(caught))), undefined);
    assert.equal(classifyGatewayTrustStoppedCreationFailure(null), undefined);
    assert.equal(classifyGatewayTrustStoppedCreationFailure(category), undefined);
    assert.throws(
      () => createStoppedGatewayTrustDbContainer(f.run, reserved),
      /缺少本次资源创建记录/u,
    );
  }
});

const stoppedCleanupArgs = ["--confirm-delete-disposable-stopped-lab"];

function cleanupFixture() {
  const f = fixture(true);
  createStoppedGatewayTrustDbContainer(f.run, reserveGatewayTrustDbResources(f.run));
  /** @type {string[][]} 实际处置命令。 */
  const removals = [];
  const changes = {
    fail: "",
    /** @type {(kind: string) => void} 处置后的现场漂移探针。 */
    afterRemove: () => {},
  };
  /** @param {string[]} args 固定命令参数。 @param {boolean} showOutput 是否展示外部输出。 @param {number} timeout 命令预算。 */
  const run = (args, showOutput, timeout) => {
    if (args[1] !== "rm") return f.run(args, showOutput, timeout);
    assert.equal(showOutput, false);
    assert.equal(timeout, 30000);
    removals.push(args);
    const kind = args[0];
    if (kind === changes.fail) return { status: 1, stdout: "模拟秘密" };
    if (kind === "container") {
      assert.deepEqual(args, ["container", "rm", containerId]);
      f.state.container = null;
      f.state.network.members = {};
    } else if (kind === "volume") {
      assert.deepEqual(args, ["volume", "rm", target.volume]);
      f.state.volume = null;
    } else if (kind === "network") {
      assert.deepEqual(args, ["network", "rm", networkId]);
      f.state.network = null;
    } else throw new Error("禁止处置非实验资源");
    changes.afterRemove(kind);
    return { status: 0, stdout: args[2] };
  };
  return { f, run, removals, changes };
}

void test("独立遗留处置必须明确确认可丢弃数据卷，错误参数不得访问 Docker", () => {
  const f = cleanupFixture();
  const before = f.f.calls.length;
  for (const args of [[], ["--confirm"], [...stoppedCleanupArgs, "其他参数"]]) {
    assert.throws(() => removeGatewayTrustDbStoppedLab(f.run, args), /必须明确确认删除/u);
  }
  assert.equal(f.f.calls.length, before);
  assert.deepEqual(f.removals, []);
});

void test("只删除经重新核验的停止态容器、可丢弃专用卷及独占网络，禁止强制删除", () => {
  const f = cleanupFixture();
  const before = f.f.calls.length;
  const result = removeGatewayTrustDbStoppedLab(f.run, stoppedCleanupArgs);
  assert.equal(result.status, "GATEWAY_TRUST_STOPPED_LAB_REMOVED");
  assert.equal(result.resourcesAbsent, true);
  assert.equal(result.resourcesRemoved, true);
  assert.equal(result.containerRemoved, true);
  assert.equal(result.volumeRemoved, true);
  assert.equal(result.networkRemoved, true);
  for (const field of [
    "recordRecreated",
    "startupAdmitted",
    "databaseAccessed",
    "databaseWritten",
    "resourcesCreated",
    "databaseAdmissionPassed",
    "databaseWriteAdmitted",
    "productionAdmitted",
  ]) {
    assert.equal(result[field], false);
  }
  assert.deepEqual(f.removals, [
    ["container", "rm", containerId],
    ["volume", "rm", target.volume],
    ["network", "rm", networkId],
  ]);
  assert.ok(
    f.f.calls
      .slice(before)
      .every((args) => args[0] === "info" || ["inspect", "ls"].includes(args[1])),
  );
  assert.throws(() => removeGatewayTrustDbStoppedLab(f.run, stoppedCleanupArgs), /停止态现场复核/u);
  assert.equal(f.removals.length, 3);
});

void test("已启动、身份错误或处置前快照漂移均不得删除任何资源", () => {
  for (const change of [
    (/** @type {ReturnType<typeof cleanupFixture>} 处置夹具。 */ f) => {
      f.f.state.container.startedAt = createdAt;
    },
    (/** @type {ReturnType<typeof cleanupFixture>} 处置夹具。 */ f) => {
      f.f.state.container.image = "sha256:" + "f".repeat(64);
    },
    (/** @type {ReturnType<typeof cleanupFixture>} 处置夹具。 */ f) => {
      let reads = 0;
      f.f.state.alter = (args, result) => {
        if (args[0] === "container" && args[1] === "inspect" && ++reads === 4) {
          f.f.state.container.startedAt = createdAt;
          return { status: 0, stdout: JSON.stringify(f.f.state.container) };
        }
        return result;
      };
    },
  ]) {
    const f = cleanupFixture();
    change(f);
    assert.throws(
      () => removeGatewayTrustDbStoppedLab(f.run, stoppedCleanupArgs),
      /停止态现场复核/u,
    );
    assert.deepEqual(f.removals, []);
  }
});

void test("独立处置任何删除失败只执行一次并保留剩余现场，不输出外部错误", () => {
  for (const kind of ["container", "volume", "network"]) {
    const f = cleanupFixture();
    f.changes.fail = kind;
    assert.throws(
      () => removeGatewayTrustDbStoppedLab(f.run, stoppedCleanupArgs),
      /可信采集遗留实验处置失败：专用.+删除；保留剩余现场，禁止重试或自动删除/u,
    );
    assert.equal(f.removals.length, ["container", "volume", "network"].indexOf(kind) + 1);
    assert.ok(
      kind === "container"
        ? f.f.state.container
        : kind === "volume"
          ? f.f.state.volume
          : f.f.state.network,
    );
  }
});

void test("容器删除后出现其他卷引用或卷身份漂移时保留卷和网络", () => {
  for (const mode of ["reference", "volume"]) {
    const f = cleanupFixture();
    f.changes.afterRemove = (kind) => {
      if (kind !== "container") return;
      if (mode === "volume") f.f.state.volume.createdAt = "2026-12-09T01:00:00Z";
      else {
        f.f.state.alter = (args, result) =>
          args[1] === "ls" && args.at(-1) === "volume=" + target.volume
            ? { status: 0, stdout: "f".repeat(64) }
            : result;
      }
    };
    assert.throws(
      () => removeGatewayTrustDbStoppedLab(f.run, stoppedCleanupArgs),
      /容器删除后及数据卷删除前复核/u,
    );
    assert.deepEqual(f.removals, [["container", "rm", containerId]]);
    assert.ok(f.f.state.volume && f.f.state.network);
  }
});

void test("数据卷删除后网络身份漂移或最终残留均不得报告成功", () => {
  const drift = cleanupFixture();
  drift.changes.afterRemove = (kind) => {
    if (kind === "volume") drift.f.state.network.internal = false;
  };
  assert.throws(
    () => removeGatewayTrustDbStoppedLab(drift.run, stoppedCleanupArgs),
    /数据卷删除后及网络删除前复核/u,
  );
  assert.equal(drift.removals.length, 2);
  assert.ok(drift.f.state.network);
  const residual = cleanupFixture();
  residual.changes.afterRemove = (kind) => {
    if (kind === "network") {
      residual.f.state.alter = (args, result) =>
        args[0] === "volume" &&
        args[1] === "ls" &&
        args.at(-1) === "label=" + prefix + residual.f.state.creation
          ? { status: 0, stdout: target.volume }
          : result;
    }
  };
  assert.throws(
    () => removeGatewayTrustDbStoppedLab(residual.run, stoppedCleanupArgs),
    /资源删除后复核/u,
  );
  assert.equal(residual.removals.length, 3);
});

function dualLabFixture() {
  const dual = dualFixture();
  const fresh = fixture();
  const { runner: base } = startup(fresh);
  /** @type {string[][]} 本次候选的宿主命令。 */
  const calls = [];
  const runner = {
    ...base,
    /** @param {string[]} args 固定查询。 @param {boolean} show 是否显示输出。 @param {number} timeout 单次期限。 */
    run(args, show, timeout) {
      calls.push(args);
      const end = args.at(-1);
      if (
        (args[0] === "image" && args[1] === "inspect" && end === dual.image.imageId) ||
        (args[0] === "container" && args[1] === "ls" && end === "name=" + nativeName)
      ) {
        return { stderr: "", ...dual.run(args, show, timeout) };
      }
      return fresh.run(args, show, timeout);
    },
    startPiped() {
      assert.fail("未批准不得启动任何容器");
    },
  };
  return { dual, fresh, runner, calls };
}

void test("固定双容器接线在真实资源创建前核验镜像和空名册并拒绝未批准操作", async () => {
  const f = dualLabFixture();
  await assert.rejects(runGatewayTrustDbDualLab(f.runner, f.dual.image), /镜像风险与独立操作审批/u);
  assert.ok(f.calls.some((args) => args.at(-1) === target.image));
  assert.equal(f.calls.filter((args) => args.at(-1) === f.dual.image.imageId).length, 2);
  assert.equal(f.calls.filter((args) => args.at(-1) === "name=" + nativeName).length, 2);
  assert.ok(f.calls.every((args) => args[0] === "info" || ["ls", "inspect"].includes(args[1])));
  assert.equal(f.fresh.state.network, null);
  assert.equal(f.fresh.state.volume, null);
  assert.equal(f.fresh.state.container, null);
});

void test("固定双容器接线拒绝同名工具、镜像漂移及复制的镜像审核对象", async () => {
  for (const mode of ["同名工具", "镜像漂移", "复制对象"]) {
    const f = dualLabFixture();
    f.dual.state.foreignName = mode === "同名工具";
    f.dual.state.changedImage = mode === "镜像漂移";
    const image = mode === "复制对象" ? Object.freeze({ ...f.dual.image }) : f.dual.image;
    await assert.rejects(runGatewayTrustDbDualLab(f.runner, image), /固定双镜像及空资源预检/u);
    assert.ok(f.calls.every((args) => args[0] === "info" || ["ls", "inspect"].includes(args[1])));
    assert.equal(f.fresh.state.network, null);
    assert.equal(f.fresh.state.volume, null);
    assert.equal(f.fresh.state.container, null);
  }
});

void test("真实双容器入口不能从其他进程入口直接申请审批", async () => {
  await assert.rejects(runGatewayTrustDbDualLabApproved(), /仅允许固定实验入口单次执行/u);
});

void test("原候选入口不接受调用方注入审批且不创建任何资源", async () => {
  const f = dualLabFixture();
  let invoked = false;
  const externalApproval = {
    assertReady() {
      invoked = true;
    },
  };
  await assert.rejects(
    Reflect.apply(runGatewayTrustDbDualLab, undefined, [f.runner, f.dual.image, externalApproval]),
    /镜像风险与独立操作审批/u,
  );
  assert.equal(invoked, false);
  assert.ok(f.calls.every((args) => args[0] === "info" || ["ls", "inspect"].includes(args[1])));
  assert.equal(f.fresh.state.network, null);
  assert.equal(f.fresh.state.volume, null);
  assert.equal(f.fresh.state.container, null);
});

/** @param {"running" | "exited"} state 初始保留数据库状态。 @param {boolean} [failedProbe] 已退出的失败探针。 */
function retainedDualReaderFixture(state = "running", failedProbe = false) {
  const f = dualFixture();
  f.materialize();
  setRetainedFixtureState(f.f, state);
  f.f.state.container.ports = state === "running" ? { "5432/tcp": null } : null;
  const life = {
    pid: state === "running" ? 123 : 0,
    finishedAt: state === "running" ? "0001-01-01T00:00:00Z" : "2026-12-12T00:00:00Z",
    exitCode: 0,
    oomKilled: false,
    errorFree: true,
    autoRemove: false,
    exposedPorts: { "5432/tcp": {} },
  };
  const externalId = "f".repeat(64);
  const external = {
    id: externalId,
    networkMode: "bridge",
    networks: { bridge: { NetworkID: "9".repeat(64) } },
    pidMode: "",
    ipcMode: "private",
    volumesFrom: /** @type {string[] | null} 外部卷来源。 */ (null),
    links: /** @type {string[] | null} 外部链接。 */ (null),
  };
  const networkSource = {
    Id: containerId,
    StartedAt: createdAt,
    Hostname: containerId.slice(0, 12),
    Domainname: "",
    HostnamePath: "/固定数据库/hostname",
    HostsPath: "/固定数据库/hosts",
    ResolvConfPath: "/固定数据库/resolv.conf",
  };
  const failedIdentity = {
    creationId: f.f.state.creation,
    volumeCreatedAt: f.f.state.volume.createdAt,
    toolStartedAt: "2026-12-10T00:00:00Z",
    toolFinishedAt: "2026-12-10T00:00:02.6Z",
    buildReportDigest: "sha256:" + "8".repeat(64),
  };
  const expected = {
    databaseId: containerId,
    toolId: nativeId,
    networkId,
    startedAt: createdAt,
    pid: 123,
    failedProbe: failedProbe ? failedIdentity : undefined,
  };
  if (failedProbe) {
    assert.ok(f.state.tool);
    Object.assign(f.state.tool.State, {
      Status: "exited",
      StartedAt: failedIdentity.toolStartedAt,
      FinishedAt: failedIdentity.toolFinishedAt,
      ExitCode: 1,
    });
    Object.assign(f.state.tool.Config, {
      Hostname: networkSource.Hostname,
      Domainname: networkSource.Domainname,
    });
    Object.assign(f.state.tool, {
      HostnamePath: networkSource.HostnamePath,
      HostsPath: networkSource.HostsPath,
      ResolvConfPath: networkSource.ResolvConfPath,
    });
  }
  const options = {
    process: "postgres",
    evidenceDrift: false,
    externalPresent: true,
    volumeDriftAfterTool: false,
  };
  /** @type {string[][]} 实际编排调用记录。 */
  const calls = [];
  /** @type {string[][]} 仅实际变更命令记录。 */
  const mutations = [];
  let evidenceReads = 0;
  /** @type {Parameters<typeof createGatewayTrustDualRetirementReader>[0]} 固定本机替身端口。 */
  const run = (args, show, timeout) => {
    calls.push(args);
    assert.equal(show, false);
    assert.equal(timeout, 30000);
    const [kind, action] = args;
    if (kind === "container" && action === "ls" && args.length === 5) {
      return {
        status: 0,
        stdout: [
          ...(f.f.state.container ? [containerId] : []),
          ...(f.state.tool ? [nativeId] : []),
          ...(options.externalPresent ? [externalId] : []),
        ].join("\n"),
      };
    }
    if (
      kind === "container" &&
      action === "inspect" &&
      args[3].includes(".HostConfig.VolumesFrom")
    ) {
      assert.deepEqual(args.slice(4), [externalId]);
      assert.doesNotMatch(args[3], /Config.Env|Config.Cmd|Args|LogPath/u);
      return { status: 0, stdout: JSON.stringify(external) };
    }
    if (
      kind === "container" &&
      action === "inspect" &&
      args[3].includes(".State.Pid") &&
      args.at(-1) === containerId
    ) {
      assert.ok(f.f.state.container);
      return {
        status: 0,
        stdout: JSON.stringify({
          id: containerId,
          status: f.f.state.container.status,
          running: f.f.state.container.running,
          startedAt: f.f.state.container.startedAt,
          ...life,
        }),
      };
    }
    if (
      kind === "container" &&
      action === "inspect" &&
      args[3].includes(".HostnamePath") &&
      args.at(-1) === containerId
    ) {
      assert.ok(f.f.state.container);
      return {
        status: 0,
        stdout: JSON.stringify({
          ...networkSource,
          Status: f.f.state.container.status,
          Running: f.f.state.container.running,
        }),
      };
    }
    if (kind === "container" && action === "top") {
      assert.deepEqual(args, ["container", "top", containerId, "-eo", "pid,comm"]);
      return {
        status: 0,
        stdout: "PID   COMMAND\n123   " + options.process + "\n456   postgres\n",
      };
    }
    if (["kill", "wait", "rm"].includes(action)) {
      mutations.push(args);
      if (action === "kill") {
        assert.deepEqual(args, ["container", "kill", "--signal", "SIGINT", containerId]);
        setRetainedFixtureState(f.f, "exited");
        f.f.state.container.ports = null;
        life.pid = 0;
        life.finishedAt = "2026-12-12T00:00:00Z";
        return { status: 0, stdout: containerId };
      }
      if (action === "wait") {
        assert.deepEqual(args, ["container", "wait", containerId]);
        return { status: 0, stdout: "0" };
      }
      if (kind === "container" && args[2] === nativeId) {
        assert.equal(f.state.tool?.State.Status, failedProbe ? "exited" : "created");
        f.state.tool = null;
        if (options.volumeDriftAfterTool) f.f.state.volume.createdAt = "2026-12-12T00:00:00Z";
      } else if (kind === "container" && args[2] === containerId) {
        assert.equal(f.state.tool, null);
        assert.equal(f.f.state.container.status, "exited");
        f.f.state.container = null;
      } else if (kind === "volume") {
        assert.equal(args[2], target.volume);
        assert.equal(f.f.state.container, null);
        f.f.state.volume = null;
      } else if (kind === "network") {
        assert.equal(args[2], networkId);
        assert.equal(f.f.state.volume, null);
        f.f.state.network = null;
      } else assert.fail("禁止修改其他资源");
      assert.equal(args.length, 3);
      return { status: 0, stdout: args[2] };
    }
    return f.run(args, show, timeout);
  };
  const newPorts = () => ({
    read: createGatewayTrustDualRetirementReader(
      run,
      f.image,
      expected,
      "sha256:" + "8".repeat(64),
      () => {
        evidenceReads++;
        if (options.evidenceDrift) throw new Error("模拟秘密");
      },
    ),
    /** @param {string[]} args 固定编排命令。 */
    command: (args) => {
      const result = run(args, false, 30000);
      assert.equal(result.status, 0);
      return result.stdout.trim();
    },
  });
  return {
    f,
    life,
    external,
    expected,
    networkSource,
    failedIdentity,
    options,
    calls,
    mutations,
    newPorts,
    evidenceReads: () => evidenceReads,
  };
}

void test("双容器实际宿主替身只读计划及独立停止再退役保留固定镜像和原构建证据", () => {
  const f = retainedDualReaderFixture();
  const plan = executeGatewayTrustDualRetirement(["--plan-stop"], f.newPorts());
  assert.ok("stopFingerprint" in plan);
  assert.equal(plan.databaseId, containerId);
  assert.equal(plan.toolId, nativeId);
  assert.equal(plan.networkId, networkId);
  assert.deepEqual(f.mutations, []);
  assert.doesNotMatch(JSON.stringify(plan), /模拟秘密|\/var\/lib\/docker/u);
  const stopped = executeGatewayTrustDualRetirement(
    ["--stop", "--confirm-stop-retained-dual-lab", plan.stopFingerprint],
    f.newPorts(),
  );
  assert.equal(stopped.status, "GATEWAY_TRUST_DUAL_RETAINED_LAB_STOPPED");
  assert.ok(f.f.state.tool && f.f.f.state.container && f.f.f.state.volume && f.f.f.state.network);
  const retirement = executeGatewayTrustDualRetirement(["--plan-retirement"], f.newPorts());
  assert.ok("retirementFingerprint" in retirement);
  const removed = executeGatewayTrustDualRetirement(
    ["--retire", "--confirm-delete-disposable-retained-dual-lab", retirement.retirementFingerprint],
    f.newPorts(),
  );
  assert.equal(removed.status, "GATEWAY_TRUST_DUAL_RETAINED_LAB_REMOVED");
  assert.deepEqual(f.mutations, [
    ["container", "kill", "--signal", "SIGINT", containerId],
    ["container", "wait", containerId],
    ["container", "rm", nativeId],
    ["container", "rm", containerId],
    ["volume", "rm", target.volume],
    ["network", "rm", networkId],
  ]);
  assert.equal(f.f.state.tool, null);
  assert.equal(f.f.f.state.container, null);
  assert.equal(f.f.f.state.volume, null);
  assert.equal(f.f.f.state.network, null);
  assert.equal(removed.databaseAdmissionPassed, false);
  assert.equal(removed.productionAdmitted, false);
  assert.ok(f.evidenceReads() > 4);
});

void test("双容器退役宿主读取器拒绝原完整容器或网络标识及主进程代次变化", () => {
  for (const change of [
    { databaseId: "1".repeat(64) },
    { toolId: "2".repeat(64) },
    { networkId: "3".repeat(64) },
    { startedAt: "2026-12-10T00:00:00Z" },
    { pid: 124 },
  ]) {
    const f = retainedDualReaderFixture();
    Object.assign(f.expected, change);
    assert.throws(
      () => executeGatewayTrustDualRetirement(["--plan-stop"], f.newPorts()),
      /固定现场复核/u,
    );
    assert.deepEqual(f.mutations, []);
  }
  const f = retainedDualReaderFixture();
  f.options.process = "bash";
  assert.throws(
    () => executeGatewayTrustDualRetirement(["--plan-stop"], f.newPorts()),
    /固定现场复核/u,
  );
  assert.deepEqual(f.mutations, []);
});

void test("外部容器网络、共享命名空间、链接或卷来源引用全部在操作前拒绝", () => {
  for (const change of [
    { networkMode: "container:" + containerId },
    { networkMode: "container:" + target.container },
    { pidMode: "container:" + nativeId.slice(0, 12) },
    { ipcMode: "container:" + nativeName },
    { networkMode: target.network },
    { networks: { other: { NetworkID: networkId } } },
    { volumesFrom: [target.container + ":ro"] },
    { links: ["/" + nativeName + ":/别名"] },
  ]) {
    const f = retainedDualReaderFixture();
    Object.assign(f.external, change);
    assert.throws(
      () => executeGatewayTrustDualRetirement(["--plan-stop"], f.newPorts()),
      /固定现场复核/u,
    );
    assert.deepEqual(f.mutations, []);
  }
});

void test("双容器宿主退役拒绝原构建回执、工具实际镜像和停止态或端口漂移", () => {
  const a = retainedDualReaderFixture();
  a.options.evidenceDrift = true;
  assert.throws(
    () => executeGatewayTrustDualRetirement(["--plan-stop"], a.newPorts()),
    /固定现场复核/u,
  );
  const b = retainedDualReaderFixture();
  b.f.state.changedImage = true;
  assert.throws(
    () => executeGatewayTrustDualRetirement(["--plan-stop"], b.newPorts()),
    /固定现场复核/u,
  );
  const c = retainedDualReaderFixture();
  assert.ok(c.f.state.tool);
  c.f.state.tool.State.StartedAt = createdAt;
  assert.throws(
    () => executeGatewayTrustDualRetirement(["--plan-stop"], c.newPorts()),
    /固定现场复核/u,
  );
  const d = retainedDualReaderFixture();
  d.f.f.state.container.ports = { "5433/tcp": null };
  assert.throws(
    () => executeGatewayTrustDualRetirement(["--plan-stop"], d.newPorts()),
    /固定现场复核/u,
  );
  for (const f of [a, b, c, d]) assert.deepEqual(f.mutations, []);
});

void test("实际宿主退役删除工具后若专用卷创建代次变化则保留数据库和网络", () => {
  const f = retainedDualReaderFixture("exited");
  const plan = executeGatewayTrustDualRetirement(["--plan-retirement"], f.newPorts());
  assert.ok("retirementFingerprint" in plan);
  f.options.volumeDriftAfterTool = true;
  assert.throws(
    () =>
      executeGatewayTrustDualRetirement(
        ["--retire", "--confirm-delete-disposable-retained-dual-lab", plan.retirementFingerprint],
        f.newPorts(),
      ),
    /专用未启动工具删除后复核/u,
  );
  assert.deepEqual(f.mutations, [["container", "rm", nativeId]]);
  assert.ok(f.f.f.state.container && f.f.f.state.volume && f.f.f.state.network);
});

void test("真实双容器退役 CLI 拒绝缺失确认且正确计划空报告不触及 Docker", () => {
  const entry = fileURLToPath(
    new URL("./gateway-trust-db-dual-retirement-cli.mjs", import.meta.url),
  );
  for (const args of [["--stop"], ["--plan-stop", "额外参数"], ["--plan-stop"]]) {
    const result = spawnSync(process.execPath, [entry, ...args], {
      input: "",
      encoding: "utf8",
      timeout: 10000,
      windowsHide: true,
      shell: false,
    });
    assert.equal(result.error, undefined);
    assert.equal(result.signal, null);
    assert.equal(result.status, 1);
    assert.equal(result.stdout, "");
    const validWindowsPlan =
      process.platform === "win32" && args.length === 1 && args[0] === "--plan-stop";
    assert.equal(
      result.stderr.trim(),
      validWindowsPlan
        ? "可信采集双容器独立处置未完成：独立原构建报告；保留现场，禁止重试或自动删除"
        : "可信采集双容器独立处置未执行：需要固定操作、独立确认及 Windows 本机环境",
    );
  }
});

void test("本代失败探针宿主替身独立停止及四阶段退役不恢复旧登记", () => {
  const f = retainedDualReaderFixture("running", true);
  const mode = "failed-probe";
  const plan = executeGatewayTrustDualRetirement(["--plan-stop"], f.newPorts(), mode);
  assert.ok("stopFingerprint" in plan);
  assert.equal(plan.toolDisposition, "FAILED_PROBE_EXITED");
  assert.equal(plan.toolExitCode, 1);
  assert.equal(plan.creationId, f.failedIdentity.creationId);
  assert.deepEqual(f.mutations, []);
  assert.doesNotMatch(JSON.stringify(plan), /固定数据库|模拟秘密/u);
  const stopped = executeGatewayTrustDualRetirement(
    ["--stop", "--confirm-stop-retained-failed-probe-lab", plan.stopFingerprint],
    f.newPorts(),
    mode,
  );
  assert.equal(stopped.toolNeverStarted, false);
  assert.ok(f.f.state.tool && f.f.f.state.container && f.f.f.state.volume && f.f.f.state.network);
  const retirement = executeGatewayTrustDualRetirement(["--plan-retirement"], f.newPorts(), mode);
  assert.ok("retirementFingerprint" in retirement);
  assert.notEqual(plan.stopFingerprint, retirement.retirementFingerprint);
  const removed = executeGatewayTrustDualRetirement(
    [
      "--retire",
      "--confirm-delete-disposable-retained-failed-probe-lab",
      retirement.retirementFingerprint,
    ],
    f.newPorts(),
    mode,
  );
  assert.deepEqual(f.mutations, [
    ["container", "kill", "--signal", "SIGINT", containerId],
    ["container", "wait", containerId],
    ["container", "rm", nativeId],
    ["container", "rm", containerId],
    ["volume", "rm", target.volume],
    ["network", "rm", networkId],
  ]);
  assert.equal(removed.toolExitCode, 1);
  assert.equal(removed.resourcesRemoved, true);
  assert.equal(removed.recordRecreated, false);
  assert.equal(removed.productionAdmitted, false);
});

void test("本代处置拒绝错创建标签、卷时间、原回执、工具代次和共享网络来源", () => {
  const mode = "failed-probe";
  for (const kind of ["标签", "卷时间", "原回执", "工具代次", "网络来源", "外部引用"]) {
    const f = retainedDualReaderFixture("running", true);
    if (kind === "标签") f.failedIdentity.creationId = "f".repeat(32);
    if (kind === "卷时间") f.failedIdentity.volumeCreatedAt = "2026-12-11T00:00:00Z";
    if (kind === "原回执") f.failedIdentity.buildReportDigest = "sha256:" + "9".repeat(64);
    if (kind === "工具代次") f.failedIdentity.toolFinishedAt = "2026-12-11T00:00:00Z";
    if (kind === "网络来源") f.networkSource.HostsPath = "/其他/hosts";
    if (kind === "外部引用") f.external.networkMode = "container:" + nativeId;
    assert.throws(
      () => executeGatewayTrustDualRetirement(["--plan-stop"], f.newPorts(), mode),
      /可信采集/u,
    );
    assert.deepEqual(f.mutations, []);
  }
  const f = retainedDualReaderFixture("running", true);
  assert.throws(
    () => executeGatewayTrustDualRetirement(["--plan-stop"], f.newPorts()),
    /固定现场复核/u,
  );
  assert.deepEqual(f.mutations, []);
});

void test("失败探针实际退役入口拒绝旧确认、任意身份参数及空原报告", () => {
  const entry = fileURLToPath(
    new URL("./gateway-trust-db-dual-retirement-cli.mjs", import.meta.url),
  );
  for (const args of [
    ["--failed-probe", "--stop", "--confirm-stop-retained-dual-lab", "a".repeat(64)],
    ["--failed-probe", "--plan-stop", containerId],
    ["--failed-probe", "--plan-stop"],
  ]) {
    const result = spawnSync(process.execPath, [entry, ...args], {
      input: "",
      encoding: "utf8",
      timeout: 10000,
      windowsHide: true,
      shell: false,
    });
    assert.equal(result.error, undefined);
    assert.equal(result.signal, null);
    assert.equal(result.status, 1);
    assert.equal(result.stdout, "");
    const validWindowsPlan = process.platform === "win32" && args.length === 2;
    assert.equal(
      result.stderr.trim(),
      validWindowsPlan
        ? "可信采集双容器独立处置未完成：独立原构建报告；保留现场，禁止重试或自动删除"
        : "可信采集双容器独立处置未执行：需要固定操作、独立确认及 Windows 本机环境",
    );
  }
});

void test("复验失败探针真实入口只接受固定代次参数且空报告不触及 Docker", () => {
  const entry = fileURLToPath(
    new URL("./gateway-trust-db-dual-retirement-cli.mjs", import.meta.url),
  );
  const scope = "--failed-probe-recheck";
  for (const args of [
    [scope, "--stop", "--confirm-stop-retained-dual-lab", "a".repeat(64)],
    [scope, "--plan-stop", containerId],
    [scope, "--plan-stop"],
    [scope, "--plan-retirement"],
  ]) {
    const result = spawnSync(process.execPath, [entry, ...args], {
      input: "",
      encoding: "utf8",
      timeout: 10000,
      windowsHide: true,
      shell: false,
    });
    assert.equal(result.error, undefined);
    assert.equal(result.signal, null);
    assert.equal(result.status, 1);
    assert.equal(result.stdout, "");
    const validWindowsPlan = process.platform === "win32" && args.length === 2;
    assert.equal(
      result.stderr.trim(),
      validWindowsPlan
        ? "可信采集双容器独立处置未完成：独立原构建报告；保留现场，禁止重试或自动删除"
        : "可信采集双容器独立处置未执行：需要固定操作、独立确认及 Windows 本机环境",
    );
  }
});

void test("HostConfig 本代真实入口拒绝混合代次及空报告且不进入 Docker", () => {
  const entry = fileURLToPath(
    new URL("./gateway-trust-db-dual-retirement-cli.mjs", import.meta.url),
  );
  const scope = "--failed-probe-hostconfig";
  for (const args of [
    [scope, "--stop", "--confirm-stop-retained-dual-lab", "a".repeat(64)],
    [scope, "--plan-stop", containerId],
    [scope, "--failed-probe-recheck", "--plan-stop"],
    ["--failed-probe-recheck", scope, "--plan-stop"],
    [scope, "--plan-stop"],
    [scope, "--plan-retirement"],
  ]) {
    const result = spawnSync(process.execPath, [entry, ...args], {
      input: "",
      encoding: "utf8",
      timeout: 10000,
      windowsHide: true,
      shell: false,
    });
    assert.equal(result.error, undefined);
    assert.equal(result.signal, null);
    assert.equal(result.status, 1);
    assert.equal(result.stdout, "");
    const validWindowsPlan = process.platform === "win32" && args.length === 2;
    assert.equal(
      result.stderr.trim(),
      validWindowsPlan
        ? "可信采集双容器独立处置未完成：独立原构建报告；保留现场，禁止重试或自动删除"
        : "可信采集双容器独立处置未执行：需要固定操作、独立确认及 Windows 本机环境",
    );
  }
});
