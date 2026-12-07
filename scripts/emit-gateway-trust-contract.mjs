import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  writeFileSync,
} from "node:fs";
import { basename, join, resolve } from "node:path";
import { offlineEnvironment, resolveFreshCli } from "./prisma8-fresh-cli-support.mjs";
import { freshDiagnosticCodes, reviewFreshContract } from "./prisma8-fresh-install.mjs";
import { requireDeclarationHashes } from "./prisma8-fresh-runtime-review.mjs";
import {
  composeGatewayTrustContract,
  gatewayTrustEmitFailure,
  gatewayTrustPermissionPreview,
  reviewGatewayTrustComments,
  reviewGatewayTrustSource,
  reviewGatewayTrustStorage,
} from "./gateway-trust-contract-review.mjs";

function readRegular(path) {
  if (!lstatSync(path).isFile() || realpathSync(path) !== path) {
    throw new Error("可信采集契约文件不能包含链接");
  }
  const bytes = readFileSync(path);
  const text = bytes.toString("utf8");
  if (!text || !Buffer.from(text, "utf8").equals(bytes))
    throw new Error("可信采集契约必须为非空 UTF-8");
  return text;
}

let stage = "ARGUMENTS";
/** @type {string[]} 仅保留固定格式的官方诊断码。 */
let officialDiagnosticCodes = [];

try {
  if (process.argv.length !== 2) throw new Error("可信采集契约入口不接受额外参数");
  const root = realpathSync(resolve(import.meta.dirname, ".."));
  const server = join(root, "apps", "server");
  const prisma = join(server, "prisma");
  const baselinePath = join(prisma, "contract.prisma");
  stage = "BASELINE_SOURCE";
  const baseline = readRegular(baselinePath);
  if (
    createHash("sha256").update(baseline).digest("hex") !==
    "e35bc6e946220df310ce39bdc61e3072ac00630c76efdbb449770e6606e8d61b"
  ) {
    throw new Error("现有十二表契约源指纹不一致");
  }
  const baselineComments = readRegular(join(prisma, "initial-comments.sql"));
  stage = "CANDIDATE_SOURCE";
  const fragment = readRegular(join(prisma, "gateway-trust.prisma"));
  const comments = readRegular(join(prisma, "gateway-trust-comments.sql"));
  const inventoryText = readRegular(join(prisma, "gateway-trust-inventory.json"));
  const inventory = JSON.parse(inventoryText);
  stage = "SOURCE_REVIEW";
  const sourceReview = reviewGatewayTrustSource(fragment, inventory);
  const permissionPreview = gatewayTrustPermissionPreview(inventory);
  const commentCount = reviewGatewayTrustComments(comments, inventory);
  const composed = composeGatewayTrustContract(baseline, fragment);
  stage = "CLI_RESOLUTION";
  const cli = resolveFreshCli(root);
  stage = "ARTIFACT_DIRECTORY";
  const artifacts = join(root, ".artifacts");
  mkdirSync(artifacts, { recursive: true });
  if (!lstatSync(artifacts).isDirectory() || realpathSync(artifacts) !== artifacts) {
    throw new Error("可信采集离线目录不能包含链接");
  }
  const directory = mkdtempSync(join(artifacts, "gateway-trust-contract-"));

  function emit(mode, source) {
    const prefix = mode === "baseline" ? "BASELINE" : "CANDIDATE";
    stage = prefix + "_PREPARE";
    const output = join(directory, mode);
    mkdirSync(output);
    const path = join(output, "contract.prisma");
    writeFileSync(path, source, { flag: "wx" });
    stage = prefix + "_EMIT";
    officialDiagnosticCodes = [];
    const result = spawnSync(
      process.execPath,
      [
        cli,
        "contract",
        "emit",
        "--json",
        "--config",
        join(server, "prisma8-gateway-trust.config.ts"),
      ],
      {
        cwd: root,
        env: {
          ...offlineEnvironment(process.env),
          SCADA_GATEWAY_CONTRACT_RUN: basename(directory),
          SCADA_GATEWAY_CONTRACT_MODE: mode,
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
      if (result.error) throw result.error;
      throw new Error("可信采集固定 Prisma 8 离线发射失败");
    }
    stage = prefix + "_SOURCE_RECHECK";
    if (readRegular(path) !== source) throw new Error("官方发射改写了候选契约源");
    stage = prefix + "_JSON";
    const contract = JSON.parse(readRegular(join(output, "contract.json")));
    stage = prefix + "_DECLARATION";
    requireDeclarationHashes(readRegular(join(output, "contract.d.ts")), contract);
    return contract;
  }

  const original = emit("baseline", baseline);
  stage = "BASELINE_REVIEW";
  reviewFreshContract(original, baselineComments);
  const candidate = emit("candidate", composed);
  stage = "CANDIDATE_REVIEW";
  const review = reviewGatewayTrustStorage(original, candidate, inventory);
  stage = "SOURCE_RECHECK";
  if (
    readRegular(baselinePath) !== baseline ||
    readRegular(join(prisma, "initial-comments.sql")) !== baselineComments ||
    readRegular(join(prisma, "gateway-trust.prisma")) !== fragment ||
    readRegular(join(prisma, "gateway-trust-comments.sql")) !== comments ||
    readRegular(join(prisma, "gateway-trust-inventory.json")) !== inventoryText
  ) {
    throw new Error("离线发射期间受 Git 管理的契约原文发生变化");
  }
  const report = {
    status: "GATEWAY_TRUST_CONTRACT_EMITTED",
    ...review,
    sourceReview,
    commentCount,
    permissionPreview,
    databaseAccessed: false,
    databaseWriteAdmitted: false,
  };
  stage = "REPORT_WRITE";
  writeFileSync(join(directory, "review.json"), JSON.stringify(report, null, 2) + "\n", {
    flag: "wx",
  });
  console.log("可信采集离线候选发射完成", JSON.stringify(report), directory);
} catch (error) {
  console.error(
    "可信采集离线契约验收失败；未批准数据库写入",
    JSON.stringify(gatewayTrustEmitFailure(stage, error, officialDiagnosticCodes)),
  );
  process.exitCode = 1;
}
