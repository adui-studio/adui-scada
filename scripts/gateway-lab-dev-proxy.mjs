/** 仅允许独立开发模式的固定回环端口与只读代理，不复用业务 OIDC 配置。 */
export function resolveGatewayLabDev(mode, command, isPreview, nodeEnv, framework) {
  if (mode !== "gateway-lab") return null;
  if (command !== "serve" || isPreview || nodeEnv === "production") {
    throw new Error("网关实验仅允许非生产 Vite 开发服务");
  }
  if (framework !== "react" && framework !== "vue") {
    throw new Error("网关实验框架无效");
  }
  return {
    host: "127.0.0.1",
    port: framework === "react" ? 4182 : 4183,
    strictPort: true,
    cors: false,
    proxy: {
      "^/gateway-lab/(?:tags|events)$": {
        target: "http://127.0.0.1:4181",
        changeOrigin: true,
        xfwd: false,
        ws: false,
        configure(proxy) {
          proxy.on("proxyReq", (request) => {
            // 本机不同端口仍可能收到同一主机的 Cookie，禁止向实验服务转发凭据。
            request.removeHeader("cookie");
            request.removeHeader("authorization");
            request.removeHeader("proxy-authorization");
          });
        },
      },
    },
  };
}
