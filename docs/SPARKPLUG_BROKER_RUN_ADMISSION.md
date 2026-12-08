# Sparkplug 独立 Broker 运行准入评审

- 日期：2026-12-08
- 状态：实际风险与许可材料评审已登记；实际 Broker 启动拒绝
- 关联：[ADR-0081](adr/0081-sparkplug-independent-broker-lab.md)、[镜像风险登记](SPARKPLUG_LAB_IMAGE_RISK_REVIEW.md)、[验收](VALIDATION.md)
- 范围：A9-14b2 最终准入设计与 A9-14b3 首次受控互操作的边界；不是生产发布或设备写入许可。

## 1. 固定身份及已取得的证据

维护者 Windows 在 PR #292 完成 Node 原生读取及 JVM 专项 20/20（459.7939ms），零失败、取消、跳过；共享配置 11 个 TSConfig 消费端、中文文案 657 文件、Vite+ 809 个格式文件/622 个受检文件零警告、Lint 与类型错误、112 份 Markdown 及 Git 差异检查通过。最终格式提交 `7b6509a573a467b57744b8c258bc35a977e4af7f` 已推送，三份 MJS 差异审查仅格式调整。真实固定镜像 JVM 报告 `SPARKPLUG_BROKER_JVM_PREFLIGHT_VERIFIED`、退出 0；UID/GID 10000、两份 XML 读取、两处旧路径不存在、实际解析、SDK 链接、2 用户/2 角色/10 权限、哈希金样、缺失用户负向对照、无归档、资源与秘密回收均通过。无网络创建、无残留、无明文口令挂载。维护者明确授权后 PR #292 Squash 合入 main `647ae86e612ddd66b5ec04a558abee90ec2646de`，Git Tree `c5ea081b680698ac704564a855beda7c4e4c1750` 与验收提交一致。

本评审只绑定固定本地候选 `sha256:43e47ec92787b437e9695763ef86e901bf8ff50816a5c7e541206ceb49d6fa7f`、Linux AMD64 平台清单 `sha256:c37f41fef9e7790d107eb5b81108b8b388913d99f0a6a96ce534f06bf2a6cdc5`、HiveMQ CE 2026.5、File RBAC 4.6.20 及 Temurin JRE 21 固定基础镜像。参考 [镜像身份入口](../scripts/sparkplug-broker-isolation.mjs)、[实际文件库存](../scripts/sparkplug-broker-content.mjs) 与 [JVM 探针](../scripts/sparkplug-broker-jvm.mjs)。历史验收记录用于研发证据追踪，不作为可重复消费的单次启动令牌。

已取得：

- 固定发行包、镜像构建和七层实际内容取证，十五个固定载荷文件，原 allow-all 扩展及示例凭据排除。
- Broker XSD、JSON/XML 58 项顶层组件的限定投影逐项一致，缺失声明上游补证；完整制品许可义务未验证。
- 停止态 internal 网络及容器隔离、临时 NTFS 租约、独立单文件只读绑定、实际 UID/GID 读取、JVM 解析与部分 SDK 类型链接。
- JVM 独立加载器的真实解析及金样验证不包含真实 Broker 扩展注册、实际 MQTT 认证、定时任务或协议转发。所有 SP-B01～08 仍未关闭。

## 2. 固定版本实际启动源码审查

下列是 2026-12-08 重新取得的 HiveMQ CE 固定提交 `fcc2244fa3ee9c96dc1c57bda2679328a47756e0` 源码证据，不是实际运行结果。

### 2.1 启动脚本与只读根冲突

