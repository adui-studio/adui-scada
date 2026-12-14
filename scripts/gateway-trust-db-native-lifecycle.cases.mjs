import assert from "node:assert/strict";
import test from "node:test";
import {
  captureGatewayTrustNativeOomCapability,
  classifyGatewayTrustNativeProbeTransitionFailure,
  gatewayTrustNativeProbeCommand,
  isGatewayTrustNativeProbeTransitionDiagnostic,
  reviewGatewayTrustNativeProbeLifecycle,
  reviewGatewayTrustNativeFailedProbeLifecycle,
  reviewGatewayTrustNativeProbeTransition,
} from "./gateway-trust-db-native-lifecycle.mjs";

const never = "0001-01-01T00:00:00Z";
const start = "2026-12-11T00:00:01.123456789Z";
const end = "2026-12-11T00:00:02.123456789Z";
const invalid = /固定工具生命周期证据不一致/u;
const databaseNetwork = Object.freeze({
  Id: "b".repeat(64),
  StartedAt: "2026-12-11T00:00:00Z",
  Hostname: "b".repeat(12),
  Domainname: "",
  HostnamePath: "/var/lib/docker/containers/" + "b".repeat(64) + "/hostname",
  HostsPath: "/var/lib/docker/containers/" + "b".repeat(64) + "/hosts",
  ResolvConfPath: "/var/lib/docker/containers/" + "b".repeat(64) + "/resolv.conf",
});

/** @param {unknown} before 已审核前置快照。 @param {unknown} after 已审核后置快照。 @param {"running" | "exited"} next 预期下一状态。 */
function reviewTransition(before, after, next) {
  reviewGatewayTrustNativeProbeTransition(before, after, next, databaseNetwork);
}

function fixture() {
  const { executable, script } = gatewayTrustNativeProbeCommand;
  const tool = {
    Id: "a".repeat(64),
    Path: executable,
    Args: [script],
    RestartCount: 0,
    HostnamePath: "",
    HostsPath: "",
    ResolvConfPath: "",
    Config: {
      Hostname: "a".repeat(12),
      Domainname: "",
      Entrypoint: [executable],
      Cmd: [script],
      OpenStdin: true,
      StdinOnce: true,
      Tty: false,
      AttachStdin: true,
      AttachStdout: true,
      AttachStderr: true,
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
      StartedAt: never,
      FinishedAt: never,
    },
    HostConfig:
      /** @type {{NetworkMode: string, ReadonlyRootfs: boolean, OomKillDisable?: boolean | null}} 固定宿主配置夹具，允许负向缺失测试。 */ ({
        NetworkMode: "container:" + "b".repeat(64),
        ReadonlyRootfs: true,
        OomKillDisable: false,
      }),
    Mounts:
      /** @type {{Type: string, Destination: string, RW: boolean, Source?: string}[]} 固定内存挂载。 */ ([]),
  };
  const before = {
    db: {
      container: {
        id: databaseNetwork.Id,
        status: "running",
        running: true,
        paused: false,
        restarting: false,
        dead: false,
        restartCount: 0,
        startedAt: "2026-12-11T00:00:00Z",
      },
      network: { members: ["b".repeat(64)] },
    },
    roster: { volumeReferenceIds: ["b".repeat(64)] },
    tool,
    proof: { startupAdmitted: false, actualToolIsolationVerified: false, status: "停止态候选" },
  };
  const running = structuredClone(before);
  Object.assign(running.tool.State, {
    Status: "running",
    Running: true,
    Pid: 42,
    StartedAt: start,
  });
  Object.assign(running.tool, {
    HostnamePath: databaseNetwork.HostnamePath,
    HostsPath: databaseNetwork.HostsPath,
    ResolvConfPath: databaseNetwork.ResolvConfPath,
  });
  running.tool.Config.Hostname = databaseNetwork.Hostname;
  running.tool.Config.Domainname = databaseNetwork.Domainname;
  running.tool.Mounts.push({ Type: "tmpfs", Destination: "/tmp", RW: true });
  running.proof.status = "运行态候选";
  const exited = structuredClone(running);
  Object.assign(exited.tool.State, { Status: "exited", Running: false, Pid: 0, FinishedAt: end });
  exited.tool.Mounts = [];
  exited.proof.status = "退出态候选";
  return { before, running, exited };
}

