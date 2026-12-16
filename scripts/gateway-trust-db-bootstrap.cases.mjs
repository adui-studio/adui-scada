import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";
import {
  buildGatewayTrustContainerArgs,
  gatewayTrustBootstrap,
  gatewayTrustBootstrapCommand,
} from "./gateway-trust-db-bootstrap.mjs";

const record = { networkId: "a".repeat(64), creationId: "b".repeat(32) };
const script = gatewayTrustBootstrapCommand.at(-1) ?? "";

void test("停止态容器仅使用固定镜像、独占网络卷与受限内存凭据目录", () => {
  const args = buildGatewayTrustContainerArgs(record);
  const option = (name) => args[args.indexOf(name) + 1];
  assert.deepEqual(args.slice(0, 2), ["container", "create"]);
  assert.equal(option("--pull"), "never");
  assert.equal(option("--platform"), "linux/amd64");
  assert.ok(
    args.includes(
      "docker.io/library/postgres@sha256:4ea94de574c17f0372722806c949757050fbb1cd7648410fe45d6bba275cc00e",
    ),
  );
  assert.equal(option("--network"), record.networkId);
  assert.equal(
    option("--mount"),
    "type=volume,source=adui-scada-gateway-trust-data,target=/var/lib/postgresql,volume-nocopy",
  );
  assert.equal(
    option("--tmpfs"),
    gatewayTrustBootstrap.secretDirectory + ":" + gatewayTrustBootstrap.tmpfsOptions,
  );
  assert.equal(option("--entrypoint"), "/usr/bin/env");
  assert.equal(option("--restart"), "no");
  assert.equal(option("--log-driver"), "none");
  assert.equal(option("--security-opt"), "no-new-privileges=true");
  assert.deepEqual(args.slice(-gatewayTrustBootstrapCommand.length), [
    ...gatewayTrustBootstrapCommand,
  ]);
  for (const forbidden of [
    "--publish",
    "--publish-all",
    "-p",
    "--privileged",
    "--env",
    "--env-file",
    "--tty",
    "--volume",
    "--device",
  ])
    assert.ok(!args.includes(forbidden));
});

void test("容器参数拒绝未核验的网络或创建标签格式", () => {
  for (const value of [
    null,
    {},
    { ...record, networkId: "host" },
    { ...record, networkId: "a".repeat(63) },
    { ...record, creationId: "../other" },
    { ...record, creationId: "B".repeat(32) },
  ]) {
    assert.throws(() => buildGatewayTrustContainerArgs(value), /创建记录格式无效/u);
  }
});

void test("固定引导先核对空卷及内存目录再读取口令且不导出秘密", () => {
  assert.equal(gatewayTrustBootstrapCommand[0], "-i");
  assert.ok(script.includes("set +x"));
  const empty = script.indexOf('[[ -z "$volume_contents" ]]');
  const tmpfs = script.indexOf('[[ -z "$secret_contents" ]]');
  const read = script.indexOf("IFS= read -r -t 20 -n 44 owner_password");
  assert.ok(empty >= 0 && tmpfs > empty && read > tmpfs);
  assert.ok(script.includes('"$owner_password" != "$inspector_password"'));
  assert.ok(script.includes("set -o noclobber"));
  assert.ok(script.includes("unset owner_password inspector_password"));
  assert.ok(!/export .*password|PGPASSWORD=|POSTGRES_PASSWORD=|--password=/u.test(script));
  assert.ok(script.includes('--pwfile="$secret_dir/owner.init"'));
  assert.ok(script.includes("--encoding=UTF8 --locale=en_US.utf8"));
  assert.ok(script.includes('rm -- "$secret_dir/owner.init"'));
  assert.ok(script.includes('chmod 0600 "$secret_dir/owner.init"'));
});

void test("维护库仅安装身份可访问且最终回环认证只允许固定目标库", () => {
  const writes = script.split("\n").filter((line) => line.includes('>| "$data/pg_hba.conf"'));
  assert.equal(writes.length, 2);
  assert.ok(
    writes[0].includes(
      "host postgres " + gatewayTrustBootstrap.owner + " 127.0.0.1/32 scram-sha-256",
    ),
  );
  assert.ok(!writes[0].includes(gatewayTrustBootstrap.inspector));
  assert.ok(
    writes[1].includes(
      "host " +
        gatewayTrustBootstrap.database +
        " " +
        gatewayTrustBootstrap.owner +
        "," +
        gatewayTrustBootstrap.inspector +
        " 127.0.0.1/32 scram-sha-256",
    ),
  );
  assert.ok(!writes[1].includes("host postgres "));
  for (const line of writes) {
    assert.ok(line.includes("local all all reject"));
    assert.ok(line.includes("host all all 0.0.0.0/0 reject"));
    assert.ok(line.includes("host all all ::/0 reject"));
    assert.ok(!line.includes(" trust'"));
  }
  assert.ok(script.indexOf('"$bin/createdb"') < script.indexOf("-m fast -w -t 20 stop"));
  assert.ok(script.indexOf("-m fast -w -t 20 stop") < script.lastIndexOf('>| "$data/pg_hba.conf"'));
  assert.ok(script.endsWith("\n"));
  assert.match(script.split("\n").at(-2), /^exec .*postgres.*listen_addresses=127\.0\.0\.1/u);
  assert.ok(!script.includes("CREATE ROLE"));
});

void test(
  "固定引导脚本可由 Bash 解析而不执行数据库操作",
  { skip: process.platform === "win32" ? "Windows 正式验收需在固定 Linux 镜像内验证 Bash" : false },
  () => {
    const result = spawnSync("/bin/bash", ["-n"], {
      input: script,
      encoding: "utf8",
      shell: false,
      timeout: 5000,
      maxBuffer: 4096,
    });
    assert.equal(result.error, undefined);
    assert.equal(result.status, 0);
    assert.equal(result.stderr, "");
    assert.equal(result.stdout, "");
  },
);
