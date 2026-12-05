# MQTT 实验 Broker 镜像风险评审

- 日期：2026-12-05
- 阶段：A9-06b2a 审核机制实测；A9-06b2b 风险待处置；A9-06b2c 真实 ACL 待验收
- 关联：[ADR-0079](adr/0079-mqtt-readonly-adapter-poc.md)、[工业安全准入](GATEWAY_RELEASE_ADMISSION_REVIEW.md)
- 结论：22 项固定本地实验镜像登记风险已接受，来源与 SPDX 取证已实际完成；仅固定镜像及显式单次隔离会话允许进入真实运行前置核验。生产及分发准入不变。

## 实测证据

维护者 Windows 在 f6dd0d07 的本地格式化工作区执行审核，随后推送仅格式化提交 963738ef。替身专项 8/8（72.6313ms）、共享配置 11 个消费端、中文文案 522 文件、Vite+ 490 个受检文件零警告错误、文档 107 份和 Git 差异检查通过。Docker Scout v1.28.0（cfd5fa8a65edd1216b4a46e6797f1831dc40ae73）实际分析 linux/amd64、44 个软件包、13 MB，报告 6 个组件 22 项漏洞（0 critical、14 high、7 medium、0 low、1 unspecified），退出码 2，原门禁正确阻断。未取得精确扫描起止时间。

- 官方镜像：eclipse-mosquitto:2.1.4-alpine
- 固定索引：sha256:fa12172a051310efe5bcb7a6a11b77bd5faacb82cbacd7742aa758bf024fd8e4
- 固定平台清单：sha256:339bc867f81aff6a22c106563858b2b52612b38e4aa783d8a8e018202168d984

## 漏洞登记

下表依据维护者实际扫描报告；修复下限不代表 Alpine 当前仓库已有可安装版本，也不代表已独立评估漏洞可达性。

| 组件及扫描版本     | CVE             | 报告严重性  | 报告修复版本 |
| ------------------ | --------------- | ----------- | ------------ |
| openssl 3.5.9-r0   | CVE-2026-95691  | HIGH        | 3.5.9-r1     |
| openssl 3.5.9-r0   | CVE-2026-107493 | HIGH        | 3.5.9-r2     |
| openssl 3.5.9-r0   | CVE-2026-95692  | HIGH        | 3.5.9-r1     |
| openssl 3.5.9-r0   | CVE-2026-88823  | HIGH        | 3.5.9-r1     |
| openssl 3.5.9-r0   | CVE-2026-84786  | HIGH        | 3.5.10-r0    |
| openssl 3.5.9-r0   | CVE-2026-124709 | HIGH        | 3.5.9-r2     |
| openssl 3.5.9-r0   | CVE-2026-121482 | HIGH        | 3.5.10-r0    |
| openssl 3.5.9-r0   | CVE-2026-107496 | HIGH        | 3.5.9-r1     |
| openssl 3.5.9-r0   | CVE-2026-107494 | HIGH        | 3.5.10-r0    |
| openssl 3.5.9-r0   | CVE-2026-88822  | MEDIUM      | 3.5.9-r1     |
| openssl 3.5.9-r0   | CVE-2026-84785  | MEDIUM      | 3.5.10-r0    |
| openssl 3.5.9-r0   | CVE-2026-120666 | UNSPECIFIED | 3.5.10-r0    |
| cjson 1.7.19-r1    | CVE-2026-67215  | HIGH        | 尚无         |
| cjson 1.7.19-r1    | CVE-2026-67216  | HIGH        | 尚无         |
| cjson 1.7.19-r1    | CVE-2026-67217  | MEDIUM      | 尚无         |
| cjson 1.7.19-r1    | CVE-2026-16554  | MEDIUM      | 尚无         |
| musl 1.2.6-r3      | CVE-2026-107891 | HIGH        | 1.2.6-r6     |
| busybox 1.37.0-r31 | CVE-2026-140044 | HIGH        | 1.38.0-r9    |
| sqlite 3.53.4-r0   | CVE-2026-119586 | HIGH        | 尚无         |
| gnutls 3.8.13-r0   | CVE-2026-127231 | MEDIUM      | 3.8.14-r0    |
| gnutls 3.8.13-r0   | CVE-2026-127040 | MEDIUM      | 3.8.14-r0    |
| gnutls 3.8.13-r0   | CVE-2026-127039 | MEDIUM      | 3.8.14-r0    |

