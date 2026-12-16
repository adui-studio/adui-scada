import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import {
  planCapabilityV3,
  requireV3PlanConfirmation,
  reviewV3PlanHost,
  reviewV3PlanRoster,
  reviewV3ReceiptBytes,
} from "./gateway-trust-db-native-capability-plan-v3.mjs";

const confirmation = "--confirm-plan-gateway-trust-native-capability-v3";
const name = "adui-scada-gateway-trust-native-capability-selftest-v3";
const scope = "org.adui.scada.lab=gateway-trust-native-capability-selftest-v3";
const imageId = "sha256:f12ceb8bc1226fce0d352c5ab08e2214bfb8f77e525923649be2d0ed432bc331";
const newId = "a".repeat(64);
const files = [
  "metadata.json",
  "iid.txt",
  "inspect.json",
  "build-receipt.json",
  "image.tar",
  "archive-receipt.json",
];

/** 维护者提供的实际归档回执投影，仅供字节绑定回归，不替代现场原件。 */
function receipts() {
  const build = {
    imageId,
    imageIdKind: "TARGET_DESCRIPTOR",
    targetDigest: imageId,
    reportedConfigDigest: null,
    diffIds: [
      "sha256:69925eba5e75457ec6d147738e929c5fe8aa30853c3241a9c85351fb5fc9c7a2",
      "sha256:27daa55fef3db0b559ef9577d555001c748d134c2223b70f0e93956d06874a09",
    ],
    metadataSha256: "sha256:45c4957a0676d6f92a31d0912a9a7214d1df7b7e1b9e5ecdedb2b0eb6bb89e04",
    inspectSha256: "sha256:c2e482521d7a3e6ca18a7bd3cdb9d7cebecbfc8279b42d47909a326fb7f7c0a7",
    archivePayloadVerified: false,
    sourceAuthenticated: false,
    fixedImageVerified: false,
    productionAdmitted: false,
    sourceSha256: "sha256:12aac96f07c82a3dbeb9fd903f221c92521670c7d89dba9129b0627e80eb613b",
    recipeSha256: "sha256:a37d65d929c9192adb63602bde948be7805ab1a0510fa5fab9e8b016e173a828",
    sourceBlob: "d4655322c7ed2f81b742ebb2afbb34225d4d7f69",
    recipeBlob: "cb7c088e7f9bff206003c567392d881b147e42e0",
    previousV2ContainerId: "f161c21c4e2bf23da5fea61a0f63bb64f45b0be6d45baf2ff3a8c20e8ae3e8c7",
    previousV2AttachSha256:
      "sha256:deec4ac6446638ebdabc28ca64f74d1d909ed2cf79d62d63aa9213d885e404c3",
    previousV2ExitInspectSha256:
      "sha256:f06e716c019289dfecc8440ca4bc44534e7c4fe54e1a66d234d0273f3e51a182",
    previousV2FailureProjectionSha256:
      "sha256:1579afab6bc025ebf8b378f123b528cd8f906055f66d3c67b9577b513dc0653d",
    status: "GATEWAY_TRUST_NATIVE_CAPABILITY_V3_BUILD_RECORDED",
    evidenceDirectory: ".artifacts/gateway-trust-native-capability-v3",
    contextReclaimed: true,
    candidateImageRetained: true,
    containersCreated: false,
    actualCredentialAccessed: false,
    databaseAccessed: false,
    startupAdmitted: false,
  };
  const archive = {
    ...build,
    archivePayloadVerified: true,
    status: "GATEWAY_TRUST_NATIVE_CAPABILITY_V3_ARCHIVE_REVIEWED",
    archiveSha256: "sha256:04362f44d67745969a67ff8c711801b75f1c305a0e26b97e188435a6043dc6fa",
    manifestDigest: imageId,
    configDigest: "sha256:1ff8fced667c9392bead689e4f21b0b25c651e412b49e9f9555f238360206cc3",
    layerDigests: [
      "sha256:cd634f76ff9a99a24e560052ae4f268f8fe57c19fcc342046e368240db6e8173",
      "sha256:4afe25d69b77c45381208144ee3de3613c44edc81bb506af47583b1d6670e8f3",
    ],
    elfSha256: "sha256:169dfeb9240fb467933c799df2ccbef699180669d4c94757cc10b0ace42860d8",
    staticElfStructureVerified: true,
    databaseAuthenticated: false,
    runtimeIsolationVerified: false,
    imageSecurityVerified: false,
    localImageIdentityBound: true,
    retainedEvidenceRechecked: true,
    archiveRetained: true,
  };
  return {
    build: Buffer.from(JSON.stringify(build) + "\n"),
    archive: Buffer.from(JSON.stringify(archive) + "\n"),
  };
}

