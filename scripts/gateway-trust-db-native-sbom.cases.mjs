import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import {
  projectNativeToolComponent,
  projectNativeToolLicenseDeclaration,
  sealNativeToolComponentInventory,
} from "./gateway-trust-db-native-sbom.mjs";

const manifestSha256 = "1".repeat(64);
const inventorySha256 = "2".repeat(64);
const comparisonSha256 = "3".repeat(64);

/** @param {Record<string, unknown>} [manifest] 合成包清单声明 */
function fixture(manifest = { license: "SEE LICENSE IN terms.txt" }) {
  const row = {
    location: "workspace/node_modules/.pnpm/slot/node_modules/tool",
    name: "tool",
    version: "1.0.0",
    snapshot: "tool@1.0.0",
    digest: "sha256:" + manifestSha256,
    licenseDeclaration: projectNativeToolLicenseDeclaration(manifest),
  };
  const node = { integrity: "sha512-" + "A".repeat(86) + "==", patchHash: null };
  const original = { archiveSha256: "4".repeat(64), inventorySha256 };
  const matched = {
    inventorySha256,
    entries: [
      { path: "package.json", kind: "file", size: 42, sha256: manifestSha256 },
      { path: "terms.txt", kind: "file", size: 9, sha256: "5".repeat(64) },
      { path: "LICENSE-MIT", kind: "file", size: 10, sha256: "6".repeat(64) },
      { path: "NOTICE", kind: "file", size: 11, sha256: "7".repeat(64) },
      { path: "LICENSE", kind: "directory", size: 0, sha256: null },
      { path: "nested/LICENSE", kind: "file", size: 12, sha256: "8".repeat(64) },
    ],
  };
  /** @param {typeof row} [value] 同次槽位 */
  const run = (value = row) =>
    projectNativeToolComponent(value, "MATCHED_UNPATCHED", node, original, matched);
  return { row, node, original, matched, run };
}

void test("许可证声明保留有限原文而不宣称表达式有效", () => {
  const project = projectNativeToolLicenseDeclaration;
  assert.deepEqual(project({ license: "(MIT OR Apache-2.0)" }), {
    kind: "DECLARED",
    value: "(MIT OR Apache-2.0)",
    reference: null,
  });
  assert.deepEqual(project({}), { kind: "MISSING", value: null, reference: null });
  assert.equal(project({ license: "UNLICENSED" }).kind, "UNLICENSED");
  for (const manifest of [
    { license: { type: "MIT" } },
    { licenses: ["MIT"] },
    { license: "MIT", licenses: ["ISC"] },
    { license: "" },
    { license: "MIT\n" },
    { license: "https://example.com/license" },
    { license: "A".repeat(257) },
    { license: "SEE LICENSE IN ../LICENSE" },
    { license: "SEE LICENSE IN nested/LICENSE" },
    { license: "SEE LICENSE IN /etc/passwd" },
  ]) {
    assert.deepEqual(project(manifest), { kind: "UNSUPPORTED", value: null, reference: null });
  }
  assert.deepEqual(project({ license: "SEE LICENSE IN terms.txt" }), {
    kind: "FILE_REFERENCE",
    value: "SEE LICENSE IN terms.txt",
    reference: "terms.txt",
  });
});

void test("同次匹配清单仅登记安全根目录许可文件的长度和摘要", () => {
  const f = fixture();
  const component = f.run();
  assert.ok(component.licenseEvidence);
  assert.deepEqual(
    component.licenseEvidence.files.map((entry) => entry.path),
    ["LICENSE-MIT", "NOTICE", "terms.txt"],
  );
  assert.deepEqual(component.licenseEvidence.files[2], {
    path: "terms.txt",
    size: 9,
    sha256: "5".repeat(64),
  });
  assert.equal(component.licenseEvidence.referencedFilePresent, true);
  assert.equal(component.manifestSha256, manifestSha256);
  assert.equal(component.matchedInventorySha256, inventorySha256);
  assert.equal(component.fileMatched, true);
  assert.ok(
    Object.isFrozen(component) &&
      Object.isFrozen(component.licenseEvidence) &&
      Object.isFrozen(component.licenseEvidence.files),
  );
});

void test("未绑定、缺失原件及待审核补丁不得输出可信许可证据", () => {
  const f = fixture();
  const unbound = projectNativeToolComponent(
    { ...f.row, snapshot: null },
    "UNBOUND",
    undefined,
    undefined,
    undefined,
  );
  assert.equal(unbound.integrity, null);
  assert.equal(unbound.originalInventorySha256, null);
  const missing = projectNativeToolComponent(f.row, "ORIGINAL_MISSING", f.node, null, undefined);
  const pending = projectNativeToolComponent(
    f.row,
    "PATCH_PENDING",
    { ...f.node, patchHash: "a".repeat(64) },
    f.original,
    undefined,
  );
  for (const component of [unbound, missing, pending]) {
    assert.equal(component.fileMatched, false);
    assert.equal(component.matchedInventorySha256, null);
    assert.equal(component.licenseEvidence, null);
  }
  assert.equal(pending.originalInventorySha256, inventorySha256);
});

