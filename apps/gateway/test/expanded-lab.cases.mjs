import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { fork } from "node:child_process";
import { createSocket } from "node:dgram";
import { createConnection, createServer } from "node:net";
import { performance } from "node:perf_hooks";
import { test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { createPlcLabGatewayDriver } from "../src/drivers/plc-lab/plc-lab-driver.ts";
import { createTelemetryLabGatewayDriver } from "../src/drivers/telemetry-lab/telemetry-lab-driver.ts";
import { createIec104LabGatewayDriver } from "../src/drivers/power-lab/iec104-lab-driver.ts";
import { createIec61850LabGatewayDriver } from "../src/drivers/power-lab/iec61850-mms-lab-driver.ts";
import { createPeripheralLabGatewayDriver } from "../src/drivers/peripheral-lab/peripheral-lab-driver.ts";
import { createSparkplugLabGatewayDriver } from "../src/drivers/sparkplug-lab/sparkplug-lab-driver.ts";

const simulatorPath = fileURLToPath(new URL("../lab/expanded-lab-simulator.mjs", import.meta.url));
const endpoints = [
  { id: "s7", port: 15102, steps: 4 },
  { id: "enip", port: 44819, steps: 3 },
  { id: "dnp3", port: 22001, steps: 2 },
  { id: "bacnet", port: 47818, steps: 2 },
  { id: "iec104", port: 12404, steps: 5 },
];
const sources = [
  {
    id: "s7",
    profile: "local",
    tagId: "lab.s7.level",
    values: [30, 40],
    create: () => createPlcLabGatewayDriver("s7", "local"),
  },
  {
    id: "enip",
    profile: "local",
    tagId: "lab.enip.level",
    values: [20, 30],
    create: () => createPlcLabGatewayDriver("enip", "local"),
  },
  {
    id: "dnp3",
    profile: "local",
    tagId: "lab.dnp3.level",
    values: [25, 35],
    create: () => createTelemetryLabGatewayDriver("dnp3", "local"),
  },
  {
    id: "bacnet",
    profile: "local",
    tagId: "lab.bacnet.level",
    values: [25, 35],
    create: () => createTelemetryLabGatewayDriver("bacnet", "local"),
  },
  {
    id: "iec104",
    profile: "local",
    tagId: "lab.iec104.level",
    values: [25.5, 26.5],
    create: () => createIec104LabGatewayDriver("local"),
  },
  {
    id: "modbus-rtu",
    profile: "offline",
    tagId: "lab.modbus-rtu.level",
    values: [21, 22],
    create: () => createPeripheralLabGatewayDriver("modbus-rtu", "offline"),
  },
  {
    id: "snmpv3",
    profile: "offline",
    tagId: "lab.snmpv3.uptime",
    values: [101, 102],
    create: () => createPeripheralLabGatewayDriver("snmpv3", "offline"),
  },
  {
    id: "iec61850",
    profile: "offline",
    tagId: "lab.iec61850.current",
    values: [25.5, 26.5],
    create: () => createIec61850LabGatewayDriver("offline"),
  },
  {
    id: "sparkplug",
    profile: "offline",
    tagId: "lab.sparkplug.level",
    values: [21, 22],
    create: () => createSparkplugLabGatewayDriver("offline"),
  },
];

function expected(source, index) {
  return [
    { tagId: source.tagId, value: source.values[index], quality: "GOOD", sourceTimestamp: null },
  ];
}

/** 只管理本测试创建的独立子进程，超时不得杀死占用实验端口的其他进程。 */
function launch(args) {
  const child = fork(simulatorPath, args, {
    execArgv: [],
    stdio: ["ignore", "ignore", "ignore", "ipc"],
    windowsHide: true,
  });
  const messages = [];
  let result;
  child.on("message", (message) => {
    messages.push(message);
  });
  child.on("error", () => undefined);
  child.once("close", (code, signal) => {
    result = { code, signal };
  });
  async function wait(predicate, timeoutMs = 5000) {
    const deadline = performance.now() + timeoutMs;
    while (performance.now() < deadline) {
      if (predicate()) return;
      if (result) break;
      await delay(10);
    }
    assert.ok(predicate(), "扩展协议模拟器未在期限内交付预期证据");
  }
  async function close() {
    if (!result && child.connected) child.send("STOP", () => undefined);
    try {
      await wait(() => result !== undefined, 3000);
    } catch (error) {
      if (!result) child.kill("SIGKILL");
      await wait(() => result !== undefined, 3000);
      throw error;
    }
    return result;
  }
  return { messages, wait, close, result: () => result };
}

async function holdEndpoint(endpoint) {
  if (endpoint.id === "bacnet") {
    const socket = createSocket("udp4");
    await new Promise((resolve, reject) => {
      socket.once("error", reject);
      socket.bind({ address: "127.0.0.1", port: endpoint.port, exclusive: true }, resolve);
    });
    return () => new Promise((resolve) => socket.close(resolve));
  }
  const server = createServer();
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen({ host: "127.0.0.1", port: endpoint.port, exclusive: true }, resolve);
  });
  return () =>
    new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
}

