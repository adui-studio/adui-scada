import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  linkSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { buildGatewayTrustNativeTool } from "./gateway-trust-db-native-build-run.mjs";
import { nativeToolMaterialCommit } from "./gateway-trust-db-native-build.mjs";
import {
  readNativeToolBuildInputEvidence,
  requireNativeToolReceiptConfirmation,
  reviewRetainedNativeToolBuildEvidence,
} from "./gateway-trust-db-native-receipt.mjs";

const confirmation = "--confirm-review-gateway-trust-native-tool-receipt";
const id = "sha256:" + "a".repeat(64);
const descriptor = {
  digest: id,
  size: 200,
  mediaType: "application/vnd.oci.image.manifest.v1+json",
};
const encode = (value) => Buffer.from(JSON.stringify(value));
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), "adui-native-receipt-test-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const directory = join(root, ".artifacts", "gateway-trust-native-tool");
  mkdirSync(directory, { recursive: true });
  const context = mkdtempSync(join(root, "context-"));
  /** @type {ReturnType<typeof readNativeToolBuildInputEvidence>} 固定材料报告替身。 */
  const input = {
    report: {
      sourceCommit: nativeToolMaterialCommit,
      files: [],
      archives: [],
      imageContentVerified: false,
      baselineCatalogVerified: false,
      baselineAclVerified: false,
      planAdmitted: false,
      databaseAdmissionPassed: false,
      databaseWriteAdmitted: false,
      productionAdmitted: false,
    },
    recipeSha256: "1".repeat(64),
    checkerSha256: "2".repeat(64),
  };
  const metadata = { "containerimage.digest": id, "containerimage.descriptor": descriptor };
  const inspect = {
    Id: id,
    Descriptor: descriptor,
    Os: "linux",
    Architecture: "amd64",
    RootFS: { Type: "layers", Layers: ["sha256:" + "b".repeat(64)] },
    Config: {
      User: "10000:10000",
      WorkingDir: "/workspace",
      Entrypoint: ["/bin/false"],
      Cmd: null,
      Labels: { "org.adui.scada.scope": "gateway-trust-native-tool" },
      Env: [
        "PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin",
        "NODE_VERSION=24.18.0",
        "HOME=/tmp",
      ],
    },
  };
  /** @type {typeof import("./gateway-trust-db-native-build.mjs").prepareGatewayTrustNativeToolBuildContext} 仅测试使用的构建准备替身。 */
  const prepare = (_root, _archives) => ({ context, ...input });
  const run = (args) => {
    if (args[0] === "buildx")
      return {
        status: 0,
        stdout:
          "Name: default\nDriver: docker\n\nNodes:\nName: default\nEndpoint: default\nStatus: running\n",
      };
    if (args[0] === "build") {
      writeFileSync(args[args.indexOf("--metadata-file") + 1], encode(metadata));
      writeFileSync(args[args.indexOf("--iidfile") + 1], id + "\n");
      return { status: 0, stdout: "合成构建输出" };
    }
    assert.deepEqual(args, ["image", "inspect", "--format", "{{json .}}", id]);
    return { status: 0, stdout: JSON.stringify(inspect) };
  };
  const report = buildGatewayTrustNativeTool(
    root,
    run,
    { directory, archives: new Map() },
    prepare,
  );
  const evidence = join(root, report.evidenceDirectory);
  const raw = encode(report);
  const loadInputs = (_root) => structuredClone(input);
  const review = (bytes = raw, loader = loadInputs) =>
    reviewRetainedNativeToolBuildEvidence(root, bytes, loader);
  return { root, directory, input, evidence, raw, report, review, loadInputs };
}

void test("独立构建报告复验四个实际文件且不授予镜像或数据库权限", (t) => {
  const f = fixture(t);
  const before = readdirSync(f.evidence).map((name) => readFileSync(join(f.evidence, name)));
  const result = f.review();
  assert.equal(result.iid, id);
  assert.equal(result.report.retainedEvidenceMatched, true);
  assert.equal(result.report.pinnedInputsMatched, true);
  assert.equal(result.report.status, "GATEWAY_TRUST_NATIVE_TOOL_BUILD_EVIDENCE_REVIEWED");
  for (const key of [
    "sourceAuthenticated",
    "dockerAccessed",
    "containersCreated",
    "buildMetadataBound",
    "imageContentVerified",
    "imageSecurityVerified",
    "toolImageApproved",
    "startupAdmitted",
    "baselineCatalogVerified",
    "baselineAclVerified",
    "databaseAdmissionPassed",
    "planAdmitted",
    "databaseWriteAdmitted",
    "productionAdmitted",
  ])
    assert.equal(result.report[key], false);
  assert.deepEqual(
    readdirSync(f.evidence).map((name) => readFileSync(join(f.evidence, name))),
    before,
  );
  assert.throws(() => readNativeToolBuildInputEvidence(f.root), /ENOENT|固定归档名册/u);
});