/** @param {string} [stdout] 合成命令输出 */
function ok(stdout = "") {
  return { status: 0, stdout, stderr: "" };
}

/** @param {import("node:test").TestContext} t 独立临时夹具 */
function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), "adui-capability-v3-plan-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const parent = join(root, ".artifacts");
  const directory = join(parent, "gateway-trust-native-capability-v3");
  mkdirSync(directory, { recursive: true });
  mkdirSync(join(root, "scripts"));
  mkdirSync(join(root, "deploy/docker"), { recursive: true });
  writeFileSync(join(root, "scripts/gateway-trust-db-native-capabilities-v3.c"), "合成源码");
  writeFileSync(
    join(root, "deploy/docker/Dockerfile.gateway-trust-native-capability-v3"),
    "合成配方",
  );
  for (const file of files) writeFileSync(join(directory, file), "合成原件");
  const value = receipts();
  writeFileSync(join(directory, "build-receipt.json"), value.build);
  writeFileSync(join(directory, "archive-receipt.json"), value.archive);
  writeFileSync(join(directory, "iid.txt"), imageId + "\n");
  /** @type {string[][]} 本次合成命令名册。 */
  const calls = [];
  /** @type {Parameters<typeof planCapabilityV3>[1]} 固定只读替身端口。 */
  const ports = {
    run(args, show, timeout) {
      assert.equal(show, false);
      assert.equal(timeout, 30000);
      calls.push(args);
      assert.equal(args[1], "ls");
      return ok();
    },
    fixedDirectory: (path) => path,
    readBounded(path, limit) {
      const bytes = readFileSync(path);
      assert.ok(bytes.length <= limit);
      return bytes;
    },
    reviewMaterials() {
      throw new Error("不应审核合成材料");
    },
    reviewArchive() {
      throw new Error("不应审核合成归档");
    },
    verifyHistory() {
      throw new Error("不应复验合成历史");
    },
    contract() {
      throw new Error("不应签发合成计划");
    },
  };
  return { root, parent, directory, calls, ports };
}

void test("V3 只读计划仅接受唯一固定确认且拒绝创建和启动参数", () => {
  requireV3PlanConfirmation([confirmation]);
  for (const args of [
    [],
    [confirmation, confirmation],
    ["--confirm-create-stopped-gateway-trust-native-capability-v3"],
    ["--confirm-run-gateway-trust-native-capability-selftest-v3"],
    [confirmation, imageId],
  ])
    assert.throws(() => requireV3PlanConfirmation(args), /唯一固定/u);
});

void test("真实 V3 非法 CLI 在加载宿主模块前退出并且不输出计划", () => {
  const path = fileURLToPath(
    new URL("./gateway-trust-db-native-capability-plan-v3.mjs", import.meta.url),
  );
  const result = spawnSync(process.execPath, [path, "--self-test"], {
    encoding: "utf8",
    timeout: 10000,
    shell: false,
  });
  assert.equal(result.error, undefined);
  assert.equal(result.status, 1);
  assert.equal(result.stdout, "");
  assert.match(result.stderr, /唯一固定 V3 只读计划确认/u);
});

void test("V3 两份实际回执投影保持原字段顺序和 LF 字节绑定", () => {
  const { build, archive } = receipts();
  const result = reviewV3ReceiptBytes(build, archive);
  assert.equal(build.length, 1676);
  assert.equal(archive.length, 2412);
  assert.equal(Object.keys(result.build).length, 27);
  assert.equal(Object.keys(result.archive).length, 39);
  assert.equal(result.archive.imageId, imageId);
  assert.equal(result.archive.archivePayloadVerified, true);
  assert.equal(result.archive.fixedImageVerified, false);
  assert.equal(result.archive.runtimeIsolationVerified, false);
  assert.equal(result.archive.productionAdmitted, false);
});

