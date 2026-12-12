import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { posix } from "node:path";
import { createNativeToolFilesystemModel } from "./gateway-trust-db-native-filesystem.mjs";
import { deriveNativeToolLockGraph } from "./gateway-trust-db-native-lock-graph.mjs";
import {
  bindNativeToolDependencyLock,
  createNativeToolDependencyAudit,
} from "./gateway-trust-db-native-dependencies.mjs";

const integrity = "sha512-" + "A".repeat(86) + "==";
const patch = "a".repeat(64);
const patched = "helper@1.0.0(patch_hash=" + patch + ")";
const fixture = `---
lockfileVersion: '9.0'
importers:
  .:
    packageManagerDependencies:
      pnpm:
        specifier: 12.23.0
        version: 12.23.0
packages:
  boot-only@1.0.0:
    resolution: {integrity: ${integrity}}
snapshots:
  boot-only@1.0.0: {}
---
lockfileVersion: '9.0'
patchedDependencies:
  helper@1.0.0: ${patch}
importers:
  apps/server:
    dependencies:
      '@adui/scada-core':
        specifier: workspace:*
        version: link:../../packages/core
      '@prisma/orm-postgres':
        specifier: 'catalog:'
        version: 8.0.0-rc.25
      pg:
        specifier: 'catalog:'
        version: 8.23.1
    devDependencies:
      '@adui/tsconfig':
        specifier: workspace:*
        version: link:../../packages/tsconfig
      prisma:
        specifier: 'catalog:'
        version: 8.0.0-rc.35
packages:
  prisma@8.0.0-rc.35:
    resolution: {integrity: ${integrity}}
  '@prisma/orm-postgres@8.0.0-rc.25':
    resolution: {integrity: ${integrity}}
  pg@8.23.1:
    resolution: {integrity: ${integrity}}
  helper@1.0.0:
    resolution: {integrity: ${integrity}}
  peer@1.0.0:
    resolution: {integrity: ${integrity}}
    peerDependencies:
      pg: '*'
      optional-peer: '*'
    peerDependenciesMeta:
      optional-peer:
        optional: true
  optional@1.0.0:
    resolution: {integrity: ${integrity}}
    os: [linux]
    cpu: [x64]
    libc: [glibc]
  foreign@1.0.0:
    resolution: {integrity: ${integrity}}
    os: [win32]
snapshots:
  prisma@8.0.0-rc.35:
    dependencies:
      alias: '${patched}'
      peer: 1.0.0(pg@8.23.1)
    optionalDependencies:
      foreign: 1.0.0
      optional: 1.0.0
  '@prisma/orm-postgres@8.0.0-rc.25':
    dependencies:
      peer: 1.0.0(pg@8.23.1)(optional-peer@1.0.0)
  pg@8.23.1: {}
  '${patched}':
    dependencies:
      pg: 8.23.1
  peer@1.0.0(pg@8.23.1):
    dependencies:
      pg: 8.23.1
    transitivePeerDependencies:
      - optional-peer
  peer@1.0.0(pg@8.23.1)(optional-peer@1.0.0):
    dependencies:
      pg: 8.23.1
  optional@1.0.0:
    dependencies:
      prisma: 8.0.0-rc.35
    optional: true
  foreign@1.0.0: {}
`;

const root = "workspace/node_modules";
const store = root + "/.pnpm/";
const server = "workspace/apps/server/node_modules";

/** @typedef {{kind: string, size: number, digest: string | null, target?: string}} TestNode 合成已封存节点 */

/** 用真实锁解析器生成预期图；已封存文件系统端口为精确合成夹具。
 * @param {{omitOptional?: boolean}} [options] 合成安装选择
 */
