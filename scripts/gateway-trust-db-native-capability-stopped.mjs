import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { join, resolve } from "node:path";
import { lstatSync, mkdirSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const confirmation = "--confirm-create-stopped-gateway-trust-native-capability";
const name = "adui-scada-gateway-trust-native-capability-selftest";
const scope = "org.adui.scada.lab=gateway-trust-native-capability-selftest";
const planSha256 = "sha256:25acbaed73a1b4d2d78426e42c76b3b943083c81d3df78171ca2afcb16ef1c9b";
const imageId = "sha256:aa590d3524bd337ad3bb527ea14df6c34ed565cf320c6929507ccf9d67b39a57";
const tmpfs = "rw,nosuid,nodev,noexec,size=1m,mode=1777";
const labels = {
  "org.adui.scada.scope": "gateway-trust-native-capability",
  "org.adui.scada.source.sha256":
    "03891c38578423412323a0dbdda9ba07eb60fef696f17c332471509557fd1eda",
  "org.adui.scada.lab": "gateway-trust-native-capability-selftest",
};
// V3 身份来自维护者实际只读计划，不以旧描述符长度推导。
const v3ImageId = "sha256:f12ceb8bc1226fce0d352c5ab08e2214bfb8f77e525923649be2d0ed432bc331";
const v3ManifestSize = 668;
const v3ManifestMediaType = "application/vnd.oci.image.manifest.v1+json";
const v3Labels = {
  "org.adui.scada.scope": "gateway-trust-native-capability-v3",
  "org.adui.scada.source.sha256":
    "12aac96f07c82a3dbeb9fd903f221c92521670c7d89dba9129b0627e80eb613b",
  "org.adui.scada.lab": "gateway-trust-native-capability-selftest-v3",
};
const priorCapabilityIds = new Set([
  "b00efba55aad60ac8c16d49c52683696ac3c77d88e6656676748914fac48a5ef",
  "f161c21c4e2bf23da5fea61a0f63bb64f45b0be6d45baf2ff3a8c20e8ae3e8c7",
]);
const zeroTime = "0001-01-01T00:00:00Z";
const digest = /^sha256:[0-9a-f]{64}$/u;
const idPattern = /^[0-9a-f]{64}$/u;
const identityKeys = [
  "imageId",
  "archiveSha256",
  "elfSha256",
  "observedInspectSha256",
  "retainedReceiptSha256",
  "engineIdSha256",
  "securityOptionsSha256",
];
class StoppedError extends Error {}

/** @param {string} stage 固定内部拒绝阶段 @returns {never} 拒绝继续。 */
function fail(stage) {
  throw new StoppedError("可信采集原生能力停止态创建失败：" + stage);
}

/** @template T @param {string} stage 固定阶段 @param {() => T} action 当前操作 @returns {T} 操作结果 */
function step(stage, action) {
  try {
    return action();
  } catch (error) {
    if (error instanceof StoppedError) throw error;
    fail(stage);
  }
}

/** @param {string} text 原始观察文本 */
function sha(text) {
  return "sha256:" + createHash("sha256").update(text, "utf8").digest("hex");
}

/** @param {unknown} value 只接受空数组或缺省 */
function emptyList(value) {
  return value == null || (Array.isArray(value) && value.length === 0);
}

/** @param {unknown} value 只接受空对象或缺省 */
function emptyMap(value) {
  return (
    value == null ||
    (typeof value === "object" && !Array.isArray(value) && Object.keys(value).length === 0)
  );
}

/** @param {string[]} args 只允许独立创建确认，不接受启动、覆盖或附加参数。 */
export function requireStoppedConfirmation(args) {
  if (args.length !== 1 || args[0] !== confirmation) fail("需要唯一固定停止态创建确认参数");
}

/** 固定创建命令仅供本机专用镜像，默认 PID 命名空间私有且不覆盖内置 seccomp。 */
export function stoppedCreateArgs() {
  return [
    "container",
    "create",
    "--name",
    name,
    "--label",
    scope,
    "--platform",
    "linux/amd64",
    "--pull",
    "never",
    "--user",
    "999:999",
    "--entrypoint",
    "/capability-selftest",
    "--network",
    "none",
    "--ipc",
    "none",
    "--cgroupns",
    "private",
    "--read-only",
    "--cap-drop",
    "ALL",
    "--security-opt",
    "no-new-privileges=true",
    "--tmpfs",
    "/tmp:" + tmpfs,
    "--pids-limit",
    "16",
    "--memory",
    "64m",
    "--memory-swap",
    "64m",
    "--cpus",
    "0.5",
    "--restart",
    "no",
    "--log-driver",
    "local",
    "--log-opt",
    "max-size=1m",
    "--log-opt",
    "max-file=1",
    "--runtime",
    "runc",
    "--init=false",
    "--no-healthcheck",
    imageId,
    "--self-test",
  ];
}

/** 修正代次仅变更固定名称、实验标签与日志压缩选项。 */
export function stoppedCreateArgsV2() {
  return stoppedCreateArgs().flatMap((arg) => {
    if (arg === name || arg === scope) return [arg + "-v2"];
    if (arg === "max-file=1") return [arg, "--log-opt", "compress=false"];
    return [arg];
  });
}

/** V3 仅替换实际已审核的新镜像、专用名称及标签，保留禁压缩日志。 */
export function stoppedCreateArgsV3() {
  return stoppedCreateArgsV2().map((arg) => {
    if (arg === name + "-v2") return name + "-v3";
    if (arg === scope + "-v2") return scope + "-v3";
    return arg === imageId ? v3ImageId : arg;
  });
}

/** @param {string} raw 原停止态观察 @param {string} id 原完整容器身份 */
export function reviewStopped(raw, id) {
  return reviewStoppedGeneration(raw, id, 1);
}

/** @param {string} raw 修正代次实际停止态观察 @param {string} id 新完整容器身份 */
export function reviewStoppedV2(raw, id) {
  return reviewStoppedGeneration(raw, id, 2);
}

/** @param {string} raw V3 完整停止态观察 @param {string} id 新完整容器身份 */
export function reviewStoppedV3(raw, id) {
  if (priorCapabilityIds.has(id)) fail("V3 禁止旧容器身份");
  return reviewStoppedGeneration(raw, id, 3);
}

/** @param {string} raw 同次完整观察 @param {string} id 本次完整身份 @param {1 | 2 | 3} generation 固定代次 */
function reviewStoppedGeneration(raw, id, generation) {
  const expectedImage = generation === 3 ? v3ImageId : imageId;
  const expectedSize = generation === 3 ? v3ManifestSize : 668;
  const expectedMediaType =
    generation === 3 ? v3ManifestMediaType : "application/vnd.oci.image.manifest.v1+json";
  const expectedName = name + (generation === 1 ? "" : "-" + "v" + generation);
  const expectedLabels =
    generation === 3
      ? v3Labels
      : generation === 2
        ? { ...labels, "org.adui.scada.lab": "gateway-trust-native-capability-selftest-v2" }
        : labels;
  if (!idPattern.test(id) || Buffer.byteLength(raw, "utf8") > 1024 * 1024) fail("容器观察边界");
  const item = step("容器观察格式", () => JSON.parse(raw));
  if (!item || typeof item !== "object" || Array.isArray(item)) fail("容器观察格式");
  const s = item.State;
  if (
    item.Id !== id ||
    item.Name !== "/" + expectedName ||
    item.RestartCount !== 0 ||
    s?.Status !== "created" ||
    s.Running !== false ||
    s.Paused !== false ||
    s.Restarting !== false ||
    s.OOMKilled !== false ||
    s.Dead !== false ||
    s.Pid !== 0 ||
    s.ExitCode !== 0 ||
    s.Error !== "" ||
    s.StartedAt !== zeroTime ||
    s.FinishedAt !== zeroTime
  )
    fail("完整身份或从未启动状态");
  const d = item.ImageManifestDescriptor;
  if (
    item.Image !== expectedImage ||
    d?.digest !== expectedImage ||
    d.mediaType !== expectedMediaType ||
    d.size !== expectedSize ||
    (d.platform != null &&
      (d.platform.os !== "linux" ||
        d.platform.architecture !== "amd64" ||
        Boolean(d.platform.variant))) ||
    Object.hasOwn(d, "urls") ||
    Object.hasOwn(d, "data")
  )
    fail("实际平台镜像描述符");
  const c = item.Config;
  if (
    c?.User !== "999:999" ||
    c.Image !== expectedImage ||
    item.Path !== "/capability-selftest" ||
    !isDeepStrictEqual(item.Args, ["--self-test"]) ||
    !isDeepStrictEqual(c.Entrypoint, ["/capability-selftest"]) ||
    !isDeepStrictEqual(c.Cmd, ["--self-test"]) ||
    !isDeepStrictEqual(c.Labels, expectedLabels) ||
    c.OpenStdin !== false ||
    c.StdinOnce !== false ||
    c.AttachStdin !== false ||
    c.Tty !== false ||
    !emptyMap(c.Volumes) ||
    !emptyMap(c.ExposedPorts) ||
    !emptyList(c.OnBuild) ||
    !emptyList(c.Shell) ||
    !(c.WorkingDir === "" || c.WorkingDir === "/") ||
    !isDeepStrictEqual(c.Healthcheck, { Test: ["NONE"] }) ||
    !(
      emptyList(c.Env) ||
      isDeepStrictEqual(c.Env, [
        "PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin",
      ])
    )
  )
    fail("固定入口用户标签或环境");
  const h = item.HostConfig;
  if (
    h?.ReadonlyRootfs !== true ||
    h.Privileged !== false ||
    h.AutoRemove !== false ||
    h.NetworkMode !== "none" ||
    h.PidMode !== "" ||
    h.IpcMode !== "none" ||
    h.CgroupnsMode !== "private" ||
    h.UTSMode !== "" ||
    h.UsernsMode !== "" ||
    h.Init !== false ||
    h.Runtime !== "runc" ||
    !emptyList(h.CapAdd) ||
    !isDeepStrictEqual(h.CapDrop, ["ALL"]) ||
    !isDeepStrictEqual(h.SecurityOpt, ["no-new-privileges=true"]) ||
    !Array.isArray(h.MaskedPaths) ||
    !h.MaskedPaths.includes("/proc/kcore") ||
    !Array.isArray(h.ReadonlyPaths) ||
    !h.ReadonlyPaths.includes("/proc/sys")
  )
    fail("宿主命名空间或安全配置");
  if (
    h.PidsLimit !== 16 ||
    h.Memory !== 67108864 ||
    h.MemorySwap !== 67108864 ||
    h.NanoCpus !== 500000000 ||
    !(h.OomKillDisable === false || h.OomKillDisable === null) ||
    !isDeepStrictEqual(h.RestartPolicy, { Name: "no", MaximumRetryCount: 0 }) ||
    !isDeepStrictEqual(h.LogConfig, {
      Type: "local",
      Config:
        generation !== 1
          ? { "max-size": "1m", "max-file": "1", compress: "false" }
          : { "max-size": "1m", "max-file": "1" },
    })
  )
    fail("固定资源预算或退出策略");
  if (
    !isDeepStrictEqual(h.Tmpfs, { "/tmp": tmpfs }) ||
    !emptyList(h.Binds) ||
    !emptyList(h.Mounts) ||
    !emptyList(h.VolumesFrom) ||
    !emptyList(h.Devices) ||
    !emptyList(h.DeviceRequests) ||
    !emptyList(h.DeviceCgroupRules) ||
    !emptyList(h.GroupAdd) ||
    !emptyList(h.Links) ||
    !emptyList(h.ExtraHosts) ||
    !emptyMap(h.Sysctls) ||
    h.PublishAllPorts !== false ||
    !emptyMap(h.PortBindings) ||
    !emptyList(item.Mounts)
  )
    fail("挂载设备或端口边界");
  const n = item.NetworkSettings;
  if (!n || !emptyMap(n.Ports)) fail("实际网络端口");
  const networks = n.Networks;
  if (!emptyMap(networks)) {
    const endpoint = networks?.none;
    if (
      !endpoint ||
      !isDeepStrictEqual(Object.keys(networks), ["none"]) ||
      [endpoint.IPAddress, endpoint.GlobalIPv6Address, endpoint.Gateway, endpoint.IPv6Gateway].some(
        Boolean,
      ) ||
      !emptyList(endpoint.Aliases) ||
      !emptyList(endpoint.Links)
    )
      fail("实际独立网络端点");
  }
  return sha(raw);
}

/**
 * @typedef {object} StoppedPorts 固定创建及观察端口。
 * @property {() => Record<string, unknown>} plan 同次重新执行原只读计划。
 * @property {(id: string) => Record<string, unknown>} recheck 核验创建后原件及专用名册。
 * @property {() => void} reserve 独占保留单次创建意图。
 * @property {(report: Record<string, unknown>) => void} retain 独占写入成功回执。
 * @property {(args: string[], showOutput: boolean, timeout: number) => {status: number | null, stdout: string, error?: unknown}} run 执行固定 Docker 命令。
 */

/** @param {StoppedPorts} ports 独立创建端口，真实入口仅装配固定本机函数。 */
export function createStopped(ports) {
  const plan = step("同次固定计划复验", () => ports.plan());
  if (
    plan.status !== "GATEWAY_TRUST_NATIVE_CAPABILITY_ISOLATION_PLAN" ||
    plan.planSha256 !== planSha256 ||
    plan.imageId !== imageId ||
    plan.planOnly !== true ||
    plan.executionAuthorized !== false ||
    ![
      "containersCreated",
      "containersStarted",
      "fixedImageVerified",
      "historicalBuildReceiptRestored",
      "sourceAuthenticated",
      "runtimeIsolationVerified",
      "imageSecurityVerified",
      "actualCredentialAccessed",
      "databaseAccessed",
      "databaseAuthenticated",
      "startupAdmitted",
      "productionAdmitted",
    ].every((key) => plan[key] === false) ||
    ![
      "archiveReverified",
      "retainedReceiptReverified",
      "localImageIdentityBound",
      "dedicatedResourcesAbsent",
    ].every((key) => plan[key] === true) ||
    !identityKeys.every((key) => typeof plan[key] === "string" && digest.test(String(plan[key])))
  )
    fail("已验收计划身份或准入边界");
  /** @param {string[]} args 固定参数 @param {string} stage 固定诊断 */
  const call = (args, stage) => {
    const result = step(stage, () => ports.run(args, false, 30000));
    if (
      result.error ||
      result.status !== 0 ||
      typeof result.stdout !== "string" ||
      Buffer.byteLength(result.stdout, "utf8") > 1024 * 1024
    )
      fail(stage);
    return result.stdout;
  };
  // 创建命令至多一次；发生超时或拒绝时保留现场，不声称资源不存在。
  step("独占创建意图留存", () => ports.reserve());
  const id = call(stoppedCreateArgs(), "创建命令结果未知").trim();
  if (!idPattern.test(id)) fail("创建返回完整身份未知");
  const inspect = ["container", "inspect", "--format", "{{json .}}", id];
  const first = call(inspect, "首次停止态观察");
  const inspectSha256 = reviewStopped(first, id);
  const after = step("创建后原件及专用资源复验", () => ports.recheck(id));
  if (!identityKeys.every((key) => after[key] === plan[key])) fail("创建后原件或引擎身份漂移");
  const last = call(inspect, "末次停止态观察");
  reviewStopped(last, id);
  if (first !== last) fail("停止态观察期间漂移");
  const report = Object.freeze({
    status: "GATEWAY_TRUST_NATIVE_CAPABILITY_STOPPED_CREATED",
    imageId,
    planSha256,
    containerId: id,
    inspectSha256,
    stoppedReceiptSha256: sha(
      JSON.stringify({ imageId, planSha256, containerId: id, inspectSha256 }),
    ),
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
  });
  step("独占停止态回执留存", () => ports.retain(report));
  return report;
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  let stage = "固定确认";
  try {
    requireStoppedConfirmation(process.argv.slice(2));
    stage = "加载固定审核端口";
    const { planGatewayTrustCapabilityIsolation, recheckGatewayTrustCapabilityStoppedHost } =
      await import("./gateway-trust-db-native-capability-isolation.mjs");
    const { reviewGatewayTrustCapabilityArchive, reviewGatewayTrustCapabilityMaterials } =
      await import("./gateway-trust-db-native-capability-image.mjs");
    const { fixedDirectory, readBounded } = await import("./gateway-trust-db-native-build-run.mjs");
    const { createLocalDockerRunner } = await import("./docker-opcua-lab.mjs");
    stage = "本机 Docker 连接预检";
    const { run } = createLocalDockerRunner();
    const root = resolve(import.meta.dirname, "..");
    const ports = {
      run,
      fixedDirectory,
      readBounded,
      reviewArchive: reviewGatewayTrustCapabilityArchive,
      reviewMaterials: reviewGatewayTrustCapabilityMaterials,
    };
    stage = "独立停止态创建";
    const parent = fixedDirectory(join(root, ".artifacts"));
    const directory = join(parent, "gateway-trust-native-capability-stopped-review");
    /** @type {ReturnType<typeof lstatSync> | undefined} 单次独占目录身份。 */
    let reserved;
    const report = createStopped({
      run,
      plan: () => planGatewayTrustCapabilityIsolation(root, ports),
      recheck: (id) => recheckGatewayTrustCapabilityStoppedHost(root, ports, id),
      reserve() {
        fixedDirectory(parent);
        mkdirSync(directory);
        fixedDirectory(directory);
        reserved = lstatSync(directory);
        writeFileSync(
          join(directory, "create-intent.json"),
          JSON.stringify({ imageId, planSha256 }) + "\n",
          { flag: "wx" },
        );
      },
      retain(receipt) {
        fixedDirectory(parent);
        fixedDirectory(directory);
        const current = lstatSync(directory);
        if (!reserved || reserved.dev !== current.dev || reserved.ino !== current.ino)
          fail("独占证据目录身份变化");
        const intent = readBounded(join(directory, "create-intent.json"), 1024);
        if (!intent.equals(Buffer.from(JSON.stringify({ imageId, planSha256 }) + "\n")))
          fail("单次创建意图漂移");
        writeFileSync(join(directory, "stopped-receipt.json"), JSON.stringify(receipt) + "\n", {
          flag: "wx",
        });
      },
    });
    process.stdout.write(JSON.stringify(report) + "\n");
  } catch (error) {
    process.stderr.write(
      (error instanceof StoppedError ? error.message : "可信采集原生能力停止态创建失败：" + stage) +
        "；外部诊断已脱敏；若已尝试创建须保留现场，禁止自动重试、删除或启动\n",
    );
    process.exitCode = 1;
  }
}
