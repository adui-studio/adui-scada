import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { join, resolve } from "node:path";
import { test } from "node:test";
import {
  bindNativeToolImageRisk,
  collectNativeToolImageRisk,
  compareNativeToolScannerComponents,
  projectNativeToolScannerBom,
} from "./gateway-trust-db-native-image-risk.mjs";

const imageId = "sha256:" + "1".repeat(64);
const archiveDigest = "sha256:" + "2".repeat(64);
const comparisonDigest = "3".repeat(64);
const archivePath = resolve(join("adui-native-export-Ab12Cd", "image.tar"));

/** @param {unknown} value 规范证据摘要 */
function sha(value) {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}

function fixture() {
  const components = [
    {
      name: "@scope/tool",
      version: "1.0.0",
      location: "slot/a",
      fileMatched: true,
      licenseEvidence: { declaration: { kind: "DECLARED", value: "MIT" } },
    },
    {
      name: "@scope/tool",
      version: "1.0.0",
      location: "slot/b",
      fileMatched: false,
      licenseEvidence: null,
    },
    {
      name: "missing",
      version: "2.0.0",
      location: "slot/c",
      fileMatched: true,
      licenseEvidence: { declaration: { kind: "DECLARED", value: "ISC" } },
    },
  ];
  const body = {
    schemaVersion: 1,
    scope: "NPM_INSTALLED_SLOTS_ONLY",
    packageFileComparisonSha256: comparisonDigest,
    components,
  };
  const evidence = {
    ...body,
    status: "GATEWAY_TRUST_NATIVE_TOOL_NPM_COMPONENT_EVIDENCE_COLLECTED",
    componentCount: 3,
    componentInventorySha256: sha(body),
    sbomComplete: false,
  };
  const archive = {
    imageId,
    archiveDigest,
    layerDigestsVerified: true,
    buildMetadataBound: true,
    actualInstallationRosterEnumerated: true,
    installationRosterEvidence: {
      actualSlotCount: 3,
      packageFileEvidence: {
        status: "GATEWAY_TRUST_NATIVE_TOOL_PACKAGE_FILES_COMPARED",
        packageFileComparisonSha256: comparisonDigest,
        npmComponentEvidence: evidence,
      },
    },
  };
  const bom = {
    bomFormat: "CycloneDX",
    components: [
      { purl: "pkg:npm/%40scope/tool@1.0.0", licenses: [{ license: { id: "MIT" } }] },
      { purl: "pkg:npm/extra@3.0.0", licenses: [{ expression: "MIT OR ISC" }] },
      { purl: "pkg:deb/debian/libc6@2.36", components: [{ name: "unclassified" }] },
    ],
  };
  return { archive, evidence, body, bom, binding: bindNativeToolImageRisk(archive) };
}

/** @param {ReturnType<typeof fixture>} f 合成内部及扫描器证据 @param {number} [exitCode] 漏洞扫描退出码 */
function scanner(f, exitCode = 2) {
  /** @type {string[][]} 真实传递命令参数记录 */
  const calls = [];
  /** @type {Parameters<typeof collectNativeToolImageRisk>[2]} 固定扫描命令替身 */
  const run = (args, show, timeout) => {
    calls.push([...args]);
    assert.equal(show, false);
    assert.ok(args[0] === "scout");
    if (args[1] === "version") return { status: 0, stdout: "v1.28.0", stderr: "" };
    assert.equal(timeout, 300000);
    assert.equal(args.at(-1), "archive://" + archivePath);
    if (args[1] === "sbom") return { status: 0, stdout: JSON.stringify(f.bom), stderr: "" };
    assert.equal(args[1], "cves");
    return { status: exitCode, stdout: exitCode === 2 ? "发现漏洞夹具" : "无发现夹具", stderr: "" };
  };
  return { calls, run };
}

void test("独立 CycloneDX 投影保留非 npm 和未分类组件，解码作用域坐标", () => {
  const f = fixture();
  const projected = projectNativeToolScannerBom(f.bom);
  assert.equal(projected.length, 4);
  assert.deepEqual(projected[0].npm, { name: "@scope/tool", version: "1.0.0" });
  assert.equal(projected[2].type, "deb");
  assert.equal(projected[3].type, "unclassified");
  const report = compareNativeToolScannerComponents(f.binding.components, projected);
  assert.equal(report.internalCoordinateCount, 2);
  assert.equal(report.scannerNpmCoordinateCount, 2);
  assert.deepEqual(report.scannerExtraNpmCoordinates, ['["extra","3.0.0"]']);
  assert.equal(report.missingScannerSlotCount, 1);
  assert.deepEqual(
    report.slots.map((row) => row.licenseComparison),
    ["EXACT_TEXT_MATCH", "UNAVAILABLE", "UNAVAILABLE"],
  );
  assert.equal(report.coordinateMatchIsFileIdentity, false);
});

