import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { request as httpsRequest } from "node:https";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as pause } from "node:timers/promises";
import { loadEnvFile } from "node:process";
import { fileURLToPath } from "node:url";
import { resolveLoopbackOidcHttpsProxy } from "./oidc-https-dev-proxy.mjs";
import { startSseFaultProxy } from "./sse-fault-proxy.mjs";
import { resolveStudioBrowserTargets } from "./studio-browser-targets.mjs";

// 读取仓库根目录的统一 .env；显式传入的进程环境变量优先。
const envPath = fileURLToPath(new URL("../.env", import.meta.url));
const gatewayLabMode = process.argv.slice(2).includes("--gateway-lab");
if (!gatewayLabMode && existsSync(envPath)) loadEnvFile(envPath);

const options = process.argv.slice(2);
const transportFaultMode = options.includes("--transport-fault");
const dockerMode = options.includes("--docker");
assert.ok(
  options.every(
    (option) =>
      option === "--transport-fault" || option === "--docker" || option === "--gateway-lab",
  ),
  "不支持的浏览器 SSE 验收参数",
);
assert.ok(!dockerMode || transportFaultMode, "Docker 浏览器故障模式必须同时启用 --transport-fault");

assert.ok(
  !gatewayLabMode || (!dockerMode && !transportFaultMode),
  "独立网关实验不混用其他故障验收模式",
);

const targets = gatewayLabMode
  ? [
      {
        name: "React 网关实验",
        url: "http://127.0.0.1:4182/",
        command: "pnpm run lab:gateway:react",
      },
      { name: "Vue 网关实验", url: "http://127.0.0.1:4183/", command: "pnpm run lab:gateway:vue" },
    ]
  : dockerMode
    ? [
        {
          name: "React Docker Nginx",
          url: `http://127.0.0.1:${process.env.SCADA_REACT_PORT || "18080"}/`,
          command: "pnpm run docker:demo:up",
        },
        {
          name: "Vue Docker Nginx",
          url: `http://127.0.0.1:${process.env.SCADA_VUE_PORT || "18081"}/`,
          command: "pnpm run docker:demo:up",
        },
      ]
    : resolveStudioBrowserTargets(process.env).map((target) => ({
        ...target,
        command: target.name === "React" ? "pnpm run dev:react" : "pnpm run dev:vue",
      }));

function validateLocalUrl(value) {
  const url = new URL(value);
  assert.ok(
    (url.protocol === "http:" || url.protocol === "https:") &&
      ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname),
    "浏览器 SSE 验收只允许访问本机回环地址",
  );
  return url;
}

function browserExecutable() {
  const root = process.env.PROGRAMFILES || "C:\\Program Files";
  const rootX86 = process.env["PROGRAMFILES(X86)"] || "C:\\Program Files (x86)";
  return [
    process.env.SCADA_BROWSER_PATH,
    join(root, "Google", "Chrome", "Application", "chrome.exe"),
    join(root, "Microsoft", "Edge", "Application", "msedge.exe"),
    join(rootX86, "Microsoft", "Edge", "Application", "msedge.exe"),
    "/usr/bin/chromium",
    "/usr/bin/google-chrome",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  ].find((file) => file && existsSync(file));
}

async function waitForPort(directory, child) {
  const filename = join(directory, "DevToolsActivePort");
  for (let attempt = 0; attempt < 150; attempt++) {
    if (existsSync(filename)) return Number(readFileSync(filename, "utf8").split("\n")[0]);
    if (child.exitCode !== null) break;
    await pause(100);
  }
  throw new Error("Chrome/Edge 调试端口未就绪");
}

class ChromeSession {
  constructor(socket) {
    this.socket = socket;
    this.nextId = 0;
    this.pending = new Map();
    socket.addEventListener("message", ({ data }) => {
      const result = JSON.parse(String(data));
      const task = this.pending.get(result.id);
      if (!task) return;
      clearTimeout(task.timeout);
      this.pending.delete(result.id);
      if (result.error) task.reject(new Error(result.error.message));
      else task.resolve(result.result);
    });
  }

  send(method, params = {}) {
    const id = ++this.nextId;
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error("浏览器调试指令超时：" + method));
      }, 15000);
      this.pending.set(id, { resolve, reject, timeout });
      this.socket.send(JSON.stringify({ id, method, params }));
    });
  }

  async evaluate(source) {
    const result = await this.send("Runtime.evaluate", {
      expression: source,
      returnByValue: true,
      awaitPromise: true,
    });
    if (result.exceptionDetails) {
      throw new Error("浏览器执行失败：" + result.exceptionDetails.text);
    }
    return result.result.value;
  }
}

