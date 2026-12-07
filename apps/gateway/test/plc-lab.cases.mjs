import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { createServer } from "node:net";
import { test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import {
  createPlcLabGatewayDriver,
  ENIP_LAB_PORT,
  S7_LAB_PORT,
} from "../src/drivers/plc-lab/plc-lab-driver.ts";

/** 独立模拟器只接受固定请求，测试不会连接现场地址。 */
async function withSimulator(protocol, scenario, run) {
  const sockets = new Set();
  let requests = 0;
  let invalid = false;
  let receivedRead;
  const readReceived = new Promise((resolve) => {
    receivedRead = resolve;
  });
  const port = protocol === "s7" ? S7_LAB_PORT : ENIP_LAB_PORT;
  const server = createServer((socket) => {
    sockets.add(socket);
    socket.on("error", () => undefined);
    socket.on("close", () => sockets.delete(socket));
    let buffered = Buffer.alloc(0);
    let step = 0;
    socket.on("data", (chunk) => {
      if (buffered.length + chunk.length > 256) {
        invalid = true;
        socket.destroy();
        return;
      }
      buffered = Buffer.concat([buffered, chunk]);
      const headerLength = protocol === "s7" ? 4 : 24;
      if (buffered.length < headerLength) return;
      const length = protocol === "s7" ? buffered.readUInt16BE(2) : 24 + buffered.readUInt16LE(2);
      if (length < headerLength || length > 256 || buffered.length > length) {
        invalid = true;
        socket.destroy();
        return;
      }
      if (buffered.length !== length) return;
      const request = buffered;
      buffered = Buffer.alloc(0);
      step += 1;
      requests += 1;
      try {
        let response;
        const isRead = protocol === "s7" ? step >= 3 : step >= 2;
        if (protocol === "s7") {
          if (step === 1) {
            assert.equal(request.toString("hex"), "0300001611e00000000100c1020100c2020102c0010a");
            response = Buffer.from("0300001611d00001000200c1020100c2020102c0010a", "hex");
          } else if (step === 2) {
            assert.equal(
              request.toString("hex"),
              "0300001902f08032010000000100080000f0000001000101e0",
            );
            response = Buffer.from("0300001b02f080320300000001000800000000f0000001000101e0", "hex");
          } else {
            assert.equal(request.length, 31);
            assert.equal(request.readUInt16BE(11), step - 1);
            assert.equal(request.subarray(17).toString("hex"), "0401120a10020002000184000000");
            assert.equal(request.subarray(0, 11).toString("hex"), "0300001f02f08032010000");
            assert.equal(request.subarray(13, 17).toString("hex"), "000e0000");
            response = Buffer.from("0300001b02f0803203000000000002000600000401ff0400100000", "hex");
            response.writeUInt16BE(step - 1, 11);
            response.writeInt16BE(scenario === "range" ? 1001 : step * 100, 25);
          }
        } else {
          assert.equal(request.readUInt32LE(8), 0);
          assert.equal(request.readUInt32LE(12), step);
          assert.equal(request.readUInt32LE(16), 0);
          assert.equal(request.readUInt32LE(20), 0);
          const header = Buffer.alloc(24);
          header.writeUInt32LE(41, 4);
          header.writeUInt32LE(step, 12);
          if (step === 1) {
            assert.equal(request.readUInt16LE(0), 0x65);
            assert.equal(request.readUInt32LE(4), 0);
            assert.equal(request.subarray(24).toString("hex"), "01000000");
            header.writeUInt16LE(0x65, 0);
            header.writeUInt16LE(4, 2);
            response = Buffer.concat([header, Buffer.from("01000000", "hex")]);
          } else {
            assert.equal(request.readUInt16LE(0), 0x6f);
            assert.equal(request.readUInt32LE(4), 41);
            assert.equal(
              request.subarray(24).toString("hex"),
              "000000000000020000000000b2000e004c0591084c616256616c75650100",
            );
            header.writeUInt16LE(0x6f, 0);
            header.writeUInt16LE(26, 2);
            const body = Buffer.from("000000000000020000000000b2000a00cc000000c40000000000", "hex");
            body.writeInt32LE(scenario === "range" ? 1001 : step * 100, 22);
            response = Buffer.concat([header, body]);
          }
        }
        if (isRead) {
          receivedRead?.();
          if (scenario === "silent") return;
          if (scenario === "identity") response[protocol === "s7" ? 12 : 4] ^= 1;
          if (scenario === "status") response[protocol === "s7" ? 21 : 42] ^= 1;
          if (scenario === "oversize") {
            if (protocol === "s7") response.writeUInt16BE(response.length + 1, 2);
            else response.writeUInt16LE(response.length - 23, 2);
            response = Buffer.concat([response, Buffer.from([0])]);
          }
          if (scenario === "fragment") {
            socket.write(response.subarray(0, 3));
            void delay(10).then(() => {
              if (!socket.destroyed) socket.write(response.subarray(3));
            });
            return;
          }
        }
        if (!isRead && scenario === "handshake") response[protocol === "s7" ? 5 : 8] ^= 1;
        socket.write(response);
      } catch {
        invalid = true;
        socket.destroy();
      }
    });
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", resolve);
  });
  try {
    await run({ readReceived, requestCount: () => requests });
    assert.equal(invalid, false, "模拟器不得接收到非固定只读请求");
  } finally {
    for (const socket of sockets) socket.destroy();
    await new Promise((resolve) => server.close(resolve));
  }
}

for (const protocol of ["s7", "enip"]) {
  void test(`${protocol} 固定只读连接和两次真实分片采样`, async () => {
    await withSimulator(protocol, "fragment", async ({ requestCount }) => {
      const driver = createPlcLabGatewayDriver(protocol, "local");
      const signal = new AbortController().signal;
      try {
        await driver.connect(signal);
        const first = await driver.read(signal);
        const second = await driver.read(signal);
        const firstValue = protocol === "s7" ? 30 : 20;
        assert.deepEqual(first, [
          {
            tagId: `lab.${protocol}.level`,
            value: firstValue,
            quality: "GOOD",
            sourceTimestamp: null,
          },
        ]);
        assert.equal(second[0].value, firstValue + 10);
        assert.equal(requestCount(), protocol === "s7" ? 4 : 3);
        assert.ok(Object.isFrozen(first));
        assert.ok(Object.isFrozen(first[0]));
        assert.deepEqual(
          Object.keys(driver).sort((a, b) => a.localeCompare(b)),
          ["close", "connect", "read"],
        );
      } finally {
        await driver.close();
      }
      await driver.close();
      await assert.rejects(() => driver.read(signal), /读取状态无效/u);
    });
  });

  for (const scenario of ["identity", "status", "range", "oversize"]) {
    void test(`${protocol} 拒绝异常模拟响应：${scenario}`, async () => {
      await withSimulator(protocol, scenario, async () => {
        const driver = createPlcLabGatewayDriver(protocol, "local");
        const signal = new AbortController().signal;
        try {
          await driver.connect(signal);
          await assert.rejects(() => driver.read(signal), /响应/u);
          await assert.rejects(() => driver.read(signal), /读取状态无效/u);
        } finally {
          await driver.close();
        }
      });
    });
  }

  void test(`${protocol} 拒绝错误握手并关闭连接`, async () => {
    await withSimulator(protocol, "handshake", async () => {
      const driver = createPlcLabGatewayDriver(protocol, "local");
      const signal = new AbortController().signal;
      try {
        await assert.rejects(() => driver.connect(signal), /响应/u);
        await assert.rejects(() => driver.read(signal), /读取状态无效/u);
      } finally {
        await driver.close();
      }
    });
  });

  void test(`${protocol} 静默读取在固定期限内失败关闭`, async () => {
    await withSimulator(protocol, "silent", async () => {
      const driver = createPlcLabGatewayDriver(protocol, "local");
      const signal = new AbortController().signal;
      try {
        await driver.connect(signal);
        await assert.rejects(() => driver.read(signal), /操作超时/u);
        await assert.rejects(() => driver.read(signal), /读取状态无效/u);
      } finally {
        await driver.close();
      }
    });
  });

  void test(`${protocol} 主动关闭等待在途读取结束且拒绝旧会话`, async () => {
    await withSimulator(protocol, "silent", async ({ readReceived }) => {
      const driver = createPlcLabGatewayDriver(protocol, "local");
      const signal = new AbortController().signal;
      try {
        await driver.connect(signal);
        const rejected = assert.rejects(driver.read(signal), /连接已关闭/u);
        await readReceived;
        await driver.close();
        await rejected;
        await assert.rejects(() => driver.read(signal), /读取状态无效/u);
      } finally {
        await driver.close();
      }
    });
  });

  void test(`${protocol} 取消在途读取并拒绝并发读取`, async () => {
    await withSimulator(protocol, "silent", async ({ readReceived }) => {
      const driver = createPlcLabGatewayDriver(protocol, "local");
      const controller = new AbortController();
      try {
        await driver.connect(controller.signal);
        const pending = driver.read(controller.signal);
        const rejected = assert.rejects(pending, /已取消/u);
        await readReceived;
        await assert.rejects(() => driver.read(controller.signal), /读取状态无效/u);
        controller.abort();
        await rejected;
        await assert.rejects(() => driver.connect(new AbortController().signal), /连接状态无效/u);
      } finally {
        await driver.close();
      }
    });
  });
}

void test("固定实验拒绝任意 profile 和未知协议，关闭前不发起连接", async () => {
  assert.throws(() => createPlcLabGatewayDriver("s7", "docker"), /配置无效/u);
  assert.throws(() => createPlcLabGatewayDriver("enip", { host: "127.0.0.1" }), /配置无效/u);
  assert.throws(() => createPlcLabGatewayDriver("unknown", "local"), /配置无效/u);
  const driver = createPlcLabGatewayDriver("s7", "local");
  await driver.close();
  await assert.rejects(() => driver.connect(new AbortController().signal), /连接状态无效/u);
});
