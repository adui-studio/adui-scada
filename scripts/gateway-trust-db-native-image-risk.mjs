import { createHash } from "node:crypto";
import { basename, dirname, isAbsolute } from "node:path";
import { isDeepStrictEqual } from "node:util";

const digestPattern = /^sha256:[a-f0-9]{64}$/u;
const shaPattern = /^[a-f0-9]{64}$/u;
const bomLimit = 8 * 1024 * 1024;
const outputLimit = 1024 * 1024;

/** @param {string} reason 固定脱敏阶段 @returns {never} 拒绝取证 */
function fail(reason) {
  throw new Error("可信采集原生工具镜像风险取证失败：" + reason);
}

/** @param {unknown} value 待核验记录 @returns {value is Record<string, unknown>} 对象形状 */
function record(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** @param {unknown} value 有限扫描器字段 @param {number} limit 字符上限 @returns {value is string} 安全文本 */
function safe(value, limit) {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    value.length <= limit &&
    /^[\x20-\x7e]+$/u.test(value) &&
    value.trim() === value
  );
}

/** @param {string} value 原始文本或规范证据 */
function sha(value) {
  return createHash("sha256").update(value).digest("hex");
}

/** @param {unknown} value 扫描器许可声明 */
function scannerLicense(value) {
  if (value === undefined || (Array.isArray(value) && value.length === 0))
    return { kind: "MISSING", value: null };
  if (!Array.isArray(value) || value.length !== 1 || !record(value[0]))
    return { kind: "UNSUPPORTED", value: null };
  const choice = value[0];
  const expression = choice.expression;
  const license = choice.license;
  const text =
    expression === undefined && record(license)
      ? (license.id ?? license.name)
      : license === undefined
        ? expression
        : null;
  return safe(text, 256) && /^[a-zA-Z0-9 .+()_-]+$/u.test(text)
    ? { kind: "DECLARED", value: text }
    : { kind: "UNSUPPORTED", value: null };
}

