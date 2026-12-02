import { write } from "node:fs";
import process from "node:process";
import { LOCAL_GATEWAY_SCHEDULE, ScheduledGateway } from "./scheduled-gateway.ts";
import { SyntheticGatewayDriver } from "./synthetic-driver.ts";
import { SYNTHETIC_GATEWAY_BATCH_COUNT } from "./synthetic-gateway.ts";
import type { SyntheticGatewayRecord } from "./synthetic-gateway.ts";

/** 逐次等待实际写入回调，避免同步标准输出阻塞事件循环。 */
async function writeRecord(record: SyntheticGatewayRecord, signal: AbortSignal): Promise<void> {
  const bytes = Buffer.from(JSON.stringify(record) + "\n", "utf8");
  let offset = 0;
  while (offset < bytes.length) {
    if (signal.aborted) throw new Error("模拟输出已取消");
    const written = await new Promise<number>((resolve, reject) => {
      write(1, bytes, offset, bytes.length - offset, null, (error, count) => {
        if (error) reject(error);
        else resolve(count);
      });
    });
    if (written <= 0) throw new Error("模拟输出未推进");
    offset += written;
  }
}

// 只允许显式本地持续模拟；不接收设备地址、凭据或任意配置。
const continuous = process.argv.length === 3 && process.argv[2] === "--continuous";
if (process.argv.length !== 2 && !continuous) {
  process.stderr.write("本地合成网关不接受额外参数。\n");
  process.exitCode = 1;
} else {
  const gateway = new ScheduledGateway(
    continuous
      ? LOCAL_GATEWAY_SCHEDULE
      : { ...LOCAL_GATEWAY_SCHEDULE, intervalMs: 0, batchLimit: SYNTHETIC_GATEWAY_BATCH_COUNT },
    () => new SyntheticGatewayDriver(),
    writeRecord,
  );
  const stop = () => gateway.stop();
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
  try {
    const result = await gateway.run();
    // 未释放的异步写入或驱动资源不得让隔离进程继续运行。
    if (result.quarantined) {
      const watchdog = setTimeout(() => process.exit(1), 100);
      const message = `本地合成网关已隔离：${result.code}/${result.cleanup}。\n`;
      write(2, message, () => {
        clearTimeout(watchdog);
        process.exit(1);
      });
    } else if (result.code !== "COMPLETED" && result.code !== "STOPPED") {
      process.stderr.write(`本地合成网关运行失败：${result.code}。\n`);
      process.exitCode = 1;
    }
  } catch {
    process.stderr.write("本地合成网关运行失败。\n");
    process.exitCode = 1;
  } finally {
    process.off("SIGINT", stop);
    process.off("SIGTERM", stop);
  }
}
