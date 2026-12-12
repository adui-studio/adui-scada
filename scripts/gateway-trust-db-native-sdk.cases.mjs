import { strict as assert } from "node:assert";
import { spawnSync } from "node:child_process";
import { createHash, createHmac, pbkdf2Sync, timingSafeEqual } from "node:crypto";
import { once } from "node:events";
import {
  chmodSync,
  cpSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createServer, Socket } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Duplex } from "node:stream";
import { test } from "node:test";
import { createFixedRc25CandidateWire } from "./gateway-trust-db-native-control-candidate-wire.mjs";
import { createFixedRc25PlanningWire } from "./gateway-trust-db-native-control-wire.mjs";
import {
  runGatewayTrustNativeAuthCandidateHandoff,
  runGatewayTrustNativeAuthHandoff,
  runGatewayTrustNativeAuthPlanningHandoff,
  runGatewayTrustNativeAuthTransport,
} from "./gateway-trust-db-native-auth-transport.mjs";
import {
  loadFixedPgFixture,
  verifyFixedPgFixture,
} from "./gateway-trust-db-native-sdk-material.mjs";

/** @typedef {{host: string, port: number, user: string, database: string, application_name: string, password: string | (() => Promise<string>), ssl: false, enableChannelBinding: false, keepAlive: false, connectionTimeoutMillis: number, scramMaxIterations: number, stream: Duplex}} ClientConfig 固定合成客户端配置 */
/** @typedef {import("node:events").EventEmitter & {connect: () => Promise<unknown>, end: () => Promise<void>, query: (sql: string | import("./gateway-trust-db-native-control-handoff.mjs").PgQuery) => Promise<{command: string, rows: unknown[]}>}} ClientPort 本专项实际使用的公共客户端接口 */
/** @typedef {"client" | "server"} Direction 固定传输方向 */
/** @typedef {{direction: Direction, bytes: Buffer}} Chunk 独立字节批次 */
/** @typedef {Parameters<typeof createFixedRc25CandidateWire>} CandidateMaterial 固定候选材料。 */
/** @typedef {{fragment?: boolean, runMs?: number, unguarded?: boolean, handoff?: boolean, planning?: boolean, candidate?: CandidateMaterial, controlRead?: (client: ClientPort, signal: AbortSignal) => Promise<import("./gateway-trust-db-native-control-handoff.mjs").PgResult>}} Options 合成场景参数 */

// 只有精确原件展开树通过审核后才加载实际固定 SDK；此处仅约束测试使用的接口。
const Client = /** @type {new (config: ClientConfig) => ClientPort} */ (
  /** @type {unknown} 固定 SDK 原件。 */ (loadFixedPgFixture())
);
const identity = "adui_scram_probe";
const password = "synthetic-only-probe-2026";
const denied = /可信采集原生认证传输候选拒绝/u;
/** @param {number} value 协议整数 */
function i32(value) {
  const bytes = Buffer.alloc(4);
  bytes.writeInt32BE(value);
  return bytes;
}
/** @param {string} type 固定消息类型 @param {Buffer | string} payload 合成载荷 */
function frame(type, payload) {
  const bytes = Buffer.from(payload);
  return Buffer.concat([Buffer.from(type), i32(bytes.length + 4), bytes]);
}
/** @param {number} code 认证消息编号 @param {Buffer | string} [payload] 合成载荷 */
function auth(code, payload = "") {
  return frame("R", Buffer.concat([i32(code), Buffer.from(payload)]));
}
const offer = auth(10, "SCRAM-SHA-256\0\0");
const salt = Buffer.from("fixed-synthetic-salt");
const startupBody = Buffer.from(
  [
    "user",
    identity,
    "database",
    identity,
    "application_name",
    identity,
    "client_encoding",
    "UTF8",
    "",
    "",
  ].join("\0"),
);
const startup = Buffer.concat([i32(8 + startupBody.length), i32(196608), startupBody]);
const ok = auth(0);
const parameter = frame("S", "client_encoding\0UTF8\0");
const key = frame("K", Buffer.concat([i32(42), i32(1)]));
const ready = frame("Z", "I");
const term = frame("X", "");
/** @param {number} value 协议短整数 */
function i16(value) {
  const bytes = Buffer.alloc(2);
  bytes.writeInt16BE(value);
  return bytes;
}
/** @typedef {"begin" | "read" | "rollback"} ProbeStep 固定操作名 */
const probeVectors = /** @type {const} 合成对端独立编码金样 */ ([
  {
    step: "begin",
    sql: "BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY",
    responses: [frame("C", "BEGIN\0"), frame("Z", "T")],
  },
  {
    step: "read",
    sql: "SELECT 1 AS probe",
    responses: [
      frame(
        "T",
        Buffer.concat([
          i16(1),
          Buffer.from("probe\0"),
          i32(0),
          i16(0),
          i32(23),
          i16(4),
          i32(-1),
          i16(0),
        ]),
      ),
      frame("D", Buffer.concat([i16(1), i32(1), Buffer.from("1")])),
      frame("C", "SELECT 1\0"),
      frame("Z", "T"),
    ],
  },
  { step: "rollback", sql: "ROLLBACK", responses: [frame("C", "ROLLBACK\0"), ready] },
]);
/** @param {Buffer} secret 独立合成密钥 @param {string} message 合成认证原文 */
const hmac = (secret, message) => createHmac("sha256", secret).update(message).digest();
/** @param {Buffer} bytes 合成证明字节 */
const sha = (bytes) => createHash("sha256").update(bytes).digest();
const salted = pbkdf2Sync(password, salt, 4096, 32, "sha256");
const expectedStored = sha(hmac(salted, "Client Key"));
const serverKey = hmac(salted, "Server Key");
/** @param {Buffer} bytes 已完整审核的合成消息 */
const label = (bytes) =>
  bytes[0] === 82 && bytes.length >= 9 ? "R" + bytes.readInt32BE(5) : String.fromCharCode(bytes[0]);
