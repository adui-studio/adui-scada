export const SPARKPLUG_CREDENTIAL_TARGET =
  "/opt/hivemq/extensions/hivemq-file-rbac-extension/conf/credentials.xml";

export class SparkplugMountError extends Error {}

/** @param {string} reason - 固定中文诊断，不输出路径或凭据。 */
export function fail(reason) {
  throw new SparkplugMountError("Sparkplug 只读凭据挂载验收失败：" + reason);
}

/** 仅允许独立租约的 Windows 本机固定文件，不接受目录、旧路径或 CSV 参数注入。 */
export function sparkplugCredentialSource(value) {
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
    parts.at(-1) !== "credentials.xml" ||
    !/^adui-scada-sparkplug-secret-[A-Za-z0-9]{6}$/u.test(parts.at(-2))
  )
    fail("凭据来源路径无效");
  return source;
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

/** 固定单文件绑定，不自动创建源路径，不发布明文角色口令。 */
export function sparkplugCredentialMountArgument(value) {
  const source = sparkplugCredentialSource(value);
  return (
    "type=bind,src=" +
    source +
    ",dst=" +
    SPARKPLUG_CREDENTIAL_TARGET +
    ",readonly,bind-propagation=rprivate"
  );
}

/** 独立核对 Docker 创建请求与实际挂载记录；不声称已在容器内读取。 */
export function verifySparkplugCredentialMount(container, value, tmpfsTargets) {
  const source = sparkplugCredentialSource(value);
  const requested = container?.HostConfig?.Mounts;
  if (!Array.isArray(requested) || requested.length !== 1) fail("HostConfig.Mounts 数量无效");
  const entry = requested[0];
  if (
    entry?.Type !== "bind" ||
    entry.Target !== SPARKPLUG_CREDENTIAL_TARGET ||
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
      mount.Destination !== SPARKPLUG_CREDENTIAL_TARGET ||
      mount.RW !== false ||
      mount.Propagation !== "rprivate" ||
      !sourceMatches(mount.Source, source)
    )
      fail("Mounts 存在额外或不匹配的挂载");
    credentials += 1;
  }
  if (credentials !== 1) fail("Mounts 缺少唯一凭据挂载");
}
