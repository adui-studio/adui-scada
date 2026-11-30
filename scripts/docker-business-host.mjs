/**
 * 从已通过 Docker 环境校验的配置中提取业务联调目标。
 * 不读取开发服务器端口或终端残留的 OIDC 配置。
 */
export function resolveDockerBusinessHost(env) {
  const databasePort = env.get("SCADA_LAB_POSTGRES_PORT") ?? "15432";
  const react = env.get("SCADA_REACT_HTTPS_PORT") ?? "18480";
  const vue = env.get("SCADA_VUE_HTTPS_PORT") ?? "18481";
  const keycloak = env.get("SCADA_LAB_KEYCLOAK_PORT") ?? "18443";
  if (
    databasePort !== "15432" ||
    [react, vue, keycloak, databasePort].some(
      (port) => !/^[1-9][0-9]{0,4}$/u.test(port) || Number(port) > 65535,
    ) ||
    new Set([react, vue, keycloak, databasePort]).size !== 4
  ) {
    throw new Error("本机 Docker 业务端口与固定数据库边界不一致");
  }
  const origins = ["https://127.0.0.1:" + react, "https://127.0.0.1:" + vue];
  return {
    origins,
    issuer: "https://127.0.0.1:" + keycloak + "/realms/adui-scada",
    databasePort,
  };
}

/** 仅管理端身份绑定工具使用；绝不向浏览器或运行时传递管理凭据。 */
export function resolveDockerBusinessIdentityTarget(host, database, binding) {
  if (
    !/^[A-Za-z0-9_-]{43}$/u.test(database?.password ?? "") ||
    !/^[1-9][0-9]{0,19}$/u.test(database?.systemIdentifier ?? "") ||
    !/^[a-f0-9]{64}$/u.test(database?.storageHash ?? "") ||
    binding?.systemIdentifier !== database.systemIdentifier ||
    binding?.storageHash !== database.storageHash ||
    binding?.password === database.password ||
    !/^[A-Za-z0-9_-]{43}$/u.test(binding?.password ?? "") ||
    host.databasePort !== "15432"
  ) {
    throw new Error("本机 Docker 身份绑定与已准备的独立业务库不一致");
  }
  const url = new URL("postgresql://adui_scada@127.0.0.1:15432/adui_scada?schema=public");
  url.password = database.password;
  return {
    connectionString: url.href,
    issuer: host.issuer,
    expectedSystemIdentifier: database.systemIdentifier,
  };
}
