import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const text = (path) => readFileSync(resolve(root, path), "utf8");
const json = (path) => JSON.parse(text(path));
const expected = new Map([
  ["tsconfig.json", "@adui/tsconfig/node"],
  ["apps/web-react/tsconfig.app.json", "@adui/tsconfig/react"],
  ["apps/web-react/tsconfig.node.json", "@adui/tsconfig/node"],
  ["apps/web-vue/tsconfig.app.json", "@adui/tsconfig/vue"],
  ["apps/web-vue/tsconfig.node.json", "@adui/tsconfig/vue-node"],
  ["apps/server/tsconfig.json", "@adui/tsconfig/nest"],
  ["apps/gateway/tsconfig.json", "@adui/tsconfig/node"],
  ["packages/core/tsconfig.json", "@adui/tsconfig/core"],
  ["packages/api-client/tsconfig.json", "@adui/tsconfig/browser"],
  ["packages/draft-storage/tsconfig.json", "@adui/tsconfig/browser"],
  ["packages/runtime/tsconfig.json", "@adui/tsconfig/browser"],
]);
const packages = [
  "apps/web-react",
  "apps/web-vue",
  "apps/server",
  "packages/core",
  "packages/api-client",
  "packages/draft-storage",
  "packages/runtime",
];

for (const [path, base] of expected) {
  assert.equal(json(path).extends, base, `${path} 必须继承 ${base}`);
}
for (const path of packages) {
  assert.equal(
    json(`${path}/package.json`).devDependencies?.["@adui/tsconfig"],
    "workspace:*",
    `${path} 必须依赖共享 tsconfig 包`,
  );
}
const baseConfig = json("packages/tsconfig/package.json");
for (const name of ["react", "vue", "nest", "node", "vue-node", "core", "browser"]) {
  assert.ok(baseConfig.exports?.[`./${name}`], `缺少 tsconfig 子路径：${name}`);
}

/**
 * Core 为浏览器保留 .ts 源码出口，为 NodeNext 消费端提供编译产物和类型声明。
 * 防止 NestJS 直接将 Core 的 .ts 源码纳入自己的 rootDir，触发 TS5097 / TS6059。
 */
