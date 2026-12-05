import { Buffer } from "node:buffer";
import { resolve } from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";
import {
  MQTT_BROKER_IMAGE,
  MQTT_BROKER_MANIFEST,
  MQTT_BROKER_PLATFORM,
} from "./docker-mqtt-image-review.mjs";

const LOCAL_IMAGE = "adui-scada-mqtt-lab/broker:local";
export const ACCEPTED_RISK_IMAGE_ID =
  "sha256:f1aaf11dabef92f8719302e4fedfff6eb85a497ef98740638f87ddf9e2323b42";
const DIGEST = /^sha256:[0-9a-f]{64}$/u;
export const MQTT_BROKER_ENTRYPOINT = Object.freeze([
  "/bin/sh",
  "/mosquitto/config/scada-mqtt-start.sh",
]);
const BLOCKERS = Object.freeze([
  "LOCAL_BUILD_PROVENANCE_UNVERIFIED",
  "SBOM_LICENSE_REVIEW_MISSING",
  "SINGLE_SESSION_APPROVAL_MISSING",
  "BROKER_START_GATE_CLOSED",
]);

class MqttAdmissionError extends Error {}

export function assertAdmissionReviewConfirmation(args, platform = process.platform) {
  if (platform !== "win32" || !isDeepStrictEqual(args, ["--confirm-admission-review"])) {
    throw new MqttAdmissionError("MQTT Broker 准入核查必须在 Windows 显式确认");
  }
}

/** 已接受镜像风险不等于启动授权。不得以参数、环境变量或其他阶段的通过状态解除拒绝。 */
export function assertMqttBrokerStartupAdmission() {
  throw new MqttAdmissionError("MQTT Broker 尚未取得独立单次实验启动授权");
}

/** 仅获取本地候选身份；本地标签和镜像配置不是基础镜像来源或风险准入证明。 */
export function reviewLocalMqttBrokerAdmission(run) {
  function checked(args, message) {
    let result;
    try {
      result = run(args, false, 30000);
    } catch {
      throw new MqttAdmissionError(message);
    }
    if (
      result?.error ||
      result?.status !== 0 ||
      typeof result.stdout !== "string" ||
      Buffer.byteLength(result.stdout) > 1024 * 1024
    ) {
      throw new MqttAdmissionError(message);
    }
    return result.stdout;
  }

  const architecture = checked(
    ["info", "--format", "{{.Architecture}}"],
    "MQTT Broker 准入核查引擎架构查询失败",
  ).trim();
  if (!["amd64", "x86_64"].includes(architecture)) {
    throw new MqttAdmissionError("MQTT Broker 准入核查仅允许 Linux AMD64 引擎");
  }
  const raw = checked(["image", "inspect", LOCAL_IMAGE], "MQTT Broker 准入核查本地镜像查询失败");
  let images;
  try {
    images = JSON.parse(raw);
  } catch {
    throw new MqttAdmissionError("MQTT Broker 准入核查镜像证据格式无效");
  }
  if (!Array.isArray(images) || images.length !== 1) {
    throw new MqttAdmissionError("MQTT Broker 准入核查镜像证据数量无效");
  }
  const image = images[0];
  if (
    typeof image?.Id !== "string" ||
    !DIGEST.test(image.Id) ||
    image.Os !== "linux" ||
    image.Architecture !== "amd64" ||
    !Array.isArray(image.RepoTags) ||
    !image.RepoTags.includes(LOCAL_IMAGE) ||
    image.Config?.User !== "1883:1883" ||
    !isDeepStrictEqual(image.Config.Entrypoint, MQTT_BROKER_ENTRYPOINT) ||
    !(image.Config.Cmd == null || isDeepStrictEqual(image.Config.Cmd, [])) ||
    image.RootFS?.Type !== "layers" ||
    !Array.isArray(image.RootFS.Layers) ||
    image.RootFS.Layers.length === 0 ||
    !image.RootFS.Layers.every((layer) => typeof layer === "string" && DIGEST.test(layer))
  ) {
    throw new MqttAdmissionError("MQTT Broker 准入核查本地镜像身份或配置不一致");
  }
  // 2026-12-05 已登记的 22 项是历史扫描发现，不是本次实际扫描或本地镜像无漏洞证明。
  const riskAccepted = image.Id === ACCEPTED_RISK_IMAGE_ID;
  return Object.freeze({
    status: "ADMISSION_BLOCKED",
    localImageId: image.Id,
    configuredBaseImage: MQTT_BROKER_IMAGE,
    configuredPlatformManifest: MQTT_BROKER_MANIFEST,
    platform: MQTT_BROKER_PLATFORM,
    registeredRiskCount: 22,
    riskRegisterDate: "2026-12-05",
    riskAccepted,
    acceptedRiskCount: riskAccepted ? 22 : 0,
    riskAcceptanceImageId: ACCEPTED_RISK_IMAGE_ID,
    blockingReasons: riskAccepted
      ? BLOCKERS
      : Object.freeze(["RISK_ACCEPTANCE_IMAGE_MISMATCH", ...BLOCKERS]),
    localIdentityVerified: true,
    buildProvenanceVerified: false,
    sbomLicenseReviewed: false,
    scanPerformed: false,
    brokerStarted: false,
    startupAdmitted: false,
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    assertAdmissionReviewConfirmation(process.argv.slice(2));
    const { createLocalDockerRunner } = await import("./docker-opcua-lab.mjs");
    const { run } = createLocalDockerRunner();
    const result = reviewLocalMqttBrokerAdmission(run);
    process.stdout.write(JSON.stringify(result) + "\n");
    process.exitCode = 2;
  } catch (error) {
    process.stderr.write(
      error instanceof MqttAdmissionError ? error.message + "\n" : "MQTT Broker 准入核查未完成。\n",
    );
    process.exitCode = 1;
  }
}
