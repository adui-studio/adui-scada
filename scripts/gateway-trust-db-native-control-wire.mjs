import { createHash } from "node:crypto";

const failure = "可信采集原生合成规划线协议拒绝";
// 独立按固定 RC25 请求原文及 pg 8.23.1 文本协议编码计算；完整批次包含全部有序参数和控制帧。
const vectors = Object.freeze([
  {
    length: 230,
    sha256: "fa611df22c67d7b20d243a1efab61a4035301db4b12426cb141965d8c7b8a4dc",
    frames: 5,
  },
  {
    length: 74,
    sha256: "118c85133f85c858aa509e674347a84546b2f4bac2c4476175b87d4846d66f2f",
    frames: 1,
  },
  {
    length: 402,
    sha256: "a8b91cb2029724808741289167b2d7b0ce5be2f4841136cece1cc8cf5ff64e00",
    frames: 1,
  },
  {
    length: 335,
    sha256: "6ff04718faf5d97602cbf477df3920b5a9834ff04216189a173952ccb51ee0cc",
    frames: 5,
  },
  {
    length: 218,
    sha256: "31ce2bdd61b5ca7425f19591ad1525a9638d1c24fac388e1988fd3f1967ce66f",
    frames: 5,
  },
  {
    length: 1406,
    sha256: "b2978e9d79c2dc6714a55b921a7f016e93ba538cab45ad35402c22d4d7bc353e",
    frames: 5,
  },
  {
    length: 690,
    sha256: "f3b8f74290bbce82a5f7af291929afb7c6748241fe502cf56fa8107cfad7b2c1",
    frames: 5,
  },
  {
    length: 1693,
    sha256: "e3aae67b762c307451b218b2ec26fa7389d4608b5eaf3d0b376b52758d1f4f12",
    frames: 5,
  },
  {
    length: 703,
    sha256: "50c20b28414c330aa901ede13255088245551dad5f092501fa8a575ce89327d3",
    frames: 5,
  },
  {
    length: 1286,
    sha256: "d88cff5ed985a7fe62035f092ac16f4b9fe7eb364e67013e9c6815a38f790923",
    frames: 5,
  },
  {
    length: 538,
    sha256: "ba66c86927780db3dc4110a27b477e9a109fc5c6fd0b3169977d182a6a9352f0",
    frames: 5,
  },
  {
    length: 413,
    sha256: "41555ea23a53554dfcd233c5db40498187d2499eb1d9a9210137c94f04ee4893",
    frames: 5,
  },
  {
    length: 242,
    sha256: "0a61347ccda93d22d60aed777cf2fd6a5cdc8781ef80fa0fd10a7dc393a8715d",
    frames: 5,
  },
  {
    length: 319,
    sha256: "1e885461baee1d6525cc35b5e159f955eb28028d6a072ed8459d243344b5a22a",
    frames: 5,
  },
  {
    length: 33,
    sha256: "4f7e97b9a7668ada89434895506eed40732928e36d24d25cf856805a6dfb8488",
    frames: 1,
  },
  {
    length: 148,
    sha256: "f6a28668c55a9687928d6e1be474fe0db42ef13488407d7ce28417be427d0c12",
    frames: 1,
  },
  {
    length: 161,
    sha256: "a4871668cd055119eedebdfa09cc75128ac27a6b8bca2176d4e223bbe51732f1",
    frames: 1,
  },
  {
    length: 161,
    sha256: "9cf78c717d57d36df319ba685109ffdec3776753cdd01fc1fa41aac10779ed55",
    frames: 1,
  },
  {
    length: 247,
    sha256: "f3eaf3e7df67e460051dcb3ff44bb0d2b5e7bba0ee6d79ca8a0e454cf3387d93",
    frames: 1,
  },
  {
    length: 345,
    sha256: "7ec8d904b1cb2497790bc6c3c1a5c0b6684607b2a7bceb529995c59f586b4b86",
    frames: 5,
  },
]);
const sequence = Object.freeze([...vectors, ...vectors.slice(1)]);
/** @param {number} n 合成协议短整数。 */
function i16(n) {
  const b = Buffer.alloc(2);
  b.writeInt16BE(n);
  return b;
}
/** @param {number} n 合成协议整数。 */
function i32(n) {
  const b = Buffer.alloc(4);
  b.writeInt32BE(n);
  return b;
}
/** @param {string} type 固定类型。 @param {Buffer | string} body 合成载荷。 */
function frame(type, body) {
  const b = Buffer.from(body);
  return Buffer.concat([Buffer.from(type), i32(b.length + 4), b]);
}
/** @param {number} index 固定计划序号；严格校验复用相同自省响应。 */
function response(index) {
  /** @type {{name: string, oid: number, size: number}[]} 合成列名及类型。 */
  let columns = [];
  /** @type {string[][]} 独立合成文本行；不读取任何数据库。 */
  let rows = [];
  if (index === 1 || index === 3 || index === 19) {
    columns = Array.from({ length: index === 1 ? 1 : 5 }, () => ({
      name: "set_config",
      oid: 25,
      size: -1,
    }));
    rows = [
      index === 1
        ? ["on"]
        : index === 3
          ? ["UTC", "ISO, MDY", "postgres", "hex", "C"]
          : ["Asia/Shanghai", "ISO, DMY", "postgres", "hex", "C"],
    ];
  } else if (index === 2) {
    columns = [
      { name: "insideTransaction", oid: 16, size: 1 },
      ...["timeZone", "dateStyle", "intervalStyle", "byteaOutput", "lcMonetary"].map((name) => ({
        name,
        oid: 25,
        size: -1,
      })),
    ];
    rows = [["t", "Asia/Shanghai", "ISO, DMY", "postgres", "hex", "C"]];
  } else if (index === 14 || index === 17 || index === 18) {
    columns = [
      {
        name: index === 14 ? "version" : index === 17 ? "schema_name" : "nspname",
        oid: 25,
        size: -1,
      },
    ];
    rows =
      index === 14
        ? [["PostgreSQL 19.0 synthetic"]]
        : index === 17
          ? [["pg_catalog"], ["public"]]
          : [["public"]];
  }
  const header = frame(
    "T",
    Buffer.concat([
      i16(columns.length),
      ...columns.map(({ name, oid, size }) =>
        Buffer.concat([
          Buffer.from(name + "\0"),
          i32(0),
          i16(0),
          i32(oid),
          i16(size),
          i32(-1),
          i16(0),
        ]),
      ),
    ]),
  );
  const data = rows.map((row) =>
    frame(
      "D",
      Buffer.concat([
        i16(row.length),
        ...row.map((value) => Buffer.concat([i32(Buffer.byteLength(value)), Buffer.from(value)])),
      ]),
    ),
  );
  const frames = [
    ...(vectors[index].frames === 5 ? [frame("1", ""), frame("2", "")] : []),
    header,
    ...data,
    frame("C", "SELECT " + rows.length + "\0"),
    frame("Z", "T"),
  ];
  return { bytes: Buffer.concat(frames), frames: frames.length };
}

