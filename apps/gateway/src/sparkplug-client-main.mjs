import {
  createSparkplugClientObservation,
  runSparkplugClientMain,
} from "../../../scripts/sparkplug-client-session.mjs";

await runSparkplugClientMain("gateway", {
  async createGateway(password, mode, abort) {
    const { connect } = await import("mqtt");
    const { createSparkplugMqttLabSubscription } =
      await import("./drivers/mqtt/mqtt-lab-subscription.ts");
    const { createSparkplugMqttReceiveDriver } =
      await import("./drivers/sparkplug-lab/sparkplug-mqtt-receive-driver.ts");
    const observation = createSparkplugClientObservation(
      createSparkplugMqttLabSubscription("broker-docker", password, connect),
      mode,
      abort,
    );
    return {
      driver: createSparkplugMqttReceiveDriver(observation.transport),
      assertObserved: () => observation.assertObserved(),
    };
  },
});
