import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { isDeepStrictEqual } from "node:util";
import {
  acceptedV3Binding,
  v3SuccessFrame,
  frameSha,
  limit,
  deadline,
  V3RuntimeError,
  fail,
  sha,
  capabilityStoppedReceiptV3,
  creationIntent,
  runIntent,
  createV3RuntimeEvidence,
} from "./gateway-trust-db-native-capability-runtime-evidence-v3.mjs";

export {
  acceptedV3Binding,
  v3SuccessFrame,
  capabilityStoppedReceiptV3,
  verifyAcceptedV3StoppedFiles,
  createV3RuntimeEvidence,
} from "./gateway-trust-db-native-capability-runtime-evidence-v3.mjs";

const confirmation = "--confirm-run-gateway-trust-native-capability-selftest-v3";
const exitCodes = new Set([0, 2, 4, 5, 6, 31, 32, 33, 34, 35, 36]);

/** @template T @param {string} stage 固定阶段 @param {() => T} action 当前操作 @returns {T} 结果 */
function step(stage, action) {
  try {
    return action();
  } catch (error) {
    if (error instanceof V3RuntimeError) throw error;
    fail(stage);
  }
}

/** @param {string[]} args 唯一独立确认 */
export function requireV3RuntimeConfirmation(args) {
  if (args.length !== 1 || args[0] !== confirmation) fail("需要唯一固定 V3 自检运行确认参数");
}

/** @param {unknown} value 固定 Docker UTC 原始时间 @returns {bigint} 纳秒时间 */
function utcNanoseconds(value) {
  if (typeof value !== "string") fail("退出时间格式");
  const match = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.(\d{1,9}))?Z$/u.exec(value);
  if (!match || !match[1]) fail("退出时间格式");
  const ms = Date.parse(match[1] + "Z");
  if (!Number.isFinite(ms) || ms <= 0 || new Date(ms).toISOString().slice(0, 19) !== match[1])
    fail("退出时间无效");
  return BigInt(ms) * 1000000n + BigInt((match[2] ?? "").padEnd(9, "0"));
}

/** @param {string} beforeRaw 原停止态 @param {string} afterRaw 退出态 @param {RuntimePorts["reviewStopped"]} review 固定审核 @param {string} id 容器身份 @param {boolean} oomCompatible 双次引擎核验 */
function reviewExit(beforeRaw, afterRaw, review, id, oomCompatible) {
  const before = JSON.parse(beforeRaw);
  const after = JSON.parse(afterRaw);
  const s = after?.State;
  if (
    s?.Status !== "exited" ||
    s.Running !== false ||
    s.Paused !== false ||
    s.Restarting !== false ||
    s.OOMKilled !== false ||
    s.Dead !== false ||
    s.Pid !== 0 ||
    s.ExitCode !== 0 ||
    s.Error !== ""
  )
    fail("真实退出状态");
  const duration = utcNanoseconds(s.FinishedAt) - utcNanoseconds(s.StartedAt);
  if (duration < 0n || duration > BigInt(deadline) * 1000000n) fail("真实运行时间");
  review(JSON.stringify({ ...after, State: before.State }), id);
  for (const key of [
    "Id",
    "Name",
    "Image",
    "ImageManifestDescriptor",
    "Created",
    "Path",
    "Args",
    "RestartCount",
    "Config",
    "Mounts",
    "NetworkSettings",
  ]) {
    if (!isDeepStrictEqual(before[key], after[key])) fail("退出静态配置漂移");
  }
  const host = { ...before.HostConfig };
  if (oomCompatible && host.OomKillDisable === false && after.HostConfig?.OomKillDisable === null)
    host.OomKillDisable = null;
  if (!isDeepStrictEqual(host, after.HostConfig)) fail("退出宿主配置漂移");
  return {
    startedAt: s.StartedAt,
    finishedAt: s.FinishedAt,
    durationMs: Number((duration + 999999n) / 1000000n),
  };
}

