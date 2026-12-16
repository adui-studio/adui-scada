import { createHash } from "node:crypto";
import {
  closeSync,
  constants,
  fstatSync,
  lstatSync,
  mkdtempSync,
  openSync,
  readdirSync,
  readSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import {
  nativeToolBootstrapArchives,
  prepareGatewayTrustNativeToolBuildContext,
  reviewNativeToolArchive,
} from "./gateway-trust-db-native-build.mjs";
import { reviewGatewayTrustNativeToolBuildReceipt } from "./gateway-trust-db-native-tool.mjs";

const confirmation = "--confirm-build-gateway-trust-native-tool";
const digestPattern = /^sha256:[0-9a-f]{64}$/u;
const metadataLimit = 2 * 1024 * 1024;
const archiveLimit = 128 * 1024 * 1024;
const blockedEnvironment = new Set([
  "BUILDX_BUILDER",
  "BUILDX_CONFIG",
  "BUILDKIT_HOST",
  "DOCKER_BUILDKIT",
  "BUILDX_METADATA_PROVENANCE",
  "BUILDX_NO_DEFAULT_ATTESTATIONS",
  "BUILDX_GIT_INFO",
]);

class NativeToolBuildError extends Error {}

function fail(reason) {
  throw new NativeToolBuildError("可信采集原生工具构建失败：" + reason);
}

/** 真实入口只接受固定确认；拒绝环境改变构建器及证据配置。 */
export function requireNativeToolBuildConfirmation(args, env) {
  if (args.length !== 1 || args[0] !== confirmation) fail("需要唯一固定确认参数");
  for (const [key, value] of Object.entries(env)) {
    if (value && blockedEnvironment.has(key.toUpperCase())) fail("拒绝外部构建器或证据覆盖");
  }
}

export function fixedDirectory(path) {
  if (!lstatSync(path).isDirectory() || relative(path, realpathSync(path)) !== "")
    fail("固定目录身份");
  return path;
}

function sameFile(left, right) {
  return (
    right.isFile() &&
    right.nlink === 1 &&
    left.dev === right.dev &&
    left.ino === right.ino &&
    left.size === right.size &&
    left.mtimeMs === right.mtimeMs &&
    left.ctimeMs === right.ctimeMs
  );
}

/** 仅读取固定、普通、有界文件；不回显外部文件名或正文。 */
export function readBounded(path, limit) {
  const before = lstatSync(path);
  if (
    !before.isFile() ||
    before.nlink !== 1 ||
    before.size <= 0 ||
    before.size > limit ||
    relative(path, realpathSync(path)) !== ""
  )
    fail("固定文件身份或长度");
  const flags =
    process.platform === "win32"
      ? constants.O_RDONLY
      : constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK;
  const fd = openSync(path, flags);
  let bytes;
  let failed = false;
  try {
    if (!sameFile(before, fstatSync(fd))) fail("固定文件身份变化");
    bytes = Buffer.alloc(before.size);
    let offset = 0;
    while (offset < bytes.length) {
      const count = readSync(fd, bytes, offset, bytes.length - offset, offset);
      if (count === 0) fail("固定文件读取不完整");
      offset += count;
    }
    if (
      !sameFile(before, fstatSync(fd)) ||
      !sameFile(before, lstatSync(path)) ||
      relative(path, realpathSync(path)) !== ""
    )
      fail("固定文件身份变化");
  } catch {
    failed = true;
  }
  try {
    closeSync(fd);
  } catch {
    fail(failed ? "固定文件读取与关闭均失败" : "固定文件关闭失败");
  }
  if (failed || bytes === undefined) fail("固定文件读取失败");
  return bytes;
}

/** 仅从固定忽略目录读取两份完整性已锁定的归档；不下载或修改归档。 */
export function readNativeToolBuildArchives(root) {
  const directory = fixedDirectory(
    join(fixedDirectory(join(realpathSync(root), ".artifacts")), "gateway-trust-native-tool"),
  );
  const bootstrap = fixedDirectory(join(directory, "bootstrap"));
  const names = readdirSync(bootstrap);
  if (
    names.length !== nativeToolBootstrapArchives.length ||
    !nativeToolBootstrapArchives.every(({ path }) => names.includes(path))
  )
    fail("固定归档名册");
  const archives = new Map(
    nativeToolBootstrapArchives.map((expected) => {
      const bytes = readBounded(join(bootstrap, expected.path), archiveLimit);
      reviewNativeToolArchive(bytes, expected);
      return [expected.path, bytes];
    }),
  );
  fixedDirectory(bootstrap);
  return { directory, archives };
}

function checked(run, args, reason, timeout) {
  const result = run(args, false, timeout);
  if (result.error || result.status !== 0 || typeof result.stdout !== "string") fail(reason);
  return result.stdout;
}

/** 固定默认内置 Docker builder，不允许远程或容器化 builder。 */
export function requireBuiltinBuilder(run) {
  const raw = checked(run, ["buildx", "inspect", "default"], "默认构建器读取", 30000);
  const field = (name) =>
    raw
      .split(/\r?\n/u)
      .filter((line) => line.startsWith(name + ":"))
      .map((line) => line.slice(name.length + 1).trim());
  const names = field("Name");
  const endpoints = field("Endpoint");
  if (
    names.length !== 2 ||
    names[0] !== "default" ||
    names[1] !== "default" ||
    field("Driver").join("") !== "docker" ||
    field("Driver").length !== 1 ||
    endpoints.length !== 1 ||
    ![
      "default",
      "npipe:////./pipe/docker_engine",
      "npipe:////./pipe/dockerDesktopLinuxEngine",
    ].includes(endpoints[0]) ||
    field("Status").length !== 1 ||
    field("Status")[0] !== "running" ||
    field("Error").length !== 0 ||
    field("Driver Options").length !== 0
  )
    fail("默认内置构建器身份");
}

/** 内部固定编排；替身只用于本地测试，真实入口不接受外部命令或准备器。 */
export function buildGatewayTrustNativeTool(
  root,
  run,
  inputs,
  prepare = prepareGatewayTrustNativeToolBuildContext,
) {
  let context;
  let scratch;
  let evidence;
  let report;
  let stage = "默认构建器审核";
  const failures = [];
  try {
    requireBuiltinBuilder(run);
    stage = "固定上下文准备";
    const prepared = prepare(root, inputs.archives);
    context = prepared.context;
    stage = "临时报告目录";
    scratch = mkdtempSync(join(tmpdir(), "adui-native-build-report-"));
    const metadataPath = join(scratch, "metadata.json");
    const iidPath = join(scratch, "iid.txt");
    stage = "固定镜像构建";
    const proxyArgs = ["HTTP_PROXY", "HTTPS_PROXY", "FTP_PROXY", "ALL_PROXY", "NO_PROXY"].flatMap(
      (key) => ["--build-arg", key + "=", "--build-arg", key.toLowerCase() + "="],
    );
    checked(
      run,
      [
        "build",
        "--builder",
        "default",
        "--platform",
        "linux/amd64",
        "--network",
        "default",
        "--pull=false",
        "--load",
        "--metadata-file",
        metadataPath,
        "--iidfile",
        iidPath,
        "--progress=quiet",
        ...proxyArgs,
        context,
      ],
      "固定镜像构建",
      900000,
    );
    stage = "构建报告读取";
    const metadata = readBounded(metadataPath, metadataLimit);
    const iidRaw = readBounded(iidPath, 128);
    const iid = iidRaw.toString("utf8").trim();
    if (!digestPattern.test(iid)) fail("构建镜像标识");
    stage = "本机候选身份核验";
    const inspect = Buffer.from(
      checked(run, ["image", "inspect", "--format", "{{json .}}", iid], "本机候选读取", 30000),
      "utf8",
    );
    const receipt = reviewGatewayTrustNativeToolBuildReceipt(metadata, inspect, iid);
    stage = "独立原始证据保留";
    evidence = mkdtempSync(join(fixedDirectory(inputs.directory), "build-evidence-"));
    const files = {
      "metadata.json": metadata,
      "inspect.json": inspect,
      "iid.txt": iidRaw,
      "input-evidence.json": Buffer.from(
        JSON.stringify({
          report: prepared.report,
          recipeSha256: prepared.recipeSha256,
          checkerSha256: prepared.checkerSha256,
        }),
        "utf8",
      ),
    };
    for (const [name, bytes] of Object.entries(files)) {
      writeFileSync(join(evidence, name), bytes, { flag: "wx", mode: 0o600 });
    }
    report = {
      ...receipt,
      evidenceDirectory: relative(root, evidence).replaceAll("\\", "/"),
      evidenceFiles: Object.freeze(
        Object.entries(files).map(([name, bytes]) =>
          Object.freeze({
            name,
            size: bytes.length,
            sha256: createHash("sha256").update(bytes).digest("hex"),
          }),
        ),
      ),
    };
  } catch (error) {
    failures.push(
      error instanceof NativeToolBuildError ? error.message : "可信采集原生工具构建失败：" + stage,
    );
  }
  for (const path of [context, scratch]) {
    if (path === undefined) continue;
    try {
      rmSync(path, { recursive: true, force: true });
    } catch {
      failures.push("可信采集原生工具构建失败：临时材料回收");
    }
  }
  if (failures.length > 0) {
    if (evidence !== undefined) {
      try {
        rmSync(evidence, { recursive: true, force: true });
      } catch {
        failures.push("可信采集原生工具构建失败：不完整证据回收");
      }
    }
    throw new NativeToolBuildError(failures.join("；"));
  }
  return Object.freeze({
    ...report,
    status: "GATEWAY_TRUST_NATIVE_TOOL_BUILD_RECEIPT_RECORDED",
    contextReclaimed: true,
    candidateImageRetained: true,
    containersCreated: false,
  });
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    requireNativeToolBuildConfirmation(process.argv.slice(2), process.env);
    const { createLocalDockerRunner } = await import("./docker-opcua-lab.mjs");
    const { run } = createLocalDockerRunner();
    const root = resolve(import.meta.dirname, "..");
    process.stdout.write(
      JSON.stringify(buildGatewayTrustNativeTool(root, run, readNativeToolBuildArchives(root))) +
        "\n",
    );
  } catch (error) {
    process.stderr.write(
      (error instanceof NativeToolBuildError
        ? error.message
        : "可信采集原生工具构建未完成，外部异常已脱敏") + "\n",
    );
    process.exitCode = 1;
  }
}
