import assert from "node:assert/strict";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  buildGatewayTrustNativeTool,
  readNativeToolBuildArchives,
  requireNativeToolBuildConfirmation,
} from "./gateway-trust-db-native-build-run.mjs";
import {
  nativeToolBootstrapArchives,
  nativeToolMaterialCommit,
} from "./gateway-trust-db-native-build.mjs";
import { reviewGatewayTrustNativeToolBuildReceipt } from "./gateway-trust-db-native-tool.mjs";

const confirm = "--confirm-build-gateway-trust-native-tool";
const target = "sha256:" + "a".repeat(64);
const config = "sha256:" + "b".repeat(64);
const descriptor = {
  digest: target,
  mediaType: "application/vnd.oci.image.manifest.v1+json",
  size: 200,
};
const builder =
  "Name: default\nDriver: docker\n\nNodes:\nName: default\nEndpoint: default\nStatus: running\n";
const encode = (value) => Buffer.from(JSON.stringify(value), "utf8");

function receipt(legacy = false) {
  const metadata = {
    "containerimage.digest": target,
    "containerimage.descriptor": { ...descriptor },
    ...(legacy ? { "containerimage.config.digest": config } : {}),
  };
  const inspect = {
    Id: legacy ? config : target,
    Descriptor: legacy ? null : { ...descriptor },
    Os: "linux",
    Architecture: "amd64",
    RootFS: { Type: "layers", Layers: ["sha256:" + "c".repeat(64)] },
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
  return { metadata, inspect, iid: inspect.Id };
}

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), "adui-native-run-test-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const directory = join(root, ".artifacts", "gateway-trust-native-tool");
  mkdirSync(directory, { recursive: true });
  const context = mkdtempSync(join(root, "adui-gateway-trust-native-"));
  const inputs = { directory, archives: new Map() };
  /** @type {typeof import("./gateway-trust-db-native-build.mjs").prepareGatewayTrustNativeToolBuildContext} 固定准备器的替身签名。 */
  const prepare = (_root, _archives) => ({
    context,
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
  });
  const f = receipt();
  const calls = [];
  const state = { builder, failBuild: false, badIid: false, failInspect: false, noMetadata: false };
  const run = (args, showOutput, timeout) => {
    calls.push({ args: Array.from(args), showOutput, timeout });
    if (args[0] === "buildx") return { status: 0, stdout: state.builder };
    if (args[0] === "build") {
      const metadataPath = args[args.indexOf("--metadata-file") + 1];
      const iidPath = args[args.indexOf("--iidfile") + 1];
      if (!state.noMetadata) writeFileSync(metadataPath, encode(f.metadata));
      writeFileSync(iidPath, state.badIid ? "任意镜像名称" : f.iid + "\n");
      return { status: state.failBuild ? 1 : 0, stdout: "合成构建输出" };
    }
    assert.deepEqual(args, ["image", "inspect", "--format", "{{json .}}", f.iid]);
    return { status: state.failInspect ? 1 : 0, stdout: JSON.stringify(f.inspect) };
  };
  return {
    root,
    directory,
    context,
    inputs,
    prepare,
    f,
    calls,
    state,
    run,
    build: () => buildGatewayTrustNativeTool(root, run, inputs, prepare),
  };
}

void test("唯一确认参数拒绝额外命令及环境覆盖", () => {
  requireNativeToolBuildConfirmation([confirm], {});
  for (const args of [[], ["--help"], [confirm, "--tag"], [confirm, confirm]]) {
    assert.throws(() => requireNativeToolBuildConfirmation(args, {}), /唯一固定确认参数/u);
  }
  for (const key of [
    "buildx_builder",
    "BUILDX_CONFIG",
    "BUILDKIT_HOST",
    "DOCKER_BUILDKIT",
    "BUILDX_METADATA_PROVENANCE",
    "BUILDX_NO_DEFAULT_ATTESTATIONS",
  ]) {
    assert.throws(
      () => requireNativeToolBuildConfirmation([confirm], { [key]: "合成覆盖" }),
      /拒绝外部构建器或证据覆盖/u,
    );
  }
});

void test("固定归档名册拒绝额外文件、链接和错误字节", (t) => {
  const f = fixture(t);
  const bootstrap = join(f.directory, "bootstrap");
  mkdirSync(bootstrap);
  assert.throws(() => readNativeToolBuildArchives(f.root), /固定归档名册/u);
  for (const { path } of nativeToolBootstrapArchives)
    writeFileSync(join(bootstrap, path), "伪造归档");
  assert.throws(() => readNativeToolBuildArchives(f.root), /完整性不匹配/u);
  writeFileSync(join(bootstrap, "额外文件"), "合成内容");
  assert.throws(() => readNativeToolBuildArchives(f.root), /固定归档名册/u);
  rmSync(join(bootstrap, "额外文件"));
  rmSync(bootstrap, { recursive: true });
  symlinkSync(f.context, bootstrap, "junction");
  assert.throws(() => readNativeToolBuildArchives(f.root), /固定目录身份/u);
});

