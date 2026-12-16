import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { gzipSync } from "node:zlib";
import { createNativeToolFilesystemModel } from "./gateway-trust-db-native-filesystem.mjs";
import { createNativeToolInstallationRoster } from "./gateway-trust-db-native-installation-roster.mjs";
import { reviewNativeToolPackageOriginals } from "./gateway-trust-db-native-package-originals.mjs";

const root = "workspace/node_modules";
const server = "workspace/apps/server/node_modules";
const plain = root + "/.pnpm/opaque-a/node_modules/tool";
const patched = root + "/.pnpm/opaque-b/node_modules/tool";
const missing = root + "/.pnpm/opaque-c/node_modules/missing";
const unbound = root + "/.pnpm/opaque-d/node_modules/unused";
const toolSnapshot = "tool@1.0.0(peer@1.0.0)";
const patchHash = "a".repeat(64);
const patchSnapshot = "tool@1.0.0(patch_hash=" + patchHash + ")(peer@2.0.0)";
const missingSnapshot = "missing@1.0.0";
const unusedSnapshot = "unused@1.0.0";

/** @typedef {Parameters<typeof reviewNativeToolPackageOriginals>[1]} InstallationProof 独立锁夹具 */
/** @typedef {NonNullable<Parameters<typeof createNativeToolInstallationRoster>[1]>} OriginalLoader 内部原件读取端口 */
/** @typedef {{path: string, payload: Buffer, mode: number, type: string, link: string}} TarEntry 合成 USTAR 条目 */

/** @param {unknown} value 规范记录 */
function sha(value) {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}

/** @param {string} path 路径 @param {Buffer} payload 原文 @param {number} mode 权限 @param {string} type 类型 @param {string} link 链接目标 @returns {TarEntry} 条目 */
function entry(path, payload = Buffer.alloc(0), mode = 0o644, type = "0", link = "") {
  return { path, payload, mode, type, link };
}

/** @param {string} path 目录路径 */
function directory(path) {
  return entry(path, Buffer.alloc(0), 0o755, "5");
}

/** @param {string} path 链接路径 @param {string} target 相对目标 */
function symlink(path, target) {
  return entry(path, Buffer.alloc(0), 0o777, "2", target);
}

/** @param {readonly TarEntry[]} entries 合成条目 */
function tar(entries) {
  return Buffer.concat([
    ...entries.map(({ path, payload, mode, type, link }) => {
      const header = Buffer.alloc(512);
      assert.ok(Buffer.byteLength(path) <= 100 && Buffer.byteLength(link) <= 100);
      header.write(path, 0, 100, "utf8");
      header.write(mode.toString(8).padStart(7, "0") + "\0", 100, 8, "ascii");
      header.write("0000000\0", 108, 8, "ascii");
      header.write("0000000\0", 116, 8, "ascii");
      header.write(payload.length.toString(8).padStart(11, "0") + "\0", 124, 12, "ascii");
      header.write("00000000000\0", 136, 12, "ascii");
      header.write(type, 156, 1, "ascii");
      header.write(link, 157, 100, "utf8");
      header.write("ustar\0", 257, 6, "ascii");
      header.write("00", 263, 2, "ascii");
      header.fill(32, 148, 156);
      header.write(
        header
          .reduce((sum, value) => sum + value, 0)
          .toString(8)
          .padStart(6, "0") + "\0 ",
        148,
        8,
        "ascii",
      );
      return Buffer.concat([header, payload, Buffer.alloc((512 - (payload.length % 512)) % 512)]);
    }),
    Buffer.alloc(1024),
  ]);
}

/** @param {string} name 包名 @param {string} [license] 合成许可证声明 */
function manifest(name, license) {
  return Buffer.from(
    JSON.stringify({ name, version: "1.0.0", ...(license === undefined ? {} : { license }) }),
  );
}

/** @param {string} snapshot 完整快照 @param {string} name 包名 @param {Buffer} raw 独立原件 @param {boolean} required 必需性 @param {string|null} patch 补丁标识 @returns {InstallationProof["installationGraph"]["nodes"][number]} 锁节点 */
function lockNode(snapshot, name, raw, required, patch = null) {
  return {
    snapshot,
    name,
    version: "1.0.0",
    integrity: "sha512-" + createHash("sha512").update(raw).digest("base64"),
    patchHash: patch,
    required,
    markedOptional: !required,
    platforms: {},
    peers: [],
    transitivePeers: [],
    edges: [],
  };
}