/** 实际重新绑定，不以子进程退出码冒充端口已释放。 */
async function assertPortsReleased(excluded) {
  for (const endpoint of endpoints) {
    if (endpoint.id === excluded) continue;
    const release = await holdEndpoint(endpoint);
    await release();
  }
}

async function withSimulator(fault, run, check) {
  const simulator = launch(["--confirm-expanded-lab", fault]);
  const errors = [];
  try {
    await simulator.wait(() => simulator.messages.some(({ kind }) => kind === "ready"));
    await run(simulator);
  } catch (error) {
    errors.push(error);
  }
  try {
    assert.deepEqual(await simulator.close(), { code: 0, signal: null });
    const reports = simulator.messages.filter(({ kind }) => kind === "closed");
    assert.equal(reports.length, 1);
    assert.equal(reports[0].cleaned, true);
    check(reports[0].states);
  } catch (error) {
    errors.push(error);
  }
  try {
    await assertPortsReleased();
  } catch (error) {
    errors.push(error);
  }
  if (errors.length) throw new AggregateError(errors, "扩展协议采集或资源验收失败");
}

function expectedSteps(fault) {
  return endpoints.map(({ id, steps }) => ({
    id,
    steps: id === "iec104" && fault === id ? steps - 1 : steps,
    rejected: 0,
    replayed: id === fault ? 1 : 0,
  }));
}

async function waitSteps(simulator, fault) {
  await simulator.wait(() =>
    expectedSteps(fault).every(({ id, steps }) =>
      simulator.messages.some(
        (message) => message.kind === "step" && message.id === id && message.steps === steps,
      ),
    ),
  );
}

void test("扩展协议模拟器拒绝未确认及任意启动参数", { timeout: 10000 }, async () => {
  for (const args of [
    [],
    ["--confirm-expanded-lab", "--host=0.0.0.0"],
    ["--confirm-expanded-lab", "normal", "额外参数"],
  ]) {
    const simulator = launch(args);
    try {
      await simulator.wait(() => simulator.result() !== undefined);
      assert.deepEqual(simulator.result(), { code: 1, signal: null });
      assert.equal(simulator.messages.length, 0);
    } finally {
      await simulator.close();
    }
  }
  await assertPortsReleased();
});

for (const blocked of ["bacnet", "iec104"]) {
  void test(`扩展协议模拟器绑定冲突回收已启动监听：${blocked}`, { timeout: 10000 }, async () => {
    const release = await holdEndpoint(endpoints.find(({ id }) => id === blocked));
    const simulator = launch(["--confirm-expanded-lab", "normal"]);
    try {
      await simulator.wait(() => simulator.result() !== undefined);
      assert.deepEqual(simulator.result(), { code: 1, signal: null });
      assert.equal(
        simulator.messages.some(({ kind }) => kind === "ready"),
        false,
      );
      assert.equal(simulator.messages.find(({ kind }) => kind === "closed")?.cleaned, true);
      await assertPortsReleased(blocked);
    } finally {
      await Promise.all([simulator.close(), release()]);
    }
    await assertPortsReleased();
  });
}

void test("扩展协议模拟器拒绝非固定请求且不污染其他监听", { timeout: 10000 }, async () => {
  await withSimulator(
    "normal",
    async (simulator) => {
      const tcp = createConnection({ host: "127.0.0.1", port: 15102 });
      const udp = createSocket("udp4");
      let received = 0;
      tcp.on("data", (bytes) => {
        received += bytes.length;
      });
      udp.on("message", (bytes) => {
        received += bytes.length;
      });
      tcp.on("error", () => undefined);
      let tcpClosed = false;
      tcp.once("close", () => {
        tcpClosed = true;
      });
      try {
        tcp.once("connect", () => {
          tcp.write(Buffer.from([0]));
        });
        await new Promise((resolve, reject) => {
          udp.send(Buffer.from([0]), 47818, "127.0.0.1", (error) =>
            error ? reject(error) : resolve(),
          );
        });
        await simulator.wait(
          () =>
            tcpClosed &&
            ["s7", "bacnet"].every((id) =>
              simulator.messages.some(
                (message) => message.kind === "rejected" && message.id === id,
              ),
            ),
        );
        const source = sources.find(({ id }) => id === "dnp3");
        const driver = source.create();
        const signal = new AbortController().signal;
        try {
          await driver.connect(signal);
          assert.deepEqual(await driver.read(signal), expected(source, 0));
          assert.deepEqual(await driver.read(signal), expected(source, 1));
        } finally {
          await driver.close();
        }
        await simulator.wait(() =>
          simulator.messages.some(
            (message) => message.kind === "step" && message.id === "dnp3" && message.steps === 2,
          ),
        );
        assert.equal(received, 0);
      } finally {
        tcp.destroy();
        await new Promise((resolve) => udp.close(resolve));
      }
    },
    (states) => {
      assert.deepEqual(
        states,
        endpoints.map(({ id }) => ({
          id,
          steps: id === "dnp3" ? 2 : 0,
          rejected: id === "s7" || id === "bacnet" ? 1 : 0,
          replayed: 0,
        })),
      );
    },
  );
});

