import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { Buffer } from "node:buffer";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { SPARKPLUG_CREDENTIAL_TARGET } from "./sparkplug-broker-mount-contract.mjs";
import {
  assertSparkplugReadConfirmation,
  createSparkplugReadPlan,
  createSparkplugJvmPlan,
  parseSparkplugJvmEvidence,
  runSparkplugJvmProbe,
  sparkplugJvmArguments,
  verifySparkplugJvmIsolation,
  parseSparkplugReadDigest,
  runSparkplugReadProbe,
  sparkplugReadArguments,
  SPARKPLUG_READ_PROBE,
  verifySparkplugReadIsolation,
} from "./sparkplug-broker-read.mjs";
import {
  readSparkplugJvmArtifact,
  verifySparkplugJvmArtifact,
  SPARKPLUG_JVM_MARKER,
  SPARKPLUG_JVM_TMPFS,
} from "./sparkplug-broker-jvm-contract.mjs";
import { assertSparkplugJvmConfirmation } from "./sparkplug-broker-jvm.mjs";

const SESSION = "a".repeat(32);
const CONTAINER = "b".repeat(64);
const DIGEST = "c".repeat(64);
const IMAGE = {
  imageId: "sha256:" + "d".repeat(64),
  platformManifestDigest: "sha256:" + "e".repeat(64),
  env: ["HOME=/opt/hivemq"],
};
const SOURCE = "C:\\Temp\\adui-scada-sparkplug-secret-Ab12Cd\\credentials.xml";
const PLAN = createSparkplugReadPlan(SESSION, IMAGE, SOURCE);
const JVM_PLAN = createSparkplugJvmPlan(SESSION, IMAGE, SOURCE);
const JVM_COMMAND = sparkplugJvmArguments(JVM_PLAN).slice(-2);
const LABELS = {
  "org.adui.scada.sparkplug.scope": "credential-read-only",
  "org.adui.scada.sparkplug.session": SESSION,
};
const CONFIG_DIGEST = "901db368ab0b3a88ce256914ac956c3f0cfca101551698762e07a14066f1a5ac";
const CONFIG_TARGET = "/opt/hivemq/extensions/hivemq-file-rbac-extension/conf/config.xml";
const OUTPUT =
  DIGEST + "  " + SPARKPLUG_CREDENTIAL_TARGET + "\n" + CONFIG_DIGEST + "  " + CONFIG_TARGET + "\n";

const JVM_OUTPUT = SPARKPLUG_JVM_MARKER + "\n" + OUTPUT;

function model(jvm = false) {
  const plan = jvm ? JVM_PLAN : PLAN;
  const command = jvm ? JVM_COMMAND : ["-c", SPARKPLUG_READ_PROBE];
  return {
    Id: CONTAINER,
    Name: "/" + plan.name,
    Image: IMAGE.imageId,
    ImageManifestDescriptor: { digest: IMAGE.platformManifestDigest },
    Path: "/bin/sh",
    Args: [...command],
    Config: {
      Image: IMAGE.imageId,
      Labels: {
        ...LABELS,
        "org.adui.scada.sparkplug.scope": jvm ? "jvm-preflight" : "credential-read-only",
      },
      User: "10000:10000",
      WorkingDir: "/opt/hivemq",
      Entrypoint: ["/bin/sh"],
      Cmd: [...command],
      Env: [...IMAGE.env],
      Healthcheck: { Test: ["NONE"] },
      Tty: false,
      OpenStdin: false,
      StdinOnce: false,
    },
    HostConfig: {
      NetworkMode: "none",
      ReadonlyRootfs: true,
      Privileged: false,
      Init: true,
      PublishAllPorts: false,
      AutoRemove: false,
      Runtime: "runc",
      LogConfig: { Type: "none" },
      RestartPolicy: { Name: "no", MaximumRetryCount: 0 },
      Memory: jvm ? 268435456 : 67108864,
      MemorySwap: jvm ? 268435456 : 67108864,
      NanoCpus: jvm ? 1000000000 : 500000000,
      PidsLimit: jvm ? 64 : 32,
      ...(jvm ? { Tmpfs: { ...SPARKPLUG_JVM_TMPFS } } : {}),
      CapDrop: ["ALL"],
      SecurityOpt: ["no-new-privileges:true"],
      PidMode: "",
      UTSMode: "",
      IpcMode: "private",
      CgroupnsMode: "private",
      UsernsMode: "",
      Mounts: [
        {
          Type: "bind",
          Source: plan.source,
          Target: SPARKPLUG_CREDENTIAL_TARGET,
          ReadOnly: true,
          BindOptions: { Propagation: "rprivate" },
        },
      ],
    },
    NetworkSettings: { Networks: { none: {} }, Ports: {} },
    Mounts: [
      {
        Type: "bind",
        Source: plan.source,
        Destination: SPARKPLUG_CREDENTIAL_TARGET,
        RW: false,
        Propagation: "rprivate",
      },
    ],
    State: {
      Status: "created",
      Running: false,
      Paused: false,
      Restarting: false,
      Dead: false,
      OOMKilled: false,
      Pid: 0,
      StartedAt: "0001-01-01T00:00:00Z",
    },
  };
}

