import assert from "node:assert/strict";
import process from "node:process";
import { test } from "node:test";
import { createGatewayAdapter } from "../src/adapter-registry.ts";
import { MqttLabReceiveDriver } from "../src/drivers/mqtt/mqtt-lab-receive-driver.ts";
import { SyntheticGatewayDriver } from "../src/synthetic-driver.ts";
import { createPlcLabCatalog } from "../src/drivers/plc-lab/plc-lab-catalog.ts";
import { createTelemetryLabCatalog } from "../src/drivers/telemetry-lab/telemetry-lab-catalog.ts";
import { createPeripheralLabCatalog } from "../src/drivers/peripheral-lab/peripheral-lab-catalog.ts";
import { createPowerLabCatalog } from "../src/drivers/power-lab/power-lab-catalog.ts";
import { GatewayAcquisitionHost } from "../src/acquisition-host.ts";
import { TagDefinitionCatalog } from "../../../packages/core/src/tag-definition.ts";
import { createSyntheticGatewayCatalog } from "../../../packages/core/src/gateway-lab-catalog.ts";
import { createModbusLabCatalog } from "../src/drivers/modbus/modbus-lab-catalog.ts";
import { createMqttLabCatalog } from "../src/drivers/mqtt/mqtt-lab-catalog.ts";
import {
  createHttpRestLabCatalog,
  createMcLabCatalog,
  createFinsLabCatalog,
  createSparkplugLabCatalog,
  getGatewayLabTemplate,
  listGatewayLabTemplates,
} from "../src/device-lab-templates.ts";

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

void test("S7 与 EtherNet/IP 注册只接受固定本机实验，目录保持协议间隔离", async () => {
  for (const protocol of ["s7", "enip"]) {
    const first = createGatewayAdapter({ protocol, profile: "local" });
    const second = createGatewayAdapter({ protocol, profile: "local" });
    assert.notEqual(first, second);
    assert.deepEqual(
      Object.keys(first).sort((a, b) => a.localeCompare(b)),
      ["close", "connect", "read"],
    );
    const tags = createPlcLabCatalog(protocol).snapshot();
    assert.equal(tags.length, 1);
    assert.equal(tags[0].tagId, `lab.${protocol}.level`);
    assert.equal(tags[0].dataType, "number");
    assert.equal(tags[0].unit, "%");
    await first.close();
    await second.close();
    for (const input of [
      { protocol, profile: "docker" },
      { protocol, profile: "local", host: "192.0.2.10" },
      { protocol, profile: "local", port: 102 },
      { protocol, profile: "local", address: "未授权地址" },
    ]) {
      assert.throws(() => createGatewayAdapter(input), /网关适配器配置无效/u);
    }
    assert.throws(
      () => createGatewayAdapter({ protocol, profile: "local" }, "无效凭据"),
      /网关适配器配置无效/u,
    );
    let accessed = false;
    const accessor = Object.defineProperty({ protocol }, "profile", {
      enumerable: true,
      get() {
        accessed = true;
        return "local";
      },
    });
    assert.throws(() => createGatewayAdapter(accessor), /网关适配器配置无效/u);
    assert.equal(accessed, false);
  }
  assert.throws(() => createPlcLabCatalog("unknown"), /目录协议无效/u);
});

void test("DNP3 与 BACnet/IP 仅注册本机只读实验且目录隔离", async () => {
  for (const protocol of ["dnp3", "bacnet"]) {
    const first = createGatewayAdapter({ protocol, profile: "local" });
    const second = createGatewayAdapter({ protocol, profile: "local" });
    assert.notEqual(first, second);
    assert.deepEqual(
      Object.keys(first).sort((a, b) => a.localeCompare(b)),
      ["close", "connect", "read"],
    );
    const tags = createTelemetryLabCatalog(protocol).snapshot();
    assert.equal(tags.length, 1);
    assert.equal(tags[0].tagId, `lab.${protocol}.level`);
    assert.equal(tags[0].dataType, "number");
    assert.equal(tags[0].unit, "%");
    await first.close();
    await second.close();
    for (const input of [
      { protocol, profile: "docker" },
      { protocol, profile: "local", host: "192.0.2.10" },
      { protocol, profile: "local", port: 1 },
      { protocol, profile: "local", objectId: 1 },
      { protocol, profile: "local", broadcast: true },
      { protocol, profile: "local", write: true },
    ]) {
      assert.throws(() => createGatewayAdapter(input), /网关适配器配置无效/u);
    }
    assert.throws(
      () => createGatewayAdapter({ protocol, profile: "local" }, "无效凭据"),
      /网关适配器配置无效/u,
    );
    let accessed = false;
    const accessor = Object.defineProperty({ protocol }, "profile", {
      enumerable: true,
      get() {
        accessed = true;
        return "local";
      },
    });
    assert.throws(() => createGatewayAdapter(accessor), /网关适配器配置无效/u);
    assert.equal(accessed, false);
  }
  assert.throws(() => createTelemetryLabCatalog("unknown"), /目录协议无效/u);
});

