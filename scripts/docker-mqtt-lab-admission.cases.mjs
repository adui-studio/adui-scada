import assert from "node:assert/strict";
import { test } from "node:test";
import {
  assertAdmissionReviewConfirmation,
  assertMqttBrokerStartupAdmission,
  reviewLocalMqttBrokerAdmission,
} from "./docker-mqtt-lab-admission.mjs";
import {
  MQTT_BROKER_IMAGE,
  MQTT_BROKER_MANIFEST,
  MQTT_BROKER_PLATFORM,
} from "./docker-mqtt-image-review.mjs";

const LOCAL_IMAGE = "adui-scada-mqtt-lab/broker:local";
const IMAGE_ID =
  "sha256:f1aaf11dabef92f8719302e4fedfff6eb85a497ef98740638f87ddf9e2323b42";
const LAYER_ID = "sha256:" + "b".repeat(64);

function fixture(
  image = {
    Id: IMAGE_ID,
    Os: "linux",
    Architecture: "amd64",
    RepoTags: [LOCAL_IMAGE],
    Config: {
      User: "1883:1883",
      Entrypoint: ["/bin/sh", "/mosquitto/config/scada-mqtt-start.sh"],
      Cmd: [],
    },
    RootFS: { Type: "layers", Layers: [LAYER_ID] },
  },
) {
  const calls = [];
  const run = (args, showOutput, timeout) => {
    calls.push(args);
    assert.equal(showOutput, false);
    assert.equal(timeout, 30000);
    if (isArchitectureQuery(args)) return { status: 0, stdout: "x86_64\n" };
    assert.deepEqual(args, ["image", "inspect", LOCAL_IMAGE]);
    return { status: 0, stdout: JSON.stringify([image]) };
  };
  return { calls, run, image };
}

function isArchitectureQuery(args) {
  return args[0] === "info" && args[1] === "--format" && args[2] === "{{.Architecture}}";
}

void test("MQTT 准入核查只允许 Windows 唯一显式确认", () => {
  assert.doesNotThrow(() =>
    assertAdmissionReviewConfirmation(["--confirm-admission-review"], "win32"),
  );
  for (const args of [[], ["--confirm-admission-review", "--start"], ["--start"]]) {
    assert.throws(
      () => assertAdmissionReviewConfirmation(args, "win32"),
      /必须在 Windows 显式确认/u,
    );
  }
  assert.throws(
    () => assertAdmissionReviewConfirmation(["--confirm-admission-review"], "linux"),
    /必须在 Windows 显式确认/u,
  );
});

void test("MQTT 准入核查识别已接受的固定镜像风险但不允许启动", () => {
  const f = fixture();
  const result = reviewLocalMqttBrokerAdmission((...args) => f.run(...args));
  assert.deepEqual(f.calls, [
    ["info", "--format", "{{.Architecture}}"],
    ["image", "inspect", LOCAL_IMAGE],
  ]);
  assert.deepEqual(result, {
    status: "ADMISSION_BLOCKED",
    localImageId: IMAGE_ID,
    configuredBaseImage: MQTT_BROKER_IMAGE,
    configuredPlatformManifest: MQTT_BROKER_MANIFEST,
    platform: MQTT_BROKER_PLATFORM,
    registeredRiskCount: 22,
    riskRegisterDate: "2026-12-05",
    riskAccepted: true,
    acceptedRiskCount: 22,
    riskAcceptanceImageId: IMAGE_ID,
    blockingReasons: [
      "LOCAL_BUILD_PROVENANCE_UNVERIFIED",
      "SBOM_LICENSE_REVIEW_MISSING",
      "SINGLE_SESSION_APPROVAL_MISSING",
      "BROKER_START_GATE_CLOSED",
    ],
    localIdentityVerified: true,
    buildProvenanceVerified: false,
    sbomLicenseReviewed: false,
    scanPerformed: false,
    brokerStarted: false,
    startupAdmitted: false,
  });
  assert.ok(Object.isFrozen(result) && Object.isFrozen(result.blockingReasons));
});