function result(stdout = "", status = 0) {
  return { status, stdout, stderr: "", signal: null };
}

/** 固定 Docker 与秘密租约替身；不会调用真实 Docker 或生成凭据。 */
function fixture(options = {}) {
  const calls = [];
  const events = [];
  const jvm = options.jvm === true;
  const value = model(jvm);
  let active = false;
  let released = false;
  const exit = (code) => {
    Object.assign(value.State, {
      Status: "exited",
      Running: false,
      Pid: 0,
      ExitCode: code,
      StartedAt: "2026-12-08T03:00:00Z",
    });
  };
  const run = (args, showOutput, timeout) => {
    calls.push([...args]);
    assert.equal(showOutput, false);
    assert.ok(timeout > 0);
    if (args[0] === "info") return result("amd64\n");
    if (args[1] === "ls") {
      if (args[0] === "container" && (active || options.residual)) return result(CONTAINER + "\n");
      return result();
    }
    if (args[1] === "create") {
      assert.deepEqual(args, jvm ? sparkplugJvmArguments(JVM_PLAN) : sparkplugReadArguments(PLAN));
      active = true;
      events.push("容器创建");
      options.afterCreate?.(value);
      return options.createLost ? result("", 1) : result(CONTAINER + "\n");
    }
    if (args[1] === "inspect") {
      assert.equal(args.at(-1), CONTAINER);
      assert.equal(active, true);
      return result(JSON.stringify(value));
    }
    if (args[1] === "start") {
      assert.deepEqual(args, ["container", "start", "--attach", CONTAINER]);
      events.push("探针读取");
      if (options.startFailed) {
        Object.assign(value.State, {
          Status: "running",
          Running: true,
          Pid: 123,
          StartedAt: "2026-12-08T03:00:00Z",
        });
        return result("不得回显的外部原文", 1);
      }
      exit(0);
      options.afterExit?.(value);
      return result(options.output ?? (jvm ? JVM_OUTPUT : OUTPUT));
    }
    if (args[1] === "stop") {
      assert.deepEqual(args, ["container", "stop", "--time", "3", CONTAINER]);
      events.push("探针停止");
      exit(143);
      return result(CONTAINER + "\n");
    }
    if (args[1] === "rm") {
      assert.deepEqual(args, ["container", "rm", CONTAINER]);
      assert.equal(value.State.Running, false);
      events.push("容器回收");
      if (options.removeFailed) return result("", 1);
      active = false;
      return result(CONTAINER + "\n");
    }
    throw new Error("不允许的替身命令");
  };
  const createLease = () => {
    events.push("凭据创建");
    return {
      paths: { credentials: SOURCE },
      assertCurrent() {
        assert.equal(released, false);
        events.push("租约复核");
      },
      assertCredentialDigest(digest) {
        assert.equal(released, false);
        assert.equal(digest, DIGEST);
        events.push("同一内容比对");
      },
      release() {
        events.push("凭据回收");
        released = true;
        if (options.releaseFailed) throw new Error("不得回显的秘密路径");
      },
    };
  };
  return {
    calls,
    events,
    value,
    execute: () =>
      jvm
        ? runSparkplugJvmProbe(run, IMAGE, createLease, SESSION)
        : runSparkplugReadProbe(run, IMAGE, createLease, SESSION),
    isActive: () => active,
    isReleased: () => released,
  };
}

