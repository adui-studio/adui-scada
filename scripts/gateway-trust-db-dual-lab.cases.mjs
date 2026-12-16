import assert from "node:assert/strict";
import { test } from "node:test";
import { executeGatewayTrustDualLabCandidate } from "./gateway-trust-db-dual-lab.mjs";

function fixture() {
  /** @type {string[]} 记录实际调用顺序。 */
  const calls = [];
  const settings = {
    fail: "",
    closeFail: false,
    releaseFail: false,
    discardFail: false,
    approval: /** @type {unknown} 固定审批必须同步返回空值。 */ (undefined),
    planMismatch: false,
    stoppedMismatch: false,
    runningMismatch: false,
    copiedRunning: false,
    probeMismatch: false,
  };
  /** @param {string} name 固定调用步骤。 */
  function step(name) {
    calls.push(name);
    if (settings.fail === name) throw new Error("禁止回显的模拟秘密");
  }
  const runner = Object.freeze({});
  const image = Object.freeze({ imageId: "sha256:" + "a".repeat(64) });
  const reserved = Object.freeze({});
  const database = Object.freeze({ containerId: "b".repeat(64), creationId: "c".repeat(32) });
  const plan = Object.freeze({
    databaseId: database.containerId,
    creationId: database.creationId,
    imageId: image.imageId,
    startupAdmitted: false,
  });
  const stopped = Object.freeze({
    status: "GATEWAY_TRUST_DUAL_STOPPED_CREATION_VERIFIED",
    databaseId: database.containerId,
    toolId: "d".repeat(64),
    imageId: image.imageId,
    toolCreationVerified: true,
    startupAdmitted: false,
  });
  const lease = {
    release() {
      step("release");
      if (settings.releaseFail) throw new Error("禁止回显的模拟秘密");
    },
  };
  const running = Object.freeze({
    databaseId: stopped.databaseId,
    toolId: stopped.toolId,
    imageId: image.imageId,
    bootstrapHandoff: true,
    toolStopped: true,
    toolStarted: false,
    toolCreationVerified: true,
    startupAdmitted: false,
    databaseAuthenticated: false,
    databaseAdmissionPassed: false,
    databaseWriteAdmitted: false,
    productionAdmitted: false,
    async closeLocalAttachment() {
      step("close");
      if (settings.closeFail) throw new Error("禁止回显的模拟秘密");
    },
  });
  const probe = Object.freeze({
    databaseId: running.databaseId,
    toolId: running.toolId,
    imageId: image.imageId,
    readyFrameMatched: true,
    finishFrameSent: true,
    doneFrameMatched: true,
    localAttachmentClosed: true,
    remoteExitSnapshotMatched: true,
    dualRuntimeSnapshotMatched: true,
    toolExited: true,
    runtimeHostFingerprint: "e".repeat(64),
    exitHostFingerprint: "f".repeat(64),
    databaseAuthenticated: false,
    startupAdmitted: false,
    databaseAdmissionPassed: false,
    databaseWriteAdmitted: false,
    productionAdmitted: false,
    hidden: "禁止回显的模拟秘密",
  });
  /** @param {object} r 原宿主端口。 @param {{imageId: string}} i 原镜像证据。 */
  function checkInput(r, i) {
    assert.equal(r, runner);
    assert.equal(i, image);
  }
  const operations = {
    /** @param {object} r 原宿主端口。 @param {{imageId: string}} i 原镜像证据。 */
    preflight(r, i) {
      checkInput(r, i);
      step("preflight");
    },
    /** @param {object} r 原宿主端口。 @param {{imageId: string}} i 原镜像证据。 */
    assertApproved(r, i) {
      checkInput(r, i);
      step("approval");
      return settings.approval;
    },
    async createLease() {
      step("lease");
      return lease;
    },
    /** @param {object} r 原宿主端口。 */
    reserve(r) {
      assert.equal(r, runner);
      step("reserve");
      return reserved;
    },
    /** @param {object} r 原宿主端口。 @param {typeof reserved} s 原资源登记。 */
    createDatabase(r, s) {
      assert.equal(r, runner);
      assert.equal(s, reserved);
      step("database");
      return database;
    },
    /** @param {object} r 原宿主端口。 @param {typeof database} d 原数据库登记。 @param {{imageId: string}} i 原镜像证据。 */
    prepareTool(r, d, i) {
      checkInput(r, i);
      assert.equal(d, database);
      step("plan");
      return settings.planMismatch ? Object.freeze({ ...plan, databaseId: "0".repeat(64) }) : plan;
    },
    /** @param {object} r 原宿主端口。 @param {{databaseId: string}} p 待撤销候选。 */
    discardPlan(r, p) {
      assert.equal(r, runner);
      assert.equal(p.databaseId, "0".repeat(64));
      step("discardPlan");
      if (settings.discardFail) throw new Error("禁止回显的模拟秘密");
    },
    /** @param {object} r 原宿主端口。 @param {typeof plan} p 原工具候选。 */
    createTool(r, p) {
      assert.equal(r, runner);
      assert.equal(p, plan);
      step("tool");
      return settings.stoppedMismatch
        ? Object.freeze({ ...stopped, toolId: database.containerId })
        : stopped;
    },
    /** @param {object} r 原宿主端口。 @param {{toolId: string}} c 待撤销双容器登记。 */
    discardStopped(r, c) {
      assert.equal(r, runner);
      assert.equal(c.toolId, database.containerId);
      step("discardStopped");
      if (settings.discardFail) throw new Error("禁止回显的模拟秘密");
    },
    /** @param {object} r 原宿主端口。 @param {typeof stopped} c 原双容器登记。 @param {typeof lease} l 原凭据。 */
    async startDatabase(r, c, l) {
      assert.equal(r, runner);
      assert.equal(c, stopped);
      assert.equal(l, lease);
      step("start");
      return settings.runningMismatch
        ? Object.freeze({ ...running, toolId: "0".repeat(64) })
        : running;
    },
    classifyDatabaseStartupFailure:
      /** @type {((error: unknown) => {stage: string, attachmentReclaimFailed: boolean} | undefined) | undefined} 固定宿主失败分类。 */ (
        undefined
      ),
    /** @param {object} r 原宿主端口。 @param {typeof running} u 原运行态登记。 */
    verifyRunning(r, u) {
      assert.equal(r, runner);
      assert.equal(u, running);
      step("verify");
      return settings.copiedRunning ? Object.freeze({ ...u }) : u;
    },
    classifyNativeProbeFailure:
      /** @type {((error: unknown) => {stage: string, probeStage: string | undefined, attachmentReclaimFailed: boolean} | undefined) | undefined} 固定工具失败分类。 */ (
        undefined
      ),
    /** @param {object} r 原宿主端口。 @param {typeof running} u 原运行态登记。 */
    async startProbe(r, u) {
      assert.equal(r, runner);
      assert.equal(u, running);
      step("probe");
      return settings.probeMismatch
        ? Object.freeze({ ...probe, exitHostFingerprint: probe.runtimeHostFingerprint })
        : probe;
    },
  };
  return {
    calls,
    settings,
    operations,
    run: () => executeGatewayTrustDualLabCandidate(runner, image, operations),
  };
}

