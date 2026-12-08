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
