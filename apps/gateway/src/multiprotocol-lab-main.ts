import { write } from "node:fs";
import { readFile } from "node:fs/promises";
import process from "node:process";
import { GatewayAcquisitionHost } from "./acquisition-host.ts";
import { createGatewayAdapter } from "./adapter-registry.ts";
import { createModbusLabCatalog } from "./drivers/modbus/modbus-lab-catalog.ts";
import { createMqttLabCatalog } from "./drivers/mqtt/mqtt-lab-catalog.ts";
import { createMultiprotocolLab } from "./multiprotocol-lab.ts";
import { createSyntheticGatewayCatalog } from "./synthetic-driver.ts";

/** 通过固定启动脚本提供的 fd 3 写入完整证据；普通 stdout/stderr 不进入证据通道。 */
async function writeRecord(line: string): Promise<void> {
  const bytes = Buffer.from(line + "\n", "utf8");
  let offset = 0;
  while (offset < bytes.length) {
    const count = await new Promise<number>((resolve, reject) => {
      write(3, bytes, offset, bytes.length - offset, null, (error, written) => {
        if (error) reject(error);
        else resolve(written);
      });
    });
    if (count <= 0) throw new Error("三协议实验输出未能继续写入");
    offset += count;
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
  // 仅供后续受控 Docker 联合编排调用；显式参数不是网络隔离或启动授权证明。
  if (
    process.platform !== "linux" ||
    process.argv.length !== 3 ||
    process.argv[2] !== "--confirm-multiprotocol-lab"
  ) {
    throw new Error("三协议实验 Gateway 仅接受固定 Linux 实验入口");
  }
  const password = await readFile("/run/secrets/scada_mqtt_gateway_password", "utf8");
  if (!/^[A-Za-z0-9_-]{43}$/u.test(password)) throw new Error("三协议实验 MQTT 凭据无效");
  const lab = createMultiprotocolLab(
    {
      opcua: createSyntheticGatewayCatalog(),
      modbus: createModbusLabCatalog(),
      mqtt: createMqttLabCatalog(),
    },
    (sourceId) =>
      sourceId === "mqtt"
        ? createGatewayAdapter({ protocol: sourceId, profile: "docker" }, password)
        : createGatewayAdapter({ protocol: sourceId, profile: "docker" }),
  );
  host = new GatewayAcquisitionHost(lab.sources, 3);
  if (interrupted) host.stop();
  const results = await host.run();
  const { records, verification } = lab.finish(results, interrupted);
  if (verification.quarantined) {
    process.stderr.write("三协议实验存在未确认资源，隔离进程将退出。\n");
    process.exit(1);
  }
  for (const line of records) await writeRecord(line);
  // 输出期间的取消也不得报告成功。
  if (interrupted) throw new Error("三协议实验输出已取消");
  await writeRecord(
    JSON.stringify({ mode: "SIMULATION", transport: "MULTIPROTOCOL", verification }),
  );
  if (verification.status !== "PASS" || interrupted) process.exitCode = 1;
} catch {
  process.stderr.write("三协议实验 Gateway 未通过。\n");
  process.exitCode = 1;
} finally {
  process.off("SIGINT", stop);
  process.off("SIGTERM", stop);
}
