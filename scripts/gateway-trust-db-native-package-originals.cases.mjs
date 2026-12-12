import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  linkSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { gzipSync } from "node:zlib";
import { fixedDirectory, readBounded } from "./gateway-trust-db-native-build-run.mjs";
import {
  reviewNativeToolPackageOriginals,
  runGatewayTrustNativeToolPackageOriginals,
} from "./gateway-trust-db-native-package-originals.mjs";

/** @typedef {Parameters<typeof reviewNativeToolPackageOriginals>[1]} InstallationProof 固定锁报告夹具 */
/** @typedef {InstallationProof["installationGraph"]["nodes"][number]} LockNode 完整快照夹具 */

/** @param {string} name 包名称 @param {string} extra 独立文件内容变化 */
function archive(name, extra = "") {
  const payload = Buffer.from(JSON.stringify({ name, version: "1.0.0", description: extra }));
  const header = Buffer.alloc(512);
  header.write("package/package.json", 0, 100, "ascii");
  header.write("0000644\0", 100, 8, "ascii");
  header.write(payload.length.toString(8).padStart(11, "0") + "\0", 124, 12, "ascii");
  header[156] = 48;
  header.write("ustar\0", 257, 6, "ascii");
  header.write("00", 263, 2, "ascii");
  header.fill(32, 148, 156);
  header.write(
    header
      .reduce((sum, byte) => sum + byte, 0)
      .toString(8)
      .padStart(6, "0") + "\0 ",
    148,
    8,
    "ascii",
  );
  return gzipSync(
    Buffer.concat([header, payload, Buffer.alloc(512 - payload.length), Buffer.alloc(1024)]),
  );
}

/** @param {Buffer} raw 原件字节 */
function filename(raw) {
  return "sha512-" + createHash("sha512").update(raw).digest("hex") + ".tgz";
}

/** @param {string} snapshot 快照 @param {string} name 包名 @param {Buffer} raw 原件 @param {boolean} required 候选必需性 @param {string|null} patchHash 补丁标识 @returns {LockNode} 固定形状 */
function node(snapshot, name, raw, required, patchHash = null) {
  return {
    snapshot,
    name,
    version: "1.0.0",
    integrity: "sha512-" + createHash("sha512").update(raw).digest("base64"),
    patchHash,
    required,
    markedOptional: !required,
    platforms: {},
    peers: [],
    transitivePeers: [],
    edges: [],
  };
}

function fixture() {
  const tool = archive("tool");
  const helper = archive("@scope/helper");
  const other = archive("other");
  const patch = "a".repeat(64);
  const plain = "tool@1.0.0(peer@1.0.0)";
  const patched = "tool@1.0.0(patch_hash=" + patch + ")(peer@2.0.0)";
  const optional = "@scope/helper@1.0.0";
  const unused = "other@1.0.0";
  /** @type {InstallationProof["installationGraph"]} 合成候选图 */
  const graph = {
    scope: "FIVE_IMPORTER_CANDIDATE",
    targetPlatform: { os: "linux", cpu: "x64", libc: "glibc" },
    importers: [".", "apps/server", "packages/core", "packages/tooling", "packages/tsconfig"],
    rootReferences: [],
    workspaceLinks: [],
    excludedSnapshots: ["native@1.0.0"],
    nodes: [
      node(plain, "tool", tool, true),
      node(patched, "tool", tool, false, patch),
      node(optional, "@scope/helper", helper, false),
      node(unused, "other", other, true),
    ],
    counts: {
      reachableSnapshots: 4,
      requiredSnapshots: 2,
      optionalOnlySnapshots: 2,
      compatibleEdges: 0,
      compatiblePeerEdges: 0,
      compatibleOptionalEdges: 0,
      platformExcludedSnapshots: 1,
      platformExcludedEdges: 0,
      workspaceLinks: 0,
      directExternalReferences: 0,
      distinctDirectSnapshots: 0,
      platformExcludedDirectReferences: 0,
    },
  };
  const lock = { path: "pnpm-lock.yaml", blob: "b".repeat(40), size: 10, sha256: "c".repeat(64) };
  /** @type {InstallationProof} 独立锁证据 */
  const proof = {
    sourceCommit: "d".repeat(40),
    lock,
    status: "GATEWAY_TRUST_NATIVE_TOOL_EXPECTED_INSTALLATION_CANDIDATE_REVIEWED",
    installationGraph: graph,
    installationGraphSha256: "",
    expectedInstallationCandidateVerified: true,
    expectedLockGraphVerified: false,
    actualInstallationRosterVerified: false,
  };
  function reseal() {
    proof.installationGraphSha256 = createHash("sha256")
      .update(JSON.stringify(graph))
      .digest("hex");
  }
  reseal();
  const input = { sourceCommit: proof.sourceCommit, files: [structuredClone(lock)] };
  const files = new Map([
    [filename(tool), tool],
    [filename(helper), helper],
    [filename(other), other],
  ]);
  /** @type {string[]} 实际读取名册 */
  const reads = [];
  /** @param {string} name 固定摘要文件名 @param {number} limit 剩余读取预算 */
  function reader(name, limit) {
    reads.push(name);
    assert.ok(limit > 0 && limit <= 128 * 1024 * 1024);
    return files.get(name);
  }
  /** @param {unknown} selection 待核对快照 */
  function review(selection) {
    return reviewNativeToolPackageOriginals(input, proof, selection, reader);
  }
  return {
    input,
    proof,
    graph,
    reseal,
    tool,
    helper,
    other,
    patch,
    plain,
    patched,
    optional,
    unused,
    files,
    reads,
    reader,
    review,
  };
}

