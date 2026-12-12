import { setTimeout as delay } from "node:timers/promises";

const confirmation = "--confirm-create-start-empty-lab";
const stoppedFailureCodes = new Set(["CREATE_PRECHECK", "CREATE_COMMAND", "CREATE_POSTCHECK"]);

class EmptyLabError extends Error {}

/** @param {unknown} error 待脱敏的异常。 */
export function gatewayTrustEmptyLabErrorMessage(error) {
  return error instanceof EmptyLabError
    ? error.message
    : "可信采集空库实验未完成，内部诊断已脱敏；禁止重试或自动删除";
}

/** @param {readonly string[]} args 命令参数。 @param {string} platform 宿主平台。 */
export function assertGatewayTrustEmptyLabRequest(args, platform) {
  if (args.length !== 1 || args[0] !== confirmation) {
    throw new EmptyLabError("可信采集空库实验必须明确确认创建及启动，禁止额外参数");
  }
  if (platform !== "win32") {
    throw new EmptyLabError("可信采集空库实验仅允许 Windows 本机 Docker Desktop");
  }
}

/** @typedef {{run: (args: string[], showOutput: boolean, timeout: number) => {status: number | null, stdout: string, stderr: string, error?: unknown}}} LabRunner 固定本机执行端口。 */
/** @typedef {{release: () => void}} LabLease 当前凭据租约。 */
/** @typedef {{containerId: string, networkId: string, runningFingerprint: string, closeLocalAttachment: () => Promise<void>}} LabRunning 本次运行记录。 */
/** @typedef {{status: string, systemIdentifier: string, hostFingerprint: string, ownerScramVerified: boolean, initialClusterCatalogChecked: boolean, hbaFileChecked: boolean, initialSchemasChecked: boolean, initialPublicAclChecked: boolean, initialLocaleChecked: boolean, checkedEmptyCategories: number, transactionRolledBack: boolean, transportClosed: boolean}} LabInitial 固定初始核验报告。 */

/**
 * 交接后仅检查固定容器的回环就绪，不读取密码，不替代认证或执行 SQL。
 * @template {LabRunner} R 固定本机端口。
 * @template {LabRunning} U 本次运行记录。
 * @param {R} runner 原执行端口。
 * @param {U} running 原运行记录。
 * @param {(runner: R, running: U) => unknown} verifyRunning 既有运行态核验。
 */
async function waitForReady(runner, running, verifyRunning) {
  if (!/^[0-9a-f]{64}$/u.test(running.containerId)) throw new EmptyLabError("可信采集容器身份无效");
  for (let attempt = 0; attempt < 6; attempt += 1) {
    verifyRunning(runner, running);
    const result = runner.run(
      [
        "exec",
        "--user",
        "postgres",
        running.containerId,
        "/usr/bin/env",
        "-i",
        "LC_ALL=C",
        "PGSSLMODE=disable",
        "PGGSSENCMODE=disable",
        "/usr/lib/postgresql/19/bin/pg_isready",
        "--quiet",
        "--host=127.0.0.1",
        "--port=5432",
        "--dbname=adui_scada_gateway_trust_lab",
        "--username=adui_scada_gateway_lab_owner",
        "--timeout=2",
      ],
      false,
      5000,
    );
    if (result.error || result.stdout !== "" || result.stderr !== "") {
      throw new EmptyLabError("可信采集固定就绪探针失败");
    }
    if (result.status === 0) return;
    if (result.status !== 1 && result.status !== 2) {
      throw new EmptyLabError("可信采集固定就绪探针退出异常");
    }
    if (attempt < 5) await delay(250);
  }
  throw new EmptyLabError("可信采集固定数据库就绪未确认");
}

/**
 * 一次性有限实验；既有资源登记及凭据在同一进程内传递。
 * @template {LabRunner} R 本机端口。
 * @template {LabLease} L 本次凭据。
 * @template S 本次资源登记。
 * @template T 本次停止态登记。
 * @template {LabRunning} U 本次运行态登记。
 * @param {readonly string[]} args 唯一确认参数。
 * @param {string} platform 宿主平台。
 * @param {{createRunner: () => R, preflight: (runner: R) => unknown, createLease: () => Promise<L>, reserve: (runner: R) => S, createStopped: (runner: R, reserved: S) => T, classifyStoppedFailure?: (error: unknown) => string | undefined, start: (runner: R, stopped: T, lease: L) => Promise<U>, verifyRunning: (runner: R, running: U) => unknown, verifyInitial: (runner: R, running: U) => Promise<LabInitial>}} operations 固定编排端口。
 */
