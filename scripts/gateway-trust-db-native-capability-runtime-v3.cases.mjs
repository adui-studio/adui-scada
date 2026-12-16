import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import {
  lstatSync,
  linkSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import {
  acceptedV3Binding,
  v3SuccessFrame,
  capabilityStoppedReceiptV3,
  verifyAcceptedV3StoppedFiles,
  requireV3RuntimeConfirmation,
  runCapabilityV3,
  assembleV3RuntimePorts,
} from "./gateway-trust-db-native-capability-runtime-v3.mjs";
import {
  createV3RuntimeEvidence,
  verifyV3RuntimeEvidence,
} from "./gateway-trust-db-native-capability-runtime-evidence-v3.mjs";
import {
  planCapabilityV3,
  recheckCapabilityV3,
  recheckCapabilityRuntimeV3,
} from "./gateway-trust-db-native-capability-plan-v3.mjs";
import { reviewStoppedV3 } from "./gateway-trust-db-native-capability-stopped.mjs";

const id = "a".repeat(64);
const image = acceptedV3Binding.imageId;
const oldImage = "sha256:aa590d3524bd337ad3bb527ea14df6c34ed565cf320c6929507ccf9d67b39a57";
const name = "adui-scada-gateway-trust-native-capability-selftest";
const tmpfs = "rw,nosuid,nodev,noexec,size=1m,mode=1777";
const zero = "0001-01-01T00:00:00Z";
const confirmation = "--confirm-run-gateway-trust-native-capability-selftest-v3";
const start = "2026-12-15T00:00:01.000000001Z";
const finish = "2026-12-15T00:00:01.001000001Z";
const denied = [
  "runtimeIsolationVerified",
  "executionAuthorized",
  "fixedImageVerified",
  "sourceAuthenticated",
  "imageSecurityVerified",
  "actualCredentialAccessed",
  "databaseAccessed",
  "databaseAuthenticated",
  "databaseBackendsReclaimed",
  "startupAdmitted",
  "productionAdmitted",
];
/** @param {string | Buffer} raw 原始文本或字节 */
function sha(raw) {
  return "sha256:" + createHash("sha256").update(raw).digest("hex");
}
/** @param {typeof acceptedV3Binding} binding 固定或合成身份 */
function pair(binding) {
  return {
    intent: Buffer.from(
      JSON.stringify({ imageId: binding.imageId, planSha256: binding.planSha256 }) + "\n",
    ),
    receipt: Buffer.from(JSON.stringify(capabilityStoppedReceiptV3(binding)) + "\n"),
  };
}
/** @param {typeof acceptedV3Binding} binding 固定或合成身份 */
function intent(binding) {
  return { ...binding, stoppedReceiptSha256: sha(JSON.stringify(binding)) };
}
/** @param {string} [stdout] 合成命令输出 */
function ok(stdout = "") {
  return { status: 0, stdout, stderr: "" };
}

/** @param {1 | 2 | 3} generation 合成代次，非实际容器观察。 */
function snapshot(generation = 3) {
  const suffix = generation === 1 ? "" : "-v" + generation;
  const imageId = generation === 3 ? image : oldImage;
  return {
    Id: id,
    Name: "/" + name + suffix,
    Image: imageId,
    Path: "/capability-selftest",
    Args: ["--self-test"],
    RestartCount: 0,
    State: {
      Status: "created",
      Running: false,
      Paused: false,
      Restarting: false,
      OOMKilled: false,
      Dead: false,
      Pid: 0,
      ExitCode: 0,
      Error: "",
      StartedAt: zero,
      FinishedAt: zero,
    },
    ImageManifestDescriptor: {
      digest: imageId,
      size: 668,
      mediaType: "application/vnd.oci.image.manifest.v1+json",
      platform: { os: "linux", architecture: "amd64" },
    },
    Config: {
      User: "999:999",
      Image: imageId,
      Entrypoint: ["/capability-selftest"],
      Cmd: ["--self-test"],
      Labels: {
        "org.adui.scada.scope":
          generation === 3
            ? "gateway-trust-native-capability-v3"
            : "gateway-trust-native-capability",
        "org.adui.scada.source.sha256":
          generation === 3
            ? "12aac96f07c82a3dbeb9fd903f221c92521670c7d89dba9129b0627e80eb613b"
            : "03891c38578423412323a0dbdda9ba07eb60fef696f17c332471509557fd1eda",
        "org.adui.scada.lab": "gateway-trust-native-capability-selftest" + suffix,
      },
      OpenStdin: false,
      StdinOnce: false,
      AttachStdin: false,
      Tty: false,
      Volumes: null,
      ExposedPorts: null,
      OnBuild: null,
      Shell: null,
      WorkingDir: "",
      Healthcheck: { Test: ["NONE"] },
      Env: ["PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"],
    },
    HostConfig: {
      ReadonlyRootfs: true,
      Privileged: false,
      AutoRemove: false,
      NetworkMode: "none",
      PidMode: "",
      IpcMode: "none",
      CgroupnsMode: "private",
      UTSMode: "",
      UsernsMode: "",
      Init: false,
      Runtime: "runc",
      CapAdd: null,
      CapDrop: ["ALL"],
      SecurityOpt: ["no-new-privileges=true"],
      MaskedPaths: ["/proc/kcore"],
      ReadonlyPaths: ["/proc/sys"],
      PidsLimit: 16,
      Memory: 67108864,
      MemorySwap: 67108864,
      NanoCpus: 500000000,
      OomKillDisable: false,
      RestartPolicy: { Name: "no", MaximumRetryCount: 0 },
      LogConfig: {
        Type: "local",
        Config: {
          "max-size": "1m",
          "max-file": "1",
          ...(generation === 1 ? {} : { compress: "false" }),
        },
      },
      Tmpfs: { "/tmp": tmpfs },
      Binds: null,
      Mounts: null,
      VolumesFrom: null,
      Devices: [],
      DeviceRequests: null,
      DeviceCgroupRules: null,
      GroupAdd: null,
      Links: null,
      ExtraHosts: null,
      Sysctls: null,
      PublishAllPorts: false,
      PortBindings: {},
    },
    Mounts: [],
    NetworkSettings: { Ports: {}, Networks: {} },
  };
}

/** @typedef {Parameters<typeof runCapabilityV3>[0]} RuntimePorts 合成运行端口。 */
/** @typedef {ReturnType<RuntimePorts["run"]>} DockerResult 合成命令结果。 */
/** @typedef {ReturnType<typeof snapshot>} Snapshot 合成容器观察。 */
function fixture() {
  const before = snapshot();
  const after = structuredClone(before);
  after.State.Status = "exited";
  after.State.StartedAt = start;
  after.State.FinishedAt = finish;
  const raw = JSON.stringify(before) + "\n";
  const proof = { synthetic: true };
  const binding = {
    imageId: image,
    planSha256: sha(JSON.stringify(proof)),
    containerId: id,
    inspectSha256: sha(raw),
  };
  /** @type {string[][]} 全部命令名册。 */
  const calls = [];
  /** @type {string[]} 编排阶段名册。 */
  const events = [];
  /** @type {Record<string, unknown>[]} 附着观察名册。 */
  const observations = [];
  /** @type {Record<string, unknown>[]} 成功回执名册。 */
  const receipts = [];
  let started = false;
  let inspectCount = 0;
  let hostCount = 0;
  /** @type {{attach: DockerResult, after: Snapshot, beforeLog: string, afterLog: string, driftHost: number, driftInspect: number, compatibleAfter: boolean, throwAttach: boolean}} 可独立修改的故障夹具。 */
  const state = {
    attach: ok(v3SuccessFrame),
    after,
    beforeLog: "",
    afterLog: v3SuccessFrame,
    driftHost: 0,
    driftInspect: 0,
    compatibleAfter: true,
    throwAttach: false,
  };
  /** @type {RuntimePorts} 固定合成编排端口。 */
  const ports = {
    readStopped: () => pair(binding),
    recheck: () => {
      events.push("复验");
      return ++hostCount === state.driftHost ? { synthetic: false } : proof;
    },
    reviewStopped: reviewStoppedV3,
    reserve: () => {
      events.push("登记");
    },
    observe: (value) => {
      events.push("观察");
      observations.push(value);
    },
    retain: (value) => {
      events.push("回执");
      receipts.push(value);
    },
    run: (args, show, timeout) => {
      calls.push(args);
      assert.equal(show, false);
      if (args[0] === "version") {
        assert.equal(timeout, 30000);
        return ok(
          JSON.stringify({
            Version: "29.10.1",
            ApiVersion: "1.57",
            GitCommit: !started || state.compatibleAfter ? "54cd494" : "other",
            Os: "linux",
            Arch: "amd64",
          }),
        );
      }
      if (args[0] === "info") {
        assert.equal(timeout, 30000);
        return ok(JSON.stringify({ cgroupVersion: "2", oomKillDisableSupported: false }));
      }
      if (args[1] === "start") {
        assert.equal(timeout, 10000);
        assert.deepEqual(args, ["container", "start", "--attach", id]);
        assert.equal(started, false);
        started = true;
        events.push("启动");
        if (state.throwAttach) throw new Error("合成外部异常");
        return state.attach;
      }
      assert.equal(timeout, 30000);
      if (args[1] === "inspect") {
        events.push("观察容器");
        const output = started ? JSON.stringify(state.after) + "\n" : raw;
        return ok(++inspectCount === state.driftInspect ? output + "\n" : output);
      }
      assert.deepEqual(args, ["container", "logs", id]);
      events.push("日志");
      return ok(started ? state.afterLog : state.beforeLog);
    },
  };
  return { binding, ports, calls, events, observations, receipts, state };
}

/** @param {ReturnType<typeof fixture>} f 当前合成夹具 */
function execute(f) {
  return runCapabilityV3(f.ports, f.binding);
}
/** @param {ReturnType<typeof fixture>} f 当前合成夹具 */
function starts(f) {
  return f.calls.filter((args) => args[1] === "start").length;
}

void test("V3 实际停止态原件、四元绑定和原生协议精确摘要", () => {
  const actual = pair(acceptedV3Binding);
  verifyAcceptedV3StoppedFiles(actual.intent, actual.receipt);
  assert.equal(
    sha(actual.intent),
    "sha256:eceae6b28d0144f2e56bda5b1a17207ae31a55199a4ccb5d72af8377e9e4e255",
  );
  assert.equal(
    sha(actual.receipt),
    "sha256:6f84b162e4f189be73d7070a4573626cdd504bab63fce705512136785e21fb00",
  );
  assert.equal(
    sha(JSON.stringify(acceptedV3Binding)),
    "sha256:5697f64209fb807f028ac2249712cc457c8aeaaf77a27e2a6202dfa4c613121b",
  );
  assert.equal(Buffer.byteLength(v3SuccessFrame), 387);
  assert.equal(
    sha(v3SuccessFrame),
    "sha256:46aed227de13d93f2d909423a197d22b7c6edf8e19761523c43b9d51f869b117",
  );
  for (const raw of [
    Buffer.concat([actual.receipt, Buffer.from("\n")]),
    Buffer.from(actual.receipt.toString().replace("\n", "\r\n")),
    Buffer.from(
      JSON.stringify({ extra: false, ...capabilityStoppedReceiptV3(acceptedV3Binding) }) + "\n",
    ),
  ])
    assert.throws(() => verifyAcceptedV3StoppedFiles(actual.intent, raw), /原件或固定协议漂移/u);
  assert.throws(
    () => verifyAcceptedV3StoppedFiles(Buffer.from("{}\n"), actual.receipt),
    /原件或固定协议漂移/u,
  );
});

void test("V3 固定确认及真实非法 CLI 不触发 Docker 端口加载", () => {
  requireV3RuntimeConfirmation([confirmation]);
  const file = fileURLToPath(
    new URL("./gateway-trust-db-native-capability-runtime-v3.mjs", import.meta.url),
  );
  for (const args of [[], ["--run"], [confirmation, id]]) {
    assert.throws(() => requireV3RuntimeConfirmation(args), /唯一固定 V3 自检运行确认/u);
    const result = spawnSync(process.execPath, [file, ...args], {
      encoding: "utf8",
      timeout: 5000,
    });
    assert.equal(result.status, 1);
    assert.equal(result.stdout, "");
    assert.match(result.stderr, /唯一固定 V3 自检运行确认/u);
  }
});

void test("V3 合成成功仅单次附着且执行真实静态审核、独立日志和双退出观察", () => {
  const f = fixture();
  const result = execute(f);
  assert.equal(starts(f), 1);
  assert.equal(result.status, "GATEWAY_TRUST_NATIVE_CAPABILITY_RUNTIME_V3_REVIEWED");
  assert.equal(result.syntheticKernelCapabilitiesVerified, true);
  assert.equal(result.durationMs, 1);
  assert.equal(result.attachObservationSha256, sha(JSON.stringify(f.observations[0]) + "\n"));
  assert.deepEqual(f.receipts, [result]);
  assert.deepEqual(f.events, [
    "复验",
    "观察容器",
    "日志",
    "登记",
    "复验",
    "观察容器",
    "启动",
    "观察",
    "观察容器",
    "日志",
    "复验",
    "观察容器",
    "回执",
  ]);
  assert.ok(denied.every((key) => Object.getOwnPropertyDescriptor(result, key)?.value === false));
});

void test("V3 启动前完整计划、停止态原件、日志和末次观察漂移均零启动", () => {
  for (const fault of [1, 2]) {
    const f = fixture();
    f.state.driftHost = fault;
    assert.throws(() => execute(f), /固定完整计划绑定漂移/u);
    assert.equal(starts(f), 0);
  }
  const f = fixture();
  f.state.driftInspect = 2;
  assert.throws(() => execute(f), /停止态观察漂移/u);
  assert.equal(starts(f), 0);
  const g = fixture();
  g.state.beforeLog = "合成额外日志";
  assert.throws(() => execute(g), /运行前日志非空/u);
  assert.equal(starts(g), 0);
  const h = fixture();
  h.ports.readStopped = () => ({ intent: Buffer.from("{}"), receipt: Buffer.from("{}") });
  assert.throws(() => execute(h), /原件字节漂移/u);
  assert.equal(starts(h), 0);
});

void test("V3 附着原生失败码、外部抛错及错误协议均只留证且不重试", () => {
  for (const code of [2, 4, 5, 6, 31, 32, 33, 34, 35, 36, 125]) {
    const f = fixture();
    f.state.attach = { status: code, stdout: "", stderr: "合成外部诊断" };
    assert.throws(() => execute(f), /附着自检失败或超时/u);
    assert.equal(starts(f), 1);
    assert.equal(f.observations.length, 1);
    assert.equal(f.observations[0]?.cliExitCode, code === 125 ? null : code);
    assert.equal(f.receipts.length, 0);
    assert.ok(!JSON.stringify(f.observations).includes("合成外部诊断"));
  }
  for (const output of [v3SuccessFrame + "\n", v3SuccessFrame.replace("_V3", "_V2"), ""]) {
    const f = fixture();
    f.state.attach = ok(output);
    assert.throws(() => execute(f), /附着自检失败或超时/u);
    assert.equal(starts(f), 1);
    assert.equal(f.observations.length, 1);
  }
  const f = fixture();
  f.state.throwAttach = true;
  assert.throws(() => execute(f), /附着自检失败或超时/u);
  assert.equal(f.observations[0]?.cliError, true);
  assert.equal(f.observations[0]?.cliExitCode, null);
  assert.equal(starts(f), 1);
  const timed = fixture();
  timed.state.attach = { status: null, stdout: "", stderr: "", error: new Error("合成超时") };
  assert.throws(() => execute(timed), /附着自检失败或超时/u);
  assert.equal(timed.observations[0]?.cliError, true);
  assert.equal(timed.receipts.length, 0);
});

void test("V3 退出态纳秒顺序、真实日期、退出码和静态配置严格拒绝", () => {
  /** @type {Array<(value: Snapshot) => void>} 单项退出漂移。 */
  const faults = [
    (value) => {
      value.State.OOMKilled = true;
    },
    (value) => {
      value.State.ExitCode = 1;
    },
    (value) => {
      value.State.FinishedAt = "2026-12-15T00:00:01.000000000Z";
    },
    (value) => {
      value.State.FinishedAt = "2026-12-15T00:00:11.000000002Z";
    },
    (value) => {
      value.State.FinishedAt = "2026-02-30T00:00:01Z";
    },
    (value) => {
      value.State.FinishedAt = "2026-12-15T00:00:01.0000000010Z";
    },
    (value) => {
      value.HostConfig.Privileged = true;
    },
    (value) => {
      value.Config.WorkingDir = "/";
    },
  ];
  for (const mutate of faults) {
    const f = fixture();
    mutate(f.state.after);
    assert.throws(() => execute(f), /可信采集原生能力 V3 运行核验失败/u);
    assert.equal(starts(f), 1);
    assert.equal(f.observations.length, 1);
    assert.equal(f.receipts.length, 0);
  }
});

void test("V3 仅在固定引擎前后均匹配时接受 OOM 合法空值转换", () => {
  const f = fixture();
  Reflect.set(f.state.after.HostConfig, "OomKillDisable", null);
  assert.equal(execute(f).exitVerified, true);
  const g = fixture();
  Reflect.set(g.state.after.HostConfig, "OomKillDisable", null);
  g.state.compatibleAfter = false;
  assert.throws(() => execute(g), /退出宿主配置漂移/u);
  assert.equal(g.receipts.length, 0);
});

void test("V3 独立退出日志、末次宿主和末次退出原文漂移拒绝回执", () => {
  const f = fixture();
  f.state.afterLog += "\n";
  assert.throws(() => execute(f), /独立日志与附着协议不一致/u);
  const g = fixture();
  g.state.driftHost = 3;
  assert.throws(() => execute(g), /固定完整计划绑定漂移/u);
  const h = fixture();
  h.state.driftInspect = 4;
  assert.throws(() => execute(h), /退出态观察期间漂移/u);
  for (const value of [f, g, h]) {
    assert.equal(starts(value), 1);
    assert.equal(value.receipts.length, 0);
  }
});

/** @param {import("node:test").TestContext} t 固定临时目录。 */
function temporary(t) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "adui-capability-runtime-v3-")));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const parent = join(root, ".artifacts");
  const stopped = join(parent, "gateway-trust-native-capability-stopped-review-v3");
  const runtime = join(parent, "gateway-trust-native-capability-runtime-review-v3");
  mkdirSync(stopped, { recursive: true });
  const actual = pair(acceptedV3Binding);
  writeFileSync(join(stopped, "create-intent.json"), actual.intent);
  writeFileSync(join(stopped, "stopped-receipt.json"), actual.receipt);
  /** @type {Parameters<typeof createV3RuntimeEvidence>[1]} 真实临时文件端口。 */
  const ports = {
    fixedDirectory: (path) => {
      assert.ok(lstatSync(path)?.isDirectory());
      assert.equal(realpathSync(path), path);
      return path;
    },
    readBounded: (path, limit) => {
      const s = lstatSync(path);
      assert.ok(s && s.isFile() && s.nlink === 1 && s.size <= limit);
      return readFileSync(path);
    },
  };
  return { root, stopped, runtime, ports };
}

