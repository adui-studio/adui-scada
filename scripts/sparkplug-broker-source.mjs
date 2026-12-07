import { Buffer } from "node:buffer";
import {
  closeSync,
  constants,
  fstatSync,
  lstatSync,
  openSync,
  readSync,
  realpathSync,
} from "node:fs";
import { join, relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import {
  SPARKPLUG_BROKER_ARTIFACTS,
  verifySparkplugBrokerArtifact,
} from "./sparkplug-broker-artifacts.mjs";

const SOURCE_REASONS = new Set([
  "Sparkplug 发行包目录不是固定普通目录",
  "Sparkplug 发行包不是固定普通文件",
  "Sparkplug 固定发行包字节数无效",
  "Sparkplug 固定发行包摘要不匹配",
  "Sparkplug 发行包身份发生变化",
  "Sparkplug 发行包读取不完整",
  "Sparkplug 发行包描述符关闭失败",
  "Sparkplug 发行包读取及关闭均失败",
]);

export class SparkplugSourceError extends Error {}

function safeReason(error) {
  return error instanceof Error && SOURCE_REASONS.has(error.message)
    ? error.message
    : "Sparkplug 发行包文件系统操作失败";
}

function fixedDirectory(parent, name) {
  const path = join(parent, name);
  if (!lstatSync(path).isDirectory() || relative(path, realpathSync(path)) !== "") {
    throw new Error("Sparkplug 发行包目录不是固定普通目录");
  }
  return path;
}

function sameFile(left, right) {
  return (
    right.isFile() &&
    right.nlink === 1 &&
    left.dev === right.dev &&
    left.ino === right.ino &&
    left.size === right.size &&
    left.mtimeMs === right.mtimeMs &&
    left.ctimeMs === right.ctimeMs
  );
}

function readArchive(directory, artifact) {
  const path = join(directory, artifact.name);
  const before = lstatSync(path);
  if (!before.isFile() || before.nlink !== 1 || relative(path, realpathSync(path)) !== "") {
    throw new Error("Sparkplug 发行包不是固定普通文件");
  }
  if (before.size !== artifact.size) throw new Error("Sparkplug 固定发行包字节数无效");
  const flags =
    process.platform === "win32"
      ? constants.O_RDONLY
      : constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK;
  const fd = openSync(path, flags);
  const failures = [];
  let bytes;
  try {
    if (!sameFile(before, fstatSync(fd))) throw new Error("Sparkplug 发行包身份发生变化");
    bytes = Buffer.alloc(artifact.size);
    let offset = 0;
    while (offset < bytes.length) {
      const count = readSync(fd, bytes, offset, bytes.length - offset, offset);
      if (count === 0) throw new Error("Sparkplug 发行包读取不完整");
      offset += count;
    }
    if (
      !sameFile(before, fstatSync(fd)) ||
      !sameFile(before, lstatSync(path)) ||
      relative(path, realpathSync(path)) !== ""
    ) {
      throw new Error("Sparkplug 发行包身份发生变化");
    }
  } catch (error) {
    failures.push(new Error(safeReason(error)));
  }
  try {
    closeSync(fd);
  } catch {
    failures.push(new Error("Sparkplug 发行包描述符关闭失败"));
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, "Sparkplug 发行包读取及关闭均失败");
  return bytes;
}

/** 只供可信同步审核调用；返回同次已校验字节，不允许修改或对外发布缓冲区。 */
export function readVerifiedSparkplugBrokerSources(repositoryRoot) {
  let stage = "固定目录";
  try {
    const root = realpathSync(repositoryRoot);
    const directory = fixedDirectory(fixedDirectory(root, ".artifacts"), "sparkplug-broker");
    stage = "Broker 发行包";
    const brokerBytes = readArchive(directory, SPARKPLUG_BROKER_ARTIFACTS.broker);
    const broker = verifySparkplugBrokerArtifact("broker", brokerBytes);
    stage = "RBAC 发行包";
    const rbacBytes = readArchive(directory, SPARKPLUG_BROKER_ARTIFACTS.rbac);
    const rbac = verifySparkplugBrokerArtifact("rbac", rbacBytes);
    stage = "目录后置复核";
    fixedDirectory(fixedDirectory(root, ".artifacts"), "sparkplug-broker");
    return Object.freeze({ artifacts: Object.freeze([broker, rbac]), brokerBytes, rbacBytes });
  } catch (error) {
    throw new SparkplugSourceError(`Sparkplug 固定发行包取证失败：${stage}；${safeReason(error)}`);
  }
}

/** 仅供受信宿主及临时测试根目录使用；命令行不允许覆盖目录。 */
export function verifySparkplugBrokerSources(repositoryRoot) {
  const { artifacts } = readVerifiedSparkplugBrokerSources(repositoryRoot);
  return Object.freeze({
    status: "SPARKPLUG_BROKER_SOURCE_VERIFIED",
    artifacts,
    artifactBytesVerified: true,
    imageSecurityVerified: false,
    extensionCompatibilityVerified: false,
    startupAdmitted: false,
    brokerStarted: false,
  });
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    if (process.argv.length !== 3 || process.argv[2] !== "--confirm-verify-sparkplug-archives") {
      throw new SparkplugSourceError("Sparkplug 发行包取证需要唯一固定确认参数");
    }
    const report = verifySparkplugBrokerSources(resolve(import.meta.dirname, ".."));
    process.stdout.write(`${JSON.stringify(report)}\n`);
  } catch (error) {
    const message =
      error instanceof SparkplugSourceError ? error.message : "Sparkplug 发行包取证失败";
    process.stderr.write(`${message}\n`);
    process.exitCode = 1;
  }
}
