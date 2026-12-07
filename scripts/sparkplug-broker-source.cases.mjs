import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  linkSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  truncateSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { SPARKPLUG_BROKER_ARTIFACTS } from "./sparkplug-broker-artifacts.mjs";
import { verifySparkplugBrokerSources } from "./sparkplug-broker-source.mjs";

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), "adui-sparkplug-source-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return root;
}

function archiveDirectory(root) {
  const directory = join(root, ".artifacts", "sparkplug-broker");
  mkdirSync(directory, { recursive: true });
  return directory;
}

void test("Sparkplug 本地发行包目录缺失时不回显宿主路径", (t) => {
  const root = fixture(t);
  assert.throws(() => verifySparkplugBrokerSources(root), {
    message: "Sparkplug 固定发行包取证失败：固定目录；Sparkplug 发行包文件系统操作失败",
  });
});

void test("Sparkplug 拒绝上层及发行包目录的链接或联接", (t) => {
  for (const name of [".artifacts", "sparkplug-broker"]) {
    const root = fixture(t);
    const outside = fixture(t);
    const parent = name === ".artifacts" ? root : join(root, ".artifacts");
    mkdirSync(parent, { recursive: true });
    symlinkSync(outside, join(parent, name), "junction");
    assert.throws(() => verifySparkplugBrokerSources(root), /固定普通目录/u);
  }
});

void test("Sparkplug 拒绝缺失、目录以及错误长度的固定发行包", (t) => {
  const root = fixture(t);
  const directory = archiveDirectory(root);
  const path = join(directory, SPARKPLUG_BROKER_ARTIFACTS.broker.name);
  assert.throws(
    () => verifySparkplugBrokerSources(root),
    /Broker 发行包；Sparkplug 发行包文件系统操作失败/u,
  );
  mkdirSync(path);
  assert.throws(() => verifySparkplugBrokerSources(root), /固定普通文件/u);
  rmSync(path, { recursive: true });
  writeFileSync(path, "合成夹具");
  assert.throws(() => verifySparkplugBrokerSources(root), /字节数无效/u);
});

void test("Sparkplug 拒绝同一文件的硬链接输入", (t) => {
  const root = fixture(t);
  const directory = archiveDirectory(root);
  const source = join(root, "fixture.zip");
  writeFileSync(source, "合成夹具");
  linkSync(source, join(directory, SPARKPLUG_BROKER_ARTIFACTS.broker.name));
  assert.throws(() => verifySparkplugBrokerSources(root), /固定普通文件/u);
});

void test("Sparkplug 实际读取同尺寸伪造文件后拒绝摘要且释放文件", (t) => {
  const root = fixture(t);
  const directory = archiveDirectory(root);
  const artifact = SPARKPLUG_BROKER_ARTIFACTS.broker;
  const path = join(directory, artifact.name);
  writeFileSync(path, "");
  truncateSync(path, artifact.size);
  assert.throws(() => verifySparkplugBrokerSources(root), /固定发行包摘要不匹配/u);
  rmSync(path);
});

void test("Sparkplug 真实命令拒绝缺失确认及附加路径参数", () => {
  const entry = fileURLToPath(new URL("./sparkplug-broker-source.mjs", import.meta.url));
  for (const args of [[], ["--confirm-verify-sparkplug-archives", "外部路径"]]) {
    const result = spawnSync(process.execPath, [entry, ...args], { encoding: "utf8" });
    assert.equal(result.status, 1);
    assert.equal(result.stdout, "");
    assert.equal(result.stderr.trim(), "Sparkplug 发行包取证需要唯一固定确认参数");
  }
});
