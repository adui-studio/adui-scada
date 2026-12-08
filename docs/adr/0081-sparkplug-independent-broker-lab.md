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

## 2026-12-07 · A9-14b2 实际来源验收与独立 Broker 镜像审核候选

维护者 Windows 在 PR #282 完成来源 6/6、RBAC 4/4，零失败、取消、跳过；共享配置 11 个 TSConfig 消费端、中文 631 文件、Vite+ 782 个格式文件/596 个受检文件零警告、Lint 与类型错误、111 份 Markdown 及 Git 差异检查通过。两份实际官方 ZIP 合计 108580531 字节，真实入口返回 SPARKPLUG_BROKER_SOURCE_VERIFIED，两个长度与 ADR-0081 固定 SHA-256 完全一致，artifactBytesVerified=true，imageSecurityVerified、extensionCompatibilityVerified、startupAdmitted、brokerStarted 均 false。四文件格式提交 e9450ae74b199be33af3042a2c949a16347357cf 经审核仅排版，明确授权后 PR #282 Squash 合入 main 87f85b627f1acdd0fc7a622dc8fe989025e82d9c，验收与合并文件树 1d26ce6ec2d13c110be45939f7f9fe2aaaf2a27f 一致。实际来源完整性专项关闭，后续复用原 ZIP。

本批继续实现只读 ZIP 布局与基础 JRE 取证。复用同次真实归档读取、长度及 SHA-256 校验后的缓冲区，不再次按路径读取内容；新增仅适用于固定 Gradle 发行的有界中央目录与本地头审核，拒绝多卷、ZIP64、归档注释、加密、路径穿越、链接类型、大小写重复、文件/目录冲突、越界、重叠记录及异常膨胀声明。记录 Broker/RBAC 条目数、目录投影 SHA-256、JAR 路径、SBOM 路径及扩展根；核对固定关键文件，默认 allow-all 扩展及示例凭据必须排除。该审核只比较目录与本地头，未解压或校验全部载荷 CRC，不是通用安全解包器，也不证明 SBOM 完整或后续使用字节不变。实际固定 ZIP 内部形状尚待本机核验。

