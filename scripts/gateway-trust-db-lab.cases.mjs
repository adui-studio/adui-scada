import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import {
  gatewayTrustEmptyLabErrorMessage,
  runGatewayTrustEmptyLab,
} from "./gateway-trust-db-lab.mjs";

const args = ["--confirm-create-start-empty-lab"];

function fixture() {
  /** @type {string[]} 实际调用顺序。 */
  const calls = [];
  const settings = {
    fail: "",
    closeFail: false,
    releaseFail: false,
    readyStatus: 0,
    readyStderr: "",
    readyFailures: 0,
  };
  /** @param {string} name 固定测试步骤。 */
  const step = (name) => {
    calls.push(name);
    if (settings.fail === name) throw new Error("禁止回显的模拟秘密");
  };
  const running = {
    containerId: "a".repeat(64),
    networkId: "b".repeat(64),
    runningFingerprint: "c".repeat(64),
    closeLocalAttachment: async () => {
      step("close");
      if (settings.closeFail) throw new Error("禁止回显的模拟秘密");
    },
  };
  const runner = {
    /** @param {string[]} command 固定就绪命令。 @param {boolean} showOutput 是否回显。 @param {number} timeout 执行期限。 */
    run: (command, showOutput, timeout) => {
      step("ready");
      assert.deepEqual(command, [
        "exec",
        "--user",
        "postgres",
        running.containerId,
        "/usr/bin/env",
        "-i",
        "LC_ALL=C",
        "PGSSLMODE=disable",
        "PGGSSENCMODE=disable",
        "/usr/lib/postgresql/19/bin/pg_isready",
        "--quiet",
        "--host=127.0.0.1",
        "--port=5432",
        "--dbname=adui_scada_gateway_trust_lab",
        "--username=adui_scada_gateway_lab_owner",
        "--timeout=2",
      ]);
      assert.equal(showOutput, false);
      assert.equal(timeout, 5000);
      if (settings.readyFailures > 0) {
        settings.readyFailures -= 1;
        return { status: 2, stdout: "", stderr: "" };
      }
      return { status: settings.readyStatus, stdout: "", stderr: settings.readyStderr };
    },
  };
  const lease = {
    release: () => {
      step("release");
      if (settings.releaseFail) throw new Error("禁止回显的模拟秘密");
    },
  };
  const reserved = Object.freeze({});
  const stopped = Object.freeze({});
  const initial = {
    status: "GATEWAY_TRUST_INITIAL_DATABASE_CHECKED",
    systemIdentifier: "123456789",
    hostFingerprint: "c".repeat(64),
    ownerScramVerified: true,
    initialClusterCatalogChecked: true,
    hbaFileChecked: true,
    initialSchemasChecked: true,
    initialPublicAclChecked: true,
    initialLocaleChecked: true,
    checkedEmptyCategories: 23,
    transactionRolledBack: true,
    transportClosed: true,
    hidden: "禁止回显的模拟秘密",
  };
  const operations = {
    createRunner: () => {
      step("runner");
      return runner;
    },
    /** @param {typeof runner} r 原端口。 */
    preflight: (r) => {
      step("preflight");
      assert.equal(r, runner);
    },
    createLease: async () => {
      step("lease");
      return lease;
    },
    /** @param {typeof runner} r 原端口。 */
    reserve: (r) => {
      step("reserve");
      assert.equal(r, runner);
      return reserved;
    },
    /** @param {typeof runner} r 原端口。 @param {typeof reserved} s 原资源记录。 */
    createStopped: (r, s) => {
      step("create");
      assert.equal(r, runner);
      assert.equal(s, reserved);
      return stopped;
    },
    /** @param {typeof runner} r 原端口。 @param {typeof stopped} s 原停止态记录。 @param {typeof lease} l 原凭据。 */
    start: async (r, s, l) => {
      step("start");
      assert.equal(r, runner);
      assert.equal(s, stopped);
      assert.equal(l, lease);
      return running;
    },
    /** @param {typeof runner} r 原端口。 @param {typeof running} u 原运行态记录。 */
    verifyRunning: (r, u) => {
      step("verifyRunning");
      assert.equal(r, runner);
      assert.equal(u, running);
    },
    /** @param {typeof runner} r 原端口。 @param {typeof running} u 原运行态记录。 */
    verifyInitial: async (r, u) => {
      step("initial");
      assert.equal(r, runner);
      assert.equal(u, running);
      return initial;
    },
  };
  return { calls, settings, operations, initial, running };
}

