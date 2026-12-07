import assert from "node:assert/strict";
import { test } from "node:test";
import { createGatewayAdapter } from "../src/adapter-registry.ts";
import { MqttLabReceiveDriver } from "../src/drivers/mqtt/mqtt-lab-receive-driver.ts";
import { SyntheticGatewayDriver } from "../src/synthetic-driver.ts";
import { createPlcLabCatalog } from "../src/drivers/plc-lab/plc-lab-catalog.ts";
import { createTelemetryLabCatalog } from "../src/drivers/telemetry-lab/telemetry-lab-catalog.ts";
import { createPeripheralLabCatalog } from "../src/drivers/peripheral-lab/peripheral-lab-catalog.ts";
import { createPowerLabCatalog } from "../src/drivers/power-lab/power-lab-catalog.ts";
import { GatewayAcquisitionHost } from "../src/acquisition-host.ts";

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

void test("Modbus RTU 与 SNMPv3 仅允许离线 profile 且拒绝外部配置", async () => {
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
    for (const input of [
      { protocol, profile: "local" },
      { protocol, profile: "docker" },
      { protocol, profile: "offline", host: "192.0.2.10" },
      { protocol, profile: "offline", port: "COM1" },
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
