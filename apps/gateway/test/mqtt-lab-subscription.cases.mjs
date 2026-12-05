import assert from "node:assert/strict";
import { EventEmitter, once } from "node:events";
import { Socket } from "node:net";
import test from "node:test";
import { setImmediate as nextTurn } from "node:timers/promises";
import { MQTT_LAB_TOPIC } from "../src/drivers/mqtt/mqtt-lab-frame.ts";
import { createMqttLabSubscription } from "../src/drivers/mqtt/mqtt-lab-subscription.ts";

const password = "x".repeat(43);
const events = ["connect", "message", "error", "close", "disconnect", "offline", "reconnect"];
const connack = { reasonCode: 0, sessionPresent: false };
const payload = Buffer.from("实验消息");

function fixture(profile = "local") {
  const client = new EventEmitter();
  client.stream = new Socket();
  const sdkErrorHandler = () => undefined;
  client.on("error", sdkErrorHandler);
  const created = [];
  const subscribed = [];
  const received = [];
  let connects = 0;
  let ends = 0;
  let readies = 0;
  let failures = 0;
  let acknowledge;
  client.connect = () => {
    connects += 1;
    for (const event of events) {
      assert.equal(client.listenerCount(event), event === "error" ? 2 : 1);
    }
  };
  client.subscribe = (topic, options, callback) => {
    subscribed.push({ topic, options });
    acknowledge = callback;
  };
  client.endAsync = async (force) => {
    assert.equal(force, true);
    ends += 1;
    client.stream.destroy();
  };
  const transport = createMqttLabSubscription(profile, password, (url, options) => {
    created.push({ url, options });
    return client;
  });
  const listener = {
    ready: () => {
      readies += 1;
    },
    failed: () => {
      failures += 1;
    },
    message: (...args) => received.push(args),
  };
  return {
    client,
    transport,
    created,
    subscribed,
    received,
    start: () => transport.start(listener),
    connects: () => connects,
    ends: () => ends,
    readies: () => readies,
    failures: () => failures,
    connack: (packet = connack) => client.emit("connect", packet),
    ack(error = null, granted = [{ topic: MQTT_LAB_TOPIC, qos: 1 }], codes = [1]) {
      acknowledge(error, granted, { cmd: "suback", granted: codes });
    },
    send(topic = MQTT_LAB_TOPIC, qos = 1, retain = false, packetTopic = topic) {
      client.emit("message", topic, payload, { topic: packetTopic, qos, retain });
    },
    assertDetached() {
      for (const event of events) {
        assert.equal(client.listenerCount(event), event === "error" ? 1 : 0);
      }
      assert.equal(client.stream.listenerCount("close"), 0);
    },
  };
}

void test("MQTT SDK 仅装配固定端点、临时身份和无代理单次会话", async () => {
  const ids = new Set();
  for (const [profile, url] of [
    ["local", "mqtt://127.0.0.1:18883"],
    ["docker", "mqtt://mqtt-broker:1883"],
  ]) {
    const f = fixture(profile);
    try {
      assert.equal(f.created.length, 0);
      f.start();
      assert.equal(f.connects(), 1);
      const configuration = f.created[0];
      assert.equal(configuration.url, url);
      const { clientId, log, ...options } = configuration.options;
      assert.match(clientId, /^adui-gw-[0-9a-f-]{36}$/u);
      ids.add(clientId);
      assert.equal(typeof log, "function");
      assert.deepEqual(options, {
        protocolVersion: 5,
        username: "lab-gateway",
        password,
        clean: true,
        manualConnect: true,
        keepalive: 10,
        connectTimeout: 3000,
        reconnectPeriod: 0,
        reconnectOnConnackError: false,
        resubscribe: false,
        queueQoSZero: false,
        socksProxy: "",
        properties: { sessionExpiryInterval: 0, maximumPacketSize: 4096, receiveMaximum: 4 },
      });
      assert.throws(f.start, /不能重复启动/u);
    } finally {
      await f.transport.close();
      f.assertDetached();
    }
  }
  assert.equal(ids.size, 2);
  const forbiddenFactory = () => assert.fail("无效配置不得创建客户端");
  assert.throws(
    () => createMqttLabSubscription("remote", password, forbiddenFactory),
    /profile 无效/u,
  );
  for (const invalid of [undefined, null, "", password + "\n", "!".repeat(43)]) {
    assert.throws(
      () => createMqttLabSubscription("local", invalid, forbiddenFactory),
      /凭据格式无效/u,
    );
  }
});

