import { performance } from "node:perf_hooks";
import { createGatewayTrustNativeScramGate } from "./gateway-trust-db-native-scram.mjs";

const failure = "可信采集原生认证传输候选拒绝";
const usedPorts = new WeakSet();
const usedConnections = new WeakSet();
// 只允许独立合成身份，不接受实际数据库、角色或任意启动参数。
const startupBody = Buffer.from(
  "user\0adui_scram_probe\0database\0adui_scram_probe\0application_name\0adui_scram_probe\0client_encoding\0UTF8\0\0",
  "ascii",
);
const startupHeader = Buffer.alloc(8);
startupHeader.writeInt32BE(8 + startupBody.length);
startupHeader.writeInt32BE(196608, 4);
const startup = Buffer.concat([startupHeader, startupBody]);

/** @typedef {"client" | "server"} Direction 合成协议方向。 */
/** @typedef {{direction: Direction, bytes: Buffer}} Chunk 本次独立原始输入。 */
/** @typedef {{connected: Promise<unknown>, read: (signal: AbortSignal) => Promise<unknown>, deliver: (direction: Direction, bytes: Buffer, signal: AbortSignal) => Promise<void>, close: (signal: AbortSignal) => Promise<void>}} Ports 仅离线合成端口，不是实际 Socket 或 SDK 工厂。 */

/** @param {AbortController} controller 本次独立取消控制器。 @param {number} deadline 单调截止时刻。 */
function assertActive(controller, deadline) {
  if (controller.signal.aborted || performance.now() >= deadline) {
    controller.abort();
    throw new Error(failure);
  }
}

/** @template T 操作结果。 @param {() => Promise<T>} operation 本次唯一操作。 @param {AbortController} controller 本次取消控制器。 @param {number} deadline 单调截止时刻。 */
async function bounded(operation, controller, deadline) {
  assertActive(controller, deadline);
  /** @type {(() => void) | undefined} 当前等待的取消监听。 */
  let onAbort;
  try {
    /** @type {Promise<never>} 当前取消只允许拒绝。 */
    const cancelled = new Promise((_, reject) => {
      onAbort = () => reject(new Error(failure));
      controller.signal.addEventListener("abort", onAbort, { once: true });
    });
    const result = await Promise.race([
      Promise.resolve().then(() => {
        assertActive(controller, deadline);
        const pending = operation();
        if (!(pending instanceof Promise)) throw new Error(failure);
        return pending;
      }),
      cancelled,
    ]);
    assertActive(controller, deadline);
    return result;
  } finally {
    if (onAbort) controller.signal.removeEventListener("abort", onAbort);
  }
}

/** @param {unknown} value 合成端口读取值。 @returns {Chunk} 已确认方向与独立字节。 */
function reviewChunk(value) {
  if (value === null || typeof value !== "object" || !Object.hasOwn(value, "direction") ||
    !Object.hasOwn(value, "bytes") || !("direction" in value) || !("bytes" in value) ||
    Object.keys(value).length !== 2 || (value.direction !== "client" && value.direction !== "server") ||
    !Buffer.isBuffer(value.bytes) || value.bytes.buffer instanceof SharedArrayBuffer ||
    value.bytes.length === 0 || value.bytes.length > 65536) throw new Error(failure);
  return { direction: value.direction, bytes: Buffer.from(value.bytes) };
}

/**
 * 只执行固定合成 StartupMessage、认证及启动帧的串行交付候选。
 * 在首个读取前登记连接 Promise；每帧独立交付后复核取消与截止。
 * 不提供网络、真实凭据、密码计算、认证后 SQL 或数据库准入。
 * 端口只允许本地受信测试夹具；关闭响应不证明实际 Socket 或数据库后端消失。
 * @param {Ports} ports 独占合成端口。
 * @param {number} [runMs] 最多十五秒的主动取消及单调观察预算。
 * @param {number} [cleanupMs] 最多三秒的独立清理预算。
 */
