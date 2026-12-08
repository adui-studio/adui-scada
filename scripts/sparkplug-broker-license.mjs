import { Buffer } from "node:buffer";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { TextDecoder } from "node:util";

const ROOT = "hivemq-ce-2026.5/";
const EXTENSION = "hivemq-file-rbac-extension/";
export const SPARKPLUG_LICENSE_PATHS = Object.freeze([
  "sbom/bom.json",
  "sbom/bom.xml",
  "third-party-licenses/LEGAL",
  "third-party-licenses/NOTICE",
  "third-party-licenses/licenses",
  "third-party-licenses/licenses.html",
  "extensions/" + EXTENSION + "LICENSE",
]);

export class SparkplugLicenseError extends Error {}

/** @param {string} reason - 固定脱敏失败原因。 */
function fail(reason) {
  throw new SparkplugLicenseError("Sparkplug 许可证据审核失败：" + reason);
}

function decode(bytes) {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    fail("材料不是合法 UTF-8");
  }
}

function compare(left, right) {
  return left < right ? -1 : left > right ? 1 : 0;
}

function field(value, required = false) {
  if (value === undefined && !required) return null;
  if (typeof value !== "string" || value.length > 4096 || !value.trim()) {
    fail("组件身份或许可声明字段无效");
  }
  for (const character of value) {
    const code = character.charCodeAt(0);
    if (code < 32 || (code >= 127 && code <= 159)) fail("组件字段包含控制字符");
  }
  return value;
}

function declarations(licenses) {
  if (licenses === undefined) return [];
  if (!Array.isArray(licenses) || licenses.length > 64) fail("许可声明集合无效");
  const result = licenses.map((choice) => {
    if (choice === null || typeof choice !== "object" || Array.isArray(choice)) {
      fail("许可声明结构无效");
    }
    if (Object.hasOwn(choice, "expression") && !Object.hasOwn(choice, "license")) {
      if (licenses.length !== 1) fail("许可表达式不得与其他声明混用");
      return {
        kind: "expression",
        value: field(choice.expression, true),
        acknowledgement: field(choice.acknowledgement),
      };
    }
    const license = choice.license;
    if (
      Object.hasOwn(choice, "expression") ||
      !license ||
      typeof license !== "object" ||
      Array.isArray(license)
    ) {
      fail("许可声明结构无效");
    }
    const hasId = Object.hasOwn(license, "id");
    const hasName = Object.hasOwn(license, "name");
    if (hasId === hasName) fail("许可声明必须有唯一标识或名称");
    return {
      kind: hasId ? "id" : "name",
      value: field(hasId ? license.id : license.name, true),
      acknowledgement: field(license.acknowledgement),
    };
  });
  return result.sort((left, right) => compare(JSON.stringify(left), JSON.stringify(right)));
}

/** 投影固定 CycloneDX 1.6 顶层组件；不等同完整 Schema 校验。 */
export function projectSparkplugLicenseBom(bom) {
  if (
    bom?.bomFormat !== "CycloneDX" ||
    bom.specVersion !== "1.6" ||
    !Array.isArray(bom.components) ||
    bom.components.length === 0 ||
    bom.components.length > 256
  ) {
    fail("CycloneDX 1.6 顶层组件集合无效");
  }
  const rows = new Map();
  const references = new Set();
  for (const component of bom.components) {
    if (!component || typeof component !== "object" || Array.isArray(component))
      fail("组件结构无效");
    const identity = {
      type: field(component.type, true),
      group: field(component.group),
      name: field(component.name, true),
      version: field(component.version),
      purl: field(component.purl),
      bomRef: field(component["bom-ref"]),
    };
    const key = JSON.stringify(identity);
    if (rows.has(key) || (identity.bomRef !== null && references.has(identity.bomRef)))
      fail("组件身份或引用重复");
    if (identity.bomRef !== null) references.add(identity.bomRef);
    rows.set(key, { identity, declarations: declarations(component.licenses) });
  }
  return rows;
}

function readJson(bytes) {
  try {
    return JSON.parse(decode(bytes));
  } catch {
    fail("JSON SBOM 格式无效");
  }
}

