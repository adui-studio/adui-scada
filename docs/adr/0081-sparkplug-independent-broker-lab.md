# ADR-0081 · Sparkplug B 独立 Broker 互操作实验

- 状态：Proposed
- 日期：2026-12-07
- 阶段：A9-14b1 选型与准入设计
- 关联：[ADR-0077](0077-multiprotocol-gateway-adapter-architecture.md)、[ADR-0079](0079-mqtt-readonly-adapter-poc.md)、[工业协议路线](../GATEWAY_PROTOCOL_ROADMAP.md)、[原 MQTT 镜像风险评审](../MQTT_LAB_IMAGE_RISK_REVIEW.md)

## 背景与范围

FR-003/004/007/009/010、NFR-001/002/003/005/006 继续仅按非生产实验范围追踪。A9-14a 已在实际 MQTT.js 客户端与固定 TCP 对端验证五主题完整授权、出生、增量和 QoS 1 死亡确认，但该对端不是通用 Broker。需要真实独立 Broker 产生的转发、权限拒绝和 Will 证据，不能以 Gateway 自己构造死亡帧代替 Broker 的实际自动发布。既有 A9-06 MQTT JSON 遥测及三协议 Docker 实验保持原契约。

## 1. 选型与公开发行证据

优先评审 HiveMQ Community Edition 作为独立第二种 Broker 实现；仍将 Gateway 保持为外部 Broker 的只读客户端，不在产品中嵌入 Broker 或 Java。Mosquitto 2.1.4 已有旧实验来源及风险证据，保留旧范围，不沿用旧风险接受至新 Sparkplug 实验；[官方发布记录](https://mosquitto.org/blog/categories/releases/) 中 2.1.4 于 2026-11-17 发布，不将未发布分支视为安全替代。EMQX 5.9 起采用 [BSL 1.1](https://github.com/emqx/emqx/blob/master/LICENSE)，不选为默认开源集成候选；不自行实现 MQTT Broker。

固定候选依据 2026-12-07 查询的 GitHub 官方 Release API 与固定版本源码，不使用浮动版本。

| 组件                | 固定版本 | Git 提交                                 | 官方发行时间（UTC） |
| ------------------- | -------- | ---------------------------------------- | ------------------- |
| HiveMQ CE           | 2026.5   | fcc2244fa3ee9c96dc1c57bda2679328a47756e0 | 2026-05-27 19:54:39 |
| File RBAC Extension | 4.6.20   | 7d52639009d67abb65149aac3643872bbae69d88 | 2026-12-02 14:17:57 |

- [HiveMQ CE 固定发行](https://github.com/hivemq/hivemq-community-edition/releases/tag/2026.5)：hivemq-ce-2026.5.zip，99,875,335 字节；发行元数据 SHA-256：`fd005e535eca0baffb085e11b1512885d06ce00786f961701c76449816f7dec5`。
- [File RBAC 固定发行](https://github.com/hivemq/hivemq-file-rbac-extension/releases/tag/4.6.20)：hivemq-file-rbac-extension-4.6.20.zip，8,705,196 字节；发行元数据 SHA-256：`339f5a7372c3c127687be715fb4937fa6548e9f6f286b569795420e2e57738f7`。
- [CE 许可证](https://github.com/hivemq/hivemq-community-edition/blob/fcc2244fa3ee9c96dc1c57bda2679328a47756e0/LICENSE) 与 [扩展许可证](https://github.com/hivemq/hivemq-file-rbac-extension/blob/7d52639009d67abb65149aac3643872bbae69d88/LICENSE) 均为 Apache-2.0。GitHub 提交验证字段显示 CE 提交 verified=true，扩展提交 verified=false、reason=unsigned；不将发行元数据摘要或提交签名当作二进制签名或完整供应链证明。
- [CE 依赖目录](https://github.com/hivemq/hivemq-community-edition/blob/fcc2244fa3ee9c96dc1c57bda2679328a47756e0/gradle/libs.versions.toml) 的 Extension SDK 为 4.52.0，[扩展依赖目录](https://github.com/hivemq/hivemq-file-rbac-extension/blob/7d52639009d67abb65149aac3643872bbae69d88/gradle/libs.versions.toml) 为 4.4.0；这不是已证实兼容的组合。[CE 构建配置](https://github.com/hivemq/hivemq-community-edition/blob/fcc2244fa3ee9c96dc1c57bda2679328a47756e0/build.gradle.kts) 与 [扩展构建配置](https://github.com/hivemq/hivemq-file-rbac-extension/blob/7d52639009d67abb65149aac3643872bbae69d88/build.gradle.kts) 均声明 Java 11 编译器，构建工具链分别为 21/25；实际发行归档依赖的运行时版本、扩展加载及 ABI 必须实测，暂不指定未经审核的 JRE 镜像。

未下载或执行发行二进制，未取得 OCI 索引、linux/amd64 平台清单及本地 Image ID、基础 JRE 固定摘要、完整 SBOM、第三方许可或实际漏洞扫描；上述字段均待取证。不得从 GitHub release 的 zip 摘要推导镜像摘要。若实际归档摘要不符、扩展不兼容、安全证据缺失或存在未处置的重大风险，停止实际启动，不自动换版本或降低安全要求。现有 pnpm Catalog、锁文件和 MQTT.js 5.17.0 不改变。

## 2. 隔离拓扑与最小权限

拟在本机 Docker Desktop 的独立 internal 网络中创建独立 Broker、模拟 Edge Node、Gateway 与短命授权探针；不得复用旧实验网络、凭据或镜像风险准入，不暴露宿主端口，不接入真实现场网络。A9-14a 的 broker-local 固定端点 127.0.0.1:18884 保持不变；后续仅在受控实验新增固定 broker-docker profile、固定服务名 sparkplug-broker:1883，须复用静态 Registry 的字段白名单并独立测试，禁止任意 URL、TLS 参数、Topic、用户配置凭据及生产启用。本节是待实现设计，不存在该 profile 或 Compose 入口。

角色仅允许以下精确主题；前缀均为 spBv1.0/ADuiLab，禁止通配、共享订阅、跨组及系统主题权限。

| 角色                  | 允许操作       | 精确主题后缀                                                                        |
| --------------------- | -------------- | ----------------------------------------------------------------------------------- |
| lab-sparkplug-gateway | 只订阅         | NBIRTH/Node、DBIRTH/Node/Device、DDATA/Node/Device、NDEATH/Node、DDEATH/Node/Device |
| lab-sparkplug-edge    | 只发布         | NBIRTH/Node、DBIRTH/Node/Device、DDATA/Node/Device、NDEATH/Node、DDEATH/Node/Device |
| 一次性授权探针        | 仅专项最小权限 | 单独批准的固定负向/正向探针主题，不进入常驻会话                                     |

Gateway 请求五主题 QoS 1 并保留发布元数据，普通出生、数据及设备死亡消息仅接受 QoS 0、非 retained；节点死亡仅 QoS 1、非 retained。Edge 不订阅 NCMD、DCMD、STATE；Gateway 不发布任何消息（协议级 PUBACK、PINGREQ、DISCONNECT 不属于工业写入）。MQTT 5 clean start、session expiry 0、禁止自动重连和旧会话恢复。Broker 禁止匿名、默认允许、默认示例身份、明文凭据持久化、外部管理接口、WebSocket、桥接、持久化队列及外部转发；配置须明确限制并发、包长、队列、连接、内存和运行时间，具体配置项以固定版本实际 Schema/源码为准。

[固定扩展文档](https://github.com/hivemq/hivemq-file-rbac-extension/blob/7d52639009d67abb65149aac3643872bbae69d88/README.adoc) 描述按主题与 PUBLISH/SUBSCRIBE、QoS、retain、shared-subscription 约束的角色权限及 credentials.xml 热加载/归档行为；启动前移除默认 allow-all 扩展及示例凭据，缺失或损坏认证扩展必须使启动失败而非匿名回退。凭据一次性独立随机生成，禁止写入 Git、命令参数、日志或长期目录；凭据文件、归档及必要临时写入仅允许受控临时空间，非 root、只读根、无额外 capabilities、无 Docker Socket、无宿主可写挂载。Broker 权限行为需实际验证，不能只相信配置声明。旧 Mosquitto 文件 ACL 的 SUBACK 语义不得套用于 HiveMQ，实际逐主题原因码和交付结果均要核验。

## 3. 真实互操作验收设计

依据 [Sparkplug 规范](https://sparkplug.eclipse.org/specification/) 的节点死亡 Will 关联原则，Edge 独立注册 NDEATH Will：匹配 NBIRTH 的 bdSeq、QoS 1、retain=false、无序列号；正常出生/增量沿当前固定 Protobuf 子集，不宣称完整规范或第三方厂商认证。模拟 Edge 使用独立金样/发布路径，不调用接收门禁生成期望结果。Will 试验必须由 Broker 因 Edge TCP 异常关闭实际产生，不允许测试主动发布 NDEATH 冒充 Will。

| 编号   | 必须取得的独立证据                                                                                                                       |
| ------ | ---------------------------------------------------------------------------------------------------------------------------------------- |
| SP-B01 | 镜像及归档精确身份、扩展成功加载、匿名/错误密码/缺失扩展失败关闭                                                                         |
| SP-B02 | 五个授权订阅逐项 SUBACK=1，合法出生/增量交付，Gateway 输出独立完整快照与增量                                                             |
| SP-B03 | Gateway 对合法数据、NCMD、DCMD 的发布均拒绝；Edge 的越权主题、控制主题及订阅拒绝；同时观察实际越权零交付                                 |
| SP-B04 | 精确拒绝通配、共享订阅、跨组、retained 和不允许 QoS；区分 Broker 拒绝与应用门禁拒绝                                                      |
| SP-B05 | Edge 正常 DISCONNECT 不产生 Will；另一个独立会话异常断开触发 Broker 实际 NDEATH，核验 QoS、retain、bdSeq、唯一 BAD/null 及旧正常缓存清除 |
| SP-B06 | 过期 bdSeq 死亡不推进数据水位；匹配死亡终止会话；新会话须使用新驱动及完整出生，不复活旧实例                                              |
| SP-B07 | Broker 断线、超时及部分授权拒绝不交付旧正常值；资源确认关闭；无隐式重连                                                                  |
| SP-B08 | 同会话精确容器/网络/秘密台账、运行态隔离与实际回收；任何未确认关闭、残留或日志证据不完整均失败                                           |

SP-B03/04 的负向发布与订阅仅使用隔离实验探针，不提供公开任意地址命令。对于 QoS 0 无 PUBACK 的场景使用受控观察窗口和同会话正向交付对照；零交付证据不能只依据发布回调。SP-B05 应以独立进程退出/Socket 关闭与 Broker 转发消息的时序为证据，不能用手工调用 Gateway 门禁代替；已交付正常样本不可追溯撤回。平台 STALE、SSE、报警、历史趋势与可信事务仍分别验收。

## 4. 交付与停止条件

A9-14b1 仅选型、发行元数据与源码评审、权限和验收设计。本次不下载、安装、启动、扫描或生成真实凭据。A9-14b2 集中实现并验证独立固定 Edge Node 发布端、固定归档/镜像与扩展取证门禁、受控 Broker/网络装配及相关负向回归；A9-14b3 在取得明确启动授权、实际镜像安全证据及本机隔离前提后，一次集中运行 SP-B01～08。实际证据不足时保留候选，不将旧镜像风险接受迁移到新候选，不重复旧 A9-06 已通过专项。若候选不兼容，另评审固定版本，不自动回退至旧风险镜像。

当前保持 startupAdmitted=false、brokerStarted=false、artifactBytesVerified=false、imageSecurityVerified=false、interopVerified=false。无生产监听、真实设备、工业写入、数据库变更、共享 Schema 或 Vue/React 接口变化；A9-07 继续独立推进。

## 5. A9-14b1 验收关闭与 A9-14b2 首批候选（2026-12-07）

PR #280 已通过维护者 Windows Vite+、111 份 Markdown 及差异检查，经明确授权合入 main 897e553a；文件树与验收提交 80e06341 完全一致。本 ADR 保持 Proposed。

新增固定本机 MQTT 5 Edge 发布端，使用独立固定 Protobuf 金样的 NBIRTH/DBIRTH/DDATA、匹配 NDEATH Will 及两次可信观察屏障；各操作限 3000ms，取消或异常停止发布，正常/Will 模式分别请求 SDK 非强制/强制关闭，必须确认 SDK 及实际 Socket 结束。固定 bdSeq=7 只用于独立清洁实验，未证明跨会话防重放。归档审核仅对固定角色、长度及 SHA-256 的 Buffer 校验，双包符合也不授予启动权限。真实 SDK/Broker、镜像及扩展安全、ACL/Will、Docker 装配未验收，无公开运行入口。

协作 Node.js 22.16.0 局部 14/14（Edge 10、归档 4），零失败/取消/跳过；五份源码语法检查及 Git Blob 一致性核对通过。固定发行 ZIP 尚未下载，未实际执行 SDK 或 Broker。SP-B01～08 均未关闭；下一批集中完成真实归档读取、镜像/扩展安全取证、受控网络及权限装配。

## 2026-12-07 · A9-14b2 首批验收与本地取证、RBAC 候选

PR #281 经维护者 Windows 验收通过：Edge 10/10、归档 4/4、Vite+ 零警告及零错误，111 份 Markdown 通过；Squash 合入 main 06ded5a3a05866d485a42c90be85f307997b5089，验收与合并文件树一致。仅关闭首批发布生命周期及负向归档门禁。

新增固定普通目录 `.artifacts/sparkplug-broker` 的本地取证入口，拒绝目录链接、联接、非普通归档、硬链接与长度漂移，核对读取前后文件身份、关闭描述符后复用固定 SHA-256 门禁。成功仅证明此次读取字节与固定发行元数据匹配，不是完整的并发文件系统隔离，也不证明后续使用的内容相同；后续装配必须重新绑定不可变内容。

固定 File RBAC 4.6.20 源码依据：[Hashing.java](https://github.com/hivemq/hivemq-file-rbac-extension/blob/7d52639009d67abb65149aac3643872bbae69d88/src/main/java/com/hivemq/extensions/rbac/file/utils/Hashing.java)、[FileAuthAuthenticator.java](https://github.com/hivemq/hivemq-file-rbac-extension/blob/7d52639009d67abb65149aac3643872bbae69d88/src/main/java/com/hivemq/extensions/rbac/file/FileAuthAuthenticator.java)、[Permission.java](https://github.com/hivemq/hivemq-file-rbac-extension/blob/7d52639009d67abb65149aac3643872bbae69d88/src/main/java/com/hivemq/extensions/rbac/file/configuration/entities/Permission.java)。内存候选固定两个独立身份及十条精确权限，Gateway 仅订阅五主题，Edge 仅向五主题发布，NDEATH 为 QoS 1，其余为 QoS 0，禁止 retained 发布及共享订阅。HASHED 模式且认证失败不委派。32 字节独立随机盐、210000 次 PBKDF2-HMAC-SHA512、64 字节摘要为候选配置，尚需真实 Java 兼容性及性能验证。不输出或持久化凭据。

协作 Node 22.16.0 新增测试 10/10，四份 MJS 语法检查通过；真实归档下载、Java 扩展加载、固定镜像/JRE/SBOM 与网络运行未完成。startupAdmitted=false、brokerStarted=false；SP-B01～08 不关闭，不沿用旧 Mosquitto 风险接受。
