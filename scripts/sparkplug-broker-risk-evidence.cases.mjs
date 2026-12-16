import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { dockerCommandOutputLimit } from "./docker-opcua-lab.mjs";
import {
  assertSparkplugRiskConfirmation,
  collectSparkplugJavaRiskEvidence,
  projectSparkplugMavenBom,
  reviewSparkplugRiskMaterials,
  SPARKPLUG_RISK_MATERIALS,
} from "./sparkplug-broker-risk-evidence.mjs";

const ID = "sha256:43e47ec92787b437e9695763ef86e901bf8ff50816a5c7e541206ceb49d6fa7f";
const MANIFEST = "sha256:c37f41fef9e7790d107eb5b81108b8b388913d99f0a6a96ce534f06bf2a6cdc5";
const IMAGE = { imageId: ID, platformManifestDigest: MANIFEST };
const ALIAS = "adui-scada-lab/sparkplug-risk:sha256-" + ID.slice(7);
const LOCAL_ALIAS = "local://" + ALIAS;
const A = "pkg:maven/example/a@1.0?type=jar";
const B = "pkg:maven/example/b@2.0";
const C = "pkg:maven/example/c@3.0";
const POM = "pkg:maven/example/parent@1.0?type=pom";

function bom(purls) {
  return { bomFormat: "CycloneDX", components: purls.map((purl) => ({ purl })) };
}

function materialFixture() {
  const purls = [
    A,
    B,
    POM,
    ...Array.from({ length: 55 }, (_, i) => "pkg:maven/example/item-" + i + "@1.0"),
  ];
  const files = new Map(
    SPARKPLUG_RISK_MATERIALS.map((path) => [path, Buffer.from("固定公开材料：" + path)]),
  );
  files.set("sbom/bom.json", Buffer.from(JSON.stringify(bom(purls))));
  const inventory = Array.from(files, ([path, bytes]) => ({
    path,
    size: bytes.length,
    sha256: createHash("sha256").update(bytes).digest("hex"),
  }));
  return { files, inventory };
}

/** 所有 Docker 与镜像身份端口均为替身，不访问网络、真实镜像或秘密。 */
function fixture(options = {}) {
  const calls = [];
  const events = [];
  const { files, inventory } = materialFixture();
  const materials = reviewSparkplugRiskMaterials(files, inventory);
  let inspectCount = 0;
  let aliasInspectCount = 0;
  const inspect = async () => {
    inspectCount++;
    events.push("身份");
    return inspectCount === 1 ? (options.firstImage ?? IMAGE) : (options.lastImage ?? IMAGE);
  };
  const run = (args, showOutput, timeout) => {
    calls.push(args);
    assert.equal(showOutput, false);
    assert.ok(timeout > 0);
    if (args[0] === "info") return { status: 0, stdout: options.architecture ?? "amd64\n" };
    if (args[0] === "image" && args[1] === "ls")
      return {
        status: options.aliasListExit ?? 0,
        stdout: options.aliasList ?? (options.aliasExists ? ALIAS + "\n" : ""),
      };
    if (args[0] === "image" && args[1] === "tag")
      return { status: options.tagExit ?? 0, stdout: "" };
    if (args[0] === "image" && args[1] === "inspect") {
      const id = options.aliasIds?.[aliasInspectCount++] ?? ID;
      return { status: 0, stdout: id + "\n" };
    }
    if (args[1] === "version") return { status: 0, stdout: options.version ?? "v1.0.0\n" };
    if (args[1] === "sbom") {
      events.push("组件");
      return {
        status: options.bomExit ?? 0,
        stdout: options.bom ?? JSON.stringify(bom([A, C, POM, "pkg:deb/ubuntu/example@1.0"])),
        stderr: options.bomStderr,
        error: options.bomError,
      };
    }
    if (args[1] === "cves") {
      events.push("扫描");
      return {
        status: options.scanExit ?? 2,
        stdout: options.scanOutput ?? "示例 Maven 漏洞报告",
        stderr: "不得回显的外部错误",
        error: options.scanError,
      };
    }
    throw new Error("不允许的替身命令");
  };
  return {
    calls,
    events,
    execute: () => collectSparkplugJavaRiskEvidence(run, inspect, materials),
  };
}

