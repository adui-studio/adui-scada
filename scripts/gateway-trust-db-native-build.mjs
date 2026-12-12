import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";

// 固定上一轮已审查的完整依赖材料，不读取工作区中可能变化的清单。
export const nativeToolMaterialCommit = "380b605e2f292128df17b0db56c5062bd3f4bf08";
/** @type {ReadonlyArray<readonly [string, string, number]>} 固定材料路径、Git 对象与字节数。 */
const sourceRows = [
  ["apps/desktop/package.json", "7808924bebc70ab72185f5ff95cc5d81913f7990", 543],
  ["apps/gateway/package.json", "06e16663e1c98452737fe84af30acc561395082a", 215],
  ["apps/modbus-simulator/package.json", "eb1f5ece729e54844b2bdd44a8561e4c462f2a71", 163],
  ["apps/mqtt-simulator/package.json", "075b271a9233f4f1e90af5e75154c754e4b096b9", 152],
  ["apps/opcua-simulator/package.json", "57293171359c18bd7abe96585ddccd66f979df3d", 203],
  ["apps/server/package.json", "58880a329e51501bbcb4b72d0288da1f4e30d2af", 1848],
  ["apps/web-react/package.json", "323d1db4bde5ee45767fcf39e3f8a2e7e6209c60", 991],
  ["apps/web-vue/package.json", "d1d3c16762d30cafd519b1a2efb81cee8453e9c2", 923],
  ["package.json", "2b10da9fc899c5e93ece683216ebde45ec35592c", 30825],
  ["packages/api-client/package.json", "76714edbe2c664b3c5e275fb5cdf14184111e026", 401],
  ["packages/core/package.json", "a901d3a91289089fa386a82dd2e4b74ed82c6f6d", 617],
  ["packages/draft-storage/package.json", "5c58f86112847296ec849947ca4c1f1ccc97b8a3", 463],
  ["packages/runtime/package.json", "14a11924e0627e7943acd88d3f6d5f2424324d0e", 404],
  ["packages/tailwind/package.json", "0ebbf67a2b1c8fa1276fb2f0750ecb2436ce9e13", 365],
  ["packages/theme/package.json", "7f7942b16175fd9ac2e2796103b1d59d86e498d9", 268],
  ["packages/tooling/package.json", "ee8c920c69a28503594c637bc0dc322f14e836c3", 268],
  ["packages/tsconfig/package.json", "8c92534eb6a6ff668fc21a46e744bc621f05a19c", 507],
  ["patches/@mapbox__node-pre-gyp@2.0.3.patch", "a6ab3f8af21e1dcdaec38da6bf509cc130d9119d", 3666],
  ["pnpm-lock.yaml", "c84d33e449f228fee0e2818966603a8713d78efb", 335065],
  ["pnpm-workspace.yaml", "1a57797921592a12c6e86d990cd88bffa5fd26dd", 2719],
];
export const nativeToolSourceFiles = Object.freeze(
  sourceRows.map(([path, blob, size]) => Object.freeze({ path, blob, size })),
);

export const nativeToolBootstrapArchives = Object.freeze([
  Object.freeze({
    path: "pnpm-12.23.0.tgz",
    integrity:
      "sha512-AtqU/68TP0YHQyKv5VL5DUC19xriWa77zNrMUIWx1hfpjWXgEx9XSLm2dEWXjuUFXX1ZpHPx7vDVBIVP781ZdQ==",
  }),
  Object.freeze({
    path: "exe.linux-x64-12.23.0.tgz",
    integrity:
      "sha512-vu/N1nUJxLA0IIumbxL/rR6leGA+++SQY0XL+5KPJ1O2kyvzJoLQYL1ibLGO7TRqsZ90wclboEdhIIWvr3Qsig==",
  }),
]);
// 独立固定入口不属于历史依赖输入名册；构建检查器与 OCI 审核共同绑定原始字节。
export const nativeToolEntryFile = Object.freeze({
  path: "scripts/gateway-trust-db-native-entry.mjs",
  blob: "eebff68197fcc4fff69d75fb91ecbc62368f3877",
  size: 1452,
  sha256: "3d66999a15f64029571cb3ebde37b588ab48a2af9521324f31431ec8551b600b",
});
export const nativeToolEntryPath = "/workspace/native-entry.mjs";

const maxArchiveBytes = 128 * 1024 * 1024;

