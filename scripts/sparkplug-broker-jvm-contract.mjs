import { Buffer } from "node:buffer";
import { createHash } from "node:crypto";
import { lstatSync, readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";

const SOURCE_SIZE = 9488;
const SOURCE_SHA = "0bd9c8769c36c886db4550ca656e5f306f7f54a9fcd383c43168c786122a69a7";
const COMPRESSED_SIZE = 4933;
const COMPRESSED_SHA = "1c33652c22ec5bc22847fa72c39f51e77b310de398962b34638d707127dec7c0";
const CLASS_SIZE = 10141;
const CLASS_SHA = "1b57b314e38043f257b9affb494c5984c831c81a295ced514a7f79ad87ff0734";

export const SPARKPLUG_JVM_MARKER = "ADUI_SPARKPLUG_JVM_PREFLIGHT_OK";
export const SPARKPLUG_JVM_TMPFS = Object.freeze({
  "/tmp": "rw,noexec,nosuid,nodev,size=16m,mode=0700,uid=10000,gid=10000",
});

function fail() {
  throw new Error("Sparkplug 固定 JVM 探针源码或编译产物校验失败");
}

function matches(bytes, size, digest) {
  return (
    Buffer.isBuffer(bytes) &&
    bytes.length === size &&
    createHash("sha256").update(bytes).digest("hex") === digest
  );
}

/** 只接受仓库审核源码与固定编译产物；不接受外部 Java 字节码。 */
export function verifySparkplugJvmArtifact(source, compressed) {
  if (
    !matches(source, SOURCE_SIZE, SOURCE_SHA) ||
    !matches(compressed, COMPRESSED_SIZE, COMPRESSED_SHA)
  )
    fail();
  let bytes;
  try {
    bytes = gunzipSync(compressed, { maxOutputLength: CLASS_SIZE });
  } catch {
    fail();
  }
  if (
    !matches(bytes, CLASS_SIZE, CLASS_SHA) ||
    bytes.readUInt32BE(0) !== 0xcafebabe ||
    bytes.readUInt16BE(4) !== 0 ||
    bytes.readUInt16BE(6) !== 55
  )
    fail();
  return bytes;
}

function fixedFile(name, size) {
  const path = new URL("./sparkplug-jvm/" + name, import.meta.url);
  const stat = lstatSync(path);
  if (!stat.isFile() || stat.size !== size || stat.nlink !== 1) fail();
  return readFileSync(path);
}

/** 固定源码和 Class 同次核验，默认读取入口不会执行该 JVM 探针。 */
export function readSparkplugJvmArtifact() {
  return verifySparkplugJvmArtifact(
    fixedFile("AduiRbacProbe.java", SOURCE_SIZE),
    fixedFile("AduiRbacProbe.class.gz", COMPRESSED_SIZE),
  );
}

/** 固定片段写入仅本次容器的 tmpfs；不调用 Broker 或扩展启动回调。 */
export function sparkplugJvmFragment() {
  const encoded = readSparkplugJvmArtifact().toString("base64");
  const java = [
    "/opt/java/openjdk/bin/java",
    "-XX:+DisableAttachMechanism",
    "-XX:-UsePerfData",
    "-XX:ActiveProcessorCount=1",
    "-Xms16m",
    "-Xmx96m",
    "-Xss512k",
    "-XX:MaxMetaspaceSize=96m",
    "-XX:-HeapDumpOnOutOfMemoryError",
    "-XX:ErrorFile=/tmp/adui-jvm-error.log",
    "-Djava.io.tmpdir=/tmp",
    "-Duser.home=/tmp",
    "-Djavax.xml.accessExternalDTD=",
    "-Djavax.xml.accessExternalSchema=",
    "-Dlogback.configurationFile=/tmp/adui-logback.xml",
    "-cp",
    "/tmp",
    "AduiRbacProbe",
  ].join(" ");
  return [
    "umask 077",
    "unset JAVA_TOOL_OPTIONS JDK_JAVA_OPTIONS _JAVA_OPTIONS CLASSPATH",
    "[ -x /opt/java/openjdk/bin/java ]",
    "printf '%s' '" + encoded + "' | /usr/bin/base64 -d > /tmp/AduiRbacProbe.class",
    "printf '%s  %s\\n' '" +
      CLASS_SHA +
      "' /tmp/AduiRbacProbe.class | /usr/bin/sha256sum --check --status",
    "printf '%s\\n' '<configuration><root level=\"OFF\"/></configuration>' > /tmp/adui-logback.xml",
    "proof=$(" + java + ")",
    '[ "$proof" = "' + SPARKPLUG_JVM_MARKER + '" ]',
    "printf '%s\\n' \"$proof\"",
  ].join("\n");
}
