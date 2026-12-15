import { createHash } from "node:crypto";
import { lstatSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { isDeepStrictEqual } from "node:util";
import {
  capabilityIsolationContract,
  recheckGatewayTrustCapabilityStoppedHost,
} from "./gateway-trust-db-native-capability-isolation.mjs";
import {
  reviewStopped,
  reviewStoppedV2,
  stoppedCreateArgsV2,
} from "./gateway-trust-db-native-capability-stopped.mjs";
import {
  acceptedCapabilityHostIdentity as hostIdentity,
  acceptedCapabilityStoppedBinding as original,
  capabilityStoppedReceipt,
  runCapabilityCandidateV2,
} from "./gateway-trust-db-native-capability-runtime.mjs";

const limit = 1024 * 1024;
const name = "adui-scada-gateway-trust-native-capability-selftest-v2";
const scope = "org.adui.scada.lab=gateway-trust-native-capability-selftest-v2";
const planConfirmation = "--confirm-plan-gateway-trust-native-capability-v2";
const createConfirmation = "--confirm-create-stopped-gateway-trust-native-capability-v2";
const rejection = "sha256:73cd41bda8d98d78c6c4122d7b314135fc53d000c8fd060b86ccb721efb31ec6";
const oldStopped = capabilityStoppedReceipt(original);
const idPattern = /^[0-9a-f]{64}$/u;
const digestPattern = /^sha256:[0-9a-f]{64}$/u;

export class V2Error extends Error {}

/** @param {string} stage 固定拒绝阶段 @returns {never} 不继续。 */
function fail(stage) {
  throw new V2Error("可信采集原生能力 V2 核验失败：" + stage);
}

/** @template T @param {string} stage 固定阶段 @param {() => T} action 当前操作 @returns {T} 操作结果 */
function step(stage, action) {
  try {
    return action();
  } catch (error) {
    if (error instanceof V2Error) throw error;
    fail(stage);
  }
}

/** @param {string} text 原始观察文本 */
function sha(text) {
  return "sha256:" + createHash("sha256").update(text, "utf8").digest("hex");
}

/** @typedef {{status: number | null, stdout: string, stderr: string, error?: unknown}} DockerResult 固定 Docker 命令结果。 */
/** @typedef {(args: string[], show: boolean, timeout: number) => DockerResult} DockerRun 受控本机命令。 */
/**
 * @typedef {object} V2Ports 独立修正代次创建端口。
 * @property {DockerRun} run 固定命令。
 * @property {(id: string) => Record<string, unknown>} recheck 复验旧原件、宿主和两代名册。
 * @property {(intent: {imageId: string, planSha256: string}) => void} reserve 独占登记新意图。
 * @property {(report: Record<string, unknown>) => void} retain 独占保留新回执。
 */

/** @param {string[]} args 仅允许计划与停止态创建，不存在真实启动入口。 */
export function requireV2Confirmation(args) {
  if (args.length === 1 && args[0] === planConfirmation) return "plan";
  if (args.length === 1 && args[0] === createConfirmation) return "create";
  fail("需要唯一固定 V2 计划或停止态创建确认参数");
}

/** @param {DockerRun} run 固定本机端口 @param {string[]} args 固定参数 @param {string} stage 固定阶段 */
function query(run, args, stage) {
  const result = step(stage, () => run(args, false, 30000));
  if (
    result.error ||
    result.status !== 0 ||
    typeof result.stdout !== "string" ||
    result.stderr !== "" ||
    Buffer.byteLength(result.stdout, "utf8") > limit
  )
    fail(stage);
  return result.stdout;
}

/** @param {string} id 新代次完整身份或创建前空名册 */
function checkId(id) {
  if (id !== "" && (!idPattern.test(id) || id === original.containerId)) fail("V2 容器身份");
}

/** @param {DockerRun} run 固定只读端口 @param {string} id 新代次完整身份或空名册 */
export function reviewV2Roster(run, id) {
  checkId(id);
  const commands = [
    ["container", "ls", "--all", "--quiet", "--no-trunc", "--filter", "name=^/" + name + "$"],
    ["container", "ls", "--all", "--quiet", "--no-trunc", "--filter", "label=" + scope],
    ["network", "ls", "--quiet", "--filter", "label=" + scope],
    ["volume", "ls", "--quiet", "--filter", "label=" + scope],
  ];
  for (const [index, args] of commands.entries()) {
    if (query(run, args, "V2 专用名册观察").trim() !== (index < 2 ? id : "")) {
      fail("V2 专用资源名册漂移");
    }
  }
}

/** @param {Pick<V2Ports, "recheck">} ports 固定只读端口 @param {string} id 创建前空名册或新完整身份 */
function verifyHost(ports, id) {
  checkId(id);
  const observed = step("V1 原件及两代宿主复验", () => ports.recheck(id));
  if (!isDeepStrictEqual(observed, hostIdentity)) fail("固定宿主身份漂移");
}

/** 仅构造确定性新计划，原拒绝和全部旧身份均参与摘要。 */
function fixedPlan() {
  const binding = {
    ...hostIdentity,
    originalStopped: {
      ...original,
      stoppedReceiptSha256: oldStopped.stoppedReceiptSha256,
      logRejectionSha256: rejection,
    },
    contract: {
      ...capabilityIsolationContract(),
      containerName: name,
      scope,
      logCompress: false,
    },
  };
  return Object.freeze({
    status: "GATEWAY_TRUST_NATIVE_CAPABILITY_ISOLATION_V2_PLAN",
    ...binding,
    planSha256: sha(JSON.stringify(binding)),
    planOnly: true,
    originalStoppedPreserved: true,
    dedicatedResourcesAbsent: true,
    executionAuthorized: false,
    containersCreated: false,
    containersStarted: false,
    runtimeIsolationVerified: false,
    actualCredentialAccessed: false,
    databaseAccessed: false,
    databaseAuthenticated: false,
    startupAdmitted: false,
    productionAdmitted: false,
  });
}

/** @param {Pick<V2Ports, "recheck">} ports 固定只读端口 */
export function planCapabilityV2(ports) {
  verifyHost(ports, "");
  return fixedPlan();
}

/** @param {V2Ports} ports 修正代次固定创建端口 */
export function createCapabilityStoppedV2(ports) {
  const plan = planCapabilityV2(ports);
  const intent = Object.freeze({ imageId: plan.imageId, planSha256: plan.planSha256 });
  step("独占 V2 创建意图留存", () => ports.reserve(intent));
  verifyHost(ports, "");
  const id = query(ports.run, stoppedCreateArgsV2(), "V2 创建命令结果未知").trim();
  if (!idPattern.test(id) || id === original.containerId) fail("V2 创建返回完整身份未知");
  const inspect = ["container", "inspect", "--format", "{{json .}}", id];
  const before = query(ports.run, inspect, "V2 首次停止态观察");
  const inspectSha256 = step("V2 固定停止态审核", () => reviewStoppedV2(before, id));
  if (query(ports.run, ["container", "logs", id], "V2 停止态日志可读性") !== "") {
    fail("V2 停止态日志非空");
  }
  verifyHost(ports, id);
  const after = query(ports.run, inspect, "V2 末次停止态观察");
  if (after !== before) fail("V2 停止态观察期间漂移");
  const binding = { ...intent, containerId: id, inspectSha256 };
  const report = Object.freeze(capabilityStoppedReceipt(binding, true));
  step("独占 V2 停止态回执留存", () => ports.retain(report));
  return report;
}

/** @param {Parameters<typeof runCapabilityCandidateV2>[0]} ports 仅供合成及未来固定运行装配 @param {typeof original} binding 实际新绑定或合成夹具 */
export function runCapabilityV2Candidate(ports, binding) {
  if (
    binding.imageId !== hostIdentity.imageId ||
    binding.planSha256 !== fixedPlan().planSha256 ||
    !digestPattern.test(binding.inspectSha256) ||
    !idPattern.test(binding.containerId) ||
    binding.containerId === original.containerId
  )
    fail("V2 运行绑定不匹配");
  return runCapabilityCandidateV2(
    { ...ports, reviewStopped: reviewStoppedV2 },
    binding,
    hostIdentity,
  );
}

/** @param {string} path 固定待创建路径 */
function absent(path) {
  try {
    lstatSync(path);
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") return;
    fail("证据路径观察");
  }
  fail("证据目录已存在");
}

/** @param {string} directory 固定目录 @param {string[]} expected 精确文件名册 */
function roster(directory, expected) {
  const names = readdirSync(directory);
  if (names.length !== expected.length || !expected.every((file) => names.includes(file))) {
    fail("固定证据目录名册");
  }
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  let stage = "固定确认";
  try {
    const mode = requireV2Confirmation(process.argv.slice(2));
    stage = "加载固定端口";
    const { reviewGatewayTrustCapabilityArchive, reviewGatewayTrustCapabilityMaterials } =
      await import("./gateway-trust-db-native-capability-image.mjs");
    const { fixedDirectory, readBounded } = await import("./gateway-trust-db-native-build-run.mjs");
    const { createLocalDockerRunner } = await import("./docker-opcua-lab.mjs");
    stage = "本机连接及证据目录";
    const { run } = createLocalDockerRunner();
    const root = resolve(import.meta.dirname, "..");
    const parent = fixedDirectory(join(root, ".artifacts"));
    const previous = join(parent, "gateway-trust-native-capability-stopped-review");
    const oldRuntime = join(parent, "gateway-trust-native-capability-runtime-review");
    const directory = join(parent, "gateway-trust-native-capability-stopped-review-v2");
    const newRuntime = join(parent, "gateway-trust-native-capability-runtime-review-v2");
    /** @type {ReturnType<typeof lstatSync> | undefined} 独占目录身份。 */
    let reserved;
    let intentText = "";

    function verifyDirectories() {
      fixedDirectory(parent);
      absent(oldRuntime);
      absent(newRuntime);
      if (!reserved) {
        absent(directory);
        return;
      }
      fixedDirectory(directory);
      const current = lstatSync(directory);
      if (current.dev !== reserved.dev || current.ino !== reserved.ino) fail("V2 独占目录身份漂移");
      roster(directory, ["create-intent.json"]);
      if (
        !readBounded(join(directory, "create-intent.json"), limit).equals(Buffer.from(intentText))
      ) {
        fail("V2 创建意图漂移");
      }
    }

    function verifyOriginal() {
      verifyDirectories();
      fixedDirectory(previous);
      roster(previous, ["create-intent.json", "stopped-receipt.json"]);
      const expected =
        JSON.stringify({ imageId: original.imageId, planSha256: original.planSha256 }) + "\n";
      if (
        !readBounded(join(previous, "create-intent.json"), limit).equals(Buffer.from(expected)) ||
        !readBounded(join(previous, "stopped-receipt.json"), limit).equals(
          Buffer.from(JSON.stringify(oldStopped) + "\n"),
        )
      )
        fail("V1 原停止态证据漂移");
      const raw = query(
        run,
        ["container", "inspect", "--format", "{{json .}}", original.containerId],
        "V1 固定停止态观察",
      );
      if (reviewStopped(raw, original.containerId) !== original.inspectSha256)
        fail("V1 停止态观察漂移");
    }

    /** @type {V2Ports} 本机固定代次装配。 */
    const ports = {
      run,
      recheck(id) {
        verifyOriginal();
        reviewV2Roster(run, id);
        const observed = recheckGatewayTrustCapabilityStoppedHost(
          root,
          {
            run(args, show, timeout) {
              if (show || timeout !== 30000) fail("原宿主只读命令边界");
              const stdout = query(run, args, "原宿主只读观察");
              return { status: 0, stdout, stderr: "" };
            },
            fixedDirectory,
            readBounded,
            reviewArchive: reviewGatewayTrustCapabilityArchive,
            reviewMaterials: reviewGatewayTrustCapabilityMaterials,
          },
          original.containerId,
        );
        reviewV2Roster(run, id);
        verifyOriginal();
        return observed;
      },
      reserve(intent) {
        verifyDirectories();
        mkdirSync(directory);
        fixedDirectory(directory);
        reserved = lstatSync(directory);
        intentText = JSON.stringify(intent) + "\n";
        writeFileSync(join(directory, "create-intent.json"), intentText, { flag: "wx" });
      },
      retain(report) {
        verifyDirectories();
        writeFileSync(join(directory, "stopped-receipt.json"), JSON.stringify(report) + "\n", {
          flag: "wx",
        });
      },
    };
    stage = "固定 V2 计划或停止态编排";
    const report = mode === "plan" ? planCapabilityV2(ports) : createCapabilityStoppedV2(ports);
    process.stdout.write(JSON.stringify(report) + "\n");
  } catch (error) {
    process.stderr.write(
      (error instanceof V2Error ? error.message : "可信采集原生能力 V2 核验失败：" + stage) +
        "；外部诊断已脱敏；保留现场，禁止重试、删除或直接启动\n",
    );
    process.exitCode = 1;
  }
}
