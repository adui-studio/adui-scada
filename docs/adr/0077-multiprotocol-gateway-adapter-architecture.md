# ADR-0077：框架无关的多协议只读网关适配架构

- 状态：Proposed
- 日期：2026-12-02
- 关联需求：FR-003、FR-004、FR-009、FR-010、FR-014、NFR-001、NFR-002、NFR-003、NFR-005、NFR-006
- 关联：[ADR-0002](0002-industrial-io-security.md)、[ADR-0074](0074-gateway-readonly-acquisition-contract.md)、[ADR-0075](0075-gateway-machine-identity-and-trusted-uplink.md)、[ADR-0076](0076-docker-protocol-simulator-lab.md)

## 1. 背景与当前代码事实

维护者已确认 A9 首个协议为 OPC UA，长期目标是建立可扩展的多协议网关，后续覆盖 Modbus TCP、MQTT，而不是形成 OPC UA 专用网关。

当前 `apps/gateway/src/synthetic-driver.ts` 定义了最小 `ReadonlyGatewayDriver`（`connect(signal)`、`read(signal)`、`close()`）。但现有 `ScheduledGateway` 仍硬编码 `simulation-*` 会话标识、固定合成 Tag 目录、`SIMULATION` 输出外层及本机实验限制；它是 A8 本地模拟调度实现，不能直接宣称为可复用的生产多协议运行器。

共享 Core 已有版本化 `GatewayAcquisitionBatch` / `GatewayAcquisitionSample` 与严格会话门禁。该契约应继续保持协议无关，不引入 OPC UA NodeId、Modbus 地址、MQTT Topic、Node.js SDK 或网络对象。

## 2. 目标

1. 通过稳定的只读驱动端口隔离 OPC UA、Modbus TCP、MQTT 等协议实现。
2. 让连接生命周期、超时、取消、重试、背压、会话序列和故障恢复由共享网关运行器统一管理。
3. 将协议原生值、质量、时间和错误映射到统一采集批次，不让协议类型渗透 Core、Runtime、React/Vue 或工程 Schema。
4. 让新增协议只增加一个受审查的适配器及其配置/测试，不复制整套调度、会话和上行逻辑。
5. 协议注册采用显式静态装配，保持依赖和可执行代码可审计。

## 3. 分层边界

```text
apps/gateway（独立进程）
  ├─ Gateway Host / 生命周期 / 资源预算
  ├─ 静态 Protocol Adapter Registry
  │    ├─ OPC UA Driver
  │    ├─ Modbus TCP Driver（后续）
  │    └─ MQTT Driver（后续）
  ├─ Server-owned Source Mapping / Tag Allow-list
  ├─ Generic Acquisition Session Runner
  └─ Trusted Uplink Adapter（按 ADR-0075 独立实施）
          │
          ▼
@adui/scada-core
  GatewayAcquisitionBatch / Sample / Session
          │
          ▼
平台受控接收、投影和 Runtime
```

### 3.1 协议适配器

协议驱动只负责本协议连接、读取、取消、关闭及协议数据转换。不得依赖 Vue、React、NestJS Controller、Prisma、业务数据库或 UI。协议驱动不得提供 Write、Call、Publish、任意函数码、动态脚本或通用透传入口。

首个 OPC UA 驱动仅允许调用批准 NodeId 白名单中的 Read 操作；初期采用有界轮询读取，后续如引入 Subscription，必须单独验证取消、队列上限、断线重同步和资源释放。不得把 Browse 结果自动扩大为授权范围。

Modbus TCP 驱动后续只允许经审查的读取功能码及固定寄存器范围。MQTT 驱动后续只允许订阅服务端批准的 Topic，不允许 Publish。协议能力不因统一接口而被视为具有相同认证、授权或只读保证。

### 3.2 共享运行器

运行器负责单个来源的连接生命周期、会话创建、完整首快照、连续增量、取消、超时、有限重试、关闭确认、背压与隔离。运行器不得知道 NodeId、寄存器地址或 Topic 等协议细节。

现有 `ReadonlyGatewayDriver` 是最小候选端口。A9 首个 OPC UA PoC 先验证其对轮询读取、超时和关闭语义是否足够；不得在未取得真实驱动证据前直接扩大公共接口。若后续 MQTT 推送语义确实需要流式读取，应设计有界、可取消的统一读取能力，并以独立 ADR/契约版本评审，不在 Core 内加入 MQTT 特例。

`ScheduledGateway` 保持本地合成实验用途；抽取通用运行器时必须保留现有 SIMULATION 兼容入口和 A8 已验收行为，不通过改名或包装就宣称生产能力完成。

### 3.3 协议注册与配置

协议注册使用显式静态映射或工厂注册表，不使用 `eval`、`new Function`、任意模块路径动态导入、用户脚本或工程 JSON 指定可执行驱动。每种协议的配置由独立严格 Schema 校验；协议标识是稳定枚举，未知协议 fail-closed。

设备端点、凭据、NodeId/寄存器/Topic 映射由受控部署配置或服务端授权映射管理，不进入 ScadaDocument、普通工程导入文件或浏览器请求。客户端不得提交任意地址、端口、证书路径或协议选项来改变 Gateway 的网络目标。

在只有一个协议实现前，驱动先放在 `apps/gateway/src/drivers/opcua` 等清晰边界中。等第二种协议落地且公共端口稳定后，再评估是否拆成独立工作区包；不提前创建空包或复制配置。

### 3.4 统一数据与来源边界

协议适配器输出共享 `GatewayAcquisitionSample`，仅包含已映射 Tag ID、规范标量值、质量和可选设备源时间。OPC UA DataValue 的 StatusCode、SourceTimestamp 和 Variant 类型必须显式映射；Modbus 原始寄存器与缩放、MQTT JSON/二进制负载也必须先经协议配置映射，不得把原始报文直接写入 TagStore。

- GOOD 仅用于协议状态可解释且值通过类型/范围校验的样本。
- UNCERTAIN 保留可解释的不确定状态；BAD 或无法解释的质量按保守规则拒绝或输出 BAD/null。
- STALE 是平台根据最后有效采样和接收时间派生的状态，不由协议心跳或驱动自行伪造。
- 设备源时间与平台接收时间分开；平台接收时间由可信接收边界分配，不信任客户端自报 serverTimestamp。
- 未映射 Tag、重复样本、类型不符、非法时间、序列缺口、旧会话和越权批次必须整批拒绝，不更新值、质量 freshness、水位、历史或报警。

### 3.5 机器身份与上行

协议身份与 Gateway 机器身份是不同安全层。OPC UA 客户端证书只用于 Gateway 到 OPC UA Server 的协议连接；Gateway 到平台的机器身份、mTLS、登记、租户/工程/Tag 授权及持久化 fencing 仍按 ADR-0075 单独设计和验收。不得复用同一证书或把设备端信任自动转化为平台权限。

## 4. 多协议一致性验收

每个协议适配器必须通过同一组共享契约测试和本协议专项测试：

1. 正常连接、读取、规范类型/质量/源时间转换。
2. 完整快照、连续增量、断线重连后的新会话快照。
3. 连接/读取超时、取消、迟到结果、关闭失败和资源回收。
4. 重复、乱序、缺口、非法值、未映射 Tag 和超限输入整批拒绝。
5. 只读负向测试：OPC UA Write/Call、Modbus 写功能码、MQTT Publish 均不得由生产驱动暴露；对模拟器执行明确写入尝试时，必须取得服务端拒绝证据。
6. 双框架 Runtime 只消费平台投影后的统一 Tag，不包含协议专用分支。
7. 依赖版本、许可证、镜像 digest、测试工具链和 Git HEAD 均有记录。

