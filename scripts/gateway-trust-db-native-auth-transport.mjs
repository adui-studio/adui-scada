import { performance } from "node:perf_hooks";
import { isDeepStrictEqual } from "node:util";
import { createFixedRc25CandidateWire } from "./gateway-trust-db-native-control-candidate-wire.mjs";
import { createFixedRc25PlanningWire } from "./gateway-trust-db-native-control-wire.mjs";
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

/** @typedef {"begin" | "read" | "rollback"} ProbeStep 固定合成只读事务步骤。 */
/** @typedef {(step: ProbeStep, signal: AbortSignal) => Promise<unknown>} ProbeOperation 同端口固定操作，不接收任意 SQL 或实际连接目标。 */
/** @typedef {Ports & {probe: ProbeOperation}} ProbePorts 固定合成交接端口。 */
/** @typedef {Parameters<typeof createFixedRc25CandidateWire>} CandidateMaterial 固定候选场景及原始材料。 */
const candidateIssues = Object.freeze({
  "initial-preview": 189,
  "baseline-delta": 188,
  baseline: 0,
  delta: 188,
  complete: 0,
  "column-drift": 1,
  "pk-drift": 1,
  "fk-drift": 2,
  "unique-drift": 1,
  "check-drift": 1,
  "extra-table": 1,
  "rls-drift": 1,
});

/** @param {string} type 固定协议类型。 @param {Buffer | string} body 固定合成载荷。 */
function probeFrame(type, body) {
  const payload = Buffer.from(body);
  const header = Buffer.alloc(5);
  header.write(type, 0, "ascii");
  header.writeInt32BE(payload.length + 4, 1);
  return Buffer.concat([header, payload]);
}

// 仅合成协议金样：一个 int4 列、一个文本行。不执行或接受一般 SQL。
const column = Buffer.from("000170726f626500000000000000000000170004ffffffff0000", "hex");
const row = Buffer.from("00010000000131", "hex");
const probeSteps = /** @type {const} 固定事务顺序。 */ ([
  {
    step: "begin",
    frames: [
      probeFrame("Q", "BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY\0"),
      probeFrame("C", "BEGIN\0"),
      probeFrame("Z", "T"),
    ],
    result: { command: "BEGIN", rows: [] },
  },
  {
    step: "read",
    frames: [
      probeFrame("Q", "SELECT 1 AS probe\0"),
      probeFrame("T", column),
      probeFrame("D", row),
      probeFrame("C", "SELECT 1\0"),
      probeFrame("Z", "T"),
    ],
    result: { command: "SELECT", rows: [{ probe: 1 }] },
  },
  {
    step: "rollback",
    frames: [probeFrame("Q", "ROLLBACK\0"), probeFrame("C", "ROLLBACK\0"), probeFrame("Z", "I")],
    result: { command: "ROLLBACK", rows: [] },
  },
]);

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
  if (
    value === null ||
    typeof value !== "object" ||
    !Object.hasOwn(value, "direction") ||
    !Object.hasOwn(value, "bytes") ||
    !("direction" in value) ||
    !("bytes" in value) ||
    Object.keys(value).length !== 2 ||
    (value.direction !== "client" && value.direction !== "server") ||
    !Buffer.isBuffer(value.bytes) ||
    value.bytes.buffer instanceof SharedArrayBuffer ||
    value.bytes.length === 0 ||
    value.bytes.length > 65536
  )
    throw new Error(failure);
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
  return runTransport(ports, runMs, cleanupMs);
}

/**
 * 只在同一合成传输的完整认证及连接 Promise 成功后，执行固定事务协议探针。
 * 仍由原入口统一失效和关闭；不返回活连接，不开放任意 SQL 或真实数据库准入。
 * @param {ProbePorts} ports 本地受信测试端口。
 * @param {number} [runMs] 认证和探针共用的运行预算。
 * @param {number} [cleanupMs] 独立清理预算。
 */
export async function runGatewayTrustNativeAuthHandoff(ports, runMs = 15000, cleanupMs = 3000) {
  if (!ports || typeof ports.probe !== "function") throw new Error(failure);
  return runTransport(ports, runMs, cleanupMs, ports.probe);
}

