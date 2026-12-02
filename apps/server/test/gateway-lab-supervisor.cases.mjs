import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { EventEmitter, once } from "node:events";
import { createServer, request } from "node:http";
import process from "node:process";
import { PassThrough } from "node:stream";
import { test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import {
  LOCAL_GATEWAY_SCOPE,
  LocalGatewayReceiver,
} from "../src/gateway-lab/local-gateway-receiver.ts";
import {
  LocalGatewaySupervisor,
  spawnLocalGateway,
} from "../src/gateway-lab/local-gateway-supervisor.ts";
import { LocalGatewayHttp } from "../src/gateway-lab/local-gateway-http.ts";

const level = (event) => event.change.values.find((value) => value.tagId === "lab.gateway.level");
const scope = LOCAL_GATEWAY_SCOPE;

async function waitFor(predicate, timeout = 6000) {
  const deadline = performance.now() + timeout;
  while (!predicate()) {
    if (performance.now() >= deadline) throw new Error("网关实验条件等待超时");
    await delay(20);
  }
}

function failingChild() {
  return spawn(process.execPath, ["-e", "process.exitCode = 1"], {
    env: {},
    stdio: ["ignore", "pipe", "ignore"],
    windowsHide: true,
  });
}

async function listen(receiver) {
  const server = createServer();
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const { port } = server.address();
  const handler = new LocalGatewayHttp(receiver, port);
  server.on("request", handler.handle);
  return {
    port,
    async close() {
      handler.close();
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
    },
  };
}

function openResponse(port, path, options = {}) {
  return new Promise((resolve, reject) => {
    const req = request({ hostname: "127.0.0.1", port, path, ...options }, resolve);
    req.once("error", reject);
    req.setTimeout(3000, () => req.destroy(new Error("本机请求超时")));
    req.end();
  });
}

async function jsonResponse(port, path, options) {
  const response = await openResponse(port, path, options);
  let body = "";
  response.setEncoding("utf8");
  for await (const chunk of response) body += chunk;
  return { status: response.statusCode, headers: response.headers, body: JSON.parse(body) };
}

async function stream(port) {
  const response = await openResponse(port, "/gateway-lab/events");
  assert.equal(response.statusCode, 200);
  assert.match(response.headers["content-type"], /^text\/event-stream/);
  assert.equal(response.headers["cache-control"], "no-store");
  response.socket.setTimeout(0);
  const events = [];
  let pending = "";
  response.setEncoding("utf8");
  response.on("error", () => {});
  response.on("data", (chunk) => {
    pending += chunk;
    for (;;) {
      const end = pending.indexOf("\n\n");
      if (end === -1) return;
      const frame = pending.slice(0, end);
      pending = pending.slice(end + 2);
      if (frame.startsWith("data: ") && events.length < 40) events.push(JSON.parse(frame.slice(6)));
    }
  });
  return { events, close: () => response.destroy() };
}

void test(
  "实际持续子进程异常退出后先失效再重启，平台序列继续递增",
  { timeout: 10000 },
  async () => {
    const receiver = new LocalGatewayReceiver();
    const children = [];
    const closed = new Set();
    const events = [];
    const unsubscribe = receiver.subscribe(scope, (event) => events.push(event));
    const supervisor = new LocalGatewaySupervisor(receiver, () => {
      assert.equal(
        children.every((child) => closed.has(child)),
        true,
      );
      const child = spawnLocalGateway();
      children.push(child);
      child.once("close", () => closed.add(child));
      return child;
    });
    const running = supervisor.start();
    try {
      await waitFor(() => events.some((event) => level(event)?.quality === "GOOD"));
      children[0].kill("SIGKILL");
      await waitFor(() => events.some((event) => level(event)?.quality === "STALE"));
      const staleIndex = events.findIndex((event) => level(event)?.quality === "STALE");
      const stale = events[staleIndex];
      const before = events[staleIndex - 1];
      assert.equal(
        stale.lastSampleAt["lab.gateway.level"],
        before.lastSampleAt["lab.gateway.level"],
      );
      await waitFor(() =>
        events.slice(staleIndex + 1).some((event) => level(event)?.quality === "GOOD"),
      );
      const recovered = events
        .slice(staleIndex + 1)
        .find((event) => level(event)?.quality === "GOOD");
      assert.equal(recovered.change.kind, "snapshot");
      assert.ok(level(recovered).sequence > level(stale).sequence);
      assert.equal(recovered.mode, "SIMULATION");
      assert.equal(recovered.machineIdentityAuthenticated, false);
      assert.equal(children.length, 2);
    } finally {
      assert.equal(await supervisor.stop(), "STOPPED");
      assert.equal(await running, "STOPPED");
      unsubscribe();
      receiver.onModuleDestroy();
    }
    assert.equal(closed.size, children.length);
  },
);

void test(
  "周期检查在无客户端读取时使实际暂停的采集过期",
  { skip: process.platform === "win32", timeout: 10000 },
  async () => {
    const receiver = new LocalGatewayReceiver();
    const events = [];
    let child;
    const unsubscribe = receiver.subscribe(scope, (event) => events.push(event));
    const supervisor = new LocalGatewaySupervisor(receiver, () => {
      child = spawnLocalGateway();
      return child;
    });
    const running = supervisor.start();
    try {
      await waitFor(() => events.some((event) => level(event)?.quality === "GOOD"));
      assert.equal(child.kill("SIGSTOP"), true);
      await waitFor(() => events.some((event) => level(event)?.quality === "STALE"), 7000);
      const staleIndex = events.findIndex((event) => level(event)?.quality === "STALE");
      assert.equal(
        events[staleIndex].lastSampleAt["lab.gateway.level"],
        events[staleIndex - 1].lastSampleAt["lab.gateway.level"],
      );
      assert.equal(child.kill("SIGCONT"), true);
      await waitFor(() =>
        events.slice(staleIndex + 1).some((event) => level(event)?.quality === "GOOD"),
      );
    } finally {
      child?.kill("SIGCONT");
      assert.equal(await supervisor.stop(), "STOPPED");
      await running;
      unsubscribe();
      receiver.onModuleDestroy();
    }
  },
);

void test("真实短命子进程只能消耗固定重启预算", { timeout: 8000 }, async () => {
  const receiver = new LocalGatewayReceiver();
  let launches = 0;
  const supervisor = new LocalGatewaySupervisor(receiver, () => {
    launches += 1;
    return failingChild();
  });
  try {
    assert.equal(await supervisor.start(), "RETRY_EXHAUSTED");
    assert.equal(launches, 3);
    assert.deepEqual(receiver.snapshot(scope).change.values, []);
    assert.throws(() => supervisor.start(), /网关实验监督器不可重复启动/);
  } finally {
    await supervisor.stop();
    receiver.onModuleDestroy();
  }
});

void test("退避期间停止和启动前停止均不再启动子进程", { timeout: 5000 }, async () => {
  const receiver = new LocalGatewayReceiver();
  let launches = 0;
  let closed = false;
  const supervisor = new LocalGatewaySupervisor(receiver, () => {
    launches += 1;
    const child = failingChild();
    child.once("close", () => {
      closed = true;
    });
    return child;
  });
  const running = supervisor.start();
  try {
    await waitFor(() => closed);
    assert.equal(await supervisor.stop(), "STOPPED");
    assert.equal(await running, "STOPPED");
    assert.equal(launches, 1);
    const unopened = new LocalGatewaySupervisor(receiver, () => {
      throw new Error("不应启动子进程");
    });
    assert.equal(await unopened.stop(), "STOPPED");
    assert.throws(() => unopened.start(), /网关实验监督器不可重复启动/);
  } finally {
    await supervisor.stop();
    receiver.onModuleDestroy();
  }
});

void test("同步采样订阅请求停止不会重入接收器", { timeout: 5000 }, async () => {
  const receiver = new LocalGatewayReceiver();
  const supervisor = new LocalGatewaySupervisor(receiver);
  const unsubscribe = receiver.subscribe(scope, (event) => {
    if (level(event)?.quality === "GOOD") void supervisor.stop();
  });
  try {
    assert.equal(await supervisor.start(), "STOPPED");
    assert.equal(level(receiver.snapshot(scope)).quality, "STALE");
  } finally {
    await supervisor.stop();
    unsubscribe();
    receiver.onModuleDestroy();
  }
});

void test("两条真实回环 SSE 接收同一采样与断线失效，快照只读", { timeout: 10000 }, async () => {
  const receiver = new LocalGatewayReceiver();
  const http = await listen(receiver);
  const supervisor = new LocalGatewaySupervisor(receiver);
  const a = await stream(http.port);
  const b = await stream(http.port);
  try {
    await waitFor(() => a.events.length === 1 && b.events.length === 1);
    assert.deepEqual(a.events[0], b.events[0]);
    assert.deepEqual(a.events[0].change.values, []);
    void supervisor.start();
    await waitFor(
      () =>
        a.events.some((event) => level(event)?.quality === "GOOD") &&
        b.events.some((event) => level(event)?.quality === "GOOD"),
    );
    assert.deepEqual(a.events[1], b.events[1]);
    const response = await jsonResponse(http.port, "/gateway-lab/tags");
    assert.equal(response.status, 200);
    assert.equal(response.body.mode, "SIMULATION");
    assert.equal(level(response.body).quality, "GOOD");
    assert.equal(await supervisor.stop(), "STOPPED");
    await waitFor(
      () =>
        a.events.some((event) => level(event)?.quality === "STALE") &&
        b.events.some((event) => level(event)?.quality === "STALE"),
    );
    const staleA = a.events.find((event) => level(event)?.quality === "STALE");
    const staleB = b.events.find((event) => level(event)?.quality === "STALE");
    assert.deepEqual(staleA, staleB);
    assert.equal(staleA.machineIdentityAuthenticated, false);
  } finally {
    await supervisor.stop();
    a.close();
    b.close();
    await http.close();
    receiver.onModuleDestroy();
  }
});

void test("真实回环 HTTP 拒绝跨站、错误主机、写方法、请求体和非固定路径", async () => {
  const receiver = new LocalGatewayReceiver();
  const http = await listen(receiver);
  try {
    const cases = [
      ["/gateway-lab/tags", { headers: { Host: "example.invalid" } }, 403],
      [
        "/gateway-lab/events",
        { headers: { Origin: "https://example.invalid", "Sec-Fetch-Site": "cross-site" } },
        403,
      ],
      ["/gateway-lab/tags", { method: "POST" }, 405],
      ["/gateway-lab/tags", { headers: { "Transfer-Encoding": "chunked" } }, 400],
      ["/gateway-lab/tags?projectId=other", {}, 404],
      ["/api/projects", {}, 404],
    ];
    for (const [path, options, status] of cases) {
      const response = await jsonResponse(http.port, path, options);
      assert.equal(response.status, status);
      assert.equal(response.headers["cache-control"], "no-store");
      assert.equal(response.headers["access-control-allow-origin"], undefined);
    }
    assert.deepEqual(receiver.snapshot(scope).change.values, []);
  } finally {
    await http.close();
    receiver.onModuleDestroy();
  }
});

void test("实际 SSE 限制十六个订阅，关闭后释放容量", { timeout: 8000 }, async () => {
  const receiver = new LocalGatewayReceiver();
  const http = await listen(receiver);
  const clients = [];
  try {
    for (let i = 0; i < 16; i += 1) clients.push(await stream(http.port));
    const rejected = await jsonResponse(http.port, "/gateway-lab/events");
    assert.equal(rejected.status, 503);
    clients[0].close();
    // 回环套接字关闭事件由异步 I/O 交付，等待服务端实际释放。
    let accepted;
    const deadline = performance.now() + 3000;
    while (performance.now() < deadline) {
      const response = await openResponse(http.port, "/gateway-lab/events");
      if (response.statusCode === 200) {
        accepted = response;
        break;
      }
      response.resume();
      await once(response, "end");
      await delay(20);
    }
    assert.ok(accepted);
    accepted.destroy();
  } finally {
    for (const client of clients) client.close();
    await http.close();
    receiver.onModuleDestroy();
  }
});

void test("同步首帧背压关闭订阅且不遗留接收器监听", () => {
  const receiver = new LocalGatewayReceiver();
  const handler = new LocalGatewayHttp(receiver);
  class BackpressuredResponse extends EventEmitter {
    destroyed = false;
    setHeader() {}
    write() {
      return false;
    }
    destroy() {
      this.destroyed = true;
      this.emit("close");
    }
  }
  try {
    for (let i = 0; i < 20; i += 1) {
      const response = new BackpressuredResponse();
      handler.handle(
        {
          method: "GET",
          url: "/gateway-lab/events",
          socket: { remoteAddress: "127.0.0.1" },
          headers: { host: "127.0.0.1:4181" },
        },
        response,
      );
      assert.equal(response.destroyed, true);
    }
    const unsubscribe = Array.from({ length: 16 }, () => receiver.subscribe(scope, () => {}));
    for (const stop of unsubscribe) stop();
  } finally {
    handler.close();
    receiver.onModuleDestroy();
  }
});

void test("退出未获确认时不重启也不宣告正常停止", { timeout: 5000 }, async () => {
  const receiver = new LocalGatewayReceiver();
  const child = new EventEmitter();
  child.stdout = new PassThrough();
  const signals = [];
  let detached = false;
  child.kill = (signal) => {
    signals.push(signal);
    return false;
  };
  child.unref = () => {
    detached = true;
  };
  let launches = 0;
  const supervisor = new LocalGatewaySupervisor(receiver, () => {
    launches += 1;
    return child;
  });
  const running = supervisor.start();
  try {
    assert.equal(await supervisor.stop(), "UNCONFIRMED_EXIT");
    assert.equal(await running, "UNCONFIRMED_EXIT");
    assert.deepEqual(signals, ["SIGTERM", "SIGKILL"]);
    assert.equal(launches, 1);
    assert.equal(detached, true);
    assert.equal(child.stdout.destroyed, true);
  } finally {
    await supervisor.stop();
    receiver.onModuleDestroy();
  }
});
