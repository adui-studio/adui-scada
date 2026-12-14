import assert from "node:assert/strict";
import test from "node:test";
import { observeE296HostConfig } from "./e296-hostconfig-observe.mjs";

const databaseName = "adui-scada-gateway-trust-postgres";
const toolName = "adui-scada-gateway-trust-native-tool";
const networkName = "adui-scada-gateway-trust-net";
const volumeName = "adui-scada-gateway-trust-data";
const project = "adui-scada-gateway-trust-lab";
const databaseId = "a".repeat(64);
const toolId = "b".repeat(64);
const networkId = "c".repeat(64);
const creation = "d".repeat(32);
const time = "2026-12-14T03:00:00.123456789Z";
const limits = [
  { Name: "nofile", Soft: 1024, Hard: 2048 },
  { Name: "nproc", Soft: 100, Hard: 200 },
];

/** @param {number} index 采样序号。 */
function stableHost(index) {
  assert.ok(index >= 0);
  return { NetworkMode: "container:" + databaseId, Ulimits: limits, SecurityOpt: null };
}

/** @param {(index: number) => Record<string, unknown>} host 采样内容。 @param {number} driftAt 工具 PID 漂移的采样序号，默认无漂移。 */
function fixture(host = stableHost, driftAt = -1) {
  const common = {
    project,
    creation,
    image: "sha256:" + "e".repeat(64),
    createdAt: time,
    startedAt: time,
    restartCount: 0,
    paused: false,
    restarting: false,
    dead: false,
    oomKilled: false,
    error: "",
  };
  const database = {
    ...common,
    id: databaseId,
    name: "/" + databaseName,
    service: "postgres",
    networkMode: networkName,
    running: true,
    status: "running",
    exitCode: 0,
    pid: 123,
    finishedAt: "0001-01-01T00:00:00Z",
  };
  const tool = {
    ...common,
    id: toolId,
    name: "/" + toolName,
    service: "native-tool",
    networkMode: "container:" + databaseId,
    running: false,
    status: "exited",
    exitCode: 1,
    pid: 0,
    finishedAt: time,
  };
  let samples = 0;
  /** @param {string[]} args 固定查询参数。 @param {boolean} showOutput 是否输出原始数据。 @param {number} timeout 单次预算。 */
  const run = (args, showOutput, timeout) => {
    assert.equal(showOutput, false);
    assert.equal(timeout, 30000);
    const [kind, operation] = args;
    const target = args.at(-1);
    /** @type {unknown} 固定查询的返回内容。 */
    let value;
    if (kind === "version") {
      assert.deepEqual(args, ["version", "--format", "{{json .Server}}"]);
      value = {
        Version: "29.10.1",
        ApiVersion: "1.54",
        GitCommit: "54cd494",
        Os: "linux",
        Arch: "amd64",
      };
    } else if (operation === "inspect") {
      assert.equal(args[2], "--format");
      if (kind === "container" && target === databaseName) value = database;
      else if (kind === "container" && target === toolName) value = tool;
      else if (kind === "container" && target === toolId) {
        assert.match(args[3], /"hostConfig"/u);
        const index = samples++;
        value = { ...tool, pid: index === driftAt ? 42 : 0, hostConfig: host(index) };
      } else if (kind === "network" && target === networkName) {
        value = {
          id: networkId,
          name: networkName,
          project,
          creation,
          driver: "bridge",
          scope: "local",
          internal: true,
          members: { [databaseId]: { Name: databaseName } },
        };
      } else if (kind === "volume" && target === volumeName) {
        value = {
          name: volumeName,
          project,
          creation,
          driver: "local",
          scope: "local",
          createdAt: time,
          options: null,
        };
      } else assert.fail("不允许其他资源查询");
    } else if (operation === "ls") {
      assert.equal(args.at(-2), "--filter");
      assert.ok(target);
      if (kind === "container") {
        value = target.startsWith("label=")
          ? [databaseId, toolId]
          : target === "name=" + toolName
            ? [toolId]
            : target === "name=" + databaseName || target === "volume=" + volumeName
              ? [databaseId]
              : null;
      } else if (kind === "network") value = [networkId];
      else if (kind === "volume") value = [volumeName];
      assert.ok(Array.isArray(value), "名册查询必须固定");
      return { status: 0, stdout: value.join("\n") };
    } else assert.fail("禁止任何变更 Docker 的命令");
    return { status: 0, stdout: JSON.stringify(value) };
  };
  return { run, sampleCount: () => samples };
}

void test("稳定现场采集二十四次且不误报变化", () => {
  const { run, sampleCount } = fixture();
  const report = observeE296HostConfig(run);
  assert.equal(sampleCount(), 24);
  assert.equal(report.creationId, creation);
  assert.equal(report.hostConfigDifferentReads, 0);
  assert.equal(report.onlyUlimitOrderDifference, false);
  assert.equal(report.databaseWritten, false);
  assert.deepEqual(report.changedFields, []);
});

void test("仅 Ulimits 顺序变化与实际数值差异分开统计", () => {
  const { run } = fixture((index) => ({
    ...stableHost(index),
    Ulimits: index % 2 ? [...limits].reverse() : limits,
  }));
  const report = observeE296HostConfig(run);
  assert.equal(report.hostConfigDifferentReads, 12);
  assert.equal(report.onlyUlimitOrderDifference, true);
  assert.deepEqual(report.changedFields, ["Ulimits"]);
  assert.deepEqual(report.ulimits, { orderOnlyReads: 12, otherChangedReads: 0 });
});

void test("Ulimits 数值变化不能当成顺序变化", () => {
  const { run } = fixture((index) => ({
    ...stableHost(index),
    Ulimits: index ? [{ ...limits[0], Hard: 4096 }, limits[1]] : limits,
  }));
  const report = observeE296HostConfig(run);
  assert.equal(report.onlyUlimitOrderDifference, false);
  assert.equal(report.ulimits.otherChangedReads, 23);
});

void test("重复名称和额外字段的 Ulimits 不允许归为顺序变化", () => {
  const invalid = [{ ...limits[0], Secret: "不应回显" }, limits[0]];
  const { run } = fixture((index) => ({
    ...stableHost(index),
    Ulimits: index ? [...invalid].reverse() : invalid,
  }));
  const report = observeE296HostConfig(run);
  assert.equal(report.onlyUlimitOrderDifference, false);
  assert.equal(report.ulimits.otherChangedReads, 23);
  assert.doesNotMatch(JSON.stringify(report), /Secret|不应回显/u);
});

void test("未知字段脱敏且其他字段变化不冒充 Ulimits 顺序变化", () => {
  const { run } = fixture((index) => ({
    ...stableHost(index),
    Ulimits: index ? [...limits].reverse() : limits,
    SecurityOpt: index ? [] : null,
    privateHostKey: index ? "不应回显" : "原始值",
  }));
  const report = observeE296HostConfig(run);
  assert.equal(report.unknownChanged, true);
  assert.equal(report.onlyUlimitOrderDifference, false);
  assert.deepEqual(report.changedFields, ["SecurityOpt", "Ulimits"]);
  assert.deepEqual(report.fieldShapes.SecurityOpt, ["array:0", "null"]);
  assert.doesNotMatch(JSON.stringify(report), /privateHostKey|不应回显|原始值/u);
});

void test("同一工具生命周期发生漂移则拒绝全部观察", () => {
  const { run } = fixture(stableHost, 3);
  assert.throws(() => observeE296HostConfig(run), /工具身份或生命周期漂移/u);
});