void test("缺少独立审批时不创建凭据、网络、卷或容器", async () => {
  for (const approval of [
    true,
    false,
    {},
    Promise.resolve(undefined),
    Promise.reject(new Error("禁止回显")),
  ]) {
    const f = fixture();
    f.settings.approval = approval;
    await assert.rejects(f.run(), /镜像风险与独立操作审批/u);
    assert.deepEqual(f.calls, ["preflight", "approval"]);
  }
  const denied = fixture();
  denied.settings.fail = "approval";
  await assert.rejects(denied.run(), /镜像风险与独立操作审批/u);
  assert.deepEqual(denied.calls, ["preflight", "approval"]);
});

void test("候选编排使用同一端口和原始登记且不签发真实准入", async () => {
  const f = fixture();
  const result = await f.run();
  assert.deepEqual(f.calls, [
    "preflight",
    "approval",
    "preflight",
    "lease",
    "preflight",
    "reserve",
    "database",
    "plan",
    "tool",
    "start",
    "verify",
    "probe",
    "close",
    "release",
  ]);
  assert.equal(result.status, "GATEWAY_TRUST_DUAL_LAB_PROBE_CANDIDATE_COMPLETE");
  assert.equal(result.toolProbeCompleted, true);
  assert.equal(result.toolExitSnapshotMatched, true);
  assert.equal(result.databaseLocalAttachmentClosed, true);
  assert.equal(result.hostSecretLeaseReleased, true);
  assert.equal(result.databaseAuthenticated, false);
  assert.equal(result.databaseBackendsReclaimed, false);
  assert.equal(result.remoteRuntimeAfterDetachVerified, false);
  assert.equal(result.reusableSession, false);
  assert.equal(result.runtimeIsolationVerified, false);
  assert.equal(result.businessSchemaWritten, false);
  assert.equal(result.startupAdmitted, false);
  assert.equal(result.databaseAdmissionPassed, false);
  assert.equal(result.planAdmitted, false);
  assert.equal(result.databaseWriteAdmitted, false);
  assert.equal(result.productionAdmitted, false);
  assert.ok(Object.isFrozen(result));
  assert.doesNotMatch(JSON.stringify(result), /禁止回显/u);
});