void test("Modbus RTU 与 SNMPv3 只允许固定离线 profile 且拒绝外部配置", async () => {
  for (const protocol of ["modbus-rtu", "snmpv3"]) {
    const first = createGatewayAdapter({ protocol, profile: "offline" });
    const second = createGatewayAdapter({ protocol, profile: "offline" });
    assert.notEqual(first, second);
    assert.deepEqual(
      Object.keys(first).sort((a, b) => a.localeCompare(b)),
      ["close", "connect", "read"],
    );
    const tags = createPeripheralLabCatalog(protocol).snapshot();
    assert.equal(tags.length, 1);
    assert.equal(
      tags[0].tagId,
      protocol === "modbus-rtu" ? "lab.modbus-rtu.level" : "lab.snmpv3.uptime",
    );
    assert.equal(tags[0].dataType, "number");
    assert.equal(tags[0].unit, protocol === "modbus-rtu" ? "%" : "s");
    await first.close();
    await second.close();
    const invalidProfiles =
      protocol === "modbus-rtu" ? ["docker", "remote"] : ["local", "docker", "remote"];
    for (const profile of invalidProfiles) {
      assert.throws(() => createGatewayAdapter({ protocol, profile }), /网关适配器配置无效/u);
    }
    for (const input of [
      { protocol, profile: "offline", host: "192.0.2.10" },
      { protocol, profile: "offline", port: "COM10" },
      { protocol, profile: "offline", oid: "1.3.6.1" },
      { protocol, profile: "offline", authKey: "无效凭据" },
      { protocol, profile: "offline", write: true },
    ]) {
      assert.throws(() => createGatewayAdapter(input), /网关适配器配置无效/u);
    }
    assert.throws(
      () => createGatewayAdapter({ protocol, profile: "offline" }, "无效凭据"),
      /网关适配器配置无效/u,
    );
    let accessed = false;
    const accessor = Object.defineProperty({ protocol }, "profile", {
      enumerable: true,
      get() {
        accessed = true;
        return "offline";
      },
    });
    assert.throws(() => createGatewayAdapter(accessor), /网关适配器配置无效/u);
    assert.equal(accessed, false);
  }
  assert.throws(() => createPeripheralLabCatalog("unknown"), /目录协议无效/u);
});

