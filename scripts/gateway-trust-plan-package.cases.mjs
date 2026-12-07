import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import {
  migrationPackageHash,
  reviewDeltaOperationScope,
  reviewMigrationEdge,
  reviewMigrationGraph,
} from "./gateway-trust-plan-package.mjs";

function fixtureContract(hash, tables) {
  return {
    storage: {
      storageHash: hash,
      namespaces: { public: { entries: { table: tables } } },
    },
    target: "postgres",
  };
}

function deltaFixture() {
  const old = {
    columns: {},
    primaryKey: { columns: ["id"] },
    indexes: [],
    foreignKeys: [],
    uniques: [],
  };
  const base = fixtureContract("a".repeat(64), { scada_project: old });
  const parent = "scada_gateway_parent";
  const child = "scada_gateway_child";
  const index = "scada_gateway_parent_scope_key";
  const foreignKey = "scada_gateway_child_parent_fk";
  const key = { name: index, columns: ["scope", "id"], unique: true };
  const fk = {
    name: foreignKey,
    source: { namespaceId: "public", tableName: child, columns: ["scope", "parent_id"] },
    target: { namespaceId: "public", tableName: parent, columns: ["scope", "id"] },
    onDelete: "restrict",
    onUpdate: "restrict",
  };
  const next = fixtureContract("b".repeat(64), {
    scada_project: JSON.parse(JSON.stringify(old)),
    [parent]: { ...old, indexes: [key] },
    [child]: { ...old, foreignKeys: [fk] },
  });
  function op(kind, table, name, label, sql) {
    const step = (description, statement) => ({ description, sql: statement, params: [] });
    return {
      id: kind === "table" ? "table." + table : kind + "." + table + "." + name,
      label,
      operationClass: "additive",
      target: {
        id: "postgres",
        details: {
          schema: "public",
          objectType: kind,
          name,
          ...(kind === "table" ? {} : { table }),
        },
      },
      precheck: [step("前置检查替身", "SELECT 1")],
      execute: [step("执行步骤替身", sql)],
      postcheck: [step("后置检查替身", "SELECT 1")],
    };
  }
  const ops = [
    op(
      "table",
      parent,
      parent,
      'Create table "' + parent + '"',
      'CREATE TABLE "public"."scada_gateway_parent" ("id" bigint)',
    ),
    op(
      "table",
      child,
      child,
      'Create table "' + child + '"',
      'CREATE TABLE "public"."scada_gateway_child" ("id" bigint)',
    ),
    op(
      "index",
      parent,
      index,
      'Create index "' + index + '" on "' + parent + '"',
      'CREATE UNIQUE INDEX "scada_gateway_parent_scope_key" ON "public"."scada_gateway_parent" ("scope", "id")',
    ),
    op(
      "foreignKey",
      child,
      foreignKey,
      'Add foreign key "' + foreignKey + '" on "' + child + '"',
      [
        'ALTER TABLE "public"."scada_gateway_child"',
        'ADD CONSTRAINT "scada_gateway_child_parent_fk"',
        'FOREIGN KEY ("scope", "parent_id")',
        'REFERENCES "public"."scada_gateway_parent" ("scope", "id")',
        "ON DELETE RESTRICT",
        "ON UPDATE RESTRICT",
      ].join("\n"),
    ),
  ];
  return { base, next, ops };
}

const { base: baseline, next: candidate, ops: deltaOperations } = deltaFixture();
const operations = [{ id: "table.test", label: "测试新增对象", operationClass: "additive" }];

function manifest(from, to, ops = operations) {
  const metadata = { from, to, createdAt: "2026-12-07T00:00:00.000Z", providedInvariants: [] };
  return { ...metadata, migrationHash: migrationPackageHash(metadata, ops) };
}

