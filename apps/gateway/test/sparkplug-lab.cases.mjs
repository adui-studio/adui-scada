import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { test } from "node:test";
import {
  SparkplugLabFrameGate,
  SPARKPLUG_LAB_TOPICS as topics,
} from "../src/drivers/sparkplug-lab/sparkplug-lab-frame.ts";
import { createSparkplugLabGatewayDriver } from "../src/drivers/sparkplug-lab/sparkplug-lab-driver.ts";

/** 独立 Python Protobuf 描述符生成的固定字节金样，不调用待测编码器。 */
const vectors = Object.freeze({
  node: "0880d095ffbc3112140a05626453657110011880d095ffbc312008580712230a144e6f646520436f6e74726f6c2f5265626972746810021880d095ffbc31200b70001800",
  birth: "0881d095ffbc3112170a054c6576656c10031881d095ffbc312009650000a8411801",
  data: "0882d095ffbc31120e10031882d095ffbc31650000b0411802",
  deviceDeath: "0883d095ffbc311803",
  badBdSeq:
    "0880d095ffbc3112150a05626453657110011880d095ffbc31200858800212230a144e6f646520436f6e74726f6c2f5265626972746810021880d095ffbc31200b70001800",
  badBirthAlias:
    "0880d095ffbc3112140a05626453657110011880d095ffbc312008580712230a144e6f646520436f6e74726f6c2f5265626972746810011880d095ffbc31200b70001800",
  badRebirth:
    "0880d095ffbc3112140a05626453657110011880d095ffbc312008580712230a144e6f646520436f6e74726f6c2f5265626972746810021880d095ffbc31200b70011800",
  missingBdSeq:
    "0880d095ffbc3112230a144e6f646520436f6e74726f6c2f5265626972746810021880d095ffbc31200b70001800",
  wrongBirthType:
    "0880d095ffbc3112140a05626453657110011880d095ffbc312007580712230a144e6f646520436f6e74726f6c2f5265626972746810021880d095ffbc31200b70001800",
  nodeDeath: "120b0a05626453657120085807",
  oldDeath: "120b0a05626453657120085806",
  alias: "0882d095ffbc31120e10041882d095ffbc31650000b0411802",
  metricTime: "0882d095ffbc31120e10031881d095ffbc31650000b0411802",
  nan: "0882d095ffbc31120e10031882d095ffbc31650000c07f1802",
  range: "0882d095ffbc31120e10031882d095ffbc31650000ca421802",
  name: "0882d095ffbc3112150a054c6576656c10031882d095ffbc31650000b0411802",
  historical: "0882d095ffbc31121010031882d095ffbc312801650000b0411802",
  null: "0882d095ffbc31121010031882d095ffbc313801650000b0411802",
  type: "0882d095ffbc31121010031882d095ffbc31200b650000b0411802",
  oneof: "0882d095ffbc31121010031882d095ffbc315801650000b0411802",
});
const packet = (name) => Buffer.from(vectors[name], "hex");
const expected = (value, quality = "GOOD") => [
  { tagId: "lab.sparkplug.level", value, quality, sourceTimestamp: null },
];

function born() {
  const gate = new SparkplugLabFrameGate();
  assert.equal(gate.accept(topics.NBIRTH, packet("node"), 0, false), null);
  assert.deepEqual(gate.accept(topics.DBIRTH, packet("birth"), 0, false), expected(21));
  return gate;
}

void test("Sparkplug B 独立金样验证节点出生、设备出生及别名增量", () => {
  const gate = born();
  const samples = gate.accept(topics.DDATA, packet("data"), 0, false);
  assert.deepEqual(samples, expected(22));
  assert.ok(Object.isFrozen(samples));
  assert.ok(Object.isFrozen(samples[0]));
  assert.throws(() => gate.accept(topics.DDATA, packet("data"), 0, false), /报文无效/u);
  assert.throws(() => gate.accept(topics.NBIRTH, packet("node"), 0, false), /会话已关闭/u);
});

