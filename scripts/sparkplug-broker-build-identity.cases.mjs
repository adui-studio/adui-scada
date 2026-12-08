import assert from "node:assert/strict";
import { test } from "node:test";
import {
  readSparkplugBuildIdentity,
  verifySparkplugBaseImage,
  verifySparkplugBuildImage,
} from "./sparkplug-broker-build-identity.mjs";

const sha = (character) => `sha256:${character.repeat(64)}`;
const manifestType = "application/vnd.oci.image.manifest.v1+json";
const indexType = "application/vnd.oci.image.index.v1+json";
const baseManifest = "sha256:540a2213eec76caba2ed5ec727034267a0537c98e94d0d469003f5db909fee72";
const baseConfig = "sha256:c0354c31371187cc74d3db319eb0d02e4fe5e748a5a680baab9897e1b9e47762";
const configDigest = sha("a");
const targetDigest = sha("b");
const baseLayers = ["1", "2", "3", "4", "5"].map(sha);
const baseClassic = {
  Id: baseConfig,
  Os: "linux",
  Architecture: "amd64",
  RootFS: { Type: "layers", Layers: baseLayers },
};
const baseContainerd = {
  ...baseClassic,
  Id: baseManifest,
  Descriptor: { digest: baseManifest, mediaType: manifestType, size: 2048 },
};
const descriptor = {
  digest: targetDigest,
  mediaType: manifestType,
  size: 1024,
  annotations: { "config.digest": configDigest },
};
const report = {
  "containerimage.config.digest": configDigest,
  "containerimage.digest": targetDigest,
  "containerimage.descriptor": descriptor,
};
const candidateClassic = {
  ...baseClassic,
  Id: configDigest,
  RootFS: { Type: "layers", Layers: [...baseLayers, sha("6")] },
  Config: {
    User: "10000:10000",
    WorkingDir: "/opt/hivemq",
    Labels: { "org.adui.scada.scope": "sparkplug-nonproduction-lab" },
    Entrypoint: ["/bin/false"],
  },
};
const candidateContainerd = {
  ...candidateClassic,
  Id: targetDigest,
  Descriptor: descriptor,
};

void test("Sparkplug 传统镜像存储以固定配置摘要识别基础镜像", () => {
  assert.equal(verifySparkplugBaseImage(baseClassic), "CONFIG_DIGEST");
  const identity = readSparkplugBuildIdentity(baseClassic, report);
  assert.equal(identity.imageIdKind, "CONFIG_DIGEST");
  assert.equal(identity.imageId, configDigest);
  assert.equal(identity.imageTargetDigest, targetDigest);
  const verified = verifySparkplugBuildImage(baseClassic, candidateClassic, report);
  assert.equal(verified.imageId, configDigest);
  assert.equal(verified.baseImageId, baseConfig);
  assert.equal(verified.baseConfigDigest, baseConfig);
  assert.equal(verified.baseManifestDigest, baseManifest);
  assert.equal(verified.baseLayers, 5);
  assert.equal(verified.addedLayers, 1);
});

void test("Sparkplug containerd 镜像存储以固定目标描述符识别基础镜像", () => {
  assert.equal(verifySparkplugBaseImage(baseContainerd), "TARGET_DESCRIPTOR");
  const identity = readSparkplugBuildIdentity(baseContainerd, report);
  assert.equal(identity.imageIdKind, "TARGET_DESCRIPTOR");
  assert.equal(identity.imageId, targetDigest);
  assert.equal(identity.imageConfigDigest, configDigest);
  const verified = verifySparkplugBuildImage(baseContainerd, candidateContainerd, report);
  assert.equal(verified.imageId, targetDigest);
  assert.equal(verified.baseImageId, baseManifest);
  assert.equal(verified.baseConfigDigest, baseConfig);
  assert.equal(verified.baseLayers, 5);
  assert.equal(verified.addedLayers, 1);
});

