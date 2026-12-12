import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { reviewNativeToolPackageFiles } from "./gateway-trust-db-native-package-files.mjs";
import { projectNativeToolLicenseDeclaration } from "./gateway-trust-db-native-sbom.mjs";

const root = "workspace/node_modules";
const server = "workspace/apps/server/node_modules";
const store = root + "/.pnpm";
const promoted = store + "/node_modules";
const namePattern = /^(?:@[a-z0-9_.-]+\/)?[a-z0-9_.-]+$/u;

/** @typedef {ReturnType<typeof import("./gateway-trust-db-native-lock-graph.mjs").deriveNativeToolInstallationGraph>} InstallationGraph 五导入器候选图 */
/** @typedef {{status: string, sourceCommit: string, lock: {path: string, blob: string, size: number, sha256: string}, installationGraph: InstallationGraph, installationGraphSha256: string, expectedInstallationCandidateVerified: boolean, expectedLockGraphVerified: boolean, actualInstallationRosterVerified: boolean}} InstallationProof 独立固定锁证据 */
/** @typedef {{kind: string, size: number, digest: string | null, mode?: number | null}} NodeIdentity 最终文件身份 */
/** @typedef {{inspect: (path: string) => NodeIdentity | undefined, listDependencyChildren: (path: string) => readonly string[], resolveDependencyPath: (path: string) => string}} FilesystemView 已封存模型 */
/** @typedef {{location: string, name: string, version: string, digest: string, candidates: string[], links: Map<string, string>, licenseDeclaration?: ReturnType<typeof projectNativeToolLicenseDeclaration>}} Slot 实际槽位记录 */

/** @param {string} reason 固定脱敏原因 @returns {never} 不返回 */
function fail(reason) {
  throw new Error("可信采集原生工具安装名册审核失败：" + reason);
}

