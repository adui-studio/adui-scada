import assert from "node:assert/strict";
import { createHash } from "node:crypto";

const PROJECT_PATTERN =
  /^b34-oidc-cas-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** 默认只读；原创建模式和既有工程保存模式互斥，均要求明确确认本机目标。 */
export function resolveDockerBusinessBrowserMode(parameters) {
  if (parameters.length === 0) return { prepareProject: false, saveStudio: false };
  if (
    parameters.length === 2 &&
    parameters[0] === "--confirm-lab" &&
    parameters[1] === "adui_scada"
  ) {
    return { prepareProject: true, saveStudio: false };
  }
  if (
    parameters.length === 3 &&
    parameters[0] === "--verify-studio-save" &&
    parameters[1] === "--confirm-lab" &&
    parameters[2] === "adui_scada"
  ) {
    return { prepareProject: false, saveStudio: true };
  }
  throw new Error("Docker 业务浏览器仅支持只读或明确确认的一份专用工程往返");
}

/** 仅在完整首页中选择唯一已有专用工程；不猜测其他分页或重试已部分写入的工程。 */
export function requireBusinessStudioFixture(projects) {
  if (!Array.isArray(projects) || projects.length >= 10) {
    throw new Error("真实 Studio 保存：无法确认唯一专用工程");
  }
  const candidates = projects.filter((item) => PROJECT_PATTERN.test(item?.projectId ?? ""));
  if (candidates.length !== 1 || candidates[0].headRevision !== 2) {
    throw new Error("真实 Studio 保存：无法确认唯一两版专用工程");
  }
  return candidates[0].projectId;
}

function canonicalValue(value) {
  if (Array.isArray(value)) return value.map(canonicalValue);
  if (value !== null && typeof value === "object") {
    const output = Object.create(null);
    for (const key of Object.keys(value).sort((left, right) =>
      left < right ? -1 : left > right ? 1 : 0,
    )) {
      output[key] = canonicalValue(value[key]);
    }
    return output;
  }
  return value;
}

function canonical(value) {
  return JSON.stringify(canonicalValue(value));
}

/** 与当前 Core 快照摘要契约一致；摘要包括修订号和创建时间，不比较不同版本摘要是否相同。 */
export function requireBusinessStudioSnapshot(snapshot, projectId, revision) {
  const reason = "真实 Studio 保存：快照或摘要不一致";
  if (
    !PROJECT_PATTERN.test(projectId) ||
    !snapshot ||
    snapshot.formatVersion !== 1 ||
    snapshot.projectId !== projectId ||
    snapshot.revision !== revision ||
    snapshot.hashAlgorithm !== "SHA-256" ||
    !/^[0-9a-f]{64}$/.test(snapshot.contentHash ?? "") ||
    typeof snapshot.createdAt !== "string" ||
    !Number.isFinite(Date.parse(snapshot.createdAt)) ||
    new Date(snapshot.createdAt).toISOString() !== snapshot.createdAt ||
    snapshot.document?.projectId !== projectId ||
    snapshot.document?.schemaVersion !== "0.3.0"
  ) {
    throw new Error(reason);
  }
  const { contentHash, ...payload } = snapshot;
  assert.equal(Object.keys(payload).length, 6, new Error(reason));
  const serialized = canonical(payload);
  if (Buffer.byteLength(serialized, "utf8") > 2 * 1024 * 1024) throw new Error(reason);
  assert.equal(
    createHash("sha256").update(serialized, "utf8").digest("hex"),
    contentHash,
    new Error(reason),
  );
  return snapshot;
}

