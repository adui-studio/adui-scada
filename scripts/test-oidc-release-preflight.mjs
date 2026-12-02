import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { loadEnvFile } from "node:process";
import { setTimeout as pause } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import {
  executablePath,
  findDockerStudioProject,
  identityInPage,
  readDockerStudioHistory,
  startBrowser,
  waitForLogin,
} from "./test-oidc-dual-cas.mjs";
import { requireBrowserTrust, resolveProjectBrowserLab } from "./test-project-browser-oidc.mjs";

const ROOT_ENV = fileURLToPath(new URL("../.env", import.meta.url));
const SAFE_FAILURES = new Set([
  "真实发布预检专项只允许无参数只读模式",
  "真实发布预检专项只允许本机可信 OIDC Lab",
  "真实发布预检专项缺少本机 Chrome/Edge",
  "真实发布预检专项 HTTPS Web 服务不可用",
  "真实发布预检专项 React 会话未通过验证",
  "真实发布预检专项 Vue 会话未通过验证",
  "真实发布预检专项双框架摘要不一致",
]);

const DOCKER_READONLY_ERRORS = new Set([
  "Docker 发布专项仅允许无附加参数的只读验收",
  "Docker 发布专项必须保持可信 TLS 和非生产宿主环境",
  "配置的 Node.js 本机根证书无法读取",
  "请预先设置 NODE_EXTRA_CA_CERTS 或 NODE_USE_SYSTEM_CA=1，保持 TLS 校验",
  "本机 Docker 业务端口与固定数据库边界不一致",
  "Docker 双主体专项无法确认原四版专用工程",
  "Docker 双主体专项原工程快照不一致",
  "Docker 发布专项原四版工程历史发生变化",
]);

/** Docker 专项没有写入模式，不允许覆盖根配置或关闭 TLS 校验。 */
export function requireDockerReleaseReadonlyMode(args, env) {
  if (!Array.isArray(args) || args.length !== 1 || args[0] !== "--docker-business") {
    throw new Error("Docker 发布专项仅允许无附加参数的只读验收");
  }
  if (env.NODE_ENV === "production" || env.NODE_TLS_REJECT_UNAUTHORIZED === "0") {
    throw new Error("Docker 发布专项必须保持可信 TLS 和非生产宿主环境");
  }
  return true;
}

export function describeDockerReleaseReadonlyFailure(error) {
  return error instanceof Error && DOCKER_READONLY_ERRORS.has(error.message) ? error.message : null;
}

/** 复用已验证的 Docker 宿主解析，只取公开 HTTPS Origin，不读取管理连接。 */
export async function resolveReleaseReadonlyBrowser(args, envPath, requireLabMode) {
  if (args[0] === "--docker-business") {
    requireDockerReleaseReadonlyMode(args, process.env);
    requireBrowserTrust(process.env);
    const { readDockerBusinessHost } = await import("./docker-stack.mjs");
    return {
      dockerBusiness: true,
      origins: readDockerBusinessHost(readFileSync(envPath, "utf8")).origins,
    };
  }
  requireLabMode(args);
  loadEnvFile(envPath);
  return { dockerBusiness: false, origins: resolveProjectBrowserLab(process.env) };
}

/** 复用已通过真实双主体验收的唯一四版夹具识别及四份 SHA-256 验证。 */
export async function captureDockerReleaseFixture(browser, origin) {
  const projectId = await findDockerStudioProject(browser, origin);
  return { projectId, hashes: await readDockerStudioHistory(browser, origin, projectId) };
}

export function requireDockerReleaseFixtureUnchanged(before, after) {
  assert.deepEqual(after, before, new Error("Docker 发布专项原四版工程历史发生变化"));
}

/** 本专项没有任何写入模式，不允许后续参数扩大访问边界。 */
export function requireReadonlyReleasePreflightMode(args) {
  if (!Array.isArray(args) || args.length !== 0) {
    throw new Error("真实发布预检专项只允许无参数只读模式");
  }
  return true;
}

export function describeReleasePreflightFailure(error) {
  const dockerFailure = describeDockerReleaseReadonlyFailure(error);
  if (dockerFailure) return dockerFailure;
  if (error instanceof Error && SAFE_FAILURES.has(error.message)) return error.message;
  if (error?.pageDiagnostic === "页面脚本断言异常") {
    return "真实发布预检专项浏览器只读契约不符合预期";
  }
  return "真实发布预检专项未通过，内部诊断已脱敏";
}

