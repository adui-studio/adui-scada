import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  existsSync,
  linkSync,
  lstatSync,
  readFileSync,
  readdirSync,
  rmdirSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { basename, dirname, join, win32 } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  createWindowsMqttNtfsGuard,
  createWindowsSparkplugNtfsGuard,
  SPARKPLUG_SECRET_FILES,
} from "./docker-mqtt-lab-ntfs-guard.mjs";
import { createGuardedSparkplugSecretLease } from "./sparkplug-broker-secrets.mjs";

const directory = "C:\\Temp\\adui-scada-sparkplug-secret-aB123z";
const paths = Object.fromEntries(
  Object.entries(SPARKPLUG_SECRET_FILES).map(([role, name]) => [role, win32.join(directory, name)]),
);
const success = { status: 0, stdout: "NTFS_ACL_OK\r\n", stderr: "", signal: null };

/** @param {number} [failAt] - 指定权限核验失败的调用序号。 */
function windowsGuard(failAt) {
  const calls = [];
  const guard = createWindowsSparkplugNtfsGuard({
    platform: "win32",
    systemRoot: "C:\\Windows",
    run: (exe, args, options) => {
      calls.push({ exe, args, options });
      return calls.length === failAt ? { ...success, status: 1, stderr: "原始敏感异常" } : success;
    },
  });
  return { guard, calls };
}

/** @param {number} [failAt] - 权限核验失败阶段，零代表目录，四代表完整性。 */
function fileGuard(failAt) {
  let root = "";
  const checked = [];
  return {
    getDirectory: () => root,
    checked,
    guard: {
      protectDirectory: (path) => {
        root = path;
        assert.deepEqual(readdirSync(path), []);
        if (failAt === 0) throw new Error("原始敏感异常");
      },
      verifyFile: (path) => {
        assert.equal(dirname(path), root);
        assert.equal(lstatSync(path).size, 0);
        checked.push(basename(path));
        if (checked.length === failAt) throw new Error("原始敏感异常");
      },
      assertComplete: (actual) => {
        assert.deepEqual(Object.keys(actual), Object.keys(SPARKPLUG_SECRET_FILES));
        assert.deepEqual(checked, Object.values(SPARKPLUG_SECRET_FILES));
        assert.ok(
          Object.values(actual).every(
            (path) => typeof path === "string" && lstatSync(path).size === 0,
          ),
        );
        if (failAt === 4) throw new Error("原始敏感异常");
      },
    },
  };
}

void test("Sparkplug NTFS 固定三文件且子进程只接收路径不接收秘密", () => {
  const { guard, calls } = windowsGuard();
  guard.protectDirectory(directory);
  for (const path of Object.values(paths)) guard.verifyFile(path);
  guard.assertComplete(paths);
  assert.equal(guard.getStage(), "complete");
  assert.equal(calls.length, 4);
  assert.deepEqual(
    calls.map(({ options }) => options.input),
    [
      "directory\n" + directory + "\n",
      ...Object.values(paths).map((path) => "file\n" + path + "\n"),
    ],
  );
  for (const { exe, args, options } of calls) {
    assert.equal(exe, "C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe");
    const program = Buffer.from(args[4], "base64").toString("utf16le");
    assert.match(program, /adui-scada-sparkplug-secret-/u);
    assert.match(program, /SetAccessRuleProtection\(\$true, \$false\)/u);
    assert.match(program, /GetAccessRules\(\$true, \$true, \$sidType\)/u);
    assert.match(program, /ReparsePoint/u);
    for (const name of Object.values(SPARKPLUG_SECRET_FILES))
      assert.ok(program.includes("'" + name + "'"));
    assert.ok(!program.includes("scada_mqtt_publisher_password") && !program.includes(directory));
    assert.equal(options.shell, false);
    assert.equal(options.timeout, 15000);
    assert.equal(options.maxBuffer, 4096);
    assert.deepEqual(options.env, { SystemRoot: "C:\\Windows", WINDIR: "C:\\Windows" });
  }
});

void test("Sparkplug NTFS 拒绝跨协议路径、重复核验和不完整三文件证据", () => {
  const { guard, calls } = windowsGuard();
  assert.throws(() => guard.protectDirectory("C:\\Temp\\adui-scada-mqtt-aB123z"), /目录无效/u);
  assert.throws(() => guard.verifyFile(paths.gateway), /角色文件无效/u);
  guard.protectDirectory(directory);
  assert.throws(
    () => guard.verifyFile(win32.join(directory, "scada_mqtt_gateway_password")),
    /角色文件无效/u,
  );
  guard.verifyFile(paths.gateway);
  assert.throws(() => guard.verifyFile(paths.gateway), /角色文件无效/u);
  assert.throws(() => guard.assertComplete(paths), /三文件权限证据不完整/u);
  assert.equal(calls.length, 2);
  assert.throws(
    () => createWindowsSparkplugNtfsGuard({ platform: "linux", systemRoot: "C:\\Windows" }),
    /仅允许 Windows/u,
  );
});

