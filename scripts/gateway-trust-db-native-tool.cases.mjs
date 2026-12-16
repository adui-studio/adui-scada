import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import {
  buildGatewayTrustNativeToolStoppedArgs,
  gatewayTrustNativeToolStoppedLimits,
  reviewGatewayTrustNativeToolBuildOutput,
  reviewGatewayTrustNativeToolImage,
  reviewGatewayTrustNativeToolSnapshot,
  reviewGatewayTrustNativeToolStopped,
  verifyGatewayTrustNativeToolLocalImage,
} from "./gateway-trust-db-native-tool.mjs";

const manifestType = "application/vnd.oci.image.manifest.v1+json";
const indexType = "application/vnd.oci.image.index.v1+json";
const configType = "application/vnd.oci.image.config.v1+json";
const dbId = "a".repeat(64);
const toolId = "b".repeat(64);
const creationId = "c".repeat(32);
const encode = (value) => Buffer.from(JSON.stringify(value), "utf8");
const digest = (bytes) => "sha256:" + createHash("sha256").update(bytes).digest("hex");
const descriptor = (mediaType, bytes) => ({ mediaType, digest: digest(bytes), size: bytes.length });
const deny = (action, reason) =>
  assert.throws(action, { name: "Error", message: "可信采集原生工具审核失败：" + reason });

function fixture(mode = "manifest", changeConfig = (_config) => {}) {
  const config = {
    os: "linux",
    architecture: "amd64",
    rootfs: { type: "layers", diff_ids: ["sha256:" + "1".repeat(64)] },
    config: {
      User: "10000:10000",
      WorkingDir: "/workspace",
      Entrypoint: ["/bin/false"],
      Cmd: null,
      Labels: { "org.adui.scada.scope": "gateway-trust-native-tool" },
      Env: [
        "PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin",
        "NODE_VERSION=24.18.0",
        "HOME=/tmp",
      ],
    },
  };
  changeConfig(config);
  const configRaw = encode(config);
  const manifest = {
    schemaVersion: 2,
    mediaType: manifestType,
    config: descriptor(configType, configRaw),
    layers: [descriptor("application/vnd.oci.image.layer.v1.tar+gzip", Buffer.from("合成层"))],
  };
  const manifestRaw = encode(manifest);
  const index = {
    schemaVersion: 2,
    mediaType: indexType,
    manifests: [
      {
        ...descriptor(manifestType, manifestRaw),
        platform: { os: "linux", architecture: "amd64" },
      },
      {
        ...descriptor(manifestType, Buffer.from("合成证明")),
        platform: { os: "unknown", architecture: "unknown" },
        annotations: {
          "vnd.docker.reference.type": "attestation-manifest",
          "vnd.docker.reference.digest": digest(manifestRaw),
        },
      },
    ],
  };
  const indexRaw = mode === "index" ? encode(index) : undefined;
  const target = indexRaw ? descriptor(indexType, indexRaw) : descriptor(manifestType, manifestRaw);
  const inspect = {
    Id: mode === "legacy" ? digest(configRaw) : target.digest,
    Descriptor: mode === "legacy" ? null : target,
    Os: config.os,
    Architecture: config.architecture,
    RootFS: { Type: "layers", Layers: config.rootfs.diff_ids },
    Config: structuredClone(config.config),
  };
  const review = () =>
    reviewGatewayTrustNativeToolImage(manifestRaw, configRaw, encode(inspect), indexRaw);
  return { config, configRaw, manifest, manifestRaw, index, indexRaw, inspect, review };
}

