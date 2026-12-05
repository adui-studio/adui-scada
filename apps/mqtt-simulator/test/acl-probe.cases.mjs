import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { Socket } from "node:net";
import test from "node:test";
import { runMqttLabAclProbe } from "../src/acl-probe.mjs";
import { MQTT_LAB_TOPIC } from "../src/fixture.mjs";

const publisherPassword = "p".repeat(43);
const gatewayPassword = "g".repeat(43);
const deniedTopic = "adui/lab/mqtt/denied/v1";

function fixture(overrides = {}) {
  const clients = [];
  const calls = [];
  const makeClient = (url, options) => {
    assert.equal(url, "mqtt://mqtt-broker:1883");
    assert.equal(options.manualConnect, true);
    assert.equal(options.protocolVersion, 5);
    assert.equal(options.socksProxy, "");
    assert.equal(options.reconnectPeriod, 0);
    const client = new EventEmitter();
    client.on("error", () => undefined);
    client.stream = new Socket();
    client.connected = false;
    client.options = options;
    client.closed = 0;
    client.connect = () => {
      calls.push(["connect", options.username]);
      const allowed =
        (options.username === "lab-publisher" && options.password === publisherPassword) ||
        (options.username === "lab-gateway" && options.password === gatewayPassword);
      const reason =
        allowed ||
        overrides.acceptInvalid ||
        (options.username === "lab-gateway" && overrides.acceptWrongPassword)
          ? 0
          : 135;
      if (!allowed && overrides.noAuthAck) {
        client.emit("error", new Error("模拟连接失败"));
        return;
      }
      client.emit("packetreceive", {
        cmd: "connack",
        reasonCode: reason,
        sessionPresent: false,
        properties: { maximumQoS: 1, retainAvailable: overrides.retainAllowed ?? false },
      });
      if (reason === 0) {
        client.connected = true;
        client.emit("connect");
      } else client.emit("error", Object.assign(new Error("模拟认证拒绝"), { code: reason }));
    };
    client.subscribe = (topic, settings, callback) => {
      calls.push(["subscribe", options.username, topic]);
      assert.deepEqual(settings, { qos: 1, nl: false, rap: true, rh: 2 });
      const denied = options.username === "lab-publisher" && overrides.denySubscription;
      const code = denied ? 135 : 1;
      const ack = { cmd: "suback", messageId: 1, granted: [code] };
      const error = denied ? Object.assign(new Error("模拟订阅拒绝"), { packet: ack }) : null;
      callback(error, [{ topic, qos: code }], ack);
    };
    client.publish = (topic, payload, settings, callback) => {
      calls.push(["publish", options.username, topic]);
      assert.deepEqual(settings, { qos: 1, retain: false });
      const allowed = options.username === "lab-publisher" && topic === MQTT_LAB_TOPIC;
      const code = allowed || overrides.allowDeniedPublish ? 0 : 135;
      const error = code === 0 ? null : Object.assign(new Error("模拟发布拒绝"), { code });
      const sent = { cmd: "publish", messageId: 2, topic, payload, ...settings };
      const ack = { cmd: "puback", messageId: overrides.mismatchedAck ? 3 : 2, reasonCode: code };
      client.emit("packetsend", sent);
      if (allowed || !overrides.noPublishAck) client.emit("packetreceive", ack);
      callback(error, code === 0 ? sent : ack);
      if (allowed && !overrides.noDelivery) {
        const receiver = clients.find(
          (item) => item.connected && item.options.username === "lab-gateway",
        );
        receiver.emit("message", topic, payload, { qos: 1, retain: false });
        if (overrides.leak) client.emit("message", topic, payload, { qos: 1, retain: false });
        if (overrides.disconnect) {
          client.connected = false;
          client.emit("close");
        }
      }
    };
    client.endAsync = async (force) => {
      assert.equal(force, true);
      client.closed += 1;
      client.connected = false;
      client.stream.destroy();
      if (overrides.closeFailure) throw new Error("模拟关闭失败");
    };
    clients.push(client);
    return client;
  };
  return {
    clients,
    calls,
    run: () => runMqttLabAclProbe(makeClient, publisherPassword, gatewayPassword),
  };
}