for (const name of [
  "alias",
  "metricTime",
  "nan",
  "range",
  "name",
  "historical",
  "null",
  "type",
  "oneof",
]) {
  void test(`Sparkplug B 拒绝独立异常金样：${name}`, () => {
    const gate = born();
    assert.throws(() => gate.accept(topics.DDATA, packet(name), 0, false), /报文无效/u);
    assert.throws(() => gate.accept(topics.DDATA, packet("data"), 0, false), /会话已关闭/u);
  });
}

void test("Sparkplug B 拒绝未出生、重复出生及设备先于节点", () => {
  for (const topic of [topics.DBIRTH, topics.DDATA]) {
    const gate = new SparkplugLabFrameGate();
    assert.throws(
      () => gate.accept(topic, packet(topic === topics.DBIRTH ? "birth" : "data"), 0, false),
      /报文无效/u,
    );
  }
  const gate = new SparkplugLabFrameGate();
  gate.accept(topics.NBIRTH, packet("node"), 0, false);
  assert.throws(() => gate.accept(topics.NBIRTH, packet("node"), 0, false), /报文无效/u);
  assert.throws(() => born().accept(topics.DBIRTH, packet("birth"), 0, false), /报文无效/u);
});

void test("Sparkplug B 节点出生必须声明正确 bdSeq 和禁止控制的重生标志", () => {
  for (const name of [
    "badBdSeq",
    "badBirthAlias",
    "badRebirth",
    "missingBdSeq",
    "wrongBirthType",
  ]) {
    const gate = new SparkplugLabFrameGate();
    assert.throws(() => gate.accept(topics.NBIRTH, packet(name), 0, false), /报文无效/u);
    assert.throws(() => gate.accept(topics.NBIRTH, packet("node"), 0, false), /会话已关闭/u);
  }
});

void test("Sparkplug B 拒绝错误主题、保留消息和错误 QoS", () => {
  for (const [topic, qos, retain] of [
    ["spBv1.0/ADuiLab/DCMD/Node/Device", 0, false],
    ["spBv1.0/Other/DDATA/Node/Device", 0, false],
    [topics.DDATA, 1, false],
    [topics.DDATA, 0, true],
  ]) {
    assert.throws(() => born().accept(topic, packet("data"), qos, retain), /报文无效/u);
  }
});

void test("Sparkplug B 拒绝截断、重复字段、非法 varint、未知字段和超长输入", () => {
  const normal = packet("data");
  for (const bytes of [
    normal.subarray(0, -1),
    Buffer.concat([normal, Buffer.from([0x18, 2])]),
    Buffer.concat([normal, Buffer.from([0x20, 1])]),
    Buffer.concat([normal.subarray(0, -1), Buffer.from([0x82, 0])]),
    Buffer.from([8, 255, 255, 255, 255, 255, 255, 255, 255, 1]),
    Buffer.alloc(513),
  ]) {
    assert.throws(() => born().accept(topics.DDATA, bytes, 0, false), /报文无效/u);
  }
});

void test("Sparkplug B 旧 bdSeq 死亡不刷新水位，匹配死亡输出 BAD 并关闭", () => {
  const gate = born();
  assert.equal(gate.accept(topics.NDEATH, packet("oldDeath"), 1, false), null);
  assert.deepEqual(gate.accept(topics.DDATA, packet("data"), 0, false), expected(22));
  assert.deepEqual(
    gate.accept(topics.NDEATH, packet("nodeDeath"), 1, false),
    expected(null, "BAD"),
  );
  assert.throws(() => gate.accept(topics.DDATA, packet("data"), 0, false), /会话已关闭/u);
});

void test("Sparkplug B 设备死亡须连续序号且不可复活", () => {
  const gate = born();
  assert.deepEqual(gate.accept(topics.DDATA, packet("data"), 0, false), expected(22));
  assert.deepEqual(
    gate.accept(topics.DDEATH, packet("deviceDeath"), 0, false),
    expected(null, "BAD"),
  );
  assert.throws(() => gate.accept(topics.DBIRTH, packet("birth"), 0, false), /会话已关闭/u);
  assert.throws(() => born().accept(topics.DDEATH, packet("deviceDeath"), 0, false), /报文无效/u);
});

