import { createHash } from "node:crypto";

const comparisonKey = "ADuiB4Compare20261130";
const bootstrapRole = "adui_scada";
const expectedRoles = new Set([
  bootstrapRole,
  "adui_scada_runtime",
  "adui_scada_keycloak_runtime",
  "adui_scada_lock_owner",
  "adui_scada_project_create_owner",
  "adui_scada_oidc_cleanup_owner",
]);
const hexDigest = /^[a-f0-9]{64}$/u;

function sha256(value) {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

function requireMatch(condition, message) {
  if (!condition) throw new Error(message);
}

/**
 * 仅处理可信原库的新全局导出。调用方必须另行验证原库、目标初始化角色及隔离边界。
 * 输入使用随机限制键；仅在摘要计算时换回已实测的固定比较键。
 * 返回内部恢复材料，不得将 preparedSql 输出到日志、终端或提交到仓库。
 */
export function prepareSameBootstrapGlobals(source, expectedCanonicalHash, freshKey) {
  requireMatch(
    typeof source === "string" &&
      source.length > 0 &&
      source.length <= 1024 * 1024 &&
      source.endsWith("\n") &&
      !source.includes("\r") &&
      !source.includes("\0") &&
      !source.startsWith("\uFEFF"),
    "全局恢复材料编码或大小不符合固定边界",
  );
  requireMatch(
    typeof expectedCanonicalHash === "string" &&
      hexDigest.test(expectedCanonicalHash) &&
      typeof freshKey === "string" &&
      /^[a-f0-9]{64}$/u.test(freshKey),
    "必须提供已确认的全局目录摘要及新的随机限制键",
  );
  const lines = source.split("\n");
  const restrict = "\\restrict " + freshKey;
  const unrestrict = "\\unrestrict " + freshKey;
  const meta = lines.flatMap((line, index) =>
    line.trimStart().startsWith("\\") ? [{ line, index }] : [],
  );
  requireMatch(
    meta.length === 2 &&
      meta[0].line === restrict &&
      meta[1].line === unrestrict &&
      lines.slice(0, meta[0].index).every((line) => line === "" || line.startsWith("--")) &&
      lines.slice(meta[1].index + 1).every((line) => line === "" || line.startsWith("--")),
    "全局导出限制键或元命令边界不一致",
  );
  const canonical = lines
    .map((line, index) => {
      if (index === meta[0].index) return "\\restrict " + comparisonKey;
      if (index === meta[1].index) return "\\unrestrict " + comparisonKey;
      return line;
    })
    .join("\n");
  requireMatch(sha256(canonical) === expectedCanonicalHash, "新全局导出与已确认原库摘要不一致");

  const created = new Set();
  let bootstrapIndex = -1;
  for (const [index, line] of lines.entries()) {
    if (!line.trimStart().startsWith("CREATE ROLE ")) continue;
    const name = /^CREATE ROLE "([a-z_][a-z0-9_]*)";$/u.exec(line)?.[1];
    requireMatch(
      name &&
        expectedRoles.has(name) &&
        !created.has(name) &&
        index > meta[0].index &&
        index < meta[1].index,
      "全局导出角色创建语句超出已审阅集合",
    );
    created.add(name);
    if (name === bootstrapRole) bootstrapIndex = index;
  }
  requireMatch(
    created.size === expectedRoles.size && bootstrapIndex !== -1,
    "全局导出缺少完整固定角色集合",
  );
  const preparedSql = lines.filter((_, index) => index !== bootstrapIndex).join("\n");
  return {
    preparedSql,
    canonicalSha256: expectedCanonicalHash,
    sourceSha256: sha256(source),
    preparedSha256: sha256(preparedSql),
    omittedBootstrapCreateCount: 1,
    bootstrapRole,
  };
}