/**
 * 固定空目录规划与缺表严格校验；仅合成实验，禁止实际 SQL 转发。
 * @param {ProbePorts} ports 本地受信测试端口。
 * @param {number} [runMs] 同一运行预算。
 * @param {number} [cleanupMs] 独立清理预算。
 */
export async function runGatewayTrustNativeAuthPlanningHandoff(
  ports,
  runMs = 15000,
  cleanupMs = 3000,
) {
  if (!ports || typeof ports.probe !== "function") throw new Error(failure);
  return runTransport(ports, runMs, cleanupMs, ports.probe, true);
}

/**
 * 固定实际候选的合成目录回环，材料验证和认证使用同一有界生命周期。
 * 不提供真实数据库连接、任意 SQL 或实际准入。
 * @param {ProbePorts} ports 本地受信测试端口。
 * @param {CandidateMaterial[0]} scenario 固定合成场景。
 * @param {unknown} manifestBytes 固定向量原件。
 * @param {readonly unknown[]} responseBatches 固定响应原件。
 * @param {number} [runMs] 同一运行预算。
 * @param {number} [cleanupMs] 独立清理预算。
 */
export async function runGatewayTrustNativeAuthCandidateHandoff(
  ports,
  scenario,
  manifestBytes,
  responseBatches,
  runMs = 15000,
  cleanupMs = 3000,
) {
  if (!ports || typeof ports.probe !== "function") throw new Error(failure);
  return runTransport(ports, runMs, cleanupMs, ports.probe, false, [
    scenario,
    manifestBytes,
    responseBatches,
  ]);
}

/**
 * @param {Ports & {probe?: ProbeOperation}} ports 同一合成传输。
 * @param {number} runMs 单次运行预算。
 * @param {number} cleanupMs 独立清理预算。
 * @param {ProbeOperation} [probe] 仅固定合成交接入口传入。
 * @param {boolean} [planning] 固定合成规划分支。
 * @param {CandidateMaterial} [candidate] 独立固定实际候选材料。
 */
