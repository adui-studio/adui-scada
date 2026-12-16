import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  existsSync,
  linkSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { fixedDirectory, readBounded } from "./gateway-trust-db-native-build-run.mjs";
import {
  nativeToolBaseIndexes,
  readNativeToolBaseMaterials,
  requireNativeToolBaseConfirmation,
  reviewNativeToolBaseMaterials,
  reviewNativeToolBaseMetadata,
  reviewNativeToolBasePrefix,
  runGatewayTrustNativeToolBase,
} from "./gateway-trust-db-native-base.mjs";

const indexType = "application/vnd.oci.image.index.v1+json";
const manifestType = "application/vnd.oci.image.manifest.v1+json";
const configType = "application/vnd.oci.image.config.v1+json";
const layerType = "application/vnd.oci.image.layer.v1.tar+gzip";
/** @param {unknown} value 合成原始 JSON 对象 */
const encode = (value) => Buffer.from(JSON.stringify(value), "utf8");
/** @param {Buffer} bytes 实际原始字节 */
const digest = (bytes) => "sha256:" + createHash("sha256").update(bytes).digest("hex");
/**
 * @param {string} mediaType 合成媒体类型
 * @param {Buffer} bytes 合成内容
 */
const describe = (mediaType, bytes) => ({ mediaType, digest: digest(bytes), size: bytes.length });

/** 构造独立合成索引、清单和配置，不把候选的检查快照作为基础来源。 */
function baseFixture(role = "运行", damage = "none") {
  const diffIds = ["甲", "乙"].map((value) => digest(Buffer.from(role + value)));
  const layers = diffIds.map((value) => describe(layerType, Buffer.from("压缩" + value)));
  const config = encode({
    os: "linux",
    architecture: damage === "config-platform" ? "arm64" : "amd64",
    rootfs: {
      type: "layers",
      diff_ids:
        damage === "diff-count"
          ? diffIds.slice(1)
          : damage === "diff-format"
            ? [diffIds[0], "错误"]
            : diffIds,
    },
  });
  const configDescriptor = describe(configType, config);
  const manifest = encode({
    schemaVersion: 2,
    mediaType: manifestType,
    config: {
      ...configDescriptor,
      size: configDescriptor.size + (damage === "config-size" ? 1 : 0),
    },
    layers:
      damage === "layer-external"
        ? [{ ...layers[0], urls: ["https://invalid.example/"] }, layers[1]]
        : layers,
  });
  const platform = {
    ...describe(manifestType, manifest),
    size: manifest.length + (damage === "manifest-size" ? 1 : 0),
    platform: {
      os: "linux",
      architecture: damage === "missing-platform" ? "arm64" : "amd64",
      ...(damage === "variant" ? { variant: "v3" } : {}),
    },
    ...(damage === "external" ? { data: "合成外部内容" } : {}),
  };
  const other = {
    ...describe(manifestType, Buffer.from("独立其他平台")),
    platform: { os: "linux", architecture: damage === "ambiguous" ? "amd64" : "arm64" },
  };
  const proof = {
    ...describe(manifestType, Buffer.from("独立证明")),
    platform: { os: "unknown", architecture: "unknown" },
  };
  const index = encode({
    schemaVersion: 2,
    mediaType: indexType,
    manifests: damage === "duplicate" ? [platform, platform] : [other, platform, proof],
  });
  return { raw: { index, manifest, config }, indexDigest: digest(index), diffIds, layers };
}

/** @param {ReturnType<typeof baseFixture>} f 合成基础镜像元数据 */
const review = (f) => reviewNativeToolBaseMetadata(f.indexDigest, f.raw);
/**
 * @param {() => unknown} action 待拒绝的动作
 * @param {string} reason 固定失败原因
 */
const deny = (action, reason) =>
  assert.throws(action, { message: "可信采集原生工具基础层复验失败：" + reason });

const iid = "sha256:" + "a".repeat(64);
const archive = Buffer.from([0, 255, 128, 10, 13, 0]);
const original = Buffer.from("独立原始回执");
const metadata = Buffer.from("独立构建元数据");
const inspect = encode({ Id: iid, Os: "linux", Architecture: "amd64" });

/** @param {ReturnType<typeof baseFixture>} f 独立基础镜像夹具 */
function candidate(f) {
  const layers = f.layers.map((layer, index) => ({
    ...layer,
    diffId: f.diffIds[index],
    expandedBytes: 1024,
  }));
  layers.push({
    ...describe(layerType, Buffer.from("新增层")),
    diffId: digest(Buffer.from("新增内容")),
    expandedBytes: 1024,
  });
  return {
    imageId: iid,
    archiveDigest: digest(archive),
    archiveBytes: archive.length,
    buildMetadataBound: true,
    layerDigestsVerified: true,
    layerCount: layers.length,
    layers,
  };
}

