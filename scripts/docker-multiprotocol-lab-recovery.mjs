import process from "node:process";
import {
  assertMultiprotocolRecoveryConfirmation,
  formatMultiprotocolAclFailure,
  runMultiprotocolRecoveryCheck,
} from "./docker-multiprotocol-lab-stopped.mjs";

try {
  assertMultiprotocolRecoveryConfirmation(process.argv.slice(2));
  const { createLocalDockerRunner } = await import("./docker-opcua-lab.mjs");
  const { reviewLocalMqttBrokerAdmission } = await import("./docker-mqtt-lab-admission.mjs");
  const { preflightMultiprotocolLab, validateMultiprotocolPreflightConfig } =
    await import("./docker-multiprotocol-lab-preflight.mjs");
  const { createMqttLabSecretLease } = await import("./docker-mqtt-lab-session.mjs");
  const { run } = createLocalDockerRunner();
  const result = runMultiprotocolRecoveryCheck(run, {
    review: reviewLocalMqttBrokerAdmission,
    preflight: () => preflightMultiprotocolLab(run, reviewLocalMqttBrokerAdmission),
    validateFixed: validateMultiprotocolPreflightConfig,
    createLease: createMqttLabSecretLease,
  });
  process.stdout.write(JSON.stringify(result) + "\n");
} catch (error) {
  process.stderr.write(formatMultiprotocolAclFailure(error));
  process.exitCode = 1;
}
