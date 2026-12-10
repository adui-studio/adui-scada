import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { deriveNativeToolLockGraph } from "./gateway-trust-db-native-lock-graph.mjs";
import { readPinnedNativeToolLock, requireNativeToolLockConfirmation, reviewPinnedNativeToolLock } from "./gateway-trust-db-native-lock.mjs";

const integrity = "sha512-" + "A".repeat(86) + "==";
const patch = "a".repeat(64);
const patched = "helper@1.0.0(patch_hash=" + patch + ")";
const fixture = `---
lockfileVersion: '9.0'
importers:
  .:
    packageManagerDependencies:
      pnpm:
        specifier: 12.23.0
        version: 12.23.0
packages:
  boot-only@1.0.0:
    resolution: {integrity: ${integrity}}
snapshots:
  boot-only@1.0.0: {}
---
lockfileVersion: '9.0'
patchedDependencies:
  helper@1.0.0: ${patch}
importers:
  apps/server:
    dependencies:
      '@adui/scada-core':
        specifier: workspace:*
        version: link:../../packages/core
      '@prisma/orm-postgres':
        specifier: 'catalog:'
        version: 8.0.0-rc.25
      pg:
        specifier: 'catalog:'
        version: 8.23.1
    devDependencies:
      '@adui/tsconfig':
        specifier: workspace:*
        version: link:../../packages/tsconfig
      prisma:
        specifier: 'catalog:'
        version: 8.0.0-rc.35
packages:
  prisma@8.0.0-rc.35:
    resolution: {integrity: ${integrity}}
  '@prisma/orm-postgres@8.0.0-rc.25':
    resolution: {integrity: ${integrity}}
  pg@8.23.1:
    resolution: {integrity: ${integrity}}
  helper@1.0.0:
    resolution: {integrity: ${integrity}}
  peer@1.0.0:
    resolution: {integrity: ${integrity}}
    peerDependencies:
      pg: '*'
      optional-peer: '*'
    peerDependenciesMeta:
      optional-peer:
        optional: true
  optional@1.0.0:
    resolution: {integrity: ${integrity}}
    os: [linux]
    cpu: [x64]
    libc: [glibc]
  foreign@1.0.0:
    resolution: {integrity: ${integrity}}
    os: [win32]
snapshots:
  prisma@8.0.0-rc.35:
    dependencies:
      alias: '${patched}'
      peer: 1.0.0(pg@8.23.1)
    optionalDependencies:
      foreign: 1.0.0
      optional: 1.0.0
  '@prisma/orm-postgres@8.0.0-rc.25':
    dependencies:
      peer: 1.0.0(pg@8.23.1)(optional-peer@1.0.0)
  pg@8.23.1: {}
  '${patched}':
    dependencies:
      pg: 8.23.1
  peer@1.0.0(pg@8.23.1):
    dependencies:
      pg: 8.23.1
    transitivePeerDependencies:
      - optional-peer
  peer@1.0.0(pg@8.23.1)(optional-peer@1.0.0):
    dependencies:
      pg: 8.23.1
  optional@1.0.0:
    dependencies:
      prisma: 8.0.0-rc.35
    optional: true
  foreign@1.0.0: {}
`;

void test("固定工具图保留完整快照、别名、补丁、平台和工作区链接", () => {
  const graph = deriveNativeToolLockGraph(fixture);
  assert.deepEqual(graph.counts, { reachableSnapshots: 7, requiredSnapshots: 6, optionalOnlySnapshots: 1,
    compatibleEdges: 8, compatiblePeerEdges: 2, compatibleOptionalEdges: 1, platformExcludedSnapshots: 1,
    platformExcludedEdges: 1, workspaceLinks: 2 });
  assert.equal(graph.nodes.find((node) => node.snapshot === patched)?.patchHash, patch);
  assert.equal(graph.nodes.find((node) => node.name === "prisma")?.edges.find((edge) => edge.name === "alias")?.target, patched);
  assert.equal(graph.nodes.filter((node) => node.name === "peer").length, 2);
  assert.deepEqual(graph.excludedSnapshots, ["foreign@1.0.0"]);
  assert.equal(graph.nodes.some((node) => node.name === "boot-only"), false);
  assert.deepEqual(deriveNativeToolLockGraph(fixture), graph);
});

void test("同一快照由必需边到达时不再仅为可选依赖", () => {
  const graph = deriveNativeToolLockGraph(fixture.replace("    dependencies:\n      pg: 8.23.1\n  peer@", "    dependencies:\n      pg: 8.23.1\n      optional: 1.0.0\n  peer@"));
  assert.equal(graph.counts.optionalOnlySnapshots, 0);
  assert.equal(graph.nodes.find((node) => node.name === "optional")?.required, true);
});

