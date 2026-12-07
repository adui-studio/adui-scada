import assert from "node:assert/strict";
import { test } from "node:test";
import { createMultiprotocolLab } from "../src/multiprotocol-lab.ts";
import { createMultiprotocolProgressWriter } from "../src/multiprotocol-lab-progress.ts";
import { GatewayAcquisitionHost } from "../src/acquisition-host.ts";
import { createSyntheticGatewayCatalog } from "../src/synthetic-driver.ts";
import { createModbusLabCatalog } from "../src/drivers/modbus/modbus-lab-catalog.ts";
import { createMqttLabCatalog } from "../src/drivers/mqtt/mqtt-lab-catalog.ts";

const ids = ["opcua", "modbus", "mqtt"];
const tags = {
  opcua: ["lab.gateway.level", "lab.gateway.running", "lab.gateway.status", "lab.gateway.unknown"],
  modbus: ["lab.modbus.running", "lab.modbus.alarm", "lab.modbus.level", "lab.modbus.pressure"],
  mqtt: ["lab.mqtt.running", "lab.mqtt.alarm", "lab.mqtt.level", "lab.mqtt.pressure"],
};
const sessionSuffix = "12345678-1234-4234-8234-123456789abc";
const signal = new AbortController().signal;
const qualities = ["GOOD", "GOOD", "UNCERTAIN", "BAD", "GOOD", "GOOD"];
const expectedQualities = ["BAD", "GOOD", "UNCERTAIN"];

function fixtureCatalogs() {
  return {
    opcua: createSyntheticGatewayCatalog(),
    modbus: createModbusLabCatalog(),
    mqtt: createMqttLabCatalog(),
  };
}

function samples(sourceId, index) {
  const phase = (index + 2) % qualities.length;
  const quality = qualities[phase];
  const timestamp = new Date(Date.UTC(2026, 11, 5, 0, 0, index)).toISOString();
  const value = quality === "BAD" ? null : 40 + phase;
  const row = (position, scalar, status, time = null) => ({
    tagId: tags[sourceId][position],
    value: scalar,
    quality: status,
    sourceTimestamp: time,
  });
  if (sourceId === "opcua")
    return [
      row(0, value, quality, quality === "BAD" ? null : timestamp),
      row(1, true, "GOOD", timestamp),
      row(2, "运行", "GOOD", timestamp),
      row(3, null, "BAD"),
    ];
  return [
    row(0, phase % 2 === 0, "GOOD"),
    row(1, phase === 4, "GOOD"),
    row(2, value, quality),
    row(3, 12 + phase / 4, "GOOD"),
  ];
}

function batch(sourceId, index) {
  return {
    contractVersion: 1,
    sessionId: sourceId + "-" + sessionSuffix,
    batchSequence: index + 1,
    kind: index === 0 ? "snapshot" : "delta",
    samples: samples(sourceId, index),
  };
}

function successfulResults() {
  return ids.map((sourceId) => ({
    sourceId,
    result: {
      code: "COMPLETED",
      cleanup: "CLOSED",
      quarantined: false,
      deliveredBatches: 18,
      retries: 0,
    },
  }));
}

function fixture() {
  return createMultiprotocolLab(fixtureCatalogs(), () => {
    throw new Error("证据专项不得打开真实驱动");
  });
}

async function fill(lab, excluded = null) {
  for (let index = 0; index < 18; index += 1) {
    for (const source of lab.sources) {
      if (source.sourceId !== excluded) await source.emit(batch(source.sourceId, index), signal);
    }
  }
}

function assertPassed(result) {
  assert.equal(result.verification.status, "PASS");
  assert.deepEqual(result.faultRecords, []);
  assert.equal(result.verification.sourceCount, 3);
  assert.equal(result.verification.readCount, 54);
  assert.equal(result.verification.sampleCount, 216);
  assert.equal(result.verification.quarantined, false);
  assert.equal(result.records.length, 57);
  const decoded = result.records.map((line) => JSON.parse(line));
  for (const [index, transport] of ["OPCUA", "MODBUS_TCP", "MQTT"].entries()) {
    const group = decoded.slice(index * 19, (index + 1) * 19);
    assert.ok(
      group.every((record) => record.mode === "SIMULATION" && record.transport === transport),
    );
    assert.deepEqual(
      group.slice(0, 18).map((record) => record.batch.batchSequence),
      Array.from({ length: 18 }, (_, i) => i + 1),
    );
    assert.equal(group[0].batch.kind, "snapshot");
    assert.equal(new Set(group.slice(0, 18).map((record) => record.batch.sessionId)).size, 1);
    assert.deepEqual(group[18].verification.levelQualities, expectedQualities);
    assert.equal(group[18].verification.status, "PASS");
    assert.equal(group[18].verification.readCount, 18);
    assert.equal(group[18].verification.sampleCount, 72);
  }
  assert.equal(
    new Set(decoded.filter((record) => record.batch).map((record) => record.batch.sessionId)).size,
    3,
  );
}

