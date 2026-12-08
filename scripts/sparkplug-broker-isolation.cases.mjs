import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  createSparkplugStoppedPlan,
  runSparkplugStoppedCheck,
  sparkplugStoppedArguments,
  verifySparkplugStoppedIsolation,
} from "./sparkplug-broker-isolation.mjs";

import { SPARKPLUG_CREDENTIAL_TARGET } from "./sparkplug-broker-mount.mjs";

const SESSION = "a".repeat(32);
const NETWORK = "b".repeat(64);
const CONTAINER = "c".repeat(64);
const IMAGE = {
  imageId: "sha256:" + "d".repeat(64),
  platformManifestDigest: "sha256:" + "e".repeat(64),
  env: ["HOME=/opt/hivemq"],
};
const PLAN = createSparkplugStoppedPlan(SESSION, IMAGE.imageId);

function model() {
  return {
    network: {
      Id: NETWORK,
      Name: PLAN.networkName,
      Labels: { ...PLAN.labels },
      Driver: "bridge",
      Scope: "local",
      Internal: true,
      Ingress: false,
      Attachable: false,
      EnableIPv6: false,
      EnableIPv4: true,
      Options: {},
      Containers: {},
    },
    container: {
      Id: CONTAINER,
      Name: "/" + PLAN.containerName,
      Image: IMAGE.imageId,
      ImageManifestDescriptor: { digest: IMAGE.platformManifestDigest },
      State: {
        Status: "created",
        Running: false,
        Paused: false,
        Restarting: false,
        Dead: false,
        Pid: 0,
        OOMKilled: false,
        StartedAt: "0001-01-01T00:00:00Z",
      },
      Config: {
        Image: IMAGE.imageId,
        Labels: { ...PLAN.labels },
        User: "10000:10000",
        WorkingDir: "/opt/hivemq",
        Entrypoint: ["/bin/false"],
        Cmd: null,
        Env: [...IMAGE.env],
        Volumes: null,
        ExposedPorts: null,
        Healthcheck: { Test: ["NONE"] },
      },
      HostConfig: {
        ReadonlyRootfs: true,
        Privileged: false,
        Init: true,
        PublishAllPorts: false,
        AutoRemove: false,
        NetworkMode: PLAN.networkName,
        CapDrop: ["ALL"],
        SecurityOpt: ["no-new-privileges"],
        Memory: 536870912,
        MemorySwap: 536870912,
        NanoCpus: 1000000000,
        PidsLimit: 128,
        RestartPolicy: { Name: "no", MaximumRetryCount: 0 },
        Runtime: "runc",
        LogConfig: { Type: "none" },
        Tmpfs: {
          "/tmp": "rw,noexec,nosuid,nodev,size=32m,mode=1777",
          "/opt/hivemq/data": "rw,noexec,nosuid,nodev,size=64m,mode=0700,uid=10000,gid=10000",
          "/opt/hivemq/log": "rw,noexec,nosuid,nodev,size=32m,mode=0700,uid=10000,gid=10000",
        },
        PidMode: "",
        UTSMode: "",
        IpcMode: "private",
        CgroupnsMode: "private",
        UsernsMode: "",
      },
      NetworkSettings: { Ports: {}, Networks: { [PLAN.networkName]: { NetworkID: "" } } },
      Mounts: [],
    },
  };
}

/** @param {{residual?: boolean, failedNetwork?: boolean, failedContainer?: boolean, failedRemove?: boolean, invalidList?: boolean}} options - 可控命令故障。
 * @param {string | null} [credentialSource] - 独立凭据挂载来源。 */