模拟器或 SDK 自身的“只读”文档声明不能替代对服务端 AccessLevel/权限和实际写请求响应的验证。

## 5. 分阶段实施

| 阶段  | 交付                           | 退出条件                                                            |
| ----- | ------------------------------ | ------------------------------------------------------------------- |
| A9-01 | OPC UA 首协议与多协议边界设计  | ADR-0076/0077 评审；协议和数据/安全边界明确                         |
| A9-02 | Docker OPC UA 确定性只读模拟器 | 固定 NodeId、类型、质量、时间和只读权限；写入返回拒绝；容器隔离验证 |
| A9-03 | OPC UA Gateway Driver          | 只读 NodeId 白名单、类型/质量/时间映射、取消/超时/重连测试通过      |
| A9-04 | 通用运行器与平台接入边界       | 合成入口兼容；多来源会话隔离、有限资源与失败无副作用验证            |
| A9-05 | Modbus TCP Adapter PoC         | 独立模拟器、读取功能码白名单、统一契约与负向测试                    |
| A9-06 | MQTT Adapter PoC               | 独立 Broker/发布端、Topic 订阅 ACL、禁止 Publish 与有界缓冲         |
| A9-07 | 生产可信身份及准入             | 仅在 ADR-0075 现场输入、PKI 责任和维护者独立授权后推进              |

## 6. 明确非目标

- 本 ADR 不创建生产机器身份、证书、Prisma Schema/迁移、正式 API 或生产上行。
- 不连接真实 PLC/DCS，不允许设备写入、远程控制、自动发现或任意目标地址。
- 不把 A8 本机合成驱动、协议模拟器或本地证书视为生产可信来源。
- 不因 OPC UA 首先落地而将 Gateway 设计成 OPC UA 专用服务。
- 不提前拆分尚未稳定的工作区包，不引入未经评审的依赖或插件执行机制。

本 ADR 保持 Proposed。任何生产身份、真实设备或现场网络能力都必须按 ADR-0075 和对应协议 PoC 单独评审。

## 2026-12-03 · A9-03 OPC UA 只读 Gateway Adapter 候选实现

现有协议无关端口已提取至 `apps/gateway/src/readonly-driver.ts`；`synthetic-driver.ts` 继续导出同一类型以保持既有 A8 兼容。新增 `apps/gateway/src/drivers/opcua/opcua-driver.ts`，仅允许代码固定的 local/Docker 两个实验端点和四项 NodeId→Tag 白名单；不提供 Browse/Write/Call/Publish。连接时解析唯一 Namespace URI 并验证 AccessLevel/UserAccessLevel 精确为 CurrentRead；每轮一次 Read 读取四个 Value 与八个权限属性，按 OPC UA StatusCode severity、Variant 类型和 SourceTimestamp 映射共享样本；BAD 值输出 null，GOOD 空值/类型不符拒绝，关闭时回收 Session/Client。此驱动目前仅为实验配置，不接收客户端任意 URL、主机、端口、NodeId 或工程 JSON。

新增本机 Runner 使用共享 `GatewayAcquisitionSession` 验证批次序列/Tag 类型，只输出 `SIMULATION` 标记，不向 NestJS/数据库上行，不将它包装成 A9-04 通用运行器。新增 Driver 测试沿用本机独立模拟 Server，覆盖固定映射、取消、重复连接/关闭、读取及 GOOD/UNCERTAIN/BAD 映射；尚待 Windows 新提交复验。

新增 `apps/gateway/package.json` 使客户端 SDK 成为 Gateway 工作区直接依赖；锁文件须由 pnpm 重新解析，不能手工修改。Docker internal 网络仅是模拟环境隔离，不证明 OPC UA 证书认证、现场网络边界或生产准入。ADR 保持 Proposed。

A9-03 代码候选现已新增 `apps/gateway/src/readonly-driver.ts`、`src/drivers/opcua/opcua-driver.ts` 与 `src/opcua-lab-main.ts`。协议端口与 A8 合成驱动共享 connect/read/close 生命周期；OPC UA 实现使用两个固定 profile、固定 NodeId/Tag 白名单、命名空间 URI 校验及 CurrentRead 双权限验证，StatusCode/Variant/源时间映射到共享 Core Sample。Docker Runner 只输出 SIMULATION 标记，经 GatewayAcquisitionSession 本地验证，不进行可信上行。Gateway importer 已进入锁文件并完成冻结安装；本机协议专项和 Gateway 类型检查已通过。Docker 首轮已真实构建并连接，但只读取三次且证书 SAN 有 W27 警告；当前 18 次采样及证据门禁待 Windows 复验。此代码尚不等同 A9-04 通用运行器或生产接入。

## 2026-12-03 · Docker 首轮实测与采样证据门禁补强

首轮 Windows Docker 运行证明两个镜像构建、internal 网络、真实 OPC UA 连接、Gateway 退出和实验资源回收成功，但只读取三次且样本重复，未证明完整采样。Server 同时输出固定服务名 SAN 警告。提交 `98f1a8d3` 已将服务名加入 `alternateHostname` 并添加启动校验。

当前候选将 Gateway 改为 18 次/1100ms 只读 Read，72 个固定 Tag 样本，液位覆盖 GOOD/UNCERTAIN/BAD；关闭 Session/Client 后输出 PASS 汇总。Docker Runner 清理前核对连续批次、会话、Tag、类型、质量、源时间递增、BAD/null 及汇总。失败保留实验容器/网络。新增代码仍待 Windows 实测；SecurityPolicy None/匿名仍仅用于 internal 隔离实验，SAN 覆盖不等于证书链信任或生产认证。ADR 保持 Proposed。

## 2026-12-03 · A9-03 OPC UA Gateway Driver 与 Docker internal 验收通过

维护者 Windows 在 PR #267 HEAD `4f23b0ea05eae1766be9b7a02cbf34b67b5974dd` 实测：Docker Runner 16/16、本机真实 OPC UA Server/Client 与 Gateway Adapter 1/1、Gateway TypeScript 检查通过；Vite+ 637 个文件格式正确、463 个受检文件零警告/Lint/TypeScript 错误，中文 492 文件、Markdown 105 份和 `git diff --check` 通过。

Docker Engine 29.10.1 / Compose 5.8.1 实际构建双镜像并启动隔离 internal 网络。Gateway 调用固定 Docker OPC UA Driver，真实连接独立 Simulator，执行 18 次/1100ms 只读 Read，每次四个固定 Tag，共 72 个样本；液位质量覆盖 GOOD/UNCERTAIN/BAD，SourceTimestamp 严格递增，未知节点和 BAD 样本保持 null。Runner 在清理前核对批次序列、会话、Tag、质量、时间与 PASS 汇总。Gateway/Simulator 退出码均为 0；两个容器及网络已回收，镜像保留，无持久化卷。

因此 A9-03 的 OPC UA 固定只读 Driver、真实协议映射与 Docker internal 容器间通信专项按证据通过。该实现仍是 OPC UA 专用实验 Adapter，不是 A9-04 通用多协议运行器或生产 Gateway。SecurityPolicy None/匿名不构成生产证书认证；无真实设备、生产身份、mTLS 上行或设备授权映射。ADR-0077 继续 Proposed；下一阶段按计划评审通用运行器及 Modbus TCP/MQTT Adapter。

## 2026-12-03 · A9-04 通用只读运行器候选实现

