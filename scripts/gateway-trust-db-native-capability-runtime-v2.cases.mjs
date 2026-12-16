import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import {
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import {
  acceptedV2Binding as binding,
  acceptedV2ReceiptSha256,
  assembleV2RuntimePorts,
  requireV2RuntimeConfirmation,
} from "./gateway-trust-db-native-capability-runtime-v2.mjs";

const confirmation = "--confirm-run-gateway-trust-native-capability-selftest-v2";
const intent = { ...binding, stoppedReceiptSha256: acceptedV2ReceiptSha256 };
const started = ["container", "start", "--attach", binding.containerId];
const inspect = ["container", "inspect", "--format", "{{json .}}", binding.containerId];
const host = { imageId: binding.imageId, engineIdSha256: "固定宿主" };

/** @param {string} fault 固定故障类型 */
function fixture(fault = "") {
  const root = mkdtempSync(join(realpathSync(tmpdir()), "adui-capability-v2-"));
  const parent = join(root, ".artifacts");
  const oldStopped = join(parent, "gateway-trust-native-capability-stopped-review");
  const newStopped = join(parent, "gateway-trust-native-capability-stopped-review-v2");
  const oldRuntime = join(parent, "gateway-trust-native-capability-runtime-review");
  const directory = join(parent, "gateway-trust-native-capability-runtime-review-v2");
  const originalBinding = { imageId: binding.imageId, planSha256: "原固定计划" };
  const originalReceipt = { ...originalBinding, containerId: "原容器" };
  const stoppedReceipt = { ...intent, logReadabilityVerified: true };
  /** @type {string[]} 固定调用记录。 */
  const calls = [];
  let hosts = 0;
  mkdirSync(parent);
  for (const { path, plan, receipt } of [
    { path: oldStopped, plan: originalBinding, receipt: originalReceipt },
    {
      path: newStopped,
      plan: { imageId: binding.imageId, planSha256: binding.planSha256 },
      receipt: stoppedReceipt,
    },
  ]) {
    mkdirSync(path);
    writeFileSync(join(path, "create-intent.json"), JSON.stringify(plan) + "\n");
    writeFileSync(join(path, "stopped-receipt.json"), JSON.stringify(receipt) + "\n");
  }
  /** @type {Parameters<typeof assembleV2RuntimePorts>[1]} 本机命令仅使用替身。 */
  const ports = {
    fixedDirectory(path) {
      assert.ok(lstatSync(path).isDirectory());
      assert.equal(realpathSync(path), path);
      return path;
    },
    readBounded(path, limit) {
      const bytes = readFileSync(path);
      assert.ok(bytes.length > 0 && bytes.length <= limit);
      return bytes;
    },
    run(args) {
      calls.push(args.join(" "));
      return { status: 0, stdout: "", stderr: "" };
    },
    reviewStopped: () => binding.inspectSha256,
    reviewOriginal() {
      calls.push("原容器");
      if (fault === "原容器") throw new Error("原容器漂移");
    },
    reviewRoster() {
      calls.push("名册");
      if (fault === "名册") throw new Error("名册漂移");
    },
    recheckHost() {
      calls.push("宿主");
      hosts++;
      return fault === "宿主" || (fault === "末次宿主" && hosts > 1)
        ? { ...host, engineIdSha256: "漂移" }
        : host;
    },
    expectedHost: host,
    originalBinding,
    originalReceipt,
    stoppedReceipt,
  };
  return {
    calls,
    parent,
    oldStopped,
    newStopped,
    oldRuntime,
    directory,
    ports,
    assemble: () => assembleV2RuntimePorts(root, ports),
    close: () => rmSync(root, { recursive: true, force: true }),
  };
}

/** @param {(f: ReturnType<typeof fixture>) => void} action 独立文件系统回归 @param {string} [fault] 固定故障 */
function withFixture(action, fault) {
  const f = fixture(fault);
  try {
    action(f);
  } finally {
    f.close();
  }
}

void test("V2 固定实际回执摘要一致且运行入口拒绝任意附加确认", () => {
  assert.equal(
    "sha256:" + createHash("sha256").update(JSON.stringify(binding)).digest("hex"),
    acceptedV2ReceiptSha256,
  );
  requireV2RuntimeConfirmation([confirmation]);
  for (const args of [
    [],
    ["--confirm-run-gateway-trust-native-capability-selftest"],
    [confirmation, binding.containerId],
    ["--confirm-create-stopped-gateway-trust-native-capability-v2"],
  ]) {
    assert.throws(() => requireV2RuntimeConfirmation(args), /唯一固定 V2/u);
    const result = spawnSync(
      process.execPath,
      [
        fileURLToPath(
          new URL("./gateway-trust-db-native-capability-runtime-v2.mjs", import.meta.url),
        ),
        ...args,
      ],
      { encoding: "utf8", timeout: 10000 },
    );
    assert.equal(result.status, 1);
    assert.equal(result.stdout, "");
    assert.match(result.stderr, /唯一固定 V2/u);
  }
});

void test("V2 两代停止态原件和运行目录缺失状态是前置条件", () => {
  for (const fault of [
    "旧回执",
    "新意图",
    "新回执",
    "旧运行目录",
    "新运行目录",
    "额外文件",
    "固定回执",
  ]) {
    withFixture((f) => {
      if (fault === "旧回执") writeFileSync(join(f.oldStopped, "stopped-receipt.json"), "漂移");
      if (fault === "新意图") writeFileSync(join(f.newStopped, "create-intent.json"), "漂移");
      if (fault === "新回执") writeFileSync(join(f.newStopped, "stopped-receipt.json"), "漂移");
      if (fault === "旧运行目录") mkdirSync(f.oldRuntime);
      if (fault === "新运行目录") mkdirSync(f.directory);
      if (fault === "额外文件") writeFileSync(join(f.newStopped, "extra.json"), "漂移");
      if (fault === "固定回执")
        f.ports.stoppedReceipt = { ...intent, stoppedReceiptSha256: "漂移" };
      assert.throws(f.assemble, /V2 运行核验失败/u);
      assert.deepEqual(f.calls, []);
    });
  }
});

void test("V2 实际绑定独占运行意图且两代宿主名册前后复验", () => {
  withFixture((f) => {
    const p = f.assemble();
    assert.deepEqual(p.recheck(), host);
    assert.deepEqual(f.calls, ["原容器", "名册", "宿主", "名册", "原容器"]);
    assert.throws(() => p.reserve({ ...intent, containerId: "漂移" }), /独占运行意图/u);
    p.reserve(intent);
    assert.deepEqual(readdirSync(f.directory), ["run-intent.json"]);
    assert.equal(
      readFileSync(join(f.directory, "run-intent.json"), "utf8"),
      JSON.stringify(intent) + "\n",
    );
    assert.throws(() => p.reserve(intent), /独占运行意图/u);
    assert.throws(() => f.assemble(), /运行证据目录已存在/u);
  });
});

void test("V2 宿主与原容器及名册拒绝，登记后漂移保留意图且不启动", () => {
  for (const fault of ["原容器", "名册", "宿主"]) {
    withFixture((f) => {
      assert.throws(() => f.assemble().recheck(), /漂移/u);
      assert.ok(
        !readdirSync(f.parent).includes("gateway-trust-native-capability-runtime-review-v2"),
      );
    }, fault);
  }
  withFixture((f) => {
    const p = f.assemble();
    p.recheck();
    assert.throws(() => p.reserve(intent), /宿主身份漂移/u);
    assert.deepEqual(readdirSync(f.directory), ["run-intent.json"]);
    assert.throws(() => p.run(started, false, 10000), /附着启动边界/u);
    assert.ok(!f.calls.includes(started.join(" ")));
  }, "末次宿主");
});

void test("V2 仅固定附着启动一次，拒绝额外命令、参数和提前启动", () => {
  withFixture((f) => {
    const p = f.assemble();
    assert.throws(() => p.run(started, false, 10000), /附着启动边界/u);
    p.reserve(intent);
    for (const args of [
      ["container", "start", "--attach", "其他"],
      [...started, "其他"],
      ["container", "exec", binding.containerId],
      ["container", "rm", binding.containerId],
    ]) {
      assert.throws(() => p.run(args, false, 10000), /命令边界|附着启动边界/u);
    }
    assert.throws(() => p.run(started, true, 10000), /附着启动边界/u);
    assert.throws(() => p.run(started, false, 30000), /附着启动边界/u);
    p.run(inspect, false, 30000);
    p.run(started, false, 10000);
    assert.throws(() => p.run(started, false, 10000), /附着启动边界/u);
    assert.equal(f.calls.filter((call) => call === started.join(" ")).length, 1);
  });
});

void test("V2 运行意图或停止态原件漂移拒绝启动并保留现场", () => {
  for (const fault of ["运行意图", "新回执", "旧回执", "额外文件"]) {
    withFixture((f) => {
      const p = f.assemble();
      p.reserve(intent);
      if (fault === "运行意图") writeFileSync(join(f.directory, "run-intent.json"), "漂移");
      if (fault === "新回执") writeFileSync(join(f.newStopped, "stopped-receipt.json"), "漂移");
      if (fault === "旧回执") writeFileSync(join(f.oldStopped, "stopped-receipt.json"), "漂移");
      if (fault === "额外文件") writeFileSync(join(f.directory, "extra.json"), "漂移");
      assert.throws(() => p.run(started, false, 10000), /漂移|名册/u);
      assert.ok(!f.calls.includes(started.join(" ")));
    });
  }
});

void test("V2 附着观察与最终回执独占写入且附着证据漂移禁止签发", () => {
  for (const fault of ["", "附着漂移", "额外文件"]) {
    withFixture((f) => {
      const p = f.assemble();
      p.reserve(intent);
      assert.throws(() => p.observe(intent), /附着观察身份或阶段/u);
      assert.throws(() => p.retain(intent), /运行回执身份或阶段/u);
      p.run(started, false, 10000);
      assert.throws(() => p.observe({ ...intent, containerId: "漂移" }), /附着观察身份或阶段/u);
      p.observe(intent);
      assert.throws(() => p.observe(intent), /附着观察身份或阶段/u);
      if (fault === "附着漂移") writeFileSync(join(f.directory, "attach-observation.json"), "漂移");
      if (fault === "额外文件") writeFileSync(join(f.directory, "extra.json"), "漂移");
      if (fault) {
        assert.throws(() => p.retain(intent), /漂移|名册/u);
        assert.ok(!readdirSync(f.directory).includes("runtime-receipt.json"));
      } else {
        p.recheck();
        p.retain(intent);
        assert.throws(() => p.retain(intent), /运行回执身份或阶段/u);
        assert.deepEqual(
          new Set(readdirSync(f.directory)),
          new Set(["attach-observation.json", "run-intent.json", "runtime-receipt.json"]),
        );
      }
    });
  }
});

void test("V2 共享运行及隔离模块导出实际脱敏异常类", async () => {
  const { RuntimeError, requireRuntimeConfirmation } =
    await import("./gateway-trust-db-native-capability-runtime.mjs");
  const { V2Error, requireV2Confirmation } =
    await import("./gateway-trust-db-native-capability-v2.mjs");
  assert.equal(typeof RuntimeError, "function");
  assert.equal(typeof V2Error, "function");
  assert.throws(() => requireRuntimeConfirmation([]), RuntimeError);
  assert.throws(() => requireV2Confirmation([]), V2Error);
});
