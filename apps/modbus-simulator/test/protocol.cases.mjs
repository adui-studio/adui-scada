import assert from "node:assert/strict";
import test from "node:test";
import ModbusRTU from "modbus-serial";
import { startModbusLabServer } from "../src/server.mjs";

function closeClient(client) {
  return new Promise((resolve, reject) => {
    client.close((error) => {
      if (error) reject(error);
      else resolve();
    });
  });
}

function assertExceptionCode(error, expectedCode) {
  assert.equal(error?.modbusCode, expectedCode);
  return true;
}

function writeFunction23(client) {
  return new Promise((resolve, reject) => {
    client.writeFC23(1, 0, 1, 0, 1, [999], (error, result) => {
      if (error) reject(error);
      else resolve(result);
    });
  });
}

void test("真实 Modbus TCP Server 读取 FC01-FC04 并拒绝写入及未授权功能码", async () => {
  const simulator = await startModbusLabServer("local");
  const client = new ModbusRTU();
  client.setID(1);
  client.setTimeout(500);

  try {
    await client.connectTCP("127.0.0.1", { port: 1502 });
    const coils = await client.readCoils(0, 1);
    const discreteInputs = await client.readDiscreteInputs(0, 1);
    const holdingRegisters = await client.readHoldingRegisters(0, 2);
    const inputRegisters = await client.readInputRegisters(0, 1);
    assert.equal(coils.data.length, 8);
    assert.equal(coils.data[0], true);
    assert.ok(coils.data.slice(1).every((value) => value === false));
    assert.equal(discreteInputs.data.length, 8);
    assert.equal(discreteInputs.data[0], false);
    assert.ok(discreteInputs.data.slice(1).every((value) => value === false));
    assert.deepEqual(holdingRegisters.data, [400, 0]);
    assert.deepEqual(inputRegisters.data, [1200]);

    const writeAttempts = [
      () => client.writeCoil(0, false),
      () => client.writeRegister(0, 999),
      () => client.writeCoils(0, [false, true]),
      () => client.writeRegisters(0, [999, 998]),
      () => client.maskWriteRegister(0, 0xffff, 0),
      () => writeFunction23(client),
      () => client.customFunction(8, []),
    ];
    for (const attempt of writeAttempts) {
      await assert.rejects(attempt(), (error) => assertExceptionCode(error, 0x01));
    }

    const invalidReads = [
      () => client.readCoils(1, 1),
      () => client.readDiscreteInputs(1, 1),
      () => client.readHoldingRegisters(2, 1),
      () => client.readInputRegisters(1, 1),
    ];
    for (const read of invalidReads) {
      await assert.rejects(read(), (error) => assertExceptionCode(error, 0x02));
    }

    const coilsAfter = await client.readCoils(0, 1);
    const discreteAfter = await client.readDiscreteInputs(0, 1);
    const holdingAfter = await client.readHoldingRegisters(0, 2);
    const inputAfter = await client.readInputRegisters(0, 1);
    assert.equal(coilsAfter.data[0], true);
    assert.equal(discreteAfter.data[0], false);
    assert.deepEqual(holdingAfter.data, [400, 0]);
    assert.deepEqual(inputAfter.data, [1200]);
  } finally {
    await closeClient(client);
    await simulator.close();
  }
});

void test("错误 Unit ID 被 ServerTCP 忽略，客户端只能观察到响应超时", async () => {
  const simulator = await startModbusLabServer("local");
  const client = new ModbusRTU();
  client.setID(2);
  client.setTimeout(150);

  try {
    await client.connectTCP("127.0.0.1", { port: 1502 });
    await assert.rejects(client.readCoils(0, 1), (error) => {
      assert.equal(error?.errno, "ETIMEDOUT");
      return true;
    });
  } finally {
    await closeClient(client);
    await simulator.close();
  }
});
