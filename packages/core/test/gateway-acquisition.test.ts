import { expect, test } from "vite-plus/test";
import {
  GatewayAcquisitionSession,
  MAX_GATEWAY_BATCH_BYTES,
  MAX_GATEWAY_BATCH_SAMPLES,
  parseGatewayAcquisitionBatch,
  parseGatewayAcquisitionJson,
} from "../src/gateway-acquisition.ts";
import type {
  GatewayAcquisitionBatch,
  GatewayAcquisitionSample,
} from "../src/gateway-acquisition.ts";
import { TagDefinitionCatalog } from "../src/tag-definition.ts";
import type { TagDataType, TagDefinition } from "../src/tag-definition.ts";

const at = "2026-12-02T00:00:00.000Z";
const later = "2026-12-02T00:00:01.000Z";

function definition(tagId: string, dataType: TagDataType): TagDefinition {
  return { tagId, dataType, displayName: tagId, unit: null, description: "" };
}

const catalog = new TagDefinitionCatalog([
  definition("tank.level", "number"),
  definition("pump.running", "boolean"),
  definition("pump.name", "string"),
  definition("unknown", "unknown"),
]);

function level(overrides: Partial<GatewayAcquisitionSample> = {}): GatewayAcquisitionSample {
  return { tagId: "tank.level", value: 42, quality: "GOOD", sourceTimestamp: at, ...overrides };
}

function batch(
  samples: readonly GatewayAcquisitionSample[] = [level()],
  batchSequence = 1,
  kind: GatewayAcquisitionBatch["kind"] = "snapshot",
  sessionId = "gateway-a",
): GatewayAcquisitionBatch {
  return { contractVersion: 1, sessionId, batchSequence, kind, samples };
}

function session(mappedTagIds: readonly string[] = ["tank.level"]): GatewayAcquisitionSession {
  return new GatewayAcquisitionSession("gateway-a", catalog, mappedTagIds);
}

function wire(
  samples: readonly GatewayAcquisitionSample[] = [level()],
  sequence = 1,
  kind: GatewayAcquisitionBatch["kind"] = "snapshot",
  sessionId = "gateway-a",
): string {
  return JSON.stringify(batch(samples, sequence, kind, sessionId));
}

test("解析保留零值、布尔、空文本和未知源时间，并冻结独立副本", () => {
  const original = {
    ...batch(),
    samples: [
      { ...level({ value: 0 }) },
      { ...level({ tagId: "pump.running", value: false, sourceTimestamp: null }) },
      { ...level({ tagId: "pump.name", value: "" }) },
      { ...level({ tagId: "unknown", value: null, quality: "BAD" }) },
    ],
  };
  const parsed = parseGatewayAcquisitionBatch(original);
  const before = JSON.stringify(parsed);
  original.samples[0].value = 99;
  original.samples.push(level({ tagId: "extra" }));
  expect(JSON.stringify(parsed)).toBe(before);
  expect(parsed.samples.map((sample) => sample.value)).toEqual([0, false, "", null]);
  expect(parsed.samples[1].sourceTimestamp).toBe(null);
  expect(Object.isFrozen(parsed)).toBe(true);
  expect(Object.isFrozen(parsed.samples)).toBe(true);
  expect(Object.isFrozen(parsed.samples[0])).toBe(true);
});

test("拒绝未知契约版本和批次类型", () => {
  expect(() => parseGatewayAcquisitionBatch({ ...batch(), contractVersion: 2 })).toThrow(
    "采集契约版本不受支持",
  );
  expect(() => parseGatewayAcquisitionBatch({ ...batch(), kind: "heartbeat" })).toThrow(
    "采集批次类型无效",
  );
});

test("拒绝网关自报平台时间、投影序列、来源和额外字段", () => {
  expect(() => parseGatewayAcquisitionBatch({ ...batch(), provenance: "trusted" })).toThrow(
    "采集记录字段不符合契约",
  );
  expect(() =>
    parseGatewayAcquisitionBatch({ ...batch(), samples: [{ ...level(), serverTimestamp: at }] }),
  ).toThrow("采集记录字段不符合契约");
  expect(() =>
    parseGatewayAcquisitionBatch({ ...batch(), samples: [{ ...level(), sequence: 1 }] }),
  ).toThrow("采集记录字段不符合契约");
  const dangerous = Object.defineProperty({ ...batch() }, "__proto__", {
    value: {},
    enumerable: true,
  });
  expect(() => parseGatewayAcquisitionBatch(dangerous)).toThrow("采集记录字段不符合契约");
});

