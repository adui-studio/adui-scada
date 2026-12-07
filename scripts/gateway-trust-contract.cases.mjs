import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { freshStorageHash } from "./prisma8-fresh-install.mjs";
import {
  composeGatewayTrustContract,
  gatewayTrustEmitFailure,
  gatewayTrustPermissionPreview,
  reviewGatewayTrustComments,
  reviewGatewayTrustSource,
  reviewGatewayTrustStorage,
} from "./gateway-trust-contract-review.mjs";

const read = (name) =>
  readFileSync(new URL("../apps/server/prisma/" + name, import.meta.url), "utf8");
const baselineSource = read("contract.prisma");
const fragment = read("gateway-trust.prisma");
const comments = read("gateway-trust-comments.sql");
const inventory = JSON.parse(read("gateway-trust-inventory.json"));

/** 仅构造已知原生对象形状的替身，不表示实际 Prisma 发射或数据库验证。 */
function fixture() {
  const table = Object.fromEntries(
    Array.from({ length: 12 }, (_, index) => [
      "scada_baseline_" + index,
      { columns: { id: { nullable: false } } },
    ]),
  );
  const baseline = {
    targetFamily: "sql",
    target: "postgres",
    storage: { storageHash: freshStorageHash, namespaces: { public: { entries: { table } } } },
  };
  const candidate = structuredClone(baseline);
  candidate.storage.storageHash = "a".repeat(64);
  Object.assign(
    candidate.storage.namespaces.public.entries.table,
    Object.fromEntries(
      Object.entries(inventory).map(([name, expected]) => [
        name,
        {
          columns: Object.fromEntries(expected.columns.map((column) => [column, {}])),
          primaryKey: { name: expected.primaryKey },
          indexes: expected.indexes.map((index) => ({ name: index })),
          foreignKeys: expected.foreignKeys.map((key) => ({ name: key })),
          // 固定 RC25 仅在 CHECK 非空时序列化该字段，零约束表保留真实省略形态。
          ...(expected.checks.length > 0
            ? { checks: expected.checks.map((check) => ({ name: check })) }
            : {}),
        },
      ]),
    ),
  );
  return { baseline, candidate, tables: candidate.storage.namespaces.public.entries.table };
}

void test("实际候选源与固定审核清单完整一致", () => {
  assert.deepEqual(reviewGatewayTrustSource(fragment, inventory), {
    tables: 10,
    columns: 88,
    checks: 46,
    indexes: 22,
    foreignKeys: 12,
  });
});

void test("组合契约保留原始十二表字节前缀及单一原生文件头", () => {
  const combined = composeGatewayTrustContract(baselineSource, fragment);
  assert.ok(combined.startsWith(baselineSource));
  assert.equal((combined.match(/^model /gmu) ?? []).length, 22);
  assert.equal((combined.match(/^\/\/ use prisma-8$/gmu) ?? []).length, 1);
  assert.throws(() => composeGatewayTrustContract(fragment, baselineSource), /十二表/u);
});

void test("拒绝活动所有权主键加入映射版本", () => {
  const changed = fragment.replace(
    '@@id([tenantId, projectId, tagId], map: "scada_gateway_ownership_pkey")',
    '@@id([tenantId, projectId, tagId, mappingVersion], map: "scada_gateway_ownership_pkey")',
  );
  assert.notEqual(changed, fragment);
  assert.throws(() => reviewGatewayTrustSource(changed, inventory), /不一致/u);
});

void test("拒绝证书唯一索引退化为普通索引", () => {
  const changed = fragment.replace(
    '@@index([certificateId], unique: true, map: "scada_gateway_registrations_certificate_key")',
    '@@index([certificateId], map: "scada_gateway_registrations_certificate_key")',
  );
  assert.notEqual(changed, fragment);
  assert.throws(() => reviewGatewayTrustSource(changed, inventory), /不一致/u);
});

void test("拒绝工程版本复合引用丢失快照摘要", () => {
  const changed = fragment.replace(
    "references: [tenantId, projectId, revision, contentHash]",
    "references: [tenantId, projectId, revision]",
  );
  assert.notEqual(changed, fragment);
  assert.throws(() => reviewGatewayTrustSource(changed, inventory), /不一致/u);
});

void test("拒绝保留约束名称但修改正安全整数上限", () => {
  const changed = fragment.replace("9007199254740991", "9007199254740992");
  assert.notEqual(changed, fragment);
  assert.throws(() => reviewGatewayTrustSource(changed, inventory), /不一致/u);
});

void test("拒绝重复字段和缺失中文字段注释", () => {
  const changed = fragment.replace(
    '  scopeKey String(storage: varchar, length: 128) @map("scope_key")',
    '  scopeKey String(storage: varchar, length: 128) @map("scope_key")\n  scopeKey String(storage: varchar, length: 128) @map("scope_key")',
  );
  assert.notEqual(changed, fragment);
  assert.throws(() => reviewGatewayTrustSource(changed, inventory), /重复/u);
  const missing = fragment.replace("  /// 固定全局可信采集作用域。\n", "");
  assert.notEqual(missing, fragment);
  assert.throws(() => reviewGatewayTrustSource(missing, inventory), /中文注释/u);
});

