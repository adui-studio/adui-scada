import assert from "node:assert/strict";
import { getEventListeners } from "node:events";
import test from "node:test";
import {
  MQTT_LAB_MAX_QUEUE_AGE_MS,
  MQTT_LAB_QUEUE_LIMIT,
  MqttLabReceiveDriver,
} from "../src/drivers/mqtt/mqtt-lab-receive-driver.ts";
import { createMqttLabFrame, MQTT_LAB_TOPIC } from "../../mqtt-simulator/src/fixture.mjs";

const session = "12345678-1234-4123-8123-123456789abc";
const signal = () => new AbortController().signal;

function fixture() {
  let listener;
  let clock = 0;
  let closes = 0;
  const transport = {
    start(value) {
      listener = value;
    },
    async close() {
      closes += 1;
    },
  };
  const driver = new MqttLabReceiveDriver(transport, () => clock);
  return {
    driver,
    transport,
    ready: () => listener.ready(),
    fail: () => listener.failed(),
    send(sequence, topic = MQTT_LAB_TOPIC) {
      listener.message(
        topic,
        Buffer.from(JSON.stringify(createMqttLabFrame(session, sequence))),
        1,
        false,
      );
    },
    advance(ms) {
      clock += ms;
    },
    closes: () => closes,
  };
}

async function start(f) {
  const pending = f.driver.connect(signal());
  f.ready();
  await pending;
}

void test("MQTT 订阅确认前不读取，确认后按顺序交付提前到达和后续帧", async () => {
  const f = fixture();
  try {
    const connected = f.driver.connect(signal());
    f.send(5);
    await assert.rejects(f.driver.read(signal()), /尚未就绪/u);
    f.ready();
    await connected;
    assert.deepEqual(await f.driver.read(signal()), createMqttLabFrame(session, 5).samples);
    const waiting = f.driver.read(signal());
    f.send(6);
    assert.deepEqual(await waiting, createMqttLabFrame(session, 6).samples);
  } finally {
    await f.driver.close();
  }
});

void test("MQTT 重复帧不占用队列或被再次读取，禁止并发读取", async () => {
  const f = fixture();
  try {
    await start(f);
    f.send(1);
    f.send(1);
    assert.deepEqual(await f.driver.read(signal()), createMqttLabFrame(session, 1).samples);
    const waiting = f.driver.read(signal());
    await assert.rejects(f.driver.read(signal()), /并发读取/u);
    f.send(1);
    f.send(2);
    assert.deepEqual(await waiting, createMqttLabFrame(session, 2).samples);
  } finally {
    await f.driver.close();
  }
});

void test("MQTT 队列保留有限顺序，溢出后清空所有缓存并拒绝迟到消息", async () => {
  const f = fixture();
  try {
    await start(f);
    for (let n = 1; n <= MQTT_LAB_QUEUE_LIMIT; n += 1) f.send(n);
    assert.deepEqual(await f.driver.read(signal()), createMqttLabFrame(session, 1).samples);
    f.send(MQTT_LAB_QUEUE_LIMIT + 1);
    f.send(MQTT_LAB_QUEUE_LIMIT + 2);
    await assert.rejects(f.driver.read(signal()), /缓存已满/u);
    f.send(MQTT_LAB_QUEUE_LIMIT + 3);
    await assert.rejects(f.driver.read(signal()), /缓存已满/u);
  } finally {
    await f.driver.close();
  }
});

void test("MQTT 超龄缓存不得刷新平台新鲜度，后续帧和重复帧不能恢复旧会话", async () => {
  for (const arrival of ["read", "next", "duplicate"]) {
    const f = fixture();
    try {
      await start(f);
      f.send(1);
      f.advance(MQTT_LAB_MAX_QUEUE_AGE_MS);
      if (arrival === "next") f.send(2);
      if (arrival === "duplicate") f.send(1);
      await assert.rejects(f.driver.read(signal()), /缓存已过期/u);
      f.send(3);
      await assert.rejects(f.driver.read(signal()), /缓存已过期/u);
    } finally {
      await f.driver.close();
    }
  }
});

void test("MQTT 读取取消清理监听和缓存，后续消息不能恢复已失败实例", async () => {
  const f = fixture();
  try {
    await start(f);
    const controller = new AbortController();
    const waiting = f.driver.read(controller.signal);
    assert.equal(getEventListeners(controller.signal, "abort").length, 1);
    controller.abort();
    await assert.rejects(waiting, /操作已取消/u);
    assert.equal(getEventListeners(controller.signal, "abort").length, 0);
    f.send(1);
    await assert.rejects(f.driver.read(signal()), /操作已取消/u);
  } finally {
    await f.driver.close();
  }
});

