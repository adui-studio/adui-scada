import { isDeepStrictEqual } from "node:util";

const manager = "adui_scada";
const scada = "adui_scada";
const keycloak = "adui_scada_keycloak";
const hash = (value) => typeof value === "string" && /^[a-f0-9]{64}$/u.test(value);
const compare = (left, right) => (left < right ? -1 : left > right ? 1 : 0);
const guardSql = `SELECT current_database() AS database, current_user::text AS "user",
  session_user::text AS "sessionUser", current_setting('server_version_num') AS version,
  current_setting('transaction_read_only') AS "readOnly",
  current_setting('default_transaction_read_only') AS "defaultReadOnly",
  current_setting('transaction_isolation') AS isolation,
  (SELECT system_identifier::text FROM pg_catalog.pg_control_system()) AS cluster,
  NOT pg_catalog.pg_is_in_recovery() AS primary,
  NOT EXISTS (SELECT 1 FROM pg_catalog.pg_stat_activity WHERE backend_type = 'client backend'
    AND pid <> pg_catalog.pg_backend_pid()) AS exclusive,
  pg_catalog.pg_try_advisory_xact_lock_shared(839572941652::bigint) AS locked`;

export class RestoreContractError extends Error {}

function requireMatch(condition, message) {
  if (!condition) throw new RestoreContractError(message);
}

// 只接受仓库固定目录查询及既有业务目录的唯一固定数组参数。
function bindCatalogQuery(sql, parameters) {
  requireMatch(typeof sql === "string", "权限目录查询格式无效");
  let text = sql.trim().replace(/;$/u, "");
  if (parameters !== undefined) {
    requireMatch(
      isDeepStrictEqual(parameters, [["public", "prisma_contract"]]) &&
        text.split("$1::text[]").length === 2,
      "权限目录查询参数超出固定范围",
    );
    text = text.replace("$1::text[]", "ARRAY['public','prisma_contract']::text[]");
  }
  requireMatch(
    /^(SELECT|WITH)\s/u.test(text) && !text.includes(";") && !/\$[0-9]/u.test(text),
    "权限目录仅允许固定只读查询",
  );
  return text;
}

const wrap = (sql) =>
  "SELECT COALESCE(json_agg(row_to_json(q)), '[]'::json)::text FROM (" + sql + ") q;";
const ordered = (rows) => rows.map((row) => JSON.stringify(row)).sort(compare);

/** 首轮仅收集查询计划，整批在同一个只读事务内复验一致才返回证据。 */
export function createCatalogSnapshot({ database, cluster, execute }) {
  requireMatch(
    [scada, keycloak].includes(database) &&
      typeof cluster === "string" &&
      /^[1-9][0-9]{0,19}$/u.test(cluster) &&
      typeof execute === "function",
    "权限目录快照身份无效",
  );
  const expected = [
    {
      database,
      user: manager,
      sessionUser: manager,
      version: "190000",
      readOnly: "on",
      defaultReadOnly: "on",
      isolation: "repeatable read",
      cluster,
      primary: true,
      exclusive: true,
      locked: true,
    },
  ];
  const records = [];
  let sealed = false;
  function read(statements) {
    const script = [
      "BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;",
      wrap(guardSql),
      ...statements.map(wrap),
      "SELECT pg_catalog.pg_stat_clear_snapshot();",
      wrap(guardSql),
      "ROLLBACK;",
      "",
    ].join("\n");
    requireMatch(script.length <= 1024 * 1024, "权限目录快照查询超限");
    let result;
    try {
      const output = execute(script);
      requireMatch(
        typeof output === "string" && output.length <= 16 * 1024 * 1024,
        "权限目录输出超限",
      );
      result = output
        .split(/\r?\n/u)
        .filter((line) => line.trim() !== "")
        .map((line) => JSON.parse(line));
    } catch {
      throw new RestoreContractError("权限目录只读事务执行或解析失败，内部诊断已脱敏");
    }
    requireMatch(
      result.length === statements.length + 2 &&
        result.every((rows) => Array.isArray(rows) && rows.length <= 20000) &&
        isDeepStrictEqual(result[0], expected) &&
        isDeepStrictEqual(result.at(-1), expected),
      "权限目录事务身份、维护锁或独占会话不一致",
    );
    return result.slice(1, -1);
  }
  function query(sql, parameters) {
    requireMatch(!sealed && records.length < 32, "权限目录查询计划已结束或超限");
    const statement = bindCatalogQuery(sql, parameters);
    const [rows] = read([statement]);
    records.push({ statement, rows });
    return { rows };
  }
  return {
    client: { query },
    query: (_step, sql) => query(sql),
    confirm() {
      requireMatch(!sealed && records.length > 0, "权限目录快照未采集或已复验");
      sealed = true;
      const actual = read(records.map((record) => record.statement));
      requireMatch(
        records.every((record, index) =>
          isDeepStrictEqual(ordered(record.rows), ordered(actual[index])),
        ),
        "权限目录整批事务复验发生变化",
      );
      return records.length;
    },
  };
}