/** @param {Buffer} raw 原件字节 */
function filename(raw) {
  return "sha512-" + createHash("sha512").update(raw).digest("hex") + ".tgz";
}

/** @param {boolean} [withLicense] 同次许可材料夹具 */
function fixture(withLicense = false) {
  const contents = [
    entry(
      "package/package.json",
      manifest("tool", withLicense ? "SEE LICENSE IN COPYING.txt" : undefined),
    ),
    entry("package/lib/index.js", Buffer.from("真实内容")),
    entry("package/bin/tool", Buffer.from("命令入口"), 0o755),
    entry("package/empty"),
    directory("package/empty-dir"),
  ];
  if (withLicense) contents.push(entry("package/COPYING.txt", Buffer.from("许可文本夹具")));
  const original = gzipSync(tar(contents));
  const missingRaw = gzipSync(tar([entry("package/package.json", manifest("missing"))]));
  const unusedRaw = gzipSync(tar([entry("package/package.json", manifest("unused"))]));
  /** @type {InstallationProof["installationGraph"]} 合成固定候选图 */
  const graph = {
    scope: "FIVE_IMPORTER_CANDIDATE",
    targetPlatform: { os: "linux", cpu: "x64", libc: "glibc" },
    importers: [".", "apps/server", "packages/core", "packages/tooling", "packages/tsconfig"],
    nodes: [
      lockNode(toolSnapshot, "tool", original, true),
      lockNode(patchSnapshot, "tool", original, true, patchHash),
      lockNode(missingSnapshot, "missing", missingRaw, false),
      lockNode(unusedSnapshot, "unused", unusedRaw, false),
    ],
    rootReferences: [
      {
        importer: "apps/server",
        name: "tool",
        snapshot: toolSnapshot,
        group: "dependencies",
        ref: "1.0.0",
        optional: false,
        platformExcluded: false,
      },
      {
        importer: ".",
        name: "patchalias",
        snapshot: patchSnapshot,
        group: "devDependencies",
        ref: "1.0.0",
        optional: false,
        platformExcluded: false,
      },
      {
        importer: ".",
        name: "missing",
        snapshot: missingSnapshot,
        group: "optionalDependencies",
        ref: "1.0.0",
        optional: true,
        platformExcluded: false,
      },
    ],
    workspaceLinks: [],
    excludedSnapshots: [],
    counts: {
      reachableSnapshots: 4,
      requiredSnapshots: 2,
      optionalOnlySnapshots: 2,
      compatibleEdges: 0,
      compatiblePeerEdges: 0,
      compatibleOptionalEdges: 0,
      platformExcludedSnapshots: 0,
      platformExcludedEdges: 0,
      workspaceLinks: 0,
      directExternalReferences: 3,
      distinctDirectSnapshots: 3,
      platformExcludedDirectReferences: 0,
    },
  };
  const lock = { path: "pnpm-lock.yaml", blob: "b".repeat(40), size: 10, sha256: "c".repeat(64) };
  /** @type {InstallationProof} 独立锁报告 */
  const proof = {
    sourceCommit: "d".repeat(40),
    lock,
    status: "GATEWAY_TRUST_NATIVE_TOOL_EXPECTED_INSTALLATION_CANDIDATE_REVIEWED",
    installationGraph: graph,
    installationGraphSha256: sha(graph),
    expectedInstallationCandidateVerified: true,
    expectedLockGraphVerified: false,
    actualInstallationRosterVerified: false,
  };
  const input = { sourceCommit: proof.sourceCommit, files: [structuredClone(lock)] };
  const originals = new Map([
    [filename(original), original],
    [filename(unusedRaw), unusedRaw],
  ]);
  /** @type {string[]} 真实原件请求记录 */
  const reads = [];
  /** @type {string[][]} 同次快照选择记录 */
  const selections = [];
  const entries = [
    directory(server),
    ...contents.map((item) => ({ ...item, path: plain + "/" + item.path.slice(8) })),
    entry(patched + "/package.json", manifest("tool")),
    entry(patched + "/patched.js", Buffer.from("补丁后未知内容")),
    entry(missing + "/package.json", manifest("missing")),
    entry(unbound + "/package.json", manifest("unused")),
    symlink(server + "/tool", "../../../node_modules/.pnpm/opaque-a/node_modules/tool"),
    symlink(root + "/patchalias", ".pnpm/opaque-b/node_modules/tool"),
    symlink(root + "/missing", ".pnpm/opaque-c/node_modules/missing"),
  ];
  /** @type {OriginalLoader} 复用真实原件绑定和归档解析 */
  const load = (snapshots) => {
    selections.push([...snapshots]);
    return reviewNativeToolPackageOriginals(input, proof, snapshots, (name) => {
      reads.push(name);
      return originals.get(name);
    });
  };
  /** @param {OriginalLoader} [loader] 可选内部审核端口 @param {boolean} seal 是否封存文件系统 */
  function prepare(loader, seal = true) {
    const roster = createNativeToolInstallationRoster(graph, loader);
    const model = createNativeToolFilesystemModel();
    model.apply(tar(entries), (item, bytes) => roster.observe(item, bytes));
    if (seal) model.finish();
    return { roster, model, finish: () => roster.finish(model) };
  }
  function run() {
    const report = prepare(load).finish();
    assert.ok(report.packageFileEvidence);
    return { report, evidence: report.packageFileEvidence };
  }
  return {
    graph,
    proof,
    originals,
    original,
    missingRaw,
    unusedRaw,
    reads,
    selections,
    entries,
    load,
    prepare,
    run,
  };
}