void test("MQTT 连接取消及已取消连接不会被迟到确认恢复", async () => {
  const f = fixture();
  try {
    const controller = new AbortController();
    const connecting = f.driver.connect(controller.signal);
    controller.abort();
    await assert.rejects(connecting, /操作已取消/u);
    assert.equal(getEventListeners(controller.signal, "abort").length, 0);
    f.ready();
    f.send(1);
    await assert.rejects(f.driver.read(signal()), /操作已取消/u);
    await assert.rejects(f.driver.connect(signal()), /不能重复连接/u);
  } finally {
    await f.driver.close();
  }
  const pre = fixture();
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(pre.driver.connect(controller.signal), /操作已取消/u);
  await pre.driver.close();
  assert.equal(pre.closes(), 0);
});

void test("MQTT 成功确认及读取后立即解除取消监听", async () => {
  const f = fixture();
  try {
    const connectSignal = signal();
    const connecting = f.driver.connect(connectSignal);
    f.ready();
    await connecting;
    assert.equal(getEventListeners(connectSignal, "abort").length, 0);
    const readSignal = signal();
    const waiting = f.driver.read(readSignal);
    f.send(1);
    await waiting;
    assert.equal(getEventListeners(readSignal, "abort").length, 0);
  } finally {
    await f.driver.close();
  }
});

void test("MQTT 断线、越权 Topic、序号缺口均拒绝等待中的读取", async () => {
  for (const fault of ["disconnect", "topic", "gap"]) {
    const f = fixture();
    try {
      await start(f);
      f.send(1);
      await f.driver.read(signal());
      const waiting = f.driver.read(signal());
      if (fault === "disconnect") f.fail();
      if (fault === "topic") f.send(2, "其他主题");
      if (fault === "gap") f.send(3);
      await assert.rejects(waiting, /连接已失效|发布会话无效/u);
      f.send(2);
      await assert.rejects(f.driver.read(signal()), /连接已失效|发布会话无效/u);
    } finally {
      await f.driver.close();
    }
  }
});

void test("MQTT 关闭先撤销读取与连接，再且仅一次调用传输关闭", async () => {
  const f = fixture();
  await start(f);
  const waiting = f.driver.read(signal());
  const closing = f.driver.close();
  assert.equal(f.driver.close(), closing);
  await assert.rejects(waiting, /驱动已关闭/u);
  f.send(1);
  f.ready();
  await closing;
  assert.equal(f.closes(), 1);
  await assert.rejects(f.driver.read(signal()), /驱动已关闭/u);

  const connecting = fixture();
  const pending = connecting.driver.connect(signal());
  const closed = connecting.driver.close();
  await assert.rejects(pending, /驱动已关闭/u);
  connecting.ready();
  await closed;
  assert.equal(connecting.closes(), 1);
});

void test("MQTT 启动及关闭异常脱敏，清理未确认不能报告成功", async () => {
  const f = fixture();
  f.transport.start = () => {
    throw new Error("模拟敏感信息");
  };
  f.transport.close = async () => {
    throw new Error("模拟敏感信息");
  };
  await assert.rejects(f.driver.connect(signal()), /订阅启动失败/u);
  const closing = f.driver.close();
  assert.equal(f.driver.close(), closing);
  await assert.rejects(closing, /资源未确认关闭/u);
});

void test("MQTT 订阅和读等待超时均失效并回收取消监听", { timeout: 8000 }, async () => {
  const f = fixture();
  const connectingSignal = signal();
  try {
    await assert.rejects(f.driver.connect(connectingSignal), /订阅确认超时/u);
    assert.equal(getEventListeners(connectingSignal, "abort").length, 0);
  } finally {
    await f.driver.close();
  }
  const other = fixture();
  const readingSignal = signal();
  try {
    await start(other);
    await assert.rejects(other.driver.read(readingSignal), /等待新帧超时/u);
    assert.equal(getEventListeners(readingSignal, "abort").length, 0);
    other.send(1);
    await assert.rejects(other.driver.read(signal()), /等待新帧超时/u);
  } finally {
    await other.driver.close();
  }
});

void test("MQTT 传输关闭挂起超过门限时拒绝确认清理", { timeout: 4500 }, async () => {
  const f = fixture();
  f.transport.close = () => new Promise(() => {});
  await start(f);
  await assert.rejects(f.driver.close(), /资源未确认关闭/u);
  await assert.rejects(f.driver.read(signal()), /驱动已关闭/u);
});