新增 GatewayAcquisitionRunner（单来源）和 GatewayAcquisitionHost（固定多来源集合）。Host 最多管理 16 个来源，并通过并发预算限制同时运行数；拒绝超限、重复 sourceId 或非法并发预算。每个来源独立创建 Runner，隔离 Driver、GatewayAcquisitionSession、批次序列、重试预算和输出回调。Runner 沿用现有 bounded 操作语义，连接/读取失败仅在旧操作结束且 close 成功后有限重试；输出逐批 await，不创建无界队列，输出失败不重放，未确认资源进入隔离。

静态 Adapter Registry 当前只装配 synthetic 兼容驱动及 OPC UA local / docker 固定 profile。配置解析拒绝未知协议、额外字段、任意 endpoint / NodeId / 凭据、getter、继承字段和符号属性。OPC UA Docker 实验入口已切换到 Host → Runner → Registry，固定 sourceId 为 opcua，以保持 opcua-UUID 会话标识和现有 Docker 证据格式。ScheduledGateway 改为兼容包装，保留 A8 SIMULATION 外层、simulation- 会话标识和原有一次性调度接口。

本实现不修改 Core 采集契约，不加入协议字段，不接入 NestJS、数据库或可信上行；未实现 Modbus TCP / MQTT，不连接真实 PLC/DCS，不开放设备写入。新增 Gateway 单测、类型检查入口和 Docker 静态断言已加入仓库，但维护者 Windows、真实 Docker 和 OPC UA 回归尚待执行，因此 A9-04 尚未验收，ADR 状态继续保持 Proposed。

注意：本节 A9-04 指 ADR-0077 的通用运行器阶段；ADR-0075 的机器身份路线具有独立阶段表，不应交叉解释或据此提前启用 mTLS / 生产上行。

## 2026-12-03 · A9-04 Windows 首轮实测

维护者 Windows 首轮实测 Gateway 80 通过/2 跳过/0 失败、Gateway TypeScript 检查通过、OPC UA 真实协议 1/1、Docker Runner 静态 16/16。Docker Engine 29.10.1 / Compose 5.8.1 完成真实 internal 网络容器间 OPC UA 只读通信，18 次读取、72 个样本、GOOD/UNCERTAIN/BAD 液位质量覆盖、PASS 汇总及两个容器/网络回收均通过。中文 498 文件、Markdown 105 份和 Git 差异检查通过。Vite+ 尚有一条 unicorn(no-new-array) 警告，已在候选分支修复；修复后零警告复验仍待执行，因此 A9-04 尚未关闭，ADR 状态继续 Proposed。

## 2026-12-03 · A9-04 Windows 复验结论

维护者在 5909d499 对应 Windows 工作区通过 Gateway 80/82（2 项跳过）、Gateway TypeScript、Vite+ 643 格式文件/469 受检文件零警告错误、105 份 Markdown 与 Git 差异检查。E-210 已关闭。真实 Docker 18 次读取/72 样本证据来自此前数组初始化修复前的 Windows 运行，本轮未重跑 Docker；该提交只改变 Host 结果数组初始化及测试断言。A9-04 核心和质量门禁通过，下一阶段为 A9-05 Modbus TCP Adapter PoC。ADR-0077 保持 Proposed。

## 2026-12-03 · A9-05 Modbus TCP PoC 决策入口

A9-05 的协议特定决策单独记录在 [ADR-0078](0078-modbus-tcp-readonly-adapter-poc.md)。当前为 Proposed：固定依赖 modbus-serial@8.0.25、Unit ID 1、local/docker 两个固定 profile、FC01-04 只读白名单和模拟器写功能码拒绝。Catalog/Manifest 已添加，pnpm-lock.yaml 及 Windows 安装仍待维护者执行；不得把依赖声明视为协议实现或验收完成。

## 2026-12-05 · A9-05 完成与 A9-06 入口

E-214 验收阻塞关闭；原失败的唯一根因仍未证实。经维护者同意，PR #269 已 Squash 合入 feat/a9-multiprotocol-runner 的 8c069b45f8f4d3473ab0723d268fe840bf51129e，文件树与验收 HEAD 完全一致。#268 仍 Draft，未合并 main，无额外远端 CI 证据。 Modbus 本机非生产专项通过。A9-06a 按 ADR-0079 声明固定 mqtt@5.17.0 候选；新增独立模拟发布端 Manifest，正式锁文件、冻结安装与供应链审阅待完成。尚无 Broker、发布程序或 MQTT Driver。联合模拟归 A9-06 后续子阶段；A9-07 按 ADR-0077 为生产可信身份及准入，另行授权。 详见 [ADR-0079](0079-mqtt-readonly-adapter-poc.md)。

## 2026-12-05 · 协议扩展候选

依维护者提供的 Voltrus SCADA 对照扩展长期路线，详见 [工业协议接入路线](../GATEWAY_PROTOCOL_ROADMAP.md)。现有 A9-07 生产可信身份阶段编号和独立授权不变；先完成三协议闭环，再逐项评审 SDK、协议安全、模拟器和真实设备。TypeScript 共享 Host/Runner 与静态 Registry 继续复用，不新增空驱动、通用写入或动态插件。

### 2026-12-05 · A9-06d3 真实 MQTT 联调通过与 A9-06e 联合采集候选

A9-06e 首批新增 `multiprotocol-lab.ts`、`multiprotocol-lab-main.ts`，在同一个 GatewayAcquisitionHost 中固定并发 3 个来源（opcua、modbus、mqtt），复用现有只读 Adapter Registry、Tag 目录与共享 Runner。每来源独立会话、固定四个 Tag、18 批，OPC UA/Modbus 轮询间隔 1100ms、操作超时 7000ms，MQTT 推送等待、操作超时 4000ms，取消宽限 500ms，重试次数 0。逐批核验会话前缀/UUID、连续序列、首批快照、Tag 顺序与类型、质量、OPC UA 单调源时间、Modbus 空源时间和数值范围、MQTT 原六步证据。每来源最多保留 18 条、单条最多 4096 字节，全部来源完成并正常关闭后才按来源输出 54 批及三个兼容旧格式的来源汇总，再输出 MULTIPROTOCOL 联合汇总。目标为 54 批、216 个样本、12 个唯一 Tag，三个来源均覆盖三种液位质量，禁止部分成功冒充整体成功。失败保留各来源汇总，未确认资源时隔离进程退出。新增 Linux 容器入口候选固定参数、MQTT 秘密文件及 Docker profile；未接通真实联合启动命令、镜像或 Compose，不改变依赖、锁文件、设备写入或生产准入。下一批再设计受控联合网络、镜像构建、ACL 复用、外部逐批证据复核及联合回收。

协作 Linux Node 22.16.0 使用实际固定仓库 Host、Runner、Core、Tag 目录、MQTT 证据模块执行 `node --experimental-strip-types --test apps/gateway/test/multiprotocol-lab.cases.mjs`，中断后复跑 8/8、零失败、取消、跳过（413.654026ms），两个 TS 文件与一个 MJS 测试语法检查通过。六项证据/装配回归及两项实际共享 Host 回归均使用驱动替身，不访问真实 SDK、Broker 或网络；后两项覆盖三来源并发连接及单来源故障不阻断其他来源。测试核验 54 批、216 个样本、57 条来源记录及错误场景。最终三份新增文件 Git Blob 与实际测试字节一致：装配 65e3c6a144c1bf7369bcfe59e64454f38d56b8a5、入口 6e75aa64afcddfeb5b83df37d6f76fa27705cc5c、测试 8220f37c867e5694f5fd55237097b917c011a5cf。新测试纳入 test:gateway 与共享配置精确断言。协作环境没有固定 pnpm/Vite+/完整 SDK/Docker，未执行正式类型检查、完整 Gateway 回归、Windows 零警告门禁或真实联合实验；prepare 单行修改后专项待复验。

