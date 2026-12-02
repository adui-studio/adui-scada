# ADui SCADA

ADui Studio 维护的工业 SCADA / HMI 研发项目。**当前提供本地模拟运行、双框架组态编辑、受控工程保存与发布预检，不是可用于现场生产控制的 SCADA 系统。**

## 当前阶段（2026-12-02）

本地模拟 MVP 第一闭环已完成维护者 Windows 验收：完整质量链 1762 项、Studio 浏览器 312 项、UI 32 场景、Tag/Interop/SSE 双端通过，真实 Docker/OIDC 业务联调、跨租户读取隔离、同租户授权与 CAS 201+409、发布只读专项以及双端人工验收 20/20 均通过。最终文档检查 100 份、退出码 0。PR #262 已合并至 MVP 集成分支，PR #198 已获授权合并 main。V0.4 在 Draft PR #263 累计开发 A1 至 A8；A4 新增有界持续合成采集与故障恢复候选，详见 [验收记录](docs/VALIDATION.md)。

数据库采用 PostgreSQL 19 与 Prisma 8 原生契约，当前 Catalog 固定 Prisma CLI 8.0.0-rc.35、PostgreSQL ORM 8.0.0-rc.25，均为预发布版本。旧迁移及兼容实验已停止，已有本机业务库不得重新初始化。正式发布安全门禁仍固定拒绝，真实工业网关、可信采集、持久化历史公开能力、生产准入和正式发布均未完成。

仓库暂未选定项目许可证；源码公开不等于已获得开源许可。第三方依赖和供应方技能遵循各自许可。

## 已实现的主要研发子集

- **apps/web-react / apps/web-vue**：React 19、Vue 3 两个正式 Web 版本，包含运行监控、已发布只读预览和 SVG Studio；共享工程 Schema、编辑器契约、运行时规则、主题以及工业质量语义。
- **Studio**：本地图元/图层编辑、Tag 定义与绑定、页面、JSON 导入导出、IndexedDB 草稿、版本历史与双框架往返；涉及服务端工程和发布时继续使用原有受控读写及授权边界。
- **packages/theme、packages/tailwind**：跨框架统一视觉 Token、TDesign 主题映射和 Studio 布局。双端采用统一工作区、共享主题及独立导航轨道。
- **packages/core / packages/runtime**：框架无关工程模型、Tag 质量、模拟数据、只读 SSE 与只读发布快照渲染。
- **apps/server**：NestJS 模块化服务；OIDC/BFF、工程与发布接口按现有配置和权限控制启用，不能等同于现场工业接入。
- **examples/water-treatment / apps/desktop**：本机水处理模拟器与 Tauri Windows 桌面壳。

真实工业协议网关、生产级报警确认及历史归档等能力仍按需求与安全评审逐步开发；规划中模块不视为已交付。

## 模板与依赖

对照 React、Vue、NestJS、Tauri 四套模板，当前已建立双框架 Web、原生 NestJS 本机业务服务及 Tauri 桌面工程；真实工业协议网关仍待开发；当前 apps/gateway 只包含本地合成诊断进程。
根目录唯一 `.editorconfig` 约定 UTF-8 / LF / 2 空格。TypeScript 统一继承 `@adui/tsconfig/react`、`@adui/tsconfig/vue`、`@adui/tsconfig/nest` 等配置入口；Format / Lint 由 `@adui/tooling` 提供，并由根 `vite.config.ts` 统一生效。

所有第三方依赖版本在 `pnpm-workspace.yaml` Catalog 中维护，包间使用 `workspace:*`。TypeScript 采用 6.0.3，测试统一使用 Vite+ 集成的 Vitest。

环境按仓库 package.json 与 Catalog：Node.js 24.18.0，pnpm 12.23.0，Vite+ ^1.8.0（配套 Vite 与 Vitest 精确匹配）。新依赖必须执行 `pnpm install` 后更新并审查锁文件。

```powershell
pnpm install
pnpm run deps:check
pnpm run config:check
pnpm run test:unit
pnpm run typecheck:web
pnpm run typecheck:server
pnpm run test:e2e:server
pnpm run build:web
pnpm run build:server
vp check
pnpm run docs:check
```

启动三个终端：

