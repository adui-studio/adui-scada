import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { GatewayAcquisitionHost } from "../src/acquisition-host.ts";
import { createGatewayAdapter } from "../src/adapter-registry.ts";
import { createPeripheralLabCatalog } from "../src/drivers/peripheral-lab/peripheral-lab-catalog.ts";
import { resolveModbusRtuSerialPortPath } from "../src/drivers/modbus-rtu/serialport-binding.ts";

const confirmation = "--confirm-modbus-rtu-serial-interop";
const rootEnv = new URL("../../../.env", import.meta.url);
const simulatorUrl = new URL("../lab/modbus-rtu-serial-simulator.mjs", import.meta.url);

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function createObserver(child) {
  const events = new Map();
  const seen = new Set();
  const waiters = new Map();
  let lineBuffer = "";
  let outputBytes = 0;
  let stderrBytes = 0;
  let failure;

  function fail(error) {
    if (failure) return;
    failure = error;
    for (const waiter of waiters.values()) {
      clearTimeout(waiter.timer);
      waiter.reject(error);
    }
    waiters.clear();
  }

  child.stdout.on("data", (chunk) => {
    outputBytes += chunk.length;
    if (outputBytes > 8192) {
      fail(new Error("模拟器输出超过固定上限"));
      child.kill();
      return;
    }
    lineBuffer += chunk.toString("utf8");
    if (lineBuffer.length > 4096 && !lineBuffer.includes("\n")) {
      fail(new Error("模拟器状态行超过固定上限"));
      child.kill();
      return;
    }
    while (lineBuffer.includes("\n")) {
      const separator = lineBuffer.indexOf("\n");
      const line = lineBuffer.slice(0, separator);
      lineBuffer = lineBuffer.slice(separator + 1);
      let event;
      try {
        event = JSON.parse(line);
      } catch {
        fail(new Error("模拟器状态报文无效"));
        child.kill();
        return;
      }
      if (event === null || typeof event !== "object" || typeof event.event !== "string") {
        fail(new Error("模拟器状态字段无效"));
        child.kill();
        return;
      }
      if (event.event !== "READY" && event.event !== "COMPLETED") {
        fail(new Error("模拟器发送未知状态"));
        child.kill();
        return;
      }
      if (seen.has(event.event)) {
        fail(new Error("模拟器重复发送状态"));
        child.kill();
        return;
      }
      seen.add(event.event);
      const waiter = waiters.get(event.event);
      if (waiter) {
        clearTimeout(waiter.timer);
        waiters.delete(event.event);
        waiter.resolve(event);
      } else {
        events.set(event.event, event);
      }
    }
  });
  child.stderr.on("data", (chunk) => {
    stderrBytes += chunk.length;
    if (stderrBytes > 2048) {
      fail(new Error("模拟器诊断输出超过固定上限"));
      child.kill();
    }
  });
  child.once("error", () => fail(new Error("模拟器子进程启动失败")));
  child.once("exit", (code) => {
    if (code !== 0) fail(new Error("模拟器未以成功状态退出"));
  });

  return {
    waitFor(eventName, timeoutMs) {
      if (failure) return Promise.reject(failure);
      if (events.has(eventName)) {
        const event = events.get(eventName);
        events.delete(eventName);
        return Promise.resolve(event);
      }
      if (waiters.has(eventName)) return Promise.reject(new Error("重复等待模拟器状态"));
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          waiters.delete(eventName);
          reject(new Error("等待模拟器状态超时"));
        }, timeoutMs);
        waiters.set(eventName, { resolve, reject, timer });
      });
    },
  };
}