/** 两版都必须是此前 HTTP 往返的精确空白夹具；不接受只有前缀相同的业务工程。 */
export function requireBusinessStudioStart(first, second, projectId) {
  const expected = {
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
  const reason = "真实 Studio 保存：原两版不是预期空白夹具";
  assert.equal(canonical(first.document), canonical(expected), new Error(reason));
  assert.equal(canonical(second.document), canonical(expected), new Error(reason));
}

/** 在可信页面发出只读真实 HTTP 回读；仅专用工程快照进入隔离测试进程，不打印正文。 */
export async function readBusinessStudioSnapshotInPage(origin, projectId, revision) {
  if (
    location.origin !== origin ||
    !/^b34-oidc-cas-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(
      projectId,
    ) ||
    ![1, 2, 3, 4].includes(revision)
  ) {
    throw new Error("真实 Studio 保存：快照读取目标不合法");
  }
  const response = await fetch(
    "/api/v1/projects/" + encodeURIComponent(projectId) + "/versions/" + revision,
    { method: "GET", credentials: "same-origin", cache: "no-store", redirect: "error" },
  );
  if (response.status !== 200) throw new Error("真实 Studio 保存：快照读取失败");
  return response.json();
}

/** 在应用捕获 Fetch 之前安装；每个页面最多放行一次已授权的真实版本追加。 */
export function installBusinessStudioSaveGuardInPage(runtime = globalThis) {
  const actualFetch = runtime.fetch.bind(runtime);
  const state = {
    active: null,
    attempts: 0,
    blocked: 0,
    reason: null,
    status: null,
    finished: false,
    saved: null,
  };
  runtime.__aduiBusinessStudioSave = state;
  function canonicalValue(value) {
    if (Array.isArray(value)) return value.map(canonicalValue);
    if (value !== null && typeof value === "object") {
      const output = Object.create(null);
      for (const key of Object.keys(value).sort((left, right) =>
        left < right ? -1 : left > right ? 1 : 0,
      )) {
        output[key] = canonicalValue(value[key]);
      }
      return output;
    }
    return value;
  }
  const canonical = (value) => JSON.stringify(canonicalValue(value));
  runtime.fetch = async (input, init) => {
    const raw = typeof input === "string" || input instanceof URL ? input : input.url;
    const url = new URL(raw, runtime.location.href);
    const method = (
      init?.method ?? (typeof input === "string" || input instanceof URL ? "GET" : input.method)
    ).toUpperCase();
    const projectRequest =
      url.pathname === "/api/v1/projects" || url.pathname.startsWith("/api/v1/projects/");
    if (!projectRequest || method === "GET" || method === "HEAD") return actualFetch(input, init);
    state.attempts += 1;
    const rejectWrite = (reason) => {
      state.blocked += 1;
      state.reason ??= reason;
      return new Response("{}", {
        status: 403,
        headers: { "Content-Type": "application/json" },
      });
    };
    const active = state.active;
    if (
      !active ||
      state.attempts !== 1 ||
      state.blocked !== 0 ||
      method !== "POST" ||
      url.origin !== runtime.location.origin ||
      url.origin !== active.origin ||
      url.search !== "" ||
      url.hash !== "" ||
      url.pathname !== "/api/v1/projects/" + encodeURIComponent(active.projectId) + "/versions" ||
      init?.credentials !== "same-origin" ||
      init?.mode !== "same-origin" ||
      init?.redirect !== "error"
    ) {
      return rejectWrite("请求边界不匹配");
    }
    let document;
    try {
      const request = typeof init.body === "string" ? JSON.parse(init.body) : null;
      const cookies = runtime.document.cookie
        .split(";")
        .map((part) => part.trim())
        .filter((part) => part.startsWith("__Host-adui-scada-csrf="));
      const csrf = cookies.length === 1 ? cookies[0].slice("__Host-adui-scada-csrf=".length) : "";
      if (
        !/^scada_csrf_[A-Za-z0-9_-]{43}$/.test(csrf) ||
        new Headers(init.headers).get("X-SCADA-CSRF") !== csrf ||
        request?.expectedRevision !== active.revision ||
        Object.keys(request).length !== 2
      ) {
        return rejectWrite("身份或 CAS 不匹配");
      }
      document = request.document;
      const page = document?.pages?.[0];
      const nodes = page?.nodes;
      if (!Array.isArray(nodes) || nodes.length !== active.revision - 1) {
        return rejectWrite("图元数量不匹配");
      }
      const added = nodes.at(-1);
      if (
        added?.type !== active.type ||
        added.id !== active.type + "-1" ||
        added.symbolVersion !== "1" ||
        Object.hasOwn(added, "groupId") ||
        canonical(added.bindings) !== "{}" ||
        canonical(added.props) !== "{}" ||
        canonical(added.rules) !== "[]"
      ) {
        return rejectWrite("新增图元不匹配");
      }
      const previous = {
        ...document,
        pages: [{ ...page, nodes: nodes.slice(0, -1) }, ...document.pages.slice(1)],
      };
      if (canonical(previous) !== canonical(active.document)) {
        return rejectWrite("原工程内容发生变化");
      }
    } catch {
      return rejectWrite("请求结构无法解析");
    }
    let response;
    try {
      response = await actualFetch(input, init);
    } catch {
      state.finished = true;
      throw new Error("真实 Studio 保存：网络请求失败");
    }
    state.status = response.status;
    if (response.status === 201) {
      try {
        const saved = await response.clone().json();
        if (
          saved.projectId === active.projectId &&
          saved.revision === active.revision + 1 &&
          /^[0-9a-f]{64}$/.test(saved.contentHash ?? "") &&
          canonical(saved.document) === canonical(document)
        ) {
          state.saved = { revision: saved.revision, contentHash: saved.contentHash, document };
        }
      } catch {
        // 真实响应保持不变；不能以解析失败冒充已验证成功。
      }
    }
    state.finished = true;
    return response;
  };
}

/** 只允许第 2 版添加水箱、第 3 版添加水泵；其他组合保持只读。 */
export function armBusinessStudioSaveInPage(origin, before, type, runtime = globalThis) {
  const state = runtime.__aduiBusinessStudioSave;
  if (
    !state ||
    state.active ||
    state.attempts !== 0 ||
    state.blocked !== 0 ||
    runtime.location.origin !== origin ||
    !/^https:\/\/127\.0\.0\.1:[0-9]+$/.test(origin) ||
    !/^b34-oidc-cas-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(
      before?.projectId ?? "",
    ) ||
    before.document?.projectId !== before.projectId ||
    !((before.revision === 2 && type === "tank") || (before.revision === 3 && type === "pump"))
  ) {
    throw new Error("真实 Studio 保存：写入守卫未就绪");
  }
  state.active = {
    origin,
    projectId: before.projectId,
    revision: before.revision,
    type,
    document: before.document,
  };
  return true;
}

export function businessStudioSaveStateInPage() {
  const state = globalThis.__aduiBusinessStudioSave;
  return {
    attempts: state?.attempts ?? -1,
    blocked: state?.blocked ?? -1,
    reason: state?.reason ?? null,
    status: state?.status ?? null,
    finished: state?.finished === true,
    saved: state?.saved ?? null,
  };
}

/** DOM 只读取固定状态，不由测试修改编辑器内部对象。 */
export function businessStudioUiStateInPage() {
  const panel = document.querySelector('[aria-label="服务端工程版本"]');
  const status = panel?.querySelector('[role="status"]')?.textContent ?? "";
  return {
    projectId: document.querySelector(".studio-toolbar h1")?.getAttribute("data-project-id"),
    count: document.querySelectorAll(".studio-svg .studio-hitbox").length,
    head: Number(status.match(/服务端最新修订号：\s*(\d+)/)?.[1]),
    baseline: Number(status.match(/CAS 基线：\s*(\d+)/)?.[1]),
    busy: [...(panel?.querySelectorAll(".studio-version-help") ?? [])].some((node) =>
      node.textContent?.includes("正在处理工程版本"),
    ),
    error: Boolean(panel?.querySelector('[role="alert"]')),
    savedRevision: Number(
      document.querySelector(".studio-notice")?.textContent?.match(/已追加服务端版本 #(\d+)/)?.[1],
    ),
  };
}

/** 只点击图元库的可见正式按钮，等待真实画布节点数量增加。 */
export async function addBusinessStudioSymbolInPage(type, expectedCount) {
  if (!((type === "tank" && expectedCount === 1) || (type === "pump" && expectedCount === 2))) {
    throw new Error("真实 Studio 保存：图元操作不合法");
  }
  const tab = [...document.querySelectorAll(".studio-library-tabs button")].find(
    (button) => button.textContent.trim() === "图元库",
  );
  if (!tab || tab.disabled) throw new Error("真实 Studio 保存：图元库入口不可用");
  tab.click();
  const deadline = Date.now() + 12000;
  let clicked = false;
  while (Date.now() < deadline) {
    if (!clicked) {
      const button = [...document.querySelectorAll(".studio-symbol-grid button")].find((item) =>
        item.querySelector('[data-equipment="' + type + '"]'),
      );
      if (button && !button.disabled && button.getClientRects().length) {
        button.click();
        clicked = true;
      }
    }
    if (
      clicked &&
      document.querySelectorAll(".studio-svg .studio-hitbox").length === expectedCount &&
      document.querySelector(".studio-notice")?.textContent?.includes("已新增图元")
    ) {
      return true;
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error("真实 Studio 保存：新增图元未完成");
}

/** 通过现有 TDesign 服务端菜单发起唯一一次真实保存。 */
export async function clickBusinessStudioSaveInPage() {
  const menu = document.querySelector(".studio-server-version-menu");
  const trigger = menu?.querySelector("button.t-button");
  if (!trigger || trigger.disabled) throw new Error("真实 Studio 保存：服务端菜单不可用");
  if (!menu.querySelector('[aria-label="服务端工程版本"]')?.getClientRects().length) {
    trigger.click();
  }
  const deadline = Date.now() + 12000;
  while (Date.now() < deadline) {
    const panel = menu.querySelector('[aria-label="服务端工程版本"]');
    const button = [...(panel?.querySelectorAll("button") ?? [])].find(
      (item) => item.textContent.trim() === "保存至服务端",
    );
    if (panel?.getClientRects().length && button && !button.disabled) {
      button.click();
      return true;
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error("真实 Studio 保存：保存按钮不可用");
}

export function requireBusinessStudioSaved(result, snapshot, before, type) {
  const reason = "真实 Studio 保存：真实响应与持久化快照不一致";
  assert.equal(result.attempts, 1, new Error(reason));
  assert.equal(result.blocked, 0, new Error(reason));
  assert.equal(result.finished, true, new Error(reason));
  assert.equal(result.status, 201, new Error(reason));
  assert.equal(result.saved?.revision, before.revision + 1, new Error(reason));
  assert.equal(snapshot.revision, before.revision + 1, new Error(reason));
  assert.equal(snapshot.contentHash, result.saved?.contentHash, new Error(reason));
  assert.equal(canonical(snapshot.document), canonical(result.saved?.document), new Error(reason));
  const nodes = snapshot.document.pages[0].nodes;
  assert.equal(nodes.length, before.revision - 1, new Error(reason));
  assert.equal(nodes.at(-1)?.type, type, new Error(reason));
  assert.equal(
    canonical({
      ...snapshot.document,
      pages: [{ ...snapshot.document.pages[0], nodes: nodes.slice(0, -1) }],
    }),
    canonical(before.document),
    new Error(reason),
  );
}
