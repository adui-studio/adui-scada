# A9-14c · Modbus RTU 真实串口接入候选

- 日期：2026-12-09
- 状态：PR #306 Draft；Windows 锁文件、原生加载及自动化复验已通过，真实虚拟串口互操作仍未完成。
- 关联：FR-003、FR-004、FR-009、FR-010、NFR-001、NFR-002、NFR-006。
- 基线：main `fb63371a14dbc38b9e67c545e6a73e8af6dd72e5`；沿用原 A9-14c 编号，由 PR #306 同一 Draft 分支承载实现，不新开 PR、不合并 main。

## 1. 已有能力与最小接入范围

PR #275 的离线 RTU 已进入 main。实际源码：

- [固定请求、CRC 和解析](../apps/gateway/src/drivers/peripheral-lab/modbus-rtu-wire.ts)：站号 1、FC04、地址 0、数量 1；正常 ADU 7 字节；原始无符号值 0～1000，按 0.1 缩放为液位百分比。严格检查 CRC、站号、功能码、字节数及范围。
- [离线驱动](../apps/gateway/src/drivers/peripheral-lab/peripheral-lab-driver.ts) 与 [目录](../apps/gateway/src/drivers/peripheral-lab/peripheral-lab-catalog.ts)：保留 `modbus-rtu/offline` 和 SNMPv3 的既有行为，沿用 `lab.modbus-rtu.level`、GOOD、sourceTimestamp=null 的映射；不得将错误响应或旧值交付为 GOOD。
- [Registry](../apps/gateway/src/adapter-registry.ts)、[只读契约](../apps/gateway/src/readonly-driver.ts)、[Host](../apps/gateway/src/acquisition-host.ts)、[Runner](../apps/gateway/src/acquisition-runner.ts)：继续复用，不将串口句柄、地址或凭据扩散至 Core、Server 或双框架 UI。

本批只补齐真实串口传输、独立模拟端、生命周期、帧边界和联合测试，不复制已通过的离线协议栈。先关闭本机虚拟串口或专用隔离实验对端范围，再独立评审物理 RS-485、真实设备和部署；现阶段不授权打开任何现场设备。

## 2. 原生 SDK 初步评审

现有 [Modbus TCP ADR](adr/0078-modbus-tcp-readonly-adapter-poc.md) 和 [根 Catalog](../pnpm-workspace.yaml) 明确对 modbus-serial@8.0.25 的可选 serialport 使用排除 override；不得假定 TCP 包自带可用串口绑定，不改变现有 TCP/模拟器依赖边界。

优先候选：直接在 Gateway 引入固定 `@serialport/bindings-cpp@13.0.1`，而非全量 serialport 流及协议解析器包，不撤销 TCP 的 optional override。仅使用底层串口收发接口，继续复用本项目已验收的固定 RTU 编解码。根 `allowBuilds:false` 明确拒绝该包的 `node-gyp-build` 安装脚本；运行时只尝试加载归档预编译，不自动源码编译。

已核对上游固定标签：