/** @typedef {(args: string[], show: boolean, timeout: number) => {status: number | null, stdout: string, stderr: string, error?: unknown}} DockerRun 固定本机命令端口。 */
/**
 * @typedef {object} RuntimePorts 固定运行及留证端口。
 * @property {() => {intent: Buffer, receipt: Buffer}} readStopped 原件读取。
 * @property {() => Record<string, unknown>} recheck 完整计划复验。
 * @property {(raw: string, id: string) => string} reviewStopped 固定停止态审核。
 * @property {DockerRun} run 固定本机命令。
 * @property {(value: Record<string, unknown>) => void} reserve 独占运行意图。
 * @property {(value: Record<string, unknown>) => void} observe 独占附着观察。
 * @property {(value: Record<string, unknown>) => void} retain 独占成功回执。
 */

/** @param {RuntimePorts} ports 固定端口 @param {typeof acceptedV3Binding} [binding] 仅合成测试可注入绑定 */
export function runCapabilityV3(ports, binding = acceptedV3Binding) {
  const id = binding.containerId;
  if (
    !/^[0-9a-f]{64}$/u.test(id) ||
    ![binding.imageId, binding.planSha256, binding.inspectSha256].every((v) =>
      /^sha256:[0-9a-f]{64}$/u.test(v),
    )
  )
    fail("停止态绑定格式");
  const intent = runIntent(binding);
  function originals() {
    const saved = step("停止态原件读取", () => ports.readStopped());
    if (
      !saved.intent.equals(Buffer.from(creationIntent(binding))) ||
      !saved.receipt.equals(Buffer.from(JSON.stringify(capabilityStoppedReceiptV3(binding)) + "\n"))
    )
      fail("停止态原件字节漂移");
  }
  function host() {
    const proof = step("原件、历史、宿主及名册复验", () => ports.recheck());
    if (sha(JSON.stringify(proof)) !== binding.planSha256) fail("固定完整计划绑定漂移");
  }
  /** @param {string[]} args 固定只读命令 @param {string} stage 拒绝阶段 */
  function query(args, stage) {
    const r = step(stage, () => ports.run(args, false, 30000));
    if (
      r.error ||
      r.status !== 0 ||
      typeof r.stdout !== "string" ||
      r.stderr !== "" ||
      Buffer.byteLength(r.stdout) > limit
    )
      fail(stage);
    return r.stdout;
  }
  const inspect = ["container", "inspect", "--format", "{{json .}}", id];
  const logs = ["container", "logs", id];
  function stopped() {
    const raw = query(inspect, "固定停止态观察");
    if (
      sha(raw) !== binding.inspectSha256 ||
      step("V3 停止态审核", () => ports.reviewStopped(raw, id)) !== binding.inspectSha256
    )
      fail("固定停止态观察漂移");
    return raw;
  }
  function oomCapability() {
    const server = JSON.parse(query(["version", "--format", "{{json .Server}}"], "引擎版本观察"));
    const info = JSON.parse(
      query(
        [
          "info",
          "--format",
          '{"cgroupVersion":{{json .CgroupVersion}},"oomKillDisableSupported":{{json .OomKillDisable}}}',
        ],
        "引擎能力观察",
      ),
    );
    return (
      server.Version === "29.10.1" &&
      server.ApiVersion === "1.57" &&
      server.GitCommit === "54cd494" &&
      server.Os === "linux" &&
      server.Arch === "amd64" &&
      info.cgroupVersion === "2" &&
      info.oomKillDisableSupported === false
    );
  }
  originals();
  host();
  const before = stopped();
  const oomBefore = JSON.parse(before).HostConfig.OomKillDisable === false && oomCapability();
  if (query(logs, "运行前独立日志观察") !== "") fail("运行前日志非空");
  step("独占运行意图留存", () => ports.reserve(intent));
  originals();
  host();
  if (stopped() !== before) fail("启动前观察字节漂移");
  const start = performance.now();
  /** @type {ReturnType<DockerRun> | undefined} 附着命令结果，抛错时未知。 */
  let attached;
  try {
    attached = ports.run(["container", "start", "--attach", id], false, deadline);
  } catch {
    // 未知结果不可重试，先保留有限观察。
  }
  const elapsedMs = Math.ceil(performance.now() - start);
  const protocolMatched = attached?.stdout === v3SuccessFrame && attached.stderr === "";
  /** @param {unknown} raw 附着原始通道，仅生成有界摘要 */
  function channel(raw) {
    if (typeof raw !== "string") return { bytes: null, sha256: null };
    const bytes = Buffer.byteLength(raw);
    return { bytes, sha256: bytes <= limit ? sha(raw) : null };
  }
  const stdout = channel(attached?.stdout);
  const stderr = channel(attached?.stderr);
  const observation = Object.freeze({
    ...intent,
    cliExitCode:
      typeof attached?.status === "number" && exitCodes.has(attached.status)
        ? attached.status
        : null,
    cliError: !attached || Boolean(attached.error),
    elapsedMs,
    protocolMatched,
    stdoutBytes: stdout.bytes,
    stdoutSha256: stdout.sha256,
    stderrBytes: stderr.bytes,
    stderrSha256: stderr.sha256,
  });
  step("独占附着观察留存", () => ports.observe(observation));
  if (
    !attached ||
    attached.error ||
    attached.status !== 0 ||
    !Number.isSafeInteger(elapsedMs) ||
    elapsedMs < 0 ||
    elapsedMs > deadline ||
    !protocolMatched
  )
    fail("附着自检失败或超时，远端退出状态未确认");
  const exited = query(inspect, "首次退出态观察");
  const oomAfter = oomBefore && oomCapability();
  const lifecycle = step("V3 退出态审核", () =>
    reviewExit(
      before,
      exited,
      (raw, actualId) => ports.reviewStopped(raw, actualId),
      id,
      oomBefore && oomAfter,
    ),
  );
  if (query(logs, "独立退出日志观察") !== v3SuccessFrame) fail("独立日志与附着协议不一致");
  host();
  originals();
  if (query(inspect, "末次退出态观察") !== exited) fail("退出态观察期间漂移");
  const report = Object.freeze({
    status: "GATEWAY_TRUST_NATIVE_CAPABILITY_RUNTIME_V3_REVIEWED",
    ...intent,
    ...lifecycle,
    elapsedMs,
    stdoutSha256: frameSha,
    attachObservationSha256: sha(JSON.stringify(observation) + "\n"),
    exitedInspectSha256: sha(exited),
    containersStarted: true,
    syntheticKernelCapabilitiesVerified: true,
    exitVerified: true,
    resourcesRetained: true,
    runtimeIsolationVerified: false,
    executionAuthorized: false,
    fixedImageVerified: false,
    sourceAuthenticated: false,
    imageSecurityVerified: false,
    actualCredentialAccessed: false,
    databaseAccessed: false,
    databaseAuthenticated: false,
    databaseBackendsReclaimed: false,
    startupAdmitted: false,
    productionAdmitted: false,
  });
  step("独占运行回执留存", () => ports.retain(report));
  return report;
}

