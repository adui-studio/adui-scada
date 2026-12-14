import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";

const failure = "可信采集双容器退役证据不一致";
const neverStarted = "0001-01-01T00:00:00Z";
const volumeName = "adui-scada-gateway-trust-data";
const networkName = "adui-scada-gateway-trust-net";
const stopConfirmation = "--confirm-stop-retained-dual-lab";
const removeConfirmation = "--confirm-delete-disposable-retained-dual-lab";
const failedStopConfirmation = "--confirm-stop-retained-failed-probe-lab";
const failedRemoveConfirmation = "--confirm-delete-disposable-retained-failed-probe-lab";

/** @typedef {"never-started" | "failed-probe"} ToolDisposition 仅处置独立固定的工具生命周期。 */

/** @param {"stop" | "retire"} operation 固定操作。 @param {ToolDisposition} disposition 独立处置范围。 */
export function gatewayTrustDualRetirementConfirmationFlag(operation, disposition) {
  requireMatch(operation === "stop" || operation === "retire");
  requireMatch(disposition === "never-started" || disposition === "failed-probe");
  if (disposition === "failed-probe")
    return operation === "stop" ? failedStopConfirmation : failedRemoveConfirmation;
  return operation === "stop" ? stopConfirmation : removeConfirmation;
}

/** @typedef {{id: string, fingerprint: string}} Identity 宿主独立审核的稳定资源身份。 */
/** @typedef {Identity & {state: string, startedAt: string, finishedAt: string, pid: number, exitCode: number, oomKilled: boolean, errorFree: boolean, process: string | null}} Database 数据库生命周期及稳定身份。 */
/** @typedef {Identity & {state: string, startedAt: string, finishedAt: string, pid: number, exitCode: number, oomKilled: boolean, errorFree: boolean}} Tool 工具生命周期及稳定身份。 */
/** @typedef {{database: string, tool: string, buildMetadata: string, buildReport: string}} Images 两份已审核镜像身份及原构建证据摘要。 */
/** @typedef {{projectContainerIds: string[], creationContainerIds: string[], databaseNameIds: string[], toolNameIds: string[], networkNameIds: string[], networkProjectIds: string[], networkCreationIds: string[], volumeNameIds: string[], volumeProjectIds: string[], volumeCreationIds: string[], volumeReferenceIds: string[], networkMemberIds: string[]}} Roster 固定名称、项目、创建标签及引用的实际名册，按码元排序。 */
/** @typedef {{creationId: string, images: Images, database: Database | null, tool: Tool | null, network: (Identity & {name: string}) | null, volume: {name: string, createdAt: string, fingerprint: string} | null, roster: Roster}} Snapshot 宿主独立核验后构造的退役投影；不是外部自报证明。 */

/** @param {unknown} condition 当前固定证据是否符合要求。 */
function requireMatch(condition) {
  if (!condition) throw new Error(failure);
}

/** @param {unknown} value 待验证的完整摘要或标识。 @returns {value is string} 合法的小写十六进制摘要。 */
function isId(value) {
  return typeof value === "string" && /^[0-9a-f]{64}$/u.test(value);
}

/** @param {unknown} value 待验证的镜像或构建摘要。 */
function isDigest(value) {
  return typeof value === "string" && /^sha256:[0-9a-f]{64}$/u.test(value);
}

/** @param {unknown} value 实际生命周期或创建时刻。 */
function isTime(value) {
  return typeof value === "string" && Date.parse(value) > Date.parse(neverStarted);
}

/** @param {string} left 左侧标识。 @param {string} right 右侧标识。 */
function compareCodeUnits(left, right) {
  return left < right ? -1 : left > right ? 1 : 0;
}

/** @param {unknown} value 已审核的投影数据。 @returns {unknown} 确定性的指纹输入。 */
function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value)
        .sort(([left], [right]) => compareCodeUnits(left, right))
        .map(([key, entry]) => [key, canonical(entry)]),
    );
  }
  return value;
}