固定上游 [gradle/oci.versions.toml](https://github.com/hivemq/hivemq-community-edition/blob/fcc2244fa3ee9c96dc1c57bda2679328a47756e0/gradle/oci.versions.toml) 声明 docker.io/library/eclipse-temurin:21-jre-noble@sha256:d093fd300f28471656f523ae8ea59860c29d437a82f5cfba02a102d1b316f6b4。仅用作官方构建基线，不代表最新或安全选择。复用现有 Windows 本机 Docker Desktop 连接门禁；按原始索引 SHA-256、唯一 Linux AMD64 描述符、平台清单原字节长度与 SHA-256 核对，输出平台及 config 摘要和层数；随后 Docker Scout 对该平台固定摘要扫描，不过滤严重性或未修复漏洞，发现漏洞退出 2，扫描失败退出 1，零发现仍不授予启动。只查询/扫描注册表，不拉取到本机引擎、不创建镜像或容器；扫描器自身可能下载层到缓存。

根据固定上游 [config.xsd](https://github.com/hivemq/hivemq-community-edition/blob/fcc2244fa3ee9c96dc1c57bda2679328a47756e0/src/main/resources/config.xsd) 新增未接线的 sparkplug-broker-config.xml：仅一个 1883/TCP 实验监听，禁止 retained、通配、共享订阅及 Topic Alias，session expiry 上限 0、内存持久化、8 连接、16 队列、4096 字节报文、接收最大值 4、QoS 上限 1，禁用匿名用量统计。具体数值为非生产候选，尚待实际 Schema/解析与协议验收；0.0.0.0 仅允许未来已核验 internal 网络中使用，绝不发布宿主端口。固定上游 run.sh 默认启用无认证 JMX，OCI 构建还声明 HIVEMQ_ALLOW_ALL_CLIENTS=true、WebSocket 8000 和数据/日志 VOLUME；不得直接采用默认启动或镜像配置，后续明确禁用 JMX、排除 allow-all 与示例凭据、验证临时写入和实际运行边界。当前没有 Dockerfile 或 Compose 启动入口。

协作 Linux Node 22.16.0 实际执行原来源 6 项及新增布局/JRE/配置 9 项，共 15/15、0 失败/取消/跳过；新增测试和原测试使用真实 Node 断言。另由独立 Python zipfile 生成 DEFLATE/数据描述符金样，实际目录审核得到 600 字节原长、11 字节压缩长。源文件语法检查通过，候选 Blob 与本地实测相同（layout 44ed67c6258f7120c8fad45f0bac5e578ef67bcd、jre 864bde1c96c8356c056bbc5990d7a21c2bf69aaa、review 23b00c73ec6087778b3eb23443878e3f1d536526、source 7cc6da8e75ade786caa8c20ac4c1141e1596c6f4、config 0022cf5cb317cf5d1b8eeb3d2433715c0487f930、test 2910b493e29488ef375482e009b604115309c9e5）。原来源测试及纯摘要门禁 Blob 仍一致。实际归档仍在维护者主机；协作环境无 Docker、固定 pnpm/Vite+，DNS 不可访问 GitHub 下载域名；未实测官方 ZIP 目录、实际 XSD 验证、注册表清单、漏洞扫描、Java、扩展或容器。所有安全准入仍 false，SP-B01～08 未关闭，A9-07 独立推进。

## 2026-12-07 · A9-14b2 归档与 JRE 实测、非生产漏洞治理边界

维护者 Windows 在 PR #283 实际完成来源 6/6、审核 9/9，共 15/15，零失败、取消、跳过；共享配置 11 个消费端、中文文案 635 个文件、Vite+ 786 个格式文件及 600 个受检文件零警告/Lint/类型错误、111 份 Markdown、Git 差异检查通过。格式提交 80e7b8913cfef2ce1bf3531f824cb627ca72d0c0 已推送，四份 MJS 排版变化经审核未发现业务逻辑或断言变化。真实 SPARKPLUG_ARCHIVE_LAYOUT_REVIEWED：Broker 49 项、目录 SHA-256 8737958f3dca2f2dd7d1a8c0a2e6473d0b68616a6ae46d3544e426ecf30ac034；RBAC 7 项、目录 SHA-256 f14874ad7705c4e47e0ec209ed1da2a8ec88062e092f8ccded0279278f0aa832；固定归档长度及 SHA-256 再次匹配，实际 JAR、SBOM 路径及扩展根 hivemq-file-rbac-extension/ 已核对。原 ZIP 含默认 allow-all 与示例凭据，后续装配必须排除；archiveContentsExtracted=false。真实 SPARKPLUG_JRE_PLATFORM_VERIFIED：固定索引 d093fd300f28471656f523ae8ea59860c29d437a82f5cfba02a102d1b316f6b4，Linux AMD64 清单 540a2213eec76caba2ed5ec727034267a0537c98e94d0d469003f5db909fee72，配置 c0354c31371187cc74d3db319eb0d02e4fe5e748a5a680baab9897e1b9e47762，5 层。Docker Scout 实际报告 197 包、40 受影响组件、260 项发现（0 CRITICAL、4 HIGH、213 MEDIUM、43 LOW），JRE_SCAN_FINDINGS、退出码 2。仅关闭布局和平台身份取证及扫描执行证据；漏洞未修复、未通过镜像安全或运行准入。

维护者明确要求“不覆盖生产部署的漏洞，不用修复”。仅限明确不进入生产部署、发布制品、正式构建/依赖链且不危及开发主机、正式凭据及其他环境的第三方实验组件，保留风险登记并暂缓专项修复，不追求漏洞清零、不对同一固定历史报告重复扫描，不阻塞独立功能研发。当前固定 JRE 风险不宣称已修复、不可利用或已批准真实运行；保留 JRE_SCAN_FINDINGS 及原退出码 2。实际组合镜像、SBOM/许可、独立隔离和单次启动授权另行验证，生产安全及工业只读门禁不变。

仓库核对：当前 Server/Web/Demo Dockerfile、基础及业务 Compose 无 HiveMQ/Temurin 直接装配引用；但根 .dockerignore 未排除 .artifacts/，Server/Web 构建阶段存在 COPY . .。后续必须补齐实验归档构建上下文排除并复核发布/CI 输入；不能仅凭 Git 忽略宣布生产隔离通过。此为生产相关边界待办，不属于实验漏洞暂缓修复。

[独立风险登记](../SPARKPLUG_LAB_IMAGE_RISK_REVIEW.md) 保留完整报告编号及固定身份。本 ADR 保持 Proposed，未创建或启动 Broker，SP-B01～08 未关闭。

## 2026-12-07 · A9-14b2 独立候选镜像装配与构建上下文隔离

PR #283 已经维护者 Windows 787 个格式文件、600 个受检文件零警告、112 份 Markdown 实测验收并明确授权 Squash 合入 main 0ca48998，与远端验收提交 d96ea544 文件树一致。保持非生产风险修复延期、原始 JRE_SCAN_FINDINGS 和退出码 2，不扩大至生产或自动启动。

根 .dockerignore 新增 .artifacts 和 **/.artifacts，不存在 Dockerfile 专用忽略覆盖；实际正式镜像与 CI 尚未重建取证。固定候选构建复用同次实际官方 ZIP 摘要、49/7 目录投影及固定自有 Broker 配置摘要；仅解码选定 13 个上游文件、核对长度、CRC 与压缩消耗，另加入两份自有固定配置。保留 JAR、实际 XSD、日志配置、SBOM 和许可证材料，不包含 allow-all、run.sh、示例凭据或真实凭据。不使用通用解包器，不执行 JAR。固定 JRE 为已取证 Linux AMD64 平台清单，先核对基础本地 Image ID 与 5 层，使用显式本机默认 builder 和独立临时目录构建，无 RUN/ADD/VOLUME/EXPOSE，非 root、无默认运行入口，ENTRYPOINT 为 /bin/false。仅本地加载，不推送、不覆盖固定标签；按 Buildx 配置摘要核对本地候选 ID、基础层前缀及候选配置，成功或失败均清理临时目录。保留本地候选镜像与缓存；该证据并非签名构建证明、实际运行态隔离或生产安全通过。

协作 Node 22.16.0 新增 8/8 原生测试及真实临时文件操作通过，Docker 为替身，未运行实际官方 ZIP 载荷装配、Java、Docker 或全仓 Vite+。实际 XSD 验证、SBOM/许可内容审阅、组合镜像内容和固定 Image ID 风险范围、运行挂载及明确单次隔离启动授权仍待取证。ADR 保持 Proposed，SP-B01～08 未关闭。

Windows 集中增量：`pnpm run test:sparkplug:broker:build && pnpm run config:check && pnpm run messages:check && vp check --fix && vp check && pnpm run docs:check && git diff --check`。预计 8/8，真实构建不得进入 ready。通过后复用已有两份 ZIP，在本机 Docker Desktop Linux 引擎下显式执行 `pnpm run sparkplug:broker:build --confirm-build-sparkplug-lab`，保留完整 JSON 与退出码；不重新下载 ZIP，不重复已登记非生产 JRE 扫描。成功预期 SPARKPLUG_BROKER_CANDIDATE_BUILT、contextReclaimed=true、imageSecurityVerified=false、extensionCompatibilityVerified=false、startupAdmitted=false、brokerStarted=false。

## 2026-12-08 · Docker 镜像存储身份兼容补充

固定基础镜像的 OCI 平台 manifest 摘要与其 config digest 是不同身份。Docker Engine 传统镜像存储的 inspect `Id` 使用配置摘要；containerd 镜像存储的 inspect 返回目标 descriptor digest 作为 `Id`，并提供 `Descriptor`。因此不能将 `Id` 一概与固定 config digest 比较。

候选构建入口现识别两种形状：传统存储必须是固定 config digest 且无 Descriptor；containerd 存储必须是固定平台 manifest digest，并具有摘要、媒体类型与长度均有效且匹配的 Descriptor。Buildx metadata 同次提供 `containerimage.config.digest`、`containerimage.digest` 与 `containerimage.descriptor`；候选本地查询 ID 按已确认的基础存储模式选择，并与本地 inspect 的配置/目标身份绑定。两种路径均继续校验 Linux AMD64、五个基础 DiffID、候选追加层及禁止启动配置。

该修复只解决本地镜像存储身份兼容，不证明候选镜像安全、XSD/扩展兼容、运行隔离或 Broker 准入。Windows 实际构建仍待最新 HEAD 复验，ADR 保持 Proposed，SP-B01～08 未关闭。

## 2026-12-08 · Buildx 导出身份字段的条件必需性

前节三字段说明并非两种存储后端的统一必填约束。固定 [Buildx 响应处理](https://github.com/docker/buildx/blob/c50d72e5c7474323ce579173263956fafa6921de/build/build.go) 在 prefer-image-digest 模式有意删除配置摘要；[BuildKit writer](https://github.com/moby/buildkit/blob/697c758a3f8fa670fa4c6e12902ac3d8af08fafe/exporter/containerimage/writer.go) 的 OCI index 分支也不附加单一配置摘要。因此传统存储仍以配置摘要作为本地 ID 并要求其存在；containerd 以同次目标摘要作为本地 ID，配置摘要字段可以真正缺省，报告为 null，不拿索引、清单摘要或注解冒充配置摘要。两者均要求目标摘要和合法描述符，containerd 本地 Descriptor 摘要、媒体类型与长度必须精确匹配；显式非法摘要、注解和冲突拒绝。保留 Linux AMD64、基础 DiffID、候选独立追加层和禁止启动配置审核，不关闭 provenance，不改变原构建或启动边界。

Windows 原 17 项通过但实际 metadata 审核失败，未获得实际字段原文；修复后协作 22 项通过，正式工具链与真实身份取证仍待复验。ADR 仍 Proposed，SP-B01～08 不关闭。

## 2026-12-08 · 真实候选身份取证

维护者实际成功候选报告：TARGET_DESCRIPTOR、imageId=imageTargetDigest=sha256:43e47ec92787b437e9695763ef86e901bf8ff50816a5c7e541206ceb49d6fa7f、imageConfigDigest=null、baseLayers=5、addedLayers=2、inventory 15 项、contextReclaimed=true、archiveContentsExtracted=true，退出码 0。E-235/E-236 构建阻塞解除；E-237 仅测试类型警告待正式复验。构建报告的载荷投影详见 [验收](../VALIDATION.md)，尚未独立回读镜像文件内容，不证明 XSD、许可或扩展兼容；下一阶段固定该实际候选身份再取证，不重复构建、不关闭 provenance 或生产安全边界。ADR 保持 Proposed，SP-B01～08 未关闭，四项安全/兼容/启动标志仍 false。

## 2026-12-08 · 已验收候选的独立内容取证

维护者 Windows 在 f6971257c89991550a297826285af0eb3d976ddc 实测专项 22/22（322.6828ms），零失败、取消、跳过；共享配置 11 个 TSConfig 消费端、中文文案 639 个文件、Vite+ 791 个格式文件/604 个受检文件两轮零警告/Lint/类型错误、112 份 Markdown 及 Git 差异检查通过。结合 ae1d8507 实际候选构建退出码 0，E-235/E-236/E-237 对应构建与质量阻塞关闭。维护者明确授权，PR #284 Squash 合入 main c0b5d90362c1c122b79b090132545968e1ef4405，合并树 1572330bc04a8b58bc948d141844c5265001d7b5 与验收树完全一致。

下一批仅对已验收 TARGET_DESCRIPTOR sha256:43e47ec92787b437e9695763ef86e901bf8ff50816a5c7e541206ceb49d6fa7f 做独立只读文件取证，固定十五项构建报告 inventory（116284248 字节），不重建、不重新下载、不拉取或扫描镜像、不启动或创建容器、不推送。沿用 Windows 本机 Docker Desktop Linux 命名管道预检，读取固定基础与候选 inspect，再以完整候选 ID 执行 image save --output 至系统临时目录。不传 --platform，以保留原始目标索引；依据 Moby 固定 [containerd 导出实现](https://github.com/moby/moby/blob/923ba4711318c3acb08e43711860b213e441faff/daemon/containerd/image_exporter.go)，指定单平台会改选平台清单，省略平台保持目标描述符。无名称或路径 CLI 覆盖。核验 OCI 目标索引/清单及选中 Linux AMD64 配置和七层的内容 SHA-256、描述符长度、解码后 DiffID、本地配置与基础层前缀；取得实际平台 manifest/config 摘要，不把缺省 Buildx 配置摘要改写成目标摘要。

仅内存读取受限 TAR，不在宿主提取归档路径。单归档/解码层最多 512 MiB，总解码最多 1 GiB，每 TAR 最多十万条目，JSON 与 PAX 记录最多 2 MiB；兼容未压缩、gzip、zstd、USTAR 前缀、有限 PAX 与 GNU 长名称/链接记录，未知扩展语义失败关闭。基础层拒绝 Broker 目录、相关白化路径与特殊祖先；追加层仅允许十五个固定普通文件及其祖先目录，拒绝额外路径、重复文件、链接、特殊属性、特殊模式、非预期 UID/GID 及长度/摘要漂移。临时文件描述符及归档在正常和异常路径处理，固定中文诊断不回显第三方原文。实际成功才输出 SPARKPLUG_BROKER_IMAGE_CONTENT_VERIFIED、verifiedFileCount=15、verifiedPayloadBytes=116284248、imageContentVerified=true、archiveReclaimed=true、containersCreated=false。

真实 Windows 导出、完整仓库质量检查尚待执行。核验覆盖固定候选所选平台的文件内容，不验证 provenance 签名或其他索引成员，不证明 XSD 语义、许可合规、扩展 ABI、运行隔离或工业安全；configSchemaVerified=false、licenseReviewComplete=false、imageSecurityVerified=false、extensionCompatibilityVerified=false、startupAdmitted=false、brokerStarted=false。ADR 保持 Proposed，SP-B01～08 仍未关闭。

## 2026-12-08 · A9-14b2 镜像内容验收关闭与固定元数据审核候选

维护者 Windows 在 e32c27b3 快进工作区完成中文文案 642 文件、Vite+ 794 个格式文件/607 个受检文件零警告、Lint 与类型错误、112 份 Markdown 及 Git 差异检查；随后格式提交 9b923a1c65566c32056c85b84c0a0cf0e2c5031a 已推送。三份 MJS 排版差异经审查未发现业务逻辑或断言变化；结合此前 15/15 与真实镜像内容取证退出码 0（5+2 层、15 文件、116284248 字节、归档已回收、未创建容器），E-238 中文门禁及候选镜像内容取证专项关闭。经维护者明确授权 PR #285 Squash 合入 main 0512cc321f0cf935a736b19923766e881c6a58f0，Git Tree 1901007bf5affdc8e80aa400b02f236f0f0b035e 与验收提交完全一致。不冒称最终格式提交再次运行实际 Docker。

新增固定元数据审核候选：读取原本机两个固定官方 ZIP，复用已审核同次字节、目录与 CRC 读取逻辑，仅读取 11 项上游小型材料及 2 项自有配置（13 项合计预计 320450 字节）；逐项与已验收候选镜像库存长度和 SHA-256 匹配，不重新解码两个大型 JAR，不重新导出镜像，不改变固定候选 ID。复用系统 Windows PowerShell 的 .NET XML SchemaSet/XmlReader，仅通过标准输入传递 Base64 材料，固定编码命令、无 shell、无 profile、15 秒超时、输出有界；禁止 DTD、外部 XML 解析、include/import/redefine，先实际编译 XSD 并验证固定 Broker XML，再检查错误根节点负向对照。仅验证 Broker config.xsd，不验证 RBAC 扩展配置 schema、实际扩展 ABI 或运行行为。分别解析 CycloneDX JSON 和 XML 根及顶层组件，统计有/无非空许可声明的数量，不假定两种文件计数相同、不认定声明合法或完整，也不证明全部依赖、JRE 或扩展许可合规。实际成功才报告 SPARKPLUG_BROKER_METADATA_REVIEWED、configSchemaVerified=true、licenseInventoryCollected=true；licenseReviewComplete、imageSecurityVerified、extensionCompatibilityVerified、startupAdmitted、brokerStarted、containersCreated 均 false。

继续禁止启动或创建 Broker 容器，禁止真实设备、宿主端口、生产凭据和生产发布，不升级依赖、不安装 Java、不重扫已登记 JRE 风险。许可声明数量仅为后续人工审查输入；扩展和 JRE 实际第三方许可材料、组合镜像安全与运行隔离证据仍待取得。运行隔离下一步须绑定固定 Image ID，验证 internal 网络、非 root、只读根、无宿主可写挂载或 Docker Socket、capabilities 全部移除、no-new-privileges、独立秘密租约、资源限额及同会话回收。此处仅定义门禁，不提供运行入口，不宣称实际隔离通过。SP-B01～08 与生产安全准入不关闭。

## 2026-12-08 · A9-14b2 固定 XSD 实测关闭与组件级许可证据候选

维护者 Windows 在 PR #286 初始候选完成专项 8 通过、0 失败、1 个非 Windows 平台拒绝专项跳过（1233.3084ms），实际 .NET XML 正负对照与 DTD 拒绝通过；共享配置 11 个 TSConfig 消费端、中文文案 644 文件、Vite+ 796 格式/609 受检零警告、Lint 与类型错误、112 份 Markdown 和 Git 差异检查通过。最终格式提交 b3c3f3add209ce13857944352c761d237dd2bf2e 两份 MJS 排版差异经审核未发现业务逻辑或断言变化。真实固定元数据审核 SPARKPLUG_BROKER_METADATA_REVIEWED、退出 0，13 文件、320450 字节、CycloneDX 1.6 JSON/XML 均 58 个顶层组件、57 项声明存在、1 项缺少声明；configSchemaVerified=true、licenseInventoryCollected=true，其余安全、合规、兼容、启动和容器创建标志 false。维护者明确授权后 Squash 合入 main 847d7d399c5f35bd06fa4d38488bb8f583c1fbce，合并树 4f676d076b7f26b27dfdfdef0bd909dc2d2bfee7 与验收树完全一致。仅关闭固定 Broker XSD 与元数据统计专项。

新增独立组件级许可证据审核入口，复用本机固定官方双 ZIP 及已验收镜像 sha256:43e47ec92787b437e9695763ef86e901bf8ff50816a5c7e541206ceb49d6fa7f 的实际库存：仅提取 JSON/XML 两份 SBOM、四份 Broker 第三方许可材料和 RBAC LICENSE 共 7 项（固定预计 288444 字节），先逐项核对长度与 SHA-256，再读取两份 SBOM。Windows 固定系统 PowerShell 只读 XML 解析，Base64 标准输入、无 shell、无 profile、禁止 DTD/外部解析，15 秒及 2 MiB 输出上限。依据 [CycloneDX 1.6 JSON Schema](https://github.com/CycloneDX/specification/blob/1.6/schema/bom-1.6.schema.json) 与 [XSD](https://github.com/CycloneDX/specification/blob/1.6/schema/bom-1.6.xsd) 的 licenseChoice，独立投影顶层组件的 type/group/name/version/purl/bom-ref，保留原许可 ID、名称、表达式及 acknowledgement；不解析表达式语义，不下载许可 URL。拒绝重复身份或 BOM 引用、非法/控制字符、混合许可表达式、额外或篡改材料及越界数量；组件和许可排序使用显式比较器，不改变原值。同一身份以完整投影逐项比较，区分缺失组件与空许可声明，输出 missingJson、missingXml、mismatches、components；即使计数相等也不伪造身份或声明一致性。真实固定入口必须仍为 JSON/XML 各 58 项、各 1 项缺失，否则拒绝。

该报告仅比较限定的组件和声明字段，不证明完整 CycloneDX Schema、全部依赖覆盖、许可证合法性、许可文本内容合规、许可义务满足、RBAC/JRE 传递组件或运行安全。五份许可文本仅核对固定摘要，未完成逐项人工审阅；不根据 PURL/名称猜测缺失许可证、不自动写入风险接受。licenseReviewComplete、imageSecurityVerified、extensionCompatibilityVerified、startupAdmitted、brokerStarted、containersCreated 均 false。保留既有 XSD 通过证据，不重复构建、镜像导出、XSD 核验或历史 JRE 漏洞扫描。运行隔离及扩展兼容仍待独立完成，不创建或启动容器，不开放生产网络、真实设备或写入；SP-B01～08 不关闭。

## 2026-12-08 · A9-14b2 组件许可证据实测与上游补证

维护者 Windows 在 PR #287 初始候选执行专项 9 项，8 通过、0 失败/取消、1 个非 Windows 平台拒绝专项跳过（751.7559ms），真实 Windows 原生 XML 投影、多许可、缺失项与 DTD 拒绝通过。共享配置 11 个 TSConfig 消费端、中文 646 个自有文件、Vite+ 格式化后 798 个格式文件/611 个受检文件零警告、Lint 与类型错误、112 份 Markdown 和 Git 差异检查通过。真实固定许可证据审核返回 SPARKPLUG_BROKER_LICENSE_EVIDENCE_COLLECTED，退出码 0。候选 ID sha256:43e47ec92787b437e9695763ef86e901bf8ff50816a5c7e541206ceb49d6fa7f，7 项材料 288444 字节，JSON/XML 顶层组件各 58 项，完整身份及许可声明投影逐项匹配，差异 0；各 1 项缺失许可声明，身份完全相同。原始 JSON 单行（不含换行，UTF-8 26754 字节）SHA-256 96ce8b940db15b4cf73ba7eff9d8e991db635e204b915b655b59a13a6a4b3963；来源为维护者提供的实际 Windows 控制台记录，不冒称协作环境重新执行。完整组件数组按原字段与数组顺序、UTF-8 紧凑 JSON 序列化 SHA-256 为 629cfb643fb067ed0c19c5f8f592a1af38bc12cc61f57662bcd82ae9dd27e106。

唯一缺失项为 javax.annotation:javax.annotation-api:1.3.2，PURL 与 BOM Ref 均为 `pkg:maven/javax.annotation/javax.annotation-api@1.3.2?type=jar`，type=library；原 JSON/XML 声明为空数组，禁止修改固定 SBOM 或补写成上游实际声明。2026-12-08 通过 GitHub 仓库固定标签 `1.3.2` 读取[发行 POM](https://github.com/javaee/javax.annotation/blob/1.3.2/pom.xml)（Git Blob `0c982b4446ef067de04111a88db82c5665f0d9c0`，14478 字节）、[LICENSE](https://github.com/javaee/javax.annotation/blob/1.3.2/LICENSE)（Git Blob `b1c74f95ede8b5e0701e88137e3aecd726b6031f`）和[Generated.java 版权头](https://github.com/javaee/javax.annotation/blob/1.3.2/src/main/java/javax/annotation/Generated.java)（Git Blob `f14d31038e564e986129146b96d65fcd00668edf`）。POM 精确声明版本 1.3.2，许可名为 CDDL + GPLv2 with classpath exception；LICENSE 包含 CDDL 1.1、GPLv2 及 Classpath Exception；该源文件版权头明确 CDDL 或 GPLv2 的选择及该文件适用的 Classpath Exception。Apache Maven [3.9.13 依赖记录](https://maven.apache.org/ref/3.9.13/maven-embedder/dependencies.html) 对精确坐标的许可名称一致。可将 `CDDL-1.1 OR GPL-2.0-only WITH Classpath-exception-2.0` 作为源材料支持的待审查表达式，而非原 SBOM 字段、整个 JAR 全部文件的自动许可证结论或项目选择；适用范围、其他文件版权头及义务须进一步核实。Maven Central 精确 POM 直读未成功，未下载或比对单独发行 JAR，更未核验候选 fat JAR 内该组件的所有原始版权材料。上游许可身份补证完成，实际制品许可义务与再分发准入未完成。

当前处置边界：非生产独立本机实验，仅保留原固定候选与来源材料；不推送镜像、不发布发行制品、不将第三方 JAR/ZIP/许可补证副本加入产品依赖或根构建上下文。后续再分发前分别核对真实 Broker 五份许可材料、扩展传递依赖及固定 JRE 的许可/NOTICE、适用许可选择、源码提供及声明保留义务。现有 GitHub 上游 LICENSE 不能替代实际镜像内许可文本；此前材料仅摘要核验。真实报告 licenseInventoryCollected=true，但 licenseReviewComplete、imageSecurityVerified、extensionCompatibilityVerified、startupAdmitted、brokerStarted、containersCreated 均 false；本轮不改变任何门禁。该技术评审不是法律合规意见。

下一批隔离候选集中推进：复用 `scripts/sparkplug-broker-build-identity.mjs` 的固定基础/候选身份门禁、`scripts/docker-opcua-lab.mjs` 的本机 Docker Runner 和既有 MQTT 停止态资源台账设计，不再独立重复内容取证。先实现纯编排模型及负向回归：唯一随机会话资源标签、固定镜像 ID、默认 `/bin/false` 禁止启动、独立 internal bridge 网络、无宿主发布端口、非 root 10000:10000、只读根、cap_drop ALL、no-new-privileges、禁 privileged/设备/host namespace/Docker Socket/宿主可写挂载、有限 CPU/内存/PID、禁止自动重启、秘密与可写目录受控临时空间。未来实际停止态创建与运行态检查分离；创建之前需明确授权与环境安全复核，检查容器、网络、挂载及资源标签的实际 Docker inspect 结果、异常回收与无残留，不能仅以静态模型宣称隔离通过。实际 RBAC 加载、匿名拒绝、扩展兼容、SP-B01～08 与协议 Will 验收须在真实安全准入和单次运行授权后执行；本轮没有实现或执行隔离代码、未创建/启动容器、无生产设备或写入。

## 2026-12-08 · A9-14b2 许可证据验收关闭与停止态隔离候选

维护者 Windows 在 PR #287 补录文档后完成 Vite+ 798 个格式文件/611 个受检文件零警告、Lint 和类型错误，112 份 Markdown 与 Git 差异检查通过。最终提交 fb6a71e31895bda936a7e8fdcf33f0babce57827 已推送，三份 MJS 排版差异经审查未发现业务逻辑或断言变化；经维护者明确授权 Squash 合入 main eec502f103c08fab0ed3729d5662666d63fd3d9e，合并树 cdd76dd44a277bc97ff2b35210789a6dae04f98a 与验收树一致。沿用前次真实许可证据 58 项逐一一致、零差异及 javax.annotation-api 1.3.2 上游补证，不冒称最终提交再次执行真实取证。完整制品许可、镜像安全、扩展及启动准入仍未通过。

A9-14b2 新增独立停止态资源验收候选（FR-003/004/007、NFR-001/003/005/006 实验范围）：真实入口仅接受唯一显式参数 `--confirm-sparkplug-stopped-only`，复用原本机 Docker Desktop Runner、固定候选 ID 43e47ec9… 与基础身份审核，额外绑定独立内容取证实际平台 Manifest sha256:c37f41fef9e7790d107eb5b81108b8b388913d99f0a6a96ce534f06bf2a6cdc5（[Moby containerd GetImage](https://github.com/moby/moby/blob/master/daemon/containerd/image.go) 与 [container inspect API](https://github.com/moby/moby/blob/master/api/types/container/container.go) 区分目标 ID 与平台 Manifest；实际 Docker 版本行为仍待核实）。独立随机 128 位会话名和固定作用域标签；先按标签和名称前缀查容器、网络、卷残留，有残留拒绝任何创建及删除。只创建一个 internal bridge IPv4 网络，检查后再创建一个 `--pull=never`、linux/amd64、入口 `/bin/false` 的未启动容器。非 root UID/GID 10000、只读根、ALL capabilities 移除、no-new-privileges、private IPC/cgroup、runc、512 MiB 内存与同等 memory-swap、1 CPU、128 PID、禁止重启及健康检查、停止态 log-driver=none；仅声明 /tmp 32 MiB、data 64 MiB、log 32 MiB 三个 noexec/nosuid/nodev tmpfs，无发布端口、host namespace、设备、宿主挂载、Docker Socket、环境覆盖、秘密文件和数据卷。实际 inspect 检查容器 ID、名称、标签、目标 ID、平台 Manifest、从未启动状态及配置；允许创建态网络 ID 空表示但不视为实际运行网络证据。

正常与失败均尝试按本会话唯一标签、精确名称、返回的完整资源 ID 和实际 inspect 重新核实后清理；创建响应丢失时仅允许核实本次唯一资源并继续报告失败。先容器后网络，无 force、prune、stop、start、run 或镜像删除；容器回收未确认则拒绝删除网络，未知或已经运行的对象保留，最终查固定标签及名称前缀残留。查询/网络创建限 30 秒，容器创建限 120 秒，不自动重试，不输出原始 Docker stdout/stderr、主机路径或秘密。真实停止态入口会短暂修改本机 Docker 资源，须维护者显式选择执行；不能用此机制保证 daemon 崩溃、并发外部修改或超时后延迟创建的绝对回收，失败应保留诊断，下一次先检查残留。

停止态配置及回收证据不是实际挂载权限、网络隔离或 JVM/扩展加载证明。512 MiB/1 CPU/128 PID 为停止态实验建议限额，未作 HiveMQ 性能容量承诺；后续真正运行须单独核对 Java 写入目录、JVM 资源、独立秘密租约、扩展和许可义务及镜像安全，独立取得启动授权，不能启动本停止态容器（入口固定 /bin/false，日志关闭）。SP-B01～08 不关闭，不接入现场或开放写入，不重建/重新导出镜像、不重复 XSD、许可证据提取或历史 JRE 扫描。

## 2026-12-08 · E-239 停止态网络核验修复候选

维护者 Windows 在 PR #288 初始候选实际停止态专项 10/10（180.1878ms），零失败/取消/跳过；共享配置 11 个 TSConfig 消费端、中文 648 文件、Vite+ 800 格式文件/613 受检零警告、Lint 与类型错误、112 份 Markdown 和 Git 差异检查通过。三份格式化提交 `1623ac080ecf1df09c3520b4a4538061f57e1bf9` 已推送并核对远端。实际 `pnpm run sparkplug:broker:stopped --confirm-sparkplug-stopped-only` 报告重复前缀的独立网络身份或隔离不匹配，退出 1，未取得停止态验收。按控制流故障位于网络创建后的校验，未进入容器创建；未报告回收失败，不代表独立现场残留复核已取得。

原 verifyNetwork 将十余项检查合并，`!empty(network.Options)` 拒绝所有非空选项。Docker 官方 [dockerd 默认网络选项](https://docs.docker.com/reference/cli/dockerd/#default-network-options) 明确给出自动注入 host_binding_ipv4=127.0.0.1、MTU=1234 的 inspect 示例；[bridge 文档](https://docs.docker.com/engine/network/drivers/bridge/#options) 定义两者用途；[Moby createNetwork](https://github.com/moby/moby/blob/master/daemon/network.go) 已获取源码 Blob `efa72c13f57d604a53f89a1a6259e68b6496a3d6`，确认 daemon DefaultNetworkOpts 与 create.Options 合并后返回 DriverOptions。此为已验证的兼容缺陷，但实际 Windows 网络 inspect 原始字段未提供，不能断言它是现场唯一根因。

仅在已格式化的远端源码补入限定兼容与诊断：Options 仅接受空表示或 MTU 字符串 0/576～65535、默认端口绑定 127.0.0.1/0.0.0.0；未知选项（包括 nat-unprotected）、非法值和数组均拒绝，不回显外部字段名或值。默认绑定地址的兼容只针对该停止态无端口发布契约，不意味着许可发布端口。创建明确 `--ipv4=true` 并要求实际 EnableIPv4=true，保持 Internal=true、EnableIPv6=false、bridge/local、Ingress/Attachable=false、精确身份和网络成员检查，增加固定字段诊断，消除内部重复前缀。其他容器、启动、镜像、资源回收逻辑、依赖和质量脚本不变。

PR #288 保持 Draft、Assignee adui-dev，E-239 待真实复验。新代码可定位不匹配的固定字段，但不能宣称现场故障已解决。Windows 定向执行 `pnpm run test:sparkplug:broker:stopped && pnpm run messages:check && vp check --fix && vp check && pnpm run docs:check && git diff --check`，预计 13/13；通过后维护者显式重试一次 `pnpm run sparkplug:broker:stopped --confirm-sparkplug-stopped-only`。脚本仍先查询旧残留，失败时保留诊断，不强制删除或自动重试。未完成真实停止态隔离、完整许可、安全、扩展或启动门禁；不启动 Broker、不重建/扫描/导出镜像、不重复许可证据或 XSD。

## 2026-12-08 · A9-14b2 停止态验收关闭与临时凭据租约候选

维护者 Windows 在 PR #288 修复候选 5ee36464 实际通过停止态专项 13/13（187.6792ms）、零失败、取消及跳过；中文 648 文件、Vite+ 800 个格式文件/613 个受检文件零警告/Lint/类型错误、112 份 Markdown 和 Git 差异检查通过。最终格式提交 9a4b043b6885720f6220970f4f5d036e8df38294 已推送，两份 MJS 格式差异经审查未发现业务语义或断言变化。该提交对应真实固定镜像 sha256:43e47ec92787b437e9695763ef86e901bf8ff50816a5c7e541206ceb49d6fa7f 返回 SPARKPLUG_BROKER_STOPPED_ISOLATION_VERIFIED、退出码 0；containersCreated=1、networksCreated=1、resourcesReclaimed=true、residualResources=false、stoppedIsolationVerified=true。runtimeIsolationVerified、secretFilesCreated、licenseReviewComplete、imageSecurityVerified、extensionCompatibilityVerified、startupAdmitted、brokerStarted 均 false。经维护者明确授权 PR #288 Squash 合入 main 7085653d3de4b4c921069707e63ead85d3d7a5ae，Git Tree 214a990df48afa1d3f0cb5e8fc93f16f2b82ae85 与验收树完全一致。E-239 实机验收阻塞关闭，不推断首次失败的唯一字段或根因。

A9-14b2 新增独立 Sparkplug 临时凭据租约与真实 Windows 主机核验入口，复用原已评审 RBAC 生成器，不改变固定 Topic、QoS、保留消息、角色及哈希策略。将现有 MQTT NTFS 权限探针的固定 PowerShell 程序抽取为内部协议白名单配置；保持 MQTT 双文件目录、生成脚本、参数及输入逐字一致，不对外开放任意策略。Sparkplug 独立随机临时目录仅允许 scada_sparkplug_gateway_password、scada_sparkplug_edge_password、credentials.xml 三个固定文件；真实 Windows 仅允许固定本机 NTFS，目录不得包含重解析点，目录及空文件所有者/ACL 仅当前用户和 SYSTEM，先保护空目录并独占创建、核实全部三个空文件后才生成两个独立 32 字节随机口令（规范 43 字符 Base64url）；不接受外部口令、文件名或路径。固定 PBKDF2-HMAC-SHA512、210000 次迭代、每用户独立 32 字节盐、64 字节派生哈希；独立重算并恒时比较角色哈希，XML 只含哈希不含明文。通过原独占文件句柄写入、按实际长度回读比较，核对 dev/ino、单硬链接及长度；关闭全部句柄后返回内部租约，真实 CLI 立即按身份精确回收，只删除本次文件及空目录，不递归删除、拒绝未知和硬链接替换对象。固定阶段错误脱敏，报告不含口令、哈希、路径或外部原始异常；不将秘密传入子进程命令、环境或 Docker。

已复核 HiveMQ File RBAC 4.6.20 固定提交 7d52639009d67abb65149aac3643872bbae69d88 的 [ExtensionConstants](https://github.com/hivemq/hivemq-file-rbac-extension/blob/7d52639009d67abb65149aac3643872bbae69d88/src/main/java/com/hivemq/extensions/rbac/file/ExtensionConstants.java)（Blob 2487e69a53f7375335a049da3141fbe7b038c1ef）及 [ConfigResolver](https://github.com/hivemq/hivemq-file-rbac-extension/blob/7d52639009d67abb65149aac3643872bbae69d88/src/main/java/com/hivemq/extensions/rbac/file/configuration/ConfigResolver.java)（Blob 6a293e88a422eb0b1bd69d3d76dd148848f7ee0b）。现代凭据路径是扩展目录内 conf/credentials.xml，旧根目录 credentials.xml 存在时优先读取。未来实际启动前须继续拒绝旧路径覆盖，并单独核验只读凭据挂载、扩展读取及归档行为。此处只核对源码契约，不声称实际固定 JAR 扩展加载或认证兼容性已验证。

该阶段仅验证主机侧一次性凭据文件的 ACL、内容与回收，不是容器 UID 10000 文件访问、Docker 挂载、Java 内存/文件行为、实际 Broker 认证/授权或运行隔离验收。回收为逻辑删除，不承诺 SSD、备份或 JS 字符串内存的安全擦除，不抵御本机管理员、同用户恶意并发或进程强制终止。测试使用独立短命随机测试口令、注入的权限替身与本地临时文件，不是 Windows ACL 实测；真实入口不会以 POSIX 模式降级。现有固定候选镜像和停止态入口不改变，不重建、导出、扫描镜像，不重复 XSD、许可或停止态验收；不创建容器、不运行 Broker、不接入现场设备。完整许可义务、镜像安全、扩展兼容、SP-B01～08 与启动准入仍未关闭，下一批须独立准备受控只读挂载和扩展配置兼容证据。

## 2026-12-08 · A9-14b2 临时凭据实机关闭与只读挂载候选

A9-14b2 只读凭据挂载候选：新增 `scripts/sparkplug-broker-mount.mjs`，复用真实 Windows NTFS 临时租约、固定候选镜像身份、已验收停止态 Runner 与精确回收。只允许该租约下固定 credentials.xml 单文件，以 `--mount type=bind,src=...,dst=/opt/hivemq/extensions/hivemq-file-rbac-extension/conf/credentials.xml,readonly,bind-propagation=rprivate` 注入。拒绝 UNC、相对路径、路径穿越、CSV 注入、非固定名称、旧凭据目录及明文角色口令文件。按原 MQTT 已审核表示核对 Windows 盘符路径及 `/run/desktop/mnt/host/`、`/host_mnt/` 的精确映射。要求 HostConfig.Mounts 恰为一个固定只读 bind、rprivate、不可自动创建源路径，实际 Mounts 唯一固定目标且 RW=false，允许原三处 tmpfs 声明，不接受未知、重复、额外或可写挂载。默认原停止态模式仍禁止全部宿主绑定。保留固定 `/bin/false`、internal 网络、固定身份、非 root、无端口、资源限额和原回收台账；不调用 start/run/exec/cp。新增独立显式入口，默认 ready 只执行替身测试。

原三文件租约附加 assertCurrent：写入回读后记录各自长度及内存中的 SHA-256，挂载会话前后以文件句柄和 lstat 复核原目录、dev/ino、单硬链接、长度及有界回读摘要，拒绝等长篡改；释放成功后清除摘要记录，回收失败不报告通过。先尝试回收本次 Docker 容器和网络，再回收本次主机秘密；即使停止态失败也尝试释放秘密，不能据此断言失败时 Docker 内部残留或挂载引用已消失。报告只输出固定状态与数量，不输出路径、明文、哈希或 Docker 原始内容。

本批只验证 Docker 停止态挂载声明及主机租约联动，不能证明实际挂载可读性、UID/GID 10000 读取权限、JVM 文件访问、扩展配置解析/归档、认证或运行隔离。上游现代路径已在前批核实，旧路径覆盖仍须实际启动前独立检查。源文件权限沿用已通过的 Windows NTFS 核验，不修改全局 Docker 配置、不重新构建、导出或扫描镜像、不重复已独立验收的 XSD、许可和主机真实租约入口，不启动 Broker、不连接真实设备、不开放写入，完整许可、安全和 SP-B01～08 不关闭。临时文件逻辑删除不代表安全擦除，不能抵御同用户恶意并发或强制终止。

## 2026-12-08 · A9-14b2 只读凭据挂载入口阻塞与修复候选

E-241/E-242 修复候选：将原挂载错误类型、目标、来源校验、参数构造及双层挂载核验移至无副作用的 `scripts/sparkplug-broker-mount-contract.mjs`；停止态模块只依赖共享契约，原挂载 CLI 保留旧导出及显式确认参数，消除 CLI 顶层 await 动态导入与反向静态依赖的循环。来源检查逐码元拒绝 ASCII 0～31 和 127，原 CSV/路径/只读检查保持不变；不关闭 Lint 规则。

真实正确确认参数的两个 CLI 回归由 Node 子进程和 Docker Runner 替身验证模块加载，默认质量链不接触 Docker 或真实秘密。该变更仅修复入口加载和 Lint，不改变本 ADR 的挂载权限、安全边界或运行准入。

PR #290 保持 Draft，Assignee adui-dev；不改变固定镜像、权限租约、停止态入口 /bin/false、internal 网络、只读单文件绑定、精确回收或生产安全门禁，不新增依赖，不启动 Broker，不重复镜像构建、内容导出、漏洞扫描或已通过的独立主机凭据验收。

## 2026-12-08 · A9-14b2 只读挂载验收关闭与独立凭据读取候选

维护者 Windows 快进至 PR #290 修复提交 `08d49577e21edbac6ce6a42f1778c5cfa52cf1eb`，挂载 10/10（282.2611ms）、停止态 16/16（174.8592ms），零失败、取消和跳过；沿用旧提交未改变的临时凭据 11 通过/1 平台跳过，累计 37 通过/1 跳过。共享配置 11 个 TSConfig 消费端、中文文案 653 文件、Vite+ 805 个格式文件/618 个受检文件零警告、Lint 与类型错误、112 份 Markdown 及 Git 差异检查通过。格式化后工作区干净，无新增格式提交。真实固定候选镜像挂载返回 SPARKPLUG_BROKER_CREDENTIAL_MOUNT_VERIFIED、退出 0，唯一绑定、停止态隔离、Docker 资源及秘密回收均 true、无残留、明文口令未挂载；实际凭据读取、运行隔离、完整许可、镜像安全、扩展兼容、启动准入及 Broker 启动均 false。E-241/E-242 按 Windows 实测关闭。经维护者授权，PR #290 Squash 合入 main `c605703b6111353f94f000c16dad6d1c512394ae`，Git Tree `cd7ac07aa7d2e37fa6f2713df81d0472ec46e3f9` 与验收提交完全一致。

新增独立读取探针候选 `scripts/sparkplug-broker-read.mjs`，复用已验收固定 Image ID/平台清单、Windows NTFS 三文件租约与双层挂载契约。不修改原停止态 `/bin/false` 入口。真实入口只在 Windows 接受唯一参数 `--confirm-sparkplug-credential-read`，不接受用户镜像、命令、路径或设备目标。单次随机会话、同范围残留预检、唯一只读 credentials.xml、`--network=none`（不创建网络）、UID/GID 10000、只读根、ALL capabilities 移除、no-new-privileges、private IPC/cgroup、runc、64 MiB 内存与等额 memory-swap、0.5 CPU、32 PID、禁止健康检查、重启和日志，不发布端口、不挂载明文角色口令。固定镜像默认禁止 Broker 启动；新探针唯一例外覆盖入口为固定 `/bin/sh -c` 程序，仅调用固定 Linux id/stat/sha256sum，无 Java、HiveMQ、协议进程或外部命令注入。创建后核对真实容器身份、固定命令、环境、权限、网络和挂载，再启动一次性读取探针，退出后再次核验隔离和退出状态。

再次取得 HiveMQ File RBAC 4.6.20 固定提交 7d52639009d67abb65149aac3643872bbae69d88 的 [ConfigResolver](https://github.com/hivemq/hivemq-file-rbac-extension/blob/7d52639009d67abb65149aac3643872bbae69d88/src/main/java/com/hivemq/extensions/rbac/file/configuration/ConfigResolver.java)（Blob 6a293e88a422eb0b1bd69d3d76dd148848f7ee0b）及 [ExtensionConstants](https://github.com/hivemq/hivemq-file-rbac-extension/blob/7d52639009d67abb65149aac3643872bbae69d88/src/main/java/com/hivemq/extensions/rbac/file/ExtensionConstants.java)（Blob 2487e69a53f7375335a049da3141fbe7b038c1ef），确认旧凭据 credentials.xml 与旧扩展配置 extension-config.xml 均在存在时优先。探针确认扩展目录可遍历、两处旧路径不存在且不是悬空链接、现代两个固定 XML 为非符号链接普通文件；实际读取凭据（1～65536 字节）和固定扩展配置（286 字节）的 SHA-256。仅捕获严格两行私有输出，与租约初始回读摘要及自有固定扩展配置摘要分别匹配，不将摘要写入最终报告或日志，不将摘要、口令作为命令参数或环境变量。租约新内部 assertCredentialDigest 在原身份、长度、摘要复核之后比较同一租约，回收后再复核租约才释放。只处理确切会话、名称和镜像身份一致的容器，启动失败仅停止已经确认属于本次的固定探针，不强制删除；未知资源、回收失败或残留不报告通过。

本批只证明限定探针内读取和文件路径契约，不证明 HiveMQ/JVM 实际读取、XML schema 完整合法、扩展 ABI、配置重载或归档行为、RBAC 认证授权和 Will、Broker 运行隔离、完整许可与镜像安全。未单独取得启动准入和授权时，licenseReviewComplete、imageSecurityVerified、extensionCompatibilityVerified、runtimeIsolationVerified、startupAdmitted、brokerStarted 均保持 false；SP-B01～08 不关闭，不启动 Broker、不接入真实设备、不开放写入或生产网络。探针使用的 Ubuntu coreutils 在固定镜像实际可用性待实机核验，缺失即失败，不拉取替代镜像、不扩大权限或改 ACL。

## 2026-12-08 · A9-14b2 凭据读取验收关闭与独立 JVM 预检候选

维护者 Windows 在 PR #291 完成读取 13/13、凭据租约 12 通过/1 非 Windows 平台跳过、挂载 10/10，合计 35 通过/1 跳过/0 失败；11 个 TSConfig 消费端、655 个中文文案文件、Vite+ 807 格式文件/620 受检文件零警告、Lint 与类型错误、112 份 Markdown 及 Git 差异检查通过。最终格式提交 `f699cb1698cc63e4020cb0a29fda926a95c35e90` 已推送，三份 MJS 差异审查仅格式调整，未发现业务或断言变化。真实固定镜像读取返回 SPARKPLUG_BROKER_CREDENTIAL_READ_VERIFIED、退出 0，UID/GID 10000:10000、单文件只读绑定、同一凭据与固定扩展配置读取、两旧路径不存在、资源和秘密回收均通过；无网络创建、无残留、无明文口令挂载。运行隔离、完整许可、镜像安全、扩展兼容、启动准入、Broker 启动仍 false。经维护者授权 PR #291 Squash 合入 main `7046d2b4d037415cc28bef89a224354875dbbbc9`，Git Tree `2193c7a550b2a5cb8455377e256b48215c3beedb` 与最终验收提交一致。

已重新读取 HiveMQ File RBAC 4.6.20 固定提交 7d52639009d67abb65149aac3643872bbae69d88 的 [XmlParser](https://github.com/hivemq/hivemq-file-rbac-extension/blob/7d52639009d67abb65149aac3643872bbae69d88/src/main/java/com/hivemq/extensions/rbac/file/configuration/XmlParser.java)（fd5c2fe70390fa683e724d1632ad5816ea191475）、[ConfigCredentialsValidator](https://github.com/hivemq/hivemq-file-rbac-extension/blob/7d52639009d67abb65149aac3643872bbae69d88/src/main/java/com/hivemq/extensions/rbac/file/configuration/ConfigCredentialsValidator.java)（80fa3d78bf4bf3ec92f2debedb51298e6e25684c）、[FileAuthMain](https://github.com/hivemq/hivemq-file-rbac-extension/blob/7d52639009d67abb65149aac3643872bbae69d88/src/main/java/com/hivemq/extensions/rbac/file/FileAuthMain.java)（d6f45859d8c7a78c76138b90da4111fe016431ee）、[Hashing](https://github.com/hivemq/hivemq-file-rbac-extension/blob/7d52639009d67abb65149aac3643872bbae69d88/src/main/java/com/hivemq/extensions/rbac/file/utils/Hashing.java)（467d5f1b775390c760344e508209b74cf89c2566）、[CredentialsConfiguration](https://github.com/hivemq/hivemq-file-rbac-extension/blob/7d52639009d67abb65149aac3643872bbae69d88/src/main/java/com/hivemq/extensions/rbac/file/configuration/CredentialsConfiguration.java)（3838b3def5cb317b6f1fb67cb8c95323d3bb064e）及 [ConfigArchiver](https://github.com/hivemq/hivemq-file-rbac-extension/blob/7d52639009d67abb65149aac3643872bbae69d88/src/main/java/com/hivemq/extensions/rbac/file/configuration/ConfigArchiver.java)（56675f74480a554e86abf36f7c8363626182eaa6）。固定源码中首次 init 读取凭据，不归档；后续定时任务在当前配置有效且文件未修改时跳过，读取到有效变更后才尝试归档旧配置到扩展根 credentials-archive，IOException 记录警告后仍应用新配置。故本实验继续不可变凭据、不允许热重载或可写归档目录；这属于源码证据，不是实际扩展生命周期或归档负向验收。

新增 `scripts/sparkplug-broker-jvm.mjs` 独立 Windows 确认入口，只允许 `--confirm-sparkplug-jvm-preflight`。复用已验收固定镜像及清单、NTFS 三文件租约、同一 XML 单文件只读挂载、无网络模式、UID/GID 10000、只读根、全部 capability 移除、no-new-privileges、private IPC/cgroup、runc、无端口、无日志、无重启、精确回收。只在新模式允许专用 `/tmp` 16 MiB noexec/nosuid/nodev tmpfs、256 MiB 内存及等额 memory-swap、1 CPU、64 PID、60 秒执行超时。原 Shell 读取模式的固定命令、64 MiB 内存、0.5 CPU、32 PID、无 tmpfs 和报告不变；两模式共享内部编排，不提供任意命令、路径、镜像或 JVM 参数注入端口。

自有固定 Java 探针源码及压缩 Class 为 `scripts/sparkplug-jvm/AduiRbacProbe.java` 与 `AduiRbacProbe.class.gz`。Java 21.0.12.1 执行 `javac --release 11 -g:none -encoding UTF-8 AduiRbacProbe.java`，得到 10141 字节 Java 11 Class（major 55）；源码 9488 字节，SHA-256 0bd9c8769c36c886db4550ca656e5f306f7f54a9fcd383c43168c786122a69a7；Class SHA-256 1b57b314e38043f257b9affb494c5984c831c81a295ced514a7f79ad87ff0734；`gzip -n -9 -c AduiRbacProbe.class` 生成 4933 字节压缩产物，SHA-256 1c33652c22ec5bc22847fa72c39f51e77b310de398962b34638d707127dec7c0。源码与压缩产物固定长度和摘要均需匹配，解压有界，Class 魔数、版本和摘要二次核验；容器内再次校验 Class SHA-256。维护者不需安装 JDK、不引入第三方依赖；更新源码必须重新审阅、编译、复核并同步固定摘要，不允许任意外来 Class。根 .dockerignore 排除自有探针源码及压缩 Class 目录，不把该产物纳入正式构建上下文。

固定 Shell 先按原路径规则拒绝旧 XML，并写入、核验自有 Class 与关闭 Logback 的固定配置于私有 tmpfs；清除 Java 选项环境覆盖，仅调用固定 `/opt/java/openjdk/bin/java`（JRE 21），禁 Attach 与 PerfData、禁外部 DTD/Schema、有限堆/元空间及线程栈。Java 只通过固定 URLClassLoader 装入实际 Broker 和 RBAC JAR，核对 SDK ExtensionMain 与 FileAuthMain 可赋值及方法签名、固定来源 JAR、JAXB 类来源；不实例化 FileAuthMain、不调用 extensionStart/extensionStop 或 Broker 入口。实际 XmlParser 直接反序列化两份 XML，不以默认配置回退冒充解析；校验 HASHED、60 秒、失败不委托、2 用户/2 角色/10 精确 Topic 权限、角色绑定、QoS/Retain/Shared 及独立规范盐/哈希，并调用实际 ConfigCredentialsValidator 拒绝缺失用户负向对照；实际 Hashing 公共金样和 JRE PBKDF2WithHmacSHA512 比对。归档目录前后不存在，不测试修改或归档；实际角色明文口令不传入容器。只捕获固定成功标记和原两文件摘要，最终报告不含凭据、摘要或原始异常。

独立 URLClassLoader 的链接和 XML 解析不等价于 HiveMQ 实际扩展装载器、SDK Services 生命周期、定时任务、日志、归档、RBAC 认证/授权或 Will。licenseReviewComplete、imageSecurityVerified、extensionCompatibilityVerified、runtimeIsolationVerified、startupAdmitted、brokerStarted 均保持 false，SP-B01～08 仍待独立验证。不得据 JVM 预检成功自动授权 Broker 启动。无需重建镜像、重复扫描/导出或重新安装依赖；不接入真实设备、不开放写入。

## 2026-12-08 · A9-14b2 JVM 实机验收关闭与运行准入评审

PR #292 已合并，真实固定 JVM 预检退出 0。下一阶段见 [Sparkplug 独立 Broker 运行准入评审](../SPARKPLUG_BROKER_RUN_ADMISSION.md)。固定版本上游源码核实：run.sh 要求 home 可写且启用 OOM 堆转储；Broker 扩展系统和 RBAC 主类可能记录错误或无认证 provider 警告而不退出进程。后续保持只读根，固定独立启动入口，不能以进程或监听代替正反向认证；缺失扩展按外层门禁失败关闭。历史基础 JRE 风险修复延期不等于组合镜像风险接受；实际制品许可、组合镜像风险处置与独立单次授权仍缺失。本轮仅设计与文档，不创建/启动容器，不改依赖、配置或代码，不重复已通过专项。SP-B01～08 及所有运行/生产准入标志仍 false。

## 2026-12-08 · A9-14b2 运行准入评审验收关闭与 Java 风险补证候选

维护者 Windows 在 PR #293 完成 Vite+ 810 个格式文件、622 个受检文件零警告、Lint 与类型错误，113 份 Markdown 和 Git 差异检查通过。最终格式提交 `3f95f23c9bf5fe34951dd652310c5b3addcd7d0c` 已推送，实际差异仅一份 Markdown 表格排版。经维护者明确授权 Squash 合入 main `42ef6195640827d19d766257bdd9d9b47cb8e373`，Git Tree `2011fea6790e358c720fae43430843fcb9873a6a` 与验收提交完全一致。该文档合并不构成独立风险接受或 Broker 启动授权。

新增 `scripts/sparkplug-broker-risk-evidence.mjs`，只接受 Windows 本机唯一确认参数 `--confirm-sparkplug-java-risk-review`。复用现有固定发行包读取、受限 ZIP 提取和已验收候选库存，核对官方 SBOM JSON 与五份公开许可材料的长度、SHA-256 和 UTF-8 字节解码；确认原官方 SBOM 顶层 58 项，保留五份许可原文，供实际材料义务人工评审，不以摘要或上游 LICENSE 替代实际文件，不擅自选择许可证。复用现有本机 Docker Runner 及 `inspectFixedSparkplugImage` 前后核对固定组合镜像与平台清单，不接受可变标签、任意镜像、任意文件、任意命令或外部报告。

已核对 [Docker Scout SBOM CLI](https://docs.docker.com/reference/cli/docker/scout/sbom/) 与 [Docker Scout CVE CLI](https://docs.docker.com/reference/cli/docker/scout/cves/) 官方参数：`local://` 只从本地镜像存储解析，不回退镜像注册表；不意味着扫描器完全离线，漏洞数据库查询可能需要网络。先查询版本和固定组合镜像 CycloneDX SBOM，再投影实际识别的 Maven PURL（最多 2048 个组件、8 层嵌套，去除重复 PURL，区分 type=pom）。按原 PURL 的 group/name/version 字段（保持编码原值，忽略 qualifier）比较非 POM 组件与官方顶层 SBOM，保留实际识别清单、官方缺项和额外识别项。额外项不是已证明属于 RBAC 的全部依赖，匹配不证明分类器、制品字节或 shaded JAR 完整覆盖。零非 POM Maven 识别即阻断。只调用固定 `scout cves --exit-code --format packages --only-package-type maven --platform linux/amd64 local://固定组合镜像ID` 取证，不调用原基础 JRE 扫描入口，不使用 --ignore-base、--only-fixed 或严重性过滤；基础 JRE 历史 260 项及退出 2 保持原样。Maven 过滤限定报告范围，不声称扫描器内部不索引基础镜像。扫描器版本、起止时刻、SBOM 摘要、原始标准输出及摘要保留在 JSON；每次查询/扫描有界，SBOM 与扫描分别最多 300 秒，沿用 Runner 1 MiB 输出上限，外部异常和 stderr 不回显。退出 0 仅表示扫描器未报告发现，退出 2 表示扫描发现且须有实际标准输出，其他退出/输出缺失/身份漂移均拒绝并退出 1。

本批新增的是固定组合镜像 Java 风险和实际许可材料取证能力，不是完整 SBOM、完整许可法律结论、漏洞可达性分析、镜像安全通过或风险接受。报告只在维护者显式命令后产生，不自动写入仓库或上传；原文与扫描输出仅供本机审核（分享前核对可能存在的本机路径等信息），不创建容器、网络或秘密，不启动 Broker、不重建、导出、拉取镜像，不重复基础 JRE 历史扫描，不新增第三方依赖，不开放生产和设备写入。licenseReviewComplete、imageSecurityVerified、riskAccepted、extensionCompatibilityVerified、runtimeIsolationVerified、startupAdmitted、brokerStarted 仍 false；SP-B01～08 不关闭。

2026-12-08 PR #294 实机风险取证在组合镜像 SBOM 读取阶段退出 1，尚未取得 Maven 风险证据。E-243 候选仅将固定形式本地 CycloneDX 查询捕获及读取上限提高至 8 MiB，其余 1 MiB 限额、超时与安全门禁不变，并提供脱敏故障分类。实际根因和正式 Windows 复验待确认；不签发风险接受或 Broker 启动授权。最新状态见 [运行准入评审](../SPARKPLUG_BROKER_RUN_ADMISSION.md)。

2026-12-08 PR #294 维护者正式质量回归 29/29 与零警告通过，但真实 Scout v1.28.0 从缓存索引 244 个全部包后报告空引用解析失败、退出 1。E-244 候选以同一固定镜像的完整摘要命名本地别名、核验同身份才复用或缺失时创建，并仅在显式新确认入口请求绕过旧 SBOM 缓存；别名保留，不删除或覆盖现存镜像标签。实际兼容性、Maven 风险与完整许可仍待实机评审，不签发启动准入。见 [运行准入评审](../SPARKPLUG_BROKER_RUN_ADMISSION.md)。

## 2026-12-08 · A9-14b2 实际组合镜像风险评审

PR #294 已合并 main `473ba7d0`，最终 Windows 32/32、Vite+ 812/624 零警告错误、113 份文档及两次真实 Scout 取证均通过（退出 2，发现漏洞）。已收到实际完整报告并重算扫描原文与五份许可材料摘要；37 项 Maven 发现（1 严重/16 高危/18 中危/2 低危）、7 个受影响组件、官方/Scout 非 POM 56/48、共同 38/缺 18/额外 10，实际许可清单与官方非 POM 精确匹配 44/56。详见 [实际风险与许可处置评审](../SPARKPLUG_BROKER_RUN_ADMISSION.md)。保留既有非生产风险条件性延期，不为清零重建或替换镜像，不重复扫描；固定 TCP 1883 声明不证明严重 TLS 风险不可达，完整许可、风险接受、运行隔离及独立单次启动授权未完成。保持启动拒绝、SP-B01～08 未关闭、生产/再分发/设备写入禁止；下一批集中设计实现 A9-14b3 固定会话及事前约束，必要离线补证与独立授权后才允许真实运行。本批仅文档，未执行正式 Vite+ 或 docs:check。

## 2026-12-08 · A9-14b3 固定会话离线观察契约候选

入口：[Sparkplug 离线会话契约](../../scripts/sparkplug-lab-session.mjs)。

PR #295 经维护者授权 Squash 合入 main `092fffba1fcc76f302b09b63dfa7c73e69e03121`，最终验收 `f164813a9f4812dc11e575b48f6139f071832639` 仅调整风险统计表格排版，Git Tree `bfb5b256d1e0f953bbad86716cc256d889500f8c` 一致；Windows Vite+ 812 格式/624 受检零警告错误、113 份 Markdown、Git 差异检查通过。合并不构成风险接受或启动许可。

A9-14b3 首批新增纯离线固定会话与观察契约：绑定原候选 Image ID、平台 Manifest、已收到的实际风险报告 SHA-256，固定随机会话标识格式、三个角色名称和资源标签、五个主题及 12 项越权观察用例。六阶段记录必须依次为准备、认证、ACL、正常断开、异常断开、回收；校验同一会话、递增累计时刻（120 秒仅为候选预算）、精确资源 ID、内部网络/零发布端口/零卷、正反向认证原因码、五项 SUBACK、固定出生/增量/Will 观察、独立客户端身份、唯一 BAD/null 与旧正常值零交付、逆序容器与同一网络回收。拒绝错代次、顺序、重复 ID、非法身份、额外字段、错误原因码、权限对照缺失、Will 或残留不一致。固定阶段脱敏，不回显外部证据原文。新增 `test:sparkplug:interop` 并接入 ready 与共享配置断言，不设真实运行 CLI。

本模块只验证测试夹具的归一化观察结构及约束，不装配真实 Docker 执行端口，不接收外部报告作为授权，不证明任何字段的现场真实性、实际资源所有权、完整容器隔离、认证 provider 或 Broker 原始 ACK、真实 Will、QoS 0 拒绝原因、观察窗口或 SP-B01～08 已通过。120 秒只是累计证据上限，不是操作超时或真实取消保证。实际 Edge 仍仅回环地址、Gateway 仅 broker-local，客户端固定 Docker 镜像/profile、真实包采集、过期死亡/断线/缺失扩展夹具、按实际台账回收及独立授权仍待实现。成功结果明确保留 startupAdmitted、brokerStarted、runtimeIsolationVerified、protocolInteropVerified=false；风险、许可、生产和设备写入门禁不改变，不创建资源、不启动 Broker、不重建或重扫镜像。固定身份和主题来自当前仓库与已评审报告，未修改既有接口或依赖。

## 2026-12-08 · A9-14b3 客户端固定 Docker profile 与角色凭据挂载候选

PR #296 已经维护者明确授权 Squash 合入 main `71f3a9cc103d9f93bb0b338ffb2d8aa61dfd614c`。最终验收提交 `f6f41f04c9e5fcf0260a99c03bb94e065eaf2507` 仅格式化两份 MJS，Git Tree `0e5d325e3ee6462a89eb87f7be522707bcb3a2df` 与合并树一致。维护者 Windows 离线会话专项 9/9（75.8633ms），共享配置 11 个 TSConfig 消费端、中文文案 661 个文件、Vite+ 814 格式/626 受检零警告错误、113 份 Markdown 与 Git 差异检查通过。该验收不构成实际 Broker 互操作或启动许可。

本批在既有 Edge 会话、SDK 装配及 Gateway MQTT 订阅内部增加显式 `broker-docker`，唯一固定地址为 `mqtt://sparkplug-broker:1883`。旧 `broker-local` 及 Edge 省略 profile 时仍为 `mqtt://127.0.0.1:18884`；其他 profile、任意地址及对象拒绝。不修改通用 Gateway 注册表、协议金样、MQTT 5 固定角色、五主题 SUBACK、观察屏障、Will、无重连及关闭规则。未来独占 internal 网络必须核验 Broker 别名实际归属，固定 DNS 字符串本身不代表安全隔离。

复用原只读挂载契约内部路径与双层 Mounts 核验，新增固定 Edge/Gateway 角色入口，仅允许同一个 Windows 临时租约目录的三份预期文件；拒绝额外字段、访问器、跨租约、角色交换和路径注入。Broker 仍仅可挂载原 credentials.xml；Edge 仅绑定 `/run/secrets/scada_sparkplug_edge_password`，Gateway 仅绑定 `/run/secrets/scada_sparkplug_gateway_password`。两客户端固定只读单文件 bind、rprivate、不自动创建源路径；核对请求 HostConfig.Mounts 与实际 Mounts，兼容原 Docker Desktop 路径映射，仅允许额外 /tmp tmpfs 目标，不接受其他明文口令、XML、重复或未知挂载、可写 bind。路径契约不证明实际 NTFS 权限、同租约文件身份或内容、UID 读取及 tmpfs 参数；真实执行端口仍须调用原租约 assertCurrent 并验证实际隔离、挂载及回收。

不新增第三方依赖、镜像、Compose、真实启动 CLI 或生产配置，不拉取、重建、扫描、创建或启动容器。尚缺实际客户端入口/镜像、固定网络和资源台账、原始 MQTT 包级观察、拒绝原因与观察窗、过期死亡/断线/缺失扩展夹具、风险处置及独立单次授权；SP-B01～08 未关闭，licenseReviewComplete、imageSecurityVerified、riskAccepted、extensionCompatibilityVerified、runtimeIsolationVerified、startupAdmitted、brokerStarted 与 protocolInteropVerified 仍不作通过判断。禁止生产部署、再分发、真实设备与写入。

详见 [运行准入评审](../SPARKPLUG_BROKER_RUN_ADMISSION.md)。

## 2026-12-08 · A9-14b3 固定客户端会话入口与镜像候选

本批新增两个独立内部进程入口和共享有限会话候选：参数严格限定角色、固定确认、32 位小写十六进制会话及 graceful/will 模式；默认命令缺少确认即退出 1，先收到当前会话 start 确认才读取固定角色口令文件，检查非符号链接打开、普通文件、43 字节及字符集，不读环境变量或任意路径，不回显口令。私有 stdin 控制只接受当前会话、角色和阶段的精确字节，支持分片但拒绝提前、错代、重复、额外字节和 EOF；stdout 仅输出固定阶段 JSON 记录。Edge 复用固定发布生命周期，出生和增量均需外层观察确认；Gateway 复用只读订阅和接收门禁，严格正向顺序 NBIRTH、DBIRTH、DDATA，will 模式额外 NDEATH；核对 QoS/retain、21/22 GOOD 和唯一 BAD/null 样本，拒绝额外报文及失效会话，收到 close 确认并完成资源关闭才输出 complete。

在既有 MQTT Dockerfile 中复用 simulator-runtime 与 gateway 固定依赖层新增 `sparkplug-edge`、`sparkplug-gateway` 构建目标，默认 CMD 不携带内部确认；原最终 multiprotocol-gateway 目标、已有 Compose、原 MQTT 实验入口、固定基础镜像摘要、用户和锁文件保持不变。新增 `test:sparkplug:client` 离线测试接入 ready 与共享配置断言，扩展现有 `test:mqtt:docker:config` 静态用例；不新增第三方依赖或公开 Sparkplug 启动命令。

30 秒为本批选择的候选进程协作取消预算，不保证强制终止或已回收全部资源；控制确认和本端 complete 不证明外部观察真实性、实际 Will 来源、无死亡观察窗口、ACL 或认证原因码。实际镜像构建及身份、UID/NTFS 读取、独占网络与资源台账、宿主硬截止和管道监督、原始 MQTT 包级证据、负向对照、风险处置及独立单次启动授权均待完成。未启动 Broker、未创建任何容器或网络、未重建或重扫 Broker 镜像；SP-B01～08 保持未关闭，startupAdmitted、protocolInteropVerified、brokerStarted、riskAccepted 等运行及安全标志仍不得置 true，禁止生产、再分发和真实设备写入。