void test("固定一次性命令与单次附着支持三个独立生命周期", () => {
  const { before, running, exited } = fixture();
  reviewGatewayTrustNativeProbeLifecycle(before.tool, "created");
  reviewGatewayTrustNativeProbeLifecycle(running.tool, "running");
  reviewGatewayTrustNativeProbeLifecycle(exited.tool, "exited");
  reviewTransition(before, running, "running");
  reviewTransition(running, exited, "exited");
  assert.equal(Object.isFrozen(gatewayTrustNativeProbeCommand), true);
});

void test("拒绝默认不可执行入口、任意参数、实际路径及附着配置漂移", () => {
  for (const patch of [
    { Entrypoint: ["/bin/false"] },
    { Cmd: ["/workspace/native-entry.mjs", "额外"] },
    { OpenStdin: false },
    { StdinOnce: false },
    { Tty: true },
    { AttachStdin: false },
    { AttachStdout: false },
    { AttachStderr: false },
  ]) {
    const { before } = fixture();
    Object.assign(before.tool.Config, patch);
    assert.throws(() => reviewGatewayTrustNativeProbeLifecycle(before.tool, "created"), invalid);
  }
  for (const patch of [{ Path: "/bin/sh" }, { Args: [] }, { RestartCount: 1 }]) {
    const { before } = fixture();
    Object.assign(before.tool, patch);
    assert.throws(() => reviewGatewayTrustNativeProbeLifecycle(before.tool, "created"), invalid);
  }
});

void test("运行态拒绝无 PID、未启动时间、故障及异常状态", () => {
  for (const patch of [
    { Pid: 0 },
    { StartedAt: never },
    { StartedAt: "非法时间" },
    { FinishedAt: end },
    { Paused: true },
    { Restarting: true },
    { Dead: true },
    { OOMKilled: true },
    { Error: "外部诊断" },
    { ExitCode: 1 },
  ]) {
    const { running } = fixture();
    Object.assign(running.tool.State, patch);
    assert.throws(() => reviewGatewayTrustNativeProbeLifecycle(running.tool, "running"), invalid);
  }
});

void test("远端退出必须零退出码、零 PID、同次起止时间", () => {
  for (const patch of [
    { ExitCode: 1 },
    { Pid: 42 },
    { FinishedAt: never },
    { FinishedAt: "2026-12-11T00:00:00Z" },
    { FinishedAt: "2026-12-11T00:00:01.123456788Z" },
  ]) {
    const { exited } = fixture();
    Object.assign(exited.tool.State, patch);
    assert.throws(() => reviewGatewayTrustNativeProbeLifecycle(exited.tool, "exited"), invalid);
  }
  const { running, exited } = fixture();
  exited.tool.State.StartedAt = "2026-12-11T00:00:01Z";
  assert.throws(() => reviewTransition(running, exited, "exited"), invalid);
});

void test("拒绝数据库、卷、网络、权限或启动准入变化", () => {
  const mutations = [
    (/** @type {ReturnType<typeof fixture>["running"]} 运行态夹具。 */ f) => {
      f.db.container.startedAt = start;
    },
    (/** @type {ReturnType<typeof fixture>["running"]} 运行态夹具。 */ f) => {
      f.db.network.members.push(f.tool.Id);
    },
    (/** @type {ReturnType<typeof fixture>["running"]} 运行态夹具。 */ f) => {
      f.roster.volumeReferenceIds.push(f.tool.Id);
    },
    (/** @type {ReturnType<typeof fixture>["running"]} 运行态夹具。 */ f) => {
      f.tool.HostConfig.ReadonlyRootfs = false;
    },
    (/** @type {ReturnType<typeof fixture>["running"]} 运行态夹具。 */ f) => {
      f.proof.startupAdmitted = true;
    },
    (/** @type {ReturnType<typeof fixture>["running"]} 运行态夹具。 */ f) => {
      f.proof.actualToolIsolationVerified = true;
    },
  ];
  for (const mutate of mutations) {
    const { before, running } = fixture();
    mutate(running);
    assert.throws(() => reviewTransition(before, running, "running"), invalid);
  }
});

void test("仅允许固定 tmpfs 展示变化且不接受越序生命周期", () => {
  const { before, running, exited } = fixture();
  running.tool.Mounts.push({ Type: "volume", Destination: "/data", RW: true });
  assert.throws(() => reviewTransition(before, running, "running"), invalid);
  assert.throws(() => reviewTransition(before, exited, "exited"), invalid);
  assert.throws(() => reviewTransition(exited, before, "running"), invalid);
});

