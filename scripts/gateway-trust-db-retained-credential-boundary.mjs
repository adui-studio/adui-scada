import { performance } from "node:perf_hooks";
import { isDeepStrictEqual, types } from "node:util";
import { gatewayTrustBootstrap as bootstrap } from "./gateway-trust-db-bootstrap.mjs";
import { gatewayTrustRetainedAuthTarget as target } from "./gateway-trust-db-retained-auth-state.mjs";
import { createGatewayTrustRetainedDeadline } from "./gateway-trust-db-retained-deadline.mjs";

const ownerSize =
  Buffer.byteLength("127.0.0.1:5432:" + bootstrap.database + ":" + bootstrap.owner + ":", "ascii") +
  44;
const requiredFlags = ["rw", "nosuid", "nodev", "noexec"];
const allowedFlags = [
  ...requiredFlags,
  "relatime",
  "noatime",
  "nodiratime",
  "strictatime",
  "lazytime",
];
const inodeKeys = ["handle", "mountId", "device", "inode", "mode", "uid", "gid"];
const sourceKeys = [...inodeKeys, "links", "size", "modifiedNs", "changedNs"];
const sealedKeys = ["handle", "device", "inode", "mode", "uid", "gid", "size", "seals"];

/** @typedef {ReturnType<ReturnType<typeof import("./gateway-trust-db-retained-auth-state.mjs").createGatewayTrustRetainedAuthRegistry>["beginCluster"]>} HostScope 原宿主登记消费范围。 */
/** @typedef {Parameters<ReturnType<typeof import("./gateway-trust-db-retained-auth-state.mjs").createGatewayTrustRetainedAuthRegistry>["beginCluster"]>[0]} DockerRun 原宿主绑定端口。 */
/** @typedef {(run: DockerRun, record: unknown) => HostScope} ConsumeHost 原宿主登记消费函数。 */
/** @typedef {{creationId: string, databaseId: string, hostFingerprint: string, role: string, syntheticOnly: true}} Request 固定合成取证请求。 */
/** @typedef {"open" | "seal" | "reopen" | "release"} Phase 固定离线阶段。 */
/** @typedef {(phase: Phase, request: Readonly<Request>, timeoutMs: number) => unknown} ReadFixture 合成描述符取证替身，禁止接入实际凭据。 */

/** @param {unknown} condition 内部固定约束。 */
function requireMatch(condition) {
  if (!condition) throw new Error("可信采集原子描述符候选证据不一致");
}

/** @param {unknown} value 原始投影。 @param {readonly string[]} keys 精确字段名册。 @returns {Record<string, unknown>} 不含访问器的私有投影。 */
function data(value, keys) {
  if (!value || typeof value !== "object" || types.isProxy(value) || Array.isArray(value))
    throw new Error("可信采集原子描述符候选证据形状不一致");
  const prototype = Object.getPrototypeOf(value);
  requireMatch(prototype === Object.prototype || prototype === null);
  const descriptors = Object.getOwnPropertyDescriptors(value);
  const names = Reflect.ownKeys(descriptors);
  requireMatch(names.length === keys.length && keys.every((key) => names.includes(key)));
  /** @type {Record<string, unknown>} 仅复制普通数据属性。 */
  const result = {};
  for (const key of keys) {
    const descriptor = descriptors[key];
    if (!descriptor || !("value" in descriptor) || !descriptor.enumerable)
      throw new Error("可信采集原子描述符候选不接受访问器或隐藏字段");
    result[key] = descriptor.value;
  }
  return result;
}

/** @param {unknown} value 内核数值的十进制文本。 */
function uint64(value) {
  return (
    typeof value === "string" &&
    /^(0|[1-9][0-9]{0,19})$/u.test(value) &&
    BigInt(value) <= 18446744073709551615n
  );
}

/** @param {unknown} value 合成设备号。 */
function device(value) {
  return (
    typeof value === "string" &&
    /^(0|[1-9][0-9]{0,9}):(0|[1-9][0-9]{0,9})$/u.test(value) &&
    value.split(":").every((part) => BigInt(part) <= 4294967295n)
  );
}

