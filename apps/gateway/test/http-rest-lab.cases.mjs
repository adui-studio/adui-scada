import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createServer, request } from "node:http";
import process from "node:process";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { startHttpRestLabSimulator } from "../lab/http-rest-lab-simulator.mjs";
import {
  createHttpRestLabGatewayDriver,
  HTTP_REST_LAB_PORT,
  HTTP_REST_LAB_TAG_ID,
} from "../src/drivers/http-rest-lab/http-rest-lab-driver.ts";

const signal = () => new AbortController().signal;
const samples = [
  { tagId: HTTP_REST_LAB_TAG_ID, value: 21, quality: "GOOD", sourceTimestamp: null },
  { tagId: HTTP_REST_LAB_TAG_ID, value: 22, quality: "UNCERTAIN", sourceTimestamp: null },
  { tagId: HTTP_REST_LAB_TAG_ID, value: null, quality: "BAD", sourceTimestamp: null },
];

function json(response, value) {
  response.writeHead(200, { "Content-Type": "application/json", Connection: "close" });
  response.end(JSON.stringify(value));
}

async function fixture(handler) {
  const server = createServer(handler);
  await new Promise((resolve, reject) => {
    const onError = (error) => reject(error);
    server.once("error", onError);
    server.listen(HTTP_REST_LAB_PORT, "127.0.0.1", () => {
      server.off("error", onError);
      resolve(undefined);
    });
  });
  return () =>
    new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve(undefined)));
      server.closeAllConnections();
    });
}

async function withFixture(handler, run) {
  const close = await fixture(handler);
  const driver = createHttpRestLabGatewayDriver("local");
  try {
    await run(driver);
  } finally {
    await Promise.all([driver.close(), close()]);
  }
}

function rawRequest(method, path) {
  return new Promise((resolve, reject) => {
    const req = request(
      { hostname: "127.0.0.1", port: HTTP_REST_LAB_PORT, method, path, agent: false },
      (response) => {
        response.resume();
        response.once("end", () => resolve(response.statusCode));
        response.on("error", reject);
      },
    );
    req.setTimeout(1000, () => req.destroy(new Error("HTTP 实验测试请求超时")));
    req.on("error", reject);
    req.end();
  });
}

void test("HTTP 驱动仅允许固定本机 profile 且关闭前后拒绝非法生命周期", async () => {
  for (const input of [undefined, null, {}, "docker", "http://192.0.2.10"]) {
    assert.throws(() => createHttpRestLabGatewayDriver(input), /配置无效/u);
  }
  const driver = createHttpRestLabGatewayDriver("local");
  await assert.rejects(() => driver.read(signal()), /读取状态无效/u);
  await assert.rejects(() => driver.connect(AbortSignal.abort()), /连接状态无效/u);
  await driver.close();
  await driver.close();
  await assert.rejects(() => driver.connect(signal()), /连接状态无效/u);
});

void test("HTTP 真实模拟服务仅通过 GET 采集三种质量且读数耗尽不继续请求", async () => {
  const simulator = await startHttpRestLabSimulator("normal");
  const driver = createHttpRestLabGatewayDriver("local");
  try {
    await driver.connect(signal());
    await assert.rejects(() => driver.connect(signal()), /连接状态无效/u);
    for (const sample of samples) assert.deepEqual(await driver.read(signal()), [sample]);
    await assert.rejects(() => driver.read(signal()), /读取次数耗尽/u);
    await assert.rejects(() => driver.read(signal()), /读取状态无效/u);
    assert.deepEqual(simulator.snapshot(), { ready: true, reads: 3, rejected: 0 });
  } finally {
    await Promise.all([driver.close(), simulator.close()]);
  }
  const rebound = await startHttpRestLabSimulator("normal");
  await rebound.close();
});

void test("HTTP 模拟服务拒绝写入、未知路径和重复就绪，绑定冲突不接管监听", async () => {
  await assert.rejects(() => startHttpRestLabSimulator("remote"), /模拟模式无效/u);
  const simulator = await startHttpRestLabSimulator("normal");
  try {
    await assert.rejects(() => startHttpRestLabSimulator("normal"), /固定端口绑定失败/u);
    assert.equal(await rawRequest("POST", "/v1/telemetry"), 400);
    assert.equal(await rawRequest("GET", "/v1/telemetry"), 404);
    assert.equal(await rawRequest("GET", "/health?other=1"), 404);
    assert.equal(await rawRequest("GET", "/health"), 200);
    assert.equal(await rawRequest("GET", "/health"), 404);
    assert.deepEqual(simulator.snapshot(), { ready: true, reads: 0, rejected: 4 });
  } finally {
    await simulator.close();
  }
});