void test("Modbus RTU 本机串口 profile 仅允许显式启用的非生产双端点", async () => {
  const key = "SCADA_GATEWAY_MODBUS_RTU_PORT";
  const simulatorKey = "SCADA_GATEWAY_MODBUS_RTU_SIMULATOR_PORT";
  const enabledKey = "SCADA_GATEWAY_MODBUS_RTU_LAB_ENABLED";
  const previous = process.env[key];
  const previousSimulator = process.env[simulatorKey];
  const previousEnabled = process.env[enabledKey];
  const previousNodeEnv = process.env.NODE_ENV;
  const validPath = process.platform === "win32" ? "COM10" : "/dev/ttyUSB0";
  const secondPath = process.platform === "win32" ? "COM11" : "/dev/ttyUSB1";
  const invalidPath = process.platform === "win32" ? "COM257" : "/dev/../etc/passwd";
  try {
    delete process.env[key];
    delete process.env[simulatorKey];
    delete process.env[enabledKey];
    assert.throws(
      () => createGatewayAdapter({ protocol: "modbus-rtu", profile: "local" }),
      /实验未显式启用/u,
    );

    process.env[enabledKey] = "true";
    assert.throws(
      () => createGatewayAdapter({ protocol: "modbus-rtu", profile: "local" }),
      /串口路径配置无效/u,
    );

    process.env[key] = validPath;
    assert.throws(
      () => createGatewayAdapter({ protocol: "modbus-rtu", profile: "local" }),
      /串口路径配置无效/u,
    );

    process.env[simulatorKey] = validPath;
    assert.throws(
      () => createGatewayAdapter({ protocol: "modbus-rtu", profile: "local" }),
      /必须使用不同串口/u,
    );

    process.env[simulatorKey] = secondPath;
    const first = createGatewayAdapter({ protocol: "modbus-rtu", profile: "local" });
    const second = createGatewayAdapter({ protocol: "modbus-rtu", profile: "local" });
    assert.notEqual(first, second);
    assert.deepEqual(
      Object.keys(first).sort((a, b) => a.localeCompare(b)),
      ["close", "connect", "read"],
    );
    await first.close();
    await second.close();

    process.env[key] = invalidPath;
    assert.throws(
      () => createGatewayAdapter({ protocol: "modbus-rtu", profile: "local" }),
      /Modbus RTU|串口路径/u,
    );

    process.env[key] = validPath;
    process.env[simulatorKey] = secondPath;
    process.env.NODE_ENV = "production";
    assert.throws(
      () => createGatewayAdapter({ protocol: "modbus-rtu", profile: "local" }),
      /生产环境/u,
    );

    assert.throws(
      () =>
        createGatewayAdapter({
          protocol: "modbus-rtu",
          profile: "local",
          host: "192.0.2.10",
        }),
      /网关适配器配置无效/u,
    );
  } finally {
    if (previous === undefined) delete process.env[key];
    else process.env[key] = previous;
    if (previousSimulator === undefined) delete process.env[simulatorKey];
    else process.env[simulatorKey] = previousSimulator;
    if (previousEnabled === undefined) delete process.env[enabledKey];
    else process.env[enabledKey] = previousEnabled;
    if (previousNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousNodeEnv;
  }
});

void test("两种离线外围协议通过共享 Host 输出独立快照与增量", async () => {
  const sources = ["modbus-rtu", "snmpv3"].map((protocol) => {
    const catalog = createPeripheralLabCatalog(protocol);
    const records = [];
    return {
      records,
      definition: {
        sourceId: protocol,
        catalog,
        mappedTagIds: catalog.snapshot().map((tag) => tag.tagId),
        schedule: {
          intervalMs: 0,
          operationTimeoutMs: 500,
          cancellationGraceMs: 100,
          retryBaseMs: 5,
          retryMaxMs: 20,
          maxRetries: 0,
          batchLimit: 2,
        },
        createDriver: () => createGatewayAdapter({ protocol, profile: "offline" }),
        emit: (batch) => {
          records.push(batch);
        },
      },
    };
  });
  const host = new GatewayAcquisitionHost(
    sources.map((source) => source.definition),
    2,
  );
  const results = await host.run();
  assert.deepEqual(
    results.map(({ result }) => result),
    [0, 1].map(() => ({
      code: "COMPLETED",
      cleanup: "CLOSED",
      quarantined: false,
      deliveredBatches: 2,
      retries: 0,
    })),
  );
  for (const source of sources) {
    assert.deepEqual(
      source.records.map((batch) => batch.kind),
      ["snapshot", "delta"],
    );
    assert.deepEqual(
      source.records.map((batch) => batch.batchSequence),
      [1, 2],
    );
    assert.ok(
      source.records.every((batch) => batch.sessionId.startsWith(source.definition.sourceId + "-")),
    );
    assert.ok(source.records.every((batch) => batch.samples.length === 1));
    assert.ok(
      source.records.every((batch) => batch.samples[0].tagId === source.definition.mappedTagIds[0]),
    );
  }
  assert.notEqual(sources[0].records[0].sessionId, sources[1].records[0].sessionId);
  assert.deepEqual(
    sources[0].records.map((batch) => batch.samples[0].value),
    [21, 22],
  );
  assert.deepEqual(
    sources[1].records.map((batch) => batch.samples[0].value),
    [101, 102],
  );
});

void test("IEC 104 与 IEC 61850 严格区分回环和离线实验，目录保持隔离", async () => {
  for (const { protocol, profile, invalidProfile, tagId, unit } of [
    {
      protocol: "iec104",
      profile: "local",
      invalidProfile: "offline",
      tagId: "lab.iec104.level",
      unit: "%",
    },
    {
      protocol: "iec61850",
      profile: "offline",
      invalidProfile: "local",
      tagId: "lab.iec61850.current",
      unit: "A",
    },
  ]) {
    const first = createGatewayAdapter({ protocol, profile });
    const second = createGatewayAdapter({ protocol, profile });
    try {
      assert.notEqual(first, second);
      assert.deepEqual(
        Object.keys(first).sort((a, b) => a.localeCompare(b)),
        ["close", "connect", "read"],
      );
      const tags = createPowerLabCatalog(protocol).snapshot();
      assert.equal(tags.length, 1);
      assert.equal(tags[0].tagId, tagId);
      assert.equal(tags[0].dataType, "number");
      assert.equal(tags[0].unit, unit);
      if (protocol === "iec61850") {
        const signal = new AbortController().signal;
        await first.connect(signal);
        await second.connect(signal);
        const firstSample = await first.read(signal);
        assert.deepEqual(firstSample, await second.read(signal));
        assert.deepEqual(firstSample, [
          { tagId, value: 25.5, quality: "GOOD", sourceTimestamp: null },
        ]);
        assert.equal((await first.read(signal))[0].value, 26.5);
      }
    } finally {
      await Promise.all([first.close(), second.close()]);
    }
    for (const input of [
      { protocol, profile: invalidProfile },
      { protocol, profile: "docker" },
      { protocol, profile, host: "192.0.2.10" },
      { protocol, profile, port: 2404 },
      { protocol, profile, address: 1 },
      { protocol, profile, objectName: "未授权对象" },
      { protocol, profile, write: true },
    ]) {
      assert.throws(() => createGatewayAdapter(input), /网关适配器配置无效/u);
    }
    assert.throws(
      () => createGatewayAdapter({ protocol, profile }, "无效凭据"),
      /网关适配器配置无效/u,
    );
    let accessed = false;
    const accessor = Object.defineProperty({ protocol }, "profile", {
      enumerable: true,
      get() {
        accessed = true;
        return profile;
      },
    });
    assert.throws(() => createGatewayAdapter(accessor), /网关适配器配置无效/u);
    assert.equal(accessed, false);
  }
  assert.throws(() => createPowerLabCatalog("unknown"), /目录协议无效/u);
});

void test("Sparkplug B 静态注册严格区分离线和独立 Broker 实验", async () => {
  const signal = new AbortController().signal;
  const driver = createGatewayAdapter({ protocol: "sparkplug", profile: "offline" });
  try {
    await driver.connect(signal);
    assert.deepEqual(await driver.read(signal), [
      { tagId: "lab.sparkplug.level", value: 21, quality: "GOOD", sourceTimestamp: null },
    ]);
    assert.equal((await driver.read(signal))[0].value, 22);
  } finally {
    await driver.close();
  }
  const broker = createGatewayAdapter(
    { protocol: "sparkplug", profile: "broker-local" },
    "x".repeat(43),
  );
  await broker.close();
  await assert.rejects(() => broker.connect(signal), /不能重复连接/u);
  for (const password of [undefined, null, "", "x".repeat(42)]) {
    assert.throws(
      () => createGatewayAdapter({ protocol: "sparkplug", profile: "broker-local" }, password),
      /凭据格式无效/u,
    );
  }
  for (const input of [
    { protocol: "sparkplug", profile: "broker-local", host: "192.0.2.10" },
    { protocol: "sparkplug", profile: "broker-local", topic: "#" },
    { protocol: "sparkplug", profile: "broker-local", write: true },
    { protocol: "sparkplug", profile: "local" },
    { protocol: "sparkplug", profile: "docker" },
    { protocol: "sparkplug", profile: "offline", host: "192.0.2.10" },
    { protocol: "sparkplug", profile: "offline", topic: "#" },
    { protocol: "sparkplug", profile: "offline", write: true },
  ]) {
    assert.throws(() => createGatewayAdapter(input), /网关适配器配置无效/u);
  }
  assert.throws(
    () => createGatewayAdapter({ protocol: "sparkplug", profile: "offline" }, "无效凭据"),
    /网关适配器配置无效/u,
  );
  let accessed = false;
  const accessor = Object.defineProperty({ protocol: "sparkplug" }, "profile", {
    enumerable: true,
    get() {
      accessed = true;
      return "offline";
    },
  });
  assert.throws(() => createGatewayAdapter(accessor), /网关适配器配置无效/u);
  assert.equal(accessed, false);
});

void test("HTTP / REST 仅注册本机只读实验且拒绝任意端点、方法、凭据和访问器", async () => {
  const first = createGatewayAdapter({ protocol: "http-rest", profile: "local" });
  const second = createGatewayAdapter({ protocol: "http-rest", profile: "local" });
  assert.notEqual(first, second);
  assert.deepEqual(
    Object.keys(first).sort((a, b) => a.localeCompare(b)),
    ["close", "connect", "read"],
  );
  await first.close();
  await second.close();
  for (const configuration of [
    { protocol: "http-rest", profile: "docker" },
    { protocol: "http-rest", profile: "local", url: "http://192.0.2.10" },
    { protocol: "http-rest", profile: "local", method: "POST" },
    { protocol: "http-rest", profile: "local", headers: {} },
    { protocol: "http-rest", profile: "local", port: 1 },
    { protocol: "http-rest", profile: "local", path: "/other" },
  ]) {
    assert.throws(() => createGatewayAdapter(configuration), /网关适配器配置无效/u);
  }
  assert.throws(
    () => createGatewayAdapter({ protocol: "http-rest", profile: "local" }, "无效凭据"),
    /网关适配器配置无效/u,
  );
  let accessed = false;
  const accessor = Object.defineProperty({ protocol: "http-rest" }, "profile", {
    enumerable: true,
    get() {
      accessed = true;
      return "local";
    },
  });
  assert.throws(() => createGatewayAdapter(accessor), /网关适配器配置无效/u);
  assert.equal(accessed, false);
  assert.equal(createHttpRestLabCatalog().snapshot()[0].tagId, "lab.http-rest.level");
});

void test("MC / SLMP 仅注册本机固定只读实验且拒绝任意地址、写入及访问器", async () => {
  const first = createGatewayAdapter({ protocol: "mc", profile: "local" });
  const second = createGatewayAdapter({ protocol: "mc", profile: "local" });
  assert.notEqual(first, second);
  assert.deepEqual(
    Object.keys(first).sort((a, b) => a.localeCompare(b)),
    ["close", "connect", "read"],
  );
  await first.close();
  await second.close();
  for (const configuration of [
    { protocol: "mc", profile: "docker" },
    { protocol: "mc", profile: "local", host: "192.0.2.10" },
    { protocol: "mc", profile: "local", port: 1 },
    { protocol: "mc", profile: "local", address: "D101" },
    { protocol: "mc", profile: "local", command: 0x1401 },
    { protocol: "mc", profile: "local", write: true },
  ]) {
    assert.throws(() => createGatewayAdapter(configuration), /网关适配器配置无效/u);
  }
  assert.throws(
    () => createGatewayAdapter({ protocol: "mc", profile: "local" }, "无效凭据"),
    /网关适配器配置无效/u,
  );
  let accessed = false;
  const accessor = Object.defineProperty({ protocol: "mc" }, "profile", {
    enumerable: true,
    get() {
      accessed = true;
      return "local";
    },
  });
  assert.throws(() => createGatewayAdapter(accessor), /网关适配器配置无效/u);
  assert.equal(accessed, false);
  assert.equal(createMcLabCatalog().snapshot()[0].tagId, "lab.mc.level");
});

void test("FINS 仅注册本机固定只读实验且拒绝任意地址、写入及访问器", async () => {
  const first = createGatewayAdapter({ protocol: "fins", profile: "local" });
  const second = createGatewayAdapter({ protocol: "fins", profile: "local" });
  assert.notEqual(first, second);
  assert.deepEqual(
    Object.keys(first).sort((a, b) => a.localeCompare(b)),
    ["close", "connect", "read"],
  );
  await first.close();
  await second.close();
  for (const configuration of [
    { protocol: "fins", profile: "docker" },
    { protocol: "fins", profile: "local", host: "192.0.2.10" },
    { protocol: "fins", profile: "local", port: 1 },
    { protocol: "fins", profile: "local", address: "DM101" },
    { protocol: "fins", profile: "local", command: 0x0102 },
    { protocol: "fins", profile: "local", write: true },
  ]) {
    assert.throws(() => createGatewayAdapter(configuration), /网关适配器配置无效/u);
  }
  assert.throws(
    () => createGatewayAdapter({ protocol: "fins", profile: "local" }, "无效凭据"),
    /网关适配器配置无效/u,
  );
  let accessed = false;
  const accessor = Object.defineProperty({ protocol: "fins" }, "profile", {
    enumerable: true,
    get() {
      accessed = true;
      return "local";
    },
  });
  assert.throws(() => createGatewayAdapter(accessor), /网关适配器配置无效/u);
  assert.equal(accessed, false);
  assert.equal(createFinsLabCatalog().snapshot()[0].tagId, "lab.fins.level");
});

void test("二十个版本化设备实验模板复用全部既有协议目录和固定 profile", () => {
  const expected = [
    {
      id: "opcua-local-v1",
      protocol: "opcua",
      profile: "local",
      catalog: createSyntheticGatewayCatalog(),
    },
    {
      id: "opcua-docker-v1",
      protocol: "opcua",
      profile: "docker",
      catalog: createSyntheticGatewayCatalog(),
    },
    {
      id: "modbus-local-v1",
      protocol: "modbus",
      profile: "local",
      catalog: createModbusLabCatalog(),
    },
    {
      id: "modbus-docker-v1",
      protocol: "modbus",
      profile: "docker",
      catalog: createModbusLabCatalog(),
    },
    { id: "mqtt-local-v1", protocol: "mqtt", profile: "local", catalog: createMqttLabCatalog() },
    { id: "mqtt-docker-v1", protocol: "mqtt", profile: "docker", catalog: createMqttLabCatalog() },
    { id: "s7-local-v1", protocol: "s7", profile: "local", catalog: createPlcLabCatalog("s7") },
    {
      id: "enip-local-v1",
      protocol: "enip",
      profile: "local",
      catalog: createPlcLabCatalog("enip"),
    },
    {
      id: "dnp3-local-v1",
      protocol: "dnp3",
      profile: "local",
      catalog: createTelemetryLabCatalog("dnp3"),
    },
    {
      id: "bacnet-local-v1",
      protocol: "bacnet",
      profile: "local",
      catalog: createTelemetryLabCatalog("bacnet"),
    },
    {
      id: "modbus-rtu-offline-v1",
      protocol: "modbus-rtu",
      profile: "offline",
      catalog: createPeripheralLabCatalog("modbus-rtu"),
    },
    {
      id: "modbus-rtu-local-v1",
      protocol: "modbus-rtu",
      profile: "local",
      catalog: createPeripheralLabCatalog("modbus-rtu"),
    },
    {
      id: "snmpv3-offline-v1",
      protocol: "snmpv3",
      profile: "offline",
      catalog: createPeripheralLabCatalog("snmpv3"),
    },
    {
      id: "iec104-local-v1",
      protocol: "iec104",
      profile: "local",
      catalog: createPowerLabCatalog("iec104"),
    },
    {
      id: "iec61850-offline-v1",
      protocol: "iec61850",
      profile: "offline",
      catalog: createPowerLabCatalog("iec61850"),
    },
    {
      id: "sparkplug-offline-v1",
      protocol: "sparkplug",
      profile: "offline",
      catalog: createSparkplugLabCatalog(),
    },
    {
      id: "sparkplug-broker-local-v1",
      protocol: "sparkplug",
      profile: "broker-local",
      catalog: createSparkplugLabCatalog(),
    },
    {
      id: "http-rest-local-v1",
      protocol: "http-rest",
      profile: "local",
      catalog: createHttpRestLabCatalog(),
    },
    { id: "mc-local-v1", protocol: "mc", profile: "local", catalog: createMcLabCatalog() },
    { id: "fins-local-v1", protocol: "fins", profile: "local", catalog: createFinsLabCatalog() },
  ];
  const templates = listGatewayLabTemplates();
  assert.deepEqual(
    templates.map((item) => item.templateId),
    expected.map(({ id }) => id),
  );
  assert.equal(new Set(templates.map((item) => item.configuration.protocol)).size, 15);
  assert.ok(Object.isFrozen(templates));
  for (const { id, protocol, profile, catalog } of expected) {
    const item = getGatewayLabTemplate(id);
    assert.equal(item.version, 1);
    assert.equal(item.experimental, true);
    assert.equal(item.readOnly, true);
    assert.deepEqual(item.configuration, { protocol, profile });
    assert.deepEqual(item.tags, catalog.snapshot());
    assert.deepEqual(
      item,
      templates.find((template) => template.templateId === id),
    );
    assert.ok(Object.isFrozen(item));
    assert.ok(Object.isFrozen(item.configuration));
    assert.ok(Object.isFrozen(item.tags));
    assert.ok(item.tags.every((tag) => Object.isFrozen(tag)));
  }
});

void test("设备实验模板独立冻结且拒绝未知版本、用户对象及隐式转换", () => {
  const first = getGatewayLabTemplate("sparkplug-offline-v1");
  const second = getGatewayLabTemplate("sparkplug-offline-v1");
  assert.deepEqual(first, second);
  assert.notEqual(first, second);
  assert.notEqual(first.tags, second.tags);
  assert.notEqual(first.tags[0], second.tags[0]);
  assert.equal(Reflect.set(first.configuration, "profile", "local"), false);
  assert.equal(Reflect.set(first.tags[0], "tagId", "其他标识"), false);
  let converted = false;
  const input = {
    toString() {
      converted = true;
      return "sparkplug-offline-v1";
    },
  };
  for (const id of [
    null,
    1,
    {},
    input,
    "__proto__",
    "sparkplug-local-v1",
    "sparkplug-offline-v2",
  ]) {
    assert.throws(() => getGatewayLabTemplate(id), /模板标识无效/u);
  }
  assert.equal(converted, false);
  assert.deepEqual(getGatewayLabTemplate("sparkplug-offline-v1"), second);
});

void test("四种离线设备模板通过共享 Host 输出独立快照及增量", async () => {
  const sources = ["modbus-rtu", "snmpv3", "iec61850", "sparkplug"].map((protocol) => {
    const template = getGatewayLabTemplate(protocol + "-offline-v1");
    const records = [];
    return {
      records,
      definition: {
        sourceId: protocol,
        catalog: new TagDefinitionCatalog(template.tags),
        mappedTagIds: template.tags.map((tag) => tag.tagId),
        schedule: {
          intervalMs: 0,
          operationTimeoutMs: 500,
          cancellationGraceMs: 100,
          retryBaseMs: 5,
          retryMaxMs: 20,
          maxRetries: 0,
          batchLimit: 2,
        },
        createDriver: () => createGatewayAdapter(template.configuration),
        emit: (batch) => {
          records.push(batch);
        },
      },
    };
  });
  const host = new GatewayAcquisitionHost(
    sources.map((source) => source.definition),
    4,
  );
  const results = await host.run();
  assert.deepEqual(
    results.map(({ result }) => result),
    sources.map(() => ({
      code: "COMPLETED",
      cleanup: "CLOSED",
      quarantined: false,
      deliveredBatches: 2,
      retries: 0,
    })),
  );
  for (const source of sources) {
    assert.deepEqual(
      source.records.map((batch) => batch.kind),
      ["snapshot", "delta"],
    );
    assert.deepEqual(
      source.records.map((batch) => batch.batchSequence),
      [1, 2],
    );
    assert.ok(
      source.records.every((batch) => batch.sessionId.startsWith(source.definition.sourceId + "-")),
    );
    assert.ok(source.records.every((batch) => batch.samples.length === 1));
    assert.ok(
      source.records.every((batch) => batch.samples[0].tagId === source.definition.mappedTagIds[0]),
    );
  }
  assert.equal(new Set(sources.map((source) => source.records[0].sessionId)).size, 4);
  assert.deepEqual(
    sources.map((source) => source.records.map((batch) => batch.samples[0].value)),
    [
      [21, 22],
      [101, 102],
      [25.5, 26.5],
      [21, 22],
    ],
  );
});