/**
 * 由 CDP function.toString() 独立运行于真实 HTTPS 页面。
 * 只以浏览器现有 BFF Cookie 发 GET，绝不读取 Cookie、CSRF 或工程文档正文。
 * 不依赖 Node 模块作用域变量，返回给 Node 的仅是脱敏版本摘要。
 */
export async function readReleasePreflightInPage(
  expectedOrigin,
  runtime = globalThis,
  targetProjectId = null,
) {
  const page = runtime ?? globalThis;
  if (page.location.origin !== expectedOrigin) {
    throw new Error("发布预检请求不是当前可信 Origin");
  }

  const request = async (path) => {
    let response;
    try {
      response = await page.fetch(path, {
        method: "GET",
        mode: "same-origin",
        credentials: "same-origin",
        cache: "no-store",
        redirect: "error",
        referrerPolicy: "no-referrer",
        headers: { Accept: "application/json" },
      });
    } catch {
      throw new Error("发布预检只读 HTTP 请求失败");
    }
    if (response.redirected || (response.url && response.url !== expectedOrigin + path)) {
      throw new Error("发布预检只读 HTTP 发生非预期重定向");
    }
    return response;
  };

  const json = async (response) => {
    if (!/^application\/json(?:\s*;|$)/i.test(response.headers?.get("content-type") ?? "")) {
      throw new Error("发布预检接口没有返回 JSON");
    }
    try {
      return await response.json();
    } catch {
      throw new Error("发布预检接口返回无效 JSON");
    }
  };

  const list = await request("/api/v1/projects?limit=100");
  if (list.status !== 200) throw new Error("发布预检授权工程列表不可读取");
  const projects = await json(list);
  if (!Array.isArray(projects) || projects.length === 0 || projects.length > 100) {
    throw new Error("发布预检没有可检查的授权工程");
  }

  let candidates = projects;
  if (targetProjectId !== null) {
    if (
      typeof targetProjectId !== "string" ||
      !/^b34-oidc-cas-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(
        targetProjectId,
      )
    ) {
      throw new Error("发布预检专用工程标识不合法");
    }
    candidates = projects.filter((project) => project?.projectId === targetProjectId);
    if (candidates.length !== 1 || candidates[0].headRevision !== 4) {
      throw new Error("发布预检无法确认原四版专用工程");
    }
  }

  for (const project of candidates) {
    const projectId = project?.projectId;
    const revision = project?.headRevision;
    if (
      typeof projectId !== "string" ||
      !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/.test(projectId) ||
      !Number.isSafeInteger(revision) ||
      revision < 1
    ) {
      throw new Error("发布预检工程列表水位不合法");
    }

    const base = "/api/v1/projects/" + encodeURIComponent(projectId);
    const versionResponse = await request(base + "/versions?limit=1");
    if (versionResponse.status === 404) continue;
    if (versionResponse.status !== 200) {
      throw new Error("发布预检历史版本摘要不可读取");
    }
    const versions = await json(versionResponse);
    const version = Array.isArray(versions) && versions.length === 1 ? versions[0] : null;
    if (
      version?.projectId !== projectId ||
      version.revision !== revision ||
      typeof version.contentHash !== "string" ||
      !/^[a-f0-9]{64}$/.test(version.contentHash)
    ) {
      throw new Error("发布预检历史版本与当前水位不一致");
    }

    const preflight = await request(base + "/versions/" + revision + "/release-preflight");
    if (preflight.status !== 200) throw new Error("发布预检当前版本 HTTP 状态不正确");
    if (!preflight.headers?.get("cache-control")?.includes("no-store")) {
      throw new Error("发布预检结果未禁止 HTTP 缓存");
    }
    const report = await json(preflight);
    if (
      !report ||
      typeof report !== "object" ||
      Array.isArray(report) ||
      Object.keys(report).sort().join(",") !==
        "contentHash,headRevision,issues,passed,projectId,revision" ||
      report.projectId !== projectId ||
      report.revision !== revision ||
      report.headRevision !== revision ||
      report.contentHash !== version.contentHash ||
      typeof report.passed !== "boolean" ||
      !Array.isArray(report.issues) ||
      report.issues.length > 10000 ||
      (report.passed ? report.issues.length !== 0 : report.issues.length === 0) ||
      !report.issues.every(
        (issue) =>
          issue &&
          typeof issue === "object" &&
          !Array.isArray(issue) &&
          Object.keys(issue).sort().join(",") === "code,message,path,severity" &&
          typeof issue.code === "string" &&
          /^[A-Z_]+$/.test(issue.code) &&
          issue.severity === "error" &&
          typeof issue.path === "string" &&
          issue.path.length > 0 &&
          issue.path.length <= 512 &&
          typeof issue.message === "string" &&
          issue.message.length > 0 &&
          issue.message.length <= 512,
      )
    ) {
      throw new Error("发布预检报告与已保存版本不一致");
    }

    const invalid = await request(base + "/versions/0/release-preflight");
    if (invalid.status !== 400) throw new Error("发布预检非法修订号未受控拒绝");

    const staleRevision = revision === Number.MAX_SAFE_INTEGER ? revision - 1 : revision + 1;
    const stale = await request(base + "/versions/" + staleRevision + "/release-preflight");
    if (stale.status !== 409) throw new Error("发布预检过期水位未受控拒绝");

    const detail = await request(base);
    if (detail.status !== 200) throw new Error("发布预检后工程摘要不可读取");
    const current = await json(detail);
    if (current?.projectId !== projectId || current.headRevision !== revision) {
      throw new Error("发布预检前后工程水位发生变化");
    }

    return {
      projectId,
      revision,
      contentHash: version.contentHash,
      passed: report.passed,
      issueCount: report.issues.length,
    };
  }
  throw new Error("发布预检没有同时拥有版本读取权限的工程");
}