```powershell
pnpm run dev:demo
pnpm run dev:react
pnpm run dev:vue
```

按当前根 `.env.example` 模板：React http://127.0.0.1:15173、Vue http://127.0.0.1:15174、模拟端 http://127.0.0.1:14178。实际端口以根 `.env` 和启动输出为准。

### V0.4 本地合成网关候选

```powershell
pnpm run lab:gateway
pnpm run lab:gateway:continuous
pnpm run lab:gateway:receiver
pnpm run lab:gateway:sse
pnpm run test:gateway
pnpm run typecheck:gateway
```

默认独立进程向标准输出写入三行带 SIMULATION 外层标记的 JSON（完整快照及两个连续增量），正常完成后自动退出。显式持续入口按每次输出确认后间隔一秒继续采样，可用 Ctrl+C 请求停止；真实 Windows 控制台信号验收仍待执行。四种固定 Tag 类型，无设备时间或平台认证声明；连接、读取、输出及关闭有超时门禁，故障重连分配新实验会话，输出不确定不重发。不监听端口、不读取设备或业务配置、不访问数据库；EOF 及截断帧不得视为完整新数据。根脚本管理此候选，暂不增加工作区清单或锁文件改动；正式 Vite+ 和 Windows 环境待集中验收。参见 [ADR-0074](docs/adr/0074-gateway-readonly-acquisition-contract.md)。

A5 本机接收实验由平台主动启动固定有限合成子进程，通过私有 stdout 管道接收规范 NDJSON，独立分配平台序列及接收时间。运行 `pnpm run lab:gateway:receiver` 先构建 Core 再执行实验，三批之后 EOF 使原正常值标记 STALE，未知值保持 BAD/null。固定实验租户/工程/映射仅作本机作用域隔离，不是实际 OIDC/机器认证；隔离 NestJS 模块不挂载默认 AppModule 或新增 HTTP 路由，真实装配及双端订阅仍待后续验收。

A6a 新增 `pnpm run lab:gateway:sse`，先使用既有服务端构建再启动独立本机实验候选，固定 `127.0.0.1:4181`，只提供 `GET /gateway-lab/tags` 和 `GET /gateway-lab/events`。持续子进程异常退出确认后最多重启两次，周期过期及 SSE 资源有界；不加载业务 .env 或默认业务模块。该 NestJS 入口尚待正式装配及 Windows 验收，A6b 共享 Runtime、固定工程及双端接入仍待开发。

NestJS 本地探针：`pnpm run dev:server`，按模板访问 http://127.0.0.1:13001/health。

Tauri（Windows，需 Rust 和 WebView2 等前置环境）：先启动模拟服务，再运行 `pnpm run desktop:dev:react` 或 `pnpm run desktop:dev:vue`；打包执行 `pnpm run desktop:build:react` 或 `pnpm run desktop:build:vue`。打包产物不包含模拟 SSE 服务，当前不保证离线监控。

模拟服务仅绑定 127.0.0.1。客户端通过 Web dev proxy 的 `/demo` 访问工程与 SSE，不直连工业设备。断线/失效质量不能展示为正常值。

## 规范与状态

[Agent 规则](AGENTS.md) · [需求](docs/REQUIREMENTS.md) · [架构](docs/ARCHITECTURE.md) · [详细设计](docs/SDD.md) · [代码地图](docs/CODEBASE_MAP.md) · [验证](docs/HARNESS.md) · [开发进度](docs/PROJECT_CONTEXT.md) · [工具链说明](docs/V0.1_TOOLCHAIN.md)

当前没有 `LICENSE`；公开 GitHub 仓库不等于已授予开源许可证。

## V0.1 桌面安装版

Tauri MSI 构建（`desktop:build:react:msi` / `desktop:build:vue:msi`）使用独立的 `--mode desktop` Web 构建，内置**明确标注的离线模拟数据源**，无需运行 `pnpm run dev:demo`。Web 开发与桌面开发模式仍需本地 SSE 模拟服务。模拟数据不是 PLC/DCS 实际采集，不能用于生产控制。详情见 [桌面端说明](apps/desktop/README.md)。

## Docker 本地模拟与业务模式

