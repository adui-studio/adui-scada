import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";
import { test } from "node:test";
import { reviewNativeToolPackageArchive } from "./gateway-trust-db-native-package-archive.mjs";

/** @param {Buffer} raw 独立夹具压缩字节 @param {string|null} patchHash 固定补丁标识 */
function expected(raw, patchHash = null) {
  return {
    name: "@adui/fixture",
    version: "1.2.3",
    integrity: "sha512-" + createHash("sha512").update(raw).digest("base64"),
    patchHash,
  };
}

/** @param {Buffer} header 待重新计算校验和的 USTAR 头 */
function seal(header) {
  header.fill(32, 148, 156);
  header.write(
    header
      .subarray(0, 512)
      .reduce((sum, value) => sum + value, 0)
      .toString(8)
      .padStart(6, "0") + "\0 ",
    148,
    8,
    "ascii",
  );
}

/** @param {string} path 归档路径 @param {Buffer} payload 原始内容 @param {{type?: string, mode?: number, prefix?: string, link?: string}} options 条目夹具选项 */
function entry(path, payload = Buffer.alloc(0), options = {}) {
  const header = Buffer.alloc(512);
  header.write(path, 0, 100, "utf8");
  header.write((options.mode ?? 0o644).toString(8).padStart(7, "0") + "\0", 100, 8, "ascii");
  header.write("0000000\0", 108, 8, "ascii");
  header.write("0000000\0", 116, 8, "ascii");
  header.write(payload.length.toString(8).padStart(11, "0") + "\0", 124, 12, "ascii");
  header.write("00000000000\0", 136, 12, "ascii");
  header.write(options.type ?? "0", 156, 1, "ascii");
  header.write(options.link ?? "", 157, 100, "utf8");
  header.write("ustar\0", 257, 6, "ascii");
  header.write("00", 263, 2, "ascii");
  header.write(options.prefix ?? "", 345, 155, "utf8");
  seal(header);
  return Buffer.concat([header, payload, Buffer.alloc((512 - (payload.length % 512)) % 512)]);
}

/** @param {string} name 包清单名称 @param {string} version 包清单版本 */
function manifest(name = "@adui/fixture", version = "1.2.3") {
  return entry("package/package.json", Buffer.from(JSON.stringify({ name, version })));
}

/** @param {...Buffer} entries 原始 USTAR 条目 */
function tar(...entries) {
  return Buffer.concat([...entries, Buffer.alloc(1024)]);
}

/** @param {...Buffer} entries 原始 USTAR 条目 */
function review(...entries) {
  const raw = gzipSync(tar(...entries));
  return reviewNativeToolPackageArchive(raw, expected(raw));
}

/** @param {Buffer} raw 原始压缩夹具 @param {RegExp} reason 固定拒绝阶段 */
function reject(raw, reason) {
  assert.throws(() => reviewNativeToolPackageArchive(raw, expected(raw)), reason);
}

void test("独立包原件摘要、名称版本、目录及逐文件字节证据匹配但不提升安装准入", () => {
  const payload = Buffer.from([0, 1, 127, 255]);
  const raw = gzipSync(
    tar(
      entry("package/", Buffer.alloc(0), { type: "5", mode: 0o755 }),
      manifest(),
      entry("tool.js", payload, { prefix: "package/bin", mode: 0o755 }),
      entry("package/空文件"),
    ),
  );
  const proof = reviewNativeToolPackageArchive(raw, expected(raw));
  assert.equal(proof.status, "GATEWAY_TRUST_NATIVE_TOOL_PACKAGE_ORIGINAL_REVIEWED");
  assert.equal(proof.archiveSha256, createHash("sha256").update(raw).digest("hex"));
  assert.equal(proof.integrity, expected(raw).integrity);
  assert.equal(proof.archiveBytes, raw.length);
  assert.equal(proof.fileCount, 3);
  assert.equal(proof.packageArchiveIntegrityMatched, true);
  assert.equal(proof.packageArchiveInventoryReviewed, true);
  assert.deepEqual(
    proof.entries.map((item) => item.path),
    ["bin", "bin/tool.js", "package.json", "空文件"],
  );
  assert.deepEqual(proof.entries[0], {
    path: "bin",
    kind: "directory",
    mode: null,
    size: 0,
    sha256: null,
  });
  assert.deepEqual(proof.entries[1], {
    path: "bin/tool.js",
    kind: "file",
    mode: 0o755,
    size: 4,
    sha256: createHash("sha256").update(payload).digest("hex"),
  });
  assert.equal(proof.entries[3].sha256, createHash("sha256").update(Buffer.alloc(0)).digest("hex"));
  assert.equal(
    proof.inventorySha256,
    createHash("sha256").update(JSON.stringify(proof.entries)).digest("hex"),
  );
  assert.ok(
    Object.isFrozen(proof) &&
      Object.isFrozen(proof.entries) &&
      proof.entries.every((item) => Object.isFrozen(item)),
  );
  for (const flag of [
    proof.sourceAuthenticated,
    proof.packageFilesVerified,
    proof.patchAppliedVerified,
    proof.actualInstallationRosterVerified,
    proof.actualDependencyGraphVerified,
    proof.dependencyClosureVerified,
    proof.auxiliaryContentsVerified,
    proof.imageContentVerified,
    proof.imageSecurityVerified,
    proof.toolImageApproved,
    proof.startupAdmitted,
    proof.baselineCatalogVerified,
    proof.baselineAclVerified,
    proof.planAdmitted,
    proof.databaseAdmissionPassed,
    proof.databaseWriteAdmitted,
    proof.productionAdmitted,
  ])
    assert.equal(flag, false);
});