/** 固定空目录计划及缺表校验的线协议金样；不接收任意 SQL、连接或目录参数。 */
export function createFixedRc25PlanningWire() {
  let position = 0;
  let pending = Buffer.alloc(0);
  let failed = false;
  let sealed = false;
  /** @returns {never} 永久拒绝。 */
  function deny() {
    failed = true;
    pending = Buffer.alloc(0);
    throw new Error(failure);
  }
  return Object.freeze({
    /** @param {unknown} chunk 本次完整或分片客户端原始字节。 */
    acceptClient: (chunk) => {
      const expected = sequence[position];
      if (
        failed ||
        sealed ||
        !expected ||
        !Buffer.isBuffer(chunk) ||
        chunk.buffer instanceof SharedArrayBuffer ||
        chunk.length === 0 ||
        pending.length + chunk.length > expected.length
      )
        return deny();
      pending = Buffer.concat([pending, chunk]);
      if (pending.length !== expected.length) return null;
      if (createHash("sha256").update(pending).digest("hex") !== expected.sha256) return deny();
      const result = {
        request: pending,
        clientFrames: expected.frames,
        response: response(position < vectors.length ? position : position - vectors.length + 1),
      };
      pending = Buffer.alloc(0);
      position++;
      return result;
    },
    finish: () => {
      if (failed || sealed || position !== sequence.length || pending.length !== 0) return deny();
      sealed = true;
      return position;
    },
    complete: () => !failed && position === sequence.length,
  });
}
