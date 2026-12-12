import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  deriveNativeToolInstallationGraph,
  deriveNativeToolLockGraph,
} from "./gateway-trust-db-native-lock-graph.mjs";
import {
  readPinnedNativeToolInstallationLock,
  readPinnedNativeToolLock,
  requireNativeToolLockConfirmation,
  reviewPinnedNativeToolInstallationLock,
  reviewPinnedNativeToolLock,
} from "./gateway-trust-db-native-lock.mjs";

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
  assert.deepEqual(graph.counts, {
    reachableSnapshots: 7,
    requiredSnapshots: 6,
    optionalOnlySnapshots: 1,
    compatibleEdges: 8,
    compatiblePeerEdges: 2,
    compatibleOptionalEdges: 1,
    platformExcludedSnapshots: 1,
    platformExcludedEdges: 1,
    workspaceLinks: 2,
  });
  assert.equal(graph.nodes.find((node) => node.snapshot === patched)?.patchHash, patch);
  assert.equal(
    graph.nodes.find((node) => node.name === "prisma")?.edges.find((edge) => edge.name === "alias")
      ?.target,
    patched,
  );
  assert.equal(graph.nodes.filter((node) => node.name === "peer").length, 2);
  assert.deepEqual(graph.excludedSnapshots, ["foreign@1.0.0"]);
  assert.equal(
    graph.nodes.some((node) => node.name === "boot-only"),
    false,
  );
  assert.deepEqual(deriveNativeToolLockGraph(fixture), graph);
});

void test("同一快照由必需边到达时不再仅为可选依赖", () => {
  const graph = deriveNativeToolLockGraph(
    fixture.replace(
      "    dependencies:\n      pg: 8.23.1\n  peer@",
      "    dependencies:\n      pg: 8.23.1\n      optional: 1.0.0\n  peer@",
    ),
  );
  assert.equal(graph.counts.optionalOnlySnapshots, 0);
  assert.equal(graph.nodes.find((node) => node.name === "optional")?.required, true);
});

void test("必需平台不匹配不能作为可选平台排除", () => {
  assert.throws(
    () =>
      deriveNativeToolLockGraph(
        fixture.replace("    optionalDependencies:\n      foreign:", "      foreign:"),
      ),
    /必需依赖平台不匹配/u,
  );
});

void test("缺失快照和缺失包完整性证据均拒绝", () => {
  assert.throws(
    () =>
      deriveNativeToolLockGraph(
        fixture.replace("      optional: 1.0.0\n  '@prisma", "      optional: 9.0.0\n  '@prisma"),
      ),
    /快照引用缺失/u,
  );
  assert.throws(
    () =>
      deriveNativeToolLockGraph(
        fixture.replace(`  helper@1.0.0:\n    resolution: {integrity: ${integrity}}\n`, ""),
      ),
    /锁包元数据缺失/u,
  );
});

void test("必需 peer 缺失及未支持的内置依赖拒绝", () => {
  assert.throws(
    () =>
      deriveNativeToolLockGraph(
        fixture.replace(
          "  peer@1.0.0(pg@8.23.1):\n    dependencies:\n      pg: 8.23.1",
          "  peer@1.0.0(pg@8.23.1):",
        ),
      ),
    /必需 peer 未绑定/u,
  );
  assert.throws(
    () =>
      deriveNativeToolLockGraph(
        fixture.replace(
          `  helper@1.0.0:\n    resolution: {integrity: ${integrity}}`,
          `  helper@1.0.0:\n    resolution: {integrity: ${integrity}}\n    bundledDependencies:\n      - pg`,
        ),
      ),
    /内置依赖尚未支持/u,
  );
});

void test("重复依赖边、重复快照和未知嵌套字段拒绝", () => {
  assert.throws(
    () =>
      deriveNativeToolLockGraph(
        fixture.replace("      foreign: 1.0.0", "      foreign: 1.0.0\n      foreign: 1.0.0"),
      ),
    /重复或非法依赖/u,
  );
  assert.throws(() => deriveNativeToolLockGraph(fixture + "  foreign@1.0.0: {}\n"), /重复条目/u);
  assert.throws(
    () =>
      deriveNativeToolLockGraph(
        fixture.replace("    optional: true\n  foreign@", "    unknown: true\n  foreign@"),
      ),
    /未知字段/u,
  );
});

void test("补丁标识与固定工具版本不得被替换", () => {
  assert.throws(
    () =>
      deriveNativeToolLockGraph(
        fixture.replace(`  helper@1.0.0: ${patch}`, "  helper@1.0.0: " + "b".repeat(64)),
      ),
    /补丁上下文/u,
  );
  assert.throws(
    () =>
      deriveNativeToolLockGraph(
        fixture.replace("        version: 8.0.0-rc.35", "        version: 9.0.0"),
      ),
    /快照引用缺失/u,
  );
});

