import { strict as assert } from "node:assert";
import { createHash } from "node:crypto";
import { lstatSync, readFileSync, readdirSync, realpathSync } from "node:fs";
import { isBuiltin, registerHooks } from "node:module";
import { join, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const graphDigest = "c90b3bb79a1884fdf70c30f6cfc1e13c92e11cd1ad87306c9c7b62c53733aaa5";
// 另一已独立审核的固定紧凑投影，见 ADR-0080 第 11.8.61 节。
const compactGraphDigest = "16bfffb4d7438bf25bf211e18183a21b3092e0cff38212bd994e9b2a7258697b";
const filesDigest = "b16df91c5d06f86ea00ca545990f66aae6693b67bbdcd1ea5e503be3b2d277a9";
const nodeDigest = "41a74efb34cbde5c7632cdac0cf8bd1a14d0b8d73dc1e82755014d9a9ce70f5c";
const rootSlots = [14, 15, 16, 17, 18, 85, 87];
/** @typedef {import("./gateway-trust-db-native-control-handoff.mjs").Sdk} Sdk 固定合成 SDK 接线。 */
/** @typedef {import("./gateway-trust-db-native-control-handoff.mjs").Driver} Driver 固定公开驱动。 */
/** @typedef {import("./gateway-trust-db-native-control-handoff.mjs").DriverPort} DriverPort 固定逻辑端口。 */
/** @typedef {import("./gateway-trust-db-native-control-handoff.mjs").Control} Control 固定公开控制装配。 */
/** @typedef {number | [string, number]} Edge 直接锁槽位或别名边。 */
/** @typedef {{coords: string[], links: Edge[][]}} Graph 已固定字节的锁图投影。 */
/** @param {Buffer | string} value 独立原始字节。 */
const sha = (value) => createHash("sha256").update(value).digest("hex");
/** @param {string} a 左侧路径。 @param {string} b 右侧路径。 */
const compare = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

/** @param {string} root 已独立展开的固定候选目录。 */
export function verifyFixedRc25Fixture(root) {
  return verifyFixture(root, graphDigest);
}

/** @param {string} root 已审核的独立紧凑投影目录。 */
export function verifyFixedRc25CompactFixture(root) {
  return verifyFixture(root, compactGraphDigest);
}

/** @param {string} root 已独立展开的固定候选目录。 @param {string} digest 仅由两个固定入口选择的摘要。 */
function verifyFixture(root, digest) {
  assert.ok(realpathSync(root) === root && lstatSync(root).isDirectory(), "固定 RC25 目录身份无效");
  const graphFile = join(root, "graph.json");
  assert.ok(lstatSync(graphFile).isFile(), "固定 RC25 锁图不是普通文件");
  const raw = readFileSync(graphFile);
  assert.equal(sha(raw), digest, "固定 RC25 锁图漂移");
  /** @type {Graph} 已按完整固定摘要验证的独立投影。 */
  const graph = JSON.parse(raw.toString("utf8"));
  const names = graph.coords.map((coord) => coord.slice(0, coord.lastIndexOf("@")));
  assert.equal(names.length, 133, "固定 RC25 槽位数量不一致");
  assert.equal(graph.links.length, 133, "固定 RC25 依赖数组数量不一致");
  const slots = join(root, "slots");
  assert.equal(realpathSync(slots), slots, "固定 RC25 槽位目录漂移");
  assert.deepEqual(
    readdirSync(slots).sort(compare),
    names.map((_, index) => `${index}`).sort(compare),
    "固定 RC25 槽位名册漂移",
  );
  /** @param {number} index 固定目标槽位。 */
  const packagePath = (index) => join(slots, `${index}`, "node_modules", names[index]);
  /** @type {[number, string, number, string][]} 全部普通文件独立摘要名册。 */
  const rows = [];
  let bytes = 0;
  /** @param {number} index 固定包槽位。 @param {string} relative 包内相对路径。 */
  function walk(index, relative) {
    const directory = join(packagePath(index), relative);
    for (const name of readdirSync(directory)) {
      const path = relative ? `${relative}/${name}` : name;
      const absolute = join(packagePath(index), path);
      const stat = lstatSync(absolute);
      if (stat.isDirectory()) walk(index, path);
      else {
        assert.ok(
          stat.isFile() && rows.length < 5690 && stat.size <= 150830573 - bytes,
          "固定 RC25 包文件类型或预算无效",
        );
        const file = readFileSync(absolute);
        assert.equal(file.length, stat.size, "固定 RC25 文件读取不完整");
        bytes += file.length;
        rows.push([index, path, file.length, sha(file)]);
      }
    }
  }
  /** @param {string} directory 当前独立 node_modules。 @param {Map<string, number>} expected 精确依赖及自有槽位。 @param {number} [own] 本槽位的普通包目录索引。 */
  function reviewLinks(directory, expected, own) {
    assert.equal(realpathSync(directory), directory, "固定 RC25 链接父目录漂移");
    const actual = readdirSync(directory).flatMap((name) => {
      if (!name.startsWith("@")) return [name];
      const scope = join(directory, name);
      assert.ok(lstatSync(scope).isDirectory(), "固定 RC25 作用域不是普通目录");
      return readdirSync(scope).map((child) => `${name}/${child}`);
    });
    assert.deepEqual(
      actual.sort(compare),
      [...expected.keys()].sort(compare),
      "固定 RC25 直接依赖名册漂移",
    );
    for (const [name, index] of expected) {
      const path = join(directory, name);
      const stat = lstatSync(path);
      assert.ok(
        index === own ? stat.isDirectory() : stat.isSymbolicLink(),
        "固定 RC25 包或链接类型漂移",
      );
      assert.equal(realpathSync(path), packagePath(index), "固定 RC25 依赖目标漂移");
    }
  }
  let edges = 0;
  for (const [index, name] of names.entries()) {
    const expected = new Map([[name, index]]);
    for (const edge of graph.links[index]) {
      const [alias, target] = typeof edge === "number" ? [names[edge], edge] : edge;
      assert.ok(!expected.has(alias), "固定 RC25 重复依赖边");
      expected.set(alias, target);
      edges++;
    }
    reviewLinks(join(slots, `${index}`, "node_modules"), expected, index);
    walk(index, "");
  }
  assert.equal(edges, 205, "固定 RC25 依赖边数量不一致");
  assert.equal(rows.length, 5690, "固定 RC25 文件数量不一致");
  assert.equal(bytes, 150830573, "固定 RC25 文件字节数量不一致");
  rows.sort((a, b) => a[0] - b[0] || compare(a[1], b[1]));
  assert.equal(sha(JSON.stringify(rows)), filesDigest, "固定 RC25 文件名册摘要漂移");
  reviewLinks(
    join(root, "probe", "node_modules"),
    new Map(rootSlots.map((index) => [names[index], index])),
  );
  return { graph, packagePath };
}

/** 仅在固定 Linux 合成专项中加载真实 RC25 公开组件，加载后保持槽位解析门禁。 */
export async function loadFixedRc25ControlSdk() {
  return loadControlSdk(false);
}

/** 独立实际候选专项使用已审核的固定紧凑图，不改变原图校验。 */
export async function loadFixedRc25CompactControlSdk() {
  return loadControlSdk(true);
}

/** @param {boolean} compact 本次唯一固定图表示。 */
async function loadControlSdk(compact) {
  assert.ok(
    process.platform === "linux" && process.arch === "x64" && process.version === "v24.18.0",
    "固定 RC25 专项运行时不匹配",
  );
  assert.ok(
    Object.keys(process.env).every((key) =>
      /^(PATH|NODE_TEST_CONTEXT|NODE_TEST_WORKER_ID)$/u.test(key),
    ),
    "固定 RC25 专项须使用隔离环境",
  );
  assert.equal(sha(readFileSync(process.execPath)), nodeDigest, "固定 RC25 Node 二进制漂移");
  const root = join(realpathSync(import.meta.dirname), "rc25-fixture");
  const { graph, packagePath } = compact
    ? verifyFixedRc25CompactFixture(root)
    : verifyFixedRc25Fixture(root);
  const probeUrl = pathToFileURL(join(root, "probe", "probe.mjs")).href;
  const publicImports = new Map([
    ["@prisma/orm-postgres/family/control", 16],
    ["@prisma/orm-postgres/target/control", 16],
    ["@prisma/orm-postgres/adapter/control", 16],
    ["@prisma/orm-postgres/driver/control", 16],
    ["@prisma/orm-toolchain/cli/control-api", 18],
  ]);
  /** @param {string | undefined} url 已解析的文件地址。 */
  function slot(url) {
    if (!url?.startsWith("file:")) return -1;
    const path = realpathSync(fileURLToPath(url));
    const index = graph.coords.findIndex((_, index) => path.startsWith(packagePath(index) + sep));
    return index;
  }
  const resolved = new Set();
  const hook = registerHooks({
    resolve(specifier, context, nextResolve) {
      const entry =
        context.parentURL === import.meta.url ? publicImports.get(specifier) : undefined;
      const parent = slot(context.parentURL);
      if (entry === undefined && parent < 0) return nextResolve(specifier, context);
      if (isBuiltin(specifier)) return nextResolve(specifier, context);
      const result = nextResolve(
        specifier,
        entry === undefined ? context : { ...context, parentURL: probeUrl },
      );
      const child = slot(result.url);
      assert.ok(
        child >= 0 &&
          (entry === undefined
            ? parent === child ||
              graph.links[parent].some(
                (edge) => (typeof edge === "number" ? edge : edge[1]) === child,
              )
            : child === entry),
        "固定 RC25 模块解析越过锁槽位",
      );
      resolved.add(result.url);
      return result;
    },
  });
  /** @param {string} specifier 固定白名单内的公开入口。 */
  async function importFixed(specifier) {
    assert.ok(publicImports.has(specifier), "固定 RC25 公开入口不在白名单");
    /** @type {unknown} 已通过原件与加载路径核验的动态模块。 */
    const value = await import(specifier);
    assert.ok(value && typeof value === "object", "固定 RC25 公开模块形状漂移");
    return value;
  }
  /** @param {string} specifier 固定组件公开入口。 */
  async function importDefault(specifier) {
    const value = await importFixed(specifier);
    assert.ok(
      "default" in value && value.default && typeof value.default === "object",
      "固定 RC25 公开组件缺失",
    );
    return value.default;
  }
  try {
    const family = await importDefault("@prisma/orm-postgres/family/control");
    const target = await importDefault("@prisma/orm-postgres/target/control");
    const adapter = await importDefault("@prisma/orm-postgres/adapter/control");
    const driverModule = await importFixed("@prisma/orm-postgres/driver/control");
    const toolchain = await importFixed("@prisma/orm-toolchain/cli/control-api");
    assert.ok(
      "default" in driverModule && driverModule.default && typeof driverModule.default === "object",
      "固定 RC25 公开驱动缺失",
    );
    const descriptor = driverModule.default;
    assert.ok(
      "kind" in descriptor &&
        descriptor.kind === "driver" &&
        "familyId" in descriptor &&
        descriptor.familyId === "sql" &&
        "targetId" in descriptor &&
        descriptor.targetId === "postgres",
      "固定 RC25 公开驱动身份漂移",
    );
    assert.ok(
      "PostgresControlDriver" in driverModule &&
        typeof driverModule.PostgresControlDriver === "function" &&
        "createControlClient" in toolchain &&
        typeof toolchain.createControlClient === "function",
      "固定 RC25 公开控制入口漂移",
    );
    // 动态模块边界只在固定原件与真实公开导出验证后建立最小结构化测试契约。
    const PostgresControlDriver =
      /** @type {new (port: DriverPort) => Driver} 固定原生驱动构造器。 */ (
        /** @type {unknown} 公开动态导出。 */ (driverModule.PostgresControlDriver)
      );
    const createControlClient =
      /** @type {(config: {family: object, target: object, adapter: object, driver: object}) => Control} 固定原生装配工厂。 */ (
        /** @type {unknown} 公开动态导出。 */ (toolchain.createControlClient)
      );
    /** @type {Sdk} 仅替换已审核公开 descriptor 的创建端口。 */
    const sdk = {
      createDriver: (port) => new PostgresControlDriver(port),
      createControl: (create) =>
        createControlClient({ family, target, adapter, driver: { ...descriptor, create } }),
    };
    return { sdk, release: () => hook.deregister(), resolved };
  } catch {
    hook.deregister();
    throw new Error("固定 RC25 公开控制入口加载失败");
  }
}
