import { gatewayTrustBootstrap as bootstrap } from "./gateway-trust-db-bootstrap.mjs";
import { gatewayTrustRetainedAuthTarget as target } from "./gateway-trust-db-retained-auth-state.mjs";

const ownerFile = bootstrap.secretDirectory + "/" + bootstrap.owner + ".pgpass";
const ownerSize =
  Buffer.byteLength("127.0.0.1:5432:" + bootstrap.database + ":" + bootstrap.owner + ":", "ascii") +
  44;
const header = "GATEWAY_TRUST_RETAINED_CREDENTIAL_METADATA_V1";
const timeoutMs = 5000;
const maxOutput = 2048;
const decimal = /^(0|[1-9][0-9]{0,19})$/u;
const positive = /^[1-9][0-9]{0,19}$/u;
const devicePattern = /^(0|[1-9][0-9]{0,9}):(0|[1-9][0-9]{0,9})$/u;
const timestamp = /^[0-9]{4}-[0-9]{2}-[0-9]{2} [0-9]{2}:[0-9]{2}:[0-9]{2}\.[0-9]{9} \+0000$/u;
const requiredFlags = Object.freeze(["rw", "nosuid", "nodev", "noexec"]);
const allowedFlags = Object.freeze([
  ...requiredFlags,
  "relatime",
  "noatime",
  "nodiratime",
  "strictatime",
  "lazytime",
]);

// 固定程序仅读取挂载目录及 inode 元数据，不打开凭据文件内容，也不执行数据库程序。
const probe = String.raw`set +x
set -Eeuo pipefail
exec 2>/dev/null
[[ $# = 0 && $(/usr/bin/id -u) = 999 && $(/usr/bin/id -g) = 999 ]]
directory='${bootstrap.secretDirectory}'
owner_file='${ownerFile}'
[[ ! -L /run && -d /run && ! -L "$directory" && -d "$directory" && ! -L "$owner_file" && -f "$owner_file" ]]
selected_id=''
selected_device=''
selected_options=''
while IFS=' ' read -r mount_id parent_id device root mountpoint options rest; do
  if [[ "$mountpoint" == "$directory" ]]; then
    [[ -z "$selected_id" && "$root" = / ]]
    [[ $rest =~ (^|[[:space:]])-[[:space:]]tmpfs[[:space:]][^[:space:]]+[[:space:]]rw(,[^[:space:]]+)?$ ]]
    selected_id=$mount_id
    selected_device=$device
    selected_options=$options
  elif [[ "$mountpoint" == "$directory/"* ]]; then
    exit 1
  fi
done < /proc/self/mountinfo
[[ -n "$selected_id" && -n "$selected_device" && -n "$selected_options" ]]
filesystem=$(/usr/bin/stat -f -c '%T|%S|%b' -- "$directory")
format='%f|%u|%g|%h|%s|%Hd:%Ld|%i|%y|%z'
parent_meta=$(/usr/bin/stat -c "$format" -- /run)
directory_meta=$(/usr/bin/stat -c "$format" -- "$directory")
file_meta=$(/usr/bin/stat -c "$format" -- "$owner_file")
[[ ! -L /run && ! -L "$directory" && ! -L "$owner_file" ]]
printf '%s\n' '${header}' "$selected_id|$selected_device|$selected_options" "$filesystem" "$parent_meta" "$directory_meta" "$file_meta"
`;

/** 仅构造固定元数据观察参数，不执行命令或签发授权。 */
export function buildGatewayTrustRetainedCredentialMetadataArgs() {
  return Object.freeze([
    "exec",
    "--user",
    "999:999",
    target.databaseId,
    "/usr/bin/env",
    "-i",
    "PATH=/usr/bin:/bin",
    "LC_ALL=C",
    "TZ=UTC0",
    "/bin/bash",
    "--noprofile",
    "--norc",
    "-c",
    probe,
  ]);
}

/** @param {unknown} condition 固定元数据检查条件。 */
function requireMatch(condition) {
  if (!condition) throw new Error("可信采集凭据元数据不一致");
}

/** @param {string} line 单行受限 inode 元数据。 */
function parseStat(line) {
  const fields = line.split("|");
  const [
    mode = "",
    uid = "",
    gid = "",
    links = "",
    size = "",
    device = "",
    inode = "",
    modified = "",
    changed = "",
  ] = fields;
  requireMatch(
    fields.length === 9 &&
      /^[0-9a-f]{4}$/u.test(mode) &&
      [uid, gid, size].every((value) => decimal.test(value)) &&
      [links, inode].every((value) => positive.test(value)) &&
      devicePattern.test(device) &&
      timestamp.test(modified) &&
      timestamp.test(changed),
  );
  return { mode: Number.parseInt(mode, 16), uid, gid, links, size, device, inode };
}

