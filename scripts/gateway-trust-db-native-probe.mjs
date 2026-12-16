import { performance } from "node:perf_hooks";

const readyFrame = Buffer.from("GATEWAY_TRUST_NATIVE_TOOL_READY\n", "ascii");
const finishFrame = Buffer.from("GATEWAY_TRUST_NATIVE_TOOL_FINISH\n", "ascii");
const doneFrame = Buffer.from("GATEWAY_TRUST_NATIVE_TOOL_DONE\n", "ascii");
const defaults = Object.freeze({ runMs: 15000, closeMs: 3000 });

/** @type {WeakMap<object, Readonly<{stage: string, attachmentReclaimFailed: boolean}>>} 仅本模块签发的固定失败诊断。 */
const probeFailures = new WeakMap();

/** @param {unknown} error 原失败对象，不信任外部异常文本。 */
export function classifyGatewayTrustNativeProbeFailure(error) {
  return error !== null && typeof error === "object" ? probeFailures.get(error) : undefined;
}

/** @param {string} stage 固定脱敏诊断阶段。 @param {boolean} [attachmentReclaimFailed] 本地附着回收未确认。 */
function failure(stage, attachmentReclaimFailed = false) {
  const error = new Error(
    "可信采集固定工具附着失败：" +
      stage +
      (attachmentReclaimFailed ? "；本地附着回收未确认" : "") +
      "；禁止重试或自动删除",
  );
  probeFailures.set(error, Object.freeze({ stage, attachmentReclaimFailed }));
  return error;
}

/**
 * 一次性固定探针的内部附着编排；不接受命令、秘密或任意输入。
 * 两个核验端口必须同步完成。调用方负责绑定宿主原记录与独立操作审批。
 * 本地 close 不代表远端容器退出；只有独立后置核验成功才返回有限证据。
 * @param {() => import("node:child_process").ChildProcessWithoutNullStreams} start 固定启动附着端口。
 * @param {() => void} observe 双容器运行态宿主复验。
 * @param {() => void} verifyExited 远端工具退出后宿主复验。
 * @param {{runMs: number, closeMs: number}} limits 内部测试仅允许收紧预算。
 */
export async function executeGatewayTrustNativeProbe(
  start,
  observe,
  verifyExited,
  limits = defaults,
) {
  if (
    !Number.isSafeInteger(limits.runMs) ||
    limits.runMs < 1 ||
    limits.runMs > defaults.runMs ||
    !Number.isSafeInteger(limits.closeMs) ||
    limits.closeMs < 1 ||
    limits.closeMs > defaults.closeMs
  )
    throw failure("预算无效");

  const started = performance.now();
  /** @type {ReturnType<typeof start>} 本次唯一附着进程。 */
  let child;
  try {
    child = start();
  } catch {
    throw failure("启动附着未确认");
  }
  let closed = false;
  let finishing = false;
  let flushed = false;
  let received = 0;
  let rejected = "";
  /** @type {() => void} 固定就绪帧完成信号。 */
  let signalReady = () => {};
  /** @type {() => void} 异常信号。 */
  let signalFailure = () => {};
  const ready = new Promise((resolve) => {
    signalReady = () => resolve(undefined);
  });
  const failed = new Promise((resolve) => {
    signalFailure = () => resolve(undefined);
  });
  const completed = new Promise((resolve) => {
    child.once("close", (code, signal) => {
      closed = true;
      if (
        !finishing ||
        !flushed ||
        received !== doneFrame.length ||
        code !== 0 ||
        signal !== null
      ) {
        fail("附着退出或完成帧不一致");
      }
      resolve(undefined);
    });
  });

  /** @param {string} stage 固定失败阶段。 */
  function fail(stage) {
    if (rejected) return;
    rejected = stage;
    signalFailure();
  }

  function withinBudget() {
    return performance.now() - started < limits.runMs;
  }

  function assertActive() {
    if (
      rejected ||
      closed ||
      child.exitCode !== null ||
      child.signalCode !== null ||
      received !== readyFrame.length ||
      !withinBudget()
    ) {
      throw failure(rejected || "观察窗口已失效");
    }
  }

  child.on("error", () => fail("附着进程异常"));
  child.stdin.on("error", () => fail("输入管道异常"));
  child.stdout.on("error", () => fail("输出管道异常"));
  child.stderr.on("error", () => fail("诊断管道异常"));
  child.stderr.on("data", () => fail("收到外部诊断"));
  child.stdout.on("data", (chunk) => {
    if (rejected) return;
    const expected = finishing ? doneFrame : readyFrame;
    if (
      !Buffer.isBuffer(chunk) ||
      received + chunk.length > expected.length ||
      !chunk.equals(expected.subarray(received, received + chunk.length))
    ) {
      fail("固定输出帧不一致");
      return;
    }
    received += chunk.length;
    if (!finishing && received === readyFrame.length) signalReady();
  });
  const timer = setTimeout(
    () => fail("固定观察预算耗尽"),
    Math.max(0, limits.runMs - (performance.now() - started)),
  );

  let stage = "就绪帧未确认";
  try {
    await Promise.race([ready, failed]);
    assertActive();
    stage = "双容器运行态复验";
    if (observe() !== undefined) throw failure(stage);
    // 同步宿主检查可能阻塞事件循环，发送 FINISH 前仍需重新检查单调时钟。
    assertActive();
    stage = "固定完成帧及附着退出";
    finishing = true;
    received = 0;
    child.stdin.end(finishFrame, (/** @type {Error | undefined} 写入回调异常。 */ error) => {
      if (error) fail("固定输入写入失败");
      else flushed = true;
    });
    await Promise.race([completed, failed]);
    if (rejected || !closed || !flushed || received !== doneFrame.length || !withinBudget()) {
      throw failure(rejected || stage);
    }
    clearTimeout(timer);
    stage = "远端工具退出复验";
    if (verifyExited() !== undefined) throw failure(stage);
    return Object.freeze({
      readyFrameMatched: true,
      finishFrameSent: true,
      doneFrameMatched: true,
      localAttachmentClosed: true,
      remoteExitSnapshotMatched: true,
      runtimeIsolationVerified: false,
      startupAdmitted: false,
      databaseAdmissionPassed: false,
      databaseWriteAdmitted: false,
      productionAdmitted: false,
    });
  } catch {
    // 回收导致的预期终止不能覆盖首个失败阶段。
    const failedStage = rejected || stage;
    if (!closed) {
      try {
        child.kill("SIGKILL");
      } catch {
        /* 仍须独立等待本地 close。 */
      }
      /** @type {ReturnType<typeof setTimeout> | undefined} 本地回收期限。 */
      let deadline;
      try {
        const reclaimed = await Promise.race([
          completed.then(() => true),
          new Promise((resolve) => {
            deadline = setTimeout(() => resolve(false), limits.closeMs);
          }),
        ]);
        if (!reclaimed) throw failure(failedStage, true);
      } finally {
        clearTimeout(deadline);
      }
    }
    throw failure(failedStage);
  } finally {
    clearTimeout(timer);
  }
}
