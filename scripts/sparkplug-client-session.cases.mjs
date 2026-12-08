import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { PassThrough, Writable } from "node:stream";
import test from "node:test";
import {
  createSparkplugClientObservation,
  parseSparkplugClientArgs,
  runSparkplugClientCandidate,
} from "./sparkplug-client-session.mjs";

const SESSION = "a".repeat(32);
const args = (mode = "graceful") => ["--confirm-sparkplug-client-candidate", SESSION, mode];
const success = {
  clientCandidateComplete: true,
  startupAdmitted: false,
  protocolInteropVerified: false,
};

function fixture(role, mode, customize = () => false) {
  const input = new PassThrough();
  const stop = new AbortController();
  const stages = [];
  const calls = [];
  const output = new Writable({
    write(chunk, _encoding, callback) {
      const record = JSON.parse(chunk.toString("utf8"));
      assert.deepEqual(record, {
        scope: "SPARKPLUG_CLIENT_CANDIDATE",
        session: SESSION,
        role,
        mode,
        stage: record.stage,
      });
      stages.push(record.stage);
      if (
        !customize(record.stage, input, stop) &&
        (record.stage === "start" ||
          (role === "edge" && ["birth", "data"].includes(record.stage)) ||
          record.stage === "close")
      ) {
        const ack = SESSION + ":" + role + ":" + record.stage + "\n";
        input.write(ack.slice(0, 8));
        input.write(ack.slice(8));
      }
      callback();
    },
  });
  let reads = 0;
  const ports = {
    input,
    output,
    signal: stop.signal,
    async readPassword(actualRole) {
      assert.equal(actualRole, role);
      calls.push("秘密");
      return "x".repeat(43);
    },
    async runEdge(_password, actualMode, signal, observe) {
      assert.equal(actualMode, mode);
      calls.push("发布");
      for (const stage of ["birth", "data"]) {
        await observe(stage);
        signal.throwIfAborted();
      }
      calls.push("关闭");
      return { mode, published: 3, socketClosed: true, willVerified: false };
    },
    async createGateway() {
      return {
        driver: {
          async connect() {
            calls.push("连接");
          },
          async read() {
            const value = [21, 22, null][reads++];
            return [
              {
                tagId: "lab.sparkplug.level",
                value,
                quality: value === null ? "BAD" : "GOOD",
                sourceTimestamp: null,
              },
            ];
          },
          async close() {
            calls.push("关闭");
          },
        },
        assertObserved() {
          calls.push("观察");
        },
      };
    },
  };
  return { ports, stages, calls, stop, reads: () => reads };
}

void test("Sparkplug 客户端只接受固定候选身份，默认命令及非法参数拒绝", () => {
  assert.deepEqual(parseSparkplugClientArgs("edge", args()), {
    role: "edge",
    session: SESSION,
    mode: "graceful",
  });
  for (const value of [
    [],
    [...args(), "其他"],
    [args()[0], "../", "will"],
    [args()[0], SESSION, "其他"],
  ]) {
    assert.throws(() => parseSparkplugClientArgs("edge", value), /候选会话失败/u);
  }
  assert.throws(() => parseSparkplugClientArgs("broker", args()), /候选会话失败/u);
  for (const path of [
    "../apps/mqtt-simulator/src/sparkplug-client-main.mjs",
    "../apps/gateway/src/sparkplug-client-main.mjs",
  ]) {
    const child = spawnSync(process.execPath, [fileURLToPath(new URL(path, import.meta.url))], {
      encoding: "utf8",
      timeout: 5000,
    });
    assert.ifError(child.error);
    assert.equal(child.status, 1);
    assert.equal(child.stdout, "");
    assert.equal(child.stderr, "Sparkplug 客户端候选执行失败。\n");
  }
});

void test("Sparkplug Edge 只在当前会话逐阶段收到确认后发布并完成关闭", async () => {
  for (const mode of ["graceful", "will"]) {
    const f = fixture("edge", mode);
    assert.deepEqual(await runSparkplugClientCandidate("edge", args(mode), f.ports), success);
    assert.deepEqual(f.stages, ["start", "birth", "data", "complete"]);
    assert.deepEqual(f.calls, ["秘密", "发布", "关闭"]);
    assert.equal(f.ports.input.listenerCount("data"), 0);
  }
});

void test("Sparkplug Gateway 只交付固定出生增量和异常死亡且先关闭再完成", async () => {
  for (const mode of ["graceful", "will"]) {
    const f = fixture("gateway", mode);
    assert.deepEqual(await runSparkplugClientCandidate("gateway", args(mode), f.ports), success);
    assert.deepEqual(f.stages, [
      "start",
      "ready",
      "birth",
      "data",
      ...(mode === "will" ? ["death"] : []),
      "close",
      "complete",
    ]);
    assert.deepEqual(f.calls, ["秘密", "连接", "观察", "关闭"]);
    assert.equal(f.reads(), mode === "will" ? 3 : 2);
  }
});

