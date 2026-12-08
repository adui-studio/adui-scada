import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  reviewSparkplugMetadata,
  SPARKPLUG_METADATA_PATHS,
  validateSparkplugWindowsXml,
} from "./sparkplug-broker-metadata.mjs";

const xmlResult = {
  schemaValid: true,
  negativeControlRejected: true,
  xmlTopLevelComponents: 3,
  xmlComponentsWithLicenseDeclaration: 1,
};
const bom = {
  bomFormat: "CycloneDX",
  specVersion: "1.6",
  components: [
    { name: "a", licenses: [{ license: { id: "Apache-2.0" } }] },
    { name: "b", licenses: [] },
    { name: "c" },
  ],
};

/** @param {unknown} document - 包含非法结构的待审查 SBOM 夹具。 */
function fixture(document = bom) {
  const files = new Map(SPARKPLUG_METADATA_PATHS.map((path) => [path, Buffer.from(path)]));
  files.set("sbom/bom.json", Buffer.from(JSON.stringify(document)));
  const inventory = Array.from(files, ([path, bytes]) => ({
    path,
    size: bytes.length,
    sha256: createHash("sha256").update(bytes).digest("hex"),
  }));
  return { files, inventory };
}

void test("Sparkplug 固定十三项材料与候选摘要绑定，不宣告许可或运行准入", () => {
  const { files, inventory } = fixture();
  const report = reviewSparkplugMetadata(files, inventory, (schema, config, xml) => {
    assert.equal(schema, files.get("conf/config.xsd"));
    assert.equal(config, files.get("conf/config.xml"));
    assert.equal(xml, files.get("sbom/bom.xml"));
    return xmlResult;
  });
  assert.equal(report.verifiedMetadataFiles, 13);
  assert.equal(
    report.verifiedMetadataBytes,
    inventory.reduce((sum, item) => sum + item.size, 0),
  );
  assert.equal(report.jsonTopLevelComponents, 3);
  assert.equal(report.jsonComponentsWithLicenseDeclaration, 1);
  assert.equal(report.jsonComponentsWithoutLicenseDeclaration, 2);
  assert.equal(report.xmlComponentsWithoutLicenseDeclaration, 2);
  assert.equal(report.configSchemaVerified, true);
  assert.equal(report.licenseInventoryCollected, true);
  assert.equal(report.licenseReviewComplete, false);
  assert.equal(report.extensionCompatibilityVerified, false);
  assert.equal(report.imageSecurityVerified, false);
  assert.equal(report.startupAdmitted, false);
  assert.equal(report.brokerStarted, false);
  assert.equal(report.containersCreated, false);
});

void test("Sparkplug 材料篡改不得触发 XML 校验", () => {
  const { files, inventory } = fixture();
  files.set("conf/config.xsd", Buffer.from("conf/config.xml"));
  assert.throws(
    () =>
      reviewSparkplugMetadata(files, inventory, () => {
        assert.fail("篡改后不得调用 XML 校验器");
      }),
    /固定材料长度或摘要不匹配/u,
  );
});

void test("Sparkplug 拒绝额外文件、缺失材料和重复摘要记录", () => {
  const { files, inventory } = fixture();
  const extra = new Map(files).set("credentials.xml", Buffer.from("禁止"));
  const missing = new Map(files);
  missing.delete("sbom/bom.xml");
  for (const candidate of [extra, missing]) {
    assert.throws(
      () => reviewSparkplugMetadata(candidate, inventory, () => xmlResult),
      /材料文件集合不匹配/u,
    );
  }
  assert.throws(
    () => reviewSparkplugMetadata(files, [...inventory, inventory[0]], () => xmlResult),
    /固定材料长度或摘要不匹配/u,
  );
});

void test("Sparkplug JSON SBOM 必须是有界的 CycloneDX 组件集合", () => {
  for (const document of [
    { ...bom, bomFormat: "其他" },
    { ...bom, components: [] },
    { ...bom, components: [{ name: "" }] },
    { ...bom, components: [{ name: "a", licenses: {} }] },
  ]) {
    const { files, inventory } = fixture(document);
    assert.throws(() => reviewSparkplugMetadata(files, inventory, () => xmlResult), /JSON SBOM/u);
  }
});

void test("Sparkplug 未完成实际 Schema 校验及负向对照时拒绝成功", () => {
  const { files, inventory } = fixture();
  for (const xml of [
    { ...xmlResult, schemaValid: false },
    { ...xmlResult, negativeControlRejected: false },
    { ...xmlResult, xmlTopLevelComponents: 0 },
    { ...xmlResult, xmlComponentsWithLicenseDeclaration: 4 },
  ]) {
    assert.throws(
      () => reviewSparkplugMetadata(files, inventory, () => xml),
      /XML 校验结果不完整/u,
    );
  }
});

void test("Sparkplug 两种 SBOM 的计数独立保留，不伪造一致性", () => {
  const { files, inventory } = fixture();
  const report = reviewSparkplugMetadata(files, inventory, () => ({
    ...xmlResult,
    xmlTopLevelComponents: 5,
  }));
  assert.equal(report.jsonTopLevelComponents, 3);
  assert.equal(report.xmlTopLevelComponents, 5);
  assert.equal(report.licenseReviewComplete, false);
});

void test("Sparkplug 真实材料入口拒绝缺失或附加确认参数", () => {
  const entry = fileURLToPath(new URL("./sparkplug-broker-metadata.mjs", import.meta.url));
  for (const args of [[], ["--confirm-review-sparkplug-metadata", "其他"]]) {
    const result = spawnSync(process.execPath, [entry, ...args], { encoding: "utf8" });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /需要唯一固定确认参数/u);
  }
});

void test(
  "Sparkplug 非 Windows 环境拒绝实际校验，不启动其他程序",
  { skip: process.platform === "win32" },
  () => {
    const bytes = Buffer.from("测试");
    assert.throws(
      () => validateSparkplugWindowsXml(bytes, bytes, bytes),
      /需要本机 Windows XML 校验环境/u,
    );
  },
);

void test(
  "Sparkplug Windows 原生 XML 校验执行正负对照及拒绝 DTD",
  { skip: process.platform !== "win32" },
  () => {
    const schema = Buffer.from(
      '<xs:schema xmlns:xs="http://www.w3.org/2001/XMLSchema"><xs:element name="hivemq" type="xs:string"/></xs:schema>',
    );
    const config = Buffer.from("<hivemq>固定测试</hivemq>");
    const xml = Buffer.from(
      '<bom xmlns="http://cyclonedx.org/schema/bom/1.6"><components><component><licenses><license><id>Apache-2.0</id></license></licenses></component><component/></components></bom>',
    );
    const result = validateSparkplugWindowsXml(schema, config, xml);
    assert.equal(result.schemaValid, true);
    assert.equal(result.negativeControlRejected, true);
    assert.equal(result.xmlTopLevelComponents, 2);
    assert.equal(result.xmlComponentsWithLicenseDeclaration, 1);
    assert.throws(
      () =>
        validateSparkplugWindowsXml(
          schema,
          Buffer.from('<!DOCTYPE hivemq [<!ENTITY test "禁止">]><hivemq>&test;</hivemq>'),
          xml,
        ),
      /本机 XML 校验或负向对照失败/u,
    );
    assert.throws(
      () => validateSparkplugWindowsXml(schema, Buffer.from("<bad/>"), xml),
      /本机 XML 校验或负向对照失败/u,
    );
  },
);
