import { strict as assert } from "node:assert";
import { test } from "node:test";
import {
  chmodSync,
  cpSync,
  mkdtempSync,
  readFileSync,
  readlinkSync,
  realpathSync,
  rmSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runGatewayTrustNativeControlProbe } from "./gateway-trust-db-native-control-handoff.mjs";
import {
  loadFixedRc25ControlSdk,
  verifyFixedRc25Fixture,
} from "./gateway-trust-db-native-control-sdk-material.mjs";
import { runScenario } from "./gateway-trust-db-native-control-plan-fixture.mjs";
import { runFixedPgProbe } from "./gateway-trust-db-native-sdk.cases.mjs";

/** @typedef {import("./gateway-trust-db-native-control-handoff.mjs").Sdk} Sdk 固定合成装配。 */
/** @typedef {import("./gateway-trust-db-native-control-handoff.mjs").DriverPort} DriverPort 固定逻辑端口。 */
/** @typedef {import("./gateway-trust-db-native-control-handoff.mjs").PgQuery} PgQuery 固定底层查询。 */
/** @typedef {import("./gateway-trust-db-native-control-handoff.mjs").PgResult} PgResult 固定底层结果。 */

const failure = /可信采集原生控制合成交接拒绝/u;

/** @param {string} [mode] 合成装配故障模式。 */
function fixture(mode = "normal") {
  let queries = 0;
  let ends = 0;
  /** @type {DriverPort | undefined} 被装配的逻辑端口。 */
  let port;
  const controller = new AbortController();
  const client = {
    /** @param {PgQuery} input 实际转发的固定查询。 */
    query: async (input) => {
      queries++;
      assert.equal(input.text, "SELECT 1 AS probe");
      if (mode === "abort") controller.abort();
      return { command: mode === "wrong-command" ? "UPDATE" : "SELECT", rows: [{ probe: 1 }] };
    },
    end: async () => {
      ends++;
    },
  };
  /** @type {Sdk} 仅合成驱动及装配替身。 */
  const sdk = {
    createDriver: (value) => {
      port = value;
      return {
        query: async (sql) => {
          const input = {
            text: mode === "wrong-sql" ? "SELECT 2" : sql,
            types: { getTypeParser: () => Number },
          };
          const result = await value.query(
            mode === "extra-params" ? { ...input, values: [] } : input,
          );
          if (mode === "repeat-query") await assert.rejects(value.query(input), failure);
          return { rows: mode === "wrong-rows" ? [{ probe: 2 }] : result.rows };
        },
      };
    },
    createControl: (create) => ({
      connect: async (token) => {
        const options = {
          sessionSettings: { DateStyle: mode === "wrong-settings" ? "SQL" : "ISO" },
        };
        await create(token, options);
        if (mode === "repeat-create") await assert.rejects(create(token, options), failure);
      },
      close: async () => {
        if (port && mode !== "missing-close") await port.end();
        if (port && mode === "repeat-close") await assert.rejects(port.end(), failure);
        if (mode === "close-failed") throw new Error("合成关闭失败");
      },
    }),
  };
  return { client, sdk, controller, counts: () => ({ queries, ends }), currentPort: () => port };
}

