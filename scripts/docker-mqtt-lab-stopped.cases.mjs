import assert from "node:assert/strict";
import test from "node:test";
import { assertStoppedConfirmation, runMqttLabStoppedCheck } from "./docker-mqtt-lab-stopped.mjs";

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
