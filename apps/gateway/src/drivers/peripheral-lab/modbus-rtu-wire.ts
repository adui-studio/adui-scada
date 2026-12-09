import { Buffer } from "node:buffer";

/** 固定 RTU 帧实验；不打开串口，不接受站号、功能码或寄存器参数。 */
function crc16(data: Buffer): number {
  let crc = 0xffff;
  for (const byte of data) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ ((crc & 1) === 1 ? 0xa001 : 0);
    }
  }
  return crc;
}

function frame(data: Buffer): Buffer {
  const checksum = Buffer.alloc(2);
  checksum.writeUInt16LE(crc16(data));
  return Buffer.concat([data, checksum]);
}

/** 固定 FC04 只读一个模拟输入寄存器。 */
export function createRtuLabRequest(): Buffer {
  return frame(Buffer.from("010400000001", "hex"));
}

/** 独立离线设备角色，只认可固定读取请求。 */
export function respondRtuLabRequest(request: Buffer, raw: number): Buffer {
  if (!Buffer.isBuffer(request) || !request.equals(createRtuLabRequest())) {
    throw new Error("Modbus RTU 固定读取请求无效");
  }
  if (!Number.isInteger(raw) || raw < 0 || raw > 1000) {
    throw new RangeError("Modbus RTU 模拟数值超出量程");
  }
  const body = Buffer.from([1, 4, 2, 0, 0]);
  body.writeUInt16BE(raw, 3);
  return frame(body);
}

function parseRtuNormalResponse(response: Buffer, source: "离线" | "串口"): number {
  const prefix = source === "串口" ? "Modbus RTU 串口响应" : "Modbus RTU 响应";
  if (!Buffer.isBuffer(response) || response.length !== 7) {
    throw new Error(prefix + "长度无效");
  }
  if (response.readUInt16LE(5) !== crc16(response.subarray(0, 5))) {
    throw new Error(prefix + " CRC 无效");
  }
  if (response[0] !== 1 || response[1] !== 4 || response[2] !== 2) {
    throw new Error(prefix + "站号或功能字段无效");
  }
  const raw = response.readUInt16BE(3);
  if (raw > 1000) {
    throw new RangeError(
      source === "串口" ? "Modbus RTU 串口数值超出量程" : "Modbus RTU 模拟数值超出量程",
    );
  }
  return raw / 10;
}

/** 校验真实串口响应；五字节 FC04 异常帧必须先校验 CRC 再拒绝。 */
export function readRtuSerialResponse(response: Buffer): number {
  if (!Buffer.isBuffer(response) || (response.length !== 5 && response.length !== 7)) {
    throw new Error("Modbus RTU 串口响应长度无效");
  }
  const crcOffset = response.length - 2;
  if (response.readUInt16LE(crcOffset) !== crc16(response.subarray(0, crcOffset))) {
    throw new Error("Modbus RTU 串口响应 CRC 无效");
  }
  if (response[0] !== 1) throw new Error("Modbus RTU 串口响应站号无效");
  if (response.length === 5) {
    if (response[1] !== 0x84) throw new Error("Modbus RTU 串口异常响应功能码无效");
    throw new Error("Modbus RTU 设备返回异常响应");
  }
  return parseRtuNormalResponse(response, "串口");
}

/** 严格接收一个完整 RTU ADU，异常响应不得生成正常样本。 */
export function readRtuLabResponse(response: Buffer): number {
  return parseRtuNormalResponse(response, "离线");
}
