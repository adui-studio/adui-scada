import assert from "node:assert/strict";
import test from "node:test";
import { createGatewayTrustNativeScramGate } from "./gateway-trust-db-native-scram.mjs";

const denied = /可信采集原生 SCRAM 协议门禁拒绝/u;
const nonce = Buffer.alloc(18, 7).toString("base64");
const extended = nonce + "server";
const salt = Buffer.alloc(16, 8).toString("base64");
const syntheticProof = Buffer.alloc(32, 9).toString("base64");
const syntheticSignature = Buffer.alloc(32, 10).toString("base64");

/** @param {number} value 固定四字节整数。 */
function int32(value) {
  const bytes = Buffer.alloc(4);
  bytes.writeInt32BE(value);
  return bytes;
}

/** @param {string} type 单字节类型。 @param {Buffer | string} data 合成载荷。 */
function frame(type, data) {
  const body = Buffer.from(data);
  return Buffer.concat([Buffer.from(type), int32(body.length + 4), body]);
}

/** @param {number} code 固定认证码。 @param {string | Buffer} [data] 合成认证数据。 */
function auth(code, data = "") {
  return frame("R", Buffer.concat([int32(code), Buffer.from(data)]));
}

/** @param {string} mechanism 合成机制名。 @param {string} data 合成初始响应。 */
function initial(mechanism, data) {
  return frame(
    "p",
    Buffer.concat([
      Buffer.from(mechanism + "\0"),
      int32(Buffer.byteLength(data)),
      Buffer.from(data),
    ]),
  );
}

const offer = auth(10, "SCRAM-SHA-256\0\0");
const first = initial("SCRAM-SHA-256", "n,,n=*,r=" + nonce);
const challenge = auth(11, "r=" + extended + ",s=" + salt + ",i=4096");
const proof = frame("p", "c=biws,r=" + extended + ",p=" + syntheticProof);
const signature = auth(12, "v=" + syntheticSignature);
const ok = auth(0);
const parameter = frame("S", "client_encoding\0UTF8\0");
const key = frame("K", Buffer.concat([int32(42), int32(1)]));
const ready = frame("Z", "I");
const finalBatch = Buffer.concat([signature, ok, parameter, key, ready]);
/** @typedef {ReturnType<typeof createGatewayTrustNativeScramGate>} Gate 本次独立门禁。 */
/** @param {Gate} gate 本次独立门禁。 */
function untilProof(gate) {
  gate.accept("server", offer);
  gate.accept("client", first);
  gate.accept("server", challenge);
  gate.accept("client", proof);
}

void test("合成正常认证与粘包只返回候选帧证据，不宣称实际签名或认证", () => {
  const gate = createGatewayTrustNativeScramGate();
  untilProof(gate);
  assert.deepEqual(gate.accept("server", finalBatch), [signature, ok, parameter, key, ready]);
  const result = gate.finish();
  assert.equal(result.fixedMechanismMatched, true);
  assert.equal(result.orderedFramesMatched, true);
  assert.equal(result.idleStartupFrameMatched, true);
  for (const field of [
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
  ])
    assert.equal(Object.getOwnPropertyDescriptor(result, field)?.value, false);
  assert.ok(Object.isFrozen(result));
  assertClosed(gate);
});

/** @param {Gate} gate 已结束的门禁。 */
function assertClosed(gate) {
  assert.throws(() => gate.accept("server", offer), denied);
  assert.throws(() => gate.finish(), denied);
}

void test("每个单字节拆包均只在完整帧时返回独立副本", () => {
  const gate = createGatewayTrustNativeScramGate();
  /** @type {["server" | "client", Buffer][]} 合成完整帧顺序。 */
  const steps = [
    ["server", offer],
    ["client", first],
    ["server", challenge],
    ["client", proof],
    ["server", signature],
    ["server", ok],
    ["server", parameter],
    ["server", key],
    ["server", ready],
  ];
  for (const [direction, bytes] of steps) {
    for (let i = 0; i < bytes.length; i++) {
      const chunk = Buffer.from(bytes.subarray(i, i + 1));
      const output = gate.accept(direction, chunk);
      chunk.fill(0);
      assert.deepEqual(output, i === bytes.length - 1 ? [bytes] : []);
    }
  }
  assert.equal(gate.finish().orderedFramesMatched, true);
});

