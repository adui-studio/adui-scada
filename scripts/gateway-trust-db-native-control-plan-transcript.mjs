import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";

const original = Object.freeze(["Asia/Shanghai", "ISO, DMY", "postgres", "hex", "C"]);
const initial = Object.freeze(["UTC", "ISO, DMY", "postgres", "hex", "en_US.utf8"]);
const canonical = Object.freeze(["UTC", "ISO, MDY", "postgres", "hex", "C"]);
const failure = "可信采集原生合成目录请求拒绝";
// 固定 RC25 实际请求的 SHA-256，覆盖完整 SQL 字节和有序参数，不允许前缀匹配。
const marker = "aa7a33dc808499f404504c57ca74505a9d40d06bff53ad42b167d2d911ff634e";
const introspection = Object.freeze([
  "969fc0ad5088d53a5fa6f9147965d38585a4ae496be9e2fc1d7fa0565ad96671", // 事务探测标记
  "3751dfbfae9e33e1509305496b7d6c9ebcd0710d2e6702e4fe22843180947180", // 事务及输出设置
  "b3b1b3d125c6f97edb683b046e6243c0c5e086f643dfadaf034caba9336cc25c", // 临时输出设置
  "2261e019d368f3fe36923e62ecef630b02b823d5201c7194128bdd93aacfddd0", // 表
  "3172f76974bc4b155245db1a0f6a24e7e4e5076e81eb03ac4826f337fbbc24c4", // 列
  "772d29672b958b248b737bc86d0c667fb5abaf297d97535a5906d19c4fdb7f35", // 主键
  "52b1123162b7ca7df0e7951ae80906b3efc4901ad27a31a67b00bcb20c610804", // 外键
  "6747412b93e71cbeaccfe9212417a8340d28a39f28f012121383ad7d5a4f3e39", // 唯一约束
  "afdc4b166fb95b21fba0ef5b4dfd87c8d26bf9c472d9aee9c395821fd34ac167", // 索引
  "1f579a655cf75147f4cabf0dfe2ba22f983251281136994200ec049c799447e7", // 检查约束
  "c3ede62dbab269fb06f1322f90967025e2c314499116789a3aefb03230415355", // 枚举
  "55002f10557c1db70194cff58c5f9098340f1641cff645d401e6b9e81f7e4123", // 行策略
  "5fb74d6a25ea6bf5ca66fc32a08e184ff4c4711a94a88fd9fc53d13362e96881", // 行安全状态
  "9b9b1b6c8a4c4e3347f31ed6c82425e03835f7626ab3db44cb5fb6ef7192f7cb", // 版本
  "0ff87ee571d175880074830d6c536b167807171691f3aacc4e44689baf714740", // 角色
  "6716daca628c55f37caf6b544ed166c5f8063652556bcf8c0cd9ef09aafc3c2a", // 扩展
  "7b57919f1c7c0cf985280326201ebbb4bae35c38afd4b70d764dbaa4fbcdda7f", // 搜索路径
  "21526679f9f48939d15823c27ff90e9dadecb1110748edca8f6451eba56bbf65", // 命名空间
  "4cf0388b12fa9f866877a629dc3125aa8f7eafc8e08254dc23a28ba02f0955d1", // 恢复输出设置
]);

/** @param {unknown} input 真实公开驱动构造的查询对象。 */
function digestQuery(input) {
  if (
    !input ||
    typeof input !== "object" ||
    !Object.hasOwn(input, "text") ||
    !("text" in input) ||
    typeof input.text !== "string" ||
    input.text.length > 8192 ||
    !Object.hasOwn(input, "types") ||
    !("types" in input) ||
    !input.types ||
    typeof input.types !== "object" ||
    !("getTypeParser" in input.types) ||
    typeof input.types.getTypeParser !== "function"
  )
    throw new Error(failure);
  const hasValues = Object.hasOwn(input, "values");
  const keys = Reflect.ownKeys(input);
  if (keys.length !== (hasValues ? 3 : 2)) throw new Error(failure);
  /** @type {string[] | null} 固定有序文本参数；无参数与空数组区分。 */
  let values = null;
  if (hasValues) {
    if (
      !("values" in input) ||
      !Array.isArray(input.values) ||
      input.values.length > 5 ||
      Array.from(input.values).some((value) => typeof value !== "string" || value.length > 128)
    ) {
      throw new Error(failure);
    }
    values = input.values;
  }
  return createHash("sha256")
    .update(JSON.stringify([input.text, values]))
    .digest("hex");
}