/** @typedef {{fixedDirectory: (path: string) => string, readBounded: (path: string, limit: number) => Buffer}} FilePorts 固定文件端口。 */
/** @param {string} root 仓库根目录 @param {FilePorts & Pick<RuntimePorts, "run" | "reviewStopped"> & {recheck: (evidence: ReturnType<typeof createV3RuntimeEvidence>) => Record<string, unknown>}} ports 固定实际端口 */
export function assembleV3RuntimePorts(root, ports) {
  const evidence = createV3RuntimeEvidence(root, ports);
  const id = acceptedV3Binding.containerId;
  let reserved = false;
  let started = false;
  let observed = false;
  let retained = false;
  let emptyLogs = false;
  let ready = false;
  let finalStopped = false;
  /** @type {RuntimePorts} 固定运行端口。 */
  const runtime = {
    readStopped: () => evidence.verify(),
    recheck() {
      if (!started) {
        ready = false;
        finalStopped = false;
      }
      const proof = ports.recheck(evidence);
      if (sha(JSON.stringify(proof)) !== acceptedV3Binding.planSha256) fail("固定完整计划绑定漂移");
      if (reserved && !started) {
        ready = true;
        finalStopped = false;
      }
      return proof;
    },
    reviewStopped: (raw, actualId) => {
      if (actualId !== id) fail("固定观察身份");
      return ports.reviewStopped(raw, actualId);
    },
    reserve(value) {
      evidence.reserve(value);
      reserved = true;
    },
    run(args, show, timeout) {
      if (show) fail("固定命令输出边界");
      if (isDeepStrictEqual(args, ["container", "start", "--attach", id])) {
        if (
          timeout !== deadline ||
          !reserved ||
          !ready ||
          !finalStopped ||
          !emptyLogs ||
          started ||
          observed ||
          retained
        )
          fail("唯一固定附着启动边界");
        evidence.verify();
        started = true;
      } else if (
        timeout !== 30000 ||
        ![
          ["container", "inspect", "--format", "{{json .}}", id],
          ["container", "logs", id],
          ["version", "--format", "{{json .Server}}"],
          [
            "info",
            "--format",
            '{"cgroupVersion":{{json .CgroupVersion}},"oomKillDisableSupported":{{json .OomKillDisable}}}',
          ],
        ].some((allowed) => isDeepStrictEqual(args, allowed))
      )
        fail("固定只读命令边界");
      if (
        !started &&
        isDeepStrictEqual(args, ["container", "inspect", "--format", "{{json .}}", id])
      )
        finalStopped = false;
      if (!started && isDeepStrictEqual(args, ["container", "logs", id])) emptyLogs = false;
      const result = ports.run(args, false, timeout);
      if (!started && result.status === 0 && !result.error && result.stderr === "") {
        if (isDeepStrictEqual(args, ["container", "logs", id])) emptyLogs = result.stdout === "";
        if (
          ready &&
          isDeepStrictEqual(args, ["container", "inspect", "--format", "{{json .}}", id])
        ) {
          finalStopped =
            sha(result.stdout) === acceptedV3Binding.inspectSha256 &&
            ports.reviewStopped(result.stdout, id) === acceptedV3Binding.inspectSha256;
        }
      }
      return result;
    },
    observe(value) {
      if (!started || observed || retained) fail("独占附着观察阶段");
      evidence.observe(value);
      observed = true;
    },
    retain(value) {
      if (!started || !observed || retained) fail("独占运行回执阶段");
      evidence.retain(value);
      retained = true;
    },
  };
  return runtime;
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  let stage = "固定确认";
  try {
    requireV3RuntimeConfirmation(process.argv.slice(2));
    stage = "加载固定本机端口";
    const { loadV3PlanPorts, recheckCapabilityRuntimeV3 } =
      await import("./gateway-trust-db-native-capability-plan-v3.mjs");
    const { reviewStoppedV3 } = await import("./gateway-trust-db-native-capability-stopped.mjs");
    const root = resolve(import.meta.dirname, "..");
    const planPorts = await loadV3PlanPorts(root);
    stage = "固定 V3 运行证据及编排";
    const ports = assembleV3RuntimePorts(root, {
      ...planPorts,
      reviewStopped: reviewStoppedV3,
      recheck: (evidence) => recheckCapabilityRuntimeV3(root, planPorts, evidence),
    });
    const report = runCapabilityV3(ports);
    process.stdout.write(JSON.stringify(report) + "\n");
  } catch (error) {
    process.stderr.write(
      (error instanceof V3RuntimeError
        ? error.message
        : "可信采集原生能力 V3 运行核验失败：" + stage) +
        "；外部诊断已脱敏；保留现场，禁止重试、删除或直接启动\n",
    );
    process.exitCode = 1;
  }
}