void test("三协议证据：固定来源、映射与调度，构造期间不打开驱动", () => {
  const calls = [];
  const lab = createMultiprotocolLab(fixtureCatalogs(), (sourceId) => {
    calls.push(sourceId);
    return {
      connect: () => Promise.resolve(),
      read: () => Promise.resolve([]),
      close: () => Promise.resolve(),
    };
  });
  assert.deepEqual(
    lab.sources.map((source) => source.sourceId),
    ids,
  );
  assert.deepEqual(
    lab.sources.map((source) => source.schedule.intervalMs),
    [1100, 1100, 0],
  );
  assert.deepEqual(
    lab.sources.map((source) => source.schedule.operationTimeoutMs),
    [7000, 7000, 4000],
  );
  assert.ok(
    lab.sources.every(
      (source) => source.schedule.maxRetries === 0 && source.schedule.batchLimit === 18,
    ),
  );
  assert.equal(new Set(lab.sources.flatMap((source) => source.mappedTagIds)).size, 12);
  assert.deepEqual(calls, []);
  for (const source of lab.sources) assert.ok(source.createDriver());
  assert.deepEqual(calls, ids);
  const catalogs = fixtureCatalogs();
  catalogs.modbus = catalogs.opcua;
  assert.throws(
    () =>
      createMultiprotocolLab(catalogs, () => {
        throw new Error("不得创建驱动");
      }),
    /固定契约/u,
  );
});

void test("三协议证据：交错接收五十四批，按独立来源生成五十七条记录", async () => {
  const lab = fixture();
  await fill(lab);
  assertPassed(lab.finish(successfulResults(), false));
  assert.throws(() => lab.finish(successfulResults(), false), /不得重复/u);
});

void test("三协议证据：跨来源批次与映射串线只锁定故障来源", async () => {
  for (const invalid of [
    batch("mqtt", 0),
    { ...batch("modbus", 0), samples: samples("opcua", 0) },
  ]) {
    const lab = fixture();
    const modbus = lab.sources[1];
    assert.throws(() => modbus.emit(invalid, signal), /固定契约/u);
    assert.throws(() => modbus.emit(batch("modbus", 0), signal), /固定契约/u);
    await fill(lab, "modbus");
    const result = lab.finish(successfulResults(), false);
    assert.equal(result.verification.status, "FAILED");
    assert.deepEqual(result.records, []);
    assert.deepEqual(
      result.verification.sources.map((source) => source.status),
      ["PASS", "FAILED", "PASS"],
    );
    assert.equal(result.verification.readCount, 36);
  }
});

void test("三协议证据：拒绝 OPC UA 源时间回退、Modbus 非法时间及 MQTT 周期跳步", async () => {
  const lab = fixture();
  const [opcua, modbus, mqtt] = lab.sources;
  await opcua.emit(batch("opcua", 0), signal);
  assert.throws(
    () => opcua.emit({ ...batch("opcua", 1), samples: samples("opcua", 0) }, signal),
    /固定契约/u,
  );
  const wrongTime = batch("modbus", 0);
  wrongTime.samples[0].sourceTimestamp = "2026-12-05T00:00:00.000Z";
  assert.throws(() => modbus.emit(wrongTime, signal), /固定契约/u);
  await mqtt.emit(batch("mqtt", 0), signal);
  assert.throws(
    () => mqtt.emit({ ...batch("mqtt", 1), samples: samples("mqtt", 2) }, signal),
    /固定契约/u,
  );
  const result = lab.finish(successfulResults(), false);
  assert.equal(result.verification.status, "FAILED");
  assert.deepEqual(result.records, []);
});