void test("共享网络五项仅接受本次数据库精确继承且拒绝错代次", () => {
  const { before, running, exited } = fixture();
  reviewTransition(before, running, "running");
  reviewTransition(running, exited, "exited");
  for (const network of [
    undefined,
    { ...databaseNetwork, Id: "c".repeat(64) },
    { ...databaseNetwork, StartedAt: start },
    { ...databaseNetwork, Hostname: "" },
    { ...databaseNetwork, HostsPath: "" },
  ]) {
    assert.throws(
      () => reviewGatewayTrustNativeProbeTransition(before, running, "running", network),
      invalid,
    );
  }
  const mutations = [
    (/** @type {ReturnType<typeof fixture>["running"]} 运行态夹具。 */ f) => {
      f.tool.Config.Hostname = "其他主机";
    },
    (/** @type {ReturnType<typeof fixture>["running"]} 运行态夹具。 */ f) => {
      f.tool.Config.Domainname = "其他域";
    },
    (/** @type {ReturnType<typeof fixture>["running"]} 运行态夹具。 */ f) => {
      f.tool.HostnamePath = "/其他/hostname";
    },
    (/** @type {ReturnType<typeof fixture>["running"]} 运行态夹具。 */ f) => {
      f.tool.HostsPath = "/其他/hosts";
    },
    (/** @type {ReturnType<typeof fixture>["running"]} 运行态夹具。 */ f) => {
      f.tool.ResolvConfPath = "/其他/resolv.conf";
    },
    (/** @type {ReturnType<typeof fixture>["running"]} 运行态夹具。 */ f) => {
      f.tool.HostConfig.NetworkMode = "container:" + "c".repeat(64);
    },
  ];
  for (const mutate of mutations) {
    const next = fixture();
    mutate(next.running);
    assert.throws(() => reviewTransition(next.before, next.running, "running"), invalid);
  }
});

void test("创建态只允许空字段、自身默认主机名或已继承值", () => {
  const { before, running } = fixture();
  before.tool.Config.Hostname = "";
  reviewTransition(before, running, "running");
  before.tool.Config.Hostname = databaseNetwork.Hostname;
  before.tool.HostsPath = databaseNetwork.HostsPath;
  reviewTransition(before, running, "running");
  before.tool.HostsPath = "/不受信任/hosts";
  assert.throws(() => reviewTransition(before, running, "running"), invalid);
});

void test("失败探针处置仅接受退出一且不能冒充正常生命周期", () => {
  const { before, running, exited } = fixture();
  assert.throws(() => reviewGatewayTrustNativeFailedProbeLifecycle(before.tool), invalid);
  assert.throws(() => reviewGatewayTrustNativeFailedProbeLifecycle(running.tool), invalid);
  assert.throws(() => reviewGatewayTrustNativeFailedProbeLifecycle(exited.tool), invalid);
  exited.tool.State.ExitCode = 1;
  reviewGatewayTrustNativeFailedProbeLifecycle(exited.tool);
  assert.throws(() => reviewGatewayTrustNativeProbeLifecycle(exited.tool, "exited"), invalid);
  assert.throws(() => reviewTransition(running, exited, "exited"), invalid);
  for (const change of [
    { ExitCode: 137 },
    { OOMKilled: true },
    { Error: "外部错误" },
    { Pid: 3 },
    { FinishedAt: never },
  ]) {
    const candidate = structuredClone(exited.tool);
    Object.assign(candidate.State, change);
    assert.throws(() => reviewGatewayTrustNativeFailedProbeLifecycle(candidate), invalid);
  }
});

/** @param {() => void} run 固定拒绝操作。 @param {string} expected 预期脱敏分类。 */
function assertTransitionDiagnostic(run, expected) {
  assert.throws(run, (error) => {
    assert.ok(error instanceof Error);
    assert.match(error.message, invalid);
    assert.equal(classifyGatewayTrustNativeProbeTransitionFailure(error), expected);
    assert.equal(isGatewayTrustNativeProbeTransitionDiagnostic(expected), true);
    assert.equal(
      classifyGatewayTrustNativeProbeTransitionFailure(new Error(error.message)),
      undefined,
    );
    return true;
  });
}