## 2026-12-05 · A9-06e2 三协议联合隔离编排候选

A9-06e1 Windows 装配 8/8、综合 Gateway 94 通过/2 跳过/0 失败，类型及 Vite+ 零警告错误；格式提交 43c14c5a 已推送。关闭 E-223。独立 `adui-scada-multiprotocol-lab` Compose 六服务三 internal bridge：OPC UA/Modbus 模拟器仅接自身网络；Broker、Publisher、ACL 探针仅接 MQTT 网络；唯一联合 Gateway 接三网，固定 IPv4/IPv6 转发配置为 0。所有角色固定拒绝入口、单一显式 profile、pull_policy=never、无 Compose build、宿主端口、任意卷、Docker Socket 或 host network，非 root、read_only、cap_drop ALL、no-new-privileges、init、no restart，固定 tmpfs 与资源预算。Broker 128MiB/0.5 CPU/64 PID，普通客户端 512MiB/1 CPU/128 PID，联合 Gateway 候选预算 1024MiB/2 CPU/192 PID。OPC UA/Modbus 不挂载秘密；MQTT 角色秘密沿用既有分配。仅追加 `multiprotocol-gateway` Dockerfile 目标，复用原 gateway 阶段，显式构建；原单协议 Compose、依赖和锁文件不变。

实际只读预检仅允许 Windows 本机 Docker Desktop，复用固定 Broker 身份及已接受 22 项风险，核验 Linux AMD64、固定项目空基线、Compose 规范化 JSON 与六个不同本地镜像身份。预检成功不代表实际网络/sysctl 生效、镜像来源证明、真实运行授权或采集成功；不创建资源或秘密，不 build/pull/up/start，不自动清理或允许入口覆盖。真实联合运行仍须绑定精确镜像 ID，复核停止态配置、运行时隔离、ACL、采集外部证据、退出及精确回收；生产与分发门禁不变。

## 2026-12-05 · A9-06e2b 联合停止态准备候选

A9-06e2a 的 Windows 实际镜像构建与只读预检已通过。停止态入口复用原固定拒绝态 Compose、已接受 Broker 镜像核查和 Windows NTFS 无效占位租约；先读取六个镜像身份、建立随机项目空基线、核验随机项目与秘密路径映射，再执行有限停止态 create。每角色检查容器 ID、镜像、名称、标签、只读用户及权限、资源预算、允许的网络集合、转发配置及角色秘密挂载。各 internal 网络仅接受本次对应角色成员；停止态尚未分配的容器 NetworkID 只接受空字符串或本次网络 ID，不等于实际运行时隔离通过。部分失败亦独立尝试回收已确认且从未启动的容器、无连接的归属网络及临时文件；未知或运行中对象保留，不强制删除。创建/查询 CLI 超时不能证明 Engine 端操作终止，下一次预检仍阻断具名残留。六个角色继续固定拒绝入口；不执行 build、pull、start、up，不生成真实凭据、不改变既有镜像风险接受与生产准入。

新增九项替身测试和独立显式确认入口；协作 Linux Node 22.16.0 完整替身专项 9/9（143.352565ms），三份 MJS 语法检查及 Linux CLI 拒绝退出 1 已实测；正式 Windows 质量链与实际停止态待验收。真实 ACL、54 批/216 样本联合采集、运行时隔离和故障恢复另行实施。

## 2026-12-05 · A9-06e2 验收关闭与 A9-06e3a 联合 ACL 单次实验候选

维护者 Windows 从 d07ac166 快进至 f747fa93：停止态专项 9/9（119.5788ms，零失败、取消、跳过）、共享配置 11 个 TSConfig 消费端、中文 572 文件、Vite+ 720 个格式文件/537 个受检文件零警告/Lint/类型错误、Markdown 109 份及 Git 差异检查通过。纯格式提交 ecd046b9cd17bac407adc9ca7125db9814f818ba 已推送并核实。实际 `docker:multiprotocol:lab:stopped --confirm-multiprotocol-stopped` 输出 MULTIPROTOCOL_STOPPED_PASS、serviceCount=6、networkCount=3、forwardingDisabledInConfig=true、brokerStarted=false、startupAdmitted=false、resourcesReclaimed=true、placeholdersReclaimed=true，退出 0。A9-06e2a/b 关闭；仅实际停止态，不代表运行中的隔离、内核转发或三协议采集验收。

A9-06e3a 候选在已验收的联合准备/隔离/回收内部实现上增加独立 ACL 单次会话，原停止态入口继续固定拒绝；不改变原 Compose、六镜像、依赖、锁文件及 22 项固定 Broker 非生产风险接受。实际入口仅限 Windows 本机 Docker Desktop、精确单次参数 `--confirm-multiprotocol-acl`；重新核查已接受 Broker 镜像 ID、平台清单与联合预检，在生成真实一次性 NTFS 角色秘密前确认准入。独立临时覆盖只允许 Broker 固定入口、ACL 探针固定入口及 CMD；其余四角色仍保持拒绝入口。覆盖模型继续交给原严格规范化校验；仅执行停止态 create，不 build/pull/up；核对三网及六容器的完整身份、网络成员、角色秘密、资源限制、状态和实际镜像入口。复用原 MQTT 三份非秘密 Broker 配置 SHA-256 取证，失败禁止启动。仅按本次确切 ID 启动 Broker，非特权固定监听检查（单次 CLI 30 秒），重新核验资源集合与网络成员；随后仅启动 ACL 探针（等待上限 60 秒），交叉检查退出码、OOM 与外部 ACL 日志（固定拒绝码、授权交付、零越权交付和正常关闭）。探针正常退出、证据通过后精确删除，确认 Broker 为唯一运行角色，再正常停止 Broker、复查退出 0，最终按归属精确回收容器、无连接网络、证据、环境文件和临时秘密。部分失败只停止本次获准尝试启动的两个角色；未知、其他运行中或身份变化对象保留，不强制删除，不自动重试整个会话。CLI 限时不能证明 Engine 端全局取消。成功输出已核验 ACL 汇总及 Broker 退出码；Gateway、OPC UA/Modbus 模拟器和 MQTT 发布端均未启动，不代表运行中的三网隔离及实际 Gateway 转发状态已验证。真实联合采集必须在其自身同一会话内重新通过 ACL，不能复用本次凭据或把此次 ACL 成功当作跨会话启动准入。

## 2026-12-05 · A9-06e3a 实机验收关闭与 A9-06e3b 联合采集候选

维护者 Windows 从 0ae12d68 快进，联合专项 18/18（226.8899ms）、MQTT live 5/5（99.5227ms），无失败、取消或跳过；共享配置 11 个 TSConfig 消费端、中文 573 文件、Vite+ 721 个格式文件及 538 个受检文件零警告/Lint/类型错误、109 份 Markdown 和 Git 差异检查通过。六文件格式提交 58db61199a5acc8180e7e8a9e2dbde0380e4833c 已推送并核实。实际 ACL 单次实验 MULTIPROTOCOL_ACL_PASS：六服务三网络，三份 Broker 文件 SHA-256 一致，匿名及错误口令均拒绝 135，Gateway 订阅、Publisher 订阅及通配符订阅确认均为 1，Gateway 发布及 Publisher 越权主题均拒绝 135，授权发布 0、授权交付 1、越权交付 0、观察 1000ms、CLOSED；探针移除，Broker 退出 0，资源和秘密回收，进程退出 0。订阅确认不等于越权交付，按实际交付证据关闭 A9-06e3a；Gateway 未启动，真实联合采集及运行时转发尚未验证。

