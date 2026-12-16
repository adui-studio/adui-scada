import assert from "node:assert/strict";
import test from "node:test";
import {
  assertGatewayTrustDualRetirementConfirmation,
  createGatewayTrustDualRetirementReview,
  gatewayTrustDualRetirementFingerprint,
  reviewGatewayTrustDualRetainedStop,
  reviewGatewayTrustDualRetirementRemainder,
} from "./gateway-trust-db-dual-retirement.mjs";

const neverStarted = "0001-01-01T00:00:00Z";
const startedAt = "2026-12-13T23:52:51.472839974Z";
const finishedAt = "2026-12-14T00:20:00Z";
const databaseId = "a".repeat(64);
const toolId = "b".repeat(64);
const networkId = "c".repeat(64);
const volumeName = "adui-scada-gateway-trust-data";
const stop = "--confirm-stop-retained-dual-lab";
const remove = "--confirm-delete-disposable-retained-dual-lab";
const reject = /双容器退役证据不一致/u;

function fixture() {
  const running = {
    creationId: "1".repeat(32),
    images: {
      database: "sha256:" + "1".repeat(64),
      tool: "sha256:" + "2".repeat(64),
      buildMetadata: "sha256:" + "3".repeat(64),
      buildReport: "sha256:" + "4".repeat(64),
    },
    database: {
      id: databaseId,
      fingerprint: "5".repeat(64),
      state: "running",
      startedAt,
      finishedAt: neverStarted,
      pid: 12449,
      exitCode: 0,
      oomKilled: false,
      errorFree: true,
      process: /** @type {string | null} 主进程固定名称。 */ ("postgres"),
    },
    tool: {
      id: toolId,
      fingerprint: "6".repeat(64),
      state: "created",
      startedAt: neverStarted,
      finishedAt: neverStarted,
      pid: 0,
      exitCode: 0,
      oomKilled: false,
      errorFree: true,
    },
    network: { id: networkId, fingerprint: "7".repeat(64), name: "adui-scada-gateway-trust-net" },
    volume: { name: volumeName, createdAt: "2026-12-13T23:51:00Z", fingerprint: "8".repeat(64) },
    roster: {
      projectContainerIds: [databaseId, toolId],
      creationContainerIds: [databaseId, toolId],
      databaseNameIds: [databaseId],
      toolNameIds: [toolId],
      networkNameIds: [networkId],
      networkProjectIds: [networkId],
      networkCreationIds: [networkId],
      volumeNameIds: [volumeName],
      volumeProjectIds: [volumeName],
      volumeCreationIds: [volumeName],
      volumeReferenceIds: [databaseId],
      networkMemberIds: [databaseId],
    },
  };
  const exited = structuredClone(running);
  Object.assign(exited.database, { state: "exited", pid: 0, finishedAt, process: null });
  exited.roster.networkMemberIds = [];
  return { running, exited };
}

/** @param {ReturnType<typeof fixture>["exited"]} exited 原完整退出投影。 @param {number} step 已完成步数。 */
function remainder(exited, step) {
  const result = structuredClone(exited);
  const roster = result.roster;
  roster.toolNameIds = [];
  roster.projectContainerIds = [databaseId];
  roster.creationContainerIds = [databaseId];
  if (step >= 2) {
    roster.databaseNameIds = [];
    roster.projectContainerIds = [];
    roster.creationContainerIds = [];
    roster.volumeReferenceIds = [];
  }
  if (step >= 3) {
    roster.volumeNameIds = [];
    roster.volumeProjectIds = [];
    roster.volumeCreationIds = [];
  }
  if (step >= 4) {
    roster.networkNameIds = [];
    roster.networkProjectIds = [];
    roster.networkCreationIds = [];
  }
  return {
    ...result,
    tool: null,
    database: step >= 2 ? null : result.database,
    volume: step >= 3 ? null : result.volume,
    network: step >= 4 ? null : result.network,
  };
}