当前单一 Compose 项目 adui-scada 已完成本机低权限业务模式的实机联调，七个服务仅通过回环宿主端口访问，绝非生产部署。已有运行中的业务环境先检查状态，不需要重新初始化、构建或启动：

```powershell
pnpm run docker:ps
```

已准备独立角色、可信证书和现有容器，且确实需要重新启动本机业务服务时，经明确授权使用 `pnpm run docker:business:up --confirm-start-local-business`；不要退回管理身份 `docker:up`。全新空库须按独立预览及授权步骤初始化，不能直接套用已有环境的操作。React HTTPS 默认 https://127.0.0.1:18480，Vue HTTPS 默认 https://127.0.0.1:18481，Keycloak HTTPS 默认 https://127.0.0.1:18443；HTTP 18080/18081 不开放业务 API。详见 [Docker 安装与启动说明](deploy/docker/README.md)。

## 统一环境变量（唯一根目录 .env）

React、Vue、NestJS、SSE 模拟器以及 Docker Compose 均从仓库根目录唯一 `.env` 取得可配置端口；不创建 `.env` 也保留默认值。先检查现有文件，缺失时再从 `.env.example` 复制：

```powershell
if (!(Test-Path .env)) { Copy-Item .env.example .env }
pnpm run env:check
```

当前根模板包含开发端口 `SCADA_REACT_DEV_PORT=15173` / `SCADA_VUE_DEV_PORT=15174`、后端 `SCADA_SERVER_PORT=13001`、模拟数据 `SCADA_DEMO_PORT=14178`，Docker HTTP 宿主端口 `SCADA_REACT_PORT=18080` / `SCADA_VUE_PORT=18081`，HTTPS 宿主端口 `SCADA_REACT_HTTPS_PORT=18480` / `SCADA_VUE_HTTPS_PORT=18481`。旧的分散 `.env.example` 已移除；之前复制过的子目录 `.env` 不会被自动删除，但**不再读取**，请检查并手动迁移需要的值。

仓库统一 LF：`.editorconfig` + `@adui/tooling/format` + `.gitattributes`；Windows 不再依赖用户全局 `core.autocrlf` 选择。具体使用和安全限制见 [环境配置规范](docs/ENVIRONMENT.md)、[ADR-0010](docs/adr/0010-root-env-lf.md)。真实 `.env` 不入库，不包含设备凭据。

---

以下为历史开发批次记录，保留当时的功能范围和验收状态；当前能力及操作入口以上方阶段说明、根配置和最新验收文档为准。

## V0.2 组态编辑器首批功能（开发分支）

Vue / React 现在都可通过页面顶部「组态编辑」打开懒加载 Studio，查看同一份水处理工程，选择并拖动画布图元、方向微调、修改 Label 文案、撤销/重做及本地 JSON 导入/导出。编辑内核通过 `@adui/scada-core/editor` 共享；原 `Runtime` 保持独立懒加载，Tag/SSE/工业安全边界不变。

**当前仅浏览器会话内编辑**：不自动持久化、无服务端工程 CRUD、无发布、无实时设备控制。手动导出的 JSON 是草稿文件，不是正式发布工程。使用方式与首批验收见 [V0.2 Studio 说明](docs/V0.2_STUDIO.md)。

## V0.2 SVG 编辑器第二批操作（开发分支）

在现有 Studio 上扩展：画布 `50%–200%` 缩放、添加 `tank/pump/pipe/label` 图元、删除、`Shift` 多选及整体拖动、上移/下移层与置顶/置底、按最后选中的图元进行六方向对齐。全部文档修改经共享 `@adui/scada-core/editor` 校验并支持撤销/重做；React/Vue 使用同一工程 JSON。

当前仍为**内存草稿**，离开 Studio 前须导出本地 JSON。视图缩放与选择状态不写入工程文件；新增图元没有绑定任何真实设备。详情与未完成项见 [V0.2 Studio 文档](docs/V0.2_STUDIO.md)。

### V0.2 画布框选与键盘操作（开发中）