void test("V3 拒绝回执换行、字段、顺序、身份和准入篡改", () => {
  const { build, archive } = receipts();
  for (const value of [
    archive.subarray(0, archive.length - 1),
    Buffer.from(archive.toString().replace("\n", "\r\n")),
    Buffer.from(
      archive.toString().replace('"productionAdmitted":false', '"productionAdmitted":true'),
    ),
    Buffer.from(archive.toString().replace(imageId, "sha256:" + "0".repeat(64))),
    Buffer.from(
      JSON.stringify(Object.fromEntries(Object.entries(JSON.parse(archive.toString())).reverse())) +
        "\n",
    ),
    build,
  ])
    assert.throws(() => reviewV3ReceiptBytes(build, value), /原始字节漂移/u);
  assert.throws(() => reviewV3ReceiptBytes(archive, archive), /原始字节漂移/u);
});

void test("V3 名册仅查询固定四项且创建后只认可唯一新完整身份", () => {
  /** @type {string[][]} 固定观察命令。 */
  const calls = [];
  reviewV3PlanRoster((args, show, timeout) => {
    calls.push(args);
    assert.equal(show, false);
    assert.equal(timeout, 30000);
    return ok();
  });
  assert.deepEqual(calls, [
    ["container", "ls", "--all", "--quiet", "--no-trunc", "--filter", "name=^/" + name + "$"],
    ["container", "ls", "--all", "--quiet", "--no-trunc", "--filter", "label=" + scope],
    ["network", "ls", "--quiet", "--filter", "label=" + scope],
    ["volume", "ls", "--quiet", "--filter", "label=" + scope],
  ]);
  reviewV3PlanRoster((args) => ok(args[0] === "container" ? newId + "\n" : ""), newId);
});

void test("V3 名册拒绝旧身份、重复资源、非零退出及诊断正文", () => {
  for (const id of [
    "a",
    "b00efba55aad60ac8c16d49c52683696ac3c77d88e6656676748914fac48a5ef",
    "f161c21c4e2bf23da5fea61a0f63bb64f45b0be6d45baf2ff3a8c20e8ae3e8c7",
  ])
    assert.throws(
      () =>
        reviewV3PlanRoster(() => {
          throw new Error("不应查询");
        }, id),
      /完整新容器身份/u,
    );
  assert.throws(() => reviewV3PlanRoster(() => ok(newId + "\n")), /名册漂移/u);
  assert.throws(
    () => reviewV3PlanRoster(() => ok(newId + "\n" + newId + "\n"), newId),
    /名册漂移/u,
  );
  assert.throws(() => reviewV3PlanRoster(() => ({ ...ok(), status: 1 })), /名册观察/u);
  assert.throws(() => reviewV3PlanRoster(() => ({ ...ok(), stderr: "外部诊断" })), /名册观察/u);
  assert.throws(() => reviewV3PlanRoster(() => ok("a".repeat(1024 * 1024 + 1))), /名册观察/u);
});

void test("V3 引擎或安全选项不匹配时不读取候选实时镜像", () => {
  /** @type {string[][]} 本次观察命令。 */
  const calls = [];
  assert.throws(
    () =>
      reviewV3PlanHost((args) => {
        calls.push(args);
        return ok("合成宿主");
      }, Buffer.from("合成观察")),
    /引擎或安全选项漂移/u,
  );
  assert.deepEqual(calls, [
    ["info", "--format", "{{.ID}}"],
    ["info", "--format", "{{json .SecurityOptions}}"],
  ]);
});

void test("V3 后续证据目录存在则拒绝且不查询 Docker", (t) => {
  const { root, parent, ports, calls } = fixture(t);
  mkdirSync(join(parent, "gateway-trust-native-capability-stopped-review-v3"));
  assert.throws(() => planCapabilityV3(root, ports), /后续证据目录已存在/u);
  assert.equal(calls.length, 0);
});

void test("V3 六文件名册拒绝额外或缺失文件且不签发计划", (t) => {
  const { root, directory, ports } = fixture(t);
  const extra = join(directory, "extra.json");
  writeFileSync(extra, "合成额外文件");
  assert.throws(() => planCapabilityV3(root, ports), /六文件证据名册/u);
  rmSync(extra);
  rmSync(join(directory, "image.tar"));
  assert.throws(() => planCapabilityV3(root, ports), /六文件证据名册/u);
});

void test("V3 真实回执文本不能使合成归档与源码获得计划", (t) => {
  const { root, ports, calls } = fixture(t);
  assert.throws(() => planCapabilityV3(root, ports), /固定原件摘要漂移/u);
  assert.equal(calls.length, 4);
});
