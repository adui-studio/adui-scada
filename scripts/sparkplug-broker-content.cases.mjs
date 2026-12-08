import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { gzipSync, zstdCompressSync } from "node:zlib";
import { SPARKPLUG_BUILD_BASE } from "./sparkplug-broker-build-identity.mjs";
import {
  scanSparkplugTar,
  verifySparkplugImageArchive,
} from "./sparkplug-broker-image-content.mjs";
import {
  reviewSparkplugCandidate,
  SPARKPLUG_CANDIDATE_ID,
  SPARKPLUG_CANDIDATE_INVENTORY,
} from "./sparkplug-broker-content.mjs";

const manifestType = "application/vnd.oci.image.manifest.v1+json";
const indexType = "application/vnd.oci.image.index.v1+json";
const configType = "application/vnd.oci.image.config.v1+json";
const layerType = "application/vnd.oci.image.layer.v1.tar";
const baseDigest = SPARKPLUG_BUILD_BASE.split("@")[1];
const digest = (bytes) => "sha256:" + createHash("sha256").update(bytes).digest("hex");
const json = (value) => Buffer.from(JSON.stringify(value));

/** @typedef {{path: string, data?: Buffer, type?: string, uid?: number, gid?: number, mode?: number, prefix?: string}} TarFixture 固定归档测试条目。 */

function putNumber(header, offset, length, value) {
  header.write(value.toString(8).padStart(length - 1, "0") + "\0", offset, length, "ascii");
}

/** @param {TarFixture[]} entries - 归档测试条目集合。 */
function tar(entries) {
  const chunks = [];
  for (const entry of entries) {
    const data = entry.data ?? Buffer.alloc(0);
    const header = Buffer.alloc(512);
    header.write(entry.path, 0, 100, "utf8");
    putNumber(header, 100, 8, entry.mode ?? 0o644);
    putNumber(header, 108, 8, entry.uid ?? 0);
    putNumber(header, 116, 8, entry.gid ?? 0);
    putNumber(header, 124, 12, data.length);
    putNumber(header, 136, 12, 0);
    header.fill(32, 148, 156);
    header.write(entry.type ?? "0", 156, 1, "ascii");
    header.write("ustar\0", 257, 6, "ascii");
    header.write("00", 263, 2, "ascii");
    if (entry.prefix) header.write(entry.prefix, 345, 155, "utf8");
    putNumber(
      header,
      148,
      8,
      header.reduce((sum, byte) => sum + byte, 0),
    );
    chunks.push(header, data, Buffer.alloc((512 - (data.length % 512)) % 512));
  }
  return Buffer.concat([...chunks, Buffer.alloc(1024)]);
}

function pax(key, value) {
  const body = Buffer.concat([Buffer.from(key + "="), Buffer.from(value), Buffer.from("\n")]);
  let length = body.length + 2;
  while (length !== body.length + String(length).length + 1)
    length = body.length + String(length).length + 1;
  return Buffer.concat([Buffer.from(String(length) + " "), body]);
}

const inventory = SPARKPLUG_CANDIDATE_INVENTORY.map((item) => {
  const bytes = Buffer.from("固定测试载荷：" + item.path);
  return { path: item.path, size: bytes.length, sha256: digest(bytes).slice(7) };
});

function payload() {
  return inventory.map((item) => ({
    path: "opt/hivemq/" + item.path,
    data: Buffer.from("固定测试载荷：" + item.path),
    uid: 10000,
    gid: 10000,
  }));
}

