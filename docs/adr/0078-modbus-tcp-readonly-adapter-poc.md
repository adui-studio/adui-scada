# ADR-0078：Modbus TCP 只读适配器与独立模拟器 PoC

- 状态：Proposed
- 日期：2026-12-03
- 阶段：A9-05
- 关联需求：FR-003、FR-004、FR-009、FR-010、NFR-001、NFR-002、NFR-006

## 背景

A9-04 已建立框架无关的 GatewayAcquisitionRunner、GatewayAcquisitionHost 和静态 Adapter Registry。A9-05 需要在不修改 Core 采集契约、不接入正式业务服务的前提下，验证 Modbus TCP 的固定地址映射、只读采集、质量映射、资源生命周期和真实协议错误响应。

Modbus TCP 本身不定义统一的 Tag 名称、工程地址映射、采样质量或源时间戳。不能把平台接收时间伪装成设备源时间，也不能把模拟器自定义质量寄存器说成 Modbus 标准质量字段。

## 决策候选

### 依赖

采用固定版本 modbus-serial@8.0.25 作为 A9-05 的 Modbus TCP 客户端与独立模拟器 ServerTCP 实现。发行包提供 TypeScript 声明、ModbusRTU 客户端及 ServerTCP；许可证为 ISC，常规运行依赖为 debug，serialport 为可选依赖。

本阶段只调用 TCP API，不启用 RTU/串口能力。库同时提供写操作 API，因此 Gateway 适配器必须封装为只读驱动，不向外暴露客户端实例或任何写函数；模拟器必须显式为写功能码返回 Modbus Illegal Function 异常，不能仅省略写处理器而让请求悬挂。

依赖 Catalog 与两个工作区 Manifest 已添加；pnpm-lock.yaml 尚未生成，必须由维护者在最新分支使用仓库固定 pnpm 正式生成，不得手工编辑锁文件。锁文件生成、冻结安装、供应链和 Catalog 检查通过前，不能宣称依赖接入完成。

### 固定连接配置

- Unit ID：1。
- 本机 local profile：127.0.0.1:1502。
- Docker profile：modbus-simulator:1502。
- 只接受 Registry 中固定 local/docker 两种 profile，不接受任意 host、port、Unit ID 或运行时地址覆盖。
- Docker 使用独立 internal 网络，不发布宿主端口，不挂载持久化卷、Docker Socket 或秘密。

### 固定实验地址映射

| 功能码 | 区域             | 地址 | Tag / 用途          | 解释                                       |
| ------ | ---------------- | ---: | ------------------- | ------------------------------------------ |
| FC01   | Coil             |    0 | lab.modbus.running  | 布尔运行状态                               |
| FC02   | Discrete Input   |    0 | lab.modbus.alarm    | 布尔报警输入                               |
| FC03   | Holding Register |    0 | lab.modbus.level    | UInt16，按 0.1 缩放为百分比                |
| FC03   | Holding Register |    1 | 液位质量            | 模拟器专用映射：0 GOOD、1 UNCERTAIN、2 BAD |
| FC04   | Input Register   |    0 | lab.modbus.pressure | UInt16，按 0.01 缩放为压力值               |

所有地址、数量、类型、比例和范围均为代码固定白名单，不从用户配置或网络报文扩展。未映射地址返回 Illegal Data Address。未知质量码、越界值、错误响应长度和错误数据类型必须拒绝，不允许静默转换。

### 采集契约映射

- 每次读取必须按固定 Tag 顺序返回完整四项样本。
- 成功且校验通过的布尔/数值样本映射 GOOD。
- 液位质量寄存器的 0/1/2 分别映射 GOOD/UNCERTAIN/BAD；BAD 必须使用 null，UNCERTAIN 保留经校验的数值。
- Modbus 标准报文不提供本实验使用的统一源时间戳，所有 Modbus 样本 sourceTimestamp 固定为 null。平台接收时间和批次序列由既有 Gateway Runner/平台接收层生成。
- 18 次只读读取、每次 1100ms、四个 Tag，共 72 个样本；液位必须实际覆盖 GOOD/UNCERTAIN/BAD。

## 安全边界

Gateway 仅允许 FC01、FC02、FC03、FC04。拒绝 FC05、FC06、FC15、FC16、FC22、FC23 及其他未列入白名单的功能码。FC23 虽然同时含读字段，但包含写寄存器操作，必须拒绝。

独立模拟器对 FC05/06/15/16/22/23 返回异常码 01（Illegal Function），并验证所有寄存器/线圈状态未变化。对非法地址返回异常码 02。不能只通过静态检查“没有 write 调用”来替代真实协议负向测试。

本阶段不连接真实 PLC/DCS，不提供真实设备写入、Call、Publish、生产机器身份、mTLS、正式网关注册、NestJS 接入或平台可信上行。模拟器通过不代表现场设备准入。

## 验收门禁

1. pnpm-lock.yaml 由维护者使用 pnpm 12.23.0 正式生成；冻结安装、deps:check 通过。
2. Modbus fixture、Gateway Driver 和独立 ServerTCP 本机真实回环测试通过。
3. 逐项验证 FC01-04 读取、Unit ID、地址边界、数据类型、比例、质量映射、sourceTimestamp=null。
4. 逐项验证 FC05/06/15/16/22/23 以异常码 01 拒绝且状态不变；非法地址异常码 02。
5. 验证取消、超时、重连、关闭、资源回收和完整快照/连续增量。
6. Docker 双容器 internal 网络运行，Runner 在清理前核验 18 批/72 样本和 PASS 汇总；成功后才回收容器及网络，失败保留现场。
7. Windows Gateway 测试、Gateway TypeScript、Vite+ 零警告、中文、文档及差异检查通过。

## 后续

只有 A9-05 验收完成后才进入 A9-06 MQTT。A9-05 不改变 ADR-0077 中的通用采集运行器边界。