A9-06e3b 新增独立 Windows 显式入口 `docker:multiprotocol:lab:run --confirm-multiprotocol-session`；保持原 Compose 默认拒绝、停止态及 ACL 独立入口不变，不改变六镜像、依赖、锁文件及固定 Broker 非生产风险接受。每次真实采集会话必须重新核查六镜像及 Broker 风险身份、建立随机项目及独立 NTFS 秘密、验证固定覆盖、停止态身份隔离及三份 Broker 文件哈希；先启动 Broker 并就绪，再实际 ACL 及探针退出、日志核验、移除。只有同一会话 ACL 门禁通过后，才按固定顺序启动 OPC UA 模拟器、Modbus TCP 模拟器、MQTT 发布端、Gateway。模拟器仅在本容器读取内核监听表核查固定端口，避免发送额外协议报文；运行中复核各角色网络成员及身份，Gateway 非特权只读检查 IPv4/IPv6 转发值均为 0。Gateway 最长等待 180 秒，必须正常退出且无 OOM，再独立核对完整原始日志。三组每组十八批及一个来源汇总，末尾唯一联合汇总，共 58 条紧凑 JSON，严格长度、顺序、字段、固定协议、独立会话及十二 Tag，复用三个既有单协议校验器逐批校验并与全部汇总交叉核对，拒绝重复键、额外日志、丢批、错误计数、非成功状态及不一致证据。随后按发布端、Modbus、OPC UA、Broker 顺序停止并验证正常退出；失败时先尝试回收 Gateway，再处理本次已获准启动的其他角色，不接管未知资源或强制删除，保留原阶段及回收失败诊断。最终成功才输出 MULTIPROTOCOL_SESSION_PASS、三来源/54 批/216 样本/12 Tag/3 会话、运行时转发及网络成员核验、ACL、各退出码、资源及秘密回收。运行时快照并非连续隔离监测或真实跨网络故障注入，A9-06e3c 另行验证。不能连接现场设备或开放生产准入。

## 2026-12-05 · A9-06e3b E-224 关闭与 E-225 证据通道隔离候选

维护者 Windows 从 7b608ab4 快进至 67fb32a7 后，外部联合证据 11/11（119.841ms）、联合生命周期 25/25（341.7295ms），均无失败、取消、跳过；中文 577 文件、Vite+ 725 格式文件/542 受检文件零警告及错误、Markdown 109 份、Git 差异检查通过。三文件纯格式提交 e69d9ea8fcf1769c3d4a805da73f1f0f31e65709 已推送且远端核实。再次真实联合采集在日志复核明确拒绝：预期 58 行、实际 59 行、对象前缀 58、空行 0、其他 1；进程退出 1。E-224 脱敏诊断可关闭；尚未解析并独立复核这 58 个对象前缀记录，不能认定三协议已取得完整采样证据。未取得额外一行原始内容，不能确认它具体来自 NodeOPCUA 或其他 SDK。

E-225 候选修复已确认的输出通道设计缺陷：联合 Gateway 原先使用 fd 1 写入结构化证据，同一进程普通 stdout（含第三方诊断及直接写 fd 1）也进入 Docker 证据流，严格行数校验因此存在真实污染路径。本轮仅修改联合镜像 CMD 为固定 `/bin/sh apps/gateway/src/multiprotocol-lab-entry.sh --confirm-multiprotocol-lab`。脚本要求唯一固定确认参数，不接收任意命令或用户输入，按 POSIX 顺序 `3>&1 1>&2` 先将原始容器 stdout 复制为专用证据 fd 3，再将普通 stdout 重定向至 stderr；`exec` 保持进程、退出码和信号传递，不增加常驻监督进程。联合 Gateway 的完整记录写入仅由 fd 1 改为 fd 3，保留全部原有采样、输出及退出语义；其他协议镜像、SDK、依赖、锁文件、原 Compose 和 Broker 22 项固定风险范围不变。预检镜像 Cmd 与实际覆盖入口使用新固定命令，旧直启 Node 的联合 Gateway 镜像拒绝；实际资源快照进一步要求每个容器 Config.Tty=false，防止 stdout/stderr 合流。Docker CLI 官方 logs.go 非 TTY 分流实现（https://github.com/docker/cli/blob/master/cli/command/container/logs.go）与现有宿主 run 的独立 stdout/stderr 管道一致；当前未确认本机 Docker CLI 固定版本实现，必须以新镜像实机验收为准。宿主证据校验器不变，仍要求恰有 58 行、54 批、216 样本、12 Tag、3 会话，不跳过未知行或放宽任何安全、正常退出、回收门禁。

## 2026-12-07 · A9-06e3b 实机验收关闭与 A9-06e3c1 独立连接故障证据候选

维护者提供的 Windows 验收日志：从 e69d9ea8 快进至 05cf1f2c，联合预检 11/11（90.8019ms）、生命周期 26/26（380.0461ms）、外部证据 11/11（124.3864ms），累计 48/48，零失败、取消、跳过；Gateway TypeScript、中文 577 文件、Vite+ 725 个格式文件与 542 个受检文件零警告/Lint/类型错误、Markdown 109 份、Git 差异检查通过。六文件格式提交 f05fd92e25da7963918bccffe75f422193a42fbe 已推送且远端核实。联合 Gateway 镜像按固定 linux/amd64 目标重新构建，22/22，构建 59.6 秒；镜像构建配置摘要 sha256:52ee6931626c700c9c85e1de66722a1c57aa55fc75b4e3ba605c95dfe3ed9411，原五镜像复用。实际联合采集输出 MULTIPROTOCOL_SESSION_PASS：6 服务、3 网络、3 份 Broker 文件验证、同会话 ACL PASS、授权交付 1、越权交付 0、探针移除、运行态网络成员及双栈转发禁用核验通过。三个来源各 18 批/72 样本，合计 54 批/216 样本/12 Tag/3 会话，三种液位质量 BAD/GOOD/UNCERTAIN，所有来源 COMPLETED/CLOSED、未隔离、零重试；Gateway、Broker 及三模拟角色退出码均为 0，资源与秘密回收成功，非生产限定为 true，命令退出 0。E-225 和 A9-06e3b 按实际证据关闭，额外日志原具体来源仍未知；不以该正常运行证明故障隔离或生产准入。

A9-06e3c1 只实施连接故障证据候选，不接通真实 Docker 故障注入。正常联合采集入口、原 58 行契约、54 批/216 样本、退出码语义、隔离与 ACL 门禁均保持不变。`createMultiprotocolLab().finish` 增加可选内部预期故障来源参数及独立 `faultRecords`，默认不输出部分成功记录；仅当预期固定来源 opcua/modbus/mqtt 在首批前 CONNECT_FAILED 或 CONNECT_TIMEOUT、零批零样本、未接受非法批次、CLOSED、无隔离、零重试、无取消、另两个来源均正常完成 18 批/72 样本、全部结果身份和数量一致时，生成健康来源的两个原格式来源组及唯一 SIMULATION/MULTIPROTOCOL_FAULT 汇总。故障契约版本 1，场景 CONNECT_FAILURE，故障来源必须由调用端独立指定；联合状态保持 FAILED，故障来源为 FAILED，两个健康来源 PASS。共 39 行（36 批、两个来源汇总、一个故障联合汇总）、144 样本、8 个健康 Tag、2 个健康会话；BAD 样本仍属于符合质量契约的采集证据，不称全部 GOOD。错源、无故障、多源故障、取消、读失败、部分批次、异常退出语义、关闭不确认和重试均不得产生专项通过证据。原 `records` 仍仅在正常完整成功时保留，正常 CLI 不读取新增 faultRecords。