// 在真实浏览器中包装原生 EventSource，只屏蔽测试流的事件回调，不伪造 HTTP 数据。
function installSseProbe() {
  const NativeEventSource = window.EventSource;
  const streams = [];
  const statuses = [];
  const probe = { streams, statuses };
  Object.defineProperty(window, "__scadaSseProbe", { value: probe, configurable: true });

  class TrackedEventSource extends NativeEventSource {
    constructor(url, options) {
      super(url, options);
      this.probeState = { url: String(url), mode: "normal", closed: false };
      streams.push(this.probeState);
    }

    set onmessage(handler) {
      this.probeMessageHandler = handler;
      super.onmessage = (event) => {
        if (this.probeState?.mode !== "normal") return;
        this.probeMessageHandler?.call(this, event);
      };
    }

    get onmessage() {
      return this.probeMessageHandler ?? null;
    }

    addEventListener(type, listener, options) {
      if (type === "heartbeat" && typeof listener === "function") {
        return super.addEventListener(
          type,
          (event) => {
            if (this.probeState?.mode !== "all") listener.call(this, event);
          },
          options,
        );
      }
      return super.addEventListener(type, listener, options);
    }

    close() {
      if (this.probeState) this.probeState.closed = true;
      super.close();
    }
  }

  window.EventSource = TrackedEventSource;
  const recordStatus = () => {
    const value = document.querySelector(".scada-status")?.getAttribute("data-status");
    if (value && statuses.at(-1) !== value) statuses.push(value);
  };
  new MutationObserver(recordStatus).observe(document, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ["data-status"],
  });
}

async function snapshot(session) {
  return session.evaluate(
    "(() => { const probe = window.__scadaSseProbe; return { " +
      "url: location.href, " +
      "status: document.querySelector('.scada-status')?.getAttribute('data-status') ?? null, " +
      "message: document.querySelector('.scada-message')?.textContent?.trim() ?? null, " +
      "streams: probe?.streams.map((source) => ({ ...source })) ?? [], " +
      "diagnostics: { " +
      "present: !!document.querySelector('.scada-diagnostics'), " +
      "tagCount: document.querySelectorAll('.scada-tag').length, " +
      "reconnectCount: Number(document.querySelector(" +
      "'.scada-diagnostics-grid > div:nth-child(2) dd')?.textContent), " +
      "qualities: [...document.querySelectorAll('.scada-quality-item')].map((node) => ({ " +
      "quality: node.getAttribute('data-quality'), " +
      "count: Number(node.querySelector('strong')?.textContent) })), " +
      "statusEvents: [...document.querySelectorAll('.scada-status-events li')].map(" +
      "(node) => node.getAttribute('data-status')) }, " +
      "statuses: [...(probe?.statuses ?? [])] }; })()",
  );
}

async function waitFor(session, description, predicate, timeoutMs) {
  const started = Date.now();
  let last;
  while (Date.now() - started < timeoutMs) {
    try {
      last = await snapshot(session);
      if (predicate(last)) return last;
    } catch (error) {
      // 页面导航期间旧执行上下文可能失效，下一次轮询会自动重试。
      last = { error: error.message };
    }
    await pause(200);
  }
  throw new Error(description + "超时：" + JSON.stringify(last));
}

/** 在真实浏览器导航到运行监控，避免因新增首页导致 SSE 测试误认为订阅失败。 */
async function activateRuntimeView(session) {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try {
      const ready = await session.evaluate(
        "(() => { const nav = document.querySelector('.scada-app-nav'); " +
          "const button = [...(nav?.querySelectorAll('button') ?? [])].find(" +
          "(node) => node.textContent.trim() === '运行监控'); " +
          "if (!button) return false; button.click(); return true; })()",
      );
      if (ready === true) {
        for (let readyAttempt = 0; readyAttempt < 60; readyAttempt += 1) {
          try {
            if (
              (await session.evaluate(
                "Boolean(document.querySelector('.scada-app-frame[data-view=\"runtime\"] .scada-shell--overview'))",
              )) === true
            ) {
              return;
            }
          } catch {
            // 等待异步框架渲染完成，而不是点击后立即假设路由已生效。
          }
          await pause(100);
        }
        throw new Error("运行监控页面加载超时");
      }
    } catch {
      // 初次导航期间旧执行上下文失效，下一次轮询重试。
    }
    await pause(100);
  }
  throw new Error("运行监控导航入口超时");
}

