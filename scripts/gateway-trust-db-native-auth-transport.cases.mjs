import assert from "node:assert/strict";
import test from "node:test";
import { runGatewayTrustNativeAuthTransport } from "./gateway-trust-db-native-auth-transport.mjs";

const denied = /可信采集原生认证传输候选拒绝/u;
/** @param {number} value 固定四字节整数。 */
function int32(value) {
  const bytes = Buffer.alloc(4);
  bytes.writeInt32BE(value);
  return bytes;
}
/** @param {string} type 单字节类型。 @param {string | Buffer} value 合成载荷。 */
function frame(type, value) {
  const body = Buffer.from(value);
  return Buffer.concat([Buffer.from(type), int32(body.length + 4), body]);
}
/** @param {number} code 固定认证类型。 @param {string | Buffer} [value] 合成认证载荷。 */
function auth(code, value = "") {
  return frame("R", Buffer.concat([int32(code), Buffer.from(value)]));
}

/** @param {string[]} fields 合成启动键值与末尾空字段。 */
function startupMessage(fields) {
  const body = Buffer.from(fields.join("\0") + "\0");
  return Buffer.concat([int32(8 + body.length), int32(196608), body]);
}
const startup = startupMessage([
  "user", "adui_scram_probe", "database", "adui_scram_probe",
  "application_name", "adui_scram_probe", "client_encoding", "UTF8", "",
]);
const nonce = Buffer.alloc(18, 11).toString("base64");
const extended = nonce + "fixture";
const salt = Buffer.alloc(16, 12).toString("base64");
const initialText = "n,,n=*,r=" + nonce;
const initial = frame("p", Buffer.concat([
  Buffer.from("SCRAM-SHA-256\0"), int32(Buffer.byteLength(initialText)), Buffer.from(initialText),
]));
const offer = auth(10, "SCRAM-SHA-256\0\0");
const challenge = auth(11, "r=" + extended + ",s=" + salt + ",i=4096");
const proof = frame("p", "c=biws,r=" + extended + ",p=" + Buffer.alloc(32, 13).toString("base64"));
const signature = auth(12, "v=" + Buffer.alloc(32, 14).toString("base64"));
const ok = auth(0);
const parameter = frame("S", "client_encoding\0UTF8\0");
const key = frame("K", Buffer.concat([int32(42), int32(1)]));
const ready = frame("Z", "I");
const finalBatch = Buffer.concat([signature, ok, parameter, key, ready]);
/** @typedef {"client" | "server"} Direction 合成输入方向。 */
/** @typedef {{direction: Direction, bytes: Buffer}} Chunk 测试字节及其方向。 */
/** @param {Direction} direction 固定输入方向。 @param {Buffer} bytes 合成协议字节。 @returns {Chunk} 独立测试输入。 */
function chunk(direction, bytes) {
  return { direction, bytes };
}
const beforeFinal = [chunk("client", startup), chunk("server", offer), chunk("client", initial), chunk("server", challenge), chunk("client", proof)];
const complete = [...beforeFinal, chunk("server", finalBatch)];
const expected = [...beforeFinal, ...[signature, ok, parameter, key, ready].map((bytes) => chunk("server", bytes))];

/** @template T 待定结果。 @returns {{promise: Promise<T>, resolve: (value: T) => void, reject: (reason: unknown) => void}} 独立延迟夹具。 */
function deferred() {
  /** @type {(value: T) => void} 测试完成回调。 */
  let resolve = () => {};
  /** @type {(reason: unknown) => void} 测试拒绝回调。 */
  let reject = () => {};
  /** @type {Promise<T>} 测试待定结果。 */
  const promise = new Promise((done, fail) => { resolve = done; reject = fail; });
  return { promise, resolve, reject };
}