void test("认证前拒绝明文、MD5、直接成功及其他认证机制", () => {
  for (const bytes of [
    auth(3),
    auth(5, Buffer.alloc(4)),
    auth(0),
    auth(7),
    auth(9),
    auth(10, "PLAIN\0\0"),
    auth(10, "SCRAM-SHA-256-PLUS\0\0"),
    auth(10, "SCRAM-SHA-256\0PLAIN\0\0"),
    auth(10, "SCRAM-SHA-256\0"),
  ]) {
    const gate = createGatewayTrustNativeScramGate();
    assert.throws(() => gate.accept("server", bytes), denied);
    assertClosed(gate);
  }
});

void test("认证初始响应必须固定机制、GS2、用户名及规范随机数形状", () => {
  for (const bytes of [
    initial("PLAIN", "合成文本"),
    initial("SCRAM-SHA-256", "y,,n=*,r=" + nonce),
    initial("SCRAM-SHA-256", "n,,n=other,r=" + nonce),
    initial("SCRAM-SHA-256", "n,,n=*,r=short"),
    frame("p", "合成文本"),
    Buffer.concat([first.subarray(0, -1), Buffer.from([255])]),
  ]) {
    const gate = createGatewayTrustNativeScramGate();
    gate.accept("server", offer);
    assert.throws(() => gate.accept("client", bytes), denied);
    assertClosed(gate);
  }
});

void test("挑战拒绝错误或未扩展随机数、重复属性、非法盐及迭代预算", () => {
  for (const text of [
    "r=wrong,s=" + salt + ",i=4096",
    "r=" + nonce + ",s=" + salt + ",i=4096",
    "r=" + extended + ",s=invalid!,i=4096",
    "r=" + extended + ",s=" + salt + ",i=4095",
    "r=" + extended + ",s=" + salt + ",i=100001",
    "r=" + extended + ",s=" + salt + ",i=4096,i=4096",
    "r=" + extended + ",s=" + salt + ",i=04096",
  ]) {
    const gate = createGatewayTrustNativeScramGate();
    gate.accept("server", offer);
    gate.accept("client", first);
    assert.throws(() => gate.accept("server", auth(11, text)), denied);
  }
});

void test("客户端最终帧拒绝绑定、随机数、证明长度和额外字段变化", () => {
  for (const text of [
    "c=eSws,r=" + extended + ",p=" + syntheticProof,
    "c=biws,r=wrong,p=" + syntheticProof,
    "c=biws,r=" + extended + ",p=AAAA",
    "c=biws,r=" + extended + ",p=" + syntheticProof + ",x=1",
  ]) {
    const gate = createGatewayTrustNativeScramGate();
    gate.accept("server", offer);
    gate.accept("client", first);
    gate.accept("server", challenge);
    assert.throws(() => gate.accept("client", frame("p", text)), denied);
  }
});

void test("拒绝未见服务端签名帧、失败签名、越序和重复认证帧", () => {
  for (const bytes of [
    ok,
    auth(12, "e=合成错误"),
    auth(12, "v=AAAA"),
    Buffer.concat([signature, signature]),
    Buffer.concat([signature, auth(3)]),
    Buffer.concat([signature, ok, ok]),
  ]) {
    const gate = createGatewayTrustNativeScramGate();
    untilProof(gate);
    assert.throws(() => gate.accept("server", bytes), denied);
    assertClosed(gate);
  }
});

void test("禁止越序方向及含不允许后缀的整批输出", () => {
  for (const suffix of [Buffer.from([82]), auth(11, "合成挑战"), offer]) {
    const gate = createGatewayTrustNativeScramGate();
    assert.throws(() => gate.accept("server", Buffer.concat([offer, suffix])), denied);
    assertClosed(gate);
  }
  const gate = createGatewayTrustNativeScramGate();
  assert.deepEqual(gate.accept("server", offer.subarray(0, 3)), []);
  assert.throws(() => gate.accept("client", first), denied);
  assertClosed(gate);
});

