import assert from "node:assert/strict";
import test from "node:test";
import { gatewayTrustBootstrap as bootstrap } from "./gateway-trust-db-bootstrap.mjs";
import {
  createGatewayTrustRetainedAuthRegistry,
  gatewayTrustRetainedAuthTarget as target,
} from "./gateway-trust-db-retained-auth-state.mjs";
import { createGatewayTrustRetainedCredentialBoundaryCandidate } from "./gateway-trust-db-retained-credential-boundary.mjs";

/** @typedef {Parameters<typeof createGatewayTrustRetainedCredentialBoundaryCandidate>[1]} ReadFixture 合成阶段读取函数。 */
/** @typedef {Parameters<ReadFixture>[0]} Phase 固定候选阶段。 */
/** @typedef {Parameters<ReadFixture>[1]} Request 原私有请求。 */
const fingerprint = "a".repeat(64);
const otherFingerprint = "b".repeat(64);
const ownerSize =
  Buffer.byteLength("127.0.0.1:5432:" + bootstrap.database + ":" + bootstrap.owner + ":") + 44;
const failure = /原子描述符候选失败/u;

function token() {
  return Object.freeze({});
}

/** @param {Request} request 原始请求。 */
function frames(request) {
  const parent = {
    handle: token(),
    mountId: "10",
    device: "0:25",
    inode: "12",
    mode: 0o040755,
    uid: 0,
    gid: 0,
  };
  const directory = {
    handle: token(),
    mountId: "57",
    device: "0:26",
    inode: "1",
    mode: 0o040700,
    uid: 999,
    gid: 999,
  };
  const source = {
    ...directory,
    handle: token(),
    inode: "3",
    mode: 0o100600,
    links: 1,
    size: ownerSize,
    modifiedNs: "1797240001000000000",
    changedNs: "1797240001000000001",
  };
  const sealed = {
    handle: token(),
    device: "0:1",
    inode: "12345",
    mode: 0o100600,
    uid: 999,
    gid: 999,
    size: ownerSize,
    seals: 15,
  };
  const reopened = { ...sealed, handle: token() };
  return {
    open: {
      request,
      phase: "open",
      uid: 999,
      gid: 999,
      supplementaryGroupCount: 0,
      directoryResolve: 12,
      fileResolve: 13,
      mount: {
        id: "57",
        device: "0:26",
        filesystem: "tmpfs",
        capacity: 65536,
        options: "rw,nosuid,nodev,noexec,relatime",
        root: "/",
      },
      parent,
      directory,
      source,
    },
    seal: {
      request,
      phase: "seal",
      parent: { ...parent },
      directory: { ...directory },
      source: { ...source },
      sealed,
    },
    reopen: {
      request,
      phase: "reopen",
      sealed: { ...sealed },
      reopened,
      origin: "inherited-descriptor",
      access: "read-only",
    },
    release: {
      request,
      phase: "release",
      closed: true,
      remaining: 0,
      released: [parent.handle, directory.handle, source.handle, sealed.handle, reopened.handle],
    },
  };
}

/** @typedef {(phase: Phase, evidence: ReturnType<typeof frames>, advance: (ms: number) => void) => unknown} Alter 单次合成证据变更。 */
/** @param {Alter} alter 合成证据变更器。 @param {(count: number) => string} readHost 宿主替身。 */
function fixture(alter = (phase, evidence) => evidence[phase], readHost = () => fingerprint) {
  const host = createGatewayTrustRetainedAuthRegistry();
  const run = () => {
    throw new Error("禁止执行真实宿主命令");
  };
  let hostReads = 0;
  let clock = 0;
  const record = host.register(run, () => readHost(++hostReads));
  /** @type {Phase[]} 固定调用阶段。 */
  const calls = [];
  /** @type {ReturnType<typeof frames> | undefined} 绑定首次请求的合成句柄。 */
  let evidence;
  /** @type {ReadFixture} 本地合成阶段端口。 */
  const read = (phase, request, budget) => {
    assert.equal(hostReads, 4);
    assert.equal(Object.isFrozen(request), true);
    assert.deepEqual(request, {
      creationId: target.creationId,
      databaseId: target.databaseId,
      hostFingerprint: fingerprint,
      role: bootstrap.owner,
      syntheticOnly: true,
    });
    assert.ok(Number.isSafeInteger(budget) && budget > 0 && budget <= 5000);
    evidence ??= frames(request);
    assert.equal(request, evidence.open.request);
    calls.push(phase);
    return alter(phase, evidence, (ms) => {
      clock += ms;
    });
  };
  const candidate = createGatewayTrustRetainedCredentialBoundaryCandidate(
    (port, original) => host.beginCluster(port, original),
    read,
    () => clock,
  );
  return { candidate, host, run, record, calls, hostReads: () => hostReads };
}

