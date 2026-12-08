import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { crc32, deflateRawSync } from "node:zlib";
import {
  assembleSparkplugBuildPayload,
  buildSparkplugPayload,
  readSparkplugZipFiles,
  SPARKPLUG_BUILD_DOCKERFILE,
  verifySparkplugBuildImage,
} from "./sparkplug-broker-build.mjs";
import "./sparkplug-broker-build-identity.cases.mjs";

// 独立构造 STORE 与 DEFLATE 夹具，分别覆盖实际解码和中央目录 CRC。
function zip(names, method = 0) {
  const locals = [];
  const central = [];
  let offset = 0;
  for (const name of names) {
    const filename = Buffer.from(name);
    const data = Buffer.from(`合成内容：${name}`);
    const compressed = method === 8 ? deflateRawSync(data) : data;
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(method, 8);
    local.writeUInt32LE(crc32(data), 14);
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(filename.length, 26);
    const header = Buffer.alloc(46);
    header.writeUInt32LE(0x02014b50);
    header.writeUInt16LE(0x0314, 4);
    header.writeUInt16LE(20, 6);
    header.writeUInt16LE(method, 10);
    header.writeUInt32LE(crc32(data), 16);
    header.writeUInt32LE(compressed.length, 20);
    header.writeUInt32LE(data.length, 24);
    header.writeUInt16LE(filename.length, 28);
    header.writeUInt32LE((0o100644 << 16) >>> 0, 38);
    header.writeUInt32LE(offset, 42);
    const file = Buffer.concat([local, filename, compressed]);
    locals.push(file);
    central.push(Buffer.concat([header, filename]));
    offset += file.length;
  }
  const directory = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50);
  end.writeUInt16LE(names.length, 8);
  end.writeUInt16LE(names.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, directory, end]);
}
const broker = [
  "bin/hivemq.jar",
  "conf/config.xsd",
  "conf/logback.xml",
  "sbom/bom.json",
  "sbom/bom.xml",
  "third-party-licenses/LEGAL",
  "third-party-licenses/NOTICE",
  "third-party-licenses/licenses",
  "third-party-licenses/licenses.html",
  "README.txt",
  "conf/config.xml",
  "bin/run.sh",
  "extensions/hivemq-allow-all-extension/hivemq-extension.xml",
  "extensions/hivemq-allow-all-extension/hivemq-allow-all-extension-1.1.4.jar",
].map((name) => `hivemq-ce-2026.5/${name}`);
const rbac = [
  "hivemq-extension.xml",
  "hivemq-file-rbac-extension-4.6.20.jar",
  "LICENSE",
  "conf/config.xml",
  "conf/credentials.xml",
].map((name) => `hivemq-file-rbac-extension/${name}`);
const config = Buffer.from("<hivemq/>");
const payload = () => assembleSparkplugBuildPayload(zip(broker, 8), zip(rbac), config).files;
const sha = (character) => `sha256:${character.repeat(64)}`;
const base = {
  Id: "sha256:c0354c31371187cc74d3db319eb0d02e4fe5e748a5a680baab9897e1b9e47762",
  Os: "linux",
  Architecture: "amd64",
  RootFS: { Type: "layers", Layers: ["1", "2", "3", "4", "5"].map(sha) },
};
const candidate = {
  Id: sha("a"),
  Os: "linux",
  Architecture: "amd64",
  RootFS: { Type: "layers", Layers: [...base.RootFS.Layers, sha("6")] },
  Config: {
    User: "10000:10000",
    WorkingDir: "/opt/hivemq",
    Labels: { "org.adui.scada.scope": "sparkplug-nonproduction-lab" },
    Entrypoint: ["/bin/false"],
    Cmd: null,
    Volumes: null,
    ExposedPorts: null,
  },
};

void test("Sparkplug 实际提取 STORE 和 DEFLATE 指定内容且不提取其他条目", () => {
  for (const method of [0, 8]) {
    const files = readSparkplugZipFiles(zip(["a", "b"], method), ["b"]);
    assert.deepEqual([...files.keys()], ["b"]);
    assert.equal(files.get("b").toString(), "合成内容：b");
  }
});

void test("Sparkplug 实际载荷拒绝 CRC 漂移、缺失和重复白名单", () => {
  const bytes = zip(["a"]);
  bytes[31] ^= 1;
  assert.throws(() => readSparkplugZipFiles(bytes, ["a"]), /长度或 CRC 不匹配/u);
  assert.throws(() => readSparkplugZipFiles(zip(["a"]), ["b"]), /固定载荷文件缺失/u);
  assert.throws(() => readSparkplugZipFiles(zip(["a"]), ["a", "a"]), /白名单无效/u);
  const corrupt = zip(["a"], 8);
  corrupt.fill(255, 31, 34);
  assert.throws(() => readSparkplugZipFiles(corrupt, ["a"]), /载荷解码失败/u);
});