void test("MQTT 本地镜像变化不得继承已接受风险", () => {
  const { image } = fixture();
  const f = fixture({ ...image, Id: "sha256:" + "a".repeat(64) });
  const result = reviewLocalMqttBrokerAdmission((...args) => f.run(...args));
  assert.equal(result.riskAccepted, false);
  assert.equal(result.acceptedRiskCount, 0);
  assert.equal(result.riskAcceptanceImageId, IMAGE_ID);
  assert.equal(result.registeredRiskCount, 22);
  assert.deepEqual(result.blockingReasons, [
    "RISK_ACCEPTANCE_IMAGE_MISMATCH",
    "LOCAL_BUILD_PROVENANCE_UNVERIFIED",
    "SBOM_LICENSE_REVIEW_MISSING",
    "SINGLE_SESSION_APPROVAL_MISSING",
    "BROKER_START_GATE_CLOSED",
  ]);
  assert.equal(result.startupAdmitted, false);
  assert.ok(Object.isFrozen(result.blockingReasons));
});

void test("MQTT 准入核查非 AMD64 引擎不得继续查询镜像", () => {
  let calls = 0;
  assert.throws(
    () =>
      reviewLocalMqttBrokerAdmission(() => {
        calls++;
        return { status: 0, stdout: "arm64" };
      }),
    /仅允许 Linux AMD64/u,
  );
  assert.equal(calls, 1);
});

void test("MQTT 准入核查命令异常和超限输出拒绝且不回显原始数据", () => {
  const replies = [
    { status: 1, stdout: "PRIVATE_DATA" },
    { status: 0, stdout: "PRIVATE_DATA".repeat(100000) },
    { status: 0, stdout: "x86_64", error: new Error("PRIVATE_DATA") },
  ];
  for (const reply of replies) {
    assert.throws(() => reviewLocalMqttBrokerAdmission(() => reply), {
      message: "MQTT Broker 准入核查引擎架构查询失败",
    });
  }
  assert.throws(
    () =>
      reviewLocalMqttBrokerAdmission(() => {
        throw new Error("PRIVATE_DATA");
      }),
    { message: "MQTT Broker 准入核查引擎架构查询失败" },
  );
});

void test("MQTT 准入核查区分镜像查询失败与 JSON 及数量错误", () => {
  const cases = [
    {
      reply: { status: 1, stdout: "PRIVATE_DATA" },
      message: "MQTT Broker 准入核查本地镜像查询失败",
    },
    {
      reply: { status: 0, stdout: "PRIVATE_DATA" },
      message: "MQTT Broker 准入核查镜像证据格式无效",
    },
    { reply: { status: 0, stdout: "[]" }, message: "MQTT Broker 准入核查镜像证据数量无效" },
    { reply: { status: 0, stdout: "[{},{}]" }, message: "MQTT Broker 准入核查镜像证据数量无效" },
  ];
  for (const item of cases) {
    assert.throws(
      () =>
        reviewLocalMqttBrokerAdmission((args) =>
          isArchitectureQuery(args) ? { status: 0, stdout: "amd64" } : item.reply,
        ),
      { message: item.message },
    );
  }
});

void test("MQTT 准入核查拒绝错误镜像身份、入口、运行用户及层证据", () => {
  const { image } = fixture();
  for (const changed of [
    { ...image, Id: "sha256:invalid" },
    { ...image, Os: "windows" },
    { ...image, Architecture: "arm64" },
    { ...image, RepoTags: ["foreign:local"] },
    { ...image, Config: { ...image.Config, User: "root" } },
    { ...image, Config: { ...image.Config, Entrypoint: ["/bin/sh"] } },
    { ...image, Config: { ...image.Config, Cmd: ["--start"] } },
    { ...image, RootFS: { Type: "layers", Layers: [] } },
    { ...image, RootFS: { Type: "layers", Layers: ["invalid"] } },
  ]) {
    const f = fixture(changed);
    assert.throws(
      () => reviewLocalMqttBrokerAdmission((...args) => f.run(...args)),
      /本地镜像身份或配置不一致/u,
    );
  }
});

void test("MQTT 准入核查允许空命令的等价镜像表示但不放行启动", () => {
  const { image } = fixture();
  const f = fixture({ ...image, Config: { ...image.Config, Cmd: null } });
  assert.equal(reviewLocalMqttBrokerAdmission((...args) => f.run(...args)).startupAdmitted, false);
  assert.throws(() => assertMqttBrokerStartupAdmission(), /尚未取得独立单次实验启动授权/u);
});
