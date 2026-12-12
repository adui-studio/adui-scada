// 仅用于独立固定锁原件及离线测试，不读取候选镜像内的解析器。
const namePattern = /^(?:@[a-z0-9_.-]+\/)?[a-z0-9_.-]+$/u;
const versionPattern = /^[0-9]+\.[0-9]+\.[0-9]+(?:[-+][a-zA-Z0-9.+-]+)?$/u;
/** @type {ReadonlyArray<readonly [string, string, string]>} 固定工具名称、版本与导入器分组 */
const toolRoots = [
  ["prisma", "8.0.0-rc.35", "devDependencies"],
  ["@prisma/orm-postgres", "8.0.0-rc.25", "dependencies"],
  ["pg", "8.23.1", "dependencies"],
];

// 固定构建筛选范围的候选并集；不声称 pnpm 实际装配了全部导入器。
const installationImporters = [
  ".",
  "apps/server",
  "packages/core",
  "packages/tooling",
  "packages/tsconfig",
];
const installationWorkspaceLinks = [
  { importer: ".", name: "@adui/tooling", group: "devDependencies", ref: "link:packages/tooling" },
  {
    importer: ".",
    name: "@adui/tsconfig",
    group: "devDependencies",
    ref: "link:packages/tsconfig",
  },
  {
    importer: "apps/server",
    name: "@adui/scada-core",
    group: "dependencies",
    ref: "link:../../packages/core",
  },
  {
    importer: "apps/server",
    name: "@adui/tsconfig",
    group: "devDependencies",
    ref: "link:../../packages/tsconfig",
  },
  {
    importer: "packages/core",
    name: "@adui/tsconfig",
    group: "devDependencies",
    ref: "link:../tsconfig",
  },
];

/** @param {string} reason 固定脱敏拒绝原因 @returns {never} 不返回 */
function fail(reason) {
  throw new Error("可信采集原生工具固定锁审核失败：" + reason);
}

/** @param {string} value 固定锁标量 */
function unquote(value) {
  if (value.startsWith("'")) {
    if (!value.endsWith("'") || value.length < 3 || value.slice(1, -1).includes("'"))
      fail("锁标量引号");
    return value.slice(1, -1);
  }
  if (value.includes("'") || value.startsWith('"')) fail("锁标量引号");
  return value;
}

/** @param {string} line 固定锁映射行 @returns {[string, string]} 字段和值 */
function pair(line) {
  const match = /^(?:'([^']+)'|([^':]+)):(?: (.*))?$/u.exec(line);
  if (!match || (!match[1] && !match[2])) fail("锁映射字段");
  return [match[1] ?? match[2], match[3] ?? ""];
}

/** @param {string[]} lines 固定原文行 @param {string} name 固定分区名 @param {number} start 起点 @param {number} end 终点 */
function section(lines, name, start, end) {
  const markers = [];
  for (let i = start; i < end; i++) if (lines[i] === name + ":") markers.push(i);
  if (markers.length !== 1) fail("锁分区缺失或重复");
  /** @type {Map<string, {value: string, body: string[]}>} 固定分区的原始行块 */
  const rows = new Map();
  /** @type {{value: string, body: string[]} | undefined} 当前行块 */
  let row;
  for (let i = markers[0] + 1; i < end; i++) {
    const line = lines[i];
    if (line === "") continue;
    if (!line.startsWith(" ")) break;
    if (/^  \S/u.test(line)) {
      const [key, value] = pair(line.slice(2));
      if (rows.has(key) || rows.size >= 3000) fail("锁分区重复条目或预算");
      row = { value, body: [] };
      rows.set(key, row);
    } else {
      if (!row || !line.startsWith("    ")) fail("锁分区缩进");
      row.body.push(line);
    }
  }
  if (!rows.size) fail("锁分区为空");
  return rows;
}

/** @param {string} key 完整快照标识 */
function identity(key) {
  const base = key.split("(")[0];
  const index = base.lastIndexOf("@");
  const name = base.slice(0, index);
  const version = base.slice(index + 1);
  const suffix = key.slice(base.length);
  if (
    index < 1 ||
    !namePattern.test(name) ||
    !versionPattern.test(version) ||
    key.length > 8192 ||
    /[^a-zA-Z0-9@/_.+=()-]/u.test(suffix)
  )
    fail("锁快照身份");
  let depth = 0;
  for (const char of suffix) {
    if (char === "(") depth++;
    else if (char === ")") depth--;
    else if (depth === 0) fail("锁快照上下文");
    if (depth < 0 || depth > 32) fail("锁快照上下文");
  }
  if (depth !== 0) fail("锁快照上下文");
  return { base, name, version, suffix };
}