void test("三协议证据：任一结果不完整、未关闭、被隔离或重试均不得整体通过", async () => {
  const variants = [
    (results) => results.slice(0, 2),
    (results) => [results[1], results[0], results[2]],
    (results) =>
      results.map((item) =>
        item.sourceId === "modbus"
          ? { ...item, result: { ...item.result, cleanup: "FAILED", quarantined: true } }
          : item,
      ),
    (results) =>
      results.map((item) =>
        item.sourceId === "mqtt" ? { ...item, result: { ...item.result, retries: 1 } } : item,
      ),
    (results) =>
      results.map((item) =>
        item.sourceId === "opcua"
          ? { ...item, result: { ...item.result, deliveredBatches: 17 } }
          : item,
      ),
  ];
  for (const change of variants) {
    const lab = fixture();
    await fill(lab);
    const result = lab.finish(change(successfulResults()), false);
    assert.equal(result.verification.status, "FAILED");
    assert.deepEqual(result.records, []);
  }
  const lab = fixture();
  await fill(lab);
  assert.equal(lab.finish(successfulResults(), true).verification.status, "FAILED");
});

void test("三协议证据：记录数、字节预算、取消与完成后写入受限", async () => {
  const full = fixture();
  await fill(full);
  assert.throws(() => full.sources[0].emit(batch("opcua", 18), signal), /固定契约/u);
  assert.equal(full.finish(successfulResults(), false).verification.status, "FAILED");
  const large = fixture();
  const oversized = batch("opcua", 0);
  oversized.samples[2].value = "中".repeat(4096);
  assert.throws(() => large.sources[0].emit(oversized, signal), /固定契约/u);
  const cancelled = fixture();
  const controller = new AbortController();
  controller.abort();
  assert.throws(() => cancelled.sources[2].emit(batch("mqtt", 0), controller.signal), /固定契约/u);
  const finished = fixture();
  finished.finish([], false);
  assert.throws(() => finished.sources[1].emit(batch("modbus", 0), signal), /固定契约/u);
});

async function runWithHost(failModbus, faultSource, readFaultAfter) {
  // 实际共享 Host 与三个实际 Tag 目录，驱动替身只提供固定样本，不连接任何网络。
  const opened = new Set();
  const closed = new Set();
  let release = () => {};
  const barrier = new Promise((resolve) => {
    release = resolve;
  });
  const lab = createMultiprotocolLab(
    {
      opcua: createSyntheticGatewayCatalog(),
      modbus: createModbusLabCatalog(),
      mqtt: createMqttLabCatalog(),
    },
    (sourceId) => {
      let index = 0;
      return {
        connect: async () => {
          opened.add(sourceId);
          if (opened.size === 3) release();
          await barrier;
          if (sourceId === faultSource && readFaultAfter === undefined)
            throw new Error("测试连接故障");
        },
        read: () => {
          if (sourceId === faultSource && index === readFaultAfter)
            return Promise.reject(new Error("测试中途读故障"));
          const current = samples(sourceId, index);
          index += 1;
          if (failModbus && sourceId === "modbus" && index === 2) current[0].tagId = "unknown-tag";
          return Promise.resolve(current);
        },
        close: () => {
          closed.add(sourceId);
          return Promise.resolve();
        },
      };
    },
  );
  // 仅测试缩短轮询间隔；生产候选的固定间隔由上面的专项验证。
  const sources = lab.sources.map((source) => ({
    ...source,
    schedule: {
      ...source.schedule,
      intervalMs: 0,
      operationTimeoutMs: 1000,
      cancellationGraceMs: 50,
    },
  }));
  const host = new GatewayAcquisitionHost(sources, 3);
  const results = await host.run();
  assert.equal(opened.size, 3);
  assert.equal(closed.size, 3);
  return lab.finish(
    results,
    false,
    faultSource,
    readFaultAfter === undefined ? "CONNECT_FAILURE" : "READ_FAILURE",
  );
}

void test("联合 Host：三来源同时连接且独立完成共享采集契约", async () => {
  assertPassed(await runWithHost(false));
});

void test("联合 Host：单来源无效批次不阻止另外两来源完成", async () => {
  const result = await runWithHost(true);
  assert.equal(result.verification.status, "FAILED");
  assert.deepEqual(result.records, []);
  assert.deepEqual(
    result.verification.sources.map((source) => source.status),
    ["PASS", "FAILED", "PASS"],
  );
  assert.equal(result.verification.sources[1].readCount, 1);
  assert.equal(result.verification.sources[1].runCode, "INVALID_BATCH");
  assert.equal(result.verification.sources[0].readCount, 18);
  assert.equal(result.verification.sources[2].readCount, 18);
});

