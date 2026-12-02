import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { loadEnvFile } from "node:process";
import { setTimeout as pause } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import {
  describeBrowserPageException,
  resolveProjectBrowserLab,
  requireBrowserTrust,
} from "./test-project-browser-oidc.mjs";
import { resolveLabIdentityTarget } from "./oidc-lab-identity.mjs";
import { freshStorageHash } from "./prisma8-fresh-install.mjs";
import {
  readBusinessStudioSnapshotInPage,
  requireBusinessStudioSnapshot,
  requireBusinessStudioStart,
} from "./docker-business-studio-save.mjs";

const ROOT_ENV = fileURLToPath(new URL("../.env", import.meta.url));
const SERVER_PACKAGE = fileURLToPath(new URL("../apps/server/package.json", import.meta.url));
const LOOPBACK = "127.0.0.1";
const PROJECT_PREFIX = "b34-oidc-cas-";
const PRINCIPAL_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/;
const PROJECT_PATTERN =
  /^b34-oidc-cas-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const SAFE_ERRORS = new Set([
  "Docker 双主体专项只支持只读或显式确认的本机 CAS 验收",
  "Docker 双主体专项必须保持可信 TLS 和非生产宿主环境",
  "配置的 Node.js 本机根证书无法读取",
  "请预先设置 NODE_EXTRA_CA_CERTS 或 NODE_USE_SYSTEM_CA=1，保持 TLS 校验",
  "Docker 双主体专项无法确认原四版专用工程",
  "Docker 双主体专项原工程快照不一致",
  "Docker 双主体专项另一主体的跨端会话不一致",
  "Docker 双主体专项第一主体的会话发生变化",
  "Docker 跨租户专项必须使用两个不同租户的已预绑定主体",
  "Docker 同租户 CAS 未执行：请使用与第一主体同租户的另一已预绑定用户，禁止覆盖已有绑定",
  "Docker 双主体专项未获得真实工程读取拒绝",
  "Docker 双主体专项未获得真实工程追加拒绝",
  "Docker 双主体专项数据库身份或标记不一致",
  "Docker 双主体专项首版历史发生变化",
  "双身份专项只支持只读预检或显式确认的本机 CAS 验收",
  "双身份专项仅允许可信本机 OIDC Lab",
  "未找到本机 Chrome/Edge 浏览器",
  "本机可信 HTTPS Web 服务未就绪",
  "隔离浏览器调试端口未就绪",
  "隔离浏览器调试标签页创建失败",
  "隔离浏览器调试连接失败",
  "隔离浏览器页面执行失败",
  "登录超时，请检查第二个 Keycloak 测试主体是否已预绑定",
  "两次登录所属租户不一致，请核对第二位测试用户的本机身份预绑定",
  "两次登录映射到同一本地主体，第二个浏览器须使用另一位已预绑定的测试用户",
  "真实身份响应格式不正确",
  "双会话专项缺少有效 CSRF Cookie",
  "专用工程创建失败，禁止修改其他工程",
  "专用工程读取或首版契约不正确",
  "专用工程 ACL 准备失败，请检查隔离 Lab 身份绑定",
  "双会话 HTTP CAS 结果不是一次 201 与一次 409",
  "双会话 HTTP CAS 事务历史或审计不一致",
  "真实迟到 201 专项请求状态不符合预期",
  "真实迟到 201 专项版本或审计不一致",
]);

export function parseDualOidcMode(args) {
  if (args.length === 0) return { write: false };
  if (
    args.length === 3 &&
    args[0] === "--run-late-response" &&
    args[1] === "--confirm-lab" &&
    args[2] === "adui_scada"
  ) {
    return { write: true, lateResponse: true };
  }
  if (
    args.length === 3 &&
    args[0] === "--run-cas" &&
    args[1] === "--confirm-lab" &&
    args[2] === "adui_scada"
  ) {
    return { write: true };
  }
  throw new Error("双身份专项只支持只读预检或显式确认的本机 CAS 验收");
}

/** Docker 宿主模式禁止旧 Lab 迟到写入入口，不从开发端口推导目标。 */
export function parseDockerDualOidcMode(args, env) {
  if (env.NODE_ENV === "production" || env.NODE_TLS_REJECT_UNAUTHORIZED === "0") {
    throw new Error("Docker 双主体专项必须保持可信 TLS 和非生产宿主环境");
  }
  if (args.length === 0) return { write: false };
  if (args.length === 1 && args[0] === "--verify-cross-tenant") {
    return { write: false, crossTenant: true };
  }
  if (
    args.length === 3 &&
    args[0] === "--run-cas" &&
    args[1] === "--confirm-lab" &&
    args[2] === "adui_scada"
  ) {
    return { write: true };
  }
  throw new Error("Docker 双主体专项只支持只读或显式确认的本机 CAS 验收");
}

/** 只读取当前登录主体的完整首页，拒绝歧义，不选择其他业务工程。 */
export async function findDockerStudioProjectInPage(origin, runtime = globalThis) {
  const reason = "Docker 双主体专项无法确认原四版专用工程";
  if (runtime.location.origin !== origin) throw new Error(reason);
  const response = await runtime.fetch("/api/v1/projects?limit=10", {
    method: "GET",
    credentials: "same-origin",
    cache: "no-store",
    redirect: "error",
  });
  if (response.status !== 200) throw new Error(reason);
  const projects = await response.json();
  if (!Array.isArray(projects) || projects.length >= 10) throw new Error(reason);
  const candidates = projects.filter(
    (project) =>
      project?.headRevision === 4 &&
      /^b34-oidc-cas-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(
        project?.projectId ?? "",
      ),
  );
  if (candidates.length !== 1) throw new Error(reason);
  return candidates[0].projectId;
}