/** @param {{value: string, body: string[]} | undefined} row 导入器原始块 */
function importer(row) {
  if (!row || row.value) fail("Server 锁导入器");
  /** @type {Map<string, {group: string, ref: string}>} Server 直接依赖引用 */
  const refs = new Map();
  let group = "";
  let name = "";
  let specifier = false;
  const groups = new Set();
  for (const line of row.body) {
    if (/^    \S/u.test(line)) {
      if (name) fail("导入器依赖缺少版本");
      const [key, value] = pair(line.slice(4));
      if (
        !["dependencies", "devDependencies", "optionalDependencies"].includes(key) ||
        value ||
        groups.has(key)
      )
        fail("Server 导入器分组");
      groups.add(key);
      group = key;
    } else if (/^      \S/u.test(line)) {
      if (name) fail("导入器依赖缺少版本");
      const [key, value] = pair(line.slice(6));
      if (!group || value || !namePattern.test(key) || refs.has(key)) fail("Server 导入器依赖名称");
      name = key;
      specifier = false;
    } else if (line.startsWith("        specifier: ")) {
      if (!name || specifier || !line.slice(19)) fail("导入器依赖声明");
      specifier = true;
    } else if (line.startsWith("        version: ")) {
      if (!name || !specifier) fail("导入器依赖版本");
      const ref = unquote(line.slice(17));
      if (!ref) fail("导入器依赖版本");
      refs.set(name, { group, ref });
      name = "";
    } else fail("Server 导入器未知字段");
  }
  if (name || !refs.size) fail("Server 导入器未完成");
  return refs;
}

/** @param {{value: string, body: string[]} | undefined} row 包元数据原始块 */
function packageMeta(row) {
  if (!row || row.value) fail("锁包元数据缺失");
  const groups = new Set();
  /** @type {Map<string, string>} 包声明的 peer 版本范围 */
  const peers = new Map();
  const optionalPeers = new Set();
  /** @type {Record<string, string[]>} 固定平台限制 */
  const platforms = {};
  let integrity = "";
  let group = "";
  let peer = "";
  let bundled = false;
  for (const line of row.body) {
    if (/^    \S/u.test(line)) {
      const [key, value] = pair(line.slice(4));
      if (groups.has(key)) fail("包元数据重复字段");
      groups.add(key);
      group = key;
      peer = "";
      if (key === "resolution") {
        const match = /^\{integrity: (sha512-[A-Za-z0-9+/]{86}==)\}$/u.exec(value);
        if (!match) fail("包归档完整性字段");
        integrity = match[1];
      } else if (["os", "cpu", "libc"].includes(key)) {
        if (!/^\[[a-z0-9_-]+(?:, [a-z0-9_-]+)*\]$/u.test(value)) fail("包平台条件");
        const values = value.slice(1, -1).split(", ");
        if (new Set(values).size !== values.length) fail("包平台重复条件");
        platforms[key] = values;
      } else if (
        ["peerDependencies", "peerDependenciesMeta", "bundledDependencies"].includes(key)
      ) {
        if (value) fail("包元数据分组");
        if (key === "bundledDependencies") bundled = true;
      } else if (!["engines", "hasBin", "deprecated"].includes(key) || !value)
        fail("包元数据未知字段");
    } else if (group === "peerDependencies" && /^      \S/u.test(line)) {
      const [key, value] = pair(line.slice(6));
      if (!namePattern.test(key) || !value || peers.has(key)) fail("包 peer 声明");
      peers.set(key, value);
    } else if (group === "peerDependenciesMeta" && /^      \S/u.test(line)) {
      const [key, value] = pair(line.slice(6));
      if (value || !peers.has(key) || optionalPeers.has(key) || (peer && !optionalPeers.has(peer)))
        fail("包 peer 可选声明");
      peer = key;
    } else if (group === "peerDependenciesMeta" && line === "        optional: true") {
      if (!peer || optionalPeers.has(peer)) fail("包 peer 可选声明");
      optionalPeers.add(peer);
    } else if (group === "bundledDependencies" && line.startsWith("      - ")) {
      if (!namePattern.test(unquote(line.slice(8)))) fail("包内置依赖声明");
    } else fail("包元数据未知嵌套字段");
  }
  if (!integrity || (peer && !optionalPeers.has(peer))) fail("包元数据未完成");
  return { integrity, platforms, peers, optionalPeers, bundled };
}

