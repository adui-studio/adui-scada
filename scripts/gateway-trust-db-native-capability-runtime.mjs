import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { join, resolve } from "node:path";
import { lstatSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const confirmation = "--confirm-run-gateway-trust-native-capability-selftest";
const deadlineMs = 10000;
const limit = 1024 * 1024;
/** @typedef {{imageId: string, planSha256: string, containerId: string, inspectSha256: string}} StoppedBinding 固定停止态绑定。 */
/** @type {StoppedBinding} 维护者实际停止态观察。 */
const accepted = Object.freeze({
  imageId: "sha256:aa590d3524bd337ad3bb527ea14df6c34ed565cf320c6929507ccf9d67b39a57",
  planSha256: "sha256:25acbaed73a1b4d2d78426e42c76b3b943083c81d3df78171ca2afcb16ef1c9b",
  containerId: "b00efba55aad60ac8c16d49c52683696ac3c77d88e6656676748914fac48a5ef",
  inspectSha256: "sha256:6bff3849b6d0a39698496f74ebe4e399229ce446dc131b4af6b2c51366f940ba",
});
/** @typedef {{imageId: string, archiveSha256: string, elfSha256: string, observedInspectSha256: string, retainedReceiptSha256: string, engineIdSha256: string, securityOptionsSha256: string}} HostIdentity 固定原件及本机身份。 */
/** @type {HostIdentity} 维护者实际只读计划身份。 */
const hostIdentity = Object.freeze({
  imageId: accepted.imageId,
  archiveSha256: "sha256:8c15db9682b8bafe613099d2d6b8af3eba1e77eb5df9e22c74ad6d3415ff817d",
  elfSha256: "sha256:2daaf5fb7e8b2013af733f557e56ab363d72bccb1251bb7dd0688d36a74d01bb",
  observedInspectSha256: "sha256:4146bbb051563f63f0c7ed2262bf8dc3c0cd2e7136bb9ee8cc32c3f27e97dba5",
  retainedReceiptSha256: "sha256:5db90215f6ae020edc505cdb498146c1c4cfffb14803aa969cb90d584b617824",
  engineIdSha256: "sha256:ad2dbc4ed8903183d86703dcc6a911d5c423e8e35102a0157b7f68cd09f21480",
  securityOptionsSha256: "sha256:4ee116007ae00bf2c86ad040e719a37b68c0dd08160d5667bf9458b7a5678566",
});
export {
  accepted as acceptedCapabilityStoppedBinding,
  hostIdentity as acceptedCapabilityHostIdentity,
};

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
export class RuntimeError extends Error {}

/** @param {string} stage 固定内部拒绝阶段 @returns {never} 拒绝继续。 */
function fail(stage) {
  throw new RuntimeError("可信采集原生能力运行核验失败：" + stage);
}

/** @template T @param {string} stage 固定阶段 @param {() => T} action 当前操作 @returns {T} 操作结果 */
function step(stage, action) {
  try {
    return action();
  } catch (error) {
    if (error instanceof RuntimeError) throw error;
    fail(stage);
  }
}

/** @param {string} value 原始观察文本 */
function sha(value) {
  return "sha256:" + createHash("sha256").update(value, "utf8").digest("hex");
}

/** @param {string[]} args 唯一独立运行确认。 */
export function requireRuntimeConfirmation(args) {
  if (args.length !== 1 || args[0] !== confirmation) fail("需要唯一固定自检运行确认参数");
}

/** @param {typeof accepted} binding 已验收停止态绑定 @param {boolean} [v2] 修正代次 */
export function capabilityStoppedReceipt(binding, v2 = false) {
  return {
    status: v2
      ? "GATEWAY_TRUST_NATIVE_CAPABILITY_STOPPED_V2_CREATED"
      : "GATEWAY_TRUST_NATIVE_CAPABILITY_STOPPED_CREATED",
    ...binding,
    stoppedReceiptSha256: sha(JSON.stringify(binding)),
    stoppedConfigurationVerified: true,
    containersCreated: true,
    containersStarted: false,
    resourcesRetained: true,
    postHostReverified: true,
    executionAuthorized: false,
    historicalBuildReceiptRestored: false,
    fixedImageVerified: false,
    startupAdmitted: false,
    runtimeIsolationVerified: false,
    actualCredentialAccessed: false,
    databaseAccessed: false,
    databaseAuthenticated: false,
    sourceAuthenticated: false,
    imageSecurityVerified: false,
    productionAdmitted: false,
    ...(v2 ? { logReadabilityVerified: true } : {}),
  };
}

/** @param {string} raw 原始停止态观察 @param {string} exited 原始退出态观察 @param {(raw: string, id: string) => string} review 原停止态配置审核 @param {string} id 固定容器 @param {boolean} oomCompatible 已复验固定引擎能力 */
function reviewExit(raw, exited, review, id, oomCompatible) {
  const before = JSON.parse(raw);
  const after = JSON.parse(exited);
  const s = after?.State;
  const started = Date.parse(s?.StartedAt);
  const finished = Date.parse(s?.FinishedAt);
  if (
    s?.Status !== "exited" ||
    s.Running !== false ||
    s.Paused !== false ||
    s.Restarting !== false ||
    s.OOMKilled !== false ||
    s.Dead !== false ||
    s.Pid !== 0 ||
    s.ExitCode !== 0 ||
    s.Error !== "" ||
    typeof s.StartedAt !== "string" ||
    typeof s.FinishedAt !== "string" ||
    !Number.isFinite(started) ||
    !Number.isFinite(finished) ||
    started <= 0 ||
    finished < started ||
    finished - started > deadlineMs
  )
    fail("真实退出状态或运行时间");
  // 生命周期独立验证后，复用原审核器核对退出对象的静态隔离字段。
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
  return { startedAt: s.StartedAt, finishedAt: s.FinishedAt, durationMs: finished - started };
}

/**
 * @typedef {object} RuntimePorts 独立运行及证据端口。
 * @property {() => {intent: Buffer, receipt: Buffer}} readStopped 读取原件。
 * @property {() => Record<string, unknown>} recheck 复验固定宿主及名册。
 * @property {(raw: string, id: string) => string} reviewStopped 复用停止态审核。
 * @property {(args: string[], show: boolean, timeout: number) => {status: number | null, stdout: string, stderr: string, error?: unknown}} run 固定本机命令。
 * @property {(report: Record<string, unknown>) => void} reserve 独占本次运行意图。
 * @property {(report: Record<string, unknown>) => void} observe 独占附着观察。
 * @property {(report: Record<string, unknown>) => void} retain 独占最终回执。
 */

/** @param {RuntimePorts} ports 固定运行端口 @param {typeof accepted} [binding] 合成回归可注入绑定 @param {typeof hostIdentity} [expectedHost] 合成回归可注入宿主 */
export function runCapabilityCandidate(ports, binding = accepted, expectedHost = hostIdentity) {
  return runCapabilityGeneration(ports, binding, expectedHost, false);
}

/** @param {RuntimePorts} ports 合成或未来固定修正代次端口 @param {typeof accepted} binding 新停止态绑定 @param {typeof hostIdentity} expectedHost 固定宿主身份 */
export function runCapabilityCandidateV2(ports, binding, expectedHost) {
  return runCapabilityGeneration(ports, binding, expectedHost, true);
}

/** @param {RuntimePorts} ports 固定运行端口 @param {typeof accepted} binding 停止态绑定 @param {typeof hostIdentity} expectedHost 固定宿主 @param {boolean} v2 修正代次 */
function runCapabilityGeneration(ports, binding, expectedHost, v2) {
  const id = binding.containerId;
  if (
    !/^[0-9a-f]{64}$/u.test(id) ||
    ![binding.imageId, binding.planSha256, binding.inspectSha256].every((value) =>
      /^sha256:[0-9a-f]{64}$/u.test(value),
    )
  )
    fail("固定停止态绑定格式");
  const receipt = capabilityStoppedReceipt(binding, v2);
  const intent =
    JSON.stringify({ imageId: binding.imageId, planSha256: binding.planSha256 }) + "\n";
  function originals() {
    const saved = step("停止态原件读取", () => ports.readStopped());
    if (
      !saved.intent.equals(Buffer.from(intent)) ||
      !saved.receipt.equals(Buffer.from(JSON.stringify(receipt) + "\n"))
    )
      fail("停止态原件字节或回执身份");
  }
  function host() {
    if (
      !isDeepStrictEqual(
        step("固定宿主及原件复验", () => ports.recheck()),
        expectedHost,
      )
    )
      fail("固定宿主身份漂移");
  }
  /** @param {string[]} args 固定只读命令 @param {string} stage 固定阶段 */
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
  function stopped() {
    const raw = query(inspect, "固定停止态观察");
    if (
      sha(raw) !== binding.inspectSha256 ||
      step("原停止态配置审核", () => ports.reviewStopped(raw, id)) !== binding.inspectSha256
    )
      fail("原停止态观察摘要漂移");
    return raw;
  }
  function oomCapability() {
    // 仅沿用 E-296 实际验证的引擎版本及能力，不泛化接受宿主变化。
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
  const before = stopped();
  host();
  const oomBefore = JSON.parse(before).HostConfig.OomKillDisable === false && oomCapability();
  const logs = ["container", "logs", id];
  if (query(logs, "运行前日志观察") !== "") fail("运行前日志非空");
  const runIntent = Object.freeze({
    ...binding,
    stoppedReceiptSha256: receipt.stoppedReceiptSha256,
  });
  step("独占运行意图留存", () => ports.reserve(runIntent));
  originals();
  stopped();
  const begin = performance.now();
  const attached = step("附着启动结果未知", () =>
    ports.run(["container", "start", "--attach", id], false, deadlineMs),
  );
  const elapsedMs = Math.ceil(performance.now() - begin);
  const protocolMatched = attached.stdout === frame && attached.stderr === "";
  const observation = Object.freeze({
    ...runIntent,
    cliExitCode:
      attached.status === 0 ||
      (typeof attached.status === "number" && [2, 3, 4, 5, 6].includes(attached.status))
        ? attached.status
        : null,
    cliError: Boolean(attached.error),
    elapsedMs,
    protocolMatched,
    stdoutSha256:
      typeof attached.stdout === "string" && Buffer.byteLength(attached.stdout) <= limit
        ? sha(attached.stdout)
        : null,
  });
  step("独占附着观察留存", () => ports.observe(observation));
  if (attached.error || attached.status !== 0 || elapsedMs > deadlineMs || !protocolMatched)
    fail("附着自检失败或超时，远端退出状态未确认");
  const exited = query(inspect, "首次退出态观察");
  const oomAfter = oomBefore && oomCapability();
  const lifecycle = step("退出态核验", () =>
    reviewExit(
      before,
      exited,
      (raw, actualId) => ports.reviewStopped(raw, actualId),
      id,
      oomBefore && oomAfter,
    ),
  );
  if (query(logs, "退出日志观察") !== frame) fail("独立日志与附着协议不一致");
  host();
  originals();
  if (query(inspect, "末次退出态观察") !== exited) fail("退出态观察期间漂移");
  const report = Object.freeze({
    status: v2
      ? "GATEWAY_TRUST_NATIVE_CAPABILITY_RUNTIME_V2_REVIEWED"
      : "GATEWAY_TRUST_NATIVE_CAPABILITY_RUNTIME_REVIEWED",
    ...runIntent,
    ...lifecycle,
    elapsedMs,
    stdoutSha256: sha(frame),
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

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  let stage = "固定确认";
  try {
    requireRuntimeConfirmation(process.argv.slice(2));
    stage = "加载固定端口";
    const { reviewStopped } = await import("./gateway-trust-db-native-capability-stopped.mjs");
    const { recheckGatewayTrustCapabilityStoppedHost } =
      await import("./gateway-trust-db-native-capability-isolation.mjs");
    const { reviewGatewayTrustCapabilityArchive, reviewGatewayTrustCapabilityMaterials } =
      await import("./gateway-trust-db-native-capability-image.mjs");
    const { fixedDirectory, readBounded } = await import("./gateway-trust-db-native-build-run.mjs");
    const { createLocalDockerRunner } = await import("./docker-opcua-lab.mjs");
    stage = "本机连接及证据目录";
    const { run } = createLocalDockerRunner();
    const root = resolve(import.meta.dirname, "..");
    const parent = fixedDirectory(join(root, ".artifacts"));
    const previous = join(parent, "gateway-trust-native-capability-stopped-review");
    const directory = join(parent, "gateway-trust-native-capability-runtime-review");
    const isolation = {
      run,
      fixedDirectory,
      readBounded,
      reviewArchive: reviewGatewayTrustCapabilityArchive,
      reviewMaterials: reviewGatewayTrustCapabilityMaterials,
    };
    /** @type {ReturnType<typeof lstatSync> | undefined} 新目录独占身份。 */
    let reserved;
    let intentText = "";
    /** @param {string} name 固定独立文件名 @param {Record<string, unknown>} report 脱敏报告 */
    function store(name, report) {
      fixedDirectory(parent);
      fixedDirectory(directory);
      const current = lstatSync(directory);
      if (
        !reserved ||
        current.dev !== reserved.dev ||
        current.ino !== reserved.ino ||
        !readBounded(join(directory, "run-intent.json"), limit).equals(Buffer.from(intentText))
      )
        fail("运行意图或目录漂移");
      writeFileSync(join(directory, name), JSON.stringify(report) + "\n", { flag: "wx" });
    }
    stage = "独立自检编排";
    const report = runCapabilityCandidate({
      run,
      reviewStopped,
      readStopped() {
        fixedDirectory(parent);
        fixedDirectory(previous);
        if (
          !isDeepStrictEqual(readdirSync(previous).sort(), [
            "create-intent.json",
            "stopped-receipt.json",
          ])
        )
          fail("停止态原件名册");
        return {
          intent: readBounded(join(previous, "create-intent.json"), limit),
          receipt: readBounded(join(previous, "stopped-receipt.json"), limit),
        };
      },
      recheck: () =>
        recheckGatewayTrustCapabilityStoppedHost(root, isolation, accepted.containerId),
      reserve(value) {
        fixedDirectory(parent);
        mkdirSync(directory);
        fixedDirectory(directory);
        reserved = lstatSync(directory);
        intentText = JSON.stringify(value) + "\n";
        writeFileSync(join(directory, "run-intent.json"), intentText, { flag: "wx" });
      },
      observe: (value) => store("attach-observation.json", value),
      retain: (value) => store("runtime-receipt.json", value),
    });
    process.stdout.write(JSON.stringify(report) + "\n");
  } catch (error) {
    process.stderr.write(
      (error instanceof RuntimeError ? error.message : "可信采集原生能力运行核验失败：" + stage) +
        "；外部诊断已脱敏；保留现场，禁止重试、删除或直接启动\n",
    );
    process.exitCode = 1;
  }
}
