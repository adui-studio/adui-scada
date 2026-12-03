# ADR-0076：Docker 隔离工业协议模拟实验环境

- 状态：Proposed
- 日期：2026-12-02
- 关联需求：FR-010、FR-014、NFR-001、NFR-002、NFR-003、NFR-005、NFR-006
- 关联：[ADR-0002](0002-industrial-io-security.md)、[ADR-0074](0074-gateway-readonly-acquisition-contract.md)、[ADR-0075](0075-gateway-machine-identity-and-trusted-uplink.md)、[ADR-0077](0077-multiprotocol-gateway-adapter-architecture.md)

## 1. 背景与已确认输入

维护者确认 A9 第一批不接入真实 PLC/DCS，先使用模拟器；Gateway 部署环境为 Docker；首个协议选择 OPC UA，长期目标为可扩展的多协议网关，后续计划支持 Modbus TCP 与 MQTT。当前仓库 A8 仅有固定 SIMULATION 合成驱动、隔离接收器、回环 SSE 和双框架实验页，尚无真实 OPC UA、Modbus TCP、MQTT 驱动，也没有生产机器身份、证书登记、生产 mTLS 上行或真实设备授权映射。

本 ADR 定义一个可复现、隔离、协议可插拔的实验环境，为后续各协议驱动提供测试对象。Docker 是实验部署载体，不代表 Gateway 已获得生产容器部署、安全加固或现场准入。

## 2. 目标

1. 通过 Docker Compose 启动独立 Gateway 与协议模拟器，模拟器和 Gateway 不合并为同一进程。
2. 以同一组实验 Tag 场景验证连接、读取、质量转换、时间戳、断线、重连、超时、乱序/重复/缺失数据和资源回收。
3. 协议适配器只实现连接、读取、取消、关闭；测试环境不暴露设备写入、远程命令或任意协议透传。
4. 保留统一 Core 采集批次契约，使不同协议模拟器映射到相同 Tag 定义和验收断言。
5. 首个协议已确定为 OPC UA；Modbus TCP 与 MQTT 保持后续候选，不提前安装其依赖或实现驱动。OPC UA SDK 与模拟器依赖须先完成固定版本、许可证、Node 兼容性及安全 API 审查，再通过工作区 Catalog/锁文件流程引入。

## 3. 非目标

- 不连接真实 PLC/DCS、生产网络、云端 Broker 或外部工业服务。
- 不创建生产机器证书、密钥、CA、Bootstrap Token 或正式身份登记。
- 不实现生产 mTLS、Gateway Registry、Prisma Schema/迁移、正式 API 或生产授权映射。
- 不把模拟器、Docker 网络隔离或本地测试证书描述为生产安全证明。
- 本阶段不实现 Modbus TCP、MQTT 驱动，不锁定其依赖、镜像或版本；首个 OPC UA PoC 通过后再分别评估。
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

OPC UA 已确定为 A9 首个协议；Modbus TCP、MQTT 作为后续独立 profile，不因首个协议实现而预先选定其依赖。各 profile 的边界如下：

| Profile    | 模拟器必须提供                                        | Gateway 验收重点                                              |
| ---------- | ----------------------------------------------------- | ------------------------------------------------------------- |
| OPC UA     | 可配置节点、数据类型、质量/时间戳、证书信任与会话故障 | Server 证书校验、NodeId 白名单、只读身份、订阅/轮询与重连     |
| Modbus TCP | 可配置寄存器/线圈、异常响应、延迟和连接中断           | 读取功能码白名单、地址/数量边界、异常码、超时及设备负载       |
| MQTT       | 本地 Broker、受控 Topic、发布端模拟设备、ACL 夹具     | 只订阅允许 Topic、禁止 Gateway Publish、QoS/保留消息/重连语义 |

以上是各协议的模拟器能力要求。首个 OPC UA 采用项目自有的确定性只读测试 Server；候选 SDK 为 `node-opcua-server@2.189.0`（MIT，Node.js >=22.13.0），Gateway 客户端候选为 `node-opcua-client@2.189.0`（MIT，Node.js >=22.13.0）。当前仓库 Node.js 24.18.0 满足其声明的最低版本。两个包尚未加入 pnpm Catalog、workspace Manifest 或锁文件，须在实现批次核对 npm 发布元数据、依赖树和许可证后再引入。模拟 Server 只创建固定 NodeId、确定性数据和 CurrentRead 权限，不提供变量 setter；写入测试必须实际得到 BadNotWritable 等拒绝结果。

