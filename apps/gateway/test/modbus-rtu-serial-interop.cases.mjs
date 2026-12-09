import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import process from "node:process";
import { test } from "node:test";

const root = new URL("../../../", import.meta.url);
const simulator = new URL("../lab/modbus-rtu-serial-simulator.mjs", import.meta.url);
const interop = new URL("./modbus-rtu-serial-interop.mjs", import.meta.url);

function runWithoutConfirmation(target) {
  return spawnSync(process.execPath, [fileURLToPath(target)], {
    cwd: fileURLToPath(root),
    encoding: "utf8",
    shell: false,
    windowsHide: true,
    timeout: 5000,
  });
}

void test("串口模拟器缺少唯一确认参数时拒绝启动", () => {
  const result = runWithoutConfirmation(simulator);
  assert.equal(result.error, undefined);
  assert.equal(result.status, 1);
  assert.equal(result.stdout, "");
  assert.match(result.stderr, /必须显式确认启动/u);
});

void test("串口互操作缺少唯一确认参数时拒绝启动", () => {
  const result = runWithoutConfirmation(interop);
  assert.equal(result.error, undefined);
  assert.equal(result.status, 1);
  assert.equal(result.stdout, "");
  assert.match(result.stderr, /必须显式确认执行/u);
});


void test("串口模拟器在生产环境拒绝打开任何端口", () => {
  const result = spawnSync(
    process.execPath,
    [fileURLToPath(simulator), "--confirm-modbus-rtu-serial-simulator"],
    {
      cwd: fileURLToPath(root),
      encoding: "utf8",
      env: { ...process.env, NODE_ENV: "production" },
      shell: false,
      windowsHide: true,
      timeout: 5000,
    },
  );
  assert.equal(result.error, undefined);
  assert.equal(result.status, 1);
  assert.equal(result.stdout, "");
  assert.match(result.stderr, /禁止在生产环境运行/u);
});

void test("串口互操作在生产环境拒绝启动任何子进程", () => {
  const result = spawnSync(
    process.execPath,
    [fileURLToPath(interop), "--confirm-modbus-rtu-serial-interop"],
    {
      cwd: fileURLToPath(root),
      encoding: "utf8",
      env: { ...process.env, NODE_ENV: "production" },
      shell: false,
      windowsHide: true,
      timeout: 5000,
    },
  );
  assert.equal(result.error, undefined);
  assert.equal(result.status, 1);
  assert.equal(result.stdout, "");
  assert.match(result.stderr, /禁止在生产环境运行/u);
});