void test("回执路径仅允许指定根目录内的原随机目录", (t) => {
  const f = fixture(t);
  for (const path of [
    "../secret",
    "/etc/passwd",
    "C:/secret",
    f.report.evidenceDirectory + "/../other",
    f.report.evidenceDirectory + "\n",
    f.report.evidenceDirectory.replaceAll("/", "\\"),
    "合成秘密路径",
  ]) {
    assert.throws(
      () => f.review(encode({ ...f.report, evidenceDirectory: path })),
      /固定回执目录/u,
    );
  }
  const other = mkdtempSync(join(f.root, "other-"));
  rmSync(f.evidence, { recursive: true });
  symlinkSync(other, f.evidence, "junction");
  assert.throws(f.review, /固定回执目录与文件读取/u);
});

void test("缺失额外硬链接及超限文件拒绝且不修改现场", (t) => {
  for (const action of ["missing", "extra", "hardlink", "oversize"]) {
    const f = fixture(t);
    const path = join(f.evidence, "iid.txt");
    if (action === "missing") rmSync(path);
    if (action === "extra") writeFileSync(join(f.evidence, "extra.json"), "合成内容");
    if (action === "hardlink") linkSync(path, join(f.root, "outside.txt"));
    if (action === "oversize") writeFileSync(path, Buffer.alloc(129));
    const names = readdirSync(f.evidence);
    assert.throws(f.review, /固定回执名册|固定回执目录与文件读取/u);
    assert.deepEqual(readdirSync(f.evidence), names);
  }
});

void test("原报告字节摘要名册及状态逐项绑定", (t) => {
  const f = fixture(t);
  const invalid = [
    { ...f.report, evidenceFiles: f.report.evidenceFiles.slice(1) },
    { ...f.report, evidenceFiles: [...f.report.evidenceFiles].reverse() },
    {
      ...f.report,
      evidenceFiles: f.report.evidenceFiles.map((entry) => ({ ...entry, sha256: "0".repeat(64) })),
    },
    { ...f.report, imageContentVerified: true },
    { ...f.report, databaseWriteAdmitted: true },
    { ...f.report, status: "伪造通过" },
    { ...f.report, unknown: "合成秘密" },
  ];
  for (const value of invalid) assert.throws(() => f.review(encode(value)), /原构建报告/u);
  writeFileSync(join(f.evidence, "inspect.json"), "伪造检查记录");
  assert.throws(f.review, /原构建报告文件摘要不匹配/u);
});

void test("重新计算名册摘要也不能代替独立固定材料审核", (t) => {
  const f = fixture(t);
  const forged = encode({ ...f.input, recipeSha256: "f".repeat(64) });
  writeFileSync(join(f.evidence, "input-evidence.json"), forged);
  const files = f.report.evidenceFiles.map((entry) =>
    entry.name === "input-evidence.json"
      ? { name: entry.name, size: forged.length, sha256: digest(forged) }
      : entry,
  );
  assert.throws(
    () => f.review(encode({ ...f.report, evidenceFiles: files })),
    /固定构建材料或定义摘要不匹配/u,
  );
  assert.throws(
    () =>
      f.review(encode({ ...f.report, evidenceFiles: files }), () => {
        throw new Error("合成秘密");
      }),
    { message: "可信采集原生工具回执复验失败：固定构建材料复验" },
  );
});

void test("固定材料复验期间回执发生变化拒绝成功", (t) => {
  const f = fixture(t);
  assert.throws(
    () =>
      f.review(f.raw, () => {
        writeFileSync(join(f.evidence, "iid.txt"), id + "\r\n");
        return f.loadInputs(f.root);
      }),
    /原始回执复验期间变化/u,
  );
});

void test("原报告格式编码及确认参数失败不回显外部内容", (t) => {
  const f = fixture(t);
  for (const bytes of [
    Buffer.alloc(0),
    Buffer.alloc(2 * 1024 * 1024 + 1),
    Buffer.from([255]),
    Buffer.from("合成秘密"),
    Buffer.from("[]"),
  ]) {
    assert.throws(() => f.review(bytes), /JSON 字节范围|JSON 编码|JSON 格式|JSON 对象/u);
  }
  requireNativeToolReceiptConfirmation([confirmation]);
  for (const args of [[], ["--help"], [confirmation, "--path"], [confirmation, confirmation]])
    assert.throws(() => requireNativeToolReceiptConfirmation(args), /唯一固定确认参数/u);
  const path = fileURLToPath(new URL("./gateway-trust-db-native-receipt.mjs", import.meta.url));
  const invalid = spawnSync(process.execPath, [path, confirmation, "--path"], {
    encoding: "utf8",
    input: "合成秘密",
    timeout: 3000,
  });
  assert.equal(invalid.status, 1);
  assert.equal(invalid.signal, null);
  assert.equal(invalid.stdout, "");
  assert.equal(invalid.stderr.trim(), "可信采集原生工具回执复验失败：需要唯一固定确认参数");
  const empty = spawnSync(process.execPath, [path, confirmation], {
    encoding: "utf8",
    input: "",
    timeout: 3000,
  });
  assert.equal(empty.status, 1);
  assert.equal(empty.signal, null);
  assert.equal(empty.stdout, "");
  assert.equal(empty.stderr.trim(), "可信采集原生工具回执复验失败：原构建报告字节范围");
});
