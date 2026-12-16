import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { gzipSync } from "node:zlib";
import {
  capabilitySourceSha256,
  gatewayTrustCapabilityImageFailure,
  reviewGatewayTrustCapabilityArchive,
  reviewGatewayTrustCapabilityElf,
  reviewGatewayTrustCapabilityMaterials,
  reviewGatewayTrustCapabilityReceipt,
  capabilityV3SourceSha256,
  reviewGatewayTrustCapabilityV3Archive,
  reviewGatewayTrustCapabilityV3Materials,
  reviewGatewayTrustCapabilityV3Receipt,
} from "./gateway-trust-db-native-capability-image.mjs";

import {
  buildGatewayTrustCapability,
  requireGatewayTrustCapabilityConfirmation,
  reviewGatewayTrustCapability,
  reviewRetainedGatewayTrustCapability,
  buildGatewayTrustCapabilityV3,
  reviewGatewayTrustCapabilityV3,
} from "./gateway-trust-db-native-capability-run.mjs";
import { acceptedV2FailureProjectionSha256 } from "./gateway-trust-db-native-capability-build-v3.mjs";

const source = readFileSync(new URL("./gateway-trust-db-native-capabilities.c", import.meta.url));
const recipe = readFileSync(
  new URL("../deploy/docker/Dockerfile.gateway-trust-native-capability", import.meta.url),
);
const v3SourcePath = "scripts/gateway-trust-db-native-capabilities-v3.c";
const v3RecipePath = "deploy/docker/Dockerfile.gateway-trust-native-capability-v3";
const v3Source = readFileSync(
  new URL("./gateway-trust-db-native-capabilities-v3.c", import.meta.url),
);
const v3Recipe = readFileSync(
  new URL("../deploy/docker/Dockerfile.gateway-trust-native-capability-v3", import.meta.url),
);
const sha = (bytes) => "sha256:" + createHash("sha256").update(bytes).digest("hex");
const encode = (value) => Buffer.from(JSON.stringify(value));
const manifestType = "application/vnd.oci.image.manifest.v1+json";
const indexType = "application/vnd.oci.image.index.v1+json";
const tarType = "application/vnd.oci.image.layer.v1.tar";

/** @param {string} name 固定合成路径 @param {Buffer} bytes 合成载荷 @param {number} mode 权限 @param {number} uid 所有者 @param {string} type 合成条目类型 */
function entry(name, bytes, mode = 0o644, uid = 0, type = "0") {
  const header = Buffer.alloc(512);
  header.write(name, 0, 100, "ascii");
  header.write(mode.toString(8).padStart(7, "0") + "\0", 100);
  header.write(uid.toString(8).padStart(7, "0") + "\0", 108);
  header.write("0000000\0", 116);
  header.write(bytes.length.toString(8).padStart(11, "0") + "\0", 124);
  header.write("00000000000\0", 136);
  header.fill(32, 148, 156);
  header.write(type, 156);
  header.write("ustar\0", 257);
  header.write("00", 263);
  header.write(
    header
      .reduce((sum, byte) => sum + byte, 0)
      .toString(8)
      .padStart(6, "0") + "\0 ",
    148,
  );
  return Buffer.concat([header, bytes, Buffer.alloc((512 - (bytes.length % 512)) % 512)]);
}

/** @param {Buffer[]} entries 合成归档条目 */
function tar(entries) {
  return Buffer.concat([...entries, Buffer.alloc(1024)]);
}

// 构造不可作为真实工具运行的最小 ELF 结构，仅测试原始头字段和摘要绑定。
function elf() {
  const bytes = Buffer.alloc(256);
  Buffer.from([127, 69, 76, 70, 2, 1, 1]).copy(bytes);
  bytes.writeUInt16LE(2, 16);
  bytes.writeUInt16LE(62, 18);
  bytes.writeUInt32LE(1, 20);
  bytes.writeBigUInt64LE(0x4000b0n, 24);
  bytes.writeBigUInt64LE(64n, 32);
  bytes.writeUInt16LE(64, 52);
  bytes.writeUInt16LE(56, 54);
  bytes.writeUInt16LE(2, 56);
  bytes.writeUInt32LE(1, 64);
  bytes.writeUInt32LE(5, 68);
  bytes.writeBigUInt64LE(0x400000n, 80);
  bytes.writeBigUInt64LE(256n, 96);
  bytes.writeBigUInt64LE(256n, 104);
  bytes.writeUInt32LE(0x6474e551, 120);
  bytes.writeUInt32LE(6, 124);
  return bytes;
}

