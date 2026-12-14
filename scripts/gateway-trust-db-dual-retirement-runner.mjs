import { isDeepStrictEqual } from "node:util";
import {
  assertGatewayTrustDualRetirementConfirmation,
  createGatewayTrustDualRetirementReview,
  gatewayTrustDualRetirementFingerprint,
  gatewayTrustDualRetirementConfirmationFlag,
  reviewGatewayTrustDualRetainedStop,
} from "./gateway-trust-db-dual-retirement.mjs";

/** @typedef {Parameters<typeof gatewayTrustDualRetirementFingerprint>[0]} Snapshot 独立宿主审核的退役投影。 */
/** @typedef {"--plan-stop" | "--stop" | "--plan-retirement" | "--retire"} Mode 固定独立操作。 */
/** @typedef {NonNullable<Parameters<typeof gatewayTrustDualRetirementFingerprint>[2]>} ToolDisposition 独立工具处置范围。 */
/** @typedef {{read: (state: "running" | "exited", completed: number) => Snapshot, command: (args: string[]) => string}} Ports 固定宿主核验及命令端口。 */

/** @param {readonly string[]} args 固定入口参数，禁止任意命令或资源名称。 @param {ToolDisposition} [disposition] 独立工具处置范围。 @returns {Mode} 已核验操作。 */
export function parseGatewayTrustDualRetirementRequest(args, disposition = "never-started") {
  requireMatch(disposition === "never-started" || disposition === "failed-probe");
  const mode = args[0];
  if ((mode === "--plan-stop" || mode === "--plan-retirement") && args.length === 1) return mode;
  if (
    (mode === "--stop" || mode === "--retire") &&
    args.length === 3 &&
    args[1] ===
      gatewayTrustDualRetirementConfirmationFlag(
        mode === "--stop" ? "stop" : "retire",
        disposition,
      ) &&
    typeof args[2] === "string" &&
    /^[0-9a-f]{64}$/u.test(args[2])
  )
    return mode;
  throw new Error("可信采集双容器退役需要固定独立操作及对应确认摘要");
}

/** @param {unknown} condition 固定编排约束。 */
function requireMatch(condition) {
  if (!condition) throw new Error("可信采集双容器退役编排证据不一致");
}

/** @param {Snapshot} snapshot 宿主审核后的完整投影。 */
function reportIdentity(snapshot) {
  return {
    databaseId: snapshot.database?.id,
    toolId: snapshot.tool?.id,
    networkId: snapshot.network?.id,
    volumeName: snapshot.volume?.name,
    creationId: snapshot.creationId,
    databaseStartedAt: snapshot.database?.startedAt,
    images: Object.freeze({ ...snapshot.images }),
  };
}

/**
 * 仅由固定宿主入口装配实际端口；替身可测试完整命令顺序，不证明真实资源。
 * 每次操作前及每步删除后双次读证据，禁止重试、强制删除或自动补偿。
 * @param {readonly string[]} args 固定操作及对应确认。
 * @param {Ports} ports 独立宿主端口。
 * @param {ToolDisposition} [disposition] 独立工具处置范围。
 */
