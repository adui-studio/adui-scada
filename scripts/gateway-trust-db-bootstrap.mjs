// 固定 PG19 引导程序只从标准输入读取两角色口令；不调用镜像默认宽泛认证入口。
export const gatewayTrustBootstrap = Object.freeze({
  database: "adui_scada_gateway_trust_lab",
  owner: "adui_scada_gateway_lab_owner",
  inspector: "adui_scada_gateway_lab_inspector",
  secretDirectory: "/run/adui-scada-gateway-trust",
  tmpfsOptions: "rw,noexec,nosuid,nodev,size=65536,mode=0700,uid=999,gid=999",
  entrypoint: "/usr/bin/env",
});

const target = gatewayTrustBootstrap;
const maintenanceHba = [
  "local all all reject",
  "host postgres " + target.owner + " 127.0.0.1/32 scram-sha-256",
  "host all all 0.0.0.0/0 reject",
  "host all all ::/0 reject",
];
const targetHba = [
  "local all all reject",
  "host " +
    target.database +
    " " +
    target.owner +
    "," +
    target.inspector +
    " 127.0.0.1/32 scram-sha-256",
  "host all all 0.0.0.0/0 reject",
  "host all all ::/0 reject",
];
const serverOptions =
  "-c listen_addresses=127.0.0.1 -c port=5432 -c unix_socket_directories= -c ssl=off -c password_encryption=scram-sha-256 -c log_statement=none -c log_min_error_statement=panic";

// 固定 Bash 程序不接受外部命令、路径、数据库名、角色名或环境覆盖。
const bootstrapScript =
  String.raw`set +x
set -Eeuo pipefail
umask 077
exec 3>&1 4>&2
exec >/dev/null 2>&1
trap 'printf "%s\n" GATEWAY_TRUST_BOOTSTRAP_FAILED >&4' ERR
secret_dir=/run/adui-scada-gateway-trust
volume=/var/lib/postgresql
data=/var/lib/postgresql/19/docker
bin=/usr/lib/postgresql/19/bin
owner=adui_scada_gateway_lab_owner
inspector=adui_scada_gateway_lab_inspector
database=adui_scada_gateway_trust_lab
[[ $(id -u) = 0 && $(id -u postgres) = 999 && $(id -g postgres) = 999 ]]
[[ -d "$volume" && ! -L "$volume" ]]
volume_contents=$(find "$volume" -mindepth 1 -maxdepth 1 -print -quit)
[[ -z "$volume_contents" ]]
[[ -d "$secret_dir" && ! -L "$secret_dir" && $(stat -f -c %T "$secret_dir") = tmpfs ]]
[[ $(stat -c '%u:%g:%a' "$secret_dir") = 999:999:700 ]]
secret_contents=$(find "$secret_dir" -mindepth 1 -maxdepth 1 -print -quit)
[[ -z "$secret_contents" ]]
# 仅接受两行固定长度的 Base64url 口令；不导出环境变量或命令参数。
IFS= read -r -t 20 -n 44 owner_password
IFS= read -r -t 20 -n 44 inspector_password
[[ "$owner_password" =~ ^[A-Za-z0-9_-]{43}$ && "$inspector_password" =~ ^[A-Za-z0-9_-]{43}$ && "$owner_password" != "$inspector_password" ]]
set -o noclobber
printf '%s\n' "$owner_password" > "$secret_dir/owner.init"
printf '127.0.0.1:5432:postgres:%s:%s\n' "$owner" "$owner_password" > "$secret_dir/owner.maintenance"
printf '127.0.0.1:5432:%s:%s:%s\n' "$database" "$owner" "$owner_password" > "$secret_dir/$owner.pgpass"
printf '127.0.0.1:5432:%s:%s:%s\n' "$database" "$inspector" "$inspector_password" > "$secret_dir/$inspector.pgpass"
unset owner_password inspector_password
chown postgres:postgres "$secret_dir/owner.init" "$secret_dir/owner.maintenance" "$secret_dir/$owner.pgpass" "$secret_dir/$inspector.pgpass"
chmod 0600 "$secret_dir/owner.init" "$secret_dir/owner.maintenance" "$secret_dir/$owner.pgpass" "$secret_dir/$inspector.pgpass"
install -d -m 0755 -o root -g root "$volume/19"
install -d -m 0700 -o postgres -g postgres "$data"
/usr/local/bin/gosu postgres "$bin/initdb" -D "$data" --username="$owner" --pwfile="$secret_dir/owner.init" --auth-local=scram-sha-256 --auth-host=scram-sha-256 --encoding=UTF8 --locale=en_US.utf8
rm -- "$secret_dir/owner.init"
# 暂时只允许安装身份从回环访问维护库；固定目标库创建后收紧认证入口。
printf '%s\n' ` +
  maintenanceHba.map((line) => "'" + line + "'").join(" ") +
  String.raw` >| "$data/pg_hba.conf"
/usr/local/bin/gosu postgres "$bin/pg_ctl" -D "$data" -l "$secret_dir/initialization.log" -o '` +
  serverOptions +
  String.raw`' -w -t 20 start
/usr/local/bin/gosu postgres /usr/bin/env PGPASSFILE="$secret_dir/owner.maintenance" PGCONNECT_TIMEOUT=5 "$bin/createdb" --host=127.0.0.1 --port=5432 --username="$owner" --maintenance-db=postgres --no-password "$database"
/usr/local/bin/gosu postgres "$bin/pg_ctl" -D "$data" -m fast -w -t 20 stop
rm -- "$secret_dir/owner.maintenance" "$secret_dir/initialization.log"
printf '%s\n' ` +
  targetHba.map((line) => "'" + line + "'").join(" ") +
  String.raw` >| "$data/pg_hba.conf"
chown postgres:postgres "$data/pg_hba.conf"
chmod 0600 "$data/pg_hba.conf"
# 这里只表示引导脚本到达最终进程交接点，不表示后端已启动或认证通过。
printf '%s\n' GATEWAY_TRUST_BOOTSTRAP_HANDOFF >&3
exec 3>&- 4>&-
exec /usr/local/bin/gosu postgres "$bin/postgres" -D "$data" ` +
  serverOptions.replace("unix_socket_directories=", "unix_socket_directories=''") +
  "\n";

