import { strict as assert } from "node:assert";
import { EventEmitter } from "node:events";
import { test } from "node:test";
import { createFixedRc25CatalogTranscript } from "./gateway-trust-db-native-control-plan-transcript.mjs";
import { contract, runScenario } from "./gateway-trust-db-native-control-plan-fixture.mjs";
import { loadFixedRc25ControlSdk } from "./gateway-trust-db-native-control-sdk-material.mjs";

const token = "adui-fixed-synthetic-planning-only";
const failure = /可信采集原生合成目录请求拒绝/u;

void test(
  "真实 RC25 固定计划仅返回预览，同驱动严格校验仍拒绝缺表",
  { timeout: 15000 },
  async (context) => {
    await runScenario(context, false);
  },
);
void test("真实 RC25 严格校验通过精确合成表、列与主键", { timeout: 15000 }, async (context) => {
  await runScenario(context, true);
});

const types = { getTypeParser: () => Number };
const marker = {
  text: "SELECT set_config('prisma.introspection_in_transaction', 'on', true)",
  types,
};
void test("合成目录请求门禁拒绝 DDL、跳步、参数或额外字段并永久失效", () => {
  for (const invalid of [
    { text: "CREATE TABLE bad (id int)", types },
    { text: "SELECT version() AS version", types, values: [] },
    { ...marker, values: [] },
    { ...marker, values: undefined },
    { ...marker, rowMode: "array" },
    { ...marker, text: marker.text + " " },
    { text: marker.text, types: {} },
  ]) {
    const fixture = createFixedRc25CatalogTranscript("verify", false);
    assert.throws(() => fixture.query(invalid), failure);
    assert.throws(() => fixture.query(marker), failure);
    assert.throws(() => fixture.finish(), failure);
  }
});
void test("合成目录请求门禁拒绝重复、提前完成及未经批准的计划场景", () => {
  const repeated = createFixedRc25CatalogTranscript("verify", false);
  assert.deepEqual(repeated.query(marker), { command: "SELECT", rows: [{ set_config: "on" }] });
  assert.throws(() => repeated.query(marker), failure);
  assert.throws(() => repeated.finish(), failure);
  const early = createFixedRc25CatalogTranscript("plan", false);
  assert.throws(() => early.finish(), failure);
  assert.throws(() => early.query(marker), failure);
  assert.throws(() => createFixedRc25CatalogTranscript("plan", true), failure);
});

void test("合成目录请求门禁拒绝实际输出参数漂移和事务外请求", () => {
  const settings = {
    text: `SELECT set_config('TimeZone', $1, true),
            set_config('DateStyle', $2, true),
            set_config('IntervalStyle', $3, true),
            set_config('bytea_output', $4, true),
            set_config('lc_monetary', $5, true)`,
    types,
  };
  const inspect = {
    text: `SELECT current_setting('prisma.introspection_in_transaction', true) = 'on' AS "insideTransaction",
            current_setting('TimeZone') AS "timeZone",
            current_setting('DateStyle') AS "dateStyle",
            current_setting('IntervalStyle') AS "intervalStyle",
            current_setting('bytea_output') AS "byteaOutput",
            current_setting('lc_monetary') AS "lcMonetary"`,
    types,
  };
  for (const invalid of [
    { ...settings, values: ["UTC", "ISO, DMY", "postgres", "hex", "C"] },
    { ...settings, values: ["ISO, MDY", "UTC", "postgres", "hex", "C"] },
    { ...settings, values: ["UTC", "ISO, MDY", "postgres", "hex"] },
    { text: "BEGIN", types },
  ]) {
    const fixture = createFixedRc25CatalogTranscript("verify", false);
    fixture.query(marker);
    assert.deepEqual(fixture.query(inspect).rows, [
      {
        insideTransaction: true,
        timeZone: "Asia/Shanghai",
        dateStyle: "ISO, DMY",
        intervalStyle: "postgres",
        byteaOutput: "hex",
        lcMonetary: "C",
      },
    ]);
    assert.throws(() => fixture.query(invalid), failure);
    assert.throws(
      () => fixture.query({ ...settings, values: ["UTC", "ISO, MDY", "postgres", "hex", "C"] }),
      failure,
    );
  }
});

void test("真实 RC25 事务外自省请求被固定事务内门禁拒绝", { timeout: 15000 }, async (context) => {
  const { sdk, release } = await loadFixedRc25ControlSdk();
  context.after(release);
  const fixture = createFixedRc25CatalogTranscript("verify", false);
  let attempts = 0;
  let creates = 0;
  let ends = 0;
  let beginAttempted = false;
  let closing = false;
  const port = Object.assign(new EventEmitter(), {
    /** @param {unknown} input 真实上游查询；不发送至任何数据库。 */
    query: async (input) => {
      attempts++;
      if (input && typeof input === "object" && "text" in input && input.text === "BEGIN") {
        beginAttempted = true;
      }
      const result = fixture.query(input);
      if (attempts === 2) {
        // 独立故障夹具只改变事务探测结果，让真实 SDK 进入事务外分支。
        return { command: result.command, rows: [{ ...result.rows[0], insideTransaction: false }] };
      }
      return result;
    },
    end: async () => {
      assert.equal(closing, true);
      ends++;
    },
  });
  const control = sdk.createControl(async (value, options) => {
    assert.equal(value, token);
    assert.deepEqual(options, { sessionSettings: { DateStyle: "ISO" } });
    assert.equal(creates++, 0);
    return sdk.createDriver(port);
  });
  assert.ok("schemaVerify" in control && typeof control.schemaVerify === "function");
  const verify = control.schemaVerify.bind(control);
  try {
    await control.connect(token);
    await assert.rejects(async () => verify({ contract: contract(true), strict: true }), failure);
    assert.equal(beginAttempted, true);
    assert.ok(attempts >= 3);
    assert.throws(() => fixture.finish(), failure);
  } finally {
    closing = true;
    await control.close();
  }
  assert.equal(creates, 1);
  assert.equal(ends, 1);
});