async function checkTarget(session, target) {
  const url = validateLocalUrl(target.url);
  url.searchParams.set("scada_sse_browser_check", target.name.toLowerCase());
  const navigation = await session.send("Page.navigate", { url: url.href });
  if (navigation.errorText) {
    throw new Error(target.name + " 浏览器导航失败：" + navigation.errorText);
  }
  await activateRuntimeView(session);
  // 正式 Hash 路由切换后校验完整 Origin、查询标记及运行监控路径。
  url.hash = "/runtime";
  const ready = await waitFor(
    session,
    target.name + " 初始 SSE 快照",
    (state) =>
      state.url === url.href &&
      state.status === "live" &&
      state.streams.some((stream) => !stream.closed),
    20000,
  );
  assert.equal(ready.diagnostics.present, true, "双框架应显示共享链路诊断面板");
  assert.equal(ready.diagnostics.qualities.length, 4, "诊断必须包含四种 Tag 质量");
  assert.equal(
    ready.diagnostics.qualities.reduce((total, quality) => total + quality.count, 0),
    ready.diagnostics.tagCount,
    "质量分布数量必须与可见 Tag 数量一致",
  );
  assert.equal(ready.diagnostics.statusEvents[0], "live", "首次有效数据应记录 live 状态");
  assert.ok(ready.diagnostics.statusEvents.length <= 20, "状态事件不得超出二十条");
  let activeIndex = ready.streams.findLastIndex((source) => !source.closed);
  assert.ok(activeIndex >= 0, "没有有效 SSE 流");

  // 独立模拟 Tag 不更新：真正 SSE 心跳仍到达，必须 STALE 且不得重新连接。
  await session.evaluate("window.__scadaSseProbe.streams[" + activeIndex + "].mode = 'tag'");
  const stale = await waitFor(
    session,
    target.name + " Tag 静默质量降级",
    (state) => state.status === "stale",
    17000,
  );
  assert.equal(
    stale.streams.filter((stream) => !stream.closed).length,
    1,
    "仅 Tag 静默时不得重建仍有心跳的 SSE 流",
  );
  assert.ok(
    stale.diagnostics.qualities.some((item) => item.quality === "STALE" && item.count > 0),
    "数据过期时诊断质量分布必须包含 STALE",
  );
  assert.equal(stale.diagnostics.statusEvents[0], "stale", "过期后应记录 stale 变化");
  await session.evaluate("window.__scadaSseProbe.streams[" + activeIndex + "].mode = 'normal'");
  const resumed = await waitFor(
    session,
    target.name + " Tag 恢复",
    (state) => state.status === "live",
    15000,
  );

  // 完全屏蔽当前流的 Tag 与心跳回调，校验 15 秒静默重建及旧流关闭。
  activeIndex = resumed.streams.findLastIndex((source) => !source.closed);
  const previousCount = resumed.streams.length;
  await session.evaluate("window.__scadaSseProbe.streams[" + activeIndex + "].mode = 'all'");
  const recovered = await waitFor(
    session,
    target.name + " 传输静默重建",
    (state) =>
      state.streams.length > previousCount &&
      state.streams[activeIndex]?.closed &&
      state.streams.some((stream, index) => index >= previousCount && !stream.closed),
    21000,
  );
  assert.ok(
    recovered.streams.every((stream) => stream.url === recovered.streams[0].url),
    "重建连接必须保留原固定同源路径",
  );
  assert.ok(recovered.diagnostics.reconnectCount >= 1, "静默重连必须累计断连过程");
  const resumedAfterFault = await waitFor(
    session,
    target.name + " 断流后快照恢复",
    (state) => state.status === "live",
    15000,
  );
  assert.equal(resumedAfterFault.diagnostics.statusEvents[0], "live", "重连恢复后应记录 live 状态");
  assert.ok(
    resumedAfterFault.diagnostics.statusEvents.includes("reconnecting"),
    "状态事件应保留断连过程",
  );

  // 离开 Runtime 后全部 EventSource 必须关闭，且不能出现后台重建。
  await session.evaluate(
    "(() => { " +
      "const button = [...document.querySelectorAll('.scada-app-nav button')].find(" +
      "(node) => node.textContent.trim() === '组态编辑'); " +
      "if (!button) throw new Error('未找到组态编辑导航按钮'); " +
      "button.click(); })()",
  );
  const stopped = await waitFor(
    session,
    target.name + " 离开 Runtime 释放 SSE",
    (state) => state.streams.length > 0 && state.streams.every((stream) => stream.closed),
    10000,
  );
  await pause(1600);
  const idle = await snapshot(session);
  assert.equal(idle.streams.length, stopped.streams.length, "离开 Runtime 后不得建立新的 SSE 流");
  process.stdout.write(target.name + " 浏览器 SSE 心跳保活、Tag 过期、静默重连、资源清理通过\n");
}

