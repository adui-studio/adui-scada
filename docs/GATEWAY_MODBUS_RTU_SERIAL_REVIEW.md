# A9-14c · Modbus RTU 真实串口接入候选

- 日期：2026-12-09
- 状态：实现候选已提交 PR #306 Draft；依赖锁文件、Windows 原生加载、完整质量链及虚拟串口互操作尚待验收。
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

- 2026-12-09 在 PR #306 Draft 中新增实现候选：\`apps/gateway/src/drivers/modbus-rtu/serialport-binding.ts\`、\`modbus-rtu-serial-driver.ts\`、\`apps/gateway/lab/modbus-rtu-serial-simulator.mjs\`、离线回归与显式互操作入口；Registry 新增 \`modbus-rtu/local\`，保留 \`modbus-rtu/offline\`。未修改 Core Schema、Server、双框架 UI、Modbus TCP Driver 或其 optional override。
- 串口实验默认关闭：\`SCADA_GATEWAY_MODBUS_RTU_LAB_ENABLED=false\`；显式启用后仍须分别配置驱动端与模拟器端串口。路径仅允许 Windows COM1–COM256 或 Linux \`/dev/ttyUSB*\`、\`/dev/ttyACM*\`、\`/dev/ttyS*\` 固定格式，不枚举设备、不设置默认端口、不自动连接。独立互操作命令另需唯一确认参数。
- 代码候选固定 19200、8E1、独占打开、无硬件/软件流控；复用既有 FC04 请求与 CRC，真实串口解析单独区分正常 7 字节帧和异常 5 字节帧。分片读取累计到固定长度；读取后采用 5ms 保守帧间等待，但 JavaScript 计时不证明物理层 t1.5/t3.5 微秒精度。RTU 无事务 ID，互操作 Host 显式 \`maxRetries=0\`，不宣称跨会话防重放。
- 新增 \`@serialport/bindings-cpp@13.0.1\` Catalog 与 Gateway Manifest 候选，并仅为该包增加 pnpm 原生安装脚本许可。**当前 pnpm-lock.yaml 尚未更新**；协作环境 \`git ls-remote\` 因 GitHub DNS 失败，无法执行固定 pnpm 12.23.0 生成锁文件。npm 页面确认 13.0.1、MIT、五项直接依赖；UNPKG 列出 prebuilds 目录，但 Windows x64 预编译文件名、归档完整性和本机原生加载尚未实际核验。直接漏洞查询无已知直接漏洞，不替代完整传递依赖审计。
- 本轮没有执行 Windows Node、真实原生串口、正式 pnpm 安装、Gateway TypeScript、Vite+、Node 专项、共享配置、中文、文档或 Git 差异检查。不能将候选代码视为已验收；也没有连接真实物理设备。
- 下一步先由维护者在 Windows 使用固定 pnpm 12.23.0 执行 \`pnpm install --lockfile-only\`，审阅并提交正式锁文件；再执行 \`pnpm install --frozen-lockfile\`、\`pnpm run deps:check\`、\`pnpm run build:core\`、\`pnpm run test:gateway:modbus-rtu:serial\`、Registry、Gateway 类型、环境/共享配置、中文、Vite+、文档及 Git 差异检查。全部通过后，另行在已确认的虚拟串口对上显式执行 \`pnpm run lab:gateway:modbus-rtu:serial:interop -- --confirm-modbus-rtu-serial-interop\`。
- 保持 PR #306 Draft、Assignee \`adui-dev\`；不合并 main，不连接现场 PLC/DCS/RS-485，不启用通用写入或生产可信上行。

保持 PR #303/#304/#305 原状态、A9-07 独立工作线及 Sparkplug 暂缓，不开放生产可信上行、设备写入或现场部署，不进入 A9-14d。本记录不构成任何实际设备连接授权。