void test("Sparkplug NTFS 子进程故障保留固定诊断而不回显原始错误", () => {
  const { guard } = windowsGuard(4);
  guard.protectDirectory(directory);
  guard.verifyFile(paths.gateway);
  guard.verifyFile(paths.edge);
  assert.throws(
    () => guard.verifyFile(paths.credentials),
    (error) => {
      assert.ok(error instanceof Error);
      assert.match(error.message, /权限子进程未确认完成/u);
      assert.doesNotMatch(error.message, /原始敏感异常/u);
      return true;
    },
  );
  assert.equal(guard.getStage(), "credentials");
  assert.throws(() => guard.assertComplete(paths), /三文件权限证据不完整/u);
});

void test("Sparkplug 权限扩展不扩大原 MQTT 双角色范围", () => {
  const calls = [];
  const guard = createWindowsMqttNtfsGuard({
    platform: "win32",
    systemRoot: "C:\\Windows",
    run: (_exe, args, options) => {
      calls.push({ args, options });
      return success;
    },
  });
  const root = "C:\\Temp\\adui-scada-mqtt-aB123z";
  const mqtt = {
    publisher: win32.join(root, "scada_mqtt_publisher_password"),
    gateway: win32.join(root, "scada_mqtt_gateway_password"),
  };
  assert.throws(() => guard.protectDirectory(directory), /目录无效/u);
  guard.protectDirectory(root);
  assert.throws(() => guard.verifyFile(win32.join(root, "credentials.xml")), /角色文件无效/u);
  guard.verifyFile(mqtt.publisher);
  assert.equal(guard.getStage(), "publisher");
  guard.verifyFile(mqtt.gateway);
  guard.assertComplete(mqtt);
  assert.equal(calls.length, 3);
  const program = Buffer.from(calls[0].args[4], "base64").toString("utf16le");
  assert.ok(!program.includes("sparkplug") && !program.includes("credentials.xml"));
});

void test("Sparkplug 三文件租约实际读写、角色独立及幂等回收", () => {
  const f = fileGuard();
  const lease = createGuardedSparkplugSecretLease(f.guard);
  try {
    const gateway = readFileSync(lease.paths.gateway, "utf8");
    const edge = readFileSync(lease.paths.edge, "utf8");
    const xml = readFileSync(lease.paths.credentials, "utf8");
    assert.ok(
      /^[A-Za-z0-9_-]{43}$/u.test(gateway) && /^[A-Za-z0-9_-]{43}$/u.test(edge) && gateway !== edge,
      "角色口令不符合规范",
    );
    assert.ok(!xml.includes(gateway) && !xml.includes(edge), "XML 不得包含明文口令");
    assert.ok(xml.includes("lab-sparkplug-gateway") && xml.includes("lab-sparkplug-edge"));
    assert.ok(xml.match(/<permission>/gu)?.length === 10);
    assert.ok(!xml.includes("NCMD") && !xml.includes("DCMD"));
    if (process.platform !== "win32")
      for (const path of Object.values(lease.paths))
        assert.equal(lstatSync(path).mode & 0o777, 0o600);
  } finally {
    lease.release();
  }
  assert.equal(existsSync(f.getDirectory()), false);
  lease.release();
});

void test("Sparkplug 任一权限阶段失败均回收且不得写入秘密", () => {
  const stages = [
    "秘密目录权限",
    "网关文件权限",
    "边缘节点文件权限",
    "RBAC 文件权限",
    "三文件权限完整性",
  ];
  for (const [stage, expected] of stages.entries()) {
    const f = fileGuard(stage);
    assert.throws(
      () => createGuardedSparkplugSecretLease(f.guard),
      (error) => {
        assert.ok(error instanceof Error);
        assert.equal(
          error.message,
          "Sparkplug 临时凭据核验失败：秘密文件创建或核验失败：" + expected,
        );
        assert.doesNotMatch(error.message, /原始敏感异常/u);
        return true;
      },
    );
    assert.equal(existsSync(f.getDirectory()), false);
  }
  assert.throws(() => createGuardedSparkplugSecretLease({}), /权限核验端口不完整/u);
});