/**
 * 计算实际材料的 SHA-256，而不是把 Git 对象标识当作 SHA-256。
 * @param {Buffer} bytes 原始文件字节。
 */
function digest(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

/**
 * 核对固定 Git 普通文件原始字节；不解析或重写锁文件。
 * @param {unknown} bytes 待核验原始字节。
 * @param {{path: string, blob: string, size: number}} expected 固定文件记录。
 */
export function reviewNativeToolSourceFile(bytes, expected) {
  if (!Buffer.isBuffer(bytes) || bytes.length !== expected.size) {
    throw new Error("原生工具构建源文件字节长度不匹配");
  }
  const blob = createHash("sha1").update(`blob ${bytes.length}\0`).update(bytes).digest("hex");
  if (blob !== expected.blob) throw new Error("原生工具构建源文件 Git 对象不匹配");
  return Object.freeze({ path: expected.path, blob, size: bytes.length, sha256: digest(bytes) });
}

/** @param {unknown} bytes 独立固定工具入口原始字节。 */
export function reviewNativeToolEntryFile(bytes) {
  const result = reviewNativeToolSourceFile(bytes, nativeToolEntryFile);
  if (result.sha256 !== nativeToolEntryFile.sha256) throw new Error("原生工具固定入口摘要不匹配");
  return result;
}

/**
 * 两个包归档分别核对锁定 SHA-512，防止平台包被替换或混用。
 * @param {unknown} bytes 待核验归档字节。
 * @param {{path: string, integrity: string}} expected 固定归档记录。
 */
export function reviewNativeToolArchive(bytes, expected) {
  if (!Buffer.isBuffer(bytes) || bytes.length === 0 || bytes.length > maxArchiveBytes) {
    throw new Error("原生工具包管理器归档字节无效");
  }
  const integrity = `sha512-${createHash("sha512").update(bytes).digest("base64")}`;
  if (integrity !== expected.integrity) throw new Error("原生工具包管理器归档完整性不匹配");
  return Object.freeze({
    path: expected.path,
    size: bytes.length,
    integrity,
    sha256: digest(bytes),
  });
}

/**
 * 只允许固定名册，拒绝缺失文件、额外内容和链接。
 * @param {string} root 专用材料根目录。
 * @param {string[]} expectedFiles 固定文件路径。
 */
function requireExactTree(root, expectedFiles) {
  const expected = new Set(expectedFiles);
  const directories = new Set();
  for (const path of expected) {
    let parent = dirname(path).replaceAll("\\", "/");
    while (parent !== ".") {
      directories.add(parent);
      parent = dirname(parent).replaceAll("\\", "/");
    }
  }
  const pending = [""];
  if (!lstatSync(root).isDirectory()) throw new Error("原生工具构建材料目录无效");
  while (pending.length > 0) {
    const prefix = pending.pop() ?? "";
    for (const entry of readdirSync(join(root, prefix), { withFileTypes: true })) {
      const path = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.isDirectory() && directories.has(path)) {
        pending.push(path);
      } else if (!entry.isFile() || !expected.delete(path)) {
        throw new Error("原生工具构建材料含未批准的路径或链接");
      }
    }
  }
  if (expected.size !== 0) throw new Error("原生工具构建材料缺少固定文件");
}

/**
 * 构建前在独立上下文内重新检查原始文件和两个包管理器归档。
 * @param {string} workspace 固定工作区材料目录。
 * @param {string} bootstrap 包管理器归档目录。
 */
export function reviewGatewayTrustNativeToolBuildContext(workspace, bootstrap) {
  requireExactTree(
    workspace,
    nativeToolSourceFiles.map(({ path }) => path),
  );
  requireExactTree(
    bootstrap,
    nativeToolBootstrapArchives.map(({ path }) => path),
  );
  const files = nativeToolSourceFiles.map((expected) => {
    const path = join(workspace, expected.path);
    const stat = lstatSync(path);
    if (!stat.isFile() || stat.size !== expected.size)
      throw new Error("原生工具构建源文件字节长度不匹配");
    return reviewNativeToolSourceFile(readFileSync(path), expected);
  });
  const archives = nativeToolBootstrapArchives.map((expected) => {
    const path = join(bootstrap, expected.path);
    const stat = lstatSync(path);
    if (!stat.isFile() || stat.size > maxArchiveBytes)
      throw new Error("原生工具包管理器归档字节无效");
    return reviewNativeToolArchive(readFileSync(path), expected);
  });
  return Object.freeze({
    sourceCommit: nativeToolMaterialCommit,
    files: Object.freeze(files),
    archives: Object.freeze(archives),
    imageContentVerified: false,
    baselineCatalogVerified: false,
    baselineAclVerified: false,
    planAdmitted: false,
    databaseAdmissionPassed: false,
    databaseWriteAdmitted: false,
    productionAdmitted: false,
  });
}

