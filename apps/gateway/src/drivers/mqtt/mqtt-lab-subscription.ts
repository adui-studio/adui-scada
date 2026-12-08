import { randomUUID } from "node:crypto";
import { Socket } from "node:net";
import type { IClientOptions, MqttClient, OnConnectCallback, OnMessageCallback } from "mqtt";
import { MQTT_LAB_TOPIC } from "./mqtt-lab-frame.ts";
import { SPARKPLUG_LAB_TOPICS } from "../sparkplug-lab/sparkplug-lab-frame.ts";
import type { MqttLabSubscription } from "./mqtt-lab-receive-driver.ts";

const CLOSE_TIMEOUT_MS = 2500;
type State = "IDLE" | "CONNECTING" | "SUBSCRIBING" | "READY" | "FAILED" | "CLOSED";
type Listener = Parameters<MqttLabSubscription["start"]>[0];
type ClientFactory = (url: string, options: IClientOptions) => MqttClient;

/** 固定实验订阅传输；手动连接保证先注册监听，内部工厂仅用于装配与测试。 */
export function createMqttLabSubscription(
  profile: unknown,
  password: unknown,
  createClient: ClientFactory,
): MqttLabSubscription {
  if (profile !== "local" && profile !== "docker") {
    throw new TypeError("MQTT 实验订阅 profile 无效");
  }
  const url = profile === "local" ? "mqtt://127.0.0.1:18883" : "mqtt://mqtt-broker:1883";
  return createFixedSubscription(url, "lab-gateway", [MQTT_LAB_TOPIC], password, createClient);
}

/** 固定 Sparkplug 实验与既有遥测 Broker、身份和主题隔离。 */
export function createSparkplugMqttLabSubscription(
  profile: unknown,
  password: unknown,
  createClient: ClientFactory,
): MqttLabSubscription {
  if (profile !== "broker-local" && profile !== "broker-docker") {
    throw new TypeError("Sparkplug B 实验订阅 profile 无效");
  }
  const url =
    profile === "broker-local" ? "mqtt://127.0.0.1:18884" : "mqtt://sparkplug-broker:1883";
  return createFixedSubscription(
    url,
    "lab-sparkplug-gateway",
    Object.values(SPARKPLUG_LAB_TOPICS),
    password,
    createClient,
  );
}

/** 私有装配入口：参数只来自上述静态实验定义。 */
function createFixedSubscription(
  url: string,
  username: string,
  topics: readonly string[],
  password: unknown,
  createClient: ClientFactory,
): MqttLabSubscription {
  if (
    typeof password !== "string" ||
    !/^[A-Za-z0-9_-]{43}$/u.test(password) ||
    password.length !== 43
  ) {
    throw new TypeError("MQTT 实验凭据格式无效");
  }
  let state: State = "IDLE";
  let listener: Listener | null = null;
  let client: MqttClient | null = null;
  let closing: Promise<void> | null = null;

  function fail(): void {
    if (state === "FAILED" || state === "CLOSED") return;
    state = "FAILED";
    listener?.failed();
    listener = null;
  }

  const onConnect: OnConnectCallback = (packet) => {
    if (state === "FAILED" || state === "CLOSED") return;
    if (
      state !== "CONNECTING" ||
      !client ||
      packet.reasonCode !== 0 ||
      packet.sessionPresent !== false
    ) {
      fail();
      return;
    }
    state = "SUBSCRIBING";
    try {
      const filter = topics.length === 1 ? topics[0]! : [...topics];
      client.subscribe(filter, { qos: 1, rap: true, rh: 2 }, (error, granted, ack) => {
        if (state === "FAILED" || state === "CLOSED") return;
        if (
          state !== "SUBSCRIBING" ||
          error ||
          granted?.length !== topics.length ||
          topics.some(
            (topic, index) => granted[index]?.topic !== topic || granted[index]?.qos !== 1,
          ) ||
          ack?.cmd !== "suback" ||
          ack.granted.length !== topics.length ||
          topics.some((_, index) => ack.granted[index] !== 1)
        ) {
          fail();
          return;
        }
        state = "READY";
        listener?.ready();
      });
    } catch {
      fail();
    }
  };

  const onMessage: OnMessageCallback = (topic, payload, packet) => {
    if (state === "FAILED" || state === "CLOSED") return;
    if (
      (state !== "SUBSCRIBING" && state !== "READY") ||
      packet.topic !== topic ||
      !topics.includes(topic)
    ) {
      fail();
      return;
    }
    listener?.message(topic, payload, packet.qos, packet.retain !== false);
  };

  function detach(current: MqttClient): void {
    current.off("connect", onConnect);
    current.off("message", onMessage);
    current.off("error", fail);
    current.off("close", fail);
    current.off("disconnect", fail);
    current.off("offline", fail);
    current.off("reconnect", fail);
  }

  /** SDK 结束回调可能早于 TCP close；两者均确认才允许共享运行器重建会话。 */
  async function closeClient(current: MqttClient): Promise<void> {
    const socket = current.stream;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let removeClose = (): void => undefined;
    try {
      if (!(socket instanceof Socket)) throw new Error("MQTT 实验 TCP 连接未确认");
      const socketClosed = new Promise<void>((resolve) => {
        if (socket.closed) {
          resolve();
          return;
        }
        const onClose = () => resolve();
        socket.once("close", onClose);
        removeClose = () => {
          socket.off("close", onClose);
        };
      });
      await Promise.race([
        Promise.all([current.endAsync(true), socketClosed]),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error("MQTT 实验 TCP 关闭超时")), CLOSE_TIMEOUT_MS);
        }),
      ]);
    } catch {
      try {
        socket?.destroy();
      } catch {
        throw new Error("MQTT 实验 TCP 强制释放失败");
      }
      throw new Error("MQTT 实验 SDK 或 TCP 资源未确认关闭");
    } finally {
      clearTimeout(timer);
      removeClose();
      detach(current);
    }
  }

  return {
    start(nextListener): void {
      if (state !== "IDLE") throw new Error("MQTT 实验订阅不能重复启动");
      state = "CONNECTING";
      listener = nextListener;
      try {
        const current = createClient(url, {
          protocolVersion: 5,
          clientId: `adui-gw-${randomUUID()}`,
          username,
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
          log: () => undefined,
        });
        client = current;
        current.on("connect", onConnect);
        current.on("message", onMessage);
        current.on("error", fail);
        current.on("close", fail);
        current.on("disconnect", fail);
        current.on("offline", fail);
        current.on("reconnect", fail);
        current.connect();
      } catch {
        fail();
      }
    },
    close(): Promise<void> {
      if (closing) return closing;
      state = "CLOSED";
      listener = null;
      closing = client ? closeClient(client) : Promise.resolve();
      return closing;
    },
  };
}