void test("原件哈希先于解压核验，原件篡改与同名版本替换均拒绝", () => {
  const raw = gzipSync(tar(manifest()));
  const lock = expected(raw);
  const changed = gzipSync(tar(manifest(), entry("package/index.js", Buffer.from("不同内容"))));
  assert.throws(() => reviewNativeToolPackageArchive(changed, lock), /固定锁 SHA-512 不匹配/u);
  assert.throws(
    () => reviewNativeToolPackageArchive(Buffer.from("不是压缩流"), lock),
    /固定锁 SHA-512 不匹配/u,
  );
});

void test("非规范锁完整性、包身份、补丁标识、共享缓冲与空原件拒绝", () => {
  const raw = gzipSync(tar(manifest()));
  const lock = expected(raw);
  for (const change of [
    { name: "../fixture" },
    { name: ".." },
    { name: "@adui/fixture\n" },
    { version: "" },
    { version: "1.2.3\n" },
    { version: "../1.2.3" },
    { integrity: lock.integrity.slice(0, -3) + "B==" },
    { integrity: "sha256-" + "a".repeat(64) },
    { patchHash: "bad" },
    { patchHash: "a".repeat(64) + "\n" },
  ]) {
    assert.throws(
      () => reviewNativeToolPackageArchive(raw, { ...lock, ...change }),
      /固定锁包身份/u,
    );
  }
  assert.throws(
    () => reviewNativeToolPackageArchive(Buffer.alloc(0), lock),
    /包原件字节预算或类型/u,
  );
  assert.throws(
    () => reviewNativeToolPackageArchive(new Uint8Array(raw), lock),
    /包原件字节预算或类型/u,
  );
  const shared = Buffer.from(new SharedArrayBuffer(raw.length));
  raw.copy(shared);
  assert.throws(() => reviewNativeToolPackageArchive(shared, lock), /包原件字节预算或类型/u);
  assert.throws(
    () => reviewNativeToolPackageArchive(Buffer.allocUnsafe(128 * 1024 * 1024 + 1), lock),
    /包原件字节预算或类型/u,
  );
});

void test("原始包带补丁标识仍不得认定补丁已经应用", () => {
  const raw = gzipSync(tar(manifest()));
  const patch = "a".repeat(64);
  const proof = reviewNativeToolPackageArchive(raw, expected(raw, patch));
  assert.equal(proof.patchHash, patch);
  assert.equal(proof.packageArchiveIntegrityMatched, true);
  assert.equal(proof.patchAppliedVerified, false);
  assert.equal(proof.packageFilesVerified, false);
});

void test("单一 gzip 成员拒绝额外成员、尾随字节、截断及未知扩展头", () => {
  const raw = gzipSync(tar(manifest()));
  reject(Buffer.concat([raw, raw]), /gzip 成员边界/u);
  reject(Buffer.concat([raw, Buffer.alloc(1)]), /gzip 成员边界/u);
  reject(raw.subarray(0, -4), /gzip 解压失败或超限|gzip 成员边界/u);
  const extended = Buffer.from(raw);
  extended[3] = 8;
  reject(extended, /gzip 头或扩展不支持/u);
  reject(Buffer.from("不是压缩流"), /gzip 头或扩展不支持/u);
});

void test("gzip 原件哈希自洽也不能掩盖 CRC32 或解压大小错误", () => {
  const raw = gzipSync(tar(manifest()));
  for (const offset of [raw.length - 8, raw.length - 4]) {
    const changed = Buffer.from(raw);
    changed[offset] ^= 1;
    reject(changed, /gzip 尾部完整性/u);
  }
});