void test("MQTT SDK 只在固定 QoS 一 SUBACK 后就绪并完整保留消息元数据", async () => {
  const f = fixture();
  try {
    f.start();
    assert.equal(f.subscribed.length, 0);
    f.connack();
    assert.deepEqual(f.subscribed, [
      { topic: MQTT_LAB_TOPIC, options: { qos: 1, rap: true, rh: 2 } },
    ]);
    assert.equal(f.readies(), 0);
    f.send();
    assert.equal(f.readies(), 0);
    f.ack();
    assert.equal(f.readies(), 1);
    f.send(MQTT_LAB_TOPIC, 0, true);
    assert.deepEqual(f.received, [
      [MQTT_LAB_TOPIC, payload, 1, false],
      [MQTT_LAB_TOPIC, payload, 0, true],
    ]);
    f.ack();
    assert.equal(f.failures(), 1);
    f.send();
    assert.equal(f.received.length, 2);
  } finally {
    await f.transport.close();
    f.assertDetached();
  }
});

void test("MQTT SDK 拒绝异常连接确认和订阅拒绝、降级、缺失或不一致的授权", async () => {
  for (const packet of [
    { reasonCode: 135, sessionPresent: false },
    { reasonCode: 0, sessionPresent: true },
  ]) {
    const f = fixture();
    try {
      f.start();
      f.connack(packet);
      f.connack();
      assert.equal(f.subscribed.length, 0);
      assert.equal(f.failures(), 1);
      assert.equal(f.readies(), 0);
    } finally {
      await f.transport.close();
    }
  }
  for (const [error, granted, codes] of [
    [new Error("模拟第三方拒绝"), [], [135]],
    [null, [{ topic: MQTT_LAB_TOPIC, qos: 0 }], [0]],
    [null, [], []],
    [null, [{ topic: "其他主题", qos: 1 }], [1]],
    [null, [{ topic: MQTT_LAB_TOPIC, qos: 1 }], [0]],
    [null, [{ topic: MQTT_LAB_TOPIC, qos: 1 }], [1, 1]],
  ]) {
    const f = fixture();
    try {
      f.start();
      f.connack();
      f.ack(error, granted, codes);
      f.ack();
      f.send();
      assert.equal(f.failures(), 1);
      assert.equal(f.readies(), 0);
      assert.equal(f.received.length, 0);
    } finally {
      await f.transport.close();
      f.assertDetached();
    }
  }
});

void test("MQTT SDK 断线、错误、意外重连及异常消息使旧订阅永久失效", async () => {
  for (const event of [
    "error",
    "close",
    "disconnect",
    "offline",
    "reconnect",
    "connect",
    "message",
  ]) {
    const f = fixture();
    try {
      f.start();
      f.connack();
      if (event === "connect") f.connack();
      else if (event === "message") f.send(MQTT_LAB_TOPIC, 1, false, "其他主题");
      else f.client.emit(event, new Error("模拟第三方错误"));
      f.ack();
      f.send();
      assert.equal(f.failures(), 1);
      assert.equal(f.readies(), 0);
      assert.equal(f.received.length, 0);
    } finally {
      await f.transport.close();
      f.assertDetached();
    }
  }
});

void test("MQTT SDK 关闭先撤销订阅并等待实际 Socket 关闭，迟到确认不得恢复", async () => {
  const f = fixture();
  f.client.endAsync = async () => undefined;
  f.start();
  f.connack();
  const closing = f.transport.close();
  assert.equal(f.transport.close(), closing);
  let completed = false;
  void closing.then(() => {
    completed = true;
  });
  f.ack();
  f.send();
  await nextTurn();
  assert.equal(completed, false);
  assert.equal(f.readies(), 0);
  assert.equal(f.received.length, 0);
  f.client.stream.destroy();
  await closing;
  assert.equal(f.client.stream.closed, true);
  f.assertDetached();
});

void test("MQTT SDK 未启动即可关闭，启动后关闭仅调用一次且移除全部自有监听", async () => {
  const unopened = fixture();
  await unopened.transport.close();
  assert.equal(unopened.created.length, 0);
  assert.throws(unopened.start, /不能重复启动/u);
  unopened.client.stream.destroy();
  const f = fixture();
  f.start();
  f.connack();
  f.ack();
  const closing = f.transport.close();
  assert.equal(f.transport.close(), closing);
  await closing;
  assert.equal(f.ends(), 1);
  assert.equal(f.client.stream.closed, true);
  f.assertDetached();
});

void test("MQTT SDK 关闭异常或挂起均强制释放 Socket，不冒称清理成功", async () => {
  for (const hang of [false, true]) {
    const f = fixture();
    f.start();
    f.connack();
    f.client.endAsync = () =>
      hang ? new Promise(() => undefined) : Promise.reject(new Error("模拟敏感错误"));
    const socketClosed = once(f.client.stream, "close");
    await assert.rejects(f.transport.close(), /SDK 或 TCP 资源未确认关闭/u);
    await socketClosed;
    assert.equal(f.client.stream.closed, true);
    f.assertDetached();
  }
});
