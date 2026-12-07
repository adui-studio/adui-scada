import { Buffer } from "node:buffer";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { crc32, inflateRawSync } from "node:zlib";
import {
  inspectSparkplugZipDirectory,
  reviewSparkplugArchiveLayout,
} from "./sparkplug-broker-layout.mjs";
import { SPARKPLUG_RBAC_EXTENSION_CONFIG } from "./sparkplug-broker-rbac.mjs";
import { readVerifiedSparkplugBrokerSources } from "./sparkplug-broker-source.mjs";

const BASE =
  "docker.io/library/eclipse-temurin@sha256:540a2213eec76caba2ed5ec727034267a0537c98e94d0d469003f5db909fee72";
const BASE_ID = "sha256:c0354c31371187cc74d3db319eb0d02e4fe5e748a5a680baab9897e1b9e47762";
const CONFIG_SHA = "2e8dea785e4872b93b69a1a50fce8bb63d207dc3a9a5a6aac04f65676fb82c11";
const BROKER_ROOT = "hivemq-ce-2026.5/";
const EXTENSION_ROOT = "hivemq-file-rbac-extension/";
const EXTENSION_DEST = `extensions/${EXTENSION_ROOT}`;
const BROKER_FILES = Object.freeze([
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
]);
const RBAC_FILES = Object.freeze([
  "hivemq-extension.xml",
  "hivemq-file-rbac-extension-4.6.20.jar",
  "LICENSE",
]);
export const SPARKPLUG_BUILD_DOCKERFILE = `FROM ${BASE}
LABEL org.adui.scada.scope="sparkplug-nonproduction-lab"
COPY --chown=10000:10000 payload/ /opt/hivemq/
WORKDIR /opt/hivemq
ENV HOME=/opt/hivemq HIVEMQ_JMX_ENABLED=false HIVEMQ_ALLOW_ALL_CLIENTS=false
USER 10000:10000
ENTRYPOINT ["/bin/false"]
`;

class SparkplugBuildError extends Error {}

function fail(message) {
  throw new SparkplugBuildError(message);
}

/** 先复用完整目录审核，再仅在同一缓冲区读取指定普通文件，校验实际长度与 CRC。 */
export function readSparkplugZipFiles(bytes, names) {
  const entries = inspectSparkplugZipDirectory(bytes);
  if (!Array.isArray(names)) fail("Sparkplug 提取白名单无效");
  const wanted = new Set(names);
  if (wanted.size !== names.length || names.length === 0) fail("Sparkplug 提取白名单无效");
  const files = new Map();
  let offset = bytes.readUInt32LE(bytes.length - 6);
  for (const entry of entries) {
    if (wanted.has(entry.name)) {
      if (entry.directory || entry.size === 0 || entry.size > 256 * 1024 * 1024) {
        fail("Sparkplug 固定载荷长度无效");
      }
      const local = bytes.readUInt32LE(offset + 42);
      const start = local + 30 + bytes.readUInt16LE(local + 26) + bytes.readUInt16LE(local + 28);
      const compressed = bytes.subarray(start, start + entry.compressedSize);
      let payload;
      try {
        if (bytes.readUInt16LE(offset + 10) === 0) payload = Buffer.from(compressed);
        else {
          const result = inflateRawSync(compressed, { info: true, maxOutputLength: entry.size });
          if (result.engine.bytesWritten !== compressed.length)
            fail("Sparkplug 压缩载荷存在剩余字节");
          payload = result.buffer;
        }
      } catch (error) {
        if (error instanceof SparkplugBuildError) throw error;
        fail("Sparkplug 固定载荷解码失败");
      }
      if (payload.length !== entry.size || crc32(payload) !== bytes.readUInt32LE(offset + 16)) {
        fail("Sparkplug 固定载荷长度或 CRC 不匹配");
      }
      files.set(entry.name, payload);
    }
    offset +=
      46 +
      bytes.readUInt16LE(offset + 28) +
      bytes.readUInt16LE(offset + 30) +
      bytes.readUInt16LE(offset + 32);
  }
  if (files.size !== wanted.size) fail("Sparkplug 固定载荷文件缺失");
  return files;
}

