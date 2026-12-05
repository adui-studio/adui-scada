import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { basename, dirname, win32 } from "node:path";
import test from "node:test";
import {
  assertNtfsConfirmation,
  createWindowsMqttNtfsGuard,
  formatNtfsProbeFailure,
  runMqttLabNtfsProbe,
} from "./docker-mqtt-lab-ntfs.mjs";
import { createMqttLabMountProbeLease } from "./docker-mqtt-lab-session.mjs";

const directory = "C:\\Temp\\adui-scada-mqtt-aB123z";
const paths = {
  publisher: win32.join(directory, "scada_mqtt_publisher_password"),
  gateway: win32.join(directory, "scada_mqtt_gateway_password"),
};
const success = { status: 0, stdout: "NTFS_ACL_OK\r\n", stderr: "", signal: null };

function fixture(results = []) {
  const calls = [];
  const guard = createWindowsMqttNtfsGuard({
    platform: "win32",
    systemRoot: "C:\\Windows",
    run: (exe, args, options) => {
      calls.push({ exe, args, options });
      return results.shift() ?? success;
    },
  });
  let released = 0;
  const createLease = (acl) => {
    acl.protectDirectory(directory);
    acl.verifyFile(paths.publisher);
    acl.verifyFile(paths.gateway);
    return {
      paths,
      release: () => {
        released += 1;
      },
    };
  };
  return { guard, calls, createLease, released: () => released };
}

void test("MQTT NTFS 探针仅允许 Windows 与固定显式确认", () => {
  assert.doesNotThrow(() => assertNtfsConfirmation(["--confirm-ntfs-probe"]));
  for (const args of [[], ["--start"], ["--confirm-ntfs-probe", "--start"]]) {
    assert.throws(() => assertNtfsConfirmation(args), /必须显式确认/u);
  }
  assert.throws(
    () => createWindowsMqttNtfsGuard({ platform: "linux", systemRoot: "C:\\Windows" }),
    /仅允许 Windows/u,
  );
  assert.throws(
    () => createWindowsMqttNtfsGuard({ platform: "win32", systemRoot: "\\\\server\\Windows" }),
    /仅允许 Windows/u,
  );
});

void test("MQTT NTFS 仅以固定无 shell 子进程接收路径并验证双角色", () => {
  const f = fixture();
  assert.deepEqual(runMqttLabNtfsProbe(f.guard, f.createLease), {
    status: "NTFS_PLACEHOLDER_PASS",
    directoryProtected: true,
    roleFilesVerified: 2,
    placeholdersReclaimed: true,
    dockerAccessVerified: false,
    brokerStarted: false,
    startupAdmitted: false,
  });
  assert.equal(f.released(), 1);
  assert.equal(f.calls.length, 3);
  assert.deepEqual(
    f.calls.map(({ options }) => options.input),
    [
      "directory\n" + directory + "\n",
      "file\n" + paths.publisher + "\n",
      "file\n" + paths.gateway + "\n",
    ],
  );
  for (const { exe, args, options } of f.calls) {
    assert.equal(exe, "C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe");
    assert.deepEqual(args.slice(0, 4), [
      "-NoLogo",
      "-NoProfile",
      "-NonInteractive",
      "-EncodedCommand",
    ]);
    const program = Buffer.from(args[4], "base64").toString("utf16le");
    assert.match(program, /SetAccessRuleProtection\(\$true, \$false\)/u);
    assert.match(program, /GetAccessRules\(\$true, \$true, \$sidType\)/u);
    assert.match(program, /ReparsePoint/u);
    assert.ok(!program.includes(directory));
    assert.equal(options.shell, false);
    assert.equal(options.timeout, 15000);
    assert.equal(options.maxBuffer, 4096);
    assert.deepEqual(options.env, { SystemRoot: "C:\\Windows", WINDIR: "C:\\Windows" });
  }
});