void test("USTAR 包根、绝对路径、穿越、反斜杠及特殊目录全部拒绝", () => {
  for (const path of [
    "other/a",
    "/package/a",
    "package/../a",
    "package/a//b",
    "package/a/./b",
    "package/a\\b",
    "package/C:a",
    "package/a\nb",
    "package/node_modules/a",
    "package/.wh.a",
    "package/a/",
  ]) {
    assert.throws(() => review(manifest(), entry(path)), /TAR 包根或路径|TAR 非规范或不支持路径/u);
  }
  assert.throws(() => review(manifest(), entry("package/")), /TAR 非规范或不支持路径/u);
  assert.throws(
    () => review(manifest(), entry("", Buffer.alloc(0), { prefix: "package/dir", type: "5" })),
    /TAR 包根或路径/u,
  );
});

void test("重复条目、重复包根及两种顺序的普通文件祖先冲突拒绝", () => {
  assert.throws(() => review(manifest(), manifest()), /TAR 重复路径或类型冲突/u);
  const directory = entry("package/", Buffer.alloc(0), { type: "5", mode: 0o755 });
  assert.throws(() => review(manifest(), directory, directory), /TAR 重复包根/u);
  const parent = entry("package/lib");
  const child = entry("package/lib/index.js");
  assert.throws(() => review(manifest(), parent, child), /TAR 文件祖先冲突/u);
  assert.throws(() => review(manifest(), child, parent), /TAR 重复路径或类型冲突/u);
});

void test("显式祖先目录可晚于文件出现且清单摘要与条目顺序无关", () => {
  const dir = entry("package/lib/", Buffer.alloc(0), { type: "5", mode: 0o755 });
  const file = entry("package/lib/a.js", Buffer.from("独立文件"));
  const first = review(manifest(), dir, file);
  const second = review(file, manifest(), dir);
  assert.deepEqual(first.entries, second.entries);
  assert.equal(first.inventorySha256, second.inventorySha256);
  assert.notEqual(first.archiveSha256, second.archiveSha256);
  assert.throws(() => review(manifest(), dir, dir), /TAR 重复路径或类型冲突/u);
});

void test("符号链接、硬链接、PAX、GNU 扩展及设备条目均不作为普通文件接受", () => {
  for (const type of ["1", "2", "3", "4", "6", "7", "x", "g", "L", "K", "S"]) {
    assert.throws(
      () => review(manifest(), entry("package/special", Buffer.alloc(0), { type })),
      /TAR 条目类型不支持/u,
    );
  }
  assert.throws(
    () =>
      review(manifest(), entry("package/link", Buffer.alloc(0), { type: "2", link: "../outside" })),
    /TAR 格式或链接不支持/u,
  );
  assert.throws(
    () => review(manifest(), entry("package/file", Buffer.alloc(0), { mode: 0o4755 })),
    /TAR 权限或目录大小/u,
  );
  assert.throws(
    () => review(manifest(), entry("package/dir", Buffer.from("非法目录内容"), { type: "5" })),
    /TAR 权限或目录大小/u,
  );
});

void test("TAR 校验和、字段填充、数据填充及终止边界拒绝", () => {
  const valid = tar(manifest());
  const checksum = Buffer.from(valid);
  checksum[0] ^= 1;
  reject(gzipSync(checksum), /TAR 校验和/u);
  const field = Buffer.from(valid);
  field[99] = 65;
  seal(field.subarray(0, 512));
  reject(gzipSync(field), /TAR 字段填充/u);
  const padding = Buffer.from(valid);
  padding[1023] = 1;
  reject(gzipSync(padding), /TAR 数据边界/u);
  reject(gzipSync(valid.subarray(0, -512)), /TAR 结束标记/u);
  reject(gzipSync(valid.subarray(0, -1)), /TAR 字节范围/u);
  reject(gzipSync(Buffer.concat([valid, entry("package/extra")])), /TAR 结束标记/u);
});

void test("缺少包清单、清单格式、编码及固定身份不符均拒绝", () => {
  assert.throws(() => review(entry("package/index.js")), /包清单缺失/u);
  assert.throws(() => review(manifest("@adui/other")), /包清单名称或版本/u);
  assert.throws(() => review(manifest("@adui/fixture", "1.2.4")), /包清单名称或版本/u);
  assert.throws(() => review(entry("package/package.json", Buffer.from("{"))), /包清单 JSON 格式/u);
  assert.throws(() => review(entry("package/package.json", Buffer.from([255]))), /文本编码/u);
  assert.throws(
    () => review(entry("package/package.json", Buffer.alloc(256 * 1024 + 1))),
    /包清单大小或类型/u,
  );
  assert.throws(
    () => review(entry("package/package.json", Buffer.alloc(0), { type: "5" })),
    /包清单大小或类型/u,
  );
});
