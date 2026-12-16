import { createHash } from "node:crypto";
import { lstatSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { isDeepStrictEqual } from "node:util";

export const acceptedV2Binding = Object.freeze({
  imageId: "sha256:aa590d3524bd337ad3bb527ea14df6c34ed565cf320c6929507ccf9d67b39a57",
  planSha256: "sha256:cbcbcc9aa3f4d56aa5b55ce4913633cc49ff5e402417bec54d831515ec514c49",
  containerId: "f161c21c4e2bf23da5fea61a0f63bb64f45b0be6d45baf2ff3a8c20e8ae3e8c7",
  inspectSha256: "sha256:1e038b235a3616517aa48d13cba905ecb465cfdf21c730a49e958f1e194efa55",
});
export const acceptedV2ReceiptSha256 =
  "sha256:8a60770eb457634cc770c7c9543db44a917e221cf8e0920d2fdb7fcf355ec74c";
const confirmation = "--confirm-run-gateway-trust-native-capability-selftest-v2";
const limit = 1024 * 1024;
const binding = acceptedV2Binding;
const runIntent = Object.freeze({ ...binding, stoppedReceiptSha256: acceptedV2ReceiptSha256 });
const intentText = JSON.stringify(runIntent) + "\n";
class V2RuntimeError extends Error {}

/** @param {string} stage 固定拒绝阶段 @returns {never} 拒绝继续。 */
function fail(stage) {
  throw new V2RuntimeError("可信采集原生能力 V2 运行核验失败：" + stage);
}

/** @param {string[]} args 唯一固定运行确认。 */
export function requireV2RuntimeConfirmation(args) {
  if (args.length !== 1 || args[0] !== confirmation) fail("需要唯一固定 V2 自检运行确认参数");
}

/** @param {string} path 必须不存在的固定证据目录。 */
function absent(path) {
  try {
    lstatSync(path);
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") return;
    fail("证据路径观察");
  }
  fail("运行证据目录已存在");
}

/** @param {string} path 固定目录 @param {string[]} expected 精确文件名册 */
function roster(path, expected) {
  const names = readdirSync(path);
  if (names.length !== expected.length || !expected.every((name) => names.includes(name)))
    fail("固定证据名册");
}

/** @param {Record<string, unknown>} value 固定证据内容 */
function matchesBinding(value) {
  return Object.entries(runIntent).every(([key, expected]) => value[key] === expected);
}

/** @typedef {Parameters<typeof import("./gateway-trust-db-native-capability-v2.mjs").runCapabilityV2Candidate>[0]} RuntimePorts 原固定运行端口。 */
/**
 * @typedef {object} AssemblyPorts 固定本机接线及合成文件系统回归端口。
 * @property {RuntimePorts["run"]} run 固定本机命令。
 * @property {RuntimePorts["reviewStopped"]} reviewStopped 复用 V2 停止态审核。
 * @property {(path: string) => string} fixedDirectory 固定目录审核。
 * @property {(path: string, limit: number) => Buffer} readBounded 有界原件读取。
 * @property {() => void} reviewOriginal 原 V1 停止态观察。
 * @property {() => void} reviewRoster V2 固定名册观察。
 * @property {() => Record<string, unknown>} recheckHost 原固定宿主复验。
 * @property {Record<string, unknown>} expectedHost 固定宿主身份。
 * @property {{imageId: string, planSha256: string}} originalBinding 原 V1 创建意图身份。
 * @property {Record<string, unknown>} originalReceipt 原 V1 固定回执。
 * @property {Record<string, unknown>} stoppedReceipt 新 V2 固定回执。
 */

/** @param {string} root 固定仓库根 @param {AssemblyPorts} ports 本机固定端口 @returns {RuntimePorts} 独立运行端口 */
export function assembleV2RuntimePorts(root, ports) {
  if (
    "sha256:" + createHash("sha256").update(JSON.stringify(binding), "utf8").digest("hex") !==
      acceptedV2ReceiptSha256 ||
    !matchesBinding(ports.stoppedReceipt)
  )
    fail("实际新停止态回执绑定");
  const parent = ports.fixedDirectory(join(root, ".artifacts"));
  const previous = ports.fixedDirectory(
    join(parent, "gateway-trust-native-capability-stopped-review"),
  );
  const stopped = ports.fixedDirectory(
    join(parent, "gateway-trust-native-capability-stopped-review-v2"),
  );
  const oldRuntime = join(parent, "gateway-trust-native-capability-runtime-review");
  const directory = join(parent, "gateway-trust-native-capability-runtime-review-v2");
  const identities = [parent, previous, stopped].map((path) => ({
    path,
    identity: lstatSync(path),
  }));
  /** @type {ReturnType<typeof lstatSync> | undefined} 独占运行目录身份。 */
  let reserved;
  let attachText = "";
  let ready = false;
  let started = false;
  let retained = false;
  /** @param {string} path 固定目录 @param {{dev: number, ino: number}} identity 已登记身份 */
  function checkDirectory(path, identity) {
    ports.fixedDirectory(path);
    const current = lstatSync(path);
    if (current.dev !== identity.dev || current.ino !== identity.ino) fail("固定目录身份漂移");
  }
  /** @param {string} path 固定证据目录 @param {{imageId: string, planSha256: string}} accepted 创建意图 @param {Record<string, unknown>} receipt 固定回执 */
  function readPair(path, accepted, receipt) {
    roster(path, ["create-intent.json", "stopped-receipt.json"]);
    const intent = ports.readBounded(join(path, "create-intent.json"), limit);
    const saved = ports.readBounded(join(path, "stopped-receipt.json"), limit);
    const expected =
      JSON.stringify({ imageId: accepted.imageId, planSha256: accepted.planSha256 }) + "\n";
    if (
      !intent.equals(Buffer.from(expected)) ||
      !saved.equals(Buffer.from(JSON.stringify(receipt) + "\n"))
    )
      fail("停止态原件字节漂移");
    return { intent, receipt: saved };
  }
  function readStopped() {
    for (const item of identities) checkDirectory(item.path, item.identity);
    absent(oldRuntime);
    if (!reserved) absent(directory);
    else {
      checkDirectory(directory, reserved);
      roster(
        directory,
        attachText ? ["run-intent.json", "attach-observation.json"] : ["run-intent.json"],
      );
      if (
        !ports
          .readBounded(join(directory, "run-intent.json"), limit)
          .equals(Buffer.from(intentText))
      )
        fail("运行意图漂移");
      if (
        attachText &&
        !ports
          .readBounded(join(directory, "attach-observation.json"), limit)
          .equals(Buffer.from(attachText))
      )
        fail("附着观察漂移");
    }
    readPair(previous, ports.originalBinding, ports.originalReceipt);
    return readPair(stopped, binding, ports.stoppedReceipt);
  }
  function recheck() {
    readStopped();
    ports.reviewOriginal();
    ports.reviewRoster();
    const observed = ports.recheckHost();
    if (!isDeepStrictEqual(observed, ports.expectedHost)) fail("固定宿主身份漂移");
    ports.reviewRoster();
    ports.reviewOriginal();
    readStopped();
    return observed;
  }
  readStopped();
  return {
    readStopped,
    recheck,
    reviewStopped: (raw, id) => ports.reviewStopped(raw, id),
    reserve(value) {
      if (reserved || retained || started || JSON.stringify(value) + "\n" !== intentText)
        fail("独占运行意图不匹配");
      readStopped();
      mkdirSync(directory);
      ports.fixedDirectory(directory);
      reserved = lstatSync(directory);
      writeFileSync(join(directory, "run-intent.json"), intentText, { flag: "wx" });
      recheck();
      ready = true;
    },
    run(args, show, timeout) {
      if (args[1] === "start") {
        if (
          !ready ||
          started ||
          !reserved ||
          attachText ||
          show ||
          timeout !== 10000 ||
          !isDeepStrictEqual(args, ["container", "start", "--attach", binding.containerId])
        )
          fail("唯一固定附着启动边界");
        readStopped();
        started = true;
      } else if (
        show ||
        timeout !== 30000 ||
        ![
          ["container", "inspect", "--format", "{{json .}}", binding.containerId],
          ["container", "logs", binding.containerId],
          ["version", "--format", "{{json .Server}}"],
          [
            "info",
            "--format",
            '{"cgroupVersion":{{json .CgroupVersion}},"oomKillDisableSupported":{{json .OomKillDisable}}}',
          ],
        ].some((allowed) => isDeepStrictEqual(args, allowed))
      )
        fail("固定只读命令边界");
      return ports.run(args, show, timeout);
    },
    observe(value) {
      if (!started || !reserved || attachText || retained || !matchesBinding(value))
        fail("附着观察身份或阶段");
      readStopped();
      const text = JSON.stringify(value) + "\n";
      writeFileSync(join(directory, "attach-observation.json"), text, { flag: "wx" });
      attachText = text;
    },
    retain(value) {
      if (!started || !reserved || !attachText || retained || !matchesBinding(value))
        fail("运行回执身份或阶段");
      readStopped();
      writeFileSync(join(directory, "runtime-receipt.json"), JSON.stringify(value) + "\n", {
        flag: "wx",
      });
      retained = true;
    },
  };
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  let stage = "固定确认";
  try {
    requireV2RuntimeConfirmation(process.argv.slice(2));
    stage = "加载固定端口";
    const {
      acceptedCapabilityStoppedBinding: original,
      acceptedCapabilityHostIdentity: host,
      capabilityStoppedReceipt,
      RuntimeError,
    } = await import("./gateway-trust-db-native-capability-runtime.mjs");
    const { reviewV2Roster, runCapabilityV2Candidate, V2Error } =
      await import("./gateway-trust-db-native-capability-v2.mjs");
    const { reviewStopped, reviewStoppedV2 } =
      await import("./gateway-trust-db-native-capability-stopped.mjs");
    const { recheckGatewayTrustCapabilityStoppedHost } =
      await import("./gateway-trust-db-native-capability-isolation.mjs");
    const { reviewGatewayTrustCapabilityArchive, reviewGatewayTrustCapabilityMaterials } =
      await import("./gateway-trust-db-native-capability-image.mjs");
    const { fixedDirectory, readBounded } = await import("./gateway-trust-db-native-build-run.mjs");
    const { createLocalDockerRunner } = await import("./docker-opcua-lab.mjs");
    stage = "本机连接及证据目录";
    const root = resolve(import.meta.dirname, "..");
    const { run } = createLocalDockerRunner();
    const ports = assembleV2RuntimePorts(root, {
      run,
      fixedDirectory,
      readBounded,
      originalBinding: original,
      originalReceipt: capabilityStoppedReceipt(original),
      stoppedReceipt: capabilityStoppedReceipt(binding, true),
      expectedHost: host,
      reviewStopped: reviewStoppedV2,
      reviewOriginal() {
        const r = run(
          ["container", "inspect", "--format", "{{json .}}", original.containerId],
          false,
          30000,
        );
        if (
          r.error ||
          r.status !== 0 ||
          r.stderr !== "" ||
          typeof r.stdout !== "string" ||
          Buffer.byteLength(r.stdout) > limit ||
          reviewStopped(r.stdout, original.containerId) !== original.inspectSha256
        )
          fail("V1 固定停止态观察");
      },
      reviewRoster: () => reviewV2Roster(run, binding.containerId),
      recheckHost: () =>
        recheckGatewayTrustCapabilityStoppedHost(
          root,
          {
            run(args, show, timeout) {
              if (show || timeout !== 30000) fail("原宿主只读命令边界");
              const r = run(args, false, timeout);
              if (
                r.error ||
                r.status !== 0 ||
                r.stderr !== "" ||
                typeof r.stdout !== "string" ||
                Buffer.byteLength(r.stdout) > limit
              )
                fail("原宿主只读观察");
              return r;
            },
            fixedDirectory,
            readBounded,
            reviewArchive: reviewGatewayTrustCapabilityArchive,
            reviewMaterials: reviewGatewayTrustCapabilityMaterials,
          },
          original.containerId,
        ),
    });
    stage = "固定 V2 自检编排";
    try {
      const report = runCapabilityV2Candidate(ports, binding);
      process.stdout.write(JSON.stringify(report) + "\n");
    } catch (error) {
      if (error instanceof RuntimeError || error instanceof V2Error)
        throw new V2RuntimeError(error.message);
      throw error;
    }
  } catch (error) {
    process.stderr.write(
      (error instanceof V2RuntimeError
        ? error.message
        : "可信采集原生能力 V2 运行核验失败：" + stage) +
        "；外部诊断已脱敏；保留现场，禁止重试、删除或直接启动\n",
    );
    process.exitCode = 1;
  }
}