/** @param {ReturnType<typeof fixture>} f 固定证据夹具 @param {string} root 临时仓库根目录 */
function localFixture(f, root) {
  const directory = join(root, ".artifacts", "gateway-trust-native-tool", "package-originals");
  mkdirSync(directory, { recursive: true });
  const counters = { input: 0, lock: 0, files: 0 };
  /** @type {Parameters<typeof runGatewayTrustNativeToolPackageOriginals>[2]} 内部读取端口 */
  const ports = {
    readInput: () => {
      counters.input++;
      return f.input;
    },
    readInstallationLock: () => {
      counters.lock++;
      return f.proof;
    },
    fixedDirectory,
    readBounded: (path, limit) => {
      counters.files++;
      return readBounded(path, limit);
    },
  };
  return {
    directory,
    ports,
    counters,
    run: (/** @type {unknown} */ selection) =>
      runGatewayTrustNativeToolPackageOriginals(root, selection, ports),
  };
}

void test("选定完整快照只读取其独立原件而非全部候选范围", () => {
  const f = fixture();
  const report = f.review([f.plain]);
  assert.deepEqual(f.reads, [filename(f.tool)]);
  assert.equal(report.selectedSnapshotCount, 1);
  assert.equal(report.unselectedCandidateSnapshotCount, 3);
  assert.equal(report.reviewedArchiveCount, 1);
  assert.equal(report.selectedOriginalsComplete, true);
  assert.equal(report.originals[0]?.original?.packageArchiveInventoryReviewed, true);
  assert.equal(report.sourceAuthenticated, false);
  for (const flag of [
    report.actualInstallationRosterVerified,
    report.actualDependencyGraphVerified,
    report.dependencyClosureVerified,
    report.packageFilesVerified,
    report.patchAppliedVerified,
    report.auxiliaryContentsVerified,
    report.imageContentVerified,
    report.imageSecurityVerified,
    report.toolImageApproved,
    report.startupAdmitted,
    report.baselineCatalogVerified,
    report.baselineAclVerified,
    report.planAdmitted,
    report.databaseAdmissionPassed,
    report.databaseWriteAdmitted,
    report.productionAdmitted,
  ])
    assert.equal(flag, false);
});

void test("同一原件的不同上下文只读一次并保留完整补丁和快照身份", () => {
  const f = fixture();
  const a = f.review([f.plain, f.patched, f.optional]);
  const b = f.review([f.optional, f.patched, f.plain]);
  assert.equal(a.selectedArchiveCount, 2);
  assert.equal(a.selectedPatchedSnapshotCount, 1);
  assert.deepEqual(a, b);
  assert.equal(f.reads.filter((name) => name === filename(f.tool)).length, 2);
  const row = a.originals.find((item) => item.archiveName === filename(f.tool));
  assert.ok(row?.original);
  assert.deepEqual(
    row.snapshots
      .map((item) => item.snapshot)
      .sort((left, right) => (left < right ? -1 : left > right ? 1 : 0)),
    [f.patched, f.plain],
  );
  assert.equal(row.snapshots.find((item) => item.snapshot === f.patched)?.patchHash, f.patch);
  assert.equal(row.original.patchHash, null);
  assert.equal(row.original.patchAppliedVerified, false);
  assert.ok(
    Object.isFrozen(a.originals) &&
      Object.isFrozen(row) &&
      Object.isFrozen(row.snapshots) &&
      row.snapshots.every((item) => Object.isFrozen(item)),
  );
});

