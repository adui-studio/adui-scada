import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import {
  gatewayTrustPlanFailure,
  parseGatewayTrustPlanArguments,
  readReviewedPlanFile,
  requireReviewedBytes,
  reviewGatewayTrustPlanEvidence,
  reviewGatewayTrustPlanInputs,
} from "./gateway-trust-plan-review.mjs";

const sampleHash = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";

void test("仅接受固定离线发射目录名", () => {
  assert.equal(
    parseGatewayTrustPlanArguments(["--run", "gateway-trust-contract-1KsPwn"]),
    "gateway-trust-contract-1KsPwn",
  );
});

void test("拒绝任意路径、换行、额外参数和非固定目录名", () => {
  for (const args of [
    [],
    ["--run"],
    ["--run", "../gateway-trust-contract-1KsPwn"],
    ["--run", "gateway-trust-contract-1KsPwn\n"],
    ["--run", "gateway-trust-contract-1KsPwn", "--db"],
    ["--run", "gateway-trust-contract-1KsPw"],
    ["--run", "gateway-trust-contract-1KsPwn/"],
  ]) {
    assert.throws(() => parseGatewayTrustPlanArguments(args), /离线发射目录名/u);
  }
});

void test("实际 Node SHA-256 校验允许精确字节", () => {
  const bytes = Buffer.from("abc", "utf8");
  assert.equal(requireReviewedBytes(bytes, sampleHash), bytes);
});

void test("拒绝改写字节、附加换行、空文件和超限输入", () => {
  for (const bytes of [
    Buffer.from("abd"),
    Buffer.from("abc\n"),
    Buffer.alloc(0),
    Buffer.alloc(1024 * 1024 + 1),
  ]) {
    assert.throws(() => requireReviewedBytes(bytes, sampleHash), /字节指纹/u);
  }
});

void test("真实本机文件只允许正确内容且不得为目录或缺失文件", () => {
  const directory = realpathSync(mkdtempSync(join(tmpdir(), "gateway-trust-plan-test-")));
  try {
    const path = join(directory, "review.json");
    writeFileSync(path, "abc", { flag: "wx" });
    assert.deepEqual(readReviewedPlanFile(path, sampleHash), Buffer.from("abc"));
    assert.throws(() => readReviewedPlanFile(directory, sampleHash), /文件身份/u);
    assert.throws(() => readReviewedPlanFile(join(directory, "missing"), sampleHash), /文件身份/u);
    writeFileSync(path, "abd");
    assert.throws(() => readReviewedPlanFile(path, sampleHash), /字节指纹/u);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

void test("报告自称通过或同样的存储哈希不能替代原始审阅证据", () => {
  const fake = Buffer.from(JSON.stringify({ status: "GATEWAY_TRUST_CONTRACT_EMITTED" }));
  assert.throws(
    () =>
      reviewGatewayTrustPlanEvidence({
        "baseline/contract.json": fake,
        "candidate/contract.json": fake,
        "review.json": fake,
      }),
    /字节指纹/u,
  );
});

void test("实际 CLI 无确认目录时失败关闭且不开放数据库或规划器", () => {
  const result = spawnSync(
    process.execPath,
    [join(import.meta.dirname, "review-gateway-trust-plan-inputs.mjs")],
    { encoding: "utf8", shell: false, timeout: 10000 },
  );
  assert.equal(result.status, 1);
  assert.equal(result.signal, null);
  assert.equal(result.stdout, "");
  assert.ok(result.stderr.includes('"status":"GATEWAY_TRUST_PLAN_INPUTS_REJECTED"'));
  assert.ok(result.stderr.includes('"stage":"ARGUMENTS"'));
  assert.ok(result.stderr.includes('"reasonCode":"ARGUMENTS_REJECTED"'));
  assert.ok(result.stderr.includes('"nativePlannerInvoked":false'));
  assert.ok(result.stderr.includes('"planGenerated":false'));
  assert.ok(result.stderr.includes('"databaseAccessed":false'));
  assert.ok(result.stderr.includes('"databaseWriteAdmitted":false'));
});

void test("缺失证据固定定位读取阶段，未知异常不泄露正文", () => {
  const directory = realpathSync(mkdtempSync(join(tmpdir(), "gateway-trust-plan-test-")));
  let stage = "ROOT";
  try {
    assert.throws(
      () =>
        reviewGatewayTrustPlanInputs(
          directory,
          ["--run", "gateway-trust-contract-1KsPwn"],
          (next) => {
            stage = next;
          },
        ),
      /文件身份/u,
    );
    assert.equal(stage, "EVIDENCE_READ");
    assert.equal(
      gatewayTrustPlanFailure(stage, new Error("可信采集规划输入文件身份或大小无效")).reasonCode,
      "FILE_IDENTITY_MISMATCH",
    );
    const unknown = gatewayTrustPlanFailure("其他阶段", new Error("不能回显的异常正文"));
    assert.equal(unknown.stage, "UNKNOWN");
    assert.equal(unknown.reasonCode, "UNCLASSIFIED");
    assert.ok(!JSON.stringify(unknown).includes("不能回显的异常正文"));
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