async function checkTransportFaultTarget(session, target, proxy) {
  const url = validateLocalUrl(proxy.url);
  url.searchParams.set("scada_sse_transport_fault", target.name.toLowerCase());
  const navigation = await session.send("Page.navigate", { url: url.href });
  if (navigation.errorText)
    throw new Error(target.name + " 浏览器导航失败：" + navigation.errorText);
  await activateRuntimeView(session);
  // 正式 Hash 路由切换后校验完整 Origin、查询标记及运行监控路径。
  url.hash = "/runtime";

  let stableSince = 0;
  const ready = await waitFor(
    session,
    target.name + " TCP 故障测试的页面与代理 SSE 连接就绪",
    (state) => {
      // Vue 首次依赖优化或 HMR 导航可能短暂重建 SSE，不能只凭页面 live 注入。
      state.proxySseConnections = proxy.activeSseCount();
      const aligned =
        state.url === url.href &&
        state.status === "live" &&
        state.streams.filter((stream) => !stream.closed).length === 1 &&
        state.proxySseConnections === 1;
      if (!aligned) {
        stableSince = 0;
        return false;
      }
      if (!stableSince) stableSince = Date.now();
      return Date.now() - stableSince >= 400;
    },
    25000,
  );
  assert.equal(ready.diagnostics.statusEvents[0], "live", "TCP 故障前应记录 live 状态");
  const previousCount = ready.streams.length;
  const frozen = proxy.freezeActiveSse();

  // 只阻断一条 TCP 下行数据，不注入 EventSource 回调，也不关闭 socket。
  const stale = await waitFor(
    session,
    target.name + " 半开 TCP 造成的 Tag 过期降级",
    (state) => state.status === "stale",
    16000,
  );
  assert.equal(stale.streams.length, previousCount, "Tag 过期不应提前重建 SSE");
  assert.equal(stale.diagnostics.statusEvents[0], "stale", "TCP 静默时应记录 stale 变化");
  assert.equal(proxy.stats(frozen).closed, false, "传输静默期间底层 TCP 不应由代理主动关闭");

  const recovered = await waitFor(
    session,
    target.name + " 15 秒无字节后主动重建 SSE",
    (state) =>
      state.streams.length > previousCount &&
      state.streams[previousCount - 1]?.closed &&
      state.streams.some((stream, index) => index >= previousCount && !stream.closed),
    23000,
  );
  assert.ok(proxy.stats(frozen).suppressedBytes > 0, "代理必须真正拦截上游 SSE 字节");
  assert.ok(
    recovered.streams.every((stream) => stream.url === recovered.streams[0]?.url),
    "TCP 故障前后 SSE 事件订阅路径必须保持同源一致",
  );
  const restored = await waitFor(
    session,
    target.name + " TCP 故障重订阅快照恢复",
    (state) => state.status === "live",
    20000,
  );
  assert.equal(restored.diagnostics.statusEvents[0], "live", "故障恢复应记录 live 状态");
  assert.ok(
    restored.diagnostics.statusEvents.includes("reconnecting"),
    "故障恢复后的事件记录应包含 reconnecting",
  );
  const releaseStarted = Date.now();
  while (!proxy.stats(frozen).closed && Date.now() - releaseStarted < 5000) {
    await pause(100);
  }
  assert.equal(proxy.stats(frozen).closed, true, "旧的半开 SSE socket 必须由客户端关闭");

  await session.evaluate(
    "(() => { const button = [...document.querySelectorAll('.scada-app-nav button')].find(" +
      "(node) => node.textContent.trim() === '组态编辑'); " +
      "if (!button) throw new Error('未找到组态编辑导航按钮'); button.click(); })()",
  );
  await waitFor(
    session,
    target.name + " 离开 Runtime 后 EventSource 回收",
    (state) => state.streams.every((stream) => stream.closed),
    10000,
  );
  const started = Date.now();
  while (proxy.activeSseCount() !== 0 && Date.now() - started < 5000) {
    await pause(100);
  }
  assert.equal(proxy.activeSseCount(), 0, "离开 Runtime 后代理端仍保留 SSE socket");
  process.stdout.write(target.name + " 真实 TCP 下行阻断、STALE、主动重连及连接回收通过\n");
}

