import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import { createMqttLabPreparation } from "./docker-mqtt-lab-prepare.mjs";

const services = ["mqtt-broker", "acl-probe", "mqtt-publisher", "gateway"];
const paths = { publisher: "C:\\Temp\\mqtt\\publisher", gateway: "C:\\Temp\\mqtt\\gateway" };
const networkId = "a".repeat(64);
const unknownId = "f".repeat(64);
const empty = { containers: 0, networks: 0, volumes: 0 };

function fixture(options = {}) {
  const calls = [];
  const containers = new Map();
  const networks = new Map();
  const imageId = "sha256:" + "b".repeat(64);
  let project;
  let envPath;
  const resource = (service, index) => ({
    Id: String(index + 1).repeat(64),
    Image: imageId,
    Name: "/" + project + "-" + service + "-1",
    State: { Status: "created", Running: false },
    Config: {
      Labels: {
        "com.docker.compose.project": project,
        "com.docker.compose.service": service,
        "com.docker.compose.oneoff": "False",
      },
    },
  });
  const run = (args, showOutput, timeout) => {
    calls.push({ args, showOutput, timeout });
    const [kind, action] = args;
    const last = args.at(-1);
    let stdout = "";
    if (kind === "compose") {
      project = args[args.indexOf("--project-name") + 1];
      envPath = args[args.indexOf("--env-file") + 1];
      if (args.includes("config")) {
        assert.ok(existsSync(envPath));
        assert.equal(
          readFileSync(envPath, "utf8"),
          "SCADA_MQTT_LAB_PUBLISHER_SECRET_FILE='C:/Temp/mqtt/publisher'\n" +
            "SCADA_MQTT_LAB_GATEWAY_SECRET_FILE='C:/Temp/mqtt/gateway'\n",
        );
        stdout = "规范化模型";
      } else {
        assert.deepEqual(args.slice(-5), [
          "create",
          "--no-build",
          "--pull",
          "never",
          "--no-recreate",
        ]);
        assert.equal(timeout, 120000);
        networks.set(networkId, {
          Id: networkId,
          Name: project + "_mqtt-lab",
          Containers: {},
          Labels: {
            "com.docker.compose.project": project,
            "com.docker.compose.network": "mqtt-lab",
          },
        });
        for (const [index, service] of services.slice(0, options.partial ? 2 : 4).entries()) {
          const value = resource(service, index);
          containers.set(value.Id, value);
        }
        if (options.unknown) containers.set(unknownId, { Id: unknownId, Config: { Labels: {} } });
        if (options.partial)
          return { status: null, error: new Error("原始故障不得回显"), stdout: "" };
      }
    } else if (action === "inspect") {
      const value =
        kind === "image"
          ? { Id: imageId, Os: "linux", Architecture: options.arch ?? "amd64" }
          : kind === "container"
            ? containers.get(last)
            : networks.get(last);
      assert.ok(value);
      stdout = JSON.stringify([value]);
    } else if (action === "ls") {
      let ids =
        kind === "container"
          ? [...containers.keys()]
          : kind === "network"
            ? [...networks.keys()]
            : [];
      if (last.startsWith("id=")) ids = ids.filter((id) => id === last.slice(3));
      if (options.collision && last.startsWith("name=")) ids = [unknownId];
      if (options.previous && last === "name=adui-scada-mqtt-lab") ids = [unknownId];
      if (options.failResidual && kind === "volume" && options.failResidual()) {
        return { status: 1, stdout: "原始查询故障" };
      }
      stdout = ids.join("\n");
    } else if (action === "rm") {
      assert.notEqual(last, unknownId);
      if (options.failRemove && kind === "container" && last === "1".repeat(64)) {
        return { status: 1, stdout: "原始删除故障" };
      }
      if (!options.keep) (kind === "container" ? containers : networks).delete(last);
    } else assert.fail("不允许的 Docker 命令");
    return { status: 0, stdout };
  };
  const checks = {
    preflight: () => ({
      status: "PREFLIGHT_PASS",
      serviceCount: 4,
      residualResources: false,
      brokerStarted: false,
      startupAdmitted: false,
      ...options.preflight,
    }),
    validateConfig: (output, name, files) => {
      assert.equal(output, "规范化模型");
      assert.equal(name, project);
      assert.deepEqual(files, {
        scada_mqtt_publisher_password: "C:/Temp/mqtt/publisher",
        scada_mqtt_gateway_password: "C:/Temp/mqtt/gateway",
      });
      if (options.invalidConfig) throw new Error("模型不符合固定契约");
    },
    verifyPrepared: (ownership) => {
      assert.equal(ownership.project, project);
      assert.equal(ownership.networkId, networkId);
      assert.deepEqual(Object.keys(ownership.containers), services);
      assert.deepEqual(ownership.paths, paths);
      assert.ok(Object.values(ownership.containers).every((entry) => entry.imageId === imageId));
      return { verified: true, runningServices: [] };
    },
  };
  return {
    port: createMqttLabPreparation(run, checks),
    calls,
    containers,
    networks,
    envPath: () => envPath,
    project: () => project,
  };
}