17 项有报告修复版本，5 项暂无。不得直接删除运行库或插件、无条件升级、修改扫描过滤器或宣告风险不可达。

## 实验和生产分离

- Gateway 是外部 Broker 的 MQTT 只读客户端；本实验 Dockerfile 不纳入生产部署、生产镜像或发布物。现场可提供独立 Broker，仍须经过具体部署的身份、TLS、Topic 授权及安全准入；不承诺已支持任意现场配置。
- 保留现有固定摘要、完整扫描、退出码 2 和启动阻断。维护者同意继续驱动开发不等于批准使用存在已知漏洞的 Broker。本次无漏洞豁免，不创建或启动 Broker。
- 阻断期间可独立实现帧解析、序号、队列、生命周期及无网络测试；替身测试不能替代真实 ACL 或协议验证。
- 真实实验首选重新核查已修复且来源可信的固定镜像，或独立评审专用测试 Broker。若考虑有剩余漏洞的实验镜像，必须另行记录各项风险、可达性、缓解措施、责任人、到期时间及维护者明确授权，限定固定摘要和单次非生产实验；不得自动豁免。扫描失败、镜像身份不明、隔离未核验或外部连接未经许可仍拒绝。
- 真实实验须核验 internal 网络、无宿主端口、非 root、只读根文件系统、固定 tmpfs、独立临时凭据、无 Docker Socket/生产数据/宿主可写挂载、最小权限、有界资源及回收。实际 SBOM 和第三方许可仍待审阅。
- 项目不自行维护第三方 Broker、操作系统或安全库的长期补丁分支。生产 Gateway 依赖及镜像仍须独立严格审查，工业写入、生产可信上行与真实设备准入不因本次调整开放。

## 下一步

先实施 A9-06c 无网络接收契约和驱动生命周期；独立 Broker 风险评审通过后再完成 A9-06b2c 真实 ACL、A9-06d 三容器及 A9-06e 多协议联合验收。A9-07 生产可信身份及准入仍须按 ADR-0075 独立授权。

## 2026-12-05 · 维护者确认暂缓非生产漏洞修复

维护者明确要求不涉及实际部署的漏洞先不用解决。仅供开发测试且不进入生产制品、不会影响开发主机、凭据或正式构建产物的第三方组件，保留风险证据，暂缓专门修复和重复扫描。当前实验 Broker 的 22 项漏洞保留未关闭，不自建第三方补丁，不将镜像漏洞清零列为开发前置。现有镜像及审核退出码不变，未授权启动已知有漏洞的镜像；真实 ACL 仍须取得隔离与权限证据，可另选可信实验 Broker。生产依赖、部署镜像、实际设备权限及可信上行仍严格审查。

### 2026-12-05 · A9-06d2c2 容器挂载实机关闭与 Broker 独立准入核查