function stopped() {
  const f = fixture();
  const image = f.review();
  const expected = { databaseId: dbId, toolId, creationId };
  const roster = {
    projectContainerIds: [toolId, dbId],
    creationContainerIds: [dbId, toolId],
    databaseNameIds: [dbId],
    toolNameIds: [toolId],
    networkMemberIds: [dbId],
    volumeReferenceIds: [dbId],
  };
  const tool = {
    Id: toolId,
    Name: "/adui-scada-gateway-trust-native-tool",
    Image: image.imageId,
    RestartCount: 0,
    Path: "/usr/local/bin/node",
    Args: ["/workspace/native-entry.mjs"],
    Config: {
      ...structuredClone(f.config.config),
      Entrypoint: ["/usr/local/bin/node"],
      Cmd: ["/workspace/native-entry.mjs"],
      OpenStdin: true,
      StdinOnce: true,
      Tty: false,
      AttachStdin: true,
      AttachStdout: true,
      AttachStderr: true,
      Labels: {
        ...f.config.config.Labels,
        "com.docker.compose.project": "adui-scada-gateway-trust-lab",
        "com.docker.compose.service": "native-tool",
        "com.adui-studio.gateway-trust.creation": creationId,
      },
    },
    State: {
      Status: "created",
      Running: false,
      Paused: false,
      Restarting: false,
      Dead: false,
      OOMKilled: false,
      Error: "",
      ExitCode: 0,
      Pid: 0,
      StartedAt: "0001-01-01T00:00:00Z",
      FinishedAt: "0001-01-01T00:00:00Z",
    },
    HostConfig: {
      NetworkMode: "container:" + dbId,
      PublishAllPorts: false,
      ReadonlyRootfs: true,
      Privileged: false,
      PidMode: "",
      IpcMode: "private",
      UTSMode: "",
      UsernsMode: "",
      CapDrop: ["ALL"],
      SecurityOpt: ["no-new-privileges=true"],
      RestartPolicy: { Name: "no", MaximumRetryCount: 0 },
      AutoRemove: false,
      LogConfig: { Type: "none", Config: {} },
      CgroupnsMode: "private",
      Runtime: "runc",
      Memory: 268435456,
      MemorySwap: 268435456,
      NanoCpus: 1000000000,
      PidsLimit: 64,
      ShmSize: 16777216,
      OomKillDisable: false,
      Init: false,
      Tmpfs: { "/tmp": "rw,noexec,nosuid,nodev,size=67108864,mode=0700,uid=10000,gid=10000" },
    },
    NetworkSettings: { Networks: {}, Ports: {} },
    Mounts: [],
  };
  const review = () => reviewGatewayTrustNativeToolStopped(image, expected, roster, encode(tool));
  return { image, expected, roster, tool, review };
}

void test("按实际原始字节摘要区分传统存储、平台清单和目标索引", () => {
  for (const mode of ["legacy", "manifest", "index"]) {
    const f = fixture(mode);
    const report = f.review();
    assert.equal(report.imageId, f.inspect.Id);
    assert.equal(report.imageIdKind, mode === "legacy" ? "CONFIG_DIGEST" : "TARGET_DESCRIPTOR");
    assert.equal(report.manifestDigest, digest(f.manifestRaw));
    assert.equal(report.configDigest, digest(f.configRaw));
    assert.equal(report.targetDigest, digest(f.indexRaw ?? f.manifestRaw));
    assert.equal(report.layerCount, 1);
    assert.equal(report.imageContentVerified, false);
    assert.equal(report.imageSecurityVerified, false);
    assert.equal(report.toolImageApproved, false);
    assert.equal(report.startupAdmitted, false);
    assert.equal(report.productionAdmitted, false);
    assert.equal(Object.isFrozen(report), true);
  }
});

void test("拒绝错误摘要、大小、存储形态和额外平台", () => {
  const f = fixture();
  deny(
    () =>
      reviewGatewayTrustNativeToolImage(
        f.manifestRaw,
        Buffer.concat([f.configRaw, Buffer.from(" ")]),
        encode(f.inspect),
      ),
    "清单和配置绑定",
  );
  f.inspect.Descriptor.size++;
  deny(f.review, "本地镜像身份");
  const g = fixture("index");
  g.index.manifests.push({
    ...g.index.manifests[0],
    platform: { os: "linux", architecture: "arm64" },
  });
  deny(
    () =>
      reviewGatewayTrustNativeToolImage(
        g.manifestRaw,
        g.configRaw,
        encode(g.inspect),
        encode(g.index),
      ),
    "目标索引平台绑定",
  );
  const h = fixture("legacy");
  deny(
    () =>
      reviewGatewayTrustNativeToolImage(
        h.manifestRaw,
        h.configRaw,
        encode(h.inspect),
        encode(h.index),
      ),
    "本地镜像身份",
  );
  const i = fixture("index");
  const attestation = i.index.manifests[1];
  assert.ok("annotations" in attestation);
  attestation.annotations["vnd.docker.reference.digest"] = "sha256:" + "0".repeat(64);
  deny(
    () =>
      reviewGatewayTrustNativeToolImage(
        i.manifestRaw,
        i.configRaw,
        encode(i.inspect),
        encode(i.index),
      ),
    "目标索引平台绑定",
  );
});

