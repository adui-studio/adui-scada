import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";
import { isDeepStrictEqual } from "node:util";

const CONFIRM = "--confirm-build-sparkplug-clients";
const PLATFORM = "linux/amd64";
const DOCKERFILE = "deploy/docker/Dockerfile.mqtt-lab";
const SCOPE = "sparkplug-nonproduction-lab";
const ROLES = Object.freeze({
  edge: "apps/mqtt-simulator/src/sparkplug-client-main.mjs",
  gateway: "apps/gateway/src/sparkplug-client-main.mjs",
});
const MEDIA_TYPES = new Set([
  "application/vnd.oci.image.manifest.v1+json",
  "application/vnd.oci.image.index.v1+json",
  "application/vnd.docker.distribution.manifest.v2+json",
  "application/vnd.docker.distribution.manifest.list.v2+json",
]);
const ENVIRONMENT = Object.freeze({
  NODE_ENV: "production",
  NODE_VERSION: "24.18.0",
  HOME: "/tmp/mqtt-home",
  XDG_CONFIG_HOME: "/tmp/mqtt-config",
  XDG_DATA_HOME: "/tmp/mqtt-data",
  XDG_CACHE_HOME: "/tmp/mqtt-cache",
  TMPDIR: "/tmp",
});
class ClientBuildError extends Error {}

function fail(stage) {
  throw new ClientBuildError("Sparkplug 客户端镜像构建失败：" + stage);
}

function isDigest(value) {
  return typeof value === "string" && /^sha256:[0-9a-f]{64}$/u.test(value);
}

function isCommit(value) {
  return typeof value === "string" && /^[0-9a-f]{40}$/u.test(value);
}

function emptyMap(value) {
  return (
    value === undefined ||
    value === null ||
    (typeof value === "object" && !Array.isArray(value) && Object.keys(value).length === 0)
  );
}

function descriptorMatches(value, digest) {
  return (
    value?.digest === digest &&
    MEDIA_TYPES.has(value.mediaType) &&
    Number.isSafeInteger(value.size) &&
    value.size > 0
  );
}