void test("Sparkplug 读取计划仅允许固定无网络单文件探针且不携带摘要", () => {
  const args = sparkplugReadArguments(PLAN);
  for (const flag of [
    "--pull=never",
    "--network=none",
    "--entrypoint=/bin/sh",
    "--user=10000:10000",
    "--read-only",
    "--cap-drop=ALL",
    "--log-driver=none",
  ])
    assert.ok(args.includes(flag));
  assert.equal(args.filter((value) => value === "--mount").length, 1);
  assert.equal(args.includes(DIGEST), false);
  assert.deepEqual(args.slice(-3), [IMAGE.imageId, "-c", SPARKPLUG_READ_PROBE]);
  assert.match(SPARKPLUG_READ_PROBE, /\/usr\/bin\/sha256sum/u);
  assert.match(SPARKPLUG_READ_PROBE, /! -L "\$extension\/credentials\.xml"/u);
  assert.throws(() => createSparkplugReadPlan("非法会话", IMAGE, SOURCE));
  assert.throws(() => createSparkplugReadPlan(SESSION, { ...IMAGE, imageId: "latest" }, SOURCE));
  assert.throws(() =>
    createSparkplugReadPlan(SESSION, IMAGE, SOURCE.replace("credentials.xml", "password")),
  );
});

void test("Sparkplug 读取隔离同时检查命令、镜像、权限、网络与两层只读绑定", () => {
  assert.doesNotThrow(() => verifySparkplugReadIsolation(PLAN, model(), CONTAINER));
  const mutations = [
    (value) => {
      value.ImageManifestDescriptor.digest = IMAGE.imageId;
    },
    (value) => {
      value.Config.Cmd = ["-c", "其他命令"];
    },
    (value) => {
      value.Config.User = "0:0";
    },
    (value) => {
      value.Config.Env.push("SECRET=不允许的测试值");
    },
    (value) => {
      value.HostConfig.NetworkMode = "host";
    },
    (value) => {
      value.HostConfig.ReadonlyRootfs = false;
    },
    (value) => {
      value.HostConfig.CapDrop = [];
    },
    (value) => {
      value.HostConfig.Binds = ["额外挂载"];
    },
    (value) => {
      value.HostConfig.Mounts[0].ReadOnly = false;
    },
    (value) => {
      value.Mounts[0].RW = true;
    },
    (value) => {
      value.NetworkSettings.Networks.bridge = {};
    },
    (value) => {
      value.Config.Tty = true;
    },
    (value) => {
      value.HostConfig.MemorySwap = 0;
    },
  ];
  for (const mutate of mutations) {
    const value = model();
    mutate(value);
    assert.throws(() => verifySparkplugReadIsolation(PLAN, value, CONTAINER));
  }
});

void test("Sparkplug 摘要输出仅接受固定完整两行且拒绝扩展配置漂移", () => {
  assert.equal(parseSparkplugReadDigest(OUTPUT), DIGEST);
  assert.equal(parseSparkplugReadDigest(OUTPUT.replaceAll("\n", "\r\n")), DIGEST);
  for (const output of [
    "",
    OUTPUT.trim(),
    OUTPUT + "额外内容",
    OUTPUT.replace(DIGEST, "z".repeat(64)),
    OUTPUT.replace(CONFIG_DIGEST, "f".repeat(64)),
    OUTPUT.replace(CONFIG_TARGET, CONFIG_TARGET + ".bak"),
    OUTPUT.replace("credentials.xml", "旧路径.xml"),
    OUTPUT.replace("  /", " /"),
  ])
    assert.throws(() => parseSparkplugReadDigest(output), /证据不匹配/u);
});