/** @param {string} mode 本地存储形态 @param {string} fault 固定单一故障 @param {boolean} v3 新代次夹具 */
function fixture(mode = "manifest", fault = "", v3 = false) {
  /** @type {Map<string, Buffer>} 同次合成 OCI Blob 名册 */
  const files = new Map();
  /** @param {string} mediaType 固定描述符类型 @param {Buffer} bytes 实际合成字节 */
  function add(mediaType, bytes) {
    const digest = sha(bytes);
    files.set("blobs/sha256/" + digest.slice(7), bytes);
    return { mediaType, digest, size: bytes.length };
  }
  const binary = elf();
  if (fault === "interp") binary.writeUInt32LE(3, 120);
  if (fault === "machine") binary.writeUInt16LE(183, 18);
  if (fault === "writable-exec") binary.writeUInt32LE(7, 68);
  const payload = [
    entry(
      "capability-selftest",
      binary,
      fault === "mode" ? 0o755 : 0o555,
      fault === "uid" ? 999 : 0,
    ),
  ];
  if (fault === "extra") payload.push(entry("extra", Buffer.from("合成")));
  if (fault === "duplicate") payload.push(entry("capability-selftest", binary, 0o555));
  const first = tar(payload);
  const second = tar([
    entry(
      "capability.sha256",
      Buffer.from(
        (fault === "checksum" ? "0".repeat(64) : sha(binary).slice(7)) + "  capability-selftest\n",
      ),
      0o444,
    ),
  ]);
  const compressed = gzipSync(first);
  const layers = [
    add(
      tarType + "+gzip",
      fault === "trailing" ? Buffer.concat([compressed, Buffer.alloc(1)]) : compressed,
    ),
    add(tarType, second),
  ];
  const diffIds = [sha(first), sha(second)];
  if (fault === "diff") diffIds.reverse();
  const config = {
    os: "linux",
    architecture: "amd64",
    rootfs: { type: "layers", diff_ids: diffIds },
    config: {
      User: fault === "user" ? "0:0" : "999:999",
      Entrypoint: ["/capability-selftest"],
      Cmd: fault === "cmd" ? ["--self-test"] : [],
      Labels: {
        "org.adui.scada.scope": v3
          ? "gateway-trust-native-capability-v3"
          : "gateway-trust-native-capability",
        "org.adui.scada.source.sha256": v3 ? capabilityV3SourceSha256 : capabilitySourceSha256,
      },
      Env: fault === "env" ? ["PGPASSWORD=synthetic"] : [],
      ...(fault === "args-escaped" || fault === "args-escaped-drift" ? { ArgsEscaped: true } : {}),
      ...(fault === "args-escaped-invalid" ? { ArgsEscaped: "true" } : {}),
      ...(fault === "tty" ? { Tty: true } : {}),
    },
  };
  const configuration = add("application/vnd.oci.image.config.v1+json", encode(config));
  const manifest = add(
    manifestType,
    encode({ schemaVersion: 2, mediaType: manifestType, config: configuration, layers }),
  );
  const platform = { ...manifest, platform: { os: "linux", architecture: "amd64" } };
  const target =
    mode === "index"
      ? add(
          indexType,
          encode({
            schemaVersion: 2,
            mediaType: indexType,
            manifests: fault === "extra-platform" ? [platform, platform] : [platform],
          }),
        )
      : manifest;
  const metadata = {
    "containerimage.digest": target.digest,
    "containerimage.descriptor": target,
    ...(mode === "legacy" ? { "containerimage.config.digest": configuration.digest } : {}),
  };
  const iid = mode === "legacy" ? configuration.digest : target.digest;
  const inspect = {
    Id: fault === "iid" ? "sha256:" + "a".repeat(64) : iid,
    Descriptor: mode === "legacy" ? null : target,
    Os: "linux",
    Architecture: "amd64",
    RootFS: { Type: "layers", Layers: diffIds },
    Config:
      fault === "args-escaped-drift" ? { ...config.config, ArgsEscaped: false } : config.config,
  };
  files.set("oci-layout", encode({ imageLayoutVersion: "1.0.0" }));
  files.set("index.json", encode({ schemaVersion: 2, manifests: [target] }));
  if (fault === "blob")
    files.set("blobs/sha256/" + layers[0].digest.slice(7), Buffer.alloc(compressed.length, 1));
  if (fault === "unused") files.set("blobs/sha256/" + "1".repeat(64), Buffer.from("额外"));
  const archive = tar([...files].map(([name, bytes]) => entry(name, bytes)));
  const metadataRaw = encode(metadata);
  const inspectRaw = encode(inspect);
  return {
    archive,
    metadataRaw,
    inspectRaw,
    iid,
    binary,
    review: () =>
      (v3 ? reviewGatewayTrustCapabilityV3Archive : reviewGatewayTrustCapabilityArchive)(
        archive,
        metadataRaw,
        inspectRaw,
        iid,
      ),
  };
}

