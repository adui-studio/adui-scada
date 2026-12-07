import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import {
  migrationPackageHash,
  reviewMigrationEdge,
  reviewMigrationGraph,
} from "./gateway-trust-plan-package.mjs";

const baseline = { storage: { storageHash: "a".repeat(64) }, target: "postgres" };
const candidate = { storage: { storageHash: "b".repeat(64) }, target: "postgres" };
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
  writeFileSync(join(path, "migration.json"), JSON.stringify(manifest(from, hash)));
  writeFileSync(join(path, "ops.json"), JSON.stringify(operations));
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
    writeFileSync(join(snapshot, "contract.json"), JSON.stringify({ ...candidate, target: "sqlite" }));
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