void test("Sparkplug 读取成功先复核同一凭据再回收且不宣告 Broker 准入", () => {
  const f = fixture();
  const report = f.execute();
  assert.equal(report.status, "SPARKPLUG_BROKER_CREDENTIAL_READ_VERIFIED");
  assert.equal(report.probeUid, 10000);
  assert.equal(report.probeGid, 10000);
  assert.equal(report.probeContainersCreated, 1);
  assert.equal(report.networksCreated, 0);
  assert.equal(report.credentialReadVerified, true);
  assert.equal(report.legacyCredentialAbsent, true);
  assert.equal(report.legacyExtensionConfigAbsent, true);
  assert.equal(report.extensionConfigReadVerified, true);
  assert.equal(report.resourcesReclaimed, true);
  assert.equal(report.secretsReclaimed, true);
  assert.equal(report.residualResources, false);
  for (const field of [
    "brokerStarted",
    "startupAdmitted",
    "extensionCompatibilityVerified",
    "licenseReviewComplete",
    "imageSecurityVerified",
    "runtimeIsolationVerified",
    "plaintextRolePasswordsMounted",
  ])
    assert.equal(report[field], false);
  assert.doesNotMatch(JSON.stringify(report), /cccccccc|901db368|credentials\.xml/u);
  assert.deepEqual(f.events, [
    "凭据创建",
    "租约复核",
    "容器创建",
    "租约复核",
    "探针读取",
    "同一内容比对",
    "容器回收",
    "租约复核",
    "凭据回收",
  ]);
  assert.equal(f.isActive(), false);
  assert.equal(f.isReleased(), true);
});

void test("Sparkplug 旧残留阻断任何租约或资源创建", () => {
  const f = fixture({ residual: true });
  assert.throws(f.execute, /无残留预检/u);
  assert.deepEqual(f.events, []);
  assert.equal(
    f.calls.some((args) => args[1] === "create" || args[1] === "rm"),
    false,
  );
});

void test("Sparkplug 创建态隔离漂移禁止启动并只回收本次容器", () => {
  const f = fixture({
    afterCreate(value) {
      value.HostConfig.NetworkMode = "host";
    },
  });
  assert.throws(f.execute, /固定读取探针创建/u);
  assert.equal(f.events.includes("探针读取"), false);
  assert.equal(f.isActive(), false);
  assert.equal(f.isReleased(), true);
});

void test("Sparkplug 创建响应丢失仅按唯一会话身份回收且保留失败", () => {
  const f = fixture({ createLost: true });
  assert.throws(f.execute, /固定读取探针创建/u);
  assert.equal(f.events.includes("探针读取"), false);
  assert.equal(f.isActive(), false);
  assert.equal(f.isReleased(), true);
});

void test("Sparkplug 身份不匹配不得删除未知容器或启动", () => {
  const f = fixture({
    afterCreate(value) {
      value.Name = "/其他容器";
    },
  });
  assert.throws(f.execute, /回收未确认/u);
  assert.equal(f.events.includes("探针读取"), false);
  assert.equal(f.events.includes("容器回收"), false);
  assert.equal(f.isActive(), true);
  assert.equal(f.isReleased(), true);
});

void test("Sparkplug 探针启动超时只停止已核实的本次固定读取进程", () => {
  const f = fixture({ startFailed: true });
  assert.throws(f.execute, (error) => {
    assert.match(error.message, /固定读取探针执行/u);
    assert.doesNotMatch(error.message, /外部原文/u);
    return true;
  });
  assert.ok(f.events.includes("探针停止"));
  assert.equal(f.isActive(), false);
  assert.equal(f.isReleased(), true);
});

