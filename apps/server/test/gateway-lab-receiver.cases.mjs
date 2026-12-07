import assert from "node:assert/strict";
import { test } from "node:test";
import {
  LOCAL_GATEWAY_SCOPE as scope,
  LocalGatewayReceiver,
  LOCAL_GATEWAY_MAX_AGE_MS,
} from "../src/gateway-lab/local-gateway-receiver.ts";
import { runGatewayReceiverLab } from "../scripts/lab-gateway-receiver.mjs";
import { MAX_GATEWAY_BATCH_BYTES } from "@adui/scada-core";

const at = Date.parse("2026-12-02T00:00:00.000Z");
const id = (n) => `simulation-00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const level = (value = 42) => ({
  tagId: "lab.gateway.level",
  value,
  quality: "GOOD",
  sourceTimestamp: null,
});
const samples = (value = 42) => [
  level(value),
  { tagId: "lab.gateway.running", value: true, quality: "GOOD", sourceTimestamp: null },
  { tagId: "lab.gateway.status", value: "模拟运行", quality: "GOOD", sourceTimestamp: null },
  { tagId: "lab.gateway.unknown", value: null, quality: "BAD", sourceTimestamp: null },
];
function frame(session = 1, sequence = 1, kind = "snapshot", values = samples()) {
  return {
    mode: "SIMULATION",
    batch: {
      contractVersion: 1,
      sessionId: id(session),
      batchSequence: sequence,
      kind,
      samples: values,
    },
  };
}
function line(record) {
  return Buffer.from(JSON.stringify(record) + "\n", "utf8");
}
function setup() {
  let now = at;
  const receiver = new LocalGatewayReceiver(() => now);
  const channel = receiver.open(scope);
  return {
    receiver,
    channel,
    time: (value) => {
      now = value;
    },
    snapshot: () => receiver.snapshot(scope),
  };
}
function byTag(event, tagId = "lab.gateway.level") {
  return event.change.values.find((value) => value.tagId === tagId);
}

void test("完整快照和连续增量通过真实字节分帧，平台独立生成序列及时间", () => {
  const { receiver, channel, time, snapshot } = setup();
  const events = [];
  const unsubscribe = receiver.subscribe(scope, (event) => events.push(event));
  const first = line(frame());
  const chinese = first.indexOf(Buffer.from("模拟运行"));
  assert.ok(chinese > 0);
  assert.equal(channel.push(first.subarray(0, chinese + 1)), true);
  assert.deepEqual(snapshot().change.values, []);
  assert.equal(channel.push(first.subarray(chinese + 1)), true);
  time(at + 1000);
  assert.equal(
    channel.push(
      Buffer.concat([
        line(frame(1, 2, "delta", [level(43)])),
        line(frame(1, 3, "delta", [level(44)])),
      ]),
    ),
    true,
  );
  assert.deepEqual(
    events.map((event) => event.change.kind),
    ["snapshot", "snapshot", "delta", "delta"],
  );
  const current = snapshot();
  assert.equal(current.mode, "SIMULATION");
  assert.equal(current.machineIdentityAuthenticated, false);
  assert.equal(byTag(current).sequence, 3);
  assert.equal(byTag(current).value, 44);
  assert.equal(byTag(current).serverTimestamp, new Date(at + 1000).toISOString());
  assert.equal(byTag(current).sourceTimestamp, null);
  assert.equal(current.lastSampleAt["lab.gateway.level"], new Date(at + 1000).toISOString());
  assert.equal(byTag(current, "lab.gateway.running").sequence, 1);
  unsubscribe();
  receiver.onModuleDestroy();
});

void test("错误租户、工程或映射版本均拒绝且不影响现有管道", () => {
  const { receiver, channel, snapshot } = setup();
  for (const bad of [
    { ...scope, tenantId: "other" },
    { ...scope, projectId: "other" },
    { ...scope, mappingVersion: 2 },
  ]) {
    assert.throws(() => receiver.open(bad), /网关实验作用域不匹配/);
    assert.throws(() => receiver.snapshot(bad), /网关实验作用域不匹配/);
    assert.throws(() => receiver.subscribe(bad, () => {}), /网关实验作用域不匹配/);
  }
  assert.equal(channel.push(line(frame())), true);
  assert.equal(byTag(snapshot()).quality, "GOOD");
  receiver.onModuleDestroy();
});

void test("新管道撤销旧闭包，完整新快照不重置平台序列", () => {
  const { receiver, channel, time, snapshot } = setup();
  assert.equal(channel.push(line(frame())), true);
  time(at + 500);
  const next = receiver.open(scope);
  assert.equal(byTag(snapshot()).quality, "STALE");
  assert.equal(byTag(snapshot()).sequence, 2);
  assert.equal(channel.push(line(frame(1, 2, "delta", [level(99)]))), false);
  assert.equal(channel.end(), "INACTIVE");
  assert.equal(next.push(line(frame(2, 1, "snapshot", samples(44)))), true);
  assert.equal(byTag(snapshot()).sequence, 3);
  assert.equal(byTag(snapshot()).value, 44);
  assert.equal(byTag(snapshot()).quality, "GOOD");
  receiver.onModuleDestroy();
});

void test("同一管道只允许未使用会话的完整快照，旧会话重放使管道失效", () => {
  const { receiver, channel, snapshot } = setup();
  assert.equal(channel.push(line(frame(1))), true);
  assert.equal(channel.push(line(frame(2, 1, "snapshot", samples(50)))), true);
  assert.equal(byTag(snapshot()).sequence, 2);
  assert.equal(channel.push(line(frame(1))), false);
  assert.equal(byTag(snapshot()).value, 50);
  assert.equal(byTag(snapshot()).quality, "STALE");
  assert.equal(channel.push(line(frame(3))), false);
  receiver.onModuleDestroy();
});

void test("已使用的会话不能通过新管道重放", () => {
  const { receiver, channel, snapshot } = setup();
  assert.equal(channel.push(line(frame())), true);
  const next = receiver.open(scope);
  assert.equal(next.push(line(frame())), false);
  assert.equal(byTag(snapshot()).quality, "STALE");
  receiver.onModuleDestroy();
});

void test("重复、缺口、首批增量及重复快照均不能继续会话", () => {
  const cases = [
    frame(1),
    frame(1, 3, "delta", [level(99)]),
    frame(1, 2, "snapshot", samples(99)),
    frame(2, 2, "delta", [level(99)]),
  ];
  for (const invalid of cases) {
    const { receiver, channel, snapshot } = setup();
    assert.equal(channel.push(line(frame())), true);
    assert.equal(channel.push(line(invalid)), false);
    assert.equal(byTag(snapshot()).value, 42);
    assert.equal(byTag(snapshot()).quality, "STALE");
    assert.equal(channel.push(line(frame(2))), false);
    receiver.onModuleDestroy();
  }
  const { receiver, channel, snapshot } = setup();
  assert.equal(channel.push(line(frame(1, 1, "delta", [level()]))), false);
  assert.deepEqual(snapshot().change.values, []);
  receiver.onModuleDestroy();
});

void test("非法映射、类型及不完整快照不产生部分采样", () => {
  const wrong = [level(99), { ...samples()[1], tagId: "outside.project.tag" }];
  const bad = [
    frame(2, 1, "snapshot", [level(99)]),
    frame(1, 2, "delta", wrong),
    frame(1, 2, "delta", [{ ...level(), value: "错误类型" }]),
  ];
  for (const invalid of bad) {
    const { receiver, channel, time, snapshot } = setup();
    assert.equal(channel.push(line(frame())), true);
    const before = snapshot().lastSampleAt;
    time(at + 1000);
    assert.equal(channel.push(line(invalid)), false);
    assert.deepEqual(snapshot().lastSampleAt, before);
    assert.equal(byTag(snapshot()).value, 42);
    assert.equal(byTag(snapshot()).quality, "STALE");
    receiver.onModuleDestroy();
  }
});

void test("原始字节上限在分片拼接和解码前生效", () => {
  const { receiver, channel, snapshot } = setup();
  assert.equal(channel.push(Buffer.alloc(MAX_GATEWAY_BATCH_BYTES, 32)), true);
  assert.equal(channel.push(Buffer.from("x")), false);
  assert.deepEqual(snapshot().change.values, []);
  assert.equal(channel.end(), "INACTIVE");
  receiver.onModuleDestroy();
});

void test("非法 UTF-8、BOM、重复键、空行及额外字段严格拒绝", () => {
  const canonical = JSON.stringify(frame());
  const invalid = [
    Buffer.from([0xc3, 0x28, 10]),
    Buffer.from("\ufeff" + canonical + "\n"),
    Buffer.from(
      canonical.replace('"mode":"SIMULATION"', '"mode":"SIMULATION","mode":"SIMULATION"') + "\n",
    ),
    Buffer.from("\n"),
    line({ ...frame(), provenance: "trusted" }),
    line({ ...frame(), mode: "TRUSTED" }),
    line(
      frame(1, 1, "snapshot", [
        { ...level(), sourceTimestamp: new Date(at).toISOString() },
        ...samples().slice(1),
      ]),
    ),
  ];
  for (const raw of invalid) {
    const { receiver, channel, snapshot } = setup();
    assert.equal(channel.push(raw), false);
    assert.deepEqual(snapshot().change.values, []);
    receiver.onModuleDestroy();
  }
});

void test("末帧没有换行时 EOF 不提交该帧，并使旧值失效", () => {
  const { receiver, channel, time, snapshot } = setup();
  assert.equal(channel.push(line(frame())), true);
  time(at + 2000);
  assert.equal(channel.push(Buffer.from(JSON.stringify(frame(1, 2, "delta", [level(99)])))), true);
  assert.equal(channel.end(), "TRUNCATED");
  const current = snapshot();
  assert.equal(byTag(current).value, 42);
  assert.equal(byTag(current).quality, "STALE");
  assert.equal(byTag(current).serverTimestamp, new Date(at + 2000).toISOString());
  assert.equal(current.lastSampleAt["lab.gateway.level"], new Date(at).toISOString());
  assert.equal(byTag(current, "lab.gateway.unknown").quality, "BAD");
  receiver.onModuleDestroy();
});

void test("读取边界主动判断每个 Tag 的过期时间，恢复不复用旧平台序列", () => {
  const { receiver, channel, time, snapshot } = setup();
  assert.equal(channel.push(line(frame())), true);
  time(at + LOCAL_GATEWAY_MAX_AGE_MS);
  assert.equal(byTag(snapshot()).quality, "GOOD");
  time(at + LOCAL_GATEWAY_MAX_AGE_MS + 1);
  assert.equal(byTag(snapshot()).quality, "STALE");
  assert.equal(byTag(snapshot()).sequence, 2);
  assert.equal(channel.push(line(frame(1, 2, "delta", [level(45)]))), true);
  assert.equal(byTag(snapshot()).sequence, 3);
  assert.equal(byTag(snapshot()).quality, "GOOD");
  assert.equal(byTag(snapshot(), "lab.gateway.running").quality, "STALE");
  receiver.onModuleDestroy();
});

void test("时钟倒退或无效使活跃管道失效且不能刷新采样时间", () => {
  for (const invalid of [at - 1, Number.NaN, Infinity]) {
    const { receiver, channel, time, snapshot } = setup();
    assert.equal(channel.push(line(frame())), true);
    const before = snapshot().lastSampleAt;
    time(invalid);
    assert.equal(channel.push(line(frame(1, 2, "delta", [level(99)]))), false);
    assert.equal(byTag(snapshot()).quality, "STALE");
    assert.deepEqual(snapshot().lastSampleAt, before);
    receiver.onModuleDestroy();
  }
});

void test("固定管道最多四个会话，超过上限不替换旧采样", () => {
  const { receiver, channel, snapshot } = setup();
  for (let n = 1; n <= 4; n += 1)
    assert.equal(channel.push(line(frame(n, 1, "snapshot", samples(n)))), true);
  assert.equal(channel.push(line(frame(5))), false);
  assert.equal(byTag(snapshot()).value, 4);
  assert.equal(byTag(snapshot()).quality, "STALE");
  receiver.onModuleDestroy();
});

void test("订阅初始快照、冻结事件、故障隔离与取消均不影响有效水位", () => {
  const { receiver, channel, snapshot } = setup();
  let badCalls = 0;
  const seen = [];
  receiver.subscribe(scope, (event) => {
    badCalls += 1;
    if (event.change.values.length > 0) throw new Error("模拟消费方异常");
  });
  const unsubscribe = receiver.subscribe(scope, (event) => seen.push(event));
  assert.equal(channel.push(line(frame())), true);
  assert.equal(channel.push(line(frame(1, 2, "delta", [level(45)]))), true);
  assert.equal(badCalls, 2);
  assert.ok(Object.isFrozen(seen[1].change.values[0]));
  assert.ok(Object.isFrozen(seen[1].lastSampleAt));
  assert.equal(byTag(snapshot()).sequence, 2);
  unsubscribe();
  assert.equal(channel.end(), "CLOSED");
  assert.equal(seen.length, 3);
  receiver.onModuleDestroy();
});

void test("同步订阅重入不能打开新管道或复活旧会话", () => {
  const { receiver, channel, snapshot } = setup();
  let calls = 0;
  receiver.subscribe(scope, (event) => {
    if (event.change.values.length === 0) return;
    calls += 1;
    receiver.open(scope);
  });
  assert.equal(channel.push(line(frame())), true);
  assert.equal(channel.push(line(frame(1, 2, "delta", [level(45)]))), true);
  assert.equal(calls, 1);
  assert.equal(byTag(snapshot()).value, 45);
  receiver.onModuleDestroy();
});

void test("订阅数量上限、重复注册、销毁幂等及关闭后永久拒绝", () => {
  const { receiver, channel, snapshot } = setup();
  const listener = () => {};
  const remove = receiver.subscribe(scope, listener);
  assert.throws(() => receiver.subscribe(scope, listener), /网关实验订阅不可用或超过上限/);
  const removes = Array.from({ length: 15 }, () => receiver.subscribe(scope, () => {}));
  assert.throws(() => receiver.subscribe(scope, () => {}), /网关实验订阅不可用或超过上限/);
  remove();
  for (const cancel of removes) cancel();
  assert.equal(channel.push(line(frame())), true);
  receiver.onModuleDestroy();
  receiver.onModuleDestroy();
  assert.equal(channel.push(line(frame(1, 2, "delta"))), false);
  assert.throws(() => receiver.open(scope), /网关实验接收已停止或容量耗尽/);
  assert.equal(byTag(snapshot()).quality, "STALE");
});

void test(
  "真实独立网关经私有管道输出三批，EOF 后仅保留失效模拟值",
  { timeout: 10000 },
  async () => {
    const report = await runGatewayReceiverLab();
    assert.equal(report.mode, "SIMULATION");
    assert.equal(report.machineIdentityAuthenticated, false);
    assert.deepEqual(report.sampleEvents, ["snapshot", "delta", "delta"]);
    assert.equal(byTag(report.final).value, 44);
    assert.equal(byTag(report.final).sequence, 4);
    assert.equal(byTag(report.final).quality, "STALE");
    assert.equal(byTag(report.final, "lab.gateway.unknown").quality, "BAD");
  },
);
