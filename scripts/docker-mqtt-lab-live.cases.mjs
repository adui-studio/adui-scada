import assert from "node:assert/strict";
import { copyFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { test } from "node:test";
import { ACCEPTED_RISK_IMAGE_ID, MQTT_BROKER_ENTRYPOINT } from "./docker-mqtt-lab-admission.mjs";
import {
  assertMqttLiveConfirmation,
  assertMqttLiveImage,
  createMqttLivePort,
} from "./docker-mqtt-lab-live.mjs";

const evidence = {
  riskAccepted: true,
  localIdentityVerified: true,
  localImageId: ACCEPTED_RISK_IMAGE_ID,
  riskAcceptanceImageId: ACCEPTED_RISK_IMAGE_ID,
  configuredPlatformManifest:
    "sha256:339bc867f81aff6a22c106563858b2b52612b38e4aa783d8a8e018202168d984",
  platform: "linux/amd64",
  startupAdmitted: false,
};
const id = "a".repeat(64);
const empty = { containers: 0, networks: 0, volumes: 0 };
const prepared = { verified: true, runningServices: [] };
const paths = { publisher: "发布端测试路径", gateway: "网关测试路径" };
function fixture(options = {}) {
  const calls = [];
  const copied = [];
  let override;
  let running = [];
  const run = (args, show, timeout) => {
    assert.equal(show, false);
    assert.equal(timeout, 30000);
    assert.equal(args[0], "container");
    assert.equal(args[1], "cp");
    assert.equal(args[2].split(":")[0], id);
    const name = args[2].split("/").at(-1);
    calls.push("复制:" + name);
    copied.push(args[3]);
    if (options.tamper === name) writeFileSync(args[3], "测试篡改", { flag: "wx" });
    else
      copyFileSync(
        new URL(
          "../deploy/docker/mqtt-broker/" +
            (name === "scada-mqtt-start.sh"
              ? "start.sh"
              : name === "scada-mqtt.conf"
                ? "mosquitto.conf"
                : name),
          import.meta.url,
        ),
        args[3],
      );
    return { status: 0 };
  };
  const runtime = {
    verifyPrepared: () => {
      calls.push("核验停止态");
      return prepared;
    },
    startService: (name) => {
      calls.push("启动:" + name);
      running.push(name);
    },
    waitBrokerReady: () => {
      calls.push("就绪");
      return Promise.resolve();
    },
    runningServices: () => [...running],
    waitForExit: (name) => {
      calls.push("等待:" + name);
      running = running.filter((item) => item !== name);
      return { exitCode: 0, oomKilled: false };
    },
    readLogs: (name) => {
      calls.push("证据:" + name);
      return "测试证据";
    },
    retireAcl: () => {
      calls.push("回收ACL");
    },
    stopPublisher: () => {
      calls.push("停止发布端");
      running = running.filter((item) => item !== "mqtt-publisher");
      return { exitCode: 0, oomKilled: false };
    },
    cleanupOwnedResources: () => {
      calls.push("运行回收");
      if (options.cleanupFailure) throw new Error("测试回收故障");
      return empty;
    },
  };
  const deps = {
    review: () => {
      calls.push("准入");
      return { ...evidence, ...options.evidence };
    },
    preflight: () => {
      calls.push("预检");
      return "测试预检";
    },
    validateConfig: (_output, _project, _files, admitted) => {
      assert.equal(admitted, true);
      calls.push("配置核验");
    },
    createRuntime: (_run, ownership, admitted) => {
      assert.equal(admitted, true);
      assert.equal(ownership.containers["mqtt-broker"].id, id);
      return runtime;
    },
    createPreparation: (_run, checks, overridePath) => {
      override = overridePath;
      assert.deepEqual(JSON.parse(readFileSync(overridePath, "utf8")), {
        services: { "mqtt-broker": { entrypoint: MQTT_BROKER_ENTRYPOINT } },
      });
      return {
        prepareAndVerifyIsolation: (actualPaths) => {
          assert.deepEqual(actualPaths, paths);
          checks.preflight();
          checks.validateConfig("测试配置", "测试项目", {});
          return checks.verifyPrepared({ containers: { "mqtt-broker": { id } } });
        },
        cleanupOwnedResources: () => {
          calls.push("准备回收");
          return empty;
        },
      };
    },
  };
  const port = createMqttLivePort(run, deps);
  return { port, calls, copied, override: () => override };
}

void test("MQTT 真实会话仅接受 Windows 唯一显式确认及固定镜像风险记录", () => {
  assert.doesNotThrow(() => assertMqttLiveConfirmation(["--confirm-mqtt-session"], "win32"));
  for (const [args, platform] of [
    [[], "win32"],
    [["--confirm-mqtt-session", "--extra"], "win32"],
    [["--confirm-mqtt-session"], "linux"],
  ]) {
    assert.throws(() => assertMqttLiveConfirmation(args, platform), /显式单次确认/u);
  }
  assert.doesNotThrow(() => assertMqttLiveImage(evidence));
  for (const changed of [
    { riskAccepted: false },
    { localIdentityVerified: false },
    { localImageId: "sha256:" + "b".repeat(64) },
    { configuredPlatformManifest: "sha256:" + "c".repeat(64) },
    { startupAdmitted: true },
  ]) {
    assert.throws(() => assertMqttLiveImage({ ...evidence, ...changed }), /身份不一致/u);
  }
});

void test("MQTT 真实会话先取证三个配置再启动、验证 ACL、采集和精确回收", async () => {
  const f = fixture();
  assert.equal(f.port.assertAdmission(), true);
  assert.throws(f.port.assertAdmission, /不得重复/u);
  assert.equal(f.port.preflight(), "测试预检");
  assert.deepEqual(f.port.prepareAndVerifyIsolation(paths), prepared);
  assert.equal(f.copied.length, 3);
  assert.equal(f.calls.filter((item) => item === "核验停止态").length, 2);
  assert.deepEqual(await f.port.startBroker(), { ready: true, runningServices: ["mqtt-broker"] });
  assert.throws(f.port.runAcquisition, /ACL 尚未/u);
  assert.equal(f.port.runAcl().stdout, "测试证据");
  assert.deepEqual(f.port.retireAcl(), { probeRemoved: true, runningServices: ["mqtt-broker"] });
  assert.deepEqual(f.port.runAcquisition(), {
    gateway: { exitCode: 0, oomKilled: false, stdout: "测试证据" },
    publisher: { exitCode: 0, oomKilled: false },
    brokerRunning: true,
  });
  assert.deepEqual(f.port.cleanupOwnedResources(), empty);
  assert.equal(existsSync(dirname(f.override())), false);
  assert.deepEqual(
    f.calls.filter((item) => item.startsWith("启动:")),
    ["启动:mqtt-broker", "启动:acl-probe", "启动:mqtt-publisher", "启动:gateway"],
  );
  assert.ok(f.calls.indexOf("回收ACL") < f.calls.indexOf("启动:mqtt-publisher"));
  assert.ok(f.calls.indexOf("运行回收") < f.calls.indexOf("准备回收"));
});

void test("MQTT 真实会话拒绝已变化镜像且不创建证据文件", () => {
  const f = fixture({ evidence: { riskAccepted: false } });
  assert.throws(f.port.assertAdmission, /身份不一致/u);
  assert.throws(() => f.port.prepareAndVerifyIsolation(paths), /未获准/u);
  assert.deepEqual(f.calls, ["准入"]);
  assert.equal(f.override(), undefined);
});

void test("MQTT 真实会话拒绝镜像配置内容变化且不启动", async () => {
  const f = fixture({ tamper: "scada-mqtt.acl" });
  f.port.assertAdmission();
  assert.throws(() => f.port.prepareAndVerifyIsolation(paths), /配置内容/u);
  await assert.rejects(f.port.startBroker, /前置证据缺失/u);
  assert.deepEqual(f.port.cleanupOwnedResources(), empty);
  assert.equal(existsSync(dirname(f.override())), false);
  assert.ok(!f.calls.some((item) => item.startsWith("启动:") || item === "运行回收"));
  assert.ok(f.calls.includes("准备回收"));
});

void test("MQTT 真实会话回收失败仍尝试其余回收且不报告通过", () => {
  const f = fixture({ cleanupFailure: true });
  f.port.assertAdmission();
  f.port.prepareAndVerifyIsolation(paths);
  assert.throws(f.port.cleanupOwnedResources, /回收未确认/u);
  assert.ok(f.calls.includes("准备回收"));
  assert.equal(existsSync(dirname(f.override())), false);
});
