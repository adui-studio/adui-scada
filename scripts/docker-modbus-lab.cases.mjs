import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  parseCommand,
  validateModbusEvidence,
} from "./docker-modbus-lab.mjs";

const compose = readFileSync(
  new URL("../deploy/docker/compose.modbus-lab.yaml", import.meta.url),
  "utf8",
);
const dockerfile = readFileSync(
  new URL("../deploy/docker/Dockerfile.modbus-lab", import.meta.url),
  "utf8",
);
const runner = readFileSync(new URL("./docker-modbus-lab.mjs", import.meta.url), "utf8");
const sharedRunner = readFileSync(new URL("./docker-opcua-lab.mjs", import.meta.url), "utf8");
const gateway = readFileSync(
  new URL("../apps/gateway/src/modbus-lab-main.ts", import.meta.url),
  "utf8",
);
const simulator = readFileSync(
  new URL("../apps/modbus-simulator/src/server.mjs", import.meta.url),
  "utf8",
);
const simulatorEntry = readFileSync(
  new URL("../apps/modbus-simulator/src/server-main.mjs", import.meta.url),
  "utf8",
);
const envFile = readFileSync(
  new URL("../deploy/docker/modbus-lab.env", import.meta.url),
  "utf8",
);

function createEvidenceRecords() {
  const qualities = ["GOOD", "GOOD", "UNCERTAIN", "BAD", "GOOD", "GOOD"];
  const levelValues = [40, 41, 42, null, 44, 45];
  const records = [];
  for (let index = 0; index < 18; index += 1) {
    const phase = index % 6;
    records.push({
      mode: "SIMULATION",
      transport: "MODBUS_TCP",
      batch: {
        contractVersion: 1,
        sessionId: "modbus-12345678-1234-4234-8234-123456789abc",
        batchSequence: index + 1,
        kind: index === 0 ? "snapshot" : "delta",
        samples: [
          {
            tagId: "lab.modbus.running",
            value: phase % 2 === 0,
            quality: "GOOD",
            sourceTimestamp: null,
          },
          {
            tagId: "lab.modbus.alarm",
            value: phase === 4,
            quality: "GOOD",
            sourceTimestamp: null,
          },
          {
            tagId: "lab.modbus.level",
            value: levelValues[phase],
            quality: qualities[phase],
            sourceTimestamp: null,
          },
          {
            tagId: "lab.modbus.pressure",
            value: 12 + phase * 0.25,
            quality: "GOOD",
            sourceTimestamp: null,
          },
        ],
      },
    });
  }
  records.push({
    mode: "SIMULATION",
    transport: "MODBUS_TCP",
    verification: {
      status: "PASS",
      readCount: 18,
      sampleCount: 72,
      levelQualities: ["BAD", "GOOD", "UNCERTAIN"],
    },
  });
  return records;
}

function serializeRecords(records) {
  return records.map((record) => JSON.stringify(record)).join("\n");
}

void test("Modbus Docker Runner 仅接受固定命令和显式清理确认", () => {
  assert.equal(parseCommand(["run"]), "run");
  assert.equal(parseCommand(["status"]), "status");
  assert.equal(parseCommand(["logs"]), "logs");
  assert.equal(parseCommand(["down", "--confirm-cleanup-modbus-lab"]), "down");
  assert.throws(() => parseCommand(["run", "--force"]), /不接受额外参数/u);
  assert.throws(() => parseCommand(["down"]), /必须显式确认/u);
  assert.throws(
    () => parseCommand(["down", "--confirm-cleanup-opcua-lab"]),
    /必须显式确认/u,
  );
});

void test("Modbus Docker Runner 必须核验 18 批和 72 个真实结构化样本", () => {
  assert.deepEqual(
    validateModbusEvidence(serializeRecords(createEvidenceRecords())),
    {
      readCount: 18,
      sampleCount: 72,
      levelQualities: ["BAD", "GOOD", "UNCERTAIN"],
    },
  );
});

void test("Modbus Docker 证据拒绝批次缺失、源时间伪造和质量覆盖缺口", () => {
  const missing = createEvidenceRecords();
  missing.splice(4, 1);
  assert.throws(
    () => validateModbusEvidence(serializeRecords(missing)),
    /18 次只读采样/u,
  );

  const timestamp = createEvidenceRecords();
  timestamp[0].batch.samples[0].sourceTimestamp = "2026-12-03T00:00:00.000Z";
  assert.throws(
    () => validateModbusEvidence(serializeRecords(timestamp)),
    /空源时间/u,
  );

  const noUncertain = createEvidenceRecords();
  for (const record of noUncertain.slice(0, 18)) {
    if (record.batch.samples[2].quality === "UNCERTAIN") {
      record.batch.samples[2].quality = "GOOD";
    }
  }
  noUncertain[18].verification.levelQualities = ["BAD", "GOOD"];
  assert.throws(
    () => validateModbusEvidence(serializeRecords(noUncertain)),
    /未覆盖 GOOD、UNCERTAIN、BAD/u,
  );
});

