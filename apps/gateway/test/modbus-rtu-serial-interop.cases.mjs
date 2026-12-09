import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import process from "node:process";
import { test } from "node:test";

const root = new URL("../../../", import.meta.url);
const simulator = new URL("../lab/modbus-rtu-serial-simulator.mjs", import.meta.url);
const interop = new URL("./modbus-rtu-serial-interop.mjs", import.meta.url);

function runWithoutConfirmation(target) {
  return spawnSync(process.execPath, [fileURLToPath(target)], {
    cwd: fileURLToPath(root),
    encoding: "utf8",
    shell: false,
    windowsHide: true,
    timeout: 5000,
  });
}

void test("串口模拟器缺少唯一确认参数时拒绝启动", () => {
  const result = runWithoutConfirmation(simulator);
  assert.equal(result.error, undefined);
  assert.equal(result.status, 1);
  assert.equal(result.stdout, "");
  assert.match(result.stderr, /必须显式确认启动/u);
});

void test("串口互操作缺少唯一确认参数时拒绝启动", () => {
  const result = runWithoutConfirmation(interop);
  assert.equal(result.error, undefined);
  assert.equal(result.status, 1);
  assert.equal(result.stdout, "");
  assert.match(result.stderr, /必须显式确认执行/u);
});

void test("串口模拟器在生产环境拒绝打开任何端口", () => {
  const result = spawnSync(
    process.execPath,
    [fileURLToPath(simulator), "--confirm-modbus-rtu-serial-simulator"],
    {
      cwd: fileURLToPath(root),
      encoding: "utf8",
      env: { ...process.env, NODE_ENV: "production" },
      shell: false,
      windowsHide: true,
      timeout: 5000,
    },
  );
  assert.equal(result.error, undefined);
  assert.equal(result.status, 1);
  assert.equal(result.stdout, "");
  assert.match(result.stderr, /禁止在生产环境运行/u);
});

void test("串口互操作在生产环境拒绝启动任何子进程", () => {
  const result = spawnSync(
    process.execPath,
    [fileURLToPath(interop), "--confirm-modbus-rtu-serial-interop"],
    {
      cwd: fileURLToPath(root),
      encoding: "utf8",
      env: { ...process.env, NODE_ENV: "production" },
      shell: false,
      windowsHide: true,
      timeout: 5000,
    },
  );
  assert.equal(result.error, undefined);
  assert.equal(result.status, 1);
  assert.equal(result.stdout, "");
  assert.match(result.stderr, /禁止在生产环境运行/u);
});

const entryFixtures = [
  {
    source: simulator,
    path: "apps/gateway/lab/modbus-rtu-serial-simulator.mjs",
    confirmation: "--confirm-modbus-rtu-serial-simulator",
    unconfirmed: "必须显式确认启动 Modbus RTU 串口模拟器",
    production: "Modbus RTU 本机串口模拟器禁止在生产环境运行",
    diagnostic: "Modbus RTU 串口模拟器失败阶段：",
  },
  {
    source: interop,
    path: "apps/gateway/test/modbus-rtu-serial-interop.mjs",
    confirmation: "--confirm-modbus-rtu-serial-interop",
    unconfirmed: "必须显式确认执行 Modbus RTU 本机串口互操作",
    production: "Modbus RTU 本机串口互操作禁止在生产环境运行",
    diagnostic: "Modbus RTU 串口互操作失败阶段：",
  },
];

function withIsolatedEntries(action) {
  // 仅复制真实 CLI；隔离目录没有项目依赖、根环境文件或现场设备配置。
  const directory = mkdtempSync(join(tmpdir(), "adui-rtu-cli-"));
  try {
    for (const fixture of entryFixtures) {
      const target = join(directory, fixture.path);
      mkdirSync(dirname(target), { recursive: true });
      copyFileSync(fileURLToPath(fixture.source), target);
    }
    // 保留 Gateway 原有 ESM 模块边界，避免临时目录继承外部模块类型配置。
    writeFileSync(join(directory, "apps/gateway/package.json"), '{"type":"module"}\n');
    action(directory);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

function runIsolated(directory, fixture, args, env) {
  return spawnSync(process.execPath, [join(directory, fixture.path), ...args], {
    cwd: directory,
    encoding: "utf8",
    env: {
      ...process.env,
      NODE_ENV: "test",
      SCADA_GATEWAY_MODBUS_RTU_LAB_ENABLED: "false",
      SCADA_GATEWAY_MODBUS_RTU_PORT: "",
      SCADA_GATEWAY_MODBUS_RTU_SIMULATOR_PORT: "",
      ...env,
    },
    shell: false,
    windowsHide: true,
    timeout: 5000,
  });
}

function assertRejected(result, message) {
  assert.equal(result.error, undefined);
  assert.equal(result.status, 1);
  assert.equal(result.signal, null);
  assert.equal(result.stdout, "");
  assert.equal(result.stderr, message + "\n");
}

void test("串口两个入口在没有项目依赖时仍优先拒绝未确认和生产环境", () => {
  withIsolatedEntries((directory) => {
    for (const fixture of entryFixtures) {
      assertRejected(runIsolated(directory, fixture, [], {}), fixture.unconfirmed);
      assertRejected(
        runIsolated(directory, fixture, [fixture.confirmation], { NODE_ENV: "production" }),
        fixture.production,
      );
    }
  });
});

void test("串口两个入口确认后仍先检查实验开关且不依赖项目模块", () => {
  withIsolatedEntries((directory) => {
    for (const fixture of entryFixtures) {
      assertRejected(
        runIsolated(directory, fixture, [fixture.confirmation], {}),
        "必须显式启用 Modbus RTU 本机实验",
      );
      assertRejected(
        runIsolated(directory, fixture, [fixture.confirmation], {
          SCADA_GATEWAY_MODBUS_RTU_LAB_ENABLED: "true",
        }),
        fixture.diagnostic + "串口模块加载",
      );
    }
  });
});

void test("串口两个入口拒绝非法端点并输出固定脱敏诊断", () => {
  withIsolatedEntries((directory) => {
    const bindingPath = join(
      directory,
      "apps/gateway/src/drivers/modbus-rtu/serialport-binding.ts",
    );
    mkdirSync(dirname(bindingPath), { recursive: true });
    copyFileSync(
      fileURLToPath(new URL("../src/drivers/modbus-rtu/serialport-binding.ts", import.meta.url)),
      bindingPath,
    );
    for (const fixture of entryFixtures) {
      assertRejected(
        runIsolated(directory, fixture, [fixture.confirmation], {
          SCADA_GATEWAY_MODBUS_RTU_LAB_ENABLED: "true",
          SCADA_GATEWAY_MODBUS_RTU_PORT: "禁止回显的非法端点",
          SCADA_GATEWAY_MODBUS_RTU_SIMULATOR_PORT: "",
        }),
        fixture.diagnostic + "端点配置",
      );
    }
  });
});
