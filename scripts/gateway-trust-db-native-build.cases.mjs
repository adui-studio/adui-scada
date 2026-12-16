import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import {
  nativeToolBootstrapArchives,
  nativeToolEntryFile,
  nativeToolEntryPath,
  nativeToolMaterialCommit,
  nativeToolSourceFiles,
  prepareGatewayTrustNativeToolBuildContext,
  reviewGatewayTrustNativeToolBuildContext,
  reviewGatewayTrustNativeToolInstalledSources,
  reviewNativeToolArchive,
  reviewNativeToolEntryFile,
  reviewNativeToolSourceFile,
} from "./gateway-trust-db-native-build.mjs";

// 来自固定 Git 对象的实际原文，不用合成 JSON 代替字节审核。
const gatewayManifest = Buffer.from(`{
  "name": "@adui/scada-gateway",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "dependencies": {
    "modbus-serial": "catalog:",
    "mqtt": "catalog:",
    "node-opcua-client": "catalog:"
  }
}
`);

/** 获取固定名册中的已知记录。 */
function gatewayEntry() {
  const entry = nativeToolSourceFiles.find(({ path }) => path === "apps/gateway/package.json");
  assert.ok(entry);
  return entry;
}

void test("固定材料绑定原提交、全部清单、完整锁和补丁", () => {
  assert.equal(nativeToolMaterialCommit, "380b605e2f292128df17b0db56c5062bd3f4bf08");
  assert.equal(nativeToolSourceFiles.length, 20);
  assert.equal(new Set(nativeToolSourceFiles.map(({ path }) => path)).size, 20);
  assert.equal(
    nativeToolSourceFiles.filter(({ path }) => path.endsWith("package.json")).length,
    17,
  );
  assert.equal(
    nativeToolSourceFiles.find(({ path }) => path === "pnpm-lock.yaml")?.blob,
    "c84d33e449f228fee0e2818966603a8713d78efb",
  );
  assert.ok(
    nativeToolSourceFiles.some(({ path }) => path === "patches/@mapbox__node-pre-gyp@2.0.3.patch"),
  );
  assert.ok(Object.isFrozen(nativeToolSourceFiles) && Object.isFrozen(gatewayEntry()));
});

void test("真实固定 Git 文件通过字节校验并记录独立摘要", () => {
  const report = reviewNativeToolSourceFile(gatewayManifest, gatewayEntry());
  assert.equal(report.blob, "06e16663e1c98452737fe84af30acc561395082a");
  assert.equal(report.size, 215);
  assert.equal(report.sha256, "0da5996c5674410c19922ac621e5d51b448d512e794775dd563252bc4221f30d");
  assert.ok(Object.isFrozen(report));
});

void test("固定源文件拒绝换行变化、同长度篡改和非字节输入", () => {
  assert.throws(
    () =>
      reviewNativeToolSourceFile(
        Buffer.concat([gatewayManifest, Buffer.from("\n")]),
        gatewayEntry(),
      ),
    /字节长度不匹配/u,
  );
  const changed = Buffer.from(gatewayManifest);
  changed[0] = 0;
  assert.throws(() => reviewNativeToolSourceFile(changed, gatewayEntry()), /Git 对象不匹配/u);
  assert.throws(
    () => reviewNativeToolSourceFile(gatewayManifest.toString(), gatewayEntry()),
    /字节长度不匹配/u,
  );
});