/**
 * 仅供离线合成专项：没有连接、执行器或外部响应输入。
 * 每次计划和校验分别消费固定顺序，任何错误永久拒绝；不用于实际 SQL 授权。
 * @param {"plan" | "verify"} operation 固定操作。
 * @param {boolean} tablePresent 是否模拟已经存在的固定测试表。
 * @param {"probe" | "initial"} [profile] 固定合成输出设置与初始目录模型。
 */
export function createFixedRc25CatalogTranscript(operation, tablePresent, profile = "probe") {
  if (
    (operation !== "plan" && operation !== "verify") ||
    typeof tablePresent !== "boolean" ||
    (operation === "plan" && tablePresent) ||
    (profile !== "probe" && profile !== "initial") ||
    (profile === "initial" && tablePresent)
  )
    throw new Error(failure);
  const start = profile === "initial" ? initial : original;
  const sequence =
    profile === "initial"
      ? [
          ...introspection.slice(0, -1),
          "593f2f6dd6db14045ce667c5de3d118d5521e267929bac9eeaf1c0667906517e",
        ]
      : introspection;
  const expected = operation === "plan" ? [marker, ...sequence] : sequence;
  let position = 0;
  let failed = false;
  let sealed = false;
  let transactionMarker = false;
  let settings = [...start];
  /** @returns {never} 固定拒绝并永久失效。 */
  function deny() {
    failed = true;
    throw new Error(failure);
  }
  /** @param {number} index 自省中的固定顺序。 */
  function rowsFor(index) {
    if (index === -1) return [];
    if (index === 0) {
      transactionMarker = true;
      return [{ set_config: "on" }];
    }
    if (index === 1)
      return [
        {
          insideTransaction: transactionMarker,
          timeZone: settings[0],
          dateStyle: settings[1],
          intervalStyle: settings[2],
          byteaOutput: settings[3],
          lcMonetary: settings[4],
        },
      ];
    if (index === 2) {
      settings = [...canonical];
      return [{ set_config: settings[4] }];
    }
    if (!isDeepStrictEqual(settings, canonical)) deny();
    if (index === 18) {
      settings = [...start];
      return [{ set_config: settings[4] }];
    }
    if (index === 13) return [{ version: "PostgreSQL 19.0 synthetic" }];
    if (profile === "initial" && index === 14) return [{ rolname: "adui_scada_gateway_lab_owner" }];
    if (profile === "initial" && index === 15)
      return [{ extname: "plpgsql", nspname: "pg_catalog" }];
    if (profile === "initial" && index === 16) return [{ schema_name: "pg_catalog" }];
    if (index === 16) return [{ schema_name: "pg_catalog" }, { schema_name: "public" }];
    if (index === 17) return [{ nspname: "public" }];
    if (!tablePresent) return [];
    if (index === 3) return [{ table_name: "adui_synthetic_probe" }];
    if (index === 4)
      return [
        {
          table_name: "adui_synthetic_probe",
          column_name: "id",
          data_type: "integer",
          udt_name: "int4",
          is_nullable: "NO",
          character_maximum_length: null,
          numeric_precision: 32,
          numeric_scale: 0,
          column_default: null,
          formatted_type: "integer",
          attidentity: "",
          reported_text: "integer",
          reported_typtype: "b",
          reported_type_schema: "pg_catalog",
          reported_type_name: "int4",
        },
      ];
    if (index === 5)
      return [
        {
          table_name: "adui_synthetic_probe",
          constraint_name: "adui_synthetic_probe_pkey",
          column_name: "id",
          ordinal_position: 1,
        },
      ];
    if (index === 12) return [{ tablename: "adui_synthetic_probe", rls_enabled: false }];
    return [];
  }
  return Object.freeze({
    /** @param {unknown} input 固定请求；只产生合成行，绝不转发。 */
    query: (input) => {
      if (failed || sealed || position >= expected.length) return deny();
      let digest;
      try {
        digest = digestQuery(input);
      } catch {
        return deny();
      }
      if (digest !== expected[position]) return deny();
      const index = position - (operation === "plan" ? 1 : 0);
      position++;
      return { command: "SELECT", rows: rowsFor(index) };
    },
    finish: () => {
      if (
        failed ||
        sealed ||
        position !== expected.length ||
        !transactionMarker ||
        !isDeepStrictEqual(settings, start)
      )
        return deny();
      sealed = true;
      return { requests: position, syntheticOutputSettingsRestored: true, databaseAccessed: false };
    },
  });
}
