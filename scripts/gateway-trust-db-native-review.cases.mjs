import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, mkdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { loadGatewayTrustBaselineOperationIds } from "./gateway-trust-db-baseline.mjs";
import {
  reviewGatewayTrustNativeBaseline,
  reviewGatewayTrustNativePreviewOutput,
} from "./gateway-trust-db-native-review.mjs";
import { freshStorageHash } from "./prisma8-fresh-install.mjs";

function plan() {
  return {
    kind: "result",
    commandId: "db.update",
    envelope: {
      commandId: "db.update",
      ok: true,
      exitCode: 0,
      diagnostics: [],
      result: {
        ok: true,
        mode: "plan",
        plan: {
          targetId: "postgres",
          destination: { storageHash: freshStorageHash },
          operations: loadGatewayTrustBaselineOperationIds().map((id) => ({
            id,
            operationClass: "additive",
          })),
        },
        appliedStatements: [],
        temporaryValues: [],
        dataLoss: [],
        accessChanges: [],
      },
    },
  };
}

function encode(value) {
  return Buffer.from(JSON.stringify(value), "utf8");
}

void test("固定仓库原文独立推导四十五项新增对象而非离线空图的四十六项", () => {
  const ids = loadGatewayTrustBaselineOperationIds();
  assert.equal(ids.length, 45);
  assert.equal(new Set(ids).size, 45);
  assert.equal(ids.filter((id) => id.startsWith("table.")).length, 12);
  assert.equal(ids.filter((id) => id.startsWith("index.")).length, 20);
  assert.equal(ids.filter((id) => id.startsWith("foreignKey.")).length, 13);
  assert.ok(!ids.includes("schema.public"));
  assert.ok(Object.isFrozen(ids));
});

void test("完整合成机器预览只形成范围证据且摘要绑定原始字节", () => {
  const bytes = encode(plan());
  const report = reviewGatewayTrustNativePreviewOutput(bytes);
  assert.equal(report.additiveOperations, 45);
  assert.equal(report.outputHash, createHash("sha256").update(bytes).digest("hex"));
  assert.equal(report.scopeChecked, true);
  assert.equal(report.operationSemanticsReviewRequired, true);
  assert.ok(Object.isFrozen(report));
  for (const field of [
    "nativeConnectionVerified",
    "nativeProcessExitVerified",
    "baselineCatalogVerified",
    "baselineAclVerified",
    "databaseAdmissionPassed",
    "planAdmitted",
    "databaseWriteAdmitted",
    "productionAdmitted",
  ]) {
    assert.equal(report[field], false);
  }
  const reordered = plan();
  reordered.envelope.result.plan.operations.reverse();
  const next = reviewGatewayTrustNativePreviewOutput(encode(reordered));
  assert.notEqual(next.outputHash, report.outputHash);
  assert.equal(next.operationSemanticsReviewRequired, true);
});

void test("拒绝缺失、重复、其他对象、非新增操作及额外 public Schema", () => {
  const operations = plan().envelope.result.plan.operations;
  for (const changed of [
    operations.slice(1),
    [...operations.slice(1), operations[1]],
    [...operations.slice(1), { id: "table.scada_unknown", operationClass: "additive" }],
    [{ ...operations[0], operationClass: "destructive" }, ...operations.slice(1)],
    [...operations, { id: "schema.public", operationClass: "additive" }],
  ]) {
    const document = plan();
    document.envelope.result.plan.operations = changed;
    assert.throws(
      () => reviewGatewayTrustNativePreviewOutput(encode(document)),
      /原生基准审核失败/u,
    );
  }
});

void test("拒绝实际执行、权限变化、数据损失和未审核诊断", () => {
  for (const change of [
    { mode: "apply" },
    { execution: {} },
    { marker: {} },
    { appliedStatements: ["模拟写入"] },
    { temporaryValues: [{}] },
    { dataLoss: [{}] },
    { accessChanges: [{}] },
    { plan: { ...plan().envelope.result.plan, destination: { storageHash: "0".repeat(64) } } },
  ]) {
    const document = plan();
    Object.assign(document.envelope.result, change);
    assert.throws(() => reviewGatewayTrustNativePreviewOutput(encode(document)), /预览机器结果/u);
  }
  for (const change of [
    { ok: false },
    { exitCode: 1 },
    { commandId: "db.migrate" },
    { diagnostics: [{ severity: "info" }] },
  ]) {
    const document = plan();
    Object.assign(document.envelope, change);
    assert.throws(() => reviewGatewayTrustNativePreviewOutput(encode(document)), /预览机器结果/u);
  }
});

void test("拒绝非字节、空值、超限、非法 UTF-8 和原始输出附加正文", () => {
  for (const value of [
    null,
    JSON.stringify(plan()),
    Buffer.alloc(0),
    Buffer.alloc(16 * 1024 * 1024 + 1),
    Buffer.from([255]),
    Buffer.from("模拟敏感原文"),
    Buffer.concat([encode(plan()), Buffer.from("模拟附加正文")]),
  ]) {
    assert.throws(() => reviewGatewayTrustNativePreviewOutput(value), /原生基准审核失败/u);
  }
  assert.throws(() => reviewGatewayTrustNativePreviewOutput(Buffer.from("模拟敏感原文")), {
    message: "可信采集原生基准审核失败：预览机器结果",
  });
});

void test("仅接受固定基准原始材料，路径或自报契约不能形成输入证据", () => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "gateway-trust-native-review-")));
  try {
    const dir = join(root, "apps", "server", "prisma");
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "contract.prisma"), JSON.stringify({ storageHash: freshStorageHash }));
    for (const args of [[], ["--run", "../other"], ["--run", "gateway-trust-contract-1KsPwn"]]) {
      assert.throws(() => reviewGatewayTrustNativeBaseline(root, args), {
        message: "可信采集原生基准审核失败：固定基准材料读取",
      });
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
