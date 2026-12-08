# Sparkplug 独立实验 JRE 风险登记与生产边界

- 日期：2026-12-07
- 关联：[ADR-0081](adr/0081-sparkplug-independent-broker-lab.md)、[既有 MQTT 实验风险评审](MQTT_LAB_IMAGE_RISK_REVIEW.md)、[生产发布准入](GATEWAY_RELEASE_ADMISSION_REVIEW.md)
- 结论：扫描完成且报告存在漏洞；维护者要求不涉及生产部署的漏洞不必修复。暂缓第三方实验基线漏洞专项修复，不构成运行许可或生产安全通过。

## 1. 实际扫描身份

维护者 Windows PR #283 实际 Docker Scout 扫描日志，原上传文本字节 SHA-256 为 `38552c6a90a833498432a0e92e42c795dc3908541170203a5d5ca0364bd5f955`。日志没有保留扫描器版本或精确扫描起止时间，不补造。扫描结果绑定以下固定基线，不代表其他平台、新版本或未来组合镜像。

- 镜像：`docker.io/library/eclipse-temurin:21-jre-noble@sha256:d093fd300f28471656f523ae8ea59860c29d437a82f5cfba02a102d1b316f6b4`
- 平台：linux/amd64
- 平台清单：`sha256:540a2213eec76caba2ed5ec727034267a0537c98e94d0d469003f5db909fee72`
- 配置摘要：`sha256:c0354c31371187cc74d3db319eb0d02e4fe5e748a5a680baab9897e1b9e47762`
- 层数：5；扫描器报告大小 100 MB；197 个软件包、40 个受影响组件、260 项发现（CRITICAL 0、HIGH 4、MEDIUM 213、LOW 43）。
- `SPARKPLUG_JRE_PLATFORM_VERIFIED` 后得到 `JRE_SCAN_FINDINGS`，实际退出码 2。imageSecurityVerified=false、startupAdmitted=false、brokerStarted=false。

## 2. 范围与治理决定

2026-12-07 维护者明确提出“不覆盖生产部署的漏洞，不用修复”。沿用已有非生产漏洞治理边界：仅当第三方组件明确不进入生产依赖、部署镜像、发布制品和正式构建链，且风险不会影响开发主机、正式凭据及其他环境时，不以漏洞清零为研发前置，不要求逐项制作第三方补丁、仅为清零而换 JRE 或对同一固定历史报告重复扫描。保留原报告及退出码，未逐项证明可达性，不宣称发现已修复、不可利用或已经全部接受运行风险。此决定仅为当前实验基线的条件性修复延期，尚无构建后实际 Broker Image ID，不沿用旧 Mosquitto 的固定镜像风险接受。

本轮核对实际仓库 deploy/docker 下的 Dockerfile.server、Dockerfile.web、Dockerfile.demo、compose.yaml、compose.business.yaml、compose.business-keycloak.yaml，没有 HiveMQ 或 Temurin 的直接运行装配引用，Sparkplug 尚无 Dockerfile 或 Compose 启动入口。但根 .dockerignore 当前未排除 .artifacts/，Server/Web 构建阶段存在 COPY . .；仅凭 Git 忽略不能证明本地 ZIP 不进入 Docker 构建上下文。后续镜像装配批次须先补齐构建上下文排除，并核实正式镜像、发布制品和 CI 输入隔离；现阶段不能声称生产制品隔离已实际验收。此隔离缺口是生产相关待办，不属于暂缓的第三方漏洞修复。当前只更新文档，不调整构建配置或准入代码。

真实运行仍必须绑定实际构建 Image ID、固定输入、完整 SBOM/许可、实际隔离和明确单次实验授权；独立 internal 网络、无宿主发布端口、禁止外网/真实设备/生产数据、非 root、只读根、无 Docker Socket 或宿主可写挂载、短命凭据、有限资源及完整回收不得降低。风险可能跨越实验边界、部署/构建链发生改变、镜像身份变化或发现未登记新风险时，按实际情况重新评估；生产安全及工业写入门禁不变。扫描失败仍拒绝，保留退出码 2，不把已知发现改成扫描通过。

## 3. 高危发现及报告边界

- openssl 3.0.13-0ubuntu3.9：CVE-2026-84782（报告修复下限 3.0.13-0ubuntu3.16）、CVE-2026-45447（3.0.13-0ubuntu3.11）。
- brotli 1.1.0-2build2：CVE-2026-111497，扫描器标记 CISA KEV，CVSS 9.8，报告修复下限 1.1.0-2ubuntu0.1；实际利用条件、JNI/运行路径及开发主机影响未审定。
- apt 2.8.3：CVE-2026-109518，报告修复下限 2.8.4ubuntu0.1。

以上为实际扫描报告的标注，不是对 CVE 公告、实际可达性、当前修复仓库或利用状态的独立核实。禁止因组件只用于实验而自动忽略可能危及宿主的风险。

## 4. 完整发现编号登记

按上传报告的软件包、版本及严重性保留全部 260 个 CVE 编号，分组计数与报告一致；CRITICAL 无。原报告的修复版本和 CVSS 细项仍以原上传日志为准。

