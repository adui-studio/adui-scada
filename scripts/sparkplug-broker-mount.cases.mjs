import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import "./sparkplug-client-mount.cases.mjs";
import {
  runSparkplugMountSession,
  sparkplugCredentialMountArgument,
  sparkplugCredentialSource,
  SPARKPLUG_CREDENTIAL_TARGET,
  verifySparkplugCredentialMount,
} from "./sparkplug-broker-mount.mjs";

const SOURCE = "C:\\Users\\Lab User\\Temp\\adui-scada-sparkplug-secret-aB123z\\credentials.xml";
const NORMAL = SOURCE.replaceAll("\\", "/");
const TARGET = SPARKPLUG_CREDENTIAL_TARGET;
const TMPFS = ["/tmp", "/opt/hivemq/data", "/opt/hivemq/log"];
const REPORT = Object.freeze({
  status: "SPARKPLUG_BROKER_STOPPED_ISOLATION_VERIFIED",
  dockerMountVerified: true,
  stoppedIsolationVerified: true,
  resourcesReclaimed: true,
  residualResources: false,
  containersCreated: 1,
  networksCreated: 1,
  startupAdmitted: false,
  brokerStarted: false,
});

function mountModel() {
  return {
    HostConfig: {
      Mounts: [
        {
          Type: "bind",
          Source: NORMAL,
          Target: TARGET,
          ReadOnly: true,
          BindOptions: { Propagation: "rprivate", CreateMountpoint: false },
        },
      ],
    },
    Mounts: [
      { Type: "bind", Source: NORMAL, Destination: TARGET, RW: false, Propagation: "rprivate" },
    ],
  };
}

void test("Sparkplug 挂载只允许独立租约固定 XML 且禁止自动创建源路径", () => {
  assert.equal(sparkplugCredentialSource(SOURCE), NORMAL);
  assert.equal(
    sparkplugCredentialMountArgument(SOURCE),
    "type=bind,src=" + NORMAL + ",dst=" + TARGET + ",readonly,bind-propagation=rprivate",
  );
  for (const value of [
    null,
    "",
    "../credentials.xml",
    "\\\\server\\share\\credentials.xml",
    NORMAL.replace("C:/", "C:"),
    NORMAL.replace("Lab User", "Lab,User"),
    NORMAL.replace("Lab User", 'Lab"User'),
    NORMAL.replace("Lab User", ".."),
    NORMAL.replace("Lab User", "Lab."),
    NORMAL.replace("Lab User", "Lab\nUser"),
    NORMAL.replace("Lab User", "Lab:User"),
    NORMAL.replace("Temp", "Temp//"),
    NORMAL.replace("credentials.xml", "scada_sparkplug_gateway_password"),
    NORMAL.replace("credentials.xml", "credentials.xml/"),
    NORMAL.replace("adui-scada-sparkplug-secret-", "adui-scada-mqtt-"),
  ]) {
    assert.throws(() => sparkplugCredentialMountArgument(value), /凭据来源路径无效/u);
  }
});

void test("Sparkplug 兼容已知 Docker Desktop 精确挂载路径表示", () => {
  const tail = NORMAL.slice(3);
  for (const source of [
    SOURCE,
    NORMAL,
    "c:/" + tail,
    "/run/desktop/mnt/host/c/" + tail,
    "/host_mnt/c/" + tail,
  ]) {
    const model = mountModel();
    model.HostConfig.Mounts[0].Source = source;
    model.Mounts[0].Source = source;
    assert.doesNotThrow(() => verifySparkplugCredentialMount(model, SOURCE, TMPFS));
    model.Mounts.push({
      Type: "tmpfs",
      Source: "",
      Destination: "/tmp",
      RW: true,
      Propagation: "",
    });
    assert.doesNotThrow(() => verifySparkplugCredentialMount(model, SOURCE, TMPFS));
  }
});

