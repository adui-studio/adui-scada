import assert from "node:assert/strict";
import { test } from "node:test";
import {
  resolveDockerBusinessHost,
  resolveDockerBusinessIdentityTarget,
} from "./docker-business-host.mjs";

const database = {
  password: "a".repeat(43),
  systemIdentifier: "123456789",
  storageHash: "b".repeat(64),
};
const binding = { ...database, password: "c".repeat(43) };

void test("Docker 联调地址只取实际发布端口，不使用 Vite 开发配置", () => {
  const host = resolveDockerBusinessHost(
    new Map([
      ["SCADA_REACT_DEV_PORT", "15173"],
      ["SCADA_VUE_DEV_PORT", "15174"],
      ["SCADA_REACT_HTTPS_PORT", "19480"],
      ["SCADA_VUE_HTTPS_PORT", "19481"],
      ["SCADA_LAB_KEYCLOAK_PORT", "19443"],
    ]),
  );
  assert.deepEqual(host, {
    origins: ["https://127.0.0.1:19480", "https://127.0.0.1:19481"],
    issuer: "https://127.0.0.1:19443/realms/adui-scada",
    databasePort: "15432",
  });
  assert.deepEqual(resolveDockerBusinessHost(new Map()).origins, [
    "https://127.0.0.1:18480",
    "https://127.0.0.1:18481",
  ]);
});

void test("拒绝冲突端口、远程地址和不匹配的宿主数据库端口", () => {
  for (const entries of [
    [["SCADA_LAB_POSTGRES_PORT", "5432"]],
    [["SCADA_REACT_HTTPS_PORT", "18481"]],
    [["SCADA_REACT_HTTPS_PORT", "https://example.org"]],
    [["SCADA_LAB_KEYCLOAK_PORT", "65536"]],
  ]) {
    assert.throws(() => resolveDockerBusinessHost(new Map(entries)), /固定数据库边界不一致/u);
  }
});

void test("管理端身份绑定固定本机数据库并要求已准备的独立角色绑定", () => {
  const host = resolveDockerBusinessHost(new Map());
  const target = resolveDockerBusinessIdentityTarget(host, database, binding);
  const url = new URL(target.connectionString);
  assert.equal(url.username, "adui_scada");
  assert.equal(url.password, database.password);
  assert.equal(url.hostname, "127.0.0.1");
  assert.equal(url.pathname, "/adui_scada");
  assert.equal(target.expectedSystemIdentifier, database.systemIdentifier);
  for (const change of [
    { password: database.password },
    { systemIdentifier: "999" },
    { storageHash: "d".repeat(64) },
  ]) {
    assert.throws(
      () => resolveDockerBusinessIdentityTarget(host, database, { ...binding, ...change }),
      /独立业务库不一致/u,
    );
  }
});