/** 同次导出标识须与配置或目标摘要一致；传统存储不得省略配置摘要。 */
export function verifySparkplugClientImage(role, commit, iid, report, image) {
  if (!Object.hasOwn(ROLES, role) || !isCommit(commit) || !isDigest(iid)) fail("候选标识无效");
  const target = report?.["containerimage.digest"];
  const descriptor = report?.["containerimage.descriptor"];
  const hasConfig = Object.hasOwn(report ?? {}, "containerimage.config.digest");
  const configDigest = report?.["containerimage.config.digest"];
  if (
    !isDigest(target) ||
    !descriptorMatches(descriptor, target) ||
    (hasConfig && !isDigest(configDigest))
  )
    fail("同次构建元数据无效");
  if (
    descriptor.annotations !== undefined &&
    (descriptor.annotations === null ||
      typeof descriptor.annotations !== "object" ||
      Array.isArray(descriptor.annotations))
  )
    fail("构建配置摘要注解结构无效");
  const annotation = descriptor.annotations?.["config.digest"];
  if (
    annotation !== undefined &&
    (!isDigest(annotation) || (hasConfig && annotation !== configDigest))
  )
    fail("构建配置摘要注解不一致");
  if (image?.Id !== iid || image.Os !== "linux" || image.Architecture !== "amd64")
    fail("本地镜像标识或平台不匹配");
  const traditional = image.Descriptor === undefined || image.Descriptor === null;
  if (
    traditional
      ? !hasConfig || iid !== configDigest
      : iid !== target ||
        !descriptorMatches(image.Descriptor, target) ||
        image.Descriptor.mediaType !== descriptor.mediaType ||
        image.Descriptor.size !== descriptor.size
  )
    fail("本地镜像与构建摘要不匹配");
  const layers = image.RootFS?.Layers;
  if (
    image.RootFS?.Type !== "layers" ||
    !Array.isArray(layers) ||
    layers.length === 0 ||
    !layers.every(isDigest)
  )
    fail("镜像层标识无效");
  const config = image.Config;
  if (
    config?.User !== "1000:1000" ||
    config.WorkingDir !== "/workspace" ||
    config.Labels?.["org.adui.scada.scope"] !== SCOPE ||
    config.Labels?.["org.adui.scada.sparkplug.role"] !== role ||
    config.Labels?.["org.opencontainers.image.revision"] !== commit
  )
    fail("镜像用户、目录或固定标签不匹配");
  if (
    !isDeepStrictEqual(config.Entrypoint, ["docker-entrypoint.sh"]) ||
    !isDeepStrictEqual(config.Cmd, ["node", ROLES[role]]) ||
    !emptyMap(config.Volumes) ||
    !emptyMap(config.ExposedPorts) ||
    (config.Healthcheck !== undefined && config.Healthcheck !== null)
  )
    fail("镜像默认入口、卷、端口或健康检查不匹配");
  const env = new Map();
  if (!Array.isArray(config.Env)) fail("镜像环境结构无效");
  for (const item of config.Env) {
    if (typeof item !== "string") fail("镜像环境结构无效");
    const separator = item.indexOf("=");
    const name = item.slice(0, separator);
    if (
      separator <= 0 ||
      env.has(name) ||
      (!Object.hasOwn(ENVIRONMENT, name) && name !== "PATH" && name !== "YARN_VERSION")
    )
      fail("镜像环境含未授权或重复字段");
    env.set(name, item.slice(separator + 1));
  }
  for (const [name, value] of Object.entries(ENVIRONMENT)) {
    if (env.get(name) !== value) fail("镜像固定环境不匹配");
  }
  if (!env.get("PATH")) fail("镜像缺少执行路径");
  return Object.freeze({
    role,
    imageId: iid,
    imageIdKind: traditional ? "CONFIG_DIGEST" : "TARGET_DESCRIPTOR",
    imageTargetDigest: target,
    imageConfigDigest: hasConfig ? configDigest : null,
    targetMediaType: descriptor.mediaType,
    targetSize: descriptor.size,
    layerCount: layers.length,
    defaultCommandVerified: true,
  });
}

function checked(run, args, stage, timeout = 30000) {
  const result = run(args, false, timeout);
  if (result.error || result.status !== 0) fail(stage);
  return result.stdout;
}

function boundedText(path) {
  const stat = statSync(path);
  if (!stat.isFile() || stat.size === 0 || stat.size > 1024 * 1024) fail("构建元数据长度无效");
  return readFileSync(path, "utf8");
}

/** 只归档已提交的源码，不复制工作区本地文件或秘密；构建目录独立于宿主仓库。 */
export function archiveSparkplugClientSource(root, temporary, context) {
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([key]) => !/^(?:GIT_|TAR_OPTIONS$)/iu.test(key)),
  );
  const run = (command, args, stage) => {
    const result = spawnSync(command, args, {
      cwd: root,
      env,
      shell: false,
      windowsHide: true,
      encoding: "utf8",
      timeout: 120000,
      maxBuffer: 1024 * 1024,
    });
    if (result.error || result.status !== 0) fail(stage);
    return result.stdout;
  };
  const commit = run("git", ["rev-parse", "--verify", "HEAD^{commit}"], "源码提交读取").trim();
  if (!isCommit(commit)) fail("源码提交无效");
  const archive = join(temporary, "source.tar");
  run("git", ["archive", "--format=tar", "--output=" + archive, commit], "源码归档");
  run("tar", ["-xf", archive, "-C", context], "源码归档解包");
  return commit;
}