export const gatewayTrustBootstrapCommand = Object.freeze([
  "-i",
  "PATH=/usr/lib/postgresql/19/bin:/usr/local/bin:/usr/bin:/bin",
  "LC_ALL=C.UTF-8",
  "/bin/bash",
  "-c",
  bootstrapScript,
]);

/** @param {unknown} record 已核验并消费的一次性资源记录。 */
export function buildGatewayTrustContainerArgs(record) {
  if (
    !record ||
    typeof record !== "object" ||
    !("networkId" in record) ||
    !("creationId" in record) ||
    typeof record.networkId !== "string" ||
    !/^[a-f0-9]{64}$/u.test(record.networkId) ||
    typeof record.creationId !== "string" ||
    !/^[a-f0-9]{32}$/u.test(record.creationId)
  ) {
    throw new Error("可信采集容器创建记录格式无效");
  }
  return [
    "container",
    "create",
    "--name",
    "adui-scada-gateway-trust-postgres",
    "--platform",
    "linux/amd64",
    "--pull",
    "never",
    "--network",
    record.networkId,
    "--label",
    "com.docker.compose.project=adui-scada-gateway-trust-lab",
    "--label",
    "com.docker.compose.service=postgres",
    "--label",
    "com.adui-studio.gateway-trust.creation=" + record.creationId,
    "--mount",
    "type=volume,source=adui-scada-gateway-trust-data,target=/var/lib/postgresql,volume-nocopy",
    "--tmpfs",
    target.secretDirectory + ":" + target.tmpfsOptions,
    "--interactive",
    "--user",
    "0:0",
    "--restart",
    "no",
    "--log-driver",
    "none",
    "--security-opt",
    "no-new-privileges=true",
    "--entrypoint",
    target.entrypoint,
    "docker.io/library/postgres@sha256:4ea94de574c17f0372722806c949757050fbb1cd7648410fe45d6bba275cc00e",
    ...gatewayTrustBootstrapCommand,
  ];
}
