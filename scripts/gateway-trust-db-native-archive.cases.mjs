import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { spawn, spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { constants, gzipSync, zstdCompressSync } from "node:zlib";
import {
  reviewGatewayTrustNativeToolArchive,
  reviewGatewayTrustNativeToolArchiveIdentity,
} from "./gateway-trust-db-native-archive.mjs";
import { runGatewayTrustNativeToolIdentityExport } from "./gateway-trust-db-native-export.mjs";
import {
  buildGatewayTrustNativeToolStoppedArgs,
  verifyGatewayTrustNativeToolLocalImage,
} from "./gateway-trust-db-native-tool.mjs";

const manifestType = "application/vnd.oci.image.manifest.v1+json";
const indexType = "application/vnd.oci.image.index.v1+json";
const configType = "application/vnd.oci.image.config.v1+json";
const tarType = "application/vnd.oci.image.layer.v1.tar";
const encode = (value) => Buffer.from(JSON.stringify(value), "utf8");
const digest = (bytes) => "sha256:" + createHash("sha256").update(bytes).digest("hex");
const describe = (mediaType, bytes) => ({ mediaType, digest: digest(bytes), size: bytes.length });
const pathOf = (descriptor) => "blobs/sha256/" + descriptor.digest.slice(7);
const deny = (action, reason) =>
  assert.throws(action, { name: "Error", message: "可信采集原生工具归档审核失败：" + reason });

function tarEntry(name, bytes, type = "0") {
  const header = Buffer.alloc(512);
  header.write(name, 0, 100, "ascii");
  header.write("0000644\0", 100, "ascii");
  header.write("0000000\0", 108, "ascii");
  header.write("0000000\0", 116, "ascii");
  header.write(bytes.length.toString(8).padStart(11, "0") + "\0", 124, "ascii");
  header.write("00000000000\0", 136, "ascii");
  header.fill(32, 148, 156);
  header.write(type, 156, "ascii");
  header.write("ustar\0", 257, "ascii");
  header.write("00", 263, "ascii");
  const checksum = header.reduce((sum, value) => sum + value, 0);
  header.write(checksum.toString(8).padStart(6, "0") + "\0 ", 148, "ascii");
  return Buffer.concat([header, bytes, Buffer.alloc((512 - (bytes.length % 512)) % 512)]);
}

function tar(files) {
  return Buffer.concat([
    ...Array.from(files, ([name, bytes]) => tarEntry(name, bytes)),
    Buffer.alloc(1024),
  ]);
}

function fixture(mode = "manifest", damage = "none") {
  const files = new Map();
  const add = (mediaType, bytes) => {
    const descriptor = describe(mediaType, bytes);
    files.set(pathOf(descriptor), bytes);
    return descriptor;
  };
  const decoded = ["甲", "乙", "丙"].map((text) =>
    tar(new Map([["payload.txt", Buffer.from(text)]])),
  );
  const gzip = gzipSync(decoded[1]);
  const zstd = zstdCompressSync(decoded[2], { params: { [constants.ZSTD_c_checksumFlag]: 1 } });
  const layers = [
    add(tarType, decoded[0]),
    add(
      tarType + "+gzip",
      damage === "trailing"
        ? Buffer.concat([gzip, Buffer.alloc(1)])
        : damage === "gzip"
          ? Buffer.from("合成损坏")
          : gzip,
    ),
    add(
      tarType + "+zstd",
      damage === "zstd-truncated"
        ? zstd.subarray(0, -1)
        : damage === "zstd-extra"
          ? Buffer.concat([zstd, zstd])
          : zstd,
    ),
  ];
  const config = {
    os: "linux",
    architecture: "amd64",
    rootfs: { type: "layers", diff_ids: decoded.map(digest) },
    config: {
      User: "10000:10000",
      WorkingDir: "/workspace",
      Entrypoint: ["/bin/false"],
      Cmd: null,
      Labels: { "org.adui.scada.scope": "gateway-trust-native-tool" },
      Env: [
        "PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin",
        "NODE_VERSION=24.18.0",
        "HOME=/tmp",
      ],
    },
  };
  if (damage === "order") config.rootfs.diff_ids.reverse();
  const configDescriptor = add(configType, encode(config));
  const manifest = add(
    manifestType,
    encode({ schemaVersion: 2, mediaType: manifestType, config: configDescriptor, layers }),
  );
  const proofConfig =
    mode === "index" ? add(configType, encode({ architecture: "unknown", os: "unknown" })) : null;
  const proofLayer =
    mode === "index"
      ? add("application/vnd.in-toto+json", encode({ predicateType: "合成证明" }))
      : null;
  const proof =
    mode === "index"
      ? add(
          manifestType,
          encode({
            schemaVersion: 2,
            mediaType: manifestType,
            config: proofConfig,
            layers: [proofLayer],
          }),
        )
      : null;
  const target =
    mode === "index"
      ? add(
          indexType,
          encode({
            schemaVersion: 2,
            mediaType: indexType,
            manifests: [
              { ...manifest, platform: { os: "linux", architecture: "amd64" } },
              {
                ...proof,
                platform: { os: "unknown", architecture: "unknown" },
                annotations: {
                  "vnd.docker.reference.type": "attestation-manifest",
                  "vnd.docker.reference.digest": manifest.digest,
                },
              },
            ],
          }),
        )
      : manifest;
  files.set("oci-layout", encode({ imageLayoutVersion: "1.0.0" }));
  files.set("index.json", encode({ schemaVersion: 2, manifests: [target] }));
  const inspect = {
    Id: mode === "legacy" ? configDescriptor.digest : target.digest,
    Descriptor: mode === "legacy" ? null : target,
    Os: config.os,
    Architecture: config.architecture,
    RootFS: { Type: "layers", Layers: config.rootfs.diff_ids },
    Config: config.config,
  };
  const metadata = {
    "containerimage.digest": target.digest,
    "containerimage.descriptor": target,
    ...(mode === "legacy" ? { "containerimage.config.digest": configDescriptor.digest } : {}),
  };
  const review = (archive = tar(files)) =>
    reviewGatewayTrustNativeToolArchive(archive, encode(metadata), encode(inspect));
  return { files, target, layers, proof, proofLayer, metadata, inspect, review, decoded };
}

void test("完整外层归档绑定两种存储身份及三种层编码，不签发内容或运行准入", () => {
  for (const mode of ["manifest", "legacy", "index"]) {
    const f = fixture(mode);
    const archive = tar(f.files);
    const report = f.review(archive);
    assert.equal(report.archiveDigest, digest(archive));
    assert.equal(report.targetDigest, f.target.digest);
    assert.equal(report.layerDigestsVerified, true);
    assert.deepEqual(
      report.layers.map((item) => item.diffId),
      f.decoded.map(digest),
    );
    assert.deepEqual(
      report.layers.map((item) => item.digest),
      f.layers.map((item) => item.digest),
    );
    assert.equal(
      report.expandedBytes,
      f.decoded.reduce((sum, bytes) => sum + bytes.length, 0),
    );
    assert.equal(report.attestationCount, mode === "index" ? 1 : 0);
    assert.equal(report.attestationBlobDigestsVerified, mode === "index");
    for (const key of [
      "attestationTrustVerified",
      "baseImageVerified",
      "filesystemSemanticsVerified",
      "dependencyClosureVerified",
      "imageContentVerified",
      "imageSecurityVerified",
      "toolImageApproved",
      "startupAdmitted",
      "baselineCatalogVerified",
      "baselineAclVerified",
      "databaseAdmissionPassed",
      "planAdmitted",
      "databaseWriteAdmitted",
      "productionAdmitted",
    ]) {
      assert.equal(report[key], false);
    }
    assert.ok(
      Object.isFrozen(report) &&
        Object.isFrozen(report.layers) &&
        report.layers.every(Object.isFrozen),
    );
  }
});

void test("拒绝外层索引替换、附加目标或外部描述符", () => {
  for (const manifests of [
    [],
    [fixture().target, fixture().target],
    [{ ...fixture().target, urls: ["https://invalid.example/"] }],
    [{ ...fixture().target, digest: "sha256:" + "0".repeat(64) }],
  ]) {
    const f = fixture();
    f.files.set("index.json", encode({ schemaVersion: 2, manifests }));
    deny(f.review, "外层 OCI 目标绑定");
  }
});

void test("缺失 Blob、同长度篡改和错误长度均不能通过逐层绑定", () => {
  for (const damage of ["missing", "digest", "size"]) {
    const f = fixture();
    const path = pathOf(f.layers[1]);
    const bytes = f.files.get(path);
    assert.ok(bytes);
    if (damage === "missing") f.files.delete(path);
    else if (damage === "size") f.files.set(path, bytes.subarray(1));
    else {
      const changed = Buffer.from(bytes);
      changed[0] ^= 1;
      f.files.set(path, changed);
    }
    deny(f.review, "归档 Blob 摘要或长度");
  }
});

void test("独立核对解压完整性与按顺序的 DiffID", () => {
  deny(fixture("manifest", "gzip").review, "文件系统层解压失败或超限");
  deny(fixture("manifest", "trailing").review, "文件系统层压缩输入边界");
  deny(fixture("manifest", "order").review, "文件系统层 DiffID");
});

void test("索引证明必须有实际完整 Blob，但不宣称证明可信", () => {
  const f = fixture("index");
  assert.ok(f.proof && f.proofLayer);
  f.files.delete(pathOf(f.proofLayer));
  deny(f.review, "归档 Blob 摘要或长度");
  const g = fixture("index");
  assert.ok(g.proof);
  g.files.delete(pathOf(g.proof));
  deny(g.review, "归档 Blob 摘要或长度");
});

void test("拒绝外层重复、非法路径、链接及未引用 Blob", () => {
  const f = fixture();
  for (const entry of [
    tarEntry("./oci-layout", encode({})),
    tarEntry("../逃逸", Buffer.from("字节")),
    tarEntry("index.json", Buffer.alloc(0), "2"),
    tarEntry("blobs/sha256/" + "0".repeat(64), Buffer.from("额外")),
  ]) {
    const raw = Buffer.concat([entry, tar(f.files)]);
    assert.throws(
      () => f.review(raw),
      /可信采集原生工具归档审核失败：(?:外层 TAR 条目或重复路径|归档存在额外 Blob)/u,
    );
  }
});

void test("外层校验和、填充与结束标记异常均拒绝", () => {
  const f = fixture();
  const archive = tar(f.files);
  const changed = Buffer.from(archive);
  changed[0] ^= 1;
  deny(() => f.review(changed), "外层 TAR 校验和");
  const padded = tarEntry("manifest.json", Buffer.from("[]"));
  padded[padded.length - 1] = 1;
  deny(() => f.review(Buffer.concat([padded, archive])), "外层 TAR 数据边界");
  deny(() => f.review(archive.subarray(0, archive.length - 512)), "外层 TAR 结束标记");
  const trailing = Buffer.from(archive);
  trailing[trailing.length - 1] = 1;
  deny(() => f.review(trailing), "外层 TAR 结束标记");
});

void test("实际构建回执与检查快照漂移仍由既有身份门禁拒绝", () => {
  const f = fixture();
  f.metadata["containerimage.digest"] = "sha256:" + "0".repeat(64);
  assert.throws(f.review, {
    name: "Error",
    message: "可信采集原生工具审核失败：构建目标描述符绑定",
  });
  const g = fixture();
  g.inspect.Config.User = "0:0";
  assert.throws(g.review, { name: "Error", message: "可信采集原生工具审核失败：非执行镜像配置" });
});

void test("允许固定普通目录和 Docker 辅助清单但不将辅助清单作为身份依据", () => {
  const f = fixture("index");
  const raw = Buffer.concat([
    tarEntry("./", Buffer.alloc(0), "5"),
    tarEntry("blobs/", Buffer.alloc(0), "5"),
    tarEntry("blobs/sha256/", Buffer.alloc(0), "5"),
    tarEntry("manifest.json", encode([{ Config: "合成辅助信息" }])),
    tar(f.files),
  ]);
  assert.equal(f.review(raw).targetDigest, f.target.digest);
  assert.equal(f.review(raw).imageContentVerified, false);
});

void test("拒绝 Zstd 缺失校验尾部及额外帧，即使解压字节可能完全一致", () => {
  deny(fixture("manifest", "zstd-truncated").review, "文件系统层 Zstd 帧边界");
  deny(fixture("manifest", "zstd-extra").review, "文件系统层 Zstd 帧边界");
});

void test("独立元数据审核返回原登记并拒绝报告副本，不宣称完整归档通过", () => {
  for (const mode of ["manifest", "legacy", "index"]) {
    const f = fixture(mode);
    const raw = tar(f.files);
    const inspect = encode(f.inspect);
    const image = reviewGatewayTrustNativeToolArchiveIdentity(raw, encode(f.metadata), inspect);
    assert.equal(image.imageId, f.inspect.Id);
    assert.equal(image.buildMetadataBound, true);
    assert.equal(image.imageContentVerified, false);
    assert.equal(image.imageSecurityVerified, false);
    assert.equal(image.toolImageApproved, false);
    assert.equal(image.startupAdmitted, false);
    assert.ok(Object.isFrozen(image));
    verifyGatewayTrustNativeToolLocalImage(image, inspect);
    assert.ok(
      buildGatewayTrustNativeToolStoppedArgs(image, "a".repeat(64), "b".repeat(32)).includes(
        image.imageId,
      ),
    );
    assert.throws(
      () => verifyGatewayTrustNativeToolLocalImage({ ...image }, inspect),
      /原始构建身份/u,
    );
    assert.throws(
      () => verifyGatewayTrustNativeToolLocalImage(f.review(raw), inspect),
      /原始构建身份/u,
    );
  }
});

void test("元数据模式仍拒绝目标清单和配置原始字节篡改", () => {
  for (const kind of ["target", "config"]) {
    const f = fixture();
    const targetRaw = f.files.get(pathOf(f.target));
    assert.ok(targetRaw);
    const target = JSON.parse(targetRaw.toString("utf8"));
    const path = pathOf(kind === "target" ? f.target : target.config);
    const bytes = f.files.get(path);
    assert.ok(bytes);
    const raw = Buffer.from(bytes);
    raw[0] ^= 1;
    f.files.set(path, raw);
    deny(
      () =>
        reviewGatewayTrustNativeToolArchiveIdentity(
          tar(f.files),
          encode(f.metadata),
          encode(f.inspect),
        ),
      "归档 Blob 摘要或长度",
    );
  }
});

void test("元数据身份不替代层原件审核，原完整归档门禁仍拒绝缺失层", () => {
  const f = fixture();
  f.files.delete(pathOf(f.layers[0]));
  const image = reviewGatewayTrustNativeToolArchiveIdentity(
    tar(f.files),
    encode(f.metadata),
    encode(f.inspect),
  );
  assert.equal(image.buildMetadataBound, true);
  assert.equal(image.imageContentVerified, false);
  assert.equal(image.toolImageApproved, false);
  deny(f.review, "归档 Blob 摘要或长度");
});

/** @param {Buffer} bytes 测试二进制子进程输出，压缩编码避免 Windows 命令行长度限制。 */
function identityOutput(bytes) {
  const encoded = gzipSync(bytes).toString("base64");
  return spawn(
    process.execPath,
    [
      "-e",
      "process.stdout.write(require('node:zlib').gunzipSync(Buffer.from(process.argv[1],'base64')))",
      encoded,
    ],
    { stdio: ["pipe", "pipe", "pipe"], shell: false, windowsHide: true },
  );
}

/** @param {string} [failure] 固定模拟故障。 */
function identityExportFixture(failure = "") {
  const f = fixture("index");
  const archive = tar(f.files);
  const metadata = encode(f.metadata);
  const inspect = encode(f.inspect);
  const original = Buffer.from("独立原构建报告");
  /** @type {string[][]} 固定查询参数。 */
  const calls = [];
  /** @type {string[]} 本次独占归档路径。 */
  const paths = [];
  let reads = 0;
  /** @type {Parameters<typeof runGatewayTrustNativeToolIdentityExport>[2]} 固定导出测试端口。 */
  const ports = {
    reviewReceipt: (root, reportRaw) => {
      assert.equal(root, "固定仓库");
      assert.deepEqual(reportRaw, original);
      reads += 1;
      return {
        report: { retainedEvidenceMatched: true },
        metadata,
        inspect: failure === "receipt" && reads === 2 ? Buffer.from("变化回执") : inspect,
        iid: f.inspect.Id,
      };
    },
    createRunner: () => ({
      startPiped: (args) => {
        calls.push(args);
        if (calls.length === 2)
          return identityOutput(failure === "archive" ? Buffer.from("无效归档") : archive);
        if (calls.length === 3 && failure === "inspect")
          return identityOutput(encode({ ...f.inspect, RepoTags: ["changed:latest"] }));
        return identityOutput(inspect);
      },
    }),
    readBounded: (path, limit) => {
      paths.push(path);
      assert.equal(limit, 512 * 1024 * 1024);
      return readFileSync(path);
    },
  };
  return { f, inspect, archive, original, calls, paths, ports, reads: () => reads };
}

void test("同次身份导出保留原审核对象且独立报告不宣称层、来源或启动准入", async () => {
  const x = identityExportFixture();
  const { image, report } = await runGatewayTrustNativeToolIdentityExport(
    "固定仓库",
    x.original,
    x.ports,
  );
  assert.deepEqual(x.calls, [
    ["image", "inspect", "--format", "{{json .}}", x.f.inspect.Id],
    ["image", "save", x.f.inspect.Id],
    ["image", "inspect", "--format", "{{json .}}", x.f.inspect.Id],
  ]);
  assert.equal(x.reads(), 2);
  assert.equal(x.paths.length, 1);
  assert.ok(x.paths.every((path) => !existsSync(path)));
  verifyGatewayTrustNativeToolLocalImage(image, x.inspect);
  assert.throws(
    () => verifyGatewayTrustNativeToolLocalImage({ ...image }, x.inspect),
    /原始构建身份/u,
  );
  assert.equal(image.imageId, x.f.inspect.Id);
  assert.deepEqual(
    Object.fromEntries(
      Object.entries(report).filter(([key]) =>
        [
          "status",
          "archiveReclaimed",
          "archiveDigest",
          "layerDigestsVerified",
          "sourceAuthenticated",
          "toolImageApproved",
          "startupAdmitted",
          "productionAdmitted",
        ].includes(key),
      ),
    ),
    {
      status: "GATEWAY_TRUST_NATIVE_TOOL_IDENTITY_EXPORT_REVIEWED",
      archiveReclaimed: true,
      archiveDigest: digest(x.archive),
      layerDigestsVerified: false,
      sourceAuthenticated: false,
      toolImageApproved: false,
      startupAdmitted: false,
      productionAdmitted: false,
    },
  );
});

void test("同次身份导出漂移或无效原件拒绝且不遗留临时归档", async () => {
  for (const { failure, stage } of [
    { failure: "inspect", stage: /导出后镜像身份/u },
    { failure: "archive", stage: /原始 OCI 元数据身份审核/u },
    { failure: "receipt", stage: /原构建回执后置复验/u },
  ]) {
    const x = identityExportFixture(failure);
    await assert.rejects(
      runGatewayTrustNativeToolIdentityExport("固定仓库", x.original, x.ports),
      stage,
    );
    assert.equal(x.calls.length, 3);
    assert.ok(x.paths.every((path) => !existsSync(path)));
  }
});

void test("真实双容器身份预检入口拒绝额外参数或缺少原构建报告，不访问 Docker", () => {
  const file = fileURLToPath(new URL("./gateway-trust-db-dual-identity-run.mjs", import.meta.url));
  const flag = "--confirm-review-gateway-trust-dual-identity";
  for (const args of [[], [flag, "other"], [flag]]) {
    const result = spawnSync(process.execPath, [file, ...args], {
      input: "{}",
      encoding: "utf8",
      timeout: 10000,
    });
    assert.equal(result.status, 1);
    assert.equal(result.signal, null);
    assert.equal(result.stdout, "");
    assert.match(
      result.stderr,
      args.length === 1 && process.platform === "win32"
        ? /原生工具镜像身份装配；原构建回执复验/u
        : /需要唯一固定确认参数及 Windows 本机 Docker Desktop/u,
    );
  }
});