/** @param {unknown[]} steps 输入名册。 @param {{signatureReject?: boolean, earlyResolve?: boolean, readHang?: boolean, deliveryHang?: boolean, closeHang?: boolean, closeReject?: boolean}} [options] 固定故障夹具。 */
function fixture(steps, options = {}) {
  /** @type {ReturnType<typeof deferred<void>>} 合成连接 Promise。 */
  const connected = deferred();
  /** @type {ReturnType<typeof deferred<unknown>>} 迟到读取。 */
  const lateRead = deferred();
  /** @type {ReturnType<typeof deferred<void>>} 迟到交付。 */
  const lateDelivery = deferred();
  /** @type {Chunk[]} 已实际交付的独立消息。 */
  const delivered = [];
  let reads = 0;
  let closes = 0;
  /** @type {AbortSignal | undefined} 认证读取信号。 */
  let runSignal;
  /** @type {AbortSignal | undefined} 独立清理信号。 */
  let closeSignal;
  const ports = {
    connected: connected.promise,
    /** @param {AbortSignal} signal 本次运行取消信号。 */
    read: async (signal) => {
      runSignal = signal;
      const index = reads++;
      if (options.readHang && index === 1) return lateRead.promise;
      return steps[index] ?? null;
    },
    /** @param {Direction} direction 当前已审核方向。 @param {Buffer} bytes 单次交付消息。 @param {AbortSignal} signal 本次运行信号。 */
    deliver: async (direction, bytes, signal) => {
      assert.equal(signal.aborted, false);
      delivered.push(chunk(direction, Buffer.from(bytes)));
      if (options.deliveryHang && bytes.equals(offer)) return lateDelivery.promise;
      if (options.earlyResolve && bytes.equals(signature)) connected.resolve(undefined);
      if (options.signatureReject && bytes.equals(signature)) {
        // 仅模拟固定 SDK 连接 Promise 拒绝，不计算或核验真实密码证明。
        queueMicrotask(() => connected.reject(new Error("合成敏感错误")));
      } else if (bytes.equals(ready)) connected.resolve(undefined);
    },
    /** @param {AbortSignal} signal 独立清理取消信号。 */
    close: async (signal) => {
      closes++;
      closeSignal = signal;
      assert.equal(runSignal?.aborted, true);
      if (options.closeReject) throw new Error("合成敏感关闭错误");
      if (options.closeHang) await new Promise(() => {});
    },
  };
  return { ports, delivered, lateRead, lateDelivery, connected, counts: () => ({ reads, closes }), signals: () => ({ runSignal, closeSignal }) };
}

void test("固定合成启动与认证粘包逐帧交付且所有真实准入保持拒绝", async () => {
  const f = fixture([...complete, chunk("client", frame("Q", "SELECT 1\0"))]);
  const report = await runGatewayTrustNativeAuthTransport(f.ports);
  assert.deepEqual(f.delivered, expected);
  assert.deepEqual(f.counts(), { reads: complete.length, closes: 1 });
  assert.equal(report.deliveredMessages, expected.length);
  assert.equal(report.fixedSyntheticStartupMatched, true);
  assert.equal(report.syntheticConnectionResolved, true);
  assert.equal(report.syntheticCloseResolved, true);
  assert.ok(Object.isFrozen(report));
  for (const field of ["socketClosed", "clientScramRequired", "serverSignatureVerified", "nativeConnectionVerified", "planningConnectionVerified", "databaseAuthenticated", "databaseBackendsReclaimed", "baselineCatalogVerified", "baselineAclVerified", "databaseAdmissionPassed", "planAdmitted", "databaseWriteAdmitted", "startupAdmitted", "productionAdmitted"]) {
    assert.equal(Object.getOwnPropertyDescriptor(report, field)?.value, false);
  }
});

