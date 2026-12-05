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

根 Catalog、Gateway 与独立模拟器 Manifest 已声明 modbus-serial@8.0.25。A9-05 仅使用 TCP，因此在根 pnpm-workspace.yaml 增加针对 modbus-serial@8.0.25 的 serialport optional override，并移除不再需要的原生构建许可。维护者已用 pnpm 12.23.0 正式生成锁文件并推送 8db99f21；远端核验两个 importer 保留 8.0.25，override 已写入，serialport 及 @serialport 原生依赖图已移除。禁止手工编辑 pnpm-lock.yaml。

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

所有地址、数量、类型、比例和范围均为代码固定白名单，不从用户配置或网络报文扩展。PoC 数值边界固定为液位原始值 0–1000（0–100%）和压力原始值 0–10000（0–100 bar）；这是本项目实验映射，不是 Modbus 标准量程。未映射地址返回 Illegal Data Address。未知质量码、越界值、错误响应长度和错误数据类型必须拒绝，不允许静默转换。modbus-serial 客户端将单个 Coil/Discrete Input 响应展开为 8 个布尔值；Driver 只接受首位有效且其余 7 个填充位均为 false 的响应。

### 采集契约映射

- 每次读取必须按固定 Tag 顺序返回完整四项样本。
- 成功且校验通过的布尔/数值样本映射 GOOD。
- 液位质量寄存器的 0/1/2 分别映射 GOOD/UNCERTAIN/BAD；BAD 必须使用 null，UNCERTAIN 保留经校验的数值。
- Modbus 标准报文不提供本实验使用的统一源时间戳，所有 Modbus 样本 sourceTimestamp 固定为 null。平台接收时间和批次序列由既有 Gateway Runner/平台接收层生成。
- 18 次只读读取、每次 1100ms、四个 Tag，共 72 个样本；液位必须实际覆盖 GOOD/UNCERTAIN/BAD。

## 当前实现候选（尚未完成 Windows 验收）

- apps/gateway/src/drivers/modbus/：固定 Unit ID、固定 local/docker 端点、FC01–FC04 顺序读取；只有四个区域全部通过响应长度、类型、质量和量程校验后才返回完整四项样本。
- apps/gateway/src/adapter-registry.ts：仅新增 { protocol: "modbus", profile: "local" | "docker" }，仍拒绝额外 Host、端口、Unit ID、getter 和未知字段。
- apps/modbus-simulator/：独立 ServerTCP 模拟器。FC05/06/15/16 通过显式回调返回异常码 01；FC22/23 由固定版本 ServerTCP 的默认非法功能码分支返回异常码 01。所有写请求不得改变模拟寄存器状态。
- 固定版本 ServerTCP 对不匹配 Unit ID 的请求直接忽略，不发送异常响应；真实客户端表现为 ETIMEDOUT。验收按该上游实现契约检查，不误报为异常码 02。
- scripts/docker-modbus-lab.mjs：复用 OPC UA 实验的本机 Docker Desktop 连接白名单；只在独立 internal 网络启动模拟器和一次性 Gateway，证据通过后才清理容器与网络。

上述源码、Node 协议用例及 Docker 静态门禁属于候选实现。2026-12-05 维护者 Windows 在 73b5dbb4 完成锁文件生成、冻结安装及 deps:check；本地锁文件差异待审阅提交。ready 因共享配置旧断言失败（E-211）；维护者在 0a577882 已通过独立及 ready 内 config:check，旧断言阻塞关闭。随后 ready 在 11 文件格式门禁失败；vp check --fix 完成格式化但仍有 TS2709、TS2351 与两条警告（E-212）。修复候选使用固定 CommonJS default 构造器和 InstanceType，并保留现有只读及异常隔离契约。维护者随后在 b04c22ae 对应工作区通过正式 Vite+（658 个格式文件、481 个受检文件零警告错误）及 Web/Server/Gateway 类型检查，E-212 关闭；8db99f21 已提交正式锁文件及格式化结果。完整 ready 在既有 NestJS 隔离网关装配单测超时处退出 1（998/999，E-213）；先独立复验，不放宽默认超时。Gateway 测试、真实 TCP 与 Docker 仍待验收。没有现场设备验收结果。ADR 状态继续保持 Proposed。

## 安全边界

Gateway 仅允许 FC01、FC02、FC03、FC04。拒绝 FC05、FC06、FC15、FC16、FC22、FC23 及其他未列入白名单的功能码。FC05/06/15/16 必须为 ServerTCP 向量提供显式拒绝回调，否则该版本部分处理分支不会发送响应；FC22/23 由 ServerTCP 默认非法功能码分支拒绝。FC23 虽然同时含读字段，但包含写寄存器操作，必须拒绝。