void test("三种固定镜像身份均绑定配置双层及 ELF 字节但不准入运行", () => {
  for (const mode of ["manifest", "legacy", "index"]) {
    const f = fixture(mode);
    const receipt = reviewGatewayTrustCapabilityReceipt(f.metadataRaw, f.inspectRaw, f.iid);
    assert.equal(receipt.archivePayloadVerified, false);
    const report = f.review();
    assert.equal(report.imageId, f.iid);
    assert.equal(report.elfSha256, sha(f.binary));
    assert.equal(report.archiveSha256, sha(f.archive));
    assert.equal(report.archivePayloadVerified, true);
    assert.equal(report.staticElfStructureVerified, true);
    for (const key of [
      "fixedImageVerified",
      "sourceAuthenticated",
      "runtimeIsolationVerified",
      "imageSecurityVerified",
      "startupAdmitted",
      "productionAdmitted",
      "databaseAccessed",
      "containersCreated",
    ])
      assert.equal(Reflect.get(report, key), false);
    assert.ok(Object.isFrozen(report) && Object.isFrozen(report.diffIds));
  }
});

void test("拒绝镜像身份、入口身份、环境及层摘要漂移", () => {
  for (const fault of ["iid", "user", "cmd", "env", "diff", "blob", "unused", "trailing"])
    assert.throws(fixture("manifest", fault).review, /可信采集原生能力镜像审核失败/u);
  assert.throws(fixture("index", "extra-platform").review, /唯一平台清单/u);
});

void test("拒绝额外文件、重复路径、权限及所有者漂移", () => {
  for (const fault of ["extra", "duplicate", "mode", "uid"])
    assert.throws(fixture("manifest", fault).review, /可信采集原生能力镜像审核失败/u);
});

void test("拒绝动态解释器、错架构、可写执行段及独立摘要不一致", () => {
  for (const fault of ["interp", "machine", "writable-exec", "checksum"])
    assert.throws(fixture("manifest", fault).review, /可信采集原生能力镜像审核失败/u);
  assert.throws(() => reviewGatewayTrustCapabilityElf(Buffer.alloc(12)), /静态 ELF 头/u);
});

void test("拒绝截断归档与非固定构建源码", () => {
  const f = fixture();
  assert.throws(
    () =>
      reviewGatewayTrustCapabilityArchive(
        f.archive.subarray(0, -512),
        f.metadataRaw,
        f.inspectRaw,
        f.iid,
      ),
    /归档结束标记/u,
  );
  assert.throws(
    () => reviewGatewayTrustCapabilityMaterials(Buffer.from("合成"), Buffer.from("合成")),
    /固定源码/u,
  );
});

void test("真实仓库原始构建材料精确绑定且拒绝换行和配方篡改", () => {
  const proof = reviewGatewayTrustCapabilityMaterials(source, recipe);
  assert.equal(proof.sourceSha256, "sha256:" + capabilitySourceSha256);
  assert.equal(proof.recipeSha256, sha(recipe));
  assert.throws(
    () => reviewGatewayTrustCapabilityMaterials(Buffer.concat([source, Buffer.from("\n")]), recipe),
    /固定源码/u,
  );
  assert.throws(
    () => reviewGatewayTrustCapabilityMaterials(source, Buffer.concat([recipe, Buffer.from("\n")])),
    /固定构建配方/u,
  );
});

void test("真实入口只接受三种独立确认且拒绝外部构建器覆盖", () => {
  assert.equal(
    requireGatewayTrustCapabilityConfirmation(
      ["--confirm-build-gateway-trust-native-capability"],
      {},
    ),
    "build",
  );
  assert.equal(
    requireGatewayTrustCapabilityConfirmation(
      ["--confirm-review-gateway-trust-native-capability"],
      {},
    ),
    "review",
  );
  assert.equal(
    requireGatewayTrustCapabilityConfirmation(
      ["--confirm-review-retained-gateway-trust-native-capability"],
      {},
    ),
    "retained-review",
  );
  for (const args of [
    [],
    ["--self-test"],
    ["--confirm-build-gateway-trust-native-capability", "额外"],
    ["--confirm-review-retained-gateway-trust-native-capability", "额外"],
  ])
    assert.throws(() => requireGatewayTrustCapabilityConfirmation(args, {}), /唯一固定确认/u);
  assert.throws(
    () =>
      requireGatewayTrustCapabilityConfirmation(
        ["--confirm-build-gateway-trust-native-capability"],
        { buildx_builder: "合成" },
      ),
    /外部构建器/u,
  );
});