void test("拒绝非法元数据编码和结构以及未绑定的文件系统层", () => {
  const f = fixture();
  for (const raw of [Buffer.alloc(0), Buffer.alloc(2 * 1024 * 1024 + 1)]) {
    deny(
      () => reviewGatewayTrustNativeToolImage(raw, f.configRaw, encode(f.inspect)),
      "元数据字节范围",
    );
  }
  deny(
    () => reviewGatewayTrustNativeToolImage(Buffer.from([0xff]), f.configRaw, encode(f.inspect)),
    "元数据编码",
  );
  deny(
    () => reviewGatewayTrustNativeToolImage(Buffer.from("{"), f.configRaw, encode(f.inspect)),
    "元数据格式",
  );
  deny(
    () => reviewGatewayTrustNativeToolImage(Buffer.from("null"), f.configRaw, encode(f.inspect)),
    "元数据对象",
  );
  f.inspect.RootFS.Layers = ["sha256:" + "0".repeat(64)];
  deny(f.review, "文件系统层标识");
  const g = fixture("manifest", (config) => {
    config.architecture = "arm64";
  });
  deny(g.review, "平台不匹配");
});

void test("镜像保持默认不可执行、非 root 且不含任意环境覆盖", () => {
  for (const change of [
    (c) => {
      c.config.User = "0:0";
    },
    (c) => {
      c.config.Entrypoint = ["node"];
    },
    (c) => {
      c.config.Cmd = ["启动"];
    },
    (c) => {
      c.config.Volumes = { "/data": {} };
    },
    (c) => {
      c.config.ExposedPorts = { "5432/tcp": {} };
    },
    (c) => {
      c.config.Healthcheck = { Test: ["CMD", "node"] };
    },
    (c) => {
      c.config.OnBuild = ["RUN node"];
    },
  ])
    deny(fixture("manifest", change).review, "非执行镜像配置");
  for (const change of [
    (c) => {
      c.config.Env.push("PGPASSWORD=合成秘密");
    },
    (c) => {
      c.config.Env.push("HOME=/tmp");
    },
    (c) => {
      c.config.Env = [];
    },
  ])
    deny(fixture("manifest", change).review, "环境白名单");
  const f = fixture();
  f.inspect.Config.Env.push("YARN_VERSION=1.22.22");
  deny(f.review, "镜像检查配置漂移");
});

void test("候选双容器名册仅允许数据库独占网络端点及数据卷", () => {
  const f = stopped();
  const report = f.review();
  assert.equal(report.candidateRosterMatched, true);
  assert.equal(report.candidateIsolationMatched, true);
  assert.equal(report.databaseHostVerified, false);
  assert.equal(report.actualToolIsolationVerified, false);
  assert.equal(report.toolImageApproved, false);
  assert.equal(report.startupAdmitted, false);
  assert.equal(report.planAdmitted, false);
  deny(
    () => reviewGatewayTrustNativeToolStopped({ ...f.image }, f.expected, f.roster, encode(f.tool)),
    "镜像元数据记录来源",
  );
  for (const [key, ids] of [
    ["projectContainerIds", [dbId, dbId]],
    ["creationContainerIds", [dbId]],
    ["databaseNameIds", [toolId]],
    ["toolNameIds", [dbId]],
    ["networkMemberIds", [dbId, toolId]],
    ["volumeReferenceIds", [dbId, toolId]],
  ]) {
    const g = stopped();
    g.roster[key] = ids;
    deny(g.review, "候选双容器名册");
  }
});

void test("停止态工具拒绝身份、命令及生命周期漂移", () => {
  const f = stopped();
  f.tool.Config.Labels["com.adui-studio.gateway-trust.creation"] = "d".repeat(32);
  deny(f.review, "工具容器身份");
  const g = stopped();
  g.tool.Config.Entrypoint = ["node"];
  assert.throws(g.review, /固定工具生命周期证据不一致/u);
  for (const change of [
    (tool) => {
      tool.State.Status = "running";
    },
    (tool) => {
      tool.State.StartedAt = "2026-12-10T00:00:00Z";
    },
    (tool) => {
      tool.RestartCount = 1;
    },
    (tool) => {
      tool.Config.Tty = true;
    },
  ]) {
    const h = stopped();
    change(h.tool);
    assert.throws(h.review, /固定工具生命周期证据不一致/u);
  }
});

