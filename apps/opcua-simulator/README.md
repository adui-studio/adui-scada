# OPC UA 独立模拟实验

本目录仅供 A9 隔离协议实验，不作为真实设备、生产可信身份或生产网关。

- `src/fixture.mjs`：固定命名空间 URI、四个字符串 NodeId 标识和六步采样夹具。
- `src/server.mjs`：NodeOPCUA 2.189.0 Server。默认仅监听 `127.0.0.1:14840`；只有 Docker 专用入口显式传入 `docker` 模式时才绑定容器接口并向固定服务名 `opcua-simulator:4840` 广告端点。传输模式不读取环境变量，避免宿主环境意外改变监听范围。四个变量均声明 CurrentRead，显式设置最小采样间隔且不提供 setter。
- `src/server-main.mjs`：Docker 长驻 Server 入口，显式使用容器网络模式，每秒推进一次确定性采样，接收 SIGINT/SIGTERM 后关闭。
- `test/server-process.mjs`：本机协议测试的独立子进程，显式使用回环模式，仅通过私有 IPC 接受固定采样推进/停止指令，不注册 OPC UA 写入或控制方法。
- `test/protocol.cases.mjs`：实际 TCP Client Read/Write 负向专项，并直接验证 Gateway 驱动的 Tag/质量/时间映射、只读属性和生命周期。

本机专项：`pnpm run test:opcua:protocol`。Docker 隔离专项：`pnpm run docker:opcua:lab`。两者都只连接项目自有模拟器，不访问 PLC/DCS。端口占用时本机测试失败，不自动终止其他进程；Docker 脚本只操作固定隔离项目。

本机和 Docker 实验端点由代码固定，不接受外部任意 URL/主机/端口。实验使用 SecurityPolicy None 和匿名用户；只用于回环或 Docker internal 网络联通，不能作为证书认证或生产安全结论。SDK 可能为缺失源时间补齐时间戳，不能将服务器生成时间冒充真实设备采样时刻。

设计见 [ADR-0076](../../docs/adr/0076-docker-protocol-simulator-lab.md) 与 [ADR-0077](../../docs/adr/0077-multiprotocol-gateway-adapter-architecture.md)。

## 2026-12-03 · Windows Docker OPC UA 实际验收

维护者 Windows 使用 Docker Engine 29.10.1 / Compose 5.8.1 实际构建并运行 Simulator 与 Gateway 两个隔离容器。Gateway 经固定服务名连接 Server，完成 18 次只读 Read、72 个 Tag 样本，液位 GOOD/UNCERTAIN/BAD 质量循环与源时间递增通过；未知节点保持 BAD/null。Server 健康检查通过，Docker profile 的固定服务名 SAN 启动检查通过，采集日志未见 W27 警告。Gateway/Server 正常退出，实验容器和 internal 网络回收，镜像保留、无持久化卷。

该结果只证明项目自有模拟器的非生产协议实验；SecurityPolicy None/匿名不构成生产证书认证，不连接真实 PLC/DCS。
