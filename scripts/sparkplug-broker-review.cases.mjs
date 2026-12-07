import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { crc32 } from "node:zlib";
import {
  inspectSparkplugZipDirectory,
  reviewSparkplugArchiveLayout,
} from "./sparkplug-broker-layout.mjs";
import {
  SPARKPLUG_JRE_INDEX,
  SPARKPLUG_JRE_IMAGE,
  collectSparkplugJreEvidence,
  inspectSparkplugJreIndex,
  inspectSparkplugJreManifest,
  scanSparkplugJreEvidence,
} from "./sparkplug-broker-jre.mjs";

// 独立 STORE 格式夹具：写入本地头、中央目录和单卷结束记录。
function zip(names) {
  const locals = [];
  const central = [];
  let offset = 0;
  for (const name of names) {
    const filename = Buffer.from(name, "utf8");
    const data = name.endsWith("/") ? Buffer.alloc(0) : Buffer.from("合成内容");
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt32LE(crc32(data), 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(filename.length, 26);
    const header = Buffer.alloc(46);
    header.writeUInt32LE(0x02014b50, 0);
    header.writeUInt16LE(0x0314, 4);
    header.writeUInt16LE(20, 6);
    header.writeUInt32LE(crc32(data), 16);
    header.writeUInt32LE(data.length, 20);
    header.writeUInt32LE(data.length, 24);
    header.writeUInt16LE(filename.length, 28);
    header.writeUInt32LE(((name.endsWith("/") ? 0o040755 : 0o100644) << 16) >>> 0, 38);
    header.writeUInt32LE(offset, 42);
    const file = Buffer.concat([local, filename, data]);
    locals.push(file);
    central.push(Buffer.concat([header, filename]));
    offset += file.length;
  }
  const directory = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(names.length, 8);
  end.writeUInt16LE(names.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, directory, end]);
}

const brokerNames = [
  "bin/hivemq.jar",
  "conf/config.xml",
  "conf/config.xsd",
  "bin/run.sh",
  "sbom/bom.json",
  "sbom/bom.xml",
  "third-party-licenses/NOTICE",
  "extensions/hivemq-allow-all-extension/hivemq-extension.xml",
].map((name) => `hivemq-ce-2026.5/${name}`);
const extensionNames = [
  "hivemq-extension.xml",
  "hivemq-file-rbac-extension-4.6.20.jar",
  "conf/config.xml",
  "conf/credentials.xml",
  "LICENSE",
].map((name) => `hivemq-file-rbac-extension/${name}`);

void test("Sparkplug ZIP 目录清单保留固定公开路径且不解压或授予启动权限", () => {
  const broker = inspectSparkplugZipDirectory(zip(["hivemq-ce-2026.5/", ...brokerNames]));
  const rbac = inspectSparkplugZipDirectory(zip(extensionNames));
  const report = reviewSparkplugArchiveLayout(broker, rbac);
  assert.equal(report.broker.entryCount, 9);
  assert.equal(report.rbac.entryCount, 5);
  assert.equal(report.extensionRoot, "hivemq-file-rbac-extension/");
  assert.deepEqual(report.broker.jarPaths, ["hivemq-ce-2026.5/bin/hivemq.jar"]);
  assert.equal(report.brokerSbomPaths.length, 2);
  assert.equal(report.defaultAllowAllMustBeExcluded, true);
  assert.equal(report.exampleCredentialsMustBeExcluded, true);
  assert.equal(report.archiveContentsExtracted, false);
  assert.equal(report.imageSecurityVerified, false);
  assert.equal(report.startupAdmitted, false);
  assert.equal(report.brokerStarted, false);
  assert.equal(Object.isFrozen(broker), true);
});

void test("Sparkplug ZIP 拒绝目录穿越、绝对路径、设备名及大小写碰撞", () => {
  for (const names of [
    ["../x"],
    ["/x"],
    ["C:/x"],
    ["x\\y"],
    ["x/../y"],
    ["x/NUL.txt"],
    ["x. "],
    ["x", "X"],
    ["x", "x/y"],
    ["x/", "x"],
    ["x//y"],
  ]) {
    assert.throws(() => inspectSparkplugZipDirectory(zip(names)), /ZIP 目录结构/u);
  }
});

