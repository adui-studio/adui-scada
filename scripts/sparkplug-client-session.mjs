import { Buffer } from "node:buffer";
import { constants } from "node:fs";
import { open } from "node:fs/promises";
import process from "node:process";
import { isDeepStrictEqual } from "node:util";

const CONFIRM = "--confirm-sparkplug-client-candidate";
const LIMIT_MS = 30000;
const TOPICS = Object.freeze([
  "spBv1.0/ADuiLab/NBIRTH/Node",
  "spBv1.0/ADuiLab/DBIRTH/Node/Device",
  "spBv1.0/ADuiLab/DDATA/Node/Device",
  "spBv1.0/ADuiLab/NDEATH/Node",
]);

function failure() {
  return new Error("Sparkplug 客户端候选会话失败");
}

/** 固定内部入口参数不构成启动或风险授权。 */
export function parseSparkplugClientArgs(role, args) {
  if (
    (role !== "edge" && role !== "gateway") ||
    !Array.isArray(args) ||
    args.length !== 3 ||
    args[0] !== CONFIRM ||
    typeof args[1] !== "string" ||
    !/^[0-9a-f]{32}$/u.test(args[1]) ||
    (args[2] !== "graceful" && args[2] !== "will")
  )
    throw failure();
  return Object.freeze({ role, session: args[1], mode: args[2] });
}

/** 固定角色秘密文件，不接受宿主路径、环境变量或参数口令。 */
async function readPassword(role) {
  const file = await open(
    "/run/secrets/scada_sparkplug_" + role + "_password",
    constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK,
  );
  try {
    const stat = await file.stat();
    if (!stat.isFile() || stat.size !== 43) throw failure();
    const bytes = Buffer.alloc(44);
    let offset = 0;
    while (offset < bytes.length) {
      const { bytesRead } = await file.read(bytes, offset, bytes.length - offset, null);
      if (bytesRead === 0) break;
      offset += bytesRead;
    }
    if (offset !== 43) throw failure();
    const password = bytes.subarray(0, offset).toString("utf8");
    if (!/^[A-Za-z0-9_-]{43}$/u.test(password)) throw failure();
    return password;
  } finally {
    await file.close();
  }
}

async function interruptible(promise, signal) {
  let cancel;
  try {
    return await Promise.race([
      promise,
      new Promise((_, reject) => {
        cancel = () => reject(failure());
        signal.addEventListener("abort", cancel, { once: true });
        if (signal.aborted) cancel();
      }),
    ]);
  } finally {
    signal.removeEventListener("abort", cancel);
  }
}

/** 私有控制管道只接受当前会话、角色、阶段的精确字节，不缓存未来指令。 */
function createChannel(identity, input, output, lifetime) {
  const signal = lifetime.signal;
  const abort = () => lifetime.abort();
  let pending = null;
  const onData = (chunk) => {
    if (
      !pending ||
      !Buffer.isBuffer(chunk) ||
      chunk.length > pending.bytes.length - pending.offset
    ) {
      abort();
      return;
    }
    if (!chunk.equals(pending.bytes.subarray(pending.offset, pending.offset + chunk.length))) {
      abort();
      return;
    }
    pending.offset += chunk.length;
    if (pending.offset === pending.bytes.length) {
      const { resolve } = pending;
      pending = null;
      resolve();
    }
  };
  input.on("data", onData);
  input.on("end", abort);
  input.on("close", abort);
  input.on("error", abort);
  output.on("error", abort);

  async function announce(stage, wait = false) {
    signal.throwIfAborted();
    let receipt = Promise.resolve();
    if (wait) {
      if (pending) throw failure();
      receipt = new Promise((resolve) => {
        pending = {
          bytes: Buffer.from(identity.session + ":" + identity.role + ":" + stage + "\n"),
          offset: 0,
          resolve,
        };
      });
    }
    try {
      await interruptible(
        Promise.all([
          receipt,
          new Promise((resolve, reject) => {
            output.write(
              JSON.stringify({ scope: "SPARKPLUG_CLIENT_CANDIDATE", ...identity, stage }) + "\n",
              (error) => {
                if (error) reject(failure());
                else resolve();
              },
            );
          }),
        ]),
        signal,
      );
      signal.throwIfAborted();
    } finally {
      if (wait) pending = null;
    }
  }
  return {
    announce,
    close() {
      input.pause();
      input.off("data", onData);
      input.off("end", abort);
      input.off("close", abort);
      input.off("error", abort);
      output.off("error", abort);
      pending = null;
    },
  };
}