/** @param {{value: string, body: string[]} | undefined} row 快照原始块 */
function snapshot(row) {
  if (!row || !["", "{}"].includes(row.value) || (row.value === "{}" && row.body.length))
    fail("锁快照结构");
  /** @type {Map<string, {ref: string, optional: boolean}>} 快照直接依赖边 */
  const refs = new Map();
  const hints = new Set();
  const groups = new Set();
  let group = "";
  let markedOptional = false;
  for (const line of row.body) {
    if (/^    \S/u.test(line)) {
      const [key, value] = pair(line.slice(4));
      if (groups.has(key)) fail("锁快照重复分组");
      groups.add(key);
      group = key;
      if (key === "optional" && value === "true") markedOptional = true;
      else if (
        !["dependencies", "optionalDependencies", "transitivePeerDependencies"].includes(key) ||
        value
      )
        fail("锁快照未知字段");
    } else if (
      ["dependencies", "optionalDependencies"].includes(group) &&
      /^      \S/u.test(line)
    ) {
      const [key, raw] = pair(line.slice(6));
      const ref = unquote(raw);
      if (!namePattern.test(key) || !ref || refs.has(key)) fail("锁快照重复或非法依赖");
      refs.set(key, { ref, optional: group === "optionalDependencies" });
    } else if (group === "transitivePeerDependencies" && line.startsWith("      - ")) {
      const name = unquote(line.slice(8));
      if (!namePattern.test(name) || hints.has(name)) fail("锁快照传递 peer 声明");
      hints.add(name);
    } else fail("锁快照未知嵌套字段");
  }
  return { refs, hints: [...hints].sort(compare), markedOptional };
}