void test("MQTT NTFS 拒绝未保护目录、陌生路径、重复文件及证据缺失", () => {
  const f = fixture();
  assert.throws(() => f.guard.verifyFile(paths.publisher), /角色文件无效/u);
  assert.throws(() => f.guard.protectDirectory("C:\\Temp\\other"), /目录无效/u);
  assert.throws(() => f.guard.protectDirectory(directory + "\n"), /目录无效/u);
  assert.equal(f.calls.length, 0);
  f.guard.protectDirectory(directory);
  assert.throws(() => f.guard.protectDirectory(directory), /目录无效/u);
  assert.throws(() => f.guard.verifyFile("C:\\Temp\\scada_mqtt_gateway_password"), /角色文件无效/u);
  f.guard.verifyFile(paths.publisher);
  assert.throws(() => f.guard.verifyFile(paths.publisher), /角色文件无效/u);
  assert.throws(() => f.guard.assertComplete(paths), /证据不完整/u);
  assert.equal(f.calls.length, 2);
});

void test("MQTT NTFS 拒绝错误退出、超时、额外输出及标准错误", () => {
  for (const result of [
    { ...success, status: 1 },
    { ...success, status: null, error: new Error("原始超时") },
    { ...success, signal: "SIGTERM" },
    { ...success, stdout: "NTFS_ACL_OK\n额外输出" },
    { ...success, stderr: "原始敏感错误" },
  ]) {
    const f = fixture([result]);
    assert.throws(() => f.guard.protectDirectory(directory), /子进程未确认完成/u);
    assert.equal(f.calls.length, 1);
  }
});

void test("MQTT NTFS 第二角色核验失败不得报告通过或输出原始错误", () => {
  const f = fixture([success, success, { ...success, status: 1, stderr: "原始敏感错误" }]);
  assert.throws(
    () => runMqttLabNtfsProbe(f.guard, f.createLease),
    (error) => {
      const message = formatNtfsProbeFailure(error);
      assert.match(message, /核验阶段：网关文件 ACL/u);
      assert.match(message, /占位租约未返回/u);
      assert.ok(!message.includes("原始敏感错误"));
      return true;
    },
  );
  assert.equal(f.calls.length, 3);
  assert.equal(f.released(), 0);
});

void test("MQTT NTFS 缺失权限证据仍回收且保留独立回收故障", () => {
  const f = fixture();
  let reclaimed = false;
  assert.throws(
    () =>
      runMqttLabNtfsProbe(f.guard, () => ({
        paths,
        release: () => {
          reclaimed = true;
          throw new Error("原始回收故障");
        },
      })),
    (error) => {
      const message = formatNtfsProbeFailure(error);
      assert.match(message, /双角色权限证据/u);
      assert.match(message, /占位文件回收未确认/u);
      assert.ok(!message.includes("原始回收故障"));
      return true;
    },
  );
  assert.equal(reclaimed, true);
  assert.equal(f.calls.length, 0);
  assert.ok(
    !formatNtfsProbeFailure(new AggregateError([new Error("不得回显")])).includes("不得回显"),
  );
});

void test("MQTT NTFS 占位租约实际先保护空目录再核验零字节文件", () => {
  let directory;
  const verified = [];
  const lease = createMqttLabMountProbeLease({
    protectDirectory: (path) => {
      directory = path;
      assert.deepEqual(readdirSync(path), []);
    },
    verifyFile: (path) => {
      assert.equal(dirname(path), directory);
      assert.equal(statSync(path).size, 0);
      verified.push(basename(path));
    },
  });
  try {
    assert.deepEqual(verified, ["scada_mqtt_publisher_password", "scada_mqtt_gateway_password"]);
    assert.equal(
      readFileSync(lease.paths.publisher, "utf8"),
      "INVALID_MQTT_MOUNT_PROBE_PUBLISHER!",
    );
    assert.equal(readFileSync(lease.paths.gateway, "utf8"), "INVALID_MQTT_MOUNT_PROBE_GATEWAY!");
  } finally {
    lease.release();
  }
  assert.equal(existsSync(directory), false);
});

void test("MQTT NTFS 占位租约实际核验失败回收已创建角色文件及目录", () => {
  let directory;
  let checked = 0;
  assert.throws(
    () =>
      createMqttLabMountProbeLease({
        protectDirectory: (path) => {
          directory = path;
          assert.deepEqual(readdirSync(path), []);
        },
        verifyFile: (path) => {
          assert.equal(statSync(path).size, 0);
          checked += 1;
          if (checked === 2) throw new Error("原始权限故障不得回显");
        },
      }),
    /秘密文件创建失败/u,
  );
  assert.equal(checked, 2);
  assert.equal(existsSync(directory), false);
});