void test("归档审核使用真实 SHA-512 标准向量并拒绝固定归档替换", () => {
  const bytes = Buffer.from("abc");
  const expected = {
    path: "fixture.tgz",
    integrity:
      "sha512-3a81oZNherrMQXNJriBBMRLm+k6JqX6iCp7u5ktV05ohkpkqJ0/BqDa6PCOj/uu9RU1EI2Q86A4qmslPpUyknw==",
  };
  const report = reviewNativeToolArchive(bytes, expected);
  assert.equal(report.sha256, "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  assert.ok(Object.isFrozen(report));
  assert.throws(() => reviewNativeToolArchive(Buffer.from("abd"), expected), /完整性不匹配/u);
  assert.equal(nativeToolBootstrapArchives.length, 2);
  assert.equal(new Set(nativeToolBootstrapArchives.map(({ integrity }) => integrity)).size, 2);
  for (const archive of nativeToolBootstrapArchives) {
    assert.throws(() => reviewNativeToolArchive(bytes, archive), /完整性不匹配/u);
    assert.throws(() => reviewNativeToolArchive(Buffer.alloc(0), archive), /归档字节无效/u);
  }
});

void test("准备入口在读取 Git 或建立上下文之前拒绝缺失及伪造归档", () => {
  assert.throws(
    () => prepareGatewayTrustNativeToolBuildContext("不存在的仓库", new Map()),
    /归档名册不匹配/u,
  );
  /** @type {Map<string, Buffer>} 可用于构造额外名称负例的归档映射。 */
  const archives = new Map(
    nativeToolBootstrapArchives.map(({ path }) => [path, Buffer.from("伪造")]),
  );
  assert.throws(
    () => prepareGatewayTrustNativeToolBuildContext("不存在的仓库", archives),
    /完整性不匹配/u,
  );
  archives.delete(nativeToolBootstrapArchives[0].path);
  archives.set("其他归档.tgz", Buffer.from("伪造"));
  assert.throws(
    () => prepareGatewayTrustNativeToolBuildContext("不存在的仓库", archives),
    /归档字节无效/u,
  );
});

void test("独立上下文拒绝缺失、额外敏感路径和目录链接", (t) => {
  const root = mkdtempSync(join(tmpdir(), "adui-native-material-test-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const workspace = join(root, "workspace");
  const bootstrap = join(root, "bootstrap");
  mkdirSync(workspace);
  mkdirSync(bootstrap);
  assert.throws(
    () => reviewGatewayTrustNativeToolBuildContext(workspace, bootstrap),
    /缺少固定文件/u,
  );
  writeFileSync(join(workspace, ".env"), "合成敏感文件");
  assert.throws(
    () => reviewGatewayTrustNativeToolBuildContext(workspace, bootstrap),
    /未批准的路径或链接/u,
  );
  rmSync(join(workspace, ".env"));
  const other = join(root, "other");
  mkdirSync(other);
  symlinkSync(other, join(workspace, "apps"), "junction");
  assert.throws(
    () => reviewGatewayTrustNativeToolBuildContext(workspace, bootstrap),
    /未批准的路径或链接/u,
  );
});

void test("安装后固定材料拒绝清单字节变化，即使依赖目录存在", (t) => {
  const root = mkdtempSync(join(tmpdir(), "adui-native-source-test-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const entry of nativeToolSourceFiles) {
    const path = join(root, entry.path);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, Buffer.alloc(entry.size));
  }
  mkdirSync(join(root, "node_modules"));
  assert.throws(() => reviewGatewayTrustNativeToolInstalledSources(root), /Git 对象不匹配/u);
});

void test("独立构建定义固定平台与摘要、离线装配及禁止默认启动", () => {
  const recipe = readFileSync(
    new URL("../deploy/docker/Dockerfile.gateway-trust-native-tool", import.meta.url),
    "utf8",
  );
  assert.ok(
    recipe.includes(
      "node:24.18.0-bookworm@sha256:5711a0d445a1af54af9589066c646df387d1831a608226f4cd694fc59e745059",
    ),
  );
  assert.ok(
    recipe.includes(
      "node:24.18.0-bookworm-slim@sha256:6f7b03f7c2c8e2e784dcf9295400527b9b1270fd37b7e9a7285cf83b6951452d",
    ),
  );
  assert.ok(recipe.includes("RUN /opt/pnpm/pnpm fetch --store-dir /pnpm/store"));
  assert.ok(
    recipe.includes(
      "RUN --network=none /opt/pnpm/pnpm install --filter @adui/scada-server... --offline --frozen-lockfile --ignore-scripts",
    ),
  );
  assert.ok(recipe.includes("reviewGatewayTrustNativeToolBuildContext"));
  assert.ok(recipe.includes("reviewGatewayTrustNativeToolInstalledSources"));
  assert.ok(recipe.includes("reviewGatewayTrustNativeToolPayload"));
  assert.ok(recipe.includes('LABEL org.adui.scada.scope="gateway-trust-native-tool"'));
  assert.ok(recipe.includes("USER 10000:10000"));
  assert.ok(recipe.endsWith('ENTRYPOINT ["/bin/false"]\nCMD []\n'));
  assert.doesNotMatch(recipe, /^COPY\s+\.\s|^EXPOSE\s|^VOLUME\s|^RUN\s+npm\s/mu);
  assert.doesNotMatch(recipe, /prisma\s+db\s+update|\.env|prisma8-fresh-install/u);
});

void test("镜像内检查器只读且非 root 探针可读取，宿主材料仍保持私有", () => {
  const recipe = readFileSync(
    new URL("../deploy/docker/Dockerfile.gateway-trust-native-tool", import.meta.url),
    "utf8",
  );
  const source = readFileSync(
    new URL("./gateway-trust-db-native-build.mjs", import.meta.url),
    "utf8",
  );
  assert.ok(
    source.includes(
      'writeFileSync(join(context, "build.mjs"), checker, { flag: "wx", mode: 0o600 });',
    ),
  );
  assert.ok(recipe.includes("COPY --chmod=0444 build.mjs /materials/build.mjs\n"));
  const user = recipe.indexOf("USER 10000:10000\n");
  const probe = recipe.indexOf(
    "RUN --network=none --mount=type=bind,from=dependency-install,source=/materials/build.mjs,target=/tmp/build.mjs,ro",
  );
  assert.ok(user >= 0 && probe > user);
});

void test("独立固定工具入口绑定 Git 对象及 SHA-256，默认镜像入口仍拒绝", () => {
  const bytes = readFileSync(new URL("./gateway-trust-db-native-entry.mjs", import.meta.url));
  const proof = reviewNativeToolEntryFile(bytes);
  assert.equal(proof.blob, nativeToolEntryFile.blob);
  assert.equal(proof.size, nativeToolEntryFile.size);
  assert.equal(proof.sha256, nativeToolEntryFile.sha256);
  assert.equal(nativeToolEntryPath, "/workspace/native-entry.mjs");
  const changed = Buffer.from(bytes);
  changed[0] ^= 1;
  assert.throws(() => reviewNativeToolEntryFile(changed), /Git 对象不匹配/u);
  assert.throws(() => reviewNativeToolEntryFile(bytes.subarray(1)), /字节长度不匹配/u);
  const dockerfile = readFileSync(
    new URL("../deploy/docker/Dockerfile.gateway-trust-native-tool", import.meta.url),
    "utf8",
  );
  assert.ok(
    dockerfile.includes("COPY --chown=0:0 --chmod=0444 entry.mjs /workspace/native-entry.mjs"),
  );
  assert.ok(dockerfile.endsWith('ENTRYPOINT ["/bin/false"]\nCMD []\n'));
});
