import assert from "node:assert/strict";
import { test } from "node:test";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import {
  assertGatewayTrustDualOperationRequest,
  createGatewayTrustDualOperationApproval,
} from "./gateway-trust-db-dual-approval.mjs";

const args = Object.freeze([
  "--confirm-create-gateway-trust-dual-resources",
  "--confirm-bootstrap-gateway-trust-dual-database",
  "--confirm-start-gateway-trust-dual-probe",
]);
const image = Object.freeze({
  imageId: "sha256:09e3758be961e89b9109b7fcceffc62ff47b871db8fb7130fff4da0f5532429e",
  targetDigest: "sha256:09e3758be961e89b9109b7fcceffc62ff47b871db8fb7130fff4da0f5532429e",
  manifestDigest: "sha256:e9947f0a7b20efad7b43c0f4434aa8b067f393f26685247b84eadc811182139e",
  configDigest: "sha256:d68d5886e2ad2cd9ed76fd3441b4748c987a0c5d4de168388473ed55d1398498",
  buildMetadataDigest: "sha256:4aafb9c060c0a3ca5f7f317c5cacb721dda40da9e6b031db5c269dfe75761f60",
  buildMetadataBound: true,
  toolImageApproved: false,
  startupAdmitted: false,
  imageContentVerified: false,
  imageSecurityVerified: false,
});
const db = Object.freeze({ containerId: "a".repeat(64), creationId: "b".repeat(32) });
const stopped = Object.freeze({
  databaseId: db.containerId,
  toolId: "c".repeat(64),
  imageId: image.imageId,
  toolCreationVerified: true,
  startupAdmitted: false,
});
const running = Object.freeze({
  ...stopped,
  bootstrapHandoff: true,
  toolStarted: false,
  databaseAuthenticated: false,
});
const denied = /独立审批缺失、已消费或证据不一致/u;
function fixture() {
  const runner = { run: () => undefined };
  const port = runner.run.bind(runner);
  runner.run = port;
  const approval = createGatewayTrustDualOperationApproval(args, "win32", runner, image);
  return { runner, port, approval };
}

void test("仅接受三个独立固定确认且不接受其他平台、缺项或额外参数", () => {
  assert.equal(assertGatewayTrustDualOperationRequest(args, "win32"), undefined);
  for (const bad of [
    [],
    args.slice(1),
    [args[0], args[0], args[2]],
    [...args].reverse(),
    [...args, "额外参数"],
  ]) {
    assert.throws(
      () => assertGatewayTrustDualOperationRequest(bad, "win32"),
      /三项独立固定操作确认/u,
    );
  }
  assert.throws(() => assertGatewayTrustDualOperationRequest(args, "linux"), /Windows 本机环境/u);
});

void test("每项镜像摘要和拒绝标志均绑定于已评审范围", () => {
  const runner = { run: () => undefined };
  for (const key of /** @type {const} 固定镜像摘要字段。 */ ([
    "imageId",
    "targetDigest",
    "manifestDigest",
    "configDigest",
    "buildMetadataDigest",
  ])) {
    const wrong = Object.freeze({ ...image, [key]: "sha256:" + "0".repeat(64) });
    assert.throws(
      () => createGatewayTrustDualOperationApproval(args, "win32", runner, wrong),
      /已评审的有限操作范围/u,
    );
  }
  for (const key of /** @type {const} 未获准的固定标志。 */ ([
    "buildMetadataBound",
    "toolImageApproved",
    "startupAdmitted",
    "imageContentVerified",
    "imageSecurityVerified",
  ])) {
    const wrong = Object.freeze({ ...image, [key]: !image[key] });
    assert.throws(
      () => createGatewayTrustDualOperationApproval(args, "win32", runner, wrong),
      /已评审的有限操作范围/u,
    );
  }
  assert.throws(
    () => createGatewayTrustDualOperationApproval(args, "win32", runner, { ...image }),
    /已评审的有限操作范围/u,
  );
});

void test("原记录按三项操作顺序消费且完成后不能重放", () => {
  const { approval, port } = fixture();
  approval.assertReady();
  approval.beginReservation();
  approval.bindDatabase(db);
  approval.consumeToolCreation(port, image, db);
  approval.bindStopped(stopped);
  approval.consumeDatabaseStartup(port, image, db, stopped);
  approval.bindRunning(running);
  approval.consumeProbeStartup(port, image, db, running);
  assert.throws(() => approval.consumeProbeStartup(port, image, db, running), denied);
  assert.throws(() => approval.assertReady(), denied);
});

