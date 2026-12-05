#!/bin/sh
set -eu
umask 077

# 凭据仅由后续实验 Runner 生成并通过固定只读 secret 文件提供。
fail() {
  printf '%s\n' 'MQTT Broker 实验凭据初始化失败。' >&2
  exit 1
}
[ "$(id -u)" = 1883 ] || fail
[ "$#" -eq 0 ] || fail
# 禁止口令或基础镜像的数据目录落入持久存储。
for directory in /tmp /mosquitto/data /mosquitto/log; do
  awk -v directory="$directory" '$2 == directory && $3 == "tmpfs" {found=1} END {exit !found}' /proc/mounts || fail
done
read_token() {
  [ -f "$1" ] || fail
  [ "$(wc -c < "$1")" -eq 43 ] || fail
  token=$(cat "$1") || fail
  [ "${#token}" -eq 43 ] || fail
  case "$token" in *[!A-Za-z0-9_-]*) fail ;; esac
  printf '%s' "$token"
}
publisher=$(read_token /run/secrets/scada_mqtt_publisher_password) || fail
gateway=$(read_token /run/secrets/scada_mqtt_gateway_password) || fail
[ "$publisher" != "$gateway" ] || fail
mkdir /tmp/scada-mqtt-lab || fail
# 哈希失败时清除私有临时目录，不能启动匿名 Broker。
trap 'rm -rf /tmp/scada-mqtt-lab' EXIT
trap 'exit 1' INT TERM
printf 'lab-publisher:%s\nlab-gateway:%s\n' "$publisher" "$gateway" > /tmp/scada-mqtt-lab/passwords
unset publisher gateway
mosquitto_passwd -U /tmp/scada-mqtt-lab/passwords >/dev/null 2>&1 || fail
trap - EXIT INT TERM
exec /usr/sbin/mosquitto -c /mosquitto/config/scada-mqtt.conf