/** @param {string} purl 扫描器 npm PURL */
function npmCoordinate(purl) {
  const match = /^pkg:npm\/([^?#]+)@([^@/?#]+)(?:\?[^#]+)?(?:#.+)?$/u.exec(purl);
  if (!match) fail("npm 组件标识格式");
  let name;
  let version;
  try {
    name = decodeURIComponent(match[1]);
    version = decodeURIComponent(match[2]);
  } catch {
    fail("npm 组件标识编码");
  }
  if (
    name.length > 214 ||
    !/^(?:@[a-z0-9_.-]+\/)?[a-z0-9_.-]+$/u.test(name) ||
    name.split("/").some((part) => part === "." || part === "..") ||
    version.length > 128 ||
    !/^[0-9]+\.[0-9]+\.[0-9]+(?:[-+][a-zA-Z0-9.+-]+)?$/u.test(version)
  )
    fail("npm 组件名称或版本");
  return { name, version };
}

/** 仅投影 CycloneDX 组件，不声明完整 Schema、依赖关系或扫描器覆盖率。
 * @param {unknown} bom 扫描器 JSON 对象
 */
export function projectNativeToolScannerBom(bom) {
  if (!record(bom) || bom.bomFormat !== "CycloneDX" || !Array.isArray(bom.components))
    fail("扫描器 SBOM 格式");
  /** @type {{purl: string|null, type: string, npm: ReturnType<typeof npmCoordinate>|null, license: ReturnType<typeof scannerLicense>}[]} 有序组件记录 */
  const components = [];
  /** @param {unknown} rows 组件数组 @param {number} depth 当前深度 */
  function visit(rows, depth) {
    if (!Array.isArray(rows) || depth > 8) fail("扫描器组件深度或结构");
    for (const row of rows) {
      if (!record(row) || components.length >= 20000) fail("扫描器组件数量或结构");
      const purl = row.purl;
      if (purl !== undefined && (!safe(purl, 1024) || !/^pkg:[a-z0-9.+-]+\/[^\s]+$/u.test(purl)))
        fail("扫描器组件标识");
      const type = typeof purl === "string" ? purl.slice(4, purl.indexOf("/")) : "unclassified";
      components.push({
        purl: typeof purl === "string" ? purl : null,
        type,
        npm: type === "npm" && typeof purl === "string" ? npmCoordinate(purl) : null,
        license: scannerLicense(row.licenses),
      });
      if (row.components !== undefined) visit(row.components, depth + 1);
    }
  }
  visit(bom.components, 0);
  if (!components.length) fail("扫描器组件为空");
  return components;
}

/** @typedef {{name: string, version: string, location: string, fileMatched: boolean, licenseEvidence: {declaration: {kind: string, value: string|null}}|null}} InternalComponent 内部已封存槽位 */
/** @param {readonly InternalComponent[]} internal 同次内部组件 @param {ReturnType<typeof projectNativeToolScannerBom>} scanner 独立扫描器组件 */
export function compareNativeToolScannerComponents(internal, scanner) {
  if (internal.length === 0 || internal.length > 3000) fail("内部组件范围");
  const key = (/** @type {{name: string, version: string}} */ row) =>
    JSON.stringify([row.name, row.version]);
  const localKeys = new Set(internal.map(key));
  const locations = new Set();
  /** @type {Map<string, ReturnType<typeof projectNativeToolScannerBom>>} 扫描器 npm 坐标组 */
  const groups = new Map();
  /** @type {Map<string, number>} 扫描器组件生态计数 */
  const types = new Map();
  for (const row of scanner) {
    types.set(row.type, (types.get(row.type) ?? 0) + 1);
    if (row.npm) {
      const coordinate = key(row.npm);
      const list = groups.get(coordinate) ?? [];
      list.push(row);
      groups.set(coordinate, list);
    }
  }
  const slots = internal.map((row) => {
    if (!safe(row.location, 16384) || locations.has(row.location)) fail("内部组件槽位身份");
    locations.add(row.location);
    const found = groups.get(key(row)) ?? [];
    const localLicense = row.licenseEvidence?.declaration;
    const declarations = new Set(found.map((item) => JSON.stringify(item.license)));
    let licenseComparison = "UNAVAILABLE";
    if (found.length && row.fileMatched && localLicense?.kind === "DECLARED") {
      if (declarations.size !== 1) licenseComparison = "SCANNER_AMBIGUOUS";
      else if (found[0].license.kind === "DECLARED")
        licenseComparison =
          found[0].license.value === localLicense.value ? "EXACT_TEXT_MATCH" : "TEXT_DIFFERENT";
    }
    return {
      location: row.location,
      name: row.name,
      version: row.version,
      scannerCoordinatePresent: found.length > 0,
      scannerComponentCount: found.length,
      licenseComparison,
    };
  });
  const compare = (/** @type {string} */ a, /** @type {string} */ b) =>
    a < b ? -1 : a > b ? 1 : 0;
  return {
    slots,
    internalCoordinateCount: localKeys.size,
    scannerNpmCoordinateCount: groups.size,
    scannerExtraNpmCoordinates: [...groups.keys()]
      .filter((coordinate) => !localKeys.has(coordinate))
      .sort(compare),
    missingScannerSlotCount: slots.filter((row) => !row.scannerCoordinatePresent).length,
    scannerEcosystemCounts: [...types].sort(([a], [b]) => compare(a, b)),
    coordinateMatchIsFileIdentity: false,
    licenseExpressionEquivalenceVerified: false,
  };
}

/** @typedef {{status: number|null, stdout: string, stderr: string, error?: unknown}} CommandResult 子进程结果 */
/** @typedef {(args: string[], show: boolean, timeout: number) => CommandResult} ScanRunner 固定本机命令端口 */
/** @param {ScanRunner} run 本机端口 @param {string[]} args 固定参数 @param {string} stage 固定阶段 @param {number[]} allowed 允许退出码 @param {number} limit 文本字节预算 */
function checked(run, args, stage, allowed = [0], limit = outputLimit) {
  let result;
  try {
    result = run(args, false, args[0] === "scout" && args[1] !== "version" ? 300000 : 30000);
  } catch {
    fail(stage);
  }
  if (
    !result ||
    result.error ||
    !allowed.includes(result.status ?? -1) ||
    typeof result.stdout !== "string" ||
    typeof result.stderr !== "string" ||
    Buffer.byteLength(result.stdout) > limit ||
    Buffer.byteLength(result.stderr) > limit
  )
    fail(stage);
  return result;
}

/** @typedef {{imageId: string, archiveDigest: string, componentInventorySha256: string, components: readonly InternalComponent[]}} ImageBinding 同次内部审核绑定 */

/** @param {unknown} value 同次已核验归档报告 @returns {ImageBinding} 固定扫描绑定 */
export function bindNativeToolImageRisk(value) {
  if (
    !record(value) ||
    typeof value.imageId !== "string" ||
    !digestPattern.test(value.imageId) ||
    typeof value.archiveDigest !== "string" ||
    !digestPattern.test(value.archiveDigest) ||
    value.layerDigestsVerified !== true ||
    value.buildMetadataBound !== true ||
    value.actualInstallationRosterEnumerated !== true
  )
    fail("同次镜像身份");
  const roster = value.installationRosterEvidence;
  const files = record(roster) ? roster.packageFileEvidence : null;
  const evidence = record(files) ? files.npmComponentEvidence : null;
  if (
    !record(roster) ||
    !record(files) ||
    files.status !== "GATEWAY_TRUST_NATIVE_TOOL_PACKAGE_FILES_COMPARED" ||
    typeof files.packageFileComparisonSha256 !== "string" ||
    !shaPattern.test(files.packageFileComparisonSha256) ||
    !record(evidence) ||
    evidence.status !== "GATEWAY_TRUST_NATIVE_TOOL_NPM_COMPONENT_EVIDENCE_COLLECTED" ||
    evidence.schemaVersion !== 1 ||
    evidence.scope !== "NPM_INSTALLED_SLOTS_ONLY" ||
    evidence.sbomComplete !== false ||
    !Array.isArray(evidence.components) ||
    evidence.components.length !== roster.actualSlotCount ||
    evidence.components.length !== evidence.componentCount ||
    evidence.components.length === 0 ||
    evidence.components.length > 3000 ||
    evidence.packageFileComparisonSha256 !== files.packageFileComparisonSha256 ||
    typeof evidence.componentInventorySha256 !== "string" ||
    !shaPattern.test(evidence.componentInventorySha256)
  )
    fail("缺少同次组件证据");
  const body = {
    schemaVersion: 1,
    scope: evidence.scope,
    packageFileComparisonSha256: evidence.packageFileComparisonSha256,
    components: evidence.components,
  };
  if (sha(JSON.stringify(body)) !== evidence.componentInventorySha256) fail("同次组件摘要不一致");
  /** @type {InternalComponent[]} 有限组件投影 */
  const components = evidence.components.map((row) => {
    if (
      !record(row) ||
      !safe(row.name, 214) ||
      !safe(row.version, 128) ||
      !safe(row.location, 16384) ||
      typeof row.fileMatched !== "boolean"
    )
      fail("同次组件形状");
    const license = row.licenseEvidence;
    if (license === null) {
      if (row.fileMatched) fail("已匹配组件缺少许可投影");
      return {
        name: row.name,
        version: row.version,
        location: row.location,
        fileMatched: false,
        licenseEvidence: null,
      };
    }
    const declaration = record(license) ? license.declaration : null;
    if (
      !row.fileMatched ||
      !record(declaration) ||
      typeof declaration.kind !== "string" ||
      !(declaration.value === null || safe(declaration.value, 256))
    )
      fail("同次许可声明形状");
    return {
      name: row.name,
      version: row.version,
      location: row.location,
      fileMatched: row.fileMatched,
      licenseEvidence: { declaration: { kind: declaration.kind, value: declaration.value } },
    };
  });
  return {
    imageId: value.imageId,
    archiveDigest: value.archiveDigest,
    componentInventorySha256: evidence.componentInventorySha256,
    components,
  };
}

/** @param {string} value 待核验的归档路径。 */
function hasArchiveControlCharacter(value) {
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    if (code <= 0x1f || code === 0x7f) return true;
  }
  return false;
}

/** @param {ImageBinding} binding 同次内部审核结果 @param {string} archivePath 原导出器独占临时归档 @param {ScanRunner} run 固定本机扫描端口 @param {() => void} recheck 原始归档字节复验端口 */
export function collectNativeToolImageRisk(binding, archivePath, run, recheck) {
  if (
    !digestPattern.test(binding.imageId) ||
    !digestPattern.test(binding.archiveDigest) ||
    !shaPattern.test(binding.componentInventorySha256)
  )
    fail("同次镜像或组件摘要");
  if (
    !isAbsolute(archivePath) ||
    hasArchiveControlCharacter(archivePath) ||
    basename(archivePath) !== "image.tar" ||
    !/^adui-native-export-[a-zA-Z0-9]{6}$/u.test(basename(dirname(archivePath)))
  )
    fail("固定临时归档路径");
  const bound = structuredClone(binding);
  const reference = "archive://" + archivePath;
  const scannerVersion = checked(run, ["scout", "version"], "扫描器版本").stdout.trim();
  if (!scannerVersion || scannerVersion.length > 4096) fail("扫描器版本证据");
  const startedAt = new Date().toISOString();
  recheck();
  const bom = checked(
    run,
    ["scout", "sbom", "--format", "cyclonedx", "--platform", "linux/amd64", reference],
    "独立 SBOM 查询",
    [0],
    bomLimit,
  ).stdout;
  recheck();
  let parsed;
  try {
    parsed = JSON.parse(bom);
  } catch {
    fail("独立 SBOM JSON 格式");
  }
  const projected = projectNativeToolScannerBom(parsed);
  const comparison = compareNativeToolScannerComponents(bound.components, projected);
  const scan = checked(
    run,
    [
      "scout",
      "cves",
      "--exit-code",
      "--format",
      "packages",
      "--platform",
      "linux/amd64",
      reference,
    ],
    "完整范围漏洞扫描",
    [0, 2],
  );
  recheck();
  if (scan.status === 2 && !scan.stdout.trim()) fail("漏洞发现缺少输出");
  if (
    checked(run, ["scout", "version"], "扫描器版本后置复核").stdout.trim() !== scannerVersion ||
    !isDeepStrictEqual(binding, bound)
  )
    fail("扫描期间证据变化");
  const evidence = {
    imageId: bound.imageId,
    archiveDigest: bound.archiveDigest,
    componentInventorySha256: bound.componentInventorySha256,
    startedAt,
    completedAt: new Date().toISOString(),
    scannerVersion,
    scannerReferenceKind: "DOCKER_SAVE_ARCHIVE",
    scannerExitCode: scan.status,
    scannerBomTextSha256: sha(bom),
    scannerBomTextBytes: Buffer.byteLength(bom),
    scannerFindingsTextSha256: sha(scan.stdout),
    scannerFindingsTextBytes: Buffer.byteLength(scan.stdout),
    comparison,
  };
  return Object.freeze({
    ...evidence,
    status:
      scan.status === 2
        ? "GATEWAY_TRUST_NATIVE_TOOL_SCAN_FINDINGS"
        : "GATEWAY_TRUST_NATIVE_TOOL_SCAN_NO_FINDINGS_REPORTED",
    scanEvidenceSha256: sha(JSON.stringify(evidence)),
    scannerBomText: bom,
    scannerFindingsText: scan.stdout,
    archiveBytesRechecked: true,
    sbomComplete: false,
    licenseReviewComplete: false,
    vulnerabilityReviewComplete: false,
    supplyChainVerified: false,
    sourceAuthenticated: false,
    imageSecurityVerified: false,
    startupAdmitted: false,
    databaseAdmissionPassed: false,
    databaseWriteAdmitted: false,
    productionAdmitted: false,
  });
}
