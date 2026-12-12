import { performance } from "node:perf_hooks";

const mechanism = Buffer.from("SCRAM-SHA-256\0", "ascii");
const offered = Buffer.concat([mechanism, Buffer.from([0])]);
const frameLimit = 8192;
const totalLimit = 65536;
const failure = "可信采集原生 SCRAM 协议门禁拒绝";

/** @typedef {"server" | "client"} Direction 固定认证帧方向。 */
/** @typedef {"offer" | "initial" | "challenge" | "proof" | "signature" | "ok" | "startup" | "ready" | "closed" | "failed"} Phase 一次性协议阶段。 */

/** @param {string} text 规范 Base64 文本。 @param {number} min 最小解码长度。 @param {number} max 最大解码长度。 */
function base64(text, min, max) {
  const bytes = Buffer.from(text, "base64");
  return bytes.length >= min && bytes.length <= max && bytes.toString("base64") === text;
}

/** @param {Buffer} bytes 有界协议内容。 */
function printable(bytes) {
  return bytes.length > 0 && bytes.every((byte) => byte >= 33 && byte <= 126);
}

/**
 * 离线固定 PG19 非 TLS、协议 3.0 认证及启动帧候选门禁。
 * 从固定 StartupMessage 之后开始，不连接网络、不生成或验证密码证明。
 * 返回本次全部审核完成的帧；任一异常使整批无返回且永久失效。
 * 调用方未来仍须提供独占传输、硬截止、SDK 签名验证及实际关闭证据。
 * @param {number} [runMs] 仅允许收紧的单调观察预算，不是主动断开定时器。
 */