void test("Sparkplug 只保留十五个固定载荷，不复制官方默认扩展、脚本或示例凭据", () => {
  const files = payload();
  assert.equal(files.size, 15);
  assert.equal(files.get("conf/config.xml").toString(), "<hivemq/>");
  assert.match(
    files.get("extensions/hivemq-file-rbac-extension/conf/config.xml").toString(),
    /<password-type>HASHED<\/password-type>/u,
  );
  for (const name of files.keys()) assert.doesNotMatch(name, /allow-all|credentials\.xml|run\.sh/u);
  assert.equal(files.get("bin/hivemq.jar").toString(), "合成内容：hivemq-ce-2026.5/bin/hivemq.jar");
  assert.equal(
    files.get("third-party-licenses/NOTICE").toString(),
    "合成内容：hivemq-ce-2026.5/third-party-licenses/NOTICE",
  );
  assert.throws(
    () =>
      assembleSparkplugBuildPayload(
        zip(broker.filter((name) => !name.endsWith("logback.xml"))),
        zip(rbac),
        config,
      ),
    /固定载荷文件缺失/u,
  );
});

void test("Sparkplug 候选构建固定基础摘要、禁止默认启动且排除仓库实验归档", () => {
  assert.match(
    SPARKPLUG_BUILD_DOCKERFILE,
    /^FROM docker\.io\/library\/eclipse-temurin@sha256:540a2213eec76caba2ed5ec727034267a0537c98e94d0d469003f5db909fee72$/mu,
  );
  assert.match(
    SPARKPLUG_BUILD_DOCKERFILE,
    /^COPY --chown=10000:10000 payload\/ \/opt\/hivemq\/$/mu,
  );
  assert.match(SPARKPLUG_BUILD_DOCKERFILE, /^ENTRYPOINT \["\/bin\/false"\]$/mu);
  assert.doesNotMatch(SPARKPLUG_BUILD_DOCKERFILE, /^(RUN|ADD|VOLUME|EXPOSE)\b/mu);
  const ignore = readFileSync(new URL("../.dockerignore", import.meta.url), "utf8").split(/\r?\n/u);
  assert.ok(ignore.includes(".artifacts"));
  assert.ok(ignore.includes("**/.artifacts"));
  assert.equal(
    ignore.some((line) => line.startsWith("!")),
    false,
  );
});

const buildTargetDigest = sha("b");
const buildDescriptor = {
  digest: buildTargetDigest,
  mediaType: "application/vnd.oci.image.manifest.v1+json",
  size: 1024,
  annotations: { "config.digest": candidate.Id },
};
const buildReport = {
  "containerimage.config.digest": candidate.Id,
  "containerimage.digest": buildTargetDigest,
  "containerimage.descriptor": buildDescriptor,
};

void test("Sparkplug 镜像身份拒绝基础层、配置或默认入口漂移", () => {
  assert.deepEqual(verifySparkplugBuildImage(base, candidate, buildReport), {
    imageIdKind: "CONFIG_DIGEST",
    imageId: candidate.Id,
    imageConfigDigest: candidate.Id,
    imageTargetDigest: buildTargetDigest,
    baseImageId: base.Id,
    baseConfigDigest: base.Id,
    baseManifestDigest: "sha256:540a2213eec76caba2ed5ec727034267a0537c98e94d0d469003f5db909fee72",
    baseLayers: 5,
    addedLayers: 1,
  });
  for (const patch of [
    { User: "root" },
    { Entrypoint: ["java"] },
    { Cmd: ["任意命令"] },
    { Volumes: { "/data": {} } },
    { ExposedPorts: { "1883/tcp": {} } },
  ]) {
    assert.throws(
      () =>
        verifySparkplugBuildImage(
          base,
          { ...candidate, Config: { ...candidate.Config, ...patch } },
          buildReport,
        ),
      /禁止启动配置不匹配/u,
    );
  }
  assert.throws(
    () =>
      verifySparkplugBuildImage(
        base,
        {
          ...candidate,
          RootFS: { Type: "layers", Layers: [sha("b"), ...candidate.RootFS.Layers.slice(1)] },
        },
        buildReport,
      ),
    /来源或禁止启动配置不匹配/u,
  );
  assert.throws(
    () => verifySparkplugBuildImage({ ...base, Id: sha("c") }, candidate, buildReport),
    /固定基础镜像身份不匹配/u,
  );
});

