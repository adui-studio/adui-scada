import assert from "node:assert/strict";
import {
  existsSync,
  readFileSync,
  statSync,
  writeFileSync,
  unlinkSync,
  rmdirSync,
  renameSync,
} from "node:fs";
import { dirname, join } from "node:path";
import process from "node:process";
import test from "node:test";
import { createMqttLabFrame } from "../apps/mqtt-simulator/src/fixture.mjs";
import {
  createMqttLabMountProbeLease,
  createMqttLabGuardedSecretLease,
  runMqttLabSession,
} from "./docker-mqtt-lab-session.mjs";

const preflight = {
  status: "PREFLIGHT_PASS",
  serviceCount: 4,
  residualResources: false,
  brokerStarted: false,
  startupAdmitted: false,
};
const acl = {
  status: "PASS",
  anonymous: 135,
  wrongPassword: 134,
  gatewaySubscribe: 1,
  publisherSubscribe: 1,
  wildcardSubscribe: 135,
  gatewayPublish: 135,
  publisherOtherTopic: 135,
  authorizedPublish: 0,
  authorizedDeliveries: 1,
  unauthorizedDeliveries: 0,
  observationMs: 1000,
  cleanup: "CLOSED",
};
const publisherId = "12345678-1234-4123-8123-123456789abc";
const envelope = { mode: "SIMULATION", transport: "MQTT" };
const aclLog = JSON.stringify({ ...envelope, aclVerification: acl }) + "\n";
const gatewayLog =
  [
    ...Array.from({ length: 18 }, (_, index) => ({
      ...envelope,
      batch: {
        contractVersion: 1,
        sessionId: "mqtt-" + publisherId,
        batchSequence: index + 1,
        kind: index === 0 ? "snapshot" : "delta",
        samples: createMqttLabFrame(publisherId, index + 4).samples,
      },
    })),
    {
      ...envelope,
      verification: {
        status: "PASS",
        readCount: 18,
        sampleCount: 72,
        levelQualities: ["BAD", "GOOD", "UNCERTAIN"],
        runCode: "COMPLETED",
        cleanup: "CLOSED",
        quarantined: false,
        retries: 0,
      },
    },
  ]
    .map((record) => JSON.stringify(record))
    .join("\n") + "\n";

// 真实 Windows ACL 由显式专项验收；常规会话测试不启动系统权限子进程。
function createTestSecretLease() {
  return createMqttLabGuardedSecretLease({
    protectDirectory: () => undefined,
    verifyFile: () => undefined,
    assertComplete: () => undefined,
  });
}

function fixture(overrides = {}) {
  const calls = [];
  let paths;
  const step =
    (name, fallback) =>
    async (...args) => {
      calls.push(name);
      return (overrides[name] ?? fallback)(...args);
    };
  const port = {
    assertAdmission: step("admission", () => true),
    preflight: step("preflight", () => preflight),
    prepareAndVerifyIsolation: step("prepare", (nextPaths) => {
      paths = nextPaths;
      assert.ok(existsSync(paths.publisher) && existsSync(paths.gateway));
      return { verified: true, runningServices: [] };
    }),
    startBroker: step("broker", () => ({ ready: true, runningServices: ["mqtt-broker"] })),
    runAcl: step("acl", () => ({ exitCode: 0, oomKilled: false, stdout: aclLog })),
    retireAcl: step("retire", () => ({ probeRemoved: true, runningServices: ["mqtt-broker"] })),
    runAcquisition: step("acquire", () => ({
      gateway: { exitCode: 0, oomKilled: false, stdout: gatewayLog },
      publisher: { exitCode: 0, oomKilled: false },
      brokerRunning: true,
    })),
    cleanupOwnedResources: step("cleanup", () => {
      if (paths) assert.ok(existsSync(paths.publisher) && existsSync(paths.gateway));
      return { containers: 0, networks: 0, volumes: 0 };
    }),
  };
  return { port, calls, paths: () => paths };
}

function assertRemoved(paths) {
  assert.ok(paths);
  assert.equal(existsSync(paths.publisher), false);
  assert.equal(existsSync(paths.gateway), false);
  assert.equal(existsSync(dirname(paths.publisher)), false);
}

function assertFailures(expected) {
  return (error) => {
    assert.ok(error instanceof AggregateError);
    assert.deepEqual(
      error.errors.map((failure) => failure.message),
      expected,
    );
    return true;
  };
}

