import process from "node:process";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const MQTT_BROKER_IMAGE =
  "eclipse-mosquitto:2.1.4-alpine@sha256:fa12172a051310efe5bcb7a6a11b77bd5faacb82cbacd7742aa758bf024fd8e4";
export const MQTT_BROKER_PLATFORM = "linux/amd64";
export const MQTT_BROKER_MANIFEST =
  "sha256:339bc867f81aff6a22c106563858b2b52612b38e4aa783d8a8e018202168d984";
const SCAN_TARGET = "registry://docker.io/library/eclipse-mosquitto@" + MQTT_BROKER_MANIFEST;

class ImageReviewError extends Error {
  constructor(message, exitCode = 1) {
    super(message);
    this.exitCode = exitCode;
  }
}

function checked(run, args, stage, showOutput = false, timeout = 30000) {
  const result = run(args, showOutput, timeout);
  if (result.error || result.status !== 0) {
    const code = Number.isInteger(result.status) ? String(result.status) : "未取得";
    throw new ImageReviewError(`MQTT 镜像${stage}失败（退出码 ${code}）`);
  }
  return result.stdout.trim();
}

/** 只接受固定索引内唯一的 linux/amd64 清单，不能按可变标签或其他平台代替。 */
export function validateMqttBrokerIndex(raw) {
  let index;
  try {
    index = JSON.parse(raw);
  } catch {
    throw new ImageReviewError("MQTT Broker 镜像索引 JSON 无效");
  }
  if (
    index?.schemaVersion !== 2 ||
    ![
      "application/vnd.oci.image.index.v1+json",
      "application/vnd.docker.distribution.manifest.list.v2+json",
    ].includes(index.mediaType) ||
    !Array.isArray(index.manifests)
  ) {
    throw new ImageReviewError("MQTT Broker 镜像索引结构无效");
  }
  const matches = index.manifests.filter(
    (item) => item?.platform?.os === "linux" && item.platform.architecture === "amd64",
  );
  if (matches.length !== 1 || matches[0].digest !== MQTT_BROKER_MANIFEST) {
    throw new ImageReviewError("MQTT Broker 固定平台清单摘要不匹配");
  }
  return MQTT_BROKER_MANIFEST;
}

/** 仅核查公开镜像元数据与漏洞；不拉取到本地引擎、不构建、不创建容器。 */
export function reviewMqttBrokerImage(run) {
  const architecture = checked(run, ["info", "--format", "{{.Architecture}}"], "引擎架构查询");
  if (!["x86_64", "amd64"].includes(architecture)) {
    throw new ImageReviewError("MQTT Broker 本批仅审核 Linux AMD64 引擎");
  }
  const raw = checked(
    run,
    ["buildx", "imagetools", "inspect", "--raw", MQTT_BROKER_IMAGE],
    "固定索引查询",
    false,
    60000,
  );
  validateMqttBrokerIndex(raw);
  checked(run, ["scout", "version"], "扫描器版本查询", true);
  // 保留扫描器原生报告，不筛除基础镜像、严重性或尚无修复版本的漏洞。
  const result = run(
    [
      "scout",
      "cves",
      "--exit-code",
      "--format",
      "packages",
      "--platform",
      MQTT_BROKER_PLATFORM,
      SCAN_TARGET,
    ],
    true,
    300000,
  );
  if (!result.error && result.status === 2) {
    throw new ImageReviewError("MQTT Broker 镜像发现已知漏洞，禁止启动，须先评审处置", 2);
  }
  if (result.error || result.status !== 0) {
    const code = Number.isInteger(result.status) ? String(result.status) : "未取得";
    throw new ImageReviewError(`MQTT Broker 镜像扫描未完成（退出码 ${code}），禁止启动`);
  }
  return Object.freeze({
    status: "SCAN_NO_FINDINGS",
    image: MQTT_BROKER_IMAGE,
    platform: MQTT_BROKER_PLATFORM,
    manifest: MQTT_BROKER_MANIFEST,
    brokerStarted: false,
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    if (process.argv.length !== 2) throw new ImageReviewError("MQTT 镜像审核不接受额外参数");
    const { createLocalDockerRunner } = await import("./docker-opcua-lab.mjs");
    const { run } = createLocalDockerRunner();
    process.stdout.write("MQTT Broker 固定镜像审核开始；不启动容器。\n");
    const result = reviewMqttBrokerImage(run);
    process.stdout.write(JSON.stringify(result) + "\n");
    process.stdout.write("扫描器未报告已知漏洞；仍需许可证、真实 ACL 与隔离运行验收。\n");
  } catch (error) {
    process.stderr.write(
      error instanceof ImageReviewError
        ? error.message + "\n"
        : "MQTT Broker 镜像审核未完成，请检查本机 Docker Desktop。\n",
    );
    process.exitCode = error instanceof ImageReviewError ? error.exitCode : 1;
  }
}