void test("过渡拒绝区分前后固定约束及共享网络身份", () => {
  const first = fixture();
  first.before.tool.HostsPath = "/不应回显的前置路径";
  assertTransitionDiagnostic(
    () => reviewTransition(first.before, first.running, "running"),
    "创建态约束：HostsPath",
  );
  const second = fixture();
  second.running.tool.Config.Hostname = "不应回显的主机";
  assertTransitionDiagnostic(
    () => reviewTransition(second.before, second.running, "running"),
    "运行态约束：Config.Hostname",
  );
  const third = fixture();
  assertTransitionDiagnostic(
    () =>
      reviewGatewayTrustNativeProbeTransition(third.before, third.running, "running", {
        ...databaseNetwork,
        Id: "c".repeat(64),
      }),
    "创建态约束：共享网络身份",
  );
  const fourth = fixture();
  fourth.exited.tool.State.ExitCode = 1;
  assertTransitionDiagnostic(
    () => reviewTransition(fourth.running, fourth.exited, "exited"),
    "退出态约束：工具生命周期",
  );
});

void test("深比较拒绝空值形态、字段缺失、类型与权限漂移且不输出原值", () => {
  const cases = [
    { before: null, after: {}, expected: "空值形态不同（null→空对象）" },
    { before: {}, after: [], expected: "空值形态不同（空对象→空数组）" },
    { before: {}, after: "不应回显的值", expected: "类型不同" },
    { before: {}, after: { 不应回显的键: true }, expected: "值不同" },
  ];
  for (const entry of cases) {
    const { before, running } = fixture();
    const a = { ...before, tool: { ...before.tool, NetworkSettings: { Ports: entry.before } } };
    const b = { ...running, tool: { ...running.tool, NetworkSettings: { Ports: entry.after } } };
    assertTransitionDiagnostic(
      () => reviewTransition(a, b, "running"),
      "深比较：tool.NetworkSettings.Ports，" + entry.expected,
    );
  }
  const { before, running } = fixture();
  const a = { ...before, tool: { ...before.tool, NetworkSettings: { Ports: {} } } };
  const b = { ...running, tool: { ...running.tool, NetworkSettings: {} } };
  assertTransitionDiagnostic(
    () => reviewTransition(a, b, "running"),
    "深比较：tool.NetworkSettings.Ports，存在性不同",
  );
  running.tool.HostConfig.ReadonlyRootfs = false;
  assertTransitionDiagnostic(
    () => reviewTransition(before, running, "running"),
    "深比较：tool.HostConfig.ReadonlyRootfs，值不同",
  );
});

void test("未知动态键只报告固定父级或兜底且同代次门禁不变", () => {
  const { before, running, exited } = fixture();
  const a = { ...before, tool: { ...before.tool, 不应回显的键: 1 } };
  const b = { ...running, tool: { ...running.tool, 不应回显的键: 2 } };
  assertTransitionDiagnostic(() => reviewTransition(a, b, "running"), "深比较：tool，值不同");
  assertTransitionDiagnostic(
    () =>
      reviewTransition({ ...before, 不应回显的键: 1 }, { ...running, 不应回显的键: 2 }, "running"),
    "深比较：其他投影字段不同",
  );
  exited.tool.State.StartedAt = "2026-12-11T00:00:01Z";
  assertTransitionDiagnostic(() => reviewTransition(running, exited, "exited"), "工具启动代次变化");
  assert.equal(
    isGatewayTrustNativeProbeTransitionDiagnostic("深比较：tool.不应回显的键，值不同"),
    false,
  );
  assert.equal(
    classifyGatewayTrustNativeProbeTransitionFailure({ message: "工具启动代次变化" }),
    undefined,
  );
});

void test("同次深比较报告全部固定差异并折叠未知子键", () => {
  const { before, running } = fixture();
  const a = {
    ...before,
    tool: { ...before.tool, NetworkSettings: { Ports: null, 不应回显的键: 1 } },
  };
  const b = {
    ...running,
    tool: { ...running.tool, NetworkSettings: { Ports: {}, 不应回显的键: 2 } },
  };
  b.tool.HostConfig.ReadonlyRootfs = false;
  const expected =
    "深比较：tool.NetworkSettings.Ports，空值形态不同（null→空对象）；" +
    "深比较：tool.NetworkSettings，值不同；深比较：tool.HostConfig.ReadonlyRootfs，值不同";
  assertTransitionDiagnostic(() => reviewTransition(a, b, "running"), expected);
  assert.equal(isGatewayTrustNativeProbeTransitionDiagnostic(expected + "；禁止回显"), false);
  assert.equal(
    isGatewayTrustNativeProbeTransitionDiagnostic(expected + "；创建态约束：HostsPath"),
    false,
  );
  assert.equal(
    isGatewayTrustNativeProbeTransitionDiagnostic("创建态约束：HostsPath；创建态约束：HostsPath"),
    false,
  );
});

