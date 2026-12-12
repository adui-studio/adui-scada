import { createHash } from "node:crypto";

const shaPattern = /^[a-f0-9]{64}$/u;
const filePattern = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/u;
const noticePattern = /^(?:licen[cs]e|copying|notice|copyright)(?:[._-][a-zA-Z0-9._-]*)?$/iu;
const reportLimit = 16 * 1024 * 1024;

/** @typedef {{kind: "MISSING"|"UNSUPPORTED"|"DECLARED"|"UNLICENSED"|"FILE_REFERENCE", value: string|null, reference: string|null}} LicenseDeclaration 原始声明的有限投影 */
/** @typedef {{location: string, name: string, version: string, snapshot: string|null, digest: string, licenseDeclaration?: LicenseDeclaration}} ComponentRow 同次实际槽位 */
/** @typedef {{integrity: string, patchHash: string|null}} LockIdentity 独立锁身份 */
/** @typedef {{archiveSha256: string, inventorySha256: string}} OriginalIdentity 独立原件身份 */
/** @typedef {{inventorySha256: string, entries: readonly {path: string, kind: string, size: number, sha256: string|null}[]}} MatchedInventory 已通过完整包文件比较的预期清单 */

/** @param {string} reason 固定脱敏阶段 @returns {never} 拒绝交付 */
function fail(reason) {
  throw new Error("可信采集原生工具组件取证失败：" + reason);
}

/** 仅投影声明，不解释 SPDX 语义、不访问 URL 或文件路径。
 * @param {Record<string, unknown>} manifest 已按实际清单摘要核验的对象
 * @returns {Readonly<LicenseDeclaration>} 有限声明证据
 */
export function projectNativeToolLicenseDeclaration(manifest) {
  /** @param {LicenseDeclaration["kind"]} kind 声明类型 @param {string|null} value 有限原文 @param {string|null} reference 安全根文件名 */
  const result = (kind, value = null, reference = null) =>
    Object.freeze({ kind, value, reference });
  if (Object.hasOwn(manifest, "licenses")) return result("UNSUPPORTED");
  if (!Object.hasOwn(manifest, "license")) return result("MISSING");
  const value = manifest.license;
  if (
    typeof value !== "string" ||
    value.length === 0 ||
    value.length > 256 ||
    value.trim() !== value
  )
    return result("UNSUPPORTED");
  if (value === "UNLICENSED") return result("UNLICENSED", value);
  if (value.startsWith("SEE LICENSE IN ")) {
    const reference = value.slice(15);
    return filePattern.test(reference)
      ? result("FILE_REFERENCE", value, reference)
      : result("UNSUPPORTED");
  }
  if (!/^[a-zA-Z0-9 .+()_-]+$/u.test(value) || !/[a-zA-Z0-9]/u.test(value))
    return result("UNSUPPORTED");
  return result("DECLARED", value);
}

/** 只在同次完整文件匹配后取证；未知、未绑定、缺失原件槽位不提升许可证可信度。
 * @param {ComponentRow} row 实际安装槽位
 * @param {string} comparison 同次文件比较分类
 * @param {LockIdentity|undefined} node 独立绑定的锁节点
 * @param {OriginalIdentity|null|undefined} original 独立原件
 * @param {MatchedInventory|undefined} matched 已匹配的预期清单
 */
