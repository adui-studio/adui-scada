import { createHash } from "node:crypto";

const block = 512;
const layerLimit = 512 * 1024 * 1024;
const expandedLimit = 1024 * 1024 * 1024;
const entryLimit = 300_000;
const pathBudget = 64 * 1024 * 1024;
const roots = ["workspace/node_modules", "workspace/apps/server/node_modules"];

/** @param {string} reason 固定脱敏拒绝原因 @returns {never} 不返回 */
function fail(reason) {
  throw new Error("可信采集原生工具文件系统审核失败：" + reason);
}

/** @param {Buffer} bytes 原始字节 */
function sha(bytes) {
  return "sha256:" + createHash("sha256").update(bytes).digest("hex");
}

/** @param {Buffer} bytes 待核对的填充 */
function zero(bytes) {
  return bytes.every((value) => value === 0);
}

/** @param {Buffer} bytes 外部 UTF-8 字节 */
function utf8(bytes) {
  const value = bytes.toString("utf8");
  if (!Buffer.from(value).equals(bytes)) fail("内层 TAR 字符编码");
  return value;
}

/** @param {Buffer} bytes 固定头字段 */
function field(bytes) {
  const end = bytes.indexOf(0);
  if (end !== -1 && !zero(bytes.subarray(end))) fail("内层 TAR 字段填充");
  return utf8(bytes.subarray(0, end === -1 ? bytes.length : end));
}

/** @param {Buffer} bytes 八进制头字段 */
function octal(bytes) {
  if (!bytes.every((byte) => byte === 0 || byte === 32 || (byte >= 48 && byte <= 55)))
    fail("内层 TAR 数值字段");
  const text = bytes.toString("ascii").replaceAll("\0", " ").trim();
  if (!/^[0-7]+$/u.test(text)) fail("内层 TAR 数值字段");
  const value = Number.parseInt(text, 8);
  if (!Number.isSafeInteger(value)) fail("内层 TAR 数值字段");
  return value;
}

/** @param {string} value 路径或链接原文 */
function safeText(value) {
  if (!value || Buffer.byteLength(value) > 4096 || value.includes("\\") || value.includes(":"))
    fail("内层 TAR 路径或链接范围");
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code < 32 || code === 127) fail("内层 TAR 路径控制字符");
  }
}

/** @param {string} value 单个路径分量 */
function component(value) {
  if (!value || Buffer.byteLength(value) > 255) fail("内层 TAR 路径分量");
}

/** @param {string} value 原始归档路径 @param {boolean} directory 是否为目录 */
function entryPath(value, directory) {
  safeText(value);
  if (directory && (value === "." || value === "./")) return "";
  if (value.startsWith("./")) value = value.slice(2);
  if (directory && value.endsWith("/")) value = value.slice(0, -1);
  const parts = value.split("/");
  if (parts.length > 128) fail("内层 TAR 路径深度");
  for (const [index, part] of parts.entries()) {
    component(part);
    if (part === "." || part === ".." || (index < parts.length - 1 && part.startsWith(".wh.")))
      fail("内层 TAR 非规范路径");
  }
  return value;
}

/** @param {string} path 规范路径 */
function parentOf(path) {
  return path.slice(0, Math.max(0, path.lastIndexOf("/")));
}

/** @param {string} target 符号链接原文 */
function linkParts(target) {
  safeText(target);
  const parts = (target.startsWith("/") ? target.slice(1) : target).split("/");
  if (target === "/") return [];
  if (parts.length > 128) fail("内层 TAR 链接深度");
  for (const part of parts) {
    component(part);
    if (part.startsWith(".wh.")) fail("内层 TAR 链接特殊路径");
  }
  return parts;
}

/** @param {string} path 链接自身路径 @param {string} target 符号链接原文 */
function checkLink(path, target) {
  let depth = target.startsWith("/") || !parentOf(path) ? 0 : parentOf(path).split("/").length;
  for (const part of linkParts(target)) {
    if (part === "..") {
      if (--depth < 0) fail("内层 TAR 链接越过根目录");
    } else if (part !== "." && ++depth > 128) fail("内层 TAR 链接深度");
  }
}

