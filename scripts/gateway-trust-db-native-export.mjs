import { createHash } from "node:crypto";
import {
  closeSync,
  existsSync,
  mkdtempSync,
  openSync,
  realpathSync,
  rmSync,
  writeSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { isDeepStrictEqual } from "node:util";

const inspectLimit = 2 * 1024 * 1024;
const archiveLimit = 512 * 1024 * 1024;
const diagnosticLimit = 1024 * 1024;
const terminationGraceMs = 5000;
const digestPattern = /^sha256:[0-9a-f]{64}$/u;

class NativeToolExportError extends Error {}

/**
 * @param {string} reason 固定脱敏失败阶段
 * @returns {never} 固定拒绝，不返回
 */
function fail(reason) {
  throw new NativeToolExportError(reason);
}

/** @param {string[]} args 独立显式确认参数 */
export function requireNativeToolExportConfirmation(args) {
  if (args.length !== 1 || args[0] !== "--confirm-review-gateway-trust-native-tool-export") {
    fail("需要唯一固定确认参数");
  }
}

/**
 * 仅消费二进制管道，不输出子进程正文；失败先终止并等待关闭，超出宽限仍失败。
 * @param {import("node:child_process").ChildProcessWithoutNullStreams} child 固定命名管道上的进程
 * @param {number} limit 标准输出字节上限
 * @param {number} timeoutMs 完整进程截止时间
 * @param {(chunk: Buffer) => void} consume 同步有界字节接收器
 * @returns {Promise<OutputEvidence>} 原始输出证据
 */
export function collectNativeToolOutput(child, limit, timeoutMs, consume) {
  return new Promise((resolveOutput, rejectOutput) => {
    let size = 0;
    let diagnostics = 0;
    let failure = "";
    let settled = false;
    /** @type {ReturnType<typeof setTimeout> | undefined} 终止确认宽限计时器 */
    let grace;
    const hash = createHash("sha256");
    const deadline = setTimeout(() => stop("子进程超时"), timeoutMs);

    /** @param {string} reason 固定子进程失败类别 */
    function stop(reason) {
      if (settled || failure) return;
      failure = reason;
      clearTimeout(deadline);
      grace = setTimeout(() => {
        settled = true;
        child.stdin.destroy();
        child.stdout.destroy();
        child.stderr.destroy();
        child.unref();
        rejectOutput(new NativeToolExportError(failure + "；子进程关闭未确认"));
      }, terminationGraceMs);
      try {
        child.kill("SIGKILL");
      } catch {
        // 继续等待关闭事件，不能把发送终止失败视为已经关闭。
      }
    }

    child.on("error", () => stop("子进程启动或运行失败"));
    child.stdin.on("error", () => stop("子进程输入管道失败"));
    child.stdout.on("error", () => stop("子进程输出管道失败"));
    child.stderr.on("error", () => stop("子进程诊断管道失败"));
    child.stdout.on("data", (chunk) => {
      if (failure || settled) return;
      if (!Buffer.isBuffer(chunk) || chunk.length > limit - size) {
        stop("子进程输出超限或不是二进制");
        return;
      }
      try {
        consume(chunk);
        hash.update(chunk);
        size += chunk.length;
      } catch {
        stop("子进程输出接收失败");
      }
    });
    child.stderr.on("data", (chunk) => {
      if (failure || settled) return;
      if (!Buffer.isBuffer(chunk) || chunk.length > diagnosticLimit - diagnostics) {
        stop("子进程诊断超限或不是二进制");
        return;
      }
      diagnostics += chunk.length;
    });
    child.once("close", (code, signal) => {
      if (settled) return;
      settled = true;
      clearTimeout(deadline);
      clearTimeout(grace);
      if (failure || code !== 0 || signal !== null || size === 0 || diagnostics !== 0) {
        rejectOutput(new NativeToolExportError(failure || "子进程退出、空输出或额外诊断"));
        return;
      }
      resolveOutput({ size, sha256: hash.digest("hex") });
    });
    child.stdin.end();
  });
}

/** @typedef {{size: number, sha256: string}} OutputEvidence 输出长度与原始字节摘要 */
/** @typedef {{report: object, metadata: Buffer, inspect: Buffer, iid: string}} RetainedEvidence 独立回执复验证据 */
/** @typedef {{imageId: string, archiveDigest: string, archiveBytes: number, layerDigestsVerified: boolean, buildMetadataBound: boolean}} ArchiveEvidence 归档审核身份 */
/** @typedef {{reviewReceipt: (root: string, reportRaw: Buffer) => RetainedEvidence, createRunner: () => {startPiped: (args: string[]) => import("node:child_process").ChildProcessWithoutNullStreams}, readBounded: (path: string, limit: number) => Buffer, reviewArchive: (archive: Buffer, metadata: Buffer, inspect: Buffer) => ArchiveEvidence, reviewRetainedArchive?: (path: string, archive: ArchiveEvidence, recheck: () => void) => void}} ExportPorts 固定生产依赖及测试替身边界 */

/** @param {Buffer} bytes 原始镜像检查输出 */
function inspectValue(bytes) {
  const value = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  if (!value || typeof value !== "object" || Array.isArray(value)) fail("镜像检查格式");
  return value;
}

/** @param {Buffer} bytes 原始证据字节 */
function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

/**
 * 只按完整 ID 导出原始目标，始终保留源回执，不创建或启动容器。
 * @param {string} root 仓库根目录
 * @param {Buffer} originalReport 独立保留的原构建报告
 * @param {ExportPorts} ports 内部固定依赖
 */
export async function runGatewayTrustNativeToolExport(root, originalReport, ports) {
  /** @type {string | undefined} 本轮独占临时目录 */
  let scratch;
  let stage = "原构建回执复验";
  const failures = [];
  /** @type {object | undefined} 全部核验通过才生成的报告 */
  let report;
  try {
    const retained = ports.reviewReceipt(root, originalReport);
    if (!digestPattern.test(retained.iid)) fail("完整镜像标识");
    const originalInspect = inspectValue(retained.inspect);
    if (originalInspect.Id !== retained.iid) fail("原构建镜像标识");
    stage = "固定 Docker 连接预检";
    const runner = ports.createRunner();
    const readInspect = async () => {
      /** @type {Buffer[]} 有界原始检查字节分块 */
      const chunks = [];
      const output = await collectNativeToolOutput(
        runner.startPiped(["image", "inspect", "--format", "{{json .}}", retained.iid]),
        inspectLimit,
        30000,
        (chunk) => chunks.push(chunk),
      );
      const bytes = Buffer.concat(chunks, output.size);
      if (!isDeepStrictEqual(inspectValue(bytes), originalInspect))
        fail("本机镜像检查与原回执漂移");
      return { bytes, sha256: output.sha256 };
    };
    stage = "导出前镜像身份";
    const before = await readInspect();
    stage = "临时归档目录";
    scratch = mkdtempSync(join(realpathSync(tmpdir()), "adui-native-export-"));
    const path = join(scratch, "image.tar");
    stage = "固定镜像二进制导出";
    const fd = openSync(path, "wx", 0o600);
    /** @type {OutputEvidence | undefined} 二进制管道原始输出证据 */
    let streamed;
    let exportFailure = "";
    try {
      streamed = await collectNativeToolOutput(
        runner.startPiped(["image", "save", retained.iid]),
        archiveLimit,
        900000,
        (chunk) => {
          let offset = 0;
          while (offset < chunk.length) {
            const written = writeSync(fd, chunk, offset, chunk.length - offset);
            if (written <= 0) fail("归档写入未推进");
            offset += written;
          }
        },
      );
    } catch (error) {
      exportFailure = error instanceof NativeToolExportError ? error.message : "导出进程或管道失败";
    }
    try {
      closeSync(fd);
    } catch {
      fail(exportFailure ? exportFailure + "；归档文件关闭失败" : "归档文件关闭失败");
    }
    if (exportFailure || streamed === undefined) fail(exportFailure || "归档输出未完成");
    stage = "导出后镜像身份";
    const after = await readInspect();
    stage = "临时归档原始字节复核";
    const bytes = ports.readBounded(path, archiveLimit);
    if (bytes.length !== streamed.size || sha256(bytes) !== streamed.sha256)
      fail("归档管道与文件不一致");
    stage = "原始 OCI 归档摘要审核";
    const archive = ports.reviewArchive(bytes, retained.metadata, before.bytes);
    if (
      archive.imageId !== retained.iid ||
      archive.archiveDigest !== "sha256:" + streamed.sha256 ||
      archive.archiveBytes !== streamed.size ||
      archive.layerDigestsVerified !== true ||
      archive.buildMetadataBound !== true
    ) {
      fail("归档审核身份与导出证据不一致");
    }
    /** @type {string | undefined} 可选同次归档独立审核后的镜像检查摘要 */
    let archiveReviewAfterInspectSha256;
    if (ports.reviewRetainedArchive !== undefined) {
      stage = "同次临时归档独立审核";
      const expectedSize = streamed.size;
      const expectedSha256 = streamed.sha256;
      const recheck = () => {
        const current = ports.readBounded(path, archiveLimit);
        if (current.length !== expectedSize || sha256(current) !== expectedSha256)
          fail("独立审核期间归档字节变化");
      };
      ports.reviewRetainedArchive(path, archive, recheck);
      recheck();
      stage = "独立审核后镜像身份复验";
      archiveReviewAfterInspectSha256 = (await readInspect()).sha256;
    }
    stage = "原构建回执后置复验";
    const rechecked = ports.reviewReceipt(root, originalReport);
    if (
      retained.iid !== rechecked.iid ||
      !isDeepStrictEqual(retained.report, rechecked.report) ||
      !retained.metadata.equals(rechecked.metadata) ||
      !retained.inspect.equals(rechecked.inspect)
    ) {
      fail("原构建回执复验期间变化");
    }
    report = {
      ...retained.report,
      ...archive,
      status: "GATEWAY_TRUST_NATIVE_TOOL_IMAGE_EXPORT_REVIEWED",
      buildInspectSha256: sha256(retained.inspect),
      beforeInspectSha256: before.sha256,
      afterInspectSha256: after.sha256,
      ...(archiveReviewAfterInspectSha256 === undefined
        ? {}
        : { retainedArchiveReviewRechecked: true, archiveReviewAfterInspectSha256 }),
      localImageIdentityBound: true,
      retainedEvidenceRechecked: true,
      dockerAccessed: true,
      containersCreated: false,
      sourceAuthenticated: false,
      attestationTrustVerified: false,
      baseImageVerified: false,
      filesystemSemanticsVerified: false,
      dependencyClosureVerified: false,
      imageContentVerified: false,
      imageSecurityVerified: false,
      toolImageApproved: false,
      startupAdmitted: false,
      baselineCatalogVerified: false,
      baselineAclVerified: false,
      databaseAdmissionPassed: false,
      planAdmitted: false,
      databaseWriteAdmitted: false,
      productionAdmitted: false,
    };
  } catch (error) {
    failures.push(error instanceof NativeToolExportError ? stage + "：" + error.message : stage);
  }
  if (scratch !== undefined) {
    try {
      rmSync(scratch, { recursive: true, force: true });
      if (existsSync(scratch)) failures.push("临时归档目录仍存在");
    } catch {
      failures.push("临时归档回收");
    }
  }
  if (failures.length > 0 || report === undefined) fail(failures.join("；") || "报告未完成");
  return Object.freeze({ ...report, archiveReclaimed: true });
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    requireNativeToolExportConfirmation(process.argv.slice(2));
    const { readOriginalReport, reviewRetainedNativeToolBuildEvidence } =
      await import("./gateway-trust-db-native-receipt.mjs");
    const { readBounded } = await import("./gateway-trust-db-native-build-run.mjs");
    const { reviewGatewayTrustNativeToolArchive } =
      await import("./gateway-trust-db-native-archive.mjs");
    const { createLocalDockerRunner } = await import("./docker-opcua-lab.mjs");
    const result = await runGatewayTrustNativeToolExport(
      resolve(import.meta.dirname, ".."),
      readOriginalReport(),
      {
        reviewReceipt: reviewRetainedNativeToolBuildEvidence,
        createRunner: createLocalDockerRunner,
        readBounded,
        reviewArchive: reviewGatewayTrustNativeToolArchive,
      },
    );
    process.stdout.write(JSON.stringify(result) + "\n");
  } catch (error) {
    process.stderr.write(
      (error instanceof NativeToolExportError
        ? "可信采集原生工具镜像导出失败：" + error.message
        : "可信采集原生工具镜像导出未完成，外部异常已脱敏") + "\n",
    );
    process.exitCode = 1;
  }
}