void test("同次真实封存模型仅比较已绑定未打补丁包，旧名册摘要不变", () => {
  const f = fixture();
  const old = f.prepare().finish();
  assert.equal(Object.hasOwn(old, "packageFileEvidence"), false);
  const { report, evidence } = f.run();
  assert.equal(report.installationRosterSha256, old.installationRosterSha256);
  assert.equal(evidence.installationRosterSha256, old.installationRosterSha256);
  assert.equal(report.actualSlotCount, 4);
  assert.equal(report.boundSnapshotCount, 3);
  assert.equal(evidence.selectedSnapshotCount, 3);
  assert.equal(evidence.matchedUnpatchedSlotCount, 1);
  assert.equal(evidence.matchedFileCount, 4);
  assert.equal(evidence.comparedEntryCount, 7);
  assert.equal(evidence.unboundSlotCount, 1);
  assert.equal(evidence.missingOriginalSlotCount, 1);
  assert.equal(evidence.patchedSlotCount, 1);
  assert.equal(evidence.missingPatchedOriginalSlotCount, 0);
  assert.deepEqual(
    f.selections[0],
    [missingSnapshot, patchSnapshot, toolSnapshot].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)),
  );
  assert.equal(f.reads.length, 2);
  assert.ok(f.reads.includes(filename(f.original)) && !f.reads.includes(filename(f.unusedRaw)));
  assert.ok(Object.isFrozen(evidence));
  for (const flag of [
    report.packageFilesVerified,
    evidence.packageFilesVerified,
    evidence.patchAppliedVerified,
    evidence.actualInstallationRosterVerified,
    evidence.actualDependencyGraphVerified,
    evidence.dependencyClosureVerified,
    evidence.sourceAuthenticated,
    evidence.auxiliaryContentsVerified,
    evidence.imageContentVerified,
    evidence.imageSecurityVerified,
    evidence.toolImageApproved,
    evidence.startupAdmitted,
    evidence.baselineCatalogVerified,
    evidence.baselineAclVerified,
    evidence.planAdmitted,
    evidence.databaseAdmissionPassed,
    evidence.databaseWriteAdmitted,
    evidence.productionAdmitted,
  ])
    assert.equal(flag, false);
});

void test("实际 USTAR 顺序与原件读取顺序不改变比较摘要", () => {
  const f = fixture();
  const before = f.run().evidence;
  f.entries.reverse();
  assert.deepEqual(f.run().evidence, before);
});

void test("同长篡改及不同长度文件均拒绝且不签发部分报告", () => {
  for (const payload of [Buffer.from("伪造内容"), Buffer.from("短")]) {
    const f = fixture();
    const file = f.entries.find((item) => item.path === plain + "/lib/index.js");
    assert.ok(file);
    file.payload = payload;
    assert.throws(() => f.run(), /实际包文件字节不一致/u);
  }
});

void test("实际多余文件或空目录及缺少文件或空目录均拒绝", () => {
  for (const added of [
    entry(plain + "/extra", Buffer.from("额外文件")),
    directory(plain + "/extra-dir"),
  ]) {
    const f = fixture();
    f.entries.push(added);
    assert.throws(() => f.run(), /实际包额外条目或类型不一致/u);
  }
  for (const suffix of ["/empty", "/empty-dir"]) {
    const f = fixture();
    const index = f.entries.findIndex((item) => item.path === plain + suffix);
    assert.ok(index >= 0);
    f.entries.splice(index, 1);
    assert.throws(() => f.run(), /实际包缺少原件条目/u);
  }
});

