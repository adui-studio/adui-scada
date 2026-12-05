import assert from "node:assert/strict";
import test from "node:test";
import ModbusRTU from "modbus-serial";
import { startModbusLabServer } from "../src/server.mjs";

const CONNECT_TIMEOUT_MS = 1500;
const TEST_TIMEOUT_MS = 10000;

// 先设置 TCP 连接超时，连接后再设置独立的 Modbus 事务超时。
async function withProtocolClient(unitId, responseTimeout, run) {
  const client = new ModbusRTU();
  const simulator = await startModbusLabServer("local");
  try {
    client.setID(unitId);
    await client.connectTCP("127.0.0.1", { port: 1502, timeout: CONNECT_TIMEOUT_MS });
    client.setTimeout(responseTimeout);
    await run(client);
  } finally {
    try {
      // 固定版本 destroy 取消待处理事务并销毁 Socket，不等待可能丢失的 close 回调。
      client.destroy(() => undefined);
    } finally {
      await simulator.close();
    }
  }
}

function assertExceptionCode(error, expectedCode, label) {
  assert.equal(error?.modbusCode, expectedCode, label);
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

void test(
  "真实 Modbus TCP Server 读取 FC01-FC04 并拒绝写入及未授权功能码",
  { timeout: TEST_TIMEOUT_MS },
  async () => {
    await withProtocolClient(1, 500, async (client) => {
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
        { label: "FC05", run: () => client.writeCoil(0, false) },
        { label: "FC06", run: () => client.writeRegister(0, 999) },
        { label: "FC15", run: () => client.writeCoils(0, [false, true]) },
        { label: "FC16", run: () => client.writeRegisters(0, [999, 998]) },
        { label: "FC22", run: () => client.maskWriteRegister(0, 0xffff, 0) },
        { label: "FC23", run: () => writeFunction23(client) },
        // FC08 子功能 0 与两个数据字节构成完整诊断请求，不能发送会被上游丢弃的空报文。
        { label: "FC08", run: () => client.customFunction(8, [0, 0, 0, 0]) },
        { label: "FC43", run: () => client.readDeviceIdentification(1, 0) },
      ];
      for (const { label, run } of writeAttempts) {
        await assert.rejects(run(), (error) => assertExceptionCode(error, 0x01, label), label);
      }

      const invalidReads = [
        { label: "FC01", run: () => client.readCoils(1, 1) },
        { label: "FC02", run: () => client.readDiscreteInputs(1, 1) },
        { label: "FC03", run: () => client.readHoldingRegisters(2, 1) },
        { label: "FC04", run: () => client.readInputRegisters(1, 1) },
      ];
      for (const { label, run } of invalidReads) {
        await assert.rejects(run(), (error) => assertExceptionCode(error, 0x02, label), label);
      }

      const coilsAfter = await client.readCoils(0, 1);
      const discreteAfter = await client.readDiscreteInputs(0, 1);
      const holdingAfter = await client.readHoldingRegisters(0, 2);
      const inputAfter = await client.readInputRegisters(0, 1);
      assert.equal(coilsAfter.data[0], true);
      assert.equal(discreteAfter.data[0], false);
      assert.deepEqual(holdingAfter.data, [400, 0]);
      assert.deepEqual(inputAfter.data, [1200]);
    });
  },
);

void test(
  "错误 Unit ID 被 ServerTCP 忽略，客户端只能观察到响应超时",
  { timeout: TEST_TIMEOUT_MS },
  async () => {
    await withProtocolClient(2, 150, async (client) => {
      await assert.rejects(client.readCoils(0, 1), (error) => {
        assert.equal(error?.errno, "ETIMEDOUT");
        return true;
      });

      // 同一连接恢复正确 Unit ID 后必须读取成功，排除 TCP 已断开造成的假超时。
      client.setID(1);
      assert.equal((await client.readCoils(0, 1)).data[0], true);
    });
  },
);

void test(
  "协议断言失败后仍释放客户端与模拟器并允许重新监听固定端口",
  { timeout: TEST_TIMEOUT_MS },
  async () => {
    await assert.rejects(
      withProtocolClient(1, 500, async (client) => {
        assert.equal((await client.readCoils(0, 1)).data[0], true);
        throw new Error("模拟协议断言失败");
      }),
      /模拟协议断言失败/u,
    );

    await withProtocolClient(1, 500, async (client) => {
      assert.deepEqual((await client.readHoldingRegisters(0, 2)).data, [400, 0]);
    });
  },
);
