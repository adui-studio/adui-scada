import { Buffer } from "node:buffer";
import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";

const ENGINE_ID = Buffer.from("80007ed90541447569", "hex");
const USER = Buffer.from("adui-offline");
const OID = Buffer.from("2b06010201010300", "hex");
const MAX_SEQUENCE = 64;

/** 仅编码固定实验需要的短 BER 字段，不提供通用 ASN.1 编解码入口。 */
function tlv(tag: number, content: Buffer): Buffer {
  if (content.length > 255) throw new Error("SNMPv3 固定实验字段过长");
  const length = content.length < 128 ? [content.length] : [0x81, content.length];
  return Buffer.concat([Buffer.from([tag, ...length]), content]);
}

function integer(value: number): Buffer {
  const bytes = value < 128 ? Buffer.from([value]) : Buffer.alloc(2);
  if (value >= 128) bytes.writeUInt16BE(value);
  return tlv(2, bytes);
}

function octets(value: Buffer): Buffer {
  return tlv(4, value);
}

function sequence(...parts: Buffer[]): Buffer {
  return tlv(0x30, Buffer.concat(parts));
}

function scoped(id: number, response: boolean, ticks = 10000): Buffer {
  const raw = Buffer.alloc(2);
  raw.writeUInt16BE(ticks);
  const binding = sequence(tlv(6, OID), response ? tlv(0x43, raw) : tlv(5, Buffer.alloc(0)));
  const pdu = tlv(
    response ? 0xa2 : 0xa0,
    Buffer.concat([integer(id), integer(0), integer(0), sequence(binding)]),
  );
  return sequence(octets(ENGINE_ID), octets(Buffer.alloc(0)), pdu);
}

/** 固定会话使用不同方向的唯一盐；不涉及真实权威引擎发现或时钟同步。 */
function salt(seed: bigint, id: number, response: boolean): Buffer {
  const bytes = Buffer.alloc(8);
  bytes.writeBigUInt64BE(seed + BigInt(id * 2 + Number(response)));
  return bytes;
}

function iv(privacy: Buffer): Buffer {
  const value = Buffer.alloc(16);
  value.writeUInt32BE(1, 0);
  value.writeUInt32BE(10, 4);
  privacy.copy(value, 8);
  return value;
}

/** 构造认证字段为零的规范固定消息，并准确计算认证字段的字节偏移。 */
function envelope(id: number, response: boolean, privacy: Buffer, encrypted: Buffer) {
  const version = integer(3);
  const header = sequence(
    integer(id),
    integer(1024),
    octets(Buffer.from([response ? 3 : 7])),
    integer(3),
  );
  const prefix = Buffer.concat([octets(ENGINE_ID), integer(1), integer(10), octets(USER)]);
  const auth = octets(Buffer.alloc(24));
  const securityBody = Buffer.concat([prefix, auth, octets(privacy)]);
  const securitySequence = tlv(0x30, securityBody);
  const security = octets(securitySequence);
  const body = Buffer.concat([version, header, security, octets(encrypted)]);
  const packet = tlv(0x30, body);
  const authOffset =
    packet.length -
    body.length +
    version.length +
    header.length +
    security.length -
    securitySequence.length +
    securitySequence.length -
    securityBody.length +
    prefix.length +
    auth.length -
    24;
  return { packet, authOffset };
}

/**
 * 固定离线 SNMPv3 authPriv 会话：SHA-256 截断 24 字节、AES-128-CFB。
 * 仅供仓库内部模拟器与测试使用，不能配置网络、OID 或真实设备凭据。
 * 可注入公开测试向量；常规离线实例使用独立随机局部密钥，关闭时清除内部副本。
 */
