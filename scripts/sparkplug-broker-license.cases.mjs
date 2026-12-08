import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  parseSparkplugWindowsLicenseBom,
  projectSparkplugLicenseBom,
  reviewSparkplugLicenses,
  SPARKPLUG_LICENSE_PATHS,
} from "./sparkplug-broker-license.mjs";

const first = {
  type: "library",
  group: "example",
  name: "alpha",
  version: "1.0.0",
  purl: "pkg:maven/example/alpha@1.0.0",
  "bom-ref": "alpha",
  licenses: [{ license: { id: "Apache-2.0" } }, { license: { name: "示例许可证" } }],
};
const second = { type: "library", name: "beta", "bom-ref": "beta" };
const third = { type: "library", name: "gamma", licenses: [{ expression: "MIT OR Apache-2.0" }] };

/** @param {unknown[]} components - 顶层组件夹具，包含负向结构。 */
function bom(components = [first, second, third]) {
  return { bomFormat: "CycloneDX", specVersion: "1.6", components };
}

/** @param {unknown} document - 待审核的 JSON SBOM 夹具。 */
function fixture(document = bom()) {
  const files = new Map(SPARKPLUG_LICENSE_PATHS.map((path) => [path, Buffer.from(path)]));
  files.set("sbom/bom.json", Buffer.from(JSON.stringify(document)));
  const inventory = Array.from(files, ([path, bytes]) => ({
    path,
    size: bytes.length,
    sha256: createHash("sha256").update(bytes).digest("hex"),
  }));
  return { files, inventory };
}

void test("Sparkplug 许可投影忽略组件和声明排列顺序并定位缺失组件", () => {
  const { files, inventory } = fixture();
  const xml = bom([third, { ...first, licenses: [...first.licenses].reverse() }, second]);
  const report = reviewSparkplugLicenses(files, inventory, (bytes) => {
    assert.equal(bytes, files.get("sbom/bom.xml"));
    return xml;
  });
  assert.equal(report.verifiedMetadataFiles, 7);
  assert.equal(
    report.verifiedMetadataBytes,
    inventory.reduce((sum, item) => sum + item.size, 0),
  );
  assert.equal(report.componentProjectionMatched, true);
  assert.equal(report.licenseDeclarationsMatched, true);
  assert.equal(report.missingJson.length, 1);
  assert.equal(report.missingJson[0].name, "beta");
  assert.deepEqual(report.missingJson, report.missingXml);
  assert.equal(report.components.length, 3);
  assert.equal(report.mismatches.length, 0);
  assert.equal(report.licenseReviewComplete, false);
  assert.equal(report.imageSecurityVerified, false);
  assert.equal(report.extensionCompatibilityVerified, false);
  assert.equal(report.startupAdmitted, false);
  assert.equal(report.brokerStarted, false);
  assert.equal(report.containersCreated, false);
});

void test("Sparkplug 相同组件数量不能掩盖身份不匹配", () => {
  const { files, inventory } = fixture();
  const report = reviewSparkplugLicenses(files, inventory, () =>
    bom([first, { ...second, name: "其他" }, third]),
  );
  assert.equal(report.jsonTopLevelComponents, report.xmlTopLevelComponents);
  assert.equal(report.componentProjectionMatched, false);
  assert.equal(report.licenseDeclarationsMatched, false);
  assert.equal(report.mismatches.length, 2);
  assert.equal(report.missingJson[0].name, "beta");
  assert.equal(report.missingXml[0].name, "其他");
});

void test("Sparkplug 声明数量相同但许可内容变化仍必须报告差异", () => {
  const { files, inventory } = fixture();
  const report = reviewSparkplugLicenses(files, inventory, () =>
    bom([first, second, { ...third, licenses: [{ expression: "MIT AND Apache-2.0" }] }]),
  );
  assert.equal(report.componentProjectionMatched, true);
  assert.equal(report.licenseDeclarationsMatched, false);
  assert.equal(report.mismatches.length, 1);
  assert.equal(report.mismatches[0].identity.name, "gamma");
});