function fixture(options = {}, credentialSource = null) {
  const values = model();
  const calls = [];
  let network = false;
  let container = false;
  const run = (args) => {
    calls.push([...args]);
    const [kind, action] = args;
    const ok = (stdout = "") => ({ status: 0, stdout });
    if (kind === "info") return ok("x86_64\n");
    if (action === "ls") {
      if (options.invalidList) return ok("不合法资源标识");
      if (options.residual && kind === "container") return ok(CONTAINER);
      return ok(
        kind === "container" && container
          ? CONTAINER
          : kind === "network" && network
            ? NETWORK
            : "",
      );
    }
    if (kind === "network" && action === "create") {
      assert.deepEqual(args, sparkplugStoppedArguments(PLAN).network);
      network = true;
      return options.failedNetwork ? { status: 1, stdout: "不应输出的第三方诊断" } : ok(NETWORK);
    }
    if (kind === "container" && action === "create") {
      assert.deepEqual(args, sparkplugStoppedArguments(PLAN, credentialSource).container);
      container = true;
      return options.failedContainer
        ? { status: 1, stdout: "不应输出的第三方诊断" }
        : ok(CONTAINER);
    }
    if (action === "inspect")
      return ok(JSON.stringify(kind === "network" ? values.network : values.container));
    if (kind === "container" && action === "rm") {
      assert.deepEqual(args, ["container", "rm", CONTAINER]);
      if (options.failedRemove) return { status: 1, stdout: "不应输出的第三方诊断" };
      container = false;
      return ok(CONTAINER);
    }
    if (kind === "network" && action === "rm") {
      assert.deepEqual(args, ["network", "rm", NETWORK]);
      assert.equal(container, false);
      network = false;
      return ok(NETWORK);
    }
    return assert.fail("出现白名单外的命令");
  };
  return { values, calls, run, remaining: () => ({ network, container }) };
}

void test("Sparkplug 停止态参数固定拒绝启动且禁止拉取和端口宿主挂载", () => {
  const { network, container } = sparkplugStoppedArguments(PLAN);
  assert.deepEqual(network.slice(0, 5), [
    "network",
    "create",
    "--driver=bridge",
    "--internal",
    "--ipv6=false",
  ]);
  assert.ok(network.includes("--ipv4=true"));
  assert.equal(container.at(-1), IMAGE.imageId);
  for (const option of [
    "--pull=never",
    "--entrypoint=/bin/false",
    "--read-only",
    "--cap-drop=ALL",
    "--no-healthcheck",
    "--log-driver=none",
  ])
    assert.ok(container.includes(option));
  assert.ok(
    !container.some((arg) => /^(?:--publish|--volume|--mount|--env|--privileged)/u.test(arg)),
  );
  assert.throws(() => createSparkplugStoppedPlan("--非法", IMAGE.imageId), /会话或镜像身份无效/u);
  assert.throws(() => createSparkplugStoppedPlan(SESSION, "latest"), /会话或镜像身份无效/u);
});

void test("Sparkplug 停止态成功后精确回收且不宣告运行安全", () => {
  const f = fixture();
  const report = runSparkplugStoppedCheck(f.run, IMAGE, SESSION);
  assert.equal(report.status, "SPARKPLUG_BROKER_STOPPED_ISOLATION_VERIFIED");
  assert.equal(report.containersCreated, 1);
  assert.equal(report.networksCreated, 1);
  assert.equal(report.resourcesReclaimed, true);
  assert.equal(report.stoppedIsolationVerified, true);
  assert.equal(report.runtimeIsolationVerified, false);
  assert.equal(report.secretFilesCreated, false);
  assert.equal(report.imageSecurityVerified, false);
  assert.equal(report.licenseReviewComplete, false);
  assert.equal(report.extensionCompatibilityVerified, false);
  assert.equal(report.startupAdmitted, false);
  assert.equal(report.brokerStarted, false);
  assert.deepEqual(f.remaining(), { network: false, container: false });
  assert.deepEqual(
    f.calls.filter((args) => args[1] === "rm"),
    [
      ["container", "rm", CONTAINER],
      ["network", "rm", NETWORK],
    ],
  );
  assert.ok(
    f.calls.every(
      (args) => !args.includes("start") && !args.includes("run") && !args.includes("pull"),
    ),
  );
});