/** 工程 ACL 不存在时，正式 API 按领域错误契约返回 404；不把 401 或网络错误当成拒绝通过。 */
export async function requireDockerProjectReadDeniedInPage(
  origin,
  projectId,
  revision,
  runtime = globalThis,
) {
  const reason = "Docker 双主体专项未获得真实工程读取拒绝";
  if (
    runtime.location.origin !== origin ||
    !/^b34-oidc-cas-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(
      projectId,
    ) ||
    ![1, 4].includes(revision)
  ) {
    throw new Error(reason);
  }
  const base = "/api/v1/projects/" + encodeURIComponent(projectId);
  for (const path of [base, base + "/versions?limit=10", base + "/versions/" + revision]) {
    const response = await runtime.fetch(path, {
      method: "GET",
      credentials: "same-origin",
      cache: "no-store",
      redirect: "error",
    });
    if (response.status !== 404) throw new Error(reason);
  }
  return true;
}

/** 复用身份绑定工具的实际管理目标，在授权事务中重新核验集群、角色及原生契约。 */
export async function requireDockerCasDatabase(client, systemIdentifier) {
  const reason = "Docker 双主体专项数据库身份或标记不一致";
  if (!/^[1-9][0-9]{0,19}$/u.test(systemIdentifier ?? "")) throw new Error(reason);
  const result = await client.query(
    "SELECT 1 FROM prisma_contract.marker WHERE space = 'app' AND core_hash::text = $1 " +
      "AND current_database() = 'adui_scada' AND current_user = 'adui_scada' " +
      "AND session_user = 'adui_scada' AND current_setting('server_version_num')::integer BETWEEN 190000 AND 199999 " +
      "AND NOT pg_is_in_recovery() " +
      "AND (SELECT system_identifier::text FROM pg_catalog.pg_control_system()) = $2",
    [freshStorageHash, systemIdentifier],
  );
  if (result.rows.length !== 1) throw new Error(reason);
}

export async function findDockerStudioProject(browser, origin) {
  try {
    return await browser.evaluate(findDockerStudioProjectInPage, origin);
  } catch {
    throw new Error("Docker 双主体专项无法确认原四版专用工程");
  }
}

async function requireDockerProjectReadDenied(browser, origin, projectId, revision) {
  const reason = "Docker 双主体专项未获得真实工程读取拒绝";
  try {
    const denied = await browser.evaluate(
      requireDockerProjectReadDeniedInPage,
      origin,
      projectId,
      revision,
    );
    assert.equal(denied, true, new Error(reason));
  } catch {
    throw new Error(reason);
  }
}

/** 核对旧专用工程的四版快照；本轮始终不修改其 ACL 或内容。 */
export async function readDockerStudioHistory(browser, origin, projectId) {
  try {
    const snapshots = [];
    for (const revision of [1, 2, 3, 4]) {
      const snapshot = await browser.evaluate(
        readBusinessStudioSnapshotInPage,
        origin,
        projectId,
        revision,
      );
      snapshots.push(requireBusinessStudioSnapshot(snapshot, projectId, revision));
    }
    requireBusinessStudioStart(snapshots[0], snapshots[1], projectId);
    const third = snapshots[2].document;
    const fourth = snapshots[3].document;
    const nodes = fourth.pages[0]?.nodes;
    const previous = third.pages[0]?.nodes;
    if (
      fourth.pages.length !== 1 ||
      third.pages.length !== 1 ||
      fourth.tags.length !== 0 ||
      third.tags.length !== 0 ||
      nodes?.length !== 2 ||
      previous?.length !== 1 ||
      previous[0]?.type !== "tank" ||
      nodes[0]?.type !== "tank" ||
      nodes[1]?.type !== "pump"
    ) {
      throw new Error("Docker 双主体专项原工程快照不一致");
    }
    return snapshots.map((snapshot) => snapshot.contentHash);
  } catch {
    throw new Error("Docker 双主体专项原工程快照不一致");
  }
}

function validPrincipal(item) {
  return (
    item &&
    typeof item.tenantId === "string" &&
    PRINCIPAL_PATTERN.test(item.tenantId) &&
    typeof item.subjectId === "string" &&
    PRINCIPAL_PATTERN.test(item.subjectId)
  );
}

export function requireDifferentSubjects(first, second) {
  if (!validPrincipal(first) || !validPrincipal(second)) {
    throw new Error("真实身份响应格式不正确");
  }
  if (first.tenantId !== second.tenantId) {
    throw new Error("两次登录所属租户不一致，请核对第二位测试用户的本机身份预绑定");
  }
  if (first.subjectId === second.subjectId) {
    throw new Error("两次登录映射到同一本地主体，第二个浏览器须使用另一位已预绑定的测试用户");
  }
}

/** 先确认第二主体跨端一致；不同租户仅允许只读拒绝验证，绝不进入 CAS 写入。 */
export function resolveDockerDualIdentity(first, secondLogin, second, mode) {
  if (!validPrincipal(first) || !validPrincipal(secondLogin) || !validPrincipal(second)) {
    throw new Error("真实身份响应格式不正确");
  }
  assert.deepEqual(
    second,
    secondLogin,
    new Error("Docker 双主体专项另一主体的跨端会话不一致"),
  );
  if (first.tenantId !== second.tenantId) {
    return { write: false, crossTenant: true };
  }
  requireDifferentSubjects(first, second);
  if (mode.crossTenant) {
    throw new Error("Docker 跨租户专项必须使用两个不同租户的已预绑定主体");
  }
  return { write: mode.write, crossTenant: false };
}