- openssl@3.0.13-0ubuntu3.9：HIGH（2）CVE-2026-84782、CVE-2026-45447；MEDIUM（10）CVE-2026-95690、CVE-2026-84786、CVE-2026-63076、CVE-2026-63072、CVE-2026-45445、CVE-2026-34182、CVE-2026-121482、CVE-2026-121481、CVE-2026-107496、CVE-2026-107493；LOW（15）CVE-2026-9076、CVE-2026-77696、CVE-2026-75806、CVE-2026-75805、CVE-2026-75803、CVE-2026-7383、CVE-2026-63074、CVE-2026-54874、CVE-2026-54872、CVE-2026-45446、CVE-2026-42770、CVE-2026-42767、CVE-2026-42766、CVE-2026-35189、CVE-2026-34180。
- brotli@1.1.0-2build2：HIGH（1）CVE-2026-111497。
- apt@2.8.3：HIGH（1）CVE-2026-109518。
- expat@2.6.1-2ubuntu0.4：MEDIUM（36）CVE-2026-118370、CVE-2026-76957、CVE-2026-45186、CVE-2026-117610、CVE-2026-113351、CVE-2026-56405、CVE-2026-56404、CVE-2026-56403、CVE-2026-56132、CVE-2026-56412、CVE-2026-50219、CVE-2026-32778、CVE-2026-32777、CVE-2026-32776、CVE-2025-66382、CVE-2026-93990、CVE-2026-77214、CVE-2026-76641、CVE-2026-72522、CVE-2026-66046、CVE-2026-56411、CVE-2026-56410、CVE-2026-56409、CVE-2026-56408、CVE-2026-56407、CVE-2026-56406、CVE-2026-56131、CVE-2026-41080、CVE-2026-139881、CVE-2026-137992、CVE-2026-134703、CVE-2026-128241、CVE-2026-124317、CVE-2026-115506、CVE-2026-102633、CVE-2025-59375。
- glibc@2.39-0ubuntu8.7：MEDIUM（25）CVE-2026-97399、CVE-2026-95818、CVE-2026-86805、CVE-2026-8674、CVE-2026-84243、CVE-2026-80489、CVE-2026-77117、CVE-2026-6791、CVE-2026-6368、CVE-2026-6238、CVE-2026-5928、CVE-2026-5450、CVE-2026-5435、CVE-2026-4438、CVE-2026-4437、CVE-2026-4046、CVE-2026-19542、CVE-2026-19499、CVE-2026-18374、CVE-2026-126765、CVE-2026-124024、CVE-2026-121758、CVE-2026-121757、CVE-2026-115819、CVE-2026-100290。
- gnutls28@3.8.3-1.1ubuntu3.5：MEDIUM（21）CVE-2026-42010、CVE-2026-33845、CVE-2026-3833、CVE-2026-95210、CVE-2026-95209、CVE-2026-95184、CVE-2026-88648、CVE-2026-88647、CVE-2026-67693、CVE-2026-5419、CVE-2026-5260、CVE-2026-42015、CVE-2026-42014、CVE-2026-42013、CVE-2026-42012、CVE-2026-42011、CVE-2026-42009、CVE-2026-3832、CVE-2026-33846、CVE-2026-127040、CVE-2026-127039。
- krb5@1.20.1-6ubuntu2.6：MEDIUM（21）CVE-2026-40356、CVE-2026-40355、CVE-2026-71200、CVE-2026-71199、CVE-2026-119079、CVE-2026-11850、CVE-2026-118380、CVE-2026-112323、CVE-2026-112322、CVE-2026-112321、CVE-2026-112320、CVE-2026-112319、CVE-2026-112318、CVE-2026-112317、CVE-2026-112316、CVE-2026-112315、CVE-2026-112314、CVE-2026-107884、CVE-2026-107778、CVE-2026-107708、CVE-2026-107364。
- perl@5.38.2-3.2ubuntu0.2：MEDIUM（16）CVE-2026-8376、CVE-2026-42496、CVE-2026-13221、CVE-2026-57432、CVE-2026-9538、CVE-2026-42497、CVE-2026-82560、CVE-2026-7017、CVE-2026-57433、CVE-2026-48962、CVE-2026-48959、CVE-2026-40558、CVE-2026-19487、CVE-2026-15534、CVE-2026-12087、CVE-2025-15649。
- sqlite3@3.45.1-1ubuntu2.5：MEDIUM（15）CVE-2026-119377、CVE-2026-50813、CVE-2026-50812、CVE-2026-39113、CVE-2026-119591、CVE-2026-119379、CVE-2026-119378、CVE-2026-119376、CVE-2026-119375、CVE-2026-119374、CVE-2026-119373、CVE-2026-119372、CVE-2026-119371、CVE-2026-11824、CVE-2026-11822。
- curl@8.5.0-2ubuntu10.9：MEDIUM（7）CVE-2026-8927、CVE-2026-8925、CVE-2026-82209、CVE-2026-80230、CVE-2026-18924、CVE-2026-13608、CVE-2026-11856；LOW（15）CVE-2026-9547、CVE-2026-94266、CVE-2026-92391、CVE-2026-92389、CVE-2026-92388、CVE-2026-8932、CVE-2026-8924、CVE-2026-87864、CVE-2026-87863、CVE-2026-87862、CVE-2026-86414、CVE-2026-86409、CVE-2026-8458、CVE-2026-8286、CVE-2026-10536。
- pcre2@10.42-4ubuntu2.1：MEDIUM（7）CVE-2026-89161、CVE-2026-89157、CVE-2026-89160、CVE-2026-89158、CVE-2026-89156、CVE-2026-86145、CVE-2026-103111。
- util-linux@2.39.3-9ubuntu6.5：MEDIUM（7）CVE-2026-13595、CVE-2026-76642、CVE-2026-53615、CVE-2026-53614、CVE-2026-53613、CVE-2026-53612、CVE-2026-27456。
- wget@1.21.4-1ubuntu4.1：MEDIUM（6）CVE-2026-58472、CVE-2026-58471、CVE-2021-31879、CVE-2026-58470、CVE-2026-58469、CVE-2026-15146；LOW（2）CVE-2026-16599、CVE-2024-10524。
- gcc-14@14.2.0-4ubuntu2~24.04.1：MEDIUM（6）CVE-2026-125709、CVE-2026-115456、CVE-2026-115455、CVE-2026-114691、CVE-2026-114690、CVE-2026-102010。
- libssh@0.10.6-2ubuntu0.4：MEDIUM（6）CVE-2026-59850、CVE-2026-59847、CVE-2026-59845、CVE-2026-59848、CVE-2026-59846、CVE-2026-59843。
- systemd@255.4-1ubuntu8.15：MEDIUM（4）CVE-2026-40226、CVE-2026-16742、CVE-2026-15059、CVE-2026-121876；LOW（1）CVE-2026-40228。
- tar@1.35+dfsg-3build1：MEDIUM（4）CVE-2026-5704、CVE-2026-18508、CVE-2026-18477、CVE-2025-45582。
- dash@0.5.12-6ubuntu5：MEDIUM（2）CVE-2026-102474、CVE-2026-102473。
- dpkg@1.22.6ubuntu6.5：MEDIUM（2）CVE-2026-91094、CVE-2026-2219。
- gzip@1.12-1ubuntu3.1：MEDIUM（2）CVE-2026-41992、CVE-2026-41991。
- p11-kit@0.25.3-4ubuntu2.1：MEDIUM（2）CVE-2026-18938、CVE-2026-13757。
- rtmpdump@2.4+20151223.gitfa8646d.1-2build7：MEDIUM（2）CVE-2026-112061、CVE-2026-112060。
- zlib@1:1.3.dfsg-3.1ubuntu2.1：MEDIUM（1）CVE-2026-85091；LOW（1）CVE-2026-27171。
- libgcrypt20@1.10.3-2build1：MEDIUM（1）CVE-2026-41989；LOW（1）CVE-2024-2236。
- libpng1.6@1.6.43-5ubuntu0.6：MEDIUM（1）CVE-2026-46675。
- libzstd@1.5.5+dfsg2-2build1.1：MEDIUM（1）CVE-2026-124851。
- freetype@2.13.2+dfsg-1ubuntu0.1：MEDIUM（1）CVE-2026-95512。
- attr@1:2.5.2-1build1.1：MEDIUM（1）CVE-2026-54371。
- libcap2@1:2.66-5ubuntu2.2：MEDIUM（1）CVE-2026-4878。
- cyrus-sasl2@2.1.28+dfsg1-5ubuntu3.1：MEDIUM（1）CVE-2026-107161。
- pam@1.5.3-5ubuntu5.5：MEDIUM（1）CVE-2026-54411。
- diffutils@1:3.10-1build1：MEDIUM（1）CVE-2026-53910。
- nghttp2@1.59.0-1ubuntu0.3：MEDIUM（1）CVE-2026-58055。
- sed@4.9-2build1：MEDIUM（1）CVE-2026-5958。
- ncurses@6.4+20240113-1ubuntu2：LOW（2）CVE-2025-69720、CVE-2025-6141。
- gnupg2@2.4.4-2ubuntu17.4：LOW（2）CVE-2026-57062、CVE-2026-105712。
- xz-utils@5.6.1+really5.4.5-1ubuntu0.2：LOW（1）CVE-2026-34743。
- shadow@1:4.13+dfsg1-4ubuntu3.2：LOW（1）CVE-2024-56433。
- coreutils@9.4-3ubuntu6.2：LOW（1）CVE-2025-5278。
- bzip2@1.0.8-5.1build0.1：LOW（1）CVE-2026-42250。

