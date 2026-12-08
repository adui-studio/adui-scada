# ADR-0082：FANUC FOCAS 外部原生 SDK 只读适配器候选

- 状态：Proposed
- 日期：2026-12-08
- 关联需求：FR-003、FR-004、FR-009、FR-010、NFR-001、NFR-002、NFR-003、NFR-005、NFR-006
- 关联：[ADR-0077](0077-multiprotocol-gateway-adapter-architecture.md)、[ADR-0002](0002-industrial-io-security.md)、[工业协议接入路线](../GATEWAY_PROTOCOL_ROADMAP.md)

## 1. 背景与实证

A9-19 扩展 FANUC CNC 数据接入。与已完成的固定二进制协议实验不同，本次没有取得可用于实现 FOCAS 线路协议的正式报文规范，也没有取得厂商 SDK 文件及对应许可。不能以自造 TCP 报文、通用 JSON 或合成值代替 FOCAS 实现。

2026-12-08 核查公开资料：

| 资料 | 能支持的结论 | 尚未证明 |
| --- | --- | --- |
| [FANUC America FOCAS2 Library](https://www.fanucamerica.com/products/software/cnc/focas2-library) | 厂商提供 Windows 应用库，经 Ethernet 或 HSSB 访问 CNC；涵盖轴、主轴和设备信息等读写能力 | 当前可取得 SDK 版本、位数、价格、再分发许可、各 CNC 型号选件 |
| [PTC Kepware 安装说明](https://support.ptc.com/help/kepware/drivers/en/kepware/drivers/FANUCFOCAS1ETHERNET/install-focas-library.html) | 该第三方产品要求另行取得 FOCAS 库，列出 A02B-0207-K732 / A02B-0207-K737，且自身驱动要求 32 位 DLL | 不能将 Kepware 的 32 位要求推广到所有 FOCAS SDK |
| [历史 Linux 手册镜像](https://studylib.net/doc/25209935/focas2-linux)、[历史库文件清单](https://www.inventcom.net/support/fanuc/focas-library-cd) | 存在 Linux Ethernet 库的历史记录；历史手册第 2.5 节提及可再分发，同时将该库描述为专有软件 | 当前 SDK 对应授权条款、下载渠道、适用 CPU/ABI、容器部署许可；不能凭历史手册批准本次分发 |
| [句柄文档](https://www.inventcom.net/fanuc-focas-library/General/handle)、[连接函数](https://www.inventcom.net/fanuc-focas-library/handle/cnc_allclibhndl3)、[主轴读取](https://www.inventcom.net/fanuc-focas-library/position/cnc_acts)、[关闭函数](https://www.inventcom.net/fanuc-focas-library/handle/cnc_freelibhndl) | 可确定初步 SDK 调用链；第三方参考资料说明句柄有线程归属、连接超时以秒表示、主轴转速由返回结构提供 | 必须以实际获授权 SDK 的原始头文件、手册、二进制及真实执行验证 ABI 和支持范围 |

不直接使用第三方网站镜像的 SDK 二进制，不宣称 FOCAS 库开源，也不笼统断言所有版本禁止再分发。

## 2. 提议的最小架构

保留现有 Node.js Gateway、ReadonlyGatewayDriver、Host/Runner 与 Core Sample 契约。候选方案是在 Gateway 侧增加受控的独立原生 SDK 子进程；优先以实际取得的 SDK 支持平台为准，不预先要求 Windows 服务、.NET、Rust、C++ 工具链或 Linux 容器变更。需要原生桥时优先评估使用 SDK 原始 C 头文件编译小型桥，不手工猜测结构布局、long 位宽、调用约定或导出符号，不把厂商 SDK 加入前端或 Core。

```text
React / Vue Runtime ← 平台只读 Tag 投影
                          ↑
Gateway Host / Runner ← ReadonlyGatewayDriver
                          ↑
                 受控私有进程通信（项目自有契约）
                          ↑
                 原生 SDK 桥（同一所有者线程）
                          ↑
                      FANUC FOCAS2
                          ↑
                 授权 CNC / 官方适用模拟器
```

候选桥只提供固定初始化、采样、关闭能力，私有通信不属于 FOCAS 线路协议。初期不需要公共监听端口、通用 SDK 调用、动态库路径由工程文件控制、跨机器路由、通用读写地址或设备自动发现。禁止将原生调用放在 Gateway 主事件循环中；实际 SDK 同线程取得/读取/释放句柄，进程监督处理调用挂起或崩溃，不能用 Promise 超时假装原生调用已经停止。正常关闭等待句柄释放与子进程实际退出；不确定的关闭进入既有隔离语义，不提前重连。

## 3. 首个读取候选

| 步骤 | 厂商 API 候选 | 预期行为 |
| --- | --- | --- |
| 建立连接 | cnc_allclibhndl3 | 使用受控部署端点、非零有限超时和输出句柄；成功后才读取 |
| 读取主轴 | cnc_acts | 仅成功状态并且返回值通过型号、单位和类型校验时生成样本 |
| 释放句柄 | cnc_freelibhndl | 对已取得句柄执行释放；失败时不复用不确定句柄 |

固定实验 Tag 候选为 lab.focas.spindle-speed，number，单位 rpm；采用实际 SDK 对应机型文档解释主轴值，不默认选定主轴等于全部主轴，不推测倍率或固定物理范围。首轮拟验证停止值 0、有效转速、非成功返回、无效值与重复读取；仅经校验成功返回映射 GOOD，设备源时间缺失时为 null。SDK 连接、读取、关闭任一故障应阻止旧 GOOD 数据交付；质量失效与会话恢复沿用共享 Runner 和平台 freshness 契约。不开放 PMC 写入、程序下载、宏变量修改、控制命令、通用原生函数名或真实设备地址。

Linux 历史手册还描述了进程初始化及线程/进程退出 API；具体顺序以取得版本的手册与实际 SDK 测试确定，不照搬 Windows 初始化流程。位数与 ABI 必须分别核实；不得因为文件名含 32 就推定其机器架构。SDK 自有日志不得污染 Gateway 采集输出或泄露设备信息。

## 4. SDK 与验收入口

实际代码实施前取得以下材料，单次集中核验：

1. 通过 FANUC 官方或授权渠道取得的 SDK 版本、原始头文件、对应平台二进制及随附许可/手册。只在核实权限后读取或安装；本仓库默认不提交、镜像内置或再分发该 SDK。
2. 核对目标系统、CPU/位数、链接与运行时依赖、SDK 初始化与释放方式、真实设备型号及所需选件。先评估 Windows 独立桥；Linux Docker 原生运行需实际目标 SDK 和许可证据，不假定与 Windows 兼容。
3. 核对有限超时、独立进程终止和资源回收能力；如果官方或授权模拟器可提供同版本 SDK 访问，优先使用隔离模拟环境。无模拟器时不连接现场，等待单独授权的非生产台架。
4. 开发时先通过独立 SDK 端口替身回归（不得计为真实协议），再进行实际 SDK 加载、连接、只读采样、失败关闭和至少一项共享 Host 联合采集；最后执行仓库适用质量链。没有实际 SDK 互操作证据前不增加正式协议注册或模板数量。

建议验证矩阵：无 SDK / ABI 不符拒绝；初始化失败不读取；非成功返回不产出 GOOD；读取消或超时后的迟到结果拒绝；释放失败与子进程崩溃可见；独立来源故障隔离；固定只读函数白名单；实际厂商 SDK 同线程调用及重复连接释放；正式 Windows 类型、零警告质量和文档检查。具体预算在得到 SDK 证据后确认。

## 5. 备选及决策边界

若用户无法取得适用的 FOCAS SDK，可另行评审 CNC 厂商支持的 MTConnect Agent 或 OPC UA 接口，以独立协议方式接入 CNC 数据，不将其命名为 FOCAS，也不默认将 FANUC 设备支持推广到全部型号。其他工业协议研发不受本项 SDK 供应阻塞。

本 ADR 只提出架构与验收方案，不增加驱动、依赖、SDK 文件、协议标识或设备模板，不运行原生库、不扫描 CNC、不发起现场连接；生产可信上行、Sparkplug 未完成门禁及设备写入仍保持原边界。PR #303 ADS 仍为独立待验收 Draft，本评审不假定其合并。
