# ADR-0076：Docker 隔离工业协议模拟实验环境

- 状态：Proposed
- 日期：2026-12-02
- 关联需求：FR-010、FR-014、NFR-001、NFR-002、NFR-003、NFR-005、NFR-006
- 关联：[ADR-0002](0002-industrial-io-security.md)、[ADR-0074](0074-gateway-readonly-acquisition-contract.md)、[ADR-0075](0075-gateway-machine-identity-and-trusted-uplink.md)

## 1. 背景与已确认输入

维护者确认 A9 第一批不接入真实 PLC/DCS，先使用模拟器；Gateway 部署环境选择 Docker；优先协议尚未确定。当前仓库 A8 仅有固定 SIMULATION 合成驱动、隔离接收器、回环 SSE 和双框架实验页，尚无真实 OPC UA、Modbus TCP、MQTT 驱动，也没有生产机器身份、证书登记、生产 mTLS 上行或真实设备授权映射。

本 ADR 定义一个可复现、隔离、协议可插拔的实验环境，为后续各协议驱动提供测试对象。Docker 是实验部署载体，不代表 Gateway 已获得生产容器部署、安全加固或现场准入。

## 2. 目标

1. 通过 Docker Compose 启动独立 Gateway 与协议模拟器，模拟器和 Gateway 不合并为同一进程。
2. 以同一组实验 Tag 场景验证连接、读取、质量转换、时间戳、断线、重连、超时、乱序/重复/缺失数据和资源回收。
3. 协议适配器只实现连接、读取、取消、关闭；测试环境不暴露设备写入、远程命令或任意协议透传。
4. 保留统一 Core 采集批次契约，使不同协议模拟器映射到相同 Tag 定义和验收断言。
5. 在协议未确定时保持协议实现、依赖和容器镜像未选型，避免无依据安装库或锁定版本。

## 3. 非目标

- 不连接真实 PLC/DCS、生产网络、云端 Broker 或外部工业服务。
- 不创建生产机器证书、密钥、CA、Bootstrap Token 或正式身份登记。
- 不实现生产 mTLS、Gateway Registry、Prisma Schema/迁移、正式 API 或生产授权映射。
- 不把模拟器、Docker 网络隔离或本地测试证书描述为生产安全证明。
- 不选择 OPC UA、Modbus TCP、MQTT 的优先级、库版本、镜像或许可证。
- 不开放设备写入、控制命令、自动发现或任意目标地址连接。

## 4. 实验环境边界

逻辑结构：

```text
Docker Compose 实验项目（独立于业务/生产部署）
  ├─ protocol-simulator（协议确定后按 profile 启用）
  └─ gateway-under-test（真实协议客户端，仅读）
          │
          └─ 统一采集批次契约
                 └─ 测试接收适配器 / 断言夹具
```

A8 现有本机合成 CLI 和 gateway-lab 不应被误认为上述协议模拟器。实验项目须使用独立 Compose 文件、独立网络和明确的实验命名空间；不得复用业务 Compose 的网络、卷、凭据、数据库或容器服务。

网络与容器默认约束：

- 实验容器只加入专用网络；在模拟器和 Gateway 间只开放该协议 profile 必需的容器内部端口。
- 优先使用 Docker internal network，禁止默认发布到宿主机；如测试确需宿主机访问，只绑定 127.0.0.1，并写明端口用途。
- Gateway 只允许连接配置中固定的模拟器服务名/端口；不接受来自工程 JSON、HTTP 请求或用户输入的任意地址。
- 禁止实验网络访问宿主机管理面、Docker socket、生产网段和公网；如镜像拉取需要公网，仅在启动前由宿主机完成，不授予运行容器通用出站能力。
- 不挂载 Docker socket、宿主机敏感目录、SSH Agent、生产配置或业务数据卷；不传入根目录 .env 或业务凭据。
- 容器以非 root 用户、只读根文件系统、最小 capabilities、no-new-privileges 和资源限制作为目标基线；具体兼容例外须有记录和理由。
- 镜像必须固定版本，进入可复现验收后进一步固定 digest；禁止 latest。镜像来源、许可证、漏洞状态和维护状态须审查。
- 实验数据、日志和证书夹具使用临时目录/卷；清理命令只允许清理实验项目命名空间，不得清理共享 Docker 资源。

