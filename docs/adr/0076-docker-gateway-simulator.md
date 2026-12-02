# ADR-0076：A9-01 Docker 隔离模拟网关运行配置

- 状态：Accepted
- 日期：2026-12-02
- 关联需求：FR-010、NFR-001、NFR-002、NFR-003、NFR-006
- 关联：[ADR-0007](0007-docker-demo-deployment.md)、[ADR-0074](0074-gateway-readonly-acquisition-contract.md)、[ADR-0075](0075-gateway-machine-identity-and-trusted-uplink.md)

## 1. 背景与维护者输入

维护者确认首批暂无真实 PLC，先使用模拟器；Gateway 首批运行环境采用 Docker；OPC UA、Modbus TCP、MQTT 等工业协议暂不选定。

V0.4 A8 已有协议无关的 `SyntheticGatewayDriver`、`ScheduledGateway` 和共享 Gateway Acquisition v1 批次契约。它能以 `SIMULATION` 标记输出完整快照及连续增量，但原有本机实验进程不等于 Docker 部署，也不具备真实机器身份或平台可信上行。

本 ADR 只决定 A9-01 的隔离模拟运行方式，不将模拟器包装成任何特定 PLC 或工业协议仿真器。

## 2. 决策

1. 复用现有 `apps/gateway/src/main.ts --continuous` 和 `SyntheticGatewayDriver`，不复制业务采集逻辑，不新增协议库或运行依赖。
2. 新增独立 `deploy/docker/compose.gateway-simulator.yaml` 与 `Dockerfile.gateway-simulator`。Compose 项目名固定为 `adui-scada-gateway-simulator`，不并入现有七服务 `adui-scada` 业务 Compose。
3. 容器只向 stdout 输出现有 `SIMULATION` NDJSON 记录，由 Docker 日志收集；不建立 TCP/HTTP/MQTT/OPC UA 监听，不连接 Server、数据库、PLC/DCS 或外部平台。
4. Compose 固定 `network_mode: none`，不映射端口、不挂载卷、不注入环境变量、不声明 secrets/devices；容器根文件系统只读，使用镜像内 `node` 非 root 用户，删除全部 capabilities，启用 `no-new-privileges`。
5. 固定资源上限为 0.5 CPU、128 MiB 内存、64 PID；日志使用 json-file 轮转（单文件 10 MiB、最多 3 个）；停止宽限期为 5 秒。
6. 镜像使用仓库固定 Node 版本 `node:24.18.0-bookworm-slim`，只复制根 `package.json`（提供 ESM 类型声明）、Gateway 源码和运行所需的最小 Core 源文件；不执行 npm/pnpm install，不复制 `.env`、密钥、证书、服务端或 Web 应用。
7. 通过独立 pnpm 命令启动、查看日志、停止和移除模拟容器；停止/移除命令只作用于独立 Compose 项目，不操作业务七服务及数据库卷。

## 3. 数据和安全边界

- 每条记录保留 `mode: "SIMULATION"`、随机实验 sessionId、共享批次契约及源时间为空的既有语义；不得删除模拟标记或改写为现场来源。
- Docker 日志只证明容器进程输出，不证明 Server 已接收、授权、持久化或展示这些批次。
- 当前容器无网络，不能用于验证 mTLS、机器身份、平台端点、跨重启 fencing 或网络断线恢复。
- 不模拟 OPC UA、Modbus TCP 或 MQTT 的握手、认证、订阅、功能码及设备 ACL。协议选择必须等真实设备型号/固件与隔离测试环境明确后再评审。
- 不创建 CA、证书、私钥、Bootstrap Token、Prisma Schema/迁移、生产 API 或数据库记录；不连接真实 PLC/DCS，不开放设备写入。
- 不修改现有业务 Compose、数据库、Keycloak、证书、根 `.env`、Docker 卷或发布安全门禁。

## 4. 命令与验证

新增命令：

- `pnpm run docker:gateway:simulator:config`：仅校验独立 Compose 配置。
- `pnpm run docker:gateway:simulator`：构建并后台启动模拟容器。
- `pnpm run docker:gateway:simulator:logs`：跟随模拟 NDJSON 日志。
- `pnpm run docker:gateway:simulator:stop`：发送 SIGTERM 并等待最多 5 秒。
- `pnpm run docker:gateway:simulator:down`：移除独立模拟项目的容器/编排资源，不删除卷。

`scripts/docker-gateway-simulator.cases.mjs` 检查 Compose 服务数、禁网/无端口/无卷/无秘密、资源与权限约束、Dockerfile 复制白名单、固定 Node 版本、网络导入及 pnpm 命令。该测试是仓库静态契约回归，不能替代 Docker Compose 解析、镜像构建、实际启动、日志或 SIGTERM 实测。

Windows Docker Desktop 实测仍须在本分支执行 Compose config、build/up、日志采样、stop/down，并确认原七服务及数据库状态未变化。

## 5. 阶段状态与后续条件

A9-01 的 Docker 模拟运行配置已确定；真实设备资产、固件、现场地址/端口、目标平台端点和网络拓扑仍未取得，因此 A9-01 现场资产清单未全部关闭。

A9-02 仍需确认企业 CA/PKI 是否存在、CA 所有者、CSR 审批责任、私钥保护能力、证书轮换/撤销和时间同步。当前不创建测试或生产证书，不擅自引入临时 CA。后续如需测试 mTLS，应先单独批准隔离测试 PKI 方案，并确保测试信任材料与生产身份完全隔离。

A9-03 Gateway Registry、A9-04 mTLS/持久化会话、A9-05 协议只读 PoC 和 A9-06 生产准入仍未实现。ADR-0075 保持 Proposed；本 ADR 不授予生产接入、设备写入、发布或部署权限。