/** 内部固定构建流程；测试可提供离线源码及 Docker 替身，不开放任意 CLI 构建目标。 */
export function buildSparkplugClientImages(run, snapshot) {
  const temporary = mkdtempSync(join(tmpdir(), "adui-sparkplug-clients-"));
  let report;
  let failure;
  try {
    const context = join(temporary, "context");
    mkdirSync(context);
    const sourceCommit = snapshot(temporary, context);
    if (!isCommit(sourceCommit)) fail("源码提交无效");
    const sha256 = (path) =>
      createHash("sha256")
        .update(readFileSync(join(context, path)))
        .digest("hex");
    const dockerfileSha256 = sha256(DOCKERFILE);
    const lockfileSha256 = sha256("pnpm-lock.yaml");
    const images = [];
    for (const role of Object.keys(ROLES)) {
      const metadata = join(temporary, role + ".json");
      const iidfile = join(temporary, role + ".iid");
      checked(
        run,
        [
          "build",
          "--builder",
          "default",
          "--platform",
          PLATFORM,
          "--network",
          "default",
          "--pull=false",
          "--load",
          "--file",
          join(context, DOCKERFILE),
          "--target",
          "sparkplug-" + role,
          "--label",
          "org.adui.scada.scope=" + SCOPE,
          "--label",
          "org.adui.scada.sparkplug.role=" + role,
          "--label",
          "org.opencontainers.image.revision=" + sourceCommit,
          "--metadata-file",
          metadata,
          "--iidfile",
          iidfile,
          context,
        ],
        role + " 固定目标构建",
        600000,
      );
      const iid = boundedText(iidfile).trim();
      if (!isDigest(iid)) fail("同次构建标识无效");
      let metadataReport;
      try {
        metadataReport = JSON.parse(boundedText(metadata));
      } catch {
        fail("同次构建元数据读取或解析失败");
      }
      const image = JSON.parse(
        checked(run, ["image", "inspect", "--format", "{{json .}}", iid], role + " 本地镜像读取"),
      );
      images.push(verifySparkplugClientImage(role, sourceCommit, iid, metadataReport, image));
    }
    if (new Set(images.map((image) => image.imageId)).size !== 2) fail("客户端镜像身份重复");
    report = {
      status: "SPARKPLUG_CLIENT_CANDIDATES_BUILT",
      sourceCommit,
      dockerfileSha256,
      lockfileSha256,
      platform: PLATFORM,
      images,
      contextReclaimed: true,
      imagesRetained: true,
      imageSecurityVerified: false,
      runtimeIsolationVerified: false,
      startupAdmitted: false,
      brokerStarted: false,
      protocolInteropVerified: false,
      riskAccepted: false,
    };
  } catch (error) {
    failure =
      error instanceof ClientBuildError
        ? error
        : new ClientBuildError("Sparkplug 客户端镜像构建失败：外部异常已脱敏");
  }
  try {
    rmSync(temporary, { recursive: true, force: true });
  } catch {
    fail("临时源码及元数据回收失败，镜像保留");
  }
  if (failure) throw failure;
  return report;
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    if (process.platform !== "win32" || process.argv.length !== 3 || process.argv[2] !== CONFIRM)
      fail("仅允许 Windows 本机唯一固定确认参数");
    if (
      Object.keys(process.env).some(
        (key) =>
          /^(?:BUILDX_|BUILDKIT_|DOCKER_BUILDKIT$|DOCKER_DEFAULT_PLATFORM$)/iu.test(key) &&
          process.env[key],
      )
    )
      fail("拒绝外部构建器或平台覆盖");
    const { createLocalDockerRunner } = await import("./docker-opcua-lab.mjs");
    const { run } = createLocalDockerRunner();
    const root = resolve(import.meta.dirname, "..");
    const report = buildSparkplugClientImages(run, (temporary, context) =>
      archiveSparkplugClientSource(root, temporary, context),
    );
    process.stdout.write(JSON.stringify(report) + "\n");
  } catch (error) {
    process.stderr.write(
      (error instanceof ClientBuildError
        ? error.message
        : "Sparkplug 客户端镜像构建未完成，外部异常已脱敏") + "\n",
    );
    process.exitCode = 1;
  }
}
