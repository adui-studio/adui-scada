import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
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
