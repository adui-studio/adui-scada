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
import { isDeepStrictEqual } from "node:util";
import { validateMqttAclEvidence, validateMqttGatewayEvidence } from "./docker-mqtt-evidence.mjs";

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
 * @param {{ protectDirectory: (path: string) => void, verifyFile: (path: string) => void }} [guard] 占位权限核验端口。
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

  const create = (name, value) => {
    const path = join(directory, name);
    const fd = openSync(path, "wx", 0o600);
    try {
      const fileIdentity = fstatSync(fd, { bigint: true });
      files.set(path, fileIdentity);
      if (guard) {
        guard.verifyFile(path);
        const current = lstatSync(path, { bigint: true });
        if (!current.isFile() || !sameIdentity(current, fileIdentity)) {
          throw new MqttLabSessionError("MQTT 实验秘密文件身份已变化");
        }
      }
      writeFileSync(fd, value, "utf8");
    } finally {
      closeSync(fd);
    }
    return path;
  };

  try {
    if (guard) {
      guard.protectDirectory(directory);
      const current = lstatSync(directory, { bigint: true });
      if (!current.isDirectory() || !sameIdentity(current, identity)) {
        throw new MqttLabSessionError("MQTT 实验秘密目录身份已变化");
      }
    }
    const { publisher, gateway } = createValues();
    if (publisher === gateway) throw new MqttLabSessionError("MQTT 实验角色口令不得重复");
    const paths = Object.freeze({
      publisher: create("scada_mqtt_publisher_password", publisher),
      gateway: create("scada_mqtt_gateway_password", gateway),
    });
    return Object.freeze({ paths, release });
  } catch {
    try {
      release();
    } catch {
      throw new MqttLabSessionError("MQTT 实验秘密文件创建失败且回收未确认");
    }
    throw new MqttLabSessionError("MQTT 实验秘密文件创建失败");
  }
}

/** 创建一次性秘密文件租约；只返回路径，不返回口令。没有 CLI 或启动权限。 */
export function createMqttLabSecretLease() {
  return createMqttLabFileLease(() => ({
    publisher: randomBytes(32).toString("base64url"),
    gateway: randomBytes(32).toString("base64url"),
  }));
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
 */
export async function runMqttLabSession(port) {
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
    lease = createMqttLabSecretLease();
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