const corePackage = json("packages/core/package.json");
const coreBuildConfig = json("packages/core/tsconfig.build.json");
for (const entry of [".", "./editor"]) {
  const pkg = corePackage.exports?.[entry];
  assert.ok(pkg?.default?.endsWith(".ts"), `Core ${entry} 必须保留前端源码出口`);
  assert.ok(pkg?.node?.types?.endsWith(".d.ts"), `Core ${entry} 必须提供 Node 类型声明`);
  assert.ok(pkg?.node?.default?.endsWith(".js"), `Core ${entry} 必须提供 Node 编译产物`);
}
assert.equal(coreBuildConfig.extends, "./tsconfig.json", "Core Node 构建必须继承共享配置");
assert.equal(coreBuildConfig.compilerOptions?.rewriteRelativeImportExtensions, true);
assert.equal(coreBuildConfig.compilerOptions?.noEmit, false);
const scripts = json("package.json").scripts;
assert.equal(scripts["test:deps:archive"], "node --test scripts/dependency-archive.cases.mjs");
assert.ok(
  scripts.ready?.includes("pnpm run test:deps:archive &&"),
  "完整质量链必须包含依赖归档兼容性专项",
);
assert.ok(scripts.ready?.includes("pnpm run build:core && vp check"), "质量检查前必须构建 Core");
// 本地合成网关暂由根目录管理，不增加工作区清单或独立依赖。
assert.equal(scripts["lab:gateway"], "node apps/gateway/src/main.ts");
assert.equal(scripts["lab:gateway:continuous"], "node apps/gateway/src/main.ts --continuous");
assert.equal(
  scripts["lab:gateway:receiver"],
  "pnpm run build:core && node apps/server/scripts/lab-gateway-receiver.mjs",
);
assert.equal(
  scripts["lab:gateway:sse"],
  "pnpm run build:server && node apps/server/dist/gateway-lab/main.js --local-gateway-lab",
);
assert.equal(
  scripts["test:gateway"],
  [
    "pnpm run build:core && node --test",
    "apps/gateway/test/synthetic-gateway.cases.mjs",
    "apps/gateway/test/scheduled-gateway.cases.mjs",
    "apps/gateway/test/acquisition-runner.cases.mjs",
    "apps/gateway/test/acquisition-host.cases.mjs",
    "apps/gateway/test/multiprotocol-lab.cases.mjs",
    "apps/gateway/test/adapter-registry.cases.mjs",
    "apps/gateway/test/modbus-driver.cases.mjs",
    "apps/gateway/test/plc-lab.cases.mjs",
    "apps/gateway/test/telemetry-lab.cases.mjs",
    "apps/gateway/test/peripheral-lab.cases.mjs",
    "apps/gateway/test/power-lab.cases.mjs",
    "apps/gateway/test/sparkplug-lab.cases.mjs",
    "apps/gateway/test/sparkplug-mqtt-lab.cases.mjs",
    "apps/gateway/test/http-rest-lab.cases.mjs",
    "apps/gateway/test/mc-lab.cases.mjs",
    "apps/gateway/test/fins-lab.cases.mjs",
    "apps/server/test/gateway-lab-receiver.cases.mjs",
    "apps/server/test/gateway-lab-supervisor.cases.mjs",
    "packages/runtime/test/gateway-lab-runtime.cases.mjs",
    "&& node --test apps/gateway/test/expanded-lab.cases.mjs",
  ].join(" "),
  "Gateway 测试必须覆盖全部规定的采集链路",
);
assert.equal(
  scripts["test:modbus:fixture"],
  "node --test apps/modbus-simulator/test/fixture.cases.mjs",
  "Modbus 模拟帧测试入口不正确",
);
assert.equal(
  scripts["test:modbus:protocol"],
  "node --test apps/modbus-simulator/test/protocol.cases.mjs",
  "Modbus 真实协议测试入口不正确",
);
assert.equal(
  scripts["test:mqtt:fixture"],
  "node --test apps/mqtt-simulator/test/fixture.cases.mjs",
  "MQTT 模拟帧测试入口不正确",
);
assert.ok(
  scripts.ready?.includes("pnpm run test:mqtt:fixture &&"),
  "完整质量链必须包含 MQTT 模拟帧测试",
);
assert.equal(
  scripts["test:mqtt:publisher"],
  "node --test apps/mqtt-simulator/test/publisher.cases.mjs",
  "MQTT 发布端生命周期测试入口不正确",
);
assert.ok(
  scripts.ready?.includes("pnpm run test:mqtt:publisher &&"),
  "完整质量链必须包含 MQTT 发布端生命周期测试",
);
assert.equal(
  scripts["test:sparkplug:edge"],
  "node --test apps/mqtt-simulator/test/sparkplug-edge-session.cases.mjs",
  "Sparkplug 发布端测试入口不正确",
);
assert.equal(
  scripts["test:sparkplug:broker:artifacts"],
  "node --test scripts/sparkplug-broker-artifacts.cases.mjs",
  "Sparkplug 发行包测试入口不正确",
);
assert.ok(
  scripts.ready?.includes("pnpm run test:sparkplug:edge &&"),
  "完整质量链必须包含 Sparkplug 发布端测试",
);
assert.ok(
  scripts.ready?.includes("pnpm run test:sparkplug:broker:artifacts &&"),
  "完整质量链必须包含 Sparkplug 发行包测试",
);
assert.equal(
  scripts["test:sparkplug:broker:source"],
  "node --test scripts/sparkplug-broker-source.cases.mjs",
  "Sparkplug 发行包本地取证测试入口不正确",
);
assert.equal(
  scripts["test:sparkplug:broker:rbac"],
  "node --test scripts/sparkplug-broker-rbac.cases.mjs",
  "Sparkplug RBAC 配置测试入口不正确",
);
assert.equal(
  scripts["sparkplug:broker:source"],
  "node scripts/sparkplug-broker-source.mjs",
  "Sparkplug 发行包真实取证入口不正确",
);
assert.ok(
  scripts.ready?.includes("pnpm run test:sparkplug:broker:source &&"),
  "完整质量链必须包含 Sparkplug 本地取证测试",
);
assert.ok(
  scripts.ready?.includes("pnpm run test:sparkplug:broker:rbac &&"),
  "完整质量链必须包含 Sparkplug RBAC 配置测试",
);
assert.ok(
  !scripts.ready?.includes("pnpm run sparkplug:broker:source"),
  "真实发行包取证不得进入默认质量链",
);
assert.equal(
  scripts["test:sparkplug:broker:review"],
  "node --test scripts/sparkplug-broker-review.cases.mjs",
  "Sparkplug 归档和 JRE 审核测试入口不正确",
);
assert.equal(
  scripts["sparkplug:broker:review"],
  "node scripts/sparkplug-broker-review.mjs",
  "Sparkplug 真实审核入口不正确",
);
assert.ok(
  scripts.ready?.includes("pnpm run test:sparkplug:broker:review &&"),
  "完整质量链必须包含 Sparkplug 归档与 JRE 审核测试",
);
assert.ok(
  !scripts.ready?.includes("pnpm run sparkplug:broker:review"),
  "真实归档与 JRE 审核不得进入默认质量链",
);
assert.equal(
  scripts["test:sparkplug:broker:build"],
  "node --test scripts/sparkplug-broker-build.cases.mjs",
  "Sparkplug 镜像装配测试入口不正确",
);
assert.equal(
  scripts["sparkplug:broker:build"],
  "node scripts/sparkplug-broker-build.mjs",
  "Sparkplug 真实候选构建入口不正确",
);
assert.ok(
  text("scripts/sparkplug-broker-build.mjs").includes(
    'from "./sparkplug-broker-build-identity.mjs";',
  ),
  "Sparkplug 候选构建必须使用独立镜像身份审核模块",
);
assert.ok(
  text("scripts/sparkplug-broker-build.cases.mjs").includes(
    'import "./sparkplug-broker-build-identity.cases.mjs";',
  ),
  "Sparkplug 双镜像存储身份回归必须接入正式专项",
);
assert.ok(
  scripts.ready?.includes("pnpm run test:sparkplug:broker:build &&"),
  "完整质量链必须包含 Sparkplug 候选镜像装配测试",
);
assert.ok(
  !scripts.ready?.includes("pnpm run sparkplug:broker:build"),
  "真实候选镜像构建不得进入默认质量链",
);
assert.equal(
  scripts["test:sparkplug:broker:content"],
  "node --test scripts/sparkplug-broker-content.cases.mjs",
  "Sparkplug 镜像内容核验测试入口不正确",
);
assert.equal(
  scripts["sparkplug:broker:content"],
  "node scripts/sparkplug-broker-content.mjs",
  "Sparkplug 真实镜像内容核验入口不正确",
);
assert.ok(
  text("scripts/sparkplug-broker-content.mjs").includes(
    'from "./sparkplug-broker-image-content.mjs";',
  ),
  "Sparkplug 镜像内容核验必须使用独立归档读取模块",
);
assert.ok(
  scripts.ready?.includes("pnpm run test:sparkplug:broker:content &&"),
  "完整质量链必须包含 Sparkplug 镜像内容核验测试",
);
assert.ok(
  !scripts.ready?.includes("pnpm run sparkplug:broker:content"),
  "真实镜像内容导出不得进入默认质量链",
);
assert.equal(
  scripts["test:sparkplug:broker:metadata"],
  "node --test scripts/sparkplug-broker-metadata.cases.mjs",
  "Sparkplug 固定元数据审核测试入口不正确",
);
assert.equal(
  scripts["sparkplug:broker:metadata"],
  "node scripts/sparkplug-broker-metadata.mjs",
  "Sparkplug 真实元数据审核入口不正确",
);
assert.ok(
  scripts.ready?.includes("pnpm run test:sparkplug:broker:metadata &&"),
  "完整质量链必须包含 Sparkplug 固定元数据审核测试",
);
assert.ok(
  !scripts.ready?.includes("pnpm run sparkplug:broker:metadata"),
  "真实固定发行包及 Windows Schema 校验不得进入默认质量链",
);
assert.ok(
  text("scripts/sparkplug-broker-metadata.mjs").includes(
    'import("./sparkplug-broker-content.mjs")',
  ),
  "Sparkplug 元数据审核必须复用已验收候选内容摘要",
);
assert.equal(
  scripts["test:sparkplug:broker:licenses"],
  "node --test scripts/sparkplug-broker-license.cases.mjs",
  "Sparkplug 组件许可证据测试入口不正确",
);
assert.equal(
  scripts["sparkplug:broker:licenses"],
  "node scripts/sparkplug-broker-license.mjs",
  "Sparkplug 真实组件许可证据入口不正确",
);
assert.ok(
  scripts.ready?.includes("pnpm run test:sparkplug:broker:licenses &&"),
  "完整质量链必须包含 Sparkplug 组件许可证据测试",
);
assert.ok(
  !scripts.ready?.includes("pnpm run sparkplug:broker:licenses"),
  "真实固定发行包许可证据审核不得进入默认质量链",
);
assert.ok(
  text("scripts/sparkplug-broker-license.mjs").includes('import("./sparkplug-broker-content.mjs")'),
  "Sparkplug 许可证据审核必须复用已验收候选内容摘要",
);
assert.equal(
  scripts["test:sparkplug:broker:stopped"],
  "node --test scripts/sparkplug-broker-isolation.cases.mjs",
  "Sparkplug 停止态隔离测试入口不正确",
);
assert.equal(
  scripts["sparkplug:broker:stopped"],
  "node scripts/sparkplug-broker-isolation.mjs",
  "Sparkplug 真实停止态隔离入口不正确",
);
assert.ok(
  scripts.ready?.includes("pnpm run test:sparkplug:broker:stopped &&"),
  "完整质量链必须包含 Sparkplug 停止态隔离测试",
);
assert.ok(
  !scripts.ready?.includes("pnpm run sparkplug:broker:stopped"),
  "真实停止态资源创建不得进入默认质量链",
);
assert.ok(
  text("scripts/sparkplug-broker-isolation.mjs").includes(
    'import("./sparkplug-broker-content.mjs")',
  ),
  "Sparkplug 停止态隔离必须复用已验收候选镜像身份",
);
assert.equal(
  scripts["test:sparkplug:broker:secrets"],
  "node --test scripts/sparkplug-broker-secrets.cases.mjs",
  "Sparkplug 临时凭据测试入口不正确",
);
assert.equal(
  scripts["sparkplug:broker:secrets"],
  "node scripts/sparkplug-broker-secrets.mjs",
  "Sparkplug 真实临时凭据核验入口不正确",
);
assert.ok(
  scripts.ready?.includes("pnpm run test:sparkplug:broker:secrets &&"),
  "完整质量链必须包含 Sparkplug 临时凭据测试",
);
assert.ok(
  !scripts.ready?.includes("pnpm run sparkplug:broker:secrets"),
  "真实 Windows 临时凭据核验不得进入默认质量链",
);
assert.ok(
  text("scripts/sparkplug-broker-secrets.mjs").includes("createWindowsSparkplugNtfsGuard") &&
    text("scripts/sparkplug-broker-secrets.mjs").includes("createSparkplugRbacCredentials"),
  "Sparkplug 凭据必须复用固定权限与哈希契约",
);
assert.equal(
  scripts["test:sparkplug:broker:mount"],
  "node --test scripts/sparkplug-broker-mount.cases.mjs",
  "Sparkplug 只读凭据挂载测试入口不正确",
);
assert.equal(
  scripts["sparkplug:broker:mount"],
  "node scripts/sparkplug-broker-mount.mjs",
  "Sparkplug 真实只读凭据挂载入口不正确",
);
assert.ok(
  scripts.ready?.includes("pnpm run test:sparkplug:broker:mount &&"),
  "完整质量链必须包含 Sparkplug 只读凭据挂载测试",
);
assert.ok(
  !scripts.ready?.includes("pnpm run sparkplug:broker:mount"),
  "真实停止态凭据挂载不得进入默认质量链",
);
assert.ok(
  text("scripts/sparkplug-broker-mount.mjs").includes("createSparkplugSecretLease") &&
    text("scripts/sparkplug-broker-mount.mjs").includes("runSparkplugStoppedCheck"),
  "Sparkplug 挂载必须复用固定凭据租约与停止态验收",
);
assert.equal(
  scripts["test:sparkplug:broker:read"],
  "node --test scripts/sparkplug-broker-read.cases.mjs",
  "Sparkplug 凭据读取探针测试入口不正确",
);
assert.equal(
  scripts["sparkplug:broker:read"],
  "node scripts/sparkplug-broker-read.mjs",
  "Sparkplug 真实凭据读取探针入口不正确",
);
assert.ok(
  scripts.ready?.includes("pnpm run test:sparkplug:broker:read &&"),
  "完整质量链必须包含 Sparkplug 凭据读取探针测试",
);
assert.ok(
  !scripts.ready?.includes("pnpm run sparkplug:broker:read"),
  "真实容器读取探针不得进入默认质量链",
);
assert.ok(
  text("scripts/sparkplug-broker-read.mjs").includes("inspectFixedSparkplugImage") &&
    text("scripts/sparkplug-broker-read.mjs").includes("createSparkplugSecretLease") &&
    text("scripts/sparkplug-broker-read.mjs").includes("assertCredentialDigest"),
  "Sparkplug 读取必须复用固定镜像与同一凭据租约",
);
assert.equal(
  scripts["sparkplug:broker:jvm"],
  "node scripts/sparkplug-broker-jvm.mjs",
  "Sparkplug 真实 JVM 预检入口不正确",
);
assert.ok(
  !scripts.ready?.includes("pnpm run sparkplug:broker:jvm"),
  "真实 JVM 容器预检不得进入默认质量链",
);
assert.ok(
  text("scripts/sparkplug-broker-jvm.mjs").includes("inspectFixedSparkplugImage") &&
    text("scripts/sparkplug-broker-jvm.mjs").includes("createSparkplugSecretLease") &&
    text("scripts/sparkplug-broker-read.cases.mjs").includes("verifySparkplugJvmArtifact"),
  "Sparkplug JVM 必须复用固定镜像、凭据及编译产物回归",
);
assert.equal(
  scripts["test:sparkplug:broker:risk"],
  "node --test scripts/sparkplug-broker-risk-evidence.cases.mjs",
  "Sparkplug 组合镜像风险取证测试入口不正确",
);
assert.equal(
  scripts["sparkplug:broker:risk"],
  "node scripts/sparkplug-broker-risk-evidence.mjs",
  "Sparkplug 真实风险取证入口不正确",
);
assert.ok(
  scripts.ready?.includes("pnpm run test:sparkplug:broker:risk &&") &&
    !scripts.ready?.includes("pnpm run sparkplug:broker:risk"),
  "完整质量链仅允许 Sparkplug 离线风险取证测试",
);
assert.ok(
  text("scripts/sparkplug-broker-risk-evidence.mjs").includes("inspectFixedSparkplugImage") &&
    text("scripts/sparkplug-broker-risk-evidence.mjs").includes(
      "readVerifiedSparkplugBrokerSources",
    ) &&
    text("scripts/sparkplug-broker-risk-evidence.mjs").includes("SPARKPLUG_CANDIDATE_INVENTORY") &&
    text("scripts/sparkplug-broker-risk-evidence.mjs").includes('"--only-package-type"'),
  "Sparkplug 组合镜像风险取证必须绑定既有固定身份及材料",
);
assert.equal(
  scripts["test:sparkplug:interop"],
  "node --test scripts/sparkplug-lab-session.cases.mjs",
  "Sparkplug 离线互操作契约测试入口不正确",
);
assert.ok(
  scripts.ready?.includes("pnpm run test:sparkplug:interop &&") &&
    scripts["sparkplug:interop"] === undefined,
  "完整质量链仅允许 Sparkplug 离线互操作契约测试",
);
assert.equal(
  scripts["test:sparkplug:client"],
  "node --test scripts/sparkplug-client-session.cases.mjs",
  "Sparkplug 客户端候选测试入口不正确",
);
assert.ok(
  scripts.ready?.includes("pnpm run test:sparkplug:client &&") &&
    scripts["sparkplug:client"] === undefined,
  "完整质量链仅允许 Sparkplug 客户端离线回归",
);
assert.equal(
  scripts["test:sparkplug:client:build"],
  "node --test scripts/sparkplug-client-build.cases.mjs",
  "Sparkplug 客户端镜像构建专项入口不正确",
);
assert.equal(
  scripts["sparkplug:client:build"],
  "node scripts/sparkplug-client-build.mjs",
  "Sparkplug 客户端镜像真实构建入口不正确",
);
assert.ok(
  scripts.ready?.includes("pnpm run test:sparkplug:client:build &&") &&
    !scripts.ready?.includes("pnpm run sparkplug:client:build"),
  "真实客户端镜像构建必须独立确认执行",
);
assert.equal(
  scripts["test:mqtt:image"],
  "node --test scripts/docker-mqtt-image-review.cases.mjs",
  "MQTT 镜像审核测试入口不正确",
);
assert.equal(
  scripts["test:mqtt:frame"],
  "node --test apps/gateway/test/mqtt-lab-frame.cases.mjs",
  "MQTT 接收帧测试入口不正确",
);
assert.ok(
  scripts.ready?.includes("pnpm run test:mqtt:frame &&"),
  "完整质量链必须包含 MQTT 接收帧测试",
);
assert.equal(
  scripts["test:mqtt:receive"],
  "node --test apps/gateway/test/mqtt-lab-receive-driver.cases.mjs",
  "MQTT 接收驱动测试入口不正确",
);
assert.ok(
  scripts.ready?.includes("pnpm run test:mqtt:receive &&"),
  "完整质量链必须包含 MQTT 接收驱动测试",
);
assert.equal(
  scripts["test:mqtt:subscription"],
  "node --test apps/gateway/test/mqtt-lab-subscription.cases.mjs",
  "MQTT 订阅传输测试入口不正确",
);
assert.ok(
  scripts.ready?.includes("pnpm run test:mqtt:subscription &&"),
  "完整质量链必须包含 MQTT 订阅传输测试",
);
assert.equal(
  scripts["test:mqtt:evidence"],
  "node --test apps/gateway/test/mqtt-lab-evidence.cases.mjs",
  "MQTT 采集证据测试入口不正确",
);
assert.ok(
  scripts.ready?.includes("pnpm run test:mqtt:evidence &&"),
  "完整质量链必须包含 MQTT 采集证据测试",
);
assert.equal(
  scripts["test:mqtt:logs"],
  "node --test scripts/docker-mqtt-evidence.cases.mjs",
  "MQTT 外部日志证据测试入口不正确",
);
assert.ok(
  scripts.ready?.includes("pnpm run test:mqtt:logs &&"),
  "完整质量链必须包含 MQTT 外部日志证据测试",
);
assert.equal(
  scripts["test:mqtt:acl:probe"],
  "node --test apps/mqtt-simulator/test/acl-probe.cases.mjs",
  "MQTT ACL 探针替身测试入口不正确",
);
assert.ok(
  scripts.ready?.includes("pnpm run test:mqtt:acl:probe &&"),
  "完整质量链必须包含 MQTT ACL 探针替身测试",
);
assert.equal(
  scripts["test:mqtt:docker:config"],
  "node --test scripts/docker-mqtt-lab-config.cases.mjs",
  "MQTT 隔离编排测试入口不正确",
);
assert.ok(
  scripts.ready?.includes("pnpm run test:mqtt:docker:config &&"),
  "完整质量链必须包含 MQTT 隔离编排静态测试",
);
assert.equal(
  scripts["test:mqtt:docker:preflight"],
  "node --test scripts/docker-mqtt-lab-preflight.cases.mjs",
  "MQTT 本机预检替身测试入口不正确",
);
assert.ok(
  scripts.ready?.includes("pnpm run test:mqtt:docker:preflight &&"),
  "完整质量链必须包含 MQTT 本机预检替身测试",
);
assert.equal(
  scripts["test:mqtt:docker:session"],
  "node --test scripts/docker-mqtt-lab-session.cases.mjs",
  "MQTT 实验会话测试入口不正确",
);
assert.ok(
  scripts.ready?.includes("pnpm run test:mqtt:docker:session &&"),
  "完整质量链必须包含 MQTT 实验会话测试",
);
assert.equal(
  scripts["test:mqtt:docker:runtime"],
  "node --test scripts/docker-mqtt-lab-runtime.cases.mjs",
  "MQTT Docker 运行时测试入口不正确",
);
assert.ok(
  scripts.ready?.includes("pnpm run test:mqtt:docker:runtime &&"),
  "完整质量链必须包含 MQTT Docker 运行时测试",
);
assert.equal(
  scripts["test:mqtt:docker:prepare"],
  "node --test scripts/docker-mqtt-lab-prepare.cases.mjs",
  "MQTT Docker 停止态准备测试入口不正确",
);
assert.ok(
  scripts.ready?.includes("pnpm run test:mqtt:docker:prepare &&"),
  "完整质量链必须包含 MQTT Docker 停止态准备测试",
);
assert.equal(
  scripts["test:mqtt:docker:stopped"],
  "node --test scripts/docker-mqtt-lab-stopped.cases.mjs",
  "MQTT Docker 停止态验收测试入口不正确",
);
assert.ok(
  scripts.ready?.includes("pnpm run test:mqtt:docker:stopped &&"),
  "完整质量链必须包含 MQTT Docker 停止态验收替身测试",
);
assert.equal(
  scripts["test:mqtt:docker:ntfs"],
  "node --test scripts/docker-mqtt-lab-ntfs.cases.mjs",
  "MQTT NTFS 占位测试入口不正确",
);
assert.ok(
  scripts.ready?.includes("pnpm run test:mqtt:docker:ntfs &&"),
  "完整质量链必须包含 MQTT NTFS 占位替身测试",
);
assert.equal(
  scripts["docker:mqtt:lab:ntfs"],
  "node scripts/docker-mqtt-lab-ntfs.mjs",
  "MQTT NTFS 实际占位验收入口不正确",
);
assert.ok(!scripts.ready?.includes("docker:mqtt:lab:ntfs"), "真实 NTFS 占位验收必须显式执行");
assert.equal(
  scripts["test:mqtt:docker:secrets"],
  "node --test scripts/docker-mqtt-lab-secrets.cases.mjs",
  "MQTT 随机凭据测试入口不正确",
);
assert.ok(
  scripts.ready?.includes("pnpm run test:mqtt:docker:secrets &&"),
  "完整质量链必须包含 MQTT 随机凭据替身测试",
);
assert.equal(
  scripts["docker:mqtt:lab:secrets"],
  "node scripts/docker-mqtt-lab-secrets.mjs",
  "MQTT Windows 随机凭据实际验收入口不正确",
);
assert.ok(!scripts.ready?.includes("docker:mqtt:lab:secrets"), "真实随机凭据权限验收必须显式执行");
assert.equal(
  scripts["test:mqtt:docker:mount"],
  "node --test scripts/docker-mqtt-lab-mount.cases.mjs",
  "MQTT 容器挂载测试入口不正确",
);
assert.ok(
  scripts.ready?.includes("pnpm run test:mqtt:docker:mount &&"),
  "完整质量链必须包含 MQTT 容器挂载替身测试",
);
assert.equal(
  scripts["docker:mqtt:lab:mount"],
  "node scripts/docker-mqtt-lab-mount.mjs",
  "MQTT Docker 容器挂载实际验收入口不正确",
);
assert.ok(!scripts.ready?.includes("docker:mqtt:lab:mount"), "真实容器挂载验收必须显式执行");
assert.equal(
  scripts["test:mqtt:docker:admission"],
  "node --test scripts/docker-mqtt-lab-admission.cases.mjs",
  "MQTT Broker 准入测试入口不正确",
);
assert.ok(
  scripts.ready?.includes("pnpm run test:mqtt:docker:admission &&"),
  "完整质量链必须包含 MQTT Broker 准入替身测试",
);
assert.equal(
  scripts["docker:mqtt:lab:admission"],
  "node scripts/docker-mqtt-lab-admission.mjs",
  "MQTT Broker 实际准入核查入口不正确",
);
assert.ok(!scripts.ready?.includes("docker:mqtt:lab:admission"), "实际准入核查必须显式执行");
assert.equal(
  scripts["test:mqtt:docker:source"],
  "node --test scripts/docker-mqtt-lab-evidence.cases.mjs",
  "MQTT 镜像取证测试入口不正确",
);
assert.ok(
  scripts.ready?.includes("pnpm run test:mqtt:docker:source &&"),
  "完整质量链必须包含 MQTT 镜像取证替身测试",
);
assert.equal(
  scripts["docker:mqtt:lab:source"],
  "node scripts/docker-mqtt-lab-evidence.mjs",
  "MQTT 镜像实际取证入口不正确",
);
assert.ok(!scripts.ready?.includes("docker:mqtt:lab:source"), "实际镜像取证必须显式执行");
assert.equal(
  scripts["test:mqtt:docker:live"],
  "node --test scripts/docker-mqtt-lab-live.cases.mjs",
  "MQTT 真实会话装配测试入口不正确",
);
assert.ok(
  scripts.ready?.includes("pnpm run test:mqtt:docker:live &&"),
  "完整质量链必须包含 MQTT 真实会话装配替身测试",
);
assert.equal(
  scripts["docker:mqtt:lab:run"],
  "node scripts/docker-mqtt-lab-live.mjs",
  "MQTT 真实会话入口不正确",
);
assert.ok(!scripts.ready?.includes("docker:mqtt:lab:run"), "真实 MQTT 会话必须显式执行");
assert.equal(
  scripts["test:multiprotocol:docker:preflight"],
  "node --test scripts/docker-multiprotocol-lab-preflight.cases.mjs",
  "三协议联合预检测试入口不正确",
);
assert.ok(
  scripts.ready?.includes("pnpm run test:multiprotocol:docker:preflight &&"),
  "完整质量链必须包含三协议联合预检替身测试",
);
assert.equal(
  scripts["docker:multiprotocol:lab:preflight"],
  "node scripts/docker-multiprotocol-lab-preflight.mjs",
  "三协议联合实际只读预检入口不正确",
);
assert.ok(
  !scripts.ready?.includes("docker:multiprotocol:lab:preflight"),
  "实际三协议联合预检必须显式执行",
);
assert.equal(
  scripts["test:multiprotocol:docker:stopped"],
  "node --test scripts/docker-multiprotocol-lab-stopped.cases.mjs scripts/docker-multiprotocol-recovery.cases.mjs",
  "三协议联合停止态测试入口不正确",
);
assert.ok(
  scripts.ready?.includes("pnpm run test:multiprotocol:docker:stopped &&"),
  "完整质量链必须包含三协议联合停止态替身测试",
);
assert.equal(
  scripts["docker:multiprotocol:lab:stopped"],
  "node scripts/docker-multiprotocol-lab-stopped.mjs",
  "三协议联合实际停止态验收入口不正确",
);
assert.ok(
  !scripts.ready?.includes("docker:multiprotocol:lab:stopped"),
  "实际三协议联合停止态验收必须显式执行",
);
assert.equal(
  scripts["docker:multiprotocol:lab:acl"],
  "node scripts/docker-multiprotocol-lab-acl.mjs",
  "三协议联合实际 ACL 验收入口不正确",
);
assert.ok(
  !scripts.ready?.includes("docker:multiprotocol:lab:acl"),
  "实际三协议联合 ACL 验收必须显式执行",
);
assert.equal(
  scripts["test:multiprotocol:docker:evidence"],
  "node --test scripts/docker-multiprotocol-evidence.cases.mjs",
  "三协议联合外部证据测试入口不正确",
);
assert.ok(
  scripts.ready?.includes("pnpm run test:multiprotocol:docker:evidence &&"),
  "完整质量链必须包含三协议联合外部证据测试",
);
assert.equal(
  scripts["docker:multiprotocol:lab:run"],
  "node scripts/docker-multiprotocol-lab-run.mjs",
  "三协议联合实际采集入口不正确",
);
assert.ok(
  !scripts.ready?.includes("docker:multiprotocol:lab:run"),
  "实际三协议联合采集必须显式执行",
);
assert.equal(
  scripts["docker:multiprotocol:lab:fault"],
  "node scripts/docker-multiprotocol-lab-fault.mjs",
  "三协议连接故障实际验收入口不正确",
);
assert.ok(
  !scripts.ready?.includes("docker:multiprotocol:lab:fault"),
  "真实三协议连接故障验收必须独立显式执行",
);
assert.equal(
  scripts["docker:multiprotocol:lab:read-fault"],
  "node scripts/docker-multiprotocol-lab-read-fault.mjs",
  "三协议中途故障实际验收入口不正确",
);
assert.ok(
  !scripts.ready?.includes("docker:multiprotocol:lab:read-fault"),
  "真实三协议中途故障验收必须独立显式执行",
);
assert.equal(
  scripts["docker:multiprotocol:lab:recovery"],
  "node scripts/docker-multiprotocol-lab-recovery.mjs",
  "三协议异常恢复实际验收入口不正确",
);
assert.ok(
  !scripts.ready?.includes("docker:multiprotocol:lab:recovery"),
  "真实三协议异常恢复验收必须独立显式执行",
);
assert.equal(
  scripts["docker:mqtt:lab:stopped"],
  "node scripts/docker-mqtt-lab-stopped.mjs",
  "MQTT Docker 停止态实际验收入口不正确",
);
assert.ok(
  !scripts.ready?.includes("docker:mqtt:lab:stopped"),
  "真实停止态 Docker 验收必须显式执行",
);
assert.equal(
  scripts["docker:mqtt:lab:preflight"],
  "node scripts/docker-mqtt-lab-preflight.mjs",
  "MQTT 本机只读预检入口不正确",
);
assert.ok(
  !scripts.ready?.includes("docker:mqtt:lab:preflight"),
  "本机 Docker 只读预检必须显式执行，不能隐式依赖 Docker",
);
assert.equal(
  scripts["docker:mqtt:image:review"],
  "node scripts/docker-mqtt-image-review.mjs",
  "MQTT 镜像真实审核入口不正确",
);
assert.ok(
  scripts.ready?.includes("pnpm run test:mqtt:image &&"),
  "完整质量链必须包含 MQTT 镜像审核替身测试",
);
assert.ok(
  !scripts.ready?.includes("docker:mqtt:image:review"),
  "真实镜像审核必须显式执行，不能隐式联网或启动实验",
);
assert.ok(
  scripts.ready?.includes("pnpm run test:modbus:fixture &&"),
  "完整质量链必须包含 Modbus 模拟帧测试",
);
assert.ok(
  scripts.ready?.includes("pnpm run test:modbus:protocol &&"),
  "完整质量链必须包含 Modbus 真实协议测试",
);
assert.ok(
  scripts["test:docker"]?.split(" ").includes("scripts/docker-modbus-lab.cases.mjs"),
  "Docker 测试必须包含 Modbus 隔离实验门禁",
);
assert.ok(scripts.ready?.includes("pnpm run test:docker &&"), "完整质量链必须包含 Docker 测试");
assert.equal(scripts["lab:gateway:react"], "vp -C apps/web-react dev --mode gateway-lab");
assert.equal(scripts["lab:gateway:vue"], "vp -C apps/web-vue dev --mode gateway-lab");
assert.equal(
  scripts["test:gateway:browser"],
  "node scripts/test-runtime-sse-browser.mjs --gateway-lab",
);
assert.equal(scripts["test:gateway:plc"], "node --test apps/gateway/test/plc-lab.cases.mjs");
assert.equal(
  scripts["test:gateway:telemetry"],
  "node --test apps/gateway/test/telemetry-lab.cases.mjs",
);
assert.equal(
  scripts["test:gateway:peripheral"],
  "node --test apps/gateway/test/peripheral-lab.cases.mjs",
);
assert.equal(scripts["test:gateway:power"], "node --test apps/gateway/test/power-lab.cases.mjs");
assert.equal(
  scripts["test:gateway:sparkplug"],
  "node --test apps/gateway/test/sparkplug-lab.cases.mjs",
);
assert.equal(
  scripts["test:gateway:expanded"],
  "node --test apps/gateway/test/expanded-lab.cases.mjs",
);
assert.equal(
  scripts["test:gateway:sparkplug:mqtt"],
  "node --test apps/gateway/test/sparkplug-mqtt-lab.cases.mjs",
);
assert.equal(scripts["typecheck:gateway"], "tsc -p apps/gateway/tsconfig.json");
assert.ok(scripts.ready?.includes("pnpm run typecheck:gateway &&"));
assert.equal(
  scripts["test:gateway:http-rest"],
  "node --test apps/gateway/test/http-rest-lab.cases.mjs",
  "HTTP / REST 固定实验专项入口不正确",
);
assert.equal(
  scripts["test:gateway:mc"],
  "node --test apps/gateway/test/mc-lab.cases.mjs",
  "MC / SLMP 固定实验专项入口不正确",
);
assert.equal(
  scripts["test:gateway:fins"],
  "node --test apps/gateway/test/fins-lab.cases.mjs",
  "FINS 固定实验专项入口不正确",
);
assert.ok(scripts.ready?.includes("pnpm run test:gateway &&"));
for (const name of ["build", "typecheck", "start:dev"]) {
  assert.ok(
    json("apps/server/package.json").scripts?.[name]?.includes(
      "pnpm --filter @adui/scada-core run build:node",
    ),
    `服务端 ${name} 必须先构建 Core 的 Node 产物`,
  );
}