void test("包清单字节变化即使名称版本仍一致也拒绝", () => {
  const f = fixture();
  const file = f.entries.find((item) => item.path === plain + "/package.json");
  assert.ok(file);
  file.payload = Buffer.from(
    JSON.stringify({ name: "tool", version: "1.0.0", description: "已修改" }),
  );
  assert.throws(() => f.run(), /实际包清单原文不一致/u);
});

void test("不跟随包内符号链接并拒绝目录替换文件", () => {
  for (const replacement of [
    symlink(plain + "/empty", "lib/index.js"),
    directory(plain + "/empty"),
  ]) {
    const f = fixture();
    const index = f.entries.findIndex((item) => item.path === plain + "/empty");
    assert.ok(index >= 0);
    f.entries.splice(index, 1, replacement);
    assert.throws(() => f.run(), /实际包额外条目或类型不一致/u);
  }
});

void test("执行位缺失或额外执行位均拒绝，普通读写位变化不冒充内容差异", () => {
  for (const { suffix, mode } of [
    { suffix: "/bin/tool", mode: 0o644 },
    { suffix: "/lib/index.js", mode: 0o755 },
  ]) {
    const f = fixture();
    const file = f.entries.find((item) => item.path === plain + suffix);
    assert.ok(file);
    file.mode = mode;
    assert.throws(() => f.run(), /实际包文件执行位不一致/u);
  }
  const f = fixture();
  const file = f.entries.find((item) => item.path === plain + "/lib/index.js");
  assert.ok(file);
  file.mode = 0o444;
  assert.equal(f.run().evidence.matchedUnpatchedSlotCount, 1);
});

void test("封存模型的同层硬链接仅比较最终普通文件字节和执行位", () => {
  const f = fixture();
  const file = f.entries.find((item) => item.path === plain + "/empty");
  assert.ok(file);
  // 将同一层源文件放在另一包根内，但仍在批准依赖区域；不是原始归档链接结构证据。
  const source = patched + "/empty-source";
  f.entries.unshift(entry(source));
  file.type = "1";
  file.link = source;
  const { evidence } = f.run();
  assert.equal(evidence.matchedFileCount, 4);
  assert.equal(evidence.packageFilesVerified, false);
});

void test("原件缺失和补丁原件缺失分别统计，不比较未知内容", () => {
  const f = fixture();
  f.originals.delete(filename(f.original));
  const { evidence } = f.run();
  assert.equal(evidence.matchedUnpatchedSlotCount, 0);
  assert.equal(evidence.missingOriginalSlotCount, 2);
  assert.equal(evidence.patchedSlotCount, 1);
  assert.equal(evidence.missingPatchedOriginalSlotCount, 1);
  assert.equal(evidence.unboundSlotCount, 1);
});

void test("未绑定槽位不猜测快照，零绑定时不调用原件读取器", () => {
  const f = fixture();
  f.graph.rootReferences.length = 0;
  f.proof.installationGraphSha256 = sha(f.graph);
  for (let i = f.entries.length - 1; i >= 0; i--)
    if (f.entries[i].type === "2") f.entries.splice(i, 1);
  const { evidence } = f.run();
  assert.equal(evidence.unboundSlotCount, 4);
  assert.equal(evidence.selectedSnapshotCount, 0);
  assert.equal(evidence.originalSelectionSha256, null);
  assert.deepEqual(f.selections, []);
});

void test("独立原件报告图摘要或快照上下文变化即使重算摘要仍拒绝", () => {
  const f = fixture();
  assert.throws(
    () =>
      f
        .prepare((snapshots) => ({
          ...f.load(snapshots),
          expectedInstallationGraphSha256: "f".repeat(64),
        }))
        .finish(),
    /独立原件选择证据变化/u,
  );
  const g = fixture();
  assert.throws(
    () =>
      g
        .prepare((snapshots) => {
          const report = g.load(snapshots);
          const originals = report.originals.map((request) => ({
            ...request,
            snapshots: request.snapshots.map((row) => ({ ...row, patchHash: null })),
          }));
          return {
            ...report,
            originals,
            originalSelectionSha256: sha({ selectionSha256: report.selectionSha256, originals }),
          };
        })
        .finish(),
    /独立原件与已绑定快照不一致/u,
  );
});

