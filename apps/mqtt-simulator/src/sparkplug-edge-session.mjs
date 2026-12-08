import { Buffer } from "node:buffer";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { Socket } from "node:net";

const ROOT = "spBv1.0/ADuiLab";
const WILL_TOPIC = `${ROOT}/NDEATH/Node`;
const TIMEOUT_MS = 3000;
// 独立固定 Protobuf 金样：节点 bdSeq=7、液位 21 和 22、序号 0/1/2。
const BIRTH =
  "0880d095ffbc3112140a05626453657110011880d095ffbc312008580712230a144e6f646520436f6e74726f6c2f5265626972746810021880d095ffbc31200b70001800";
const DEVICE = "0881d095ffbc3112170a054c6576656c10031881d095ffbc312009650000a8411801";
const DATA = "0882d095ffbc31120e10031882d095ffbc31650000b0411802";
const DEATH = "120b0a05626453657120085807";

/** 固定实验身份与 Will；不接受外部目标、主题、载荷或重连参数。 */
export function createSparkplugEdgeConnection(password, profile = "broker-local") {
  if (profile !== "broker-local" && profile !== "broker-docker") {
    throw new TypeError("Sparkplug 实验发布端 profile 无效");
  }
  if (
    typeof password !== "string" ||
    password.length !== 43 ||
    !/^[A-Za-z0-9_-]{43}$/u.test(password)
  ) {
    throw new TypeError("Sparkplug 实验凭据格式无效");
  }
  return {
    url: profile === "broker-local" ? "mqtt://127.0.0.1:18884" : "mqtt://sparkplug-broker:1883",
    options: {
      protocolVersion: 5,
      clientId: `adui-edge-${randomUUID()}`,
      username: "lab-sparkplug-edge",
      password,
      clean: true,
      manualConnect: true,
      keepalive: 10,
      connectTimeout: TIMEOUT_MS,
      reconnectPeriod: 0,
      reconnectOnConnackError: false,
      resubscribe: false,
      queueQoSZero: false,
      socksProxy: "",
      properties: { sessionExpiryInterval: 0, maximumPacketSize: 4096, receiveMaximum: 4 },
      will: { topic: WILL_TOPIC, payload: Buffer.from(DEATH, "hex"), qos: 1, retain: false },
      log: () => undefined,
    },
  };
}

/** 本地截止只约束等待，不把迟到回调当成成功。 */
async function bounded(operation, signal) {
  let timer;
  let onAbort;
  try {
    return await Promise.race([
      Promise.resolve().then(() => {
        signal?.throwIfAborted();
        return operation();
      }),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error("Sparkplug 实验操作超时")), TIMEOUT_MS);
        onAbort = () => reject(new Error("Sparkplug 实验操作已停止"));
        signal?.addEventListener("abort", onAbort, { once: true });
        if (signal?.aborted) onAbort();
      }),
    ]);
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", onAbort);
  }
}

/** SDK 结束与真实 TCP 关闭均确认后才返回；失败仍由调用方隔离。 */
async function closeClient(client, force) {
  const socket = client.stream;
  if (!(socket instanceof Socket)) throw new Error("Sparkplug 实验 TCP 资源未确认");
  let onClose;
  const closed = new Promise((resolve) => {
    if (socket.closed) resolve(undefined);
    else {
      onClose = () => resolve(undefined);
      socket.once("close", onClose);
    }
  });
  try {
    await bounded(() => Promise.all([client.endAsync(force), closed]));
  } finally {
    if (onClose) socket.off("close", onClose);
  }
}

/** 仅供受控装配与测试：观察屏障由可信调用方确认，QoS 0 回调不证明 Broker 交付。 */
export async function runSparkplugEdgeSession(
  password,
  mode,
  signal,
  observe,
  createClient,
  profile = "broker-local",
) {
  if (mode !== "graceful" && mode !== "will") throw new TypeError("Sparkplug 实验终止模式无效");
  if (typeof observe !== "function") throw new TypeError("Sparkplug 实验缺少观察屏障");
  const { url, options } = createSparkplugEdgeConnection(password, profile);
  if (signal.aborted) throw new Error("Sparkplug 实验已取消");
  let client;
  try {
    client = createClient(url, options);
  } catch {
    throw new Error("Sparkplug 实验 SDK 创建失败");
  }
  const lifetime = new AbortController();
  const stop = () => lifetime.abort();
  const events = ["error", "close", "disconnect", "offline", "reconnect"];
  const failures = [];
  let connects = 0;
  const onConnect = () => {
    connects += 1;
    if (connects !== 1) stop();
  };
  signal.addEventListener("abort", stop, { once: true });
  for (const event of events) client.on(event, stop);
  client.on("connect", onConnect);
  if (signal.aborted) stop();

  let stage = "连接";
  try {
    const [ack] = await bounded(() => {
      const ready = once(client, "connect", { signal: lifetime.signal });
      return Promise.all([ready, Promise.resolve().then(() => client.connect())]).then(
        ([args]) => args,
      );
    }, lifetime.signal);
    if (ack?.reasonCode !== 0 || ack.sessionPresent !== false || connects !== 1) {
      throw new Error("Sparkplug 实验连接确认无效");
    }
    const publish = (topic, hex) =>
      bounded(() => {
        if (!client.connected || connects !== 1) throw new Error("Sparkplug 实验连接已失效");
        return client.publishAsync(topic, Buffer.from(hex, "hex"), { qos: 0, retain: false });
      }, lifetime.signal);
    stage = "出生";
    await publish(`${ROOT}/NBIRTH/Node`, BIRTH);
    await publish(`${ROOT}/DBIRTH/Node/Device`, DEVICE);
    await bounded(() => observe("birth", lifetime.signal), lifetime.signal);
    stage = "增量";
    await publish(`${ROOT}/DDATA/Node/Device`, DATA);
    await bounded(() => observe("data", lifetime.signal), lifetime.signal);
    lifetime.signal.throwIfAborted();
  } catch {
    failures.push(new Error(`Sparkplug 实验${stage}阶段失败`));
  }

  stop();
  try {
    // 只有成功的正常结束发送 DISCONNECT；Will 模式由 TCP 异常关闭触发，绝不主动发布 NDEATH。
    await closeClient(client, mode === "will" || failures.length > 0);
  } catch {
    failures.push(new Error("Sparkplug 实验 SDK 或 TCP 未确认关闭"));
    try {
      client.stream?.destroy();
    } catch {
      failures.push(new Error("Sparkplug 实验 TCP 强制释放失败"));
    }
  } finally {
    signal.removeEventListener("abort", stop);
    client.off("connect", onConnect);
    for (const event of events) client.off(event, stop);
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, "Sparkplug 实验发布端发生多个故障");
  return Object.freeze({ mode, published: 3, socketClosed: true, willVerified: false });
}