void test("候选共享网络必须精确绑定数据库且保持权限和非持久挂载", () => {
  for (const change of [
    (tool) => {
      tool.HostConfig.NetworkMode = "host";
    },
    (tool) => {
      tool.HostConfig.NetworkMode = "container:" + toolId;
    },
    (tool) => {
      tool.NetworkSettings.Networks = { bridge: {} };
    },
    (tool) => {
      tool.HostConfig.PortBindings = { "5432/tcp": [] };
    },
    (tool) => {
      tool.HostConfig.Privileged = true;
    },
    (tool) => {
      tool.HostConfig.ReadonlyRootfs = false;
    },
    (tool) => {
      tool.HostConfig.PidMode = "host";
    },
    (tool) => {
      tool.HostConfig.IpcMode = "host";
    },
    (tool) => {
      tool.HostConfig.CapDrop = [];
    },
    (tool) => {
      tool.HostConfig.AutoRemove = true;
    },
    (tool) => {
      tool.HostConfig.LogConfig.Type = "json-file";
    },
  ]) {
    const f = stopped();
    change(f.tool);
    deny(f.review, "候选网络与权限隔离");
  }
  for (const change of [
    (tool) => {
      tool.HostConfig.Binds = ["/var/run/docker.sock:/var/run/docker.sock"];
    },
    (tool) => {
      tool.HostConfig.Tmpfs["/other"] = "rw";
    },
    (tool) => {
      tool.Mounts = [{ Type: "volume", Destination: "/data" }];
    },
  ]) {
    const f = stopped();
    change(f.tool);
    deny(f.review, "候选非持久挂载");
  }
  const g = stopped();
  g.tool.Mounts = [{ Type: "tmpfs", Destination: "/tmp", RW: true }];
  assert.equal(g.review().candidateIsolationMatched, true);
});

/** @param {ReturnType<typeof fixture>} f 原始镜像测试夹具。 */
function buildMetadata(f, includeConfig = true) {
  const target = descriptor(f.indexRaw ? indexType : manifestType, f.indexRaw ?? f.manifestRaw);
  return {
    "containerimage.digest": target.digest,
    "containerimage.descriptor": target,
    ...(includeConfig ? { "containerimage.config.digest": digest(f.configRaw) } : {}),
  };
}

/** @param {ReturnType<typeof fixture>} f 原始镜像测试夹具。 @param {Buffer} raw 构建报告字节。 */
function reviewBuild(f, raw) {
  return reviewGatewayTrustNativeToolBuildOutput(
    raw,
    f.manifestRaw,
    f.configRaw,
    encode(f.inspect),
    f.indexRaw,
  );
}

void test("构建报告绑定传统存储及目标描述符，合法缺省不冒充配置摘要", () => {
  for (const mode of ["legacy", "manifest", "index"]) {
    const f = fixture(mode);
    for (const includeConfig of mode === "legacy" ? [true] : [true, false]) {
      const raw = encode(buildMetadata(f, includeConfig));
      const result = reviewBuild(f, raw);
      assert.equal(result.status, "GATEWAY_TRUST_NATIVE_TOOL_BUILD_METADATA_REVIEWED");
      assert.equal(result.buildMetadataBound, true);
      assert.equal(result.buildMetadataDigest, digest(raw));
      assert.equal(result.reportedConfigDigest, includeConfig ? digest(f.configRaw) : null);
      assert.equal(result.imageId, f.inspect.Id);
      assert.equal(result.targetDigest, digest(f.indexRaw ?? f.manifestRaw));
      assert.equal(result.imageContentVerified, false);
      assert.equal(result.imageSecurityVerified, false);
      assert.equal(result.toolImageApproved, false);
      assert.equal(result.startupAdmitted, false);
      assert.equal(result.databaseAdmissionPassed, false);
      assert.equal(result.databaseWriteAdmitted, false);
      assert.equal(result.productionAdmitted, false);
      assert.ok(Object.isFrozen(result));
    }
  }
});

