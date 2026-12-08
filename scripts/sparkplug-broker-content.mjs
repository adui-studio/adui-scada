import { Buffer } from "node:buffer";
import { closeSync, fstatSync, lstatSync, mkdtempSync, openSync, readSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import {
  SPARKPLUG_BUILD_BASE,
  SparkplugBuildError,
  verifySparkplugBuildImage,
} from "./sparkplug-broker-build-identity.mjs";
import {
  SPARKPLUG_ARCHIVE_LIMIT,
  SparkplugContentError,
  verifySparkplugImageArchive,
} from "./sparkplug-broker-image-content.mjs";

// 维护者 PR #284 实际成功构建的固定内容证据，不接受可变标签或命令行覆盖。
export const SPARKPLUG_CANDIDATE_ID =
  "sha256:43e47ec92787b437e9695763ef86e901bf8ff50816a5c7e541206ceb49d6fa7f";
export const SPARKPLUG_CANDIDATE_INVENTORY = Object.freeze(
  [
    {
      path: "bin/hivemq.jar",
      size: 105557925,
      sha256: "459dddbac7cc60c3ce1cb56b6290b63df2074afa5629882fa1b59d5cab5a8b11",
    },
    {
      path: "conf/config.xsd",
      size: 25258,
      sha256: "b137b7b1eacee41dc06019a9fee849692761aded0b6e30307fb16877e6083b93",
    },
    {
      path: "conf/logback.xml",
      size: 3542,
      sha256: "084b897a7bee65310d33ca26c39de69728d89e7d6959c744a3ee05efa6d867d6",
    },
    {
      path: "sbom/bom.json",
      size: 133931,
      sha256: "5adf6aa9fd579755abfbcbc83d74ac46172d7ec64d8ffd3c54b884000b18658e",
    },
    {
      path: "sbom/bom.xml",
      size: 116733,
      sha256: "89492d37e128aea13048c7275838649aaa4d5c0a7f1b5f62dd8f0152e9676632",
    },
    {
      path: "third-party-licenses/LEGAL",
      size: 145,
      sha256: "8fc7cbd777d12005219b6e15a166dc16cdda49cd73d28b116768210bcdcd42a0",
    },
    {
      path: "third-party-licenses/NOTICE",
      size: 144,
      sha256: "18824227ae9655fbd04e3dc3bc8ccea5c15ba2b48266761f99054a660f52d0ad",
    },
    {
      path: "third-party-licenses/licenses",
      size: 10928,
      sha256: "8ea5b1ad2bd89c92c42a440b2b8830d163efd6eeb3ee56ed95f275b14be37cf6",
    },
    {
      path: "third-party-licenses/licenses.html",
      size: 15206,
      sha256: "db44c3027332964bfc849e080f08533c3147330e612f6a3b476342200bfd8190",
    },
    {
      path: "README.txt",
      size: 760,
      sha256: "5f2fd70ac31ac79148ba2d63e0e33f7df4941a1987100ae0448d0a4652ed1790",
    },
    {
      path: "extensions/hivemq-file-rbac-extension/hivemq-extension.xml",
      size: 315,
      sha256: "2264f5e474d54957712665ec3944b61fe744d68835ae70ef39886f7877a7b25f",
    },
    {
      path: "extensions/hivemq-file-rbac-extension/hivemq-file-rbac-extension-4.6.20.jar",
      size: 10405873,
      sha256: "28cf231cbd114de5ca11640278c1082a9fe27a08c673210d478ed687de59f6b2",
    },
    {
      path: "extensions/hivemq-file-rbac-extension/LICENSE",
      size: 11357,
      sha256: "c71d239df91726fc519c6eb72d318ec65820627232b2f796219e87dcf35d0ab4",
    },
    {
      path: "conf/config.xml",
      size: 1845,
      sha256: "2e8dea785e4872b93b69a1a50fce8bb63d207dc3a9a5a6aac04f65676fb82c11",
    },
    {
      path: "extensions/hivemq-file-rbac-extension/conf/config.xml",
      size: 286,
      sha256: "901db368ab0b3a88ce256914ac956c3f0cfca101551698762e07a14066f1a5ac",
    },
  ].map((item) => Object.freeze(item)),
);

function fail(message) {
  throw new SparkplugContentError(message);
}

function inspect(run, id) {
  const result = run(["image", "inspect", "--format", "{{json .}}", id], false, 30000);
  if (result.error || result.status !== 0) fail("Sparkplug 本地固定镜像读取失败");
  try {
    return JSON.parse(result.stdout);
  } catch {
    fail("Sparkplug 本地固定镜像报告格式无效");
  }
}

function sameFile(left, right) {
  return (
    right.isFile() &&
    right.nlink === 1 &&
    left.dev === right.dev &&
    left.ino === right.ino &&
    left.size === right.size &&
    left.mtimeMs === right.mtimeMs &&
    left.ctimeMs === right.ctimeMs
  );
}

function readArchive(path) {
  const before = lstatSync(path);
  if (
    !before.isFile() ||
    before.nlink !== 1 ||
    before.size <= 0 ||
    before.size > SPARKPLUG_ARCHIVE_LIMIT
  )
    fail("Sparkplug 临时镜像归档长度或类型无效");
  const descriptor = openSync(path, "r");
  const failures = [];
  let bytes;
  try {
    if (!sameFile(before, fstatSync(descriptor))) fail("Sparkplug 临时镜像归档身份变化");
    bytes = Buffer.alloc(before.size);
    let offset = 0;
    while (offset < bytes.length) {
      const count = readSync(descriptor, bytes, offset, bytes.length - offset, offset);
      if (count === 0) fail("Sparkplug 临时镜像归档读取不完整");
      offset += count;
    }
    if (!sameFile(before, fstatSync(descriptor)) || !sameFile(before, lstatSync(path)))
      fail("Sparkplug 临时镜像归档身份变化");
  } catch (error) {
    failures.push(
      error instanceof SparkplugContentError
        ? error
        : new SparkplugContentError("Sparkplug 临时镜像归档读取失败"),
    );
  }
  try {
    closeSync(descriptor);
  } catch {
    failures.push(new SparkplugContentError("Sparkplug 临时镜像归档描述符关闭失败"));
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) fail("Sparkplug 临时镜像归档读取与关闭均失败");
  return bytes;
}

/** 内部可注入纯测试夹具；真实入口只使用已登记的固定候选身份与载荷。 */
export function reviewSparkplugCandidate(run, imageId, inventory) {
  const base = inspect(run, SPARKPLUG_BUILD_BASE);
  const image = inspect(run, imageId);
  if (image?.Id !== imageId) fail("Sparkplug 本地候选不是已验收镜像");
  const identity = verifySparkplugBuildImage(base, image, {
    "containerimage.digest": imageId,
    "containerimage.descriptor": image.Descriptor,
  });
  if (identity.imageIdKind !== "TARGET_DESCRIPTOR" || identity.addedLayers !== 2)
    fail("Sparkplug 本地候选存储模式或层数漂移");
  const temporary = mkdtempSync(join(tmpdir(), "adui-sparkplug-content-"));
  const failures = [];
  let evidence;
  try {
    const path = join(temporary, "candidate.tar");
    // 不传 --platform：保留 containerd 原始目标索引及其摘要，不创建任何容器。
    const result = run(["image", "save", "--output", path, imageId], false, 300000);
    if (result.error || result.status !== 0) fail("Sparkplug 固定镜像只读导出失败");
    const bytes = readArchive(path);
    evidence = {
      ...verifySparkplugImageArchive(bytes, base, image, inventory),
      archiveBytes: bytes.length,
    };
  } catch (error) {
    failures.push(
      error instanceof SparkplugContentError || error instanceof SparkplugBuildError
        ? error
        : new SparkplugContentError("Sparkplug 镜像内容取证失败，外部异常已脱敏"),
    );
  }
  try {
    rmSync(temporary, { recursive: true, force: true });
  } catch {
    failures.push(new SparkplugContentError("Sparkplug 临时镜像归档回收失败"));
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) fail("Sparkplug 镜像内容取证与回收均失败");
  return {
    status: "SPARKPLUG_BROKER_IMAGE_CONTENT_VERIFIED",
    ...evidence,
    archiveReclaimed: true,
    configSchemaVerified: false,
    licenseReviewComplete: false,
    containersCreated: false,
  };
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    if (process.argv.length !== 3 || process.argv[2] !== "--confirm-review-sparkplug-image-content")
      fail("Sparkplug 镜像内容核验需要唯一固定确认参数");
    const { createLocalDockerRunner } = await import("./docker-opcua-lab.mjs");
    const { run } = createLocalDockerRunner();
    const report = reviewSparkplugCandidate(
      run,
      SPARKPLUG_CANDIDATE_ID,
      SPARKPLUG_CANDIDATE_INVENTORY,
    );
    process.stdout.write(JSON.stringify(report) + "\n");
  } catch (error) {
    const message =
      error instanceof SparkplugContentError || error instanceof SparkplugBuildError
        ? error.message
        : "Sparkplug 镜像内容核验未完成，外部异常已脱敏";
    process.stderr.write(message + "\n");
    process.exitCode = 1;
  }
}