void test("固定构建与运行索引分别绑定当前 Dockerfile，不能互换", () => {
  const dockerfile = readFileSync(
    new URL("../deploy/docker/Dockerfile.gateway-trust-native-tool", import.meta.url),
    "utf8",
  );
  assert.notEqual(nativeToolBaseIndexes.bookworm, nativeToolBaseIndexes["bookworm-slim"]);
  assert.ok(
    dockerfile.includes(
      "FROM --platform=linux/amd64 node:24.18.0-bookworm@" +
        nativeToolBaseIndexes.bookworm +
        " AS dependency-fetch",
    ),
  );
  assert.ok(
    dockerfile.includes(
      "FROM --platform=linux/amd64 node:24.18.0-bookworm-slim@" +
        nativeToolBaseIndexes["bookworm-slim"] +
        " AS native-tool",
    ),
  );
  const f = baseFixture();
  deny(
    () => reviewNativeToolBaseMaterials({ bookworm: f.raw, "bookworm-slim": f.raw }),
    "固定基础镜像索引摘要",
  );
});

void test("独立原始索引选取唯一 AMD64 清单并绑定配置及全部 DiffID", () => {
  const f = baseFixture();
  const report = review(f);
  assert.deepEqual(report, {
    indexDigest: f.indexDigest,
    manifestDigest: digest(f.raw.manifest),
    configDigest: digest(f.raw.config),
    diffIds: f.diffIds,
    layers: f.layers,
    layerCount: f.layers.length,
  });
  assert.ok(
    Object.isFrozen(report) &&
      Object.isFrozen(report.diffIds) &&
      Object.isFrozen(report.layers) &&
      report.layers.every(Object.isFrozen),
  );
});

void test("拒绝其他角色、同长度或重新序列化的索引及清单配置篡改", () => {
  const f = baseFixture();
  deny(
    () => reviewNativeToolBaseMetadata(baseFixture("构建").indexDigest, f.raw),
    "固定基础镜像索引摘要",
  );
  deny(
    () =>
      reviewNativeToolBaseMetadata(f.indexDigest, {
        ...f.raw,
        index: Buffer.concat([f.raw.index, Buffer.from(" ")]),
      }),
    "固定基础镜像索引摘要",
  );
  deny(
    () =>
      reviewNativeToolBaseMetadata(f.indexDigest, {
        ...f.raw,
        manifest: Buffer.concat([f.raw.manifest, Buffer.from(" ")]),
      }),
    "基础镜像平台清单摘要或长度",
  );
  const config = Buffer.from(f.raw.config.toString("utf8").replace("linux", "other"));
  assert.equal(config.length, f.raw.config.length);
  deny(
    () => reviewNativeToolBaseMetadata(f.indexDigest, { ...f.raw, config }),
    "基础镜像配置摘要或长度",
  );
});

void test("拒绝缺失、重复、歧义平台、非固定变体及外部描述符", () => {
  deny(() => review(baseFixture("运行", "missing-platform")), "基础镜像 AMD64 平台数量");
  deny(() => review(baseFixture("运行", "duplicate")), "基础镜像索引重复描述符");
  deny(() => review(baseFixture("运行", "ambiguous")), "基础镜像 AMD64 平台数量");
  deny(() => review(baseFixture("运行", "variant")), "基础镜像平台变体");
  deny(() => review(baseFixture("运行", "external")), "基础镜像平台描述符");
});

void test("拒绝错误描述符长度、配置平台、层数量及无效 DiffID", () => {
  deny(() => review(baseFixture("运行", "manifest-size")), "基础镜像平台清单摘要或长度");
  deny(() => review(baseFixture("运行", "config-size")), "基础镜像配置摘要或长度");
  deny(() => review(baseFixture("运行", "config-platform")), "基础镜像配置平台或层数量");
  deny(() => review(baseFixture("运行", "diff-count")), "基础镜像配置平台或层数量");
  deny(() => review(baseFixture("运行", "diff-format")), "基础镜像 DiffID 格式");
  deny(() => review(baseFixture("运行", "layer-external")), "基础镜像文件系统层描述符");
});

void test("按序核对运行基础 DiffID，重压缩摘要只单独记录", () => {
  const f = baseFixture();
  const reviewed = review(f);
  const actual = candidate(f);
  assert.deepEqual(reviewNativeToolBasePrefix(reviewed, actual), {
    runtimeBaseLayerPrefixVerified: true,
    runtimeBaseLayerCount: 2,
    candidateAddedLayerCount: 1,
    compressedBaseDescriptorsMatched: true,
  });
  actual.layers[0] = { ...actual.layers[0], digest: digest(Buffer.from("重新压缩")), size: 123 };
  assert.deepEqual(reviewNativeToolBasePrefix(reviewed, actual), {
    runtimeBaseLayerPrefixVerified: true,
    runtimeBaseLayerCount: 2,
    candidateAddedLayerCount: 1,
    compressedBaseDescriptorsMatched: false,
  });
});