void test("Sparkplug 基础镜像身份拒绝摘要、描述符、平台及层数漂移", () => {
  for (const image of [
    { ...baseClassic, Id: sha("c") },
    { ...baseClassic, Descriptor: { digest: baseManifest, mediaType: manifestType, size: 2048 } },
    { ...baseContainerd, Id: baseConfig },
    { ...baseContainerd, Descriptor: { ...baseContainerd.Descriptor, digest: sha("c") } },
    { ...baseContainerd, Descriptor: { ...baseContainerd.Descriptor, mediaType: indexType } },
    { ...baseContainerd, Descriptor: { ...baseContainerd.Descriptor, size: 0 } },
    { ...baseContainerd, RootFS: { Type: "layers", Layers: baseLayers.slice(1) } },
    { ...baseContainerd, Architecture: "arm64" },
  ]) {
    assert.throws(
      () => verifySparkplugBaseImage(image),
      /固定基础镜像身份不匹配|本地镜像身份结构无效/u,
    );
  }
});

void test("Sparkplug 构建元数据拒绝缺失或不一致的配置、目标及描述符", () => {
  for (const metadata of [
    { ...report, "containerimage.config.digest": null },
    { "containerimage.config.digest": configDigest, "containerimage.descriptor": descriptor },
    { ...report, "containerimage.config.digest": "无效摘要" },
    { ...report, "containerimage.digest": sha("c") },
    { ...report, "containerimage.descriptor": { ...descriptor, size: -1 } },
    {
      ...report,
      "containerimage.descriptor": {
        ...descriptor,
        annotations: { "config.digest": sha("c") },
      },
    },
  ]) {
    assert.throws(
      () => readSparkplugBuildIdentity(baseContainerd, metadata),
      /构建报告镜像标识或描述符无效/u,
    );
  }
});

void test("Sparkplug containerd 单平台清单兼容 Buildx 主动省略配置摘要", () => {
  for (const target of [
    descriptor,
    { digest: targetDigest, mediaType: manifestType, size: 1024 },
  ]) {
    const metadata = {
      "containerimage.digest": targetDigest,
      "containerimage.descriptor": target,
    };
    const identity = verifySparkplugBuildImage(
      baseContainerd,
      { ...candidateContainerd, Descriptor: target },
      metadata,
    );
    assert.equal(identity.imageId, targetDigest);
    assert.equal(identity.imageConfigDigest, null);
    assert.equal(identity.imageTargetDigest, targetDigest);
    assert.throws(() => readSparkplugBuildIdentity(baseClassic, metadata), /传统存储缺少配置摘要/u);
  }
});

void test("Sparkplug containerd 索引无需虚构配置摘要且仍精确绑定本地目标", () => {
  const target = { digest: targetDigest, mediaType: indexType, size: 2048 };
  const metadata = {
    "containerimage.digest": targetDigest,
    "containerimage.descriptor": target,
  };
  const image = { ...candidateContainerd, Descriptor: target };
  const identity = verifySparkplugBuildImage(baseContainerd, image, metadata);
  assert.equal(identity.imageIdKind, "TARGET_DESCRIPTOR");
  assert.equal(identity.imageConfigDigest, null);
  assert.equal(identity.imageTargetDigest, targetDigest);
  assert.throws(
    () => verifySparkplugBuildImage(baseContainerd, { ...image, Id: configDigest }, metadata),
    /本地镜像 ID 或目标描述符/u,
  );
  assert.throws(
    () => verifySparkplugBuildImage(baseContainerd, candidateContainerd, metadata),
    /本地镜像 ID 或目标描述符/u,
  );
  assert.throws(() => readSparkplugBuildIdentity(baseClassic, metadata), /传统存储缺少配置摘要/u);
});