function deferred() {
  /** @type {() => void} 独立事件完成回调 */
  let resolve = () => {};
  /** @type {Promise<void>} 独立事件完成证据 */
  const promise = new Promise((done) => {
    resolve = done;
  });
  return { promise, resolve };
}
const tick = () => new Promise((resolve) => setImmediate(resolve));
/** @param {import("node:net").Server} server 本次独立监听 */
function stopListening(server) {
  return new Promise((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve(undefined))),
  );
}

/** @param {string} mode 固定合成故障模式 @param {boolean} handoff 是否接受固定事务金样 @param {boolean} planning 是否使用固定规划金样 @param {CandidateMaterial} [candidate] 固定实际候选材料。 */
function createPeer(mode, handoff, planning, candidate) {
  const state = {
    received: /** @type {Buffer[]} 合成客户端消息 */ ([]),
    proofMatched: /** @type {boolean | null} 独立证明匹配结果 */ (null),
    closed: 0,
    accepted: 0,
    failed: false,
    finalBatchLength: 0,
  };
  /** @type {Set<Socket>} 本次所有已登记对端连接 */
  const sockets = new Set();
  const peerClosed = deferred();
  const server = createServer((socket) => {
    sockets.add(socket);
    socket.once("close", () => {
      sockets.delete(socket);
      state.closed++;
      peerClosed.resolve();
    });
    socket.on("error", () => {});
    state.accepted++;
    if (state.accepted !== 1) {
      state.failed = true;
      socket.destroy();
      return;
    }
    socket.setNoDelay(true);
    let phase = 0;
    const wire = planning ? createFixedRc25PlanningWire() : null;
    const candidateWire = candidate ? createFixedRc25CandidateWire(...candidate) : null;
    let candidateBatches = 0;
    let pending = Buffer.alloc(0);
    let firstBare = "";
    let challenge = "";
    let extended = "";
    /** @param {Buffer} bytes 固定合成对端输出 */
    function send(bytes) {
      socket.write(bytes);
    }
    /** @param {Buffer} bytes 独立完整客户端消息 */
    function handle(bytes) {
      state.received.push(Buffer.from(bytes));
      if (phase === 0) {
        assert.deepEqual(bytes, startup);
        phase++;
        if (mode === "cleartext") return send(auth(3));
        if (mode === "md5") return send(auth(5, Buffer.alloc(4)));
        if (mode === "noauth") return send(Buffer.concat([ok, key, ready]));
        if (mode === "mixed") return send(auth(10, "SCRAM-SHA-256\0PLAIN\0\0"));
        if (mode === "plus") return send(auth(10, "SCRAM-SHA-256-PLUS\0\0"));
        if (mode === "truncated") {
          send(offer.subarray(0, -1));
          socket.end();
          return;
        }
        if (mode === "silent") return;
        return send(offer);
      }
      if (phase === 4 && candidateWire) {
        const matched = candidateWire.acceptClient(bytes);
        if (!matched) return;
        const response = candidateWire.response();
        assert.ok(candidateWire.acceptServer(response));
        candidateBatches++;
        if (candidateWire.complete()) {
          assert.equal(
            candidateWire.finish(),
            candidate?.[0] === "baseline-delta"
              ? 58
              : candidate?.[0] === "delta" || candidate?.[0] === "initial-preview"
                ? 39
                : 19,
          );
          phase++;
        }
        if (candidate?.[0] === "initial-preview") {
          const drift = [
            { mode: "initial-timezone-drift", batch: 3, text: "UTC" },
            { mode: "initial-owner-drift", batch: 16, text: "adui_scada_gateway_lab_owner" },
            { mode: "initial-extension-drift", batch: 17, text: "plpgsql" },
            { mode: "initial-path-drift", batch: 18, text: "pg_catalog" },
            { mode: "initial-restore-drift", batch: 20, text: "en_US.utf8" },
          ].find((entry) => entry.mode === mode && entry.batch === candidateBatches);
          if (drift) {
            const offset = response.indexOf(drift.text);
            assert.ok(offset >= 5);
            response[offset] ^= 1;
          }
        }
        if (candidateBatches === 1) {
          if (mode === "candidate-silent") return;
          if (mode === "candidate-response-truncated") {
            send(response.subarray(0, -1));
            socket.end();
            return;
          }
          if (mode === "candidate-response-drift") response[0] ^= 1;
        }
        return send(response);
      }
      if (phase === 4 && wire) {
        const matched = wire.acceptClient(bytes);
        if (!matched) return;
        if (wire.complete()) {
          assert.equal(wire.finish(), 39);
          phase++;
        }
        const response = Buffer.from(matched.response.bytes);
        if (mode === "planning-response-drift") response[0] ^= 1;
        return send(response);
      }
      if (phase >= 3 && handoff) {
        const current = probeVectors[phase - 3];
        assert.ok(current, "固定事务不得出现额外请求");
        assert.deepEqual(bytes, frame("Q", current.sql + "\0"));
        phase++;
        const responses = [...current.responses];
        if (mode === "handoff-wrong-value" && current.step === "read") {
          responses[1] = frame("D", Buffer.concat([i16(1), i32(1), Buffer.from("2")]));
        }
        return send(Buffer.concat(responses));
      }
      assert.equal(bytes[0], 112);
      if (phase === 1) {
        const body = bytes.subarray(5);
        const end = body.indexOf(0);
        assert.equal(body.subarray(0, end).toString(), "SCRAM-SHA-256");
        assert.equal(body.readInt32BE(end + 1), body.length - end - 5);
        const first = body.subarray(end + 5).toString();
        assert.match(first, /^n,,n=\*,r=[A-Za-z0-9+/]{24}$/u);
        firstBare = first.slice(3);
        extended = first.slice(9) + "synthetic-server";
        challenge = "r=" + extended + ",s=" + salt.toString("base64") + ",i=4096";
        phase++;
        return send(auth(11, challenge));
      }
      assert.equal(phase, 2);
      phase++;
      const body = bytes.subarray(5).toString();
      const prefix = "c=biws,r=" + extended;
      assert.ok(body.startsWith(prefix + ",p="));
      const proof = Buffer.from(body.slice(prefix.length + 3), "base64");
      assert.equal(proof.length, 32);
      const message = firstBare + "," + challenge + "," + prefix;
      const sig = hmac(expectedStored, message);
      const recovered = Buffer.from(proof.map((value, index) => value ^ sig[index]));
      state.proofMatched = timingSafeEqual(sha(recovered), expectedStored);
      if (!state.proofMatched) return send(auth(12, "e=invalid-proof"));
      const signature = hmac(serverKey, message);
      if (mode === "wrong-signature") signature[0] ^= 1;
      const batch = Buffer.concat([
        auth(12, "v=" + signature.toString("base64")),
        ok,
        parameter,
        key,
        ready,
        ...(mode === "invalid-tail" ? [auth(3)] : []),
      ]);
      state.finalBatchLength = batch.length;
      send(batch);
    }
    socket.on("data", (data) => {
      try {
        assert.ok(Buffer.isBuffer(data), "合成对端仅接受原始字节");
        assert.ok(pending.length + data.length <= 65536);
        pending = Buffer.concat([pending, data]);
        for (;;) {
          const header = phase === 0 ? 4 : 5;
          if (pending.length < header) break;
          const length = pending.readInt32BE(phase === 0 ? 0 : 1) + (phase === 0 ? 0 : 1);
          assert.ok(length >= header && length <= 8192);
          if (pending.length < length) break;
          const bytes = pending.subarray(0, length);
          pending = pending.subarray(length);
          handle(bytes);
        }
      } catch {
        state.failed = true;
        socket.destroy();
      }
    });
  });
  return {
    server,
    state,
    peerClosed,
    sockets,
    forceClose: () => {
      for (const socket of sockets) socket.destroy();
    },
  };
}