void test("Sparkplug 旧残留或非法资源列表阻断任何创建及删除", () => {
  for (const options of [{ residual: true }, { invalidList: true }]) {
    const f = fixture(options);
    assert.throws(() => runSparkplugStoppedCheck(f.run, IMAGE, SESSION), /资源残留|列表格式无效/u);
    assert.ok(f.calls.every((args) => args[1] !== "create" && args[1] !== "rm"));
  }
});

void test("Sparkplug 非 internal 网络在创建容器前拒绝并回收本次网络", () => {
  const f = fixture();
  f.values.network.Internal = false;
  assert.throws(() => runSparkplugStoppedCheck(f.run, IMAGE, SESSION), /独立网络身份或隔离不匹配/u);
  assert.ok(!f.calls.some((args) => args[0] === "container" && args[1] === "create"));
  assert.deepEqual(f.remaining(), { network: false, container: false });
});

void test("Sparkplug 创建响应丢失后只回收唯一已核实的本次资源并保留失败", () => {
  for (const options of [{ failedNetwork: true }, { failedContainer: true }]) {
    const f = fixture(options);
    assert.throws(
      () => runSparkplugStoppedCheck(f.run, IMAGE, SESSION),
      (error) => {
        assert.ok(error instanceof Error);
        assert.match(error.message, /创建未确认完成/u);
        assert.doesNotMatch(error.message, /第三方诊断/u);
        return true;
      },
    );
    assert.deepEqual(f.remaining(), { network: false, container: false });
  }
});

void test("Sparkplug 不允许已启动或平台清单漂移的容器进入回收白名单", () => {
  for (const mode of ["running", "manifest", "label"]) {
    const f = fixture();
    if (mode === "running") {
      f.values.container.State.Status = "running";
      f.values.container.State.Running = true;
    }
    if (mode === "manifest")
      f.values.container.ImageManifestDescriptor.digest = "sha256:" + "f".repeat(64);
    if (mode === "label")
      f.values.container.Config.Labels["org.adui.scada.sparkplug.session"] = "f".repeat(32);
    assert.throws(() => runSparkplugStoppedCheck(f.run, IMAGE, SESSION), /容器回收未确认/u);
    assert.ok(f.calls.every((args) => args[1] !== "rm"));
    assert.deepEqual(f.remaining(), { network: true, container: true });
  }
});

void test("Sparkplug 隔离配置漂移拒绝成功并回收仍属于本次的未启动资源", () => {
  const f = fixture();
  f.values.container.HostConfig.Privileged = true;
  assert.throws(
    () => runSparkplugStoppedCheck(f.run, IMAGE, SESSION),
    /容器权限、资源限制或临时目录不匹配/u,
  );
  assert.deepEqual(f.remaining(), { network: false, container: false });
});

void test("Sparkplug 容器回收失败不得继续删除仍关联的网络", () => {
  const f = fixture({ failedRemove: true });
  assert.throws(
    () => runSparkplugStoppedCheck(f.run, IMAGE, SESSION),
    /容器回收未确认.*网络回收未确认.*残留查询未确认/u,
  );
  assert.ok(!f.calls.some((args) => args[0] === "network" && args[1] === "rm"));
  assert.deepEqual(f.remaining(), { network: true, container: true });
});

