import { strict as assert } from "node:assert";
import { EventEmitter } from "node:events";
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createFixedRc25CatalogTranscript } from "./gateway-trust-db-native-control-plan-transcript.mjs";
import { loadFixedRc25ControlSdk } from "./gateway-trust-db-native-control-sdk-material.mjs";

const token = "adui-fixed-synthetic-planning-only";

/** @param {boolean} tablePresent 固定合成契约是否声明测试表。 */
export function contract(tablePresent) {
  return {
    target: "postgres",
    targetFamily: "sql",
    profileHash: "synthetic-profile",
    roots: {},
    domain: { namespaces: { public: { models: {} } } },
    storage: {
      storageHash: "synthetic-storage",
      namespaces: {
        public: {
          id: "public",
          entries: {
            table: tablePresent
              ? {
                  adui_synthetic_probe: {
                    columns: { id: { dataType: "pg/int4", codecId: "pg/int4@1", nullable: false } },
                    primaryKey: { columns: ["id"], name: "adui_synthetic_probe_pkey" },
                    uniques: [],
                    indexes: [],
                    foreignKeys: [],
                  },
                }
              : {},
          },
        },
      },
    },
  };
}

/** @param {import("node:test").TestContext} context 独立测试上下文。 @param {boolean} tablePresent 固定合成目录状态。 @param {import("./gateway-trust-db-native-sdk.cases.mjs").ClientPort} [client] 已通过固定合成认证的同一客户端。 @param {AbortSignal} [signal] 同一取消信号。 */
export async function runScenario(context, tablePresent, client, signal) {
  assert.ok(
    client ? !tablePresent && signal && !signal.aborted : !signal,
    "固定合成线协议只允许空目录计划场景",
  );
  const { sdk, release } = await loadFixedRc25ControlSdk();
  context.after(release);
  const directory = mkdtempSync(join(tmpdir(), "adui-rc25-plan-"));
  context.after(() => rmSync(directory, { recursive: true, force: true }));
  const plan = createFixedRc25CatalogTranscript("plan", false);
  const verify = createFixedRc25CatalogTranscript("verify", tablePresent);
  let active = tablePresent ? verify : plan;
  let creates = 0;
  let ends = 0;
  let closing = false;
  const port = Object.assign(new EventEmitter(), {
    /** @param {unknown} input 原生驱动的真实查询对象。 */
    query: async (input) => {
      assert.equal(closing, false);
      const expected = active.query(input);
      if (!client) return expected;
      assert.equal(signal?.aborted, false);
      assert.ok(
        input &&
          typeof input === "object" &&
          "text" in input &&
          typeof input.text === "string" &&
          "types" in input &&
          input.types &&
          typeof input.types === "object" &&
          "getTypeParser" in input.types &&
          typeof input.types.getTypeParser === "function",
      );
      const query = {
        text: input.text,
        types: { getTypeParser: input.types.getTypeParser.bind(input.types) },
        ...("values" in input ? { values: input.values } : {}),
      };
      const observed = await client.query(query);
      assert.equal(signal?.aborted, false);
      assert.deepEqual({ command: observed.command, rows: observed.rows }, expected);
      return observed;
    },
    end: async () => {
      assert.equal(closing, true);
      ends++;
    },
  });
  const control = sdk.createControl(async (value, options) => {
    assert.equal(value, token);
    assert.deepEqual(options, { sessionSettings: { DateStyle: "ISO" } });
    assert.equal(creates, 0);
    creates++;
    return sdk.createDriver(port);
  });
  assert.ok("dbInit" in control && typeof control.dbInit === "function");
  assert.ok("schemaVerify" in control && typeof control.schemaVerify === "function");
  try {
    await control.connect(token);
    if (!tablePresent) {
      /** @type {unknown} 真实 RC25 计划结果。 */
      const result = await control.dbInit({
        contract: contract(true),
        mode: "plan",
        invocation: { cwd: directory, configPath: undefined, dbGiven: false },
        migrationsDir: directory,
      });
      const operation = {
        id: "table.adui_synthetic_probe",
        label: 'Create table "adui_synthetic_probe"',
        operationClass: "additive",
      };
      assert.ok(
        result &&
          typeof result === "object" &&
          "ok" in result &&
          result.ok === true &&
          "value" in result,
      );
      assert.deepEqual(result.value, {
        mode: "plan",
        plan: {
          operations: [operation],
          preview: {
            statements: [
              {
                text: 'CREATE TABLE "public"."adui_synthetic_probe" (\n  "id" int4 NOT NULL,\n  CONSTRAINT "adui_synthetic_probe_pkey" PRIMARY KEY ("id")\n)',
                language: "sql",
              },
            ],
          },
        },
        destination: { storageHash: "synthetic-storage" },
        perSpace: [{ spaceId: "app", kind: "app", operations: [operation] }],
        summary: "Planned 1 operation(s) across 1 space(s)",
      });
      assert.deepEqual(plan.finish(), {
        requests: 20,
        syntheticOutputSettingsRestored: true,
        databaseAccessed: false,
      });
      active = verify;
    }
    // 计划后继续以同一逻辑驱动验证；计划不得使合成目录出现测试表。
    /** @type {unknown} 真实 RC25 严格校验结果。 */
    const result = await control.schemaVerify({ contract: contract(true), strict: true });
    assert.ok(
      result &&
        typeof result === "object" &&
        "meta" in result &&
        "target" in result &&
        "contract" in result &&
        "schema" in result &&
        "ok" in result,
    );
    assert.ok(
      result.schema &&
        typeof result.schema === "object" &&
        "issues" in result.schema &&
        "warnings" in result.schema &&
        Array.isArray(result.schema.issues),
    );
    assert.deepEqual(result.meta, { strict: true });
    assert.deepEqual(result.target, { expected: "postgres", actual: "postgres" });
    assert.deepEqual(result.contract, {
      storageHash: "synthetic-storage",
      profileHash: "synthetic-profile",
    });
    assert.deepEqual(result.schema.warnings, { issues: [] });
    if (tablePresent) {
      assert.equal(result.ok, true);
      assert.deepEqual(result.schema.issues, []);
    } else {
      assert.equal(result.ok, false);
      assert.ok("code" in result);
      assert.equal(result.code, "CONTRACT.SCHEMA_VERIFICATION_FAILED");
      assert.deepEqual(
        result.schema.issues.map((/** @type {unknown} 差异对象。 */ issue) => {
          assert.ok(issue && typeof issue === "object" && "path" in issue);
          return issue.path;
        }),
        [
          ["database", "public", "adui_synthetic_probe"],
          ["database", "public", "adui_synthetic_probe", "column:id"],
          ["database", "public", "adui_synthetic_probe", "primary-key"],
        ],
      );
    }
    assert.deepEqual(verify.finish(), {
      requests: 19,
      syntheticOutputSettingsRestored: true,
      databaseAccessed: false,
    });
    assert.deepEqual(readdirSync(directory), []);
    assert.equal(creates, 1);
  } finally {
    closing = true;
    await control.close();
  }
  assert.equal(ends, 1);
  return {
    command: "SELECT",
    rows: [{ planned: tablePresent ? 0 : 1, strictIssues: tablePresent ? 0 : 3 }],
  };
}
