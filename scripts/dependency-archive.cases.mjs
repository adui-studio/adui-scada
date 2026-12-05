import { strict as assert } from "node:assert";
import { execFile } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve, sep } from "node:path";
import { it } from "node:test";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";

const root = resolve(import.meta.dirname, "..");
const run = promisify(execFile);
const fixtureBytes = Buffer.from("ADui SCADA archive fixture\n");
const moduleName = "scada_archive_probe";
const archiveName = "probe.tar.gz";

// 沿真实依赖解析路径读取包元数据，不依赖 pnpm 虚拟目录的内部命名。
function dependency(parent, name) {
  const requireFrom = createRequire(parent);
  for (const directory of requireFrom.resolve.paths(name) ?? []) {
    const candidate = join(directory, name, "package.json");
    if (!existsSync(candidate)) continue;
    const filename = realpathSync(candidate);
    const manifest = JSON.parse(readFileSync(filename, "utf8"));
    assert.equal(manifest.name, name, "依赖包名称必须匹配");
    return { filename, manifest };
  }
  throw new Error(`无法解析归档专项依赖：${name}`);
}

function resolveTool() {
  const prisma = dependency(join(root, "apps", "server", "package.json"), "prisma");
  const compute = dependency(prisma.filename, "@prisma/compute-sdk");
  const nft = dependency(compute.filename, "@vercel/nft");
  const nodePreGyp = dependency(nft.filename, "@mapbox/node-pre-gyp");
  const tar = dependency(nodePreGyp.filename, "tar");
  assert.equal(nodePreGyp.manifest.version, "2.0.3", "补丁必须匹配固定上游版本");
  assert.equal(tar.manifest.version, "8.1.2", "归档工具必须使用已选定安全版本");
  return join(dirname(nodePreGyp.filename), "bin", "node-pre-gyp");
}

function makeFixture() {
  // 路径包含空格，同时覆盖 Windows 文件 URL 及百分号解码。
  const directory = realpathSync(mkdtempSync(join(tmpdir(), "scada archive-")));
  const stage = join(directory, "build", "stage");
  const native = join(directory, "native");
  const binary = join(native, moduleName + ".node");
  mkdirSync(native, { recursive: true });
  writeFileSync(binary, fixtureBytes);
  writeFileSync(
    join(directory, "package.json"),
    JSON.stringify({
      name: "scada-archive-probe",
      version: "1.0.0",
      main: "index.js",
      binary: {
        module_name: moduleName,
        module_path: "native",
        host: pathToFileURL(stage + sep).href,
        package_name: archiveName,
      },
    }),
  );
  return { directory, native, binary, archive: join(stage, archiveName) };
}

function runCommand(tool, directory, command, extraEnv = {}) {
  // 子进程只继承基础环境；不继承代理、数据库、凭据或构建回退配置。
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([key]) =>
      /^(PATH|SYSTEMROOT|WINDIR|TEMP|TMP|TMPDIR|HOME|USERPROFILE|LOCALAPPDATA|APPDATA)$/i.test(key),
    ),
  );
  return run(process.execPath, [tool, command], {
    cwd: directory,
    env: { ...env, ...extraEnv },
    timeout: 10000,
    windowsHide: true,
    maxBuffer: 1024 * 1024,
  });
}

void it("固定归档工具完成本地打包及重新安装并拒绝无效归档", { timeout: 45000 }, async () => {
  const tool = resolveTool();
  const fixture = makeFixture();
  try {
    await runCommand(tool, fixture.directory, "package");
    assert.ok(readFileSync(fixture.archive).length > 0, "归档必须实际写入");
    rmSync(fixture.native, { recursive: true, force: true });
    await runCommand(tool, fixture.directory, "install");
    assert.deepEqual(readFileSync(fixture.binary), fixtureBytes);

    rmSync(fixture.native, { recursive: true, force: true });
    writeFileSync(fixture.archive, "not an archive");
    await assert.rejects(runCommand(tool, fixture.directory, "install"), { code: 1 });
    assert.equal(existsSync(fixture.binary), false);
  } finally {
    rmSync(fixture.directory, { recursive: true, force: true });
  }
});

void it("回环下载等待实际解包完成并拒绝无效响应", { timeout: 45000 }, async () => {
  const tool = resolveTool();
  const fixture = makeFixture();
  let body = Buffer.alloc(0);
  let requests = 0;
  const server = createServer((request, response) => {
    if (request.method !== "GET" || request.url !== "/" + archiveName) {
      response.writeHead(404);
      response.end();
      return;
    }
    requests++;
    response.writeHead(200, {
      "Content-Type": "application/octet-stream",
      "Content-Length": String(body.length),
    });
    response.end(body);
  });
  try {
    await runCommand(tool, fixture.directory, "package");
    body = readFileSync(fixture.archive);
    rmSync(fixture.native, { recursive: true, force: true });
    await new Promise((resolveListen, rejectListen) => {
      server.once("error", rejectListen);
      server.listen(0, "127.0.0.1", () => resolveListen(undefined));
    });
    const address = server.address();
    assert.ok(address && typeof address !== "string", "回环监听必须成功");
    const env = {
      npm_config_scada_archive_probe_binary_host_mirror: `http://127.0.0.1:${address.port}/`,
    };
    await runCommand(tool, fixture.directory, "install", env);
    assert.equal(requests, 1);
    assert.deepEqual(readFileSync(fixture.binary), fixtureBytes);

    rmSync(fixture.native, { recursive: true, force: true });
    body = Buffer.from("not an archive");
    await assert.rejects(runCommand(tool, fixture.directory, "install", env), { code: 1 });
    assert.equal(requests, 2);
    assert.equal(existsSync(fixture.binary), false);
  } finally {
    try {
      if (server.listening) {
        server.closeAllConnections();
        await new Promise((resolveClose, rejectClose) => {
          server.close((error) => {
            if (error) rejectClose(error);
            else resolveClose(undefined);
          });
        });
      }
    } finally {
      rmSync(fixture.directory, { recursive: true, force: true });
    }
  }
});