void test("全部候选物理表、字段和索引具有中文注释", () => {
  assert.equal(reviewGatewayTrustComments(comments, inventory), 130);
});

void test("拒绝缺失、重复、非新增对象及非中文注释", () => {
  const lines = comments.trimEnd().split("\n");
  const first = lines[0];
  for (const text of [
    lines.slice(1).join("\n"),
    comments + first + "\n",
    comments.replace("scada_gateway_audit", "scada_projects"),
    comments.replace(/ IS '[^']+';/u, " IS 'test';"),
  ]) {
    assert.throws(() => reviewGatewayTrustComments(text, inventory), /中文注释/u);
  }
});

void test("原生结构替身仅允许十二表加十表且保留完整原表", () => {
  const { baseline, candidate } = fixture();
  const result = reviewGatewayTrustStorage(baseline, candidate, inventory);
  assert.equal(result.baselineStorageHash, freshStorageHash);
  assert.deepEqual(result.addedTables, Object.keys(inventory).sort());
  assert.equal(result.nativeSemanticReviewRequired, true);
});

void test("拒绝原表字段漂移及原命名空间其他存储对象变化", () => {
  const { baseline, candidate, tables } = fixture();
  tables.scada_baseline_0.columns.id.nullable = true;
  assert.throws(() => reviewGatewayTrustStorage(baseline, candidate, inventory), /既有存储对象/u);
  const second = fixture();
  second.candidate.storage.namespaces.public.entries.sequence = { unexpected: {} };
  assert.throws(
    () => reviewGatewayTrustStorage(second.baseline, second.candidate, inventory),
    /既有存储对象/u,
  );
});

void test("拒绝未知表、缺失表及额外命名空间", () => {
  const extra = fixture();
  extra.tables.scada_gateway_unknown = {};
  assert.throws(
    () => reviewGatewayTrustStorage(extra.baseline, extra.candidate, inventory),
    /表清单/u,
  );
  const missing = fixture();
  delete missing.tables.scada_gateway_ownership;
  assert.throws(
    () => reviewGatewayTrustStorage(missing.baseline, missing.candidate, inventory),
    /表清单/u,
  );
  const namespace = fixture();
  namespace.candidate.storage.namespaces.private = {};
  assert.throws(
    () => reviewGatewayTrustStorage(namespace.baseline, namespace.candidate, inventory),
    /存储标识/u,
  );
});

void test("拒绝新增字段、主键、索引、外键及约束数量异常", () => {
  for (const mutate of [
    (table) => {
      delete table.columns.tag_id;
    },
    (table) => {
      table.primaryKey.name = "unexpected";
    },
    (table) => {
      table.indexes.length = 0;
    },
    (table) => {
      table.foreignKeys.length = 0;
    },
  ]) {
    const { baseline, candidate, tables } = fixture();
    mutate(tables.scada_gateway_ownership);
    assert.throws(() => reviewGatewayTrustStorage(baseline, candidate, inventory), /约束数量/u);
  }
  const { baseline, candidate, tables } = fixture();
  tables.scada_gateway_fence.checks.length = 0;
  assert.throws(() => reviewGatewayTrustStorage(baseline, candidate, inventory), /约束数量/u);
});

void test("拒绝错误基准指纹及候选沿用旧存储指纹", () => {
  const first = fixture();
  first.baseline.storage.storageHash = "b".repeat(64);
  assert.throws(
    () => reviewGatewayTrustStorage(first.baseline, first.candidate, inventory),
    /存储标识/u,
  );
  const second = fixture();
  second.candidate.storage.storageHash = freshStorageHash;
  assert.throws(
    () => reviewGatewayTrustStorage(second.baseline, second.candidate, inventory),
    /存储标识/u,
  );
});

void test("权限仅为非登录职责预览，不授予运行时直接表权或旧对象权限", () => {
  const result = gatewayTrustPermissionPreview(inventory);
  assert.equal(result.status, "PROPOSED");
  assert.equal(result.databaseAccessed, false);
  assert.equal(result.databaseWriteAdmitted, false);
  assert.equal(result.historicalDeleteAdmitted, false);
  assert.ok(result.roleAttributes.includes("NOLOGIN"));
  assert.equal(result.roles.length, 4);
  assert.deepEqual(result.directRuntimeTableGrants, []);
  assert.deepEqual(result.existingObjectGrants, []);
  assert.deepEqual(result.grants, []);
  assert.throws(
    () => gatewayTrustPermissionPreview({ ...inventory, scada_projects: {} }),
    /对象范围/u,
  );
});