/** 读取真实双端实验 UI 及原生 EventSource 状态，不注入或伪造业务数据。 */
async function gatewaySnapshot(session) {
  return session.evaluate(
    "(() => { const probe = window.__scadaSseProbe; " +
      "const panel = document.querySelector('[data-gateway-lab]'); return { " +
      "url: location.href, present: Boolean(panel), " +
      "simulation: panel?.textContent.includes('机器身份未认证') ?? false, " +
      "status: panel?.querySelector('.scada-status')?.getAttribute('data-status') ?? null, " +
      "streams: probe?.streams.map((stream) => ({ ...stream })) ?? [], " +
      "rows: [...(panel?.querySelectorAll('[data-tag-id]') ?? [])].map((row) => ({ " +
      "id: row.getAttribute('data-tag-id'), " +
      "quality: row.querySelector('[data-quality]')?.getAttribute('data-quality'), " +
      "sample: row.querySelector('time')?.getAttribute('datetime'), " +
      "value: row.querySelector('.scada-tag span')?.textContent?.trim() })) }; })()",
  );
}

async function waitForGateway(session, description, predicate, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const state = await gatewaySnapshot(session);
    if (predicate(state)) return state;
    await pause(200);
  }
  throw new Error(description + "超时");
}

async function checkGatewayTarget(session, target, proxy) {
  const url = validateLocalUrl(proxy.url);
  url.hash = "/runtime";
  const navigation = await session.send("Page.navigate", { url: url.href });
  assert.ok(!navigation.errorText, target.name + "浏览器导航失败");
  const expectedIds = [
    "lab.gateway.level",
    "lab.gateway.running",
    "lab.gateway.status",
    "lab.gateway.unknown",
  ];
  const healthy = (state) =>
    state.url === url.href &&
    state.present &&
    state.simulation &&
    state.status === "live" &&
    state.rows.length === 4 &&
    expectedIds.every((id) => state.rows.some((row) => row.id === id)) &&
    state.rows.filter((row) => row.quality === "GOOD").length === 3 &&
    state.rows.some(
      (row) => row.id === expectedIds[3] && row.quality === "BAD" && row.value === "--",
    ) &&
    state.rows.every(
      (row) => typeof row.sample === "string" && Number.isFinite(Date.parse(row.sample)),
    ) &&
    state.streams.filter((stream) => !stream.closed).length === 1 &&
    proxy.activeSseCount() === 1;
  let stableSince = 0;
  const ready = await waitForGateway(
    session,
    target.name + "初始快照",
    (state) => {
      if (!healthy(state)) {
        stableSince = 0;
        return false;
      }
      if (!stableSince) stableSince = Date.now();
      return Date.now() - stableSince >= 400;
    },
    25000,
  );
  assert.ok(
    ready.streams.every((stream) => stream.url === "/gateway-lab/events"),
    "实验只能订阅固定同源路径",
  );
  const previousCount = ready.streams.length;
  const frozen = proxy.freezeActiveSse();
  await pause(500);
  const before = await gatewaySnapshot(session);
  const stale = await waitForGateway(
    session,
    target.name + "真实 TCP 静默过期",
    (state) =>
      state.status === "stale" &&
      state.rows.filter((row) => row.quality === "STALE" && row.value === "--").length === 3,
    10000,
  );
  assert.equal(stale.streams.length, previousCount, "数据过期不能提前重建 SSE");
  assert.equal(proxy.stats(frozen).closed, false, "半开连接不能由代理主动关闭");
  assert.deepEqual(
    stale.rows.map((row) => row.sample),
    before.rows.map((row) => row.sample),
    "质量降级不能推进采样时间",
  );
  const recovered = await waitForGateway(
    session,
    target.name + "新连接完整快照恢复",
    (state) =>
      healthy(state) &&
      state.streams.length > previousCount &&
      state.streams.slice(0, previousCount).every((stream) => stream.closed) &&
      state.rows.every((row) => row.sample > before.rows.find((old) => old.id === row.id)?.sample),
    25000,
  );
  assert.equal(recovered.rows.length, 4);
  assert.ok(proxy.stats(frozen).suppressedBytes > 0, "必须实际阻断 TCP 下行字节");
  assert.equal(proxy.stats(frozen).closed, true, "旧 TCP 连接必须释放");
  await session.evaluate("location.hash = '/'");
  const stopped = await waitForGateway(
    session,
    target.name + "页面卸载释放",
    (state) =>
      !state.present &&
      state.streams.every((stream) => stream.closed) &&
      proxy.activeSseCount() === 0,
    10000,
  );
  await pause(1600);
  const idle = await gatewaySnapshot(session);
  assert.equal(idle.streams.length, stopped.streams.length, "离开实验后不得后台重连");
  process.stdout.write(target.name + "真实 SSE、TCP 静默、采样时间保护、快照恢复及卸载通过\n");
}