/** @param {Alter} alter 合成负向条件。 @param {readonly Phase[]} expected 固定失败前后阶段。 @param {RegExp | {message: string}} error 固定脱敏诊断。 */
function rejected(alter, expected, error = failure) {
  const f = fixture(alter);
  assert.throws(() => f.candidate.verify(f.run, f.record), error);
  assert.deepEqual(f.calls, expected);
  assert.equal(f.hostReads(), 6);
  assert.throws(() => f.candidate.verify(f.run, f.record), /已使用/u);
  assert.deepEqual(f.calls, expected);
}

void test("原宿主范围内四阶段合成句柄匹配仅返回冻结诊断", () => {
  const f = fixture();
  const result = f.candidate.verify(f.run, f.record);
  assert.equal(ownerSize, 117);
  assert.equal(Object.isFrozen(result), true);
  assert.deepEqual(f.calls, ["open", "seal", "reopen", "release"]);
  assert.equal(f.hostReads(), 6);
  assert.deepEqual(result, {
    status: "GATEWAY_TRUST_RETAINED_CREDENTIAL_BOUNDARY_CANDIDATE_CHECKED",
    creationId: target.creationId,
    databaseId: target.databaseId,
    hostFingerprint: fingerprint,
    registrationConsumed: true,
    descriptorEvidenceCandidateMatched: true,
    sealedCopyEvidenceCandidateMatched: true,
    releaseEvidenceCandidateMatched: true,
    diagnosticOnly: true,
    actualCredentialMetadataVerified: false,
    credentialContentsRead: false,
    credentialContentVerified: false,
    credentialAccessAdmitted: false,
    atomicOpenVerified: false,
    clusterIdentityVerified: false,
    databaseAccessed: false,
    databaseAuthenticated: false,
    databaseWritten: false,
    databaseBackendsReclaimed: false,
    reusableSession: false,
    startupAdmitted: false,
    databaseAdmissionPassed: false,
    planAdmitted: false,
    databaseWriteAdmitted: false,
    productionAdmitted: false,
  });
  assert.throws(() => f.candidate.verify(f.run, f.record), /已使用/u);
  assert.throws(() => f.host.consume(f.run, f.record), /已消费/u);
  const serialized = JSON.stringify(result);
  for (const text of ["12345", "1797240001", "0:26", "117", bootstrap.secretDirectory, "handle"])
    assert.ok(!serialized.includes(text));
});

void test("复制宿主记录不建立合成阶段且候选不可重复尝试", () => {
  const f = fixture();
  assert.throws(() => f.candidate.verify(f.run, { ...f.record }), /宿主消费失败/u);
  assert.deepEqual(f.calls, []);
  assert.equal(f.hostReads(), 2);
  assert.throws(() => f.candidate.verify(f.run, f.record), /已使用/u);
});

void test("错误宿主端口与独立登记实例不能复用原记录", () => {
  const f = fixture();
  const other = fixture();
  assert.throws(() => f.candidate.verify(other.run, f.record), /宿主消费失败/u);
  assert.deepEqual(f.calls, []);
  assert.throws(() => other.candidate.verify(other.run, f.record), /宿主消费失败/u);
  assert.deepEqual(other.calls, []);
});

void test("同一宿主重入立即拒绝且原阶段继续只执行一次", () => {
  /** @type {() => void} 重入验证回调。 */
  let reenter = () => {
    throw new Error("模拟入口尚未绑定");
  };
  const f = fixture((phase, e) => {
    if (phase === "open") assert.throws(reenter, /已使用/u);
    return e[phase];
  });
  reenter = () => {
    f.candidate.verify(f.run, f.record);
  };
  const result = f.candidate.verify(f.run, f.record);
  assert.equal(result.releaseEvidenceCandidateMatched, true);
  assert.deepEqual(f.calls, ["open", "seal", "reopen", "release"]);
  assert.equal(f.hostReads(), 6);
});