/** @param {string} a 左标识 @param {string} b 右标识 */
function compare(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** @param {Record<string, string[]>} platforms 锁中的平台条件 */
function compatible(platforms) {
  return Object.entries({ os: "linux", cpu: "x64", libc: "glibc" }).every(
    ([key, value]) => !platforms[key] || platforms[key].includes(value),
  );
}

/** 共享固定锁解析和遍历，保留原三工具图序列化格式。
 * @param {string} source 固定锁原文或测试夹具
 * @param {boolean} installation 是否推导五导入器候选范围
 */
function deriveGraph(source, installation) {
  if (
    typeof source !== "string" ||
    !source.length ||
    source.length > 512 * 1024 ||
    source.includes("\r") ||
    source.includes("\0")
  )
    fail("固定锁文本范围");
  const lines = source.split("\n");
  if (lines.length > 20_000 || lines.some((line) => line.length > 8192)) fail("固定锁行预算");
  const docs = lines.flatMap((line, i) => (line === "---" ? [i] : []));
  if (
    docs.length !== 2 ||
    docs[0] !== 0 ||
    docs.some((i) => lines[i + 1] !== "lockfileVersion: '9.0'")
  )
    fail("固定双文档锁格式");
  const start = docs[1] + 2;
  const end = lines.length;
  const boot = section(lines, "importers", 2, docs[1]);
  if (
    !boot.get(".")?.body.includes("    packageManagerDependencies:") ||
    !boot.get(".")?.body.includes("        version: 12.23.0")
  )
    fail("独立引导锁文档");
  const sections = ["importers:", "packages:", "snapshots:"].map((name) =>
    lines.indexOf(name, start),
  );
  if (sections[0] < start || sections[1] <= sections[0] || sections[2] <= sections[1])
    fail("工作区锁分区顺序");
  const imports = section(lines, "importers", start, end);
  const packages = section(lines, "packages", start, end);
  const snapshots = section(lines, "snapshots", start, end);
  const direct = importer(imports.get("apps/server"));
  /** @type {Map<string, string>} 工作区锁补丁标识 */
  const patches = new Map();
  if (lines.indexOf("patchedDependencies:", start) !== -1) {
    for (const [key, row] of section(lines, "patchedDependencies", start, end)) {
      if (row.body.length || !/^[a-f0-9]{64}$/u.test(row.value) || identity(key).suffix)
        fail("锁补丁标识");
      patches.set(key, row.value);
    }
  }
  /** @param {string} name 依赖声明名 @param {string} ref 锁原始引用 */
  function lookup(name, ref) {
    const candidates = [...new Set([name + "@" + ref, ref])].filter((key) => snapshots.has(key));
    if (candidates.length !== 1) fail("快照引用缺失或歧义");
    return candidates[0];
  }
  /** @type {Map<string, ReturnType<typeof packageMeta>>} 包元数据缓存 */
  const metas = new Map();
  /** @param {string} key 完整快照标识 */
  function meta(key) {
    const id = identity(key);
    const patch = patches.get(id.base);
    const marker = /^\(patch_hash=([a-f0-9]{64})\)/u.exec(id.suffix)?.[1];
    if (patch !== marker || id.suffix.slice(marker ? 77 : 0).includes("patch_hash="))
      fail("快照补丁上下文");
    let info = metas.get(id.base);
    if (!info) {
      info = packageMeta(packages.get(id.base));
      metas.set(id.base, info);
    }
    return { ...id, ...info, patchHash: patch ?? null };
  }
  const roots = toolRoots.map(([name, version, group]) => {
    const row = direct.get(name);
    if (!row || row.group !== group) fail("固定工具直接依赖分组");
    const key = lookup(name, row.ref);
    const id = identity(key);
    if (id.name !== name || id.version !== version) fail("固定工具直接依赖版本");
    return { name, snapshot: key };
  });
  /** @type {Map<string, {snapshot: string, name: string, version: string, integrity: string, patchHash: string | null, markedOptional: boolean, platforms: Record<string, string[]>, peers: {name: string, optional: boolean, range: string}[], transitivePeers: string[], edges: {name: string, target: string, optional: boolean, peer: boolean, platformExcluded: boolean}[]}>} 已可达的完整快照 */
  const nodes = new Map();
  /** @type {{importer: string, name: string, group: string, ref: string, snapshot: string, optional: boolean, platformExcluded: boolean}[]} 独立导入器外部引用 */
  const installationRoots = [];
  /** @type {{importer: string, name: string, group: string, ref: string}[]} 固定工作区引用，未批准实际链接 */
  const workspaceLinks = [];
  if (installation) {
    for (const importerName of installationImporters) {
      const refs = importer(imports.get(importerName));
      for (const [name, row] of [...refs].sort(([a], [b]) => compare(a, b))) {
        const expected = installationWorkspaceLinks.find(
          (link) => link.importer === importerName && link.name === name,
        );
        if (expected || row.ref.startsWith("link:")) {
          if (!expected || expected.ref !== row.ref || expected.group !== row.group)
            fail("固定安装范围工作区链接不匹配");
          workspaceLinks.push({ importer: importerName, name, ...row });
        } else {
          const key = lookup(name, row.ref);
          const optional = row.group === "optionalDependencies";
          const platformExcluded = !compatible(meta(key).platforms);
          if (platformExcluded && !optional) fail("必需直接依赖平台不匹配");
          installationRoots.push({
            importer: importerName,
            name,
            ...row,
            snapshot: key,
            optional,
            platformExcluded,
          });
        }
      }
    }
    if (workspaceLinks.length !== installationWorkspaceLinks.length)
      fail("固定安装范围工作区链接缺失");
  }
  const pending = installation
    ? [
        ...new Set(
          installationRoots.filter((root) => !root.platformExcluded).map((root) => root.snapshot),
        ),
      ]
    : roots.map((root) => root.snapshot);
  if (pending.length > 3000) fail("依赖快照预算");
  const queued = new Set(pending);
  const excluded = new Set(
    installationRoots.filter((root) => root.platformExcluded).map((root) => root.snapshot),
  );
  let edgeCount = 0;
  for (let index = 0; index < pending.length; index++) {
    const key = pending[index];
    const m = meta(key);
    if (!compatible(m.platforms) || m.bundled) fail("可达包平台或内置依赖尚未支持");
    const s = snapshot(snapshots.get(key));
    const edges = [...s.refs]
      .sort(([a], [b]) => compare(a, b))
      .map(([name, row]) => {
        if (++edgeCount > 20_000) fail("依赖边预算");
        const target = lookup(name, row.ref);
        const platformExcluded = !compatible(meta(target).platforms);
        if (platformExcluded) {
          if (!row.optional || (m.peers.has(name) && !m.optionalPeers.has(name)))
            fail("必需依赖平台不匹配");
          excluded.add(target);
        } else if (!queued.has(target)) {
          if (queued.size >= 3000) fail("依赖快照预算");
          queued.add(target);
          pending.push(target);
        }
        return { name, target, optional: row.optional, peer: m.peers.has(name), platformExcluded };
      });
    const peers = [...m.peers]
      .sort(([a], [b]) => compare(a, b))
      .map(([name, range]) => {
        const optional = m.optionalPeers.has(name);
        if (
          !optional &&
          !edges.some((edge) => edge.name === name && !edge.platformExcluded && !edge.optional)
        )
          fail("必需 peer 未绑定");
        return { name, range, optional };
      });
    nodes.set(key, {
      snapshot: key,
      name: m.name,
      version: m.version,
      integrity: m.integrity,
      patchHash: m.patchHash,
      markedOptional: s.markedOptional,
      platforms: m.platforms,
      peers,
      transitivePeers: s.hints,
      edges,
    });
  }
  const required = new Set(
    installation
      ? installationRoots
          .filter((root) => !root.optional && !root.platformExcluded)
          .map((root) => root.snapshot)
      : roots.map((root) => root.snapshot),
  );
  const queue = [...required];
  for (let i = 0; i < queue.length; i++) {
    const node = nodes.get(queue[i]);
    if (!node) fail("必需快照缺失");
    for (const edge of node.edges) {
      if (!edge.optional && !edge.platformExcluded && !required.has(edge.target)) {
        required.add(edge.target);
        queue.push(edge.target);
      }
    }
  }
  const reachable = [...nodes.values()]
    .sort((a, b) => compare(a.snapshot, b.snapshot))
    .map((node) => ({ ...node, required: required.has(node.snapshot) }));
  const directDependencies = [...direct]
    .sort(([a], [b]) => compare(a, b))
    .map(([name, row]) => ({ name, ...row }));
  const edges = reachable.flatMap((node) => node.edges);
  const graph = {
    targetPlatform: { os: "linux", cpu: "x64", libc: "glibc" },
    roots,
    directDependencies,
    nodes: reachable,
    excludedSnapshots: [...excluded].sort(compare),
    counts: {
      reachableSnapshots: reachable.length,
      requiredSnapshots: required.size,
      optionalOnlySnapshots: reachable.length - required.size,
      compatibleEdges: edges.filter((edge) => !edge.platformExcluded).length,
      compatiblePeerEdges: edges.filter((edge) => !edge.platformExcluded && edge.peer).length,
      compatibleOptionalEdges: edges.filter((edge) => !edge.platformExcluded && edge.optional)
        .length,
      platformExcludedSnapshots: excluded.size,
      platformExcludedEdges: edges.filter((edge) => edge.platformExcluded).length,
      workspaceLinks: directDependencies.filter((row) => row.ref.startsWith("link:")).length,
    },
  };
  return { graph, installationRoots, workspaceLinks };
}

/** 仅处理固定双文档锁的已审查子集；不解释任意 YAML，也不签发镜像准入。 @param {string} source 固定锁原文或测试夹具 */
export function deriveNativeToolLockGraph(source) {
  return deriveGraph(source, false).graph;
}

/** 推导固定五导入器候选图，不作为实际装配白名单；原三工具审核不得接受此图。 @param {string} source 固定锁原文或测试夹具 */
export function deriveNativeToolInstallationGraph(source) {
  const { graph, installationRoots, workspaceLinks } = deriveGraph(source, true);
  return {
    scope: "FIVE_IMPORTER_CANDIDATE",
    targetPlatform: graph.targetPlatform,
    importers: [...installationImporters],
    rootReferences: installationRoots,
    workspaceLinks,
    nodes: graph.nodes,
    excludedSnapshots: graph.excludedSnapshots,
    counts: {
      ...graph.counts,
      workspaceLinks: workspaceLinks.length,
      directExternalReferences: installationRoots.length,
      distinctDirectSnapshots: new Set(installationRoots.map((root) => root.snapshot)).size,
      platformExcludedDirectReferences: installationRoots.filter((root) => root.platformExcluded)
        .length,
    },
  };
}