## 5. 下一阶段

不再围绕本次固定 JRE 的 260 项发现进行无关的清零开发。继续固定归档内容、XSD、SBOM/许可、构建输入隔离和受控镜像装配。未启动 Broker、未连接真实设备，未完成 SP-B01～08；单次实际运行许可须独立核实，不以本记录代替。

## 2026-12-08 · A9-14b2 固定 XSD 实测关闭与组件级许可证据候选

PR #286 固定 Broker XSD 及 13 项元数据实际审核通过；58 个顶层组件的 JSON/XML 统计均为 57 项声明存在、1 项缺失声明，不证明两份组件及许可逐项一致。

新增独立组件级许可证据审核入口，复用本机固定官方双 ZIP 及已验收镜像 sha256:43e47ec92787b437e9695763ef86e901bf8ff50816a5c7e541206ceb49d6fa7f 的实际库存：仅提取 JSON/XML 两份 SBOM、四份 Broker 第三方许可材料和 RBAC LICENSE 共 7 项（固定预计 288444 字节），先逐项核对长度与 SHA-256，再读取两份 SBOM。Windows 固定系统 PowerShell 只读 XML 解析，Base64 标准输入、无 shell、无 profile、禁止 DTD/外部解析，15 秒及 2 MiB 输出上限。依据 [CycloneDX 1.6 JSON Schema](https://github.com/CycloneDX/specification/blob/1.6/schema/bom-1.6.schema.json) 与 [XSD](https://github.com/CycloneDX/specification/blob/1.6/schema/bom-1.6.xsd) 的 licenseChoice，独立投影顶层组件的 type/group/name/version/purl/bom-ref，保留原许可 ID、名称、表达式及 acknowledgement；不解析表达式语义，不下载许可 URL。拒绝重复身份或 BOM 引用、非法/控制字符、混合许可表达式、额外或篡改材料及越界数量；组件和许可排序使用显式比较器，不改变原值。同一身份以完整投影逐项比较，区分缺失组件与空许可声明，输出 missingJson、missingXml、mismatches、components；即使计数相等也不伪造身份或声明一致性。真实固定入口必须仍为 JSON/XML 各 58 项、各 1 项缺失，否则拒绝。

该报告仅比较限定的组件和声明字段，不证明完整 CycloneDX Schema、全部依赖覆盖、许可证合法性、许可文本内容合规、许可义务满足、RBAC/JRE 传递组件或运行安全。五份许可文本仅核对固定摘要，未完成逐项人工审阅；不根据 PURL/名称猜测缺失许可证、不自动写入风险接受。licenseReviewComplete、imageSecurityVerified、extensionCompatibilityVerified、startupAdmitted、brokerStarted、containersCreated 均 false。保留既有 XSD 通过证据，不重复构建、镜像导出、XSD 核验或历史 JRE 漏洞扫描。运行隔离及扩展兼容仍待独立完成，不创建或启动容器，不开放生产网络、真实设备或写入；SP-B01～08 不关闭。

## 2026-12-08 · A9-14b2 组件许可证据实测与上游补证

维护者 Windows 在 PR #287 初始候选执行专项 9 项，8 通过、0 失败/取消、1 个非 Windows 平台拒绝专项跳过（751.7559ms），真实 Windows 原生 XML 投影、多许可、缺失项与 DTD 拒绝通过。共享配置 11 个 TSConfig 消费端、中文 646 个自有文件、Vite+ 格式化后 798 个格式文件/611 个受检文件零警告、Lint 与类型错误、112 份 Markdown 和 Git 差异检查通过。真实固定许可证据审核返回 SPARKPLUG_BROKER_LICENSE_EVIDENCE_COLLECTED，退出码 0。候选 ID sha256:43e47ec92787b437e9695763ef86e901bf8ff50816a5c7e541206ceb49d6fa7f，7 项材料 288444 字节，JSON/XML 顶层组件各 58 项，完整身份及许可声明投影逐项匹配，差异 0；各 1 项缺失许可声明，身份完全相同。原始 JSON 单行（不含换行，UTF-8 26754 字节）SHA-256 96ce8b940db15b4cf73ba7eff9d8e991db635e204b915b655b59a13a6a4b3963；来源为维护者提供的实际 Windows 控制台记录，不冒称协作环境重新执行。完整组件数组按原字段与数组顺序、UTF-8 紧凑 JSON 序列化 SHA-256 为 629cfb643fb067ed0c19c5f8f592a1af38bc12cc61f57662bcd82ae9dd27e106。

唯一缺失项为 javax.annotation:javax.annotation-api:1.3.2，PURL 与 BOM Ref 均为 `pkg:maven/javax.annotation/javax.annotation-api@1.3.2?type=jar`，type=library；原 JSON/XML 声明为空数组，禁止修改固定 SBOM 或补写成上游实际声明。2026-12-08 通过 GitHub 仓库固定标签 `1.3.2` 读取[发行 POM](https://github.com/javaee/javax.annotation/blob/1.3.2/pom.xml)（Git Blob `0c982b4446ef067de04111a88db82c5665f0d9c0`，14478 字节）、[LICENSE](https://github.com/javaee/javax.annotation/blob/1.3.2/LICENSE)（Git Blob `b1c74f95ede8b5e0701e88137e3aecd726b6031f`）和[Generated.java 版权头](https://github.com/javaee/javax.annotation/blob/1.3.2/src/main/java/javax/annotation/Generated.java)（Git Blob `f14d31038e564e986129146b96d65fcd00668edf`）。POM 精确声明版本 1.3.2，许可名为 CDDL + GPLv2 with classpath exception；LICENSE 包含 CDDL 1.1、GPLv2 及 Classpath Exception；该源文件版权头明确 CDDL 或 GPLv2 的选择及该文件适用的 Classpath Exception。Apache Maven [3.9.13 依赖记录](https://maven.apache.org/ref/3.9.13/maven-embedder/dependencies.html) 对精确坐标的许可名称一致。可将 `CDDL-1.1 OR GPL-2.0-only WITH Classpath-exception-2.0` 作为源材料支持的待审查表达式，而非原 SBOM 字段、整个 JAR 全部文件的自动许可证结论或项目选择；适用范围、其他文件版权头及义务须进一步核实。Maven Central 精确 POM 直读未成功，未下载或比对单独发行 JAR，更未核验候选 fat JAR 内该组件的所有原始版权材料。上游许可身份补证完成，实际制品许可义务与再分发准入未完成。

实际 58 项按原声明集合分类：单 Apache-2.0 35、单 BSD-3-Clause 7、单 MIT 4、Bouncy Castle Licence 3、多声明 7、Public Domain 1、空声明 1。两个 Logback 1.5.32（EPL-2.0 / GNU Lesser General Public License）、两个 JNA 5.18.1（Apache-2.0 / LGPL-2.1-or-later）、两个 Eclipse Collections 11.1.0（BSD-3-Clause / EPL-1.0）、RocksDB JNI 8.3.3（Apache-2.0 / GNU General Public License, version 2）为多声明集合；未解析为 AND/OR，未推断 LGPL 具体版本或选择。Bouncy Castle 1.84 三项和 AOP Alliance 1.0 名称型声明也应与实际文本核对。57 项有声明不是 57 项许可证义务已验证；不将 JSON/XML 一致等同 JAR 完整清单。两项 PURL 为 type=pom 的 BOM 记录仍保留，不把它们自动当作运行时可执行代码。

当前处置边界：非生产独立本机实验，仅保留原固定候选与来源材料；不推送镜像、不发布发行制品、不将第三方 JAR/ZIP/许可补证副本加入产品依赖或根构建上下文。后续再分发前分别核对真实 Broker 五份许可材料、扩展传递依赖及固定 JRE 的许可/NOTICE、适用许可选择、源码提供及声明保留义务。现有 GitHub 上游 LICENSE 不能替代实际镜像内许可文本；此前材料仅摘要核验。真实报告 licenseInventoryCollected=true，但 licenseReviewComplete、imageSecurityVerified、extensionCompatibilityVerified、startupAdmitted、brokerStarted、containersCreated 均 false；本轮不改变任何门禁。该技术评审不是法律合规意见。

下一批隔离候选集中推进：复用 `scripts/sparkplug-broker-build-identity.mjs` 的固定基础/候选身份门禁、`scripts/docker-opcua-lab.mjs` 的本机 Docker Runner 和既有 MQTT 停止态资源台账设计，不再独立重复内容取证。先实现纯编排模型及负向回归：唯一随机会话资源标签、固定镜像 ID、默认 `/bin/false` 禁止启动、独立 internal bridge 网络、无宿主发布端口、非 root 10000:10000、只读根、cap_drop ALL、no-new-privileges、禁 privileged/设备/host namespace/Docker Socket/宿主可写挂载、有限 CPU/内存/PID、禁止自动重启、秘密与可写目录受控临时空间。未来实际停止态创建与运行态检查分离；创建之前需明确授权与环境安全复核，检查容器、网络、挂载及资源标签的实际 Docker inspect 结果、异常回收与无残留，不能仅以静态模型宣称隔离通过。实际 RBAC 加载、匿名拒绝、扩展兼容、SP-B01～08 与协议 Will 验收须在真实安全准入和单次运行授权后执行；本轮没有实现或执行隔离代码、未创建/启动容器、无生产设备或写入。

## 2026-12-08 · A9-14b2 许可证据验收关闭与停止态隔离候选

PR #287 已合并；上游许可补证与完整许可义务继续分离。停止态隔离候选只允许显式创建不启动，固定 ID、平台 Manifest、权限和资源台账核验后精确回收。

停止态配置及回收证据不是实际挂载权限、网络隔离或 JVM/扩展加载证明。512 MiB/1 CPU/128 PID 为停止态实验建议限额，未作 HiveMQ 性能容量承诺；后续真正运行须单独核对 Java 写入目录、JVM 资源、独立秘密租约、扩展和许可义务及镜像安全，独立取得启动授权，不能启动本停止态容器（入口固定 /bin/false，日志关闭）。SP-B01～08 不关闭，不接入现场或开放写入，不重建/重新导出镜像、不重复 XSD、许可证据提取或历史 JRE 扫描。

## 2026-12-08 · A9-14b2 停止态验收关闭与临时凭据租约候选

PR #288 已合并；实际固定停止态隔离与资源回收通过，但不代表运行态隔离。新增主机临时凭据候选。

该阶段仅验证主机侧一次性凭据文件的 ACL、内容与回收，不是容器 UID 10000 文件访问、Docker 挂载、Java 内存/文件行为、实际 Broker 认证/授权或运行隔离验收。回收为逻辑删除，不承诺 SSD、备份或 JS 字符串内存的安全擦除，不抵御本机管理员、同用户恶意并发或进程强制终止。测试使用独立短命随机测试口令、注入的权限替身与本地临时文件，不是 Windows ACL 实测；真实入口不会以 POSIX 模式降级。现有固定候选镜像和停止态入口不改变，不重建、导出、扫描镜像，不重复 XSD、许可或停止态验收；不创建容器、不运行 Broker、不接入现场设备。完整许可义务、镜像安全、扩展兼容、SP-B01～08 与启动准入仍未关闭，下一批须独立准备受控只读挂载和扩展配置兼容证据。

## 2026-12-08 · A9-14b2 临时凭据实机关闭与只读挂载候选

本批只验证 Docker 停止态挂载声明及主机租约联动，不能证明实际挂载可读性、UID/GID 10000 读取权限、JVM 文件访问、扩展配置解析/归档、认证或运行隔离。上游现代路径已在前批核实，旧路径覆盖仍须实际启动前独立检查。源文件权限沿用已通过的 Windows NTFS 核验，不修改全局 Docker 配置、不重新构建、导出或扫描镜像、不重复已独立验收的 XSD、许可和主机真实租约入口，不启动 Broker、不连接真实设备、不开放写入，完整许可、安全和 SP-B01～08 不关闭。临时文件逻辑删除不代表安全擦除，不能抵御同用户恶意并发或强制终止。

## 2026-12-08 · A9-14b2 只读凭据挂载入口阻塞与修复候选

维护者真实挂载入口退出 13，停止态挂载证据尚未取得。修复候选仅拆分纯挂载契约以消除 ESM 循环等待并改为逐码元拒绝控制字符；协作模块加载替身通过不代表实际 Docker 挂载或容器内凭据可读性通过。PR #290 保持 Draft，Assignee adui-dev；不改变固定镜像、权限租约、停止态入口 /bin/false、internal 网络、只读单文件绑定、精确回收或生产安全门禁，不新增依赖，不启动 Broker，不重复镜像构建、内容导出、漏洞扫描或已通过的独立主机凭据验收。

## 2026-12-08 · A9-14b2 只读挂载验收关闭与独立凭据读取候选

维护者 Windows 快进至 PR #290 修复提交 `08d49577e21edbac6ce6a42f1778c5cfa52cf1eb`，挂载 10/10（282.2611ms）、停止态 16/16（174.8592ms），零失败、取消和跳过；沿用旧提交未改变的临时凭据 11 通过/1 平台跳过，累计 37 通过/1 跳过。共享配置 11 个 TSConfig 消费端、中文文案 653 文件、Vite+ 805 个格式文件/618 个受检文件零警告、Lint 与类型错误、112 份 Markdown 及 Git 差异检查通过。格式化后工作区干净，无新增格式提交。真实固定候选镜像挂载返回 SPARKPLUG_BROKER_CREDENTIAL_MOUNT_VERIFIED、退出 0，唯一绑定、停止态隔离、Docker 资源及秘密回收均 true、无残留、明文口令未挂载；实际凭据读取、运行隔离、完整许可、镜像安全、扩展兼容、启动准入及 Broker 启动均 false。E-241/E-242 按 Windows 实测关闭。经维护者授权，PR #290 Squash 合入 main `c605703b6111353f94f000c16dad6d1c512394ae`，Git Tree `cd7ac07aa7d2e37fa6f2713df81d0472ec46e3f9` 与验收提交完全一致。

新增独立读取探针候选 `scripts/sparkplug-broker-read.mjs`，复用已验收固定 Image ID/平台清单、Windows NTFS 三文件租约与双层挂载契约。不修改原停止态 `/bin/false` 入口。真实入口只在 Windows 接受唯一参数 `--confirm-sparkplug-credential-read`，不接受用户镜像、命令、路径或设备目标。单次随机会话、同范围残留预检、唯一只读 credentials.xml、`--network=none`（不创建网络）、UID/GID 10000、只读根、ALL capabilities 移除、no-new-privileges、private IPC/cgroup、runc、64 MiB 内存与等额 memory-swap、0.5 CPU、32 PID、禁止健康检查、重启和日志，不发布端口、不挂载明文角色口令。固定镜像默认禁止 Broker 启动；新探针唯一例外覆盖入口为固定 `/bin/sh -c` 程序，仅调用固定 Linux id/stat/sha256sum，无 Java、HiveMQ、协议进程或外部命令注入。创建后核对真实容器身份、固定命令、环境、权限、网络和挂载，再启动一次性读取探针，退出后再次核验隔离和退出状态。

本批只证明限定探针内读取和文件路径契约，不证明 HiveMQ/JVM 实际读取、XML schema 完整合法、扩展 ABI、配置重载或归档行为、RBAC 认证授权和 Will、Broker 运行隔离、完整许可与镜像安全。未单独取得启动准入和授权时，licenseReviewComplete、imageSecurityVerified、extensionCompatibilityVerified、runtimeIsolationVerified、startupAdmitted、brokerStarted 均保持 false；SP-B01～08 不关闭，不启动 Broker、不接入真实设备、不开放写入或生产网络。探针使用的 Ubuntu coreutils 在固定镜像实际可用性待实机核验，缺失即失败，不拉取替代镜像、不扩大权限或改 ACL。

## 2026-12-08 · A9-14b2 凭据读取验收关闭与独立 JVM 预检候选

维护者 Windows 在 PR #291 完成读取 13/13、凭据租约 12 通过/1 非 Windows 平台跳过、挂载 10/10，合计 35 通过/1 跳过/0 失败；11 个 TSConfig 消费端、655 个中文文案文件、Vite+ 807 格式文件/620 受检文件零警告、Lint 与类型错误、112 份 Markdown 及 Git 差异检查通过。最终格式提交 `f699cb1698cc63e4020cb0a29fda926a95c35e90` 已推送，三份 MJS 差异审查仅格式调整，未发现业务或断言变化。真实固定镜像读取返回 SPARKPLUG_BROKER_CREDENTIAL_READ_VERIFIED、退出 0，UID/GID 10000:10000、单文件只读绑定、同一凭据与固定扩展配置读取、两旧路径不存在、资源和秘密回收均通过；无网络创建、无残留、无明文口令挂载。运行隔离、完整许可、镜像安全、扩展兼容、启动准入、Broker 启动仍 false。经维护者授权 PR #291 Squash 合入 main `7046d2b4d037415cc28bef89a224354875dbbbc9`，Git Tree `2193c7a550b2a5cb8455377e256b48215c3beedb` 与最终验收提交一致。

新增 `scripts/sparkplug-broker-jvm.mjs` 独立 Windows 确认入口，只允许 `--confirm-sparkplug-jvm-preflight`。复用已验收固定镜像及清单、NTFS 三文件租约、同一 XML 单文件只读挂载、无网络模式、UID/GID 10000、只读根、全部 capability 移除、no-new-privileges、private IPC/cgroup、runc、无端口、无日志、无重启、精确回收。只在新模式允许专用 `/tmp` 16 MiB noexec/nosuid/nodev tmpfs、256 MiB 内存及等额 memory-swap、1 CPU、64 PID、60 秒执行超时。原 Shell 读取模式的固定命令、64 MiB 内存、0.5 CPU、32 PID、无 tmpfs 和报告不变；两模式共享内部编排，不提供任意命令、路径、镜像或 JVM 参数注入端口。

已重新读取 HiveMQ File RBAC 4.6.20 固定提交 7d52639009d67abb65149aac3643872bbae69d88 的 [XmlParser](https://github.com/hivemq/hivemq-file-rbac-extension/blob/7d52639009d67abb65149aac3643872bbae69d88/src/main/java/com/hivemq/extensions/rbac/file/configuration/XmlParser.java)（fd5c2fe70390fa683e724d1632ad5816ea191475）、[ConfigCredentialsValidator](https://github.com/hivemq/hivemq-file-rbac-extension/blob/7d52639009d67abb65149aac3643872bbae69d88/src/main/java/com/hivemq/extensions/rbac/file/configuration/ConfigCredentialsValidator.java)（80fa3d78bf4bf3ec92f2debedb51298e6e25684c）、[FileAuthMain](https://github.com/hivemq/hivemq-file-rbac-extension/blob/7d52639009d67abb65149aac3643872bbae69d88/src/main/java/com/hivemq/extensions/rbac/file/FileAuthMain.java)（d6f45859d8c7a78c76138b90da4111fe016431ee）、[Hashing](https://github.com/hivemq/hivemq-file-rbac-extension/blob/7d52639009d67abb65149aac3643872bbae69d88/src/main/java/com/hivemq/extensions/rbac/file/utils/Hashing.java)（467d5f1b775390c760344e508209b74cf89c2566）、[CredentialsConfiguration](https://github.com/hivemq/hivemq-file-rbac-extension/blob/7d52639009d67abb65149aac3643872bbae69d88/src/main/java/com/hivemq/extensions/rbac/file/configuration/CredentialsConfiguration.java)（3838b3def5cb317b6f1fb67cb8c95323d3bb064e）及 [ConfigArchiver](https://github.com/hivemq/hivemq-file-rbac-extension/blob/7d52639009d67abb65149aac3643872bbae69d88/src/main/java/com/hivemq/extensions/rbac/file/configuration/ConfigArchiver.java)（56675f74480a554e86abf36f7c8363626182eaa6）。固定源码中首次 init 读取凭据，不归档；后续定时任务在当前配置有效且文件未修改时跳过，读取到有效变更后才尝试归档旧配置到扩展根 credentials-archive，IOException 记录警告后仍应用新配置。故本实验继续不可变凭据、不允许热重载或可写归档目录；这属于源码证据，不是实际扩展生命周期或归档负向验收。

独立 URLClassLoader 的链接和 XML 解析不等价于 HiveMQ 实际扩展装载器、SDK Services 生命周期、定时任务、日志、归档、RBAC 认证/授权或 Will。licenseReviewComplete、imageSecurityVerified、extensionCompatibilityVerified、runtimeIsolationVerified、startupAdmitted、brokerStarted 均保持 false，SP-B01～08 仍待独立验证。不得据 JVM 预检成功自动授权 Broker 启动。无需重建镜像、重复扫描/导出或重新安装依赖；不接入真实设备、不开放写入。

## 2026-12-08 · A9-14b2 JVM 实机验收关闭与运行准入评审

PR #292 真实 JVM 预检通过，仅关闭实际解析与链接专项。下一阶段见 [Sparkplug 独立 Broker 运行准入评审](SPARKPLUG_BROKER_RUN_ADMISSION.md)。固定版本上游源码核实：run.sh 要求 home 可写且启用 OOM 堆转储；Broker 扩展系统和 RBAC 主类可能记录错误或无认证 provider 警告而不退出进程。后续保持只读根，固定独立启动入口，不能以进程或监听代替正反向认证；缺失扩展按外层门禁失败关闭。历史基础 JRE 风险修复延期不等于组合镜像风险接受；实际制品许可、组合镜像风险处置与独立单次授权仍缺失。本轮仅设计与文档，不创建/启动容器，不改依赖、配置或代码，不重复已通过专项。SP-B01～08 及所有运行/生产准入标志仍 false。

## 2026-12-08 · A9-14b2 运行准入评审验收关闭与 Java 风险补证候选

维护者 Windows 在 PR #293 完成 Vite+ 810 个格式文件、622 个受检文件零警告、Lint 与类型错误，113 份 Markdown 和 Git 差异检查通过。最终格式提交 `3f95f23c9bf5fe34951dd652310c5b3addcd7d0c` 已推送，实际差异仅一份 Markdown 表格排版。经维护者明确授权 Squash 合入 main `42ef6195640827d19d766257bdd9d9b47cb8e373`，Git Tree `2011fea6790e358c720fae43430843fcb9873a6a` 与验收提交完全一致。该文档合并不构成独立风险接受或 Broker 启动授权。

已核对 [Docker Scout SBOM CLI](https://docs.docker.com/reference/cli/docker/scout/sbom/) 与 [Docker Scout CVE CLI](https://docs.docker.com/reference/cli/docker/scout/cves/) 官方参数：`local://` 只从本地镜像存储解析，不回退镜像注册表；不意味着扫描器完全离线，漏洞数据库查询可能需要网络。先查询版本和固定组合镜像 CycloneDX SBOM，再投影实际识别的 Maven PURL（最多 2048 个组件、8 层嵌套，去除重复 PURL，区分 type=pom）。按原 PURL 的 group/name/version 字段（保持编码原值，忽略 qualifier）比较非 POM 组件与官方顶层 SBOM，保留实际识别清单、官方缺项和额外识别项。额外项不是已证明属于 RBAC 的全部依赖，匹配不证明分类器、制品字节或 shaded JAR 完整覆盖。零非 POM Maven 识别即阻断。只调用固定 `scout cves --exit-code --format packages --only-package-type maven --platform linux/amd64 local://固定组合镜像ID` 取证，不调用原基础 JRE 扫描入口，不使用 --ignore-base、--only-fixed 或严重性过滤；基础 JRE 历史 260 项及退出 2 保持原样。Maven 过滤限定报告范围，不声称扫描器内部不索引基础镜像。扫描器版本、起止时刻、SBOM 摘要、原始标准输出及摘要保留在 JSON；每次查询/扫描有界，SBOM 与扫描分别最多 300 秒，沿用 Runner 1 MiB 输出上限，外部异常和 stderr 不回显。退出 0 仅表示扫描器未报告发现，退出 2 表示扫描发现且须有实际标准输出，其他退出/输出缺失/身份漂移均拒绝并退出 1。

Windows 增量验收：`pnpm run test:sparkplug:broker:risk && pnpm run config:check && pnpm run messages:check && vp check --fix && vp check && pnpm run docs:check && git diff --check`，预期 10/10、零警告错误、113 份 Markdown。质量通过后只需一次显式 `pnpm run sparkplug:broker:risk --confirm-sparkplug-java-risk-review`；亦可直接用 `node scripts/sparkplug-broker-risk-evidence.mjs --confirm-sparkplug-java-risk-review` 将 JSON 标准输出保存至本机非生产临时文件，立即记录退出码，按需提供经审查的报告。预期状态为 SPARKPLUG_JAVA_SCAN_FINDINGS（退出 2）或 SPARKPLUG_JAVA_SCAN_NO_FINDINGS_REPORTED（退出 0），具体包数、缺项和风险数不得预填。两种均不签发启动许可。若退出 1 或报告不完整，保留固定诊断、不自动重扫或换镜像；优先定位实际 Scanner 格式/本地镜像解析或材料问题。默认 ready 仅运行新增离线测试。

本批新增的是固定组合镜像 Java 风险和实际许可材料取证能力，不是完整 SBOM、完整许可法律结论、漏洞可达性分析、镜像安全通过或风险接受。报告只在维护者显式命令后产生，不自动写入仓库或上传；原文与扫描输出仅供本机审核（分享前核对可能存在的本机路径等信息），不创建容器、网络或秘密，不启动 Broker、不重建、导出、拉取镜像，不重复基础 JRE 历史扫描，不新增第三方依赖，不开放生产和设备写入。licenseReviewComplete、imageSecurityVerified、riskAccepted、extensionCompatibilityVerified、runtimeIsolationVerified、startupAdmitted、brokerStarted 仍 false；SP-B01～08 不关闭。

2026-12-08 PR #294 实机风险取证在组合镜像 SBOM 读取阶段退出 1，尚未取得 Maven 风险证据。E-243 候选仅将固定形式本地 CycloneDX 查询捕获及读取上限提高至 8 MiB，其余 1 MiB 限额、超时与安全门禁不变，并提供脱敏故障分类。实际根因和正式 Windows 复验待确认；不签发风险接受或 Broker 启动授权。最新状态见 [运行准入评审](SPARKPLUG_BROKER_RUN_ADMISSION.md)。

2026-12-08 PR #294 维护者正式质量回归 29/29 与零警告通过，但真实 Scout v1.28.0 从缓存索引 244 个全部包后报告空引用解析失败、退出 1。E-244 候选以同一固定镜像的完整摘要命名本地别名、核验同身份才复用或缺失时创建，并仅在显式新确认入口请求绕过旧 SBOM 缓存；别名保留，不删除或覆盖现存镜像标签。实际兼容性、Maven 风险与完整许可仍待实机评审，不签发启动准入。见 [运行准入评审](SPARKPLUG_BROKER_RUN_ADMISSION.md)。

## 2026-12-08 · A9-14b2 真实组合镜像风险报告评审及处置候选

PR #294 已按维护者授权 Squash 合入 main `473ba7d04ed0f62ba95fd623efc93eb3f1d9b747`，最终验收 `6f0ef54fd02f4c08eed98c9c1d2c6f0397397769` 与合并 Git Tree `5cad9f89bfc6204642b3fe7c5acffd43c09ef86d` 一致。E-243/E-244 取证阻塞关闭；两次真实 Scout 均退出 2，固定本地别名创建及复用均通过。维护者提供第二次完整报告（75,463 字节，SHA-256 `afec01304ef7609c9e5bd4c2e843e0bc85670ace94f6b92392f4332337ee327a`），实际 Maven 37 项（1 严重/16 高危/18 中危/2 低危），7 个受影响组件；官方非 POM 56、Scout 48、共同 38、缺 18、额外 10。原始扫描及五份许可原文字节摘要重新计算一致，57 行纯文本/HTML 四字段一致；实际许可清单与官方非 POM 坐标精确匹配 44/56、缺 12，8 个 Netty 和 3 个 Metrics 模块为旧版本，另缺 SDK。基础 JRE 历史 260 项未重复扫描。Netty CVE-2026-75595 及其后续不完整修复公告已补查；固定 TCP 1883 配置没有声明 TLS/WebSocket/HTTP 监听，但实际运行风险和缺项可达性仍不作通过判断。

沿维护者既有非生产修复延期边界，建议保留固定候选，不因清零重建或手工替换 fat JAR，不复制原报告或许可原文到仓库。完整许可、镜像安全、风险接受、启动授权与 SP-B01～08 仍未完成，禁止启动、发布、再分发、生产网络及设备写入。后续集中实现 A9-14b3 固定会话与事前约束，必要离线核验未覆盖组件和调用路径，只有独立明确授权且具备隔离约束才可执行一次真实实验。本批为文档，不改执行入口、镜像、配置或依赖，不重扫、不重新安装。详见 [实际风险与许可处置评审](SPARKPLUG_BROKER_RUN_ADMISSION.md)。
