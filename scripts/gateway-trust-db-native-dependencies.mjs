import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";

const root = "workspace/node_modules";
const server = "workspace/apps/server/node_modules";
const store = root + "/.pnpm/";
const namePattern = /^(?:@[a-z0-9_.-]+\/)?[a-z0-9_.-]+$/u;
const manifestLimit = 256 * 1024;

/** @typedef {ReturnType<typeof import("./gateway-trust-db-native-lock-graph.mjs").deriveNativeToolLockGraph>} LockGraph 固定锁预期图 */
/** @typedef {{kind: string, size: number, digest: string | null}} NodeIdentity 内存文件系统的有限身份 */
/** @typedef {{inspect: (path: string) => NodeIdentity | undefined, resolveDependencyPath: (path: string) => string, listDependencyChildren: (path: string) => readonly string[]}} FilesystemView 已封存内存模型的只读接口 */

/** @param {string} reason 固定脱敏拒绝原因 @returns {never} 不返回 */
function fail(reason) {
  throw new Error("可信采集原生工具实际依赖图审核失败：" + reason);
}

/** @param {string} a 左标识 @param {string} b 右标识 */
function compare(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** @param {Buffer} bytes 原始包清单 */
function sha(bytes) {
  return "sha256:" + createHash("sha256").update(bytes).digest("hex");
}

/** @param {unknown} value 外部 JSON 值 @returns {value is Record<string, unknown>} 是否为对象 */
function record(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** @param {string} name 包声明名 */
function validName(name) {
  return namePattern.test(name) && !name.split("/").some((part) => part === "." || part === "..");
}

/** @param {string} path 实际规范包目录，不解析槽位编码 */
function packageLocation(path) {
  if (!path.startsWith(store)) return undefined;
  const [slot, middle, ...parts] = path.slice(store.length).split("/");
  const name = parts.join("/");
  if (!slot || slot === "node_modules" || middle !== "node_modules" || !validName(name))
    return undefined;
  return { slotRoot: store + slot + "/node_modules", name };
}

/** @param {unknown} value 实际清单的依赖声明 */
function declarations(value) {
  /** @type {Map<string, string>} 声明名及原版本范围 */
  const result = new Map();
  if (value === undefined) return result;
  if (!record(value)) fail("实际清单依赖声明");
  for (const [name, range] of Object.entries(value)) {
    if (
      !validName(name) ||
      typeof range !== "string" ||
      !range ||
      range.length > 8192 ||
      result.size >= 1000
    )
      fail("实际清单依赖声明");
    result.set(name, range);
  }
  return result;
}

/** @param {Buffer} bytes 有界实际清单原文 */
function manifest(bytes) {
  const source = bytes.toString("utf8");
  if (!Buffer.from(source).equals(bytes)) fail("实际清单 UTF-8 编码");
  /** @type {unknown} 清单解析结果 */
  let value;
  try {
    value = JSON.parse(source);
  } catch {
    fail("实际清单 JSON 格式");
  }
  if (!record(value)) fail("实际清单 JSON 对象");
  return value;
}

/** 只验证声明名、可选性和锁定链接，不将版本范围解释为独立 semver 证明。
 * @param {Record<string, unknown>} actual 实际包清单
 * @param {LockGraph["nodes"][number]} expected 固定快照
 */
function reviewDeclarations(actual, expected) {
  const dependencies = declarations(actual.dependencies);
  const optional = declarations(actual.optionalDependencies);
  const peers = declarations(actual.peerDependencies);
  const optionalPeers = new Set();
  if (actual.peerDependenciesMeta !== undefined) {
    if (!record(actual.peerDependenciesMeta)) fail("实际 peer 可选声明");
    for (const [name, value] of Object.entries(actual.peerDependenciesMeta)) {
      if (
        !peers.has(name) ||
        !record(value) ||
        (value.optional !== undefined && typeof value.optional !== "boolean")
      )
        fail("实际 peer 可选声明");
      if (value.optional === true) optionalPeers.add(name);
    }
  }
  if (
    peers.size !== expected.peers.length ||
    expected.peers.some(
      (peer) => !peers.has(peer.name) || optionalPeers.has(peer.name) !== peer.optional,
    )
  )
    fail("实际 peer 声明与固定锁不一致");
  const edges = new Map(expected.edges.map((edge) => [edge.name, edge]));
  const names = new Set([...dependencies.keys(), ...optional.keys(), ...peers.keys()]);
  for (const name of names) {
    const edge = edges.get(name);
    const required =
      (dependencies.has(name) && !optional.has(name)) ||
      (peers.has(name) && !optionalPeers.has(name));
    if (!edge) {
      // 固定锁允许未安装的可选 peer；其他未锁定声明不猜测 pnpm 行为。
      if (required || dependencies.has(name) || optional.has(name) || !optionalPeers.has(name))
        fail("实际清单存在未锁定依赖声明");
    } else if (required && (edge.optional || edge.platformExcluded)) fail("实际必需声明被降级");
  }
  for (const edge of expected.edges) {
    if (!names.has(edge.name) || peers.has(edge.name) !== edge.peer)
      fail("实际清单缺少锁定依赖声明");
  }
  return [...optionalPeers].filter((name) => !edges.has(name));
}

/** @param {FilesystemView} model 已封存模型 @param {string} slotRoot 槽位 node_modules */
function slotNames(model, slotRoot) {
  const names = new Set();
  for (const child of model.listDependencyChildren(slotRoot)) {
    const path = slotRoot + "/" + child;
    if (child === ".bin") {
      if (model.inspect(path)?.kind !== "directory") fail("槽位辅助目录类型");
      continue;
    }
    if (child.startsWith("@")) {
      if (model.inspect(path)?.kind !== "directory") fail("槽位作用域目录类型");
      const members = model.listDependencyChildren(path);
      if (!members.length) fail("槽位额外空作用域");
      for (const member of members) {
        const name = child + "/" + member;
        if (!validName(name)) fail("槽位作用域包名称");
        names.add(name);
      }
    } else {
      if (!validName(child)) fail("槽位包名称");
      names.add(child);
    }
  }
  return names;
}

/** @param {FilesystemView} model 已封存模型 @param {string} name 未装配可选关系 */
function rejectFallback(model, name) {
  // 只核对已建模的祖先提升位置，不冒称 Node 的完整运行时解析已验证。
  for (const directory of [store + "node_modules", root, "node_modules"]) {
    const scope = name.startsWith("@") ? name.split("/")[0] : undefined;
    const scopeNode = scope ? model.inspect(directory + "/" + scope) : undefined;
    const directoryNode = model.inspect(directory);
    if (
      (directoryNode && directoryNode.kind !== "directory") ||
      (scopeNode && scopeNode.kind !== "directory") ||
      model.inspect(directory + "/" + name)
    )
      fail("缺失可选关系存在祖先回退候选");
  }
}

/** 绑定两份独立取证报告；返回与原报告摘要一致的独立图副本。
 * @param {unknown} input 固定构建输入报告
 * @param {{sourceCommit: string, lock: {path: string, blob: string, size: number, sha256: string}, graphSha256: string, graph: LockGraph, expectedLockGraphVerified: boolean}} proof 独立固定锁报告
 */
export function bindNativeToolDependencyLock(input, proof) {
  if (
    !record(input) ||
    !Array.isArray(input.files) ||
    input.sourceCommit !== proof.sourceCommit ||
    proof.expectedLockGraphVerified !== true
  )
    fail("独立锁与构建输入证据");
  const rows = input.files.filter((row) => record(row) && row.path === "pnpm-lock.yaml");
  if (
    rows.length !== 1 ||
    proof.lock.path !== "pnpm-lock.yaml" ||
    !isDeepStrictEqual(rows[0], proof.lock)
  )
    fail("独立锁原件与构建输入不一致");
  const graph = structuredClone(proof.graph);
  if (createHash("sha256").update(JSON.stringify(graph)).digest("hex") !== proof.graphSha256)
    fail("独立锁图摘要不一致");
  return graph;
}

/** 同次归档观察器：只保留规范虚拟槽位的实际 package.json，封存后沿真实链接比对。
 * @param {LockGraph} graph 已独立复验的固定锁图（离线测试使用合成图）
 */
export function createNativeToolDependencyAudit(graph) {
  if (!graph.nodes.length || graph.nodes.length > 3000 || graph.roots.length !== 3)
    fail("固定图范围");
  const expected = new Map(graph.nodes.map((node) => [node.snapshot, node]));
  if (expected.size !== graph.nodes.length) fail("固定图重复快照");
  /** @type {Map<string, Buffer>} 同次归档清单原文 */
  const retained = new Map();
  let retainedBytes = 0;
  let sealed = false;
  let failed = false;

  /** @param {{path: string, kind: string}} entry 同次内层已解析条目 @param {Buffer} bytes 条目原文 */
  function observe(entry, bytes) {
    if (sealed || failed) fail("实际依赖模型已封存或失效");
    if (!entry.path.endsWith("/package.json") || !packageLocation(entry.path.slice(0, -13))) return;
    failed = true;
    if (
      entry.kind !== "file" ||
      !Buffer.isBuffer(bytes) ||
      bytes.buffer instanceof SharedArrayBuffer ||
      !bytes.length ||
      bytes.length > manifestLimit ||
      retained.has(entry.path) ||
      retained.size >= 3000 ||
      (retainedBytes += bytes.length) > 32 * 1024 * 1024
    )
      fail("实际清单原文或预算");
    retained.set(entry.path, Buffer.from(bytes));
    failed = false;
  }

  /** @param {FilesystemView} model 同次已封存内存文件系统 */
  function finish(model) {
    if (sealed || failed) fail("实际依赖模型已封存或失效");
    failed = true;
    /** @type {Map<string, string>} 完整快照到实际包目录 */
    const assignments = new Map();
    /** @type {Map<string, string>} 实际包目录到完整快照 */
    const owners = new Map();
    /** @type {Map<string, string>} 每个实际虚拟槽位只承载一个锁快照 */
    const slotOwners = new Map();
    /** @type {string[]} 待逐包核对的完整快照 */
    const pending = [];
    /** @type {{snapshot: string, location: string, manifestSha256: string, edges: {name: string, target: string, state: string}[]}[]} 有序实测图证据 */
    const evidence = [];
    let matchedEdges = 0;
    let absentOptionalEdges = 0;
    let excludedEdges = 0;
    let absentOptionalPeers = 0;
    let edgeBudget = 0;

    /** @param {string} entry 真实链接入口 @param {string} snapshot 完整锁快照 */
    function bind(entry, snapshot) {
      const node = expected.get(snapshot);
      if (!node || !model.inspect(entry)) fail("锁定依赖入口缺失");
      const location = model.resolveDependencyPath(entry);
      const parsed = packageLocation(location);
      if (!parsed || parsed.name !== node.name || model.inspect(location)?.kind !== "directory")
        fail("锁定依赖实际包位置");
      if (model.inspect(entry)?.kind !== "symlink") fail("锁定依赖入口不是符号链接");
      const prior = assignments.get(snapshot);
      const owner = owners.get(location);
      const slotOwner = slotOwners.get(parsed.slotRoot);
      if (
        (prior !== undefined && prior !== location) ||
        (owner !== undefined && owner !== snapshot) ||
        (slotOwner !== undefined && slotOwner !== snapshot)
      )
        fail("快照与实际槽位身份冲突");
      if (prior === undefined) {
        assignments.set(snapshot, location);
        owners.set(location, snapshot);
        slotOwners.set(parsed.slotRoot, snapshot);
        pending.push(snapshot);
      }
    }

    for (const entry of graph.roots) {
      if (!validName(entry.name)) fail("固定根依赖名称");
      bind(server + "/" + entry.name, entry.snapshot);
    }
    for (let i = 0; i < pending.length; i++) {
      const snapshot = pending[i];
      const node = expected.get(snapshot);
      const location = assignments.get(snapshot);
      if (!node || !location) fail("实际快照状态");
      const parsed = packageLocation(location);
      if (!parsed) fail("实际槽位状态");
      const { slotRoot } = parsed;
      if (model.inspect(location + "/node_modules")) fail("实际包内嵌依赖目录未审核");
      const path = location + "/package.json";
      const bytes = retained.get(path);
      const identity = model.inspect(path);
      if (
        !bytes ||
        identity?.kind !== "file" ||
        identity.size !== bytes.length ||
        identity.digest !== sha(bytes)
      )
        fail("实际清单原文与最终身份");
      const actual = manifest(bytes);
      if (actual.name !== node.name || actual.version !== node.version)
        fail("实际包名称或版本不匹配");
      const missingPeers = reviewDeclarations(actual, node);
      const allowed = new Set([node.name]);
      /** @type {{name: string, target: string, state: string}[]} 实际边及缺失状态 */
      const edges = [];
      for (const edge of node.edges) {
        if (++edgeBudget > 20_000 || !validName(edge.name)) fail("实际依赖边预算或名称");
        const entry = slotRoot + "/" + edge.name;
        const present = model.inspect(entry) !== undefined;
        let state = "已匹配";
        if (edge.platformExcluded) {
          if (present) fail("平台排除依赖实际存在");
          rejectFallback(model, edge.name);
          excludedEdges++;
          state = "平台排除";
        } else if (!present) {
          if (!edge.optional) fail("必需依赖链接缺失");
          rejectFallback(model, edge.name);
          absentOptionalEdges++;
          state = "可选未装配";
        } else {
          bind(entry, edge.target);
          allowed.add(edge.name);
          matchedEdges++;
        }
        edges.push({ name: edge.name, target: edge.target, state });
      }
      for (const name of missingPeers) {
        if (model.inspect(slotRoot + "/" + name)) fail("未锁定可选 peer 实际存在");
        rejectFallback(model, name);
        absentOptionalPeers++;
      }
      const actualNames = slotNames(model, slotRoot);
      if (actualNames.size !== allowed.size || [...actualNames].some((name) => !allowed.has(name)))
        fail("实际槽位存在额外或缺失包入口");
      evidence.push({
        snapshot,
        location,
        manifestSha256: sha(bytes),
        edges: edges.sort((a, b) => compare(a.name, b.name)),
      });
    }
    if (graph.nodes.some((node) => node.required && !assignments.has(node.snapshot)))
      fail("必需快照未完整匹配");
    evidence.sort((a, b) => compare(a.snapshot, b.snapshot));
    const actualToolGraphSha256 = createHash("sha256")
      .update(JSON.stringify(evidence))
      .digest("hex");
    const unrelatedManifestCount = retained.size - assignments.size;
    retained.clear();
    sealed = true;
    failed = false;
    return Object.freeze({
      actualToolGraphMatched: true,
      actualToolGraphSha256,
      matchedSnapshotCount: assignments.size,
      matchedRequiredSnapshotCount: graph.nodes.filter((node) => node.required).length,
      matchedDependencyEdgeCount: matchedEdges,
      absentOptionalEdgeCount: absentOptionalEdges,
      platformExcludedEdgeCount: excludedEdges,
      absentOptionalPeerCount: absentOptionalPeers,
      unrelatedManifestCount,
      actualDependencyGraphVerified: false,
      dependencyClosureVerified: false,
      packageFilesVerified: false,
    });
  }

  return Object.freeze({ observe, finish });
}