async function runTransport(ports, runMs, cleanupMs, probe, planning = false, candidate) {
  if (
    !ports ||
    typeof ports !== "object" ||
    usedPorts.has(ports) ||
    !(ports.connected instanceof Promise) ||
    usedConnections.has(ports.connected) ||
    typeof ports.read !== "function" ||
    typeof ports.deliver !== "function" ||
    typeof ports.close !== "function" ||
    !Number.isSafeInteger(runMs) ||
    runMs < 1 ||
    runMs > 15000 ||
    !Number.isSafeInteger(cleanupMs) ||
    cleanupMs < 1 ||
    cleanupMs > 3000
  )
    throw new Error(failure);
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
  let handoffDeliveredMessages = 0;
  let candidateRequests = 0;
  /** @type {ReturnType<typeof createFixedRc25CandidateWire> | undefined} 本次固定实际候选门禁。 */
  let candidateWire;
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
    if (
      ports.connected !== connection ||
      ports.read !== read ||
      ports.deliver !== deliver ||
      ports.close !== close ||
      (probe !== undefined && ports.probe !== probe)
    ) {
      controller.abort();
      throw new Error(failure);
    }
  }

  /** @param {Direction} direction 固定输入方向。 @param {Buffer} bytes 单个已审核完整消息。 @param {boolean} ready 当前是否为最终空闲启动帧。 @param {boolean} authentication 是否计入认证消息。 */
  async function forward(direction, bytes, ready = false, authentication = true) {
    assertPorts();
    const result = await bounded(
      () => {
        assertPorts();
        if (ready) readyDelivered = true;
        return deliver.call(ports, direction, bytes, controller.signal);
      },
      controller,
      deadline,
    );
    if (result !== undefined) throw new Error(failure);
    // 让已登记的 Promise 拒绝处理先执行；实际 SDK 的调度仍需独立验证。
    await Promise.resolve();
    assertPorts();
    assertActive(controller, deadline);
    if (authentication) deliveredMessages++;
  }

  /** @param {ProbeOperation} operation 已登记固定合成交接操作。 */
  async function runProbe(operation) {
    for (const step of probeSteps) {
      assertPorts();
      assertActive(controller, deadline);
      let finalReadyDelivered = false;
      const pending = operation.call(ports, step.step, controller.signal);
      if (!(pending instanceof Promise)) throw new Error(failure);
      const observedResult = pending.then(
        (result) => {
          try {
            const expected =
              step.step === "read" && candidate
                ? {
                    command: "SELECT",
                    rows: [
                      {
                        planned:
                          candidate[0] === "initial-preview"
                            ? 45
                            : candidate[0] === "delta" || candidate[0] === "baseline-delta"
                              ? 44
                              : 0,
                        strictIssues: candidateIssues[candidate[0]],
                      },
                    ],
                  }
                : planning && step.step === "read"
                  ? { command: "SELECT", rows: [{ planned: 1, strictIssues: 3 }] }
                  : step.result;
            if (finalReadyDelivered && isDeepStrictEqual(result, expected)) return true;
          } catch {
            // 不传播外部结果的异常或访问器内容。
          }
          controller.abort();
          return false;
        },
        () => {
          controller.abort();
          return false;
        },
      );
      if (candidateWire && step.step === "read") {
        const wire = candidateWire;
        while (!wire.complete()) {
          let request = null;
          while (!request) {
            const value = await bounded(
              () => {
                assertPorts();
                return read.call(ports, controller.signal);
              },
              controller,
              deadline,
            );
            assertPorts();
            const { direction, bytes } = reviewChunk(value);
            if (direction !== "client") throw new Error(failure);
            request = wire.acceptClient(bytes);
          }
          await forward("client", request.bytes, false, false);
          handoffDeliveredMessages += request.frames;
          let response = null;
          while (!response) {
            const value = await bounded(
              () => {
                assertPorts();
                return read.call(ports, controller.signal);
              },
              controller,
              deadline,
            );
            assertPorts();
            const { direction, bytes } = reviewChunk(value);
            if (direction !== "server") throw new Error(failure);
            response = wire.acceptServer(bytes);
          }
          if (wire.complete()) {
            candidateRequests = wire.finish();
            if (
              candidateRequests !==
              (candidate?.[0] === "baseline-delta"
                ? 58
                : candidate?.[0] === "delta" || candidate?.[0] === "initial-preview"
                  ? 39
                  : 19)
            )
              throw new Error(failure);
          }
          const matchedResponse = response;
          const result = await bounded(
            () => {
              assertPorts();
              if (wire.complete()) finalReadyDelivered = true;
              return deliver.call(ports, "server", matchedResponse.bytes, controller.signal);
            },
            controller,
            deadline,
          );
          if (result !== undefined) throw new Error(failure);
          await Promise.resolve();
          assertPorts();
          assertActive(controller, deadline);
          handoffDeliveredMessages += matchedResponse.frames;
        }
        if ((await bounded(() => observedResult, controller, deadline)) !== true)
          throw new Error(failure);
        assertPorts();
        continue;
      }
      if (planning && step.step === "read") {
        const wire = createFixedRc25PlanningWire();
        while (!wire.complete()) {
          const batch = await bounded(
            () => {
              assertPorts();
              return read.call(ports, controller.signal);
            },
            controller,
            deadline,
          );
          assertPorts();
          const { direction, bytes } = reviewChunk(batch);
          if (direction !== "client") throw new Error(failure);
          const matched = wire.acceptClient(bytes);
          if (!matched) continue;
          // 整个扩展查询批次审核完成前不得交付任何客户端字节。
          await forward("client", Buffer.from(matched.request), false, false);
          handoffDeliveredMessages += matched.clientFrames;
          let received = 0;
          while (received < matched.response.bytes.length) {
            const value = await bounded(
              () => {
                assertPorts();
                return read.call(ports, controller.signal);
              },
              controller,
              deadline,
            );
            assertPorts();
            const response = reviewChunk(value);
            const end = received + response.bytes.length;
            if (
              response.direction !== "server" ||
              end > matched.response.bytes.length ||
              !response.bytes.equals(matched.response.bytes.subarray(received, end))
            )
              throw new Error(failure);
            received = end;
          }
          if (wire.complete()) {
            if (wire.finish() !== 39) throw new Error(failure);
          }
          const result = await bounded(
            () => {
              assertPorts();
              if (wire.complete()) finalReadyDelivered = true;
              return deliver.call(
                ports,
                "server",
                Buffer.from(matched.response.bytes),
                controller.signal,
              );
            },
            controller,
            deadline,
          );
          if (result !== undefined) throw new Error(failure);
          await Promise.resolve();
          assertPorts();
          assertActive(controller, deadline);
          handoffDeliveredMessages += matched.response.frames;
        }
        if ((await bounded(() => observedResult, controller, deadline)) !== true)
          throw new Error(failure);
        assertPorts();
        continue;
      }
      let index = 0;
      let prefix = 0;
      while (index < step.frames.length) {
        const value = await bounded(
          () => {
            assertPorts();
            return read.call(ports, controller.signal);
          },
          controller,
          deadline,
        );
        assertPorts();
        const { direction, bytes } = reviewChunk(value);
        // 先逐字审核整批，再交付已完整匹配的帧；禁止额外帧及方向漂移。
        const completed = [];
        let offset = 0;
        while (offset < bytes.length) {
          const expected = step.frames[index];
          if (!expected || direction !== (index === 0 ? "client" : "server"))
            throw new Error(failure);
          const length = Math.min(bytes.length - offset, expected.length - prefix);
          if (
            !bytes
              .subarray(offset, offset + length)
              .equals(expected.subarray(prefix, prefix + length))
          ) {
            throw new Error(failure);
          }
          offset += length;
          prefix += length;
          if (prefix === expected.length) {
            completed.push({ bytes: expected, final: index === step.frames.length - 1 });
            index++;
            prefix = 0;
          }
        }
        for (const frame of completed) {
          const result = await bounded(
            () => {
              assertPorts();
              if (frame.final) finalReadyDelivered = true;
              return deliver.call(ports, direction, Buffer.from(frame.bytes), controller.signal);
            },
            controller,
            deadline,
          );
          if (result !== undefined) throw new Error(failure);
          await Promise.resolve();
          assertPorts();
          assertActive(controller, deadline);
          handoffDeliveredMessages++;
        }
      }
      if ((await bounded(() => observedResult, controller, deadline)) !== true)
        throw new Error(failure);
      assertPorts();
    }
  }

  let runFailed = false;
  try {
    if (candidate) candidateWire = createFixedRc25CandidateWire(...candidate);
    while (!readyDelivered) {
      assertPorts();
      const value = await bounded(
        () => {
          assertPorts();
          return read.call(ports, controller.signal);
        },
        controller,
        deadline,
      );
      assertPorts();
      const { direction, bytes } = reviewChunk(value);
      if (startupBytes < startup.length) {
        const end = startupBytes + bytes.length;
        if (
          direction !== "client" ||
          end > startup.length ||
          !bytes.equals(startup.subarray(startupBytes, end))
        )
          throw new Error(failure);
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
    if ((await bounded(() => observed, controller, deadline)) !== true) throw new Error(failure);
    assertPorts();
    assertActive(controller, deadline);
    if (probe) await runProbe(probe);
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
  if (runFailed || !evidence)
    throw new Error(closeResolved ? failure : failure + "；关闭响应未确认");
  if (!closeResolved) throw new Error(failure + "；关闭响应未确认");
  return Object.freeze({
    ...evidence,
    status: "GATEWAY_TRUST_NATIVE_AUTH_TRANSPORT_CANDIDATE_CHECKED",
    fixedSyntheticStartupMatched: true,
    deliveredMessages,
    syntheticConnectionResolved: true,
    syntheticCloseResolved: true,
    socketClosed: false,
    ...(probe
      ? {
          status: "GATEWAY_TRUST_NATIVE_AUTH_HANDOFF_CANDIDATE_CHECKED",
          syntheticReadOnlyHandoffMatched: true,
          handoffDeliveredMessages,
          ...(planning
            ? { syntheticRc25PlanningWireMatched: true, syntheticRc25CatalogRequests: 39 }
            : {}),
          ...(candidate
            ? {
                syntheticRc25CandidateWireMatched: true,
                syntheticRc25CandidateScenario: candidate[0],
                syntheticRc25CandidateRequests: candidateRequests,
              }
            : {}),
        }
      : {}),
  });
}