void test("复制阶段请求或错代次投影拒绝并尝试一次释放", () => {
  rejected(
    (phase, e) => (phase === "open" ? { ...e.open, request: { ...e.open.request } } : e[phase]),
    ["open", "release"],
  );
  rejected(
    (phase, e) => (phase === "open" ? { ...e.open, phase: "seal" } : e[phase]),
    ["open", "release"],
  );
});

void test("打开阶段拒绝错误数值身份和解析标志", () => {
  for (const patch of [
    { uid: 0 },
    { gid: 0 },
    { supplementaryGroupCount: 1 },
    { directoryResolve: 13 },
    { fileResolve: 12 },
  ])
    rejected(
      (phase, e) => (phase === "open" ? { ...e.open, ...patch } : e[phase]),
      ["open", "release"],
    );
});

void test("挂载类型容量标志根目录及跨设备绑定严格匹配", () => {
  for (const patch of [
    { filesystem: "overlay" },
    { capacity: 131072 },
    { root: "/other" },
    { options: "rw,nosuid,nodev" },
    { options: "rw,nosuid,nodev,noexec,rw" },
    { options: "rw,nosuid,nodev,noexec,unknown" },
    { id: "10" },
    { device: "0:25" },
    { device: "4294967296:26" },
  ])
    rejected(
      (phase, e) =>
        phase === "open" ? { ...e.open, mount: { ...e.open.mount, ...patch } } : e[phase],
      ["open", "release"],
    );
});

void test("父目录及受控目录拒绝错误模式权限和身份", () => {
  for (const patch of [
    { mode: 0o040777 },
    { uid: 999 },
    { mode: 0o120777 },
    { mode: 0o040755 + 2 ** 32 },
  ])
    rejected(
      (phase, e) =>
        phase === "open" ? { ...e.open, parent: { ...e.open.parent, ...patch } } : e[phase],
      ["open", "release"],
    );
  for (const patch of [{ mode: 0o040755 }, { gid: 0 }, { mountId: "10" }, { device: "0:25" }])
    rejected(
      (phase, e) =>
        phase === "open" ? { ...e.open, directory: { ...e.open.directory, ...patch } } : e[phase],
      ["open", "release"],
    );
});

void test("源文件拒绝符号链接非普通文件额外硬链接长度或 inode 异常", () => {
  for (const patch of [
    { mode: 0o120600 },
    { mode: 0o010600 },
    { mode: 0o100644 },
    { links: 2 },
    { size: 116 },
    { size: 118 },
    { uid: 0 },
    { inode: "1" },
    { inode: "18446744073709551616" },
    { changedNs: "-1" },
  ])
    rejected(
      (phase, e) =>
        phase === "open" ? { ...e.open, source: { ...e.open.source, ...patch } } : e[phase],
      ["open", "release"],
    );
});

void test("合成投影拒绝额外字段隐藏字段访问器及代理且不触发读取", () => {
  let reads = 0;
  rejected(
    (phase, e) => (phase === "open" ? { ...e.open, raw: "模拟敏感内容" } : e[phase]),
    ["open", "release"],
  );
  rejected(
    (phase, e) =>
      phase === "open"
        ? Object.defineProperty({ ...e.open }, "uid", {
            get() {
              reads++;
              return 999;
            },
          })
        : e[phase],
    ["open", "release"],
  );
  rejected(
    (phase, e) =>
      phase === "open"
        ? Object.defineProperty({ ...e.open }, "uid", { enumerable: false })
        : e[phase],
    ["open", "release"],
  );
  rejected(
    (phase, e) =>
      phase === "open"
        ? new Proxy(e.open, {
            ownKeys() {
              reads++;
              throw new Error("模拟读取");
            },
          })
        : e[phase],
    ["open", "release"],
  );
  assert.equal(reads, 0);
});

void test("目录和源文件句柄不能被复制或交换且元数据漂移拒绝", () => {
  for (const patch of [
    { handle: token() },
    { inode: "4" },
    { modifiedNs: "1797240001000000002" },
    { changedNs: "1797240001000000003" },
  ])
    rejected(
      (phase, e) =>
        phase === "seal" ? { ...e.seal, source: { ...e.seal.source, ...patch } } : e[phase],
      ["open", "seal", "release"],
    );
  rejected(
    (phase, e) =>
      phase === "seal"
        ? { ...e.seal, directory: { ...e.seal.directory, handle: token() } }
        : e[phase],
    ["open", "seal", "release"],
  );
});