export async function runGatewayTrustNativeAuthTransport(ports, runMs = 15000, cleanupMs = 3000) {
  if (!ports || typeof ports !== "object" || usedPorts.has(ports) ||
    !(ports.connected instanceof Promise) || usedConnections.has(ports.connected) ||
    typeof ports.read !== "function" || typeof ports.deliver !== "function" || typeof ports.close !== "function" ||
    !Number.isSafeInteger(runMs) || runMs < 1 || runMs > 15000 ||
    !Number.isSafeInteger(cleanupMs) || cleanupMs < 1 || cleanupMs > 3000) throw new Error(failure);
  usedPorts.add(ports);
  usedConnections.add(ports.connected);
  const connection = ports.connected;
  const read = ports.read;
  const deliver = ports.deliver;
  const close = ports.close;
  const controller = new AbortController();
  const deadline = performance.now() + runMs;
  const gate = createGatewayTrustNativeScramGate(runMs);
  let readyDelivered = false;
  let startupBytes = 0;
  let deliveredMessages = 0;
  /** @type {ReturnType<typeof gate.finish> | undefined} 本次有限协议证据。 */
  let evidence;
  const timer = setTimeout(() => controller.abort(), runMs);
  // 不等待整个连接成功才交付就绪帧，拒绝分支先永久取消本次运行。
  const observed = connection.then(
    () => {
      if (!readyDelivered || controller.signal.aborted || performance.now() >= deadline) {
        controller.abort();
        return false;
      }
      return true;
    },
    () => {
      controller.abort();
      return false;
    },
  );

  function assertPorts() {
    if (ports.connected !== connection || ports.read !== read || ports.deliver !== deliver || ports.close !== close) {
      controller.abort();
      throw new Error(failure);
    }
  }

  /** @param {Direction} direction 固定输入方向。 @param {Buffer} bytes 单个已审核完整消息。 @param {boolean} ready 当前是否为最终空闲启动帧。 */
  async function forward(direction, bytes, ready = false) {
    assertPorts();
    const result = await bounded(() => {
      assertPorts();
      if (ready) readyDelivered = true;
      return deliver.call(ports, direction, bytes, controller.signal);
    }, controller, deadline);
    if (result !== undefined) throw new Error(failure);
    // 让已登记的 Promise 拒绝处理先执行；实际 SDK 的调度仍需独立验证。
    await Promise.resolve();
    assertPorts();
    assertActive(controller, deadline);
    deliveredMessages++;
  }

  let runFailed = false;
  try {
    while (!readyDelivered) {
      assertPorts();
      const value = await bounded(() => {
        assertPorts();
        return read.call(ports, controller.signal);
      }, controller, deadline);
      assertPorts();
      const { direction, bytes } = reviewChunk(value);
      if (startupBytes < startup.length) {
        const end = startupBytes + bytes.length;
        if (direction !== "client" || end > startup.length ||
          !bytes.equals(startup.subarray(startupBytes, end))) throw new Error(failure);
        startupBytes = end;
        if (startupBytes === startup.length) await forward("client", Buffer.from(startup));
      } else {
        // 原门禁先审核整批，包含非法尾部的批次完全不交付。
        const frames = gate.accept(direction, bytes);
        for (const frame of frames) {
          await forward(direction, frame, direction === "server" && frame[0] === 90);
        }
      }
    }
    const transcript = gate.finish();
    if (await bounded(() => observed, controller, deadline) !== true) throw new Error(failure);
    assertPorts();
    assertActive(controller, deadline);
    evidence = transcript;
  } catch {
    runFailed = true;
  }
  clearTimeout(timer);
  // 先失效，再尝试外部关闭；迟到读取或交付结果不能重新进入循环。
  controller.abort();
  if (!evidence) {
    try {
      gate.abort();
    } catch {
      // 原门禁的中止会抛出固定拒绝，当前运行已经失效。
    }
  }
  const cleanup = new AbortController();
  const cleanupDeadline = performance.now() + cleanupMs;
  const cleanupTimer = setTimeout(() => cleanup.abort(), cleanupMs);
  let closeResolved = false;
  try {
    const result = await bounded(() => close.call(ports, cleanup.signal), cleanup, cleanupDeadline);
    assertPorts();
    closeResolved = result === undefined;
  } catch {
    // 关闭响应不明确时不交付成功证据，也不重试。
  }
  clearTimeout(cleanupTimer);
  cleanup.abort();
  if (runFailed || !evidence) throw new Error(closeResolved ? failure : failure + "；关闭响应未确认");
  if (!closeResolved) throw new Error(failure + "；关闭响应未确认");
  return Object.freeze({
    ...evidence,
    status: "GATEWAY_TRUST_NATIVE_AUTH_TRANSPORT_CANDIDATE_CHECKED",
    fixedSyntheticStartupMatched: true,
    deliveredMessages,
    syntheticConnectionResolved: true,
    syntheticCloseResolved: true,
    socketClosed: false,
  });
}