- [v13.0.1 Manifest](https://github.com/serialport/bindings-cpp/blob/v13.0.1/package.json)：TypeScript 声明入口 dist/index.d.ts、CommonJS 入口 dist/index.js、Node >=18、N-API 8 声明、安装脚本 node-gyp-build；直接依赖 bindings-interface 1.2.2、parser-readline 13.0.0、debug 4.4.0、node-addon-api 8.3.0、node-gyp-build 4.8.4。源码 Manifest 使用语义发布占位版本，最终 npm 归档、摘要与生成锁文件仍需核对。
- [固定版本 LICENSE](https://github.com/serialport/bindings-cpp/blob/v13.0.1/LICENSE)：MIT，分发须保留相应版权和许可文本；尚未完成实际 npm 归档、传递依赖及原生二进制许可清单审核。
- [固定版本入口](https://github.com/serialport/bindings-cpp/blob/v13.0.1/lib/index.ts) 与 [Windows 实现](https://github.com/serialport/bindings-cpp/blob/v13.0.1/lib/win32.ts)：提供 autoDetect/open、read、write、drain、flush、close；默认 lock=true。Windows close 先将 fd 清空再等待底层关闭；read 在发现关闭时将错误标记为 canceled。不能以 isOpen=false 或调用 close 替代实际资源回收证明。open 不接收 AbortSignal，超时后晚到的成功句柄必须被关闭，不允许交付采样。drain 等待写操作及系统 drain，不证明独立对端已收到。
- [Linux 实现](https://github.com/serialport/bindings-cpp/blob/v13.0.1/lib/linux.ts)：关闭会停止并销毁 Poller，再关闭 fd；Linux 行为不能代替 Windows 或真实 RS-485 验收。
- [npm 发布记录](https://www.npmjs.com/package/@serialport/bindings-cpp/v/13.0.1) 与 [公开直接漏洞查询](https://security.snyk.io/package/npm/%40serialport%2Fbindings-cpp)：当前查询未显示该包直接漏洞，不覆盖传递依赖、原生 ABI、安装脚本或实际归档安全。

现有根 [package.json](../package.json) 固定 Node 24.18.0、pnpm 12.23.0。上游最低 Node 要求与此不冲突，但不能据此断言 Node 24 原生加载成功。正式锁文件及 Windows 原生加载见下节实际证据；仍需完成实际归档、预编译目标、许可证和完整供应链评审，不手工补写锁文件或批准安装脚本。

## 3. 传输候选约束与负向验收

以下属于 A9-14c 同一交付的实现约束，不是已完成的代码或实际验收结果。

| 范围         | 约束                                                                                                                                                                                                                                                                         |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 实验端点     | 必须有独立、明确授权的虚拟串口对或隔离测试设备；不得默认选择 COM1、枚举后自动连接、允许任意工程地址或连接现场设备。具体端口由维护者确认。                                                                                                                                    |
| 参数         | 建议固定 19200 baud、8E1、无硬件/软件流控、独占打开；此为实验候选参数，不是已批准的设备配置。                                                                                                                                                                                |
| 只读         | 串口 write 仅传输固定 FC04 请求字节；不暴露原始收发句柄、任意报文、写寄存器、广播、扫描或控制 API。                                                                                                                                                                          |
| 生命周期     | 单句柄、单在途、固定有限读取预算；打开失败、取消、超时、关闭中断或任何无效响应均停止原会话；重复 close 幂等，但底层关闭异常不得吞掉或冒称成功。                                                                                                                              |
| 接收边界     | 按实际 bytesRead 累计固定长度；正常帧 7 字节、异常帧 5 字节，CRC 先校验，截断/字段错误拒绝。每次请求前 `flush()` 清理残留输入，残留不会作为 GOOD 样本交付；底层绑定没有非阻塞窥读接口，当前实现不能证明所有超出固定长度的尾随字节都会被检测并拒绝，不宣称完整 RTU 帧符合性。 |
| 时序         | 依据 [Modbus 串行线路规范](https://www.modbus.org/docs/Modbus_over_serial_line_V1.pdf) 的 RTU 字符间和帧间静默要求设计。JavaScript 计时及驱动缓冲不证明物理层微秒精度；若不能取得实际时序证据，只宣告固定实验互操作，不宣告完整规范符合性。                                  |
| 故障与迟到帧 | 同一会话失败后禁止复用，观察静默与关闭回收后方可独立建立新的授权实验会话。RTU 没有事务 ID，固定请求的合法迟到或重放响应不能凭 CRC 区分，不承诺防重放。                                                                                                                       |
| Host         | 沿用共享只读驱动契约，验证正常 snapshot/delta、失败来源独立终态、无旧正常值冒充实时采样、其他离线来源独立继续及全部资源关闭；不可同时以同一 Tag 标识装配两个未经映射审核的来源。                                                                                             |

独立模拟端使用独立金样校验固定 FC04 请求，不以被测编码器生成全部预期值。测试覆盖分片、完整正常响应、CRC/站号/功能/字节数/量程错误、异常响应、残留字节清理、截断、取消与打开竞态、Runner 超时后的晚到句柄关闭、预先取消的读取关闭、并发读拒绝、关闭失败、重复关闭、Host 联合采集、Registry 双端口与生产环境拒绝、模拟器/互操作 CLI 未确认拒绝。真实串口专项独立于 Mock/内存测试；缺失虚拟端口时不得默认为通过，不把本机虚拟端口等同真实物理 RS-485。

## 4. 当前阻塞与验收顺序

- 2026-12-09 在 PR #306 Draft 中新增实现候选：\`apps/gateway/src/drivers/modbus-rtu/serialport-binding.ts\`、\`modbus-rtu-serial-driver.ts\`、\`apps/gateway/lab/modbus-rtu-serial-simulator.mjs\`、离线回归与显式互操作入口；Registry 新增 \`modbus-rtu/local\`，保留 \`modbus-rtu/offline\`。未修改 Core Schema、Server、双框架 UI、Modbus TCP Driver 或其 optional override。
- 串口实验默认关闭：\`SCADA_GATEWAY_MODBUS_RTU_LAB_ENABLED=false\`；显式启用后仍须分别配置驱动端与模拟器端串口。路径仅允许 Windows COM1–COM256 或 Linux \`/dev/ttyUSB*\`、\`/dev/ttyACM*\`、\`/dev/ttyS*\` 固定格式，不枚举设备、不设置默认端口、不自动连接。独立互操作命令另需唯一确认参数。
- 代码候选固定 19200、8E1、独占打开、无硬件/软件流控；复用既有 FC04 请求与 CRC，正常 7 字节帧和异常 5 字节帧分开处理。分片读取累计到固定长度；每次请求前 `flush()` 清理残留输入，读取后采用 5ms 保守帧间等待。由于当前底层 API 没有非阻塞窥读，无法证明所有额外尾随字节都会被拒绝；JavaScript 计时也不证明物理层 t1.5/t3.5 微秒精度。RTU 无事务 ID，互操作 Host 显式 `maxRetries=0`，不宣称跨会话防重放。
- 维护者 Windows 在提交 `4cc54564` 对应格式化前工作区使用 pnpm 12.23.0 生成正式锁文件，依赖检查 17 个清单/59 项 Catalog、冻结安装、Core 构建、Registry 18/18、Gateway TypeScript、环境/共享配置、中文 683 个文件、Vite+ 838 个格式文件/648 个受检文件零警告错误、115 份 Markdown 与 Git 差异检查通过。独立串口专项 21/23，两个互操作 CLI 拒绝用例 spawnSync ETIMEDOUT；随后 Gateway 全量第一组 327 通过/2 跳过/0 失败、扩展组 17/17，累计 344 通过/2 跳过。实际互操作命令退出 1，仅通用失败提示。正式锁文件与 17 个其他文件格式调整已推送；完整验收未通过，不能把后续全量复验或打印的成功提示解释为首次失败已关闭。
- 锁文件差异经远端复核为六个新增包条目及对应 importer、Catalog 与 snapshots；固定 bindings-cpp 13.0.1、bindings-interface 1.2.2、parser-readline/parser-delimiter 13.0.0、debug 4.4.0、node-addon-api 8.3.0，复用 node-gyp-build 4.8.4 与既有相关依赖。原 Modbus TCP optional override 与 allowBuilds:false 不变，未发现无关依赖升级。Windows 原生绑定加载用例通过，仅证明本机加载，不证明完整归档、许可、安全或物理串口兼容性。
- 修复候选将模拟器及互操作 CLI 的确认参数、进程生产环境、根环境加载后生产环境和实验开关检查放在业务模块动态加载之前；保持端点白名单、双端点不同、独占打开、FC04、无重试、原 5000ms 拒绝测试预算。互操作在加载 Gateway 前验证端点；固定诊断区分环境、模块、端点、模拟器就绪、原生绑定、打开、请求、响应、排空、关闭、采样、Host 终态及退出。模拟器诊断仅允许完整固定行转发，不打印原始异常、端口或外部 stderr；退出等待改用 close 事件并清除竞争定时器，保留 SIGTERM/SIGKILL 和未确认退出失败，不调用 process.exit。
- 协作 Linux Node.js 22.16.0 在隔离目录还原三个候选 MJS 及原串口绑定，Git Blob 分别为 `1a2dd8d20f62b4a4fc7880854f996c071a556171`、`4de0c2d728e9a2a83878dbd8ad8941aae6660929`、`e1bbe2f7876696bf876029d37c1d39267acf1b72`、`901a0ce3e63741e2ca943bd468691046fc94ca26`，与远端一致。三份 MJS node --check 通过；首轮 Node 22 未启用 TypeScript 类型擦除导致 6/7，通过 NODE_OPTIONS='--experimental-strip-types --disable-warning=ExperimentalWarning' 修正协作运行参数后，实际 CLI 回归 7/7（933.944639ms），零失败、取消或跳过。三项新增用例在无项目依赖的隔离目录覆盖未确认/生产拒绝、实验开关拒绝、模块缺失及非法端点脱敏；没有打开串口、加载原生模块或运行真实采集。协作无法解析 GitHub 克隆域名，未执行固定 Node 24、完整 Gateway、正式 Vite+、类型、中文或文档检查；错误复盘全文已获取并核对相关条目，未逐段通读。
- Windows 快进分支后，先执行冻结安装、Core 构建及串口独立专项（预期 26 项，全部通过）；再执行 Gateway TypeScript、messages:check、vp check --fix、vp check、docs:check、git diff --check 及完整 test:gateway（预期 349 项，其中既有 2 项 Windows 跳过，347 通过、0 失败）。只在独立虚拟串口对已明确确认、配置无误且自动回归通过后单独执行真实互操作。不得自动重试、选择现场端口、合并 main 或标记真实互操作完成。
- 保持 PR #306 Draft、Assignee \`adui-dev\`；不合并 main，不连接现场 PLC/DCS/RS-485，不启用通用写入或生产可信上行。

保持 PR #303/#304/#305 原状态、A9-07 独立工作线及 Sparkplug 暂缓，不开放生产可信上行、设备写入或现场部署，不进入 A9-14d。本记录不构成任何实际设备连接授权。

### E-255 Windows 复验阻塞与夹具修复

维护者 Windows 快进至 `a7d387e7` 后，冻结安装与 Core 构建通过；串口专项 26 项中 25 通过、1 失败、零取消或跳过（978.2279ms）。此前两项互操作 CLI 超时用例本次分别 66.0454ms 和 65.0892ms，均通过；其他串口 Driver、原生绑定及 Host 夹具通过。失败项为非法端点固定脱敏诊断，正确输出后附加 Node `MODULE_TYPELESS_PACKAGE_JSON` 警告，stderr 精确断言失败。命令块按非零退出停止，后续类型、中文、Vite+、文档及全量 Gateway 未执行。原超时本次未复现，不证明其唯一根因或所有启动环境均已稳定。

实际 Gateway Manifest 声明 `type: module`；隔离夹具只复制入口和 TS 文件，遗漏最近的 package scope。修复仅在本次新建且 finally 回收的临时目录中写入 `apps/gateway/package.json`（仅 `{"type":"module"}`），恢复真实模块边界，不复制依赖或根环境，不修改仓库 Manifest、业务源码、锁文件、用户主目录配置或全局警告设置。保留原 5000ms 预算、全部 stderr 精确断言及工业安全限制。

修复后协作 Node 22 局部 CLI 7/7；原版本在该环境未复现 Windows 警告，正式验证仍待维护者执行。详见 [验收](VALIDATION.md)。保持 26 项专项与既有全量预期，不执行真实串口互操作直至自动化门禁通过且独立虚拟串口对已确认。

### Windows 自动化验收通过（2026-12-09）

维护者 Windows 从 `a7d387e7` 快进至 `1d059afbcd44a909efaff6e14bdcb05421228f89`，RTU 串口专项 26/26（1211.4116ms），零失败、取消或跳过；Gateway 主组 330 通过/2 个既有 Windows 跳过（8653.353ms）、扩展组 17/17（3496.722ms），累计 347 通过/2 跳过/0 失败或取消。Registry 18/18（包含在主组），Gateway TypeScript、中文 683 文件、Vite+ 838 个格式文件/648 个受检文件零警告、Lint 及类型错误、115 份 Markdown 和 Git 差异检查全部通过。`vp check --fix` 后两份文件格式变化已由维护者提交并推送 `9f70dcc638e2137fbc455e979b3e3e6909311e75`（Git Tree `63d848b2e08abd51e1979dea7bd8b7dac7c9d927`）；远端审阅确认仅测试路径 join 调用换行及 REQUIREMENTS 表格对齐，未改变业务、配置或断言。冻结安装与 Core 构建沿用上次成功证据，Core 构建在本次全量 Gateway 中亦重新执行。

E-253 与 E-255 自动化验收阻塞关闭：此前两个超时用例在独立组分别 79.6284ms、73.1845ms，在全量组分别 136.7859ms、120.5584ms，均通过；非法端点精确诊断独立 228.5299ms、全量 217.9725ms，均通过。未增加超时或屏蔽 Node 警告；原超时唯一根因仍未证实。E-254 真实虚拟串口互操作仍未取得通过证据，不将原生加载、Mock 驱动或 Host 夹具冒称真实设备验收。无已确认的独立虚拟串口对及端点配置；先由维护者确认实际虚拟串口配对和资源空闲，禁止自动选择或打开现场 COM。PR #306 保持 Draft、Assignee adui-dev；不连接现场 PLC/DCS/RS-485、不开放写入、生产可信上行或部署。

下一步仅在维护者确认独立虚拟串口对后执行一次既有互操作入口，记录完整固定诊断及退出码。通过条件为两次只读 FC04、两批 snapshot/delta（25/26，GOOD、源时间 null）、零重试、Host CLOSED 与模拟器退出和管道回收。参见 [验收](VALIDATION.md)。实际归档完整许可、安全评审和 Linux 原生加载仍待独立验证；不得为实验启用未经审查的驱动安装或关闭系统安全功能。