export function requireCasResult(results) {
  if (
    !Array.isArray(results) ||
    results.length !== 2 ||
    results
      .map((result) => result?.status)
      .sort((left, right) => left - right)
      .join(",") !== "201,409"
  ) {
    throw new Error("双会话 HTTP CAS 结果不是一次 201 与一次 409");
  }
  const winnerIndex = results.findIndex((result) => result.status === 201);
  if (
    winnerIndex < 0 ||
    results[winnerIndex].revision !== 2 ||
    !/^[0-9a-f]{64}$/.test(results[winnerIndex].contentHash ?? "")
  ) {
    throw new Error("双会话 HTTP CAS 事务历史或审计不一致");
  }
  return { winnerIndex, contentHash: results[winnerIndex].contentHash };
}

export function describeDualOidcFailure(error) {
  if (error instanceof Error && SAFE_ERRORS.has(error.message)) return error.message;
  if (error?.pageDiagnostic) {
    return "隔离浏览器页面执行失败（已脱敏）";
  }
  return "双身份 OIDC Lab 专项未通过，内部错误详情已脱敏";
}

/** 每次页面执行均为自包含函数；不引用 Node 模块作用域。 */
export async function identityInPage(expectedOrigin, runtime = globalThis) {
  if (runtime.location.origin !== expectedOrigin) return null;
  try {
    const response = await runtime.fetch("/api/v1/auth/me", {
      method: "GET",
      credentials: "same-origin",
      cache: "no-store",
      redirect: "error",
    });
    if (response.status !== 200) return null;
    const value = await response.json();
    return value.authenticated === true ? value.principal : null;
  } catch {
    return null;
  }
}

export async function createCasProjectInPage(origin, projectId, runtime = globalThis) {
  if (runtime.location.origin !== origin) throw new Error("专用工程创建失败，禁止修改其他工程");
  if (
    !/^b34-oidc-cas-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(projectId)
  ) {
    throw new Error("专用工程创建失败，禁止修改其他工程");
  }
  const matches = runtime.document.cookie
    .split(";")
    .map((part) => part.trim())
    .filter((part) => part.startsWith("__Host-adui-scada-csrf="));
  const csrf = matches.length === 1 ? matches[0].slice("__Host-adui-scada-csrf=".length) : "";
  if (!/^scada_csrf_[A-Za-z0-9_-]{43}$/.test(csrf)) {
    throw new Error("双会话专项缺少有效 CSRF Cookie");
  }
  const document = {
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
  const response = await runtime.fetch("/api/v1/projects", {
    method: "POST",
    credentials: "same-origin",
    mode: "same-origin",
    redirect: "error",
    cache: "no-store",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      "X-SCADA-CSRF": csrf,
    },
    body: JSON.stringify({ document }),
  });
  if (response.status !== 201) throw new Error("专用工程创建失败，禁止修改其他工程");
  const result = await response.json();
  if (result.projectId !== projectId || result.headRevision !== 1) {
    throw new Error("专用工程创建失败，禁止修改其他工程");
  }
  return true;
}

export async function readCasProjectInPage(origin, projectId, revision, runtime = globalThis) {
  if (runtime.location.origin !== origin) {
    throw new Error("专用工程读取或首版契约不正确");
  }
  const response = await runtime.fetch(
    "/api/v1/projects/" + encodeURIComponent(projectId) + "/versions/" + revision,
    { method: "GET", credentials: "same-origin", cache: "no-store", redirect: "error" },
  );
  if (response.status !== 200) throw new Error("专用工程读取或首版契约不正确");
  const snapshot = await response.json();
  if (
    snapshot.projectId !== projectId ||
    snapshot.revision !== revision ||
    snapshot.document?.projectId !== projectId ||
    snapshot.document?.schemaVersion !== "0.3.0" ||
    snapshot.document?.pages?.length !== 1 ||
    snapshot.document.pages[0]?.name !== "双主体 CAS 验收" ||
    snapshot.document.pages[0]?.nodes?.length !== 0 ||
    snapshot.document?.tags?.length !== 0 ||
    !/^[0-9a-f]{64}$/.test(snapshot.contentHash ?? "")
  ) {
    throw new Error("专用工程读取或首版契约不正确");
  }
  return { revision: snapshot.revision, contentHash: snapshot.contentHash };
}

export async function appendCasVersionInPage(
  origin,
  projectId,
  expectedRevision = 1,
  runtime = globalThis,
) {
  if (
    runtime.location.origin !== origin ||
    !/^b34-oidc-cas-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(
      projectId,
    ) ||
    ![1, 2].includes(expectedRevision)
  ) {
    throw new Error("双会话 HTTP CAS 事务历史或审计不一致");
  }
  const matches = runtime.document.cookie
    .split(";")
    .map((part) => part.trim())
    .filter((part) => part.startsWith("__Host-adui-scada-csrf="));
  const csrf = matches.length === 1 ? matches[0].slice("__Host-adui-scada-csrf=".length) : "";
  if (!/^scada_csrf_[A-Za-z0-9_-]{43}$/.test(csrf)) {
    throw new Error("双会话专项缺少有效 CSRF Cookie");
  }
  const response = await runtime.fetch(
    "/api/v1/projects/" + encodeURIComponent(projectId) + "/versions",
    {
      method: "POST",
      credentials: "same-origin",
      mode: "same-origin",
      redirect: "error",
      cache: "no-store",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        "X-SCADA-CSRF": csrf,
      },
      body: JSON.stringify({
        expectedRevision,
        document: {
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
        },
      }),
    },
  );
  if (response.status === 409) return { status: 409 };
  if (response.status !== 201) return { status: response.status };
  const saved = await response.json();
  return { status: 201, revision: saved.revision, contentHash: saved.contentHash };
}