拖动**空白画布**可框选与选择框相交的图元，支持反向拖动；Shift+拖框可追加选择。编辑器可用 Ctrl/Cmd+A 全选、Ctrl/Cmd+Z 撤销、Ctrl/Cmd+Shift+Z 或 Ctrl+Y 重做、Delete 删除、方向键微移（Shift+方向键 10 单位）、Esc 清除选择。输入框获得焦点时这些操作不会拦截正常输入。

框选结果和缩放均为临时 UI 状态，不写入工程 JSON。详见 [Studio 使用文档](docs/V0.2_STUDIO.md)。

## 自有提示与日志的中文规范

项目自研的界面提示、异常、测试名称、日志、注释和 JSDoc 统一使用简体中文；JSON、Tag ID、协议枚举和 API 路径保留技术原值，前端使用共享中文状态显示名称。新增 `pnpm run messages:check` 并纳入 `ready`，具体约定和例外见 [中文文案规范](docs/LOCALIZATION.md)。

## V0.2 画布网格与吸附（开发分支）

Studio 新增 **20 单位网格**和三个独立开关：「显示网格」「网格吸附」「图元吸附」。拖动图元时可吸附到网格，或吸附到其他图元的左/中/右、上/中/下参考线；对齐到其他图元时显示辅助线。Vue / React 使用相同的 `resolveDragSnap`，拖动预览与松开提交结果一致。只有真实图元位移写入工程与撤销历史；网格显示、吸附开关、辅助线本身不进入 JSON。

详细设计及验收见 [Studio 使用说明](docs/V0.2_STUDIO.md) 与 [ADR-0012](docs/adr/0012-grid-snap-guides.md)。本阶段仍只支持本地模拟草稿，不能直接连接工业设备。

## V0.3 第二十二批：共享只读 Tag 数据源适配层（Windows / Docker 自动化验收通过）

Runtime 新增框架无关的 `ReadonlyTagSource` 契约与 `createSseTagSource()`：默认沿用原本 `/demo/project` + `/demo/events`；可显式构造 `createSseTagSource("nest-local")` 以描述第 21 批 Nest 开发接口的固定同源路径，但**不会修改 Vite 代理、绕过 Nest 本机安全开关或自动切换现有 Vue/React 页面**。`DemoRuntime` 单参数用法继续兼容，新增可选的只读数据源注入参数，并在停止/重连时严格管理取消订阅、AbortSignal、STALE 状态与快照优先级。Tauri 离线演示、工业设备接口和正式业务 API 均不变。

此模块尚不是具有生产鉴权、Gateway 连接、发布版本加载或背压控制的完整实时订阅系统。技术决策与验收参见 [ADR-0054](docs/adr/0054-readonly-tag-source-adapters.md)。维护者 Windows 已实测 **Runtime 专项 21/21、单测 400/400、NestJS E2E 17/17**，`vp check` 零警告/错误，完整 `pnpm run ready` **退出码 0**；Docker 隔离烟测与 Linux SIGTERM 退出码均正常，Docker **退出码 0**。人工页面断连演练、真实工业网关与生产认证尚未验证。本次记录性文档更新后建议执行 `vp check` 与 `pnpm run docs:check`。

## V0.3 第二十三批：模拟 SSE 心跳与数据超时（Windows / Docker 自动化验收通过）

原水处理独立模拟 SSE 与 NestJS **仅本机非生产显式开启**的模拟 SSE 现在通过具名 `heartbeat` 每 5 秒保活通道，浏览器只读适配器连续 15 秒无任何 SSE 事件后会重建同源连接。Vue/React 共用 Runtime 独立以 12 秒无有效 Tag 更新识别数据静默，并通过 `stale` /「Tag 数据已过期」降级旧读数；心跳不会将旧值恢复为 GOOD。水处理原本每 30 秒停止采样 8 秒的 STALE 演练仍保持，桌面离线模式、Vue/React 默认 `/demo`、生产 API 与工业只读边界不变。详见 [ADR-0055](docs/adr/0055-sse-heartbeat-and-tag-silence.md)。