void test("Sparkplug 控制拒绝旧会话、角色交换、提前确认及附加字节", async () => {
  for (const value of [
    "b".repeat(32) + ":edge:start\n",
    SESSION + ":gateway:start\n",
    SESSION + ":edge:birth\n",
    SESSION + ":edge:start\n额外",
  ]) {
    const f = fixture("edge", "graceful", (_stage, input) => {
      input.write(value);
      return true;
    });
    await assert.rejects(runSparkplugClientCandidate("edge", args(), f.ports), /候选会话失败/u);
    assert.deepEqual(f.calls, []);
    assert.deepEqual(f.stages, ["start"]);
  }
});

void test("Sparkplug 控制 EOF 或取消不继续读取秘密或发布", async () => {
  for (const eof of [false, true]) {
    const f = fixture("edge", "graceful", (_stage, input, stop) => {
      if (eof) input.end();
      else stop.abort();
      return true;
    });
    await assert.rejects(runSparkplugClientCandidate("edge", args(), f.ports), /候选会话失败/u);
    assert.deepEqual(f.calls, []);
  }
});

void test("Sparkplug Edge 不接受遗漏观察或未确认关闭的候选结果", async () => {
  const f = fixture("edge", "will");
  f.ports.runEdge = async () => ({
    mode: "will",
    published: 3,
    socketClosed: true,
    willVerified: false,
  });
  await assert.rejects(runSparkplugClientCandidate("edge", args("will"), f.ports), /候选会话失败/u);
  assert.deepEqual(f.stages, ["start"]);
});

void test("Sparkplug Gateway 错误样本、取消或关闭失败均不输出完成且执行关闭", async () => {
  for (const failAt of ["read", "close", "cancel"]) {
    const f = fixture("gateway", "graceful", (stage, _input, stop) => {
      if (failAt === "cancel" && stage === "close") {
        stop.abort();
        return true;
      }
      return false;
    });
    const create = f.ports.createGateway.bind(f.ports);
    f.ports.createGateway = async () => {
      const result = await create();
      if (failAt === "read") result.driver.read = async () => [{ value: 21 }];
      if (failAt === "close")
        result.driver.close = async () => {
          f.calls.push("关闭");
          throw new Error("不可回显秘密");
        };
      return result;
    };
    await assert.rejects(runSparkplugClientCandidate("gateway", args(), f.ports), {
      message: "Sparkplug 客户端候选会话失败",
    });
    assert.ok(f.calls.includes("关闭"));
    assert.ok(!f.stages.includes("complete"));
  }
});

void test("Sparkplug 观察门禁拒绝就绪前报文、额外死亡、乱序与错误 QoS", async () => {
  const topics = ["NBIRTH/Node", "DBIRTH/Node/Device", "DDATA/Node/Device", "NDEATH/Node"].map(
    (topic) => "spBv1.0/ADuiLab/" + topic,
  );
  for (const mode of ["graceful", "will"]) {
    let listener;
    let failed = 0;
    let received = 0;
    const observation = createSparkplugClientObservation(
      {
        start(value) {
          listener = value;
        },
        async close() {},
      },
      mode,
      () => {
        failed += 1;
      },
    );
    observation.transport.start({
      ready() {},
      failed() {},
      message() {
        received += 1;
      },
    });
    listener.ready();
    const count = mode === "will" ? 4 : 3;
    for (let i = 0; i < count; i += 1)
      listener.message(topics[i], Buffer.alloc(0), i === 3 ? 1 : 0, false);
    observation.assertObserved();
    assert.equal(received, count);
    listener.message(topics[3], Buffer.alloc(0), 1, false);
    assert.equal(failed, 1);
    assert.throws(() => observation.assertObserved(), /候选会话失败/u);
    listener.message(topics[0], Buffer.alloc(0), 0, false);
    assert.equal(received, count);
    await observation.transport.close();
  }
  for (const ready of [false, true]) {
    let listener;
    let aborted = 0;
    const observation = createSparkplugClientObservation(
      {
        start(value) {
          listener = value;
        },
        async close() {},
      },
      "will",
      () => {
        aborted += 1;
      },
    );
    observation.transport.start({
      ready() {},
      failed() {},
      message() {
        assert.fail("非法报文不得交付");
      },
    });
    if (ready) listener.ready();
    listener.message(topics[0], Buffer.alloc(0), ready ? 1 : 0, false);
    assert.equal(aborted, 1);
    assert.throws(() => observation.assertObserved(), /候选会话失败/u);
    await observation.transport.close();
  }
});

void test("Sparkplug 控制管道写入失败或重复确认拒绝继续执行", async () => {
  const f = fixture("edge", "graceful", (_stage, input) => {
    input.write(SESSION + ":edge:start\n");
    input.write(SESSION + ":edge:start\n");
    return true;
  });
  await assert.rejects(runSparkplugClientCandidate("edge", args(), f.ports), /候选会话失败/u);
  assert.deepEqual(f.calls, []);
  const broken = fixture("edge", "graceful");
  broken.ports.output = new Writable({
    write(_chunk, _encoding, callback) {
      callback(new Error("不应回显的输出故障"));
    },
  });
  await assert.rejects(runSparkplugClientCandidate("edge", args(), broken.ports), {
    message: "Sparkplug 客户端候选会话失败",
  });
  assert.deepEqual(broken.calls, []);
});