void test("引导文档和工作区文档必须分离，拒绝异常文本预算", () => {
  assert.throws(
    () =>
      deriveNativeToolLockGraph(
        fixture.replace("        version: 12.23.0", "        version: 12.22.0"),
      ),
    /引导锁文档/u,
  );
  assert.throws(() => deriveNativeToolLockGraph(fixture + "---\n"), /双文档锁格式/u);
  assert.throws(
    () => deriveNativeToolLockGraph(fixture.replaceAll("\n", "\r\n")),
    /固定锁文本范围/u,
  );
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
  assert.throws(
    () =>
      requireNativeToolLockConfirmation([
        "--confirm-review-gateway-trust-native-tool-lock",
        "其他参数",
      ]),
    /唯一固定确认参数/u,
  );
  const result = spawnSync(
    process.execPath,
    [fileURLToPath(new URL("./gateway-trust-db-native-lock.mjs", import.meta.url))],
    { encoding: "utf8", shell: false, timeout: 5000 },
  );
  assert.equal(result.status, 1);
  assert.equal(result.stdout, "");
  assert.match(result.stderr, /固定锁复验未完成/u);
});

const installationFixture =
  fixture
    .replace(
      "importers:\n  apps/server:",
      `importers:
  .:
    devDependencies:
      '@adui/tooling':
        specifier: workspace:*
        version: link:packages/tooling
      '@adui/tsconfig':
        specifier: workspace:*
        version: link:packages/tsconfig
      root-only:
        specifier: 1.0.0
        version: 1.0.0
    optionalDependencies:
      foreign:
        specifier: 1.0.0
        version: 1.0.0
      optional-root:
        specifier: 1.0.0
        version: 1.0.0
  apps/server:`,
    )
    .replace(
      "packages:\n  prisma@8.0.0-rc.35:",
      `  packages/core:
    devDependencies:
      '@adui/tsconfig':
        specifier: workspace:*
        version: link:../tsconfig
      optional:
        specifier: 1.0.0
        version: 1.0.0
  packages/tooling:
    devDependencies:
      root-only:
        specifier: 1.0.0
        version: 1.0.0
  packages/tsconfig:
    dependencies:
      pg:
        specifier: 8.23.1
        version: 8.23.1
  apps/other:
    dependencies:
      unrelated:
        specifier: 1.0.0
        version: 1.0.0
packages:
  root-only@1.0.0:
    resolution: {integrity: ${integrity}}
  optional-root@1.0.0:
    resolution: {integrity: ${integrity}}
  unrelated@1.0.0:
    resolution: {integrity: ${integrity}}
  prisma@8.0.0-rc.35:`,
    ) + "  root-only@1.0.0: {}\n  optional-root@1.0.0: {}\n  unrelated@1.0.0: {}\n";

void test("安装候选图固定五导入器并保留逐入口引用与独立工作区链接", () => {
  const graph = deriveNativeToolInstallationGraph(installationFixture);
  assert.equal(graph.scope, "FIVE_IMPORTER_CANDIDATE");
  assert.deepEqual(graph.importers, [
    ".",
    "apps/server",
    "packages/core",
    "packages/tooling",
    "packages/tsconfig",
  ]);
  assert.deepEqual(graph.counts, {
    reachableSnapshots: 9,
    requiredSnapshots: 8,
    optionalOnlySnapshots: 1,
    compatibleEdges: 8,
    compatiblePeerEdges: 2,
    compatibleOptionalEdges: 1,
    platformExcludedSnapshots: 1,
    platformExcludedEdges: 1,
    workspaceLinks: 5,
    directExternalReferences: 9,
    distinctDirectSnapshots: 7,
    platformExcludedDirectReferences: 1,
  });
  assert.equal(graph.rootReferences.filter((row) => row.snapshot === "root-only@1.0.0").length, 2);
  assert.equal(
    graph.workspaceLinks.find((row) => row.importer === "packages/core")?.ref,
    "link:../tsconfig",
  );
  assert.equal(
    graph.nodes.some((node) => ["boot-only", "unrelated"].includes(node.name)),
    false,
  );
  assert.equal(Object.hasOwn(graph, "roots"), false);
  assert.deepEqual(deriveNativeToolInstallationGraph(installationFixture), graph);
  assert.deepEqual(
    deriveNativeToolLockGraph(installationFixture),
    deriveNativeToolLockGraph(fixture),
  );
});

