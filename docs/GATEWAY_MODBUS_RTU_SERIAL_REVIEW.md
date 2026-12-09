# A9-14c · Modbus RTU 真实串口接入候选

- 日期：2026-12-09
- 状态：SDK 与传输边界初步评审，尚未实现驱动、安装依赖或取得真实串口证据。
- 关联：FR-003、FR-004、FR-009、FR-010、NFR-001、NFR-002、NFR-006。
- 基线：main `fb63371a14dbc38b9e67c545e6a73e8af6dd72e5`；沿用原 A9-14c 编号。PR #303、#304、#305 保持各自评审状态，不将未合并代码视为主线事实。

## 1. 已有能力与最小接入范围

PR #275 的离线 RTU 已进入 main。实际源码：

- [固定请求、CRC 和解析](../apps/gateway/src/drivers/peripheral-lab/modbus-rtu-wire.ts)：站号 1、FC04、地址 0、数量 1；正常 ADU 7 字节；原始无符号值 0～1000，按 0.1 缩放为液位百分比。严格检查 CRC、站号、功能码、字节数及范围。
- [离线驱动](../apps/gateway/src/drivers/peripheral-lab/peripheral-lab-driver.ts) 与 [目录](../apps/gateway/src/drivers/peripheral-lab/peripheral-lab-catalog.ts)：保留 `modbus-rtu/offline` 和 SNMPv3 的既有行为，沿用 `lab.modbus-rtu.level`、GOOD、sourceTimestamp=null 的映射；不得将错误响应或旧值交付为 GOOD。
- [Registry](../apps/gateway/src/adapter-registry.ts)、[只读契约](../apps/gateway/src/readonly-driver.ts)、[Host](../apps/gateway/src/acquisition-host.ts)、[Runner](../apps/gateway/src/acquisition-runner.ts)：继续复用，不将串口句柄、地址或凭据扩散至 Core、Server 或双框架 UI。

本批只补齐真实串口传输、独立模拟端、生命周期、帧边界和联合测试，不复制已通过的离线协议栈。先关闭本机虚拟串口或专用隔离实验对端范围，再独立评审物理 RS-485、真实设备和部署；现阶段不授权打开任何现场设备。

## 2. 原生 SDK 初步评审

现有 [Modbus TCP ADR](adr/0078-modbus-tcp-readonly-adapter-poc.md) 和 [根 Catalog](../pnpm-workspace.yaml) 明确对 modbus-serial@8.0.25 的可选 serialport 使用排除 override；不得假定 TCP 包自带可用串口绑定，不改变现有 TCP/模拟器依赖边界。

优先候选：直接在 Gateway 引入固定 `@serialport/bindings-cpp@13.0.1`，而非全量 serialport 流及协议解析器包，不撤销 TCP 的 optional override。仅使用底层串口收发接口，继续复用本项目已验收的固定 RTU 编解码。该选择为候选，尚未批准原生构建脚本或生产分发。

已核对上游固定标签：

