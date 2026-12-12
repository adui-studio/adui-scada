import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readSync, readdirSync, realpathSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { isDeepStrictEqual } from "node:util";
import {
  fixedDirectory,
  readBounded,
  readNativeToolBuildArchives,
} from "./gateway-trust-db-native-build-run.mjs";
import {
  nativeToolBootstrapArchives,
  nativeToolEntryFile,
  nativeToolMaterialCommit,
  nativeToolSourceFiles,
  reviewNativeToolArchive,
  reviewNativeToolEntryFile,
  reviewNativeToolSourceFile,
} from "./gateway-trust-db-native-build.mjs";
import { reviewGatewayTrustNativeToolBuildReceipt } from "./gateway-trust-db-native-tool.mjs";

const confirmation = "--confirm-review-gateway-trust-native-tool-receipt";
const limit = 2 * 1024 * 1024;
const directoryPrefix = ".artifacts/gateway-trust-native-tool/build-evidence-";
const directoryPattern = /^\.artifacts\/gateway-trust-native-tool\/build-evidence-[A-Za-z0-9]{6}$/u;
const evidenceNames = Object.freeze([
  "metadata.json",
  "inspect.json",
  "iid.txt",
  "input-evidence.json",
]);

class NativeToolReceiptError extends Error {}

function fail(reason) {
  throw new NativeToolReceiptError("可信采集原生工具回执复验失败：" + reason);
}