void test("Sparkplug 构建真实临时上下文只传固定载荷，绑定本地镜像 ID 并回收目录", () => {
  const calls = [];
  let context;
  const files = payload();
  const run = (args) => {
    calls.push(args);
    if (args[0] === "pull") return { status: 0, stdout: "" };
    if (args[0] === "image")
      return { status: 0, stdout: JSON.stringify(args.at(-1) === candidate.Id ? candidate : base) };
    assert.equal(args[0], "build");
    context = args.at(-1);
    const metadata = args[args.indexOf("--metadata-file") + 1];
    assert.deepEqual(readdirSync(context), ["Dockerfile", "payload"]);
    for (const [name, bytes] of files)
      assert.deepEqual(readFileSync(join(context, "payload", name)), bytes);
    assert.equal(readFileSync(join(context, "Dockerfile"), "utf8"), SPARKPLUG_BUILD_DOCKERFILE);
    writeFileSync(metadata, JSON.stringify(buildReport));
    return { status: 0, stdout: "" };
  };
  const report = buildSparkplugPayload(files, run);
  assert.equal(report.imageIdKind, "CONFIG_DIGEST");
  assert.equal(report.imageId, candidate.Id);
  assert.equal(report.imageTargetDigest, buildTargetDigest);
  assert.equal(report.inventory.length, 15);
  assert.equal(report.contextReclaimed, true);
  assert.equal(report.startupAdmitted, false);
  assert.equal(report.brokerStarted, false);
  assert.equal(report.imageSecurityVerified, false);
  assert.equal(existsSync(context), false);
  assert.deepEqual(
    calls.map((args) => args[0]),
    ["pull", "image", "build", "image"],
  );
  assert.deepEqual(calls[2].slice(0, 10), [
    "build",
    "--builder",
    "default",
    "--platform",
    "linux/amd64",
    "--network",
    "none",
    "--pull=false",
    "--load",
    "--metadata-file",
  ]);
});

void test("Sparkplug containerd 实际构建按目标描述符查询候选并回收上下文", () => {
  const baseManifest = "sha256:540a2213eec76caba2ed5ec727034267a0537c98e94d0d469003f5db909fee72";
  const targetDigest = sha("c");
  const baseContainerd = {
    ...base,
    Id: baseManifest,
    Descriptor: {
      digest: baseManifest,
      mediaType: "application/vnd.oci.image.manifest.v1+json",
      size: 2048,
    },
  };
  const descriptor = {
    digest: targetDigest,
    mediaType: "application/vnd.oci.image.manifest.v1+json",
    size: 1024,
    annotations: { "config.digest": candidate.Id },
  };
  const candidateContainerd = {
    ...candidate,
    Id: targetDigest,
    Descriptor: descriptor,
  };
  const metadataReport = {
    "containerimage.config.digest": candidate.Id,
    "containerimage.digest": targetDigest,
    "containerimage.descriptor": descriptor,
  };
  const calls = [];
  let context;
  const files = payload();
  const run = (args) => {
    calls.push(args);
    if (args[0] === "pull") return { status: 0, stdout: "" };
    if (args[0] === "image") {
      const id = args.at(-1);
      if (calls.length === 2) {
        assert.equal(id, `docker.io/library/eclipse-temurin@${baseManifest}`);
        return { status: 0, stdout: JSON.stringify(baseContainerd) };
      }
      assert.equal(id, targetDigest);
      return { status: 0, stdout: JSON.stringify(candidateContainerd) };
    }
    assert.equal(args[0], "build");
    context = args.at(-1);
    writeFileSync(args[args.indexOf("--metadata-file") + 1], JSON.stringify(metadataReport));
    return { status: 0, stdout: "" };
  };
  const result = buildSparkplugPayload(files, run);
  assert.equal(result.imageIdKind, "TARGET_DESCRIPTOR");
  assert.equal(result.imageId, targetDigest);
  assert.equal(result.imageConfigDigest, candidate.Id);
  assert.equal(result.baseImageId, baseManifest);
  assert.equal(result.contextReclaimed, true);
  assert.equal(result.startupAdmitted, false);
  assert.equal(result.brokerStarted, false);
  assert.equal(existsSync(context), false);
  assert.deepEqual(
    calls.map((args) => args[0]),
    ["pull", "image", "build", "image"],
  );
});

