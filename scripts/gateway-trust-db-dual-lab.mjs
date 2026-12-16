import { isGatewayTrustNativeProbeTransitionDiagnostic } from "./gateway-trust-db-native-lifecycle.mjs";

const idPattern = /^[0-9a-f]{64}$/u;
const imagePattern = /^sha256:[0-9a-f]{64}$/u;

// 仅固定编排阶段及本地回收错误允许实际入口公开。
export class GatewayTrustDualLabError extends Error {}

const databaseStartupStages = Object.freeze([
  "工具创建来源核验",
  "启动前停止态复核",
  "镜像风险及数据库初始化操作审批",
  "固定数据库引导交接",
  "双容器数据库运行态目录核验",
  "双容器数据库启动前后过渡比较",
  "双容器数据库运行态再次复核",
  "数据库附着及租约复核",
  "数据库审批交接登记",
]);

const nativeProbeHostStages = Object.freeze([
  "工具启动前双容器复验",
  "工具镜像风险及启动审批",
  "审批后固定启动前复验",
  "工具共享网络来源复验",
  "固定工具附着及双运行态观察",
  "工具双运行态目录核验",
  "工具运行态共享网络来源复验",
  "工具运行态共享网络过渡比较",
  "工具运行态再次复核",
  "工具完成输入及本地附着退出",
  "工具远端退出态目录核验",
  "工具退出态共享网络来源复验",
  "工具退出态共享网络过渡比较",
  "工具退出态再次复核",
  "最终工具退出证据",
]);

const nativeProbePipeStages = Object.freeze([
  "预算无效",
  "启动附着未确认",
  "附着退出或完成帧不一致",
  "观察窗口已失效",
  "附着进程异常",
  "输入管道异常",
  "输出管道异常",
  "诊断管道异常",
  "收到外部诊断",
  "固定输出帧不一致",
  "固定观察预算耗尽",
  "就绪帧未确认",
  "双容器运行态复验",
  "固定完成帧及附着退出",
  "固定输入写入失败",
  "远端工具退出复验",
]);

/** @typedef {{imageId: string}} ImageProof 原工具镜像证据。 */
/** @typedef {{release: () => void}} Lease 本次独立凭据租约。 */
/** @typedef {{containerId: string, creationId: string}} Database 本次停止态数据库登记。 */
/** @typedef {{databaseId: string, creationId: string, imageId: string, startupAdmitted: boolean}} Plan 本次工具创建候选。 */
/** @typedef {{status: string, databaseId: string, toolId: string, imageId: string, toolCreationVerified: boolean, startupAdmitted: boolean}} Stopped 本次双容器创建登记。 */
/** @typedef {{databaseId: string, toolId: string, imageId: string, bootstrapHandoff: boolean, toolStopped: boolean, toolStarted: boolean, toolCreationVerified: boolean, startupAdmitted: boolean, databaseAuthenticated: boolean, databaseAdmissionPassed: boolean, databaseWriteAdmitted: boolean, productionAdmitted: boolean, closeLocalAttachment: () => Promise<void>}} Running 本次数据库交接登记。 */
/** @typedef {{databaseId: string, toolId: string, imageId: string, readyFrameMatched: boolean, finishFrameSent: boolean, doneFrameMatched: boolean, localAttachmentClosed: boolean, remoteExitSnapshotMatched: boolean, dualRuntimeSnapshotMatched: boolean, toolExited: boolean, runtimeHostFingerprint: string, exitHostFingerprint: string, databaseAuthenticated: boolean, startupAdmitted: boolean, databaseAdmissionPassed: boolean, databaseWriteAdmitted: boolean, productionAdmitted: boolean}} Probe 本次固定工具探针证据。 */

/** @param {unknown} result 固定同步端口不得返回布尔值、对象或异步许可。 */
function requireSyncVoid(result) {
  if (result === undefined) return;
  if (result instanceof Promise) void result.catch(() => undefined);
  throw new Error("可信采集双容器同步门禁结果无效");
}

/** @param {boolean} matched 固定编排证据必须满足。 */
function requireMatch(matched) {
  if (!matched) throw new Error("可信采集双容器编排证据不一致");
}

