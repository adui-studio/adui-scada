import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import test from "node:test";
import ModbusRTU from "modbus-serial";
import { createGatewayAdapter } from "../src/adapter-registry.ts";
import { createModbusLabCatalog } from "../src/drivers/modbus/modbus-lab-catalog.ts";
import { MODBUS_GATEWAY_TAG_IDS } from "../src/drivers/modbus/modbus-bindings.ts";
import { startModbusLabServer } from "../../modbus-simulator/src/server.mjs";

const ServerTCP = ModbusRTU.ServerTCP;

function closeServer(server) {
  return new Promise((resolve, reject) => {
    server.close((error) => {
      if (error) reject(error);
      else resolve();
    });
  });
}

function startServer(vector) {
  const server = new ServerTCP(vector, {
    host: "127.0.0.1",
    port: 1502,
    unitID: 1,
  });
  server.on("socketError", () => undefined);
  server.on("error", () => undefined);
  return new Promise((resolve, reject) => {
    let initialized = false;
    server.once("serverError", () => {
      if (!initialized) reject(new Error("Modbus TCP 测试服务器启动失败"));
    });
    server.once("initialized", () => {
      initialized = true;
      resolve({ close: () => closeServer(server) });
    });
  });
}

void test("Modbus TCP Driver 映射 FC01-FC04、质量码及空源时间", async () => {
  const simulator = await startModbusLabServer("local");
  const driver = createGatewayAdapter({ protocol: "modbus", profile: "local" });
  let replacement;

  try {
    const catalog = createModbusLabCatalog();
    assert.deepEqual(
      catalog.snapshot().map(({ tagId }) => tagId),
      MODBUS_GATEWAY_TAG_IDS,
    );

    await driver.connect(new AbortController().signal);
    const initial = await driver.read(new AbortController().signal);
    assert.deepEqual(
      initial.map(({ tagId }) => tagId),
      MODBUS_GATEWAY_TAG_IDS,
    );
    assert.deepEqual(
      initial.map(({ value }) => value),
      [true, false, 40, 12],
    );
    assert.ok(initial.every(({ sourceTimestamp }) => sourceTimestamp === null));

    simulator.advance();
    simulator.advance();
    const uncertain = await driver.read(new AbortController().signal);
    assert.deepEqual([uncertain[2]?.quality, uncertain[2]?.value], ["UNCERTAIN", 42]);

    simulator.advance();
    const bad = await driver.read(new AbortController().signal);
    assert.deepEqual([bad[2]?.quality, bad[2]?.value], ["BAD", null]);
    assert.ok(bad.every(({ sourceTimestamp }) => sourceTimestamp === null));

    await driver.close();
    await driver.close();
    await assert.rejects(driver.read(new AbortController().signal), /Modbus TCP 尚未连接/u);
    await assert.rejects(driver.connect(new AbortController().signal), /不能重复连接/u);

    replacement = createGatewayAdapter({ protocol: "modbus", profile: "local" });
    await replacement.connect(new AbortController().signal);
    assert.equal((await replacement.read(new AbortController().signal)).length, 4);
  } finally {
    await driver.close();
    if (replacement) await replacement.close();
    await simulator.close();
  }
});

void test("Modbus TCP 未知质量码使整批读取失败", async () => {
  const server = await startServer({
    getCoil: () => true,
    getDiscreteInput: () => false,
    getHoldingRegister: (address) => (address === 0 ? 400 : 3),
    getInputRegister: () => 1200,
  });
  const driver = createGatewayAdapter({ protocol: "modbus", profile: "local" });

  try {
    await driver.connect(new AbortController().signal);
    await assert.rejects(driver.read(new AbortController().signal), /Modbus TCP 质量码无效/u);
  } finally {
    await driver.close();
    await server.close();
  }
});

void test("Modbus TCP 取消中的请求会销毁客户端且不返回部分样本", async () => {
  let notifyRead;
  const readStarted = new Promise((resolve) => {
    notifyRead = resolve;
  });
  const server = await startServer({
    async getCoil() {
      notifyRead();
      await delay(150);
      return true;
    },
    getDiscreteInput: () => false,
    getHoldingRegister: (address) => (address === 0 ? 400 : 0),
    getInputRegister: () => 1200,
  });
  const driver = createGatewayAdapter({ protocol: "modbus", profile: "local" });
  const controller = new AbortController();

  try {
    await driver.connect(new AbortController().signal);
    const reading = driver.read(controller.signal);
    await readStarted;
    controller.abort();
    await assert.rejects(reading, /Modbus TCP 操作已取消/u);
    await driver.close();
    await delay(180);
  } finally {
    await driver.close();
    await server.close();
  }
});