void test("原生迁移包内容哈希保留操作数组顺序并忽略对象键顺序", () => {
  const metadata = manifest(null, baseline.storage.storageHash);
  assert.equal(migrationPackageHash(metadata, operations), metadata.migrationHash);
  const first = { a: 1, b: 2 };
  const second = { b: 2, a: 1 };
  assert.equal(migrationPackageHash(metadata, [first]), migrationPackageHash(metadata, [second]));
  assert.notEqual(
    migrationPackageHash(metadata, [first, second, 3]),
    migrationPackageHash(metadata, [3, first, second]),
  );
});

void test("只接受明确起点与终点的新增迁移包", () => {
  const from = baseline.storage.storageHash;
  const to = candidate.storage.storageHash;
  const metadata = manifest(from, to);
  assert.equal(reviewMigrationEdge(metadata, operations, from, to).operationCount, 1);
  assert.throws(() => reviewMigrationEdge(metadata, operations, null, to), /起止指纹/u);
  assert.throws(() => reviewMigrationEdge(metadata, operations, from, from), /起止指纹/u);
  assert.throws(
    () => reviewMigrationEdge(metadata, [{ ...operations[0], label: "改写" }], from, to),
    /内容指纹/u,
  );
});

void test("即使重新计算哈希仍拒绝非新增、空操作及数据变换", () => {
  const from = baseline.storage.storageHash;
  const to = candidate.storage.storageHash;
  for (const ops of [
    [],
    ...["widening", "destructive", "data"].map((operationClass) => [
      { ...operations[0], operationClass },
    ]),
    [{ ...operations[0], invariantId: "test" }],
  ]) {
    assert.throws(
      () => reviewMigrationEdge(manifest(from, to, ops), ops, from, to),
      /空操作、非新增操作/u,
    );
  }
});

function writePackage(root, contract, from, suffix) {
  const hash = contract.storage.storageHash;
  const path = join(root, "app", "20261207T0000_" + suffix);
  const snapshot = join(root, "snapshots", hash);
  mkdirSync(path, { recursive: true });
  mkdirSync(snapshot, { recursive: true });
  const ops = from === null ? operations : deltaOperations;
  writeFileSync(join(path, "migration.json"), JSON.stringify(manifest(from, hash, ops)));
  writeFileSync(join(path, "ops.json"), JSON.stringify(ops));
  writeFileSync(join(path, "migration.ts"), "// 离线测试替身\n");
  writeFileSync(join(snapshot, "contract.json"), JSON.stringify(contract));
  writeFileSync(join(snapshot, "contract.d.ts"), "// 离线测试替身\n");
  return { path, snapshot };
}

