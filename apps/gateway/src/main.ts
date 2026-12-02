import { randomUUID } from "node:crypto";
import { writeFileSync } from "node:fs";
import process from "node:process";
import { runSyntheticGateway } from "./synthetic-gateway.ts";

// 固定本地诊断入口，不接收设备地址、凭据、命令或自定义输出路径。
if (process.argv.length !== 2) {
  process.stderr.write("本地合成网关不接受额外参数。\n");
  process.exitCode = 1;
} else {
  try {
    await runSyntheticGateway(
      `simulation-${randomUUID()}`,
      (record) => {
        writeFileSync(1, JSON.stringify(record) + "\n");
      },
      new AbortController().signal,
    );
  } catch {
    process.stderr.write("本地合成网关运行失败。\n");
    process.exitCode = 1;
  }
}
