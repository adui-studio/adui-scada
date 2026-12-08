const BASE_MANIFEST = "sha256:540a2213eec76caba2ed5ec727034267a0537c98e94d0d469003f5db909fee72";
const BASE_CONFIG = "sha256:c0354c31371187cc74d3db319eb0d02e4fe5e748a5a680baab9897e1b9e47762";
export const SPARKPLUG_BUILD_BASE = `docker.io/library/eclipse-temurin@${BASE_MANIFEST}`;

const MANIFEST_TYPES = new Set([
  "application/vnd.oci.image.manifest.v1+json",
  "application/vnd.docker.distribution.manifest.v2+json",
]);
const INDEX_TYPES = new Set([
  "application/vnd.oci.image.index.v1+json",
  "application/vnd.docker.distribution.manifest.list.v2+json",
]);

export class SparkplugBuildError extends Error {}

function fail(message) {
  throw new SparkplugBuildError(message);
}

function isImageId(value) {
  return typeof value === "string" && /^sha256:[0-9a-f]{64}$/u.test(value);
}

function descriptorMatches(descriptor, digest) {
  return (
    isImageId(digest) &&
    descriptor?.digest === digest &&
    Number.isSafeInteger(descriptor.size) &&
    descriptor.size > 0 &&
    (MANIFEST_TYPES.has(descriptor.mediaType) || INDEX_TYPES.has(descriptor.mediaType))
  );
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

/**
 * Docker Engine 传统镜像存储以配置摘要作为 Id；containerd 镜像存储以目标描述符摘要作为 Id，
 * 并返回 Descriptor。固定基础输入为平台清单摘要，两个存储模式必须分别精确匹配。
 */
export function verifySparkplugBaseImage(base) {
  const layers = imageLayers(base);
  const descriptor = base.Descriptor;
  if (layers.length === 5) {
    if ((descriptor === undefined || descriptor === null) && base.Id === BASE_CONFIG) {
      return "CONFIG_DIGEST";
    }
    if (
      base.Id === BASE_MANIFEST &&
      descriptorMatches(descriptor, BASE_MANIFEST) &&
      MANIFEST_TYPES.has(descriptor.mediaType)
    ) {
      return "TARGET_DESCRIPTOR";
    }
  }
  const descriptorDigest = descriptor?.digest;
  fail(
    `Sparkplug 固定基础镜像身份不匹配：本地 ID=${base.Id}，描述符=${isImageId(descriptorDigest) ? descriptorDigest : "无有效摘要"}，层数=${layers.length}`,
  );
}

/** 校验同次 Buildx 导出响应；containerd 可因 prefer-image-digest 省略配置摘要。 */
export function readSparkplugBuildIdentity(base, report) {
  const imageIdKind = verifySparkplugBaseImage(base);
  if (report === null || typeof report !== "object" || Array.isArray(report)) {
    fail("Sparkplug 构建报告镜像标识或描述符无效：报告结构无效");
  }
  const targetDigest = report["containerimage.digest"];
  const descriptor = report["containerimage.descriptor"];
  if (!isImageId(targetDigest)) {
    fail("Sparkplug 构建报告镜像标识或描述符无效：目标摘要缺失或格式无效");
  }
  if (!descriptorMatches(descriptor, targetDigest)) {
    fail("Sparkplug 构建报告镜像标识或描述符无效：目标描述符缺失或不匹配");
  }
  const hasConfigDigest = Object.hasOwn(report, "containerimage.config.digest");
  const configDigest = report["containerimage.config.digest"];
  if (!hasConfigDigest && imageIdKind === "CONFIG_DIGEST") {
    fail("Sparkplug 构建报告镜像标识或描述符无效：传统存储缺少配置摘要");
  }
  if (hasConfigDigest && !isImageId(configDigest)) {
    fail("Sparkplug 构建报告镜像标识或描述符无效：配置摘要格式无效");
  }
  const annotations = descriptor.annotations;
  if (
    annotations !== undefined &&
    (annotations === null || typeof annotations !== "object" || Array.isArray(annotations))
  ) {
    fail("Sparkplug 构建报告镜像标识或描述符无效：描述符注解结构无效");
  }
  const annotationDigest = annotations?.["config.digest"];
  if (
    annotationDigest !== undefined &&
    (!isImageId(annotationDigest) || (hasConfigDigest && annotationDigest !== configDigest))
  ) {
    fail("Sparkplug 构建报告镜像标识或描述符无效：配置摘要注解无效或不匹配");
  }
  return Object.freeze({
    imageIdKind,
    imageId: imageIdKind === "CONFIG_DIGEST" ? configDigest : targetDigest,
    // 配置摘要缺失时如实报告 null，不以 manifest 或 index 摘要冒充。
    imageConfigDigest: hasConfigDigest ? configDigest : null,
    imageTargetDigest: targetDigest,
  });
}

function isEmptyMap(value) {
  return (
    value === null ||
    value === undefined ||
    (typeof value === "object" && !Array.isArray(value) && Object.keys(value).length === 0)
  );
}

/** 绑定同次构建标识、基础 DiffID 前缀与禁止启动配置，不等于签名或运行态证明。 */
export function verifySparkplugBuildImage(base, image, report) {
  const identity = readSparkplugBuildIdentity(base, report);
  const baseLayers = imageLayers(base);
  const layers = imageLayers(image);
  const config = image.Config;
  const descriptor = report["containerimage.descriptor"];
  const localIdentityMatches =
    identity.imageIdKind === "CONFIG_DIGEST"
      ? image.Id === identity.imageConfigDigest &&
        (image.Descriptor === undefined || image.Descriptor === null)
      : image.Id === identity.imageTargetDigest &&
        descriptorMatches(image.Descriptor, identity.imageTargetDigest) &&
        image.Descriptor.mediaType === descriptor.mediaType &&
        image.Descriptor.size === descriptor.size;
  if (!localIdentityMatches) {
    fail("Sparkplug 候选镜像来源或禁止启动配置不匹配：本地镜像 ID 或目标描述符");
  }
  if (
    layers.length <= baseLayers.length ||
    !baseLayers.every((layer, index) => layer === layers[index])
  ) {
    fail("Sparkplug 候选镜像来源或禁止启动配置不匹配：基础层或追加层");
  }
  if (
    config?.User !== "10000:10000" ||
    config.WorkingDir !== "/opt/hivemq" ||
    config.Labels?.["org.adui.scada.scope"] !== "sparkplug-nonproduction-lab"
  ) {
    fail("Sparkplug 候选镜像来源或禁止启动配置不匹配：用户、工作目录或实验标签");
  }
  if (
    JSON.stringify(config.Entrypoint) !== '["/bin/false"]' ||
    (config.Cmd !== null &&
      config.Cmd !== undefined &&
      !(Array.isArray(config.Cmd) && config.Cmd.length === 0))
  ) {
    fail("Sparkplug 候选镜像来源或禁止启动配置不匹配：默认入口或命令");
  }
  if (!isEmptyMap(config.Volumes) || !isEmptyMap(config.ExposedPorts)) {
    fail("Sparkplug 候选镜像来源或禁止启动配置不匹配：默认卷或端口");
  }
  return Object.freeze({
    ...identity,
    baseImageId: base.Id,
    baseConfigDigest: BASE_CONFIG,
    baseManifestDigest: BASE_MANIFEST,
    baseLayers: baseLayers.length,
    addedLayers: layers.length - baseLayers.length,
  });
}