void test("缺少明确确认、多余参数或非 Windows 在任何资源操作前拒绝", async () => {
  const f = fixture();
  for (const invalid of [[], ["--confirm"], [...args, "other"]]) {
    await assert.rejects(runGatewayTrustEmptyLab(invalid, "win32", f.operations), /必须明确确认/u);
  }
  await assert.rejects(runGatewayTrustEmptyLab(args, "linux", f.operations), /仅允许 Windows/u);
  assert.deepEqual(f.calls, []);
});

void test("一次性空库实验保持原身份引用、确认回滚并释放本地资源", async () => {
  const f = fixture();
  const report = await runGatewayTrustEmptyLab(args, "win32", f.operations);
  assert.deepEqual(f.calls, [
    "runner",
    "preflight",
    "lease",
    "reserve",
    "create",
    "start",
    "verifyRunning",
    "ready",
    "initial",
    "verifyRunning",
    "close",
    "release",
  ]);
  assert.equal(report.status, "GATEWAY_TRUST_EMPTY_LAB_VERIFIED");
  assert.equal(report.containerId, f.running.containerId);
  assert.equal(report.checkedEmptyCategories, 23);
  assert.equal(report.clusterInitialized, true);
  assert.equal(report.databaseWritten, true);
  assert.equal(report.ownerScramVerified, true);
  assert.equal(report.transactionRolledBack, true);
  assert.equal(report.resourcesRetained, true);
  assert.equal(report.localAttachmentClosed, true);
  assert.equal(report.hostSecretLeaseReleased, true);
  assert.equal(report.remoteRuntimeAfterDetachVerified, false);
  assert.equal(report.reusableSession, false);
  assert.equal(report.businessSchemaWritten, false);
  assert.equal(report.databaseAdmissionPassed, false);
  assert.equal(report.databaseWriteAdmitted, false);
  assert.equal(report.productionAdmitted, false);
  assert.doesNotMatch(JSON.stringify(report), /禁止回显/u);
});

void test("阶段失败立即停止后续操作并独立释放已登记本地资源", async () => {
  for (const failed of [
    "runner",
    "preflight",
    "lease",
    "reserve",
    "create",
    "start",
    "verifyRunning",
    "ready",
    "initial",
  ]) {
    const f = fixture();
    f.settings.fail = failed;
    await assert.rejects(
      runGatewayTrustEmptyLab(args, "win32", f.operations),
      /保留远端现场，禁止重试或自动删除/u,
    );
    const after = f.calls.slice(f.calls.indexOf(failed) + 1);
    const expected = ["runner", "preflight", "lease"].includes(failed)
      ? []
      : ["reserve", "create", "start"].includes(failed)
        ? ["release"]
        : ["close", "release"];
    assert.deepEqual(after, expected);
  }
});

void test("仅就绪状态可有界等待，安装身份认证不重试", async () => {
  const f = fixture();
  f.settings.readyFailures = 2;
  await runGatewayTrustEmptyLab(args, "win32", f.operations);
  assert.equal(f.calls.filter((item) => item === "ready").length, 3);
  assert.equal(f.calls.filter((item) => item === "initial").length, 1);
  const expired = fixture();
  expired.settings.readyStatus = 2;
  await assert.rejects(
    runGatewayTrustEmptyLab(args, "win32", expired.operations),
    /固定数据库就绪/u,
  );
  assert.equal(expired.calls.filter((item) => item === "ready").length, 6);
  assert.ok(!expired.calls.includes("initial"));
  const invalid = fixture();
  invalid.settings.readyStderr = "禁止回显的模拟秘密";
  await assert.rejects(
    runGatewayTrustEmptyLab(args, "win32", invalid.operations),
    /固定数据库就绪/u,
  );
  assert.equal(invalid.calls.filter((item) => item === "ready").length, 1);
  assert.ok(!invalid.calls.includes("initial"));
});

