/**
 * 只读 Tag 数据源契约：工程快照与实时事件传输分离。
 * 原始事件统一由 Runtime 的 Core TagStore 校验，适配器不可信任网络载荷。
 * 本接口不包含设备写入、认证代签、PLC 地址或生产网关直连能力。
 */
export interface ReadonlyTagSource {
  loadProject(signal: AbortSignal): Promise<unknown>;
  subscribe(handlers: ReadonlyTagSourceHandlers): ReadonlyTagSubscription;
}

export interface ReadonlyTagSourceHandlers {
  onMessage(raw: unknown): void;
  onDisconnected(): void;
}

export interface ReadonlyTagSubscription {
  close(): void;
}

/** 当前仅认可两个同源的本机模拟接口预设，不接受任意外部 URL。 */
export type DemoTagSourcePreset = "standalone" | "nest-local";

/** 心跳每 5 秒发送一次；超过 15 秒完全收不到 SSE 活动时强制重建连接。 */
export const SSE_TRANSPORT_TIMEOUT_MS = 15_000;

const DEMO_ROUTES = {
  standalone: { project: "/demo/project", events: "/demo/events" },
  "nest-local": { project: "/api/dev/demo/project", events: "/api/dev/demo/events" },
} as const;

/**
 * 创建同源只读 SSE 数据源。
 * nest-local 路由受 NestJS 自身非生产、回环监听及显式开关保护；
 * 本适配器不会解除这些限制，也不会更改现有 Vue/React 代理配置。
 */
export function createSseTagSource(preset: DemoTagSourcePreset = "standalone"): ReadonlyTagSource {
  if (preset !== "standalone" && preset !== "nest-local") {
    throw new TypeError("不支持的模拟 Tag 数据源预设");
  }
  const routes = DEMO_ROUTES[preset];

  return {
    async loadProject(signal: AbortSignal): Promise<unknown> {
      const response = await fetch(routes.project, { cache: "no-store", signal });
      if (!response.ok) {
        throw new Error("读取模拟工程失败: HTTP " + response.status);
      }
      if (!response.headers.get("content-type")?.toLowerCase().includes("application/json")) {
        throw new Error("模拟工程接口未返回 JSON；请启动模拟服务或使用桌面离线模拟构建");
      }
      return response.json() as Promise<unknown>;
    },

    subscribe(handlers: ReadonlyTagSourceHandlers): ReadonlyTagSubscription {
      return subscribeSseEvents(routes.events, handlers);
    },
  };
}

/** 固定同源只读传输；具名心跳不进入业务采样。 */
export function subscribeSseEvents(
  route: (typeof DEMO_ROUTES)[DemoTagSourcePreset]["events"] | "/gateway-lab/events",
  handlers: ReadonlyTagSourceHandlers,
): ReadonlyTagSubscription {
  if (
    route !== "/demo/events" &&
    route !== "/api/dev/demo/events" &&
    route !== "/gateway-lab/events"
  ) {
    throw new TypeError("不支持的同源 SSE 路径");
  }
  let closed = false;
  let stream: EventSource | null = null;
  let silenceTimer: ReturnType<typeof setTimeout> | null = null;
  let lastActivityAt = Date.now();
  const visibilityDocument = typeof document === "undefined" ? null : document;

  const clearSilenceTimer = (): void => {
    if (silenceTimer !== null) clearTimeout(silenceTimer);
    silenceTimer = null;
  };
  const checkSilence = (): void => {
    if (closed) return;
    // 后台标签页可能冻结计时器，以最后一次真实 SSE 事件时间判断传输是否静默。
    const remaining = SSE_TRANSPORT_TIMEOUT_MS - (Date.now() - lastActivityAt);
    if (remaining > 0) {
      clearSilenceTimer();
      silenceTimer = setTimeout(checkSilence, remaining);
      return;
    }
    handlers.onDisconnected();
    // 断连回调可能同步关闭 Runtime，不得在关闭后重建连接。
    if (closed) return;
    stream?.close();
    connect();
  };
  const armSilenceTimer = (): void => {
    lastActivityAt = Date.now();
    clearSilenceTimer();
    silenceTimer = setTimeout(checkSilence, SSE_TRANSPORT_TIMEOUT_MS);
  };
  const connect = (): void => {
    const next = new EventSource(route);
    stream = next;
    next.onmessage = (event) => {
      if (closed || stream !== next) return;
      armSilenceTimer();
      handlers.onMessage(event.data);
    };
    // 具名心跳仅证明传输存活，不转发成 Tag 数据或修改数据质量。
    next.addEventListener("heartbeat", () => {
      if (closed || stream !== next) return;
      armSilenceTimer();
    });
    next.onerror = () => {
      if (closed || stream !== next) return;
      // 短暂网络错误交由 EventSource 原生重连，长期无响应交由定时器重建。
      handlers.onDisconnected();
    };
    armSilenceTimer();
  };

  const onVisibilityChange = (): void => {
    if (visibilityDocument?.visibilityState === "visible") checkSilence();
  };
  connect();
  visibilityDocument?.addEventListener("visibilitychange", onVisibilityChange);
  return {
    close(): void {
      closed = true;
      clearSilenceTimer();
      visibilityDocument?.removeEventListener("visibilitychange", onVisibilityChange);
      stream?.close();
      stream = null;
    },
  };
}