void test("Sparkplug ZIP 拒绝加密、链接、越界、重复本地偏移及本地头漂移", () => {
  const original = zip(["a", "b"]);
  const start = original.readUInt32LE(original.length - 6);
  for (const mutate of [
    (bytes) => bytes.writeUInt16LE(1, start + 8),
    (bytes) => bytes.writeUInt32LE((0o120777 << 16) >>> 0, start + 38),
    (bytes) => bytes.writeUInt32LE(0xffffffff, start + 20),
    (bytes) => bytes.writeUInt32LE(0, start + 47 + 42),
    (bytes) => bytes.writeUInt8(0x7a, 30),
    (bytes) => bytes.writeUInt16LE(1, bytes.length - 18),
    (bytes) => bytes.writeUInt16LE(0xffff, bytes.length - 12),
  ]) {
    const bytes = Buffer.from(original);
    mutate(bytes);
    assert.throws(() => inspectSparkplugZipDirectory(bytes), /ZIP 目录结构/u);
  }
  assert.throws(() => inspectSparkplugZipDirectory(original.subarray(0, -1)), /ZIP 目录结构/u);
});

void test("Sparkplug ZIP 关键配置、SBOM 与扩展描述符缺失或漂移均拒绝", () => {
  const broker = inspectSparkplugZipDirectory(zip(brokerNames));
  const rbac = inspectSparkplugZipDirectory(zip(extensionNames));
  for (const missing of brokerNames) {
    assert.throws(
      () =>
        reviewSparkplugArchiveLayout(
          inspectSparkplugZipDirectory(zip(brokerNames.filter((name) => name !== missing))),
          rbac,
        ),
      /关键文件缺失/u,
    );
  }
  assert.throws(
    () =>
      reviewSparkplugArchiveLayout(
        broker,
        inspectSparkplugZipDirectory(zip([...extensionNames, "other/hivemq-extension.xml"])),
      ),
    /描述符不唯一/u,
  );
  assert.throws(
    () =>
      reviewSparkplugArchiveLayout(
        broker,
        inspectSparkplugZipDirectory(zip([...extensionNames, "outside.jar"])),
      ),
    /根目录不一致/u,
  );
});

const sha = (raw) => `sha256:${createHash("sha256").update(raw).digest("hex")}`;
const manifestType = "application/vnd.oci.image.manifest.v1+json";
const rawManifest = JSON.stringify({
  schemaVersion: 2,
  mediaType: manifestType,
  config: { digest: sha("config"), size: 6 },
  layers: [{ digest: sha("layer"), size: 5 }],
});
const descriptor = {
  digest: sha(rawManifest),
  size: Buffer.byteLength(rawManifest),
  mediaType: manifestType,
};
const platformDescriptor = { ...descriptor, platform: { os: "linux", architecture: "amd64" } };
const indexOf = (manifests) =>
  JSON.stringify({
    schemaVersion: 2,
    mediaType: "application/vnd.oci.image.index.v1+json",
    manifests,
  });

void test("Sparkplug JRE 原始索引与平台清单逐字摘要及大小绑定", () => {
  const raw = indexOf([
    platformDescriptor,
    { ...platformDescriptor, platform: { os: "linux", architecture: "arm64" } },
  ]);
  const result = inspectSparkplugJreIndex(raw + "\n", sha(raw));
  assert.deepEqual(result, descriptor);
  assert.deepEqual(inspectSparkplugJreManifest(rawManifest + "\r\n", result), {
    manifestDigest: descriptor.digest,
    configDigest: sha("config"),
    layerCount: 1,
  });
  assert.throws(() => inspectSparkplugJreIndex(raw + " ", sha(raw)), /摘要或长度不匹配/u);
  assert.throws(
    () => inspectSparkplugJreManifest(rawManifest, { ...descriptor, size: descriptor.size + 1 }),
    /摘要或长度不匹配/u,
  );
});

