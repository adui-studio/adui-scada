import { assertGatewayTrustDualOperationRequest } from "./gateway-trust-db-dual-approval.mjs";

async function main() {
  assertGatewayTrustDualOperationRequest(process.argv.slice(2), process.platform);
  const { runGatewayTrustDbDualLabApproved, gatewayTrustDbDualOperationErrorMessage } =
    await import("./gateway-trust-db-host.mjs");
  try {
    const report = await runGatewayTrustDbDualLabApproved();
    process.stdout.write(JSON.stringify(report) + "\n");
  } catch (error) {
    process.stderr.write(
      "可信采集双容器实验失败：" + gatewayTrustDbDualOperationErrorMessage(error) + "\n",
    );
    process.exitCode = 1;
  }
}

try {
  await main();
} catch {
  process.stderr.write(
    "可信采集双容器实验未执行：需要三项独立固定操作确认及 Windows 本机环境；内部诊断已脱敏\n",
  );
  process.exitCode = 1;
}