const editor = text(".editorconfig");
assert.match(editor, /^root = true$/m);
assert.match(editor, /^indent_size = 2$/m);
assert.match(editor, /^end_of_line = lf$/m);

const rootVite = text("vite.config.ts");
assert.match(rootVite, /@adui\/tooling\/format/);
assert.match(rootVite, /@adui\/tooling\/lint/);
assert.match(rootVite, /@adui\/tooling\/staged/);

for (const path of [
  "apps/web-react/vite.config.ts",
  "apps/web-vue/vite.config.ts",
  "apps/server/vitest.config.ts",
  "apps/server/vitest.config.e2e.ts",
]) {
  const content = text(path);
  assert.doesNotMatch(content, /\b(?:fmt|lint)\s*:/, `${path} 不得覆盖根目录的格式化或 Lint 配置`);
}

assert.ok(
  text("packages/tooling/src/format.ts").includes('".agents/skills/**"'),
  "格式化工具必须忽略第三方 Skill 文档",
);
assert.ok(
  text("packages/tooling/src/lint.ts").includes('".agents/skills/**"'),
  "Lint 工具必须忽略第三方 Skill 文档",
);

// Prisma 8 CLI 的工作目录必须统一为仓库根目录，禁止重复生成第三方 Skills。
assert.equal(scripts["db:prisma8:skills"], "node scripts/prisma8-cli.mjs skills sync");
assert.equal(scripts["db:prisma8:skills:list"], "node scripts/prisma8-cli.mjs skills list");
assert.equal(json("apps/server/package.json").scripts?.["db:prisma8:emit"], "pnpm run db:generate");
assert.match(
  text("apps/server/prisma.config.ts"),
  /skills:\s*\{\s*agents:\s*\["agents"\]\s*,\s*check:\s*true\s*\}/,
  "Prisma 8 Skills 必须仅同步到 .agents 并保留版本检查",
);
assert.match(text("apps/server/prisma.config.ts"), /contract\.prisma/, "仅使用原生 PSL 契约");
const serverManifest = json("apps/server/package.json");
for (const name of ["@prisma/client", "@prisma/adapter-pg", "@prisma/prisma7"]) {
  assert.ok(
    !serverManifest.dependencies?.[name] && !serverManifest.devDependencies?.[name],
    "禁止重新引入旧数据库依赖：" + name,
  );
}
assert.equal(
  serverManifest.scripts?.["db:generate"],
  "node prisma8-fresh-install.mjs --runtime-emit",
);
for (const directory of [
  "apps/server/.agents",
  "apps/server/.claude",
  "apps/server/.cursor",
  "apps/server/.devin",
  ".claude",
  ".cursor",
  ".devin",
]) {
  for (const skill of [
    "prisma-8",
    "prisma-composer-core-concepts",
    "prisma-platform-core-concepts",
  ]) {
    const path = `${directory}/skills/${skill}`;
    assert.ok(!existsSync(resolve(root, path)), `${path} 是旧版重复副本，请先迁出工作区`);
  }
}

