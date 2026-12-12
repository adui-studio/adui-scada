import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import {
  createNativeToolInstallationRoster,
  bindNativeToolInstallationLock,
} from "./gateway-trust-db-native-installation-roster.mjs";

const root = "workspace/node_modules";
const server = "workspace/apps/server/node_modules";
const store = root + "/.pnpm";
const tool = store + "/opaque-a/node_modules/tool";
const helper = store + "/opaque-b/node_modules/@scope/helper";
const unused = store + "/opaque-c/node_modules/unused";
const link = store + "/opaque-a/node_modules/alias";

/** @param {Buffer|string} raw 待哈希字节 */
function sha(raw) {
  return createHash("sha256").update(raw).digest("hex");
}

/** @typedef {Parameters<typeof createNativeToolInstallationRoster>[0]} InstallationGraph 候选图 */
/** @param {string} name 包名称 @param {string} snapshot 快照 @param {boolean} required 候选必需性 @returns {InstallationGraph["nodes"][number]} 候选节点 */
function node(name, snapshot, required) {
  return {
    name,
    snapshot,
    version: "1.0.0",
    required,
    integrity: "sha512-" + "A".repeat(86) + "==",
    patchHash: null,
    markedOptional: false,
    platforms: {},
    peers: [],
    transitivePeers: [],
    edges: [],
  };
}

function fixture() {
  /** @type {InstallationGraph} 合成五导入器候选图 */
  const graph = {
    scope: "FIVE_IMPORTER_CANDIDATE",
    targetPlatform: { os: "linux", cpu: "x64", libc: "glibc" },
    importers: [".", "apps/server", "packages/core", "packages/tooling", "packages/tsconfig"],
    nodes: [
      node("tool", "tool@1.0.0", true),
      node("@scope/helper", "@scope/helper@1.0.0", true),
      node("unused", "unused@1.0.0(peer@1.0.0)", true),
      node("unused", "unused@1.0.0(peer@2.0.0)", false),
    ],
    rootReferences: [
      {
        importer: "apps/server",
        name: "tool",
        snapshot: "tool@1.0.0",
        group: "dependencies",
        ref: "1.0.0",
        optional: false,
        platformExcluded: false,
      },
      {
        importer: ".",
        name: "unused",
        snapshot: "unused@1.0.0(peer@1.0.0)",
        group: "devDependencies",
        ref: "1.0.0(peer@1.0.0)",
        optional: false,
        platformExcluded: false,
      },
    ],
    workspaceLinks: [
      {
        importer: ".",
        name: "@adui/tooling",
        group: "devDependencies",
        ref: "link:packages/tooling",
      },
    ],
    excludedSnapshots: [],
    counts: {
      reachableSnapshots: 4,
      requiredSnapshots: 3,
      optionalOnlySnapshots: 1,
      compatibleEdges: 1,
      compatiblePeerEdges: 0,
      compatibleOptionalEdges: 0,
      platformExcludedSnapshots: 0,
      platformExcludedEdges: 0,
      workspaceLinks: 1,
      directExternalReferences: 2,
      distinctDirectSnapshots: 2,
      platformExcludedDirectReferences: 0,
    },
  };
  graph.nodes[0].edges.push({
    name: "alias",
    target: "@scope/helper@1.0.0",
    optional: false,
    peer: false,
    platformExcluded: false,
  });
  /** @type {Map<string, {kind: string, size: number, digest: string|null}>} 最终节点 */
  const nodes = new Map();
  /** @type {Map<string, Buffer>} 同次原文 */
  const originals = new Map();
  /** @type {Map<string, string>} 模拟已解析链接 */
  const links = new Map();
  /** @param {string} path 夹具路径 */
  function directory(path) {
    if (path.includes("/")) directory(path.slice(0, path.lastIndexOf("/")));
    if (!nodes.has(path)) nodes.set(path, { kind: "directory", size: 0, digest: null });
  }
  /** @param {string} path 路径 @param {string} name 包名 @param {string} [version] 版本 */
  function manifest(path, name, version = "1.0.0") {
    directory(path);
    const raw = Buffer.from(JSON.stringify({ name, version }));
    originals.set(path + "/package.json", raw);
    nodes.set(path + "/package.json", {
      kind: "file",
      size: raw.length,
      digest: "sha256:" + sha(raw),
    });
  }
  /** @param {string} path 路径 @param {string} target 最终目标 */
  function symlink(path, target) {
    directory(path.slice(0, path.lastIndexOf("/")));
    nodes.set(path, { kind: "symlink", size: 0, digest: null });
    links.set(path, target);
  }
  directory(server);
  manifest(tool, "tool");
  manifest(helper, "@scope/helper");
  manifest(unused, "unused");
  symlink(server + "/tool", tool);
  symlink(link, helper);
  const model = {
    inspect: (/** @type {string} */ path) => nodes.get(path),
    listDependencyChildren: (/** @type {string} */ path) =>
      [...nodes.keys()]
        .filter(
          (entry) => entry.startsWith(path + "/") && !entry.slice(path.length + 1).includes("/"),
        )
        .map((entry) => entry.slice(path.length + 1))
        .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)),
    resolveDependencyPath: (/** @type {string} */ path) => links.get(path) ?? path,
  };
  function observer() {
    const audit = createNativeToolInstallationRoster(graph);
    for (const [path, raw] of originals) audit.observe({ path, kind: "file" }, raw);
    return audit;
  }
  return {
    graph,
    nodes,
    originals,
    links,
    directory,
    manifest,
    symlink,
    model,
    observer,
    run: () => observer().finish(model),
  };
}