function setup(options = {}) {
  const graph = deriveNativeToolLockGraph(fixture);
  /** @type {Map<string, TestNode>} 最终可见节点 */
  const nodes = new Map();
  /** @type {Map<string, Buffer>} 同次清单观察原文 */
  const originals = new Map();
  const locations = new Map(
    graph.nodes.map((node, i) => [
      node.snapshot,
      store + "slot-" + i + "/node_modules/" + node.name,
    ]),
  );
  /** @param {string} path 规范夹具目录 */
  function directory(path) {
    if (!path || nodes.has(path)) return;
    directory(path.slice(0, Math.max(0, path.lastIndexOf("/"))));
    nodes.set(path, { kind: "directory", size: 0, digest: null });
  }
  /** @param {string} path 规范清单路径 @param {unknown} data 实际 JSON 对象 */
  function file(path, data) {
    directory(path.slice(0, Math.max(0, path.lastIndexOf("/"))));
    const bytes = Buffer.from(JSON.stringify(data));
    originals.set(path, bytes);
    nodes.set(path, {
      kind: "file",
      size: bytes.length,
      digest: "sha256:" + createHash("sha256").update(bytes).digest("hex"),
    });
  }
  /** @param {string} path 实际入口 @param {string} target 最终目标 */
  function link(path, target) {
    directory(path.slice(0, Math.max(0, path.lastIndexOf("/"))));
    nodes.set(path, { kind: "symlink", size: 0, digest: null, target });
  }
  /** @param {string} snapshot 完整快照 */
  function location(snapshot) {
    const path = locations.get(snapshot);
    assert.ok(path);
    return path;
  }
  /** @param {string} snapshot 完整快照 */
  function slot(snapshot) {
    const node = graph.nodes.find((entry) => entry.snapshot === snapshot);
    assert.ok(node);
    return location(snapshot).slice(0, -node.name.length - 1);
  }
  for (const node of graph.nodes) {
    if (options.omitOptional && !node.required) continue;
    const path = location(node.snapshot);
    /** @type {Record<string, string>} 普通声明 */
    const dependencies = {};
    /** @type {Record<string, string>} 可选声明 */
    const optionalDependencies = {};
    const peerDependencies = Object.fromEntries(node.peers.map((peer) => [peer.name, "*"]));
    const peerDependenciesMeta = Object.fromEntries(
      node.peers.filter((peer) => peer.optional).map((peer) => [peer.name, { optional: true }]),
    );
    for (const edge of node.edges) {
      if (!edge.peer) (edge.optional ? optionalDependencies : dependencies)[edge.name] = "*";
      if (edge.platformExcluded || (options.omitOptional && edge.optional)) continue;
      link(slot(node.snapshot) + "/" + edge.name, location(edge.target));
    }
    file(path + "/package.json", {
      name: node.name,
      version: node.version,
      dependencies,
      optionalDependencies,
      peerDependencies,
      peerDependenciesMeta,
    });
  }
  for (const entry of graph.roots) link(server + "/" + entry.name, location(entry.snapshot));
  const model = {
    /** @param {string} path 精确查询 */
    inspect: (path) => nodes.get(path),
    /** @param {string} path 夹具已解析入口 */
    resolveDependencyPath: (path) => {
      const node = nodes.get(path);
      assert.ok(node);
      return node.kind === "symlink" ? (node.target ?? "") : path;
    },
    /** @param {string} path 已封存普通目录 */
    listDependencyChildren: (path) => {
      assert.equal(nodes.get(path)?.kind, "directory");
      return [...nodes.keys()]
        .filter((key) => key.startsWith(path + "/") && !key.slice(path.length + 1).includes("/"))
        .map((key) => key.slice(path.length + 1));
    },
  };
  function audit() {
    const observer = createNativeToolDependencyAudit(graph);
    for (const [path, bytes] of originals) observer.observe({ path, kind: "file" }, bytes);
    return observer;
  }
  return {
    graph,
    nodes,
    originals,
    file,
    directory,
    link,
    location,
    slot,
    model,
    audit,
    run: () => audit().finish(model),
  };
}

const prisma = "prisma@8.0.0-rc.35";
const provider = "@prisma/orm-postgres@8.0.0-rc.25";
const pg = "pg@8.23.1";
const firstPeer = "peer@1.0.0(pg@8.23.1)";