void test("拒绝候选自报成功、缺少新增层、层顺序及非法追加层", () => {
  const f = baseFixture();
  const base = review(f);
  const actual = candidate(f);
  deny(
    () => reviewNativeToolBasePrefix(base, { ...actual, layerDigestsVerified: false }),
    "候选归档基础层数量或审核状态",
  );
  deny(
    () => reviewNativeToolBasePrefix(base, { ...actual, buildMetadataBound: false }),
    "候选归档基础层数量或审核状态",
  );
  deny(
    () =>
      reviewNativeToolBasePrefix(base, {
        ...actual,
        layers: actual.layers.slice(0, 2),
        layerCount: 2,
      }),
    "候选归档基础层数量或审核状态",
  );
  deny(
    () =>
      reviewNativeToolBasePrefix(base, {
        ...actual,
        layers: [actual.layers[1], actual.layers[0], actual.layers[2]],
      }),
    "运行基础层 DiffID 前缀",
  );
  deny(
    () => reviewNativeToolBasePrefix(review(baseFixture("构建")), actual),
    "运行基础层 DiffID 前缀",
  );
  actual.layers[2] = { ...actual.layers[2], diffId: "非法" };
  deny(() => reviewNativeToolBasePrefix(base, actual), "候选归档层摘要格式");
});