/**
 * 内部候选编排，不加载 Docker 或签发实际授权。替身仅用于离线测试。
 * @template R 本次原宿主端口。
 * @template {ImageProof} I 原镜像证据。
 * @template {Lease} L 独立凭据租约。
 * @template S 本次资源登记。
 * @template {Database} D 本次数据库停止态登记。
 * @template {Plan} P 本次工具创建候选。
 * @template {Stopped} C 本次双容器停止态登记。
 * @template {Running} U 本次数据库交接登记。
 * @param {R} runner 原宿主端口。
 * @param {I} image 原镜像证据。
 * @param {{preflight: (runner: R, image: I) => unknown, assertApproved: (runner: R, image: I) => unknown, createLease: () => Promise<L>, reserve: (runner: R) => S, createDatabase: (runner: R, reserved: S) => D, prepareTool: (runner: R, database: D, image: I) => P, discardPlan: (runner: R, plan: P) => void, createTool: (runner: R, plan: P) => C, discardStopped: (runner: R, stopped: C) => void, startDatabase: (runner: R, stopped: C, lease: L) => Promise<U>, classifyDatabaseStartupFailure?: (error: unknown) => {stage: string, attachmentReclaimFailed: boolean} | undefined, verifyRunning: (runner: R, running: U) => U, startProbe: (runner: R, running: U) => Promise<Probe>, classifyNativeProbeFailure?: (error: unknown) => {stage: string, probeStage: string | undefined, attachmentReclaimFailed: boolean, transitionDiagnostic?: string} | undefined}} operations 内部固定接线及测试端口。
 */