void test("拒绝缺少后端密钥、重复参数、错误启动状态及完成后尾随帧", () => {
  for (const tail of [
    ready,
    Buffer.concat([parameter, parameter, key, ready]),
    Buffer.concat([frame("S", "a\0b\0c\0"), key, ready]),
    Buffer.concat([key, key, ready]),
    Buffer.concat([key, frame("Z", "T")]),
    Buffer.concat([key, ready, Buffer.from([82])]),
    Buffer.concat([key, ready, auth(3)]),
    frame("K", Buffer.alloc(9)),
  ]) {
    const gate = createGatewayTrustNativeScramGate();
    untilProof(gate);
    assert.throws(() => gate.accept("server", Buffer.concat([signature, ok, tail])), denied);
    assertClosed(gate);
  }
});

void test("拒绝负长度、短长度、超限帧、非 Buffer 及共享内存", () => {
  for (const bytes of [
    Buffer.concat([Buffer.from("R"), int32(-1)]),
    Buffer.concat([Buffer.from("R"), int32(3)]),
    Buffer.concat([Buffer.from("R"), int32(8192)]),
    Buffer.alloc(65537),
    Buffer.alloc(0),
    new Uint8Array(offer),
    Buffer.from(new SharedArrayBuffer(8)),
    "合成文本",
  ]) {
    const gate = createGatewayTrustNativeScramGate();
    assert.throws(() => gate.accept("server", bytes), denied);
    assertClosed(gate);
  }
});

void test("累计字节预算拒绝多帧扩大而不是只限制单帧", () => {
  const gate = createGatewayTrustNativeScramGate();
  untilProof(gate);
  gate.accept("server", Buffer.concat([signature, ok]));
  for (let i = 0; i < 8; i++)
    gate.accept("server", frame("S", "p" + i + "\0" + "a".repeat(8000) + "\0"));
  assert.throws(
    () => gate.accept("server", frame("S", "overflow\0" + "b".repeat(2000) + "\0")),
    denied,
  );
  assertClosed(gate);
});

void test("截断、EOF、显式中止及超时均永久拒绝", () => {
  const gate = createGatewayTrustNativeScramGate();
  untilProof(gate);
  gate.accept("server", finalBatch.subarray(0, -1));
  assert.throws(() => gate.finish(), denied);
  assertClosed(gate);
  const aborted = createGatewayTrustNativeScramGate();
  assert.throws(() => aborted.abort(), denied);
  assertClosed(aborted);
  const expired = createGatewayTrustNativeScramGate(5);
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20);
  assert.throws(() => expired.accept("server", offer), denied);
  assertClosed(expired);
  for (const value of [0, 15001, 1.5, Infinity])
    assert.throws(() => createGatewayTrustNativeScramGate(value), denied);
});

void test("完成或运行期间拒绝未声明的输入方向", () => {
  for (const value of [undefined, null, "other"]) {
    const gate = createGatewayTrustNativeScramGate();
    untilProof(gate);
    gate.accept("server", finalBatch);
    assert.throws(
      () =>
        gate.accept(
          /** @type {"server" | "client"} 故意非法方向。 */ (/** @type {unknown} */ (value)),
          Buffer.from([82]),
        ),
      denied,
    );
    assertClosed(gate);
  }
});

void test("固定初始响应内层长度及启动参数数量分别受限", () => {
  const invalid = Buffer.from(first);
  invalid.writeInt32BE(-1, 5 + Buffer.byteLength("SCRAM-SHA-256\0"));
  const gate = createGatewayTrustNativeScramGate();
  gate.accept("server", offer);
  assert.throws(() => gate.accept("client", invalid), denied);
  const startup = createGatewayTrustNativeScramGate();
  untilProof(startup);
  startup.accept("server", Buffer.concat([signature, ok]));
  for (let i = 0; i < 128; i++) startup.accept("server", frame("S", "p" + i + "\0v\0"));
  assert.throws(() => startup.accept("server", frame("S", "extra\0v\0")), denied);
});