void test("Sparkplug 请求层拒绝源目标权限和传播模式漂移", () => {
  const changes = [
    (m) => {
      m.HostConfig.Mounts.length = 0;
    },
    (m) => {
      m.HostConfig.Mounts.push(m.HostConfig.Mounts[0]);
    },
    (m) => {
      m.HostConfig.Mounts[0].Source += ".bak";
    },
    (m) => {
      m.HostConfig.Mounts[0].Target = TARGET.replace("/conf/", "/");
    },
    (m) => {
      m.HostConfig.Mounts[0].ReadOnly = false;
    },
    (m) => {
      m.HostConfig.Mounts[0].BindOptions.Propagation = "rshared";
    },
    (m) => {
      m.HostConfig.Mounts[0].BindOptions.CreateMountpoint = true;
    },
    (m) => {
      m.HostConfig.Mounts[0].Type = "volume";
    },
  ];
  for (const change of changes) {
    const model = mountModel();
    change(model);
    assert.throws(() => verifySparkplugCredentialMount(model, SOURCE, TMPFS), /HostConfig.Mounts/u);
  }
});

void test("Sparkplug 实际挂载拒绝明文角色文件、额外目标、重复和可写绑定", () => {
  const changes = [
    (m) => {
      m.Mounts.length = 0;
    },
    (m) => {
      m.Mounts.push(m.Mounts[0]);
    },
    (m) => {
      m.Mounts[0].Source = NORMAL.replace("credentials.xml", "scada_sparkplug_edge_password");
    },
    (m) => {
      m.Mounts[0].Destination = TARGET.replace("/conf/", "/");
    },
    (m) => {
      m.Mounts[0].RW = true;
    },
    (m) => {
      m.Mounts[0].Propagation = "shared";
    },
    (m) => {
      m.Mounts.push({
        Type: "bind",
        Source: NORMAL,
        Destination: "/var/run/docker.sock",
        RW: true,
        Propagation: "rprivate",
      });
    },
    (m) => {
      m.Mounts.push({
        Type: "tmpfs",
        Source: "",
        Destination: "/opt/hivemq",
        RW: true,
        Propagation: "",
      });
    },
  ];
  for (const change of changes) {
    const model = mountModel();
    change(model);
    assert.throws(() => verifySparkplugCredentialMount(model, SOURCE, TMPFS), /Mounts/u);
  }
});

function leaseFixture() {
  const events = [];
  const lease = {
    paths: { credentials: SOURCE, gateway: "不得挂载网关口令", edge: "不得挂载边缘口令" },
    assertCurrent: () => {
      events.push("权限租约身份复核");
    },
    release: () => {
      events.push("秘密回收");
    },
  };
  return { events, lease };
}

void test("Sparkplug 挂载会话先复核租约再验收停止态最后回收", () => {
  const f = leaseFixture();
  const result = runSparkplugMountSession(
    () => f.lease,
    (source) => {
      assert.equal(source, NORMAL);
      f.events.push("停止态验收及资源回收");
      return REPORT;
    },
  );
  assert.deepEqual(f.events, [
    "权限租约身份复核",
    "停止态验收及资源回收",
    "权限租约身份复核",
    "秘密回收",
  ]);
  assert.equal(result.status, "SPARKPLUG_BROKER_CREDENTIAL_MOUNT_VERIFIED");
  assert.equal(result.dockerMountVerified, true);
  assert.equal(result.secretsReclaimed, true);
  assert.equal(result.credentialMountCount, 1);
  for (const field of [
    "plaintextRolePasswordsMounted",
    "credentialReadVerified",
    "runtimeIsolationVerified",
    "licenseReviewComplete",
    "imageSecurityVerified",
    "extensionCompatibilityVerified",
    "startupAdmitted",
    "brokerStarted",
  ])
    assert.equal(result[field], false);
});

void test("Sparkplug 租约身份或停止态证据失败仍回收且不报告成功", () => {
  const f = leaseFixture();
  let called = false;
  f.lease.assertCurrent = () => {
    throw new Error("租约身份漂移");
  };
  assert.throws(
    () =>
      runSparkplugMountSession(
        () => f.lease,
        () => {
          called = true;
          return REPORT;
        },
      ),
    /租约身份漂移/u,
  );
  assert.equal(called, false);
  assert.deepEqual(f.events, ["秘密回收"]);
  for (const report of [
    { ...REPORT, dockerMountVerified: false },
    { ...REPORT, resourcesReclaimed: false },
    { ...REPORT, brokerStarted: true },
    { ...REPORT, residualResources: true },
  ]) {
    const g = leaseFixture();
    assert.throws(
      () =>
        runSparkplugMountSession(
          () => g.lease,
          () => report,
        ),
      /证据不完整/u,
    );
    assert.deepEqual(g.events, ["权限租约身份复核", "秘密回收"]);
  }
});