该受控测试 Server 与 Gateway 使用同一 NodeOPCUA SDK，适合确定性数据、只读权限和生命周期回归，但不能单独证明跨厂商互操作。可选的独立实现互操作候选为 umati Sample-Server（open62541，仓库 MPL-2.0，固定源码评审基线 `6942464bdb7d32ae3bde137964b45042a5e90088`）；它只作为后续 Browse/Read 兼容性烟测，不作为只读安全或证书认证验收环境，具体限制见下一节。任何模拟器通过都不代表真实设备兼容。

## 5.1 公开候选的初步资料核对（2026-12-02）

以下为公开项目资料初筛，不是已安装、运行或安全审计结论：

| 候选                                           | 已核实的公开能力                                                                                                                                             | 主要限制/待核验                                                                                                                                           | 初步定位                                                                               |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| umati Sample-Server（OPC UA）                  | 基于 open62541，提供 Docker 镜像；覆盖 Machine Tool、Woodworking、GMS、Additive Manufacturing 等伴随规范；README 声明写请求被忽略；仓库 LICENSE 为 MPL-2.0。 | 源码启用 AcceptAll、SecurityPolicy None 和匿名访问；证书失败有默认配置回退；部分 NodeSet AccessLevel=3。不得用于只读/证书安全验收。                       | 后续独立实现 Browse/Read 互操作候选。                                                  |
| node-opcua Server/Client（项目自有模拟器候选） | 上游 TypeScript OPC UA SDK；Server/Client 子包清单均为 2.189.0、MIT，Node.js >=22.13.0；Server 文档展示只提供 getter 的只读变量。                            | 与 Gateway 使用同一 SDK，需独立测试写入拒绝；实际 npm 发布包、传递依赖、漏洞与锁文件尚未核验。                                                            | 首个确定性只读模拟器与 Gateway 客户端候选，依赖需经 Windows Catalog/锁文件审查后引入。 |
| PY Modbus Test Suite（Modbus TCP 等）          | 基于 pymodbus，提供 Docker Compose 测试套件、多个协议变体及故障注入配置；项目说明固定 pymodbus 版本并通过 smoke suite 管理升级。                             | 当前初筛未确认仓库许可证、镜像发布来源与维护承诺；需要审查源码、许可证和具体读写功能码行为。                                                              | Modbus 客户端协议边界、异常帧和故障恢复测试候选。                                      |
| Eclipse Mosquitto + 自建模拟发布端（MQTT）     | Mosquitto 官方 Docker Image 由 Eclipse Foundation 维护；支持 MQTT 5.0/3.1.1/3.1；项目采用 EPL/EDL。                                                          | Mosquitto 本身是 Broker，不是完整设备模拟器；仍需单独确定可复现的模拟发布端、Topic 数据模型及 ACL 测试夹具。                                              | MQTT Broker/订阅 ACL 基础设施候选。                                                    |
| Cowpoke（多协议）                              | 项目介绍支持 Modbus TCP、OPC UA、MQTT/Sparkplug B 等多协议模拟；提供 Docker 镜像；采用 AGPL-3.0。                                                            | 同一产品也包含协议客户端写能力、历史、报警及管理面；需评估 AGPL 对项目分发/服务使用的影响，并严格禁用写操作，不能因其宣称模拟器就默认满足本项目只读安全。 | 多协议快速探索候选，不作为默认依赖或首选方案。                                         |

资料来源：