/** @param {{index?: boolean, entries?: TarFixture[], baseEntry?: TarFixture, wrongDiffId?: boolean, badConfig?: boolean, omitBlob?: boolean, tamperBlob?: boolean, wrongIndex?: boolean}} [options] - 镜像归档夹具的可选故障参数。 */
function fixture(options = {}) {
  /** @type {TarFixture[]} 归档文件条目集合。 */
  const files = [];
  const addBlob = (bytes, mediaType) => {
    const hash = digest(bytes);
    const path = "blobs/sha256/" + hash.slice(7);
    if (!files.some((item) => item.path === path)) files.push({ path, data: bytes });
    return { digest: hash, size: bytes.length, mediaType };
  };
  const rawLayers = Array.from({ length: 5 }, (_, number) =>
    tar([
      { path: "opt", type: "5", mode: 0o755 },
      { path: "opt/java/base-" + String(number), data: Buffer.from("基础层") },
      ...(number === 0 && options.baseEntry ? [options.baseEntry] : []),
    ]),
  );
  rawLayers.push(
    tar(options.entries ?? payload()),
    tar([{ path: "opt/hivemq", type: "5", mode: 0o755 }]),
  );
  const layers = rawLayers.map((bytes, index) =>
    index === 0
      ? addBlob(zstdCompressSync(bytes), layerType + "+zstd")
      : index === 5
        ? addBlob(gzipSync(bytes), layerType + "+gzip")
        : addBlob(bytes, layerType),
  );
  const diffIds = rawLayers.map(digest);
  if (options.wrongDiffId) diffIds[5] = digest(Buffer.from("不一致的文件系统层"));
  const config = {
    User: options.badConfig ? "root" : "10000:10000",
    WorkingDir: "/opt/hivemq",
    Entrypoint: ["/bin/false"],
    Labels: { "org.adui.scada.scope": "sparkplug-nonproduction-lab" },
  };
  const configDescriptor = addBlob(
    json({
      os: "linux",
      architecture: "amd64",
      config,
      rootfs: { type: "layers", diff_ids: diffIds },
    }),
    configType,
  );
  const manifest = addBlob(
    json({ schemaVersion: 2, mediaType: manifestType, config: configDescriptor, layers }),
    manifestType,
  );
  const target = options.index
    ? addBlob(
        json({
          schemaVersion: 2,
          mediaType: indexType,
          manifests: [
            { ...manifest, platform: { os: "linux", architecture: "amd64" } },
            {
              ...manifest,
              digest: digest(Buffer.from("不在审核范围的证明材料")),
              platform: { os: "unknown", architecture: "unknown" },
            },
          ],
        }),
        indexType,
      )
    : manifest;
  files.push({ path: "oci-layout", data: json({ imageLayoutVersion: "1.0.0" }) });
  files.push({
    path: "index.json",
    data: json({
      schemaVersion: 2,
      manifests: [options.wrongIndex ? { ...target, size: target.size + 1 } : target],
    }),
  });
  const layerPath = "blobs/sha256/" + layers[5].digest.slice(7);
  const altered = files
    .filter((item) => !(options.omitBlob && item.path === layerPath))
    .map((item) => {
      if (options.tamperBlob && item.path === layerPath && item.data) {
        const bytes = Buffer.from(item.data);
        bytes[0] ^= 1;
        return { ...item, data: bytes };
      }
      return item;
    });
  const base = {
    Id: baseDigest,
    Descriptor: { digest: baseDigest, size: 100, mediaType: manifestType },
    Os: "linux",
    Architecture: "amd64",
    RootFS: { Type: "layers", Layers: diffIds.slice(0, 5) },
  };
  const image = {
    ...base,
    Id: target.digest,
    Descriptor: target,
    Config: { ...config, User: "10000:10000" },
    RootFS: { Type: "layers", Layers: diffIds },
  };
  return { bytes: tar(altered), base, image, manifest, configDescriptor };
}

function review(options) {
  const candidate = fixture(options);
  return verifySparkplugImageArchive(candidate.bytes, candidate.base, candidate.image, inventory);
}

void test("Sparkplug 实际固定候选取证常量完整且不接受浮动标签", () => {
  assert.equal(
    SPARKPLUG_CANDIDATE_ID,
    "sha256:43e47ec92787b437e9695763ef86e901bf8ff50816a5c7e541206ceb49d6fa7f",
  );
  assert.equal(SPARKPLUG_CANDIDATE_INVENTORY.length, 15);
  assert.equal(
    SPARKPLUG_CANDIDATE_INVENTORY.reduce((sum, item) => sum + item.size, 0),
    116284248,
  );
  assert.equal(new Set(SPARKPLUG_CANDIDATE_INVENTORY.map((item) => item.path)).size, 15);
  assert.ok(SPARKPLUG_CANDIDATE_INVENTORY.every((item) => /^[0-9a-f]{64}$/u.test(item.sha256)));
});

void test("Sparkplug 真实解码 OCI 单平台清单和索引并独立核验七层十五文件", () => {
  for (const index of [false, true]) {
    const candidate = fixture({ index });
    const report = verifySparkplugImageArchive(
      candidate.bytes,
      candidate.base,
      candidate.image,
      inventory,
    );
    assert.equal(report.imageId, candidate.image.Id);
    assert.equal(report.platformManifestDigest, candidate.manifest.digest);
    assert.equal(report.platformConfigDigest, candidate.configDescriptor.digest);
    assert.equal(report.baseLayers, 5);
    assert.equal(report.addedLayers, 2);
    assert.equal(report.verifiedFileCount, 15);
    assert.equal(report.imageContentVerified, true);
    assert.equal(report.imageSecurityVerified, false);
    assert.equal(report.extensionCompatibilityVerified, false);
    assert.equal(report.startupAdmitted, false);
    assert.equal(report.brokerStarted, false);
  }
});