function assertClosed(clients) {
  for (const client of clients) {
    assert.equal(client.closed, 1);
    assert.equal(client.stream.destroyed, true);
    assert.deepEqual(client.eventNames(), ["error"]);
    assert.equal(client.stream.listenerCount("close"), 0);
  }
}

void test("MQTT ACL 探针取得拒绝码、授权交付及同次零越权交付证据", async () => {
  const f = fixture();
  assert.deepEqual(await f.run(), {
    status: "PASS",
    anonymous: 135,
    wrongPassword: 135,
    gatewaySubscribe: 1,
    publisherSubscribe: 1,
    wildcardSubscribe: 1,
    gatewayPublish: 135,
    publisherOtherTopic: 135,
    authorizedPublish: 0,
    authorizedDeliveries: 1,
    unauthorizedDeliveries: 0,
    observationMs: 1000,
    cleanup: "CLOSED",
  });
  assert.equal(f.clients.length, 4);
  assert.equal(new Set(f.clients.map((client) => client.options.clientId)).size, 4);
  assert.deepEqual(
    f.calls.filter(([kind]) => kind === "publish"),
    [
      ["publish", "lab-gateway", MQTT_LAB_TOPIC],
      ["publish", "lab-publisher", deniedTopic],
      ["publish", "lab-publisher", MQTT_LAB_TOPIC],
    ],
  );
  assertClosed(f.clients);
});

void test("MQTT ACL 探针允许明确拒绝订阅但仍要求授权正向交付", async () => {
  const f = fixture({ denySubscription: true });
  const result = await f.run();
  assert.equal(result.publisherSubscribe, 135);
  assert.equal(result.wildcardSubscribe, 135);
  assert.equal(result.authorizedDeliveries, 1);
  assertClosed(f.clients);
});

void test("MQTT ACL 探针拒绝匿名成功及缺少认证拒绝报文", async () => {
  for (const options of [
    { acceptInvalid: true },
    { noAuthAck: true },
    { acceptWrongPassword: true },
  ]) {
    const f = fixture(options);
    await assert.rejects(f.run(), /未取得所需协议证据/u);
    assert.equal(f.clients.length, options.acceptWrongPassword ? 2 : 1);
    assertClosed(f.clients);
  }
});

void test("MQTT ACL 探针拒绝成功的越权发布及无实际 PUBACK 的拒绝", async () => {
  for (const options of [
    { allowDeniedPublish: true },
    { noPublishAck: true },
    { mismatchedAck: true },
  ]) {
    const f = fixture(options);
    await assert.rejects(f.run(), /未取得所需协议证据/u);
    assertClosed(f.clients);
  }
});

void test("MQTT ACL 探针拒绝越权交付、断线假阴性及不符合 Broker 能力", async () => {
  for (const options of [{ leak: true }, { disconnect: true }, { retainAllowed: true }]) {
    const f = fixture(options);
    await assert.rejects(f.run(), /未取得所需协议证据/u);
    assertClosed(f.clients);
  }
});

void test("MQTT ACL 探针未取得正向交付或确认关闭不得报告成功", async () => {
  const f = fixture({ noDelivery: true });
  await assert.rejects(f.run(), /未取得所需协议证据/u);
  assertClosed(f.clients);
  const failed = fixture({ closeFailure: true });
  await assert.rejects(failed.run(), /未确认连接关闭/u);
  assertClosed(failed.clients);
});

void test("MQTT ACL 探针在凭据无效时不得创建连接", async () => {
  let created = 0;
  const factory = () => {
    created += 1;
    assert.fail("非法凭据不得建立连接");
  };
  for (const [publisher, gateway] of [
    ["", gatewayPassword],
    [publisherPassword, publisherPassword],
    [publisherPassword, gatewayPassword + "\n"],
  ]) {
    await assert.rejects(runMqttLabAclProbe(factory, publisher, gateway), /凭据无效/u);
  }
  assert.equal(created, 0);
});