void test("审批后及凭据准备后复验漂移均阻止任何资源创建", async () => {
  for (const occurrence of [2, 3]) {
    const f = fixture();
    const original = f.operations.preflight.bind(f.operations);
    let observed = 0;
    f.operations.preflight = (r, i) => {
      original(r, i);
      observed += 1;
      if (observed === occurrence) throw new Error("禁止回显的模拟秘密");
    };
    await assert.rejects(f.run(), /空资源复核/u);
    assert.ok(!f.calls.includes("reserve"));
    assert.equal(f.calls.includes("release"), occurrence === 3);
  }
});

void test("每个编排失败阶段立即停止且只回收已取得的本地资源", async () => {
  for (const failed of [
    "preflight",
    "lease",
    "reserve",
    "database",
    "plan",
    "tool",
    "start",
    "verify",
    "probe",
  ]) {
    const f = fixture();
    f.settings.fail = failed;
    await assert.rejects(f.run(), /保留远端现场，禁止重试或自动删除/u);
    const expected = ["preflight", "lease"].includes(failed)
      ? []
      : ["verify", "probe"].includes(failed)
        ? ["close", "release"]
        : ["release"];
    assert.deepEqual(f.calls.slice(f.calls.indexOf(failed) + 1), expected);
  }
});

void test("错数据库候选或相同工具标识拒绝并撤销尚未消费登记", async () => {
  const plan = fixture();
  plan.settings.planMismatch = true;
  await assert.rejects(plan.run(), /同进程工具候选准备/u);
  assert.deepEqual(plan.calls.slice(-3), ["plan", "discardPlan", "release"]);
  const stopped = fixture();
  stopped.settings.stoppedMismatch = true;
  await assert.rejects(stopped.run(), /固定工具创建与来源核验/u);
  assert.deepEqual(stopped.calls.slice(-3), ["tool", "discardStopped", "release"]);
});

void test("交接身份漂移、复制登记或退出代次不明不得交付成功", async () => {
  for (const key of /** @type {const} 三种证据错误。 */ ([
    "runningMismatch",
    "copiedRunning",
    "probeMismatch",
  ])) {
    const f = fixture();
    f.settings[key] = true;
    await assert.rejects(f.run(), /保留远端现场，禁止重试或自动删除/u);
    assert.deepEqual(f.calls.slice(-2), ["close", "release"]);
    assert.equal(f.calls.includes("probe"), key === "probeMismatch");
  }
});

void test("本地附着与凭据双重回收失败均固定脱敏且独立报告", async () => {
  const f = fixture();
  f.settings.fail = "probe";
  f.settings.closeFail = true;
  f.settings.releaseFail = true;
  await assert.rejects(f.run(), {
    message:
      "可信采集双容器候选失败：固定工具探针及退出核验；数据库本地附着回收未确认；本地凭据回收未确认；保留远端现场，禁止重试或自动删除",
  });
  assert.deepEqual(f.calls.slice(-2), ["close", "release"]);
  const completed = fixture();
  completed.settings.closeFail = true;
  await assert.rejects(completed.run(), /数据库本地附着回收未确认/u);
  assert.deepEqual(completed.calls.slice(-2), ["close", "release"]);
});

