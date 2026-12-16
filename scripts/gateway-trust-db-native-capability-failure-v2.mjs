import { createHash } from "node:crypto";
import { lstatSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { isDeepStrictEqual } from "node:util";

const confirmation = "--confirm-observe-failed-gateway-trust-native-capability-v2";
const limit = 1024 * 1024;
const zero = "0001-01-01T00:00:00Z";
const digest = /^sha256:[0-9a-f]{64}$/u;
const timestamp = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?Z$/u;
const frame =
  JSON.stringify({
    status: "GATEWAY_TRUST_NATIVE_CAPABILITY_SELF_TEST",
    syntheticOnly: true,
    identityMatched: true,
    restrictedOpenMatched: true,
    sealMatched: true,
    forkInheritanceMatched: true,
    ownChildRecoveryMatched: true,
    fixedImageVerified: false,
    actualCredentialAccessed: false,
    databaseAccessed: false,
    databaseAuthenticated: false,
    databaseBackendsReclaimed: false,
    productionAdmitted: false,
  }) + "\n";
class ObservationError extends Error {}

/** @param {string} stage 固定拒绝阶段 @returns {never} 拒绝继续。 */
function fail(stage) {
  throw new ObservationError("可信采集 V2 失败现场观察拒绝：" + stage);
}

/** @param {string | Buffer} value 原始观察字节 */
function sha(value) {
  return "sha256:" + createHash("sha256").update(value).digest("hex");
}

/** @param {string[]} args 唯一只读确认 */
export function requireFailureConfirmation(args) {
  if (args.length !== 1 || args[0] !== confirmation) fail("需要唯一固定只读观察确认参数");
}

/** @typedef {{imageId: string, planSha256: string, containerId: string, inspectSha256: string, stoppedReceiptSha256: string}} Binding 固定新代次运行身份。 */
/** @typedef {(args: string[], show: boolean, timeout: number) => {status: number | null, stdout: string, stderr: string, error?: unknown}} DockerRun 固定本机命令。 */
/**
 * @typedef {object} ObservationPorts 只读观察端口。
 * @property {() => {intent: Buffer, observation: Buffer}} readEvidence 读取固定原件。
 * @property {() => void} recheckHost 复验原件宿主和两代名册。
 * @property {DockerRun} run 固定只读命令。
 */

/** @param {ObservationPorts} ports 固定只读端口 @param {Binding} binding 已验收停止态绑定 */
export function observeFailureV2(ports, binding) {
  const saved = ports.readEvidence();
  if (!saved.intent.equals(Buffer.from(JSON.stringify(binding) + "\n"))) fail("运行意图身份");
  if (saved.observation.length === 0 || saved.observation.length > limit) fail("附着观察长度");
  const a = JSON.parse(saved.observation.toString("utf8"));
  if (
    !a ||
    typeof a !== "object" ||
    Array.isArray(a) ||
    Object.keys(a).length !== Object.keys(binding).length + 5 ||
    !Object.entries(binding).every(([key, value]) => a[key] === value) ||
    ![null, 0, 2, 3, 4, 5, 6].includes(a.cliExitCode) ||
    typeof a.cliError !== "boolean" ||
    typeof a.protocolMatched !== "boolean" ||
    !Number.isSafeInteger(a.elapsedMs) ||
    a.elapsedMs < 0 ||
    !(
      a.stdoutSha256 === null ||
      (typeof a.stdoutSha256 === "string" && digest.test(a.stdoutSha256))
    ) ||
    !saved.observation.equals(Buffer.from(JSON.stringify(a) + "\n")) ||
    (a.protocolMatched && a.stdoutSha256 !== sha(frame)) ||
    (!a.cliError && a.cliExitCode === 0 && a.elapsedMs <= 10000 && a.protocolMatched)
  )
    fail("附着观察身份或失败契约");
  const inspect = ["container", "inspect", "--format", "{{json .}}", binding.containerId];
  function readContainer() {
    const r = ports.run(inspect, false, 30000);
    if (
      r.error ||
      r.status !== 0 ||
      r.stderr !== "" ||
      typeof r.stdout !== "string" ||
      Buffer.byteLength(r.stdout) > limit
    )
      fail("固定容器观察");
    const item = JSON.parse(r.stdout);
    const s = item?.State;
    if (
      item?.Id !== binding.containerId ||
      item.Image !== binding.imageId ||
      item.Name !== "/adui-scada-gateway-trust-native-capability-selftest-v2" ||
      !s ||
      !["created", "running", "paused", "restarting", "exited", "dead", "removing"].includes(
        s.Status,
      ) ||
      !Number.isSafeInteger(s.ExitCode) ||
      s.ExitCode < 0 ||
      s.ExitCode > 255 ||
      typeof s.Running !== "boolean" ||
      typeof s.OOMKilled !== "boolean" ||
      typeof s.Dead !== "boolean" ||
      typeof s.Error !== "string" ||
      typeof s.StartedAt !== "string" ||
      typeof s.FinishedAt !== "string" ||
      !timestamp.test(s.StartedAt) ||
      !timestamp.test(s.FinishedAt) ||
      !Number.isFinite(Date.parse(s.StartedAt)) ||
      !Number.isFinite(Date.parse(s.FinishedAt))
    )
      fail("固定容器身份或状态格式");
    return { raw: r.stdout, state: s };
  }
  ports.recheckHost();
  const before = readContainer();
  const s = before.state;
  const log =
    s.Running || !["created", "exited", "dead"].includes(s.Status)
      ? null
      : ports.run(["container", "logs", binding.containerId], false, 30000);
  if (
    log &&
    (typeof log.stdout !== "string" ||
      typeof log.stderr !== "string" ||
      Buffer.byteLength(log.stdout) > limit ||
      Buffer.byteLength(log.stderr) > limit)
  )
    fail("日志输出边界");
  const logSummary = log
    ? {
        cliExitCode:
          typeof log.status === "number" &&
          Number.isInteger(log.status) &&
          log.status >= 0 &&
          log.status <= 255
            ? log.status
            : null,
        cliError: Boolean(log.error),
        stdoutBytes: Buffer.byteLength(log.stdout),
        stderrBytes: Buffer.byteLength(log.stderr),
        stdoutSha256: sha(log.stdout),
        stderrSha256: sha(log.stderr),
        stdoutMatchesAttach: a.stdoutSha256 === sha(log.stdout),
        successFrameMatched:
          !log.error && log.status === 0 && log.stdout === frame && log.stderr === "",
      }
    : null;
  ports.recheckHost();
  if (readContainer().raw !== before.raw) fail("容器观察期间漂移");
  const after = ports.readEvidence();
  if (!saved.intent.equals(after.intent) || !saved.observation.equals(after.observation))
    fail("附着原件观察期间漂移");
  const nativeStage =
    s.Status === "exited" &&
    !s.Running &&
    !s.Dead &&
    !s.OOMKilled &&
    s.Error === "" &&
    s.StartedAt !== zero &&
    Date.parse(s.StartedAt) > 0 &&
    Date.parse(s.FinishedAt) >= Date.parse(s.StartedAt)
      ? ({ 2: "参数", 3: "运行身份", 4: "受限文件打开", 5: "封印与继承", 6: "自有子进程核验" }[
          /** @type {2|3|4|5|6} 固定原生阶段码。 */ (s.ExitCode)
        ] ?? null)
      : null;
  return {
    status: "GATEWAY_TRUST_NATIVE_CAPABILITY_FAILURE_V2_OBSERVED",
    ...binding,
    attachObservationSha256: sha(saved.observation),
    attach: {
      cliExitCode: a.cliExitCode,
      cliError: a.cliError,
      elapsedMs: a.elapsedMs,
      protocolMatched: a.protocolMatched,
      stdoutSha256: a.stdoutSha256,
      stdoutMatchesSuccessFrame: a.stdoutSha256 === sha(frame),
    },
    container: {
      status: s.Status,
      running: s.Running,
      exitCode: s.ExitCode,
      oomKilled: s.OOMKilled,
      dead: s.Dead,
      startedAt: s.StartedAt,
      finishedAt: s.FinishedAt,
      stateErrorPresent: s.Error !== "",
      stateErrorSha256: sha(s.Error),
      inspectSha256: sha(before.raw),
      nativeExitStageCandidate: nativeStage,
    },
    logs: logSummary,
    stable: true,
    diagnosticOnly: true,
    runtimeReceiptPresent: false,
    syntheticKernelCapabilitiesVerified: false,
    containerStartedByDiagnostic: false,
    executionAuthorized: false,
    databaseAccessed: false,
    productionAdmitted: false,
  };
}

/** 装配既有固定只读观察端口，供新代次前后复验；不启动容器或写回执。
 * @param {string} root 固定仓库根目录
 * @param {DockerRun} run 固定本机只读命令端口
 */
export async function createAcceptedV2FailureObserver(root, run) {
  const { acceptedV2Binding, acceptedV2ReceiptSha256 } =
    await import("./gateway-trust-db-native-capability-runtime-v2.mjs");
  const {
    acceptedCapabilityStoppedBinding: original,
    acceptedCapabilityHostIdentity: host,
    capabilityStoppedReceipt,
  } = await import("./gateway-trust-db-native-capability-runtime.mjs");
  const { reviewStopped } = await import("./gateway-trust-db-native-capability-stopped.mjs");
  const { reviewV2Roster } = await import("./gateway-trust-db-native-capability-v2.mjs");
  const { recheckGatewayTrustCapabilityStoppedHost } =
    await import("./gateway-trust-db-native-capability-isolation.mjs");
  const { reviewGatewayTrustCapabilityArchive, reviewGatewayTrustCapabilityMaterials } =
    await import("./gateway-trust-db-native-capability-image.mjs");
  const { fixedDirectory, readBounded } = await import("./gateway-trust-db-native-build-run.mjs");
  const binding = Object.freeze({
    ...acceptedV2Binding,
    stoppedReceiptSha256: acceptedV2ReceiptSha256,
  });
  const parent = fixedDirectory(join(root, ".artifacts"));
  const oldStopped = join(parent, "gateway-trust-native-capability-stopped-review");
  const newStopped = join(parent, "gateway-trust-native-capability-stopped-review-v2");
  const directory = join(parent, "gateway-trust-native-capability-runtime-review-v2");
  /** @param {string} path 固定目录 @param {string[]} expected 精确证据名册 */
  function roster(path, expected) {
    fixedDirectory(path);
    const names = readdirSync(path);
    if (names.length !== expected.length || !expected.every((name) => names.includes(name)))
      fail("固定证据名册");
  }
  /** @param {string} path 固定停止态目录 @param {typeof original} value 已验收绑定 @param {boolean} v2 修正代次 */
  function pair(path, value, v2) {
    roster(path, ["create-intent.json", "stopped-receipt.json"]);
    const intent = JSON.stringify({ imageId: value.imageId, planSha256: value.planSha256 }) + "\n";
    const receipt = JSON.stringify(capabilityStoppedReceipt(value, v2)) + "\n";
    if (
      !readBounded(join(path, "create-intent.json"), limit).equals(Buffer.from(intent)) ||
      !readBounded(join(path, "stopped-receipt.json"), limit).equals(Buffer.from(receipt))
    )
      fail("停止态原件漂移");
  }
  return () =>
    observeFailureV2(
      {
        run,
        readEvidence() {
          fixedDirectory(parent);
          try {
            lstatSync(join(parent, "gateway-trust-native-capability-runtime-review"));
            fail("旧运行目录存在");
          } catch (error) {
            if (!(error instanceof Error && "code" in error && error.code === "ENOENT"))
              throw error;
          }
          pair(oldStopped, original, false);
          pair(newStopped, acceptedV2Binding, true);
          roster(directory, ["run-intent.json", "attach-observation.json"]);
          return {
            intent: readBounded(join(directory, "run-intent.json"), limit),
            observation: readBounded(join(directory, "attach-observation.json"), limit),
          };
        },
        recheckHost() {
          const r = run(
            ["container", "inspect", "--format", "{{json .}}", original.containerId],
            false,
            30000,
          );
          if (
            r.error ||
            r.status !== 0 ||
            r.stderr !== "" ||
            reviewStopped(r.stdout, original.containerId) !== original.inspectSha256
          )
            fail("原 V1 停止态漂移");
          reviewV2Roster(run, binding.containerId);
          const observed = recheckGatewayTrustCapabilityStoppedHost(
            root,
            {
              run(args, show, timeout) {
                if (show || timeout !== 30000) fail("原宿主只读命令边界");
                const result = run(args, false, timeout);
                if (
                  result.error ||
                  result.status !== 0 ||
                  result.stderr !== "" ||
                  Buffer.byteLength(result.stdout) > limit
                )
                  fail("原宿主只读观察");
                return result;
              },
              fixedDirectory,
              readBounded,
              reviewArchive: reviewGatewayTrustCapabilityArchive,
              reviewMaterials: reviewGatewayTrustCapabilityMaterials,
            },
            original.containerId,
          );
          if (!isDeepStrictEqual(observed, host)) fail("固定宿主身份漂移");
          reviewV2Roster(run, binding.containerId);
        },
      },
      binding,
    );
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  let stage = "固定确认";
  try {
    requireFailureConfirmation(process.argv.slice(2));
    stage = "加载固定只读端口";
    const { createLocalDockerRunner } = await import("./docker-opcua-lab.mjs");
    const { run } = createLocalDockerRunner();
    const observe = await createAcceptedV2FailureObserver(resolve(import.meta.dirname, ".."), run);
    stage = "固定失败现场只读观察";
    const report = observe();
    process.stdout.write(JSON.stringify(report) + "\n");
  } catch (error) {
    process.stderr.write(
      (error instanceof ObservationError
        ? error.message
        : "可信采集 V2 失败现场观察拒绝：" + stage) + "；外部诊断已脱敏；未授权任何资源操作\n",
    );
    process.exitCode = 1;
  }
}
