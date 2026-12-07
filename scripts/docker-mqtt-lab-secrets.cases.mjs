import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import process from "node:process";
import test from "node:test";
import {
  createMqttLabGuardedSecretLease,
  createMqttLabMountProbeLease,
  createMqttLabSecretLease,
} from "./docker-mqtt-lab-session.mjs";
import {
  assertSecretProbeConfirmation,
  formatSecretProbeFailure,
  runMqttLabSecretProbe,
} from "./docker-mqtt-lab-secrets.mjs";

const PUBLISHER = "scada_mqtt_publisher_password";

function fixture({ failFile = false, failComplete = false, modifyFile = false } = {}) {
  let directory;
  const checked = [];
  let completed = false;
  const guard = {
    protectDirectory: (path) => {
      directory = path;
      assert.deepEqual(readdirSync(path), []);
    },
    verifyFile: (path) => {
      assert.equal(dirname(path), directory);
      assert.equal(statSync(path).size, 0);
      checked.push(path);
      if (checked.length === 2) {
        assert.equal(statSync(join(directory, PUBLISHER)).size, 0);
        if (failFile) throw new Error("原始权限故障不得回显");
      }
    },
    assertComplete: (paths) => {
      assert.deepEqual(checked, [paths.publisher, paths.gateway]);
      assert.equal(statSync(paths.publisher).size, 0);
      assert.equal(statSync(paths.gateway).size, 0);
      if (failComplete) throw new Error("原始汇总故障不得回显");
      if (modifyFile) writeFileSync(paths.publisher, "意外内容", "utf8");
      completed = true;
    },
  };
  return { guard, directory: () => directory, completed: () => completed, checked };
}

void test("MQTT 随机凭据只有双角色空文件权限汇总通过后才写入", () => {
  const f = fixture();
  const lease = createMqttLabGuardedSecretLease(f.guard);
  try {
    assert.equal(f.completed(), true);
    assert.deepEqual(Object.keys(lease), ["paths", "release"]);
    const publisher = readFileSync(lease.paths.publisher, "utf8");
    const gateway = readFileSync(lease.paths.gateway, "utf8");
    assert.ok(publisher.length === 43 && /^[A-Za-z0-9_-]{43}$/u.test(publisher));
    assert.ok(gateway.length === 43 && /^[A-Za-z0-9_-]{43}$/u.test(gateway));
    assert.ok(publisher !== gateway);
  } finally {
    lease.release();
  }
  assert.equal(existsSync(f.directory()), false);
  lease.release();
});

void test("MQTT 随机凭据拒绝不完整权限端口及双角色权限失败并回收", () => {
  assert.throws(() => createMqttLabGuardedSecretLease(undefined), /权限端口不完整/u);
  assert.throws(() => createMqttLabGuardedSecretLease({}), /权限端口不完整/u);
  for (const options of [{ failFile: true }, { failComplete: true }, { modifyFile: true }]) {
    const f = fixture(options);
    assert.throws(() => createMqttLabGuardedSecretLease(f.guard), {
      message: "MQTT 实验秘密文件创建失败",
    });
    assert.equal(f.checked.length, 2);
    assert.equal(existsSync(f.directory()), false);
  }
});

void test("MQTT 随机凭据独立验收要求 Windows 与唯一显式确认", () => {
  assert.doesNotThrow(() => assertSecretProbeConfirmation(["--confirm-secret-probe"], "win32"));
  for (const args of [[], ["--start"], ["--confirm-secret-probe", "--start"]]) {
    assert.throws(() => assertSecretProbeConfirmation(args, "win32"), /显式确认/u);
  }
  assert.throws(
    () => assertSecretProbeConfirmation(["--confirm-secret-probe"], "linux"),
    /Windows/u,
  );
  if (process.platform !== "win32") {
    assert.throws(() => runMqttLabSecretProbe(), /验收未通过/u);
    const lease = createMqttLabSecretLease();
    try {
      assert.equal(statSync(dirname(lease.paths.publisher)).mode & 0o777, 0o700);
      assert.equal(statSync(lease.paths.publisher).mode & 0o777, 0o600);
      assert.equal(statSync(lease.paths.gateway).mode & 0o777, 0o600);
    } finally {
      lease.release();
    }
  }
});

void test("MQTT 随机凭据验收只报告固定汇总且实际回收角色文件", () => {
  const f = fixture();
  const result = runMqttLabSecretProbe(() => createMqttLabGuardedSecretLease(f.guard));
  assert.deepEqual(result, {
    status: "NTFS_SECRET_PASS",
    directoryProtected: true,
    roleFilesVerified: 2,
    credentialsDistinct: true,
    secretsReclaimed: true,
    dockerAccessVerified: false,
    brokerStarted: false,
    startupAdmitted: false,
  });
  assert.equal(f.completed(), true);
  assert.equal(existsSync(f.directory()), false);
});

void test("MQTT 随机凭据验收拒绝占位内容并独立保留回收失败", () => {
  const lease = createMqttLabMountProbeLease();
  const directory = dirname(lease.paths.publisher);
  assert.throws(
    () =>
      runMqttLabSecretProbe(() => ({
        paths: lease.paths,
        release: () => {
          lease.release();
          throw new Error("原始回收错误不得回显");
        },
      })),
    (error) => {
      const output = formatSecretProbeFailure(error);
      assert.match(output, /内容核验未通过/u);
      assert.match(output, /回收未确认/u);
      assert.ok(!output.includes("原始回收错误"));
      assert.ok(!output.includes("INVALID_MQTT"));
      return true;
    },
  );
  assert.equal(existsSync(directory), false);
});

void test("MQTT 随机凭据验收未返回租约不得报告通过或回显原始异常", () => {
  assert.throws(
    () =>
      runMqttLabSecretProbe(() => {
        throw new Error("原始异常不得回显");
      }),
    (error) => {
      const output = formatSecretProbeFailure(error);
      assert.match(output, /租约未返回/u);
      assert.ok(!output.includes("原始异常"));
      return true;
    },
  );
});
