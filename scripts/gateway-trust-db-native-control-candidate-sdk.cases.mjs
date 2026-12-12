import { strict as assert } from "node:assert";
import { createHash } from "node:crypto";
import { EventEmitter } from "node:events";
import { lstatSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { runGatewayTrustNativeAuthCandidateHandoff } from "./gateway-trust-db-native-auth-transport.mjs";
import { createFixedRc25CatalogTranscript } from "./gateway-trust-db-native-control-plan-transcript.mjs";
import {
  loadFixedRc25CompactControlSdk,
  verifyFixedRc25CompactFixture,
  verifyFixedRc25Fixture,
} from "./gateway-trust-db-native-control-sdk-material.mjs";
import { runFixedPgProbe } from "./gateway-trust-db-native-sdk.cases.mjs";

/** @typedef {Parameters<typeof import("./gateway-trust-db-native-control-candidate-wire.mjs").createFixedRc25CandidateWire>} CandidateMaterial 固定候选材料。 */
/** @typedef {CandidateMaterial[0]} Scenario 固定合成场景。 */
/** @typedef {{creates: number, ends: number, requests: number, settled: boolean}} Trace 独立逻辑驱动生命周期证据。 */
/** @typedef {[number, number, string, number, number, string, number, number, number]} Vector 固定请求与响应向量。 */
/** @typedef {import("./gateway-trust-db-native-sdk.cases.mjs").ClientPort} ClientPort 已认证的唯一合成客户端。 */
const directory = join(import.meta.dirname, "rc25-fixture");
const token = "adui-fixed-synthetic-candidate-only";
const denied = /可信采集原生认证传输候选拒绝/u;
/** @param {Buffer | string} value 固定原始字节。 */
const sha = (value) => createHash("sha256").update(value).digest("hex");
/** @param {string} name 固定材料相对路径。 @param {number} size 固定大小。 @param {string} digest 固定摘要。 */
function readFixed(name, size, digest) {
  const filename = join(directory, name);
  const stat = lstatSync(filename);
  assert.ok(stat.isFile() && stat.size === size, "固定候选材料类型或大小漂移");
  const bytes = readFileSync(filename);
  assert.equal(sha(bytes), digest, "固定候选材料摘要漂移");
  return bytes;
}
const baselineBytes = readFixed(
  "baseline/contract.json",
  110385,
  "715e66ae145d69dbce57c56ddad7bf8cb4569b5ae047abc9bd9ffd73d8e0887d",
);
const candidateBytes = readFixed(
  "candidate/contract.json",
  209557,
  "263df494f208f9d4d629bcbfe9c17647819c828cd2044eccc93d616bb6708e15",
);
readFixed("review.json", 2472, "9e08c1ec2a65af6c72646444911e531cc587c603fb440834831595fccbd0ab7b");
/** @type {{scenarios: Record<Exclude<Scenario, "baseline-delta" | "initial-preview">, Vector[]>, frames: Record<string, string>}} 已固定原件的十场景名册。 */
const fixture = JSON.parse(
  readFixed(
    "candidate-wire-fixture.json",
    305002,
    "30a0d302c622ef8971ab0a8308d1f1444aea6086f1b6ae07dfae589511051985",
  ).toString("utf8"),
);
/** @type {{vectors: Vector[], frames: Record<string, string>}} 独立初始预览原件。 */
const initialFixture = JSON.parse(
  readFixed(
    "initial-wire-fixture.json",
    26079,
    "7ff137b8b2d0b8fde9bc20c46c539d9bb16dd18e93079d65c6e635a11915b755",
  ).toString("utf8"),
);
/** @type {Record<Scenario, {baseline: boolean, count: number, digest: string}>} 上轮独立原生内存实证的完整差异摘要。 */
const strictGold = {
  "initial-preview": {
    baseline: true,
    count: 189,
    digest: "4c0e994e5dc7f5dd2fd1e45faec8747b89f1a54156a3a0b0c1d97c3dc28049b3",
  },
  "baseline-delta": {
    baseline: false,
    count: 188,
    digest: "fe6e2a216d14f7b64f5657acba6df800b35635d7e02ad2b2c7ee6e8a884de824",
  },
  baseline: {
    baseline: true,
    count: 0,
    digest: "4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945",
  },
  delta: {
    baseline: false,
    count: 188,
    digest: "fe6e2a216d14f7b64f5657acba6df800b35635d7e02ad2b2c7ee6e8a884de824",
  },
  complete: {
    baseline: false,
    count: 0,
    digest: "4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945",
  },
  "column-drift": {
    baseline: true,
    count: 1,
    digest: "18cd12b9f3eed3d004647b01821ffb07221e76fcde9ba759c091f4a8f1ad0b9e",
  },
  "pk-drift": {
    baseline: true,
    count: 1,
    digest: "ddadec0cbb632bc43ce0238e876f28896963224930b7e75fa39891da96882f9c",
  },
  "fk-drift": {
    baseline: false,
    count: 2,
    digest: "934252c88ff6839b38c4ddb0a96b56b02cce7a6f574a165d45a0705a8c303b3f",
  },
  "unique-drift": {
    baseline: false,
    count: 1,
    digest: "a5ddd7ed8e9cd531b22caa63c11fa4fd3c5edf58540df05a9748efed31960ea4",
  },
  "check-drift": {
    baseline: false,
    count: 1,
    digest: "96fcdb1f17aa166208837fdcfd17699096bb0ec5aa9be31a91eb91bb3e29a15e",
  },
  "extra-table": {
    baseline: false,
    count: 1,
    digest: "b8532118b81c69242fedb7614acfe5708c859bb6f5d3edf43194e459cdeb8922",
  },
  "rls-drift": {
    baseline: false,
    count: 1,
    digest: "f57aef5acb5023437041ab4531385c14c54572645017965bd53466cea71bc926",
  },
};
const { sdk, release } = await loadFixedRc25CompactControlSdk();
after(() => {
  release();
  verifyFixedRc25CompactFixture(directory);
});
const usedClients = new WeakSet();
/** @param {Scenario} scenario 固定合成场景。 */
function vectorsFor(scenario) {
  return scenario === "initial-preview"
    ? initialFixture.vectors
    : scenario === "baseline-delta"
      ? [...fixture.scenarios.baseline, ...fixture.scenarios.delta]
      : fixture.scenarios[scenario];
}
/** @param {Scenario} scenario 固定合成场景。 @returns {CandidateMaterial} 固定候选传输材料。 */
function material(scenario) {
  const vectors = vectorsFor(scenario);
  const source = scenario === "initial-preview" ? initialFixture : fixture;
  return [
    scenario,
    Buffer.from(JSON.stringify(vectors)),
    vectors.map((v) => Buffer.from(source.frames[v[5]], "base64")),
  ];
}

/** @param {boolean} baseline 是否使用固定原基准契约。 */
function contractFor(baseline) {
  /** @type {unknown} 只使用已验证原始字节构造独立契约。 */
  const contract = JSON.parse((baseline ? baselineBytes : candidateBytes).toString("utf8"));
  assert.ok(
    contract &&
      typeof contract === "object" &&
      "storage" in contract &&
      contract.storage &&
      typeof contract.storage === "object" &&
      "storageHash" in contract.storage &&
      "profileHash" in contract,
  );
  const storageHash = baseline
    ? "9ab29293ba3d8ce61b05d057a1bfe85acd0b730793971d16dfaa199d4a514436"
    : "2d92a256136a7a5eba77d08a936fe85e66c1d1632d43bbb759f00b5ddf3d41de";
  assert.equal(contract.storage.storageHash, storageHash);
  return { contract, storageHash, profileHash: contract.profileHash };
}
/** @returns {Trace} 每次独立逻辑驱动证据。 */
function newTrace() {
  return { creates: 0, ends: 0, requests: 0, settled: false };
}

/** @param {import("node:test").TestContext} context 本次独立测试生命周期。 @param {Scenario} scenario 固定合成场景。 @param {ClientPort} client 已认证的同一客户端。 @param {AbortSignal} signal 外部认证与事务共用的取消信号。 @param {Trace} trace 本次独立生命周期证据。 */
async function runCandidate(context, scenario, client, signal, trace) {
  assert.ok(!usedClients.has(client) && !signal.aborted, "固定候选客户端不可重复消费");
  usedClients.add(client);
  const query = client.query;
  const gold = strictGold[scenario];
  const vectors = vectorsFor(scenario);
  const target = contractFor(gold.baseline);
  const migrationsDir = mkdtempSync(join(tmpdir(), "adui-rc25-candidate-"));
  context.after(() => rmSync(migrationsDir, { recursive: true, force: true }));
  let planned = 0,
    strictIssues = -1;
  let failed = false,
    closing = false,
    connected = false;
  /** @type {ReturnType<typeof createFixedRc25CatalogTranscript> | undefined} 原固定 SQL/参数顺序及设置模型。 */
  let active;
  /** @type {import("./gateway-trust-db-native-control-handoff.mjs").Control | undefined} 本次唯一逻辑控制器。 */
  let control;
  /** @type {unknown} 独立保留的主操作错误。 */
  let primary;
  function assertActive() {
    assert.ok(
      !failed && !closing && !signal.aborted && client.query === query,
      "固定候选逻辑端口失效",
    );
  }
  const port = Object.assign(new EventEmitter(), {
    /** @param {unknown} input 原生公开驱动构造的真实查询对象。 */
    query: async (input) => {
      try {
        assertActive();
        assert.ok(connected && active && trace.requests < vectors.length);
        // 仅复用原 SQL/参数顺序与设置模型，绝不把旧单表合成行替代实际客户端结果。
        active.query(input);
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
        const vector = vectors[trace.requests++];
        const request = {
          text: input.text,
          types: { getTypeParser: input.types.getTypeParser.bind(input.types) },
          ...("values" in input ? { values: input.values } : {}),
        };
        const result = await query.call(client, request);
        assertActive();
        assert.equal(result.command, "SELECT");
        assert.equal(result.rows.length, vector[8]);
        return result;
      } catch (error) {
        failed = true;
        throw error;
      }
    },
    end: async () => {
      if (!closing || trace.ends !== 0) {
        failed = true;
        throw new Error("固定候选逻辑关闭顺序无效");
      }
      trace.ends++;
    },
  });
  try {
    control = sdk.createControl(async (value, options) => {
      assertActive();
      assert.equal(value, token);
      assert.deepEqual(options, { sessionSettings: { DateStyle: "ISO" } });
      assert.equal(trace.creates++, 0);
      return sdk.createDriver(port);
    });
    await control.connect(token);
    assertActive();
    assert.equal(trace.creates, 1);
    connected = true;
    assert.ok(
      "dbInit" in control &&
        typeof control.dbInit === "function" &&
        "schemaVerify" in control &&
        typeof control.schemaVerify === "function",
    );
    const schemaVerify = control.schemaVerify.bind(control);
    /** @param {ReturnType<typeof contractFor>} selected 本次固定原始契约。 @param {typeof strictGold[Scenario]} expected 独立严格校验金样。 */
    async function verify(selected, expected) {
      active = createFixedRc25CatalogTranscript(
        "verify",
        false,
        scenario === "initial-preview" ? "initial" : "probe",
      );
      /** @type {unknown} 实际 RC25 严格校验结果。 */
      const verified = await schemaVerify({ contract: selected.contract, strict: true });
      assertActive();
      assert.ok(
        verified &&
          typeof verified === "object" &&
          "ok" in verified &&
          "meta" in verified &&
          "target" in verified &&
          "contract" in verified &&
          "schema" in verified,
      );
      assert.deepEqual(verified.meta, { strict: true });
      assert.deepEqual(verified.target, { expected: "postgres", actual: "postgres" });
      assert.deepEqual(verified.contract, {
        storageHash: selected.storageHash,
        profileHash: selected.profileHash,
      });
      assert.ok(
        verified.schema &&
          typeof verified.schema === "object" &&
          "issues" in verified.schema &&
          Array.isArray(verified.schema.issues) &&
          "warnings" in verified.schema,
      );
      assert.deepEqual(verified.schema.warnings, { issues: [] });
      const count = verified.schema.issues.length;
      assert.equal(count, expected.count);
      assert.equal(
        sha(JSON.stringify(verified.schema.issues)),
        expected.digest,
        "完整严格校验差异不得漂移",
      );
      assert.equal(verified.ok, expected.count === 0);
      if (expected.count > 0) {
        assert.ok("code" in verified);
        assert.equal(verified.code, "CONTRACT.SCHEMA_VERIFICATION_FAILED");
      }
      assert.deepEqual(active.finish(), {
        requests: 19,
        syntheticOutputSettingsRestored: true,
        databaseAccessed: false,
      });
      active = undefined;
      return count;
    }
    if (scenario === "baseline-delta") {
      assert.equal(await verify(contractFor(true), strictGold.baseline), 0);
      assert.equal(trace.requests, 19);
    }
    if (scenario === "delta" || scenario === "baseline-delta" || scenario === "initial-preview") {
      active = createFixedRc25CatalogTranscript(
        "plan",
        false,
        scenario === "initial-preview" ? "initial" : "probe",
      );
      /** @type {unknown} 实际 RC25 公开计划结果。 */
      const result = await control.dbInit({
        contract: target.contract,
        mode: "plan",
        invocation: { cwd: migrationsDir, configPath: undefined, dbGiven: false },
        migrationsDir,
      });
      assertActive();
      assert.ok(
        result &&
          typeof result === "object" &&
          "ok" in result &&
          result.ok === true &&
          "value" in result,
      );
      assert.equal(
        sha(JSON.stringify(result.value)),
        scenario === "initial-preview"
          ? "07d735a8576af69a53417a0ce1186bd785692be877d15bc7461b27eff9f45c49"
          : "8221d9b911b37e7786a4c5bad7e1147e947f74f839477f20d8c990aeee04f86d",
        "完整计划及预览不得漂移",
      );
      const value = result.value;
      assert.ok(
        value &&
          typeof value === "object" &&
          "plan" in value &&
          value.plan &&
          typeof value.plan === "object" &&
          "operations" in value.plan &&
          Array.isArray(value.plan.operations) &&
          "preview" in value.plan &&
          value.plan.preview &&
          typeof value.plan.preview === "object" &&
          "statements" in value.plan.preview &&
          Array.isArray(value.plan.preview.statements),
      );
      planned = value.plan.operations.length;
      assert.equal(planned, scenario === "initial-preview" ? 45 : 44);
      assert.equal(value.plan.preview.statements.length, planned);
      if (scenario === "initial-preview") {
        assert.equal(
          sha(JSON.stringify(value.plan.operations)),
          "4ca2a8ae309959e61a225b5331c2c14b148fc92319919c3070c14f527055b6e4",
        );
        assert.equal(
          sha(JSON.stringify(value.plan.preview.statements)),
          "9bb7aeba01716c59432f448f04d0ca05e2418b57bf8ccf70402eef7c70734514",
        );
      }
      assert.deepEqual(active.finish(), {
        requests: 20,
        syntheticOutputSettingsRestored: true,
        databaseAccessed: false,
      });
    }
    strictIssues = await verify(target, gold);
    assert.equal(trace.requests, vectors.length);
    assert.deepEqual(readdirSync(migrationsDir), []);
  } catch (error) {
    failed = true;
    primary = error;
  }
  closing = true;
  try {
    if (control) await control.close();
  } catch (error) {
    failed = true;
    if (primary === undefined) primary = error;
  }
  if (primary !== undefined) throw primary;
  assert.ok(!failed && !signal.aborted && client.query === query);
  assert.equal(trace.creates, 1);
  assert.equal(trace.ends, 1);
  return { command: "SELECT", rows: [{ planned, strictIssues }] };
}

/** @type {Scenario[]} 已固定的十场景。 */
const scenarios = [
  "initial-preview",
  "baseline-delta",
  "baseline",
  "delta",
  "complete",
  "column-drift",
  "pk-drift",
  "fk-drift",
  "unique-drift",
  "check-drift",
  "extra-table",
  "rls-drift",
];
for (const scenario of scenarios) {
  for (const fragment of [false, true]) {
    void test(
      "真实 RC25 同一认证回环 " + scenario + (fragment ? " 逐字节" : " 完整批次"),
      { timeout: 15000 },
      async (context) => {
        /** @type {unknown} 独立原生调用错误，避免只得到外层固定诊断。 */
        let nativeError;
        const trace = newTrace();
        const result = await runFixedPgProbe(context, "normal", {
          handoff: true,
          fragment,
          runMs: 10000,
          candidate: material(scenario),
          controlRead: async (client, signal) => {
            try {
              return await runCandidate(context, scenario, client, signal, trace);
            } catch (error) {
              nativeError = error;
              throw error;
            } finally {
              trace.settled = true;
            }
          },
        });
        assert.equal(nativeError, undefined);
        assert.equal(result.error, undefined);
        assert.equal(result.report?.syntheticRc25CandidateWireMatched, true);
        assert.equal(result.report?.syntheticRc25CandidateScenario, scenario);
        const vectors = vectorsFor(scenario);
        assert.deepEqual(trace, { creates: 1, ends: 1, requests: vectors.length, settled: true });
        assert.equal(result.report?.syntheticRc25CandidateRequests, vectors.length);
        assert.equal(
          result.report?.handoffDeliveredMessages,
          6 + vectors.reduce((sum, v) => sum + v[3] + v[6], 0),
        );
        assert.equal(result.queryFrames, 2 + vectors.reduce((sum, v) => sum + v[3], 0));
        assert.equal(result.candidateClientBatches, vectors.length);
        assert.equal(result.candidateServerBatches, vectors.length);
        assert.equal(result.connectCount, 1);
        assert.equal(result.proofMatched, true);
        assert.equal(result.localTerminations, 1);
        assert.deepEqual(result.probeCalls, ["begin", "read", "rollback"]);
        assert.equal(result.report?.planningConnectionVerified, false);
        assert.equal(result.report?.databaseAdmissionPassed, false);
        assert.equal(result.report?.planAdmitted, false);
        assert.equal(result.report?.databaseWriteAdmitted, false);
        assert.equal(result.report?.productionAdmitted, false);
      },
    );
  }
}
for (const mode of [
  "wrong-signature",
  "candidate-bind-drift",
  "candidate-extra-tail",
  "candidate-response-drift",
  "candidate-response-truncated",
  "candidate-silent",
  "candidate-early-result",
  "candidate-result-drift",
]) {
  void test("真实候选回环拒绝 " + mode, { timeout: 5000 }, async (context) => {
    const trace = newTrace();
    const result = await runFixedPgProbe(context, mode, {
      handoff: true,
      candidate: material("delta"),
      runMs: mode === "candidate-silent" ? 400 : 3000,
      controlRead: async (client, signal) => {
        if (mode === "candidate-early-result")
          return { command: "SELECT", rows: [{ planned: 44, strictIssues: 188 }] };
        try {
          const native = await runCandidate(context, "delta", client, signal, trace);
          return mode === "candidate-result-drift"
            ? { command: "SELECT", rows: [{ planned: 44, strictIssues: 187 }] }
            : native;
        } finally {
          trace.settled = true;
        }
      },
    });
    assert.ok(result.error instanceof Error);
    assert.match(result.error.message, denied);
    assert.equal(result.report, undefined);
    assert.ok(!result.probeCalls.includes("rollback"));
    const started = mode !== "wrong-signature" && mode !== "candidate-early-result";
    assert.equal(trace.creates, started ? 1 : 0);
    assert.equal(trace.ends, started ? 1 : 0);
    assert.equal(trace.settled, started);
    if (mode === "wrong-signature") {
      assert.equal(result.connectCount, 0);
      assert.equal(result.queryFrames, 0);
      assert.deepEqual(result.probeCalls, []);
    } else {
      assert.equal(result.connectCount, 1);
      assert.deepEqual(result.probeCalls, ["begin", "read"]);
      const expected =
        mode === "candidate-result-drift"
          ? 39
          : mode === "candidate-response-drift" ||
              mode === "candidate-response-truncated" ||
              mode === "candidate-silent"
            ? 1
            : 0;
      assert.equal(result.candidateClientBatches, expected);
      assert.equal(result.candidateServerBatches, mode === "candidate-result-drift" ? 39 : 0);
    }
  });
}
for (const { mode, clients, servers } of [
  { mode: "initial-timezone-drift", clients: 3, servers: 2 },
  { mode: "initial-owner-drift", clients: 16, servers: 15 },
  { mode: "initial-extension-drift", clients: 17, servers: 16 },
  { mode: "initial-path-drift", clients: 18, servers: 17 },
  { mode: "initial-restore-drift", clients: 20, servers: 19 },
  { mode: "initial-restore-bind-drift", clients: 19, servers: 19 },
]) {
  void test("初始预览固定回环拒绝 " + mode, { timeout: 5000 }, async (context) => {
    const trace = newTrace();
    const result = await runFixedPgProbe(context, mode, {
      handoff: true,
      candidate: material("initial-preview"),
      runMs: 3000,
      controlRead: async (client, signal) => {
        try {
          return await runCandidate(context, "initial-preview", client, signal, trace);
        } finally {
          trace.settled = true;
        }
      },
    });
    assert.ok(result.error instanceof Error);
    assert.match(result.error.message, denied);
    assert.equal(result.report, undefined);
    assert.deepEqual(result.probeCalls, ["begin", "read"]);
    assert.equal(result.connectCount, 1);
    assert.equal(result.candidateClientBatches, clients);
    assert.equal(result.candidateServerBatches, servers);
    assert.deepEqual(trace, {
      creates: 1,
      ends: 1,
      requests: mode === "initial-restore-bind-drift" ? 20 : clients,
      settled: true,
    });
  });
}
void test("紧凑锁图只允许独立固定入口且拒绝等长篡改", (context) => {
  assert.throws(() => verifyFixedRc25Fixture(directory), /固定 RC25 锁图漂移/u);
  const temp = mkdtempSync(join(tmpdir(), "adui-compact-graph-"));
  context.after(() => rmSync(temp, { recursive: true, force: true }));
  const graph = readFileSync(join(directory, "graph.json"));
  graph[0] ^= 1;
  writeFileSync(join(temp, "graph.json"), graph);
  assert.throws(() => verifyFixedRc25CompactFixture(temp), /固定 RC25 锁图漂移/u);
});
void test("候选材料无效必须在认证前关闭且不读取任何字节", async () => {
  const { promise: connected } = Promise.withResolvers();
  let reads = 0,
    deliveries = 0,
    probes = 0,
    closes = 0;
  const ports = {
    connected,
    read: async () => {
      reads++;
      return null;
    },
    deliver: async () => {
      deliveries++;
    },
    probe: async () => {
      probes++;
    },
    close: async () => {
      closes++;
    },
  };
  const [scenario, manifest, responses] = material("delta");
  assert.ok(Buffer.isBuffer(manifest));
  manifest[0] ^= 1;
  await assert.rejects(
    runGatewayTrustNativeAuthCandidateHandoff(ports, scenario, manifest, responses, 500, 500),
    denied,
  );
  assert.deepEqual(
    { reads, deliveries, probes, closes },
    { reads: 0, deliveries: 0, probes: 0, closes: 1 },
  );
});