export async function runGatewayTrustEmptyLab(args, platform, operations) {
  assertGatewayTrustEmptyLabRequest(args, platform);
  let stage = "本机端口";
  /** @type {L | undefined} 仅本次本地凭据。 */
  let lease;
  /** @type {U | undefined} 仅本次本地附着。 */
  let running;
  /** @type {LabInitial | undefined} 仅当前初始核验报告。 */
  let evidence;
  const failures = [];
  try {
    const runner = operations.createRunner();
    stage = "固定宿主预检";
    operations.preflight(runner);
    stage = "独立凭据准备";
    lease = await operations.createLease();
    stage = "独立网络与数据卷创建";
    const reserved = operations.reserve(runner);
    stage = "停止态容器创建与核验";
    const stopped = operations.createStopped(runner, reserved);
    stage = "固定容器引导与运行态核验";
    running = await operations.start(runner, stopped, lease);
    stage = "固定数据库就绪";
    await waitForReady(runner, running, (r, u) => operations.verifyRunning(r, u));
    stage = "安装身份及空库只读核验";
    const initial = await operations.verifyInitial(runner, running);
    if (
      initial.status !== "GATEWAY_TRUST_INITIAL_DATABASE_CHECKED" ||
      !/^[1-9][0-9]{0,19}$/u.test(initial.systemIdentifier) ||
      !/^[0-9a-f]{64}$/u.test(initial.hostFingerprint) ||
      initial.hostFingerprint !== running.runningFingerprint ||
      !/^[0-9a-f]{64}$/u.test(running.networkId) ||
      initial.ownerScramVerified !== true ||
      initial.initialClusterCatalogChecked !== true ||
      initial.hbaFileChecked !== true ||
      initial.initialSchemasChecked !== true ||
      initial.initialPublicAclChecked !== true ||
      initial.initialLocaleChecked !== true ||
      initial.checkedEmptyCategories !== 23 ||
      initial.transactionRolledBack !== true ||
      initial.transportClosed !== true
    ) {
      throw new EmptyLabError("可信采集空库核验证据不完整");
    }
    stage = "最终运行态复核";
    operations.verifyRunning(runner, running);
    evidence = initial;
  } catch (error) {
    failures.push(stage);
    if (stage === "停止态容器创建与核验") {
      try {
        const category = operations.classifyStoppedFailure?.(error);
        if (category && stoppedFailureCodes.has(category)) failures.push("停止态分类=" + category);
      } catch {
        // 诊断失败不影响后续独立回收，禁止输出外部异常。
      }
    }
  }

  // 两项本地回收独立进行；不得以关闭附着推断远端容器已经停止。
  if (running) {
    try {
      await running.closeLocalAttachment();
    } catch {
      failures.push("本地附着回收未确认");
    }
  }
  if (lease) {
    try {
      lease.release();
    } catch {
      failures.push("本地凭据回收未确认");
    }
  }
  if (failures.length || !evidence || !running) {
    throw new EmptyLabError(
      "可信采集空库实验失败：" +
        (failures.join("；") || "证据缺失") +
        "；保留远端现场，禁止重试或自动删除",
    );
  }

  return Object.freeze({
    status: "GATEWAY_TRUST_EMPTY_LAB_VERIFIED",
    containerId: running.containerId,
    networkId: running.networkId,
    systemIdentifier: evidence.systemIdentifier,
    hostFingerprint: evidence.hostFingerprint,
    resourcesCreated: true,
    resourcesRetained: true,
    clusterInitialized: true,
    databaseWritten: true,
    databaseAccessed: true,
    businessSchemaWritten: false,
    ownerScramVerified: true,
    initialClusterCatalogChecked: true,
    hbaFileChecked: true,
    initialSchemasChecked: true,
    initialPublicAclChecked: true,
    initialLocaleChecked: true,
    checkedEmptyCategories: 23,
    transactionRolledBack: true,
    transportClosed: true,
    localAttachmentClosed: true,
    hostSecretLeaseReleased: true,
    remoteRuntimeAfterDetachVerified: false,
    reusableSession: false,
    inspectorAuthenticated: false,
    databaseBackendsReclaimed: false,
    baselineCatalogVerified: false,
    baselineAclVerified: false,
    databaseAdmissionPassed: false,
    planAdmitted: false,
    databaseWriteAdmitted: false,
    productionAdmitted: false,
  });
}