// Tailwind 主题与 Vite 插件仅由共享包提供，避免双框架配置漂移。
const tailwindPackage = json("packages/tailwind/package.json");
assert.equal(tailwindPackage.name, "@adui/tailwind");
assert.equal(tailwindPackage.exports?.["./styles.css"], "./src/styles.css");
assert.equal(tailwindPackage.exports?.["./vite"], "./src/vite.ts");
assert.equal(tailwindPackage.exports?.["./studio.css"], "./src/studio.css");
assert.ok(
  text("packages/tailwind/src/studio.css").includes("studio-workspace"),
  "缺少共享工作台布局样式",
);
for (const name of ["react", "vue"]) {
  assert.ok(
    text(`apps/web-${name}/src/studio/StudioPage.${name === "react" ? "tsx" : "vue"}`).includes(
      'import "@adui/tailwind/studio.css";',
    ),
    `web-${name} 必须引用共享 Studio 工作台布局样式`,
  );
}
assert.equal(tailwindPackage.dependencies?.["@tailwindcss/vite"], "catalog:");
assert.equal(tailwindPackage.dependencies?.tailwindcss, "catalog:");

const tailwindCss = text("packages/tailwind/src/styles.css");
assert.match(
  tailwindCss,
  /^@import "tailwindcss\/utilities\.css" layer\(utilities\) source\(none\);$/m,
  "Tailwind utilities 必须先声明 CSS layer，再声明 source(none)",
);
assert.doesNotMatch(tailwindCss, /source\([^)]*\)\s+layer\(/, "禁止颠倒 Tailwind 导入顺序");
assert.doesNotMatch(tailwindCss, /@import "[^"]*preflight/i, "不得叠加 Tailwind Preflight");

