import { isDeepStrictEqual } from "node:util";

// 仅 ADR-0080 11.8.134 已实机取证的成功代次，不从历史报告恢复运行记录。
export const gatewayTrustRetainedAuthTarget = Object.freeze({
  creationId: "69f7cf837d51a25cf627bbfa91a452eb",
  databaseId: "8ba2601f11b7e770aae7df1cb1c5f0905851bb2a3199db1edc95ad81f02ce45b",
  toolId: "97774ad0433ec17e59de7f723e385a3132d152998eb55ccc9546806f7364c528",
  networkId: "832a139eee3db21528fde8bedb818bf9e2f0dfd797c998de5e78312da272c158",
  volumeCreatedAt: "2026-12-14T07:37:56Z",
  buildReportDigest: "sha256:95cb540c79ee34ff43128b5d9d390fce9db9dbeb7b4bcc0a73e6e2ddc502611f",
});
const target = gatewayTrustRetainedAuthTarget;
const databaseExpected = Object.freeze({
  id: target.databaseId,
  image: "sha256:4ea94de574c17f0372722806c949757050fbb1cd7648410fe45d6bba275cc00e",
  status: "running",
  running: true,
  pid: 84108,
  createdAt: "2026-12-14T07:38:01.207294797Z",
  startedAt: "2026-12-14T07:38:32.555813376Z",
  finishedAt: "0001-01-01T00:00:00Z",
  exitCode: 0,
  oomKilled: false,
  errorFree: true,
  restartCount: 0,
});
const toolExpected = Object.freeze({
  id: target.toolId,
  image: "sha256:09e3758be961e89b9109b7fcceffc62ff47b871db8fb7130fff4da0f5532429e",
  status: "exited",
  running: false,
  pid: 0,
  createdAt: "2026-12-14T07:38:11.749778357Z",
  startedAt: "2026-12-14T07:38:55.221218889Z",
  finishedAt: "2026-12-14T07:38:59.908933127Z",
  exitCode: 0,
  oomKilled: false,
  errorFree: true,
  restartCount: 0,
});

/** @param {unknown} database 固定数据库生命周期投影。 @param {unknown} tool 固定工具生命周期投影。 */
export function assertGatewayTrustRetainedAuthLifecycle(database, tool) {
  if (!isDeepStrictEqual(database, databaseExpected) || !isDeepStrictEqual(tool, toolExpected)) {
    throw new Error("可信采集成功代次生命周期或固定身份不一致");
  }
}

/** @typedef {(args: string[], showOutput: boolean, timeout: number) => {status: number | null, stdout: string, error?: unknown}} DockerRun 已核验的本机执行端口。 */
/** @typedef {() => string} Read 已绑定的完整宿主快照指纹读取器。 */
/** @typedef {{run: DockerRun, read: Read, fingerprint: string}} Registration 私有一次性登记。 */
const fingerprintPattern = /^[0-9a-f]{64}$/u;

/** @param {Read} read 同一固定宿主读取器。 */
function readStable(read) {
  const first = read();
  const second = read();
  if (typeof first !== "string" || !fingerprintPattern.test(first) || first !== second) {
    throw new Error("可信采集成功代次宿主快照不稳定");
  }
  return first;
}

/** @param {string} fingerprint 已复核的完整宿主快照指纹。 @param {boolean} consumed 是否已经消费原登记。 */
function evidence(fingerprint, consumed) {
  return Object.freeze({
    status: consumed
      ? "GATEWAY_TRUST_RETAINED_AUTH_HOST_CONSUMED"
      : "GATEWAY_TRUST_RETAINED_AUTH_HOST_REGISTERED",
    creationId: target.creationId,
    databaseId: target.databaseId,
    toolId: target.toolId,
    networkId: target.networkId,
    hostFingerprint: fingerprint,
    registrationConsumed: consumed,
    clusterIdentityVerified: false,
    databaseAccessed: false,
    databaseAuthenticated: false,
    databaseWritten: false,
    databaseBackendsReclaimed: false,
    recordRecreated: false,
    reusableSession: false,
    startupAdmitted: false,
    databaseAdmissionPassed: false,
    planAdmitted: false,
    databaseWriteAdmitted: false,
    productionAdmitted: false,
  });
}

/** 纯进程内候选登记器；独立实例不能签发宿主模块的记录或实际操作许可。 */
export function createGatewayTrustRetainedAuthRegistry() {
  /** @type {WeakSet<DockerRun>} 已尝试登记的端口，失败后也不可重新登记。 */
  const attempted = new WeakSet();
  /** @type {WeakMap<object, Registration>} 仅原始冻结对象绑定原端口和读取器。 */
  const registrations = new WeakMap();
  /** @param {DockerRun} run 原本机端口。 @param {unknown} record 本实例签发的原对象。 */
  function take(run, record) {
    if (record === null || typeof record !== "object") {
      throw new Error("可信采集成功代次登记缺失、已消费或来源不一致");
    }
    const saved = registrations.get(record);
    registrations.delete(record);
    if (!saved || saved.run !== run) {
      throw new Error("可信采集成功代次登记缺失、已消费或来源不一致");
    }
    return saved;
  }

  /** @param {Registration} saved 已永久消费的私有记录。 */
  function verify(saved) {
    try {
      const fingerprint = readStable(saved.read);
      if (fingerprint !== saved.fingerprint) throw new Error("可信采集成功代次宿主指纹已漂移");
      return evidence(fingerprint, true);
    } catch {
      throw new Error("可信采集成功代次宿主消费复核失败；登记已废止，禁止重试");
    }
  }

  return Object.freeze({
    /** @param {DockerRun} run 原本机端口。 @param {Read} read 已绑定的完整宿主读取器。 */
    register(run, read) {
      if (typeof run !== "function" || typeof read !== "function" || attempted.has(run)) {
        throw new Error("可信采集成功代次登记入口无效或已使用");
      }
      attempted.add(run);
      try {
        const fingerprint = readStable(read);
        const record = evidence(fingerprint, false);
        registrations.set(record, { run, read, fingerprint });
        return record;
      } catch {
        throw new Error("可信采集成功代次宿主登记失败；保留现场，禁止重试");
      }
    },
    /** @param {DockerRun} run 原本机端口。 @param {unknown} record 本实例签发的原对象。 */
    consume(run, record) {
      return verify(take(run, record));
    },
    /** 仅供独立集群候选首尾复核，不签发数据库访问许可。 @param {DockerRun} run 原本机端口。 @param {unknown} record 原始宿主登记。 */
    beginCluster(run, record) {
      const saved = take(run, record);
      const consumed = verify(saved);
      let finished = false;
      return Object.freeze({
        evidence: consumed,
        finish() {
          if (finished) throw new Error("可信采集成功代次集群复核范围已结束");
          finished = true;
          verify(saved);
        },
      });
    },
  });
}