void test("停止和永久退役使用互不通用的独立审批摘要", () => {
  const { running, exited } = fixture();
  const a = gatewayTrustDualRetirementFingerprint(running, "stop");
  const b = gatewayTrustDualRetirementFingerprint(exited, "retire");
  assert.match(a, /^[0-9a-f]{64}$/u);
  assert.notEqual(a, b);
  assertGatewayTrustDualRetirementConfirmation(running, "stop", [stop, a]);
  assertGatewayTrustDualRetirementConfirmation(exited, "retire", [remove, b]);
  assert.throws(
    () => assertGatewayTrustDualRetirementConfirmation(exited, "retire", [remove, a]),
    reject,
  );
  assert.throws(
    () => assertGatewayTrustDualRetirementConfirmation(running, "stop", [remove, a]),
    reject,
  );
  assert.throws(
    () => assertGatewayTrustDualRetirementConfirmation(running, "stop", [stop, a, "额外参数"]),
    reject,
  );
  assert.throws(() => gatewayTrustDualRetirementFingerprint(running, "retire"), reject);
  assert.throws(() => gatewayTrustDualRetirementFingerprint(exited, "stop"), reject);
});

void test("同一证据对象键序不同不改变审批摘要", () => {
  const { running } = fixture();
  const reordered = {
    ...running,
    images: {
      buildReport: running.images.buildReport,
      buildMetadata: running.images.buildMetadata,
      tool: running.images.tool,
      database: running.images.database,
    },
  };
  assert.equal(
    gatewayTrustDualRetirementFingerprint(reordered, "stop"),
    gatewayTrustDualRetirementFingerprint(running, "stop"),
  );
});

void test("审批摘要绑定原构建证据、创建代次和实际稳定资源身份", () => {
  const { running } = fixture();
  const a = gatewayTrustDualRetirementFingerprint(running, "stop");
  for (const change of [
    (/** @type {typeof running} 投影。 */ s) => {
      s.images.buildReport = "sha256:" + "9".repeat(64);
    },
    (/** @type {typeof running} 投影。 */ s) => {
      s.images.buildMetadata = "sha256:" + "9".repeat(64);
    },
    (/** @type {typeof running} 投影。 */ s) => {
      s.creationId = "9".repeat(32);
    },
    (/** @type {typeof running} 投影。 */ s) => {
      s.database.pid += 1;
    },
    (/** @type {typeof running} 投影。 */ s) => {
      s.volume.createdAt = finishedAt;
    },
    (/** @type {typeof running} 投影。 */ s) => {
      s.tool.fingerprint = "9".repeat(64);
    },
  ]) {
    const changed = structuredClone(running);
    change(changed);
    assert.throws(
      () => assertGatewayTrustDualRetirementConfirmation(changed, "stop", [stop, a]),
      reject,
    );
  }
});

void test("停止必须确认原数据库主进程而非任意运行态容器", () => {
  for (const change of [
    { process: "sh" },
    { pid: 0 },
    { finishedAt },
    { exitCode: 1 },
    { oomKilled: true },
    { errorFree: false },
  ]) {
    const { running } = fixture();
    Object.assign(running.database, change);
    assert.throws(() => gatewayTrustDualRetirementFingerprint(running, "stop"), reject);
  }
});

void test("工具必须从未启动且不得存在额外引用", () => {
  for (const change of [
    { state: "exited" },
    { startedAt },
    { finishedAt },
    { pid: 2 },
    { exitCode: 1 },
    { oomKilled: true },
    { errorFree: false },
  ]) {
    const { running } = fixture();
    Object.assign(running.tool, change);
    assert.throws(() => gatewayTrustDualRetirementFingerprint(running, "stop"), reject);
  }
  const { running } = fixture();
  for (const ids of Object.values(running.roster)) {
    ids.push("外部引用");
    assert.throws(() => gatewayTrustDualRetirementFingerprint(running, "stop"), reject);
    ids.pop();
  }
});

void test("固定资源名称和完整标识不得替换或重合", () => {
  const { running } = fixture();
  running.volume.name = "其他项目数据卷";
  assert.throws(() => gatewayTrustDualRetirementFingerprint(running, "stop"), reject);
  running.volume.name = volumeName;
  running.network.name = "其他项目网络";
  assert.throws(() => gatewayTrustDualRetirementFingerprint(running, "stop"), reject);
  running.network.name = "adui-scada-gateway-trust-net";
  running.tool.id = databaseId;
  assert.throws(() => gatewayTrustDualRetirementFingerprint(running, "stop"), reject);
});