/** @param {Record<string, unknown>} serverPatch 固定引擎负向补丁。 @param {Record<string, unknown>} infoPatch 固定能力负向补丁。 */
function oomReadPort(serverPatch = {}, infoPatch = {}) {
  /** @type {string[]} 固定查询记录。 */
  const calls = [];
  /** @param {string[]} args 固定只读参数。 @param {boolean} showOutput 原始输出开关。 @param {number} timeout 单次预算。 */
  const run = (args, showOutput, timeout) => {
    assert.equal(showOutput, false);
    assert.ok(timeout > 0 && timeout <= 30000);
    calls.push(args.join(" "));
    if (isVersionQuery(args))
      return {
        status: 0,
        stdout: JSON.stringify({
          Version: "29.10.1",
          ApiVersion: "1.57",
          GitCommit: "54cd494",
          Os: "linux",
          Arch: "amd64",
          ...serverPatch,
        }),
      };
    assert.deepEqual(args, [
      "info",
      "--format",
      '{"cgroupVersion":{{json .CgroupVersion}},"oomKillDisableSupported":{{json .OomKillDisable}}}',
    ]);
    return {
      status: 0,
      stdout: JSON.stringify({
        cgroupVersion: "2",
        oomKillDisableSupported: false,
        ...infoPatch,
      }),
    };
  };
  return { run, count: () => calls.length };
}

/** @param {string[]} args 待读取的固定参数。 */
function isVersionQuery(args) {
  return (
    args.length === 3 &&
    args[0] === "version" &&
    args[1] === "--format" &&
    args[2] === "{{json .Server}}"
  );
}

function oomFixture() {
  const { before, running, exited } = fixture();
  running.tool.HostConfig.OomKillDisable = null;
  exited.tool.HostConfig.OomKillDisable = null;
  const { run, count } = oomReadPort();
  const first = captureGatewayTrustNativeOomCapability(run, before.tool.Id);
  const second = captureGatewayTrustNativeOomCapability(run, before.tool.Id);
  assert.ok(first && second);
  return { before, running, exited, run, first, second, count };
}

void test("仅经同端口两次实证能力核验允许创建到运行 OOM 配置单向转换", () => {
  const { before, running, exited, first, second, count } = oomFixture();
  const originalBefore = structuredClone(before);
  const originalRunning = structuredClone(running);
  reviewGatewayTrustNativeProbeTransition(
    before,
    running,
    "running",
    databaseNetwork,
    first,
    second,
  );
  reviewTransition(running, exited, "exited");
  assert.equal(count(), 4);
  assert.deepEqual(before, originalBefore);
  assert.deepEqual(running, originalRunning);
});

void test("缺失、复制、同一对象、异端口及错工具能力证据均不能放宽 OOM 比较", () => {
  const { before, running, first, second, run } = oomFixture();
  const otherPort = oomReadPort().run;
  const other = captureGatewayTrustNativeOomCapability(otherPort, before.tool.Id);
  const wrongId = captureGatewayTrustNativeOomCapability(run, "c".repeat(64));
  for (const pair of [
    [undefined, undefined],
    [first, undefined],
    [undefined, second],
    [{ ...first }, second],
    [first, { ...second }],
    [first, first],
    [first, other],
    [first, wrongId],
  ]) {
    assertTransitionDiagnostic(
      () =>
        reviewGatewayTrustNativeProbeTransition(
          before,
          running,
          "running",
          databaseNetwork,
          pair[0],
          pair[1],
        ),
      "深比较：tool.HostConfig.OomKillDisable，类型不同",
    );
  }
});