void test("固定启动和全部认证帧逐字节拆包只交付完整消息", async () => {
  /** @type {Chunk[]} 每次单字节输入。 */
  const steps = [];
  for (const item of complete) {
    for (const byte of item.bytes) steps.push(chunk(item.direction, Buffer.from([byte])));
  }
  const f = fixture(steps);
  await runGatewayTrustNativeAuthTransport(f.ports);
  assert.deepEqual(f.delivered, expected);
  assert.equal(f.counts().closes, 1);
});

void test("固定启动拒绝额外参数、漂移身份、SSL、取消、尾随与截断且不交付字节", async () => {
  const changed = Buffer.from(startup);
  changed[13] ^= 1;
  const variants = [changed, startupMessage(["user", "adui_scram_probe", "options", "other", ""]),
    Buffer.concat([int32(8), int32(80877103)]), Buffer.concat([int32(16), int32(80877102), int32(1), int32(2)]),
    Buffer.concat([startup, Buffer.from([0])]), startup.subarray(0, -1)];
  for (const bytes of variants) {
    const f = fixture([chunk("client", bytes)]);
    await assert.rejects(runGatewayTrustNativeAuthTransport(f.ports), denied);
    assert.deepEqual(f.delivered, []);
    assert.equal(f.counts().closes, 1);
  }
});

void test("固定启动前拒绝服务端输入及未知方向", async () => {
  for (const value of [chunk("server", offer), { direction: "other", bytes: startup }, { direction: "client", bytes: startup, extra: true }]) {
    const f = fixture([value]);
    await assert.rejects(runGatewayTrustNativeAuthTransport(f.ports), denied);
    assert.deepEqual(f.delivered, []);
    assert.equal(f.counts().closes, 1);
  }
});

void test("明文、MD5、直接成功及其他认证机制不交付给客户端", async () => {
  for (const bytes of [auth(3), auth(5, Buffer.alloc(4)), auth(0), auth(10, "PLAIN\0\0"), auth(10, "SCRAM-SHA-256-PLUS\0\0")]) {
    const f = fixture([beforeFinal[0], chunk("server", bytes), chunk("client", frame("p", "合成文本"))]);
    await assert.rejects(runGatewayTrustNativeAuthTransport(f.ports), denied);
    assert.deepEqual(f.delivered, beforeFinal.slice(0, 1));
    assert.deepEqual(f.counts(), { reads: 2, closes: 1 });
  }
});

void test("认证期间不交付明文口令形状或任意 SQL", async () => {
  for (const bytes of [frame("p", "合成文本"), frame("Q", "SELECT 1\0")]) {
    const f = fixture([...beforeFinal.slice(0, 2), chunk("client", bytes)]);
    await assert.rejects(runGatewayTrustNativeAuthTransport(f.ports), denied);
    assert.deepEqual(f.delivered, beforeFinal.slice(0, 2));
    assert.equal(f.counts().closes, 1);
  }
});

void test("签名帧触发连接 Promise 异步拒绝后不交付同批成功或就绪帧", async () => {
  const f = fixture(complete, { signatureReject: true });
  await assert.rejects(runGatewayTrustNativeAuthTransport(f.ports), { message: "可信采集原生认证传输候选拒绝" });
  assert.deepEqual(f.delivered, [...beforeFinal, chunk("server", signature)]);
  assert.equal(f.counts().closes, 1);
});

void test("含非法尾随帧的最终整批在签名前拒绝而不是部分投递", async () => {
  const f = fixture([...beforeFinal, chunk("server", Buffer.concat([finalBatch, auth(3)]))]);
  await assert.rejects(runGatewayTrustNativeAuthTransport(f.ports), denied);
  assert.deepEqual(f.delivered, beforeFinal);
});

void test("合成连接在最终就绪帧前提前成功也必须阻断后续帧", async () => {
  const f = fixture(complete, { earlyResolve: true });
  await assert.rejects(runGatewayTrustNativeAuthTransport(f.ports), denied);
  assert.deepEqual(f.delivered, [...beforeFinal, chunk("server", signature)]);
  assert.equal(f.counts().closes, 1);
});

