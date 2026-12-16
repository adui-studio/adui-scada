import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { loadGatewayTrustBaselineOperationIds } from "./gateway-trust-db-baseline.mjs";
import { readGatewayTrustReviewedBaseline } from "./gateway-trust-plan-review.mjs";
import {
  freshStorageHash,
  reviewFreshContract,
  reviewFreshUpdate,
} from "./prisma8-fresh-install.mjs";
import { requireDeclarationHashes } from "./prisma8-fresh-runtime-review.mjs";

const maxPreviewBytes = 16 * 1024 * 1024;

function failure(stage) {
  return new Error("可信采集原生基准审核失败：" + stage);
}

/** @param {Buffer} bytes 本次实际读取的原始字节。 */
function digest(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

/** @param {Buffer} bytes 已限定大小的原始字节。 */
function utf8(bytes) {
  const value = bytes.toString("utf8");
  if (!value || !Buffer.from(value, "utf8").equals(bytes)) throw failure("文件编码无效");
  return value;
}

/**
 * 固定已审阅基准输入的离线审核；不生成、执行或签发任何计划。
 * @param {string} root 内部已定位的仓库根目录。
 * @param {string[]} args 原固定离线发射目录参数。
 */
export function reviewGatewayTrustNativeBaseline(root, args) {
  let stage = "固定基准材料读取";
  try {
    const bytes = readGatewayTrustReviewedBaseline(root, args);
    stage = "原生契约与中文注释";
    const native = JSON.parse(utf8(bytes.contract));
    const contract = reviewFreshContract(native, utf8(bytes.comments));
    if (!isDeepStrictEqual(contract.ids, loadGatewayTrustBaselineOperationIds())) {
      throw failure("十二表对象清单不一致");
    }
    stage = "原生声明标识";
    requireDeclarationHashes(utf8(bytes.declaration), native);
    const hashes = Object.freeze({
      source: digest(bytes.source),
      comments: digest(bytes.comments),
      contract: digest(bytes.contract),
      declaration: digest(bytes.declaration),
    });
    return Object.freeze({
      status: "GATEWAY_TRUST_NATIVE_BASELINE_INPUTS_REVIEWED",
      storageHash: freshStorageHash,
      hashes,
      inputFingerprint: digest(Buffer.from(JSON.stringify(hashes), "utf8")),
      tables: contract.tables,
      columns: contract.columns,
      checks: contract.checks,
      indexes: contract.indexes,
      foreignKeys: contract.foreignKeys,
      comments: contract.comments.length,
      additiveOperations: contract.ids.length,
      declarationIdentifiersChecked: true,
      nativeConnectionVerified: false,
      baselineCatalogVerified: false,
      baselineAclVerified: false,
      databaseAdmissionPassed: false,
      planAdmitted: false,
      databaseWriteAdmitted: false,
      productionAdmitted: false,
    });
  } catch {
    throw failure(stage);
  }
}

/**
 * 仅审核实时只读预览机器输出的固定对象范围与基本结果。
 * 调用方提供的机器输出不证明实际连接、进程退出或操作语义，不能作为准入。
 * @param {unknown} raw 实际输出的候选原始字节；不接受路径或外部预期对象。
 */
export function reviewGatewayTrustNativePreviewOutput(raw) {
  if (!Buffer.isBuffer(raw) || raw.length === 0 || raw.length > maxPreviewBytes) {
    throw failure("预览输出大小或类型无效");
  }
  const bytes = Buffer.from(raw);
  let stage = "预览机器结果";
  try {
    const document = JSON.parse(utf8(bytes));
    if (
      !Array.isArray(document?.envelope?.diagnostics) ||
      document.envelope.diagnostics.length !== 0
    ) {
      throw failure("未审核官方诊断");
    }
    const ids = loadGatewayTrustBaselineOperationIds();
    const actual = reviewFreshUpdate(document, ids, "plan");
    stage = "固定四十五项新增对象";
    if (actual.length !== 45 || !isDeepStrictEqual(actual, ids)) {
      throw failure("必须保留已存在的 public Schema");
    }
    return Object.freeze({
      status: "GATEWAY_TRUST_NATIVE_PREVIEW_OUTPUT_REVIEWED",
      storageHash: freshStorageHash,
      outputHash: digest(bytes),
      additiveOperations: actual.length,
      scopeChecked: true,
      operationSemanticsReviewRequired: true,
      nativeConnectionVerified: false,
      nativeProcessExitVerified: false,
      baselineCatalogVerified: false,
      baselineAclVerified: false,
      databaseAdmissionPassed: false,
      planAdmitted: false,
      databaseWriteAdmitted: false,
      productionAdmitted: false,
    });
  } catch {
    throw failure(stage);
  }
}