维护者 Windows 从 15790b5e 快进至 08967140 后，实际挂载专项 9/9（324.2909ms），0 失败/取消/跳过；共享配置 11 个 TSConfig 消费端、中文 558 文件、Vite+ 706 个格式文件及 524 个受检文件零警告/Lint/类型错误、Markdown 109 份与 Git 差异检查通过。随后格式化提交 0f99c08cb0e9d109f87c74b6eaaf1d68c313ef8f 已推送且核对远端一致，仅涉及挂载源码及测试两文件。实际 docker:mqtt:lab:mount --confirm-mount-probe 输出 DOCKER_MOUNT_PASS、probeCount=4、roleReadsVerified=6、clientImagesVerified=3、brokerUidSimulated=true、roleIsolationVerified=true、resourcesReclaimed=true、secretsReclaimed=true、brokerStarted=false、startupAdmitted=false，退出码 0。关闭 A9-06d2c2 主机随机凭据及实际 Docker 挂载读取专项；Broker 身份模拟不是实际 Mosquitto 读取、风险准入或协议证据。无需重复前序专项。

下一批独立启动准入首先固定当前待审核的本地 Broker Image ID：复用 Windows 本机 Docker Desktop 连接边界与既有固定官方镜像索引/AMD64 平台摘要，仅执行本机架构和本地 adui-scada-mqtt-lab/broker:local 的 image inspect，核验精确标签、镜像 ID、Linux AMD64、1883:1883、Dockerfile 固定入口、空命令及根文件系统层摘要形状。只输出受控字段，不输出原始 inspect、环境变量、凭据或异常。标签与配置匹配只表示本地身份取证，不能证明基础镜像来源、构建产物可信或当前漏洞数；原 22 项为 2026-12-05 历史风险登记。独立核查成功取证仍输出 ADMISSION_BLOCKED、退出码 2，查询或证据不符退出码 1。固定阻断原因是已登记漏洞、实际构建来源未确认、SBOM/第三方许可证未审阅、单次实验批准未取得、启动门禁关闭。新增无参数固定拒绝函数，供后续真实装配使用，目前不接通实际运行端口，不提供放行或启动入口。维护者继续开发的授权不是风险豁免。若后续使用剩余风险镜像，须按已登记要求完成逐项可达性与缓解、责任人、到期时间及明确单次授权，并绑定实际构建 Image ID、来源摘要及实验范围；否则继续拒绝。当前不要求重复扫描、不改变 Compose、镜像、依赖、锁文件、生产门禁或风险记录。

### 2026-12-05 · Broker 实际身份核查完成与非生产风险接受

维护者 Windows 从 0f99c08c 快进至 776da044，实际准入专项 7/7（119.3562ms），零失败/取消/跳过；共享配置 11 个 TSConfig 消费端、中文 560 文件、Vite+ 708 个格式文件及 526 个受检文件零警告/Lint/类型错误、109 份 Markdown 与 Git 差异检查通过。随后格式化提交 17cb457a1d190adec61b033494151f47f7556387 已推送，远端核对一致。实际 `docker:mqtt:lab:admission --confirm-admission-review` 输出 ADMISSION_BLOCKED，localImageId=sha256:f1aaf11dabef92f8719302e4fedfff6eb85a497ef98740638f87ddf9e2323b42，localIdentityVerified=true、registeredRiskCount=22、buildProvenanceVerified=false、sbomLicenseReviewed=false、scanPerformed=false、brokerStarted=false、startupAdmitted=false，退出码 2 符合原固定拒绝预期。本地身份取证完成，不是来源或启动证明。

维护者（adui-dev）在本次验收后明确决定：“不用修复非生产漏洞，视为已接受风险”。当前 22 项历史登记漏洞（14 HIGH、7 MEDIUM、1 UNSPECIFIED）改为已接受的剩余风险，不删除 CVE 记录、不宣称已修复或不可达、不要求为本次隔离实验专项修复或重复漏洞扫描。为限制授权范围，将接受记录绑定到上述实际本地 Broker Image ID、既有固定官方索引与 Linux AMD64 清单、当前非生产 MQTT 隔离实验阶段；镜像 ID 变化或本阶段结束后不自动继承，不将其扩展至其他镜像、未登记的新漏洞或生产依赖。未指定具体日历到期日，采用实验阶段结束或镜像变化作为范围终止条件。逐项可达性未证实，不据此宣称漏洞不存在。既有 internal 网络、无宿主端口、非 root、只读根文件系统、资源预算、独立临时凭据及回收约束继续生效；正式生产/发布安全门禁和设备写入限制不变。