/** @param {unknown} output 固定探针的私有元数据投影。 */
function validateOutput(output) {
  if (typeof output !== "string" || output.length > maxOutput || !output.endsWith("\n")) {
    throw new Error("可信采集凭据元数据输出不一致");
  }
  const lines = output.slice(0, -1).split("\n");
  const [marker, mount = "", filesystem = "", parent = "", directory = "", file = ""] = lines;
  const mountFields = mount.split("|");
  const [mountId = "", device = "", options = ""] = mountFields;
  const flags = options.split(",");
  requireMatch(
    lines.length === 6 &&
      marker === header &&
      mountFields.length === 3 &&
      positive.test(mountId) &&
      devicePattern.test(device) &&
      flags.length === new Set(flags).size &&
      requiredFlags.every((flag) => flags.includes(flag)) &&
      flags.every((flag) => allowedFlags.includes(flag)),
  );
  const fsFields = filesystem.split("|");
  const [kind, blockSize = "", blocks = ""] = fsFields;
  requireMatch(
    fsFields.length === 3 &&
      kind === "tmpfs" &&
      positive.test(blockSize) &&
      positive.test(blocks) &&
      BigInt(blockSize) * BigInt(blocks) === 65536n,
  );
  const parentStat = parseStat(parent);
  const directoryStat = parseStat(directory);
  const fileStat = parseStat(file);
  requireMatch(
    (parentStat.mode & 0o170000) === 0o040000 &&
      (parentStat.mode & 0o022) === 0 &&
      parentStat.uid === "0" &&
      parentStat.device !== device &&
      directoryStat.mode === 0o040700 &&
      directoryStat.uid === "999" &&
      directoryStat.gid === "999" &&
      directoryStat.device === device &&
      fileStat.mode === 0o100600 &&
      fileStat.uid === "999" &&
      fileStat.gid === "999" &&
      fileStat.links === "1" &&
      fileStat.size === String(ownerSize) &&
      fileStat.device === device &&
      fileStat.inode !== directoryStat.inode,
  );
  // 仅在本次调用内比较原投影，包含纳秒修改时间与状态变更时间，不公开 inode 或摘要。
  return output;
}

/** @typedef {Parameters<ReturnType<typeof import("./gateway-trust-db-retained-auth-state.mjs").createGatewayTrustRetainedAuthRegistry>["beginCluster"]>[0]} DockerRun 原固定本机端口。 */
/** @typedef {ReturnType<ReturnType<typeof import("./gateway-trust-db-retained-auth-state.mjs").createGatewayTrustRetainedAuthRegistry>["beginCluster"]>} HostScope 原宿主一次性复核范围。 */
/** @typedef {(run: DockerRun, record: unknown) => HostScope} ConsumeHost 原宿主登记消费端口。 */
/** @typedef {(args: readonly string[], timeoutMs: number) => {status: number | null, stdout: string, error?: unknown}} ReadFixture 离线元数据观察替身。 */

/** @param {ReadFixture} readFixture 固定观察替身，不是实际 Docker 执行端口。 */
function readMetadata(readFixture) {
  const result = readFixture(buildGatewayTrustRetainedCredentialMetadataArgs(), timeoutMs);
  requireMatch(result?.status === 0 && result.error === undefined);
  return validateOutput(result.stdout);
}

/**
 * 独立凭据元数据候选消耗原宿主登记，前后复核，成功也只返回诊断报告。
 * @param {ConsumeHost} consumeHost 原私有宿主登记消费端口。
 * @param {DockerRun} run 原本机端口，仅用于身份绑定。
 * @param {unknown} record 原始宿主登记。
 * @param {ReadFixture} readFixture 离线观察替身。
 */
export function verifyGatewayTrustRetainedCredentialMetadataCandidate(
  consumeHost,
  run,
  record,
  readFixture,
) {
  let scope;
  try {
    scope = consumeHost(run, record);
  } catch {
    throw new Error("可信采集凭据元数据候选宿主消费失败；保留现场，禁止重试");
  }
  let matched = false;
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
    const before = readMetadata(readFixture);
    const after = readMetadata(readFixture);
    matched = before === after;
  } catch {
    // 不回显替身输出、异常或元数据；失败也必须复核原宿主。
  }
  try {
    scope.finish();
  } catch {
    throw new Error("可信采集凭据元数据候选末次宿主复核失败；保留现场，禁止重试");
  }
  if (!matched) throw new Error("可信采集凭据元数据候选核验失败；保留现场，禁止重试");
  return Object.freeze({
    status: "GATEWAY_TRUST_RETAINED_CREDENTIAL_METADATA_CANDIDATE_CHECKED",
    creationId: target.creationId,
    databaseId: target.databaseId,
    hostFingerprint: scope.evidence.hostFingerprint,
    registrationConsumed: true,
    metadataReadCount: 2,
    credentialMetadataMatched: true,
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
}