void test("同次回执区分目标与配置摘要且不签发原始内容或准入证明", () => {
  for (const legacy of [false, true]) {
    const f = receipt(legacy);
    const result = reviewGatewayTrustNativeToolBuildReceipt(
      encode(f.metadata),
      encode(f.inspect),
      f.iid,
    );
    assert.equal(result.imageIdKind, legacy ? "CONFIG_DIGEST" : "TARGET_DESCRIPTOR");
    assert.equal(result.reportedConfigDigest, legacy ? config : null);
    assert.equal(result.localBuildReceiptMatched, true);
    for (const key of [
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
      assert.equal(result[key], false);
  }
});

void test("回执拒绝错误目标、显式空配置及本机身份漂移", () => {
  const f = receipt();
  assert.throws(
    () => reviewGatewayTrustNativeToolBuildReceipt(encode(f.metadata), encode(f.inspect), config),
    /本机身份/u,
  );
  f.metadata["containerimage.config.digest"] = null;
  assert.throws(
    () => reviewGatewayTrustNativeToolBuildReceipt(encode(f.metadata), encode(f.inspect), f.iid),
    /回执形状/u,
  );
  const g = receipt();
  assert.ok(g.inspect.Descriptor);
  g.inspect.Descriptor.size++;
  assert.throws(
    () => reviewGatewayTrustNativeToolBuildReceipt(encode(g.metadata), encode(g.inspect), g.iid),
    /本机身份/u,
  );
  const h = receipt(true);
  delete h.metadata["containerimage.config.digest"];
  assert.throws(
    () => reviewGatewayTrustNativeToolBuildReceipt(encode(h.metadata), encode(h.inspect), h.iid),
    /本机身份/u,
  );
  const i = receipt();
  i.inspect.Config.Env.push("PGPASSWORD=合成秘密");
  assert.throws(
    () => reviewGatewayTrustNativeToolBuildReceipt(encode(i.metadata), encode(i.inspect), i.iid),
    /环境白名单/u,
  );
});

void test("固定构建只执行预检构建检查并回收临时目录保留原始回执", (t) => {
  const f = fixture(t);
  const result = f.build();
  assert.equal(result.status, "GATEWAY_TRUST_NATIVE_TOOL_BUILD_RECEIPT_RECORDED");
  assert.equal(result.contextReclaimed, true);
  assert.equal(result.candidateImageRetained, true);
  assert.equal(result.containersCreated, false);
  assert.equal(result.buildMetadataBound, false);
  assert.equal(result.databaseWriteAdmitted, false);
  assert.deepEqual(
    f.calls.map(({ args }) => args[0]),
    ["buildx", "build", "image"],
  );
  const args = f.calls[1].args;
  assert.deepEqual(args.slice(0, 10), [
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
  ]);
  assert.ok(args.includes("HTTP_PROXY=") && args.includes("https_proxy="));
  assert.equal(args.at(-1), f.context);
  assert.ok(f.calls.every(({ showOutput }) => showOutput === false));
  assert.equal(existsSync(f.context), false);
  assert.equal(existsSync(args[args.indexOf("--metadata-file") + 1]), false);
  const retained = join(f.root, result.evidenceDirectory);
  assert.deepEqual(readFileSync(join(retained, "metadata.json")), encode(f.f.metadata));
  assert.deepEqual(readFileSync(join(retained, "inspect.json")), encode(f.f.inspect));
  assert.equal(result.evidenceFiles.length, 4);
});

void test("非内置或远程构建器在准备上下文之前拒绝", (t) => {
  for (const change of [
    builder.replace("Driver: docker", "Driver: docker-container"),
    builder.replace("Endpoint: default", "Endpoint: tcp://remote:2375"),
    builder + "Error: 合成异常\n",
    builder + "Name: extra\n",
  ]) {
    const f = fixture(t);
    f.state.builder = change;
    assert.throws(f.build, /默认内置构建器身份/u);
    assert.equal(f.calls.length, 1);
  }
});

void test("构建失败缺失回执非法标识及本机检查失败均停止并回收", (t) => {
  for (const key of ["failBuild", "noMetadata", "badIid", "failInspect"]) {
    const f = fixture(t);
    f.state[key] = true;
    assert.throws(f.build, /可信采集原生工具构建失败/u);
    assert.equal(existsSync(f.context), false);
    const args = f.calls[1].args;
    assert.equal(existsSync(args[args.indexOf("--iidfile") + 1]), false);
    assert.equal(f.calls.length, key === "failInspect" ? 3 : 2);
  }
});

void test("真实子进程非法参数在导入 Docker Runner 前拒绝", () => {
  const result = spawnSync(
    process.execPath,
    [
      fileURLToPath(new URL("./gateway-trust-db-native-build-run.mjs", import.meta.url)),
      confirm,
      "--tag",
    ],
    { encoding: "utf8", shell: false, timeout: 3000 },
  );
  assert.equal(result.status, 1);
  assert.equal(result.signal, null);
  assert.equal(result.stdout, "");
  assert.equal(result.stderr.trim(), "可信采集原生工具构建失败：需要唯一固定确认参数");
});