/** @param {import("node:test").TestContext} context 本次测试生命周期 @param {string} mode 固定场景 @param {Options} [options] 合成传输选项 */
async function run(
  context,
  mode,
  {
    fragment = false,
    runMs = 1500,
    unguarded = false,
    handoff = false,
    planning = false,
    candidate,
    controlRead,
  } = {},
) {
  assert.ok(!(planning || candidate) || (handoff && controlRead));
  assert.ok(!(planning && candidate) && !(candidate && unguarded));
  const { server, state, peerClosed, sockets, forceClose } = createPeer(
    mode,
    handoff,
    planning,
    candidate,
  );
  const socket = new Socket();
  const socketClosed = deferred();
  const streamClosed = deferred();
  const clientEnded = deferred();
  let socketCloseCount = 0,
    streamCloseCount = 0,
    endCount = 0,
    connectCount = 0,
    errorCount = 0;
  /** @type {{status: string, reason: string}} 实际 SDK 连接结果 */
  const connection = { status: "pending", reason: "" };
  let closeCount = 0,
    stopping = false,
    connectedSocket = false,
    bridgeFailed = false;
  /** @type {((value: Chunk | null) => void) | null} 当前独立读取 */
  let wait = null;
  /** @type {Chunk[]} 有界合成队列 */
  const queue = [];
  /** @type {string[]} 实际交付消息类别 */
  const delivered = [];
  /** @type {ProbeStep[]} 同一 Client 固定查询调用轨迹 */
  const probeCalls = [];
  let queueHead = 0;
  let queueBytes = 0,
    clientWrites = 0,
    localTerminations = 0,
    lateWrites = 0;
  let candidateClientBatches = 0,
    candidateServerBatches = 0;
  let rawFinalChunks = 0,
    finalPending = Buffer.alloc(0),
    finalBatchDelivered = false;
  let passwordCalls = 0,
    latePasswordCompleted = false;
  const passwordCompletion = deferred();
  /** @param {Direction} direction 固定方向 @param {Buffer} data 合成输入 */
  function enqueue(direction, data) {
    if (stopping) return;
    const bytes = Buffer.from(data);
    assert.ok(queueBytes + bytes.length <= 65536);
    if (wait) {
      const done = wait;
      wait = null;
      done({ direction, bytes });
    } else {
      queue.push({ direction, bytes });
      queueBytes += bytes.length;
    }
  }
  function eof() {
    if (wait) {
      const done = wait;
      wait = null;
      done(null);
    }
  }
  /** @param {Buffer} bytes 实际回环 TCP 读取的字节 */
  function forwardServer(bytes) {
    if (fragment) {
      for (const byte of bytes) enqueue("server", Buffer.from([byte]));
    } else enqueue("server", bytes);
  }
  const stream = new (class extends Duplex {
    _read() {}
    /** @param {Buffer} bytes SDK 输出 @param {BufferEncoding} _encoding 编码 @param {(error?: Error | null) => void} callback 写入完成 */
    _write(bytes, _encoding, callback) {
      clientWrites++;
      if (stopping) {
        if (bytes.equals(term)) {
          localTerminations++;
          callback();
        } else {
          lateWrites++;
          callback(new Error("固定实验已结束"));
        }
        return;
      }
      try {
        if (planning && mode === "planning-bind-drift" && bytes[0] === 66) {
          const changed = Buffer.from(bytes);
          const offset = changed.indexOf("prisma_contract");
          assert.ok(offset >= 5);
          changed[offset] ^= 1;
          enqueue("client", changed);
        } else if (planning && mode === "planning-extra-tail" && bytes[0] === 83) {
          enqueue("client", Buffer.concat([bytes, bytes]));
        } else if (
          candidate?.[0] === "initial-preview" &&
          mode === "initial-restore-bind-drift" &&
          bytes[0] === 66 &&
          bytes.includes(Buffer.from("en_US.utf8"))
        ) {
          const changed = Buffer.from(bytes);
          const offset = changed.indexOf("en_US.utf8");
          assert.ok(offset >= 5);
          changed[offset] ^= 1;
          enqueue("client", changed);
        } else if (candidate && mode === "candidate-bind-drift" && bytes[0] === 66) {
          const changed = Buffer.from(bytes);
          const offset = changed.indexOf("prisma_contract");
          assert.ok(offset >= 5);
          changed[offset] ^= 1;
          enqueue("client", changed);
        } else if (candidate && mode === "candidate-extra-tail" && bytes[0] === 83) {
          enqueue("client", Buffer.concat([bytes, bytes]));
        } else if ((planning || candidate) && fragment) {
          for (const byte of bytes) enqueue("client", Buffer.from([byte]));
        } else {
          enqueue("client", bytes);
        }
        callback();
      } catch {
        bridgeFailed = true;
        callback(new Error("固定实验传输拒绝"));
      }
    }
    /** @param {number} port 本次动态回环端口 @param {string} host 固定地址 */
    connect(port, host) {
      const address = server.address();
      assert.ok(address !== null && typeof address === "object");
      assert.equal(port, address.port);
      assert.equal(host, "127.0.0.1");
      assert.equal(connectedSocket, false);
      connectedSocket = true;
      socket.once("connect", () => {
        if (!stopping) this.emit("connect");
      });
      socket.connect(port, host);
      return this;
    }
    setNoDelay() {
      socket.setNoDelay(true);
      return this;
    }
    setKeepAlive() {
      throw new Error("固定实验不允许额外保活");
    }
    ref() {
      socket.ref();
      return this;
    }
    unref() {
      socket.unref();
      return this;
    }
  })();
  stream.once("close", () => {
    streamCloseCount++;
    streamClosed.resolve();
  });
  stream.on("error", () => {});
  socket.once("close", () => {
    socketCloseCount++;
    socketClosed.resolve();
    eof();
  });
  socket.on("error", () => eof());
  socket.on("end", () => eof());
  socket.on("data", (bytes) => {
    try {
      assert.ok(Buffer.isBuffer(bytes), "合成传输仅接受原始字节");
      if (!state.finalBatchLength || (handoff && finalBatchDelivered)) {
        forwardServer(bytes);
        return;
      }
      // 仅合成测试桥接按对端已发送批次长度收齐 TCP 数据，避免依赖操作系统分段。
      assert.ok(
        !finalBatchDelivered && finalPending.length + bytes.length <= state.finalBatchLength,
      );
      rawFinalChunks++;
      finalPending = Buffer.concat([finalPending, bytes]);
      if (finalPending.length === state.finalBatchLength) {
        finalBatchDelivered = true;
        forwardServer(finalPending);
      }
    } catch {
      bridgeFailed = true;
      socket.destroy();
    }
  });
  // 无论后续初始化或测试断言何处失败，仍销毁本次专有连接并独立关闭监听。
  context.after(async () => {
    stopping = true;
    eof();
    stream.destroy();
    socket.destroy();
    forceClose();
    const pending = [
      streamClosed.promise,
      socketCloseCount ? Promise.resolve() : socketClosed.promise,
    ];
    if (state.accepted > 0) pending.push(peerClosed.promise);
    await Promise.all([
      Promise.all(pending),
      server.listening ? stopListening(server) : Promise.resolve(),
    ]);
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert.ok(address !== null && typeof address === "object");
  const port = address.port;
  const client = new Client({
    host: "127.0.0.1",
    port,
    user: identity,
    database: identity,
    application_name: identity,
    password:
      mode === "late-password"
        ? async () => {
            passwordCalls++;
            await new Promise((resolve) => setTimeout(resolve, 300));
            latePasswordCompleted = stopping;
            passwordCompletion.resolve();
            return password;
          }
        : mode === "wrong-password"
          ? "different-synthetic-only"
          : password,
    ssl: false,
    enableChannelBinding: false,
    keepAlive: false,
    connectionTimeoutMillis: 0,
    scramMaxIterations: 100000,
    stream,
  });
  client.on("connect", () => connectCount++);
  client.on("error", () => errorCount++);
  client.on("end", () => {
    endCount++;
    clientEnded.resolve();
  });
  const connected = client.connect();
  void connected.then(
    () => {
      connection.status = "resolved";
    },
    (error) => {
      connection.status = "rejected";
      connection.reason = error instanceof Error ? error.message : "";
    },
  );
  const ports = {
    connected,
    read: async () => {
      const next = queue[queueHead];
      if (next) {
        queueHead++;
        queueBytes -= next.bytes.length;
        if (queueHead === queue.length) {
          queue.length = 0;
          queueHead = 0;
        }
        return next;
      }
      if (socket.destroyed || socket.readableEnded) return null;
      return new Promise((resolve) => {
        wait = resolve;
      });
    },
    /** @param {Direction} direction 固定方向 @param {Buffer} bytes 已审核字节 @param {AbortSignal} signal 本次取消信号 */
    deliver: async (direction, bytes, signal) => {
      assert.equal(stopping, false);
      assert.equal(signal.aborted, false);
      delivered.push(direction === "client" && bytes.equals(startup) ? "startup" : label(bytes));
      if (candidate && probeCalls.at(-1) === "read") {
        if (direction === "client") candidateClientBatches++;
        else candidateServerBatches++;
      }
      if (direction === "client")
        await new Promise((resolve, reject) =>
          socket.write(bytes, (error) => (error ? reject(error) : resolve(undefined))),
        );
      else assert.equal(stream.push(bytes), true);
    },
    /** @param {ProbeStep} step 固定操作 @param {AbortSignal} signal 认证同一运行信号 */
    probe: async (step, signal) => {
      assert.ok(
        handoff && !stopping && !signal.aborted && !socket.destroyed,
        "固定交接连接必须仍在运行",
      );
      assert.equal(connection.status, "resolved");
      assert.equal(connectCount, 1);
      const current = probeVectors[probeCalls.length];
      assert.equal(step, current?.step);
      probeCalls.push(step);
      const result =
        step === "read" && controlRead
          ? await controlRead(client, signal)
          : await client.query(current.sql);
      return { command: result.command, rows: result.rows };
    },
    close: async () => {
      closeCount++;
      stopping = true;
      eof();
      queue.length = 0;
      queueHead = 0;
      queueBytes = 0;
      // 先登记结束 Promise，再销毁两端；终止帧只在本地消费。
      let endFailed = false;
      let end = Promise.resolve();
      if (connection.status === "resolved") {
        try {
          end = client.end();
        } catch {
          endFailed = true;
        }
      }
      stream.destroy();
      socket.destroy();
      const stopped = await Promise.allSettled([
        streamClosed.promise,
        socketClosed.promise,
        peerClosed.promise,
        clientEnded.promise,
        end,
        stopListening(server),
      ]);
      assert.ok(
        !endFailed && stopped.every((result) => result.status === "fulfilled"),
        "固定实验关闭未确认",
      );
    },
  };
  /** @type {Awaited<ReturnType<typeof runGatewayTrustNativeAuthTransport>> | undefined} 有限门禁报告 */
  let report;
  /** @type {unknown} 门禁拒绝 */
  let error;
  if (unguarded) {
    assert.equal(mode, "wrong-signature");
    // 仅固定合成对照，故意绕过门禁；独立计时器保证异常时唤醒读取。
    const controller = new AbortController();
    const timer = setTimeout(() => {
      controller.abort();
      socket.destroy();
      eof();
    }, runMs);
    try {
      for (;;) {
        const next = await ports.read();
        assert.ok(next && !controller.signal.aborted, "固定对照提前结束");
        await ports.deliver(next.direction, next.bytes, controller.signal);
        await tick();
        if (connection.status !== "pending") break;
      }
      await ports.close();
    } finally {
      clearTimeout(timer);
    }
  } else {
    try {
      report = await (candidate
        ? runGatewayTrustNativeAuthCandidateHandoff(ports, ...candidate, runMs, 1000)
        : planning
          ? runGatewayTrustNativeAuthPlanningHandoff(ports, runMs, 1000)
          : handoff
            ? runGatewayTrustNativeAuthHandoff(ports, runMs, 1000)
            : runGatewayTrustNativeAuthTransport(ports, runMs, 1000));
    } catch (cause) {
      error = cause;
    }
  }
  if (mode === "late-password") {
    assert.equal(passwordCalls, 1);
    await passwordCompletion.promise;
    await tick();
    assert.equal(latePasswordCompleted, true);
  }
  await tick();
  assert.equal(state.failed || bridgeFailed, false);
  assert.equal(state.accepted, 1);
  assert.equal(state.closed, 1);
  assert.equal(sockets.size, 0);
  assert.equal(socketCloseCount, 1);
  assert.equal(streamCloseCount, 1);
  assert.equal(endCount, 1);
  assert.equal(closeCount, 1);
  assert.equal(server.listening, false);
  assert.ok(
    state.received
      .slice(0, 3)
      .every((bytes, index) => (index === 0 ? bytes.equals(startup) : bytes[0] === 112)),
  );
  const queryFrames = state.received.slice(3);
  if (candidate) {
    assert.ok(
      queryFrames.length === 0 || queryFrames[0].equals(frame("Q", probeVectors[0].sql + "\0")),
    );
    if (report) {
      const audit = createFixedRc25CandidateWire(...candidate);
      for (const bytes of queryFrames.slice(1, -1)) {
        if (audit.acceptClient(bytes)) assert.ok(audit.acceptServer(audit.response()));
      }
      assert.equal(
        audit.finish(),
        candidate[0] === "baseline-delta"
          ? 58
          : candidate[0] === "delta" || candidate[0] === "initial-preview"
            ? 39
            : 19,
      );
      assert.deepEqual(queryFrames.at(-1), frame("Q", "ROLLBACK\0"));
    }
  } else if (planning) {
    assert.ok(
      queryFrames.length === 0 || queryFrames[0].equals(frame("Q", probeVectors[0].sql + "\0")),
    );
    if (report) {
      const audit = createFixedRc25PlanningWire();
      for (const bytes of queryFrames.slice(1, -1)) audit.acceptClient(bytes);
      assert.equal(audit.finish(), 39);
      assert.deepEqual(queryFrames.at(-1), frame("Q", "ROLLBACK\0"));
    }
  } else {
    assert.ok(queryFrames.length <= probeCalls.length);
    assert.deepEqual(
      queryFrames,
      probeVectors.slice(0, queryFrames.length).map((item) => frame("Q", item.sql + "\0")),
    );
  }
  assert.equal(lateWrites, 0);
  const rebind = createServer();
  context.after(async () => {
    if (rebind.listening) await stopListening(rebind);
  });
  rebind.listen(port, "127.0.0.1");
  await once(rebind, "listening");
  await stopListening(rebind);
  return {
    report,
    error,
    connection,
    connectCount,
    errorCount,
    clientWrites,
    peerFrames: state.received.length,
    queryFrames: queryFrames.length,
    probeCalls,
    proofMatched: state.proofMatched,
    delivered,
    finalBatchDelivered,
    rawFinalChunks,
    localTerminations,
    passwordCalls,
    latePasswordCompleted,
    candidateClientBatches,
    candidateServerBatches,
  };
}

void test("固定真实 SDK 完整材料拒绝同长度文件篡改及额外文件", () => {
  const directory = realpathSync(mkdtempSync(join(tmpdir(), "adui-pg-fixture-")));
  try {
    const root = join(directory, "node_modules");
    cpSync(join(import.meta.dirname, "node_modules"), root, { recursive: true });
    verifyFixedPgFixture(root);
    const filename = join(root, "pg", "package.json");
    const original = readFileSync(filename);
    chmodSync(filename, 0o600);
    const altered = Buffer.from(original);
    altered[0] ^= 1;
    writeFileSync(filename, altered);
    assert.throws(() => verifyFixedPgFixture(root), /固定依赖文件摘要不一致/u);
    writeFileSync(filename, original);
    writeFileSync(join(root, "extra"), "");
    assert.throws(() => verifyFixedPgFixture(root), /固定依赖条目超限/u);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
void test("固定真实 SDK 拒绝继承数据库环境变量", () => {
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([name]) => /^(PATH|SYSTEMROOT|WINDIR)$/iu.test(name)),
  );
  const result = spawnSync(
    process.execPath,
    [
      "--input-type=module",
      "--eval",
      "import { loadFixedPgFixture } from './gateway-trust-db-native-sdk-material.mjs'; loadFixedPgFixture();",
    ],
    {
      cwd: import.meta.dirname,
      env: { ...env, PGHOST: "127.0.0.2" },
      encoding: "utf8",
      timeout: 5000,
      windowsHide: true,
    },
  );
  assert.equal(result.status, 1);
  assert.equal(result.signal, null);
  assert.equal(result.stdout, "");
  assert.match(result.stderr, /固定 SDK 专项须使用隔离环境/u);
});
for (const fragment of [false, true]) {
  void test(
    fragment ? "正确合成口令确定性逐字节分片" : "正确合成口令完整认证批次",
    { timeout: 5000 },
    async (context) => {
      const result = await run(context, "normal", { fragment });
      assert.equal(result.error, undefined);
      assert.equal(result.report?.syntheticConnectionResolved, true);
      assert.equal(result.report?.socketClosed, false);
      assert.equal(result.report?.databaseAdmissionPassed, false);
      assert.equal(result.report?.databaseWriteAdmitted, false);
      assert.equal(result.report?.productionAdmitted, false);
      assert.equal(result.connection.status, "resolved");
      assert.equal(result.connectCount, 1);
      assert.equal(result.errorCount, 0);
      assert.equal(result.proofMatched, true);
      assert.equal(result.finalBatchDelivered, true);
      assert.ok(result.rawFinalChunks >= 1);
      assert.equal(result.localTerminations, 1);
      assert.deepEqual(result.delivered, [
        "startup",
        "R10",
        "p",
        "R11",
        "p",
        "R12",
        "R0",
        "S",
        "K",
        "Z",
      ]);
    },
  );
}
void test("错误服务端签名后同批就绪帧被阻断", { timeout: 5000 }, async (context) => {
  const result = await run(context, "wrong-signature");
  assert.ok(result.error instanceof Error);
  assert.match(result.error.message, denied);
  assert.equal(result.connection.status, "rejected");
  assert.match(result.connection.reason, /server signature does not match/u);
  assert.equal(result.connectCount, 0);
  assert.equal(result.errorCount, 0);
  assert.equal(result.proofMatched, true);
  assert.equal(result.finalBatchDelivered, true);
  assert.deepEqual(result.delivered, ["startup", "R10", "p", "R11", "p", "R12"]);
});
void test("错误合成口令的证明被独立对端拒绝", { timeout: 5000 }, async (context) => {
  const result = await run(context, "wrong-password");
  assert.ok(result.error instanceof Error);
  assert.match(result.error.message, denied);
  assert.equal(result.proofMatched, false);
  assert.equal(result.connectCount, 0);
  assert.equal(result.connection.status, "rejected");
  assert.deepEqual(result.delivered, ["startup", "R10", "p", "R11", "p"]);
});
for (const { mode, name } of [
  { mode: "cleartext", name: "拒绝明文口令认证" },
  { mode: "md5", name: "拒绝 MD5 认证降级" },
  { mode: "noauth", name: "拒绝无认证直接成功" },
  { mode: "mixed", name: "拒绝混合认证机制" },
  { mode: "plus", name: "拒绝仅通道绑定认证机制" },
  { mode: "truncated", name: "拒绝认证报文截断" },
  { mode: "silent", name: "拒绝沉默连接并确认回收" },
]) {
  void test(name, { timeout: 5000 }, async (context) => {
    const result = await run(context, mode, { runMs: mode === "silent" ? 150 : 1500 });
    assert.ok(result.error instanceof Error);
    assert.match(result.error.message, denied);
    assert.equal(result.connection.status, "rejected");
    assert.equal(result.connectCount, 0);
    assert.equal(result.peerFrames, 1);
    assert.deepEqual(result.delivered, ["startup"]);
    assert.equal(result.clientWrites, 1);
  });
}
void test("签名及就绪批次含非法尾随整批拒绝", { timeout: 5000 }, async (context) => {
  const result = await run(context, "invalid-tail");
  assert.ok(result.error instanceof Error);
  assert.match(result.error.message, denied);
  assert.equal(result.connection.status, "rejected");
  assert.equal(result.connectCount, 0);
  assert.equal(result.proofMatched, true);
  assert.equal(result.finalBatchDelivered, true);
  assert.deepEqual(result.delivered, ["startup", "R10", "p", "R11", "p"]);
});
void test("独立未受控对照复现错误签名后假就绪事件", { timeout: 5000 }, async (context) => {
  const result = await run(context, "wrong-signature", { unguarded: true });
  assert.equal(result.connection.status, "rejected");
  assert.equal(result.connectCount, 1);
  assert.equal(result.finalBatchDelivered, true);
  assert.match(result.connection.reason, /server signature does not match/u);
});
void test("截止后真实 SDK 异步口令完成不发送迟到证明", { timeout: 5000 }, async (context) => {
  const result = await run(context, "late-password", { runMs: 100 });
  assert.ok(result.error instanceof Error);
  assert.match(result.error.message, denied);
  assert.equal(result.connection.status, "rejected");
  assert.equal(result.connectCount, 0);
  assert.equal(result.peerFrames, 1);
  assert.deepEqual(result.delivered, ["startup", "R10"]);
  assert.equal(result.clientWrites, 1);
  assert.equal(result.passwordCalls, 1);
  assert.equal(result.latePasswordCompleted, true);
});

for (const fragment of [false, true]) {
  void test(
    fragment ? "同一真实 SDK 认证交接逐字节分片" : "同一真实 SDK 认证交接固定只读事务",
    { timeout: 5000 },
    async (context) => {
      const result = await run(context, "normal", { handoff: true, fragment });
      assert.equal(result.error, undefined);
      assert.equal(result.report?.syntheticReadOnlyHandoffMatched, true);
      assert.equal(result.report?.handoffDeliveredMessages, 11);
      assert.equal(result.report?.syntheticCloseResolved, true);
      assert.equal(result.report?.planningConnectionVerified, false);
      assert.equal(result.report?.databaseAdmissionPassed, false);
      assert.equal(result.connectCount, 1);
      assert.equal(result.proofMatched, true);
      assert.equal(result.queryFrames, 3);
      assert.deepEqual(result.probeCalls, ["begin", "read", "rollback"]);
      assert.deepEqual(result.delivered, [
        "startup",
        "R10",
        "p",
        "R11",
        "p",
        "R12",
        "R0",
        "S",
        "K",
        "Z",
        "Q",
        "C",
        "Z",
        "Q",
        "T",
        "D",
        "C",
        "Z",
        "Q",
        "C",
        "Z",
      ]);
    },
  );
}
void test("错误真实 SDK 签名不得进入固定事务交接", { timeout: 5000 }, async (context) => {
  const result = await run(context, "wrong-signature", { handoff: true });
  assert.ok(result.error instanceof Error);
  assert.match(result.error.message, denied);
  assert.equal(result.connectCount, 0);
  assert.equal(result.queryFrames, 0);
  assert.deepEqual(result.probeCalls, []);
});
void test("真实 SDK 合成事务错误行值拒绝且不发送回滚", { timeout: 5000 }, async (context) => {
  const result = await run(context, "handoff-wrong-value", { handoff: true });
  assert.ok(result.error instanceof Error);
  assert.match(result.error.message, denied);
  assert.equal(result.report, undefined);
  assert.equal(result.connectCount, 1);
  assert.equal(result.queryFrames, 2);
  assert.deepEqual(result.probeCalls, ["begin", "read"]);
  assert.ok(!result.delivered.includes("D"), "错误行值不得交付真实 SDK");
});

export { run as runFixedPgProbe };
