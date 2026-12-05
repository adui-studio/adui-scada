import assert from "node:assert/strict";
import test from "node:test";
import { createMqttLabPreparation } from "./docker-mqtt-lab-prepare.mjs";
import {
  assertStoppedConfirmation,
  formatMqttStoppedFailure,
  runMqttLabStoppedCheck,
} from "./docker-mqtt-lab-stopped.mjs";

const prepared = { verified: true, runningServices: [] };
const empty = { containers: 0, networks: 0, volumes: 0 };

function fixture(options = {}) {
  const calls = [];
  const paths = { publisher: "发布端占位路径", gateway: "网关占位路径" };
  const createLease = () => {
    calls.push("文件");
    if (options.leaseFailure) throw new Error("原始文件故障");
    return {
      paths,
      release: () => {
        calls.push("文件回收");
        if (options.releaseFailure) throw new Error("原始文件回收故障");
      },
    };
  };
  const port = {
    getPreparationStage: () => options.stage,
    getCleanupFailures: () => options.cleanupFailures,
    prepareAndVerifyIsolation: (actual) => {
      calls.push("准备");
      assert.deepEqual(actual, paths);
      if (options.prepareFailure) throw new Error("原始准备故障");
      return options.prepared ?? prepared;
    },
    cleanupOwnedResources: () => {
      calls.push("资源回收");
      return options.remaining ?? empty;
    },
  };
  return { calls, execute: () => runMqttLabStoppedCheck(port, createLease) };
}

void test("MQTT 停止态验收仅接受固定显式确认", () => {
  assert.doesNotThrow(() => assertStoppedConfirmation(["--confirm-stopped-only"]));
  for (const args of [[], ["run"], ["--confirm-stopped-only", "--start"]]) {
    assert.throws(() => assertStoppedConfirmation(args), /必须显式确认/u);
  }
});

void test("MQTT 停止态验收只调用准备及回收并明确不具备启动准入", async () => {
  const f = fixture();
  assert.deepEqual(await f.execute(), {
    status: "STOPPED_PREPARATION_PASS",
    serviceCount: 4,
    brokerStarted: false,
    startupAdmitted: false,
    resourcesReclaimed: true,
    placeholdersReclaimed: true,
  });
  assert.deepEqual(f.calls, ["文件", "准备", "资源回收", "文件回收"]);
});

void test("MQTT 停止态占位文件创建失败不得触碰 Docker 资源", async () => {
  const f = fixture({ leaseFailure: true });
  await assert.rejects(f.execute(), /停止态验收未通过/u);
  assert.deepEqual(f.calls, ["文件"]);
});

void test("MQTT 停止态部分准备失败仍尝试回收且拒绝通过", async () => {
  for (const options of [
    { prepareFailure: true },
    { prepared: { verified: true, runningServices: ["mqtt-broker"] } },
  ]) {
    const f = fixture(options);
    await assert.rejects(f.execute(), /停止态验收未通过/u);
    assert.deepEqual(f.calls, ["文件", "准备", "资源回收", "文件回收"]);
  }
});

void test("MQTT 停止态资源与占位文件回收失败均不得报告通过", async () => {
  const f = fixture({ remaining: { ...empty, containers: 1 }, releaseFailure: true });
  await assert.rejects(f.execute(), (error) => {
    assert.ok(error instanceof AggregateError);
    assert.deepEqual(
      error.errors.map((failure) => failure.message),
      ["MQTT Docker 停止态资源回收未确认", "MQTT Docker 停止态占位文件回收未确认"],
    );
    return true;
  });
  assert.deepEqual(f.calls, ["文件", "准备", "资源回收", "文件回收"]);
});

void test("MQTT 停止态本地镜像检查失败明确报告固定角色且不创建资源", async () => {
  const calls = [];
  const port = createMqttLabPreparation(
    (args) => {
      calls.push(args);
      if (args[0] === "image") {
        return { status: 1, stdout: "", stderr: "原始镜像错误不得回显" };
      }
      return { status: 0, stdout: "" };
    },
    {
      preflight: () => ({
        status: "PREFLIGHT_PASS",
        serviceCount: 4,
        residualResources: false,
        brokerStarted: false,
        startupAdmitted: false,
      }),
      validateConfig: () => assert.fail("缺少镜像不得核验 Compose"),
      verifyPrepared: () => assert.fail("缺少镜像不得核验容器"),
    },
  );
  let released = false;
  await assert.rejects(
    runMqttLabStoppedCheck(port, () => ({
      paths: { publisher: "/tmp/publisher", gateway: "/tmp/gateway" },
      release: () => {
        released = true;
      },
    })),
    (error) => {
      assert.equal(
        formatMqttStoppedFailure(error),
        "MQTT Docker 停止态验收未通过。\nMQTT Docker 停止态准备未通过：本地镜像检查：broker\n",
      );
      return true;
    },
  );
  assert.equal(released, true);
  assert.ok(calls.every((args) => args[1] === "ls" || args[1] === "inspect"));
});

void test("MQTT 停止态诊断不回显未知阶段且保留多项回收失败", async () => {
  const f = fixture({
    prepareFailure: true,
    stage: "不得回显的任意阶段",
    remaining: { ...empty, containers: 1 },
    releaseFailure: true,
  });
  await assert.rejects(f.execute(), (error) => {
    assert.equal(
      formatMqttStoppedFailure(error),
      "MQTT Docker 停止态验收未通过。\n" +
        "MQTT Docker 停止态准备未通过\n" +
        "MQTT Docker 停止态资源回收未确认\n" +
        "MQTT Docker 停止态占位文件回收未确认\n",
    );
    return true;
  });
  assert.equal(
    formatMqttStoppedFailure(new AggregateError([new Error("外部故障不得回显")])),
    "MQTT Docker 停止态验收未完成，请检查显式确认及本机 Docker。\n",
  );
});

void test("MQTT 停止态回收诊断仅输出固定阶段及角色", async () => {
  const f = fixture({
    remaining: { ...empty, networks: 1 },
    cleanupFailures: [
      "container-remove:gateway",
      "network-confirm",
      "environment",
      "container-remove:未知角色",
      "network-confirm:未知内容",
      "任意路径不得回显",
    ],
  });
  await assert.rejects(f.execute(), (error) => {
    assert.equal(
      formatMqttStoppedFailure(error),
      "MQTT Docker 停止态验收未通过。\n" +
        "MQTT Docker 停止态资源回收未确认\n" +
        "MQTT Docker 停止态回收阶段：容器删除命令：gateway\n" +
        "MQTT Docker 停止态回收阶段：网络删除后查询\n" +
        "MQTT Docker 停止态回收阶段：临时环境文件回收\n",
    );
    return true;
  });
});