/** @param {Snapshot} snapshot 宿主已审核投影。 @returns {Roster} 由仍存在的固定资源推导的独占名册。 */
function expectedRoster(snapshot) {
  const databaseIds = snapshot.database ? [snapshot.database.id] : [];
  const toolIds = snapshot.tool ? [snapshot.tool.id] : [];
  const containers = [...databaseIds, ...toolIds].sort(compareCodeUnits);
  const networks = snapshot.network ? [snapshot.network.id] : [];
  const volumes = snapshot.volume ? [snapshot.volume.name] : [];
  return {
    projectContainerIds: containers,
    creationContainerIds: containers,
    databaseNameIds: databaseIds,
    toolNameIds: toolIds,
    networkNameIds: networks,
    networkProjectIds: networks,
    networkCreationIds: networks,
    volumeNameIds: volumes,
    volumeProjectIds: volumes,
    volumeCreationIds: volumes,
    volumeReferenceIds: snapshot.volume ? databaseIds : [],
    networkMemberIds: snapshot.database?.state === "running" ? databaseIds : [],
  };
}

/** @param {Snapshot} snapshot 完整双容器投影。 @param {"running" | "exited"} state 数据库预期状态。 @param {ToolDisposition} disposition 独立工具处置范围。 */
function requireFull(snapshot, state, disposition) {
  requireMatch(disposition === "never-started" || disposition === "failed-probe");
  const { database, tool, network, volume, images, creationId } = snapshot;
  if (!database || !tool || !network || !volume) throw new Error(failure);
  requireMatch(
    typeof creationId === "string" &&
      /^[0-9a-f]{32}$/u.test(creationId) &&
      isDigest(images.database) &&
      isDigest(images.tool) &&
      images.database !== images.tool &&
      isDigest(images.buildMetadata) &&
      isDigest(images.buildReport) &&
      [database, tool, network].every(
        (resource) => isId(resource.id) && isId(resource.fingerprint),
      ) &&
      new Set([database.id, tool.id, network.id]).size === 3 &&
      network.name === networkName &&
      volume.name === volumeName &&
      isTime(volume.createdAt) &&
      isId(volume.fingerprint) &&
      database.state === state &&
      isTime(database.startedAt) &&
      database.exitCode === 0 &&
      database.oomKilled === false &&
      database.errorFree === true &&
      (state === "running"
        ? Number.isSafeInteger(database.pid) &&
          database.pid > 0 &&
          database.finishedAt === neverStarted &&
          database.process === "postgres"
        : database.pid === 0 &&
          isTime(database.finishedAt) &&
          Date.parse(database.finishedAt) >= Date.parse(database.startedAt) &&
          database.process === null) &&
      tool.pid === 0 &&
      (disposition === "never-started"
        ? tool.state === "created" &&
          tool.exitCode === 0 &&
          tool.startedAt === neverStarted &&
          tool.finishedAt === neverStarted
        : tool.state === "exited" &&
          tool.exitCode === 1 &&
          isTime(tool.startedAt) &&
          isTime(tool.finishedAt) &&
          Date.parse(tool.startedAt) >= Date.parse(database.startedAt) &&
          Date.parse(tool.finishedAt) >= Date.parse(tool.startedAt) &&
          (state === "running" ||
            Date.parse(database.finishedAt) >= Date.parse(tool.finishedAt))) &&
      tool.oomKilled === false &&
      tool.errorFree === true &&
      isDeepStrictEqual(snapshot.roster, expectedRoster(snapshot)),
  );
}

/**
 * 仅计算独立审批摘要；调用方必须先完成真实宿主、固定镜像和原构建证据审核。
 * 不加载 Docker、不签发停止或删除授权，不能用合成投影恢复原进程登记。
 * @param {Snapshot} snapshot 完整双容器投影。
 * @param {"stop" | "retire"} operation 互不通用的审批范围。
 * @param {ToolDisposition} [disposition] 默认仍仅允许从未启动工具。
 */
export function gatewayTrustDualRetirementFingerprint(
  snapshot,
  operation,
  disposition = "never-started",
) {
  requireMatch(operation === "stop" || operation === "retire");
  requireFull(snapshot, operation === "stop" ? "running" : "exited", disposition);
  return createHash("sha256")
    .update(
      JSON.stringify(
        canonical({
          purpose:
            disposition === "failed-probe"
              ? "GATEWAY_TRUST_FAILED_PROBE_RETIREMENT_V1"
              : "GATEWAY_TRUST_DUAL_RETIREMENT_V1",
          operation,
          snapshot,
        }),
      ),
    )
    .digest("hex");
}

