import {
  assertGatewayTrustEmptyLabRequest,
  gatewayTrustEmptyLabErrorMessage,
  runGatewayTrustEmptyLab,
} from "./gateway-trust-db-lab.mjs";

async function main() {
  const args = process.argv.slice(2);
  assertGatewayTrustEmptyLabRequest(args, process.platform);
  const { createLocalDockerRunner } = await import("./docker-opcua-lab.mjs");
  const {
    preflightGatewayTrustDbHost,
    reserveGatewayTrustDbResources,
    createStoppedGatewayTrustDbContainer,
    classifyGatewayTrustStoppedCreationFailure,
    startGatewayTrustDbContainer,
    verifyRunningGatewayTrustDbContainer,
  } = await import("./gateway-trust-db-host.mjs");
  const { createGatewayTrustSecretLease } = await import("./gateway-trust-db-secrets.mjs");
  const { registerGatewayTrustDbInitial } = await import("./gateway-trust-db-initial-session.mjs");

  const report = await runGatewayTrustEmptyLab(args, process.platform, {
    createRunner: createLocalDockerRunner,
    preflight: (runner) => preflightGatewayTrustDbHost(runner.run),
    createLease: createGatewayTrustSecretLease,
    reserve: (runner) => reserveGatewayTrustDbResources(runner.run),
    createStopped: (runner, reserved) => createStoppedGatewayTrustDbContainer(runner.run, reserved),
    classifyStoppedFailure: classifyGatewayTrustStoppedCreationFailure,
    start: startGatewayTrustDbContainer,
    verifyRunning: verifyRunningGatewayTrustDbContainer,
    verifyInitial: registerGatewayTrustDbInitial,
  });
  process.stdout.write(JSON.stringify(report) + "\n");
}

try {
  await main();
} catch (error) {
  process.stderr.write(gatewayTrustEmptyLabErrorMessage(error) + "\n");
  process.exitCode = 1;
}
