import assert from "node:assert/strict";
import { test } from "node:test";
import { createGatewayAdapter } from "../src/adapter-registry.ts";
import { MqttLabReceiveDriver } from "../src/drivers/mqtt/mqtt-lab-receive-driver.ts";
import { SyntheticGatewayDriver } from "../src/synthetic-driver.ts";

void test("静态注册表拒绝未知协议、额外字段和任意网络目标", () => {
  assert.throws(() => createGatewayAdapter({ protocol: "unknown" }), /网关适配器配置无效/);
  assert.throws(
    () => createGatewayAdapter({ protocol: "synthetic", profile: "docker" }),
    /网关适配器配置无效/,
  );
  assert.throws(
    () => createGatewayAdapter({ protocol: "opcua", profile: "remote" }),
    /网关适配器配置无效/,
  );
  assert.throws(
    () =>
      createGatewayAdapter({
        protocol: "opcua",
        profile: "docker",
        endpoint: "opc.tcp://任意设备:4840",
      }),
    /网关适配器配置无效/,
  );
  assert.throws(
    () =>
      createGatewayAdapter({
        protocol: "opcua",
        profile: "docker",
        nodeIds: ["ns=1;s=任意节点"],
      }),
    /网关适配器配置无效/,
  );
});

void test("适配器配置拒绝 getter 且不执行外部访问器", () => {
  let accessed = 0;
  const configuration = Object.defineProperty({}, "protocol", {
    enumerable: true,
    get() {
      accessed += 1;
      return "synthetic";
    },
  });
  assert.throws(() => createGatewayAdapter(configuration), /网关适配器配置无效/);
  assert.equal(accessed, 0);
  assert.throws(
    () => createGatewayAdapter(Object.create({ protocol: "synthetic" })),
    /网关适配器配置无效/,
  );
  const withSymbol = { protocol: "synthetic" };
  withSymbol[Symbol("extra")] = true;
  assert.throws(() => createGatewayAdapter(withSymbol), /网关适配器配置无效/);
});

void test("每次创建独立合成驱动，OPC UA 仅装配固定实验 profile", async () => {
  const first = createGatewayAdapter({ protocol: "synthetic" });
  const second = createGatewayAdapter({ protocol: "synthetic" });
  assert.ok(first instanceof SyntheticGatewayDriver);
  assert.ok(second instanceof SyntheticGatewayDriver);
  assert.notEqual(first, second);
  const signal = new AbortController().signal;
  await first.connect(signal);
  await second.connect(signal);
  assert.deepEqual(
    (await first.read(signal)).map((sample) => sample.value),
    [40, true, "模拟运行", null],
  );
  await first.close();
  await second.close();

  const local = createGatewayAdapter({ protocol: "opcua", profile: "local" });
  const docker = createGatewayAdapter({ protocol: "opcua", profile: "docker" });
  await local.close();
  await docker.close();
});

void test("Modbus 仅接受固定 local / docker profile，不接受任意网络目标", async () => {
  assert.throws(
    () => createGatewayAdapter({ protocol: "modbus", profile: "remote" }),
    /网关适配器配置无效/u,
  );
  assert.throws(
    () =>
      createGatewayAdapter({
        protocol: "modbus",
        profile: "local",
        host: "192.0.2.10",
        port: 502,
      }),
    /网关适配器配置无效/u,
  );

  const local = createGatewayAdapter({ protocol: "modbus", profile: "local" });
  const docker = createGatewayAdapter({ protocol: "modbus", profile: "docker" });
  await local.close();
  await docker.close();
});

void test("MQTT 注册表只接受固定 profile 与独立实验口令，不接受任意地址或主题", async () => {
  const password = "x".repeat(43);
  for (const profile of ["local", "docker"]) {
    const first = createGatewayAdapter({ protocol: "mqtt", profile }, password);
    const second = createGatewayAdapter({ protocol: "mqtt", profile }, password);
    assert.ok(first instanceof MqttLabReceiveDriver);
    assert.ok(second instanceof MqttLabReceiveDriver);
    assert.notEqual(first, second);
    await first.close();
    await second.close();
  }
  for (const configuration of [
    { protocol: "mqtt", profile: "remote" },
    { protocol: "mqtt", profile: "local", url: "mqtt://192.0.2.10:1883" },
    { protocol: "mqtt", profile: "docker", topic: "#" },
    { protocol: "mqtt", profile: "local", password },
    { protocol: "mqtt", profile: "docker", passwordPath: "/other" },
  ]) {
    assert.throws(() => createGatewayAdapter(configuration, password), /网关适配器配置无效/u);
  }
  assert.throws(
    () => createGatewayAdapter({ protocol: "mqtt", profile: "local" }),
    /凭据格式无效/u,
  );
  assert.throws(
    () => createGatewayAdapter({ protocol: "mqtt", profile: "local" }, password + "\n"),
    /凭据格式无效/u,
  );
  assert.throws(
    () => createGatewayAdapter({ protocol: "synthetic" }, password),
    /网关适配器配置无效/u,
  );
  let accessed = 0;
  const accessor = Object.defineProperty({ protocol: "mqtt" }, "profile", {
    enumerable: true,
    get() {
      accessed += 1;
      return "local";
    },
  });
  assert.throws(() => createGatewayAdapter(accessor, password), /网关适配器配置无效/u);
  assert.equal(accessed, 0);
});
