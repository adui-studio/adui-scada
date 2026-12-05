import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  MQTT_BROKER_IMAGE,
  MQTT_BROKER_MANIFEST,
  MQTT_BROKER_PLATFORM,
  reviewMqttBrokerImage,
  validateMqttBrokerIndex,
} from "./docker-mqtt-image-review.mjs";

function descriptor() {
  return {
    digest: MQTT_BROKER_MANIFEST,
    platform: { os: "linux", architecture: "amd64" },
  };
}

function index(manifests = [descriptor()]) {
  return JSON.stringify({
    schemaVersion: 2,
    mediaType: "application/vnd.oci.image.index.v1+json",
    manifests,
  });
}

function createRunner({
  architecture = "x86_64",
  raw = index(),
  versionStatus = 0,
  scan = { status: 0 },
} = {}) {
  const calls = [];
  const run = (args, showOutput, timeout) => {
    calls.push({ args, showOutput, timeout });
    if (args[0] === "info") return { status: 0, stdout: architecture };
    if (args[0] === "buildx") return { status: 0, stdout: raw };
    if (args[1] === "version") return { status: versionStatus, stdout: "" };
    if (args[1] === "cves") return scan;
    throw new Error("镜像审核不得调用其他 Docker 操作");
  };
  return { run, calls };
}

void test("MQTT 镜像审核与 Broker Dockerfile 使用同一固定索引摘要", () => {
  const dockerfile = readFileSync(
    new URL("../deploy/docker/Dockerfile.mqtt-broker-lab", import.meta.url),
    "utf8",
  );
  assert.ok(dockerfile.split(/\r?\n/u).includes("FROM " + MQTT_BROKER_IMAGE));
  assert.equal(validateMqttBrokerIndex(index()), MQTT_BROKER_MANIFEST);
});

void test("MQTT 镜像索引拒绝无效 JSON、非索引和错误平台", () => {
  for (const raw of [
    "{",
    "null",
    "{}",
    index([]),
    index([{ ...descriptor(), platform: { os: "linux", architecture: "arm64" } }]),
  ]) {
    assert.throws(() => validateMqttBrokerIndex(raw), /镜像索引|平台清单摘要/u);
  }
});

void test("MQTT 镜像索引拒绝重复目标平台和摘要变化", () => {
  assert.throws(() => validateMqttBrokerIndex(index([descriptor(), descriptor()])), /摘要不匹配/u);
  assert.throws(
    () => validateMqttBrokerIndex(index([{ ...descriptor(), digest: "sha256:" + "0".repeat(64) }])),
    /摘要不匹配/u,
  );
});

void test("MQTT 镜像审核只扫描固定平台清单且不创建任何容器", () => {
  const { run, calls } = createRunner();
  assert.deepEqual(reviewMqttBrokerImage(run), {
    status: "SCAN_NO_FINDINGS",
    image: MQTT_BROKER_IMAGE,
    platform: MQTT_BROKER_PLATFORM,
    manifest: MQTT_BROKER_MANIFEST,
    brokerStarted: false,
  });
  assert.deepEqual(calls, [
    { args: ["info", "--format", "{{.Architecture}}"], showOutput: false, timeout: 30000 },
    {
      args: ["buildx", "imagetools", "inspect", "--raw", MQTT_BROKER_IMAGE],
      showOutput: false,
      timeout: 60000,
    },
    { args: ["scout", "version"], showOutput: true, timeout: 30000 },
    {
      args: [
        "scout",
        "cves",
        "--exit-code",
        "--format",
        "packages",
        "--platform",
        MQTT_BROKER_PLATFORM,
        "registry://docker.io/library/eclipse-mosquitto@" + MQTT_BROKER_MANIFEST,
      ],
      showOutput: true,
      timeout: 300000,
    },
  ]);
});

void test("MQTT 镜像审核在架构或索引不匹配时不调用扫描器", () => {
  const wrongArchitecture = createRunner({ architecture: "aarch64" });
  assert.throws(() => reviewMqttBrokerImage(wrongArchitecture.run), /仅审核 Linux AMD64/u);
  assert.equal(wrongArchitecture.calls.length, 1);
  const wrongIndex = createRunner({ raw: index([]) });
  assert.throws(() => reviewMqttBrokerImage(wrongIndex.run), /摘要不匹配/u);
  assert.equal(wrongIndex.calls.length, 2);
});

void test("MQTT 镜像审核在扫描器不可用时阻断", () => {
  const { run, calls } = createRunner({ versionStatus: 1 });
  assert.throws(() => reviewMqttBrokerImage(run), /扫描器版本查询失败/u);
  assert.equal(calls.length, 3);
});

void test("MQTT 镜像扫描发现漏洞保留退出码二且不放行", () => {
  const { run } = createRunner({ scan: { status: 2 } });
  assert.throws(() => reviewMqttBrokerImage(run), {
    message: "MQTT Broker 镜像发现已知漏洞，禁止启动，须先评审处置",
    exitCode: 2,
  });
});

void test("MQTT 镜像扫描超时、异常或非零未知状态均拒绝成功", () => {
  for (const scan of [
    { status: null },
    { status: 1 },
    { status: 0, error: new Error("测试扫描器异常") },
    { status: 2, error: new Error("测试扫描器超时") },
  ]) {
    const { run } = createRunner({ scan });
    assert.throws(() => reviewMqttBrokerImage(run), /扫描未完成/u);
  }
});