void test("HTTP 模拟器独立进程默认拒绝，无需外部地址或动态模式", () => {
  const entry = fileURLToPath(new URL("../lab/http-rest-lab-simulator.mjs", import.meta.url));
  for (const args of [[], ["--confirm-http-rest-lab", "remote"]]) {
    const result = spawnSync(process.execPath, [entry, ...args], {
      encoding: "utf8",
      timeout: 3000,
      windowsHide: true,
    });
    assert.equal(result.status, 1);
    assert.equal(result.stdout, "");
    assert.match(result.stderr, /模拟器启动或关闭失败/u);
  }
});

void test("HTTP 第二次实际读取重放旧序号时关闭且不提交旧值", async () => {
  const simulator = await startHttpRestLabSimulator("replay");
  const driver = createHttpRestLabGatewayDriver("local");
  try {
    await driver.connect(signal());
    assert.deepEqual(await driver.read(signal()), [samples[0]]);
    await assert.rejects(() => driver.read(signal()), /响应序号/u);
    await assert.rejects(() => driver.read(signal()), /读取状态无效/u);
    assert.deepEqual(simulator.snapshot(), { ready: true, reads: 2, rejected: 0 });
  } finally {
    await Promise.all([driver.close(), simulator.close()]);
  }
});

void test("HTTP 拒绝重定向、异常状态、非 JSON、压缩及响应头超限", { timeout: 10000 }, async () => {
  const invalid = [
    {
      status: 302,
      headers: { Location: "http://127.0.0.1:18485/other", "Content-Type": "application/json" },
    },
    { status: 503, headers: { "Content-Type": "application/json" } },
    { status: 200, headers: { "Content-Type": "text/html" } },
    { status: 200, headers: { "Content-Type": "application/json", "Content-Encoding": "gzip" } },
    { status: 200, headers: { "Content-Type": "application/json", "Content-Length": "4097" } },
  ];
  for (const { status, headers } of invalid) {
    let requests = 0;
    await withFixture(
      (_request, response) => {
        requests += 1;
        response.writeHead(status, headers).end();
      },
      async (driver) => {
        await assert.rejects(() => driver.connect(signal()), /响应状态、类型或长度无效/u);
        await assert.rejects(() => driver.connect(signal()), /连接状态无效/u);
        assert.equal(requests, 1);
      },
    );
  }
  await withFixture(
    (_request, response) => {
      response
        .writeHead(200, { "Content-Type": "application/json", "X-Large": "x".repeat(8192) })
        .end("{}");
    },
    async (driver) => {
      await assert.rejects(() => driver.connect(signal()), /网络请求失败/u);
    },
  );
});

void test("HTTP 拒绝超限分块、非法 UTF-8、截断及畸形 JSON", { timeout: 10000 }, async () => {
  for (const body of [Buffer.alloc(4097, 32), Buffer.from([0xff]), Buffer.from("{")]) {
    await withFixture(
      (_request, response) => {
        response.writeHead(200, { "Content-Type": "application/json" });
        response.write(body.subarray(0, 1));
        response.end(body.subarray(1));
      },
      async (driver) => {
        await assert.rejects(
          () => driver.connect(signal()),
          /响应超过字节上限|响应 JSON 或编码无效/u,
        );
      },
    );
  }
  await withFixture(
    (_request, response) => {
      response.writeHead(200, {
        "Content-Type": "application/json",
        "Content-Length": "30",
        Connection: "close",
      });
      response.end("{}");
    },
    async (driver) => {
      await assert.rejects(() => driver.connect(signal()), /响应传输失败|响应未完整接收/u);
    },
  );
});

void test("HTTP 严格校验固定 JSON 字段、序号、数据类型和质量", { timeout: 10000 }, async () => {
  const bad = [
    { sequence: 1, value: 21, quality: "GOOD", extra: true },
    { sequence: 0, value: 21, quality: "GOOD" },
    { sequence: 1, value: "21", quality: "GOOD" },
    { sequence: 1, value: 101, quality: "GOOD" },
    { sequence: 1, value: null, quality: "GOOD" },
    { sequence: 1, value: 21, quality: "BAD" },
    { sequence: 1, value: 21, quality: "STALE" },
  ];
  for (const value of bad) {
    await withFixture(
      (request, response) => {
        if (request.url === "/health") json(response, { status: "ready" });
        else json(response, value);
      },
      async (driver) => {
        await driver.connect(signal());
        await assert.rejects(() => driver.read(signal()), /响应字段无效|响应序号、质量或数值无效/u);
        await assert.rejects(() => driver.read(signal()), /读取状态无效/u);
      },
    );
  }
});

