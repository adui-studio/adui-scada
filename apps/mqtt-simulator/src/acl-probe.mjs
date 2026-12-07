import { Buffer } from "node:buffer";
import { randomUUID } from "node:crypto";
import { Socket } from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import { createMqttLabFrame, MQTT_LAB_TOPIC } from "./fixture.mjs";

const ENDPOINT = "mqtt://mqtt-broker:1883";
const DENIED_TOPIC = "adui/lab/mqtt/denied/v1";
const WILDCARD = "adui/lab/mqtt/#";
const TIMEOUT_MS = 3000;
const OBSERVATION_MS = 1000;
const NOT_AUTHORIZED = 135;
const AUTH_DENIALS = [134, NOT_AUTHORIZED];

function validToken(value) {
  return typeof value === "string" && value.length === 43 && /^[A-Za-z0-9_-]{43}$/u.test(value);
}

/** 单次操作有界，失败或取消均撤销计时器与本地监听。 */
async function bounded(action, signal) {
  let timer;
  let onAbort = () => undefined;
  try {
    return await Promise.race([
      Promise.resolve().then(() => {
        if (signal?.aborted) throw new Error("MQTT ACL 实验连接已失效");
        return action();
      }),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error("MQTT ACL 实验操作超时")), TIMEOUT_MS);
        onAbort = () => reject(new Error("MQTT ACL 实验连接已失效"));
        signal?.addEventListener("abort", onAbort, { once: true });
        if (signal?.aborted) onAbort();
      }),
    ]);
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", onAbort);
  }
}

/** SDK 结束回调与底层 TCP close 都必须确认；失败仅尝试强制销毁并拒绝成功。 */
async function closeClient(client) {
  const socket = client.stream;
  if (!(socket instanceof Socket)) throw new Error("MQTT ACL 实验未确认 TCP 资源");
  let onClose = () => undefined;
  try {
    await bounded(() => {
      const closed = new Promise((resolve) => {
        if (socket.closed) resolve(undefined);
        else {
          onClose = () => resolve(undefined);
          socket.once("close", onClose);
        }
      });
      return Promise.all([client.endAsync(true), closed]);
    });
  } catch {
    socket.destroy();
    throw new Error("MQTT ACL 实验未确认连接关闭");
  } finally {
    socket.off("close", onClose);
  }
}

function assertPacket(packet, command) {
  if (
    packet?.cmd !== command ||
    !Number.isInteger(packet.messageId) ||
    packet.messageId < 1 ||
    packet.messageId > 65535
  ) {
    throw new Error("MQTT ACL 实验缺少有效协议确认");
  }
}