void test("Sparkplug 退出证据、摘要漂移或额外输出一律拒绝成功并回收", () => {
  for (const options of [
    {
      afterExit(value) {
        value.State.ExitCode = 1;
      },
    },
    {
      afterExit(value) {
        value.HostConfig.ReadonlyRootfs = false;
      },
    },
    { output: OUTPUT.replace(DIGEST, "f".repeat(64)) },
    { output: OUTPUT.replace(CONFIG_DIGEST, "f".repeat(64)) },
    { output: OUTPUT + "不得回显的测试内容" },
  ]) {
    const f = fixture(options);
    assert.throws(f.execute, /验收未通过/u);
    assert.equal(f.isActive(), false);
    assert.equal(f.isReleased(), true);
  }
});

void test("Sparkplug 容器或秘密回收失败不允许成功且不回显秘密", () => {
  for (const options of [{ removeFailed: true }, { releaseFailed: true }]) {
    const f = fixture(options);
    assert.throws(f.execute, (error) => {
      assert.match(error.message, /本次资源或秘密回收未确认/u);
      assert.doesNotMatch(error.message, /秘密路径/u);
      return true;
    });
    assert.equal(f.isReleased(), true);
  }
});

void test("Sparkplug 真实读取入口拒绝非法确认及非 Windows 平台", () => {
  const confirmation = "--confirm-sparkplug-credential-read";
  assert.doesNotThrow(() => assertSparkplugReadConfirmation([confirmation], "win32"));
  assert.throws(() => assertSparkplugReadConfirmation([confirmation], "linux"));
  const entry = fileURLToPath(new URL("./sparkplug-broker-read.mjs", import.meta.url));
  for (const args of [[], [confirmation, "其他"]]) {
    const child = spawnSync(process.execPath, [entry, ...args], {
      encoding: "utf8",
      timeout: 10000,
    });
    assert.ifError(child.error);
    assert.equal(child.status, 1);
    assert.equal(child.stdout, "");
    assert.match(child.stderr, /唯一固定确认参数/u);
  }
});

void test("Sparkplug 正确确认入口只加载固定依赖并在安全替身处终止", () => {
  const confirmation = "--confirm-sparkplug-credential-read";
  const entry = fileURLToPath(new URL("./sparkplug-broker-read.mjs", import.meta.url));
  const runner = new URL("./docker-opcua-lab.mjs", import.meta.url).href;
  const marker = "Sparkplug 读取 Docker Runner 替身已到达";
  const source =
    "export function createLocalDockerRunner() { process.stderr.write(" +
    JSON.stringify(marker + "\n") +
    '); throw new Error("不得回显的替身异常"); }';
  const preload =
    'import { registerHooks } from "node:module"; registerHooks({ load(url, context, nextLoad) { if (url === ' +
    JSON.stringify(runner) +
    ') return { format: "module", shortCircuit: true, source: ' +
    JSON.stringify(source) +
    " }; return nextLoad(url, context); } });";
  const child = spawnSync(
    process.execPath,
    ["--import", "data:text/javascript," + encodeURIComponent(preload), entry, confirmation],
    { encoding: "utf8", timeout: 10000 },
  );
  assert.ifError(child.error);
  assert.equal(child.status, 1);
  assert.equal(child.stdout, "");
  if (process.platform === "win32") {
    assert.equal(child.stderr, marker + "\nSparkplug 凭据读取验收未完成，外部异常已脱敏\n");
  } else {
    assert.match(child.stderr, /唯一固定确认参数/u);
    assert.doesNotMatch(child.stderr, /Runner 替身已到达/u);
  }
});

void test("Sparkplug JVM 固定源码与编译产物完整性校验拒绝任何漂移", () => {
  const bytes = readSparkplugJvmArtifact();
  assert.equal(bytes.length, 10141);
  assert.equal(bytes.readUInt16BE(6), 55);
  assert.equal(
    createHash("sha256").update(bytes).digest("hex"),
    "1b57b314e38043f257b9affb494c5984c831c81a295ced514a7f79ad87ff0734",
  );
  const source = readFileSync(new URL("./sparkplug-jvm/AduiRbacProbe.java", import.meta.url));
  const compressed = readFileSync(
    new URL("./sparkplug-jvm/AduiRbacProbe.class.gz", import.meta.url),
  );
  assert.deepEqual(verifySparkplugJvmArtifact(source, compressed), bytes);
  const changed = Buffer.from(compressed);
  changed[0] ^= 1;
  assert.throws(() => verifySparkplugJvmArtifact(source, changed), /编译产物校验失败/u);
  assert.throws(
    () => verifySparkplugJvmArtifact(Buffer.concat([source, Buffer.from(" ")]), compressed),
    /编译产物校验失败/u,
  );
});

