import { EventEmitter } from "node:events";
import { isDeepStrictEqual } from "node:util";

const failure = "可信采集原生控制合成交接拒绝";
const usedClients = new WeakSet();
const token = "adui-fixed-synthetic-control-probe";
const sql = "SELECT 1 AS probe";

/** @typedef {{text: string, types: {getTypeParser: (oid: number, format?: string) => unknown}}} PgQuery 固定原生查询对象。 */
/** @typedef {{command: string, rows: unknown[]}} PgResult 底层实际命令标签及行。 */
/** @typedef {{query: (query: PgQuery) => Promise<PgResult>}} PgPort 已认证合成客户端的最小读取端口。 */
/** @typedef {EventEmitter & {query: (value: unknown) => Promise<PgResult>, end: () => Promise<void>}} DriverPort 仅本次受控逻辑端口。 */
/** @typedef {{query: (sql: string) => Promise<{rows: unknown[]}>}} Driver 原生公开驱动的固定读取投影。 */
/** @typedef {{connect: (token: string) => Promise<void>, close: () => Promise<void>}} Control 只用于装配与逻辑失效的控制端口。 */
/** @typedef {{createDriver: (port: DriverPort) => Driver, createControl: (create: (token: unknown, options: unknown) => Promise<Driver>) => Control}} Sdk 已独立审核的固定上游公开组件。 */

/**
 * 仅供固定 SCRAM 合成事务的 read 步骤使用；不得将端口自报当作真实认证证据。
 * 不返回上游控制器、驱动或活连接；实际连接关闭始终由外部认证传输门禁负责。
 * @param {PgPort} client 外部门禁已独占的同一合成客户端。
 * @param {Sdk} sdk 已独立验证原件及加载路径的 RC25 组件。
 * @param {AbortSignal} signal 外部认证与事务共用的取消信号。
 */
export async function runGatewayTrustNativeControlProbe(client, sdk, signal) {
  if (
    !client ||
    typeof client.query !== "function" ||
    usedClients.has(client) ||
    signal.aborted ||
    typeof sdk?.createDriver !== "function" ||
    typeof sdk.createControl !== "function"
  ) {
    throw new Error(failure);
  }
  usedClients.add(client);
  const query = client.query;
  const state = { phase: "prepare", creates: 0, queries: 0, ends: 0, failed: false };
  /** @type {PgResult | undefined} 实际底层固定查询证据。 */
  let observed;
  /** @type {Driver | undefined} 本次唯一受控驱动。 */
  let driver;
  /** @type {Control | undefined} 本次唯一控制装配。 */
  let control;

  /** @returns {never} 固定拒绝并永久失效。 */
  function deny() {
    state.failed = true;
    throw new Error(failure);
  }
  function assertActive() {
    if (state.failed || signal.aborted || client.query !== query) deny();
  }
  const port = Object.assign(new EventEmitter(), {
    /** @param {unknown} value 上游固定驱动生成的查询。 */
    query: async (value) => {
      assertActive();
      if (
        state.phase !== "read" ||
        state.queries !== 0 ||
        !value ||
        typeof value !== "object" ||
        Object.keys(value).length !== 2 ||
        !Object.hasOwn(value, "text") ||
        !Object.hasOwn(value, "types") ||
        !("text" in value) ||
        value.text !== sql ||
        !("types" in value) ||
        !value.types ||
        typeof value.types !== "object" ||
        !("getTypeParser" in value.types) ||
        typeof value.types.getTypeParser !== "function"
      )
        deny();
      state.queries++;
      const result = await query.call(client, {
        text: sql,
        types: { getTypeParser: value.types.getTypeParser.bind(value.types) },
      });
      assertActive();
      if (result.command !== "SELECT" || !isDeepStrictEqual(result.rows, [{ probe: 1 }])) deny();
      observed = { command: result.command, rows: [{ probe: 1 }] };
      return result;
    },
    // 上游关闭仅收回本次逻辑驱动；绝不调用底层 Client.end 或建立新连接。
    end: async () => {
      if (state.phase !== "close" || state.ends !== 0) deny();
      state.ends++;
    },
  });
  try {
    control = sdk.createControl(async (value, options) => {
      assertActive();
      if (
        state.phase !== "connect" ||
        state.creates !== 0 ||
        value !== token ||
        !isDeepStrictEqual(options, { sessionSettings: { DateStyle: "ISO" } })
      )
        deny();
      state.creates++;
      driver = sdk.createDriver(port);
      return driver;
    });
    state.phase = "connect";
    await control.connect(token);
    assertActive();
    if (state.creates !== 1 || !driver) deny();
    state.phase = "read";
    const result = await driver.query(sql);
    assertActive();
    if (state.queries !== 1 || !observed || !isDeepStrictEqual(result, { rows: observed.rows }))
      deny();
  } catch {
    state.failed = true;
  }
  state.phase = "close";
  try {
    if (control) await control.close();
  } catch {
    state.failed = true;
  }
  state.phase = "closed";
  // 上游 close 可能吞掉 end 的拒绝；必须独立核对逻辑收回，外部另行核对物理回收。
  if (state.failed || signal.aborted || client.query !== query || state.ends !== 1 || !observed) {
    throw new Error(failure);
  }
  return observed;
}