void test("原生控制候选只消费一次且逻辑关闭不得关闭底层连接", async () => {
  const f = fixture();
  assert.deepEqual(await runGatewayTrustNativeControlProbe(f.client, f.sdk, f.controller.signal), {
    command: "SELECT",
    rows: [{ probe: 1 }],
  });
  assert.deepEqual(f.counts(), { queries: 1, ends: 0 });
  await assert.rejects(
    runGatewayTrustNativeControlProbe(f.client, f.sdk, f.controller.signal),
    failure,
  );
  const port = f.currentPort();
  assert.ok(port);
  await assert.rejects(
    port.query({ text: "SELECT 1 AS probe", types: { getTypeParser: () => Number } }),
    failure,
  );
  assert.deepEqual(f.counts(), { queries: 1, ends: 0 });
});
for (const { mode, queries } of [
  { mode: "wrong-settings", queries: 0 },
  { mode: "repeat-create", queries: 0 },
  { mode: "wrong-sql", queries: 0 },
  { mode: "extra-params", queries: 0 },
  { mode: "repeat-query", queries: 1 },
  { mode: "wrong-command", queries: 1 },
  { mode: "wrong-rows", queries: 1 },
  { mode: "missing-close", queries: 1 },
  { mode: "repeat-close", queries: 1 },
  { mode: "close-failed", queries: 1 },
  { mode: "abort", queries: 1 },
]) {
  void test(`原生控制候选拒绝固定异常场景 ${mode}`, async () => {
    const f = fixture(mode);
    await assert.rejects(
      runGatewayTrustNativeControlProbe(f.client, f.sdk, f.controller.signal),
      failure,
    );
    assert.deepEqual(f.counts(), { queries, ends: 0 });
    await assert.rejects(
      runGatewayTrustNativeControlProbe(f.client, f.sdk, f.controller.signal),
      failure,
    );
  });
}

for (const fragment of [false, true]) {
  void test(
    fragment ? "真实 RC25 驱动经同一认证连接逐字节读取" : "真实 RC25 驱动经同一认证连接固定读取",
    { timeout: 10000 },
    async (context) => {
      const fixture = await loadFixedRc25ControlSdk();
      context.after(fixture.release);
      let nativeCalls = 0;
      const result = await runFixedPgProbe(context, "normal", {
        handoff: true,
        fragment,
        controlRead: (client, signal) => {
          nativeCalls++;
          return runGatewayTrustNativeControlProbe(client, fixture.sdk, signal);
        },
      });
      assert.equal(result.error, undefined);
      assert.equal(nativeCalls, 1);
      assert.equal(result.queryFrames, 3);
      assert.equal(result.connectCount, 1);
      assert.equal(result.proofMatched, true);
      assert.deepEqual(result.probeCalls, ["begin", "read", "rollback"]);
      assert.equal(result.report?.syntheticReadOnlyHandoffMatched, true);
      assert.equal(result.report?.planningConnectionVerified, false);
      assert.equal(result.report?.databaseAdmissionPassed, false);
      assert.equal(result.localTerminations, 1);
      assert.ok(fixture.resolved.size > 0, "必须经过真实公开模块解析");
    },
  );
}

for (const mode of ["wrong-signature", "handoff-wrong-value"]) {
  void test(`真实 RC25 固定交接拒绝异常 ${mode}`, { timeout: 10000 }, async (context) => {
    const fixture = await loadFixedRc25ControlSdk();
    context.after(fixture.release);
    let nativeCalls = 0;
    const result = await runFixedPgProbe(context, mode, {
      handoff: true,
      controlRead: (client, signal) => {
        nativeCalls++;
        return runGatewayTrustNativeControlProbe(client, fixture.sdk, signal);
      },
    });
    assert.ok(result.error instanceof Error);
    assert.equal(result.report, undefined);
    assert.equal(result.proofMatched, true);
    const authenticated = mode === "handoff-wrong-value";
    assert.equal(nativeCalls, authenticated ? 1 : 0);
    assert.equal(result.connectCount, authenticated ? 1 : 0);
    assert.equal(result.queryFrames, authenticated ? 2 : 0);
    assert.deepEqual(result.probeCalls, authenticated ? ["begin", "read"] : []);
    assert.ok(!result.delivered.includes("D"), "错误行值不得交付真实 SDK");
  });
}

