import { Buffer } from "node:buffer";
import { createHash, pbkdf2Sync, randomBytes, timingSafeEqual } from "node:crypto";
import {
  closeSync,
  fstatSync,
  lstatSync,
  mkdtempSync,
  openSync,
  readSync,
  rmdirSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { isDeepStrictEqual } from "node:util";
import {
  createWindowsSparkplugNtfsGuard,
  SPARKPLUG_SECRET_FILES,
} from "./docker-mqtt-lab-ntfs-guard.mjs";
import { createSparkplugRbacCredentials } from "./sparkplug-broker-rbac.mjs";

export class SparkplugSecretError extends Error {}

/** @param {string} reason - 固定诊断，不输出秘密、摘要、目录或第三方异常。 */
function fail(reason) {
  throw new SparkplugSecretError("Sparkplug 临时凭据核验失败：" + reason);
}

function sameIdentity(left, right) {
  return left.dev === right.dev && left.ino === right.ino;
}

function sameFile(left, right) {
  return right.isFile() && right.nlink === 1n && sameIdentity(left, right);
}

/** 独立复核固定角色哈希；不把 XML 格式匹配视为扩展实际认证通过。 */
function verifyHashes(xml, gateway, edge) {
  const users = Array.from(
    xml.matchAll(
      /<user><name>([^<]+)<\/name><password>([^<]+)<\/password><roles><id>([^<]+)<\/id><\/roles><\/user>/gu,
    ),
  );
  const roles = [
    { name: "lab-sparkplug-gateway", role: "gateway-read", password: gateway },
    { name: "lab-sparkplug-edge", role: "edge-publish", password: edge },
  ];
  if (
    users.length !== roles.length ||
    gateway === edge ||
    xml.includes(gateway) ||
    xml.includes(edge)
  )
    fail("角色凭据结构不匹配");
  const salts = new Set();
  for (const [index, expected] of roles.entries()) {
    const [, name, hash, role] = users[index];
    const [salt, iterations, digest] = hash.split(":");
    const saltBytes = Buffer.from(salt ?? "", "base64");
    const digestBytes = Buffer.from(digest ?? "", "base64");
    if (
      name !== expected.name ||
      role !== expected.role ||
      hash.split(":").length !== 3 ||
      iterations !== "210000" ||
      saltBytes.length !== 32 ||
      digestBytes.length !== 64 ||
      saltBytes.toString("base64") !== salt ||
      digestBytes.toString("base64") !== digest ||
      salts.has(salt)
    )
      fail("角色哈希参数不匹配");
    const derived = pbkdf2Sync(expected.password, saltBytes, 210000, 64, "sha512");
    try {
      if (!timingSafeEqual(derived, digestBytes)) fail("角色哈希复核失败");
    } finally {
      derived.fill(0);
      digestBytes.fill(0);
      saltBytes.fill(0);
    }
    salts.add(salt);
  }
}

/** 内部权限端口仅供固定 Windows 装配及隔离回归，不接受外部口令、路径或文件名称。 */
export function createGuardedSparkplugSecretLease(guard) {
  if (
    typeof guard?.protectDirectory !== "function" ||
    typeof guard.verifyFile !== "function" ||
    typeof guard.assertComplete !== "function"
  )
    fail("权限核验端口不完整");
  let directory;
  let identity;
  const files = new Map();
  const descriptors = new Set();
  const verified = new Map();
  let released = false;
  const assertDirectory = () => {
    const current = lstatSync(directory, { bigint: true });
    if (!current.isDirectory() || !sameIdentity(current, identity)) fail("秘密目录身份已变化");
  };
  const release = () => {
    if (released) return;
    try {
      assertDirectory();
    } catch {
      fail("秘密目录身份未确认，禁止删除");
    }
    let failed = false;
    for (const [path, original] of files) {
      try {
        assertDirectory();
        if (!sameFile(original, lstatSync(path, { bigint: true }))) fail("秘密文件身份已变化");
        unlinkSync(path);
        files.delete(path);
      } catch {
        failed = true;
      }
    }
    try {
      assertDirectory();
      rmdirSync(directory);
    } catch {
      failed = true;
    }
    if (failed) fail("秘密文件回收未确认");
    verified.clear();
    released = true;
  };
  const assertFile = (file, size) => {
    const original = files.get(file.path);
    const handle = fstatSync(file.fd, { bigint: true });
    const named = lstatSync(file.path, { bigint: true });
    if (
      !original ||
      !sameFile(original, handle) ||
      !sameFile(original, named) ||
      handle.size !== BigInt(size) ||
      named.size !== BigInt(size)
    )
      fail("秘密文件身份或长度已变化");
  };
  const create = (name) => {
    assertDirectory();
    const path = join(directory, name);
    const fd = openSync(path, "wx+", 0o600);
    descriptors.add(fd);
    files.set(path, fstatSync(fd, { bigint: true }));
    const file = { path, fd };
    assertFile(file, 0);
    guard.verifyFile(path);
    assertFile(file, 0);
    return file;
  };
  let paths;
  let failed = false;
  let stage = "秘密目录创建";
  try {
    directory = mkdtempSync(join(tmpdir(), "adui-scada-sparkplug-secret-"));
    identity = lstatSync(directory, { bigint: true });
    if (!identity.isDirectory()) fail("秘密目录身份未确认");
    stage = "秘密目录权限";
    guard.protectDirectory(directory);
    assertDirectory();
    stage = "网关文件权限";
    const gatewayFile = create(SPARKPLUG_SECRET_FILES.gateway);
    stage = "边缘节点文件权限";
    const edgeFile = create(SPARKPLUG_SECRET_FILES.edge);
    stage = "RBAC 文件权限";
    const credentialFile = create(SPARKPLUG_SECRET_FILES.credentials);
    paths = Object.freeze({
      gateway: gatewayFile.path,
      edge: edgeFile.path,
      credentials: credentialFile.path,
    });
    stage = "三文件权限完整性";
    guard.assertComplete(paths);
    assertDirectory();
    for (const file of [gatewayFile, edgeFile, credentialFile]) assertFile(file, 0);
    // 三个空文件和目录权限均已确认，此时才允许生成和写入秘密。
    stage = "角色口令生成及哈希复核";
    const gateway = randomBytes(32).toString("base64url");
    const edge = randomBytes(32).toString("base64url");
    if (gateway === edge) fail("独立角色口令重复");
    const xml = createSparkplugRbacCredentials(gateway, edge);
    verifyHashes(xml, gateway, edge);
    stage = "固定文件写入及回读";
    for (const { file, value } of [
      { file: gatewayFile, value: gateway },
      { file: edgeFile, value: edge },
      { file: credentialFile, value: xml },
    ]) {
      assertDirectory();
      assertFile(file, 0);
      const expected = Buffer.from(value, "utf8");
      const actual = Buffer.alloc(expected.length);
      try {
        writeFileSync(file.fd, expected);
        assertFile(file, expected.length);
        let offset = 0;
        while (offset < actual.length) {
          const count = readSync(file.fd, actual, offset, actual.length - offset, offset);
          if (!count) fail("秘密文件回读未完成");
          offset += count;
        }
        if (!timingSafeEqual(actual, expected)) fail("秘密文件回读不匹配");
        assertFile(file, expected.length);
        verified.set(file.path, {
          size: expected.length,
          digest: createHash("sha256").update(expected).digest("hex"),
        });
      } finally {
        expected.fill(0);
        actual.fill(0);
      }
    }
  } catch {
    failed = true;
  }
  for (const fd of descriptors) {
    try {
      closeSync(fd);
    } catch {
      if (!failed) stage = "秘密文件句柄关闭";
      failed = true;
    }
  }
  if (failed || !paths) {
    if (directory) {
      try {
        release();
      } catch {
        fail("秘密文件创建失败且回收未确认：" + stage);
      }
    }
    fail("秘密文件创建或核验失败：" + stage);
  }
  const assertCurrent = () => {
    if (released || files.size !== 3 || verified.size !== 3) fail("秘密文件租约已失效");
    try {
      assertDirectory();
      for (const [path, expected] of verified) {
        assertDirectory();
        const fd = openSync(path, "r");
        const bytes = Buffer.alloc(expected.size);
        try {
          assertFile({ path, fd }, expected.size);
          let offset = 0;
          while (offset < bytes.length) {
            const count = readSync(fd, bytes, offset, bytes.length - offset, offset);
            if (!count) fail("秘密文件复核读取未完成");
            offset += count;
          }
          if (createHash("sha256").update(bytes).digest("hex") !== expected.digest)
            fail("秘密文件内容已变化");
          assertFile({ path, fd }, expected.size);
        } finally {
          bytes.fill(0);
          closeSync(fd);
        }
      }
      assertDirectory();
    } catch {
      fail("秘密文件身份或内容复核失败");
    }
  };
  /** 只比较同一租约内已核验的 XML 摘要，不返回摘要或凭据。 */
  const assertCredentialDigest = (digest) => {
    assertCurrent();
    if (
      typeof digest !== "string" ||
      !/^[0-9a-f]{64}$/u.test(digest) ||
      verified.get(paths.credentials)?.digest !== digest
    )
      fail("容器读取的凭据摘要不匹配");
  };
  return Object.freeze({ paths, release, assertCurrent, assertCredentialDigest });
}

/** 真实入口强制本机 Windows NTFS，不以 POSIX 文件模式替代权限证据。 */
export function createSparkplugSecretLease() {
  return createGuardedSparkplugSecretLease(createWindowsSparkplugNtfsGuard());
}

/** 真实租约立即回收，报告仅包含固定非秘密字段，不连接 Docker。 */
export function runSparkplugSecretCheck() {
  const lease = createSparkplugSecretLease();
  lease.release();
  return Object.freeze({
    status: "SPARKPLUG_BROKER_SECRET_LEASE_VERIFIED",
    secretFilesVerified: 3,
    directoryProtected: true,
    independentRolePasswords: true,
    rbacHashesVerified: true,
    readbackVerified: true,
    secretsReclaimed: true,
    dockerMountVerified: false,
    licenseReviewComplete: false,
    imageSecurityVerified: false,
    extensionCompatibilityVerified: false,
    runtimeIsolationVerified: false,
    startupAdmitted: false,
    brokerStarted: false,
    containersCreated: false,
  });
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    if (!isDeepStrictEqual(process.argv.slice(2), ["--confirm-sparkplug-secret-lease"]))
      fail("需要唯一固定凭据核验确认参数");
    process.stdout.write(JSON.stringify(runSparkplugSecretCheck()) + "\n");
  } catch (error) {
    const message =
      error instanceof SparkplugSecretError
        ? error.message
        : "Sparkplug 临时凭据核验未完成，外部异常已脱敏";
    process.stderr.write(message + "\n");
    process.exitCode = 1;
  }
}