void test("数据库零退出后仍须保持原代次及全部资源", () => {
  const { running, exited } = fixture();
  reviewGatewayTrustDualRetainedStop(running, exited);
  assert.equal(running.database.state, "running");
  assert.equal(exited.tool.state, "created");
  assert.throws(
    () => reviewGatewayTrustDualRetainedStop(running, { ...exited, tool: null }),
    reject,
  );
  exited.database.startedAt = "2026-12-14T00:00:00Z";
  assert.throws(() => reviewGatewayTrustDualRetainedStop(running, exited), reject);
});

void test("退出非零、结束时间异常或进程仍存在均拒绝", () => {
  for (const change of [
    { exitCode: 137 },
    { oomKilled: true },
    { finishedAt: neverStarted },
    { finishedAt: "2026-12-13T23:00:00Z" },
    { pid: 1 },
    { process: "postgres" },
  ]) {
    const { running, exited } = fixture();
    Object.assign(exited.database, change);
    assert.throws(() => reviewGatewayTrustDualRetainedStop(running, exited), reject);
  }
});

void test("停止后任一稳定资源、镜像或构建证据漂移均拒绝", () => {
  for (const key of ["database", "tool", "network", "volume"]) {
    const { running, exited } = fixture();
    const resource =
      key === "database"
        ? exited.database
        : key === "tool"
          ? exited.tool
          : key === "network"
            ? exited.network
            : exited.volume;
    resource.fingerprint = "9".repeat(64);
    assert.throws(() => reviewGatewayTrustDualRetainedStop(running, exited), reject);
  }
  const { running, exited } = fixture();
  exited.images.tool = "sha256:" + "9".repeat(64);
  assert.throws(() => reviewGatewayTrustDualRetainedStop(running, exited), reject);
});

void test("精确退役逐步验证工具、数据库、专用卷和网络", () => {
  const { exited } = fixture();
  for (let step = 1; step <= 4; step += 1) {
    reviewGatewayTrustDualRetirementRemainder(exited, remainder(exited, step), step);
  }
  assert.equal(exited.tool.id, toolId);
  assert.equal(exited.database.id, databaseId);
  assert.equal(exited.volume.name, volumeName);
  assert.equal(exited.network.id, networkId);
});

void test("退役拒绝跳步、残留、外部引用、替换卷和镜像证据漂移", () => {
  const { exited } = fixture();
  for (const step of [0, 5, 1.5]) {
    assert.throws(
      () => reviewGatewayTrustDualRetirementRemainder(exited, remainder(exited, 1), step),
      reject,
    );
  }
  assert.throws(
    () => reviewGatewayTrustDualRetirementRemainder(exited, remainder(exited, 2), 1),
    reject,
  );
  const first = remainder(exited, 1);
  assert.throws(
    () => reviewGatewayTrustDualRetirementRemainder(exited, { ...first, tool: exited.tool }, 1),
    reject,
  );
  first.roster.volumeReferenceIds.push(toolId);
  assert.throws(() => reviewGatewayTrustDualRetirementRemainder(exited, first, 1), reject);
  const second = remainder(exited, 2);
  assert.throws(
    () =>
      reviewGatewayTrustDualRetirementRemainder(
        exited,
        { ...second, volume: { ...exited.volume, createdAt: finishedAt } },
        2,
      ),
    reject,
  );
  const last = remainder(exited, 4);
  last.images.buildReport = "sha256:" + "9".repeat(64);
  assert.throws(() => reviewGatewayTrustDualRetirementRemainder(exited, last, 4), reject);
});

