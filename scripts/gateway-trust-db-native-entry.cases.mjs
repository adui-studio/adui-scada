import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import test from "node:test";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("./gateway-trust-db-native-entry.mjs", import.meta.url));
const ready = "GATEWAY_TRUST_NATIVE_TOOL_READY\n";
const finish = "GATEWAY_TRUST_NATIVE_TOOL_FINISH\n";
const done = "GATEWAY_TRUST_NATIVE_TOOL_DONE\n";

/** @param {string | Buffer} input 合成输入。 @param {string[]} [args] 负向参数。 */
function run(input, args = []) {
  const result = spawnSync(process.execPath, [script, ...args], {
    input,
    encoding: "utf8",
    timeout: 20000,
    shell: false,
    windowsHide: true,
  });
  assert.equal(result.error, undefined);
  assert.equal(result.signal, null);
  assert.equal(result.stderr, "");
  return result;
}

void test("固定一次性入口仅接受完整结束帧及 EOF", () => {
  const result = run(finish);
  assert.equal(result.status, 0);
  assert.equal(result.stdout, ready + done);
});

void test("拒绝空输入、截断、缺少换行与错误帧", () => {
  for (const input of ["", finish.slice(0, 9), finish.trimEnd(), "模拟外部秘密\n"]) {
    const result = run(input);
    assert.equal(result.status, 1);
    assert.equal(result.stdout, ready);
  }
});

void test("拒绝重复、尾随及二进制输入且不回显", () => {
  for (const input of [
    finish + finish,
    finish + "额外输入",
    Buffer.from([255, 0, 10]),
    Buffer.alloc(65536, 65),
  ]) {
    const result = run(input);
    assert.equal(result.status, 1);
    assert.equal(result.stdout, ready);
  }
});

void test("额外参数不能替换固定入口或执行命令", () => {
  const result = run(finish, ["--unknown"]);
  assert.equal(result.status, 1);
  assert.equal(result.stdout, "");
});

void test("收到固定就绪后接受分段帧并在 EOF 后退出", async (t) => {
  const child = spawn(process.execPath, [script], {
    shell: false,
    windowsHide: true,
    stdio: "pipe",
  });
  t.after(() => {
    if (child.exitCode === null && child.signalCode === null) child.kill();
  });
  const closed = once(child, "close");
  let stdout = "";
  let stderr = "";
  child.stderr.setEncoding("utf8");
  child.stderr.on("data", (chunk) => {
    stderr += chunk;
  });
  child.stdout.setEncoding("utf8");
  let sent = false;
  child.stdout.on("data", (chunk) => {
    stdout += chunk;
    if (!sent && stdout === ready) {
      sent = true;
      child.stdin.write(finish.slice(0, 9));
      child.stdin.end(finish.slice(9));
    }
  });
  assert.deepEqual(await closed, [0, null]);
  assert.equal(sent, true);
  assert.equal(stdout, ready + done);
  assert.equal(stderr, "");
});

void test("完整帧未结束输入时仍在固定预算内拒绝并退出", { timeout: 22000 }, async (t) => {
  const child = spawn(process.execPath, [script], {
    shell: false,
    windowsHide: true,
    stdio: "pipe",
  });
  t.after(() => {
    if (child.exitCode === null && child.signalCode === null) child.kill();
  });
  const closed = once(child, "close");
  let stdout = "";
  let stderr = "";
  child.stderr.setEncoding("utf8");
  child.stderr.on("data", (chunk) => {
    stderr += chunk;
  });
  child.stdout.setEncoding("utf8");
  let sent = false;
  child.stdout.on("data", (chunk) => {
    stdout += chunk;
    if (!sent && stdout === ready) {
      sent = true;
      child.stdin.write(finish);
    }
  });
  assert.deepEqual(await closed, [1, null]);
  assert.equal(sent, true);
  assert.equal(stdout, ready);
  assert.equal(stderr, "");
});