void test("构建目标拒绝摘要、描述符大小及媒体类型漂移", () => {
  const f = fixture();
  const original = buildMetadata(f);
  const wrong = "sha256:" + "0".repeat(64);
  for (const candidate of [
    { ...original, "containerimage.digest": wrong },
    { ...original, "containerimage.descriptor": null },
    {
      ...original,
      "containerimage.descriptor": { ...original["containerimage.descriptor"], digest: wrong },
    },
    {
      ...original,
      "containerimage.descriptor": { ...original["containerimage.descriptor"], size: 1 },
    },
    {
      ...original,
      "containerimage.descriptor": {
        ...original["containerimage.descriptor"],
        mediaType: "application/vnd.docker.distribution.manifest.v2+json",
      },
    },
    {
      ...original,
      "containerimage.descriptor": { ...original["containerimage.descriptor"], urls: [] },
    },
  ])
    deny(() => reviewBuild(f, encode(candidate)), "构建目标描述符绑定");
  const g = fixture("index");
  deny(() => reviewBuild(g, encode(original)), "构建目标描述符绑定");
});

void test("传统存储不得缺省配置摘要，目标存储也拒绝非法显式值与冲突注解", () => {
  const legacy = fixture("legacy");
  deny(() => reviewBuild(legacy, encode(buildMetadata(legacy, false))), "构建配置摘要绑定");
  const f = fixture("index");
  const original = buildMetadata(f, false);
  for (const value of [null, "", "sha256:" + "0".repeat(64)]) {
    deny(
      () => reviewBuild(f, encode({ ...original, "containerimage.config.digest": value })),
      "构建配置摘要绑定",
    );
  }
  const target = original["containerimage.descriptor"];
  const withAnnotation = (annotations) =>
    encode({ ...original, "containerimage.descriptor": { ...target, annotations } });
  const accepted = reviewBuild(
    f,
    withAnnotation({ "containerimage.config.digest": digest(f.configRaw) }),
  );
  assert.equal(accepted.reportedConfigDigest, null);
  for (const annotations of [
    null,
    [],
    { "containerimage.config.digest": null },
    { "containerimage.config.digest": "合成敏感值" },
  ]) {
    deny(() => reviewBuild(f, withAnnotation(annotations)), "构建配置摘要注解");
  }
});

void test("构建报告拒绝非法原始输入与本地身份或媒体类型漂移", () => {
  const f = fixture();
  deny(() => reviewBuild(f, Buffer.alloc(0)), "元数据字节范围");
  deny(() => reviewBuild(f, Buffer.from([0xff])), "元数据编码");
  deny(() => reviewBuild(f, Buffer.from("{")), "元数据格式");
  deny(() => reviewBuild(f, Buffer.from("[]")), "元数据对象");
  const raw = encode(buildMetadata(f));
  assert.ok(f.inspect.Descriptor);
  f.inspect.Descriptor.mediaType = "application/vnd.docker.distribution.manifest.v2+json";
  deny(() => reviewBuild(f, raw), "构建与本地描述符绑定");
  f.inspect.Id = "sha256:" + "0".repeat(64);
  deny(() => reviewBuild(f, raw), "本地镜像身份");
});