void test("Sparkplug 构建元数据缺失与显式非法字段分开诊断且不回显原文", () => {
  const metadata = {
    "containerimage.digest": targetDigest,
    "containerimage.descriptor": descriptor,
  };
  for (const [value, reason] of [
    [null, "报告结构无效"],
    [{}, "目标摘要缺失或格式无效"],
    [{ ...metadata, "containerimage.digest": "外部敏感诊断" }, "目标摘要缺失或格式无效"],
    [{ "containerimage.digest": targetDigest }, "目标描述符缺失或不匹配"],
    [{ ...metadata, "containerimage.config.digest": null }, "配置摘要格式无效"],
    [{ ...metadata, "containerimage.config.digest": undefined }, "配置摘要格式无效"],
    [{ ...metadata, "containerimage.config.digest": "外部敏感诊断" }, "配置摘要格式无效"],
    [
      { ...metadata, "containerimage.descriptor": { ...descriptor, annotations: null } },
      "描述符注解结构无效",
    ],
    [
      {
        ...metadata,
        "containerimage.descriptor": {
          ...descriptor,
          annotations: { "config.digest": "外部敏感诊断" },
        },
      },
      "配置摘要注解无效或不匹配",
    ],
    [{ ...report, "containerimage.config.digest": sha("c") }, "配置摘要注解无效或不匹配"],
  ]) {
    assert.ok(typeof reason === "string");
    assert.throws(() => readSparkplugBuildIdentity(baseContainerd, value), {
      message: `Sparkplug 构建报告镜像标识或描述符无效：${reason}`,
    });
  }
});

void test("Sparkplug 传统镜像存储拒绝容器描述符与候选身份漂移", () => {
  assert.throws(
    () => verifySparkplugBuildImage(baseClassic, { ...candidateClassic, Id: targetDigest }, report),
    /来源或禁止启动配置不匹配/u,
  );
  assert.throws(
    () =>
      verifySparkplugBuildImage(
        baseClassic,
        { ...candidateClassic, Descriptor: descriptor },
        report,
      ),
    /来源或禁止启动配置不匹配/u,
  );
});

void test("Sparkplug containerd 镜像存储拒绝候选描述符及本地身份漂移", () => {
  for (const image of [
    { ...candidateContainerd, Id: configDigest },
    { ...candidateContainerd, Descriptor: undefined },
    { ...candidateContainerd, Descriptor: { ...descriptor, digest: sha("c") } },
    { ...candidateContainerd, Descriptor: { ...descriptor, size: 2048 } },
    { ...candidateContainerd, Descriptor: { ...descriptor, mediaType: indexType } },
  ]) {
    assert.throws(
      () => verifySparkplugBuildImage(baseContainerd, image, report),
      /来源或禁止启动配置不匹配/u,
    );
  }
});

void test("Sparkplug 候选镜像拒绝权限、入口、命令、卷、端口及基础层漂移", () => {
  for (const patch of [
    { User: "root" },
    { Entrypoint: ["java"] },
    { Cmd: ["任意命令"] },
    { Volumes: { "/data": {} } },
    { ExposedPorts: { "1883/tcp": {} } },
    { ExposedPorts: "" },
  ]) {
    assert.throws(
      () =>
        verifySparkplugBuildImage(
          baseContainerd,
          { ...candidateContainerd, Config: { ...candidateContainerd.Config, ...patch } },
          report,
        ),
      /来源或禁止启动配置不匹配/u,
    );
  }
  assert.throws(
    () =>
      verifySparkplugBuildImage(
        baseContainerd,
        {
          ...candidateContainerd,
          RootFS: { Type: "layers", Layers: [sha("c"), ...baseLayers.slice(1), sha("6")] },
        },
        report,
      ),
    /来源或禁止启动配置不匹配/u,
  );
});

void test("Sparkplug 固定基础镜像诊断仅输出已校验摘要，不回显外部内容", () => {
  const invalid = {
    ...baseContainerd,
    Descriptor: { ...baseContainerd.Descriptor, digest: "外部敏感诊断" },
  };
  assert.throws(() => verifySparkplugBaseImage(invalid), {
    message: `Sparkplug 固定基础镜像身份不匹配：本地 ID=${baseManifest}，描述符=无有效摘要，层数=5`,
  });
});