void test("必需平台不匹配不能作为可选平台排除", () => {
  assert.throws(() => deriveNativeToolLockGraph(fixture.replace("    optionalDependencies:\n      foreign:", "      foreign:")), /必需依赖平台不匹配/u);
});

void test("缺失快照和缺失包完整性证据均拒绝", () => {
  assert.throws(() => deriveNativeToolLockGraph(fixture.replace("      optional: 1.0.0\n  '@prisma", "      optional: 9.0.0\n  '@prisma")), /快照引用缺失/u);
  assert.throws(() => deriveNativeToolLockGraph(fixture.replace(`  helper@1.0.0:\n    resolution: {integrity: ${integrity}}\n`, "")), /锁包元数据缺失/u);
});

void test("必需 peer 缺失及未支持的内置依赖拒绝", () => {
  assert.throws(() => deriveNativeToolLockGraph(fixture.replace("  peer@1.0.0(pg@8.23.1):\n    dependencies:\n      pg: 8.23.1", "  peer@1.0.0(pg@8.23.1):")), /必需 peer 未绑定/u);
  assert.throws(() => deriveNativeToolLockGraph(fixture.replace(`  helper@1.0.0:\n    resolution: {integrity: ${integrity}}`, `  helper@1.0.0:\n    resolution: {integrity: ${integrity}}\n    bundledDependencies:\n      - pg`)), /内置依赖尚未支持/u);
});

void test("重复依赖边、重复快照和未知嵌套字段拒绝", () => {
  assert.throws(() => deriveNativeToolLockGraph(fixture.replace("      foreign: 1.0.0", "      foreign: 1.0.0\n      foreign: 1.0.0")), /重复或非法依赖/u);
  assert.throws(() => deriveNativeToolLockGraph(fixture + "  foreign@1.0.0: {}\n"), /重复条目/u);
  assert.throws(() => deriveNativeToolLockGraph(fixture.replace("    optional: true\n  foreign@", "    unknown: true\n  foreign@")), /未知字段/u);
});

void test("补丁标识与固定工具版本不得被替换", () => {
  assert.throws(() => deriveNativeToolLockGraph(fixture.replace(`  helper@1.0.0: ${patch}`, "  helper@1.0.0: " + "b".repeat(64))), /补丁上下文/u);
  assert.throws(() => deriveNativeToolLockGraph(fixture.replace("        version: 8.0.0-rc.35", "        version: 9.0.0")), /快照引用缺失/u);
});

void test("引导文档和工作区文档必须分离，拒绝异常文本预算", () => {
  assert.throws(() => deriveNativeToolLockGraph(fixture.replace("        version: 12.23.0", "        version: 12.22.0")), /引导锁文档/u);
  assert.throws(() => deriveNativeToolLockGraph(fixture + "---\n"), /双文档锁格式/u);
  assert.throws(() => deriveNativeToolLockGraph(fixture.replaceAll("\n", "\r\n")), /固定锁文本范围/u);
  assert.throws(() => deriveNativeToolLockGraph("x".repeat(512 * 1024 + 1)), /固定锁文本范围/u);
});

void test("独立固定 Git 原件入口拒绝非原始字节、同长度篡改和缺失对象", (t) => {
  assert.throws(() => reviewPinnedNativeToolLock(fixture), /固定锁原始字节/u);
  assert.throws(() => reviewPinnedNativeToolLock(Buffer.alloc(335065)), /Git 对象不匹配/u);
  const root = mkdtempSync(join(tmpdir(), "adui-lock-test-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  assert.throws(() => readPinnedNativeToolLock(root), /固定 Git 锁不可读取/u);
});

void test("只允许唯一确认参数，真实 CLI 缺少确认时不签发报告", () => {
  requireNativeToolLockConfirmation(["--confirm-review-gateway-trust-native-tool-lock"]);
  assert.throws(() => requireNativeToolLockConfirmation([]), /唯一固定确认参数/u);
  assert.throws(() => requireNativeToolLockConfirmation(["--confirm-review-gateway-trust-native-tool-lock", "其他参数"]), /唯一固定确认参数/u);
  const result = spawnSync(process.execPath, [fileURLToPath(new URL("./gateway-trust-db-native-lock.mjs", import.meta.url))], { encoding: "utf8", shell: false, timeout: 5000 });
  assert.equal(result.status, 1);
  assert.equal(result.stdout, "");
  assert.match(result.stderr, /固定锁复验未完成/u);
});