void test("候选撤销失败不能阻止独立凭据回收", async () => {
  const f = fixture();
  f.settings.planMismatch = true;
  f.settings.discardFail = true;
  f.settings.releaseFail = true;
  await assert.rejects(f.run(), {
    message:
      "可信采集双容器候选失败：同进程工具候选准备；本地工具候选撤销未确认；本地凭据回收未确认；保留远端现场，禁止重试或自动删除",
  });
  assert.deepEqual(f.calls.slice(-2), ["discardPlan", "release"]);
});

void test("数据库引导失败保留固定宿主子阶段和独立回收失败", async () => {
  const f = fixture();
  f.settings.fail = "start";
  f.settings.releaseFail = true;
  f.operations.classifyDatabaseStartupFailure = (error) => {
    assert.ok(error instanceof Error);
    return { stage: "双容器数据库启动前后过渡比较", attachmentReclaimFailed: true };
  };
  await assert.rejects(f.run(), {
    message:
      "可信采集双容器候选失败：数据库引导与交接；数据库子阶段：双容器数据库启动前后过渡比较；数据库本地附着回收未确认；本地凭据回收未确认；保留远端现场，禁止重试或自动删除",
  });
  assert.deepEqual(f.calls.slice(-2), ["start", "release"]);
});

void test("未知分类、分类器异常及其他阶段不允许覆盖原固定错误或阻止回收", async () => {
  for (const mode of ["未知分类", "分类异常", "其他阶段"]) {
    const f = fixture();
    f.settings.fail = mode === "其他阶段" ? "verify" : "start";
    let called = false;
    f.operations.classifyDatabaseStartupFailure = () => {
      called = true;
      if (mode === "分类异常") throw new Error("禁止回显的模拟秘密");
      return { stage: "禁止回显的模拟秘密", attachmentReclaimFailed: true };
    };
    const stage = mode === "其他阶段" ? "数据库交接态复核" : "数据库引导与交接";
    await assert.rejects(f.run(), {
      message: "可信采集双容器候选失败：" + stage + "；保留远端现场，禁止重试或自动删除",
    });
    assert.equal(called, mode !== "其他阶段");
    assert.equal(f.calls.at(-1), "release");
  }

  const f = fixture();
  f.settings.fail = "start";
  let reads = 0;
  f.operations.classifyDatabaseStartupFailure = () => ({
    get stage() {
      reads += 1;
      return reads === 1 ? "固定数据库引导交接" : "禁止回显的模拟秘密";
    },
    attachmentReclaimFailed: false,
  });
  await assert.rejects(f.run(), {
    message:
      "可信采集双容器候选失败：数据库引导与交接；数据库子阶段：固定数据库引导交接；保留远端现场，禁止重试或自动删除",
  });
  assert.equal(reads, 1);
  assert.equal(f.calls.at(-1), "release");
});

void test("工具探针失败保留宿主与管道子阶段及独立回收失败", async () => {
  const f = fixture();
  f.settings.fail = "probe";
  f.settings.releaseFail = true;
  f.operations.classifyNativeProbeFailure = (error) => {
    assert.ok(error instanceof Error);
    return {
      stage: "工具运行态共享网络过渡比较",
      probeStage: "双容器运行态复验",
      attachmentReclaimFailed: true,
    };
  };
  await assert.rejects(f.run(), {
    message:
      "可信采集双容器候选失败：固定工具探针及退出核验；工具子阶段：工具运行态共享网络过渡比较；工具管道阶段：双容器运行态复验；工具本地附着回收未确认；本地凭据回收未确认；保留远端现场，禁止重试或自动删除",
  });
  assert.deepEqual(f.calls.slice(-3), ["probe", "close", "release"]);
});

