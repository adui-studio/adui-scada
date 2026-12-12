import { strict as assert } from "node:assert";
import { createHash } from "node:crypto";
import { lstatSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { createFixedRc25CandidateWire } from "./gateway-trust-db-native-control-candidate-wire.mjs";

/** @typedef {Parameters<typeof createFixedRc25CandidateWire>[0]} Scenario 固定合成场景。 */
/** @typedef {[number, number, string, number, number, string, number, number, number]} Vector 原独立实验完整向量。 */
const fixturePath = join(import.meta.dirname, "rc25-fixture", "candidate-wire-fixture.json");
const stat = lstatSync(fixturePath);
assert.ok(stat.isFile() && stat.size === 305002, "固定候选响应原件不匹配");
const fixtureBytes = readFileSync(fixturePath);
assert.equal(
  createHash("sha256").update(fixtureBytes).digest("hex"),
  "30a0d302c622ef8971ab0a8308d1f1444aea6086f1b6ae07dfae589511051985",
  "固定候选响应摘要不匹配",
);
/** @type {{scenarios: Record<Exclude<Scenario, "baseline-delta" | "initial-preview">, Vector[]>, frames: Record<string, string>}} 已固定字节的实际合成编解码原件。 */
const fixture = JSON.parse(fixtureBytes.toString("utf8"));
const initialPath = join(import.meta.dirname, "rc25-fixture", "initial-wire-fixture.json");
const initialStat = lstatSync(initialPath);
assert.ok(initialStat.isFile() && initialStat.size === 26079, "固定空库预览响应原件不匹配");
const initialBytes = readFileSync(initialPath);
assert.equal(
  createHash("sha256").update(initialBytes).digest("hex"),
  "7ff137b8b2d0b8fde9bc20c46c539d9bb16dd18e93079d65c6e635a11915b755",
  "固定空库预览响应摘要不匹配",
);
/** @type {{vectors: Vector[], frames: Record<string, string>}} 独立固定初始预览原件。 */
const initialFixture = JSON.parse(initialBytes.toString("utf8"));
const denied = /可信采集原生候选线协议拒绝/u;
/** @param {Scenario} scenario 固定候选场景。 */
function material(scenario) {
  const vectors =
    scenario === "initial-preview"
      ? initialFixture.vectors
      : scenario === "baseline-delta"
        ? [...fixture.scenarios.baseline, ...fixture.scenarios.delta]
        : fixture.scenarios[scenario];
  const source = scenario === "initial-preview" ? initialFixture : fixture;
  return {
    vectors,
    manifest: Buffer.from(JSON.stringify(vectors)),
    requests: vectors.map((v) => Buffer.from(source.frames[v[2]], "base64")),
    responses: vectors.map((v) => Buffer.from(source.frames[v[5]], "base64")),
  };
}
/** @param {Scenario} scenario 固定候选场景。 */
function gate(scenario) {
  const { vectors, manifest, requests, responses } = material(scenario);
  return {
    wire: createFixedRc25CandidateWire(scenario, manifest, responses),
    vectors,
    requests,
    responses,
  };
}
/** @type {Scenario[]} 原独立实验的全部场景。 */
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
      "固定候选场景 " + scenario + (fragment ? " 逐字节" : " 完整批次") + " 双向金样",
      () => {
        const { wire, vectors, requests, responses } = gate(scenario);
        for (const [index, vector] of vectors.entries()) {
          const request = requests[index];
          const response = responses[index];
          if (fragment) {
            for (let i = 0; i < request.length - 1; i++)
              assert.equal(wire.acceptClient(request.subarray(i, i + 1)), null);
          }
          assert.deepEqual(wire.acceptClient(fragment ? request.subarray(-1) : request), {
            bytes: request,
            frames: vector[3],
          });
          assert.deepEqual(wire.response(), response);
          assert.equal(wire.complete(), false, "不能仅凭客户端完成就签发证据");
          if (fragment) {
            for (let i = 0; i < response.length - 1; i++)
              assert.equal(wire.acceptServer(response.subarray(i, i + 1)), null);
          }
          assert.deepEqual(wire.acceptServer(fragment ? response.subarray(-1) : response), {
            bytes: response,
            frames: vector[6],
          });
        }
        assert.equal(wire.complete(), true);
        assert.equal(wire.finish(), vectors.length);
        assert.throws(() => wire.finish(), denied);
      },
    );
  }
}
void test("固定向量、响应名册、等长篡改和跨场景原件均拒绝", () => {
  const { manifest, responses } = material("delta");
  const changed = Buffer.from(manifest);
  changed[0] ^= 1;
  assert.throws(() => createFixedRc25CandidateWire("delta", changed, responses), denied);
  assert.throws(() => createFixedRc25CandidateWire("baseline", manifest, responses), denied);
  assert.throws(() => createFixedRc25CandidateWire("initial-preview", manifest, responses), denied);
  assert.throws(() => createFixedRc25CandidateWire("delta", manifest, responses.slice(1)), denied);
  const altered = responses.map((bytes) => Buffer.from(bytes));
  altered[0][0] ^= 1;
  assert.throws(() => createFixedRc25CandidateWire("delta", manifest, altered), denied);
});
void test("未审核客户端、方向漂移、尾帧、提前结束均永久拒绝", () => {
  for (const mode of ["client", "server", "tail", "finish"]) {
    const { wire, requests, responses } = gate("delta");
    if (mode === "client") {
      const changed = Buffer.from(requests[0]);
      changed[changed.length - 1] ^= 1;
      assert.throws(() => wire.acceptClient(changed), denied);
    } else if (mode === "server") {
      assert.throws(() => wire.acceptServer(responses[0]), denied);
    } else if (mode === "tail") {
      assert.throws(
        () => wire.acceptClient(Buffer.concat([requests[0], Buffer.from([0])])),
        denied,
      );
    } else {
      assert.throws(() => wire.finish(), denied);
    }
    assert.equal(wire.complete(), false);
    assert.throws(() => wire.acceptClient(requests[0]), denied);
  }
});
void test("独立响应副本、错误服务端字节及额外尾帧不交付", () => {
  for (const tail of [false, true]) {
    const { wire, requests, responses } = gate("complete");
    assert.ok(wire.acceptClient(requests[0]));
    const copy = wire.response();
    copy[0] ^= 1;
    assert.deepEqual(wire.response(), responses[0]);
    assert.throws(
      () => wire.acceptServer(tail ? Buffer.concat([responses[0], Buffer.from([0])]) : copy),
      denied,
    );
    assert.equal(wire.complete(), false);
    assert.throws(() => wire.acceptServer(responses[0]), denied);
  }
});
void test("输入原件及返回副本隔离，拒绝共享内存与未知场景", () => {
  const { manifest, requests, responses } = material("baseline");
  assert.throws(
    () => Reflect.apply(createFixedRc25CandidateWire, undefined, ["unknown", manifest, responses]),
    denied,
  );
  const wire = createFixedRc25CandidateWire("baseline", manifest, responses);
  const expected = Buffer.from(responses[0]);
  manifest.fill(0);
  responses[0].fill(0);
  const request = wire.acceptClient(requests[0]);
  assert.ok(request);
  request.bytes.fill(0);
  assert.deepEqual(wire.response(), expected);
  const shared = Buffer.from(new SharedArrayBuffer(expected.length));
  expected.copy(shared);
  assert.throws(() => wire.acceptServer(shared), denied);
  assert.throws(() => wire.acceptServer(expected), denied);
});