void test("Sparkplug 空文件被修改则在秘密写入之前拒绝并回收", () => {
  const f = fileGuard();
  const guard = {
    ...f.guard,
    assertComplete: (actual) => {
      f.guard.assertComplete(actual);
      writeFileSync(actual.gateway, "非秘密测试内容");
    },
  };
  assert.throws(() => createGuardedSparkplugSecretLease(guard), /秘密文件创建或核验失败/u);
  assert.equal(existsSync(f.getDirectory()), false);
});

void test("Sparkplug 回收保留外来文件且不递归删除", () => {
  const f = fileGuard();
  const lease = createGuardedSparkplugSecretLease(f.guard);
  const foreign = join(f.getDirectory(), "foreign");
  try {
    writeFileSync(foreign, "外来非秘密文件", { flag: "wx" });
    assert.throws(() => lease.release(), /秘密文件回收未确认/u);
    assert.equal(readFileSync(foreign, "utf8"), "外来非秘密文件");
    for (const path of Object.values(lease.paths)) assert.equal(existsSync(path), false);
  } finally {
    if (existsSync(foreign)) unlinkSync(foreign);
    lease.release();
  }
  assert.equal(existsSync(f.getDirectory()), false);
});

void test("Sparkplug 回收拒绝硬链接文件并保留未知对象", () => {
  const f = fileGuard();
  const lease = createGuardedSparkplugSecretLease(f.guard);
  const foreign = join(f.getDirectory(), "foreign");
  try {
    linkSync(lease.paths.gateway, foreign);
    assert.throws(() => lease.release(), /秘密文件回收未确认/u);
    assert.equal(existsSync(lease.paths.gateway), true);
    assert.equal(existsSync(foreign), true);
  } finally {
    if (existsSync(foreign)) unlinkSync(foreign);
    lease.release();
    if (existsSync(f.getDirectory())) rmdirSync(f.getDirectory());
  }
});

void test("Sparkplug 真实凭据入口拒绝无确认或附加参数且不输出报告", () => {
  const entry = fileURLToPath(new URL("./sparkplug-broker-secrets.mjs", import.meta.url));
  for (const args of [[], ["--confirm-sparkplug-secret-lease", "其他"]]) {
    const result = spawnSync(process.execPath, [entry, ...args], { encoding: "utf8" });
    assert.equal(result.status, 1);
    assert.equal(result.stdout, "");
    assert.match(result.stderr, /需要唯一固定凭据核验确认参数/u);
  }
});

void test(
  "Sparkplug 非 Windows 真实入口拒绝创建秘密且不输出报告",
  { skip: process.platform === "win32" },
  () => {
    const entry = fileURLToPath(new URL("./sparkplug-broker-secrets.mjs", import.meta.url));
    const result = spawnSync(process.execPath, [entry, "--confirm-sparkplug-secret-lease"], {
      encoding: "utf8",
    });
    assert.equal(result.status, 1);
    assert.equal(result.stdout, "");
    assert.match(result.stderr, /外部异常已脱敏/u);
  },
);

void test("Sparkplug 租约挂载前后复核三文件身份与内容并拒绝等长修改", () => {
  const f = fileGuard();
  const lease = createGuardedSparkplugSecretLease(f.guard);
  try {
    assert.doesNotThrow(() => lease.assertCurrent());
    const length = lstatSync(lease.paths.credentials).size;
    writeFileSync(lease.paths.credentials, Buffer.alloc(length, 65));
    assert.throws(() => lease.assertCurrent(), /秘密文件身份或内容复核失败/u);
  } finally {
    lease.release();
  }
  assert.equal(existsSync(f.getDirectory()), false);
  assert.throws(() => lease.assertCurrent(), /秘密文件租约已失效/u);
});

void test("Sparkplug 同一租约只接受原始 XML 摘要且拒绝失效租约", () => {
  const f = fileGuard();
  const lease = createGuardedSparkplugSecretLease(f.guard);
  try {
    const bytes = readFileSync(lease.paths.credentials);
    const digest = createHash("sha256").update(bytes).digest("hex");
    bytes.fill(0);
    assert.doesNotThrow(() => lease.assertCredentialDigest(digest));
    const changed = (digest[0] === "0" ? "1" : "0") + digest.slice(1);
    for (const value of ["", null, "x".repeat(64), changed]) {
      assert.throws(() => lease.assertCredentialDigest(value), /容器读取的凭据摘要不匹配/u);
    }
    writeFileSync(
      lease.paths.credentials,
      Buffer.alloc(lstatSync(lease.paths.credentials).size, 65),
    );
    assert.throws(() => lease.assertCredentialDigest(digest), /秘密文件身份或内容复核失败/u);
  } finally {
    lease.release();
  }
  assert.equal(existsSync(f.getDirectory()), false);
  assert.throws(() => lease.assertCredentialDigest("a".repeat(64)), /秘密文件租约已失效/u);
});