void test("Sparkplug 创建态检查拒绝额外宿主连接与挂载及配置漂移", () => {
  const valid = model();
  verifySparkplugStoppedIsolation(PLAN, valid.network, valid.container, NETWORK, CONTAINER, IMAGE);
  const changes = [
    (f) => {
      f.container.HostConfig.PortBindings = { "1883/tcp": [{ HostPort: "1883" }] };
    },
    (f) => {
      f.container.HostConfig.Binds = ["/var/run/docker.sock:/var/run/docker.sock"];
    },
    (f) => {
      f.container.HostConfig.PidMode = "host";
    },
    (f) => {
      f.container.HostConfig.CapDrop = [];
    },
    (f) => {
      f.container.HostConfig.SecurityOpt = ["seccomp=unconfined"];
    },
    (f) => {
      f.container.HostConfig.Memory = 0;
    },
    (f) => {
      f.container.Config.Entrypoint = ["java"];
    },
    (f) => {
      f.container.Config.Env.push("额外=值");
    },
    (f) => {
      f.container.NetworkSettings.Networks["其他"] = { NetworkID: NETWORK };
    },
    (f) => {
      f.container.Mounts.push({ Type: "bind", Destination: "/tmp" });
    },
    (f) => {
      f.network.Containers = { ["f".repeat(64)]: {} };
    },
  ];
  for (const change of changes) {
    const f = model();
    change(f);
    assert.throws(
      () =>
        verifySparkplugStoppedIsolation(PLAN, f.network, f.container, NETWORK, CONTAINER, IMAGE),
      /停止态验收失败/u,
    );
  }
});

void test("Sparkplug 真实停止态入口拒绝缺失或附加确认参数", () => {
  const entry = fileURLToPath(new URL("./sparkplug-broker-isolation.mjs", import.meta.url));
  for (const args of [[], ["--confirm-sparkplug-stopped-only", "其他"]]) {
    const result = spawnSync(process.execPath, [entry, ...args], { encoding: "utf8" });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /需要唯一固定停止态确认参数/u);
  }
});

void test("Sparkplug 兼容文档明确的默认 MTU 和端口绑定且不改变隔离约束", () => {
  for (const options of [
    {},
    { "com.docker.network.driver.mtu": "0" },
    {
      "com.docker.network.driver.mtu": "1234",
      "com.docker.network.bridge.host_binding_ipv4": "127.0.0.1",
    },
    {
      "com.docker.network.driver.mtu": "1500",
      "com.docker.network.bridge.host_binding_ipv4": "0.0.0.0",
    },
  ]) {
    const f = fixture();
    f.values.network.Options = options;
    const report = runSparkplugStoppedCheck(f.run, IMAGE, SESSION);
    assert.equal(report.stoppedIsolationVerified, true);
    assert.equal(report.startupAdmitted, false);
    assert.deepEqual(f.remaining(), { network: false, container: false });
  }
});

void test("Sparkplug 网络选项仅放行已审核值且诊断不泄露外部字段和值", () => {
  const changes = [
    { options: { "com.docker.network.driver.mtu": "575" }, field: "Options.MTU" },
    { options: { "com.docker.network.driver.mtu": "65536" }, field: "Options.MTU" },
    { options: { "com.docker.network.driver.mtu": "异常敏感值" }, field: "Options.MTU" },
    { options: { "com.docker.network.driver.mtu": 1500 }, field: "Options.MTU" },
    {
      options: { "com.docker.network.bridge.host_binding_ipv4": "异常敏感值" },
      field: "Options.host_binding_ipv4",
    },
    {
      options: { "com.docker.network.bridge.gateway_mode_ipv4": "nat-unprotected" },
      field: "Options.未知选项",
    },
    { options: { 异常敏感键: "异常敏感值" }, field: "Options.未知选项" },
    { options: [], field: "Options.结构" },
  ];
  for (const { options, field } of changes) {
    const f = fixture();
    Object.assign(f.values.network, { Options: options });
    assert.throws(
      () => runSparkplugStoppedCheck(f.run, IMAGE, SESSION),
      (error) => {
        assert.ok(error instanceof Error);
        assert.equal(error.message, "Sparkplug 停止态验收失败：独立网络身份或隔离不匹配：" + field);
        assert.doesNotMatch(error.message, /异常敏感|nat-unprotected/u);
        return true;
      },
    );
    assert.ok(!f.calls.some((args) => args[0] === "container" && args[1] === "create"));
    assert.deepEqual(f.remaining(), { network: false, container: false });
  }
});