void test("封印副本拒绝错误掩码权限长度及源对象替代", () => {
  for (const patch of [
    { seals: 7 },
    { seals: 31 },
    { mode: 0o100644 },
    { uid: 0 },
    { size: 116 },
    { device: "0:26" },
  ])
    rejected(
      (phase, e) =>
        phase === "seal" ? { ...e.seal, sealed: { ...e.seal.sealed, ...patch } } : e[phase],
      ["open", "seal", "release"],
    );
  rejected(
    (phase, e) =>
      phase === "seal"
        ? { ...e.seal, sealed: { ...e.seal.sealed, handle: e.open.source.handle } }
        : e[phase],
    ["open", "seal", "release"],
  );
});

void test("重新打开必须为同一封印对象的新句柄且禁止路径回退", () => {
  for (const patch of [{ inode: "12346" }, { seals: 7 }, { size: 118 }, { device: "0:2" }])
    rejected(
      (phase, e) =>
        phase === "reopen"
          ? { ...e.reopen, reopened: { ...e.reopen.reopened, ...patch } }
          : e[phase],
      ["open", "seal", "reopen", "release"],
    );
  for (const patch of [{ origin: "path" }, { access: "read-write" }])
    rejected(
      (phase, e) => (phase === "reopen" ? { ...e.reopen, ...patch } : e[phase]),
      ["open", "seal", "reopen", "release"],
    );
  rejected(
    (phase, e) =>
      phase === "reopen"
        ? { ...e.reopen, reopened: { ...e.reopen.reopened, handle: e.seal.sealed.handle } }
        : e[phase],
    ["open", "seal", "reopen", "release"],
  );
});

void test("全部描述符释放必须精确确认且不得接纳复制句柄", () => {
  for (const patch of [{ closed: false }, { remaining: 1 }, { released: [] }])
    rejected(
      (phase, e) => (phase === "release" ? { ...e.release, ...patch } : e[phase]),
      ["open", "seal", "reopen", "release"],
      /释放未确认/u,
    );
  rejected(
    (phase, e) =>
      phase === "release"
        ? { ...e.release, released: e.release.released.map(() => token()) }
        : e[phase],
    ["open", "seal", "reopen", "release"],
    /释放未确认/u,
  );
});

void test("释放名册拒绝附加字段稀疏数组及访问器", () => {
  let reads = 0;
  rejected(
    (phase, e) => {
      if (phase !== "release") return e[phase];
      const released = Object.assign([...e.release.released], { extra: "模拟附加字段" });
      return { ...e.release, released };
    },
    ["open", "seal", "reopen", "release"],
    /释放未确认/u,
  );
  rejected(
    (phase, e) => {
      if (phase !== "release") return e[phase];
      const released = [...e.release.released];
      Reflect.deleteProperty(released, "0");
      return { ...e.release, released };
    },
    ["open", "seal", "reopen", "release"],
    /释放未确认/u,
  );
  rejected(
    (phase, e) => {
      if (phase !== "release") return e[phase];
      const released = Object.defineProperty([...e.release.released], "0", {
        get() {
          reads++;
          return e.release.released[0];
        },
      });
      return { ...e.release, released };
    },
    ["open", "seal", "reopen", "release"],
    /释放未确认/u,
  );
  assert.equal(reads, 0);
});

void test("异常投影和释放故障只返回固定阶段且不会泄露原始异常", () => {
  rejected(
    (phase, e) => {
      if (phase === "seal" || phase === "release") throw new Error("模拟敏感内容及路径");
      return e[phase];
    },
    ["open", "seal", "release"],
    { message: "可信采集原子描述符候选失败：原描述符及封印副本；释放未确认；保留现场，禁止重试" },
  );
});

void test("迟到投影不进入后续阶段但保留独立清理预算", () => {
  rejected(
    (phase, e, advance) => {
      if (phase === "open") advance(5000);
      return e[phase];
    },
    ["open", "release"],
  );
  rejected(
    (phase, e, advance) => {
      if (phase === "reopen") advance(60001);
      return e[phase];
    },
    ["open", "seal", "reopen"],
    /释放未确认/u,
  );
});

void test("末次宿主漂移拒绝已匹配的全部描述符证据", () => {
  const f = fixture(undefined, (count) => (count < 5 ? fingerprint : otherFingerprint));
  assert.throws(() => f.candidate.verify(f.run, f.record), /末次宿主复核失败/u);
  assert.deepEqual(f.calls, ["open", "seal", "reopen", "release"]);
  assert.equal(f.hostReads(), 6);
  assert.throws(() => f.candidate.verify(f.run, f.record), /已使用/u);
});

