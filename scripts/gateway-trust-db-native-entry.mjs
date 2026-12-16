// 固定一次性隔离探针：不读取口令、不连接数据库、不执行外部命令。
const ready = "GATEWAY_TRUST_NATIVE_TOOL_READY\n";
const finish = Buffer.from("GATEWAY_TRUST_NATIVE_TOOL_FINISH\n", "ascii");
const done = "GATEWAY_TRUST_NATIVE_TOOL_DONE\n";

/** @param {string} marker 固定输出标记。 */
function writeMarker(marker) {
  return new Promise((resolve, reject) => {
    process.stdout.write(marker, (error) => {
      if (error) reject(error);
      else resolve(undefined);
    });
  });
}

if (process.argv.length !== 2) {
  process.exitCode = 1;
} else {
  // 整次预算覆盖输入、输出与等待 EOF；未知输入不能延长寿命。
  const timer = setTimeout(() => process.exit(1), 15000);
  process.stdout.on("error", () => process.exit(1));
  process.stdin.on("error", () => process.exit(1));
  try {
    await writeMarker(ready);
    let offset = 0;
    for await (const chunk of process.stdin) {
      if (
        !Buffer.isBuffer(chunk) ||
        offset + chunk.length > finish.length ||
        !chunk.equals(finish.subarray(offset, offset + chunk.length))
      ) {
        throw new Error("可信采集固定工具输入不匹配");
      }
      offset += chunk.length;
    }
    if (offset !== finish.length) throw new Error("可信采集固定工具输入未完整结束");
    await writeMarker(done);
  } catch {
    process.exitCode = 1;
  } finally {
    clearTimeout(timer);
    process.stdin.destroy();
  }
}
