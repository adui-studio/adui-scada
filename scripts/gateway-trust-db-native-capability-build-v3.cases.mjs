import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  recheckV3History,
  requireV3BuildConfirmation,
  reviewV3Absence,
  verifyFrozenV2Failure,
} from "./gateway-trust-db-native-capability-build-v3.mjs";

const build = "--confirm-build-gateway-trust-native-capability-v3";
const review = "--confirm-review-gateway-trust-native-capability-v3";
const name = "adui-scada-gateway-trust-native-capability-selftest-v3";
const label = "label=org.adui.scada.lab=gateway-trust-native-capability-selftest-v3";
const emptyDigest = "sha256:e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855";

/** 维护者实际提供的固定诊断投影，仅用于离线回归，不写入实际证据目录。 */
function observed() {
  return {
    status: "GATEWAY_TRUST_NATIVE_CAPABILITY_FAILURE_V2_OBSERVED",
    imageId: "sha256:aa590d3524bd337ad3bb527ea14df6c34ed565cf320c6929507ccf9d67b39a57",
    planSha256: "sha256:cbcbcc9aa3f4d56aa5b55ce4913633cc49ff5e402417bec54d831515ec514c49",
    containerId: "f161c21c4e2bf23da5fea61a0f63bb64f45b0be6d45baf2ff3a8c20e8ae3e8c7",
    inspectSha256: "sha256:1e038b235a3616517aa48d13cba905ecb465cfdf21c730a49e958f1e194efa55",
    stoppedReceiptSha256: "sha256:8a60770eb457634cc770c7c9543db44a917e221cf8e0920d2fdb7fcf355ec74c",
    attachObservationSha256:
      "sha256:deec4ac6446638ebdabc28ca64f74d1d909ed2cf79d62d63aa9213d885e404c3",
    attach: {
      cliExitCode: 3,
      cliError: false,
      elapsedMs: 1804,
      protocolMatched: false,
      stdoutSha256: emptyDigest,
      stdoutMatchesSuccessFrame: false,
    },
    container: {
      status: "exited",
      running: false,
      exitCode: 3,
      oomKilled: false,
      dead: false,
      startedAt: "2026-12-15T07:30:12.685181984Z",
      finishedAt: "2026-12-15T07:30:13.217900029Z",
      stateErrorPresent: false,
      stateErrorSha256: emptyDigest,
      inspectSha256: "sha256:f06e716c019289dfecc8440ca4bc44534e7c4fe54e1a66d234d0273f3e51a182",
      nativeExitStageCandidate: "运行身份",
    },
    logs: {
      cliExitCode: 0,
      cliError: false,
      stdoutBytes: 0,
      stderrBytes: 0,
      stdoutSha256: emptyDigest,
      stderrSha256: emptyDigest,
      stdoutMatchesAttach: true,
      successFrameMatched: false,
    },
    stable: true,
    diagnosticOnly: true,
    runtimeReceiptPresent: false,
    syntheticKernelCapabilitiesVerified: false,
    containerStartedByDiagnostic: false,
    executionAuthorized: false,
    databaseAccessed: false,
    productionAdmitted: false,
  };
}

