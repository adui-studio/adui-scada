import { isDeepStrictEqual } from "node:util";
import { freshStorageHash } from "./prisma8-fresh-install.mjs";

/** 按固定字符串顺序比较，避免环境区域设置改变审核清单顺序。 */
function compareNames(left, right) {
  return left < right ? -1 : left > right ? 1 : 0;
}

function requireCondition(condition, message) {
  if (!condition) throw new Error(message);
}

/** 只组合原文，不更改原有十二表、约束或注释。 */
export function composeGatewayTrustContract(baseline, fragment) {
  const header = "// use prisma-8\n";
  requireCondition(
    baseline.startsWith(header) &&
      fragment.startsWith(header) &&
      (baseline.match(/^model /gmu) ?? []).length === 12 &&
      (fragment.match(/^model /gmu) ?? []).length === 10 &&
      !baseline.includes("model ScadaGateway"),
    "可信采集契约源不符合十二表基准与十表增量",
  );
  return baseline + "\n" + fragment.slice(header.length);
}

/** 固定格式的增量源检查；不是通用 PSL 解析器，官方发射仍是独立门禁。 */
export function reviewGatewayTrustSource(fragment, inventory) {
  const tables = {};
  for (const match of fragment.matchAll(/^model (\w+) \{\n([\s\S]*?)^\}/gmu)) {
    const [, model, body] = match;
    const table = body.match(/@@map\("([^"]+)"\)/u)?.[1];
    requireCondition(table && !Object.hasOwn(tables, table), "可信采集候选模型重复或缺少表名");
    const pk = body.match(/@@id\(\[([^\]]+)\], map: "([^"]+)"\)/u);
    requireCondition(pk, "可信采集候选缺少显式主键");
    const indexDefinitions = Object.fromEntries(
      [...body.matchAll(/@@index\(\[([^\]]+)\], (unique: true, )?map: "([^"]+)"\)/gu)].map(
        (entry) => [entry[3], { fields: entry[1].split(", "), unique: Boolean(entry[2]) }],
      ),
    );
    const foreignKeyDefinitions = Object.fromEntries(
      [
        ...body.matchAll(
          /(\w+) (\w+) @relation\(fields: \[([^\]]+)\], references: \[([^\]]+)\], onDelete: (\w+), onUpdate: (\w+), map: "([^"]+)", index: ([^)]+)\)/gu,
        ),
      ].map((entry) => [
        entry[7],
        {
          field: entry[1],
          model: entry[2],
          fields: entry[3].split(", "),
          references: entry[4].split(", "),
          onDelete: entry[5],
          onUpdate: entry[6],
          index: entry[8],
        },
      ]),
    );
    const checkDefinitions = Object.fromEntries(
      [...body.matchAll(/@@check\(expression: sql\x60([^\x60]+)\x60, map: "([^"]+)"\)/gu)].map(
        (entry) => [entry[2], entry[1]],
      ),
    );
    const columnDefinitions = Object.fromEntries(
      [...body.matchAll(/^  (\w+) (?!\w+ @relation\()([^\n]+)$/gmu)].map((entry) => [
        entry[1],
        entry[2],
      ]),
    );
    const columns = Object.entries(columnDefinitions)
      .map(([field, definition]) => definition.match(/@map\("([^"]+)"\)/u)?.[1] ?? field)
      .sort(compareNames);
    requireCondition(
      (body.match(/^  @@id\(/gmu) ?? []).length === 1 &&
        (body.match(/^  @@index\(/gmu) ?? []).length === Object.keys(indexDefinitions).length &&
        (body.match(/^  @@check\(/gmu) ?? []).length === Object.keys(checkDefinitions).length &&
        (body.match(/ @relation\(/gu) ?? []).length === Object.keys(foreignKeyDefinitions).length,
      "可信采集候选存在未识别或重复的约束定义",
    );
    const lines = body.split("\n");
    requireCondition(
      lines.filter((line) => /^  \w+ /u.test(line)).length ===
        Object.keys(columnDefinitions).length + Object.keys(foreignKeyDefinitions).length,
      "可信采集候选字段或关系存在重复或无法识别的定义",
    );
    for (const [offset, value] of lines.entries()) {
      if (!/^  \w+ /u.test(value)) continue;
      requireCondition(
        /^  \/\/\/ .+[\u3400-\u9fff]/u.test(lines[offset - 1] ?? ""),
        "可信采集字段或关系缺少中文注释",
      );
    }
    tables[table] = {
      columns,
      primaryKey: pk[2],
      indexes: Object.keys(indexDefinitions).sort(compareNames),
      foreignKeys: Object.keys(foreignKeyDefinitions).sort(compareNames),
      checks: Object.keys(checkDefinitions).sort(compareNames),
      model,
      primaryKeyFields: pk[1].split(", "),
      indexDefinitions,
      foreignKeyDefinitions,
      checkDefinitions,
      columnDefinitions,
    };
  }
  requireCondition(
    Object.keys(tables).length === 10 &&
      isDeepStrictEqual(tables, inventory) &&
      isDeepStrictEqual(tables.scada_gateway_ownership?.primaryKeyFields, [
        "tenantId",
        "projectId",
        "tagId",
      ]) &&
      isDeepStrictEqual(tables.scada_gateway_projection?.primaryKeyFields, [
        "tenantId",
        "projectId",
        "tagId",
      ]) &&
      isDeepStrictEqual(tables.scada_gateway_receipts?.primaryKeyFields, [
        "sessionId",
        "batchSequence",
      ]),
    "可信采集增量源与审核清单或固定唯一键不一致",
  );
  return {
    tables: Object.keys(tables).length,
    columns: Object.values(tables).reduce((count, table) => count + table.columns.length, 0),
    checks: Object.values(tables).reduce((count, table) => count + table.checks.length, 0),
    indexes: Object.values(tables).reduce((count, table) => count + table.indexes.length, 0),
    foreignKeys: Object.values(tables).reduce(
      (count, table) => count + table.foreignKeys.length,
      0,
    ),
  };
}

/** 固定职责预览，不是授权 SQL，不表示有效权限或实际角色已经存在。 */
export function gatewayTrustPermissionPreview(inventory) {
  const tables = Object.keys(inventory).sort(compareNames);
  requireCondition(
    tables.length === 10 && tables.every((name) => /^scada_gateway_[a-z_]+$/u.test(name)),
    "可信采集角色预览对象范围无效",
  );
  return {
    status: "PROPOSED",
    databaseAccessed: false,
    databaseWriteAdmitted: false,
    roleAttributes: [
      "NOLOGIN",
      "NOSUPERUSER",
      "NOCREATEDB",
      "NOCREATEROLE",
      "NOREPLICATION",
      "NOBYPASSRLS",
      "NOINHERIT",
    ],
    roles: [
      { role: "adui_scada_gateway_owner", duty: "仅拟议新增对象所有者，不供运行时登录" },
      { role: "adui_scada_gateway_admin", duty: "登记、映射和撤销的未来固定授权例程调用者" },
      {
        role: "adui_scada_gateway_ingest",
        duty: "围栏、挑战、会话、批次及对账的未来固定例程调用者",
      },
      { role: "adui_scada_gateway_reader", duty: "未来仅有效质量投影的固定只读例程调用者" },
    ],
    proposedObjects: tables,
    historicalDeleteAdmitted: false,
    directRuntimeTableGrants: [],
    existingObjectGrants: [],
    grants: [],
    requiredReview: [
      "例程与对象所有者分离及列级最小权限",
      "既有工程不可变版本引用和锁权限",
      "固定例程安全 search_path、PUBLIC 默认授权和角色成员",
      "实际数据库对象、隔离库身份及严格标记升级",
    ],
  };
}

/** 必须是数组且名称完整；不把缺失的必需对象清单当作空数组。 */
function matchesNamedObjects(items, expected) {
  return (
    Array.isArray(items) &&
    items.every((item) => typeof item?.name === "string") &&
    isDeepStrictEqual(items.map((item) => item.name).sort(compareNames), expected)
  );
}

/** 拒绝原表漂移、未知命名空间、额外对象与不完整的新增对象清单。 */
export function reviewGatewayTrustStorage(baseline, candidate, inventory) {
  const original = baseline?.storage?.namespaces;
  const next = candidate?.storage?.namespaces;
  requireCondition(
    baseline?.targetFamily === "sql" &&
      baseline.target === "postgres" &&
      candidate?.targetFamily === "sql" &&
      candidate.target === "postgres" &&
      baseline.storage.storageHash === freshStorageHash &&
      /^[a-f0-9]{64}$/u.test(candidate.storage?.storageHash ?? "") &&
      candidate.storage.storageHash !== freshStorageHash &&
      isDeepStrictEqual(Object.keys(original ?? {}), ["public"]) &&
      isDeepStrictEqual(Object.keys(next ?? {}), ["public"]),
    "可信采集离线契约目标或存储标识不一致",
  );
  const oldTables = original.public.entries.table;
  const newTables = next.public.entries.table;
  const expectedNames = Object.keys(inventory).sort(compareNames);
  requireCondition(
    Object.keys(oldTables).length === 12 &&
      expectedNames.length === 10 &&
      expectedNames.every(
        (name) => name.startsWith("scada_gateway_") && !Object.hasOwn(oldTables, name),
      ) &&
      isDeepStrictEqual(
        Object.keys(newTables).sort(compareNames),
        [...Object.keys(oldTables), ...expectedNames].sort(compareNames),
      ),
    "可信采集新增表清单不一致",
  );
  const unchanged = structuredClone(next);
  for (const name of expectedNames) delete unchanged.public.entries.table[name];
  requireCondition(isDeepStrictEqual(unchanged, original), "可信采集候选修改了既有存储对象");

  for (const [name, expected] of Object.entries(inventory)) {
    const table = newTables[name];
    requireCondition(
      typeof table === "object" && table !== null && !Array.isArray(table),
      "可信采集新增表字段、主键、索引、外键或约束数量不一致",
    );
    // 固定 Prisma 8 RC25 仅在存在 CHECK 时序列化 checks；缺失只代表零个约束。
    const checks = Object.hasOwn(table, "checks") ? table.checks : [];
    requireCondition(
      typeof table.columns === "object" &&
        table.columns !== null &&
        !Array.isArray(table.columns) &&
        isDeepStrictEqual(Object.keys(table.columns).sort(compareNames), expected.columns) &&
        table.primaryKey?.name === expected.primaryKey &&
        matchesNamedObjects(table.indexes, expected.indexes) &&
        matchesNamedObjects(table.foreignKeys, expected.foreignKeys) &&
        matchesNamedObjects(checks, expected.checks),
      "可信采集新增表字段、主键、索引、外键或约束数量不一致",
    );
  }
  return {
    baselineStorageHash: freshStorageHash,
    candidateStorageHash: candidate.storage.storageHash,
    addedTables: expectedNames,
    // 完整发射 JSON 留档；仅名称与数量核对不能替代原生约束语义审查。
    nativeSemanticReviewRequired: true,
  };
}

/** 注释仅作为待审查 SQL 文本；不生成或执行任何数据库命令。 */
export function reviewGatewayTrustComments(text, inventory) {
  const expected = new Set();
  for (const [name, table] of Object.entries(inventory)) {
    expected.add("TABLE " + name);
    for (const column of table.columns) expected.add("COLUMN " + name + "." + column);
    for (const index of [table.primaryKey, ...table.indexes]) expected.add("INDEX " + index);
  }
  const count = expected.size;
  for (const line of text.trimEnd().split("\n")) {
    const match = line.match(
      /^COMMENT ON (TABLE|COLUMN|INDEX) "public"\."(scada_gateway_[a-z0-9_]+)"(?:\."([a-z_][a-z0-9_]*)")? IS '([^'\\]+)';$/u,
    );
    requireCondition(match !== null, "可信采集中文注释必须为固定单行语句");
    const [, kind, name, column, comment] = match;
    requireCondition(
      (kind === "COLUMN") === Boolean(column) &&
        expected.delete(kind + " " + name + (column ? "." + column : "")) &&
        /[\u3400-\u9fff]/u.test(comment),
      "可信采集中文注释重复、缺少中文或超出新增对象",
    );
  }
  requireCondition(expected.size === 0, "可信采集中文注释覆盖不完整");
  return count;
}

const emitStages = new Set([
  "ARGUMENTS",
  "BASELINE_SOURCE",
  "CANDIDATE_SOURCE",
  "SOURCE_REVIEW",
  "CLI_RESOLUTION",
  "ARTIFACT_DIRECTORY",
  "BASELINE_PREPARE",
  "BASELINE_EMIT",
  "BASELINE_SOURCE_RECHECK",
  "BASELINE_JSON",
  "BASELINE_DECLARATION",
  "BASELINE_REVIEW",
  "CANDIDATE_PREPARE",
  "CANDIDATE_EMIT",
  "CANDIDATE_SOURCE_RECHECK",
  "CANDIDATE_JSON",
  "CANDIDATE_DECLARATION",
  "CANDIDATE_REVIEW",
  "SOURCE_RECHECK",
  "REPORT_WRITE",
]);
const emitSystemCodes = new Set([
  "ENOENT",
  "ENOTDIR",
  "EEXIST",
  "EACCES",
  "EPERM",
  "EBUSY",
  "ELOOP",
  "ENOSPC",
  "ENAMETOOLONG",
  "ETIMEDOUT",
  "ENOBUFS",
  "EINVAL",
  "EIO",
  "UNKNOWN",
]);

const emitReasonCodes = new Map([
  ["可信采集契约入口不接受额外参数", "ARGUMENTS_REJECTED"],
  ["可信采集契约文件不能包含链接", "PATH_IDENTITY_MISMATCH"],
  ["可信采集契约必须为非空 UTF-8", "INVALID_SOURCE_ENCODING"],
  ["现有十二表契约源指纹不一致", "BASELINE_SOURCE_HASH_MISMATCH"],
  ["可信采集契约源不符合十二表基准与十表增量", "SOURCE_COMPOSITION_MISMATCH"],
  ["可信采集增量源与审核清单或固定唯一键不一致", "SOURCE_INVENTORY_MISMATCH"],
  ["可信采集候选模型重复或缺少表名", "SOURCE_MODEL_MISMATCH"],
  ["可信采集候选缺少显式主键", "SOURCE_PRIMARY_KEY_MISSING"],
  ["可信采集候选存在未识别或重复的约束定义", "SOURCE_CONSTRAINT_MISMATCH"],
  ["可信采集候选字段或关系存在重复或无法识别的定义", "SOURCE_FIELD_MISMATCH"],
  ["可信采集字段或关系缺少中文注释", "SOURCE_COMMENT_MISSING"],
  ["可信采集角色预览对象范围无效", "PERMISSION_PREVIEW_SCOPE_MISMATCH"],
  ["可信采集中文注释必须为固定单行语句", "COMMENT_SYNTAX_MISMATCH"],
  ["可信采集中文注释重复、缺少中文或超出新增对象", "COMMENT_OBJECT_MISMATCH"],
  ["可信采集中文注释覆盖不完整", "COMMENT_COVERAGE_MISMATCH"],
  ["原生工具链文件不存在或包含链接", "CLI_PATH_IDENTITY_MISMATCH"],
  ["原生工具链文件必须为非空 UTF-8 原文", "CLI_MANIFEST_ENCODING_MISMATCH"],
  ["原生工具链必须使用已经验收的固定 Prisma 8 版本", "CLI_VERSION_MISMATCH"],
  ["固定 Prisma 8 CLI 入口无效", "CLI_ENTRY_INVALID"],
  ["固定 Prisma 8 CLI 入口不在包内", "CLI_ENTRY_OUTSIDE_PACKAGE"],
  ["可信采集离线目录不能包含链接", "ARTIFACT_PATH_IDENTITY_MISMATCH"],
  ["可信采集固定 Prisma 8 离线发射失败", "CLI_EMIT_FAILED"],
  ["官方发射改写了候选契约源", "EMITTED_SOURCE_CHANGED"],
  ["契约声明与 JSON 哈希标识不一致", "DECLARATION_HASH_MISMATCH"],
  ["全新原生契约存储标识或表清单不一致", "BASELINE_STORAGE_MISMATCH"],
  ["全新原生契约结构或初始中文注释指纹不一致", "BASELINE_STRUCTURE_MISMATCH"],
  ["可信采集离线契约目标或存储标识不一致", "CANDIDATE_STORAGE_MISMATCH"],
  ["可信采集新增表清单不一致", "CANDIDATE_TABLE_SET_MISMATCH"],
  ["可信采集候选修改了既有存储对象", "EXISTING_STORAGE_CHANGED"],
  ["可信采集新增表字段、主键、索引、外键或约束数量不一致", "CANDIDATE_OBJECT_MISMATCH"],
  ["离线发射期间受 Git 管理的契约原文发生变化", "REPOSITORY_SOURCE_CHANGED"],
]);

/** 只允许固定阶段、原因码、系统码与机器诊断码；不返回异常正文、路径、环境或子进程原文。 */
export function gatewayTrustEmitFailure(stage, error, diagnostics = []) {
  const code = error instanceof Error && "code" in error ? error.code : undefined;
  return {
    status: "GATEWAY_TRUST_CONTRACT_EMIT_FAILED",
    stage: emitStages.has(stage) ? stage : "UNKNOWN",
    reasonCode: error instanceof Error ? (emitReasonCodes.get(error.message) ?? null) : null,
    systemCode: typeof code === "string" && emitSystemCodes.has(code) ? code : null,
    officialDiagnosticCodes: Array.from(
      new Set(
        diagnostics.filter(
          (item) =>
            typeof item === "string" && /^[A-Z][A-Z0-9_]{0,40}\.[A-Z][A-Z0-9_]{0,80}$/u.test(item),
        ),
      ),
    ).sort(compareNames),
    databaseAccessed: false,
    databaseWriteAdmitted: false,
  };
}