宿主 `validateMultiprotocolFaultEvidence(output, expectedFaultSource)` 独立校验固定预期来源、39 行、字节上限、紧凑 JSON 和重复键；健康来源复用原单协议逐批校验、会话前缀/UUID、Tag 隔离和来源汇总核验（从正常校验器提取共用内部函数，保留正常拒绝逻辑），严格对比完整故障汇总、故障状态/代码/零批/零样本/空质量/关闭/隔离/重试。正常和故障校验器相互拒绝对方输出，未知异常按原规则脱敏。不新增真实网络目标、写入能力、凭据、Compose 入口、镜像 CMD 或依赖；当前证据只证明日志内容一致，不证明故障动作或真实进程退出。A9-06e3c2 须再接入固定 Windows 本机故障入口、同会话 ACL、独立故障动作/退出码/网络/资源与秘密回收实机证据；不能将日志中的失败声明当作故障注入完成。采集中途断线和恢复另行开发。

## 2026-12-07 · A9-06e3c1 验收关闭与 A9-06e3c2 连接故障会话候选

维护者 Windows 从 f05fd92e 快进至 622df4e0：Gateway 联合装配 12/12（291.1659ms）、外部证据 16/16（224.5747ms），累计 28/28，零失败、取消、跳过。Core 构建、Gateway 类型、中文 577 文件、Vite+ 725 个格式文件及 542 个受检文件零警告错误、109 份 Markdown、Git 差异通过。七文件格式提交 b9a8a020b95ef10c186dad374e6d372ac743413f 已推送并核实。A9-06e3c1 按增量证据关闭，不代表真实故障注入已通过。

A9-06e3c2 增加独立 Windows 固定确认入口 `docker:multiprotocol:lab:fault`，逐次选择 opcua/modbus/mqtt；不接受任意地址、容器、命令或外部台账。沿用六镜像预检、随机项目、独立 NTFS 凭据、固定风险准入、三份 Broker 配置取证、同会话 ACL、探针移除和运行时隔离。OPC UA/Modbus TCP 启动并核验监听后，在 Gateway 启动前正常停止选定模拟器；MQTT 在 ACL 通过后正常停止已就绪 Broker，发布端保持未启动（退出码 null，不伪报 0）。独立核对本次精确容器 ID、停止/正常退出、无 OOM、后续快照无活动网络成员；不修改网络、权限、现场设备或生产服务。Gateway 镜像默认 CMD 保持正常，故障会话仅覆盖固定确认参数。Gateway 使用既有 fd 3 输出独立 39 行、36 批/144 样本/8 Tag/2 会话，联合状态 FAILED；有完整预期故障证据时退出 1，故障模式其他异常或取消退出 2；正常入口保持 58 行及原退出语义。宿主独立核对退出码、实际停止动作、故障证据、健康来源、运行中双栈转发、退出及资源/秘密回收；仅全部通过才输出 MULTIPROTOCOL_CONNECT_FAULT_PASS、进程退出 0。禁止直接 Compose up、自动重试、拉取或构建、未知资源接管和强制回收。该专项模拟目标服务在建立连接前不可用，不证明采集中途断线、重连恢复或生产准入。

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

A9-07a 仅细化可信上行 Proposed 设计：登记、可信连接身份、服务端授权映射、唯一 Tag 所有者、持久会话 fencing、单次挑战、事务内水位/投影、启动代次及拒绝路径。按 ADR-0077 拆分 A9-07a～f；下一批离线纯逻辑 A9-07b 待明确确认，数据库、测试 PKI、实际网络和生产准入分别审批。当前不生成密钥、不建监听、不迁移数据库、不改变设备权限。 详见 [ADR-0075](0075-gateway-machine-identity-and-trusted-uplink.md)。

## 2026-12-07 · A9-07b 离线机器身份与可信批次决策候选

A9-07a 已获维护者明确批准并通过 Windows 文档验收；A9-07b 新增服务端离线登记、映射和会话决策候选及共享 Core 纯批次规则，既有协议驱动与 Runner 的本地 GatewayAcquisitionSession 接收语义不变。30 项新用例及 27 项 Core 回归在独立类型擦除探针通过，正式工具链尚待维护者复验。后续 A9-07c/d 依 ADR-0075 单独审查数据库、可信连接和事务，不因离线决策开放生产上行、设备写入或正式发布。

## 2026-12-07 · A9-07b 正式验收关闭与 A9-07c1 持久化事务设计

A9-07b 正式 Core 27/27、Server 30/30 及增量质量门禁通过。依 [ADR-0080](0080-gateway-trust-postgresql-transaction.md) 推进 A9-07c1～c5，当前仅持久事务设计。既有三协议 Docker 实验、SIMULATION 标识及只读边界不变；实际数据库、PKI、可信上行与生产准入各自独立。

## 2026-12-07 · A9-08 S7 与 EtherNet/IP 独立模拟协议子集候选