for (const framework of ["react", "vue"]) {
  const webRoot = `apps/web-${framework}`;
  const entry = framework === "react" ? "main.tsx" : "main.ts";
  const manifest = json(`${webRoot}/package.json`);
  assert.equal(
    manifest.dependencies?.["@adui/tailwind"],
    "workspace:*",
    `${webRoot} 必须依赖共享 Tailwind 包`,
  );
  assert.equal(
    manifest.devDependencies?.["@tailwindcss/vite"],
    undefined,
    `${webRoot} 不应重复维护 Tailwind 插件`,
  );
  assert.equal(
    manifest.devDependencies?.tailwindcss,
    undefined,
    `${webRoot} 不应重复维护 Tailwind 版本`,
  );
  assert.ok(
    text(`${webRoot}/src/${entry}`).includes('import "@adui/tailwind/styles.css";'),
    `${webRoot} 必须使用共享 Tailwind 样式`,
  );
  assert.ok(
    text(`${webRoot}/vite.config.ts`).includes('from "@adui/tailwind/vite"'),
    `${webRoot} 必须使用共享 Tailwind 插件入口`,
  );
  assert.ok(
    tailwindCss.includes(`@source "../../../${webRoot}/src";`),
    `${webRoot} 的组件路径未纳入 Tailwind 工具类扫描`,
  );
}