void test("其他引擎、能力、错误查询与过期预算不能签发 OOM 兼容证据", () => {
  const id = "a".repeat(64);
  for (const patch of [
    { Version: "29.10.2" },
    { ApiVersion: "1.56" },
    { GitCommit: "0000000" },
    { Os: "windows" },
    { Arch: "arm64" },
  ]) {
    assert.equal(captureGatewayTrustNativeOomCapability(oomReadPort(patch).run, id), undefined);
  }
  for (const patch of [
    { cgroupVersion: "1" },
    { oomKillDisableSupported: true },
    { oomKillDisableSupported: "false" },
    { oomKillDisableSupported: undefined },
  ]) {
    assert.equal(captureGatewayTrustNativeOomCapability(oomReadPort({}, patch).run, id), undefined);
  }
  assert.equal(
    captureGatewayTrustNativeOomCapability(() => ({ status: 1, stdout: "" }), id),
    undefined,
  );
  assert.equal(
    captureGatewayTrustNativeOomCapability(() => ({ status: 0, stdout: "{" }), id),
    undefined,
  );
  assert.equal(
    captureGatewayTrustNativeOomCapability(() => {
      throw new Error("不应回显");
    }, id),
    undefined,
  );
  const expired = oomReadPort();
  assert.equal(captureGatewayTrustNativeOomCapability(expired.run, id, 0), undefined);
  assert.equal(expired.count(), 0);
  assert.equal(captureGatewayTrustNativeOomCapability(expired.run, "错误容器"), undefined);
  assert.equal(expired.count(), 0);
});

void test("OOM 字段缺失、非法启用及逆向转换始终拒绝", () => {
  const f = oomFixture();
  for (const value of [true, undefined]) {
    const before = structuredClone(f.before);
    before.tool.HostConfig.OomKillDisable = value;
    assertTransitionDiagnostic(
      () =>
        reviewGatewayTrustNativeProbeTransition(
          before,
          f.running,
          "running",
          databaseNetwork,
          f.first,
          f.second,
        ),
      "创建态约束：HostConfig.OomKillDisable",
    );
    const running = structuredClone(f.running);
    running.tool.HostConfig.OomKillDisable = value;
    assertTransitionDiagnostic(
      () =>
        reviewGatewayTrustNativeProbeTransition(
          f.before,
          running,
          "running",
          databaseNetwork,
          f.first,
          f.second,
        ),
      "运行态约束：HostConfig.OomKillDisable",
    );
  }
  const missing = structuredClone(f.running);
  delete missing.tool.HostConfig.OomKillDisable;
  assertTransitionDiagnostic(
    () =>
      reviewGatewayTrustNativeProbeTransition(
        f.before,
        missing,
        "running",
        databaseNetwork,
        f.first,
        f.second,
      ),
    "运行态约束：HostConfig.OomKillDisable",
  );
  f.before.tool.HostConfig.OomKillDisable = null;
  f.running.tool.HostConfig.OomKillDisable = false;
  assertTransitionDiagnostic(
    () =>
      reviewGatewayTrustNativeProbeTransition(
        f.before,
        f.running,
        "running",
        databaseNetwork,
        f.first,
        f.second,
      ),
    "深比较：tool.HostConfig.OomKillDisable，类型不同",
  );
});

void test("运行到退出不允许 OOM 配置变化即使具备有效能力证据", () => {
  const { running, exited, first, second } = oomFixture();
  running.tool.HostConfig.OomKillDisable = false;
  assertTransitionDiagnostic(
    () =>
      reviewGatewayTrustNativeProbeTransition(
        running,
        exited,
        "exited",
        databaseNetwork,
        first,
        second,
      ),
    "深比较：tool.HostConfig.OomKillDisable，类型不同",
  );
});

void test("合法 OOM 转换不能掩盖权限、其他字段或未知键漂移", () => {
  const { before, running, first, second } = oomFixture();
  running.tool.HostConfig.ReadonlyRootfs = false;
  assertTransitionDiagnostic(
    () =>
      reviewGatewayTrustNativeProbeTransition(
        before,
        running,
        "running",
        databaseNetwork,
        first,
        second,
      ),
    "深比较：tool.HostConfig.ReadonlyRootfs，值不同",
  );
  running.tool.HostConfig.ReadonlyRootfs = true;
  const a = {
    ...before,
    tool: { ...before.tool, HostConfig: { ...before.tool.HostConfig, 不应回显的键: "前置" } },
  };
  const b = {
    ...running,
    tool: { ...running.tool, HostConfig: { ...running.tool.HostConfig, 不应回显的键: "后置" } },
  };
  assertTransitionDiagnostic(
    () => reviewGatewayTrustNativeProbeTransition(a, b, "running", databaseNetwork, first, second),
    "深比较：tool.HostConfig，值不同",
  );
});

void test("相等的 OOM 安全值仍按原严格比较处理而不要求额外能力", () => {
  const { before, running, exited } = fixture();
  reviewTransition(before, running, "running");
  reviewTransition(running, exited, "exited");
  for (const item of [before, running, exited]) item.tool.HostConfig.OomKillDisable = null;
  reviewTransition(before, running, "running");
  reviewTransition(running, exited, "exited");
});