export async function executeGatewayTrustDualLabCandidate(runner, image, operations) {
  let stage = "固定双镜像及空资源预检";
  /** @type {L | undefined} 本次本地凭据。 */
  let lease;
  /** @type {P | undefined} 尚未消费的候选。 */
  let plan;
  /** @type {C | undefined} 尚未消费的双容器登记。 */
  let stopped;
  /** @type {U | undefined} 原数据库附着由编排独立回收。 */
  let running;
  /** @type {string[]} 固定脱敏失败阶段。 */
  const failures = [];
  let completed = false;
  try {
    requireMatch(Object.isFrozen(image) && imagePattern.test(image.imageId));
    requireSyncVoid(operations.preflight(runner, image));
    stage = "镜像风险与独立操作审批";
    requireSyncVoid(operations.assertApproved(runner, image));
    stage = "审批后空资源复核";
    requireSyncVoid(operations.preflight(runner, image));
    stage = "独立凭据准备";
    lease = await operations.createLease();
    stage = "凭据准备后空资源复核";
    requireSyncVoid(operations.preflight(runner, image));
    stage = "独占网络与数据卷创建";
    const reserved = operations.reserve(runner);
    stage = "数据库停止态创建";
    const database = operations.createDatabase(runner, reserved);
    stage = "同进程工具候选准备";
    plan = operations.prepareTool(runner, database, image);
    requireMatch(
      Object.isFrozen(plan) &&
        idPattern.test(database.containerId) &&
        plan.databaseId === database.containerId &&
        plan.creationId === database.creationId &&
        plan.imageId === image.imageId &&
        plan.startupAdmitted === false,
    );
    stage = "固定工具创建与来源核验";
    const prepared = plan;
    // 原宿主入口在执行或拒绝时均消费登记，不能在失败后重新使用。
    plan = undefined;
    stopped = operations.createTool(runner, prepared);
    requireMatch(
      Object.isFrozen(stopped) &&
        stopped.status === "GATEWAY_TRUST_DUAL_STOPPED_CREATION_VERIFIED" &&
        stopped.databaseId === database.containerId &&
        idPattern.test(stopped.toolId) &&
        stopped.toolId !== database.containerId &&
        stopped.imageId === image.imageId &&
        stopped.toolCreationVerified === true &&
        stopped.startupAdmitted === false,
    );
    stage = "数据库引导与交接";
    const created = stopped;
    stopped = undefined;
    running = await operations.startDatabase(runner, created, lease);
    requireMatch(
      Object.isFrozen(running) &&
        running.databaseId === created.databaseId &&
        running.toolId === created.toolId &&
        running.imageId === image.imageId &&
        running.bootstrapHandoff === true &&
        running.toolStopped === true &&
        running.toolStarted === false &&
        running.toolCreationVerified === true &&
        running.startupAdmitted === false &&
        running.databaseAuthenticated === false &&
        running.databaseAdmissionPassed === false &&
        running.databaseWriteAdmitted === false &&
        running.productionAdmitted === false,
    );
    stage = "数据库交接态复核";
    requireMatch(operations.verifyRunning(runner, running) === running);
    stage = "固定工具探针及退出核验";
    const probe = await operations.startProbe(runner, running);
    requireMatch(
      Object.isFrozen(probe) &&
        probe.databaseId === running.databaseId &&
        probe.toolId === running.toolId &&
        probe.imageId === image.imageId &&
        probe.readyFrameMatched === true &&
        probe.finishFrameSent === true &&
        probe.doneFrameMatched === true &&
        probe.localAttachmentClosed === true &&
        probe.remoteExitSnapshotMatched === true &&
        probe.dualRuntimeSnapshotMatched === true &&
        probe.toolExited === true &&
        idPattern.test(probe.runtimeHostFingerprint) &&
        idPattern.test(probe.exitHostFingerprint) &&
        probe.runtimeHostFingerprint !== probe.exitHostFingerprint &&
        probe.databaseAuthenticated === false &&
        probe.startupAdmitted === false &&
        probe.databaseAdmissionPassed === false &&
        probe.databaseWriteAdmitted === false &&
        probe.productionAdmitted === false,
    );
    completed = true;
  } catch (error) {
    failures.push(stage);
    if (stage === "数据库引导与交接") {
      try {
        const detail = operations.classifyDatabaseStartupFailure?.(error);
        const childStage = detail?.stage;
        const attachmentReclaimFailed = detail?.attachmentReclaimFailed;
        if (
          typeof childStage === "string" &&
          databaseStartupStages.includes(childStage) &&
          typeof attachmentReclaimFailed === "boolean"
        ) {
          failures.push("数据库子阶段：" + childStage);
          if (attachmentReclaimFailed) failures.push("数据库本地附着回收未确认");
        }
      } catch {
        // 分类失败不得覆盖原始固定阶段或阻止本地回收。
      }
    }
    if (stage === "固定工具探针及退出核验") {
      try {
        const detail = operations.classifyNativeProbeFailure?.(error);
        const hostStage = detail?.stage;
        const probeStage = detail?.probeStage;
        const attachmentReclaimFailed = detail?.attachmentReclaimFailed;
        if (
          typeof hostStage === "string" &&
          nativeProbeHostStages.includes(hostStage) &&
          (probeStage === undefined ||
            (typeof probeStage === "string" && nativeProbePipeStages.includes(probeStage))) &&
          typeof attachmentReclaimFailed === "boolean"
        ) {
          failures.push("工具子阶段：" + hostStage);
          if (probeStage !== undefined) failures.push("工具管道阶段：" + probeStage);
          if (attachmentReclaimFailed) failures.push("工具本地附着回收未确认");
          // 仅过渡比较阶段允许附带固定诊断，未知标签不得覆盖原阶段或回收证据。
          if (
            hostStage === "工具运行态共享网络过渡比较" ||
            hostStage === "工具退出态共享网络过渡比较"
          ) {
            const diagnostic = detail?.transitionDiagnostic;
            if (isGatewayTrustNativeProbeTransitionDiagnostic(diagnostic))
              failures.push("工具过渡拒绝：" + diagnostic);
          }
        }
      } catch {
        // 不信任外部异常或分类失败，始终继续独立本地回收。
      }
    }
  }

  // 本地登记撤销与本地资源回收独立执行，均不代表远端资源已删除。
  if (plan !== undefined) {
    try {
      operations.discardPlan(runner, plan);
    } catch {
      failures.push("本地工具候选撤销未确认");
    }
  }
  if (stopped !== undefined) {
    try {
      operations.discardStopped(runner, stopped);
    } catch {
      failures.push("本地双容器登记撤销未确认");
    }
  }
  if (running !== undefined) {
    try {
      await running.closeLocalAttachment();
    } catch {
      failures.push("数据库本地附着回收未确认");
    }
  }
  if (lease !== undefined) {
    try {
      lease.release();
    } catch {
      failures.push("本地凭据回收未确认");
    }
  }
  if (!completed || failures.length > 0) {
    throw new GatewayTrustDualLabError(
      "可信采集双容器候选失败：" +
        (failures.join("；") || "证据缺失") +
        "；保留远端现场，禁止重试或自动删除",
    );
  }
  return Object.freeze({
    status: "GATEWAY_TRUST_DUAL_LAB_PROBE_CANDIDATE_COMPLETE",
    databaseBootstrapHandoff: true,
    toolCreationVerified: true,
    toolProbeCompleted: true,
    toolExitSnapshotMatched: true,
    databaseLocalAttachmentClosed: true,
    hostSecretLeaseReleased: true,
    remoteRuntimeAfterDetachVerified: false,
    reusableSession: false,
    databaseAuthenticated: false,
    databaseBackendsReclaimed: false,
    businessSchemaWritten: false,
    runtimeIsolationVerified: false,
    baselineCatalogVerified: false,
    baselineAclVerified: false,
    startupAdmitted: false,
    databaseAdmissionPassed: false,
    planAdmitted: false,
    databaseWriteAdmitted: false,
    productionAdmitted: false,
  });
}