// Studio 采用共享工作台布局，双框架各自维护交互逻辑。
const sharedStudio = text("packages/tailwind/src/studio.css");
for (const role of [
  "studio-toolbar",
  "studio-page-menu",
  "studio-pane-heading",
  "studio-layer-tree",
  "studio-canvas-scroll",
  "studio-panel-properties",
  "studio-advanced",
  "studio-statusbar",
]) {
  assert.ok(sharedStudio.includes(`.${role}`), `共享 Studio 缺少布局样式：${role}`);
}
assert.match(
  sharedStudio,
  /grid-template-columns: var\(--studio-left-width\) minmax\(0, 1fr\) var\(--studio-right-width\)/,
  "Studio 必须让画布优先使用剩余空间",
);

for (const [selector, column] of [
  [".studio-panel-layers", 1],
  [".studio-stage", 2],
  [".studio-panel-properties", 3],
]) {
  const opening = sharedStudio.indexOf(`\n${selector} {`);
  assert.ok(opening >= 0, `共享工作台缺少区域：${selector}`);
  const closing = sharedStudio.indexOf("}", opening);
  const rule = sharedStudio.slice(opening + 1, closing);
  assert.match(
    rule,
    new RegExp(`grid-column:\\s*${column};`),
    `Studio 区域 ${selector} 必须固定在第 ${column} 列，避免隐藏面板后自动重排`,
  );
  assert.match(rule, /grid-row:\s*1;/, `${selector} 必须保持在工作区首行`);
}

for (const framework of ["react", "vue"]) {
  const editorPath = `apps/web-${framework}/src/studio/StudioPage.${framework === "react" ? "tsx" : "vue"}`;
  const editorSource = text(editorPath);
  for (const role of [
    "studio-file-menu",
    "studio-page-menu",
    "studio-panel-layers",
    "studio-canvas-scroll",
    "studio-panel-properties",
    "studio-advanced",
    "studio-statusbar",
  ]) {
    assert.ok(editorSource.includes(role), `${editorPath} 缺少布局区域：${role}`);
  }
  assert.ok(
    editorSource.indexOf("studio-geometry") < editorSource.indexOf("studio-advanced"),
    `${editorPath} 几何属性应优先于高级操作显示`,
  );
  assert.ok(
    editorSource.includes("data-left-collapsed") && editorSource.includes("data-right-collapsed"),
    `${editorPath} 缺少左右面板显隐控制`,
  );
}

// 固定侧栏之外的中央编辑区必须铺满，不允许居中小画板造成四周空白。
const viewportCss = text("packages/tailwind/src/studio.css");
for (const selector of [".studio-canvas-scroll", ".studio-canvas-board"]) {
  const opening = viewportCss.indexOf(`${selector} {`);
  const closing = viewportCss.indexOf("}", opening);
  assert.ok(opening >= 0 && closing > opening, `缺少画布容器：${selector}`);
  const body = viewportCss.slice(opening, closing);
  assert.match(body, /width:\s*100%/, `${selector} 必须撑满宽度`);
  assert.match(body, /height:\s*100%/, `${selector} 必须撑满高度`);
  assert.match(body, /overflow:\s*hidden/, `${selector} 不允许出现滚动条`);
  assert.doesNotMatch(body, /aspect-ratio|cqh/, `${selector} 不得限制外框比例`);
}
assert.match(viewportCss, /\.studio-canvas-scroll\s*\{[^}]*padding:\s*0;/, "画布不应留内边距");
assert.match(
  viewportCss,
  /\.studio-canvas-board\s*>\s*\.studio-svg\s*\{[^}]*width:\s*100%;[^}]*height:\s*100%;[^}]*border:\s*0;/,
  "SVG 必须满宽满高且无边框",
);
assert.match(
  viewportCss,
  /--studio-left-width:\s*min\(var\(--studio-left-preferred,\s*256px\),\s*34vw\)/,
  "左侧栏必须支持用户调整并限制视口占比",
);
assert.match(
  viewportCss,
  /--studio-right-width:\s*min\(var\(--studio-right-preferred,\s*320px\),\s*40vw\)/,
  "右侧栏必须支持用户调整并限制视口占比",
);

// 双端旧样式已迁移至共享包，不能继续读取已删除的文件。
for (const framework of ["react", "vue"]) {
  assert.ok(
    !existsSync(resolve(root, `apps/web-${framework}/src/studio/studio.css`)),
    `web-${framework} 不得恢复重复的 Studio 样式文件`,
  );
}
assert.doesNotMatch(
  viewportCss,
  /(?:\.studio-panel,\s*)?\.studio-stage\s*\{[^}]*scrollbar-gutter\s*:/,
  "共享 Studio 不得为中央画布预留滚动条槽位",
);

assert.ok(
  viewportCss.includes(".studio-page-boundary"),
  "共享 Studio 样式必须包含工程页面边界辅助线",
);