/** 严格正向会话只接受固定报文顺序；异常对照另行取证。 */
export function createSparkplugClientObservation(transport, mode, abort) {
  if (mode !== "graceful" && mode !== "will") throw failure();
  const expected = mode === "will" ? TOPICS : TOPICS.slice(0, 3);
  let index = 0;
  let ready = false;
  let closed = false;
  let failed = false;
  const reject = (listener) => {
    if (closed || failed) return;
    failed = true;
    abort();
    listener.failed();
  };
  return {
    transport: {
      start(listener) {
        transport.start({
          ready() {
            if (closed || failed) return;
            if (ready) {
              reject(listener);
              return;
            }
            ready = true;
            listener.ready();
          },
          failed() {
            reject(listener);
          },
          message(topic, payload, qos, retain) {
            if (closed || failed) return;
            if (
              !ready ||
              index >= expected.length ||
              topic !== expected[index] ||
              retain !== false ||
              qos !== (topic === TOPICS[3] ? 1 : 0)
            ) {
              reject(listener);
              return;
            }
            index += 1;
            listener.message(topic, payload, qos, retain);
          },
        });
      },
      close() {
        closed = true;
        return transport.close();
      },
    },
    assertObserved() {
      if (failed || !ready || index !== expected.length) throw failure();
    },
  };
}

/** 内部生命周期候选，成功只表示本端观察完成，不能签发互操作证明。 */
export async function runSparkplugClientCandidate(role, args, ports) {
  const identity = parseSparkplugClientArgs(role, args);
  const lifetime = new AbortController();
  const signal = lifetime.signal;
  const stop = () => lifetime.abort();
  const timer = setTimeout(stop, LIMIT_MS);
  ports.signal.addEventListener("abort", stop, { once: true });
  if (ports.signal.aborted) stop();
  const channel = createChannel(identity, ports.input, ports.output, lifetime);
  try {
    await channel.announce("start", true);
    const password = await ports.readPassword(role);
    if (typeof password !== "string" || !/^[A-Za-z0-9_-]{43}$/u.test(password)) throw failure();
    signal.throwIfAborted();
    if (role === "edge") {
      let observed = 0;
      const stages = ["birth", "data"];
      const result = await ports.runEdge(password, identity.mode, signal, async (stage) => {
        if (observed >= stages.length || stage !== stages[observed]) throw failure();
        await channel.announce(stage, true);
        observed += 1;
      });
      if (
        observed !== stages.length ||
        !isDeepStrictEqual(result, {
          mode: identity.mode,
          published: 3,
          socketClosed: true,
          willVerified: false,
        })
      )
        throw failure();
    } else {
      const { driver, assertObserved } = await ports.createGateway(password, identity.mode, stop);
      try {
        signal.throwIfAborted();
        await driver.connect(signal);
        await channel.announce("ready");
        const stages = identity.mode === "will" ? ["birth", "data", "death"] : ["birth", "data"];
        for (const stage of stages) {
          const value = stage === "birth" ? 21 : stage === "data" ? 22 : null;
          const samples = await driver.read(signal);
          if (
            !isDeepStrictEqual(samples, [
              {
                tagId: "lab.sparkplug.level",
                value,
                quality: value === null ? "BAD" : "GOOD",
                sourceTimestamp: null,
              },
            ])
          )
            throw failure();
          await channel.announce(stage);
        }
        await channel.announce("close", true);
        assertObserved();
        signal.throwIfAborted();
      } finally {
        await driver.close();
      }
    }
    await channel.announce("complete");
    return Object.freeze({
      clientCandidateComplete: true,
      startupAdmitted: false,
      protocolInteropVerified: false,
    });
  } catch {
    throw failure();
  } finally {
    stop();
    channel.close();
    clearTimeout(timer);
    ports.signal.removeEventListener("abort", stop);
  }
}

/** 专用镜像内入口，默认无确认参数立即拒绝；不作为公开运行命令。 */
export async function runSparkplugClientMain(role, ports) {
  const stop = new AbortController();
  const cancel = () => stop.abort();
  process.once("SIGINT", cancel);
  process.once("SIGTERM", cancel);
  try {
    await runSparkplugClientCandidate(role, process.argv.slice(2), {
      ...ports,
      signal: stop.signal,
      input: process.stdin,
      output: process.stdout,
      readPassword,
    });
  } catch {
    process.stderr.write("Sparkplug 客户端候选执行失败。\n");
    process.exitCode = 1;
  } finally {
    process.off("SIGINT", cancel);
    process.off("SIGTERM", cancel);
  }
}