void test("按实际入口绑定别名并区分未绑定候选与必需缺口", () => {
  const f = fixture();
  const result = f.run();
  assert.equal(result.actualSlotCount, 3);
  assert.equal(result.boundSnapshotCount, 2);
  assert.equal(result.matchedEdgeCount, 1);
  assert.equal(result.unboundCandidateSlotCount, 1);
  assert.equal(result.ambiguousUnboundSlotCount, 1);
  assert.equal(result.unmatchedRequiredSnapshotCount, 1);
  assert.equal(result.unmatchedOptionalSnapshotCount, 1);
  assert.equal(result.missingRootReferenceCount, 1);
  assert.equal(result.actualInstallationRosterVerified, false);
  assert.equal(result.dependencyClosureVerified, false);
  assert.equal(result.packageFilesVerified, false);
  assert.equal(result.databaseAdmissionPassed, false);
  assert.equal(result.productionAdmitted, false);
  assert.deepEqual(f.run(), result);
  f.symlink(root + "/unused", unused);
  const bound = f.run();
  assert.equal(bound.boundSnapshotCount, 3);
  assert.equal(bound.unmatchedRequiredSnapshotCount, 0);
  assert.notEqual(bound.installationRosterSha256, result.installationRosterSha256);
});

void test("拒绝空槽位、普通目录伪装及槽位额外条目", () => {
  const empty = fixture();
  empty.directory(store + "/empty/node_modules");
  assert.throws(empty.run, /唯一普通包目录/u);
  const extra = fixture();
  extra.directory(store + "/opaque-a/extra");
  assert.throws(extra.run, /槽位目录布局/u);
  const fake = fixture();
  fake.directory(store + "/opaque-a/node_modules/fake");
  assert.throws(fake.run, /唯一普通包目录/u);
});

void test("拒绝清单缺失、最终字节变化和范围外版本", () => {
  const missing = fixture();
  missing.originals.delete(helper + "/package.json");
  assert.throws(missing.run, /包清单缺失/u);
  const changed = fixture();
  changed.nodes.set(helper + "/package.json", { kind: "file", size: 1, digest: null });
  assert.throws(changed.run, /最终身份变化/u);
  const version = fixture();
  version.manifest(helper, "@scope/helper", "2.0.0");
  assert.throws(version.run, /平台兼容候选范围/u);
});