void test("Sparkplug JVM 只允许固定探针临时空间与单文件只读挂载", () => {
  const args = sparkplugJvmArguments(JVM_PLAN);
  const program = args.at(-1);
  for (const flag of [
    "--network=none",
    "--entrypoint=/bin/sh",
    "--user=10000:10000",
    "--read-only",
    "--cap-drop=ALL",
    "--memory=268435456",
    "--memory-swap=268435456",
    "--cpus=1",
    "--pids-limit=64",
  ])
    assert.ok(args.includes(flag));
  assert.equal(args.filter((value) => value === "--mount").length, 1);
  assert.equal(args.filter((value) => value === "--tmpfs").length, 1);
  assert.equal(args[args.indexOf("--tmpfs") + 1], "/tmp:" + SPARKPLUG_JVM_TMPFS["/tmp"]);
  assert.match(program, /\/opt\/java\/openjdk\/bin\/java/u);
  assert.match(program, /-cp \/tmp AduiRbacProbe/u);
  assert.match(program, /DisableAttachMechanism/u);
  assert.doesNotMatch(program, /java -jar|hivemq\.jar|scada_sparkplug_gateway_password/u);
  assert.ok(program.length < 25000);
  assert.equal(sparkplugReadArguments(PLAN).includes("--tmpfs"), false);
  assert.doesNotMatch(SPARKPLUG_READ_PROBE, /AduiRbacProbe/u);
});

void test("Sparkplug JVM 隔离核验拒绝模式交叉及临时目录或资源限额漂移", () => {
  assert.doesNotThrow(() => verifySparkplugJvmIsolation(JVM_PLAN, model(true), CONTAINER));
  assert.throws(() => verifySparkplugReadIsolation(PLAN, model(true), CONTAINER));
  assert.throws(() => verifySparkplugJvmIsolation(JVM_PLAN, model(), CONTAINER));
  for (const mutate of [
    (value) => {
      value.HostConfig.Tmpfs = {};
    },
    (value) => {
      value.HostConfig.Tmpfs["/opt/hivemq"] = "rw";
    },
    (value) => {
      value.HostConfig.Memory = 536870912;
    },
    (value) => {
      value.Config.Cmd = ["-c", "其他程序"];
    },
    (value) => {
      value.HostConfig.NetworkMode = "bridge";
    },
    (value) => {
      value.Mounts[0].RW = true;
    },
  ]) {
    const value = model(true);
    mutate(value);
    assert.throws(() => verifySparkplugJvmIsolation(JVM_PLAN, value, CONTAINER));
  }
});

void test("Sparkplug JVM 证据必须含固定成功标记和同一租约的两文件摘要", () => {
  assert.equal(parseSparkplugJvmEvidence(JVM_OUTPUT), DIGEST);
  assert.equal(parseSparkplugJvmEvidence(JVM_OUTPUT.replaceAll("\n", "\r\n")), DIGEST);
  for (const output of [
    OUTPUT,
    SPARKPLUG_JVM_MARKER,
    JVM_OUTPUT + "额外日志",
    "其他内容\n" + JVM_OUTPUT,
    JVM_OUTPUT.replace(CONFIG_DIGEST, "f".repeat(64)),
  ])
    assert.throws(() => parseSparkplugJvmEvidence(output), /证据不匹配/u);
});