export function executeGatewayTrustDualRetirement(args, ports, disposition = "never-started") {
  const mode = parseGatewayTrustDualRetirementRequest(args, disposition);
  const state = mode === "--plan-stop" || mode === "--stop" ? "running" : "exited";
  /** @param {"running" | "exited"} expectedState 数据库预期状态。 @param {number} completed 已完成固定步骤数。 */
  function readStable(expectedState, completed) {
    const first = structuredClone(ports.read(expectedState, completed));
    requireMatch(isDeepStrictEqual(ports.read(expectedState, completed), first));
    return first;
  }
  let stage = "固定现场复核";
  try {
    const before = readStable(state, 0);
    const operation = state === "running" ? "stop" : "retire";
    const fingerprint = gatewayTrustDualRetirementFingerprint(before, operation, disposition);
    const identity = reportIdentity(before);
    const report = {
      version: 1,
      ...identity,
      ...(disposition === "failed-probe"
        ? {
            toolDisposition: "FAILED_PROBE_EXITED",
            toolNeverStarted: false,
            toolExitCode: before.tool?.exitCode,
            toolStartedAt: before.tool?.startedAt,
            toolFinishedAt: before.tool?.finishedAt,
          }
        : {}),
      databaseAccessed: false,
      databaseWritten: false,
      resourcesCreated: false,
      resourcesRemoved: false,
      clusterIdentityVerified: false,
      databaseAuthenticated: false,
      recordRecreated: false,
      reusableSession: false,
      startupAdmitted: false,
      databaseAdmissionPassed: false,
      planAdmitted: false,
      databaseWriteAdmitted: false,
      productionAdmitted: false,
    };
    if (mode === "--plan-stop" || mode === "--plan-retirement") {
      return Object.freeze({
        ...report,
        status:
          mode === "--plan-stop"
            ? "GATEWAY_TRUST_DUAL_RETAINED_STOP_PLAN"
            : "GATEWAY_TRUST_DUAL_RETAINED_RETIREMENT_PLAN",
        diagnosticOnly: true,
        ...(mode === "--plan-stop"
          ? { stopFingerprint: fingerprint }
          : { retirementFingerprint: fingerprint }),
        resourcesRetained: true,
      });
    }
    stage = "独立确认与现场摘要复核";
    assertGatewayTrustDualRetirementConfirmation(before, operation, args.slice(1), disposition);
    if (!before.database || !before.tool || !before.network || !before.volume)
      throw new Error("可信采集双容器完整资源缺失");
    requireMatch(isDeepStrictEqual(readStable(state, 0), before));
    const databaseId = before.database.id;
    if (mode === "--stop") {
      stage = "单次 PostgreSQL 快速关闭信号";
      requireMatch(
        ports.command(["container", "kill", "--signal", "SIGINT", databaseId]) === databaseId,
      );
      stage = "等待固定数据库零退出";
      requireMatch(ports.command(["container", "wait", databaseId]) === "0");
      stage = "零退出及原启动代次复核";
      reviewGatewayTrustDualRetainedStop(before, readStable("exited", 0), disposition);
      return Object.freeze({
        ...report,
        status: "GATEWAY_TRUST_DUAL_RETAINED_LAB_STOPPED",
        containerStopped: true,
        containerExitCode: 0,
        toolNeverStarted: disposition === "never-started",
        postgresMayFlushData: true,
        resourcesRetained: true,
      });
    }
    const review = createGatewayTrustDualRetirementReview(before, args.slice(1), disposition);
    const steps = [
      {
        stage: disposition === "failed-probe" ? "专用非零退出工具删除" : "专用未启动工具删除",
        args: ["container", "rm", before.tool.id],
      },
      { stage: "专用零退出数据库删除", args: ["container", "rm", databaseId] },
      { stage: "专用已初始化数据卷删除", args: ["volume", "rm", before.volume.name] },
      { stage: "专用内部网络删除", args: ["network", "rm", before.network.id] },
    ];
    let previous = before;
    for (const [index, step] of steps.entries()) {
      stage = step.stage + "前复核";
      requireMatch(isDeepStrictEqual(readStable("exited", index), previous));
      stage = step.stage;
      ports.command(step.args);
      stage = step.stage + "后复核";
      previous = readStable("exited", index + 1);
      const result = review.reviewNext(previous, index + 1);
      requireMatch(result.reviewComplete === (index === steps.length - 1));
    }
    return Object.freeze({
      ...report,
      status: "GATEWAY_TRUST_DUAL_RETAINED_LAB_REMOVED",
      resourcesRemoved: true,
      resourcesAbsent: true,
      toolRemoved: true,
      databaseRemoved: true,
      volumeRemoved: true,
      networkRemoved: true,
      imagesRetained: true,
      originalBuildEvidenceRetained: true,
      dataVolumeContentVerified: false,
    });
  } catch {
    throw new Error("可信采集双容器独立处置失败：" + stage + "；保留剩余现场，禁止重试或自动删除");
  }
}
