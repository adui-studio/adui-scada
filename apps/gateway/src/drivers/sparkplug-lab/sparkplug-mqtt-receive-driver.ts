import { Buffer } from "node:buffer";
import {
  MqttLabReceiveDriver,
  type MqttLabSubscription,
} from "../mqtt/mqtt-lab-receive-driver.ts";
import { SparkplugLabFrameGate } from "./sparkplug-lab-frame.ts";

/** 复用固定 MQTT 接收队列，死亡通知由 Sparkplug 报文门禁判定。 */
export function createSparkplugMqttReceiveDriver(
  transport: MqttLabSubscription,
  now?: () => number,
): MqttLabReceiveDriver {
  const gate = new SparkplugLabFrameGate();
  return new MqttLabReceiveDriver(transport, now, {
    get terminal() {
      return gate.terminal;
    },
    accept(topic, payload, qos, retain) {
      if (!Buffer.isBuffer(payload)) throw new TypeError("Sparkplug B 实验载荷必须为原始字节");
      return gate.accept(topic, payload, qos, retain);
    },
  });
}