/** @param {unknown} value 私有合成句柄，不是实际文件描述符。 */
function handle(value) {
  return (
    value !== null &&
    typeof value === "object" &&
    !types.isProxy(value) &&
    Object.getPrototypeOf(value) === Object.prototype &&
    Object.isFrozen(value) &&
    Reflect.ownKeys(value).length === 0
  );
}

/** @param {unknown} value 固定 inode 投影。 @param {readonly string[]} keys 精确字段。 */
function inode(value, keys) {
  const item = data(value, keys);
  requireMatch(
    handle(item.handle) && device(item.device) && uint64(item.inode) && item.inode !== "0",
  );
  if (keys.includes("mountId")) requireMatch(uint64(item.mountId) && item.mountId !== "0");
  return item;
}

/** @param {Record<string, unknown>} item 已私有化的源文件投影。 */
function source(item) {
  requireMatch(
    item.mode === 0o100600 &&
      item.uid === 999 &&
      item.gid === 999 &&
      item.links === 1 &&
      item.size === ownerSize &&
      uint64(item.modifiedNs) &&
      uint64(item.changedNs),
  );
}

/** @param {Record<string, unknown>} item 已私有化的封印投影。 */
function sealed(item) {
  requireMatch(
    item.mode === 0o100600 &&
      item.uid === 999 &&
      item.gid === 999 &&
      item.size === ownerSize &&
      item.seals === 15,
  );
}

/** @param {Record<string, unknown>} first 原投影。 @param {Record<string, unknown>} second 后续投影。 */
function sameHandle(first, second) {
  return first.handle === second.handle && isDeepStrictEqual(first, second);
}

/** @param {unknown} value 原始阶段投影。 @param {Readonly<Request>} request 原请求。 @param {Phase} phase 固定阶段。 @param {readonly string[]} fields 阶段额外字段。 */
function frame(value, request, phase, fields) {
  const item = data(value, ["request", "phase", ...fields]);
  requireMatch(item.request === request && item.phase === phase);
  return item;
}

/** @param {unknown} value 初次打开证据。 @param {Readonly<Request>} request 原请求。 */
function reviewOpen(value, request) {
  const item = frame(value, request, "open", [
    "uid",
    "gid",
    "supplementaryGroupCount",
    "directoryResolve",
    "fileResolve",
    "mount",
    "parent",
    "directory",
    "source",
  ]);
  // 进入预期挂载允许一次跨挂载，文件查找额外禁止跨挂载。
  requireMatch(
    item.uid === 999 &&
      item.gid === 999 &&
      item.supplementaryGroupCount === 0 &&
      item.directoryResolve === 12 &&
      item.fileResolve === 13,
  );
  const mount = data(item.mount, ["id", "device", "filesystem", "capacity", "options", "root"]);
  requireMatch(
    uint64(mount.id) &&
      mount.id !== "0" &&
      device(mount.device) &&
      mount.filesystem === "tmpfs" &&
      mount.capacity === 65536 &&
      mount.root === "/" &&
      typeof mount.options === "string" &&
      mount.options.length <= 80,
  );
  if (typeof mount.options !== "string") throw new Error("可信采集挂载候选标志不一致");
  const flags = mount.options.split(",");
  requireMatch(
    flags.length === new Set(flags).size &&
      requiredFlags.every((flag) => flags.includes(flag)) &&
      flags.every((flag) => allowedFlags.includes(flag)),
  );
  const parent = inode(item.parent, inodeKeys);
  const directory = inode(item.directory, inodeKeys);
  const opened = inode(item.source, sourceKeys);
  requireMatch(
    typeof parent.mode === "number" &&
      Number.isSafeInteger(parent.mode) &&
      parent.mode >= 0 &&
      parent.mode <= 0xffff &&
      (parent.mode & 0o170000) === 0o040000 &&
      (parent.mode & 0o7022) === 0 &&
      parent.uid === 0 &&
      parent.mountId !== mount.id &&
      parent.device !== mount.device &&
      parent.gid === 0 &&
      directory.mode === 0o040700 &&
      directory.uid === 999 &&
      directory.gid === 999 &&
      directory.mountId === mount.id &&
      directory.device === mount.device &&
      opened.mountId === mount.id &&
      opened.device === mount.device &&
      opened.inode !== directory.inode &&
      new Set([parent.handle, directory.handle, opened.handle]).size === 3,
  );
  source(opened);
  return { parent, directory, opened };
}

