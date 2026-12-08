import { Buffer } from "node:buffer";
import { createHash } from "node:crypto";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { isDeepStrictEqual, TextDecoder } from "node:util";

const IMAGE_ID = "sha256:43e47ec92787b437e9695763ef86e901bf8ff50816a5c7e541206ceb49d6fa7f";
const MANIFEST = "sha256:c37f41fef9e7790d107eb5b81108b8b388913d99f0a6a96ce534f06bf2a6cdc5";
const SCAN_ALIAS = "adui-scada-lab/sparkplug-risk:sha256-" + IMAGE_ID.slice(7);
const IMAGE = "local://" + SCAN_ALIAS;
const MAX_OUTPUT = 1024 * 1024;
const MAX_SBOM_OUTPUT = 8 * MAX_OUTPUT;
const BOM = "sbom/bom.json";
const EXTENSION = "extensions/hivemq-file-rbac-extension/";
export const SPARKPLUG_RISK_MATERIALS = Object.freeze([
  BOM,
  "third-party-licenses/LEGAL",
  "third-party-licenses/NOTICE",
  "third-party-licenses/licenses",
  "third-party-licenses/licenses.html",
  EXTENSION + "LICENSE",
]);

export class SparkplugRiskEvidenceError extends Error {}

function fail(reason) {
  throw new SparkplugRiskEvidenceError("Sparkplug 组合镜像风险取证失败：" + reason);
}

function commandFailure(stage, result, outputLimit) {
  const status =
    typeof result?.status === "number" && Number.isInteger(result.status)
      ? String(result.status)
      : "未取得";
  const stdoutBytes = typeof result?.stdout === "string" ? Buffer.byteLength(result.stdout) : 0;
  const stderrBytes = typeof result?.stderr === "string" ? Buffer.byteLength(result.stderr) : 0;
  const code = result?.error?.code;
  let reason = "扫描器退出异常或输出格式无效";
  if (code === "ENOBUFS" || stdoutBytes > outputLimit || stderrBytes > outputLimit)
    reason = "子进程输出超限";
  else if (code === "ETIMEDOUT") reason = "子进程执行超时";
  else if (code === "ENOENT") reason = "Docker 命令不可用";
  else if (code === "EACCES" || code === "EPERM") reason = "子进程权限不足";
  else if (result?.error) reason = "子进程执行异常";
  else if (
    result?.status === 1 &&
    typeof result.stderr === "string" &&
    result.stderr.includes('"msg":"could not parse reference: "')
  )
    reason = "扫描器无法解析空镜像引用";
  fail(
    stage +
      "（" +
      reason +
      "；退出码 " +
      status +
      "；标准输出 " +
      String(stdoutBytes) +
      " 字节；标准错误 " +
      String(stderrBytes) +
      " 字节；上限 " +
      String(outputLimit) +
      " 字节）",
  );
}

function checked(run, args, stage, allowed = [0], timeout = 30000, outputLimit = MAX_OUTPUT) {
  let result;
  try {
    result = run(args, false, timeout);
  } catch {
    fail(stage + "（子进程调用异常）");
  }
  if (
    result?.error ||
    !allowed.includes(result?.status) ||
    typeof result.stdout !== "string" ||
    Buffer.byteLength(result.stdout) > outputLimit ||
    (typeof result.stderr === "string" && Buffer.byteLength(result.stderr) > outputLimit)
  )
    commandFailure(stage, result, outputLimit);
  return result;
}

function parseJson(raw, reason) {
  try {
    return JSON.parse(raw);
  } catch {
    fail(reason);
  }
}

function digest(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

function decode(bytes) {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    fail("固定材料编码无效");
  }
}