以上为 Proposed 安全基线；尚未创建 Compose、镜像、容器或网络。

## 5. 协议模拟器策略

协议保持待决策状态，不预先指定优先项。分别建立独立 profile：

| Profile | 模拟器必须提供 | Gateway 验收重点 |
| --- | --- | --- |
| OPC UA | 可配置节点、数据类型、质量/时间戳、证书信任与会话故障 | Server 证书校验、NodeId 白名单、只读身份、订阅/轮询与重连 |
| Modbus TCP | 可配置寄存器/线圈、异常响应、延迟和连接中断 | 读取功能码白名单、地址/数量边界、异常码、超时及设备负载 |
| MQTT | 本地 Broker、受控 Topic、发布端模拟设备、ACL 夹具 | 只订阅允许 Topic、禁止 Gateway Publish、QoS/保留消息/重连语义 |

这些是模拟器能力要求，不是已选定产品或库。协议选择需根据学习目标、目标行业设备覆盖、模拟器可用性、维护活跃度、许可证、Docker 可复现性和只读验证能力比较后决定。某一协议先通过模拟器，不代表真实设备兼容。

## 5.1 公开候选的初步资料核对（2026-12-02）

以下为公开项目资料初筛，不是已安装、运行或安全审计结论：

| 候选 | 已核实的公开能力 | 主要限制/待核验 | 初步定位 |
| --- | --- | --- | --- |
| umati Sample-Server（OPC UA） | 基于 open62541，提供 Docker 镜像；覆盖 Machine Tool、Woodworking、GMS、Additive Manufacturing 等伴随规范；当前示例只实现客户端读取，写请求被忽略；仓库声明 MPL-2.0。 | 模拟值为伪随机且彼此不保证工艺相关；公开实例允许匿名并包含无安全模式，不能使用公网实例做可信身份验收；须本地隔离并复核镜像 digest/安全策略。 | OPC UA 数据模型与只读客户端学习候选。 |
| PY Modbus Test Suite（Modbus TCP 等） | 基于 pymodbus，提供 Docker Compose 测试套件、多个协议变体及故障注入配置；项目说明固定 pymodbus 版本并通过 smoke suite 管理升级。 | 当前初筛未确认仓库许可证、镜像发布来源与维护承诺；需要审查源码、许可证和具体读写功能码行为。 | Modbus 客户端协议边界、异常帧和故障恢复测试候选。 |
| Eclipse Mosquitto + 自建模拟发布端（MQTT） | Mosquitto 官方 Docker Image 由 Eclipse Foundation 维护；支持 MQTT 5.0/3.1.1/3.1；项目采用 EPL/EDL。 | Mosquitto 本身是 Broker，不是完整设备模拟器；仍需单独确定可复现的模拟发布端、Topic 数据模型及 ACL 测试夹具。 | MQTT Broker/订阅 ACL 基础设施候选。 |
| Cowpoke（多协议） | 项目介绍支持 Modbus TCP、OPC UA、MQTT/Sparkplug B 等多协议模拟；提供 Docker 镜像；采用 AGPL-3.0。 | 同一产品也包含协议客户端写能力、历史、报警及管理面；需评估 AGPL 对项目分发/服务使用的影响，并严格禁用写操作，不能因其宣称模拟器就默认满足本项目只读安全。 | 多协议快速探索候选，不作为默认依赖或首选方案。 |

