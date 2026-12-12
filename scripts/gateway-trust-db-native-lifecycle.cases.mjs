import assert from "node:assert/strict";
import test from "node:test";
import {
  gatewayTrustNativeProbeCommand,
  reviewGatewayTrustNativeProbeLifecycle,
  reviewGatewayTrustNativeProbeTransition,
} from "./gateway-trust-db-native-lifecycle.mjs";

const never = "0001-01-01T00:00:00Z";
const start = "2026-12-11T00:00:01.123456789Z";
const end = "2026-12-11T00:00:02.123456789Z";
const invalid = /固定工具生命周期证据不一致/u;

function fixture() {
  const { executable, script } = gatewayTrustNativeProbeCommand;
  const tool = {
    Id: "a".repeat(64),
    Path: executable,
    Args: [script],
    RestartCount: 0,
    Config: {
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
    HostConfig: { NetworkMode: "container:" + "b".repeat(64), ReadonlyRootfs: true },
    Mounts:
      /** @type {{Type: string, Destination: string, RW: boolean, Source?: string}[]} 固定内存挂载。 */ ([]),
  };
  const before = {
    db: {
      container: {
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
  reviewGatewayTrustNativeProbeTransition(before, running, "running");
  reviewGatewayTrustNativeProbeTransition(running, exited, "exited");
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
  assert.throws(() => reviewGatewayTrustNativeProbeTransition(running, exited, "exited"), invalid);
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
    assert.throws(
      () => reviewGatewayTrustNativeProbeTransition(before, running, "running"),
      invalid,
    );
  }
});

void test("仅允许固定 tmpfs 展示变化且不接受越序生命周期", () => {
  const { before, running, exited } = fixture();
  running.tool.Mounts.push({ Type: "volume", Destination: "/data", RW: true });
  assert.throws(() => reviewGatewayTrustNativeProbeTransition(before, running, "running"), invalid);
  assert.throws(() => reviewGatewayTrustNativeProbeTransition(before, exited, "exited"), invalid);
  assert.throws(() => reviewGatewayTrustNativeProbeTransition(exited, before, "running"), invalid);
});