/** @param {import("node:test").TestContext} t 独立临时目录回收 */
function temporary(t) {
  const root = mkdtempSync(join(tmpdir(), "adui-capability-v3-cases-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, ".artifacts"));
  return root;
}

const commands = [
  ["container", "ls", "--all", "--quiet", "--no-trunc", "--filter", "name=^/" + name + "$"],
  ["container", "ls", "--all", "--quiet", "--no-trunc", "--filter", label],
  ["network", "ls", "--quiet", "--filter", label],
  ["volume", "ls", "--quiet", "--filter", label],
];

void test("V3 仅接受两个独立固定确认并拒绝构建器环境覆盖", () => {
  assert.equal(requireV3BuildConfirmation([build], {}), "build");
  assert.equal(requireV3BuildConfirmation([review], {}), "review");
  for (const args of [
    [],
    [build, review],
    ["--self-test"],
    [build.slice(0, -3)],
    ["--confirm-run-gateway-trust-native-capability-selftest-v3"],
  ])
    assert.throws(() => requireV3BuildConfirmation(args, {}), /唯一固定/u);
  for (const key of [
    "buildx_builder",
    "BUILDX_CONFIG",
    "BUILDKIT_HOST",
    "DOCKER_BUILDKIT",
    "BUILDX_METADATA_PROVENANCE",
    "BUILDX_NO_DEFAULT_ATTESTATIONS",
    "BUILDX_GIT_INFO",
    "BUILDX_GIT_LABELS",
    "BUILDX_GIT_CHECK_DIRTY",
    "BUILDKIT_SYNTAX",
    "EXPERIMENTAL_BUILDKIT_SOURCE_POLICY",
  ])
    assert.throws(() => requireV3BuildConfirmation([build], { [key]: "合成" }), /外部构建器/u);
});

void test("真实 V3 非法入口在加载 Docker 依赖之前拒绝", () => {
  const path = fileURLToPath(
    new URL("./gateway-trust-db-native-capability-build-v3.mjs", import.meta.url),
  );
  const result = spawnSync(process.execPath, [path, "--self-test"], {
    encoding: "utf8",
    timeout: 10000,
    shell: false,
  });
  assert.equal(result.error, undefined);
  assert.equal(result.status, 1);
  assert.equal(result.stdout, "");
  assert.match(result.stderr, /唯一固定 V3 构建或归档确认/u);
});

void test("V3 仅接受原始失败投影并拒绝任意原件状态或成功标志漂移", () => {
  verifyFrozenV2Failure(observed());
  const exact = observed();
  for (const value of [
    null,
    { ...exact, extra: false },
    { ...exact, runtimeReceiptPresent: true },
    { ...exact, attachObservationSha256: emptyDigest },
    { ...exact, container: { ...exact.container, exitCode: 0 } },
    { ...exact, container: { ...exact.container, inspectSha256: emptyDigest } },
    { ...exact, logs: { ...exact.logs, stdoutBytes: 1 } },
    { ...exact, stable: false },
  ])
    assert.throws(() => verifyFrozenV2Failure(value), /失败投影漂移/u);
});

void test("V3 名册只查询固定名称及三类固定标签且预算一致", (t) => {
  const root = temporary(t);
  let count = 0;
  reviewV3Absence(root, (args, show, timeout) => {
    assert.deepEqual(args, commands[count++]);
    assert.equal(show, false);
    assert.equal(timeout, 30000);
    return { status: 0, stdout: "", stderr: "" };
  });
  assert.equal(count, commands.length);
});

void test("V3 名册任一残留、外部错误或超长结果均拒绝", (t) => {
  const root = temporary(t);
  for (const rejectedAt of [1, 2, 3, 4]) {
    let count = 0;
    assert.throws(
      () =>
        reviewV3Absence(root, () => ({
          status: 0,
          stdout: ++count === rejectedAt ? "合成资源" : "",
          stderr: "",
        })),
      /名册非空或观察失败/u,
    );
    assert.equal(count, rejectedAt);
  }
  for (const failure of [
    { status: 1, stdout: "", stderr: "" },
    { status: 0, stdout: "", stderr: "合成错误" },
    { status: null, stdout: "", stderr: "", error: new Error("合成错误") },
    { status: 0, stdout: " ".repeat(1024 * 1024 + 1), stderr: "" },
  ])
    assert.throws(() => reviewV3Absence(root, () => failure), /名册非空或观察失败/u);
});

void test("V3 后续证据路径存在时拒绝且不调用 Docker", (t) => {
  for (const name of [
    "gateway-trust-native-capability-stopped-review-v3",
    "gateway-trust-native-capability-runtime-review-v3",
  ]) {
    const root = temporary(t);
    writeFileSync(join(root, ".artifacts", name), "保留合成证据");
    assert.throws(
      () =>
        reviewV3Absence(root, () => {
          assert.fail("禁止查询 Docker");
        }),
      /后续证据目录已存在/u,
    );
  }
});

void test("V3 历史原件复验前后都检查名册并拒绝中途漂移", (t) => {
  const root = temporary(t);
  let count = 0;
  recheckV3History(
    root,
    (args) => {
      assert.deepEqual(args, commands[count++ % commands.length]);
      return { status: 0, stdout: "", stderr: "" };
    },
    () => {
      assert.equal(count, 4);
      return observed();
    },
  );
  assert.equal(count, 8);
  let calls = 0;
  assert.throws(
    () =>
      recheckV3History(
        root,
        () => {
          calls++;
          return { status: 0, stdout: "", stderr: "" };
        },
        () => ({ ...observed(), stable: false }),
      ),
    /失败投影漂移/u,
  );
  assert.equal(calls, 4);
  calls = 0;
  assert.throws(
    () =>
      recheckV3History(
        root,
        () => ({
          status: 0,
          stdout: ++calls === 5 ? "合成资源" : "",
          stderr: "",
        }),
        observed,
      ),
    /名册非空或观察失败/u,
  );
  assert.equal(calls, 5);
});