void test("封印阶段失败仍须释放打开阶段三个原句柄且拒绝复制重复和缺失名册", () => {
  /** @type {((e: ReturnType<typeof frames>) => unknown[])[]} 释放名册异常生成器。 */
  const invalid = [
    () => [],
    (e) => e.release.released.map(() => token()),
    (e) => e.release.released.slice(1),
    (e) => [...e.release.released.slice(0, 3), e.open.parent.handle],
  ];
  for (const build of invalid) {
    rejected(
      (phase, e) => {
        if (phase === "seal") return { ...e.seal, phase: "open" };
        if (phase === "release") return { ...e.release, released: build(e) };
        return e[phase];
      },
      ["open", "seal", "release"],
      /释放未确认/u,
    );
  }
});

void test("重新打开失败仍须释放封印副本及前三个原句柄", () => {
  /** @type {((e: ReturnType<typeof frames>) => unknown[])[]} 缺失或复制封印句柄的名册。 */
  const invalid = [
    (e) => e.release.released.slice(0, 3),
    (e) => [...e.release.released.slice(0, 3), token()],
    () => [],
  ];
  for (const build of invalid) {
    rejected(
      (phase, e) => {
        if (phase === "reopen") return { ...e.reopen, origin: "path" };
        if (phase === "release") return { ...e.release, released: build(e) };
        return e[phase];
      },
      ["open", "seal", "reopen", "release"],
      /释放未确认/u,
    );
  }
});

void test("封印失败释放三个原句柄或包含有限附加句柄时仍仅拒绝原工作阶段", () => {
  for (const count of [3, 4]) {
    rejected(
      (phase, e) => {
        if (phase === "seal") return { ...e.seal, phase: "open" };
        if (phase === "release")
          return { ...e.release, released: e.release.released.slice(0, count).reverse() };
        return e[phase];
      },
      ["open", "seal", "release"],
      { message: "可信采集原子描述符候选失败：原描述符及封印副本；保留现场，禁止重试" },
    );
  }
});

void test("重新打开失败释放四个原句柄或全部五个句柄不能恢复工作成功", () => {
  for (const count of [4, 5]) {
    rejected(
      (phase, e) => {
        if (phase === "reopen") return { ...e.reopen, origin: "path" };
        if (phase === "release")
          return { ...e.release, released: e.release.released.slice(0, count).reverse() };
        return e[phase];
      },
      ["open", "seal", "reopen", "release"],
      { message: "可信采集原子描述符候选失败：同一封印对象重新打开；保留现场，禁止重试" },
    );
  }
});

void test("失败路径释放名册也拒绝稀疏访问器代理附加字段及非法句柄", () => {
  let reads = 0;
  /** @type {((e: ReturnType<typeof frames>) => unknown)[]} 不可信释放名册构造器。 */
  const invalid = [
    (e) => {
      const released = e.release.released.slice(0, 3);
      Reflect.deleteProperty(released, "0");
      return released;
    },
    (e) =>
      Object.defineProperty(e.release.released.slice(0, 3), "0", {
        get() {
          reads++;
          return e.open.parent.handle;
        },
      }),
    (e) =>
      new Proxy(e.release.released.slice(0, 3), {
        ownKeys() {
          reads++;
          throw new Error("模拟读取");
        },
      }),
    (e) => Object.assign(e.release.released.slice(0, 3), { extra: "模拟附加字段" }),
    (e) => [...e.release.released.slice(0, 3), 42],
    (e) => [...e.release.released, token()],
  ];
  for (const build of invalid) {
    rejected(
      (phase, e) => {
        if (phase === "seal") return { ...e.seal, phase: "open" };
        if (phase === "release") return { ...e.release, released: build(e) };
        return e[phase];
      },
      ["open", "seal", "release"],
      /释放未确认/u,
    );
  }
  assert.equal(reads, 0);
});

void test("成功路径仍要求原五个句柄精确顺序", () => {
  rejected(
    (phase, e) =>
      phase === "release"
        ? { ...e.release, released: [...e.release.released].reverse() }
        : e[phase],
    ["open", "seal", "reopen", "release"],
    /释放未确认/u,
  );
});
