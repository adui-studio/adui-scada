import { write } from "node:fs";
import { readFile } from "node:fs/promises";
import process from "node:process";
import { GatewayAcquisitionHost } from "./acquisition-host.ts";
import { LOCAL_GATEWAY_SCHEDULE, type GatewayScheduleOptions } from "./acquisition-runner.ts";
import { createGatewayAdapter } from "./adapter-registry.ts";
import { createMqttLabCatalog } from "./drivers/mqtt/mqtt-lab-catalog.ts";
import { MqttLabEvidence, MQTT_LAB_BATCH_COUNT } from "./drivers/mqtt/mqtt-lab-evidence.ts";
import { MQTT_LAB_TAG_IDS } from "./drivers/mqtt/mqtt-lab-frame.ts";

const schedule: GatewayScheduleOptions = Object.freeze({
  ...LOCAL_GATEWAY_SCHEDULE,
  // 推送驱动等待读取下一帧，不增加固定轮询间隔，避免缓冲持续积压。
  intervalMs: 0,
  operationTimeoutMs: 4000,
  cancellationGraceMs: 500,
  maxRetries: 0,
  batchLimit: MQTT_LAB_BATCH_COUNT,
});

/** 完整写入 JSON 记录；输出失败由共享运行器处理。 */
async function writeRecord(record: unknown): Promise<void> {
  const bytes = Buffer.from(JSON.stringify(record) + "\n");
  let offset = 0;
  while (offset < bytes.length) {
    const written = await new Promise<number>((resolve, reject) => {
      write(1, bytes, offset, bytes.length - offset, null, (error, bytesWritten) => {
        if (error) reject(error);
        else resolve(bytesWritten);
      });
    });
    if (written <= 0) throw new Error("MQTT 实验输出未能继续写入");
    offset += written;
  }
}

let host: GatewayAcquisitionHost | null = null;
let interrupted = false;
const stop = (): void => {
  interrupted = true;
  host?.stop();
};
process.once("SIGINT", stop);
process.once("SIGTERM", stop);

try {
  if (process.argv.length !== 2) throw new Error("MQTT Gateway 实验不接受额外参数");
  const password = await readFile("/run/secrets/scada_mqtt_gateway_password", "utf8");
  const evidence = new MqttLabEvidence();
  host = new GatewayAcquisitionHost(
    [
      {
        sourceId: "mqtt",
        catalog: createMqttLabCatalog(),
        mappedTagIds: MQTT_LAB_TAG_IDS,
        schedule,
        createDriver: () => createGatewayAdapter({ protocol: "mqtt", profile: "docker" }, password),
        emit: async (batch, signal) => {
          if (signal.aborted) throw new Error("MQTT 实验输出已取消");
          evidence.accept(batch);
          await writeRecord({ mode: "SIMULATION", transport: "MQTT", batch });
        },
      },
    ],
    1,
  );
  if (interrupted) host.stop();
  const results = await host.run();
  const result =
    results.length === 1 && results[0]?.sourceId === "mqtt" ? results[0].result : undefined;
  if (result?.quarantined) {
    process.stderr.write("MQTT Gateway 存在未确认资源，实验进程将隔离退出。\n");
    process.exit(1);
  }
  const verification = evidence.finish(result, interrupted);
  await writeRecord({ mode: "SIMULATION", transport: "MQTT", verification });
  if (verification.status !== "PASS") process.exitCode = 1;
} catch {
  process.stderr.write("MQTT Gateway 实验失败。\n");
  process.exitCode = 1;
} finally {
  process.off("SIGINT", stop);
  process.off("SIGTERM", stop);
}
