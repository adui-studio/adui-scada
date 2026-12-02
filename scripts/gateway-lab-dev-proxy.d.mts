import type { ClientRequest } from "node:http";

/** 网关实验代理仅注册去除认证请求头的回调。 */
interface GatewayLabProxyServer {
  on(event: "proxyReq", listener: (request: ClientRequest) => void): unknown;
}

/** 固定本机实验开发服务配置，不提供任意上游或生产放行能力。 */
export interface GatewayLabDevOptions {
  readonly host: "127.0.0.1";
  readonly port: 4182 | 4183;
  readonly strictPort: true;
  readonly cors: false;
  readonly proxy: {
    readonly "^/gateway-lab/(?:tags|events)$": {
      readonly target: "http://127.0.0.1:4181";
      readonly changeOrigin: true;
      readonly xfwd: false;
      readonly ws: false;
      configure(proxy: GatewayLabProxyServer): void;
    };
  };
}

export function resolveGatewayLabDev(
  mode: string,
  command: "serve" | "build",
  isPreview: boolean | undefined,
  nodeEnv: string | undefined,
  framework: "react" | "vue",
): GatewayLabDevOptions | null;