void test("HTTP 整次请求截止限制未完成响应，失败后拒绝重连", { timeout: 5000 }, async () => {
  await withFixture(
    (_request, response) => {
      response.writeHead(200, { "Content-Type": "application/json" });
      response.write("{");
    },
    async (driver) => {
      await assert.rejects(() => driver.connect(signal()), /操作超时/u);
      await assert.rejects(() => driver.connect(signal()), /连接状态无效/u);
    },
  );
});

void test("HTTP 实际在途读取支持取消和主动关闭，拒绝并发请求", { timeout: 10000 }, async () => {
  for (const mode of ["abort", "close"]) {
    let received;
    const requestReceived = new Promise((resolve) => {
      received = resolve;
    });
    await withFixture(
      (request, response) => {
        if (request.url === "/health") json(response, { status: "ready" });
        else received(undefined);
      },
      async (driver) => {
        await driver.connect(signal());
        const controller = new AbortController();
        const reading = driver.read(controller.signal);
        const rejected = assert.rejects(reading, /操作已取消/u);
        await requestReceived;
        await assert.rejects(() => driver.read(signal()), /读取状态无效/u);
        if (mode === "abort") controller.abort();
        else await driver.close();
        await rejected;
        await assert.rejects(() => driver.read(signal()), /读取状态无效/u);
      },
    );
  }
});

for (const mode of ["normal", "replay"]) {
  void test(
    `共享 Host 联合 HTTP 与两种既有协议采集及故障隔离：${mode}`,
    { timeout: 15000 },
    async () => {
      const { GatewayAcquisitionHost } = await import("../src/acquisition-host.ts");
      const { createGatewayAdapter } = await import("../src/adapter-registry.ts");
      const { getGatewayLabTemplate } = await import("../src/device-lab-templates.ts");
      const { TagDefinitionCatalog } = await import("../../../packages/core/src/tag-definition.ts");
      const simulator = await startHttpRestLabSimulator(mode);
      try {
        const inputs = ["http-rest-local-v1", "modbus-rtu-offline-v1", "sparkplug-offline-v1"].map(
          (id) => {
            const template = getGatewayLabTemplate(id);
            const sourceId = template.configuration.protocol;
            const batches = [];
            return {
              batches,
              definition: {
                sourceId,
                catalog: new TagDefinitionCatalog(template.tags),
                mappedTagIds: template.tags.map(({ tagId }) => tagId),
                schedule: {
                  intervalMs: 0,
                  operationTimeoutMs: 3000,
                  cancellationGraceMs: 250,
                  retryBaseMs: 5,
                  retryMaxMs: 20,
                  maxRetries: 0,
                  batchLimit: sourceId === "http-rest" ? 3 : 2,
                },
                createDriver: () => createGatewayAdapter(template.configuration),
                emit: (batch) => {
                  batches.push(batch);
                },
              },
            };
          },
        );
        const host = new GatewayAcquisitionHost(
          inputs.map(({ definition }) => definition),
          3,
        );
        const results = await host.run();
        const failed = mode === "replay";
        assert.deepEqual(
          results,
          inputs.map(({ definition }) => {
            const http = definition.sourceId === "http-rest";
            return {
              sourceId: definition.sourceId,
              result: {
                code: http && failed ? "READ_FAILED" : "COMPLETED",
                cleanup: "CLOSED",
                quarantined: false,
                deliveredBatches: http ? (failed ? 1 : 3) : 2,
                retries: 0,
              },
            };
          }),
        );
        const sessions = new Set();
        for (const { definition, batches } of inputs) {
          const http = definition.sourceId === "http-rest";
          const expected = http
            ? failed
              ? samples.slice(0, 1)
              : samples
            : [21, 22].map((value) => ({
                tagId: definition.mappedTagIds[0],
                value,
                quality: "GOOD",
                sourceTimestamp: null,
              }));
          assert.equal(batches.length, expected.length);
          const session = batches[0].sessionId;
          assert.ok(session.startsWith(definition.sourceId + "-"));
          assert.equal(sessions.has(session), false);
          sessions.add(session);
          for (const [index, batch] of batches.entries()) {
            assert.deepEqual(batch, {
              contractVersion: 1,
              sessionId: session,
              batchSequence: index + 1,
              kind: index === 0 ? "snapshot" : "delta",
              samples: [expected[index]],
            });
          }
        }
        assert.deepEqual(simulator.snapshot(), { ready: true, reads: failed ? 2 : 3, rejected: 0 });
      } finally {
        await simulator.close();
      }
    },
  );
}
