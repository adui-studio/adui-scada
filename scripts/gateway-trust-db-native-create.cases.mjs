import assert from "node:assert/strict";
import test from "node:test";
import { executeGatewayTrustNativeStoppedCreation } from "./gateway-trust-db-native-create.mjs";

const databaseId = "a".repeat(64);
const toolId = "b".repeat(64);
const beforeFailure = "可信采集双容器创建前证据已漂移；禁止重试或接管";
const approvalFailure = "可信采集原生工具镜像风险与操作授权尚未获批准；未创建或启动容器";
const createFailure = "可信采集双容器创建结果未确认；禁止重试或自动删除";
const afterFailure = "可信采集双容器创建后证据未通过；禁止启动、重试或自动删除";

function fixture() {
  /** @type {string[]} 固定阶段调用名册。 */
  const calls = [];
  const record = Object.freeze({ toolId, startupAdmitted: false });
  const state = {
    beforeCount: 0,
    failBefore: 0,
    deny: false,
    failCreate: false,
    failAfter: false,
    returnedId: toolId,
  };
  const ports = {
    databaseId,
    verifyBefore: () => {
      calls.push("复验");
      state.beforeCount += 1;
      if (state.failBefore === state.beforeCount) throw new Error("模拟外部复验秘密");
    },
    assertApproved: () => {
      calls.push("审批");
      if (state.deny) throw new Error("模拟外部审批秘密");
    },
    createStopped: () => {
      calls.push("创建");
      if (state.failCreate) throw new Error("模拟未知创建结果秘密");
      return state.returnedId;
    },
    verifyCreated: (/** @type {string} 完整工具容器标识。 */ id) => {
      calls.push("后置");
      assert.equal(id, toolId);
      if (state.failAfter) throw new Error("模拟外部后置秘密");
      return record;
    },
  };
  return { calls, record, state, ports };
}

void test("内部创建编排按复验、审批、再次复验、一次创建和后置审核执行", () => {
  const f = fixture();
  assert.equal(executeGatewayTrustNativeStoppedCreation(f.ports), f.record);
  assert.deepEqual(f.calls, ["复验", "审批", "复验", "创建", "后置"]);
  assert.equal(f.record.startupAdmitted, false);
});

void test("原数据库完整标识无效或首次复验失败时不进入审批", () => {
  const f = fixture();
  assert.throws(() => executeGatewayTrustNativeStoppedCreation({ ...f.ports, databaseId: "a" }), {
    message: beforeFailure,
  });
  assert.deepEqual(f.calls, []);
  f.state.failBefore = 1;
  assert.throws(() => executeGatewayTrustNativeStoppedCreation(f.ports), {
    message: beforeFailure,
  });
  assert.deepEqual(f.calls, ["复验"]);
});

void test("独立审批拒绝时不执行第二次复验或创建", () => {
  const f = fixture();
  f.state.deny = true;
  assert.throws(() => executeGatewayTrustNativeStoppedCreation(f.ports), {
    message: approvalFailure,
  });
  assert.deepEqual(f.calls, ["复验", "审批"]);
});

void test("布尔或异步审批返回不能被误判为同步通过", () => {
  for (const result of [true, false, Promise.resolve()]) {
    const f = fixture();
    const ports = { ...f.ports, assertApproved: () => result };
    assert.throws(
      () => Reflect.apply(executeGatewayTrustNativeStoppedCreation, undefined, [ports]),
      { message: approvalFailure },
    );
    assert.deepEqual(f.calls, ["复验"]);
  }
});

void test("非同步复验结果拒绝进入后续操作", () => {
  for (const result of [false, Promise.resolve()]) {
    const f = fixture();
    const ports = { ...f.ports, verifyBefore: () => result };
    assert.throws(
      () => Reflect.apply(executeGatewayTrustNativeStoppedCreation, undefined, [ports]),
      { message: beforeFailure },
    );
    assert.deepEqual(f.calls, []);
  }
});

void test("审批后的第二次复验漂移拒绝创建", () => {
  const f = fixture();
  f.state.failBefore = 2;
  assert.throws(() => executeGatewayTrustNativeStoppedCreation(f.ports), {
    message: beforeFailure,
  });
  assert.deepEqual(f.calls, ["复验", "审批", "复验"]);
});

void test("创建结果未知时只尝试一次并保持固定脱敏诊断", () => {
  const f = fixture();
  f.state.failCreate = true;
  assert.throws(() => executeGatewayTrustNativeStoppedCreation(f.ports), {
    message: createFailure,
  });
  assert.deepEqual(f.calls, ["复验", "审批", "复验", "创建"]);
});

void test("创建返回短标识、非法标识或数据库自身标识均拒绝后置审核", () => {
  for (const returnedId of [
    "",
    "b".repeat(12),
    "B".repeat(64),
    toolId + "\n",
    toolId + "\n" + databaseId,
    databaseId,
  ]) {
    const f = fixture();
    f.state.returnedId = returnedId;
    assert.throws(() => executeGatewayTrustNativeStoppedCreation(f.ports), {
      message: createFailure,
    });
    assert.deepEqual(f.calls, ["复验", "审批", "复验", "创建"]);
  }
});

void test("创建后审核失败不返回记录、不自动重试或执行其他操作", () => {
  const f = fixture();
  f.state.failAfter = true;
  assert.throws(() => executeGatewayTrustNativeStoppedCreation(f.ports), { message: afterFailure });
  assert.deepEqual(f.calls, ["复验", "审批", "复验", "创建", "后置"]);
});

void test("创建后记录必须冻结并绑定本次工具身份，不接受异步或准入记录", () => {
  for (const result of [
    undefined,
    null,
    Promise.resolve(),
    { toolId, startupAdmitted: false },
    Object.freeze({ toolId: databaseId, startupAdmitted: false }),
    Object.freeze({ toolId, startupAdmitted: true }),
  ]) {
    const f = fixture();
    const ports = { ...f.ports, verifyCreated: () => result };
    assert.throws(
      () => Reflect.apply(executeGatewayTrustNativeStoppedCreation, undefined, [ports]),
      { message: afterFailure },
    );
    assert.deepEqual(f.calls, ["复验", "审批", "复验", "创建"]);
  }
});
