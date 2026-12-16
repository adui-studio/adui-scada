import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { createGatewayTrustRetainedAuthRegistry } from "./gateway-trust-db-retained-auth-state.mjs";
import {
  buildGatewayTrustRetainedCredentialMetadataArgs,
  verifyGatewayTrustRetainedCredentialMetadataCandidate,
} from "./gateway-trust-db-retained-credential-metadata.mjs";
import {
  assertGatewayTrustRetainedCredentialObservationReport,
  assertGatewayTrustRetainedCredentialObservationRequest,
  createGatewayTrustRetainedCredentialObservationReader,
} from "./gateway-trust-db-retained-credential-observation.mjs";

const confirmations = [
  "--observe-retained-credential-metadata",
  "--confirm-metadata-only-no-database-access",
];
const args = buildGatewayTrustRetainedCredentialMetadataArgs();
const time = "2026-12-14 07:38:32.555813376 +0000";
const output = [
  "GATEWAY_TRUST_RETAINED_CREDENTIAL_METADATA_V1",
  "57|0:26|rw,nosuid,nodev,noexec,relatime",
  "tmpfs|4096|16",
  "41ed|0|0|2|40|0:25|12|" + time + "|" + time,
  "41c0|999|999|2|80|0:26|1|" + time + "|" + time,
  "8180|999|999|1|117|0:26|3|" + time + "|" + time,
  "",
].join("\n");
const failure = {
  message: "可信采集实际凭据元数据观察失败；保留现场，禁止重试",
};

void test("实际观察必须独立确认且只允许固定 Windows 请求", () => {
  assert.doesNotThrow(() =>
    assertGatewayTrustRetainedCredentialObservationRequest(confirmations, "win32"),
  );
  for (const request of [
    [],
    [confirmations[0]],
    [...confirmations, "--extra"],
    [...confirmations].reverse(),
    ["--confirm-bootstrap-gateway-trust-dual-database"],
  ]) {
    assert.throws(
      () => assertGatewayTrustRetainedCredentialObservationRequest(request, "win32"),
      /独立固定确认/u,
    );
  }
  for (const platform of ["linux", "darwin"]) {
    assert.throws(
      () => assertGatewayTrustRetainedCredentialObservationRequest(confirmations, platform),
      /Windows 本机环境/u,
    );
  }
});

void test("实际观察原报告拒绝自报摘要、空输入、超限和不匹配字节", () => {
  for (const original of [
    undefined,
    "sha256:" + "a".repeat(64),
    Buffer.alloc(0),
    Buffer.alloc(2 * 1024 * 1024 + 1),
    Buffer.from("模拟敏感诊断"),
  ]) {
    assert.throws(() => assertGatewayTrustRetainedCredentialObservationReport(original), {
      message: "可信采集实际凭据元数据观察原构建报告不一致",
    });
  }
});

void test("实际读取端口只执行两次原固定参数且不继承输出", () => {
  let calls = 0;
  const read = createGatewayTrustRetainedCredentialObservationReader((command, show, budget) => {
    calls++;
    assert.deepEqual(command, args);
    assert.equal(show, false);
    assert.equal(budget, 5000);
    return { status: 0, stdout: output, stderr: "" };
  });
  assert.deepEqual(read(args, 5000), { status: 0, stdout: output });
  assert.deepEqual(read(args, 5000), { status: 0, stdout: output });
  assert.throws(() => read(args, 5000), failure);
  assert.equal(calls, 2);
});