void test("重复扫描坐标保留数量，许可冲突、差异与不支持声明不伪造等价", () => {
  const f = fixture();
  const duplicate = {
    purl: "pkg:npm/%40scope/tool@1.0.0?repository_url=https%3A%2F%2Fexample.test",
    licenses: [{ license: { id: "ISC" } }],
  };
  const report = (/** @type {unknown[]} */ components) =>
    compareNativeToolScannerComponents(
      f.binding.components,
      projectNativeToolScannerBom({ bomFormat: "CycloneDX", components }),
    );
  assert.equal(report([duplicate]).slots[0].licenseComparison, "TEXT_DIFFERENT");
  const ambiguous = report([duplicate, f.bom.components[0]]).slots[0];
  assert.equal(ambiguous.scannerComponentCount, 2);
  assert.equal(ambiguous.licenseComparison, "SCANNER_AMBIGUOUS");
  assert.equal(
    report([{ ...duplicate, licenses: [{ license: { id: "MIT" } }, { expression: "ISC" }] }])
      .slots[0].licenseComparison,
    "UNAVAILABLE",
  );
});

void test("扫描器非法标识、错误格式、空组件及超预算递归拒绝", () => {
  for (const purl of [
    "pkg:npm/%ZZ@1.0.0",
    "pkg:npm/../tool@1.0.0",
    "pkg:npm/tool@wrong",
    "pkg:npm/tool@1.0.0\n",
    "https://example.test",
  ]) {
    assert.throws(
      () => projectNativeToolScannerBom({ bomFormat: "CycloneDX", components: [{ purl }] }),
      /扫描器组件标识|npm 组件/u,
    );
  }
  assert.throws(
    () => projectNativeToolScannerBom({ bomFormat: "SPDX", components: [] }),
    /SBOM 格式/u,
  );
  assert.throws(
    () => projectNativeToolScannerBom({ bomFormat: "CycloneDX", components: [] }),
    /组件为空/u,
  );
  /** @type {unknown} 深度超限夹具 */
  let row = { name: "leaf" };
  for (let index = 0; index < 10; index++) row = { components: [row] };
  assert.throws(
    () => projectNativeToolScannerBom({ bomFormat: "CycloneDX", components: [row] }),
    /组件深度/u,
  );
  assert.throws(
    () =>
      projectNativeToolScannerBom({
        bomFormat: "CycloneDX",
        components: Array.from({ length: 20001 }, () => ({})),
      }),
    /组件数量/u,
  );
});

void test("同次组件摘要、范围和镜像身份必须在扫描前绑定", () => {
  const f = fixture();
  assert.equal(f.binding.imageId, imageId);
  assert.equal(f.binding.componentInventorySha256, f.evidence.componentInventorySha256);
  assert.throws(
    () => bindNativeToolImageRisk({ ...f.archive, imageId: "latest" }),
    /同次镜像身份/u,
  );
  assert.throws(
    () => bindNativeToolImageRisk({ ...f.archive, layerDigestsVerified: false }),
    /同次镜像身份/u,
  );
  f.evidence.components[0].name = "changed";
  assert.throws(() => bindNativeToolImageRisk(f.archive), /组件摘要/u);
});