void test("MQTT 临时秘密按角色独立随机生成且仅回收本次目录", () => {
  const first = createTestSecretLease();
  const second = createTestSecretLease();
  try {
    assert.notEqual(dirname(first.paths.publisher), dirname(second.paths.publisher));
    const values = [
      first.paths.publisher,
      first.paths.gateway,
      second.paths.publisher,
      second.paths.gateway,
    ].map((path) => readFileSync(path, "utf8"));
    assert.ok(values.every((value) => /^[A-Za-z0-9_-]{43}$/u.test(value) && value.length === 43));
    assert.equal(new Set(values).size, 4);
    if (process.platform !== "win32") {
      assert.equal(statSync(dirname(first.paths.publisher)).mode & 0o777, 0o700);
      assert.equal(statSync(first.paths.publisher).mode & 0o777, 0o600);
      assert.equal(statSync(first.paths.gateway).mode & 0o777, 0o600);
    }
    first.release();
    first.release();
    assertRemoved(first.paths);
    assert.ok(existsSync(second.paths.publisher) && existsSync(second.paths.gateway));
  } finally {
    first.release();
    second.release();
  }
  assertRemoved(second.paths);
});

void test("MQTT 秘密回收不递归删除目录内的未知文件", () => {
  const lease = createTestSecretLease();
  const dir = dirname(lease.paths.publisher);
  const extra = join(dir, "unexpected");
  try {
    writeFileSync(extra, "保留", { flag: "wx" });
    assert.throws(lease.release, /回收未确认/u);
    assert.equal(existsSync(lease.paths.publisher), false);
    assert.equal(existsSync(lease.paths.gateway), false);
    assert.equal(readFileSync(extra, "utf8"), "保留");
  } finally {
    unlinkSync(extra);
    rmdirSync(dir);
  }
});

void test("MQTT 秘密文件身份变化时不删除替换对象", () => {
  const lease = createTestSecretLease();
  const dir = dirname(lease.paths.publisher);
  const original = join(dir, "original");
  renameSync(lease.paths.publisher, original);
  try {
    writeFileSync(lease.paths.publisher, "保留", { flag: "wx" });
    assert.throws(lease.release, /回收未确认/u);
    assert.equal(readFileSync(lease.paths.publisher, "utf8"), "保留");
    assert.equal(existsSync(original), true);
    assert.equal(existsSync(lease.paths.gateway), false);
  } finally {
    unlinkSync(lease.paths.publisher);
    unlinkSync(original);
    rmdirSync(dir);
  }
});

void test("MQTT 会话严格先准入、预检、隔离、ACL 退出，再采集与回收", async () => {
  const f = fixture();
  const result = await runMqttLabSession(f.port, createTestSecretLease);
  assert.deepEqual(result, {
    status: "SESSION_PASS",
    readCount: 18,
    sampleCount: 72,
    levelQualities: ["BAD", "GOOD", "UNCERTAIN"],
    resourcesReclaimed: true,
    secretsReclaimed: true,
  });
  assert.deepEqual(f.calls, [
    "admission",
    "preflight",
    "prepare",
    "broker",
    "acl",
    "retire",
    "acquire",
    "cleanup",
  ]);
  assertRemoved(f.paths());
});

void test("MQTT 未准入或预检失败不得准备资源或清理已有项目", async () => {
  for (const f of [
    fixture({ admission: () => false }),
    fixture({
      admission: () => {
        throw new Error("不应回显");
      },
    }),
    fixture({ preflight: () => ({ ...preflight, residualResources: true }) }),
  ]) {
    await assert.rejects(runMqttLabSession(f.port, createTestSecretLease), /会话未通过/u);
    assert.ok(f.calls.every((name) => name === "admission" || name === "preflight"));
    assert.equal(f.paths(), undefined);
  }
});

void test("MQTT 部分准备失败或隔离未确认时只执行本次资源回收", async () => {
  for (const fail of [
    () => {
      throw new Error("不应回显");
    },
    () => ({ verified: false, runningServices: [] }),
    () => ({ verified: true, runningServices: ["gateway"] }),
  ]) {
    let paths;
    const f = fixture({
      prepare: (nextPaths) => {
        paths = nextPaths;
        return fail();
      },
    });
    await assert.rejects(
      runMqttLabSession(f.port, createTestSecretLease),
      assertFailures(["MQTT 实验会话阶段失败：隔离资源准备"]),
    );
    assert.deepEqual(f.calls, ["admission", "preflight", "prepare", "cleanup"]);
    assertRemoved(paths);
  }
});

