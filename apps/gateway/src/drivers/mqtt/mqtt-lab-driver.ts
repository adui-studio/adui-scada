import { connect } from "mqtt";
import type { ReadonlyGatewayDriver } from "../../readonly-driver.ts";
import { MqttLabReceiveDriver } from "./mqtt-lab-receive-driver.ts";
import { createMqttLabSubscription } from "./mqtt-lab-subscription.ts";

/** 静态实验装配，不返回 SDK Client，也不开放任意地址、订阅或发布接口。 */
export function createMqttLabGatewayDriver(
  profile: unknown,
  password: unknown,
): ReadonlyGatewayDriver {
  return new MqttLabReceiveDriver(createMqttLabSubscription(profile, password, connect));
}