void test("缺失原件按选中必需和可选候选快照分开计数而非当作安装缺失", () => {
  const f = fixture();
  f.files.delete(filename(f.tool));
  const report = f.review([f.plain, f.patched, f.optional]);
  assert.equal(report.missingArchiveCount, 1);
  assert.equal(report.reviewedArchiveCount, 1);
  assert.equal(report.missingSelectedSnapshotCount, 2);
  assert.equal(report.missingRequiredCandidateSnapshotCount, 1);
  assert.equal(report.missingOptionalCandidateSnapshotCount, 1);
  assert.equal(report.selectedOriginalsComplete, false);
  assert.equal(
    report.originals.find((item) => item.archiveName === filename(f.tool))?.original,
    null,
  );
  assert.equal(report.packageFilesVerified, false);
});

void test("重复、猜测名称、排除平台、未知和稀疏快照全部在原件读取前拒绝", () => {
  const f = fixture();
  const sparse = [f.plain];
  sparse.length = 2;
  for (const selection of [
    null,
    [],
    sparse,
    Array.from({ length: 3001 }, () => f.plain),
    [f.plain, f.plain],
    ["tool"],
    ["tool@1.0.0"],
    ["native@1.0.0"],
    ["../secret"],
    [f.plain, undefined],
  ]) {
    assert.throws(
      () => f.review(selection),
      /快照选择范围|重复或非法快照选择|快照不在兼容候选范围/u,
    );
  }
  assert.deepEqual(f.reads, []);
});

void test("独立构建输入与锁记录或候选图漂移先于读取拒绝", () => {
  const f = fixture();
  for (const input of [
    { ...f.input, sourceCommit: "x" },
    { ...f.input, files: [] },
    { ...f.input, files: [...f.input.files, ...f.input.files] },
  ]) {
    assert.throws(
      () => reviewNativeToolPackageOriginals(input, f.proof, [f.plain], f.reader),
      /独立固定锁与构建输入/u,
    );
  }
  for (const change of [
    { installationGraphSha256: "x" },
    { status: "OTHER" },
    { expectedInstallationCandidateVerified: false },
    { actualInstallationRosterVerified: true },
  ]) {
    const proof = { ...f.proof, ...change };
    assert.throws(
      () => reviewNativeToolPackageOriginals(f.input, proof, [f.plain], f.reader),
      /独立固定锁与构建输入/u,
    );
  }
  assert.deepEqual(f.reads, []);
});

void test("非法锁身份、补丁或不规范 SRI 与跨包摘要冲突不得触发原件读取", () => {
  for (const change of [
    { name: "../tool" },
    { version: "1.0.0\n" },
    { integrity: "sha512-" + "B".repeat(86) + "==" },
    { patchHash: "bad" },
  ]) {
    const f = fixture();
    Object.assign(f.graph.nodes[0], change);
    f.reseal();
    assert.throws(() => f.review([f.plain]), /锁包身份或补丁标识|锁原件完整性格式/u);
    assert.deepEqual(f.reads, []);
  }
  const f = fixture();
  Object.assign(f.graph.nodes[2], { integrity: f.graph.nodes[0].integrity });
  f.reseal();
  assert.throws(() => f.review([f.plain, f.optional]), /相同原件摘要的包身份冲突/u);
  assert.deepEqual(f.reads, []);
});

void test("同名同版本替换原件仍拒绝且不得返回部分成功报告", () => {
  const f = fixture();
  f.files.set(filename(f.tool), archive("tool", "替换字节"));
  assert.throws(() => f.review([f.optional, f.plain]), /独立原件摘要或内容审核/u);
});

void test("空字节、非缓冲和共享缓冲不是缺失原件", () => {
  const f = fixture();
  const shared = Buffer.from(new SharedArrayBuffer(f.tool.length));
  f.tool.copy(shared);
  for (const raw of [
    null,
    Buffer.alloc(0),
    new Uint8Array(f.tool),
    shared,
    Buffer.allocUnsafe(128 * 1024 * 1024 + 1),
  ]) {
    assert.throws(
      () => reviewNativeToolPackageOriginals(f.input, f.proof, [f.plain], () => raw),
      /原件字节预算或类型/u,
    );
  }
});

