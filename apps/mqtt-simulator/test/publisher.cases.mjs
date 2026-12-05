import assert from "node:assert/strict";
import { EventEmitter, getEventListeners } from "node:events";
import test from "node:test";
import { createMqttLabFrame, MQTT_LAB_TOPIC } from "../src/fixture.mjs";
import { runMqttPublisherSession } from "../src/publisher-session.mjs";

const sessionId = "12345678-1234-4123-8123-123456789abc";

/** 使用事件与 Promise 替身执行真实会话控制流，不建立网络连接。 */
function createClient({ publish, close, destroy } = {}) {
  const client = new EventEmitter();
  const calls = { publishes: [], closes: [], destroys: 0 };
  client.connected = false;
  client.publishAsync = async (topic, payload, options) => {
    calls.publishes.push({ topic, frame: JSON.parse(payload.toString("utf8")), options });
    await publish?.();
  };
  client.endAsync = async (force) => {
    calls.closes.push(force);
    await close?.();
  };
  client.stream = {
    destroy() {
      calls.destroys += 1;
      destroy?.();
    },
  };
  return { client, calls };
}

function startSession(client, signal) {
  const completion = runMqttPublisherSession(client, sessionId, signal);
  client.connected = true;
  client.emit("connect");
  return completion;
}

function assertCleaned(client, signal, calls, destroyCount = 0) {
  assert.deepEqual(calls.closes, [true]);
  assert.equal(calls.destroys, destroyCount);
  for (const event of ["connect", "error", "close", "disconnect"]) {
    assert.equal(client.listenerCount(event), 0, "会话必须移除自身事件监听");
  }
  assert.equal(getEventListeners(signal, "abort").length, 0, "会话必须移除取消监听");
}

function fail() {
  throw new Error("测试第三方原始异常，不应进入脱敏诊断");
}

function assertFailures(expectedMessages) {
  return (error) => {
    assert.ok(error instanceof AggregateError);
    assert.equal(error.message, "MQTT 模拟发布端发生多个故障");
    assert.deepEqual(
      error.errors.map((failure) => failure.message),
      expectedMessages,
    );
    return true;
  };
}

void test("MQTT 等待连接期间取消仍关闭客户端并清理监听", { timeout: 5000 }, async () => {
  const stop = new AbortController();
  const { client, calls } = createClient();
  const completion = runMqttPublisherSession(client, sessionId, stop.signal);
  stop.abort();
  await completion;
  assert.deepEqual(calls.publishes, []);
  assertCleaned(client, stop.signal, calls);
});

void test("MQTT 发布期间主动停止只发送固定遥测帧并正常清理", { timeout: 5000 }, async () => {
  const stop = new AbortController();
  const { client, calls } = createClient({
    publish: () => {
      stop.abort();
    },
  });
  await startSession(client, stop.signal);
  assert.deepEqual(calls.publishes, [
    {
      topic: MQTT_LAB_TOPIC,
      frame: createMqttLabFrame(sessionId, 1),
      options: { qos: 1, retain: false },
    },
  ]);
  assertCleaned(client, stop.signal, calls);
});

void test("MQTT 连接断开保留发布诊断并关闭客户端", { timeout: 5000 }, async () => {
  const stop = new AbortController();
  const { client, calls } = createClient();
  const completion = runMqttPublisherSession(client, sessionId, stop.signal);
  client.emit("close");
  await assert.rejects(completion, { message: "MQTT 模拟发布失败" });
  assert.deepEqual(calls.publishes, []);
  assertCleaned(client, stop.signal, calls);
});

void test("MQTT 发布失败不因正常关闭丢失原始阶段诊断", { timeout: 5000 }, async () => {
  const stop = new AbortController();
  const { client, calls } = createClient({ publish: fail });
  await assert.rejects(startSession(client, stop.signal), { message: "MQTT 模拟发布失败" });
  assert.equal(calls.publishes.length, 1);
  assertCleaned(client, stop.signal, calls);
});

void test("MQTT 主动停止后关闭失败仍尝试强制释放并报告故障", { timeout: 5000 }, async () => {
  const stop = new AbortController();
  const { client, calls } = createClient({ close: fail });
  const completion = runMqttPublisherSession(client, sessionId, stop.signal);
  stop.abort();
  await assert.rejects(completion, { message: "MQTT 模拟发布端关闭失败" });
  assertCleaned(client, stop.signal, calls, 1);
});

void test("MQTT 发布与关闭同时失败时按顺序保留两项脱敏诊断", { timeout: 5000 }, async () => {
  const stop = new AbortController();
  const { client, calls } = createClient({ publish: fail, close: fail });
  await assert.rejects(
    startSession(client, stop.signal),
    assertFailures(["MQTT 模拟发布失败", "MQTT 模拟发布端关闭失败"]),
  );
  assertCleaned(client, stop.signal, calls, 1);
});

void test("MQTT 强制释放再次失败不覆盖前两项故障且清理监听", { timeout: 5000 }, async () => {
  const stop = new AbortController();
  const { client, calls } = createClient({ publish: fail, close: fail, destroy: fail });
  await assert.rejects(
    startSession(client, stop.signal),
    assertFailures([
      "MQTT 模拟发布失败",
      "MQTT 模拟发布端关闭失败",
      "MQTT 模拟发布端强制释放失败",
    ]),
  );
  assertCleaned(client, stop.signal, calls, 1);
});

void test("MQTT 关闭确认挂起达到门限后尝试强制释放", { timeout: 8000 }, async () => {
  const stop = new AbortController();
  const { client, calls } = createClient({ close: () => new Promise(() => undefined) });
  const completion = runMqttPublisherSession(client, sessionId, stop.signal);
  stop.abort();
  await assert.rejects(completion, { message: "MQTT 模拟发布端关闭失败" });
  assertCleaned(client, stop.signal, calls, 1);
});
