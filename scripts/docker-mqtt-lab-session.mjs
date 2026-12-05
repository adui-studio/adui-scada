import { randomBytes } from "node:crypto";
import {
  closeSync,
  fstatSync,
  lstatSync,
  mkdtempSync,
  openSync,
  rmdirSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import process from "node:process";
import { isDeepStrictEqual } from "node:util";
import { validateMqttAclEvidence, validateMqttGatewayEvidence } from "./docker-mqtt-evidence.mjs";
import { createWindowsMqttNtfsGuard } from "./docker-mqtt-lab-ntfs-guard.mjs";

const PREFLIGHT = Object.freeze({
  status: "PREFLIGHT_PASS",
  serviceCount: 4,
  residualResources: false,
  brokerStarted: false,
  startupAdmitted: false,
});
const BROKER_ONLY = ["mqtt-broker"];
const NO_RESOURCES = Object.freeze({ containers: 0, networks: 0, volumes: 0 });

class MqttLabSessionError extends Error {}

function requireEvidence(actual, expected) {
  if (!isDeepStrictEqual(actual, expected)) throw new MqttLabSessionError("MQTT 实验证据未确认");
}

function sameIdentity(left, right) {
  return left.dev === right.dev && left.ino === right.ino;
}

/**
 * 角色文件共享独占创建与身份回收，不公开任意值写入入口。
 * @param {() => { publisher: string, gateway: string }} createValues 固定角色内容生成器。
 * @param {{ protectDirectory: (path: string) => void, verifyFile: (path: string) => void, assertComplete?: (paths: { publisher: string, gateway: string }) => void }} [guard] 权限核验端口。
 */
function createMqttLabFileLease(createValues, guard) {
  let directory;
  let identity;
  try {
    directory = mkdtempSync(join(tmpdir(), "adui-scada-mqtt-"));
    identity = lstatSync(directory, { bigint: true });
    if (!identity.isDirectory()) throw new MqttLabSessionError("MQTT 实验秘密目录无效");
  } catch {
    throw new MqttLabSessionError("MQTT 实验秘密目录创建或身份确认失败");
  }
  const files = new Map();
  let released = false;

  const release = () => {
    if (released) return;
    try {
      const current = lstatSync(directory, { bigint: true });
      if (!current.isDirectory() || !sameIdentity(current, identity)) {
        throw new MqttLabSessionError("MQTT 实验秘密目录身份已变化");
      }
    } catch {
      throw new MqttLabSessionError("MQTT 实验秘密目录未确认，禁止删除");
    }
    let failed = false;
    for (const [path, original] of files) {
      try {
        const current = lstatSync(path, { bigint: true });
        if (!current.isFile() || !sameIdentity(current, original)) {
          throw new MqttLabSessionError("MQTT 实验秘密文件身份已变化");
        }
        unlinkSync(path);
        files.delete(path);
      } catch {
        failed = true;
      }
    }
    try {
      // 仅移除本次空目录；未知文件或替换对象不做递归删除。
      rmdirSync(directory);
    } catch {
      failed = true;
    }
    if (failed) throw new MqttLabSessionError("MQTT 实验秘密文件回收未确认");
    released = true;
  };

  const descriptors = new Set();
  const assertDirectory = () => {
    const current = lstatSync(directory, { bigint: true });
    if (!current.isDirectory() || !sameIdentity(current, identity)) {
      throw new MqttLabSessionError("MQTT 实验秘密目录身份已变化");
    }
  };
  const assertFile = (path) => {
    const original = files.get(path);
    const current = lstatSync(path, { bigint: true });
    if (!original || !current.isFile() || !sameIdentity(current, original)) {
      throw new MqttLabSessionError("MQTT 实验秘密文件身份已变化");
    }
    if (current.size !== 0n) throw new MqttLabSessionError("MQTT 实验秘密文件必须为空");
  };
  const create = (name) => {
    assertDirectory();
    const path = join(directory, name);
    const fd = openSync(path, "wx", 0o600);
    descriptors.add(fd);
    files.set(path, fstatSync(fd, { bigint: true }));
    guard?.verifyFile(path);
    assertFile(path);
    return { path, fd };
  };

  let paths;
  let failed = false;
  try {
    guard?.protectDirectory(directory);
    assertDirectory();
    const publisherFile = create("scada_mqtt_publisher_password");
    const gatewayFile = create("scada_mqtt_gateway_password");
    paths = Object.freeze({ publisher: publisherFile.path, gateway: gatewayFile.path });
    guard?.assertComplete?.(paths);
    // 双角色空文件及目录身份均确认后才生成并写入口令，避免部分权限确认时泄露。
    assertDirectory();
    assertFile(paths.publisher);
    assertFile(paths.gateway);
    const { publisher, gateway } = createValues();
    if (publisher === gateway) throw new MqttLabSessionError("MQTT 实验角色口令不得重复");
    writeFileSync(publisherFile.fd, publisher, "utf8");
    writeFileSync(gatewayFile.fd, gateway, "utf8");
  } catch {
    failed = true;
  }
  // Windows 必须先关闭全部句柄再尝试删除，关闭失败同样不得返回租约。
  for (const fd of descriptors) {
    try {
      closeSync(fd);
    } catch {
      failed = true;
    }
  }
  if (failed || !paths) {
    try {
      release();
    } catch {
      throw new MqttLabSessionError("MQTT 实验秘密文件创建失败且回收未确认");
    }
    throw new MqttLabSessionError("MQTT 实验秘密文件创建失败");
  }
  return Object.freeze({ paths, release });
}

function randomRoleValues() {
  return {
    publisher: randomBytes(32).toString("base64url"),
    gateway: randomBytes(32).toString("base64url"),
  };
}

/** 内部权限端口；仅供 Windows 默认租约及隔离回归装配，不接受调用方提供的口令。 */
export function createMqttLabGuardedSecretLease(guard) {
  if (
    typeof guard?.protectDirectory !== "function" ||
    typeof guard.verifyFile !== "function" ||
    typeof guard.assertComplete !== "function"
  ) {
    throw new MqttLabSessionError("MQTT 实验秘密权限端口不完整");
  }
  return createMqttLabFileLease(randomRoleValues, guard);
}

/** 创建一次性秘密文件租约；Windows 强制 NTFS 权限保护，失败不降级。 */
export function createMqttLabSecretLease() {
  if (process.platform === "win32") {
    return createMqttLabGuardedSecretLease(createWindowsMqttNtfsGuard());
  }
  return createMqttLabFileLease(randomRoleValues);
}

/**
 * 停止态验收使用不可作为 MQTT 口令的固定占位内容，不创建真实凭据。
 * @param {{ protectDirectory: (path: string) => void, verifyFile: (path: string) => void }} [guard] 显式占位权限核验端口。
 */
export function createMqttLabMountProbeLease(guard) {
  return createMqttLabFileLease(
    () => ({
      publisher: "INVALID_MQTT_MOUNT_PROBE_PUBLISHER!",
      gateway: "INVALID_MQTT_MOUNT_PROBE_GATEWAY!",
    }),
    guard,
  );
}

/**
 * 独立实验会话核心。当前只供注入执行端口的测试，不装配真实 Docker 启动端口。
 * 执行端口须独立验证风险准入、实际容器身份及隔离、阶段退出和资源归属，并限制各阶段期限。
 * 第二参数仅供无真实系统权限的回归；真实装配必须使用默认租约。
 */
export async function runMqttLabSession(port, createLease = createMqttLabSecretLease) {
  let stage = "风险准入";
  let lease;
  let prepareEntered = false;
  let evidence;
  const failures = [];
  try {
    // 只读预检不是启动授权；实际准入必须由独立受控执行端口确认。
    requireEvidence(await port.assertAdmission(), true);
    stage = "只读预检";
    requireEvidence(await port.preflight(), PREFLIGHT);
    stage = "临时凭据";
    lease = createLease();
    stage = "隔离资源准备";
    prepareEntered = true;
    requireEvidence(await port.prepareAndVerifyIsolation(lease.paths), {
      verified: true,
      runningServices: [],
    });
    stage = "Broker 就绪";
    requireEvidence(await port.startBroker(), { ready: true, runningServices: BROKER_ONLY });
    stage = "ACL 探针";
    const acl = await port.runAcl();
    requireEvidence(acl.exitCode, 0);
    requireEvidence(acl.oomKilled, false);
    validateMqttAclEvidence(acl.stdout);
    stage = "ACL 探针退出隔离";
    requireEvidence(await port.retireAcl(), { probeRemoved: true, runningServices: BROKER_ONLY });
    stage = "遥测采集";
    const acquisition = await port.runAcquisition();
    requireEvidence(acquisition.gateway.exitCode, 0);
    requireEvidence(acquisition.gateway.oomKilled, false);
    requireEvidence(acquisition.publisher, { exitCode: 0, oomKilled: false });
    requireEvidence(acquisition.brokerRunning, true);
    evidence = validateMqttGatewayEvidence(acquisition.gateway.stdout);
  } catch (error) {
    failures.push(
      stage === "临时凭据" && error instanceof MqttLabSessionError
        ? error
        : new MqttLabSessionError("MQTT 实验会话阶段失败：" + stage),
    );
  }

  // 预检失败不得清理已有资源；准备一旦进入，即使部分创建失败也必须尝试回收本次资源。
  if (prepareEntered) {
    try {
      requireEvidence(await port.cleanupOwnedResources(), NO_RESOURCES);
    } catch {
      failures.push(new MqttLabSessionError("MQTT 实验 Docker 资源回收未确认"));
    }
  }
  if (lease) {
    try {
      lease.release();
    } catch {
      failures.push(new MqttLabSessionError("MQTT 实验秘密文件回收未确认"));
    }
  }
  if (failures.length > 0) throw new AggregateError(failures, "MQTT 实验会话未通过");
  return Object.freeze({
    status: "SESSION_PASS",
    ...evidence,
    resourcesReclaimed: true,
    secretsReclaimed: true,
  });
}