最小修改既有独立准入核查及其测试：匹配接受记录的 Image ID 时输出 riskAccepted=true、acceptedRiskCount=22、riskAcceptanceImageId，不再列出 KNOWN_VULNERABILITIES；其他合法但不同的 Image ID 输出 riskAccepted=false、acceptedRiskCount=0、RISK_ACCEPTANCE_IMAGE_MISMATCH。实际构建来源、SBOM/第三方许可证、独立单次实验启动授权及实际启动门禁仍未通过；保持 ADMISSION_BLOCKED、退出码 2 与无参数固定启动拒绝。不再就已接受的 22 项要求重复风险审批；实际运行仍须受控单次授权并完成独立安全前提，不把风险接受等同启动许可。本次不运行 Broker、不修改 Compose、镜像、依赖或锁文件。

### 2026-12-05 · 非生产风险接受实机关闭与镜像来源及许可证集中取证

维护者 Windows 从 17cb457a 快进至 a5e8219a 后，准入 8/8（75.0435ms），零失败、取消、跳过；Vite+ 708 个格式文件/526 个受检文件零警告、Lint 或类型错误，109 份 Markdown 及 Git 差异通过。纯格式提交 c70aa60df90f3e8477b83c9bff2940614db70bcc 已推送且核对一致；本批不重复已接受的 22 项历史漏洞修复、CVEs 扫描或风险审批，不重复前序 NTFS 与挂载实机验收。

剩余来源和许可证证据一次集中取证：新增只读 `docker:mqtt:lab:source --confirm-source-evidence`，复用 Windows 本机 Docker Desktop 连接及既有准入身份核查，绑定已接受风险的实际本地 Image ID 与固定上游 Linux AMD64 平台清单。以 Buildx `imagetools inspect --format "{{json .Image}}"` 获取固定清单的公开镜像配置，核对实际本地 rootfs DiffID 完整基础层前缀及恰好三个附加层（与 Dockerfile 三次 COPY 结构一致）；不宣称已核对三层内容或取得签名构建证明。用 Docker Scout `sbom --format spdx --platform linux/amd64 local://<固定 Image ID>` 取得本地软件清单，不执行 cves、不构建、不拉取镜像、不创建或启动容器。输出 SBOM 原始 UTF-8 文本 SHA-256、SPDX 版本、包名/版本及声明和结论许可证，缺失与 NOASSERTION/NONE 不伪造许可证。仅输出受限字段，不输出完整 inspect、环境变量、文件路径或原始异常。固定上游注册表元数据查询需要网络；SBOM 本地镜像 ID 解析和实际 1 MiB 输出上限兼容性待实机。`SOURCE_EVIDENCE_COLLECTED` 退出 0 仅表示取证完成，不是完整构建来源或许可证审阅证明，仍保持 buildProvenanceVerified=false、sbomLicenseReviewed=false、scanPerformed=false、brokerStarted=false、startupAdmitted=false。下一步依据实际层证据、已知构建记录及 SPDX 清单集中评审，并进入受控 Broker 启动及真实 ACL，不为已接受漏洞重新开设专项。

