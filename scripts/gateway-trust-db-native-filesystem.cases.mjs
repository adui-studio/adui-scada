import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { spawn, spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { gzipSync, zstdCompressSync } from "node:zlib";
import test from "node:test";
import { createNativeToolFilesystemModel } from "./gateway-trust-db-native-filesystem.mjs";
import { reviewGatewayTrustNativeToolArchive, reviewGatewayTrustNativeToolFilesystemArchive, reviewGatewayTrustNativeToolPayloadArchive } from "./gateway-trust-db-native-archive.mjs";
import { reviewNativeToolBaseMetadata } from "./gateway-trust-db-native-base.mjs";
import { runGatewayTrustNativeToolFilesystem } from "./gateway-trust-db-native-filesystem-run.mjs";
import { runGatewayTrustNativeToolPayload } from "./gateway-trust-db-native-payload-run.mjs";

/** @typedef {{type?: string, target?: string, mode?: number, uid?: number, gid?: number, prefix?: string}} EntryOptions 归档测试条目选项 */

/** @param {string} name 原始归档路径 @param {Buffer} data 原始文件字节 @param {EntryOptions} options 测试选项 */
function entry(name, data = Buffer.alloc(0), options = {}) {
  const header = Buffer.alloc(512);
  const { type = "0", target = "", mode = 0o644, uid = 0, gid = 0, prefix = "" } = options;
  header.write(name, 0, 100, "utf8");
  header.write(mode.toString(8).padStart(7, "0") + "\0", 100, "ascii");
  header.write(uid.toString(8).padStart(7, "0") + "\0", 108, "ascii");
  header.write(gid.toString(8).padStart(7, "0") + "\0", 116, "ascii");
  header.write(data.length.toString(8).padStart(11, "0") + "\0", 124, "ascii");
  header.write("00000000000\0", 136, "ascii");
  header.fill(32, 148, 156);
  header.write(type, 156, "ascii");
  header.write(target, 157, 100, "utf8");
  header.write("ustar\0", 257, "ascii");
  header.write("00", 263, "ascii");
  header.write(prefix, 345, 155, "utf8");
  header.write(header.reduce((sum, byte) => sum + byte, 0).toString(8).padStart(6, "0") + "\0 ", 148, "ascii");
  return Buffer.concat([header, data, Buffer.alloc((512 - data.length % 512) % 512)]);
}

/** @param {string} name 普通文件名 @param {string} value 合成字节 @param {EntryOptions} options 测试元数据 */
const file = (name, value = "合成文件", options = {}) => entry(name, Buffer.from(value), options);
/** @param {string} name 目录名 */
const dir = (name) => entry(name, Buffer.alloc(0), { type: "5", mode: 0o755 });
/** @param {string} name 符号链接名 @param {string} target 原始目标 */
const sym = (name, target) => entry(name, Buffer.alloc(0), { type: "2", target });
/** @param {string} name 硬链接名 @param {string} target 同层目标 @param {EntryOptions} options 测试元数据 */
const hard = (name, target, options = {}) => entry(name, Buffer.alloc(0), { ...options, type: "1", target });
/** @param {Buffer[]} entries 按顺序排列的条目 */
const layer = (...entries) => Buffer.concat([...entries, Buffer.alloc(1024)]);
/** @param {string} value 合成内容 */
const digest = (value) => "sha256:" + createHash("sha256").update(value).digest("hex");
const root = "workspace/node_modules";
const server = "workspace/apps/server/node_modules";
const store = root + "/.pnpm/pkg@1/node_modules/pkg";
const model = () => {
  const fs = createNativeToolFilesystemModel();
  fs.apply(layer(dir(root), dir(server)));
  return fs;
};

/** @param {string} key PAX 字段名 @param {string} value PAX 原始值 */
function pax(key, value) {
  const text = " " + key + "=" + value + "\n";
  let length = Buffer.byteLength(text) + 1;
  while (String(length).length + Buffer.byteLength(text) !== length) length = String(length).length + Buffer.byteLength(text);
  return Buffer.from(String(length) + text);
}

void test("普通文件和分层覆盖保留真实字节摘要，不解包或执行", () => {
  const fs = model();
  fs.apply(layer(dir("./usr/"), file("usr/bin/tool", "旧内容", { mode: 0o4755 }), file(store + "/index.js", "旧版本")));
  fs.apply(layer(file(store + "/index.js", "新版本")));
  assert.equal(fs.inspect(store + "/index.js")?.digest, digest("新版本"));
  assert.equal(fs.inspect("usr/bin")?.mode, null);
  const report = fs.finish();
  assert.equal(report.modeledLayerCount, 3);
  assert.equal(report.privilegedEntryCount, 1);
  assert.equal(report.innerTarModelVerified, true);
  assert.ok(Object.isFrozen(report));
  assert.throws(() => fs.apply(layer()), /已失效或封存/u);
});

void test("whiteout 及 opaque 仅隐藏低层且不受本层标记排列影响", () => {
  const fs = model();
  fs.apply(layer(file(root + "/old/x"), file(root + "/opaque/old"), file(root + "/keep")));
  fs.apply(layer(file(root + "/old/new"), file(root + "/opaque/new"), entry(root + "/.wh.old"), entry(root + "/opaque/.wh..wh..opq")));
  assert.equal(fs.inspect(root + "/old/x"), undefined);
  assert.equal(fs.inspect(root + "/opaque/old"), undefined);
  assert.ok(fs.inspect(root + "/old/new") && fs.inspect(root + "/opaque/new") && fs.inspect(root + "/keep"));
  assert.equal(fs.inspect(root + "/.wh.old"), undefined);
  const report = fs.finish();
  assert.equal(report.whiteoutCount, 1);
  assert.equal(report.opaqueWhiteoutCount, 1);
});

void test("目录属性更新保留低层子项，非空目录替换必须显式删除", () => {
  const fs = model();
  fs.apply(layer(file(root + "/a/x")));
  fs.apply(layer(dir(root + "/a")));
  assert.equal(fs.inspect(root + "/a")?.mode, 0o755);
  assert.ok(fs.inspect(root + "/a/x"));
  assert.throws(() => fs.apply(layer(file(root + "/a"))), /非空目录替换/u);
  assert.throws(() => fs.inspect(root), /已失效或封存/u);
  const replacement = model();
  replacement.apply(layer(file(root + "/a/x")));
  replacement.apply(layer(entry(root + "/.wh.a"), file(root + "/a")));
  assert.equal(replacement.inspect(root + "/a")?.kind, "file");
  assert.equal(replacement.inspect(root + "/a/x"), undefined);
});

void test("支持 USTAR 前缀及局部 PAX 长路径和长链接原文", () => {
  const fs = model();
  const long = "pkg-" + "x".repeat(120);
  const target = root + "/" + long;
  const records = Buffer.concat([pax("path", target), pax("mtime", "123.456")]);
  fs.apply(layer(file("index.js", "前缀", { prefix: root + "/prefix" }), entry("PaxHeaders/path", records, { type: "x" }), dir("fallback"),
    entry("PaxHeaders/link", pax("linkpath", long), { type: "x" }), sym(root + "/alias", "fallback")));
  assert.equal(fs.inspect(root + "/prefix/index.js")?.digest, digest("前缀"));
  assert.equal(fs.inspect(target)?.kind, "directory");
  assert.equal(fs.inspect(root + "/alias")?.target, long);
  assert.equal(fs.finish().dependencyLinkCount, 1);
});

void test("pnpm 相对链接及跨两个批准根的链接按实际分量解析", () => {
  const fs = model();
  fs.apply(layer(file(store + "/index.js"), sym(root + "/pkg", ".pnpm/pkg@1/node_modules/pkg"), sym(server + "/pkg", "../../../node_modules/pkg"), sym(server + "/entry", "pkg/index.js"), sym("bin", "usr/bin")));
  assert.equal(fs.finish().dependencyLinkCount, 3);
});

void test("拒绝依赖绝对链接、工作区逃逸、缺失及循环，不能续用失败模型", () => {
  for (const items of [
    [sym(root + "/a", "/workspace/node_modules")],
    [sym(server + "/a", "../../../packages/core")],
    [sym(root + "/a", "missing")],
    [sym(root + "/a", "b"), sym(root + "/b", "a")],
    [sym(root + "/a", ".")],
    [file(root + "/a"), sym(root + "/b", "a/../a")],
    [sym(root + "/a", "../outside/../node_modules")],
  ]) {
    const fs = model();
    fs.apply(layer(...items));
    assert.throws(() => fs.finish(), /依赖链接/u);
    assert.throws(() => fs.apply(layer()), /已失效或封存/u);
  }
});

void test("硬链接共享同层文件身份，后续覆盖源路径不修改旧别名", () => {
  const fs = model();
  fs.apply(layer(file(root + "/source", "原件"), hard(root + "/alias", root + "/source"), hard(root + "/alias2", root + "/alias")));
  const source = fs.inspect(root + "/source");
  assert.equal(fs.inspect(root + "/alias"), source);
  assert.equal(fs.inspect(root + "/alias2"), source);
  fs.apply(layer(file(root + "/source", "替换")));
  assert.equal(fs.inspect(root + "/alias")?.digest, digest("原件"));
  assert.notEqual(fs.inspect(root + "/source")?.inode, source?.inode);
  assert.equal(fs.finish().regularFileCount, 3);
});

void test("拒绝前向、跨层、跨区域、目录和不同所有者的硬链接", () => {
  for (const items of [
    [hard(root + "/alias", root + "/later"), file(root + "/later")],
    [hard(root + "/alias", root + "/lower")],
    [file("etc/source"), hard(root + "/alias", "etc/source")],
    [file(root + "/source"), hard("etc/alias", root + "/source")],
    [dir(root + "/source"), hard(root + "/alias", root + "/source")],
    [file(root + "/source"), hard(root + "/alias", root + "/source", { uid: 1 })],
  ]) {
    const fs = model();
    fs.apply(layer(file(root + "/lower")));
    assert.throws(() => fs.apply(layer(...items)), /硬链接身份或区域/u);
  }
});

void test("拒绝普通路径穿越、重复路径、非法链接和经链接写入", () => {
  for (const items of [[file("../outside")], [file("/absolute")], [file("a\\b")], [file("C:/drive")], [file("a//b")], [file("a/../b")], [file("a\nname")], [file("a"), file("./a")], [sym("a", "../outside")], [sym("a", "usr"), file("a/b")], [sym("a", "usr"), entry("a/.wh.b")]]) {
    const fs = model();
    assert.throws(() => fs.apply(layer(...items)), /可信采集原生工具文件系统审核失败/u);
  }
});

void test("拒绝未知 PAX、全局扩展、设备、非法 whiteout 和残留扩展", () => {
  for (const items of [
    [entry("PaxHeaders/x", pax("SCHILY.xattr.security.capability", "合成"), { type: "x" }), file("x")],
    [entry("PaxHeaders/x", pax("path", "x"), { type: "g" }), file("x")],
    [entry("device", Buffer.alloc(0), { type: "3" })],
    [file(".wh.x", "非空")], [entry(".wh..")], [entry(".wh..wh.unknown")],
    [entry("PaxHeaders/x", pax("path", "x"), { type: "x" })],
    [entry("PaxHeaders/x", Buffer.concat([pax("path", "x"), pax("path", "y")]), { type: "x" }), file("x")],
    [entry("PaxHeaders/x", Buffer.from("99 path=x\n"), { type: "x" }), file("x")],
  ]) assert.throws(() => model().apply(layer(...items)), /可信采集原生工具文件系统审核失败/u);
});

void test("拒绝 TAR 校验和、数据填充、截断及结束标记异常", () => {
  const raw = layer(file("x"));
  const damaged = Buffer.from(raw);
  damaged[0] ^= 1;
  const padding = Buffer.from(raw);
  padding[1023] = 1;
  const trailing = Buffer.from(raw);
  trailing[trailing.length - 1] = 1;
  for (const value of [damaged, padding, trailing, raw.subarray(0, raw.length - 512), raw.subarray(0, -1)]) assert.throws(() => model().apply(value), /可信采集原生工具文件系统审核失败/u);
});

void test("缺失依赖根、覆盖依赖根及共享缓冲不能签发模型证据", () => {
  const fs = createNativeToolFilesystemModel();
  fs.apply(layer(file("etc/file")));
  assert.throws(() => fs.finish(), /依赖根目录/u);
  const replaced = model();
  replaced.apply(layer(sym(root, "../other")));
  assert.throws(() => replaced.finish(), /依赖根目录/u);
  assert.throws(() => model().apply(Buffer.from(new SharedArrayBuffer(1024))), /字节范围/u);
});

const manifestType = "application/vnd.oci.image.manifest.v1+json";
const indexType = "application/vnd.oci.image.index.v1+json";
const configType = "application/vnd.oci.image.config.v1+json";
const layerType = "application/vnd.oci.image.layer.v1.tar";
/** @param {unknown} value 合成原始 JSON */
const json = (value) => Buffer.from(JSON.stringify(value));
/** @param {string} mediaType OCI 媒体类型 @param {Buffer} raw 原始证据字节 */
const describe = (mediaType, raw) => ({ mediaType, digest: "sha256:" + createHash("sha256").update(raw).digest("hex"), size: raw.length });

/** @param {Buffer[]} decoded 独立合成层 @param {boolean} legacy 传统镜像身份 */
function ociFixture(decoded, legacy = false) {
  /** @type {Map<string, Buffer>} 实际归档内的 Blob */
  const blobs = new Map();
  /** @param {string} mediaType 媒体类型 @param {Buffer} raw 原始字节 */
  const add = (mediaType, raw) => {
    const item = describe(mediaType, raw);
    blobs.set("blobs/sha256/" + item.digest.slice(7), raw);
    return item;
  };
  const layers = decoded.map((raw, index) => index % 3 === 0 ? add(layerType, raw) : index % 3 === 1 ? add(layerType + "+gzip", gzipSync(raw)) : add(layerType + "+zstd", zstdCompressSync(raw)));
  const diffIds = decoded.map((raw) => describe(layerType, raw).digest);
  const config = { os: "linux", architecture: "amd64", rootfs: { type: "layers", diff_ids: diffIds }, config: {
    User: "10000:10000", WorkingDir: "/workspace", Entrypoint: ["/bin/false"], Cmd: null,
    Labels: { "org.adui.scada.scope": "gateway-trust-native-tool" }, Env: ["PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin", "NODE_VERSION=24.18.0", "HOME=/tmp"],
  } };
  const configRaw = json(config);
  const configDescriptor = add(configType, configRaw);
  const manifestRaw = json({ schemaVersion: 2, mediaType: manifestType, config: configDescriptor, layers });
  const manifest = add(manifestType, manifestRaw);
  const metadata = json({ "containerimage.digest": manifest.digest, "containerimage.descriptor": manifest, "containerimage.config.digest": configDescriptor.digest });
  const iid = legacy ? configDescriptor.digest : manifest.digest;
  const inspect = json({ Id: iid, Descriptor: legacy ? null : manifest, Os: "linux", Architecture: "amd64", RootFS: { Type: "layers", Layers: diffIds }, Config: config.config });
  blobs.set("oci-layout", json({ imageLayoutVersion: "1.0.0" }));
  blobs.set("index.json", json({ schemaVersion: 2, manifests: [manifest] }));
  const archive = () => layer(...Array.from(blobs, ([path, raw]) => entry(path, raw)));
  const index = json({ schemaVersion: 2, mediaType: indexType, manifests: [{ ...manifest, platform: { os: "linux", architecture: "amd64" } }] });
  return { archive, blobs, layers, metadata, inspect, iid, material: { index, manifest: manifestRaw, config: configRaw } };
}

const baseLayer = layer(file("usr/local/bin/node", "合成基础文件"), sym("bin", "usr/bin"));
const workspaceLayer = layer(dir(root), dir(server), file(store + "/index.js", "合成依赖"), sym(root + "/pkg", ".pnpm/pkg@1/node_modules/pkg"));

void test("真实 OCI 三种编码的已核验层接入模型且原摘要入口保持不变", () => {
  for (const legacy of [false, true]) {
    const f = ociFixture([baseLayer, workspaceLayer, layer(sym(server + "/pkg", "../../../node_modules/pkg"))], legacy);
    const raw = f.archive();
    const original = reviewGatewayTrustNativeToolArchive(raw, f.metadata, f.inspect);
    const report = reviewGatewayTrustNativeToolFilesystemArchive(raw, f.metadata, f.inspect);
    assert.equal(original.status, "GATEWAY_TRUST_NATIVE_TOOL_ARCHIVE_DIGESTS_REVIEWED");
    assert.equal(Object.hasOwn(original, "innerTarModelVerified"), false);
    assert.equal(report.status, "GATEWAY_TRUST_NATIVE_TOOL_FILESYSTEM_MODEL_REVIEWED");
    assert.equal(report.archiveDigest, original.archiveDigest);
    assert.deepEqual(report.layers, original.layers);
    assert.equal(report.modeledLayerCount, 3);
    assert.equal(report.dependencyLinkCount, 2);
    for (const key of ["filesystemSemanticsVerified", "dependencyClosureVerified", "imageContentVerified", "imageSecurityVerified", "toolImageApproved", "startupAdmitted", "databaseAdmissionPassed", "databaseWriteAdmitted", "productionAdmitted"]) assert.equal(Object.getOwnPropertyDescriptor(report, key)?.value, false);
  }
});

void test("自洽的恶意内层摘要仍被文件系统审核拒绝，篡改 Blob 仍由原门禁拒绝", () => {
  const f = ociFixture([baseLayer, workspaceLayer, layer(file("../escape"))]);
  assert.equal(reviewGatewayTrustNativeToolArchive(f.archive(), f.metadata, f.inspect).layerDigestsVerified, true);
  assert.throws(() => reviewGatewayTrustNativeToolFilesystemArchive(f.archive(), f.metadata, f.inspect), /内层 TAR 非规范路径/u);
  const g = ociFixture([baseLayer, workspaceLayer]);
  const path = "blobs/sha256/" + g.layers[1].digest.slice(7);
  const raw = g.blobs.get(path);
  assert.ok(raw);
  const damaged = Buffer.from(raw);
  damaged[0] ^= 1;
  g.blobs.set(path, damaged);
  assert.throws(() => reviewGatewayTrustNativeToolFilesystemArchive(g.archive(), g.metadata, g.inspect), /归档 Blob 摘要或长度/u);
});

/** @param {ReturnType<typeof ociFixture>} fixture 合成候选归档 @param {Buffer} runtimeLayer 独立运行基础层夹具 */
function runnerFixture(fixture, runtimeLayer = baseLayer) {
  const original = Buffer.from("原构建报告");
  const buildBase = ociFixture([layer(file("build-only"))]).material;
  const runtimeBase = ociFixture([runtimeLayer]).material;
  const materials = { bookworm: buildBase, "bookworm-slim": runtimeBase };
  /** @type {string[][]} 实际命令参数顺序 */
  const calls = [];
  /** @type {string[]} 实际临时归档路径 */
  const paths = [];
  let reads = 0;
  let receipts = 0;
  /** @type {Parameters<typeof runGatewayTrustNativeToolFilesystem>[2]} 内部固定编排替身 */
  const ports = {
    readBases: () => { reads++; return materials; },
    reviewBases: (value) => ({ build: reviewNativeToolBaseMetadata(describe(indexType, buildBase.index).digest, value.bookworm), runtime: reviewNativeToolBaseMetadata(describe(indexType, runtimeBase.index).digest, value["bookworm-slim"]) }),
    exportPorts: {
      reviewReceipt: (_root, raw) => {
        receipts++;
        assert.deepEqual(raw, original);
        return { report: { evidenceDirectory: "固定回执", retainedEvidenceMatched: true }, metadata: fixture.metadata, inspect: fixture.inspect, iid: fixture.iid };
      },
      createRunner: () => ({ startPiped: (args) => {
        calls.push(args);
        const raw = args[1] === "save" ? fixture.archive() : fixture.inspect;
        return spawn(process.execPath, ["-e", "process.stdout.write(require('node:zlib').gunzipSync(Buffer.from(process.argv[1], 'base64')))", gzipSync(raw).toString("base64")], { stdio: ["pipe", "pipe", "pipe"], shell: false, windowsHide: true });
      } }),
      readBounded: (path, limit) => {
        paths.push(path);
        const raw = readFileSync(path);
        assert.ok(raw.length <= limit);
        return raw;
      },
    },
  };
  return { original, ports, paths, calls, counts: () => ({ reads, receipts }) };
}

void test("同次真实 Node 二进制导出编排绑定基础前缀及模型并完成后置证据和回收", async () => {
  const candidate = ociFixture([baseLayer, workspaceLayer]);
  const f = runnerFixture(candidate);
  const report = await runGatewayTrustNativeToolFilesystem("固定仓库", f.original, f.ports);
  assert.equal(report.status, "GATEWAY_TRUST_NATIVE_TOOL_FILESYSTEM_MODEL_REVIEWED");
  assert.equal(report.innerTarModelVerified, true);
  assert.equal(report.dependencyLinkTargetsVerified, true);
  assert.equal(report.runtimeBaseLayerPrefixVerified, true);
  assert.equal(report.baseEvidenceRechecked, true);
  assert.equal(Object.getOwnPropertyDescriptor(report, "archiveReclaimed")?.value, true);
  assert.deepEqual(f.counts(), { reads: 2, receipts: 2 });
  assert.deepEqual(f.calls, [["image", "inspect", "--format", "{{json .}}", candidate.iid], ["image", "save", candidate.iid], ["image", "inspect", "--format", "{{json .}}", candidate.iid]]);
  assert.equal(f.paths.length, 1);
  assert.equal(existsSync(f.paths[0]), false);
});

void test("同次候选存在未装配的 workspace 链接时拒绝并回收，不签发报告", async () => {
  const f = runnerFixture(ociFixture([baseLayer, workspaceLayer, layer(sym(server + "/core", "../../../packages/core"))]));
  await assert.rejects(runGatewayTrustNativeToolFilesystem("固定仓库", f.original, f.ports), /同次原始 OCI 与内层文件系统审核/u);
  assert.deepEqual(f.counts(), { reads: 1, receipts: 1 });
  assert.equal(f.paths.length, 1);
  assert.equal(existsSync(f.paths[0]), false);
});

void test("真实 CLI 不允许缺少确认、替代确认或正确确认下空报告", () => {
  const script = fileURLToPath(new URL("./gateway-trust-db-native-filesystem-run.mjs", import.meta.url));
  const flag = "--confirm-review-gateway-trust-native-tool-filesystem";
  for (const args of [[], [flag, flag], ["--confirm-review-gateway-trust-native-tool-base"], [flag]]) {
    const result = spawnSync(process.execPath, [script, ...args], { input: "", encoding: "utf8", timeout: 10000, windowsHide: true, shell: false });
    assert.equal(result.error, undefined);
    assert.equal(result.status, 1);
    assert.equal(result.signal, null);
    assert.equal(result.stdout, "");
    assert.equal(result.stderr, "可信采集原生工具文件系统复验失败：" + (args.length === 1 && args[0] === flag ? "原构建报告标准输入" : "需要唯一固定确认参数") + "\n");
  }
});

// 真实固定 Git Blob 的原始文本金样，不从当前工作区 Manifest 推断构建输入。
const fixedServerManifest = Buffer.from(`{
  "name": "@adui/scada-server",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "scripts": {
    "build": "pnpm --filter @adui/scada-core run build:node && pnpm run db:generate && nest build",
    "typecheck": "pnpm --filter @adui/scada-core run build:node && pnpm run db:generate && tsc --noEmit -p tsconfig.json",
    "start": "pnpm --filter @adui/scada-core run build:node && pnpm run db:generate && nest start",
    "start:dev": "pnpm --filter @adui/scada-core run build:node && pnpm run db:generate && nest start --watch",
    "start:prod": "node dist/main.js",
    "test": "vp test run --config vitest.config.ts",
    "test:watch": "vp test --config vitest.config.ts",
    "test:e2e": "vp test run --config vitest.config.e2e.ts",
    "db:generate": "node prisma8-fresh-install.mjs --runtime-emit",
    "db:prisma8:emit": "pnpm run db:generate"
  },
  "dependencies": {
    "@adui/scada-core": "workspace:*",
    "@nestjs/common": "catalog:",
    "@nestjs/config": "catalog:",
    "@nestjs/core": "catalog:",
    "@nestjs/platform-express": "catalog:",
    "@nestjs/swagger": "catalog:",
    "@nestjs/terminus": "catalog:",
    "@prisma/orm-postgres": "catalog:",
    "helmet": "catalog:",
    "nestjs-pino": "catalog:",
    "openid-client": "catalog:",
    "pg": "catalog:",
    "pino": "catalog:",
    "pino-http": "catalog:",
    "reflect-metadata": "catalog:",
    "rxjs": "catalog:",
    "zod": "catalog:"
  },
  "devDependencies": {
    "@adui/tsconfig": "workspace:*",
    "@nestjs/cli": "catalog:",
    "@nestjs/schematics": "catalog:",
    "@nestjs/testing": "catalog:",
    "@types/node": "catalog:",
    "@types/pg": "catalog:",
    "@types/supertest": "catalog:",
    "pino-pretty": "catalog:",
    "prisma": "catalog:",
    "supertest": "catalog:",
    "typescript": "catalog:",
    "vite-plus": "catalog:"
  }
}
`);
const nativeNode = "合成基础 Node 可执行文件";
const nativeCli = "合成 Prisma 入口文件";
const payloadBase = layer(file("usr/local/bin/node", nativeNode, { mode: 0o755 }));
const payloadBaseIds = [describe(layerType, payloadBase).digest];
const fixedInput = {
  sourceCommit: "380b605e2f292128df17b0db56c5062bd3f4bf08",
  files: [{ path: "apps/server/package.json", blob: "58880a329e51501bbcb4b72d0288da1f4e30d2af", size: fixedServerManifest.length, sha256: createHash("sha256").update(fixedServerManifest).digest("hex") }],
};
const payloadPackages = [
  { name: "prisma", version: "8.0.0-rc.35" },
  { name: "@prisma/orm-postgres", version: "8.0.0-rc.25" },
  { name: "pg", version: "8.23.1" },
];
/** @param {string} name 固定包名称 @param {string} version 固定包版本 */
const packageRoot = (name, version) => root + "/.pnpm/" + name.replace("/", "+") + "@" + version + "/node_modules/" + name;
const prismaRoot = packageRoot("prisma", "8.0.0-rc.35");
const payloadManifestPath = "workspace/apps/server/package.json";
const payloadInputPath = "workspace/input-evidence.json";
const payloadProbePath = "workspace/evidence/tool-payload.json";
/** @param {string} path 合成规范长路径 @param {Buffer} raw 原始字节 @param {EntryOptions} options 头字段 */
function longEntry(path, raw, options = {}) {
  if (Buffer.byteLength(path) <= 100) return entry(path, raw, options);
  const split = path.lastIndexOf("/");
  return entry(path.slice(split + 1), raw, { ...options, prefix: path.slice(0, split) });
}

/** @typedef {{raw: Buffer, options: EntryOptions}} PayloadFixtureEntry 固定载荷夹具条目 */
/** @param {(entries: Map<string, PayloadFixtureEntry>) => void} [edit] 合成载荷故障变换 @param {Buffer[]} [extraLayers] 附加恶意层 @param {Buffer} [base] 候选实际基础层 */
function payloadFixture(edit, extraLayers = [], base = payloadBase) {
  /** @type {Map<string, PayloadFixtureEntry>} 合成实际路径及文件字节 */
  const entries = new Map();
  /** @param {string} path 归档路径 @param {Buffer} raw 原始字节 @param {EntryOptions} options 归档属性 */
  const add = (path, raw, options = {}) => entries.set(path, { raw, options });
  for (const path of ["workspace", "workspace/apps", "workspace/apps/server", root, server]) add(path, Buffer.alloc(0), { type: "5", mode: 0o755 });
  add("workspace/evidence", Buffer.alloc(0), { type: "5", mode: 0o755, uid: 10000, gid: 10000 });
  add(payloadManifestPath, fixedServerManifest, { mode: 0o444 });
  add(payloadInputPath, json(fixedInput));
  const manifests = payloadPackages.map(({ name, version }) => {
    const location = packageRoot(name, version);
    const raw = json({ name, version, ...(name === "prisma" ? { bin: { prisma: "./build/index.js" } } : {}) });
    add(location + "/package.json", raw);
    const target = (name.startsWith("@") ? "../../../../" : "../../../") + location.slice("workspace/".length);
    add(server + "/" + name, Buffer.alloc(0), { type: "2", target, mode: 0o777 });
    return { name, version, manifestSha256: createHash("sha256").update(raw).digest("hex") };
  });
  add(prismaRoot + "/build/index.js", Buffer.from(nativeCli));
  add(payloadProbePath, json({ nodeVersion: "24.18.0", nodeSha256: digest(nativeNode).slice(7), packages: manifests, cliSha256: digest(nativeCli).slice(7),
    versionStdoutSha256: "a".repeat(64), versionStderrSha256: "b".repeat(64), imageContentVerified: false, baselineCatalogVerified: false,
    baselineAclVerified: false, planAdmitted: false, databaseAdmissionPassed: false, databaseWriteAdmitted: false, productionAdmitted: false }), { uid: 10000, gid: 10000 });
  edit?.(entries);
  return ociFixture([base, layer(...Array.from(entries, ([path, { raw, options }]) => longEntry(path, raw, options))), ...extraLayers]);
}

/** @param {ReturnType<typeof payloadFixture>} candidate 合成 OCI 实际字节 */
function reviewPayload(candidate) {
  return reviewGatewayTrustNativeToolPayloadArchive(candidate.archive(), candidate.metadata, candidate.inspect, payloadBaseIds, fixedInput);
}

void test("固定新增载荷从实际 OCI 核对 Server 原文、三包、Node 与 CLI，不执行版本探针", () => {
  assert.equal(fixedServerManifest.length, 1848);
  assert.equal(createHash("sha1").update("blob 1848\0").update(fixedServerManifest).digest("hex"), fixedInput.files[0].blob);
  const report = reviewPayload(payloadFixture());
  assert.equal(report.addedPayloadLayerCount, 1);
  assert.equal(report.addedPayloadPolicyVerified, true);
  assert.equal(report.fixedInputEvidenceMatched, true);
  assert.equal(report.fixedToolFilesMatched, true);
  assert.equal(report.nodeSha256, digest(nativeNode).slice(7));
  assert.equal(report.cliSha256, digest(nativeCli).slice(7));
  assert.deepEqual(report.packages.map(({ name, version }) => ({ name, version })), payloadPackages);
  for (const key of ["versionProbeOutputVerified", "filesystemSemanticsVerified", "dependencyClosureVerified", "imageContentVerified", "imageSecurityVerified", "startupAdmitted", "databaseAdmissionPassed", "databaseWriteAdmitted", "productionAdmitted"]) assert.equal(Object.getOwnPropertyDescriptor(report, key)?.value, false);
});

void test("新增层越出固定目录、whiteout、敏感名称及基础工作区注入必须拒绝", () => {
  for (const item of [file("etc/passwd"), file("workspace/apps/server/src/main.ts"), file("workspace/evidence/other.json"), file(root + "/pkg/.env"), file(root + "/pkg/.npmrc"), entry(root + "/.wh.pkg"), entry(root + "/.wh..wh..opq")]) {
    assert.throws(() => reviewPayload(payloadFixture(undefined, [layer(item)])), /新增层路径或删除标记/u);
  }
  assert.throws(() => reviewPayload(payloadFixture(undefined, [], layer(file("usr/local/bin/node", nativeNode, { mode: 0o755 }), dir("workspace")))), /基础镜像已包含候选工作区/u);
});

void test("新增层提权、额外写权限、错误所有者与固定目录隐式属性必须拒绝", () => {
  for (const options of [{ mode: 0o4755 }, { mode: 0o666 }, { uid: 10000, gid: 10000 }]) {
    assert.throws(() => reviewPayload(payloadFixture(undefined, [layer(file(root + "/extra", "内容", options))])), /新增层权限|新增层所有者/u);
  }
  assert.throws(() => reviewPayload(payloadFixture((entries) => entries.delete("workspace/apps"))), /固定目录缺少显式属性/u);
  assert.throws(() => reviewPayload(payloadFixture((entries) => entries.set(payloadProbePath, { raw: Buffer.from("{}"), options: {} }))), /版本探针证据所有者/u);
});

void test("Server 原始 Git Blob、固定权限及同路径再覆盖不得由自报摘要替代", () => {
  assert.throws(() => reviewPayload(payloadFixture((entries) => entries.set(payloadManifestPath, { raw: Buffer.concat([fixedServerManifest, Buffer.from(" ")]), options: { mode: 0o444 } }))), /固定 Server 清单原文或权限/u);
  assert.throws(() => reviewPayload(payloadFixture((entries) => entries.set(payloadManifestPath, { raw: fixedServerManifest, options: { mode: 0o644 } }))), /固定 Server 清单原文或权限/u);
  assert.throws(() => reviewPayload(payloadFixture(undefined, [layer(entry(payloadManifestPath, fixedServerManifest, { mode: 0o444 }))])), /原始字节范围或重复路径/u);
});

void test("三包名称版本、虚拟存储位置及实际 Prisma 入口越界均独立拒绝", () => {
  const path = prismaRoot + "/package.json";
  for (const value of [{ name: "wrong", version: "8.0.0-rc.35" }, { name: "prisma", version: "8.0.0-rc.34" }]) {
    assert.throws(() => reviewPayload(payloadFixture((entries) => entries.set(path, { raw: json(value), options: {} }))), /固定依赖名称或版本/u);
  }
  for (const bin of ["../outside.js", "/bin/false", "build/../index.js", "build//index.js"]) {
    assert.throws(() => reviewPayload(payloadFixture((entries) => entries.set(path, { raw: json({ name: "prisma", version: "8.0.0-rc.35", bin }), options: {} }))), /固定 Prisma 入口路径/u);
  }
  assert.throws(() => reviewPayload(payloadFixture((entries) => entries.delete(prismaRoot + "/build/index.js"))), /固定 Prisma 入口文件身份/u);
  assert.throws(() => reviewPayload(payloadFixture((entries) => {
    entries.set(root + "/fake/package.json", { raw: json(payloadPackages[0]), options: {} });
    entries.set(server + "/prisma", { raw: Buffer.alloc(0), options: { type: "2", target: "../../../node_modules/fake" } });
  })), /固定依赖虚拟存储位置/u);
});

void test("独立输入证据与镜像探针的实际文件摘要或准入标志不一致均拒绝", () => {
  assert.throws(() => reviewPayload(payloadFixture((entries) => entries.set(payloadInputPath, { raw: json({ ...fixedInput, extra: true }), options: {} }))), /镜像输入证据与独立原件不一致/u);
  for (const change of [{ nodeSha256: "0".repeat(64) }, { cliSha256: "0".repeat(64) }, { packages: [] }, { imageContentVerified: true }, { versionStdoutSha256: "伪造" }]) {
    assert.throws(() => reviewPayload(payloadFixture((entries) => {
      const old = entries.get(payloadProbePath);
      assert.ok(old);
      entries.set(payloadProbePath, { ...old, raw: json({ ...JSON.parse(old.raw.toString("utf8")), ...change }) });
    })), /版本探针与实际镜像文件摘要不一致/u);
  }
  assert.throws(() => reviewPayload(payloadFixture((entries) => entries.set(prismaRoot + "/build/index.js", { raw: Buffer.from("篡改入口"), options: {} }))), /版本探针与实际镜像文件摘要不一致/u);
});

void test("新增载荷不能使用错误或稀疏的独立基础层 DiffID 列表", () => {
  const candidate = payloadFixture();
  for (const base of [[], ["sha256:" + "0".repeat(64)], Array.from({ length: 1 }), [...payloadBaseIds, ...payloadBaseIds]]) {
    assert.throws(() => reviewGatewayTrustNativeToolPayloadArchive(candidate.archive(), candidate.metadata, candidate.inspect, base, fixedInput), /固定载荷基础层|基础镜像已包含候选工作区/u);
  }
});

void test("固定载荷真实子进程编排绑定独立基础与回执，成功后回收", async () => {
  const candidate = payloadFixture();
  const f = runnerFixture(candidate, payloadBase);
  const report = await runGatewayTrustNativeToolPayload("固定仓库", f.original, { ...f.ports, readInput: () => fixedInput });
  assert.equal(report.status, "GATEWAY_TRUST_NATIVE_TOOL_FIXED_PAYLOAD_REVIEWED");
  assert.equal(report.runtimeBaseLayerPrefixVerified, true);
  assert.equal(report.fixedToolFilesMatched, true);
  assert.equal(report.baseEvidenceRechecked, true);
  assert.equal(Object.getOwnPropertyDescriptor(report, "archiveReclaimed")?.value, true);
  assert.deepEqual(f.counts(), { reads: 2, receipts: 2 });
  assert.equal(f.paths.length, 1);
  assert.equal(existsSync(f.paths[0]), false);
});

void test("固定输入读取失败先于 Docker，实际恶意新增载荷拒绝仍回收", async () => {
  const candidate = payloadFixture();
  const f = runnerFixture(candidate, payloadBase);
  await assert.rejects(runGatewayTrustNativeToolPayload("固定仓库", f.original, { ...f.ports, readInput: () => { throw new Error("敏感外部异常"); } }), /独立固定构建输入复验/u);
  assert.deepEqual(f.calls, []);
  const g = runnerFixture(payloadFixture(undefined, [layer(file("etc/evil"))]), payloadBase);
  await assert.rejects(runGatewayTrustNativeToolPayload("固定仓库", g.original, { ...g.ports, readInput: () => fixedInput }), /同次原始 OCI 与固定新增载荷审核/u);
  assert.equal(g.paths.length, 1);
  assert.equal(existsSync(g.paths[0]), false);
});

void test("固定载荷真实 CLI 只接受唯一确认参数，空原报告仍拒绝", () => {
  const script = fileURLToPath(new URL("./gateway-trust-db-native-payload-run.mjs", import.meta.url));
  const flag = "--confirm-review-gateway-trust-native-tool-payload";
  for (const args of [[], [flag, flag], ["--confirm-review-gateway-trust-native-tool-filesystem"], [flag]]) {
    const result = spawnSync(process.execPath, [script, ...args], { input: "", encoding: "utf8", timeout: 10000, windowsHide: true, shell: false });
    assert.equal(result.error, undefined);
    assert.equal(result.status, 1);
    assert.equal(result.signal, null);
    assert.equal(result.stdout, "");
    assert.equal(result.stderr, "可信采集原生工具载荷复验失败：" + (args.length === 1 && args[0] === flag ? "原构建报告标准输入" : "需要唯一固定确认参数") + "\n");
  }
});
