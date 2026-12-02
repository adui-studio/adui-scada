import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { it } from "node:test";
import {
  resolveDockerBusinessBrowserMode,
  requireBusinessStudioFixture,
  requireBusinessStudioSnapshot,
  requireBusinessStudioStart,
  installBusinessStudioSaveGuardInPage,
  armBusinessStudioSaveInPage,
  requireBusinessStudioSaved,
} from "./docker-business-studio-save.mjs";

const origin = "https://127.0.0.1:18480";
const projectId = "b34-oidc-cas-12345678-1234-1234-1234-123456789abc";
const otherId = "b34-oidc-cas-22345678-1234-1234-1234-123456789abc";
const csrf = "scada_csrf_" + "a".repeat(43);
const path = "/api/v1/projects/" + projectId + "/versions";

function fixture() {
  return {
    schemaVersion: "0.3.0",
    projectId,
    tags: [],
    pages: [
      {
        id: "page-main",
        name: "双主体 CAS 验收",
        size: { width: 1920, height: 1080 },
        nodes: [],
      },
    ],
  };
}

function addNode(document, type) {
  const copy = structuredClone(document);
  copy.pages[0].nodes.push({
    id: type + "-1",
    type,
    symbolVersion: "1",
    transform: { x: 40, y: 40, width: 100, height: 100, rotation: 0 },
    props: {},
    bindings: {},
    rules: [],
  });
  return copy;
}

function snapshot(document, revision) {
  const stable = (value) =>
    Array.isArray(value)
      ? value.map(stable)
      : value !== null && typeof value === "object"
        ? Object.fromEntries(
            Object.keys(value)
              .sort((left, right) => (left < right ? -1 : left > right ? 1 : 0))
              .map((key) => [key, stable(value[key])]),
          )
        : value;
  const payload = {
    formatVersion: 1,
    projectId,
    revision,
    createdAt: "2026-12-01T00:00:00.000Z",
    hashAlgorithm: "SHA-256",
    document,
  };
  return {
    ...payload,
    contentHash: createHash("sha256")
      .update(JSON.stringify(stable(payload)))
      .digest("hex"),
  };
}

function request(document, revision = 2) {
  return {
    method: "POST",
    headers: { "X-SCADA-CSRF": csrf, "Content-Type": "application/json" },
    credentials: "same-origin",
    mode: "same-origin",
    redirect: "error",
    body: JSON.stringify({ expectedRevision: revision, document }),
  };
}

function mockRuntime() {
  const writes = [];
  const runtime = {
    location: { origin, href: origin + "/" },
    document: { cookie: "__Host-adui-scada-csrf=" + csrf },
    async fetch(url, init) {
      if (init?.method !== "POST") return new Response("{}", { status: 200 });
      writes.push(url);
      const body = JSON.parse(init.body);
      return new Response(JSON.stringify(snapshot(body.document, body.expectedRevision + 1)), {
        status: 201,
        headers: { "Content-Type": "application/json" },
      });
    },
  };
  installBusinessStudioSaveGuardInPage(runtime);
  return { runtime, writes };
}

void it("Docker 只读、创建与既有工程编辑保存模式严格互斥", () => {
  assert.deepEqual(resolveDockerBusinessBrowserMode([]), {
    prepareProject: false,
    saveStudio: false,
  });
  assert.deepEqual(resolveDockerBusinessBrowserMode(["--confirm-lab", "adui_scada"]), {
    prepareProject: true,
    saveStudio: false,
  });
  assert.deepEqual(
    resolveDockerBusinessBrowserMode(["--verify-studio-save", "--confirm-lab", "adui_scada"]),
    { prepareProject: false, saveStudio: true },
  );
  for (const args of [
    ["--verify-studio-save"],
    ["--verify-studio-save", "--confirm-lab", "production"],
    ["--verify-studio-save", "--confirm-lab", "adui_scada", "--confirm-lab"],
  ]) {
    assert.throws(() => resolveDockerBusinessBrowserMode(args), /仅支持只读或明确确认/);
  }
});

void it("只有完整首页中的唯一原两版专用工程可以进入写入预检", () => {
  const candidate = { projectId, headRevision: 2 };
  assert.equal(
    requireBusinessStudioFixture([candidate, { projectId: "business", headRevision: 2 }]),
    projectId,
  );
  for (const projects of [
    [],
    [{ ...candidate, headRevision: 3 }],
    [candidate, { projectId: otherId, headRevision: 2 }],
    [candidate, ...Array.from({ length: 9 }, (_, i) => ({ projectId: "other-" + i }))],
  ]) {
    assert.throws(() => requireBusinessStudioFixture(projects), /无法确认唯一/);
  }
});