void test("扩展协议模拟器异常请求预算耗尽后停止并回收", { timeout: 10000 }, async () => {
  const simulator = launch(["--confirm-expanded-lab", "normal"]);
  const socket = createSocket("udp4");
  try {
    await simulator.wait(() => simulator.messages.some(({ kind }) => kind === "ready"));
    for (let index = 1; index <= 4; index += 1) {
      await new Promise((resolve, reject) => {
        socket.send(Buffer.from([0]), 47818, "127.0.0.1", (error) =>
          error ? reject(error) : resolve(),
        );
      });
      await simulator.wait(
        () => simulator.messages.filter(({ kind }) => kind === "rejected").length === index,
      );
    }
    await simulator.wait(() => simulator.result() !== undefined);
    assert.deepEqual(simulator.result(), { code: 1, signal: null });
    const report = simulator.messages.find(({ kind }) => kind === "closed");
    assert.equal(report?.cleaned, true);
    assert.deepEqual(
      report?.states,
      endpoints.map(({ id }) => ({ id, steps: 0, rejected: id === "bacnet" ? 4 : 0, replayed: 0 })),
    );
  } finally {
    await Promise.all([simulator.close(), new Promise((resolve) => socket.close(resolve))]);
  }
  await assertPortsReleased();
});

for (const fault of ["normal", ...endpoints.map(({ id }) => id)]) {
  void test(`扩展协议实际驱动九来源联合采样及故障隔离：${fault}`, { timeout: 10000 }, async () => {
    await withSimulator(
      fault,
      async (simulator) => {
        const results = await Promise.allSettled(
          sources.map(async (source) => {
            const driver = source.create();
            const signal = new AbortController().signal;
            try {
              await driver.connect(signal);
              assert.deepEqual(await driver.read(signal), expected(source, 0));
              if (source.id === fault) {
                await assert.rejects(() => driver.read(signal), /响应/u);
                await assert.rejects(() => driver.read(signal), /读取状态无效/u);
              } else {
                assert.deepEqual(await driver.read(signal), expected(source, 1));
              }
            } finally {
              await driver.close();
            }
          }),
        );
        const failures = results
          .filter(({ status }) => status === "rejected")
          .map(({ reason }) => reason);
        if (failures.length) throw new AggregateError(failures, "实际驱动联合读取失败");
        await waitSteps(simulator, fault);
      },
      (states) => assert.deepEqual(states, expectedSteps(fault)),
    );
  });

  void test(`共享 Host 九种固定模板真实联合采集：${fault}`, { timeout: 15000 }, async () => {
    const { GatewayAcquisitionHost } = await import("../src/acquisition-host.ts");
    const { createGatewayAdapter } = await import("../src/adapter-registry.ts");
    const { getGatewayLabTemplate } = await import("../src/device-lab-templates.ts");
    const { TagDefinitionCatalog } = await import("../../../packages/core/src/tag-definition.ts");
    await withSimulator(
      fault,
      async (simulator) => {
        const inputs = sources.map((source) => {
          const template = getGatewayLabTemplate(`${source.id}-${source.profile}-v1`);
          const batches = [];
          return {
            source,
            batches,
            definition: {
              sourceId: source.id,
              catalog: new TagDefinitionCatalog(template.tags),
              mappedTagIds: template.tags.map(({ tagId }) => tagId),
              schedule: {
                intervalMs: 0,
                operationTimeoutMs: 3000,
                cancellationGraceMs: 250,
                retryBaseMs: 5,
                retryMaxMs: 20,
                maxRetries: 0,
                batchLimit: 2,
              },
              createDriver: () => createGatewayAdapter(template.configuration),
              emit: (batch) => {
                batches.push(batch);
              },
            },
          };
        });
        const host = new GatewayAcquisitionHost(
          inputs.map(({ definition }) => definition),
          9,
        );
        const results = await host.run();
        assert.deepEqual(
          results,
          sources.map(({ id }) => ({
            sourceId: id,
            result: {
              code: id === fault ? "READ_FAILED" : "COMPLETED",
              deliveredBatches: id === fault ? 1 : 2,
              retries: 0,
              cleanup: "CLOSED",
              quarantined: false,
            },
          })),
        );
        const sessions = new Set();
        for (const { source, batches } of inputs) {
          assert.equal(batches.length, source.id === fault ? 1 : 2);
          const session = batches[0].sessionId;
          assert.ok(session.startsWith(source.id + "-"));
          assert.equal(sessions.has(session), false);
          sessions.add(session);
          for (const [index, batch] of batches.entries()) {
            assert.deepEqual(batch, {
              contractVersion: 1,
              sessionId: session,
              batchSequence: index + 1,
              kind: index === 0 ? "snapshot" : "delta",
              samples: expected(source, index),
            });
          }
        }
        await waitSteps(simulator, fault);
      },
      (states) => assert.deepEqual(states, expectedSteps(fault)),
    );
  });
}
