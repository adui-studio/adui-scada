# 工业协议接入路线与竞品对照

- 日期：2026-12-05
- 状态：研发候选路线；不改变生产准入
- 关联：[ADR-0077](adr/0077-multiprotocol-gateway-adapter-architecture.md)、[ADR-0079](adr/0079-mqtt-readonly-adapter-poc.md)

> 研发路线治理：项目总路线、阶段编号、执行顺序及变更审批以 [ROADMAP.md](ROADMAP.md) 为准。本文件保留工业协议技术子路线、候选及历史证据。历史 A9-15（HTTP / REST）、A9-16（MC / SLMP）与维护者原计划存在编号冲突，按总路线登记处理；不得继续占用或覆盖原任务编号，不改写历史验收，不由本文件擅自恢复暂停事项或改变生产门禁。

## 历史竞品证据（Voltrus v0.54.0 / 2026-12-04）

维护者提供 [Voltrus SCADA](https://github.com/VoltrusID/voltrus-scada)。基准为 v0.54.0、2026-12-04 提交 67155b71e382f5d8975f547ed377fd19321ffb1b。核对其 [README](https://github.com/VoltrusID/voltrus-scada/blob/67155b71e382f5d8975f547ed377fd19321ffb1b/README.md)、[Cargo.toml](https://github.com/VoltrusID/voltrus-scada/blob/67155b71e382f5d8975f547ed377fd19321ffb1b/Cargo.toml) 及固定提交 src 中 modbus、opcua.rs、s7、ethernet_ip、dnp3、bacnet、mqtt_broker、asset/snmp 实现目录。其采用 Rust 单二进制、React、SQLite，驱动通过 Cargo feature 编译。以下为竞品自述及源码静态核对，未独立运行，不等于生产成熟度验证。

| 接入类别    | Voltrus 当前说明                 | ADui 当前证据                                   |
| ----------- | -------------------------------- | ----------------------------------------------- |
| Modbus TCP  | 轮询、批量读取及写入             | A9-05 本机模拟只读验收                          |
| OPC UA      | 订阅读写                         | A9-03 本机模拟只读验收                          |
| MQTT        | 内嵌 Broker                      | 接收契约 Windows 验收；外部 Broker 订阅装配候选 |
| Siemens S7  | 模拟器验证                       | 未实现                                          |
| EtherNet/IP | CIP 非连接消息；未真实控制器验证 | 未实现                                          |
| DNP3        | Beta；模拟器验证                 | 未实现                                          |
| BACnet/IP   | 实验性；未支持 COV、分段         | 未实现                                          |
| SNMP        | 网络资产发现                     | 未实现                                          |

竞品 Core 为 AGPL-3.0-or-later，Enterprise 为独立非开源许可。仅对照功能与架构思想；不复制其实现、资源或依赖锁文件。新增自有驱动依赖许可证另行审阅。

## 2026-12-09 · Voltrus SCADA v0.55.2 最新竞品核查

本次基于 Voltrus 仓库 `main` 的固定提交 `0d83c33402e689ffdc0272f3bb106de33c528db2`（提交时间 2026-12-08T00:12:02Z），核对 README、Cargo.toml、源码树、协议驱动、API 路由及 IEC 104 文档。竞品自述成熟度与源码存在情况分别记录；**本次仅静态审阅公开源码，没有构建、部署、连接设备或独立复测，不将竞品声明等同于现场兼容性证明。**

| 协议 / 接入                                        | Voltrus v0.55.2 源码及公开状态                                                                                                                                                                 | ADui SCADA 当前证据（以本仓库验收为准）                                                       |
| -------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Modbus TCP                                         | README 标为 Production；批量读取、重连、类型/字节序处理及命令队列写入和读回；`src/modbus/`                                                                                                     | 固定 Local / Docker 只读实验，未达到竞品所述生产读写能力                                      |
| OPC UA                                             | 订阅读取、会话、证书信任和写入；`src/opcua.rs`                                                                                                                                                 | 固定实验环境只读；真实现场订阅与证书闭环未完成                                                |
| Siemens S7                                         | PDU 分片读取、类型化写入；README 明确仅经内置模拟器测试，未验证真实 PLC；`src/s7/`                                                                                                             | 固定本机实验范围，未验证真实 PLC                                                              |
| EtherNet/IP                                        | CIP 非连接消息读取/写入；README 明确未验证真实控制器；`src/ethernet_ip/`                                                                                                                       | 固定本机实验范围，未验证真实控制器                                                            |
| DNP3                                               | README 标为 Beta；Integrity / Event Poll、Unsolicited、SBO / Direct Operate、时钟同步；`src/dnp3/`                                                                                             | 当前已有离线协议实验，不等于真实 Master / Outstation 互操作                                   |
| BACnet/IP                                          | README 标为 Experimental；ReadPropertyMultiple / WriteProperty；未支持 COV 与分段；`src/bacnet/`                                                                                               | 当前已有固定本机只读实验，不等于完整 BACnet 客户端                                            |
| IEC 60870-5-104                                    | 有实际 Master 驱动、GI、遥测/遥信、SOE、命令 API 与文档；`src/iec104/`、`src/api/iec104_devices.rs`、`docs/iec104.md`。README 的核心协议摘要未完整列出该能力；文档仍注明缺少 TLS、Web 配置页等 | 未实现 IEC 104 驱动；不得与 IEC 61850 MMS 混为一谈                                            |
| MQTT                                               | 内嵌 Broker、客户端/Topic 监控与管理 API；`src/mqtt_broker/`。这是 Broker 能力，不等于独立的通用 MQTT 设备驱动                                                                                 | 已有受限 MQTT 接收实验与 Broker 风险评审；实际生产 Broker 取证仍按既有决定暂缓                |
| SNMP                                               | 资产发现使用 SNMPv2c；`src/asset/snmp/client.rs` 使用 `SyncSession` 查询 sysDescr / sysName / sysUpTime。未发现 SNMPv3 采集驱动                                                                | SNMPv3 离线 USM 报文实验；A9-14d 真实网络采集待开发                                           |
| Modbus RTU                                         | 在该固定源码树及 Cargo Feature 中未发现真实串口 RTU 驱动；Modbus 依赖仅启用 TCP / TCP Server 特性                                                                                              | 已有离线 RTU 报文与共享 Host 实验；A9-14c 真实串口待开发                                      |
| IEC 61850 MMS                                      | 有后续客户端设计草案 `docs/specs/iec104-driver.md`，文档明确写明尚未实现；未发现实际 MMS 驱动                                                                                                  | 已有离线 MMS PDU 子集；A9-14e 真实关联待开发                                                  |
| HTTP / REST 设备采集                               | 未发现作为工业设备协议的通用 HTTP / REST 驱动                                                                                                                                                  | 固定本机只读 GET 实验                                                                         |
| MC / SLMP、Omron FINS、Beckhoff ADS、FOCAS、OPC DA | 在本次核查的 Voltrus 固定源码树中未发现对应驱动                                                                                                                                                | ADui 已有 MC / FINS 固定本机只读实验；ADS PR #303 待验收；FOCAS / OPC DA PR #304 仍为评审候选 |

### 竞品架构与产品能力观察

- Voltrus 是 Rust 单二进制 + React Web Client，数据存储以 SQLite 为主；协议通过 Cargo Feature 编译进发行二进制。ADui 继续采用 TypeScript Monorepo、独立 Gateway、NestJS、PostgreSQL 及 Vue / React 共享 Core，不因竞品实现语言改变本项目技术架构。
- Voltrus README 还列出设备模板（Modbus 可关联更新）、协议流量诊断、报警、Historian、Faceplate、流程自动化、MCP、AI Copilot、项目 YAML 导入导出及轻量部署。这些作为产品差距研究素材，不自动转化为新增研发阶段或当前任务。
- 竞品 README 自述 Core 为 AGPL-3.0-or-later，Enterprise Add-on 使用独立的 Voltrus Enterprise License。仅研究公开功能、接口与架构思想；不复制实现、资源、代码或依赖锁文件。
- 关键区分：SNMPv2c 资产发现 ≠ SNMPv3 采集；内嵌 MQTT Broker ≠ MQTT 设备驱动；IEC 104 ≠ IEC 61850 MMS；固定模拟器通过 ≠ 真实设备兼容；竞品 README 的成熟度标签 ≠ 本项目验收证据。

### 固定来源

- [Voltrus README @ 0d83c334](https://github.com/VoltrusID/voltrus-scada/blob/0d83c33402e689ffdc0272f3bb106de33c528db2/README.md)
- [Cargo.toml @ 0d83c334](https://github.com/VoltrusID/voltrus-scada/blob/0d83c33402e689ffdc0272f3bb106de33c528db2/Cargo.toml)
- [Modbus](https://github.com/VoltrusID/voltrus-scada/tree/0d83c33402e689ffdc0272f3bb106de33c528db2/src/modbus) · [OPC UA](https://github.com/VoltrusID/voltrus-scada/blob/0d83c33402e689ffdc0272f3bb106de33c528db2/src/opcua.rs) · [S7](https://github.com/VoltrusID/voltrus-scada/tree/0d83c33402e689ffdc0272f3bb106de33c528db2/src/s7) · [EtherNet/IP](https://github.com/VoltrusID/voltrus-scada/tree/0d83c33402e689ffdc0272f3bb106de33c528db2/src/ethernet_ip)
- [DNP3](https://github.com/VoltrusID/voltrus-scada/tree/0d83c33402e689ffdc0272f3bb106de33c528db2/src/dnp3) · [BACnet](https://github.com/VoltrusID/voltrus-scada/tree/0d83c33402e689ffdc0272f3bb106de33c528db2/src/bacnet) · [IEC 104](https://github.com/VoltrusID/voltrus-scada/tree/0d83c33402e689ffdc0272f3bb106de33c528db2/src/iec104) · [IEC 104 使用说明](https://github.com/VoltrusID/voltrus-scada/blob/0d83c33402e689ffdc0272f3bb106de33c528db2/docs/iec104.md)
- [SNMPv2c 资产查询](https://github.com/VoltrusID/voltrus-scada/blob/0d83c33402e689ffdc0272f3bb106de33c528db2/src/asset/snmp/client.rs) · [IEC 61850 后续设计草案](https://github.com/VoltrusID/voltrus-scada/blob/0d83c33402e689ffdc0272f3bb106de33c528db2/docs/specs/iec104-driver.md)

本次更新只刷新竞品证据，不改变 A9 阶段编号、既定执行顺序、Sparkplug 暂缓决定或任何生产安全门禁。后续开发仍按 [ROADMAP.md](ROADMAP.md) 的既定路线执行；当前下一项仍为 A9-14c · Modbus RTU 真实串口。

## 面向矿山及工业现场的优先级候选

| 优先级 | 协议或接入方式  | 应用与待评审的只读边界                                       |
| ------ | --------------- | ------------------------------------------------------------ |
| P0     | OPC UA          | 现有固定 Read；后续受控订阅、证书及节点映射                  |
| P0     | Modbus TCP      | 现有 FC01–04；后续设备模板、批量读取、类型和字节序           |
| P0     | MQTT            | 外部 Broker、固定 Topic 与受控订阅；不提供 Publish           |
| P1     | Siemens S7      | 西门子 PLC；授权地址读取，不改变 PLC 保护                    |
| P1     | EtherNet/IP     | 罗克韦尔 PLC；受授权 CIP 显式读取，不开放通用服务码          |
| P1     | Modbus RTU      | 串口仪表；评审隔离串口或受控串口网关                         |
| P1     | SNMP v3         | 工业交换机等设备；批准主机和 OID 的 GET，不默认扫描或 SET    |
| P2     | IEC 60870-5-104 | 电力遥测；限定数据接收，控制及设点拒绝                       |
| P2     | IEC 61850       | 智能变电站；先限定 MMS 读或报告接收，不提供控制或 GOOSE 发布 |
| P2     | DNP3            | 电力及远程遥测；只读数据和事件，不开放操作命令               |
| P2     | BACnet/IP       | 暖通及辅助系统；批准对象属性读取，不开放广播发现或写入       |
| P2     | HTTP / REST     | 受控只读 API；端点白名单、响应限制及 SSRF 防护               |

以上 12 类为长期候选，不是 V1 已实现或承诺的协议数量。实际顺序按现场设备需求、可维护依赖、测试设备和安全评审调整。Sparkplug B 是 MQTT 上的工业数据规范，独立评估数据语义，不重复计为新传输协议。

## 2026-12-08 · A9-19 FANUC FOCAS SDK 评审候选

参见 [ADR-0082](adr/0082-focas-external-sdk-adapter.md)。已核查 Windows 厂商产品资料及 Linux 历史库记录；当前 SDK、对应许可及实际设备证据仍缺失。提议独立 SDK 桥接共享只读网关，不伪造线路报文，不增加协议注册或模板数量；暂不阻塞其他工业协议研发。

## 2026-12-08 · A9-20 OPC DA 与后续 MTConnect

[ADR-0083](adr/0083-opc-da-windows-bridge.md) 提议 Windows 独立只读 COM 采集桥，已核对 OPC Foundation 公开质量映射和 TitaniumAS 固定源码，实际 SDK、模拟器、只读权限与 COM 互操作未取得。与 FOCAS 同一原生 SDK 评审 PR 集中交付，不新增协议标识或模板。

维护者已同意纳入 MTConnect，提议优先安排为下一可跨平台实施候选，不替代或宣称支持 FOCAS、OPC DA。[MTConnect 官方站](https://mtconnect.org/) 与 [2.3 REST 模型](https://model.mtconnect.org/Version2.3/Fundamentals/MTConnectProtocol/RESTProtocol/) 支持 HTTP 只读获取结构化数据；候选固定 GET /current、设备及 dataItemId 白名单、源时间、instanceId/sequence 与 UNAVAILABLE 映射。须先核对目标版本的 XML 模型、受维护解析器的许可证和实体/DTD/资源上限、实际参考 Agent 或独立标准夹具；不以自造 JSON 冒充 MTConnect，不预选依赖。不阻塞 PROFINET/EtherCAT 后续可行性评审。

## 实施策略

保留 TypeScript、NestJS、React/Vue 共享 Core 与独立 Gateway。复用静态 Registry、协议独立映射、共享 Runner/Host、质量与时间模型；不让协议地址进入 Core 或浏览器，不引入动态插件或任意网络目标。先完成现有三协议闭环与独立生产可信身份安全阶段，之后优先评审 S7 和 EtherNet/IP，再评估串口、网络设备和行业电力协议。候选 SDK 必须核对固定版本、许可证、漏洞、类型声明、读取 API、取消/超时/资源回收和真实模拟器；不为增加数量自研完整协议栈或未经评审引入原生服务。性能优化依据实际吞吐、延迟和资源占用，不因竞品 Rust 实现重写现有架构。

竞品另有设备模板、协议诊断、质量可视化、报警、历史趋势及轻量部署，可作后续产品需求评审参考；不直接引入竞品设备控制、内嵌 Broker 或自动网络扫描。

## 2026-12-05 · A9-06e1 验收与 A9-06e2 候选

联合 Gateway 装配 Windows 8/8、综合 Gateway 94 通过/2 跳过/0 失败、Gateway 类型及 Vite+ 零警告通过。A9-06e2 首批六服务三隔离网络、联合 Gateway 镜像目标及只读预检候选已准备，尚未建立真实联合运行证据。生产身份阶段与后续协议扩展边界不变。

## 2026-12-05 · A9-06e2b 联合停止态准备候选

联合编排实际只读预检及六镜像准备通过。当前为六容器三网络停止态创建、身份核验和回收候选；未运行真实联合 ACL/采集，后续 A9-06e3 与 A9-07 顺序不变。

## 2026-12-05 · A9-06e2 验收关闭与 A9-06e3a 联合 ACL 单次实验候选

A9-06e2 联合停止态实机验收已通过。A9-06e3a 独立 ACL 单次实验候选已接入联合编排，限定 Broker 与 ACL 探针；正式 Windows ACL 待验收。A9-06e3b/c 三协议采集、运行时转发及故障隔离，以及 A9-07 生产可信身份及后续协议扩展仍待开发。

## 2026-12-05 · A9-06e3a 实机验收关闭与 A9-06e3b 联合采集候选

A9-06e3a 实机联合 ACL 关闭，A9-06e3b 同会话 ACL、三协议正常采集及外部日志复核候选已准备；真实联合采集尚待验收，A9-06e3c 故障注入和 A9-07 生产可信上行顺序不变。

## 2026-12-05 · A9-06e3b 实机日志复核未通过及 E-224 诊断候选

A9-06e3b Windows 替身及正式质量检查通过，真实联合采集在日志复核阶段退出 1；E-224 候选仅补齐脱敏诊断，尚未确定实际根因或取得 54 批独立证据。A9-06e3c 和 A9-07 继续等待真实联合采集验收，不改变协议扩展路线。

## 2026-12-05 · A9-06e3b E-224 关闭与 E-225 证据通道隔离候选

A9-06e3b 实机日志复核仍拒绝（59 行、预期 58 行），E-224 脱敏诊断关闭；E-225 候选为联合 Gateway 专用 fd 3 证据通道及非 TTY 核验，须重新构建联合 Gateway 并复验完整三协议闭环。A9-06e3c 和 A9-07 不提前开始。

## 2026-12-07 · A9-06e3b 实机验收关闭与 A9-06e3c1 独立连接故障证据候选

E-225 与 A9-06e3b 正常三协议联合采集按真实 54/216/12/3 证据关闭。A9-06e3c1 独立连接故障证据候选已准备，Windows 定向回归待验收。A9-06e3c2 独立真实连接故障，A9-06e3c3 采集中途断线，A9-06e3c4 异常退出与恢复，A9-07 生产可信身份及上行依次开发，生产门禁不变。

## 2026-12-07 · A9-06e3c1 验收关闭与 A9-06e3c2 连接故障会话候选

维护者 Windows 从 f05fd92e 快进至 622df4e0：Gateway 联合装配 12/12（291.1659ms）、外部证据 16/16（224.5747ms），累计 28/28，零失败、取消、跳过。Core 构建、Gateway 类型、中文 577 文件、Vite+ 725 个格式文件及 542 个受检文件零警告错误、109 份 Markdown、Git 差异通过。七文件格式提交 b9a8a020b95ef10c186dad374e6d372ac743413f 已推送并核实。A9-06e3c1 按增量证据关闭，不代表真实故障注入已通过。

A9-06e3c2 固定真实连接故障入口候选已准备，三次实机故障尚待验证。A9-06e3c3 采集中途断线、A9-06e3c4 异常退出与恢复、A9-07 生产可信身份及上行继续顺序开发，生产准入不变。

## 2026-12-07 · A9-06e3c2 实机关闭与 A9-06e3c3a 中途读故障证据候选

维护者 Windows 从 b9a8a020 快进至 37bc8299：联合预检 11/11、生命周期 30/30、外部证据 16/16，累计 57/57，零失败、取消、跳过；Core 构建、Gateway 类型、共享配置 11 个 TSConfig 消费端、中文 578 文件、Vite+ 726 个格式文件/543 个受检文件零警告错误、Markdown 109 份、Git 差异检查通过。四文件格式提交 d6e433189d89eed524ade137fc0633393ff68b2b 已推送并核对远端。固定目标联合 Gateway 镜像实际重新构建成功（22/22，59.7 秒），其余镜像复用。OPC UA、Modbus TCP、MQTT 三次连接故障实验分别返回 MULTIPROTOCOL_CONNECT_FAULT_PASS，宿主退出 0、Gateway 退出 1、故障来源 CONNECT_FAILED 且零批，其余两来源各 18 批/72 样本；每次 36 批/144 样本/8 Tag/2 会话，同次 ACL、探针移除、运行时隔离及转发、故障服务正常停止、资源/秘密回收均确认。MQTT 发布端未启动、退出码 null。A9-06e3c2 与 E-226 的正式配置检查待复验项按证据关闭；未独立重跑 E-226 非法配置变体，不将配置正常通过等同于新的负向测试。

A9-06e3c3a 仅实现内部 READ_FAILURE 证据契约，不接通真实故障 CLI、宿主故障动作或新的 Docker 启动权限。Gateway finish 显式选择场景，既有 CONNECT_FAILURE 默认及正常采集契约不变；指定故障来源必须已有一至十七个连续合法实际交付批次、READ_FAILED 或 READ_TIMEOUT、CLOSED、零重试、未隔离、无取消，交付数与前缀一致，另外两来源各完整十八批。独立故障汇总按固定来源顺序输出，保留部分来源的原始批次和独立 FAILED 来源汇总，末尾联合状态 FAILED、faultContractVersion=1、scenario=READ_FAILURE；若前缀为 n 批，总数 36+n 批、144+4n 样本、12 个已观测 Tag、3 个已建立会话、40+n 行（41 至 57）。不将故障来源的历史前缀视为当前健康值。零批、十八批、无故障、错源、重复/非法样本、取消、关闭不确认、多源故障或重试均拒绝专项证据。宿主独立 validateMultiprotocolReadFaultEvidence 由调用端指定来源并复核完整紧凑 JSON、字段、行数、独立 Tag/会话及全量汇总；三个单协议校验器共用原逐批规则，正常公开入口仍严格要求十八批及成功汇总；独立前缀入口仅接受一至十七批而不报告正常完成，OPC UA 源时间、Modbus 值域及 MQTT 六步周期不降级。正常、连接故障和中途读故障契约互相拒绝。

Windows 增量：同步后执行 `pnpm run build:core && node --test apps/gateway/test/multiprotocol-lab.cases.mjs && pnpm run test:multiprotocol:docker:evidence && pnpm run test:mqtt:logs && pnpm run typecheck:gateway && pnpm run messages:check && vp check --fix && vp check && pnpm run docs:check && git diff --check`；预期 Gateway 16/16、外部证据 21/21，MQTT 原日志专项按现有用例通过，Vite+ 零警告错误。本批不重建镜像、不重跑已通过的 Docker 连接故障。后续 A9-06e3c3b 须以运行中已核验真实批次作为注入前置条件，独立记录故障动作及退出、确认健康来源在故障后继续采集，并完成同会话 ACL、网络隔离及回收；不能以固定睡眠、部分日志或 READ_FAILED 单独证明真实断线。原 Compose、依赖、锁文件、22 项固定非生产 Broker 风险接受、正式生产准入和设备只读边界保持不变。PR #272 保持 Draft、Assignee adui-dev、不合并。

## 2026-12-07 · A9-06e3c3a 验收关闭与 A9-06e3c3b1 运行中时序证据候选

维护者 Windows 从 d6e43318 快进至 ff73ca18：Gateway 联合装配 16/16（184.1727ms）、联合外部证据 21/21（184.1798ms）、MQTT 外部证据 9/9（78.6775ms），累计 46/46，零失败、取消、跳过；Core 构建、Gateway 正式 TypeScript、中文 578 个文件、Vite+ 726 个格式文件及 543 个受检文件零警告/Lint/类型错误、Markdown 109 份和 Git 差异检查通过。两文件纯格式提交 ecce8dc1048c3be368c3d30f12404fc543e0b82f 已推送并核对远端。A9-06e3c3a 正式验收关闭；本轮无真实中途断线实验。

A9-06e3c3b1 新增独立运行中时序证据候选。联合 Gateway 固定 Linux 启动脚本新增三个内部 read-fault 确认参数；正常与连接故障路径保持原 58/39 行及退出语义，默认 CMD、原 Compose 拒绝、Windows 启动入口及生产准入不变。仅 READ_FAILURE 模式将现有已校验来源 emit 包装为等待实时输出的 sink，通过 fd 3 序列化 MULTIPROTOCOL_PROGRESS 记录。写入队列最多四项（三来源各一采样及一个动作标记），全局最多 54 批，每行最多 4096 UTF-8 字节，拒绝取消、重复标记、写入异常、超量及封存后写入。仅在采集运行中接受固定 SIGUSR2，生成唯一 HOST_ACTION_ACK 表示收到宿主动作通知，不等于故障已实际发生；缺少通知或通道失败不得输出完整终态。独立保留原 READ_FAILURE 分组终态（41 至 57 行）；实时加终态最多 111 行，避免跨来源异步写入交错。

宿主 validateMultiprotocolProgressPrefix 在动作前独立复用三个已验收单协议前缀校验器，逐来源必须已确认至少一批且不超过十六批；空日志或未齐返回 ready=false，超窗、错误会话、重复键、额外日志及非法前缀拒绝。validateMultiprotocolReadFaultTimeline 要求动作前快照是最终日志的精确前缀、唯一通知晚于快照、实时记录与最终独立复核的批次逐字一致、健康来源各至少两条标记后连续批次。每个健康来源扣除第一条可能已经在途的读取，只计保守确认的后续 Gateway 读取；不声称所有 MQTT 记录均为标记后由网络新发布的帧，不将故障来源前缀视为健康实时值。动作通知本身不能代替实际停止动作、网络与退出证据。

Windows 增量：同步后执行 `pnpm run build:core && node --test apps/gateway/test/multiprotocol-lab.cases.mjs && pnpm run test:multiprotocol:docker:evidence && pnpm run test:multiprotocol:docker:preflight && pnpm run typecheck:gateway && pnpm run messages:check && vp check --fix && vp check && pnpm run docs:check && git diff --check`。预期 Gateway 21/21、外部证据 26/26、预检 11/11，累计 58/58，Vite+ 零警告错误；本批无须重建镜像或运行真实故障专项。A9-06e3c3b2 待将时序复核接入固定 Windows 宿主真实停止动作：同会话 ACL、运行中身份/隔离确认、完整日志快照、指定精确容器停止、独立实际退出/网络证据、单次动作通知、最终时序与退出码复核及回收。必须限定操作期限，错过窗口失败即停、不自动重试；MQTT Broker 中途停止后发布端的实际断线及退出语义须独立验证，不预设其正常退出。禁止仅凭 SIGUSR2、固定等待或 READ_FAILED 判定真实故障成功。保持既有生产准入、22 项固定非生产 Broker 风险接受、只读设备边界、依赖及锁文件；PR #272 保持 Draft、Assignee adui-dev，不合并。

## 2026-12-07 · A9-06e3c3b1 验收关闭与 A9-06e3c3b2 真实中途故障编排候选

维护者 Windows 从 ecce8dc1 快进至 e14a4e94：Gateway 联合装配 21/21（180.5267ms）、联合外部证据 26/26（194.2821ms）、联合预检 11/11（82.7411ms），累计 58/58，零失败、取消、跳过；Core 构建、Gateway 正式 TypeScript、中文 580 个文件、Vite+ 728 个格式文件及 545 个受检文件零警告/Lint/类型错误、Markdown 109 份及 Git 差异检查通过。三文件纯格式提交 fa9ff5b0695edfb3a3c119cc6c6ca534d659d858 已推送并核对远端。A9-06e3c3b1 与 E-227 按实际增量证据关闭，不代表真实中途断线已通过。

A9-06e3c3b2 新增独立 Windows 固定入口 `docker:multiprotocol:lab:read-fault`，只接受三个 `--confirm-multiprotocol-read-fault-` 固定来源参数，不接受任意容器、命令、地址或外部台账，不进入 ready。复用既有 Windows 本机 Docker Desktop Linux 命名管道、固定六镜像与 Broker 22 项非生产风险接受、随机项目/独立秘密、同会话 ACL、探针移除、停止态及运行态容器网络/转发核验，三模拟角色全部启动。仅中途故障的固定覆盖切换 Gateway 内部 read-fault 参数，原正常/连接故障入口、Compose 默认拒绝、镜像默认 CMD、依赖和锁文件保持不变。宿主通过专用 stdout `container logs` 累积采样快照，单调时钟最多等待 12 秒、每次查询不超过 3 秒、200ms 轮询仅用于等待证据；不是固定睡眠注入。每次快照必须完整行并严格追加，复用三来源前缀校验；三来源均至少一批且各不超过十六批后复核当前精确角色身份及运行状态，再读取新完整前缀，未就绪、日志漂移或错过窗口均失败。

唯一真实故障动作：只对本次台账内指定模拟器或 Broker 精确 ID 执行 `container stop --time 10`，外部命令上限 15 秒；独立 inspect 核验退出 0、无 OOM、原隔离网络无该活动成员；再次核对 Gateway 仍运行，再对本次精确 Gateway ID 发送一次 SIGUSR2（仅动作通知，不将其单独作为故障证据）。MQTT 场景发布端必须在动作前运行，未被宿主主动停止而在通知后通过 wait/inspect 观测到退出 1、无 OOM、退出网络、专用 stderr 固定失败诊断；stdout 为空，诊断不回显。该固定诊断与时序证明同会话异常退出，不单独证明 SDK 内部唯一根因或发布端精确断线时刻。OPC UA/Modbus TCP 场景发布端正常收尾退出 0。Gateway wait/inspect 退出 1、无 OOM，运行态与终态资源核验通过，复用原中途读故障时序校验（动作前快照严格一致、唯一通知、真实前缀和独立终态逐批一致、健康来源各至少两条通知后连续批次并扣除第一条可能在途读取），才报告 MULTIPROTOCOL_READ_FAULT_PASS、宿主退出 0。故障来源 n=1～17 批、两健康来源各 18 批，总批次 36+n、样本 144+4n、12 个已观测 Tag、3 个已建立会话；终态 40+n 行，实时与通知叠加后总日志 77+2n 行（79～111）。不将故障来源历史样本视为当前正常值；不证明 MQTT 每条通知后读取均为新发布帧。任何失败不自动重试、不接管未知资源、不强制删除，沿原受控清理先处理 Gateway，再独立回收已获准启动的角色、网络与秘密，并保留固定脱敏阶段诊断。

Windows 增量：同步后执行 `pnpm run test:multiprotocol:docker:stopped && pnpm run test:multiprotocol:docker:evidence && pnpm run test:multiprotocol:docker:preflight && node --test scripts/docker-opcua-lab.cases.mjs scripts/docker-modbus-lab.cases.mjs && pnpm run config:check && pnpm run messages:check && vp check --fix && vp check && pnpm run docs:check && git diff --check`；预期生命周期 36/36、外部证据 26/26、预检 11/11、OPC UA/Modbus Runner 16/9，合计 98，Vite+ 零警告错误。Gateway 镜像须重新构建（含上一批 b1 的新参数及证据通道）：`docker build --platform linux/amd64 --file deploy/docker/Dockerfile.mqtt-lab --target multiprotocol-gateway --tag adui-scada-multiprotocol-lab/gateway:local .`，其他五镜像复用。质量门禁通过并确认本机隔离 Docker 环境后，依次执行 `pnpm run docker:multiprotocol:lab:read-fault --confirm-multiprotocol-read-fault-opcua`、`pnpm run docker:multiprotocol:lab:read-fault --confirm-multiprotocol-read-fault-modbus`、`pnpm run docker:multiprotocol:lab:read-fault --confirm-multiprotocol-read-fault-mqtt`。每次宿主退出 0 且实际停止、时序、健康来源后续读取、Gateway 退出 1、ACL、运行隔离、资源和秘密回收、MQTT 专项发布端异常退出证据均满足才执行下一次；故障批数按实际报告，不强行要求固定 n。首轮若失败保留固定诊断并停止，不自动重试或降低门禁。A9-06e3c4 异常退出及恢复继续等待三场景实机验收；不连接真实设备，不开放生产或写入，PR #272 保持 Draft、Assignee adui-dev，不合并。

## 2026-12-07 · A9-06e3c3b2 实机关闭与 A9-06e3c4 异常终止及恢复候选

维护者 Windows 从 fa9ff5b0 快进至 5ec7df02：联合生命周期 36/36、外部证据 26/26、预检 11/11、OPC UA 与 Modbus Runner 共 25/25，累计 98/98，零失败、取消、跳过；共享配置 11 个 TSConfig 消费端、中文 582 文件、Vite+ 730 个格式文件及 547 个受检文件零警告/Lint/类型错误、Markdown 109 份及 Git 差异检查通过。三文件纯格式提交 5e1534126d41ac1a2ed39af091b30cfd199ccba9 已推送并核对远端。联合 Gateway 镜像实际重建 22/22、62.5 秒。三次真实中途断线均 MULTIPROTOCOL_READ_FAULT_PASS，故障来源分别 OPC UA、Modbus TCP、MQTT 各 2 批/8 样本、READ_FAILED、CLOSED、零重试，另外两个健康来源各 18 批/72 样本；每次 38 批/152 样本/12 Tag/3 会话，健康来源各保守确认动作后继续读取 14、14、13 批（按三个实验顺序）。Gateway 退出 1、Broker 退出 0、MQTT 故障场景发布端自行退出 1 且诊断验证通过，其余发布端退出 0；同会话 ACL、探针移除、运行转发及网络隔离、资源与秘密回收均确认。三场景链最终退出 0。A9-06e3c3b2 与 E-228 正式关闭，不等于生产准入。

A9-06e3c4 新增独立 `docker:multiprotocol:lab:recovery --confirm-multiprotocol-recovery`，仅允许 Windows 本机唯一确认；禁止任意容器 ID、额外参数及进入 ready。复用本机 Docker Desktop Linux 命名管道、固定镜像和 22 项 Broker 非生产风险接受、随机项目、独立秘密、同会话 ACL、资源归属、网络和转发门禁。第一会话仅复用已经验收的 Gateway 内部 `--confirm-multiprotocol-read-fault-opcua` 实时证据入口，不实施 OPC UA 或其他协议服务断线、不发送 SIGUSR2；该内部参数仅用于获得运行中证据，避免修改或重建镜像。三来源均取得完整合法采样前缀后，两次核验本次 Gateway 精确归属与运行状态、最终采样快照严格追加、完整尾行且仍在前缀窗口内（每源 1 至 16 批）；仅向本次台账中 Gateway 容器发送一次固定 SIGKILL，不接受外部目标、不重新启动原容器、不自动重试。沿已验收前缀等待最多 12 秒，日志查询及终止命令各最多 3 秒，wait 最多 15 秒。wait/inspect 必须共同确认退出码 137、非 OOM、原三网络均无该活动成员，并持续核对其他角色与隔离状态。最终日志须完整保留动作前精确前缀且仍通过原逐源前缀复核，不允许动作标记、正常或故障终态、非法数据、截断或超窗；报告 INTERRUPTED、terminalAbsent=true、driverCleanupVerified=false，明确不声称 SDK 正常关闭、不把部分数据视为正常完成。其余模拟器、发布端及 Broker 走原正常退出 0，确认全部容器、网络、秘密与临时文件回收。

只有第一会话成功返回（包括全部回收门禁）后，才进行一次新的独立联合采集会话：重新风险准入与只读预检、独立秘密租约、随机项目、同会话 ACL、探针回收、隔离与转发验证、正常 Gateway 退出 0 及原 58 行完整证据（每源 18 批、共 54 批/216 样本/12 Tag/3 会话）。新会话也必须全部回收。仅内部比较两个随机项目名、各六容器（含已移除探针）与三网络的九个完整资源 ID、两个规范化秘密文件路径、三个经实际日志校验提取的采集会话 ID；新旧集合互不重叠才返回 MULTIPROTOCOL_RECOVERY_PASS，公开报告仅布尔身份核验，不输出原始 ID、秘密路径、口令或日志。路径独立与两次秘密租约调用不代表比较了秘密明文；不声称证明了真实设备恢复或生产 HA。任何一轮失败立即终止后续编排，不自动重试或接管残留；保留原按台账清理及脱敏阶段错误。

Windows 增量：同步后执行 `pnpm run test:multiprotocol:docker:stopped && pnpm run test:multiprotocol:docker:evidence && pnpm run config:check && pnpm run messages:check && vp check --fix && vp check && pnpm run docs:check && git diff --check`，预期 50/50、26/26，合计 76 项，Vite+ 零警告错误。当前仅修改宿主及测试配置，不需重建 Gateway 镜像，不重复前三个真实断线实验。通过后在原本机隔离环境显式执行 `pnpm run docker:multiprotocol:lab:recovery --confirm-multiprotocol-recovery`；第一会话状态 MULTIPROTOCOL_ABORT_PASS、Gateway 137、INTERRUPTED、无终态且不确认驱动正常关闭，第二会话 MULTIPROTOCOL_SESSION_PASS、Gateway 0、54 批/216 样本/12 Tag/3 会话，两轮 ACL/隔离/秘密和资源回收、新旧四类身份独立，最终 MULTIPROTOCOL_RECOVERY_PASS、宿主退出 0 才关闭 A9-06e3c4。失败即停止，不自动重试。A9-07 生产可信身份与数据上行需继续独立设计及验收；生产准入、设备只读权限、原 Compose 默认拒绝、镜像与依赖锁文件不变。PR #272 保持 Draft、Assignee adui-dev，不合并。

## 2026-12-07 · A9-06e3c4 验收关闭与 A9-07a 可信上行设计候选

维护者 Windows 从 5e153412 快进至 2a677fa1：联合生命周期及独立恢复模块 50/50（974.6523ms）、联合外部证据 26/26（224.6838ms），累计 76/76，零失败、取消、跳过；共享配置 11 个 TSConfig 消费端、中文 585 个文件、Vite+ 733 个格式文件及 550 个受检文件零警告/Lint/类型错误、Markdown 109 份、Git 差异检查通过。四文件格式提交 40fb6154e54e3ce4bf42b5b769f896e20d641699 已推送且核实远端。真实 Docker 返回 MULTIPROTOCOL_RECOVERY_PASS，宿主退出 0：第一会话 MULTIPROTOCOL_ABORT_PASS，Gateway 137、INTERRUPTED，动作前 OPC UA/Modbus/MQTT 为 1/2/1 批，最终 2/2/1 批，共 5 批/20 样本，terminalAbsent=true、driverCleanupVerified=false；第二会话 MULTIPROTOCOL_SESSION_PASS，Gateway 0，三来源各 18 批/72 样本、COMPLETED/CLOSED/零重试，共 54 批/216 样本/12 Tag/3 会话。两轮 Broker、模拟器及发布端均退出 0，ACL、探针移除、运行隔离/转发、资源与秘密回收通过；新旧项目、资源、秘密路径、采集会话四项独立性均为 true。A9-06e3c4 及 A9-06 三协议非生产实验闭环关闭，不等于机器认证、持久防重放、真实设备或生产 HA。

A9-07a 仅细化可信上行 Proposed 设计：登记、可信连接身份、服务端授权映射、唯一 Tag 所有者、持久会话 fencing、单次挑战、事务内水位/投影、启动代次及拒绝路径。按 ADR-0077 拆分 A9-07a～f；下一批离线纯逻辑 A9-07b 待明确确认，数据库、测试 PKI、实际网络和生产准入分别审批。当前不生成密钥、不建监听、不迁移数据库、不改变设备权限。 详见 [ADR-0075](adr/0075-gateway-machine-identity-and-trusted-uplink.md)。S7、EtherNet/IP 仍待后续协议评审。

## 2026-12-07 · A9-07b 离线机器身份与可信批次决策候选

A9-07a 设计及 Windows 文档增量验收已完成。A9-07b 已有离线候选源码和 30 项新测试：登记、映射与所有权、挑战/会话 fencing、纯批次水位。候选独立断言 30/30 加既有 Core 27/27，正式 Windows 工具链待验收。A9-07c 须另行审查 PostgreSQL 权威事务、唯一约束与持久 fencing；A9-07d 测试 PKI 和实际监听仍须授权。S7、EtherNet/IP 及其他协议扩展保持后续范围，不改变 A9-06 非生产实验和正式发布固定拒绝。

## 2026-12-07 · A9-07b 正式验收关闭与 A9-07c1 持久化事务设计

A9-07b Windows 57/57、零警告错误、109 份文档及退出码 0 已通过。进入 A9-07c，依 [ADR-0080](adr/0080-gateway-trust-postgresql-transaction.md) 拆分 c1 持久事务设计、c2 离线模型和权限预览、c3 独立批准后的隔离 PostgreSQL 对象与 ACL、c4 权威事务仓储、c5 并发/重启/未知提交专项。c1 仅文档候选，不实施 DDL/DML；A9-07d/e/f 保持独立，S7、EtherNet/IP 扩展不抢在可信上行之前。

## 2026-12-07 · A9-07c2 离线发射验收通过

Windows 正式 22/22、零警告、110 份文档，独立候选原生发射 GATEWAY_TRUST_CONTRACT_EMITTED、增量退出 0；E-230/E-231 关闭，原十二表指纹不变、候选指纹 2d92a256136a7a5eba77d08a936fe85e66c1d1632d43bbb759f00b5ddf3d41de。nativeSemanticReviewRequired=true，等待同次实际 JSON 完成原生语义审核，c2 整体未关闭。先按 [ADR-0080](adr/0080-gateway-trust-postgresql-transaction.md) 第十节准备 c3a 隔离 Lab 方案，之后 c3b 只读计划、c3c 真实回滚演练、c3d Lab 持久化分别受控；不改变原业务库、生产准入、设备权限和正式运行时。

## 2026-12-07 · A9-07c2 原生存储语义关闭与 c3a 文档验收

维护者 09d8d0ed 文档 110 份及差异检查退出 0。实际发射三份 JSON 已直接审核，原十二表及命名空间不变，十表 88 列、10 主键、22 索引、12 外键、46 CHECK 全部与批准源吻合，中文注释源码 130 条覆盖；权限及跨表业务语义待真实事务证明。详见 [ADR-0080](adr/0080-gateway-trust-postgresql-transaction.md) 第十一节及 [验收](VALIDATION.md)。A9-07c2 本次原生存储语义审核与 c3a 文档验收关闭。c3b 先分离显式基准离线计划与真实隔离库只读核查，实际 CLI 和 Lab 尚未实施；c3c 回滚、c3d 持久化分别批准。保持设备只读、生产准入拒绝和现有正式运行时，不合并 PR #272。

## 2026-12-07 · A9-07c3b1 离线迁移图候选

按 [ADR-0080](adr/0080-gateway-trust-postgresql-transaction.md) 第 11.4 节新增固定离线迁移包生成入口，以原十二表本地迁移边建立显式图起点，再生成原基准到二十二表候选的增量边；累计 Node 12/12 局部验证。维护者 Windows 输入门禁及实际固定 CLI 输出、迁移包和完整操作语义仍待验收，planAdmitted=false。实际 Lab、数据库权限及事务未实施，保持设备只读、生产准入拒绝、PR #272 Draft。

## 2026-12-07 · A9-07c3b1 增量范围门禁候选

已追加精确新增表、索引、外键范围、依赖顺序和索引/外键 SQL 审核候选；44 个操作为固定上游源码推导预期，实际规划产物、建表正文、前后查询及 TypeScript 语义仍待独立终审。c3b2 真实只读目录和 c3c/c3d 的数据库操作仍分别审批。

## 2026-12-07 · A9-07c3b1 实际离线迁移语义审核关闭

维护者 Windows 原生规划及 17/17 专项通过，PR #272 已合入 main；同次实际 ZIP 的两条边 90/90 操作、178/178 前后检查、全部生成源码、契约和摘要独立复核通过。十表新增完整 SQL 与批准源匹配，建表后置检查只验证表存在，真实目录语义仍须另验。下一批集中准备隔离 Lab 基准、目录与权限核查及固定事务设计；真实数据库执行与生产准入仍保持拒绝。详见 [ADR-0080](adr/0080-gateway-trust-postgresql-transaction.md) 11.7。

## 2026-12-07 · A9-08 矿山优先协议扩展：S7 与 EtherNet/IP 本机只读候选

重新核对维护者提供的 Voltrus SCADA v0.55.2 固定提交 [85e56ef9](https://github.com/VoltrusID/voltrus-scada/tree/85e56ef98126f8e351aeab4019646c78c83a2a1a) 的 README、Cargo.toml 和 src/s7、src/ethernet_ip、src/dnp3、src/bacnet、src/asset/snmp。其 S7 尚未真实 PLC 验证，EtherNet/IP 仅非连接消息且未真实控制器验证，DNP3 Beta，BACnet/IP 实验性；SNMP 是资产发现，MQTT 内嵌 Broker。ADui 已有 OPC UA、Modbus TCP、MQTT 外部 Broker 只读实验，不将竞品宣传或源码存在当作生产验收。Core 为 AGPL-3.0-or-later；不复制其源码、图形、协议实现或依赖锁。

维护者要求优先补齐协议覆盖。本批与 A9-07 生产可信上行安全工作并行，而不是等待其全部完成才开始独立模拟协议开发。S7、EtherNet/IP 各新增仅固定本机回环端点的只读协议子集候选、独立模拟报文夹具、静态适配器注册和共享 Tag 目录；不安装 SDK，不扩大现有三协议实验或生产权限。S7 仅固定 ISO-on-TCP 会话协商及模拟 INT 读取；EtherNet/IP 仅登记会话和非连接单个模拟 DINT 读取。两者仅返回规范数值 Tag、GOOD（模拟读成功）及 null 源时间；不支持任意地址、现场控制器、写入或发现，不宣称厂商兼容。

下一批优先完善 S7/EtherNet/IP 独立模拟器容器、共享 Host 联合采集与成熟 SDK/第三方互操作评审，再集中实现 DNP3、BACnet/IP 固定只读子集。Modbus RTU、SNMP v3、IEC 104、IEC 61850、Sparkplug B 继续按现场需求与安全评审排序。SNMP 不默认扫描或 SET；DNP3、BACnet 不开放控制命令、广播发现或写入。生产可信身份及数据库事务门禁继续保持拒绝。

## 2026-12-07 · A9-08 正式增量验收关闭及 A9-09 遥测协议实验候选

维护者 Windows 在 PR #273 工作区实际完成 Gateway 129 项（127 通过、0 失败、2 个既有平台专项跳过，其中 S7/EtherNet/IP 19/19）、Gateway 类型检查、共享配置 11 个消费端、中文文案 601 文件、Vite+ 751 个格式文件/566 个受检文件零警告错误、110 份 Markdown 和 Git 差异检查。维护者格式提交 304296ea 已推送；实际差异仅三个文件格式调整。PR #273 经授权 Squash 合入 main 33cc2c0b，验收与合并文件树一致。远端无独立 CI 运行记录。只关闭本机固定协议实验，不提升生产准入。

A9-09 从该 main 增加 DNP3/TCP 和 BACnet/IP/UDP 的固定本机回环单点读取实验。DNP3 仅单数据块未确认链路用户数据、静态模拟数值读取、固定链路/应用标识、头及数据 CRC-16/DNP、IIN 和数值标志门禁；BACnet/IP 仅固定单播 ReadProperty/ComplexACK、BVLC/NPDU/APDU、Invoke ID、对象/属性和 REAL 值检查。两者均只支持 local、有限会话序号（16/256 次，不回卷）、单在途、1500ms 单操作超时、取消/关闭销毁、0～100 量程、独立规范 Tag；GOOD 仅表示固定模拟读取成功，源时间为 null。UDP connect 仅固定本机对端，不是远端身份或可达性证明。未开放写入、广播、发现、任意地址或生产上行；无新依赖及锁文件变化，既有三协议 Docker 入口不变。

A9-09 候选完成后仍需正式工具链验收和独立第三方互操作。下一批优先评审 Modbus RTU 与 SNMP v3 固定只读接入；IEC 104、IEC 61850 和 Sparkplug B 后续，S7/EtherNet/IP 及本批 Docker/Host 实际集成独立待验收。A9-07 安全事务继续并行，不改变生产固定拒绝。

## 2026-12-07 · A9-09 正式增量验收关闭及 A9-10 外围协议离线候选

维护者 Windows 实际完成 Gateway 158 项（156 通过、0 失败/取消、2 个既有平台专项跳过，其中 DNP3/BACnet/IP 28/28 与新增注册表通过）、Gateway 类型检查、共享配置 11 个消费端、中文文案 604 文件、Vite+ 754 个格式文件/569 个受检文件零警告错误、110 份 Markdown、Git 差异检查。远端格式提交 eb51a7f6 仅两个文件排版调整，经明确授权 PR #274 Squash 合入 main 7cea0a30，验收与合并文件树一致。无独立远端 CI 运行证据。A9-09 固定回环协议实验关闭，不提升生产准入。

A9-10 新增仅 offline 的 Modbus RTU 与 SNMPv3 固定进程内报文实验；保留 Catalog、现有 modbus-serial 可选 serialport 排除、依赖及锁文件。RTU 固定 FC04 单输入寄存器，CRC16/Modbus、完整帧长度、站号、功能、字节数、数值量程门禁；不打开串口，不将 TCP/内存帧冒称真实 RTU 总线。SNMPv3 固定 sysUpTime.0 GET 与 TimeTicks（秒）映射，使用 Node crypto 的 HMAC-SHA-256 截断 24 字节与 AES-128-CFB、固定 BER/USM 形状、先认证再解密、标识/固定引擎参数/安全级别/PDU/OID/量程门禁。每个正常离线实例独立生成局部密钥及盐起点，64 次会话采样上限且不同方向盐不复用；关闭清除内部密钥 Buffer，不声称证明运行时全部内存擦除。固定公开向量只存在测试；不使用真实凭据。两种驱动只通过静态 Registry 的 offline profile 创建，拒绝 local/docker、地址、串口、OID、密钥、广播、扫描、写入及控制。独立 Tag、只读生命周期、取消与并发保护；GOOD 仅表示模拟报文读取成功、源时间 null。

离线固定会话不是完整 SNMPv3 USM：不实现实际 UDP、远端权威引擎发现、150 秒动态时间窗、真实密码到本地化密钥、跨重启防重放或 VACM。RTU 未实现串口驱动、波特率/奇偶、总线 t1.5/t3.5 时序、迟到帧和真实物理设备互操作。不得将本批登记为现场设备支持或真实设备身份认证；不改变已有三协议 Docker、共享 Core、正式发布拒绝、生产上行或数据库权限。后续串口/SDK、外部模拟设备及实际部署须独立验收。

当前七种协议已有固定本机/容器实验验收，Modbus RTU 与 SNMPv3 另有离线候选，不计为已建立真实串口/UDP 的协议接入。下一批 IEC 104、IEC 61850 需核对标准、成熟 SDK 与许可；Sparkplug B、设备模板及真实多协议集成后续，A9-07 生产可信事务继续独立推进。

## 2026-12-07 · A9-10 正式增量验收关闭及 A9-11 电力协议候选

维护者 Windows 在 PR #275 实际完成 Gateway 192 项（190 通过、0 失败/取消、2 个既有平台专项跳过，其中 RTU/SNMPv3 离线 32/32 及新增 Registry/Host 两项均通过）、Gateway 类型检查、共享配置 11 个消费端、中文文案 609 文件、Vite+ 759 个格式文件/574 个受检文件零警告错误、110 份 Markdown 及 Git 差异检查。远端格式提交 1a7651050a9b1dc99ecd1f1fdfcbb044ceb2525a 仅五文件排版调整；经维护者明确授权 PR #275 Squash 合入 main 6acb584f78dd784235640edcc8f88fc159027db4，合并与验收文件树一致。无独立远端 CI 检查记录。E-232 正式离线复验关闭，不提升生产、真实串口或 SNMPv3 网络准入。

A9-11 增加 IEC 60870-5-104 固定本机回环 TCP 与 IEC 61850/MMS 固定离线应用层实验。IEC 104 仅 local profile，固定回环高端口，STARTDT 启动确认、C_RD_NA_1 单信息对象只读请求、M_ME_NC_1 单浮点响应、APCI I/S 帧序号、COT/公共地址/对象地址/长度/质量/有限数值门禁；正确读取后发送 S 帧接收确认，异常立即关闭，不重用会话。单连接单在途，单操作 1500ms，64 次读取上限，不回卷序号。IEC 61850 仅 offline profile，固定逻辑设备与浮点属性的 MMS Confirmed Read PDU、Invoke ID、BER 固定形状、数据类型/指数宽度/量程门禁，拒绝错误服务和访问失败，64 次离线调用上限。两者独立 Tag 目录，复用共享 ReadonlyGatewayDriver，不扩大公共 Schema；GOOD 仅为固定模拟值验证成功，源时间 null。Registry 拒绝额外字段、任意地址、错误 profile、外部凭据、控制及写入。

IEC 104 仅验证固定请求/响应与 S 帧确认的实验路径，不支持一般异步自发上报、全量总召、动态链路窗口、TESTFR/STOPDT 完整状态机、远端设备认证或 IEC 62351；关闭仅销毁实验 Socket。IEC 61850 未实现 RFC 1006/TPKT、COTP、ACSE、MMS 真实关联、在线模型发现、报告、SCL 导入、GOOSE/SV 或真实设备质量/源时间映射，不能登记为实际 IEC 61850 网络接入。两种驱动未验证第三方模拟器、厂商设备、Docker 或现场互操作；不增加第三方依赖及锁文件，不改变三协议 Docker 联合实验、生产可信事务、发布门禁、设备权限或数据库。

下一批 A9-12 评审 MQTT Sparkplug B 与固定设备模板；随后应优先补齐实际多协议联合 Host、独立模拟器/第三方互操作、真实串口和 SNMPv3 网络安全接入，而不是继续以协议名称累计生产完成率。A9-07 生产可信事务独立推进。

## 2026-12-07 · A9-11 正式增量验收关闭及 A9-12 Sparkplug B 与设备模板候选

维护者 Windows 在 PR #276 实际完成 Gateway 228 项（226 通过、0 失败/取消、2 个既有平台专项跳过，其中 IEC 104/MMS 35/35 及新增 Registry 1 项通过）、Gateway 类型检查、共享配置 11 个消费端、中文文案 613 文件、Vite+ 763 个格式文件/578 个受检文件零警告错误、110 份 Markdown 及 Git 差异检查。远端格式提交 29980961dab6f51f512a3a8905c1250df2695a72 仅五文件排版调整；维护者明确授权后 PR #276 Squash 合入 main 2759a6a591b37c464914c4ccba2cec9b2bbd727d，验收与合并文件树一致。无独立远端 CI 检查记录；仅关闭固定回环/离线实验。

A9-12 新增固定 Sparkplug B 离线实验：单节点、单设备、单 Float 液位，512 字节/每层 8 字段、512 消息预算，Protobuf 仅接受固定字段和安全最短 varint、长度及 Float 线型。NBIRTH 声明 bdSeq、固定别名、重生布尔 false；DBIRTH 建立唯一数值别名，DDATA 只按别名读取。序号连续且按 256 回卷，固定模拟时间严格递增，指标时间等于报文时间，拒绝未知字段、重复、历史/空值标志、错误 Topic/QoS/retain、越界及非有限数值。NDEATH 仅用 bdSeq 关联，不匹配通知不刷新数据水位；DDEATH 须连续序号。匹配死亡令会话终止，有已建立设备时输出 BAD/null，不再交付正常值。离线 Driver 首次 read 返回 DBIRTH 样本，后续返回 DDATA，64 次读取上限，独立实例、取消/并发/关闭门禁，源时间 null，GOOD 仅表示离线模拟报文有效。Registry 仅接受 sparkplug/offline。新增设备实验模板模块，复用原有目录与新增 Sparkplug 目录，12 个协议目标/15 个版本化固定模板（OPC UA、Modbus TCP、MQTT 各 local/docker，其余固定 local 或 offline）；返回独立冻结的元数据、固定配置及 Tag 定义，标注 experimental/readOnly，拒绝未知版本、外部对象或隐式转换；查询不创建驱动或连接，模板不生成设备实例 ID、凭据或正式工程映射。

本批是应用层固定 Sparkplug B 子集，不接入真实 MQTT Broker、Will、STATE、重生命令、复杂多设备、完整 Protobuf/Sparkplug UDT Template、一般别名发现或持久防重放。死亡处理的 BAD/null 是共享采集质量保守投影，并非平台 STALE 端到端验收。固定模板是 Gateway 研发配置目录，不是厂商设备库、用户可编辑模板、真实设备连接许可或 Sparkplug UDT 数据类型；同协议 local/docker 共享原有实验 Tag，不保证同时作为两个独立实例装配，跨协议或同协议实例化仍需显式映射审核。保留三协议 Docker 已验收事实，未扩展真实网络、串口、控制、写入、生产身份或可信事务，未新增依赖及锁文件。

A9-08 至 A9-12 的十二项目标仅完成或准备实验子集，不能宣称生产协议覆盖已完成。下一批建议 A9-13 集中多协议 Host、可独立启动的本机模拟器及故障/质量/资源证据，再推进 A9-14 真实串口、SNMPv3、MMS、Sparkplug Broker 和厂商互操作，设备模板的实际配置管理与部署另行验收。A9-07 生产可信事务仍独立，保持既有门禁。

## 2026-12-07 · A9-12 正式增量验收关闭及 A9-13 扩展协议联合采集候选

维护者 Windows 在 PR #277 实际完成 Gateway 254 项（252 通过、0 失败/取消、2 个既有平台专项跳过，Sparkplug B 22/22 及 Registry、模板、四来源 Host 4/4 全部通过）、Gateway 类型检查、共享配置 11 个消费端、中文文案 617 文件、Vite+ 767 个格式文件/582 个受检文件零警告错误、110 份 Markdown 及 Git 差异检查。远端 f448aafaabbb952a261161005d683b1331d61344 六文件仅排版调整；维护者明确授权后 PR #277 Squash 合入 main b5a437a41ad2038d449d45b1128cf15967f67ed1，验收与合并文件树一致。无独立远端 CI 记录；E-233 固定离线范围正式复验关闭，不提升真实 Broker、设备或生产准入。

A9-13 新增独立有限 Node.js 模拟器进程 apps/gateway/lab/expanded-lab-simulator.mjs，严格绑定 127.0.0.1 的 S7、EtherNet/IP、DNP3、IEC 104 四个 TCP 固定高端口及 BACnet/IP 一个 UDP 固定端口。仅接受明确确认参数及 normal 或一个固定协议故障标识；固定报文金样独立于驱动编码器、只允许每个协议一轮两次读取及必要启动/接收确认，不提供真实设备配置、控制、写入或任意输入解释。TCP 限单次会话、256 字节接收预算、5 秒空闲；UDP 锁定首个合法本机对端端口；每来源最多四个拒绝事件，超额实验关闭；进程 30 秒有限寿命、IPC STOP/断连及信号清理。第二次读取可单独重放第一次合法响应，验证响应标识或序号不匹配导致拒绝。IPC 就绪、步骤、拒绝及关闭报告独立计数，清理成功与运行成功分别表达；启动冲突只回收本进程资源，不干预其他进程。联合测试使用五种实际回环网络驱动及 Modbus RTU、SNMPv3、IEC 61850/MMS、Sparkplug B 四种实际离线驱动。新增六项完整共享 GatewayAcquisitionHost/Registry/版本模板/Core 集成候选：正常九来源各两批共 18 批，逐个网络来源第二次读取故障时仅该来源保留第一批、其他八来源各两批共 17 批；逐项断言快照、增量、Tag、值、质量、源时间、会话独立性、终态、无重试及关闭。

当前为项目自有固定本机模拟器及离线实验，并非独立第三方厂商模拟器、真实设备或完整协议栈。仅两次采样，不支持持续生产采集；30 秒与四拒绝预算是实验保护而非生产 SLA。五种真实回环驱动与四种离线驱动共同测试不等于十二协议同一运行会话；原三协议 Docker 实验入口保持不变。故障拒绝新样本不等于平台 STALE/BAD 端到端投影已验收；Host 集成、全量 Vite+、正式类型、中文文案、Markdown、真实 Docker/第三方设备及 Windows 手工信号关闭未在协作环境运行。禁止现场地址、写入、控制、生产可信上行或数据库权限扩大；未新增第三方依赖、锁文件、共享 Core Schema 或 React/Vue 契约变更。

A9-13 正式验收后优先推进 A9-14 成熟 SDK/独立模拟器互操作、真实串口、SNMPv3、MMS、Sparkplug Broker 与设备质量的真实验证，再推进版本化设备配置管理及部署；不能将本机固定模拟器等同生产能力。A9-07 生产可信事务独立推进。

## 2026-12-07 · A9-13 正式增量验收关闭与 A9-14a Sparkplug B MQTT 5 只读接收候选

维护者 Windows 在 PR #278 完成原 Gateway 254 项（252 通过、0 失败、2 个既有平台跳过），扩展协议联合专项 17/17（含六项共享 Host/Registry/模板/Core 联合回归），合计 269/271、0 失败/取消；Gateway TypeScript、共享配置 11 个消费端、中文文案 619 文件、Vite+ 769 个格式文件/584 个受检文件零警告错误、110 份 Markdown 与 Git 差异检查通过。远端格式提交 1bebc299c6633200411d9ca80c8d82639c4c7a5f 两文件排版差异已审查；维护者明确授权后 PR #278 Squash 合入 main b199f0c9c3d7eee29641b866ed7b8607c3695dee，合并与验收文件树一致。无独立远端 CI 记录。E-234 的六项正式 Host 复验完成，关闭固定本机联合实验，不提升现场或生产准入。

A9-14a 以仓库已锁定 MQTT.js 5.17.0 为实际传输 SDK，新增 Sparkplug B 固定 broker-local profile，保留原 offline profile。独立固定本机 MQTT 5 端点 mqtt://127.0.0.1:18884、实验身份 lab-sparkplug-gateway、独立传入的 43 字符 base64url 实验口令；不接收任意 URL、Topic、设备地址或配置凭据字段。复用原 MQTT 私有静态订阅传输、SDK/TCP 关闭确认和有界接收驱动，既有 MQTT local/docker 单主题装配不变；固定五个 Sparkplug Topic（NBIRTH、DBIRTH、DDATA、NDEATH、DDEATH），一次订阅请求全部 QoS 1、RAP=true、RH=2，完整逐主题 SUBACK 授权和原因码一致才就绪，原发布 QoS 0/1 与 retain 元数据保留并由固定报文门禁验证。拒绝控制主题、未知主题、降级或不完整授权；不开放 SDK Client、发布、重生、自动重连或重放。

共享接收驱动可装配内部固定报文门禁，默认 JSON 遥测门禁不变；Sparkplug 使用既有 Protobuf 门禁与原始 Buffer，复用 4 样本队列、2000ms 缓存期限、3000ms 操作期限和关闭生命周期。匹配死亡清空尚未消费的 GOOD 缓存，仅交付一次 BAD/null；未建立设备即匹配死亡则拒绝采集，终态不能由后续出生或增量恢复。旧 bdSeq 死亡不推进数据水位；异常/断线/过期使队列失效。已交付的正常样本不能追溯撤回，平台 STALE/报警端到端投影仍需独立验收。新增 sparkplug-broker-local-v1 模板，现有 12 协议目标共 16 固定实验模板，沿用相同规范 Tag，不表示可同时装配两个拥有相同 Tag 的来源；模板查询不连接网络或生成凭据。

本轮是 Sparkplug B 的 MQTT 传输候选，不是完整 Sparkplug 3.0 Host 实现或成熟第三方设备互操作验收；固定 TCP 报文对端不是通用 Broker，不验证实际 Broker ACL、Will 自动发布、STATE、第三方 Edge Node 或 TLS。现有 Mosquitto 实验镜像已登记的 22 项风险不改变、未启动该镜像；独立安全 Broker 的实际运行、身份隔离、控制消息拒绝及真实 Edge Node 互操作留待专项。Modbus RTU 真实串口、SNMPv3 网络、IEC 61850 MMS 关联及其他厂商设备互操作仍待 A9-14 后续。无新增第三方依赖及锁文件、无真实设备/生产权限、无 Core Schema、数据库或双端 UI 改动。

A9-14 后续优先取得独立安全 Broker 与实际 Sparkplug Edge Node 的互操作证据、真实串口/网络 SNMPv3 和 MMS 关联，按固定版本审查供应链、许可与只读权限；不把新增 profile 或固定对端当作真实设备准入。A9-07 生产可信事务独立推进。

## 2026-12-07 · A9-14a 正式验收关闭与 A9-14b1 独立 Broker 设计

维护者 Windows 在 PR #279 完成 Gateway 第一组 263/265（2 个既有平台专项跳过）、扩展专项 17/17，累计 280/282、0 失败/取消；新增 Sparkplug MQTT 专项 11/11（含两项真实 MQTT.js/TCP），原 MQTT 接收 12/12、订阅 7/7，Gateway TypeScript、共享配置 11 个消费端、中文文案 622 文件、Vite+ 772 个格式文件/587 个受检文件零警告/Lint/类型错误、110 份 Markdown 和 Git 差异检查通过。维护者格式提交 f4f323808e34888fbaa260866a05e9c0a996580b 七文件排版差异经审查未发现逻辑或断言变化；明确授权后 PR #279 Squash 合入 main d860b665b4794f0e8561458ce7d49778f3b14210，文件树 556a350c4a88847362b2d6a7815d48b8a5ae7b14 与验收 HEAD 完全一致。A9-14a 固定回环接收实验关闭，不代表实际第三方 Broker、Will、ACL、Edge Node 或生产采集通过。

A9-14b1 优先评审 HiveMQ CE 2026.5 与 File RBAC Extension 4.6.20（均 Apache-2.0），固定发行摘要与源码已核对；实际归档、JRE/镜像安全、扩展兼容及互操作待验收。详见 [ADR-0081](adr/0081-sparkplug-independent-broker-lab.md)。A9-14b2 集中实现固定 Edge Node、独立 Broker 装配、授权及 Will 专项；A9-14b3 取得显式启动授权后运行八组真实证据，随后推进 Modbus RTU 真实串口、SNMPv3 网络及 MMS 关联。A9-07 生产可信事务独立推进。无新增依赖、实际启动或设备权限变更。

## 2026-12-07 · A9-14b1 验收关闭与 A9-14b2 发布及归档门禁候选

维护者 Windows 在 PR #280 实际完成 Vite+ 773 个格式文件/587 个受检文件零警告、Lint 与类型错误、111 份 Markdown 及 Git 差异检查。远端 80e06341 仅 ADR-0081 三个表格排版调整；经明确授权 Squash 合入 main 897e553a，文件树 7ea44adbc173f85ee630ccb67b467086de2531d8 与验收提交完全一致。A9-14b1 文档与选型阶段关闭，ADR 保持 Proposed。

A9-14b2 首批增加固定本机 Sparkplug Edge 发布端与固定发行包字节核验。复用 MQTT.js 5.17.0，无新依赖。固定 127.0.0.1:18884、独立 lab-sparkplug-edge、43 字符凭据、MQTT 5 clean、session expiry 0、手动连接、禁止代理及重连；固定 Protobuf 金样 NBIRTH/DBIRTH/DDATA 三次 QoS 0 非 retained 发布，液位 21/22、bdSeq=7，CONNECT 注册匹配 NDEATH 的 QoS 1 非 retained Will，不主动发布 NDEATH。出生及增量分别等待可信调用方观察屏障，每次操作限 3000ms；正常/Will 模式分别非强制/强制结束，确认 SDK 结束及真实 Socket close 后才成功，运行与清理异常分别脱敏。published=3 不单独证明 Broker 交付，willVerified 始终 false。固定 bdSeq 仅适用于独立清洁实验，不证明跨会话防重放；动态 bdSeq 与真实观察器待开发。固定发行包校验仅接收调用方已读入的 Buffer，核对角色、长度、SHA-256；两包合计 108,580,531 字节。双包全部通过只证明本次所见字节，后续须绑定同一不可变内容；不下载、解压、执行或接受文件路径，startupAdmitted 始终 false。

A9-14b2 尚未整体完成；下一批集中完成实际归档读取、镜像及扩展取证、受控网络装配和权限门禁，之后实际互操作。按 [ADR-0081](adr/0081-sparkplug-independent-broker-lab.md) 保持八项验收。

## 2026-12-07 · A9-14b2 首批验收及固定发行包本地取证与 RBAC 候选

维护者 Windows 在 PR #281 实际完成 Edge 10/10、归档 4/4，均零失败、取消、跳过；共享配置 11 个 TSConfig 消费端、中文文案 627 个文件、Vite+ 778 个格式文件及 592 个受检文件零警告/Lint/类型错误、111 份 Markdown 和 Git 差异检查通过。维护者格式提交 000644b7529a892dcaa5a7aa7824ab65d711ac31 三文件差异已审核；明确授权后 PR #281 Squash 合入 main 06ded5a3a05866d485a42c90be85f307997b5089，文件树 dbba4b3574d6328ec45e9229bff4b829d965159e 与验收提交一致。仅关闭首批发布生命周期及归档负向门禁，不重复既有专项。

本批在固定 `.artifacts/sparkplug-broker` 增加实际本地 ZIP 取证入口；显式确认、不接受路径或版本参数、不自动下载，拒绝目录/链接/联接/硬链接及长度漂移，有界读取前后复核文件身份、关闭描述符后复用已验收 SHA-256 门禁。双包匹配仅证明本次读取字节，后续使用必须重新绑定同一不可变内容；不宣称路径并发攻击完全不可行。RBAC 内存候选按固定 File RBAC 4.6.20 的 Permission、ExtensionConfig、CredentialsValidator、CredentialsHasher、Hashing 及 FileAuthAuthenticator 源码生成两个独立角色和十条精确权限；Gateway 五主题仅 SUBSCRIBE/ONE/NOT_SHARED，Edge 仅 PUBLISH，NDEATH 为 ONE、其余 ZERO，全部非 retained；固定 HASHED 与 next-extension-instead-of-fail=false，无默认示例身份、任意主题、控制写入或共享凭据。规范 43 字符 Base64URL 密码由后续受控会话生成，内存候选使用原始 UTF-8 字节、32 字节独立随机盐、210000 次 PBKDF2-HMAC-SHA512、64 字节摘要的上游三段式；迭代数为本项目候选选择，实际 Java 兼容和认证性能待验证。不打印或持久化明文或哈希，不创建秘密文件，不启动 Broker。

实际发行包正向取证、固定 JRE 与 OCI 镜像供应链、受控网络和运行时权限及 SP-B01～08 仍待完成；A9-14b2 未整体关闭。A9-07 独立推进。

## 2026-12-07 · A9-14b2 实际来源验收与独立 Broker 镜像审核候选

维护者 Windows 在 PR #282 完成来源 6/6、RBAC 4/4，零失败、取消、跳过；共享配置 11 个 TSConfig 消费端、中文 631 文件、Vite+ 782 个格式文件/596 个受检文件零警告、Lint 与类型错误、111 份 Markdown 及 Git 差异检查通过。两份实际官方 ZIP 合计 108580531 字节，真实入口返回 SPARKPLUG_BROKER_SOURCE_VERIFIED，两个长度与 ADR-0081 固定 SHA-256 完全一致，artifactBytesVerified=true，imageSecurityVerified、extensionCompatibilityVerified、startupAdmitted、brokerStarted 均 false。四文件格式提交 e9450ae74b199be33af3042a2c949a16347357cf 经审核仅排版，明确授权后 PR #282 Squash 合入 main 87f85b627f1acdd0fc7a622dc8fe989025e82d9c，验收与合并文件树 1d26ce6ec2d13c110be45939f7f9fe2aaaf2a27f 一致。实际来源完整性专项关闭，后续复用原 ZIP。

本批继续实现只读 ZIP 布局与基础 JRE 取证。复用同次真实归档读取、长度及 SHA-256 校验后的缓冲区，不再次按路径读取内容；新增仅适用于固定 Gradle 发行的有界中央目录与本地头审核，拒绝多卷、ZIP64、归档注释、加密、路径穿越、链接类型、大小写重复、文件/目录冲突、越界、重叠记录及异常膨胀声明。记录 Broker/RBAC 条目数、目录投影 SHA-256、JAR 路径、SBOM 路径及扩展根；核对固定关键文件，默认 allow-all 扩展及示例凭据必须排除。该审核只比较目录与本地头，未解压或校验全部载荷 CRC，不是通用安全解包器，也不证明 SBOM 完整或后续使用字节不变。实际固定 ZIP 内部形状尚待本机核验。

固定上游 [gradle/oci.versions.toml](https://github.com/hivemq/hivemq-community-edition/blob/fcc2244fa3ee9c96dc1c57bda2679328a47756e0/gradle/oci.versions.toml) 声明 docker.io/library/eclipse-temurin:21-jre-noble@sha256:d093fd300f28471656f523ae8ea59860c29d437a82f5cfba02a102d1b316f6b4。仅用作官方构建基线，不代表最新或安全选择。复用现有 Windows 本机 Docker Desktop 连接门禁；按原始索引 SHA-256、唯一 Linux AMD64 描述符、平台清单原字节长度与 SHA-256 核对，输出平台及 config 摘要和层数；随后 Docker Scout 对该平台固定摘要扫描，不过滤严重性或未修复漏洞，发现漏洞退出 2，扫描失败退出 1，零发现仍不授予启动。只查询/扫描注册表，不拉取到本机引擎、不创建镜像或容器；扫描器自身可能下载层到缓存。

根据固定上游 [config.xsd](https://github.com/hivemq/hivemq-community-edition/blob/fcc2244fa3ee9c96dc1c57bda2679328a47756e0/src/main/resources/config.xsd) 新增未接线的 sparkplug-broker-config.xml：仅一个 1883/TCP 实验监听，禁止 retained、通配、共享订阅及 Topic Alias，session expiry 上限 0、内存持久化、8 连接、16 队列、4096 字节报文、接收最大值 4、QoS 上限 1，禁用匿名用量统计。具体数值为非生产候选，尚待实际 Schema/解析与协议验收；0.0.0.0 仅允许未来已核验 internal 网络中使用，绝不发布宿主端口。固定上游 run.sh 默认启用无认证 JMX，OCI 构建还声明 HIVEMQ_ALLOW_ALL_CLIENTS=true、WebSocket 8000 和数据/日志 VOLUME；不得直接采用默认启动或镜像配置，后续明确禁用 JMX、排除 allow-all 与示例凭据、验证临时写入和实际运行边界。当前没有 Dockerfile 或 Compose 启动入口。

下一步根据真实 ZIP 目录与 JRE 扫描结果确定固定基础镜像并构建只读候选、验证实际 SBOM/许可证及运行隔离，SP-B01～08 仍未执行。不得提前启动。A9-07 独立推进。

## 2026-12-07 · A9-14b2 归档与 JRE 实测、非生产漏洞治理边界

PR #283 Windows 专项 15/15、零警告及 111 份 Markdown 通过，真实归档布局（49/7 项）和固定 Linux AMD64 JRE 平台身份取证通过。实际 Docker Scout 报告 260 项漏洞，退出 2。维护者明确要求“不覆盖生产部署的漏洞，不用修复”。仅限明确不进入生产部署、发布制品、正式构建/依赖链且不危及开发主机、正式凭据及其他环境的第三方实验组件，保留风险登记并暂缓专项修复，不追求漏洞清零、不对同一固定历史报告重复扫描，不阻塞独立功能研发。当前固定 JRE 风险不宣称已修复、不可利用或已批准真实运行；保留 JRE_SCAN_FINDINGS 及原退出码 2。实际组合镜像、SBOM/许可、独立隔离和单次启动授权另行验证，生产安全及工业只读门禁不变。

仓库核对：当前 Server/Web/Demo Dockerfile、基础及业务 Compose 无 HiveMQ/Temurin 直接装配引用；但根 .dockerignore 未排除 .artifacts/，Server/Web 构建阶段存在 COPY . .。后续必须补齐实验归档构建上下文排除并复核发布/CI 输入；不能仅凭 Git 忽略宣布生产隔离通过。此为生产相关边界待办，不属于实验漏洞暂缓修复。

下一批聚焦固定内容装配、XSD、SBOM/许可和独立网络；不围绕本次实验 JRE 发现重复修复与扫描。详见 [风险登记](SPARKPLUG_LAB_IMAGE_RISK_REVIEW.md)。SP-B01～08 未关闭，A9-07 独立推进。

## 2026-12-07 · A9-14b2 独立候选镜像装配与正式构建上下文隔离

维护者 Windows 在 PR #283 从 80e7b891 快进至 d96ea544 后，实际 vp check 787 个格式文件、600 个受检文件零警告/Lint/类型错误，docs:check 112 份 Markdown 及 Git 差异检查通过。结合此前 15/15、实际 49/7 归档布局、固定 JRE 平台取证和 260 项风险登记，明确授权后 PR #283 Squash 合入 main 0ca4899886b977a64b51cda749a1eae6f8bbd312，合并树 72fc6aaaeabc5e084a8dfc9da1500f32daa7c7d7 与远端验收提交 d96ea5442ea91eb4515574e7fe12bb13bdfe3a6b 一致。原 JRE_SCAN_FINDINGS 与退出 2 不变，不重新要求同一非生产基线漏洞清零或扫描。

本批修正根 .dockerignore，明确排除 .artifacts 与 **/.artifacts；仓库树无 Dockerfile 专用 dockerignore 覆盖规则。现有根上下文 Server/Web 的 COPY . . 不再按原规则包含实验归档；此为构建上下文配置修复，真实生产镜像与 CI/发布制品仍未重新构建核验。新增独立构建入口复用同次双 ZIP 长度/SHA-256、实际 49/7 目录投影摘要、固定 Broker 配置 SHA-256。按固定上游发行路径提取 10 个 Broker 文件（JAR、XSD、logback、双 SBOM、四个第三方许可材料及 README）、3 个 RBAC 文件（描述符、JAR、LICENSE），替换两份自有配置，共 15 文件；STORE/DEFLATE 仅对选定文件有界解码，验证长度、CRC32、压缩输入消耗，单文件最多 256 MiB，复用既有 512 MiB 每归档膨胀上限。排除 allow-all、官方启动脚本、示例凭据及所有非白名单文件；不提供通用解包路径，不执行 JAR、不生成真实凭据。SBOM 与许可文件仅装配并记录摘要，未完整审阅许可证、实际 XSD 或运行时兼容。

真实显式入口仅复用既有 Windows 本机 Docker Desktop Linux 命名管道门禁，拒绝外部构建器覆盖，选择默认 Docker driver（[Docker 官方说明](https://docs.docker.com/build/builders/)）。在系统临时目录生成单独 context（Dockerfile 与 payload，不传仓库根、源码、原 ZIP 或凭据），固定获取 Linux AMD64 Temurin 平台清单 sha256:540a2213eec76caba2ed5ec727034267a0537c98e94d0d469003f5db909fee72，核对配置 Image ID sha256:c0354c31371187cc74d3db319eb0d02e4fe5e748a5a680baab9897e1b9e47762 与五层；显式 docker build --builder default --platform linux/amd64 --network none --pull=false --load --metadata-file，不含 RUN/ADD/VOLUME/EXPOSE，不执行安装、升级或第三方入口。仅 COPY 固定 payload 至 /opt/hivemq，UID:GID 10000:10000、默认 ENTRYPOINT 为 /bin/false、候选实验标签、无默认 CMD/端口/卷；构建允许固定基础镜像网络获取及元数据解析，不等于完全离线。由 Buildx 配置摘要读取实际本地候选 Image ID，核对基础 DiffID 前缀与独立追加层、平台及配置；不覆盖固定标签、不推送、不开启运行容器或网络。临时上下文成功或失败均尝试回收，独立保留主故障与回收故障。保留本地构建候选和缓存；仅成功取得上述证据后输出 SPARKPLUG_BROKER_CANDIDATE_BUILT、15 项载荷摘要、contextReclaimed=true，imageSecurityVerified=false、extensionCompatibilityVerified=false、startupAdmitted=false、brokerStarted=false。默认拒绝入口不是恶意宿主覆盖的安全边界，后续实际运行仍须独立准入。

A9-14b2 实际构建后仍须核对固定组合镜像内容、SBOM/许可、XSD、运行时挂载与独立启动许可；A9-14b3 集中执行真实 ACL/Will，不为已登记的非生产 JRE 发现重复清零研发。A9-07 独立推进。

## 2026-12-08 · A9-14b2 Docker 存储身份兼容候选

PR #284 真实构建曾在固定 JRE 基础身份阶段退出 1。根据 Moby 传统与 containerd 两条 ImageInspect 实现，`Id` 在两种存储后端的含义不同；候选修复将配置摘要与目标 Descriptor 分开核验，并用 Buildx metadata 同次绑定候选配置摘要、目标摘要和 descriptor。新增八项身份回归及一项 containerd 构建流程替身测试，保留原八项。最新 Windows 17 项专项、正式质量链及真实 Docker 构建仍待验收；SP-B01～08 不关闭，Broker 不启动。

## 2026-12-08 · A9-14b2 候选镜像导出身份修复

Windows 17 项专项及质量链已通过，基础镜像身份阻塞解除；真实构建后 metadata 身份审核未通过。E-236 修复 Buildx prefer-image-digest 与 OCI index 合法缺省配置摘要契约，保持目标摘要与实际本地描述符精确绑定。协作 22 项专项通过，最新正式 Windows 与真实候选身份仍待验收。A9-14b2 未关闭，A9-14b3 启动/ACL/Will 互操作尚未执行，既有非生产 JRE 风险不重复扫描。

## 2026-12-08 · A9-14b2 实际候选构建通过，质量收尾

维护者 ae1d8507 的实际候选构建已通过（退出码 0，sha256:43e47ec92787b437e9695763ef86e901bf8ff50816a5c7e541206ceb49d6fa7f），E-235/E-236 关闭构建阻塞；22 项专项通过，E-237 两条 Vite+ 警告修复候选待正式复验。后续 A9-14b2 内容取证与 A9-14b3 隔离运行/ACL/Will 互操作复用该候选，不重新选型、下载、扫描或重建。先独立核实实际镜像内容、XSD、SBOM/许可和运行隔离，再另行审核启动准入；SP-B01～08 和生产门禁不关闭。

## 2026-12-08 · A9-14b2 镜像构建验收关闭与独立内容取证候选

维护者 Windows 在 f6971257c89991550a297826285af0eb3d976ddc 实测专项 22/22（322.6828ms），共享配置 11、中文 639、Vite+ 791/604 零警告错误、112 份 Markdown 通过；结合 ae1d8507 真实构建退出码 0，E-235/E-236/E-237 对应阻塞关闭。明确授权后 PR #284 Squash 合入 main c0b5d90362c1c122b79b090132545968e1ef4405，验收与合并树完全一致。

A9-14b2 下一批复用实际候选，新增 OCI 文件内容取证候选（15 项局部回归通过），正式质量链与真实镜像导出待验收。内容、XSD/许可语义和隔离准入分别取证；不启动 Broker，不重复固定 JRE 风险扫描。A9-14b3 真实 ACL/Will 与 SP-B01～08 仍待后续。

## 2026-12-08 · A9-14b2 镜像内容验收关闭与固定元数据审核候选

维护者 Windows 在 e32c27b3 快进工作区完成中文文案 642 文件、Vite+ 794 个格式文件/607 个受检文件零警告、Lint 与类型错误、112 份 Markdown 及 Git 差异检查；随后格式提交 9b923a1c65566c32056c85b84c0a0cf0e2c5031a 已推送。三份 MJS 排版差异经审查未发现业务逻辑或断言变化；结合此前 15/15 与真实镜像内容取证退出码 0（5+2 层、15 文件、116284248 字节、归档已回收、未创建容器），E-238 中文门禁及候选镜像内容取证专项关闭。经维护者明确授权 PR #285 Squash 合入 main 0512cc321f0cf935a736b19923766e881c6a58f0，Git Tree 1901007bf5affdc8e80aa400b02f236f0f0b035e 与验收提交完全一致。不冒称最终格式提交再次运行实际 Docker。

新增固定元数据审核候选：读取原本机两个固定官方 ZIP，复用已审核同次字节、目录与 CRC 读取逻辑，仅读取 11 项上游小型材料及 2 项自有配置（13 项合计预计 320450 字节）；逐项与已验收候选镜像库存长度和 SHA-256 匹配，不重新解码两个大型 JAR，不重新导出镜像，不改变固定候选 ID。复用系统 Windows PowerShell 的 .NET XML SchemaSet/XmlReader，仅通过标准输入传递 Base64 材料，固定编码命令、无 shell、无 profile、15 秒超时、输出有界；禁止 DTD、外部 XML 解析、include/import/redefine，先实际编译 XSD 并验证固定 Broker XML，再检查错误根节点负向对照。仅验证 Broker config.xsd，不验证 RBAC 扩展配置 schema、实际扩展 ABI 或运行行为。分别解析 CycloneDX JSON 和 XML 根及顶层组件，统计有/无非空许可声明的数量，不假定两种文件计数相同、不认定声明合法或完整，也不证明全部依赖、JRE 或扩展许可合规。实际成功才报告 SPARKPLUG_BROKER_METADATA_REVIEWED、configSchemaVerified=true、licenseInventoryCollected=true；licenseReviewComplete、imageSecurityVerified、extensionCompatibilityVerified、startupAdmitted、brokerStarted、containersCreated 均 false。

继续禁止启动或创建 Broker 容器，禁止真实设备、宿主端口、生产凭据和生产发布，不升级依赖、不安装 Java、不重扫已登记 JRE 风险。许可声明数量仅为后续人工审查输入；扩展和 JRE 实际第三方许可材料、组合镜像安全与运行隔离证据仍待取得。运行隔离下一步须绑定固定 Image ID，验证 internal 网络、非 root、只读根、无宿主可写挂载或 Docker Socket、capabilities 全部移除、no-new-privileges、独立秘密租约、资源限额及同会话回收。此处仅定义门禁，不提供运行入口，不宣称实际隔离通过。SP-B01～08 与生产安全准入不关闭。

## 2026-12-08 · A9-14b2 固定 XSD 实测关闭与组件级许可证据候选

维护者 Windows 在 PR #286 初始候选完成专项 8 通过、0 失败、1 个非 Windows 平台拒绝专项跳过（1233.3084ms），实际 .NET XML 正负对照与 DTD 拒绝通过；共享配置 11 个 TSConfig 消费端、中文文案 644 文件、Vite+ 796 格式/609 受检零警告、Lint 与类型错误、112 份 Markdown 和 Git 差异检查通过。最终格式提交 b3c3f3add209ce13857944352c761d237dd2bf2e 两份 MJS 排版差异经审核未发现业务逻辑或断言变化。真实固定元数据审核 SPARKPLUG_BROKER_METADATA_REVIEWED、退出 0，13 文件、320450 字节、CycloneDX 1.6 JSON/XML 均 58 个顶层组件、57 项声明存在、1 项缺少声明；configSchemaVerified=true、licenseInventoryCollected=true，其余安全、合规、兼容、启动和容器创建标志 false。维护者明确授权后 Squash 合入 main 847d7d399c5f35bd06fa4d38488bb8f583c1fbce，合并树 4f676d076b7f26b27dfdfdef0bd909dc2d2bfee7 与验收树完全一致。仅关闭固定 Broker XSD 与元数据统计专项。

新增独立组件级许可证据审核入口，复用本机固定官方双 ZIP 及已验收镜像 sha256:43e47ec92787b437e9695763ef86e901bf8ff50816a5c7e541206ceb49d6fa7f 的实际库存：仅提取 JSON/XML 两份 SBOM、四份 Broker 第三方许可材料和 RBAC LICENSE 共 7 项（固定预计 288444 字节），先逐项核对长度与 SHA-256，再读取两份 SBOM。Windows 固定系统 PowerShell 只读 XML 解析，Base64 标准输入、无 shell、无 profile、禁止 DTD/外部解析，15 秒及 2 MiB 输出上限。依据 [CycloneDX 1.6 JSON Schema](https://github.com/CycloneDX/specification/blob/1.6/schema/bom-1.6.schema.json) 与 [XSD](https://github.com/CycloneDX/specification/blob/1.6/schema/bom-1.6.xsd) 的 licenseChoice，独立投影顶层组件的 type/group/name/version/purl/bom-ref，保留原许可 ID、名称、表达式及 acknowledgement；不解析表达式语义，不下载许可 URL。拒绝重复身份或 BOM 引用、非法/控制字符、混合许可表达式、额外或篡改材料及越界数量；组件和许可排序使用显式比较器，不改变原值。同一身份以完整投影逐项比较，区分缺失组件与空许可声明，输出 missingJson、missingXml、mismatches、components；即使计数相等也不伪造身份或声明一致性。真实固定入口必须仍为 JSON/XML 各 58 项、各 1 项缺失，否则拒绝。

该报告仅比较限定的组件和声明字段，不证明完整 CycloneDX Schema、全部依赖覆盖、许可证合法性、许可文本内容合规、许可义务满足、RBAC/JRE 传递组件或运行安全。五份许可文本仅核对固定摘要，未完成逐项人工审阅；不根据 PURL/名称猜测缺失许可证、不自动写入风险接受。licenseReviewComplete、imageSecurityVerified、extensionCompatibilityVerified、startupAdmitted、brokerStarted、containersCreated 均 false。保留既有 XSD 通过证据，不重复构建、镜像导出、XSD 核验或历史 JRE 漏洞扫描。运行隔离及扩展兼容仍待独立完成，不创建或启动容器，不开放生产网络、真实设备或写入；SP-B01～08 不关闭。

## 2026-12-08 · A9-14b2 组件许可证据实测与上游补证

真实固定 Broker SBOM 58 项逐项一致，缺失声明定位 javax.annotation:javax.annotation-api:1.3.2，已取得固定上游 POM、LICENSE 与源文件头补证；制品许可义务、扩展和隔离准入未关闭。

本轮日志未包含 git commit/push，远端 PR #287 在补录前仍为 12899920aa658fab7d32c98a8fe8fd849f95d3f6；不能证明本地格式化结果已经进入远端文件树。维护者已授权继续及合并，但先同步本地格式差异，核实最终提交后再执行 Squash。当前仅补录文档，原两份已实测 MJS、命令、测试和依赖均未改变；PR 保持 Draft，Assignee adui-dev，不要求重复已通过的许可证据提取、XSD、构建、导出或 JRE 扫描。

下一批隔离候选集中推进：复用 `scripts/sparkplug-broker-build-identity.mjs` 的固定基础/候选身份门禁、`scripts/docker-opcua-lab.mjs` 的本机 Docker Runner 和既有 MQTT 停止态资源台账设计，不再独立重复内容取证。先实现纯编排模型及负向回归：唯一随机会话资源标签、固定镜像 ID、默认 `/bin/false` 禁止启动、独立 internal bridge 网络、无宿主发布端口、非 root 10000:10000、只读根、cap_drop ALL、no-new-privileges、禁 privileged/设备/host namespace/Docker Socket/宿主可写挂载、有限 CPU/内存/PID、禁止自动重启、秘密与可写目录受控临时空间。未来实际停止态创建与运行态检查分离；创建之前需明确授权与环境安全复核，检查容器、网络、挂载及资源标签的实际 Docker inspect 结果、异常回收与无残留，不能仅以静态模型宣称隔离通过。实际 RBAC 加载、匿名拒绝、扩展兼容、SP-B01～08 与协议 Will 验收须在真实安全准入和单次运行授权后执行；本轮没有实现或执行隔离代码、未创建/启动容器、无生产设备或写入。

## 2026-12-08 · A9-14b2 许可证据验收关闭与停止态隔离候选

组件级许可证据及上游缺失项补证 PR #287 已合并。新增固定候选独立停止态编排与回收候选，10 项局部专项通过，真实创建与隔离待 Windows。

Windows 集中验收：`pnpm run test:sparkplug:broker:stopped && pnpm run config:check && pnpm run messages:check && vp check --fix && vp check && pnpm run docs:check && git diff --check`。全部通过后，维护者若明确选择实际停止态创建，执行 `pnpm run sparkplug:broker:stopped --confirm-sparkplug-stopped-only`；预期 SPARKPLUG_BROKER_STOPPED_ISOLATION_VERIFIED、containersCreated=1、networksCreated=1、resourcesReclaimed=true、residualResources=false、stoppedIsolationVerified=true；runtimeIsolationVerified、secretFilesCreated、licenseReviewComplete、imageSecurityVerified、extensionCompatibilityVerified、startupAdmitted、brokerStarted 均 false，退出码 0。失败不得重复执行、强制删除或通过放宽安全校验绕过，应先保留实际诊断并确认归属。

停止态配置及回收证据不是实际挂载权限、网络隔离或 JVM/扩展加载证明。512 MiB/1 CPU/128 PID 为停止态实验建议限额，未作 HiveMQ 性能容量承诺；后续真正运行须单独核对 Java 写入目录、JVM 资源、独立秘密租约、扩展和许可义务及镜像安全，独立取得启动授权，不能启动本停止态容器（入口固定 /bin/false，日志关闭）。SP-B01～08 不关闭，不接入现场或开放写入，不重建/重新导出镜像、不重复 XSD、许可证据提取或历史 JRE 扫描。

## 2026-12-08 · E-239 停止态网络核验修复候选

维护者 Windows 在 PR #288 初始候选实际停止态专项 10/10（180.1878ms），零失败/取消/跳过；共享配置 11 个 TSConfig 消费端、中文 648 文件、Vite+ 800 格式文件/613 受检零警告、Lint 与类型错误、112 份 Markdown 和 Git 差异检查通过。三份格式化提交 `1623ac080ecf1df09c3520b4a4538061f57e1bf9` 已推送并核对远端。实际 `pnpm run sparkplug:broker:stopped --confirm-sparkplug-stopped-only` 报告重复前缀的独立网络身份或隔离不匹配，退出 1，未取得停止态验收。按控制流故障位于网络创建后的校验，未进入容器创建；未报告回收失败，不代表独立现场残留复核已取得。

原 verifyNetwork 将十余项检查合并，`!empty(network.Options)` 拒绝所有非空选项。Docker 官方 [dockerd 默认网络选项](https://docs.docker.com/reference/cli/dockerd/#default-network-options) 明确给出自动注入 host_binding_ipv4=127.0.0.1、MTU=1234 的 inspect 示例；[bridge 文档](https://docs.docker.com/engine/network/drivers/bridge/#options) 定义两者用途；[Moby createNetwork](https://github.com/moby/moby/blob/master/daemon/network.go) 已获取源码 Blob `efa72c13f57d604a53f89a1a6259e68b6496a3d6`，确认 daemon DefaultNetworkOpts 与 create.Options 合并后返回 DriverOptions。此为已验证的兼容缺陷，但实际 Windows 网络 inspect 原始字段未提供，不能断言它是现场唯一根因。

仅在已格式化的远端源码补入限定兼容与诊断：Options 仅接受空表示或 MTU 字符串 0/576～65535、默认端口绑定 127.0.0.1/0.0.0.0；未知选项（包括 nat-unprotected）、非法值和数组均拒绝，不回显外部字段名或值。默认绑定地址的兼容只针对该停止态无端口发布契约，不意味着许可发布端口。创建明确 `--ipv4=true` 并要求实际 EnableIPv4=true，保持 Internal=true、EnableIPv6=false、bridge/local、Ingress/Attachable=false、精确身份和网络成员检查，增加固定字段诊断，消除内部重复前缀。其他容器、启动、镜像、资源回收逻辑、依赖和质量脚本不变。

PR #288 保持 Draft、Assignee adui-dev，E-239 待真实复验。新代码可定位不匹配的固定字段，但不能宣称现场故障已解决。Windows 定向执行 `pnpm run test:sparkplug:broker:stopped && pnpm run messages:check && vp check --fix && vp check && pnpm run docs:check && git diff --check`，预计 13/13；通过后维护者显式重试一次 `pnpm run sparkplug:broker:stopped --confirm-sparkplug-stopped-only`。脚本仍先查询旧残留，失败时保留诊断，不强制删除或自动重试。未完成真实停止态隔离、完整许可、安全、扩展或启动门禁；不启动 Broker、不重建/扫描/导出镜像、不重复许可证据或 XSD。

## 2026-12-08 · A9-14b2 停止态验收关闭与临时凭据租约候选

PR #288 真实固定停止态隔离及回收已通过并合并，E-239 实机阻塞关闭。新增 Windows 临时凭据租约候选，主机权限、哈希与回收待实机，后续只读挂载及扩展兼容另行核验。

Windows 集中质量：`pnpm run test:sparkplug:broker:secrets && pnpm run test:sparkplug:broker:rbac && pnpm run test:mqtt:docker:ntfs && pnpm run config:check && pnpm run messages:check && vp check --fix && vp check && pnpm run docs:check && git diff --check`。新专项预计 10 通过/1 非 Windows 平台跳过，原 RBAC 4/4、MQTT NTFS 8/8，零失败零警告。质量通过后，维护者若明确选择本机临时凭据核验，执行 `pnpm run sparkplug:broker:secrets --confirm-sparkplug-secret-lease`。预期 SPARKPLUG_BROKER_SECRET_LEASE_VERIFIED、secretFilesVerified=3、directoryProtected=true、independentRolePasswords=true、rbacHashesVerified=true、readbackVerified=true、secretsReclaimed=true；dockerMountVerified、licenseReviewComplete、imageSecurityVerified、extensionCompatibilityVerified、runtimeIsolationVerified、startupAdmitted、brokerStarted、containersCreated 均 false，退出码 0。失败须保留脱敏诊断；如回收未确认，先核查本次目录归属，不自动重试或递归删除。

该阶段仅验证主机侧一次性凭据文件的 ACL、内容与回收，不是容器 UID 10000 文件访问、Docker 挂载、Java 内存/文件行为、实际 Broker 认证/授权或运行隔离验收。回收为逻辑删除，不承诺 SSD、备份或 JS 字符串内存的安全擦除，不抵御本机管理员、同用户恶意并发或进程强制终止。测试使用独立短命随机测试口令、注入的权限替身与本地临时文件，不是 Windows ACL 实测；真实入口不会以 POSIX 模式降级。现有固定候选镜像和停止态入口不改变，不重建、导出、扫描镜像，不重复 XSD、许可或停止态验收；不创建容器、不运行 Broker、不接入现场设备。完整许可义务、镜像安全、扩展兼容、SP-B01～08 与启动准入仍未关闭，下一批须独立准备受控只读挂载和扩展配置兼容证据。

## 2026-12-08 · A9-14b2 临时凭据实机关闭与只读挂载候选

PR #289 已合并，Windows 主机三文件权限、哈希及回收实机通过。新增只读凭据挂载候选，实际 Docker 联动仍待验收。

Windows 定向质量链：`pnpm run test:sparkplug:broker:mount && pnpm run test:sparkplug:broker:stopped && pnpm run test:sparkplug:broker:secrets && pnpm run config:check && pnpm run messages:check && vp check --fix && vp check && pnpm run docs:check && git diff --check`。预期挂载 8/8、停止态 16/16、租约 11 通过/1 个非 Windows 平台跳过、零失败零警告。质量通过后单次显式执行 `pnpm run sparkplug:broker:mount --confirm-sparkplug-credential-mount`，预期 SPARKPLUG_BROKER_CREDENTIAL_MOUNT_VERIFIED、dockerMountVerified=true、credentialMountCount=1、containersCreated=1、networksCreated=1、resourcesReclaimed=true、residualResources=false、secretFilesCreated=true、secretsReclaimed=true、plaintextRolePasswordsMounted=false、credentialReadVerified=false、runtimeIsolationVerified=false、licenseReviewComplete=false、imageSecurityVerified=false、extensionCompatibilityVerified=false、startupAdmitted=false、brokerStarted=false，退出 0。失败保留固定诊断，不自动重试或强制删除。

本批只验证 Docker 停止态挂载声明及主机租约联动，不能证明实际挂载可读性、UID/GID 10000 读取权限、JVM 文件访问、扩展配置解析/归档、认证或运行隔离。上游现代路径已在前批核实，旧路径覆盖仍须实际启动前独立检查。源文件权限沿用已通过的 Windows NTFS 核验，不修改全局 Docker 配置、不重新构建、导出或扫描镜像、不重复已独立验收的 XSD、许可和主机真实租约入口，不启动 Broker、不连接真实设备、不开放写入，完整许可、安全和 SP-B01～08 不关闭。临时文件逻辑删除不代表安全擦除，不能抵御同用户恶意并发或强制终止。

## 2026-12-08 · A9-14b2 只读凭据挂载入口阻塞与修复候选

维护者 Windows 在 PR #290 的旧代码上实际通过挂载 8/8、停止态 16/16、临时凭据 11 通过/1 个非 Windows 平台跳过，合计 35 通过、0 失败；共享配置 11 个 TSConfig 消费端、中文 652 文件、Markdown 112 份及 Git 差异检查通过。格式提交 8536856259fa2775baac2a9b29a19a018c5136cb 已推送。Vite+ 804 格式文件/617 受检文件仍有一条 eslint(no-control-regex) 警告，真实挂载入口在动态导入停止态模块时报告 unsettled top-level await、退出 13；维护者再次拉取仍为同一旧提交，重复验证未取得新的挂载证据。不能宣告本批验收通过。

E-241/E-242 修复候选：将原挂载错误类型、目标、来源校验、参数构造及双层挂载核验移至无副作用的 `scripts/sparkplug-broker-mount-contract.mjs`；停止态模块只依赖共享契约，原挂载 CLI 保留旧导出及显式确认参数，消除 CLI 顶层 await 动态导入与反向静态依赖的循环。来源检查逐码元拒绝 ASCII 0～31 和 127，原 CSV/路径/只读检查保持不变；不关闭 Lint 规则。

维护者快进到修复提交后执行 `pnpm run test:sparkplug:broker:mount && pnpm run test:sparkplug:broker:stopped && pnpm run config:check && pnpm run messages:check && vp check --fix && vp check && pnpm run docs:check && git diff --check`，预期挂载 10/10、停止态 16/16、零警告零错误；质量门禁通过后再单次显式执行 `pnpm run sparkplug:broker:mount --confirm-sparkplug-credential-mount`，要求原报告全部约束及退出码 0。

PR #290 保持 Draft，Assignee adui-dev；不改变固定镜像、权限租约、停止态入口 /bin/false、internal 网络、只读单文件绑定、精确回收或生产安全门禁，不新增依赖，不启动 Broker，不重复镜像构建、内容导出、漏洞扫描或已通过的独立主机凭据验收。

## 2026-12-08 · A9-14b2 只读挂载验收关闭与独立凭据读取候选

维护者 Windows 快进至 PR #290 修复提交 `08d49577e21edbac6ce6a42f1778c5cfa52cf1eb`，挂载 10/10（282.2611ms）、停止态 16/16（174.8592ms），零失败、取消和跳过；沿用旧提交未改变的临时凭据 11 通过/1 平台跳过，累计 37 通过/1 跳过。共享配置 11 个 TSConfig 消费端、中文文案 653 文件、Vite+ 805 个格式文件/618 个受检文件零警告、Lint 与类型错误、112 份 Markdown 及 Git 差异检查通过。格式化后工作区干净，无新增格式提交。真实固定候选镜像挂载返回 SPARKPLUG_BROKER_CREDENTIAL_MOUNT_VERIFIED、退出 0，唯一绑定、停止态隔离、Docker 资源及秘密回收均 true、无残留、明文口令未挂载；实际凭据读取、运行隔离、完整许可、镜像安全、扩展兼容、启动准入及 Broker 启动均 false。E-241/E-242 按 Windows 实测关闭。经维护者授权，PR #290 Squash 合入 main `c605703b6111353f94f000c16dad6d1c512394ae`，Git Tree `cd7ac07aa7d2e37fa6f2713df81d0472ec46e3f9` 与验收提交完全一致。

新增独立读取探针候选 `scripts/sparkplug-broker-read.mjs`，复用已验收固定 Image ID/平台清单、Windows NTFS 三文件租约与双层挂载契约。不修改原停止态 `/bin/false` 入口。真实入口只在 Windows 接受唯一参数 `--confirm-sparkplug-credential-read`，不接受用户镜像、命令、路径或设备目标。单次随机会话、同范围残留预检、唯一只读 credentials.xml、`--network=none`（不创建网络）、UID/GID 10000、只读根、ALL capabilities 移除、no-new-privileges、private IPC/cgroup、runc、64 MiB 内存与等额 memory-swap、0.5 CPU、32 PID、禁止健康检查、重启和日志，不发布端口、不挂载明文角色口令。固定镜像默认禁止 Broker 启动；新探针唯一例外覆盖入口为固定 `/bin/sh -c` 程序，仅调用固定 Linux id/stat/sha256sum，无 Java、HiveMQ、协议进程或外部命令注入。创建后核对真实容器身份、固定命令、环境、权限、网络和挂载，再启动一次性读取探针，退出后再次核验隔离和退出状态。

Windows 增量验收：`pnpm run test:sparkplug:broker:read && pnpm run test:sparkplug:broker:secrets && pnpm run test:sparkplug:broker:mount && pnpm run config:check && pnpm run messages:check && vp check --fix && vp check && pnpm run docs:check && git diff --check`；预期读取 13/13、凭据 12 通过/1 平台跳过、挂载 10/10，合计 35 通过/1 跳过、零失败和零警告。前序停止态隔离模块未改，不要求重复已通过的真实停止态、镜像构建、导出、漏洞扫描或独立临时租约入口。质量通过后，单次显式执行 `pnpm run sparkplug:broker:read --confirm-sparkplug-credential-read`；预期 SPARKPLUG_BROKER_CREDENTIAL_READ_VERIFIED、probeUid=probeGid=10000、probeContainersCreated=1、networksCreated=0、credentialMountCount=1、dockerMountVerified=true、credentialReadVerified=true、legacyCredentialAbsent=true、legacyExtensionConfigAbsent=true、extensionConfigReadVerified=true、resourcesReclaimed=true、secretsReclaimed=true、residualResources=false，其他运行准入标志保持 false，退出 0。

本批只证明限定探针内读取和文件路径契约，不证明 HiveMQ/JVM 实际读取、XML schema 完整合法、扩展 ABI、配置重载或归档行为、RBAC 认证授权和 Will、Broker 运行隔离、完整许可与镜像安全。未单独取得启动准入和授权时，licenseReviewComplete、imageSecurityVerified、extensionCompatibilityVerified、runtimeIsolationVerified、startupAdmitted、brokerStarted 均保持 false；SP-B01～08 不关闭，不启动 Broker、不接入真实设备、不开放写入或生产网络。探针使用的 Ubuntu coreutils 在固定镜像实际可用性待实机核验，缺失即失败，不拉取替代镜像、不扩大权限或改 ACL。

## 2026-12-08 · A9-14b2 凭据读取验收关闭与独立 JVM 预检候选

维护者 Windows 在 PR #291 完成读取 13/13、凭据租约 12 通过/1 非 Windows 平台跳过、挂载 10/10，合计 35 通过/1 跳过/0 失败；11 个 TSConfig 消费端、655 个中文文案文件、Vite+ 807 格式文件/620 受检文件零警告、Lint 与类型错误、112 份 Markdown 及 Git 差异检查通过。最终格式提交 `f699cb1698cc63e4020cb0a29fda926a95c35e90` 已推送，三份 MJS 差异审查仅格式调整，未发现业务或断言变化。真实固定镜像读取返回 SPARKPLUG_BROKER_CREDENTIAL_READ_VERIFIED、退出 0，UID/GID 10000:10000、单文件只读绑定、同一凭据与固定扩展配置读取、两旧路径不存在、资源和秘密回收均通过；无网络创建、无残留、无明文口令挂载。运行隔离、完整许可、镜像安全、扩展兼容、启动准入、Broker 启动仍 false。经维护者授权 PR #291 Squash 合入 main `7046d2b4d037415cc28bef89a224354875dbbbc9`，Git Tree `2193c7a550b2a5cb8455377e256b48215c3beedb` 与最终验收提交一致。

新增 `scripts/sparkplug-broker-jvm.mjs` 独立 Windows 确认入口，只允许 `--confirm-sparkplug-jvm-preflight`。复用已验收固定镜像及清单、NTFS 三文件租约、同一 XML 单文件只读挂载、无网络模式、UID/GID 10000、只读根、全部 capability 移除、no-new-privileges、private IPC/cgroup、runc、无端口、无日志、无重启、精确回收。只在新模式允许专用 `/tmp` 16 MiB noexec/nosuid/nodev tmpfs、256 MiB 内存及等额 memory-swap、1 CPU、64 PID、60 秒执行超时。原 Shell 读取模式的固定命令、64 MiB 内存、0.5 CPU、32 PID、无 tmpfs 和报告不变；两模式共享内部编排，不提供任意命令、路径、镜像或 JVM 参数注入端口。

Windows 增量验收：`pnpm run test:sparkplug:broker:read && pnpm run config:check && pnpm run messages:check && vp check --fix && vp check && pnpm run docs:check && git diff --check`，预期原读取 13 项加 JVM 7 项合计 20/20、零警告错误。质量通过后单次显式执行 `pnpm run sparkplug:broker:jvm --confirm-sparkplug-jvm-preflight`，预期 SPARKPLUG_BROKER_JVM_PREFLIGHT_VERIFIED、jvmParserVerified=true、sdkLinkageVerified=true、parsedUsers=2、parsedRoles=2、parsedPermissions=10、hashingFixtureVerified=true、validatorNegativeControlRejected=true、credentialArchiveCreated=false、credentialReadVerified=true、dockerMountVerified=true、两旧路径不存在、resourcesReclaimed=true、secretsReclaimed=true、residualResources=false，退出 0。固定 JRE 可执行文件、JAR 类布局/链接及资源预算仅候选，缺失或异常即拒绝；不启动 Broker、不自动重试、不修改 ACL 或扩大权限。

独立 URLClassLoader 的链接和 XML 解析不等价于 HiveMQ 实际扩展装载器、SDK Services 生命周期、定时任务、日志、归档、RBAC 认证/授权或 Will。licenseReviewComplete、imageSecurityVerified、extensionCompatibilityVerified、runtimeIsolationVerified、startupAdmitted、brokerStarted 均保持 false，SP-B01～08 仍待独立验证。不得据 JVM 预检成功自动授权 Broker 启动。无需重建镜像、重复扫描/导出或重新安装依赖；不接入真实设备、不开放写入。

## 2026-12-08 · A9-14b2 JVM 实机验收关闭与运行准入评审

PR #292 已合并，固定镜像 JVM 实机证据关闭，退出 0。下一阶段见 [Sparkplug 独立 Broker 运行准入评审](SPARKPLUG_BROKER_RUN_ADMISSION.md)。固定版本上游源码核实：run.sh 要求 home 可写且启用 OOM 堆转储；Broker 扩展系统和 RBAC 主类可能记录错误或无认证 provider 警告而不退出进程。后续保持只读根，固定独立启动入口，不能以进程或监听代替正反向认证；缺失扩展按外层门禁失败关闭。历史基础 JRE 风险修复延期不等于组合镜像风险接受；实际制品许可、组合镜像风险处置与独立单次授权仍缺失。本轮仅设计与文档，不创建/启动容器，不改依赖、配置或代码，不重复已通过专项。SP-B01～08 及所有运行/生产准入标志仍 false。

## 2026-12-08 · A9-14b2 运行准入评审验收关闭与 Java 风险补证候选

维护者 Windows 在 PR #293 完成 Vite+ 810 个格式文件、622 个受检文件零警告、Lint 与类型错误，113 份 Markdown 和 Git 差异检查通过。最终格式提交 `3f95f23c9bf5fe34951dd652310c5b3addcd7d0c` 已推送，实际差异仅一份 Markdown 表格排版。经维护者明确授权 Squash 合入 main `42ef6195640827d19d766257bdd9d9b47cb8e373`，Git Tree `2011fea6790e358c720fae43430843fcb9873a6a` 与验收提交完全一致。该文档合并不构成独立风险接受或 Broker 启动授权。

新增 `scripts/sparkplug-broker-risk-evidence.mjs`，只接受 Windows 本机唯一确认参数 `--confirm-sparkplug-java-risk-review`。复用现有固定发行包读取、受限 ZIP 提取和已验收候选库存，核对官方 SBOM JSON 与五份公开许可材料的长度、SHA-256 和 UTF-8 字节解码；确认原官方 SBOM 顶层 58 项，保留五份许可原文，供实际材料义务人工评审，不以摘要或上游 LICENSE 替代实际文件，不擅自选择许可证。复用现有本机 Docker Runner 及 `inspectFixedSparkplugImage` 前后核对固定组合镜像与平台清单，不接受可变标签、任意镜像、任意文件、任意命令或外部报告。

Windows 增量验收：`pnpm run test:sparkplug:broker:risk && pnpm run config:check && pnpm run messages:check && vp check --fix && vp check && pnpm run docs:check && git diff --check`，预期 10/10、零警告错误、113 份 Markdown。质量通过后只需一次显式 `pnpm run sparkplug:broker:risk --confirm-sparkplug-java-risk-review`；亦可直接用 `node scripts/sparkplug-broker-risk-evidence.mjs --confirm-sparkplug-java-risk-review` 将 JSON 标准输出保存至本机非生产临时文件，立即记录退出码，按需提供经审查的报告。预期状态为 SPARKPLUG_JAVA_SCAN_FINDINGS（退出 2）或 SPARKPLUG_JAVA_SCAN_NO_FINDINGS_REPORTED（退出 0），具体包数、缺项和风险数不得预填。两种均不签发启动许可。若退出 1 或报告不完整，保留固定诊断、不自动重扫或换镜像；优先定位实际 Scanner 格式/本地镜像解析或材料问题。默认 ready 仅运行新增离线测试。

本批新增的是固定组合镜像 Java 风险和实际许可材料取证能力，不是完整 SBOM、完整许可法律结论、漏洞可达性分析、镜像安全通过或风险接受。报告只在维护者显式命令后产生，不自动写入仓库或上传；原文与扫描输出仅供本机审核（分享前核对可能存在的本机路径等信息），不创建容器、网络或秘密，不启动 Broker、不重建、导出、拉取镜像，不重复基础 JRE 历史扫描，不新增第三方依赖，不开放生产和设备写入。licenseReviewComplete、imageSecurityVerified、riskAccepted、extensionCompatibilityVerified、runtimeIsolationVerified、startupAdmitted、brokerStarted 仍 false；SP-B01～08 不关闭。

## 2026-12-08 · A9-15 HTTP / REST 固定只读协议候选

维护者明确要求恢复工业协议扩展优先级。PR #299 已授权 Squash 合入 main `45bab004e5c9e0c50fe665f2e15b3c596d41c53a`；最终验收 `e25cc1c4e526d2be852af86ca7befd92f2887124` 与合并 Git Tree `58d38cd085bc4a2a2f2537c88fcb84ae4fc5793b` 完全一致。Windows 镜像构建专项 7/7、共享配置 11 个消费端、中文 668 文件、Vite+ 821 格式/633 受检零警告错误、113 份 Markdown 通过；固定 Edge 目标摘要 sha256:800dce8038ed07fc43b3a8c565c7edb23e9ef9187c004f2678d9cb96406010fa（12 层），Gateway sha256:e06a784e986472efe71d562fc772b2f1f1c15e8c23a762a35232889719a554a7（14 层），两者为 OCI index，配置摘要未取得，临时上下文回收。Sparkplug 深度取证暂缓，不视为 SP-B01～08、风险或运行准入通过，不重新构建或启动。

FR-003/004/007/009/010、NFR-001/002/003/005/006 的固定本机实验范围新增 `http-rest/local`；沿用共享 `ReadonlyGatewayDriver`、静态 Registry、Host/Runner 和 Core 采集契约。使用 Node 原生 HTTP，不增依赖。固定 `127.0.0.1:18485`、GET `/health` 和 `/v1/telemetry`，不接受地址、方法、路径、请求头、外部凭据或代理配置，不跟随重定向、不接受压缩。每次独立连接，整次操作 1500ms，响应头 8192 字节、正文 4096 字节上限，拒绝非 200、非 JSON、重复 Content-Type、非 UTF-8、截断、额外解析后字段、错误序号/质量/数值；等待请求和 Socket 关闭才交付。固定会话至多三次读，故障永久关闭，不自动重试；并发读拒绝，取消和 close 销毁在途请求。Tag `lab.http-rest.level` 映射 21/GOOD、22/UNCERTAIN、null/BAD；源时间缺失统一 null。版本化实验模板新增 `http-rest-local-v1`，累计 17 个模板、13 种非合成适配器（12 类接入协议或方式及 MQTT 上的 Sparkplug B）。固定响应序号只用于实验同会话，不证明通用 REST 防重放或来源认证。

独立模拟器只监听固定回环端口（仓库代码检索无同号结果，实际占用仍由 bind 拒绝），一次就绪、三次读取，normal/replay 两种固定模式；拒绝 POST、其他路由、凭据、请求体与重复就绪，最多八个连接、每 Socket 一个请求，CLI 唯一确认参数及模式，最长三十秒、信号关闭，不创建 Docker 容器。测试使用真实本机 HTTP，端口冲突不接管原进程；Host 联合测试 HTTP 与 Modbus RTU、Sparkplug B 离线驱动，验证正常 7 批及 HTTP 第二次旧序号拒绝时 5 批、三独立会话、snapshot/delta、Tag、值、质量、关闭和零重试。

仅新增固定非生产只读适配器；不支持任意 REST API、现场认证/TLS、动态 JSON 映射、网络发现、通用设备写入、生产可信上行或发布准入，不修改 Core Schema、双框架 UI、数据库或依赖锁文件。后续优先其他工业协议扩展，具体厂商协议、SDK 和阶段编号仍须按需评审，不将建议升级为已确认选型。A9-07 生产可信身份及 Sparkplug 未完成门禁独立保留。

## 2026-12-08 · A9-15 HTTP / REST 验收关闭与 A9-16 Mitsubishi MC / SLMP 候选

维护者 Windows 实际通过 HTTP / REST 12/12（含两个真实 HTTP 与两种离线协议共享 Host 场景）、Registry 15/15，累计 27/27、零失败取消或跳过；Core 构建、Gateway TypeScript、共享配置 11 个消费端、中文 671 文件、Vite+ 824 格式文件/636 受检文件零警告、Lint 和类型错误、113 份 Markdown 及 Git 差异检查通过。最终格式提交 `de5c384bdb05fcdadaa10b04484facc40108c719` 五个文件经差异审查未发现业务逻辑或断言变化，维护者授权 PR #300 Squash 合入 main `2835aaa17415461ce69cfb539666ba4f01bb8cd4`；Git Tree `7c993fbb60b3d84e2d2c18f08a91bc81256c72ac` 与验收提交完全一致。HTTP / REST 固定本机模拟专项关闭，不代表任意第三方 API 或生产准入。

A9-16 依 [三菱 SLMP Reference Manual](https://dl.mitsubishielectric.com/dl/fa/document/manual/plc/sh080956eng/sh080956engn.pdf) 第 4 章及 5.2 节，采用 4E 二进制帧、0401/0000 固定读字，使用递增事务序号关联同一 TCP 连接的请求和响应。选择固定自身站路由、D100 一个无符号字、原始值 0～1000 按 0.1 缩放至 0～100% 规范液位 `lab.mc.level`；成功输出 GOOD、sourceTimestamp=null，不虚构设备时间或设备质量。仅开放 `mc/local` 静态 profile，新增 `mc-local-v1` 冻结模板，累计 18 个模板、14 种非合成协议标识（包括 MQTT 上的 Sparkplug B，不将它重复计为新传输协议）。不新增第三方依赖或改变锁文件、Core、双端、正式 Server 与既有协议。

驱动使用 Node 原生 TCP，固定回环 IPv4 127.0.0.1:15016，单连接单在途操作，两次读取预算，监视定时器一秒、宿主单操作 1500ms 为本批候选参数。固定 25 字节请求、17 字节正常响应，逐段检查帧型、事务序号、保留区、路由、长度、结束码；拒绝旧序号、超长、截断、非零结束码、越界值和无请求数据，失败关闭等待 Socket close，不在原实例重连；同一连接内拒绝旧序号不等于跨连接防重放或消息认证。独立模拟器使用手写固定金样，仅允许一个连接、两次读取、normal/replay 固定模式，空闲 2000ms、显式确认 CLI 最长 30 秒，拒绝非固定请求及多余连接；关闭同时等待监听和本次已登记 Socket close，端口可重新绑定。模拟器不提供任意地址、写入、远程控制或生产 PLC 能力。

Windows 集中增量验收：`pnpm run build:core && pnpm run test:gateway:mc && node --test apps/gateway/test/adapter-registry.cases.mjs && pnpm run typecheck:gateway && pnpm run config:check && pnpm run messages:check && vp check --fix && vp check && pnpm run docs:check && git diff --check`。预期 MC 专项 12/12（新增两项实际 MC + Modbus RTU 离线 + Sparkplug 离线共享 Host 正常与故障隔离，分别 6/5 批），Registry 16/16，零失败及零警告；新增专项已纳入 test:gateway 与 ready，配置检查断言入口。无需启动外部模拟器或 Docker，无需重复此前通过的 HTTP / REST 或 Sparkplug 专项。

本批为有限 MC / SLMP 4E 固定本机只读实验候选，不代表 3E、ASCII、其他设备类型、批量多点或任何三菱实际 PLC 兼容性。生产设备、通用写入、正式认证和可信上行仍待独立安全授权；不使用真实现场设备，Sparkplug 深度取证暂缓，原未完成门禁保持拒绝。后续按维护者已确认的扩展方向优先评审 Omron FINS；不凭本批模拟器声称生产级协议支持。

## 2026-12-08 · A9-16 MC / SLMP 验收关闭与 A9-17 Omron FINS 候选

维护者 Windows 在 PR #301 实际通过 MC / SLMP 12/12（含两个共享 Host 联合场景）和 Registry 16/16，累计 28/28、零失败、取消或跳过；Core 构建、Gateway TypeScript、共享配置 11 个消费端、中文 674 文件、Vite+ 827 个格式文件及 639 个受检文件零警告、Lint 和类型错误、113 份 Markdown 及 Git 差异检查通过。最终格式提交 `847f7e8f66446e8005a2ff091c4b64aa107004e7` 三个文件经审查未发现业务或断言变化。维护者明确授权后 Squash 合入 main `681cafdf680c6aa91c2d966ce535ecabef781eaf`，合并 Git Tree `c309a86eeaf2a4bd6dba5c99bd17eb79aada773b` 与最终验收提交完全一致，已二次核对。MC 固定本机实验关闭，不代表生产设备接入。

A9-17 参考欧姆龙 [W342 通信命令参考手册](https://assets.omron.eu/downloads/manual/en/v6/w342_cs_cj_cp_nsj_communications_commands_reference_manual_en.pdf) 5-1-1 命令表及 [W421 以太网单元手册](https://www.omron-ap.com/data_pdf/mnu/w421-e1-04_cs1w_cj1w-etn21.pdf?id=1992) 7-3 节公开的 FINS/UDP 命令示例摘录（完整 PDF 页面未能打开）。仅实现 FINS/UDP 固定本机 IPv4 127.0.0.1:19617，显式回环临时源端口、连接型 UDP 套接字限制对端；固定逻辑节点 2 到 1、0101 MEMORY AREA READ、0x82 DM100 一个字，18 字节请求、16 字节正常响应；核对方向、路由、SID、命令、结束码及长度。仅成功的原始无符号字 0～1000 按 0.1 缩放，映射 lab.fins.level、GOOD、sourceTimestamp=null，不虚构设备源时间。两次读取、单在途、1500ms 整操作预算、固定 SID 1/2 为实验选型，任何报文或传输故障关闭并等待 Socket close，不在原实例重连，不开放动态地址、命令或凭据。UDP connect 仅表示本地传输就绪，不证明对端连接、认证或可达；同一会话 SID 校验不证明跨会话防重放、来源真实性或设备质量。

独立模拟器使用手写金样，normal/replay 两种模式，仅接受两次固定请求、锁定首个合法回环对端端口，拒绝写入、地址变化、多余报文及其他对端；四次拒绝后关闭，确认 CLI 最长运行 30 秒。新增 `fins/local` 静态 profile、`fins-local-v1` 冻结模板，累计 19 个版本化模板、15 种非合成适配器标识（包括 MQTT 上的 Sparkplug B 数据规范）。复用共享 Host/Runner 和 Core 契约；新增真实 UDP 专项及两项 FINS、Modbus RTU 离线、Sparkplug 离线联合采集用例，正常 6 批、重放时 5 批并独立终态。未新增依赖，未改锁文件、Core、数据库、双端 UI 或其他协议。

Windows 增量验收：`pnpm run build:core && pnpm run test:gateway:fins && node --test apps/gateway/test/adapter-registry.cases.mjs && pnpm run typecheck:gateway && pnpm run config:check && pnpm run messages:check && vp check --fix && vp check && pnpm run docs:check && git diff --check`。预期 FINS 12/12、Registry 17/17，共 29 项，零失败及零警告；新增专项已列入 test:gateway 和 ready，配置校验断言入口。无需手工启动模拟器、构建 Docker 或重复 MC/HTTP/Sparkplug 已通过专项。

固定实验不代表 FINS/TCP、其他内存区域、实际欧姆龙设备或生产互操作；真实设备配置、现场认证、可信上行、正式发布及通用写入仍待独立评审授权。保留 Sparkplug 未完成门禁，不启动 Broker、不连接现场、不扩大生产权限。下一批按维护者已确认的协议扩展方向优先评审 Beckhoff ADS，具体参数与 SDK 尚未确定。

## 2026-12-09 · 生产相关研发优先级调整

维护者明确要求不执行 PR #306 的虚拟串口互操作，只推进生产相关研发。PR #306 自动化及文档验收成果保留，真实串口互操作未验收，E-254 不关闭，现有生产拒绝不放宽；其他非生产模拟器扩展、额外实验验收暂缓，开放 PR 保持原 Draft 状态。详见 [研发路线 RC-20261209-01](ROADMAP.md#rc-20261209-01--生产相关任务优先)。

恢复既有 A9-07 可信采集工作线，A9-07b 57/57、c2、c3a 与 c3b1 实际离线迁移包语义审核已经关闭，下一项为 [ADR-0080](adr/0080-gateway-trust-postgresql-transaction.md) 所定 c3b2 隔离 Lab 身份、基准、目录及 ACL 只读核查；不重新生成已验收迁移包，不改阶段编号。A9-15 设备管理与 Tag 映射、A9-16 统一部署和质量监控保留。必要生产安全、数据完整性、真实事务和设备准入验收仍然执行。本次只调整研发优先级，不授权连接数据库、执行迁移、签发证书、连接现场设备、开放写入、正式发布或合并。

## 2026-12-09 · 核心协议产品化优先（RC-20261209-02）

[研发路线 RC-20261209-02](ROADMAP.md#rc-20261209-02--面向产品交付的研发路线) 已获维护者批准。历史协议目录、实验成果、优先级及编号冲突保留，但当前产品交付顺序以 ROADMAP 第 3.3 节为准。先完成 A9-07 可信采集和 A9-15 设备管理/Tag 映射，再产品化既有三种 P0 核心只读协议：Modbus TCP 的合法地址/批量/类型字节序，OPC UA 的节点/订阅/证书/状态时间，MQTT 的受控外部 Broker/Topic/TLS/ACL。复用现有 Host/Runner、共享契约和实验验证，不另造驱动框架或无项目需求的固定模拟器。

A9-16 完成统一部署、采集运行状态与质量诊断；V0.4 验收从批准配置到双端可信运行的闭环。非核心协议后续在 V1.1 依据实际项目需求及恢复审批推进；#303 ADS、#304 FOCAS/OPC DA、#306 RTU、A9-14d/e 及 Sparkplug 深度验证保留原暂缓/未完成状态，不删除成果、不自动合并、不关闭 E-254。不开放协议写入、任意目标探测、生产连接或 Broker 启动，不改变现有安全评审与正式发布门禁。
