import { createHash } from "node:crypto";

const failure = "可信采集原生候选线协议拒绝";
// 由已审阅原始契约的独立真实 RC25/pg 内存编解码实验固定，不从传输端声明推导。
const manifests = Object.freeze({
  "initial-preview": [39, "c853ffe167a59e7f94616f5ba97da133c2a011ae9907702334f8343edbadcffc"],
  "baseline-delta": [58, "90d1c5e8de8b431719d2cfb33aef5908cddbbf3cfb17b2049adbc3be6a099d3c"],
  baseline: [19, "27eb4d7eddd590ef025cb389d1cdb6b15e6a676f09954e18beee4cc1dadb4566"],
  delta: [39, "aaa8114cf9981b077e5f3f777e0fe1bb5eb26cbff39d44c2a8993035ea291a44"],
  complete: [19, "33d8b5701d32997a29d45fb374e454a81da7416da81687ec96b89c752411d2e1"],
  "column-drift": [19, "8b8037d60b5a7fdb574f9ebd465f976f4fba63f1432119b19225925ee5b2616f"],
  "pk-drift": [19, "f875c1d5fc43eef8f13aec74617485280e13c847bf63a9bd0d80428082f5ccbc"],
  "fk-drift": [19, "4005945cbf3bcece01df44d8edecbb5ded8663ea6105fb8c571c86a0b56374c7"],
  "unique-drift": [19, "a7d1e68e8d7d057592bf329ebde655f69833dd52b1dc32bf0c2bb8b857282869"],
  "check-drift": [19, "ee786ae8364dc7b1a7930206832eb87118c9456e256f490683f78789d735d23c"],
  "extra-table": [19, "1a8128be18bc9971318daf0f59f081023ad273ee480dd0b21b52d11d02315c7c"],
  "rls-drift": [19, "5695b2cc288cd69aedbdd8749fd1b506ceded4c81a8fe35566079b0b36aa2fb1"],
});

/** @typedef {keyof typeof manifests} Scenario 固定合成场景。 */
/** @typedef {[number, number, string, number, number, string, number, number, number]} Vector 固定请求及响应完整向量。 */
/** @param {Buffer} bytes 独立原始字节。 */
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
/** @param {unknown} value 输入原始字节。 @param {number} max 有界大小。 */
function copyBytes(value, max) {
  if (
    !Buffer.isBuffer(value) ||
    value.buffer instanceof SharedArrayBuffer ||
    value.length === 0 ||
    value.length > max
  ) {
    throw new Error(failure);
  }
  return Buffer.from(value);
}

/**
 * 仅验证已固定的合成场景双向完整批次，不解析、接受或执行任意 SQL。
 * 先验证完整向量及全部响应原件；任何非法分片、方向、提前结束或重复封存永久拒绝。
 * @param {Scenario} scenario 固定场景名称。
 * @param {unknown} manifestBytes 已审阅向量的紧凑 JSON 原始字节。
 * @param {readonly unknown[]} responseBatches 独立生成的全部合成响应批次。
 */
export function createFixedRc25CandidateWire(scenario, manifestBytes, responseBatches) {
  if (typeof scenario !== "string" || !Object.hasOwn(manifests, scenario)) throw new Error(failure);
  const [count, digest] = manifests[scenario];
  const raw = copyBytes(manifestBytes, 16384);
  if (sha(raw) !== digest || !Array.isArray(responseBatches) || responseBatches.length !== count)
    throw new Error(failure);
  /** @type {Vector[]} 已由独立固定摘要约束的有序向量。 */
  const vectors = JSON.parse(raw.toString("utf8"));
  if (vectors.length !== count) throw new Error(failure);
  const responses = vectors.map((vector, position) => {
    const bytes = copyBytes(responseBatches[position], 65536);
    if (bytes.length !== vector[4] || sha(bytes) !== vector[5]) throw new Error(failure);
    return bytes;
  });
  let position = 0;
  let pending = Buffer.alloc(0);
  let received = 0;
  let awaitingServer = false;
  let failed = false;
  let sealed = false;
  /** @returns {never} 固定拒绝并永久失效。 */
  function deny() {
    failed = true;
    pending = Buffer.alloc(0);
    received = 0;
    throw new Error(failure);
  }
  /** @param {unknown} chunk 本次客户端或服务端字节。 @param {boolean} server 是否为服务端方向。 */
  function accept(chunk, server) {
    if (failed || sealed || position >= vectors.length || awaitingServer !== server) return deny();
    const vector = vectors[position];
    const length = server ? vector[4] : vector[1];
    if (
      !Buffer.isBuffer(chunk) ||
      chunk.buffer instanceof SharedArrayBuffer ||
      chunk.length === 0 ||
      received + chunk.length > length
    )
      return deny();
    // 只持有独立复制的完整有界缓冲，禁止在审核完成之前交付前缀。
    if (received === 0) pending = Buffer.alloc(length);
    if (server && !chunk.equals(responses[position].subarray(received, received + chunk.length)))
      return deny();
    chunk.copy(pending, received);
    received += chunk.length;
    if (received !== length) return null;
    if (
      sha(pending) !== (server ? vector[5] : vector[2]) ||
      (server && !pending.equals(responses[position]))
    )
      return deny();
    const matched = { bytes: pending, frames: server ? vector[6] : vector[3] };
    pending = Buffer.alloc(0);
    received = 0;
    awaitingServer = !server;
    if (server) position++;
    return matched;
  }
  return Object.freeze({
    /** @param {unknown} chunk 本次客户端分片。 */
    acceptClient: (chunk) => accept(chunk, false),
    /** @param {unknown} chunk 本次服务端分片。 */
    acceptServer: (chunk) => accept(chunk, true),
    // 对端仅获取已预核验响应的独立副本，不会改变门禁内部字节。
    response: () => {
      if (failed || sealed || !awaitingServer || pending.length !== 0) return deny();
      return Buffer.from(responses[position]);
    },
    complete: () => !failed && !awaitingServer && position === vectors.length,
    finish: () => {
      if (failed || sealed || awaitingServer || pending.length !== 0 || position !== vectors.length)
        return deny();
      sealed = true;
      return position;
    },
  });
}