/** 根 .env 在 Node 启动后加载，HTTPS 请求必须显式应用已配置的可信根证书。 */
async function readServiceResponse(url) {
  if (url.protocol !== "https:") {
    const response = await fetch(url, {
      redirect: "manual",
      signal: AbortSignal.timeout(5000),
    });
    return {
      status: response.status,
      contentType: response.headers.get("content-type") ?? "",
      body: await response.text(),
    };
  }

  const ca = process.env.NODE_EXTRA_CA_CERTS
    ? readFileSync(process.env.NODE_EXTRA_CA_CERTS)
    : undefined;
  return new Promise((resolve, reject) => {
    const request = httpsRequest(
      url,
      {
        method: "GET",
        rejectUnauthorized: true,
        signal: AbortSignal.timeout(5000),
        ...(ca ? { ca } : {}),
      },
      (response) => {
        const chunks = [];
        let size = 0;
        response.on("data", (chunk) => {
          size += chunk.length;
          if (size > 4 * 1024 * 1024) {
            request.destroy(new Error("本机接口预检响应超过大小限制"));
            return;
          }
          chunks.push(chunk);
        });
        response.on("error", reject);
        response.on("end", () =>
          resolve({
            status: response.statusCode ?? 0,
            contentType: response.headers["content-type"] ?? "",
            body: Buffer.concat(chunks).toString("utf8"),
          }),
        );
      },
    );
    request.on("error", reject);
    request.end();
  });
}

async function checkService(target, path, command, expectedContentType) {
  const url = new URL(path, validateLocalUrl(target.url));
  let response;
  try {
    response = await readServiceResponse(url);
  } catch (error) {
    const code = error && typeof error === "object" ? (error.cause?.code ?? error.code) : undefined;
    const reason = ["ENOENT", "EACCES"].includes(code)
      ? "本机根证书文件不可读取"
      : [
            "DEPTH_ZERO_SELF_SIGNED_CERT",
            "SELF_SIGNED_CERT_IN_CHAIN",
            "UNABLE_TO_VERIFY_LEAF_SIGNATURE",
            "UNABLE_TO_GET_ISSUER_CERT_LOCALLY",
            "ERR_TLS_CERT_ALTNAME_INVALID",
            "CERT_HAS_EXPIRED",
          ].includes(code)
        ? "HTTPS 证书校验失败，请检查可信 NODE_EXTRA_CA_CERTS 或系统 CA"
        : "连接或响应读取失败";
    throw new Error(
      `${target.name} 本机服务不可访问：${url.href}；${reason}。请检查 ${command} 的启动日志、协议和根目录 .env。`,
    );
  }
  if (response.status < 200 || response.status >= 300) {
    throw new Error(
      `${target.name} 接口返回 HTTP ${response.status}：${url.href}。请检查 ${command} 的启动日志。`,
    );
  }
  if (expectedContentType && !response.contentType.toLowerCase().includes(expectedContentType)) {
    throw new Error(
      `${target.name} 接口内容类型异常：${url.href}，预期 ${expectedContentType}，实际 ${response.contentType || "未提供"}。请检查模拟服务和 Vite 代理。`,
    );
  }
  if (path === "/gateway-lab/tags") {
    const event = JSON.parse(response.body);
    assert.equal(event.mode, "SIMULATION", "网关实验快照必须标识模拟来源");
    assert.equal(event.machineIdentityAuthenticated, false, "网关实验不得声明机器认证");
    assert.deepEqual(event.scope, {
      tenantId: "lab-gateway-tenant",
      projectId: "lab-gateway-project",
      mappingVersion: 1,
    });
    assert.equal(event.change.kind, "snapshot");
  }
  if (path === "/demo/project") {
    let project;
    try {
      project = JSON.parse(response.body);
    } catch {
      throw new Error(`${target.name} 模拟工程接口返回的 JSON 无法解析：${url.href}`);
    }
    if (
      !project ||
      typeof project !== "object" ||
      project.schemaVersion !== "0.3.0" ||
      !Array.isArray(project.tags)
    ) {
      throw new Error(
        `${target.name} 模拟工程 Schema 与当前 0.3.0 不一致：${url.href}，实际版本 ${String(project?.schemaVersion ?? "未提供")}，Tag 目录 ${Array.isArray(project?.tags) ? "存在" : "缺失"}。请停止旧的 pnpm run dev:demo 进程，重新启动并确认 Vite 代理指向当前演示服务。`,
      );
    }
  }
}

