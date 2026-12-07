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
    const edge = reviewMigrationEdge(json(manifest), json(operations), from, to);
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
      manifestHash: planDigest(manifest),
      operationsHash: planDigest(operations),
      sourceHash: planDigest(source),
      snapshotHash: planDigest(contractBytes),
      declarationsHash: planDigest(declarations),
    };
  });
}