/** 纯装配候选，不执行 JAR、不写入凭据；真实入口还须核对固定发行摘要。 */
export function assembleSparkplugBuildPayload(brokerBytes, rbacBytes, config) {
  const layout = reviewSparkplugArchiveLayout(
    inspectSparkplugZipDirectory(brokerBytes),
    inspectSparkplugZipDirectory(rbacBytes),
  );
  if (layout.extensionRoot !== EXTENSION_ROOT) fail("Sparkplug 实际扩展根目录发生变化");
  const broker = readSparkplugZipFiles(
    brokerBytes,
    BROKER_FILES.map((name) => BROKER_ROOT + name),
  );
  const rbac = readSparkplugZipFiles(
    rbacBytes,
    RBAC_FILES.map((name) => EXTENSION_ROOT + name),
  );
  const files = new Map();
  for (const name of BROKER_FILES) files.set(name, broker.get(BROKER_ROOT + name));
  for (const name of RBAC_FILES) files.set(EXTENSION_DEST + name, rbac.get(EXTENSION_ROOT + name));
  files.set("conf/config.xml", Buffer.from(config));
  files.set(EXTENSION_DEST + "conf/config.xml", Buffer.from(SPARKPLUG_RBAC_EXTENSION_CONFIG));
  return { layout, files };
}

function digest(value) {
  return createHash("sha256").update(value).digest("hex");
}

function isImageId(value) {
  return typeof value === "string" && /^sha256:[0-9a-f]{64}$/u.test(value);
}

function imageLayers(image) {
  const layers = image?.RootFS?.Layers;
  if (
    image?.Os !== "linux" ||
    image.Architecture !== "amd64" ||
    !isImageId(image.Id) ||
    image.RootFS?.Type !== "layers" ||
    !Array.isArray(layers) ||
    !layers.every(isImageId)
  ) {
    fail("Sparkplug 本地镜像身份结构无效");
  }
  return layers;
}

/** 本地层前缀与配置绑定；这不是完整签名构建证明或运行态验收。 */
export function verifySparkplugBuildImage(base, image, expectedId) {
  const baseLayers = imageLayers(base);
  const layers = imageLayers(image);
  const config = image.Config;
  if (
    base.Id !== BASE_ID ||
    baseLayers.length !== 5 ||
    image.Id !== expectedId ||
    layers.length <= baseLayers.length ||
    !baseLayers.every((layer, index) => layer === layers[index]) ||
    config?.User !== "10000:10000" ||
    config.WorkingDir !== "/opt/hivemq" ||
    config.Labels?.["org.adui.scada.scope"] !== "sparkplug-nonproduction-lab" ||
    JSON.stringify(config.Entrypoint) !== '["/bin/false"]' ||
    (config.Cmd !== null && !(Array.isArray(config.Cmd) && config.Cmd.length === 0)) ||
    (config.Volumes !== null &&
      config.Volumes !== undefined &&
      Object.keys(config.Volumes).length !== 0) ||
    (config.ExposedPorts !== null &&
      config.ExposedPorts !== undefined &&
      Object.keys(config.ExposedPorts).length !== 0)
  ) {
    fail("Sparkplug 候选镜像来源或禁止启动配置不匹配");
  }
  return Object.freeze({
    imageId: image.Id,
    baseImageId: base.Id,
    baseLayers: baseLayers.length,
    addedLayers: layers.length - baseLayers.length,
  });
}

function checked(run, args, stage, timeout = 30000) {
  const result = run(args, false, timeout);
  if (result.error || result.status !== 0) fail(`Sparkplug ${stage}失败`);
  return result.stdout;
}

function inspectImage(run, id) {
  const raw = checked(run, ["image", "inspect", "--format", "{{json .}}", id], "本地镜像读取");
  try {
    return JSON.parse(raw);
  } catch {
    fail("Sparkplug 本地镜像报告格式无效");
  }
}

/** 仅供可信固定宿主入口调用；生成短命独立上下文，构建并核验，不创建运行容器。 */
export function buildSparkplugCandidate(root, run) {
  const { artifacts, brokerBytes, rbacBytes } = readVerifiedSparkplugBrokerSources(root);
  const config = readFileSync(join(root, "deploy/docker/sparkplug-broker-config.xml"));
  if (digest(config) !== CONFIG_SHA) fail("Sparkplug 固定候选配置摘要不匹配");
  const { files, layout } = assembleSparkplugBuildPayload(brokerBytes, rbacBytes, config);
  if (
    layout.broker.entryCount !== 49 ||
    layout.rbac.entryCount !== 7 ||
    layout.broker.directorySha256 !==
      "8737958f3dca2f2dd7d1a8c0a2e6473d0b68616a6ae46d3544e426ecf30ac034" ||
    layout.rbac.directorySha256 !==
      "f14874ad7705c4e47e0ec209ed1da2a8ec88062e092f8ccded0279278f0aa832"
  ) {
    fail("Sparkplug 归档布局与实际验收证据不一致");
  }
  return { artifacts, ...buildSparkplugPayload(files, run) };
}