for (const framework of ["react", "vue"]) {
  const studioPath = `apps/web-${framework}/src/studio/StudioPage.${framework === "react" ? "tsx" : "vue"}`;
  const studioSource = text(studioPath);
  assert.match(studioSource, /studioViewportRect/, `${studioPath} 必须使用共享工作区视区计算`);
  assert.ok(studioSource.includes("ResizeObserver"), `${studioPath} 必须响应实际画布尺寸变化`);
  assert.ok(
    studioSource.includes("visibleRect.x") && studioSource.includes("visibleRect.width"),
    `${studioPath} 必须让 SVG 网格覆盖全部可见视区`,
  );
  assert.ok(
    studioSource.includes("studio-page-boundary"),
    `${studioPath} 必须标明实际工程页面边界`,
  );
  assert.match(
    studioSource,
    /preserveAspectRatio="xMidYMid meet"/,
    `${studioPath} 不得拉伸原页面图元`,
  );
  assert.doesNotMatch(
    studioSource,
    /width:\s*`\$\{zoom\s*\*\s*100\}%`/,
    `${studioPath} 不得使用 DOM 宽度实现缩放`,
  );
  assert.ok(studioSource.includes("studio-view-menu"), `${studioPath} 缺少合并后的视图设置入口`);
  assert.ok(studioSource.includes("resetCanvasView"), `${studioPath} 缺少适应视图功能`);
  assert.ok(studioSource.includes("beginCanvasPan"), `${studioPath} 缺少画布平移入口`);
}

assert.equal(
  scripts["test:gateway:trust:contract"],
  "node --test scripts/gateway-trust-contract.cases.mjs",
);
assert.equal(scripts["db:prisma8:gateway:emit"], "node scripts/emit-gateway-trust-contract.mjs");
assert.ok(
  scripts.ready?.includes("pnpm run test:gateway:trust:contract &&"),
  "完整质量链必须包含可信采集离线契约专项",
);
assert.ok(!scripts.ready?.includes("db:prisma8:gateway:emit"), "候选原生契约发射必须独立显式执行");
assert.equal(
  scripts["test:gateway:trust:plan"],
  "node --test scripts/gateway-trust-plan-review.cases.mjs scripts/gateway-trust-plan-package.cases.mjs",
);
assert.equal(
  scripts["db:prisma8:gateway:plan:inputs"],
  "node scripts/review-gateway-trust-plan-inputs.mjs",
);
assert.ok(
  scripts.ready?.includes("pnpm run test:gateway:trust:plan &&"),
  "完整质量链必须包含可信采集规划输入回归",
);
assert.ok(
  !scripts.ready?.includes("db:prisma8:gateway:plan:inputs"),
  "实际已审阅生成物复核必须独立显式执行",
);

assert.equal(
  scripts["db:prisma8:gateway:plan:generate"],
  "node scripts/plan-gateway-trust-contract.mjs",
);
assert.ok(
  !scripts.ready?.includes("db:prisma8:gateway:plan:generate"),
  "实际原生迁移包生成必须独立显式执行",
);

assert.equal(
  scripts["test:gateway:trust:host"],
  "node --test scripts/gateway-trust-db-host.cases.mjs scripts/gateway-trust-db-resources.cases.mjs scripts/gateway-trust-db-secrets.cases.mjs scripts/gateway-trust-db-ntfs.cases.mjs scripts/gateway-trust-db-bootstrap.cases.mjs scripts/gateway-trust-db-start.cases.mjs scripts/gateway-trust-db-native-create.cases.mjs scripts/gateway-trust-db-dual-runtime.cases.mjs scripts/gateway-trust-db-native-entry.cases.mjs scripts/gateway-trust-db-native-probe.cases.mjs scripts/gateway-trust-db-native-lifecycle.cases.mjs scripts/gateway-trust-db-lab.cases.mjs scripts/gateway-trust-db-dual-lab.cases.mjs scripts/gateway-trust-db-dual-approval.cases.mjs scripts/gateway-trust-db-dual-retirement.cases.mjs scripts/gateway-trust-db-dual-retirement-runner.cases.mjs scripts/gateway-trust-db-retained-auth-state.cases.mjs scripts/gateway-trust-db-retained-cluster-state.cases.mjs scripts/gateway-trust-db-retained-credential-metadata.cases.mjs scripts/gateway-trust-db-retained-credential-observation.cases.mjs",
);
assert.equal(
  scripts["db:prisma8:gateway:host:preflight"],
  "node scripts/gateway-trust-db-host.mjs",
);
assert.ok(
  scripts.ready?.includes("pnpm run test:gateway:trust:host &&"),
  "完整质量链必须包含可信采集宿主核验回归",
);
assert.ok(
  !scripts.ready?.includes("db:prisma8:gateway:host:preflight"),
  "实际 Docker 宿主核验必须独立显式执行",
);
assert.equal(
  scripts["db:prisma8:gateway:lab:dual:identity"],
  "node scripts/gateway-trust-db-dual-identity-run.mjs",
);
assert.ok(
  !scripts.ready?.includes("db:prisma8:gateway:lab:dual:identity"),
  "真实双容器镜像身份预检必须独立显式执行",
);
assert.equal(
  scripts["db:prisma8:gateway:lab:dual:probe"],
  "node scripts/gateway-trust-db-dual-run.mjs",
);
assert.ok(
  !scripts.ready?.includes("db:prisma8:gateway:lab:dual:probe"),
  "真实双容器探针必须独立显式执行",
);
assert.equal(
  scripts["db:prisma8:gateway:lab:dual:observe"],
  "node scripts/e296-hostconfig-observe.mjs",
);
assert.equal(
  scripts["test:gateway:trust:host:observe"],
  "node --test scripts/e296-hostconfig-observe.cases.mjs",
);
assert.ok(
  !scripts.ready?.includes("db:prisma8:gateway:lab:dual:observe") &&
    !scripts.ready?.includes("test:gateway:trust:host:observe"),
  "E-296 临时取证及独立回归必须在默认质量链之外显式执行",
);
assert.equal(
  scripts["db:prisma8:gateway:lab:dual:stop:plan"],
  "node scripts/gateway-trust-db-dual-retirement-cli.mjs --plan-stop",
);
assert.ok(
  !scripts.ready?.includes("db:prisma8:gateway:lab:dual:stop:plan"),
  "真实双容器独立处置必须在默认质量链之外显式执行",
);
assert.equal(
  scripts["db:prisma8:gateway:lab:dual:stop"],
  "node scripts/gateway-trust-db-dual-retirement-cli.mjs --stop",
);
assert.ok(
  !scripts.ready?.includes("db:prisma8:gateway:lab:dual:stop"),
  "真实双容器独立处置必须在默认质量链之外显式执行",
);
assert.equal(
  scripts["db:prisma8:gateway:lab:dual:retire:plan"],
  "node scripts/gateway-trust-db-dual-retirement-cli.mjs --plan-retirement",
);
assert.ok(
  !scripts.ready?.includes("db:prisma8:gateway:lab:dual:retire:plan"),
  "真实双容器独立处置必须在默认质量链之外显式执行",
);
assert.equal(
  scripts["db:prisma8:gateway:lab:dual:retire"],
  "node scripts/gateway-trust-db-dual-retirement-cli.mjs --retire",
);
assert.ok(
  !scripts.ready?.includes("db:prisma8:gateway:lab:dual:retire"),
  "真实双容器独立处置必须在默认质量链之外显式执行",
);

assert.equal(
  scripts["db:prisma8:gateway:lab:retained:credential:observe"],
  "node scripts/gateway-trust-db-retained-credential-observation-cli.mjs",
);
assert.ok(
  !scripts.ready?.includes("db:prisma8:gateway:lab:retained:credential:observe"),
  "真实凭据元数据观察必须在默认质量链之外独立确认",
);

for (const selector of ["recheck", "hostconfig"]) {
  for (const [operation, mode] of Object.entries({
    "stop:plan": "--plan-stop",
    stop: "--stop",
    "retire:plan": "--plan-retirement",
    retire: "--retire",
  })) {
    const name = "db:prisma8:gateway:lab:dual:failed:" + selector + ":" + operation;
    assert.equal(
      scripts[name],
      "node scripts/gateway-trust-db-dual-retirement-cli.mjs --failed-probe-" +
        selector +
        " " +
        mode,
    );
    assert.ok(
      !scripts.ready?.includes(name),
      "复验失败现场的实际独立处置必须在默认质量链之外显式执行",
    );
  }
}