/**
 * 仅从固定 Git 对象读取材料，失败不回显 Git 输出。
 * @param {string} repoRoot 仓库根目录。
 * @param {{path: string, blob: string, size: number}} expected 固定文件记录。
 */
function readPinnedBlob(repoRoot, expected) {
  const result = spawnSync("git", ["--no-replace-objects", "cat-file", "blob", expected.blob], {
    cwd: repoRoot,
    shell: false,
    timeout: 10_000,
    maxBuffer: expected.size + 1024,
    stdio: ["ignore", "pipe", "pipe"],
  });
  if (result.error || result.status !== 0 || result.signal !== null) {
    throw new Error("原生工具固定 Git 材料不可读取");
  }
  reviewNativeToolSourceFile(result.stdout, expected);
  return result.stdout;
}

/**
 * 创建全新的本机专用上下文；只写已核对材料，不联网、不调用 Docker 或数据库。
 * @param {string} repoRoot 仓库根目录。
 * @param {Map<string, Buffer>} archives 两个固定包管理器归档原始字节。
 */
export function prepareGatewayTrustNativeToolBuildContext(repoRoot, archives) {
  if (!(archives instanceof Map) || archives.size !== nativeToolBootstrapArchives.length) {
    throw new Error("原生工具包管理器归档名册不匹配");
  }
  const verifiedArchives = nativeToolBootstrapArchives.map((expected) => {
    const bytes = archives.get(expected.path);
    if (!Buffer.isBuffer(bytes) || bytes.length === 0 || bytes.length > maxArchiveBytes) {
      throw new Error("原生工具包管理器归档字节无效");
    }
    const copy = Buffer.from(bytes);
    reviewNativeToolArchive(copy, expected);
    return { path: expected.path, bytes: copy };
  });
  const verifiedFiles = nativeToolSourceFiles.map((expected) => ({
    path: expected.path,
    bytes: readPinnedBlob(repoRoot, expected),
  }));
  const entry = readPinnedBlob(repoRoot, nativeToolEntryFile);
  reviewNativeToolEntryFile(entry);
  // 仅复制当前候选构建定义、检查器及固定一次性入口；不签发镜像身份。
  const recipe = readFileSync(
    new URL("../deploy/docker/Dockerfile.gateway-trust-native-tool", import.meta.url),
  );
  const checker = readFileSync(new URL(import.meta.url));
  const context = mkdtempSync(join(tmpdir(), "adui-gateway-trust-native-"));
  try {
    for (const { directory, files } of [
      { directory: "workspace", files: verifiedFiles },
      { directory: "bootstrap", files: verifiedArchives },
    ]) {
      for (const { path, bytes } of files) {
        const destination = join(context, directory, path);
        mkdirSync(dirname(destination), { recursive: true });
        writeFileSync(destination, bytes, { flag: "wx", mode: 0o600 });
      }
    }
    writeFileSync(join(context, "Dockerfile"), recipe, { flag: "wx", mode: 0o600 });
    writeFileSync(join(context, "build.mjs"), checker, { flag: "wx", mode: 0o600 });
    writeFileSync(join(context, "entry.mjs"), entry, { flag: "wx", mode: 0o600 });
    const report = reviewGatewayTrustNativeToolBuildContext(
      join(context, "workspace"),
      join(context, "bootstrap"),
    );
    return Object.freeze({
      context: resolve(context),
      report,
      recipeSha256: digest(recipe),
      checkerSha256: digest(checker),
    });
  } catch {
    try {
      rmSync(context, { recursive: true, force: true });
    } catch {
      throw new Error("原生工具构建上下文装配及回收均失败");
    }
    throw new Error("原生工具构建上下文装配失败");
  }
}

/**
 * 仅核对固定工作区文件原始字节，允许安装阶段产生的依赖目录。
 * @param {string} workspace 专用工作区目录。
 */
