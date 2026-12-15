import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import {
  planGatewayTrustCapabilityIsolation,
  recheckGatewayTrustCapabilityStoppedHost,
  requireGatewayTrustCapabilityIsolationConfirmation,
} from "./gateway-trust-db-native-capability-isolation.mjs";

/** @param {Buffer} bytes 合成原始字节 */
function sha(bytes) {
  return "sha256:" + createHash("sha256").update(bytes).digest("hex");
}

/** @param {import("node:test").TestContext} t 独立临时目录 @param {string} fault 固定合成故障 */
function fixture(t, fault = "") {
  const root = mkdtempSync(join(tmpdir(), "adui-capability-isolation-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const original = join(root, ".artifacts/gateway-trust-native-capability");
  const retained = original + "-retained-review";
  const source = Buffer.from("合成源码");
  const recipe = Buffer.from("合成配方");
  const metadata = Buffer.from('{"合成":true}');
  const inspect = Buffer.from('{"合成":"镜像"}\n');
  const archive = Buffer.from("合成归档");
  const iid = sha(Buffer.from("合成镜像身份"));
  const iidBytes = Buffer.from(iid + "\n");
  const expected = {
    imageId: iid,
    metadataSha256: sha(metadata),
    iidSha256: sha(iidBytes),
    inspectSha256: sha(inspect),
    archiveSha256: sha(archive),
    configDigest: sha(Buffer.from("合成配置")),
    elfSha256: sha(Buffer.from("合成载荷")),
    sourceSha256: sha(source),
    recipeSha256: sha(recipe),
  };
  const material = {
    sourceSha256: expected.sourceSha256,
    recipeSha256: expected.recipeSha256,
    sourceBlob: "合成源码标识",
    recipeBlob: "合成配方标识",
  };
  const audited = {
    imageId: iid,
    imageIdKind: "TARGET_DESCRIPTOR",
    targetDigest: iid,
    reportedConfigDigest: null,
    manifestDigest: iid,
    configDigest: expected.configDigest,
    archiveSha256: expected.archiveSha256,
    elfSha256: expected.elfSha256,
    metadataSha256: expected.metadataSha256,
    inspectSha256: expected.inspectSha256,
    archivePayloadVerified: true,
    staticElfStructureVerified: true,
    sourceAuthenticated: false,
    fixedImageVerified: false,
    productionAdmitted: false,
    containersCreated: false,
    actualCredentialAccessed: false,
    databaseAccessed: false,
    databaseAuthenticated: false,
    runtimeIsolationVerified: false,
    imageSecurityVerified: false,
    startupAdmitted: false,
    status: "GATEWAY_TRUST_NATIVE_CAPABILITY_ARCHIVE_REVIEWED",
  };
  const receipt = Buffer.from(
    JSON.stringify({
      ...material,
      ...audited,
      status: "GATEWAY_TRUST_NATIVE_CAPABILITY_RETAINED_ARCHIVE_REVIEWED",
      evidenceDirectory: ".artifacts/gateway-trust-native-capability-retained-review",
      originalMetadataSha256: expected.metadataSha256,
      originalIidFileSha256: expected.iidSha256,
      originalObservationInspectSha256: expected.inspectSha256,
      originalBuildReceiptPresent: false,
      originalBuildInspectPresent: false,
      historicalBuildReceiptRestored: false,
      originalContextReclaimVerified: false,
      localImageIdentityBound: true,
      retainedEvidenceRechecked: true,
      archiveRetained: true,
    }) + "\n",
  );
  for (const path of [original, retained, join(root, "scripts"), join(root, "deploy/docker")])
    mkdirSync(path, { recursive: true });
  const sourcePath = join(root, "scripts/gateway-trust-db-native-capabilities.c");
  const recipePath = join(root, "deploy/docker/Dockerfile.gateway-trust-native-capability");
  const receiptPath = join(retained, "retained-archive-receipt.json");
  writeFileSync(sourcePath, source);
  writeFileSync(recipePath, recipe);
  writeFileSync(join(original, "metadata.json"), metadata);
  writeFileSync(join(original, "iid.txt"), iidBytes);
  writeFileSync(join(retained, "observed-inspect.json"), inspect);
  writeFileSync(join(retained, "image.tar"), archive);
  writeFileSync(receiptPath, receipt);
  /** @type {string[][]} 记录只读调用顺序 */
  const calls = [];
  let inspections = 0;
  let engines = 0;
  let reviews = 0;
  const ports = {
    /** @param {string} path 固定测试目录 */
    fixedDirectory(path) {
      assert.equal(lstatSync(path).isDirectory(), true);
      return path;
    },
    /** @param {string} path 固定测试文件 @param {number} limit 读取上限 */
    readBounded(path, limit) {
      const stat = lstatSync(path);
      assert.ok(stat.isFile() && stat.nlink === 1 && stat.size > 0 && stat.size <= limit);
      return readFileSync(path);
    },
    /** @param {Buffer} actualSource 合成源码 @param {Buffer} actualRecipe 合成配方 */
    reviewMaterials(actualSource, actualRecipe) {
      assert.deepEqual(actualSource, source);
      assert.deepEqual(actualRecipe, recipe);
      return material;
    },
    /** @param {Buffer} actualArchive 合成归档 @param {Buffer} actualMetadata 合成元数据 @param {Buffer} actualInspect 合成镜像 @param {string} actualIid 合成标识 */
    reviewArchive(actualArchive, actualMetadata, actualInspect, actualIid) {
      reviews++;
      assert.deepEqual(actualArchive, archive);
      assert.deepEqual(actualMetadata, metadata);
      assert.deepEqual(actualInspect, inspect);
      assert.equal(actualIid, iid);
      if (fault === "archive-rejected") throw new Error("不可公开合成诊断");
      return fault === "admission-drift" ? { ...audited, startupAdmitted: true } : audited;
    },
    /** @param {string[]} args 固定只读命令 @param {boolean} showOutput 是否显示原始输出 @param {number} timeout 查询截止 */
    run(args, showOutput, timeout) {
      calls.push(args);
      assert.equal(showOutput, false);
      assert.equal(timeout, 30000);
      let stdout = "";
      if (args[0] === "info" && args[2] === "{{.ID}}") {
        engines++;
        stdout = fault === "engine-drift" && engines === 2 ? "second-engine\n" : "fixed-engine\n";
      } else if (args[0] === "info" && args[2] === "{{json .SecurityOptions}}") {
        stdout =
          fault === "seccomp-missing"
            ? '["name=cgroupns"]'
            : fault === "seccomp-custom"
              ? '["name=seccomp,profile=custom"]'
              : '["name=seccomp,profile=builtin","name=cgroupns"]';
      } else if (args[0] === "image") {
        assert.deepEqual(args, ["image", "inspect", "--format", "{{json .}}", iid]);
        inspections++;
        stdout =
          (fault === "image-drift" && inspections === 1) ||
          (fault === "image-after-drift" && inspections === 2)
            ? "合成漂移"
            : inspect.toString("utf8");
      } else {
        const allowed = [
          [
            "container",
            "ls",
            "--all",
            "--quiet",
            "--no-trunc",
            "--filter",
            "name=^/adui-scada-gateway-trust-native-capability-selftest$",
          ],
          [
            "container",
            "ls",
            "--all",
            "--quiet",
            "--no-trunc",
            "--filter",
            "label=org.adui.scada.lab=gateway-trust-native-capability-selftest",
          ],
          [
            "network",
            "ls",
            "--quiet",
            "--filter",
            "label=org.adui.scada.lab=gateway-trust-native-capability-selftest",
          ],
          [
            "volume",
            "ls",
            "--quiet",
            "--filter",
            "label=org.adui.scada.lab=gateway-trust-native-capability-selftest",
          ],
        ];
        assert.ok(allowed.some((value) => JSON.stringify(value) === JSON.stringify(args)));
        if (fault === "residual-name" && args.at(-1)?.startsWith("name=")) stdout = "合成残留";
        if (
          fault === "residual-label" &&
          args[0] === "container" &&
          args.at(-1)?.startsWith("label=")
        )
          stdout = "合成残留";
        if (fault === "residual-network" && args[0] === "network") stdout = "合成残留";
        if (fault === "residual-volume" && args[0] === "volume") stdout = "合成残留";
        if (fault === "file-drift" && args[0] === "volume" && engines === 2)
          writeFileSync(receiptPath, Buffer.from("合成漂移"));
      }
      return { status: fault === "query-failed" ? 1 : 0, stdout };
    },
  };
  return {
    root,
    original,
    retained,
    sourcePath,
    recipePath,
    receiptPath,
    expected,
    ports,
    calls,
    receipt,
    reviews: () => reviews,
    plan: () => planGatewayTrustCapabilityIsolation(root, ports, expected),
  };
}

void test("隔离计划只复验原件并查询两次固定资源空基线，不签发执行授权", (t) => {
  const f = fixture(t);
  const result = f.plan();
  assert.equal(result.status, "GATEWAY_TRUST_NATIVE_CAPABILITY_ISOLATION_PLAN");
  assert.equal(result.archiveReverified, true);
  assert.equal(result.retainedReceiptSha256, sha(f.receipt));
  assert.match(result.planSha256, /^sha256:[0-9a-f]{64}$/u);
  assert.equal(result.contract.network, "none");
  assert.equal(result.contract.pidNamespace, "private");
  assert.equal(result.contract.ipc, "none");
  assert.equal(result.contract.readOnlyRoot, true);
  assert.deepEqual(result.contract.capDrop, ["ALL"]);
  assert.equal(result.contract.noNewPrivileges, true);
  assert.equal(result.contract.seccomp, "builtin");
  assert.deepEqual(result.contract.binds, []);
  assert.deepEqual(result.contract.volumes, []);
  assert.deepEqual(result.contract.devices, []);
  assert.deepEqual(result.contract.environmentOverrides, []);
  assert.equal(result.contract.tmpfs.options, "rw,nosuid,nodev,noexec,size=1m,mode=1777");
  assert.equal(result.executionAuthorized, false);
  assert.equal(result.containersCreated, false);
  assert.equal(result.containersStarted, false);
  assert.equal(result.fixedImageVerified, false);
  assert.equal(result.sourceAuthenticated, false);
  assert.equal(result.runtimeIsolationVerified, false);
  assert.equal(result.productionAdmitted, false);
  assert.equal(f.reviews(), 1);
  assert.equal(f.calls.length, 14);
  assert.deepEqual(f.calls.slice(0, 7), f.calls.slice(7));
  assert.deepEqual(readFileSync(f.receiptPath), f.receipt);
  assert.equal(readdirSync(f.original).length, 2);
  assert.equal(readdirSync(f.retained).length, 3);
  assert.equal(f.plan().planSha256, result.planSha256);
});

void test("隔离计划拒绝已验收材料和归档原始摘要漂移且不查询 Docker", (t) => {
  for (const name of ["sourcePath", "recipePath"]) {
    const f = fixture(t);
    writeFileSync(name === "sourcePath" ? f.sourcePath : f.recipePath, "合成篡改");
    assert.throws(f.plan, /原件摘要漂移/u);
    assert.equal(f.calls.length, 0);
  }
  const f = fixture(t);
  writeFileSync(join(f.retained, "image.tar"), "合成篡改");
  assert.throws(f.plan, /原件摘要漂移/u);
  assert.equal(f.calls.length, 0);
});

void test("隔离计划拒绝额外证据和非原始回执字节且不查询 Docker", (t) => {
  const extra = fixture(t);
  writeFileSync(join(extra.original, "build-receipt.json"), "{}");
  assert.throws(extra.plan, /保留证据名册/u);
  assert.equal(extra.calls.length, 0);
  const receipt = fixture(t);
  writeFileSync(receipt.receiptPath, Buffer.concat([receipt.receipt, Buffer.from("\n")]));
  assert.throws(receipt.plan, /保留归档回执复验/u);
  assert.equal(receipt.calls.length, 0);
});

void test("隔离计划拒绝原审核器异常及任何准入漂移并脱敏", (t) => {
  for (const fault of ["archive-rejected", "admission-drift"]) {
    const f = fixture(t, fault);
    assert.throws(f.plan, /归档复验|归档身份或准入边界/u);
    assert.equal(f.calls.length, 0);
  }
});

void test("隔离计划拒绝当前镜像首次或末次查询漂移", (t) => {
  for (const fault of ["image-drift", "image-after-drift"]) {
    const f = fixture(t, fault);
    assert.throws(f.plan, /当前候选镜像身份漂移/u);
  }
});

void test("隔离计划拒绝非内置 seccomp、本机查询失败及引擎漂移", (t) => {
  for (const fault of ["seccomp-missing", "seccomp-custom", "query-failed", "engine-drift"]) {
    const f = fixture(t, fault);
    assert.throws(f.plan, /内置 seccomp 未确认|Docker 只读查询|引擎或安全选项漂移/u);
  }
});

void test("隔离计划拒绝专用名称及标签的容器、网络和卷残留", (t) => {
  for (const fault of ["residual-name", "residual-label", "residual-network", "residual-volume"]) {
    const f = fixture(t, fault);
    assert.throws(f.plan, /实验资源残留/u);
  }
});

void test("隔离计划拒绝末次宿主观察后的原件漂移", (t) => {
  const f = fixture(t, "file-drift");
  assert.throws(f.plan, /保留原件观察期间变化/u);
  assert.equal(f.calls.length, 14);
});

void test("真实 CLI 只接受固定只读确认，不接受启动或附加参数", () => {
  const confirmation = "--confirm-plan-gateway-trust-native-capability-isolation";
  assert.doesNotThrow(() => requireGatewayTrustCapabilityIsolationConfirmation([confirmation]));
  for (const args of [[], ["--confirm-start"], [confirmation, "--image"]]) {
    assert.throws(
      () => requireGatewayTrustCapabilityIsolationConfirmation(args),
      /唯一固定只读计划确认参数/u,
    );
    const result = spawnSync(
      process.execPath,
      [
        fileURLToPath(
          new URL("./gateway-trust-db-native-capability-isolation.mjs", import.meta.url),
        ),
        ...args,
      ],
      { encoding: "utf8", timeout: 10000 },
    );
    assert.equal(result.error, undefined);
    assert.equal(result.status, 1);
    assert.equal(result.stdout, "");
    assert.match(result.stderr, /唯一固定只读计划确认参数/u);
  }
});

/** @param {ReturnType<typeof fixture>} f 原隔离计划夹具 @param {string} fault 固定创建后观察故障 */
function stoppedHost(f, fault = "") {
  const id = "a".repeat(64);
  let volumes = 0;
  const ports = {
    ...f.ports,
    /** @param {string[]} args 固定观察命令 @param {boolean} show 是否回显 @param {number} timeout 查询截止 */
    run(args, show, timeout) {
      const result = f.ports.run(args, show, timeout);
      if (args[0] === "container") {
        const isName = args.at(-1)?.startsWith("name=");
        if (fault === "name" && isName) return { ...result, stdout: "" };
        if (fault === "label" && !isName) return { ...result, stdout: id + "\n" + "b".repeat(64) };
        return { ...result, stdout: id + "\n" };
      }
      if (fault === "network" && args[0] === "network") return { ...result, stdout: "残留" };
      if (args[0] === "volume") {
        volumes++;
        if (fault === "volume") return { ...result, stdout: "残留" };
        if (fault === "drift" && volumes === 2) writeFileSync(f.receiptPath, "变化");
      }
      return result;
    },
  };
  return () => recheckGatewayTrustCapabilityStoppedHost(f.root, ports, id, f.expected);
}

void test("创建后原只读审核只接受唯一同次容器且双次复验原件与本机身份", (t) => {
  const f = fixture(t);
  const plan = f.plan();
  const report = stoppedHost(f)();
  assert.deepEqual(report, {
    imageId: plan.imageId,
    archiveSha256: plan.archiveSha256,
    elfSha256: plan.elfSha256,
    observedInspectSha256: plan.observedInspectSha256,
    retainedReceiptSha256: plan.retainedReceiptSha256,
    engineIdSha256: plan.engineIdSha256,
    securityOptionsSha256: plan.securityOptionsSha256,
  });
  assert.equal(f.calls.length, 28);
  assert.equal(f.reviews(), 2);
});

void test("创建后原只读审核拒绝容器名册不一致及专用网络卷残留", (t) => {
  for (const fault of ["name", "label", "network", "volume"]) {
    const f = fixture(t);
    assert.throws(stoppedHost(f, fault), /资源名册漂移/u);
  }
});

void test("创建后原只读审核拒绝末次原件漂移及不完整容器身份", (t) => {
  const f = fixture(t);
  assert.throws(
    () => recheckGatewayTrustCapabilityStoppedHost(f.root, f.ports, "invalid", f.expected),
    /完整容器身份/u,
  );
  assert.equal(f.calls.length, 0);
  assert.throws(stoppedHost(f, "drift"), /保留原件观察期间变化/u);
});
