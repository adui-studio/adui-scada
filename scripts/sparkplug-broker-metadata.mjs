import { Buffer } from "node:buffer";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { TextDecoder } from "node:util";

const EXTENSION = "extensions/hivemq-file-rbac-extension/";
export const SPARKPLUG_METADATA_PATHS = Object.freeze([
  "conf/config.xsd",
  "conf/config.xml",
  "conf/logback.xml",
  "sbom/bom.json",
  "sbom/bom.xml",
  "third-party-licenses/LEGAL",
  "third-party-licenses/NOTICE",
  "third-party-licenses/licenses",
  "third-party-licenses/licenses.html",
  "README.txt",
  EXTENSION + "hivemq-extension.xml",
  EXTENSION + "LICENSE",
  EXTENSION + "conf/config.xml",
]);

export class SparkplugMetadataError extends Error {}

function fail(message) {
  throw new SparkplugMetadataError("Sparkplug 元数据审核失败：" + message);
}

function reviewBom(bytes) {
  let bom;
  try {
    bom = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch {
    fail("JSON SBOM 格式无效");
  }
  if (
    bom?.bomFormat !== "CycloneDX" ||
    typeof bom.specVersion !== "string" ||
    !/^1\.[0-9]+$/u.test(bom.specVersion) ||
    !Array.isArray(bom.components) ||
    bom.components.length === 0 ||
    bom.components.length > 10000
  ) {
    fail("JSON SBOM 根结构或组件数量无效");
  }
  let declared = 0;
  for (const component of bom.components) {
    if (typeof component?.name !== "string" || !component.name.trim()) {
      fail("JSON SBOM 组件名称无效");
    }
    if (component.licenses !== undefined && !Array.isArray(component.licenses)) {
      fail("JSON SBOM 许可声明结构无效");
    }
    if (component.licenses?.length) declared += 1;
  }
  return {
    jsonBomSpecVersion: bom.specVersion,
    jsonTopLevelComponents: bom.components.length,
    jsonComponentsWithLicenseDeclaration: declared,
    jsonComponentsWithoutLicenseDeclaration: bom.components.length - declared,
  };
}

/** 仅核对固定小型材料，并汇总许可声明存在性，不作许可合规或扩展兼容结论。 */
export function reviewSparkplugMetadata(files, inventory, validateXml) {
  if (!(files instanceof Map) || files.size !== SPARKPLUG_METADATA_PATHS.length) {
    fail("材料文件集合不匹配");
  }
  let verifiedBytes = 0;
  for (const path of SPARKPLUG_METADATA_PATHS) {
    const matches = inventory.filter((item) => item.path === path);
    const item = matches[0];
    const bytes = files.get(path);
    if (
      matches.length !== 1 ||
      !Buffer.isBuffer(bytes) ||
      bytes.length === 0 ||
      bytes.length > 2 * 1024 * 1024 ||
      bytes.length !== item.size ||
      createHash("sha256").update(bytes).digest("hex") !== item.sha256
    ) {
      fail("固定材料长度或摘要不匹配");
    }
    verifiedBytes += bytes.length;
  }
  const bom = reviewBom(files.get("sbom/bom.json"));
  const xml = validateXml(
    files.get("conf/config.xsd"),
    files.get("conf/config.xml"),
    files.get("sbom/bom.xml"),
  );
  if (
    xml?.schemaValid !== true ||
    xml.negativeControlRejected !== true ||
    !Number.isSafeInteger(xml.xmlTopLevelComponents) ||
    xml.xmlTopLevelComponents < 1 ||
    xml.xmlTopLevelComponents > 10000 ||
    !Number.isSafeInteger(xml.xmlComponentsWithLicenseDeclaration) ||
    xml.xmlComponentsWithLicenseDeclaration < 0 ||
    xml.xmlComponentsWithLicenseDeclaration > xml.xmlTopLevelComponents
  ) {
    fail("XML 校验结果不完整");
  }
  return {
    status: "SPARKPLUG_BROKER_METADATA_REVIEWED",
    verifiedMetadataFiles: files.size,
    verifiedMetadataBytes: verifiedBytes,
    ...bom,
    xmlTopLevelComponents: xml.xmlTopLevelComponents,
    xmlComponentsWithLicenseDeclaration: xml.xmlComponentsWithLicenseDeclaration,
    xmlComponentsWithoutLicenseDeclaration:
      xml.xmlTopLevelComponents - xml.xmlComponentsWithLicenseDeclaration,
    configSchemaVerified: true,
    licenseInventoryCollected: true,
    licenseReviewComplete: false,
    imageSecurityVerified: false,
    extensionCompatibilityVerified: false,
    startupAdmitted: false,
    brokerStarted: false,
    containersCreated: false,
  };
}

// 仅调用系统自带 Windows PowerShell 的 XML 解析器；禁止 DTD、外部解析和网络 schema 获取。
const XML_CHECK = String.raw`
$ErrorActionPreference = 'Stop'
function New-Reader($bytes, $settings) {
  $stream = [System.IO.MemoryStream]::new([byte[]]$bytes, $false)
  $settings.CloseInput = $true
  return [System.Xml.XmlReader]::Create($stream, $settings)
}
function New-Settings {
  $settings = [System.Xml.XmlReaderSettings]::new()
  $settings.DtdProcessing = [System.Xml.DtdProcessing]::Prohibit
  $settings.XmlResolver = $null
  $settings.MaxCharactersInDocument = 2097152
  return $settings
}
function Read-Document($bytes) {
  $reader = New-Reader $bytes (New-Settings)
  try {
    $doc = [System.Xml.XmlDocument]::new()
    $doc.XmlResolver = $null
    $doc.Load($reader)
    return ,$doc
  } finally { $reader.Dispose() }
}
function Test-Config($bytes, $schemas) {
  $settings = New-Settings
  $settings.Schemas = $schemas
  $settings.ValidationType = [System.Xml.ValidationType]::Schema
  $settings.ValidationFlags = [System.Xml.Schema.XmlSchemaValidationFlags]::ReportValidationWarnings
  $settings.add_ValidationEventHandler({ throw 'XML 配置校验失败' })
  $reader = New-Reader $bytes $settings
  try { while ($reader.Read()) {} } finally { $reader.Dispose() }
}
try {
  $data = [Console]::In.ReadToEnd() | ConvertFrom-Json
  $schema = [Convert]::FromBase64String($data.schema)
  $config = [Convert]::FromBase64String($data.config)
  $bom = [Convert]::FromBase64String($data.bom)
  $schemaDoc = Read-Document $schema
  $external = $schemaDoc.SelectNodes("//*[namespace-uri()='http://www.w3.org/2001/XMLSchema' and (local-name()='include' or local-name()='import' or local-name()='redefine')]")
  if ($external.Count -ne 0) { throw '禁止外部 Schema' }
  $schemas = [System.Xml.Schema.XmlSchemaSet]::new()
  $schemas.XmlResolver = $null
  $schemas.add_ValidationEventHandler({ throw 'XML Schema 校验失败' })
  $reader = New-Reader $schema (New-Settings)
  try { [void]$schemas.Add($null, $reader); $schemas.Compile() } finally { $reader.Dispose() }
  Test-Config $config $schemas
  $rejected = $false
  try { Test-Config ([Text.Encoding]::UTF8.GetBytes('<invalid-root/>')) $schemas } catch { $rejected = $true }
  if (-not $rejected) { throw 'XML 负向对照未拒绝' }
  $doc = Read-Document $bom
  if ($doc.DocumentElement.LocalName -cne 'bom' -or $doc.DocumentElement.NamespaceURI -cnotmatch '^http://cyclonedx.org/schema/bom/1\.[0-9]+$') { throw 'XML SBOM 根结构无效' }
  $ns = [System.Xml.XmlNamespaceManager]::new($doc.NameTable)
  $ns.AddNamespace('b', $doc.DocumentElement.NamespaceURI)
  $count = $doc.SelectNodes('/b:bom/b:components/b:component', $ns).Count
  $declared = $doc.SelectNodes('/b:bom/b:components/b:component[b:licenses/*]', $ns).Count
  [Console]::Out.WriteLine((@{schemaValid=$true;negativeControlRejected=$rejected;xmlTopLevelComponents=$count;xmlComponentsWithLicenseDeclaration=$declared} | ConvertTo-Json -Compress))
} catch {
  [Console]::Error.WriteLine('Sparkplug XML 或 Schema 校验失败')
  exit 1
}
`;

/** 真实 Windows 校验仅接收已核验的内存字节，不把外部内容拼接到命令。 */
export function validateSparkplugWindowsXml(schema, config, bom) {
  const systemRoot = process.env.SystemRoot;
  if (process.platform !== "win32" || !systemRoot) fail("需要本机 Windows XML 校验环境");
  const executable = join(systemRoot, "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
  const result = spawnSync(
    executable,
    [
      "-NoLogo",
      "-NoProfile",
      "-NonInteractive",
      "-EncodedCommand",
      Buffer.from(XML_CHECK, "utf16le").toString("base64"),
    ],
    {
      input: JSON.stringify({
        schema: schema.toString("base64"),
        config: config.toString("base64"),
        bom: bom.toString("base64"),
      }),
      encoding: "utf8",
      timeout: 15000,
      maxBuffer: 65536,
      windowsHide: true,
      shell: false,
    },
  );
  if (result.error || result.status !== 0) fail("本机 XML 校验或负向对照失败");
  try {
    return JSON.parse(result.stdout);
  } catch {
    fail("本机 XML 校验报告无效");
  }
}

/** 固定入口仅提取小型材料，不重复解码大型 JAR，不访问 Docker。 */
async function reviewFixedSources(root) {
  const { readVerifiedSparkplugBrokerSources } = await import("./sparkplug-broker-source.mjs");
  const { readSparkplugZipFiles } = await import("./sparkplug-broker-build.mjs");
  const { SPARKPLUG_RBAC_EXTENSION_CONFIG } = await import("./sparkplug-broker-rbac.mjs");
  const { SPARKPLUG_CANDIDATE_ID, SPARKPLUG_CANDIDATE_INVENTORY } =
    await import("./sparkplug-broker-content.mjs");
  const { brokerBytes, rbacBytes } = readVerifiedSparkplugBrokerSources(root);
  const brokerRoot = "hivemq-ce-2026.5/";
  const brokerPaths = SPARKPLUG_METADATA_PATHS.filter(
    (path) => !path.startsWith(EXTENSION) && path !== "conf/config.xml",
  );
  const extensionPaths = ["hivemq-extension.xml", "LICENSE"];
  const broker = readSparkplugZipFiles(
    brokerBytes,
    brokerPaths.map((path) => brokerRoot + path),
  );
  const rbac = readSparkplugZipFiles(
    rbacBytes,
    extensionPaths.map((path) => "hivemq-file-rbac-extension/" + path),
  );
  const files = new Map();
  for (const path of brokerPaths) files.set(path, broker.get(brokerRoot + path));
  for (const path of extensionPaths)
    files.set(EXTENSION + path, rbac.get("hivemq-file-rbac-extension/" + path));
  files.set(
    "conf/config.xml",
    readFileSync(join(root, "deploy/docker/sparkplug-broker-config.xml")),
  );
  files.set(EXTENSION + "conf/config.xml", Buffer.from(SPARKPLUG_RBAC_EXTENSION_CONFIG));
  return {
    imageId: SPARKPLUG_CANDIDATE_ID,
    ...reviewSparkplugMetadata(files, SPARKPLUG_CANDIDATE_INVENTORY, validateSparkplugWindowsXml),
  };
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    if (process.argv.length !== 3 || process.argv[2] !== "--confirm-review-sparkplug-metadata") {
      fail("需要唯一固定确认参数");
    }
    const report = await reviewFixedSources(resolve(import.meta.dirname, ".."));
    process.stdout.write(JSON.stringify(report) + "\n");
  } catch (error) {
    const message =
      error instanceof SparkplugMetadataError
        ? error.message
        : "Sparkplug 固定材料读取失败，外部异常已脱敏";
    process.stderr.write(message + "\n");
    process.exitCode = 1;
  }
}
