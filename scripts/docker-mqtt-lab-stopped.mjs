import { resolve } from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";

const CONFIRMATION = "--confirm-stopped-only";
const PREPARED = { verified: true, runningServices: [] };
const EMPTY = { containers: 0, networks: 0, volumes: 0 };

/** 仅允许维护者显式确认停止态准备，不接受其他命令或参数。 */
export function assertStoppedConfirmation(args) {
  if (!isDeepStrictEqual(args, [CONFIRMATION])) {
    throw new Error("MQTT Docker 停止态验收必须显式确认且不接受其他参数");
  }
}

/** 仅调用停止态准备与精确回收端口，不接入完整运行会话。 */
export async function runMqttLabStoppedCheck(port, createLease) {
  const failures = [];
  let lease;
  let entered = false;
  try {
    lease = createLease();
    entered = true;
    if (!isDeepStrictEqual(await port.prepareAndVerifyIsolation(lease.paths), PREPARED)) {
      throw new Error("MQTT Docker 停止态隔离未确认");
    }
  } catch {
    failures.push(new Error("MQTT Docker 停止态准备未通过"));
  }
  if (entered) {
    try {
      if (!isDeepStrictEqual(await port.cleanupOwnedResources(), EMPTY)) {
        throw new Error("MQTT Docker 停止态资源仍有残留");
      }
    } catch {
      failures.push(new Error("MQTT Docker 停止态资源回收未确认"));
    }
  }
  if (lease) {
    try {
      lease.release();
    } catch {
      failures.push(new Error("MQTT Docker 停止态占位文件回收未确认"));
    }
  }
  if (failures.length) throw new AggregateError(failures, "MQTT Docker 停止态验收未通过");
  return Object.freeze({
    status: "STOPPED_PREPARATION_PASS",
    serviceCount: 4,
    brokerStarted: false,
    startupAdmitted: false,
    resourcesReclaimed: true,
    placeholdersReclaimed: true,
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    assertStoppedConfirmation(process.argv.slice(2));
    const { createLocalMqttLabPreparation } = await import("./docker-mqtt-lab-prepare.mjs");
    const { createMqttLabMountProbeLease } = await import("./docker-mqtt-lab-session.mjs");
    const port = await createLocalMqttLabPreparation();
    const result = await runMqttLabStoppedCheck(port, createMqttLabMountProbeLease);
    process.stdout.write(JSON.stringify(result) + "\n");
  } catch (error) {
    if (error instanceof AggregateError) {
      // 仅本入口产生的固定诊断，第三方命令输出不回显。
      process.stderr.write("MQTT Docker 停止态验收或回收未通过。\n");
    } else {
      process.stderr.write("MQTT Docker 停止态验收未完成，请检查显式确认及本机 Docker。\n");
    }
    process.exitCode = 1;
  }
}