/** @param {Buffer} bytes 单个有界 POSIX PAX 扩展记录 */
function readPax(bytes) {
  if (bytes.length === 0 || bytes.length > 64 * 1024) fail("内层 TAR PAX 字节范围");
  /** @type {Map<string, string>} 单条目扩展字段 */
  const fields = new Map();
  for (let offset = 0; offset < bytes.length;) {
    const space = bytes.indexOf(32, offset);
    if (space < 0 || space - offset > 6) fail("内层 TAR PAX 长度");
    const lengthText = utf8(bytes.subarray(offset, space));
    if (!/^[1-9][0-9]*$/u.test(lengthText)) fail("内层 TAR PAX 长度");
    const end = offset + Number(lengthText);
    if (end <= space + 3 || end > bytes.length || bytes[end - 1] !== 10) fail("内层 TAR PAX 边界");
    const record = utf8(bytes.subarray(space + 1, end - 1));
    const equals = record.indexOf("=");
    const key = record.slice(0, equals);
    const value = record.slice(equals + 1);
    if (equals <= 0 || fields.has(key) || fields.size >= 16) fail("内层 TAR PAX 重复或非法字段");
    if (key === "path" || key === "linkpath") safeText(value);
    else if (["mtime", "atime", "ctime"].includes(key)) {
      if (!/^-?[0-9]{1,20}(?:\.[0-9]{1,20})?$/u.test(value)) fail("内层 TAR PAX 时间字段");
    } else fail("内层 TAR 未支持的 PAX 字段");
    fields.set(key, value);
    offset = end;
  }
  return fields;
}

/** @typedef {{path: string, kind: "file" | "directory" | "symlink" | "hardlink" | "whiteout" | "opaque", mode: number, uid: number, gid: number, size: number, digest: string | null, target: string | null}} LayerEntry 内层归档条目 */

/** 仅审核普通 USTAR 及局部 PAX 路径/链接扩展，不解包；固定载荷审核可在同次解析读取有限字节。
 * @param {Buffer} bytes 已解压层
 * @param {(entry: Readonly<LayerEntry>, payload: Buffer) => void} [visit] 内部载荷条目观察器
 */
