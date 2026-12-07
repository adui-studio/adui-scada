import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { test } from "node:test";
import {
  SPARKPLUG_BROKER_ARTIFACTS,
  verifySparkplugBrokerArtifact,
  verifySparkplugBrokerArtifacts,
} from "./sparkplug-broker-artifacts.mjs";

void test("Sparkplug 固定发行包元数据与已评审 ADR 一致且不可修改", () => {
  assert.deepEqual(SPARKPLUG_BROKER_ARTIFACTS, {
    broker: {
      name: "hivemq-ce-2026.5.zip",
      size: 99875335,
      sha256: "fd005e535eca0baffb085e11b1512885d06ce00786f961701c76449816f7dec5",
    },
    rbac: {
      name: "hivemq-file-rbac-extension-4.6.20.zip",
      size: 8705196,
      sha256: "339f5a7372c3c127687be715fb4937fa6548e9f6f286b569795420e2e57738f7",
    },
  });
  assert.equal(Object.isFrozen(SPARKPLUG_BROKER_ARTIFACTS), true);
  assert.equal(Object.isFrozen(SPARKPLUG_BROKER_ARTIFACTS.broker), true);
  assert.equal(Object.isFrozen(SPARKPLUG_BROKER_ARTIFACTS.rbac), true);
});

void test("Sparkplug 拒绝任意角色、外部对象和错误长度", () => {
  for (const role of ["other", "__proto__", null, { name: "broker" }]) {
    assert.throws(() => verifySparkplugBrokerArtifact(role, Buffer.alloc(0)), /角色无效/u);
  }
  for (const bytes of [null, "zip", new Uint8Array(8705196), Buffer.alloc(0)]) {
    assert.throws(() => verifySparkplugBrokerArtifact("rbac", bytes), /字节数无效/u);
  }
});

void test("Sparkplug 相同字节数的伪造发行包必须因摘要不符拒绝", () => {
  for (const role of ["broker", "rbac"]) {
    const bytes = Buffer.alloc(SPARKPLUG_BROKER_ARTIFACTS[role].size);
    assert.throws(() => verifySparkplugBrokerArtifact(role, bytes), /摘要不匹配/u);
  }
});

void test("Sparkplug 双归档任一不合格均不能形成取证结果", () => {
  assert.throws(
    () => verifySparkplugBrokerArtifacts(Buffer.alloc(0), Buffer.alloc(0)),
    /字节数无效/u,
  );
  assert.throws(
    () => verifySparkplugBrokerArtifacts(Buffer.alloc(99875335), Buffer.alloc(8705196)),
    /摘要不匹配/u,
  );
});