void test("固定补丁使用已匹配的派生清单而非原始文件清单", () => {
  const f = fixture();
  const patched = {
    ...f.matched,
    inventorySha256: "a".repeat(64),
    entries: f.matched.entries.map((entry) =>
      entry.path === "NOTICE" ? { ...entry, sha256: "b".repeat(64) } : entry,
    ),
  };
  const component = projectNativeToolComponent(
    f.row,
    "MATCHED_FIXED_PATCH",
    { ...f.node, patchHash: "c".repeat(64) },
    f.original,
    patched,
  );
  assert.equal(component.originalInventorySha256, inventorySha256);
  assert.equal(component.matchedInventorySha256, patched.inventorySha256);
  assert.equal(
    component.licenseEvidence?.files.find((entry) => entry.path === "NOTICE")?.sha256,
    "b".repeat(64),
  );
});

void test("缺少引用文件和缺少声明独立统计，未收集声明仍不冒充已取证", () => {
  const absent = fixture({ license: "SEE LICENSE IN absent.txt" }).run();
  const undeclared = fixture({}).run();
  const f = fixture();
  const { licenseDeclaration, ...row } = f.row;
  assert.ok(licenseDeclaration);
  const noProjection = projectNativeToolComponent(
    row,
    "MATCHED_UNPATCHED",
    f.node,
    f.original,
    f.matched,
  );
  assert.equal(absent.licenseEvidence?.referencedFilePresent, false);
  assert.equal(undeclared.licenseEvidence?.declaration.kind, "MISSING");
  assert.equal(noProjection.licenseEvidence, null);
  const report = sealNativeToolComponentInventory(
    [
      { ...absent, location: "a" },
      { ...undeclared, location: "b" },
      { ...noProjection, location: "c" },
    ],
    comparisonSha256,
  );
  assert.equal(report.missingReferencedFileCount, 1);
  assert.equal(report.missingDeclarationCount, 1);
  assert.equal(report.licenseEvidenceUnavailableCount, 1);
});

void test("组件分类或许可清单身份漂移拒绝且不签发结果", () => {
  const f = fixture();
  assert.throws(() => f.run({ ...f.row, digest: "sha256:" + "0".repeat(64) }), /许可声明清单身份/u);
  assert.throws(
    () => projectNativeToolComponent(f.row, "UNBOUND", f.node, f.original, undefined),
    /组件分类/u,
  );
  assert.throws(
    () => projectNativeToolComponent(f.row, "ORIGINAL_MISSING", f.node, f.original, undefined),
    /组件原件及补丁分类/u,
  );
  assert.throws(
    () =>
      projectNativeToolComponent(f.row, "MATCHED_UNPATCHED", f.node, f.original, {
        ...f.matched,
        inventorySha256: "a".repeat(64),
      }),
    /组件原件及补丁分类/u,
  );
  f.matched.entries[1].sha256 = "错误摘要";
  assert.throws(() => f.run(), /许可文件证据预算或身份/u);
});

void test("许可候选文件和组件报告累计预算拒绝，不静默截断", () => {
  const f = fixture();
  for (let index = 0; index < 33; index++)
    f.matched.entries.push({
      path: "LICENSE-" + index,
      kind: "file",
      size: 1,
      sha256: "9".repeat(64),
    });
  assert.throws(() => f.run(), /许可文件证据预算/u);
  const component = fixture().run();
  assert.throws(
    () =>
      sealNativeToolComponentInventory(
        [{ ...component, location: "a", snapshot: "x".repeat(16 * 1024 * 1024) }],
        comparisonSha256,
      ),
    /累计预算/u,
  );
});

void test("内部组件证据绑定同次比较摘要和有序槽位，所有完整准入保持拒绝", () => {
  const f = fixture({ license: "MIT" });
  const a = { ...f.run(), location: "a" };
  const b = {
    ...projectNativeToolComponent(
      { ...f.row, snapshot: null },
      "UNBOUND",
      undefined,
      undefined,
      undefined,
    ),
    location: "b",
  };
  const report = sealNativeToolComponentInventory([a, b], comparisonSha256);
  assert.equal(report.scope, "NPM_INSTALLED_SLOTS_ONLY");
  assert.equal(report.componentCount, 2);
  assert.equal(report.matchedComponentCount, 1);
  assert.equal(report.unmatchedComponentCount, 1);
  assert.equal(report.licenseEvidenceCount, 1);
  assert.equal(
    report.componentInventorySha256,
    createHash("sha256")
      .update(
        JSON.stringify({
          schemaVersion: 1,
          scope: report.scope,
          packageFileComparisonSha256: comparisonSha256,
          components: [a, b],
        }),
      )
      .digest("hex"),
  );
  assert.deepEqual(sealNativeToolComponentInventory([a, b], comparisonSha256), report);
  assert.notEqual(
    sealNativeToolComponentInventory([a, b], "0".repeat(64)).componentInventorySha256,
    report.componentInventorySha256,
  );
  for (const rows of [[b, a], [a, a], []])
    assert.throws(
      () => sealNativeToolComponentInventory(rows, comparisonSha256),
      /组件顺序|组件名册/u,
    );
  for (const flag of [
    report.sbomComplete,
    report.licenseReviewComplete,
    report.vulnerabilityReviewComplete,
    report.supplyChainVerified,
    report.sourceAuthenticated,
    report.imageSecurityVerified,
    report.startupAdmitted,
    report.databaseAdmissionPassed,
    report.databaseWriteAdmitted,
    report.productionAdmitted,
  ])
    assert.equal(flag, false);
});