本批新增 9 项单测，维护者 Windows 实测 **Runtime 专项 29/29、Server 专项 79/79、全量单测 409/409、NestJS E2E 17/17**；`vp check` 零警告/错误、251 个文件格式正确，71 份 Markdown 检查、Vue/React/NestJS 构建全部通过，完整 `pnpm run ready` **退出码 0**。Docker 冻结安装、隔离 HTTP 烟测与 Linux SIGTERM 正常退出，**Docker 退出码 0**。5/12/15 秒阈值均为开发演示预设，不是生产工业协议 SLA；尚无人工浏览器断流演练、真实 PLC、网关认证、背压或多客户端并发验收。验收文档更新后建议复查 `vp check` 与 `pnpm run docs:check`。

## V0.3 · SSE 浏览器回归（第二十四批）

在项目根目录的三个终端分别执行 `pnpm run dev:demo`、`pnpm run dev:react` 和 `pnpm run dev:vue`，第四个终端运行 `pnpm run test:sse:browser`。该命令需要本机 Chrome/Edge，可通过 `SCADA_BROWSER_PATH` 指定浏览器路径。它同时检查 Vue/React Runtime 的 Tag 静默降级、具名心跳保活、15 秒全事件静默重建及切换 Studio 后的资源回收。只允许本机回环地址，不接入工业设备。用例提交不代表浏览器及生产环境验收通过，详见 [ADR-0056](docs/adr/0056-sse-browser-visibility-recovery.md)。

## V0.3 · 第二十五批本机 SSE 多客户端验证

独立水处理模拟 SSE 现在仅允许最多 32 个同时在线订阅，并对每客户端待发送缓冲限定为 64 KiB；慢连接遇到背压时主动关闭以保护其他连接。这些数字仅为本地模拟防护边界，不是工业现场容量指标。

在项目根目录运行 `pnpm run test:sse:clients`，使用 Node 内置测试器验证资源限制；另一个终端先启动 `pnpm run dev:demo`，再执行 `pnpm run test:sse:network` 验证实际 6 路 SSE 订阅。需要测试本机 Docker Nginx 两套 Web 代理时，先运行 `pnpm run docker:up`，再执行 `pnpm run test:sse:proxy`。脚本从根 `.env` 读取端口，始终只连接 127.0.0.1，不会自动改动容器。详见 [ADR-0057](docs/adr/0057-local-sse-capacity-and-proxy-validation.md)。

### 第二十五批：Docker 演示端口一致性修复

根目录 `.env` 统一配置 Docker 对宿主机发布的端口（默认 React `18080`、Vue `18081`）。`docker:up/down/logs` 统一管理唯一的 `adui-scada` Compose 项目，并提供 `pnpm run docker:ps` 查看真实容器映射。执行 `pnpm run docker:up` 后建议先核对映射，再运行 `pnpm run test:sse:proxy`；若仍不一致，还需排查同名 PowerShell 进程环境变量。Docker 包含七个服务且只有一个 PostgreSQL 容器；全新安装会创建独立的 PostgreSQL/Redis 持久化卷，不会复用或恢复已删除的历史数据。正式 HTTPS/OIDC 由本机开发服务另行联调，不能将 Docker HTTP Demo 当作生产认证入口。

## V0.3 第二十六批：TCP SSE 真实字节静默与持续连接回归

本批只新增测试能力，不改变产品协议和工业控制安全边界。新命令 `pnpm run test:sse:fault:unit` 使用 Node 真实 HTTP/TCP 检查临时故障代理的回环访问限制、字节阻断和关闭回收，已纳入 `pnpm run ready`。浏览器端的 `pnpm run test:sse:fault:browser` 需要先启动 `dev:demo`、`dev:react`、`dev:vue`；`pnpm run test:sse:fault:proxy` 需要本机 Docker 演示栈运行。二者均通过测试代理暂停 SSE 下行字节，而不关闭真实浏览器与模拟服务之间的 TCP 连接，以检查 15 秒断流恢复。

额外的 `pnpm run test:sse:soak` 和 `pnpm run test:sse:soak:proxy` 分别验证独立 Demo 和 Docker Nginx 的六路持续 SSE 心跳及 Tag 增量（每路至少 12 次新增心跳）；仅按需执行，不加入日常 ready。上述命令不会重启或停止现有 Docker 容器，目标仅为 127.0.0.1。功能与验收边界详见 [ADR-0058](docs/adr/0058-tcp-sse-fault-and-soak-tests.md)。

## V0.3 第二十七批 · 本机实时数据链路诊断