/** 先核对同一固定镜像材料，再比较两个独立投影；不推断 SPDX 合法性或合规性。 */
export function reviewSparkplugLicenses(files, inventory, parseXml) {
  if (!(files instanceof Map) || files.size !== SPARKPLUG_LICENSE_PATHS.length)
    fail("固定许可材料集合无效");
  const materials = SPARKPLUG_LICENSE_PATHS.map((path) => {
    const expected = inventory.filter((item) => item.path === path);
    const bytes = files.get(path);
    if (
      expected.length !== 1 ||
      !Buffer.isBuffer(bytes) ||
      bytes.length === 0 ||
      bytes.length > 2 * 1024 * 1024
    )
      fail("固定许可材料长度或摘要不匹配");
    const sha256 = createHash("sha256").update(bytes).digest("hex");
    if (bytes.length !== expected[0].size || sha256 !== expected[0].sha256)
      fail("固定许可材料长度或摘要不匹配");
    return { path, size: bytes.length, sha256 };
  });
  const json = projectSparkplugLicenseBom(readJson(files.get("sbom/bom.json")));
  const xml = projectSparkplugLicenseBom(parseXml(files.get("sbom/bom.xml")));
  const keys = Array.from(new Set([...json.keys(), ...xml.keys()])).sort(compare);
  const rows = keys.map((key) => {
    const left = json.get(key);
    const right = xml.get(key);
    return {
      identity: JSON.parse(key),
      jsonDeclarations: left ? left.declarations : null,
      xmlDeclarations: right ? right.declarations : null,
      matched:
        !!left &&
        !!right &&
        JSON.stringify(left.declarations) === JSON.stringify(right.declarations),
    };
  });
  const missingJson = rows
    .filter((row) => row.jsonDeclarations?.length === 0)
    .map((row) => row.identity);
  const missingXml = rows
    .filter((row) => row.xmlDeclarations?.length === 0)
    .map((row) => row.identity);
  const mismatches = rows.filter((row) => !row.matched);
  return {
    status: "SPARKPLUG_BROKER_LICENSE_EVIDENCE_COLLECTED",
    materials,
    verifiedMetadataFiles: materials.length,
    verifiedMetadataBytes: materials.reduce((sum, item) => sum + item.size, 0),
    jsonTopLevelComponents: json.size,
    xmlTopLevelComponents: xml.size,
    componentProjectionMatched: rows.every(
      (row) => row.jsonDeclarations !== null && row.xmlDeclarations !== null,
    ),
    licenseDeclarationsMatched: mismatches.length === 0,
    missingJson,
    missingXml,
    mismatches,
    components: rows,
    licenseInventoryCollected: true,
    licenseReviewComplete: false,
    imageSecurityVerified: false,
    extensionCompatibilityVerified: false,
    startupAdmitted: false,
    brokerStarted: false,
    containersCreated: false,
  };
}

// 仅使用 Windows 内置 XML 读取器；固定脚本接收 Base64 字节，禁止 DTD 和外部解析。
const XML_PROJECTION = String.raw`
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
function Add-Field($target, $key, $node, $xpath, $ns) {
  $matches = $node.SelectNodes($xpath, $ns)
  if ($matches.Count -gt 1) { throw '组件字段重复' }
  if ($matches.Count -eq 1) { $target[$key] = $matches[0].InnerText }
}
try {
  $bytes = [Convert]::FromBase64String([Console]::In.ReadToEnd())
  $settings = [System.Xml.XmlReaderSettings]::new()
  $settings.DtdProcessing = [System.Xml.DtdProcessing]::Prohibit
  $settings.XmlResolver = $null
  $settings.MaxCharactersInDocument = 2097152
  $settings.CloseInput = $true
  $stream = [System.IO.MemoryStream]::new([byte[]]$bytes, $false)
  $reader = [System.Xml.XmlReader]::Create($stream, $settings)
  try {
    $doc = [System.Xml.XmlDocument]::new()
    $doc.XmlResolver = $null
    $doc.Load($reader)
  } finally { $reader.Dispose() }
  if ($doc.DocumentElement.LocalName -cne 'bom' -or $doc.DocumentElement.NamespaceURI -cne 'http://cyclonedx.org/schema/bom/1.6') { throw 'XML SBOM 根结构无效' }
  $ns = [System.Xml.XmlNamespaceManager]::new($doc.NameTable)
  $ns.AddNamespace('b', $doc.DocumentElement.NamespaceURI)
  $nodes = $doc.SelectNodes('/b:bom/b:components/b:component', $ns)
  if ($nodes.Count -lt 1 -or $nodes.Count -gt 256 -or $doc.SelectNodes('/b:bom/b:components', $ns).Count -ne 1) { throw '组件集合无效' }
  $rows = @(foreach ($node in $nodes) {
    $row = @{ type = $node.GetAttribute('type') }
    if ($node.HasAttribute('bom-ref')) { $row['bom-ref'] = $node.GetAttribute('bom-ref') }
    foreach ($key in @('group', 'name', 'version', 'purl')) { Add-Field $row $key $node ('b:' + $key) $ns }
    if ($node.SelectNodes('b:licenses', $ns).Count -gt 1) { throw '许可集合重复' }
    $choices = $node.SelectNodes('b:licenses/*', $ns)
    if ($choices.Count -gt 64) { throw '许可声明数量过多' }
    $row.licenses = @(foreach ($choice in $choices) {
      if ($choice.NamespaceURI -cne $doc.DocumentElement.NamespaceURI) { throw '许可命名空间无效' }
      if ($choice.LocalName -ceq 'expression') {
        $item = @{ expression = $choice.InnerText }
        if ($choice.HasAttribute('acknowledgement')) { $item.acknowledgement = $choice.GetAttribute('acknowledgement') }
        $item
      } elseif ($choice.LocalName -ceq 'license') {
        $license = @{}
        Add-Field $license 'id' $choice 'b:id' $ns
        Add-Field $license 'name' $choice 'b:name' $ns
        if ($choice.HasAttribute('acknowledgement')) { $license.acknowledgement = $choice.GetAttribute('acknowledgement') }
        @{ license = $license }
      } else { throw '许可声明类型无效' }
    })
    $row
  })
  [Console]::Out.WriteLine((@{bomFormat='CycloneDX';specVersion='1.6';components=$rows} | ConvertTo-Json -Depth 8 -Compress))
} catch {
  [Console]::Error.WriteLine('Sparkplug XML 许可证据读取失败')
  exit 1
}
`;