/** 首个浏览器真实发出一次 POST，收到可信 201 后暂不向测试消费端交付原响应。 */
export function armHeldCasResponseInPage(origin, projectId, runtime = globalThis) {
  if (
    runtime.location.origin !== origin ||
    !/^b34-oidc-cas-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(
      projectId,
    ) ||
    runtime.__aduiScadaHeldCas !== undefined
  ) {
    throw new Error("真实迟到 201 专项请求状态不符合预期");
  }
  const matches = runtime.document.cookie
    .split(";")
    .map((part) => part.trim())
    .filter((part) => part.startsWith("__Host-adui-scada-csrf="));
  const csrf = matches.length === 1 ? matches[0].slice("__Host-adui-scada-csrf=".length) : "";
  if (!/^scada_csrf_[A-Za-z0-9_-]{43}$/.test(csrf)) {
    throw new Error("双会话专项缺少有效 CSRF Cookie");
  }
  const state = { projectId, phase: "pending", response: null };
  runtime.__aduiScadaHeldCas = state;
  const document = {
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
  void runtime
    .fetch("/api/v1/projects/" + encodeURIComponent(projectId) + "/versions", {
      method: "POST",
      credentials: "same-origin",
      mode: "same-origin",
      redirect: "error",
      cache: "no-store",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        "X-SCADA-CSRF": csrf,
      },
      body: JSON.stringify({ expectedRevision: 1, document }),
    })
    .then(async (response) => {
      if (response.status !== 201) {
        state.phase = "failed";
        return;
      }
      // 验证克隆体已完整返回；原始 Response 留待后续显式交付。
      const value = await response.clone().json();
      if (value.revision !== 2 || !/^[0-9a-f]{64}$/.test(value.contentHash ?? "")) {
        state.phase = "failed";
        return;
      }
      state.response = response;
      state.phase = "received";
    })
    .catch(() => {
      state.phase = "failed";
    });
  return true;
}

/** 返回固定状态，不把 HTTP 正文、Cookie 或测试主体带回 Node 日志。 */
export function heldCasResponsePhaseInPage(origin, projectId, runtime = globalThis) {
  if (runtime.location.origin !== origin) {
    throw new Error("真实迟到 201 专项请求状态不符合预期");
  }
  const state = runtime.__aduiScadaHeldCas;
  if (!state || state.projectId !== projectId) return "missing";
  return state.phase;
}

export async function releaseHeldCasResponseInPage(origin, projectId, runtime = globalThis) {
  const state = runtime.__aduiScadaHeldCas;
  if (
    runtime.location.origin !== origin ||
    state?.projectId !== projectId ||
    state.phase !== "received" ||
    !state.response
  ) {
    throw new Error("真实迟到 201 专项请求状态不符合预期");
  }
  delete runtime.__aduiScadaHeldCas;
  try {
    const saved = await state.response.json();
    if (saved.revision !== 2 || !/^[0-9a-f]{64}$/.test(saved.contentHash ?? "")) {
      throw new Error("真实迟到 201 专项请求状态不符合预期");
    }
    return { status: 201, revision: saved.revision, contentHash: saved.contentHash };
  } catch {
    throw new Error("真实迟到 201 专项请求状态不符合预期");
  }
}

export async function verifyLateCasAudit(client, projectId, first, second, firstHash, secondHash) {
  if (
    !PROJECT_PATTERN.test(projectId) ||
    !/^[0-9a-f]{64}$/.test(firstHash) ||
    !/^[0-9a-f]{64}$/.test(secondHash)
  ) {
    throw new Error("真实迟到 201 专项版本或审计不一致");
  }
  const versions = await client.query(
    "SELECT revision, created_by, content_hash FROM public.scada_project_versions " +
      "WHERE tenant_id = $1 AND project_id = $2 ORDER BY revision",
    [first.tenantId, projectId],
  );
  const audits = await client.query(
    "SELECT revision, actor_id FROM public.scada_project_audit " +
      "WHERE tenant_id = $1 AND project_id = $2 ORDER BY revision",
    [first.tenantId, projectId],
  );
  const head = await client.query(
    "SELECT head_revision FROM public.scada_projects WHERE tenant_id = $1 AND project_id = $2",
    [first.tenantId, projectId],
  );
  if (
    versions.rows.length !== 3 ||
    audits.rows.length !== 3 ||
    head.rows.length !== 1 ||
    String(head.rows[0].head_revision) !== "3" ||
    [1, 2, 3].some(
      (revision, index) =>
        String(versions.rows[index].revision) !== String(revision) ||
        String(audits.rows[index].revision) !== String(revision),
    ) ||
    versions.rows[0].created_by !== first.subjectId ||
    versions.rows[1].created_by !== first.subjectId ||
    versions.rows[2].created_by !== second.subjectId ||
    versions.rows[1].content_hash !== firstHash ||
    versions.rows[2].content_hash !== secondHash ||
    audits.rows[0].actor_id !== first.subjectId ||
    audits.rows[1].actor_id !== first.subjectId ||
    audits.rows[2].actor_id !== second.subjectId
  ) {
    throw new Error("真实迟到 201 专项版本或审计不一致");
  }
}

