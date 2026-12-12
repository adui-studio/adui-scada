import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  collectNativeToolOutput,
  requireNativeToolExportConfirmation,
  runGatewayTrustNativeToolExport,
} from "./gateway-trust-db-native-export.mjs";

const iid = "sha256:" + "a".repeat(64);
const metadata = Buffer.from("固定构建元数据");
const original = Buffer.from("独立原构建报告");
const inspect = {
  Id: iid,
  Os: "linux",
  Architecture: "amd64",
  RootFS: { Type: "layers", Layers: ["sha256:" + "b".repeat(64)] },
  Config: { User: "10000:10000" },
};
const archive = Buffer.from([0, 255, 128, 10, 13, 254, 0, 65]);
const inspectRaw = Buffer.from(JSON.stringify(inspect));

/** @param {Buffer} bytes 待计算摘要的原始字节 */
function digest(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

/** @param {string} script 测试专用子进程脚本 */
function child(script) {
  return spawn(process.execPath, ["-e", script], {
    stdio: ["pipe", "pipe", "pipe"],
    windowsHide: true,
    shell: false,
  });
}

/** @param {Buffer} bytes 模拟原生二进制管道 */
function output(bytes) {
  return child("process.stdout.write(Buffer.from(" + JSON.stringify([...bytes]) + "))");
}

/** @param {{before?: Buffer, after?: Buffer, failReceipt?: boolean, changedReceipt?: boolean, badArchive?: boolean, changedFile?: boolean, saveFailure?: boolean}} options 受控故障夹具 */
function fixture(options = {}) {
  /** @type {string[][]} 实际 Docker 参数调用顺序 */
  const calls = [];
  /** @type {string[]} 临时归档路径 */
  const paths = [];
  let reads = 0;
  let reviews = 0;
  let connected = 0;
  /** @type {Parameters<typeof runGatewayTrustNativeToolExport>[2]} 固定编排依赖替身 */
  const ports = {
    reviewReceipt: (root, reportRaw) => {
      assert.equal(root, "固定仓库");
      assert.deepEqual(reportRaw, original);
      reads += 1;
      if (options.failReceipt) throw new Error("敏感外部异常");
      return {
        report: { evidenceDirectory: "固定证据", retainedEvidenceMatched: true },
        metadata,
        inspect: options.changedReceipt && reads === 2 ? Buffer.from("变化的回执") : inspectRaw,
        iid,
      };
    },
    createRunner: () => {
      connected += 1;
      return {
        startPiped: (args) => {
          calls.push(args);
          if (calls.length === 1) return output(options.before ?? inspectRaw);
          if (calls.length === 2)
            return options.saveFailure
              ? child("process.stdout.write('partial');process.exitCode=3")
              : output(archive);
          return output(options.after ?? inspectRaw);
        },
      };
    },
    readBounded: (path, limit) => {
      paths.push(path);
      assert.equal(limit, 512 * 1024 * 1024);
      const bytes = readFileSync(path);
      return options.changedFile ? Buffer.concat([bytes, Buffer.from([0])]) : bytes;
    },
    reviewArchive: (bytes, savedMetadata, actualInspect) => {
      reviews += 1;
      assert.deepEqual(bytes, archive);
      assert.deepEqual(savedMetadata, metadata);
      assert.deepEqual(actualInspect, options.before ?? inspectRaw);
      return {
        imageId: iid,
        archiveDigest: "sha256:" + digest(archive),
        archiveBytes: archive.length,
        layerDigestsVerified: !options.badArchive,
        buildMetadataBound: true,
      };
    },
  };
  return { ports, calls, paths, counts: () => ({ reads, reviews, connected }) };
}

void test("真实二进制子进程输出保留全部原始字节", async () => {
  /** @type {Buffer[]} 原始分块 */
  const chunks = [];
  const result = await collectNativeToolOutput(output(archive), 8, 5000, (chunk) =>
    chunks.push(chunk),
  );
  assert.deepEqual(Buffer.concat(chunks), archive);
  assert.deepEqual(result, { size: 8, sha256: digest(archive) });
});

void test("输出容量超限和接收故障必须拒绝", async () => {
  await assert.rejects(
    collectNativeToolOutput(output(archive), 7, 5000, () => {}),
    /输出超限/u,
  );
  await assert.rejects(
    collectNativeToolOutput(output(archive), 8, 5000, () => {
      throw new Error("敏感接收故障");
    }),
    /输出接收失败/u,
  );
});

void test("空输出、非零退出和额外诊断均不构成成功", async () => {
  for (const script of [
    "",
    "process.stdout.write('x');process.exitCode=3",
    "process.stdout.write('x');process.stderr.write('secret')",
  ]) {
    await assert.rejects(
      collectNativeToolOutput(child(script), 8, 5000, () => {}),
      /退出、空输出或额外诊断/u,
    );
  }
});

void test("诊断超限和超时终止实际子进程", async () => {
  await assert.rejects(
    collectNativeToolOutput(
      child("process.stderr.write(Buffer.alloc(1024*1024+1))"),
      8,
      5000,
      () => {},
    ),
    /诊断超限/u,
  );
  const running = child("setInterval(()=>{},1000)");
  await assert.rejects(
    collectNativeToolOutput(running, 8, 100, () => {}),
    /超时/u,
  );
  assert.ok(running.signalCode !== null || running.exitCode !== null);
});

void test("严格确认参数拒绝缺失、附加和替代动作", () => {
  const flag = "--confirm-review-gateway-trust-native-tool-export";
  requireNativeToolExportConfirmation([flag]);
  for (const args of [
    [],
    [flag, flag],
    ["--confirm-build-gateway-trust-native-tool"],
    [flag, iid],
  ]) {
    assert.throws(() => requireNativeToolExportConfirmation(args), /唯一固定确认参数/u);
  }
});

void test("原回执失败时不得访问 Docker", async () => {
  const f = fixture({ failReceipt: true });
  await assert.rejects(
    runGatewayTrustNativeToolExport("固定仓库", original, f.ports),
    /原构建回执复验/u,
  );
  assert.deepEqual(f.counts(), { reads: 1, reviews: 0, connected: 0 });
  assert.deepEqual(f.calls, []);
});

void test("完整镜像身份、原始二进制归档及前后回执独立绑定", async () => {
  const f = fixture({
    before: Buffer.from(JSON.stringify(inspect, null, 2)),
    after: Buffer.from(JSON.stringify(inspect) + "\n"),
  });
  const result = await runGatewayTrustNativeToolExport("固定仓库", original, f.ports);
  assert.deepEqual(f.calls, [
    ["image", "inspect", "--format", "{{json .}}", iid],
    ["image", "save", iid],
    ["image", "inspect", "--format", "{{json .}}", iid],
  ]);
  assert.deepEqual(f.counts(), { reads: 2, reviews: 1, connected: 1 });
  assert.deepEqual(result, {
    evidenceDirectory: "固定证据",
    retainedEvidenceMatched: true,
    imageId: iid,
    archiveDigest: "sha256:" + digest(archive),
    archiveBytes: archive.length,
    layerDigestsVerified: true,
    buildMetadataBound: true,
    status: "GATEWAY_TRUST_NATIVE_TOOL_IMAGE_EXPORT_REVIEWED",
    buildInspectSha256: digest(inspectRaw),
    beforeInspectSha256: digest(Buffer.from(JSON.stringify(inspect, null, 2))),
    afterInspectSha256: digest(Buffer.from(JSON.stringify(inspect) + "\n")),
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
    archiveReclaimed: true,
  });
  assert.equal(f.paths.length, 1);
  assert.equal(existsSync(f.paths[0]), false);
});

void test("导出前身份漂移不得导出归档", async () => {
  const f = fixture({
    before: Buffer.from(JSON.stringify({ ...inspect, Id: "sha256:" + "c".repeat(64) })),
  });
  await assert.rejects(
    runGatewayTrustNativeToolExport("固定仓库", original, f.ports),
    /导出前镜像身份/u,
  );
  assert.equal(f.calls.length, 1);
  assert.equal(f.counts().reviews, 0);
});

void test("导出后配置、层或标签漂移均拒绝归档审核", async () => {
  for (const value of [
    { ...inspect, Config: { User: "0" } },
    { ...inspect, RootFS: { Type: "layers", Layers: [] } },
    { ...inspect, RepoTags: ["other:latest"] },
  ]) {
    const f = fixture({ after: Buffer.from(JSON.stringify(value)) });
    await assert.rejects(
      runGatewayTrustNativeToolExport("固定仓库", original, f.ports),
      /导出后镜像身份/u,
    );
    assert.equal(f.calls.length, 3);
    assert.equal(f.counts().reviews, 0);
  }
});

void test("导出子进程失败不得读取或审核部分归档", async () => {
  const f = fixture({ saveFailure: true });
  await assert.rejects(
    runGatewayTrustNativeToolExport("固定仓库", original, f.ports),
    /固定镜像二进制导出/u,
  );
  assert.equal(f.calls.length, 2);
  assert.deepEqual(f.paths, []);
  assert.equal(f.counts().reviews, 0);
});

void test("归档文件变化或审核标志不完整均失败并回收", async () => {
  for (const options of [{ changedFile: true }, { badArchive: true }]) {
    const f = fixture(options);
    await assert.rejects(
      runGatewayTrustNativeToolExport("固定仓库", original, f.ports),
      /临时归档原始字节复核|原始 OCI 归档摘要审核/u,
    );
    assert.equal(f.paths.length, 1);
    assert.equal(existsSync(f.paths[0]), false);
  }
});

void test("原回执后置变化不允许生成成功报告", async () => {
  const f = fixture({ changedReceipt: true });
  await assert.rejects(
    runGatewayTrustNativeToolExport("固定仓库", original, f.ports),
    /原构建回执后置复验/u,
  );
  assert.deepEqual(f.counts(), { reads: 2, reviews: 1, connected: 1 });
  assert.equal(existsSync(f.paths[0]), false);
});

void test("真实 CLI 正确确认参数必须到达原回执拒绝阶段", () => {
  const result = spawnSync(
    process.execPath,
    [
      fileURLToPath(new URL("./gateway-trust-db-native-export.mjs", import.meta.url)),
      "--confirm-review-gateway-trust-native-tool-export",
    ],
    { input: "{}", encoding: "utf8", timeout: 10000, windowsHide: true, shell: false },
  );
  assert.equal(result.error, undefined);
  assert.equal(result.status, 1);
  assert.equal(result.signal, null);
  assert.equal(result.stdout, "");
  assert.equal(result.stderr, "可信采集原生工具镜像导出失败：原构建回执复验\n");
});

void test("同次独立归档审核期间保留文件且完成字节、镜像和回执后置复验", async () => {
  const f = fixture();
  let reviewed = 0;
  const result = await runGatewayTrustNativeToolExport("固定仓库", original, {
    ...f.ports,
    reviewRetainedArchive: (path, proof, recheck) => {
      reviewed++;
      assert.equal(f.counts().reviews, 1);
      assert.equal(f.counts().reads, 1);
      assert.deepEqual(readFileSync(path), archive);
      assert.equal(proof.archiveDigest, "sha256:" + digest(archive));
      recheck();
    },
  });
  assert.equal(reviewed, 1);
  assert.deepEqual(f.counts(), { reads: 2, reviews: 1, connected: 1 });
  assert.equal(f.calls.length, 4);
  assert.equal(f.calls[3][1], "inspect");
  assert.equal(
    Object.getOwnPropertyDescriptor(result, "retainedArchiveReviewRechecked")?.value,
    true,
  );
  assert.equal(
    Object.getOwnPropertyDescriptor(result, "archiveReviewAfterInspectSha256")?.value,
    digest(inspectRaw),
  );
  assert.equal(result.archiveReclaimed, true);
  assert.equal(existsSync(f.paths[0]), false);
});

void test("独立审核异常或修改归档字节必须拒绝并回收", async () => {
  for (const tamper of [false, true]) {
    const f = fixture();
    await assert.rejects(
      runGatewayTrustNativeToolExport("固定仓库", original, {
        ...f.ports,
        reviewRetainedArchive: (path, _proof, recheck) => {
          recheck();
          if (tamper) writeFileSync(path, Buffer.from("变化的归档"));
          else throw new Error("外部扫描异常");
        },
      }),
      /同次临时归档独立审核/u,
    );
    assert.equal(f.counts().reads, 1);
    assert.equal(f.calls.length, 3);
    assert.equal(existsSync(f.paths[0]), false);
  }
});