void test("Sparkplug 停止态异常与秘密回收失败均阻断通过且脱敏", () => {
  const f = leaseFixture();
  assert.throws(
    () =>
      runSparkplugMountSession(
        () => f.lease,
        () => {
          throw new Error("停止态失败");
        },
      ),
    /停止态失败/u,
  );
  assert.deepEqual(f.events, ["权限租约身份复核", "秘密回收"]);
  for (const failed of [false, true]) {
    const g = leaseFixture();
    g.lease.release = () => {
      throw new Error("不得回显秘密路径");
    };
    assert.throws(
      () =>
        runSparkplugMountSession(
          () => g.lease,
          () => {
            if (failed) throw new Error("不得回显原始诊断");
            return REPORT;
          },
        ),
      (error) => {
        assert.ok(error instanceof Error);
        assert.match(error.message, /秘密回收未确认/u);
        assert.doesNotMatch(error.message, /不得回显/u);
        return true;
      },
    );
  }
});

void test("Sparkplug 真实挂载入口拒绝缺失或附加确认参数", () => {
  const entry = fileURLToPath(new URL("./sparkplug-broker-mount.mjs", import.meta.url));
  for (const args of [[], ["--confirm-sparkplug-credential-mount", "其他"]]) {
    const result = spawnSync(process.execPath, [entry, ...args], { encoding: "utf8" });
    assert.equal(result.status, 1);
    assert.equal(result.stdout, "");
    assert.match(result.stderr, /需要唯一固定凭据挂载确认参数/u);
  }
});

void test("Sparkplug 路径拒绝全部 ASCII 控制字符并保留合法空格", () => {
  for (let code = 0; code <= 127; code += 1) {
    if (code >= 32 && code !== 127) continue;
    const value = NORMAL.replace("Lab User", "Lab" + String.fromCodePoint(code) + "User");
    assert.throws(() => sparkplugCredentialSource(value), /凭据来源路径无效/u);
  }
  assert.equal(sparkplugCredentialSource(SOURCE), NORMAL);
});

void test("Sparkplug 两个真实停止态入口正确确认后加载模块并在替身处安全终止", () => {
  const marker = "Sparkplug Docker Runner 替身已到达";
  const runner = new URL("./docker-opcua-lab.mjs", import.meta.url).href;
  const source = `
export function createLocalDockerRunner() {
  process.stderr.write(${JSON.stringify(marker + "\n")});
  throw new Error("不得回显的 Docker 替身异常");
}
`;
  const preload = `
import { registerHooks } from "node:module";
registerHooks({
  load(url, context, nextLoad) {
    if (url === ${JSON.stringify(runner)}) {
      return { format: "module", shortCircuit: true, source: ${JSON.stringify(source)} };
    }
    return nextLoad(url, context);
  },
});
`;
  for (const [entry, confirmation, diagnostic] of [
    [
      "./sparkplug-broker-mount.mjs",
      "--confirm-sparkplug-credential-mount",
      "Sparkplug 只读凭据挂载验收未完成，外部异常已脱敏",
    ],
    [
      "./sparkplug-broker-isolation.mjs",
      "--confirm-sparkplug-stopped-only",
      "Sparkplug 固定停止态验收未完成，外部异常已脱敏",
    ],
  ]) {
    const result = spawnSync(
      process.execPath,
      [
        "--import",
        "data:text/javascript," + encodeURIComponent(preload),
        fileURLToPath(new URL(entry, import.meta.url)),
        confirmation,
      ],
      { encoding: "utf8", timeout: 10000 },
    );
    assert.ifError(result.error);
    assert.equal(result.signal, null);
    assert.equal(result.status, 1);
    assert.equal(result.stdout, "");
    assert.equal(result.stderr, marker + "\n" + diagnostic + "\n");
  }
});
