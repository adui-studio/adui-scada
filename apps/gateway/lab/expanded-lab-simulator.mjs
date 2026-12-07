import { Buffer } from "node:buffer";
import { createSocket } from "node:dgram";
import { createServer } from "node:net";

const HOST = "127.0.0.1";
const TIME_LIMIT = 30000;
const MAX_REJECTED_REQUESTS = 4;
// 固定独立报文金样，沿用各协议既有模拟器的两次读取及 IEC 104 确认。
const plans = [
  {
    id: "s7",
    port: 15102,
    transport: "tcp",
    replay: [2, 3],
    steps: [
      [
        "0300001611e00000000100c1020100c2020102c0010a",
        "0300001611d00001000200c1020100c2020102c0010a",
      ],
      [
        "0300001902f08032010000000100080000f0000001000101e0",
        "0300001b02f080320300000001000800000000f0000001000101e0",
      ],
      [
        "0300001f02f080320100000002000e00000401120a10020002000184000000",
        "0300001b02f0803203000000020002000600000401ff040010012c",
      ],
      [
        "0300001f02f080320100000003000e00000401120a10020002000184000000",
        "0300001b02f0803203000000030002000600000401ff0400100190",
      ],
    ],
  },
  {
    id: "enip",
    port: 44819,
    transport: "tcp",
    replay: [1, 2],
    steps: [
      [
        "65000400000000000000000001000000000000000000000001000000",
        "65000400290000000000000001000000000000000000000001000000",
      ],
      [
        "6f001e002900000000000000020000000000000000000000000000000000020000000000b2000e004c0591084c616256616c75650100",
        "6f001a002900000000000000020000000000000000000000000000000000020000000000b2000a00cc000000c400c8000000",
      ],
      [
        "6f001e002900000000000000030000000000000000000000000000000000020000000000b2000e004c0591084c616256616c75650100",
        "6f001a002900000000000000030000000000000000000000000000000000020000000000b2000a00cc000000c4002c010000",
      ],
    ],
  },
  {
    id: "dnp3",
    port: 22001,
    transport: "tcp",
    replay: [0, 1],
    steps: [
      [
        "05640dc4010000042d37c0c0011e010000003e07",
        "05641444000401009dd7c0c08100001e0100000001fa0000006732",
      ],
      [
        "05640dc4010000042d37c1c1011e010000004e4e",
        "05641444000401009dd7c1c18100001e01000000015e010000f7a8",
      ],
    ],
  },
  {
    id: "bacnet",
    port: 47818,
    transport: "udp",
    replay: [0, 1],
    steps: [
      ["810a001101040002000c0c000000011955", "810a0017010030000c0c0000000119553e4441c800003f"],
      ["810a001101040002010c0c000000011955", "810a0017010030010c0c0000000119553e44420c00003f"],
    ],
  },
  {
    id: "iec104",
    port: 12404,
    transport: "tcp",
    replay: [1, 3],
    steps: [
      ["680407000000", "68040b000000"],
      ["680d00000000660105000100010000", "6812000002000d01050001000100000000cc4100"],
      ["680401000200", ""],
      ["680d02000200660105000100010000", "6812020004000d01050001000100000000d44100"],
      ["680401000400", ""],
    ],
  },
];

/** 独立进程只接受固定实验参数，不接受地址、端口、文件或任意故障表达式。 */
const args = process.argv.slice(2);
const fault = args[1] ?? "normal";
if (
  args[0] !== "--confirm-expanded-lab" ||
  args.length > 2 ||
  (fault !== "normal" && !plans.some(({ id }) => id === fault))
) {
  console.error("扩展协议模拟器启动参数无效");
  process.exitCode = 1;
} else {
  await run(fault);
}