Vue/React 运行监控页面新增共享的**实时链路诊断**：连接状态、每次 Runtime 启动会话的断连过程次数、最近一次被 Core 接受的 Tag 的本地接收时间、状态快照生成时的数据年龄以及 GOOD/UNCERTAIN/BAD/STALE 的数量。桌面离线模拟也复用相同模型，但不把本地模拟计作网络重连。数据年龄不是 PLC 或网络 RTT，既不向服务器报告，也不存入数据库。具体边界见 [ADR-0059](docs/adr/0059-runtime-local-diagnostics.md)。

验收在项目根目录执行 `pnpm run test:runtime`、`vp check`、`pnpm run docs:check` 和 `pnpm run ready`，并分别通过 React/Vue 浏览器检查诊断面板以及旧有 SSE 故障恢复；本批测试结果仍待维护者 Windows 实测。

## V0.3 第二十八批 · 本机 Runtime 状态变化时间线

在 Vue/React 运行监控的“实时链路诊断”中新增 **最近状态变化**，由共享 `@adui/scada-runtime` 提供同一份只读数据。每次真正进入新状态时记录一次，只保留当前启动会话内最近 20 条；重复心跳、Tag 增量与相同状态不会刷满记录。包括 `live`、`stale`、`reconnecting`、`error` 等已存在的状态；离线模式只记录 `simulation`，不制造网络故障事件。本地时间戳并非设备时钟，时间线也不是报警/审计历史。

运行 `pnpm run test:runtime`、`vp check`、`pnpm run docs:check`、`pnpm run ready`，并在三项本机开发服务启动后执行 `test:sse:browser` 和 `test:sse:fault:browser` 验证 React/Vue 同步显示。详见 [ADR-0060](docs/adr/0060-runtime-session-status-history.md)。本批 Windows 实测尚待执行。

## V0.3 第二十九批 · 共享 Tag 定义目录（本机演示子集）

Core 新增稳定 `tagId`、可变显示名称、数据类型、单位和描述的共享定义目录。TagStore 在显式注入目录时验证实时值类型，并保证整批失败不修改已有数据。水处理 Demo 的水位、泵运行和流量定义由 Web 在线 Runtime、Tauri 离线模拟和独立 SSE 服务共同使用；Studio Vue/React 的 Tag 绑定候选展示类型与单位。质量仍是每条实时 `TagValue` 的动态字段，不是静态定义。

当前目录仅是代码内本机演示元数据，不改变 `ScadaDocument 0.2.0`，重命名不会自动持久化，也不含 OPC UA NodeId、Modbus 寄存器或 MQTT Topic。FR-004 仍为部分实现。见 [ADR-0061](docs/adr/0061-tag-definition-catalog.md)。本批 Windows 测试尚待维护者执行。

## D5c1 · Figma UI3 / FUXA 参考下的完整工作区改版候选

React/Vue 双框架正在统一重设计：浅色工作台首页、实际存在的模块入口、运行监控与只读发布页，以及专用 Studio 编辑工作区。Studio 学习 Figma 的任务布局：左侧页面/图层，中央中性灰工作区和**白色 1920×1080 逻辑画板**，底部真实图元工具岛，右侧互斥图元属性/Tag 目录与独立的 Tag 编辑窗口。并借鉴 FUXA 的工业工程配置分工。此处不复制第三方代码、商标、截图或专有资源。

共享 `@adui/theme` 和 TDesign 官方 Light 变量负责视觉语义；共享 Core 新增 Studio 默认画板定义、适应视图留白及 Studio 专用浅色 SVG 预览。旧只读 Runtime 默认深色输出不变，项目 Schema、既有工程画布、Tag 质量与工业安全边界保持兼容。不虚构最近文件、设备连接或多人协作功能。

完整设计参见 [UI/UX 设计系统](docs/UI_DESIGN_SYSTEM.md)。`pnpm run test:ui:browser` 规划覆盖 **React/Vue × 1440×900 / 1024×768 × 首页/监控/发布/Studio 共 16 场景**。新设计与浏览器验收仍是 PR #192 Draft 候选，尚未执行最新 Windows `ready` / Chromium / 截图审阅，不代表生产现场或完整用户体验已验收。