void test("空库证据缺失与回滚关闭失败均不签发成功报告", async () => {
  for (const patch of [
    { ownerScramVerified: false },
    { checkedEmptyCategories: 22 },
    { transactionRolledBack: false },
    { transportClosed: false },
    { hostFingerprint: "invalid" },
    { hostFingerprint: "d".repeat(64) },
    { initialPublicAclChecked: false },
  ]) {
    const f = fixture();
    Object.assign(f.initial, patch);
    await assert.rejects(
      runGatewayTrustEmptyLab(args, "win32", f.operations),
      /安装身份及空库只读核验/u,
    );
    assert.deepEqual(f.calls.slice(-2), ["close", "release"]);
  }
});

void test("双重本地回收故障分别报告且不回显外部异常", async () => {
  const f = fixture();
  f.settings.fail = "initial";
  f.settings.closeFail = true;
  f.settings.releaseFail = true;
  await assert.rejects(runGatewayTrustEmptyLab(args, "win32", f.operations), {
    message:
      "可信采集空库实验失败：安装身份及空库只读核验；本地附着回收未确认；本地凭据回收未确认；保留远端现场，禁止重试或自动删除",
  });
  assert.deepEqual(f.calls.slice(-2), ["close", "release"]);
});

void test("真实 CLI 无确认时退出且不加载 Docker 端口", () => {
  const file = fileURLToPath(new URL("./gateway-trust-db-lab-run.mjs", import.meta.url));
  for (const invalid of [[], [...args, "other"]]) {
    const result = spawnSync(process.execPath, [file, ...invalid], {
      encoding: "utf8",
      timeout: 5000,
    });
    assert.equal(result.status, 1);
    assert.equal(result.signal, null);
    assert.equal(result.stdout, "");
    assert.equal(result.stderr.trim(), "可信采集空库实验必须明确确认创建及启动，禁止额外参数");
  }
  if (process.platform !== "win32") {
    const result = spawnSync(process.execPath, [file, ...args], {
      encoding: "utf8",
      timeout: 5000,
    });
    assert.equal(result.status, 1);
    assert.equal(result.stdout, "");
    assert.equal(result.stderr.trim(), "可信采集空库实验仅允许 Windows 本机 Docker Desktop");
  }
});

void test("外部异常伪造固定阶段文本仍不得进入公开诊断", () => {
  const forged = new Error("可信采集空库实验仅允许 Windows 本机 Docker Desktop");
  assert.equal(
    gatewayTrustEmptyLabErrorMessage(forged),
    "可信采集空库实验未完成，内部诊断已脱敏；禁止重试或自动删除",
  );
});

void test("停止态失败仅保留固定分类并释放凭据，不继续启动", async () => {
  for (const category of ["CREATE_PRECHECK", "CREATE_COMMAND", "CREATE_POSTCHECK"]) {
    const f = fixture();
    f.settings.fail = "create";
    await assert.rejects(
      runGatewayTrustEmptyLab(args, "win32", {
        ...f.operations,
        classifyStoppedFailure: () => category,
      }),
      {
        message:
          "可信采集空库实验失败：停止态容器创建与核验；停止态分类=" +
          category +
          "；保留远端现场，禁止重试或自动删除",
      },
    );
    assert.deepEqual(f.calls.slice(-2), ["create", "release"]);
  }
});

void test("未知停止态分类和分类器异常保持脱敏且不影响回收", async () => {
  for (const classifyStoppedFailure of [
    () => "禁止回显的模拟秘密",
    () => {
      throw new Error("禁止回显的模拟秘密");
    },
  ]) {
    const f = fixture();
    f.settings.fail = "create";
    await assert.rejects(
      runGatewayTrustEmptyLab(args, "win32", {
        ...f.operations,
        classifyStoppedFailure,
      }),
      {
        message: "可信采集空库实验失败：停止态容器创建与核验；保留远端现场，禁止重试或自动删除",
      },
    );
    assert.deepEqual(f.calls.slice(-2), ["create", "release"]);
  }
  const earlier = fixture();
  earlier.settings.fail = "preflight";
  let calls = 0;
  await assert.rejects(
    runGatewayTrustEmptyLab(args, "win32", {
      ...earlier.operations,
      classifyStoppedFailure: () => {
        calls += 1;
        return "CREATE_COMMAND";
      },
    }),
    /固定宿主预检/u,
  );
  assert.equal(calls, 0);
});
