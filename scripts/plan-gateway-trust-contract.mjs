import { spawnSync } from "node:child_process";
import { lstatSync, mkdirSync, mkdtempSync, realpathSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { composeGatewayTrustContract } from "./gateway-trust-contract-review.mjs";
import { planDigest, reviewMigrationGraph } from "./gateway-trust-plan-package.mjs";
import {
  gatewayTrustPlanFailure,
  parseGatewayTrustPlanArguments,
  readBoundedPlanFile,
  readReviewedPlanFile,
  reviewGatewayTrustPlanInputs,
} from "./gateway-trust-plan-review.mjs";
import { offlineEnvironment, resolveFreshCli } from "./prisma8-fresh-cli-support.mjs";
import { freshDiagnosticCodes } from "./prisma8-fresh-install.mjs";
import { requireDeclarationHashes } from "./prisma8-fresh-runtime-review.mjs";

let stage = "ARGUMENTS";
let nativePlannerInvoked = false;
let artifactsMayExist = false;
/** @type {string | null} 仅记录本次新建的固定目录名。 */
let runDirectory = null;
/** @type {string[]} 固定格式的官方诊断码，不回显子进程正文。 */
let officialDiagnosticCodes = [];

try {
  const args = process.argv.slice(2);
  const run = parseGatewayTrustPlanArguments(args);
  const root = realpathSync(resolve(import.meta.dirname, ".."));
  stage = "INPUT_REVIEW";
  const inputs = reviewGatewayTrustPlanInputs(root, args);
  const artifacts = join(root, ".artifacts");
  const original = join(artifacts, run);
  const prisma = join(root, "apps", "server", "prisma");
  const baselineSource = readReviewedPlanFile(
    join(prisma, "contract.prisma"),
    inputs.sourceHashes["contract.prisma"],
  ).toString("utf8");
  const fragment = readReviewedPlanFile(
    join(prisma, "gateway-trust.prisma"),
    inputs.sourceHashes["gateway-trust.prisma"],
  ).toString("utf8");
  const candidateSource = composeGatewayTrustContract(baselineSource, fragment);
  stage = "DECLARATIONS";
  const files = ["baseline", "candidate"].map((mode) => {
    const json = readReviewedPlanFile(
      join(original, mode, "contract.json"),
      inputs.evidenceHashes[mode + "/contract.json"],
    );
    const declaration = readBoundedPlanFile(join(original, mode, "contract.d.ts"));
    const contract = JSON.parse(json.toString("utf8"));
    requireDeclarationHashes(declaration.toString("utf8"), contract);
    return { mode, json, declaration, contract };
  });
  stage = "CLI_RESOLUTION";
  const cli = resolveFreshCli(root);
  stage = "WORKSPACE";
  if (!lstatSync(artifacts).isDirectory() || realpathSync(artifacts) !== artifacts) {
    throw new Error("可信采集迁移规划目录不能包含链接");
  }
  const directory = mkdtempSync(join(artifacts, "gateway-trust-plan-"));
  artifactsMayExist = true;
  runDirectory = basename(directory);
  for (const file of files) {
    const path = join(directory, file.mode);
    mkdirSync(path);
    writeFileSync(join(path, "contract.json"), file.json, { flag: "wx" });
    writeFileSync(join(path, "contract.d.ts"), file.declaration, { flag: "wx" });
    writeFileSync(
      join(path, "contract.prisma"),
      file.mode === "baseline" ? baselineSource : candidateSource,
      { flag: "wx" },
    );
  }

  // 只调用固定离线命令，不接受外部命令、连接或同意破坏性操作的参数。
  function invoke(mode, flags) {
    officialDiagnosticCodes = [];
    const result = spawnSync(
      process.execPath,
      [
        cli,
        "migration",
        "plan",
        ...flags,
        "--config",
        join(root, "apps", "server", "prisma8-gateway-trust-plan.config.ts"),
      ],
      {
        cwd: directory,
        env: {
          ...offlineEnvironment(process.env),
          SCADA_GATEWAY_PLAN_RUN: basename(directory),
          SCADA_GATEWAY_PLAN_MODE: mode,
        },
        shell: false,
        encoding: "utf8",
        windowsHide: true,
        maxBuffer: 16 * 1024 * 1024,
        stdio: ["ignore", "pipe", "pipe"],
        timeout: 120000,
      },
    );
    if (result.error || result.status !== 0 || result.signal !== null) {
      officialDiagnosticCodes = freshDiagnosticCodes(result.stdout, result.stderr);
      throw new Error("可信采集固定离线规划命令失败");
    }
    return result.stdout + "\n" + result.stderr;
  }

  stage = "CLI_HELP";
  const help = invoke("baseline", ["--help"]);
  if (!help.includes("--from") || !help.includes("--name")) {
    throw new Error("可信采集固定规划器未证明显式起点能力");
  }
  const migrations = join(directory, "migrations");
  stage = "BASELINE_PLAN";
  nativePlannerInvoked = true;
  const baselineOutput = invoke("baseline", [
    "--from",
    "@empty",
    "--name",
    "gateway_trust_baseline",
    "--json",
  ]);
  writeFileSync(join(directory, "baseline-plan-output.txt"), baselineOutput, { flag: "wx" });
  stage = "BASELINE_GRAPH";
  const before = reviewMigrationGraph(migrations, files[0].contract);
  stage = "CANDIDATE_PLAN";
  const candidateOutput = invoke("candidate", [
    "--from",
    inputs.baselineStorageHash,
    "--name",
    "gateway_trust_delta",
    "--json",
  ]);
  writeFileSync(join(directory, "candidate-plan-output.txt"), candidateOutput, { flag: "wx" });
  stage = "CANDIDATE_GRAPH";
  const edges = reviewMigrationGraph(migrations, files[0].contract, files[1].contract);
  if (!isDeepStrictEqual(before[0], edges[0])) {
    throw new Error("可信采集迁移规划改写了基线包");
  }
  stage = "INPUT_RECHECK";
  if (!isDeepStrictEqual(reviewGatewayTrustPlanInputs(root, args), inputs)) {
    throw new Error("可信采集迁移规划输入发生变化");
  }
  for (const file of files) {
    const path = join(directory, file.mode);
    if (
      !readBoundedPlanFile(join(path, "contract.json")).equals(file.json) ||
      !readBoundedPlanFile(join(path, "contract.d.ts")).equals(file.declaration) ||
      readBoundedPlanFile(join(path, "contract.prisma")).toString("utf8") !==
        (file.mode === "baseline" ? baselineSource : candidateSource)
    ) {
      throw new Error("可信采集迁移规划改写了输入副本");
    }
    const snapshot = join(migrations, "snapshots", file.contract.storage.storageHash);
    requireDeclarationHashes(
      readBoundedPlanFile(join(snapshot, "contract.d.ts")).toString("utf8"),
      file.contract,
    );
  }
  const packageEvidence = {
    inputFingerprint: inputs.inputFingerprint,
    edges,
    baselineOutputHash: planDigest(baselineOutput),
    candidateOutputHash: planDigest(candidateOutput),
  };
  const report = {
    status: "GATEWAY_TRUST_PLAN_PACKAGES_GENERATED",
    ...packageEvidence,
    packageFingerprint: planDigest(JSON.stringify(packageEvidence)),
    nativePlannerInvoked,
    planGenerated: true,
    packageSemanticReviewRequired: true,
    plannerOutputReviewRequired: true,
    planAdmitted: false,
    databaseAccessed: false,
    databaseWriteAdmitted: false,
  };
  stage = "REPORT_WRITE";
  writeFileSync(join(directory, "plan-review.json"), JSON.stringify(report, null, 2) + "\n", {
    flag: "wx",
  });
  console.log(
    "可信采集离线迁移包已生成，仍待语义审查",
    JSON.stringify(report),
    runDirectory,
  );
} catch (error) {
  const knownReasons = new Map([
    ["可信采集迁移包起止指纹或清单无效", "EDGE_MISMATCH"],
    ["可信采集迁移包存在空操作、非新增操作或数据变换", "OPERATION_CLASS_REJECTED"],
    ["可信采集迁移包内容指纹不一致", "PACKAGE_HASH_MISMATCH"],
    ["可信采集迁移包目录身份无效", "DIRECTORY_IDENTITY_MISMATCH"],
    ["可信采集迁移包存在缺失或非预期文件", "PACKAGE_FILES_MISMATCH"],
    ["可信采集迁移包边数不一致", "GRAPH_EDGE_COUNT_MISMATCH"],
    ["可信采集迁移包名称无效", "PACKAGE_NAME_MISMATCH"],
    ["可信采集迁移包源码存在未允许的操作入口", "SOURCE_OPERATION_REJECTED"],
    ["可信采集迁移包快照与已审阅契约不一致", "SNAPSHOT_MISMATCH"],
    ["可信采集增量迁移存在非预期物理标识", "DELTA_IDENTIFIER_REJECTED"],
    ["可信采集增量迁移列清单无效", "DELTA_COLUMNS_REJECTED"],
    ["可信采集增量迁移契约范围不一致", "DELTA_CONTRACT_SCOPE_MISMATCH"],
    ["可信采集增量迁移对象标识重复", "DELTA_OBJECT_DUPLICATE"],
    ["可信采集增量迁移存在未审阅的独立唯一约束", "DELTA_UNIQUE_REJECTED"],
    ["可信采集增量迁移索引形状超出批准范围", "DELTA_INDEX_SHAPE_MISMATCH"],
    ["可信采集增量迁移外键作用域无效", "DELTA_FOREIGN_KEY_SCOPE_MISMATCH"],
    ["可信采集增量迁移外键缺少目标唯一键", "DELTA_FOREIGN_KEY_TARGET_KEY_MISSING"],
    ["可信采集增量迁移操作数量不一致", "DELTA_OPERATION_COUNT_MISMATCH"],
    ["可信采集增量迁移操作目标不一致或重复", "DELTA_OPERATION_TARGET_MISMATCH"],
    ["可信采集增量迁移依赖顺序不一致", "DELTA_DEPENDENCY_ORDER_MISMATCH"],
    ["可信采集增量迁移步骤形状不一致", "DELTA_STEP_SHAPE_MISMATCH"],
    ["可信采集增量迁移建表入口不一致", "DELTA_CREATE_TABLE_REJECTED"],
    ["可信采集增量迁移索引或外键 SQL 不一致", "DELTA_SQL_MISMATCH"],
    ["可信采集固定离线规划命令失败", "NATIVE_COMMAND_FAILED"],
    ["可信采集固定规划器未证明显式起点能力", "CLI_HELP_MISMATCH"],
    ["可信采集迁移规划改写了基线包", "BASELINE_PACKAGE_CHANGED"],
    ["可信采集迁移规划输入发生变化", "INPUT_CHANGED"],
    ["可信采集迁移规划改写了输入副本", "INPUT_COPY_CHANGED"],
    ["契约声明与 JSON 哈希标识不一致", "DECLARATION_HASH_MISMATCH"],
    ["可信采集迁移规划目录不能包含链接", "WORKSPACE_IDENTITY_MISMATCH"],
  ]);
  const reasonCode =
    (error instanceof Error ? knownReasons.get(error.message) : undefined) ??
    gatewayTrustPlanFailure(stage, error).reasonCode;
  console.error(
    "可信采集离线迁移包生成失败；保留现场，不执行数据库操作",
    JSON.stringify({
      status: "GATEWAY_TRUST_PLAN_PACKAGES_REJECTED",
      stage,
      reasonCode,
      runDirectory,
      officialDiagnosticCodes,
      nativePlannerInvoked,
      artifactsMayExist,
      planGenerated: false,
      planAdmitted: false,
      databaseAccessed: false,
      databaseWriteAdmitted: false,
    }),
  );
  process.exitCode = 1;
}