function connectionFailureResults(sourceId, patch) {
  return successfulResults().map((item) =>
    item.sourceId === sourceId
      ? {
          ...item,
          result: { ...item.result, code: "CONNECT_FAILED", deliveredBatches: 0, ...patch },
        }
      : item,
  );
}

function assertFaultEvidence(result, sourceId, code) {
  assert.equal(result.verification.status, "FAILED");
  assert.deepEqual(result.records, []);
  assert.equal(result.verification.readCount, 36);
  assert.equal(result.verification.sampleCount, 144);
  assert.equal(result.faultRecords.length, 39);
  const records = result.faultRecords.map((line) => JSON.parse(line));
  const last = records.at(-1);
  assert.deepEqual(last, {
    mode: "SIMULATION",
    transport: "MULTIPROTOCOL_FAULT",
    verification: {
      ...result.verification,
      faultContractVersion: 1,
      scenario: "CONNECT_FAILURE",
      faultSourceId: sourceId,
    },
  });
  const failed = result.verification.sources.find((source) => source.sourceId === sourceId);
  assert.deepEqual(failed, {
    sourceId,
    status: "FAILED",
    readCount: 0,
    sampleCount: 0,
    levelQualities: [],
    runCode: code,
    cleanup: "CLOSED",
    quarantined: false,
    retries: 0,
  });
  const healthy = ids.filter((id) => id !== sourceId);
  const batches = records.filter((record) => Object.hasOwn(record, "batch"));
  assert.equal(batches.length, 36);
  for (const id of healthy) {
    const group = batches.filter((record) => record.batch.sessionId.startsWith(id + "-"));
    assert.deepEqual(
      group.map((record) => record.batch.batchSequence),
      Array.from({ length: 18 }, (_, i) => i + 1),
    );
    assert.equal(new Set(group.map((record) => record.batch.sessionId)).size, 1);
    for (const record of group) {
      assert.deepEqual(
        record.batch.samples.map((sample) => sample.tagId),
        tags[id],
      );
    }
  }
}

void test("连接故障证据：三个固定来源均可独立失败且健康来源保留完整批次", async () => {
  for (const id of ids) {
    for (const code of ["CONNECT_FAILED", "CONNECT_TIMEOUT"]) {
      const lab = fixture();
      await fill(lab, id);
      assertFaultEvidence(lab.finish(connectionFailureResults(id, { code }), false, id), id, code);
    }
  }
});

void test("连接故障证据：未指定、指定错误来源、取消或无故障不得产生专项证据", async () => {
  for (const [expected, interrupted] of [
    [undefined, false],
    ["opcua", false],
    ["modbus", true],
    ["unknown", false],
  ]) {
    const lab = fixture();
    await fill(lab, "modbus");
    const result = lab.finish(connectionFailureResults("modbus"), interrupted, expected);
    assert.equal(result.verification.status, "FAILED");
    assert.deepEqual(result.records, []);
    assert.deepEqual(result.faultRecords, []);
  }
  const lab = fixture();
  await fill(lab);
  assertPassed(lab.finish(successfulResults(), false, "modbus"));
});

void test("连接故障证据：不接受读失败、资源未关闭、重试、隔离或虚报批次", async () => {
  for (const patch of [
    { code: "READ_FAILED" },
    { code: "DRIVER_CREATION_FAILED" },
    { cleanup: "NOT_OPENED" },
    { cleanup: "FAILED" },
    { quarantined: true },
    { retries: 1 },
    { deliveredBatches: 1 },
  ]) {
    const lab = fixture();
    await fill(lab, "modbus");
    assert.deepEqual(
      lab.finish(connectionFailureResults("modbus", patch), false, "modbus").faultRecords,
      [],
    );
  }
  const partial = fixture();
  await fill(partial, "modbus");
  await partial.sources[1].emit(batch("modbus", 0), signal);
  assert.deepEqual(
    partial.finish(connectionFailureResults("modbus"), false, "modbus").faultRecords,
    [],
  );
  const multiple = fixture();
  await fill(multiple, "modbus");
  const results = connectionFailureResults("modbus");
  results[0].result.cleanup = "TIMEOUT";
  assert.deepEqual(multiple.finish(results, false, "modbus").faultRecords, []);
});