/** 只比较已由原所有权模块核验的对象图；TOAST 物理名称与 OID 不作为逻辑名称。 */
export function logicalKeycloakGraph(inventory) {
  const parentKinds = {
    index: "table",
    toast: "table",
    toastIndex: "toast",
    rowType: "table",
    arrayType: "rowType",
  };
  requireMatch(Array.isArray(inventory) && inventory.length > 0, "Keycloak 逻辑对象图为空");
  const byId = new Map(inventory.map((row) => [row.kind + ":" + row.oid, row]));
  requireMatch(byId.size === inventory.length, "Keycloak 逻辑对象标识重复");
  function key(row) {
    const parentKind = parentKinds[row.kind];
    requireMatch(row.kind === "table" || parentKind, "Keycloak 逻辑对象类型无效");
    const parent = parentKind ? byId.get(parentKind + ":" + row.parent) : null;
    requireMatch(parentKind ? parent : row.parent === null, "Keycloak 逻辑对象依赖缺失");
    const name = ["toast", "toastIndex"].includes(row.kind) ? null : row.name;
    return JSON.stringify([row.kind, name, row.owner, row.clean, parent ? key(parent) : null]);
  }
  const graph = inventory.map(key).sort(compare);
  requireMatch(new Set(graph).size === graph.length, "Keycloak 逻辑对象图重复");
  return graph;
}

// 投影可能包含重复名称或父对象，必须按多重集合统计，不输出任何目录原值。
function countGraphDifferences(source, target) {
  const counts = new Map();
  for (const entry of source) counts.set(entry, (counts.get(entry) ?? 0) + 1);
  for (const entry of target) counts.set(entry, (counts.get(entry) ?? 0) - 1);
  let sourceOnly = 0;
  let targetOnly = 0;
  for (const count of counts.values()) {
    sourceOnly += Math.max(count, 0);
    targetOnly += Math.max(-count, 0);
  }
  return { sourceOnly, targetOnly };
}

function describeGraphDifferences(source, target) {
  const project = (entries, field) => entries.map((entry) => JSON.parse(entry)[field]);
  return ["table", "index", "toast", "toastIndex", "rowType", "arrayType"].map((kind) => {
    const prefix = '["' + kind + '",';
    const left = source.filter((entry) => entry.startsWith(prefix));
    const right = target.filter((entry) => entry.startsWith(prefix));
    const names = ["toast", "toastIndex"].includes(kind)
      ? null
      : countGraphDifferences(project(left, 1), project(right, 1));
    const parents =
      kind === "table" ? null : countGraphDifferences(project(left, 4), project(right, 4));
    return {
      kind,
      sourceCount: left.length,
      targetCount: right.length,
      graph: countGraphDifferences(left, right),
      names,
      parents,
    };
  });
}

