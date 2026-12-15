import { createHash } from "node:crypto";
import { lstatSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const buildConfirmation = "--confirm-build-gateway-trust-native-capability-v3";
const reviewConfirmation = "--confirm-review-gateway-trust-native-capability-v3";
const containerName = "adui-scada-gateway-trust-native-capability-selftest-v3";
const scope = "org.adui.scada.lab=gateway-trust-native-capability-selftest-v3";
const limit = 1024 * 1024;
// 绑定维护者实机诊断 JSON 加 LF 的完整投影，不替代原始观察文件摘要。
export const acceptedV2FailureProjectionSha256 =
  "sha256:1579afab6bc025ebf8b378f123b528cd8f906055f66d3c67b9577b513dc0653d";
const blocked = new Set([
  "BUILDX_BUILDER",
  "BUILDX_CONFIG",
  "BUILDKIT_HOST",
  "DOCKER_BUILDKIT",
  "BUILDX_METADATA_PROVENANCE",
  "BUILDX_NO_DEFAULT_ATTESTATIONS",
  "BUILDX_GIT_INFO",
  "BUILDX_GIT_LABELS",
  "BUILDX_GIT_CHECK_DIRTY",
  "BUILDKIT_SYNTAX",
  "EXPERIMENTAL_BUILDKIT_SOURCE_POLICY",
]);

class V3BuildError extends Error {}

/** @param {string} stage 固定拒绝阶段 @returns {never} 拒绝继续。 */
function fail(stage) {
  throw new V3BuildError("可信采集原生能力 V3 镜像编排失败：" + stage);
}

/** @param {string[]} args 固定确认参数 @param {Record<string, string | undefined>} env 环境覆盖检查 */
export function requireV3BuildConfirmation(args, env) {
  if (args.length !== 1 || ![buildConfirmation, reviewConfirmation].includes(args[0]))
    fail("需要唯一固定 V3 构建或归档确认参数");
  if (Object.entries(env).some(([key, value]) => value && blocked.has(key.toUpperCase())))
    fail("拒绝外部构建器或证据覆盖");
  return args[0] === buildConfirmation ? "build" : "review";
}

/** @param {unknown} report 原固定只读观察的完整投影 */
export function verifyFrozenV2Failure(report) {
  const value = JSON.stringify(report);
  if (
    typeof value !== "string" ||
    Buffer.byteLength(value) > limit ||
    "sha256:" +
      createHash("sha256")
        .update(value + "\n")
        .digest("hex") !==
      acceptedV2FailureProjectionSha256
  )
    fail("V2 已验收失败投影漂移");
}

/** @param {string} path 必须不存在的固定路径 */
function absent(path) {
  try {
    lstatSync(path);
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") return;
    fail("V3 后续证据目录观察");
  }
  fail("V3 后续证据目录已存在");
}

/** @typedef {(args: string[], show: boolean, timeout: number) => {status: number | null, stdout: string, stderr: string, error?: unknown}} DockerRun 本机固定 Docker 命令。 */

/** @param {string} root 固定仓库根目录 @param {DockerRun} run 固定只读端口 */
export function reviewV3Absence(root, run) {
  for (const name of [
    "gateway-trust-native-capability-stopped-review-v3",
    "gateway-trust-native-capability-runtime-review-v3",
  ])
    absent(join(root, ".artifacts", name));
  const filters = [
    [
      "container",
      "ls",
      "--all",
      "--quiet",
      "--no-trunc",
      "--filter",
      "name=^/" + containerName + "$",
    ],
    ["container", "ls", "--all", "--quiet", "--no-trunc", "--filter", "label=" + scope],
    ["network", "ls", "--quiet", "--filter", "label=" + scope],
    ["volume", "ls", "--quiet", "--filter", "label=" + scope],
  ];
  for (const args of filters) {
    const result = run(args, false, 30000);
    if (
      result.error ||
      result.status !== 0 ||
      typeof result.stdout !== "string" ||
      Buffer.byteLength(result.stdout) > limit ||
      result.stderr !== "" ||
      result.stdout.trim() !== ""
    )
      fail("V3 专用资源名册非空或观察失败");
  }
}

/**
 * @param {string} root 固定仓库根目录
 * @param {DockerRun} run 固定只读端口
 * @param {() => unknown} observe 原 V1/V2 原件及失败现场复验端口
 */
export function recheckV3History(root, run, observe) {
  reviewV3Absence(root, run);
  verifyFrozenV2Failure(observe());
  reviewV3Absence(root, run);
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  let stage = "固定确认";
  try {
    const mode = requireV3BuildConfirmation(process.argv.slice(2), process.env);
    stage = "加载固定审核端口";
    const { CapabilityRunError, buildGatewayTrustCapabilityV3, reviewGatewayTrustCapabilityV3 } =
      await import("./gateway-trust-db-native-capability-run.mjs");
    const { createAcceptedV2FailureObserver } =
      await import("./gateway-trust-db-native-capability-failure-v2.mjs");
    const { createLocalDockerRunner } = await import("./docker-opcua-lab.mjs");
    const { fixedDirectory, readBounded, requireBuiltinBuilder } =
      await import("./gateway-trust-db-native-build-run.mjs");
    const { collectNativeToolOutput } = await import("./gateway-trust-db-native-export.mjs");
    stage = "固定本机 Docker 与历史原件装配";
    const root = resolve(import.meta.dirname, "..");
    const runner = createLocalDockerRunner();
    const { run } = runner;
    const observe = await createAcceptedV2FailureObserver(root, run);
    const ports = {
      ...runner,
      fixedDirectory,
      readBounded,
      requireBuilder: requireBuiltinBuilder,
      collect: collectNativeToolOutput,
    };
    const history = () => recheckV3History(root, run, observe);
    stage = mode === "build" ? "固定 V3 镜像构建" : "固定 V3 镜像归档审核";
    try {
      const report =
        mode === "build"
          ? buildGatewayTrustCapabilityV3(root, ports, history)
          : await reviewGatewayTrustCapabilityV3(root, ports, history);
      process.stdout.write(JSON.stringify(report) + "\n");
    } catch (error) {
      if (error instanceof CapabilityRunError) fail(error.message);
      throw error;
    }
  } catch (error) {
    process.stderr.write(
      (error instanceof V3BuildError
        ? error.message
        : "可信采集原生能力 V3 镜像编排失败：" + stage) +
        "；外部诊断已脱敏；保留证据，禁止自动重试\n",
    );
    process.exitCode = 1;
  }
}