void test("MQTT Docker 停止态准备使用独立项目与本地镜像，回收环境文件及资源", () => {
  const f = fixture();
  assert.deepEqual(f.port.prepareAndVerifyIsolation(paths), {
    verified: true,
    runningServices: [],
  });
  assert.match(f.project(), /^adui-scada-mqtt-lab-[a-f0-9]{32}$/u);
  assert.equal(f.containers.size, 4);
  assert.throws(() => f.port.prepareAndVerifyIsolation(paths), /不得重复准备/u);
  assert.deepEqual(f.port.cleanupOwnedResources(), empty);
  assert.deepEqual(f.port.cleanupOwnedResources(), empty);
  assert.equal(f.containers.size + f.networks.size, 0);
  assert.equal(existsSync(f.envPath()), false);
  assert.ok(f.calls.every(({ showOutput }) => showOutput === false));
  assert.ok(
    f.calls.every(({ args }) => !["start", "run", "up", "build", "pull", "down"].includes(args[1])),
  );
});

void test("MQTT Docker 预检拒绝、名称冲突及错误镜像平台均不创建", () => {
  for (const options of [
    { preflight: { residualResources: true } },
    { collision: true },
    { arch: "arm64" },
  ]) {
    const f = fixture(options);
    assert.throws(() => f.port.prepareAndVerifyIsolation(paths));
    assert.deepEqual(f.port.cleanupOwnedResources(), empty);
    assert.ok(f.calls.every(({ args }) => !args.includes("create") && args[1] !== "rm"));
  }
});

void test("MQTT Docker 配置拒绝回收独立环境文件但不清理 Docker", () => {
  const f = fixture({ invalidConfig: true });
  assert.throws(() => f.port.prepareAndVerifyIsolation(paths), /固定契约/u);
  assert.deepEqual(f.port.cleanupOwnedResources(), empty);
  assert.equal(existsSync(f.envPath()), false);
  assert.ok(f.calls.every(({ args }) => !args.includes("create") && args[1] !== "rm"));
});

void test("MQTT Docker 拒绝可能破坏环境文件语法的路径", () => {
  const f = fixture();
  assert.throws(
    () => f.port.prepareAndVerifyIsolation({ ...paths, publisher: "/tmp/'invalid" }),
    /秘密路径无效/u,
  );
  assert.equal(f.calls.length, 0);
});

void test("MQTT Docker 部分创建失败仅回收本次已确认停止资源，超时不能报告成功", () => {
  const f = fixture({ partial: true });
  assert.throws(() => f.port.prepareAndVerifyIsolation(paths), /命令未确认完成/u);
  assert.equal(f.containers.size, 2);
  assert.throws(() => f.port.cleanupOwnedResources(), /资源回收未确认/u);
  assert.equal(f.containers.size + f.networks.size, 0);
  assert.equal(existsSync(f.envPath()), false);
});

void test("MQTT Docker 保留未知资源及已变化的停止态身份", () => {
  const f = fixture({ unknown: true });
  f.port.prepareAndVerifyIsolation(paths);
  const id = "1".repeat(64);
  f.containers.get(id).State = { Status: "running", Running: true };
  assert.throws(() => f.port.cleanupOwnedResources(), /资源回收未确认/u);
  assert.equal(f.containers.has(id), true);
  assert.equal(f.containers.has(unknownId), true);
  assert.equal(existsSync(f.envPath()), false);
  assert.ok(f.calls.every(({ args }) => !args.includes("--force")));
});

void test("MQTT Docker 删除返回成功但资源仍存在时拒绝回收通过", () => {
  const f = fixture({ keep: true });
  f.port.prepareAndVerifyIsolation(paths);
  assert.throws(() => f.port.cleanupOwnedResources(), /资源回收未确认/u);
  assert.equal(f.containers.size, 4);
  assert.equal(existsSync(f.envPath()), false);
});

void test("MQTT Docker 前次实验具名残留禁止新建且不接管清理", () => {
  const f = fixture({ previous: true });
  assert.throws(() => f.port.prepareAndVerifyIsolation(paths), /前次实验具名资源/u);
  assert.equal(f.port.getPreparationStage(), "prior-resources");
  assert.deepEqual(f.port.cleanupOwnedResources(), empty);
  assert.equal(existsSync(f.envPath()), false);
  assert.ok(f.calls.every(({ args }) => !args.includes("create") && args[1] !== "rm"));
});

void test("MQTT Docker 回收分别记录角色删除与残留查询失败并继续其他回收", () => {
  let cleanup = false;
  const f = fixture({ failRemove: true, failResidual: () => cleanup });
  f.port.prepareAndVerifyIsolation(paths);
  cleanup = true;
  assert.throws(() => f.port.cleanupOwnedResources(), /资源回收未确认/u);
  assert.deepEqual(f.port.getCleanupFailures(), [
    "container-remove:mqtt-broker",
    "residual-container",
    "residual-volume",
    "name-container",
  ]);
  assert.equal(f.containers.size, 1);
  assert.equal(f.networks.size, 0);
  assert.equal(existsSync(f.envPath()), false);
  assert.ok(f.calls.every(({ args }) => !args.includes("--force")));
});

void test("MQTT Docker 删除结果未确认与实际残留分别记录", () => {
  const f = fixture({ keep: true });
  f.port.prepareAndVerifyIsolation(paths);
  assert.throws(() => f.port.cleanupOwnedResources(), /资源回收未确认/u);
  assert.ok(f.port.getCleanupFailures().includes("container-confirm:gateway"));
  assert.ok(f.port.getCleanupFailures().includes("network-confirm"));
  assert.ok(f.port.getCleanupFailures().includes("residual-container"));
  assert.ok(f.port.getCleanupFailures().includes("residual-network"));
  assert.equal(existsSync(f.envPath()), false);
});