[run.sh](https://github.com/hivemq/hivemq-community-edition/blob/fcc2244fa3ee9c96dc1c57bda2679328a47756e0/src/distribution/bin/run.sh)（Blob `f1a7795110d25575928d342006acf38be1a5556b`）要求 HIVEMQ_HOME 可写，默认开启 JMX（除非显式关闭），追加 OOM heap dump，并允许 JAVA_OPTS 环境影响最终参数；最后调用固定 Broker JAR。现有候选镜像未复制该脚本，默认入口为 /bin/false。

因此后续不能直接复用上游脚本或为了通过目录检查放开根权限。建议独立封闭启动入口使用固定 Java 可执行文件、固定 JAR 和固定 home，逐项复核上游 JDK 模块访问参数，明确禁 JMX、Attach、PerfData、heap dump 和外部 Java 参数注入。仅受限 tmpfs 内允许必要 JVM 错误文件；不能仅凭配置宣称不存在秘密写入或内存转储。不得把 JVM 预检的类路径或入口直接替换成可启动 Broker 的通用接口。

[SystemInformationImpl](https://github.com/hivemq/hivemq-community-edition/blob/fcc2244fa3ee9c96dc1c57bda2679328a47756e0/src/main/java/com/hivemq/configuration/info/SystemInformationImpl.java)（`52e24d07624ff23e2055172039f98a98e4593f2a`）解析固定 home、conf、log、data、extensions，部分目录不存在时尝试创建，系统属性优先于环境。 [HiveMQServer](https://github.com/hivemq/hivemq-community-edition/blob/fcc2244fa3ee9c96dc1c57bda2679328a47756e0/src/main/java/com/hivemq/HiveMQServer.java)（`26610f16d37a3260b99d34726e2efe518e461fd2`）初始化日志、清理 data 临时目录、初始化持久化；仅 FILE 模式获取数据目录锁。不因 in-memory 配置推断完全无文件写入。

[发行 logback.xml](https://github.com/hivemq/hivemq-community-edition/blob/fcc2244fa3ee9c96dc1c57bda2679328a47756e0/src/distribution/conf/logback.xml)（`38e4595600926dfafdda7ba66f3f2f5a1940cf`）含控制台、普通日志、迁移日志、事件滚动文件及 60 秒配置扫描；[LoggingBootstrap](https://github.com/hivemq/hivemq-community-edition/blob/fcc2244fa3ee9c96dc1c57bda2679328a47756e0/src/main/java/com/hivemq/bootstrap/LoggingBootstrap.java)（`bfcfba37f0eee327d8466f214d75e3363e083b28`）可能加载 conf 下固定配置，异常时回退默认日志。既有库存 logback.xml 为发行二进制实际摘要，源文件 Git Blob 不冒充镜像文件摘要。后续仅允许本次受限内存日志空间，原始日志在内存或容器 tmpfs 解析，禁止未经脱敏输出、持久 Docker 日志或主机文件挂载；验证日志回退/磁盘容量/进程退出风险，不能假定 -Dlogback.configurationFile 足以覆盖 Broker 自身初始化。

### 2.2 监听成功不等于认证扩展成功

[HiveMQInstance](https://github.com/hivemq/hivemq-community-edition/blob/fcc2244fa3ee9c96dc1c57bda2679328a47756e0/src/main/java/com/hivemq/HiveMQInstance.java)（`f9af1688c9e78af18408795021c8248252f9e19f`）先执行扩展系统，再启动网络监听。[ExtensionBootstrapImpl](https://github.com/hivemq/hivemq-community-edition/blob/fcc2244fa3ee9c96dc1c57bda2679328a47756e0/src/main/java/com/hivemq/extensions/ExtensionBootstrapImpl.java)（`fa4df0241f63d12f3388d9420d47f00eb7f54374`）完成扩展事件后调用认证安全检查。[ExtensionLoaderImpl](https://github.com/hivemq/hivemq-community-edition/blob/fcc2244fa3ee9c96dc1c57bda2679328a47756e0/src/main/java/com/hivemq/extensions/loader/ExtensionLoaderImpl.java)（`7e5ed5f51323074dffb8c4eaa4fcd4ad15b7245b`）包含扩展目录、描述符、禁用标识及隔离加载器逻辑，不等于独立 JVM URLClassLoader。

[AuthenticatorsImpl](https://github.com/hivemq/hivemq-community-edition/blob/fcc2244fa3ee9c96dc1c57bda2679328a47756e0/src/main/java/com/hivemq/extensions/services/auth/AuthenticatorsImpl.java)（`c64c9263ef3850da0d8a759b8a9aac18376f4335`）在默认拒绝模式且 provider 集合为空时仅记录警告，不保证进程退出。[InternalConfigurations](https://github.com/hivemq/hivemq-community-edition/blob/fcc2244fa3ee9c96dc1c57bda2679328a47756e0/src/main/java/com/hivemq/configuration/service/InternalConfigurations.java)（`d2a4cb97b429912121a9edfc8a335d108edd8ee8`）默认 AUTH_DENY_UNAUTHENTICATED_CONNECTIONS=true；[PluginAuthenticatorServiceImpl](https://github.com/hivemq/hivemq-community-edition/blob/fcc2244fa3ee9c96dc1c57bda2679328a47756e0/src/main/java/com/hivemq/extensions/handler/PluginAuthenticatorServiceImpl.java)（`6f24fb93c8b6cd714a8e83d2484d6336d891a34c`）在空 provider 时走未决定分支，[ConnectHandler](https://github.com/hivemq/hivemq-community-edition/blob/fcc2244fa3ee9c96dc1c57bda2679328a47756e0/src/main/java/com/hivemq/mqtt/handler/connect/ConnectHandler.java)（`4ee8441b565a4a799be1187de8f01c0edb7162c3`）在该分支按拒绝开关返回 NOT_AUTHORIZED。源码默认值不等于实际二进制运行时状态；不将 HIVEMQ_ALLOW_ALL_CLIENTS 环境字符串单独作为拒绝证明。

固定 RBAC 的 [FileAuthMain](https://github.com/hivemq/hivemq-file-rbac-extension/blob/7d52639009d67abb65149aac3643872bbae69d88/src/main/java/com/hivemq/extensions/rbac/file/FileAuthMain.java)（`d6f45859d8c7a78c76138b90da4111fe016431ee`）初始化及注册认证 provider 的过程捕获 Exception 并记录日志。因此不能以扩展启动日志、进程存活或 TCP 1883 监听任一单项宣告就绪。

后续将“缺失扩展失败关闭”区分为 Broker 网络协议拒绝和外层实验启动门禁失败：缺失/损坏扩展不得成为可用会话，固定正向角色认证必须成功且匿名/错误密码拒绝，失败立即回收；不能要求上游在所有缺失情况下必然进程退出，也不能以进程继续监听认定匿名放行。缺失扩展真实负向需要独立获准的固定夹具、隔离网络与资源台账；本轮未构建该夹具。

## 3. 准入状态与待补证

| 维度         | 已有                             | 尚缺                                                                 |
| ------------ | -------------------------------- | -------------------------------------------------------------------- |
| 固定候选身份 | 构建、内容、平台、JVM            | 启动时同一身份与实际配置复核                                         |
| 镜像风险     | 固定基础 JRE 历史 260 项         | 实际组合镜像的风险范围和宿主边界评估、维护者明确处置                 |
| 许可         | 58 项声明投影、唯一缺项上游补证  | 实际制品许可义务，RBAC/JRE 传递组件、NOTICE 等；区分本机使用及再分发 |
| 运行隔离     | 停止态 internal 网络、无网络探针 | 同会话真正运行时成员、监听、转发、退出和清理                         |
| 扩展         | 实际独立 JVM 解析与 SDK 类型链接 | 实际扩展装载器、provider、正负认证和授权                             |
| 单次授权     | 前序 PR 合并与 JVM 预检已授权    | 绑定固定组合镜像、用途、运行时限及启动方案的明确授权                 |

风险登记保留 JRE 260 项历史发现（0 CRITICAL、4 HIGH、213 MEDIUM、43 LOW，扫描退出 2）。维护者此前对非生产漏洞的条件性修复延期不等于对当前组合镜像的运行风险接受，不沿用 Mosquitto 的 22 项接受。现有 .dockerignore 已排除 .artifacts 与自有 JVM 探针目录，正式 Server/Web 最终阶段采用选择性复制；这些是仓库静态隔离证据，不是生产制品实测或完整 SBOM。无需为同一历史报告重复扫描或单纯清零；组合镜像新增载荷/传递依赖风险未评估不得自动忽略。若无法证明风险不跨越实验边界，继续阻断。

本机不再分发与发布制品的许可义务分开，不能以 Apache-2.0 主项目名称概括全部组件或以许可证数量推断合法性。固定许可材料已核对摘要但尚缺实际义务结论。当前无独立风险接受记录，无完整许可结论；不擅自选择多许可分支或登记维护者已批准。该评审是技术证据，不构成法律合规意见。

## 4. 后续实现及集中验收设计

本节是候选设计，无可执行 Broker 启动入口。后续避免重复进行已通过的构建、导出、XSD、临时秘密及 JVM 单项实验。

### 4.1 先于任何真实资源创建

- 将固定镜像和平台身份、风险范围及许可决策与独立非生产会话绑定。默认拒绝，不能由环境变量、单一布尔值、可编辑外部 JSON、CLI 确认参数或前序成功报告自行解除。
- 明确区分“允许一次受控验证”与“完成运行验收”。不能要求只有运行后才能取得的扩展、运行隔离和 ACL 证据在启动之前已经为 true，也不能以这种依赖关系绕过风险与单次授权。
- 单次实验授权在维护者明确认可实际风险、许可边界与固定方案后才可进入受控执行；不能复用本次合并授权作为启动授权。
- 复用本机固定 Docker Runner、只读残留预检及固定候选身份核验。失败不创建、不清理未知资源、不拉取或重建镜像，不自动换版本。

### 4.2 一次有界的隔离实验

- 复用固定 internal IPv4 网络、随机会话、UID/GID 10000、只读根、cap-drop ALL、no-new-privileges、无宿主端口/外网/设备/Socket/生产数据。启动之前必须核对创建态容器身份、固定命令、环境、单文件只读凭据与临时空间。
- 原停止态 512 MiB、1 CPU、128 PID，/tmp 32 MiB、data 64 MiB、log 32 MiB 作为首次运行预算候选，未证明满足真实 Broker。固定 JVM 预算、GC/直接内存和线程控制须进一步设计并实测；不足即失败，不自动扩容。原 Shell/JVM 探针预算保持不变。
- 不开放 extension root、conf 或 credentials-archive 可写空间；不变更租约凭据、不热重载。明文角色口令仅供对应短命实验客户端，绝不传入 Broker、命令、环境或日志。
- 建议先仅启动 Broker，确认证据与监听边界，再从同会话受控客户端完成正反向认证。就绪期限、每次 Docker 操作期限和整个会话期限须在实现中明确，不用固定睡眠、开放外部探测端口或仅 TCP 连接成功代替认证。
- 扩展、匿名拒绝、错误密码拒绝或角色正向认证任一失败，停止后续 Edge/Gateway；失败时按本次确切已核验归属停止、回收，秘密始终尝试释放。禁止强制删除未知资源、跨会话重试或自动回退到默认允许扩展。

### 4.3 A9-14b3 协议证据

沿 ADR-0081 SP-B01～08 完成真实固定角色授权、五主题 SUBACK、出生/增量、越权零交付与正向对照、正常断开不触发 Will、异常断开触发 Broker 实际 Will、过期死亡/缓存清除、断线和资源回收。

现有 [固定 Edge 入口](../apps/mqtt-simulator/src/sparkplug-edge.mjs) 与 [Gateway 只读驱动](../apps/gateway/src/drivers/sparkplug-lab/sparkplug-mqtt-lab-driver.ts) 是候选组件，不存在经验收的本次 Docker 组合启动器。后续新增固定 profile/客户端装配、台账、日志证据解析与原生回归；不得开放任意 Broker 地址、Topic、命令或设备写入。优先将运行装配与上述八项证据在一个独立批次中实现，不为已经取得的独立 JVM 证据再拆分空转批次。

## 5. 本轮结论

PR #292 已验收关闭。运行准入设计已完成本轮源码审查，未修改可执行代码、构建配置或依赖。未执行 Docker、真实 Broker、扫描、完整许可审查、SP-B01～08 或正式生产构建。

`licenseReviewComplete=false`、`imageSecurityVerified=false`、`extensionCompatibilityVerified=false`、`runtimeIsolationVerified=false`、`startupAdmitted=false`、`brokerStarted=false`。保持 ADR Proposed，不开放实际 Broker 启动。只有独立风险、许可和授权边界明确后进入运行实现和集中验收；不以本文件或 PR 合并本身签发授权。

## 2026-12-08 · A9-14b2 运行准入评审验收关闭与 Java 风险补证候选

维护者 Windows 在 PR #293 完成 Vite+ 810 个格式文件、622 个受检文件零警告、Lint 与类型错误，113 份 Markdown 和 Git 差异检查通过。最终格式提交 `3f95f23c9bf5fe34951dd652310c5b3addcd7d0c` 已推送，实际差异仅一份 Markdown 表格排版。经维护者明确授权 Squash 合入 main `42ef6195640827d19d766257bdd9d9b47cb8e373`，Git Tree `2011fea6790e358c720fae43430843fcb9873a6a` 与验收提交完全一致。该文档合并不构成独立风险接受或 Broker 启动授权。

新增 `scripts/sparkplug-broker-risk-evidence.mjs`，只接受 Windows 本机唯一确认参数 `--confirm-sparkplug-java-risk-review`。复用现有固定发行包读取、受限 ZIP 提取和已验收候选库存，核对官方 SBOM JSON 与五份公开许可材料的长度、SHA-256 和 UTF-8 字节解码；确认原官方 SBOM 顶层 58 项，保留五份许可原文，供实际材料义务人工评审，不以摘要或上游 LICENSE 替代实际文件，不擅自选择许可证。复用现有本机 Docker Runner 及 `inspectFixedSparkplugImage` 前后核对固定组合镜像与平台清单，不接受可变标签、任意镜像、任意文件、任意命令或外部报告。

已核对 [Docker Scout SBOM CLI](https://docs.docker.com/reference/cli/docker/scout/sbom/) 与 [Docker Scout CVE CLI](https://docs.docker.com/reference/cli/docker/scout/cves/) 官方参数：`local://` 只从本地镜像存储解析，不回退镜像注册表；不意味着扫描器完全离线，漏洞数据库查询可能需要网络。先查询版本和固定组合镜像 CycloneDX SBOM，再投影实际识别的 Maven PURL（最多 2048 个组件、8 层嵌套，去除重复 PURL，区分 type=pom）。按原 PURL 的 group/name/version 字段（保持编码原值，忽略 qualifier）比较非 POM 组件与官方顶层 SBOM，保留实际识别清单、官方缺项和额外识别项。额外项不是已证明属于 RBAC 的全部依赖，匹配不证明分类器、制品字节或 shaded JAR 完整覆盖。零非 POM Maven 识别即阻断。只调用固定 `scout cves --exit-code --format packages --only-package-type maven --platform linux/amd64 local://固定组合镜像ID` 取证，不调用原基础 JRE 扫描入口，不使用 --ignore-base、--only-fixed 或严重性过滤；基础 JRE 历史 260 项及退出 2 保持原样。Maven 过滤限定报告范围，不声称扫描器内部不索引基础镜像。扫描器版本、起止时刻、SBOM 摘要、原始标准输出及摘要保留在 JSON；每次查询/扫描有界，SBOM 与扫描分别最多 300 秒，沿用 Runner 1 MiB 输出上限，外部异常和 stderr 不回显。退出 0 仅表示扫描器未报告发现，退出 2 表示扫描发现且须有实际标准输出，其他退出/输出缺失/身份漂移均拒绝并退出 1。

Windows 增量验收：`pnpm run test:sparkplug:broker:risk && pnpm run config:check && pnpm run messages:check && vp check --fix && vp check && pnpm run docs:check && git diff --check`，预期 10/10、零警告错误、113 份 Markdown。质量通过后只需一次显式 `pnpm run sparkplug:broker:risk --confirm-sparkplug-java-risk-review`；亦可直接用 `node scripts/sparkplug-broker-risk-evidence.mjs --confirm-sparkplug-java-risk-review` 将 JSON 标准输出保存至本机非生产临时文件，立即记录退出码，按需提供经审查的报告。预期状态为 SPARKPLUG_JAVA_SCAN_FINDINGS（退出 2）或 SPARKPLUG_JAVA_SCAN_NO_FINDINGS_REPORTED（退出 0），具体包数、缺项和风险数不得预填。两种均不签发启动许可。若退出 1 或报告不完整，保留固定诊断、不自动重扫或换镜像；优先定位实际 Scanner 格式/本地镜像解析或材料问题。默认 ready 仅运行新增离线测试。

本批新增的是固定组合镜像 Java 风险和实际许可材料取证能力，不是完整 SBOM、完整许可法律结论、漏洞可达性分析、镜像安全通过或风险接受。报告只在维护者显式命令后产生，不自动写入仓库或上传；原文与扫描输出仅供本机审核（分享前核对可能存在的本机路径等信息），不创建容器、网络或秘密，不启动 Broker、不重建、导出、拉取镜像，不重复基础 JRE 历史扫描，不新增第三方依赖，不开放生产和设备写入。licenseReviewComplete、imageSecurityVerified、riskAccepted、extensionCompatibilityVerified、runtimeIsolationVerified、startupAdmitted、brokerStarted 仍 false；SP-B01～08 不关闭。

## 2026-12-08 · A9-14b2 组合镜像 SBOM 读取阻塞与修复候选

PR #294 维护者在 `40e78342` 完成风险专项 10/10、共享配置、中文文案、Vite+ 812/624 零警告错误、113 份文档及 Git 差异检查；真实风险入口在组合镜像 SBOM 读取阶段退出 1，尚未取得实际组件及漏洞证据。E-243 修复候选仅将固定形式本地 CycloneDX 查询的捕获及读取上限提高至 8 MiB，其他 Docker 命令、许可材料和 Maven CVE 仍为 1 MiB，区分外部子进程异常、输出超限、超时、权限及非零退出，保留脱敏计数与原安全边界。协作独立 Node 探针实际 6/6，不是全仓专项；新增风险专项预期 13/13，Windows 真实 Scout 和正式质量链待复验。实际失败根因仍未确定，不重复基础 JRE 扫描，不重建、拉取、启动镜像或自动重试，不放行 Broker。详见 [验收](VALIDATION.md)。

## 2026-12-08 · A9-14b2 Scout 空镜像引用阻塞与固定本地名称候选

PR #294 在 `00f02b21` 的维护者 Windows 风险专项 13/13、共享 Docker Runner 16/16、Vite+ 812/624 零警告错误、113 份文档和其他增量门禁通过，工作区干净。实际 Scout v1.28.0 缓存索引 244 个全部包后报 `could not parse reference: `，退出 1；未取得实际 Maven 风险证据。原构建没有 `--tag`，E-244 候选使用固定摘要命名的专用本地别名，查询缺失才创建、已有只复用同身份，扫描前后核验，不自动覆盖或删除、不自动重试。新的 Windows 唯一确认参数为 `--confirm-sparkplug-java-risk-review-with-local-alias`；旧参数拒绝。显式执行仅可能增加一个持久本地标签，即使失败也保留；仅本次进程及其子进程请求 `DOCKER_SCOUT_NO_CACHE=true`，不清理全局缓存。要求独占本机 Docker，不与 retag 或清理并发。保留固定目标及平台身份、Maven 限定、300 秒和原安全门禁；不拉取、构建、导出、启动镜像或容器，不重复基础 JRE CVE 扫描。协作独立 Node 探针 6/6；正式风险 16 项、共享 Runner 16 项、Vite+、真实 Scout 待复验。根因解释及新方案兼容性尚未实机闭环。详见 [验收](VALIDATION.md)。

## 2026-12-08 · A9-14b2 固定组合镜像实际风险与许可处置评审

状态：取证能力已验收合并，当前候选仍拒绝启动；建议保留固定镜像供非生产后续评审，不为漏洞数量清零而盲目重建。以下结论不是维护者风险接受、法律合规意见或单次启动授权。

### 1. 实际报告与身份

PR #294 已按维护者授权 Squash 合入 main `473ba7d04ed0f62ba95fd623efc93eb3f1d9b747`，Git Tree `5cad9f89bfc6204642b3fe7c5acffd43c09ef86d` 与最终验收提交 `6f0ef54fd02f4c08eed98c9c1d2c6f0397397769` 一致。真实 Scout 创建和复用固定本地别名均返回退出 2，E-243/E-244 实机取证阻塞关闭；别名和缓存方案同时改变，未隔离证明唯一内部根因。

维护者提供第二次实际 JSON 报告（75,463 字节，原文件 SHA-256 `afec01304ef7609c9e5bd4c2e843e0bc85670ace94f6b92392f4332337ee327a`）。只登记摘要和评审数据，不将原报告、完整扫描输出、许可原文副本或本机路径提交仓库。报告与本节固定候选 Image ID、平台 Manifest、linux/amd64 一致；Docker Scout v1.28.0（cfd5fa8a65edd1216b4a46e6797f1831dc40ae73），扫描开始 2026-12-08T07:20:43.307Z，结束 2026-12-08T07:21:27.778Z，耗时 44.471 秒，scope=maven，退出 2，状态 SPARKPLUG_JAVA_SCAN_FINDINGS，复用并保留固定本地别名。

协作环境 Python 实际读取 JSON 并重新计算 scannerOutput UTF-8 字节 SHA-256（22,857 字节，`c40466b115c5baa11c0ea6f88daa666eab70cd3787a40780b5fe51c652617005`）及五份许可原文长度和 SHA-256，全部与报告一致，五份记录和官方 BOM 声明摘要同时匹配仓库固定库存。原官方 BOM SHA-256 为 `5adf6aa9fd579755abfbcbc83d74ac46172d7ec64d8ffd3c54b884000b18658e`；Scout BOM 为 708,203 字节，SHA-256 `81fd584a4a9cfe7448d5e413acfa84cbaa05640ef4c8c892006363db7acb6632`。本报告不含两个完整原始 BOM，不能独立重新计算其摘要；上述完整报告文件摘要和内部原文摘要核验也不是签名或远程实机身份认证。

### 2. 实际 Maven 漏洞及适用边界

解析原文逐组件及公告编号，与扫描器总计一致：37 项（36 CVE 编号、1 GHSA 编号，37 个不同的报告公告编号），7 个受影响组件。此处为扫描报告统计，不宣称已完成跨公告别名去重或逐项运行可达性证明。基础 JRE 历史 260 项（0C/4H/213M/43L）继续独立登记，不重复扫描，不与 Maven 37 项直接相加当作当前完整镜像唯一漏洞数量。

| 组件                                        | 实际版本      | 严重 | 高危 | 中危 | 低危 | 原报告最高修复版本 |
| ------------------------------------------- | ------------- | ---: | ---: | ---: | ---: | ------------------ |
| io.netty:netty-handler                      | 4.1.134.Final |    1 |    3 |    1 |    0 | 4.1.137.Final      |
| com.fasterxml.jackson.core:jackson-databind | 2.21.3        |    0 |    5 |   11 |    0 | 2.21.7             |
| io.netty:netty-codec-http                   | 4.1.134.Final |    0 |    3 |    6 |    0 | 4.1.137.Final      |
| com.fasterxml.jackson.core:jackson-core     | 2.21.3        |    0 |    3 |    0 |    0 | 2.21.7             |
| io.netty:netty-codec                        | 4.1.134.Final |    0 |    1 |    0 |    0 | 4.1.136.Final      |
| com.google.guava:guava                      | 33.6.0-jre    |    0 |    1 |    0 |    0 | 33.7.2             |
| ch.qos.logback:logback-core                 | 1.5.32        |    0 |    0 |    0 |    2 | 1.5.35             |
| 合计                                        |               |    1 |   16 |   18 |    2 |                    |

报告编号保留如下，便于风险处置追踪，不复刻扫描器原始输出：

- netty-handler：CVE-2026-75595、CVE-2026-44249、CVE-2026-50010、CVE-2026-45416、CVE-2026-75596。
- jackson-databind：CVE-2026-54513、CVE-2026-54512、CVE-2026-91777、CVE-2026-91776、CVE-2026-68497、GHSA-mhm7-754m-9p8w、CVE-2026-59889、CVE-2026-59888、CVE-2026-54518、CVE-2026-83557、CVE-2026-77310、CVE-2026-54517、CVE-2026-54516、CVE-2026-54515、CVE-2026-54514、CVE-2026-19032。
- netty-codec-http：CVE-2026-56745、CVE-2026-55833、CVE-2026-55831、CVE-2026-59899、CVE-2026-59903、CVE-2026-56746、CVE-2026-59898、CVE-2026-59921、CVE-2026-50020。
- jackson-core：CVE-2026-68494、CVE-2026-89425、CVE-2026-89407。
- netty-codec：CVE-2026-59901。
- guava：CVE-2026-102554。
- logback-core：CVE-2026-10532、CVE-2026-9828。

2026-12-08 补查重点上游公开公告：

- [Netty CVE-2026-75595](https://github.com/advisories/GHSA-c4c3-7fpv-j4q5) 为特定 TLS/SNI 路由依赖默认上下文差异的认证绕过风险，CVSS 9.1，4.1.137.Final 为该公告修复版本；[2026-12-02 后续公告](https://github.com/netty/netty/security/advisories/GHSA-jp47-57pp-4qpp) 表明相关修复并不完整，列出 4.1.139.Final 为修复版本。[Netty 发布记录](https://github.com/netty/netty/releases) 还列出 4.1.140.Final 及其他安全修复。后续公告单列，不修改原报告 37 项计数，不把任何单一版本认定为完全安全。
- [Jackson databind CVE-2026-91777](https://github.com/advisories/GHSA-cxp5-3px4-pw24) 和 [Jackson core CVE-2026-89425](https://github.com/advisories/GHSA-7hhh-6rmp-j9qf) 分别涉及特定反序列化处理及输入解析资源消耗，确认 2.21.7 为对应 2.21.x 修复版本。
- [Guava CVE-2026-102554](https://github.com/advisories/GHSA-xxph-c9ww-hj94) 涉及 Java 原生反序列化的资源分配，公告列出 33.7.2；[Logback CVE-2026-10532](https://github.com/advisories/GHSA-jhq6-gfmj-v8fx) 的公告修复版本为 1.5.34，与报告的 1.5.35 不同，原报告值保留，后续按精确发行物和公告重新核实。以上是重点抽核，不冒称全部 37 项已逐条独立核验。
- [HiveMQ CE 发行记录](https://github.com/hivemq/hivemq-community-edition/releases) 本次公开页面仍显示 2026.5 为 Latest；不能据此假定存在已修复且兼容的官方二进制替代，不能直接手工覆盖 fat JAR 内 Netty 或其他依赖。若必须修复或更换候选，另行核实可信上游发行、依赖全套一致性及重新生成的固定身份和增量证据。

固定仓库 [Broker 配置](../deploy/docker/sparkplug-broker-config.xml) 仅声明 TCP 1883（0.0.0.0 绑定，须由 Docker 隔离约束），未声明 TLS、HTTP 或 WebSocket 监听；固定 MQTT 包上限 4096、连接上限 8、队列 16、QoS 1、保留消息/通配订阅/共享订阅/主题别名关闭，in-memory 持久化。此为静态配置证据；TLS/SNI 严重漏洞的特定监听前提在当前声明中未出现，HTTP codec 风险可能不走直接入口，不能因此认定整个 Netty、Jackson、Guava、Logback 或底层 JVM 风险不可达。尤其通用 codec、输入反序列化、异常资源消耗和实际扩展的调用路径、默认监听回退与宿主边界尚未证明。Docker internal 网络不是本机管理员/恶意同宿主进程的强安全隔离。

### 3. SBOM 覆盖差异

按报告非 POM group/name/version 集合重建官方侧（Scout 减额外项加缺项），三组集合核对一致：官方 56、Scout 48、共同 38、官方缺项 18、额外识别 10、并集 66。38/56=67.86% 仅为精确坐标匹配比例，不是实际类、JAR 字节、传递依赖或 CVE 检测覆盖率。官方另有两个顶层 POM 记录，总顶层 58。

官方缺项 18：

- aopalliance:aopalliance 1.0；com.google.inject:guice 5.1.0；com.hivemq:hivemq-extension-sdk 4.52.0；io.github.microutils:kotlin-logging 1.4.1；javax.inject:javax.inject 1。
- net.java.dev.jna 的 jna、jna-platform 5.18.1；org.bouncycastle 的 bcpkix-jdk18on、bcprov-jdk18on、bcutil-jdk18on 1.84。
- org.jctools:jctools-core 4.0.6；org.jetbrains.kotlin:kotlin-stdlib 2.3.21；org.jetbrains.xodus 的 xodus-compress、xodus-environment、xodus-openAPI、xodus-utils 1.2.3；org.jspecify:jspecify 1.0.0；org.rocksdb:rocksdbjni 8.3.3。

Scout 额外识别 10：

- com.google.errorprone:error_prone_annotations 2.50.0；com.hivemq.HiveMQServer:hivemq 2026.5；com.hivemq.extensions.rbac.file.generator.PasswordGenerator:hivemq-file-rbac-extension 4.6.20；jrt-fs:jrt-fs 21.0.11。
- org.apache.commons:commons-lang3 3.22.0、commons-text 1.15.0；org.glassfish.jaxb 的 jaxb-core、jaxb-runtime、txw2 4.0.9；org.jctools:jctools-core 4.0.5。

JCTools 4.0.5 与官方 4.0.6 为不同坐标；Commons Lang 3.20.0/3.22.0 和 JAXB 4.0.8/4.0.9 为 Scout 同时识别的不同版本。不能以额外项抵销缺项，也不能直接宣称缺项未安装、已修复或无漏洞。下一步优先复用固定 Broker/RBAC JAR 与原许可证据，限定离线检查组件归属、重复版本、shading 元数据和必要上游漏洞公告，不为同一固定报告重扫基础 JRE。完整 SBOM、安全结论仍未完成。

### 4. 实际许可材料评审

五份原文共 37,780 字节，逐份 UTF-8 长度、SHA-256 与报告及固定库存一致。LEGAL/NOTICE（145/144 字节）均引向第三方 licenses 文件；licenses 与 licenses.html（10,928/15,206 字节）按模块、版本、许可 ID、URL 四字段逐行比较，57 行完全一致。声明分布：Apache-2.0 37、BSD-3-Clause 9、MIT 7、EPL-2.0 2、CDDL-1.1 1、Public Domain 1。扩展 LICENSE（11,357 字节）为 Apache-2.0 完整文本；[HiveMQ File RBAC 官方页](https://www.hivemq.com/products/extensions/file-rbac-extension/) 亦声明 4.6.20 Apache-2.0。HiveMQ CE [上游项目](https://github.com/hivemq/hivemq-community-edition) 为 Apache-2.0，不能据此概括全部组合制品。

实际许可证清单与官方非 POM 坐标精确比较：44/56 有对应行；缺 12 项，其中 hivemq-extension-sdk 4.52.0 无精确行、8 个 Netty 模块清单为 4.1.133.Final 而 BOM 为 4.1.134.Final、3 个 Metrics 模块清单为 4.2.38 而 BOM 为 4.2.39。另有两个 POM 清单行和上述 11 个旧版本行不属于官方非 POM 集合。Scout 48 项中 27 项在清单有精确行、21 项无精确行，包括 10 个额外识别坐标及 11 个 Netty/Metrics 版本差异。清单仍包含两个 POM 记录，不能当作运行时 JAR。

Apache-2.0 第 4 节要求再分发时保留许可证、适用声明及 NOTICE，修改文件标明修改；MIT/BSD 适用版权及许可/免责声明保留。对 [EPL-2.0](https://opensource.org/license/EPL-2.0) 与 [CDDL-1.1](https://opensource.org/license/CDDL-1.1) 覆盖的组件，发行可执行物时须核对相应源码可获得性、声明和许可条款。原材料写明可向 HiveMQ 法务申请第三方库源码，但未验证实际可获取精确版本、完整源码和所需权利。此前 SBOM 多许可及 javax.annotation 上游补证继续按原记录保留：不把此次单列清单当作已选择全部多许可分支，不把 Bouncy Castle 名称自动等同全部制品文本，不以 Public Domain 名称代替具体版权核对。JRE 自身、扩展传递组件及 fat JAR 内版权/NOTICE 尚无完整发行义务证据。

本机原样使用且不向第三方分发与发布发行物的义务分离；建议保留固定二进制及全部现有声明，禁止打包、推送、发布镜像或将第三方载荷加入产品发行物。完整许可义务及再分发不予放行；此处仅技术评审，不是法律意见。

### 5. 风险处置与下一阶段门禁

维护者此前要求非生产漏洞无需为清零修复，遵循其条件性延期边界。保留现有候选、固定摘要、材料和原风险记录，不主动升级、替换、重新构建、重扫或发布。当前严重漏洞不是“已经证明不可利用”，18 个官方坐标也未补齐；仅凭本报告不能证明风险不跨宿主、实际扩展调用和生产边界，故尚不能接受该固定镜像运行风险。禁止默认允许或用本记录代替批准。

下一批优先将风险约束与 A9-14b3 的固定会话装配、真实认证/ACL/Will 测试候选集中设计实现：仅本机独占 internal 网络、固定三个实验角色/实际容器归属、无宿主发布端口或外网/真实设备、无外部数据及生产凭据、非 root/只读根/无特权或设备及 Docker Socket、有限 CPU/内存/PID/时间、唯一临时秘密与严格资源回收。运行前固定候选、配置与调用路径复核，拒绝 TLS/HTTP/WebSocket 监听或配置回退、额外成员及任意输入；补证实际生产构建隔离与缺项风险。风险超出实验边界或无法约束则保持拒绝，必要时另行换经过审查的候选，不自动重试。不要求启动后才能收集的 SP-B01～08 证据提前为 true，但不得跳过事前风险处置。

一次受控启动须独立获得维护者对固定 Image ID、平台 Manifest、风险评审摘要、用途、固定会话方案、时限和回收条件的明确授权；不可由环境变量、单一布尔值、报告 JSON、合并 PR 或任意 CLI 参数自行放行。实际执行入口尚未实现，本次没有签发授权、创建资源或启动 Broker。licenseReviewComplete、imageSecurityVerified、riskAccepted、extensionCompatibilityVerified、runtimeIsolationVerified、startupAdmitted、brokerStarted 全部保持 false；生产发布、再分发、真实设备和写入禁止。PR 仅提交文档评审记录，不修改任何可执行代码或依赖。

## 2026-12-08 · A9-14b3 固定会话离线观察契约候选

入口：[Sparkplug 离线会话契约](../scripts/sparkplug-lab-session.mjs)。

PR #295 经维护者授权 Squash 合入 main `092fffba1fcc76f302b09b63dfa7c73e69e03121`，最终验收 `f164813a9f4812dc11e575b48f6139f071832639` 仅调整风险统计表格排版，Git Tree `bfb5b256d1e0f953bbad86716cc256d889500f8c` 一致；Windows Vite+ 812 格式/624 受检零警告错误、113 份 Markdown、Git 差异检查通过。合并不构成风险接受或启动许可。

A9-14b3 首批新增纯离线固定会话与观察契约：绑定原候选 Image ID、平台 Manifest、已收到的实际风险报告 SHA-256，固定随机会话标识格式、三个角色名称和资源标签、五个主题及 12 项越权观察用例。六阶段记录必须依次为准备、认证、ACL、正常断开、异常断开、回收；校验同一会话、递增累计时刻（120 秒仅为候选预算）、精确资源 ID、内部网络/零发布端口/零卷、正反向认证原因码、五项 SUBACK、固定出生/增量/Will 观察、独立客户端身份、唯一 BAD/null 与旧正常值零交付、逆序容器与同一网络回收。拒绝错代次、顺序、重复 ID、非法身份、额外字段、错误原因码、权限对照缺失、Will 或残留不一致。固定阶段脱敏，不回显外部证据原文。新增 `test:sparkplug:interop` 并接入 ready 与共享配置断言，不设真实运行 CLI。

本模块只验证测试夹具的归一化观察结构及约束，不装配真实 Docker 执行端口，不接收外部报告作为授权，不证明任何字段的现场真实性、实际资源所有权、完整容器隔离、认证 provider 或 Broker 原始 ACK、真实 Will、QoS 0 拒绝原因、观察窗口或 SP-B01～08 已通过。120 秒只是累计证据上限，不是操作超时或真实取消保证。实际 Edge 仍仅回环地址、Gateway 仅 broker-local，客户端固定 Docker 镜像/profile、真实包采集、过期死亡/断线/缺失扩展夹具、按实际台账回收及独立授权仍待实现。成功结果明确保留 startupAdmitted、brokerStarted、runtimeIsolationVerified、protocolInteropVerified=false；风险、许可、生产和设备写入门禁不改变，不创建资源、不启动 Broker、不重建或重扫镜像。固定身份和主题来自当前仓库与已评审报告，未修改既有接口或依赖。

## 2026-12-08 · A9-14b3 客户端固定 Docker profile 与角色凭据挂载候选

PR #296 已经维护者明确授权 Squash 合入 main `71f3a9cc103d9f93bb0b338ffb2d8aa61dfd614c`。最终验收提交 `f6f41f04c9e5fcf0260a99c03bb94e065eaf2507` 仅格式化两份 MJS，Git Tree `0e5d325e3ee6462a89eb87f7be522707bcb3a2df` 与合并树一致。维护者 Windows 离线会话专项 9/9（75.8633ms），共享配置 11 个 TSConfig 消费端、中文文案 661 个文件、Vite+ 814 格式/626 受检零警告错误、113 份 Markdown 与 Git 差异检查通过。该验收不构成实际 Broker 互操作或启动许可。

本批在既有 Edge 会话、SDK 装配及 Gateway MQTT 订阅内部增加显式 `broker-docker`，唯一固定地址为 `mqtt://sparkplug-broker:1883`。旧 `broker-local` 及 Edge 省略 profile 时仍为 `mqtt://127.0.0.1:18884`；其他 profile、任意地址及对象拒绝。不修改通用 Gateway 注册表、协议金样、MQTT 5 固定角色、五主题 SUBACK、观察屏障、Will、无重连及关闭规则。未来独占 internal 网络必须核验 Broker 别名实际归属，固定 DNS 字符串本身不代表安全隔离。

复用原只读挂载契约内部路径与双层 Mounts 核验，新增固定 Edge/Gateway 角色入口，仅允许同一个 Windows 临时租约目录的三份预期文件；拒绝额外字段、访问器、跨租约、角色交换和路径注入。Broker 仍仅可挂载原 credentials.xml；Edge 仅绑定 `/run/secrets/scada_sparkplug_edge_password`，Gateway 仅绑定 `/run/secrets/scada_sparkplug_gateway_password`。两客户端固定只读单文件 bind、rprivate、不自动创建源路径；核对请求 HostConfig.Mounts 与实际 Mounts，兼容原 Docker Desktop 路径映射，仅允许额外 /tmp tmpfs 目标，不接受其他明文口令、XML、重复或未知挂载、可写 bind。路径契约不证明实际 NTFS 权限、同租约文件身份或内容、UID 读取及 tmpfs 参数；真实执行端口仍须调用原租约 assertCurrent 并验证实际隔离、挂载及回收。

不新增第三方依赖、镜像、Compose、真实启动 CLI 或生产配置，不拉取、重建、扫描、创建或启动容器。尚缺实际客户端入口/镜像、固定网络和资源台账、原始 MQTT 包级观察、拒绝原因与观察窗、过期死亡/断线/缺失扩展夹具、风险处置及独立单次授权；SP-B01～08 未关闭，licenseReviewComplete、imageSecurityVerified、riskAccepted、extensionCompatibilityVerified、runtimeIsolationVerified、startupAdmitted、brokerStarted 与 protocolInteropVerified 仍不作通过判断。禁止生产部署、再分发、真实设备与写入。

代码见 [Edge 会话](../apps/mqtt-simulator/src/sparkplug-edge-session.mjs)、[Gateway 订阅](../apps/gateway/src/drivers/mqtt/mqtt-lab-subscription.ts) 和 [角色挂载](../scripts/sparkplug-broker-mount-contract.mjs)。

## 2026-12-08 · A9-14b3 固定客户端会话入口与镜像候选

PR #297 已经维护者授权 Squash 合入 main `ad3436f7ca8f48dfddae93de715cc95df2117a87`，最终验收提交 `ea27255f1aaec2413d48dea67b5ae100fc0cfab9` 的五份文件仅格式化，Git Tree `0fc73793dc242aae6e0f9eeb7868d74c05736534` 与合并树完全一致。Windows Edge 11/11、Gateway Sparkplug MQTT 12/12（含真实 SDK 测试对端）、角色挂载 15/15，合计 38/38；Gateway TypeScript、共享配置 11 个 TSConfig 消费端、中文 662 文件、Vite+ 815 格式/627 受检零警告错误、113 份 Markdown 和 Git 差异检查通过。

本批新增两个独立内部进程入口和共享有限会话候选：参数严格限定角色、固定确认、32 位小写十六进制会话及 graceful/will 模式；默认命令缺少确认即退出 1，先收到当前会话 start 确认才读取固定角色口令文件，检查非符号链接打开、普通文件、43 字节及字符集，不读环境变量或任意路径，不回显口令。私有 stdin 控制只接受当前会话、角色和阶段的精确字节，支持分片但拒绝提前、错代、重复、额外字节和 EOF；stdout 仅输出固定阶段 JSON 记录。Edge 复用固定发布生命周期，出生和增量均需外层观察确认；Gateway 复用只读订阅和接收门禁，严格正向顺序 NBIRTH、DBIRTH、DDATA，will 模式额外 NDEATH；核对 QoS/retain、21/22 GOOD 和唯一 BAD/null 样本，拒绝额外报文及失效会话，收到 close 确认并完成资源关闭才输出 complete。

在既有 MQTT Dockerfile 中复用 simulator-runtime 与 gateway 固定依赖层新增 `sparkplug-edge`、`sparkplug-gateway` 构建目标，默认 CMD 不携带内部确认；原最终 multiprotocol-gateway 目标、已有 Compose、原 MQTT 实验入口、固定基础镜像摘要、用户和锁文件保持不变。新增 `test:sparkplug:client` 离线测试接入 ready 与共享配置断言，扩展现有 `test:mqtt:docker:config` 静态用例；不新增第三方依赖或公开 Sparkplug 启动命令。

30 秒为本批选择的候选进程协作取消预算，不保证强制终止或已回收全部资源；控制确认和本端 complete 不证明外部观察真实性、实际 Will 来源、无死亡观察窗口、ACL 或认证原因码。实际镜像构建及身份、UID/NTFS 读取、独占网络与资源台账、宿主硬截止和管道监督、原始 MQTT 包级证据、负向对照、风险处置及独立单次启动授权均待完成。未启动 Broker、未创建任何容器或网络、未重建或重扫 Broker 镜像；SP-B01～08 保持未关闭，startupAdmitted、protocolInteropVerified、brokerStarted、riskAccepted 等运行及安全标志仍不得置 true，禁止生产、再分发和真实设备写入。

## 2026-12-08 · A9-14b3 客户端镜像构建与固定身份取证候选

PR #298 经维护者明确授权 Squash 合入 main `4be7245d18169095032ca948d3da1fbbebe655b0`，最终验收提交 `166f30200a9214ac14678637140da419475c9e09` 与合并 Git Tree `72e8374fb04817ef0ea9eeb2780279d7475f23e3` 完全一致。维护者 Windows 增量 Sparkplug 客户端 9/9，Vite+ 819 个格式文件、631 个受检文件零警告、Lint 或类型错误；此前两处方法绑定警告已关闭。首次验收 Docker 静态配置 7/7、共享配置 11 个消费端、中文 666 文件、Markdown 113 份。合并不构成运行或风险授权。

新增固定 Windows 显式构建入口 `pnpm run sparkplug:client:build --confirm-build-sparkplug-clients`。复用本机 Docker Desktop Runner 和既有 `Dockerfile.mqtt-lab` 的两个固定目标；从当前 Git HEAD 生成独立归档与临时上下文，不复制未提交工作区或未跟踪文件，记录提交、归档 Dockerfile 与锁文件 SHA-256。固定 linux/amd64、default builder、两角色及来源标签、--load，不使用可变名称、不上传；本批选择每个构建 600 秒预算，构建网络使用 default 以满足既有固定工具链及冻结依赖安装，缺失的固定基础镜像或依赖可能联网获取。Git 与 tar 须在本机 PATH 可用。请独占本机 Docker；超时不证明后台构建已强制终止。

同次 iidfile、metadata-file 与本地 inspect 绑定，传统存储使用配置摘要，containerd 存储使用目标描述符并允许真实缺省配置摘要；校验平台、层摘要结构、UID/GID、目录、角色与提交标签、默认 CMD/入口、环境白名单、无卷/端口/健康检查。失败不输出成功报告，回收临时源码与元数据，已构建镜像保留，不删除镜像或全局缓存。候选输出 `SPARKPLUG_CLIENT_CANDIDATES_BUILT` 及两种身份、镜像与来源信息。默认命令静态检查不证明实际运行拒绝、独立平台 manifest/配置摘要、固定基础层、完整内容或供应链安全；不得把标签当作签名。未改现有 Dockerfile、Compose、依赖、协议或业务逻辑。

本批仅构建候选，不执行 Docker run/create/start 或 Compose up，不启动 Broker 或客户端，不建立实验运行网络、不创建口令、不重建或重扫 Broker。实际镜像与平台身份取证、UID/NTFS 凭据读取、独占网络、资源回收、宿主监督和真实包级观察仍待验证；SP-B01～08 不关闭，风险接受、完整许可、镜像安全、扩展兼容、运行隔离、互操作、启动准入及生产设备写入均保持拒绝。
