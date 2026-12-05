#!/bin/sh
# 仅由固定联合实验镜像入口调用，拒绝任意额外参数。
set -eu

if [ "$#" -ne 1 ] || [ "$1" != "--confirm-multiprotocol-lab" ]; then
  printf '%s\n' '三协议实验 Gateway 启动参数无效。' >&2
  exit 1
fi

# 先将原始容器 stdout 复制为证据通道，再把普通 stdout 重定向至 stderr。
# exec 保持原进程信号与退出码语义，不产生额外监督进程。
exec node apps/gateway/src/multiprotocol-lab-main.ts --confirm-multiprotocol-lab 3>&1 1>&2
