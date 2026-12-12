import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import {
  nativeToolMaterialCommit,
  nativeToolSourceFiles,
  reviewNativeToolSourceFile,
} from "./gateway-trust-db-native-build.mjs";
import {
  deriveNativeToolInstallationGraph,
  deriveNativeToolLockGraph,
} from "./gateway-trust-db-native-lock-graph.mjs";

const confirmation = "--confirm-review-gateway-trust-native-tool-lock";
const installationConfirmation = "--confirm-review-gateway-trust-native-tool-installation-lock";

/** @param {string} reason 固定脱敏拒绝原因 @returns {never} 不返回 */
function fail(reason) {
  throw new Error("可信采集原生工具固定锁复验失败：" + reason);
}

function pinnedLock() {
  const rows = nativeToolSourceFiles.filter(({ path }) => path === "pnpm-lock.yaml");
  if (rows.length !== 1) fail("固定材料锁名册");
  return rows[0];
}

/** 复用独立原件校验，不从镜像或工作区当前锁取得信任。
 * @param {unknown} raw 固定 Git 原始字节
 */
function verifiedLockSource(raw) {
  const expected = pinnedLock();
  if (
    !Buffer.isBuffer(raw) ||
    raw.length !== expected.size ||
    raw.buffer instanceof SharedArrayBuffer
  )
    fail("固定锁原始字节");
  const copy = Buffer.from(raw);
  const material = reviewNativeToolSourceFile(copy, expected);
  const source = copy.toString("utf8");
  if (!Buffer.from(source).equals(copy)) fail("固定锁 UTF-8 编码");
  return { material, source };
}

/** 先核对现有固定材料的 Git 对象及独立字节摘要，再生成预期依赖图。
 * @param {unknown} raw 固定 Git 原始字节
 */
export function reviewPinnedNativeToolLock(raw) {
  const { material, source } = verifiedLockSource(raw);
  const graph = deriveNativeToolLockGraph(source);
  const graphSha256 = createHash("sha256").update(JSON.stringify(graph)).digest("hex");
  return Object.freeze({
    status: "GATEWAY_TRUST_NATIVE_TOOL_EXPECTED_LOCK_GRAPH_REVIEWED",
    sourceCommit: nativeToolMaterialCommit,
    lock: material,
    graphSha256,
    graph,
    expectedLockGraphVerified: true,
    actualDependencyGraphVerified: false,
    dependencyClosureVerified: false,
    packageFilesVerified: false,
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

/** 独立签发候选安装范围，不复用三工具图报告字段或升级任何实际准入。
 * @param {unknown} raw 固定 Git 原始字节
 */
export function reviewPinnedNativeToolInstallationLock(raw) {
  const { material, source } = verifiedLockSource(raw);
  const installationGraph = deriveNativeToolInstallationGraph(source);
  const installationGraphSha256 = createHash("sha256")
    .update(JSON.stringify(installationGraph))
    .digest("hex");
  return Object.freeze({
    status: "GATEWAY_TRUST_NATIVE_TOOL_EXPECTED_INSTALLATION_CANDIDATE_REVIEWED",
    sourceCommit: nativeToolMaterialCommit,
    lock: material,
    installationGraphSha256,
    installationGraph,
    expectedInstallationCandidateVerified: true,
    expectedLockGraphVerified: false,
    actualInstallationRosterVerified: false,
    actualDependencyGraphVerified: false,
    dependencyClosureVerified: false,
    packageFilesVerified: false,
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

/** 只从固定本地 Git Blob 取证，不读取当前工作区锁，不触发缺失对象联网获取。
 * @param {string} root 仓库根目录
 */
function readPinnedLockBytes(root) {
  const expected = pinnedLock();
  const result = spawnSync("git", ["--no-replace-objects", "cat-file", "blob", expected.blob], {
    cwd: root,
    shell: false,
    timeout: 10_000,
    maxBuffer: expected.size + 1024,
    env: {
      ...process.env,
      GIT_NO_LAZY_FETCH: "1",
      GIT_OPTIONAL_LOCKS: "0",
      GIT_TERMINAL_PROMPT: "0",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  if (result.error || result.status !== 0 || result.signal !== null || result.stderr.length !== 0)
    fail("固定 Git 锁不可读取");
  return result.stdout;
}

/** @param {string} root 仓库根目录 */
export function readPinnedNativeToolLock(root) {
  return reviewPinnedNativeToolLock(readPinnedLockBytes(root));
}

/** @param {string} root 仓库根目录 */
export function readPinnedNativeToolInstallationLock(root) {
  return reviewPinnedNativeToolInstallationLock(readPinnedLockBytes(root));
}

/** @param {string[]} args 唯一显式确认参数 */
export function requireNativeToolLockConfirmation(args) {
  if (args.length !== 1 || args[0] !== confirmation) fail("需要唯一固定确认参数");
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    const args = process.argv.slice(2);
    const root = resolve(import.meta.dirname, "..");
    const installation = args.length === 1 && args[0] === installationConfirmation;
    if (!installation) requireNativeToolLockConfirmation(args);
    const report = installation
      ? readPinnedNativeToolInstallationLock(root)
      : readPinnedNativeToolLock(root);
    process.stdout.write(JSON.stringify(report) + "\n");
  } catch {
    process.stderr.write("可信采集原生工具固定锁复验未完成，输入或本地证据已拒绝\n");
    process.exitCode = 1;
  }
}