独立模拟器对 FC05/06/15/16/22/23 返回异常码 01（Illegal Function），并验证所有寄存器/线圈状态未变化。对非法地址返回异常码 02。不能只通过静态检查“没有 write 调用”来替代真实协议负向测试。

本阶段不连接真实 PLC/DCS，不提供真实设备写入、Call、Publish、生产机器身份、mTLS、正式网关注册、NestJS 接入或平台可信上行。模拟器通过不代表现场设备准入。

## 验收门禁

1. 应用 serialport optional override 后，由维护者使用 pnpm 12.23.0 重新生成 pnpm-lock.yaml；确认两个 importer 保留 modbus-serial@8.0.25、serialport 原生依赖图被移除；冻结安装、deps:check 通过。
2. Modbus fixture、Gateway Driver 和独立 ServerTCP 本机真实回环测试通过。
3. 逐项验证 FC01-04 读取、Unit ID、地址边界、数据类型、比例、质量映射、sourceTimestamp=null。
4. 逐项验证 FC05/06/15/16/22/23 及其他未授权功能码以异常码 01 拒绝且状态不变；非法地址异常码 02；错误 Unit ID 按 ServerTCP 行为无响应并触发客户端超时。
5. 验证取消、超时、重连、关闭、资源回收和完整快照/连续增量。
6. Docker 双容器 internal 网络运行，Runner 在清理前核验 18 批/72 样本和 PASS 汇总；成功后才回收容器及网络，失败保留现场。
7. Windows Gateway 测试、Gateway TypeScript、Vite+ 零警告、中文、文档及差异检查通过。

## 后续

只有 A9-05 验收完成后才进入 A9-06 MQTT。A9-05 不改变 ADR-0077 中的通用采集运行器边界。

### 2026-12-05 · 第四轮 Windows 复验边界

bc56e960 已取得 999/999 单测、Gateway 85/87（两项平台跳过）、Modbus Driver 3/3、OPC UA 真实协议 1/1 和 Modbus fixture 2/2 通过证据。独立 Modbus 协议测试超时及启动失败后被人工中断（E-214），完整 ready 与 Docker 未验收。测试修复候选使用完整 FC08 诊断请求和 FC43 拒绝验证，保留 FC05/06/15/16/22/23、非法地址及写后状态不变断言；分离连接及事务超时，客户端销毁后仍关闭模拟器，并验证正确 Unit ID 恢复、失败后端口重用。生产白名单、固定库版本及锁文件不变，待真实协议复验。

## 2026-12-05 · A9-05 最终验收通过

维护者 Windows 从 bc56e960 快进至 a08af853，Modbus 真实回环协议独立及 ready 内均 3/3（612.0363ms、634.8103ms），无失败、取消或跳过。Vite+ 658 格式文件、481 受检零警告错误，各端类型检查通过；Vitest 84 文件/999 项、Gateway 85 通过/2 个既有平台跳过、Modbus Driver 3/3、OPC UA fixture 7/7 与真实协议 1/1、Modbus fixture 2/2、Docker 静态 345/345、Server E2E 7 文件/73 项、Markdown 106 份、React/Vue/Server 构建、完整 ready 和 git diff --check 均通过。React 591.62 kB chunk 体积警告保留。

Docker Engine 29.10.1 / Compose 5.8.1 真实 internal 实验：同一会话连续 1–18 批，首批 snapshot、后续 delta，72 个固定 Tag 样本全部 sourceTimestamp=null；液位 GOOD 13、UNCERTAIN 3、BAD 2，BAD/null。PASS 汇总、证据检查及两容器退出码 0 均通过。清理阶段出现 Docker Jobs 扩展管道关闭警告，但两个容器及网络确实移除，前后独立 status 均无容器、网络或卷。模拟器镜像 sha256:144df7a42f554559ce450cae8aeda9d79176ff1ec24672826b90eb7307efd8ea，Gateway 镜像 sha256:63c29ae56f934a99fe4caf200bacab932628226b24d0e13bc21b9da6ff794ec1。

E-214 验收阻塞关闭；原失败的唯一根因仍未证实。经维护者同意，PR #269 已 Squash 合入 feat/a9-multiprotocol-runner 的 8c069b45f8f4d3473ab0723d268fe840bf51129e，文件树与验收 HEAD 完全一致。#268 仍 Draft，未合并 main，无额外远端 CI 证据。 本机非生产专项通过，不证明生产准入。ADR-0078 保持 Proposed。下一阶段见 [ADR-0079](0079-mqtt-readonly-adapter-poc.md)。
