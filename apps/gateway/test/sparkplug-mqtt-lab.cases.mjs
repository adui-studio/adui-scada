import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { randomBytes } from "node:crypto";
import { EventEmitter } from "node:events";
import { createServer, Socket } from "node:net";
import { test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { createSparkplugMqttLabSubscription } from "../src/drivers/mqtt/mqtt-lab-subscription.ts";
import { createSparkplugMqttReceiveDriver } from "../src/drivers/sparkplug-lab/sparkplug-mqtt-receive-driver.ts";

const topics = [
  "spBv1.0/ADuiLab/NBIRTH/Node",
  "spBv1.0/ADuiLab/DBIRTH/Node/Device",
  "spBv1.0/ADuiLab/DDATA/Node/Device",
  "spBv1.0/ADuiLab/NDEATH/Node",
  "spBv1.0/ADuiLab/DDEATH/Node/Device",
];
const [nodeBirth, deviceBirth, data, nodeDeath, deviceDeath] = topics;
// 沿用独立 Protobuf 金样，不调用被测编码器。
const frames = new Map([
  [
    nodeBirth,
    "0880d095ffbc3112140a05626453657110011880d095ffbc312008580712230a144e6f646520436f6e74726f6c2f5265626972746810021880d095ffbc31200b70001800",
  ],
  [deviceBirth, "0881d095ffbc3112170a054c6576656c10031881d095ffbc312009650000a8411801"],
  [data, "0882d095ffbc31120e10031882d095ffbc31650000b0411802"],
  [nodeDeath, "120b0a05626453657120085807"],
  [deviceDeath, "0883d095ffbc311803"],
]);
const oldDeath = "120b0a05626453657120085806";
const payload = (topic) => Buffer.from(frames.get(topic), "hex");
const expected = (value, quality = "GOOD") => [
  { tagId: "lab.sparkplug.level", value, quality, sourceTimestamp: null },
];
const signal = () => new AbortController().signal;

function receiveFixture() {
  let listener;
  let now = 0;
  let closes = 0;
  const driver = createSparkplugMqttReceiveDriver(
    {
      start(value) {
        listener = value;
      },
      close() {
        closes += 1;
        return Promise.resolve();
      },
    },
    () => now,
  );
  return {
    driver,
    ready() {
      listener.ready();
    },
    send(topic, bytes = payload(topic), qos = topic === nodeDeath ? 1 : 0, retain = false) {
      listener.message(topic, bytes, qos, retain);
    },
    advance(ms) {
      now += ms;
    },
    fail() {
      listener.failed();
    },
    closes: () => closes,
  };
}

async function ready(f) {
  const connecting = f.driver.connect(signal());
  f.ready();
  await connecting;
}

void test("Sparkplug B 接收等待订阅确认且按出生与增量顺序交付", async () => {
  const f = receiveFixture();
  try {
    const connecting = f.driver.connect(signal());
    f.send(nodeBirth);
    f.send(deviceBirth);
    await assert.rejects(f.driver.read(signal()), /尚未就绪/u);
    f.ready();
    await connecting;
    assert.deepEqual(await f.driver.read(signal()), expected(21));
    const pending = f.driver.read(signal());
    await assert.rejects(f.driver.read(signal()), /并发读取/u);
    f.send(data);
    assert.deepEqual(await pending, expected(22));
  } finally {
    await f.driver.close();
  }
});

for (const death of [nodeDeath, deviceDeath]) {
  void test(`Sparkplug B 接收死亡通知清除未消费正常值且仅交付一次失效：${death}`, async () => {
    const f = receiveFixture();
    try {
      await ready(f);
      f.send(nodeBirth);
      f.send(deviceBirth);
      f.send(data);
      f.send(death);
      f.send(nodeBirth);
      f.send(deviceBirth);
      assert.deepEqual(await f.driver.read(signal()), expected(null, "BAD"));
      await assert.rejects(f.driver.read(signal()), /发布会话已终止/u);
      await assert.rejects(f.driver.read(signal()), /发布会话已终止/u);
    } finally {
      await f.driver.close();
    }
  });
}

void test("Sparkplug B 接收旧死亡不推进水位，匹配死亡解除在途等待", async () => {
  const f = receiveFixture();
  try {
    await ready(f);
    f.send(nodeBirth);
    f.send(deviceBirth);
    assert.deepEqual(await f.driver.read(signal()), expected(21));
    const pending = f.driver.read(signal());
    f.send(nodeDeath, Buffer.from(oldDeath, "hex"));
    f.send(data);
    assert.deepEqual(await pending, expected(22));
    const dying = f.driver.read(signal());
    f.send(nodeDeath);
    assert.deepEqual(await dying, expected(null, "BAD"));
    await assert.rejects(f.driver.read(signal()), /发布会话已终止/u);
  } finally {
    await f.driver.close();
  }
});

void test("Sparkplug B 接收设备出生前匹配死亡拒绝建立有效采集会话", async () => {
  const f = receiveFixture();
  try {
    const rejected = assert.rejects(f.driver.connect(signal()), /发布会话已终止/u);
    f.send(nodeBirth);
    f.send(nodeDeath);
    f.ready();
    await rejected;
    await assert.rejects(f.driver.read(signal()), /发布会话已终止/u);
  } finally {
    await f.driver.close();
  }
});

void test("Sparkplug B 接收异常报文、过期缓存和断线不交付旧正常值", async () => {
  for (const fault of ["retained", "qos", "gap", "type", "expired", "disconnect"]) {
    const f = receiveFixture();
    try {
      await ready(f);
      f.send(nodeBirth);
      f.send(deviceBirth);
      if (fault === "retained") f.send(data, payload(data), 0, true);
      if (fault === "qos") f.send(data, payload(data), 1);
      if (fault === "gap") f.send(deviceDeath);
      if (fault === "type") f.send(data, Uint8Array.from(payload(data)));
      if (fault === "expired") f.advance(2000);
      if (fault === "disconnect") f.fail();
      await assert.rejects(f.driver.read(signal()), /发布会话无效|缓存已过期|连接已失效/u);
      f.send(data);
      await assert.rejects(f.driver.read(signal()), /发布会话无效|缓存已过期|连接已失效/u);
    } finally {
      await f.driver.close();
    }
  }
});

void test("Sparkplug B 接收取消和主动关闭撤销在途等待并释放传输一次", async () => {
  for (const action of ["abort", "close"]) {
    const f = receiveFixture();
    try {
      await ready(f);
      const controller = new AbortController();
      const rejected = assert.rejects(f.driver.read(controller.signal), /操作已取消|驱动已关闭/u);
      if (action === "abort") controller.abort();
      else await f.driver.close();
      f.send(nodeBirth);
      f.send(deviceBirth);
      await rejected;
    } finally {
      await f.driver.close();
    }
    assert.equal(f.closes(), 1);
  }
});

void test("Sparkplug B 订阅固定端点、身份和五个主题，完整 SUBACK 才就绪", async () => {
  const client = new EventEmitter();
  client.stream = new Socket();
  client.on("error", () => undefined);
  client.connect = () => undefined;
  client.endAsync = async () => {
    client.stream.destroy();
  };
  const subscriptions = [];
  let acknowledge;
  client.subscribe = (filter, options, callback) => {
    subscriptions.push({ filter, options });
    acknowledge = callback;
  };
  let readyCount = 0;
  let failed = 0;
  const received = [];
  const password = randomBytes(32).toString("base64url");
  const transport = createSparkplugMqttLabSubscription("broker-local", password, (url, options) => {
    assert.equal(url, "mqtt://127.0.0.1:18884");
    assert.equal(options.username, "lab-sparkplug-gateway");
    assert.ok(options.password === password);
    assert.equal(options.protocolVersion, 5);
    assert.equal(options.clean, true);
    assert.equal(options.reconnectPeriod, 0);
    assert.equal(options.socksProxy, "");
    return client;
  });
  try {
    transport.start({
      ready() {
        readyCount += 1;
      },
      failed() {
        failed += 1;
      },
      message(...args) {
        received.push(args);
      },
    });
    client.emit("connect", { reasonCode: 0, sessionPresent: false });
    assert.deepEqual(subscriptions, [{ filter: topics, options: { qos: 1, rap: true, rh: 2 } }]);
    assert.equal(readyCount, 0);
    acknowledge(
      null,
      topics.map((topic) => ({ topic, qos: 1 })),
      { cmd: "suback", granted: [1, 1, 1, 1, 1] },
    );
    assert.equal(readyCount, 1);
    client.emit("message", nodeBirth, payload(nodeBirth), {
      topic: nodeBirth,
      qos: 0,
      retain: false,
    });
    assert.deepEqual(received, [[nodeBirth, payload(nodeBirth), 0, false]]);
    client.emit("message", "spBv1.0/ADuiLab/NCMD/Node", Buffer.from([0]), {
      topic: "spBv1.0/ADuiLab/NCMD/Node",
      qos: 1,
      retain: false,
    });
    assert.equal(failed, 1);
    assert.equal(received.length, 1);
  } finally {
    await transport.close();
  }
  assert.equal(client.stream.closed, true);
});

void test("Sparkplug B 订阅拒绝缺失、乱序、降级与错误确认并拒绝任意配置", async () => {
  const password = randomBytes(32).toString("base64url");
  for (const fault of ["missing", "order", "downgrade", "reason"]) {
    const client = new EventEmitter();
    client.stream = new Socket();
    client.on("error", () => undefined);
    client.connect = () => undefined;
    client.endAsync = async () => {
      client.stream.destroy();
    };
    client.subscribe = (_filter, _options, callback) => {
      const granted = topics.map((topic) => ({ topic, qos: 1 }));
      const codes = [1, 1, 1, 1, 1];
      if (fault === "missing") granted.pop();
      if (fault === "order") granted.reverse();
      if (fault === "downgrade") granted[4].qos = 0;
      if (fault === "reason") codes[4] = 128;
      callback(null, granted, { cmd: "suback", granted: codes });
    };
    const transport = createSparkplugMqttLabSubscription("broker-local", password, () => client);
    let failures = 0;
    try {
      transport.start({
        ready() {
          assert.fail("不完整授权不得就绪");
        },
        failed() {
          failures += 1;
        },
        message() {
          assert.fail("不完整授权不得交付");
        },
      });
      client.emit("connect", { reasonCode: 0, sessionPresent: false });
      assert.equal(failures, 1);
    } finally {
      await transport.close();
    }
  }
  const never = () => assert.fail("非法配置不得创建 SDK 客户端");
  for (const profile of ["offline", "local", "docker", { host: "127.0.0.1" }]) {
    assert.throws(
      () => createSparkplugMqttLabSubscription(profile, password, never),
      /profile 无效/u,
    );
  }
  assert.throws(
    () => createSparkplugMqttLabSubscription("broker-local", undefined, never),
    /凭据格式无效/u,
  );
});

void test("Sparkplug B Docker 订阅保持固定五主题且拒绝部分授权和任意地址", async () => {
  const password = randomBytes(32).toString("base64url");
  for (const denied of [false, true]) {
    const client = new EventEmitter();
    client.stream = new Socket();
    client.connect = () => undefined;
    client.endAsync = async () => {
      client.stream.destroy();
    };
    let ready = 0;
    let failed = 0;
    client.subscribe = (filter, options, callback) => {
      assert.deepEqual(filter, topics);
      assert.deepEqual(options, { qos: 1, rap: true, rh: 2 });
      callback(
        null,
        topics.map((topic) => ({ topic, qos: 1 })),
        { cmd: "suback", granted: [1, 1, 1, 1, denied ? 128 : 1] },
      );
    };
    const transport = createSparkplugMqttLabSubscription(
      "broker-docker",
      password,
      (url, options) => {
        assert.equal(url, "mqtt://sparkplug-broker:1883");
        assert.equal(options.username, "lab-sparkplug-gateway");
        assert.ok(options.password === password);
        assert.equal(options.protocolVersion, 5);
        assert.equal(options.clean, true);
        assert.equal(options.reconnectPeriod, 0);
        assert.equal(options.socksProxy, "");
        return client;
      },
    );
    try {
      transport.start({
        ready() {
          ready += 1;
        },
        failed() {
          failed += 1;
        },
        message() {
          assert.fail("未发送消息不得交付");
        },
      });
      client.emit("connect", { reasonCode: 0, sessionPresent: false });
      assert.equal(ready, denied ? 0 : 1);
      assert.equal(failed, denied ? 1 : 0);
    } finally {
      await transport.close();
    }
    assert.equal(client.stream.closed, true);
  }
  const never = () => assert.fail("非法配置不得创建 SDK 客户端");
  for (const profile of ["mqtt://sparkplug-broker:1883", "mqtt://127.0.0.1:18884", null]) {
    assert.throws(
      () => createSparkplugMqttLabSubscription(profile, password, never),
      /profile 无效/u,
    );
  }
  assert.throws(
    () => createSparkplugMqttLabSubscription("broker-docker", undefined, never),
    /凭据格式无效/u,
  );
});

/** 固定 MQTT 5 报文测试对端，只验证实际 SDK 线上契约，不充当通用 Broker。 */
function packet(header, body) {
  let remaining = body.length;
  const length = [];
  do {
    const byte = remaining % 128;
    remaining = Math.floor(remaining / 128);
    length.push(byte | (remaining ? 128 : 0));
  } while (remaining);
  return Buffer.concat([Buffer.from([header, ...length]), body]);
}

function field(value) {
  const bytes = Buffer.from(value);
  const size = Buffer.alloc(2);
  size.writeUInt16BE(bytes.length);
  return Buffer.concat([size, bytes]);
}

function publish(topic, retain = false) {
  const qos = topic === nodeDeath ? 1 : 0;
  return packet(
    0x30 | (qos * 2) | Number(retain),
    Buffer.concat([
      field(topic),
      qos ? Buffer.from([0x12, 0x34]) : Buffer.alloc(0),
      Buffer.from([0]),
      payload(topic),
    ]),
  );
}

async function wirePeer(refuse, run) {
  const password = randomBytes(32).toString("base64url");
  const sockets = new Set();
  let peer;
  let step = 0;
  let acknowledged = false;
  let failure = false;
  const server = createServer((socket) => {
    sockets.add(socket);
    socket.once("close", () => sockets.delete(socket));
    socket.on("error", () => socket.destroy());
    if (peer) {
      failure = true;
      socket.destroy();
      return;
    }
    peer = socket;
    let pending = Buffer.alloc(0);
    socket.on("data", (chunk) => {
      try {
        assert.ok(pending.length + chunk.length <= 4096);
        pending = Buffer.concat([pending, chunk]);
        while (pending.length >= 2) {
          let offset = 1;
          let length = 0;
          let multiplier = 1;
          let byte;
          do {
            if (offset >= pending.length) return;
            byte = pending[offset++];
            length += (byte & 127) * multiplier;
            multiplier *= 128;
            assert.ok(multiplier <= 128 ** 4 && length <= 4096);
          } while (byte & 128);
          if (pending.length < offset + length) return;
          const header = pending[0];
          const body = pending.subarray(offset, offset + length);
          pending = pending.subarray(offset + length);
          if (step === 0) {
            assert.equal(header, 0x10);
            assert.equal(body.subarray(0, 10).toString("hex"), "00044d51545405c2000a");
            // 属性长度在固定 SDK 配置中小于 128 字节。
            let position = 11 + body[10];
            const readField = () => {
              const size = body.readUInt16BE(position);
              position += 2;
              const value = body.subarray(position, position + size).toString();
              position += size;
              return value;
            };
            assert.match(readField(), /^adui-gw-[0-9a-f-]{36}$/u);
            assert.equal(readField(), "lab-sparkplug-gateway");
            assert.ok(readField() === password, "实验连接凭据不匹配");
            assert.equal(position, body.length);
            step += 1;
            socket.write(Buffer.from("2003000000", "hex"));
          } else if (step === 1) {
            assert.equal(header, 0x82);
            assert.ok(body.readUInt16BE(0) > 0);
            assert.equal(body[2], 0);
            assert.deepEqual(
              body.subarray(3),
              Buffer.concat(topics.flatMap((topic) => [field(topic), Buffer.from([0x29])])),
            );
            step += 1;
            socket.write(
              packet(
                0x90,
                Buffer.concat([
                  body.subarray(0, 2),
                  Buffer.from([0, 1, 1, 1, 1, refuse ? 128 : 1]),
                ]),
              ),
            );
          } else if (header === 0x40) {
            assert.ok(body.length >= 2);
            assert.equal(body.readUInt16BE(0), 0x1234);
            assert.ok(body.length === 2 || body[2] === 0);
            acknowledged = true;
          } else if (header === 0xe0) {
            socket.end();
          } else {
            assert.fail("只读 SDK 发出非预期 MQTT 报文");
          }
        }
      } catch {
        failure = true;
        socket.destroy();
      }
    });
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen({ host: "127.0.0.1", port: 18884, exclusive: true }, resolve);
  });
  try {
    const { createSparkplugMqttLabGatewayDriver } =
      await import("../src/drivers/sparkplug-lab/sparkplug-mqtt-lab-driver.ts");
    const driver = createSparkplugMqttLabGatewayDriver("broker-local", password);
    try {
      await run(driver, (topic, retain) => {
        assert.equal(step, 2);
        assert.ok(peer && !peer.destroyed);
        peer.write(publish(topic, retain));
      });
      if (!refuse) {
        for (let index = 0; index < 100 && !acknowledged; index += 1) await delay(5);
        assert.equal(acknowledged, true, "必须收到 SDK 对死亡消息的实际确认");
      }
      assert.equal(step, 2);
    } finally {
      await driver.close();
    }
    assert.equal(failure, false, "实际 MQTT 对端不得收到非预期报文");
  } finally {
    for (const socket of sockets) socket.destroy();
    await new Promise((resolve) => server.close(resolve));
  }
}

void test(
  "Sparkplug B 真实 SDK 线上订阅、出生增量与 QoS 一死亡确认",
  { timeout: 15000 },
  async () => {
    await wirePeer(false, async (driver, send) => {
      const s = signal();
      await driver.connect(s);
      send(nodeBirth);
      send(deviceBirth);
      assert.deepEqual(await driver.read(s), expected(21));
      send(data);
      assert.deepEqual(await driver.read(s), expected(22));
      send(nodeDeath);
      assert.deepEqual(await driver.read(s), expected(null, "BAD"));
      await assert.rejects(driver.read(s), /发布会话已终止/u);
    });
  },
);

void test("Sparkplug B 真实 SDK 拒绝部分订阅授权且不建立采集会话", { timeout: 15000 }, async () => {
  await wirePeer(true, async (driver) => {
    await assert.rejects(driver.connect(signal()), /订阅连接已失效/u);
    await assert.rejects(driver.read(signal()), /订阅连接已失效/u);
  });
});
