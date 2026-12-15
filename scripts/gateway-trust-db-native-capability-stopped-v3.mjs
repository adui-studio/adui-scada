import { createHash } from "node:crypto";
import { lstatSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import {
  loadV3PlanPorts,
  planCapabilityV3,
  recheckCapabilityV3,
} from "./gateway-trust-db-native-capability-plan-v3.mjs";
import {
  reviewStoppedV3,
  stoppedCreateArgsV3,
} from "./gateway-trust-db-native-capability-stopped.mjs";

const confirmation = "--confirm-create-stopped-gateway-trust-native-capability-v3";
const limit = 1024 * 1024;
const imageId = "sha256:f12ceb8bc1226fce0d352c5ab08e2214bfb8f77e525923649be2d0ed432bc331";
const planSha256 = "sha256:5443e20a2347f145cf9e1db96faca74b9c32ae61e0048eb005300d040494de9f";
// 维护者提供的实际计划紧凑 JSON 加 LF 的复算摘要，不是外部授权文件。
const planReceiptSha256 = "sha256:1412c59415e4145ea493df9b9955a18e6123c04829e52c93127ae29343d5ebdb";
const priorIds = new Set([
  "b00efba55aad60ac8c16d49c52683696ac3c77d88e6656676748914fac48a5ef",
  "f161c21c4e2bf23da5fea61a0f63bb64f45b0be6d45baf2ff3a8c20e8ae3e8c7",
]);
const intentText = JSON.stringify({ imageId, planSha256 }) + "\n";

class V3StoppedError extends Error {}

/** @param {string} stage 固定拒绝阶段 @returns {never} 不继续。 */
function fail(stage) {
  throw new V3StoppedError("可信采集原生能力 V3 停止态创建失败：" + stage);
}

/** @template T @param {string} stage 固定阶段 @param {() => T} action 当前操作 @returns {T} 结果 */
function step(stage, action) {
  try {
    return action();
  } catch (error) {
    if (error instanceof V3StoppedError) throw error;
    fail(stage);
  }
}

/** @param {string} text 固定序列化文本 */
function sha(text) {
  return "sha256:" + createHash("sha256").update(text).digest("hex");
}

/** @param {string[]} args 仅允许独立停止态创建确认。 */
export function requireV3StoppedConfirmation(args) {
  if (args.length !== 1 || args[0] !== confirmation) fail("需要唯一固定 V3 停止态创建确认参数");
}

/** @param {Record<string, unknown>} plan 同次完整只读计划，不能只核对自报摘要。 */
export function verifyAcceptedV3Plan(plan) {
  if (plan.planSha256 !== planSha256 || sha(JSON.stringify(plan) + "\n") !== planReceiptSha256)
    fail("已验收 V3 完整计划漂移");
}

/** @param {Record<string, unknown>} binding 同次原件、历史、宿主和契约绑定 */
function verifyBinding(binding) {
  if (sha(JSON.stringify(binding)) !== planSha256) fail("V3 固定计划绑定漂移");
}

/** @typedef {Parameters<typeof recheckCapabilityV3>[1]["run"]} DockerRun 固定本机命令端口。 */
/**
 * @typedef {object} V3StoppedPorts 独立停止态创建端口。
 * @property {DockerRun} run 固定命令。
 * @property {() => Record<string, unknown>} plan 同次完整只读计划。
 * @property {(id: string) => Record<string, unknown>} recheck 阶段化原件及宿主绑定。
 * @property {() => void} reserve 独占保留意图。
 * @property {(report: Record<string, unknown>) => void} retain 独占保留回执。
 */

/** @param {DockerRun} run 固定命令端口 @param {string[]} args 固定参数 @param {string} stage 固定阶段 */
function query(run, args, stage) {
  const r = step(stage, () => run(args, false, 30000));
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

/** @param {V3StoppedPorts} ports 固定创建端口，仅允许单次创建，不尝试启动或清理。 */
export function createCapabilityStoppedV3(ports) {
  const plan = step("同次 V3 完整计划复验", () => ports.plan());
  verifyAcceptedV3Plan(plan);
  step("独占 V3 创建意图留存", () => ports.reserve());
  verifyBinding(step("创建前 V3 原件及宿主复验", () => ports.recheck("")));
  const id = query(ports.run, stoppedCreateArgsV3(), "V3 创建命令结果未知").trim();
  if (!/^[0-9a-f]{64}$/u.test(id) || priorIds.has(id)) fail("V3 创建返回完整新身份未知");
  const inspect = ["container", "inspect", "--format", "{{json .}}", id];
  const first = query(ports.run, inspect, "V3 首次停止态观察");
  const inspectSha256 = step("V3 固定停止态审核", () => reviewStoppedV3(first, id));
  if (query(ports.run, ["container", "logs", id], "V3 停止态日志可读性") !== "")
    fail("V3 停止态日志非空");
  verifyBinding(step("创建后 V3 原件及宿主复验", () => ports.recheck(id)));
  const last = query(ports.run, inspect, "V3 末次停止态观察");
  if (last !== first) fail("V3 停止态观察期间漂移");
  const binding = { imageId, planSha256, containerId: id, inspectSha256 };
  const report = Object.freeze({
    status: "GATEWAY_TRUST_NATIVE_CAPABILITY_STOPPED_V3_CREATED",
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
    logReadabilityVerified: true,
  });
  step("独占 V3 停止态回执留存", () => ports.retain(report));
  return report;
}

/** @param {string} path 固定后续目录必须不存在。 */
function absent(path) {
  try {
    lstatSync(path);
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") return;
    fail("V3 证据路径观察");
  }
  fail("V3 证据目录已存在");
}

/** @param {ReturnType<typeof lstatSync>} a 原目录身份 @param {ReturnType<typeof lstatSync>} b 当前目录身份 */
function sameDirectory(a, b) {
  return (
    a !== undefined && b !== undefined && b.isDirectory() && a.dev === b.dev && a.ino === b.ino
  );
}

/**
 * @param {string} root 固定仓库根目录
 * @param {Pick<Parameters<typeof recheckCapabilityV3>[1], "fixedDirectory" | "readBounded">} ports 固定文件读取端口
 */
export function createV3StoppedEvidence(root, ports) {
  const parent = ports.fixedDirectory(join(root, ".artifacts"));
  const parentIdentity = lstatSync(parent);
  const directory = join(parent, "gateway-trust-native-capability-stopped-review-v3");
  const runtime = join(parent, "gateway-trust-native-capability-runtime-review-v3");
  const intent = join(directory, "create-intent.json");
  const receipt = join(directory, "stopped-receipt.json");
  /** @type {ReturnType<typeof lstatSync> | undefined} 本次独占目录身份。 */
  let reserved;
  /** @type {ReturnType<typeof lstatSync> | undefined} 本次创建意图身份。 */
  let intentIdentity;

  function verifyParent() {
    if (!sameDirectory(parentIdentity, lstatSync(ports.fixedDirectory(parent))))
      fail("V3 证据父目录身份漂移");
    absent(runtime);
  }

  /** @param {string[]} expected 固定名册 */
  function verifyFiles(expected) {
    verifyParent();
    if (!reserved || !sameDirectory(reserved, lstatSync(ports.fixedDirectory(directory))))
      fail("V3 独占证据目录身份漂移");
    const names = readdirSync(directory);
    if (names.length !== expected.length || !expected.every((name) => names.includes(name)))
      fail("V3 独占证据名册漂移");
    const current = lstatSync(intent);
    if (
      !intentIdentity ||
      !current.isFile() ||
      current.nlink !== 1 ||
      current.dev !== intentIdentity.dev ||
      current.ino !== intentIdentity.ino ||
      current.size !== intentIdentity.size ||
      current.mtimeMs !== intentIdentity.mtimeMs ||
      current.ctimeMs !== intentIdentity.ctimeMs ||
      !ports.readBounded(intent, limit).equals(Buffer.from(intentText))
    )
      fail("V3 创建意图漂移");
    if (!sameDirectory(reserved, lstatSync(ports.fixedDirectory(directory))))
      fail("V3 独占证据目录身份漂移");
  }

  function verify() {
    verifyFiles(["create-intent.json"]);
  }

  return {
    reserve() {
      verifyParent();
      if (reserved) fail("V3 创建意图已消费");
      absent(directory);
      mkdirSync(directory, { mode: 0o700 });
      reserved = lstatSync(ports.fixedDirectory(directory));
      writeFileSync(intent, intentText, { flag: "wx", mode: 0o600 });
      intentIdentity = lstatSync(intent);
      verify();
    },
    verify,
    /** @param {Record<string, unknown>} report 成功停止态回执 */
    retain(report) {
      verify();
      const raw = JSON.stringify(report) + "\n";
      writeFileSync(receipt, raw, { flag: "wx", mode: 0o600 });
      verifyFiles(["create-intent.json", "stopped-receipt.json"]);
      if (!ports.readBounded(receipt, limit).equals(Buffer.from(raw))) fail("V3 停止态回执漂移");
    },
  };
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  let stage = "固定确认";
  try {
    requireV3StoppedConfirmation(process.argv.slice(2));
    stage = "加载固定本机端口";
    const root = resolve(import.meta.dirname, "..");
    const ports = await loadV3PlanPorts(root);
    const evidence = createV3StoppedEvidence(root, ports);
    stage = "V3 固定停止态编排";
    const report = createCapabilityStoppedV3({
      run: ports.run,
      plan: () => planCapabilityV3(root, ports),
      recheck: (id) => recheckCapabilityV3(root, ports, id, () => evidence.verify()),
      reserve: () => evidence.reserve(),
      retain: (receipt) => evidence.retain(receipt),
    });
    process.stdout.write(JSON.stringify(report) + "\n");
  } catch (error) {
    process.stderr.write(
      (error instanceof V3StoppedError
        ? error.message
        : "可信采集原生能力 V3 停止态创建失败：" + stage) +
        "；外部诊断已脱敏；保留现场，禁止重试、删除或启动\n",
    );
    process.exitCode = 1;
  }
}
