import assert from "node:assert/strict";
import { test } from "node:test";
import { collectMqttBrokerEvidence } from "./docker-mqtt-lab-evidence.mjs";

const id = "sha256:f1aaf11dabef92f8719302e4fedfff6eb85a497ef98740638f87ddf9e2323b42";
const manifest = "sha256:339bc867f81aff6a22c106563858b2b52612b38e4aa783d8a8e018202168d984";
const admission = {
  riskAccepted: true,
  localImageId: id,
  riskAcceptanceImageId: id,
  configuredPlatformManifest: manifest,
  platform: "linux/amd64",
  startupAdmitted: false,
};
const digest = (letter) => "sha256:" + letter.repeat(64);
const base = {
  os: "linux",
  architecture: "amd64",
  rootfs: { type: "layers", diff_ids: [digest("a"), digest("b")] },
};
const image = [
  {
    Id: id,
    Os: "linux",
    Architecture: "amd64",
    RootFS: {
      Type: "layers",
      Layers: [...base.rootfs.diff_ids, digest("c"), digest("d"), digest("e")],
    },
  },
];
const sbom = {
  spdxVersion: "SPDX-2.3",
  packages: [
    {
      name: "mosquitto",
      versionInfo: "2.1.4",
      licenseDeclared: "EPL-2.0 OR BSD-3-Clause",
      licenseConcluded: "NOASSERTION",
    },
    { name: "alpine", licenseDeclared: "NOASSERTION" },
  ],
};
function fixture(replies = [image, base, sbom]) {
  const calls = [];
  const run = (args, show, timeout) => {
    assert.equal(show, false);
    assert.ok([30000, 60000, 120000].includes(timeout));
    calls.push(args);
    return { status: 0, stdout: JSON.stringify(replies[calls.length - 1]) };
  };
  return { calls, run };
}

void test("MQTT 只读取证校验固定层链和许可证缺失，不准入启动", () => {
  const f = fixture();
  const result = collectMqttBrokerEvidence((...args) => f.run(...args), admission);
  assert.deepEqual(f.calls, [
    ["image", "inspect", id],
    [
      "buildx",
      "imagetools",
      "inspect",
      "docker.io/library/eclipse-mosquitto@" + manifest,
      "--format",
      "{{json .Image}}",
    ],
    ["scout", "sbom", "--format", "spdx", "--platform", "linux/amd64", "local://" + id],
  ]);
  assert.equal(result.baseLayerCount, 2);
  assert.equal(result.additionalLayerCount, 3);
  assert.equal(result.packageCount, 2);
  assert.equal(result.missingLicenseCount, 1);
  assert.equal(result.packages[1].version, null);
  assert.match(result.sbomSha256, /^[a-f0-9]{64}$/u);
  assert.equal(result.buildProvenanceVerified, false);
  assert.equal(result.sbomLicenseReviewed, false);
  assert.equal(result.scanPerformed, false);
  assert.equal(result.startupAdmitted, false);
});

void test("MQTT 镜像身份变化不执行命令", () => {
  const f = fixture();
  for (const changed of [
    { ...admission, riskAccepted: false },
    { ...admission, localImageId: digest("f") },
    { ...admission, configuredPlatformManifest: digest("f") },
    { ...admission, startupAdmitted: true },
  ]) {
    assert.throws(
      () => collectMqttBrokerEvidence((...args) => f.run(...args), changed),
      /固定镜像/u,
    );
  }
  assert.equal(f.calls.length, 0);
});

void test("MQTT 基础层不一致或额外层不生成 SBOM", () => {
  for (const changed of [
    [digest("f"), ...image[0].RootFS.Layers.slice(1)],
    [...image[0].RootFS.Layers, digest("f")],
  ]) {
    const f = fixture([[{ ...image[0], RootFS: { Type: "layers", Layers: changed } }], base, sbom]);
    assert.throws(() => collectMqttBrokerEvidence((...args) => f.run(...args), admission), /COPY/u);
    assert.equal(f.calls.length, 2);
  }
});

void test("MQTT 证据错误与非零退出拒绝且不回显原始数据", () => {
  for (const reply of [
    { status: 1, stdout: "PRIVATE_DATA" },
    { status: 0, stdout: "PRIVATE_DATA" },
    { status: 0, stdout: "x".repeat(1024 * 1024 + 1) },
  ]) {
    assert.throws(
      () => collectMqttBrokerEvidence(() => reply, admission),
      (error) => !error.message.includes("PRIVATE_DATA"),
    );
  }
  for (const invalid of [
    { spdxVersion: "SPDX-2.3", packages: [] },
    { spdxVersion: "SPDX-2.3", packages: [{ name: "bad\nname" }] },
  ]) {
    const f = fixture([image, base, invalid]);
    assert.throws(() => collectMqttBrokerEvidence((...args) => f.run(...args), admission), /SPDX/u);
  }
});