依据：[Docker Buildx 镜像配置查询](https://docs.docker.com/reference/cli/docker/buildx/imagetools/inspect/) 和 [Docker Scout SBOM](https://docs.docker.com/reference/cli/docker/scout/sbom/)。

### 2026-12-05 · 来源取证关闭及真实 MQTT 单次隔离会话候选

维护者 Windows 在 50977268 上实际镜像取证专项 4/4、共享配置 11 个 TSConfig 消费端、中文 562 文件、Vite+ 710 个格式文件及 528 个受检文件零警告/Lint/类型错误、109 份 Markdown 与 Git 差异通过；纯格式提交 0771aa88ab2ff03f71ca82404659dfa7f8333ed0 已推送且远端核对一致。真实 `docker:mqtt:lab:source --confirm-source-evidence` 输出 SOURCE_EVIDENCE_COLLECTED、基础层 3/3 一致、额外层 3、SPDX-2.3、53 条软件包记录（名称及版本去重 45）、3 条许可证声明缺失，退出码 0。固定本地镜像仍为 sha256:f1aaf11dabef92f8719302e4fedfff6eb85a497ef98740638f87ddf9e2323b42。取证并非完整签名构建证明；22 项已接受的非生产漏洞保持原决策，不重复扫描、修复或审批。

对本机非生产、非分发实验审阅原 SPDX 清单：缺失项为自有实验镜像标识、tzdata 2026f-r0、mosquitto 2.1.4。自有镜像不是新的第三方软件包，仓库暂未选择项目许可证，不代替维护者选择。Alpine tzdata 公开包声明 Public-Domain；Mosquitto 上游项目公开声明 EPL-2.0 或 EDL-1.0（BSD-3-Clause），但未取得该固定版本完整随附许可文本。其余声明保留原样；GPL/LGPL/MPL 等对外分发义务、完整许可证文本和生产供应链审查留待独立发布准入。本机隔离实验不再因原清单的 NOASSERTION 字段本身重复取证。参考 [Alpine 软件包](https://pkgs.alpinelinux.org/packages?name=tzdata)、[Mosquitto 上游许可](https://github.com/eclipse-mosquitto/mosquitto/blob/master/LICENSE.txt)。此结论不改变生产发布门禁，不宣告完整分发合规。

新增 `docker:mqtt:lab:run --confirm-mqtt-session`，仅 Windows 本机 Docker Desktop，单次明确调用且固定已接受的 Image ID、AMD64 清单；复用原会话核心、实际 NTFS 秘密租约、只读预检及独立随机项目资源准备/运行核验。原 Compose 文件及普通核查继续默认拒绝；新会话仅临时生成固定 Broker entrypoint JSON 覆盖，实际规范化模型除该固定入口外仍完全相等，创建前核对本地镜像 ID，创建后核对容器/网络/挂载/运行用户/资源预算/入口。停止态容器逐个复制三份固定非秘密配置并与本轮已审核仓库 Blob 的 SHA-256 对照，再次核验停止态；任何不一致禁止启动。按确切 ID 依次启动 Broker、固定 IPv4 监听就绪探针、真实 ACL 探针及退出移除、Publisher、Gateway；必须通过原 ACL 证据校验和十八批/72 个样本逐批外部校验；正常停止及精确回收本次资源和凭据，真实会话清理不使用强制移除。未改变镜像、Compose 原文件、依赖、锁文件、生产安全准入，不连接真实设备或开放设备写入。普通只读 admission 仍返回 ADMISSION_BLOCKED，不能用该核查或原 Compose 直接启动；仅此单次显式运行路径可在完成各项前置证据后启动。Ctrl+C 或宿主进程强制终止的实际回收尚未验收，残留需按现有精确资源规则处理，不自动接管或强制清理未知资源。

### 2026-12-05 · A9-06d3 真实 MQTT 联调通过与 A9-06e 联合采集候选

维护者在 5ba457db7978cb109353eb219369d4fe7ac18c17 上实际执行固定隔离会话，取得 SESSION_PASS、三份 Broker 配置证据、真实 ACL 通过、18 批/72 样本、三种液位质量、资源和凭据回收，退出 0。固定接受的 Broker Image ID 未变化，22 项非生产风险继续按原决策管理，不重复修复、扫描或审批。不将本机真实实验成功视为生产启动、对外分发、完整构建来源证明或现场准入。三协议联合装配候选尚未接通真实联合 Docker 编排，仍须独立验证该编排的隔离、ACL、退出及回收。
