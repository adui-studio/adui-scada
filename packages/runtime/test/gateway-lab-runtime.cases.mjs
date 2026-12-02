import assert from "node:assert/strict";
import { test } from "node:test";
import { GatewayLabRuntime, parseGatewayLabEvent } from "../src/gateway-lab-runtime.ts";
import { createGatewayLabDocument } from "../src/gateway-lab-document.ts";
import { GATEWAY_LAB_SCOPE } from "@adui/scada-core";
import { resolveGatewayLabDev } from "../../../scripts/gateway-lab-dev-proxy.mjs";

const start = Date.parse("2026-12-02T03:30:00.000Z");
const at = (offset = 0) => new Date(start + offset).toISOString();
const levelId = "lab.gateway.level";
const ids = [levelId, "lab.gateway.running", "lab.gateway.status", "lab.gateway.unknown"];
const level = (state) => state.values.find((tag) => tag.tagId === levelId);

function sample(sequence = 1, offset = 0) {
  const values = [42, true, "运行", null];
  return {
    mode: "SIMULATION",
    scope: { ...GATEWAY_LAB_SCOPE },
    machineIdentityAuthenticated: false,
    change: {
      kind: "snapshot",
      values: ids.map((tagId, index) => ({
        tagId,
        value: values[index],
        quality: index === 3 ? "BAD" : "GOOD",
        sourceTimestamp: null,
        serverTimestamp: at(offset),
        sequence,
      })),
    },
    lastSampleAt: Object.fromEntries(ids.map((id) => [id, at(offset)])),
  };
}

function controlled() {
  let now = start;
  let handlers;
  let closed = 0;
  const states = [];
  const runtime = new GatewayLabRuntime(
    (state) => states.push(state),
    (next) => {
      handlers = next;
      return {
        close: () => {
          closed += 1;
        },
      };
    },
    () => now,
  );
  runtime.start();
  return {
    runtime,
    latest: () => states.at(-1),
    count: () => states.length,
    closed: () => closed,
    now: (offset) => {
      now = start + offset;
    },
    emit: (event) => handlers.onMessage(JSON.stringify(event)),
    disconnect: () => handlers.onDisconnected(),
  };
}

void test("固定工程与网关实验作用域一致，四类 Tag 目录独立返回", () => {
  const project = createGatewayLabDocument();
  assert.equal(project.projectId, GATEWAY_LAB_SCOPE.projectId);
  assert.deepEqual(
    project.tags.map((tag) => tag.tagId),
    ids,
  );
  assert.notEqual(createGatewayLabDocument(), project);
  assert.equal(project.pages.length, 1);
});

void test("空首帧等待，首份完整快照与连续平台重启快照均可恢复", () => {
  const c = controlled();
  try {
    const empty = sample();
    empty.change.values = [];
    empty.lastSampleAt = {};
    c.emit(empty);
    assert.equal(c.latest().status, "connecting");
    c.emit(sample());
    assert.equal(c.latest().status, "live");
    assert.equal(c.latest().mode, "SIMULATION");
    assert.equal(c.latest().machineIdentityAuthenticated, false);
    assert.equal(c.latest().values.length, 4);
    c.now(1000);
    c.emit(sample(2, 1000));
    assert.equal(level(c.latest()).sequence, 2);
    assert.equal(c.latest().lastSampleAt[levelId], at(1000));
    assert.equal(c.latest().values.at(-1).quality, "BAD");
    assert.equal(Object.isFrozen(c.latest().values[0]), true);
  } finally {
    c.runtime.stop();
  }
});

void test("过期质量投影不改变最后采样时间，新样本才能恢复", () => {
  const c = controlled();
  try {
    c.emit(sample());
    c.now(6000);
    const stale = sample(2, 6000);
    stale.change.kind = "delta";
    stale.change.values = stale.change.values.slice(0, 1);
    stale.change.values[0].quality = "STALE";
    stale.lastSampleAt = sample().lastSampleAt;
    c.emit(stale);
    assert.equal(c.latest().status, "stale");
    assert.equal(level(c.latest()).quality, "STALE");
    assert.equal(c.latest().lastSampleAt[levelId], at());
    const recovered = sample(3, 6000);
    recovered.change.kind = "delta";
    recovered.change.values = recovered.change.values.slice(0, 1);
    recovered.lastSampleAt = { ...sample().lastSampleAt, [levelId]: at(6000) };
    c.emit(recovered);
    assert.equal(level(c.latest()).quality, "GOOD");
    assert.equal(c.latest().lastSampleAt[levelId], at(6000));
    assert.equal(c.latest().status, "stale");
  } finally {
    c.runtime.stop();
  }
});

void test("传输断开后同一采样快照不能恢复正常质量，新的采样才能恢复", () => {
  const c = controlled();
  try {
    c.emit(sample(5));
    c.disconnect();
    assert.equal(c.latest().status, "reconnecting");
    assert.equal(level(c.latest()).quality, "STALE");
    c.emit(sample(5));
    assert.equal(c.latest().status, "stale");
    c.now(1000);
    c.emit(sample(6, 1000));
    assert.equal(c.latest().status, "live");
    assert.equal(level(c.latest()).quality, "GOOD");
    c.runtime.stop();
    const count = c.count();
    c.emit(sample(7, 1000));
    c.disconnect();
    c.runtime.start();
    assert.equal(c.count(), count);
    assert.equal(c.closed(), 1);
  } finally {
    c.runtime.stop();
  }
});

