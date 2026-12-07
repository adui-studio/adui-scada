import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { test } from "node:test";
import {
  createRtuLabRequest,
  readRtuLabResponse,
  respondRtuLabRequest,
} from "../src/drivers/peripheral-lab/modbus-rtu-wire.ts";
import { createSnmpV3LabWire } from "../src/drivers/peripheral-lab/snmpv3-wire.ts";
import { createPeripheralLabGatewayDriver } from "../src/drivers/peripheral-lab/peripheral-lab-driver.ts";

/** CRC 金样由独立正向位序计算生成，SNMP 金样由 Python HMAC 和 AES-CFB 生成。 */
const vectors = Object.freeze({
  request:
    "308185020103300d0201010202040004010702010304453043040980007ed9054144756902010102010a040c616475692d6f66666c696e650418056814730aaa37323649e682d2923b22147a0840efe73ed504080001020304050609042a34924ad5beeba7d4943bbb9a4975232db89b3cd4ac84589de43a47729e5a6c0d17d449c844db51e3da81",
  response:
    "308187020103300d0201010202040004010302010304453043040980007ed9054144756902010102010a040c616475692d6f66666c696e6504182fa652e05d904df31bb6f849f7074b0b8fe23d2a59b04ff10408000102030405060a042c096929f6cfa4f80f3b46538a360560a924ff2889c9673a1447aa12f30d924e1ead78d302d26f4465fb533dca",
  oid: "308187020103300d0201010202040004010302010304453043040980007ed9054144756902010102010a040c616475692d6f66666c696e6504181796e938059206096b5a5f110949851e12c1a2234d1758580408000102030405060a042c096929f6cfa4f80f3b46538a360560a924ff2889c9673a1447aa12f30d924e1ead78d302d26f4365fb533dca",
  pdu: "308187020103300d0201010202040004010302010304453043040980007ed9054144756902010102010a040c616475692d6f66666c696e650418a86d6b8e2f455e52abddf4c081ef3f19b2187ab2a6432db30408000102030405060a042c096929f6cfa4f80f3b46538a360560a86ef0eae1a05f94ac64438c76500b0ecd49a3ea171f81a9e55fb1988e",
  id: "308187020103300d0201010202040004010302010304453043040980007ed9054144756902010102010a040c616475692d6f66666c696e6504185c37e9b4eb06a47083e06a6f6217a67e9507b09ee3197a0e0408000102030405060a042c096929f6cfa4f80f3b46538a360560a924ff288ac9673a1447aa12f30d924e1ec3668706a9b514f6392eedde",
  time: "308187020103300d0201010202040004010302010304453043040980007ed9054144756902010102010b040c616475692d6f66666c696e6504184de2687925379d71f60c68a91e80a8b837cf796aed51d5ea0408000102030405060a042c55d6d94cbfac4e7d08ad3db9521d007d34e08127710575a982f618878f1a59319ac22ad215d96f1feb8970e0",
  engine:
    "308187020103300d0201010202040004010302010304453043040980007ed9054144757802010102010a040c616475692d6f66666c696e6504183e950fb388d1fd631b80d0dbceca67c7ad72e0288bec16280408000102030405060a042c096929f6cfa4f80f3b46538a360560a924ff2889c9673a1447aa12f30d924e1ead78d302d26f4465fb533dca",
  flags:
    "308187020103300d0201010202040004010102010304453043040980007ed9054144756902010102010a040c616475692d6f66666c696e650418e1849465b223bcaabe6fd2d8742ad18b21869ee9c09be3b90408000102030405060a042c096929f6cfa4f80f3b46538a360560a924ff2889c9673a1447aa12f30d924e1ead78d302d26f4465fb533dca",
  value:
    "308187020103300d0201010202040004010302010304453043040980007ed9054144756902010102010a040c616475692d6f66666c696e650418363fcff5eaddad4db907bf776ea06b9d81d631a8711066a30408000102030405060a042c096929f6cfa4f80f3b46538a360560a924ff2889c9673a1447aa12f30d924e1ead78d302d26f4465fb531abf",
  status:
    "308187020103300d0201010202040004010302010304453043040980007ed9054144756902010102010a040c616475692d6f66666c696e650418caf183fe36b52e818a0c64b31695448032b024359f4ddfb00408000102030405060a042c096929f6cfa4f80f3b46538a360560a924ff2889c9673b1447aa12f30d924e1efa2249517914b0d526c9b999",
});

/** 公开测试向量，不是生产凭据。 */
function knownSession() {
  return createSnmpV3LabWire(
    Buffer.from(Array.from({ length: 32 }, (_, index) => index)),
    Buffer.from(Array.from({ length: 16 }, (_, index) => index + 32)),
    Buffer.from("01020304050607", "hex"),
  );
}