function actualObservation() {
  return {
    ...intent(acceptedV3Binding),
    cliExitCode: 0,
    cliError: false,
    elapsedMs: 1,
    protocolMatched: true,
    stdoutBytes: 387,
    stdoutSha256: sha(v3SuccessFrame),
    stderrBytes: 0,
    stderrSha256: sha(""),
  };
}

void test("V3 实际证据目录独占登记、精确名册和回执复读", (t) => {
  const f = temporary(t);
  const evidence = createV3RuntimeEvidence(f.root, f.ports);
  verifyV3RuntimeEvidence(f.root, evidence);
  evidence.reserve(intent(acceptedV3Binding));
  assert.deepEqual(readdirSync(f.runtime), ["run-intent.json"]);
  assert.throws(() => evidence.reserve(intent(acceptedV3Binding)), /已消费/u);
  assert.throws(() => createV3RuntimeEvidence(f.root, f.ports), /目录已存在/u);
  const observed = actualObservation();
  assert.throws(() => evidence.observe({ ...observed, extra: true }), /观察身份或阶段/u);
  evidence.observe(observed);
  const report = execute(fixture());
  const bound = {
    ...report,
    ...intent(acceptedV3Binding),
    elapsedMs: 1,
    attachObservationSha256: sha(JSON.stringify(observed) + "\n"),
  };
  assert.throws(() => evidence.retain({ ...bound, productionAdmitted: true }), /成功或准入边界/u);
  evidence.retain(bound);
  assert.deepEqual(
    readdirSync(f.runtime).sort((a, b) => a.localeCompare(b)),
    ["attach-observation.json", "run-intent.json", "runtime-receipt.json"],
  );
  assert.equal(
    readFileSync(join(f.runtime, "runtime-receipt.json"), "utf8"),
    JSON.stringify(bound) + "\n",
  );
  assert.throws(() => evidence.retain(bound), /回执身份或阶段/u);
});