/** 独立测试构造器：用 BigInt 生成连续时间和跨回卷序号，不调用驱动编码器。 */
function encoded(value) {
  const out = [];
  let rest = BigInt(value);
  do {
    const byte = Number(rest & 127n);
    rest >>= 7n;
    out.push(byte | (rest === 0n ? 0 : 128));
  } while (rest !== 0n);
  return Buffer.from(out);
}

function dataAt(index) {
  const time = encoded(1700000000000 + index);
  const metric = Buffer.concat([Buffer.from([16, 3, 24]), time, Buffer.from("650000b041", "hex")]);
  return Buffer.concat([
    Buffer.from([8]),
    time,
    Buffer.from([18, metric.length]),
    metric,
    Buffer.from([24]),
    encoded(index % 256),
  ]);
}

void test("Sparkplug B 跨 255 回卷保持连续且拒绝旧时间重放", () => {
  const gate = born();
  for (let index = 2; index <= 256; index += 1) {
    assert.deepEqual(gate.accept(topics.DDATA, dataAt(index), 0, false), expected(22));
  }
  assert.throws(() => gate.accept(topics.DDATA, dataAt(1), 0, false), /报文无效/u);
});

void test("Sparkplug B 固定会话消息预算包含过期死亡通知", () => {
  const gate = born();
  for (let index = 0; index < 510; index += 1) {
    assert.equal(gate.accept(topics.NDEATH, packet("oldDeath"), 1, false), null);
  }
  assert.throws(() => gate.accept(topics.DDATA, packet("data"), 0, false), /消息预算耗尽/u);
});

void test("Sparkplug B 离线驱动读取完整快照、连续增量及采样上限", async () => {
  const driver = createSparkplugLabGatewayDriver("offline");
  const signal = new AbortController().signal;
  try {
    await driver.connect(signal);
    for (let index = 1; index <= 64; index += 1) {
      assert.deepEqual(await driver.read(signal), expected(20 + index));
    }
    await assert.rejects(() => driver.read(signal), /采样次数耗尽/u);
    await assert.rejects(() => driver.read(signal), /读取状态无效/u);
  } finally {
    await driver.close();
  }
});

for (const action of ["abort", "close"]) {
  void test(`Sparkplug B 离线在途撤销和并发拒绝：${action}`, async () => {
    const driver = createSparkplugLabGatewayDriver("offline");
    const controller = new AbortController();
    try {
      await driver.connect(controller.signal);
      const pending = assert.rejects(driver.read(controller.signal), /读取已取消/u);
      const concurrent = assert.rejects(() => driver.read(controller.signal), /读取状态无效/u);
      if (action === "abort") controller.abort();
      else await driver.close();
      await concurrent;
      await pending;
      await assert.rejects(() => driver.connect(new AbortController().signal), /连接状态无效/u);
    } finally {
      await driver.close();
    }
  });
}

void test("Sparkplug B 仅允许离线 profile，独立实例不共享水位", async () => {
  assert.throws(() => createSparkplugLabGatewayDriver("local"), /配置无效/u);
  assert.throws(() => createSparkplugLabGatewayDriver({ host: "127.0.0.1" }), /配置无效/u);
  const first = createSparkplugLabGatewayDriver("offline");
  const second = createSparkplugLabGatewayDriver("offline");
  const signal = new AbortController().signal;
  try {
    await first.connect(signal);
    await second.connect(signal);
    assert.deepEqual(await first.read(signal), expected(21));
    assert.deepEqual(await first.read(signal), expected(22));
    assert.deepEqual(await second.read(signal), expected(21));
  } finally {
    await Promise.all([first.close(), second.close()]);
  }
});