export function projectNativeToolComponent(row, comparison, node, original, matched) {
  const fileMatched = comparison === "MATCHED_UNPATCHED" || comparison === "MATCHED_FIXED_PATCH";
  if (
    !/^sha256:[a-f0-9]{64}$/u.test(row.digest) ||
    fileMatched !== (matched !== undefined) ||
    (row.snapshot === null) !== (node === undefined) ||
    (comparison === "UNBOUND") !== (row.snapshot === null) ||
    ![
      "UNBOUND",
      "ORIGINAL_MISSING",
      "PATCH_PENDING",
      "MATCHED_UNPATCHED",
      "MATCHED_FIXED_PATCH",
    ].includes(comparison) ||
    (fileMatched && (!original || !node || !matched || !shaPattern.test(matched.inventorySha256)))
  )
    fail("组件分类或摘要");
  if (
    (comparison === "UNBOUND" && original !== undefined) ||
    (comparison === "ORIGINAL_MISSING" && (original !== null || node?.patchHash !== null)) ||
    (comparison === "PATCH_PENDING" && (!node?.patchHash || original === undefined)) ||
    (comparison === "MATCHED_UNPATCHED" &&
      (node?.patchHash !== null || matched?.inventorySha256 !== original?.inventorySha256)) ||
    (comparison === "MATCHED_FIXED_PATCH" && !node?.patchHash)
  )
    fail("组件原件及补丁分类");
  if (
    original &&
    (!shaPattern.test(original.archiveSha256) || !shaPattern.test(original.inventorySha256))
  )
    fail("组件原件摘要");
  /** @type {{declaration: Readonly<LicenseDeclaration>, referencedFilePresent: boolean|null, files: readonly Readonly<{path: string, size: number, sha256: string}>[]}|null} 已绑定的许可材料 */
  let licenseEvidence = null;
  if (matched && row.licenseDeclaration) {
    const declaration = Object.freeze({ ...row.licenseDeclaration });
    const manifest = matched.entries.find((entry) => entry.path === "package.json");
    if (manifest?.kind !== "file" || manifest.sha256 !== row.digest.slice(7))
      fail("许可声明清单身份");
    /** @type {{path: string, size: number, sha256: string}[]} 根目录许可文件候选 */
    const files = [];
    for (const entry of matched.entries) {
      if (
        entry.kind !== "file" ||
        !filePattern.test(entry.path) ||
        !(noticePattern.test(entry.path) || entry.path === declaration.reference)
      )
        continue;
      if (
        files.length >= 32 ||
        typeof entry.sha256 !== "string" ||
        !shaPattern.test(entry.sha256) ||
        !Number.isSafeInteger(entry.size) ||
        entry.size < 0
      )
        fail("许可文件证据预算或身份");
      files.push({ path: entry.path, size: entry.size, sha256: entry.sha256 });
    }
    files.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
    licenseEvidence = Object.freeze({
      declaration,
      referencedFilePresent:
        declaration.reference === null
          ? null
          : files.some((entry) => entry.path === declaration.reference),
      files: Object.freeze(files.map((entry) => Object.freeze(entry))),
    });
  }
  return Object.freeze({
    location: row.location,
    name: row.name,
    version: row.version,
    snapshot: row.snapshot,
    manifestSha256: row.digest.slice(7),
    comparison,
    fileMatched,
    integrity: node?.integrity ?? null,
    patchHash: node?.patchHash ?? null,
    originalArchiveSha256: original?.archiveSha256 ?? null,
    originalInventorySha256: original?.inventorySha256 ?? null,
    matchedInventorySha256: matched?.inventorySha256 ?? null,
    licenseEvidence,
  });
}

/** 限定 npm 槽位的内部 SBOM 输入证据，不声明标准 SBOM、完整镜像或许可证合规。
 * @param {readonly ReturnType<typeof projectNativeToolComponent>[]} components 同次有序组件
 * @param {string} comparisonSha256 同次包文件比较摘要
 */
export function sealNativeToolComponentInventory(components, comparisonSha256) {
  if (!shaPattern.test(comparisonSha256) || components.length === 0 || components.length > 3000)
    fail("组件名册范围");
  let bytes = 0;
  let previous = "";
  for (const component of components) {
    if (
      component.location <= previous ||
      (bytes += Buffer.byteLength(JSON.stringify(component))) > reportLimit
    )
      fail("组件顺序或累计预算");
    previous = component.location;
  }
  const matchedComponentCount = components.filter((row) => row.fileMatched).length;
  const licenseEvidenceCount = components.filter((row) => row.licenseEvidence !== null).length;
  const body = Object.freeze({
    schemaVersion: 1,
    scope: "NPM_INSTALLED_SLOTS_ONLY",
    packageFileComparisonSha256: comparisonSha256,
    components: Object.freeze([...components]),
  });
  return Object.freeze({
    ...body,
    status: "GATEWAY_TRUST_NATIVE_TOOL_NPM_COMPONENT_EVIDENCE_COLLECTED",
    componentInventorySha256: createHash("sha256").update(JSON.stringify(body)).digest("hex"),
    componentCount: components.length,
    matchedComponentCount,
    licenseEvidenceCount,
    unmatchedComponentCount: components.length - matchedComponentCount,
    licenseEvidenceUnavailableCount: components.length - licenseEvidenceCount,
    missingDeclarationCount: components.filter(
      (row) => row.licenseEvidence?.declaration.kind === "MISSING",
    ).length,
    unsupportedDeclarationCount: components.filter(
      (row) => row.licenseEvidence?.declaration.kind === "UNSUPPORTED",
    ).length,
    unlicensedDeclarationCount: components.filter(
      (row) => row.licenseEvidence?.declaration.kind === "UNLICENSED",
    ).length,
    missingReferencedFileCount: components.filter(
      (row) => row.licenseEvidence?.referencedFilePresent === false,
    ).length,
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
