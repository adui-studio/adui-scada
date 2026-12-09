import { gatewayTrustDbTarget as target, verifyRunningGatewayTrustDbContainer } from "./gateway-trust-db-host.mjs";
import { listGatewayTrustInitialStatements, verifyGatewayTrustInitialConnection } from "./gateway-trust-db-initial.mjs";
import { buildGatewayTrustPsqlArgs, openGatewayTrustPsql } from "./gateway-trust-db-psql.mjs";

/** @typedef {ReturnType<typeof import("./docker-opcua-lab.mjs").createLocalDockerRunner>} Runner 已核验本机 Docker 端口。 */
/** @typedef {Awaited<ReturnType<typeof import("./gateway-trust-db-host.mjs").startGatewayTrustDbContainer>>} RunningRecord 本次已交接的内部运行记录。 */
/** @typedef {{runner: Runner, running: RunningRecord, systemIdentifier: string, hostFingerprint: string}} Registration 本次实际集群身份登记。 */
/** @type {WeakMap<object, Registration>} 不接受复制、序列化或操作者自报的集群记录。 */
const registered = new WeakMap();
/** @type {WeakSet<object>} 一次性初始核验记录。 */
const consumed = new WeakSet();

function failure(stage) {
  return new Error("可信采集实际集群登记失败：" + stage + "；禁止重试或自动删除");
}

/**
 * 仅供未来独立授权的准备编排调用，不提供 CLI 或任意 SQL。
 * 初始核验成功也不代表原生基准、检查身份或远端后端回收通过。
 * @param {Runner} runner 同一本机 Docker 端口。
 * @param {RunningRecord} running 本次已登记且持续有效的运行态容器。
 */
export async function registerGatewayTrustDbInitial(runner, running) {
  if (!running || typeof running !== "object" || consumed.has(running)) throw failure("运行记录不可重复消费");
  try { verifyRunningGatewayTrustDbContainer(runner, running); } catch { throw failure("缺少本次有效运行记录"); }
  consumed.add(running);
  const hostFingerprint = running.runningFingerprint;
  function checkHost() {
    verifyRunningGatewayTrustDbContainer(runner, running);
    if (running.runningFingerprint !== hostFingerprint) throw failure("运行身份漂移");
  }
  let evidence;
  const failures = [];
  try {
    const args = buildGatewayTrustPsqlArgs(target, running.containerId, target.owner);
    const connection = await openGatewayTrustPsql(() => {
      checkHost();
      return runner.startPiped(args);
    }, listGatewayTrustInitialStatements());
    evidence = await verifyGatewayTrustInitialConnection(connection);
  } catch {
    failures.push("安装身份连接或初始核验未完成");
  }
  try { checkHost(); } catch { failures.push("连接后宿主核验未完成"); }
  if (failures.length || !evidence) throw failure(failures.join("；") || "缺少实际集群证据");
  const record = Object.freeze({ ...evidence, hostFingerprint });
  registered.set(record, { runner, running, systemIdentifier: evidence.systemIdentifier, hostFingerprint });
  return record;
}

/**
 * 从同进程实际查询登记恢复连接目标；不读取操作者提交的集群 ID 或容器 ID。
 * 只证明绑定身份仍有效，不代表历史空库状态仍成立。
 * @param {Runner} runner 原本机端口。
 * @param {unknown} record 实际登记对象。
 */
export function verifyRegisteredGatewayTrustDbInitial(runner, record) {
  if (!record || typeof record !== "object") throw failure("缺少实际集群记录");
  const entry = registered.get(record);
  if (!entry || entry.runner !== runner) throw failure("缺少实际集群记录");
  try {
    verifyRunningGatewayTrustDbContainer(runner, entry.running);
    if (entry.running.runningFingerprint !== entry.hostFingerprint) throw failure("运行身份漂移");
    return Object.freeze({
      containerId: entry.running.containerId,
      systemIdentifier: entry.systemIdentifier,
      hostFingerprint: entry.hostFingerprint,
    });
  } catch {
    registered.delete(record);
    throw failure("实际集群记录已失效");
  }
}
