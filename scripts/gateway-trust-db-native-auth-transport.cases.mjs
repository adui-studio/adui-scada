import assert from "node:assert/strict";
import test from "node:test";
import {
  runGatewayTrustNativeAuthHandoff,
  runGatewayTrustNativeAuthTransport,
} from "./gateway-trust-db-native-auth-transport.mjs";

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
  "user",
  "adui_scram_probe",
  "database",
  "adui_scram_probe",
  "application_name",
  "adui_scram_probe",
  "client_encoding",
  "UTF8",
  "",
]);
const nonce = Buffer.alloc(18, 11).toString("base64");
const extended = nonce + "fixture";
const salt = Buffer.alloc(16, 12).toString("base64");
const initialText = "n,,n=*,r=" + nonce;
const initial = frame(
  "p",
  Buffer.concat([
    Buffer.from("SCRAM-SHA-256\0"),
    int32(Buffer.byteLength(initialText)),
    Buffer.from(initialText),
  ]),
);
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
const beforeFinal = [
  chunk("client", startup),
  chunk("server", offer),
  chunk("client", initial),
  chunk("server", challenge),
  chunk("client", proof),
];
const complete = [...beforeFinal, chunk("server", finalBatch)];
const expected = [
  ...beforeFinal,
  ...[signature, ok, parameter, key, ready].map((bytes) => chunk("server", bytes)),
];

/** @template T 待定结果。 @returns {{promise: Promise<T>, resolve: (value: T) => void, reject: (reason: unknown) => void}} 独立延迟夹具。 */
function deferred() {
  /** @type {(value: T) => void} 测试完成回调。 */
  let resolve = () => {};
  /** @type {(reason: unknown) => void} 测试拒绝回调。 */
  let reject = () => {};
  /** @type {Promise<T>} 测试待定结果。 */
  const promise = new Promise((done, fail) => {
    resolve = done;
    reject = fail;
  });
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
  return {
    ports,
    delivered,
    lateRead,
    lateDelivery,
    connected,
    counts: () => ({ reads, closes }),
    signals: () => ({ runSignal, closeSignal }),
  };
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
  for (const field of [
    "socketClosed",
    "clientScramRequired",
    "serverSignatureVerified",
    "nativeConnectionVerified",
    "planningConnectionVerified",
    "databaseAuthenticated",
    "databaseBackendsReclaimed",
    "baselineCatalogVerified",
    "baselineAclVerified",
    "databaseAdmissionPassed",
    "planAdmitted",
    "databaseWriteAdmitted",
    "startupAdmitted",
    "productionAdmitted",
  ]) {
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
  const variants = [
    changed,
    startupMessage(["user", "adui_scram_probe", "options", "other", ""]),
    Buffer.concat([int32(8), int32(80877103)]),
    Buffer.concat([int32(16), int32(80877102), int32(1), int32(2)]),
    Buffer.concat([startup, Buffer.from([0])]),
    startup.subarray(0, -1),
  ];
  for (const bytes of variants) {
    const f = fixture([chunk("client", bytes)]);
    await assert.rejects(runGatewayTrustNativeAuthTransport(f.ports), denied);
    assert.deepEqual(f.delivered, []);
    assert.equal(f.counts().closes, 1);
  }
});

void test("固定启动前拒绝服务端输入及未知方向", async () => {
  for (const value of [
    chunk("server", offer),
    { direction: "other", bytes: startup },
    { direction: "client", bytes: startup, extra: true },
  ]) {
    const f = fixture([value]);
    await assert.rejects(runGatewayTrustNativeAuthTransport(f.ports), denied);
    assert.deepEqual(f.delivered, []);
    assert.equal(f.counts().closes, 1);
  }
});