void test("Sparkplug JVM 预检成功回收且不宣告完整扩展兼容或运行准入", () => {
  const f = fixture({ jvm: true });
  const report = f.execute();
  assert.equal(report.status, "SPARKPLUG_BROKER_JVM_PREFLIGHT_VERIFIED");
  assert.equal(report.jvmParserVerified, true);
  assert.equal(report.sdkLinkageVerified, true);
  assert.equal(report.parsedUsers, 2);
  assert.equal(report.parsedRoles, 2);
  assert.equal(report.parsedPermissions, 10);
  assert.equal(report.hashingFixtureVerified, true);
  assert.equal(report.validatorNegativeControlRejected, true);
  assert.equal(report.credentialArchiveCreated, false);
  assert.equal(report.resourcesReclaimed, true);
  assert.equal(report.secretsReclaimed, true);
  assert.equal(report.residualResources, false);
  for (const key of [
    "extensionCompatibilityVerified",
    "imageSecurityVerified",
    "licenseReviewComplete",
    "runtimeIsolationVerified",
    "startupAdmitted",
    "brokerStarted",
    "plaintextRolePasswordsMounted",
  ])
    assert.equal(report[key], false);
  assert.equal(f.isActive(), false);
  assert.equal(f.isReleased(), true);
  assert.doesNotMatch(JSON.stringify(report), /cccccccc|901db368|credentials\.xml/u);
});

void test("Sparkplug JVM 缺少标记或创建态隔离失败及超时均拒绝成功并回收", () => {
  for (const options of [
    { output: OUTPUT },
    { startFailed: true },
    { createLost: true },
    {
      afterCreate(value) {
        value.HostConfig.Tmpfs = {};
      },
    },
    {
      afterExit(value) {
        value.HostConfig.ReadonlyRootfs = false;
      },
    },
  ]) {
    const f = fixture({ ...options, jvm: true });
    assert.throws(f.execute, /验收未通过/u);
    assert.equal(f.isActive(), false);
    assert.equal(f.isReleased(), true);
  }
});

void test("Sparkplug JVM 真实入口仅允许 Windows 唯一确认参数并安全加载固定依赖", () => {
  const confirmation = "--confirm-sparkplug-jvm-preflight";
  assert.doesNotThrow(() => assertSparkplugJvmConfirmation([confirmation], "win32"));
  assert.throws(() => assertSparkplugJvmConfirmation([confirmation], "linux"));
  const entry = fileURLToPath(new URL("./sparkplug-broker-jvm.mjs", import.meta.url));
  for (const args of [[], [confirmation, "其他"]]) {
    const child = spawnSync(process.execPath, [entry, ...args], {
      encoding: "utf8",
      timeout: 10000,
    });
    assert.ifError(child.error);
    assert.equal(child.status, 1);
    assert.equal(child.stdout, "");
    assert.match(child.stderr, /唯一固定确认参数/u);
  }
  const runner = new URL("./docker-opcua-lab.mjs", import.meta.url).href;
  const marker = "Sparkplug JVM Docker Runner 替身已到达";
  const source =
    "export function createLocalDockerRunner() { process.stderr.write(" +
    JSON.stringify(marker + "\n") +
    '); throw new Error("不得回显的替身异常"); }';
  const preload =
    'import { registerHooks } from "node:module"; registerHooks({ load(url, context, nextLoad) { if (url === ' +
    JSON.stringify(runner) +
    ') return { format: "module", shortCircuit: true, source: ' +
    JSON.stringify(source) +
    " }; return nextLoad(url, context); } });";
  const child = spawnSync(
    process.execPath,
    ["--import", "data:text/javascript," + encodeURIComponent(preload), entry, confirmation],
    { encoding: "utf8", timeout: 10000 },
  );
  assert.ifError(child.error);
  assert.equal(child.status, 1);
  assert.equal(child.stdout, "");
  if (process.platform === "win32") {
    assert.equal(child.stderr, marker + "\nSparkplug JVM 预检未完成，外部异常已脱敏\n");
  } else {
    assert.match(child.stderr, /唯一固定确认参数/u);
    assert.doesNotMatch(child.stderr, /Runner 替身已到达/u);
  }
});