test("拒绝非法会话和 Tag 标识符", () => {
  expect(() => parseGatewayAcquisitionBatch({ ...batch(), sessionId: 123 })).toThrow(
    "采集会话 ID 无效",
  );
  expect(() => parseGatewayAcquisitionBatch({ ...batch(), sessionId: "gateway-a\n" })).toThrow(
    "采集会话 ID 无效",
  );
  expect(() => parseGatewayAcquisitionBatch(batch([level({ tagId: "a".repeat(129) })]))).toThrow(
    "采集 Tag ID 无效",
  );
});

test("批次序列仅接受正安全整数且不接受溢出", () => {
  expect(() => parseGatewayAcquisitionBatch(batch([level()], 0))).toThrow("采集批次序列号无效");
  expect(() => parseGatewayAcquisitionBatch(batch([level()], 1.5))).toThrow("采集批次序列号无效");
  expect(() => parseGatewayAcquisitionBatch(batch([level()], Number.MAX_SAFE_INTEGER + 1))).toThrow(
    "采集批次序列号无效",
  );
  expect(
    parseGatewayAcquisitionBatch(batch([level()], Number.MAX_SAFE_INTEGER)).batchSequence,
  ).toBe(Number.MAX_SAFE_INTEGER);
});

test("拒绝非有限数、非标量和过长文本", () => {
  expect(() => parseGatewayAcquisitionBatch(batch([level({ value: Number.NaN })]))).toThrow(
    "采集数值类型无效",
  );
  expect(() => parseGatewayAcquisitionBatch(batch([level({ value: Infinity })]))).toThrow(
    "采集数值类型无效",
  );
  expect(() =>
    parseGatewayAcquisitionBatch({ ...batch(), samples: [{ ...level(), value: {} }] }),
  ).toThrow("采集数值类型无效");
  expect(() => parseGatewayAcquisitionBatch(batch([level({ value: "中".repeat(8193) })]))).toThrow(
    "采集文本值过长",
  );
  expect(
    parseGatewayAcquisitionBatch(batch([level({ value: "中".repeat(8192) })])).samples[0].value,
  ).toBe("中".repeat(8192));
});

test("拒绝网关派生过期质量及正常空值，保留坏质量空值", () => {
  expect(() =>
    parseGatewayAcquisitionBatch({ ...batch(), samples: [{ ...level(), quality: "STALE" }] }),
  ).toThrow("采集质量状态无效");
  expect(() => parseGatewayAcquisitionBatch(batch([level({ value: null })]))).toThrow(
    "正常采样必须具有有效非空值",
  );
  expect(
    parseGatewayAcquisitionBatch(batch([level({ quality: "BAD", value: null })])).samples[0],
  ).toEqual(level({ quality: "BAD", value: null }));
});

test("拒绝自动滚动日期、二十四时、无时区和超毫秒精度", () => {
  const invalid = [
    "2026-02-30T00:00:00.000Z",
    "2026-12-02T24:00:00.000Z",
    "2026-12-02T00:00:00.000",
    "2026-12-02T00:00:00.0001Z",
    "2026-12-02T09:00:00.000+09:00",
  ];
  const results = invalid.map(
    (sourceTimestamp) => () => parseGatewayAcquisitionBatch(batch([level({ sourceTimestamp })])),
  );
  expect(
    results.every((run) => {
      try {
        run();
        return false;
      } catch (error) {
        return (
          error instanceof TypeError && error.message === "采集源时间必须为规范 UTC 毫秒时间或空值"
        );
      }
    }),
  ).toBe(true);
});

test("样本数量边界精确且重复 Tag 整批拒绝", () => {
  const samples = Array.from({ length: MAX_GATEWAY_BATCH_SAMPLES }, (_, index) =>
    level({ tagId: "tag-" + index }),
  );
  expect(parseGatewayAcquisitionBatch(batch(samples)).samples.length).toBe(
    MAX_GATEWAY_BATCH_SAMPLES,
  );
  expect(() => parseGatewayAcquisitionBatch(batch([...samples, level()]))).toThrow(
    "采集样本数量无效",
  );
  expect(() => parseGatewayAcquisitionBatch(batch([]))).toThrow("采集样本数量无效");
  expect(() => parseGatewayAcquisitionBatch(batch([level(), level()]))).toThrow(
    "采集批次存在重复 Tag",
  );
});