void test("Sparkplug 风险材料读取核对六份固定摘要并保留五份实际许可原文", () => {
  const { files, inventory } = materialFixture();
  const report = reviewSparkplugRiskMaterials(files, inventory);
  assert.equal(report.official.topLevelComponents, 58);
  assert.equal(report.licenseMaterials.length, 5);
  assert.equal(
    report.licenseMaterials[0].text,
    files.get(report.licenseMaterials[0].path).toString("utf8"),
  );
  const path = SPARKPLUG_RISK_MATERIALS[1];
  const changed = Buffer.from(files.get(path));
  changed[0] ^= 1;
  files.set(path, changed);
  assert.throws(() => reviewSparkplugRiskMaterials(files, inventory), /长度或摘要不匹配/u);
});

void test("Sparkplug Maven 投影区分 POM、限定坐标、嵌套及重复包", () => {
  const input = bom([A, B, A, POM, "pkg:deb/ubuntu/example@1"]);
  input.components[0].components = [{ purl: C }];
  const report = projectSparkplugMavenBom(input);
  assert.equal(report.topLevelComponents, 5);
  assert.equal(report.visitedComponents, 6);
  assert.equal(report.maven.length, 4);
  assert.equal(report.maven.find((item) => item.purl === A).coordinate, "example/a/1.0");
  assert.equal(report.maven.find((item) => item.purl === POM).pomOnly, true);
  assert.equal(projectSparkplugMavenBom(input, false).maven.length, 3);
});

void test("Sparkplug Maven 投影拒绝非法结构、身份及超出组件上限", () => {
  for (const input of [
    {},
    bom(["pkg:maven/example/a"]),
    bom(["pkg:maven/example/a@1.0\n"]),
    { bomFormat: "CycloneDX", components: [null] },
    bom(Array.from({ length: 2049 }, () => A)),
  ])
    assert.throws(() => projectSparkplugMavenBom(input), /风险取证失败/u);
});

void test("Sparkplug 组合镜像取证固定前后身份与 Maven 范围且不接受风险", async () => {
  const f = fixture();
  const report = await f.execute();
  assert.deepEqual(f.events, ["身份", "组件", "扫描", "身份"]);
  assert.deepEqual(f.calls, [
    ["info", "--format", "{{.Architecture}}"],
    ["scout", "version"],
    [
      "image",
      "ls",
      "--all",
      "--filter",
      "reference=" + ALIAS,
      "--format",
      "{{.Repository}}:{{.Tag}}",
    ],
    ["image", "tag", ID, ALIAS],
    ["image", "inspect", "--format", "{{.Id}}", ALIAS],
    ["scout", "sbom", "--format", "cyclonedx", "--platform", "linux/amd64", LOCAL_ALIAS],
    ["image", "inspect", "--format", "{{.Id}}", ALIAS],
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
      LOCAL_ALIAS,
    ],
    ["image", "inspect", "--format", "{{.Id}}", ALIAS],
  ]);
  assert.equal(report.scannerReference, LOCAL_ALIAS);
  assert.equal(report.scanAliasCreated, true);
  assert.equal(report.scanAliasRetained, true);
  assert.equal(report.status, "SPARKPLUG_JAVA_SCAN_FINDINGS");
  assert.equal(report.scannerExitCode, 2);
  assert.equal(report.historicalJreFindings, 260);
  assert.equal(report.historicalJreScanRepeated, false);
  assert.equal(report.officialMavenNonPom, 57);
  assert.equal(report.scoutMavenNonPom, 2);
  assert.equal(
    report.missingOfficialCoordinates.some((item) => item.purl === B),
    true,
  );
  assert.equal(
    report.missingOfficialCoordinates.some((item) => item.purl === POM),
    false,
  );
  assert.deepEqual(
    report.additionalRecognizedCoordinates.map((item) => item.purl),
    [C],
  );
  assert.equal(report.licenseMaterials.length, 5);
  assert.equal(report.licenseMaterialReadVerified, true);
  assert.equal(report.scannerOutput, "示例 Maven 漏洞报告");
  for (const key of [
    "licenseReviewComplete",
    "imageSecurityVerified",
    "riskAccepted",
    "extensionCompatibilityVerified",
    "runtimeIsolationVerified",
    "startupAdmitted",
    "brokerStarted",
  ])
    assert.equal(report[key], false);
  assert.doesNotMatch(JSON.stringify(report), /不得回显/u);
});