void test("Sparkplug JRE 不接受重复平台、错误类型或空层清单", () => {
  for (const manifests of [
    [],
    [platformDescriptor, platformDescriptor],
    [{ ...platformDescriptor, digest: "bad" }],
    [{ ...platformDescriptor, mediaType: "bad" }],
  ]) {
    const raw = indexOf(manifests);
    assert.throws(() => inspectSparkplugJreIndex(raw, sha(raw)), /平台描述符无效/u);
  }
  const raw = JSON.stringify({
    schemaVersion: 2,
    mediaType: manifestType,
    config: { digest: sha("config"), size: 6 },
    layers: [],
  });
  assert.throws(
    () =>
      inspectSparkplugJreManifest(raw, {
        ...descriptor,
        digest: sha(raw),
        size: Buffer.byteLength(raw),
      }),
    /平台清单结构无效/u,
  );
});

void test("Sparkplug JRE 真实入口固定上游摘要且取证失败不进入后续命令", () => {
  const calls = [];
  const run = (args) => {
    calls.push(args);
    return { status: 0, stdout: args[0] === "info" ? "x86_64" : indexOf([platformDescriptor]) };
  };
  assert.throws(() => collectSparkplugJreEvidence(run), /摘要或长度不匹配/u);
  assert.deepEqual(calls, [
    ["info", "--format", "{{.Architecture}}"],
    ["buildx", "imagetools", "inspect", "--raw", SPARKPLUG_JRE_IMAGE],
  ]);
  assert.equal(
    SPARKPLUG_JRE_INDEX,
    "sha256:d093fd300f28471656f523ae8ea59860c29d437a82f5cfba02a102d1b316f6b4",
  );
});

void test("Sparkplug JRE 扫描只查询固定仓库平台且无漏洞报告也不授权启动", () => {
  const evidence = {
    image: SPARKPLUG_JRE_IMAGE,
    platform: "linux/amd64",
    indexDigest: SPARKPLUG_JRE_INDEX,
    manifestDigest: descriptor.digest,
  };
  for (const status of [0, 2, 1, null]) {
    const calls = [];
    const run = (args, output, timeout) => {
      calls.push({ args, output, timeout });
      return args[1] === "version" ? { status: 0, stdout: "合成版本" } : { status };
    };
    if (status === 0 || status === 2) {
      const result = scanSparkplugJreEvidence(run, evidence);
      assert.equal(result.status, status === 0 ? "JRE_SCAN_NO_FINDINGS" : "JRE_SCAN_FINDINGS");
      assert.equal(result.scannerExitCode, status);
      assert.equal(result.imageSecurityVerified, false);
      assert.equal(result.startupAdmitted, false);
    } else {
      assert.throws(() => scanSparkplugJreEvidence(run, evidence), /扫描未完成/u);
    }
    assert.deepEqual(calls, [
      { args: ["scout", "version"], output: false, timeout: 30000 },
      {
        args: [
          "scout",
          "cves",
          "--exit-code",
          "--format",
          "packages",
          "--platform",
          "linux/amd64",
          `registry://docker.io/library/eclipse-temurin@${descriptor.digest}`,
        ],
        output: true,
        timeout: 300000,
      },
    ]);
  }
});

void test("Sparkplug Broker 候选配置仅单一实验监听与固定资源边界", () => {
  const xml = readFileSync(
    new URL("../deploy/docker/sparkplug-broker-config.xml", import.meta.url),
    "utf8",
  );
  assert.equal(xml.match(/<tcp-listener>/gu)?.length, 1);
  assert.match(xml, /<port>1883<\/port>/u);
  for (const tag of [
    "retained-messages",
    "wildcard-subscriptions",
    "topic-alias",
    "shared-subscriptions",
    "allow-empty-client-id",
    "anonymous-usage-statistics",
  ]) {
    assert.ok(xml.includes(`<${tag}><enabled>false</enabled></${tag}>`));
  }
  for (const fragment of [
    "<max-queue-size>16</max-queue-size>",
    "<max-qos>1</max-qos>",
    "<session-expiry><max-interval>0</max-interval></session-expiry>",
    "<max-packet-size>4096</max-packet-size>",
    "<server-receive-maximum>4</server-receive-maximum>",
    "<max-connections>8</max-connections>",
    "<mode>in-memory</mode>",
  ])
    assert.ok(xml.includes(fragment));
  assert.doesNotMatch(xml, /<websocket-listener>|<tls-tcp-listener>|<!DOCTYPE/u);
});