void test("Sparkplug TAR 读取 USTAR 前缀、PAX 路径、二进制扩展属性与 GNU 长名称", () => {
  const bytes = tar([
    { path: "file", prefix: "opt/java", data: Buffer.from("前缀") },
    {
      path: "PaxHeaders/file",
      type: "x",
      data: Buffer.concat([
        pax("path", "./opt/java/中文"),
        pax("SCHILY.xattr.security.capability", Buffer.from([0, 255, 1])),
      ]),
    },
    { path: "short", data: Buffer.from("扩展") },
    { path: "././@LongLink", type: "L", data: Buffer.from("opt/java/" + "a".repeat(120) + "\0") },
    { path: "short", data: Buffer.from("长名称") },
  ]);
  const observed = [];
  scanSparkplugTar(bytes, (entry) =>
    observed.push({ path: entry.path, extended: entry.extendedAttributes }),
  );
  assert.deepEqual(observed, [
    { path: "opt/java/file", extended: false },
    { path: "opt/java/中文", extended: true },
    { path: "opt/java/" + "a".repeat(120), extended: false },
  ]);
});

void test("Sparkplug TAR 拒绝路径逃逸、异常尾部与头部校验和漂移", () => {
  for (const path of ["../secret", "/opt/hivemq/file", "opt/../secret", "opt\\secret"]) {
    assert.throws(() => scanSparkplugTar(tar([{ path }]), () => {}), /归档路径不规范/u);
  }
  const bytes = tar([{ path: "file", data: Buffer.from("内容") }]);
  const bad = Buffer.from(bytes);
  bad[0] ^= 1;
  assert.throws(() => scanSparkplugTar(bad, () => {}), /归档头校验和无效/u);
  assert.throws(
    () => scanSparkplugTar(bytes.subarray(0, bytes.length - 512), () => {}),
    /归档结束标记或尾部无效/u,
  );
  const trailing = Buffer.from(bytes);
  trailing[trailing.length - 1] = 1;
  assert.throws(() => scanSparkplugTar(trailing, () => {}), /归档结束标记或尾部无效/u);
});

void test("Sparkplug TAR 拒绝未消费扩展、稀疏文件及长度覆盖", () => {
  assert.throws(
    () => scanSparkplugTar(tar([{ path: "Pax", type: "x", data: pax("path", "file") }]), () => {}),
    /归档结束标记或尾部无效/u,
  );
  assert.throws(
    () =>
      scanSparkplugTar(
        tar([{ path: "Pax", type: "x", data: pax("GNU.sparse.map", "0,1") }, { path: "file" }]),
        () => {},
      ),
    /未支持的扩展语义/u,
  );
  assert.throws(
    () =>
      scanSparkplugTar(
        tar([{ path: "Pax", type: "x", data: pax("size", "99") }, { path: "file" }]),
        () => {},
      ),
    /扩展归档长度不匹配/u,
  );
});

void test("Sparkplug OCI 外层索引必须精确匹配本地目标描述符", () => {
  assert.throws(() => review({ wrongIndex: true }), /外层索引未精确绑定/u);
});

void test("Sparkplug OCI 缺失或篡改压缩层实际字节均被拒绝", () => {
  for (const options of [{ omitBlob: true }, { tamperBlob: true }]) {
    assert.throws(() => review(options), /OCI 内容摘要或长度不匹配/u);
  }
});

void test("Sparkplug OCI 压缩层摘要正确但解码后 DiffID 错误仍拒绝", () => {
  assert.throws(() => review({ wrongDiffId: true }), /实际文件系统层 DiffID 不匹配/u);
});

void test("Sparkplug OCI 归档配置不得冒充本地非 root 配置", () => {
  assert.throws(() => review({ badConfig: true }), /用户、工作目录或实验标签/u);
});

void test("Sparkplug 基础层不得包含 Broker 目录、白化路径或祖先链接", () => {
  for (const baseEntry of [
    { path: "opt/hivemq", type: "5" },
    { path: "opt/.wh.hivemq" },
    { path: "opt", type: "2" },
    { path: ".wh.opt" },
  ]) {
    assert.throws(() => review({ baseEntry }), /基础层包含 Broker 路径或其祖先存在特殊语义/u);
  }
});