void test("Sparkplug 零发现仍不宣称风险或许可通过", async () => {
  const report = await fixture({ scanExit: 0, scanOutput: "" }).execute();
  assert.equal(report.status, "SPARKPLUG_JAVA_SCAN_NO_FINDINGS_REPORTED");
  assert.equal(report.scannerExitCode, 0);
  assert.equal(report.imageSecurityVerified, false);
  assert.equal(report.riskAccepted, false);
  assert.equal(report.startupAdmitted, false);
});

void test("Sparkplug 镜像或架构漂移阻断扫描，后置漂移阻断报告", async () => {
  for (const options of [
    { firstImage: { ...IMAGE, imageId: "sha256:" + "f".repeat(64) } },
    { firstImage: { ...IMAGE, platformManifestDigest: ID } },
    { architecture: "arm64" },
  ]) {
    const f = fixture(options);
    await assert.rejects(f.execute(), /风险取证失败/u);
    assert.equal(f.events.includes("扫描"), false);
  }
  const f = fixture({ lastImage: { ...IMAGE, platformManifestDigest: ID } });
  await assert.rejects(f.execute(), /固定组合镜像身份不匹配/u);
  assert.equal(f.events.includes("扫描"), true);
});

void test("Sparkplug 缺失扫描器或 SBOM 未识别 Java 时不扫描且不报告通过", async () => {
  for (const options of [
    { version: "" },
    { bomExit: 1 },
    { bom: "非法 JSON" },
    { bom: JSON.stringify(bom([POM, "pkg:deb/ubuntu/example@1"])) },
  ]) {
    const f = fixture(options);
    await assert.rejects(f.execute(), /风险取证失败/u);
    assert.equal(f.events.includes("扫描"), false);
  }
});

void test("Sparkplug 扫描故障、超限输出和缺失发现原文均脱敏拒绝", async () => {
  for (const options of [
    { scanExit: 1 },
    { scanExit: null, scanError: new Error("不得回显的外部错误") },
    { scanOutput: "a".repeat(1024 * 1024 + 1) },
    { scanOutput: "" },
  ]) {
    await assert.rejects(fixture(options).execute(), (error) => {
      assert.match(error.message, /风险取证失败/u);
      assert.doesNotMatch(error.message, /不得回显/u);
      return true;
    });
  }
});

void test("Sparkplug 仅固定本地 CycloneDX 查询使用八 MiB 捕获上限", () => {
  const args = [
    "scout",
    "sbom",
    "--format",
    "cyclonedx",
    "--platform",
    "linux/amd64",
    "local://" + ID,
  ];
  const limit = dockerCommandOutputLimit(args);
  assert.equal(limit, 8 * 1024 * 1024);
  assert.equal(dockerCommandOutputLimit([...args.slice(0, 6), LOCAL_ALIAS]), limit);
  const archiveReference = "archive://" + resolve("adui-native-export-Ab12Cd", "image.tar");
  assert.equal(dockerCommandOutputLimit([...args.slice(0, 6), archiveReference]), limit);
  assert.equal(
    dockerCommandOutputLimit([...args.slice(0, 6), "archive://" + resolve("other", "image.tar")]),
    1024 * 1024,
  );
  assert.equal(
    dockerCommandOutputLimit([
      ...args.slice(0, 6),
      "archive://adui-native-export-Ab12Cd/image.tar",
    ]),
    1024 * 1024,
  );
  for (const other of [
    [],
    ["scout", "cves"],
    [...args, "--help"],
    [...args.slice(0, 6), "registry://" + ID],
    [...args.slice(0, 6), "local://adui-scada-lab/sparkplug-risk:latest"],
    [...args.slice(0, 5), "linux/arm64", args[6]],
  ])
    assert.equal(dockerCommandOutputLimit(other), 1024 * 1024);
  const capture = (maxBuffer) =>
    spawnSync(process.execPath, ["-e", 'process.stdout.write("a".repeat(2 * 1024 * 1024))'], {
      encoding: "utf8",
      timeout: 10000,
      maxBuffer,
    });
  assert.equal(capture(1024 * 1024).error?.code, "ENOBUFS");
  const child = capture(limit);
  assert.ifError(child.error);
  assert.equal(child.status, 0);
  assert.equal(Buffer.byteLength(child.stdout), 2 * 1024 * 1024);
});