test("拒绝稀疏样本、额外数组属性及访问器而不执行 getter", () => {
  const sparse = [level()];
  sparse.length = 2;
  expect(Object.hasOwn(sparse, 1)).toBe(false);
  expect(() => parseGatewayAcquisitionBatch(batch(sparse))).toThrow("采集样本必须为稠密普通数组");
  const extended = Object.assign([level()], { extra: true });
  expect(() => parseGatewayAcquisitionBatch(batch(extended))).toThrow("采集样本必须为稠密普通数组");
  let reads = 0;
  const accessor = Object.defineProperty([level()], "0", {
    get() {
      reads += 1;
      return level();
    },
  });
  expect(() => parseGatewayAcquisitionBatch(batch(accessor))).toThrow("采集字段必须为自有数据属性");
  expect(reads).toBe(0);
});

test("拒绝非普通对象和记录访问器，不读取恶意字段", () => {
  const inherited: unknown = Object.create(batch());
  expect(() => parseGatewayAcquisitionBatch(inherited)).toThrow("采集记录必须为普通对象");
  let reads = 0;
  const accessor = Object.defineProperty({ ...batch() }, "sessionId", {
    get() {
      reads += 1;
      return "gateway-a";
    },
  });
  expect(() => parseGatewayAcquisitionBatch(accessor)).toThrow("采集字段必须为自有数据属性");
  expect(reads).toBe(0);
});

test("原始文本恰好达到字节上限可解析，超出先于 JSON 解析拒绝", () => {
  const text = wire();
  const limit = text + " ".repeat(MAX_GATEWAY_BATCH_BYTES - text.length);
  expect(parseGatewayAcquisitionJson(limit)).toEqual(batch());
  expect(() => parseGatewayAcquisitionJson(limit + " ")).toThrow("采集报文超过字节上限");
  expect(() =>
    parseGatewayAcquisitionJson("中".repeat(Math.floor(MAX_GATEWAY_BATCH_BYTES / 3) + 1)),
  ).toThrow("采集报文超过字节上限");
  expect(() => parseGatewayAcquisitionJson("{")).toThrow("采集报文 JSON 无效");
});

test("结构化输入与多字节报文均无法绕过整批字节预算", () => {
  const samples = Array.from({ length: 48 }, (_, index) =>
    level({ tagId: "tag-" + index, value: "中".repeat(8192) }),
  );
  const oversized = batch(samples);
  expect(JSON.stringify(oversized).length).toBeLessThan(MAX_GATEWAY_BATCH_BYTES);
  expect(() => parseGatewayAcquisitionBatch(oversized)).toThrow("采集报文超过字节上限");
  expect(() => parseGatewayAcquisitionJson(JSON.stringify(oversized))).toThrow(
    "采集报文超过字节上限",
  );
});

test("会话映射必须是有界、唯一且来自已有工程目录", () => {
  expect(() => session([])).toThrow("采集会话映射数量无效");
  expect(() =>
    session(Array.from({ length: MAX_GATEWAY_BATCH_SAMPLES + 1 }, () => "tank.level")),
  ).toThrow("采集会话映射数量无效");
  expect(() => session(["tank.level", "tank.level"])).toThrow("采集会话映射 Tag 无效或重复");
  expect(() => session(["missing"])).toThrow("采集会话映射包含未定义 Tag");
});

test("完整快照先于增量，接收时间由独立平台参数提供", () => {
  const current = session();
  expect(current.snapshot()).toEqual({
    sessionId: "gateway-a",
    status: "WAITING_SNAPSHOT",
    lastBatchSequence: 0,
    lastReceivedAt: null,
  });
  expect(current.accept(wire(), at)).toEqual({
    status: "ACCEPTED",
    batch: batch(),
    receivedAt: at,
  });
  const samples = [level({ value: 43, sourceTimestamp: null })];
  expect(current.accept(wire(samples, 2, "delta"), later)).toEqual({
    status: "ACCEPTED",
    batch: batch(samples, 2, "delta"),
    receivedAt: later,
  });
  expect(current.snapshot()).toEqual({
    sessionId: "gateway-a",
    status: "ACTIVE",
    lastBatchSequence: 2,
    lastReceivedAt: later,
  });
  expect(Object.isFrozen(current.snapshot())).toBe(true);
});