/** 复用原安装后的权限契约；目标使用自身集群与对象标识，原审批指纹不改写。 */
export async function verifyRestoredCatalogContract(
  { sourceCluster, targetCluster, values, port, execute },
  helpers,
) {
  requireMatch(sourceCluster !== targetCluster, "原库与目标集群身份必须不同");
  const snapshot = (side, database, cluster) =>
    createCatalogSnapshot({
      database,
      cluster,
      execute: (sql) => execute(side, database, sql),
    });
  const sourceScada = snapshot("source", scada, sourceCluster);
  const sourceKeycloak = snapshot("source", keycloak, sourceCluster);
  const targetScada = snapshot("target", scada, targetCluster);
  const targetKeycloak = snapshot("target", keycloak, targetCluster);
  const sourceIdentity = { version: "190000", systemIdentifier: sourceCluster };
  const targetIdentity = { version: "190000", systemIdentifier: targetCluster };
  const markerSql =
    "SELECT core_hash::text AS hash FROM prisma_contract.marker WHERE space = 'app'";
  let stage = "存储标记";
  try {
    const sourceMarker = sourceScada.client.query(markerSql).rows;
    requireMatch(sourceMarker.length === 1 && hash(sourceMarker[0]?.hash), "原库存储标记格式无效");
    const storageHash = sourceMarker[0].hash;
    requireMatch(
      isDeepStrictEqual(targetScada.client.query(markerSql).rows, sourceMarker),
      "目标存储标记不一致",
    );
    const sourceContext = {
      identity: sourceIdentity,
      storageHash,
      isolationFingerprint: values.get("isolation-fingerprint"),
    };
    stage = "原库 Keycloak 候选";
    const original = await helpers.readInstalledCandidate(sourceKeycloak.query, sourceContext);
    requireMatch(
      original.report.planFingerprint === values.get("keycloak-plan-fingerprint"),
      "原库 Keycloak 候选指纹不一致",
    );
    stage = "目标身份与业务目录";
    await helpers.verifyIdentity(targetScada.client, scada, targetIdentity);
    await helpers.verifyIdentity(targetKeycloak.client, keycloak, targetIdentity);
    await helpers.readBusinessDirectory(targetScada.client, targetIdentity, storageHash, true);
    stage = "目标全集群隔离";
    const isolation = helpers.reviewIsolation(
      await helpers.readIsolation(targetScada.query, "b4-installed"),
      targetIdentity,
      storageHash,
    );
    const targetContext = {
      identity: targetIdentity,
      storageHash,
      isolationFingerprint: isolation.planFingerprint,
    };
    stage = "目标 Keycloak 对象图";
    const candidate = await helpers.readInstalledCandidate(targetKeycloak.query, targetContext);
    const sourceGraph = logicalKeycloakGraph(original.inventory);
    const targetGraph = logicalKeycloakGraph(candidate.inventory);
    if (!isDeepStrictEqual(sourceGraph, targetGraph)) {
      // 两侧目录必须分别整批复验；任一失败则不公开未经复验的差异计数。
      let confirmed = true;
      for (const entry of [sourceKeycloak, targetKeycloak]) {
        try {
          entry.confirm();
        } catch {
          confirmed = false;
        }
      }
      requireMatch(confirmed, "恢复库 Keycloak 逻辑对象图不一致；差异证据未通过只读复验");
      throw new RestoreContractError(
        "恢复库 Keycloak 逻辑对象图不一致；差异计数：" +
          JSON.stringify(describeGraphDifferences(sourceGraph, targetGraph)),
      );
    }
    stage = "目标双库权限与例程";
    const reviewed = await helpers.verifyCompleted({
      scadaQuery: targetScada.query,
      keycloakQuery: targetKeycloak.query,
      context: targetContext,
      port,
      expectedKeycloakPlanFingerprint: candidate.report.planFingerprint,
    });
    requireMatch(
      reviewed.status === "B4_DUAL_CATALOG_PROJECTION_MATCHED" &&
        reviewed.scada.baseCatalogFingerprint === values.get("scada-catalog-fingerprint") &&
        reviewed.scada.installedCatalogMatched === true &&
        reviewed.keycloak.ownerProjectionMatched === true &&
        reviewed.keycloak.rolePrivilegesMatched === true &&
        reviewed.databaseWritten === false &&
        reviewed.admissionPassed === false,
      "恢复库双库权限契约不一致",
    );
    await helpers.verifyIdentity(targetScada.client, scada, targetIdentity);
    await helpers.verifyIdentity(targetKeycloak.client, keycloak, targetIdentity);
    stage = "四组只读目录快照";
    const snapshotQueryCounts = [sourceScada, sourceKeycloak, targetScada, targetKeycloak].map(
      (entry) => entry.confirm(),
    );
    return {
      status: "B4_RESTORED_PERMISSION_CATALOG_MATCHED",
      snapshotQueryCounts,
      targetIsolationFingerprint: isolation.planFingerprint,
      targetScadaCatalogFingerprint: reviewed.scada.baseCatalogFingerprint,
      targetKeycloakPlanFingerprint: candidate.report.planFingerprint,
      targetKeycloakCatalogFingerprint: reviewed.keycloak.catalogFingerprint,
      targetDualCatalogFingerprint: reviewed.catalogFingerprint,
      keycloakLogicalObjectGraphMatched: true,
      targetNativeStrictVerificationExecuted: false,
      crossDatabaseAtomicSnapshotVerified: false,
      databaseWritten: false,
      runtimeLoginAllowed: false,
      rowAuthorizationVerified: false,
      schemaEvolutionVerified: false,
      admissionPassed: false,
    };
  } catch (error) {
    const detail =
      error instanceof RestoreContractError ? "；" + error.message : "，内部诊断已脱敏";
    throw new RestoreContractError("恢复权限契约" + stage + "失败" + detail);
  }
}