void test("MQTT Broker 未就绪、ACL 失败或探针未退出不得采集", async () => {
  for (const [overrides, stage] of [
    [{ broker: () => ({ ready: false, runningServices: ["mqtt-broker"] }) }, "Broker 就绪"],
    [{ acl: () => ({ exitCode: 1, oomKilled: false, stdout: aclLog }) }, "ACL 探针"],
    [{ acl: () => ({ exitCode: 0, oomKilled: true, stdout: aclLog }) }, "ACL 探针"],
    [
      {
        acl: () => ({
          exitCode: 0,
          oomKilled: false,
          stdout: JSON.stringify({
            ...envelope,
            aclVerification: { ...acl, unauthorizedDeliveries: 1 },
          }),
        }),
      },
      "ACL 探针",
    ],
    [
      { retire: () => ({ probeRemoved: false, runningServices: ["mqtt-broker", "acl-probe"] }) },
      "ACL 探针退出隔离",
    ],
  ]) {
    assert.ok(typeof stage === "string", "MQTT 实验测试阶段必须为文本");
    const f = fixture(overrides);
    await assert.rejects(
      runMqttLabSession(f.port, createTestSecretLease),
      assertFailures(["MQTT 实验会话阶段失败：" + stage]),
    );
    assert.equal(f.calls.includes("acquire"), false);
    assert.equal(f.calls.at(-1), "cleanup");
    assertRemoved(f.paths());
  }
});

void test("MQTT 采集必须具有真实退出结果和完整逐批证据", async () => {
  const valid = {
    gateway: { exitCode: 0, oomKilled: false, stdout: gatewayLog },
    publisher: { exitCode: 0, oomKilled: false },
    brokerRunning: true,
  };
  for (const patch of [
    { gateway: { ...valid.gateway, exitCode: 1 } },
    { gateway: { ...valid.gateway, oomKilled: true } },
    { gateway: { ...valid.gateway, stdout: gatewayLog.split("\n").at(-2) } },
    { publisher: { exitCode: 137, oomKilled: false } },
    { brokerRunning: false },
  ]) {
    const f = fixture({ acquire: () => ({ ...valid, ...patch }) });
    await assert.rejects(
      runMqttLabSession(f.port, createTestSecretLease),
      assertFailures(["MQTT 实验会话阶段失败：遥测采集"]),
    );
    assert.equal(f.calls.at(-1), "cleanup");
    assertRemoved(f.paths());
  }
});

void test("MQTT 成功采集后资源回收未确认仍不得报告通过", async () => {
  const f = fixture({ cleanup: () => ({ containers: 1, networks: 0, volumes: 0 }) });
  await assert.rejects(
    runMqttLabSession(f.port, createTestSecretLease),
    assertFailures(["MQTT 实验 Docker 资源回收未确认"]),
  );
  assertRemoved(f.paths());
});

void test("MQTT 原始故障与资源回收故障均保留固定脱敏诊断", async () => {
  const f = fixture({
    acl: () => {
      throw new Error("不应回显的原始错误");
    },
    cleanup: () => {
      throw new Error("不应回显的清理错误");
    },
  });
  await assert.rejects(
    runMqttLabSession(f.port, createTestSecretLease),
    assertFailures(["MQTT 实验会话阶段失败：ACL 探针", "MQTT 实验 Docker 资源回收未确认"]),
  );
  assertRemoved(f.paths());
});

void test("MQTT 停止态占位文件不能作为口令且使用独立租约", () => {
  const lease = createMqttLabMountProbeLease();
  try {
    const publisher = readFileSync(lease.paths.publisher, "utf8");
    const gateway = readFileSync(lease.paths.gateway, "utf8");
    assert.equal(publisher, "INVALID_MQTT_MOUNT_PROBE_PUBLISHER!");
    assert.equal(gateway, "INVALID_MQTT_MOUNT_PROBE_GATEWAY!");
    assert.ok(!/^[A-Za-z0-9_-]{43}$/u.test(publisher));
    assert.ok(!/^[A-Za-z0-9_-]{43}$/u.test(gateway));
  } finally {
    lease.release();
  }
  assertRemoved(lease.paths);
  lease.release();
});

void test("MQTT 会话必须在准入和预检之后创建凭据，权限失败不得操作 Docker 资源", async () => {
  const rejected = fixture({ admission: () => false });
  let leases = 0;
  const failLease = () => {
    leases += 1;
    throw new Error("原始权限错误不得回显");
  };
  await assert.rejects(runMqttLabSession(rejected.port, failLease), /会话未通过/u);
  assert.equal(leases, 0);
  const f = fixture();
  await assert.rejects(
    runMqttLabSession(f.port, failLease),
    assertFailures(["MQTT 实验会话阶段失败：临时凭据"]),
  );
  assert.equal(leases, 1);
  assert.deepEqual(f.calls, ["admission", "preflight"]);
});