void test("Sparkplug 拒绝重复组件身份及重复 BOM 引用", () => {
  assert.throws(() => projectSparkplugLicenseBom(bom([first, first])), /组件身份或引用重复/u);
  assert.throws(
    () => projectSparkplugLicenseBom(bom([first, { ...second, "bom-ref": "alpha" }])),
    /组件身份或引用重复/u,
  );
});

void test("Sparkplug 拒绝非法组件结构、控制字符和混合许可表达式", () => {
  const invalid = [
    null,
    { ...first, name: "" },
    { ...first, name: "异常\n名称" },
    { ...first, licenses: null },
    { ...first, licenses: [{ license: {} }] },
    { ...first, licenses: [{ license: { id: "MIT", name: "其他" } }] },
    { ...first, licenses: [{ expression: "MIT" }, ...first.licenses] },
  ];
  for (const component of invalid)
    assert.throws(() => projectSparkplugLicenseBom(bom([component])), /许可证据审核失败/u);
  assert.throws(
    () => projectSparkplugLicenseBom({ ...bom(), specVersion: "1.5" }),
    /顶层组件集合无效/u,
  );
});

void test("Sparkplug 材料篡改或缺失必须先于 XML 解析失败", () => {
  const { files, inventory } = fixture();
  const altered = new Map(files);
  const original = files.get("third-party-licenses/NOTICE");
  assert.ok(original);
  altered.set("third-party-licenses/NOTICE", Buffer.alloc(original.length, 65));
  const missing = new Map(files);
  missing.delete("sbom/bom.xml");
  for (const candidate of [altered, missing]) {
    assert.throws(
      () => reviewSparkplugLicenses(candidate, inventory, () => assert.fail("不得进入 XML 解析")),
      /固定许可材料/u,
    );
  }
  assert.throws(
    () =>
      reviewSparkplugLicenses(files, [...inventory, inventory[0]], () =>
        assert.fail("不得进入 XML 解析"),
      ),
    /固定许可材料/u,
  );
});

void test("Sparkplug 真实许可审核入口拒绝缺失或附加确认参数", () => {
  const entry = fileURLToPath(new URL("./sparkplug-broker-license.mjs", import.meta.url));
  for (const args of [[], ["--confirm-review-sparkplug-licenses", "其他"]]) {
    const result = spawnSync(process.execPath, [entry, ...args], { encoding: "utf8" });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /需要唯一固定确认参数/u);
  }
});

void test(
  "Sparkplug 非 Windows 环境拒绝原生许可 XML 解析",
  { skip: process.platform === "win32" },
  () => {
    assert.throws(() => parseSparkplugWindowsLicenseBom(Buffer.from("测试")), /需要本机 Windows/u);
  },
);

void test(
  "Sparkplug Windows 原生 XML 投影保留多许可与缺失项并拒绝 DTD",
  { skip: process.platform !== "win32" },
  () => {
    const xml = Buffer.from(
      '<bom xmlns="http://cyclonedx.org/schema/bom/1.6"><components><component type="library" bom-ref="alpha"><group>example</group><name>alpha</name><version>1.0.0</version><purl>pkg:maven/example/alpha@1.0.0</purl><licenses><license><id>Apache-2.0</id></license><license><name>示例许可证</name></license></licenses></component><component type="library" bom-ref="beta"><name>beta</name></component><component type="library"><name>gamma</name><licenses><expression>MIT OR Apache-2.0</expression></licenses></component></components></bom>',
    );
    const actual = projectSparkplugLicenseBom(parseSparkplugWindowsLicenseBom(xml));
    assert.deepEqual(actual, projectSparkplugLicenseBom(bom()));
    assert.throws(
      () =>
        parseSparkplugWindowsLicenseBom(
          Buffer.from(
            '<!DOCTYPE bom [<!ENTITY x "禁止">]><bom xmlns="http://cyclonedx.org/schema/bom/1.6">&x;</bom>',
          ),
        ),
      /本机 XML 许可证据读取失败/u,
    );
  },
);
