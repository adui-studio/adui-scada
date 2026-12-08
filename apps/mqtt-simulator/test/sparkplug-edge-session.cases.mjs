import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { EventEmitter, getEventListeners } from "node:events";
import { Socket } from "node:net";
import { test } from "node:test";
import {
  createSparkplugEdgeConnection,
  runSparkplugEdgeSession,
} from "../src/sparkplug-edge-session.mjs";

const password = randomBytes(32).toString("base64url");
const signal = () => new AbortController().signal;
const root = "spBv1.0/ADuiLab";

function fixture({ ack = { reasonCode: 0, sessionPresent: false }, publish, close } = {}) {
  const client = new EventEmitter();
  const calls = { connections: [], publishes: [], closes: [], observations: [] };
  client.stream = new Socket();
  client.connected = false;
  client.connect = () => {
    client.connected = true;
    client.emit("connect", ack);
  };
  client.publishAsync = async (topic, payload, options) => {
    calls.publishes.push({ topic, hex: payload.toString("hex"), options });
    await publish?.();
  };
  client.endAsync = async (force) => {
    calls.closes.push(force);
    if (close) await close();
    client.stream.destroy();
  };
  const create = (url, options) => {
    calls.connections.push({ url, options });
    return client;
  };
  const observe = async (stage) => {
    calls.observations.push({ stage, count: calls.publishes.length });
  };
  return { client, calls, create, observe };
}

function assertClean(f, s) {
  assert.equal(f.client.stream.closed, true);
  for (const event of ["connect", "error", "close", "disconnect", "offline", "reconnect"]) {
    assert.equal(f.client.listenerCount(event), 0);
  }
  assert.equal(getEventListeners(s, "abort").length, 0);
}

void test("Sparkplug 固定身份、会话选项及 Will 独立缓冲区", () => {
  const a = createSparkplugEdgeConnection(password);
  const b = createSparkplugEdgeConnection(password);
  assert.equal(a.url, "mqtt://127.0.0.1:18884");
  assert.equal(a.options.username, "lab-sparkplug-edge");
  assert.equal(a.options.protocolVersion, 5);
  assert.equal(a.options.manualConnect, true);
  assert.equal(a.options.clean, true);
  assert.equal(a.options.reconnectPeriod, 0);
  assert.equal(a.options.socksProxy, "");
  assert.equal(a.options.properties.sessionExpiryInterval, 0);
  assert.notEqual(a.options.clientId, b.options.clientId);
  assert.equal(a.options.will.topic, `${root}/NDEATH/Node`);
  assert.equal(a.options.will.qos, 1);
  assert.equal(a.options.will.retain, false);
  assert.equal(a.options.will.payload.toString("hex"), "120b0a05626453657120085807");
  a.options.will.payload.fill(0);
  assert.equal(b.options.will.payload.toString("hex"), "120b0a05626453657120085807");
});

for (const mode of ["graceful", "will"]) {
  void test(`Sparkplug 固定发布序列及实际 Socket 清理：${mode}`, async () => {
    const f = fixture();
    const s = signal();
    assert.deepEqual(await runSparkplugEdgeSession(password, mode, s, f.observe, f.create), {
      mode,
      published: 3,
      socketClosed: true,
      willVerified: false,
    });
    assert.deepEqual(f.calls.publishes, [
      {
        topic: `${root}/NBIRTH/Node`,
        hex: "0880d095ffbc3112140a05626453657110011880d095ffbc312008580712230a144e6f646520436f6e74726f6c2f5265626972746810021880d095ffbc31200b70001800",
        options: { qos: 0, retain: false },
      },
      {
        topic: `${root}/DBIRTH/Node/Device`,
        hex: "0881d095ffbc3112170a054c6576656c10031881d095ffbc312009650000a8411801",
        options: { qos: 0, retain: false },
      },
      {
        topic: `${root}/DDATA/Node/Device`,
        hex: "0882d095ffbc31120e10031882d095ffbc31650000b0411802",
        options: { qos: 0, retain: false },
      },
    ]);
    assert.deepEqual(f.calls.observations, [
      { stage: "birth", count: 2 },
      { stage: "data", count: 3 },
    ]);
    assert.deepEqual(f.calls.closes, [mode === "will"]);
    assertClean(f, s);
  });
}

void test("Sparkplug 非法凭据、模式、观察端口及预取消不创建客户端", async () => {
  const never = () => assert.fail("非法请求不得创建客户端");
  const stop = new AbortController();
  stop.abort();
  for (const bad of [undefined, "", "x".repeat(42), `${"x".repeat(42)}!`]) {
    await assert.rejects(
      runSparkplugEdgeSession(bad, "will", signal(), async () => undefined, never),
      /凭据格式无效/u,
    );
  }
  await assert.rejects(
    runSparkplugEdgeSession(password, "unknown", signal(), async () => undefined, never),
    /终止模式无效/u,
  );
  await assert.rejects(
    runSparkplugEdgeSession(password, "will", signal(), null, never),
    /缺少观察屏障/u,
  );
  await assert.rejects(
    runSparkplugEdgeSession(password, "will", stop.signal, async () => undefined, never),
    /已取消/u,
  );
});

