const handoff = Buffer.from("GATEWAY_TRUST_BOOTSTRAP_HANDOFF\n", "ascii");
const defaults = Object.freeze({ startMs: 120000, closeMs: 3000 });
const consumedLeases = new WeakSet();

/** @typedef {{assertCurrent: () => void, withPassword: (role: "owner" | "inspector", consume: (bytes: Buffer) => void | Promise<void>) => Promise<void>}} SecretLease 固定独立凭据租约。 */
/** @typedef {import("node:child_process").ChildProcessWithoutNullStreams} Child 独立附着子进程。 */

function failure(stage) {
  return new Error("可信采集受控启动失败：" + stage + "；禁止重试或自动删除");
}

/**
 * 只消费当前租约一次，通过已登记容器的固定附着端口传入两行秘密。
 * 交接仅表示引导程序到达交接点，不能证明数据库启动、认证或回收。
 * @param {() => Child} start 内部已复核容器身份的固定启动端口。
 * @param {SecretLease} lease 独立凭据租约，所有权仍归调用方。
 * @param {{startMs: number, closeMs: number}} limits 内部测试仅允许收紧预算。
 */
export async function startGatewayTrustBootstrap(start, lease, limits = defaults) {
  if (!lease || typeof lease !== "object" || consumedLeases.has(lease))
    throw failure("凭据租约不可重复消费");
  consumedLeases.add(lease);
  if (
    !Number.isSafeInteger(limits.startMs) ||
    limits.startMs < 1 ||
    limits.startMs > defaults.startMs ||
    !Number.isSafeInteger(limits.closeMs) ||
    limits.closeMs < 1 ||
    limits.closeMs > defaults.closeMs
  )
    throw failure("预算无效");
  const { startMs, closeMs } = limits;
  const frame = Buffer.alloc(88);
  let child;
  try {
    lease.assertCurrent();
    for (const [role, offset] of /** @type {const} */ ([
      ["owner", 0],
      ["inspector", 44],
    ])) {
      await lease.withPassword(role, (bytes) => {
        if (
          !Buffer.isBuffer(bytes) ||
          bytes.length !== 43 ||
          !bytes.every(
            (byte) =>
              (byte >= 65 && byte <= 90) ||
              (byte >= 97 && byte <= 122) ||
              (byte >= 48 && byte <= 57) ||
              byte === 45 ||
              byte === 95,
          )
        )
          throw failure("口令格式无效");
        frame.set(bytes, offset);
        frame[offset + 43] = 10;
      });
    }
    if (frame.subarray(0, 43).equals(frame.subarray(44, 87))) throw failure("角色口令重复");
    lease.assertCurrent();
    child = start();
  } catch {
    frame.fill(0);
    throw failure("凭据或启动前核验");
  }
  const attached = child;
  let closed = false;
  let failed = false;
  let closing = false;
  let written = false;
  let received = 0;
  /** @type {Promise<void> | undefined} 唯一附着回收操作。 */
  let closePromise;
  /** @type {ReturnType<typeof setTimeout> | undefined} 引导等待期限。 */
  let timer;
  /** @type {() => void} 交接信号完成。 */
  let resolveReady = () => {};
  /** @type {(error: Error) => void} 交接信号拒绝。 */
  let rejectReady = () => {};
  const ready = new Promise((resolve, reject) => {
    resolveReady = () => resolve(undefined);
    rejectReady = reject;
  });
  const completed = new Promise((resolve) =>
    attached.once("close", () => {
      closed = true;
      if (!closing) fail("附着进程提前退出");
      resolve(undefined);
    }),
  );

  function terminate() {
    if (!closed) {
      try {
        attached.kill("SIGKILL");
      } catch {
        /* 必须另行等待实际 close 事件。 */
      }
    }
  }
  function fail(stage) {
    if (failed) return;
    failed = true;
    rejectReady(failure(stage));
    terminate();
  }
  function checkReady() {
    if (!failed && written && received === handoff.length) resolveReady();
  }
  attached.on("error", () => fail("附着进程异常"));
  attached.stdin.on("error", () => fail("输入管道异常"));
  attached.stdout.on("error", () => fail("输出管道异常"));
  attached.stderr.on("error", () => fail("诊断管道异常"));
  attached.stderr.on("data", () => fail("收到外部诊断"));
  attached.stdout.on("data", (chunk) => {
    if (failed || closing) return;
    if (
      !Buffer.isBuffer(chunk) ||
      received + chunk.length > handoff.length ||
      !chunk.equals(handoff.subarray(received, received + chunk.length))
    ) {
      fail("交接输出不一致");
      return;
    }
    received += chunk.length;
    checkReady();
  });
  function assertCurrent() {
    if (
      failed ||
      closed ||
      closing ||
      attached.exitCode !== null ||
      attached.signalCode !== null ||
      !written ||
      received !== handoff.length
    )
      throw failure("附着状态失效");
  }
  function closeLocalAttachment() {
    closePromise ??= (async () => {
      closing = true;
      terminate();
      /** @type {ReturnType<typeof setTimeout> | undefined} 本地回收期限。 */
      let deadline;
      try {
        const done = await Promise.race([
          completed.then(() => true),
          new Promise((resolve) => {
            deadline = setTimeout(() => resolve(false), closeMs);
          }),
        ]);
        if (!done) throw failure("本地附着回收未确认");
      } finally {
        clearTimeout(deadline);
      }
    })();
    return closePromise;
  }
  try {
    timer = setTimeout(() => fail("引导超时"), startMs);
    try {
      attached.stdin.end(frame, () => {
        frame.fill(0);
        if (failed) return;
        written = true;
        checkReady();
      });
    } catch {
      fail("输入写入失败");
    }
    await ready;
    lease.assertCurrent();
    assertCurrent();
    return Object.freeze({ assertCurrent, closeLocalAttachment });
  } catch {
    try {
      await closeLocalAttachment();
    } catch {
      throw failure("启动失败且本地附着回收未确认");
    }
    throw failure("引导交接未确认");
  } finally {
    clearTimeout(timer);
    frame.fill(0);
  }
}
