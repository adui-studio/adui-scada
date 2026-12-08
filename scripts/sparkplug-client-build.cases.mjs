import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import process from "node:process";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  archiveSparkplugClientSource,
  buildSparkplugClientImages,
  verifySparkplugClientImage,
} from "./sparkplug-client-build.mjs";

const COMMIT = "a".repeat(40);
const digest = (character) => "sha256:" + character.repeat(64);

function fixture(role = "edge", traditional = false) {
  const target = digest(role === "edge" ? "b" : "c");
  const configDigest = digest(role === "edge" ? "d" : "e");
  const descriptor = {
    digest: target,
    mediaType: "application/vnd.oci.image.manifest.v1+json",
    size: 512,
  };
  const iid = traditional ? configDigest : target;
  const metadata = {
    "containerimage.digest": target,
    "containerimage.descriptor": descriptor,
    ...(traditional ? { "containerimage.config.digest": configDigest } : {}),
  };
  const image = {
    Id: iid,
    Os: "linux",
    Architecture: "amd64",
    Descriptor: traditional ? undefined : { ...descriptor },
    RootFS: { Type: "layers", Layers: [digest("f")] },
    Config: {
      User: "1000:1000",
      WorkingDir: "/workspace",
      Entrypoint: ["docker-entrypoint.sh"],
      Cmd: [
        "node",
        role === "edge"
          ? "apps/mqtt-simulator/src/sparkplug-client-main.mjs"
          : "apps/gateway/src/sparkplug-client-main.mjs",
      ],
      Labels: {
        "org.adui.scada.scope": "sparkplug-nonproduction-lab",
        "org.adui.scada.sparkplug.role": role,
        "org.opencontainers.image.revision": COMMIT,
      },
      Env: [
        "PATH=/usr/local/bin:/usr/bin:/bin",
        "NODE_VERSION=24.18.0",
        "YARN_VERSION=1.22.22",
        "NODE_ENV=production",
        "HOME=/tmp/mqtt-home",
        "XDG_CONFIG_HOME=/tmp/mqtt-config",
        "XDG_DATA_HOME=/tmp/mqtt-data",
        "XDG_CACHE_HOME=/tmp/mqtt-cache",
        "TMPDIR=/tmp",
      ],
      Volumes: null,
      ExposedPorts: null,
    },
  };
  return { role, iid, metadata, image };
}

function verify(f) {
  return verifySparkplugClientImage(f.role, COMMIT, f.iid, f.metadata, f.image);
}

void test("客户端镜像支持传统配置摘要与目标描述符身份且不伪造缺省配置摘要", () => {
  const traditional = verify(fixture("edge", true));
  assert.equal(traditional.imageIdKind, "CONFIG_DIGEST");
  assert.equal(traditional.imageConfigDigest, digest("d"));
  const modern = fixture("gateway");
  modern.metadata["containerimage.descriptor"].mediaType =
    "application/vnd.oci.image.index.v1+json";
  if (modern.image.Descriptor)
    modern.image.Descriptor.mediaType = "application/vnd.oci.image.index.v1+json";
  assert.equal(verify(modern).imageIdKind, "TARGET_DESCRIPTOR");
  assert.equal(verify(modern).imageConfigDigest, null);
});

void test("客户端镜像拒绝缺失、非法或冲突的同次构建摘要与本地身份", () => {
  const old = fixture("edge", true);
  delete old.metadata["containerimage.config.digest"];
  assert.throws(() => verify(old), /构建摘要不匹配/u);
  for (const value of [null, undefined, "secret"]) {
    const f = fixture();
    f.metadata["containerimage.config.digest"] = value;
    assert.throws(() => verify(f), /构建元数据无效/u);
  }
  const f = fixture();
  f.metadata["containerimage.config.digest"] = digest("a");
  f.metadata["containerimage.descriptor"].annotations = { "config.digest": digest("d") };
  assert.throws(() => verify(f), /摘要注解不一致/u);
  const malformed = fixture();
  malformed.metadata["containerimage.descriptor"].annotations = [];
  assert.throws(() => verify(malformed), /摘要注解结构无效/u);
  const other = fixture();
  other.image.Id = digest("a");
  assert.throws(() => verify(other), /本地镜像标识或平台不匹配/u);
  const size = fixture();
  if (size.image.Descriptor) size.image.Descriptor.size += 1;
  assert.throws(() => verify(size), /构建摘要不匹配/u);
});

void test("客户端镜像拒绝角色交换、旧提交、平台和默认运行配置漂移", () => {
  const f = fixture();
  assert.throws(
    () => verifySparkplugClientImage("gateway", COMMIT, f.iid, f.metadata, f.image),
    /固定标签不匹配/u,
  );
  assert.throws(
    () => verifySparkplugClientImage("edge", "c".repeat(40), f.iid, f.metadata, f.image),
    /固定标签不匹配/u,
  );
  for (const change of [
    (image) => {
      image.Architecture = "arm64";
    },
    (image) => {
      image.RootFS.Layers = [];
    },
    (image) => {
      image.Config.User = "0:0";
    },
    (image) => {
      image.Config.Cmd.push("--confirm-sparkplug-client-candidate");
    },
    (image) => {
      image.Config.Entrypoint = ["/bin/sh"];
    },
    (image) => {
      image.Config.Volumes = { "/data": {} };
    },
    (image) => {
      image.Config.ExposedPorts = { "1883/tcp": {} };
    },
    (image) => {
      image.Config.Env.push("SECRET=不得输出");
    },
    (image) => {
      image.Config.Env.push("NODE_ENV=production");
    },
  ]) {
    const changed = fixture();
    change(changed.image);
    assert.throws(() => verify(changed), /Sparkplug 客户端镜像构建失败/u);
  }
});