void test("越权、伪造认证、重复 Tag、非法时间及未知类型正常质量整帧拒绝", () => {
  const invalid = [
    (event) => {
      event.scope.projectId = "foreign";
    },
    (event) => {
      event.machineIdentityAuthenticated = true;
    },
    (event) => {
      event.mode = "PRODUCTION";
    },
    (event) => {
      event.change.values[1] = event.change.values[0];
    },
    (event) => {
      event.change.values[0].serverTimestamp = "2026-02-30T00:00:00.000Z";
    },
    (event) => {
      event.change.values[0].sourceTimestamp = at();
    },
    (event) => {
      event.change.values[3].quality = "GOOD";
    },
    (event) => {
      event.change.values[0].sequence = Number.MAX_SAFE_INTEGER;
    },
    (event) => {
      event.change.values[0].value = "错误类型";
    },
    (event) => {
      event.change.values.pop();
    },
    (event) => {
      event.lastSampleAt.extra = at();
    },
  ];
  for (const change of invalid) {
    const event = sample();
    change(event);
    assert.throws(() => parseGatewayLabEvent(JSON.stringify(event)), /网关实验|Tag 数据类型/);
  }
  assert.throws(() => parseGatewayLabEvent(" ".repeat(65537)), /超过限制/);
  assert.throws(() => parseGatewayLabEvent(JSON.stringify(sample()) + " "), /编码无效/);
});

void test("增量缺口、重复序列、未更新 Tag 时间变化或断线后无快照均终止订阅", () => {
  const invalid = [
    (c) => {
      c.emit(sample(3));
    },
    (c) => {
      c.emit(sample(1));
    },
    (c) => {
      const delta = sample(2, 1000);
      delta.change.kind = "delta";
      delta.change.values = delta.change.values.slice(0, 1);
      c.emit(delta);
    },
    (c) => {
      const delta = sample(2);
      delta.change.kind = "delta";
      c.disconnect();
      c.emit(delta);
    },
  ];
  for (const change of invalid) {
    const c = controlled();
    try {
      c.emit(sample());
      c.now(1000);
      change(c);
      assert.equal(c.latest().status, "error");
      assert.equal(level(c.latest()).quality, "STALE");
      assert.equal(c.closed(), 1);
      const count = c.count();
      c.emit(sample(2, 1000));
      assert.equal(c.count(), count);
    } finally {
      c.runtime.stop();
    }
  }
});

void test("无需新事件也能自动过期，未来样本和时钟回拨不能复活旧值", async () => {
  const c = controlled();
  try {
    c.emit(sample());
    c.now(5001);
    await new Promise((resolve) => setTimeout(resolve, 1100));
    assert.equal(c.latest().status, "stale");
    c.now(0);
    c.disconnect();
    c.emit(sample());
    assert.equal(level(c.latest()).quality, "STALE");
    c.emit(sample(2, 1000));
    assert.equal(level(c.latest()).quality, "STALE");
  } finally {
    c.runtime.stop();
  }
});

void test("同步无效首帧在订阅返回后释放资源，不启动后台检查", () => {
  let closed = 0;
  const states = [];
  const runtime = new GatewayLabRuntime(
    (state) => states.push(state),
    (handlers) => {
      handlers.onMessage("非法消息");
      return {
        close: () => {
          closed += 1;
        },
      };
    },
    () => start,
  );
  runtime.start();
  runtime.stop();
  assert.equal(states.at(-1).status, "error");
  assert.equal(closed, 1);
});

void test("开发代理仅显式非生产模式启用，固定双端和上游地址并清除认证头", () => {
  assert.equal(resolveGatewayLabDev("development", "serve", false, "development", "react"), null);
  assert.throws(
    () => resolveGatewayLabDev("gateway-lab", "build", false, "development", "react"),
    /仅允许非生产/,
  );
  assert.throws(
    () => resolveGatewayLabDev("gateway-lab", "serve", true, "development", "react"),
    /仅允许非生产/,
  );
  assert.throws(
    () => resolveGatewayLabDev("gateway-lab", "serve", false, "production", "vue"),
    /仅允许非生产/,
  );
  const react = resolveGatewayLabDev("gateway-lab", "serve", false, "development", "react");
  const vue = resolveGatewayLabDev("gateway-lab", "serve", false, "development", "vue");
  assert.deepEqual([react.port, vue.port], [4182, 4183]);
  assert.equal(react.host, "127.0.0.1");
  assert.equal(react.cors, false);
  const paths = Object.keys(react.proxy);
  assert.deepEqual(paths, ["^/gateway-lab/(?:tags|events)$"]);
  const proxy = react.proxy[paths[0]];
  assert.equal(proxy.target, "http://127.0.0.1:4181");
  assert.equal(proxy.ws, false);
  const removed = [];
  proxy.configure({
    on: (name, callback) => {
      assert.equal(name, "proxyReq");
      callback({ removeHeader: (header) => removed.push(header) });
    },
  });
  assert.deepEqual(removed, ["cookie", "authorization", "proxy-authorization"]);
});