function readLayer(bytes, visit) {
  if (
    !Buffer.isBuffer(bytes) ||
    bytes.buffer instanceof SharedArrayBuffer ||
    bytes.length < 2 * block ||
    bytes.length > layerLimit ||
    bytes.length % block !== 0
  )
    fail("内层 TAR 字节范围");
  /** @type {LayerEntry[]} 按原始顺序保留的条目 */
  const entries = [];
  const seen = new Set();
  /** @type {Map<string, string> | undefined} 仅供下一实际条目使用的扩展 */
  let pax;
  let headers = 0;
  let pathBytes = 0;
  for (let offset = 0; offset + block <= bytes.length;) {
    const header = bytes.subarray(offset, offset + block);
    if (zero(header)) {
      if (pax || bytes.length - offset < 2 * block || !zero(bytes.subarray(offset)))
        fail("内层 TAR 结束标记");
      return { entries, headers, pathBytes };
    }
    if (++headers > entryLimit) fail("内层 TAR 条目预算");
    let checksum = 0;
    for (let i = 0; i < block; i++) checksum += i >= 148 && i < 156 ? 32 : header[i];
    if (checksum !== octal(header.subarray(148, 156))) fail("内层 TAR 校验和");
    if (
      !header.subarray(257, 263).equals(Buffer.from("ustar\0")) ||
      field(header.subarray(263, 265)) !== "00" ||
      !zero(header.subarray(500))
    )
      fail("内层 TAR 类型或扩展");
    const mode = octal(header.subarray(100, 108));
    const uid = octal(header.subarray(108, 116));
    const gid = octal(header.subarray(116, 124));
    const size = octal(header.subarray(124, 136));
    octal(header.subarray(136, 148));
    for (const fieldBytes of [header.subarray(329, 337), header.subarray(337, 345)]) {
      if (!zero(fieldBytes) && octal(fieldBytes) !== 0) fail("内层 TAR 设备元数据");
    }
    if (mode > 0o7777 || uid > 0x7fffffff || gid > 0x7fffffff || size > layerLimit)
      fail("内层 TAR 元数据范围");
    const start = offset + block;
    const end = start + size;
    offset = start + Math.ceil(size / block) * block;
    if (offset > bytes.length || !zero(bytes.subarray(end, offset))) fail("内层 TAR 数据边界");
    const payload = bytes.subarray(start, end);
    const type = header[156];
    const prefix = field(header.subarray(345, 500));
    const name = field(header.subarray(0, 100));
    const rawPath = prefix ? prefix + "/" + name : name;
    const rawLink = field(header.subarray(157, 257));
    if (type === 120) {
      if (pax || rawLink) fail("内层 TAR PAX 叠加或非法链接");
      entryPath(rawPath, false);
      pax = readPax(payload);
      continue;
    }
    const directory = type === 53;
    const path = entryPath(pax?.get("path") ?? rawPath, directory);
    const link = pax?.get("linkpath") ?? rawLink;
    pax = undefined;
    if (seen.has(path)) fail("内层 TAR 重复路径");
    seen.add(path);
    pathBytes += Buffer.byteLength(path) + Buffer.byteLength(link);
    if (pathBytes > pathBudget) fail("内层 TAR 路径预算");
    const namePart = path.split("/").at(-1) ?? "";
    /** @type {LayerEntry["kind"]} 经过类型白名单的条目类别 */
    let kind;
    /** @type {string | null} 保留原链接语义 */
    let target = null;
    if (namePart.startsWith(".wh.")) {
      if ((type !== 0 && type !== 48) || size !== 0 || link) fail("内层 TAR 非法 whiteout");
      if (namePart === ".wh..wh..opq") kind = "opaque";
      else {
        const removed = namePart.slice(4);
        if (!removed || removed === "." || removed === ".." || removed.startsWith(".wh."))
          fail("内层 TAR 非法 whiteout");
        kind = "whiteout";
        target = parentOf(path) ? parentOf(path) + "/" + removed : removed;
      }
    } else if (type === 0 || type === 48) kind = "file";
    else if (directory) kind = "directory";
    else if (type === 49) {
      kind = "hardlink";
      target = entryPath(link, false);
      if (target.split("/").some((part) => part.startsWith(".wh.")))
        fail("内层 TAR 硬链接特殊路径");
    } else if (type === 50) {
      kind = "symlink";
      checkLink(path, link);
      target = link;
    } else fail("内层 TAR 未支持的条目类型");
    if ((kind !== "file" && size !== 0) || (kind !== "symlink" && kind !== "hardlink" && link))
      fail("内层 TAR 条目数据与类型不匹配");
    const entry = Object.freeze({
      path,
      kind,
      mode,
      uid,
      gid,
      size,
      digest: kind === "file" ? sha(payload) : null,
      target,
    });
    visit?.(entry, payload);
    entries.push(entry);
  }
  return fail("内层 TAR 结束标记");
}

/** @typedef {{kind: "directory" | "file" | "symlink", mode: number | null, uid: number | null, gid: number | null, size: number, digest: string | null, target: string | null, inode: string | null}} FileNode 内存路径及文件身份 */

/** @param {string} path 已规范的路径 */
function inDependency(path) {
  return roots.some((root) => path === root || path.startsWith(root + "/"));
}

/** @param {string} path 链接解析过程的路径 */
function dependencyCorridor(path) {
  return inDependency(path) || roots.some((root) => root.startsWith(path + "/"));
}