/** @param {unknown} value 封印阶段证据。 @param {Readonly<Request>} request 原请求。 @param {ReturnType<typeof reviewOpen>} original 打开阶段私有投影。 */
function reviewSeal(value, request, original) {
  const item = frame(value, request, "seal", ["parent", "directory", "source", "sealed"]);
  requireMatch(
    sameHandle(original.parent, inode(item.parent, inodeKeys)) &&
      sameHandle(original.directory, inode(item.directory, inodeKeys)) &&
      sameHandle(original.opened, inode(item.source, sourceKeys)),
  );
  const copy = inode(item.sealed, sealedKeys);
  sealed(copy);
  requireMatch(
    copy.device !== original.opened.device &&
      ![original.parent.handle, original.directory.handle, original.opened.handle].includes(
        copy.handle,
      ),
  );
  return copy;
}

/** @param {unknown} value 重新打开的证据。 @param {Readonly<Request>} request 原请求。 @param {ReturnType<typeof reviewOpen>} original 原描述符投影。 @param {Record<string, unknown>} copy 封印副本投影。 */
function reviewReopen(value, request, original, copy) {
  const item = frame(value, request, "reopen", ["sealed", "reopened", "origin", "access"]);
  requireMatch(
    item.origin === "inherited-descriptor" &&
      item.access === "read-only" &&
      sameHandle(copy, inode(item.sealed, sealedKeys)),
  );
  const reopened = inode(item.reopened, sealedKeys);
  requireMatch(
    ![
      original.parent.handle,
      original.directory.handle,
      original.opened.handle,
      copy.handle,
    ].includes(reopened.handle) && isDeepStrictEqual({ ...reopened, handle: copy.handle }, copy),
  );
  return reopened;
}

/** @param {unknown} value 释放名册。 @param {unknown[]} expected 已登记的原始合成句柄。 @param {boolean} exact 成功路径要求原有精确顺序。 */
function reviewReleased(value, expected, exact) {
  requireMatch(
    Array.isArray(value) &&
      !types.isProxy(value) &&
      Object.getPrototypeOf(value) === Array.prototype &&
      value.length <= 5 &&
      Reflect.ownKeys(value).length === value.length + 1,
  );
  if (!Array.isArray(value)) throw new Error("可信采集原子描述符候选释放名册不一致");
  /** @type {unknown[]} 密集唯一且不经访问器读取的释放名册。 */
  const actual = [];
  for (let index = 0; index < value.length; index++) {
    const descriptor = Object.getOwnPropertyDescriptor(value, String(index));
    requireMatch(
      descriptor?.enumerable === true && "value" in descriptor && handle(descriptor.value),
    );
    actual.push(descriptor?.value);
  }
  requireMatch(
    new Set(actual).size === actual.length && expected.every((entry) => actual.includes(entry)),
  );
  // 失败时后续阶段可能已产生尚未审核的句柄；只允许有限、唯一的合成句柄名册，必须覆盖已登记原句柄。
  if (exact)
    requireMatch(
      actual.length === expected.length &&
        expected.every((entry, index) => actual[index] === entry),
    );
}

/**
 * 仅审核合成阶段和私有句柄身份，不打开文件、不接入 Docker、不返回内容或可消费的凭据。
 * 固定描述符与封印副本不证明原文件来源及同 UID 修改风险已经排除。
 * @param {ConsumeHost} consumeHost 原宿主消费替身。
 * @param {ReadFixture} readFixture 独立合成取证替身。
 * @param {() => number} now 仅供离线确定性时钟测试。
 */