export function parseSparkplugWindowsLicenseBom(bytes) {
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
      Buffer.from(XML_PROJECTION, "utf16le").toString("base64"),
    ],
    {
      input: bytes.toString("base64"),
      encoding: "utf8",
      timeout: 15000,
      maxBuffer: 2 * 1024 * 1024,
      windowsHide: true,
      shell: false,
    },
  );
  if (result.error || result.status !== 0) fail("本机 XML 许可证据读取失败");
  try {
    return JSON.parse(result.stdout);
  } catch {
    fail("本机 XML 投影报告无效");
  }
}

async function reviewFixedSources(root) {
  const { readVerifiedSparkplugBrokerSources } = await import("./sparkplug-broker-source.mjs");
  const { readSparkplugZipFiles } = await import("./sparkplug-broker-build.mjs");
  const { SPARKPLUG_CANDIDATE_ID, SPARKPLUG_CANDIDATE_INVENTORY } =
    await import("./sparkplug-broker-content.mjs");
  const { brokerBytes, rbacBytes } = readVerifiedSparkplugBrokerSources(root);
  const brokerPaths = SPARKPLUG_LICENSE_PATHS.filter((path) => !path.startsWith("extensions/"));
  const broker = readSparkplugZipFiles(
    brokerBytes,
    brokerPaths.map((path) => ROOT + path),
  );
  const rbac = readSparkplugZipFiles(rbacBytes, [EXTENSION + "LICENSE"]);
  const files = new Map(brokerPaths.map((path) => [path, broker.get(ROOT + path)]));
  files.set("extensions/" + EXTENSION + "LICENSE", rbac.get(EXTENSION + "LICENSE"));
  const report = reviewSparkplugLicenses(
    files,
    SPARKPLUG_CANDIDATE_INVENTORY,
    parseSparkplugWindowsLicenseBom,
  );
  if (
    report.jsonTopLevelComponents !== 58 ||
    report.xmlTopLevelComponents !== 58 ||
    report.missingJson.length !== 1 ||
    report.missingXml.length !== 1
  )
    fail("组件统计与已验收元数据证据不一致");
  return { imageId: SPARKPLUG_CANDIDATE_ID, ...report };
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    if (process.argv.length !== 3 || process.argv[2] !== "--confirm-review-sparkplug-licenses")
      fail("需要唯一固定确认参数");
    const report = await reviewFixedSources(resolve(import.meta.dirname, ".."));
    process.stdout.write(JSON.stringify(report) + "\n");
  } catch (error) {
    const message =
      error instanceof SparkplugLicenseError
        ? error.message
        : "Sparkplug 固定许可材料读取失败，外部异常已脱敏";
    process.stderr.write(message + "\n");
    process.exitCode = 1;
  }
}
