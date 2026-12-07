import { createHash } from "node:crypto";
import { lstatSync, readdirSync, realpathSync } from "node:fs";
import { join } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { readBoundedPlanFile } from "./gateway-trust-plan-review.mjs";

function compareNames(left, right) {
  return left < right ? -1 : left > right ? 1 : 0;
}

function requireCondition(condition, message) {
  if (!condition) throw new Error(message);
}

function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(
      Object.keys(value)
        .sort(compareNames)
        .map((key) => [key, canonical(value[key])]),
    );
  }
  return value;
}

export function planDigest(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

/** 按固定 ORM RC25 的双部分哈希算法复算；不代表操作语义已批准。 */
export function migrationPackageHash(metadata, operations) {
  const envelope = { ...metadata };
  delete envelope.migrationHash;
  return planDigest(
    JSON.stringify(
      [envelope, operations].map((value) => planDigest(JSON.stringify(canonical(value)))),
    ),
  );
}

/** 仅核查迁移边、内容完整性和操作类别；完整 SQL 语义仍须独立审查。 */
export function reviewMigrationEdge(metadata, operations, from, to) {
  requireCondition(
    isDeepStrictEqual(Object.keys(metadata).sort(compareNames), [
      "createdAt",
      "from",
      "migrationHash",
      "providedInvariants",
      "to",
    ]) &&
      metadata.from === from &&
      metadata.to === to &&
      typeof metadata.createdAt === "string" &&
      isDeepStrictEqual(metadata.providedInvariants, []) &&
      typeof metadata.migrationHash === "string" &&
      /^[a-f0-9]{64}$/u.test(metadata.migrationHash),
    "可信采集迁移包起止指纹或清单无效",
  );
  requireCondition(
    Array.isArray(operations) &&
      operations.length > 0 &&
      operations.every(
        (op) =>
          typeof op?.id === "string" &&
          op.id.length > 0 &&
          typeof op.label === "string" &&
          op.label.length > 0 &&
          op.operationClass === "additive" &&
          !Object.hasOwn(op, "invariantId"),
      ),
    "可信采集迁移包存在空操作、非新增操作或数据变换",
  );
  requireCondition(
    migrationPackageHash(metadata, operations) === metadata.migrationHash,
    "可信采集迁移包内容指纹不一致",
  );
  return { from, to, migrationHash: metadata.migrationHash, operationCount: operations.length };
}

function deltaIdentifier(name) {
  requireCondition(
    typeof name === "string" && /^[a-z_][a-z0-9_]*$/u.test(name),
    "可信采集增量迁移存在非预期物理标识",
  );
  return '"' + name + '"';
}

function deltaQualified(name) {
  return '"public".' + deltaIdentifier(name);
}

function deltaColumns(columns) {
  requireCondition(Array.isArray(columns) && columns.length > 0, "可信采集增量迁移列清单无效");
  return columns.map(deltaIdentifier).join(", ");
}

function deltaStep(step) {
  return (
    step !== null &&
    typeof step === "object" &&
    !Array.isArray(step) &&
    Object.keys(step).every((key) =>
      ["description", "sql", "params", "expectation"].includes(key),
    ) &&
    typeof step.description === "string" &&
    step.description.length > 0 &&
    typeof step.sql === "string" &&
    step.sql.length > 0 &&
    (!Object.hasOwn(step, "params") || Array.isArray(step.params))
  );
}

/** 仅核对批准增量的对象、依赖及索引/外键 SQL；建表内容和检查查询须独立复审。 */
export function reviewDeltaOperationScope(operations, baseline, candidate) {
  const original = baseline.storage.namespaces;
  const next = candidate.storage.namespaces;
  const oldTables = original.public.entries.table;
  const newTables = next.public.entries.table;
  const added = Object.keys(newTables).filter((name) => !Object.hasOwn(oldTables, name));
  const preserved = {
    ...next,
    public: {
      ...next.public,
      entries: {
        ...next.public.entries,
        table: Object.fromEntries(Object.keys(oldTables).map((name) => [name, newTables[name]])),
      },
    },
  };
  requireCondition(
    added.length > 0 &&
      added.every((name) => /^scada_gateway_[a-z_]+$/u.test(name)) &&
      isDeepStrictEqual(original, preserved),
    "可信采集增量迁移契约范围不一致",
  );
  const expected = new Map();
  function register(kind, table, name, label, sql, dependencies) {
    const id = kind === "table" ? "table." + table : kind + "." + table + "." + name;
    requireCondition(!expected.has(id), "可信采集增量迁移对象标识重复");
    expected.set(id, {
      target: {
        id: "postgres",
        details: {
          schema: "public",
          objectType: kind,
          name,
          ...(kind === "table" ? {} : { table }),
        },
      },
      label,
      sql,
      dependencies,
    });
  }
  for (const name of added) {
    const table = newTables[name];
    const qualified = deltaQualified(name);
    requireCondition(
      Array.isArray(table.uniques) && table.uniques.length === 0,
      "可信采集增量迁移存在未审阅的独立唯一约束",
    );
    register("table", name, name, 'Create table "' + name + '"', null, []);
    for (const index of table.indexes) {
      requireCondition(
        typeof index.unique === "boolean" &&
          !Object.hasOwn(index, "expression") &&
          !Object.hasOwn(index, "where") &&
          (!Object.hasOwn(index, "type") || index.type === "btree") &&
          (!Object.hasOwn(index, "options") || isDeepStrictEqual(index.options, {})),
        "可信采集增量迁移索引形状超出批准范围",
      );
      const sql =
        (index.unique ? "CREATE UNIQUE INDEX " : "CREATE INDEX ") +
        deltaIdentifier(index.name) +
        " ON " +
        qualified +
        (index.type === "btree" ? ' USING "btree"' : "") +
        " (" +
        deltaColumns(index.columns) +
        ")";
      register(
        "index",
        name,
        index.name,
        'Create index "' + index.name + '" on "' + name + '"',
        sql,
        ["table." + name],
      );
    }
    for (const fk of table.foreignKeys) {
      const target = newTables[fk.target.tableName];
      requireCondition(
        fk.source.namespaceId === "public" &&
          fk.source.tableName === name &&
          fk.target.namespaceId === "public" &&
          !Object.hasOwn(fk.target, "spaceId") &&
          fk.onDelete === "restrict" &&
          fk.onUpdate === "restrict" &&
          target !== undefined,
        "可信采集增量迁移外键作用域无效",
      );
      const dependencies = ["table." + name];
      if (added.includes(fk.target.tableName)) {
        dependencies.push("table." + fk.target.tableName);
        if (!isDeepStrictEqual(target.primaryKey?.columns, fk.target.columns)) {
          const keys = target.indexes.filter(
            (index) => index.unique && isDeepStrictEqual(index.columns, fk.target.columns),
          );
          requireCondition(keys.length > 0, "可信采集增量迁移外键缺少目标唯一键");
          for (const key of keys) {
            dependencies.push("index." + fk.target.tableName + "." + key.name);
          }
        }
      }
      const sql = [
        "ALTER TABLE " + qualified,
        "ADD CONSTRAINT " + deltaIdentifier(fk.name),
        "FOREIGN KEY (" + deltaColumns(fk.source.columns) + ")",
        "REFERENCES " +
          deltaQualified(fk.target.tableName) +
          " (" +
          deltaColumns(fk.target.columns) +
          ")",
        "ON DELETE RESTRICT",
        "ON UPDATE RESTRICT",
      ].join("\n");
      register(
        "foreignKey",
        name,
        fk.name,
        'Add foreign key "' + fk.name + '" on "' + name + '"',
        sql,
        dependencies,
      );
    }
  }
  requireCondition(
    Array.isArray(operations) && operations.length === expected.size,
    "可信采集增量迁移操作数量不一致",
  );
  const seen = new Set();
  let indexSqlCount = 0;
  let foreignKeySqlCount = 0;
  for (const op of operations) {
    const planned = expected.get(op?.id);
    requireCondition(
      planned !== undefined &&
        !seen.has(op.id) &&
        Object.keys(op).every((key) =>
          [
            "id",
            "label",
            "summary",
            "operationClass",
            "target",
            "precheck",
            "execute",
            "postcheck",
          ].includes(key),
        ) &&
        op.operationClass === "additive" &&
        op.label === planned.label &&
        isDeepStrictEqual(op.target, planned.target),
      "可信采集增量迁移操作目标不一致或重复",
    );
    requireCondition(
      planned.dependencies.every((id) => seen.has(id)),
      "可信采集增量迁移依赖顺序不一致",
    );
    requireCondition(
      [op.precheck, op.execute, op.postcheck].every(
        (steps) => Array.isArray(steps) && steps.length === 1 && deltaStep(steps[0]),
      ) &&
        (!Object.hasOwn(op.execute[0], "params") || op.execute[0].params.length === 0) &&
        !Object.hasOwn(op.execute[0], "expectation"),
      "可信采集增量迁移步骤形状不一致",
    );
    const sql = op.execute[0].sql;
    if (planned.sql === null) {
      const prefix = "CREATE TABLE " + deltaQualified(op.target.details.name);
      requireCondition(
        sql.startsWith(prefix) &&
          sql.slice(prefix.length).trimStart().startsWith("(") &&
          sql.endsWith(")") &&
          !sql.includes(";"),
        "可信采集增量迁移建表入口不一致",
      );
    } else {
      requireCondition(sql === planned.sql, "可信采集增量迁移索引或外键 SQL 不一致");
      if (op.target.details.objectType === "index") indexSqlCount += 1;
      else foreignKeySqlCount += 1;
    }
    seen.add(op.id);
  }
  return {
    tableCount: added.length,
    operationCount: seen.size,
    indexSqlCount,
    foreignKeySqlCount,
    tableDdlReviewRequired: true,
    prePostcheckReviewRequired: true,
  };
}

function entries(path) {
  requireCondition(
    lstatSync(path, { throwIfNoEntry: false })?.isDirectory() && realpathSync(path) === path,
    "可信采集迁移包目录身份无效",
  );
  return readdirSync(path).sort(compareNames);
}

function requireEntries(path, expected) {
  requireCondition(
    isDeepStrictEqual(entries(path), [...expected].sort(compareNames)),
    "可信采集迁移包存在缺失或非预期文件",
  );
}

function json(bytes) {
  return JSON.parse(bytes.toString("utf8"));
}

/** 仅接受一个基线边或精确两条边，禁止 refs、额外空间和额外快照。 */
export function reviewMigrationGraph(directory, baseline, candidate) {
  requireEntries(directory, ["app", "snapshots"]);
  const app = join(directory, "app");
  const names = entries(app);
  if (names.includes("refs")) requireEntries(join(app, "refs"), []);
  const packages = names.filter((name) => name !== "refs");
  const targets = candidate ? [baseline, candidate] : [baseline];
  requireCondition(packages.length === targets.length, "可信采集迁移包边数不一致");
  const hashes = targets.map((contract) => contract.storage.storageHash);
  const snapshots = join(directory, "snapshots");
  requireEntries(snapshots, hashes);
  return targets.map((contract, index) => {
    const to = hashes[index];
    const from = index === 0 ? null : hashes[index - 1];
    const suffix = index === 0 ? "_gateway_trust_baseline" : "_gateway_trust_delta";
    const matches = packages.filter(
      (name) => /^\d{8}T\d{4}_/u.test(name) && name === name.slice(0, 13) + suffix,
    );
    requireCondition(matches.length === 1, "可信采集迁移包名称无效");
    const name = matches[0];
    const path = join(app, name);
    requireEntries(path, ["migration.json", "ops.json", "migration.ts"]);
    const manifest = readBoundedPlanFile(join(path, "migration.json"));
    const operations = readBoundedPlanFile(join(path, "ops.json"));
    const source = readBoundedPlanFile(join(path, "migration.ts"));
    requireCondition(
      !/\b(?:placeholder|rawSql|dataTransform)\s*\(/u.test(source.toString("utf8")),
      "可信采集迁移包源码存在未允许的操作入口",
    );
    const parsedOperations = json(operations);
    const edge = reviewMigrationEdge(json(manifest), parsedOperations, from, to);
    const deltaScope =
      index === 0
        ? {}
        : { deltaScope: reviewDeltaOperationScope(parsedOperations, baseline, contract) };
    const snapshot = join(snapshots, to);
    requireEntries(snapshot, ["contract.json", "contract.d.ts"]);
    const contractBytes = readBoundedPlanFile(join(snapshot, "contract.json"));
    const declarations = readBoundedPlanFile(join(snapshot, "contract.d.ts"));
    requireCondition(
      isDeepStrictEqual(json(contractBytes), contract),
      "可信采集迁移包快照与已审阅契约不一致",
    );
    return {
      name,
      ...edge,
      ...deltaScope,
      manifestHash: planDigest(manifest),
      operationsHash: planDigest(operations),
      sourceHash: planDigest(source),
      snapshotHash: planDigest(contractBytes),
      declarationsHash: planDigest(declarations),
    };
  });
}