void test("直接可选平台排除及跨导入器必需到达分别分类", () => {
  const graph = deriveNativeToolInstallationGraph(installationFixture);
  assert.equal(graph.rootReferences.find((row) => row.name === "foreign")?.platformExcluded, true);
  assert.equal(graph.rootReferences.find((row) => row.name === "foreign")?.optional, true);
  assert.equal(graph.nodes.find((node) => node.name === "optional")?.required, true);
  assert.equal(graph.nodes.find((node) => node.name === "optional-root")?.required, false);
  assert.deepEqual(graph.excludedSnapshots, ["foreign@1.0.0"]);
  assert.throws(
    () =>
      deriveNativeToolInstallationGraph(
        installationFixture.replace(
          "    optionalDependencies:\n      foreign:\n        specifier:",
          "    dependencies:\n      foreign:\n        specifier:",
        ),
      ),
    /必需直接依赖平台不匹配/u,
  );
});

void test("安装候选工作区链接目标、缺失与额外链接均拒绝", () => {
  assert.throws(
    () =>
      deriveNativeToolInstallationGraph(
        installationFixture.replace("version: link:../tsconfig", "version: link:../other"),
      ),
    /固定安装范围工作区链接不匹配/u,
  );
  assert.throws(
    () =>
      deriveNativeToolInstallationGraph(
        installationFixture.replace(
          "      '@adui/tsconfig':\n        specifier: workspace:*\n        version: link:../tsconfig\n",
          "",
        ),
      ),
    /固定安装范围工作区链接缺失/u,
  );
  assert.throws(
    () =>
      deriveNativeToolInstallationGraph(
        installationFixture.replace(
          "      root-only:\n        specifier: 1.0.0\n        version: 1.0.0",
          "      root-only:\n        specifier: workspace:*\n        version: link:packages/other",
        ),
      ),
    /固定安装范围工作区链接不匹配/u,
  );
});

void test("安装候选拒绝缺失固定导入器和额外范围内的缺失快照", () => {
  assert.throws(
    () =>
      deriveNativeToolInstallationGraph(
        installationFixture.replace("  packages/tooling:", "  packages/tooling-missing:"),
      ),
    /导入器/u,
  );
  const drift = installationFixture.replace(
    "      root-only:\n        specifier: 1.0.0\n        version: 1.0.0",
    "      root-only:\n        specifier: 1.0.0\n        version: 9.0.0",
  );
  assert.throws(() => deriveNativeToolInstallationGraph(drift), /快照引用缺失/u);
  assert.deepEqual(deriveNativeToolLockGraph(drift), deriveNativeToolLockGraph(fixture));
});

void test("固定安装锁入口拒绝共享原件、篡改及缺失对象", (t) => {
  assert.throws(
    () => reviewPinnedNativeToolInstallationLock(installationFixture),
    /固定锁原始字节/u,
  );
  assert.throws(
    () => reviewPinnedNativeToolInstallationLock(Buffer.from(new SharedArrayBuffer(335065))),
    /固定锁原始字节/u,
  );
  assert.throws(
    () => reviewPinnedNativeToolInstallationLock(Buffer.alloc(335065)),
    /Git 对象不匹配/u,
  );
  const root = mkdtempSync(join(tmpdir(), "adui-installation-lock-test-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  assert.throws(() => readPinnedNativeToolInstallationLock(root), /固定 Git 锁不可读取/u);
});

void test("安装候选 CLI 不接受混合确认参数或无原件的独立确认", (t) => {
  const root = mkdtempSync(join(tmpdir(), "adui-installation-cli-test-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const scripts = join(root, "scripts");
  mkdirSync(scripts);
  for (const name of [
    "gateway-trust-db-native-lock.mjs",
    "gateway-trust-db-native-lock-graph.mjs",
    "gateway-trust-db-native-build.mjs",
  ]) {
    copyFileSync(new URL("./" + name, import.meta.url), join(scripts, name));
  }
  const cli = join(scripts, "gateway-trust-db-native-lock.mjs");
  const installation = "--confirm-review-gateway-trust-native-tool-installation-lock";
  const legacy = "--confirm-review-gateway-trust-native-tool-lock";
  for (const args of [
    [installation, legacy],
    [installation, installation],
    ["--unknown-installation"],
    [installation],
  ]) {
    const result = spawnSync(process.execPath, [cli, ...args], {
      cwd: root,
      encoding: "utf8",
      shell: false,
      timeout: 5000,
    });
    assert.equal(result.status, 1);
    assert.equal(result.signal, null);
    assert.equal(result.stdout, "");
    assert.match(result.stderr, /固定锁复验未完成/u);
  }
  assert.throws(() => readPinnedNativeToolInstallationLock(root), /固定 Git 锁不可读取/u);
});