/** 只在内存中顺序应用受支持的层语义；拒绝写入穿越链接、未知扩展和跨层硬链接。 */
export function createNativeToolFilesystemModel() {
  /** @type {Map<string, Readonly<FileNode>>} 可见路径及不可变节点 */
  const nodes = new Map();
  /** @type {Map<string, Set<string>>} 目录直属子项，避免每次删除扫描全部路径 */
  const children = new Map();
  /** @type {Readonly<FileNode>} 隐式目录属性未知，不伪造模式或所有者 */
  const implicit = Object.freeze({
    kind: "directory",
    mode: null,
    uid: null,
    gid: null,
    size: 0,
    digest: null,
    target: null,
    inode: null,
  });
  nodes.set("", implicit);
  children.set("", new Set());
  let layers = 0;
  let bytes = 0;
  let headers = 0;
  let pathBytes = 0;
  let allocated = 0;
  let whiteouts = 0;
  let opaque = 0;
  let resolutionSteps = 0;
  let failed = false;
  let sealed = false;

  function usable() {
    if (failed || sealed) fail("内存文件系统已失效或封存");
  }

  /** @param {string} path 规范路径 @param {Readonly<FileNode>} node 不可变节点 */
  function put(path, node) {
    if (!nodes.has(path)) {
      if (++allocated > entryLimit || (pathBytes += Buffer.byteLength(path)) > pathBudget)
        fail("内存文件系统路径预算");
      const siblings = children.get(parentOf(path));
      if (!siblings) fail("内存文件系统父目录");
      siblings.add(path);
    }
    nodes.set(path, node);
    if (node.kind === "directory" && !children.has(path)) children.set(path, new Set());
  }

  /** @param {string} path 规范路径 @param {boolean} create 是否创建隐式目录 */
  function parents(path, create) {
    const parent = parentOf(path);
    let current = "";
    for (const part of parent ? parent.split("/") : []) {
      current = current ? current + "/" + part : part;
      const node = nodes.get(current);
      if (node && node.kind !== "directory") fail("内层 TAR 父路径不是普通目录");
      if (!node) {
        if (!create) return false;
        put(current, implicit);
      }
    }
    return true;
  }

  /** @param {string} path 规范路径 */
  function remove(path) {
    if (!path) fail("内层 TAR 禁止删除根目录");
    for (const child of children.get(path) ?? []) remove(child);
    children.delete(path);
    nodes.delete(path);
    children.get(parentOf(path))?.delete(path);
  }

  /** @param {Buffer} raw 已由归档层摘要核验的解压原文
   * @param {(entry: Readonly<LayerEntry>, payload: Buffer) => void} [visit] 内部载荷条目观察器
   */
  function apply(raw, visit) {
    usable();
    failed = true;
    if (++layers > 128 || !Buffer.isBuffer(raw) || (bytes += raw.length) > expandedLimit)
      fail("内存文件系统层预算");
    const parsed = readLayer(raw, visit);
    if ((headers += parsed.headers) > entryLimit || (pathBytes += parsed.pathBytes) > pathBudget)
      fail("内存文件系统条目预算");
    // 本层声明的非目录不能同时作为任何普通条目或 whiteout 的父路径。
    const declared = new Map(parsed.entries.map((entry) => [entry.path, entry.kind]));
    for (const entry of parsed.entries) {
      let parent = parentOf(entry.path);
      while (parent) {
        const kind = declared.get(parent);
        if (kind && kind !== "directory") fail("内层 TAR 同层父路径不是普通目录");
        parent = parentOf(parent);
      }
    }
    // OCI whiteout 只作用于低层，先应用所有删除标记，再按原顺序装配本层。
    for (const entry of parsed.entries) {
      if (entry.kind !== "whiteout" && entry.kind !== "opaque") continue;
      if (entry.kind === "whiteout") whiteouts++;
      else opaque++;
      if (!parents(entry.path, false)) continue;
      if (entry.kind === "whiteout" && entry.target) remove(entry.target);
      else for (const child of children.get(parentOf(entry.path)) ?? []) remove(child);
    }
    const local = new Set();
    for (const entry of parsed.entries) {
      const { path, kind, mode, uid, gid, size, digest, target } = entry;
      if (kind === "whiteout" || kind === "opaque") continue;
      parents(path, true);
      const old = nodes.get(path);
      if (old && (old.kind !== "directory" || kind !== "directory")) {
        if (old.kind === "directory" && children.get(path)?.size)
          fail("内层 TAR 非空目录替换需显式 whiteout");
        remove(path);
      }
      if (kind === "hardlink") {
        const source = target && local.has(target) ? nodes.get(target) : undefined;
        if (
          !source ||
          source.kind !== "file" ||
          source.mode !== mode ||
          source.uid !== uid ||
          source.gid !== gid ||
          inDependency(path) !== inDependency(target ?? "")
        )
          fail("内层 TAR 硬链接身份或区域");
        put(path, source);
      } else {
        put(
          path,
          Object.freeze({
            kind,
            mode,
            uid,
            gid,
            size,
            digest,
            target,
            inode: kind === "file" ? String(layers) + ":" + path : null,
          }),
        );
      }
      local.add(path);
    }
    failed = false;
  }

  /** @param {string} path 依赖区内的符号链接 */
  function resolveDependency(path) {
    let current = parentOf(path).split("/");
    /** @type {string[]} 尚未解析的路径分量 */
    let pending = [path.slice(path.lastIndexOf("/") + 1)];
    let hops = 0;
    let steps = 0;
    while (pending.length) {
      if (++steps > 4096 || ++resolutionSteps > 4_000_000) fail("依赖链接解析预算");
      const part = pending.shift();
      if (part === undefined) fail("依赖链接分量");
      if (part === ".") continue;
      if (part === "..") {
        current.pop();
        if (!dependencyCorridor(current.join("/"))) fail("依赖链接越出批准区域");
        continue;
      }
      const next = [...current, part].join("/");
      if (!dependencyCorridor(next)) fail("依赖链接越出批准区域");
      const node = nodes.get(next);
      if (!node) fail("依赖链接目标缺失");
      if (node.kind === "symlink") {
        if (!node.target || node.target.startsWith("/") || ++hops > 40)
          fail("依赖链接绝对目标或循环");
        pending = [...linkParts(node.target), ...pending];
        if (pending.length > 256) fail("依赖链接解析预算");
      } else {
        if (pending.length && node.kind !== "directory") fail("依赖链接经过非目录");
        current.push(part);
      }
    }
    const resolved = current.join("/");
    if (!inDependency(resolved) || path.startsWith(resolved + "/"))
      fail("依赖链接目标区域或祖先循环");
    return resolved;
  }

  /** @param {string} path 已规范的路径，仅返回不可变元数据 */
  function inspect(path) {
    if (failed) fail("内存文件系统已失效或封存");
    return nodes.get(path);
  }

  /** @param {string} path 依赖区内已存在的规范入口，父路径必须是实际目录 */
  function resolveDependencyPath(path) {
    if (!sealed || failed || !inDependency(path) || !parents(path, false) || !nodes.has(path))
      fail("依赖入口未封存或不存在");
    return resolveDependency(path);
  }

  function finish() {
    usable();
    failed = true;
    if (!layers || !roots.every((root) => nodes.get(root)?.kind === "directory"))
      fail("依赖根目录缺失或不是普通目录");
    let dependencyLinks = 0;
    let files = 0;
    let symlinks = 0;
    let privilegedEntries = 0;
    const inventory = createHash("sha256");
    for (const path of [...nodes.keys()].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))) {
      const node = nodes.get(path);
      if (!node) fail("内存文件系统节点缺失");
      if (node.kind === "file") files++;
      if (node.mode !== null && (node.mode & 0o6000) !== 0) privilegedEntries++;
      if (node.kind === "symlink") {
        symlinks++;
        if (inDependency(path)) {
          resolveDependency(path);
          dependencyLinks++;
        }
      }
      inventory.update(JSON.stringify([path, node]) + "\n");
    }
    failed = false;
    sealed = true;
    return Object.freeze({
      modeledLayerCount: layers,
      filesystemEntryCount: nodes.size,
      regularFileCount: files,
      symlinkCount: symlinks,
      dependencyLinkCount: dependencyLinks,
      whiteoutCount: whiteouts,
      opaqueWhiteoutCount: opaque,
      privilegedEntryCount: privilegedEntries,
      filesystemInventoryDigest: "sha256:" + inventory.digest("hex"),
      innerTarModelVerified: true,
      dependencyLinkTargetsVerified: true,
    });
  }
  /** @param {string} path 已封存依赖区内的实际普通目录 */
  function listDependencyChildren(path) {
    if (!sealed || failed || !inDependency(path) || nodes.get(path)?.kind !== "directory")
      fail("依赖目录未封存或不存在");
    return Object.freeze(
      [...(children.get(path) ?? [])]
        .map((child) => child.slice(path.length + 1))
        .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)),
    );
  }

  return Object.freeze({ apply, inspect, finish, resolveDependencyPath, listDependencyChildren });
}