void test("明文、MD5、直接成功及其他认证机制不交付给客户端", async () => {
  for (const bytes of [
    auth(3),
    auth(5, Buffer.alloc(4)),
    auth(0),
    auth(10, "PLAIN\0\0"),
    auth(10, "SCRAM-SHA-256-PLUS\0\0"),
  ]) {
    const f = fixture([
      beforeFinal[0],
      chunk("server", bytes),
      chunk("client", frame("p", "合成文本")),
    ]);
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
  await assert.rejects(runGatewayTrustNativeAuthTransport(f.ports), {
    message: "可信采集原生认证传输候选拒绝",
  });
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
  rejected.ports.read = async () => {
    throw new Error("合成敏感读取错误");
  };
  // 保留运行信号的独立断言只适用于原读取夹具。
  let closes = 0;
  rejected.ports.close = async () => {
    closes++;
  };
  await assert.rejects(runGatewayTrustNativeAuthTransport(rejected.ports), {
    message: "可信采集原生认证传输候选拒绝",
  });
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
    await assert.rejects(runGatewayTrustNativeAuthTransport(f.ports, 15000, 100), {
      message: "可信采集原生认证传输候选拒绝；关闭响应未确认",
    });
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

/** @param {number} value 固定两字节整数。 */
function int16(value) {
  const bytes = Buffer.alloc(2);
  bytes.writeInt16BE(value);
  return bytes;
}

// 测试金样独立按字段编码，不从被测模块读取协议字节。
const probeVectors = [
  {
    step: "begin",
    query: frame("Q", "BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY\0"),
    responses: [frame("C", "BEGIN\0"), frame("Z", "T")],
    result: { command: "BEGIN", rows: [] },
  },
  {
    step: "read",
    query: frame("Q", "SELECT 1 AS probe\0"),
    responses: [
      frame(
        "T",
        Buffer.concat([
          int16(1),
          Buffer.from("probe\0"),
          int32(0),
          int16(0),
          int32(23),
          int16(4),
          int32(-1),
          int16(0),
        ]),
      ),
      frame("D", Buffer.concat([int16(1), int32(1), Buffer.from("1")])),
      frame("C", "SELECT 1\0"),
      frame("Z", "T"),
    ],
    result: { command: "SELECT", rows: [{ probe: 1 }] },
  },
  {
    step: "rollback",
    query: frame("Q", "ROLLBACK\0"),
    responses: [frame("C", "ROLLBACK\0"), frame("Z", "I")],
    result: { command: "ROLLBACK", rows: [] },
  },
];
const probeChunks = probeVectors.flatMap((step) => [
  chunk("client", step.query),
  chunk("server", Buffer.concat(step.responses)),
]);
const probeDelivered = probeVectors.flatMap((step) => [
  chunk("client", step.query),
  ...step.responses.map((bytes) => chunk("server", bytes)),
]);

/** @typedef {"begin" | "read" | "rollback"} ProbeStep 测试固定操作名。 */
/** @param {{steps?: Chunk[], fragment?: boolean, authOptions?: Parameters<typeof fixture>[1], fault?: "early" | "reject" | "hang" | "wrong" | "accessor"}} [options] 独立交接夹具。 */
function handoffFixture(options = {}) {
  const steps = options.steps ?? [...complete, ...probeChunks];
  const input = options.fragment
    ? steps.flatMap((item) =>
        Array.from(item.bytes, (byte) => chunk(item.direction, Buffer.from([byte]))),
      )
    : steps;
  const f = fixture(input, options.authOptions);
  /** @type {ProbeStep[]} 固定操作调用轨迹。 */
  const calls = [];
  const responses = probeVectors.map(
    () => /** @type {ReturnType<typeof deferred<unknown>>} 合成驱动响应。 */ (deferred()),
  );
  /** @type {AbortSignal[]} 实际交接信号。 */
  const signals = [];
  const ports = {
    ...f.ports,
    /** @param {ProbeStep} step 固定操作。 @param {AbortSignal} signal 原运行取消信号。 */
    probe: (step, signal) => {
      assert.equal(signal, f.signals().runSignal);
      assert.equal(signal.aborted, false);
      assert.equal(step, probeVectors[calls.length]?.step);
      assert.ok(f.delivered.length >= expected.length);
      calls.push(step);
      signals.push(signal);
      const index = calls.length - 1;
      if (step === "read" && options.fault === "early")
        responses[index].resolve(probeVectors[index].result);
      if (step === "read" && options.fault === "reject")
        responses[index].reject(new Error("合成敏感驱动错误"));
      return responses[index].promise;
    },
    /** @param {Direction} direction 固定方向。 @param {Buffer} bytes 已审核字节。 @param {AbortSignal} signal 原运行信号。 */
    deliver: async (direction, bytes, signal) => {
      await f.ports.deliver(direction, bytes, signal);
      const index = calls.length - 1;
      const current = probeVectors[index];
      if (
        current &&
        direction === "server" &&
        bytes.equals(current.responses.at(-1) ?? Buffer.alloc(0))
      ) {
        if (current.step === "read" && options.fault === "hang") return;
        if (current.step === "read" && options.fault === "wrong")
          responses[index].resolve({ command: "SELECT", rows: [{ probe: 2 }] });
        else if (current.step === "read" && options.fault === "accessor")
          responses[index].resolve({
            get command() {
              throw new Error("合成敏感访问器错误");
            },
            rows: [{ probe: 1 }],
          });
        else responses[index].resolve(current.result);
      }
    },
  };
  return { ...f, ports, calls, responses, probeSignals: signals };
}

void test("同一认证端口固定事务交接逐帧通过且不授予真实准入", async () => {
  for (const fragment of [false, true]) {
    const f = handoffFixture({ fragment });
    const report = await runGatewayTrustNativeAuthHandoff(f.ports);
    assert.deepEqual(f.calls, ["begin", "read", "rollback"]);
    assert.deepEqual(f.delivered, [...expected, ...probeDelivered]);
    assert.equal(report.deliveredMessages, expected.length);
    assert.equal(report.status, "GATEWAY_TRUST_NATIVE_AUTH_HANDOFF_CANDIDATE_CHECKED");
    assert.equal(report.syntheticReadOnlyHandoffMatched, true);
    assert.equal(report.handoffDeliveredMessages, 11);
    assert.equal(report.syntheticCloseResolved, true);
    assert.ok(Object.isFrozen(report));
    assert.ok(f.probeSignals.every((signal) => signal === f.signals().runSignal && signal.aborted));
    assert.equal(f.counts().closes, 1);
    for (const field of [
      "socketClosed",
      "clientScramRequired",
      "serverSignatureVerified",
      "nativeConnectionVerified",
      "planningConnectionVerified",
      "databaseAuthenticated",
      "databaseBackendsReclaimed",
      "baselineCatalogVerified",
      "baselineAclVerified",
      "databaseAdmissionPassed",
      "planAdmitted",
      "databaseWriteAdmitted",
      "startupAdmitted",
      "productionAdmitted",
    ]) {
      assert.equal(Object.getOwnPropertyDescriptor(report, field)?.value, false);
    }
  }
});

void test("原认证入口不进入交接且旧连接不可再次消费", async () => {
  const f = handoffFixture();
  const report = await runGatewayTrustNativeAuthTransport(f.ports);
  assert.equal(report.status, "GATEWAY_TRUST_NATIVE_AUTH_TRANSPORT_CANDIDATE_CHECKED");
  assert.equal(Object.hasOwn(report, "syntheticReadOnlyHandoffMatched"), false);
  await assert.rejects(runGatewayTrustNativeAuthHandoff(f.ports), denied);
  assert.deepEqual(f.calls, []);
  assert.deepEqual(f.delivered, expected);
  assert.equal(f.counts().closes, 1);
});

void test("认证拒绝或提前就绪不得启动固定事务交接", async () => {
  for (const authOptions of [{ signatureReject: true }, { earlyResolve: true }]) {
    const f = handoffFixture({ authOptions });
    await assert.rejects(runGatewayTrustNativeAuthHandoff(f.ports), denied);
    assert.deepEqual(f.calls, []);
    assert.equal(f.counts().closes, 1);
  }
  const f = handoffFixture({
    steps: [...beforeFinal, chunk("server", Buffer.concat([finalBatch, ready])), ...probeChunks],
  });
  await assert.rejects(runGatewayTrustNativeAuthHandoff(f.ports), denied);
  assert.deepEqual(f.calls, []);
  assert.deepEqual(f.delivered, beforeFinal);
  assert.equal(f.counts().closes, 1);
});

void test("交接拒绝任意 SQL、方向漂移与客户端尾随整批", async () => {
  for (const first of [
    chunk("client", frame("Q", "SELECT 2\0")),
    chunk("server", probeVectors[0].query),
    chunk("client", Buffer.concat([probeVectors[0].query, frame("Q", "SELECT 2\0")])),
  ]) {
    const f = handoffFixture({ steps: [...complete, first, ...probeChunks.slice(1)] });
    await assert.rejects(runGatewayTrustNativeAuthHandoff(f.ports), denied);
    assert.deepEqual(f.calls, ["begin"]);
    assert.deepEqual(f.delivered, expected);
    assert.equal(f.counts().closes, 1);
  }
});

void test("交接拒绝错误事务状态、行值及同批额外帧", async () => {
  const goodRead = probeVectors[1].responses;
  for (const serverBytes of [
    Buffer.concat([...goodRead.slice(0, -1), ready]),
    Buffer.concat([
      goodRead[0],
      frame("D", Buffer.concat([int16(1), int32(1), Buffer.from("2")])),
      ...goodRead.slice(2),
    ]),
    Buffer.concat([...goodRead, ready]),
  ]) {
    const f = handoffFixture({
      steps: [
        ...complete,
        ...probeChunks.slice(0, 3),
        chunk("server", serverBytes),
        ...probeChunks.slice(4),
      ],
    });
    await assert.rejects(runGatewayTrustNativeAuthHandoff(f.ports), denied);
    assert.deepEqual(f.calls, ["begin", "read"]);
    assert.deepEqual(f.delivered, [...expected, ...probeDelivered.slice(0, 4)]);
    assert.equal(f.counts().closes, 1);
  }
});

void test("交接拒绝提前结果、异常结果及访问器且不擅自回滚", async () => {
  for (const fault of /** @type {const} 固定故障枚举。 */ ([
    "early",
    "reject",
    "wrong",
    "accessor",
  ])) {
    const f = handoffFixture({ fault });
    await assert.rejects(runGatewayTrustNativeAuthHandoff(f.ports), {
      message: "可信采集原生认证传输候选拒绝",
    });
    assert.deepEqual(f.calls, ["begin", "read"]);
    assert.equal(f.counts().closes, 1);
    assert.equal(f.probeSignals[0].aborted, true);
  }
});

void test("交接共用硬截止且迟到查询完成不发送回滚", async () => {
  const f = handoffFixture({ fault: "hang" });
  await assert.rejects(runGatewayTrustNativeAuthHandoff(f.ports, 100), denied);
  assert.deepEqual(f.calls, ["begin", "read"]);
  const delivered = f.delivered.length;
  f.responses[1].resolve(probeVectors[1].result);
  await Promise.resolve();
  assert.equal(f.delivered.length, delivered);
  assert.deepEqual(f.calls, ["begin", "read"]);
  assert.equal(f.counts().closes, 1);
});

void test("交接与旧入口共享独占消费且禁止操作身份漂移", async () => {
  const f = handoffFixture();
  const pending = runGatewayTrustNativeAuthHandoff(f.ports);
  await assert.rejects(runGatewayTrustNativeAuthHandoff({ ...f.ports }), denied);
  await assert.rejects(runGatewayTrustNativeAuthTransport(f.ports), denied);
  await pending;
  await assert.rejects(runGatewayTrustNativeAuthHandoff(f.ports), denied);
  assert.equal(f.counts().closes, 1);
  const drift = handoffFixture();
  const original = drift.ports.probe;
  drift.ports.probe = (step, signal) => {
    const response = original(step, signal);
    drift.ports.probe = async () => null;
    return response;
  };
  await assert.rejects(runGatewayTrustNativeAuthHandoff(drift.ports), denied);
  assert.deepEqual(drift.calls, ["begin"]);
  assert.deepEqual(drift.delivered, expected);
  assert.equal(drift.counts().closes, 1);
});

void test("固定事务全部完成但独立关闭未确认仍不交付证据", async () => {
  for (const authOptions of [{ closeReject: true }, { closeHang: true }]) {
    const f = handoffFixture({ authOptions });
    await assert.rejects(runGatewayTrustNativeAuthHandoff(f.ports, 15000, 100), {
      message: "可信采集原生认证传输候选拒绝；关闭响应未确认",
    });
    assert.deepEqual(f.calls, ["begin", "read", "rollback"]);
    assert.equal(f.counts().closes, 1);
    assert.equal(f.signals().closeSignal?.aborted, true);
  }
});
