import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { gatewayTrustRetainedAuthTarget as target } from "./gateway-trust-db-retained-auth-state.mjs";
import { buildGatewayTrustRetainedCredentialMetadataArgs } from "./gateway-trust-db-retained-credential-metadata.mjs";

const confirmations = Object.freeze([
  "--observe-retained-credential-metadata",
  "--confirm-metadata-only-no-database-access",
]);

/** @param {readonly string[]} args 本次独立元数据观察确认。 @param {string} platform 实际宿主平台。 */
export function assertGatewayTrustRetainedCredentialObservationRequest(args, platform) {
  if (
    platform !== "win32" ||
    args.length !== confirmations.length ||
    !confirmations.every((value, index) => args[index] === value)
  ) {
    throw new Error("可信采集实际凭据元数据观察需要独立固定确认及 Windows 本机环境");
  }
}

/** @param {unknown} original 原构建报告标准输入字节，不接受磁盘摘要或操作者自报证据。 */
export function assertGatewayTrustRetainedCredentialObservationReport(original) {
  if (!Buffer.isBuffer(original) || original.length === 0 || original.length > 2 * 1024 * 1024) {
    throw new Error("可信采集实际凭据元数据观察原构建报告不一致");
  }
  const digest = "sha256:" + createHash("sha256").update(original).digest("hex");
  if (digest !== target.buildReportDigest) {
    throw new Error("可信采集实际凭据元数据观察原构建报告不一致");
  }
  return digest;
}

/** @typedef {(args: string[], showOutput: boolean, timeout: number) => {status: number | null, stdout: string, stderr: string, error?: unknown}} ObservationRun 固定本机非交互命令端口。 */

/**
 * 仅在独立实际入口内部绑定已经核验的原本机端口，不签发宿主或数据库访问许可。
 * 只接受固定元数据参数、两次读取和每次五秒预算，失败即封闭；不公开原始输出。
 * @param {ObservationRun} run 同一本机端口。
 * @returns {import("./gateway-trust-db-retained-credential-metadata.mjs").ReadFixture} 固定元数据读取端口。
 */
export function createGatewayTrustRetainedCredentialObservationReader(run) {
  const expected = buildGatewayTrustRetainedCredentialMetadataArgs();
  let attempts = 0;
  let closed = false;
  return (args, timeoutMs) => {
    try {
      if (
        closed ||
        attempts >= 2 ||
        timeoutMs !== 5000 ||
        !isDeepStrictEqual(args, expected)
      ) {
        throw new Error("可信采集实际凭据元数据观察参数不一致");
      }
      attempts++;
      const result = run([...expected], false, timeoutMs);
      if (
        result?.status !== 0 ||
        result.error !== undefined ||
        result.stderr !== "" ||
        typeof result.stdout !== "string" ||
        Buffer.byteLength(result.stdout, "utf8") > 2048
      ) {
        throw new Error("可信采集实际凭据元数据观察传输不一致");
      }
      return { status: 0, stdout: result.stdout };
    } catch {
      closed = true;
      throw new Error("可信采集实际凭据元数据观察失败；保留现场，禁止重试");
    }
  };
}