async function main() {
  const browserPath = browserExecutable();
  assert.ok(browserPath, "未找到 Chrome/Edge，可设置 SCADA_BROWSER_PATH");
  for (const target of targets) {
    process.stdout.write(`正在检查 ${target.name}：${validateLocalUrl(target.url).origin}\n`);
    await checkService(target, "/", target.command, "text/html");
    if (gatewayLabMode) {
      await checkService(
        target,
        "/gateway-lab/tags",
        "pnpm run lab:gateway:sse",
        "application/json",
      );
    } else {
      await checkService(target, "/demo/project", "pnpm run dev:demo", "application/json");
    }
  }

  const directory = mkdtempSync(join(tmpdir(), "adui-scada-sse-browser-"));
  const args = [
    "--headless=new",
    "--disable-gpu",
    "--disable-dev-shm-usage",
    "--no-first-run",
    "--no-default-browser-check",
    "--no-proxy-server",
    "--remote-debugging-port=0",
    "--user-data-dir=" + directory,
    "about:blank",
  ];
  if (process.getuid?.() === 0) args.unshift("--no-sandbox");
  const child = spawn(browserPath, args, { stdio: "ignore" });
  const proxies = [];
  let socket;
  try {
    const port = await waitForPort(directory, child);
    const response = await fetch("http://127.0.0.1:" + port + "/json/new?about:blank", {
      method: "PUT",
    });
    assert.ok(response.ok, "无法创建浏览器调试标签页");
    const tab = await response.json();
    socket = new WebSocket(tab.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      socket.addEventListener("open", resolve, { once: true });
      socket.addEventListener("error", reject, { once: true });
    });
    const session = new ChromeSession(socket);
    await session.send("Page.enable");
    await session.send("Runtime.enable");
    await session.send("Page.addScriptToEvaluateOnNewDocument", {
      source: "(" + installSseProbe.toString() + ")()",
    });
    for (const target of targets) {
      if (gatewayLabMode) {
        const proxy = await startSseFaultProxy(validateLocalUrl(target.url).origin + "/");
        proxies.push(proxy);
        await checkGatewayTarget(session, target, proxy);
      } else if (transportFaultMode) {
        const origin = validateLocalUrl(target.url);
        const httpsConfig =
          origin.protocol === "https:"
            ? resolveLoopbackOidcHttpsProxy(process.env, Number(origin.port))
            : null;
        const proxy = await startSseFaultProxy(
          origin.origin + "/",
          httpsConfig
            ? {
                ...httpsConfig.https,
                ca: process.env.NODE_EXTRA_CA_CERTS
                  ? readFileSync(process.env.NODE_EXTRA_CA_CERTS)
                  : undefined,
              }
            : undefined,
        );
        proxies.push(proxy);
        await checkTransportFaultTarget(session, target, proxy);
      } else {
        await checkTarget(session, target);
      }
    }
  } finally {
    socket?.close();
    child.kill();
    await pause(500);
    for (const proxy of proxies) await proxy.close();
    rmSync(directory, { recursive: true, force: true, maxRetries: 3, retryDelay: 150 });
  }
}

main().catch((error) => {
  process.stderr.write("浏览器 SSE 验收失败：" + error.message + "\n");
  process.exitCode = 1;
});