/** @param {import("node:test").TestContext} t 自动回收本次独立测试目录 @param {string} fault 固定合成故障 @param {boolean} v3 新代次夹具 */
function orchestration(t, fault = "", v3 = false) {
  const currentSource = v3 ? v3Source : source;
  const currentRecipe = v3 ? v3Recipe : recipe;
  const currentSourcePath = v3 ? v3SourcePath : "scripts/gateway-trust-db-native-capabilities.c";
  const currentRecipePath = v3
    ? v3RecipePath
    : "deploy/docker/Dockerfile.gateway-trust-native-capability";
  const directoryName = v3
    ? ".artifacts/gateway-trust-native-capability-v3"
    : ".artifacts/gateway-trust-native-capability";
  const root = mkdtempSync(join(tmpdir(), "adui-capability-cases-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, "scripts"));
  mkdirSync(join(root, "deploy/docker"), { recursive: true });
  writeFileSync(join(root, currentSourcePath), currentSource);
  writeFileSync(join(root, currentRecipePath), currentRecipe);
  const f = fixture(
    "manifest",
    fault === "retained-archive-invalid"
      ? "extra"
      : fault.startsWith("retained-")
        ? "args-escaped"
        : "",
    v3,
  );
  /** @type {string[]} 固定 Docker 调用顺序 */
  const calls = [];
  /** @type {string | undefined} 独立构建上下文 */
  let context;
  let inspections = 0;
  const ports = {
    requireBuilder() {
      calls.push("builder");
      if (fault === "builder-failed") throw new Error("不可公开的合成诊断");
    },
    /** @param {string} path 测试目录 */
    fixedDirectory(path) {
      if (fault === "candidate-identity-failed" && path === join(root, directoryName))
        throw new Error("不可公开的合成诊断");
      assert.ok(lstatSync(path).isDirectory());
      return path;
    },
    /** @param {string} path 测试文件 @param {number} limit 有界读取 */
    readBounded(path, limit) {
      if (
        (fault === "source-failed" && path === join(root, currentSourcePath)) ||
        (fault === "recipe-failed" && path === join(root, currentRecipePath))
      )
        throw new Error("不可公开的合成诊断");
      const bytes = readFileSync(path);
      assert.ok(bytes.length > 0 && bytes.length <= limit);
      return bytes;
    },
    /** @param {string[]} args 固定合成命令 */
    run(args) {
      if (args[0] === "build") {
        calls.push("build");
        context = args.at(-1);
        assert.ok(context);
        assert.deepEqual(
          readdirSync(context).sort((left, right) => left.localeCompare(right)),
          ["Dockerfile", "probe.c"],
        );
        assert.deepEqual(readFileSync(join(context, "probe.c")), currentSource);
        assert.deepEqual(readFileSync(join(context, "Dockerfile")), currentRecipe);
        assert.ok(
          args.includes("--load") &&
            args.includes("--provenance=false") &&
            args.includes("--sbom=false"),
        );
        assert.equal(args[args.indexOf("--network") + 1], "none");
        const metadataPath = args[args.indexOf("--metadata-file") + 1];
        const iidPath = args[args.indexOf("--iidfile") + 1];
        assert.ok(metadataPath && iidPath);
        if (fault === "build-failed") return { status: 1, stdout: "不可公开的合成诊断" };
        if (fault !== "metadata-missing") writeFileSync(metadataPath, f.metadataRaw);
        if (fault !== "iid-missing") writeFileSync(iidPath, f.iid + "\n");
      } else {
        calls.push("inspect");
        assert.deepEqual(args, ["image", "inspect", "--format", "{{json .}}", f.iid]);
        inspections++;
        if (fault === "inspect-conflict" || fault === "receipt-conflict") {
          const name = fault === "inspect-conflict" ? "inspect.json" : "build-receipt.json";
          writeFileSync(join(root, directoryName, name), "保留合成证据");
        }
        const value = JSON.parse(f.inspectRaw.toString("utf8"));
        if (
          (fault === "before-drift" && inspections === 2) ||
          (fault === "after-drift" && inspections === 3) ||
          (fault === "retained-after-drift" && inspections === 2)
        )
          value.Id = "sha256:" + "0".repeat(64);
        return { status: 0, stdout: JSON.stringify(value) };
      }
      return { status: 0, stdout: "" };
    },
    /** @param {string[]} args 只允许固定镜像导出 */
    startPiped(args) {
      calls.push("save");
      assert.deepEqual(args, ["image", "save", f.iid]);
      return args;
    },
    /** @param {unknown} child 合成管道 @param {number} limit 归档预算 @param {number} timeout 总截止 @param {(chunk: Buffer) => void} consume 分块接收 */
    async collect(child, limit, timeout, consume) {
      assert.deepEqual(child, ["image", "save", f.iid]);
      assert.ok(f.archive.length <= limit && timeout === 900000);
      consume(f.archive);
      if (fault === "retained-evidence-drift")
        writeFileSync(join(root, directoryName, "metadata.json"), "{}");
      return { size: f.archive.length, sha256: sha(f.archive).slice(7) };
    },
  };
  return {
    root,
    ports,
    calls,
    context: () => context,
    directory: join(root, directoryName),
    fixture: f,
  };
}

void test("构建仅使用两份固定材料，独立导出前后绑定同一镜像及原回执", async (t) => {
  const f = orchestration(t);
  const build = buildGatewayTrustCapability(f.root, f.ports);
  assert.deepEqual(f.calls, ["builder", "build", "inspect"]);
  const context = f.context();
  assert.ok(context && !existsSync(context));
  assert.equal(build.archivePayloadVerified, false);
  assert.equal(build.containersCreated, false);
  const report = await reviewGatewayTrustCapability(f.root, f.ports);
  assert.deepEqual(f.calls, ["builder", "build", "inspect", "inspect", "save", "inspect"]);
  assert.equal(report.localImageIdentityBound, true);
  assert.equal(report.archivePayloadVerified, true);
  assert.equal(report.fixedImageVerified, false);
  assert.equal(report.containersCreated, false);
  assert.equal(sha(readFileSync(join(f.directory, "image.tar"))), report.archiveSha256);
  assert.throws(() => buildGatewayTrustCapability(f.root, f.ports), /禁止覆盖/u);
  await assert.rejects(reviewGatewayTrustCapability(f.root, f.ports), /已审核/u);
});

void test("构建失败清理独立上下文并保留失败证据，禁止自动覆盖", (t) => {
  const f = orchestration(t, "build-failed");
  assert.throws(() => buildGatewayTrustCapability(f.root, f.ports), /固定镜像构建/u);
  const context = f.context();
  assert.ok(context && !existsSync(context));
  assert.equal(existsSync(join(f.directory, "build-receipt.json")), false);
  assert.throws(() => buildGatewayTrustCapability(f.root, f.ports), /禁止覆盖/u);
});

void test("原回执篡改及导出前后镜像身份漂移均不签发归档报告", async (t) => {
  for (const fault of ["before-drift", "after-drift", "receipt-drift"]) {
    const f = orchestration(t, fault);
    buildGatewayTrustCapability(f.root, f.ports);
    if (fault === "receipt-drift") writeFileSync(join(f.directory, "build-receipt.json"), "{}\n");
    await assert.rejects(
      reviewGatewayTrustCapability(f.root, f.ports),
      /镜像身份漂移|原构建回执复验/u,
    );
    assert.equal(existsSync(join(f.directory, "archive-receipt.json")), false);
    assert.equal(f.calls.includes("save"), fault === "after-drift");
  }
});

void test("构建前固定材料和构建器失败仅保留内部阶段且不创建证据目录", (t) => {
  for (const { fault, stage } of [
    { fault: "source-failed", stage: "固定 C 源码读取" },
    { fault: "recipe-failed", stage: "固定构建配方读取" },
    { fault: "builder-failed", stage: "默认内置构建器审核" },
  ]) {
    const f = orchestration(t, fault);
    assert.throws(() => buildGatewayTrustCapability(f.root, f.ports), {
      message: "可信采集原生能力镜像编排失败：" + stage,
    });
    assert.deepEqual(f.calls, fault === "builder-failed" ? ["builder"] : []);
    assert.equal(existsSync(join(f.root, ".artifacts")), false);
  }
});

void test("证据父目录异常和候选目录身份拒绝保留现场且不调用构建", (t) => {
  const parentFault = orchestration(t);
  const parent = join(parentFault.root, ".artifacts");
  writeFileSync(parent, "保留合成现场");
  assert.throws(() => buildGatewayTrustCapability(parentFault.root, parentFault.ports), {
    message: "可信采集原生能力镜像编排失败：证据父目录身份核验",
  });
  assert.equal(readFileSync(parent, "utf8"), "保留合成现场");
  assert.deepEqual(parentFault.calls, ["builder"]);

  const candidateFault = orchestration(t, "candidate-identity-failed");
  assert.throws(() => buildGatewayTrustCapability(candidateFault.root, candidateFault.ports), {
    message: "可信采集原生能力镜像编排失败：候选证据目录身份核验",
  });
  assert.ok(lstatSync(candidateFault.directory).isDirectory());
  assert.deepEqual(candidateFault.calls, ["builder"]);
  assert.throws(
    () => buildGatewayTrustCapability(candidateFault.root, candidateFault.ports),
    /禁止覆盖/u,
  );
  assert.deepEqual(candidateFault.calls, ["builder", "builder"]);
});

void test("原始构建元数据和镜像标识缺失分别拒绝且保留现有证据", (t) => {
  for (const { fault, stage, retained } of [
    { fault: "metadata-missing", stage: "原始构建元数据读取", retained: "iid.txt" },
    { fault: "iid-missing", stage: "原始构建镜像标识读取", retained: "metadata.json" },
  ]) {
    const f = orchestration(t, fault);
    assert.throws(() => buildGatewayTrustCapability(f.root, f.ports), {
      message: "可信采集原生能力镜像编排失败：" + stage,
    });
    assert.deepEqual(f.calls, ["builder", "build"]);
    const context = f.context();
    assert.ok(context && !existsSync(context));
    assert.deepEqual(readdirSync(f.directory), [retained]);
  }
});

void test("镜像证据及最终回执写入冲突分别拒绝且绝不覆盖原文件", (t) => {
  for (const { fault, stage, name } of [
    { fault: "inspect-conflict", stage: "原始镜像证据写入", name: "inspect.json" },
    { fault: "receipt-conflict", stage: "固定成功回执写入", name: "build-receipt.json" },
  ]) {
    const f = orchestration(t, fault);
    assert.throws(() => buildGatewayTrustCapability(f.root, f.ports), {
      message: "可信采集原生能力镜像编排失败：" + stage,
    });
    const context = f.context();
    assert.ok(context && !existsSync(context));
    assert.equal(readFileSync(join(f.directory, name), "utf8"), "保留合成证据");
    assert.deepEqual(f.calls, ["builder", "build", "inspect"]);
    assert.throws(() => buildGatewayTrustCapability(f.root, f.ports), /禁止覆盖/u);
  }
});

void test("Linux 固定入口接受布尔参数转义属性但拒绝类型和投影漂移", () => {
  const valid = fixture("manifest", "args-escaped");
  assert.equal(valid.review().archivePayloadVerified, true);
  const absent = fixture();
  const falseValue = JSON.parse(absent.inspectRaw.toString("utf8"));
  falseValue.Config.ArgsEscaped = false;
  assert.equal(
    reviewGatewayTrustCapabilityArchive(
      absent.archive,
      absent.metadataRaw,
      encode(falseValue),
      absent.iid,
    ).archivePayloadVerified,
    true,
  );
  assert.throws(fixture("manifest", "args-escaped-invalid").review, /参数转义属性类型/u);
  assert.throws(fixture("manifest", "args-escaped-drift").review, /参数转义属性漂移/u);
  assert.throws(fixture("manifest", "tty").review, /入口运行属性/u);
  const value = JSON.parse(valid.inspectRaw.toString("utf8"));
  for (const argsEscaped of [null, 1, [], {}]) {
    value.Config.ArgsEscaped = argsEscaped;
    assert.throws(
      () => reviewGatewayTrustCapabilityReceipt(valid.metadataRaw, encode(value), valid.iid),
      /参数转义属性类型/u,
    );
  }
  value.Config.ArgsEscaped = true;
  value.Os = "windows";
  assert.throws(
    () => reviewGatewayTrustCapabilityReceipt(valid.metadataRaw, encode(value), valid.iid),
    /固定平台及双层身份/u,
  );
});

void test("审核子阶段仅接受本模块签发错误且拒绝同消息冒充", () => {
  assert.throws(fixture("manifest", "tty").review, (error) => {
    assert.equal(gatewayTrustCapabilityImageFailure(error), "入口运行属性");
    return true;
  });
  assert.equal(
    gatewayTrustCapabilityImageFailure(new Error("可信采集原生能力镜像审核失败：入口运行属性")),
    undefined,
  );
});

/** @param {import("node:test").TestContext} t 合成保留现场 @param {string} fault 固定故障 */
function retainedFixture(t, fault = "retained-valid") {
  const f = orchestration(t, fault);
  mkdirSync(f.directory, { recursive: true });
  const iidBytes = Buffer.from(f.fixture.iid + "\n");
  writeFileSync(join(f.directory, "metadata.json"), f.fixture.metadataRaw);
  writeFileSync(join(f.directory, "iid.txt"), iidBytes);
  const expected = {
    imageId: f.fixture.iid,
    metadataSha256: sha(f.fixture.metadataRaw),
    iidSha256: sha(iidBytes),
    inspectSha256: sha(f.fixture.inspectRaw),
  };
  return {
    ...f,
    expected,
    destination: join(f.root, ".artifacts/gateway-trust-native-capability-retained-review"),
  };
}

void test("保留镜像仅独立导出和审核且不恢复原构建回执", async (t) => {
  const f = retainedFixture(t);
  const report = await reviewRetainedGatewayTrustCapability(f.root, f.ports, f.expected);
  assert.deepEqual(f.calls, ["inspect", "save", "inspect"]);
  assert.equal(report.status, "GATEWAY_TRUST_NATIVE_CAPABILITY_RETAINED_ARCHIVE_REVIEWED");
  assert.equal(report.archivePayloadVerified, true);
  assert.equal(report.historicalBuildReceiptRestored, false);
  assert.equal(report.originalBuildReceiptPresent, false);
  assert.equal(report.originalContextReclaimVerified, false);
  assert.equal(report.fixedImageVerified, false);
  assert.equal(report.sourceAuthenticated, false);
  assert.equal(report.productionAdmitted, false);
  assert.deepEqual(
    readdirSync(f.directory).sort((a, b) => a.localeCompare(b)),
    ["iid.txt", "metadata.json"],
  );
  assert.deepEqual(
    readFileSync(join(f.destination, "observed-inspect.json")),
    f.fixture.inspectRaw,
  );
  assert.equal(sha(readFileSync(join(f.destination, "image.tar"))), report.archiveSha256);
  await assert.rejects(
    reviewRetainedGatewayTrustCapability(f.root, f.ports, f.expected),
    /禁止覆盖/u,
  );
  assert.deepEqual(f.calls, ["inspect", "save", "inspect"]);
});

void test("保留镜像拒绝原件及观察摘要不匹配且不导出", async (t) => {
  const f = retainedFixture(t);
  await assert.rejects(
    reviewRetainedGatewayTrustCapability(f.root, f.ports, {
      ...f.expected,
      metadataSha256: sha(Buffer.from("合成")),
    }),
    /原只读观察摘要不匹配/u,
  );
  assert.deepEqual(f.calls, []);
  await assert.rejects(
    reviewRetainedGatewayTrustCapability(f.root, f.ports, {
      ...f.expected,
      inspectSha256: sha(Buffer.from("合成")),
    }),
    /原只读镜像观察摘要不匹配/u,
  );
  assert.deepEqual(f.calls, ["inspect"]);
  assert.equal(existsSync(f.destination), false);
});

void test("保留镜像拒绝导出后身份和原始证据变化", async (t) => {
  for (const fault of ["retained-after-drift", "retained-evidence-drift"]) {
    const f = retainedFixture(t, fault);
    await assert.rejects(
      reviewRetainedGatewayTrustCapability(f.root, f.ports, f.expected),
      /导出后身份漂移|证据复验期间变化/u,
    );
    assert.equal(existsSync(f.destination), false);
    assert.deepEqual(f.calls, ["inspect", "save", "inspect"]);
  }
});

void test("保留归档审核拒绝保留原始字节但不签发成功回执", async (t) => {
  const f = retainedFixture(t, "retained-archive-invalid");
  await assert.rejects(
    reviewRetainedGatewayTrustCapability(f.root, f.ports, f.expected),
    /保留镜像归档审核：固定双文件及权限/u,
  );
  assert.deepEqual(readFileSync(join(f.destination, "image.tar")), f.fixture.archive);
  assert.equal(existsSync(join(f.destination, "retained-archive-receipt.json")), false);
  assert.equal(existsSync(join(f.directory, "build-receipt.json")), false);
});

void test("V3 独立固定材料双向拒绝旧版替换及字节漂移", () => {
  const proof = reviewGatewayTrustCapabilityV3Materials(v3Source, v3Recipe);
  assert.equal(proof.sourceSha256, "sha256:" + capabilityV3SourceSha256);
  assert.equal(proof.recipeSha256, sha(v3Recipe));
  assert.throws(() => reviewGatewayTrustCapabilityV3Materials(source, v3Recipe), /V3 固定源码/u);
  assert.throws(
    () => reviewGatewayTrustCapabilityV3Materials(v3Source, recipe),
    /V3 固定构建配方/u,
  );
  assert.throws(() => reviewGatewayTrustCapabilityMaterials(v3Source, v3Recipe), /固定源码/u);
  assert.throws(
    () =>
      reviewGatewayTrustCapabilityV3Materials(
        v3Source,
        Buffer.concat([v3Recipe, Buffer.from("\n")]),
      ),
    /V3 固定构建配方/u,
  );
});

void test("V3 三种存储形态保持旧门禁并双向拒绝代次混用", () => {
  for (const mode of ["manifest", "legacy", "index"]) {
    const f = fixture(mode, "", true);
    assert.equal(
      reviewGatewayTrustCapabilityV3Receipt(f.metadataRaw, f.inspectRaw, f.iid)
        .archivePayloadVerified,
      false,
    );
    const report = f.review();
    assert.equal(report.status, "GATEWAY_TRUST_NATIVE_CAPABILITY_V3_ARCHIVE_REVIEWED");
    assert.equal(report.elfSha256, sha(f.binary));
    assert.equal(report.fixedImageVerified, false);
    assert.equal(report.productionAdmitted, false);
    assert.throws(
      () => reviewGatewayTrustCapabilityArchive(f.archive, f.metadataRaw, f.inspectRaw, f.iid),
      /固定非执行配置/u,
    );
    const old = fixture(mode);
    assert.throws(
      () =>
        reviewGatewayTrustCapabilityV3Archive(
          old.archive,
          old.metadataRaw,
          old.inspectRaw,
          old.iid,
        ),
      /固定非执行配置/u,
    );
  }
  for (const fault of [
    "user",
    "cmd",
    "env",
    "diff",
    "blob",
    "unused",
    "trailing",
    "extra",
    "duplicate",
    "mode",
    "uid",
    "interp",
    "machine",
    "writable-exec",
    "checksum",
  ])
    assert.throws(fixture("manifest", fault, true).review, /可信采集原生能力镜像审核失败/u);
});

void test("V3 固定构建和归档复验历史并独立保留新镜像证据", async (t) => {
  const f = orchestration(t, "", true);
  let checks = 0;
  const history = () => {
    checks++;
  };
  const build = buildGatewayTrustCapabilityV3(f.root, f.ports, history);
  assert.equal(checks, 3);
  assert.equal(build.status, "GATEWAY_TRUST_NATIVE_CAPABILITY_V3_BUILD_RECORDED");
  assert.equal(
    Reflect.get(build, "previousV2FailureProjectionSha256"),
    acceptedV2FailureProjectionSha256,
  );
  assert.equal(build.archivePayloadVerified, false);
  const context = f.context();
  assert.ok(context && !existsSync(context));
  assert.equal(existsSync(join(f.root, ".artifacts/gateway-trust-native-capability")), false);
  const report = await reviewGatewayTrustCapabilityV3(f.root, f.ports, history);
  assert.equal(checks, 5);
  assert.equal(report.status, "GATEWAY_TRUST_NATIVE_CAPABILITY_V3_ARCHIVE_REVIEWED");
  assert.equal(
    Reflect.get(report, "previousV2FailureProjectionSha256"),
    acceptedV2FailureProjectionSha256,
  );
  assert.equal(report.containersCreated, false);
  assert.equal(report.productionAdmitted, false);
  assert.equal(sha(readFileSync(join(f.directory, "image.tar"))), report.archiveSha256);
  assert.throws(() => buildGatewayTrustCapabilityV3(f.root, f.ports, history), /禁止覆盖/u);
  await assert.rejects(reviewGatewayTrustCapabilityV3(f.root, f.ports, history), /已审核/u);
});

void test("V3 历史复验失败时拒绝构建、归档与成功回执", async (t) => {
  for (const rejectedAt of [1, 2, 3]) {
    const f = orchestration(t, "", true);
    let checks = 0;
    assert.throws(
      () =>
        buildGatewayTrustCapabilityV3(f.root, f.ports, () => {
          if (++checks === rejectedAt) throw new Error("不可公开的合成诊断");
        }),
      /历史复验/u,
    );
    assert.equal(f.calls.includes("build"), rejectedAt === 3);
    assert.equal(existsSync(join(f.directory, "build-receipt.json")), false);
  }
  for (const rejectedAt of [1, 2]) {
    const f = orchestration(t, "", true);
    buildGatewayTrustCapabilityV3(f.root, f.ports, () => {});
    let checks = 0;
    await assert.rejects(
      reviewGatewayTrustCapabilityV3(f.root, f.ports, () => {
        if (++checks === rejectedAt) throw new Error("不可公开的合成诊断");
      }),
      /历史复验/u,
    );
    assert.equal(f.calls.includes("save"), rejectedAt === 2);
    assert.equal(existsSync(join(f.directory, "archive-receipt.json")), false);
  }
});