void test("同次归档扫描严格固定参数、两类退出结果及文本摘要，仍拒绝完整准入", () => {
  for (const exitCode of [0, 2]) {
    const f = fixture();
    const s = scanner(f, exitCode);
    let checks = 0;
    const report = collectNativeToolImageRisk(f.binding, archivePath, s.run, () => {
      checks++;
    });
    assert.equal(checks, 3);
    assert.deepEqual(s.calls, [
      ["scout", "version"],
      [
        "scout",
        "sbom",
        "--format",
        "cyclonedx",
        "--platform",
        "linux/amd64",
        "archive://" + archivePath,
      ],
      [
        "scout",
        "cves",
        "--exit-code",
        "--format",
        "packages",
        "--platform",
        "linux/amd64",
        "archive://" + archivePath,
      ],
      ["scout", "version"],
    ]);
    assert.equal(report.archiveDigest, archiveDigest);
    assert.equal(report.scannerExitCode, exitCode);
    assert.equal(
      report.scannerBomTextSha256,
      createHash("sha256").update(report.scannerBomText).digest("hex"),
    );
    assert.equal(
      report.scannerFindingsTextSha256,
      createHash("sha256").update(report.scannerFindingsText).digest("hex"),
    );
    assert.equal(report.archiveBytesRechecked, true);
    for (const value of [
      report.sbomComplete,
      report.licenseReviewComplete,
      report.vulnerabilityReviewComplete,
      report.supplyChainVerified,
      report.imageSecurityVerified,
      report.startupAdmitted,
      report.databaseAdmissionPassed,
      report.productionAdmitted,
    ])
      assert.equal(value, false);
  }
});

void test("任意文件路径、扫描异常退出及缺少漏洞证据均拒绝", () => {
  const f = fixture();
  const s = scanner(f);
  assert.throws(
    () => collectNativeToolImageRisk(f.binding, "image.tar", s.run, () => {}),
    /固定临时归档路径/u,
  );
  assert.deepEqual(s.calls, []);
  assert.throws(
    () => collectNativeToolImageRisk(f.binding, archivePath, scanner(f, 1).run, () => {}),
    /完整范围漏洞扫描/u,
  );
  assert.throws(
    () =>
      collectNativeToolImageRisk(
        f.binding,
        archivePath,
        (args, show, timeout) =>
          args[1] === "cves" ? { status: 2, stdout: "", stderr: "" } : s.run(args, show, timeout),
        () => {},
      ),
    /漏洞发现缺少输出/u,
  );
});

void test("SBOM 或漏洞输出超限和归档漂移阻止后续扫描或报告", () => {
  const f = fixture();
  const s = scanner(f);
  assert.throws(
    () =>
      collectNativeToolImageRisk(
        f.binding,
        archivePath,
        (args, show, timeout) =>
          args[1] === "sbom"
            ? { status: 0, stdout: "x".repeat(8 * 1024 * 1024 + 1), stderr: "" }
            : s.run(args, show, timeout),
        () => {},
      ),
    /独立 SBOM 查询/u,
  );
  assert.throws(
    () =>
      collectNativeToolImageRisk(
        f.binding,
        archivePath,
        (args, show, timeout) =>
          args[1] === "cves"
            ? { status: 2, stdout: "x".repeat(1024 * 1024 + 1), stderr: "" }
            : s.run(args, show, timeout),
        () => {},
      ),
    /完整范围漏洞扫描/u,
  );
  const drift = scanner(f);
  let checks = 0;
  assert.throws(
    () =>
      collectNativeToolImageRisk(f.binding, archivePath, drift.run, () => {
        if (++checks === 2) throw new Error("归档漂移");
      }),
    /归档漂移/u,
  );
  assert.equal(
    drift.calls.some((args) => args[1] === "cves"),
    false,
  );
});

void test("扫描期间组件或扫描器版本漂移拒绝", () => {
  const f = fixture();
  const s = scanner(f);
  let versions = 0;
  assert.throws(
    () =>
      collectNativeToolImageRisk(
        f.binding,
        archivePath,
        (args, show, timeout) => {
          if (args[1] === "version" && ++versions === 2)
            return { status: 0, stdout: "changed", stderr: "" };
          return s.run(args, show, timeout);
        },
        () => {},
      ),
    /扫描期间证据变化/u,
  );
  assert.throws(
    () =>
      collectNativeToolImageRisk(f.binding, archivePath, s.run, () => {
        f.binding.components[0].name = "changed";
      }),
    /扫描期间证据变化/u,
  );
});

void test("原生镜像风险入口拒绝全部三十三个 ASCII 控制字符且不调用扫描器", () => {
  const f = fixture();
  const s = scanner(f);
  for (const code of [...Array.from({ length: 32 }, (_, index) => index), 127]) {
    const invalid = resolve(
      "非法" + String.fromCharCode(code) + "目录",
      "adui-native-export-Ab12Cd",
      "image.tar",
    );
    assert.throws(
      () => collectNativeToolImageRisk(f.binding, invalid, s.run, () => {}),
      /固定临时归档路径/u,
    );
  }
  assert.deepEqual(s.calls, []);
});