void test("工具分类仅接受固定阶段且错误分类不能阻止本地回收", async () => {
  for (const mode of ["未知宿主阶段", "未知管道阶段", "分类异常", "其他阶段"]) {
    const f = fixture();
    f.settings.fail = mode === "其他阶段" ? "verify" : "probe";
    let called = false;
    f.operations.classifyNativeProbeFailure = () => {
      called = true;
      if (mode === "分类异常") throw new Error("禁止回显");
      return {
        stage: mode === "未知宿主阶段" ? "禁止回显" : "工具运行态再次复核",
        probeStage: mode === "未知管道阶段" ? "禁止回显" : "双容器运行态复验",
        attachmentReclaimFailed: true,
      };
    };
    await assert.rejects(f.run(), {
      message:
        "可信采集双容器候选失败：" +
        (mode === "其他阶段" ? "数据库交接态复核" : "固定工具探针及退出核验") +
        "；保留远端现场，禁止重试或自动删除",
    });
    assert.equal(called, mode !== "其他阶段");
    assert.deepEqual(f.calls.slice(-2), ["close", "release"]);
  }

  const f = fixture();
  f.settings.fail = "probe";
  let reads = 0;
  f.operations.classifyNativeProbeFailure = () => ({
    get stage() {
      reads += 1;
      return reads === 1 ? "工具共享网络来源复验" : "禁止回显";
    },
    probeStage: undefined,
    attachmentReclaimFailed: false,
  });
  await assert.rejects(f.run(), {
    message:
      "可信采集双容器候选失败：固定工具探针及退出核验；工具子阶段：工具共享网络来源复验；保留远端现场，禁止重试或自动删除",
  });
  assert.equal(reads, 1);
  assert.deepEqual(f.calls.slice(-2), ["close", "release"]);
});

void test("工具过渡拒绝仅透传固定诊断且不影响独立回收", async () => {
  for (const entry of [
    {
      diagnostic:
        "深比较：tool.NetworkSettings.Ports，空值形态不同（null→空对象）；" +
        "深比较：tool.HostConfig.ReadonlyRootfs，值不同",
      expected: true,
    },
    { diagnostic: "创建态约束：HostsPath", expected: true },
    { diagnostic: "禁止回显的模拟秘密", expected: false },
    { diagnostic: "深比较：tool.禁止回显的键，值不同", expected: false },
  ]) {
    const f = fixture();
    f.settings.fail = "probe";
    let reads = 0;
    f.operations.classifyNativeProbeFailure = () => ({
      stage: "工具运行态共享网络过渡比较",
      probeStage: "双容器运行态复验",
      attachmentReclaimFailed: true,
      get transitionDiagnostic() {
        reads += 1;
        return reads === 1 ? entry.diagnostic : "禁止回显的模拟秘密";
      },
    });
    await assert.rejects(f.run(), {
      message:
        "可信采集双容器候选失败：固定工具探针及退出核验；工具子阶段：工具运行态共享网络过渡比较；工具管道阶段：双容器运行态复验；工具本地附着回收未确认" +
        (entry.expected ? "；工具过渡拒绝：" + entry.diagnostic : "") +
        "；保留远端现场，禁止重试或自动删除",
    });
    assert.equal(reads, 1);
    assert.deepEqual(f.calls.slice(-2), ["close", "release"]);
  }
});

void test("工具来源复验独立于过渡比较且拒绝该阶段附带过渡诊断", async () => {
  for (const stage of ["工具运行态共享网络来源复验", "工具退出态共享网络来源复验"]) {
    const f = fixture();
    f.settings.fail = "probe";
    let reads = 0;
    f.operations.classifyNativeProbeFailure = () => ({
      stage,
      probeStage: "双容器运行态复验",
      attachmentReclaimFailed: false,
      get transitionDiagnostic() {
        reads += 1;
        return "创建态约束：HostsPath";
      },
    });
    await assert.rejects(f.run(), {
      message:
        "可信采集双容器候选失败：固定工具探针及退出核验；工具子阶段：" +
        stage +
        "；工具管道阶段：双容器运行态复验；保留远端现场，禁止重试或自动删除",
    });
    assert.equal(reads, 0);
    assert.deepEqual(f.calls.slice(-2), ["close", "release"]);
  }
});