void test("V3 证据硬链接、额外文件和原件替换拒绝", (t) => {
  const f = temporary(t);
  const evidence = createV3RuntimeEvidence(f.root, f.ports);
  const source = join(f.stopped, "stopped-receipt.json");
  const link = join(f.root, "extra.json");
  linkSync(source, link);
  assert.throws(() => evidence.verify(), /证据身份或硬链接/u);
  rmSync(link);
  // 另以实际文件替换独立验证原件漂移，不依赖文件系统时间分辨率。
  rmSync(source);
  writeFileSync(source, "{}\n");
  assert.throws(() => evidence.verify(), /证据文件身份漂移/u);
  const g = temporary(t);
  const other = createV3RuntimeEvidence(g.root, g.ports);
  other.reserve(intent(acceptedV3Binding));
  const extra = join(g.runtime, "extra.json");
  writeFileSync(extra, "{}");
  assert.throws(() => other.verify(), /目录名册漂移/u);
});

void test("V3 计划运行复验仅接受已登记证据且原创建入口仍拒绝运行目录", (t) => {
  const f = temporary(t);
  const evidence = createV3RuntimeEvidence(f.root, f.ports);
  /** @type {string[][]} 固定只读命令名册。 */
  const calls = [];
  /** @type {Parameters<typeof recheckCapabilityRuntimeV3>[1]} 只读替身，无真实六文件归档。 */
  const observer = {
    ...f.ports,
    run: (args) => {
      calls.push(args);
      return ok(args[0] === "container" ? acceptedV3Binding.containerId + "\n" : "");
    },
    reviewMaterials: () => {
      throw new Error("不应审核合成原件");
    },
    reviewArchive: () => {
      throw new Error("不应审核合成归档");
    },
    verifyHistory: () => {
      throw new Error("不应复验合成历史");
    },
    contract: () => {
      throw new Error("不应签发合成计划");
    },
  };
  for (const forged of [() => {}, { verify: evidence.verify }, null]) {
    assert.throws(() => recheckCapabilityRuntimeV3(f.root, observer, forged), /计划前专用边界/u);
  }
  assert.throws(
    () => recheckCapabilityRuntimeV3(join(f.root, "other"), observer, evidence),
    /计划前专用边界/u,
  );
  assert.equal(calls.length, 0);
  assert.throws(() => recheckCapabilityRuntimeV3(f.root, observer, evidence), /V3 原件读取/u);
  assert.equal(calls.length, 4);
  evidence.reserve(intent(acceptedV3Binding));
  assert.throws(() => recheckCapabilityRuntimeV3(f.root, observer, evidence), /V3 原件读取/u);
  assert.equal(calls.length, 8);
  evidence.observe(actualObservation());
  assert.throws(() => recheckCapabilityRuntimeV3(f.root, observer, evidence), /V3 原件读取/u);
  assert.equal(calls.length, 12);
  assert.throws(() => planCapabilityV3(f.root, observer), /后续证据目录已存在/u);
  assert.throws(
    () => recheckCapabilityV3(f.root, observer, acceptedV3Binding.containerId, () => {}),
    /后续证据目录已存在/u,
  );
  assert.equal(calls.length, 12);
  assert.ok(calls.every((args) => args[1] === "ls"));
});

void test("V3 实际装配在固定证据和末次停止态核验前拒绝一切启动和任意命令", (t) => {
  const f = temporary(t);
  let calls = 0;
  const runtime = assembleV3RuntimePorts(f.root, {
    ...f.ports,
    reviewStopped: reviewStoppedV3,
    recheck: () => ({}),
    run: () => {
      calls++;
      return ok();
    },
  });
  const command = ["container", "start", "--attach", acceptedV3Binding.containerId];
  assert.throws(() => runtime.run(command, false, 10000), /唯一固定附着启动边界/u);
  for (const args of [
    ["container", "create"],
    ["container", "start", "--attach", id],
    ["container", "rm", acceptedV3Binding.containerId],
    ["container", "exec", acceptedV3Binding.containerId],
  ]) {
    assert.throws(() => runtime.run(args, false, 30000), /固定只读命令边界/u);
  }
  assert.throws(() => runtime.run(command, true, 10000), /固定命令输出边界/u);
  runtime.reserve(intent(acceptedV3Binding));
  assert.throws(() => runtime.recheck(), /固定完整计划绑定漂移/u);
  assert.throws(() => runtime.run(command, false, 10000), /唯一固定附着启动边界/u);
  assert.equal(calls, 0);
});