void test("固定材料读取使用真实临时文件，拒绝额外文件及硬链接替换", () => {
  const root = mkdtempSync(join(realpathSync(tmpdir()), "adui-base-cases-"));
  try {
    const parent = join(root, ".artifacts", "gateway-trust-native-tool", "base-evidence");
    const build = baseFixture("构建").raw;
    const runtime = baseFixture().raw;
    for (const [role, material] of Object.entries({ bookworm: build, "bookworm-slim": runtime })) {
      const dir = join(parent, role);
      mkdirSync(dir, { recursive: true });
      for (const [name, bytes] of Object.entries(material))
        writeFileSync(join(dir, name + ".json"), bytes, { flag: "wx", mode: 0o600 });
    }
    const read = () => readNativeToolBaseMaterials(root, fixedDirectory, readBounded);
    assert.deepEqual(read(), { bookworm: build, "bookworm-slim": runtime });
    const extra = join(parent, "bookworm", "extra.json");
    writeFileSync(extra, "{}");
    deny(read, "固定基础镜像证据名册");
    unlinkSync(extra);
    const existing = join(parent, "bookworm", "index.json");
    const alias = join(root, "alias.json");
    linkSync(existing, alias);
    assert.throws(read, /固定文件身份或长度/u);
    unlinkSync(alias);
    assert.deepEqual(read(), { bookworm: build, "bookworm-slim": runtime });
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

/** @param {Buffer} bytes 模拟 Docker 的真实 Node 二进制子进程 */
function child(bytes) {
  return spawn(
    process.execPath,
    ["-e", "process.stdout.write(Buffer.from(" + JSON.stringify([...bytes]) + "))"],
    { stdio: ["pipe", "pipe", "pipe"], shell: false, windowsHide: true },
  );
}

/** @param {{swap?: boolean, wrongPrefix?: boolean, changed?: boolean}} options 受控编排故障 */
function portsFixture(options = {}) {
  const build = baseFixture("构建");
  const runtime = baseFixture();
  const actual = candidate(options.wrongPrefix ? build : runtime);
  let reads = 0;
  let receipts = 0;
  let connections = 0;
  /** @type {string[][]} 实际子进程参数顺序 */
  const calls = [];
  /** @type {string[]} 实际临时归档路径 */
  const paths = [];
  /** @type {Parameters<typeof runGatewayTrustNativeToolBase>[2]} 固定生产接口的离线替身 */
  const ports = {
    readBases: () => {
      reads += 1;
      return options.swap
        ? { bookworm: runtime.raw, "bookworm-slim": build.raw }
        : {
            bookworm: build.raw,
            "bookworm-slim":
              options.changed && reads === 2
                ? { ...runtime.raw, config: Buffer.from("变化") }
                : runtime.raw,
          };
    },
    reviewBases: (materials) => ({
      build: reviewNativeToolBaseMetadata(build.indexDigest, materials.bookworm),
      runtime: reviewNativeToolBaseMetadata(runtime.indexDigest, materials["bookworm-slim"]),
    }),
    exportPorts: {
      reviewReceipt: (root, bytes) => {
        assert.equal(root, "固定仓库");
        assert.deepEqual(bytes, original);
        receipts += 1;
        return { report: { retainedEvidenceMatched: true }, metadata, inspect, iid };
      },
      createRunner: () => {
        connections += 1;
        return {
          startPiped: (args) => {
            calls.push(args);
            return child(args[1] === "save" ? archive : inspect);
          },
        };
      },
      readBounded: (path, limit) => {
        paths.push(path);
        return readBounded(path, limit);
      },
      reviewArchive: (bytes, savedMetadata, actualInspect) => {
        assert.deepEqual(bytes, archive);
        assert.deepEqual(savedMetadata, metadata);
        assert.deepEqual(actualInspect, inspect);
        return actual;
      },
    },
  };
  return { ports, paths, calls, counts: () => ({ reads, receipts, connections }) };
}

void test("基础角色错配先于 Docker 及原构建回执访问而拒绝", async () => {
  const f = portsFixture({ swap: true });
  await assert.rejects(
    runGatewayTrustNativeToolBase("固定仓库", original, f.ports),
    /固定基础镜像索引摘要/u,
  );
  assert.deepEqual(f.counts(), { reads: 1, receipts: 0, connections: 0 });
});

void test("同次导出绑定实际归档与基础证据，保持全部安全及数据库门禁关闭", async () => {
  const f = portsFixture();
  const report = await runGatewayTrustNativeToolBase("固定仓库", original, f.ports);
  assert.deepEqual(f.calls, [
    ["image", "inspect", "--format", "{{json .}}", iid],
    ["image", "save", iid],
    ["image", "inspect", "--format", "{{json .}}", iid],
  ]);
  assert.deepEqual(f.counts(), { reads: 2, receipts: 2, connections: 1 });
  assert.equal(report.status, "GATEWAY_TRUST_NATIVE_TOOL_BASE_PREFIX_REVIEWED");
  assert.equal(report.runtimeBaseLayerPrefixVerified, true);
  assert.equal(report.buildBaseMetadataVerified, true);
  assert.equal(report.runtimeBaseMetadataVerified, true);
  assert.equal(report.baseEvidenceRechecked, true);
  assert.equal(report.runtimeBaseLayerCount, 2);
  assert.equal(report.candidateAddedLayerCount, 1);
  assert.ok(isReportField(report, "archiveReclaimed", true));
  for (const name of [
    "baseImageVerified",
    "buildStageExecutionVerified",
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
    "containersCreated",
  ]) {
    assert.ok(isReportField(report, name, false));
  }
  assert.equal(f.paths.length, 1);
  assert.equal(existsSync(f.paths[0]), false);
});

/**
 * @param {object} report 原导出与基础层组合报告
 * @param {string} name 固定报告字段
 * @param {boolean} expected 预期布尔值
 */
function isReportField(report, name, expected) {
  return Object.getOwnPropertyDescriptor(report, name)?.value === expected;
}

void test("基础前缀不匹配及材料后置漂移均不产生成功报告且归档已回收", async () => {
  const wrong = portsFixture({ wrongPrefix: true });
  await assert.rejects(
    runGatewayTrustNativeToolBase("固定仓库", original, wrong.ports),
    /运行基础层 DiffID 前缀/u,
  );
  assert.deepEqual(wrong.counts(), { reads: 1, receipts: 2, connections: 1 });
  assert.equal(wrong.paths.length, 1);
  assert.equal(existsSync(wrong.paths[0]), false);
  const changed = portsFixture({ changed: true });
  await assert.rejects(
    runGatewayTrustNativeToolBase("固定仓库", original, changed.ports),
    /基础镜像原始证据变化/u,
  );
  assert.deepEqual(changed.counts(), { reads: 2, receipts: 2, connections: 1 });
  assert.equal(changed.paths.length, 1);
  assert.equal(existsSync(changed.paths[0]), false);
});

void test("独立确认及真实 CLI 空回执拒绝，不触发 Docker", () => {
  const flag = "--confirm-review-gateway-trust-native-tool-base";
  requireNativeToolBaseConfirmation([flag]);
  for (const args of [
    [],
    [flag, flag],
    ["--confirm-review-gateway-trust-native-tool-export"],
    [flag, iid],
  ]) {
    deny(() => requireNativeToolBaseConfirmation(args), "需要唯一固定确认参数");
  }
  const result = spawnSync(
    process.execPath,
    [fileURLToPath(new URL("./gateway-trust-db-native-base.mjs", import.meta.url)), flag],
    { input: "", encoding: "utf8", timeout: 10000, windowsHide: true, shell: false },
  );
  assert.equal(result.error, undefined);
  assert.equal(result.status, 1);
  assert.equal(result.signal, null);
  assert.equal(result.stdout, "");
  assert.equal(result.stderr, "可信采集原生工具基础层复验失败：原构建报告标准输入\n");
});
