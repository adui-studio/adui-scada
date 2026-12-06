import process from "node:process";
import {
  assertMultiprotocolConnectionFaultConfirmation,
  formatMultiprotocolAclFailure,
  runMultiprotocolConnectionFaultCheck,
} from "./docker-multiprotocol-lab-stopped.mjs";

try {
  const source = assertMultiprotocolConnectionFaultConfirmation(process.argv.slice(2));
  const { createLocalDockerRunner } = await import("./docker-opcua-lab.mjs");
  const { reviewLocalMqttBrokerAdmission } = await import("./docker-mqtt-lab-admission.mjs");
  const { preflightMultiprotocolLab, validateMultiprotocolPreflightConfig } =
    await import("./docker-multiprotocol-lab-preflight.mjs");
  const { createMqttLabSecretLease } = await import("./docker-mqtt-lab-session.mjs");
  const { run } = createLocalDockerRunner();
  const result = runMultiprotocolConnectionFaultCheck(
    run,
    {
      review: reviewLocalMqttBrokerAdmission,
      preflight: () => preflightMultiprotocolLab(run, reviewLocalMqttBrokerAdmission),
      validateFixed: validateMultiprotocolPreflightConfig,
      createLease: createMqttLabSecretLease,
    },
    source,
  );
  process.stdout.write(JSON.stringify(result) + "\n");
} catch (error) {
  process.stderr.write(formatMultiprotocolAclFailure(error));
  process.exitCode = 1;
}
