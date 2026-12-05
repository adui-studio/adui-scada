import { readFile } from "node:fs/promises";
import process from "node:process";
import { connect } from "mqtt";
import { runMqttLabAclProbe } from "./acl-probe.mjs";

try {
  if (process.argv.length !== 2) throw new Error("MQTT ACL 实验不接受额外参数");
  const publisherPassword = await readFile("/run/secrets/scada_mqtt_publisher_password", "utf8");
  const gatewayPassword = await readFile("/run/secrets/scada_mqtt_gateway_password", "utf8");
  const aclVerification = await runMqttLabAclProbe(connect, publisherPassword, gatewayPassword);
  process.stdout.write(
    JSON.stringify({ mode: "SIMULATION", transport: "MQTT", aclVerification }) + "\n",
  );
} catch {
  process.stderr.write("MQTT ACL 实验未通过。\n");
  process.exitCode = 1;
}
