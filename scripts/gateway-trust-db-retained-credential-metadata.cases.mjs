import assert from "node:assert/strict";
import test from "node:test";
import { gatewayTrustBootstrap as bootstrap } from "./gateway-trust-db-bootstrap.mjs";
import {
  createGatewayTrustRetainedAuthRegistry,
  gatewayTrustRetainedAuthTarget as target,
} from "./gateway-trust-db-retained-auth-state.mjs";
import {
  buildGatewayTrustRetainedCredentialMetadataArgs,
  verifyGatewayTrustRetainedCredentialMetadataCandidate,
} from "./gateway-trust-db-retained-credential-metadata.mjs";

const fingerprint = "a".repeat(64);
const time = "2026-12-14 07:38:32.555813376 +0000";
const header = "GATEWAY_TRUST_RETAINED_CREDENTIAL_METADATA_V1";
const mount = "57|0:26|rw,nosuid,nodev,noexec,relatime";
const filesystem = "tmpfs|4096|16";
const parent = "41ed|0|0|2|40|0:25|12|" + time + "|" + time;
const directory = "41c0|999|999|2|80|0:26|1|" + time + "|" + time;
const file = "8180|999|999|1|117|0:26|3|" + time + "|" + time;
const output = [header, mount, filesystem, parent, directory, file, ""].join("\n");
const metadataError = {
  message: "可信采集凭据元数据候选核验失败；保留现场，禁止重试",
};
const hostError = {
  message: "可信采集凭据元数据候选宿主消费失败；保留现场，禁止重试",
};
const finalError = {
  message: "可信采集凭据元数据候选末次宿主复核失败；保留现场，禁止重试",
};

/** @param {(count: number) => {status: number | null, stdout: string, error?: unknown}} read 固定输出替身。 @param {(count: number) => string} readHost 宿主读取替身。 */
function fixture(read = () => ({ status: 0, stdout: output }), readHost = () => fingerprint) {
  const host = createGatewayTrustRetainedAuthRegistry();
  const run = () => {
    throw new Error("不允许调用真实执行端口");
  };
  const counts = { host: 0, metadata: 0 };
  const record = host.register(run, () => readHost(++counts.host));
  /** @param {unknown} [original] 原宿主记录或负向替身。 @param {Parameters<typeof host.beginCluster>[0]} [port] 原宿主端口或错误端口。 */
  function verify(original = record, port = run) {
    return verifyGatewayTrustRetainedCredentialMetadataCandidate(
      (current, saved) => host.beginCluster(current, saved),
      port,
      original,
      (args, budget) => {
        counts.metadata++;
        assert.equal(counts.host, 4);
        assert.equal(Object.isFrozen(args), true);
        assert.deepEqual(args, buildGatewayTrustRetainedCredentialMetadataArgs());
        assert.equal(budget, 5000);
        return read(counts.metadata);
      },
    );
  }
  return { verify, counts, host, run, record };
}

void test("固定元数据观察参数仅绑定原数据库容器及安装身份文件", () => {
  const args = buildGatewayTrustRetainedCredentialMetadataArgs();
  assert.equal(Object.isFrozen(args), true);
  assert.deepEqual(args.slice(0, -1), [
    "exec",
    "--user",
    "999:999",
    target.databaseId,
    "/usr/bin/env",
    "-i",
    "PATH=/usr/bin:/bin",
    "LC_ALL=C",
    "TZ=UTC0",
    "/bin/bash",
    "--noprofile",
    "--norc",
    "-c",
  ]);
  const program = args.at(-1);
  assert.ok(program);
  assert.ok(program.includes(bootstrap.secretDirectory + "/" + bootstrap.owner + ".pgpass"));
  assert.ok(!program.includes(bootstrap.inspector));
  assert.ok(program.includes("done < /proc/self/mountinfo"));
  assert.ok(program.includes("/usr/bin/stat -c"));
  assert.ok(program.includes('! -L "$owner_file"'));
  assert.ok(!program.includes('"$owner_file" >'));
  assert.ok(!program.includes('< "$owner_file"'));
  assert.ok(!program.includes("psql"));
  assert.equal(
    Buffer.byteLength("127.0.0.1:5432:" + bootstrap.database + ":" + bootstrap.owner + ":") + 44,
    117,
  );
});

void test("宿主六次读取及元数据双读后只返回冻结诊断且原记录不可恢复", () => {
  const f = fixture();
  const report = f.verify();
  assert.deepEqual(f.counts, { host: 6, metadata: 2 });
  assert.equal(Object.isFrozen(report), true);
  assert.equal(report.credentialMetadataMatched, true);
  assert.equal(report.metadataReadCount, 2);
  assert.equal(report.registrationConsumed, true);
  assert.equal(report.diagnosticOnly, true);
  assert.equal(report.hostFingerprint, fingerprint);
  for (const value of [
    report.actualCredentialMetadataVerified,
    report.credentialContentsRead,
    report.credentialContentVerified,
    report.credentialAccessAdmitted,
    report.atomicOpenVerified,
    report.clusterIdentityVerified,
    report.databaseAccessed,
    report.databaseAuthenticated,
    report.databaseWritten,
    report.databaseBackendsReclaimed,
    report.reusableSession,
    report.startupAdmitted,
    report.databaseAdmissionPassed,
    report.planAdmitted,
    report.databaseWriteAdmitted,
    report.productionAdmitted,
  ])
    assert.equal(value, false);
  const serialized = JSON.stringify(report);
  assert.ok(!serialized.includes("0:26"));
  assert.ok(!serialized.includes(time));
  assert.ok(!serialized.includes("117"));
  assert.ok(!serialized.includes(bootstrap.secretDirectory));
  assert.throws(() => f.verify(), hostError);
  assert.throws(() => f.host.consume(f.run, f.record), /缺失、已消费或来源不一致/u);
  assert.deepEqual(f.counts, { host: 6, metadata: 2 });
});