/** @param {unknown} value 待核对对象 @returns {value is Record<string, unknown>} 对象身份 */
function record(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** @param {string} name 包名称 */
function validName(name) {
  return namePattern.test(name) && !name.split("/").some((part) => part === "." || part === "..");
}

/** @param {Buffer|string} value 原始字节或规范记录 */
function sha(value) {
  return createHash("sha256").update(value).digest("hex");
}

/** 绑定独立固定锁报告，不接受候选镜像自行提供的名册。
 * @param {unknown} input 独立构建输入报告
 * @param {InstallationProof} proof 独立锁报告
 */
export function bindNativeToolInstallationLock(input, proof) {
  if (
    !record(input) ||
    !Array.isArray(input.files) ||
    input.sourceCommit !== proof.sourceCommit ||
    proof.status !== "GATEWAY_TRUST_NATIVE_TOOL_EXPECTED_INSTALLATION_CANDIDATE_REVIEWED" ||
    proof.expectedInstallationCandidateVerified !== true ||
    proof.expectedLockGraphVerified !== false ||
    proof.actualInstallationRosterVerified !== false
  )
    fail("独立锁报告类型");
  const rows = input.files.filter((row) => record(row) && row.path === "pnpm-lock.yaml");
  if (rows.length !== 1 || !isDeepStrictEqual(rows[0], proof.lock))
    fail("独立锁原件与构建输入不一致");
  const graph = structuredClone(proof.installationGraph);
  if (
    graph.scope !== "FIVE_IMPORTER_CANDIDATE" ||
    sha(JSON.stringify(graph)) !== proof.installationGraphSha256
  )
    fail("独立候选图摘要不一致");
  return graph;
}

/** 同次归档有限名册核对；仅可选比较已绑定未打补丁包，不证明完整安装或辅助文件。
 * @param {InstallationGraph} graph 独立绑定的候选图
 * @param {Parameters<typeof reviewNativeToolPackageFiles>[4]} [loadOriginals] 内部独立原件审核端口，省略时保留原名册行为
 */
export function createNativeToolInstallationRoster(graph, loadOriginals) {
  if (
    graph.scope !== "FIVE_IMPORTER_CANDIDATE" ||
    graph.nodes.length === 0 ||
    graph.nodes.length > 3000 ||
    graph.rootReferences.length > 1000 ||
    graph.workspaceLinks.length > 1000
  )
    fail("候选范围");
  const expected = new Map(graph.nodes.map((node) => [node.snapshot, node]));
  if (expected.size !== graph.nodes.length) fail("重复候选快照");
  /** @type {Map<string, string[]>} 名称版本到候选快照，不推断 peer 或补丁 */
  const identities = new Map();
  for (const node of graph.nodes) {
    const key = JSON.stringify([node.name, node.version]);
    const candidates = identities.get(key) ?? [];
    candidates.push(node.snapshot);
    identities.set(key, candidates);
  }
  /** @type {Map<string, Buffer>} 同次新增层清单原文 */
  const originals = new Map();
  let bytes = 0;
  let closed = false;

  /** @param {{path: string, kind: string}} entry 归档条目 @param {Buffer} raw 原始载荷 */
  function observe(entry, raw) {
    if (closed) fail("名册已封存或失效");
    if (!entry.path.startsWith(store + "/") || !entry.path.endsWith("/package.json")) return;
    const [slot, directory, ...parts] = entry.path.slice(store.length + 1, -13).split("/");
    if (
      !slot ||
      slot === "node_modules" ||
      directory !== "node_modules" ||
      !validName(parts.join("/"))
    )
      return;
    closed = true;
    if (
      entry.kind !== "file" ||
      !Buffer.isBuffer(raw) ||
      raw.buffer instanceof SharedArrayBuffer ||
      raw.length === 0 ||
      raw.length > 256 * 1024 ||
      originals.size >= 3000 ||
      originals.has(entry.path) ||
      (bytes += raw.length) > 32 * 1024 * 1024
    )
      fail("包清单原文预算或类型");
    originals.set(entry.path, Buffer.from(raw));
    closed = false;
  }

  /** @param {FilesystemView} model 同次已封存文件系统 */
  function finish(model) {
    if (closed) fail("名册已封存或失效");
    closed = true;
    /** @type {Map<string, Slot>} 实际包目录和槽位 */
    const slots = new Map();
    /** @type {string[][]} 有限辅助项和入口拓扑，辅助目录内容仍未核验 */
    const topology = [];
    let auxiliaryEntryCount = 0;
    let promotedLinkCount = 0;
    /** @param {string} path 路径 @param {string} kind 固定类型 */
    function requireKind(path, kind) {
      if (model.inspect(path)?.kind !== kind) fail("名册条目类型");
    }
    /** @param {string} path 目录 @param {Readonly<Record<string, string>>} auxiliary 明确辅助项类型 */
    function names(path, auxiliary) {
      requireKind(path, "directory");
      /** @type {Map<string, string>} 直接包入口 */
      const result = new Map();
      for (const name of model.listDependencyChildren(path)) {
        const child = path + "/" + name;
        if (Object.hasOwn(auxiliary, name)) {
          requireKind(child, auxiliary[name]);
          topology.push([child, auxiliary[name]]);
          auxiliaryEntryCount++;
        } else if (name.startsWith("@")) {
          requireKind(child, "directory");
          const members = model.listDependencyChildren(child);
          if (!members.length) fail("空作用域目录");
          for (const member of members) {
            if (!validName(name + "/" + member)) fail("包入口名称");
            result.set(name + "/" + member, child + "/" + member);
          }
        } else {
          if (!validName(name)) fail("包入口名称");
          result.set(name, child);
        }
      }
      return result;
    }
    requireKind(store, "directory");
    for (const child of model.listDependencyChildren(store)) {
      const path = store + "/" + child;
      if (child === "lock.yaml") {
        requireKind(path, "file");
        topology.push([path, "file"]);
        auxiliaryEntryCount++;
        continue;
      }
      if (child === "node_modules") continue;
      requireKind(path, "directory");
      if (!isDeepStrictEqual(model.listDependencyChildren(path), ["node_modules"]))
        fail("槽位目录布局");
      const entries = names(path + "/node_modules", { ".bin": "directory" });
      const directories = [...entries].filter(
        ([, location]) => model.inspect(location)?.kind === "directory",
      );
      if (directories.length !== 1) fail("槽位必须有唯一普通包目录");
      const [name, location] = directories[0];
      const raw = originals.get(location + "/package.json");
      const manifest = model.inspect(location + "/package.json");
      if (
        !raw ||
        manifest?.kind !== "file" ||
        manifest.size !== raw.length ||
        manifest.digest !== "sha256:" + sha(raw)
      )
        fail("包清单缺失或最终身份变化");
      if (model.inspect(location + "/node_modules")) fail("包内嵌依赖目录");
      /** @type {unknown} 清单对象 */
      let parsed;
      try {
        const text = raw.toString("utf8");
        if (!Buffer.from(text).equals(raw)) fail("包清单编码");
        parsed = JSON.parse(text);
      } catch {
        fail("包清单格式");
      }
      if (!record(parsed) || parsed.name !== name || typeof parsed.version !== "string")
        fail("包清单名称或版本");
      const candidates = identities.get(JSON.stringify([name, parsed.version]));
      if (!candidates?.length) fail("包不在平台兼容候选范围");
      entries.delete(name);
      for (const entry of entries.values()) requireKind(entry, "symlink");
      if (slots.size >= 3000) fail("槽位预算");
      slots.set(location, {
        location,
        name,
        version: parsed.version,
        digest: manifest.digest,
        candidates,
        links: entries,
        ...(loadOriginals
          ? { licenseDeclaration: projectNativeToolLicenseDeclaration(parsed) }
          : {}),
      });
      originals.delete(location + "/package.json");
    }
    if (originals.size || slots.size === 0) fail("未归属包清单或空名册");
    /** @param {string} path 符号链接入口 @returns {Slot} 实际目标 */
    function target(path) {
      requireKind(path, "symlink");
      const result = slots.get(model.resolveDependencyPath(path));
      if (!result) fail("入口目标未归属实际槽位");
      return result;
    }
    for (const slot of slots.values()) for (const path of slot.links.values()) target(path);
    if (model.inspect(promoted)) {
      for (const path of names(promoted, { ".bin": "directory" }).values()) {
        topology.push([path, target(path).location]);
        promotedLinkCount++;
      }
    }
    /** @type {Map<string, string>} 快照到实际目录 */
    const bound = new Map();
    /** @type {Map<string, string>} 实际目录到快照 */
    const reverse = new Map();
    /** @type {{slot: Slot, snapshot: string}[]} 待核验锁定拓扑 */
    const queue = [];
    /** @param {string} path 实际入口 @param {string} snapshot 完整锁快照 */
    function bind(path, snapshot) {
      const slot = target(path);
      if (
        !slot.candidates.includes(snapshot) ||
        (bound.has(snapshot) && bound.get(snapshot) !== slot.location) ||
        (reverse.has(slot.location) && reverse.get(slot.location) !== snapshot)
      )
        fail("快照与实际槽位绑定冲突");
      if (!bound.has(snapshot)) {
        bound.set(snapshot, slot.location);
        reverse.set(slot.location, snapshot);
        queue.push({ slot, snapshot });
      }
    }
    let missingRootReferenceCount = 0;
    let absentOptionalReferenceCount = 0;
    /** @type {{importer: string, directory: string, auxiliary: Record<string, string>}[]} 可见导入器目录 */
    const visibleImporters = [
      {
        importer: ".",
        directory: root,
        auxiliary: {
          ".pnpm": "directory",
          ".bin": "directory",
          ".modules.yaml": "file",
          ".pnpm-workspace-state-v1.json": "file",
        },
      },
      { importer: "apps/server", directory: server, auxiliary: { ".bin": "directory" } },
    ];
    for (const { importer, directory, auxiliary } of visibleImporters) {
      const entries = names(directory, auxiliary);
      for (const link of graph.workspaceLinks.filter((row) => row.importer === importer))
        if (entries.has(link.name)) fail("未批准实际工作区入口");
      for (const reference of graph.rootReferences.filter((row) => row.importer === importer)) {
        const path = entries.get(reference.name);
        if (reference.platformExcluded) {
          if (path) fail("平台排除直接入口存在");
        } else if (path) {
          bind(path, reference.snapshot);
          topology.push([path, reference.snapshot]);
          entries.delete(reference.name);
        } else if (reference.optional) absentOptionalReferenceCount++;
        else if (importer === ".") missingRootReferenceCount++;
        else fail("Server 必需直接入口缺失");
      }
      if (entries.size) fail("未批准直接入口");
    }
    let matchedEdgeCount = 0;
    let absentOptionalEdgeCount = 0;
    for (const { slot, snapshot } of queue) {
      const node = expected.get(snapshot);
      if (!node) fail("候选快照缺失");
      const remaining = new Map(slot.links);
      for (const edge of node.edges) {
        const path = remaining.get(edge.name);
        if (edge.platformExcluded || !path) {
          if (path || (!edge.optional && !edge.platformExcluded)) fail("必需或平台排除依赖边");
          for (const directory of [root, promoted, "node_modules"]) {
            const scope = edge.name.startsWith("@")
              ? model.inspect(directory + "/" + edge.name.split("/")[0])
              : undefined;
            if ((scope && scope.kind !== "directory") || model.inspect(directory + "/" + edge.name))
              fail("缺失或平台排除依赖存在回退入口");
          }
          if (!edge.platformExcluded) absentOptionalEdgeCount++;
        } else {
          bind(path, edge.target);
          remaining.delete(edge.name);
          matchedEdgeCount++;
        }
      }
      if (remaining.size) fail("绑定槽位额外依赖入口");
    }
    const rows = [...slots.values()]
      .sort((a, b) => (a.location < b.location ? -1 : a.location > b.location ? 1 : 0))
      .map((slot) => ({
        location: slot.location,
        name: slot.name,
        version: slot.version,
        digest: slot.digest,
        snapshot: reverse.get(slot.location) ?? null,
        links: [...slot.links]
          .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
          .map(([name, path]) => [name, target(path).location]),
      }));
    topology.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    const installationRosterSha256 = sha(JSON.stringify({ rows, topology }));
    const packageFileEvidence = loadOriginals
      ? reviewNativeToolPackageFiles(
          graph,
          rows.map((row) => {
            const licenseDeclaration = slots.get(row.location)?.licenseDeclaration;
            if (!licenseDeclaration) fail("同次许可声明投影缺失");
            return { ...row, licenseDeclaration };
          }),
          installationRosterSha256,
          model,
          loadOriginals,
        )
      : undefined;
    return Object.freeze({
      actualInstallationRosterEnumerated: true,
      installationRosterSha256,
      ...(packageFileEvidence ? { packageFileEvidence } : {}),
      actualSlotCount: slots.size,
      boundSnapshotCount: bound.size,
      unboundCandidateSlotCount: slots.size - bound.size,
      ambiguousUnboundSlotCount: [...slots.values()].filter(
        (slot) => !reverse.has(slot.location) && slot.candidates.length > 1,
      ).length,
      unmatchedRequiredSnapshotCount: graph.nodes.filter(
        (node) => node.required && !bound.has(node.snapshot),
      ).length,
      unmatchedOptionalSnapshotCount: graph.nodes.filter(
        (node) => !node.required && !bound.has(node.snapshot),
      ).length,
      missingRootReferenceCount,
      absentOptionalReferenceCount,
      matchedEdgeCount,
      absentOptionalEdgeCount,
      auxiliaryEntryCount,
      promotedLinkCount,
      actualInstallationRosterVerified: false,
      actualDependencyGraphVerified: false,
      dependencyClosureVerified: false,
      packageFilesVerified: false,
      auxiliaryContentsVerified: false,
      imageContentVerified: false,
      imageSecurityVerified: false,
      toolImageApproved: false,
      startupAdmitted: false,
      baselineCatalogVerified: false,
      baselineAclVerified: false,
      planAdmitted: false,
      databaseAdmissionPassed: false,
      databaseWriteAdmitted: false,
      productionAdmitted: false,
    });
  }
  return Object.freeze({ observe, finish });
}
