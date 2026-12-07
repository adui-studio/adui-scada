import { readFile } from "node:fs/promises";
import process from "node:process";
import { runMqttLabPublisher } from "./publisher.mjs";

if (process.argv.length !== 2) {
  process.stderr.write("MQTT 模拟发布端不接受额外参数。\n");
  process.exit(1);
}

const stop = new AbortController();
const requestStop = () => stop.abort();
process.once("SIGINT", requestStop);
process.once("SIGTERM", requestStop);

try {
  const password = await readFile("/run/secrets/scada_mqtt_publisher_password", "utf8");
  await runMqttLabPublisher("docker", password, stop.signal);
} catch {
  process.stderr.write("MQTT 模拟发布端执行失败。\n");
  process.exitCode = 1;
} finally {
  process.off("SIGINT", requestStop);
  process.off("SIGTERM", requestStop);
}