void test("发射失败报告准确保留固定阶段、系统码及去重官方诊断码", () => {
  const error = Object.assign(new Error("第三方异常原文"), { code: "ENOENT" });
  assert.deepEqual(
    gatewayTrustEmitFailure("BASELINE_JSON", error, [
      "PSL.VALIDATION_FAILED",
      "CONFIG.CONTRACT_MISSING",
      "PSL.VALIDATION_FAILED",
    ]),
    {
      status: "GATEWAY_TRUST_CONTRACT_EMIT_FAILED",
      stage: "BASELINE_JSON",
      reasonCode: null,
      systemCode: "ENOENT",
      officialDiagnosticCodes: ["CONFIG.CONTRACT_MISSING", "PSL.VALIDATION_FAILED"],
      databaseAccessed: false,
      databaseWriteAdmitted: false,
    },
  );
});

void test("发射失败报告不泄露异常正文、未知阶段、任意系统码或第三方原文", () => {
  const secret = "postgresql://example:fixture-secret@127.0.0.1/example";
  const error = Object.assign(new Error(secret), { code: secret });
  const result = gatewayTrustEmitFailure(secret, error, [secret, "PSL.VALIDATION_FAILED"]);
  assert.equal(result.stage, "UNKNOWN");
  assert.equal(result.systemCode, null);
  assert.equal(result.reasonCode, null);
  assert.deepEqual(result.officialDiagnosticCodes, ["PSL.VALIDATION_FAILED"]);
  assert.equal(JSON.stringify(result).includes(secret), false);
});

void test("基准与候选各发射阶段均可区分且保持写入拒绝", () => {
  for (const stage of [
    "BASELINE_SOURCE",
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
  ]) {
    const result = gatewayTrustEmitFailure(stage, new Error("受控故障"));
    assert.equal(result.stage, stage);
    assert.equal(result.databaseAccessed, false);
    assert.equal(result.databaseWriteAdmitted, false);
    assert.deepEqual(result.officialDiagnosticCodes, []);
  }
});

void test("固定审核失败原因可定位但任意异常消息不回显", () => {
  const result = gatewayTrustEmitFailure(
    "BASELINE_SOURCE",
    new Error("现有十二表契约源指纹不一致"),
  );
  assert.equal(result.reasonCode, "BASELINE_SOURCE_HASH_MISMATCH");
  const changed = gatewayTrustEmitFailure(
    "CANDIDATE_REVIEW",
    new Error("可信采集候选修改了既有存储对象"),
  );
  assert.equal(changed.reasonCode, "EXISTING_STORAGE_CHANGED");
  const unknown = gatewayTrustEmitFailure("SOURCE_REVIEW", new Error("任意外部错误"));
  assert.equal(unknown.reasonCode, null);
});

void test("固定 RC25 零 CHECK 表可省略字段且仍保留严格对象审核", () => {
  const { baseline, candidate, tables } = fixture();
  const ownership = tables.scada_gateway_ownership;
  assert.equal(Object.hasOwn(ownership, "checks"), false);
  assert.equal(
    reviewGatewayTrustStorage(baseline, candidate, inventory).nativeSemanticReviewRequired,
    true,
  );
  ownership.checks = [];
  assert.equal(
    reviewGatewayTrustStorage(baseline, candidate, inventory).nativeSemanticReviewRequired,
    true,
  );
});

void test("拒绝缺失必需 CHECK、畸形数组和同数量不同名称的约束", () => {
  const missing = fixture();
  delete missing.tables.scada_gateway_fence.checks;
  assert.throws(
    () => reviewGatewayTrustStorage(missing.baseline, missing.candidate, inventory),
    /约束数量/u,
  );
  for (const invalid of [null, {}, "invalid", [null], [{ name: "unexpected" }]]) {
    const { baseline, candidate, tables } = fixture();
    tables.scada_gateway_ownership.checks = invalid;
    assert.throws(() => reviewGatewayTrustStorage(baseline, candidate, inventory), /约束数量/u);
  }
  const renamed = fixture();
  renamed.tables.scada_gateway_fence.checks[0].name = "unexpected";
  assert.throws(
    () => reviewGatewayTrustStorage(renamed.baseline, renamed.candidate, inventory),
    /约束数量/u,
  );
});

void test("零约束兼容不允许缺失必需索引、外键或主键结构", () => {
  for (const mutate of [
    (table) => {
      delete table.indexes;
    },
    (table) => {
      delete table.foreignKeys;
    },
    (table) => {
      delete table.primaryKey;
    },
    (table) => {
      table.columns = null;
    },
    (table) => {
      table.indexes = [null];
    },
  ]) {
    const { baseline, candidate, tables } = fixture();
    mutate(tables.scada_gateway_ownership);
    assert.throws(() => reviewGatewayTrustStorage(baseline, candidate, inventory), /约束数量/u);
  }
});
