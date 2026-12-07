import assert from "node:assert/strict";
import { test } from "node:test";
import {
  assertMultiprotocolFreshIdentity,
  collectMultiprotocolSessionIds,
  runMultiprotocolAbortAction,
  validateMultiprotocolAbortedEvidence,
} from "./docker-multiprotocol-recovery.mjs";

const sources = ["opcua", "modbus", "mqtt"];
const gatewayId = "6".repeat(64);
const suffix = "12345678-1234-4123-8123-123456789abc";
const records = sources.map((sourceId) => ({
  transport: "MULTIPROTOCOL_PROGRESS",
  sourceId,
  batch: { sessionId: sourceId + "-" + suffix, batchSequence: 1 },
}));
const encode = (items) => items.map((record) => JSON.stringify(record)).join("\n") + "\n";
const before = encode(records);
const after =
  before + encode([{ ...records[0], batch: { ...records[0].batch, batchSequence: 2 } }]);

// 前缀校验替身仅测试恢复动作组合；完整协议语义由联合外部证据与生命周期测试覆盖。
function validatePrefix(output) {
  const lines = output.trim()
    ? output
        .trimEnd()
        .split("\n")
        .map((line) => JSON.parse(line))
    : [];
  assert.ok(lines.every((line) => line.transport === "MULTIPROTOCOL_PROGRESS" && line.batch));
  const proof = sources.map((sourceId) => ({
    sourceId,
    readCount: lines.filter((line) => line.sourceId === sourceId).length,
  }));
  return { ready: proof.every((item) => item.readCount > 0), sources: proof };
}

function actionFixture(options = {}) {
  const calls = [];
  let queries = 0;
  const input = {
    gatewayId: options.gatewayId ?? gatewayId,
    checked: (args, timeout) => {
      calls.push({ args, timeout });
      if (args[1] === "logs") return ++queries === 1 ? before : (options.last ?? after);
      assert.deepEqual(args, ["container", "kill", "--signal", "SIGKILL", gatewayId]);
      if (options.killFailed) throw new Error("测试终止命令失败");
      return gatewayId + "\n";
    },
    inspectGateway: (id, timeout) => {
      assert.equal(id, gatewayId);
      assert.equal(timeout, 3000);
      return { State: options.state ?? { Status: "running", Running: true, OOMKilled: false } };
    },
    validatePrefix,
  };
  return { calls, input };
}

void test("异常恢复动作：确认三来源采样和当前 Gateway 身份后仅发送一次固定终止信号", () => {
  const f = actionFixture();
  assert.equal(runMultiprotocolAbortAction(f.input), after);
  assert.deepEqual(
    f.calls.map((item) => item.args),
    [
      ["container", "logs", gatewayId],
      ["container", "logs", gatewayId],
      ["container", "kill", "--signal", "SIGKILL", gatewayId],
    ],
  );
  assert.ok(f.calls.every((item) => item.timeout > 0 && item.timeout <= 3000));
});

void test("异常恢复动作：拒绝任意目标、已退出和内存异常状态，不发送终止信号", () => {
  for (const options of [
    { gatewayId: "其他容器" },
    { state: { Status: "exited", Running: false, OOMKilled: false } },
    { state: { Status: "running", Running: true, OOMKilled: true } },
  ]) {
    const f = actionFixture(options);
    assert.throws(() => runMultiprotocolAbortAction(f.input), /三协议异常恢复/u);
    assert.ok(!f.calls.some((item) => item.args[1] === "kill"));
  }
});

void test("异常恢复动作：新快照回退、非完整尾行或非法记录均阻断终止", () => {
  for (const last of [encode(records.slice(1)), after.slice(0, -1), before + "非法记录\n"]) {
    const f = actionFixture({ last });
    assert.throws(() => runMultiprotocolAbortAction(f.input));
    assert.ok(!f.calls.some((item) => item.args[1] === "kill"));
  }
});

void test("异常恢复动作：终止命令失败不重试、不启动新会话", () => {
  const f = actionFixture({ killFailed: true });
  assert.throws(() => runMultiprotocolAbortAction(f.input), /测试终止命令失败/u);
  assert.equal(f.calls.filter((item) => item.args[1] === "kill").length, 1);
});

void test("异常恢复证据：保留独立前缀但不报告采集完成或驱动关闭", () => {
  const proof = validateMultiprotocolAbortedEvidence(before, after, validatePrefix);
  assert.deepEqual(proof, {
    status: "INTERRUPTED",
    sourceCount: 3,
    readCount: 4,
    sampleCount: 16,
    beforeSources: sources.map((sourceId) => ({ sourceId, readCount: 1 })),
    finalSources: sources.map((sourceId) => ({
      sourceId,
      readCount: sourceId === "opcua" ? 2 : 1,
    })),
    terminalAbsent: true,
    driverCleanupVerified: false,
  });
});

void test("异常恢复证据：拒绝篡改、截断、标记及完成汇总", () => {
  for (const output of [
    encode(records.slice(1)),
    after.slice(0, -1),
    before + encode([{ transport: "MULTIPROTOCOL_PROGRESS", event: "HOST_ACTION_ACK" }]),
    before + encode([{ transport: "MULTIPROTOCOL", verification: { status: "PASS" } }]),
  ]) {
    assert.throws(() => validateMultiprotocolAbortedEvidence(before, output, validatePrefix));
  }
});

void test("异常恢复身份：只提取已验证的三个来源会话且拒绝缺失或额外会话", () => {
  assert.deepEqual(
    collectMultiprotocolSessionIds(after),
    sources.map((id) => id + "-" + suffix),
  );
  assert.throws(() => collectMultiprotocolSessionIds(encode(records.slice(1))), /会话身份/u);
  const extra = {
    ...records[0],
    batch: { ...records[0].batch, sessionId: "opcua-" + suffix.replace(/c$/u, "d") },
  };
  assert.throws(() => collectMultiprotocolSessionIds(after + encode([extra])), /会话身份/u);
});

function identity(fresh) {
  return {
    project: "adui-scada-multiprotocol-lab-" + (fresh ? "b" : "a").repeat(32),
    resourceIds: Array.from({ length: 9 }, (_, index) => (fresh ? "b" : "a").repeat(63) + index),
    secretPaths: ["publisher", "gateway"].map(
      (role) => "c:/lab/" + (fresh ? "new/" : "old/") + role,
    ),
    sourceSessions: sources.map((id) => id + "-" + (fresh ? suffix.replace(/c$/u, "d") : suffix)),
  };
}

void test("异常恢复身份：新旧项目、九个资源、两个秘密路径与三来源会话全部独立", () => {
  assert.doesNotThrow(() => assertMultiprotocolFreshIdentity(identity(false), identity(true)));
});

void test("异常恢复身份：任意新旧身份复用或台账缺失均拒绝恢复成功", () => {
  const previous = identity(false);
  for (const field of ["project", "resourceIds", "secretPaths", "sourceSessions"]) {
    const current = identity(true);
    current[field] =
      field === "project" ? previous[field] : [previous[field][0], ...current[field].slice(1)];
    assert.throws(() => assertMultiprotocolFreshIdentity(previous, current), /不独立/u);
  }
  const current = identity(true);
  current.resourceIds.pop();
  assert.throws(() => assertMultiprotocolFreshIdentity(previous, current), /资源身份/u);
});
