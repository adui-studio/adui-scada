import { performance } from "node:perf_hooks";

const defaults = Object.freeze({ totalMs: 60000, cleanupMs: 12000 });

/** @typedef {{totalMs: number, cleanupMs: number}} Limits 连接阶段内部候选预算。 */
/** @typedef {{workRemaining: (cap: number) => number, cleanupRemaining: (cap: number) => number}} Deadline 仅供内部装配的冻结截止对象。 */
/** @typedef {{workRemaining: (cap: number) => number, cleanupRemaining: (cap: number) => number, finish: (success: boolean) => void}} Scope 本次独占传输范围。 */
/** @type {WeakMap<object, () => Scope>} 本模块原始截止对象与私有连接消费器。 */
const registries = new WeakMap();

function failure() {
  return new Error("可信采集保留连接截止无效或已耗尽");
}

/**
 * 一次连接阶段的单调时钟预算，不包含镜像导出或宿主检查，不证明远端取消。
 * 两次连接必须串行，失败永久拒绝下一次连接；不签发数据库访问许可。
 * @param {Limits} limits 仅允许内部收紧默认候选预算。
 * @param {() => number} now 内部测试时钟，实际装配不得接受调用方时钟。
 * @returns {Deadline} 原始冻结截止对象。
 */
export function createGatewayTrustRetainedDeadline(
  limits = defaults,
  now = () => performance.now(),
) {
  if (!limits || typeof limits !== "object") throw failure();
  const { totalMs, cleanupMs } = limits;
  if (
    !Number.isSafeInteger(totalMs) ||
    !Number.isSafeInteger(cleanupMs) ||
    totalMs > defaults.totalMs ||
    cleanupMs > defaults.cleanupMs ||
    cleanupMs < 1 ||
    totalMs <= cleanupMs ||
    typeof now !== "function"
  ) {
    throw failure();
  }
  let start;
  try {
    start = now();
    if (!Number.isFinite(start) || start < 0 || start > Number.MAX_SAFE_INTEGER - totalMs)
      throw failure();
  } catch {
    throw failure();
  }
  let last = start;
  let invalid = false;
  let failed = false;
  let active = false;
  let attempts = 0;
  const end = start + totalMs;
  const workEnd = end - cleanupMs;

  /** @param {number} cap 单次既有预算上限。 @param {number} until 不可重置的绝对截止。 */
  function remaining(cap, until) {
    if (!Number.isSafeInteger(cap) || cap < 1) throw failure();
    if (invalid) return 0;
    try {
      const current = now();
      if (!Number.isFinite(current) || current < last) throw failure();
      last = current;
      return Math.max(0, Math.min(cap, Math.floor(until - current)));
    } catch {
      invalid = true;
      failed = true;
      return 0;
    }
  }

  const deadline = Object.freeze({
    /** @param {number} cap 工作单次上限。 */
    workRemaining: (cap) => (failed ? 0 : remaining(cap, workEnd)),
    /** @param {number} cap 清理单次上限。 */
    cleanupRemaining: (cap) => remaining(cap, end),
  });
  registries.set(deadline, () => {
    if (active || failed || attempts >= 2 || deadline.workRemaining(1) < 1) throw failure();
    active = true;
    attempts++;
    let finished = false;
    return Object.freeze({
      /** @param {number} cap 工作单次上限。 */
      workRemaining: (cap) => (finished ? 0 : deadline.workRemaining(cap)),
      /** @param {number} cap 清理单次上限。 */
      cleanupRemaining: (cap) => (finished ? 0 : deadline.cleanupRemaining(cap)),
      /** @param {boolean} success 本地传输是否正常结束。 */
      finish(success) {
        if (finished) throw failure();
        finished = true;
        active = false;
        if (success !== true) {
          failed = true;
        } else if (deadline.cleanupRemaining(1) < 1) {
          failed = true;
          throw failure();
        }
      },
    });
  });
  return deadline;
}

/** @param {unknown} deadline 必须为本模块本次原始截止对象。 */
export function claimGatewayTrustRetainedConnection(deadline) {
  if (!deadline || typeof deadline !== "object") throw failure();
  const claim = registries.get(deadline);
  if (!claim) throw failure();
  return claim();
}
