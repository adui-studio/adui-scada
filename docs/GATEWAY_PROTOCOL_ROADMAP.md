# 工业协议接入路线与竞品对照

- 日期：2026-12-05
- 状态：研发候选路线；不改变生产准入
- 关联：[ADR-0077](adr/0077-multiprotocol-gateway-adapter-architecture.md)、[ADR-0079](adr/0079-mqtt-readonly-adapter-poc.md)

## 竞品证据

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