void test("固定 RC25 材料拒绝锁图、链接目标及等长包文件漂移", { timeout: 15000 }, (context) => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "adui-rc25-fixture-")));
  context.after(() => rmSync(root, { recursive: true, force: true }));
  const original = join(import.meta.dirname, "rc25-fixture");
  for (const name of ["graph.json", "slots", "probe"]) {
    cpSync(join(original, name), join(root, name), { recursive: true, verbatimSymlinks: true });
  }
  verifyFixedRc25Fixture(root);
  const graph = join(root, "graph.json");
  const originalGraph = readFileSync(graph);
  chmodSync(graph, 0o600);
  const changedGraph = Buffer.from(originalGraph);
  changedGraph[0] ^= 1;
  writeFileSync(graph, changedGraph);
  assert.throws(() => verifyFixedRc25Fixture(root), /固定 RC25 锁图漂移/u);
  writeFileSync(graph, originalGraph);
  const edge = join(root, "slots", "16", "node_modules", "@prisma", "orm-target-postgres");
  const target = readlinkSync(edge);
  unlinkSync(edge);
  symlinkSync(join(root, "slots", "15", "node_modules", "@prisma", "orm-framework"), edge);
  assert.throws(() => verifyFixedRc25Fixture(root), /固定 RC25 依赖目标漂移/u);
  unlinkSync(edge);
  symlinkSync(target, edge);
  const manifest = join(
    root,
    "slots",
    "16",
    "node_modules",
    "@prisma",
    "orm-postgres",
    "package.json",
  );
  const originalManifest = readFileSync(manifest);
  chmodSync(manifest, 0o600);
  const changedManifest = Buffer.from(originalManifest);
  changedManifest[0] ^= 1;
  writeFileSync(manifest, changedManifest);
  assert.throws(() => verifyFixedRc25Fixture(root), /固定 RC25 文件名册摘要漂移/u);
  writeFileSync(manifest, originalManifest);
  verifyFixedRc25Fixture(root);
});

for (const fragment of [false, true]) {
  void test(
    fragment ? "真实原生规划同一认证连接分片线协议" : "真实原生规划同一认证连接完整线协议",
    { timeout: 15000 },
    async (context) => {
      const result = await runFixedPgProbe(context, "normal", {
        handoff: true,
        planning: true,
        fragment,
        runMs: 10000,
        controlRead: (client, signal) => runScenario(context, false, client, signal),
      });
      assert.equal(result.error, undefined);
      assert.equal(result.report?.syntheticRc25PlanningWireMatched, true);
      assert.equal(result.report?.syntheticRc25CatalogRequests, 39);
      assert.equal(result.report?.handoffDeliveredMessages, 328);
      assert.equal(result.queryFrames, 141);
      assert.equal(result.report?.planningConnectionVerified, false);
      assert.equal(result.report?.databaseAdmissionPassed, false);
      assert.equal(result.connectCount, 1);
      assert.equal(result.proofMatched, true);
      assert.deepEqual(result.probeCalls, ["begin", "read", "rollback"]);
      assert.equal(result.localTerminations, 1);
    },
  );
}
void test("原生规划同连接拒绝扩展查询响应漂移", { timeout: 15000 }, async (context) => {
  const result = await runFixedPgProbe(context, "planning-response-drift", {
    handoff: true,
    planning: true,
    runMs: 10000,
    controlRead: (client, signal) => runScenario(context, false, client, signal),
  });
  assert.ok(result.error instanceof Error);
  assert.equal(result.report, undefined);
  assert.equal(result.proofMatched, true);
  assert.deepEqual(result.probeCalls, ["begin", "read"]);
  assert.equal(result.queryFrames, 6);
});

for (const mode of ["planning-bind-drift", "planning-extra-tail", "wrong-signature"]) {
  void test(`原生规划同连接拒绝固定线协议异常 ${mode}`, { timeout: 15000 }, async (context) => {
    let nativeCalls = 0;
    const result = await runFixedPgProbe(context, mode, {
      handoff: true,
      planning: true,
      runMs: 10000,
      controlRead: (client, signal) => {
        nativeCalls++;
        return runScenario(context, false, client, signal);
      },
    });
    assert.ok(result.error instanceof Error);
    assert.equal(result.report, undefined);
    const authenticated = mode !== "wrong-signature";
    assert.equal(nativeCalls, authenticated ? 1 : 0);
    assert.equal(result.queryFrames, authenticated ? 1 : 0);
    assert.deepEqual(result.probeCalls, authenticated ? ["begin", "read"] : []);
  });
}
