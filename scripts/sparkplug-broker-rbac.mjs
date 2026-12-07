import { Buffer } from "node:buffer";
import { pbkdf2Sync, randomBytes } from "node:crypto";

const TOPICS = Object.freeze([
  "spBv1.0/ADuiLab/NBIRTH/Node",
  "spBv1.0/ADuiLab/DBIRTH/Node/Device",
  "spBv1.0/ADuiLab/DDATA/Node/Device",
  "spBv1.0/ADuiLab/NDEATH/Node",
  "spBv1.0/ADuiLab/DDEATH/Node/Device",
]);
const ITERATIONS = 210000;

/** 固定上游扩展配置；认证失败不得委托下一扩展，仍须实机移除默认扩展。 */
export const SPARKPLUG_RBAC_EXTENSION_CONFIG = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<extension-configuration>
  <credentials-reload-interval>60</credentials-reload-interval>
  <password-type>HASHED</password-type>
  <next-extension-instead-of-fail>false</next-extension-instead-of-fail>
</extension-configuration>
`;

function validPassword(value) {
  return (
    typeof value === "string" &&
    /^[A-Za-z0-9_-]{43}$/u.test(value) &&
    Buffer.from(value, "base64url").toString("base64url") === value
  );
}

function hashPassword(password) {
  const salt = randomBytes(32);
  const hash = pbkdf2Sync(password, salt, ITERATIONS, 64, "sha512");
  return `${salt.toString("base64")}:${ITERATIONS}:${hash.toString("base64")}`;
}

function user(name, role, hash) {
  return `    <user><name>${name}</name><password>${hash}</password><roles><id>${role}</id></roles></user>`;
}

function role(id, activity) {
  const permissions = TOPICS.map((topic) => {
    const qos = activity === "SUBSCRIBE" || topic === TOPICS[3] ? "ONE" : "ZERO";
    const retain = activity === "PUBLISH" ? "NOT_RETAINED" : "ALL";
    return `      <permission><topic>${topic}</topic><activity>${activity}</activity><qos>${qos}</qos><retain>${retain}</retain><shared-subscription>NOT_SHARED</shared-subscription></permission>`;
  });
  return `    <role><id>${id}</id><permissions>\n${permissions.join("\n")}\n    </permissions></role>`;
}

/** 仅返回内存中的固定候选 XML，不落盘、不输出口令、不授予 Broker 启动许可。 */
export function createSparkplugRbacCredentials(gatewayPassword, edgePassword) {
  if (
    !validPassword(gatewayPassword) ||
    !validPassword(edgePassword) ||
    gatewayPassword === edgePassword
  ) {
    throw new Error("Sparkplug RBAC 需要两份独立规范实验凭据");
  }
  const gateway = user("lab-sparkplug-gateway", "gateway-read", hashPassword(gatewayPassword));
  const edge = user("lab-sparkplug-edge", "edge-publish", hashPassword(edgePassword));
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<file-rbac>
  <users>
${gateway}
${edge}
  </users>
  <roles>
${role("gateway-read", "SUBSCRIBE")}
${role("edge-publish", "PUBLISH")}
  </roles>
</file-rbac>
`;
}