void test("实际三工具图匹配别名、循环、不同 peer 槽位和补丁上下文", () => {
  const f = setup();
  const report = f.run();
  assert.equal(report.actualToolGraphMatched, true);
  assert.equal(report.matchedSnapshotCount, 7);
  assert.equal(report.matchedRequiredSnapshotCount, 6);
  assert.equal(report.matchedDependencyEdgeCount, 8);
  assert.equal(report.platformExcludedEdgeCount, 1);
  assert.equal(report.absentOptionalPeerCount, 2);
  assert.equal(report.unrelatedManifestCount, 0);
  assert.equal(report.actualDependencyGraphVerified, false);
  assert.equal(report.dependencyClosureVerified, false);
  assert.equal(report.packageFilesVerified, false);
  assert.deepEqual(f.run(), report);
});

void test("兼容可选包缺失可以明确记录但不签发完整依赖闭包", () => {
  const f = setup({ omitOptional: true });
  const result = f.run();
  assert.equal(result.matchedSnapshotCount, 6);
  assert.equal(result.matchedDependencyEdgeCount, 6);
  assert.equal(result.absentOptionalEdgeCount, 1);
  assert.equal(result.dependencyClosureVerified, false);
});

void test("必需边缺失即使根目录存在同名包仍拒绝", () => {
  const f = setup();
  f.nodes.delete(f.slot(prisma) + "/peer");
  f.link(root + "/peer", f.location(firstPeer));
  assert.throws(f.run, /必需依赖链接缺失/u);
});

void test("可选缺失的根目录或提升目录回退必须拒绝", () => {
  for (const directory of [root, store + "node_modules"]) {
    const f = setup({ omitOptional: true });
    f.file(store + "elsewhere/node_modules/optional/package.json", {
      name: "optional",
      version: "1.0.0",
    });
    f.link(directory + "/optional", store + "elsewhere/node_modules/optional");
    assert.throws(f.run, /祖先回退候选/u);
  }
});

void test("平台排除的依赖不能装入访问槽位", () => {
  const f = setup();
  f.file(store + "foreign-slot/node_modules/foreign/package.json", {
    name: "foreign",
    version: "1.0.0",
  });
  f.link(f.slot(prisma) + "/foreign", store + "foreign-slot/node_modules/foreign");
  assert.throws(f.run, /平台排除依赖实际存在/u);
});

void test("同名同版本的两个 peer 快照不得共用实际槽位", () => {
  const f = setup();
  f.link(f.slot(provider) + "/peer", f.location(firstPeer));
  assert.throws(f.run, /槽位身份冲突/u);
});

void test("同一锁快照不能在另一实际槽位被替代", () => {
  const f = setup();
  f.file(store + "duplicate/node_modules/pg/package.json", { name: "pg", version: "8.23.1" });
  f.link(f.slot(firstPeer) + "/pg", store + "duplicate/node_modules/pg");
  assert.throws(f.run, /槽位身份冲突/u);
});

void test("错误包名称、版本及别名目标拒绝", () => {
  const f = setup();
  f.file(f.location(pg) + "/package.json", { name: "pg", version: "8.23.0" });
  assert.throws(f.run, /名称或版本不匹配/u);
  const other = setup();
  other.link(other.slot(prisma) + "/alias", other.location(pg));
  assert.throws(other.run, /实际包位置/u);
});

void test("实际必需依赖、peer 声明及未锁定可选声明不能被替换", () => {
  const f = setup();
  f.file(f.location(firstPeer) + "/package.json", {
    name: "peer",
    version: "1.0.0",
    peerDependencies: { pg: "*" },
  });
  assert.throws(f.run, /peer 声明/u);
  const other = setup({ omitOptional: true });
  other.file(other.location(prisma) + "/package.json", {
    name: "prisma",
    version: "8.0.0-rc.35",
    dependencies: { alias: "*", peer: "*", optional: "*" },
    optionalDependencies: { foreign: "*" },
  });
  assert.throws(other.run, /必需声明被降级/u);
  const extra = setup();
  extra.file(extra.location(pg) + "/package.json", {
    name: "pg",
    version: "8.23.1",
    optionalDependencies: { surprise: "*" },
  });
  assert.throws(extra.run, /未锁定依赖声明/u);
});

