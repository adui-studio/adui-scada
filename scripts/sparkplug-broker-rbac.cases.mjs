import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { pbkdf2Sync } from "node:crypto";
import { test } from "node:test";
import {
  createSparkplugRbacCredentials,
  SPARKPLUG_RBAC_EXTENSION_CONFIG,
} from "./sparkplug-broker-rbac.mjs";

const gateway = Buffer.alloc(32, 1).toString("base64url");
const edge = Buffer.alloc(32, 2).toString("base64url");

void test("Sparkplug RBAC 固定扩展要求哈希认证且拒绝委托", () => {
  assert.equal(
    SPARKPLUG_RBAC_EXTENSION_CONFIG,
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<extension-configuration>
  <credentials-reload-interval>60</credentials-reload-interval>
  <password-type>HASHED</password-type>
  <next-extension-instead-of-fail>false</next-extension-instead-of-fail>
</extension-configuration>
`,
  );
});

void test("Sparkplug RBAC 双身份仅有五个精确方向权限及固定 QoS", () => {
  const xml = createSparkplugRbacCredentials(gateway, edge);
  const users = Array.from(
    xml.matchAll(
      /<user><name>([^<]+)<\/name><password>([^<]+)<\/password><roles><id>([^<]+)<\/id><\/roles><\/user>/gu,
    ),
    (match) => [match[1], match[3]],
  );
  assert.deepEqual(users, [
    ["lab-sparkplug-gateway", "gateway-read"],
    ["lab-sparkplug-edge", "edge-publish"],
  ]);
  const roles = Array.from(
    xml.matchAll(/<role><id>([^<]+)<\/id><permissions>([\s\S]*?)<\/permissions><\/role>/gu),
    (match) => ({
      id: match[1],
      permissions: Array.from(
        match[2].matchAll(
          /<permission><topic>([^<]+)<\/topic><activity>([^<]+)<\/activity><qos>([^<]+)<\/qos><retain>([^<]+)<\/retain><shared-subscription>([^<]+)<\/shared-subscription><\/permission>/gu,
        ),
        (permission) => permission.slice(1),
      ),
    }),
  );
  const suffixes = [
    "NBIRTH/Node",
    "DBIRTH/Node/Device",
    "DDATA/Node/Device",
    "NDEATH/Node",
    "DDEATH/Node/Device",
  ];
  assert.deepEqual(roles, [
    {
      id: "gateway-read",
      permissions: suffixes.map((suffix) => [
        `spBv1.0/ADuiLab/${suffix}`,
        "SUBSCRIBE",
        "ONE",
        "ALL",
        "NOT_SHARED",
      ]),
    },
    {
      id: "edge-publish",
      permissions: suffixes.map((suffix) => [
        `spBv1.0/ADuiLab/${suffix}`,
        "PUBLISH",
        suffix === "NDEATH/Node" ? "ONE" : "ZERO",
        "NOT_RETAINED",
        "NOT_SHARED",
      ]),
    },
  ]);
  assert.equal(xml.match(/<permission>/gu)?.length, 10);
  assert.equal(xml.includes(gateway), false);
  assert.equal(xml.includes(edge), false);
  assert.equal(xml.includes("NCMD"), false);
  assert.equal(xml.includes("DCMD"), false);
  assert.equal(xml.includes("STATE"), false);
});

void test("Sparkplug RBAC 哈希按上游原始密码字节契约生成独立随机盐", () => {
  const hashes = Array.from(
    createSparkplugRbacCredentials(gateway, edge).matchAll(/<password>([^<]+)<\/password>/gu),
    (match) => match[1],
  );
  const next = Array.from(
    createSparkplugRbacCredentials(gateway, edge).matchAll(/<password>([^<]+)<\/password>/gu),
    (match) => match[1],
  );
  assert.equal(hashes.length, 2);
  assert.equal(next.length, 2);
  const salts = new Set();
  for (const [index, hash] of [...hashes, ...next].entries()) {
    const [salt, iterations, digest] = hash.split(":");
    const password = index % 2 === 0 ? gateway : edge;
    const other = index % 2 === 0 ? edge : gateway;
    assert.equal(iterations, "210000");
    const bytes = Buffer.from(salt, "base64");
    assert.equal(bytes.length, 32);
    assert.equal(Buffer.from(digest, "base64").length, 64);
    assert.equal(pbkdf2Sync(password, bytes, 210000, 64, "sha512").toString("base64"), digest);
    assert.notEqual(pbkdf2Sync(other, bytes, 210000, 64, "sha512").toString("base64"), digest);
    salts.add(salt);
  }
  assert.equal(salts.size, 4);
});

void test("Sparkplug RBAC 拒绝共享、非规范和可注入的凭据", () => {
  for (const value of [
    null,
    {},
    "",
    gateway + "\n",
    gateway.slice(0, -1) + "B",
    "<password/>",
    edge,
  ]) {
    assert.throws(() => createSparkplugRbacCredentials(value, edge), /独立规范实验凭据/u);
  }
  assert.throws(() => createSparkplugRbacCredentials(gateway, gateway), /独立规范实验凭据/u);
});
