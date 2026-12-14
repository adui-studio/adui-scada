import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import test from "node:test";
import {
  classifyGatewayTrustNativeProbeFailure,
  executeGatewayTrustNativeProbe,
} from "./gateway-trust-db-native-probe.mjs";

const entry = fileURLToPath(new URL("./gateway-trust-db-native-entry.mjs", import.meta.url));
const ready = "GATEWAY_TRUST_NATIVE_TOOL_READY\n";
const done = "GATEWAY_TRUST_NATIVE_TOOL_DONE\n";
const finish = "GATEWAY_TRUST_NATIVE_TOOL_FINISH\n";
const noOperation = () => {};
const fixedError = /可信采集固定工具附着失败/u;

/** @param {string} script 独立合成子进程代码，仅用于测试。 */
function processFor(script) {
  return spawn(process.execPath, ["--input-type=module", "-e", script], { stdio: "pipe" });
}

/** @param {string} result 固定测试输出。 @param {number} [code] 子进程退出码。 */
function respond(result, code = 0) {
  return `process.stdout.write(${JSON.stringify(ready)}); let input = ""; for await (const chunk of process.stdin) input += chunk; if (input !== ${JSON.stringify(finish)}) process.exit(2); process.stdout.write(${JSON.stringify(result)}); process.exitCode = ${code};`;
}

void test("真实固定入口仅在运行态核验后收取完成帧与 EOF，退出后独立复核", async () => {
  /** @type {string[]} 实际阶段调用顺序。 */
  const calls = [];
  const report = await executeGatewayTrustNativeProbe(
    () => {
      calls.push("启动");
      return spawn(process.execPath, [entry], { stdio: "pipe" });
    },
    () => {
      calls.push("运行态");
    },
    () => {
      calls.push("退出态");
    },
  );
  assert.deepEqual(calls, ["启动", "运行态", "退出态"]);
  assert.equal(report.readyFrameMatched, true);
  assert.equal(report.finishFrameSent, true);
  assert.equal(report.doneFrameMatched, true);
  assert.equal(report.localAttachmentClosed, true);
  assert.equal(report.remoteExitSnapshotMatched, true);
  assert.equal(report.runtimeIsolationVerified, false);
  assert.equal(report.startupAdmitted, false);
  assert.equal(report.databaseAdmissionPassed, false);
  assert.equal(report.databaseWriteAdmitted, false);
  assert.equal(report.productionAdmitted, false);
  assert.ok(Object.isFrozen(report));
});

void test("固定输出允许分段但必须完整匹配", async () => {
  const script = `import { setTimeout as delay } from "node:timers/promises";
    process.stdout.write(${JSON.stringify(ready.slice(0, 8))}); await delay(10);
    process.stdout.write(${JSON.stringify(ready.slice(8))});
    let input = ""; for await (const chunk of process.stdin) input += chunk;
    if (input !== ${JSON.stringify(finish)}) process.exit(2);
    process.stdout.write(${JSON.stringify(done.slice(0, 10))}); await delay(10);
    process.stdout.write(${JSON.stringify(done.slice(10))});`;
  const result = await executeGatewayTrustNativeProbe(
    () => processFor(script),
    noOperation,
    noOperation,
  );
  assert.equal(result.doneFrameMatched, true);
});

void test("空输出、错误就绪帧、尾随输出和外部诊断均拒绝", async () => {
  for (const script of [
    "process.exit(0)",
    `process.stdout.write("未知内容");`,
    `process.stdout.write(${JSON.stringify(ready + "额外内容")});`,
    `process.stderr.write("敏感诊断"); process.stdout.write(${JSON.stringify(ready)});`,
  ]) {
    let verified = false;
    await assert.rejects(
      executeGatewayTrustNativeProbe(
        () => processFor(script),
        noOperation,
        () => {
          verified = true;
        },
      ),
      (error) =>
        error instanceof Error &&
        fixedError.test(error.message) &&
        !error.message.includes("敏感诊断"),
    );
    assert.equal(verified, false);
  }
});

