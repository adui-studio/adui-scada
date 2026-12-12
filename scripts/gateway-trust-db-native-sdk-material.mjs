import { strict as assert } from "node:assert";
import { createHash } from "node:crypto";
import { lstatSync, readFileSync, readdirSync, realpathSync } from "node:fs";
import { createRequire } from "node:module";
import { join, sep } from "node:path";

// 由锁 Blob c84d33e449f228fee0e2818966603a8713d78efb 的十四份 SRI 原件独立展开生成。
// 仅用于合成专项，不证明生产安装槽位或镜像可信性。
const fixtureDigest = "7f876333be574dfd50cd73303ce2bf55e7132bd6319ee32c8adc07c624a1b299";
const fixtureEntries = 168;
const fixtureBytes = 469685;
const fixedVersions = Object.freeze({
  pg: "8.23.1",
  "pg-cloudflare": "1.4.1",
  "pg-connection-string": "2.14.1",
  "pg-int8": "1.0.1",
  "pg-pool": "3.14.0",
  "pg-protocol": "1.16.1",
  "pg-types": "2.2.0",
  pgpass: "1.0.5",
  "postgres-array": "2.0.0",
  "postgres-bytea": "1.0.1",
  "postgres-date": "1.0.7",
  "postgres-interval": "1.2.0",
  split2: "4.2.0",
  xtend: "4.0.2",
});

/** @param {Buffer | string} bytes 本次独立原件字节 */
function sha(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

/** @param {string} root 仅允许专用临时目录内的普通依赖树 */
export function verifyFixedPgFixture(root) {
  assert.ok(
    lstatSync(root).isDirectory() && realpathSync(root) === root,
    "固定依赖目录不允许链接或别名",
  );
  /** @type {string[][]} 独立路径及文件摘要名册 */
  const rows = [];
  let total = 0;
  /** @param {string} relative 当前规范相对路径 */
  function walk(relative) {
    for (const name of readdirSync(join(root, relative))) {
      assert.ok(name !== "." && name !== ".." && !name.includes("\\"), "固定依赖路径无效");
      const path = relative ? relative + "/" + name : name;
      assert.ok(rows.length < fixtureEntries, "固定依赖条目超限");
      const absolute = join(root, path);
      const stat = lstatSync(absolute);
      if (stat.isDirectory()) {
        rows.push([path, "directory"]);
        walk(path);
      } else {
        assert.ok(stat.isFile() && stat.size <= fixtureBytes - total, "固定依赖文件类型或预算无效");
        const bytes = readFileSync(absolute);
        total += bytes.length;
        assert.equal(bytes.length, stat.size, "固定依赖文件读取不完整");
        rows.push([path, sha(bytes)]);
      }
    }
  }
  walk("");
  rows.sort((left, right) => (left[0] < right[0] ? -1 : left[0] > right[0] ? 1 : 0));
  assert.equal(rows.length, fixtureEntries, "固定依赖条目数量不一致");
  assert.equal(total, fixtureBytes, "固定依赖字节数量不一致");
  assert.equal(sha(JSON.stringify(rows)), fixtureDigest, "固定依赖文件摘要不一致");
}

/** 仅在已清空环境且由原始归档展开的独立目录中加载真实 SDK。 */
export function loadFixedPgFixture() {
  assert.ok(
    Object.keys(process.env).every((key) =>
      /^(PATH|SYSTEMROOT|WINDIR|NODE_TEST_CONTEXT|NODE_TEST_WORKER_ID)$/iu.test(key),
    ),
    "固定 SDK 专项须使用隔离环境",
  );
  const root = join(realpathSync(import.meta.dirname), "node_modules");
  verifyFixedPgFixture(root);
  const requireFrom = createRequire(import.meta.url);
  assert.equal(
    realpathSync(requireFrom.resolve("pg")),
    join(root, "pg", "lib", "index.js"),
    "固定 SDK 入口漂移",
  );
  for (const [name, version] of Object.entries(fixedVersions)) {
    const manifest = join(root, name, "package.json");
    /** @type {unknown} 固定原件的包元数据 */
    const value = JSON.parse(readFileSync(manifest, "utf8"));
    assert.ok(
      value !== null &&
        typeof value === "object" &&
        "name" in value &&
        "version" in value &&
        value.name === name &&
        value.version === version,
      "固定依赖身份漂移",
    );
  }
  for (const { parent, names } of [
    {
      parent: "pg",
      names: [
        "pg-connection-string",
        "pg-pool",
        "pg-protocol",
        "pg-types",
        "pgpass",
        "pg-cloudflare",
      ],
    },
    { parent: "pg-pool", names: ["pg"] },
    {
      parent: "pg-types",
      names: ["pg-int8", "postgres-array", "postgres-bytea", "postgres-date", "postgres-interval"],
    },
    { parent: "pgpass", names: ["split2"] },
    { parent: "postgres-interval", names: ["xtend"] },
  ]) {
    const resolveFrom = createRequire(join(root, parent, "package.json"));
    for (const name of names) {
      assert.ok(
        realpathSync(resolveFrom.resolve(name)).startsWith(join(root, name) + sep),
        "固定 SDK 依赖解析漂移",
      );
    }
  }
  const requirePg = createRequire(join(root, "pg", "package.json"));
  assert.equal(
    realpathSync(requirePg.resolve("pg-protocol")),
    join(root, "pg-protocol", "dist", "index.js"),
    "固定协议解析器入口漂移",
  );
  assert.throws(
    () => requirePg.resolve("pg-native"),
    { code: "MODULE_NOT_FOUND" },
    "不允许额外原生客户端",
  );
  /** @type {unknown} 真实固定 SDK 公共模块 */
  const pg = requireFrom("pg");
  assert.ok(
    pg !== null && typeof pg === "object" && "Client" in pg && typeof pg.Client === "function",
    "固定 SDK 公共构造器缺失",
  );
  assert.ok(
    Object.keys(requireFrom.cache).every((path) => path.startsWith(root + sep)),
    "固定 SDK 加载了额外模块",
  );
  return pg.Client;
}
