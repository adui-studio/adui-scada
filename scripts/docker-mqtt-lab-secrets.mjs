import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { createMqttLabSecretLease } from "./docker-mqtt-lab-session.mjs";

const CONFIRMATION = "--confirm-secret-probe";
const PASSWORD = /^[A-Za-z0-9_-]{43}$/u;

class MqttSecretProbeError extends AggregateError {
  constructor(messages) {
    super(
      messages.map((message) => new Error(message)),
      "MQTT Windows 随机凭据验收未通过",
    );
    this.messages = Object.freeze([...messages]);
  }
}

/** 仅允许显式 Windows 主机权限验收，不提供 Docker 或启动入口。 */
export function assertSecretProbeConfirmation(args, platform = process.platform) {
  if (platform !== "win32" || args.length !== 1 || args[0] !== CONFIRMATION) {
    throw new Error("MQTT 随机凭据验收必须在 Windows 显式确认");
  }
}

function createWindowsSecretLease() {
  if (process.platform !== "win32") throw new Error("MQTT 随机凭据验收仅允许 Windows");
  return createMqttLabSecretLease();
}

/** 使用默认受保护租约，只报告格式、角色独立性及回收结果，不回显凭据。 */
export function runMqttLabSecretProbe(createLease = createWindowsSecretLease) {
  const failures = [];
  let lease;
  try {
    lease = createLease();
    const publisher = readFileSync(lease.paths.publisher, "utf8");
    const gateway = readFileSync(lease.paths.gateway, "utf8");
    if (
      publisher.length !== 43 ||
      gateway.length !== 43 ||
      !PASSWORD.test(publisher) ||
      !PASSWORD.test(gateway) ||
      publisher === gateway
    ) {
      throw new Error("MQTT 随机凭据不符合固定契约");
    }
  } catch {
    failures.push("MQTT 随机凭据租约或内容核验未通过");
    if (!lease) failures.push("MQTT 随机凭据租约未返回，需核对文件回收");
  }
  if (lease) {
    try {
      lease.release();
    } catch {
      failures.push("MQTT 随机凭据回收未确认");
    }
  }
  if (failures.length > 0) throw new MqttSecretProbeError(failures);
  return Object.freeze({
    status: "NTFS_SECRET_PASS",
    directoryProtected: true,
    roleFilesVerified: 2,
    credentialsDistinct: true,
    secretsReclaimed: true,
    dockerAccessVerified: false,
    brokerStarted: false,
    startupAdmitted: false,
  });
}

export function formatSecretProbeFailure(error) {
  if (error instanceof MqttSecretProbeError) {
    return "MQTT Windows 随机凭据验收未通过。\n" + error.messages.join("\n") + "\n";
  }
  return "MQTT 随机凭据验收未执行，请检查显式确认及 Windows 本机平台。\n";
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    assertSecretProbeConfirmation(process.argv.slice(2));
    process.stdout.write(JSON.stringify(runMqttLabSecretProbe()) + "\n");
  } catch (error) {
    process.stderr.write(formatSecretProbeFailure(error));
    process.exitCode = 1;
  }
}