void test("完成帧错误、重复、缺失或非零退出均不得进入后置核验", async () => {
  for (const script of [
    respond(""),
    respond(done + done),
    respond(done + "尾随"),
    respond(done, 1),
  ]) {
    let verified = false;
    await assert.rejects(
      executeGatewayTrustNativeProbe(
        () => processFor(script),
        noOperation,
        () => {
          verified = true;
        },
      ),
      fixedError,
    );
    assert.equal(verified, false);
  }
});

void test("运行态核验失败只终止本地附着并等待真实关闭", async () => {
  const child = processFor(
    `process.stdout.write(${JSON.stringify(ready)}); setInterval(() => {}, 1000);`,
  );
  let verified = false;
  await assert.rejects(
    executeGatewayTrustNativeProbe(
      () => child,
      () => {
        throw new Error("敏感诊断");
      },
      () => {
        verified = true;
      },
    ),
    /双容器运行态复验/u,
  );
  assert.equal(child.signalCode, "SIGKILL");
  assert.equal(verified, false);
});

void test("固定完成超时后真实本地附着被终止，不声称远端回收", async () => {
  const child = processFor(
    `process.stdout.write(${JSON.stringify(ready)}); setInterval(() => {}, 1000);`,
  );
  let verified = false;
  await assert.rejects(
    executeGatewayTrustNativeProbe(
      () => child,
      noOperation,
      () => {
        verified = true;
      },
      { runMs: 350, closeMs: 1000 },
    ),
    /固定观察预算耗尽/u,
  );
  assert.equal(child.signalCode, "SIGKILL");
  assert.equal(verified, false);
});

void test("同步宿主复验耗尽单调时钟预算后不能发送完成帧", async () => {
  const child = processFor(
    `process.stdout.write(${JSON.stringify(ready)}); setInterval(() => {}, 1000);`,
  );
  let verified = false;
  await assert.rejects(
    executeGatewayTrustNativeProbe(
      () => child,
      () => {
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 400);
      },
      () => {
        verified = true;
      },
      { runMs: 350, closeMs: 1000 },
    ),
    fixedError,
  );
  assert.equal(child.signalCode, "SIGKILL");
  assert.equal(verified, false);
});

void test("本地正常关闭不能替代远端退出核验", async () => {
  const child = processFor(respond(done));
  await assert.rejects(
    executeGatewayTrustNativeProbe(
      () => child,
      noOperation,
      () => {
        throw new Error("敏感诊断");
      },
    ),
    /远端工具退出复验/u,
  );
  assert.equal(child.exitCode, 0);
});

void test("超出固定预算在启动前拒绝", async () => {
  let started = false;
  await assert.rejects(
    executeGatewayTrustNativeProbe(
      () => {
        started = true;
        return processFor(respond(done));
      },
      noOperation,
      noOperation,
      { runMs: 15001, closeMs: 3000 },
    ),
    /预算无效/u,
  );
  assert.equal(started, false);
});

void test("固定探针分类只承认原失败对象并保留运行态错误与回收结果", async () => {
  const child = processFor(
    `process.stdout.write(${JSON.stringify(ready)}); setInterval(() => {}, 1000);`,
  );
  await assert.rejects(
    executeGatewayTrustNativeProbe(
      () => child,
      () => {
        throw new Error("禁止回显的外部异常");
      },
      noOperation,
    ),
    (error) => {
      assert.ok(error instanceof Error);
      assert.deepEqual(classifyGatewayTrustNativeProbeFailure(error), {
        stage: "双容器运行态复验",
        attachmentReclaimFailed: false,
      });
      assert.equal(classifyGatewayTrustNativeProbeFailure(new Error(error.message)), undefined);
      assert.equal(classifyGatewayTrustNativeProbeFailure({ message: error.message }), undefined);
      assert.doesNotMatch(error.message, /禁止回显的外部异常/u);
      return true;
    },
  );
  assert.equal(child.signalCode, "SIGKILL");
});