function mavenCoordinate(purl) {
  if (typeof purl !== "string" || !purl.startsWith("pkg:maven/")) return null;
  const match = /^pkg:maven\/([^/@?#]+)\/([^/@?#]+)@([^/?#]+)(?:\?([^#]+))?$/u.exec(purl);
  if (!match || purl.length > 1024 || /[^\x21-\x7e]/u.test(purl)) fail("Maven 组件身份无效");
  const coordinate = match.slice(1, 4).join("/");
  const pomOnly = new URLSearchParams(match[4]).get("type") === "pom";
  return { coordinate, pomOnly };
}

/** 仅投影扫描器识别的 Maven PURL；比较 GAV 字段，不将分类器或字节身份视为相同。 */
export function projectSparkplugMavenBom(bom, nested = true) {
  if (bom?.bomFormat !== "CycloneDX" || !Array.isArray(bom.components))
    fail("CycloneDX 组件集合无效");
  const rows = new Map();
  let visited = 0;
  function visit(components, depth) {
    if (depth > 8 || !Array.isArray(components)) fail("CycloneDX 组件集合越界");
    for (const component of components) {
      visited++;
      if (visited > 2048 || !component || typeof component !== "object" || Array.isArray(component))
        fail("CycloneDX 组件结构或数量无效");
      const row = mavenCoordinate(component.purl);
      if (row) rows.set(component.purl, { purl: component.purl, ...row });
      if (nested && component.components !== undefined) visit(component.components, depth + 1);
    }
  }
  visit(bom.components, 0);
  return {
    topLevelComponents: bom.components.length,
    visitedComponents: visited,
    maven: [...rows.values()].sort((left, right) =>
      left.purl < right.purl ? -1 : left.purl > right.purl ? 1 : 0,
    ),
  };
}

/** 使用原有固定库存摘要核对本轮实际许可原文和官方 SBOM，不推断许可选择。 */
export function reviewSparkplugRiskMaterials(files, inventory) {
  if (!(files instanceof Map) || files.size !== SPARKPLUG_RISK_MATERIALS.length)
    fail("固定风险材料集合无效");
  const materials = SPARKPLUG_RISK_MATERIALS.map((path) => {
    const bytes = files.get(path);
    const expected = inventory.filter((item) => item.path === path);
    if (
      expected.length !== 1 ||
      !Buffer.isBuffer(bytes) ||
      bytes.length === 0 ||
      bytes.length > MAX_OUTPUT ||
      bytes.length !== expected[0].size ||
      digest(bytes) !== expected[0].sha256
    )
      fail("固定风险材料长度或摘要不匹配");
    return { path, size: bytes.length, sha256: expected[0].sha256, text: decode(bytes) };
  });
  const official = projectSparkplugMavenBom(
    parseJson(materials[0].text, "官方 SBOM 格式无效"),
    false,
  );
  if (official.topLevelComponents !== 58 || official.maven.length === 0)
    fail("官方 SBOM 与已验收组件数量不一致");
  return {
    official,
    licenseMaterials: materials.slice(1),
    officialBomSha256: materials[0].sha256,
  };
}

function verifyIdentity(image) {
  if (image?.imageId !== IMAGE_ID || image.platformManifestDigest !== MANIFEST)
    fail("固定组合镜像身份不匹配");
}

/** 扫描别名只用于本地解析，不能替代固定镜像身份。 */
function verifyScanAlias(run) {
  const id = checked(
    run,
    ["image", "inspect", "--format", "{{.Id}}", SCAN_ALIAS],
    "扫描别名身份查询",
  ).stdout.trim();
  if (id !== IMAGE_ID) fail("扫描别名指向非固定组合镜像");
}

/** 独占本机实验期间仅创建缺失的固定名称；绝不主动覆盖已有别名或删除镜像。 */
function prepareScanAlias(run) {
  const existing = checked(
    run,
    [
      "image",
      "ls",
      "--all",
      "--filter",
      "reference=" + SCAN_ALIAS,
      "--format",
      "{{.Repository}}:{{.Tag}}",
    ],
    "扫描别名存在性查询",
  ).stdout.trim();
  if (existing && existing !== SCAN_ALIAS) fail("扫描别名列表结果无效");
  if (!existing) checked(run, ["image", "tag", IMAGE_ID, SCAN_ALIAS], "固定本地扫描别名创建");
  verifyScanAlias(run);
  return !existing;
}

/** 仅针对实际固定组合镜像的 Maven 组件取证，不扫描基础 JRE 软件包，不签发启动授权。 */
export async function collectSparkplugJavaRiskEvidence(run, inspectImage, materials) {
  verifyIdentity(await inspectImage(run));
  const architecture = checked(
    run,
    ["info", "--format", "{{.Architecture}}"],
    "引擎架构查询",
  ).stdout.trim();
  if (!["amd64", "x86_64"].includes(architecture)) fail("仅允许 Linux AMD64 引擎");
  const scannerVersion = checked(run, ["scout", "version"], "扫描器版本查询").stdout.trim();
  if (!scannerVersion || scannerVersion.length > 4096) fail("扫描器版本证据无效");
  const startedAt = new Date().toISOString();
  const scanAliasCreated = prepareScanAlias(run);
  const sbom = checked(
    run,
    ["scout", "sbom", "--format", "cyclonedx", "--platform", "linux/amd64", IMAGE],
    "组合镜像 SBOM 读取",
    [0],
    300000,
    MAX_SBOM_OUTPUT,
  ).stdout;
  const projected = projectSparkplugMavenBom(parseJson(sbom, "组合镜像 SBOM 格式无效"));
  const recognized = projected.maven.filter((item) => !item.pomOnly);
  if (recognized.length === 0) fail("扫描器未识别任何 Maven 非 POM 组件");
  const recognizedCoordinates = new Set(recognized.map((item) => item.coordinate));
  const official = materials.official.maven.filter((item) => !item.pomOnly);
  const officialCoordinates = new Set(official.map((item) => item.coordinate));
  const missing = official.filter((item) => !recognizedCoordinates.has(item.coordinate));
  const extra = recognized.filter((item) => !officialCoordinates.has(item.coordinate));
  verifyScanAlias(run);
  const scan = checked(
    run,
    [
      "scout",
      "cves",
      "--exit-code",
      "--format",
      "packages",
      "--only-package-type",
      "maven",
      "--platform",
      "linux/amd64",
      IMAGE,
    ],
    "组合镜像 Maven 漏洞扫描",
    [0, 2],
    300000,
  );
  if (scan.status === 2 && !scan.stdout.trim()) fail("扫描发现缺少原始标准输出证据");
  verifyScanAlias(run);
  verifyIdentity(await inspectImage(run));
  return {
    status:
      scan.status === 2
        ? "SPARKPLUG_JAVA_SCAN_FINDINGS"
        : "SPARKPLUG_JAVA_SCAN_NO_FINDINGS_REPORTED",
    imageId: IMAGE_ID,
    platformManifestDigest: MANIFEST,
    platform: "linux/amd64",
    startedAt,
    completedAt: new Date().toISOString(),
    scannerVersion,
    scannerReference: IMAGE,
    scanAliasCreated,
    scanAliasRetained: true,
    scannerExitCode: scan.status,
    scanScope: "maven",
    historicalJreFindings: 260,
    historicalJreScanRepeated: false,
    officialBomSha256: materials.officialBomSha256,
    scoutBomSha256: digest(sbom),
    scoutBomBytes: Buffer.byteLength(sbom),
    scoutBomOutputLimit: MAX_SBOM_OUTPUT,
    officialTopLevelComponents: materials.official.topLevelComponents,
    officialMavenNonPom: official.length,
    scoutMavenNonPom: recognized.length,
    scoutMaven: projected.maven,
    missingOfficialCoordinates: missing,
    additionalRecognizedCoordinates: extra,
    scannerOutputSha256: digest(scan.stdout),
    scannerOutput: scan.stdout,
    licenseMaterials: materials.licenseMaterials,
    licenseMaterialReadVerified: true,
    licenseReviewComplete: false,
    imageSecurityVerified: false,
    riskAccepted: false,
    extensionCompatibilityVerified: false,
    runtimeIsolationVerified: false,
    startupAdmitted: false,
    brokerStarted: false,
  };
}

export function assertSparkplugRiskConfirmation(args, platform = process.platform) {
  if (
    platform !== "win32" ||
    !isDeepStrictEqual(args, ["--confirm-sparkplug-java-risk-review-with-local-alias"])
  )
    fail("必须在 Windows 使用唯一固定确认参数");
}

async function loadFixedMaterials(root) {
  const { readVerifiedSparkplugBrokerSources } = await import("./sparkplug-broker-source.mjs");
  const { readSparkplugZipFiles } = await import("./sparkplug-broker-build.mjs");
  const { SPARKPLUG_CANDIDATE_INVENTORY } = await import("./sparkplug-broker-content.mjs");
  const { brokerBytes, rbacBytes } = readVerifiedSparkplugBrokerSources(root);
  const prefix = "hivemq-ce-2026.5/";
  const brokerPaths = SPARKPLUG_RISK_MATERIALS.filter((path) => !path.startsWith(EXTENSION));
  const broker = readSparkplugZipFiles(
    brokerBytes,
    brokerPaths.map((path) => prefix + path),
  );
  const rbacPath = "hivemq-file-rbac-extension/LICENSE";
  const rbac = readSparkplugZipFiles(rbacBytes, [rbacPath]);
  const files = new Map(brokerPaths.map((path) => [path, broker.get(prefix + path)]));
  files.set(EXTENSION + "LICENSE", rbac.get(rbacPath));
  return reviewSparkplugRiskMaterials(files, SPARKPLUG_CANDIDATE_INVENTORY);
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    assertSparkplugRiskConfirmation(process.argv.slice(2));
    // 仅本次显式取证进程及其子进程绕过旧 SBOM 缓存，不清理全局缓存。
    process.env.DOCKER_SCOUT_NO_CACHE = "true";
    const { createLocalDockerRunner } = await import("./docker-opcua-lab.mjs");
    const { inspectFixedSparkplugImage } = await import("./sparkplug-broker-isolation.mjs");
    const { run } = createLocalDockerRunner();
    const materials = await loadFixedMaterials(resolve(import.meta.dirname, ".."));
    const report = await collectSparkplugJavaRiskEvidence(
      run,
      inspectFixedSparkplugImage,
      materials,
    );
    process.stdout.write(JSON.stringify(report) + "\n");
    process.exitCode = report.scannerExitCode;
  } catch (error) {
    process.stderr.write(
      (error instanceof SparkplugRiskEvidenceError
        ? error.message
        : "Sparkplug 组合镜像风险取证未完成，外部异常已脱敏") + "\n",
    );
    process.exitCode = 1;
  }
}