void test("访问槽位额外链接和包内嵌依赖拒绝，未遍历包单独计数", () => {
  const f = setup();
  f.file(store + "unrelated/node_modules/unrelated/package.json", {
    name: "unrelated",
    version: "1.0.0",
  });
  assert.equal(f.run().unrelatedManifestCount, 1);
  f.link(f.slot(prisma) + "/surprise", store + "unrelated/node_modules/unrelated");
  assert.throws(f.run, /槽位存在额外/u);
  const nested = setup();
  nested.directory(nested.location(pg) + "/node_modules");
  assert.throws(nested.run, /内嵌依赖目录/u);
});

void test("实际清单观察拒绝硬链接、重复原文、超限及最终身份变化", () => {
  const f = setup();
  const path = f.location(pg) + "/package.json";
  const bytes = f.originals.get(path);
  assert.ok(bytes);
  assert.throws(
    () => createNativeToolDependencyAudit(f.graph).observe({ path, kind: "hardlink" }, bytes),
    /原文或预算/u,
  );
  assert.throws(() => f.audit().observe({ path, kind: "file" }, bytes), /原文或预算/u);
  assert.throws(
    () =>
      createNativeToolDependencyAudit(f.graph).observe(
        { path, kind: "file" },
        Buffer.alloc(256 * 1024 + 1),
      ),
    /原文或预算/u,
  );
  const node = f.nodes.get(path);
  assert.ok(node);
  node.digest = "sha256:" + "0".repeat(64);
  assert.throws(f.run, /原文与最终身份/u);
});

void test("已封存或失败的审核器不能复用签发报告", () => {
  const f = setup();
  const observer = f.audit();
  observer.finish(f.model);
  assert.throws(() => observer.finish(f.model), /封存或失效/u);
  assert.throws(
    () =>
      observer.observe({ path: f.location(pg) + "/package.json", kind: "file" }, Buffer.from("{}")),
    /封存或失效/u,
  );
  const broken = f.audit();
  f.nodes.delete(f.slot(prisma) + "/peer");
  assert.throws(() => broken.finish(f.model), /必需依赖链接缺失/u);
  assert.throws(() => broken.finish(f.model), /封存或失效/u);
});

/** 生成实际 USTAR 字节而非模拟链接解析，路径均来自受控短路径夹具。
 * @param {ReturnType<typeof setup>} fixture 受控图夹具
 */
function tar(fixture) {
  /** @type {Buffer[]} 原始 TAR 分块 */
  const chunks = [];
  for (const [path, node] of fixture.nodes) {
    const header = Buffer.alloc(512);
    assert.ok(Buffer.byteLength(path) < 100);
    header.write(path, 0, "utf8");
    const bytes = node.kind === "file" ? fixture.originals.get(path) : Buffer.alloc(0);
    assert.ok(bytes);
    /** @param {number} value 八进制数值 @param {number} offset 起始位置 @param {number} length 字段长度 */
    function octal(value, offset, length) {
      header.write(value.toString(8).padStart(length - 1, "0") + "\0", offset, "ascii");
    }
    octal(node.kind === "directory" ? 0o755 : node.kind === "symlink" ? 0o777 : 0o644, 100, 8);
    octal(0, 108, 8);
    octal(0, 116, 8);
    octal(bytes.length, 124, 12);
    octal(0, 136, 12);
    header.fill(32, 148, 156);
    header[156] = node.kind === "directory" ? 53 : node.kind === "symlink" ? 50 : 48;
    if (node.kind === "symlink") {
      assert.ok(node.target);
      const target = posix.relative(posix.dirname(path), node.target);
      assert.ok(Buffer.byteLength(target) < 100);
      header.write(target, 157, "utf8");
    }
    header.write("ustar\0", 257, "ascii");
    header.write("00", 263, "ascii");
    const checksum = header.reduce((total, byte) => total + byte, 0);
    header.write(checksum.toString(8).padStart(6, "0") + "\0 ", 148, "ascii");
    chunks.push(header, bytes, Buffer.alloc((512 - (bytes.length % 512)) % 512));
  }
  return Buffer.concat([...chunks, Buffer.alloc(1024)]);
}

