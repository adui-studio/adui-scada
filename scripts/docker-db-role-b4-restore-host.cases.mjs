import assert from "node:assert/strict";
import { test } from "node:test";
import {
  parseRestoreHostArgs,
  readRestoreHost,
  runRestoreHostCli,
} from "./docker-db-role-b4-restore-host.mjs";

const restoreId = "d".repeat(64);
const originalVolume = "original-postgres-volume";
const restoreVolume = "independent-restore-volume";
const endpoint = "npipe:////./pipe/dockerDesktopLinuxEngine";
const args = ["--confirm-readonly-restore-host", "--restore-id=" + restoreId];

function volume(name) {
  return {
    name,
    driver: "local",
    scope: "local",
    options: null,
    mountpoint: "/private/" + name,
  };
}

function mount(name) {
  return {
    Type: "volume",
    Name: name,
    Driver: "local",
    Destination: "/var/lib/postgresql",
    RW: true,
    Source: volume(name).mountpoint,
  };
}

function container(service, id, running) {
  return {
    name: "/adui-scada-" + service + "-1",
    id: id.repeat(64),
    image: "sha256:" + "e".repeat(64),
    project: "adui-scada",
    service,
    status: running ? "running" : "exited",
    running,
    paused: false,
    restarting: false,
    networkMode: "adui-scada_default",
    networks: {},
    bindings: {},
    ports: {},
    publishAll: false,
    privileged: false,
    pidMode: "",
    ipcMode: "private",
    restart: "unless-stopped",
    mounts: [],
  };
}

function fixture() {
  const postgres = container("postgres", "a", true);
  postgres.mounts = [
    mount(originalVolume),
    {
      Type: "bind",
      Name: "",
      Driver: "",
      Destination: "/docker-entrypoint-initdb.d/01-keycloak.sql",
      RW: false,
      Source: "/private/init-keycloak-db.sql",
    },
  ];
  const server = container("server", "b", false);
  const keycloak = container("keycloak", "c", false);
  const restore = {
    ...container("restore", "d", false),
    name: "/restore-container",
    networkMode: "none",
    networks: { none: {} },
    bindings: null,
    ports: { "5432/tcp": null },
    restart: "no",
    mounts: [mount(restoreVolume)],
  };
  const originalData = volume(originalVolume);
  const restoreData = volume(restoreVolume);
  const entries = new Map([
    ["adui-scada-postgres-1", postgres],
    ["adui-scada-server-1", server],
    ["adui-scada-keycloak-1", keycloak],
    [restoreId, restore],
    [originalVolume, originalData],
    [restoreVolume, restoreData],
  ]);
  const calls = [];
  const run = (command) => {
    calls.push(command);
    if (command[0] === "ps") {
      assert.deepEqual(command.slice(1, 3), ["-a", "--no-trunc"]);
      assert.deepEqual(command.slice(3, 5), ["--filter", "volume=" + restoreVolume]);
      assert.deepEqual(command.slice(5), ["--format", "{{.ID}}"]);
      return restoreId;
    }
    assert.equal(command[1], "inspect");
    assert.equal(command[2], "--format");
    assert.equal(command.length, 5);
    assert.ok(["container", "volume"].includes(command[0]));
    assert.equal(command[3].includes(".Config.Env"), false);
    assert.equal(command[3].includes("{{json .}}"), false);
    assert.ok(entries.has(command[4]));
    return JSON.stringify(entries.get(command[4]));
  };
  return {
    postgres,
    server,
    keycloak,
    restore,
    originalData,
    restoreData,
    calls,
    run,
  };
}

void test("只接受明确确认及真实完整恢复容器 ID", () => {
  assert.deepEqual(parseRestoreHostArgs(args), { restoreId });
  for (const invalid of [
    [],
    args.slice(0, 1),
    [...args, "--start"],
    [args[0], "--restore-id=abcd"],
    [args[0], "--restore-token=1234567890abcdef", args[1]],
  ]) {
    assert.throws(() => parseRestoreHostArgs(invalid), {
      message: "必须明确确认只读宿主核验并提供实际完整恢复容器 ID",
    });
  }
});