/** 内部固定载荷装配器；测试可注入 Docker 替身，真实入口仍先核验两份官方归档。 */
export function buildSparkplugPayload(files, run) {
  const expected = [
    ...BROKER_FILES,
    ...RBAC_FILES.map((name) => EXTENSION_DEST + name),
    "conf/config.xml",
    EXTENSION_DEST + "conf/config.xml",
  ];
  if (
    !(files instanceof Map) ||
    files.size !== expected.length ||
    expected.some((name) => !Buffer.isBuffer(files.get(name)) || files.get(name).length === 0)
  ) {
    fail("Sparkplug 构建载荷不符合固定白名单");
  }
  const inventory = Array.from(files, ([path, bytes]) => ({
    path,
    size: bytes.length,
    sha256: digest(bytes),
  }));
  const temporary = mkdtempSync(join(tmpdir(), "adui-sparkplug-build-"));
  const failures = [];
  let image;
  try {
    const context = join(temporary, "context");
    mkdirSync(context);
    writeFileSync(join(context, "Dockerfile"), SPARKPLUG_BUILD_DOCKERFILE, { flag: "wx" });
    for (const [name, bytes] of files) {
      const target = join(context, "payload", name);
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, bytes, { flag: "wx" });
    }
    checked(run, ["pull", "--platform", "linux/amd64", BASE], "固定基础镜像获取", 300000);
    const base = inspectImage(run, BASE);
    if (base.Id !== BASE_ID || imageLayers(base).length !== 5)
      fail("Sparkplug 固定基础镜像身份不匹配");
    const metadata = join(temporary, "metadata.json");
    checked(
      run,
      [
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
        metadata,
        context,
      ],
      "候选镜像构建",
      300000,
    );
    let report;
    try {
      report = JSON.parse(readFileSync(metadata, "utf8"));
    } catch {
      fail("Sparkplug 构建元数据读取或解析失败");
    }
    const id = report?.["containerimage.config.digest"];
    if (!isImageId(id)) fail("Sparkplug 构建报告镜像标识无效");
    image = verifySparkplugBuildImage(base, inspectImage(run, id), id);
  } catch (error) {
    failures.push(
      error instanceof SparkplugBuildError
        ? error
        : new SparkplugBuildError("Sparkplug 候选镜像装配失败"),
    );
  }
  try {
    rmSync(temporary, { recursive: true, force: true });
  } catch {
    failures.push(new SparkplugBuildError("Sparkplug 临时构建上下文回收失败"));
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, "Sparkplug 装配与回收均失败");
  return {
    status: "SPARKPLUG_BROKER_CANDIDATE_BUILT",
    ...image,
    inventory,
    contextReclaimed: true,
    archiveContentsExtracted: true,
    imageSecurityVerified: false,
    extensionCompatibilityVerified: false,
    startupAdmitted: false,
    brokerStarted: false,
  };
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    if (process.argv.length !== 3 || process.argv[2] !== "--confirm-build-sparkplug-lab")
      fail("Sparkplug 镜像构建需要唯一固定确认参数");
    for (const key of ["BUILDX_BUILDER", "BUILDX_CONFIG", "BUILDKIT_HOST", "DOCKER_BUILDKIT"]) {
      if (process.env[key]) fail("Sparkplug 镜像构建拒绝外部构建器覆盖");
    }
    const { createLocalDockerRunner } = await import("./docker-opcua-lab.mjs");
    const { run } = createLocalDockerRunner();
    const report = buildSparkplugCandidate(resolve(import.meta.dirname, ".."), run);
    process.stdout.write(`${JSON.stringify(report)}\n`);
  } catch (error) {
    const message =
      error instanceof SparkplugBuildError || error instanceof AggregateError
        ? error.message
        : "Sparkplug 候选构建未完成，外部异常已脱敏";
    process.stderr.write(`${message}\n`);
    process.exitCode = 1;
  }
}