async function run() {
  if (process.argv.length !== 3 || process.argv[2] !== confirmation) {
    throw new Error("必须显式确认执行 Modbus RTU 本机串口互操作");
  }
  if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);
  if (process.env.NODE_ENV === "production") {
    throw new Error("Modbus RTU 本机串口互操作禁止在生产环境运行");
  }
  if (process.env.SCADA_GATEWAY_MODBUS_RTU_LAB_ENABLED !== "true") {
    throw new Error("必须显式启用 Modbus RTU 本机实验");
  }
  const driverPath = resolveModbusRtuSerialPortPath(
    process.env.SCADA_GATEWAY_MODBUS_RTU_PORT,
  );
  const simulatorPath = resolveModbusRtuSerialPortPath(
    process.env.SCADA_GATEWAY_MODBUS_RTU_SIMULATOR_PORT,
  );
  const comparableDriverPath =
    process.platform === "win32" ? driverPath.toUpperCase() : driverPath;
  const comparableSimulatorPath =
    process.platform === "win32" ? simulatorPath.toUpperCase() : simulatorPath;
  assert.notEqual(comparableDriverPath, comparableSimulatorPath, "驱动与模拟器必须使用不同串口");

  const simulator = spawn(
    process.execPath,
    [fileURLToPath(simulatorUrl), "--confirm-modbus-rtu-serial-simulator"],
    {
      cwd: fileURLToPath(new URL("../../../", import.meta.url)),
      shell: false,
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  const observer = createObserver(simulator);
  const exitPromise = new Promise((resolve) => {
    simulator.once("exit", (code, signal) => resolve({ code, signal }));
    simulator.once("error", () => resolve({ code: null, signal: "ERROR" }));
  });
  let host;
  try {
    await observer.waitFor("READY", 5000);
    const catalog = createPeripheralLabCatalog("modbus-rtu");
    const batches = [];
    host = new GatewayAcquisitionHost(
      [
        {
          sourceId: "rtu-serial-interop",
          catalog,
          mappedTagIds: catalog.snapshot().map((tag) => tag.tagId),
          schedule: {
            intervalMs: 0,
            operationTimeoutMs: 2500,
            cancellationGraceMs: 500,
            retryBaseMs: 50,
            retryMaxMs: 50,
            maxRetries: 0,
            batchLimit: 2,
          },
          createDriver: () =>
            createGatewayAdapter({ protocol: "modbus-rtu", profile: "local" }),
          emit: async (batch) => batches.push(batch),
        },
      ],
      1,
    );
    const results = await host.run();
    assert.equal(results[0]?.result.code, "COMPLETED");
    assert.equal(results[0]?.result.cleanup, "CLOSED");
    assert.equal(results[0]?.result.deliveredBatches, 2);
    assert.equal(results[0]?.result.retries, 0);
    assert.equal(results[0]?.result.quarantined, false);
    assert.deepEqual(
      batches.map((batch) => [batch.batchSequence, batch.kind, batch.samples[0]?.value]),
      [
        [1, "snapshot", 25],
        [2, "delta", 26],
      ],
    );
    assert.ok(batches.every((batch) => batch.samples[0]?.quality === "GOOD"));
    assert.ok(batches.every((batch) => batch.samples[0]?.sourceTimestamp === null));
    const completed = await observer.waitFor("COMPLETED", 3000);
    assert.equal(completed.requests, 2);
    const exited = await Promise.race([exitPromise, delay(3000).then(() => null)]);
    assert.ok(exited, "模拟器进程必须在固定期限内退出");
    assert.equal(exited.code, 0);
    assert.equal(exited.signal, null);
    process.stdout.write(
      "Modbus RTU 本机串口互操作通过：2 批、2 个只读 FC04 响应、资源关闭确认\n",
    );
  } finally {
    host?.stop();
    if (simulator.exitCode === null && simulator.signalCode === null) {
      simulator.kill("SIGTERM");
    }
    let exited = await Promise.race([exitPromise, delay(2000).then(() => null)]);
    if (!exited) {
      simulator.kill("SIGKILL");
      exited = await Promise.race([exitPromise, delay(2000).then(() => null)]);
    }
    if (!exited) {
      process.stderr.write("模拟器子进程未能确认退出，保留进程句柄等待系统回收\n");
      process.exitCode = 1;
    }
  }
}

run().catch((error) => {
  const safeMessage =
    error instanceof Error &&
    [
      "必须显式确认执行 Modbus RTU 本机串口互操作",
      "Modbus RTU 本机串口互操作禁止在生产环境运行",
    ].includes(error.message)
      ? error.message
      : "Modbus RTU 串口互操作失败；请检查虚拟串口对及资源回收证据";
  process.stderr.write(safeMessage + "\n");
  process.exitCode = 1;
});
