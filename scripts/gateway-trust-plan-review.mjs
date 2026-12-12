import { createHash } from "node:crypto";
import { closeSync, fstatSync, lstatSync, openSync, readSync, realpathSync } from "node:fs";
import { join } from "node:path";
import { isDeepStrictEqual } from "node:util";

// 仅绑定 ADR-0080 第十一节已人工审阅的证据，变更后必须重新评审。
const evidenceHashes = Object.freeze({
  "baseline/contract.json": "715e66ae145d69dbce57c56ddad7bf8cb4569b5ae047abc9bd9ffd73d8e0887d",
  "candidate/contract.json": "263df494f208f9d4d629bcbfe9c17647819c828cd2044eccc93d616bb6708e15",
  "review.json": "9e08c1ec2a65af6c72646444911e531cc587c603fb440834831595fccbd0ab7b",
});

const sourceHashes = Object.freeze({
  "contract.prisma": "e35bc6e946220df310ce39bdc61e3072ac00630c76efdbb449770e6606e8d61b",
  "initial-comments.sql": "06a47418f3477c263cb19c7a3550a6be3810a4ffd9c22afada7ecd28f6322fb7",
  "gateway-trust.prisma": "ee499b716f81a3dd83a9bce223580875a69a81cd97f5d0945db13c8f10832452",
  "gateway-trust-comments.sql": "49feff507c67e09fecc6316ee9c5fd6b998faacb24954497eda2ec84f9444156",
  "gateway-trust-inventory.json":
    "d9bd8fecb23c45fda9130b992358c42e36ec942e2da57b9fb00bec18a4b98d76",
});

const baselineStorageHash = "9ab29293ba3d8ce61b05d057a1bfe85acd0b730793971d16dfaa199d4a514436";
const candidateStorageHash = "2d92a256136a7a5eba77d08a936fe85e66c1d1632d43bbb759f00b5ddf3d41de";
const semanticHash = "e80915ce7498a89ee3c4c5e3c94ef533b374d6edd0844c030074f571fe0a6bb5";
const maxFileBytes = 1024 * 1024;

function compareNames(left, right) {
  return left < right ? -1 : left > right ? 1 : 0;
}

