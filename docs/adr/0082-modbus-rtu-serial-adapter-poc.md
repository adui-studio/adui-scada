# ADR-0082：Modbus RTU 固定本机串口只读适配器 PoC

- 状态：Proposed
- 日期：2026-12-09
- 阶段：A9-14c
- 关联需求：FR-003、FR-004、FR-009、FR-010、NFR-001、NFR-002、NFR-006

## 背景

主线已具备 Modbus RTU 离线请求/响应金样、CRC16 校验、固定 Tag 映射及共享 Gateway Runner/Host，但没有真实串口传输。A9-14c 在不复制协议编解码、不修改 Core 采集契约、不接触现场设备的前提下，为独立虚拟串口对增加有限的只读实验。

## 决策候选

### 原生依赖

Gateway 直接依赖固定版本 \`@serialport/bindings-cpp@13.0.1\`，只使用其底层 \`autoDetect/open/read/write/drain/flush/close\` API，不引入全量 \`serialport\` 流抽象或第二套 Modbus RTU 解析器。依赖版本由根 pnpm Catalog 管理，保留既有 \`modbus-serial@8.0.25>serialport:optional\` override；不让 Modbus TCP 引入串口原生依赖。

根 `allowBuilds` 对 `@serialport/bindings-cpp` 显式设为 `false`，安装阶段拒绝执行其 `node-gyp-build` 脚本。运行时通过包提供的加载器尝试加载归档内的预编译 N-API 二进制，不自动从源码编译；若 Windows/Linux 目标缺少匹配二进制，原生绑定加载测试应失败关闭。未来若需要源码编译，必须另行取得维护者明确批准后再调整 `allowBuilds`。正式锁文件只能由仓库固定 pnpm 12.23.0 生成，不允许手工编造 integrity 或 snapshots。

上游 npm 页面列出版本 13.0.1、MIT、五项直接依赖及内置 TypeScript 声明；SerialPort 安装指南说明常见平台预编译二进制随包分发，UNPKG 归档目录显示包含 prebuilds 与 LICENSE。已取得维护者 Windows 锁文件及原生加载用例证据，实际安装归档、逐项预编译文件名与完整许可和安全审计仍待完成。参见 [npm 13.0.1](https://www.npmjs.com/package/@serialport/bindings-cpp)、[安装说明](https://serialport.io/docs/guide-installation/)、[归档目录](https://app.unpkg.com/%40serialport/bindings-cpp%4013.0.1)、[直接漏洞查询](https://security.snyk.io/package/npm/%40serialport%2Fbindings-cpp)。

### Registry 与环境边界

保留原 \`modbus-rtu/offline\`；新增 \`modbus-rtu/local\`，其路径仅从进程环境读取，不接受工程 JSON、Tag、HTTP 请求或用户可控配置字段。根 \`.env.example\` 提供：

- \`SCADA_GATEWAY_MODBUS_RTU_LAB_ENABLED=false\`
- \`SCADA_GATEWAY_MODBUS_RTU_PORT=\`
- \`SCADA_GATEWAY_MODBUS_RTU_SIMULATOR_PORT=\`

只有显式启用本机实验并提供两个不同的受支持端口路径后，才能装配本机串口 Driver。路径不自动枚举、不提供默认 COM 端口、不扫描设备。互操作 CLI 还必须接收唯一确认参数。两个端口必须是维护者已确认的虚拟串口对或隔离测试设备；该环境门禁不证明设备本身为虚拟设备。

### 固定只读传输

- 参数候选：19200 baud、8 data bits、even parity、1 stop bit（8E1）、lock=true、关闭 RTS/CTS 与 XON/XOFF、HUPCL=false。该值仅用于独立实验，不是现场设备通用配置。
- 只发送既有固定 FC04 请求：站号 1、起始地址 0、数量 1；不接受任意报文、地址、功能码、广播、写寄存器或控制 API。
- 复用既有 RTU CRC 与固定 Tag \`lab.modbus-rtu.level\`，原始值 0～1000 按 0.1 缩放；成功样本为 GOOD、sourceTimestamp=null。
- 串口读按实际 bytesRead 累计到固定帧长；正常帧为 7 字节，异常响应为 5 字节，CRC 必须先验证。截断、错误站号/功能/字节数、越界值和异常响应均拒绝并关闭本会话。每次请求前 `flush()` 清理上一轮残留输入，残留不会作为样本交付；但当前底层 API 没有非阻塞窥读，不能证明所有额外尾随字节都会被检测并拒绝，必须保留此实验限制。
- 每个 Driver 只有一个句柄、一个在途读取。打开阶段取消须等待晚到句柄并关闭；read 超时、取消（包括调用前已取消）和协议错误均停止该实例。关闭 Promise 幂等，但底层关闭失败必须向 Runner 暴露，不得伪报 CLOSED。Driver、Registry、模拟器和互操作入口拒绝 `NODE_ENV=production`；Registry 与模拟器分别校验两个不同的端口。
- RTU 无事务 ID；实验 Host 使用 maxRetries=0。响应读取后采用 5ms 保守帧间等待，但不声称 JavaScript 计时证明物理层 t1.5/t3.5 精度或完整串行线路规范符合性。

### 独立模拟器与验证

独立模拟器只接受两次固定 FC04 金样请求，返回两份独立 CRC 正确的固定响应；仅在唯一 CLI 确认参数、实验开关、两个不同端口及非生产环境均满足后打开串口，30 秒 watchdog、信号关闭、输出有界且不回显串口路径。真实互操作入口自行启动模拟器子进程，使用共享 Gateway Host 验证 snapshot/delta、值、质量、无重试、关闭和子进程退出。Mock/离线回归进入 ready；真实串口互操作不进入 ready，缺少虚拟端口时不得默认为通过。

## 当前验收状态

PR #306 当前为 Draft。维护者已生成正式 pnpm 12.23.0 锁文件、通过冻结安装与 Windows 原生绑定加载；独立专项两项超时、全量 344 通过/2 跳过，真实互操作退出 1。`allowBuilds:false` 保持不变，不批准源码编译。E-253/E-254 修复候选门禁前置，动态加载，固定阶段诊断，等待子进程 close 并清除等待定时器；保留原测试预算、只读和取消限制。协作 CLI 局部 7/7；维护者最终 Windows 串口专项 26/26、Gateway 347 通过/2 跳过及增量质量链通过，最终格式提交 `9f70dcc6`。E-253/E-255 自动化阻塞关闭；E-254 实际虚拟串口互操作、完整归档许可与安全评审及 Linux 原生加载仍待验收。详见 [验收](../VALIDATION.md)。

## 安全边界

本 ADR 只覆盖非生产、只读、固定本机实验。它不授权真实 PLC/DCS/RS-485 连接、现场设备发现、任意串口配置、通用写操作、设备控制、生产可信身份、可信上行或正式发布。离线测试、虚拟串口互操作及物理设备兼容性是不同验收层级，不能互相替代。
