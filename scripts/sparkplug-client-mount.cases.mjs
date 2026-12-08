import assert from "node:assert/strict";
import { test } from "node:test";
import {
  sparkplugClientCredentialMountArgument,
  sparkplugCredentialMountArgument,
  verifySparkplugClientCredentialMount,
} from "./sparkplug-broker-mount-contract.mjs";

const DIR = "C:/Users/Lab User/Temp/adui-scada-sparkplug-secret-aB123z/";
const paths = Object.freeze({
  credentials: DIR + "credentials.xml",
  edge: DIR + "scada_sparkplug_edge_password",
  gateway: DIR + "scada_sparkplug_gateway_password",
});

function target(role) {
  return "/run/secrets/scada_sparkplug_" + role + "_password";
}

function model(role) {
  return {
    HostConfig: {
      Mounts: [
        {
          Type: "bind",
          Source: paths[role],
          Target: target(role),
          ReadOnly: true,
          BindOptions: { Propagation: "rprivate", CreateMountpoint: false },
        },
      ],
    },
    Mounts: [
      {
        Type: "bind",
        Source: paths[role],
        Destination: target(role),
        RW: false,
        Propagation: "rprivate",
      },
    ],
  };
}

void test("Sparkplug 客户端只构造各自固定口令绑定且 Broker 仍拒绝明文角色文件", () => {
  for (const role of ["edge", "gateway"]) {
    assert.equal(
      sparkplugClientCredentialMountArgument(role, paths),
      "type=bind,src=" +
        paths[role] +
        ",dst=" +
        target(role) +
        ",readonly,bind-propagation=rprivate",
    );
    assert.throws(() => sparkplugCredentialMountArgument(paths[role]), /凭据来源路径无效/u);
  }
  for (const role of ["broker", "__proto__", "", null]) {
    assert.throws(() => sparkplugClientCredentialMountArgument(role, paths), /客户端角色无效/u);
  }
});

void test("Sparkplug 客户端拒绝跨租约、角色交换、路径注入与额外字段", () => {
  const variants = [
    { ...paths, gateway: paths.gateway.replace("aB123z", "aB123y") },
    { ...paths, edge: paths.gateway },
    { ...paths, credentials: paths.edge },
    { ...paths, edge: paths.edge.replace("Lab User", "Lab,User") },
    { ...paths, edge: paths.edge.replace("Lab User", "..") },
    { ...paths, extra: true },
    { credentials: paths.credentials, gateway: paths.gateway },
  ];
  for (const variant of variants)
    assert.throws(() => sparkplugClientCredentialMountArgument("edge", variant), /凭据|租约/u);
  let read = false;
  const getter = {
    ...paths,
    get edge() {
      read = true;
      return paths.edge;
    },
  };
  assert.throws(() => sparkplugClientCredentialMountArgument("edge", getter), /凭据来源路径无效/u);
  assert.equal(read, false);
});

void test("Sparkplug 客户端双层挂载核验兼容已知 Docker Desktop 路径表示", () => {
  for (const role of ["edge", "gateway"]) {
    const tail = paths[role].slice(3);
    for (const source of [
      paths[role],
      "c:/" + tail,
      "/run/desktop/mnt/host/c/" + tail,
      "/host_mnt/c/" + tail,
    ]) {
      const value = model(role);
      value.HostConfig.Mounts[0].Source = source;
      value.Mounts[0].Source = source;
      assert.doesNotThrow(() => verifySparkplugClientCredentialMount(value, role, paths));
      value.Mounts.push({ Type: "tmpfs", Destination: "/tmp", RW: true });
      assert.doesNotThrow(() => verifySparkplugClientCredentialMount(value, role, paths));
    }
  }
});

void test("Sparkplug 客户端请求层拒绝角色漂移、可写和自动创建", () => {
  const changes = [
    (value) => {
      value.HostConfig.Mounts[0].Source = paths.gateway;
    },
    (value) => {
      value.HostConfig.Mounts[0].Target = target("gateway");
    },
    (value) => {
      value.HostConfig.Mounts[0].ReadOnly = false;
    },
    (value) => {
      value.HostConfig.Mounts[0].BindOptions.CreateMountpoint = true;
    },
    (value) => {
      value.HostConfig.Mounts[0].BindOptions.Propagation = "rshared";
    },
    (value) => {
      value.HostConfig.Mounts.push(value.HostConfig.Mounts[0]);
    },
  ];
  for (const change of changes) {
    const value = model("edge");
    change(value);
    assert.throws(
      () => verifySparkplugClientCredentialMount(value, "edge", paths),
      /HostConfig.Mounts/u,
    );
  }
});

void test("Sparkplug 客户端实际挂载拒绝其他角色、XML、额外目录、重复及写入", () => {
  const changes = [
    (value) => {
      value.Mounts[0].Source = paths.edge;
    },
    (value) => {
      value.Mounts[0].Source = paths.credentials;
    },
    (value) => {
      value.Mounts[0].RW = true;
    },
    (value) => {
      value.Mounts[0].Propagation = "shared";
    },
    (value) => {
      value.Mounts.push(value.Mounts[0]);
    },
    (value) => {
      value.Mounts.push({ Type: "tmpfs", Destination: "/run/secrets" });
    },
    (value) => {
      value.Mounts.push({ Type: "bind", Destination: "/var/run/docker.sock" });
    },
    (value) => {
      value.Mounts.length = 0;
    },
  ];
  for (const change of changes) {
    const value = model("gateway");
    change(value);
    assert.throws(() => verifySparkplugClientCredentialMount(value, "gateway", paths), /Mounts/u);
  }
});