资料来源：
- [umati/Sample-Server README](https://github.com/umati/Sample-Server)
- [PY Modbus Test Suite](https://github.com/php-modbus/py-modbus-test-suite)
- [Eclipse Mosquitto 官方站点](https://mosquitto.org/) 与 [Docker Official Image](https://hub.docker.com/_/eclipse-mosquitto)
- [Cowpoke 项目说明](https://ohmstead.io/cowpoke/)

**初筛建议：** 若优先验证 OPC UA，umati Sample-Server 值得进入本地镜像/证书/节点只读验证；若优先验证 Modbus，PY Modbus Test Suite 的故障注入覆盖更有吸引力，但必须先核验许可证；若优先验证 MQTT，Mosquitto 适合作为 Broker，设备侧模拟发布端需要单独维护。当前没有足够依据替维护者决定协议优先级，也没有选定任何镜像或依赖。

## 6. 统一场景与数据契约

各协议 profile 复用同一逻辑 Tag 集合，至少覆盖：

- 数值：正常变化、上下限、越界、精度与单位换算。
- 布尔：状态切换、抖动及稳定时间。
- 文本/枚举：未知值、超长值和非法编码拒绝。
- 质量：GOOD、UNCERTAIN、BAD、STALE 的来源映射；未知或不可解释质量必须保守处理。
- 时间：设备源时间、平台接收时间分离；无效、倒退、未来偏差和时钟漂移。
- 顺序：首份完整快照、连续增量、重复、乱序、序列缺口和重连后的新会话快照。
- 故障：连接拒绝、半开连接、读取超时、服务端重启、慢消费者、容器停止和恢复。
- 安全：非白名单 Tag、越权节点/寄存器/Topic、错误凭据、证书错误及写入尝试必须拒绝且无数据副作用。

协议驱动必须把厂商/协议特有数据映射为既有共享 Core 契约；不得由驱动直接写数据库、历史、报警或正式发布指针。拒绝的批次不得推进水位、刷新采样时间或更新 Tag 值。

## 7. A9 分阶段交付

| 阶段 | 交付 | 退出条件 |
| --- | --- | --- |
| A9-01a | Docker 模拟实验架构与网络边界 | ADR 评审；隔离边界、数据流、清理和威胁模型明确 |
| A9-01b | 模拟器/协议对比矩阵 | 每个候选 profile 有官方文档、维护状态、许可证、镜像来源和测试能力证据；维护者选定首个协议 |
| A9-02a | Docker 实验骨架 | 专用 Compose、内部网络、无默认宿主机端口、非 root/只读文件系统/资源限制验证 |
| A9-02b | 首个协议模拟器与只读驱动 PoC | 实际容器互通；读路径通过；写路径不存在或被明确拒绝；异常与资源回收回归通过 |
| A9-03 | 模拟机器身份与可信上行设计验证 | 与 ADR-0075 对齐；明确区分测试身份夹具与生产 PKI，生产方案仍需独立批准 |
| A9-04 | 生产身份、持久化登记和 mTLS | 仅在现场 PKI/部署责任确认、设计评审及独立授权后启动 |
| A9-05 | 真实设备型号级 PoC | 仅在取得设备、隔离现场、厂商手册和书面测试授权后开展 |

A9-01a 只完成设计，不声称 Docker 实验环境已部署。A9-01b 未选协议前，不创建协议专用镜像、依赖或驱动代码。

## 8. 验收要求

- 在干净 Docker 环境可重复启动、检查、停止和清理；清理范围仅限实验项目。
- 运行容器无 Docker socket、业务 .env、生产凭据、宿主敏感目录和不必要权限。
- Gateway 到模拟器之外的目标地址连接失败；模拟器不能主动连接 Gateway 管理接口或宿主机。
- 对协议 profile 验证只读操作集合；负向测试覆盖写入、越权地址/Tag/Topic、畸形帧和资源耗尽。
- 采集批次严格复用共享 Core 契约；重复、乱序、缺口、旧会话和非法数据拒绝无副作用。
- React/Vue 继续消费同一共享 Runtime/Tag 语义；不得创建框架专属数据格式。
- 测试结果记录 Docker Engine/Compose 版本、镜像 digest、Git HEAD、测试数量、失败/跳过和退出码。
- 模拟环境通过不等于生产准入；生产身份、真实数据库、证书撤销、网络隔离和工业现场仍单独验收。

## 9. 待维护者确认

已确认：第一批无真实设备、使用模拟器；Gateway 目标环境 Docker；协议优先级尚未确定。

仍待确认：首个协议的选择依据/优先目标、是否允许在开发机拉取第三方镜像、Docker Engine/Compose 的目标版本范围、是否需要在宿主机暴露仅回环测试端口。未确认前按无公网运行网络、无宿主机端口发布的最严格默认设计。

本 ADR 保持 Proposed。它不授权真实设备连接、生产部署、机器证书创建、设备写入或正式发布。
```
