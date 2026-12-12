import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import test from "node:test";
import { startGatewayTrustBootstrap } from "./gateway-trust-db-start.mjs";

const limits = { startMs: 2000, closeMs: 1000 };
function fixture() {
  const state = { reads: [], checks: 0, failAt: 0, equal: false, bad: false };
  const lease = {
    assertCurrent() {
      state.checks += 1;
      if (state.failAt === state.checks) throw new Error("模拟外部秘密");
    },
    async withPassword(role, consume) {
      state.reads.push(role);
      const bytes = Buffer.from(
        (state.bad ? ":" : role === "owner" || state.equal ? "a" : "b").repeat(43),
      );
      try {
        await consume(bytes);
      } finally {
        bytes.fill(0);
      }
    },
  };
  return { state, lease };
}

function fakeStart(mode = "normal") {
  const code = `const mode = process.argv[1];
let value = Buffer.alloc(0);
process.stdin.on("data", chunk => { value = Buffer.concat([value, chunk]); });
process.stdin.on("end", () => {
  const expected = Buffer.from("a".repeat(43) + "\\n" + "b".repeat(43) + "\\n");
  if (!value.equals(expected)) process.exit(2);
  value.fill(0); expected.fill(0);
  if (mode === "exit") process.exit(0);
  if (mode === "stderr") process.stderr.write("模拟外部秘密");
  if (mode === "extra") process.stdout.write("GATEWAY_TRUST_BOOTSTRAP_HANDOFF\\nextra");
  if (mode === "normal") {
    process.stdout.write("GATEWAY_TRUST_");
    setTimeout(() => process.stdout.write("BOOTSTRAP_HANDOFF\\n"), 10);
  }
  if (mode === "late") {
    process.stdout.write("GATEWAY_TRUST_BOOTSTRAP_HANDOFF\\n");
    setTimeout(() => process.stdout.write("extra"), 200);
  }
  setInterval(() => {}, 1000);
});`;
  return spawn(process.execPath, ["-e", code, mode], {
    stdio: ["pipe", "pipe", "pipe"],
    shell: false,
    windowsHide: true,
  });
}

void test("独立两行秘密仅通过标准输入传输，完整交接后保留本地附着", async () => {
  const f = fixture();
  const child = fakeStart();
  const attached = await startGatewayTrustBootstrap(() => child, f.lease, limits);
  try {
    assert.deepEqual(f.state.reads, ["owner", "inspector"]);
    assert.equal(f.state.checks, 3);
    attached.assertCurrent();
    assert.equal(child.exitCode, null);
    await assert.rejects(
      startGatewayTrustBootstrap(
        () => {
          throw new Error("禁止再次启动");
        },
        f.lease,
        limits,
      ),
      /不可重复消费/u,
    );
  } finally {
    await attached.closeLocalAttachment();
  }
  assert.notEqual(child.signalCode ?? child.exitCode, null);
  assert.throws(() => attached.assertCurrent(), /附着状态失效/u);
  await attached.closeLocalAttachment();
});

void test("口令格式、重复口令或启动前权限漂移均禁止启动并消费租约", async () => {
  for (const change of [
    (f) => {
      f.state.equal = true;
    },
    (f) => {
      f.state.bad = true;
    },
    (f) => {
      f.state.failAt = 2;
    },
  ]) {
    const f = fixture();
    change(f);
    let calls = 0;
    const start = () => {
      calls += 1;
      return fakeStart();
    };
    await assert.rejects(startGatewayTrustBootstrap(start, f.lease, limits), /凭据或启动前核验/u);
    await assert.rejects(startGatewayTrustBootstrap(start, f.lease, limits), /不可重复消费/u);
    assert.equal(calls, 0);
  }
});

void test("提前退出、额外输出、外部诊断和引导超时均拒绝并确认本地进程回收", async () => {
  for (const mode of ["exit", "extra", "stderr", "timeout"]) {
    const f = fixture();
    const child = fakeStart(mode);
    await assert.rejects(
      startGatewayTrustBootstrap(() => child, f.lease, {
        ...limits,
        startMs: mode === "timeout" ? 80 : limits.startMs,
      }),
      { message: "可信采集受控启动失败：引导交接未确认；禁止重试或自动删除" },
    );
    assert.notEqual(child.signalCode ?? child.exitCode, null);
  }
});

void test("交接后租约权限漂移不能形成有效附着记录", async () => {
  const f = fixture();
  f.state.failAt = 3;
  const child = fakeStart();
  await assert.rejects(
    startGatewayTrustBootstrap(() => child, f.lease, limits),
    /引导交接未确认/u,
  );
  assert.notEqual(child.signalCode ?? child.exitCode, null);
});

void test("交接后迟到输出使附着状态失效", async () => {
  const f = fixture();
  const child = fakeStart("late");
  const closed = new Promise((resolve) => child.once("close", resolve));
  const attached = await startGatewayTrustBootstrap(() => child, f.lease, limits);
  try {
    await closed;
    assert.throws(() => attached.assertCurrent(), /附着状态失效/u);
  } finally {
    await attached.closeLocalAttachment();
  }
});

void test("固定启动及回收预算只能收紧", async () => {
  for (const change of [{ startMs: 120001 }, { closeMs: 3001 }, { startMs: 0 }]) {
    const f = fixture();
    await assert.rejects(
      startGatewayTrustBootstrap(
        () => {
          throw new Error("禁止启动");
        },
        f.lease,
        { ...limits, ...change },
      ),
      /预算无效/u,
    );
  }
});