void test("退役复核器只允许顺序单次消费并在失败后关闭", () => {
  const { exited } = fixture();
  const args = [remove, gatewayTrustDualRetirementFingerprint(exited, "retire")];
  const review = createGatewayTrustDualRetirementReview(exited, args);
  for (let step = 1; step <= 4; step += 1) {
    assert.deepEqual(review.reviewNext(remainder(exited, step), step), {
      completed: step,
      reviewComplete: step === 4,
    });
  }
  assert.throws(() => review.reviewNext(remainder(exited, 4), 4), reject);
  const skipped = createGatewayTrustDualRetirementReview(exited, args);
  assert.throws(() => skipped.reviewNext(remainder(exited, 2), 2), reject);
  assert.throws(() => skipped.reviewNext(remainder(exited, 1), 1), reject);
  const drift = createGatewayTrustDualRetirementReview(exited, args);
  const first = remainder(exited, 1);
  first.images.tool = "sha256:" + "9".repeat(64);
  assert.throws(() => drift.reviewNext(first, 1), reject);
  assert.throws(() => drift.reviewNext(remainder(exited, 1), 1), reject);
  const original = structuredClone(exited);
  const copied = createGatewayTrustDualRetirementReview(exited, args);
  exited.volume.fingerprint = "9".repeat(64);
  assert.throws(() => copied.reviewNext(remainder(exited, 1), 1), reject);
  assert.equal(original.volume.fingerprint, "8".repeat(64));
});

/** @param {ReturnType<typeof fixture>} value 本次失败探针合成现场。 */
function failedProbe(value) {
  for (const snapshot of [value.running, value.exited]) {
    Object.assign(snapshot.tool, {
      state: "exited",
      exitCode: 1,
      startedAt: "2026-12-13T23:53:00.000000001Z",
      finishedAt: "2026-12-13T23:53:02.600000001Z",
    });
  }
  return value;
}

void test("非零退出工具仅允许独立退役用途且旧审批拒绝", () => {
  const { running, exited } = failedProbe(fixture());
  const mode = "failed-probe";
  const a = gatewayTrustDualRetirementFingerprint(running, "stop", mode);
  const b = gatewayTrustDualRetirementFingerprint(exited, "retire", mode);
  assert.notEqual(a, b);
  assertGatewayTrustDualRetirementConfirmation(
    running,
    "stop",
    ["--confirm-stop-retained-failed-probe-lab", a],
    mode,
  );
  assertGatewayTrustDualRetirementConfirmation(
    exited,
    "retire",
    ["--confirm-delete-disposable-retained-failed-probe-lab", b],
    mode,
  );
  assert.throws(() => gatewayTrustDualRetirementFingerprint(running, "stop"), reject);
  assert.throws(
    () => gatewayTrustDualRetirementFingerprint(fixture().running, "stop", mode),
    reject,
  );
  assert.throws(
    () => assertGatewayTrustDualRetirementConfirmation(running, "stop", [stop, a], mode),
    reject,
  );
  assert.throws(
    () =>
      assertGatewayTrustDualRetirementConfirmation(
        exited,
        "retire",
        ["--confirm-delete-disposable-retained-failed-probe-lab", a],
        mode,
      ),
    reject,
  );
  reviewGatewayTrustDualRetainedStop(running, exited, mode);
  const review = createGatewayTrustDualRetirementReview(
    exited,
    ["--confirm-delete-disposable-retained-failed-probe-lab", b],
    mode,
  );
  for (let step = 1; step <= 4; step += 1) {
    assert.equal(review.reviewNext(remainder(exited, step), step).reviewComplete, step === 4);
  }
  assert.equal(exited.tool.exitCode, 1);
});

void test("失败工具必须保持原非零退出代次并拒绝故障漂移与额外引用", () => {
  for (const change of [
    { state: "running" },
    { state: "created" },
    { exitCode: 0 },
    { exitCode: 137 },
    { pid: 1 },
    { oomKilled: true },
    { errorFree: false },
    { startedAt: neverStarted },
    { finishedAt: neverStarted },
    { finishedAt: "2026-12-13T23:52:00Z" },
  ]) {
    const { running } = failedProbe(fixture());
    Object.assign(running.tool, change);
    assert.throws(
      () => gatewayTrustDualRetirementFingerprint(running, "stop", "failed-probe"),
      reject,
    );
  }
  const { running, exited } = failedProbe(fixture());
  exited.tool.finishedAt = "2026-12-13T23:53:03Z";
  assert.throws(() => reviewGatewayTrustDualRetainedStop(running, exited, "failed-probe"), reject);
  running.roster.volumeReferenceIds.push(toolId);
  assert.throws(
    () => gatewayTrustDualRetirementFingerprint(running, "stop", "failed-probe"),
    reject,
  );
});
