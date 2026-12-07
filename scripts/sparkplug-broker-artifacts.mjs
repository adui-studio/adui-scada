import { Buffer } from "node:buffer";
import { createHash } from "node:crypto";

// ADR-0081 固定发行元数据；不是 OCI 镜像摘要或二进制签名。
export const SPARKPLUG_BROKER_ARTIFACTS = Object.freeze({
  broker: Object.freeze({
    name: "hivemq-ce-2026.5.zip",
    size: 99875335,
    sha256: "fd005e535eca0baffb085e11b1512885d06ce00786f961701c76449816f7dec5",
  }),
  rbac: Object.freeze({
    name: "hivemq-file-rbac-extension-4.6.20.zip",
    size: 8705196,
    sha256: "339f5a7372c3c127687be715fb4937fa6548e9f6f286b569795420e2e57738f7",
  }),
});

/** 仅校验调用方已读入的固定归档字节，不下载、解压、执行或接受任意路径。 */
export function verifySparkplugBrokerArtifact(role, bytes) {
  if (role !== "broker" && role !== "rbac") throw new TypeError("Sparkplug 发行包角色无效");
  const expected = SPARKPLUG_BROKER_ARTIFACTS[role];
  if (!Buffer.isBuffer(bytes) || bytes.length !== expected.size) {
    throw new Error("Sparkplug 固定发行包字节数无效");
  }
  const digest = createHash("sha256").update(bytes).digest("hex");
  if (digest !== expected.sha256) throw new Error("Sparkplug 固定发行包摘要不匹配");
  // 仅表示本次所见字节一致，后续使用必须绑定同一不可变内容。
  return Object.freeze({ name: expected.name, size: expected.size, sha256: digest });
}

/** 双归档全部通过才返回取证结果；始终禁止据此启动 Broker。 */
export function verifySparkplugBrokerArtifacts(broker, rbac) {
  const artifacts = Object.freeze([
    verifySparkplugBrokerArtifact("broker", broker),
    verifySparkplugBrokerArtifact("rbac", rbac),
  ]);
  return Object.freeze({
    artifacts,
    artifactBytesVerified: true,
    imageSecurityVerified: false,
    extensionCompatibilityVerified: false,
    startupAdmitted: false,
    brokerStarted: false,
  });
}