export function createSnmpV3LabWire(authKey?: Buffer, privacyKey?: Buffer, saltSeed?: Buffer) {
  if (
    ((authKey === undefined || privacyKey === undefined || saltSeed === undefined) &&
      (authKey !== undefined || privacyKey !== undefined || saltSeed !== undefined)) ||
    (authKey !== undefined && (!Buffer.isBuffer(authKey) || authKey.length !== 32)) ||
    (privacyKey !== undefined && (!Buffer.isBuffer(privacyKey) || privacyKey.length !== 16)) ||
    (saltSeed !== undefined && (!Buffer.isBuffer(saltSeed) || saltSeed.length !== 7))
  ) {
    throw new TypeError("SNMPv3 固定实验密钥或盐长度无效");
  }
  const authentication = authKey === undefined ? randomBytes(32) : Buffer.from(authKey);
  const encryption = privacyKey === undefined ? randomBytes(16) : Buffer.from(privacyKey);
  const seed = BigInt(`0x${(saltSeed ?? randomBytes(7)).toString("hex")}`);
  let id = 0;
  let phase: "READY" | "REQUEST" | "RESPONSE" | "CLOSED" = "READY";

  function close(): void {
    phase = "CLOSED";
    authentication.fill(0);
    encryption.fill(0);
  }
  function reject(message: string): never {
    close();
    throw new Error(message);
  }
  function mac(packet: Buffer): Buffer {
    return createHmac("sha256", authentication).update(packet).digest().subarray(0, 24);
  }
  function seal(response: boolean, plaintext: Buffer): Buffer {
    const privacy = salt(seed, id, response);
    const cipher = createCipheriv("aes-128-cfb", encryption, iv(privacy));
    const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
    const { packet, authOffset } = envelope(id, response, privacy, encrypted);
    mac(packet).copy(packet, authOffset);
    return packet;
  }
  function open(message: Buffer, response: boolean, expected: Buffer): Buffer {
    if (!Buffer.isBuffer(message) || message.length > 255 || message.length < expected.length) {
      return reject("SNMPv3 固定实验报文长度无效");
    }
    const privacy = salt(seed, id, response);
    const encrypted = message.subarray(message.length - expected.length);
    const { packet, authOffset } = envelope(id, response, privacy, encrypted);
    if (message.length !== packet.length) return reject("SNMPv3 固定实验报文长度无效");
    const receivedMac = message.subarray(authOffset, authOffset + 24);
    const unsigned = Buffer.from(message);
    unsigned.fill(0, authOffset, authOffset + 24);
    if (!unsigned.equals(packet)) return reject("SNMPv3 固定实验身份或安全头无效");
    if (!timingSafeEqual(mac(unsigned), receivedMac)) return reject("SNMPv3 固定实验认证失败");
    const decipher = createDecipheriv("aes-128-cfb", encryption, iv(privacy));
    return Buffer.concat([decipher.update(encrypted), decipher.final()]);
  }
  return {
    request(): Buffer {
      if (phase !== "READY") return reject("SNMPv3 固定实验会话状态无效");
      if (id >= MAX_SEQUENCE) return reject("SNMPv3 固定实验会话序号耗尽");
      id += 1;
      const message = seal(false, scoped(id, false));
      phase = "REQUEST";
      return message;
    },
    respond(request: Buffer, ticks: number): Buffer {
      if (phase !== "REQUEST") return reject("SNMPv3 固定实验会话状态无效");
      const expected = scoped(id, false);
      if (!open(request, false, expected).equals(expected)) {
        return reject("SNMPv3 固定实验只读请求无效");
      }
      if (!Number.isInteger(ticks) || ticks < 256 || ticks > 32767) {
        return reject("SNMPv3 固定实验 TimeTicks 量程无效");
      }
      const message = seal(true, scoped(id, true, ticks));
      phase = "RESPONSE";
      return message;
    },
    read(response: Buffer): number {
      if (phase !== "RESPONSE") return reject("SNMPv3 固定实验会话状态无效");
      const expected = scoped(id, true);
      const plaintext = open(response, true, expected);
      if (!plaintext.subarray(0, -2).equals(expected.subarray(0, -2))) {
        return reject("SNMPv3 固定实验响应 PDU 或 OID 无效");
      }
      const ticks = plaintext.readUInt16BE(plaintext.length - 2);
      if (ticks < 256 || ticks > 32767) return reject("SNMPv3 固定实验 TimeTicks 量程无效");
      phase = "READY";
      return ticks / 100;
    },
    close,
  };
}