export function createGatewayTrustNativeScramGate(runMs = 15000) {
  if (!Number.isSafeInteger(runMs) || runMs < 1 || runMs > 15000) throw new Error(failure);
  const deadline = performance.now() + runMs;
  /** @type {Phase} 当前唯一阶段。 */
  let phase = "offer";
  let pending = Buffer.alloc(0);
  let total = 0;
  let clientNonce = "";
  let serverNonce = "";
  let backendKeySeen = false;
  /** @type {Set<string>} 本次启动参数名册。 */
  const parameters = new Set();

  function clear() {
    pending.fill(0);
    pending = Buffer.alloc(0);
    clientNonce = "";
    serverNonce = "";
    parameters.clear();
  }

  /** @returns {never} 固定脱敏拒绝。 */
  function reject() {
    phase = "failed";
    clear();
    throw new Error(failure);
  }

  function active() {
    if (phase === "failed" || phase === "closed" || performance.now() >= deadline) reject();
  }

  /** @returns {Direction | undefined} 当前允许输入的唯一方向。 */
  function expectedDirection() {
    if (phase === "ready" || phase === "closed" || phase === "failed") return undefined;
    return phase === "initial" || phase === "proof" ? "client" : "server";
  }

  /** @param {Direction} direction 当前输入方向。 @param {Buffer} frame 已有界完整帧。 */
  function review(direction, frame) {
    const client = phase === "initial" || phase === "proof";
    if (direction !== expectedDirection()) reject();
    const type = frame[0];
    const body = frame.subarray(5);
    if (client) {
      if (type !== 112) reject();
      if (phase === "initial") {
        const offset = mechanism.length;
        if (
          body.length <= offset + 4 ||
          !body.subarray(0, offset).equals(mechanism) ||
          body.readInt32BE(offset) !== body.length - offset - 4
        )
          reject();
        const data = body.subarray(offset + 4);
        if (!printable(data)) reject();
        const first = data.toString("latin1");
        if (!first.startsWith("n,,n=*,r=")) reject();
        clientNonce = first.slice(9);
        if (!base64(clientNonce, 18, 18)) reject();
        phase = "challenge";
      } else {
        if (!printable(body)) reject();
        const prefix = "c=biws,r=" + serverNonce + ",p=";
        const final = body.toString("latin1");
        if (!final.startsWith(prefix) || !base64(final.slice(prefix.length), 32, 32)) reject();
        phase = "signature";
      }
      return;
    }
    if (phase === "startup") {
      if (type === 83 && !backendKeySeen) {
        const split = body.indexOf(0);
        if (split < 1 || body.length < split + 2 || body.indexOf(0, split + 1) !== body.length - 1)
          reject();
        const name = body.subarray(0, split).toString("latin1");
        if (!printable(body.subarray(0, split)) || parameters.has(name) || parameters.size >= 128)
          reject();
        parameters.add(name);
      } else if (type === 75 && !backendKeySeen && body.length === 8 && body.readInt32BE(0) > 0) {
        backendKeySeen = true;
      } else if (type === 90 && backendKeySeen && body.length === 1 && body[0] === 73) {
        phase = "ready";
      } else reject();
      return;
    }
    if (type !== 82 || body.length < 4) reject();
    const code = body.readInt32BE(0);
    const data = body.subarray(4);
    if (phase === "offer" && code === 10 && data.equals(offered)) {
      phase = "initial";
    } else if (phase === "challenge" && code === 11 && printable(data)) {
      const match = /^r=([^,]+),s=([^,]+),i=([1-9][0-9]*)$/u.exec(data.toString("latin1"));
      if (
        !match ||
        !match[1].startsWith(clientNonce) ||
        match[1].length <= clientNonce.length ||
        match[1].length > 256 ||
        !base64(match[2], 1, 64) ||
        Number(match[3]) < 4096 ||
        Number(match[3]) > 100000
      )
        reject();
      serverNonce = match[1];
      phase = "proof";
    } else if (
      phase === "signature" &&
      code === 12 &&
      printable(data) &&
      data.subarray(0, 2).equals(Buffer.from("v=")) &&
      base64(data.subarray(2).toString("latin1"), 32, 32)
    ) {
      phase = "ok";
    } else if (phase === "ok" && code === 0 && data.length === 0) {
      phase = "startup";
    } else reject();
  }

  /** @param {Direction} direction 固定方向。 @param {unknown} chunk 外部原始输入。 @returns {Buffer[]} 本批完整且审核后的帧。 */
  function accept(direction, chunk) {
    active();
    if (
      (direction !== "client" && direction !== "server") ||
      direction !== expectedDirection() ||
      !Buffer.isBuffer(chunk) ||
      chunk.buffer instanceof SharedArrayBuffer ||
      chunk.length === 0 ||
      chunk.length > totalLimit - total
    )
      reject();
    total += chunk.length;
    const input = Buffer.concat([pending, chunk]);
    pending.fill(0);
    pending = Buffer.alloc(0);
    /** @type {Buffer[]} 仅本次完整帧。 */
    const frames = [];
    let offset = 0;
    while (input.length - offset >= 5) {
      const length = input.readInt32BE(offset + 1);
      if (length < 4 || length + 1 > frameLimit) reject();
      const end = offset + length + 1;
      if (end > input.length) break;
      const frame = input.subarray(offset, end);
      review(direction, frame);
      frames.push(Buffer.from(frame));
      offset = end;
    }
    if (offset < input.length) {
      if (direction !== expectedDirection()) reject();
      pending = Buffer.from(input.subarray(offset));
    }
    active();
    return frames;
  }

  function finish() {
    active();
    if (phase !== "ready" || pending.length !== 0) reject();
    phase = "closed";
    clear();
    return Object.freeze({
      status: "GATEWAY_TRUST_NATIVE_SCRAM_TRANSCRIPT_CANDIDATE_CHECKED",
      fixedMechanismMatched: true,
      orderedFramesMatched: true,
      idleStartupFrameMatched: true,
      clientScramRequired: false,
      serverSignatureVerified: false,
      nativeConnectionVerified: false,
      planningConnectionVerified: false,
      databaseAuthenticated: false,
      databaseBackendsReclaimed: false,
      baselineCatalogVerified: false,
      baselineAclVerified: false,
      databaseAdmissionPassed: false,
      planAdmitted: false,
      databaseWriteAdmitted: false,
      startupAdmitted: false,
      productionAdmitted: false,
    });
  }

  return Object.freeze({ accept, finish, abort: reject });
}