export function createGatewayTrustRetainedCredentialBoundaryCandidate(
  consumeHost,
  readFixture,
  now = () => performance.now(),
) {
  if (
    typeof consumeHost !== "function" ||
    typeof readFixture !== "function" ||
    typeof now !== "function"
  )
    throw new Error("可信采集原子描述符候选装配无效");
  /** @type {WeakSet<DockerRun>} 每个原宿主端口只允许一次候选尝试。 */
  const attempted = new WeakSet();
  return Object.freeze({
    /** @param {DockerRun} run 原端口身份，不执行任何命令。 @param {unknown} record 原宿主登记。 */
    verify(run, record) {
      if (typeof run !== "function" || attempted.has(run))
        throw new Error("可信采集原子描述符候选入口无效或已使用");
      attempted.add(run);
      let scope;
      try {
        scope = consumeHost(run, record);
      } catch {
        throw new Error("可信采集原子描述符候选宿主消费失败；保留现场，禁止重试");
      }
      let stage = "宿主身份";
      let failed = "";
      let cleanupFailed = false;
      /** @type {Readonly<Request> | undefined} 本次私有请求。 */
      let request;
      /** @type {ReturnType<typeof createGatewayTrustRetainedDeadline> | undefined} 独立离线候选预算。 */
      let deadline;
      /** @type {unknown[]} 各阶段即时登记的原始合成句柄。 */
      const handles = [];
      let invoked = false;
      /** @param {Phase} phase 固定阶段。 @param {boolean} cleanup 是否清理。 */
      function read(phase, cleanup = false) {
        if (!deadline || !request) throw new Error("可信采集原子描述符候选请求未建立");
        const remaining = cleanup ? deadline.cleanupRemaining : deadline.workRemaining;
        const budget = remaining(5000);
        requireMatch(budget > 0);
        const start = now();
        requireMatch(Number.isFinite(start));
        invoked = true;
        const value = readFixture(phase, request, budget);
        const end = now();
        requireMatch(
          Number.isFinite(end) && end >= start && end - start < budget && remaining(1) > 0,
        );
        return value;
      }
      try {
        const host = scope.evidence;
        requireMatch(
          host.status === "GATEWAY_TRUST_RETAINED_AUTH_HOST_CONSUMED" &&
            host.creationId === target.creationId &&
            host.databaseId === target.databaseId &&
            host.toolId === target.toolId &&
            host.networkId === target.networkId &&
            host.registrationConsumed === true &&
            /^[0-9a-f]{64}$/u.test(host.hostFingerprint),
        );
        request = Object.freeze({
          creationId: target.creationId,
          databaseId: target.databaseId,
          hostFingerprint: host.hostFingerprint,
          role: bootstrap.owner,
          syntheticOnly: true,
        });
        deadline = createGatewayTrustRetainedDeadline(undefined, now);
        stage = "原子打开投影";
        const original = reviewOpen(read("open"), request);
        handles.push(original.parent.handle, original.directory.handle, original.opened.handle);
        stage = "原描述符及封印副本";
        const copy = reviewSeal(read("seal"), request, original);
        handles.push(copy.handle);
        stage = "同一封印对象重新打开";
        const reopened = reviewReopen(read("reopen"), request, original, copy);
        handles.push(reopened.handle);
      } catch {
        failed = stage;
      }
      if (invoked && request) {
        try {
          const released = frame(read("release", true), request, "release", [
            "closed",
            "remaining",
            "released",
          ]);
          requireMatch(released.closed === true && released.remaining === 0);
          reviewReleased(released.released, handles, !failed);
        } catch {
          cleanupFailed = true;
        }
      }
      try {
        scope.finish();
      } catch {
        throw new Error("可信采集原子描述符候选末次宿主复核失败；保留现场，禁止重试");
      }
      if (failed || cleanupFailed || handles.length !== 5) {
        const reason = failed || "描述符释放";
        const cleanup = cleanupFailed ? "；释放未确认" : "";
        throw new Error("可信采集原子描述符候选失败：" + reason + cleanup + "；保留现场，禁止重试");
      }
      return Object.freeze({
        status: "GATEWAY_TRUST_RETAINED_CREDENTIAL_BOUNDARY_CANDIDATE_CHECKED",
        creationId: target.creationId,
        databaseId: target.databaseId,
        hostFingerprint: scope.evidence.hostFingerprint,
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
    },
  });
}

// 统一离线范围复用原精确审核器，不签发描述符或真实访问许可。
export const gatewayTrustRetainedCredentialReview = Object.freeze({
  frame,
  open: reviewOpen,
  seal: reviewSeal,
  reopen: reviewReopen,
  released: reviewReleased,
});
