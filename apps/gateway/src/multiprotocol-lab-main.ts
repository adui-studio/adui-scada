import { write } from "node:fs";
import { readFile } from "node:fs/promises";
import process from "node:process";
import { GatewayAcquisitionHost } from "./acquisition-host.ts";
import { createGatewayAdapter } from "./adapter-registry.ts";
import { createModbusLabCatalog } from "./drivers/modbus/modbus-lab-catalog.ts";
import { createMqttLabCatalog } from "./drivers/mqtt/mqtt-lab-catalog.ts";
import { createMultiprotocolLab } from "./multiprotocol-lab.ts";
import { createMultiprotocolProgressWriter } from "./multiprotocol-lab-progress.ts";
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

const confirmation = process.argv[2];
const connectionFaultSource =
  confirmation === "--confirm-multiprotocol-fault-opcua"
    ? "opcua"
    : confirmation === "--confirm-multiprotocol-fault-modbus"
      ? "modbus"
      : confirmation === "--confirm-multiprotocol-fault-mqtt"
        ? "mqtt"
        : undefined;

const readFaultSource =
  confirmation === "--confirm-multiprotocol-read-fault-opcua"
    ? "opcua"
    : confirmation === "--confirm-multiprotocol-read-fault-modbus"
      ? "modbus"
      : confirmation === "--confirm-multiprotocol-read-fault-mqtt"
        ? "mqtt"
        : undefined;
const faultSource = connectionFaultSource ?? readFaultSource;
const progress =
  readFaultSource === undefined ? null : createMultiprotocolProgressWriter(writeRecord);
let acceptingHostAction = false;

let host: GatewayAcquisitionHost | null = null;
let interrupted = false;
const stop = (): void => {
  interrupted = true;
  if (faultSource !== undefined) process.exitCode = 2;
  host?.stop();
};
process.once("SIGINT", stop);
process.once("SIGTERM", stop);
const acknowledgeHostAction = (): void => {
  if (!progress || !acceptingHostAction || interrupted) {
    stop();
    return;
  }
  void progress.mark().catch(stop);
};
if (progress) process.on("SIGUSR2", acknowledgeHostAction);

try {
  // 仅供后续受控 Docker 联合编排调用；显式参数不是网络隔离或启动授权证明。
  if (
    process.platform !== "linux" ||
    process.argv.length !== 3 ||
    (confirmation !== "--confirm-multiprotocol-lab" && faultSource === undefined)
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
  // 仅专项入口实时输出；原正常及连接故障记录数和顺序不变。
  const sources = progress
    ? lab.sources.map((source) => ({
        ...source,
        emit: async (batch: Parameters<typeof source.emit>[0], signal: AbortSignal) => {
          await source.emit(batch, signal);
          await progress.batch(source.sourceId, batch, signal);
        },
      }))
    : lab.sources;
  host = new GatewayAcquisitionHost(sources, 3);
  if (interrupted) host.stop();
  acceptingHostAction = true;
  const results = await host.run();
  acceptingHostAction = false;
  const { records, verification, faultRecords } = lab.finish(
    results,
    interrupted,
    faultSource,
    progress ? "READ_FAILURE" : "CONNECT_FAILURE",
  );
  if (verification.quarantined) {
    process.stderr.write("三协议实验存在未确认资源，隔离进程将退出。\n");
    process.exit(faultSource === undefined ? 1 : 2);
  }
  if (faultSource !== undefined) {
    // 仅经完整独立故障契约验证后输出；退出 1 表示采集失败，退出 2 表示专项异常。
    const expectedLength = progress
      ? faultRecords.length >= 41 && faultRecords.length <= 57
      : faultRecords.length === 39;
    if (!expectedLength || interrupted) {
      throw new Error("三协议故障未取得完整独立证据");
    }
    if (progress) await progress.seal();
    for (const line of faultRecords) {
      if (interrupted) throw new Error("三协议实验输出已取消");
      await writeRecord(line);
    }
    if (interrupted) throw new Error("三协议实验输出已取消");
    process.exitCode = 1;
  } else {
    for (const line of records) await writeRecord(line);
    // 输出期间的取消也不得报告成功。
    if (interrupted) throw new Error("三协议实验输出已取消");
    await writeRecord(
      JSON.stringify({ mode: "SIMULATION", transport: "MULTIPROTOCOL", verification }),
    );
    if (verification.status !== "PASS" || interrupted) process.exitCode = 1;
  }
} catch {
  process.stderr.write("三协议实验 Gateway 未通过。\n");
  process.exitCode = faultSource === undefined ? 1 : 2;
} finally {
  process.off("SIGINT", stop);
  process.off("SIGTERM", stop);
  if (progress) process.off("SIGUSR2", acknowledgeHostAction);
}