void test("Modbus RTU 固定 FC04 请求与独立 CRC 金样一致", () => {
  assert.equal(createRtuLabRequest().toString("hex"), "01040000000131ca");
  const reply = respondRtuLabRequest(createRtuLabRequest(), 250);
  assert.equal(reply.toString("hex"), "01040200fa3973");
  assert.equal(readRtuLabResponse(reply), 25);
});

for (const { name, hex, expected } of [
  { name: "CRC", hex: "01040200fa3972", expected: /CRC 无效/u },
  { name: "站号", hex: "02040200fa7d73", expected: /站号或功能/u },
  { name: "功能码", hex: "01030200fa3807", expected: /站号或功能/u },
  { name: "字节数量", hex: "01040300fa68b3", expected: /站号或功能/u },
  { name: "量程", hex: "01040203e9784e", expected: /超出量程/u },
  { name: "异常响应", hex: "018402c2c1", expected: /长度无效/u },
  { name: "截断", hex: "01040200fa39", expected: /长度无效/u },
  { name: "追加字节", hex: "01040200fa397300", expected: /长度无效/u },
]) {
  void test(`Modbus RTU 拒绝错误${name}`, () => {
    assert.throws(() => readRtuLabResponse(Buffer.from(hex, "hex")), expected);
  });
}

void test("Modbus RTU 模拟器拒绝任意功能、广播和非法数值", () => {
  const write = createRtuLabRequest();
  write[1] = 6;
  const broadcast = createRtuLabRequest();
  broadcast[0] = 0;
  for (const request of [
    write,
    broadcast,
    Buffer.concat([createRtuLabRequest(), Buffer.from([0])]),
  ]) {
    assert.throws(() => respondRtuLabRequest(request, 250), /固定读取请求无效/u);
  }
  for (const value of [-1, 1001, 0.5, Number.NaN]) {
    assert.throws(() => respondRtuLabRequest(createRtuLabRequest(), value), /超出量程/u);
  }
});

void test("SNMPv3 authPriv 请求和响应与独立密码学金样逐字一致", () => {
  const session = knownSession();
  try {
    const request = session.request();
    assert.equal(request.toString("hex"), vectors.request);
    const response = session.respond(request, 10100);
    assert.equal(response.toString("hex"), vectors.response);
    assert.equal(session.read(response), 101);
  } finally {
    session.close();
  }
});

for (const { name, expected } of [
  { name: "oid", expected: /响应 PDU 或 OID/u },
  { name: "pdu", expected: /响应 PDU 或 OID/u },
  { name: "id", expected: /响应 PDU 或 OID/u },
  { name: "status", expected: /响应 PDU 或 OID/u },
  { name: "time", expected: /身份或安全头/u },
  { name: "engine", expected: /身份或安全头/u },
  { name: "flags", expected: /身份或安全头/u },
  { name: "value", expected: /TimeTicks 量程/u },
]) {
  void test(`SNMPv3 拒绝已签名但语义无效的报文：${name}`, () => {
    const session = knownSession();
    try {
      session.respond(session.request(), 10100);
      assert.throws(() => session.read(Buffer.from(vectors[name], "hex")), expected);
      assert.throws(() => session.request(), /会话状态无效/u);
    } finally {
      session.close();
    }
  });
}

void test("SNMPv3 拒绝密文篡改和错误认证字段", () => {
  // 固定金样的认证字段从 58 开始，最后一字节属于密文。
  for (const index of [58, -1]) {
    const session = knownSession();
    try {
      const response = session.respond(session.request(), 10100);
      response[index < 0 ? response.length - 1 : index] ^= 1;
      assert.throws(() => session.read(response), /认证失败/u);
    } finally {
      session.close();
    }
  }
});

void test("SNMPv3 拒绝截断、超长和旧会话报文", () => {
  for (const kind of ["short", "long", "replay"]) {
    const session = knownSession();
    try {
      const response = session.respond(session.request(), 10100);
      if (kind === "short") {
        assert.throws(() => session.read(response.subarray(0, -1)), /长度无效/u);
      } else if (kind === "long") {
        assert.throws(() => session.read(Buffer.concat([response, Buffer.from([0])])), /长度无效/u);
      } else {
        assert.equal(session.read(response), 101);
        session.respond(session.request(), 10200);
        assert.throws(() => session.read(response), /身份或安全头/u);
      }
    } finally {
      session.close();
    }
  }
});