void test("创建前拒绝跳过前置阶段、重复资源申请以及错误创建代次", () => {
  const first = fixture();
  assert.throws(() => first.approval.consumeToolCreation(first.port, image, db), denied);
  assert.throws(() => first.approval.assertReady(), denied);
  const second = fixture();
  second.approval.beginReservation();
  assert.throws(() => second.approval.beginReservation(), denied);
  const third = fixture();
  third.approval.beginReservation();
  assert.throws(
    () => third.approval.bindDatabase(Object.freeze({ ...db, creationId: "b".repeat(64) })),
    denied,
  );
});

void test("复制原镜像或数据库登记、错误端口均永久废止审批", () => {
  for (const mode of ["镜像", "数据库", "端口", "漂移"]) {
    const { approval, runner, port } = fixture();
    approval.beginReservation();
    approval.bindDatabase(db);
    if (mode === "漂移") runner.run = () => undefined;
    assert.throws(
      () =>
        approval.consumeToolCreation(
          mode === "端口" ? () => undefined : port,
          mode === "镜像" ? Object.freeze({ ...image }) : image,
          mode === "数据库" ? Object.freeze({ ...db }) : db,
        ),
      denied,
    );
    assert.throws(() => approval.consumeToolCreation(port, image, db), denied);
  }
});

void test("双停止态必须来自正确代次及独立工具容器，复制不得启动数据库", () => {
  for (const mode of ["错库", "同容器", "来源", "复制"]) {
    const { approval, port } = fixture();
    approval.beginReservation();
    approval.bindDatabase(db);
    approval.consumeToolCreation(port, image, db);
    if (mode === "复制") {
      approval.bindStopped(stopped);
      assert.throws(
        () => approval.consumeDatabaseStartup(port, image, db, Object.freeze({ ...stopped })),
        denied,
      );
    } else {
      assert.throws(
        () =>
          approval.bindStopped(
            Object.freeze({
              ...stopped,
              databaseId: mode === "错库" ? "e".repeat(64) : stopped.databaseId,
              toolId: mode === "同容器" ? db.containerId : stopped.toolId,
              toolCreationVerified: mode !== "来源",
            }),
          ),
        denied,
      );
    }
    assert.throws(() => approval.consumeDatabaseStartup(port, image, db, stopped), denied);
  }
});

void test("交接必须保持工具未启动和数据库未认证，复制交接不能启动探针", () => {
  for (const mode of ["已认证", "已启动", "错工具", "复制"]) {
    const { approval, port } = fixture();
    approval.beginReservation();
    approval.bindDatabase(db);
    approval.consumeToolCreation(port, image, db);
    approval.bindStopped(stopped);
    approval.consumeDatabaseStartup(port, image, db, stopped);
    if (mode === "复制") {
      approval.bindRunning(running);
      assert.throws(
        () => approval.consumeProbeStartup(port, image, db, Object.freeze({ ...running })),
        denied,
      );
    } else {
      assert.throws(
        () =>
          approval.bindRunning(
            Object.freeze({
              ...running,
              toolId: mode === "错工具" ? "d".repeat(64) : running.toolId,
              databaseAuthenticated: mode === "已认证",
              toolStarted: mode === "已启动",
            }),
          ),
        denied,
      );
    }
    assert.throws(() => approval.consumeProbeStartup(port, image, db, running), denied);
  }
});

void test("失败或退出撤销后不能继续且不会影响另一次显式申请的独立对象", () => {
  const first = fixture();
  const next = fixture();
  first.approval.beginReservation();
  first.approval.bindDatabase(db);
  first.approval.close();
  first.approval.close();
  assert.throws(() => first.approval.consumeToolCreation(first.port, image, db), denied);
  next.approval.assertReady();
  next.approval.close();
  assert.throws(() => next.approval.beginReservation(), denied);
});

void test("固定真实入口缺失或重复确认时以非零退出且无成功报告", () => {
  const entry = fileURLToPath(new URL("./gateway-trust-db-dual-run.mjs", import.meta.url));
  for (const invalid of [
    [],
    args.slice(0, 2),
    [args[0], args[0], args[2]],
    [...args, "额外参数"],
  ]) {
    const result = spawnSync(process.execPath, [entry, ...invalid], {
      input: "{}",
      encoding: "utf8",
      timeout: 5000,
      shell: false,
    });
    assert.equal(result.error, undefined);
    assert.equal(result.signal, null);
    assert.equal(result.status, 1);
    assert.equal(result.stdout, "");
    assert.match(result.stderr, /可信采集双容器实验未执行：需要三项独立固定操作确认/u);
  }
});
