# OPC UA 独立模拟实验候选

本目录仅供 A9 隔离协议实验使用。当前已实现确定性节点夹具及原生测试；尚未实现 OPC UA Server、网络监听、协议客户端、Dockerfile 或 Compose。不得将夹具输出作为真实协议读取或生产可信数据。

- 命名空间 URI 固定为 `urn:adui:scada:lab:opcua`，后续会话必须按 URI 解析实际命名空间索引。
- 四个固定字符串标识对应既有实验 Tag；`CurrentRead` 是夹具预期元数据，实际服务端权限必须通过真实 Read/Write 负向测试验证。
- 源时间由模拟器采样边界显式传入，不使用读取时刻补造缺失源时间；六步序列包含正常、不确定、坏质量和恢复。

在仓库根目录执行 `pnpm run test:opcua:fixture`，也可直接执行 `node --test apps/opcua-simulator/test/fixture.cases.mjs`。本测试不依赖第三方 SDK。

`package.json` 与根 Catalog 声明 `node-opcua-server`、`node-opcua-client` 的精确候选版本 2.189.0。本 Draft 尚未生成新的 pnpm 锁文件，必须先在固定工具链解析锁文件、审查新增依赖和许可证/漏洞，再进行冻结安装。不得手工填充锁文件、放宽供应链保护或将候选视为已安装。通过依赖门禁后再实现 Server 和真实协议探针。

设计见 [ADR-0076](../../docs/adr/0076-docker-protocol-simulator-lab.md) 与 [ADR-0077](../../docs/adr/0077-multiprotocol-gateway-adapter-architecture.md)。
