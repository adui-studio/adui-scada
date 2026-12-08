export const SPARKPLUG_CREDENTIAL_TARGET =
  "/opt/hivemq/extensions/hivemq-file-rbac-extension/conf/credentials.xml";

const CLIENT_FILES = Object.freeze({
  edge: "scada_sparkplug_edge_password",
  gateway: "scada_sparkplug_gateway_password",
});

export class SparkplugMountError extends Error {}

/** @param {string} reason - 固定中文诊断，不输出路径或凭据。 */
export function fail(reason) {
  throw new SparkplugMountError("Sparkplug 只读凭据挂载验收失败：" + reason);
}

/** 仅供固定角色装配，不接受任意挂载目标。 */
function credentialSource(value, fileName) {
  if (typeof value !== "string" || /[,"<>|?*]/u.test(value)) fail("凭据来源路径无效");
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    if (code < 32 || code === 127) fail("凭据来源路径无效");
  }
  const source = value.replaceAll("\\", "/");
  const match = /^([A-Za-z]):\/(.+)$/u.exec(source);
  if (!match || match[2].includes(":")) fail("凭据来源路径无效");
  const parts = match[2].split("/");
  if (
    parts.length < 2 ||
    parts.some((part) => !part || part === "." || part === ".." || /[. ]$/u.test(part)) ||
    parts.at(-1) !== fileName ||
    !/^adui-scada-sparkplug-secret-[A-Za-z0-9]{6}$/u.test(parts.at(-2))
  )
    fail("凭据来源路径无效");
  return source;
}

/** Broker 仍只接受独立租约的固定 XML。 */
export function sparkplugCredentialSource(value) {
  return credentialSource(value, "credentials.xml");
}

function sourceMatches(actual, source) {
  if (typeof actual !== "string") return false;
  const drive = source[0].toLowerCase();
  const tail = source.slice(3);
  return [
    drive + ":/" + tail,
    drive.toUpperCase() + ":/" + tail,
    "/run/desktop/mnt/host/" + drive + "/" + tail,
    "/host_mnt/" + drive + "/" + tail,
  ].includes(actual.replaceAll("\\", "/"));
}

function mountArgument(source, target) {
  return "type=bind,src=" + source + ",dst=" + target + ",readonly,bind-propagation=rprivate";
}

/** 固定单文件绑定，不自动创建源路径，不向 Broker 挂载明文角色口令。 */
export function sparkplugCredentialMountArgument(value) {
  return mountArgument(sparkplugCredentialSource(value), SPARKPLUG_CREDENTIAL_TARGET);
}

/** 只允许两个固定客户端角色，且三份文件必须属于同一租约目录。 */
function clientMount(role, paths) {
  if (role !== "edge" && role !== "gateway") fail("客户端角色无效");
  if (
    !paths ||
    typeof paths !== "object" ||
    Array.isArray(paths) ||
    Reflect.ownKeys(paths).length !== 3
  )
    fail("客户端凭据租约结构无效");
  const xml = sparkplugCredentialSource(
    Object.getOwnPropertyDescriptor(paths, "credentials")?.value,
  );
  const edge = credentialSource(
    Object.getOwnPropertyDescriptor(paths, "edge")?.value,
    CLIENT_FILES.edge,
  );
  const gateway = credentialSource(
    Object.getOwnPropertyDescriptor(paths, "gateway")?.value,
    CLIENT_FILES.gateway,
  );
  const directory = (source) => source.slice(0, source.lastIndexOf("/"));
  if (directory(edge) !== directory(xml) || directory(gateway) !== directory(xml))
    fail("客户端凭据租约目录不一致");
  return {
    source: role === "edge" ? edge : gateway,
    target: "/run/secrets/" + CLIENT_FILES[role],
  };
}

/** 只构造对应客户端自己的只读单文件绑定，不读取秘密、不执行 Docker。 */
export function sparkplugClientCredentialMountArgument(role, paths) {
  const { source, target } = clientMount(role, paths);
  return mountArgument(source, target);
}

/** 核对两个挂载记录层，不声称已在容器内读取或运行隔离通过。 */
function verifySingleMount(container, source, target, tmpfsTargets) {
  const requested = container?.HostConfig?.Mounts;
  if (!Array.isArray(requested) || requested.length !== 1) fail("HostConfig.Mounts 数量无效");
  const entry = requested[0];
  if (
    entry?.Type !== "bind" ||
    entry.Target !== target ||
    entry.ReadOnly !== true ||
    !sourceMatches(entry.Source, source) ||
    entry.BindOptions?.Propagation !== "rprivate" ||
    (entry.BindOptions.CreateMountpoint !== undefined &&
      entry.BindOptions.CreateMountpoint !== false) ||
    entry.VolumeOptions != null ||
    entry.TmpfsOptions != null ||
    entry.ImageOptions != null
  )
    fail("HostConfig.Mounts 凭据绑定不匹配");
  const mounts = container?.Mounts;
  if (!Array.isArray(mounts)) fail("Mounts 结构无效");
  const seen = new Set();
  let credentials = 0;
  for (const mount of mounts) {
    if (typeof mount?.Destination !== "string" || seen.has(mount.Destination))
      fail("Mounts 目标重复或无效");
    seen.add(mount.Destination);
    if (mount.Type === "tmpfs" && tmpfsTargets.includes(mount.Destination)) continue;
    if (
      mount.Type !== "bind" ||
      mount.Destination !== target ||
      mount.RW !== false ||
      mount.Propagation !== "rprivate" ||
      !sourceMatches(mount.Source, source)
    )
      fail("Mounts 存在额外或不匹配的挂载");
    credentials += 1;
  }
  if (credentials !== 1) fail("Mounts 缺少唯一凭据挂载");
}

/** Broker 原有 XML 挂载核验契约不变。 */
export function verifySparkplugCredentialMount(container, value, tmpfsTargets) {
  verifySingleMount(
    container,
    sparkplugCredentialSource(value),
    SPARKPLUG_CREDENTIAL_TARGET,
    tmpfsTargets,
  );
}

/** 客户端只允许本角色口令与候选 /tmp 空间；实际 tmpfs 权限由运行隔离门禁另行核验。 */
export function verifySparkplugClientCredentialMount(container, role, paths) {
  const { source, target } = clientMount(role, paths);
  verifySingleMount(container, source, target, ["/tmp"]);
}