void test("原件读取失败脱敏且名册不可重试，未封存模型也不触发读取", () => {
  const f = fixture();
  const prepared = f.prepare(() => {
    throw new Error("不应回显的测试路径");
  });
  assert.throws(prepared.finish, { message: "可信采集原生工具包文件比较失败：独立原件读取与审核" });
  assert.throws(prepared.finish, /名册已封存或失效/u);
  const g = fixture();
  assert.throws(g.prepare(g.load, false).finish, /依赖目录未封存或不存在/u);
  assert.deepEqual(g.reads, []);
});

void test("独立原件读取过程中候选图漂移拒绝报告", () => {
  const f = fixture();
  assert.throws(
    () =>
      f
        .prepare((snapshots) => {
          const result = f.load(snapshots);
          f.graph.nodes[0].required = false;
          return result;
        })
        .finish(),
    /独立原件选择证据变化/u,
  );
});

void test("独立原件报告遗漏已绑定快照或加入未绑定候选均拒绝", () => {
  const f = fixture();
  assert.throws(
    () =>
      f
        .prepare((snapshots) => {
          const report = f.load(snapshots);
          const originals = report.originals.filter((request) => request.name !== "missing");
          return {
            ...report,
            originals,
            originalSelectionSha256: sha({ selectionSha256: report.selectionSha256, originals }),
          };
        })
        .finish(),
    /独立原件选择缺少已绑定快照/u,
  );
  const g = fixture();
  assert.throws(
    () =>
      g
        .prepare((snapshots) => {
          const report = g.load([...snapshots, unusedSnapshot]);
          return { ...report, selectedSnapshotCount: snapshots.length };
        })
        .finish(),
    /独立原件与已绑定快照不一致/u,
  );
});

void test("独立原件清单自身摘要变化不能由重算外层摘要掩盖", () => {
  const f = fixture();
  assert.throws(
    () =>
      f
        .prepare((snapshots) => {
          const report = f.load(snapshots);
          const originals = report.originals.map((request) => ({
            ...request,
            original: request.original && { ...request.original, inventorySha256: "f".repeat(64) },
          }));
          return {
            ...report,
            originals,
            originalSelectionSha256: sha({ selectionSha256: report.selectionSha256, originals }),
          };
        })
        .finish(),
    /独立原件清单证据不一致/u,
  );
});

void test("真实同次 USTAR 名册的内部组件证据仅为已匹配槽位绑定许可声明与文件", () => {
  const f = fixture(true);
  const old = f.prepare().finish();
  const { report, evidence } = f.run();
  const components = evidence.npmComponentEvidence;
  assert.equal(report.installationRosterSha256, old.installationRosterSha256);
  assert.equal(components.componentCount, 4);
  assert.equal(components.matchedComponentCount, 1);
  assert.equal(components.licenseEvidenceCount, 1);
  assert.equal(components.licenseEvidenceUnavailableCount, 3);
  assert.equal(components.packageFileComparisonSha256, evidence.packageFileComparisonSha256);
  const matched = components.components.find((row) => row.location === plain);
  assert.ok(matched?.licenseEvidence);
  assert.equal(matched.licenseEvidence.declaration.value, "SEE LICENSE IN COPYING.txt");
  assert.equal(matched.licenseEvidence.referencedFilePresent, true);
  const raw = Buffer.from("许可文本夹具");
  assert.deepEqual(matched.licenseEvidence.files, [
    {
      path: "COPYING.txt",
      size: raw.length,
      sha256: createHash("sha256").update(raw).digest("hex"),
    },
  ]);
  assert.deepEqual(
    components.components
      .filter((row) => row.location !== plain)
      .map((row) => [row.comparison, row.licenseEvidence]),
    [
      ["PATCH_PENDING", null],
      ["ORIGINAL_MISSING", null],
      ["UNBOUND", null],
    ],
  );
  assert.equal(components.sbomComplete, false);
  assert.equal(components.licenseReviewComplete, false);
  assert.equal(components.supplyChainVerified, false);
  f.entries.reverse();
  assert.deepEqual(f.run().evidence.npmComponentEvidence, components);
});

void test("实际许可文件或声明与独立原件不一致不得产生组件报告", () => {
  for (const suffix of ["/COPYING.txt", "/package.json"]) {
    const f = fixture(true);
    const file = f.entries.find((row) => row.path === plain + suffix);
    assert.ok(file);
    file.payload =
      suffix === "/package.json" ? manifest("tool", "MIT") : Buffer.from("替换许可文本");
    assert.throws(() => f.run(), /实际包文件字节不一致|实际包清单原文不一致/u);
  }
});