void test("错误命令、目标、预算或额外参数在执行前封闭读取端口", () => {
  for (const command of [
    ["exec", "其他容器"],
    [...args, "--extra"],
    args.map((item, index) => (index === 3 ? "a".repeat(64) : item)),
  ]) {
    let calls = 0;
    const read = createGatewayTrustRetainedCredentialObservationReader(() => {
      calls++;
      return { status: 0, stdout: output, stderr: "" };
    });
    assert.throws(() => read(command, 5000), failure);
    assert.throws(() => read(args, 5000), failure);
    assert.equal(calls, 0);
  }
  let calls = 0;
  const read = createGatewayTrustRetainedCredentialObservationReader(() => {
    calls++;
    return { status: 0, stdout: output, stderr: "" };
  });
  assert.throws(() => read(args, 5001), failure);
  assert.throws(() => read(args, 5000), failure);
  assert.equal(calls, 0);
});

void test("实际传输非零、超时、异常、诊断及超限输出均拒绝且不重试", () => {
  for (const patch of [
    { status: 1 },
    { status: null, error: new Error("模拟敏感诊断") },
    { error: new Error("模拟敏感诊断") },
    { stderr: "模拟敏感诊断" },
    { stdout: "a".repeat(2049) },
    { stdout: "中".repeat(700) },
  ]) {
    let calls = 0;
    const read = createGatewayTrustRetainedCredentialObservationReader(() => {
      calls++;
      return { status: 0, stdout: output, stderr: "", ...patch };
    });
    assert.throws(() => read(args, 5000), failure);
    assert.throws(() => read(args, 5000), failure);
    assert.equal(calls, 1);
  }
  const read = createGatewayTrustRetainedCredentialObservationReader(() => {
    throw new Error("模拟敏感诊断");
  });
  assert.throws(() => read(args, 5000), failure);
  assert.throws(() => read(args, 5000), failure);
});

void test("固定执行端口复用原宿主六读与真实审核器，替身不提升实际准入标志", () => {
  for (const drift of [false, true]) {
    const host = createGatewayTrustRetainedAuthRegistry();
    const counts = { host: 0, reads: 0 };
    /** @type {import("./gateway-trust-db-retained-credential-observation.mjs").ObservationRun} 固定命令替身。 */
    const run = (command, show, budget) => {
      assert.equal(counts.host, 4);
      assert.deepEqual(command, args);
      assert.equal(show, false);
      assert.equal(budget, 5000);
      counts.reads++;
      return { status: 0, stdout: output, stderr: "" };
    };
    const record = host.register(run, () =>
      ++counts.host > 4 && drift ? "b".repeat(64) : "a".repeat(64),
    );
    const read = createGatewayTrustRetainedCredentialObservationReader(run);
    const verify = () =>
      verifyGatewayTrustRetainedCredentialMetadataCandidate(
        (port, original) => host.beginCluster(port, original),
        run,
        record,
        read,
      );
    if (drift) {
      assert.throws(verify, /末次宿主复核失败/u);
    } else {
      const report = verify();
      assert.equal(report.credentialMetadataMatched, true);
      assert.equal(report.actualCredentialMetadataVerified, false);
      assert.equal(report.credentialContentsRead, false);
      assert.equal(report.databaseAccessed, false);
      assert.equal(report.productionAdmitted, false);
    }
    assert.deepEqual(counts, { host: 6, reads: 2 });
    assert.throws(verify, /宿主消费失败/u);
  }
});

void test("真实入口子进程拒绝缺少确认和额外参数，未进入原报告或 Docker 装配", () => {
  const script = fileURLToPath(
    new URL("./gateway-trust-db-retained-credential-observation-cli.mjs", import.meta.url),
  );
  const requests = [[], [...confirmations, "--extra"]];
  if (process.platform !== "win32") requests.push(confirmations);
  for (const request of requests) {
    const result = spawnSync(process.execPath, [script, ...request], {
      encoding: "utf8",
      input: "模拟敏感诊断",
      timeout: 10000,
    });
    assert.equal(result.error, undefined);
    assert.equal(result.status, 1);
    assert.equal(result.stdout, "");
    assert.equal(
      result.stderr,
      "可信采集实际凭据元数据观察未执行：需要独立固定确认及 Windows 本机环境\n",
    );
  }
});