function digest(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

function requireCondition(condition, message) {
  if (!condition) throw new Error(message);
}

/** 仅允许本仓库离线发射器生成的目录名，不接受路径、连接串或附加参数。 */
export function parseGatewayTrustPlanArguments(args) {
  requireCondition(
    args.length === 2 &&
      args[0] === "--run" &&
      typeof args[1] === "string" &&
      /^gateway-trust-contract-[a-zA-Z0-9]{6}$/u.test(args[1]) &&
      args[1].length === "gateway-trust-contract-".length + 6,
    "可信采集规划仅接受离线发射目录名",
  );
  return args[1];
}

/** 固定大小上限和完整原始字节指纹，不把报告自报哈希当作证据。 */
export function requireReviewedBytes(bytes, expectedHash) {
  requireCondition(
    Buffer.isBuffer(bytes) &&
      bytes.length > 0 &&
      bytes.length <= maxFileBytes &&
      digest(bytes) === expectedHash,
    "可信采集规划输入未通过已审阅字节指纹",
  );
  return bytes;
}

/** 不读取符号链接、目录或超出上限的文件；调用方只使用固定文件名。 */
export function readBoundedPlanFile(path) {
  const info = lstatSync(path, { throwIfNoEntry: false });
  requireCondition(
    info?.isFile() && info.size > 0 && info.size <= maxFileBytes && realpathSync(path) === path,
    "可信采集规划输入文件身份或大小无效",
  );
  const fd = openSync(path, "r");
  try {
    const opened = fstatSync(fd);
    requireCondition(
      opened.isFile() &&
        opened.dev === info.dev &&
        opened.ino === info.ino &&
        opened.size === info.size,
      "可信采集规划输入读取期间发生变化",
    );
    const bytes = Buffer.alloc(info.size + 1);
    let offset = 0;
    while (offset < bytes.length) {
      const count = readSync(fd, bytes, offset, bytes.length - offset, null);
      if (count === 0) break;
      offset += count;
    }
    const current = lstatSync(path, { throwIfNoEntry: false });
    requireCondition(
      offset === info.size &&
        fstatSync(fd).size === info.size &&
        current?.isFile() &&
        current.dev === info.dev &&
        current.ino === info.ino &&
        current.size === info.size &&
        realpathSync(path) === path,
      "可信采集规划输入读取期间发生变化",
    );
    return bytes.subarray(0, offset);
  } finally {
    closeSync(fd);
  }
}

/** 固定批准证据必须在有界读取之后再验证原始字节。 */
export function readReviewedPlanFile(path, expectedHash) {
  return requireReviewedBytes(readBoundedPlanFile(path), expectedHash);
}

/** 对象键确定性排序，数组保留物理列顺序；仅供本次已审核 JSON 的摘要复算。 */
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

function namedOrder(items) {
  return [...items].sort((left, right) => compareNames(left.name, right.name));
}

/** 从三份已审阅原始字节复算独立对象清单；不生成 Prisma 操作或 SQL。 */
export function reviewGatewayTrustPlanEvidence(evidence) {
  const [baseline, candidate, report] = Object.entries(evidenceHashes).map(([name, hash]) =>
    JSON.parse(requireReviewedBytes(evidence[name], hash).toString("utf8")),
  );
  const original = baseline.storage.namespaces;
  const next = candidate.storage.namespaces;
  const oldTables = original.public.entries.table;
  const newTables = next.public.entries.table;
  const addedTables = Object.keys(newTables)
    .filter((name) => !Object.hasOwn(oldTables, name))
    .sort(compareNames);
  const unchanged = structuredClone(next);
  for (const name of addedTables) delete unchanged.public.entries.table[name];
  requireCondition(
    baseline.storage.storageHash === baselineStorageHash &&
      candidate.storage.storageHash === candidateStorageHash &&
      report.baselineStorageHash === baselineStorageHash &&
      report.candidateStorageHash === candidateStorageHash &&
      report.status === "GATEWAY_TRUST_CONTRACT_EMITTED" &&
      report.nativeSemanticReviewRequired === true &&
      report.databaseAccessed === false &&
      report.databaseWriteAdmitted === false &&
      Object.keys(oldTables).length === 12 &&
      Object.keys(newTables).length === 22 &&
      addedTables.length === 10 &&
      isDeepStrictEqual(addedTables, report.addedTables) &&
      isDeepStrictEqual(original, unchanged),
    "可信采集规划原生证据范围不一致",
  );
  const tables = Object.fromEntries(
    addedTables.map((name) => {
      const table = newTables[name];
      return [
        name,
        {
          ...table,
          indexes: namedOrder(table.indexes),
          foreignKeys: namedOrder(table.foreignKeys),
          checks: namedOrder(Object.hasOwn(table, "checks") ? table.checks : []),
        },
      ];
    }),
  );
  const definitions = Object.values(tables);
  const counts = {
    tables: definitions.length,
    columns: definitions.reduce((count, table) => count + Object.keys(table.columns).length, 0),
    primaryKeys: definitions.filter((table) => table.primaryKey).length,
    indexes: definitions.reduce((count, table) => count + table.indexes.length, 0),
    foreignKeys: definitions.reduce((count, table) => count + table.foreignKeys.length, 0),
    checks: definitions.reduce((count, table) => count + table.checks.length, 0),
  };
  requireCondition(
    digest(JSON.stringify(canonical(tables))) === semanticHash &&
      isDeepStrictEqual(counts, {
        tables: 10,
        columns: 88,
        primaryKeys: 10,
        indexes: 22,
        foreignKeys: 12,
        checks: 46,
      }),
    "可信采集规划完整存储语义与批准范围不一致",
  );
  return { baselineStorageHash, candidateStorageHash, addedTables, semanticHash, counts };
}

/** 仅从已确认的仓库根及固定目录读取八个文件，输出不可执行的规划输入摘要。 */
export function reviewGatewayTrustPlanInputs(root, args, onStage) {
  onStage?.("ARGUMENTS");
  const run = parseGatewayTrustPlanArguments(args);
  const directory = join(root, ".artifacts", run);
  onStage?.("EVIDENCE_READ");
  const evidence = Object.fromEntries(
    Object.entries(evidenceHashes).map(([name, hash]) => [
      name,
      readReviewedPlanFile(join(directory, name), hash),
    ]),
  );
  onStage?.("SOURCE_READ");
  for (const [name, hash] of Object.entries(sourceHashes)) {
    readReviewedPlanFile(join(root, "apps", "server", "prisma", name), hash);
  }
  onStage?.("SEMANTIC_REVIEW");
  const review = reviewGatewayTrustPlanEvidence(evidence);
  const inputs = { version: 1, evidenceHashes, sourceHashes, ...review };
  return {
    status: "GATEWAY_TRUST_PLAN_INPUTS_REVIEWED",
    ...inputs,
    inputFingerprint: digest(JSON.stringify(canonical(inputs))),
    declarationsRevalidated: false,
    nativePlannerInvoked: false,
    planGenerated: false,
    databaseAccessed: false,
    databaseWriteAdmitted: false,
  };
}

const stageCodes = new Set([
  "ROOT",
  "ARGUMENTS",
  "EVIDENCE_READ",
  "SOURCE_READ",
  "SEMANTIC_REVIEW",
]);
const reasonCodes = new Map([
  ["可信采集规划仅接受离线发射目录名", "ARGUMENTS_REJECTED"],
  ["可信采集规划输入未通过已审阅字节指纹", "EVIDENCE_HASH_MISMATCH"],
  ["可信采集规划输入文件身份或大小无效", "FILE_IDENTITY_MISMATCH"],
  ["可信采集规划输入读取期间发生变化", "FILE_CHANGED"],
  ["可信采集规划原生证据范围不一致", "STORAGE_SCOPE_MISMATCH"],
  ["可信采集规划完整存储语义与批准范围不一致", "STORAGE_SEMANTICS_MISMATCH"],
]);

/** 只报告固定阶段及原因，不回显原始路径、异常或输入。 */
export function gatewayTrustPlanFailure(stage, error) {
  return {
    status: "GATEWAY_TRUST_PLAN_INPUTS_REJECTED",
    stage: stageCodes.has(stage) ? stage : "UNKNOWN",
    reasonCode:
      error instanceof Error ? (reasonCodes.get(error.message) ?? "UNCLASSIFIED") : "UNCLASSIFIED",
    nativePlannerInvoked: false,
    planGenerated: false,
    databaseAccessed: false,
    databaseWriteAdmitted: false,
  };
}

/**
 * 只读取已审阅十二表基准材料，不重新审核增量包或运行规划器。
 * @param {string} root 内部已定位仓库根目录。
 * @param {string[]} args 原固定离线发射目录参数。
 */
export function readGatewayTrustReviewedBaseline(root, args) {
  const run = parseGatewayTrustPlanArguments(args);
  const directory = join(root, ".artifacts", run, "baseline");
  const prisma = join(root, "apps", "server", "prisma");
  const source = readReviewedPlanFile(
    join(prisma, "contract.prisma"),
    sourceHashes["contract.prisma"],
  );
  readReviewedPlanFile(join(directory, "contract.prisma"), sourceHashes["contract.prisma"]);
  return {
    source,
    comments: readReviewedPlanFile(
      join(prisma, "initial-comments.sql"),
      sourceHashes["initial-comments.sql"],
    ),
    contract: readReviewedPlanFile(
      join(directory, "contract.json"),
      evidenceHashes["baseline/contract.json"],
    ),
    declaration: readBoundedPlanFile(join(directory, "contract.d.ts")),
  };
}