void test("停止态创建参数只绑定同模块构建审核及固定数据库完整身份", () => {
  const f = fixture();
  const image = reviewBuild(f, encode(buildMetadata(f)));
  verifyGatewayTrustNativeToolLocalImage(image, encode(f.inspect));
  const args = buildGatewayTrustNativeToolStoppedArgs(image, dbId, creationId);
  assert.ok(Object.isFrozen(args));
  assert.deepEqual(args.slice(0, 10), [
    "container",
    "create",
    "--name",
    "adui-scada-gateway-trust-native-tool",
    "--platform",
    "linux/amd64",
    "--pull",
    "never",
    "--network",
    "container:" + dbId,
  ]);
  for (const [flag, value] of [
    ["--user", "10000:10000"],
    ["--entrypoint", "/usr/local/bin/node"],
    ["--runtime", "runc"],
    ["--cgroupns", "private"],
    ["--cap-drop", "ALL"],
    ["--memory", String(gatewayTrustNativeToolStoppedLimits.memory)],
    ["--memory-swap", String(gatewayTrustNativeToolStoppedLimits.memory)],
    ["--pids-limit", "64"],
  ]) {
    assert.equal(args[args.indexOf(flag) + 1], value);
  }
  assert.deepEqual(args.slice(-3), [
    "/usr/local/bin/node",
    image.imageId,
    "/workspace/native-entry.mjs",
  ]);
  assert.deepEqual(args.slice(args.indexOf("--interactive") + 1, args.indexOf("--user")), [
    "--attach",
    "stdin",
    "--attach",
    "stdout",
    "--attach",
    "stderr",
  ]);
  for (const flag of [
    "--privileged",
    "--mount",
    "--volume",
    "--publish",
    "--env",
    "--hostname",
    "--dns",
    "--rm",
  ])
    assert.equal(args.includes(flag), false);
  deny(
    () => buildGatewayTrustNativeToolStoppedArgs({ ...image }, dbId, creationId),
    "停止态工具创建候选身份",
  );
  deny(
    () => buildGatewayTrustNativeToolStoppedArgs(image, "short", creationId),
    "停止态工具创建候选身份",
  );
  deny(
    () => verifyGatewayTrustNativeToolLocalImage({ ...image }, encode(f.inspect)),
    "本机工具镜像原始构建身份",
  );
  deny(
    () =>
      verifyGatewayTrustNativeToolLocalImage(
        image,
        encode({ ...f.inspect, RepoTags: ["other:latest"] }),
      ),
    "本机工具镜像原始构建身份",
  );
});

void test("停止态工具资源限额、运行时及可选 cgroup 覆盖漂移拒绝", () => {
  for (const patch of [
    { CgroupnsMode: "host" },
    { Runtime: "other" },
    { Memory: 0 },
    { MemorySwap: -1 },
    { NanoCpus: 0 },
    { PidsLimit: -1 },
    { ShmSize: 0 },
    { OomKillDisable: true },
    { Init: true },
    { CgroupParent: "/foreign" },
    { CpuQuota: 1 },
    { CpuPeriod: 1 },
    { MemoryReservation: 1 },
    { CpusetCpus: "0" },
    { CpusetMems: "0" },
  ]) {
    const f = stopped();
    Object.assign(f.tool.HostConfig, patch);
    deny(f.review, "候选资源与运行时隔离");
  }
});

void test("停止态未分配网络端点可以审核，但不能认定实际共享网络已生效", () => {
  const f = stopped();
  f.roster.networkMemberIds = [];
  const report = f.review();
  assert.equal(report.candidateRosterMatched, true);
  assert.equal(report.actualToolIsolationVerified, false);
  assert.equal(report.startupAdmitted, false);
});

void test("运行及退出态仍核验同一工具镜像、名册、资源及全部拒绝标记", () => {
  const f = stopped();
  Object.assign(f.tool.State, {
    Status: "running",
    Running: true,
    Pid: 42,
    StartedAt: "2026-12-11T00:00:01Z",
  });
  const running = () =>
    reviewGatewayTrustNativeToolSnapshot(f.image, f.expected, f.roster, encode(f.tool), "running");
  assert.equal(running().status, "GATEWAY_TRUST_NATIVE_TOOL_RUNNING_CANDIDATE_REVIEWED");
  assert.throws(f.review, /固定工具生命周期证据不一致/u);
  f.roster.networkMemberIds = [];
  deny(running, "候选双容器名册");
  f.roster.networkMemberIds = [dbId];
  f.tool.HostConfig.ReadonlyRootfs = false;
  deny(running, "候选网络与权限隔离");
  f.tool.HostConfig.ReadonlyRootfs = true;
  Object.assign(f.tool.State, {
    Status: "exited",
    Running: false,
    Pid: 0,
    FinishedAt: "2026-12-11T00:00:02Z",
  });
  const exited = reviewGatewayTrustNativeToolSnapshot(
    f.image,
    f.expected,
    f.roster,
    encode(f.tool),
    "exited",
  );
  assert.equal(exited.status, "GATEWAY_TRUST_NATIVE_TOOL_EXITED_CANDIDATE_REVIEWED");
  assert.equal(exited.actualToolIsolationVerified, false);
  assert.equal(exited.startupAdmitted, false);
  assert.equal(exited.databaseWriteAdmitted, false);
  assert.equal(exited.productionAdmitted, false);
});