class BrowserSession {
  constructor(child, folder, socket) {
    this.child = child;
    this.folder = folder;
    this.socket = socket;
    this.counter = 0;
    this.pending = new Map();
    socket.addEventListener("message", ({ data }) => {
      const payload = JSON.parse(String(data));
      const task = this.pending.get(payload.id);
      if (!task) return;
      clearTimeout(task.timer);
      this.pending.delete(payload.id);
      if (payload.error) task.reject(new Error("隔离浏览器调试连接失败"));
      else task.resolve(payload.result);
    });
  }

  send(method, params = {}) {
    const id = ++this.counter;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => {
          this.pending.delete(id);
          reject(new Error("隔离浏览器调试连接失败"));
        },
        method === "Runtime.evaluate" ? 45000 : 15000,
      );
      this.pending.set(id, { resolve, reject, timer });
      this.socket.send(JSON.stringify({ id, method, params }));
    });
  }

  async evaluate(action, ...args) {
    const expression =
      "(" + action.toString() + ")(" + args.map((value) => JSON.stringify(value)).join(",") + ")";
    const response = await this.send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (response.exceptionDetails) {
      const error = new Error("隔离浏览器页面执行失败");
      error.pageDiagnostic = describeBrowserPageException(response.exceptionDetails);
      throw error;
    }
    return response.result.value;
  }

  async close() {
    this.socket.close();
    this.child.kill();
    await pause(350);
    try {
      rmSync(this.folder, { recursive: true, force: true, maxRetries: 3, retryDelay: 150 });
    } catch {
      // 浏览器仍持有临时 Profile 文件时，不输出含会话路径的诊断。
    }
  }
}

export function executablePath() {
  const root = process.env.PROGRAMFILES || "C:\\Program Files";
  const x86 = process.env["PROGRAMFILES(X86)"] || "C:\\Program Files (x86)";
  return [
    process.env.SCADA_BROWSER_PATH,
    join(root, "Google", "Chrome", "Application", "chrome.exe"),
    join(root, "Microsoft", "Edge", "Application", "msedge.exe"),
    join(x86, "Google", "Chrome", "Application", "chrome.exe"),
    join(x86, "Microsoft", "Edge", "Application", "msedge.exe"),
  ].find((path) => path && existsSync(path));
}

export async function startBrowser(executable) {
  const folder = mkdtempSync(join(tmpdir(), "adui-scada-oidc-dual-"));
  const child = spawn(
    executable,
    [
      "--no-first-run",
      "--no-default-browser-check",
      "--no-proxy-server",
      "--remote-debugging-port=0",
      "--user-data-dir=" + folder,
      "about:blank",
    ],
    { stdio: "ignore" },
  );
  try {
    const file = join(folder, "DevToolsActivePort");
    let port = 0;
    for (let attempt = 0; attempt < 150; attempt += 1) {
      if (existsSync(file)) {
        port = Number(readFileSync(file, "utf8").split("\n")[0]);
        break;
      }
      if (child.exitCode !== null) break;
      await pause(100);
    }
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      throw new Error("隔离浏览器调试端口未就绪");
    }
    const response = await fetch("http://" + LOOPBACK + ":" + port + "/json/new?about:blank", {
      method: "PUT",
    });
    if (!response.ok) throw new Error("隔离浏览器调试标签页创建失败");
    const tab = await response.json();
    const url = new URL(tab.webSocketDebuggerUrl);
    if (!["localhost", LOOPBACK].includes(url.hostname)) {
      throw new Error("隔离浏览器调试连接失败");
    }
    const socket = new WebSocket(tab.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      socket.addEventListener("open", resolve, { once: true });
      socket.addEventListener("error", reject, { once: true });
    });
    const session = new BrowserSession(child, folder, socket);
    await session.send("Page.enable");
    await session.send("Runtime.enable");
    return session;
  } catch {
    child.kill();
    await pause(200);
    try {
      rmSync(folder, { recursive: true, force: true, maxRetries: 3, retryDelay: 150 });
    } catch {
      // 释放失败不输出临时目录路径。
    }
    throw new Error("隔离浏览器调试连接失败");
  }
}

export async function waitForLogin(session, origin, label) {
  await session.send("Page.navigate", {
    url: origin + "/api/v1/auth/oidc/start",
  });
  process.stdout.write(
    "请在" + label + "的独立隔离浏览器中手动登录已预绑定的 Keycloak 测试用户；不要输入终端密码。\n",
  );
  for (let attempt = 0; attempt < 900; attempt += 1) {
    try {
      const principal = await session.evaluate(identityInPage, origin);
      if (principal) return principal;
    } catch {
      // OIDC 导航过程中页面执行上下文会发生切换。
    }
    await pause(200);
  }
  throw new Error("登录超时，请检查第二个 Keycloak 测试主体是否已预绑定");
}