void test("Sparkplug 拒绝额外凭据、默认扩展、路径重复、链接和错误所有者", () => {
  const original = payload();
  for (const entries of [
    [
      ...original,
      { path: "opt/hivemq/extensions/hivemq-file-rbac-extension/conf/credentials.xml" },
    ],
    [...original, { path: "opt/hivemq/extensions/hivemq-allow-all-extension", type: "5" }],
    [...original, original[0]],
    [{ ...original[0], type: "2", data: Buffer.alloc(0) }, ...original.slice(1)],
    [{ ...original[0], uid: 0 }, ...original.slice(1)],
    [{ ...original[0], mode: 0o4644 }, ...original.slice(1)],
  ]) {
    assert.throws(() => review({ entries }), /追加层条目重复|追加层载荷路径、类型或所有者/u);
  }
});

void test("Sparkplug 拒绝载荷字节漂移、文件缺失和 PAX 路径覆盖", () => {
  const original = payload();
  assert.throws(
    () =>
      review({
        entries: [
          { ...original[0], data: Buffer.alloc(original[0].data.length, 1) },
          ...original.slice(1),
        ],
      }),
    /载荷长度或摘要不匹配/u,
  );
  assert.throws(() => review({ entries: original.slice(1) }), /固定载荷缺失/u);
  assert.throws(
    () =>
      review({
        entries: [
          { path: "Pax", type: "x", data: pax("path", "opt/hivemq/credentials.xml") },
          ...original,
        ],
      }),
    /追加层载荷路径、类型或所有者/u,
  );
});

void test("Sparkplug 只读镜像取证实际写入并回收短命归档，不创建容器", () => {
  const candidate = fixture({ index: true });
  let archive;
  const calls = [];
  const run = (args) => {
    calls.push(args.slice(0, 2));
    if (args[1] === "inspect")
      return {
        status: 0,
        stdout: JSON.stringify(
          args.at(-1) === SPARKPLUG_BUILD_BASE ? candidate.base : candidate.image,
        ),
      };
    assert.deepEqual(args.slice(0, 3), ["image", "save", "--output"]);
    assert.equal(args.at(-1), candidate.image.Id);
    archive = args[3];
    writeFileSync(archive, candidate.bytes);
    return { status: 0 };
  };
  const report = reviewSparkplugCandidate(run, candidate.image.Id, inventory);
  assert.equal(report.status, "SPARKPLUG_BROKER_IMAGE_CONTENT_VERIFIED");
  assert.equal(report.archiveReclaimed, true);
  assert.equal(report.archiveBytes, candidate.bytes.length);
  assert.equal(report.containersCreated, false);
  assert.equal(report.configSchemaVerified, false);
  assert.equal(report.licenseReviewComplete, false);
  assert.equal(existsSync(dirname(archive)), false);
  assert.deepEqual(calls, [
    ["image", "inspect"],
    ["image", "inspect"],
    ["image", "save"],
  ]);
});

void test("Sparkplug 导出失败或归档校验失败均回收，错误镜像不触发导出", () => {
  const candidate = fixture({ tamperBlob: true });
  for (const status of [0, 1]) {
    let archive;
    const calls = [];
    const run = (args) => {
      calls.push(args[1]);
      if (args[1] === "inspect")
        return {
          status: 0,
          stdout: JSON.stringify(
            args.at(-1) === SPARKPLUG_BUILD_BASE ? candidate.base : candidate.image,
          ),
        };
      archive = args[3];
      writeFileSync(archive, candidate.bytes);
      return { status, stderr: "不应回显的外部内容" };
    };
    assert.throws(
      () => reviewSparkplugCandidate(run, candidate.image.Id, inventory),
      /只读导出失败|OCI 内容摘要或长度不匹配/u,
    );
    assert.equal(existsSync(dirname(archive)), false);
    assert.deepEqual(calls, ["inspect", "inspect", "save"]);
  }
  const calls = [];
  const run = (args) => {
    calls.push(args[1]);
    return {
      status: 0,
      stdout: JSON.stringify(
        args.at(-1) === SPARKPLUG_BUILD_BASE ? candidate.base : candidate.image,
      ),
    };
  };
  assert.throws(
    () => reviewSparkplugCandidate(run, SPARKPLUG_CANDIDATE_ID, inventory),
    /本地候选不是已验收镜像/u,
  );
  assert.deepEqual(calls, ["inspect", "inspect"]);
});

void test("Sparkplug 真实入口拒绝缺失或附加确认参数", () => {
  const entry = fileURLToPath(new URL("./sparkplug-broker-content.mjs", import.meta.url));
  for (const args of [[], ["--confirm-review-sparkplug-image-content", "任意镜像"]]) {
    const result = spawnSync(process.execPath, [entry, ...args], { encoding: "utf8" });
    assert.equal(result.status, 1);
    assert.equal(result.stdout, "");
    assert.equal(result.stderr.trim(), "Sparkplug 镜像内容核验需要唯一固定确认参数");
  }
});
