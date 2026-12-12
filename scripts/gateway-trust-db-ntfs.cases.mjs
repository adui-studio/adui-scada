import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { win32 } from "node:path";
import test from "node:test";
import { createWindowsGatewayTrustNtfsGuard } from "./docker-mqtt-lab-ntfs-guard.mjs";
import { GATEWAY_TRUST_SECRET_FILES } from "./gateway-trust-db-secrets.mjs";

const directory = "C:\\Temp\\adui-scada-gateway-trust-secret-aB123z";
const paths = Object.fromEntries(
  Object.entries(GATEWAY_TRUST_SECRET_FILES).map(([role, name]) => [
    role,
    win32.join(directory, name),
  ]),
);
const success = { status: 0, stdout: "NTFS_ACL_OK\r\n", stderr: "", signal: null };

function fixture() {
  const calls = [];
  const state = { result: success };
  const guard = createWindowsGatewayTrustNtfsGuard({
    platform: "win32",
    systemRoot: "C:\\Windows",
    run: (exe, args, options) => {
      calls.push({ exe, args, options });
      return state.result;
    },
  });
  return { guard, calls, state };
}

function protect(f) {
  f.guard.protectDirectory(directory);
  for (const path of Object.values(paths)) f.guard.verifyFile(path);
}

void test("可信采集 NTFS 写入后复核使用固定只读动作及两角色路径", () => {
  const f = fixture();
  protect(f);
  f.guard.assertComplete(paths);
  f.guard.assertCurrent(paths);
  assert.deepEqual(
    f.calls.map(({ options }) => options.input),
    [
      "directory\n" + directory + "\n",
      ...Object.values(paths).map((path) => "file\n" + path + "\n"),
      ...Object.values(paths).map((path) => "file-current\n" + path + "\n"),
    ],
  );
  for (const { exe, args, options } of f.calls) {
    assert.equal(exe, "C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe");
    assert.equal(options.shell, false);
    assert.equal(options.timeout, 15000);
    const program = Buffer.from(args[4], "base64").toString("utf16le");
    assert.ok(program.includes("'file-current'"));
    assert.ok(program.includes("43 } else { 0 }"));
    assert.ok(program.includes("Assert-Acl ($file.GetAccessControl())"));
    assert.ok(!program.includes(directory));
  }
});

void test("可信采集 NTFS 拒绝未经保护、额外角色、异目录及缺失权限证据", () => {
  const f = fixture();
  assert.throws(() => f.guard.assertCurrent(paths), /证据不完整/u);
  f.guard.protectDirectory(directory);
  assert.throws(
    () => f.guard.verifyFile(win32.join(directory, "unknown.password")),
    /角色文件无效/u,
  );
  assert.throws(() => f.guard.assertCurrent(paths), /证据不完整/u);
  for (const path of Object.values(paths)) f.guard.verifyFile(path);
  assert.throws(() => f.guard.assertCurrent({ ...paths, unknown: "模拟路径" }), /证据不完整/u);
  assert.equal(f.calls.length, 3);
});

void test("可信采集 NTFS 复核失败固定脱敏且不继续核验下一角色", () => {
  const f = fixture();
  protect(f);
  f.state.result = { ...success, status: 1, stderr: "模拟敏感错误" };
  assert.throws(() => f.guard.assertCurrent(paths), {
    message: "可信采集 NTFS 权限子进程未确认完成",
  });
  assert.equal(f.calls.length, 4);
});