/** @param {Snapshot} snapshot 本次重新审核的真实投影。 @param {"stop" | "retire"} operation 固定操作。 @param {readonly string[]} args 独立确认及当次摘要。 @param {ToolDisposition} [disposition] 默认从未启动工具。 */
export function assertGatewayTrustDualRetirementConfirmation(
  snapshot,
  operation,
  args,
  disposition = "never-started",
) {
  requireMatch(
    args.length === 2 &&
      args[0] === gatewayTrustDualRetirementConfirmationFlag(operation, disposition) &&
      isId(args[1]) &&
      args[1] === gatewayTrustDualRetirementFingerprint(snapshot, operation, disposition),
  );
}

/**
 * 复核一次快速关闭后的实际零退出和原启动代次；全部资源须保留。
 * 稳定身份摘要由宿主对完整固定元数据计算，不含已独立核验的生命周期展示字段。
 * @param {Snapshot} before 停止前已审核的运行态投影。
 * @param {Snapshot} after 停止后已审核的退出态投影。
 * @param {ToolDisposition} [disposition] 独立工具处置范围。
 */
export function reviewGatewayTrustDualRetainedStop(before, after, disposition = "never-started") {
  requireFull(before, "running", disposition);
  requireFull(after, "exited", disposition);
  if (!before.database || !after.database) throw new Error(failure);
  const expected = {
    ...before,
    database: {
      ...before.database,
      state: "exited",
      pid: 0,
      finishedAt: after.database.finishedAt,
      process: null,
    },
    roster: { ...before.roster, networkMemberIds: [] },
  };
  requireMatch(isDeepStrictEqual(after, expected));
}

/**
 * 按工具、已退出数据库、专用卷、专用网络顺序验证每一步的剩余资源。
 * 真实宿主须在下一步操作前独立重新核验此投影，未知结果不得继续或重试。
 * @param {Snapshot} before 独立退役审批绑定的完整零退出投影。
 * @param {Snapshot} after 每次删除后重新审核的实际投影。
 * @param {number} completed 已完成的固定删除步数。
 * @param {ToolDisposition} [disposition] 独立工具处置范围。
 */
export function reviewGatewayTrustDualRetirementRemainder(
  before,
  after,
  completed,
  disposition = "never-started",
) {
  requireFull(before, "exited", disposition);
  requireMatch(Number.isInteger(completed) && completed >= 1 && completed <= 4);
  const expected = {
    ...before,
    tool: null,
    database: completed >= 2 ? null : before.database,
    volume: completed >= 3 ? null : before.volume,
    network: completed >= 4 ? null : before.network,
  };
  expected.roster = expectedRoster(expected);
  requireMatch(isDeepStrictEqual(after, expected));
}

/**
 * 仅组织按顺序复核的进度，不调用 Docker，不证明命令已执行。
 * 一次差异即永久关闭当次复核器，不接受跳步、重放或修改原始审批投影。
 * @param {Snapshot} snapshot 独立审核的原完整退出投影。
 * @param {readonly string[]} args 独立永久删除确认及本次摘要。
 * @param {ToolDisposition} [disposition] 独立工具处置范围。
 */
export function createGatewayTrustDualRetirementReview(
  snapshot,
  args,
  disposition = "never-started",
) {
  assertGatewayTrustDualRetirementConfirmation(snapshot, "retire", args, disposition);
  const before = structuredClone(snapshot);
  let completed = 0;
  let closed = false;
  return Object.freeze({
    /** @param {Snapshot} after 实际删除后重新核验的投影。 @param {number} step 固定删除步骤。 */
    reviewNext(after, step) {
      const available = !closed;
      closed = true;
      requireMatch(available && step === completed + 1);
      reviewGatewayTrustDualRetirementRemainder(before, after, step, disposition);
      completed = step;
      closed = completed === 4;
      return Object.freeze({ completed, reviewComplete: closed });
    },
  });
}