async function run(faultId) {
  const resources = [];
  const states = plans.map(({ id }) => ({ id, steps: 0, rejected: 0, replayed: 0 }));
  let failed = false;
  let stopping = false;
  let finish;
  const stopped = new Promise((resolve) => {
    finish = resolve;
  });
  const stop = () => {
    stopping = true;
    finish();
  };
  const timer = setTimeout(stop, TIME_LIMIT);
  const onMessage = (message) => {
    if (message !== "STOP") failed = true;
    stop();
  };
  process.on("message", onMessage);
  process.once("disconnect", stop);
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);

  function report(message) {
    if (process.connected && process.send) {
      process.send(message, (error) => {
        if (error) stop();
      });
    }
  }
  function reject(state) {
    if (state.rejected >= MAX_REJECTED_REQUESTS) {
      fatal();
      return;
    }
    state.rejected += 1;
    report({ kind: "rejected", id: state.id });
    if (state.rejected === MAX_REJECTED_REQUESTS) fatal();
  }
  function accept(plan, state, request, send) {
    const index = state.steps;
    const step = plan.steps[index];
    if (!step || !request.equals(Buffer.from(step[0], "hex"))) {
      reject(state);
      return false;
    }
    let response = step[1];
    if (faultId === plan.id && index === plan.replay[1]) {
      response = plan.steps[plan.replay[0]][1];
      state.replayed += 1;
    }
    state.steps += 1;
    if (response) send(Buffer.from(response, "hex"));
    report({ kind: "step", id: plan.id, steps: state.steps });
    return true;
  }
  function fatal() {
    failed = true;
    stop();
  }

  async function openTcp(plan, state) {
    const sockets = new Set();
    let accepted = false;
    const server = createServer((socket) => {
      socket.on("error", () => socket.destroy());
      if (accepted || stopping) {
        reject(state);
        socket.destroy();
        return;
      }
      accepted = true;
      sockets.add(socket);
      socket.once("close", () => sockets.delete(socket));
      socket.setTimeout(5000, () => socket.destroy());
      let pending = Buffer.alloc(0);
      socket.on("data", (chunk) => {
        if (pending.length + chunk.length > 256) {
          reject(state);
          socket.destroy();
          return;
        }
        pending = Buffer.concat([pending, chunk]);
        while (pending.length > 0) {
          const step = plan.steps[state.steps];
          if (!step) {
            reject(state);
            socket.destroy();
            return;
          }
          const length = step[0].length / 2;
          const expected = Buffer.from(step[0], "hex");
          const prefix = pending.subarray(0, Math.min(length, pending.length));
          if (!expected.subarray(0, prefix.length).equals(prefix)) {
            reject(state);
            socket.destroy();
            return;
          }
          if (pending.length < length) return;
          const request = pending.subarray(0, length);
          pending = pending.subarray(length);
          if (!accept(plan, state, request, (response) => socket.write(response))) {
            socket.destroy();
            return;
          }
        }
      });
    });
    server.maxConnections = 1;
    resources.push(async () => {
      for (const socket of sockets) socket.destroy();
      if (server.listening)
        await new Promise((resolve, rejectClose) => {
          server.close((error) => (error ? rejectClose(error) : resolve()));
        });
    });
    await new Promise((resolve, rejectOpen) => {
      const error = (reason) => rejectOpen(reason);
      server.once("error", error);
      server.listen({ host: HOST, port: plan.port, exclusive: true }, () => {
        server.off("error", error);
        server.on("error", fatal);
        resolve();
      });
    });
  }
  async function openUdp(plan, state) {
    const socket = createSocket("udp4");
    let bound = false;
    let peerPort;
    resources.push(async () => {
      if (bound) await new Promise((resolve) => socket.close(resolve));
    });
    socket.on("message", (request, peer) => {
      if (stopping || peer.address !== HOST || (peerPort !== undefined && peer.port !== peerPort)) {
        reject(state);
        return;
      }
      if (
        accept(plan, state, request, (response) => {
          socket.send(response, peer.port, HOST, (error) => {
            if (error) fatal();
          });
        })
      )
        peerPort = peer.port;
    });
    await new Promise((resolve, rejectOpen) => {
      const error = (reason) => rejectOpen(reason);
      socket.once("error", error);
      socket.bind({ address: HOST, port: plan.port, exclusive: true }, () => {
        bound = true;
        socket.off("error", error);
        socket.on("error", fatal);
        resolve();
      });
    });
  }

  try {
    for (const [index, plan] of plans.entries()) {
      if (stopping) throw new Error("扩展协议模拟器启动已取消");
      if (plan.transport === "tcp") await openTcp(plan, states[index]);
      else await openUdp(plan, states[index]);
    }
    if (!stopping) {
      console.log("扩展协议模拟器已就绪，仅本机固定回环");
      report({ kind: "ready" });
      await stopped;
    }
  } catch {
    failed = true;
    console.error("扩展协议模拟器启动或运行失败");
  }
  stopping = true;
  clearTimeout(timer);
  const closed = await Promise.allSettled(resources.map((close) => close()));
  const cleaned = closed.every(({ status }) => status === "fulfilled");
  if (!cleaned) failed = true;
  report({ kind: "closed", states, cleaned });
  if (!failed) console.log("扩展协议模拟器已关闭");
  process.off("message", onMessage);
  process.off("disconnect", stop);
  process.off("SIGINT", stop);
  process.off("SIGTERM", stop);
  if (process.connected) process.disconnect();
  process.exitCode = failed ? 1 : 0;
}