void test("外部读取异常保留固定阶段而不泄漏目录和原始错误", () => {
  const f = fixture();
  assert.throws(
    () =>
      reviewNativeToolPackageOriginals(f.input, f.proof, [f.plain], () => {
        throw new Error("模拟敏感路径");
      }),
    { message: "可信采集原生工具包原件绑定失败：独立原件读取" },
  );
});

void test("真实固定目录只读所选文件、确认缺失、忽略无关原件并复验两类固定证据", () => {
  const root = mkdtempSync(join(tmpdir(), "adui-native-originals-"));
  try {
    const f = fixture();
    const l = localFixture(f, root);
    const path = join(l.directory, filename(f.tool));
    writeFileSync(path, f.tool);
    writeFileSync(join(l.directory, "unselected.txt"), "无关材料");
    const report = l.run([f.plain, f.patched, f.optional]);
    assert.equal(report.reviewedArchiveCount, 1);
    assert.equal(report.missingArchiveCount, 1);
    assert.deepEqual(l.counters, { input: 2, lock: 2, files: 1 });
    assert.equal(report.fixedInputEvidenceRechecked, true);
    assert.equal(report.expectedInstallationLockEvidenceRechecked, true);
    assert.equal(report.localOriginalDirectoryRechecked, true);
    assert.deepEqual(readFileSync(path), f.tool);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

void test("真实原件目录拒绝硬链接、目录伪装和固定目录链接替换", () => {
  const root = mkdtempSync(join(tmpdir(), "adui-native-originals-"));
  try {
    const f = fixture();
    const l = localFixture(f, root);
    const path = join(l.directory, filename(f.tool));
    const external = join(root, "outside.tgz");
    writeFileSync(external, f.tool);
    linkSync(external, path);
    assert.throws(() => l.run([f.plain]), /独立原件读取/u);
    rmSync(path);
    mkdirSync(path);
    assert.throws(() => l.run([f.plain]), /独立原件读取/u);
    rmSync(l.directory, { recursive: true });
    const outside = join(root, "outside");
    mkdirSync(outside);
    symlinkSync(outside, l.directory, "junction");
    assert.throws(() => l.run([f.plain]), /固定独立原件目录/u);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

void test("真实读取后的固定锁或构建输入变化分别拒绝签发", () => {
  for (const kind of ["lock", "input"]) {
    const root = mkdtempSync(join(tmpdir(), "adui-native-originals-"));
    try {
      const f = fixture();
      const l = localFixture(f, root);
      writeFileSync(join(l.directory, filename(f.tool)), f.tool);
      l.ports.readBounded = (path, limit) => {
        const raw = readBounded(path, limit);
        if (kind === "lock") f.proof.installationGraphSha256 = "x";
        else f.input.files[0].sha256 = "x";
        return raw;
      };
      assert.throws(() => l.run([f.plain]), /独立固定锁或构建输入变化/u);
      assert.equal(l.counters.input, 2);
      assert.equal(l.counters.lock, 2);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  }
});

void test("真实原件读取期间目录身份元数据变化拒绝而非继续取证", () => {
  const root = mkdtempSync(join(tmpdir(), "adui-native-originals-"));
  try {
    const f = fixture();
    const l = localFixture(f, root);
    writeFileSync(join(l.directory, filename(f.tool)), f.tool);
    l.ports.readBounded = (path, limit) => {
      const raw = readBounded(path, limit);
      utimesSync(l.directory, new Date(0), new Date(0));
      return raw;
    };
    assert.throws(() => l.run([f.plain]), /独立原件目录变化/u);
    assert.equal(l.counters.input, 1);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

void test("固定原件目录不存在时拒绝而不把整个目录缺失当作包缺失", () => {
  const root = mkdtempSync(join(tmpdir(), "adui-native-originals-"));
  try {
    const f = fixture();
    const l = localFixture(f, root);
    rmSync(l.directory, { recursive: true });
    assert.throws(() => l.run([f.plain]), /固定独立原件目录/u);
    assert.deepEqual(l.counters, { input: 1, lock: 1, files: 0 });
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