void test("Sparkplug 网络隔离字段漂移逐项诊断且禁止创建容器", () => {
  for (const { change, field } of [
    { change: { Internal: false }, field: "Internal" },
    { change: { Driver: "host" }, field: "Driver" },
    { change: { Scope: "swarm" }, field: "Scope" },
    { change: { Ingress: true }, field: "Ingress" },
    { change: { Attachable: true }, field: "Attachable" },
    { change: { EnableIPv6: true }, field: "EnableIPv6" },
    { change: { EnableIPv4: false }, field: "EnableIPv4" },
    { change: { EnableIPv4: undefined }, field: "EnableIPv4" },
  ]) {
    const f = fixture();
    Object.assign(f.values.network, change);
    assert.throws(
      () => runSparkplugStoppedCheck(f.run, IMAGE, SESSION),
      (error) => {
        assert.ok(error instanceof Error);
        assert.equal(error.message, "Sparkplug 停止态验收失败：独立网络身份或隔离不匹配：" + field);
        return true;
      },
    );
    assert.ok(!f.calls.some((args) => args[0] === "container" && args[1] === "create"));
    assert.deepEqual(f.remaining(), { network: false, container: false });
  }
});

const MOUNT_SOURCE = "C:/Temp/adui-scada-sparkplug-secret-aB123z/credentials.xml";

function mountFixture() {
  const f = fixture({}, MOUNT_SOURCE);
  const container = f.values.container;
  Object.assign(container.HostConfig, {
    Mounts: [
      {
        Type: "bind",
        Source: MOUNT_SOURCE,
        Target: SPARKPLUG_CREDENTIAL_TARGET,
        ReadOnly: true,
        BindOptions: { Propagation: "rprivate", CreateMountpoint: false },
      },
    ],
  });
  Object.assign(container, {
    Mounts: [
      {
        Type: "bind",
        Source: MOUNT_SOURCE,
        Destination: SPARKPLUG_CREDENTIAL_TARGET,
        RW: false,
        Propagation: "rprivate",
      },
    ],
  });
  return f;
}

void test("Sparkplug 独立凭据挂载模式仍使用完整停止态核验与精确回收", () => {
  const f = mountFixture();
  const report = runSparkplugStoppedCheck(f.run, IMAGE, SESSION, MOUNT_SOURCE);
  assert.equal(report.dockerMountVerified, true);
  assert.equal(report.stoppedIsolationVerified, true);
  assert.equal(report.brokerStarted, false);
  assert.deepEqual(f.remaining(), { network: false, container: false });
  const command = f.calls.find((args) => args[0] === "container" && args[1] === "create");
  assert.ok(command?.includes("--entrypoint=/bin/false"));
  assert.equal(command?.filter((arg) => arg === "--mount").length, 1);
  assert.ok(command?.some((arg) => arg.includes("dst=" + SPARKPLUG_CREDENTIAL_TARGET)));
  assert.ok(
    !command?.some(
      (arg) =>
        arg.includes("scada_sparkplug_gateway_password") ||
        arg.includes("scada_sparkplug_edge_password"),
    ),
  );
});

void test("Sparkplug 挂载漂移拒绝成功且停止态回收规则不变", () => {
  const f = mountFixture();
  Object.assign(f.values.container.Mounts[0], { RW: true });
  assert.throws(
    () => runSparkplugStoppedCheck(f.run, IMAGE, SESSION, MOUNT_SOURCE),
    /Mounts 存在额外或不匹配的挂载/u,
  );
  assert.deepEqual(f.remaining(), { network: false, container: false });
});

void test("Sparkplug 默认无挂载模式仍拒绝独立凭据绑定", () => {
  const f = mountFixture();
  assert.throws(
    () =>
      verifySparkplugStoppedIsolation(
        PLAN,
        f.values.network,
        f.values.container,
        NETWORK,
        CONTAINER,
        IMAGE,
      ),
    /额外权限、端口或宿主挂载/u,
  );
  const other = fixture();
  assert.throws(
    () => runSparkplugStoppedCheck(other.run, IMAGE, SESSION, "/etc/passwd"),
    /凭据来源路径无效/u,
  );
  assert.equal(other.calls.length, 0);
});
