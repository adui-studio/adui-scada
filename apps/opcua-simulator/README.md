# OPC UA 独立模拟实验候选

仅供 A9 隔离协议实验，不作为真实设备、生产可信身份或生产网关。

- `src/fixture.mjs`：固定命名空间 URI、四个字符串 NodeId 标识和六步采样夹具。
- `src/server.mjs`：基于已锁定的 NodeOPCUA 2.189.0 Server，绑定 `127.0.0.1:14840`，只提供实验节点的 getter，AccessLevel/UserAccessLevel 均声明 CurrentRead。
- `test/server-process.mjs`：独立模拟器子进程，仅通过私有 IPC 接受固定采样推进/停止指令，不注册 OPC UA 写入或控制方法。
- `test/protocol.cases.mjs`：使用实际 Client 通过 TCP 解析 Namespace URI、读取四节点和八个访问权限属性，发送四个 Write 负向请求并检查明确权限拒绝及读数不变、读取未知节点、验证质量循环及子进程退出。

在仓库根目录执行 `pnpm run test:opcua:fixture`（纯数据回归）或 `pnpm run test:opcua:protocol`（真实本机协议专项）。后者首次启动可能生成临时实验 PKI，客户端和模拟器使用分离临时用户目录，结束时清理；端口占用时不连接其他服务、不自动杀死其他进程。测试有操作和进程截止时间。禁止在生产网络使用此入口。

回环 PoC 显式使用 SecurityPolicy None/MessageSecurityMode None 与匿名用户，只允许本机实验，不是证书认证验收。缺失的源时间可能被 SDK 内部更新逻辑补齐，实际线上的时间戳语义仍须验证；不得把它冒充真实设备采样时刻。四个自定义节点权限测试不等于标准地址空间的全面授权审计。

Server/Client 2.189.0 已由维护者使用 pnpm 12.23.0 锁定和安装，供应链策略及生产依赖漏洞扫描通过；真实协议专项尚待 Windows 运行。Docker internal 网络、独立 Gateway 适配器、证书安全与生产准入尚未完成。

设计见 [ADR-0076](../../docs/adr/0076-docker-protocol-simulator-lab.md) 与 [ADR-0077](../../docs/adr/0077-multiprotocol-gateway-adapter-architecture.md)。
