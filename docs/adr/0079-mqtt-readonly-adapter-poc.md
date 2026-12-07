# ADR-0079：MQTT 只读订阅适配器 PoC

- 状态：Proposed
- 日期：2026-12-05
- 阶段：A9-06
- 关联需求：FR-003、FR-004、FR-009、FR-010、NFR-001、NFR-002、NFR-003、NFR-006
- 关联：[ADR-0076](0076-docker-protocol-simulator-lab.md)、[ADR-0077](0077-multiprotocol-gateway-adapter-architecture.md)、[ADR-0078](0078-modbus-tcp-readonly-adapter-poc.md)

## 依赖候选

固定 mqtt@5.17.0（MQTT.js，MIT，自带 TypeScript 声明）。上游 2026-11-30 变更记录含报文解析、TLS 降级、消息标识与订阅确认修复。依据：[固定 Manifest](https://github.com/mqttjs/MQTT.js/blob/v5.17.0/package.json)、[npm](https://www.npmjs.com/package/mqtt/v/5.17.0)、[变更记录](https://github.com/mqttjs/MQTT.js/blob/v5.17.0/CHANGELOG.md)。先完成正式锁文件、冻结安装、供应链与传递许可证审阅，再验证固定版本 NodeNext 导入与运行时；不修改发布年龄、安装脚本许可、覆盖或锁文件安全规则。

Broker 候选 Eclipse Mosquitto 官方镜像 2.1.4-alpine（MQTT 5）；在编排前独立核验固定 digest、许可证、漏洞、ACL 插件路径及非 root 运行能力，不能以 tag 替代 digest。依据：[官方镜像](https://hub.docker.com/_/eclipse-mosquitto)、[ACL 插件](https://mosquitto.org/documentation/plugins/acl-file/)。

## 拓扑与只读边界

独立 Broker、模拟发布端、Gateway 三角色，Docker internal 网络，无宿主端口、持久化卷、Docker Socket 或业务秘密；非 root、只读根文件系统、最小权限和资源预算。候选固定本机 127.0.0.1:18883 与 Docker mqtt-broker:1883；仅 local/docker profile，不接受任意 URL、Topic、凭据路径或插件。Broker 禁止匿名，两个独立实验身份使用临时生成且不提交、不回显的凭据；Gateway 只订阅固定遥测 Topic，禁止 Publish，发布端只向该 Topic 发布，不开放控制 Topic。必须真实验证 MQTT 5 Broker 拒绝及未授权消息未交付，不能把 SUBACK 或无 publish 调用作为充分 ACL 证据。实验明文仅限回环/internal 网络，不代表生产 TLS、身份或准入。

## 消息与生命周期

候选固定 Topic adui/lab/mqtt/telemetry/v1，完整四 Tag 帧 lab.mqtt.running、lab.mqtt.alarm、lab.mqtt.level、lab.mqtt.pressure；独立发布端使用确定性六步质量周期。版本化严格 UTF-8 JSON、发布会话、单调序号、固定字段和消息大小上限，拒绝重复键、非法数值与质量。BAD/null、UNCERTAIN 保留值；无可信源时间时 sourceTimestamp=null。采用 MQTT 5、QoS 1、clean session、非 retained；重复交付不得推进 freshness 或平台水位，乱序、缺口、发布端重启须明确失效与恢复策略，不能以 QoS 声称无丢失。拒绝 retained、跨 Topic 和畸形帧。

复用 ReadonlyGatewayDriver connect/read/close 和共享 Runner/Host；read 等待此前未交付的完整合法帧，消费一次，不复用旧值。候选待消费缓冲容量 1，溢出失败关闭；按实际节奏及背压验证后确定。禁用 SDK 自动重连、自动重订阅及离线发送队列，共享 Runner 管理新会话和有限重连。取消、超时、迟到事件与关闭均有界，释放监听、等待者、计时器和 Socket；禁止对外暴露 SDK Client。SDK API 以固定源码与真实探针核验，不修改 Core、Runtime 或业务服务契约。

## 阶段验收

1. A9-06a：固定 Catalog 与 Gateway/独立模拟发布端 Manifest，正式锁文件、冻结安装、供应链与依赖目录检查。当前已完成首轮锁文件与安装，安全审计命中 E-215；修复后验收待完成。
2. A9-06b：确定性帧、独立 Broker/发布端、真实 ACL 拒绝与消息验证。
3. A9-06c：静态 Registry、只读 Driver、有界缓冲、取消、重复、乱序、重连、资源回收与现有 Gateway 回归。
4. A9-06d：真实三容器 internal 实验，至少 18 批/72 样本、三类质量、正常退出及资源回收，核验实际日志后清理。随后独立验证多协议联合模拟，不将单协议结果冒充联合验收。

ADR-0077 的 A9-07 为生产可信身份及准入，须按 ADR-0075 独立授权。本阶段不接入真实 PLC/DCS、设备写入、NestJS、数据库或可信上行；不创建生产证书。

## 2026-12-05 · 传递依赖安全覆盖（E-215）

远端锁文件确认 mqtt@5.17.0 及其他工具链路径解析为 ws@8.22.1。上游 MQTT.js 固定 Manifest 声明 ws 为 ^8.18.3；官方安全公告确认 8.x 修复下限为 8.23.0，ws 8.23.1 已于 2026-11-27 发布并包含后续补丁。根 workspace 新增 `"ws@8": "8.23.1"` 精确覆盖，范围限 8.x，不改变 MQTT Catalog、消费端 Manifest 或其他主版本；不新增审计忽略、不调整发布年龄、信任策略、构建许可。原锁文件保留，必须由维护者使用固定 pnpm 12.23.0 正式重生并审阅所有 ws 路径，确认旧受影响版本不再解析，再执行冻结安装、生产及全量审计、依赖与共享配置、Vite+、文档及 Git 差异门禁。覆盖项待上游安全依赖及锁文件收敛后再评估移除。

依据：[官方公告](https://github.com/advisories/GHSA-37g9-w4hg-h9qr)、[ws 8.23.1 固定发行记录](https://github.com/websockets/ws/releases/tag/8.23.1)。当前仅修复候选配置，未执行修复后真实安装、审计或正式 Vite+，E-215 待 Windows 复验；PR #270 保持 Draft、Assignee adui-dev，未授权合并。未实现 Broker、发布端或 Driver，暂不推进 A9-06b；不修改 main、不连接真实 PLC/DCS、不开放设备写入或生产可信上行。

## 2026-12-05 · E-215 实测关闭与 E-216 工具链安全阻塞

维护者 Windows 从 687039c3 快进后，pnpm 12.23.0 正式更新锁文件（23 行新增、22 行删除），供应链策略和冻结安装通过；pnpm -r why ws 显示仅 ws@8.23.1，生产依赖审计未发现已知漏洞。全量审计报告 24 项（1 critical、21 high、1 moderate、1 low），中断后续检查；维护者独立执行 vp check --fix，481 个受检文件零警告、Lint、类型错误，并推送仅含正式锁文件的 3086a75ab87726e30451e843393b2bad97b8a1d5。远端锁文件确认 ws@8.22.1 不再解析，E-215 的原 ws 漏洞关闭；A9-06a 全量门禁未通过，deps:check、config:check、docs:check 和 git diff --check 未取得本轮证据。

E-216：全量审计集中于 cross-spawn@7.0.6（3 项，修复下限 7.1.1）、minimatch@11.0.9（1 项，修复下限 11.0.10）及 tar@7.5.23（20 项，全部修复下限至少 8.0.2）。根 workspace 仅新增 `"cross-spawn@7": "7.1.2"` 与 `"minimatch@11": "11.0.10"` 固定同主版本覆盖，保留 ws 覆盖。cross-spawn 7.1.2 包含 7.1.1 安全修复及 Windows PATH 批处理回归修复，符合 execa 的 ^7.0.6；minimatch 11.0.10 为补丁版本，Nest CLI 原精确 11.0.9 也会受覆盖影响，须实际验证 CLI。正式锁文件保留由固定 pnpm 重生，不降低发布年龄、安装许可、审计或信任策略。

tar 独立阻塞：远端解析链为 prisma@8.0.0-rc.35 → @prisma/compute-sdk@0.43.0 → @vercel/nft@1.11.12 → @mapbox/node-pre-gyp@2.0.3 → tar@7.5.23。已核对固定上游 node-pre-gyp Manifest（tar ^7.4.0）、install.js 的 Node 流 pipe/close/error 和 package.js 的 tar.create 回调；tar 8.1.2 的 CHANGELOG 明确移除 Node 流、回调，改用 Promise 与 Web Stream。已核查 node-pre-gyp 最新稳定 GitHub 发行仍为 2.0.3、其 master 2.0.4-pre.0 仍声明 tar 7，nft 最新 1.11.20 及主分支仍引用 node-pre-gyp 2.x（主分支 Manifest）。因此不得将 tar 7 强制覆盖为 8，不删除必要依赖或伪造安全审计结果。后续独立评审可兼容的上游版本或经过真实安装/归档回归的受控补丁，并验证 Prisma 离线生成、CLI、服务端构建与全量审计；本轮未解决 tar 风险。

依据：[cross-spawn 7.1.2](https://github.com/moxystudio/node-cross-spawn/releases/tag/v7.1.2)、[minimatch 公告](https://github.com/isaacs/minimatch/security/advisories/GHSA-3924-r96c-gp9w)、[tar 8 变更](https://github.com/isaacs/node-tar/blob/v8.1.2/CHANGELOG.md)、[node-pre-gyp 固定 Manifest](https://github.com/mapbox/node-pre-gyp/blob/v2.0.3/package.json)、[安装实现](https://github.com/mapbox/node-pre-gyp/blob/v2.0.3/lib/install.js)、[打包实现](https://github.com/mapbox/node-pre-gyp/blob/v2.0.3/lib/package.js)、[tar 安全公告](https://github.com/advisories/GHSA-7c32-79xj-j3jp)。

E-216 保持开放；两项覆盖仅为候选，未执行修复后实际安装或审计，不推断剩余漏洞数为实测。PR #270 保持 Draft、Assignee adui-dev，暂不进入 A9-06b，不修改 main、数据库、工业写入、真实设备或生产可信上行。

## 2026-12-05 · tar 8 精确依赖边及兼容补丁候选

维护者 Windows 从 b467b62a 快进，pnpm 12.23.0 正式重生锁文件（12 行新增、10 行删除），供应链策略和冻结安装通过。递归依赖路径各仅一个版本：ws 8.23.1、cross-spawn 7.1.2、minimatch 11.0.10、tar 7.5.23；生产审计无已知漏洞。依赖目录 17 个清单/58 项 Catalog、共享配置 11 个消费端、Prisma 离线契约生成（存储指纹不变，databaseAccessed=false）、CLI 4/4、Vite+ 481 个受检文件零警告错误、NestJS 构建、107 份 Markdown、Git 差异均通过。全量审计仍有 tar 20 项（19 high、1 moderate），cross-spawn 与 minimatch 公告不再出现；维护者推送仅含正式锁文件的 490afb4050c920238e4273afe288c67fd78d12ae，远端解析图核对一致。

在未找到兼容 tar 8 的 node-pre-gyp 正式版本时，选择受控临时补丁，而非无条件跨主版本覆盖。固定仅 @mapbox/node-pre-gyp@2.0.3 的 tar 边为 8.1.2（官方 2026-12-03 发行，Node >=22，项目固定 Node 24.18.0），不改变 Prisma、NestJS、MQTT 或数据库依赖版本。根 patchedDependencies 绑定精确 node-pre-gyp 2.0.3，补丁只迁移 lib/install.js、lib/package.js：本地/HTTP/认证 S3 输入流改用 tar 8 input 与 Promise，保留 strip:1、启用严格提取、finally 销毁输入，等待解包完成后回调；本地 file URL 使用 fileURLToPath，支持 Windows 路径及空格；打包移除旧回调参数，等待 tar.create Promise。原 testpackage.js 的 file 形式和 onentry 别名符合 tar 8 文档，保持不变。不修改默认路径安全规则，不启用 preservePaths、构建回退、依赖审计忽略或发布年龄豁免；补丁源代码许可证 BSD-3-Clause，随官方兼容版本到来重新审查并移除。

新增 test:deps:archive，沿实际 Prisma/compute/nft/node-pre-gyp/tar 依赖解析路径核对精确版本，使用临时目录、文本占位 .node 文件（不加载或执行）、本地 file URL 与仅 127.0.0.1 动态端口 HTTP，验证实际 package/install、内容一致、坏归档拒绝与资源回收；子进程仅继承基础环境，不继承代理、数据库或凭据。并入 ready 及共享配置检查。Docker 现有安装阶段均 COPY . .，dockerignore 未排除该补丁，仍须在阶段集成时实际核对过滤安装和镜像构建。

依据：[tar 8.1.2](https://github.com/isaacs/node-tar/releases/tag/v8.1.2)、[迁移文档](https://github.com/isaacs/node-tar/blob/v8.1.2/README.md#migration-from-version-7)、[node-pre-gyp 2.0.3 安装源码](https://github.com/mapbox/node-pre-gyp/blob/v2.0.3/lib/install.js)、[打包源码](https://github.com/mapbox/node-pre-gyp/blob/v2.0.3/lib/package.js)、[pnpm 补丁规范](https://pnpm.io/cli/patch)。

当前补丁基于固定上游 Git Blob 51839cc88eb07eaf57b484f52032f65abe0a50f9 / 5a8a759affc327d8aa3db9bdbe2a19b004e14939 的精确行锚点生成，6 个修改块重建一致；协作容器无法解析 npm Registry 且无固定 pnpm，不声称已应用实际 npm 包补丁、完成真实归档、审计或 Vite+。保留维护者正式锁文件，由 pnpm 12.23.0 重新生成；新版本和补丁必须共同通过实际安装。S3 认证分支及真实原生二进制加载未实测。E-216 待完整安全复验，PR #270 Draft、Assignee adui-dev，暂不进入 A9-06b，不合并、不修改 main、不连接真实设备、不开放设备写入或生产可信上行。

## 2026-12-05 · A9-06a 验收关闭与 A9-06b1 发布链候选

维护者 Windows 正式复验：pnpm 12.23.0 锁文件生成和冻结安装、供应链检查通过，tar 仅 8.1.2，真实归档 2/2（1119.3938ms），生产与全量审计均无已知漏洞；17 个清单、58 项 Catalog、11 个 TSConfig 消费端、513 个中文文案检查文件、Prisma 离线契约生成（未访问数据库、存储指纹不变）、CLI 4/4、Vite+ 482 个受检文件零警告错误、NestJS 构建、107 份 Markdown 和 Git 差异检查通过。验收 HEAD 70e74dfb；维护者授权后 PR #270 Squash 合入多协议开发分支 282aa65f，文件树一致。E-216 在上述证据范围内关闭；S3 认证、真实原生二进制加载、Docker 过滤安装仍未实测。

Broker 候选固定 `eclipse-mosquitto:2.1.4-alpine@sha256:fa12172a051310efe5bcb7a6a11b77bd5faacb82cbacd7742aa758bf024fd8e4`，采用官方密码与 ACL 文件插件、UID/GID 1883。固定两个实验角色 `lab-publisher`（只写固定遥测 Topic）和 `lab-gateway`（只读固定遥测 Topic）；口令由后续实验 Runner 生成独立的 32 字节随机值、以 43 字节 base64url 无换行形式通过固定只读 secret 文件传入。启动前强制 /tmp、/mosquitto/data、/mosquitto/log 为 tmpfs，拒绝持久化和匿名回退；不能使用裸 docker run 默认卷启动。镜像页面已有漏洞风险提示，尚未对固定摘要目标平台执行本地扫描与处置，禁止将 npm audit 结果推断为镜像安全。参考[官方镜像](https://hub.docker.com/_/eclipse-mosquitto)、[官方 ACL 插件](https://mosquitto.org/documentation/plugins/acl-file/)、[官方密码插件](https://mosquitto.org/documentation/plugins/password-file/)。

协议候选固定 Topic `adui/lab/mqtt/telemetry/v1`、JSON version 1、规范 UUID v4 发布会话 ID、正安全整数 sequence、四项 samples；每项 tagId/value/quality/sourceTimestamp，sourceTimestamp 恒 null。固定布尔运行/报警与数值液位/压力，六步液位质量 GOOD、GOOD、UNCERTAIN、BAD、GOOD、GOOD；BAD 为 null。载荷最大 2048 字节，MQTT 5 QoS 1 非 retained，同一会话串行确认后等待 1000ms，连接/发布/关闭各 3 秒门限，取消或失败关闭，不自动重连、重订阅、补发或排队。后续 Driver 仍需独立证明拒绝写入、重复/乱序/缺口处理、会话切换及资源回收。

协作容器 Node 22.16.0 中，按 Git Blob SHA 逐一核对候选文件后，执行 `node --test apps/mqtt-simulator/test/fixture.cases.mjs`，4/4 通过（18 帧/72 样本、质量/类型/空源时间、非法输入及固定连接配置、Broker 静态权限与 tmpfs 约束）。发布端与入口 `node --check`、Broker 启动脚本 `sh -n` 均通过。容器无固定 pnpm、Vite+、Docker；未实际加载 MQTT.js 或启动 Broker。

本批为 A9-06b1 候选，不是 MQTT 真实协议验收。Broker 镜像安全扫描/风险处置、实际启动、MQTT 5 发布订阅、ACL 拒绝和三容器编排均未执行；不接入生产，不修改 main、不连接真实设备、不开放设备写入或可信上行。 ADR 保持 Proposed。

## 2026-12-05 · A9-06b1 验收与 A9-06b2a 固定镜像审核

A9-06b1 已由维护者 Windows 复验关闭：模拟帧 4/4、发布生命周期 8/8、Vite+ 488 个受检文件零警告错误、中文 520 文件、文档 107 份及 Git 差异检查通过。PR #271 验收 HEAD e07a8ad2，授权 Squash 合入多协议分支 4ae4e2ca，合并树一致；E-217 关闭。A9-06b2a 仅准备固定镜像审核，未执行真实镜像扫描或启动。

Broker 镜像仍为 `eclipse-mosquitto:2.1.4-alpine@sha256:fa12172a051310efe5bcb7a6a11b77bd5faacb82cbacd7742aa758bf024fd8e4`。本批限定 Linux AMD64 平台清单 `sha256:339bc867f81aff6a22c106563858b2b52612b38e4aa783d8a8e018202168d984`。核对 [Docker Hub 对应平台清单](https://hub.docker.com/layers/library/eclipse-mosquitto/2/images/sha256-339bc867f81aff6a22c106563858b2b52612b38e4aa783d8a8e018202168d984) 的检索摘要，显示 8 项高危和 3 项中危提示，但未取得逐项实时 CVE 与修复版本。新审核脚本复用 Windows 本机 Docker Desktop 连接预检，检查引擎架构、固定 OCI/Docker 索引的唯一目标平台摘要，调用 [Docker Scout cves](https://docs.docker.com/reference/cli/docker/scout/cves/) 针对 registry:// 固定平台清单扫描，不按严重性、已修复状态或基础镜像筛除漏洞。退出 2 明确阻断，扫描器缺失、超时或其他失败同样阻断；退出 0 仅表示扫描器未报告已知漏洞，不代表自动准入。扫描可能联网读取公开镜像及缓存数据，不主动拉取到本地引擎、不构建或创建容器。实际目标平台报告仍需逐项审阅，不设置自动豁免。

固定版本 [acl_check.c](https://github.com/eclipse-mosquitto/mosquitto/blob/v2.1.4/plugins/acl-file/acl_check.c) 对订阅/取消订阅访问类型直接返回成功，实际消息读写权限另行核对。因此后续 MQTT ACL 验收必须同时取得授权订阅收到实际固定 Topic 遥测、越权发布被拒绝（不得以单纯超时代替明确的拒绝证据）、未授权订阅者在授权正向接收同时未获交付的证据；不能要求当前文件 ACL 插件必然返回拒绝 SUBACK，更不能把成功 SUBACK 当作授权消息可读的证明。客户端仍必须只订阅固定 Topic，不能把任意订阅开放为产品功能。若产品需 Broker 层强制拒绝任意订阅过滤器，另评审有此能力的策略或插件。上游 [LICENSE.txt](https://github.com/eclipse-mosquitto/mosquitto/blob/v2.1.4/LICENSE.txt) 标注 EPL-2.0 OR BSD-3-Clause（EPL 2.0 或 EDL 1.0）；目标镜像第三方软件许可证及实际 SBOM 仍待核查。

新增 `test:mqtt:image` 接入 ready 与共享配置；仅命令结果替身的 8 项回归在协作 Node 22.16.0 实测 8/8、0 失败/取消/跳过，64.536494ms，新增源码与测试 node --check 通过且 Git Blob 一致。真正联网审核 `docker:mqtt:image:review` 不进入 ready，尚未在 Docker Desktop/Scout 实测。没有修改 npm 依赖、锁文件、Broker 配置、Core、数据库、生产准入或真实设备权限。 ADR 保持 Proposed。下一阶段须基于真实报告逐项处置镜像风险、复核镜像许可证，完成真实 MQTT ACL 与隔离资源回收专项；未取得证据前不开放 Broker、Gateway MQTT Driver 或生产可信上行。

## 2026-12-05 · 实测镜像风险与驱动研发解耦

维护者 Windows 实测镜像专项 8/8、Vite+ 490 个受检文件零警告错误、中文 522 文件及文档 107 份。Docker Scout v1.28.0 对固定 AMD64 清单报告 22 项（14 high、7 medium、1 unspecified），退出码 2。审核机制验证通过，但镜像安全未通过，禁止启动。

按维护者要求，实验 Broker 与生产 Gateway 安全准入分离，镜像及扫描退出码不变。无网络 Driver 开发不再等待实验镜像漏洞清零；以本段更新前序研发安排，不放宽真实启动门禁。详见 [镜像风险评审](../MQTT_LAB_IMAGE_RISK_REVIEW.md)。

A9-06c1 新增固定实验接收帧解析与单连接水位门禁：固定 Topic、QoS 1、非 retained、严格 UTF-8、1–2048 字节、紧凑 JSON 往返一致以拒绝重复键及替代编码，仅适用自有模拟发布端。核对 version、UUID v4、正安全整数 sequence、四项固定顺序 Tag、布尔/有限数值、GOOD/UNCERTAIN 非空、BAD/null、空源时间，拒绝额外字段。首个合法完整帧允许订阅中途建立基线；同发布会话连续序号交付，最近相同序号且内容一致返回 null，不推进 freshness；冲突、乱序、缺口、会话变化、畸形输入使旧实例永久失效。后续须由驱动关闭连接并重建实例；真实连接、队列、取消、关闭及 Runner 适配待实现。

本批无网络 Node 22.16.0 实测 9/9、229.498663ms；未执行正式 Windows Vite+、完整类型检查、真实 MQTT/ACL 或容器。ADR 保持 Proposed。

## 2026-12-05 · A9-06c2 推送转读取与暂缓非生产漏洞治理

维护者明确要求不涉及实际部署的漏洞先不用解决。仅供开发测试且不进入生产制品、不会影响开发主机、凭据或正式构建产物的第三方组件，保留风险证据，暂缓专门修复和重复扫描。当前实验 Broker 的 22 项漏洞保留未关闭，不自建第三方补丁，不将镜像漏洞清零列为开发前置。现有镜像及审核退出码不变，未授权启动已知有漏洞的镜像；真实 ACL 仍须取得隔离与权限证据，可另选可信实验 Broker。生产依赖、部署镜像、实际设备权限及可信上行仍严格审查。

A9-06c2 新增 MqttLabReceiveDriver 实现现有 ReadonlyGatewayDriver，以内部只读 MqttLabSubscription 端口隔离 SDK；订阅确认后才允许 read，确认前的有效完整帧可暂存。FIFO 上限 4 帧，单调时钟计量缓存驻留时间，上限 2000ms（达到即拒绝）；读取和接收时均复核旧缓存，重复帧不入队或延长时效。溢出、超龄、非法帧、序号缺口、断线、取消、重复就绪均使实例失效并清空队列，不重放旧 GOOD 样本；只允许一个等待中的 read，连接、等待读取及关闭各有 3000ms 本地门限，外层 Runner 仍保留独立更短的操作/取消预算。关闭先撤销本地状态、拒绝等待操作、清理计时器及 AbortSignal 监听，再且仅一次调用传输关闭；未确认关闭则拒绝，不自动重连。此批端口仍由替身提供，真实 MQTT.js 订阅、SUBACK、Socket 清理与 Registry/Runner 联合验收属 A9-06c3，不宣称已实现真实传输或现场能力。

协作容器 Node.js 22.16.0 实际运行 `node --experimental-strip-types --test apps/gateway/test/mqtt-lab-receive-driver.cases.mjs`：12/12、0 失败/取消/跳过，9134.15497ms；新增源和测试语法检查、TypeScript 5.8.3 严格模式最小采集类型夹具通过。源码 Git Blob 3cdccaeddd025e29dd60dfe54e3bb613990a0f8a，测试 558bb164e187bbcf984aeac0d67fd3c2209d77f7；既有帧解析和模拟发布 fixture 与远端 Blob 一致。无实际 MQTT SDK、Docker、固定 pnpm 或 Vite+，未执行正式 Gateway 类型检查、真实网络或全量 ready。

## 2026-12-05 · A9-06c1/c2 Windows 验收及 A9-06c3 候选

维护者 Windows 在 `9caf5e58` 快进后完成 A9-06c1/c2 增量验收：接收帧 9/9、接收驱动 12/12（9135.9512ms），共享配置 11 个 TSConfig 消费端、中文文案 526 个文件、Gateway 类型检查、Vite+ 494 个受检文件零警告/Lint/类型错误、109 份 Markdown 及 Git 差异检查通过；维护者随后提交两份文件纯格式修改 `6555e533d7e86c8e6ea8cbcc27886bc5d588de1b` 并推送，远端 HEAD 已核实。该证据关闭 A9-06c1/c2 的局部增量门禁，不证明真实协议或完整 ready。

A9-06c3 接入固定 mqtt@5.17.0 的命名导出 connect：通过 manualConnect 先注册监听再建立连接，固定 local `127.0.0.1:18883` / docker `mqtt-broker:1883`、临时 UUID 客户端标识、实验身份 `lab-gateway`、独立 43 字节实验口令；Registry 配置仍只接受 protocol/profile，口令由受控调用方另行传入，不接受 URL、Topic、任意凭据路径或额外属性。只订阅 `adui/lab/mqtt/telemetry/v1`，MQTT 5 clean session、零会话保留、QoS 1、RAP=true、RH=2；仅在成功且无旧会话的 CONNACK 后发出订阅，单一 Topic 的 SDK 授权及实际 SUBACK reason code 均为 1 才就绪。订阅确认前合法提前到达的消息仍由既有 FIFO 暂存，原 Topic/QoS/retain、帧及序号门禁继续生效。禁止自动重连、重订阅、离线 QoS 0 队列及 SOCKS 环境代理回退；模拟发布端也显式关闭该代理。接收最大报文 4096 字节、receiveMaximum=4，仍执行 2048 字节应用载荷门禁。断线、错误、意外重连或重复确认使传输失效；关闭先撤销回调，再等待 SDK endAsync(true) 与实际 Node TCP Socket close 双确认，内部关闭门限 2500ms，小于既有驱动 3000ms；失败尝试 destroy 并拒绝确认清理，移除自有监听。SDK 客户端仅存在于内部装配，不提供 Publish 或设备写入。

固定上游源码依据：[MQTT.js client.ts](https://github.com/mqttjs/MQTT.js/blob/v5.17.0/src/lib/client.ts)、[连接工厂](https://github.com/mqttjs/MQTT.js/blob/v5.17.0/src/lib/connect/index.ts)、[TCP 传输](https://github.com/mqttjs/MQTT.js/blob/v5.17.0/src/lib/connect/tcp.ts)、[SUBACK 处理](https://github.com/mqttjs/MQTT.js/blob/v5.17.0/src/lib/handlers/ack.ts)。连接工厂仅在 socksProxy 未定义时读取 MQTTJS_SOCKS_PROXY，故显式空字符串禁用环境代理回退。SDK 清理可能在 connected=false 时先调用结束回调，故不能只依赖 endAsync 判定 TCP 已关闭。

协作环境 Node.js 22.16.0 在本轮复跑 `node --experimental-strip-types --test apps/gateway/test/mqtt-lab-subscription.cases.mjs`，7/7、0 失败/取消/跳过（2709.001912ms），测试文件 node --check 退出 0；TypeScript 5.8.3 在最小 Node/MQTT 声明与采集类型夹具上对驱动及依赖进行严格 NodeNext 检查退出 0。实际测试的传输源码 Blob `51b70a8f63eb839ef7dc581b84fd792c5e6edc72`、驱动工厂 `7c6a9859a599125afb9abb270641117e53c0d4f5`、测试 `0f2a380d42f0f98c6500bd8b9579c1ffd86d840c` 与远端候选一致。传输测试使用 SDK 事件替身和 Node 原生 Socket 对象，不连接 Broker。新增 Registry 断言和发布端配置断言待维护者实测；协作容器无正式 pnpm/Vite+/Docker，无法解析 GitHub/npm 域名，未执行正式 Gateway 类型检查、完整 ready、真实 MQTT、ACL 或 Docker。

不新增依赖、不修改锁文件、Core、Runner/Host 公共契约、数据库、Broker 镜像及既有 22 项漏洞风险登记。不重复真实镜像扫描，不启用已知风险实验 Broker；A9-06d 真实协议、ACL、固定秘密文件入口及三容器隔离验收仍独立实施，A9-06e 三协议联合采集、A9-07 生产可信身份及准入待后续，不连接真实 PLC/DCS、不开放设备写入及生产上行。PR #272 保持 Draft、Assignee adui-dev，未授权合并。

ADR 保持 Proposed。

## 2026-12-05 · A9-06c3 验收及 A9-06d1 实验采集入口候选

维护者 Windows 从 a7dbedfb 快进后完成 A9-06c3 增量验收：订阅传输 7/7（2636.9781ms）、Adapter Registry 5/5（1587.6726ms）、模拟帧 4/4（74.3742ms）；共享配置 11 个 TSConfig 消费端、中文文案 529 文件、正式 Gateway 类型检查、Vite+ 497 个受检文件零警告/Lint/类型错误、109 份 Markdown 及 Git 差异检查通过。随后六份文件格式化提交 `d58112c057063ff314956f41d764efbd1f3e3625` 已推送，远端 PR #272 HEAD 核对一致。A9-06c3 局部增量门禁通过，真实网络、ACL 和 Docker 尚未验收。

A9-06d1 准备固定实验采集入口：从既有帧解析导出唯一不可变四项 Tag ID；新增 createMqttLabCatalog，布尔运行/报警、数值液位/压力，模拟帧未规定工程物理单位，目录暂保留 null，不推断单位或地址。新增 MqttLabEvidence 验证共享采集契约版本、固定 mqtt-UUID v4 单一会话、批次序列 1–18、首快照与连续增量、每批四项固定顺序和空源时间；首批压力确定六步周期相位，允许中途订阅，随后核对连续相位、运行/报警布尔值、液位 GOOD/UNCERTAIN/BAD 与 BAD/null、压力数值和质量。无效批次永久拒绝，超过 18 批拒绝；最终必须同时满足 18 批/72 样本、三类质量实际覆盖、运行器 COMPLETED、实际交付数匹配、关闭 CLOSED、不隔离、零重试、未被中断才报告 PASS。新 mqtt-lab-main.ts 仅使用固定 docker profile、固定 `/run/secrets/scada_mqtt_gateway_password` 文件和静态 Registry；不接受额外 CLI 参数或用户端点。单来源 Host 复用真实 Runner，推送读取不叠加轮询等待（intervalMs=0）、外层操作 4000ms、取消宽限 500ms、最多 18 批、零重试，保留驱动原缓冲/超时；按实际批次逐条输出 SIMULATION/MQTT JSON，资源未确认则隔离退出，不把凭据或第三方异常写入输出。仅为后续独立实验入口，不接入生产。

协作容器 Node.js 22.16.0 实际运行 `node --experimental-strip-types --test apps/gateway/test/mqtt-lab-evidence.cases.mjs`：8/8、0 失败/取消/跳过（138.263431ms），四份 TypeScript 源与 MJS 测试语法检查退出 0。集成测试使用与基准 Git Blob 一致的真实 Core gateway-acquisition（1d4e02a15c885166884faffca9e99b6f41f7422c）、TagDefinitionCatalog（73789f9c765bd971244e9f5ba947ca2cb61fcb24）、Runner（bc5099b0c596ff7d78bbfc9b1dda767d0b5ec1af）、Host（eb3dd2355b8a2e47b5358bd4f4b17fe7a57e0df5）、接收驱动（3cdccaeddd025e29dd60dfe54e3bb613990a0f8a）及模拟发布 fixture（ac7baa4323b88569bade6acf6c534ad03f000d12），仅替换 MQTT 订阅传输，不伪造 Runner 成功；正常实际交付 18 批、关闭一次，发布缺口仅交付首批、READ_FAILED、关闭一次、零重试。所有候选源码与测试 Git Blob 已与本地测试字节核对一致。TypeScript 5.8.3 严格 NodeNext（含 noUncheckedIndexedAccess 和 exactOptionalPropertyTypes）用实际上述模块及 TagStore/Registry 最小声明夹具局部检查退出 0；不代表正式 Gateway TypeScript 6、Vite+、真实 MQTT.js 或 Docker。

新增 test:mqtt:evidence 纳入 ready 和共享配置门禁；不增加依赖或重生锁文件，不修改 Core/Runner/Host 公共契约、不安排实验镜像漏洞重复扫描或第三方源码修复。当前未新增 Docker 运行编排、未启动 Broker，也未取得真实 ACL；A9-06d2 需准备独立 ACL 与隔离运行验证、外部逐条日志复核及固定镜像启动准入；保留既有 22 项风险登记和未经授权不得启动的门禁。PR #272 维持 Draft、Assignee adui-dev，未合并，不触碰真实 PLC/DCS、生产数据上行、设备写入。

ADR 保持 Proposed。

## 2026-12-05 · A9-06d1 验收与 A9-06d2a 外部证据复核及 ACL 探针候选

维护者 Windows 从 f3df7c7e 快进后完成 A9-06d1 增量验收：采集证据 8/8（136.0903ms）、接收帧 9/9（105.5871ms）、共享配置 11 个 TSConfig 消费端、中文文案 533 文件、正式 Gateway TypeScript 检查、Vite+ 501 个受检文件零警告/Lint/类型错误、109 份 Markdown 和 Git 差异检查通过；第二次 vp check --fix 仍为 501 文件零警告错误。维护者随后提交并推送两份文件的纯格式修改 `6db1765920b6df84afda5fe55bcee5995c34ef72`，远端 PR #272 HEAD 核对一致。A9-06d1 局部增量门禁通过，真实 Broker/ACL/Docker 未验收。

A9-06d2a 新增外部独立日志复核 `scripts/docker-mqtt-evidence.mjs`，以固定发布端六步夹具逐条重新计算 Gateway 输出，不调用 Gateway 内部证据类或信任 PASS。严格接受十八条连续采集和唯一末尾汇总、64KiB 总文本/4096 字节单行、紧凑 JSON（LF/CRLF）、固定外层及字段、同一 mqtt-UUID v4 会话、首快照和连续增量、四项 Tag 全部值/质量/空源时间与确定性相位、72 样本和三类质量、COMPLETED/CLOSED、未隔离及零重试；缺批、额外日志、重复键、错误顺序、虚假汇总拒绝。新增仅位于 MQTT 模拟器的 `acl-probe.mjs`，由受控调用方传入 SDK 工厂和两个不同的固定实验口令，连接固定 docker 端点，独立 UUID、clean session、无重连/重订阅/代理。匿名和错误口令需实际 CONNACK 134/135；授权连接须声明 maximumQoS=1 与 retainAvailable=false；Gateway 固定 Topic 订阅需 QoS 1；发布端固定 Topic 及固定通配过滤器允许 SUBACK 1 或明确 135（不将订阅确认当作读授权）。Gateway 越权发布固定 Topic、发布端越权发布固定拒绝 Topic 均要求关联真实 PUBLISH/PUBACK 消息 ID 与拒绝码 135；授权发布要求 PUBACK 0、Gateway 实际收到唯一随机会话帧且 QoS 1 非 retained，发布端同次保持连接但不收到遥测，正向交付后继续观察 1000ms。断线、错误、缺失实际确认、越权交付、未确认关闭均失败；3000ms 单项门限，SDK 结束与 TCP Socket close 双确认，错误不回显口令或第三方原始异常。探针不向生产驱动暴露 Publish；未新增自动执行网络的脚本。

固定上游依据：[MQTT.js v5.17.0 client.ts](https://github.com/mqttjs/MQTT.js/blob/v5.17.0/src/lib/client.ts)、[ACK 处理](https://github.com/mqttjs/MQTT.js/blob/v5.17.0/src/lib/handlers/ack.ts)、[Store](https://github.com/mqttjs/MQTT.js/blob/v5.17.0/src/lib/store.ts)、[错误类型](https://github.com/mqttjs/MQTT.js/blob/v5.17.0/src/lib/shared.ts)、[mqtt-packet v9.0.2 parser.js](https://github.com/mqttjs/mqtt-packet/blob/v9.0.2/parser.js)、[Mosquitto v2.1.4 handle_publish.c](https://github.com/eclipse-mosquitto/mosquitto/blob/v2.1.4/src/handle_publish.c)、[CONNACK 生成](https://github.com/eclipse-mosquitto/mosquitto/blob/v2.1.4/src/send_connack.c)。MQTT.js 成功发布回调经 outgoingStore.del 可能返回原 PUBLISH，拒绝订阅的 ErrorWithSubackPacket 含 packet 而不保证 code；探针以实际 packetsend/packetreceive 配对及原始 ACK 为准，替身按该固定版本契约修正。

协作容器 Node.js 22.16.0 实际执行 `node --test scripts/docker-mqtt-evidence.cases.mjs apps/mqtt-simulator/test/acl-probe.cases.mjs`，13/13、0 失败/取消/跳过（5097.470433ms），四份 MJS `node --check` 通过。日志复核 6/6（任意首相位、LF/CRLF、缺批/额外日志、会话/序号、值/类型/质量/源时间/周期、虚假汇总和超限/重复键）；ACL SDK 替身 7/7（两种 SUBACK 策略、认证拒绝报文、错误口令被误接受、无 PUBACK、错消息 ID、越权发布/交付、断线、能力声明、无正向交付真实超时、关闭失败及非法凭据）。使用真实 Node Socket 对象验证关闭/监听回收，但未建立网络连接。实际测试字节与候选 Git Blob 一致：日志复核 b8fde16c495ff145d133757446f84434a8aa098d、日志测试 4732515f8e9c636b765091325c8a64e43e78ce4a、探针 28eaa24cda66fb7e67a8614a22b78c40e21d9800、探针测试 5d1500656b6efc829b752a82fc0f565332af29f1；既有发布 fixture ac7baa4323b88569bade6acf6c534ad03f000d12 与远端一致。

新增 test:mqtt:logs 与 test:mqtt:acl:probe 进入 ready 及共享配置门禁，均不联网。不改生产 Gateway/Core/Runtime/Host、依赖、锁文件、镜像或既有 22 项实验漏洞风险登记，不重复扫描，不启动 Broker。ACL 探针仅为受控调用候选，尚未接入真实 SDK 入口或 Docker 编排；能力声明不等于实际 retained/QoS 2 负向请求拒绝，后者仍待真实实验。后续 A9-06d2b 实现独立隔离容器、固定秘密文件、显式启动准入与证据复核/清理编排，再按风险评审和维护者明确实验启动授权执行真实 MQTT/ACL；A9-06e、A9-07 待后续。协作环境无正式 pnpm/Vite+/Docker、无法解析 GitHub/npm DNS，未执行正式共享配置、中文文案、Vite+ 或文档检查，也未加载真实 SDK、运行 Broker、真实 ACL 或完整 ready。PR #272 保持 Draft、Assignee adui-dev，不合并、不连接现场设备、不开放生产写入或可信上行。

ADR 保持 Proposed。

## 2026-12-05 · A9-06d2b 隔离编排与实际 SDK 入口候选

上一轮对话中断后核对远端：A9-06d2a 提交 `80182df011601983c0ebcec53f3f1770c7ad0075` 已位于 PR #272，父提交 `6db1765920b6df84afda5fe55bcee5995c34ef72`，15 文件、847 行新增/1 行删除；PR 描述已更新、Assignee adui-dev、Draft，未合并。无需恢复或重复提交；维护者尚未提供该批正式 Windows 验收，保持候选状态。

A9-06d2b 新增 `deploy/docker/Dockerfile.mqtt-lab`，复用仓库现有固定 Node 24.18.0 build/runtime 索引与 pnpm 12.23.0，生产过滤、冻结安装、忽略安装脚本；独立 publisher、acl-probe、gateway 镜像目标，Gateway 目标不复制模拟器源码，不改依赖及锁文件。新增 `compose.mqtt-lab.yaml` 与无口令 `mqtt-lab.env`：固定项目、Linux AMD64、单 internal bridge、无宿主端口/任意卷/Docker Socket/宿主网络/生产环境配置，所有服务仅 profile 显式选择。Broker 与 ACL 探针属于 mqtt-acl 阶段；Broker、发布端、Gateway 属于 mqtt-acquisition 阶段，未来受控 Runner 必须先确认 Broker 就绪、完成 ACL 及退出证据，再开始持续采集，不能同时运行探针与采集。Broker UID/GID 1883，其余 1000，read_only、全部 capability drop、no-new-privileges、init、no restart、固定 pids/CPU/内存/停止预算、noexec/nosuid/nodev tmpfs；Broker /mosquitto/data 与 /mosquitto/log 额外 tmpfs 覆盖基础镜像 VOLUME。两份秘密文件路径由未来受控 Runner 单独提供，Compose 不接收口令环境变量；发布端仅挂发布秘密，Gateway 仅挂网关秘密，Broker 和单次探针需要两份。不得将 Compose file secrets 的 UID/GID/mode 语义推断为 Windows 实际可读性或隔离证据，待运行时 inspect 与权限复核。当前 22 项镜像风险无单次启动批准，候选 Compose 显式覆盖 Broker 入口为中文拒绝并退出 1；不提供 up/run 命令、不创建口令或资源，不修改原镜像 Dockerfile/扫描退出码。后续只能在独立风险准入后变更此入口，不能把 profile 或任意环境变量视为批准。

新增 `apps/mqtt-simulator/src/acl-probe-main.mjs`：加载固定 MQTT.js 命名 connect，仅接受零额外参数与两份固定 secret 文件，通过已有探针执行独立 ACL 验证，成功仅输出单条 SIMULATION/MQTT/aclVerification 紧凑 JSON，失败固定中文且退出非零，不回显第三方异常或口令。扩展 `scripts/docker-mqtt-evidence.mjs` 的 validateMqttAclEvidence，严格校验单条、4KiB 总量、紧凑 JSON/重复键、外层和 13 个固定字段、匿名和错口令 134/135、Gateway SUBACK 1、发布端精确和通配订阅 1/135、两个越权 PUBACK 135、授权 PUBACK 0、1 次授权/0 次越权交付、1000ms 观察、CLOSED；只验证探针证据，不代替网络或运行时隔离实测。

协作容器 Node.js 22.16.0 实际运行 `node --test scripts/docker-mqtt-lab-config.cases.mjs scripts/docker-mqtt-evidence.cases.mjs apps/mqtt-simulator/test/acl-probe.cases.mjs`，22/22、0 失败/取消/跳过（5096.124918ms）：6 项新增编排静态、9 项外部证据（原 6 项 Gateway 日志及新增 3 项 ACL）、7 项原 ACL SDK 替身。4 份新增或修改 MJS 语法检查通过；PyYAML 6.0.3 独立解析实际候选配置、核对四服务、网络、用户和禁止项；本机执行配置所列拒绝入口，实际退出 1，stderr 固定中文、stdout 为空，不执行 Broker。新增/修改 7 个文件的远端 Blob 与本地实际测试文件逐一一致；静态测试读取的既有 Gateway 入口、发布端入口及 .dockerignore 与基准 Blob 80390c48ca0496d9913dfaff1f4f44ac6649e1c9、8be141b8ebe1964015b5a598801f24fdce0d0a19、31111946ef7fbc352e9be3aea64b8ff2a837c907 一致。

新增 test:mqtt:docker:config 纳入 ready 与共享配置门禁，既有 test:mqtt:logs 现包含 9 项。协作环境无固定 pnpm/Vite+/Docker，未执行正式 config:check/messages:check/Vite+/文档检查、Docker Compose config、镜像构建、真实 MQTT.js 加载、真实 ACL、网络和 secret 挂载验证；YAML 解析与 Shell 拒绝探针不能代替 Docker 验收。下一阶段 A9-06d2c 受控本机 Runner、真实 Compose 规范化配置与实际 inspect、秘密生成/回收、分阶段 ACL/采集证据及异常清理；真实启动仍须独立风险准入与明确授权。现有实验 Broker 22 项风险保留，不重复扫描、不自行维护第三方源码、不改变生产准入，不触碰现场设备或生产数据上行。PR #272 维持 Draft、Assignee adui-dev，不合并。

ADR 保持 Proposed。

## 2026-12-05 · A9-06d2a/b 验收及 A9-06d2c1 只读本机预检候选

维护者 Windows 从 `6db17659` 快进至 `15f7f3ff` 后完成 A9-06d2a/b 累计增量验收：外部证据 9/9（85.5053ms）、ACL 探针替身 7/7（5132.8354ms）、编排静态 6/6（74.9519ms），共享配置 11 个 TSConfig 消费端、中文文案 541 个文件、Vite+ 507 个受检文件零警告/Lint/类型错误、109 份 Markdown 及 Git 差异检查全部通过。五文件纯格式提交 `7e133c5218389f01e82a47616e733ad2f1153898` 已推送，远端 PR #272 HEAD 核对一致。关闭 A9-06d2a/b 局部增量门禁；E-218 的正式 Windows 替身回归通过，不代表真实 SDK/ACL 验收。

A9-06d2c1 新增 `scripts/docker-mqtt-lab-preflight.mjs`，复用既有 Windows 本机 Docker Desktop 命名管道及 Linux Engine、Compose V2/V5 连接预检；本阶段仅调用固定架构查询、按 `com.docker.compose.project=adui-scada-mqtt-lab` 标签查询容器（含停止容器）、网络、卷残留和双 profile 的 Compose `config --format json --no-path-resolution --no-env-resolution`。固定项目、文件、env 文件和参数，不使用 shell 拼接，不接受额外 CLI 参数或远程连接。新增 `deploy/docker/mqtt-lab.preflight.env` 仅含两个未创建的秘密文件占位路径，不含口令，不创建任何凭据，不读生产根 .env；现有 MQTT 实验 env 与 Broker 拒绝入口不变。规范化 JSON 限制 128KiB，核对唯一 internal bridge、精确四服务、双阶段 profiles、固定镜像及构建目标、角色秘密文件、非 root、只读根、cap_drop、no-new-privileges、全部 tmpfs 及 CPU/内存/PID/停止预算；要求 Broker 固定拒绝启动入口，拒绝额外字段、任意端口/挂载/特权/执行覆盖，允许明确等价的空网络/默认命令/字节表示。Docker 查询失败、异常、非 AMD64 或项目标签资源残留立即失败，不自动清理、不输出原始 stderr、stdout 或凭据；只输出固定 `PREFLIGHT_PASS` 汇总，同时 `brokerStarted=false`、`startupAdmitted=false`。

协作容器 Node.js 22.16.0 实际执行 `node --test scripts/docker-mqtt-lab-preflight.cases.mjs`：8/8、0 失败/取消/跳过（最终复跑 76.94858ms），两份 MJS node --check 通过；直接传入额外参数实际退出 1，未调用 Docker。测试覆盖固定规范化替身及等价默认表示、未知项目字段/外部网络、端口/挂载/特权/资源限制/构建及执行配置、启动门禁/跨角色秘密、固定五项只读命令、架构/残留早停、查询失败/畸形/超限/脱敏、占位环境文件。另使用 PyYAML 6.0.3 解析与远端一致的实际 Compose YAML（Blob `518f9724a1995bccbc6f7044ad21d561567b983b`），按已核对的上游类型构造规范化模型夹具并通过验证；这不是实际 Docker 输出。最终三份候选 Git Blob 与本地实测字节一致：预检源码 `83e9607389bf45478e985392c49e1fe8d4320bac`、测试 `06b0da3a89c968eb0123b4d1bf348ea53679432c`、环境占位 `46e3773428f8723cea7a9433e082db126134c13b`。

固定版本接口依据：[Compose v5.8.1 config.go](https://github.com/docker/compose/blob/v5.8.1/cmd/compose/config.go)、[compose-go v2.17.0 类型](https://github.com/compose-spec/compose-go/blob/v2.17.0/types/types.go)、[字节序列化](https://github.com/compose-spec/compose-go/blob/v2.17.0/types/bytes.go)、[规范化](https://github.com/compose-spec/compose-go/blob/v2.17.0/loader/normalize.go)。新增 `test:mqtt:docker:preflight` 进入 ready，真实只读 `docker:mqtt:lab:preflight` 不进入 ready。协作环境未安装 Docker、固定 pnpm 或 Vite+，未取得实际 Compose 输出、真实共享配置/中文/文档/Vite+ 检查。预检只证明该时刻的目标模型和项目标签残留查询，不证明容器实际网络隔离、秘密文件权限或不存在未标记同名资源，更不代表启动准入。A9-06d2c2 后续补齐受控运行阶段、实际 inspect、秘密生成/回收及异常清理；真正启动须另行明确风险准入。保留现有 22 项非生产漏洞登记、固定拒绝、生产准入和锁文件，不重复扫描、不构建或启动 Broker，不连接现场设备。PR #272 保持 Draft、Assignee adui-dev，不合并。

ADR 保持 Proposed。

## 2026-12-05 · E-219 MQTT 规范化秘密目标修复

维护者 Windows 从 `7e133c52` 快进至 `88443317`：本机预检 8/8（83.3295ms）、隔离编排 6/6（72.038ms）、共享配置 11 个 TSConfig 消费端、中文文案 543 个文件、109 份 Markdown、Git 差异检查通过；Vite+ 509 个受检文件零错误但三条 typescript(unbound-method) 警告，位置为预检测试中直接传递 fixture.run 的三处。实际 `docker:mqtt:lab:preflight` 到达 mqtt-broker 服务模型校验后报告固定契约不一致并退出 1。格式化提交 `9996af61d59afe51f37d7531edb555a2231bfa3c` 已推送，远端 PR #272 HEAD 核对一致。A9-06d2c1 尚未通过，不以脚本链最终退出码 0 或格式提交说明替代零警告和真实 Docker 证据。

源码复核确认 Docker Compose v5.8.1 使用 compose-go v2.17.0；其 `transform/secrets.go` 的 defaultSecretMount 将短格式 secret 补全为 `{ source, target: "/run/secrets/" + source }`，`transform/defaults.go` 注册该转换，`loader/loader.go` 默认执行 SetDefaultValues。旧预检仅接受 `{ source }`，旧夹具亦缺少明确的默认 target。协作环境以与 9996af61 远端源码一致的旧校验器及基于既有实际 YAML 的规范化夹具复现：四服务加入该默认 target 即首先拒绝 mqtt-broker。该缺陷已确认并与维护者错误吻合，但维护者未提供原始 Compose 模型，不断言它是现场失败的唯一原因。三条未绑定方法警告的原因则由实际 Lint 日志及对象方法声明直接确认。

固定上游依据：[Compose go.mod](https://github.com/docker/compose/blob/v5.8.1/go.mod)、[compose-go secret 规范化](https://github.com/compose-spec/compose-go/blob/v2.17.0/transform/secrets.go)、[默认值注册](https://github.com/compose-spec/compose-go/blob/v2.17.0/transform/defaults.go)、[加载流程](https://github.com/compose-spec/compose-go/blob/v2.17.0/loader/loader.go)。

最小修复：fixtureRunner 的 run 改为闭包箭头函数，保留现有三处调用、五项命令断言及全部旧测试。规范化服务秘密时仅将恰好具有 source 与对应 `/run/secrets/<source>` 默认 target 的对象转换为旧等价表示，之后仍进行完整服务深比较；不接受其他路径、跨角色 source、额外 uid/gid/mode、重复或缺失秘密。新增脱敏差异诊断，列出固定期望字段名，对所有未知键仅报告“额外字段”，不回显未知键名、任何配置值、路径、口令、原始 Docker 输出。未改变 Compose、CLI 参数、Broker 拒绝入口、固定隔离门禁、依赖或锁文件。

协作环境 Node.js 22.16.0：复制维护者格式化后两份远端源码并用 Git Blob SHA 核对完全一致（旧预检 `457f83ff87bc1b91062fc89699d52f24ffd9b6c9`、旧测试 `d02f3520cb83a55cbe86f871fd2a622c932addb5`），旧测试 8/8 通过，独立补全默认 target 的旧校验器复现 mqtt-broker 拒绝；修复后实际执行 `node --test scripts/docker-mqtt-lab-preflight.cases.mjs` 11/11、0 失败/取消/跳过（68.659498ms）。新增三项覆盖四服务明确默认 target 及混合旧表示、十二组非法秘密配置、仅允许固定字段名的诊断。两份 MJS 语法检查通过；基于既有 YAML 规范化夹具再次验证默认目标通过、错误目标拒绝且诊断 secrets；CLI 额外参数实际退出 1，无 stdout、固定中文 stderr。修复后实际测试字节与 Git Blob 一致：源码 `0de921f2df294b5552ed65328519741adbd2e4d4`、测试 `394c7ee1f99d335e9b2bd316fbe5885df7d83097`。无 Docker、正式 pnpm/Vite+，尚未运行真实 Compose 或正式质量链，不能宣告现场故障已关闭。

仍须维护者 Windows 复验 11/11、编排 6/6、正式 Vite+ 零警告零错误及真实只读 Docker 预检。若仍失败，保留脱敏差异字段诊断，不自动放宽契约或启动容器。E-219 保持待复验；实验 Broker 22 项风险登记、固定启动拒绝、生产安全准入不变，不重复扫描、不生成凭据、不连接现场设备。PR #272 保持 Draft、Assignee adui-dev，不合并。

ADR 保持 Proposed。

## 2026-12-05 · E-219 关闭及 A9-06d2c2 会话核心候选

维护者 Windows 从 `9996af61` 快进至 `be6c9e76`，MQTT 预检 11/11（81.2527ms）、编排 6/6（73.9537ms）、共享配置 11 个 TSConfig 消费端、中文文案 543 个文件、Vite+ 509 个受检文件零警告/Lint/类型错误、109 份 Markdown 与 Git 差异检查均通过；实际 Docker 只读预检输出 `PREFLIGHT_PASS`、serviceCount=4、residualResources=false、brokerStarted=false、startupAdmitted=false，退出码 0。单文件纯格式提交 `4868ed468b2f3d5f3b193804302e39e372b15e7f` 已推送，远端 PR #272 HEAD 核对一致。E-219 和 A9-06d2c1 关闭；真实预检证明当时实际 Compose 规范化及项目标签资源查询通过，不代表实际容器隔离、Broker 启动许可或协议验收。

A9-06d2c2 新增 `scripts/docker-mqtt-lab-session.mjs`，将未来独立受控 Docker 执行端口的会话顺序固化：独立风险准入、只读预检、一次性秘密文件、仅停止状态的资源准备与隔离核验、Broker 就绪、ACL 探针退出码 0/非 OOM 及外部证据复核、ACL 探针移除且仅 Broker 运行、连续遥测采集、Gateway 与 Publisher 退出码 0/非 OOM、Broker 仍运行及 Gateway 外部逐批证据复核、资源回收与秘密文件回收。预检固定结果不等于准入；准入/预检失败不得创建或清理其他项目资源；资源准备已进入即使部分失败也调用本次资源回收端口。资源回收要求容器/网络/卷均为零，失败仍尝试本次秘密文件回收；阶段错误和回收错误分别以固定中文聚合，不回显原始错误/日志。复用 validateMqttAclEvidence 与 validateMqttGatewayEvidence，不复制协议判定。仅全部证据与清理通过才返回 SESSION_PASS；当前无真实 Docker 执行端口、无启动 CLI，无实际风险授权或真实运行通过声明。执行端口后续必须按实际容器/网络身份、源挂载、隔离、退出、资源归属与期限提供证据，不得只凭任意布尔值或环境变量接通真实启动。

秘密文件租约使用操作系统临时目录的唯一 mkdtemp 子目录，独立随机 32 字节 base64url 口令（43 字节、无换行、不得重复），固定两文件名，wx 独占创建、POSIX mode 0600，只将路径交给执行端口；不写根 .env、不把口令放入 CLI、环境或日志。记录目录和文件 dev/ino 身份，清理前核对身份，逐个 unlink 已创建文件，仅 rmdir 本次空目录；不递归删除未知文件或身份变化的对象，成功回收幂等，异常回收不报告成功。此机制不承诺防御同一用户权限下的恶意并发竞态，也不把 Windows mode 0600 当成 NTFS ACL 证明；真实运行前须核验本机秘密目录位置、权限、Docker Desktop 挂载来源与容器用户可读性。若目录身份无法确认，停止并保留现场，不自动删除。删除文件并非磁盘安全擦除，也不等同于撤销尚未退出的 Broker 内存凭据。

协作容器 Node.js 22.16.0 实际运行 `node --test scripts/docker-mqtt-lab-session.cases.mjs` 最终 10/10、0 失败/取消/跳过（86.780098ms）；两份 MJS node --check 通过。实际创建独立随机秘密文件、POSIX 0700/0600 权限核对、幂等回收、不同租约互不影响、保留未知文件、替换文件身份拒绝及测试临时目录回收通过；流程测试仅使用受控执行端口替身，但直接导入与当前远端一致的外部证据校验器（Blob `aa40647daf8fbfedbf431900c976d08140cdd7cb`）及发布端夹具（Blob `ac7baa4323b88569bade6acf6c534ad03f000d12`），覆盖独立准入/预检早停、部分准备回收、Broker/ACL/探针退出早停、非零退出/OOM/不完整采集拒绝、回收失败以及双重故障脱敏。两份最终源码与本地实测 Git Blob 一致：会话 `468bbc96c932951bde218c1e749e82a6c0deda51`、测试 `ee09d56d5a6b33c23b35e85b3aef253aa931c33d`。本机测试生成的随机秘密仅用于测试，未提交或回显。

新增 `test:mqtt:docker:session` 纳入 ready 和共享配置；本轮无固定 pnpm/Vite+ 或 Docker，尚未执行正式 Vite+、Windows 文件权限与回收、真实运行时 inspect、真实 ACL/采集/容器清理。执行端口的有界命令、取消、实际资源身份核验和 Docker 装配仍待实现；会话核心替身 PASS 不构成真实运行证据。保留现有 Compose Broker 拒绝入口、22 项非生产风险登记及生产准入，不重复扫描、不自行修复第三方 Broker、不连接真实设备。PR #272 保持 Draft、Assignee adui-dev，不合并。

ADR 保持 Proposed。

### 2026-12-05 · A9-06d2c2 Docker 运行时身份核验候选

新增内部 Docker 运行时命令层 `scripts/docker-mqtt-lab-runtime.mjs`，基于后续创建阶段提供的独立随机项目名、完整容器/镜像及网络 ID 台账，核对实际 inspect 的角色标签、名称、镜像、环境与命令、固定拒绝入口、非特权只读配置、资源限制、internal bridge 与角色秘密挂载；仅接受固定 Windows 路径或明确的 Desktop 主机挂载表示。命令不显示输出，查询及停止/删除各 30 秒、等待退出 60 秒、日志 64 KiB 上限。等待码和 inspect 退出状态交叉核对；发布端仅在 Gateway 正常退出后停止，ACL 探针正常退出后按 ID 移除。删除前核对归属、删除后按 ID 查询且复查项目标签容器/网络/卷为零；不删除未知对象、卷或镜像。会话核心仍负责协议证据校验和顺序门禁，尚未装配创建阶段或启动入口。

协作 Node.js 22.16.0 实际执行 `node --test scripts/docker-mqtt-lab-runtime.cases.mjs`，12/12、0 失败/取消/跳过（97.196505ms），两份 MJS 语法检查通过。源码 Git Blob f11ad692f8805ae00eead8fe9c42dc0c6acca4b9、测试 e6a755b4681d0f0b2c9c3b91f4117915dd963cab，与协作本地测试文件一致。用例仅模拟 Docker 输出与资源副作用，覆盖准备、归属、镜像、入口、跨角色挂载、额外权限和网络、退出、日志上限、停止、精确回收、残留与命令失败。新增 test:mqtt:docker:runtime 纳入 ready 和共享配置。

本批不调用真实 Docker；未核验固定 pnpm/Vite+、Windows NTFS ACL、Desktop 实际 Mounts/HostConfig 兼容性、镜像构建来源、资源创建台账或超时后 Engine 端状态。独立项目名尚未与现有固定 Compose/预检装配；30/60 秒仅是单次 CLI 期限，不是会话全局取消或 Engine 端终止证明。该模块只接受未来可信创建阶段提供的台账，不能将调用方传入 ID 当作创建归属的证明；不得提供用户输入台账或公开清理入口。现有 Broker 固定拒绝入口、22 项风险登记和生产准入不变，未启动 Broker，不重复扫描、不连接现场设备，PR #272 保持 Draft、Assignee adui-dev，不合并。

ADR 保持 Proposed。

### 2026-12-05 · A9-06d2c2 停止态准备端口候选

继续使用现有固定 Compose 文件，不复制或放宽隔离参数。新增内部准备端口：独立 128 位随机项目名、空项目标签与名称冲突检查、固定本地四镜像 linux/amd64 完整 ID 检查、只含角色秘密路径的临时环境文件；规范化配置仅允许独立项目资源名称及角色文件路径变化，固定服务契约及 Broker 拒绝入口仍严格比对。采用 [Compose create 官方参数](https://docs.docker.com/reference/cli/docker/compose/create/) `--no-build --pull never --no-recreate`，120 秒单次 CLI 门限。创建后由本次空基线、随机项目、完整 ID、预期名称、角色标签、预检镜像 ID 发现资源台账；复用实际运行时 inspect。台账不对外接收，部分失败回收仅限已确认 created 且未运行容器、归属确认且无连接的网络；不自动删除未知、运行中容器、卷或镜像。创建失败或超时后即使当次资源查询为空仍不报告回收通过，不保证 Engine 端晚到操作已终止。独立环境文件仅保存路径，按身份逐个移除；不写根 .env，未确认身份时保留现场。仅已验证的 Node 替身流程，实际 Compose、镜像构建来源、Windows 权限、挂载及运行时仍待验收。不提供真实启动入口，不连接设备，不改变 Broker 22 项风险及生产准入，ADR 保持 Proposed。

### 2026-12-05 · A9-06d2c2 显式停止态实际验收入口

新增 `docker:mqtt:lab:stopped`，必须且仅接受 `--confirm-stopped-only`。复用现有 Windows 本机 Docker 连接、只读预检、停止态资源准备及精确回收；依赖预先存在的四个固定本地镜像，不自动构建、拉取或启动。以两个含非法口令字符且长度不符的固定占位内容复用角色文件租约，不生成真实凭据，不改变原随机口令生成契约。准备失败仍尝试回收本次资源及占位文件；仅准备及两类回收证据均通过才输出 STOPPED_PREPARATION_PASS，brokerStarted 与 startupAdmitted 均为 false。真实命令不进入 ready，替身测试进入 ready；本入口不是协议验收或风险准入。

协作环境 Node.js 22.16.0 实际执行停止态入口替身 5/5、无失败/跳过（71.956101ms），两份新 MJS 语法检查通过，未传确认参数实际退出 1；新入口源码 Git Blob 91cf9c4fc098317fe6be878ebe3136d8328e2584、测试 efa8670a1bd1902628fff8bf901dad6c2f70b888 与本地测试字节一致。新增占位租约用例及改动后的完整会话回归、正式 Vite+、Windows ACL、Docker 实际创建和 inspect 尚未执行。协作容器无 Docker/pnpm，不能将替身结果当作真实隔离或镜像来源证明。保留 Broker 固定拒绝、22 项风险登记及生产准入。PR #272 保持 Draft、不合并。

ADR 保持 Proposed。

### 2026-12-05 · A9-06d2c2 Windows 累计回归与 E-221 修复候选

维护者从 c9afcb35 快进至 89a0d36b，实际执行预检 13/13（98.9696ms）、会话 11/11（133.2547ms）、运行时 12/12（83.0189ms）、准备 7/7（85.6877ms）、停止态入口 5/5（67.5659ms）、外部日志 9/9（75.0083ms），累计 57/57、无失败/取消/跳过；共享配置 11 个 TSConfig 消费端、中文 551 文件、109 份 Markdown、Git 差异检查通过。Vite+ 格式化后 699 文件格式正确、517 受检文件零错误但四条 require-array-sort-compare 警告，均在运行时资源集合比较；E-220 原警告消失，关闭 E-220，E-221 待复验。维护者七文件格式提交 a04818299c9d1c5789fbe2adca7f606043fab6e9 已推送并核对远端 HEAD。未提供真实停止态 Docker 执行结果。

最小修复按 UTF-16 码元显式比较本模块六处排序，保留原字典序及集合严格相等门禁；新增逆序枚举与同数量身份漂移拒绝回归。协作 Node 22.16.0 基准文件与远端 Blob 一致，旧测试 12/12；候选两份 MJS 语法通过，运行时 13/13（70.358691ms），最终源码 47970d78754ae0279483f75857ea9ee6379df83c、测试 2273a0c97f95a1d0999902742d70761fae6b5a53 与实测字节一致。仅重跑运行时专项、正式 Vite+、中文/文档/差异检查，确认零警告后方可进入独立停止态 Docker 实验。协作环境无 pnpm、Vite+、Docker；真实停止态、NTFS ACL、镜像来源和独立启动准入未验收。保留固定 Broker 拒绝入口、22 项风险登记及生产准入，不构建或启动容器，不合并 PR #272。

ADR 保持 Proposed。

### 2026-12-05 · A9-06d2c2 E-221 关闭与停止态前置条件诊断

维护者 Windows 在 090497b5 实际运行 MQTT 运行时 13/13（88.1915ms），无失败、取消或跳过；Vite+ 699 个文件格式正确、517 个受检文件零警告/Lint/类型错误；中文文案 551 文件、Markdown 109 份、Git 差异检查通过。E-221 关闭。结合上一轮未修改的五组专项，累计功能回归 58 项通过，不重复要求已通过的其他专项。

维护者执行 `docker image ls --filter "reference=adui-scada-mqtt-lab/*:local"` 返回空列表，随后显式停止态验收输出通用失败并退出 1。确认四个本地镜像准备条件尚未满足，不能从通用诊断断言唯一实际失败阶段或资源回收结果。既有脚本不得隐式构建、拉取或启动。补充固定阶段诊断及多项回收故障分别输出：只读预检、占位路径、项目基线、四个固定镜像角色、环境文件、Compose 配置、停止态创建、身份台账、隔离核验；未知阶段、外部 AggregateError、原始 Docker 输出及路径不回显。原创建与清理门禁不变。

协作容器 Node.js 22.16.0 对三份与候选 Git Blob 完全一致的 MJS 执行 node --check，实际停止态入口测试 7/7（66.035669ms），无失败、取消、跳过；新增缺少镜像的真实准备端口替身组合及未知阶段/外部聚合错误脱敏用例。实际用上一批格式化前、断言相同的准备测试 Blob a0da10f639648adb485819d894cfc8be50f37790 对新准备源码回归 7/7（87.626742ms），未使用最新格式化版测试文件；未传确认参数 CLI 实际退出 1、stdout 0 字节。最终准备源码 6f7fceb80b3d27960fe552428c2895a1619cac36、入口 5c2fa1eee98a1630a3b60b8c129ff4a2f63f64f2、入口测试 eb5b473deb5b31ef4f2078076f36dc7f14d57812。协作环境没有固定 pnpm/Vite+ 或 Docker，最新 Windows 正式质量检查与真实停止态仍待复验。

仅在维护者显式操作的本机 Docker Desktop Linux 引擎构建固定 Dockerfile 的四个 linux/amd64 实验镜像：adui-scada-mqtt-lab/broker:local 使用 deploy/docker/Dockerfile.mqtt-broker-lab；其余使用 deploy/docker/Dockerfile.mqtt-lab 的 acl-probe、publisher、gateway 目标。构建上下文为仓库根目录，基础镜像摘要、工具链及冻结安装约束不变；构建可能联网获取基础镜像与依赖，不启动实验服务，不等同镜像来源/安全准入。构建及四镜像检查通过后才单独执行 docker:mqtt:lab:stopped，仍要求 STOPPED_PREPARATION_PASS、brokerStarted=false、startupAdmitted=false、资源和占位文件回收确认。未启动 Broker，22 项风险登记及生产准入不变，PR #272 保持 Draft。

ADR 保持 Proposed。

### 2026-12-05 · A9-06d2c2 四镜像构建与停止态回收专项

维护者从 090497b5 快进至 4f334d78，准备和停止态入口各 7/7；首次 vp check 仅有停止态入口格式问题，vp check --fix 后 517 个受检文件零警告错误，纯格式提交 0a8f14a050c16f76fc3da3106f3f4043c0989eca 已推送并核对一致。该 HEAD 再执行准备 7/7（88.047ms）、停止态入口 7/7（75.4538ms）、Vite+ 699 个文件格式正确、517 受检文件零警告/Lint/类型错误、中文 551 文件、Markdown 109 份、Git 差异检查均通过；累计六组不同专项 60 项通过，不重复要求其余已通过专项。

维护者通过本机 Docker Desktop desktop-linux、固定 linux/amd64 Dockerfile 与冻结依赖图实际成功构建四镜像：broker（57.4s，列表 ID f1aaf11dabef）、acl-probe（73.6s，5f70a33b85b9）、publisher（18.9s，4effa00bc662）、gateway（42.2s，8f0752c6625f）。构建日志与本地镜像列表通过；未宣称完整镜像来源认证、风险关闭或启动准入，不要求重新构建或重复扫描。实际 docker:mqtt:lab:stopped --confirm-stopped-only 仅输出停止态资源回收未确认，退出 1；按现有控制流准备与隔离检查未报失败，占位文件回收未报失败，但 Docker 容器/网络/卷和临时环境文件均未取得独立零残留证据。没有原始错误或残留列表，不能断言实际回收失败的唯一原因。

本批修复已确认的诊断及跨随机项目具名残留检查缺口（E-222）：新会话创建前查询实验名称范围内的容器、网络、卷，发现具名资源则停止，不接管或删除前次资源；保留原精确项目标签及名称检查。清理按本次完整 ID 查询结果、身份/停止状态、删除及删除后确认分别记固定阶段和角色；单个失败不阻止其余已知资源回收、独立残留检查和环境文件回收。未知对象保留，禁止强制删除，不使用全局 prune，不输出 Docker 原始输出、任意诊断内容或文件路径。诊断改进不等于真实回收根因修复，待维护者先查询实际残留再复验；有残留不得重跑或盲目清理。

协作 Node.js 22.16.0 对四份最终 Git Blob 完全一致的 MJS 执行 node --check 全部通过，实际 node --test 同时运行准备与停止态入口两份仓库候选测试，18/18（111.139451ms），无失败、取消或跳过；准备 10 项、停止态入口 8 项，新增前次具名残留阻断、角色删除故障与独立残留查询、多项确认故障及固定诊断白名单。最终准备源码 c2f989350510d7ec613bfa0cd4a301b6e4b4a75a、准备测试 351289fcd99f6e43e110015bad28ae4fc8687cc0、停止态入口 b79cdad7120b383f134d695d34650f64a7666442、入口测试 bbb5b2ba43e93963af2b177f9032019c4eec1623。实测使用 Docker 替身和真实本机临时环境文件，非 Windows/Docker 实验。正式 Vite+、实际回收复验、NTFS ACL 和独立启动准入待完成；保留 Broker 固定拒绝、22 项风险登记及生产准入，PR #272 保持 Draft，不合并。

ADR 保持 Proposed。

### 2026-12-05 · A9-06d2c2 真实停止态验收通过；Windows NTFS 占位权限候选

维护者从 0a8f14a0 快进至 d9f0ca10，实测准备 10/10（91.5607ms）、停止态入口 8/8（75.7775ms），无失败、取消、跳过；Vite+ 两轮零警告/Lint/类型错误（699 格式文件、517 受检文件），中文文案 551、Markdown 109 份、Git 差异检查通过。维护者随后推送仅格式化两份脚本的 cdaae5c471b6421433b4a11adf9d9e0f61aa2f56，远端 PR #272 HEAD 核对一致。累计六组不同专项 64 项通过。维护者确认本机 desktop-linux 命名管道，实验具名容器、网络、卷残留分别为零；实际执行 docker:mqtt:lab:stopped --confirm-stopped-only 输出 STOPPED_PREPARATION_PASS、serviceCount=4、brokerStarted=false、startupAdmitted=false、resourcesReclaimed=true、placeholdersReclaimed=true，退出码 0。关闭 E-222 的本机停止态验收阻塞；原失败的唯一根因仍未取得，不把停止态 inspect 或文件挂载存在当作实际容器读取、MQTT ACL 或启动准入证据。不重复构建四个已验收构建的本地镜像，不重复扫描既有 22 项非生产风险。

下一批新增独立 Windows NTFS 占位权限入口 docker:mqtt:lab:ntfs，必须且仅接受 --confirm-ntfs-probe，不接触 Docker、不生成真实 MQTT 口令、不进入 ready。候选只对本次新建空临时目录调用系统自带 Windows PowerShell 5.1/.NET 文件系统 ACL API；拒绝非 Windows、非本机固定 NTFS 卷及重解析路径。受保护目录 DACL 仅允许当前用户与 LocalSystem 两个 SID 的 FullControl 及子对象继承；角色文件需继承相同两条规则、所有者为当前用户、无额外 ACE，先核验空文件再写固定无效口令占位内容。保留原独占创建、文件/目录身份核验、逐文件回收和禁止递归删除。固定子进程程序使用绝对系统路径、无 shell、无 Profile、15 秒期限、4 KiB 输出门限；路径仅经标准输入，拒绝原始异常、额外输出、SID 和路径回显。若任一阶段或回收失败，返回非零及固定脱敏阶段诊断。该严格 ACL 方案为本批非生产探针设计，不声称抵御管理员、同一用户或系统权限，不修改现有随机口令租约调用契约；必须先实机验证再接入实际随机凭据路径。仍需单独验证 Docker Desktop 挂载及容器角色读取权限、独立启动风险准入。无 Broker 启动或生产权限变更。

协作 Linux Node.js 22.16.0 实测：恢复 session、evidence、fixture 基准 Blob 与远端一致；三份最终 MJS node --check 通过，新增 test:mqtt:docker:ntfs 共 8/8（71.460558ms），0 失败/取消/跳过，含六项子进程与流程替身回归及两项实际本机临时文件创建/回收回归（空目录先保护、零字节文件先核验、第二角色核验失败回收）。未传确认参数和 Linux 传确认参数分别实际退出 1。最终源码 Blob 82a74d420bc387afb2490d6e72d59b34b529c605、测试 455d3b9595efc898b97c88fbc82e6d5cb4396931、共享租约 2b97ceed79154e4a9162193b6a34c4f9db88ce01 与实测文件完全一致。未运行 Windows PowerShell/NTFS ACL、完整原会话及停止态回归、正式 pnpm/Vite+、真实 Docker；候选不代表实际 NTFS 已验收。新增替身测试命令纳入 ready 与共享配置检查，真实权限入口只允许显式独立执行。PR #272 保持 Draft、不合并。

ADR 保持 Proposed。

### 2026-12-05 · A9-06d2c2 Windows NTFS 占位实机通过及真实随机凭据保护候选

维护者从 cdaae5c4 快进至 b888b1bc，实测会话 11/11（132.7184ms）、NTFS 8/8（84.2744ms）、停止态入口 8/8（78.4543ms），无失败、取消或跳过；共享配置 11 个 TSConfig 消费端、中文文案 553 文件、Vite+ 701 个格式文件及 519 个受检文件零警告/Lint/类型错误、Markdown 109 份及 Git 差异检查通过。纯格式提交 1bbe29cd2feca5711cd98a030d9a7f64dc71dbbd 已推送且核对远端一致。累计七组专项 72 项通过。实际 Windows docker:mqtt:lab:ntfs --confirm-ntfs-probe 输出 NTFS_PLACEHOLDER_PASS、directoryProtected=true、roleFilesVerified=2、placeholdersReclaimed=true、dockerAccessVerified=false、brokerStarted=false、startupAdmitted=false，退出码 0。主机占位 ACL 专项关闭；不能推断真实随机口令、容器可读性、MQTT ACL 或启动准入已通过。

本批把已实机验收的 PowerShell ACL 算法与固定子进程保护器原样提取至 scripts/docker-mqtt-lab-ntfs-guard.mjs，既有占位入口保留兼容导出，避免会话模块与顶层异步 CLI 循环依赖。默认 Windows 随机凭据租约强制创建真实 NTFS guard，不降级到 mode 0600；共享租约先保护目录，再独占创建两个零字节文件，逐角色核验及双角色权限汇总完成后重新核验目录和两文件身份/空状态，才生成独立 256 位随机值并通过已打开文件句柄写入。失败时先尝试关闭全部句柄，再按原身份台账逐个回收；任一关闭或回收未确认均不报告成功。不更改 POSIX 0700/0600、固定角色文件名、权限算法、独立准入先于凭据生成、占位内容及 Docker 资源门禁。会话新增第二参数，仅供无真实系统权限的回归注入租约工厂；后续真实运行装配必须使用默认工厂，不接受外部指定租约或跳过 Windows guard。常规测试不自动调用 Windows ACL 子进程。

新增独立 Windows 主机验收 docker:mqtt:lab:secrets --confirm-secret-probe，使用会话默认受保护随机租约，核验两个 43 字符 base64url 凭据格式与不同值并完成回收。只输出固定 NTFS_SECRET_PASS 汇总，不输出凭据、路径、SID 或原始异常；非 Windows 或缺失/额外确认参数拒绝，不接触 Docker、不启动 Broker、不代表启动准入。实际命令不纳入 ready，新增 test:mqtt:docker:secrets 替身回归纳入 ready 和共享配置。

协作 Linux Node.js 22.16.0 实际恢复基准 NTFS guard 来源、会话及相关测试/依赖并核对远端 Git Blob；本次六份修改或新增 MJS node --check 通过，实际运行会话 12、NTFS 8、随机凭据 6、停止态入口 8 项，共 34/34（178.178056ms），无失败、取消或跳过。覆盖双角色零字节及完整权限门禁先于写入、权限不全/汇总失败/意外非空拒绝、实际随机凭据格式/独立性与回收、未准入不创建凭据及凭据失败不操作 Docker、错误聚合脱敏等。实际 Linux 缺确认参数及传确认参数分别退出 1，stdout 均 0 字节。最终源码及测试 Blob：ntfs 6e6336ce3453a87e105271a3c95818746ccf6f13、ntfs-guard da7e33006664f0343825f749a00ad9f6594e0f14、session 846ba5e4b74af2e80be89befdef0cf3381b01271、session.cases c68048d256693193e9e563009e204894585826cc、secrets 01c9dec0eec814e22471b1c1051c3c2ed081c32e、secrets.cases 84270522aca9826e378b21045c0c69f44474b228，与实际测试字节一致。实际 Windows 新随机凭据租约、正式 pnpm/Vite+、实际 Docker 容器读取仍待验收。本次不修改 Compose、镜像、锁文件或 22 项风险登记，不启动 Broker，不合并 PR #272。

ADR 保持 Proposed。

### 2026-12-05 · A9-06d2c2 Windows 随机凭据验收关闭与容器挂载读取候选

维护者在 b83a8877 格式化工作区实际通过会话 12/12、NTFS 8/8、随机凭据 6/6、停止态 8/8，共 34/34；共享配置、中文 556 文件、704 个格式文件、522 个受检文件零警告/Lint/类型错误、109 份 Markdown 与 Git 差异通过。纯格式提交 15790b5e2fe50590fa90064d550499539e9065c5 已推送且远端核对一致。真实 Windows 随机凭据专项输出 NTFS_SECRET_PASS、directoryProtected=true、roleFilesVerified=2、credentialsDistinct=true、secretsReclaimed=true、dockerAccessVerified=false、brokerStarted=false、startupAdmitted=false，退出码 0。主机随机凭据专项关闭，不代表实际容器读取或启动许可。

新增独立 Windows 容器读取探针，不启动原四服务或 Mosquitto。复用受保护随机凭据租约与本机 Docker 连接/只读预检；前次具名资源阻断、固定三种本地客户端镜像 ID，禁止构建拉取。Publisher 和 Gateway 分别以 1000:1000 读取各自文件，ACL 探针以 1000:1000、Broker 身份模拟以 1883:1883 读取双文件；后者使用 ACL 客户端镜像，不能代替真实 Broker 验收。各探针独立容器，network none、只读根文件系统及 bind mount、无额外权限、固定入口、关闭健康检查/日志驱动、限制资源与单次命令期限，启动前后 inspect，按角色核对真实文件格式与 SHA-256 摘要，检查非授权文件不存在。口令及摘要不进入 CLI 参数、最终输出或持久容器日志。按本次确切容器 ID、名称、标签、镜像与状态确认回收，不强制删除或接管未知资源；失败不报告通过，未确认创建/命令超时不等于 Engine 已终止，必要时保留现场由维护者核查。未改变 Compose、镜像、依赖、锁文件、22 项风险登记、Broker 启动拒绝和生产准入。

协作 Linux Node 22.16.0 对恢复的最终两份候选 MJS 实际 node --check 通过，node --test scripts/docker-mqtt-lab-mount.cases.mjs 9/9（238.731491ms），0 失败/取消/跳过；八项 Docker 调用替身及一项真实 Node 子进程文件读取，后者仅替换固定路径为本次临时目录，验证格式/摘要与跨角色拒绝，不是真实 Docker 或 UID 验收。Linux 传确认及缺少确认均实际退出 1。主程序 Blob 8adb900166ed73828ed9f59b9263ad8bd93f1efa，测试 Blob fdcb37e7e7eb89d21499bf822dcd9dbf2a3968a4，与本地实测字节一致。缺少固定 pnpm/Vite+ 和 Docker，正式共享配置/中文/文档检查、Windows 实际容器挂载及启动准入仍待验收。PR #272 保持 Draft，不合并。

### 2026-12-05 · A9-06d2c2 容器挂载实机关闭与 Broker 独立准入核查

维护者 Windows 从 15790b5e 快进至 08967140 后，实际挂载专项 9/9（324.2909ms），0 失败/取消/跳过；共享配置 11 个 TSConfig 消费端、中文 558 文件、Vite+ 706 个格式文件及 524 个受检文件零警告/Lint/类型错误、Markdown 109 份与 Git 差异检查通过。随后格式化提交 0f99c08cb0e9d109f87c74b6eaaf1d68c313ef8f 已推送且核对远端一致，仅涉及挂载源码及测试两文件。实际 docker:mqtt:lab:mount --confirm-mount-probe 输出 DOCKER_MOUNT_PASS、probeCount=4、roleReadsVerified=6、clientImagesVerified=3、brokerUidSimulated=true、roleIsolationVerified=true、resourcesReclaimed=true、secretsReclaimed=true、brokerStarted=false、startupAdmitted=false，退出码 0。关闭 A9-06d2c2 主机随机凭据及实际 Docker 挂载读取专项；Broker 身份模拟不是实际 Mosquitto 读取、风险准入或协议证据。无需重复前序专项。

下一批独立启动准入首先固定当前待审核的本地 Broker Image ID：复用 Windows 本机 Docker Desktop 连接边界与既有固定官方镜像索引/AMD64 平台摘要，仅执行本机架构和本地 adui-scada-mqtt-lab/broker:local 的 image inspect，核验精确标签、镜像 ID、Linux AMD64、1883:1883、Dockerfile 固定入口、空命令及根文件系统层摘要形状。只输出受控字段，不输出原始 inspect、环境变量、凭据或异常。标签与配置匹配只表示本地身份取证，不能证明基础镜像来源、构建产物可信或当前漏洞数；原 22 项为 2026-12-05 历史风险登记。独立核查成功取证仍输出 ADMISSION_BLOCKED、退出码 2，查询或证据不符退出码 1。固定阻断原因是已登记漏洞、实际构建来源未确认、SBOM/第三方许可证未审阅、单次实验批准未取得、启动门禁关闭。新增无参数固定拒绝函数，供后续真实装配使用，目前不接通实际运行端口，不提供放行或启动入口。维护者继续开发的授权不是风险豁免。若后续使用剩余风险镜像，须按已登记要求完成逐项可达性与缓解、责任人、到期时间及明确单次授权，并绑定实际构建 Image ID、来源摘要及实验范围；否则继续拒绝。当前不要求重复扫描、不改变 Compose、镜像、依赖、锁文件、生产门禁或风险记录。

协作 Linux Node.js 22.16.0 实际恢复固定基准 image-review Blob ea036a405acd78ead03fe91f0b53ef6149f8e0cb，新准入模块 b52c5ff895acf527ff522e7f13a87ba1e6a46d57、测试 f72cf105e4895dc64114e0ffd02b777f20e0fe2f 均与本地 git hash-object 一致；两份新增 MJS node --check 通过，node --test scripts/docker-mqtt-lab-admission.cases.mjs 7/7（68.52144ms），0 失败/取消/跳过。覆盖显式确认、固定只读调用与阻断决策、架构错误、命令异常/超限与脱敏、解析/数量错误、镜像身份/配置/层证据错误、空命令表示及独立拒绝。Linux 无参数、确认参数、额外参数均实际退出 1、stdout 0 字节。以上为命令替身及本机 CLI 拒绝测试；未执行真实 Docker 或固定 pnpm/Vite+、全仓中文/共享配置/文档检查。Windows 实际本地镜像身份待核查；尚未获得单次风险授权、构建来源或许可证证据，不宣告启动门禁通过。PR #272 保持 Draft、不合并。

### 2026-12-05 · Broker 实际身份核查完成与非生产风险接受

维护者 Windows 从 0f99c08c 快进至 776da044，实际准入专项 7/7（119.3562ms），零失败/取消/跳过；共享配置 11 个 TSConfig 消费端、中文 560 文件、Vite+ 708 个格式文件及 526 个受检文件零警告/Lint/类型错误、109 份 Markdown 与 Git 差异检查通过。随后格式化提交 17cb457a1d190adec61b033494151f47f7556387 已推送，远端核对一致。实际 `docker:mqtt:lab:admission --confirm-admission-review` 输出 ADMISSION_BLOCKED，localImageId=sha256:f1aaf11dabef92f8719302e4fedfff6eb85a497ef98740638f87ddf9e2323b42，localIdentityVerified=true、registeredRiskCount=22、buildProvenanceVerified=false、sbomLicenseReviewed=false、scanPerformed=false、brokerStarted=false、startupAdmitted=false，退出码 2 符合原固定拒绝预期。本地身份取证完成，不是来源或启动证明。

维护者（adui-dev）在本次验收后明确决定：“不用修复非生产漏洞，视为已接受风险”。当前 22 项历史登记漏洞（14 HIGH、7 MEDIUM、1 UNSPECIFIED）改为已接受的剩余风险，不删除 CVE 记录、不宣称已修复或不可达、不要求为本次隔离实验专项修复或重复漏洞扫描。为限制授权范围，将接受记录绑定到上述实际本地 Broker Image ID、既有固定官方索引与 Linux AMD64 清单、当前非生产 MQTT 隔离实验阶段；镜像 ID 变化或本阶段结束后不自动继承，不将其扩展至其他镜像、未登记的新漏洞或生产依赖。未指定具体日历到期日，采用实验阶段结束或镜像变化作为范围终止条件。逐项可达性未证实，不据此宣称漏洞不存在。既有 internal 网络、无宿主端口、非 root、只读根文件系统、资源预算、独立临时凭据及回收约束继续生效；正式生产/发布安全门禁和设备写入限制不变。

最小修改既有独立准入核查及其测试：匹配接受记录的 Image ID 时输出 riskAccepted=true、acceptedRiskCount=22、riskAcceptanceImageId，不再列出 KNOWN_VULNERABILITIES；其他合法但不同的 Image ID 输出 riskAccepted=false、acceptedRiskCount=0、RISK_ACCEPTANCE_IMAGE_MISMATCH。实际构建来源、SBOM/第三方许可证、独立单次实验启动授权及实际启动门禁仍未通过；保持 ADMISSION_BLOCKED、退出码 2 与无参数固定启动拒绝。不再就已接受的 22 项要求重复风险审批；实际运行仍须受控单次授权并完成独立安全前提，不把风险接受等同启动许可。本次不运行 Broker、不修改 Compose、镜像、依赖或锁文件。

协作 Linux Node.js 22.16.0 实际 `node --check` 两份 MJS 通过，`node --test scripts/docker-mqtt-lab-admission.cases.mjs` 8/8（82.530284ms），零失败/取消/跳过；新增固定镜像风险接受及换镜像不得继承的回归，保留原有拒绝与脱敏检查。实测 Git Blob 与待提交源码一致：模块 e31ea7e6877719b23bf50e6e7620bf8f53240ee1、测试 a2242e3b5c5df8ecc55afef83fab83a5ce6e2682。正式 Vite+、全仓共享配置/中文/文档检查及新输出真实 Docker 核查尚未执行。无需重复已通过的挂载、NTFS 或镜像扫描专项。

### 2026-12-05 · 非生产风险接受实机关闭与镜像来源及许可证集中取证

维护者 Windows 从 17cb457a 快进至 a5e8219a 后，准入 8/8（75.0435ms），零失败、取消、跳过；Vite+ 708 个格式文件/526 个受检文件零警告、Lint 或类型错误，109 份 Markdown 及 Git 差异通过。纯格式提交 c70aa60df90f3e8477b83c9bff2940614db70bcc 已推送且核对一致；本批不重复已接受的 22 项历史漏洞修复、CVEs 扫描或风险审批，不重复前序 NTFS 与挂载实机验收。

剩余来源和许可证证据一次集中取证：新增只读 `docker:mqtt:lab:source --confirm-source-evidence`，复用 Windows 本机 Docker Desktop 连接及既有准入身份核查，绑定已接受风险的实际本地 Image ID 与固定上游 Linux AMD64 平台清单。以 Buildx `imagetools inspect --format "{{json .Image}}"` 获取固定清单的公开镜像配置，核对实际本地 rootfs DiffID 完整基础层前缀及恰好三个附加层（与 Dockerfile 三次 COPY 结构一致）；不宣称已核对三层内容或取得签名构建证明。用 Docker Scout `sbom --format spdx --platform linux/amd64 local://<固定 Image ID>` 取得本地软件清单，不执行 cves、不构建、不拉取镜像、不创建或启动容器。输出 SBOM 原始 UTF-8 文本 SHA-256、SPDX 版本、包名/版本及声明和结论许可证，缺失与 NOASSERTION/NONE 不伪造许可证。仅输出受限字段，不输出完整 inspect、环境变量、文件路径或原始异常。固定上游注册表元数据查询需要网络；SBOM 本地镜像 ID 解析和实际 1 MiB 输出上限兼容性待实机。`SOURCE_EVIDENCE_COLLECTED` 退出 0 仅表示取证完成，不是完整构建来源或许可证审阅证明，仍保持 buildProvenanceVerified=false、sbomLicenseReviewed=false、scanPerformed=false、brokerStarted=false、startupAdmitted=false。下一步依据实际层证据、已知构建记录及 SPDX 清单集中评审，并进入受控 Broker 启动及真实 ACL，不为已接受漏洞重新开设专项。

协作 Linux Node.js 22.16.0 实际执行两份新增 MJS `node --check` 和 `node --test scripts/docker-mqtt-lab-evidence.cases.mjs`，4/4（68.023672ms），零失败、取消或跳过；Linux 带确认参数实际退出 1。覆盖固定只读调用、层前缀/额外层拒绝、换镜像拒绝、JSON/命令异常/输出超限、SPDX 包及许可证缺失、保持启动拒绝。主程序 Git Blob cf230d4a02adba91f256f2c97615b0dce54e6797、测试 ef948aa58d3343d09b1cd3125b6715e5f0b3c8c8，均与实测本地文件一致。缺少 Docker、固定 pnpm/Vite+，未运行真实 Buildx/Scout、正式共享配置/中文/文档门禁。未修改镜像、Compose、依赖、锁文件、生产安全门禁或 22 项风险接受记录。

### 2026-12-05 · 来源取证关闭及真实 MQTT 单次隔离会话候选

维护者 Windows 在 50977268 上实际镜像取证专项 4/4、共享配置 11 个 TSConfig 消费端、中文 562 文件、Vite+ 710 个格式文件及 528 个受检文件零警告/Lint/类型错误、109 份 Markdown 与 Git 差异通过；纯格式提交 0771aa88ab2ff03f71ca82404659dfa7f8333ed0 已推送且远端核对一致。真实 `docker:mqtt:lab:source --confirm-source-evidence` 输出 SOURCE_EVIDENCE_COLLECTED、基础层 3/3 一致、额外层 3、SPDX-2.3、53 条软件包记录（名称及版本去重 45）、3 条许可证声明缺失，退出码 0。固定本地镜像仍为 sha256:f1aaf11dabef92f8719302e4fedfff6eb85a497ef98740638f87ddf9e2323b42。取证并非完整签名构建证明；22 项已接受的非生产漏洞保持原决策，不重复扫描、修复或审批。

对本机非生产、非分发实验审阅原 SPDX 清单：缺失项为自有实验镜像标识、tzdata 2026f-r0、mosquitto 2.1.4。自有镜像不是新的第三方软件包，仓库暂未选择项目许可证，不代替维护者选择。Alpine tzdata 公开包声明 Public-Domain；Mosquitto 上游项目公开声明 EPL-2.0 或 EDL-1.0（BSD-3-Clause），但未取得该固定版本完整随附许可文本。其余声明保留原样；GPL/LGPL/MPL 等对外分发义务、完整许可证文本和生产供应链审查留待独立发布准入。本机隔离实验不再因原清单的 NOASSERTION 字段本身重复取证。参考 [Alpine 软件包](https://pkgs.alpinelinux.org/packages?name=tzdata)、[Mosquitto 上游许可](https://github.com/eclipse-mosquitto/mosquitto/blob/master/LICENSE.txt)。此结论不改变生产发布门禁，不宣告完整分发合规。

新增 `docker:mqtt:lab:run --confirm-mqtt-session`，仅 Windows 本机 Docker Desktop，单次明确调用且固定已接受的 Image ID、AMD64 清单；复用原会话核心、实际 NTFS 秘密租约、只读预检及独立随机项目资源准备/运行核验。原 Compose 文件及普通核查继续默认拒绝；新会话仅临时生成固定 Broker entrypoint JSON 覆盖，实际规范化模型除该固定入口外仍完全相等，创建前核对本地镜像 ID，创建后核对容器/网络/挂载/运行用户/资源预算/入口。停止态容器逐个复制三份固定非秘密配置并与本轮已审核仓库 Blob 的 SHA-256 对照，再次核验停止态；任何不一致禁止启动。按确切 ID 依次启动 Broker、固定 IPv4 监听就绪探针、真实 ACL 探针及退出移除、Publisher、Gateway；必须通过原 ACL 证据校验和十八批/72 个样本逐批外部校验；正常停止及精确回收本次资源和凭据，真实会话清理不使用强制移除。未改变镜像、Compose 原文件、依赖、锁文件、生产安全准入，不连接真实设备或开放设备写入。普通只读 admission 仍返回 ADMISSION_BLOCKED，不能用该核查或原 Compose 直接启动；仅此单次显式运行路径可在完成各项前置证据后启动。Ctrl+C 或宿主进程强制终止的实际回收尚未验收，残留需按现有精确资源规则处理，不自动接管或强制清理未知资源。

协作 Linux Node 22.16.0 实际执行新增 live 主程序及 cases 的 node --check、五项装配替身测试 5/5（73.152239ms），零失败、取消或跳过；测试实际读取/复制三份 Git Blob 对应配置字节，覆盖确认、镜像拒绝、会话顺序、配置内容篡改及回收失败，未连接真实 Docker；Linux 带确认参数实际退出 1。最终 live 主程序 fb9ca379a43803cf673c495ed6d651cf472a99bf、测试 c48a7900a1ad37065cb1f5962d109937ca53ce66、引用的 admission 4583fc8cc9a5da47a73e8ce34f0fe62136eb8593 与实测 Git Blob 一致。新增实际运行层三项命令替身测试，与原 13 项合计 16 项；该完整运行层回归及修改后预检、准备等集成回归尚未在协作环境执行。真实 Windows Docker、Vite+、全仓中文/配置/文档检查均待维护者验收；Broker 未启动、真实 ACL 和采集尚未通过。

### 2026-12-05 · A9-06d3 真实 MQTT 联调通过与 A9-06e 联合采集候选

维护者 Windows 在 45d7318b 上实际通过 live 5/5、runtime 16/16、prepare 10/10、preflight 13/13、admission 8/8、session 12/12，共 64/64，零失败、取消、跳过；共享配置 11 个 TSConfig 消费端、中文 564 个文件、Markdown 109 份及 Git 差异通过。Vite+ 712 个格式文件/530 个受检文件零错误，但有一条 typescript(no-useless-default-assignment) 警告。维护者纯格式提交 5ba457db7978cb109353eb219369d4fe7ac18c17 已推送并与远端核对一致。该提交实际执行 `docker:mqtt:lab:run --confirm-mqtt-session`，输出 SESSION_PASS、readCount=18、sampleCount=72、levelQualities=[BAD,GOOD,UNCERTAIN]、resourcesReclaimed=true、secretsReclaimed=true、brokerImageId=sha256:f1aaf11dabef92f8719302e4fedfff6eb85a497ef98740638f87ddf9e2323b42、brokerFilesVerified=3、aclVerified=true、brokerStarted=true、startupAdmitted=true、nonProductionOnly=true，退出码 0。A9-06d3 真实协议专项通过；零警告门禁仍待复验。仅删除 prepare 可选参数冗余 undefined 默认赋值，保留可选 JSDoc，不改变执行行为；E-223 记录复发原因。22 项固定非生产风险接受、生产准入及对外分发边界不变，不重复已通过的 MQTT 实机专项。

A9-06e 首批新增 `multiprotocol-lab.ts`、`multiprotocol-lab-main.ts`，在同一个 GatewayAcquisitionHost 中固定并发 3 个来源（opcua、modbus、mqtt），复用现有只读 Adapter Registry、Tag 目录与共享 Runner。每来源独立会话、固定四个 Tag、18 批，OPC UA/Modbus 轮询间隔 1100ms、操作超时 7000ms，MQTT 推送等待、操作超时 4000ms，取消宽限 500ms，重试次数 0。逐批核验会话前缀/UUID、连续序列、首批快照、Tag 顺序与类型、质量、OPC UA 单调源时间、Modbus 空源时间和数值范围、MQTT 原六步证据。每来源最多保留 18 条、单条最多 4096 字节，全部来源完成并正常关闭后才按来源输出 54 批及三个兼容旧格式的来源汇总，再输出 MULTIPROTOCOL 联合汇总。目标为 54 批、216 个样本、12 个唯一 Tag，三个来源均覆盖三种液位质量，禁止部分成功冒充整体成功。失败保留各来源汇总，未确认资源时隔离进程退出。新增 Linux 容器入口候选固定参数、MQTT 秘密文件及 Docker profile；未接通真实联合启动命令、镜像或 Compose，不改变依赖、锁文件、设备写入或生产准入。下一批再设计受控联合网络、镜像构建、ACL 复用、外部逐批证据复核及联合回收。