- [v13.0.1 Manifest](https://github.com/serialport/bindings-cpp/blob/v13.0.1/package.json)：TypeScript 声明入口 dist/index.d.ts、CommonJS 入口 dist/index.js、Node >=18、N-API 8 声明、安装脚本 node-gyp-build；直接依赖 bindings-interface 1.2.2、parser-readline 13.0.0、debug 4.4.0、node-addon-api 8.3.0、node-gyp-build 4.8.4。源码 Manifest 使用语义发布占位版本，最终 npm 归档、摘要与生成锁文件仍需核对。
- [固定版本 LICENSE](https://github.com/serialport/bindings-cpp/blob/v13.0.1/LICENSE)：MIT，分发须保留相应版权和许可文本；尚未完成实际 npm 归档、传递依赖及原生二进制许可清单审核。
- [固定版本入口](https://github.com/serialport/bindings-cpp/blob/v13.0.1/lib/index.ts) 与 [Windows 实现](https://github.com/serialport/bindings-cpp/blob/v13.0.1/lib/win32.ts)：提供 autoDetect/open、read、write、drain、flush、close；默认 lock=true。Windows close 先将 fd 清空再等待底层关闭；read 在发现关闭时将错误标记为 canceled。不能以 isOpen=false 或调用 close 替代实际资源回收证明。open 不接收 AbortSignal，超时后晚到的成功句柄必须被关闭，不允许交付采样。drain 等待写操作及系统 drain，不证明独立对端已收到。
- [Linux 实现](https://github.com/serialport/bindings-cpp/blob/v13.0.1/lib/linux.ts)：关闭会停止并销毁 Poller，再关闭 fd；Linux 行为不能代替 Windows 或真实 RS-485 验收。
- [npm 发布记录](https://www.npmjs.com/package/@serialport/bindings-cpp/v/13.0.1) 与 [公开直接漏洞查询](https://security.snyk.io/package/npm/%40serialport%2Fbindings-cpp)：当前查询未显示该包直接漏洞，不覆盖传递依赖、原生 ABI、安装脚本或实际归档安全。

现有根 [package.json](../package.json) 固定 Node 24.18.0、pnpm 12.23.0。上游最低 Node 要求与此不冲突，但不能据此断言 Node 24 原生加载成功。正式依赖变更前需要取得固定发布包完整元数据、预编译目标、许可证、安装脚本及风险评审；按 Catalog 统一声明，只增加 Gateway 的直接依赖，保留 TCP 的 override，严格限定必要的原生构建授权。使用真实 pnpm 生成锁文件，禁止手工补写 integrity、importer 或 snapshots；冻结安装与依赖检查之后再确认实际运行时导出及 NodeNext 类型。

## 3. 传输候选约束与负向验收

以下属于 A9-14c 同一交付的实现约束，不是已完成的代码或实际验收结果。

| 范围 | 约束 |
| --- | --- |
| 实验端点 | 必须有独立、明确授权的虚拟串口对或隔离测试设备；不得默认选择 COM1、枚举后自动连接、允许任意工程地址或连接现场设备。具体端口由维护者确认。 |
| 参数 | 建议固定 19200 baud、8E1、无硬件/软件流控、独占打开；此为实验候选参数，不是已批准的设备配置。 |
| 只读 | 串口 write 仅传输固定 FC04 请求字节；不暴露原始收发句柄、任意报文、写寄存器、广播、扫描或控制 API。 |
| 生命周期 | 单句柄、单在途、固定有限读取预算；打开失败、取消、超时、关闭中断或任何无效响应均停止原会话；重复 close 幂等，但底层关闭异常不得吞掉或冒称成功。 |
| 接收边界 | 按实际字节数累计分片，严格有界；区分 7 字节正常帧、5 字节异常帧和多余/截断/错误字节，异常帧不交付 GOOD；不将一次 read 或 data 回调当作完整帧。 |
| 时序 | 依据 [Modbus 串行线路规范](https://www.modbus.org/docs/Modbus_over_serial_line_V1.pdf) 的 RTU 字符间和帧间静默要求设计。JavaScript 计时及驱动缓冲不证明物理层微秒精度；若不能取得实际时序证据，只宣告固定实验互操作，不宣告完整规范符合性。 |
| 故障与迟到帧 | 同一会话失败后禁止复用，观察静默与关闭回收后方可独立建立新的授权实验会话。RTU 没有事务 ID，固定请求的合法迟到或重放响应不能凭 CRC 区分，不承诺防重放。 |
| Host | 沿用共享只读驱动契约，验证正常 snapshot/delta、失败来源独立终态、无旧正常值冒充实时采样、其他离线来源独立继续及全部资源关闭；不可同时以同一 Tag 标识装配两个未经映射审核的来源。 |

独立模拟端使用独立金样校验固定 FC04 请求，不以被测编码器生成全部预期值。测试至少覆盖分片、完整正常响应、CRC/站号/功能/字节数/量程错误、异常响应、额外与截断字节、取消与打开竞态、超时后晚到结果、并发读拒绝、关闭失败、重复关闭、双端重新独占打开、Host 联合采集和非授权报文拒绝。模拟端不得提供任意功能码或写操作。真实串口专项独立于 Mock/内存测试；缺失虚拟端口时不得默认为通过，不把本机虚拟端口等同真实物理 RS-485。

## 4. 当前阻塞与验收顺序

- 2026-12-09 已读取实际 RTU 源码、Registry、原生绑定固定标签以及主线依赖配置，并取得未截断的 main Git tree；尚未完成 AGENTS 要求的 AI_MISTAKES.md 逐段全文复盘。本次仅提交评审 Markdown，未修改代码、依赖、脚本、锁文件或安全门禁。
- 协作容器 Node 22.16.0，`git ls-remote` 因 GitHub DNS 解析失败，`corepack pnpm --version` 因 npm Registry EAI_AGAIN 失败；固定 pnpm/Vite+、Windows 原生加载和独立授权串口均不可用。未执行正式 deps:check、类型检查、测试或 docs:check。
- 同一个 A9-14c Draft 分支继续承载后续依赖及实现，不将本评审作为已完成阶段、不拆出新的路线或编号。先完成强制复盘和依赖供应链评审，正式生成锁文件、冻结安装及实际 SDK 加载；再实现固定只读串口传输、独立模拟器、集中测试和文档同步。
- 正式质量门禁：Core 构建、RTU 新专项与原 peripheral/Registry/Host 回归、Gateway 类型检查、共享配置、依赖目录、中文、Vite+ 零警告、文档、Git 差异检查；另行取得 Windows 独立虚拟串口的真实收发及回收证据。相关脚本名称在实现后依据实际仓库核对，不虚构现有测试入口。

保持 PR #303/#304/#305 原状态、A9-07 独立工作线及 Sparkplug 暂缓，不开放生产可信上行、设备写入或现场部署，不进入 A9-14d。本记录不构成任何实际设备连接授权。