void test("两次只读目录匹配并输出有限证据，不输出挂载源路径", () => {
  const f = fixture();
  const report = readRestoreHost({ restoreId }, f.run);
  assert.equal(report.status, "B4_RESTORE_HOST_METADATA_VERIFIED");
  assert.equal(report.originalPostgresRunning, true);
  assert.equal(report.applicationServicesStopped, true);
  assert.equal(report.restoreStopped, true);
  assert.equal(report.networkIsolated, true);
  assert.equal(report.noPublishedPorts, true);
  assert.equal(report.distinctDataVolume, true);
  assert.equal(report.restoreVolumeExclusive, true);
  assert.match(report.hostFingerprint, /^[a-f0-9]{64}$/u);
  for (const flag of [
    "databaseAccessed",
    "databaseWritten",
    "restoreCatalogVerified",
    "rowAuthorizationVerified",
    "admissionPassed",
    "serviceSwitched",
  ]) {
    assert.equal(report[flag], false);
  }
  assert.equal(f.calls.length, 14);
  assert.deepEqual(f.calls.slice(0, 7), f.calls.slice(7));
  assert.doesNotMatch(JSON.stringify(report), /\/private\//u);
});

void test("拒绝原服务运行、恢复容器启动、容器身份替换和镜像漂移", () => {
  for (const mutate of [
    (f) => {
      f.server.running = true;
    },
    (f) => {
      f.keycloak.status = "running";
    },
    (f) => {
      f.restore.running = true;
    },
    (f) => {
      f.restore.id = "f".repeat(64);
    },
    (f) => {
      f.postgres.project = "other";
    },
    (f) => {
      f.restore.image = "sha256:" + "f".repeat(64);
    },
  ]) {
    const f = fixture();
    mutate(f);
    assert.throws(() => readRestoreHost({ restoreId }, f.run), /不一致/u);
  }
});

void test("拒绝联网、发布端口、特权或共享命名空间", () => {
  for (const changes of [
    { networkMode: "bridge" },
    { networks: { none: {}, bridge: {} } },
    { bindings: { "5432/tcp": [] } },
    { ports: { "5432/tcp": [{ HostPort: "5432" }] } },
    { publishAll: true },
    { privileged: true },
    { pidMode: "host" },
    { ipcMode: "host" },
    { restart: "always" },
  ]) {
    const f = fixture();
    Object.assign(f.restore, changes);
    assert.throws(() => readRestoreHost({ restoreId }, f.run), {
      message: "恢复容器网络、端口或运行隔离配置不一致",
    });
  }
});

void test("从真实挂载读取卷名并拒绝卷复用、额外挂载及共享卷", () => {
  for (const mutate of [
    (f) => {
      f.restore.mounts = [mount(originalVolume)];
    },
    (f) => {
      f.restore.mounts.push({
        Type: "bind",
        Destination: "/tmp",
        RW: false,
      });
    },
    (f) => {
      f.restoreData.mountpoint = f.originalData.mountpoint;
    },
    (f) => {
      f.restoreData.options = { device: "/private" };
    },
    (f) => {
      f.restore.mounts[0].RW = false;
    },
  ]) {
    const f = fixture();
    mutate(f);
    assert.throws(() => readRestoreHost({ restoreId }, f.run), /数据卷|数据库卷/u);
  }
  const shared = fixture();
  shared.run = (command) => {
    if (command[0] === "ps") return restoreId + "\n" + "f".repeat(64);
    return fixtureLookup(shared, command);
  };
  function fixtureLookup(value, command) {
    const originalRun = fixture().run;
    if (command[0] === "ps") return originalRun(command);
    const entries = new Map([
      ["adui-scada-postgres-1", value.postgres],
      ["adui-scada-server-1", value.server],
      ["adui-scada-keycloak-1", value.keycloak],
      [restoreId, value.restore],
      [originalVolume, value.originalData],
      [restoreVolume, value.restoreData],
    ]);
    assert.equal(command[1], "inspect");
    assert.ok(entries.has(command[4]));
    return JSON.stringify(entries.get(command[4]));
  }
  assert.throws(() => readRestoreHost({ restoreId }, shared.run), {
    message: "恢复数据卷被其他容器引用或未被目标容器独占",
  });
});

void test("拒绝两次目录间容器替换，错误不包含原始证据", () => {
  const f = fixture();
  let count = 0;
  assert.throws(
    () =>
      readRestoreHost({ restoreId }, (command) => {
        if (++count === 8) f.postgres.id = "f".repeat(64);
        return f.run(command);
      }),
    { message: "两次宿主目录证据不一致，禁止继续" },
  );
  assert.throws(
    () =>
      readRestoreHost({ restoreId }, () => {
        throw new Error("模拟敏感凭据");
      }),
    { message: "Docker 只读目录读取失败，内部诊断已脱敏" },
  );
});

void test("只允许 Windows 本机 Linux 引擎，实际 inspect 全部锁定同一端点", () => {
  const f = fixture();
  const calls = [];
  const run = (command) => {
    calls.push(command);
    if (command[0] === "context") return command[1] === "show" ? "desktop-linux" : endpoint;
    assert.deepEqual(command.slice(0, 2), ["--host", endpoint]);
    if (command[2] === "info") return "linux";
    return f.run(command.slice(2));
  };
  assert.equal(runRestoreHostCli(args, "win32", {}, run).databaseAccessed, false);
  assert.equal(calls.length, 17);
  for (const input of [
    { platform: "linux", env: {} },
    { platform: "win32", env: { DOCKER_HOST: "tcp://remote" } },
  ]) {
    assert.throws(
      () =>
        runRestoreHostCli(args, input.platform, input.env, () => {
          assert.fail("不允许调用 Docker");
        }),
      { message: "仅允许 Windows 本机 Docker Desktop，禁止连接环境覆盖" },
    );
  }
  assert.throws(
    () =>
      runRestoreHostCli(args, "win32", {}, (command) =>
        command[1] === "show" ? "remote" : "tcp://remote",
      ),
    { message: "仅允许 Windows 本机 Docker Desktop" },
  );
});

void test("目标容器缺失与目录格式错误使用不同固定诊断", () => {
  assert.throws(() => readRestoreHost({ restoreId }, () => ""), {
    message: "Docker 只读目录读取失败，内部诊断已脱敏",
  });
  assert.throws(() => readRestoreHost({ restoreId }, () => "{"), {
    message: "Docker 只读目录格式无效，内部诊断已脱敏",
  });
});

void test("新恢复编排可核对已创建和运行阶段，原公开入口仍只接受停止状态", () => {
  for (const state of ["created", "running"]) {
    const f = fixture();
    f.restore.status = state;
    f.restore.running = state === "running";
    const report = readRestoreHost({ restoreId }, f.run, state);
    assert.equal(report.restoreStopped, false);
    assert.equal(report.networkIsolated, true);
    assert.equal(report.restoreVolumeExclusive, true);
    assert.throws(() => readRestoreHost({ restoreId }, f.run), /维护状态不一致/u);
    f.restore.networkMode = "bridge";
    assert.throws(() => readRestoreHost({ restoreId }, f.run, state), /隔离配置不一致/u);
  }
  const f = fixture();
  assert.throws(() => readRestoreHost({ restoreId }, f.run, "paused"), /阶段状态无效/u);
});