void test("读取 EOF 或第三方拒绝不报告成功且关闭原端口", async () => {
  const truncated = fixture([...beforeFinal, chunk("server", finalBatch.subarray(0, -1))]);
  await assert.rejects(runGatewayTrustNativeAuthTransport(truncated.ports), denied);
  assert.deepEqual(truncated.delivered, expected.slice(0, -1));
  assert.equal(truncated.counts().closes, 1);
  const rejected = fixture([]);
  rejected.ports.read = async () => { throw new Error("合成敏感读取错误"); };
  // 保留运行信号的独立断言只适用于原读取夹具。
  let closes = 0;
  rejected.ports.close = async () => { closes++; };
  await assert.rejects(runGatewayTrustNativeAuthTransport(rejected.ports), { message: "可信采集原生认证传输候选拒绝" });
  assert.equal(closes, 1);
});

void test("运行硬截止取消挂起读取且迟到结果不再交付", async () => {
  const f = fixture(complete, { readHang: true });
  await assert.rejects(runGatewayTrustNativeAuthTransport(f.ports, 100), denied);
  assert.equal(f.signals().runSignal?.aborted, true);
  f.lateRead.resolve(chunk("server", offer));
  await Promise.resolve();
  assert.deepEqual(f.delivered, beforeFinal.slice(0, 1));
  assert.deepEqual(f.counts(), { reads: 2, closes: 1 });
});

void test("运行硬截止取消挂起交付且迟到完成不读取下一帧", async () => {
  const f = fixture(complete, { deliveryHang: true });
  await assert.rejects(runGatewayTrustNativeAuthTransport(f.ports, 100), denied);
  f.lateDelivery.resolve(undefined);
  await Promise.resolve();
  assert.deepEqual(f.delivered, beforeFinal.slice(0, 2));
  assert.deepEqual(f.counts(), { reads: 2, closes: 1 });
});

void test("成功协议后关闭失败或超时不交付证据且独立清理只尝试一次", async () => {
  for (const options of [{ closeReject: true }, { closeHang: true }]) {
    const f = fixture(complete, options);
    await assert.rejects(runGatewayTrustNativeAuthTransport(f.ports, 15000, 100), { message: "可信采集原生认证传输候选拒绝；关闭响应未确认" });
    assert.deepEqual(f.delivered, expected);
    assert.equal(f.counts().closes, 1);
    assert.equal(f.signals().closeSignal?.aborted, true);
  }
});

void test("同一端口或同一连接 Promise 不允许重复或并行消费", async () => {
  const f = fixture(complete);
  const pending = runGatewayTrustNativeAuthTransport(f.ports);
  await assert.rejects(runGatewayTrustNativeAuthTransport(f.ports), denied);
  await assert.rejects(runGatewayTrustNativeAuthTransport({ ...f.ports }), denied);
  await pending;
  await assert.rejects(runGatewayTrustNativeAuthTransport(f.ports), denied);
  assert.deepEqual(f.delivered, expected);
  assert.equal(f.counts().closes, 1);
});

void test("端口漂移永久拒绝并使用原关闭回调，预算只允许收紧", async () => {
  const f = fixture(complete);
  const original = f.ports.deliver;
  f.ports.deliver = async (direction, bytes, signal) => {
    await original(direction, bytes, signal);
    f.ports.read = async () => null;
  };
  await assert.rejects(runGatewayTrustNativeAuthTransport(f.ports), denied);
  assert.deepEqual(f.delivered, beforeFinal.slice(0, 1));
  assert.equal(f.counts().closes, 1);
  for (const value of [0, 15001, Infinity, 1.5]) {
    const invalid = fixture(complete);
    await assert.rejects(runGatewayTrustNativeAuthTransport(invalid.ports, value), denied);
    assert.deepEqual(invalid.delivered, []);
    assert.deepEqual(invalid.counts(), { reads: 0, closes: 0 });
  }
});