void it("历史快照按包含元数据的 SHA-256 独立验证并拒绝伪造的同前缀工程", () => {
  const first = snapshot(fixture(), 1);
  const second = snapshot(fixture(), 2);
  assert.notEqual(first.contentHash, second.contentHash);
  assert.deepEqual(requireBusinessStudioSnapshot(first, projectId, 1), first);
  assert.deepEqual(requireBusinessStudioSnapshot(second, projectId, 2), second);
  assert.doesNotThrow(() => requireBusinessStudioStart(first, second, projectId));
  assert.throws(
    () => requireBusinessStudioSnapshot({ ...second, revision: 3 }, projectId, 3),
    { name: "Error", message: "真实 Studio 保存：快照或摘要不一致" },
  );
  const altered = fixture();
  altered.pages[0].name = "其他工程";
  assert.throws(
    () => requireBusinessStudioSnapshot({ ...second, document: altered }, projectId, 2),
    { name: "Error", message: "真实 Studio 保存：快照或摘要不一致" },
  );
  assert.throws(
    () => requireBusinessStudioStart(first, snapshot(altered, 2), projectId),
    { name: "Error", message: "真实 Studio 保存：原两版不是预期空白夹具" },
  );
});

void it("未武装、错误 Origin 或重复武装均不能开放工程写入", async () => {
  const { runtime, writes } = mockRuntime();
  assert.equal((await runtime.fetch(path, request(addNode(fixture(), "tank")))).status, 403);
  assert.equal(writes.length, 0);
  assert.throws(
    () => armBusinessStudioSaveInPage(origin, snapshot(fixture(), 2), "tank", runtime),
    /写入守卫未就绪/,
  );
  const clean = mockRuntime();
  assert.throws(
    () =>
      armBusinessStudioSaveInPage(
        "https://example.com",
        snapshot(fixture(), 2),
        "tank",
        clean.runtime,
      ),
    /写入守卫未就绪/,
  );
  assert.equal(
    armBusinessStudioSaveInPage(origin, snapshot(fixture(), 2), "tank", clean.runtime),
    true,
  );
  assert.throws(
    () => armBusinessStudioSaveInPage(origin, snapshot(fixture(), 2), "tank", clean.runtime),
    /写入守卫未就绪/,
  );
});

void it("真实 UI 请求守卫只放行预期图元的单次 CAS 追加并拒绝重复提交", async () => {
  for (const revision of [2, 3]) {
    const before = snapshot(revision === 2 ? fixture() : addNode(fixture(), "tank"), revision);
    const type = revision === 2 ? "tank" : "pump";
    const document = addNode(before.document, type);
    const { runtime, writes } = mockRuntime();
    assert.equal(armBusinessStudioSaveInPage(origin, before, type, runtime), true);
    const result = await runtime.fetch(path, request(document, revision));
    assert.equal(result.status, 201);
    const saved = requireBusinessStudioSnapshot(await result.json(), projectId, revision + 1);
    assert.doesNotThrow(() =>
      requireBusinessStudioSaved(runtime.__aduiBusinessStudioSave, saved, before, type),
    );
    assert.equal(writes.length, 1);
    assert.equal((await runtime.fetch(path, request(document, revision))).status, 403);
    assert.equal(writes.length, 1);
    assert.throws(
      () => requireBusinessStudioSaved(runtime.__aduiBusinessStudioSave, saved, before, type),
      { name: "Error", message: "真实 Studio 保存：真实响应与持久化快照不一致" },
    );
  }
});

void it("其他工程、创建、发布、错误 CAS、改旧内容和设备绑定全部在转发前拒绝", async () => {
  const before = snapshot(fixture(), 2);
  const document = addNode(before.document, "tank");
  const changed = structuredClone(document);
  changed.pages[0].name = "被修改的旧页面";
  const bound = structuredClone(document);
  bound.pages[0].nodes[0].bindings = { level: { tagId: "device-tag" } };
  const cases = [
    { url: "/api/v1/projects/" + otherId + "/versions", init: request(document) },
    { url: "/api/v1/projects", init: request(document) },
    { url: "/api/v1/projects/" + projectId + "/release", init: request(document) },
    { url: "https://example.com" + path, init: request(document) },
    { url: path, init: request(document, 1) },
    { url: path, init: request(changed) },
    { url: path, init: request(bound) },
    { url: path, init: request(addNode(fixture(), "pump")) },
    { url: path, init: { ...request(document), headers: {} } },
  ];
  for (const { url, init } of cases) {
    const { runtime, writes } = mockRuntime();
    assert.equal(armBusinessStudioSaveInPage(origin, before, "tank", runtime), true);
    assert.equal((await runtime.fetch(url, init)).status, 403);
    assert.equal(writes.length, 0);
    assert.equal(runtime.__aduiBusinessStudioSave.blocked, 1);
  }
});

void it("HTTP 201 后仍必须独立核对历史摘要和实际写入文档", async () => {
  const before = snapshot(fixture(), 2);
  const document = addNode(before.document, "tank");
  const { runtime } = mockRuntime();
  assert.equal(armBusinessStudioSaveInPage(origin, before, "tank", runtime), true);
  const result = await runtime.fetch(path, request(document));
  const saved = await result.json();
  assert.doesNotThrow(() =>
    requireBusinessStudioSaved(runtime.__aduiBusinessStudioSave, saved, before, "tank"),
  );
  const altered = structuredClone(document);
  altered.pages[0].nodes[0].transform.x += 10;
  assert.throws(
    () =>
      requireBusinessStudioSaved(
        runtime.__aduiBusinessStudioSave,
        snapshot(altered, 3),
        before,
        "tank",
      ),
    { name: "Error", message: "真实 Studio 保存：真实响应与持久化快照不一致" },
  );
});