void test("真实 USTAR 封存目录接口及相对符号链接完成同次三工具图比对", () => {
  const f = setup();
  const model = createNativeToolFilesystemModel();
  const observer = createNativeToolDependencyAudit(f.graph);
  model.apply(tar(f), observer.observe);
  assert.throws(() => model.listDependencyChildren(f.slot(prisma)), /目录未封存/u);
  const proof = model.finish();
  assert.equal(proof.dependencyLinkTargetsVerified, true);
  const names = model.listDependencyChildren(f.slot(prisma));
  assert.ok(Object.isFrozen(names));
  assert.deepEqual(names, ["alias", "optional", "peer", "prisma"]);
  assert.deepEqual(observer.finish(model), f.run());
  assert.throws(() => model.listDependencyChildren("usr"), /目录未封存或不存在/u);
  assert.throws(() => model.listDependencyChildren(server + "/prisma"), /目录未封存或不存在/u);
});

void test("真实内层模型拒绝悬空 workspace 链接并拒绝访问槽位多余入口", () => {
  const f = setup();
  f.link(server + "/@adui/scada-core", "workspace/packages/core");
  const model = createNativeToolFilesystemModel();
  const observer = createNativeToolDependencyAudit(f.graph);
  model.apply(tar(f), observer.observe);
  assert.throws(() => model.finish(), /依赖链接越出批准区域/u);
  const extra = setup();
  extra.link(extra.slot(prisma) + "/surprise", extra.location(pg));
  const sealed = createNativeToolFilesystemModel();
  const audit = createNativeToolDependencyAudit(extra.graph);
  sealed.apply(tar(extra), audit.observe);
  sealed.finish();
  assert.throws(() => audit.finish(sealed), /槽位存在额外/u);
});

void test("独立锁记录和图摘要绑定，不接受输入重复记录或图变化", () => {
  const graph = deriveNativeToolLockGraph(fixture);
  const lock = {
    path: "pnpm-lock.yaml",
    blob: "a".repeat(40),
    size: 335065,
    sha256: "b".repeat(64),
  };
  const proof = {
    sourceCommit: "固定提交",
    lock,
    graph,
    graphSha256: createHash("sha256").update(JSON.stringify(graph)).digest("hex"),
    expectedLockGraphVerified: true,
  };
  const input = { sourceCommit: proof.sourceCommit, files: [{ ...lock }] };
  const bound = bindNativeToolDependencyLock(input, proof);
  assert.deepEqual(bound, graph);
  assert.notEqual(bound, graph);
  assert.throws(
    () => bindNativeToolDependencyLock({ ...input, files: [lock, lock] }, proof),
    /锁原件与构建输入不一致/u,
  );
  assert.throws(
    () =>
      bindNativeToolDependencyLock(
        { ...input, files: [{ ...lock, sha256: "0".repeat(64) }] },
        proof,
      ),
    /锁原件与构建输入不一致/u,
  );
  assert.throws(
    () => bindNativeToolDependencyLock(input, { ...proof, expectedLockGraphVerified: false }),
    /独立锁与构建输入证据/u,
  );
  assert.throws(
    () => bindNativeToolDependencyLock(input, { ...proof, graphSha256: "0".repeat(64) }),
    /独立锁图摘要不一致/u,
  );
});

void test("锁定依赖不能用同槽位普通目录替代真实链接", () => {
  const f = setup();
  const path = f.slot(patched) + "/pg";
  f.nodes.delete(path);
  f.file(path + "/package.json", { name: "pg", version: "8.23.1" });
  assert.throws(f.run, /入口不是符号链接/u);
});