function digest(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

function readJson(bytes) {
  if (!Buffer.isBuffer(bytes) || bytes.length === 0 || bytes.length > limit) fail("JSON 字节范围");
  const text = bytes.toString("utf8");
  if (!Buffer.from(text).equals(bytes)) fail("JSON 编码");
  let value;
  try {
    value = JSON.parse(text);
  } catch {
    fail("JSON 格式");
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) fail("JSON 对象");
  return value;
}

/**
 * 仅复核固定 Git 对象、已有归档和当前构建定义；不构建或写入上下文。
 * @returns {Omit<ReturnType<typeof import("./gateway-trust-db-native-build.mjs").prepareGatewayTrustNativeToolBuildContext>, "context">} 固定构建材料证据。
 */
export function readNativeToolBuildInputEvidence(root) {
  const { archives } = readNativeToolBuildArchives(root);
  /** @param {{path: string, blob: string, size: number}} expected 固定构建材料。 */
  const readSource = (expected) => {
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
    if (result.error || result.status !== 0 || result.signal !== null) fail("固定 Git 材料读取");
    return result.stdout;
  };
  const files = nativeToolSourceFiles.map((expected) =>
    reviewNativeToolSourceFile(readSource(expected), expected),
  );
  // 固定入口独立复验，历史二十项依赖材料及其报告形状保持不变。
  reviewNativeToolEntryFile(readSource(nativeToolEntryFile));
  /** @type {ReturnType<typeof import("./gateway-trust-db-native-build.mjs").prepareGatewayTrustNativeToolBuildContext>["report"]} 固定构建材料报告。 */
  const report = {
    sourceCommit: nativeToolMaterialCommit,
    files,
    archives: nativeToolBootstrapArchives.map((expected) =>
      reviewNativeToolArchive(archives.get(expected.path), expected),
    ),
    imageContentVerified: false,
    baselineCatalogVerified: false,
    baselineAclVerified: false,
    planAdmitted: false,
    databaseAdmissionPassed: false,
    databaseWriteAdmitted: false,
    productionAdmitted: false,
  };
  const recipe = readBounded(
    fileURLToPath(
      new URL("../deploy/docker/Dockerfile.gateway-trust-native-tool", import.meta.url),
    ),
    limit,
  );
  const checker = readBounded(
    fileURLToPath(new URL("./gateway-trust-db-native-build.mjs", import.meta.url)),
    limit,
  );
  return { report, recipeSha256: digest(recipe), checkerSha256: digest(checker) };
}

function readEvidence(root, relativeDirectory) {
  if (
    typeof relativeDirectory !== "string" ||
    relativeDirectory.length !== directoryPrefix.length + 6 ||
    !directoryPattern.test(relativeDirectory)
  )
    fail("固定回执目录");
  const artifacts = fixedDirectory(join(realpathSync(root), ".artifacts"));
  const parent = fixedDirectory(join(artifacts, "gateway-trust-native-tool"));
  const name = relativeDirectory.split("/").at(-1);
  if (!name || !readdirSync(parent).includes(name)) fail("固定回执目录");
  const directory = fixedDirectory(join(parent, name));
  const verifyNames = () => {
    fixedDirectory(directory);
    const names = readdirSync(directory);
    if (
      names.length !== evidenceNames.length ||
      !evidenceNames.every((entry) => names.includes(entry))
    )
      fail("固定回执名册");
  };
  verifyNames();
  const files = evidenceNames.map((entry) =>
    readBounded(join(directory, entry), entry === "iid.txt" ? 128 : limit),
  );
  verifyNames();
  return files;
}

/** 以独立保留的构建报告复验四件原始证据；替身只用于离线测试。 */
export function reviewRetainedNativeToolBuildEvidence(
  root,
  reportRaw,
  loadInputs = readNativeToolBuildInputEvidence,
) {
  let stage = "原构建报告读取";
  try {
    const original = readJson(reportRaw);
    stage = "固定回执目录与文件读取";
    const files = readEvidence(root, original.evidenceDirectory);
    const [metadata, inspect, iidRaw, inputRaw] = files;
    const evidenceFiles = evidenceNames.map((name, index) => ({
      name,
      size: files[index].length,
      sha256: digest(files[index]),
    }));
    if (!isDeepStrictEqual(original.evidenceFiles, evidenceFiles)) fail("原构建报告文件摘要不匹配");
    stage = "构建回执重新审核";
    const iid = iidRaw.toString("utf8").trim();
    const receipt = reviewGatewayTrustNativeToolBuildReceipt(metadata, inspect, iid);
    const reconstructed = {
      ...receipt,
      evidenceDirectory: original.evidenceDirectory,
      evidenceFiles,
      status: "GATEWAY_TRUST_NATIVE_TOOL_BUILD_RECEIPT_RECORDED",
      contextReclaimed: true,
      candidateImageRetained: true,
      containersCreated: false,
    };
    if (!isDeepStrictEqual(original, reconstructed)) fail("原构建报告与回执语义不匹配");
    stage = "固定构建材料复验";
    const input = readJson(inputRaw);
    if (!isDeepStrictEqual(input, loadInputs(root))) fail("固定构建材料或定义摘要不匹配");
    stage = "原始回执后置复核";
    const after = readEvidence(root, original.evidenceDirectory);
    if (!files.every((bytes, index) => bytes.equals(after[index]))) fail("原始回执复验期间变化");
    const report = Object.freeze({
      ...receipt,
      status: "GATEWAY_TRUST_NATIVE_TOOL_BUILD_EVIDENCE_REVIEWED",
      evidenceDirectory: original.evidenceDirectory,
      evidenceFiles,
      retainedEvidenceMatched: true,
      pinnedInputsMatched: true,
      sourceAuthenticated: false,
      dockerAccessed: false,
      containersCreated: false,
    });
    return { report, metadata, inspect, iid };
  } catch (error) {
    if (error instanceof NativeToolReceiptError) throw error;
    fail(stage);
  }
}

/** 只接收明确的复验动作，不读取任意路径或自动选择最近的证据。 */
export function requireNativeToolReceiptConfirmation(args) {
  if (args.length !== 1 || args[0] !== confirmation) fail("需要唯一固定确认参数");
}

export function readOriginalReport() {
  if (process.stdin.isTTY) fail("需要独立保留的原构建报告标准输入");
  const buffer = Buffer.alloc(limit + 1);
  let size = 0;
  while (size < buffer.length) {
    const count = readSync(0, buffer, size, buffer.length - size, null);
    if (count === 0) break;
    size += count;
  }
  if (size === 0 || size > limit) fail("原构建报告字节范围");
  return buffer.subarray(0, size);
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    requireNativeToolReceiptConfirmation(process.argv.slice(2));
    const original = readOriginalReport();
    const result = reviewRetainedNativeToolBuildEvidence(
      resolve(import.meta.dirname, ".."),
      original,
    );
    process.stdout.write(JSON.stringify(result.report) + "\n");
  } catch (error) {
    process.stderr.write(
      (error instanceof NativeToolReceiptError
        ? error.message
        : "可信采集原生工具回执复验未完成，外部异常已脱敏") + "\n",
    );
    process.exitCode = 1;
  }
}