void test("联合 Host：逐个来源真实运行器连接失败不阻断其余两个来源", async () => {
  for (const id of ids) {
    assertFaultEvidence(await runWithHost(false, id), id, "CONNECT_FAILED");
  }
});

async function readFaultFixture(id, count) {
  const lab = fixture();
  await fill(lab, id);
  const source = lab.sources.find((item) => item.sourceId === id);
  assert.ok(source);
  for (let index = 0; index < count; index += 1) await source.emit(batch(id, index), signal);
  return lab;
}

function readFailureResults(id, count, patch) {
  return connectionFailureResults(id, {
    code: "READ_FAILED",
    deliveredBatches: count,
    ...patch,
  });
}

function assertReadFaultEvidence(result, id, count, code) {
  assert.deepEqual(result.records, []);
  assert.equal(result.verification.status, "FAILED");
  assert.equal(result.verification.readCount, 36 + count);
  assert.equal(result.verification.sampleCount, 144 + count * 4);
  assert.equal(result.faultRecords.length, 40 + count);
  const records = result.faultRecords.map((line) => JSON.parse(line));
  const failed = result.verification.sources.find((source) => source.sourceId === id);
  assert.equal(failed.runCode, code);
  assert.equal(failed.readCount, count);
  assert.equal(failed.sampleCount, count * 4);
  assert.equal(failed.cleanup, "CLOSED");
  assert.equal(failed.quarantined, false);
  assert.equal(failed.retries, 0);
  const start = ids.indexOf(id) * 19;
  assert.deepEqual(
    records.slice(start, start + count).map((record) => record.batch.batchSequence),
    Array.from({ length: count }, (_, index) => index + 1),
  );
  assert.deepEqual(records[start + count].verification, failed);
  assert.deepEqual(records.at(-1).verification, {
    ...result.verification,
    faultContractVersion: 1,
    scenario: "READ_FAILURE",
    faultSourceId: id,
  });
}

void test("中途读故障证据：三个来源保留一至十七批实际前缀且健康来源完整", async () => {
  for (const id of ids) {
    for (const count of [1, 6, 17]) {
      for (const code of ["READ_FAILED", "READ_TIMEOUT"]) {
        const lab = await readFaultFixture(id, count);
        const result = lab.finish(
          readFailureResults(id, count, { code }),
          false,
          id,
          "READ_FAILURE",
        );
        assertReadFaultEvidence(result, id, count, code);
      }
    }
  }
});

void test("中途读故障证据：拒绝零批、完整批、错源、连接故障、虚报、取消及关闭漂移", async () => {
  for (const count of [0, 18]) {
    const lab = await readFaultFixture("modbus", count);
    assert.deepEqual(
      lab.finish(readFailureResults("modbus", count), false, "modbus", "READ_FAILURE").faultRecords,
      [],
    );
  }
  for (const patch of [
    { code: "CONNECT_FAILED" },
    { code: "INVALID_BATCH" },
    { deliveredBatches: 2 },
    { cleanup: "TIMEOUT" },
    { quarantined: true },
    { retries: 1 },
  ]) {
    const lab = await readFaultFixture("modbus", 1);
    assert.deepEqual(
      lab.finish(readFailureResults("modbus", 1, patch), false, "modbus", "READ_FAILURE")
        .faultRecords,
      [],
    );
  }
  for (const [expected, interrupted, scenario] of [
    ["opcua", false, "READ_FAILURE"],
    ["modbus", true, "READ_FAILURE"],
    ["modbus", false, "CONNECT_FAILURE"],
  ]) {
    const lab = await readFaultFixture("modbus", 1);
    assert.deepEqual(
      lab.finish(readFailureResults("modbus", 1), interrupted, expected, scenario).faultRecords,
      [],
    );
  }
});

void test("中途读故障证据：拒绝非法采样锁定及第二个来源失败", async () => {
  const invalid = await readFaultFixture("mqtt", 1);
  assert.throws(() => invalid.sources[2].emit(batch("mqtt", 2), signal), /固定契约/u);
  assert.deepEqual(
    invalid.finish(readFailureResults("mqtt", 1), false, "mqtt", "READ_FAILURE").faultRecords,
    [],
  );
  const multiple = await readFaultFixture("modbus", 1);
  const results = readFailureResults("modbus", 1);
  results[0].result.code = "READ_FAILED";
  assert.deepEqual(multiple.finish(results, false, "modbus", "READ_FAILURE").faultRecords, []);
});

