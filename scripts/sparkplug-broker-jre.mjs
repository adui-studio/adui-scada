import { Buffer } from "node:buffer";
import { createHash } from "node:crypto";

// HiveMQ CE 2026.5 固定上游 gradle/oci.versions.toml 中的基线，非安全准入。
export const SPARKPLUG_JRE_INDEX =
  "sha256:d093fd300f28471656f523ae8ea59860c29d437a82f5cfba02a102d1b316f6b4";
const REPOSITORY = "docker.io/library/eclipse-temurin";
const PLATFORM = "linux/amd64";
export const SPARKPLUG_JRE_IMAGE = `${REPOSITORY}:21-jre-noble@${SPARKPLUG_JRE_INDEX}`;
const INDEX_TYPES = new Set([
  "application/vnd.oci.image.index.v1+json",
  "application/vnd.docker.distribution.manifest.list.v2+json",
]);
const MANIFEST_TYPES = new Set([
  "application/vnd.oci.image.manifest.v1+json",
  "application/vnd.docker.distribution.manifest.v2+json",
]);

export class SparkplugJreReviewError extends Error {}

function isDigest(value) {
  return typeof value === "string" && /^sha256:[a-f0-9]{64}$/u.test(value);
}

function parsePinned(raw, digest, size) {
  if (typeof raw !== "string" || Buffer.byteLength(raw) > 1024 * 1024 || !isDigest(digest)) {
    throw new SparkplugJreReviewError("Sparkplug JRE 固定清单输入无效");
  }
  // Docker CLI 可能额外输出一个换行；只接受实际 SHA-256 匹配的原文，不重排 JSON。
  const candidates = [raw];
  if (raw.endsWith("\r\n")) candidates.push(raw.slice(0, -2));
  else if (raw.endsWith("\n")) candidates.push(raw.slice(0, -1));
  const match = candidates.find(
    (value) =>
      (size === undefined || Buffer.byteLength(value) === size) &&
      `sha256:${createHash("sha256").update(value).digest("hex")}` === digest,
  );
  if (match === undefined)
    throw new SparkplugJreReviewError("Sparkplug JRE 固定清单摘要或长度不匹配");
  try {
    return JSON.parse(match);
  } catch {
    throw new SparkplugJreReviewError("Sparkplug JRE 固定清单 JSON 无效");
  }
}

function descriptorValid(value) {
  return value && isDigest(value.digest) && Number.isSafeInteger(value.size) && value.size > 0;
}

/** 纯审核函数允许合成金样；真实入口始终使用上游固定索引。 */
export function inspectSparkplugJreIndex(raw, digest) {
  const index = parsePinned(raw, digest);
  if (
    index?.schemaVersion !== 2 ||
    !INDEX_TYPES.has(index.mediaType) ||
    !Array.isArray(index.manifests)
  ) {
    throw new SparkplugJreReviewError("Sparkplug JRE 镜像索引结构无效");
  }
  const matches = index.manifests.filter(
    (item) => item?.platform?.os === "linux" && item.platform.architecture === "amd64",
  );
  if (
    matches.length !== 1 ||
    !descriptorValid(matches[0]) ||
    !MANIFEST_TYPES.has(matches[0].mediaType)
  ) {
    throw new SparkplugJreReviewError("Sparkplug JRE 固定平台描述符无效或不唯一");
  }
  const { digest: manifest, size, mediaType } = matches[0];
  return Object.freeze({ digest: manifest, size, mediaType });
}

/** 校验同一索引指向的平台清单原始字节及描述符，不宣称已核验全部层内容。 */
export function inspectSparkplugJreManifest(raw, descriptor) {
  if (!descriptorValid(descriptor) || !MANIFEST_TYPES.has(descriptor.mediaType)) {
    throw new SparkplugJreReviewError("Sparkplug JRE 固定平台描述符无效");
  }
  const manifest = parsePinned(raw, descriptor.digest, descriptor.size);
  if (
    manifest?.schemaVersion !== 2 ||
    manifest.mediaType !== descriptor.mediaType ||
    !descriptorValid(manifest.config) ||
    !Array.isArray(manifest.layers) ||
    manifest.layers.length === 0 ||
    !manifest.layers.every(descriptorValid)
  )
    throw new SparkplugJreReviewError("Sparkplug JRE 平台清单结构无效");
  return Object.freeze({
    manifestDigest: descriptor.digest,
    configDigest: manifest.config.digest,
    layerCount: manifest.layers.length,
  });
}

function checked(run, args, stage, timeout = 30000) {
  const result = run(args, false, timeout);
  if (result.error || result.status !== 0 || typeof result.stdout !== "string") {
    throw new SparkplugJreReviewError(`Sparkplug JRE 取证失败：${stage}`);
  }
  return result.stdout;
}

/** 只查询固定上游基线和 Linux AMD64 平台清单，不拉取到本地引擎、不构建。 */
export function collectSparkplugJreEvidence(run) {
  const architecture = checked(run, ["info", "--format", "{{.Architecture}}"], "引擎架构").trim();
  if (architecture !== "x86_64" && architecture !== "amd64")
    throw new SparkplugJreReviewError("Sparkplug JRE 仅审核 Linux AMD64 平台");
  const index = inspectSparkplugJreIndex(
    checked(
      run,
      ["buildx", "imagetools", "inspect", "--raw", SPARKPLUG_JRE_IMAGE],
      "固定索引",
      60000,
    ),
    SPARKPLUG_JRE_INDEX,
  );
  const manifest = inspectSparkplugJreManifest(
    checked(
      run,
      ["buildx", "imagetools", "inspect", "--raw", `${REPOSITORY}@${index.digest}`],
      "平台清单",
      60000,
    ),
    index,
  );
  return Object.freeze({
    image: SPARKPLUG_JRE_IMAGE,
    platform: PLATFORM,
    indexDigest: SPARKPLUG_JRE_INDEX,
    ...manifest,
    imageSecurityVerified: false,
    startupAdmitted: false,
    brokerStarted: false,
  });
}

/** 仅由同次已核验平台清单的宿主入口调用；扫描器原始报告保留，不能据扫描退出码启动。 */
export function scanSparkplugJreEvidence(run, evidence) {
  if (
    evidence?.image !== SPARKPLUG_JRE_IMAGE ||
    evidence.platform !== PLATFORM ||
    evidence.indexDigest !== SPARKPLUG_JRE_INDEX ||
    !isDigest(evidence.manifestDigest)
  )
    throw new SparkplugJreReviewError("Sparkplug JRE 扫描证据无效");
  const version = checked(run, ["scout", "version"], "扫描器版本");
  if (!version.trim()) throw new SparkplugJreReviewError("Sparkplug JRE 扫描器版本未确认");
  const result = run(
    [
      "scout",
      "cves",
      "--exit-code",
      "--format",
      "packages",
      "--platform",
      PLATFORM,
      `registry://${REPOSITORY}@${evidence.manifestDigest}`,
    ],
    true,
    300000,
  );
  if (result.error || (result.status !== 0 && result.status !== 2))
    throw new SparkplugJreReviewError("Sparkplug JRE 漏洞扫描未完成，禁止启动");
  return Object.freeze({
    ...evidence,
    status: result.status === 2 ? "JRE_SCAN_FINDINGS" : "JRE_SCAN_NO_FINDINGS",
    scannerExitCode: result.status,
    imageSecurityVerified: false,
    startupAdmitted: false,
    brokerStarted: false,
  });
}