async function waitForIdentity(session, origin) {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    try {
      const identity = await session.evaluate(identityInPage, origin);
      if (identity) return identity;
    } catch {
      // 页面切换执行上下文时继续等待同源 BFF 确认。
    }
    await pause(150);
  }
  return null;
}

async function run() {
  if (!existsSync(ROOT_ENV)) {
    throw new Error("真实发布预检专项只允许本机可信 OIDC Lab");
  }
  const { dockerBusiness, origins } = await resolveReleaseReadonlyBrowser(
    process.argv.slice(2),
    ROOT_ENV,
    requireReadonlyReleasePreflightMode,
  );
  const executable = executablePath();
  if (!executable) throw new Error("真实发布预检专项缺少本机 Chrome/Edge");
  for (const origin of origins) {
    const response = await fetch(origin + "/", { redirect: "error" });
    if (response.status !== 200 || response.url !== origin + "/") {
      throw new Error("真实发布预检专项 HTTPS Web 服务不可用");
    }
  }

  const browser = await startBrowser(executable);
  try {
    const principal = await waitForLogin(browser, origins[0], "发布预检");
    const fixture = dockerBusiness ? await captureDockerReleaseFixture(browser, origins[0]) : null;
    let baseline;
    for (const [index, origin] of origins.entries()) {
      const name = index === 0 ? "React" : "Vue";
      await browser.send("Page.navigate", { url: origin + "/" });
      const current = await waitForIdentity(browser, origin);
      if (!current) {
        throw new Error(
          index === 0
            ? "真实发布预检专项 React 会话未通过验证"
            : "真实发布预检专项 Vue 会话未通过验证",
        );
      }
      assert.deepEqual(
        current,
        principal,
        new Error("真实发布预检专项双框架摘要不一致"),
      );
      process.stdout.write(name + "：正在只读验证工程版本与服务端发布预检报告。\n");
      const result = fixture
        ? await browser.evaluate(readReleasePreflightInPage, origin, null, fixture.projectId)
        : await browser.evaluate(readReleasePreflightInPage, origin);
      if (fixture) {
        assert.equal(
          result.contentHash,
          fixture.hashes[3],
          new Error("Docker 发布专项原四版工程历史发生变化"),
        );
        requireDockerReleaseFixtureUnchanged(
          fixture,
          await captureDockerReleaseFixture(browser, origin),
        );
        assert.deepEqual(
          await browser.evaluate(identityInPage, origin),
          principal,
          new Error("真实发布预检专项双框架摘要不一致"),
        );
      }
      if (baseline) {
        if (
          result.projectId !== baseline.projectId ||
          result.revision !== baseline.revision ||
          result.contentHash !== baseline.contentHash ||
          result.passed !== baseline.passed ||
          result.issueCount !== baseline.issueCount
        ) {
          throw new Error("真实发布预检专项双框架摘要不一致");
        }
      } else {
        baseline = result;
      }
      process.stdout.write(name + "：版本、内容摘要、400/409 拒绝与无缓存报告通过。\n");
    }
    if (fixture) process.stdout.write("Docker 原四版专用工程历史及最新修订保持不变。\n");
    process.stdout.write(
      "真实 Keycloak 双 HTTPS Origin 服务端发布只读预检通过；未创建或修改工程、ACL、发布记录及工业设备。\n",
    );
  } finally {
    await browser.close();
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  run().catch((error) => {
    process.stderr.write("错误：" + describeReleasePreflightFailure(error) + "\n");
    process.exitCode = 1;
  });
}
