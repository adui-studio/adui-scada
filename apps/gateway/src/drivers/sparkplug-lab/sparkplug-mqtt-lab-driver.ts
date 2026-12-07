import { connect } from "mqtt";
import type { ReadonlyGatewayDriver } from "../../readonly-driver.ts";
import { createSparkplugMqttLabSubscription } from "../mqtt/mqtt-lab-subscription.ts";
import { createSparkplugMqttReceiveDriver } from "./sparkplug-mqtt-receive-driver.ts";

/** 只读本机 MQTT 5 实验装配，不返回客户端或开放发布接口。 */
export function createSparkplugMqttLabGatewayDriver(
  profile: unknown,
  password: unknown,
): ReadonlyGatewayDriver {
  return createSparkplugMqttReceiveDriver(
    createSparkplugMqttLabSubscription(profile, password, connect),
  );
}