void test("Sparkplug 大于一 MiB 的合法 SBOM 仍完整解析和记录实际摘要", async () => {
  const raw = JSON.stringify({
    ...bom([A]),
    metadata: { description: "a".repeat(2 * 1024 * 1024) },
  });
  const f = fixture({ bom: raw });
  const report = await f.execute();
  assert.deepEqual(f.events, ["身份", "组件", "扫描", "身份"]);
  assert.equal(report.scoutBomBytes, Buffer.byteLength(raw));
  assert.equal(report.scoutBomOutputLimit, 8 * 1024 * 1024);
  assert.equal(report.scoutBomSha256, createHash("sha256").update(raw).digest("hex"));
  assert.equal(report.scoutMavenNonPom, 1);
  assert.equal(report.startupAdmitted, false);
});

void test("Sparkplug SBOM 子进程超限、超时、非零退出及权限故障分别脱敏阻断", async () => {
  const sensitive = "不得回显的外部异常";
  for (const item of [
    {
      options: { bomError: Object.assign(new Error(sensitive), { code: "ENOBUFS" }) },
      reason: "子进程输出超限",
    },
    {
      options: { bomError: Object.assign(new Error(sensitive), { code: "ETIMEDOUT" }) },
      reason: "子进程执行超时",
    },
    {
      options: { bomError: Object.assign(new Error(sensitive), { code: "ENOENT" }) },
      reason: "Docker 命令不可用",
    },
    {
      options: { bomError: Object.assign(new Error(sensitive), { code: "EPERM" }) },
      reason: "子进程权限不足",
    },
    {
      options: { bomError: Object.assign(new Error(sensitive), { code: sensitive }) },
      reason: "子进程执行异常",
    },
    { options: { bomExit: 1 }, reason: "退出码 1" },
    {
      options: {
        bomExit: 1,
        bomStderr: '{"level":"error","msg":"could not parse reference: "}\n' + sensitive,
      },
      reason: "扫描器无法解析空镜像引用",
    },
    { options: { bom: "a".repeat(8 * 1024 * 1024 + 1) }, reason: "子进程输出超限" },
    { options: { bomStderr: "a".repeat(8 * 1024 * 1024 + 1) }, reason: "子进程输出超限" },
  ]) {
    const f = fixture({ bomStderr: sensitive, ...item.options });
    await assert.rejects(f.execute(), (error) => {
      assert.ok(error instanceof Error);
      assert.ok(error.message.includes(item.reason));
      assert.match(error.message, /组合镜像 SBOM 读取/u);
      assert.match(error.message, /上限 8388608 字节/u);
      assert.doesNotMatch(error.message, /不得回显/u);
      return true;
    });
    assert.equal(f.events.includes("扫描"), false);
  }
});

void test("Sparkplug 固定本地扫描别名已存在且同身份时复用不覆盖", async () => {
  const f = fixture({ aliasExists: true });
  const report = await f.execute();
  assert.equal(report.scanAliasCreated, false);
  assert.equal(report.scanAliasRetained, true);
  assert.equal(report.scannerReference, LOCAL_ALIAS);
  assert.equal(
    f.calls.some((args) => args[0] === "image" && args[1] === "tag"),
    false,
  );
  assert.equal(
    f.calls.some((args) => args[0] === "scout" && args[1] === "cves"),
    true,
  );
});

