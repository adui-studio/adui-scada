import { Buffer } from "node:buffer";
import { createHash } from "node:crypto";
import { resolve } from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";

const DIGEST = /^sha256:[0-9a-f]{64}$/u;
const IMAGE_ID = "sha256:f1aaf11dabef92f8719302e4fedfff6eb85a497ef98740638f87ddf9e2323b42";
const BASE_MANIFEST = "sha256:339bc867f81aff6a22c106563858b2b52612b38e4aa783d8a8e018202168d984";
const PLATFORM = "linux/amd64";
const MAX_OUTPUT = 1024 * 1024;

class EvidenceError extends Error {}

function requireEvidence(condition, stage) {
  if (!condition) throw new EvidenceError(`MQTT 镜像证据无效：${stage}`);
}

function readJson(run, args, stage, timeout = 30000) {
  let result;
  try {
    result = run(args, false, timeout);
  } catch {
    throw new EvidenceError(`MQTT 镜像取证失败：${stage}`);
  }
  requireEvidence(
    !result?.error &&
      result?.status === 0 &&
      typeof result.stdout === "string" &&
      Buffer.byteLength(result.stdout) <= MAX_OUTPUT,
    stage,
  );
  try {
    return {
      value: JSON.parse(result.stdout),
      sha256: createHash("sha256").update(result.stdout).digest("hex"),
    };
  } catch {
    throw new EvidenceError(`MQTT 镜像证据 JSON 无效：${stage}`);
  }
}

function layers(value) {
  return (
    Array.isArray(value) &&
    value.length > 0 &&
    value.length <= 128 &&
    value.every((item) => typeof item === "string" && DIGEST.test(item))
  );
}

function safeField(value) {
  return typeof value === "string" &&
    value.length > 0 &&
    value.length <= 512 &&
    /^[ -~]+$/u.test(value)
    ? value
    : null;
}

/** 只收集证据，不将层链一致或 SBOM 当作完整来源证明或许可证审批。 */
export function collectMqttBrokerEvidence(run, admission) {
  requireEvidence(
    admission?.riskAccepted === true &&
      admission.localImageId === IMAGE_ID &&
      admission.riskAcceptanceImageId === IMAGE_ID &&
      admission.configuredPlatformManifest === BASE_MANIFEST &&
      admission.platform === PLATFORM &&
      admission.startupAdmitted === false,
    "固定镜像",
  );
  const local = readJson(run, ["image", "inspect", IMAGE_ID], "本地镜像").value;
  requireEvidence(
    Array.isArray(local) &&
      local.length === 1 &&
      local[0]?.Id === IMAGE_ID &&
      local[0].Os === "linux" &&
      local[0].Architecture === "amd64" &&
      local[0].RootFS?.Type === "layers" &&
      layers(local[0].RootFS.Layers),
    "本地层链",
  );
  const base = readJson(
    run,
    [
      "buildx",
      "imagetools",
      "inspect",
      "docker.io/library/eclipse-mosquitto@" + BASE_MANIFEST,
      "--format",
      "{{json .Image}}",
    ],
    "上游镜像配置",
    60000,
  ).value;
  requireEvidence(
    base?.os === "linux" &&
      base.architecture === "amd64" &&
      base.rootfs?.type === "layers" &&
      layers(base.rootfs.diff_ids),
    "上游层链",
  );
  const baseLayers = base.rootfs.diff_ids;
  const localLayers = local[0].RootFS.Layers;
  requireEvidence(
    localLayers.length === baseLayers.length + 3 &&
      isDeepStrictEqual(localLayers.slice(0, baseLayers.length), baseLayers),
    "基础层或 COPY 层数",
  );
  const { value: sbom, sha256 } = readJson(
    run,
    ["scout", "sbom", "--format", "spdx", "--platform", PLATFORM, "local://" + IMAGE_ID],
    "SPDX 清单",
    120000,
  );
  requireEvidence(
    typeof sbom?.spdxVersion === "string" &&
      /^SPDX-2\.[23]$/u.test(sbom.spdxVersion) &&
      Array.isArray(sbom.packages) &&
      sbom.packages.length > 0 &&
      sbom.packages.length <= 1024,
    "SPDX 包集合",
  );
  const packages = sbom.packages.map((item) => {
    const name = safeField(item?.name);
    requireEvidence(name !== null, "SPDX 包名");
    return {
      name,
      version: safeField(item.versionInfo),
      licenseDeclared: safeField(item.licenseDeclared),
      licenseConcluded: safeField(item.licenseConcluded),
    };
  });
  const missingLicenseCount = packages.filter(
    (item) =>
      [null, "NOASSERTION", "NONE"].includes(item.licenseDeclared) &&
      [null, "NOASSERTION", "NONE"].includes(item.licenseConcluded),
  ).length;
  return {
    status: "SOURCE_EVIDENCE_COLLECTED",
    localImageId: IMAGE_ID,
    baseManifest: BASE_MANIFEST,
    baseLayerPrefixVerified: true,
    baseLayerCount: baseLayers.length,
    additionalLayerCount: 3,
    sbomSha256: sha256,
    spdxVersion: sbom.spdxVersion,
    packageCount: packages.length,
    missingLicenseCount,
    packages,
    buildProvenanceVerified: false,
    sbomLicenseReviewed: false,
    scanPerformed: false,
    brokerStarted: false,
    startupAdmitted: false,
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    if (
      process.platform !== "win32" ||
      !isDeepStrictEqual(process.argv.slice(2), ["--confirm-source-evidence"])
    )
      throw new EvidenceError("MQTT 镜像取证必须在 Windows 显式确认");
    const { createLocalDockerRunner } = await import("./docker-opcua-lab.mjs");
    const { reviewLocalMqttBrokerAdmission } = await import("./docker-mqtt-lab-admission.mjs");
    const { run } = createLocalDockerRunner();
    const result = collectMqttBrokerEvidence(run, reviewLocalMqttBrokerAdmission(run));
    process.stdout.write(JSON.stringify(result) + "\n");
  } catch (error) {
    process.stderr.write(
      error instanceof EvidenceError ? error.message + "\n" : "MQTT 镜像取证未完成。\n",
    );
    process.exitCode = 1;
  }
}