void test("挂载容量、安全标记、设备与路径层级元数据异常均拒绝", () => {
  const changes = [
    mount.replace("rw,", "ro,"),
    mount.replace(",nosuid", ""),
    mount.replace(",nodev", ""),
    mount.replace(",noexec", ""),
    mount + ",rw",
    mount + ",未知标记",
    mount.replace("0:26", "0:27"),
  ];
  for (const changed of changes) {
    const f = fixture(() => ({ status: 0, stdout: output.replace(mount, changed) }));
    assert.throws(() => f.verify(), metadataError);
    assert.deepEqual(f.counts, { host: 6, metadata: 1 });
  }
  for (const [original, changed] of [
    [filesystem, "ext2/ext3|4096|16"],
    [filesystem, "tmpfs|4096|17"],
    [filesystem, "tmpfs|4096|0"],
    [parent, parent.replace("41ed|", "41ff|")],
    [parent, parent.replace("|0|0|", "|999|0|")],
    [parent, parent.replace("0:25", "0:26")],
    [parent, parent.replace("41ed|", "a1ff|")],
  ]) {
    const f = fixture(() => ({ status: 0, stdout: output.replace(original, changed) }));
    assert.throws(() => f.verify(), metadataError);
    assert.deepEqual(f.counts, { host: 6, metadata: 1 });
  }
});

void test("凭据文件类型、属主、权限、硬链接、长度与设备异常拒绝", () => {
  for (const [original, changed] of [
    [directory, directory.replace("41c0|", "41ed|")],
    [directory, directory.replace("41c0|", "a1ff|")],
    [directory, directory.replace("|999|999|", "|0|999|")],
    [directory, directory.replace("|999|999|", "|999|0|")],
    [directory, directory.replace("0:26", "0:25")],
    [file, file.replace("8180|", "a1ff|")],
    [file, file.replace("8180|", "1180|")],
    [file, file.replace("8180|", "81a4|")],
    [file, file.replace("|999|999|", "|0|999|")],
    [file, file.replace("|999|999|", "|999|0|")],
    [file, file.replace("|1|117|", "|2|117|")],
    [file, file.replace("|1|117|", "|1|116|")],
    [file, file.replace("0:26", "0:25")],
    [file, file.replace("|3|", "|1|")],
  ]) {
    const f = fixture(() => ({ status: 0, stdout: output.replace(original, changed) }));
    assert.throws(() => f.verify(), metadataError);
    assert.deepEqual(f.counts, { host: 6, metadata: 1 });
  }
});

void test("额外字段、非零退出、读取异常及非法输出均脱敏拒绝", () => {
  for (const result of [
    { status: 1, stdout: output },
    { status: null, stdout: output },
    { status: 0, stdout: output, error: new Error("模拟敏感诊断") },
    { status: 0, stdout: output + "模拟敏感诊断\n" },
    { status: 0, stdout: output.replace(header, "错误标记") },
    { status: 0, stdout: output.slice(0, -1) },
    { status: 0, stdout: output.replace("|3|", "|03|") },
    { status: 0, stdout: output.replace(time, "非法时间") },
    { status: 0, stdout: "a".repeat(2049) + "\n" },
  ]) {
    const f = fixture(() => result);
    assert.throws(() => f.verify(), metadataError);
    assert.throws(() => f.verify(), hostError);
    assert.deepEqual(f.counts, { host: 6, metadata: 1 });
  }
  const f = fixture(() => {
    throw new Error("模拟敏感诊断");
  });
  assert.throws(() => f.verify(), metadataError);
  assert.deepEqual(f.counts, { host: 6, metadata: 1 });
});

void test("两次合法但不同的挂载、inode 或纳秒时间投影拒绝", () => {
  for (const changed of [
    output.replace("57|0:26", "58|0:26"),
    output.replace("|3|", "|4|"),
    output.replace(time, "2026-12-14 07:38:32.555813377 +0000"),
  ]) {
    const f = fixture((count) => ({ status: 0, stdout: count === 1 ? output : changed }));
    assert.throws(() => f.verify(), metadataError);
    assert.deepEqual(f.counts, { host: 6, metadata: 2 });
  }
});

void test("伪造登记、错误端口及前置宿主漂移在观察前拒绝", () => {
  const f = fixture();
  assert.throws(() => f.verify({ ...f.record }), hostError);
  assert.throws(() => f.verify(JSON.parse(JSON.stringify(f.record))), hostError);
  assert.throws(() => f.verify(f.record, () => ({ status: 0, stdout: "" })), hostError);
  assert.throws(() => f.verify(), hostError);
  assert.deepEqual(f.counts, { host: 2, metadata: 0 });
  const drift = fixture(
    () => ({ status: 0, stdout: output }),
    (count) => (count <= 2 ? fingerprint : "b".repeat(64)),
  );
  assert.throws(() => drift.verify(), hostError);
  assert.deepEqual(drift.counts, { host: 4, metadata: 0 });
});

void test("元数据成功或失败后宿主漂移均拒绝且不重试", () => {
  for (const status of [0, 1]) {
    const f = fixture(
      () => ({ status, stdout: output }),
      (count) => (count <= 4 ? fingerprint : "b".repeat(64)),
    );
    assert.throws(() => f.verify(), finalError);
    assert.deepEqual(f.counts, { host: 6, metadata: status === 0 ? 2 : 1 });
    assert.throws(() => f.verify(), hostError);
  }
});