void test("SNMPv3 独立随机会话不得接受其他会话密文", () => {
  const first = createSnmpV3LabWire();
  const second = createSnmpV3LabWire();
  try {
    const response = first.respond(first.request(), 10100);
    const other = second.respond(second.request(), 10100);
    assert.notDeepEqual(response, other);
    assert.throws(() => second.read(response), /身份或安全头|认证失败/u);
    assert.equal(first.read(response), 101);
  } finally {
    first.close();
    second.close();
  }
});

void test("SNMPv3 拒绝错误请求和不完整的固定测试密钥", () => {
  assert.throws(() => createSnmpV3LabWire(Buffer.alloc(1)), /长度无效/u);
  const session = knownSession();
  try {
    const request = session.request();
    request[request.length - 1] ^= 1;
    assert.throws(() => session.respond(request, 10100), /认证失败/u);
    assert.throws(() => session.request(), /会话状态无效/u);
  } finally {
    session.close();
  }
});

void test("SNMPv3 串行会话盐与序号不复用且达到上限即关闭", () => {
  const session = knownSession();
  try {
    const seen = new Set();
    for (let index = 1; index <= 64; index += 1) {
      const request = session.request();
      const response = session.respond(request, 10000 + index * 100);
      // 固定金样的消息标识与八字节盐字段位置。
      assert.equal(request[10], index);
      assert.equal(response[10], index);
      seen.add(request.subarray(84, 92).toString("hex"));
      seen.add(response.subarray(84, 92).toString("hex"));
      assert.equal(session.read(response), 100 + index);
    }
    assert.equal(seen.size, 128);
    assert.throws(() => session.request(), /序号耗尽/u);
    assert.throws(() => session.request(), /会话状态无效/u);
  } finally {
    session.close();
  }
});

for (const protocol of ["modbus-rtu", "snmpv3"]) {
  void test(`${protocol} 离线只读采样与关闭生命周期`, async () => {
    const driver = createPeripheralLabGatewayDriver(protocol, "offline");
    const signal = new AbortController().signal;
    const tagId = protocol === "modbus-rtu" ? "lab.modbus-rtu.level" : "lab.snmpv3.uptime";
    const values = protocol === "modbus-rtu" ? [21, 22] : [101, 102];
    try {
      await driver.connect(signal);
      for (const value of values) {
        const samples = await driver.read(signal);
        assert.deepEqual(samples, [{ tagId, value, quality: "GOOD", sourceTimestamp: null }]);
        assert.ok(Object.isFrozen(samples));
        assert.ok(Object.isFrozen(samples[0]));
      }
    } finally {
      await driver.close();
    }
    await driver.close();
    await assert.rejects(() => driver.read(signal), /读取状态无效/u);
    await assert.rejects(() => driver.connect(signal), /连接状态无效/u);
  });

  void test(`${protocol} 并发拒绝及取消不得交付迟到样本`, async () => {
    const driver = createPeripheralLabGatewayDriver(protocol, "offline");
    const controller = new AbortController();
    try {
      await driver.connect(controller.signal);
      const pending = driver.read(controller.signal);
      const rejected = assert.rejects(pending, /读取已取消/u);
      const concurrent = assert.rejects(() => driver.read(controller.signal), /读取状态无效/u);
      controller.abort();
      await concurrent;
      await rejected;
      await assert.rejects(() => driver.read(new AbortController().signal), /读取状态无效/u);
    } finally {
      await driver.close();
    }
  });

  void test(`${protocol} 主动关闭在途读取并拒绝复活`, async () => {
    const driver = createPeripheralLabGatewayDriver(protocol, "offline");
    const signal = new AbortController().signal;
    await driver.connect(signal);
    const rejected = assert.rejects(driver.read(signal), /读取已取消/u);
    await driver.close();
    await rejected;
    await assert.rejects(() => driver.connect(signal), /连接状态无效/u);
  });

  void test(`${protocol} 固定离线会话采样上限和任意配置拒绝`, async () => {
    assert.throws(() => createPeripheralLabGatewayDriver(protocol, "local"), /配置无效/u);
    assert.throws(
      () => createPeripheralLabGatewayDriver(protocol, { host: "127.0.0.1" }),
      /配置无效/u,
    );
    const driver = createPeripheralLabGatewayDriver(protocol, "offline");
    const signal = new AbortController().signal;
    try {
      await driver.connect(signal);
      for (let index = 0; index < 64; index += 1) {
        const samples = await driver.read(signal);
        assert.equal(samples.length, 1);
      }
      await assert.rejects(() => driver.read(signal), /采样次数耗尽/u);
      await assert.rejects(() => driver.read(signal), /读取状态无效/u);
    } finally {
      await driver.close();
    }
  });
}
