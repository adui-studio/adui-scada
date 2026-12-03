import assert from "node:assert/strict";
import { fork } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, mkdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import process from "node:process";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { OPCUA_LAB_NAMESPACE_URI, OPCUA_LAB_NODES } from "../src/fixture.mjs";

const endpoint = "opc.tcp://127.0.0.1:14840/UA/ADuiLab";

/** SDK 默认 PKI 目录依赖系统用户路径；为测试两端分别设置临时目录。 */
function isolatedEnvironment(directory) {
  return {
    PATH: process.env.PATH ?? "",
    SystemRoot: process.env.SystemRoot ?? "",
    WINDIR: process.env.WINDIR ?? "",
    HOME: directory,
    USERPROFILE: directory,
    APPDATA: directory,
    LOCALAPPDATA: directory,
    XDG_CONFIG_HOME: directory,
    XDG_DATA_HOME: directory,
    XDG_CACHE_HOME: directory,
    TMPDIR: directory,
    TMP: directory,
    TEMP: directory,
    // 模拟宿主环境存在同名变量；显式 local profile 仍必须保持回环监听。
    OPCUA_LAB_TRANSPORT: "docker",
    NODE_OPCUA_AUTO_ACCEPT_CERTS: "false",
  };
}

void test("独立 OPC UA 模拟进程真实读取节点、质量循环及拒绝写入", async () => {
  const directory = await mkdtemp(join(tmpdir(), "adui-opcua-"));
  const serverDir = join(directory, "server");
  const clientDir = join(directory, "client");
  const watchdog = setTimeout(() => process.exit(1), 120000);
  watchdog.unref();
  const oldEnv = { ...process.env };
  let child;
  let client;
  let session;
  try {
    await mkdir(serverDir);
    await mkdir(clientDir);
    // 测试文件由 Node 独立进程执行；必须在首次加载 SDK 之前隔离 PKI 路径。
    Object.assign(process.env, isolatedEnvironment(clientDir));
    const {
      OPCUAClient,
      AttributeIds,
      DataType,
      MessageSecurityMode,
      SecurityPolicy,
      StatusCodes,
    } = await import("node-opcua-client");
    const { startOpcUaLabServer } = await import("../src/server.mjs");
    await assert.rejects(startOpcUaLabServer("remote"), {
      name: "TypeError",
      message: "OPC UA 模拟服务器传输模式无效",
    });
    child = fork(fileURLToPath(new URL("./server-process.mjs", import.meta.url)), [], {
      env: isolatedEnvironment(serverDir),
      execArgv: [],
      stdio: ["ignore", "inherit", "inherit", "ipc"],
      windowsHide: true,
    });
    const [ready] = await once(child, "message", { signal: AbortSignal.timeout(45000) });
    assert.equal(ready, "ready");
    client = OPCUAClient.create({
      securityMode: MessageSecurityMode.None,
      securityPolicy: SecurityPolicy.None,
      endpointMustExist: true,
      connectionStrategy: { maxRetry: 0 },
      defaultTransactionTimeout: 5000,
      keepSessionAlive: false,
      requestedSessionTimeout: 10000,
    });
    await client.connect(endpoint);
    session = await client.createSession();
    const namespaces = await session.readNamespaceArray();
    const namespace = namespaces.indexOf(OPCUA_LAB_NAMESPACE_URI);
    assert.ok(namespace > 0, "固定实验命名空间必须存在");
    const nodes = OPCUA_LAB_NODES.map((node) => `ns=${namespace};s=${node.identifier}`);
    const read = () =>
      session.read(
        nodes.map((nodeId) => ({ nodeId, attributeId: AttributeIds.Value })),
        0,
      );
    const initial = await read();
    assert.deepEqual(
      initial.map((item) => item.value.value),
      [40, true, "模拟运行", null],
    );
    assert.deepEqual(
      initial.map((item) => item.statusCode.value),
      [
        StatusCodes.Good.value,
        StatusCodes.Good.value,
        StatusCodes.Good.value,
        StatusCodes.BadNoData.value,
      ],
    );
    assert.ok(initial[0].sourceTimestamp instanceof Date);

    const {
      createOpcUaLabGatewayDriver,
      OPCUA_GATEWAY_BINDINGS,
    } = await import("../../gateway/src/drivers/opcua/opcua-driver.ts");
    assert.deepEqual(
      OPCUA_GATEWAY_BINDINGS.map((binding) => [
        binding.identifier,
        binding.tagId,
        DataType[binding.dataType],
      ]),
      OPCUA_LAB_NODES.map((node) => [node.identifier, node.tagId, node.dataType]),
    );

    const cancelledDriver = createOpcUaLabGatewayDriver("local");
    const cancelled = new AbortController();
    cancelled.abort();
    await assert.rejects(cancelledDriver.connect(cancelled.signal), {
      name: "Error",
      message: "OPC UA 连接已取消",
    });
    await cancelledDriver.close();

    const driver = createOpcUaLabGatewayDriver("local");
    await driver.connect(new AbortController().signal);
    const gatewaySamples = await driver.read(new AbortController().signal);
    assert.deepEqual(
      gatewaySamples.map((sample) => sample.tagId),
      OPCUA_LAB_NODES.map((node) => node.tagId),
    );
    assert.deepEqual(
      gatewaySamples.map((sample) => sample.value),
      [40, true, "模拟运行", null],
    );
    assert.deepEqual(
      gatewaySamples.map((sample) => sample.quality),
      ["GOOD", "GOOD", "GOOD", "BAD"],
    );
    assert.ok(typeof gatewaySamples[0].sourceTimestamp === "string");
    await driver.close();
    await driver.close();
    await assert.rejects(driver.read(new AbortController().signal), {
      name: "Error",
      message: "OPC UA 驱动未连接",
    });
    await assert.rejects(driver.connect(new AbortController().signal), {
      name: "Error",
      message: "OPC UA 驱动不能重复连接",
    });
    const access = await session.read(
      nodes.flatMap((nodeId) => [
        { nodeId, attributeId: AttributeIds.AccessLevel },
        { nodeId, attributeId: AttributeIds.UserAccessLevel },
      ]),
      0,
    );
    assert.equal(access.length, 8);
    assert.ok(
      access.every(
        (item) => item.statusCode.value === StatusCodes.Good.value && item.value.value === 1,
      ),
      "四个实验节点的服务端权限必须为 CurrentRead",
    );
    const types = [DataType.Double, DataType.Boolean, DataType.String, DataType.Double];
    const attemptedValues = [99, false, "禁止写入", 1];
    const writes = await session.write(
      nodes.map((nodeId, index) => ({
        nodeId,
        attributeId: AttributeIds.Value,
        value: { value: { dataType: types[index], value: attemptedValues[index] } },
      })),
    );
    assert.equal(writes.length, 4);
    assert.ok(
      writes.every(
        (code) =>
          code.value === StatusCodes.BadNotWritable.value ||
          code.value === StatusCodes.BadUserAccessDenied.value,
      ),
      "真实写请求必须被服务端以权限错误拒绝",
    );
    const after = await read();
    assert.deepEqual(
      after.map((item) => item.value.value),
      initial.map((item) => item.value.value),
    );
    assert.deepEqual(
      after.map((item) => item.statusCode.value),
      initial.map((item) => item.statusCode.value),
    );
    assert.equal(after[0].sourceTimestamp?.toISOString(), initial[0].sourceTimestamp.toISOString());
    const unknown = await session.read({
      nodeId: `ns=${namespace};s=NotMapped`,
      attributeId: AttributeIds.Value,
    });
    assert.equal(unknown.statusCode.value, StatusCodes.BadNodeIdUnknown.value);
    const expected = [42, 44, null, 48, 50, 40];
    const qualities = [
      StatusCodes.Good,
      StatusCodes.Uncertain,
      StatusCodes.BadNoData,
      StatusCodes.Good,
      StatusCodes.Good,
      StatusCodes.Good,
    ];
    for (const [index, value] of expected.entries()) {
      const advanced = once(child, "message", { signal: AbortSignal.timeout(5000) });
      child.send("advance");
      assert.equal((await advanced)[0], "advanced");
      const frame = await read();
      assert.equal(frame[0].value.value, value);
      assert.equal(frame[0].statusCode.value, qualities[index].value);
    }
    const qualityDriver = createOpcUaLabGatewayDriver("local");
    await qualityDriver.connect(new AbortController().signal);
    const expectedDriverQualities = [
      [40, "GOOD"],
      [42, "GOOD"],
      [44, "UNCERTAIN"],
      [null, "BAD"],
    ];
    for (const [index, expectedSample] of expectedDriverQualities.entries()) {
      if (index > 0) {
        const advanced = once(child, "message", { signal: AbortSignal.timeout(5000) });
        child.send("advance");
        assert.equal((await advanced)[0], "advanced");
      }
      const samples = await qualityDriver.read(new AbortController().signal);
      const level = samples.find((sample) => sample.tagId === "lab.gateway.level");
      assert.ok(level);
      assert.deepEqual([level.value, level.quality], expectedSample);
    }
    await qualityDriver.close();
    await session.close();
    session = undefined;
    await client.disconnect();
    client = undefined;
    const exited = once(child, "exit", { signal: AbortSignal.timeout(10000) });
    child.send("stop");
    assert.deepEqual(await exited, [0, null], "模拟进程必须正常退出");
  } finally {
    try {
      try {
        if (session) await session.close();
      } finally {
        if (client) await client.disconnect();
      }
    } finally {
      try {
        if (child && child.exitCode === null && child.signalCode === null) {
          const exited = once(child, "exit", { signal: AbortSignal.timeout(5000) });
          child.kill("SIGKILL");
          await exited;
        }
        await rm(directory, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
      } finally {
        for (const key of Object.keys(isolatedEnvironment(clientDir))) {
          if (oldEnv[key] === undefined) delete process.env[key];
          else process.env[key] = oldEnv[key];
        }
        clearTimeout(watchdog);
      }
    }
  }
});
