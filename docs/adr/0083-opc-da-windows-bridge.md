# ADR-0083：OPC DA Windows 只读采集桥候选

- 状态：Proposed
- 日期：2026-12-08
- 关联需求：FR-003、FR-004、FR-009、FR-010、NFR-001、NFR-002、NFR-003、NFR-005、NFR-006
- 关联：[ADR-0077](0077-multiprotocol-gateway-adapter-architecture.md)、[ADR-0082](0082-focas-external-sdk-adapter.md)、[协议路线](../GATEWAY_PROTOCOL_ROADMAP.md)

## 1. 实际资料和选型边界

[OPC Foundation Classic](https://opcfoundation.org/about/opc-technologies/opc-classic/) 明确 OPC Classic 基于 Windows COM/DCOM，DA 提供值、质量和时间信息。其 [Classic 规范下载](https://opcfoundation.org/developer-tools/specifications-classic) 目前面向会员；本次未取得完整 Classic 规范或正式 SDK 安装物。不能将 OPC UA 或通用 HTTP 客户端冒充 OPC DA。

| 候选 | 已核查事实 | 处理 |
| --- | --- | --- |
| [TitaniumAS.Opc.Client](https://github.com/titanium-as/TitaniumAS.Opc.Client/tree/77e34b6cea1b083294042ffd69b10696733d366f) | MIT；公开说明支持 DA 1.0/2.05A/3.0；固定源码提交的 csproj 为 .NET Framework 4.0，packages.config 使用 Common.Logging 与 Common.Logging.Core 3.3.0 | 仅候选；现代运行时、依赖安全、COM 注册和位数待核实 |
| [Opc.Classic.Windows](https://www.nuget.org/packages/Opc.Classic.Windows/) | 核查时公开版本 0.4.3-alpha.1，项目自述 Alpha | 不引入预览版跨平台 DCOM 实现 |
| [Matrikon OPC Simulation Server](https://www.matrikonopc.com/products/opc-drivers/opc-simulation-server.aspx) | 厂商提供非生产免费 DA 模拟器 | 通过官方渠道取得，确认许可、安装版本、独立测试权限后进行 Windows 实验；不随项目分发 |

已直接核对 TitaniumAS 固定提交的 README、LICENSE、csproj、nuspec、packages.config、OpcDaItemValue.cs、OpcDaQuality.cs、OpcDaItem.cs。上游支持读取和写入并不意味着其应用默认只读。未核实实际 NuGet 包内容、传递依赖漏洞或 DCOM 互操作；不批准引入现有旧库，也不选择另一未评审的替代库。保留 [Microsoft DCOM 强化要求](https://learn.microsoft.com/en-us/troubleshoot/mem/configmgr/console-management/dcom-hardening-change-effect)，不关闭强化、不放开匿名激活或全局 COM 权限。

## 2. 实施方案与验收输入

Gateway 仍为现有 Node.js/TypeScript 独立网关。候选为独立 Windows 原生采集桥：部署在经批准的 OPC DA 模拟器所在的 Windows 主机；仅运行固定实验读取，原生阻塞操作和 COM 资源与主 Gateway 事件循环隔离。先验证同机 COM，不启用远程 DCOM；未来 Linux Docker Gateway 到 Windows 桥的身份、传输、授权和进程监督另行评审，不把本机标准输入输出直接跨宿主转发。不新增 UI、Core、数据库、正式发布或 Gateway 公共接口。

取得实际 Windows SDK 及许可后，以厂商或上游真实接口进行测试。固定源码 README 展示 Bootstrap.Initialize（MTA）、UrlBuilder.Build、OpcDaServer.Connect、AddGroup、AddItems、group.Read(group.Items, OpcDaDataSource.Device) 和 Dispose 入口。候选只使用经审核的固定一项 ItemID，具体 ItemID 必须由维护者在隔离模拟器创建为只读并核对；不直接把 Random.Int2 等默认模拟项当成只读权限证据。不暴露浏览、写、任意 ProgID、任意地址、通用 COM 调用或动态 DLL 加载接口。若原生组件或权限不满足则拒绝启动；不擅自安装系统组件、修改注册表或 DCOM 配置。

原生桥应检查整体调用及每项 HRESULT、ItemID、类型和 AccessRights，首个实验仅接受 S_OK 与经确认仅可读的数值项。保留 SDK 原生线程/Apartment 约束；取消需要真实调用结束或受控子进程退出证据，不能以 Promise 超时冒充 COM 已释放。等待 Item/Group/Server 清理完成，失败隔离；正常读和关闭均需有界。原生进程日志与结构化采集结果隔离，不输出真实设备地址、账户或原始异常。

## 3. 候选数据映射

依据 [OPC Foundation OPC UA Part 8 A.3.2](https://reference.opcfoundation.org/specs/OPC-10000-8/a-3-2) 对 DA 质量字和时间映射的公开说明，DA Quality 为 16 位值，低八位包含主质量、子状态及限位，高八位为厂商专用。桥需要保留原始位模式；如果 SDK 使用 signed short，先按位还原 unsigned 16 位，而不是将负值误当坏质量。下表为 ADui 首个固定数值实验的保守映射提议，不是对完整 OPC DA 质量枚举的替代。

| 输入 | 候选输出 |
| --- | --- |
| 非成功 HRESULT、越权、错 ItemID、非法类型 | 拒绝本次读取，不交付旧值 |
| 普通 GOOD 且无未经解释的扩展、数值有效 | GOOD |
| 标准 UNCERTAIN、可解释的本地覆盖或限位 | UNCERTAIN，具体子状态按实际 SDK 评审 |
| BAD | BAD/null，不输出旧数值 |
| 保留主质量、未知子状态、未知厂商扩展 | 拒绝或保守降级，须有明确枚举映射及回归，不默认 GOOD |
| 源时间 | 从实际 DA 数据时间转换为 UTC ISO 时间；不得用当前时间填充或猜测时区 |

候选 Tag 为 lab.opc-da.level，单位百分比，实验值域 0～100；只有在模拟器明确提供这一单位和范围后才启用，禁止猜测缩放。固定本机模拟实验与平台 freshness、跨来源隔离复用现有 Runner/Host 契约。

## 4. 集中退出条件

- 实际授权 SDK、版本、哈希、位数、运行时、传递依赖和本机模拟器许可核实；COM 安全初始化和模拟器专用只读项确证。
- 独立桥与 SDK 真实连接、读取、权限确认、时间和质量映射、失败路径、取消、关闭及再次连接；正常和故障隔离至少各一项共享 Host 联合测试。
- 缺组件、位数不符、错误 HRESULT、写权限、保留质量、错误类型、错误时间、过期读、关闭失败全部拒绝或按明确规则降级；不伪造真实协议回包或采样。
- 正式 Windows 增量质量链通过，取得真实 COM 验收后才注册实验适配器及版本模板，不放宽生产准入。

当前仅完成公开规范与上游源码静态评审。协作 Linux 无 Windows COM、无 dotnet、无授权 SDK/模拟器，且直接 Git 克隆失败；尚未完成仓库错误复盘逐段全文审查，不修改代码、配置或依赖。未执行 COM、模拟器、映射单测或完整仓库 Vite+/docs:check。后续允许独立推进可跨平台验证的协议，不能因本机 COM 缺件长期阻塞其他扩展。