test("首批增量不能建立快照且终止本会话", () => {
  const current = session();
  expect(current.accept(wire([level()], 1, "delta"), at)).toEqual({
    status: "REJECTED",
    code: "SNAPSHOT_REQUIRED",
  });
  expect(current.snapshot().status).toBe("RESYNC_REQUIRED");
  expect(current.accept(wire(), at)).toEqual({ status: "REJECTED", code: "RESYNC_REQUIRED" });
  expect(current.snapshot().lastBatchSequence).toBe(0);
});

test("不完整快照整批拒绝，补齐登记 Tag 后可建立首份快照", () => {
  const current = session(["tank.level", "pump.running"]);
  const before = current.snapshot();
  expect(current.accept(wire(), at)).toEqual({ status: "REJECTED", code: "INCOMPLETE_SNAPSHOT" });
  expect(current.snapshot()).toEqual(before);
  expect(
    current.accept(wire([level(), level({ tagId: "pump.running", value: false })]), at).status,
  ).toBe("ACCEPTED");
});

test("混合合法和越权 Tag 的增量不推进水位或接收时间", () => {
  const current = session();
  expect(current.accept(wire(), at).status).toBe("ACCEPTED");
  const before = current.snapshot();
  expect(
    current.accept(
      wire([level(), level({ tagId: "pump.running", value: false })], 2, "delta"),
      later,
    ),
  ).toEqual({ status: "REJECTED", code: "TAG_NOT_MAPPED" });
  expect(current.snapshot()).toEqual(before);
  expect(current.accept(wire([level()], 2, "delta"), later).status).toBe("ACCEPTED");
});

test("类型不匹配和非法报文拒绝时不产生半批次水位", () => {
  const current = session(["tank.level", "pump.running"]);
  const valid = [level(), level({ tagId: "pump.running", value: true })];
  expect(current.accept(wire(valid), at).status).toBe("ACCEPTED");
  const before = current.snapshot();
  expect(
    current.accept(wire([level(), level({ tagId: "pump.running", value: 1 })], 2, "delta"), later),
  ).toEqual({ status: "REJECTED", code: "TAG_TYPE_MISMATCH" });
  expect(current.accept("{", later)).toEqual({ status: "REJECTED", code: "INVALID_BATCH" });
  expect(current.snapshot()).toEqual(before);
  expect(current.accept(wire(valid, 2, "delta"), later).status).toBe("ACCEPTED");
});

test("未知类型仅允许坏质量空值，不能宣称正常", () => {
  const current = session(["unknown"]);
  const before = current.snapshot();
  expect(current.accept(wire([level({ tagId: "unknown" })]), at)).toEqual({
    status: "REJECTED",
    code: "TAG_TYPE_MISMATCH",
  });
  expect(
    current.accept(wire([level({ tagId: "unknown", quality: "UNCERTAIN", value: null })]), at),
  ).toEqual({ status: "REJECTED", code: "TAG_TYPE_MISMATCH" });
  expect(current.snapshot()).toEqual(before);
  expect(
    current.accept(wire([level({ tagId: "unknown", quality: "BAD", value: null })]), at).status,
  ).toBe("ACCEPTED");
});

test("重复及乱序批次不更新水位和新鲜度", () => {
  const current = session();
  expect(current.accept(wire(), at).status).toBe("ACCEPTED");
  expect(current.accept(wire([level()], 2, "delta"), at).status).toBe("ACCEPTED");
  const before = current.snapshot();
  expect(current.accept(wire(), later)).toEqual({ status: "REJECTED", code: "OUT_OF_ORDER" });
  expect(current.accept(wire([level()], 2, "delta"), later)).toEqual({
    status: "REJECTED",
    code: "OUT_OF_ORDER",
  });
  expect(current.snapshot()).toEqual(before);
});

