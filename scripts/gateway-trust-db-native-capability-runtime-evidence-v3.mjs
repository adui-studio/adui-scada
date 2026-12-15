import { createHash } from "node:crypto";
import { lstatSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { isDeepStrictEqual } from "node:util";

export const limit = 1024 * 1024;
export const deadline = 10000;
/** @typedef {{imageId: string, planSha256: string, containerId: string, inspectSha256: string}} StoppedBinding 固定停止态绑定。 */
/** @type {Readonly<StoppedBinding>} 维护者实际停止态四元绑定。 */
export const acceptedV3Binding = Object.freeze({
  imageId: "sha256:f12ceb8bc1226fce0d352c5ab08e2214bfb8f77e525923649be2d0ed432bc331",
  planSha256: "sha256:5443e20a2347f145cf9e1db96faca74b9c32ae61e0048eb005300d040494de9f",
  containerId: "709daeed641aa768a91bb7543f6311d7f54f9dcf921ebd24e4692625e3b8c9d6",
  inspectSha256: "sha256:93a226d27d9e0a600597bc773a36ba41630a5c897a8b1d7bdcaaa6afd86a21ed",
});
const bindingSha = "sha256:5697f64209fb807f028ac2249712cc457c8aeaaf77a27e2a6202dfa4c613121b";
const receiptSha = "sha256:6f84b162e4f189be73d7070a4573626cdd504bab63fce705512136785e21fb00";
const intentSha = "sha256:eceae6b28d0144f2e56bda5b1a17207ae31a55199a4ccb5d72af8377e9e4e255";
export const v3SuccessFrame =
  JSON.stringify({
    status: "GATEWAY_TRUST_NATIVE_CAPABILITY_SELF_TEST_V3",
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
export const frameSha = "sha256:46aed227de13d93f2d909423a197d22b7c6edf8e19761523c43b9d51f869b117";
export class V3RuntimeError extends Error {}

/** @param {string} stage 固定拒绝阶段 @returns {never} 拒绝继续。 */
export function fail(stage) {
  throw new V3RuntimeError("可信采集原生能力 V3 运行核验失败：" + stage);
}

/** @param {string | Buffer} value 原始字节或文本 */
export function sha(value) {
  return "sha256:" + createHash("sha256").update(value).digest("hex");
}

/** @param {typeof acceptedV3Binding} binding 停止态四元绑定 */
export function capabilityStoppedReceiptV3(binding) {
  return {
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
  };
}

/** @param {typeof acceptedV3Binding} binding 停止态四元绑定 */
export function creationIntent(binding) {
  return JSON.stringify({ imageId: binding.imageId, planSha256: binding.planSha256 }) + "\n";
}

/** @param {typeof acceptedV3Binding} binding 停止态四元绑定 */
export function runIntent(binding) {
  return { ...binding, stoppedReceiptSha256: sha(JSON.stringify(binding)) };
}

/** @param {Buffer} intent 原创建意图 @param {Buffer} receipt 原停止态回执 */
export function verifyAcceptedV3StoppedFiles(intent, receipt) {
  const expected = capabilityStoppedReceiptV3(acceptedV3Binding);
  if (
    expected.stoppedReceiptSha256 !== bindingSha ||
    sha(intent) !== intentSha ||
    sha(receipt) !== receiptSha ||
    !intent.equals(Buffer.from(creationIntent(acceptedV3Binding))) ||
    !receipt.equals(Buffer.from(JSON.stringify(expected) + "\n")) ||
    sha(v3SuccessFrame) !== frameSha
  )
    fail("已验收停止态原件或固定协议漂移");
}

/** @param {string} path 固定后续目录必须不存在 */
function absent(path) {
  try {
    lstatSync(path);
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") return;
    fail("运行证据路径观察");
  }
  fail("运行证据目录已存在");
}

/** @param {string} path 固定文件或目录 @param {boolean} directory 是否为目录 */
function identity(path, directory) {
  const s = lstatSync(path);
  if (!s || (directory ? !s.isDirectory() : !s.isFile() || s.nlink !== 1)) fail("证据身份或硬链接");
  return JSON.stringify(directory ? [s.dev, s.ino] : [s.dev, s.ino, s.size, s.mtimeMs, s.ctimeMs]);
}

/** @typedef {{fixedDirectory: (path: string) => string, readBounded: (path: string, limit: number) => Buffer}} FilePorts 固定文件端口。 */
/** @type {WeakMap<object, {root: string, verify: () => {intent: Buffer, receipt: Buffer}}>} 仅当前模块登记的证据对象。 */
const issuedEvidence = new WeakMap();

/** @param {string} root 固定仓库根目录 @param {unknown} candidate 当前运行证据对象 */
export function verifyV3RuntimeEvidence(root, candidate) {
  if (!candidate || typeof candidate !== "object") fail("缺少真实 V3 运行证据对象");
  const record = issuedEvidence.get(candidate);
  if (!record || record.root !== root) fail("V3 运行证据对象或根目录身份");
  return record.verify();
}

/** @param {string} root 仓库根目录 @param {FilePorts} ports 固定文件端口 */
export function createV3RuntimeEvidence(root, ports) {
  const parent = ports.fixedDirectory(join(root, ".artifacts"));
  const stoppedDir = ports.fixedDirectory(
    join(parent, "gateway-trust-native-capability-stopped-review-v3"),
  );
  const directory = join(parent, "gateway-trust-native-capability-runtime-review-v3");
  const parentKey = identity(parent, true);
  const stoppedKey = identity(stoppedDir, true);
  const intentPath = join(stoppedDir, "create-intent.json");
  const receiptPath = join(stoppedDir, "stopped-receipt.json");
  const intentKey = identity(intentPath, false);
  const receiptKey = identity(receiptPath, false);
  /** @type {string | undefined} 本次独占运行目录身份。 */
  let reserved;
  /** @type {Map<string, {key: string, raw: string}>} 已登记运行原件。 */
  const files = new Map();
  /** @param {string} path 固定目录 @param {string} key 原身份 @param {string[]} [names] 固定名册 */
  function checkDirectory(path, key, names) {
    if (identity(ports.fixedDirectory(path), true) !== key) fail("证据目录身份漂移");
    if (names) {
      const actual = readdirSync(path);
      if (actual.length !== names.length || !names.every((name) => actual.includes(name)))
        fail("证据目录名册漂移");
    }
  }
  /** @param {string} path 固定文件 @param {string} key 原身份 */
  function read(path, key) {
    if (identity(path, false) !== key) fail("证据文件身份漂移");
    const bytes = ports.readBounded(path, limit);
    if (identity(path, false) !== key) fail("证据文件身份漂移");
    return bytes;
  }
  function verify() {
    checkDirectory(parent, parentKey);
    checkDirectory(stoppedDir, stoppedKey, ["create-intent.json", "stopped-receipt.json"]);
    const intent = read(intentPath, intentKey);
    const receipt = read(receiptPath, receiptKey);
    verifyAcceptedV3StoppedFiles(intent, receipt);
    if (!reserved) absent(directory);
    else {
      checkDirectory(directory, reserved, [...files.keys()]);
      for (const [name, saved] of files) {
        if (!read(join(directory, name), saved.key).equals(Buffer.from(saved.raw)))
          fail("运行原件字节漂移");
      }
      checkDirectory(directory, reserved, [...files.keys()]);
    }
    checkDirectory(stoppedDir, stoppedKey, ["create-intent.json", "stopped-receipt.json"]);
    checkDirectory(parent, parentKey);
    return { intent, receipt };
  }
  /** @param {string} name 固定文件名 @param {Record<string, unknown>} value 固定记录 */
  function write(name, value) {
    verify();
    const raw = JSON.stringify(value) + "\n";
    const path = join(directory, name);
    writeFileSync(path, raw, { flag: "wx", mode: 0o600 });
    files.set(name, { key: identity(path, false), raw });
    verify();
  }
  const fixedIntent = runIntent(acceptedV3Binding);
  /** @param {Record<string, unknown>} value 固定运行记录 */
  function matches(value) {
    return Object.entries(fixedIntent).every(([key, expected]) => value[key] === expected);
  }
  /** @param {Record<string, unknown>} value 受控记录 @param {string[]} extra 固定附加字段 */
  function exactKeys(value, extra) {
    const keys = [...Object.keys(fixedIntent), ...extra];
    return (
      Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key))
    );
  }
  verify();
  const evidence = Object.freeze({
    verify,
    reserve(/** @type {Record<string, unknown>} 独占运行意图 */ value) {
      if (reserved || !isDeepStrictEqual(value, fixedIntent)) fail("独占运行意图不匹配或已消费");
      verify();
      mkdirSync(directory, { mode: 0o700 });
      reserved = identity(ports.fixedDirectory(directory), true);
      write("run-intent.json", value);
    },
    observe(/** @type {Record<string, unknown>} 独占附着观察 */ value) {
      if (
        !reserved ||
        files.size !== 1 ||
        !matches(value) ||
        !exactKeys(value, [
          "cliExitCode",
          "cliError",
          "elapsedMs",
          "protocolMatched",
          "stdoutBytes",
          "stdoutSha256",
          "stderrBytes",
          "stderrSha256",
        ])
      )
        fail("附着观察身份或阶段");
      write("attach-observation.json", value);
    },
    retain(/** @type {Record<string, unknown>} 独占运行回执 */ value) {
      const observed = files.get("attach-observation.json");
      if (
        !reserved ||
        files.size !== 2 ||
        !observed ||
        !matches(value) ||
        value.status !== "GATEWAY_TRUST_NATIVE_CAPABILITY_RUNTIME_V3_REVIEWED" ||
        value.attachObservationSha256 !== sha(observed.raw) ||
        !exactKeys(value, [
          "status",
          "startedAt",
          "finishedAt",
          "durationMs",
          "elapsedMs",
          "stdoutSha256",
          "attachObservationSha256",
          "exitedInspectSha256",
          "containersStarted",
          "syntheticKernelCapabilitiesVerified",
          "exitVerified",
          "resourcesRetained",
          "runtimeIsolationVerified",
          "executionAuthorized",
          "fixedImageVerified",
          "sourceAuthenticated",
          "imageSecurityVerified",
          "actualCredentialAccessed",
          "databaseAccessed",
          "databaseAuthenticated",
          "databaseBackendsReclaimed",
          "startupAdmitted",
          "productionAdmitted",
        ]) ||
        value.stdoutSha256 !== frameSha ||
        typeof value.exitedInspectSha256 !== "string" ||
        !/^sha256:[0-9a-f]{64}$/u.test(value.exitedInspectSha256)
      )
        fail("运行回执身份或阶段");
      const attach = JSON.parse(observed.raw);
      if (
        attach.cliExitCode !== 0 ||
        attach.cliError !== false ||
        attach.protocolMatched !== true ||
        attach.stdoutSha256 !== frameSha ||
        attach.stdoutBytes !== Buffer.byteLength(v3SuccessFrame) ||
        attach.stderrBytes !== 0 ||
        attach.stderrSha256 !== sha("") ||
        value.elapsedMs !== attach.elapsedMs ||
        !Number.isSafeInteger(attach.elapsedMs) ||
        attach.elapsedMs < 0 ||
        attach.elapsedMs > deadline ||
        value.containersStarted !== true ||
        value.syntheticKernelCapabilitiesVerified !== true ||
        value.exitVerified !== true ||
        value.resourcesRetained !== true ||
        [
          "runtimeIsolationVerified",
          "executionAuthorized",
          "fixedImageVerified",
          "sourceAuthenticated",
          "imageSecurityVerified",
          "actualCredentialAccessed",
          "databaseAccessed",
          "databaseAuthenticated",
          "databaseBackendsReclaimed",
          "startupAdmitted",
          "productionAdmitted",
        ].some((key) => value[key] !== false)
      )
        fail("运行回执成功或准入边界");
      write("runtime-receipt.json", value);
    },
  });
  issuedEvidence.set(evidence, { root, verify });
  return evidence;
}