void test("Modbus Docker Compose 仅创建 internal 双容器且不发布端口或挂载卷", () => {
  assert.match(compose, /internal:\s*true/u);
  assert.match(compose, /modbus-simulator:/u);
  assert.match(compose, /gateway:/u);
  assert.match(compose, /condition:\s*service_healthy/u);
  assert.match(compose, /read_only:\s*true/u);
  assert.match(compose, /cap_drop:\s*\["ALL"\]/u);
  assert.match(compose, /no-new-privileges:true/u);
  assert.match(compose, /pids_limit:/u);
  assert.match(compose, /mem_limit:/u);
  assert.match(compose, /cpus:/u);
  assert.doesNotMatch(compose, /^\s+ports:/mu);
  assert.doesNotMatch(compose, /^\s+volumes:/mu);
  assert.doesNotMatch(compose, /docker\.sock|\/var\/run\/docker\.sock/u);
  assert.doesNotMatch(compose, /\$\{[^}]+\}/u);
  assert.match(envFile, /不读取根目录/u);
});

void test("Modbus Docker 镜像固定基础摘要并仅安装 Gateway 与模拟器生产依赖", () => {
  assert.match(dockerfile, /node:24\.18\.0-bookworm@sha256:[0-9a-f]{64}/u);
  assert.match(dockerfile, /node:24\.18\.0-bookworm-slim@sha256:[0-9a-f]{64}/u);
  assert.match(
    dockerfile,
    /pnpm install --prod --filter @adui\/scada-gateway --filter @adui\/scada-modbus-simulator --frozen-lockfile --ignore-scripts/u,
  );
  assert.match(dockerfile, /USER node/u);
  assert.match(dockerfile, /CMD \["node", "apps\/modbus-simulator\/src\/server-main\.mjs"\]/u);
  assert.match(dockerfile, /CMD \["node", "apps\/gateway\/src\/modbus-lab-main\.ts"\]/u);
  assert.doesNotMatch(dockerfile, /serialport/u);
});

void test("Modbus Docker Gateway 必须使用固定 profile、18 批/1100ms 和空源时间", () => {
  assert.match(gateway, /new GatewayAcquisitionHost/u);
  assert.match(
    gateway,
    /createGatewayAdapter\(\{\s*protocol:\s*"modbus",\s*profile:\s*"docker"\s*\}\)/u,
  );
  assert.match(gateway, /const BATCH_COUNT = 18/u);
  assert.match(gateway, /const SAMPLE_INTERVAL_MS = 1100/u);
  assert.match(gateway, /sourceTimestamp !== null/u);
  assert.match(gateway, /transport: "MODBUS_TCP"/u);
  assert.doesNotMatch(gateway, /createModbusTcpGatewayDriver/u);
});

void test("Modbus 模拟器必须固定 Unit ID 并为写功能码显式返回非法功能码", () => {
  assert.match(simulator, /const MODBUS_UNIT_ID = 1/u);
  assert.match(simulator, /const MODBUS_PORT = 1502/u);
  assert.match(simulator, /setCoil: rejectWrite/u);
  assert.match(simulator, /setRegister: rejectWrite/u);
  assert.match(simulator, /setRegisterArray: rejectWrite/u);
  assert.match(simulator, /modbusException\(0x01/u);
  assert.match(simulatorEntry, /startModbusLabServer\("docker"\)/u);
  assert.doesNotMatch(simulator, /connectTCP|writeCoil\(/u);
});

void test("Modbus Docker Runner 复用本机 Docker 预检并在证据通过后才清理", () => {
  assert.match(sharedRunner, /export function createLocalDockerRunner/u);
  assert.match(runner, /createLocalDockerRunner\(\)/u);
  assert.match(runner, /validateModbusEvidence\(gatewayLogs\)/u);
  assert.ok(
    runner.indexOf("validateModbusEvidence(gatewayLogs)") <
      runner.indexOf('compose(["down", "--remove-orphans"])'),
  );
  assert.match(runner, /docker:modbus:lab:logs/u);
});


void test("Modbus Docker 状态入口同时核对容器、网络和卷残留", () => {
  assert.match(
    runner,
    /function showStatus\(\)[\s\S]*?residualResources\(run\)/u,
  );
  assert.match(runner, /function residualResources\(run\)/u);
});