void test("Sparkplug containerd 同次构建缺少配置摘要仍绑定目标并回收上下文", () => {
  const baseManifest = "sha256:540a2213eec76caba2ed5ec727034267a0537c98e94d0d469003f5db909fee72";
  const targetDigest = sha("c");
  const baseContainerd = {
    ...base,
    Id: baseManifest,
    Descriptor: {
      digest: baseManifest,
      mediaType: "application/vnd.oci.image.manifest.v1+json",
      size: 2048,
    },
  };
  for (const mediaType of [
    "application/vnd.oci.image.manifest.v1+json",
    "application/vnd.oci.image.index.v1+json",
  ]) {
    const descriptor = { digest: targetDigest, mediaType, size: 1024 };
    const metadata = {
      "containerimage.digest": targetDigest,
      "containerimage.descriptor": descriptor,
    };
    const calls = [];
    let context;
    const run = (args) => {
      calls.push(args[0]);
      if (args[0] === "pull") return { status: 0, stdout: "" };
      if (args[0] === "image") {
        if (calls.length === 2) return { status: 0, stdout: JSON.stringify(baseContainerd) };
        assert.equal(args.at(-1), targetDigest);
        return {
          status: 0,
          stdout: JSON.stringify({ ...candidate, Id: targetDigest, Descriptor: descriptor }),
        };
      }
      assert.equal(args[0], "build");
      context = args.at(-1);
      writeFileSync(args[args.indexOf("--metadata-file") + 1], JSON.stringify(metadata));
      return { status: 0, stdout: "" };
    };
    const result = buildSparkplugPayload(payload(), run);
    assert.equal(result.imageId, targetDigest);
    assert.equal(result.imageConfigDigest, null);
    assert.equal(result.imageTargetDigest, targetDigest);
    assert.equal(result.contextReclaimed, true);
    assert.equal(result.startupAdmitted, false);
    assert.equal(result.brokerStarted, false);
    assert.equal(existsSync(context), false);
    assert.deepEqual(calls, ["pull", "image", "build", "image"]);
  }
});

void test("Sparkplug 构建成功后元数据身份无效仍回收上下文且不查询候选", () => {
  let context;
  const calls = [];
  const run = (args) => {
    calls.push(args[0]);
    if (args[0] === "pull") return { status: 0, stdout: "" };
    if (args[0] === "image") return { status: 0, stdout: JSON.stringify(base) };
    assert.equal(args[0], "build");
    context = args.at(-1);
    writeFileSync(args[args.indexOf("--metadata-file") + 1], JSON.stringify({}));
    return { status: 0, stdout: "" };
  };
  assert.throws(() => buildSparkplugPayload(payload(), run), /目标摘要缺失或格式无效/u);
  assert.equal(existsSync(context), false);
  assert.deepEqual(calls, ["pull", "image", "build"]);
});

void test("Sparkplug 构建失败回收上下文且不检查或启动候选镜像", () => {
  let context;
  const calls = [];
  const run = (args) => {
    calls.push(args[0]);
    if (args[0] === "pull") return { status: 0, stdout: "" };
    if (args[0] === "image") return { status: 0, stdout: JSON.stringify(base) };
    context = args.at(-1);
    return { status: 1, stderr: "外部敏感诊断" };
  };
  assert.throws(() => buildSparkplugPayload(payload(), run), {
    message: "Sparkplug 候选镜像构建失败",
  });
  assert.equal(existsSync(context), false);
  assert.deepEqual(calls, ["pull", "image", "build"]);
  const files = payload();
  files.set("../越界", Buffer.from("非法"));
  assert.throws(
    () => buildSparkplugPayload(files, () => assert.fail("不应调用 Docker")),
    /固定白名单/u,
  );
});

void test("Sparkplug 真实命令拒绝任意参数和远端构建器覆盖", () => {
  const entry = fileURLToPath(new URL("./sparkplug-broker-build.mjs", import.meta.url));
  for (const args of [[], ["--confirm-build-sparkplug-lab", "任意路径"]]) {
    const result = spawnSync(process.execPath, [entry, ...args], { encoding: "utf8" });
    assert.equal(result.status, 1);
    assert.equal(result.stderr.trim(), "Sparkplug 镜像构建需要唯一固定确认参数");
    assert.equal(result.stdout, "");
  }
  const result = spawnSync(process.execPath, [entry, "--confirm-build-sparkplug-lab"], {
    encoding: "utf8",
    env: { ...process.env, BUILDX_BUILDER: "remote" },
  });
  assert.equal(result.status, 1);
  assert.equal(result.stderr.trim(), "Sparkplug 镜像构建拒绝外部构建器覆盖");
});