/** 仅给本次新建的空白专用工程增加第二主体三项 ACL，绝不关联现有工程。 */
export async function grantSecondSubject(client, projectId, first, second, systemIdentifier) {
  requireDifferentSubjects(first, second);
  if (!PROJECT_PATTERN.test(projectId)) {
    throw new Error("专用工程 ACL 准备失败，请检查隔离 Lab 身份绑定");
  }
  await client.query("BEGIN ISOLATION LEVEL SERIALIZABLE");
  try {
    if (systemIdentifier !== undefined) await requireDockerCasDatabase(client, systemIdentifier);
    const project = await client.query(
      "SELECT head_revision FROM public.scada_projects " +
        "WHERE tenant_id = $1 AND project_id = $2 FOR UPDATE",
      [first.tenantId, projectId],
    );
    const version = await client.query(
      "SELECT created_by FROM public.scada_project_versions " +
        "WHERE tenant_id = $1 AND project_id = $2 AND revision = 1",
      [first.tenantId, projectId],
    );
    const identities = await client.query(
      "SELECT subject_id FROM public.scada_identities " +
        "WHERE tenant_id = $1 AND subject_id IN ($2, $3) AND status = 'active'",
      [first.tenantId, first.subjectId, second.subjectId],
    );
    const grants = await client.query(
      "SELECT subject_id, permission FROM public.scada_project_grants " +
        "WHERE tenant_id = $1 AND project_id = $2",
      [first.tenantId, projectId],
    );
    if (
      project.rows.length !== 1 ||
      String(project.rows[0].head_revision) !== "1" ||
      version.rows.length !== 1 ||
      version.rows[0].created_by !== first.subjectId ||
      identities.rows.length !== 2 ||
      grants.rows.length !== 3 ||
      grants.rows.some((grant) => grant.subject_id !== first.subjectId) ||
      !["project:read", "version:read", "version:append"].every((permission) =>
        grants.rows.some((grant) => grant.permission === permission),
      )
    ) {
      throw new Error("专用工程 ACL 准备失败，请检查隔离 Lab 身份绑定");
    }
    await client.query(
      "INSERT INTO public.scada_project_grants (tenant_id, project_id, subject_id, permission) " +
        "VALUES ($1, $2, $3, 'project:read'), " +
        "($1, $2, $3, 'version:read'), ($1, $2, $3, 'version:append')",
      [first.tenantId, projectId, second.subjectId],
    );
    if (systemIdentifier !== undefined) await requireDockerCasDatabase(client, systemIdentifier);
    await client.query("COMMIT");
  } catch {
    await client.query("ROLLBACK");
    throw new Error("专用工程 ACL 准备失败，请检查隔离 Lab 身份绑定");
  }
}

export async function verifyCasAudit(client, projectId, first, second, winnerIndex, hash) {
  const versions = await client.query(
    "SELECT revision, created_by, content_hash FROM public.scada_project_versions " +
      "WHERE tenant_id = $1 AND project_id = $2 ORDER BY revision",
    [first.tenantId, projectId],
  );
  const audits = await client.query(
    "SELECT revision, actor_id FROM public.scada_project_audit " +
      "WHERE tenant_id = $1 AND project_id = $2 ORDER BY revision",
    [first.tenantId, projectId],
  );
  const head = await client.query(
    "SELECT head_revision FROM public.scada_projects WHERE tenant_id = $1 AND project_id = $2",
    [first.tenantId, projectId],
  );
  const winner = winnerIndex === 0 ? first.subjectId : second.subjectId;
  if (
    versions.rows.length !== 2 ||
    audits.rows.length !== 2 ||
    head.rows.length !== 1 ||
    String(head.rows[0].head_revision) !== "2" ||
    String(versions.rows[0].revision) !== "1" ||
    String(versions.rows[1].revision) !== "2" ||
    versions.rows[0].created_by !== first.subjectId ||
    versions.rows[1].created_by !== winner ||
    versions.rows[1].content_hash !== hash ||
    String(audits.rows[0].revision) !== "1" ||
    String(audits.rows[1].revision) !== "2" ||
    audits.rows[0].actor_id !== first.subjectId ||
    audits.rows[1].actor_id !== winner
  ) {
    throw new Error("双会话 HTTP CAS 事务历史或审计不一致");
  }
}