void test("联合 Host：三个来源中途读失败不阻断其余两来源完成", async () => {
  for (const id of ids) {
    assertReadFaultEvidence(await runWithHost(false, id, 6), id, 6, "READ_FAILED");
  }
});

const progressSignal = new AbortController().signal;
const progressBatch = batch("opcua", 0);

void test("运行中证据：并发写入与动作通知严格串行且无交错", async () => {
  const lines = [];
  let busy = false;
  const writer = createMultiprotocolProgressWriter(async (line) => {
    assert.equal(busy, false);
    busy = true;
    await Promise.resolve();
    lines.push(JSON.parse(line));
    busy = false;
  });
  await Promise.all([
    writer.batch("opcua", progressBatch, progressSignal),
    writer.batch("modbus", progressBatch, progressSignal),
    writer.mark(),
    writer.batch("mqtt", progressBatch, progressSignal),
  ]);
  await writer.seal();
  assert.deepEqual(
    lines.map((line) => line.sourceId ?? line.event),
    ["opcua", "modbus", "HOST_ACTION_ACK", "mqtt"],
  );
  await assert.rejects(writer.batch("mqtt", progressBatch, progressSignal), /证据通道/u);
});

void test("运行中证据：缺少动作通知或重复通知不得完成", async () => {
  const missing = createMultiprotocolProgressWriter(() => Promise.resolve());
  await assert.rejects(missing.seal(), /证据通道/u);
  const repeated = createMultiprotocolProgressWriter(() => Promise.resolve());
  await repeated.mark();
  await assert.rejects(repeated.mark(), /证据通道/u);
  await assert.rejects(repeated.seal(), /证据通道/u);
});

void test("运行中证据：写入失败锁定通道且后续不再写入", async () => {
  const calls = [];
  const writer = createMultiprotocolProgressWriter((line) => {
    calls.push(line);
    return Promise.reject(new Error("测试证据写入失败"));
  });
  const results = await Promise.allSettled([
    writer.batch("opcua", progressBatch, progressSignal),
    writer.batch("modbus", progressBatch, progressSignal),
    writer.mark(),
  ]);
  assert.ok(results.every((result) => result.status === "rejected"));
  assert.equal(calls.length, 1);
  await assert.rejects(writer.seal(), /证据通道/u);
});

void test("运行中证据：取消、超量队列、未知来源及超长记录均拒绝", async () => {
  const controller = new AbortController();
  controller.abort();
  const cancelled = createMultiprotocolProgressWriter(() => Promise.resolve());
  await assert.rejects(cancelled.batch("opcua", progressBatch, controller.signal), /证据通道/u);
  const invalid = createMultiprotocolProgressWriter(() => Promise.resolve());
  await assert.rejects(invalid.batch("unknown", progressBatch, progressSignal), /证据通道/u);
  const oversized = createMultiprotocolProgressWriter(() => Promise.resolve());
  const largeBatch = batch("opcua", 0);
  largeBatch.samples[2].value = "中".repeat(4096);
  await assert.rejects(oversized.batch("opcua", largeBatch, progressSignal), /证据通道/u);
  const limited = createMultiprotocolProgressWriter(() => Promise.resolve());
  const pending = await Promise.allSettled([
    limited.batch("opcua", progressBatch, progressSignal),
    limited.batch("modbus", progressBatch, progressSignal),
    limited.batch("mqtt", progressBatch, progressSignal),
    limited.mark(),
    limited.batch("opcua", progressBatch, progressSignal),
  ]);
  assert.ok(pending.every((result) => result.status === "rejected"));
  await assert.rejects(limited.seal(), /证据通道/u);
});

void test("运行中证据：全局批次数量有限且取消中的写入不能完成", async () => {
  const limited = createMultiprotocolProgressWriter(() => Promise.resolve());
  for (let index = 0; index < 54; index += 1)
    await limited.batch("opcua", progressBatch, progressSignal);
  await assert.rejects(limited.batch("opcua", progressBatch, progressSignal), /证据通道/u);
  const controller = new AbortController();
  const cancelled = createMultiprotocolProgressWriter(() => {
    controller.abort();
    return Promise.resolve();
  });
  await assert.rejects(cancelled.batch("mqtt", progressBatch, controller.signal), /证据通道/u);
});