void test("隔离迁移图只接受基线及显式增量两条边，拒绝快照漂移和未知文件", () => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "gateway-plan-graph-")));
  try {
    writePackage(root, baseline, null, "gateway_trust_baseline");
    const before = reviewMigrationGraph(root, baseline);
    const { path, snapshot } = writePackage(
      root,
      candidate,
      baseline.storage.storageHash,
      "gateway_trust_delta",
    );
    assert.deepEqual(reviewMigrationGraph(root, baseline, candidate)[0], before[0]);
    writeFileSync(
      join(snapshot, "contract.json"),
      JSON.stringify({ ...candidate, target: "sqlite" }),
    );
    assert.throws(() => reviewMigrationGraph(root, baseline, candidate), /快照/u);
    writeFileSync(join(snapshot, "contract.json"), JSON.stringify(candidate));
    writeFileSync(join(path, "extra.sql"), "SELECT 1;");
    assert.throws(() => reviewMigrationGraph(root, baseline, candidate), /非预期文件/u);
    rmSync(join(path, "extra.sql"));
    writeFileSync(join(path, "migration.ts"), "placeholder('test');");
    assert.throws(() => reviewMigrationGraph(root, baseline, candidate), /未允许的操作入口/u);
    writeFileSync(join(path, "migration.ts"), "// 离线测试替身\n");
    mkdirSync(join(root, "app", "refs"));
    writeFileSync(join(root, "app", "refs", "db.json"), "{}");
    assert.throws(() => reviewMigrationGraph(root, baseline, candidate), /非预期文件/u);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

void test("可信采集增量范围按 RC25 内联主键和 CHECK 的方式计数", () => {
  const { base, next, ops } = deltaFixture();
  assert.deepEqual(reviewDeltaOperationScope(ops, base, next), {
    tableCount: 2,
    operationCount: 4,
    indexSqlCount: 1,
    foreignKeySqlCount: 1,
    tableDdlReviewRequired: true,
    prePostcheckReviewRequired: true,
  });
});

void test("可信采集增量拒绝数量相等的替换、重复和原表漂移", () => {
  const { base, next, ops } = deltaFixture();
  const duplicate = [ops[0], ops[0], ...ops.slice(2)];
  assert.throws(() => reviewDeltaOperationScope(duplicate, base, next), /目标不一致或重复/u);
  const wrong = JSON.parse(JSON.stringify(ops));
  wrong[0].target.details.schema = "other";
  assert.throws(() => reviewDeltaOperationScope(wrong, base, next), /目标不一致/u);
  const replaced = JSON.parse(JSON.stringify(ops));
  replaced[0].id = "table.scada_project";
  assert.throws(() => reviewDeltaOperationScope(replaced, base, next), /目标不一致/u);
  assert.throws(() => reviewDeltaOperationScope(ops.slice(1), base, next), /操作数量/u);
  const changed = JSON.parse(JSON.stringify(next));
  changed.storage.namespaces.public.entries.table.scada_project.columns.extra = {};
  assert.throws(() => reviewDeltaOperationScope(ops, base, changed), /契约范围/u);
});

void test("可信采集增量拒绝唯一索引、列顺序和外键动作或目标列漂移", () => {
  const { base, next, ops } = deltaFixture();
  for (const [position, before, after] of [
    [2, "CREATE UNIQUE", "CREATE"],
    [2, '("scope", "id")', '("id", "scope")'],
    [3, "ON DELETE RESTRICT", "ON DELETE CASCADE"],
    [3, '("scope", "id")', '("id", "scope")'],
  ]) {
    assert.equal(typeof position, "number");
    assert.equal(typeof before, "string");
    assert.equal(typeof after, "string");
    const changed = JSON.parse(JSON.stringify(ops));
    changed[position].execute[0].sql = changed[position].execute[0].sql.replace(before, after);
    assert.throws(() => reviewDeltaOperationScope(changed, base, next), /索引或外键 SQL/u);
  }
});

void test("可信采集增量拒绝表和目标唯一索引未建立时的外键", () => {
  const { base, next, ops } = deltaFixture();
  assert.throws(
    () => reviewDeltaOperationScope([ops[0], ops[1], ops[3], ops[2]], base, next),
    /依赖顺序/u,
  );
  assert.throws(
    () => reviewDeltaOperationScope([ops[2], ops[0], ops[1], ops[3]], base, next),
    /依赖顺序/u,
  );
});

void test("可信采集增量拒绝附加执行步骤、参数和伪装建表入口", () => {
  const { base, next, ops } = deltaFixture();
  const extra = JSON.parse(JSON.stringify(ops));
  extra[0].execute.push(extra[0].execute[0]);
  assert.throws(() => reviewDeltaOperationScope(extra, base, next), /步骤形状/u);
  const params = JSON.parse(JSON.stringify(ops));
  params[0].execute[0].params = ["unexpected"];
  assert.throws(() => reviewDeltaOperationScope(params, base, next), /步骤形状/u);
  const invalid = JSON.parse(JSON.stringify(ops));
  invalid[0].execute[0].sql = 'DROP TABLE "public"."scada_project"';
  assert.throws(() => reviewDeltaOperationScope(invalid, base, next), /建表入口/u);
  const multi = JSON.parse(JSON.stringify(ops));
  multi[0].execute[0].sql += '; DROP TABLE "public"."scada_project"';
  assert.throws(() => reviewDeltaOperationScope(multi, base, next), /建表入口/u);
});