/** 双人手工登录永远由维护者完成，不把任何密码、Cookie、主体 ID 发回日志。 */
async function run() {
  if (!existsSync(ROOT_ENV)) throw new Error("双身份专项仅允许可信本机 OIDC Lab");
  const parameters = process.argv.slice(2);
  const dockerBusiness = parameters[0] === "--docker-business";
  let mode;
  let origins;
  let target;
  let readDockerTarget;
  if (dockerBusiness) {
    mode = parseDockerDualOidcMode(parameters.slice(1), process.env);
    requireBrowserTrust(process.env);
    const { readDockerBusinessHost, readDockerBusinessIdentityTarget } =
      await import("./docker-stack.mjs");
    const envText = readFileSync(ROOT_ENV, "utf8");
    origins = readDockerBusinessHost(envText).origins;
    readDockerTarget = () => readDockerBusinessIdentityTarget(envText);
  } else {
    loadEnvFile(ROOT_ENV);
    mode = parseDualOidcMode(parameters);
    origins = resolveProjectBrowserLab(process.env);
    target = resolveLabIdentityTarget(process.env);
  }
  const executable = executablePath();
  if (!executable) throw new Error("未找到本机 Chrome/Edge 浏览器");
  for (const origin of origins) {
    const response = await fetch(origin + "/", { redirect: "error" });
    if (!response.ok || response.url !== origin + "/") {
      throw new Error("本机可信 HTTPS Web 服务未就绪");
    }
  }

  const browsers = [];
  let client;
  try {
    const firstBrowser = await startBrowser(executable);
    browsers.push(firstBrowser);
    const first = await waitForLogin(firstBrowser, origins[0], "第一位主体");
    const secondBrowser = await startBrowser(executable);
    browsers.push(secondBrowser);
    process.stdout.write(
      mode.crossTenant
        ? "第二个隔离浏览器必须登录预绑定到不同本机租户的 Keycloak 测试用户。\n"
        : "第二个隔离浏览器必须登录另一位 Keycloak 测试用户，且已预绑定到与第一位相同的本机租户。\n",
    );
    const secondLogin = await waitForLogin(secondBrowser, origins[0], "第二位主体");
    await secondBrowser.send("Page.navigate", { url: origins[1] + "/" });
    let second = null;
    for (let attempt = 0; attempt < 75; attempt += 1) {
      try {
        second = await secondBrowser.evaluate(identityInPage, origins[1]);
        if (second) break;
      } catch {
        // 导航到 Vue Origin 时 JS 上下文可能暂时不可用。
      }
      await pause(200);
    }
    let identityMode = mode;
    if (dockerBusiness) {
      identityMode = resolveDockerDualIdentity(first, secondLogin, second, mode);
    } else {
      requireDifferentSubjects(first, second);
    }
    process.stdout.write(
      identityMode.crossTenant
        ? "两个隔离浏览器已建立跨租户真实 BFF 会话；仅核验读取隔离，不允许 CAS 写入。\n"
        : "两个独立 Keycloak 浏览器均已建立真实 BFF 会话，主体不同且租户一致。\n",
    );
    let originalProject;
    let originalHashes;
    if (dockerBusiness) {
      assert.deepEqual(
        await firstBrowser.evaluate(identityInPage, origins[0]),
        first,
        new Error("Docker 双主体专项第一主体的会话发生变化"),
      );
      process.stdout.write("正在只读核验原四版专用工程与第二主体授权隔离。\n");
      originalProject = await findDockerStudioProject(firstBrowser, origins[0]);
      originalHashes = await readDockerStudioHistory(firstBrowser, origins[0], originalProject);
      await requireDockerProjectReadDenied(secondBrowser, origins[1], originalProject, 4);
      assert.deepEqual(
        await secondBrowser.evaluate(identityInPage, origins[1]),
        second,
        new Error("Docker 双主体专项另一主体的跨端会话不一致"),
      );
      process.stdout.write("原四版工程摘要通过；第二位已登录主体的三条真实读取请求均返回 404。\n");
      if (identityMode.crossTenant) {
        assert.deepEqual(
          await readDockerStudioHistory(firstBrowser, origins[0], originalProject),
          originalHashes,
          new Error("Docker 双主体专项原工程快照不一致"),
        );
        assert.equal(
          await findDockerStudioProject(firstBrowser, origins[0]),
          originalProject,
          new Error("Docker 双主体专项原工程快照不一致"),
        );
        assert.deepEqual(
          await firstBrowser.evaluate(identityInPage, origins[0]),
          first,
          new Error("Docker 双主体专项第一主体的会话发生变化"),
        );
        assert.deepEqual(
          await secondBrowser.evaluate(identityInPage, origins[1]),
          second,
          new Error("Docker 双主体专项另一主体的跨端会话不一致"),
        );
        process.stdout.write(
          "真实跨租户读取隔离专项通过：三条 GET 均返回 404，原四版工程历史保持不变；未创建工程或修改 ACL。\n",
        );
        if (!mode.crossTenant) {
          throw new Error(
            "Docker 同租户 CAS 未执行：请使用与第一主体同租户的另一已预绑定用户，禁止覆盖已有绑定",
          );
        }
        return;
      }
    }
    if (!identityMode.write) {
      process.stdout.write("双主体 OIDC 只读预检通过；没有创建工程或修改授权。\n");
      return;
    }

    if (dockerBusiness) {
      process.stdout.write("正在核验本机独立业务数据库目标。\n");
      target = readDockerTarget();
    }
    const serverRequire = createRequire(SERVER_PACKAGE);
    const { Client } = serverRequire("pg");
    client = new Client({
      connectionString: target.connectionString,
      connectionTimeoutMillis: 5000,
      query_timeout: 10000,
    });
    await client.connect();
    if (dockerBusiness) {
      await requireDockerCasDatabase(client, target.expectedSystemIdentifier);
    }

    const projectId = PROJECT_PREFIX + randomUUID();
    assert.match(projectId, PROJECT_PATTERN, "专用工程 ID 不符合受控随机命名要求");
    await firstBrowser.evaluate(createCasProjectInPage, origins[0], projectId);
    process.stdout.write("已在本机 Lab 创建独立双主体 CAS 专用工程：" + projectId + "\n");
    if (dockerBusiness) {
      process.stdout.write("正在验证新专用工程授权前的读取和追加拒绝。\n");
      await requireDockerProjectReadDenied(secondBrowser, origins[1], projectId, 1);
      const denied = await secondBrowser.evaluate(appendCasVersionInPage, origins[1], projectId);
      assert.deepEqual(
        await secondBrowser.evaluate(identityInPage, origins[1]),
        second,
        new Error("Docker 双主体专项另一主体的跨端会话不一致"),
      );
      assert.equal(
        denied.status,
        404,
        new Error("Docker 双主体专项未获得真实工程追加拒绝"),
      );
      process.stdout.write("新专用工程未授权时真实读取和追加均返回 404。\n");
    }
    await grantSecondSubject(
      client,
      projectId,
      first,
      second,
      dockerBusiness ? target.expectedSystemIdentifier : undefined,
    );
    const [firstRead, secondRead] = await Promise.all([
      firstBrowser.evaluate(readCasProjectInPage, origins[0], projectId, 1),
      secondBrowser.evaluate(readCasProjectInPage, origins[1], projectId, 1),
    ]);
    assert.deepEqual(firstRead, secondRead, "两会话读取的首版快照必须一致");
    if (mode.lateResponse) {
      process.stdout.write("真实迟到 201 专项：第一主体提交一次真实 POST，等待服务器响应到达。\n");
      assert.equal(
        await firstBrowser.evaluate(armHeldCasResponseInPage, origins[0], projectId),
        true,
        "首个真实工程保存请求必须成功发起",
      );
      let phase = "pending";
      for (let attempt = 0; attempt < 100; attempt += 1) {
        phase = await firstBrowser.evaluate(heldCasResponsePhaseInPage, origins[0], projectId);
        if (phase !== "pending") break;
        await pause(150);
      }
      if (phase !== "received") {
        throw new Error("真实迟到 201 专项请求状态不符合预期");
      }
      const secondRead = await secondBrowser.evaluate(
        readCasProjectInPage,
        origins[1],
        projectId,
        2,
      );
      process.stdout.write("已验证真实修订号 2 可读，旧 201 仍保留在第一浏览器。\n");
      const third = await secondBrowser.evaluate(appendCasVersionInPage, origins[1], projectId, 2);
      if (
        third.status !== 201 ||
        third.revision !== 3 ||
        !/^[0-9a-f]{64}$/.test(third.contentHash ?? "")
      ) {
        throw new Error("真实迟到 201 专项版本或审计不一致");
      }
      const old = await firstBrowser.evaluate(releaseHeldCasResponseInPage, origins[0], projectId);
      if (old.status !== 201 || old.revision !== 2 || old.contentHash !== secondRead.contentHash) {
        throw new Error("真实迟到 201 专项版本或审计不一致");
      }
      const rejected = await firstBrowser.evaluate(
        appendCasVersionInPage,
        origins[0],
        projectId,
        2,
      );
      if (rejected.status !== 409) {
        throw new Error("真实迟到 201 专项版本或审计不一致");
      }
      const [latestFirst, latestSecond] = await Promise.all([
        firstBrowser.evaluate(readCasProjectInPage, origins[0], projectId, 3),
        secondBrowser.evaluate(readCasProjectInPage, origins[1], projectId, 3),
      ]);
      assert.deepEqual(latestFirst, latestSecond, "双浏览器最终必须读取同一真实修订号 3");
      assert.equal(latestFirst.contentHash, third.contentHash, "最终修订摘要必须匹配");
      await verifyLateCasAudit(
        client,
        projectId,
        first,
        second,
        old.contentHash,
        third.contentHash,
      );
      process.stdout.write(
        "真实迟到 201 专项通过：版本 2 已提交、第二主体推进至 3、旧 CAS 返回 409，版本与审计一致。测试工程保留供复核。\n",
      );
      return;
    }
    process.stdout.write("两位主体均已通过真实工程读取和授权校验，开始同修订号竞争提交。\n");
    const results = await Promise.all([
      firstBrowser.evaluate(appendCasVersionInPage, origins[0], projectId),
      secondBrowser.evaluate(appendCasVersionInPage, origins[1], projectId),
    ]);
    const outcome = requireCasResult(results);
    if (dockerBusiness) {
      await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
      try {
        await requireDockerCasDatabase(client, target.expectedSystemIdentifier);
        await verifyCasAudit(
          client,
          projectId,
          first,
          second,
          outcome.winnerIndex,
          outcome.contentHash,
        );
        await requireDockerCasDatabase(client, target.expectedSystemIdentifier);
      } finally {
        await client.query("ROLLBACK");
      }
    } else {
      await verifyCasAudit(
        client,
        projectId,
        first,
        second,
        outcome.winnerIndex,
        outcome.contentHash,
      );
    }
    const [afterFirst, afterSecond] = await Promise.all([
      firstBrowser.evaluate(readCasProjectInPage, origins[0], projectId, 2),
      secondBrowser.evaluate(readCasProjectInPage, origins[1], projectId, 2),
    ]);
    assert.deepEqual(afterFirst, afterSecond, "两会话最终读取的版本必须一致");
    assert.equal(afterFirst.contentHash, outcome.contentHash, "最终摘要与提交结果不一致");
    if (dockerBusiness) {
      const latestFirst = await firstBrowser.evaluate(
        readCasProjectInPage,
        origins[0],
        projectId,
        1,
      );
      assert.deepEqual(
        latestFirst,
        firstRead,
        new Error("Docker 双主体专项首版历史发生变化"),
      );
      assert.deepEqual(
        await readDockerStudioHistory(firstBrowser, origins[0], originalProject),
        originalHashes,
        new Error("Docker 双主体专项原工程快照不一致"),
      );
      assert.equal(
        await findDockerStudioProject(firstBrowser, origins[0]),
        originalProject,
        new Error("Docker 双主体专项原工程快照不一致"),
      );
      await requireDockerProjectReadDenied(secondBrowser, origins[1], originalProject, 4);
      process.stdout.write("原四版工程历史及第二主体读取拒绝保持不变，未修改或发布原工程。\n");
    }
    process.stdout.write(
      "真实双 Keycloak 主体 HTTP CAS 专项通过：201＋409，最终修订号为 2，审计主体匹配。测试工程保留供复核。\n",
    );
  } finally {
    try {
      if (client) await client.end();
    } finally {
      for (const browser of browsers.reverse()) await browser.close();
    }
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  run().catch((error) => {
    process.stderr.write("错误：" + describeDualOidcFailure(error) + "\n");
    process.exitCode = 1;
  });
}