void test("Sparkplug 拒绝异常连接确认且不发送出生", async () => {
  for (const ack of [
    { reasonCode: 135, sessionPresent: false },
    { reasonCode: 0, sessionPresent: true },
  ]) {
    const f = fixture({ ack });
    const s = signal();
    await assert.rejects(
      runSparkplugEdgeSession(password, "graceful", s, f.observe, f.create),
      /连接阶段失败/u,
    );
    assert.deepEqual(f.calls.publishes, []);
    assert.deepEqual(f.calls.closes, [true]);
    assertClean(f, s);
  }
});

void test("Sparkplug 出生观察未通过不发布增量且拒绝原始敏感异常", async () => {
  const f = fixture();
  const s = signal();
  await assert.rejects(
    runSparkplugEdgeSession(
      password,
      "graceful",
      s,
      async () => {
        throw new Error("外部敏感诊断");
      },
      f.create,
    ),
    { message: "Sparkplug 实验出生阶段失败" },
  );
  assert.equal(f.calls.publishes.length, 2);
  assert.deepEqual(f.calls.closes, [true]);
  assertClean(f, s);
});

void test("Sparkplug 在途观察取消后不消费迟到结果或发送增量", async () => {
  const f = fixture();
  const stop = new AbortController();
  let release;
  const pending = new Promise((resolve) => {
    release = resolve;
  });
  const done = runSparkplugEdgeSession(
    password,
    "will",
    stop.signal,
    () => {
      stop.abort();
      return pending;
    },
    f.create,
  );
  await assert.rejects(done, /出生阶段失败/u);
  release();
  await pending;
  assert.equal(f.calls.publishes.length, 2);
  assert.deepEqual(f.calls.closes, [true]);
  assertClean(f, stop.signal);
});

void test("Sparkplug 运行故障与关闭故障同时保留且尝试释放 Socket", async () => {
  const f = fixture({
    publish: () => {
      throw new Error("外部发布异常");
    },
    close: () => {
      throw new Error("外部关闭异常");
    },
  });
  const s = signal();
  await assert.rejects(
    runSparkplugEdgeSession(password, "will", s, f.observe, f.create),
    (error) => {
      assert.ok(error instanceof AggregateError);
      assert.deepEqual(
        error.errors.map((failure) => failure.message),
        ["Sparkplug 实验出生阶段失败", "Sparkplug 实验 SDK 或 TCP 未确认关闭"],
      );
      return true;
    },
  );
  if (!f.client.stream.closed)
    await new Promise((resolve) => f.client.stream.once("close", resolve));
  assert.equal(f.calls.publishes.length, 1);
  assert.deepEqual(f.calls.closes, [true]);
  assertClean(f, s);
});

void test("Sparkplug 意外重连立即停止后续发布", async () => {
  const f = fixture();
  const s = signal();
  await assert.rejects(
    runSparkplugEdgeSession(
      password,
      "graceful",
      s,
      async () => {
        f.client.emit("reconnect");
      },
      f.create,
    ),
    /出生阶段失败/u,
  );
  assert.equal(f.calls.publishes.length, 2);
  assert.deepEqual(f.calls.closes, [true]);
  assertClean(f, s);
});

void test("Sparkplug SDK 结束回调不代表真实 Socket 已关闭", { timeout: 8000 }, async () => {
  const f = fixture();
  const s = signal();
  f.client.endAsync = async (force) => {
    f.calls.closes.push(force);
  };
  await assert.rejects(
    runSparkplugEdgeSession(password, "graceful", s, f.observe, f.create),
    /未确认关闭/u,
  );
  if (!f.client.stream.closed)
    await new Promise((resolve) => f.client.stream.once("close", resolve));
  assert.deepEqual(f.calls.closes, [false]);
  assertClean(f, s);
});

void test("Sparkplug Docker 发布端只接受固定内部 profile 且保持全部角色选项", async () => {
  const local = createSparkplugEdgeConnection(password);
  const docker = createSparkplugEdgeConnection(password, "broker-docker");
  assert.equal(local.url, "mqtt://127.0.0.1:18884");
  assert.equal(docker.url, "mqtt://sparkplug-broker:1883");
  assert.deepEqual(
    { ...local.options, clientId: "", log: undefined },
    { ...docker.options, clientId: "", log: undefined },
  );
  const f = fixture();
  const s = signal();
  const result = await runSparkplugEdgeSession(
    password,
    "will",
    s,
    f.observe,
    f.create,
    "broker-docker",
  );
  assert.equal(f.calls.connections[0].url, docker.url);
  assert.equal(result.published, 3);
  assert.equal(result.willVerified, false);
  assert.deepEqual(f.calls.closes, [true]);
  assertClean(f, s);
  const never = () => assert.fail("非法 profile 不得创建客户端");
  for (const profile of [
    "docker",
    "local",
    "mqtt://sparkplug-broker:1883",
    null,
    { host: "sparkplug-broker" },
  ]) {
    await assert.rejects(
      runSparkplugEdgeSession(password, "will", signal(), async () => undefined, never, profile),
      /profile 无效/u,
    );
  }
});
