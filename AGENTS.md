# ADui SCADA · Agent 协作总规则

项目遵循 [Agent Engineering Kit V1.1 初始化规范](https://github.com/adui-dev/agent-engineering-kit/blob/main/prompts/project-initialization.zh-CN.md)。本文件为统一入口，仓库事实以实际代码与配置为准。

## 当前里程碑（2026-12-03）

本地模拟 MVP 已完成维护者集中自动化 1762 项、双端浏览器综合回归、真实 Docker/OIDC/低权限工程事务与 CAS、发布只读安全验证、双端人工 20/20 和最终文档检查 100 份（退出码 0）。PR #262 合并至 feat/mvp-first-integration，PR #198 已经维护者授权合并 main（19671051），随后维护者提交 1de3108c 仅整理验收文档格式。下一阶段 V0.4 采用集中开发与统一验收，A1 独立只读网关候选设计见 [ADR-0074](docs/adr/0074-gateway-readonly-acquisition-contract.md)；A2 已准备共享采集 v1 解析和单会话水位门禁候选及 27 项回归。A3 在 apps/gateway 新增独立有限合成进程及 14 项 Node 原生测试；A4 新增显式持续调度、有界重连、操作超时和隔离退出，原生网关测试累计 31 项及 Linux 输出管道故障局部通过，正式工具链待集中验收。 A5 新增固定私有 stdout 管道接收、实验作用域、会话撤销、平台 Tag 投影与隔离 NestJS 模块候选；原生网关与接收测试累计 48/48，实际三批后 EOF 失效通过，正式 NestJS 装配、双端及生产机器身份待验收。A6a 新增持续进程监督、周期过期、固定回环只读快照/SSE，原生专项累计 58/58；独立 NestJS 实验入口待正式装配，A6b 已准备固定实验工程、独立共享 Runtime、React/Vue 非生产同源实验入口、九项原生回归和实际 TCP 静默浏览器专项；仅代理候选局部实测通过，正式双端、NestJS 与集中质量链待验收。A7 已完成 [发布安全准入评审](docs/GATEWAY_RELEASE_ADMISSION_REVIEW.md)，实际门禁源码配预检替身局部探针 7/7，11 个生产证据维度仍未取得完整准入证明，固定拒绝不放宽；A8 Windows 集中验收在 `8d0d6969` 完成完整 `pnpm run ready`（退出码 0）：Vite+ 619 个文件格式正确、452 个受检文件零警告/Lint/TypeScript 错误，单测 999/999、网关原生 65 通过/2 个 Windows 平台跳过/0 失败、服务端 E2E 71/71、文档 102 份，React/Vue/Server 构建通过；React/Vue 真实 SSE/TCP 故障浏览器专项通过。最新代码 HEAD `b612c47b` 的增量 vp check 619/452 零警告错误、服务端 E2E 7 文件 73/73 通过；维护者随后在文档 HEAD `3860b383` 实际执行 docs:check，102 个 Markdown 通过、退出码 0。三个实验端口 4181/4182/4183 均无 LISTEN 记录。最终评审结论：本机模拟采集功能闭环核心验收通过，按证据完成阶段性验收；A8 全部子门禁不宣告全部通过。A8-03/05 的 Ctrl+C 与子进程退出码未留档，A8-04 人工视觉验收未留档，A8-06 真实 PostgreSQL、IdP/OIDC HTTPS、跨租户追加和工业现场专项未执行。正式发布/回滚固定拒绝，PR #263 保持 Draft、Assignee `adui-dev`，不合并、不发布、不开放设备写入。 维护者随后在 `docs/gateway-trust-design` 分支完成 ADR-0075 文档格式修复：首次 `vp check` 发现 `docs/ARCHITECTURE.md` 与 ADR-0075 格式问题，执行 `vp check --fix` 后提交 `842501d5`（仅两份文档，35 insertions/35 deletions）。在该提交上再次执行 `vp check`：620 个文件格式正确、452 个受检文件零警告/Lint/TypeScript 错误；`pnpm run docs:check`：103 个 Markdown 通过。PR #264 保持 Draft、Assignee `adui-dev`，以 `feat/v0.4-trusted-acquisition` 为 base，仍依赖 PR #263；PR #263 保持 Draft、未合并。ADR-0075 保持 Proposed。维护者确认 A9 第一批无真实设备、先使用模拟器，Gateway 目标部署环境为 Docker，首个协议选择 OPC UA，长期目标为多协议网关。新增 [ADR-0076](docs/adr/0076-docker-protocol-simulator-lab.md) 明确 OPC UA 首个 PoC 和项目自有确定性只读模拟 Server 候选；新增 [ADR-0077](docs/adr/0077-multiprotocol-gateway-adapter-architecture.md) 定义协议驱动、共享运行器、静态注册和统一 Core 采集契约。NodeOPCUA Server/Client 2.189.0 已锁定安装；维护者 Windows 已通过本机真实 OPC UA Server/Client 1/1。A9-03 已完成维护者 Windows 非生产 Docker OPC UA 实验验收：Gateway workspace 锁文件与冻结安装已通过，Gateway 类型检查及本机真实协议 1/1 通过；Docker Runner 16/16、Vite+ 637 文件格式/463 受检零警告错误、中文 492 文件、Markdown 105 份、Git 差异检查通过。Docker Engine 29.10.1 / Compose 5.8.1 实际构建双镜像并完成 18 次 OPC UA 只读读取（72 个 Tag 样本），GOOD/UNCERTAIN/BAD 映射及源时间递增通过，Gateway/Server 正常退出，实验容器和网络清理成功，镜像保留且无持久化卷。A9-03 本机模拟专项关闭；生产身份、mTLS 上行、真实设备授权映射和现场准入仍未实现。未连接真实 PLC/DCS，不创建生产证书或生产身份。网关暂由根目录管理，不连接设备，不作为生产服务；仅独立实验入口可监听本机回环。以最新 [项目上下文](docs/PROJECT_CONTEXT.md) 和 [验收](docs/VALIDATION.md) 为当前事实，下方长篇阶段记录仅为历史背景。当前技术栈以仓库配置为准，禁止回到旧数据库迁移或重新初始化现有库；正式发布固定拒绝，生产安全及工业网关另行验收。

2026-12-02 A9-01：维护者在 `c20cc764` 通过 Vite+ 622/452 零警告错误及 105 份 Markdown 检查，PR #266 已 Squash 合入 `docs/gateway-trust-design` 的 `c4febc90`；未直接合入 main。A9-02 采用 NodeOPCUA Server/Client 2.189.0，pnpm 12.23.0 锁文件供应链 755/755，生产依赖审计未发现已知漏洞；维护者 Windows 于 2026-12-03 通过本机真实协议专项 1/1、Vite+ 457 个受检文件零警告错误、messages:check 484 文件、docs:check 105 份。后续 Server 已显式配置 minimumSamplingInterval 1000ms。A9-03 候选新增固定 NodeId 只读 Gateway Driver、共享 Core 会话 Runner 和独立 Docker internal Compose；新增 Gateway workspace 依赖须更新锁文件，新驱动与 Docker 实际运行仍待验收。保持 A8 合成入口、正式发布拒绝和业务栈不变。

2026-12-03 A9-03 最终 Windows 验收：PR #267 HEAD `4f23b0ea`。Docker Runner 16/16；`pnpm run test:opcua:protocol` 1/1；`pnpm run typecheck:gateway` 通过；Vite+ 637 个文件格式正确、463 个受检文件零警告/Lint/TypeScript 错误；中文 492 个自有文件、Markdown 105 份及 `git diff --check` 通过。Docker Engine 29.10.1、Compose 5.8.1；状态预检无实验残留；双镜像构建成功，真实 Gateway→OPC UA Server 18 次只读 Read、72 个 Tag 样本，液位 GOOD/UNCERTAIN/BAD 覆盖、BAD/null 与 SourceTimestamp 递增门禁通过；Gateway 和 Simulator 均以退出码 0 退出，Runner 验证证据后移除两个容器及 internal 网络，保留两个镜像、未创建持久化卷。A9-03 本机非生产 OPC UA Docker 专项按证据关闭。PR #267 仍 Draft、Assignee `adui-dev`；不连接真实 PLC/DCS、不开放设备写入或生产上行。生产机器身份、mTLS、真实设备授权映射和现场准入仍未验收。

### 2026-12-03 · A9-04 验收完成；A9-05 Modbus TCP 依赖候选待锁文件

A9-04 的 Windows Gateway 80/82、Gateway TypeScript、Vite+ 零警告、105 份文档及 Git 差异检查已通过；Docker 18 次/72 样本证据仍标记为数组初始化修复前的历史运行。PR #268 保持 Draft，Assignee adui-dev，不合并。

A9-05 已新增 Proposed ADR-0078，选用 modbus-serial@8.0.25 作为固定 TCP Client/ServerTCP 库；根 Catalog 与 Gateway/独立模拟器 Manifest 已声明，pnpm-lock.yaml 尚未生成。必须由维护者在 Windows 使用 pnpm 12.23.0 正式执行 pnpm install --lockfile-only --ignore-scripts，审阅新增 importer/optional dependency 后执行 frozen install、deps:check 和 Gateway TypeScript 检查。锁文件通过前不实现或宣称协议代码已验收。Modbus 仅允许 FC01-04；FC05/06/15/16/22/23 和其他未授权功能码拒绝；不连接真实 PLC/DCS、不开放设备写入。

维护者 Windows 已在 PR #268 最新提交 5909d499 对应工作区完成复验：Gateway 测试 82 项，80 通过、0 失败、2 跳过；Gateway TypeScript 通过；Vite+ 643 个文件格式正确、469 个受检文件零警告/Lint/类型错误；docs:check 105 份通过；git diff --check 通过。此前唯一 unicorn(no-new-array) 警告已关闭。git commit 无变更是因为格式化后工作区干净，无需额外提交。

A9-04 的 Docker OPC UA 端到端证据来自数组初始化修复前的 Windows 运行记录：Docker Engine 29.10.1 / Compose 5.8.1、18 次只读读取、72 个样本、GOOD/UNCERTAIN/BAD 覆盖及实验容器/网络回收通过。最新提交只改变 Host 结果数组初始化和稠密/顺序测试，不改变协议调用或 Docker 编排；本轮未在 5909d499 上重跑 Docker。此证据边界保留，不冒称最新 HEAD 的 Docker 再验收。

A9-04 核心运行器、Gateway 回归和零警告质量门禁通过。两个跳过项分别是 Windows 信号退出专项与周期 freshness 专项，继续单独保留验收边界。PR #268 保持 Draft、Assignee adui-dev，未经明确授权不合并。下一阶段按 ADR-0077 推进 A9-05 Modbus TCP Adapter PoC：独立模拟器、固定只读功能码白名单、统一采集契约与写入拒绝负向测试。

维护者 Windows 已实测 A9-04 Gateway 回归 80 通过/2 跳过/0 失败、Gateway 类型检查通过、OPC UA 真实协议 1/1、Docker Runner 静态测试 16/16、中文 498 文件、Markdown 105 份及 Git 差异检查通过。Docker Engine 29.10.1 / Compose 5.8.1 真实 internal 实验完成 18 次读取、72 个样本、GOOD/UNCERTAIN/BAD 质量覆盖、两个容器退出码 0 和实验容器/网络回收。Vite+ 格式 643 文件通过，但 469 个受检文件仍有一条 unicorn(no-new-array) 警告（E-210），故不能宣告零警告门禁或 A9-04 整体验收通过。已在 A9-04 分支修复结果数组构造并增加稠密/顺序断言；最新提交须重新执行 Gateway 测试、类型检查、Vite+、文档及差异门禁。ADR-0077 保持 Proposed，PR #267 保持 Draft，不合并、不开放生产上行或设备写入。

## 编码前强制必读（适用于每个 AI Agent）

**每次开始编写或修改任何代码之前，必须先重新读取 [AI 编码错误复盘与防复发清单](docs/AI_MISTAKES.md) 全文**，并核对本次修改相关的错误编号。不得以对话记忆、摘要、之前已经读过或只浏览标题替代。配置、Prisma SQL、浏览器脚本、测试、依赖声明和锁文件同样适用。

读取顺序：**本文件 → `docs/AI_MISTAKES.md` 全文 → 本次相关需求/设计/仓库 Skills → 当前目标代码和测试 → 最小改动 → 实际验证**。出现新的 AI 编码错误时，复验后追加编号、现象、根因、规避和验证证据；同步 `docs/VALIDATION.md`，使后续任务能在写代码前规避同类问题。文档更新不意味着测试已通过。

## 1. 定位与事实

ADui Studio 维护的工业 SCADA / HMI 项目。目标支持 Vue 3、React 双版本、框架无关 2D SVG 核心、NestJS、独立工业网关、可选 Tauri 与后续 Three.js 3D。**main 已合并 V0.1、V0.2 双框架 SVG Studio 及 V0.3 前三十一批，包含共享 Runtime、SSE 故障恢复、ScadaDocument 0.3.0 项目 Tag 持久化与 Vue/React Studio Tag 可视化 CRUD。历史 0.1.0/0.2.0 工程采用显式迁移，未知类型保留 `unknown` 占位、不推断单位。当前第三十二批已在 Windows 真实浏览器中通过 React/Vue 两端 localStorage 草稿、IndexedDB 草稿和历史 Project Snapshot 六条迁移路径，`test:legacy:browser` 退出码 0；跨框架 JSON 互通退出码 0，`vp check` 与 `docs:check` 通过。第三十二批已完成 Windows 六条历史迁移浏览器回归、跨框架互通、vp check、docs:check 与完整 ready（最终退出码 0），PR #54 已合并至 main（8a9dbf5b）。当前第三十三批已获维护者同意，采用厂商无关 OIDC、BFF Cookie 会话和同源工程 API；阶段 A 已在功能分支新增共享 Prisma DatabaseModule、默认关闭的 OIDC 严格配置、Prisma 外部身份/登录事务/CSRF 模型与增量迁移；维护者 Windows 已验证最新 `vp check`（284 个文件格式正确、144 个受检文件零警告/Lint/TypeScript 错误）、`docs:check`（83 份 Markdown 通过）、`test:unit`（42/42 文件、465/465 测试）和完整 `ready`（最终退出码 0）。维护者使用 pnpm 12.18.0 将 `openid-client@6.8.9` 加入 Catalog/Server Manifest 并更新锁文件，`pnpm install --frozen-lockfile` 与 `deps:check`（11 清单、52 项 Catalog）通过。OIDC 增量迁移已在本机隔离数据库 `adui_scada_test` 实际应用，真实数据库集成测试 16/16 通过。OIDC Discovery、登录事务和授权码回调/ID Token/预绑定身份服务已实现；维护者 Windows 已通过 `vp check`（286 文件/146 受检零警告错误）、`test:unit`（43 文件/477 测试）、`docs:check`（83 Markdown）和完整 `ready`（退出码 0）。Cookie/CSRF 会话、Bearer/Cookie 双认证 Guard 与 OIDC start/callback/me/logout HTTP Controller 已提交至功能分支；维护者 Windows 已完成第五小批完整质量验收：vp check 291 文件/151 受检零警告错误、单测 494/494、NestJS E2E 26/26、docs:check 83 Markdown、完整 ready 退出码 0。第五小批验收时 OIDC 启用根模块只挂载身份模块、不挂载工程 API；第六小批六条受保护工程 API 已提交至 PR #55 分支；维护者 2026-11-16 已在 Windows 复验 `main.ts` EOF 语法修复，`vp check` 297 文件/157 受检零警告、单测 505/505、NestJS E2E 40/40、完整 `ready` 退出码 0。新增工程 API 的本机隔离 PostgreSQL 事务测试已通过（3/3 文件、22/22 用例），2026-11-16 全新隔离空库四项 Prisma 迁移首次部署与二次部署幂等性亦已实测通过（退出码 0）；Node.js DEP0190 Windows 子进程安全问题已通过 E-015 最小无 shell 修复，并在第二座全新隔离库 `adui_scada_fresh_20261116_b` 以真实 Prisma 7.10.1 首次/二次迁移、`migrate status`、迁移元数据比较和最终退出码 0 复验关闭，无 DEP0190；Windows `vp check` 299/159 零警告、`ready` 505/505 单测与 40/40 E2E 退出码 0。真实 IdP/JWKS 与 HTTPS Cookie/代理尚未验收；第三十三批第七小批已准备框架无关 `@adui/scada-api-client` 候选代码，React/Vue 共用依赖与安全请求协议，但维护者 2026-11-16 Windows 已通过 `vp check`（303 文件格式正确、161 受检零警告）、`ready`（520/520 单测，新增 API Client 15/15，40/40 HTTP E2E，退出码 0），共享客户端工程质量门禁已完成。2026-11-16 维护者已在 Windows 以 pnpm 12.18.0 执行 `pnpm install --frozen-lockfile`：12 个 workspace、锁文件供应链策略验证通过、无须重新解析、退出码 0；随后 `docs:check` 83 个 Markdown 通过，退出码 0。独立的 `pnpm install --lockfile-only` 尚未提供运行记录；第三十三批第八小批已新增 React/Vue Studio 的服务端保存、历史查询与确认载入候选代码及共享会话 CAS 安全逻辑，新增 9 项 Mock 测试源文件。维护者 Windows 首次运行 `vp check --fix` 出现 E-016：`studio-session.test.ts` 共 19 条 `typescript(unbound-method)` 警告，163 个受检文件零错误；最小 Mock 类型修复已由维护者 Windows 实测关闭 E-016：`vp check` 305 个格式文件/163 受检零警告错误、单测 529/529（新增会话 9/9）、HTTP E2E 40/40、完整 `ready` 退出码 0；React/Vue 双分辨率浏览器及草稿/本地历史版本安全回归均通过。第三十三批第九小批正准备默认关闭的本机 OIDC HTTPS 同源代理候选，真实 IdP 登录、真实 TLS 浏览器握手和两端服务端读写仍待验收。真实 IdP/JWKS、HTTPS Cookie/同源代理与双框架服务端互通仍待验收。默认 AppModule 不注册身份/工程路由，不开放工业设备写入。禁止引入客户端 PLC 连接或设备写入。**

## 2. 规则优先级

当前用户明确要求 → 本文件/适用子目录规则 → [需求](docs/REQUIREMENTS.md)与专项规范 → [SDD](docs/SDD.md)、[架构](docs/ARCHITECTURE.md)及 ADR → 已审核自有 Skills → 已审核第三方 Skills → 一般实践。不得以旧聊天代替仓库事实。

**全新安装专项规则（2026-11-27，维护者再次确认）**：依 [ADR-0073](docs/adr/0073-prisma8-fresh-install.md) 从零建设 Prisma 8 + PostgreSQL 19 正式应用。旧 Prisma 7、旧数据库和迁移对照仅为已结束实验的历史资料；禁止继续为旧数据接管、兼容、迁移或旧库专项增加开发工作或验收门禁。当前代码如有过渡依赖，只为完成原生仓储及正式应用接管而处理，接管后删除废弃入口。新库自身的工程版本、审计、报警历史、趋势与归档仍属于正常产品功能，不属于旧数据迁移。不得因此重新初始化、清库或删除其他项目资源。

## 3. 工作流

1. 每次编码前先重读 `docs/AI_MISTAKES.md` 全文，再读取相关文档、目标代码、配置，明确目标、输入输出、风险与验收；不能省略错误复盘。
2. 定位最小改动范围；未确认的技术参数只标注提议，不擅自提升为已决定。
3. 开发遵守共享核心不依赖 Vue/React、Runtime 不依赖 Editor、Gateway 独立的边界。
4. 核心需求以 `FR-*` / `NFR-*` 追踪至设计和测试；重要架构调整记录 ADR。
5. 按变更影响范围运行适用的检查、定向测试及必要真实专项；未运行、不具备环境或失败均如实说明。日常小批次不重复要求完整 `pnpm run ready`；阶段集成、跨模块重大变更及 MVP 验收时执行完整质量链。维护者 2026-11-30 要求聚焦可运行 MVP、累计代码并集中验收：日常 Git 分支和提交身份由 Agent 在修改仓库时核对，维护者 2026-12-02 再次明确不提供手工分支、HEAD 或祖先校验命令，不重复要求已完成的 Git 身份核查、已通过的无关回归或多轮格式检查。保留真实数据库目标、权限、工业安全和发布门禁；未完成的生产灾备物理目录专项不阻塞本机业务代码开发，不得伪报验收通过。
6. 按变更内容更新对应文档，再交付文件、变更原因、实测结果和遗留问题。

维护者 2026-12-07 明确要求集中研发、集中验收与集中合并：同一可交付目标中的代码、负向回归和文档尽量一次完成，不把可在同一批处理的辅助工作拆成多轮维护者验收。已有充分证据且获得授权的 PR 立即按依赖合并，不等待无关未来功能；仍未通过的生产准入、真实数据库、设备权限及不可逆操作必须保持拒绝。合并后由 Agent 核对结果并清理已经证明合入保留主线、无独有提交且不被开放 PR 引用的分支，不重复要求维护者运行已通过的测试或机械 Git 核验。

## 4. 工业安全

- 浏览器与桌面 UI 不直接连接 PLC/DCS；采集必须经过受控网关。
- V1 只读优先。任何设备写入需单独的现场授权、风险评估、服务端权限、审计与联锁确认。
- 断线、超时、无效质量必须可见；不得把旧数据伪装成正常实时值。
- 不执行组态文件携带的任意 JavaScript；拒绝 `eval`、`new Function` 等动态执行。
- 禁止提交真实令牌、口令、私钥、证书、敏感设备地址和生产数据。
- 必须评估输入校验、越权、注入、路径遍历、并发和资源泄漏。

## 5. Vue / React 对等

工程文档、Tag ID、命令语义、图元注册与 API 契约共同维护。组件、路由、生命周期由框架适配层独立实现。关键能力至少安排双向工程互通验收；不为某框架设置不兼容的项目格式。

## 5.1 仓库自有文案统一使用中文

- 面向操作人员、开发者和维护者的**自有提示与说明**一律使用简体中文，包括前端界面、SVG 文案、`throw new Error/TypeError/RangeError`、`console`、`assert` 的说明、测试 `test/it/describe` 名称、代码注释、JSDoc、CLI 检查脚本输出、部署配置注释及项目文档。
- **技术契约不翻译**：代码标识符、JSON 字段名、Tag ID、工程 Schema、图元类型、API URL、状态枚举（`GOOD/UNCERTAIN/BAD/STALE`）、环境变量和第三方包名称保持原值。界面应通过共享中文显示名称呈现，不修改协议值。
- 依赖库、Node/Vite+、Git、Docker、Rust 等**第三方工具自动生成的输出**不属于项目可控制文案，不能为强行翻译而修改底层协议或依赖源码。
- 修改异常文案时必须同步修改对应单元测试中的错误文本断言；新增文案应运行 `pnpm run messages:check` 及受影响的定向测试；完整 `pnpm run ready` 按阶段集成和 MVP 验收安排。
- 详见 [中文文案规范](docs/LOCALIZATION.md)。

## 5.2 双框架 UI 技术选型

- **React 正式使用** `tdesign-react`，图标使用 `tdesign-icons-react`；**Vue 3 正式使用** `tdesign-vue-next`，图标使用 `tdesign-icons-vue-next`。该选型为维护者 2026-11-11 明确确认，替代早期 React 优先 Ant Design 的规划。
- 依赖版本以根 `pnpm-workspace.yaml` Catalog 为准，组件和图标使用各自官方 API，优先按需引入，不使用 CDN、臆造组件或混用 Vue 2 版本。
- V0.2 采取小批次迁移，已迁移的 TDesign 控件与尚未迁移的原生表单可暂时共存；不得将“已选定组件库”描述为“全应用已完成组件替换”。Core、Runtime、工程 Schema 和工业只读边界不依赖 UI 框架。细节见 [ADR-0028](docs/adr/0028-tdesign-dual-framework-ui.md)。
- **先查组件再实现交互**：更改菜单、弹层、确认、表单、侧栏折叠、文件选择、分页或图层树前，必须先核对本仓库 Catalog 固定版本对应的 TDesign React/Vue 组件及类型/官方文档，优先使用 Dropdown、Popup、Dialog/Popconfirm、Upload、Collapse、Tabs、Tree 等既有能力。禁止无依据地用 `details/summary`、绝对定位弹层、手写菜单键盘/外部点击关闭逻辑或 `window.confirm` 重复实现 TDesign 已覆盖的职责。仅当现有组件不满足 SVG 工业画布等特殊场景时保留原生实现，并在 [TDesign 组件审计](docs/TDESIGN_COMPONENT_AUDIT.md) 说明理由。
- **跨框架验收**：TDesign 两个包版本、Props、事件和插槽分别核对；迁移既有手写入口时同步维护依赖其 DOM 的浏览器测试，不删减安全/业务断言；确保主题、键盘焦点、禁用态、弹层定位、可调整侧栏与工程逻辑画板正确显示。界面布局和面板宽度由最新设计规范及实际可用性验收决定，不再将历史像素值作为不变约束。

- **两套 Web 统一使用 Tailwind CSS v4** 处理页面结构、布局、间距及响应式工具类，品牌颜色继续使用共享 V7 主题 Token；TDesign 负责控件实现，不能以 Tailwind 替换业务 UI 组件契约。对 SVG 命中层、缩放手柄及 TDesign 覆盖等复杂样式允许保留受控的同构 CSS。Tailwind Preflight 不引入，避免与 `@adui/normalize.css` 及 TDesign 样式重复重置。Tailwind CSS 的主题和 Vite 插件统一由工作区包 `@adui/tailwind` 提供，两套应用不得重复维护配置；见 [ADR-0030](docs/adr/0030-tailwind-fullscreen-studio.md)。

## 5.3 PostgreSQL / Prisma 模型中文注释规范

- **所有新建或修改的自有业务表必须拥有中文表注释，所有物理字段必须拥有中文字段注释。** 在 PostgreSQL 迁移中显式维护 `COMMENT ON TABLE` / `COMMENT ON COLUMN`，常用自有索引同步维护 `COMMENT ON INDEX`。不能只用 SQL 文件行注释或 Prisma `///` 替代数据库元数据注释。
- `apps/server/prisma/schema.prisma` 中的每个业务 `model` 及其**全部字段和关联属性**均使用简体中文 `///` 文档注释；表和字段的英文标识符、Prisma 类型与数据库协议保持不变。
- 已应用的 Prisma 迁移**严禁回改或重新生成覆盖**，中文注释补充必须使用新的增量迁移，维护迁移校验和与历史；`_prisma_migrations` 等 Prisma 自管理系统表不属于项目业务表，无需修改。
- 建表、索引、约束和迁移遵循仓库 `postgresql-table-design`、`prisma-orm-setup` 与 `prisma-cli` Skills；新增表/字段必须同步更新 Prisma 模型文档、迁移 `COMMENT ON`、自动校验及数据库实测记录。完成修改后先校验 Schema，再在**确认的隔离数据库**执行 `prisma migrate deploy` 并核对 Navicat 中的表/字段注释。

## 6. Skills / Git / Harness

Skills 位于仓库根目录 `.agents/skills/`，索引见 [SKILLS](docs/SKILLS.md) 与 `skills-lock.json`。Prisma 8 包内技能统一通过根脚本 `pnpm run db:prisma8:skills` 同步，禁止在服务端工作区或其他 Agent 目录重复生成；使用 `pnpm run db:prisma8:skills:list` 检查状态。按需读取并审查来源与脚本，Skill 不能覆盖安全或用户授权要求。

按任务使用常规分支与 Conventional Commits；推荐中文 + gitmoji，如 `docs(project): 📝 完善工程文档`。未经授权不得强制覆盖、推送、合并、发布或部署；优先分支和 PR 审查。

**PR 指派硬性要求**：本仓库由 AI 创建或维护的所有 Pull Request（包括 Draft）必须在创建后**立即将 Assignee 设置为 GitHub 账号 `@adui-dev`**，并通过 GitHub 返回的 Assignees 列表核对成功；不得把项目称呼 `ADui` 当作 GitHub 登录名，也不得仅在 PR 正文写“已指派”。指派失败须立即重试或明确报告阻塞，不能忽略。PR 仍须保持 Draft，未经维护者明确同意不得合并。

现有质量入口见 [HARNESS](docs/HARNESS.md)。编辑规范统一放在根 `.editorconfig`；各项目 TypeScript 继承 `@adui/tsconfig/*`，Format/Lint 从 `@adui/tooling` 经根 `vite.config.ts` 统一应用。新增第三方依赖统一写入 pnpm Catalog，避免子项目维护重复版本。文档检查使用 `pnpm run docs:check`，不能代替编译、E2E、工业安全测试。

## 7. 文档职责和同步

- [REQUIREMENTS](docs/REQUIREMENTS.md)：需求、优先级、验收变化时更新。
- [ARCHITECTURE](docs/ARCHITECTURE.md) 和 [ADR](docs/adr/0001-dual-framework-core.md)：模块、选型、部署重大变化时更新。
- [SDD](docs/SDD.md)：接口、模型、状态、算法变更时更新。
- [PROJECT_CONTEXT](docs/PROJECT_CONTEXT.md)：里程碑、阻塞及真实进度更新。
- [CODEBASE_MAP](docs/CODEBASE_MAP.md)：入口或实际目录变化更新。
- [SKILLS](docs/SKILLS.md)：技能安装/更新时更新。
- [HARNESS](docs/HARNESS.md) 与 [VALIDATION](docs/VALIDATION.md)：检查、测试和执行环境变化时更新。
- [AI_MISTAKES](docs/AI_MISTAKES.md)：每次编码前强制阅读全文；发生并修复新错误后持续补充防复发记录。

## 2026-12-03 · A9-03 Windows Docker OPC UA 验收通过

维护者在 PR #267 HEAD `4f23b0ea05eae1766be9b7a02cbf34b67b5974dd` 完成增量门禁：Docker Runner Node 测试 16/16；本机 OPC UA Server/Client 与 Gateway Adapter 真实协议专项 1/1；Gateway TypeScript 检查通过；Vite+ 637 个文件格式正确、463 个受检文件零警告/Lint/TypeScript 错误；中文文案 492 个文件、Markdown 105 份和 `git diff --check` 通过。

Docker Engine 29.10.1、Compose 5.8.1。状态预检显示实验项目无残留；两个镜像构建成功，独立 internal 网络与 Simulator/Gateway 容器启动成功。Gateway 通过固定 Docker profile 完成 18 次真实 OPC UA 只读 Read、72 个固定 Tag 样本；液位样本实际覆盖 GOOD、UNCERTAIN、BAD，未知节点保持 BAD/null，BAD 液位值及源时间均为 null，GOOD/UNCERTAIN SourceTimestamp 严格递增，最终 PASS 汇总与实际批次一致。Simulator 与 Gateway 均正常退出（退出码 0）；Runner 在证据核验通过后仅移除本实验两个容器和网络，保留镜像，未创建持久化卷。服务端 SAN 启动检查通过，采集日志未出现 W27 主机名警告。

A9-03 本机非生产 OPC UA Docker 实验按证据关闭。PR #267 保持 Draft、Assignee `adui-dev`，尚未合并。SecurityPolicy None/匿名仅用于 Docker internal 隔离实验；不连接真实 PLC/DCS，不开放 Write/Call/Publish、生产机器身份、mTLS 可信上行或设备授权。ADR-0076/0077 继续 Proposed；后续 A9-04 通用运行器及 Modbus TCP/MQTT PoC 另行实施与验收。

## 2026-12-03 · A9-04 通用多协议只读运行器候选

当前独立开发分支 feat/a9-multiprotocol-runner 基于 A9-03 Windows Docker 验收后的 b546b682。新增单来源 GatewayAcquisitionRunner、固定来源 GatewayAcquisitionHost 和静态 Adapter Registry。Host 最多管理 16 个来源，并按配置限制并发；每个来源独立持有 Driver、GatewayAcquisitionSession、批次序列、重试预算和输出回调。Registry 只允许 synthetic 兼容驱动及 OPC UA 固定 local / docker profile。

ScheduledGateway 保留 A8 SIMULATION 兼容入口。OPC UA Docker 实验入口改为经 Host、Runner 和 Registry 执行，保留 opcua-UUID 会话标识及原 18 批/72 样本证据格式。

本阶段代码和测试为候选实现，尚未取得维护者 Windows 复验，不得标记 A9-04 通过。待执行 Gateway 单测、Gateway 类型检查、OPC UA 协议专项、Docker Runner 静态测试、Vite+、中文、文档门禁和真实 Docker internal 复验。ADR-0077 继续 Proposed；不修改 Core 契约、Runtime、工程 Schema、NestJS、数据库或可信上行，不连接真实 PLC/DCS，不开放设备写入。

## 2026-12-03 · A9-05 Modbus TCP 候选实现状态

A9-05 已新增固定 Modbus TCP 只读 Driver、独立 ServerTCP 模拟器、本机协议测试与 Docker internal 双容器实验候选。只允许固定 local/docker profile、Unit ID 1 和 FC01–FC04；禁止设备写入、任意网络目标、生产上行及真实 PLC/DCS 连接。

当前 pnpm-lock.yaml 已包含 modbus-serial importer，但仍保留 optional serialport 依赖图。根 workspace 已新增 optional override，维护者必须先用固定 pnpm 12.23.0 重新生成锁文件并执行 frozen install、deps:check，再执行 Windows Gateway、Vite+、中文/文档、真实 TCP 和 Docker 验收。未取得真实日志前不得标记 A9-05 通过。PR #269 保持 Draft、指派 adui-dev；不得合并 PR #268 或 main。

### 2026-12-05 · A9-05 验收完成，A9-06a 候选

E-214 验收阻塞关闭；原失败的唯一根因仍未证实。经维护者同意，PR #269 已 Squash 合入 feat/a9-multiprotocol-runner 的 8c069b45f8f4d3473ab0723d268fe840bf51129e，文件树与验收 HEAD 完全一致。#268 仍 Draft，未合并 main，无额外远端 CI 证据。 A9-06a 按 ADR-0079 声明固定 mqtt@5.17.0 候选；新增独立模拟发布端 Manifest，正式锁文件、冻结安装与供应链审阅待完成。尚无 Broker、发布程序或 MQTT Driver。联合模拟归 A9-06 后续子阶段；A9-07 按 ADR-0077 为生产可信身份及准入，另行授权。 详见 [ADR-0079](docs/adr/0079-mqtt-readonly-adapter-poc.md)。

### 2026-12-05 · A9-06a 依赖安全审计阻塞

维护者 Windows 使用 pnpm 12.23.0 正式生成锁文件，供应链策略检查 889/889，冻结安装成功；新增 32 个包，保留两项既有废弃依赖警告。随后 `pnpm audit --prod` 报告 1 个高危漏洞 GHSA-37g9-w4hg-h9qr（CVE-2026-140009），两条生产路径为 Gateway / MQTT Simulator → mqtt → ws，命令链中断。维护者另行执行 `vp check --fix`，481 个受检文件零警告、Lint、类型错误，将正式锁文件和 REQUIREMENTS 格式化提交并推送至 `4295c7857c6a1abba29773f47e7dce8b8122dca8`。本次日志未证明独立 deps:check、config:check、docs:check 或 git diff --check 已完成。

远端锁文件确认 mqtt@5.17.0 及其他工具链路径解析为 ws@8.22.1。上游 MQTT.js 固定 Manifest 声明 ws 为 ^8.18.3；官方安全公告确认 8.x 修复下限为 8.23.0，ws 8.23.1 已于 2026-11-27 发布并包含后续补丁。根 workspace 新增 `"ws@8": "8.23.1"` 精确覆盖，范围限 8.x，不改变 MQTT Catalog、消费端 Manifest 或其他主版本；不新增审计忽略、不调整发布年龄、信任策略、构建许可。原锁文件保留，必须由维护者使用固定 pnpm 12.23.0 正式重生并审阅所有 ws 路径，确认旧受影响版本不再解析，再执行冻结安装、生产及全量审计、依赖与共享配置、Vite+、文档及 Git 差异门禁。覆盖项待上游安全依赖及锁文件收敛后再评估移除。

当前仅修复候选配置，未执行修复后真实安装、审计或正式 Vite+，E-215 待 Windows 复验；PR #270 保持 Draft、Assignee adui-dev，未授权合并。未实现 Broker、发布端或 Driver，暂不推进 A9-06b；不修改 main、不连接真实 PLC/DCS、不开放设备写入或生产可信上行。

### 2026-12-05 · E-215 关闭，E-216 全量依赖审计阻塞

维护者 Windows 从 687039c3 快进后，pnpm 12.23.0 正式更新锁文件（23 行新增、22 行删除），供应链策略和冻结安装通过；pnpm -r why ws 显示仅 ws@8.23.1，生产依赖审计未发现已知漏洞。全量审计报告 24 项（1 critical、21 high、1 moderate、1 low），中断后续检查；维护者独立执行 vp check --fix，481 个受检文件零警告、Lint、类型错误，并推送仅含正式锁文件的 3086a75ab87726e30451e843393b2bad97b8a1d5。远端锁文件确认 ws@8.22.1 不再解析，E-215 的原 ws 漏洞关闭；A9-06a 全量门禁未通过，deps:check、config:check、docs:check 和 git diff --check 未取得本轮证据。

E-216：全量审计集中于 cross-spawn@7.0.6（3 项，修复下限 7.1.1）、minimatch@11.0.9（1 项，修复下限 11.0.10）及 tar@7.5.23（20 项，全部修复下限至少 8.0.2）。根 workspace 仅新增 `"cross-spawn@7": "7.1.2"` 与 `"minimatch@11": "11.0.10"` 固定同主版本覆盖，保留 ws 覆盖。cross-spawn 7.1.2 包含 7.1.1 安全修复及 Windows PATH 批处理回归修复，符合 execa 的 ^7.0.6；minimatch 11.0.10 为补丁版本，Nest CLI 原精确 11.0.9 也会受覆盖影响，须实际验证 CLI。正式锁文件保留由固定 pnpm 重生，不降低发布年龄、安装许可、审计或信任策略。

tar 独立阻塞：远端解析链为 prisma@8.0.0-rc.35 → @prisma/compute-sdk@0.43.0 → @vercel/nft@1.11.12 → @mapbox/node-pre-gyp@2.0.3 → tar@7.5.23。已核对固定上游 node-pre-gyp Manifest（tar ^7.4.0）、install.js 的 Node 流 pipe/close/error 和 package.js 的 tar.create 回调；tar 8.1.2 的 CHANGELOG 明确移除 Node 流、回调，改用 Promise 与 Web Stream。已核查 node-pre-gyp 最新稳定 GitHub 发行仍为 2.0.3、其 master 2.0.4-pre.0 仍声明 tar 7，nft 最新 1.11.20 及主分支仍引用 node-pre-gyp 2.x（主分支 Manifest）。因此不得将 tar 7 强制覆盖为 8，不删除必要依赖或伪造安全审计结果。后续独立评审可兼容的上游版本或经过真实安装/归档回归的受控补丁，并验证 Prisma 离线生成、CLI、服务端构建与全量审计；本轮未解决 tar 风险。

E-216 保持开放；两项覆盖仅为候选，未执行修复后实际安装或审计，不推断剩余漏洞数为实测。PR #270 保持 Draft、Assignee adui-dev，暂不进入 A9-06b，不修改 main、数据库、工业写入、真实设备或生产可信上行。

### 2026-12-05 · E-216 同主版本修复通过，tar 兼容补丁候选

维护者 Windows 从 b467b62a 快进，pnpm 12.23.0 正式重生锁文件（12 行新增、10 行删除），供应链策略和冻结安装通过。递归依赖路径各仅一个版本：ws 8.23.1、cross-spawn 7.1.2、minimatch 11.0.10、tar 7.5.23；生产审计无已知漏洞。依赖目录 17 个清单/58 项 Catalog、共享配置 11 个消费端、Prisma 离线契约生成（存储指纹不变，databaseAccessed=false）、CLI 4/4、Vite+ 481 个受检文件零警告错误、NestJS 构建、107 份 Markdown、Git 差异均通过。全量审计仍有 tar 20 项（19 high、1 moderate），cross-spawn 与 minimatch 公告不再出现；维护者推送仅含正式锁文件的 490afb4050c920238e4273afe288c67fd78d12ae，远端解析图核对一致。

在未找到兼容 tar 8 的 node-pre-gyp 正式版本时，选择受控临时补丁，而非无条件跨主版本覆盖。固定仅 @mapbox/node-pre-gyp@2.0.3 的 tar 边为 8.1.2（官方 2026-12-03 发行，Node >=22，项目固定 Node 24.18.0），不改变 Prisma、NestJS、MQTT 或数据库依赖版本。根 patchedDependencies 绑定精确 node-pre-gyp 2.0.3，补丁只迁移 lib/install.js、lib/package.js：本地/HTTP/认证 S3 输入流改用 tar 8 input 与 Promise，保留 strip:1、启用严格提取、finally 销毁输入，等待解包完成后回调；本地 file URL 使用 fileURLToPath，支持 Windows 路径及空格；打包移除旧回调参数，等待 tar.create Promise。原 testpackage.js 的 file 形式和 onentry 别名符合 tar 8 文档，保持不变。不修改默认路径安全规则，不启用 preservePaths、构建回退、依赖审计忽略或发布年龄豁免；补丁源代码许可证 BSD-3-Clause，随官方兼容版本到来重新审查并移除。

新增 test:deps:archive，沿实际 Prisma/compute/nft/node-pre-gyp/tar 依赖解析路径核对精确版本，使用临时目录、文本占位 .node 文件（不加载或执行）、本地 file URL 与仅 127.0.0.1 动态端口 HTTP，验证实际 package/install、内容一致、坏归档拒绝与资源回收；子进程仅继承基础环境，不继承代理、数据库或凭据。并入 ready 及共享配置检查。Docker 现有安装阶段均 COPY . .，dockerignore 未排除该补丁，仍须在阶段集成时实际核对过滤安装和镜像构建。

当前补丁基于固定上游 Git Blob 51839cc88eb07eaf57b484f52032f65abe0a50f9 / 5a8a759affc327d8aa3db9bdbe2a19b004e14939 的精确行锚点生成，6 个修改块重建一致；协作容器无法解析 npm Registry 且无固定 pnpm，不声称已应用实际 npm 包补丁、完成真实归档、审计或 Vite+。保留维护者正式锁文件，由 pnpm 12.23.0 重新生成；新版本和补丁必须共同通过实际安装。S3 认证分支及真实原生二进制加载未实测。E-216 待完整安全复验，PR #270 Draft、Assignee adui-dev，暂不进入 A9-06b，不合并、不修改 main、不连接真实设备、不开放设备写入或生产可信上行。

### 2026-12-05 · A9-06a 验收关闭与 A9-06b1 候选

维护者 Windows 在 108af302 基础上使用 pnpm 12.23.0 正式重生锁文件（11 行新增、41 行删除）、通过供应链策略与冻结安装；`pnpm -r why tar` 仅解析 tar 8.1.2，真实归档专项 2/2（1119.3938ms），生产及全量审计均无已知漏洞。依赖目录 17 个清单/58 项 Catalog、共享配置 11 个消费端、中文文案 513 个文件、Prisma 8 离线契约生成（存储指纹不变，databaseAccessed=false）、CLI 4/4、Vite+ 482 个受检文件零警告错误、NestJS 构建、107 份 Markdown 与 Git 差异检查通过。维护者提交 70e74dfb3db8d6289592756ef732abf20e2636c9；按维护者授权，PR #270 已 Squash 合入 `feat/a9-multiprotocol-runner`（282aa65f815471f85d1f21efaf7a53ca3ccf08b8），合并树与验收 HEAD 一致。E-216 在上述范围内关闭；认证 S3、真实原生二进制加载和 Docker 过滤安装仍未实测，精确补丁继续保留并跟踪上游。

A9-06b1 新增固定 MQTT 5 遥测帧、独立 QoS 1 非 retained 发布端和 Mosquitto Broker 配置候选；仅使用固定本机/容器端点和实验身份，帧最大 2048 字节，连接/发布/关闭各 3 秒门限，单会话串行、断线停止，不自动重连。Broker 固定官方 2.1.4-alpine 多架构摘要，UID/GID 1883，口令仅由后续 Runner 生成并使用固定只读 secret 文件；启动强制 `/tmp`、`/mosquitto/data`、`/mosquitto/log` 为 tmpfs，禁止匿名、retained、持久化及跨角色 Topic 权限。未启用 Compose、Runner 或 Gateway MQTT Driver，未连接真实设备。镜像安全扫描/处置、容器启动及真实 MQTT 发布/订阅与 ACL 验收未完成，禁止将静态配置当作协议安全证据。

### 2026-12-05 · A9-06b1 增量验收警告及 E-217 修正候选

维护者 Windows 在 PR #271 初始 HEAD e06fed32 执行 MQTT fixture 4/4（78.0713ms）、共享配置 11 个 TSConfig 消费端、中文文案 518 个文件、文档 107 份及 Git 差异检查均通过；Vite+ 486 个受检文件，0 错误但 1 条 eslint(no-unsafe-finally) 警告，格式化完成，提交 2f119b25d01764de2a92dad826ab965b33c119b3 包含两份 MQTT fixture 与 REQUIREMENTS 格式修改。命令退出码 0 不能视为零警告验收通过。

E-217（E-087/E-107/E-152 同类复发）：原 publisher.mjs 在 finally 内抛出关闭异常，可能覆盖原始发布故障。保留原公开入口、固定 profile、MQTT 配置、遥测帧、序号与三秒门限，分离内部 publisher-session.mjs 以便在无网络环境测试实际生命周期；分别记录运行、关闭、强制释放的固定中文脱敏故障，先尝试关闭和必要的强制销毁，finally 只移除事件与取消监听，最后在普通控制流抛出单项故障或按发生顺序聚合为 AggregateError；主动停止且关闭正常时不报错。不得通过关闭 Lint 规则消除警告，不回显第三方原始异常。

协作容器 Node.js 22.16.0：候选 publisher.mjs、publisher-session.mjs、publisher.cases.mjs 与既有 fixture.mjs 的本地 Git Blob SHA 分别为 8ea4ac03a50aa317857cdc192b6a1cc365a592fe、d594e81428f9b1fe24bdc7415ac0f7db96ef7331、11083847b00f0c3675c0c993587135e495a82bb1、f45797c63d226f6db8b7670ec8e4957a5be963f3，与远端候选一致。三份修改或新增代码 node --check 通过；实际执行 node --test apps/mqtt-simulator/test/publisher.cases.mjs，8/8、0 失败/取消/跳过，总计 3064.129316ms，包含等待连接取消、发布取消、断开、发布失败、单独关闭失败、双重失败、三重失败及关闭挂起 3000ms 门限，逐项检查关闭调用和监听移除。新增 test:mqtt:publisher 接入 ready 与共享配置。替身不建立真实 MQTT 连接，未运行固定 pnpm/Vite+ 或真实 Broker，E-217 待维护者 Windows 复验；不修改依赖或锁文件，不合并 PR #271，不接入真实设备及生产。

### 2026-12-05 · E-217 关闭与 A9-06b2a 镜像审核

维护者 Windows 从 2f119b25 快进至 41d74350，MQTT fixture 4/4（75.3783ms）、发布端生命周期 8/8（3083.7367ms，其中关闭挂起门限 3001.9776ms）、共享配置 11 个 TSConfig 消费端、中文文案 520 个文件、Vite+ 488 个受检文件零警告错误、107 份 Markdown 与 Git 差异检查均通过。维护者最终提交 e07a8ad233cbfc9390abc2e6fd0a1c2b09dcef5f，仅发布端测试文件格式变化；按明确授权，PR #271 已 Squash 合入 feat/a9-multiprotocol-runner，提交 4ae4e2ca58ace37adacfe659142c7860ace67fe6，验收与合并文件树一致。E-217 关闭，A9-06b1 静态及替身生命周期验收完成；真实 MQTT、Broker 镜像风险、ACL 与容器尚未验收，PR #268 仍 Draft，main 未修改。

A9-06b2a 先核查 Broker 镜像，不直接启动。保留 Mosquitto 2.1.4-alpine 固定索引 sha256:fa12172a051310efe5bcb7a6a11b77bd5faacb82cbacd7742aa758bf024fd8e4；本批仅 Linux AMD64，目标平台清单 sha256:339bc867f81aff6a22c106563858b2b52612b38e4aa783d8a8e018202168d984。Docker Hub 对该平台页面检索摘要显示 8 项高危、3 项中危提示，尚未取得逐项 CVE 与修复版本，不能替代真实扫描。复用现有 Windows 本机 Docker Desktop 连接预检；新增 docker:mqtt:image:review，先检查引擎架构及固定索引唯一平台摘要，再使用 Docker Scout registry:// 固定平台清单扫描，不设置严重性、仅已修复、忽略基础镜像或漏洞排除参数。扫描器退出 2 表示发现漏洞，其他非零、超时、架构或摘要不符均阻断；退出 0 仅记录扫描器未报告漏洞，不能自动批准启动。真实扫描单独执行，不进入 ready；不主动拉取至本地引擎、不构建、不创建容器或网络，扫描器可能联网读取公开镜像及缓存数据。镜像及锁文件均不改变。

源码核对：Mosquitto v2.1.4 文件 ACL 插件 acl_check.c 对 MOSQ_ACL_SUBSCRIBE/UNSUBSCRIBE 返回成功，真正读写权限另行检查。因此 SUBACK 成功或失败本身都不能证明越权消息未交付；下一步须同时验证授权接收、越权发布拒绝及未授权接收窗口内零交付，禁止客户端任意订阅。若后续要求 Broker 层拒绝订阅过滤器本身，须另评审支持该能力的插件或配置，不能冒称现有 ACL 已实现。上游 LICENSE.txt 标注 EPL-2.0 OR BSD-3-Clause（EPL 2.0 或 EDL 1.0），仍需审阅目标镜像实际 SBOM、第三方组件许可证及漏洞处置。

### 2026-12-05 · A9-06b2a 实测与 A9-06c1 研发调整

维护者 Windows 在 963738ef 对应格式化工作区实测镜像替身 8/8（72.6313ms）、共享配置 11 个消费端、中文 522 文件、Vite+ 490 个受检文件零警告错误、文档 107 份及 Git 差异检查；Docker Scout v1.28.0 对固定 AMD64 清单报告 22 项（14 high、7 medium、1 unspecified），退出码 2。审核机制验证通过，但镜像安全未通过，禁止启动。

实验 Broker 与生产 Gateway 安全准入分离；无网络驱动开发不再等待第三方镜像漏洞清零，现有镜像及扫描退出码不变。新增接收帧解析与单连接水位门禁，未接入 SDK、Registry 或实际 Socket。真实 ACL、许可证、容器及生产准入独立待验收。 详见 [镜像风险评审](docs/MQTT_LAB_IMAGE_RISK_REVIEW.md) 与 [工业协议接入路线](docs/GATEWAY_PROTOCOL_ROADMAP.md)。未来协议候选包括 S7、EtherNet/IP、Modbus RTU、SNMP v3 及行业协议，未实现；不得复制竞品 AGPL 实现。PR #272 维持 Draft，Assignee adui-dev；不触碰真实设备、生产准入或 main。

### 2026-12-05 · 非生产漏洞治理边界及 A9-06c2

维护者明确要求暂缓不涉及实际部署的漏洞治理。仅开发测试且不进入生产、不影响开发主机或正式构建的第三方组件保留风险登记、不安排专项修复或重复扫描；现有实验 Broker 22 项仍开放，禁止冒称安全通过或未经授权启动。生产依赖、部署镜像、工业只读权限及可信上行不降低门禁。

A9-06c2 新增 MqttLabReceiveDriver，实现共享 ReadonlyGatewayDriver 生命周期和单次只读传输端口，复用原帧校验。FIFO 上限 4 帧，缓存年龄达到 2000ms、溢出、帧/序号异常、断线、取消或重复就绪立即使实例失效并清空缓存；重复帧不再次交付，连接/读取/关闭各有 3000ms 本地门限，Runner 保留原操作预算。先撤销会话再单次关闭传输，不暴露原始异常或自动重连。未接入 MQTT.js 实际网络、Registry 或生产。 详见 [ADR-0079](docs/adr/0079-mqtt-readonly-adapter-poc.md) 与 [镜像风险评审](docs/MQTT_LAB_IMAGE_RISK_REVIEW.md)。PR #272 维持 Draft，Assignee adui-dev。

### 2026-12-05 · A9-06c1/c2 Windows 验收及 A9-06c3 候选

维护者 Windows 从 9caf5e58 快进后通过 MQTT 接收帧 9/9、接收驱动 12/12、Gateway TypeScript、Vite+ 494 个受检文件零警告错误、中文 526 个文件、109 份 Markdown、共享配置及 Git 差异检查；随后纯格式修改 6555e533 已推送。A9-06c1/c2 增量门禁通过。

A9-06c3 新增 MQTT.js 单次订阅传输与静态 Registry 工厂候选，按固定实验 profile、订阅确认、Socket 关闭双确认及代理禁用处理。7 项传输替身回归局部通过；正式 SDK、Registry、Vite+ 与真实协议待验收。详见 [ADR-0079](docs/adr/0079-mqtt-readonly-adapter-poc.md) 与 [验收](docs/VALIDATION.md)。不修改锁文件、生产准入或 Broker 风险登记，不重复扫描。PR #272 继续保持 Draft、Assignee adui-dev。

### 2026-12-05 · A9-06c3 Windows 验收及 A9-06d1 候选

维护者 Windows 从 a7dbedfb 快进后通过订阅传输 7/7、Registry 5/5、模拟帧 4/4、Gateway 正式类型检查、Vite+ 497 个受检文件零警告错误、中文文案 529 文件、109 份 Markdown、共享配置与 Git 差异检查；六文件格式提交 d58112c0 已推送。A9-06c3 增量门禁通过。

A9-06d1 新增固定 MQTT Tag 目录、18 批/72 样本逐批证据门禁和独立 Docker profile 采集入口。8 项局部 Node 回归通过，其中实际共享 Core、Host、Runner、接收驱动经传输替身完成正常交付及序号缺口停止；不等于真实 MQTT、ACL、容器验收。参见 [ADR-0079](docs/adr/0079-mqtt-readonly-adapter-poc.md) 及 [验收](docs/VALIDATION.md)。不修改锁文件、生产准入、实验 Broker 风险登记或启动门禁。PR #272 维持 Draft、Assignee adui-dev。

### 2026-12-05 · A9-06d1 Windows 验收及 A9-06d2a 候选

维护者 Windows 从 f3df7c7e 快进后通过采集证据 8/8、接收帧 9/9、正式 Gateway 类型、Vite+ 501 个受检文件零警告错误、中文文案 533 文件、109 份 Markdown、共享配置及 Git 差异检查；纯格式提交 6db17659 已推送。A9-06d1 增量门禁通过。

A9-06d2a 增加独立 Gateway 日志逐批复核和固定 MQTT 实验 ACL 探针候选，分别新增 6 项及 7 项无网络测试，局部 13/13 通过。按固定上游 SDK 契约关联实际 PUBLISH/PUBACK，而非仅信任发布回调或 SUBACK；E-218 记录本地候选阶段纠正。探针尚未接入真实 SDK 启动入口或 Docker 运行编排；真实 retained/QoS 2 拒绝及 ACL/隔离验收待后续。参见 [ADR-0079](docs/adr/0079-mqtt-readonly-adapter-poc.md) 和 [验收](docs/VALIDATION.md)。不修改锁文件、现有 22 项实验镜像风险或启动门禁，不重复扫描，不启动 Broker；PR #272 维持 Draft、Assignee adui-dev。

### 2026-12-05 · A9-06d2a 远端恢复与 A9-06d2b 候选

上一轮对话中断后核对远端：A9-06d2a 提交 `80182df011601983c0ebcec53f3f1770c7ad0075` 已位于 PR #272，父提交 `6db1765920b6df84afda5fe55bcee5995c34ef72`，15 文件、847 行新增/1 行删除；PR 描述已更新、Assignee adui-dev、Draft，未合并。无需恢复或重复提交；维护者尚未提供该批正式 Windows 验收，保持候选状态。

A9-06d2b 新增固定客户端镜像、独立 ACL/采集 profile、仅固定秘密文件的真实 SDK 探针入口及外部 ACL 证据复核。当前 Compose 固定拒绝 Broker 启动，不提供启动命令；22 项风险登记与生产准入不变。累计 22 项无网络局部回归通过，真实 Docker/ACL 未验收。详见 [ADR-0079](docs/adr/0079-mqtt-readonly-adapter-poc.md)、[验收](docs/VALIDATION.md)。

### 2026-12-05 · A9-06d2a/b 验收及 A9-06d2c1 候选

维护者 Windows 从 `6db17659` 快进至 `15f7f3ff` 后完成 A9-06d2a/b 累计增量验收：外部证据 9/9（85.5053ms）、ACL 探针替身 7/7（5132.8354ms）、编排静态 6/6（74.9519ms），共享配置 11 个 TSConfig 消费端、中文文案 541 个文件、Vite+ 507 个受检文件零警告/Lint/类型错误、109 份 Markdown 及 Git 差异检查全部通过。五文件纯格式提交 `7e133c5218389f01e82a47616e733ad2f1153898` 已推送，远端 PR #272 HEAD 核对一致。关闭 A9-06d2a/b 局部增量门禁；E-218 的正式 Windows 替身回归通过，不代表真实 SDK/ACL 验收。

A9-06d2c1 新增只读 Docker 本机配置预检和项目标签残留检查，8 项无 Docker 替身测试通过；真实预检单独执行，不创建凭据、镜像或容器，不放行 Broker。详见 [ADR-0079](docs/adr/0079-mqtt-readonly-adapter-poc.md) 与 [验收](docs/VALIDATION.md)。

### 2026-12-05 · A9-06d2c1 Windows 未通过及 E-219 修复

维护者 Windows 从 `7e133c52` 快进至 `88443317`：本机预检 8/8（83.3295ms）、隔离编排 6/6（72.038ms）、共享配置 11 个 TSConfig 消费端、中文文案 543 个文件、109 份 Markdown、Git 差异检查通过；Vite+ 509 个受检文件零错误但三条 typescript(unbound-method) 警告，位置为预检测试中直接传递 fixture.run 的三处。实际 `docker:mqtt:lab:preflight` 到达 mqtt-broker 服务模型校验后报告固定契约不一致并退出 1。格式化提交 `9996af61d59afe51f37d7531edb555a2231bfa3c` 已推送，远端 PR #272 HEAD 核对一致。A9-06d2c1 尚未通过，不以脚本链最终退出码 0 或格式提交说明替代零警告和真实 Docker 证据。

E-219：核实 Compose 默认秘密 target 规则，复现旧校验拒绝，候选仅兼容精确默认路径并保留完整严格校验；测试闭包箭头函数修复三处未绑定方法警告，新增脱敏差异字段。实际 Node 局部 11/11 通过，正式 Vite+、真实只读预检待复验。详见 [错误复盘](docs/AI_MISTAKES.md) 与 [验收](docs/VALIDATION.md)。不改变 Broker 启动拒绝及 22 项风险记录，不提前进入运行阶段。PR #272 保持 Draft、Assignee adui-dev。

### 2026-12-05 · E-219 关闭及 A9-06d2c2 会话核心候选

维护者 Windows 从 `9996af61` 快进至 `be6c9e76`，MQTT 预检 11/11（81.2527ms）、编排 6/6（73.9537ms）、共享配置 11 个 TSConfig 消费端、中文文案 543 个文件、Vite+ 509 个受检文件零警告/Lint/类型错误、109 份 Markdown 与 Git 差异检查均通过；实际 Docker 只读预检输出 `PREFLIGHT_PASS`、serviceCount=4、residualResources=false、brokerStarted=false、startupAdmitted=false，退出码 0。单文件纯格式提交 `4868ed468b2f3d5f3b193804302e39e372b15e7f` 已推送，远端 PR #272 HEAD 核对一致。E-219 和 A9-06d2c1 关闭；真实预检证明当时实际 Compose 规范化及项目标签资源查询通过，不代表实际容器隔离、Broker 启动许可或协议验收。

新增 MQTT 独立会话顺序与一次性秘密文件租约，直接复用外部 ACL 和采集证据校验；10 项实际 Node 回归通过，真实 Docker 执行端口尚未装配。保留独立风险准入、固定启动拒绝及 22 项风险登记。详见 [ADR-0079](docs/adr/0079-mqtt-readonly-adapter-poc.md)、[验收](docs/VALIDATION.md)。

### 2026-12-05 · A9-06d2c2 Docker 运行时身份核验候选

维护者 Windows 在 d96b7e6e 基础上通过会话 10/10、外部日志 9/9、共享配置、中文 545 文件、Markdown 109 份及 Git 差异；Vite+ 511 个受检文件 0 错误、1 条 typescript(no-base-to-string) 警告，随后格式化提交 c9afcb35 已推送。E-220 待零警告复验，不关闭会话质量门禁。

协作 Node.js 22.16.0 实际执行 `node --test scripts/docker-mqtt-lab-runtime.cases.mjs`，12/12、0 失败/取消/跳过（97.196505ms），两份 MJS 语法检查通过。源码 Git Blob f11ad692f8805ae00eead8fe9c42dc0c6acca4b9、测试 e6a755b4681d0f0b2c9c3b91f4117915dd963cab，与协作本地测试文件一致。用例仅模拟 Docker 输出与资源副作用，覆盖准备、归属、镜像、入口、跨角色挂载、额外权限和网络、退出、日志上限、停止、精确回收、残留与命令失败。新增 test:mqtt:docker:runtime 纳入 ready 和共享配置。

本批不调用真实 Docker；未核验固定 pnpm/Vite+、Windows NTFS ACL、Desktop 实际 Mounts/HostConfig 兼容性、镜像构建来源、资源创建台账或超时后 Engine 端状态。独立项目名尚未与现有固定 Compose/预检装配；30/60 秒仅是单次 CLI 期限，不是会话全局取消或 Engine 端终止证明。该模块只接受未来可信创建阶段提供的台账，不能将调用方传入 ID 当作创建归属的证明；不得提供用户输入台账或公开清理入口。现有 Broker 固定拒绝入口、22 项风险登记和生产准入不变，未启动 Broker，不重复扫描、不连接现场设备，PR #272 保持 Draft、Assignee adui-dev，不合并。

## 2026-12-07 · A9-14a 正式验收关闭与 A9-14b1 独立 Broker 设计

维护者 Windows 在 PR #279 完成 Gateway 第一组 263/265（2 个既有平台专项跳过）、扩展专项 17/17，累计 280/282、0 失败/取消；新增 Sparkplug MQTT 专项 11/11（含两项真实 MQTT.js/TCP），原 MQTT 接收 12/12、订阅 7/7，Gateway TypeScript、共享配置 11 个消费端、中文文案 622 文件、Vite+ 772 个格式文件/587 个受检文件零警告/Lint/类型错误、110 份 Markdown 和 Git 差异检查通过。维护者格式提交 f4f323808e34888fbaa260866a05e9c0a996580b 七文件排版差异经审查未发现逻辑或断言变化；明确授权后 PR #279 Squash 合入 main d860b665b4794f0e8561458ce7d49778f3b14210，文件树 556a350c4a88847362b2d6a7815d48b8a5ae7b14 与验收 HEAD 完全一致。A9-14a 固定回环接收实验关闭，不代表实际第三方 Broker、Will、ACL、Edge Node 或生产采集通过。

按 [ADR-0081](docs/adr/0081-sparkplug-independent-broker-lab.md) 优先评审 HiveMQ CE 2026.5 与 File RBAC Extension 4.6.20，已核对固定发行元数据与源码，实际归档、镜像、扩展兼容及安全待验收；不启动 Broker，不修改原 Mosquitto 风险接受或任何运行代码。下一批集中实现固定独立 Edge 与受控 Broker 装配、权限和 Will 回归，真实启动须另有明确授权。

## 2026-12-07 · A9-14b1 验收关闭与 A9-14b2 发布及归档门禁候选

维护者 Windows 在 PR #280 实际完成 Vite+ 773 个格式文件/587 个受检文件零警告、Lint 与类型错误、111 份 Markdown 及 Git 差异检查。远端 80e06341 仅 ADR-0081 三个表格排版调整；经明确授权 Squash 合入 main 897e553a，文件树 7ea44adbc173f85ee630ccb67b467086de2531d8 与验收提交完全一致。A9-14b1 文档与选型阶段关闭，ADR 保持 Proposed。

A9-14b2 首批增加固定本机 Sparkplug Edge 发布端与固定发行包字节核验。复用 MQTT.js 5.17.0，无新依赖。固定 127.0.0.1:18884、独立 lab-sparkplug-edge、43 字符凭据、MQTT 5 clean、session expiry 0、手动连接、禁止代理及重连；固定 Protobuf 金样 NBIRTH/DBIRTH/DDATA 三次 QoS 0 非 retained 发布，液位 21/22、bdSeq=7，CONNECT 注册匹配 NDEATH 的 QoS 1 非 retained Will，不主动发布 NDEATH。出生及增量分别等待可信调用方观察屏障，每次操作限 3000ms；正常/Will 模式分别非强制/强制结束，确认 SDK 结束及真实 Socket close 后才成功，运行与清理异常分别脱敏。published=3 不单独证明 Broker 交付，willVerified 始终 false。固定 bdSeq 仅适用于独立清洁实验，不证明跨会话防重放；动态 bdSeq 与真实观察器待开发。固定发行包校验仅接收调用方已读入的 Buffer，核对角色、长度、SHA-256；两包合计 108,580,531 字节。双包全部通过只证明本次所见字节，后续须绑定同一不可变内容；不下载、解压、执行或接受文件路径，startupAdmitted 始终 false。

参见 [ADR-0081](docs/adr/0081-sparkplug-independent-broker-lab.md) 与 [验收](docs/VALIDATION.md)。本批局部 14/14，正式质量及 Broker 安全仍待核验，禁止启动。

## 2026-12-07 · A9-14b2 首批验收及固定发行包本地取证与 RBAC 候选

维护者 Windows 在 PR #281 实际完成 Edge 10/10、归档 4/4，均零失败、取消、跳过；共享配置 11 个 TSConfig 消费端、中文文案 627 个文件、Vite+ 778 个格式文件及 592 个受检文件零警告/Lint/类型错误、111 份 Markdown 和 Git 差异检查通过。维护者格式提交 000644b7529a892dcaa5a7aa7824ab65d711ac31 三文件差异已审核；明确授权后 PR #281 Squash 合入 main 06ded5a3a05866d485a42c90be85f307997b5089，文件树 dbba4b3574d6328ec45e9229bff4b829d965159e 与验收提交一致。仅关闭首批发布生命周期及归档负向门禁，不重复既有专项。

下一批固定本地发行包只读取证与 RBAC 内存候选已新增，详见 [ADR-0081](docs/adr/0081-sparkplug-independent-broker-lab.md) 与 [验收](docs/VALIDATION.md)；10/10 局部原生测试不等于真实 Broker 安全。实际来源、镜像及扩展兼容和运行时 ACL/Will 尚待取证，禁止启动或扩大旧风险准入。

## 2026-12-07 · A9-14b2 实际来源验收与独立 Broker 镜像审核候选

维护者 Windows 在 PR #282 完成来源 6/6、RBAC 4/4，零失败、取消、跳过；共享配置 11 个 TSConfig 消费端、中文 631 文件、Vite+ 782 个格式文件/596 个受检文件零警告、Lint 与类型错误、111 份 Markdown 及 Git 差异检查通过。两份实际官方 ZIP 合计 108580531 字节，真实入口返回 SPARKPLUG_BROKER_SOURCE_VERIFIED，两个长度与 ADR-0081 固定 SHA-256 完全一致，artifactBytesVerified=true，imageSecurityVerified、extensionCompatibilityVerified、startupAdmitted、brokerStarted 均 false。四文件格式提交 e9450ae74b199be33af3042a2c949a16347357cf 经审核仅排版，明确授权后 PR #282 Squash 合入 main 87f85b627f1acdd0fc7a622dc8fe989025e82d9c，验收与合并文件树 1d26ce6ec2d13c110be45939f7f9fe2aaaf2a27f 一致。实际来源完整性专项关闭，后续复用原 ZIP。

新增独立 Broker ZIP 布局、固定上游 Temurin 21 基线索引/平台清单和 Scout 扫描审核、未接线的受限配置候选；详见 [ADR-0081](docs/adr/0081-sparkplug-independent-broker-lab.md) 与 [验收](docs/VALIDATION.md)。局部 Node 15/15，真实布局/镜像扫描待维护者完成。禁止默认 allow-all、JMX、WebSocket、宿主端口或生产启动，旧 Mosquitto 风险接受不迁移。

## 2026-12-07 · A9-14b2 归档与 JRE 实测、非生产漏洞治理边界

维护者明确要求“不覆盖生产部署的漏洞，不用修复”。仅限明确不进入生产部署、发布制品、正式构建/依赖链且不危及开发主机、正式凭据及其他环境的第三方实验组件，保留风险登记并暂缓专项修复，不追求漏洞清零、不对同一固定历史报告重复扫描，不阻塞独立功能研发。当前固定 JRE 风险不宣称已修复、不可利用或已批准真实运行；保留 JRE_SCAN_FINDINGS 及原退出码 2。实际组合镜像、SBOM/许可、独立隔离和单次启动授权另行验证，生产安全及工业只读门禁不变。

仓库核对：当前 Server/Web/Demo Dockerfile、基础及业务 Compose 无 HiveMQ/Temurin 直接装配引用；但根 .dockerignore 未排除 .artifacts/，Server/Web 构建阶段存在 COPY . .。后续必须补齐实验归档构建上下文排除并复核发布/CI 输入；不能仅凭 Git 忽略宣布生产隔离通过。此为生产相关边界待办，不属于实验漏洞暂缓修复。

详见 [Sparkplug 实验 JRE 风险登记](docs/SPARKPLUG_LAB_IMAGE_RISK_REVIEW.md) 与 [ADR-0081](docs/adr/0081-sparkplug-independent-broker-lab.md)。

## 2026-12-07 · A9-14b2 独立候选镜像装配与正式构建上下文隔离

维护者 Windows 在 PR #283 从 80e7b891 快进至 d96ea544 后，实际 vp check 787 个格式文件、600 个受检文件零警告/Lint/类型错误，docs:check 112 份 Markdown 及 Git 差异检查通过。结合此前 15/15、实际 49/7 归档布局、固定 JRE 平台取证和 260 项风险登记，明确授权后 PR #283 Squash 合入 main 0ca4899886b977a64b51cda749a1eae6f8bbd312，合并树 72fc6aaaeabc5e084a8dfc9da1500f32daa7c7d7 与远端验收提交 d96ea5442ea91eb4515574e7fe12bb13bdfe3a6b 一致。原 JRE_SCAN_FINDINGS 与退出 2 不变，不重新要求同一非生产基线漏洞清零或扫描。

本批修正根 .dockerignore，明确排除 .artifacts 与 **/.artifacts；仓库树无 Dockerfile 专用 dockerignore 覆盖规则。现有根上下文 Server/Web 的 COPY . . 不再按原规则包含实验归档；此为构建上下文配置修复，真实生产镜像与 CI/发布制品仍未重新构建核验。新增独立构建入口复用同次双 ZIP 长度/SHA-256、实际 49/7 目录投影摘要、固定 Broker 配置 SHA-256。按固定上游发行路径提取 10 个 Broker 文件（JAR、XSD、logback、双 SBOM、四个第三方许可材料及 README）、3 个 RBAC 文件（描述符、JAR、LICENSE），替换两份自有配置，共 15 文件；STORE/DEFLATE 仅对选定文件有界解码，验证长度、CRC32、压缩输入消耗，单文件最多 256 MiB，复用既有 512 MiB 每归档膨胀上限。排除 allow-all、官方启动脚本、示例凭据及所有非白名单文件；不提供通用解包路径，不执行 JAR、不生成真实凭据。SBOM 与许可文件仅装配并记录摘要，未完整审阅许可证、实际 XSD 或运行时兼容。

真实显式入口仅复用既有 Windows 本机 Docker Desktop Linux 命名管道门禁，拒绝外部构建器覆盖，选择默认 Docker driver（[Docker 官方说明](https://docs.docker.com/build/builders/)）。在系统临时目录生成单独 context（Dockerfile 与 payload，不传仓库根、源码、原 ZIP 或凭据），固定获取 Linux AMD64 Temurin 平台清单 sha256:540a2213eec76caba2ed5ec727034267a0537c98e94d0d469003f5db909fee72，核对配置 Image ID sha256:c0354c31371187cc74d3db319eb0d02e4fe5e748a5a680baab9897e1b9e47762 与五层；显式 docker build --builder default --platform linux/amd64 --network none --pull=false --load --metadata-file，不含 RUN/ADD/VOLUME/EXPOSE，不执行安装、升级或第三方入口。仅 COPY 固定 payload 至 /opt/hivemq，UID:GID 10000:10000、默认 ENTRYPOINT 为 /bin/false、候选实验标签、无默认 CMD/端口/卷；构建允许固定基础镜像网络获取及元数据解析，不等于完全离线。由 Buildx 配置摘要读取实际本地候选 Image ID，核对基础 DiffID 前缀与独立追加层、平台及配置；不覆盖固定标签、不推送、不开启运行容器或网络。临时上下文成功或失败均尝试回收，独立保留主故障与回收故障。保留本地构建候选和缓存；仅成功取得上述证据后输出 SPARKPLUG_BROKER_CANDIDATE_BUILT、15 项载荷摘要、contextReclaimed=true，imageSecurityVerified=false、extensionCompatibilityVerified=false、startupAdmitted=false、brokerStarted=false。默认拒绝入口不是恶意宿主覆盖的安全边界，后续实际运行仍须独立准入。

本次 8/8 局部，正式工具链与实际构建待验收；继续按 [ADR-0081](docs/adr/0081-sparkplug-independent-broker-lab.md) 保持 SP-B01～08 和生产准入独立关闭门禁。

## 2026-12-08 · A9-14b2 Sparkplug 镜像身份兼容候选

PR #284 原 Windows 实际 Docker 构建在固定基础镜像身份核验阶段退出 1。已审查完整 `docs/AI_MISTAKES.md`，新增 E-235 记录。Moby 源码确认传统镜像存储 inspect ID 使用配置摘要，containerd 镜像存储 inspect ID 使用目标 Descriptor 摘要并返回 Descriptor；Buildx metadata 同次提供 config digest、target digest 和 descriptor。候选实现分别审核两种模式，按基础镜像实际身份形状选择候选查询 ID，并保留五层、Linux AMD64、候选层前缀、非 root、默认拒绝启动及临时上下文回收门禁。

新增八项身份测试、一项 containerd 构建流程替身测试；原八项保留，专项预计 17/17。共享配置检查器已增加身份模块和回归接线断言。Windows 最新专项、配置/中文/Vite+、文档和 Git 检查及真实 Docker 构建仍待验收；不重复下载 ZIP、不重扫已登记 JRE 发现、不启动 Broker。PR #284 保持 Draft、Assignee `adui-dev`，未经明确授权不合并。

## 2026-12-08 · A9-14b2 Buildx 元数据合法缺省兼容候选

维护者 PR #284 Windows 17/17、共享配置 11、中文 639、Vite+ 791/604 零警告错误、112 份 Markdown 与 Git 差异均通过；纯格式提交 02ff2a91 已核对。真实构建已越过固定基础身份审核和 Docker 构建命令，在同次 metadata 身份审核退出 1。E-235 基础身份阻塞解除，E-236 记录 Buildx prefer-image-digest 可有意省略配置摘要，以及带证明材料的 OCI index 无单一配置摘要的合法契约；实际失败 metadata 未留档，不宣称具体字段已实测。

传统存储配置摘要仍为必需，containerd 缺省配置摘要报告 null，目标摘要、合法描述符及本地身份精确匹配不变；非法显式值和冲突拒绝，失败阶段进一步脱敏区分。协作原生 22/22、八份 MJS 语法检查通过，Docker 为替身。正式最新 Windows 质量链及实际镜像身份仍待验收。PR #284 保持 Draft、Assignee adui-dev，不升级工具链、不重复扫描登记 JRE 风险、不启动 Broker、不降低生产准入。

## 2026-12-08 · A9-14b2 候选镜像真实构建通过

维护者 Windows 22/22、共享配置、中文 639、112 份 Markdown 与 Git 差异通过；Vite+ 791/604 零错误但身份测试仍有两条类型感知警告。ae1d8507 纯格式提交后真实构建退出码 0，候选 TARGET_DESCRIPTOR 为 sha256:43e47ec92787b437e9695763ef86e901bf8ff50816a5c7e541206ceb49d6fa7f、imageConfigDigest=null、五个基础层加两个新增层、15 项固定载荷、上下文回收成功；四个安全/兼容/启动标志仍 false。E-235/E-236 构建阻塞解除，E-237 仅修改测试的 reason 类型收窄；协作实测 22/22、八份语法检查及 TypeScript 5.8.3 局部类型收窄通过。正式零警告与文档复验待维护者完成，保留现有镜像，不重复构建或已登记漏洞扫描，不升级工具链、不启动 Broker。实际镜像载荷独立回读、许可、XSD、扩展兼容和隔离准入在后续批次验证；PR #284 保持 Draft、Assignee adui-dev，待零警告后按维护者明确授权处理合并。

## 2026-12-08 · A9-14b2 镜像构建验收关闭与独立内容取证候选

维护者 Windows 在 f6971257c89991550a297826285af0eb3d976ddc 实测专项 22/22（322.6828ms），零失败、取消、跳过；共享配置 11 个 TSConfig 消费端、中文文案 639 个文件、Vite+ 791 个格式文件/604 个受检文件两轮零警告/Lint/类型错误、112 份 Markdown 及 Git 差异检查通过。结合 ae1d8507 实际候选构建退出码 0，E-235/E-236/E-237 对应构建与质量阻塞关闭。维护者明确授权，PR #284 Squash 合入 main c0b5d90362c1c122b79b090132545968e1ef4405，合并树 1572330bc04a8b58bc948d141844c5265001d7b5 与验收树完全一致。

下一批仅对已验收 TARGET_DESCRIPTOR sha256:43e47ec92787b437e9695763ef86e901bf8ff50816a5c7e541206ceb49d6fa7f 做独立只读文件取证，固定十五项构建报告 inventory（116284248 字节），不重建、不重新下载、不拉取或扫描镜像、不启动或创建容器、不推送。沿用 Windows 本机 Docker Desktop Linux 命名管道预检，读取固定基础与候选 inspect，再以完整候选 ID 执行 image save --output 至系统临时目录。不传 --platform，以保留原始目标索引；依据 Moby 固定 [containerd 导出实现](https://github.com/moby/moby/blob/923ba4711318c3acb08e43711860b213e441faff/daemon/containerd/image_exporter.go)，指定单平台会改选平台清单，省略平台保持目标描述符。无名称或路径 CLI 覆盖。核验 OCI 目标索引/清单及选中 Linux AMD64 配置和七层的内容 SHA-256、描述符长度、解码后 DiffID、本地配置与基础层前缀；取得实际平台 manifest/config 摘要，不把缺省 Buildx 配置摘要改写成目标摘要。

新增内容取证专项，协作 Node 原生 15/15。保持原归档风险登记、固定依赖及启动门禁；实际内容、XSD、许可、扩展和运行安全仍须分别验收。详见 [验收](docs/VALIDATION.md) 与 [ADR-0081](docs/adr/0081-sparkplug-independent-broker-lab.md)。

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

本轮日志未包含 git commit/push，远端 PR #287 在补录前仍为 12899920aa658fab7d32c98a8fe8fd849f95d3f6；不能证明本地格式化结果已经进入远端文件树。维护者已授权继续及合并，但先同步本地格式差异，核实最终提交后再执行 Squash。当前仅补录文档，原两份已实测 MJS、命令、测试和依赖均未改变；PR 保持 Draft，Assignee adui-dev，不要求重复已通过的许可证据提取、XSD、构建、导出或 JRE 扫描。

当前处置边界：非生产独立本机实验，仅保留原固定候选与来源材料；不推送镜像、不发布发行制品、不将第三方 JAR/ZIP/许可补证副本加入产品依赖或根构建上下文。后续再分发前分别核对真实 Broker 五份许可材料、扩展传递依赖及固定 JRE 的许可/NOTICE、适用许可选择、源码提供及声明保留义务。现有 GitHub 上游 LICENSE 不能替代实际镜像内许可文本；此前材料仅摘要核验。真实报告 licenseInventoryCollected=true，但 licenseReviewComplete、imageSecurityVerified、extensionCompatibilityVerified、startupAdmitted、brokerStarted、containersCreated 均 false；本轮不改变任何门禁。该技术评审不是法律合规意见。

下一批隔离候选集中推进：复用 `scripts/sparkplug-broker-build-identity.mjs` 的固定基础/候选身份门禁、`scripts/docker-opcua-lab.mjs` 的本机 Docker Runner 和既有 MQTT 停止态资源台账设计，不再独立重复内容取证。先实现纯编排模型及负向回归：唯一随机会话资源标签、固定镜像 ID、默认 `/bin/false` 禁止启动、独立 internal bridge 网络、无宿主发布端口、非 root 10000:10000、只读根、cap_drop ALL、no-new-privileges、禁 privileged/设备/host namespace/Docker Socket/宿主可写挂载、有限 CPU/内存/PID、禁止自动重启、秘密与可写目录受控临时空间。未来实际停止态创建与运行态检查分离；创建之前需明确授权与环境安全复核，检查容器、网络、挂载及资源标签的实际 Docker inspect 结果、异常回收与无残留，不能仅以静态模型宣称隔离通过。实际 RBAC 加载、匿名拒绝、扩展兼容、SP-B01～08 与协议 Will 验收须在真实安全准入和单次运行授权后执行；本轮没有实现或执行隔离代码、未创建/启动容器、无生产设备或写入。

## 2026-12-08 · A9-14b2 许可证据验收关闭与停止态隔离候选

维护者 Windows 在 PR #287 补录文档后完成 Vite+ 798 个格式文件/611 个受检文件零警告、Lint 和类型错误，112 份 Markdown 与 Git 差异检查通过。最终提交 fb6a71e31895bda936a7e8fdcf33f0babce57827 已推送，三份 MJS 排版差异经审查未发现业务逻辑或断言变化；经维护者明确授权 Squash 合入 main eec502f103c08fab0ed3729d5662666d63fd3d9e，合并树 cdd76dd44a277bc97ff2b35210789a6dae04f98a 与验收树一致。沿用前次真实许可证据 58 项逐一一致、零差异及 javax.annotation-api 1.3.2 上游补证，不冒称最终提交再次执行真实取证。完整制品许可、镜像安全、扩展及启动准入仍未通过。

A9-14b2 新增独立停止态资源验收候选（FR-003/004/007、NFR-001/003/005/006 实验范围）：真实入口仅接受唯一显式参数 `--confirm-sparkplug-stopped-only`，复用原本机 Docker Desktop Runner、固定候选 ID 43e47ec9… 与基础身份审核，额外绑定独立内容取证实际平台 Manifest sha256:c37f41fef9e7790d107eb5b81108b8b388913d99f0a6a96ce534f06bf2a6cdc5（[Moby containerd GetImage](https://github.com/moby/moby/blob/master/daemon/containerd/image.go) 与 [container inspect API](https://github.com/moby/moby/blob/master/api/types/container/container.go) 区分目标 ID 与平台 Manifest；实际 Docker 版本行为仍待核实）。独立随机 128 位会话名和固定作用域标签；先按标签和名称前缀查容器、网络、卷残留，有残留拒绝任何创建及删除。只创建一个 internal bridge IPv4 网络，检查后再创建一个 `--pull=never`、linux/amd64、入口 `/bin/false` 的未启动容器。非 root UID/GID 10000、只读根、ALL capabilities 移除、no-new-privileges、private IPC/cgroup、runc、512 MiB 内存与同等 memory-swap、1 CPU、128 PID、禁止重启及健康检查、停止态 log-driver=none；仅声明 /tmp 32 MiB、data 64 MiB、log 32 MiB 三个 noexec/nosuid/nodev tmpfs，无发布端口、host namespace、设备、宿主挂载、Docker Socket、环境覆盖、秘密文件和数据卷。实际 inspect 检查容器 ID、名称、标签、目标 ID、平台 Manifest、从未启动状态及配置；允许创建态网络 ID 空表示但不视为实际运行网络证据。

停止态配置及回收证据不是实际挂载权限、网络隔离或 JVM/扩展加载证明。512 MiB/1 CPU/128 PID 为停止态实验建议限额，未作 HiveMQ 性能容量承诺；后续真正运行须单独核对 Java 写入目录、JVM 资源、独立秘密租约、扩展和许可义务及镜像安全，独立取得启动授权，不能启动本停止态容器（入口固定 /bin/false，日志关闭）。SP-B01～08 不关闭，不接入现场或开放写入，不重建/重新导出镜像、不重复 XSD、许可证据提取或历史 JRE 扫描。

## 2026-12-08 · A9-14b2 停止态验收关闭与临时凭据租约候选

维护者 Windows 在 PR #288 修复候选 5ee36464 实际通过停止态专项 13/13（187.6792ms）、零失败、取消及跳过；中文 648 文件、Vite+ 800 个格式文件/613 个受检文件零警告/Lint/类型错误、112 份 Markdown 和 Git 差异检查通过。最终格式提交 9a4b043b6885720f6220970f4f5d036e8df38294 已推送，两份 MJS 格式差异经审查未发现业务语义或断言变化。该提交对应真实固定镜像 sha256:43e47ec92787b437e9695763ef86e901bf8ff50816a5c7e541206ceb49d6fa7f 返回 SPARKPLUG_BROKER_STOPPED_ISOLATION_VERIFIED、退出码 0；containersCreated=1、networksCreated=1、resourcesReclaimed=true、residualResources=false、stoppedIsolationVerified=true。runtimeIsolationVerified、secretFilesCreated、licenseReviewComplete、imageSecurityVerified、extensionCompatibilityVerified、startupAdmitted、brokerStarted 均 false。经维护者明确授权 PR #288 Squash 合入 main 7085653d3de4b4c921069707e63ead85d3d7a5ae，Git Tree 214a990df48afa1d3f0cb5e8fc93f16f2b82ae85 与验收树完全一致。E-239 实机验收阻塞关闭，不推断首次失败的唯一字段或根因。

A9-14b2 新增独立 Sparkplug 临时凭据租约与真实 Windows 主机核验入口，复用原已评审 RBAC 生成器，不改变固定 Topic、QoS、保留消息、角色及哈希策略。将现有 MQTT NTFS 权限探针的固定 PowerShell 程序抽取为内部协议白名单配置；保持 MQTT 双文件目录、生成脚本、参数及输入逐字一致，不对外开放任意策略。Sparkplug 独立随机临时目录仅允许 scada_sparkplug_gateway_password、scada_sparkplug_edge_password、credentials.xml 三个固定文件；真实 Windows 仅允许固定本机 NTFS，目录不得包含重解析点，目录及空文件所有者/ACL 仅当前用户和 SYSTEM，先保护空目录并独占创建、核实全部三个空文件后才生成两个独立 32 字节随机口令（规范 43 字符 Base64url）；不接受外部口令、文件名或路径。固定 PBKDF2-HMAC-SHA512、210000 次迭代、每用户独立 32 字节盐、64 字节派生哈希；独立重算并恒时比较角色哈希，XML 只含哈希不含明文。通过原独占文件句柄写入、按实际长度回读比较，核对 dev/ino、单硬链接及长度；关闭全部句柄后返回内部租约，真实 CLI 立即按身份精确回收，只删除本次文件及空目录，不递归删除、拒绝未知和硬链接替换对象。固定阶段错误脱敏，报告不含口令、哈希、路径或外部原始异常；不将秘密传入子进程命令、环境或 Docker。

该阶段仅验证主机侧一次性凭据文件的 ACL、内容与回收，不是容器 UID 10000 文件访问、Docker 挂载、Java 内存/文件行为、实际 Broker 认证/授权或运行隔离验收。回收为逻辑删除，不承诺 SSD、备份或 JS 字符串内存的安全擦除，不抵御本机管理员、同用户恶意并发或进程强制终止。测试使用独立短命随机测试口令、注入的权限替身与本地临时文件，不是 Windows ACL 实测；真实入口不会以 POSIX 模式降级。现有固定候选镜像和停止态入口不改变，不重建、导出、扫描镜像，不重复 XSD、许可或停止态验收；不创建容器、不运行 Broker、不接入现场设备。完整许可义务、镜像安全、扩展兼容、SP-B01～08 与启动准入仍未关闭，下一批须独立准备受控只读挂载和扩展配置兼容证据。

## 2026-12-08 · A9-14b2 临时凭据实机关闭与只读挂载候选

维护者 Windows 在 PR #289 完成新租约专项 10 通过/1 个非 Windows 平台跳过/0 失败（1197.583ms）、RBAC 4/4、原 MQTT NTFS 8/8，合计 22/23、无失败；11 个 TSConfig 消费端、中文 650 文件、Vite+ 802 个格式文件/615 个受检文件零警告/Lint/类型错误、112 份 Markdown 与 Git 差异检查通过。最终三份格式提交 9c7ba6ef2b989eef9c485dc38a46b5653704e8ac 已推送，经实际差异审查未发现业务逻辑变化。真实 Windows SPARKPLUG_BROKER_SECRET_LEASE_VERIFIED 退出码 0，secretFilesVerified=3，directoryProtected、independentRolePasswords、rbacHashesVerified、readbackVerified、secretsReclaimed 均 true；Docker 挂载、完整许可、镜像安全、扩展兼容、运行隔离、启动及容器创建仍 false。经维护者明确授权 PR #289 Squash 合入 main 074aa9b877fef779227383b55a62753bbba1d323，合并树 bc624cc69876938a834e51a1d46109f85689ba22 与验收树一致。

A9-14b2 只读凭据挂载候选：新增 `scripts/sparkplug-broker-mount.mjs`，复用真实 Windows NTFS 临时租约、固定候选镜像身份、已验收停止态 Runner 与精确回收。只允许该租约下固定 credentials.xml 单文件，以 `--mount type=bind,src=...,dst=/opt/hivemq/extensions/hivemq-file-rbac-extension/conf/credentials.xml,readonly,bind-propagation=rprivate` 注入。拒绝 UNC、相对路径、路径穿越、CSV 注入、非固定名称、旧凭据目录及明文角色口令文件。按原 MQTT 已审核表示核对 Windows 盘符路径及 `/run/desktop/mnt/host/`、`/host_mnt/` 的精确映射。要求 HostConfig.Mounts 恰为一个固定只读 bind、rprivate、不可自动创建源路径，实际 Mounts 唯一固定目标且 RW=false，允许原三处 tmpfs 声明，不接受未知、重复、额外或可写挂载。默认原停止态模式仍禁止全部宿主绑定。保留固定 `/bin/false`、internal 网络、固定身份、非 root、无端口、资源限额和原回收台账；不调用 start/run/exec/cp。新增独立显式入口，默认 ready 只执行替身测试。

本批只验证 Docker 停止态挂载声明及主机租约联动，不能证明实际挂载可读性、UID/GID 10000 读取权限、JVM 文件访问、扩展配置解析/归档、认证或运行隔离。上游现代路径已在前批核实，旧路径覆盖仍须实际启动前独立检查。源文件权限沿用已通过的 Windows NTFS 核验，不修改全局 Docker 配置、不重新构建、导出或扫描镜像、不重复已独立验收的 XSD、许可和主机真实租约入口，不启动 Broker、不连接真实设备、不开放写入，完整许可、安全和 SP-B01～08 不关闭。临时文件逻辑删除不代表安全擦除，不能抵御同用户恶意并发或强制终止。

## 2026-12-08 · A9-14b2 只读凭据挂载入口阻塞与修复候选

维护者 Windows 在 PR #290 的旧代码上实际通过挂载 8/8、停止态 16/16、临时凭据 11 通过/1 个非 Windows 平台跳过，合计 35 通过、0 失败；共享配置 11 个 TSConfig 消费端、中文 652 文件、Markdown 112 份及 Git 差异检查通过。格式提交 8536856259fa2775baac2a9b29a19a018c5136cb 已推送。Vite+ 804 格式文件/617 受检文件仍有一条 eslint(no-control-regex) 警告，真实挂载入口在动态导入停止态模块时报告 unsettled top-level await、退出 13；维护者再次拉取仍为同一旧提交，重复验证未取得新的挂载证据。不能宣告本批验收通过。

E-241/E-242 修复候选：将原挂载错误类型、目标、来源校验、参数构造及双层挂载核验移至无副作用的 `scripts/sparkplug-broker-mount-contract.mjs`；停止态模块只依赖共享契约，原挂载 CLI 保留旧导出及显式确认参数，消除 CLI 顶层 await 动态导入与反向静态依赖的循环。来源检查逐码元拒绝 ASCII 0～31 和 127，原 CSV/路径/只读检查保持不变；不关闭 Lint 规则。

协作 Node 22.16.0 挂载专项 10/10、四份 MJS 语法通过，正确确认参数的旧代码负向回归实际复现退出 13。正式 Windows Vite+、停止态回归与真实挂载尚待验收。

PR #290 保持 Draft，Assignee adui-dev；不改变固定镜像、权限租约、停止态入口 /bin/false、internal 网络、只读单文件绑定、精确回收或生产安全门禁，不新增依赖，不启动 Broker，不重复镜像构建、内容导出、漏洞扫描或已通过的独立主机凭据验收。

## 2026-12-08 · A9-14b2 只读挂载验收关闭与独立凭据读取候选

维护者 Windows 快进至 PR #290 修复提交 `08d49577e21edbac6ce6a42f1778c5cfa52cf1eb`，挂载 10/10（282.2611ms）、停止态 16/16（174.8592ms），零失败、取消和跳过；沿用旧提交未改变的临时凭据 11 通过/1 平台跳过，累计 37 通过/1 跳过。共享配置 11 个 TSConfig 消费端、中文文案 653 文件、Vite+ 805 个格式文件/618 个受检文件零警告、Lint 与类型错误、112 份 Markdown 及 Git 差异检查通过。格式化后工作区干净，无新增格式提交。真实固定候选镜像挂载返回 SPARKPLUG_BROKER_CREDENTIAL_MOUNT_VERIFIED、退出 0，唯一绑定、停止态隔离、Docker 资源及秘密回收均 true、无残留、明文口令未挂载；实际凭据读取、运行隔离、完整许可、镜像安全、扩展兼容、启动准入及 Broker 启动均 false。E-241/E-242 按 Windows 实测关闭。经维护者授权，PR #290 Squash 合入 main `c605703b6111353f94f000c16dad6d1c512394ae`，Git Tree `cd7ac07aa7d2e37fa6f2713df81d0472ec46e3f9` 与验收提交完全一致。

新增独立读取探针候选 `scripts/sparkplug-broker-read.mjs`，复用已验收固定 Image ID/平台清单、Windows NTFS 三文件租约与双层挂载契约。不修改原停止态 `/bin/false` 入口。真实入口只在 Windows 接受唯一参数 `--confirm-sparkplug-credential-read`，不接受用户镜像、命令、路径或设备目标。单次随机会话、同范围残留预检、唯一只读 credentials.xml、`--network=none`（不创建网络）、UID/GID 10000、只读根、ALL capabilities 移除、no-new-privileges、private IPC/cgroup、runc、64 MiB 内存与等额 memory-swap、0.5 CPU、32 PID、禁止健康检查、重启和日志，不发布端口、不挂载明文角色口令。固定镜像默认禁止 Broker 启动；新探针唯一例外覆盖入口为固定 `/bin/sh -c` 程序，仅调用固定 Linux id/stat/sha256sum，无 Java、HiveMQ、协议进程或外部命令注入。创建后核对真实容器身份、固定命令、环境、权限、网络和挂载，再启动一次性读取探针，退出后再次核验隔离和退出状态。

真实探针程序只读取两份固定 XML，拒绝两处旧路径，摘要仅内部核对，完成精确回收；新增独立原生回归入口，默认 ready 不运行真实探针。

本批只证明限定探针内读取和文件路径契约，不证明 HiveMQ/JVM 实际读取、XML schema 完整合法、扩展 ABI、配置重载或归档行为、RBAC 认证授权和 Will、Broker 运行隔离、完整许可与镜像安全。未单独取得启动准入和授权时，licenseReviewComplete、imageSecurityVerified、extensionCompatibilityVerified、runtimeIsolationVerified、startupAdmitted、brokerStarted 均保持 false；SP-B01～08 不关闭，不启动 Broker、不接入真实设备、不开放写入或生产网络。探针使用的 Ubuntu coreutils 在固定镜像实际可用性待实机核验，缺失即失败，不拉取替代镜像、不扩大权限或改 ACL。

## 2026-12-08 · A9-14b2 凭据读取验收关闭与独立 JVM 预检候选

维护者 Windows 在 PR #291 完成读取 13/13、凭据租约 12 通过/1 非 Windows 平台跳过、挂载 10/10，合计 35 通过/1 跳过/0 失败；11 个 TSConfig 消费端、655 个中文文案文件、Vite+ 807 格式文件/620 受检文件零警告、Lint 与类型错误、112 份 Markdown 及 Git 差异检查通过。最终格式提交 `f699cb1698cc63e4020cb0a29fda926a95c35e90` 已推送，三份 MJS 差异审查仅格式调整，未发现业务或断言变化。真实固定镜像读取返回 SPARKPLUG_BROKER_CREDENTIAL_READ_VERIFIED、退出 0，UID/GID 10000:10000、单文件只读绑定、同一凭据与固定扩展配置读取、两旧路径不存在、资源和秘密回收均通过；无网络创建、无残留、无明文口令挂载。运行隔离、完整许可、镜像安全、扩展兼容、启动准入、Broker 启动仍 false。经维护者授权 PR #291 Squash 合入 main `7046d2b4d037415cc28bef89a224354875dbbbc9`，Git Tree `2193c7a550b2a5cb8455377e256b48215c3beedb` 与最终验收提交一致。

新增 `scripts/sparkplug-broker-jvm.mjs` 独立 Windows 确认入口，只允许 `--confirm-sparkplug-jvm-preflight`。复用已验收固定镜像及清单、NTFS 三文件租约、同一 XML 单文件只读挂载、无网络模式、UID/GID 10000、只读根、全部 capability 移除、no-new-privileges、private IPC/cgroup、runc、无端口、无日志、无重启、精确回收。只在新模式允许专用 `/tmp` 16 MiB noexec/nosuid/nodev tmpfs、256 MiB 内存及等额 memory-swap、1 CPU、64 PID、60 秒执行超时。原 Shell 读取模式的固定命令、64 MiB 内存、0.5 CPU、32 PID、无 tmpfs 和报告不变；两模式共享内部编排，不提供任意命令、路径、镜像或 JVM 参数注入端口。

独立 URLClassLoader 的链接和 XML 解析不等价于 HiveMQ 实际扩展装载器、SDK Services 生命周期、定时任务、日志、归档、RBAC 认证/授权或 Will。licenseReviewComplete、imageSecurityVerified、extensionCompatibilityVerified、runtimeIsolationVerified、startupAdmitted、brokerStarted 均保持 false，SP-B01～08 仍待独立验证。不得据 JVM 预检成功自动授权 Broker 启动。无需重建镜像、重复扫描/导出或重新安装依赖；不接入真实设备、不开放写入。

## 2026-12-08 · A9-14b2 JVM 实机验收关闭与运行准入评审

维护者 Windows 在 PR #292 完成 Node 原生读取及 JVM 专项 20/20（459.7939ms），零失败、取消、跳过；共享配置 11 个 TSConfig 消费端、中文文案 657 文件、Vite+ 809 个格式文件/622 个受检文件零警告、Lint 与类型错误、112 份 Markdown 及 Git 差异检查通过。最终格式提交 `7b6509a573a467b57744b8c258bc35a977e4af7f` 已推送，三份 MJS 差异审查仅格式调整。真实固定镜像 JVM 报告 `SPARKPLUG_BROKER_JVM_PREFLIGHT_VERIFIED`、退出 0；UID/GID 10000、两份 XML 读取、两处旧路径不存在、实际解析、SDK 链接、2 用户/2 角色/10 权限、哈希金样、缺失用户负向对照、无归档、资源与秘密回收均通过。无网络创建、无残留、无明文口令挂载。维护者明确授权后 PR #292 Squash 合入 main `647ae86e612ddd66b5ec04a558abee90ec2646de`，Git Tree `c5ea081b680698ac704564a855beda7c4e4c1750` 与验收提交一致。

下一阶段见 [Sparkplug 独立 Broker 运行准入评审](docs/SPARKPLUG_BROKER_RUN_ADMISSION.md)。固定版本上游源码核实：run.sh 要求 home 可写且启用 OOM 堆转储；Broker 扩展系统和 RBAC 主类可能记录错误或无认证 provider 警告而不退出进程。后续保持只读根，固定独立启动入口，不能以进程或监听代替正反向认证；缺失扩展按外层门禁失败关闭。历史基础 JRE 风险修复延期不等于组合镜像风险接受；实际制品许可、组合镜像风险处置与独立单次授权仍缺失。本轮仅设计与文档，不创建/启动容器，不改依赖、配置或代码，不重复已通过专项。SP-B01～08 及所有运行/生产准入标志仍 false。

## 2026-12-08 · A9-14b2 运行准入评审验收关闭与 Java 风险补证候选

维护者 Windows 在 PR #293 完成 Vite+ 810 个格式文件、622 个受检文件零警告、Lint 与类型错误，113 份 Markdown 和 Git 差异检查通过。最终格式提交 `3f95f23c9bf5fe34951dd652310c5b3addcd7d0c` 已推送，实际差异仅一份 Markdown 表格排版。经维护者明确授权 Squash 合入 main `42ef6195640827d19d766257bdd9d9b47cb8e373`，Git Tree `2011fea6790e358c720fae43430843fcb9873a6a` 与验收提交完全一致。该文档合并不构成独立风险接受或 Broker 启动授权。

新增 `scripts/sparkplug-broker-risk-evidence.mjs`，只接受 Windows 本机唯一确认参数 `--confirm-sparkplug-java-risk-review`。复用现有固定发行包读取、受限 ZIP 提取和已验收候选库存，核对官方 SBOM JSON 与五份公开许可材料的长度、SHA-256 和 UTF-8 字节解码；确认原官方 SBOM 顶层 58 项，保留五份许可原文，供实际材料义务人工评审，不以摘要或上游 LICENSE 替代实际文件，不擅自选择许可证。复用现有本机 Docker Runner 及 `inspectFixedSparkplugImage` 前后核对固定组合镜像与平台清单，不接受可变标签、任意镜像、任意文件、任意命令或外部报告。

实际 Scanner 风险取证与许可材料审核见 [独立运行准入](docs/SPARKPLUG_BROKER_RUN_ADMISSION.md)。

本批新增的是固定组合镜像 Java 风险和实际许可材料取证能力，不是完整 SBOM、完整许可法律结论、漏洞可达性分析、镜像安全通过或风险接受。报告只在维护者显式命令后产生，不自动写入仓库或上传；原文与扫描输出仅供本机审核（分享前核对可能存在的本机路径等信息），不创建容器、网络或秘密，不启动 Broker、不重建、导出、拉取镜像，不重复基础 JRE 历史扫描，不新增第三方依赖，不开放生产和设备写入。licenseReviewComplete、imageSecurityVerified、riskAccepted、extensionCompatibilityVerified、runtimeIsolationVerified、startupAdmitted、brokerStarted 仍 false；SP-B01～08 不关闭。

## 2026-12-08 · A9-14b2 组合镜像 SBOM 读取阻塞与修复候选

PR #294 维护者在 `40e78342` 完成风险专项 10/10、共享配置、中文文案、Vite+ 812/624 零警告错误、113 份文档及 Git 差异检查；真实风险入口在组合镜像 SBOM 读取阶段退出 1，尚未取得实际组件及漏洞证据。E-243 修复候选仅将固定形式本地 CycloneDX 查询的捕获及读取上限提高至 8 MiB，其他 Docker 命令、许可材料和 Maven CVE 仍为 1 MiB，区分外部子进程异常、输出超限、超时、权限及非零退出，保留脱敏计数与原安全边界。协作独立 Node 探针实际 6/6，不是全仓专项；新增风险专项预期 13/13，Windows 真实 Scout 和正式质量链待复验。实际失败根因仍未确定，不重复基础 JRE 扫描，不重建、拉取、启动镜像或自动重试，不放行 Broker。详见 [验收](docs/VALIDATION.md)。

## 2026-12-08 · A9-14b2 Scout 空镜像引用阻塞与固定本地名称候选

PR #294 在 `00f02b21` 的维护者 Windows 风险专项 13/13、共享 Docker Runner 16/16、Vite+ 812/624 零警告错误、113 份文档和其他增量门禁通过，工作区干净。实际 Scout v1.28.0 缓存索引 244 个全部包后报 `could not parse reference: `，退出 1；未取得实际 Maven 风险证据。原构建没有 `--tag`，E-244 候选使用固定摘要命名的专用本地别名，查询缺失才创建、已有只复用同身份，扫描前后核验，不自动覆盖或删除、不自动重试。新的 Windows 唯一确认参数为 `--confirm-sparkplug-java-risk-review-with-local-alias`；旧参数拒绝。显式执行仅可能增加一个持久本地标签，即使失败也保留；仅本次进程及其子进程请求 `DOCKER_SCOUT_NO_CACHE=true`，不清理全局缓存。要求独占本机 Docker，不与 retag 或清理并发。保留固定目标及平台身份、Maven 限定、300 秒和原安全门禁；不拉取、构建、导出、启动镜像或容器，不重复基础 JRE CVE 扫描。协作独立 Node 探针 6/6；正式风险 16 项、共享 Runner 16 项、Vite+、真实 Scout 待复验。根因解释及新方案兼容性尚未实机闭环。详见 [验收](docs/VALIDATION.md)。

## 2026-12-08 · A9-14b2 实际组合镜像风险评审

PR #294 已合并 main `473ba7d0`，最终 Windows 32/32、Vite+ 812/624 零警告错误、113 份文档及两次真实 Scout 取证均通过（退出 2，发现漏洞）。已收到实际完整报告并重算扫描原文与五份许可材料摘要；37 项 Maven 发现（1 严重/16 高危/18 中危/2 低危）、7 个受影响组件、官方/Scout 非 POM 56/48、共同 38/缺 18/额外 10，实际许可清单与官方非 POM 精确匹配 44/56。详见 [实际风险与许可处置评审](docs/SPARKPLUG_BROKER_RUN_ADMISSION.md)。保留既有非生产风险条件性延期，不为清零重建或替换镜像，不重复扫描；固定 TCP 1883 声明不证明严重 TLS 风险不可达，完整许可、风险接受、运行隔离及独立单次启动授权未完成。保持启动拒绝、SP-B01～08 未关闭、生产/再分发/设备写入禁止；下一批集中设计实现 A9-14b3 固定会话及事前约束，必要离线补证与独立授权后才允许真实运行。本批仅文档，未执行正式 Vite+ 或 docs:check。

## 2026-12-08 · A9-14b3 固定会话离线观察契约候选

入口：[Sparkplug 离线会话契约](scripts/sparkplug-lab-session.mjs)。

PR #295 经维护者授权 Squash 合入 main `092fffba1fcc76f302b09b63dfa7c73e69e03121`，最终验收 `f164813a9f4812dc11e575b48f6139f071832639` 仅调整风险统计表格排版，Git Tree `bfb5b256d1e0f953bbad86716cc256d889500f8c` 一致；Windows Vite+ 812 格式/624 受检零警告错误、113 份 Markdown、Git 差异检查通过。合并不构成风险接受或启动许可。

A9-14b3 首批新增纯离线固定会话与观察契约：绑定原候选 Image ID、平台 Manifest、已收到的实际风险报告 SHA-256，固定随机会话标识格式、三个角色名称和资源标签、五个主题及 12 项越权观察用例。六阶段记录必须依次为准备、认证、ACL、正常断开、异常断开、回收；校验同一会话、递增累计时刻（120 秒仅为候选预算）、精确资源 ID、内部网络/零发布端口/零卷、正反向认证原因码、五项 SUBACK、固定出生/增量/Will 观察、独立客户端身份、唯一 BAD/null 与旧正常值零交付、逆序容器与同一网络回收。拒绝错代次、顺序、重复 ID、非法身份、额外字段、错误原因码、权限对照缺失、Will 或残留不一致。固定阶段脱敏，不回显外部证据原文。新增 `test:sparkplug:interop` 并接入 ready 与共享配置断言，不设真实运行 CLI。

本模块只验证测试夹具的归一化观察结构及约束，不装配真实 Docker 执行端口，不接收外部报告作为授权，不证明任何字段的现场真实性、实际资源所有权、完整容器隔离、认证 provider 或 Broker 原始 ACK、真实 Will、QoS 0 拒绝原因、观察窗口或 SP-B01～08 已通过。120 秒只是累计证据上限，不是操作超时或真实取消保证。实际 Edge 仍仅回环地址、Gateway 仅 broker-local，客户端固定 Docker 镜像/profile、真实包采集、过期死亡/断线/缺失扩展夹具、按实际台账回收及独立授权仍待实现。成功结果明确保留 startupAdmitted、brokerStarted、runtimeIsolationVerified、protocolInteropVerified=false；风险、许可、生产和设备写入门禁不改变，不创建资源、不启动 Broker、不重建或重扫镜像。固定身份和主题来自当前仓库与已评审报告，未修改既有接口或依赖。

## 2026-12-08 · A9-14b3 客户端固定 Docker profile 与角色凭据挂载候选

PR #296 已经维护者明确授权 Squash 合入 main `71f3a9cc103d9f93bb0b338ffb2d8aa61dfd614c`。最终验收提交 `f6f41f04c9e5fcf0260a99c03bb94e065eaf2507` 仅格式化两份 MJS，Git Tree `0e5d325e3ee6462a89eb87f7be522707bcb3a2df` 与合并树一致。维护者 Windows 离线会话专项 9/9（75.8633ms），共享配置 11 个 TSConfig 消费端、中文文案 661 个文件、Vite+ 814 格式/626 受检零警告错误、113 份 Markdown 与 Git 差异检查通过。该验收不构成实际 Broker 互操作或启动许可。

本批在既有 Edge 会话、SDK 装配及 Gateway MQTT 订阅内部增加显式 `broker-docker`，唯一固定地址为 `mqtt://sparkplug-broker:1883`。旧 `broker-local` 及 Edge 省略 profile 时仍为 `mqtt://127.0.0.1:18884`；其他 profile、任意地址及对象拒绝。不修改通用 Gateway 注册表、协议金样、MQTT 5 固定角色、五主题 SUBACK、观察屏障、Will、无重连及关闭规则。未来独占 internal 网络必须核验 Broker 别名实际归属，固定 DNS 字符串本身不代表安全隔离。

复用原只读挂载契约内部路径与双层 Mounts 核验，新增固定 Edge/Gateway 角色入口，仅允许同一个 Windows 临时租约目录的三份预期文件；拒绝额外字段、访问器、跨租约、角色交换和路径注入。Broker 仍仅可挂载原 credentials.xml；Edge 仅绑定 `/run/secrets/scada_sparkplug_edge_password`，Gateway 仅绑定 `/run/secrets/scada_sparkplug_gateway_password`。两客户端固定只读单文件 bind、rprivate、不自动创建源路径；核对请求 HostConfig.Mounts 与实际 Mounts，兼容原 Docker Desktop 路径映射，仅允许额外 /tmp tmpfs 目标，不接受其他明文口令、XML、重复或未知挂载、可写 bind。路径契约不证明实际 NTFS 权限、同租约文件身份或内容、UID 读取及 tmpfs 参数；真实执行端口仍须调用原租约 assertCurrent 并验证实际隔离、挂载及回收。

不新增第三方依赖、镜像、Compose、真实启动 CLI 或生产配置，不拉取、重建、扫描、创建或启动容器。尚缺实际客户端入口/镜像、固定网络和资源台账、原始 MQTT 包级观察、拒绝原因与观察窗、过期死亡/断线/缺失扩展夹具、风险处置及独立单次授权；SP-B01～08 未关闭，licenseReviewComplete、imageSecurityVerified、riskAccepted、extensionCompatibilityVerified、runtimeIsolationVerified、startupAdmitted、brokerStarted 与 protocolInteropVerified 仍不作通过判断。禁止生产部署、再分发、真实设备与写入。

详见 [运行准入评审](docs/SPARKPLUG_BROKER_RUN_ADMISSION.md) 与 [验收](docs/VALIDATION.md)。

## 2026-12-08 · A9-14b3 固定客户端会话入口与镜像候选

PR #297 已经维护者授权 Squash 合入 main `ad3436f7ca8f48dfddae93de715cc95df2117a87`，最终验收提交 `ea27255f1aaec2413d48dea67b5ae100fc0cfab9` 的五份文件仅格式化，Git Tree `0fc73793dc242aae6e0f9eeb7868d74c05736534` 与合并树完全一致。Windows Edge 11/11、Gateway Sparkplug MQTT 12/12（含真实 SDK 测试对端）、角色挂载 15/15，合计 38/38；Gateway TypeScript、共享配置 11 个 TSConfig 消费端、中文 662 文件、Vite+ 815 格式/627 受检零警告错误、113 份 Markdown 和 Git 差异检查通过。

在既有 MQTT Dockerfile 中复用 simulator-runtime 与 gateway 固定依赖层新增 `sparkplug-edge`、`sparkplug-gateway` 构建目标，默认 CMD 不携带内部确认；原最终 multiprotocol-gateway 目标、已有 Compose、原 MQTT 实验入口、固定基础镜像摘要、用户和锁文件保持不变。新增 `test:sparkplug:client` 离线测试接入 ready 与共享配置断言，扩展现有 `test:mqtt:docker:config` 静态用例；不新增第三方依赖或公开 Sparkplug 启动命令。

30 秒为本批选择的候选进程协作取消预算，不保证强制终止或已回收全部资源；控制确认和本端 complete 不证明外部观察真实性、实际 Will 来源、无死亡观察窗口、ACL 或认证原因码。实际镜像构建及身份、UID/NTFS 读取、独占网络与资源台账、宿主硬截止和管道监督、原始 MQTT 包级证据、负向对照、风险处置及独立单次启动授权均待完成。未启动 Broker、未创建任何容器或网络、未重建或重扫 Broker 镜像；SP-B01～08 保持未关闭，startupAdmitted、protocolInteropVerified、brokerStarted、riskAccepted 等运行及安全标志仍不得置 true，禁止生产、再分发和真实设备写入。

## 2026-12-08 · A9-14b3 客户端镜像构建与固定身份取证候选

PR #298 经维护者明确授权 Squash 合入 main `4be7245d18169095032ca948d3da1fbbebe655b0`，最终验收提交 `166f30200a9214ac14678637140da419475c9e09` 与合并 Git Tree `72e8374fb04817ef0ea9eeb2780279d7475f23e3` 完全一致。维护者 Windows 增量 Sparkplug 客户端 9/9，Vite+ 819 个格式文件、631 个受检文件零警告、Lint 或类型错误；此前两处方法绑定警告已关闭。首次验收 Docker 静态配置 7/7、共享配置 11 个消费端、中文 666 文件、Markdown 113 份。合并不构成运行或风险授权。

新增固定 Windows 显式构建入口 `pnpm run sparkplug:client:build --confirm-build-sparkplug-clients`。复用本机 Docker Desktop Runner 和既有 `Dockerfile.mqtt-lab` 的两个固定目标；从当前 Git HEAD 生成独立归档与临时上下文，不复制未提交工作区或未跟踪文件，记录提交、归档 Dockerfile 与锁文件 SHA-256。固定 linux/amd64、default builder、两角色及来源标签、--load，不使用可变名称、不上传；本批选择每个构建 600 秒预算，构建网络使用 default 以满足既有固定工具链及冻结依赖安装，缺失的固定基础镜像或依赖可能联网获取。Git 与 tar 须在本机 PATH 可用。请独占本机 Docker；超时不证明后台构建已强制终止。

同次 iidfile、metadata-file 与本地 inspect 绑定，传统存储使用配置摘要，containerd 存储使用目标描述符并允许真实缺省配置摘要；校验平台、层摘要结构、UID/GID、目录、角色与提交标签、默认 CMD/入口、环境白名单、无卷/端口/健康检查。失败不输出成功报告，回收临时源码与元数据，已构建镜像保留，不删除镜像或全局缓存。候选输出 `SPARKPLUG_CLIENT_CANDIDATES_BUILT` 及两种身份、镜像与来源信息。默认命令静态检查不证明实际运行拒绝、独立平台 manifest/配置摘要、固定基础层、完整内容或供应链安全；不得把标签当作签名。未改现有 Dockerfile、Compose、依赖、协议或业务逻辑。

本批仅构建候选，不执行 Docker run/create/start 或 Compose up，不启动 Broker 或客户端，不建立实验运行网络、不创建口令、不重建或重扫 Broker。实际镜像与平台身份取证、UID/NTFS 凭据读取、独占网络、资源回收、宿主监督和真实包级观察仍待验证；SP-B01～08 不关闭，风险接受、完整许可、镜像安全、扩展兼容、运行隔离、互操作、启动准入及生产设备写入均保持拒绝。

## 2026-12-08 · A9-15 HTTP / REST 固定只读协议候选

维护者明确要求恢复工业协议扩展优先级。PR #299 已授权 Squash 合入 main `45bab004e5c9e0c50fe665f2e15b3c596d41c53a`；最终验收 `e25cc1c4e526d2be852af86ca7befd92f2887124` 与合并 Git Tree `58d38cd085bc4a2a2f2537c88fcb84ae4fc5793b` 完全一致。Windows 镜像构建专项 7/7、共享配置 11 个消费端、中文 668 文件、Vite+ 821 格式/633 受检零警告错误、113 份 Markdown 通过；固定 Edge 目标摘要 sha256:800dce8038ed07fc43b3a8c565c7edb23e9ef9187c004f2678d9cb96406010fa（12 层），Gateway sha256:e06a784e986472efe71d562fc772b2f1f1c15e8c23a762a35232889719a554a7（14 层），两者为 OCI index，配置摘要未取得，临时上下文回收。Sparkplug 深度取证暂缓，不视为 SP-B01～08、风险或运行准入通过，不重新构建或启动。

FR-003/004/007/009/010、NFR-001/002/003/005/006 的固定本机实验范围新增 `http-rest/local`；沿用共享 `ReadonlyGatewayDriver`、静态 Registry、Host/Runner 和 Core 采集契约。使用 Node 原生 HTTP，不增依赖。固定 `127.0.0.1:18485`、GET `/health` 和 `/v1/telemetry`，不接受地址、方法、路径、请求头、外部凭据或代理配置，不跟随重定向、不接受压缩。每次独立连接，整次操作 1500ms，响应头 8192 字节、正文 4096 字节上限，拒绝非 200、非 JSON、重复 Content-Type、非 UTF-8、截断、额外解析后字段、错误序号/质量/数值；等待请求和 Socket 关闭才交付。固定会话至多三次读，故障永久关闭，不自动重试；并发读拒绝，取消和 close 销毁在途请求。Tag `lab.http-rest.level` 映射 21/GOOD、22/UNCERTAIN、null/BAD；源时间缺失统一 null。版本化实验模板新增 `http-rest-local-v1`，累计 17 个模板、13 种非合成适配器（12 类接入协议或方式及 MQTT 上的 Sparkplug B）。固定响应序号只用于实验同会话，不证明通用 REST 防重放或来源认证。

仅新增固定非生产只读适配器；不支持任意 REST API、现场认证/TLS、动态 JSON 映射、网络发现、通用设备写入、生产可信上行或发布准入，不修改 Core Schema、双框架 UI、数据库或依赖锁文件。后续优先其他工业协议扩展，具体厂商协议、SDK 和阶段编号仍须按需评审，不将建议升级为已确认选型。A9-07 生产可信身份及 Sparkplug 未完成门禁独立保留。

## 2026-12-08 · A9-15 HTTP / REST 验收关闭与 A9-16 Mitsubishi MC / SLMP 候选

维护者 Windows 实际通过 HTTP / REST 12/12（含两个真实 HTTP 与两种离线协议共享 Host 场景）、Registry 15/15，累计 27/27、零失败取消或跳过；Core 构建、Gateway TypeScript、共享配置 11 个消费端、中文 671 文件、Vite+ 824 格式文件/636 受检文件零警告、Lint 和类型错误、113 份 Markdown 及 Git 差异检查通过。最终格式提交 `de5c384bdb05fcdadaa10b04484facc40108c719` 五个文件经差异审查未发现业务逻辑或断言变化，维护者授权 PR #300 Squash 合入 main `2835aaa17415461ce69cfb539666ba4f01bb8cd4`；Git Tree `7c993fbb60b3d84e2d2c18f08a91bc81256c72ac` 与验收提交完全一致。HTTP / REST 固定本机模拟专项关闭，不代表任意第三方 API 或生产准入。

A9-16 依 [三菱 SLMP Reference Manual](https://dl.mitsubishielectric.com/dl/fa/document/manual/plc/sh080956eng/sh080956engn.pdf) 第 4 章及 5.2 节，采用 4E 二进制帧、0401/0000 固定读字，使用递增事务序号关联同一 TCP 连接的请求和响应。选择固定自身站路由、D100 一个无符号字、原始值 0～1000 按 0.1 缩放至 0～100% 规范液位 `lab.mc.level`；成功输出 GOOD、sourceTimestamp=null，不虚构设备时间或设备质量。仅开放 `mc/local` 静态 profile，新增 `mc-local-v1` 冻结模板，累计 18 个模板、14 种非合成协议标识（包括 MQTT 上的 Sparkplug B，不将它重复计为新传输协议）。不新增第三方依赖或改变锁文件、Core、双端、正式 Server 与既有协议。

驱动使用 Node 原生 TCP，固定回环 IPv4 127.0.0.1:15016，单连接单在途操作，两次读取预算，监视定时器一秒、宿主单操作 1500ms 为本批候选参数。固定 25 字节请求、17 字节正常响应，逐段检查帧型、事务序号、保留区、路由、长度、结束码；拒绝旧序号、超长、截断、非零结束码、越界值和无请求数据，失败关闭等待 Socket close，不在原实例重连；同一连接内拒绝旧序号不等于跨连接防重放或消息认证。独立模拟器使用手写固定金样，仅允许一个连接、两次读取、normal/replay 固定模式，空闲 2000ms、显式确认 CLI 最长 30 秒，拒绝非固定请求及多余连接；关闭同时等待监听和本次已登记 Socket close，端口可重新绑定。模拟器不提供任意地址、写入、远程控制或生产 PLC 能力。

本批为有限 MC / SLMP 4E 固定本机只读实验候选，不代表 3E、ASCII、其他设备类型、批量多点或任何三菱实际 PLC 兼容性。生产设备、通用写入、正式认证和可信上行仍待独立安全授权；不使用真实现场设备，Sparkplug 深度取证暂缓，原未完成门禁保持拒绝。后续按维护者已确认的扩展方向优先评审 Omron FINS；不凭本批模拟器声称生产级协议支持。

## 2026-12-08 · A9-16 MC / SLMP 验收关闭与 A9-17 Omron FINS 候选

维护者 Windows 在 PR #301 实际通过 MC / SLMP 12/12（含两个共享 Host 联合场景）和 Registry 16/16，累计 28/28、零失败、取消或跳过；Core 构建、Gateway TypeScript、共享配置 11 个消费端、中文 674 文件、Vite+ 827 个格式文件及 639 个受检文件零警告、Lint 和类型错误、113 份 Markdown 及 Git 差异检查通过。最终格式提交 `847f7e8f66446e8005a2ff091c4b64aa107004e7` 三个文件经审查未发现业务或断言变化。维护者明确授权后 Squash 合入 main `681cafdf680c6aa91c2d966ce535ecabef781eaf`，合并 Git Tree `c309a86eeaf2a4bd6dba5c99bd17eb79aada773b` 与最终验收提交完全一致，已二次核对。MC 固定本机实验关闭，不代表生产设备接入。

A9-17 参考欧姆龙 [W342 通信命令参考手册](https://assets.omron.eu/downloads/manual/en/v6/w342_cs_cj_cp_nsj_communications_commands_reference_manual_en.pdf) 5-1-1 命令表及 [W421 以太网单元手册](https://www.omron-ap.com/data_pdf/mnu/w421-e1-04_cs1w_cj1w-etn21.pdf?id=1992) 7-3 节公开的 FINS/UDP 命令示例摘录（完整 PDF 页面未能打开）。仅实现 FINS/UDP 固定本机 IPv4 127.0.0.1:19617，显式回环临时源端口、连接型 UDP 套接字限制对端；固定逻辑节点 2 到 1、0101 MEMORY AREA READ、0x82 DM100 一个字，18 字节请求、16 字节正常响应；核对方向、路由、SID、命令、结束码及长度。仅成功的原始无符号字 0～1000 按 0.1 缩放，映射 lab.fins.level、GOOD、sourceTimestamp=null，不虚构设备源时间。两次读取、单在途、1500ms 整操作预算、固定 SID 1/2 为实验选型，任何报文或传输故障关闭并等待 Socket close，不在原实例重连，不开放动态地址、命令或凭据。UDP connect 仅表示本地传输就绪，不证明对端连接、认证或可达；同一会话 SID 校验不证明跨会话防重放、来源真实性或设备质量。

独立模拟器使用手写金样，normal/replay 两种模式，仅接受两次固定请求、锁定首个合法回环对端端口，拒绝写入、地址变化、多余报文及其他对端；四次拒绝后关闭，确认 CLI 最长运行 30 秒。新增 `fins/local` 静态 profile、`fins-local-v1` 冻结模板，累计 19 个版本化模板、15 种非合成适配器标识（包括 MQTT 上的 Sparkplug B 数据规范）。复用共享 Host/Runner 和 Core 契约；新增真实 UDP 专项及两项 FINS、Modbus RTU 离线、Sparkplug 离线联合采集用例，正常 6 批、重放时 5 批并独立终态。未新增依赖，未改锁文件、Core、数据库、双端 UI 或其他协议。

固定实验不代表 FINS/TCP、其他内存区域、实际欧姆龙设备或生产互操作；真实设备配置、现场认证、可信上行、正式发布及通用写入仍待独立评审授权。保留 Sparkplug 未完成门禁，不启动 Broker、不连接现场、不扩大生产权限。下一批按维护者已确认的协议扩展方向优先评审 Beckhoff ADS，具体参数与 SDK 尚未确定。

## 2026-12-08 · A9-17 FINS 验收关闭与 A9-18 Beckhoff ADS 候选

维护者 Windows 在 PR #302 实际通过 FINS 12/12（含两个共享 Host 联合场景）和 Registry 17/17，累计 29/29、零失败、取消或跳过；Core 构建、Gateway TypeScript、共享配置 11 个消费端、中文 677 文件、Vite+ 830 个格式文件及 642 个受检文件零警告、Lint 和类型错误、113 份 Markdown 及 Git 差异检查通过。最终格式提交 `cd2bc0e3abbfc90cd72c6ede6355725a86f7d39d` 仅一个测试文件，经审查未发现业务或断言变化。维护者明确授权后 Squash 合入 main `fb63371a14dbc38b9e67c545e6a73e8af6dd72e5`，合并 Git Tree `eba6c16925275d36b5a09c6fe7d6196b4f0c4307` 与验收提交完全一致，已二次核对。FINS 固定本机实验关闭，不代表生产设备接入。

A9-18 依据倍福公开 [AMS/TCP Packet](https://infosys.beckhoff.com/content/1033/tcadscommon/12440280843.html)、[AMS/TCP Header](https://infosys.beckhoff.com/content/1033/tcadscommon/12440282379.html)、[AMS Header](https://infosys.beckhoff.com/content/1033/tc3_ads_intro/115847307.html)、[ADS Read](https://infosys.beckhoff.com/content/1033/tc3_ads_intro/115876875.html) 及 [ADS services](https://infosys.beckhoff.com/content/1033/bc9xx0/3740801419.html) 实现固定 AMS/TCP 读字。仅开放本机 IPv4 127.0.0.1:14898（实验端口，不是标准 ADS 端口），目标逻辑 AMSNetId 127.0.0.1.1.1、AMS Port 800，来源逻辑 AMSNetId 127.0.0.1.1.2、AMS Port 30000。仅 ADS Read 0x0002，Index Group 0x4020、Index Offset 100、长度 2，按小端无符号字解析原始值 0～1000，缩放至 0～100% 映射 lab.ads.level，GOOD、sourceTimestamp=null。固定实验逻辑标识与存储地址不代表所有 TwinCAT 或倍福设备支持，不配置实际 AMS 路由。

请求 50 字节、成功响应 48 字节；校验六字节 TCP 头（保留区与长度）、三十二字节 AMS 头（源/目标逻辑标识、端口、命令、方向标记、数据长度、AMS 错误及 Invoke ID）和八字节 ADS Result/Length，拒绝旧 Invoke ID、超长、截断、错误码及越界值。沿用现有只读 TCP 驱动的有界生命周期模式，单连接单在途、两次读取预算、Invoke ID 1/2、整操作 1500ms，失败关闭并等待 Socket close，不在原实例重连；拒绝同连接旧响应不等同于跨会话防重放或认证。独立模拟器固定 normal/replay 两种模式，一个连接、两次读字，拒绝其他报文、额外连接及写入（含 ADS Write 和 ADS ReadWrite）；空闲 2000ms，显式确认 CLI 最长 30 秒，等待监听及已登记 Socket close。以上固定参数均为本批实验选型。

新增 `ads/local` 静态 profile 与 `ads-local-v1` 冻结设备模板，累计 20 个模板、16 种非合成适配器标识（含 MQTT 上的 Sparkplug B 数据规范）。复用共享 Host/Runner、Core 采集契约，新增 ADS 与 Modbus RTU 离线、Sparkplug 离线的正常及重放故障隔离两项联合场景，预期 6/5 批独立终态。未新增依赖、不改锁文件、Core、数据库、双端 UI 或其他协议。

本批仅固定本机 ADS Read 实验候选，不实现真实 TwinCAT Router 路由注册、Secure ADS、符号解析、通知订阅、任意地址、多点批量、现场认证、通用设备写入或生产准入；不连接真实 PLC、不启动 Broker，保留 Sparkplug 未完成门禁和生产可信上行固定拒绝。后续按维护者已确认方向优先评审 FANUC FOCAS 的官方 SDK、分发许可与平台可行性，不假设开放接口、SDK 或生产级支持。
