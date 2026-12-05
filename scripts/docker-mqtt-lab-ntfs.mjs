import { resolve } from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { createWindowsMqttNtfsGuard } from "./docker-mqtt-lab-ntfs-guard.mjs";

export { createWindowsMqttNtfsGuard };

const CONFIRMATION = "--confirm-ntfs-probe";
const STAGES = new Map([
  ["directory", "临时目录 ACL"],
  ["publisher", "发布端文件 ACL"],
  ["gateway", "网关文件 ACL"],
  ["complete", "双角色权限证据"],
]);

class MqttNtfsProbeError extends AggregateError {
  constructor(messages) {
    super(
      messages.map((message) => new Error(message)),
      "MQTT NTFS 占位验收未通过",
    );
    this.messages = Object.freeze([...messages]);
  }
}

/** 仅接受显式占位验收，不能被当作启动准入。 */
export function assertNtfsConfirmation(args) {
  if (args.length !== 1 || args[0] !== CONFIRMATION) {
    throw new Error("MQTT NTFS 必须显式确认占位验收");
  }
}

export function runMqttLabNtfsProbe(guard, createLease) {
  let lease;
  const failures = [];
  try {
    lease = createLease(guard);
    guard.assertComplete(lease.paths);
  } catch {
    let stage;
    try {
      stage = STAGES.get(guard.getStage());
    } catch {
      // 诊断不可用仍保留失败，后续回收不能被跳过。
    }
    failures.push("MQTT NTFS 占位租约或权限核验未通过");
    if (stage) failures.push("MQTT NTFS 核验阶段：" + stage);
    if (!lease) failures.push("MQTT NTFS 占位租约未返回，需核对文件回收");
  }
  if (lease) {
    try {
      lease.release();
    } catch {
      failures.push("MQTT NTFS 占位文件回收未确认");
    }
  }
  if (failures.length > 0) throw new MqttNtfsProbeError(failures);
  return Object.freeze({
    status: "NTFS_PLACEHOLDER_PASS",
    directoryProtected: true,
    roleFilesVerified: 2,
    placeholdersReclaimed: true,
    dockerAccessVerified: false,
    brokerStarted: false,
    startupAdmitted: false,
  });
}

/** 不回显原始 ACL、路径、SID 或第三方异常。 */
export function formatNtfsProbeFailure(error) {
  if (error instanceof MqttNtfsProbeError) {
    return "MQTT NTFS 占位验收未通过。\n" + error.messages.join("\n") + "\n";
  }
  return "MQTT NTFS 占位验收未执行，请检查显式确认及 Windows 本机平台。\n";
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    assertNtfsConfirmation(process.argv.slice(2));
    const guard = createWindowsMqttNtfsGuard();
    const { createMqttLabMountProbeLease } = await import("./docker-mqtt-lab-session.mjs");
    const result = runMqttLabNtfsProbe(guard, createMqttLabMountProbeLease);
    process.stdout.write(JSON.stringify(result) + "\n");
  } catch (error) {
    process.stderr.write(formatNtfsProbeFailure(error));
    process.exitCode = 1;
  }
}