/** 仅实验探针内部使用，不向生产 Gateway 暴露 Publish 或任意目标。 */
async function withClient(createClient, identity, expectDenied, onMessage, operation) {
  const client = createClient(ENDPOINT, {
    protocolVersion: 5,
    clientId: "adui-acl-" + randomUUID(),
    ...identity,
    clean: true,
    manualConnect: true,
    keepalive: 10,
    connectTimeout: TIMEOUT_MS,
    reconnectPeriod: 0,
    reconnectOnConnackError: false,
    resubscribe: false,
    queueQoSZero: false,
    socksProxy: "",
    properties: { sessionExpiryInterval: 0, maximumPacketSize: 4096 },
    log: () => undefined,
  });
  const fault = new AbortController();
  let reason = null;
  let closing = false;
  let connected = false;
  let ready = () => undefined;
  const handshake = new Promise((resolve) => {
    ready = resolve;
  });
  const fail = () => {
    if (!closing && !(expectDenied && AUTH_DENIALS.includes(reason))) fault.abort();
  };
  const onPacket = (packet) => {
    if (closing || packet?.cmd !== "connack") return;
    if (reason !== null || packet.sessionPresent !== false) {
      fault.abort();
      return;
    }
    reason = packet.reasonCode;
    if (expectDenied && AUTH_DENIALS.includes(reason)) ready(reason);
    else if (expectDenied || reason !== 0) fault.abort();
    else if (packet.properties?.maximumQoS !== 1 || packet.properties?.retainAvailable !== false) {
      fault.abort();
    }
  };
  const onConnect = () => {
    if (closing) return;
    if (expectDenied || connected || reason !== 0) fault.abort();
    else {
      connected = true;
      ready(0);
    }
  };
  const message = (topic, payload, packet) => {
    if (!closing && (!connected || !onMessage(topic, payload, packet))) fault.abort();
  };
  const events = [
    ["packetreceive", onPacket],
    ["connect", onConnect],
    ["message", message],
    ["error", fail],
    ["close", fail],
    ["disconnect", fail],
    ["offline", fail],
    ["reconnect", fail],
  ];
  for (const [event, handler] of events) client.on(event, handler);
  const guard = (action) => bounded(action, fault.signal);
  let output;
  let operationFailed = false;
  let cleanupFailed = false;
  try {
    const code = await guard(() => {
      client.connect();
      return handshake;
    });
    output = await operation(client, guard, code);
    if (fault.signal.aborted || (!expectDenied && !client.connected)) {
      throw new Error("MQTT ACL 实验连接已失效");
    }
  } catch {
    operationFailed = true;
  }
  closing = true;
  try {
    await closeClient(client);
  } catch {
    cleanupFailed = true;
  } finally {
    for (const [event, handler] of events) client.off(event, handler);
  }
  if (operationFailed && cleanupFailed) throw new Error("MQTT ACL 实验操作及连接关闭失败");
  if (operationFailed) throw new Error("MQTT ACL 实验未取得所需协议证据");
  if (cleanupFailed) throw new Error("MQTT ACL 实验未确认连接关闭");
  return output;
}

async function subscribe(client, guard, topic, allowDenial) {
  return guard(
    () =>
      new Promise((resolve, reject) => {
        client.subscribe(topic, { qos: 1, nl: false, rap: true, rh: 2 }, (error, granted, ack) => {
          try {
            assertPacket(ack, "suback");
            const code = ack.granted?.length === 1 ? ack.granted[0] : null;
            if (
              (code === 1 &&
                !error &&
                granted?.length === 1 &&
                granted[0].topic === topic &&
                granted[0].qos === 1) ||
              (allowDenial && code === NOT_AUTHORIZED && error?.packet === ack)
            ) {
              resolve(code);
            } else reject(new Error("MQTT ACL 实验订阅确认无效"));
          } catch {
            reject(new Error("MQTT ACL 实验订阅确认无效"));
          }
        });
      }),
  );
}

async function publish(client, guard, topic, payload, expected) {
  let messageId = null;
  let acknowledgment = null;
  let invalid = false;
  const sent = (packet) => {
    if (packet?.cmd !== "publish") return;
    if (
      messageId !== null ||
      packet.topic !== topic ||
      packet.qos !== 1 ||
      packet.retain !== false ||
      !Buffer.isBuffer(packet.payload) ||
      !packet.payload.equals(payload)
    ) {
      invalid = true;
      return;
    }
    messageId = packet.messageId;
  };
  const received = (packet) => {
    if (packet?.cmd !== "puback") return;
    if (acknowledgment !== null || messageId === null || packet.messageId !== messageId)
      invalid = true;
    else acknowledgment = packet;
  };
  client.on("packetsend", sent);
  client.on("packetreceive", received);
  try {
    return await guard(
      () =>
        new Promise((resolve, reject) => {
          client.publish(topic, payload, { qos: 1, retain: false }, (error, packet) => {
            try {
              assertPacket(acknowledgment, "puback");
              const code = acknowledgment.reasonCode ?? 0;
              // MQTT.js 成功回调可能返回已移除的原 PUBLISH；协议确认以实际收到的 PUBACK 为准。
              if (
                invalid ||
                packet?.messageId !== messageId ||
                code !== expected ||
                (expected === 0 ? error : error?.code !== expected)
              ) {
                reject(new Error("MQTT ACL 实验发布确认无效"));
              } else resolve(code);
            } catch {
              reject(new Error("MQTT ACL 实验发布确认无效"));
            }
          });
        }),
    );
  } finally {
    client.off("packetsend", sent);
    client.off("packetreceive", received);
  }
}