export function reviewGatewayTrustNativeToolInstalledSources(workspace) {
  return Object.freeze(
    nativeToolSourceFiles.map((expected) => {
      const path = join(workspace, expected.path);
      const stat = lstatSync(path);
      if (!stat.isFile() || stat.size !== expected.size)
        throw new Error("原生工具安装后固定材料变化");
      return reviewNativeToolSourceFile(readFileSync(path), expected);
    }),
  );
}

/**
 * 核对实际安装的入口及清单；不接受调用方指定的 CLI 命令。
 * @param {string} workspace 最终候选镜像的工作区目录。
 */
export function reviewGatewayTrustNativeToolPayload(workspace) {
  if (
    process.platform !== "linux" ||
    process.arch !== "x64" ||
    process.versions.node !== "24.18.0"
  ) {
    throw new Error("原生工具运行平台或 Node 版本不匹配");
  }
  if (process.getuid?.() !== 10000 || process.getgid?.() !== 10000) {
    throw new Error("原生工具版本探针身份不匹配");
  }
  const entry = join(workspace, "native-entry.mjs");
  const entryStat = lstatSync(entry);
  if (
    !entryStat.isFile() ||
    entryStat.uid !== 0 ||
    entryStat.gid !== 0 ||
    (entryStat.mode & 0o7777) !== 0o444 ||
    entryStat.size !== nativeToolEntryFile.size
  ) {
    throw new Error("原生工具固定入口文件属性不匹配");
  }
  const entryProof = reviewNativeToolEntryFile(readFileSync(entry));
  const store = realpathSync(join(workspace, "node_modules", ".pnpm"));
  const packages = [
    { name: "prisma", version: "8.0.0-rc.35" },
    { name: "@prisma/orm-postgres", version: "8.0.0-rc.25" },
    { name: "pg", version: "8.23.1" },
  ].map(({ name, version }) => {
    const root = realpathSync(join(workspace, "apps/server/node_modules", name));
    const location = relative(store, root);
    if (!location || location === ".." || location.startsWith(`..${sep}`) || isAbsolute(location)) {
      throw new Error("原生工具依赖不在固定虚拟存储中");
    }
    const bytes = readFileSync(join(root, "package.json"));
    const manifest = JSON.parse(bytes.toString("utf8"));
    if (manifest.name !== name || manifest.version !== version)
      throw new Error("原生工具依赖版本不匹配");
    let cli = null;
    if (name === "prisma") {
      const bin = typeof manifest.bin === "string" ? manifest.bin : manifest.bin?.prisma;
      if (typeof bin !== "string" || !bin || isAbsolute(bin))
        throw new Error("原生工具官方入口无效");
      cli = realpathSync(resolve(root, bin));
      const entry = relative(root, cli);
      if (
        !entry ||
        entry === ".." ||
        entry.startsWith(`..${sep}`) ||
        isAbsolute(entry) ||
        !lstatSync(cli).isFile()
      ) {
        throw new Error("原生工具官方入口越界");
      }
    }
    return { name, version, manifestSha256: digest(bytes), cli };
  });
  const cli = packages.find(({ name }) => name === "prisma")?.cli;
  if (!cli) throw new Error("原生工具官方入口缺失");
  const result = spawnSync(process.execPath, [cli, "--version"], {
    cwd: "/tmp",
    env: { PATH: "/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin", HOME: "/tmp" },
    shell: false,
    timeout: 30_000,
    maxBuffer: 1024 * 1024,
    stdio: ["ignore", "pipe", "pipe"],
  });
  if (result.error || result.status !== 0 || result.signal !== null)
    throw new Error("原生工具版本探针未成功结束");
  return Object.freeze({
    nodeVersion: process.versions.node,
    nodeSha256: digest(readFileSync(process.execPath)),
    nativeEntrySha256: entryProof.sha256,
    packages: Object.freeze(
      packages.map(({ name, version, manifestSha256 }) =>
        Object.freeze({ name, version, manifestSha256 }),
      ),
    ),
    cliSha256: digest(readFileSync(cli)),
    versionStdoutSha256: digest(result.stdout),
    versionStderrSha256: digest(result.stderr),
    imageContentVerified: false,
    baselineCatalogVerified: false,
    baselineAclVerified: false,
    planAdmitted: false,
    databaseAdmissionPassed: false,
    databaseWriteAdmitted: false,
    productionAdmitted: false,
  });
}