void test("Sparkplug 扫描别名冲突、列表异常和创建失败均阻断且不删除镜像", async () => {
  for (const options of [
    { aliasExists: true, aliasIds: [MANIFEST] },
    { aliasList: "非固定别名" },
    { aliasListExit: 1 },
    { tagExit: 1 },
  ]) {
    const f = fixture(options);
    await assert.rejects(f.execute(), /扫描别名/u);
    assert.equal(f.events.includes("组件"), false);
    assert.equal(f.events.includes("扫描"), false);
    assert.equal(
      f.calls.some((args) => args[0] === "image" && args[1] === "rm"),
      false,
    );
    assert.equal(
      f.calls.some((args) => args[0] === "image" && args[1] === "tag"),
      options.tagExit === 1,
    );
  }
});

void test("Sparkplug 扫描别名在组件读取或漏洞扫描后漂移时拒绝证据", async () => {
  const beforeCves = fixture({ aliasIds: [ID, MANIFEST] });
  await assert.rejects(beforeCves.execute(), /扫描别名指向非固定组合镜像/u);
  assert.equal(beforeCves.events.includes("组件"), true);
  assert.equal(beforeCves.events.includes("扫描"), false);
  const afterCves = fixture({ aliasIds: [ID, ID, MANIFEST] });
  await assert.rejects(afterCves.execute(), /扫描别名指向非固定组合镜像/u);
  assert.equal(afterCves.events.includes("扫描"), true);
});

void test("Sparkplug 真实风险取证入口只允许 Windows 唯一确认且拒绝附加参数", () => {
  const confirmation = "--confirm-sparkplug-java-risk-review-with-local-alias";
  assert.doesNotThrow(() => assertSparkplugRiskConfirmation([confirmation], "win32"));
  assert.throws(
    () => assertSparkplugRiskConfirmation([confirmation], "linux"),
    /唯一固定确认参数/u,
  );
  const entry = fileURLToPath(new URL("./sparkplug-broker-risk-evidence.mjs", import.meta.url));
  for (const args of [[], ["--confirm-sparkplug-java-risk-review"], [confirmation, "其他"]]) {
    const child = spawnSync(process.execPath, [entry, ...args], {
      encoding: "utf8",
      timeout: 10000,
    });
    assert.ifError(child.error);
    assert.equal(child.status, 1);
    assert.equal(child.stdout, "");
    assert.match(child.stderr, /唯一固定确认参数/u);
  }
});

void test("Sparkplug 正确确认真实入口在固定 Docker Runner 替身处安全拒绝", () => {
  const entry = fileURLToPath(new URL("./sparkplug-broker-risk-evidence.mjs", import.meta.url));
  const runner = new URL("./docker-opcua-lab.mjs", import.meta.url).href;
  const marker = "Sparkplug 风险取证 Runner 替身已到达";
  const source =
    'export function createLocalDockerRunner() { if (process.env.DOCKER_SCOUT_NO_CACHE !== "true") throw new Error("缓存隔离未启用"); process.stderr.write(' +
    JSON.stringify(marker + "\n") +
    '); throw new Error("不得回显的替身异常"); }';
  const preload =
    'import { registerHooks } from "node:module"; registerHooks({ load(url, context, nextLoad) { if (url === ' +
    JSON.stringify(runner) +
    ') return { format: "module", shortCircuit: true, source: ' +
    JSON.stringify(source) +
    " }; return nextLoad(url, context); } });";
  const child = spawnSync(
    process.execPath,
    [
      "--import",
      "data:text/javascript," + encodeURIComponent(preload),
      entry,
      "--confirm-sparkplug-java-risk-review-with-local-alias",
    ],
    { encoding: "utf8", timeout: 10000, env: { ...process.env, DOCKER_SCOUT_NO_CACHE: "false" } },
  );
  assert.ifError(child.error);
  assert.equal(child.status, 1);
  assert.equal(child.stdout, "");
  if (process.platform === "win32") {
    assert.equal(child.stderr, marker + "\nSparkplug 组合镜像风险取证未完成，外部异常已脱敏\n");
  } else {
    assert.match(child.stderr, /唯一固定确认参数/u);
    assert.doesNotMatch(child.stderr, /Runner 替身已到达/u);
  }
});
