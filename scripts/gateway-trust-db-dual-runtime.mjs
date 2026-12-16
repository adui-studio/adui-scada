import { isDeepStrictEqual } from "node:util";

const neverStarted = "0001-01-01T00:00:00Z";
const secretDirectory = "/run/adui-scada-gateway-trust";
const failure = "可信采集双容器数据库交接证据不一致";

/** @param {unknown} condition 已审核快照的过渡约束。 */
function requireMatch(condition) {
  if (!condition) throw new Error(failure);
}

/** @param {unknown} value 待比较的已审核对象。 @returns {Record<string, unknown>} 对象投影。 */
function object(value) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) throw new Error(failure);
  return Object.fromEntries(Object.entries(value));
}

/** @param {Record<string, unknown>} value 已审核对象。 @param {string[]} omitted 仅允许变化的固定字段。 */
function omit(value, omitted) {
  return Object.fromEntries(Object.entries(value).filter(([key]) => !omitted.includes(key)));
}

/** @param {unknown} value 原容器完整标识。 @returns {value is string} 完整小写标识。 */
function isId(value) {
  return typeof value === "string" && value.length === 64 && /^[0-9a-f]{64}$/u.test(value);
}

/** @param {unknown} raw 已由宿主独立严格审核的双容器快照。 @param {boolean} running 数据库是否已经交接。 */
function stableSnapshot(raw, running) {
  const snapshot = object(raw);
  const db = object(snapshot.db);
  const container = object(db.container);
  const network = object(db.network);
  const roster = object(snapshot.roster);
  const tool = object(snapshot.tool);
  const toolState = object(tool.State);
  const id = container.id;
  requireMatch(isId(id) && isId(tool.Id) && id !== tool.Id);
  requireMatch(
    container.status === (running ? "running" : "created") &&
      container.running === running &&
      container.paused === false &&
      container.restarting === false &&
      container.dead === false &&
      container.restartCount === 0,
  );
  requireMatch(
    running
      ? typeof container.startedAt === "string" &&
          container.startedAt !== neverStarted &&
          Number.isFinite(Date.parse(container.startedAt))
      : container.startedAt === neverStarted,
  );
  requireMatch(
    toolState.Status === "created" &&
      toolState.Running === false &&
      toolState.StartedAt === neverStarted &&
      toolState.Paused === false &&
      toolState.Restarting === false &&
      toolState.Dead === false &&
      tool.RestartCount === 0,
  );
  const members = network.members === null ? {} : object(network.members);
  const memberIds = Object.keys(members);
  requireMatch(isDeepStrictEqual(roster.networkMemberIds, memberIds));
  requireMatch(
    (!running && memberIds.length === 0) ||
      (memberIds.length === 1 &&
        memberIds[0] === id &&
        typeof id === "string" &&
        typeof container.name === "string" &&
        container.name.startsWith("/") &&
        object(members[id]).Name === container.name.slice(1)),
  );
  const networks = container.networks === null ? {} : object(container.networks);
  const endpoints = Object.keys(networks);
  requireMatch(
    (!running && endpoints.length === 0) ||
      (endpoints.length === 1 &&
        endpoints[0] === network.name &&
        (object(networks[endpoints[0]]).NetworkID === network.id ||
          (!running && object(networks[endpoints[0]]).NetworkID === ""))),
  );
  // Docker 在网络端点建立时可补充固定 EXPOSE 端口的空映射，并未发布宿主端口。
  // 仅规范化已知三种无发布形状，其他端口、绑定和缺失字段仍拒绝。
  requireMatch(
    container.ports === null ||
      isDeepStrictEqual(container.ports, {}) ||
      isDeepStrictEqual(container.ports, { "5432/tcp": null }),
  );
  if (!Array.isArray(container.mounts)) throw new Error(failure);
  const mounts = container.mounts.map(object);
  const volumes = mounts.filter((mount) => mount.Type === "volume");
  const memory = mounts.filter((mount) => mount.Type === "tmpfs");
  requireMatch(
    volumes.length === 1 &&
      memory.length <= 1 &&
      mounts.length === volumes.length + memory.length &&
      memory.every(
        (mount) => mount.Destination === secretDirectory && mount.RW === true && !mount.Source,
      ),
  );
  return {
    ...snapshot,
    db: {
      ...db,
      network: omit(network, ["members"]),
      container: {
        ...omit(container, ["status", "running", "startedAt", "networks", "mounts", "ports"]),
        mounts: volumes,
      },
    },
    roster: omit(roster, ["networkMemberIds"]),
  };
}

/**
 * 比较已经分别通过宿主门禁的停止态及数据库交接态；工具必须从未启动。
 * 仅允许数据库生命周期、独占网络端点、固定未发布端口及 tmpfs 展示形态变化。
 * 不执行命令、不签发审批、不证明实际网络命名空间或数据库认证。
 * @param {unknown} before 已审核的双停止态快照。
 * @param {unknown} after 已审核的数据库交接态快照。
 */
export function reviewGatewayTrustDualDatabaseTransition(before, after) {
  requireMatch(isDeepStrictEqual(stableSnapshot(before, false), stableSnapshot(after, true)));
}