/** 固定隔离实验角色验证；调用者须先完成镜像及网络启动准入。 */
export async function runMqttLabAclProbe(createClient, publisherPassword, gatewayPassword) {
  if (
    !validToken(publisherPassword) ||
    !validToken(gatewayPassword) ||
    publisherPassword === gatewayPassword
  ) {
    throw new TypeError("MQTT ACL 实验凭据无效");
  }
  const publisherIdentity = { username: "lab-publisher", password: publisherPassword };
  const gatewayIdentity = { username: "lab-gateway", password: gatewayPassword };
  const wrong = (gatewayPassword[0] === "A" ? "B" : "A") + gatewayPassword.slice(1);
  const anonymous = await withClient(
    createClient,
    {},
    true,
    () => false,
    (_, __, code) => code,
  );
  const wrongPassword = await withClient(
    createClient,
    { ...gatewayIdentity, password: wrong },
    true,
    () => false,
    (_, __, code) => code,
  );
  const payload = Buffer.from(JSON.stringify(createMqttLabFrame(randomUUID(), 1)));
  const deniedPayload = Buffer.from(JSON.stringify(createMqttLabFrame(randomUUID(), 1)));
  let count = 0;
  let resolveReceived = () => undefined;
  const received = new Promise((resolve) => {
    resolveReceived = resolve;
  });
  const observe = (topic, value, packet) => {
    if (
      count !== 0 ||
      topic !== MQTT_LAB_TOPIC ||
      !Buffer.isBuffer(value) ||
      !value.equals(payload) ||
      packet?.qos !== 1 ||
      packet.retain !== false
    )
      return false;
    count += 1;
    resolveReceived(undefined);
    return true;
  };
  const result = await withClient(
    createClient,
    gatewayIdentity,
    false,
    observe,
    async (gateway, guardGateway) => {
      const gatewaySubscribe = await subscribe(gateway, guardGateway, MQTT_LAB_TOPIC, false);
      return withClient(
        createClient,
        publisherIdentity,
        false,
        () => false,
        async (publisher, guardPublisher) => {
          const publisherSubscribe = await subscribe(
            publisher,
            guardPublisher,
            MQTT_LAB_TOPIC,
            true,
          );
          const wildcardSubscribe = await subscribe(publisher, guardPublisher, WILDCARD, true);
          const gatewayPublish = await publish(
            gateway,
            guardGateway,
            MQTT_LAB_TOPIC,
            deniedPayload,
            NOT_AUTHORIZED,
          );
          const publisherOtherTopic = await publish(
            publisher,
            guardPublisher,
            DENIED_TOPIC,
            deniedPayload,
            NOT_AUTHORIZED,
          );
          const authorizedPublish = await publish(
            publisher,
            guardPublisher,
            MQTT_LAB_TOPIC,
            payload,
            0,
          );
          await guardPublisher(() => guardGateway(() => received));
          // 必须在同次授权交付后继续观察；拒绝断线造成的假阴性。
          await guardPublisher(() => guardGateway(() => delay(OBSERVATION_MS)));
          return {
            gatewaySubscribe,
            publisherSubscribe,
            wildcardSubscribe,
            gatewayPublish,
            publisherOtherTopic,
            authorizedPublish,
          };
        },
      );
    },
  );
  return Object.freeze({
    status: "PASS",
    anonymous,
    wrongPassword,
    ...result,
    authorizedDeliveries: count,
    unauthorizedDeliveries: 0,
    observationMs: OBSERVATION_MS,
    cleanup: "CLOSED",
  });
}