function buildFixture(failSecond = false) {
  const calls = [];
  let directory = "";
  const snapshot = (temporary, context) => {
    directory = temporary;
    mkdirSync(join(context, "deploy/docker"), { recursive: true });
    writeFileSync(join(context, "deploy/docker/Dockerfile.mqtt-lab"), "固定夹具");
    writeFileSync(join(context, "pnpm-lock.yaml"), "固定锁文件夹具");
    return COMMIT;
  };
  const run = (args) => {
    calls.push(args);
    if (args[0] === "build") {
      const role = args[args.indexOf("--target") + 1] === "sparkplug-edge" ? "edge" : "gateway";
      if (failSecond && role === "gateway") return { status: 1, stdout: "秘密不得输出" };
      const f = fixture(role);
      writeFileSync(args[args.indexOf("--metadata-file") + 1], JSON.stringify(f.metadata));
      writeFileSync(args[args.indexOf("--iidfile") + 1], f.iid + "\n");
      return { status: 0, stdout: "" };
    }
    assert.equal(args[0], "image");
    assert.equal(args[1], "inspect");
    const f = fixture(args.at(-1) === digest("b") ? "edge" : "gateway");
    return { status: 0, stdout: JSON.stringify(f.image) };
  };
  return { run, snapshot, calls, reclaimed: () => Boolean(directory) && !existsSync(directory) };
}

void test("客户端镜像只构建两个固定目标并按同次摘要检查，回收源码且不启动容器", () => {
  const f = buildFixture();
  const result = buildSparkplugClientImages(f.run, f.snapshot);
  assert.equal(result.status, "SPARKPLUG_CLIENT_CANDIDATES_BUILT");
  assert.equal(result.sourceCommit, COMMIT);
  assert.deepEqual(
    result.images.map((image) => image.role),
    ["edge", "gateway"],
  );
  assert.deepEqual(
    f.calls.map((args) => args[0]),
    ["build", "image", "build", "image"],
  );
  const builds = f.calls.filter((args) => args[0] === "build");
  assert.deepEqual(
    builds.map((args) => args[args.indexOf("--target") + 1]),
    ["sparkplug-edge", "sparkplug-gateway"],
  );
  for (const args of builds) {
    assert.equal(args[args.indexOf("--platform") + 1], "linux/amd64");
    assert.equal(args[args.indexOf("--builder") + 1], "default");
    assert.ok(args.includes("--load") && args.includes("--pull=false"));
    assert.ok(!args.includes("--push") && !args.includes("--tag") && !args.includes("--secret"));
  }
  assert.equal(result.startupAdmitted, false);
  assert.equal(result.protocolInteropVerified, false);
  assert.ok(f.reclaimed());
});

void test("客户端第二镜像失败时不输出成功报告、不删除镜像并回收临时目录", () => {
  const f = buildFixture(true);
  assert.throws(() => buildSparkplugClientImages(f.run, f.snapshot), /gateway 固定目标构建/u);
  assert.deepEqual(
    f.calls.map((args) => args[0]),
    ["build", "image", "build"],
  );
  assert.ok(f.reclaimed());
});

void test("客户端源码归档取自提交而非工作区，排除未跟踪秘密及修改", () => {
  const temporary = mkdtempSync(join(tmpdir(), "adui-sparkplug-source-test-"));
  try {
    const root = join(temporary, "repo");
    const context = join(temporary, "context");
    mkdirSync(root);
    mkdirSync(context);
    const git = (args) => {
      const result = spawnSync("git", args, {
        cwd: root,
        shell: false,
        encoding: "utf8",
        windowsHide: true,
      });
      assert.equal(result.status, 0, "临时 Git 仓库命令必须通过");
      return result.stdout.trim();
    };
    git(["init", "--template="]);
    writeFileSync(join(root, "tracked.txt"), "已提交");
    git(["add", "tracked.txt"]);
    git([
      "-c",
      "user.name=测试",
      "-c",
      "user.email=test@example.invalid",
      "-c",
      "commit.gpgsign=false",
      "commit",
      "-m",
      "测试归档",
    ]);
    const commit = git(["rev-parse", "HEAD"]);
    writeFileSync(join(root, "tracked.txt"), "未提交修改");
    writeFileSync(join(root, "private.env"), "未跟踪秘密");
    assert.equal(archiveSparkplugClientSource(root, temporary, context), commit);
    assert.equal(readFileSync(join(context, "tracked.txt"), "utf8"), "已提交");
    assert.ok(!existsSync(join(context, "private.env")) && !existsSync(join(context, ".git")));
  } finally {
    rmSync(temporary, { recursive: true, force: true });
  }
});

void test("客户端真实命令缺少唯一确认时拒绝且不读取 Docker", () => {
  const entry = fileURLToPath(new URL("./sparkplug-client-build.mjs", import.meta.url));
  for (const args of [[], ["--confirm-build-sparkplug-clients", "extra"]]) {
    const result = spawnSync(process.execPath, [entry, ...args], {
      encoding: "utf8",
      timeout: 10000,
      windowsHide: true,
    });
    assert.equal(result.status, 1);
    assert.equal(result.stdout, "");
    assert.match(result.stderr, /唯一固定确认参数/u);
  }
});
