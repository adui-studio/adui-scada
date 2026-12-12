import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import {
  closeSync,
  fstatSync,
  lstatSync,
  mkdtempSync,
  openSync,
  readSync,
  readdirSync,
  rmdirSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export const GATEWAY_TRUST_SECRET_FILES = Object.freeze({
  owner: "owner.password",
  inspector: "inspector.password",
});
const size = 43;

/** @typedef {keyof typeof GATEWAY_TRUST_SECRET_FILES} SecretRole 固定凭据角色。 */
/** @typedef {{protectDirectory: (path: string) => void, verifyFile: (path: string) => void, assertComplete: (paths: Readonly<Record<SecretRole, string>>) => void, assertCurrent: (paths: Readonly<Record<SecretRole, string>>) => void}} Guard 固定 NTFS 权限端口。 */
/** @typedef {import("node:fs").BigIntStats} Identity 文件实际身份。 */
/** @typedef {{path: string, identity: Identity, digest: string}} SecretFile 已登记秘密文件。 */

/** @returns {never} 固定脱敏拒绝。 */
function fail(stage) {
  throw new Error("可信采集独立凭据失败：" + stage);
}

/** @param {Identity} left 原对象身份。 @param {Identity} right 当前对象身份。 */
function sameIdentity(left, right) {
  return left.dev === right.dev && left.ino === right.ino;
}

/** @param {Identity} original 原文件身份。 @param {Identity} current 当前文件身份。 */
function sameFile(original, current) {
  return current.isFile() && current.nlink === 1n && sameIdentity(original, current);
}

function digest(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

function generatePassword() {
  const seed = randomBytes(32);
  try {
    return Buffer.from(seed.toString("base64url"), "ascii");
  } finally {
    seed.fill(0);
  }
}

/** @param {Guard} guard 内部固定权限端口；替身仅用于离线回归，不作为实际 Windows ACL 证明。 */
export function createGuardedGatewayTrustSecretLease(guard) {
  let directory = "";
  /** @type {Identity | undefined} 原秘密目录身份。 */
  let identity;
  /** @type {Map<string, Identity>} 本次独占创建的文件身份。 */
  const owned = new Map();
  /** @type {Map<SecretRole, SecretFile>} 已核验的两角色秘密。 */
  const files = new Map();
  /** @type {Set<number>} 本次打开的独占文件句柄。 */
  const handles = new Set();
  let released = false;
  let busy = false;

  function assertDirectory() {
    const current = lstatSync(directory, { bigint: true });
    if (!identity || !current.isDirectory() || !sameIdentity(identity, current))
      fail("目录身份漂移");
  }

  function assertNames() {
    assertDirectory();
    const names = readdirSync(directory);
    if (
      names.length !== 2 ||
      !Object.values(GATEWAY_TRUST_SECRET_FILES).every((name) => names.includes(name))
    )
      fail("文件集合漂移");
  }

  /** @param {string} path 固定文件路径。 @param {number} fd 本次已打开的句柄。 @param {number} length 预期长度。 */
  function assertFile(path, fd, length) {
    assertDirectory();
    const original = owned.get(path);
    const named = lstatSync(path, { bigint: true });
    const handle = fstatSync(fd, { bigint: true });
    if (
      !original ||
      !sameFile(original, named) ||
      !sameFile(original, handle) ||
      named.size !== BigInt(length) ||
      handle.size !== BigInt(length)
    )
      fail("文件身份或长度漂移");
  }

  /** @param {string} path 固定文件路径。 @param {number} fd 已登记文件句柄。 */
  function readExact(path, fd) {
    const bytes = Buffer.alloc(size);
    try {
      assertFile(path, fd, size);
      let offset = 0;
      while (offset < size) {
        const count = readSync(fd, bytes, offset, size - offset, offset);
        if (!count) fail("读取未完成");
        offset += count;
      }
      assertFile(path, fd, size);
      if (!/^[A-Za-z0-9_-]{43}$/u.test(bytes.toString("ascii"))) fail("口令格式不一致");
      return bytes;
    } catch (error) {
      bytes.fill(0);
      throw error;
    }
  }

  function release() {
    if (released) return;
    if (busy) fail("凭据正在使用，禁止回收");
    try {
      assertDirectory();
    } catch {
      fail("目录身份未确认，禁止删除");
    }
    let failed = false;
    for (const [path, original] of owned) {
      try {
        assertDirectory();
        if (!sameFile(original, lstatSync(path, { bigint: true })))
          fail("文件身份未确认，禁止删除");
        unlinkSync(path);
        owned.delete(path);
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
    if (failed) fail("回收未确认");
    files.clear();
    released = true;
  }

  /** @param {SecretRole} role 固定凭据角色。 */
  function create(role) {
    assertDirectory();
    const path = join(directory, GATEWAY_TRUST_SECRET_FILES[role]);
    const fd = openSync(path, "wx+", 0o600);
    handles.add(fd);
    owned.set(path, fstatSync(fd, { bigint: true }));
    assertFile(path, fd, 0);
    guard.verifyFile(path);
    assertFile(path, fd, 0);
    return { role, path, fd };
  }

  let stage = "目录创建及保护";
  let failed = false;
  try {
    directory = mkdtempSync(join(tmpdir(), "adui-scada-gateway-trust-secret-"));
    identity = lstatSync(directory, { bigint: true });
    assertDirectory();
    guard.protectDirectory(directory);
    assertDirectory();
    stage = "两角色空文件权限";
    const owner = create("owner");
    const inspector = create("inspector");
    guard.assertComplete(Object.freeze({ owner: owner.path, inspector: inspector.path }));
    assertNames();
    for (const file of [owner, inspector]) assertFile(file.path, file.fd, 0);
    stage = "独立随机口令及写入回读";
    const ownerPassword = generatePassword();
    const inspectorPassword = generatePassword();
    try {
      if (timingSafeEqual(ownerPassword, inspectorPassword)) fail("角色口令重复");
      for (const { file, bytes } of [
        { file: owner, bytes: ownerPassword },
        { file: inspector, bytes: inspectorPassword },
      ]) {
        assertNames();
        assertFile(file.path, file.fd, 0);
        writeFileSync(file.fd, bytes);
        const actual = readExact(file.path, file.fd);
        try {
          if (!timingSafeEqual(actual, bytes)) fail("口令回读不一致");
          const original = owned.get(file.path);
          if (!original) fail("文件身份未登记");
          files.set(file.role, { path: file.path, identity: original, digest: digest(bytes) });
        } finally {
          actual.fill(0);
        }
      }
    } finally {
      ownerPassword.fill(0);
      inspectorPassword.fill(0);
    }
  } catch {
    failed = true;
  }
  for (const fd of handles) {
    try {
      closeSync(fd);
    } catch {
      failed = true;
      stage = "句柄关闭";
    }
  }
  if (!failed && files.size === 2) {
    try {
      stage = "写入后权限复核";
      guard.assertCurrent(
        Object.freeze({
          owner: join(directory, GATEWAY_TRUST_SECRET_FILES.owner),
          inspector: join(directory, GATEWAY_TRUST_SECRET_FILES.inspector),
        }),
      );
      assertNames();
    } catch {
      failed = true;
    }
  }
  if (failed || files.size !== 2) {
    if (directory) {
      try {
        release();
      } catch {
        fail(stage + "；回收未确认");
      }
    }
    fail(stage);
  }

  /** @param {SecretFile} file 已核验秘密文件。 */
  function readVerified(file) {
    assertNames();
    let bytes;
    const fd = openSync(file.path, "r");
    try {
      if (!sameFile(file.identity, fstatSync(fd, { bigint: true }))) fail("文件身份漂移");
      bytes = readExact(file.path, fd);
      if (digest(bytes) !== file.digest) fail("口令内容漂移");
    } catch (error) {
      bytes?.fill(0);
      throw error;
    } finally {
      try {
        closeSync(fd);
      } catch {
        bytes?.fill(0);
        fail("读取句柄关闭未确认");
      }
    }
    return bytes;
  }

  function assertCurrent() {
    if (released || files.size !== 2) fail("租约已失效");
    try {
      guard.assertCurrent(
        Object.freeze({
          owner: join(directory, GATEWAY_TRUST_SECRET_FILES.owner),
          inspector: join(directory, GATEWAY_TRUST_SECRET_FILES.inspector),
        }),
      );
      for (const file of files.values()) readVerified(file).fill(0);
      assertNames();
    } catch {
      fail("身份、内容或文件集合复核失败");
    }
  }

  /** @param {SecretRole} role 固定角色。 @param {(bytes: Buffer) => void | Promise<void>} consume 内部传输端口，完成后清零本次缓冲。 */
  async function withPassword(role, consume) {
    if (busy || released || !files.has(role) || typeof consume !== "function")
      fail("凭据租约状态或角色无效");
    busy = true;
    let bytes;
    try {
      assertCurrent();
      const file = files.get(role);
      if (!file) fail("角色未登记");
      bytes = readVerified(file);
      await consume(bytes);
      assertCurrent();
    } catch {
      fail("受控凭据使用未完成");
    } finally {
      bytes?.fill(0);
      busy = false;
    }
  }

  return Object.freeze({ assertCurrent, withPassword, release });
}

/** 实际入口仅允许 Windows 固定 NTFS 权限核验，不接受用户路径或口令。 */
export async function createGatewayTrustSecretLease() {
  if (process.platform !== "win32") fail("仅允许 Windows 本机 NTFS");
  const { createWindowsGatewayTrustNtfsGuard } = await import("./docker-mqtt-lab-ntfs-guard.mjs");
  return createGuardedGatewayTrustSecretLease(createWindowsGatewayTrustNtfsGuard());
}