assert.equal(scripts["db:prisma8:gateway:lab:empty"], "node scripts/gateway-trust-db-lab-run.mjs");
assert.ok(
  !scripts.ready?.includes("db:prisma8:gateway:lab:empty"),
  "可信采集真实空库实验必须独立显式执行",
);
assert.equal(
  scripts["db:prisma8:gateway:lab:diagnose"],
  "node scripts/gateway-trust-db-host.mjs --diagnose-stopped-lab",
);
assert.ok(
  !scripts.ready?.includes("db:prisma8:gateway:lab:diagnose"),
  "可信采集失败现场诊断必须独立显式执行",
);
assert.equal(
  scripts["db:prisma8:gateway:lab:diagnose-retained"],
  "node scripts/gateway-trust-db-host.mjs --diagnose-retained-lab",
);
assert.ok(
  !scripts.ready?.includes("db:prisma8:gateway:lab:diagnose-retained"),
  "可信采集保留现场诊断必须独立显式执行",
);
assert.equal(
  scripts["db:prisma8:gateway:lab:stop:plan"],
  "node scripts/gateway-trust-db-host.mjs --plan-retained-stop",
);
assert.equal(
  scripts["db:prisma8:gateway:lab:stop"],
  "node scripts/gateway-trust-db-host.mjs --stop-retained-lab",
);
assert.ok(
  !scripts.ready?.includes("db:prisma8:gateway:lab:stop"),
  "可信采集保留现场停止计划及实际停止必须独立显式执行",
);
assert.equal(
  scripts["db:prisma8:gateway:lab:retire:plan"],
  "node scripts/gateway-trust-db-host.mjs --plan-retained-retirement",
);
assert.equal(
  scripts["db:prisma8:gateway:lab:retire"],
  "node scripts/gateway-trust-db-host.mjs --retire-retained-lab",
);
assert.ok(
  !scripts.ready?.includes("db:prisma8:gateway:lab:retire"),
  "可信采集已退出现场退役计划及实际删除必须独立显式执行",
);
assert.equal(
  scripts["db:prisma8:gateway:lab:cleanup"],
  "node scripts/gateway-trust-db-host.mjs --cleanup-stopped-lab",
);
assert.ok(
  !scripts.ready?.includes("db:prisma8:gateway:lab:cleanup"),
  "可信采集遗留实验处置必须独立显式执行",
);

assert.equal(
  scripts["test:gateway:trust:boundary"],
  "node --test scripts/gateway-trust-db-boundary.cases.mjs scripts/gateway-trust-db-psql.cases.mjs scripts/gateway-trust-db-retained-connection-boundary.cases.mjs scripts/gateway-trust-db-retained-recovery.cases.mjs scripts/gateway-trust-db-retained-credential-boundary.cases.mjs scripts/gateway-trust-db-retained-process-boundary.cases.mjs scripts/gateway-trust-db-initial.cases.mjs scripts/gateway-trust-db-native-review.cases.mjs scripts/gateway-trust-db-native-tool.cases.mjs scripts/gateway-trust-db-native-build.cases.mjs scripts/gateway-trust-db-native-build-run.cases.mjs scripts/gateway-trust-db-native-archive.cases.mjs scripts/gateway-trust-db-native-capability-image.cases.mjs scripts/gateway-trust-db-native-capability-isolation.cases.mjs scripts/gateway-trust-db-native-capability-stopped.cases.mjs scripts/gateway-trust-db-native-capability-runtime.cases.mjs scripts/gateway-trust-db-native-capability-v2.cases.mjs scripts/gateway-trust-db-native-capability-runtime-v2.cases.mjs scripts/gateway-trust-db-native-capability-failure-v2.cases.mjs scripts/gateway-trust-db-native-capability-build-v3.cases.mjs scripts/gateway-trust-db-native-capability-plan-v3.cases.mjs scripts/gateway-trust-db-native-capability-stopped-v3.cases.mjs scripts/gateway-trust-db-native-capability-runtime-v3.cases.mjs scripts/gateway-trust-db-native-receipt.cases.mjs scripts/gateway-trust-db-native-export.cases.mjs scripts/gateway-trust-db-native-base.cases.mjs scripts/gateway-trust-db-native-filesystem.cases.mjs scripts/gateway-trust-db-native-lock.cases.mjs scripts/gateway-trust-db-native-dependencies.cases.mjs scripts/gateway-trust-db-native-installation-roster.cases.mjs scripts/gateway-trust-db-native-package-archive.cases.mjs scripts/gateway-trust-db-native-package-originals.cases.mjs scripts/gateway-trust-db-native-package-files.cases.mjs scripts/gateway-trust-db-native-package-patch.cases.mjs scripts/gateway-trust-db-native-sbom.cases.mjs scripts/gateway-trust-db-native-image-risk.cases.mjs scripts/gateway-trust-db-native-session.cases.mjs scripts/gateway-trust-db-native-system-acl.cases.mjs scripts/gateway-trust-db-native-scram.cases.mjs scripts/gateway-trust-db-native-auth-transport.cases.mjs",
);
assert.ok(
  scripts.ready?.includes("pnpm run test:gateway:trust:boundary &&"),
  "完整质量链必须包含可信采集只读事务边界回归",
);

assert.equal(
  scripts["db:prisma8:gateway:native-tool:build"],
  "node scripts/gateway-trust-db-native-build-run.mjs",
);
assert.ok(
  !scripts.ready?.includes("db:prisma8:gateway:native-tool:build"),
  "真实原生工具镜像构建必须独立显式执行",
);

assert.equal(
  scripts["db:prisma8:gateway:native-tool:receipt"],
  "node scripts/gateway-trust-db-native-receipt.mjs",
);
assert.ok(
  !scripts.ready?.includes("db:prisma8:gateway:native-tool:receipt"),
  "原生工具真实回执复验必须独立显式执行",
);

assert.equal(
  scripts["db:prisma8:gateway:native-tool:export"],
  "node scripts/gateway-trust-db-native-export.mjs",
);
assert.ok(
  !scripts.ready?.includes("db:prisma8:gateway:native-tool:export"),
  "真实原生工具镜像导出审核必须独立显式执行",
);

assert.equal(
  scripts["db:prisma8:gateway:native-tool:base"],
  "node scripts/gateway-trust-db-native-base.mjs",
);
assert.ok(
  !scripts.ready?.includes("db:prisma8:gateway:native-tool:base"),
  "真实原生工具基础层复验必须独立显式执行",
);

assert.equal(
  scripts["db:prisma8:gateway:native-tool:filesystem"],
  "node scripts/gateway-trust-db-native-filesystem-run.mjs",
);
assert.ok(
  !scripts.ready?.includes("db:prisma8:gateway:native-tool:filesystem"),
  "真实原生工具文件系统复验必须独立显式执行",
);

assert.equal(
  scripts["db:prisma8:gateway:native-tool:payload"],
  "node scripts/gateway-trust-db-native-payload-run.mjs",
);
assert.ok(
  !scripts.ready?.includes("db:prisma8:gateway:native-tool:payload"),
  "真实原生工具载荷复验必须独立显式执行",
);

assert.equal(
  scripts["db:prisma8:gateway:native-tool:lock"],
  "node scripts/gateway-trust-db-native-lock.mjs",
);
assert.ok(
  !scripts.ready?.includes("db:prisma8:gateway:native-tool:lock"),
  "固定原生工具锁原件复验必须独立显式执行",
);

assert.equal(
  scripts["db:prisma8:gateway:native-tool:dependencies"],
  "node scripts/gateway-trust-db-native-dependencies-run.mjs",
);
assert.ok(
  !scripts.ready?.includes("db:prisma8:gateway:native-tool:dependencies"),
  "真实原生工具依赖图复验必须独立显式执行",
);

console.log(`共享配置检查通过：${expected.size} 个 TSConfig 消费端，根目录统一管理格式化与 Lint`);