依据维护者协议扩展要求，并行推进独立本机 PoC 与 A9-07 可信上行工作，不让后者阻塞前者；不变更正式运行和发布门禁。竞品固定版本核对见 [工业协议路线](../GATEWAY_PROTOCOL_ROADMAP.md)。仅参考功能与公开协议资料，不复用 AGPL 竞品代码。S7 资料参考 [Wireshark S7comm](https://wiki.wireshark.org/S7COMM)，EtherNet/IP 非连接显式消息参考公开封装协议资料。本批选择无新增依赖的窄范围固定实验报文，不建设通用自研协议栈，也不将未经锁定审计的第三方 SDK 引入生产。实际厂商/SDK 互操作及许可另行评审。

新增驱动只允许 s7/enip + local；仅使用固定回环高端口，不接受外部网络地址、现场地址映射、凭据或其他配置。S7 固定会话协商和单个模拟 INT、EtherNet/IP 固定登记会话和单个模拟 DINT；响应严格匹配实验形状、标识、状态、长度与 0～100 量程。单 Socket 串行单在途、有界接收、单步 1500ms 超时、取消销毁和关闭确认；错误后不重用连接，公共端口仍只有 connect/read/close。模拟成功值按 0.1 缩放映射独立 Tag，不伪造设备源时间或生产质量。固定报文形状不具备通用 PLC 兼容能力，TCP 关闭也不作为现场设备安全会话认证证明。

独立 Node TCP 夹具在本机回环监听固定端口，仅认可预定读取请求，覆盖两种协议真实分片、错误握手、标识/状态/长度/量程拒绝、静默超时、取消、并发与主动关闭。未连接真实设备、未验证厂商模拟器或真实 Docker 隔离。现有三协议 Docker 来源清单保持原样；不修改 Core 契约、生产 API、数据库或 ACL。正式 Windows 注册表、共享质量链及类型/格式检查待集中验收；ADR 保持 Proposed。

## 2026-12-07 · A9-09 DNP3 与 BACnet/IP 固定只读候选

A9-09 从该 main 增加 DNP3/TCP 和 BACnet/IP/UDP 的固定本机回环单点读取实验。DNP3 仅单数据块未确认链路用户数据、静态模拟数值读取、固定链路/应用标识、头及数据 CRC-16/DNP、IIN 和数值标志门禁；BACnet/IP 仅固定单播 ReadProperty/ComplexACK、BVLC/NPDU/APDU、Invoke ID、对象/属性和 REAL 值检查。两者均只支持 local、有限会话序号（16/256 次，不回卷）、单在途、1500ms 单操作超时、取消/关闭销毁、0～100 量程、独立规范 Tag；GOOD 仅表示固定模拟读取成功，源时间为 null。UDP connect 仅固定本机对端，不是远端身份或可达性证明。未开放写入、广播、发现、任意地址或生产上行；无新依赖及锁文件变化，既有三协议 Docker 入口不变。

协议依据参考公开 [DNP3 链路帧说明](https://github.com/PhilYeh1212/Python-DNP3-Frame-Decoder/blob/main/README.md) 和 [BACnet 编码示例](https://bacnet.org/wp-content/uploads/sites/4/2022/08/Encoding.pdf)，不复制竞品源码。实验序号及固定响应形状是本项目受限夹具约定，不代表通用 DNP3 传输序号关联或 BACnet 分段、路由、状态标志支持。无需新增依赖；独立成熟 SDK 及真实第三方互操作另行评审。ADR 保持 Proposed。

## 2026-12-07 · A9-10 RTU 与 SNMPv3 离线候选

A9-10 新增仅 offline 的 Modbus RTU 与 SNMPv3 固定进程内报文实验；保留 Catalog、现有 modbus-serial 可选 serialport 排除、依赖及锁文件。RTU 固定 FC04 单输入寄存器，CRC16/Modbus、完整帧长度、站号、功能、字节数、数值量程门禁；不打开串口，不将 TCP/内存帧冒称真实 RTU 总线。SNMPv3 固定 sysUpTime.0 GET 与 TimeTicks（秒）映射，使用 Node crypto 的 HMAC-SHA-256 截断 24 字节与 AES-128-CFB、固定 BER/USM 形状、先认证再解密、标识/固定引擎参数/安全级别/PDU/OID/量程门禁。每个正常离线实例独立生成局部密钥及盐起点，64 次会话采样上限且不同方向盐不复用；关闭清除内部密钥 Buffer，不声称证明运行时全部内存擦除。固定公开向量只存在测试；不使用真实凭据。两种驱动只通过静态 Registry 的 offline profile 创建，拒绝 local/docker、地址、串口、OID、密钥、广播、扫描、写入及控制。独立 Tag、只读生命周期、取消与并发保护；GOOD 仅表示模拟报文读取成功、源时间 null。

依据 [Modbus 官方规范](https://www.modbus.org/modbus-specifications)、[RFC 3412](https://www.rfc-editor.org/rfc/rfc3412.html)、[RFC 3414](https://www.rfc-editor.org/rfc/rfc3414.html)、[RFC 3418](https://www.rfc-editor.org/rfc/rfc3418.html)、[RFC 7860](https://www.rfc-editor.org/rfc/rfc7860.html)、[RFC 3826](https://www.rfc-editor.org/rfc/rfc3826.html) 和文档示例企业号 [RFC 5612](https://www.rfc-editor.org/rfc/rfc5612.html) 实现受限夹具，不复制竞品。选择离线是因为现有串口依赖排除，未批准新增 SDK/原生串口及真实设备。采用固定规范形状比较，拒绝非本实验范围的 BER 变体，并非通用解析器。

离线固定会话不是完整 SNMPv3 USM：不实现实际 UDP、远端权威引擎发现、150 秒动态时间窗、真实密码到本地化密钥、跨重启防重放或 VACM。RTU 未实现串口驱动、波特率/奇偶、总线 t1.5/t3.5 时序、迟到帧和真实物理设备互操作。不得将本批登记为现场设备支持或真实设备身份认证；不改变已有三协议 Docker、共享 Core、正式发布拒绝、生产上行或数据库权限。后续串口/SDK、外部模拟设备及实际部署须独立验收。

ADR 保持 Proposed；不新增正式设备地址配置，不改变 A9-07 持久化事务与工业安全门禁。

## 2026-12-07 · A9-11 电力协议只读候选

A9-11 增加 IEC 60870-5-104 固定本机回环 TCP 与 IEC 61850/MMS 固定离线应用层实验。IEC 104 仅 local profile，固定回环高端口，STARTDT 启动确认、C_RD_NA_1 单信息对象只读请求、M_ME_NC_1 单浮点响应、APCI I/S 帧序号、COT/公共地址/对象地址/长度/质量/有限数值门禁；正确读取后发送 S 帧接收确认，异常立即关闭，不重用会话。单连接单在途，单操作 1500ms，64 次读取上限，不回卷序号。IEC 61850 仅 offline profile，固定逻辑设备与浮点属性的 MMS Confirmed Read PDU、Invoke ID、BER 固定形状、数据类型/指数宽度/量程门禁，拒绝错误服务和访问失败，64 次离线调用上限。两者独立 Tag 目录，复用共享 ReadonlyGatewayDriver，不扩大公共 Schema；GOOD 仅为固定模拟值验证成功，源时间 null。Registry 拒绝额外字段、任意地址、错误 profile、外部凭据、控制及写入。

协议依据参考 [Beckhoff IEC 104 报文结构](https://infosys.beckhoff.com/content/1033/tf6500_tc3_iec60870_5_10x/984444939.html)、[Weidmüller IEC 104 互操作表](https://support.weidmueller.com/online-documentation/latest/322745/files/Interoperability60870/IEC60870-5-104/IEC60870-5-104.html) 与公开 [MMS ASN.1 定义参考](https://sources.debian.org/src/wireshark/1.2.11-6%2Bsqueeze14/asn1/mms/mms.asn/)。仅按协议字段和公开参考独立实现固定实验，不移植竞品或第三方库实现。候选成熟库 [lib60870](https://github.com/mz-automation/lib60870)、[libiec61850](https://github.com/mz-automation/libiec61850) 均涉及 GPLv3 与商业许可选项；本批不引入其源码、原生二进制或依赖，正式接入须核对固定发行版、项目许可证兼容、进程边界、构建供应链和真实互操作。

IEC 104 仅验证固定请求/响应与 S 帧确认的实验路径，不支持一般异步自发上报、全量总召、动态链路窗口、TESTFR/STOPDT 完整状态机、远端设备认证或 IEC 62351；关闭仅销毁实验 Socket。IEC 61850 未实现 RFC 1006/TPKT、COTP、ACSE、MMS 真实关联、在线模型发现、报告、SCL 导入、GOOSE/SV 或真实设备质量/源时间映射，不能登记为实际 IEC 61850 网络接入。两种驱动未验证第三方模拟器、厂商设备、Docker 或现场互操作；不增加第三方依赖及锁文件，不改变三协议 Docker 联合实验、生产可信事务、发布门禁、设备权限或数据库。

ADR 保持 Proposed。

## 2026-12-07 · A9-12 Sparkplug B 与固定设备实验模板候选

A9-12 新增固定 Sparkplug B 离线实验：单节点、单设备、单 Float 液位，512 字节/每层 8 字段、512 消息预算，Protobuf 仅接受固定字段和安全最短 varint、长度及 Float 线型。NBIRTH 声明 bdSeq、固定别名、重生布尔 false；DBIRTH 建立唯一数值别名，DDATA 只按别名读取。序号连续且按 256 回卷，固定模拟时间严格递增，指标时间等于报文时间，拒绝未知字段、重复、历史/空值标志、错误 Topic/QoS/retain、越界及非有限数值。NDEATH 仅用 bdSeq 关联，不匹配通知不刷新数据水位；DDEATH 须连续序号。匹配死亡令会话终止，有已建立设备时输出 BAD/null，不再交付正常值。离线 Driver 首次 read 返回 DBIRTH 样本，后续返回 DDATA，64 次读取上限，独立实例、取消/并发/关闭门禁，源时间 null，GOOD 仅表示离线模拟报文有效。Registry 仅接受 sparkplug/offline。新增设备实验模板模块，复用原有目录与新增 Sparkplug 目录，12 个协议目标/15 个版本化固定模板（OPC UA、Modbus TCP、MQTT 各 local/docker，其余固定 local 或 offline）；返回独立冻结的元数据、固定配置及 Tag 定义，标注 experimental/readOnly，拒绝未知版本、外部对象或隐式转换；查询不创建驱动或连接，模板不生成设备实例 ID、凭据或正式工程映射。

参考 [Eclipse Sparkplug 3.0](https://sparkplug.eclipse.org/specification/version/3.0/) 和 [Tahu 公开 Protobuf 字段定义](https://github.com/eclipse-tahu/tahu/blob/master/sparkplug_b/sparkplug_b.proto)，独立实现固定报文子集，不引入或移植 EPL-2.0 SDK 源码。设备实验模板位于 Gateway，不扩展 Core/ScadaDocument，不与 Sparkplug UDT Template 混用。

本批是应用层固定 Sparkplug B 子集，不接入真实 MQTT Broker、Will、STATE、重生命令、复杂多设备、完整 Protobuf/Sparkplug UDT Template、一般别名发现或持久防重放。死亡处理的 BAD/null 是共享采集质量保守投影，并非平台 STALE 端到端验收。固定模板是 Gateway 研发配置目录，不是厂商设备库、用户可编辑模板、真实设备连接许可或 Sparkplug UDT 数据类型；同协议 local/docker 共享原有实验 Tag，不保证同时作为两个独立实例装配，跨协议或同协议实例化仍需显式映射审核。保留三协议 Docker 已验收事实，未扩展真实网络、串口、控制、写入、生产身份或可信事务，未新增依赖及锁文件。

ADR 保持 Proposed。

## 2026-12-07 · A9-13 扩展协议固定联合实验候选

A9-13 新增独立有限 Node.js 模拟器进程 apps/gateway/lab/expanded-lab-simulator.mjs，严格绑定 127.0.0.1 的 S7、EtherNet/IP、DNP3、IEC 104 四个 TCP 固定高端口及 BACnet/IP 一个 UDP 固定端口。仅接受明确确认参数及 normal 或一个固定协议故障标识；固定报文金样独立于驱动编码器、只允许每个协议一轮两次读取及必要启动/接收确认，不提供真实设备配置、控制、写入或任意输入解释。TCP 限单次会话、256 字节接收预算、5 秒空闲；UDP 锁定首个合法本机对端端口；每来源最多四个拒绝事件，超额实验关闭；进程 30 秒有限寿命、IPC STOP/断连及信号清理。第二次读取可单独重放第一次合法响应，验证响应标识或序号不匹配导致拒绝。IPC 就绪、步骤、拒绝及关闭报告独立计数，清理成功与运行成功分别表达；启动冲突只回收本进程资源，不干预其他进程。联合测试使用五种实际回环网络驱动及 Modbus RTU、SNMPv3、IEC 61850/MMS、Sparkplug B 四种实际离线驱动。新增六项完整共享 GatewayAcquisitionHost/Registry/版本模板/Core 集成候选：正常九来源各两批共 18 批，逐个网络来源第二次读取故障时仅该来源保留第一批、其他八来源各两批共 17 批；逐项断言快照、增量、Tag、值、质量、源时间、会话独立性、终态、无重试及关闭。

选择独立有限 Node 进程而非复制驱动编码器或将模拟服务直接耦合至驱动；固定金样沿用已验收的协议测试语义，保留真实网络边界和既有 Registry/Host。测试进程只通过 IPC 接收固定状态，退出后实际重新绑定端口；不将退出码单独作为资源证明。串行追加专项避免同端口争抢。

当前为项目自有固定本机模拟器及离线实验，并非独立第三方厂商模拟器、真实设备或完整协议栈。仅两次采样，不支持持续生产采集；30 秒与四拒绝预算是实验保护而非生产 SLA。五种真实回环驱动与四种离线驱动共同测试不等于十二协议同一运行会话；原三协议 Docker 实验入口保持不变。故障拒绝新样本不等于平台 STALE/BAD 端到端投影已验收；Host 集成、全量 Vite+、正式类型、中文文案、Markdown、真实 Docker/第三方设备及 Windows 手工信号关闭未在协作环境运行。禁止现场地址、写入、控制、生产可信上行或数据库权限扩大；未新增第三方依赖、锁文件、共享 Core Schema 或 React/Vue 契约变更。

ADR 保持 Proposed。

## 2026-12-07 · A9-14a Sparkplug B 固定 MQTT 5 接收候选

A9-14a 以仓库已锁定 MQTT.js 5.17.0 为实际传输 SDK，新增 Sparkplug B 固定 broker-local profile，保留原 offline profile。独立固定本机 MQTT 5 端点 mqtt://127.0.0.1:18884、实验身份 lab-sparkplug-gateway、独立传入的 43 字符 base64url 实验口令；不接收任意 URL、Topic、设备地址或配置凭据字段。复用原 MQTT 私有静态订阅传输、SDK/TCP 关闭确认和有界接收驱动，既有 MQTT local/docker 单主题装配不变；固定五个 Sparkplug Topic（NBIRTH、DBIRTH、DDATA、NDEATH、DDEATH），一次订阅请求全部 QoS 1、RAP=true、RH=2，完整逐主题 SUBACK 授权和原因码一致才就绪，原发布 QoS 0/1 与 retain 元数据保留并由固定报文门禁验证。拒绝控制主题、未知主题、降级或不完整授权；不开放 SDK Client、发布、重生、自动重连或重放。

共享接收驱动可装配内部固定报文门禁，默认 JSON 遥测门禁不变；Sparkplug 使用既有 Protobuf 门禁与原始 Buffer，复用 4 样本队列、2000ms 缓存期限、3000ms 操作期限和关闭生命周期。匹配死亡清空尚未消费的 GOOD 缓存，仅交付一次 BAD/null；未建立设备即匹配死亡则拒绝采集，终态不能由后续出生或增量恢复。旧 bdSeq 死亡不推进数据水位；异常/断线/过期使队列失效。已交付的正常样本不能追溯撤回，平台 STALE/报警端到端投影仍需独立验收。新增 sparkplug-broker-local-v1 模板，现有 12 协议目标共 16 固定实验模板，沿用相同规范 Tag，不表示可同时装配两个拥有相同 Tag 的来源；模板查询不连接网络或生成凭据。

依据 [Eclipse Sparkplug 3.0 规范](https://sparkplug.eclipse.org/specification/version/3.0/) 与 [MQTT.js v5.17.0 Client 源码](https://github.com/mqttjs/MQTT.js/blob/v5.17.0/src/lib/client.ts) 的固定订阅接口，采用现有 MIT 许可 SDK，不新增依赖或重新实现通用 MQTT。协议及资源复用保持在 Gateway 内部，不改变 Core 契约。实际第三方互操作仍需证据。

本轮是 Sparkplug B 的 MQTT 传输候选，不是完整 Sparkplug 3.0 Host 实现或成熟第三方设备互操作验收；固定 TCP 报文对端不是通用 Broker，不验证实际 Broker ACL、Will 自动发布、STATE、第三方 Edge Node 或 TLS。现有 Mosquitto 实验镜像已登记的 22 项风险不改变、未启动该镜像；独立安全 Broker 的实际运行、身份隔离、控制消息拒绝及真实 Edge Node 互操作留待专项。Modbus RTU 真实串口、SNMPv3 网络、IEC 61850 MMS 关联及其他厂商设备互操作仍待 A9-14 后续。无新增第三方依赖及锁文件、无真实设备/生产权限、无 Core Schema、数据库或双端 UI 改动。

ADR 保持 Proposed。