void test("拒绝额外直接入口及伪装工作区入口", () => {
  const extra = fixture();
  extra.symlink(server + "/other", tool);
  assert.throws(extra.run, /未批准直接入口/u);
  const workspace = fixture();
  workspace.symlink(root + "/@adui/tooling", tool);
  assert.throws(workspace.run, /未批准实际工作区入口/u);
});

void test("拒绝缺失必需入口及错误边绑定", () => {
  const missing = fixture();
  missing.nodes.delete(server + "/tool");
  assert.throws(missing.run, /Server 必需直接入口缺失/u);
  const wrong = fixture();
  wrong.symlink(link, unused);
  assert.throws(wrong.run, /绑定冲突/u);
  const edge = fixture();
  edge.nodes.delete(link);
  assert.throws(edge.run, /必需或平台排除依赖边/u);
});

void test("拒绝绑定槽位额外链接及可选回退入口", () => {
  const extra = fixture();
  extra.symlink(store + "/opaque-a/node_modules/other", unused);
  assert.throws(extra.run, /额外依赖入口/u);
  const fallback = fixture();
  fallback.graph.nodes[0].edges[0].optional = true;
  fallback.nodes.delete(link);
  fallback.symlink(store + "/node_modules/alias", helper);
  assert.throws(fallback.run, /回退入口/u);
});

void test("提升入口只核对实际目标不推断快照，辅助内容未核验", () => {
  const f = fixture();
  f.symlink(store + "/node_modules/unused", unused);
  f.directory(root + "/.bin");
  const result = f.run();
  assert.equal(result.promotedLinkCount, 1);
  assert.equal(result.unboundCandidateSlotCount, 1);
  assert.equal(result.auxiliaryContentsVerified, false);
  f.links.set(store + "/node_modules/unused", root + "/missing");
  assert.throws(f.run, /入口目标未归属/u);
});

void test("观察器拒绝重复原文及成功失败后的重复使用", () => {
  const f = fixture();
  const audit = f.observer();
  const path = tool + "/package.json";
  const raw = f.originals.get(path);
  assert.ok(raw);
  assert.throws(() => audit.observe({ path, kind: "file" }, raw), /原文预算或类型/u);
  assert.throws(() => audit.finish(f.model), /封存或失效/u);
  const success = f.observer();
  success.finish(f.model);
  assert.throws(() => success.finish(f.model), /封存或失效/u);
});

void test("候选锁报告独立绑定，拒绝图漂移及重复材料", () => {
  const { graph } = fixture();
  const lock = { path: "pnpm-lock.yaml", blob: "a".repeat(40), sha256: "b".repeat(64), size: 10 };
  const proof = {
    status: "GATEWAY_TRUST_NATIVE_TOOL_EXPECTED_INSTALLATION_CANDIDATE_REVIEWED",
    sourceCommit: "c".repeat(40),
    lock,
    installationGraph: graph,
    installationGraphSha256: sha(JSON.stringify(graph)),
    expectedInstallationCandidateVerified: true,
    expectedLockGraphVerified: false,
    actualInstallationRosterVerified: false,
  };
  const input = { sourceCommit: proof.sourceCommit, files: [lock] };
  assert.deepEqual(bindNativeToolInstallationLock(input, proof), graph);
  assert.throws(
    () => bindNativeToolInstallationLock({ ...input, files: [lock, lock] }, proof),
    /原件与构建输入/u,
  );
  assert.throws(
    () =>
      bindNativeToolInstallationLock(input, { ...proof, installationGraphSha256: "0".repeat(64) }),
    /候选图摘要/u,
  );
  assert.throws(
    () => bindNativeToolInstallationLock(input, { ...proof, expectedLockGraphVerified: true }),
    /报告类型/u,
  );
});