test("批次缺口必须重新同步，同一会话无法补包复活", () => {
  const current = session();
  expect(current.accept(wire(), at).status).toBe("ACCEPTED");
  expect(current.accept(wire([level()], 3, "delta"), later)).toEqual({
    status: "REJECTED",
    code: "SEQUENCE_GAP",
  });
  expect(current.snapshot()).toEqual({
    sessionId: "gateway-a",
    status: "RESYNC_REQUIRED",
    lastBatchSequence: 1,
    lastReceivedAt: at,
  });
  expect(current.accept(wire([level()], 2, "delta"), later)).toEqual({
    status: "REJECTED",
    code: "RESYNC_REQUIRED",
  });
  expect(current.accept(wire(), later)).toEqual({ status: "REJECTED", code: "RESYNC_REQUIRED" });
});

test("递增序列的第二份快照不能重置活动会话", () => {
  const current = session();
  expect(current.accept(wire(), at).status).toBe("ACCEPTED");
  expect(current.accept(wire([level()], 2), later)).toEqual({
    status: "REJECTED",
    code: "SNAPSHOT_ALREADY_ACCEPTED",
  });
  expect(current.snapshot().status).toBe("RESYNC_REQUIRED");
  expect(current.snapshot().lastBatchSequence).toBe(1);
  expect(current.snapshot().lastReceivedAt).toBe(at);
});

test("错会话的大序列消息不能影响当前会话，映射不会随外部数组改变", () => {
  const ids = ["tank.level"];
  const current = session(ids);
  ids.push("pump.running");
  const before = current.snapshot();
  expect(current.accept(wire([level()], 99, "delta", "gateway-b"), later)).toEqual({
    status: "REJECTED",
    code: "SESSION_MISMATCH",
  });
  expect(current.snapshot()).toEqual(before);
  expect(current.accept(wire(), at).status).toBe("ACCEPTED");
  expect(
    current.accept(wire([level({ tagId: "pump.running", value: true })], 2, "delta"), later),
  ).toEqual({
    status: "REJECTED",
    code: "TAG_NOT_MAPPED",
  });
});

test("等待快照也拒绝非法平台时间，倒退时钟使活动会话失效", () => {
  const current = session();
  expect(current.accept(wire(), "2026-02-30T00:00:00.000Z")).toEqual({
    status: "REJECTED",
    code: "INVALID_RECEIVED_AT",
  });
  expect(current.snapshot().lastBatchSequence).toBe(0);
  expect(current.accept(wire(), later).status).toBe("ACCEPTED");
  expect(current.accept(wire([level()], 2, "delta"), at)).toEqual({
    status: "REJECTED",
    code: "CLOCK_ROLLBACK",
  });
  expect(current.snapshot().status).toBe("RESYNC_REQUIRED");
  expect(current.snapshot().lastReceivedAt).toBe(later);
  expect(current.snapshot().lastBatchSequence).toBe(1);
});

test("同毫秒接收允许推进批次且设备源时间不作为全局顺序", () => {
  const current = session();
  expect(current.accept(wire(), later).status).toBe("ACCEPTED");
  const samples = [level({ sourceTimestamp: "2026-12-01T00:00:00.000Z" })];
  expect(current.accept(wire(samples, 2, "delta"), later)).toEqual({
    status: "ACCEPTED",
    batch: batch(samples, 2, "delta"),
    receivedAt: later,
  });
});

test("关闭幂等且旧会话无法复活，新会话从独立快照开始", () => {
  const current = session();
  expect(current.accept(wire(), at).status).toBe("ACCEPTED");
  current.close();
  current.close();
  expect(current.accept(wire([level()], 2, "delta"), later)).toEqual({
    status: "REJECTED",
    code: "SESSION_CLOSED",
  });
  const next = new GatewayAcquisitionSession("gateway-b", catalog, ["tank.level"]);
  expect(next.accept(wire(), later)).toEqual({ status: "REJECTED", code: "SESSION_MISMATCH" });
  expect(next.accept(wire([level()], 1, "snapshot", "gateway-b"), later).status).toBe("ACCEPTED");
  expect(next.snapshot().lastBatchSequence).toBe(1);
  expect(current.snapshot().lastReceivedAt).toBe(at);
  expect(current.snapshot().status).toBe("CLOSED");
});