- [node-opcua Server README](https://github.com/node-opcua/node-opcua/blob/master/README.md)
- [node-opcua Server package manifest](https://github.com/node-opcua/node-opcua/blob/master/packages/node-opcua-server/package.json)
- [node-opcua Client package manifest](https://github.com/node-opcua/node-opcua/blob/master/packages/node-opcua-client/package.json)
- [node-opcua Server 创建教程](https://github.com/node-opcua/node-opcua/blob/master/documentation/creating_a_server.md)
- [umati/Sample-Server README](https://github.com/umati/Sample-Server)
- [PY Modbus Test Suite](https://github.com/php-modbus/py-modbus-test-suite)
- [Eclipse Mosquitto 官方站点](https://mosquitto.org/) 与 [Docker Official Image](https://hub.docker.com/_/eclipse-mosquitto)
- [Cowpoke 项目说明](https://ohmstead.io/cowpoke/)

**选型结果：** 首个协议已确定为 OPC UA。主验收模拟器采用项目自有 `node-opcua-server@2.189.0`，Gateway 客户端采用 `node-opcua-client@2.189.0` 作为候选；两者上游清单为 MIT、Node.js >=22.13.0。项目 Node 24.18.0 满足最低版本，但依赖尚未加入 Catalog/Manifest/锁文件。umati Sample-Server 不作为只读安全或证书认证模拟器，只保留为隔离 Browse/Read 互操作候选。Modbus TCP、MQTT 仍是后续协议，待 OPC UA PoC 通过后再独立比较。

## 5.2 首个 OPC UA 模拟器选型与安全审查

### 主验收模拟器：项目自有确定性只读 Server

首个 PoC 使用 `node-opcua-server@2.189.0` 构建项目自有的最小模拟 Server，Gateway 侧使用 `node-opcua-client@2.189.0`。上游仓库 `node-opcua/node-opcua` 的当前 Server/Client 子包清单均声明 MIT 许可证、Node.js >=22.13.0；上游 Server 教程明确演示仅提供 getter 的只读变量。目标项目 Node.js 24.18.0 满足其最低版本。

模拟器固定提供：

- 固定 Namespace URI 和 NodeId 清单，不在运行中自动增加节点。
- 数值、布尔、文本及质量/时间戳场景，数值按确定性序列变化，便于测试可复现。
- Variable 的 AccessLevel/UserAccessLevel 明确为 CurrentRead，不注册 setter；对 Write 请求执行真实协议负向测试，断言服务端拒绝且值不变化。
- OPC UA Server/Client 连接应显式配置实验安全策略和信任材料；测试证书只用于本地实验，绝不复用生产凭据。若为初期协议帧联通临时启用 SecurityPolicy None，必须使用独立实验 profile、仅限 internal 网络，并明确不构成安全验收。
- 提供正常、BAD/UNCERTAIN、时间戳缺失/异常、延迟和断线故障场景；通过显式实验控制参数切换，不提供任意命令执行接口。

SDK 2.189.0 是当前公开源码清单中核对到的版本，不表示已经加入项目依赖。实际安装前须检查 npm 发布元数据、传递依赖、许可证、漏洞和 Node 24 兼容性，并由 Windows pnpm 12.23.0 更新 Catalog/锁文件；禁止手工编造锁文件条目。

### 独立实现兼容性候选：umati Sample-Server

已核对上游 `umati/Sample-Server` 的 README、Dockerfile、`configuration.docker.json`、`SampleServer.cpp`、`UmatiServerLib/OpcUaKeys.cpp` 和相关 NodeSet：

- README 说明该项目基于 open62541，提供 Machine Tool、Woodworking、GMS、Additive Manufacturing 等 Companion Specification 示例；其模拟值为伪随机且不保证工艺相关，并声明客户端写请求会被忽略。
- 仓库 LICENSE 为 MPL-2.0（个别源文件头另有 MIT 声明）；Dockerfile 使用 Alpine 多阶段构建、运行时 `sampleserver` 非 root 用户并暴露 4840。
- 当前 Docker 配置引用 ServerCert、ServerKey 和 TrustedClients；但源码在证书加载失败时尝试生成并写入密钥，生成/存储失败后会回退到 `UA_ServerConfig_setDefault`。源码还调用 `UA_CertificateVerification_AcceptAll`、添加 SecurityPolicy None，并将匿名访问作为默认 AccessControl 参数。
- 已检查的 NodeSet 中存在 `AccessLevel="3"`（读/写位均设置）的变量。README 的“写请求忽略”描述不足以证明 OPC UA 服务端对 Write 返回拒绝。

因此该镜像**不得**用于证明只读权限、客户端证书信任、mTLS 或生产安全；不得暴露宿主机端口或连接公网。若后续采用，只能在隔离网络中作为独立 open62541 实现的 Browse/Read 互操作烟测，且必须先固定镜像 digest、核对实际配置和运行行为。首个只读验收仍以项目自有 CurrentRead 模拟 Server 为准。

### 安全配置分层

OPC UA SecureChannel/Session 的服务器证书与客户端证书属于 Gateway 到设备模拟器的协议安全；Gateway 到 ADui 平台的机器身份与 mTLS 属于 ADR-0075 的另一条链路。两者必须使用不同的实验材料和独立信任边界，不共享证书、私钥或授权语义。初始 Docker profile 不发布 OPC UA 端口到宿主机；若需验证安全策略，应另设仅实验使用的证书挂载和信任目录，不把 SecurityPolicy None 当作生产配置。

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

| 阶段   | 交付                            | 退出条件                                                                                                |
| ------ | ------------------------------- | ------------------------------------------------------------------------------------------------------- |
| A9-01a | Docker 模拟实验架构与网络边界   | ADR 评审；隔离边界、数据流、清理和威胁模型明确                                                          |
| A9-01b | OPC UA SDK/模拟器选型与安全审查 | 固定 node-opcua Server/Client 版本、许可证、Node 兼容性、只读权限及测试证据；umati 仅作为受限互操作候选 |
| A9-02a | Docker OPC UA 实验骨架          | 独立 simulator/gateway 服务、internal 网络、无宿主机端口、非 root/最小权限/资源限制验证                 |
| A9-02b | OPC UA 只读驱动 PoC             | 实际容器互通；固定 NodeId Read 通过；Write 被服务端拒绝；质量/时间/取消/超时/重连与资源回收回归通过     |
| A9-03  | 多协议通用运行器抽取            | 与 ADR-0077 对齐；保留 A8 合成入口兼容，运行器不依赖协议 SDK                                            |
| A9-04  | 第二协议适配器准备              | 比较 Modbus TCP 与 MQTT 的设备覆盖、只读边界、SDK/模拟器和许可证，再由维护者决定后续顺序                |
| A9-05  | 生产身份、持久化登记和 mTLS     | 仅在 ADR-0075 的现场输入、PKI 责任、设计评审及独立授权后启动；真实设备 PoC 另行审批                     |

A9-01a 只完成设计，不声称 Docker 实验环境已部署。A9-01b 的 SDK/许可证/依赖审查尚未完成；在 Windows 通过 Catalog/锁文件流程前，不安装协议依赖或创建协议驱动。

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

已确认：第一批无真实设备、使用模拟器；Gateway 目标环境 Docker；首个协议为 OPC UA；长期目标为多协议网关。

仍待确认：是否允许开发机拉取并运行第三方互操作镜像、Docker Engine/Compose 目标版本范围、是否需要仅回环宿主端口、实验 OPC UA 安全策略和测试证书生命周期。首个项目自有模拟器使用 node-opcua Server/Client 2.189.0 作为待锁定候选；在 Windows 完成依赖/锁文件审查及 Docker 验证前不视为已安装或已选定最终版本。未确认前按无公网运行网络、无宿主机端口发布的最严格默认设计。

本 ADR 保持 Proposed。它不授权真实设备连接、生产部署、机器证书创建、设备写入或正式发布。

## 2026-12-02 · A9-02 夹具候选进展

PR #266 设计静态验收通过并合入上游设计分支。当前新 Draft 已有独立 `apps/opcua-simulator` 的确定性数据夹具、原生 7 项回归及 Server/Client 2.189.0 Catalog/Manifest 候选声明。前文关于未添加依赖的记录为设计时点；当前尚未生成锁文件、安装 SDK 或创建真实 OPC UA Server/Client、Compose 与容器。夹具中的 CurrentRead 字符串不是协议权限实测。先完成真实锁文件解析、依赖/许可证/漏洞审查及冻结安装，再进入实际协议实现；ADR 状态仍为 Proposed。

## 2026-12-02 · SDK 已锁定及真实协议回环候选

维护者已使用 pnpm 12.23.0 生成实际锁文件并完成 SDK 安装，供应链 755/755 通过，生产依赖审计未发现已知漏洞；夹具 7/7、Vite+ 454 个文件零警告错误。当前候选 SDK Server/Client 均锁定 2.189.0；完整传递许可证审查仍须完善。前文未安装/未锁定记载仅为历史设计时点。

先以固定回环 Server 和独立真实 Client 测试建立协议行为证据，再切换至 Docker internal 网络。首批明确选择 None/匿名回环实验，限制端点和资源、禁用对外发现注册、无用户密码和任意设备地址；仅四自定义节点 CurrentRead 双权限及无 setter。私有进程 IPC 用于确定性采样推进/停止，非工业协议 Method。两端临时 PKI 目录分离，未创建生产证书。真实 Read/Write 测试已编写但协作环境缺失 SDK，尚未通过；SDK 对缺失源时间的补齐行为、标准节点权限、证书策略、容器网络隔离及生产准入仍待后续独立验证。ADR 保持 Proposed。

## 2026-12-03 · A9-02b 回环协议验收与 A9-02c Docker 候选

维护者 Windows 已在前一提交通过本机 OPC UA Server/Client 真实协议专项 1/1，含四节点读取、八项 CurrentRead 属性、四次 Write 拒绝、写后值/质量不变、未知 NodeId、质量循环和正常退出。后续 Server 显式设置 `minimumSamplingInterval: 1000`，消除初次运行观察到的四条 W30 警告。

新增独立 Docker 实验文件：`Dockerfile.opcua-lab`、`compose.opcua-lab.yaml`、`opcua-lab.env` 和 `scripts/docker-opcua-lab.mjs`。实验仅包含 OPC UA 模拟器和一次性 Gateway，Docker internal 网络、无宿主端口/卷/秘密/Docker Socket，非 root、只读根文件系统、临时目录、最小 capabilities、资源限制；固定 Node 镜像索引摘要：build `node:24.18.0-bookworm@sha256:5711a0d445a1af54af9589066c646df387d1831a608226f4cd694fc59e745059`，runtime `node:24.18.0-bookworm-slim@sha256:6f7b03f7c2c8e2e784dcf9295400527b9b1270fd37b7e9a7285cf83b6951452d`（[官方 build 镜像摘要](https://hub.docker.com/layers/library/node/24.18.0-bookworm/images/sha256:5711a0d445a1af54af9589066c646df387d1831a608226f4cd694fc59e745059)、[官方 runtime 镜像摘要](https://hub.docker.com/layers/library/node/24.18.0-bookworm-slim/images/sha256:6f7b03f7c2c8e2e784dcf9295400527b9b1270fd37b7e9a7285cf83b6951452d)）。运行 `pnpm run docker:opcua:lab`，成功后自动清理本实验容器/网络；失败保留现场，使用 status/logs 检查，确认后显式 down。该实验未实际执行前不能宣称容器互通通过。

`apps/gateway/package.json` 新增 node-opcua-client 直接依赖，必须先更新锁文件再进行冻结安装。新 Gateway Driver/Runner 的 Windows 类型、协议回归和 Docker 专项尚待执行。

## 2026-12-03 · A9-02b / A9-03 Docker 与 Gateway 代码候选

Server 由两个固定入口显式传入 `local` / `docker` transport profile：本机测试仅绑定 127.0.0.1:14840；Docker 长驻入口显式传入 `docker`，容器内部监听 0.0.0.0:4840 并通告固定 Compose 服务名 `opcua-simulator`。Server 不读取环境变量，Dockerfile 不注入可改变监听范围的传输变量；未知 profile fail-closed。MinimumSamplingInterval 明确设置为 1000ms。Dockerfile 使用官方 Node 24.18.0 build/runtime 镜像索引摘要，pnpm 12.23.0，生产依赖筛选为 Gateway 与模拟器两个 workspace；Compose 仅启动两容器，internal 网络、无宿主端口/卷/秘密/Docker Socket，非 root、只读根文件系统、capabilities 全部丢弃、no-new-privileges、资源限制。运行脚本只允许 Windows 本机 Docker Desktop Linux Engine，预检独立项目资源；失败保留现场，成功仅删除本实验容器和网络，保留镜像，不执行卷清理。

A9-03 新增 OPC UA Gateway 固定 profile 只读驱动与 Docker Runner，Driver 不接受外部 URL/NodeId/映射、不提供写方法，Runner 只产生 SIMULATION 批次且不向平台上行。Gateway 工作区新增 node-opcua-client 直接依赖，pnpm-lock.yaml 尚待维护者更新。Windows TypeScript、扩展协议测试和 Docker 镜像构建/容器互通仍未验收；ADR 保持 Proposed。

## 2026-12-03 · Docker Desktop Context 预检与脱敏诊断修正

维护者在 PR #267 提供的 Windows 日志显示：`docker ps -a` 可正常列出既有业务容器，但 OPC UA 实验 `run/status/logs` 均被旧 Runner 的统一 catch 转成同一句错误；日志没有提供实际 Context、命名管道或 Compose 失败阶段，因此不能断言真实根因是某个环境变量。源码审查确认旧 Runner 将 `DOCKER_CONTEXT`/`DOCKER_CONFIG` 一概拒绝，并吞掉预检阶段异常。

修正后的连接选择遵循 Docker CLI 优先级：优先读取 `DOCKER_CONTEXT`，否则读取 `DOCKER_HOST`，否则使用默认 Context；`DOCKER_CONFIG` 允许参与 CLI 配置读取。任何选择最终都必须解析到固定的 Windows 本机 Docker Desktop Linux 命名管道端点，远程 TCP/SSH 仍拒绝。后续命令使用已核验的显式 `--host`，剥离连接覆盖变量。预检失败仅报告固定阶段、退出码和安全系统错误码，不输出原始 Docker 输出、配置路径或凭据。

新增 Node 回归覆盖 Context 选择、DOCKER_CONFIG、DOCKER_HOST 本机/远程边界和诊断脱敏；本次修改尚待维护者 Windows Vite+、Node 静态测试及真实 Docker Engine 复验。未改变 internal 网络、无宿主端口/卷/秘密、非 root、只读根文件系统、资源限制、失败保留现场和成功后仅清理本实验容器/网络的边界。

## 2026-12-03 · Docker Compose V2/V5 版本兼容

旧 Runner 只匹配 `Docker Compose version v?2.`，维护者在 Windows 执行 `docker:opcua:lab:status` 时因此收到 V2 版本检查失败。子进程退出码已通过，但未保留原始版本输出，故实际安装版本未确认。

Docker 官方 Compose 历史说明 V5 与 V2 使用相同 CLI/Compose Specification 且功能等价；版本查询支持 `docker compose version --short`。Runner 现改为读取短版本号，仅接受 SemVer 形式的 2.x.y 或 5.x.y（可带 `v`、预发布和构建元数据），明确拒绝其他主版本及非版本输出。此修正不改变 Docker Engine/本机端点白名单、Compose 配置、internal 网络、容器权限或资源清理边界。

官方依据：[Compose 历史与版本策略](https://docs.docker.com/compose/intro/history/)；[docker compose version 命令](https://docs.docker.com/reference/cli/docker/compose/version/)。新增 11 项 Node 专项和 Windows/Docker 实机复验仍待维护者执行。

## 2026-12-03 · A9-03 Windows Docker OPC UA 真实运行验收通过

维护者在 PR #267 HEAD `4f23b0ea05eae1766be9b7a02cbf34b67b5974dd` 完成增量代码门禁：Docker Runner Node 测试 16/16；本机 OPC UA Server/Client 与 Gateway Adapter 真实协议专项 1/1；Gateway TypeScript 检查通过；Vite+ 637 个文件格式正确、463 个受检文件零警告/Lint/TypeScript 错误；中文文案 492 个文件、Markdown 105 份和 `git diff --check` 通过。

实际 Docker 环境：Engine 29.10.1、Compose 5.8.1。执行前 `docker:opcua:lab:status` 无实验容器/服务残留。两个镜像构建成功，独立 internal 网络与 Simulator/Gateway 容器启动成功；Simulator 健康，Gateway 通过固定 Docker profile 与 `opcua-simulator:4840` 建立真实 OPC UA Client 连接。Gateway 完成 18 次只读 Read、每次读取四个固定 Tag，共 72 个样本；液位样本实际覆盖 GOOD、UNCERTAIN、BAD，未知节点保持 BAD/null，BAD 液位值及源时间均为 null，GOOD/UNCERTAIN SourceTimestamp 持续递增。最终日志汇总 `status=PASS`、`readCount=18`、`sampleCount=72`，与 Runner 读取的容器日志一致。

Gateway 和 Simulator 均以退出码 0 正常结束；Runner 在证据核验通过后执行本实验 `compose down --remove-orphans`，两个容器和 internal 网络全部移除，两个镜像保留，未创建持久化卷。Simulator 日志出现就绪/正常停止信息，未观察到先前的 W27 固定服务名 SAN 警告；Docker profile 的 SAN 启动检查已通过。

本结果关闭 A9-03 的本机非生产 OPC UA Docker 实验验收，不代表生产 OPC UA 证书信任或客户端身份认证。SecurityPolicy None/匿名仍只用于 internal 隔离实验；不连接 PLC/DCS，不开放 Write/Call/Publish，不接入 NestJS、数据库或生产可信上行。ADR-0076 保持 Proposed，生产机器身份、mTLS、现场网络和运维准入另行评审。
