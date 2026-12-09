# ADui SCADA · 系统架构（目标设计）

> 2026-12-09：维护者已批准 [研发路线 RC-20261209-02](ROADMAP.md#rc-20261209-02--面向产品交付的研发路线)，当前任务顺序及版本范围以 ROADMAP 第 3.3 节为准。下文历次实施记录保留历史事实和当时的下一步建议，不作为恢复已暂缓实验的依据。

> 2026-11-27 原生收敛： 正式 NestJS 根模块原生 Provider 已验收。后续只保留 Prisma 8 原生存储路径，不使用旧客户端或旧迁移执行器。保持发布和回滚安全门禁，真实工业写入仍未开放。当前清理分支尚待完整验证。

> 2026-11-27 最新决策：维护者已删除旧开发数据库环境，停止历史迁移接管及专用实例实验。后续以 [ADR-0073](adr/0073-prisma8-fresh-install.md) 为准；下文旧实验记录仅供追溯，不是当前验收前置条件。

> **大部分为目标设计。** V0.1 已有共享 Core/Runtime、Vue/React Web、NestJS 服务和 Tauri 2 桌面壳；V0.4 A8 已建立 `apps/gateway` 本机合成进程、隔离接收/监督、回环 SSE 与 React/Vue 实验入口。A9-02 的 NodeOPCUA Server/Client 2.189.0 本机真实协议专项 1/1 已通过；A9-03 固定只读 OPC UA Driver 与 Docker internal 实验已由维护者 Windows 实际验收：Docker Runner 16/16、协议专项 1/1、Gateway 类型检查通过，Vite+ 637 个文件格式正确/463 个受检文件零警告错误、中文 492 文件、Markdown 105 份。Docker Engine 29.10.1 / Compose 5.8.1 实际构建双镜像并完成 18 次 OPC UA 只读读取、72 个 Tag 样本、GOOD/UNCERTAIN/BAD 质量覆盖、源时间递增、正常退出及实验容器/网络回收；镜像保留、无持久化卷。A9-03 本机非生产模拟专项按证据关闭。生产机器身份、mTLS 上行、真实设备授权映射和现场准入均未实现；[ADR-0076](adr/0076-docker-protocol-simulator-lab.md) 与 [ADR-0077](adr/0077-multiprotocol-gateway-adapter-architecture.md) 仍为 Proposed。实际目录见 [CODEBASE_MAP](CODEBASE_MAP.md)，实现边界见 [V0.1 实施记录](V0.1_IMPLEMENTATION.md)，范围见 [REQUIREMENTS](REQUIREMENTS.md)。

## 1. 架构原则

一份业务事实、一套版本化工程协议、两套 Vue/React 正式 UI；框架无关 Core；编辑与运行分离；独立工业网关；优先安全、可恢复和部署可维护性，不为微服务而拆分微服务。

## 2. 逻辑架构（目标）

```mermaid
flowchart TB
  subgraph Web["Web / 桌面目标"]
    V["Vue Studio + Runtime"]
    R["React Studio + Runtime"]
    T["Tauri 2（选择 Web 构建入口）"]
  end
  subgraph Shared["框架无关的 TypeScript Core"]
    D["Document / Editor Commands"]
    SVG["SVG Renderer / Symbols"]
    TAG["Tag / Runtime Contracts"]
  end
  API["NestJS API / WebSocket"]
  DB["PostgreSQL + TimescaleDB"]
  CACHE["Redis"]
  GW["Gateway：独立进程"]
  DEV["PLC / DCS / 仪表 / 模拟器"]
  V --> D
  R --> D
  D --> SVG
  D --> TAG
  T --> V
  T --> R
  V --> API
  R --> API
  API --> DB
  API --> CACHE
  GW -->|候选 mTLS 主动上行| API
  GW --> DEV
```

Tauri 并非同时运行两种前端；将按构建目标分别选择。Server 处理认证、工程、发布、报警、历史、审计，Gateway 独立管理工业通信。**以上图示不表示相关模块已建成。**

## 3. 选型与状态

| 领域     | 目标方案                                | 现状                                                                                                                             |
| -------- | --------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| 工程     | Vite+ 1.5、pnpm workspace               | 已配置；原锁文件待目标环境复验                                                                                                   |
| Web      | Vue 3、React 19、TypeScript             | 已创建两个最小 Web Runtime                                                                                                       |
| UI       | TDesign React/Vue Next + @adui/theme    | 双框架已使用，主题包待 Windows 验收                                                                                              |
| 2D       | SVG + 自研独立编辑/渲染核心             | V0.1 只读；V0.2 首批本地 Studio 编辑命令                                                                                         |
| 共享数据 | Document / TagValue / 质量状态          | V0.1 已实现本地模拟核心，未持久化                                                                                                |
| 3D       | Three.js 自研 Core + Vue/React adapters | 后续，非 V1 前置                                                                                                                 |
| 桌面     | Tauri 2                                 | 已创建 Windows 优先桌面壳；未验证打包                                                                                            |
| 业务 API | NestJS                                  | 已创建本地 /health；业务 API 尚未实现                                                                                            |
| 业务数据 | PostgreSQL + Prisma                     | 候选                                                                                                                             |
| 历史库   | TimescaleDB                             | 候选；时序迁移独立管理                                                                                                           |
| 实时     | WebSocket + Redis                       | 候选；V0.1 仅 demo 使用 localhost SSE                                                                                            |
| 网关     | 独立 `apps/gateway` + 平台隔离接收      | A8 本机合成链路；A9-03 固定 OPC UA 只读 Driver、Docker internal 18 次采样与资源回收已通过；A9-04 通用运行器、生产身份/上行未实现 |
| 协议     | OPC UA / Modbus TCP / MQTT              | OPC UA Server/Client 2.189.0 本机与 Docker internal 只读专项已通过；Modbus TCP/MQTT 后续独立 PoC                                 |

## 4. 模块与依赖约束

长期目标：`core/document` 管 Schema/迁移；`editor-core` 管命令、撤销重做、几何；`renderer-svg` 管工业矢量图元；`tag-engine` 管类型、质量、快照和增量；`adapter-vue`、`adapter-react` 管框架生命周期及界面。运行时不得反向依赖编辑器；所有核心包不得依赖 Vue/React；前端不能直接连接 PLC。

V0.1 实际使用 `packages/core` 聚合 Document、TagStore、Simulator、SVG 的纯 TypeScript 实现，暂不为尚未稳定的接口建立多个空包。`examples/water-treatment` 是只监听 127.0.0.1 的模拟链路，用于检验工程 Schema、质量和只读可视化，不能直接视为生产 Runtime/API。V0.4 A8 在 `apps/gateway` 实现了合成驱动与有界调度，并通过隔离服务端接收器和双框架实验页面验证本机模拟链路；该能力不包含真实协议驱动、机器认证或生产传输。A9 已选择 OPC UA 首个协议；协议驱动应按 [ADR-0077](adr/0077-multiprotocol-gateway-adapter-architecture.md) 保持独立适配层，Core/Runtime 不依赖协议 SDK。

3D 使用独立的 Three.js 引擎抽象，未来经共享设备 ID、Tag ID 与场景协议接入，不要求与 SVG 共享底层 Renderer。

V0.1 的 Tauri 通过默认配置嵌入 React 构建，可通过附加配置选择 Vue。Rust 主程序仅初始化空权限桌面壳，不含工业命令。NestJS Server 与模拟 SSE 服务是两个独立本地进程，当前二者没有业务对接；打包后的桌面应用不内置模拟 SSE。

## 5. 数据与发布流程（目标）

```mermaid
sequenceDiagram
  participant Editor
  participant API
  participant Runtime
  participant Gateway
  participant PLC
  Editor->>API: 保存草稿
  Editor->>API: 校验并发布
  API->>API: 不可变快照 + 原子指针
  Runtime->>API: 加载已发布版本/订阅 Tag
  API-->>Runtime: 初始快照
  Gateway->>PLC: 受控只读采集
  PLC-->>Gateway: 值/时间/质量
  Gateway-->>API: 标准化增量
  API-->>Runtime: WebSocket 增量
```

Tag 值保留源时间、接收时间、质量；网络异常触发 STALE/BAD 状态。多个浏览器订阅不能造成重复 PLC 连接。草稿修改不影响发布中画面。这些生产性质尚未通过实际验收。

## 6. 部署、安全与恢复

客户端 HTTPS/WSS → 平台服务；Gateway 从受控设备网络读取批准设备，并主动向固定平台入口上行；数据库、Redis 不对外开放。生产机器身份、mTLS、证书生命周期和授权映射为候选设计，详见 [ADR-0075](adr/0075-gateway-machine-identity-and-trusted-uplink.md)，尚未实现或批准。OPC UA 证书/访问策略、Modbus 受控网段、MQTT TLS/ACL 按现场设备能力单独验证。默认不开放通用写入；重要变更有审计。网关掉线、数据库暂不可用和 WebSocket 重连时，应提供质量与可恢复状态。V1 不声称 HA 或零数据丢失。

V0.1 不建立工业网络连接；模拟服务不可暴露到公网。演示的 SSE 不包含身份/权限模型，不得直接移用于正式运行环境。

## 7. 工具链与共享配置

根 `.editorconfig` 统一格式；`@adui/tsconfig` 提供 React、Vue、NestJS、Node、Core 和浏览器运行时的 TS 基础配置。根 `vite.config.ts` 从 `@adui/tooling` 引入 Format / Lint / Git staged 配置，利用 lint.overrides 应用框架路径规则，避免子应用独立工具配置造成漂移。TSConfig 应用的 include、rootDir、outDir 和 tsBuildInfoFile 保留在各自应用目录，所有第三方版本仍由 pnpm Catalog 控制。

## 8. 风险与 ADR

风险：双框架 UI 维护成本、图元高频渲染、协议兼容、数据量与存储成本、证书、Tauri WebView 差异。性能指标见 [NFR](REQUIREMENTS.md)，待压测后固化。

- [ADR-0001：双框架共享 Core](adr/0001-dual-framework-core.md) — Accepted
- [ADR-0002：网关隔离和只读优先](adr/0002-industrial-io-security.md) — Proposed
- [ADR-0003：pnpm Catalog / TypeScript / Vitest](adr/0003-toolchain-catalog-vitest.md) — Accepted
- [ADR-0004：Web Studio 与 Runtime 合并](adr/0004-unified-web-apps.md) — Accepted
- [ADR-0005：跨框架共享开发配置](adr/0005-shared-toolchain-config.md) — Accepted
- [ADR-0074：独立只读网关与 Tag 会话契约](adr/0074-gateway-readonly-acquisition-contract.md) — Proposed
- [ADR-0075：生产网关机器身份与可信上行](adr/0075-gateway-machine-identity-and-trusted-uplink.md) — Proposed
- [ADR-0076：Docker 隔离工业协议模拟实验环境](adr/0076-docker-protocol-simulator-lab.md) — Proposed
- [ADR-0077：框架无关的多协议只读网关适配架构](adr/0077-multiprotocol-gateway-adapter-architecture.md) — Proposed
- [ADR-0078：Modbus TCP 只读适配器 PoC](adr/0078-modbus-tcp-readonly-adapter-poc.md) — Proposed
- [ADR-0079：MQTT 只读订阅适配器 PoC](adr/0079-mqtt-readonly-adapter-poc.md) — Proposed
- [ADR-0080：可信采集 PostgreSQL 权威事务与持久化 fencing](adr/0080-gateway-trust-postgresql-transaction.md) — Proposed

重大架构变更应新增 ADR，保留历史决策。

## V0.1 桌面安装版诊断模拟（ADR-0006）

Tauri 2 安装包只嵌入 Web 静态资源，不自动提供 Vite 开发代理或模拟 SSE HTTP 服务。为确保 V0.1 安装后演示可用，Tauri 的 Web 构建指定 `--mode desktop`，从共享 Core 加载水处理 Demo Document 和模拟器，`OfflineDemoRuntime` 在 JS 内存中生成模拟读数并演练 `STALE`，不打开网络连接或 Tauri 特权接口。Web 开发模式继续使用本地 SSE Harness，不能自动切换到离线模式掩盖服务器故障。

数据源状态必须明确标注 `SIMULATION`，用户不能将模拟 `GOOD` 值误认为现场采集质量。正式桌面应用后续应通过具备鉴权与审计的 NestJS/网关服务访问设备，离线历史数据需要另行设计；以上实现仅用于 V0.1 演示验收。[ADR-0006](adr/0006-desktop-offline-simulation.md)。

## V0.1 Docker 本地模拟栈（ADR-0007）

新增 [Docker Compose 演示](../deploy/docker/README.md)，供未来 Docker 化部署演进：React/Vue 两套 Vite+ Web 构建以 Nginx 静态服务分别监听宿主机 `127.0.0.1:8080` 与 `127.0.0.1:8081`；NestJS 健康检查和模拟 Node SSE 仅对容器内部网络开放。Nginx 同源转发 `/demo/project`、`/demo/events`、`/api/health`，不将 HTML fallback 误用为接口响应。

当前是没有鉴权、数据库、生产 API、工业 Gateway 的**演示部署**。不得将此 Compose 暴露到公网/工业现场。生产架构计划独立实现 HTTPS/WSS、网关网络隔离、身份授权、存储与备份。Tauri 桌面发行版继续走 Windows MSI，不进入 Docker Web 部署。见 [ADR-0007](adr/0007-docker-demo-deployment.md)。

## 环境变量与检出换行符（ADR-0010）

ADR-0008 的分散模板方案已被 [ADR-0010](adr/0010-root-env-lf.md) 取代。Vue/React Vite+ 配置通过同一个仓库根 `envDir` 加载 `SCADA_*`；Node 进程读取根 `.env`；Docker Compose 从工作目录根 `.env` 注入 Web 宿主机端口和容器内部服务端口，Nginx 在启动时把内部端口写入代理模板。容器仍只发布 loopback Web 端口，服务端/模拟器不对宿主机公开。

根 `.gitattributes` 将文本检出规范为 LF，与 `.editorconfig` / Oxfmt 一致，减少 Windows 上 Git CRLF ↔ Oxfmt LF 的反复变更。设备、真实网关、生产凭据和控制写入未引入。

## V0.2 Studio 第一阶段：编辑与运行隔离（ADR-0009）

`packages/core/src/editor.ts` 以单独 `@adui/scada-core/editor` 子路径导出框架无关 Editor API。Vue/React 各自拥有 `src/studio/StudioPage`，App 入口按需加载 Studio 与 Runtime；Runtime 代码不 import Editor 入口。工程继续使用原有 `ScadaDocument`、`renderSvgPage` 与 Tag ID，不更改 Schema 版本，也不新增 Workspace 包或依赖。

编辑命令本地不可变、校验、最多 100 步撤销历史；JSON 导入/导出只是本地草稿。服务端工程 CRUD、发布版本与真实工业运行仍未实现，不能把 Studio 的导出等同于安全发布。见 [ADR-0009](adr/0009-studio-editor-foundation.md)。

## V0.2 Studio 第二批：共享编辑命令语义（ADR-0011）

仍沿用独立 `@adui/scada-core/editor` 子入口，增加多选、节点增删、批量平移、对齐、图层排序与可逆命令；React/Vue 分别承担指针交互和 UI，视图缩放不会污染共享 Schema。所有新增图元的 `bindings` 均为空，不能借编辑器操作接入真实 PLC/DCS；Runtime 不依赖 Editor。

设计细则与取舍见 [ADR-0011](adr/0011-editor-canvas-operations.md)。

## V0.2 画布网格与吸附几何（ADR-0012）

共享 Core 的 `snap.ts` 负责可重复的网格/图元参考线吸附计算；React/Vue 分别呈现纯视图网格与辅助线，并使用相同位移结果调用共享的编辑命令。此能力不引入框架依赖、第三方包或新 Schema 字段；Runtime、模拟数据与工业安全边界不变。详见 [ADR-0012](adr/0012-grid-snap-guides.md)。

## V0.2 图元属性编辑命令（ADR-0013）

图元几何属性 `x/y/width/height/rotation` 的校验、原子提交与撤销由框架无关 `@adui/scada-core/editor` 统一负责；React 和 Vue 仅采集本地数值表单输入并显示结果。继续使用 `ScadaDocument 0.1.0` 与现有渲染器，不新增依赖、页面状态或设备写入接口。具体约束见 [ADR-0013](adr/0013-node-transform-properties.md)。

## V0.2 SVG 缩放与旋转控制手柄（ADR-0014）

Vue/React 的 SVG 编辑层负责显示控制点、捕获 Pointer 和提供预览；`@adui/scada-core/editor` 内独立的 `transform-gesture.ts` 负责旋转坐标换算、对角锚点固定及角度吸附。所有预览/最终提交由现有 `withNodeTransform` / `DocumentEditor.updateSelectedTransform` 校验与入历史，Runtime 不引入手柄逻辑。工程 JSON 契约和工业安全边界不变。[ADR-0014](adr/0014-svg-transform-handles.md)。

## V0.2 八方向缩放与旋转锚点（ADR-0015）

`@adui/scada-core/editor` 的 `transform-gesture.ts` 统一计算八方向局部手柄位置、中文名称、单轴或双轴尺寸变换与旋转锚点；Vue/React 仅承载 SVG 交互视图，继续调用原 `withNodeTransform` 和编辑器撤销命令。相对前一批只扩展共享纯函数与两套手柄展示，不增加第三方依赖或 Schema 字段。详细取舍参见 [ADR-0015](adr/0015-eight-direction-resize.md)。

## V0.2 Shift 等比例缩放（ADR-0016）

沿用框架无关 `@adui/scada-core/editor` 下的 `transform-gesture.ts` 计算。通过向 `resolveResizeTransform` 增加默认关闭的锁比例参数实现等比例变形，Vue/React 仅转交 Pointer 事件中的 `shiftKey` 并展示 SVG 手柄提示。保持 `withNodeTransform` 校验、原子历史、共享 JSON Schema、Tag 绑定和 Runtime 边界不变。详见 [ADR-0016](adr/0016-aspect-ratio-resize.md)。

## V0.2 平面图元组合（ADR-0017）

为减少对已有 SVG Core 与 Runtime 的影响，在共享 `ScadaNode` 加入**可选逻辑组合 ID**，仍保留节点的平面结构及绘制顺序。`packages/core/src/grouping.ts` 只为 Editor 的移动、选中和吸附计算提供共享组员扩展；Vue/React 只负责选择、组合/解组按钮与中文状态展示。组合元数据的输入验证集中在现有 `parseScadaDocument`，原编辑历史保持最多 100 次。此版本不引入新 npm 依赖、不增加工业控制接口，跨版本数据语义与风险见 [ADR-0017](adr/0017-node-grouping.md)。

## V0.2 Schema 版本校验与迁移边界（ADR-0018）

`@adui/scada-core` 的文档层区分 **当前版本校验** `parseScadaDocument` 与 **历史导入** `migrateScadaDocument`。共享 Editor、SVG 和 Runtime 只解析 `0.2.0`；仅 Studio 本地导入通过 `DocumentEditor.loadDocument` 调用历史迁移。对未知版本与不支持的结构字段明确拒绝，避免旧客户端重新保存时静默丢失 `groupId`；Vue/React 使用统一迁移结果和提示。保持共享 Core 无框架依赖、Runtime 不依赖 Editor、工业设备只读边界。详见 [ADR-0018](adr/0018-schema-version-migration.md)。

## V0.2 本地草稿持久化与恢复（ADR-0019）

共享 `packages/core/src/local-draft.ts` 只依赖已验证的 `ScadaDocument 0.2.0` 和注入式 `LocalDraftStorage` 接口，不直接依赖 DOM 或前端框架。Vue/React Studio 分别适配 `window.localStorage`，提供同样的手动保存、恢复和清除入口。记录按 `projectId` 与浏览器 Origin 隔离；恢复操作先验证记录，再调用 `DocumentEditor.loadDocument` 完成原子替换。只读 Runtime、NestJS 和工业网关均不依赖本地草稿。浏览器本地草稿不是加密存储或正式工程备份，见 [ADR-0019](adr/0019-local-draft-persistence.md)。

## V0.2 本地草稿按需自动保存（ADR-0020）

继续使用 `@adui/scada-core` 的共享 `LocalDraftStorage`/Schema 校验，在 `local-draft.ts` 封装框架无关的 `LocalDraftAutoSaveSession`：工程内容脏状态判定、原始存储记录比对与拒绝冲突覆盖。Vue/React 各自用生命周期实现相同的 1000 ms 延迟写入、显式开启/暂停与浏览器 `storage` 事件停写。恢复仍显式确认，`Runtime`、NestJS、工业网关及设备写入完全不参与。浏览器无法提供原子多标签页事务，属于尽力冲突检测而非严格排他锁。详见 [ADR-0020](adr/0020-safe-local-autosave.md)。

## V0.2 浏览器工程 IndexedDB 事务仓储（ADR-0021）

在 Core 的框架无关编辑器与真实浏览器之间加入 `@adui/scada-draft-storage`，由 `DexieDraftRepository` 独占浏览器数据库适配与迁移，底层采用 IndexedDB、Dexie.js 和单事务修订号比较。Core 新增仅含 TypeScript 的 `DraftRepository` / `DraftAutoSaveSession` 异步接口，Vue 和 React 都消费该契约，跨框架不复制数据库规则。旧 `localStorage` 仅作一次性历史数据迁移来源。通过 `BroadcastChannel` 加速同 Origin 标签页状态通知，版本一致性由数据库事务负责。工业只读 Runtime、NestJS、Gateway 和工程发布边界不变。参考 [ADR-0021](adr/0021-indexeddb-dexie-storage.md)。

## V0.2 多页面 Studio 编辑作用域（ADR-0022）

共享 Core 负责当前页面会话状态、页面编辑命令与历史上下文。框架适配层只实现页面导航与指针生命周期，不复制文档规则；拖动吸附与 SVG 预览通过可选 `pageId` 明确作用于当前页，旧单页面调用默认第一页兼容。工程 JSON/IndexedDB 仍保存整份 `ScadaDocument 0.2.0`，不包含 `activePageId`；页面切换不产生保存写入。新增页面、重命名和删除按现有自动保存流程提交，删除最后一页被拒绝。详见 [ADR-0022](adr/0022-multi-page-editor-scope.md)。

## V0.2 页面复制与工程 ID 命名空间（ADR-0023）

页面复制和跨页选中图元复制由框架无关 `DocumentEditor` 统一执行：页面、图元、组合共享全工程唯一 ID 空间，新副本重映射 ID 并保留 Tag 绑定及组内关系。页面排序直接修改 `ScadaDocument.pages` 顺序，因此现有 Runtime 的默认第一页展示也会改变；不另设启动页，也不变更 Schema `0.2.0`。在目标画布较小时，跨页复制整体平移以保留相对布局，无法容纳则原子拒绝。Vue/React 仅提供导航与操作入口，Dexie IndexedDB 继续使用既有整工程版本事务，不涉及真实设备写入。详见 [ADR-0023](adr/0023-page-copy-and-reordering.md)。

## V0.2 会话图元剪贴板（ADR-0024）

剪贴板状态仅由共享 `DocumentEditor` 管理，包含从受校验工程复制的节点与成功粘贴计数。Vue/React 只适配工作区按钮和快捷键，不读写系统剪贴板、没有新的外部依赖。粘贴复用现有全工程唯一 ID、组映射和 Parser 原子校验，允许不同页面复用但禁止导入新工程后残留旧剪贴板。只有剪切和粘贴改变文档并进入撤销历史及既有 Dexie 草稿机制；纯复制、页面切换、剪贴板快照不进入工程 Schema `0.2.0`。工业只读数据通路保持原状。详见 [ADR-0024](adr/0024-session-node-clipboard.md)。

## V0.2 图元锁定与可见性（ADR-0025）

图元锁定与隐藏语义统一在框架无关 SCADA Core 及 SVG Runtime。为避免在 `ScadaDocument 0.2.0` 增加会被旧版严格白名单拒绝的新顶层字段，使用 `props.__scadaStudio` 中经校验的 `locked`、`visible` 可选布尔值；Vue/React 只负责批量命令 UI、图层状态标记及画布手势适配。编辑命令与提交边界共同阻止锁定图元的误修改，Runtime 只渲染可见节点，不改变 Tag 数据质量或工业只读链路。**旧 Runtime 不解释隐藏状态**，后续发布链必须校验运行端能力，不可将此批视为正式版本协商。详见 [ADR-0025](adr/0025-node-lock-visibility.md)。

## V0.2 精确图层排序与组合连续性（ADR-0026）

继续保持 `ScadaDocument 0.2.0` 中每页 `nodes[]` 为唯一 SVG 图层顺序来源，后项覆盖前项；不维护独立 `zIndex`。共享 `DocumentEditor.moveLayer` 按目标图元/组合边界插入原始节点，源组移动时完整连续搬运，中央 Core 检查锁定图元原始索引不受其他图元移动影响。React/Vue 仅负责逆序列表、HTML5 拖放位置和可访问的精确选择操作；未采用第三方拖拽库，也不解析外部拖拽数据。变更沿用 JSON、撤销历史和 Dexie 草稿，Runtime 只读语义不变。详见 [ADR-0026](adr/0026-precise-layer-order.md)。

## V0.2 组合图层树投影（ADR-0027）

为保持共享 `ScadaDocument 0.2.0` 的扁平图层与 `groupId` 契约，树形图层面板采用框架无关 `buildLayerTree` 纯函数进行**只读投影**，不引入新的组实体、嵌套组关系或 Runtime 依赖。投影按 `nodes[]` 的真实绘制层序生成组标题与成员、统一搜索过滤及锁定/隐藏统计，并明确标记历史非连续组合。Vue/React 分别维护折叠/搜索/定位会话状态，点击组和成员仍调用 `DocumentEditor.select`，拖拽仍调用 `moveLayer`，保持权限边界及撤销历史一致。JSON 与 Dexie IndexedDB 草稿不持久化这类 UI 视图状态；只读 Runtime 与生产设备写入安全约束不变。参见 [ADR-0027](adr/0027-layer-group-tree-projection.md)。

## V0.2 双框架 TDesign UI 技术选型（ADR-0028）

根据维护者 2026-11-11 的明确决策，React 与 Vue 3 Web Studio 均采用腾讯 TDesign：React 为 `tdesign-react` / `tdesign-icons-react`，Vue 为 `tdesign-vue-next` / `tdesign-icons-vue-next`。根 pnpm Catalog 统一固定依赖版本，Studio 按需导入组件与官方样式。框架相关 UI 状态不进入 Core 或 Runtime：共享 `GEOMETRY_PROPERTY_FIELDS`、`DocumentEditor`、ScadaDocument `0.2.0` 和 Dexie IndexedDB 草稿协议均保持框架无关。迁移从 Studio 属性面板和图层搜索开始，旧原生表单按批次替换，不引入 Ant Design，也不把 TDesign 视为工业设备数据或权限的来源。详见 [ADR-0028](adr/0028-tdesign-dual-framework-ui.md)。

## V0.3 第二批：共享工程快照基础（ADR-0035）

`@adui/scada-core` 新增框架无关 `project-snapshot.ts`，仅依赖现有 `ScadaDocument 0.2.0` Parser 与运行环境原生 WebCrypto。它提供结构校验结果、SHA-256 完整性摘要、带元数据的深冻结工程快照和严格回读；不依赖 Vue、React、NestJS、Dexie 或浏览器 DOM API。应用、存储、版本指针、身份权限与工业协议均不得进入 Core；后续发布服务必须独立解决并发、审计、存储事务和运行时版本切换。本批仍为离线能力，详见 [ADR-0035](adr/0035-project-validation-snapshot.md)。

## V0.3 第三批：浏览器本地历史仓储（ADR-0036）

共享 Core 仅声明 `ProjectVersionRepository` 和历史摘要，WebCrypto SHA-256 快照继续复用现有 `project-snapshot.ts`。独立 `@adui/scada-draft-storage` 的 Dexie 适配提供浏览器同 Origin 内追加历史版本、事务 CAS 修订号及倒序分页。历史库 `adui-scada-studio-versions` 与已存在的草稿库 `adui-scada-studio` 分开，不改变任何已有数据库迁移。未来 PostgreSQL/NestJS 版本仓储应单独实现权限及审计；浏览器 head 不属于正式已发布版本指针，不能连接工业生产 Runtime。详见 [ADR-0036](adr/0036-local-version-history.md)。

## V0.3 第四批：双框架版本历史管理 UI（ADR-0037）

Vue/React Studio 通过共同的 `@adui/scada-core` 比较契约、`@adui/scada-draft-storage` 独立历史仓储访问各自浏览器 Origin 的本地版本，样式统一在 `@adui/tailwind/studio.css`。用户确认后调用现有编辑器载入入口，不接入 Runtime 发布指针、服务端 API、工业网关或设备写入。浏览器历史不保证跨 Origin/跨设备共享，正式工程仓储仍需服务端权限及事务设计。

## V0.3 第五批：本地历史恢复可靠性（ADR-0038）

继续复用 `DraftAutoSaveSession` 的队列化异步写入与 `stop()` 停写承诺，双框架只通过现有操作门闩防止 JSON 导入和历史恢复并发修改。安全回归在隔离 Chrome/Edge profile 内使用实际 IndexedDB，覆盖撤销确认、历史持久化、Origin 隔离和模拟 IndexedDB 拒绝打开。未修改共享 Schema、Runtime、数据库结构或工业服务；这仍是浏览器本地一致性保障，不是服务端发布事务或工业安全认证。

## V0.3 第八批：受控服务端持久化边界（ADR-0040）

共享 Core 新增无框架依赖的 `parseServerProjectSaveRequest` 作为**纯请求结构校验**，供未来 NestJS 服务复用；该函数不负责认证、授权、CAS、审计或写入。未来服务端调用顺序必须是：认证（可信主体）→ 工程级授权 → 请求体与 Schema 校验 → 数据库事务内修订号 CAS → 生成不可变快照与持久化 → 审计。未确定服务端信任模型、数据库和访问策略前，**NestJS 不注册工程保存、发布或回滚路由**；不改变只读工业边界。

## V0.3 第九批：服务端工程权限与事务仓储候选设计（ADR-0041）

候选 PostgreSQL 存储按 `(tenant_id, project_id)` 复合主键隔离工程，服务端维护工程 head 修订号、只追加版本快照、逐权限授权记录与提交成功的审计事件。写入事务必须对工程行加锁、以客户端 `expectedRevision` 对比真实 head，写入版本、更新 head 和审计记录在**同一事务**提交或全部回滚；撤销工程授权的流程也必须锁同一工程行，避免授权撤销与保存交叉执行。

`apps/server/src/projects/project-access-policy.ts` 仅提供 NestJS 侧无副作用、默认拒绝的权限判定，不属于 Core 或可对外调用的认证服务。正式生产读写路径必须接入可信身份、工程 ACL 查询、受控数据源和持久审计；在这些能力交付之前继续只注册 `GET /health`，不新增 `/api/projects` 或工业写入路由。

## V0.3 第十批：PostgreSQL + Prisma 7 持久化基础（ADR-0042）

按用户确认采用 PostgreSQL + Prisma ORM，**不是 Prisma Postgres 云数据库**。Prisma 7 CLI、Client、`@prisma/adapter-pg` 统一通过根 pnpm Catalog 锁定，Schema 和 Migrate 配置仅位于 NestJS 服务端；生成客户端在 `apps/server/src/generated/prisma`，不进入共享 Core、Vue 或 React。根 `.env` 配置数据库连接，默认 NestJS 不初始化数据库连接且 `/health` 不被误用为数据库健康验证。

ADR-0041 的工程/ACL/版本/审计复合隔离模型转为首次迁移草案，包含不能由 Prisma Schema 单独表达的 PostgreSQL CHECK 约束。独立本地开发 PostgreSQL 可用 Docker Compose 启动，迁移验证应在隔离实例完成；在可信身份、授权 Guard、PrismaService、事务仓储和完整审计实现前，工程版本读写接口继续保持 404。

## V0.3 第十一批：Prisma 7 工程事务仓储（ADR-0043）

NestJS 服务端增加 `PrismaService`（应用生命周期内单实例 Client + 现有 `@prisma/adapter-pg`）及 `PrismaProjectVersionStore`，以隔离 `ProjectPersistenceModule` 提供受控读写能力；**不导入现有 AppModule**，进程健康接口保持不依赖 PostgreSQL。共享 Core 继续负责请求 Schema 和版本 SHA-256 校验，客户端 Vue/React 不引入 Prisma。

仓储在 PostgreSQL 事务内通过参数化 `$queryRaw` 获取工程行锁并复查 ACL；版本新增、head 和成功审计属于一个 Prisma Interactive Transaction，失败由 Prisma 自动回滚。真实并发竞争、跨租户访问等另设专用本地测试数据库，不默认纳入 `ready`。未上线可信认证或工程级 Guard 前，严禁注册工程版本 HTTP 路由。

服务端 Docker 运行镜像需随工作区依赖一并复制 `packages/core` 的包清单和源码，才能让 Node 24 从编译后的 NestJS 模块按工作区导出加载共享 Core；本批补齐该依赖，仍不导入工程写入控制器。

### PostgreSQL 中文元数据注释规范

Prisma `schema.prisma` 的 `///` 为代码生成文档信息，**不会自动创建 PostgreSQL 的表/字段注释**。依据仓库 `postgresql-table-design` Skill，现以增量 Prisma Migration 的 `COMMENT ON TABLE/COLUMN/INDEX` 为数据库注释权威来源；对已应用的初始建表迁移不做历史修改。四张业务表、23 个物理字段及四个业务索引均补充中文说明；Prisma 自管理的 `_prisma_migrations` 不受业务注释规则约束。后续增表需在同批迁移中同步注释，静态测试与独立数据库查询负责验收。

### 第十一批补充：Core 双消费端条件导出及 NestJS TypeScript 兼容

维护者 Windows `pnpm run ready` 在服务端 `tsc --noEmit` 遇到 Core 源码的 23 处 `TS5097`。原因是 Core 源码直接导出 `*.ts`（适用于 Core/浏览器的 `allowImportingTsExtensions`），但 NestJS 使用 `NodeNext` 且当前包入口直接指向工作区外的源码。不能简单修改 Core 全部导入后缀或只给 NestJS 开启 `allowImportingTsExtensions`：后者会在实际带输出的构建中遇到工作区 `rootDir` 边界问题。

本批让 **Core 的 Node 条件导出指向预先生成的 `dist/*.js` 与 `dist/*.d.ts`**，前端默认导出仍是原 `src/*.ts`。Core 使用 TypeScript 6 的 `rewriteRelativeImportExtensions` 生成真实 ESM 文件，不添加第三方依赖或改变共享 Schema；NestJS 在类型检查、编译和 Docker 运行层只引用 Core Node 产物。服务端、Core 和前端保持同一业务逻辑源文件，只是平台输出不同。

## V0.3 第十二批：真实 PostgreSQL 回滚与容器隔离烟测（ADR-0044）

继续复用已合并的 `ProjectPersistenceModule` 与 `PrismaProjectVersionStore`，本批不改变其正式对外接口和 Prisma 数据库模型。测试通过 Prisma 查询扩展**只对测试客户端**将审计 `action` 改为非法值，触发 PostgreSQL 已存在的 CHECK 约束；此前写入的版本和修订号必须由同一 Interactive Transaction 真正回滚。授权并发测试让管理侧事务先 `FOR UPDATE` 锁工程行、撤销授权，再校验等待保存因重新查询权限而失败。管理侧锁顺序只是未来授权服务的规范，本批不新增可用的授权管理 API。

服务端镜像回归采用独立 `docker build` 与 `docker run --network none`，不开放宿主端口；容器内部使用临时回环端口验证 `/health` 返回值、Core/仓储模块可加载及未实现工程/工业写入路由保持 404。Docker 构建上下文遵守现有 `.dockerignore`，排除根 `.env`、密钥及本地凭据。Docker 构建需要本地镜像源，故不默认纳入普通 `ready`。

## V0.3 第十三批：可信身份与工程 Guard 基础（ADR-0045）

为本地/私有化场景建立短期**可撤销不透明会话**，暂不依赖 JWT 自发行或临时模拟登录：`scada_identities` 记录租户内主体与 active/disabled 状态，`scada_auth_sessions` 仅存储不可逆 SHA-256 高熵令牌摘要、到期/撤销时间及 UUID 会话主键。32 字节令牌使用 Node 原生密码安全随机源生成，明文只在内部签发时返回一次；每次 HTTP 请求查 PostgreSQL 以便即时拒绝撤销/停用。

`ScadaSessionGuard` 从唯一的 Authorization Bearer 请求头解析令牌并恢复服务端主体；`ScadaProjectGuard` 按请求路由的 `projectId` 和**已验证主体的 `tenantId`** 查询现有 `scada_project_grants`，复用 `hasProjectPermission` 严格授权，拒绝无元数据/跨租户/无权限。组合装饰器确保未来路由先认证后授权；事务写入仍必须在 `PrismaProjectVersionStore` 的工程行锁内再次复查 ACL，Guard 不替代锁内校验。当前所有模块**不挂载 AppModule**，无新业务端点。

日志、Swagger、JWT/OIDC、密码散列、Nano ID、限流依赖按 [依赖选型](DEPENDENCY_SELECTION.md) 阶段化引入，先选最小可信基础，不让未经安装/实测的第三方依赖影响现有质量链。

## V0.3 第十四批：日志与 HTTP 安全入口（ADR-0046）

本批在现有 NestJS 12 `AppModule` 引入 `LoggerModule.forRoot`，统一将 Nest 内部日志与 `pino-http` 关联，并在 `main.ts` 将 `nestjs-pino` Logger 设置为应用日志入口。`http-logging.config.ts` 约束可配置日志等级、由服务端生成 `x-request-id`，并使用白名单请求/响应序列化和 Pino 敏感字段遮蔽，避免把 `Authorization`、Cookie、查询参数、请求体或密码写进结构化日志。D5b8g 候选进一步在已有 `pino-http` 失败日志的 `err` 字段使用固定 `{ type: "HTTP_ERROR" }` 安全序列化，不读取原始 Error 消息、堆栈、cause 或额外属性；请求 ID、HTTP 方法和响应状态码仍可用于关联诊断。该约束不改变异常过滤器和正式发布 fail-closed 行为，也不等于其他应用日志已全部完成敏感数据审计。

`http-security.ts` 默认启用 Helmet。文档入口使用 `allowLocalOpenApi` 执行显式开关 + 非生产 + 127.0.0.1 三重限制，不满足时**不加载 Swagger、也不注册文档路由**；开发本机有 Swagger UI 时局部调整 CSP，生产默认 Helmet 全部安全头。`/health` 通过 Swagger Decorator 声明只代表进程存活，未挂载 `ScadaIdentityModule` 或 `ProjectPersistenceModule`，不改变工业只读安全边界。

第十四批相关依赖已由维护者 Windows pnpm 12 正式生成锁文件并完成完整质量链及 Docker 隔离烟测，现已合并至 main。

## V0.3 第十五批：NestJS 启动环境加载顺序（ADR-0047）

根 `.env` 的本地加载入口仍是 `apps/server/src/main.ts`，并继续由宿主/容器进程环境变量承担部署覆盖。为了避免 `AppModule` 在模块求值期间构造 Pino 配置时过早读取 `SCADA_LOG_LEVEL`，正式入口改为在 `loadEnvFile` 完成后动态导入 `AppModule`。纯函数 `resolveServerStartupConfig` 集中读取和校验端口、监听地址及复用受控 OpenAPI 策略，保留已发布默认值与白名单，不暴露敏感配置。该纯模块不连接数据库、不加载工业网关、不注册业务路由。模块化类型配置注入和全部生产部署变量的 Schema 化校验仍待后续专项推进。

## V0.3 第十六批：安全事件审计边界（ADR-0048）

在未挂载 `AppModule` 的 `ScadaIdentityModule` 中注册独立 `ScadaSecurityAuditService`，并通过 `SecurityAuditReporter` 接口及 NestJS 注入令牌供 `ScadaSessionGuard` 和 `ScadaProjectGuard` 使用。Guard 记录允许/拒绝决策，但不发送请求头、令牌、路径、租户/主体/工程标识或异常对象；日志层对枚举做运行时白名单检查并只构造固定四字段对象。现阶段借助 NestJS Logger 与已经引入的 Pino 运行日志链输出，**仅用于诊断而非生产持久化审计**。未增加外部依赖、数据库迁移、HTTP 路由或工业写入能力；未来必须在上线身份 API 前独立评审可信主体关联、持久化审计、丢失处理、保留/删除及限流。

## V0.3 第十七批：NestJS 12 原生 Standard Schema 与 Zod（ADR-0049）

服务端根 `.env` 加载流程及 `AppModule` 动态导入时序不变。运行时端口和监听地址由 `zod@4.6.7` 校验，优先级与错误提示不变；仅 `undefined` 属于未配置，非法 `null` 不得回退为默认监听参数。

NestJS 12 自带 `StandardSchemaValidationPipe`、`StandardSchemaSerializerInterceptor`，Swagger 12 原生识别 Zod 4 Standard JSON Schema。维护者 Windows 实测发现此前选用的 `nest-zod@2.1.0` 的 Swagger `ZSerialize` 适配器在模块装饰器求值时失败，且上游 Peer 不包含 NestJS 12 / Swagger 12，因此撤销该依赖，复用已有 NestJS 原生设施。独立测试 Controller 验证请求体、查询转换、响应白名单和 OpenAPI；不在正式 AppModule 注册新业务路由、全局 Pipe 或 Serializer。

Zod 不进入共享 Core，也不改组态工程/Tag/图元 Schema、Prisma、工业网关、Guard 或安全审计。上一次包含 `nest-zod` 的锁文件须由 pnpm 重算；新代码、类型与 Docker 安全边界尚待 Windows 完整复验。

## V0.3 第十八批：HTTP 就绪与可运维边界（ADR-0050）

新增 NestJS 官方 `@nestjs/terminus@12.1.0`，其已核对发行包 Peer 支持 NestJS 12 / Swagger 12 / Node 24。正式 `AppModule` 只增加 `TerminusModule`、`HttpReadinessController` 和 `HttpReadinessIndicator`，保留现有 `/health` 存活接口；`/health/ready` 使用应用生命周期与 Terminus `HealthCheckService` 表示 HTTP 子系统的启动/关闭状态，未就绪时返回 503、禁止缓存。结果固定标记外部依赖 `not_checked`。

现阶段独立 Prisma 工程仓储和工业网关均未挂入正式 HTTP 模块，**不允许因为接入 Terminus 而隐式启用数据库连接或设备采集**。未来业务就绪检查必须单独定义依赖、超时与失败策略；登录/API 限流等真实受保护路由上线前再引入 `@nestjs/throttler` 和必要的多实例共享配额，不对探针应用通用限流。

## V0.3 第十九批：HTTP 资源边界与关闭入口安全（ADR-0051）

NestJS 12.0.3 Express 适配器本身支持 `return503OnClosing`；与已有 `app.enableShutdownHooks()` 组合后，在关闭流程一开始就拒绝新到 HTTP 请求，避免新请求继续进入即将停止的模块。该能力不配置强制断连，也不代表可以保障所有长连接或工业网关事务的生产级排空。

Node 24 原生 HTTP Server 在 `app.listen` 之前由 `apps/server/src/security/http-server-policy.ts` 统一配置有限的头/请求接收时限、Keep-Alive 空闲时限及请求数量限制。**只约束传入请求接收，不限制响应时长**，避免损坏规划中的长期 SSE 订阅。生产与隔离测试均使用同一配置常量，不增加依赖、环境变量、数据库连接或业务路由。未来反向代理、WebSocket/SSE 排空、多实例流量摘除与强制停止上限应独立评审。

## V0.3 第二十批：Linux 容器关闭信号与运维退出语义（ADR-0052）

正式 NestJS 应用从 `enableShutdownHooks()` 切换为 NestJS 12 自带的 `enableShutdownHooks([], { useProcessExit: true })`。根据上游 12.0.3 源码，默认完成关闭后重发信号可能使 SIGTERM 退出码为 143；选择在关闭钩子完成后主动正常退出（0），便于隔离容器验证，并为同步 JSON Pino 日志提供明确退出生命周期。该选项会改变 Unix 退出码语义且可能影响未来其它信号监听器，正式运维接入时须复审。

不增加应用路由、持久化连接或网关实例。Docker 测试继续以 `--network none` 隔离正式服务进程，容器内部回环验证就绪，发送真实 Linux SIGTERM 并检查正常退出。该能力不代表已完成负载均衡摘流、SSE/WS 长连接排空和工业网关状态恢复。参见 [ADR-0052](adr/0052-linux-sigterm-container-shutdown.md)。

## V0.3 第二十一批：本机模拟 Tag 接入 NestJS（ADR-0053）

新增独立的 `LocalDemoTelemetryModule`，内部使用框架无关 `@adui/scada-core` 的 `TagStore`、`WaterTreatmentSimulator`、共享模拟工程。正式 `AppModule` 不注册演示路由；`LocalDemoAppModule` 仅在启动配置同时满足显式启用、非生产、回环监听时组合正式模块与模拟模块。NestJS 原生 `@Sse` 携带相同 `TagChange` 快照及增量协议，RxJS 取消订阅时移除事件监听器，模块销毁时清理模拟定时器。

该数据源仅生成三个固定水处理模拟 Tag，不访问 PLC、工业网关、Redis 或 PostgreSQL。既有独立 `/demo` 代理与 Vue/React Runtime 不改动；将来真实工业 Tag 服务须另行定义受信身份、Tag ACL、连接配额、断线重同步及网关安全通信，不能直接将此开发模块部署为生产入口。

## V0.3 第二十二批：框架无关 Runtime 数据源接口

`packages/runtime/src/tag-source.ts` 是只读数据源的浏览器传输适配边界：加载未知工程 JSON（由 Core 严格校验）、订阅未知实时事件（交由 `applyDemoChange` 和 TagStore 统一校验）、返回只读取消订阅句柄。固定同源 SSE 工厂只允许 `standalone` 的 `/demo/*` 和 `nest-local` 的 `/api/dev/demo/*`；不接受外部 URL、网关/PLC 地址或设备写入方法。

Vue/React 两套 Web 仍用共享 `DemoRuntime` 默认预设，没有新增环境开关、路由代理或生产业务接口。Nest 开发模拟模块及 Swagger 非生产回环访问限制保持原样；如果未来希望从浏览器切换到 Nest，本地同源路由映射和部署访问边界必须单独评审，不得直接跨域连接或暴露无鉴权诊断接口。Tauri 离线模拟维持现状。

Runtime 生命周期按连接代次隔离：停止时中止 fetch、关闭 SSE、旧值标记 STALE，断线后等待新 snapshot 才恢复接收 delta；有害消息关闭当前订阅。此基础不涵盖正式鉴权、工业采集、发布版本加载、背压与多客户端在线容量。详见 [ADR-0054](adr/0054-readonly-tag-source-adapters.md)。

## V0.3 第二十三批：模拟 SSE 心跳和 Tag 数据双时钟

本机独立水处理 HTTP SSE 与显式开启的 NestJS 本机模拟 SSE 均增加每 5 秒一个 `event: heartbeat` 具名事件，保持共享 `TagChange` 的 `snapshot/delta` 结构不变，事件不承载工业设备读数。浏览器 `createSseTagSource` 独立维护 15 秒传输空闲看门狗：收到 Tag 事件或具名 heartbeat 即重置，超时后只重建原固定同源 EventSource，旧流回调失效，订阅关闭时释放定时器。

`DemoRuntime` 独立维护 12 秒有效 Tag 值接收看门狗：只有经过共享 Core 校验且有值的 TagChange 能刷新数据新鲜度；持续停止更新时借助 `TagStore.markDisconnected` 将旧读数标记 STALE，`RuntimeStatus.stale` 与中文显示名称为 Vue/React 共用。网络报错继续显示 reconnecting 并等待新的 snapshot；Heartbeat 不向 TagStore 注入假读数。两套看门狗都需要在停止、非法事件和断连切换中清理/屏蔽旧会话；本机原有 8 秒停采样演练不应触发 12 秒误判。见 [ADR-0055](adr/0055-sse-heartbeat-and-tag-silence.md)。

以上均为模拟链路原型，不代表经过现场评审的心跳 SLA、认证的 Gateway、生产 SSE 背压、工控网络部署或真实设备质量处理。

## 2026-11-13 · V0.3 第二十四批：浏览器 SSE 时效回归

浏览器仍经 React/Vue 两个正式 Web 入口、共享 Runtime 和现有同源开发代理访问本地模拟 SSE。后台页可见性恢复复查由共享 Runtime/TagSource 实现，避免双框架重复实现或额外的工业协议入口；测试使用真实浏览器的原生 EventSource 包装层，保留前后端实际 HTTP/SSE 路径。故障注入局限于浏览器回调层，不视为网络或工业网关可靠性测试。详见 [ADR-0056](adr/0056-sse-browser-visibility-recovery.md)。

## 2026-11-13 · V0.3 第二十五批本机 SSE 容量保护

只读开发演示拓扑保持“浏览器 Vue/React → 固定同源 Nginx/Vite 代理 → Node 独立模拟 SSE”。仅在 `examples/water-treatment/sse-clients.mjs` 为 Node 模拟器加入内存连接管理，32 路连接上限、每路 64 KiB 待发送缓冲上限及背压快速断开。客户端重新连接必须重新获取 snapshot，服务不维护离线消息队列。新 `test-runtime-sse-network.mjs` 的直连和 Docker 模式只访问 loopback；不修改 NestJS 正式模块、工业网关与数据库。见 [ADR-0057](adr/0057-local-sse-capacity-and-proxy-validation.md)。

## 2026-11-13 · V0.3 第二十六批：回环 TCP SSE 故障代理仅位于测试工具链

在现有 Vue/React → Vite 或 Docker Nginx → 独立 Demo 只读 SSE 链路外，增加独立 Node TCP 回环透明代理作为浏览器自动化的临时入口。代理只识别固定 `GET /demo/events` 或 `GET /events` 的会话，允许对单路下行字节进行暂停，且不向用户应用、工业 Gateway、NestJS、Core 或 Docker 正式配置注入网络控制 API。原有浏览器测试缺省入口和固定同源 `/demo` 路径均保持不变。可选六路长连接持续观测直接复用既有 Node SSE HTTP 脚本；见 [ADR-0058](adr/0058-tcp-sse-fault-and-soak-tests.md)。

## 2026-11-13 · V0.3 第二十七批：框架无关的只读诊断

共享 `@adui/scada-runtime` 新增纯诊断构建器和类型，用于将单个 Runtime 会话中的 TagStore 接受事件与可见值分布转换为不可直接修改数据源的状态快照。Vue 与 React 通过各自响应式生命周期消费同一 `RuntimeState.diagnostics`，共用 `runtime.css` 的网格布局；Tauri 离线模拟由现有 OfflineDemoRuntime 构造相同快照。没有外部日志采集器、HTTP 诊断 API、数据库迁移、设备 URL、依赖或网关接入。详见 [ADR-0059](adr/0059-runtime-local-diagnostics.md)。

## 2026-11-13 · V0.3 第二十八批：共享诊断状态事件时间线

在既有 `@adui/scada-runtime` 的只读 `RuntimeDiagnostics` 内新增有限的 `statusEvents`，由 Runtime 统一管理状态转换及容量（最多 20 条），Vue/React 只渲染相同数据与中文状态映射。离线模式使用相同结构；没有额外定时器、网络连接、后台服务、数据库、文件或外部审计组件。历史序号按启动会话重新开始，事件时间来自本机。详见 [ADR-0060](adr/0060-runtime-session-status-history.md)。

## 2026-11-14 · V0.3 第二十九批：共享 Tag 定义目录与值类型边界

`@adui/scada-core` 新增 `TagDefinitionCatalog` 作为独立的只读元数据目录，可选注入 `TagStore`。目录定义稳定 Tag ID 与展示名称、静态数据类型/单位/描述；实时 `TagValue` 继续负责质量、值、时间戳与序列号。水处理 Demo 的在线 Runtime、Tauri 离线模拟和独立 Node SSE 共用相同目录；Studio 双框架只消费同一候选元数据，不实现各自的校验规则。未改变 `ScadaDocument 0.2.0`、Dexie、本地版本快照、NestJS 数据库及工业 Gateway。项目级 Tag 持久化和地址映射需另行 ADR 与 Schema 迁移。见 [ADR-0061](adr/0061-tag-definition-catalog.md)。

## 2026-11-14 · V0.3 第三十至三十一批：项目 Tag 工程持久化与双框架管理

第三十批将静态 Tag 定义归属于 ScadaDocument 0.3.0，采用同一 JSON/草稿/版本快照事实源，并显式迁移旧 Schema，Core 保留所有绑定规则；不新增工业设备地址、网关连接或写入。第三十一批只在 Vue/React Studio 属性面板增加各自的 TagManager 渲染和表单草稿，新增/编辑/删除统一调用共享 DocumentEditor。成功后继续经现有 EditorSnapshot、撤销重做及草稿存储链路，没有建立独立 Tag 数据库或框架私有目录。

双框架管理入口和验收脚本详见 [ADR-0063](adr/0063-studio-tag-management-dual-framework.md)。当前第三十一批代码未经 Windows 全链与人工回归验收。

## 2026-11-14 · V0.3 第三十一至三十二批：项目 Tag 管理与历史数据迁移验收

第三十一批已合并：Vue/React Studio 的项目 Tag 管理表单分别渲染，但统一调用共享 DocumentEditor，Tag 目录仍只存在于 ScadaDocument 0.3.0；浏览器验证覆盖新增、编辑、删除保护及 JSON 往返。第三十二批不改变业务迁移实现，仅扩展隔离 Chrome/Edge CDP 回归，分别从 localStorage、IndexedDB 旧草稿和旧 Project Snapshot 验证真实浏览器迁移、原绑定保留、unknown 类型占位与原快照摘要不变。详见 [ADR-0063](adr/0063-studio-tag-management-dual-framework.md) 和 [ADR-0064](adr/0064-legacy-browser-migration-validation.md)。

## 2026-11-14 · V0.3 第三十三批：OIDC BFF 与服务端工程 API 架构

认证边界为“浏览器 → 同源 NestJS BFF → 固定配置的 OIDC Issuer”。Vue/React 不直接访问 IdP Token Endpoint、不持有 IdP Token；NestJS 使用 openid-client 处理 Discovery 与 Authorization Code + PKCE，验证 ID Token 后将外部 (iss, sub) 映射到预先配置的本地 (tenantId, subjectId)。租户和工程 ACL 仍由 PostgreSQL 的 ScadaIdentity/ScadaProjectGrant 管理，不信任邮箱或角色 Claim 自动授权。

OIDC 事务和会话均由 PostgreSQL 共享状态；短期事务使用 state 摘要、AES-256-GCM 加密 PKCE verifier、浏览器绑定与一次性消费。内部会话沿用 AuthSessionService，使用 HttpOnly Secure Cookie 与会话绑定 CSRF 保护。新增 DatabaseModule 统一 PrismaService，避免 Identity 与 Project Persistence 重复创建连接池。OIDC 开关默认关闭；只有显式启用且完整配置通过时才加载身份模块，默认健康探针不触发数据库连接。

工程 API 通过同源 /api/v1 提供工程创建、读取、列表和历史版本操作；所有操作复用 Project ACL、工程行锁、CAS 和 SHA-256 ProjectSnapshot，不开放发布/回滚、工业地址或设备写入。React/Vue 共用框架无关 API Client。详细决策见 [ADR-0065](adr/0065-oidc-bff-and-project-api.md)。

### 第三十三批阶段 A 数据库模块与默认禁用安全边界

DatabaseModule 是 PrismaService 唯一 Nest 提供方；身份模块和工程仓储模块共享该模块，避免重复生命周期和连接池。默认 AppModule 不导入 DatabaseModule 或 ScadaIdentityModule，因此继续仅暴露健康探针且不连接 PostgreSQL。OIDC 配置解析在根 .env 加载后、根模块动态导入前执行；第五小批后，配置完整且显式启用时选择 OidcEnabledAppModule，只挂载身份认证路由，不挂载工程持久化 API。

新外部身份映射、OIDC 临时事务及 CSRF 会话摘要只定义模型与 SQL 迁移，不自动创建用户或授予权限，也不改变工程 Schema、工业网关和 PLC/DCS 访问边界。

## 2026-11-16 · 本机唯一 Docker Compose 项目（ADR-0066）

本机 Docker 仅保留一份 `deploy/docker/compose.yaml`（`name: adui-scada`）：React、Vue、NestJS Demo、模拟 SSE、单 PostgreSQL 17、Redis 和 Keycloak 共 7 个独立服务。旧开发 PostgreSQL 和重复 Compose 配置已从最新运行入口中移除；`postgres` 服务保留原 Lab PostgreSQL 数据卷，两个独立逻辑数据库承载 SCADA 与 Keycloak，不改 Prisma 迁移、OIDC Realm 和受控身份预绑定。

已有 PostgreSQL/Redis 卷通过显式外部卷名复用，因此保留的旧卷名称仅是历史物理存储 ID，不会生成额外 Docker Desktop 项目组。第一次切换必须先备份，再通过白名单校验的 `docker:plan`、`docker:migrate` 移除旧组容器（不删除卷），后续仅用 `docker:up/ps/logs/down`。原 Docker HTTP Demo `18080/18081` 不具备真实 OIDC HTTPS；WebStorm `15173/15174` 的认证行为仍需独立验收。详见 [ADR-0066](adr/0066-single-local-compose-project.md)。

## 2026-11-16 · Docker 全新安装收敛（ADR-0066）

Docker 只维护 `deploy/docker/compose.yaml` 的 `adui-scada` 项目。七个独立服务包含 React/Vue HTTP Demo、NestJS、模拟器、唯一 PostgreSQL 17、Redis、Keycloak。PostgreSQL 业务库 `adui_scada` 与 Keycloak 专用逻辑库 `adui_scada_keycloak` 共享实例。新项目使用 `adui-scada_postgres-data`、`adui-scada_redis-data` 自管理持久卷，不挂载任何历史 OIDC Lab 数据卷；以前的 Keycloak 用户与 SCADA 身份绑定不再自动存在。

`docker:up` 本机生成随机秘密和证书、启动七容器并执行现有 Prisma `migrate deploy`，不会自动开放未认证工程写入。旧数据卷迁移入口已经删除。WebStorm 的 React/Vue OIDC HTTPS 联调仍须在新数据库上另行重新验收。参见 [ADR-0066](adr/0066-single-local-compose-project.md)。

## 2026-11-18 · 正式发布/回滚的独立事务边界（ADR-0069，Accepted）

现有工程历史与 `ScadaProject.headRevision` 属于编辑态，双框架发布预检和受保护服务端 GET 只返回即时静态兼容性，不产生发布状态。维护者已批准 [ADR-0069](adr/0069-release-pointer-atomic-publication-design.md) 的**已发布指针**、**单调发布代次**、只追加发布事件、可信 OIDC、独立发布/回滚权限、锁内完整性复核和同事务原子审计设计。运行时未来必须从发布指针读取不可变快照，不能自动读取编辑 head，也不能把未发布或过期数据视为正常运行。

**ADR-0069 已 Accepted，R-01～R-08 推荐基线已批准；但对应 Prisma 模型、迁移、HTTP 路由、发布 UI、Runtime 发布态和工业设备操作仍须分阶段独立实现与验收。** FR-008 仍处于规划中。

## 2026-11-18 · 发布事务架构决策已批准与实施准入

[发布事务评审决策与验收矩阵](RELEASE_TRANSACTION_REVIEW.md) 记录 R-01～R-08 已批准基线、I-01～I-06 不变量和 T-01～T-22 验收义务。B 阶段发布状态/事件 Schema 已合并；C1 的 `POST /api/v1/projects/:projectId/releases` 已合并，但生产门禁仍默认拒绝并返回 503。当前尚无回滚写接口或 Runtime 发布指针读取路由；Runtime 不得将编辑 head、草稿或静态预检结果当作运行发布版本。

## 2026-11-19 · 第三十五批 C1 正式发布事务已合并

PR #100 已 Squash 合并至 `main`（合并提交 `8db55e4b1bb97d69c08dc9238eb61f76071b7e72`）。`ProjectApiController` 提供 `POST /api/v1/projects/:projectId/releases`，复用可信 OIDC/BFF 会话、Cookie CSRF、工程 Guard 和统一异常过滤，权限固定为独立 `release:publish`。

`PrismaProjectReleaseStore` 在同一 PostgreSQL 事务中锁定工程、会话/身份、ACL、发布状态和不可变版本，执行 head/releaseGeneration 双 CAS、UUID v4 幂等、快照 SHA-256 与 Core 静态兼容性复核，随后追加发布事件并更新发布指针。任何失败均整体回滚。

生产 `ProjectReleaseSafetyGate` 仍固定 fail-closed 并返回 503；没有通过环境变量、请求字段或测试替身放行生产请求的路径。该门禁未完成前不能成功发布。C1 没有新增 Prisma 迁移，继续使用 B 阶段已合并的发布 Schema。

维护者 Windows 最终验收 HEAD `f576cacaadd2376f8e75d5270482ac9a356f81ed`：隔离 PostgreSQL 6/6 文件、52/52 用例；单测 633/633；HTTP E2E 59/59；`vp check` 359/211 零警告错误；`docs:check` 89 份；完整 `pnpm run ready` 退出码 0。Runtime 发布态读取、回滚事务、双人审批、生产启用及工业设备写入仍未实现或开放。

## 2026-11-19 · 第三十五批 D1 服务端只读发布读取候选

D1 候选在现有工程 API 中新增只读路由 `GET /api/v1/projects/:projectId/releases/current`，要求显式 `release:read` 工程 ACL，并使用 `Cache-Control: no-store`。该权限默认拒绝，不从 `project:read`、`version:read` 或发布写权限继承；工程创建流程不自动授予。

服务端只从独立 `ScadaProjectReleaseState` 指针定位不可变 `ScadaProjectVersion`，验证快照 SHA-256、版本元数据和最后发布事件。读取事务按工程身份、有效会话/主体、ACL、发布状态、版本、最后发布事件顺序获取共享锁；工程锁 SQL 不选择 `head_revision`，避免 Runtime 误用编辑 head。未发布返回明确 `UNRELEASED` 状态；指针、事件、快照异常 fail-closed。

本阶段不包含 Runtime Core、SSE/Tag 实时质量、React/Vue Runtime 页面、回滚或生产启用；C1 的生产发布安全门禁继续 fail-closed。D1 候选仍需真实隔离 PostgreSQL 和 Windows 质量链验收。

## 2026-11-20 · 第三十五批 D2a 共享只读发布 Runtime 分层候选

D1 已在 PR #102 合并：当前发布指针只读 API、独立 `release:read` 工程 ACL 和不可变快照校验均在 NestJS 服务端实施。D2a 将相同安全契约按职责拆成三层：

1. `@adui/scada-core` 的 `published-release.ts`：校验 `UNRELEASED/RELEASED` 响应与 SHA-256 快照内容；无框架、Fetch、认证或设备依赖。
2. `@adui/scada-api-client` 的 `readCurrentRelease`：仅访问固定同源已发布读取路由，拒绝跨站、重定向、不受控响应以及缺少 `no-store` 的成功响应；不通过工程历史读取权限绕行。
3. `@adui/scada-runtime` 的 `PublishedRuntime`：维护明确的发布快照只读状态机，不依赖 Vue/React、Studio、IndexedDB 或 SSE 模拟数据源；请求上下文切换使用 AbortSignal 和请求代次双重保护。

D2a 不自动显示断线前缓存；`offline`、`denied` 和 `error` 均无可展示的快照，且 `tagQuality` 始终为 `UNAVAILABLE`。正式发布配置已验证不代表实时工业 Tag 已连接。后续 D2b/D3/D4 再研究发布指针自动刷新、Tag 质量接入及 React/Vue 对等使用，生产安全门禁依然 fail-closed。

## 2026-11-20 · 第三十五批 D2b 发布指针生命周期控制器候选

D2a 已由 PR #103 合并至 `main`（`5f45bacbc90dd841dfb8b1992605d4652464361a`）。D2b 在 `@adui/scada-runtime` 内新增小型 `PublishedRuntimeRefresher`，**组合**已存在的 `PublishedRuntime` 和 `PublishedReleaseReader`，不改变服务端发布 ACL/API、Core Schema 或 React/Vue 的工程文件格式。

刷新器由未来框架适配层显式启动和停止；不私自创建后台常驻任务，也不连接 PLC/DCS、演示 SSE 或编辑数据。单次可取消定时器串行刷新；网络离线以有限退避重试，读取超时触发 `PublishedRuntime.expire()` 受控离线；撤权/摘要异常停止自动轮询。页面隐藏使用 `suspend()` 擦除可显示快照但保留当前身份会话的单调代次水位，彻底登出或工程切换使用 `stop()` 清除全部水位。异步旧请求由 AbortSignal + epoch + Runtime requestGeneration 共同拒绝。

继续遵循 ADR-0069：`verified` 只表示已提交快照经 SHA-256 验证，实时 Tag 质量始终 `UNAVAILABLE`。本阶段未部署到 Vue/React Runtime，不具备现场只读运行验收结论，也不允许生产发布或设备写入。

## 2026-11-20 · 第三十五批 D3/D4 双框架只读发布 UI 适配候选

在 D1（独立服务端 `release:read`）、D2a（Core/API Client/Runtime）及 D2b（生命周期刷新）均已合并的基础上，本批将相同只读发布会话同步接入 React/Vue。各端在自己的惰性页面中持有 `PublishedRuntime` 和 `PublishedRuntimeRefresher`，通过共享 API Client 同源 Cookie GET 获取独立发布指针；UI 只负责输入、状态呈现和浏览器可见性、卸载生命周期。

为保持模拟监控独立，两端 App 导航增加“已发布运行”第三入口，原运行监控 Demo 与 Studio 互不改变，避免把 SSE 假数据附加到已发布工程。静态 SVG 预览由 Runtime 封装 `publishedSnapshotSvg`：重新校验文档 Schema 后复用 Core 图元白名单渲染，并显式传空 Tag 值，不允许现场质量状态冒充 `GOOD`。未连接网关，Tag 质量 `UNAVAILABLE`；渲染器的缺值 BAD 仅为占位而非真实故障诊断。

本候选不使用工程发现 API（`project:read` 不等于 `release:read`），不缓存发布正文和工程 ID，不触发设备写入。仍需要真实 HTTPS/Keycloak 双浏览器联调与撤权/切后台测试，不能将静态构建通过视为现场验收。

## 2026-11-20 · 第三十五批 D5a 真实 HTTPS 发布只读拒绝基线候选

PR #105 已合并（main `637ebbce3191c998b3264733645da947a3739e9f`）。D5a 在现有受控本机 OIDC/HTTPS CDP 测试架构上复用浏览器、可信身份和同源 Lab 验证；新增专用**只读零写入** Fetch 门禁和双框架真实页面动作验收。只读取随机不存在工程的发布指针，要求服务端 404 显示拒绝、不回退到 Demo、草稿或编辑 head；不读取响应正文，不向 Node 输出任何会话秘密。

该候选没有改动共享 Core、Runtime、Vue/React 页面、NestJS API、Prisma、网关或生产发布门禁。D5a 不会创建已发布快照，也不进行 ACL 赋权；显式授权、实际发布指针和长连接/页面可见性恢复属于后续隔离专项。

## D5c0o · 前端视觉主题模块边界

`@adui/theme` 是独立 CSS-only 工作区包，按设计 Token → TDesign CSS Variables → 共享 Runtime 样式 → React/Vue 的方向单向使用，不依赖编辑 Core、NestJS、工业协议或任何设备写入。TDesign React/Vue Next 均通过官方 `theme-mode="dark"` 和全局 CSS Variables 使用相同颜色、字体、间距及圆角；Tailwind 只承接布局原子类与基础 Token，避免复制 UI 组件的行为。

第一批只迁移品牌 Token 与全局入口，旧的 `--scada-*` 别名继续兼容；Studio 固定侧栏 252px/320px、SVG 16:9、数据质量及正式发布的只读授权边界不改变。新增 `workspace:*` 依赖需要 pnpm 锁文件在 Windows 真实重新生成后，才可运行冻结安装与全链质量验收。详见 [ADR-0029](adr/0029-brand-theme-v7.md) 与 [UI 设计基线](UI_DESIGN_SYSTEM.md)。

### D5c1 · Web / Tauri 工作区路由

双端采用独立官方 Router 适配，统一共享 Hash 路径与工程 ID 语义，详见 [ADR-0071](adr/0071-dual-framework-workspace-router.md)。客户端路由不构成工程 ACL，不改受控服务端授权和工业只读边界。依赖锁定及完整实机验收待完成。

### D5c3 · FR-012 内存历史缓冲前置

共享 Core 持有单工程本地有界记录；调用方负责工程隔离、采样来源标记、容量背压与清理决策。历史查询复用 D5c2，不改 TagStore、Runtime 或设备边界。生产历史归档、服务端授权、TimescaleDB 选型与保留期限另行设计。

### D5c6 · 历史持久化边界

共享 Core 的 TagHistoryArchiveWriter 只协调已隔离内存缓冲与 TagHistoryPersistencePort；后续服务端可信适配器负责项目权限、流标识分配、事务内复合幂等键与完整内容校验、批次恢复和对账。不得将本地内存对象、回执或工程 ID 当成生产授权或持久化凭证。本批不选定新的数据库结构，不迁移数据库，不启用生产采集。

### D5c7 · 归档存储及 MVP 本地模拟集成

沿用既有 NestJS/Prisma/PostgreSQL，不新增数据库扩展或依赖。历史持久化适配器与原始记录编码放入 server/history，使用租户工程复合外键及独立时间查询索引，尚不注册模块或路由。保留策略、跨进程恢复、可信采集来源和访问授权继续单独设计。本地模拟闭环使用共享 runtime 的独立工程模拟数据源；仅在 React/Vue 导入工程后的会话内启用，不修改正式发布 Runtime、服务器发布指针、设备访问或原有模拟 SSE。

## MVP · Prisma ORM 8 渐进迁移（候选）

沿用 PostgreSQL 和既有 `prisma/schema.prisma`。引入 Prisma 8 CLI 与 `@prisma/orm-postgres`；`prisma7Schema` 读取同一 Schema，生成独立的 `src/generated/prisma8/contract.json` 与 `contract.d.ts`。迁移阶段一只提供无数据库连接配置的 Contract 生成入口，原 NestJS 数据库服务、ACL、发布事务和历史归档仍使用 Prisma 7 Client；既有 SQL 迁移及其校验和保持不变，唯一迁移执行者仍是 Prisma 7。参见 [Prisma 官方渐进迁移指南](https://www.prisma.io/docs/guides/upgrade-prisma-orm/postgresql-incremental)。

后续先验证类型、只读查询和双客户端等价性，再逐模块迁移事务、CAS、幂等键与资源释放，最后专项评审迁移所有权。必须保留现有自定义 CHECK、复合外键、索引、中文注释及已应用迁移记录。Prisma 8 RC 未经完整验证不用于正式部署。

## MVP · Prisma 8 阶段二：独立只读运行时（候选）

依照官方 [运行时与事务参考](https://www.prisma.io/docs/orm/reference/transactions-and-runtime)，以已生成的强类型 Contract、contractFromJson、postgres 和调用方持有的 pg.Pool 构建 Prisma 8 客户端。新增独立探针，未注册 NestJS Provider、未切换任何生产仓储或路由。探针只允许本机 15432 端口的 adui_scada_test，连接池上限 1，连接及 SQL 执行超时各 5 秒，连接默认事务只读。先核验 current_database 和 transaction_read_only；关闭顺序为 ORM 客户端、外部连接池。默认严格模式不关闭。仅使用固定只读查询，不执行 db sign、DDL、DML 或迁移。既有 Prisma 7 服务仍是唯一业务与迁移路径。

### Prisma 8 渐进迁移：历史只读对照

Prisma 8 客户端工厂与历史只读读取器在隔离验收路径中复用现有生成契约和历史记录解码器。生产历史仓储仍为 Prisma 7；不将 Prisma 8 探针视为生产授权边界，连接池默认只读设置亦不等同独立数据库角色的权限隔离。暂不变更现有迁移记录、数据库标记、正式发布门禁及设备写入边界。真实已有样本对照及数据库验收完成后，方可评估生产读取路径切换。

### Prisma 8 渐进迁移：历史写入事务隔离候选

PR #202 已在真实隔离库完成 Prisma 7 写入后的 Prisma 7/8/原生 SQL 非空严格对照，经维护者授权合入 feat/mvp-first-integration。新增 Prisma8TagHistoryStore 只供隔离验收，沿用既有 Core 持久化端口、规范编码和联合主键。Prisma 8 回调事务负责全部 DML 与复核，批次竞争通过固定参数化 PostgreSQL 冲突语句，明细使用强类型 SQL builder，重放使用 ORM；不修改正式 Prisma 7 归档或读取仓储。真实测试使用隔离的可写池和独立只读池；校验目标、精确随机工程清理及结果脱敏。本阶段不更改任何部署配置、数据库标记、迁移历史或设备写入边界；生产切换另行评审。

### Prisma 8 工程版本持久化候选（隔离验证）

新增独立 Prisma 8 工程版本仓储候选，沿用共享 Core 工程文档、快照 SHA-256、正式 Prisma 7 仓储的可信主体与权限判定及现有 PostgreSQL 约束。创建事务复核 active 主体、建立工程与初始未发布指针、三项基础 ACL、首版快照及审计；追加事务按租户和工程复合键获取与正式仓储一致的 FOR UPDATE 行锁，在锁内复核 version:append 与 CAS，原子写入不可变快照、推进水位并记录审计。事务提交前回读快照、元数据和审计。只允许 adui_scada_test、public、读已提交写事务；不接入 NestJS Provider、正式接口或生产库，不改变发布、回滚、身份认证、工业设备访问或迁移策略。

### Prisma 8 工程查询候选（隔离验证）

新增独立 Prisma8ProjectQueryStore，覆盖工程列表、详情、版本列表、完整快照和发布预检。复用可信主体、ACL 判定、Core 快照与预检契约；列表仅返回授权工程，详情与版本查询在工程共享行锁内核验权限，版本按数值修订号降序游标分页。候选仅执行查询，因 PostgreSQL FOR SHARE 需要普通事务而非只读事务，使用隔离库 ReadCommitted 事务；不将其描述为数据库只读角色或生产安全边界。正式 Prisma 7 仓储及发布执行门禁保持不变。

### Prisma 8 正式发布候选（隔离验证）

新增独立 `Prisma8ProjectReleaseStore`，迁移既有 `readCurrent` 与 `publish` 契约。当前发布读取不取编辑 head，按工程、会话及主体、ACL、发布状态、不可变版本、末次事件取得共享锁；发布依原顺序使用工程和状态排他锁，复核身份、ACL、幂等语义、双 CAS、SHA-256 与静态预检。发布事件及指针 CAS 同事务，失败整体回滚。独立候选限定本机隔离验收，默认安全门禁固定拒绝，成功路径仅由测试注入门禁验证，不挂载生产模块。正式回滚执行尚未实现，本批不新增回滚写入口，不开放工业设备写入。

### Prisma 8 身份与会话候选（隔离验证）

新增独立 `Prisma8AuthSessionService`，在可信 Issuer 与已验签主体的调用方前提下查询现有外部身份映射，不创建身份或绑定。签发在主体共享锁内核验 active 状态，沿用现有随机令牌、CSRF 摘要及十五分钟有效期；认证兼容原 Bearer/Cookie 语义，撤销按租户、主体、会话精确条件执行。候选只供本机隔离库事务验证，不替换正式 NestJS 认证 Provider、OIDC 回调、Guard 或发布安全门禁。OIDC 登录事务持久化与一次性消费另批迁移。

### Prisma 8 OIDC 登录事务候选（隔离验证）

新增独立 `Prisma8OidcLoginTransactionService`，沿用已验证的授权请求构造、State/浏览器绑定摘要、AES-256-GCM 与 State 摘要 AAD、五分钟有效期及进程内匿名限流规则。Prisma 8 参数化事务负责创建、带行锁的一次性消费和有界过期清理；消费提交后才解密并返回 PKCE verifier，保持异常事务已消费的拒绝语义。仅允许本机隔离库和随机专用测试 Issuer；清理限定该 Issuer，不接管原服务全局过期清理，不注册正式 Provider、路由或真实身份提供方联调。正式 Prisma 7 登录事务、认证与工程安全边界不变。

### Prisma 8 工程 ACL Guard 候选（隔离验证）

现有工程创建事务已迁移三项创建者基础 ACL，工程版本、查询及发布仓储的锁内授权复核亦已有独立候选。本批补齐剩余正式 ScadaProjectGuard 的前置权限查询：独立 Prisma8ScadaProjectGuard 复用同一权限元数据、可信主体、hasProjectPermission 和固定安全审计原因码，在隔离库 ReadCommitted 事务内按租户、工程、主体查询完整显式权限集合，不执行 DML。无权限与不存在统一拒绝；数据库不可用时仅候选返回固定脱敏 503。Guard 不是会话认证或锁内授权的替代，不将一次通过结果缓存为持续有效授权。不新增管理员特权、授权/撤权管理接口或回滚执行入口，不注册生产 Provider。

### Prisma 8 迁移接管前只读预检（隔离候选）

现有 Prisma 7 迁移仍是唯一数据库变更来源。新增 [ADR-0072](adr/0072-prisma8-migration-adoption-review.md)（Proposed），明确原生 SQL 的三十六个 CHECK 与发布状态到最后事件的六字段外键不能由当前生成 Contract 完整表达；签名和迁移基线的生成、原生约束保留以及新库重放需要另行专项。新增独立只读预检按隔离连接、历史迁移校验和、标记、物理表列、命名约束、主外键、实际 ACL 白名单、非主键索引和中文注释核验目录，输出定义指纹及 REVIEW_REQUIRED，不改变任何数据库或运行时配置。

## 2026-11-27 · 数据库全新安装路线

[ADR-0073](adr/0073-prisma8-fresh-install.md) 取代旧迁移接管路线。实际本机基础设施为 PostgreSQL 19.0、Redis 8.12.0 与 Keycloak 26.8.2；Prisma 8 CLI 与 Provider 固定 RC，原生 PSL 与完整中文注释直接建立新库。Keycloak 与业务库为同一 PostgreSQL 实例中的独立逻辑库。过渡期一键启动不启动正式应用、不执行旧迁移；先完成原生首次安装及验证，再将正式 NestJS 数据访问 Provider 与运行链切换。新开发库初始化不代表正式部署迁移策略完成。

### 原生全新安装实际完成与正式运行时切换前置

PR #241 已完成真实 PostgreSQL 19 首次初始化及独立严格校验（详见 ADR-0073 与 VALIDATION）；新业务库不再允许重复首次初始化或执行旧迁移。

下一批先核对现有 Prisma 8 候选与真实原生生成物的类型兼容性，再切换正式注入。新增固定只读运行时评审入口：重新官方发射并核对存储、声明和中文注释，复用已评审的关系差异（末次发布事件六字段关联、无反向导航），保持历史标识门禁；用已安装 TypeScript 分别对旧生成物及内存替换的全新 JSON/声明进行完整服务端类型检查，不改写旧 Git 生成物。通过后复用现有本机 Docker 身份、严格 db verify 与注释核验，Prisma 8 使用全新原生契约及同一调用方 pg.Client；在查询前后核对真实集群、业务库角色、public Schema 与事务默认只读设置，只查询随机不存在的租户/工程联合键，要求 null，按顺序关闭客户端与连接，失败脱敏且不返回成功。无 DML、DDL、签名、迁移或业务值输出，不注册正式 NestJS Provider，不扩大既有隔离写入候选范围。只有评审通过才进入正式 Provider 与仓储装配阶段；真实应用启动、写入、事务、双框架及生产部署仍须分别验收。

### 原生数据库提供方（独立装配候选）

实现独立 Prisma8Service 与 Prisma8DatabaseModule，原生 PSL 离线发射到 src/generated/prisma8-runtime，固定版本、存储指纹、声明和注释门禁沿用全新安装入口；旧 Prisma 7 客户端及旧 Prisma 8 候选生成物暂保留，禁止互相覆盖。原生生成纳入服务端 db:generate 及构建/启动依赖，Git、Docker 上下文及共享 Format/Lint、中文扫描仅排除新增的精确生成路径。Provider 由 Nest 管理一个进程内连接池，初始仅支持本机 adui_scada:15432 固定开发边界，拒绝生产环境默认配置、远程/Keycloak/历史库、额外连接参数；启动查询核验实际数据库、角色、Schema、PostgreSQL 19、只读设置、集群标识及 app 原生标记 core_hash，不能把官方运行时的 marker 告警当作硬门禁。随后以实际原生 ORM 查询随机不存在工程联合键，再复核连接；启动失败或关闭期间拒绝暴露客户端，按顺序释放运行时和调用方连接池，保留脱敏失败阶段。单独只读烟测复用既有严格结构、注释和本机 Docker 集群身份核验，使用编译后的 Nest TestingModule 实际装配 Provider，配置只读且传入真实集群标识，确认启动、同一提供方客户端、关闭后拒绝访问。当前不导入正式身份或工程 HTTP 模块、不改变旧业务仓储隔离门禁；providerSwitched=false。正式生产角色及容器内连接策略、业务写事务、实际 Docker 构建和完整应用切换另行验收。

### 原生业务授权查询装配

将正式 OIDC 回调的已验签外部身份预绑定查询与工程 Guard 的前置 ACL 查询从具体 Prisma 客户端抽离为 AuthorizationReadStore，保留旧模块显式 Prisma 7 过渡绑定及已有联合键、权限投影、会话签发、HTTP 与锁内授权语义。新增 Prisma8AuthorizationModule，仅导入已验收 Prisma8DatabaseModule，使用新原生生成 Contract 实现相同端口，不复制连接池，不使用旧隔离候选或将隔离库写入门禁改为业务库。身份只查询既有活跃映射，不自动注册；完整权限集合仍由 hasProjectPermission 按可信租户、主体、工程及操作判定，非法标识查询前拒绝，固定主体副本，数据库异常固定 503，不记录授权成功。原生仓储使用 Prisma8Service.readTransaction 及新 readPrisma8Transaction，在同一 ReadCommitted 事务前后核验实际数据库、角色、Schema、PG19、集群标识、原生 marker core_hash、配置与实际只读状态及非恢复模式；只有查询及边界复核均成功才返回结果。读仓储只包含 SELECT/ORM 查询；真实烟测强制 PostgreSQL 默认及事务只读，正常可写配置只核验模式一致，不宣称所有未来业务事务都强制只读。扩展原有真实 Provider 烟测：实际 Nest 装配原生端口及正式 ScadaProjectGuard，以随机不存在的身份及租户/工程联合键核验空映射、空授权、固定 404 与 permission_denied 审计，不打印凭据或业务行，不写业务数据、不挂载 HTTP 根模块。当前正式 HTTP 根模块仍明确使用旧过渡绑定，providerSwitched=false；会话及 OIDC 事务、工程版本和发布写事务统一切换后再启动原生正式应用，禁止混合两代数据库运行。

### 原生身份会话与 OIDC 事务候选装配

新增共享 Prisma8AuthTransactionPort、Prisma8SessionOperations 与 Prisma8OidcLoginOperations；共享层仅使用参数化 raw/query/execute，历史候选保持原构造签名、隔离库名、只读模式、隔离级别、专用随机测试 Issuer 及旧清理定时器门禁，独立原生实现通过 Prisma8Service.readTransaction/writeTransaction 接入新生成 Contract。原生写事务明确拒绝只读配置，在同一 ReadCommitted 事务业务执行前后复核真实业务库、角色、Schema、PG19、集群标识（配置时严格比对）、原生 marker core_hash、可写模式及非恢复状态，后置校验抛错依 SDK 事务约定回滚。保留会话十秒/OIDC 五秒事务超时、主体共享锁与独立摘要、租户主体会话精确撤销、State/浏览器绑定摘要、PKCE S256、AES-GCM、Nonce、一次性 FOR UPDATE 加条件更新和按 Issuer 的 128 条有界清理。原生身份模块仅绑定现有会话及 OIDC 服务令牌、共享授权模块与原生数据库，不挂 HTTP 路由，不导入旧数据库模块；旧正式根模块不变。只读烟测覆盖随机不存在会话、Bearer/Cookie 拒绝、会话签发撤销与 OIDC 创建消费清理的拒绝，使用内存合成 OIDC 配置和禁止网络访问的发现替身；原生模块暂不启动清理定时器，正式根模块切换后另行验收。

共享操作层不依赖关系映射，历史与当前原生 Contract 使用相同 PostgreSQL codec 类型，固定 RC 完整编译须实际复验。正式 NestJS 根模块、工程持久化和部署仍未切换，不能将模拟事务结果视为生产运行。

### 原生工程查询仓储候选

将已实现的历史 Prisma 8 工程查询候选五项业务逻辑抽出 Prisma8ProjectQueryOperations，历史构造签名、隔离库名、读已提交且非只读事务门禁不变。原生 Prisma8RuntimeProjectQueryStore 和独立 Prisma8ProjectQueryModule 仅使用已验收 Prisma8Service/Prisma8DatabaseModule，不增加连接池、控制器或正式根模块。将 E-158 已验收的参数化文本适配器移至数据库公共层 Prisma8TextTransaction，分别使用历史与原生强类型 SDK 事务构造计划，增加 BigInt 参数支持并保留身份适配器原错误文案；工程端口仅暴露 queryText 与完整 ACL 投影，不暴露 executeCount。

五条业务 SQL 模板逐字比较一致，保留租户/主体/工程联合条件、工程 ID 升序及稳定游标、历史修订号 BigInt 倒序分页、最多 100 条、轻量摘要与原 SHA-256/元数据完整性、发布预检 head 一致性。详情、历史列表、指定快照及发布预检必须先取得同一工程共享锁，再查询完整权限集合并使用既有纯策略复核，拒绝未知权限；不得把前置 Guard 当成锁内授权。原生列表允许严格只读，四项锁内查询要求非只读事务配置（PostgreSQL 不允许 READ ONLY 执行 FOR SHARE），在取得事务前调用现有 assertWritable 拒绝，不通过无锁替代、自动改变连接模式或 DML 绕过；正常非只读模式仅执行 SELECT/ORM 查询，统一由 readTransaction 在同一 ReadCommitted 事务前后核验真实身份与标记，超时十秒。

正式工程 API 与旧 ProjectPersistenceModule 保持不变，原生查询模块只在独立烟测装配。正式根模块统一切换、真实有权读取、锁并发和写入事务仍须分别验收。

### 全新原生工程读写仓储

Prisma8ProjectPersistenceModule 取代独立查询模块，工程仓储 Prisma8RuntimeProjectVersionStore 继承已验收的原生五项查询并通过 Prisma8Service.writeTransaction 实现创建和 CAS 追加。只面向全新原生 Contract，不新增旧数据适配器。正式 HTTP 根模块仍待原生发布事务及其他依赖齐备后统一切换，禁止混合两代连接。

### 全新原生工程发布与回滚仓储

新增 Prisma8RuntimeProjectReleaseStore，统一由 Prisma8ProjectPersistenceModule 与工程读写仓储共用 Prisma8Service，直接采用原生 Contract 的 readTransaction/writeTransaction；严格只读时三个需行锁入口均提前拒绝。当前发布读取不读取编辑 head；发布按现有双 CAS 与幂等契约；内部回滚独立 release:rollback ACL、正发布代次、仅限同租户工程较早 PUBLISH 事件证明的目标快照，不依赖或更改编辑 head。锁内复核会话、活动主体、完整 ACL、指针、目标摘要和安全门禁；幂等按租户/工程/主体/动作/UUID v4 作用域，复核语义摘要、目标和原代次。同一目标的新请求拒绝；原同键同语义重放复用原事件。事件及指针 CAS 使用统一原生写事务并回读一致性，固定安全门禁始终拒绝新发布/回滚且不提供可注入放行参数。 依 ADR-0069 和 ADR-0073，不创建新连接池、不为旧数据接管增加适配。正式 HTTP 根模块暂未切换；回滚仅为内部仓储能力，双框架 API 契约和生产准入另行验收。

### 正式 NestJS 根模块使用唯一原生提供方

正式 OidcEnabledAppModule 仍经 ProjectApiModule 导入 ScadaIdentityModule 与 ProjectPersistenceModule，二者直接复用已验收的 Prisma8IdentityModule、Prisma8AuthorizationModule、Prisma8ProjectPersistenceModule，共用唯一 Prisma8DatabaseModule/Prisma8Service。身份模块通过重新导出原生模块提供会话、授权及可信 OIDC 配置，保留现有 Controller、Guard、CSRF、审计和授权码兑换；工程控制器既有两个类令牌暂以 useExisting 指向同一原生版本/发布仓储实例，不实例化旧 Prisma 7 仓储，不增加旧库兼容适配。默认 AppModule 仍无数据库、身份或工程 API；OIDC 启用的正式应用代码已切换，保持本机非生产连接白名单，实际新根模块验收待完成。正式可写模式恢复当前 Issuer 每 30 秒、最多 128 条过期 OIDC 登录事务清理，启动幂等、关闭清理定时器并等待正在执行的任务；严格只读模式禁用调度。发布/回滚生产安全门禁不变，回滚仍无公开 HTTP 路由，不增加工业设备操作。

新增两项原生 OIDC 清理生命周期测试及两项正式根模块 HTTP E2E，现有九项模块装配断言更新为实际原生路径；HTTP 工程 Mock 改为直接授权读取端口，不再借用旧 Prisma 7 Mock ORM。真实 Provider 烟测编译实际 OidcEnabledAppModule，覆盖两个正式 Controller、唯一原生服务、旧 DatabaseModule/PrismaService 未注册、两个工程令牌与原生实例相同及原生授权/会话绑定。烟测仅对进程模块导入临时设置同步静默日志并恢复原环境值，强制真实业务库严格只读且禁止 IdP 网络发现，不监听 HTTP 端口，不启动过期清理。成功后由探针本身返回 nativeRootAssemblyVerified、singleNativeProviderVerified、legacyProviderAbsent、providerSwitched=true；独立 runtime-review 不验证根模块，不能代替本烟测。 连接白名单和固定安全门禁属于正式约束，不因装配切换而放宽；Docker 容器网络、生产连接及真实写入仍待独立验收。

### 本机 Docker 七服务与原生只读验收边界

恢复唯一 adui-scada Compose 七服务一键启动，新增 docker:infra 保留三服务基础设施入口。docker:up 先准备本机随机凭据与证书、验证 Compose 和固定本机 Linux Docker Desktop 命名管道，等待基础设施，再执行已有 Prisma 8 --status 官方严格结构/标记及真实中文注释只读验证；只在成功后构建并启动 server、demo、web-react、web-vue，等待应用服务运行。容器内显式探针经 server 的 lab 网络访问固定 postgres:5432/adui_scada，必须严格只读且与宿主验证的 PostgreSQL 集群 systemIdentifier 一致；复用正式原生根模块全部只读核验与关闭流程。凭据从现有 Git 忽略的随机秘密文件读取，仅经 docker exec -T 标准输入传给一次性探针，不进入服务环境、命令行或报告。两端 Web 探针验证容器网络内静态入口、/api/health、/demo/project、/demo/events 的响应状态及 SSE 内容类型、受保护工程路由保持 404。宿主默认连接白名单和正式数据库生产禁令保持不变。Docker HTTP Server 仍显式关闭 OIDC，不开放身份、工程或设备写入接口；Keycloak 本轮仅验证容器启动，不验证真实登录、JWKS、HTTPS 回调、Cookie 或双端浏览器渲染。不存在数据库自动初始化、迁移、清卷、失败回退、旧库接管或自动授权。 宿主现有正式 OIDC 业务根模块不变；容器当前 HTTP 服务与一次性数据库探针生命周期独立。

### Docker 双端 HTTPS 传输候选（ADR-0066）

React/Vue 的 Nginx 共享单一配置，容器 8080 保留匿名 HTTP，8443 提供 TLS 1.2/1.3；宿主分别默认 18080/18081 和 18480/18481，全部仅绑定 127.0.0.1。复用既有 mkcert 叶证书与私钥的只读文件挂载，不共享凭据目录或根私钥。容器上游仍为固定 server/demo HTTP，所有 /api/ 除健康检查外均拒绝；不为 HTTPS 提前启用身份、工程 API 或业务数据库写入。原生严格只读与容器 HTTP 探针之后增加宿主可信 CA、IP SAN 与固定六路径响应检查，失败关闭并保留现场。真实认证部署仍需独立完成 Issuer、容器网络 TLS 信任、正式原生连接和双端回调/Cookie/CSRF 联调。

### Docker Keycloak 双视角可信网络候选（ADR-0065 / ADR-0066）

宿主与 server 容器访问同一公开 Issuer，但连接地址不同：前者为 127.0.0.1 的固定发布端口，后者为现有 lab 网络中的 keycloak:8443。两个一次性探针都用现有 mkcert 公开根证书做证书链验证，显式校验公开回环 IP 的证书身份，保留公开 Host，禁止重定向；仅访问固定 Realm 的 Discovery 与 JWKS，不发送秘密、不读写业务数据库。公开元数据必需能力及端点严格校验，RS256 公钥按 kid 与解析后的 SPKI 计算有序集合指纹，再比较两个视角结果。该诊断不改变正式 openid-client 传输、BFF Cookie、CSRF、ACL、原生数据库连接和默认关闭的容器 OIDC。仅执行独立 docker:oidc:probe；原 docker:up 不强制依赖 IdP Discovery。后续正式网络适配须单独验收，不能据公开密钥匹配推断实际 Token 已验证。

### 正式 OIDC Docker 传输接入候选（ADR-0065）

在现有 Discovery 服务内按受信装配显式提供的公开 CA 选择固定 Docker Fetch，否则沿用既有通用 Fetch；当前不从环境或 HTTP 输入选择此模式。公开 Issuer 固定回环 IP、发布端口及 /realms/adui-scada，容器连接固定 keycloak:8443，Host 及证书身份仍为公开地址。只允许 Discovery/JWKS GET 和固定 Token 端点 Authorization Code + client_secret_basic POST，禁止其他授权类型、任意端点、重定向、Cookie/代理请求头、TLS 降级，限制请求体 16 KiB、响应体 256 KiB、10 秒请求及调用方取消。SDK 处理协议并显式启用 JWS 签名校验，元数据在 Docker 模式精确匹配 auth/token/certs。现有容器只读探针复用正式编译服务与 Fetch，宿主独立验证公钥一致性，旧镜像缺少正式客户端标志不予通过。Docker 应用 OIDC 仍关闭，未挂载 CA 或真实客户端秘密，不打开登录/工程 API，不改变数据库、身份映射或 ACL。

### Docker 常驻 NestJS 原生只读连接候选（ADR-0073）

现有 docker:up 严格验证宿主 PostgreSQL 19 库及完整契约后，才以现有随机凭据、systemIdentifier 和 storageHash 建立 .local/docker-runtime/server-database.json，目录独立于 Keycloak 证书挂载，文件仅 server 只读挂载，不进入镜像、服务环境或 Git。既有绑定必须匹配，拒绝自动更新或复位。Compose 明确 SCADA_DOCKER_DB_READONLY=true，要求 OIDC 和本机模拟 API 均关闭且禁止宿主连接 URL。DockerReadOnlyDatabaseAppModule 复用 AppModule 与唯一 Prisma8DatabaseModule；连接地址固定 postgres:5432/adui_scada，使用已验收只读事务、角色、集群、契约与关闭生命周期。GET /health/database 仅容器自身回环访问，实际调用常驻 Prisma8Service 的 readTransaction，成功仅返回 status=ok、mode=docker-readonly；异常返回固定 503，非回环 404。Compose 健康检查和独立烟测必须验证该接口，旧无数据库镜像不得通过。原 /health 与 Nginx 代理不变，公开认证及工程 API 继续 404。本地已有数据库角色与隔离网络保持不变，严格只读连接模式不等于 PostgreSQL 角色最小权限或生产 TLS 部署资格；业务写入、认证及生产部署均未开启。

### 2026-11-27 · 容器临时事务验收边界

当前常驻服务仍为 DockerReadOnlyDatabaseAppModule，生产 OIDC、工程路由和工业写入未开启。独立临时事务进程通过固定容器网络连接同一个已核验 adui_scada 业务库，使用仅用于该显式探针的可写配置和单连接池；启动、业务事务前后及连接关闭复用正式 Prisma8Service 边界。仅对本会话 pg_temp 固定临时关系执行创建、插入、更新和删除关系，跨事务验证提交后的夹具值和主动回滚后的原值；相同后端 PID、明确回滚异常、行数和清理均是成功条件。正式业务表、身份、ACL、工程、发布记录和原生契约不写入，未增加数据库、服务或权限。临时 DDL/DML 仍须维护者明确确认；本地开发角色本身并非生产最小权限角色，命令行确认是操作门禁而非身份认证。正式可写业务及真实认证必须独立验收，不能从临时表结果推断。

## 2026-12-02 · V0.4 独立只读采集候选边界

本地模拟 MVP 已合并 main。依 [ADR-0074](adr/0074-gateway-readonly-acquisition-contract.md)，独立 Gateway 复用共享 Core，只负责合成/受控只读采集、调度、质量和受控上行；NestJS 负责可信机器身份、租户工程映射、会话校验及平台分发，React/Vue 继续经同源平台 Runtime 读取。网关批次序列与平台 Tag 展示序列独立，平台时钟及来源证据不信任客户端自报，模拟来源不得当成现场证明。候选 apps/gateway 尚不存在，传输/机器认证及工业部署须按批评审；现有模拟、原生数据库、正式发布固定拒绝和工程 ACL 保持不变。

## 2026-12-02 · V0.4 A3 独立有限合成网关候选

依 [ADR-0074](adr/0074-gateway-readonly-acquisition-contract.md)，apps/gateway 已新增独立 Node CLI、本地只读合成驱动与串行三批输出；Core 共享契约对每批解析校验，外层显式标记 SIMULATION。固定实验 Tag 不关联真实工程或设备，不生成设备时间或可信来源证明。CLI 只写标准输出、不监听网络、不加载业务配置或数据库，正常完成自动退出。暂由根目录脚本与共享 Node TSConfig 管理，无新增依赖及锁文件变更。持续采集调度、失败关闭、机器认证、生产传输、平台投影和双框架联调仍待 A4 至 A8；发布安全门禁保持固定拒绝。

## 2026-12-02 · V0.4 A4 有界合成采集调度

依 [ADR-0074](adr/0074-gateway-readonly-acquisition-contract.md)，apps/gateway 的实际 CLI 使用 ScheduledGateway，保留三批默认诊断和显式持续模式；connect/read/emit/close 串行、有界超时、取消宽限及总重试预算。故障重连先确认旧操作结束及关闭成功，再从新会话完整快照开始；输出结果不确定时不重放。异步标准输出逐批等待回调，未释放资源时退出隔离进程。持续模式仍只使用固定合成驱动，A5 服务端传输、机器身份、受信映射、EOF 失效、平台投影尚未实施。真实工业协议、硬实时、Windows 信号与完整质量链待验收；正式发布固定拒绝。

## 2026-12-02 · V0.4 A5 私有管道与服务端模拟投影候选

依 [ADR-0074](adr/0074-gateway-readonly-acquisition-contract.md)，固定合成子进程经私有 stdout NDJSON 进入服务端 LocalGatewayReceiver，复用 Core 目录、A2 门禁与 TagStore，平台独立分配接收时间及序列；冻结快照/增量事件明确 SIMULATION、machineIdentityAuthenticated=false。原始帧大小、严格 UTF-8、会话撤销、固定作用域、EOF、读时过期及订阅上限构成局部隔离。独立 LocalGatewayLabModule 只注册提供方，不挂载默认业务模块、HTTP 路由或自动启动。有限进程接收实际验证通过；真实 NestJS 装配、持续监督、周期过期、只读 SSE、双端、机器登记及生产授权仍待验收。

## 2026-12-02 · V0.4 A6a 持续监督和只读 SSE 候选

依 [ADR-0074](adr/0074-gateway-readonly-acquisition-contract.md)，A6a 增加固定持续子进程监督、周期过期、确认退出后有界重启及固定回环 SSE/快照；共享作用域保持实验性质，完整 GatewayLabEvent 不丢弃真实采样时间和未认证机器标记。独立 NestJS 入口候选仅回环非生产显式启动，不导入业务根模块。A6b 再完成共享 Runtime 固定工程与双端联调；正式机器认证、ACL、工业协议和发布拒绝边界不变。

## 2026-12-02 · V0.4 A6b 隔离双端实验运行候选

固定实验入口仅通过非生产 Vite serve 的 gateway-lab 模式启用，React 127.0.0.1:4182、Vue 127.0.0.1:4183，以同源只读路径代理至 127.0.0.1:4181。仅匹配 tags/events 固定路径，禁止 WebSocket 代理、跨域许可及凭据转发；不加载业务 OIDC 代理配置。默认开发、生产构建、预览、桌面运行与原有模拟保持原入口。共享 Runtime 使用独立私有 TagStore 和固定 Schema 工程，不写入 Studio 草稿、正式发布、历史或报警，不连接设备。以上为本机实验边界，不是正式机器身份或租户 ACL。

## 2026-12-02 · V0.4 A7 正式运行的安全隔离评审

[网关发布安全准入评审](GATEWAY_RELEASE_ADMISSION_REVIEW.md) 确认当前仅有合成只读驱动、私有实验接收、独立回环 SSE 与隔离共享 Runtime。默认/业务根模块、正式发布仓储和已发布 Runtime 与 main 的 Blob 一致；正式读取只承认已发布指针和不可变快照，不回退至实验 Tag。生产机器身份、可信传输、服务端授权映射与防重放、发布快照及运行资源的证据绑定、真实工业只读与运维审批仍缺失。生产拒绝保持，A7 不更改架构接口和代码。

## 2026-12-03 · A9-04 通用多协议只读运行器候选

A9-04 按 ADR-0077 在 apps/gateway 内实现三层候选结构：

- 静态 Adapter Registry：只装配本地 synthetic 兼容驱动，以及 OPC UA 固定 local / docker profile；严格拒绝未知协议、额外字段、getter、任意端点和 NodeId。
- GatewayAcquisitionHost：只接受代码预先构造的固定来源集合，最多 16 个来源，并通过并发预算限制同时运行数；不提供动态注册、配置脚本或任意模块加载。
- GatewayAcquisitionRunner：每个来源独立拥有驱动实例、采集会话、批次序列、重试预算和输出回调；统一执行 connect / read / close、取消、超时、有限重试、关闭确认、隔离和串行背压。

运行器只输出通过 GatewayAcquisitionSession 门禁的 GatewayAcquisitionBatch。输出回调必须完成后才读取下一批，不建立无界队列；连接/读取失败仅在旧操作结束且 close 成功后重连，输出失败不自动重放，未确认资源进入隔离结果。

ScheduledGateway 作为兼容包装保留 A8 的 simulation 会话前缀、SIMULATION 外层记录、固定合成 Tag 目录、一次性运行和停止语义。OPC UA Docker 实验入口改由 Host + Runner + Registry 执行，仍使用固定 OPC UA profile、18 次读取、1100ms 间隔和原 SIMULATION / OPCUA 证据格式。

本阶段不改变 Core 采集契约，不加入协议原生字段，不连接 NestJS、数据库或平台可信上行。来源标识仅用于实验会话隔离，不构成机器身份或授权。ADR-0077 保持 Proposed；A9-05 Modbus TCP 已有候选实现但尚未完成 Windows 验收，A9-06 MQTT 尚未实现。

## 2026-12-03 · A9-04 Windows 首轮运行证据

维护者 Windows 已完成 A9-04 Gateway 82 项测试（80 通过、2 跳过）、Gateway 类型检查、OPC UA 真实协议 1/1、Docker Runner 静态测试 16/16、中文 498 文件、Markdown 105 份及 Git 差异检查。真实 Docker Engine 29.10.1 / Compose 5.8.1 internal 实验完成 18 次只读读取、72 个样本、GOOD/UNCERTAIN/BAD 覆盖、Gateway/Simulator 退出码 0 和容器/网络清理。Vite+ 仍有一条 unicorn(no-new-array) 警告，见 E-210；该警告已在后续分支提交中修复候选，但最新提交的零警告复验尚未取得。上述 Docker 证据属于修复前日志，不宣称新提交已重新运行 Docker。ADR-0077 继续 Proposed。

## 2026-12-03 · A9-04 最新 Windows 质量门禁关闭

维护者在 5909d499 对应工作区实测 Gateway 80/82（2 项跳过、0 失败）、Gateway TypeScript 通过、Vite+ 643 个文件格式正确且 469 个受检文件零警告/Lint/类型错误、105 份 Markdown 及 Git 差异检查通过。E-210 的 no-new-array 警告关闭。Docker 18 次读取/72 样本证据来自此前数组初始化修复前的 Windows 运行；最新提交只调整结果数组初始化和测试断言，本轮没有重跑 Docker。A9-04 核心与质量门禁通过，PR #268 保持 Draft。

## 2026-12-03 · A9-05 Modbus TCP 只读适配器候选实现

A9-05 复用 ADR-0077 的 Host / Runner / Registry，不修改 Core 采集契约。Registry 新增固定 Modbus local / docker profile；Driver 只连接 127.0.0.1:1502 或 Docker 服务名 modbus-simulator:1502，Unit ID 固定 1，不接受任意网络目标。

Driver 仅顺序读取 FC01–FC04，校验位响应填充、寄存器数量、UInt16 范围、质量码和固定实验量程；四个区域全部成功后才返回四项样本。液位原始值 0–1000 按 0.1 缩放，压力原始值 0–10000 按 0.01 缩放；液位质量由实验 Holding Register 1 映射，BAD 输出 null，所有 sourceTimestamp 固定 null。顺序读取避免同一客户端请求交错，完整样本只在所有读取成功后交付。

独立 apps/modbus-simulator 提供固定 ServerTCP：FC05/06/15/16 显式返回 Illegal Function；FC22/23 与其他未授权功能码由上游默认拒绝分支处理；非法地址返回 Illegal Data Address。固定版本 ServerTCP 忽略错误 Unit ID，不发送响应，客户端表现为超时。

Docker 使用独立 internal 网络、两个非 root 容器、只读根文件系统、临时 /tmp、无宿主机端口/卷/Docker Socket。Runner 复用 OPC UA 实验的本机 Docker Desktop 连接白名单，先核验 18 批/72 样本、质量覆盖和 sourceTimestamp=null，再清理容器及网络；失败保留现场。

当前为代码候选，Windows 冻结安装、真实本机 TCP、Gateway/Vite+、中文/文档及 Docker internal 实测均待维护者执行。ADR-0078 保持 Proposed；不接入 NestJS、数据库、Runtime 或可信上行，不连接真实 PLC/DCS，不开放设备写入。

## 2026-12-05 · MQTT 候选架构

A9-05 已完成 Modbus 本机非生产验收。MQTT 候选保持独立 Broker、发布端、Gateway，固定 Topic ACL、有限缓冲与共享 Runner/Host，Core、双端及生产安全边界不变。A9-06a 按 ADR-0079 声明固定 mqtt@5.17.0 候选；新增独立模拟发布端 Manifest，正式锁文件、冻结安装与供应链审阅待完成。尚无 Broker、发布程序或 MQTT Driver。联合模拟归 A9-06 后续子阶段；A9-07 按 ADR-0077 为生产可信身份及准入，另行授权。

## 2026-12-05 · A9-06a 验收与 MQTT 发布链候选

维护者 Windows 在 108af302 基础上使用 pnpm 12.23.0 正式重生锁文件（11 行新增、41 行删除）、通过供应链策略与冻结安装；`pnpm -r why tar` 仅解析 tar 8.1.2，真实归档专项 2/2（1119.3938ms），生产及全量审计均无已知漏洞。依赖目录 17 个清单/58 项 Catalog、共享配置 11 个消费端、中文文案 513 个文件、Prisma 8 离线契约生成（存储指纹不变，databaseAccessed=false）、CLI 4/4、Vite+ 482 个受检文件零警告错误、NestJS 构建、107 份 Markdown 与 Git 差异检查通过。维护者提交 70e74dfb3db8d6289592756ef732abf20e2636c9；按维护者授权，PR #270 已 Squash 合入 `feat/a9-multiprotocol-runner`（282aa65f815471f85d1f21efaf7a53ca3ccf08b8），合并树与验收 HEAD 一致。E-216 在上述范围内关闭；认证 S3、真实原生二进制加载和 Docker 过滤安装仍未实测，精确补丁继续保留并跟踪上游。

A9-06b1 新增固定 MQTT 5 遥测帧、独立 QoS 1 非 retained 发布端和 Mosquitto Broker 配置候选；仅使用固定本机/容器端点和实验身份，帧最大 2048 字节，连接/发布/关闭各 3 秒门限，单会话串行、断线停止，不自动重连。Broker 固定官方 2.1.4-alpine 多架构摘要，UID/GID 1883，口令仅由后续 Runner 生成并使用固定只读 secret 文件；启动强制 `/tmp`、`/mosquitto/data`、`/mosquitto/log` 为 tmpfs，禁止匿名、retained、持久化及跨角色 Topic 权限。未启用 Compose、Runner 或 Gateway MQTT Driver，未连接真实设备。镜像安全扫描/处置、容器启动及真实 MQTT 发布/订阅与 ACL 验收未完成，禁止将静态配置当作协议安全证据。

## 2026-12-05 · MQTT 镜像审核与消息权限边界

A9-06b1 已由维护者 Windows 复验关闭：模拟帧 4/4、发布生命周期 8/8、Vite+ 488 个受检文件零警告错误、中文 520 文件、文档 107 份及 Git 差异检查通过。PR #271 验收 HEAD e07a8ad2，授权 Squash 合入多协议分支 4ae4e2ca，合并树一致；E-217 关闭。A9-06b2a 仅准备固定镜像审核，未执行真实镜像扫描或启动。

Broker 镜像仍为 `eclipse-mosquitto:2.1.4-alpine@sha256:fa12172a051310efe5bcb7a6a11b77bd5faacb82cbacd7742aa758bf024fd8e4`。本批限定 Linux AMD64 平台清单 `sha256:339bc867f81aff6a22c106563858b2b52612b38e4aa783d8a8e018202168d984`。核对 [Docker Hub 对应平台清单](https://hub.docker.com/layers/library/eclipse-mosquitto/2/images/sha256-339bc867f81aff6a22c106563858b2b52612b38e4aa783d8a8e018202168d984) 的检索摘要，显示 8 项高危和 3 项中危提示，但未取得逐项实时 CVE 与修复版本。新审核脚本复用 Windows 本机 Docker Desktop 连接预检，检查引擎架构、固定 OCI/Docker 索引的唯一目标平台摘要，调用 [Docker Scout cves](https://docs.docker.com/reference/cli/docker/scout/cves/) 针对 registry:// 固定平台清单扫描，不按严重性、已修复状态或基础镜像筛除漏洞。退出 2 明确阻断，扫描器缺失、超时或其他失败同样阻断；退出 0 仅表示扫描器未报告已知漏洞，不代表自动准入。扫描可能联网读取公开镜像及缓存数据，不主动拉取到本地引擎、不构建或创建容器。实际目标平台报告仍需逐项审阅，不设置自动豁免。

固定版本 [acl_check.c](https://github.com/eclipse-mosquitto/mosquitto/blob/v2.1.4/plugins/acl-file/acl_check.c) 对订阅/取消订阅访问类型直接返回成功，实际消息读写权限另行核对。因此后续 MQTT ACL 验收必须同时取得授权订阅收到实际固定 Topic 遥测、越权发布被拒绝（不得以单纯超时代替明确的拒绝证据）、未授权订阅者在授权正向接收同时未获交付的证据；不能要求当前文件 ACL 插件必然返回拒绝 SUBACK，更不能把成功 SUBACK 当作授权消息可读的证明。客户端仍必须只订阅固定 Topic，不能把任意订阅开放为产品功能。若产品需 Broker 层强制拒绝任意订阅过滤器，另评审有此能力的策略或插件。上游 [LICENSE.txt](https://github.com/eclipse-mosquitto/mosquitto/blob/v2.1.4/LICENSE.txt) 标注 EPL-2.0 OR BSD-3-Clause（EPL 2.0 或 EDL 1.0）；目标镜像第三方软件许可证及实际 SBOM 仍待核查。

## 2026-12-05 · 多协议路线与实验 Broker 解耦

长期协议候选见 [工业协议接入路线](GATEWAY_PROTOCOL_ROADMAP.md)。厂商原生 SDK 类型的候选接入另见 [ADR-0082](adr/0082-focas-external-sdk-adapter.md) 和 [ADR-0083](adr/0083-opc-da-windows-bridge.md)。OPC DA 优先提议 Windows 独立 COM 采集桥，保留 DCOM 强化，Linux Docker 到 Windows 的跨宿主受控通信另行评审；不改变当前运行架构，未选定原生实现语言或新增依赖。维持静态 Registry、协议驱动与共享 Host/Runner；不改变 Core/Runtime/Server。Gateway 仅作为 MQTT 外部 Broker 订阅客户端，实验镜像不是生产部署依赖。本次保留扫描阻断，实验与生产分离，见 [风险评审](MQTT_LAB_IMAGE_RISK_REVIEW.md)。接收契约候选先脱离网络测试；真实连接、缓冲及统一调度仍未完成。

## 2026-12-05 · A9-06c3 MQTT 静态适配器装配候选

在既有静态 Registry 增加 MQTT 固定 local/docker profile，独立实验口令由受控装配调用方提供。内部 MQTT.js 单次订阅传输对接 MqttLabReceiveDriver，保留共享 ReadonlyGatewayDriver 与 Runner/Host，不改变 Core、Runtime 或业务服务。固定订阅、SDK 禁止自动重连与代理回退、双重关闭确认等细节见 [ADR-0079](adr/0079-mqtt-readonly-adapter-poc.md)。实际通信和 ACL 待 A9-06d；不开放任意网络目标、生产上行或设备写入。

## 2026-12-05 · A9-06d1 MQTT 实验采集候选

在现有 MQTT 静态 Registry 装配之上增加单来源实验入口、固定 Tag 目录与证据门禁，使用共享 Host/Runner 处理推送读取，不复制协议调度或修改 Core 公共契约。固定 18 批/72 样本、连续六步质量和值周期以及确认关闭均属模拟实验验收条件，不进入生产数据模型。入口使用固定 Docker profile 与独立秘密文件，仅输出 SIMULATION/MQTT JSON，不上行至业务服务；尚待独立 Docker 编排、实际 ACL、外部日志复核和启动准入。详见 [ADR-0079](adr/0079-mqtt-readonly-adapter-poc.md)。

## 2026-12-05 · A9-06d2a MQTT 独立验收候选

新增 Gateway 输出之外的独立日志复核器，使用发布端固定夹具重算采集证据；新增仅位于 MQTT 模拟器工作区的 ACL 探针核心，验证固定实验身份、协议拒绝码、同次授权交付与零越权接收观察。探针不进入共享生产 Driver 或平台数据面，不提供通用写入入口；测试通过替身验证逻辑，不改变既有风险登记、镜像启动准入、依赖或生产安全边界。后续真实 SDK 入口、独立容器编排、实际 ACL 和清理证据另行验收。

## 2026-12-05 · MQTT 隔离编排候选

独立 MQTT 实验网络分为 ACL 单次验证与三服务持续采集两个阶段，复用既有共享 Host/Runner 和 MQTT 模拟发布端，新增固定 ACL SDK 入口及外部证据复核。四个服务定义并不代表同时运行四个容器；未来受控 Runner 先完成 ACL 及退出验证再进入采集。固定秘密文件按角色最小授予，Gateway 镜像不复制模拟器源码。当前候选 Compose 明确拒绝启动 Broker，既有镜像风险/生产准入未调整，未新增启动命令。详见 [ADR-0079](adr/0079-mqtt-readonly-adapter-poc.md)。

## 2026-12-05 · MQTT 宿主预检候选

在现有隔离编排上增加独立只读本机 Docker 配置及项目标签资源预检，复用共享本机连接门禁，按固定 Compose 规范化模型校验实验网络、角色秘密路径、资源边界和拒绝启动入口。预检与网络联调、实际容器隔离及生产准入分离，不改变协议驱动、依赖、镜像或既有风险评审。详见 [ADR-0079](adr/0079-mqtt-readonly-adapter-poc.md)。

## 2026-12-05 · MQTT 实验会话核心候选

隔离实验的独立会话核心统一准入、只读预检、秘密文件租约、ACL 与采集两个阶段、外部证据和回收判断；不改变生产 Gateway、共享 Runner、协议或 Compose。真实 Docker 执行端口尚未装配，独立风险授权及运行时身份隔离验证仍为启动前置。

### 2026-12-05 · A9-06d2c2 Docker 运行时身份核验候选

新增内部 Docker 运行时命令层 `scripts/docker-mqtt-lab-runtime.mjs`，基于后续创建阶段提供的独立随机项目名、完整容器/镜像及网络 ID 台账，核对实际 inspect 的角色标签、名称、镜像、环境与命令、固定拒绝入口、非特权只读配置、资源限制、internal bridge 与角色秘密挂载；仅接受固定 Windows 路径或明确的 Desktop 主机挂载表示。命令不显示输出，查询及停止/删除各 30 秒、等待退出 60 秒、日志 64 KiB 上限。等待码和 inspect 退出状态交叉核对；发布端仅在 Gateway 正常退出后停止，ACL 探针正常退出后按 ID 移除。删除前核对归属、删除后按 ID 查询且复查项目标签容器/网络/卷为零；不删除未知对象、卷或镜像。会话核心仍负责协议证据校验和顺序门禁，尚未装配创建阶段或启动入口。

本批不调用真实 Docker；未核验固定 pnpm/Vite+、Windows NTFS ACL、Desktop 实际 Mounts/HostConfig 兼容性、镜像构建来源、资源创建台账或超时后 Engine 端状态。独立项目名尚未与现有固定 Compose/预检装配；30/60 秒仅是单次 CLI 期限，不是会话全局取消或 Engine 端终止证明。该模块只接受未来可信创建阶段提供的台账，不能将调用方传入 ID 当作创建归属的证明；不得提供用户输入台账或公开清理入口。现有 Broker 固定拒绝入口、22 项风险登记和生产准入不变，未启动 Broker，不重复扫描、不连接现场设备，PR #272 保持 Draft、Assignee adui-dev，不合并。

### A9-06d2c2 · MQTT 停止态资源准备候选

停止态准备端口复用固定 Compose 契约、Windows 本机 Docker 连接限制和运行时 inspect 核验。每次生成独立随机项目名，先检查项目标签和名称冲突、固定四个本地镜像身份，再使用独立路径环境文件核验实际 Compose 模型；只允许 create，不提供 start、up、build、pull 或公开清理 CLI。创建后的容器及网络按名称、标签、完整 ID 和镜像身份形成仅本次台账；部分失败仅尝试删除已确认且从未启动的资源。不改变生产网关或 Broker 固定拒绝入口。

### 2026-12-05 · A9-06e2 三协议联合隔离编排候选

六服务三 internal bridge，唯一联合 Gateway 连接三个网络并配置禁止 IPv4/IPv6 转发；普通 Compose 保留全部固定拒绝入口。复用既有五个本地镜像，仅新建联合 Gateway 目标；实际只读预检确认规范化模型及本地镜像身份，不作为真实启动或生产准入。详见 [ADR-0077](adr/0077-multiprotocol-gateway-adapter-architecture.md)。

## 2026-12-05 · A9-06e2b 联合停止态准备候选

A9-06e2a 的 Windows 实际镜像构建与只读预检已通过。停止态入口复用原固定拒绝态 Compose、已接受 Broker 镜像核查和 Windows NTFS 无效占位租约；先读取六个镜像身份、建立随机项目空基线、核验随机项目与秘密路径映射，再执行有限停止态 create。每角色检查容器 ID、镜像、名称、标签、只读用户及权限、资源预算、允许的网络集合、转发配置及角色秘密挂载。各 internal 网络仅接受本次对应角色成员；停止态尚未分配的容器 NetworkID 只接受空字符串或本次网络 ID，不等于实际运行时隔离通过。部分失败亦独立尝试回收已确认且从未启动的容器、无连接的归属网络及临时文件；未知或运行中对象保留，不强制删除。创建/查询 CLI 超时不能证明 Engine 端操作终止，下一次预检仍阻断具名残留。六个角色继续固定拒绝入口；不执行 build、pull、start、up，不生成真实凭据、不改变既有镜像风险接受与生产准入。

新增九项替身测试和独立显式确认入口；协作 Linux Node 22.16.0 完整替身专项 9/9（143.352565ms），三份 MJS 语法检查及 Linux CLI 拒绝退出 1 已实测；正式 Windows 质量链与实际停止态待验收。真实 ACL、54 批/216 样本联合采集、运行时隔离和故障恢复另行实施。

## 2026-12-05 · A9-06e2 验收关闭与 A9-06e3a 联合 ACL 单次实验候选

A9-06e3a 候选在已验收的联合准备/隔离/回收内部实现上增加独立 ACL 单次会话，原停止态入口继续固定拒绝；不改变原 Compose、六镜像、依赖、锁文件及 22 项固定 Broker 非生产风险接受。实际入口仅限 Windows 本机 Docker Desktop、精确单次参数 `--confirm-multiprotocol-acl`；重新核查已接受 Broker 镜像 ID、平台清单与联合预检，在生成真实一次性 NTFS 角色秘密前确认准入。独立临时覆盖只允许 Broker 固定入口、ACL 探针固定入口及 CMD；其余四角色仍保持拒绝入口。覆盖模型继续交给原严格规范化校验；仅执行停止态 create，不 build/pull/up；核对三网及六容器的完整身份、网络成员、角色秘密、资源限制、状态和实际镜像入口。复用原 MQTT 三份非秘密 Broker 配置 SHA-256 取证，失败禁止启动。仅按本次确切 ID 启动 Broker，非特权固定监听检查（单次 CLI 30 秒），重新核验资源集合与网络成员；随后仅启动 ACL 探针（等待上限 60 秒），交叉检查退出码、OOM 与外部 ACL 日志（固定拒绝码、授权交付、零越权交付和正常关闭）。探针正常退出、证据通过后精确删除，确认 Broker 为唯一运行角色，再正常停止 Broker、复查退出 0，最终按归属精确回收容器、无连接网络、证据、环境文件和临时秘密。部分失败只停止本次获准尝试启动的两个角色；未知、其他运行中或身份变化对象保留，不强制删除，不自动重试整个会话。CLI 限时不能证明 Engine 端全局取消。成功输出已核验 ACL 汇总及 Broker 退出码；Gateway、OPC UA/Modbus 模拟器和 MQTT 发布端均未启动，不代表运行中的三网隔离及实际 Gateway 转发状态已验证。真实联合采集必须在其自身同一会话内重新通过 ACL，不能复用本次凭据或把此次 ACL 成功当作跨会话启动准入。

## 2026-12-05 · A9-06e3a 实机验收关闭与 A9-06e3b 联合采集候选

A9-06e3b 新增独立 Windows 显式入口 `docker:multiprotocol:lab:run --confirm-multiprotocol-session`；保持原 Compose 默认拒绝、停止态及 ACL 独立入口不变，不改变六镜像、依赖、锁文件及固定 Broker 非生产风险接受。每次真实采集会话必须重新核查六镜像及 Broker 风险身份、建立随机项目及独立 NTFS 秘密、验证固定覆盖、停止态身份隔离及三份 Broker 文件哈希；先启动 Broker 并就绪，再实际 ACL 及探针退出、日志核验、移除。只有同一会话 ACL 门禁通过后，才按固定顺序启动 OPC UA 模拟器、Modbus TCP 模拟器、MQTT 发布端、Gateway。模拟器仅在本容器读取内核监听表核查固定端口，避免发送额外协议报文；运行中复核各角色网络成员及身份，Gateway 非特权只读检查 IPv4/IPv6 转发值均为 0。Gateway 最长等待 180 秒，必须正常退出且无 OOM，再独立核对完整原始日志。三组每组十八批及一个来源汇总，末尾唯一联合汇总，共 58 条紧凑 JSON，严格长度、顺序、字段、固定协议、独立会话及十二 Tag，复用三个既有单协议校验器逐批校验并与全部汇总交叉核对，拒绝重复键、额外日志、丢批、错误计数、非成功状态及不一致证据。随后按发布端、Modbus、OPC UA、Broker 顺序停止并验证正常退出；失败时先尝试回收 Gateway，再处理本次已获准启动的其他角色，不接管未知资源或强制删除，保留原阶段及回收失败诊断。最终成功才输出 MULTIPROTOCOL_SESSION_PASS、三来源/54 批/216 样本/12 Tag/3 会话、运行时转发及网络成员核验、ACL、各退出码、资源及秘密回收。运行时快照并非连续隔离监测或真实跨网络故障注入，A9-06e3c 另行验证。不能连接现场设备或开放生产准入。

## 2026-12-05 · A9-06e3b E-224 关闭与 E-225 证据通道隔离候选

E-225 候选修复已确认的输出通道设计缺陷：联合 Gateway 原先使用 fd 1 写入结构化证据，同一进程普通 stdout（含第三方诊断及直接写 fd 1）也进入 Docker 证据流，严格行数校验因此存在真实污染路径。本轮仅修改联合镜像 CMD 为固定 `/bin/sh apps/gateway/src/multiprotocol-lab-entry.sh --confirm-multiprotocol-lab`。脚本要求唯一固定确认参数，不接收任意命令或用户输入，按 POSIX 顺序 `3>&1 1>&2` 先将原始容器 stdout 复制为专用证据 fd 3，再将普通 stdout 重定向至 stderr；`exec` 保持进程、退出码和信号传递，不增加常驻监督进程。联合 Gateway 的完整记录写入仅由 fd 1 改为 fd 3，保留全部原有采样、输出及退出语义；其他协议镜像、SDK、依赖、锁文件、原 Compose 和 Broker 22 项固定风险范围不变。预检镜像 Cmd 与实际覆盖入口使用新固定命令，旧直启 Node 的联合 Gateway 镜像拒绝；实际资源快照进一步要求每个容器 Config.Tty=false，防止 stdout/stderr 合流。Docker CLI 官方 logs.go 非 TTY 分流实现（https://github.com/docker/cli/blob/master/cli/command/container/logs.go）与现有宿主 run 的独立 stdout/stderr 管道一致；当前未确认本机 Docker CLI 固定版本实现，必须以新镜像实机验收为准。宿主证据校验器不变，仍要求恰有 58 行、54 批、216 样本、12 Tag、3 会话，不跳过未知行或放宽任何安全、正常退出、回收门禁。

## 2026-12-07 · A9-06e3b 实机验收关闭与 A9-06e3c1 独立连接故障证据候选

A9-06e3c1 只实施连接故障证据候选，不接通真实 Docker 故障注入。正常联合采集入口、原 58 行契约、54 批/216 样本、退出码语义、隔离与 ACL 门禁均保持不变。`createMultiprotocolLab().finish` 增加可选内部预期故障来源参数及独立 `faultRecords`，默认不输出部分成功记录；仅当预期固定来源 opcua/modbus/mqtt 在首批前 CONNECT_FAILED 或 CONNECT_TIMEOUT、零批零样本、未接受非法批次、CLOSED、无隔离、零重试、无取消、另两个来源均正常完成 18 批/72 样本、全部结果身份和数量一致时，生成健康来源的两个原格式来源组及唯一 SIMULATION/MULTIPROTOCOL_FAULT 汇总。故障契约版本 1，场景 CONNECT_FAILURE，故障来源必须由调用端独立指定；联合状态保持 FAILED，故障来源为 FAILED，两个健康来源 PASS。共 39 行（36 批、两个来源汇总、一个故障联合汇总）、144 样本、8 个健康 Tag、2 个健康会话；BAD 样本仍属于符合质量契约的采集证据，不称全部 GOOD。错源、无故障、多源故障、取消、读失败、部分批次、异常退出语义、关闭不确认和重试均不得产生专项通过证据。原 `records` 仍仅在正常完整成功时保留，正常 CLI 不读取新增 faultRecords。

宿主 `validateMultiprotocolFaultEvidence(output, expectedFaultSource)` 独立校验固定预期来源、39 行、字节上限、紧凑 JSON 和重复键；健康来源复用原单协议逐批校验、会话前缀/UUID、Tag 隔离和来源汇总核验（从正常校验器提取共用内部函数，保留正常拒绝逻辑），严格对比完整故障汇总、故障状态/代码/零批/零样本/空质量/关闭/隔离/重试。正常和故障校验器相互拒绝对方输出，未知异常按原规则脱敏。不新增真实网络目标、写入能力、凭据、Compose 入口、镜像 CMD 或依赖；当前证据只证明日志内容一致，不证明故障动作或真实进程退出。A9-06e3c2 须再接入固定 Windows 本机故障入口、同会话 ACL、独立故障动作/退出码/网络/资源与秘密回收实机证据；不能将日志中的失败声明当作故障注入完成。采集中途断线和恢复另行开发。

## 2026-12-07 · A9-06e3c1 验收关闭与 A9-06e3c2 连接故障会话候选

维护者 Windows 从 f05fd92e 快进至 622df4e0：Gateway 联合装配 12/12（291.1659ms）、外部证据 16/16（224.5747ms），累计 28/28，零失败、取消、跳过。Core 构建、Gateway 类型、中文 577 文件、Vite+ 725 个格式文件及 542 个受检文件零警告错误、109 份 Markdown、Git 差异通过。七文件格式提交 b9a8a020b95ef10c186dad374e6d372ac743413f 已推送并核实。A9-06e3c1 按增量证据关闭，不代表真实故障注入已通过。

A9-06e3c2 增加独立 Windows 固定确认入口 `docker:multiprotocol:lab:fault`，逐次选择 opcua/modbus/mqtt；不接受任意地址、容器、命令或外部台账。沿用六镜像预检、随机项目、独立 NTFS 凭据、固定风险准入、三份 Broker 配置取证、同会话 ACL、探针移除和运行时隔离。OPC UA/Modbus TCP 启动并核验监听后，在 Gateway 启动前正常停止选定模拟器；MQTT 在 ACL 通过后正常停止已就绪 Broker，发布端保持未启动（退出码 null，不伪报 0）。独立核对本次精确容器 ID、停止/正常退出、无 OOM、后续快照无活动网络成员；不修改网络、权限、现场设备或生产服务。Gateway 镜像默认 CMD 保持正常，故障会话仅覆盖固定确认参数。Gateway 使用既有 fd 3 输出独立 39 行、36 批/144 样本/8 Tag/2 会话，联合状态 FAILED；有完整预期故障证据时退出 1，故障模式其他异常或取消退出 2；正常入口保持 58 行及原退出语义。宿主独立核对退出码、实际停止动作、故障证据、健康来源、运行中双栈转发、退出及资源/秘密回收；仅全部通过才输出 MULTIPROTOCOL_CONNECT_FAULT_PASS、进程退出 0。禁止直接 Compose up、自动重试、拉取或构建、未知资源接管和强制回收。该专项模拟目标服务在建立连接前不可用，不证明采集中途断线、重连恢复或生产准入。

## 2026-12-07 · A9-06e3c2 实机关闭与 A9-06e3c3a 中途读故障证据候选

维护者 Windows 从 b9a8a020 快进至 37bc8299：联合预检 11/11、生命周期 30/30、外部证据 16/16，累计 57/57，零失败、取消、跳过；Core 构建、Gateway 类型、共享配置 11 个 TSConfig 消费端、中文 578 文件、Vite+ 726 个格式文件/543 个受检文件零警告错误、Markdown 109 份、Git 差异检查通过。四文件格式提交 d6e433189d89eed524ade137fc0633393ff68b2b 已推送并核对远端。固定目标联合 Gateway 镜像实际重新构建成功（22/22，59.7 秒），其余镜像复用。OPC UA、Modbus TCP、MQTT 三次连接故障实验分别返回 MULTIPROTOCOL_CONNECT_FAULT_PASS，宿主退出 0、Gateway 退出 1、故障来源 CONNECT_FAILED 且零批，其余两来源各 18 批/72 样本；每次 36 批/144 样本/8 Tag/2 会话，同次 ACL、探针移除、运行时隔离及转发、故障服务正常停止、资源/秘密回收均确认。MQTT 发布端未启动、退出码 null。A9-06e3c2 与 E-226 的正式配置检查待复验项按证据关闭；未独立重跑 E-226 非法配置变体，不将配置正常通过等同于新的负向测试。

A9-06e3c3a 仅实现内部 READ_FAILURE 证据契约，不接通真实故障 CLI、宿主故障动作或新的 Docker 启动权限。Gateway finish 显式选择场景，既有 CONNECT_FAILURE 默认及正常采集契约不变；指定故障来源必须已有一至十七个连续合法实际交付批次、READ_FAILED 或 READ_TIMEOUT、CLOSED、零重试、未隔离、无取消，交付数与前缀一致，另外两来源各完整十八批。独立故障汇总按固定来源顺序输出，保留部分来源的原始批次和独立 FAILED 来源汇总，末尾联合状态 FAILED、faultContractVersion=1、scenario=READ_FAILURE；若前缀为 n 批，总数 36+n 批、144+4n 样本、12 个已观测 Tag、3 个已建立会话、40+n 行（41 至 57）。不将故障来源的历史前缀视为当前健康值。零批、十八批、无故障、错源、重复/非法样本、取消、关闭不确认、多源故障或重试均拒绝专项证据。宿主独立 validateMultiprotocolReadFaultEvidence 由调用端指定来源并复核完整紧凑 JSON、字段、行数、独立 Tag/会话及全量汇总；三个单协议校验器共用原逐批规则，正常公开入口仍严格要求十八批及成功汇总；独立前缀入口仅接受一至十七批而不报告正常完成，OPC UA 源时间、Modbus 值域及 MQTT 六步周期不降级。正常、连接故障和中途读故障契约互相拒绝。

Windows 增量：同步后执行 `pnpm run build:core && node --test apps/gateway/test/multiprotocol-lab.cases.mjs && pnpm run test:multiprotocol:docker:evidence && pnpm run test:mqtt:logs && pnpm run typecheck:gateway && pnpm run messages:check && vp check --fix && vp check && pnpm run docs:check && git diff --check`；预期 Gateway 16/16、外部证据 21/21，MQTT 原日志专项按现有用例通过，Vite+ 零警告错误。本批不重建镜像、不重跑已通过的 Docker 连接故障。后续 A9-06e3c3b 须以运行中已核验真实批次作为注入前置条件，独立记录故障动作及退出、确认健康来源在故障后继续采集，并完成同会话 ACL、网络隔离及回收；不能以固定睡眠、部分日志或 READ_FAILED 单独证明真实断线。原 Compose、依赖、锁文件、22 项固定非生产 Broker 风险接受、正式生产准入和设备只读边界保持不变。PR #272 保持 Draft、Assignee adui-dev、不合并。

## 2026-12-07 · A9-06e3c3a 验收关闭与 A9-06e3c3b1 运行中时序证据候选

维护者 Windows 从 d6e43318 快进至 ff73ca18：Gateway 联合装配 16/16（184.1727ms）、联合外部证据 21/21（184.1798ms）、MQTT 外部证据 9/9（78.6775ms），累计 46/46，零失败、取消、跳过；Core 构建、Gateway 正式 TypeScript、中文 578 个文件、Vite+ 726 个格式文件及 543 个受检文件零警告/Lint/类型错误、Markdown 109 份和 Git 差异检查通过。两文件纯格式提交 ecce8dc1048c3be368c3d30f12404fc543e0b82f 已推送并核对远端。A9-06e3c3a 正式验收关闭；本轮无真实中途断线实验。

A9-06e3c3b1 新增独立运行中时序证据候选。联合 Gateway 固定 Linux 启动脚本新增三个内部 read-fault 确认参数；正常与连接故障路径保持原 58/39 行及退出语义，默认 CMD、原 Compose 拒绝、Windows 启动入口及生产准入不变。仅 READ_FAILURE 模式将现有已校验来源 emit 包装为等待实时输出的 sink，通过 fd 3 序列化 MULTIPROTOCOL_PROGRESS 记录。写入队列最多四项（三来源各一采样及一个动作标记），全局最多 54 批，每行最多 4096 UTF-8 字节，拒绝取消、重复标记、写入异常、超量及封存后写入。仅在采集运行中接受固定 SIGUSR2，生成唯一 HOST_ACTION_ACK 表示收到宿主动作通知，不等于故障已实际发生；缺少通知或通道失败不得输出完整终态。独立保留原 READ_FAILURE 分组终态（41 至 57 行）；实时加终态最多 111 行，避免跨来源异步写入交错。

宿主 validateMultiprotocolProgressPrefix 在动作前独立复用三个已验收单协议前缀校验器，逐来源必须已确认至少一批且不超过十六批；空日志或未齐返回 ready=false，超窗、错误会话、重复键、额外日志及非法前缀拒绝。validateMultiprotocolReadFaultTimeline 要求动作前快照是最终日志的精确前缀、唯一通知晚于快照、实时记录与最终独立复核的批次逐字一致、健康来源各至少两条标记后连续批次。每个健康来源扣除第一条可能已经在途的读取，只计保守确认的后续 Gateway 读取；不声称所有 MQTT 记录均为标记后由网络新发布的帧，不将故障来源前缀视为健康实时值。动作通知本身不能代替实际停止动作、网络与退出证据。

## 2026-12-07 · A9-06e3c3b1 验收关闭与 A9-06e3c3b2 真实中途故障编排候选

维护者 Windows 从 ecce8dc1 快进至 e14a4e94：Gateway 联合装配 21/21（180.5267ms）、联合外部证据 26/26（194.2821ms）、联合预检 11/11（82.7411ms），累计 58/58，零失败、取消、跳过；Core 构建、Gateway 正式 TypeScript、中文 580 个文件、Vite+ 728 个格式文件及 545 个受检文件零警告/Lint/类型错误、Markdown 109 份及 Git 差异检查通过。三文件纯格式提交 fa9ff5b0695edfb3a3c119cc6c6ca534d659d858 已推送并核对远端。A9-06e3c3b1 与 E-227 按实际增量证据关闭，不代表真实中途断线已通过。

A9-06e3c3b2 新增独立 Windows 固定入口 `docker:multiprotocol:lab:read-fault`，只接受三个 `--confirm-multiprotocol-read-fault-` 固定来源参数，不接受任意容器、命令、地址或外部台账，不进入 ready。复用既有 Windows 本机 Docker Desktop Linux 命名管道、固定六镜像与 Broker 22 项非生产风险接受、随机项目/独立秘密、同会话 ACL、探针移除、停止态及运行态容器网络/转发核验，三模拟角色全部启动。仅中途故障的固定覆盖切换 Gateway 内部 read-fault 参数，原正常/连接故障入口、Compose 默认拒绝、镜像默认 CMD、依赖和锁文件保持不变。宿主通过专用 stdout `container logs` 累积采样快照，单调时钟最多等待 12 秒、每次查询不超过 3 秒、200ms 轮询仅用于等待证据；不是固定睡眠注入。每次快照必须完整行并严格追加，复用三来源前缀校验；三来源均至少一批且各不超过十六批后复核当前精确角色身份及运行状态，再读取新完整前缀，未就绪、日志漂移或错过窗口均失败。

唯一真实故障动作：只对本次台账内指定模拟器或 Broker 精确 ID 执行 `container stop --time 10`，外部命令上限 15 秒；独立 inspect 核验退出 0、无 OOM、原隔离网络无该活动成员；再次核对 Gateway 仍运行，再对本次精确 Gateway ID 发送一次 SIGUSR2（仅动作通知，不将其单独作为故障证据）。MQTT 场景发布端必须在动作前运行，未被宿主主动停止而在通知后通过 wait/inspect 观测到退出 1、无 OOM、退出网络、专用 stderr 固定失败诊断；stdout 为空，诊断不回显。该固定诊断与时序证明同会话异常退出，不单独证明 SDK 内部唯一根因或发布端精确断线时刻。OPC UA/Modbus TCP 场景发布端正常收尾退出 0。Gateway wait/inspect 退出 1、无 OOM，运行态与终态资源核验通过，复用原中途读故障时序校验（动作前快照严格一致、唯一通知、真实前缀和独立终态逐批一致、健康来源各至少两条通知后连续批次并扣除第一条可能在途读取），才报告 MULTIPROTOCOL_READ_FAULT_PASS、宿主退出 0。故障来源 n=1～17 批、两健康来源各 18 批，总批次 36+n、样本 144+4n、12 个已观测 Tag、3 个已建立会话；终态 40+n 行，实时与通知叠加后总日志 77+2n 行（79～111）。不将故障来源历史样本视为当前正常值；不证明 MQTT 每条通知后读取均为新发布帧。任何失败不自动重试、不接管未知资源、不强制删除，沿原受控清理先处理 Gateway，再独立回收已获准启动的角色、网络与秘密，并保留固定脱敏阶段诊断。

## 2026-12-07 · A9-06e3c3b2 实机关闭与 A9-06e3c4 异常终止及恢复候选

维护者 Windows 从 fa9ff5b0 快进至 5ec7df02：联合生命周期 36/36、外部证据 26/26、预检 11/11、OPC UA 与 Modbus Runner 共 25/25，累计 98/98，零失败、取消、跳过；共享配置 11 个 TSConfig 消费端、中文 582 文件、Vite+ 730 个格式文件及 547 个受检文件零警告/Lint/类型错误、Markdown 109 份及 Git 差异检查通过。三文件纯格式提交 5e1534126d41ac1a2ed39af091b30cfd199ccba9 已推送并核对远端。联合 Gateway 镜像实际重建 22/22、62.5 秒。三次真实中途断线均 MULTIPROTOCOL_READ_FAULT_PASS，故障来源分别 OPC UA、Modbus TCP、MQTT 各 2 批/8 样本、READ_FAILED、CLOSED、零重试，另外两个健康来源各 18 批/72 样本；每次 38 批/152 样本/12 Tag/3 会话，健康来源各保守确认动作后继续读取 14、14、13 批（按三个实验顺序）。Gateway 退出 1、Broker 退出 0、MQTT 故障场景发布端自行退出 1 且诊断验证通过，其余发布端退出 0；同会话 ACL、探针移除、运行转发及网络隔离、资源与秘密回收均确认。三场景链最终退出 0。A9-06e3c3b2 与 E-228 正式关闭，不等于生产准入。

A9-06e3c4 新增独立 `docker:multiprotocol:lab:recovery --confirm-multiprotocol-recovery`，仅允许 Windows 本机唯一确认；禁止任意容器 ID、额外参数及进入 ready。复用本机 Docker Desktop Linux 命名管道、固定镜像和 22 项 Broker 非生产风险接受、随机项目、独立秘密、同会话 ACL、资源归属、网络和转发门禁。第一会话仅复用已经验收的 Gateway 内部 `--confirm-multiprotocol-read-fault-opcua` 实时证据入口，不实施 OPC UA 或其他协议服务断线、不发送 SIGUSR2；该内部参数仅用于获得运行中证据，避免修改或重建镜像。三来源均取得完整合法采样前缀后，两次核验本次 Gateway 精确归属与运行状态、最终采样快照严格追加、完整尾行且仍在前缀窗口内（每源 1 至 16 批）；仅向本次台账中 Gateway 容器发送一次固定 SIGKILL，不接受外部目标、不重新启动原容器、不自动重试。沿已验收前缀等待最多 12 秒，日志查询及终止命令各最多 3 秒，wait 最多 15 秒。wait/inspect 必须共同确认退出码 137、非 OOM、原三网络均无该活动成员，并持续核对其他角色与隔离状态。最终日志须完整保留动作前精确前缀且仍通过原逐源前缀复核，不允许动作标记、正常或故障终态、非法数据、截断或超窗；报告 INTERRUPTED、terminalAbsent=true、driverCleanupVerified=false，明确不声称 SDK 正常关闭、不把部分数据视为正常完成。其余模拟器、发布端及 Broker 走原正常退出 0，确认全部容器、网络、秘密与临时文件回收。

只有第一会话成功返回（包括全部回收门禁）后，才进行一次新的独立联合采集会话：重新风险准入与只读预检、独立秘密租约、随机项目、同会话 ACL、探针回收、隔离与转发验证、正常 Gateway 退出 0 及原 58 行完整证据（每源 18 批、共 54 批/216 样本/12 Tag/3 会话）。新会话也必须全部回收。仅内部比较两个随机项目名、各六容器（含已移除探针）与三网络的九个完整资源 ID、两个规范化秘密文件路径、三个经实际日志校验提取的采集会话 ID；新旧集合互不重叠才返回 MULTIPROTOCOL_RECOVERY_PASS，公开报告仅布尔身份核验，不输出原始 ID、秘密路径、口令或日志。路径独立与两次秘密租约调用不代表比较了秘密明文；不声称证明了真实设备恢复或生产 HA。任何一轮失败立即终止后续编排，不自动重试或接管残留；保留原按台账清理及脱敏阶段错误。

## 2026-12-07 · A9-06e3c4 验收关闭与 A9-07a 可信上行设计候选

A9-07a 仅细化可信上行 Proposed 设计：登记、可信连接身份、服务端授权映射、唯一 Tag 所有者、持久会话 fencing、单次挑战、事务内水位/投影、启动代次及拒绝路径。按 ADR-0077 拆分 A9-07a～f；下一批离线纯逻辑 A9-07b 待明确确认，数据库、测试 PKI、实际网络和生产准入分别审批。当前不生成密钥、不建监听、不迁移数据库、不改变设备权限。 [ADR-0075](adr/0075-gateway-machine-identity-and-trusted-uplink.md) 为候选设计；Core 框架无关，Gateway 不直连数据库，Server 是授权及投影权威，Runtime 不连接设备。Lab 与正式业务装配不变；单实例隔离 PoC 不宣称生产 HA。

## 2026-12-07 · A9-07b 离线机器身份与可信批次决策候选

新增仅服务端使用的离线机器身份/授权策略（未注册 NestJS 模块或控制器）；权威输入由未来可信连接边界及事务仓储提供。共享 Core 只提取纯采集批次决策，不承担机器认证、租户授权或持久化。既有 Gateway/实验接收继续使用原本地会话语义；不向前端暴露可信接入策略，不更改协议驱动、Runtime、Schema、数据库、Docker 或正式发布门禁。后续必须以 PostgreSQL 唯一约束、锁内复核、原子投影/水位/审计和启动 fencing 替代离线快照夹具。

## 2026-12-07 · A9-07b 正式验收关闭与 A9-07c1 持久化事务设计

A9-07b 离线纯策略已通过 Windows 正式质量门禁。[ADR-0080](adr/0080-gateway-trust-postgresql-transaction.md) 提议 Server 单写入实例的持久权威围栏行，锁内统一复核登记、映射、挑战、会话和投影；数据库唯一约束阻止同租户工程 Tag 的多活动来源。投影、水位、成功回执和必要审计同事务，未知提交隔离对账、不重放成功事件。候选复用 Prisma 8 ReadCommitted 前后边界及 B4 最小权限模式，Gateway 不访问数据库，Core 不引入 NestJS/ORM；正式 Runtime、OIDC、历史、报警及发布不接线。粗粒度锁仅用于隔离实验，不声称生产容量或 HA。

### A9-07c2 独立离线可信采集契约候选（2026-12-07）

按 [ADR-0080](adr/0080-gateway-trust-postgresql-transaction.md) 将十个候选表的 PSL 片段、中文注释及审核清单独立于已验收十二表原生 Contract。候选仅在 Git 忽略目录组合发射，原运行时、存储标记、首次安装及 B4 角色保持不变。活动所有权唯一键跨映射版本，历史身份及回执不能删除重用；当前映射、挑战消费、代次、成功审计、Tag 类型、有效质量等跨表语义仍须权威事务证明。离线职责预览不授予权限；真实 PostgreSQL 对象、标记变更、事务仓储及 mTLS 独立验收，不进入正式 Runtime。

## A9-12 固定设备实验模板与 Sparkplug B 离线适配

Gateway 新增静态版本化实验模板目录，以现有 Adapter Registry 配置联合既有 TagDefinitionCatalog 生成只读冻结快照。模板不创建连接或持久化业务模型，不在 Core、Vue、React 或 NestJS 新建原生地址契约。Sparkplug B 仅 offline，复用共享只读生命周期；详细范围、未实现的 MQTT 与生产能力见 [ADR-0077](adr/0077-multiprotocol-gateway-adapter-architecture.md)。

## A9-14a 验收关闭与 A9-14b1 独立 Broker 设计（2026-12-07）

A9-14a 固定回环 Sparkplug MQTT 接收已在 Windows 正式验收并合入 main。按 [ADR-0081](adr/0081-sparkplug-independent-broker-lab.md) 评审独立 HiveMQ CE 2026.5 + File RBAC Extension 4.6.20；拟采用专用 internal 网络、精确五主题权限、独立 Edge/只读 Gateway 及短命授权探针。保留 broker-local，固定 broker-docker 仅为待实现实验设计；不嵌入 Broker 或 Java 到生产 Gateway，不改变共享 Core、服务端、数据库及双端接口。实际归档、镜像、安全、扩展兼容及 Will 互操作未验收。

## 2026-12-09 · 面向产品交付的架构约束

[研发路线 RC-20261209-02](ROADMAP.md#rc-20261209-02--面向产品交付的研发路线) 确认现有架构继续沿用，不因竞品单 Rust 二进制/SQLite 方案重写 TypeScript、NestJS 或 PostgreSQL。Vue/React 继续共享 Core、工程 Schema、Runtime、主题和服务端；独立 Gateway 持有批准的采集配置，不持平台数据库凭据。两端不直接连接 PLC/DCS。

V0.4 在现有可信身份与事务基础上补足共享设备配置、逻辑 Tag 与物理地址映射，复用协议 Host/Runner。未来设备类型/实例、SVG 绑定、Faceplate、3D 设备联动共享稳定设备与 Tag 标识，但协议模板和业务图元类型保持职责分离。正式 Runtime 只读取经安全准入的不可变发布快照及可信数据；实验接收器和本地模拟保持隔离。

V0.5 历史先使用当前 PostgreSQL/Prisma 8 原生路径，TimescaleDB 为实际时序负载证明必要后另行评审的候选，现有 Redis、部署组件、版本及连接边界不在本次变更范围内。优先复用既有 SSE/快照增量机制；WebSocket/MessagePack 等替代传输须按实际需求和证据评审。

V0.7 的 Demo、Standalone、Distributed 是交付配置方式，尽量复用 Docker/Tauri 和相同受控运行组件，不引入并行架构。V1.2 Three.js 独立核心与双框架适配、V1.3 只读 MCP/AI 草稿建议、V2.0 多站点与企业能力均为后续目标。现有 [生产准入评审](GATEWAY_RELEASE_ADMISSION_REVIEW.md) 的全部安全证据和正式发布固定拒绝继续有效，本次未变更实际架构装配。
