# ADui SCADA · 代码地图

> 2026-11-27 原生收敛： 正式服务只使用 `apps/server/src/database/prisma8.service.ts` 及 `prisma8-database.module.ts`；认证端口位于 `auth/auth-session.service.ts`、`auth/oidc-login-transaction.service.ts`，工程端口位于 `projects/project-version-store.ts`、`projects/project-release-store.ts`。历史归档读写均走原生事务。全新源为 `apps/server/prisma/contract.prisma` 与 `initial-comments.sql`；旧迁移文件及实验源码从当前分支移除，历史可追溯至合并提交 `0c27ffa6ddd7348652af6e353da8e5648af645b1`。

> 2026-11-27 最新决策：维护者已删除旧开发数据库环境，停止历史迁移接管及专用实例实验。后续以 [ADR-0073](adr/0073-prisma8-fresh-install.md) 为准；下文旧实验记录仅供追溯，不是当前验收前置条件。

> **开始编码前**：按根目录 [AGENTS.md](../AGENTS.md) 的要求，先重读 [AI 编码错误复盘清单](AI_MISTAKES.md) 全文；本文件只用来定位代码与文档，不能替代复盘与仓库规范。

> 2026-11-09，基于 V0.1 Web 整合开发分支；分支尚待完整本地依赖安装、类型检查及构建验收。

| 路径                                            | 已实现职责                                                   |
| ----------------------------------------------- | ------------------------------------------------------------ |
| `apps/web-react/src/App.tsx`                    | React Web 应用根，按需加载 Runtime                           |
| `apps/web-react/src/runtime/RuntimePage.tsx`    | React 只读水处理监控                                         |
| `apps/web-vue/src/App.vue`                      | Vue Web 应用根，按需加载 Runtime                             |
| `apps/web-vue/src/runtime/RuntimePage.vue`      | Vue 只读水处理监控                                           |
| `apps/server/src/`                              | NestJS 12 ESM 模块化启动和本地 GET /health                   |
| `apps/server/test/`                             | Vitest + Supertest E2E 验证                                  |
| `apps/desktop/src-tauri/`                       | Tauri 2 Rust 桌面壳及最小能力权限                            |
| `apps/desktop/src-tauri/tauri.vue.conf.json`    | 选择 Vue Web 构建目标                                        |
| `packages/core/src/`                            | 工程文档、TagStore、模拟器、SVG                              |
| `packages/core/src/demo-document.ts`            | HTTP 演示与离线 MSI 复用的水处理工程                         |
| `packages/runtime/src/`                         | SSE 浏览器订阅、质量状态、样式                               |
| `packages/runtime/src/offline.ts`               | MSI 专用离线模拟 Tag、模拟断线和定时器清理                   |
| `packages/core/test/`、`packages/runtime/test/` | Vitest 单元测试                                              |
| `examples/water-treatment/`                     | 非生产模拟服务及诊断页面                                     |
| `.editorconfig`                                 | 唯一编辑器格式基线（含 Rust 4 空格规则）                     |
| `packages/tsconfig/*.json`                      | `@adui/tsconfig/{react,vue,nest,node,vue-node,core,browser}` |
| `packages/tooling/src/`                         | `@adui/tooling/{format,lint,staged}` 统一代码规范            |
| `pnpm-workspace.yaml`                           | 统一依赖版本的 Catalog                                       |
| `vite.config.ts`                                | Vite+ 的格式、Lint、Vitest 配置                              |
| `scripts/check-dependency-catalog.mjs`          | Catalog 依赖一致性检查                                       |
| `scripts/check-shared-config.mjs`               | 共享 TSConfig / Format / Lint 引用检查                       |
| `scripts/validate-docs.mjs`                     | 文档静态检查                                                 |

当前桌面 MSI 使用 `--mode desktop` 静态切换离线模拟；Web 开发仍使用 `/demo` 代理。两种模式共用一份演示工程，均不得被解释为现场生产数据。

目标但**尚未完整实现**：完整 Studio 图元管理和编辑能力、生产 NestJS API、Tauri 生产离线数据能力与 3D 引擎。`apps/gateway` 已存在 V0.4 本机合成驱动、调度及隔离实验接收链路；A9-03 另新增固定只读 OPC UA Driver。A9-02/03 的项目自有 OPC UA 模拟器、Gateway Adapter 和 Docker internal 实验已由维护者 Windows 实测：本机协议专项 1/1、Gateway 类型检查通过、Docker Runner 16/16；Docker Engine 29.10.1 / Compose 5.8.1 构建双镜像并完成 18 次真实 OPC UA 只读 Read、72 个 Tag 样本、GOOD/UNCERTAIN/BAD 映射、源时间递增及容器/网络回收。`apps/gateway/src/readonly-driver.ts`、`apps/gateway/src/drivers/opcua/opcua-driver.ts`、`apps/gateway/src/opcua-lab-main.ts` 与 `apps/opcua-simulator` 为当前实现入口；使用固定端点/NodeId 白名单映射共享 `GatewayAcquisitionSample`，不连接平台或数据库。Gateway importer 已进入锁文件并通过冻结安装。A9-03 本机非生产 OPC UA Docker 专项已按证据关闭；仍无生产机器身份、mTLS 可信上行、真实设备授权映射或现场准入。A9-05 已新增 Modbus TCP 固定 Driver、独立 ServerTCP 模拟器与 Docker internal 候选，但 Windows 锁文件、真实 TCP、质量门禁及 Docker 验收尚待执行；MQTT 仍待后续 PoC。[ADR-0078](adr/0078-modbus-tcp-readonly-adapter-poc.md) 保持 Proposed；[ADR-0076](adr/0076-docker-protocol-simulator-lab.md) 与 [ADR-0077](adr/0077-multiprotocol-gateway-adapter-architecture.md) 继续 Proposed。V0.2 首批 `src/studio` 已建立，Studio 与 Runtime 共用一个 Web 应用，但 Runtime 不依赖编辑器代码。

[架构](ARCHITECTURE.md) · [开发进度](PROJECT_CONTEXT.md) · [Harness](HARNESS.md)

## V0.1 Docker 本地演示

- `deploy/docker/compose.demo.yaml`：双框架 Web + NestJS /health + SSE 模拟器的本地演示 Compose。
- `deploy/docker/Dockerfile.web`：通过 `WEB_APP` 参数选择构建 React / Vue，Nginx 静态运行。
- `deploy/docker/Dockerfile.server`：NestJS 多阶段构建、Node 24 运行时。
- `deploy/docker/Dockerfile.demo`：独立模拟 SSE 服务；无工业设备权限。
- `deploy/docker/nginx.conf`：同源代理固定演示接口，关闭 SSE 缓冲，避免 SPA 错误回退。
- `.dockerignore`：限制 Docker build context，不上传本地依赖、构建产物及私有环境文件。

见 [部署说明](../deploy/docker/README.md)。**尚未 Docker 运行验收**，不代表生产部署能力。

## 统一环境变量与 LF

- `.env.example`：**唯一**根目录模板；本地配置为被 Git 忽略的根 `.env`。
- `apps/web-react/vite.config.ts` / `apps/web-vue/vite.config.ts`：共享根 `envDir`，各自开发端口和本机模拟代理。
- `apps/server/src/main.ts` / `examples/water-treatment/server.mjs`：Node `loadEnvFile` 读取根目录。
- `deploy/docker/compose.demo.yaml`：读取同一根 `.env`；Nginx 模板与进程健康检查使用一致的容器内部端口。
- `deploy/docker/nginx.conf` + `Dockerfile.web`：官方 Nginx 启动时执行 envsubst，不把 `.env` 打包进静态镜像。
- `scripts/check-env-config.mjs`：唯一模板、端口与 Git LF 静态检查。
- `.gitattributes` / `.editorconfig`：Git 工作区与编辑器统一 LF；`.bat/.cmd` 使用 CRLF。

详见 [环境配置说明](ENVIRONMENT.md) 与 [ADR-0010](adr/0010-root-env-lf.md)。

## V0.2 Studio 第一阶段新增入口

- `packages/core/src/editor.ts`：`@adui/scada-core/editor` 的框架无关 DocumentEditor / withNodePosition，验证及撤销重做。
- `packages/core/test/editor.test.ts`：移动、回退、非法输入和 JSON 互通单测。
- `apps/web-react/src/studio/StudioPage.tsx`：React 编辑器视图，原生 SVG 与 Pointer Events。
- `apps/web-vue/src/studio/StudioPage.vue`：Vue 编辑器视图，消费相同 Command / Schema。
- `apps/web-react/src/studio/studio.css`、`apps/web-vue/src/studio/studio.css`：各框架独立 UI 样式。
- `apps/web-react/src/App.tsx`、`apps/web-vue/src/App.vue`：按需加载 Runtime 与 Studio 的视图导航。

两套 Studio 功能以共享 Core 实现一致，不引入设备写入；当前只能导入导出本地 JSON 草稿，尚未实现正式工程持久化。详见 [Studio 使用与验收](V0.2_STUDIO.md)。

## V0.2 第二批画布操作

- `packages/core/src/editor.ts`：扩充 `DocumentEditor` 的 `selectedIds`、`moveBy`、`addNode`、`deleteSelected`、`alignSelected`、`reorderSelected`，导出 `withNodesTranslated` 用于组合拖拽预览。
- `packages/core/test/editor.test.ts`：新增多选、边界移动、节点增删、对齐、图层排序、撤销、JSON 往返的单元用例。
- `apps/web-react/src/studio/StudioPage.tsx` / `apps/web-vue/src/studio/StudioPage.vue`：新增缩放工具、图元添加/删除、Shift 多选、图层按钮与对齐按钮。
- `apps/web-react/src/studio/studio.css` / `apps/web-vue/src/studio/studio.css`：完全一致的画布滚动、缩放栏和操作按钮样式。
- 操作方法及限制见 [V0.2 Studio](V0.2_STUDIO.md)。

## V0.2 框选与键盘辅助交互

- `packages/core/src/editor.ts`：`findNodesInRect`（旋转外接矩形相交）、`DocumentEditor.selectMany`（原子批量选择）。
- `apps/web-react/src/studio/StudioPage.tsx`：空白 SVG 框选与 React Effect 键盘监听，卸载时清理。
- `apps/web-vue/src/studio/StudioPage.vue`：相同框选逻辑，`onMounted` / `onUnmounted` 管理键盘监听。
- 两端 `studio.css`：不参与命中的选区叠加框。
- `packages/core/test/editor.test.ts`：反向框选、旋转命中、非法输入、批量选择、框选后移动撤销。

## 简体中文提示与诊断输出

- `packages/core/src/tag-store.ts` 的 `TAG_QUALITY_LABELS`：只为 `GOOD/UNCERTAIN/BAD/STALE` 提供中文可见名称，原协议值不变。
- `packages/runtime/src/runtime.ts` 的 `RUNTIME_STATUS_LABELS`：只为内部 Runtime 状态提供统一中文显示名称。
- `packages/core/src/svg.ts`：SVG 质量标记、泵运行状态与未知图元提示改为中文；演示工程标题及文本见 `packages/core/src/demo-document.ts`。
- `apps/web-react/src/runtime/RuntimePage.tsx`、`apps/web-vue/src/runtime/RuntimePage.vue`：两端统一使用共享中文状态与质量名称。
- `scripts/check-chinese-messages.mjs`：扫描自研异常、测试标题、日志与注释的中文化质量门禁，根 `package.json` 的 `messages:check` 和 `ready` 调用它。
- 统一约束见 [中文文案规范](LOCALIZATION.md) 与根 [AGENTS](../AGENTS.md)。

## V0.2 网格与吸附模块

- `packages/core/src/snap.ts`：默认网格常量、可选网格/图元吸附、旋转外接框参考点、边界保护与辅助线结果。
- `packages/core/src/editor.ts`：经 `@adui/scada-core/editor` 子入口导出独立吸附计算函数。
- `packages/core/test/snap.test.ts`：纯函数用例，验证网格、参考线、无意跨轴移动防护、组合移动、边界和非法输入。
- `apps/web-react/src/studio/StudioPage.tsx`、`apps/web-vue/src/studio/StudioPage.vue`：网格显示、吸附开关、预览及最终提交复用共享位移。
- `apps/web-react/src/studio/studio.css`、`apps/web-vue/src/studio/studio.css`：相同的开关与辅助线样式。
- 使用方式见 [V0.2 Studio](V0.2_STUDIO.md) 与 [ADR-0012](adr/0012-grid-snap-guides.md)。

## V0.2 第五批图元几何属性编辑

- `packages/core/src/editor.ts`：新增 `withNodeTransform` 和 `DocumentEditor.updateSelectedTransform`；合法单选、原子变更、严格数值/边界验证及撤销历史。
- `packages/core/test/editor.test.ts`：增加 6 项几何编辑回归测试，覆盖单次提交、撤销/重做、非法字段及数值、画布边界、多选保护。
- `apps/web-react/src/studio/StudioPage.tsx`：React 原生数值表单，单选后可编辑 X/Y/宽高/旋转；提交调用共享 Core。
- `apps/web-vue/src/studio/StudioPage.vue`：Vue 同等属性表单与中文反馈；继续复用 Core 契约。
- 两套 `studio.css`：同步的双列几何表单样式。
- 验收与设计参见 [V0.2 Studio](V0.2_STUDIO.md)、[SDD](SDD.md) 和 [ADR-0013](adr/0013-node-transform-properties.md)。此分支以 PR #6 为基础，尚未在 Windows 执行本批测试。

## V0.2 第六批 SVG 缩放与旋转手柄

- `packages/core/src/transform-gesture.ts`：新增纯数学 `resolveResizeTransform` / `resolveRotationTransform` 与 `RESIZE_HANDLES`，可处理旋转图元缩放的局部坐标与对角锚点。
- `packages/core/src/editor.ts`：从现有 `@adui/scada-core/editor` 导出手柄计算能力，统一由 `withNodeTransform` 验证最终布局。
- `packages/core/test/transform-gesture.test.ts`：新增 12 项 Core 单测，覆盖四角手柄、旋转、Shift 角度吸附、异常和预览/撤销。
- `apps/web-react/src/studio/StudioPage.tsx` 与 `apps/web-vue/src/studio/StudioPage.vue`：在单选图元上叠加四角矩形控制点、旋转圆形控制点；Pointer move 只预览，Pointer up 单次提交。
- 两套 `studio.css`：一致的缩放/旋转控制点、颜色和光标。
- 文档及约束详见 [SDD](SDD.md)、[V0.2 Studio](V0.2_STUDIO.md) 与 [ADR-0014](adr/0014-svg-transform-handles.md)。该分支依赖前两批未合并 PR。

## V0.2 旋转手柄光标资源

- `assets/cursors/rotate.svg`：仓库共享的透明环形旋转鼠标图形，32×32，光标中心热点。
- 双框架 `studio.css`：旋转控制点和旋转拖动状态共用一个 SVG 光标，浏览器不支持时使用 `grab`。
- 两套 `StudioPage`：仅在视图中标记当前是否正在旋转，松开、Esc 或 PointerCancel 清除；不写入工程 JSON。

## V0.2 第七批：八方向缩放

- `packages/core/src/transform-gesture.ts`：八方向 `RESIZE_HANDLES`、共享中文标签、`resizeHandlePosition` 与单轴/双轴旋转中心计算。
- `packages/core/src/editor.ts`：统一从 `@adui/scada-core/editor` 导出扩展后纯函数与标签，不更改原命令签名。
- `packages/core/test/transform-gesture.test.ts`：从 12 项扩充至 19 项，新增 7 项边中点坐标、局部轴、旋转锚点、精度和撤销/边界测试。
- React / Vue `src/studio/StudioPage`：复用共享定位函数绘制八个缩放点，Aria 名称使用中文位置。
- React / Vue `src/studio/studio.css`：边中点对应 `ns-resize`、`ew-resize`，四角和旋转光标继续保持一致。
- [ADR-0015](adr/0015-eight-direction-resize.md) 说明单轴投影与兼容性；验证见 [HARNESS](HARNESS.md)。

## V0.2 第八批：Shift 等比例缩放

- `packages/core/src/transform-gesture.ts`：在 `resolveResizeTransform` 增加可选 `lockAspectRatio` 参数，按主轴缩放因子同步宽高，保持原有局部旋转锚点计算。
- `packages/core/test/transform-gesture.test.ts`：新增 9 项单元用例，覆盖四角/边中点、原比例、旋转锚点、零位移、非法尺寸、不可变预览、撤销和 Tag 绑定。
- React/Vue 两套 `src/studio/StudioPage`：拖动时传入 `event.shiftKey`；缩放控制点增加统一中文 SVG 提示。两端现有 CSS 和 Runtime 未修改。
- `docs/adr/0016-aspect-ratio-resize.md`：记录相对缩放主轴选择、对侧锚点与精度取舍。

## V0.2 第九批：多图元逻辑组合与解组

- `packages/core/src/document.ts`：`ScadaNode.groupId?: string` 的稳定 ID、同页、最少两成员、命名冲突验证与防御性 JSON 往返。
- `packages/core/src/grouping.ts`：共享的 `expandGroupedSelection`，保证移动、框选和吸附在完整组合范围内操作。
- `packages/core/src/editor.ts`：`DocumentEditor.groupSelected/ungroupSelected`，组员自动选中、撤销重做及单体属性/对齐保护。
- `packages/core/src/snap.ts`：在计算网格/图元吸附前扩展全部组合成员，保证预览与提交一致。
- `packages/core/test/document.test.ts`、`packages/core/test/editor.test.ts`：新增 4 项 JSON 校验和 9 项组合编辑回归用例。
- `apps/web-react/src/studio/StudioPage.tsx`、`apps/web-vue/src/studio/StudioPage.vue`：双端「组合所选/解组」、分组归属显示及组合编辑权限禁用。
- [ADR-0017](adr/0017-node-grouping.md) 记录平面结构选择、JSON 兼容风险与暂未支持的操作。

## V0.2 第十批：Schema 0.2.0 迁移

- `packages/core/src/document.ts`：`SCADA_SCHEMA_VERSION` 升至 `0.2.0`，新增历史版本常量、`migrateScadaDocument` 与结构字段白名单。
- `packages/core/src/index.ts`：统一导出 Schema 迁移 API 和 `ScadaDocumentMigration` 类型。
- `packages/core/src/editor.ts`：`loadDocument` 通过迁移入口原子替换工程，返回迁移来源。
- React/Vue 两套 `src/studio/StudioPage`：历史工程导入成功提示升级并建议重新导出，导出只写当前版本。
- `packages/core/test/document.test.ts`、`packages/core/test/editor.test.ts`：新增 12 项版本、非法结构、组合保真和失败回滚用例。
- [ADR-0018](adr/0018-schema-version-migration.md) 记录兼容范围、限制与风险。

## V0.2 第十一批：本地工程草稿

- `packages/core/src/local-draft.ts`：框架无关的浏览器草稿存储接口、2 MiB 上限、工程 ID 隔离、包裹层与 Schema 校验及中文错误。
- `packages/core/src/index.ts`：导出本地草稿的公共 API 与类型。
- `packages/core/test/local-draft.test.ts`：10 项单测覆盖写入读取、项目隔离、Tag/组合保真、损坏数据、版本、容量和存储异常。
- `apps/web-react/src/studio/StudioPage.tsx`、`apps/web-vue/src/studio/StudioPage.vue`：手动保存/恢复/清除、二次确认、工程切换检测及中文状态。
- [ADR-0019](adr/0019-local-draft-persistence.md)：本地临时保存、Origin 隔离、风险和未实现的自动保存/正式发布边界。

## V0.2 第十二批：安全自动保存

- `packages/core/src/local-draft.ts`：新增 `LocalDraftAutoSaveSession`，共享工程脏状态、存储原始记录冲突检测、自动写入及人工保存后的基线同步。
- `packages/core/src/index.ts`：对外导出自动保存会话 API。
- `packages/core/test/local-draft-autosave.test.ts`：新增 12 项未改不写、连续保存、撤销、Tag/组合保真、外部修改/删除、损坏记录、跨工程、写入失败及人工保存基线测试。
- `apps/web-react/src/studio/StudioPage.tsx`：React 默认关闭、开启/暂停、1000 ms 防抖、跨标签页事件、恢复/清除/导入自动暂停。
- `apps/web-vue/src/studio/StudioPage.vue`：Vue 等价的保存定时与存储事件处理，保留已有手动操作入口。
- [ADR-0020](adr/0020-safe-local-autosave.md)：自动保存安全边界、竞态风险和未实现能力。

## V0.2 第十二批 IndexedDB 存储实现调整

- `packages/core/src/draft-repository.ts`：框架无关 `DraftRepository`、`DraftRecord`、`DraftAutoSaveSession`，异步保存会话按事务修订号串行提交、停止时等待已有写入。
- `packages/draft-storage/src/index.ts`：唯一 Dexie.js IndexedDB 适配，版本 1 的 `drafts` / `migrations` 表、事务内修订号校验、历史 `localStorage` 迁移、`BroadcastChannel` 通知。
- `packages/draft-storage/test/indexeddb-draft.test.ts`：通过 `fake-indexeddb` 验证首次保存、并发冲突、条件清除、历史组合/Tag 迁移与损坏数据保护。
- `packages/core/test/draft-repository.test.ts`：通过内存异步仓储验证会话脏状态、串行保存、停止、跨工程和冲突拒绝。
- `apps/web-react/src/studio/StudioPage.tsx`、`apps/web-vue/src/studio/StudioPage.vue`：改用同一异步 `DexieDraftRepository`，保留按钮/1 秒防抖/人工恢复确认/冲突提示。
- `pnpm-workspace.yaml` 与各相关 `package.json`：共享 Catalog 管理 `dexie`、`fake-indexeddb` 和 `@adui/scada-draft-storage`；`vite.config.ts` 加入存储测试，配置检查含新增 TSConfig。
- [ADR-0021](adr/0021-indexeddb-dexie-storage.md)：2026 年浏览器数据库技术选型、版本条件写入及迁移安全。

## V0.2 第十三批：演示 Tag 绑定编辑

- `packages/core/src/editor.ts`：`editableTagSlot` 与 `DocumentEditor.setSelectedBinding`，负责合法槽、单选、组合限制、原子历史。
- `packages/core/src/demo-document.ts`：`waterTreatmentDemoTagOptions` 模拟候选目录，供双框架共享。
- `apps/web-react/src/studio/StudioPage.tsx` / `apps/web-vue/src/studio/StudioPage.vue`：选取或清除模拟 Tag 绑定；两端 `studio.css` 新增选择控件样式。
- `packages/core/test/editor.test.ts`：新增六项绑定编辑与错误路径回归用例。

## V0.2 第十四批：多页面 Studio

- `packages/core/src/editor.ts`：`EditorSnapshot.activePageId`、页面创建/重命名/切换/删除及跨页面文档撤销历史；几何与框选支持可选 `pageId`。
- `packages/core/src/snap.ts`：`resolveDragSnap` 可以按 `pageId` 限定参考图元，旧调用仍默认第一页。
- `packages/runtime/src/runtime.ts`：`svgDataUrl` 可指定要渲染的工程页面，Runtime 旧调用继续展示第一页。
- `apps/web-react/src/studio/StudioPage.tsx`、`apps/web-vue/src/studio/StudioPage.vue`：页面导航与编辑作用域，保留双框架对等；两份 `studio.css` 增加导航样式。
- `packages/core/test/editor.test.ts`、`packages/runtime/test/runtime.test.ts`：页面隔离、工程级 ID、边界、历史以及 SVG 选页回归。
- `docs/adr/0022-multi-page-editor-scope.md`：解释会话态与 JSON 持久化的边界。

## V0.2 第十五批：页面复制、排序与跨页面图元复制

- `packages/core/src/editor.ts`：共享的工程级 ID 收集和重新分配、`cloneNodes` 组合重映射，以及 `DocumentEditor.duplicatePage/movePage/copySelectedToPage`。通过既有 Parser 和撤销历史原子提交。
- `apps/web-react/src/studio/StudioPage.tsx`、`apps/web-vue/src/studio/StudioPage.vue`：双框架页面复制、前移/后移按钮和跨页图元目标选择；相同中文错误与安全限制。
- `apps/web-react/src/studio/studio.css`、`apps/web-vue/src/studio/studio.css`：复制目标选择区共用版式。
- `packages/core/test/editor.test.ts`：新增 15 项页面副本、排序、复制选中、不同画布整体平移、组合保真和错误路径回归测试。
- [ADR-0023](adr/0023-page-copy-and-reordering.md)：记录全工程 ID 重映射、复制布局、默认 Runtime 页面及保存边界。

## V0.2 第十六批：Studio 会话图元剪贴板

- `packages/core/src/editor.ts`：`DocumentEditor.copySelected/cutSelected/pasteClipboard`、`EditorSnapshot.hasClipboard`；复用 `cloneNodes` 与全工程占用 ID 收集，保证同页/跨页安全复制和撤销历史。`loadDocument` 成功后清空剪贴板。
- `apps/web-react/src/studio/StudioPage.tsx` 与 `apps/web-vue/src/studio/StudioPage.vue`：剪贴板按钮和 `Ctrl/Cmd+C/X/V`，与现有输入控件及快捷键过滤兼容。
- `packages/core/test/editor.test.ts`：13 项复制、剪切、重复偏移、组合保真、跨页与边界、失败原子性、导入清理和 JSON 无剪贴板状态回归。
- [ADR-0024](adr/0024-session-node-clipboard.md)：会话边界、偏移策略和系统剪贴板隔离决策。

## V0.2 第十七批：图元锁定与可见性

- `packages/core/src/document.ts`：`STUDIO_NODE_STATE_KEY`、`studioNodeLocked/studioNodeVisible` 与共享 Parser 对 `props.__scadaStudio` 的严格校验。
- `packages/core/src/editor.ts`：`setSelectedLocked/setSelectedVisible` 两项可撤销批量命令，锁定提交保护、几何/图层排序与复制删除限制，隐藏框选过滤。
- `packages/core/src/snap.ts`：拖动吸附排除隐藏参考对象并拒绝移动锁定图元。
- `packages/core/src/svg.ts`：SVG Runtime 仅渲染可见图元，锁定不影响可见图元的只读显示。
- `apps/web-react/src/studio/StudioPage.tsx` 与 `apps/web-vue/src/studio/StudioPage.vue`：图层状态标记、锁定/可见性批量按钮及受保护的鼠标/键盘操作，两端样式文件同步状态呈现。
- `packages/core/test/document.test.ts`、`editor.test.ts`、`svg.test.ts`：Schema、核心锁定保护、批量历史、隐藏 SVG 与兼容性测试，共增加 19 项单测源码。
- [ADR-0025](adr/0025-node-lock-visibility.md)：描述状态放置、编辑安全与旧 Runtime 兼容性限制。

## V0.2 第十八批：图层精确排序与组合整体移动

- `packages/core/src/editor.ts`：共享 `DocumentEditor.moveLayer` 按目标边界插入源图元/组合；统一已锁定图元原始层序保护；旧 `reorderSelected` 对完整单组采用整体移动。
- `apps/web-react/src/studio/StudioPage.tsx`、`apps/web-vue/src/studio/StudioPage.vue`：图层列表逆序、原生拖放、目标位置指示和精确排序操作区；两端保持同一编辑命令及中文提示。
- `apps/web-react/src/studio/studio.css`、`apps/web-vue/src/studio/studio.css`：图层插入线、拖动柄及排序目标表单样式。
- `packages/core/test/editor.test.ts`：新增 17 项前后插入、组合源/目标、原四按钮兼容、锁定边界、隐藏节点、跨页隔离与 JSON 往返回归。
- [ADR-0026](adr/0026-precise-layer-order.md)：定义同页层序、组合连续移动与工业安全边界。

## V0.2 第十九批：组合树形图层管理

- `packages/core/src/layer-tree.ts`：导出 `buildLayerTree` 与 `LayerTreeGroup/LayerTreeNode`，按真实绘制顺序构建非持久化的组合树、过滤搜索、成员统计和层序不连续提示。
- `packages/core/src/index.ts`：公开图层树投影 API，供 Vue/React 适配层复用而不引入框架依赖。
- `packages/core/test/layer-tree.test.ts`：13 项组合树顺序、搜索、状态聚合、无污染，以及与编辑器选择/解组/撤销、跨页编辑的回归测试。
- `apps/web-react/src/studio/StudioPage.tsx` 与 `apps/web-vue/src/studio/StudioPage.vue`：可折叠组标题和成员行、搜索定位、组选中同步、临时会话清理及保留原有 HTML5 拖拽。
- 两份 `apps/web-*/src/studio/studio.css`：组合缩进、搜索区、折叠控件与图层列表滚动样式。
- [ADR-0027](adr/0027-layer-group-tree-projection.md)：说明树只做视图投影而非嵌套工程 Schema，并记录历史层序兼容性。

## V0.2 第二十批：TDesign UI 选型与共享属性元数据

- `pnpm-workspace.yaml`：新增四个 TDesign UI/图标包固定版本的 Catalog；`apps/web-react/package.json` 和 `apps/web-vue/package.json` 分别引用对应 UI 及图标包。
- `apps/web-react/src/studio/StudioPage.tsx`：首批替换 TDesign React 属性按钮、受控文本与搜索 `Input`、清除 `CloseIcon`，仅在 Studio 导入官方 CSS。
- `apps/web-vue/src/studio/StudioPage.vue`：对等使用 Vue Next `TButton/TInput`、Vue 版 `CloseIcon` 和官方 CSS；继续复用 Core 编辑命令和原几何/Tag 表单。
- 两份 `apps/web-*/src/studio/studio.css`：Studio 局部工业深色 TDesign 主题变量与输入/按钮样式；不改变运行时 SVG 样式。
- `packages/core/src/editor.ts`：统一导出 `GEOMETRY_PROPERTY_FIELDS`，替换双端五项几何名称的重复定义；`packages/core/test/editor.test.ts` 增加共享属性字段契约测试。
- `AGENTS.md` 与 [ADR-0028](adr/0028-tdesign-dual-framework-ui.md)：正式记录维护者新 UI 选型，避免未来误把 React Ant Design 当作已决定。
- `pnpm-lock.yaml`：因当前 Agent 环境无法联网安装，需要维护者 Windows 首次安装生成并提交，正式冻结安装前的必要前置工作。

## V7 品牌主题（ADR-0029）

- `packages/runtime/src/theme.css`：统一品牌颜色和工业深色工作台语义变量。
- `packages/runtime/src/runtime.css`：全局导航、监控页及公共交互引用共享主题变量。
- `apps/web-react/src/studio/studio.css`、`apps/web-vue/src/studio/studio.css`：TDesign 深色主题、画布操作和几何交互颜色统一。
- `apps/web-react/public/favicon.svg`、`apps/web-vue/public/favicon.svg`：V7 品牌包原版 SVG；同一图标也由各 Web 的 `public/brand/favicon.svg` 提供导航标志。
- 两套 Web 的 `main.ts(x)`：先导入 `@adui/normalize.css` 默认 Normalize，再导入共享 Runtime CSS。

## Tailwind CSS 与全视口 Studio（ADR-0030）

- `packages/tailwind/package.json`、`src/styles.css`、`src/vite.ts`：共享 `@adui/tailwind` 包导出 Tailwind v4 无 Preflight 主题及 Vite 插件；显式收集 Vue/React 工具类。
- 两端 `main.ts(x)` 和 `vite.config.ts`：分别导入 `@adui/tailwind/styles.css` 和 `@adui/tailwind/vite`，不保留重复的本地 Tailwind CSS。
- `scripts/check-shared-config.mjs`：补充共享包导出、两端接入及 CSS 导入顺序静态契约。
- `pnpm-workspace.yaml`：统一固定版本，工作区共享包集中声明依赖。
- 两端 `App`：Studio 视口容器固定为动态视口高度；Runtime 保留可滚动页面。
- 两端 `StudioPage`：使用 Tailwind 布置顶部工具栏、三栏工作区和各自滚动的侧栏/画布，特殊 SVG/TDesign 样式仍保留原 CSS。

## V0.2 Studio 专业工作区重排（ADR-0031）

- `packages/tailwind/src/studio.css`：共享画布优先的工作台布局、悬浮菜单、可滚动图层树、属性面板、底部状态栏及窄屏响应式；由 `@adui/tailwind/studio.css` 导出。
- `apps/web-react/src/studio/StudioPage.tsx`、`apps/web-vue/src/studio/StudioPage.vue`：分别接入工程/页面操作菜单、图层辅助区、独立画布滚动区、可折叠高级属性和左右面板显隐；保留原编辑命令与 SVG 图元行为。
- 两份 `studio.css`：仅保留 TDesign 局部主题、图层行细节与 SVG 控制点；工作台布局统一使用共享样式。
- `scripts/check-shared-config.mjs`：增加新布局区域及共享 CSS 入口静态约束。

## V0.2 Studio 无滚动画板与操作分组（ADR-0032）

- `packages/core/src/studio-viewport.ts`：框架无关的 `studioViewBox` 和 `clampStudioPan` 视图计算，不修改工程 Schema 与图元坐标。
- `packages/core/test/studio-viewport.test.ts`：缩放、平移、边界限制和非法输入测试。
- `packages/tailwind/src/studio.css`：左 252px、右 320px 固定侧栏与中央自适应布局；通过 CSS 容器查询让画板保持 16:9，禁止中央滚动。
- Vue/React `StudioPage`：共享 Core SVG `viewBox` 缩放，中键或 Alt+空白处平移；合并视图设置菜单和自动保存入口。
- `scripts/check-shared-config.mjs`：补充画板比例、固定栏宽和双端 SVG 视图处理静态契约。

## V0.2 中央画布满尺寸修正（ADR-0033）

- `packages/tailwind/src/studio.css`：中央画布容器与 SVG 宽高 100%，删除原 16:9 独立外框及内边距，保持背景连续。
- `scripts/check-shared-config.mjs`：静态校验更新为满宽、满高、无滚动且不约束外框比例。
- 原 SVG `viewBox`、工程页面比例和双端编辑逻辑保留，避免图元变形。

## V0.2 全视口网格与工程页面分离（ADR-0034）

- `packages/core/src/studio-viewport-rect.ts`：根据实际 SVG 工作区宽高、工程页面大小及缩放/平移，计算等比、完整的 `viewBox` 范围。
- `packages/core/test/studio-viewport-rect.test.ts`：覆盖不同宽高比、缩放、平移和异常参数。
- React `StudioPage.tsx`、Vue `StudioPage.vue`：使用 `ResizeObserver` 更新可见视区；工作区网格矩形跟随 `visibleRect` 而非 `page.size`。
- `packages/tailwind/src/studio.css`：共享 `studio-page-boundary` 辅助线视觉，保留全屏画布与固定侧栏。
- `scripts/check-shared-config.mjs`：检测两端实际视口监听、全工作区网格和工程边界。

## 双框架 Studio 浏览器冒烟测试

- `scripts/test-studio-browser.mjs`：使用 Node.js 原生 WebSocket 和 Chrome/Edge 调试协议启动隔离浏览器，自动检查 React/Vue 画布布局、网格、缩放、面板和图层选择。
- `pnpm run test:browser`：独立运行入口，暂不强制纳入 `ready`，避免在无 GUI 浏览器的环境下阻塞原有构建质量链。

## V0.3 双框架工程互通浏览器验收

- `scripts/test-studio-browser.mjs --interop`：复用既有 Chrome/Edge 隔离浏览器、Vue/React Studio 导航与 CDP，实现真实文件导出 Blob 捕获、File/DataTransfer 导入、双端新增图元与双向 JSON 往返、非法 JSON 原子拒绝。
- `pnpm run test:interop`：专门验证 FR-013，独立于 `pnpm run test:browser` 布局检查和 `pnpm run ready` 构建链路。

## V0.3 工程快照基础（ADR-0035）

- `packages/core/src/project-snapshot.ts`：当前 Schema 严格校验的结构化结果，深冻结快照、稳定 SHA-256 摘要及外部快照严格回读；无 DOM、Vue/React 或服务端仓储依赖。
- `packages/core/test/project-snapshot.test.ts`：新增加 10 项非法输入、快照只读、哈希一致性与篡改、时间/修订号/大小边界测试。
- `packages/core/src/index.ts`：统一导出类型和函数，供未来 Vue/React 与 NestJS 共享，不改变现有 Runtime 行为。

## V0.3 第三批：本地历史版本仓储

- `packages/core/src/project-version-repository.ts`：项目级历史版本仓储接口、历史摘要及倒序分页参数；不引入数据库或框架依赖。
- `packages/draft-storage/src/version-repository.ts`：新 `DexieProjectVersionRepository`，独立 IndexedDB 存储历史与最新修订号，WebCrypto 事务外完成，事务内 CAS + 只追加；`ProjectVersionConflictError`。
- `packages/draft-storage/test/indexeddb-version.test.ts`：13 项真实 fake-indexeddb 版本仓储单测，覆盖并发、跨实例重开、分页、数据隔离、篡改与故障边界。
- `packages/core/src/index.ts` 和 `packages/draft-storage/src/index.ts`：统一导出新接口与实现；现有草稿仓储仍保持原来的导出与数据库。

## V0.3 第四批：Studio 版本历史界面

- `packages/core/src/project-version-compare.ts`：框架无关的同工程 JSON 内容比较与页面/图元/绑定数量摘要。
- `packages/core/test/project-version-compare.test.ts`：4 项比较单测。
- `apps/web-react/src/studio/StudioPage.tsx`、`apps/web-vue/src/studio/StudioPage.vue`：双端版本创建、倒序列表、差异查看和确认载入；不改 Schema/草稿事务。
- `packages/tailwind/src/studio.css`：两个框架共用的历史菜单布局及响应样式。
- `scripts/test-studio-browser.mjs --versions`：隔离浏览器进行两套 Studio 的本地历史创建/取消/载入完整交互验收；`package.json` 公开 `pnpm run test:versions`。

## V0.3 第五批：历史恢复安全回归

- `apps/web-react/src/studio/StudioPage.tsx` / `apps/web-vue/src/studio/StudioPage.vue`：在 JSON 异步读取阶段持有现有草稿操作锁，且历史操作不得与草稿/导入动作重叠。
- `packages/core/test/draft-repository.test.ts`：新增 2 项确定性自动保存停写和故障处理单测。
- `scripts/test-studio-browser.mjs --versions-safety`：真实浏览器双框架自动保存与历史恢复、持久化、Origin 隔离、存储权限异常、导入互斥验收；根 `test:versions:safety` 暴露命令。

## V0.3 第七批：双标签页浏览器故障回归

- `scripts/test-studio-browser.mjs --multitab`：复用隔离 Chrome/Edge profile 创建第二个真实标签页，检查 Vue/React 自动保存的外部通知、IndexedDB CAS、删除重建与模拟故障恢复；临时替换浏览器接口会在测试后恢复。
- `package.json`：增加 `pnpm run test:multitab` 作为独立浏览器验收入口；`ready` 不默认要求图形浏览器或两套开发服务器。
- `docs/adr/0039-multitab-browser-safety.md`：记录验证范围、故障模拟方法与真实环境限制。

## V0.3 第八批：服务端工程保存输入契约

- `packages/core/src/server-project-contract.ts`：未来 NestJS 可共享的严格工程保存请求校验；仅 `expectedRevision` 与 `document`，校验路由 ID、Schema 和 UTF-8 容量，不执行权限判断或写库。
- `packages/core/test/server-project-contract.test.ts`：覆盖首次/后续保存、字段白名单、伪造权限字段、无效修订号、路由不一致、旧 Schema、非法图元和超限内容。
- `packages/core/src/index.ts`：导出共享请求契约，不新增 NestJS 路由、依赖或数据库。
- [ADR-0040](adr/0040-server-project-contract.md)：记录候选 REST、可信身份来源、数据库 CAS 与后续实现门槛。

## V0.3 第九批：工程级访问策略与数据库方案

- `apps/server/src/projects/project-access-policy.ts`：服务端纯权限判断，按租户、工程、主体和明确权限默认拒绝，不引入 NestJS 路由或 Core 依赖。
- `apps/server/src/projects/project-access-policy.spec.ts`：11 项权限策略回归，覆盖授权读取/写入、只读、无身份、无授权、跨租户/工程/主体、未知权限与恶意标识符。
- [ADR-0041](adr/0041-project-persistence-access-model.md)：候选 PostgreSQL 四表复合键、事务 CAS、授权撤销串行化与审计一致性；设计文件并非数据库迁移。

## V0.3 第十批：Prisma + PostgreSQL 初始工程模型

- `apps/server/prisma/schema.prisma`：工程、权限、版本快照、成功提交审计、正式发布状态和发布事件六个 PostgreSQL Prisma 模型。
- `apps/server/prisma.config.ts`：按现有根 `.env` 读取 Prisma CLI 连接配置；未配置数据库不初始化连接。
- `apps/server/prisma/migrations/`：首次迁移 SQL 和 provider 锁，包含由 PostgreSQL 执行的额外 CHECK 约束。
- `deploy/docker/compose.postgres.dev.yaml`：本机隔离开发 PostgreSQL（loopback、独立命名卷、必须显式配置口令）。
- 根 `db:validate` / `db:generate` / `db:migrate:deploy` / `db:migrate:status` / `db:dev:up` / `db:dev:down`：独立数据库运维入口，不默认执行数据库迁移。
- [ADR-0042](adr/0042-postgresql-prisma-foundation.md)：版本选择、安全边界及验证依赖。

## V0.3 第十一批：PrismaService 与受控版本事务仓储

- `apps/server/src/database/prisma.service.ts`：NestJS 单实例 Prisma 7 Client 的初始化与释放（使用现有 PostgreSQL Adapter）。
- `apps/server/src/projects/prisma-project-version-store.ts`：工程行锁、ACL 复核、CAS、快照/水位/成功审计事务原子性，以及授权读取与摘要复核。
- `apps/server/src/projects/project-persistence.module.ts`：未导入 AppModule 的独立模块，不开放业务 HTTP API。
- `apps/server/src/projects/prisma-project-version-store.spec.ts`：14 项无需数据库的事务仓储模拟单测。
- `apps/server/test/prisma-project-version.db-spec.ts`、`apps/server/vitest.config.db.ts`：5 项只针对显式隔离 PostgreSQL 测试库运行的真实 DB 回归。
- 根 `test:db`、`ready` 和 server `db:generate`：保证 Prisma Client 在新工作区构建前生成；见 [ADR-0043](adr/0043-prisma-project-transaction-store.md)。

- `deploy/docker/Dockerfile.server`：运行镜像增加共享 `packages/core` 包清单与源码，防止工作区依赖在生产运行层缺失。

### 第十一批补充：数据库中文注释与 Lint Mock 修复

- `apps/server/prisma/schema.prisma`：六个业务模型及其全部字段、关联属性的中文 `///` 文档说明。
- `apps/server/prisma/migrations/20261112170000_add_chinese_table_comments/migration.sql`：新增不触及历史数据的中文 PostgreSQL 表、列、索引注释迁移。
- `apps/server/src/database/prisma-schema-comments.spec.ts`：2 项无数据库静态单测，校验新旧业务模型属性的中文说明及迁移 `COMMENT ON` 覆盖。
- `apps/server/test/prisma-project-version.db-spec.ts`：增加 PostgreSQL `pg_description` 查询，验证业务表/列注释在隔离真库中生效。
- `apps/server/src/projects/prisma-project-version-store.spec.ts`：7 处 Vitest Mock 显式函数泛型，保留现有业务测试逻辑。

### 第十一批补充：Core Node 构建与 TS5097 修复

- `packages/core/tsconfig.build.json`：复用 Core 原配置，生成 `dist/*.js` 和 `dist/*.d.ts`，显式重写相对导入的 `.ts` 扩展名。
- `packages/core/package.json`：`node` 条件导出 Core 编译产物；默认条件保留前端原始 TypeScript 源码，两个公共子路径均保持语义兼容。
- `package.json`：新增 `build:core`，`ready`、`prepare` 和常用测试脚本自动生成 Node 构建产物。
- `apps/server/package.json`：独立 NestJS 类型检查、构建和开发启动前先编译 Core。
- `deploy/docker/Dockerfile.server`：最终容器层改为复制 Core `dist`，避免 Node 在运行时加载 workspace TypeScript 源文件。
- `scripts/check-shared-config.mjs`：检查 Core 条件出口、构建选项和服务端脚本的自动生成链，防止后续回退触发 `TS5097`。

## V0.3 第十二批：真实事务与容器安全验收

- `apps/server/src/database/prisma.service.spec.ts`：新增无数据库配置缺失单测。
- `apps/server/test/prisma-project-version.db-spec.ts`：在原 6 项隔离 PostgreSQL 测试基础上新增 3 项：审计 CHECK 失败后的真实回滚、撤销授权与保存竞争、连接不可达及资源释放。使用独立随机租户，继续拒绝普通开发库。
- `scripts/test-server-container.mjs`：根目录显式 Docker 服务端隔离验证命令的宿主机入口。
- `apps/server/container-smoke.mjs`：仅供镜像内运行的健康/依赖/关闭路由烟测代码。
- `deploy/docker/Dockerfile.server`：仅增加独立烟测脚本的运行时 COPY，不调整正式 CMD。
- 根 `package.json` 的 `test:docker:server`：独立于 `ready` 和 `test:db`，无需数据库或工业网络。
- [ADR-0044](adr/0044-prisma-transaction-security-regression.md)：本批设计与验收边界。

## V0.3 第十三批：服务端可信身份与工程 Guard

- `apps/server/src/auth/auth-session.service.ts`：短期会话签发、服务端 SHA-256 摘要验证、撤销和主体禁用检查；没有公开签发路由。
- `apps/server/src/auth/scada-session.guard.ts`：严格解析 HTTP Bearer，建立可信 `scadaPrincipal`。
- `apps/server/src/auth/scada-project.guard.ts`：按租户/工程/主体查询数据库显式 ACL，缺失元数据/无授权默认拒绝。
- `apps/server/src/auth/require-project-permission.decorator.ts`：确保受保护工程路由未来先 Session Guard，再 Project Guard。
- `apps/server/src/auth/scada-identity.module.ts`：未导入 AppModule 的独立 NestJS 模块。
- `apps/server/src/auth/scada-identity.spec.ts`：10 项无需数据库的会话及 Guard 单元测试。
- `apps/server/prisma/schema.prisma`：新建两张有中文 `///` 属性注释的业务模型。
- `apps/server/prisma/migrations/20261113000000_trusted_identity_sessions/migration.sql`：两张表、12 个实际字段、中文元数据、FK/CHECK/索引的独立增量迁移。
- `apps/server/test/prisma-project-version.db-spec.ts`：新增 2 项独立 PostgreSQL 会话摘要、撤销、主体停用和过期验证。
- `apps/server/test/app.e2e-spec.ts` 与 `apps/server/container-smoke.mjs`：验证会话签发 API 与既有工程/设备写入 API 继续保持关闭。
- [ADR-0045](adr/0045-trusted-session-and-project-guard.md)、[依赖清单](DEPENDENCY_SELECTION.md) 记录阶段化安全选型。

## V0.3 第十四批：日志、OpenAPI 与安全头

- `apps/server/src/observability/http-logging.config.ts`：Pino HTTP 配置、日志等级白名单、服务端请求 ID、白名单日志字段与敏感字段脱敏。
- `apps/server/src/observability/http-logging.config.spec.ts`：4 项日志配置测试，涵盖 Pretty 测试线程隔离及请求日志白名单。
- `apps/server/src/openapi/scada-openapi.ts`：Swagger 本机受控开关与动态文档注册。
- `apps/server/src/openapi/scada-openapi.spec.ts`：2 项文档访问策略测试，拒绝生产环境和非回环监听。
- `apps/server/src/security/http-security.ts`：Helmet 安全头，开发 Swagger UI 局部 CSP 兼容。
- `apps/server/src/main.ts`、`apps/server/src/app.module.ts`、`apps/server/src/app.controller.ts`：正式启动日志桥接、Helmet 与健康路由的 OpenAPI 说明。
- `apps/server/test/app.e2e-spec.ts`：新增响应安全头、请求关联 ID、Swagger 默认拒绝与本机显式启用检查。
- `apps/server/container-smoke.mjs`：隔离容器复查安全头、请求 ID 与 Swagger JSON 路由关闭。
- 根 `.env.example`、`scripts/check-env-config.mjs`：增加日志级别和 API 文档开关的统一配置与校验。
- `pnpm-workspace.yaml`、`apps/server/package.json`：服务端新增七项依赖均使用 Catalog，已由维护者 Windows pnpm 12 生成并提交锁文件。
- [ADR-0046](adr/0046-pino-openapi-http-security.md) 记录依赖和安全边界。

## V0.3 第十五批：服务端安全启动配置

- `apps/server/src/config/server-startup.config.ts`：纯函数读取并校验监听端口、主机与本机 Swagger 策略；不直接加载环境文件。
- `apps/server/src/config/server-startup.config.spec.ts`：5 项无数据库配置回归，覆盖默认、优先级、非法端口、非法主机及 Swagger 默认关闭。
- `apps/server/src/main.ts`：先从根目录加载 `.env`，再动态导入 `AppModule`，修复 Pino 初始化配置读取时序。
- `scripts/check-env-config.mjs`：静态检查根环境变量先于动态模块导入，并检查运行时配置入口。
- [ADR-0047](adr/0047-server-configuration-startup.md)：说明启动时序和安全回归要求。

## V0.3 第十六批：身份和工程安全事件白名单

- `apps/server/src/security/scada-security-audit.ts`：固定枚举的安全事件契约、严格操作/结果/原因组合校验、四字段只读安全记录与 NestJS 日志适配；不记录请求或主体敏感字段。
- `apps/server/src/security/scada-security-audit.spec.ts`：4 项白名单、非法枚举、结果组合及额外凭据字段过滤单测。
- `apps/server/src/auth/scada-session.guard.ts`：会话凭据格式、失效和允许决策的固定审计原因；不传原始 Bearer。
- `apps/server/src/auth/scada-project.guard.ts`：权限元数据缺失、无主体、无效范围、ACL 拒绝与允许结果的固定审计原因；不记录工程路径。
- `apps/server/src/auth/scada-identity.module.ts`：仅在未挂载正式 HTTP 服务的身份模块中注入审计服务，不开放任何新接口。
- `apps/server/src/auth/scada-identity.spec.ts`：新增 2 项 Guard 审计单测，覆盖脱敏、撤销令牌及跨租户拒绝；现有测试继续有效。
- [ADR-0048](adr/0048-security-audit-event-boundary.md)：区分诊断事件与正式事务持久化安全审计。

## V0.3 第十七批：Zod + NestJS 12 原生 Standard Schema

- `pnpm-workspace.yaml` / `apps/server/package.json`：只保留 `zod@4.6.7` 的 Catalog/服务端运行依赖；`nest-zod` 因实际 Swagger 适配故障及 Peer 不兼容已移除，待维护者重新生成并提交锁文件。
- `apps/server/src/config/server-startup.config.ts`：使用 Zod 校验端口和监听主机，仅当值为 `undefined` 时应用默认值；非法 `null` 必须拒绝，固定中文异常不回显输入。
- `apps/server/src/config/server-startup.config.spec.ts`：原有 5 项测试 + 新增 4 项边界回归，涵盖非法输入类型、变量优先级、敏感值过滤和数字表示。
- `apps/server/src/validation/standard-schema-integration.spec.ts`：测试专用 Controller + 4 项 NestJS 原生 Schema 请求校验、参数转换、响应过滤与 OpenAPI 测试；不属于正式路由。
- [ADR-0049](adr/0049-zod-server-runtime-validation.md)：记录实测失败、移除不兼容适配器及后续锁文件和验收边界。

## V0.3 第十八批：NestJS HTTP 就绪探针

- `apps/server/src/health/http-readiness.indicator.ts`：只跟踪 NestJS HTTP 子系统应用初始化与关闭生命周期；不访问数据库、Redis 或工业设备。
- `apps/server/src/health/http-readiness.controller.ts`：新增 `GET /health/ready`，通过 `@nestjs/terminus` 返回标准就绪/不可用响应，禁止缓存。
- `apps/server/src/health/http-readiness.indicator.spec.ts`：3 项启动前、启动完成、关闭流程状态测试。
- `apps/server/src/app.module.ts`：只增加 `TerminusModule`、就绪探针及其 Controller；原 `/health` 不变。
- `apps/server/test/app.e2e-spec.ts`：新增 2 项就绪/关闭端到端测试，受控 Swagger 增加探针契约；原 8 项持续回归。
- `apps/server/container-smoke.mjs`：隔离容器验证存活与 HTTP 就绪及安全头；继续确认未开放接口返回 404。
- `pnpm-workspace.yaml`、`apps/server/package.json`、`pnpm-lock.yaml`：声明 `@nestjs/terminus@12.1.0` Catalog 和生产依赖，维护者已通过 Windows pnpm 正式生成、提交锁文件，并经 Docker 冻结安装/隔离烟测验证。
- [ADR-0050](adr/0050-http-readiness-terminus.md)：区分 HTTP 就绪、数据库依赖和工业设备健康，解释暂缓全局限流的原因。

## V0.3 第十九批：Node HTTP 限制与 NestJS 关闭请求保护

- `apps/server/src/security/http-server-policy.ts`：集中维护 `SCADA_NEST_HTTP_OPTIONS` 与 Node 原生 HTTP 接收/连接限制，应用启动前一次性设置，避免静默使用过大的默认上限。
- `apps/server/src/security/http-server-policy.spec.ts`：3 项无数据库单测覆盖资源限制、SSE 不受响应超时影响和策略幂等。
- `apps/server/src/main.ts`：在原根 `.env` / Pino / Swagger 启动流程中启用 `return503OnClosing`、调用 `applyHttpServerPolicy`，不注册新业务路由。
- `apps/server/test/http-server-policy.e2e-spec.ts`：2 项真实 Node HTTP Server 端到端用例，验证策略、探针及关闭流程内新请求 503 和 `Connection: close`，测试屏障在 `finally` 中释放。
- `apps/server/container-smoke.mjs`：Docker `--network none` 隔离环境读取实际 Node Server 属性并复核健康/未开放接口，使用相同的启动选项。
- [ADR-0051](adr/0051-http-ingress-shutdown-policy.md)：解释 Node 资源边界、Nest 原生关闭保护及生产级限制。

## V0.3 第二十批：Linux 容器 SIGTERM 测试与 PR Assignee 规则

- `apps/server/src/main.ts`：正式服务保留所有现有关闭钩子，改为 NestJS 12 原生 `enableShutdownHooks([], { useProcessExit: true })`，只有完成关闭生命周期后才以退出码 0 正常结束。
- `apps/server/container-signal-probe.mjs`：第二阶段测试脚本，仅在容器网络内回环轮询 HTTP 存活与就绪，并验证未开放的设备写入接口为 404。
- `deploy/docker/Dockerfile.server`：将测试专用回环探针带入隔离镜像，不改变正式服务默认 CMD 或生产监听地址。
- `scripts/test-server-container.mjs`：保留现有 `--network none` 隔离烟测，新增正式 Node PID 1 容器 SIGTERM/退出码 0 检查，并通过动态名称和 `finally` 清理容器。
- `AGENTS.md`：强制所有由 AI 创建的 PR（包括 Draft）即时指派 GitHub `@adui-dev` 并核对 Assignee；PR 未经明确授权不得合并。
- [ADR-0052](adr/0052-linux-sigterm-container-shutdown.md)：记录官方关闭选项、默认退出码变化及 Docker 信号验收范围。

## V0.3 第二十一批：NestJS 本机只读模拟工程与 Tag SSE

- `apps/server/src/demo/local-demo-access.ts`：严格限制独立环境开关、非生产与服务端回环监听。
- `apps/server/src/demo/local-demo-telemetry.service.ts`：复用 Core 的水处理工程、模拟器和 TagStore；实现每秒模拟、8 秒数据中断、STALE 恢复以及 NestJS 关闭定时器清理。
- `apps/server/src/demo/local-demo-telemetry.controller.ts`：只读模拟工程、Tag 快照、NestJS `@Sse` 实时事件；事件与 Core `TagChange` 格式一致。
- `apps/server/src/demo/local-demo-telemetry.module.ts`：独立模拟模块，**不由默认正式 AppModule 注册**。
- `apps/server/src/app.module.ts`：保留正式应用路由，额外声明只用于本机显式开启的 `LocalDemoAppModule`。
- `apps/server/src/main.ts`：解析根 `.env` 后根据独立开关与实际监听主机选择根模块，保留 Swagger、日志、安全头和优雅关闭。
- `apps/server/src/demo/*.spec.ts`：2 项开关策略与 4 项模拟生命周期测试；`apps/server/test/local-demo-telemetry.e2e-spec.ts`：4 项 REST/SSE/Swagger 集成测试；原 `app.e2e-spec.ts` 补 1 项默认路由 404。
- `.env.example` 和 `scripts/check-env-config.mjs`：新增统一根配置及布尔校验，不修改其它用户配置。
- [ADR-0053](adr/0053-local-readonly-demo-telemetry.md)：审查本机开发模式、数据质量及工业安全边界。

## V0.3 第二十二批：Runtime 只读 Tag 数据源抽象

- `packages/runtime/src/tag-source.ts`：只读数据源接口、可关闭订阅句柄和仅允许 `standalone` / `nest-local` 两个固定同源 SSE 路径预设；工程 fetch 禁缓存、可取消且拒绝 HTML。
- `packages/runtime/src/runtime.ts`：原 DemoRuntime 改从注入的数据源读取工程与订阅事件，默认原 `/demo` 不变；Core TagStore 统一验证 snapshot/delta；按代次屏蔽旧回调，断线需先收到新 snapshot。
- `packages/runtime/src/index.ts`：公开工厂和只读契约供 Vue/React 以及未来受控数据源适配使用。
- `packages/runtime/test/tag-source.test.ts`：4 项测试验证两个固定路径、网络失败、不接受任意设备 URL 与 AbortSignal。
- `packages/runtime/test/tag-source-runtime.test.ts`：7 项测试验证事件传递、断线恢复、坏消息关闭、加载中止、旧会话隔离、同步失败回收和 snapshot 门槛。
- `apps/web-react/src/runtime/RuntimePage.tsx` / `apps/web-vue/src/runtime/RuntimePage.vue`：代码不变，继续默认调用 `new DemoRuntime(listener)`；`packages/runtime/src/offline.ts` 仍为 Tauri 离线模拟。
- `apps/server/src/demo/*`：第二十一批受控本机模拟接口无变更，`nest-local` 预设不取消其服务端安全开关。详见 [ADR-0054](adr/0054-readonly-tag-source-adapters.md)。

## V0.3 第二十三批：SSE 心跳、传输与数据静默双计时器

- `examples/water-treatment/server.mjs`：独立水处理模拟 SSE 每 5 秒广播具名 heartbeat；关闭时清理心跳计时器，固定模拟工程与 Tag 协议不变。
- `apps/server/src/demo/local-demo-telemetry.controller.ts`：NestJS 本机非生产受控 SSE 每条订阅额外发送具名 heartbeat，订阅释放时清理计时器和 TagStore 监听器；不改变服务端安全开关。
- `apps/server/src/demo/local-demo-telemetry.controller.spec.ts`：验证 NestJS SSE 快照、心跳、取消订阅时的 timer/监听器释放。
- `packages/runtime/src/tag-source.ts`：EventSource 通过 heartbeat 事件刷新 15 秒传输静默窗口，超时重建原有同源连接，旧实例消息无效。
- `packages/runtime/src/runtime.ts`：独立 12 秒 Tag 数据超时监测，数据质量为 STALE 时提供 `stale` 状态与中文提示，不将心跳视为 Tag 更新。
- `packages/runtime/src/runtime.css`：Vue/React 共用的 `stale` 状态红色警示样式，避免 Tag 超时时沿用普通状态色。
- `packages/runtime/test/tag-source.test.ts`：新增 5 项具名心跳、传输静默、原生错误、同步停止及清理回归。
- `packages/runtime/test/tag-source-runtime.test.ts`：新增 3 项数据静默、空增量/STALE、网络重连与定时器回归。
- `packages/runtime/test/runtime.test.ts`：补充中文 `stale` 状态映射断言。详见 [ADR-0055](adr/0055-sse-heartbeat-and-tag-silence.md)。

## V0.3 第二十四批 · 浏览器 SSE 回归入口

- `scripts/test-runtime-sse-browser.mjs`：使用本机 Chrome/Edge 原生 EventSource 和 DevTools Protocol，对 Vue/React 两套运行时进行心跳保活、Tag 静默、传输静默重连及页面退出资源回收的浏览器自动化验证；仅在本机回环地址执行，不增加应用或服务端测试专用 API。
- `packages/runtime/src/tag-source.ts` 与 `packages/runtime/src/runtime.ts`：后台标签页恢复可见时分别复查 SSE 传输时间与 Tag 数据新鲜度，并在停止/关闭时回收 `visibilitychange` 监听。见 [ADR-0056](adr/0056-sse-browser-visibility-recovery.md)。

## V0.3 第二十五批 · SSE 容量保护与网络烟测

- `examples/water-treatment/sse-clients.mjs`：仅独立 Node 水处理模拟服务使用的客户端生命周期、32 路容量上限和 64 KiB 背压保护。
- `examples/water-treatment/sse-clients.test.mjs`：Node 内置测试器覆盖连接容量、关闭、广播隔离、写缓冲和异常；由 `test:sse:clients` 执行且包含在根 `ready` 中。
- `scripts/test-runtime-sse-network.mjs`：真实 HTTP SSE 六路订阅、心跳、断开隔离与新快照回归；默认直连本机模拟，`--proxy` 检查 Docker Nginx 的 React/Vue 两个代理。
- `examples/water-treatment/server.mjs`：在固定 `/events` 路由启用资源保护；不改变其他静态资源、工程快照或工业安全边界。详见 [ADR-0057](adr/0057-local-sse-capacity-and-proxy-validation.md)。

## V0.3 第二十六批 · TCP 传输静默回归入口

- `scripts/sse-fault-proxy.mjs`：仅本机 Node 测试使用的回环 TCP 透明代理，按连接隔离 SSE 下行字节，不修改运行环境与生产接口。
- `scripts/sse-fault-proxy.test.mjs`：Node 原生测试器回归 HTTP 透传、TCP SSE 下行阻断、其他连接隔离、关闭重入和非法目标拒绝；由 `test:sse:fault:unit` 执行并纳入根 ready。
- `scripts/test-runtime-sse-browser.mjs`：新增显式 `--transport-fault` 与 `--docker` 模式，分别运行真实 Vue/React 开发入口和 Docker Nginx 入口的半开样式浏览器恢复回归。
- `scripts/test-runtime-sse-network.mjs`：新增可选 `--soak` 六路 SSE 持续心跳/Tag 增量观测；默认网络烟测逻辑不变。详情见 [ADR-0058](adr/0058-tcp-sse-fault-and-soak-tests.md)。

## V0.3 第二十七批 · 本地实时链路诊断

- `packages/runtime/src/diagnostics.ts`：框架无关诊断类型、四质量统计、本地有效更新时间/年龄和中文格式化函数，不接触外部网络。
- `packages/runtime/src/runtime.ts`：单会话断连过程计数与接受有效 Tag 的本机时钟，按 `visibleSnapshot()` 输出含本地 STALE 的质量分布。
- `packages/runtime/src/offline.ts`：本机离线模拟复用诊断结构但无网络断连计数。
- `packages/runtime/test/diagnostics.test.ts`：纯诊断、数据年龄、断连阶段去重、旧序列、局部 STALE 和离线模式回归。
- `apps/web-react/src/runtime/RuntimePage.tsx`、`apps/web-vue/src/runtime/RuntimePage.vue`：双框架对等只读诊断面板；共用 `packages/runtime/src/runtime.css`。详见 [ADR-0059](adr/0059-runtime-local-diagnostics.md)。

## V0.3 第二十八批 · 会话状态时间线模块

- `packages/runtime/src/diagnostics.ts`：扩展 `RuntimeDiagnostics.statusEvents`，新增 `RuntimeStatusEvent`、20 条有界 `RuntimeStatusHistory`，独立于 UI 框架及网络协议。
- `packages/runtime/src/runtime.ts`：仅在状态发布时检查变化并记录本地时钟，新 `start` 清零，状态快照包含历史副本。
- `packages/runtime/src/offline.ts`：仅 `simulation` 事件，不记录伪造的重连/断流。
- `apps/web-react/src/runtime/RuntimePage.tsx` 和 `apps/web-vue/src/runtime/RuntimePage.vue`：对等渲染最近状态变化；`packages/runtime/src/runtime.css` 共享响应式时间线布局。
- `packages/runtime/test/diagnostics.test.ts`：状态去重、20 条限制、同毫秒序号、快照不回溯修改、重启与离线回归；`scripts/test-runtime-sse-browser.mjs` 扩展双框架 SSE 路径的状态事件断言。见 [ADR-0060](adr/0060-runtime-session-status-history.md)。

## V0.3 第二十九批 · Tag 定义目录

- `packages/core/src/tag-definition.ts`：Tag 数据类型、定义契约、稳定 ID 目录、内存重命名及实时值类型校验。
- `packages/core/src/tag-store.ts`：可选接入 `TagDefinitionCatalog`；`apply/replaceSnapshot` 在写入前校验类型，保持整批原子拒绝。
- `packages/core/src/demo-document.ts`：水处理演示三项 Tag 元数据及图元绑定槽候选。
- `packages/runtime/src/runtime.ts`、`offline.ts`：在线和离线模拟使用同一演示目录。
- `examples/water-treatment/server.mjs`：独立 SSE 模拟服务同样校验演示 Tag 类型。
- `apps/web-react/src/studio/StudioPage.tsx`、`apps/web-vue/src/studio/StudioPage.vue`：绑定候选展示类型、单位和描述；不增加独立目录逻辑。
- `packages/core/test/tag-definition.test.ts`：定义结构、重命名稳定 ID、类型校验、质量独立与原子拒绝。详见 [ADR-0061](adr/0061-tag-definition-catalog.md)。

## 2026-11-14 · 第三十一批项目 Tag 管理入口

- apps/web-react/src/studio/TagManager.tsx：React 项目 Tag 新增、编辑、删除表单，仅维护未保存草稿。
- apps/web-vue/src/studio/TagManager.vue：Vue 同等字段与命令入口，保持 Schema 与行为对等。
- apps/web-react/src/studio/StudioPage.tsx、apps/web-vue/src/studio/StudioPage.vue：将 TagManager 与共享 DocumentEditor 的 add/update/remove 命令连接，成功刷新状态，失败提示中文错误。
- scripts/test-studio-browser.mjs：新增 --tags 模式的真实浏览器表单回归，并从根 .env 读取开发端口。
- package.json：新增 test:tags:browser 测试入口。
- docs/adr/0063-studio-tag-management-dual-framework.md：记录第三十一批决策、兼容约束和验收边界。

## 2026-11-14 · 第三十二批旧工程迁移浏览器验收

- scripts/test-studio-browser.mjs：新增 --legacy 模式，使用隔离浏览器分别测试 React/Vue 的 localStorage 旧草稿迁移、IndexedDB 旧 Schema 事务升级与 Project Snapshot 历史摘要校验。
- package.json：新增 test:legacy:browser 入口。
- docs/adr/0064-legacy-browser-migration-validation.md：记录三条真实浏览器迁移路径、SHA-256 与原记录保留边界。

## 2026-11-14 · 第三十三批目标目录（规划，尚未落地）

- apps/server/src/database/database.module.ts：计划统一导出 PrismaService 单例。
- apps/server/src/auth/oidc/：计划实现固定 Issuer Discovery、OIDC 登录事务、外部身份映射和 BFF 回调。
- apps/server/src/projects/：计划扩展工程创建/列表/摘要/历史版本 API，沿用现有事务仓储和 ACL。
- `packages/api-client/src/index.ts`：已新增独立共享工程 API Client，统一同源 Fetch、Cookie CSRF、中文错误、工程摘要/历史快照及 CAS 协议；不依赖 Vue/React UI。
- `packages/api-client/test/api-client.test.ts`：Mock Fetch 覆盖安全请求、异常状态、请求字段白名单、SHA-256 读取与追加等。
- `packages/api-client/package.json`、两端 Web Manifest、`pnpm-lock.yaml`、根 `vite.config.ts` 与共享质量入口：双框架引用同一包并纳入 Vitest/类型检查；真实 pnpm/TypeScript 6/Vite+ 验收仍待运行。
- docs/adr/0065-oidc-bff-and-project-api.md、docs/plans/v0.3-batch-33-oidc-project-api.md：本批架构决策和实施计划。以上代码路径均为计划，不代表当前 main 已存在。

## 2026-11-14 · 第三十三批阶段 A 实际落地的文件

- `apps/server/src/database/database.module.ts`：共享 PrismaService 单例提供方，只有显式引入的业务模块才可实例化。
- `apps/server/src/auth/scada-identity.module.ts` 与 `apps/server/src/projects/project-persistence.module.ts`：改为导入 DatabaseModule。
- `apps/server/src/config/oidc-startup.config.ts`：OIDC 默认关闭配置、HTTPS/开发回环地址、固定回调及加密密钥校验。
- `apps/server/src/config/oidc-startup.config.spec.ts`：配置、密钥、URL、安全开关负面测试。
- `apps/server/src/database/database.module.spec.ts`：共享 Prisma 模块与默认不挂载的安全装配检查。
- `apps/server/src/main.ts`：认证流程未实现前的 OIDC enabled 显式拒绝启动。
- `apps/server/prisma/schema.prisma`：外部身份预绑定、短期 OIDC 事务与会话可空 CSRF 摘要。
- `apps/server/prisma/migrations/20261114000000_oidc_identity_transactions/migration.sql`：增量 PostgreSQL DDL、约束、索引及中文数据库元数据注释。
- 根 `.env.example` 与 `scripts/check-env-config.mjs`：默认禁用的 OIDC 配置占位和环境检查。

OIDC 登录/回调、加密服务、HTTP Controller、工程 API、API Client 及第三方依赖锁文件仍未实现；上述路径不可被视作已开放的认证能力。

### 第三十三批阶段 A 实际目录补充（2026-11-14）

- `docs/AI_MISTAKES.md`：AI 每次编码前必读的真实错误复盘与防复发清单（9 项案例）。
- `apps/server/src/database/database.module.ts`：共享 PrismaService 单例模块。
- `apps/server/src/config/oidc-startup.config.ts`：默认关闭的 OIDC 启动配置校验。
- `apps/server/prisma/migrations/20261114000000_oidc_identity_transactions/migration.sql`：外部身份、OIDC 事务和 CSRF 摘要的增量 SQL。
- OIDC 依赖 `openid-client@6.8.9` 已加入 Catalog、Server Manifest 和锁文件；登录/回调、会话 Cookie/CSRF 及工程 Controller 仍未实现。

### 第三十三批新增真实 PostgreSQL 测试

- `apps/server/test/oidc-schema.db-spec.ts`：独立 `test:db` 入口，验证 OIDC 增量迁移真实落库、迁移登记、外键/约束/索引及中文数据库元数据；仅允许本机 `adui_scada_test`。

### 第三十三批阶段 B 第一小批：OIDC Discovery

- `apps/server/src/auth/oidc-provider-discovery.service.ts`：固定 Issuer Discovery、元数据能力校验、HTTPS/回环 HTTP 请求边界、惰性缓存与安全错误映射。
- `apps/server/src/auth/oidc-provider-discovery.service.spec.ts`：Mock Fetch Discovery、元数据负例、端点协议边界、并发复用及失败重试测试。
- `apps/server/src/auth/scada-identity.module.ts`：通过严格启动配置 Token 注册 Discovery 服务；该模块仍未由默认 AppModule 挂载。
- `apps/server/src/config/oidc-startup.config.ts`：拒绝将 `/.well-known/` Discovery 文档路径误配为 Issuer。
- `apps/server/src/main.ts`：继续在认证、CSRF 与工程 ACL 全部完成前拒绝启用 OIDC。

### 第三十三批阶段 B 第二小批：OIDC 一次性登录事务

- `apps/server/src/auth/oidc-login-transaction.service.ts`：生成 State/Nonce/PKCE、AES-256-GCM 加密 verifier、浏览器绑定摘要、站内回跳路径校验、PostgreSQL 一次性原子消费。
- `apps/server/src/auth/oidc-login-transaction.service.spec.ts`：授权请求参数、密文往返、跨浏览器/过期/重复/并发消费、回跳路径和数据库异常测试。
- `apps/server/src/auth/scada-identity.module.ts`：注册事务服务；模块仍未由默认 AppModule 挂载。

### 第三十三批阶段 B 第三小批：OIDC 授权码回调

- `apps/server/src/auth/oidc-callback.service.ts`：固定回调 URI、Authorization Code + PKCE 兑换、State/Nonce/Issuer/Audience/azp/Subject 校验、预绑定 `(iss, sub)` 身份查询与本地会话签发。
- `apps/server/src/auth/oidc-callback.service.spec.ts`：Mock 授权码兑换、ID Token Claims、外部身份映射、会话签发与错误脱敏测试。
- `apps/server/src/auth/scada-identity.module.ts`：注入 openid-client `authorizationCodeGrant` 并注册回调服务；模块仍未由默认 AppModule 挂载。
- 当前尚无 OIDC Controller；回调服务的 sessionToken 仅供后续服务端 Controller 设置 HttpOnly Cookie。

### 第三十三批阶段 B 第四小批：BFF Cookie 与 CSRF 会话保护

- `apps/server/src/auth/auth-session.service.ts`：新会话同时签发独立 CSRF Token、只存摘要；提供 Cookie 会话验证和旧 Bearer 兼容。
- `apps/server/src/auth/scada-auth-cookie.ts`：构造/清除 `__Host-` Session 与 CSRF Cookie，统一 Secure、HttpOnly、SameSite、Path 和有效期属性。
- `apps/server/src/auth/scada-session.guard.ts`：显式 Bearer/Cookie 双路径、凭据混用拒绝、精确 Origin、Fetch Metadata、CSRF 双提交与数据库摘要验证。
- `apps/server/src/auth/scada-auth-cookie.spec.ts`：Cookie 签发与清除属性测试。
- `apps/server/src/auth/scada-session.guard.spec.ts`：Bearer 兼容、Cookie 请求、CSRF/Origin/Fetch Metadata 和审计脱敏测试。
- `apps/server/src/auth/scada-identity.spec.ts`：会话 CSRF 摘要存储、Cookie 校验与旧 Bearer 会话兼容回归。
- `apps/server/src/security/scada-security-audit.ts`：新增 Cookie/CSRF/Origin/Fetch Metadata 固定拒绝原因码。
- 当前无 HTTP Controller；Identity 模块仍未由默认 AppModule 挂载。

### 第三十三批阶段 B 第五小批：OIDC BFF HTTP 控制器与认证路由

- `apps/server/src/auth/scada-auth.controller.ts`：OIDC 登录发起/回调、最小本地身份查询与当前会话注销；只编排既有服务，不重复实现 OIDC 协议。
- `apps/server/src/auth/scada-auth-cookie.ts`：新增短时 `__Host-adui-scada-oidc-browser` Cookie 与严格 Cookie 读取函数，保留 Session/CSRF Cookie 签发和清除。
- `apps/server/src/auth/scada-identity.module.ts`：仅在 OIDC 启用根模块中注册 `ScadaAuthController`。
- `apps/server/src/app.module.ts`：新增 `OidcEnabledAppModule`，只组合基础 AppModule 和 ScadaIdentityModule，不加载工程持久化模块。
- `apps/server/src/main.ts`：根据完整 OIDC 配置选择根模块；默认健康模块保持数据库隔离，OIDC 与本机模拟 API 冲突时拒绝启动。
- `apps/server/test/oidc-auth.controller.e2e-spec.ts`：登录重定向、Cookie、回调、`me/logout`、CSRF 与 Bearer 兼容 HTTP E2E。
- `apps/server/src/database/database.module.spec.ts`、`apps/server/test/app.e2e-spec.ts`：模块装配与默认根模块身份路由 404 回归。

## 第三十三批第六小批：服务端工程 API（待验收草稿）

- `apps/server/src/projects/prisma-project-version-store.ts`：扩展可信主体的工程创建、ACL 筛选列表、共享锁详情、历史摘要分页，继续保留事务 CAS 追加和历史快照读取。
- `apps/server/src/projects/project-api.controller.ts`：六条 `/api/v1/projects` HTTP API，使用 Session Guard 与工程权限 Guard。
- `apps/server/src/projects/project-api.exception-filter.ts`：明确 400/404/409 领域错误响应。
- `apps/server/src/projects/project-api.module.ts`：OIDC 启用根模块专用工程 API 模块，复用身份模块与工程持久化模块。
- `apps/server/src/projects/project-api.store.spec.ts`：Mock 事务仓储单元测试。
- `apps/server/test/projects-api.e2e-spec.ts`：Supertest 工程 HTTP、Bearer、Cookie CSRF、授权与错误映射回归。
- `apps/server/test/project-api.db-spec.ts`：只对本机隔离 `adui_scada_test` 测试库执行工程创建、租户、竞争与审计事务回滚回归。
- `apps/server/src/main.ts`、`apps/server/src/security/http-server-policy.ts`：HTTP 2 MiB JSON 请求体限制。
- `apps/server/src/database/database.module.spec.ts`、`apps/server/test/app.e2e-spec.ts`：模块挂载和默认根模块 404 边界测试。

以上内容仍需实际运行 `vp check`、`ready` 与 `test:db`，不得当作已通过验收。

## 第三十三批 · 全新空库迁移专项工具（未完成真实空库验收）

- `scripts/verify-fresh-postgres-migrations.mjs`：从根目录本机 `adui_scada` 连接推导人工创建的 `adui_scada_fresh_*` 隔离库；确认目标为空后执行两次 Prisma 迁移部署，核对迁移登记和业务表，不创建、删除或重置数据库。
- `scripts/verify-fresh-postgres-migrations.cases.mjs`：使用 Node.js 内置 `node:test` 验证连接来源、数据库命名、地址、端口及 Schema 拒绝策略；与通用 Vitest 测试文件命名隔离。
- 验收命令与注意事项见 `docs/HARNESS.md`；纯逻辑单测 6/6 通过不代表真实 PostgreSQL 空库迁移已经通过。

## 第三十三批第八小批 · Studio 服务端工程 UI 与共享会话逻辑

- `packages/api-client/src/studio-session.ts`：框架无关的服务端 CAS 保存基线；按工程、租户、主体和显式载入的修订号约束写入，冲突失效基线，无 IndexedDB 访问。
- `packages/api-client/test/studio-session.test.ts`：9 项 Mock API Client 会话安全测试（候选，待真实 Vitest 验收）。
- `apps/web-react/src/studio/StudioPage.tsx`、`apps/web-vue/src/studio/StudioPage.vue`：新增对应的“服务端工程”菜单，提供身份检查、服务端保存、分页历史、内容对比及确认载入；本地草稿、浏览器历史入口与原持久化逻辑不变。
- 旧版/本地草稿恢复、JSON 导入和本地历史载入显式清理云端 CAS 基线；真实 IdP、同源 HTTPS、双框架云端 E2E 未纳入本批已验收范围。

## 第三十三批第九小批：本机 OIDC HTTPS 开发代理

- scripts/oidc-https-dev-proxy.mjs、scripts/oidc-https-dev-proxy.d.mts：React/Vue 共用的默认关闭、仅本机 TLS 和精确 Origin/回调校验的开发代理策略。
- scripts/oidc-https-dev-proxy.cases.mjs：10 项 Node 内置配置测试，覆盖生产/非回环/端口/Origin/回调/证书/固定代理目标。
- apps/web-react/vite.config.ts、apps/web-vue/vite.config.ts：仅显式开启的 Vite serve 增加 HTTPS 与 /api/v1 同源代理，原 /demo 不变。
- .env.example、scripts/check-env-config.mjs：新增关闭状态及证书文件空占位，并维持根目录唯一 .env 校验。
- docs/HARNESS.md：维护者真实 HTTPS、IdP、同源 Cookie、React→服务端→Vue 往返验收步骤；尚未实际联调。

### 第三十三批第十小批：OIDC 本机 HTTPS 匿名只读诊断

- `scripts/verify-oidc-https-readonly.mjs`：从仓库根 `.env` 读取联调开关和已登记的两个 HTTPS Origin，仅向 `127.0.0.1` 发起无 Cookie 的 `GET /api/v1/auth/me`；使用 Node 原生证书校验，并拒绝重定向、HTML 回退或非预期 401 JSON。
- `scripts/verify-oidc-https-readonly.cases.mjs`：九项本机目标、开关、证书前置契约对应的离线 Mock 请求测试；不访问真实 IdP、PostgreSQL 或工业设备。
- 根 `package.json`：`test:oidc:https:readonly` 纳入 `ready`；`verify:oidc:https:readonly` 为显式人工真实网络检查，不纳入默认质量链。
- `docs/HARNESS.md`：真实 TLS 只读联调的前置配置、Windows 操作和失败即停止规则。本批不更改 Vue/React 应用业务行为、NestJS 身份策略或数据库 Schema。

### 本机 OIDC Lab 依赖栈（第三十三批）

- `deploy/docker/compose.oidc.lab.yaml`：与演示和原有开发数据库互不共享命名卷的单一 Docker Compose 项目；提供回环绑定的 PostgreSQL、Redis 与 Keycloak。
- `deploy/docker/oidc-lab/init-keycloak-db.sql`：只在新 PostgreSQL Lab 数据卷首次初始化时创建专用 Keycloak 数据库；不清空或重置现有库。
- `deploy/docker/oidc-lab/adui-scada-realm.json`：Keycloak 首次启动导入的本机 Realm、机密客户端、严格 React 回调和 PKCE 配置，不含静态 Client Secret。
- `scripts/prepare-oidc-lab.mjs`：显式 `docker:lab:up` 的本机 mkcert/秘密文件准备入口，不修改根 `.env`，不把随机凭据写进 Git 或 Docker 构建上下文。
- `scripts/prepare-oidc-lab.cases.mjs`：六项离线启动安全测试。
- `.local/oidc-lab/`：运行时生成的机密和本机证书目录，Git/Docker 忽略，不是仓库可提交文件；Redis 目前未接入 NestJS。

### 第三十三批真实 OIDC 根模块 Guard 注入修复（E-018）

- `apps/server/src/auth/scada-identity.module.ts`：向仅有 `ProjectApiModule` 消费的身份依赖导出共享 `DatabaseModule`、`ScadaSecurityAuditService` 和 `SCADA_OIDC_STARTUP_CONFIG`，供 Controller 上的 `@UseGuards` 在工程模块上下文解析；不改变 Guard 业务逻辑。
- `apps/server/src/database/database.module.spec.ts`：新增完整导出契约检查，防止未来将 Guard 与其安全依赖拆开导出。
- `apps/server/test/oidc-module-bootstrap.e2e-spec.ts`：以真实 `OidcEnabledAppModule` 进行 Nest 模块编译和 HTTP 初始化，但替换 Prisma 和测试 OIDC 配置；不访问真实数据库/IdP，检查未认证身份与工程 API 保持 401 JSON。

### 第三十三批第十三小批：OIDC Lab 受控身份预绑定工具

- `scripts/oidc-lab-identity.mjs`：显式运营工具，必须由维护者从 Keycloak Users 详情页提供 UUID；只允许已启用可信 HTTPS 的本机 Lab Realm 和独立 `adui_scada_oidc_lab` PostgreSQL，默认预览回滚；需 `--apply --confirm-lab adui_scada_oidc_lab` 才会在可串行化事务中创建可信本地主体与唯一外部映射，拒绝冲突、停用主体、已有工程 ACL 和未经迁移的数据库。通过服务端已有 `pg` 依赖执行参数化 SQL，不新增依赖或公开 API。
- `scripts/oidc-lab-identity.cases.mjs`：14 项不连接数据库的命令参数、回环目标、幂等、事务提交/回滚与权限保护离线用例。
- `package.json`：新增 `test:oidc:identity` 并纳入默认 `ready`；`oidc:lab:identity` 为显式手工绑定命令，绝不由 `ready`、`docker:lab:up` 自动执行。

### 本机 Docker 唯一 Compose 入口（第三十三批）

- `deploy/docker/compose.yaml`：唯一受维护的 `adui-scada` Compose；7 服务，单一 PostgreSQL 容器（SCADA + Keycloak 逻辑数据库），保留原 SCADA/Keycloak 与 Redis 持久化卷。
- `scripts/docker-stack.mjs`：白名单历史容器迁移及最新 `plan/migrate/up/down/ps/logs` 命令；不运行旧开发 PostgreSQL，不删除已有卷。
- `scripts/docker-stack.cases.mjs`：17 项受控配置、旧容器标签和持久化保护用例。
- `scripts/prepare-oidc-lab.mjs`：仅用于本机 HTTPS 证书和随机凭据准备，并不再创建单独的 OIDC Lab Compose 项目。
- `package.json`：`docker:*` 只保留新统一入口；`test:docker` 加入 `ready`，历史 `docker:demo/lab/all` 与 `db:dev` 命令删除。

### 第三十三批 · 单一 Docker 全新安装最终入口

- `deploy/docker/compose.yaml`：唯一 `adui-scada` Compose，7 容器、1 PostgreSQL，SCADA `adui_scada` 和 Keycloak `adui_scada_keycloak` 分为两个逻辑数据库，使用 Docker 新项目自有的 PostgreSQL/Redis 命名卷。
- `scripts/docker-stack.mjs`：只提供本机 `plan/up/down/ps/logs`，旧项目容器若存在则拒绝启动，不读取/删除旧数据卷。
- `scripts/docker-stack.cases.mjs`：14 项本机新库/新卷和历史项目隔离安全检查。
- `scripts/prepare-oidc-lab.mjs`：在 `.local/docker/` 生成/复用本机随机凭据与 TLS 文件，保留原业务函数名称以最小化影响，不能自动覆盖已有秘密。
- `scripts/init-docker-db.mjs`：从 Git 忽略的随机凭据构造固定回环数据库 URL，调用 Prisma `migrate deploy`；`scripts/init-docker-db.cases.mjs` 校验独立数据库和密码保护。
- `deploy/docker/oidc-lab/init-keycloak-db.sql`：首次 PostgreSQL 初始化时创建 Keycloak 独立逻辑库。
- `.env.example`、`scripts/check-env-config.mjs`：统一数据库名称 `adui_scada`、端口 `15432`，OIDC 默认关闭，密码不入 Git。

### 本机 Docker 数据库状态查询（第三十三批 E-021）

- `scripts/init-docker-db.mjs`：原 `docker:db:init` 继续幂等执行 `prisma migrate deploy`；新增白名单 `--status` 由 `docker:db:status` 调用，使用与 Docker 启动一致的 Git 忽略本机随机凭据执行只读 `prisma migrate status`，不修改通用 `db:migrate:status` 的根 `.env` 语义。
- `scripts/init-docker-db.cases.mjs`：覆盖只读参数白名单、旧根 `.env`/进程密码覆盖、数据库地址精确回环及旧库拒绝。
- `package.json`、`scripts/check-env-config.mjs`：注册并校验 `docker:db:status`，不得将新命令变为破坏性迁移或输出凭据。

### 第三十四批第二小批：双框架 Studio 授权工程浏览器

- `packages/api-client/src/project-browser.ts`：React/Vue 共用的十条一页工程列表游标、刷新/前后翻页、末页空响应保留、错误重试、并发互斥、登录失效清空摘要；不持久化主体/身份或工程快照。
- `packages/api-client/test/project-browser.test.ts`：单测覆盖首页、上下页、最后一页、恰满空页、失败恢复、并发与清理列表。
- `apps/web-react/src/studio/ServerProjectBrowser.tsx` 与 `apps/web-vue/src/studio/ServerProjectBrowser.vue`：双端对等的独立工具栏“工程管理”弹层，只读取授权工程摘要，提供打开前的显式操作；`packages/tailwind/src/studio.css` 共享工业品牌主题样式。
- `apps/web-react/src/studio/StudioPage.tsx` 与 `apps/web-vue/src/studio/StudioPage.vue`：协调原有 `StudioServerProjectSession.readVersion`、用户确认、`pauseAutoSave`、`editor.loadDocument`、`acceptLoadedVersion` 和按工程重新读取草稿状态；取消与远端修订变化均不覆盖本地画布。
- 未修改公共工程 Schema、NestJS 路由、OIDC 登录事务、Prisma Schema/迁移或任何工业设备写入。

### 第三十四批第三小批 · 双端工程管理 OIDC 浏览器测试

- `scripts/test-project-browser-oidc.mjs`：仅在本机隔离 OIDC HTTPS Lab 下执行，维护者手动在临时 Chrome/Edge 完成真实 OIDC 登录。验证 React/Vue 授权工程列表、分页（足量时）、明确取消、预加载的只读 GET 水位故障注入、确认载入、可见 CAS 基线、自动保存停写与 IndexedDB 原草稿不变。无需第三方浏览器依赖，不访问正式工业设备，不执行服务端工程 POST；失败诊断固定白名单脱敏。
- `scripts/test-project-browser-oidc.cases.mjs`：纯离线 Node 测试，验证两套固定 HTTPS Origin、本机 Keycloak Issuer、回环 Lab PostgreSQL、证书与生产/不安全选项拒绝；已纳入 `ready`。
- 根 `package.json`：新增 `test:projects:oidc:config` 与交互式 `test:projects:oidc:browser`，后者永不加入默认质量链，避免 CI 自动登录或连接真实数据库。

### 第三十四批第四小批 · 真库分页与独立连接 CAS / 双端多页严格模式

- `apps/server/test/project-api.db-spec.ts`：在经白名单验证的本机 `adui_scada_test` 随机租户中用真实创建事务准备 12 个授权工程与 1 个同租户不可见工程，验证 `10 + 2 + 0` 分页、ACL 与摘要白名单；清理严格限定测试租户。
- `apps/server/test/prisma-project-version.db-spec.ts`：两套独立 Prisma 连接与不同受信主体同时追加同一个修订号，断言一个成功、一个冲突，以及精确水位、不可变版本和获胜者成功审计。
- `scripts/test-project-browser-oidc.mjs`：新增可选 `--require-multipage`，必须真正翻入有数据的第二页并返回第一页，双框架都成功才算通过。默认登录与单页安全回归模式不变，不向 OIDC Lab 写入工程或权限。
- `scripts/test-project-browser-oidc.cases.mjs`：新增严格模式拒绝空第二页的离线用例，随既有 `ready` 检查。根 `package.json` 新增交互式 `test:projects:oidc:browser:pages`，不加入 `ready`。

## V0.3 第三十四批第五小批 · 真实双 Cookie 会话 HTTP CAS 回归

- `apps/server/test/projects-cas-cookie-http.db-spec.ts`：独立真实 PostgreSQL HTTP 测试（与已有 `apps/server/vitest.config.db.ts` 的 `test/**/*.db-spec.ts` 匹配）。使用真正的 NestJS Guard、Session Service、Project API Controller、PrismaProjectVersionStore；由可信测试主体内部签发两份 BFF Cookie/CSRF 会话。对同工程修订竞争断言 HTTP 201/409 和数据库审计一致性，包含错误 CSRF、Origin、混用凭据、ACL 拒绝。仅针对随机 `test-<UUID>` 租户清理。
- 根 `pnpm run test:db`：旧 **25 项**真实 PostgreSQL 回归预计增加 **4 项**，共预计 **29 项**；以维护者在本机真实数据库的最终报告为准。默认 `ready` 不连接/写入数据库。

## 第三十四批第六小批 · 真实双 Keycloak 主体 CAS 测试

- `scripts/test-oidc-dual-cas.mjs`：两个独立临时 Chrome/Edge Profile 的真实 Keycloak 登录、同源 BFF 会话与专用新建工程的双会话 CAS 竞争；写入必须 `--run-cas --confirm-lab adui_scada`。复用现有 OIDC Lab 配置白名单、正式工程 API 与服务端已安装的 `pg`，不添加新的第三方依赖。
- `scripts/test-oidc-dual-cas.cases.mjs`：11 项 Node 内置离线测试，覆盖配置门禁、不同主体、同源与 CSRF、专用工程限制、201/409 与审计、错误脱敏，不访问浏览器或数据库。
- 根 `package.json`：`test:oidc:dual:config`（包含在 `ready`）、`test:oidc:dual:preflight`（只读验证；OIDC 登录会正常生成会话）、`test:oidc:dual:cas`（显式写入全链专项，默认质量链不执行）。

## 第三十四批第七小批 · 会话注销与工程 ACL 动态撤销的真库 HTTP 回归

- `apps/server/test/projects-cas-cookie-http.db-spec.ts`：在已有双 Cookie 会话 HTTP CAS 四项测试基础上新增两项。测试容器同时注册真实 `ScadaAuthController` 和 `ProjectApiController`，使用真实 `AuthSessionService`、Session/Project Guards、Prisma；仅无关 OIDC 授权码前置入口依赖使用测试占位符。覆盖一个会话注销后旧 Cookie 401/另一主体仍能写入，以及有效身份被撤销工程 ACL 后列表不可见、详情/历史/写入 404。
- 运行入口保持 `pnpm run test:db`：现有 `apps/server/vitest.config.db.ts` 自动收集 `test/**/*.db-spec.ts`，新候选从此前 29 项预计增加至 31 项。默认 `pnpm run ready` 不连接真实 PostgreSQL，也不修改已有本机 OIDC Lab 数据。

## 第三十四批第八小批 · 服务端权限拒绝的双框架失效保护

- `packages/api-client/src/index.ts`：新增 `isScadaAccessRejection`，统一 401/403/404 受控拒绝分类，不读取服务端原始错误正文。
- `packages/api-client/src/studio-session.ts`：`StudioServerProjectSession` 在访问失效时作废 CAS 基线，禁止已有基线工程 404 后错误触发创建，并防止重复保存重新尝试；授权版本重新读取和确认载入后方可恢复。
- `apps/web-react/src/studio/StudioPage.tsx`、`apps/web-vue/src/studio/StudioPage.vue`：同一安全规则清除服务端修订号、历史摘要、对比快照及工程管理游标缓存；原画布、IndexedDB 草稿与本地历史不变。
- `packages/api-client/test/api-client.test.ts`、`packages/api-client/test/studio-session.test.ts`：新拒绝类型、403/404 权限撤销、401 身份过期、重复保存保护、重新加载恢复与网络错误保持原基线的回归。
- `apps/web-react/src/studio/ServerProjectBrowser.tsx`、`apps/web-vue/src/studio/ServerProjectBrowser.vue`：使用共享拒绝分类；列表请求 401/403/404 时除了清空自身游标，还通过 `onAccessRejected` / `accessRejected` 通知父级 Studio 立即清理旧 CAS 和服务端历史，而不是只清空子组件列表。

## 第三十四批第九小批 · 双框架 HTTP 拒绝模拟浏览器专项

- `scripts/test-project-browser-oidc.mjs`：在现有真实 OIDC 双框架只读工程浏览器脚本中增加 `--simulate-access-denial` 独立模式，仅在隔离浏览器安装写入阻断和定向 401/403/404 只读 Fetch 模拟；复用真正的 Keycloak Cookie、受控同源工程读取及原有草稿哈希断言。不改生产 Web 或 NestJS 实现。
- `scripts/test-project-browser-oidc.cases.mjs`：新增离线测试，检查模式互斥、工程写请求永不转发真实 Fetch、模拟状态仅命中目标路径和状态、普通登录 GET 不被改写；原 18 项预计增至 21 项。
- `package.json`：新增 `test:projects:oidc:denial`，与常规 `test:projects:oidc:browser` 及需显式写入确认的多页准备命令分离。

## 第三十四批第十小批 · 真实双 Keycloak 主体 ACL 撤销与 React/Vue 浏览器专项

- `scripts/test-oidc-real-acl-revocation.mjs`：独立 OIDC 双人只读预检与显式本机 Lab 写入测试；只创建两份 UUID 专用空白工程，在串行化 PostgreSQL 事务中对第二主体严格定向撤销三项 ACL，复核真实 404、原 BFF 身份、React/Vue CAS 与本地草稿保护、创建者保留读取以及单首版审计；异常时尝试回收本轮授予的权限。
- `scripts/test-oidc-real-acl-revocation.cases.mjs`：八项离线安全回归，覆盖写入模式门禁、任意工程拒绝、同租户不同主体、固定 ACL 精确删除与回滚、幂等、版本/审计和浏览器 GET 脱敏。
- `scripts/test-oidc-dual-cas.mjs` 与 `scripts/test-project-browser-oidc.mjs`：仅将必要的已存在 Chrome/CDP 及 Studio 页面检查辅助函数显式导出；已有 CAS 和模拟拒绝专项的行为不变。
- 根目录 `package.json`：增加 `test:oidc:revoke:config`、`test:oidc:revoke:preflight`、`test:oidc:revoke:browser`；仅把离线配置测试接入 `ready`，真实 PostgreSQL 撤权浏览器测试必须手动显式确认执行。

## 第三十四批第十一小批 · React/Vue 标签页恢复时只读复核

- `packages/api-client/src/studio-session.ts`：`StudioServerProjectSession.revalidateBaseline` 比较当前可信身份、工程授权可读性和最新 `headRevision`，处理 401/403/404、主体切换、409 及网络中断；过期异步请求不能清除已切换的合法新基线。
- `packages/api-client/test/studio-session.test.ts`：新增 8 项共享单测，覆盖无基线零请求、正常复核、注销、ACL 撤销、换号、CAS 水位、网络故障与迟到结果保护。
- `apps/web-react/src/studio/StudioPage.tsx`、`apps/web-vue/src/studio/StudioPage.vue`：仅在页面从后台恢复为可见时发起只读检查，跳过已有保存/草稿等互斥操作并清除过时的服务端 UI 摘要；不改本地编辑和 IndexedDB 草稿。
- `scripts/test-project-browser-oidc.mjs`、`scripts/test-project-browser-oidc.cases.mjs`：独立 `--simulate-resume-check` 模式，增加 3 项离线测试，真实 OIDC 登录 + 模拟可见事件 + 模拟服务端拒绝/水位变化，所有工程写请求仍被隔离浏览器阻断。
- 根 `package.json`：新增只读交互命令 `test:projects:oidc:resume`；普通浏览器模式、真实 PostgreSQL 撤权专项、版本持久化、OIDC Lab 权限映射及工业设备路径不变。

## 第三十四批第十二小批 · 服务端版本读取迟到结果防污染

- `packages/api-client/src/studio-session.ts`：共享 Studio 工程会话增加仅在内存中使用的上下文代次；`readVersion` 在逐步读取身份、快照、工程最新水位及异常处理时检查代次，以受控冲突丢弃已经切换上下文的旧结果，不影响活跃请求的 401/403/404 权限保护。
- `packages/api-client/test/studio-session.test.ts`：3 项新回归分别覆盖旧 401 不清空新确认的 CAS、旧 404 不污染本地工程首次创建、迟到合法快照不能被新上下文接受。React/Vue 继续共用此会话实现，不触碰各框架组件、API 协议或工程 Schema。

## 第三十四批第十三小批 · 服务端保存迟到结果防污染

- `packages/api-client/src/studio-session.ts`：在既有 `contextGeneration` 基础上为 `saveDocument` 添加 `awaitSaveStep`，四类异步身份、水位、创建及追加操作均在结果返回或拒绝时核对当前会话代次；POST 可能已执行时使用明确的受控 409 中文提示，旧错误不得覆盖新基线。
- `packages/api-client/test/studio-session.test.ts`：新增五项 Promise 时序回归（旧 401、旧 404、迟到创建成功、迟到追加成功、迟到追加冲突）。React 与 Vue 使用共享实现，无需 UI 双份代码；本批不新增浏览器测试入口、依赖或服务器接口。

## 第三十四批第十四小批 · 双框架浏览器延迟保存安全回归

- `scripts/test-project-browser-oidc.mjs`：原有 OIDC 浏览器测试增加单独 `--simulate-save-timing`，通过已有浏览器工程写入阻断钩子在同源版本 POST 上增加限定的延迟 401/409/503 拒绝；对 React/Vue 均验证真实 UI 重复提交、CAS 状态与本地画布/草稿/自动保存保护。
- `scripts/test-project-browser-oidc.cases.mjs`：补充新模式白名单、互斥、固定项目 POST 拦截、写入绝不穿透、请求释放和 UI 状态摘要的离线测试。根 `package.json` 增加 `test:projects:oidc:save:browser` 入口。共享客户端、Web 页面、NestJS 和数据库无需更改。

## 第三十四批第十五小批 · 真实数据库提交与迟到回包分层回归

- `apps/server/test/projects-cas-cookie-http.db-spec.ts`：复用已有随机租户、双 Cookie/CSRF 和真实 NestJS/PostgreSQL 事务装配；新增真实 201 提交后延迟向消费端交付、第二主体追加 3、旧预期 CAS 409、快照与审计一致性回归。仍由 `pnpm run test:db` 单独触发，**不进入默认 `ready`**。
- `packages/api-client/test/studio-session.test.ts`：新增旧追加成功 Promise 迟到、用户重新载入更高修订号及后续 CAS 正常追加的会话测试，继续由 `pnpm run test:unit` 和 `ready` 执行。
- 生产 `StudioServerProjectSession`、React/Vue 页面、NestJS Controller、Prisma、数据库迁移和工业网关均不修改。

## 第三十四批第十六小批 · 真实双浏览器迟到 201

- `scripts/test-oidc-dual-cas.mjs`：保留原只读预检/真实双主体同修订 CAS；新增互斥 `--run-late-response` 模式，浏览器内暂存已经实际返回的 201，第二主体推进至 3，旧 CAS 409，并从真实 PostgreSQL 只读核对三版/审计。
- `scripts/test-oidc-dual-cas.cases.mjs`：原 11 项离线用例新增 5 项，覆盖显式模式门禁、同源单次 POST、失败/重复启动/无 CSRF、合法 CAS 范围与三版审计一致性。
- 根 `package.json`：增加 `test:oidc:dual:late` 手工写入入口，**不加入 `ready` 的真实浏览器和数据库执行链**；离线安全回归继续使用原 `test:oidc:dual:config`。

## 第三十四批第十七小批 · 真实 React/Vue Studio 迟到 201 UI 联合验收

- `scripts/test-oidc-studio-real-late.mjs`：独立真实双主体、双框架 Studio UI、正式 HTTPS BFF 和 PostgreSQL 的版本 2→3、迟到真实 201、标签页可见只读复核、重复提交/草稿保护验收脚本；默认拒绝，须显式确认本机 Lab。
- `scripts/test-oidc-studio-real-late.cases.mjs`：9 项 Node 内置离线用例，验证显式模式、项目写请求白名单、真实 Response 保留/释放、CSRF、重复/异常拒绝、脱敏状态及原草稿恢复 UI 点击辅助。
- `scripts/test-project-browser-oidc.mjs`：只把既有 `enableAutoSaveInPage` 改为命名导出，复用其真实页面辅助函数而不改已有只读/合成拒绝模式。
- 根目录 `package.json`：新增 `test:oidc:dual:studio:config` 到 `ready`，新增独立**手工写入**的 `test:oidc:dual:studio:late`；没有修改生产 React/Vue/NestJS/Core、数据库迁移和工业设备权限。

### 第十七小批首轮失败后的阶段诊断补充

- `scripts/test-oidc-studio-real-late.mjs`：新增 `waitForStudioState`，分别报告真实 201 挂起、第二主体读取 2/追加 3、Studio 消费 201、页面可见、CAS 失效与过期保存拒绝阶段；超时状态仅包含枚举、计数和布尔值。
- `scripts/test-oidc-studio-real-late.cases.mjs`：扩展状态脱敏回归，覆盖 document 可见性布尔值。
- 真实浏览器首轮在“React 真实 201 已到达并挂起”之后退出码 1，根因待新的阶段诊断日志确认；不得把该失败标记为已经修复。

### 第十七小批 · 独立 Chrome/Edge 双窗口可见性修复候选

- `scripts/test-oidc-studio-real-late.mjs`：增加只允许第二主体浏览器窗口 `normal/minimized` 的 CDP 管理函数。真正版本 2→3 读写时恢复第二窗口；提交成功、旧 201 交付后最小化第二窗口，再严格等待第一主体真实 `visible`，后续 CAS/IndexedDB/审计断言原样保留。
- `scripts/test-oidc-studio-real-late.cases.mjs`：从原 9 项新增 2 项窗口命令与失败封闭离线回归，目标 11 项，尚需 Node 实际执行。

### 第十七小批 · 本地数据异常的分阶段分类检查

- `scripts/test-oidc-studio-real-late.mjs`：新增 `classifyStudioLocalDrift`，将 `canvasChanged`、`autoSaveChanged`、`draftCountChanged`、`draftHashChanged` 四项变化分类，并在原保存/远端提交/旧 201 消费/真实 CAS 复核/过期保存拒绝五个阶段执行原强制不变断言，失败只报告字段类别。
- `scripts/test-oidc-studio-real-late.cases.mjs`：增加两项纯函数分类及敏感信息脱敏用例；预期离线总数由 11 增至 **13**。Node/Windows 真实测试待执行。

### 第十七小批 · SVG 内容快照排除动态视口网格

- `scripts/test-oidc-studio-real-late.mjs`：`readStudioContentCanvasInPage` 仅在本联合专项克隆 SVG 并移除单个直系视口网格 `rect`；`inspectStudioProtectedState` 复用原 `inspectStudioState` 的 IndexedDB 与自动保存观察数据，只将 `canvas` 切换为保留其余 SVG 的语义快照。
- `scripts/test-oidc-studio-real-late.cases.mjs`：新增 3 项离线用例，确保动态网格尺寸变化不误报、渲染图元变化仍拒绝、画布缺失和重复网格失败；累计目标 **16 项**。
- 没有修改 React/Vue 生产画布、共享 `test-project-browser-oidc.mjs` 的既有快照、IndexedDB 仓储或安全写入门禁。

## 第三十四批第十八小批 · 冲突后只读核验最新服务端版本

- `packages/api-client/src/studio-session.ts`：新增 `previewLatestVersion`，用真实可信身份和两次服务端水位包围一次经 SHA 校验的最新快照读取；旧上下文、改版竞态和访问拒绝均保持 fail-closed，不建立 CAS、不发写入。
- `packages/api-client/test/studio-session.test.ts`：增加 6 项 Mock 测试，覆盖只读预览、旧基线不可升级为新 CAS、水位并发、迟到 404 不污染新基线、实时权限拒绝和临时网络失败；新增用例仍需 Windows Vitest 实测。
- `apps/web-react/src/studio/StudioPage.tsx` 与 `apps/web-vue/src/studio/StudioPage.vue`：409 后仅对对应工程提供相同中文“只读预览最新版本”操作，核验最新快照与历史第一页水位一致再显示差异；保留既有人工确认载入入口。
- `scripts/test-project-browser-oidc.mjs`：扩展原只读/合成 409 专项，点击真实 React/Vue Studio 恢复按钮，验证真实 GET 对比与零额外工程写入。
- `scripts/test-project-browser-oidc.cases.mjs`：新增 2 项页面按钮与脱敏状态离线回归（目标由 33 项增至 **35 项**）；不新增依赖、HTTP 路由、数据库迁移、Schema 或设备写入权限。

## 第三十四批第十九小批 · 人工确认载入后的安全水位闭环

- `packages/api-client/src/studio-session.ts`：新增 `revalidateConfirmedLoad`，在人工确认后再次只读核对主体、修订号和会话代次，区分 403、409、401/404 和临时网络故障，不产生任何工程写入或提前建立 CAS。
- `packages/api-client/test/studio-session.test.ts`：新增 **8 项** Vitest Mock 回归：最新版本人工确认、显式旧历史版本、确认期间水位变化、旧基线失效、登录主体切换、撤权 404、网络 503、迟到 404 不影响新基线。共享 Session 目标 **45 项**，全量 Vitest 目标 **581 项**。
- `apps/web-react/src/studio/StudioPage.tsx`、`apps/web-vue/src/studio/StudioPage.vue`：既有版本历史“载入”与授权工程列表“打开”都在确认后、暂停自动保存之前调用相同共享只读验证；未改变编辑器引擎、工程格式或后端。
- `scripts/test-project-browser-oidc.mjs`：原真实 Keycloak 双框架 Lab 专项扩展 `confirm-drift` 合成 GET 版本差异，阻止确认后覆盖；409 预览后经真实服务端版本列表按钮进行人工确认载入，核对 CAS 恢复、草稿未覆盖、自动保存暂停且无额外版本 POST。
- `scripts/test-project-browser-oidc.cases.mjs`：新增 **2 项** Node 内置离线保护测试，目标 OIDC 工程浏览器安全离线共 **37 项**；沿用原严格 Lab 环境、临时 Profile、CSRF 和全部工程写请求本地阻断。

## 第三十四批第二十小批 · 真实多标签页 OIDC 会话回归

- scripts/test-oidc-real-multitab.mjs：一个隔离 Chrome/Edge Profile 内创建 React/Vue 写入与跟随四个真实标签页；通过真实标签切换触发既有前台 BFF/CAS 复核，使用正式同源 CSRF 注销接口验证共享会话失效。仅创建一份随机专用工程并追加修订 2/3；创建只使用现有 API 的创建者默认权限，不手工授予其他主体，跟随标签页工程 POST 始终本地阻断。
- scripts/test-oidc-real-multitab.cases.mjs：Node 内置离线安全测试覆盖显式本机数据库确认、真实可见事件计数、同一租户/主体、注销 CSRF 契约、脱敏状态摘要、本地画布/草稿/自动保存一致性及错误脱敏。
- 根 package.json：增加 test:projects:oidc:multitab:config 并纳入 ready；增加独立手工执行的 test:projects:oidc:multitab:browser，不把真实登录、工程写入和注销放入默认质量链。

## 第三十四批遗留 PR #75 · 同源双标签页 CAS 验收工具

- `scripts/test-oidc-studio-multitab.mjs`：一个隔离 Chrome/Edge Profile 内的两页同源 Studio CAS 协同专项，分别覆盖 React/Vue 的修订 1→2→3、真实页面可见性、只读预览、人工载入、草稿保护及同主体数据库审计；仅在明确本机 Lab 确认后启动。
- `scripts/test-oidc-studio-multitab.cases.mjs`：19 项 Node 内置离线安全测试，新增 CDP 页面函数不得引用模块级工程正则的边界回归。
- 根目录 `package.json`：新增 `test:oidc:dual:studio:multitab:config` 纳入 `ready`；`test:oidc:dual:studio:multitab` 为必须单独手动执行的真实浏览器专项。

## V0.3 第三十五批第一小批 · 发布前 SVG 静态兼容性 Core

- `packages/core/src/release-preflight.ts`：框架无关只读 `validateProjectReleasePreflight`，复用现有 Schema 校验，报告未知图元/版本、未消费绑定槽、待确认已绑定 Tag 类型及不受支持的图元规则。无发布写入、权限或数据库依赖。
- `packages/core/src/index.ts`：导出预检函数及结构化问题/结果类型，供未来 React/Vue、后端服务复用；不修改现有 `project-snapshot` 或渲染器行为。
- `packages/core/test/release-preflight.test.ts`：10 项 Vitest 回归覆盖合法演示、结构失败、历史版本不隐式迁移、隐藏未知图元、版本、已绑定 Tag 待确认、未绑定 Tag 保留、非法槽位、未实现规则及多问题稳定路径/无副作用。

## V0.3 第三十五批第二小批 · Studio 发布静态预检入口

- `apps/web-react/src/studio/StudioPage.tsx`、`apps/web-vue/src/studio/StudioPage.vue`：复用 Core `validateProjectReleasePreflight`，在各自工具栏「发布预检」菜单对当前文档实时显示状态及结构化路径/原因，不保存校验副本，不发起任何发布请求。
- `scripts/test-studio-browser.mjs`：新增 `--release-preflight` 的临时隔离浏览器专项，React/Vue 各自演练合法文档通过、含未知图元/规则/已绑定 unknown Tag 的 JSON 导入后失败，以及恢复原文档后的结果重算和工程 JSON 无损。
- `package.json`：新增 `test:release:preflight:browser` 独立命令，不纳入自动 `ready`，需要本机 Web 服务及可用 Chrome/Edge。

## 2026-11-18 · 双框架 Studio 浏览器测试协议探测

- `scripts/studio-browser-targets.mjs`：依据本机 OIDC HTTPS 配置解析并安全探测两套 Web 首页；拒绝远程地址、协议降级及不受信任的证书。供 `scripts/test-studio-browser.mjs` 复用。
- `scripts/studio-browser-targets.cases.mjs`：6 项 Node 离线地址、协议与安全配置回归，由根命令 `test:studio:browser:config` 调用，并纳入 `ready`。

## 2026-11-18 · 第三十五批第四小批服务端只读发布预检

- `apps/server/src/projects/project-api.controller.ts`：只在可信 OIDC 根模块注册的 `GET :projectId/versions/:revision/release-preflight`，会话 Guard + `version:read` 工程 Guard，返回无缓存的静态报告。
- `apps/server/src/projects/prisma-project-version-store.ts`：`preflightRelease` 在同一个只读共享锁事务里复核主体、授权、head 与完整历史快照，委托共享 Core `validateProjectReleasePreflight`；不访问设备或写工程版本。
- `apps/server/src/projects/prisma-project-version-store.spec.ts`：6 项预检安全/完整性单测；`apps/server/test/projects-api.e2e-spec.ts`：4 项受保护 HTTP 路由 Mock E2E。

## 2026-11-18 · 第三十五批第五小批真实发布预检数据库回归

- `apps/server/test/projects-cas-cookie-http.db-spec.ts`：继续复用随机隔离租户和真实 NestJS HTTP + Cookie + PostgreSQL 夹具，新增 4 项当前版本发布预检 200/401、旧版本 409、ACL 撤销 404、随机测试版本摘要破坏 500 的回归。代码不改变 `PrismaProjectVersionStore`、HTTP Controller 或工程 API 契约。
- 独立入口仍为 `pnpm run test:db`（服务端 `vitest.config.db.ts`），未加入常规 `ready`；执行前必须确认 `SCADA_TEST_DATABASE_URL` 是本机 `adui_scada_test` 已迁移隔离库。

## 2026-11-18 · 第三十五批第六小批真实 Keycloak 发布预检浏览器专项

- `scripts/test-oidc-release-preflight.mjs`：复用现有本机受控 OIDC 环境与隔离 Chrome/Edge，人工登录一次，React/Vue 双 HTTPS Origin 中仅通过 BFF Cookie 发 GET，检查已授权工程的当前版本发布预检 200 / 非法修订号 400 / 过期水位 409 / no-store / 摘要一致；返回节点不携带快照或凭据。脚本**没有写入模式**。
- `scripts/test-oidc-release-preflight.cases.mjs`：11 项纯 Node 配置/浏览器请求契约测试；根命令 `test:release:preflight:oidc:config` 纳入 `ready`，交互式 `test:release:preflight:oidc:browser` 必须手动执行。

## 2026-11-18 · 第三十五批第七小批共享发布预检 API Client

- `packages/api-client/src/index.ts`：`ScadaApiClient.preflightRelease`、`ScadaReleasePreflightReport` 和服务端响应白名单解析；只使用现有同源 GET、`Cache-Control: no-store`、OIDC/BFF Cookie，拒绝未知问题码与跨工程/修订号响应。
- `packages/api-client/test/api-client.test.ts`：新增 8 项只读路径、输入限制、合法错误报告、禁缓存、响应结构、错误映射测试。
- `packages/api-client/test/studio-session.test.ts`：增加与共享 Client 扩展保持类型一致的预检 Mock；既有 CAS 逻辑与断言保持不变。

## 2026-11-18 · 第三十五批第八小批 Studio 双框架服务端预检

- `packages/api-client/src/server-release-preflight.ts`：共享当前服务端版本头/快照 SHA-256/只读报告/最终水位的四步 GET 编排，遇到摘要不一致或版本推进拒绝成功。
- `packages/api-client/test/server-release-preflight.test.ts`：新增 5 项当前版本、并发更新、摘要不一致、快照错版及 ACL 拒绝回归。
- `apps/web-react/src/studio/ServerReleasePreflight.tsx` 与 `apps/web-vue/src/studio/ServerReleasePreflight.vue`：独立于本地静态兼容性预检的手动服务端已保存版本预检；对比当前画布与真实快照、显示中文安全告知、授权失败时回报父级。
- `apps/web-react/src/studio/StudioPage.tsx` 与 `apps/web-vue/src/studio/StudioPage.vue`：接入上述双端组件，按工程/已知最新水位/授权上下文强制清理旧 UI 结果，不修改保存和 IndexedDB 流程。
- `scripts/test-studio-browser.mjs`：现有 `--release-preflight` 浏览器流程检查双端手动服务端入口存在、未执行时不展示服务端成功，继续保留 JSON 导入/恢复静态结果检查。

## 2026-11-18 · 第三十五批第九小批真实 Studio Keycloak 预检专项

- `scripts/test-oidc-studio-release-preflight.mjs`：复用已有隔离 Chrome/Edge、真实 Keycloak 登录与只读工程选择，顺序点击 React/Vue 正式 UI“检查服务端已保存版本”，守卫只允许同源工程 GET 并模拟预检 409/401/404，核对远端水位/摘要与本地画布/草稿/CAS。
- `scripts/test-oidc-studio-release-preflight.cases.mjs`：12 项纯 Node 契约、安全模式、CDP 序列化及 UI 选择器测试；`test:release:preflight:oidc:studio:config` 随 `ready` 自动执行，交互式 `test:release:preflight:oidc:studio:browser` 独立运行。

## 2026-11-18 · 第三十五批第十小批迟到认证拒绝回归

- `apps/web-react/src/studio/ServerReleasePreflight.tsx`、`apps/web-vue/src/studio/ServerReleasePreflight.vue`：预检失败的会话级授权拒绝与当前文档局部错误显示解耦，防止编辑期间延迟 401/403/404 丢失父级 CAS 失效信号。
- `scripts/test-oidc-studio-release-preflight.mjs`：原真实双 HTTPS Origin 浏览器专项新增指定当前版本的单次延迟 401，编辑画布后释放，严格比对 CAS 失效、本地 SVG/JSON/草稿不变。
- `scripts/test-oidc-studio-release-preflight.cases.mjs`：新增第 13 项 Node 离线门禁，覆盖单次延迟 401、拒绝提前释放或重臂、零网络写入。

## 2026-11-18 · 第三十五批第十一小批正式发布方案

- `docs/adr/0069-release-pointer-atomic-publication-design.md`：**Proposed** 的发布指针/代次、发布事件、独立 ACL、事务锁序、回滚目标、Runtime 只读加载及分阶段验收边界。尚无对应生产源码/数据库变更；不能将 ADR 视为已实现功能。

## 2026-11-18 · 第三十五批第十二小批发布事务评审矩阵

- `docs/RELEASE_TRANSACTION_REVIEW.md`：ADR-0069 Proposed 设计的 R-01～R-08 维护者决策、I-01～I-06 不变量和 T-01～T-22 未来数据库/HTTP/Runtime 安全负向测试；当前只用于评审，不包含可执行发布代码。
- `docs/adr/0069-release-pointer-atomic-publication-design.md`：新增评审矩阵交叉引用，**状态仍为 Proposed**。

## 2026-11-18 · 第三十五批第十三小批 ADR-0069 Accepted 架构决策

- `docs/adr/0069-release-pointer-atomic-publication-design.md`：ADR-0069 已由维护者批准为 **Accepted**；仅确定正式发布指针、代次、原子事务、独立权限、回滚、Runtime 和工业安全边界，不代表功能实现。
- `docs/RELEASE_TRANSACTION_DECISION_RECORD.md`：记录维护者批准的 R-01～R-08 决策基线及后续实施顺序。
- `docs/RELEASE_TRANSACTION_REVIEW.md`：记录已批准的 R-01～R-08、I-01～I-06 不变量和 T-01～T-22 **未来测试义务**；T 场景尚未执行。
- FR-008 继续规划中；当前 main 无正式发布/回滚写 API、Runtime 发布指针加载或设备写入许可。

## 2026-11-19 · 第三十五批 B 阶段正式发布 Schema 复合引用

- apps/server/prisma/schema.prisma：六个工程持久化模型；发布状态、发布事件和不可变版本通过租户/工程/修订/摘要/代次复合关系保持引用闭包。
- apps/server/prisma/migrations/20261118000000_release_state_and_events/migration.sql：正式发布状态/事件表及默认拒绝的独立发布权限；已应用迁移保持不可变。
- apps/server/prisma/migrations/20261119000000_release_state_event_integrity/migration.sql：版本摘要复合唯一键、发布状态与事件的复合外键及其中文索引注释。
- apps/server/test/release-schema.db-spec.ts：隔离 PostgreSQL 验证跨工程事件引用、错误代次、错误版本摘要和正确状态引用。

## 2026-11-19 · 第三十五批 C1 正式发布事务（已合并）

- `apps/server/src/projects/project-release-safety-gate.ts`：正式发布安全门禁接口；生产默认 Provider 固定 fail-closed，门禁未完成返回 503。
- `apps/server/src/projects/prisma-project-release-store.ts`：发布事务仓储，负责输入白名单、会话/身份/ACL 事务内复核、工程/发布状态/不可变版本行锁、双 CAS、幂等、快照完整性、Core 静态预检、事件与发布指针原子提交。
- `apps/server/src/projects/prisma-project-release-store.spec.ts`：发布事务仓储单元测试，13 项覆盖输入、会话、权限、CAS、快照、默认门禁、事务提交和幂等。
- `apps/server/src/projects/project-api.controller.ts`：增加 `POST /api/v1/projects/:projectId/releases`，要求 `release:publish` 和 UUID v4 `Idempotency-Key`。
- `apps/server/src/projects/project-api.exception-filter.ts`：映射发布冲突、会话失效、静态预检失败和门禁未就绪；错误响应禁止缓存。
- `apps/server/src/projects/project-persistence.module.ts`：注册发布仓储和默认安全门禁 Provider。
- `apps/server/test/projects-api.e2e-spec.ts`：HTTP 路由、独立权限、CSRF、no-store 和默认门禁错误映射；完整服务端 E2E 59/59 通过。
- `apps/server/test/release-transaction.db-spec.ts`：真实隔离 PostgreSQL 发布事务测试，10 项覆盖事件/指针原子性、幂等、并发 CAS、撤权/会话锁竞争及 fail-closed 场景；最终 10/10 通过。
- `apps/server/test/projects-cas-cookie-http.db-spec.ts`：双 Cookie 真实 HTTP + PostgreSQL CAS 测试，11 项覆盖身份隔离、CSRF/Origin、并发 CAS、迟到响应、注销、ACL 撤销和只读预检；最终 11/11 通过。测试模块注册真实发布仓储与默认 fail-closed 安全门禁。

## 2026-11-19 · 第三十五批 C1 合并与验收状态

PR #100 已合并至 main（`8db55e4b1bb97d69c08dc9238eb61f76071b7e72`）。C1 新增发布事务仓储、默认 fail-closed 安全门禁和发布 HTTP 路由；生产发布请求仍返回 503。最终 Windows 验收：PostgreSQL 6/6 文件、52/52 用例；单测 633/633；HTTP E2E 59/59；React/Vue/Server 构建及完整 `ready` 通过。

## 2026-11-19 · 第三十五批 D1 服务端只读发布读取候选

- `apps/server/src/projects/project-access-policy.ts`：增加独立工程权限 `release:read`；不加入工程创建者默认权限。
- `apps/server/src/projects/prisma-project-release-store.ts`：增加 `readCurrent`；事务内复核会话、主体、ACL、发布状态、最后发布事件和不可变快照摘要；工程锁只查询 `project_id`，不读取 `head_revision`。
- `apps/server/src/projects/project-api.controller.ts`：增加 `GET /api/v1/projects/:projectId/releases/current`，独立 `release:read` Guard 与 `no-store`。
- `apps/server/prisma/migrations/20261119180000_release_read_permission/migration.sql`：扩展工程授权权限 CHECK 白名单并更新中文列注释，不自动授予现有主体。
- `apps/server/src/projects/project-access-policy.spec.ts`、`prisma-project-release-store.spec.ts`：覆盖权限不继承、未发布状态、发布事件/指针和快照摘要校验。
- `apps/server/test/projects-api.e2e-spec.ts`、`release-transaction.db-spec.ts`、`release-schema.db-spec.ts`：覆盖 HTTP 会话/ACL、未发布、仅 release:read、跨租户同 ID、快照篡改和真实数据库权限约束。

本节记录的是 D1 候选分支内容；测试与迁移结果须以维护者 Windows 和隔离 PostgreSQL 实测为准。

## 2026-11-20 · 第三十五批 D2a 共享发布态基础设施候选

- `packages/core/src/published-release.ts`：严格解析当前正式发布响应，验证指针、事件、不可变快照和 SHA-256；由 Core `index.ts` 导出。
- `packages/core/test/published-release.test.ts`：未发布、已发布、回滚、跨工程、异常状态、额外字段和篡改负向测试。
- `packages/api-client/src/index.ts`：增加 `ScadaApiClient.readCurrentRelease(projectId, signal?)`，复用同源 Cookie Fetch 安全协议；为发布快照响应预留有限元数据容量。
- `packages/api-client/test/published-release.test.ts`：同源、禁止缓存、响应大小、授权拒绝、快照与网络失败测试；`studio-session.test.ts` 同步既有完整接口 Mock。
- `packages/runtime/src/published-runtime.ts`：`PublishedRuntime` 及发布状态机；由 Runtime `index.ts` 导出，不混用演示 `DemoRuntime`。
- `packages/runtime/test/published-runtime.test.ts`：未发布/已验证、离线、撤权、事件代次回退、合法回滚、跨工程旧响应、停止取消、非法 ID 等用例。

没有新增后端路由、数据库迁移、设备写入或前端 UI 变更。

## 2026-11-20 · 第三十五批 D2b 发布指针刷新与版本切换候选

- `packages/runtime/src/published-runtime-refresher.ts`：新增 `PublishedRuntimeRefresher`，通过外部 `start/refresh/setVisible/stop` 控制串行发布指针 GET；定时刷新默认 15 秒、单次请求超时默认 10 秒、离线有界退避默认最多 60 秒；测试可注入调度器。
- `packages/runtime/src/published-runtime.ts`：补充 `expire()` 处理无响应读取超时，以及 `suspend()` 隐藏时清空可显示正文但不清除同会话单调发布水位；原 `stop()` 仍彻底清理。
- `packages/runtime/src/index.ts`：导出刷新器和调度器配置类型。
- `packages/runtime/test/published-runtime-refresher.test.ts`：新增定时切版、未变化指针校验、离线退避/恢复、授权撤销、摘要篡改、隐藏/重显、水位防回退、并发单请求、超时迟到响应、停止/工程切换资源回收及参数校验测试。

没有新数据库迁移、API 写入、React/Vue UI 变更或工业设备操作。

## 2026-11-20 · 第三十五批 D3/D4 双框架正式发布只读 UI 候选

- `packages/runtime/src/published-runtime-view.ts`：共享发布状态中文名称及 `publishedSnapshotSvg`；仅空 Tag 静态 SVG、Schema 白名单，不混入模拟值。
- `packages/runtime/src/index.ts`：导出只读发布视图契约。
- `packages/runtime/test/published-runtime-view.test.ts`：状态中文文案、静态 SVG 不携带模拟 Tag 和空页面拒绝的基础单测。
- `apps/web-react/src/runtime/PublishedRuntimePage.tsx`：React 页面挂载创建受控会话，输入工程 ID、显式读取/刷新/停止、可见性与卸载清理、静态组态预览。
- `apps/web-vue/src/runtime/PublishedRuntimePage.vue`：Vue Composition API 对等实现，复用相同运行时控制器和状态。
- `apps/web-react/src/App.tsx`、`apps/web-vue/src/App.vue`：新增对等第三导航项“已发布运行”，两端均懒加载新页，不取代原模拟监控或 Studio。
- `packages/runtime/src/runtime.css`：共享只读工程 ID 输入、按钮和发布状态样式，无新样式依赖。

无 Prisma Schema、发布写事务、生产安全门禁或外部依赖变更。

## 2026-11-20 · 第三十五批 D5a 真正 OIDC/HTTPS 发布读取只读拒绝候选

- `scripts/test-oidc-published-runtime-readonly.mjs`：复用可信 Keycloak Lab 和 Chrome/Edge CDP，真实 React/Vue 页面点击“已发布运行”，固定随机不存在工程 ID 的只读发布路径，断言拒绝、无静态 SVG、Tag `UNAVAILABLE` 与零工程写入；浏览器页面函数自包含且只输出安全类别。
- `scripts/test-oidc-published-runtime-readonly.cases.mjs`：新增 10 项 Node 自有门禁测试，覆盖无参模式、同源 GET、非 GET/跨站/正文拦截、身份路由透传、重复安装、CDP 独立作用域、真实按钮选择、非法 ID、脱敏状态及异常脱敏。
- 根 `package.json`：`test:published:oidc:config`（加入 `ready`）、`test:published:oidc:browser`（手工启动，需真实 HTTPS 与 IdP 登录）。
- 对应需求、SDD、架构、验收与上下文文档同步；不新增运行时依赖、数据库迁移或设备接口。

## 2026-11-20 · D5b1 本机未发布授权夹具准备入口

- `scripts/prepare-oidc-published-unreleased.mjs`：受限 OIDC Lab 真实已授权未发布夹具准备；默认仅预检迁移与可信主体，显式确认后通过现有 HTTP 工程创建 API 建立随机新工程，再以单一可回滚 SQL 事务补充此工程的 `release:read`，最后只读核对 UNRELEASED。
- `scripts/prepare-oidc-published-unreleased.cases.mjs`：9 项 Node 安全回归，包括非法/生产参数拒绝、CSRF 同源工程创建、首版/审计/状态/ACL 核验、回滚及脱敏、只读发布 GET。
- 根 `package.json`：`test:published:oidc:fixture:config` 加入 `ready`；`oidc:lab:published:unreleased` 为必须人工显式执行的真实数据准备工具，不加入 `ready`。

本小批不改变共享 Core、Vue/React、NestJS 实现、Prisma Schema/迁移、生产发布安全门禁或设备读写，新增数据只在维护者明确授权的本机 Lab 手工执行时产生。

## 2026-11-20 · D5b2 已授权未发布离线恢复安全测试

- `scripts/test-oidc-published-runtime-offline.mjs`：双框架 HTTPS OIDC 浏览器专项，已存在的 `d5b-unreleased-<UUIDv4>` 只读工程，真实 GET 200 → 一次 Fetch 网络拒绝（模拟）→ 离线无快照 → 真实 GET 200 恢复 → 停止读取；不连接设备、不修改数据库或权限。
- `scripts/test-oidc-published-runtime-offline.cases.mjs`：9 项离线故障输入边界、注入时序、一次性失败、跨 Origin 与写入拒绝、真实控件、清空状态、请求审计和脱敏门禁。
- `package.json`：`test:published:oidc:offline:config` 加入 `ready`；`test:published:oidc:offline:browser` 保持需要维护者手工登录的独立真实浏览器专项。

## 2026-11-20 · D5b3 单次模拟 HTTP 404 访问拒绝与恢复

- `scripts/test-oidc-published-runtime-denied.mjs`：本机双框架可信 HTTPS OIDC 浏览器只读专项；真实 200 UNRELEASED → 只对精确当前工程发布 GET 本地构造一次 HTTP 404 → 状态 denied/无快照 → 真实 200 恢复 → 停止读取；绝不进行数据库 ACL 删除或发布写入。
- `scripts/test-oidc-published-runtime-denied.cases.mjs`：9 项默认只读参数、单次 404 模拟、跨站/非 GET 拦截、状态清理、请求白名单和错误脱敏门禁。
- `package.json`：`test:published:oidc:denied:config` 加入完整 `ready`；`test:published:oidc:denied:browser` 需要维护者手动 Keycloak 登录，独立验收且不加入 `ready`。

## 2026-11-20 · D5b4a 真实发布读取 ACL 撤销前只读预检

- `scripts/preflight-oidc-published-revocation.mjs`：强制无参数，使用现有受控本机 Keycloak/HTTPS/PG Lab 校验器；在 PostgreSQL `REPEATABLE READ READ ONLY` 事务内确认原 D5b1 工程、四项权限、发布迁移和可信身份完整，以及尚无 `d5b4-revoke-%` 专用工程；最终 ROLLBACK/关闭连接。
- `scripts/preflight-oidc-published-revocation.cases.mjs`：10 项 Node 脱敏、只读 SQL、事务回滚、数据库/迁移/身份/工程/ACL 漂移拒绝安全门禁。
- `package.json`：`test:published:oidc:revoke:preflight:config` 加入 `ready`；`oidc:lab:published:revoke:preflight` 为维护者手工执行的真实数据库只读检查（不加入 `ready`）。
- 后续真实撤权须对全新独立工程单独授权，**绝不复用或删除已通过 D5b1～D5b3 专项的原工程授权**。

## 2026-11-20 · D5b4b 独立撤权夹具准备

- `scripts/prepare-oidc-published-revocation.mjs`：默认无参只读检查 D5b4a 基线；单独授权后才能使用显式双确认，生成全新 `d5b4-revoke-<UUIDv4>`，通过正式同源 BFF POST / Cookie CSRF 创建唯一空白首版，`SERIALIZABLE` 检查首版/审计、D5b1 原授权并仅给新工程 INSERT 一条 `release:read`，最后只读验证 `200 UNRELEASED`，不做 ACL 删除。
- `scripts/prepare-oidc-published-revocation.cases.mjs`：11 项 Node 测试覆盖写入参数、跨 Origin、CSRF、工程 ID、授权限域、事务回滚、原工程保护、发布 GET 只读与脱敏。
- `package.json`：新增 `test:published:oidc:revoke:fixture:config` 并加入 `ready`；新增只读默认入口 `oidc:lab:published:revoke:fixture`，独立真实 Lab 验收必须手动执行，写入仍需额外批准。

## 2026-11-22 · D5b4c 实际撤权前的专用工程只读核验

- `scripts/preflight-oidc-published-revocation-target.mjs`：要求明确传入现有 `d5b4-revoke-<UUIDv4>`，只在可信本机 OIDC/PG Lab 的 `REPEATABLE READ READ ONLY` 事务中检查独立工程唯一性、首版/未发布/四项 ACL，并核对原 D5b1 工程和授权完整；零数据写入。
- `scripts/preflight-oidc-published-revocation-target.cases.mjs`：10 项 Node 测试覆盖严格参数、数据库/迁移/身份、工程唯一性、首版/事件、目标与旧项目 ACL、SQL READ ONLY、回滚及诊断脱敏。
- `package.json`：`test:published:oidc:revoke:target:config` 加入 `ready`；`oidc:lab:published:revoke:target` 必须在维护者另行授权创建独立工程后手动运行。当前无工程时应安全失败，不得伪造成功。

## 2026-11-22 · D5b4d 双阶段真实只读浏览器安全验收候选

- `scripts/test-oidc-published-revocation-readonly.mjs`：只接受 `--phase before|after --project-id d5b4-revoke-<UUIDv4>`；复用原双框架 OIDC/HTTPS CDP 与只读工程 Fetch 门禁，新增不改响应的 `no-store` 和非重定向同源观察器；严格要求撤权前真实 200/UNRELEASED、撤权后真实 404/denied、零快照与零写入，并检查停止读取后无新增 GET。
- `scripts/test-oidc-published-revocation-readonly.cases.mjs`：15 项 Node 安全回归定义，覆盖参数拒绝、独立 CDP 函数、GET 及缓存头、跨 Origin/写入拦截、阶段错位、状态清理和诊断脱敏。
- `package.json`：`test:published:oidc:revoke:readonly:config` 进入 `ready`；`test:published:oidc:revoke:readonly:browser` 为需要独立授权专用工程/未来真实撤权后的手工运行入口，不加入 `ready`。

本批不变更服务端权限、Prisma Schema/SQL、React/Vue 生产 UI、工程数据、工业设备。当前仅完成候选代码与隔离自检，正式 Windows/Keycloak/PostgreSQL 验收尚待执行。

## 2026-11-22 · D5b4e 撤权后 PostgreSQL 只读审计候选

- `scripts/preflight-oidc-published-revocation-target.mjs`：原 D5b4c 只读 SQL 与前置四项 ACL 默认校验不变；额外导出撤权后目标 ACL 严格三项判定，支持仅内部调用的 `after` 阶段，继续核对原 D5b1 工程与全部安全元数据，始终 READ ONLY/ROLLBACK。
- `scripts/preflight-oidc-published-revocation-after.mjs`：D5b4e 独立只读 CLI，只接受明确的 `d5b4-revoke-<UUIDv4>` 工程 ID，复用可信本机 OIDC/PG 目标检查和原 SQL，不提供创建、撤权或恢复操作。
- `scripts/preflight-oidc-published-revocation-after.cases.mjs`：11 项 Node 测试定义，覆盖三项最小权限、旧 D5b1 四项、首版/审计/发布状态、迁移/可信身份、唯一工程、只读事务/回滚、非法参数和错误脱敏。
- 根 `package.json`：`test:published:oidc:revoke:after:config` 加入 `ready`；`oidc:lab:published:revoke:after` 为人工运行、不会自动触发的真实 PostgreSQL READ ONLY 核验入口。

本批不修改 NestJS 业务、Vue/React Runtime、Prisma Schema/迁移或工业设备读写功能，禁止真实数据库写入。

## 2026-11-22 · D5b4f 同阶段只读验收编排

- `scripts/test-oidc-published-revocation-sequence.mjs`：手工 CLI，阶段仅可为 `before` / `after` 且工程 ID 必须是 `d5b4-revoke-<UUIDv4>`；固定串行调用同阶段 PostgreSQL 只读核验 → React/Vue 真实只读 GET → PostgreSQL 再核验，所有命令使用 Node `process.execPath` / `shell: false`，任意失败立即中止。
- `scripts/test-oidc-published-revocation-sequence.cases.mjs`：10 项离线安全门禁，覆盖非法参数、固定脚本及顺序、双阶段差异、首次失败/浏览器失败/末次漂移停止、异步串行和异常脱敏。
- 根 `package.json`：`test:published:oidc:revoke:sequence:config` 纳入 `ready`；真实 `oidc:lab:published:revoke:sequence` 仅供以后获单独授权人工执行，不在自动检查中。

D5b4f 不更改 D5b4c/D5b4d/D5b4e 原有安全脚本、NestJS/Prisma、Vue/React 生产业务代码或工业设备读写能力。

## 2026-11-22 · D5b4g 专用单条发布读取授权撤销候选

- `scripts/preflight-oidc-published-revocation-target.mjs`：提取不含事务控制的 `readPublishedRevocationRows` 查询，供原 D5b4c/e READ ONLY 检查与新锁内事务复用；原前后 ACL 断言、查询 SQL、READ ONLY/ROLLBACK 流程保持不变。
- `scripts/revoke-oidc-published-read-target.mjs`：独立候选，默认只读；未来写入需目标工程 ID 双重确认和受控 Lab，`SERIALIZABLE` 锁目标工程行，锁内复核全部基线，仅单条定向 `DELETE … RETURNING`，再校验 D5b4e 三项 ACL 和原 D5b1，提交后独立 READ ONLY 复核；任何不确定状态禁止自动重试。
- `scripts/revoke-oidc-published-read-target.cases.mjs`：新增 13 项 Node 离线安全用例定义，覆盖非法参数、精确删除范围、前后 ACL、并发漂移模拟、回滚、未知 COMMIT 与安全脱敏。
- 根 `package.json`：`test:published:oidc:revoke:single:config` 纳入 `ready`；`oidc:lab:published:revoke:single` 为必须单独授权并人工运行的受控入口，绝不自动调用。

本批没有修改 NestJS ACL 管理服务、Prisma Schema/迁移、React/Vue 业务代码或工业设备，**尚未执行任何数据库写入**。

## 2026-11-22 · D5b5 Studio 同工程撤权发布读取与草稿保护候选

- `scripts/test-oidc-studio-revoked-draft.mjs`：双框架真实只读浏览器入口，仅接收已存在的 `d5b4-revoke-<UUIDv4>`；临时独立浏览器 Profile、BFF 可信登录、Studio 正式项目列表与首版载入、IndexedDB 草稿保存、未保存 SVG/JSON 编辑、同一工程真实发布指针 GET 404/no-store、前后本地数据与 CAS 严格比对。远端工程写请求全部拦截，不能创建工程、撤销/恢复 ACL。
- `scripts/test-oidc-studio-revoked-draft.cases.mjs`：11 项离线 Node 测试定义，覆盖只读请求白名单、页面 CDP 自包含、响应来源/缓存、草稿准备判别力、编辑/草稿/CAS 漂移、请求多发及错误脱敏。
- 根 `package.json`：`test:published:oidc:revoke:studio:config` 加入 `ready`；`test:published:oidc:revoke:studio:browser` 仅供真实 Lab 单独人工执行，不自动接入 `ready`。

不修改 React/Vue Studio 生产源码、Schema、NestJS 授权、Prisma SQL 及工业设备功能。

## 2026-11-22 · D5b5b React/Vue 同源双标签页只读回归候选

- `scripts/test-oidc-studio-revoked-multitab.mjs`：严格只接收已撤权 `d5b4-revoke-<UUIDv4>`；复用现有 Chrome/Edge 临时 Profile 和第二标签页 CDP、真实 OIDC 同主体、两标签首版 Studio 只读载入、第一标签本地 IndexedDB 草稿保存、两标签未保存文本、真实页面可见性切换及顺序单次同源发布 GET 404；前后 SVG、JSON SHA-256、草稿摘要、CAS 必须严格不变，工程 API Fetch 写入由已有只读守卫拦截。
- `scripts/test-oidc-studio-revoked-multitab.cases.mjs`：新增 **11 项** Node 离线安全门禁，覆盖命令参数拒绝、共享草稿数量/哈希、首版 CAS/自动保存、各标签本地数据漂移、守卫阻断及独立 CDP 可见性/安全诊断。
- `scripts/test-oidc-studio-revoked-draft.mjs`：只导出已有首版载入和 Studio 本地快照函数供第二小批复用，原第一小批运行流程、断言和真实登录契约不变。
- `scripts/test-oidc-studio-multitab.mjs`：只导出已存在的 `openCompanionChromeTab`，不调用该旧脚本的创建工程、服务端保存或数据库审计流程。
- 根 `package.json`：`test:published:oidc:revoke:multitab:config` 纳入 `ready`；`test:published:oidc:revoke:multitab:browser` 必须手工运行，绝不在自动质量链连接 Keycloak。

**覆盖界限**：这是同一 Origin 的真实双标签页**顺序**只读发布 GET 与本地保护，并非同时挂起多个响应、Studio 内部迟到响应状态机或真实多标签工程写入竞态。未修改 React/Vue 生产逻辑、NestJS/Prisma、工业设备或权限授权。

## 2026-11-22 · D5b5c 双标签页真实 404 逆序交付测试候选

- `scripts/test-oidc-studio-revoked-late-gate.mjs`：独立 CDP 页面函数及纯 Node 断言，只挂起已到达真实 HTTP 404 的 Response 交付，保证同源、单次 GET、禁缓存、零重定向及固定诊断状态；不制造模拟响应。
- `scripts/test-oidc-studio-revoked-late-gate.cases.mjs`：13 项原生 Node 安全用例，含双页 Promise 同时 pending、逆序释放、重复请求、意外状态、CDP Realm 自包含与敏感信息脱敏。
- `scripts/test-oidc-studio-revoked-late-multitab.mjs`：React/Vue 两 Origin 各用同一隔离 Profile 的两个真实标签页，在一次本地 IndexedDB 草稿和未保存编辑基础上逆序交付两个真实 GET 404，严格核对 SVG、JSON、草稿与 CAS。
- `scripts/test-oidc-studio-revoked-multitab.mjs`：仅导出原有 `waitForStudioReady`、`switchToTab` 两个辅助函数供新浏览器脚本复用；原顺序执行逻辑不变。
- 根 `package.json`：`test:published:oidc:revoke:late:config` 纳入 `ready`，`test:published:oidc:revoke:late:browser` 仅限维护者本机可信 Lab 手工执行。

**不修改** React/Vue/NestJS/Prisma/工程授权或工业设备；测试不会在服务端创建工程、回滚撤权或执行版本 POST。

## 2026-11-22 · E-077 D5b5b/D5b5c 已知错误精确诊断

- `scripts/test-oidc-studio-revoked-multitab.mjs`：新增 `D5B5_PROTECTION_REASONS` 与 `classifyD5b5PreservationFailure`；`verifySingleRevokedGet` 在原有 `requireD5b5Preserved` 抛错后输出白名单类别，不合并请求、响应及草稿异常。
- `scripts/test-oidc-studio-revoked-late-multitab.mjs`：复用同一诊断分类，避免 D5b5c 将 D5b5 的已知固定错误再次泛化；完整原 404/草稿/CAS 断言保留。
- `scripts/test-oidc-studio-revoked-multitab.cases.mjs`：增加 5 项原严格断言正反向及分类覆盖；`scripts/test-oidc-studio-revoked-late-gate.cases.mjs`：增加 1 项安全白名单透传测试。
- `scripts/test-oidc-studio-revoked-draft.mjs` 与只读网络守卫、React/Vue Studio、NestJS、Prisma、工程 ACL 均未修改。浏览器失败的实际底层差异仍待 Windows 真实阶段分类。

## 2026-11-22 · E-078 异步工程只读 GET 守卫响应等待

- `scripts/test-oidc-studio-revoked-multitab.mjs`：新增 `requireD5b5ReadGuardProgress` 与 `waitForD5b5ReadGuardSettled`，只等待真实 `fetch` 已发出但尚未登记的状态返回；两次发布 GET 前后及最终复核前使用，有界超时保持失败。
- `scripts/test-oidc-studio-revoked-late-multitab.mjs`：复用同一只读响应结算等待，避免第二页真实 Response 交付后拿未完成的后台 GET 状态做严格数量比较；仍完整执行相同的 404/no-store/无重定向、SVG/JSON/草稿/CAS 与零写入检查。
- `scripts/test-oidc-studio-revoked-multitab.cases.mjs`：新增 4 项异步响应补齐、只读门禁异常、额外 GET 严格拒绝的离线用例，目标由 16 项变成 20 项。D5b5c 原 14 项未修改。
- 原有 `scripts/test-oidc-published-runtime-readonly.mjs` 的响应记录机制、业务代码与数据库权限均不变。

## 2026-11-22 · E-079 D5b5c 响应逆序交付与可见性恢复顺序

- `scripts/test-oidc-studio-revoked-late-multitab.mjs`：第二标签先交付并完成单次目标 GET/404 检查后，**第一标签保持隐藏完成后交付及相同严格检查**；随后 `switchToTab(browser, second)` 恢复第一标签可见，执行最终 SVG/JSON/IndexedDB/CAS 和零工程写入复核。可见性切换不会插入两次响应交付的严格请求计数窗口。
- `scripts/test-oidc-studio-revoked-late-gate.cases.mjs`：新增 1 项 Node 负向边界用例，验证隐藏的第一标签仍能接收真实 Response、第二标签先交付且两页各只发一次只读 GET；总数由 14 增至 15 项。
- `scripts/test-oidc-studio-revoked-multitab.mjs`、已合并 D5b5b 顺序浏览器行为、原始只读 HTTP 守卫、Vue/React/NestJS 生产代码、Prisma 与 ACL 均未修改。

## 2026-11-22 · D5b6 已撤权已发布运行页隐藏重显只读验收

- `scripts/test-oidc-published-revoked-visibility.mjs`：真实 React/Vue“已发布运行”业务导航与原生按钮、可信 OIDC/BFF、两个同源 Chrome 标签页可见性切换；复用既有工程 API 只读守卫和 D5b4 状态观察器，逐阶段严格比较首次 404、隐藏清空、重显第二次真实 404、停止后零新增请求及 Tag `UNAVAILABLE`。
- `scripts/test-oidc-published-revoked-visibility.cases.mjs`：新增 13 项 Node 离线安全门禁，严格拒绝不可信工程 ID、额外 GET/状态码、缓存或重定向、残留发布数据、被阻断写入及诊断敏感泄漏。
- 根 `package.json`：`test:published:oidc:revoke:visibility:config` 加入 `ready`；`test:published:oidc:revoke:visibility:browser` 需维护者本机可信 HTTPS/Keycloak Lab 手工执行，不自动进 `ready`。
- 复用 `apps/web-react/src/runtime/PublishedRuntimePage.tsx`、`apps/web-vue/src/runtime/PublishedRuntimePage.vue`、`PublishedRuntimeRefresher` 和已存在 D5b4/D5b5 CDP 辅助函数，不修改生产代码或数据库/ACL。

## 2026-11-22 · D5b7a 已发布运行拒绝与迟到合法响应纯测试

- `packages/runtime/test/published-runtime-refresher.test.ts`：沿用 `published()` 合法快照夹具、`manualClock()` 单次调度与 `fixture()` 注入，只新增 2 项 `verified → loading → denied` 和 `verified → loading → hidden → denied → late 200 ignored` 测试。现有 15 项变为预计 17 项；无生产 Runtime 代码变更。
- 根 `pnpm run ready` 本身已包含共享 Vitest，**无需新增 package.json 命令**。`docs/HARNESS.md` 提供 Windows 定向 `vp test` 与完整质量链指令，不涉及 Keycloak、PostgreSQL、Lab 写入、ACL 恢复或工业设备。

## 2026-11-22 · D5b7b 已发布工程元数据离线分类

- `scripts/audit-published-fixture-metadata.mjs`：纯函数核验显式独立工程 ID、可信本机 Lab 元数据、`release:read` 授权、未发布空指针及已发布版本/事件一致性；只返回 `DENIED`、`UNRELEASED` 或 `RELEASED_METADATA_ONLY`，不读取快照正文、连接数据库或操作 ACL。
- `scripts/audit-published-fixture-metadata.cases.mjs`：14 项原生 Node 安全回归，含非法参数、租户/主体/授权、版本摘要、事件、未发布状态、额外敏感字段及无副作用保护。
- 根 `package.json`：新增 `test:published:oidc:fixture:metadata:config` 并纳入 `ready`；没有真实数据库/浏览器自动命令。

此处仅建立 Issue #126 后续只读审查的**离线元数据门禁**，真实已发布夹具、发布快照校验、在线 `verified → denied` 和工业安全审批均未完成。

## 2026-11-22 · D5b7c 发布夹具数据库只读审查入口

- `scripts/inspect-published-fixture-readonly.mjs`：显式独立工程 ID 入口，复用现有可信本机 OIDC Lab 目标校验，查询三项已完成迁移、活动身份/预绑定、工程权限、发布指针/版本/事件最小元数据；严格 `REPEATABLE READ READ ONLY` 和 `ROLLBACK`，不会读取快照正文。
- `scripts/inspect-published-fixture-readonly.cases.mjs`：原生 Node 离线 Mock 负向测试，覆盖唯一读授权、真实 SQL 参数、发布/未发布/撤权状态、缺失迁移、身份、版本/事件漂移、SQL 故障及脱敏。
- `package.json`：增加 `test:published:oidc:fixture:readonly:config` 并加入 `ready`；单独手动入口 `oidc:lab:published:fixture:readonly` 不属于自动质量链。

不修改 React/Vue、NestJS、Runtime、Prisma 迁移、ACL 或发布门禁；无真实已发布夹具或正式撤权验证证据。

## 2026-11-22 · D5b7d 原 D5b1 未发布基线只读保护

- `scripts/assert-published-fixture-baseline.mjs`：纯函数严格核验固定 D5b1 原工程首版、版本保存审计、零发布代次/指针/事件及四项原主体 ACL；只接受最小元数据字段，不读取工程正文。
- `scripts/assert-published-fixture-baseline.cases.mjs`：原基线完整、漂移/跨主体/额外权限/污染字段和输入不可变性等 5 项 Node 独立安全测试。
- `scripts/inspect-published-fixture-readonly.mjs`：复用既有事务，在验证身份和读取目标之前查询六类原工程元数据，基线漂移安全拒绝并 ROLLBACK。
- `scripts/inspect-published-fixture-readonly.cases.mjs`：扩展原 Mock 区分目标与 D5b1 原工程，新增原基线漂移/SQL 故障导致目标查询数为零的测试。
- 根 `package.json`：新增 `test:published:oidc:fixture:baseline:config` 并纳入 `ready`；真实数据库只读工具仍为独立人工入口。

本轮仅是 Issue #126 的离线安全前置条件，不证明已发布 fixture 存在、快照真实 verified 或已完成在线 ACL 撤权。

## 2026-11-22 · D5b7e 目标工程完整 ACL 只读安全核验

- `scripts/inspect-published-fixture-readonly.mjs`：目标 ACL `SELECT subject_id, permission` 只按租户/工程限定，不再 SQL 先过滤指定主体或单个读取权限；`normalizePublishedFixtureTargetGrants` 检查全量权限元数据仅属于可信主体的三项基础权限或四项加唯一读取权限，拒绝重复/多余/跨主体/污染字段、孤立 ACL。保留 D5b7d 原 D5b1 基线、`READ ONLY` 事务与 `ROLLBACK`。
- `scripts/inspect-published-fixture-readonly.cases.mjs`：原 14 项集成测试扩展为 17 项定义，新增完整授权、撤权仅三项、混入额外发布权限/其他主体/重复/缺失授权和工程不存在但残留 ACL 的失败场景。

不修改原 D5b7b 分类器契约、实际权限、发布状态、Prisma Schema、生产 API 或工业设备。

## 2026-11-22 · D5b8a 发布安全门禁受控阻塞清单

- `apps/server/src/projects/project-release-safety-gate.ts`：新增 `assessProjectReleaseSafety(snapshot, context)`，对真实服务端发布输入汇总固定的上下文、Runtime、Tag 来源及工业安全未交付阻塞类别；`ProjectReleaseSafetyGate.assertReady` 已接入该检查，但仍**无条件**抛 `ProjectReleaseGateUnavailableError`，仅新增不可回传原始正文的结构化内部诊断，绝不打开发布写入。
- `apps/server/src/projects/project-release-safety-gate.spec.ts`：6 项 Vitest 负向测试定义；使用共享 Core 生成真实结构的项目快照，覆盖双框架共用 Runtime 预检与正式门禁默认拒绝、SQL 零调用、主体与工程隔离及诊断脱敏。
- 现有 `PrismaProjectReleaseStore.publish` 调用点与事务/幂等/CAS/发布事件逻辑未改；Core 与前端未变。新阻塞检查不执行 SQL 或调用工业设备，也不创建、修改或删除测试夹具。

D5b8a 的静态代码检视不等于生产门禁安全评审完成；Issue #126 继续 Open。

## 2026-11-22 · D5b7f 无工程 ID 受控只读发现

- `scripts/discover-published-fixture-readonly.mjs`：无参数的本机可信 Lab 只读发现器；先核实发布迁移、可信身份和原 D5b1 基线，再限于 `d5b7b-published-%`、独立 `release:read`、非零已发布指针及最多两条 ID 的查询。零条/多条不泄漏 ID；唯一候选通过现有完整只读审查后才显示 ID 和元数据结论。
- `scripts/discover-published-fixture-readonly.cases.mjs`：16 项 Node Mock 安全回归定义，覆盖非法参数、严格命名空间、只读事务、迁移/主体/基线、查询上限、异常回滚及第二次审查拒绝。
- 根 `package.json`：`test:published:oidc:fixture:discover:config` 仅运行离线 Mock 并加入 `ready`；`oidc:lab:published:fixture:discover` 为单独、须确认 Lab 授权才能手动运行的真实 PostgreSQL 只读入口。

本批没有修改现有业务 API、Schema、迁移、ACL、生产发布门禁、工业设备或 Vue/React 行为。

## 2026-11-22 · D5b8 正式已发布夹具准入方案（仅文档）

- `docs/adr/0070-isolated-published-fixture-safety-review.md`：**Proposed**；定义 Issue #126 真实独立已发布 Lab 夹具合法产生所需的发布安全门禁、设计/操作分层审批、真实版本/事件/HTTP 证据、单项撤权与恢复边界，以及 LF-01～LF-12 未来验收矩阵。没有可执行写入。
- `docs/RELEASE_TRANSACTION_REVIEW.md`：说明它与已批准 ADR-0069 R-01～R-08、现存固定拒绝门禁之间的关系；新增方案不改变既有正式发布事务和只读发现工具。
- `docs/PROJECT_CONTEXT.md`、`docs/VALIDATION.md`：记录 D5b7f 本机 `NOT_FOUND` 的真实证据、D5b8 Proposed 状态及未执行/未授权的边界。

生产代码 `apps/server/src/projects/project-release-safety-gate.ts` 仍为 fail-closed；没有新的 Prisma 模型、迁移、NestJS API、客户端、网关或设备写入。

## 2026-11-22 · D5b8b 已发布 Runtime 静态兼容性复核

- `packages/runtime/src/published-runtime.ts`：已通过响应及快照摘要校验的 RELEASED 数据，在 `PublishedRuntime.acceptRelease` 写入发布指针水位和进入 `verified` 前执行共享 Core 运行时兼容性预检；不支持的规则、图元或绑定进入原有 `error` 清空状态。
- `packages/runtime/src/published-runtime-view.ts`：`publishedSnapshotSvg` 同样核验当前静态 SVG 兼容性，不允许未知图元通过占位渲染冒充正常发布画面；仍只渲染空 Tag 值。
- `packages/runtime/test/published-runtime.test.ts`、`published-runtime-view.test.ts`：新增有效 SHA-256 下运行时图元版本或规则不兼容的负向测试；尚待本机实测。
- 发布服务器的 `ProjectReleaseSafetyGate`、PostgreSQL、ACL、工业网关和 Vue/React 应用未改动，正式发布能力继续 fail-closed。

## 2026-11-22 · D5b8c Tag 来源与绑定安全阻塞细分

- `apps/server/src/projects/project-release-safety-gate.ts`：在既有 `assessProjectReleaseSafety` 内只读扫描共享工程快照的全部 Tag 定义、页面及图元绑定；增加 `TAG_BINDING_SOURCE_UNVERIFIED` 和 `TAG_BOUND_TYPE_UNRESOLVED` 两个固定内部阻塞类别，保留 `TAG_SOURCE_UNVERIFIED` 和 `validateProjectReleasePreflight`。没有可信来源/质量证据时不能由 Tag 展示元数据推断现场正常；正式 `assertReady` 仍无条件抛相同错误。
- `apps/server/src/projects/project-release-safety-gate.spec.ts`：更新已有阻塞清单精确断言，并增加 3 项负向用例，覆盖隐藏图元绑定、已绑定与未绑定 `unknown` 的区别、描述和显示名称伪造来源不造成安全放行或敏感信息输出。
- 既有 NestJS HTTP 503 过滤器、发布事务、Prisma/ACL、共享 Core/Runtime、React/Vue 与工业网关均未修改。该分类不是可信 Tag 来源认证实现，真实数据质量和工业只读安全准入依旧缺失。

## 2026-11-22 · D5b8d 工业只读策略诊断细分

- `apps/server/src/projects/project-release-safety-gate.ts`：在现有只读 `assessProjectReleaseSafety` 扫描内识别任一页面（含隐藏、非首屏）的图元绑定与非空 `rules[]`；新增 `INDUSTRIAL_BINDING_POLICY_UNVERIFIED` 和 `INDUSTRIAL_RULES_UNREVIEWED` 固定内部阻塞，保留无条件 `INDUSTRIAL_READ_POLICY_UNAVAILABLE` 与 Gate 的固定拒绝。
- `apps/server/src/projects/project-release-safety-gate.spec.ts`：更新有绑定工程的预期阻塞顺序，并新增 3 项负向用例，验证隐藏图元未知规则、未审核的非首屏规则、无规则无绑定的静态页面仍未获工业策略审批。防止将规则文本或静态标签作为可信只读证明。
- 无外部规则执行器、Tag 工业地址白名单、设备驱动、PLC 写入、客户端分支、真实数据库操作或新的 HTTP 响应契约。

## 2026-11-22 · D5b8e 正式发布安全评估异常受控拒绝

- `apps/server/src/projects/project-release-safety-gate.ts`：`ProjectReleaseSafetyGate.assertReady` 只为现有纯函数 `assessProjectReleaseSafety` 添加异常兜底；评估抛错统一归类 `SAFETY_ASSESSMENT_UNAVAILABLE`（固定路径 `assessment`），仍抛 `ProjectReleaseGateUnavailableError`，不暴露原始错误。既有 Runtime/Tag/工业策略检测未改变，无成功发布分支。
- `apps/server/src/projects/project-release-safety-gate.spec.ts`：新建 2 项负向测试定义，分别覆盖非规范 Tag 结构、含敏感字段的恶意 getter，检查固定代码、固定中文错误和零数据库读写。
- NestJS 503 HTTP 过滤、发布事务、真实 PostgreSQL、Core/Runtime、Vue/React、工业网关及工程 Schema 均不调整；这是异常路径防御，不是发布安全策略完成证明。

## 2026-11-22 · D5b8f 正式发布跨层安全拒绝回归

- `apps/server/src/projects/prisma-project-release-store.spec.ts`：使用原有事务 Mock 的**真实** `PrismaProjectReleaseStore.publish` 和生产 `ProjectReleaseSafetyGate`，新增无 Tag/绑定/规则纯静态工程的 SHA-256 快照发布拒绝测试，明确核对事务已执行、快照已读取、发布事件与指针均未写入。
- `apps/server/test/projects-api.e2e-spec.ts`：沿正式 NestJS 路由和错误过滤器新增 `SAFETY_ASSESSMENT_UNAVAILABLE` 异常的固定 503、`no-store` 与内部诊断脱敏断言。只在 HTTP 仓储接口注入固定错误，不尝试真实数据库或发布。
- 生产 `ProjectReleaseSafetyGate`、`PrismaProjectReleaseStore`、HTTP 过滤器与 Vue/React 均未修改；仅强化已有失败路径的自动验收覆盖。

## 2026-11-22 · D5b8g HTTP 错误日志结构化脱敏

- `apps/server/src/observability/http-logging.config.ts`：既有 `createHttpLoggingOptions().serializers` 在 `req`/`res` 之外增加 `err` 的常量安全输出 `{ type: "HTTP_ERROR" }`；屏蔽 Pino 默认错误消息、调用堆栈及附加异常字段，仍由既有 HTTP 状态与请求 ID 提供定位关联。
- `apps/server/src/observability/http-logging.config.spec.ts`：新增 3 项 Vitest 负向测试，覆盖敏感异常对象、恶意属性 getter 与真实 Pino JSON 记录，确保错误原文、路径/URL 不泄露。
- `docs/AI_MISTAKES.md`：E-084 记录修复前 Windows HTTP 503 失败日志的本机路径暴露风险、根因及待 Windows 验收范围。
- 不改 NestJS 工程路由/控制器、异常过滤器、Pino 日志等级、Prisma 或正式发布安全门禁；变更只作用于 HTTP 日志序列化。

## 2026-11-22 · D5b9b 已发布 Runtime 取消与本地等待结算

- `packages/runtime/src/published-runtime-refresher.ts`：每次在 `refresh()` 启动受控 GET 时建立本地取消完成 Promise，原始网络请求、超时与生命周期取消三路竞速；`setVisible(false)` 与 `stop()` 在废弃旧代次时释放上层等待。底层网络不响应 AbortSignal 也不应导致上层 Promise 永久悬挂；不增加任何真实资源读取或写操作。
- `packages/runtime/test/published-runtime-refresher.test.ts`：新增 1 项定向测试模拟永久未结算的只读请求，验证页面隐藏/重新显示后停止两次等待均结算、网络信号已取消、旧画面与定时任务均为空。
- React/Vue 继续复用此刷新器。服务端发布、安全 Gate、Tag 源、数据库、ACL 和正式 Runtime 质量均不变。

## 2026-11-22 · D5b9c 双框架已发布多页面只读预览

- `packages/runtime/src/published-runtime-view.ts`：`publishedSnapshotSvg(snapshot, pageId?)` 将可选页面 ID 传递给既有 `svgDataUrl`；依旧先执行全工程 Schema / 静态 Runtime 兼容性校验，并传入空 Tag 值。未提供页面 ID 时保留首页兼容行为。
- `packages/runtime/test/published-runtime-view.test.ts`：新增 1 项多页面快照测试：按 ID 生成不同 SVG，不泄漏首页图元内容或模拟质量，未知页面 ID 拒绝。
- `apps/web-react/src/runtime/PublishedRuntimePage.tsx`、`apps/web-vue/src/runtime/PublishedRuntimePage.vue`：只在 `verified` 多页面快照下提供同构“组态页面”下拉选择。所选页面不在当前快照时自动采用当前首页；开始新工程和停止时清理选择。切换不调用服务端 API。
- `packages/runtime/src/runtime.css`：React/Vue 共享发布控制区域的 `select` 复用现有输入框边框、间距、文字及焦点样式，不新增框架专属样式。
- 正式发布服务器、工业采集、Tag 质量模型与 Schema 均无改动，尚未进行真实多页面已发布浏览器 Lab 专项。

## 2026-11-22 · D5b9d FR-011 Core 报警生命周期基础

- `packages/core/src/alarm-state.ts`：新增纯函数 `transitionAlarmState`，四态 `ALARM_STATES`、三事件 `ALARM_EVENTS` 与共享中文显示标签；无状态实例用 `null` 表示，未知状态/事件拒绝，确认和恢复相互独立，恢复后重新触发清除上次确认结果。
- `packages/core/test/alarm-state.test.ts`：新增 8 项定向单元测试定义，包含初次触发、活动期确认、恢复后确认、已确认恢复、重触发、无实例拒绝、未知状态与事件拒绝、标签契约。
- `packages/core/src/index.ts`：新增公共导出，不更改共享工程 Schema、编辑器或原 TagStore API。报警阈值、规则模型、服务端报警实例/权限/审计、React/Vue 警报界面均未实现。

## 2026-11-22 · D5b9e 共享报警事件序列回放

- `packages/core/src/alarm-replay.ts`：纯函数 `replayAlarmEvents` 顺序调用已有 `transitionAlarmState`，返回最终状态及带输入序号、事件名、前后状态、是否真正改变的只读轨迹类型；重复事件可观察、非法序列整体抛错。无持久化与现场数据输入。
- `packages/core/test/alarm-replay.test.ts`：新增 **5 项**定向 Vitest 测试定义，覆盖空序列、全生命周期回放、重复事件、非法初始/非法类型、只读输入与确定性。
- `packages/core/src/index.ts`：导出回放纯函数及 `AlarmReplayResult`、`AlarmReplayStep` 类型供未来 Vue/React 与服务端共享，不改原四态状态机、TagStore、工程 Schema、Prisma、Runtime 或已发布画面。

## 2026-11-22 · D5b9f 数值报警输入质量筛选

- `packages/core/src/alarm-tag-quality.ts`：新增 `classifyNumericAlarmSample`，复用 Tag 值校验，仅将 GOOD 且有限数值的数据标记为未来数值规则的输入候选；其余合法样本给出不包含原工艺数值的拒绝原因。
- `packages/core/test/alarm-tag-quality.test.ts`：5 项单测定义覆盖正常与零值、三种非 GOOD 质量、非数值、非法元数据和只读输入。
- `packages/core/src/index.ts`：公共导出函数与 `NumericAlarmSample` 类型。无服务端报警 API、Vue/React UI、设备网关、TagStore 行为或发布安全门禁变更。

## 2026-11-22 · D5b9g 数值报警时间窗口筛选

- `packages/core/src/alarm-tag-freshness.ts`：显式当前时间与最大年龄，先复用数值质量分类，再拒绝未来/超龄 `serverTimestamp`；不产生报警事件。
- `packages/core/test/alarm-tag-freshness.test.ts`：6 项测试定义覆盖窗口边界、超龄、未来时间、质量与非数值、非法参数、来源时间不代替平台时间和只读输入。
- `packages/core/src/index.ts`：共享导出，供未来 Vue/React 与服务端共用。未改变 TagStore、Runtime、NestJS、Prisma 或工业网关。

## 2026-11-22 · D5b9h FR-011 同会话报警序列候选

- `packages/core/src/alarm-tag-sequence.ts`：复用数值和时间窗口筛选，检查外部提供的上一条已接受 Tag、同 ID 与严格递增序列；无基线时拒绝。
- `packages/core/test/alarm-tag-sequence.test.ts`：新增 6 项单测定义，覆盖正向、无基线、重复倒退、跨 Tag、坏质量超龄与非法元数据和只读输入。
- `packages/core/src/index.ts`：公共导出纯函数和类型；不改变原 TagStore、Vue/React、Runtime、NestJS、Prisma 或正式发布门禁。

## 2026-11-22 · D5b9i 报警候选订阅会话代次隔离

- `packages/core/src/alarm-session-generation.ts`：检查活跃会话、当前读数与基线显式代次是否一致，才调用既有同 Tag/严格序列及质量、时效筛选；不创建订阅和报警。
- `packages/core/test/alarm-session-generation.test.ts`：6 项定向测试定义覆盖同代次、旧读数、旧基线、旧会话伪装、基础拒绝逻辑及非法代次和只读输入。
- `packages/core/src/index.ts`：共享导出函数和会话代次类型。不更改 Vue/React、Runtime、NestJS、Prisma、Gateway 或发布状态。

## 2026-11-22 · D5b9j FR-011 报警初始快照基线

- `packages/core/src/alarm-snapshot-baseline.ts`：从显式上游核验、同活跃会话代次的 `TagChange.snapshot` 全批校验并选择目标 GOOD 数值 Tag，建立冻结的序列基线；拒绝非 snapshot、旧会话、缺失、重复和无效输入，不创建报警事件。
- `packages/core/test/alarm-snapshot-baseline.test.ts`：新增 7 项定向测试定义，覆盖初始基线防御性复制、未核验来源与 delta、旧会话、整批校验、坏质量与时间、非法参数及后续同代次增量联动。
- `packages/core/src/index.ts`：导出 `establishAlarmSnapshotBaseline` 及三种公共类型；原 TagStore/Runtime、React/Vue、NestJS/Prisma 与发布门禁保持不变。

## 2026-11-22 · D5b9k FR-011 报警增量基线纯函数

- `packages/core/src/alarm-tag-delta.ts`：只读同会话 delta 筛选。显式上游核验/代次，整批 Tag 校验与重复拒绝，复用质量/时效/严格序列契约；有效目标增量返回冻结新基线，其他拒绝不返回旧读数或可使用基线。
- `packages/core/test/alarm-tag-delta.test.ts`：新增 **9 项定向测试定义**，覆盖快照→多次增量、防御性复制、来源与种类拒绝、会话失配、序列回退、坏质量/超龄、其他 Tag 空更新、整批非法与异常参数。
- `packages/core/src/index.ts`：增加 `advanceAlarmTagDeltaBaseline` 及结果类型公共导出。TagStore / Runtime、Vue/React、NestJS / Prisma、工业网关和发布 Gate 未改。

## 2026-11-23 · D5b9l FR-011 报警候选会话归约

- `packages/core/src/alarm-baseline-session.ts`：新增 `beginAlarmBaselineSession`、`restartAlarmBaselineSession`、`transitionAlarmBaselineSession`。冻结本地状态、重启代次递增，组合已存在快照与 delta 校验并处理断连、定时检查、无目标更新、拒绝后基线清理及旧回调隔离。
- `packages/core/test/alarm-baseline-session.test.ts`：新增 **11 项单测定义**，覆盖初始等待、连续增量、非目标 delta、跨会话迟到、重启、来源拒绝、重复序列、批次异常、断连和超时失效。
- `packages/core/src/index.ts`：共享导出三函数及状态、动作、拒绝与转换类型。Runtime、NestJS、工业网关、双框架组件和正式发布门禁均未修改。

## 2026-11-23 · D5b9m FR-011 本地报警基线会话托管

- `packages/core/src/alarm-session-controller.ts`：新增 `AlarmBaselineSessionController` 和引用身份令牌 `AlarmBaselineSessionToken`。通过现有纯归约函数同步保存不可变状态，断连/拒绝后撤销令牌，显式 restart 严格递增代次；旧回调只返回无状态/工艺数值的忽略结果。
- `packages/core/test/alarm-session-controller.test.ts`：新增 **9 项定向测试定义**，覆盖正常 snapshot/delta、引用同一性、代次重启、断连、质量拒绝、非法批次、时间失效和代次溢出。
- `packages/core/src/index.ts`：公共导出托管器、令牌及转换结果类型。仅 Core 改动，未修改 TagStore、Runtime、NestJS、Prisma、双框架 UI、网关或正式发布安全门禁。

## 2026-11-23 · D5b9n FR-011 只读报警订阅和周期检查适配

- `packages/core/src/alarm-subscription-adapter.ts`：新增 `AlarmSubscriptionAdapter` 及外部 `AlarmReadonlySubscriptionSource`、`AlarmSubscriptionScheduler`、`AlarmSubscriptionAdapterOptions` 类型。将只读订阅数据、断连和受控时钟周期检查交给已有 `AlarmBaselineSessionController`，在本会话基线失效后立即释放订阅与调度资源。
- `packages/core/test/alarm-subscription-adapter.test.ts`：新增 **13 项测试定义**，覆盖正常快照/增量、时效过期、断连、重启旧回调、未核验数据、非法批次、同步订阅/同步调度、订阅/调度抛错、幂等停止、无效时间参数、配置外部变更及时钟失败清理。
- `packages/core/src/index.ts`：增加适配器和接口公共导出；未修改 TagStore、Runtime、Vue/React、NestJS、Prisma、设备网关或发布安全门禁。

## 2026-11-23 · D5b9o FR-011 报警订阅重入清理保护

- `packages/core/src/alarm-subscription-adapter.ts`：在调用外部 `cancelCheck/unsubscribe` 前撤销旧会话基线与令牌；订阅/调度安装回调结束时必须核对所捕获令牌仍有效，旧代次异常不能停止新会话。
- `packages/core/test/alarm-subscription-adapter.test.ts`：在原 13 项基础上增加 4 项，覆盖取消周期中重入新会话、旧订阅安装异常不污染新会话、双取消函数抛错仍尝试完整清理、调度同步重入后旧取消函数不能覆盖新资源。
- 本批不改公共导出、Schema、TagStore、Runtime、Vue/React、NestJS、Prisma、工业网关及发布门禁。

## 2026-11-23 · D5b9p FR-011 报警订阅异常保留

- `packages/core/src/alarm-subscription-adapter.ts`：`stop()` 独立尝试周期取消和订阅取消，单异常原样传播、多异常用 `AggregateError` 保留；`start/forward` 发生原始故障并伴随清理失败时同时保留诊断原因，不改变公开接口或订阅安全门禁。
- `packages/core/test/alarm-subscription-adapter.test.ts`：原 17 项更新双清理错误断言并新增 3 项定向测试，覆盖单项取消失败、调度安装加订阅取消双故障、时钟故障加两项取消异常及迟到回调阻断。
- 本批无 TagStore/Runtime、Vue/React、NestJS、Prisma、网关或生产发布 Gate 变动。

## 2026-11-23 · D5b9q FR-011 报警候选读取时效校验

- `packages/core/src/alarm-subscription-adapter.ts`：在 `AlarmSubscriptionAdapter.snapshot()` 对已有基线以注入时钟进行同步新鲜度校验，过期时复用原有停止与回调隔离流程；未运行或等待初始快照时不访问时钟。接口签名不变，但读取可能使会话失效或传播异常。
- `packages/core/test/alarm-subscription-adapter.test.ts`：在原 20 项基础上新增 4 项定向测试定义，覆盖漏执行周期回调、正常读取保持状态、读取时钟故障 fail-closed、无初始基线不访问时钟。
- 共享 Core 以外的 Runtime、React/Vue、NestJS/Prisma、网关与工业发布门禁未修改。

## 2026-11-23 · D5b9r FR-011 旧基线超龄拒绝增量续接

- `packages/core/src/alarm-baseline-session.ts`：`transitionAlarmBaselineSession` 同会话 delta 路径在递增序列比较前，复用 `classifyTimelyNumericAlarmSample` 检查**已有基线**的新鲜度；若旧基线超龄或未来时间，返回 `BASELINE_INVALIDATED` 与空基线，不允许用新 delta 自动恢复。
- `packages/core/test/alarm-baseline-session.test.ts`：从 11 项增至 **16 项测试定义**，覆盖旧基线超龄、无目标 Tag 增量、时钟回拨、未核验来源拒绝优先级、最大年龄边界，以及重新建立 snapshot 后合法推进。
- `packages/core/test/alarm-subscription-adapter.test.ts`：从 24 项增至 **25 项测试定义**，确保不读取快照且调度未执行时，外部接收新鲜 delta 仍撤销旧基线与订阅资源。
- Core 以外的 Runtime、双框架 UI、NestJS、Prisma、工业网关及正式发布 Gate 均未修改。

## 2026-11-23 · D5b9s FR-011 底层报警增量旧基线时效校验

- `packages/core/src/alarm-tag-delta.ts`：`advanceAlarmTagDeltaBaseline` 在来源、delta 类型、代次与目标 Tag 核验之后，调用 `classifyTimelyNumericAlarmSample` 复查先前基线的 GOOD、有限数值和时效；旧基线不合法立即拒绝，不允许任何新鲜 delta 绕过已有归约器保护。
- `packages/core/test/alarm-tag-delta.test.ts`：从 9 项增加 **6 项测试定义，共 15 项**。覆盖超龄旧基线但新鲜输入、空/非目标 delta、未来基线、质量或数值异常、最大年龄端点、来源拒绝优先级；修正原有效基线夹具为窗口内时间。
- 不修改 `AlarmBaselineSessionController`、`AlarmSubscriptionAdapter`、TagStore、Runtime、Vue/React、NestJS/Prisma、工业网关及正式发布门禁。

## 2026-11-23 · D5b9t FR-011 同代次重复快照拒绝

- `packages/core/src/alarm-baseline-session.ts`：`transitionAlarmBaselineSession` 首次 snapshot 建立基线后，第二次同代次 snapshot 返回 `BASELINE_INVALIDATED/SNAPSHOT_ALREADY_ESTABLISHED` 和空基线，阻止在当前会话重置严格递增序列。
- `packages/core/test/alarm-baseline-session.test.ts`：新增 2 项，文件共 18 项，覆盖完全重复以及较低/较高序列的第二次 snapshot。
- `packages/core/test/alarm-session-controller.test.ts`：新增 1 项，文件共 10 项，覆盖重复快照失效、旧令牌拒绝、显式重启后重新建立低序列基线。
- `packages/core/test/alarm-subscription-adapter.test.ts`：新增 2 项，文件共 27 项，覆盖活动订阅第二次 snapshot 清理、同步安装时重复快照补偿取消资源。
- 不改公共函数签名、`AlarmSnapshotBaseline`、TagStore、Runtime、NestJS、Prisma、React/Vue、网关或发布安全 Gate。

## 2026-11-23 · D5b9u FR-011 失效会话终止态（候选）

- `packages/core/src/alarm-baseline-session.ts`：`AlarmBaselineSessionState.invalidated?: true` 仅标记已终止状态；当前代次失效后固定返回 `SESSION_INVALIDATED`，禁止纯归约器通过同代次 snapshot 恢复，保留跨代次忽略与显式更高代次重启。
- `packages/core/test/alarm-baseline-session.test.ts`：调整既有失效状态断言和重启路径，新增三项终止态回归，文件由 18 项升至 21 项，覆盖首次坏质量失效、所有同代次事件重入、旧代次忽略与新代次低序列快照。
- `packages/core/test/alarm-session-controller.test.ts`：同步一处严格对象状态断言，既有 10 项不减少。
- `packages/core/src/alarm-session-controller.ts` 和 `packages/core/src/alarm-subscription-adapter.ts` 无生产逻辑改动；不涉及 TagStore、Runtime、NestJS/Prisma、React/Vue、网关、发布安全门禁。

## 2026-11-23 · D5b9v FR-011 低层序列旧基线质量与时效闭包（候选）

- `packages/core/src/alarm-tag-sequence.ts`：`classifyOrderedNumericAlarmSample` 在当前读数合法、旧 Tag 匹配后直接复查旧基线的 GOOD、有限数值和时间窗口，拒绝超龄、未来、坏质量或非数值旧基线，不再仅依赖上层入口的旧基线校验。
- `packages/core/test/alarm-tag-sequence.test.ts`：把原有效夹具时间改至既有年龄上限内；新增三项回归，文件由 6 增至 9 项。
- `packages/core/test/alarm-session-generation.test.ts`：校正同样超龄的旧夹具，新增一项同代次包装无法绕过旧基线失效的回归，由 6 增至 7 项。
- `packages/core/src/alarm-session-generation.ts` 与上层 `alarm-tag-delta.ts`、`alarm-baseline-session.ts` 不改生产逻辑，现有低层与上层拒绝前置检查并存；不涉及 Vue/React、NestJS/Prisma、网关和设备写入。

## 2026-11-23 · D5b9w FR-011 服务端时间顺序保护（候选）

- `packages/core/src/alarm-tag-sequence.ts`：在已有质量/时效/Tag/序列校验之后增加 `SERVER_TIMESTAMP_REGRESSED` 固定拒绝结果；仅当新 `serverTimestamp` 早于旧基线时拒绝，允许等时刻，保持服务端时间而非 `sourceTimestamp` 为判断依据。
- `packages/core/test/alarm-tag-sequence.test.ts`：新增 1 项，涵盖倒退拒绝、相等接受和来源时间不影响顺序。
- `packages/core/test/alarm-session-generation.test.ts`：新增 1 项，验证同代次顺序保护及跨代次拒绝优先级。
- `packages/core/test/alarm-tag-delta.test.ts`：新增 1 项，确保直接增量 API 不暴露倒退时间候选。
- `packages/core/test/alarm-baseline-session.test.ts`：新增 1 项，验证时间倒退触发终止态、原代次不能复活。
- `packages/core/test/alarm-subscription-adapter.test.ts`：新增 1 项，验证订阅停止、资源取消及旧回调不再生效。
- `alarm-session-controller.ts`、`alarm-tag-delta.ts`、`alarm-baseline-session.ts` 和 `alarm-subscription-adapter.ts` 生产代码无变化，仅经现有返回状态传播新的拒绝原因；不修改实际运行时、网关和设备写入。

## 2026-11-23 · D5b9x FR-011 等待快照阶段非法时效参数拒绝（候选）

- `packages/core/src/alarm-baseline-session.ts`：本代次显式 `CHECK_FRESHNESS` 即使没有首份 snapshot，也先验证 `nowMs` 为非负安全整数、`maxAgeMs` 为正安全整数；否则通过既有 `BASELINE_INVALIDATED/INVALID_INPUT` 终止当前会话。有效参数继续返回 `WAITING_SNAPSHOT`。
- `packages/core/test/alarm-baseline-session.test.ts`：原 22 项新增 1 项，覆盖 `NaN`、负值、非整数、零及 Infinity、状态冻结、旧代次忽略和断连不依赖时钟。
- `packages/core/test/alarm-session-controller.test.ts`：原 10 项新增 1 项，覆盖非法等待检查撤销令牌、旧回调拒绝及显式递增代次恢复。
- `packages/core/test/alarm-subscription-adapter.test.ts`：原 28 项新增 1 项，覆盖周期回调与同步调度立即回调时无效时钟引起的资源清理。
- `alarm-session-controller.ts` 与 `alarm-subscription-adapter.ts` 生产逻辑不变；`snapshot()` 在等待快照时不主动读取时钟的既有行为保持不变。无新的公共枚举、NestJS、Prisma、Vue/React、网关或发布 Gate 变化。

## 2026-11-23 · D5b9y FR-011 显式时效检查的基线归属校验（候选）

- `packages/core/src/alarm-baseline-session.ts`：本代次 `CHECK_FRESHNESS` 已有基线时，在 GOOD/时效检查前要求 `baseline.generation === state.generation`、`baseline.value.tagId === state.expectedTagId`；不一致沿用 `SESSION_MISMATCH`、`TAG_MISMATCH` 和冻结终止态。
- `packages/core/test/alarm-baseline-session.test.ts`：新增两项回归定义（23→25），涵盖错误代次与错误目标 Tag、其他代次忽略、旧状态冻结、同代次不可恢复及显式增代次恢复。
- `packages/core/src/alarm-session-controller.ts`、`packages/core/src/alarm-subscription-adapter.ts` 不改生产逻辑；直接增量入口原有归属校验保持。不涉及 TagStore、Runtime、NestJS/Prisma、Vue/React、工业网关或设备写入。

## 2026-11-23 · D5b9z FR-011 矛盾失效状态清理（候选）

- `packages/core/src/alarm-baseline-session.ts`：在事件代次参数基本校验之后、旧代次忽略之前，优先识别 `invalidated === true && baseline !== null` 的矛盾状态，复用 `invalidate(..., "SESSION_INVALIDATED")` 返回冻结且空基线的终止态，不返回残留数值。正常 `invalidated: true, baseline: null` 的原状态对象仍保留。
- `packages/core/test/alarm-baseline-session.test.ts`：新增两项测试定义，文件 25→27，覆盖同代次及旧代次遇到矛盾失效状态、返回旧基线清空、原对象不变、后续失效持续与其他代次忽略恢复。
- `AlarmBaselineSessionController` / `AlarmSubscriptionAdapter` 正常生成的失效状态不矛盾，无需生产修改。TagStore、Runtime、NestJS/Prisma、双框架 UI、工业网关和发布门禁均不改变。

## 2026-11-23 · D5c0a FR-011 报警候选时区明确性校验（候选）

- `packages/core/src/alarm-tag-freshness.ts`：在通用 Tag 验证及 GOOD 数值筛选后，要求报警候选 `serverTimestamp` 为包含 `Z` 或 `±HH:mm` 偏移的 ISO 日期时间字符串，避免本地时区解析歧义；无偏移时抛中文 TypeError，不修改通用 `tag-store.ts`。
- `packages/core/test/alarm-tag-freshness.test.ts`：新增 1 项（6→7），覆盖显式偏移正常转换、无时区或日期格式拒绝、坏质量拒绝优先级及来源时间保持不受此规则限制。
- `packages/core/test/alarm-snapshot-baseline.test.ts`：新增 1 项（7→8），覆盖直接初始快照不能用无时区时间建立基线。
- `packages/core/test/alarm-tag-delta.test.ts`：新增 1 项（16→17），覆盖新旧基线无时区时间均被直接增量 API 拒绝。
- `packages/core/test/alarm-baseline-session.test.ts`：新增 1 项（27→28），覆盖非法快照与增量转化为 `BASELINE_INVALIDATED/INVALID_INPUT`，原代次不能恢复。
- `packages/core/test/alarm-subscription-adapter.test.ts`：新增 1 项（29→30），覆盖非法首次快照后的关闭订阅、回收定时器及旧回调拒绝。
- Controller、Adapter、TagStore 的生产代码无改动，功能仍为候选安全过滤而非可信时钟来源认证。

## 2026-11-23 · D5c0b FR-011 报警候选公历日期有效性检查（候选）

- `packages/core/src/alarm-tag-freshness.ts`：保留有时区的服务器时间格式约束；在 `Date.parse` 前复核年月日是否存在及格里高利闰年规则，避免 2 月 30 日等日期被宿主自动滚动接受；无效日期抛中文 TypeError，不修改 TagStore。
- `packages/core/test/alarm-tag-freshness.test.ts`：7→8，覆盖无效二月/四月日期、闰年真实二月二十九日和带 `+09:00` 的有效偏移。
- `packages/core/test/alarm-snapshot-baseline.test.ts`：8→9，覆盖无效日期不能建立首次快照基线。
- `packages/core/test/alarm-tag-delta.test.ts`：17→18，覆盖增量中更大序列号不得携带不存在的日历日期。
- `packages/core/test/alarm-baseline-session.test.ts`：28→29，覆盖无效首次快照或增量终止本代次并禁止同代次恢复。
- `packages/core/test/alarm-subscription-adapter.test.ts`：30→31，覆盖非法初始日期造成关闭订阅及定时器释放。Controller/Adapter 生产逻辑保持不变。

## 2026-11-23 · D5c0c FR-011 报警候选禁止二十四时隐式跨日（候选）

- `packages/core/src/alarm-tag-freshness.ts`：在现有有时区时间格式正则中捕获小时并拒绝 `24`，让报警候选按 RFC 3339 §5.6 接受 `00–23` 小时；失败抛中文 TypeError，不引入其他依赖或新的拒绝枚举。已合法的次日 `00:00` 与日末 `23:59:59` 保持可用。
- `packages/core/test/alarm-tag-freshness.test.ts`：8→9，测试 UTC 和明确偏移的 `24:00` 拒绝，以及规范的日末与次日零点正常接受。
- `packages/core/test/alarm-snapshot-baseline.test.ts`：9→10，测试直接首次快照不能以二十四时建立新基线。
- `packages/core/test/alarm-tag-delta.test.ts`：18→19，测试严格递增序列也不能续接隐式跨日时间。
- `packages/core/test/alarm-baseline-session.test.ts`：29→30，验证错误首份快照、增量的统一失效及同代次不可复活。
- `packages/core/test/alarm-subscription-adapter.test.ts`：31→32，验证不规范时间使订阅停止并撤销旧回调。
- 通用 `tag-store.ts`、会话 Controller/Adapter 生产代码、服务端/API/数据库、React/Vue 和工业网关均保持不变。

## 2026-11-23 · D5c0d FR-011 报警候选毫秒精度边界（候选）

- `packages/core/src/alarm-tag-freshness.ts`：现有 ISO 显式时区正则捕获可选小数秒，小数位大于 3 时，在 `Date.parse` 前抛中文 TypeError；已有时区、公历日期、小时和时效保护不变。
- `packages/core/test/alarm-tag-freshness.test.ts`：9→10，拒绝四位/六位小数秒、保留无小数秒及一至三位和明确偏移。
- `packages/core/test/alarm-snapshot-baseline.test.ts`：10→11，首次快照不得静默截断高精度时间以建立基线。
- `packages/core/test/alarm-tag-sequence.test.ts`：10→11，直接复现亚毫秒倒退在 `Date.parse` 下同毫秒的序列歧义，并拒绝。
- `packages/core/test/alarm-tag-delta.test.ts`：19→20，直接增量入口对新读数和旧基线高精度时间均拒绝。
- `packages/core/test/alarm-baseline-session.test.ts`：30→31，错误快照/增量触发原有 `INVALID_INPUT` 终止，不可同代次恢复。
- `packages/core/test/alarm-subscription-adapter.test.ts`：32→33，受控订阅拒绝并释放定时器/回调。
- 会话代次 8、托管器 11 保持不变，TagStore、Gateway、NestJS、Prisma、Vue/React 未修改。

## 2026-11-23 · D5c0k FR-011 S0 报警 Lab 自动质量入口

- 根 `package.json`：新增 `lab:alarm`（只读打印进程内模拟诊断）、`test:alarm:lab`（原有 Node 5 项单测）；把 `test:alarm:lab` 放入 `ready`，位置为 `test:unit` 与 `test:sse:clients` 之间。
- `scripts/lab-alarm-inprocess.mjs` 与 `scripts/lab-alarm-inprocess.cases.mjs`：复用已合并 D5c0j 文件，**本批不修改脚本内容或 Core 算法**。
- `docs/HARNESS.md`：新增两条根命令、自动门禁位置、独立验证和安全边界。
- `docs/VALIDATION.md` / `docs/PROJECT_CONTEXT.md`：记录本批进度和待复验范围。

无新增依赖、端口、网络协议、数据源认证、正式报警事件、Vue/React 适配层或 Prisma 数据库写入；D1～D5 尚待正式批准。该自动化只覆盖 S0 进程内实验，不代表完整工业报警可信链路。

## 2026-11-23 · D5c0l 双框架工业工作台 UI 基线（候选）

- `packages/runtime/src/runtime.css`：Vue/React 共用应用导航、只读运行诊断、模拟 SVG + Tag 面板、发布工程输入及静态预览的专业深色布局；只使用现有 `--scada-*` Token。
- `packages/tailwind/src/studio.css`：Vue/React 共享的 Studio 顶栏、画布工具栏、固定左/右侧栏、图层选中态与状态栏视觉；不更改 SVG viewBox、工程比例、命令或数据。
- `apps/web-react/src/App.tsx` / `apps/web-vue/src/App.vue`：一致的导航与“跳转到主要内容”键盘入口；明确本地研发预览不是现场控制。
- 两端 `src/runtime/RuntimePage` / `PublishedRuntimePage`：布局区类名、实际可聚焦主内容、工程输入表单名称和可读 Tag 空状态保持一致。
- 两端 `src/studio/StudioPage`：只调整工作台语义与焦点目标，既有组态/Tag/草稿/历史行为不变。
- `docs/UI_DESIGN_SYSTEM.md`：基于 `ui-ux-pro-max`、`web-design-guidelines`、`tdesign-skills` 的视觉基线与 Windows 浏览器验收矩阵。

本批没有新增 TDesign API、依赖、接口、数据库迁移、模拟设备写入或正式报警权限。Windows `vp check`、`ready` 和真实双框架视觉回归待执行。

## D5c0o · 新增共享 @adui/theme 工作区主题

- `packages/theme/package.json`：CSS-only 工作区包 `@adui/theme`，提供 `./styles.css`、`./tokens.css`、`./tdesign.css`；无 React/Vue、NestJS 或工业 Core 依赖。
- `packages/theme/src/tokens.css`：V7 工业颜色、字体字号/行高、间距、圆角、控件高度及历史 `--scada-*` 兼容别名的唯一来源。
- `packages/theme/src/tdesign.css`：TDesign 官方 CSS Variables 深色模式映射；包括主色、成功/警告/错误、文字、禁用态、面板背景及官方字体/尺寸 Token。
- `packages/theme/src/index.css`：在样式入口按顺序加载业务 Token 和 TDesign 映射。
- `packages/runtime/src/theme.css`、`packages/runtime/package.json`：旧样式导入路径保留为兼容层，增加 `workspace:*` 主题包依赖，由两套 Web 共享 Runtime 样式加载。
- `apps/web-react/index.html`、`apps/web-vue/index.html`：根 `theme-mode="dark"`，不新建 JS 主题状态机。
- `packages/tailwind/src/styles.css`：基础字体、间距及圆角值引用共享 Token，不启用 Preflight。
- `packages/runtime/test/theme-tokens.test.ts`：统一主题、TDesign 映射、旧变量及 Studio 固定侧栏的源码契约检查。

依赖锁文件必须在联网 Windows 真实运行 `pnpm install --lockfile-only` 后提交；在该前置完成之前，不允许把本批描述为通过完整构建。参见 [ADR-0029](adr/0029-brand-theme-v7.md)。

## 2026-11-24 · D5c1 画板默认尺寸共享 Core 导出与前端挂载地图

- `packages/core/src/demo-document.ts`：保留旧的 `waterTreatmentDemoDocument` 880×460，新增 `STUDIO_DEFAULT_PAGE_SIZE` 1920×1080 和从原水处理示例等比缩放/居中的 `waterTreatmentStudioDocument`。两个常量经 `packages/core/src/index.ts` 统一对外导出。
- `apps/web-react/src/studio/StudioPage.tsx`、`apps/web-vue/src/studio/StudioPage.vue`：新建 Studio 用相同 Core 默认文档构造 `DocumentEditor`；页面实际画板尺寸仍由 `page.size` 渲染，不改变从 JSON / IndexedDB 恢复的工程。
- `packages/core/test/studio-default-document.test.ts`：新画板尺寸、Tag 绑定几何保真、继承/复制/撤销、旧项目 880×460 的测试覆盖。
- `scripts/test-studio-browser.mjs --ui`：新 Studio 三页面 UI 场景中的两个框架、两个视口校验真实 SVG 页面边界尺寸；不代替最终浏览器截图与手动操作体验验收。
- 此项延续 `docs/REQUIREMENTS.md` 的“新建页面继承当前页面尺寸”既定规则，并将 Figma Frame/Zoom 概念仅作为交互参照；禁止导入时自动调整画板或打破旧工程 JSON。

## 2026-11-24 · Figma 式工作区 UI3 入口与共享渲染地图

- `apps/web-react/src/App.tsx`、`apps/web-vue/src/App.vue`：默认真实工作台首页（不编造最近文件），真实入口切至运行/发布/Studio；应用导航在编辑与非编辑两种布局下切换密度。
- `packages/runtime/src/runtime.css`：工作台主页、184px 白色功能导航和 Studio 52px 紧凑图标导航，仍与官方 TDesign Light 共用 Token。
- `apps/web-{react,vue}/src/studio/StudioPage`：左侧页面/图层、中央 1920×1080 画板与底部插入工具、右侧互斥属性/Tag 目录。布局通过共享 `packages/tailwind/src/studio.css` 维护。
- `packages/core/src/studio-viewport-rect.ts`：新增可选只读 `fitMargin` 和固定 `STUDIO_CANVAS_FIT_MARGIN=48`，仍维持浏览器 SVG 视口比例及 Schema 原尺寸。
- `packages/core/src/svg.ts`、`packages/runtime/src/runtime.ts`：新增 optional light SVG appearance，由 Studio 专用，原 Runtime/发布默认为 dark。
- `scripts/test-studio-browser.mjs`：UI 16 视图、Studio 页面/图元工具与画板结构；`scripts/test-runtime-sse-browser.mjs`：从首页真实跳转运行监控再验证有效流/真实网络断线/连接回收。
- `packages/core/test/{studio-viewport-rect.test.ts,svg.test.ts}`、`packages/runtime/test/runtime.test.ts`：对应兼容与外观分离测试源码。完整 Windows `ready`/浏览器仍待统一最终验收。

### D5c1 · 当前工作空间布局（覆盖前述历史布局）

- `apps/web-{react,vue}/src/App` 与 `packages/runtime/src/runtime.css`：文件列表首页、Studio 横向工作空间切换栏。
- 双端 `StudioPage` 与 `packages/tailwind/src/studio.css`：可调整面板宽度、左页面与图层、右属性与 Tag、中央 SVG、上方视图缩放及底部工具。
- `scripts/test-studio-browser.mjs`：以实际宽度、调整与折叠操作检验布局；不再要求旧固定像素。

- `packages/core/src/studio-viewport-rect.ts`：共享旋转图元定位及有界视区数学，双端使用实际 CSS 像素比例绘制手柄；运行与发布工作区的顶部导航和主画面布局统一在 `packages/runtime/src/runtime.css`。

- 双端 `StudioPage`：原生面板分隔条指针捕获和键盘调整，仅修改视图宽度状态；共享 Studio CSS 提供定位与焦点视觉。

### D5c1 · 文件工作台与独立总览

- `packages/draft-storage/src/index.ts`：真实草稿摘要列表、新建独立本地工程、最新记录读取及文件校验导入。
- `packages/core/src/demo-document.ts`：`createBlankStudioDocument` 与独立 `waterTreatmentShowcaseDocument`，保留旧示例。
- `packages/core/src/svg.ts`：浅色设备图元及指标卡安全渲染。
- `packages/runtime/src/workspace-home.ts`：共享工作台真实入口与静态总览缩略图。
- React/Vue 的 App 和 Studio：同源草稿目录、文件打开、图层/图元库及画板属性；共享 CSS 维护视觉层。

### D5c1 · 双端工作区 Router

- `apps/web-react/src/main.tsx`、`apps/web-vue/src/main.ts`：正式 Hash Router 注册与应用挂载。
- `apps/web-react/src/App.tsx`、`apps/web-vue/src/App.vue`：公共导航壳层及 Outlet / RouterView。
- `apps/web-vue/src/WorkspaceHome.vue`、`apps/web-vue/src/studio/StudioWorkspaceRoute.vue`：独立工作台和工程路由载入组件。
- `packages/runtime/src/workspace-routes.ts`：共享路径、稳定 ID 校验及一次性内存交接；`packages/draft-storage/src/index.ts`：本地工程按 ID 解析。

## D5c2 · FR-012 历史趋势前置

- `packages/core/src/tag-history.ts`：单 Tag 本地历史查询及质量保留投影。
- `packages/core/src/index.ts`：公共函数与查询/结果类型。
- `packages/core/test/tag-history.test.ts`：时间范围、质量、排序、点数及拒绝边界的定向测试。

## D5c3 · FR-012 有界本地历史缓冲区

- `packages/core/src/tag-history.ts`：TagHistoryBuffer 的显式采样批次、总容量、保留边界与共享查询。
- `packages/core/src/index.ts`：新增缓冲区、批次类型及本地容量上限导出。
- `packages/core/test/tag-history-buffer.test.ts`：容量、原子性、质量来源、隔离及清理回归。

## D5c4 · FR-012 历史采样策略

- `packages/core/src/tag-history.ts`：TagHistorySampler 单 Tag 显式采样、成功写入基线、跳过观测时间及共享缓冲校验。
- `packages/core/src/index.ts`：公共采样器与策略、输入、决策类型。
- `packages/core/test/tag-history-sampler.test.ts`：周期、变化阈值、质量、写入失败、时间顺序及隔离回归。

## D5c5 · FR-012 本地归档批次

- `packages/core/src/tag-history.ts`：TagHistoryBuffer 准备、重试、确认及待确认清理保护。
- `packages/core/src/index.ts`：新增 TagHistoryArchiveBatch 类型导出。
- `packages/core/test/tag-history-archive.test.ts`：批次上限、不可变性、身份隔离、确认、迟到记录、清理及采样器背压回归。

## D5c6 · FR-012 持久化端口与幂等协调

- `packages/core/src/tag-history-persistence.ts`：复合键、持久化端口、回执严格匹配、单缓冲单写入协调与同批重试。
- `packages/core/src/index.ts`：新增公共协调器、范围、请求、回执与端口类型。
- `packages/core/test/tag-history-persistence.test.ts`：模拟回执丢失、错配、并发、身份范围与外部改变等定向用例。

## D5c7 · 归档事务与首个 MVP 模拟集成候选

- `apps/server/prisma/schema.prisma`、`apps/server/prisma/migrations/20261124100000_tag_history_archive/migration.sql`：独立历史批次及记录复合键、索引和中文注释。
- `apps/server/src/history/tag-history-record-codec.ts`、`apps/server/src/history/prisma-tag-history-store.ts`：规范记录、幂等事务、内部有界查询；无公开路由。
- `apps/server/src/history/tag-history-record-codec.spec.ts`、`apps/server/test/prisma-tag-history.db-spec.ts`：规范编码与隔离数据库回归候选。
- `packages/runtime/src/local-project-simulation.ts`、`packages/runtime/test/local-project-simulation.test.ts`：共享本地模拟、原始会话趋势、CSV 与测试。
- React/Vue 的 `src/runtime/RuntimePage` 及共享 `packages/runtime/src/runtime.css`：导入、模拟、页面与 Tag 选择、趋势及下载。

## Prisma 8 渐进迁移 · 第一阶段

- `apps/server/prisma.config.ts`：新版 CLI 的无连接契约生成配置，共享原 Schema。
- `apps/server/prisma7.config.ts`：旧版 Client 生成及原迁移配置，继续读取根 .env。
- `scripts/prisma7-cli.mjs`、`scripts/prisma7-cli.cases.mjs`：已安装兼容 CLI 入口解析与拒绝异常包的独立测试。
- `scripts/init-docker-db.mjs`、`scripts/verify-fresh-postgres-migrations.mjs`：保留原迁移安全边界，显式解析 Prisma 7 兼容入口。
- 根及服务端 `package.json`：新增 db:prisma8:emit，纳入 ready；其余数据库命令仍使用 Prisma 7。生成的新版契约目录为 `apps/server/src/generated/prisma8/`。

## Prisma 8 渐进迁移 · 阶段二候选

- `apps/server/src/database/prisma8-readonly-target.ts`：隔离数据库 URL 校验。
- `apps/server/src/database/prisma8-readonly-probe.ts`：强类型 Contract、外部 pg 连接池、原生 SQL / Prisma 8 工程联合查询比对，按所有权释放资源。
- `apps/server/src/database/prisma8-readonly-target.spec.ts`：连接目标正反向单测。
- `apps/server/test/prisma8-readonly.db-spec.ts`：独立 PostgreSQL 只读专项；空库明确区分 EMPTY，不冒充正向样本验收。
- `apps/server/tsconfig.json`：服务端显式启用 resolveJsonModule。未修改前端、旧版数据库服务、Prisma Schema、生成契约、依赖或迁移记录。

### Prisma 8 历史只读候选入口

- `apps/server/src/database/prisma8-readonly-client.ts`：共享只读探针客户端工厂。
- `apps/server/src/database/prisma8-readonly-probe.ts`：独立工程查询和可选历史对照入口。
- `apps/server/src/history/prisma8-tag-history-reader.ts`：有界历史查询及结果解码校验。
- `apps/server/src/history/prisma8-history-readonly.ts`：实际历史样本与参数化原生 SQL 对照。
- `apps/server/src/history/prisma8-tag-history-reader.spec.ts`：历史查询边界单测。
- `apps/server/test/prisma8-readonly.db-spec.ts`：本机隔离数据库只读专项。
- `scripts/prisma8-cli.mjs`、`scripts/prisma8-cli.cases.mjs`：复用服务端已安装的 Prisma 8 CLI，从根目录执行 Skills 同步、列表及离线契约生成，拒绝其他命令。
- 根脚本 `db:prisma8:skills`、`db:prisma8:skills:list`、`test:prisma8:cli`、`test:db:prisma8:readonly`：根目录统一同步、入口保护测试及真实数据库专项。

- `apps/server/test/prisma8-history-compare.db-spec.ts`：独立真实数据库非空三方对照；复用 Prisma 7 历史归档仓储写合成夹具、原生参数化 SQL 与 Prisma 7 / 8 各自查询，逐项对照独立预期；先校验隔离目标，结束仅按三个随机联合工程主键事务清理并核对零残留。
- 根命令 `test:db:prisma8:history:compare`：只运行该真实数据库测试。其写入明确区别于原只读探针，不纳入 ready；默认 test:db 真实数据库套件包含该用例。

### Prisma 8 历史写入事务候选入口

- `apps/server/src/history/prisma8-tag-history-store.ts`：固定作用域、事务前规范编码及不可变快照、Prisma 8 回调事务、参数化批次冲突处理、类型化明细批量写入、完整重放比较与提交后回执。
- `apps/server/src/history/prisma8-tag-history-store.spec.ts`：五项输入、边界及完整内容校验测试。
- `apps/server/test/prisma8-history-write.db-spec.ts`：显式隔离库真实候选写入、双版本互相重放与并发、SQLSTATE 约束故障回滚、三方结果及精确清理。
- 根命令 `test:db:prisma8:history:write`：仅该真实专项。保留原只读专项与历史非空三方对照；不切换 Prisma 7 正式实现。

### Prisma 8 工程版本写入候选

- `apps/server/src/projects/prisma8-project-version-store.ts`：独立创建/追加事务候选、请求校验、隔离库边界、ACL/CAS、快照与审计回读。
- `apps/server/src/projects/prisma8-project-version-store.spec.ts`：五项请求边界测试定义。
- `apps/server/test/prisma8-project-version.db-spec.ts`：真实 PostgreSQL 双版本创建与追加、并发、约束回滚及随机夹具清理专项。
- `pnpm run test:db:prisma8:project:version`：仅运行上述真实数据库测试。正式 Prisma 7 工程仓储不变。

### Prisma 8 工程查询候选

- `apps/server/src/projects/prisma8-project-query-store.ts`：独立列表、详情、版本分页、快照、发布预检查询候选及输入、权限、元数据校验。
- `apps/server/src/projects/prisma8-project-query-store.spec.ts`：六项输入边界和快照完整性测试定义。
- `apps/server/test/prisma8-project-query.db-spec.ts`：双版本真实数据库查询对照、两位数修订分页、租户及权限隔离、元数据篡改、撤权和精确清理。
- `pnpm run test:db:prisma8:project:query`：仅运行查询专项，不替换正式 Prisma 7 仓储。

### Prisma 8 发布候选

- `apps/server/src/projects/prisma8-project-release-store.ts`：当前发布读取、会话与 ACL 行锁、双 CAS、幂等重放、默认拒绝门禁、事件和指针事务。
- `apps/server/src/projects/prisma8-project-release-store.spec.ts`：五项输入边界和默认安全拒绝测试定义。
- `apps/server/test/prisma8-project-release.db-spec.ts`：真实 PostgreSQL 专项，隔离测试门禁、双版本读取及发布、并发 CAS、回滚、授权与会话失效、精确清理。
- `pnpm run test:db:prisma8:project:release`：仅运行新增真实专项；正式 Prisma 7 仓储、回滚写入口及生产安全门禁不变。

### Prisma 8 身份会话候选

- `apps/server/src/auth/prisma8-auth-session.service.ts`：预绑定身份查询、会话签发、Bearer/Cookie 认证、CSRF、撤销及隔离事务边界。
- `apps/server/src/auth/prisma8-auth-session.service.spec.ts`：四项非法输入与零数据库调用单测定义。
- `apps/server/test/prisma8-auth-session.db-spec.ts`：双版本真实 PostgreSQL 会话互认、外部身份映射、摘要与有效期、CSRF、跨租户拒绝、并发撤销、过期、未来签发、停用及精确清理。
- `pnpm run test:db:prisma8:auth:session`：独立真实专项，正式 Prisma 7 认证服务不变。

### Prisma 8 OIDC 登录事务候选

- `apps/server/src/auth/prisma8-oidc-login-transaction.service.ts`：隔离创建、一次性消费、AES-GCM/PKCE 兼容及专用 Issuer 过期清理候选。
- `apps/server/src/auth/prisma8-oidc-login-transaction.service.spec.ts`：五项输入门禁及固定错误脱敏单测定义。
- `apps/server/test/prisma8-oidc-login-transaction.db-spec.ts`：真实 PostgreSQL 双版本创建与消费、跨版本竞争、时效、密文绑定、篡改拒绝和有界清理专项。
- `pnpm run test:db:prisma8:auth:oidc`：独立隔离库专项；不替换正式 OIDC 登录事务服务。

### Prisma 8 工程 ACL Guard 候选

- `apps/server/src/auth/prisma8-scada-project.guard.ts`：独立前置 ACL 候选，隔离事务边界、可信复合范围、完整权限集合与固定审计。
- `apps/server/src/auth/prisma8-scada-project.guard.spec.ts`：七项输入、范围、完整权限集、未知动作、隔离边界和异常脱敏测试定义。
- `apps/server/test/prisma8-project-acl.db-spec.ts`：两个随机租户、四个身份、三个工程的六项权限双版本对照、专用撤权与仓储锁内复核、精确夹具清理。
- `pnpm run test:db:prisma8:project:acl`：独立真实专项，不接管正式授权管理或生产路由。

### Prisma 8 迁移接管只读预检

- `scripts/inspect-prisma8-migration-readiness.mjs`：现有迁移/Contract 静态基线提取、显式隔离连接、只读迁移登记与系统目录核对、目录指纹及待审查结论。
- `scripts/inspect-prisma8-migration-readiness.cases.mjs`：九项离线测试定义，真实仓库文件静态基线及模拟数据库负向/关闭边界。
- `pnpm run test:prisma8:migration:preflight`：离线测试，纳入后续完整 ready；`pnpm run db:prisma8:migration:preflight`：人工运行真实只读专项，不纳入 ready。
- [ADR-0072](adr/0072-prisma8-migration-adoption-review.md)：原生约束保留、签名与迁移基线、后续唯一所有权接管的待评审方案。

### Prisma 8 原生约束保留评审与参考库对照

- `apps/server/src/database/prisma8-readonly-target.ts`：保留原只读验收库入口，增加仅供迁移目录对照的独立参考库白名单入口，不扩展其他业务探针权限。
- `scripts/inspect-prisma8-migration-readiness.mjs`：共享只读快照读取，原预检输出不变；独立参考库对照逐项比较受检目录和查询上下文，不将原始数据库定义写入日志。
- `scripts/compare-prisma8-migration-reference.mjs` / `pnpm run db:prisma8:migration:compare`：人工双库只读对照入口，仅允许两个显式本机隔离库，禁止签名。参考库需另行明确授权建立并独立重放。
- `scripts/inspect-prisma8-migration-readiness.cases.mjs`：原九项加新增六项离线定义，继续通过原 test:prisma8:migration:preflight 入口纳入未来完整 ready。

### 独立参考库历史重放门禁

- `apps/server/prisma7-reference.config.ts`：独立参考库专用 Prisma 7 配置，只读取固定参考库 URL 和子进程显式确认，不回退业务数据库。
- `scripts/replay-prisma8-migration-reference.mjs`：固定验收指纹和 Contract、空库/其他连接只读门禁、Prisma 7.10.1 固定 deploy/status、首次/二次目录与迁移登记比较。
- `scripts/replay-prisma8-migration-reference.cases.mjs`：九项安全门禁及模拟重放控制流测试；`pnpm run test:prisma8:migration:replay` 纳入后续完整 ready。
- `pnpm run db:prisma8:migration:replay --confirm-adui-scada-fresh-prisma8-ref`：人工确认、手工建立的专用空库才允许执行真实历史重放；不创建、重置、删除数据库，不授予签名许可。

### 原生 Prisma 8 Contract 独立候选

- `apps/server/prisma/native-contract.template.prisma`：物理结构优先的原生 PSL 模板；运行时从已匹配的参考库目录补齐 36 个精确命名的 CHECK。候选恢复六字段末次事件外键，反向单值导航兼容性单独评审。
- `apps/server/prisma8-native.config.ts`：独立候选配置，离线命令不传数据库连接，官方只读验证入口临时注入受限测试库连接；源码和生成物仅在根忽略目录 .artifacts/prisma8-native，正式配置与生成物保持不变。
- `scripts/inspect-prisma8-migration-readiness.mjs`：内部复用双库只读目录匹配流程供候选提取，原入口报告形状、指纹及查询序列不变。
- `scripts/prisma8-native-contract-review.mjs`：普通 CHECK 谓词提取、PSL 模板填充、物理 IR 和运行时领域模型/映射/关系/生成器对照。
- `scripts/prisma8-native-contract.mjs` / `pnpm run db:prisma8:native:review`：显式双库只读采集、锁定已验收指纹与 Prisma 8 版本、独立离线 emit 和评审；禁止覆盖旧产物或签名。
- `scripts/prisma8-native-contract.cases.mjs` / `pnpm run test:prisma8:native`：九项离线模拟回归（含表名 UTF-16 字典序）；CLI 四项、迁移预检十六项及重放门禁九项，均纳入未来完整 ready，真实候选生成保持人工独立执行。

### 原生候选离线运行时兼容评审

- `scripts/prisma8-native-runtime-review.mjs` / `pnpm run db:prisma8:native:runtime`：验证已验收候选标识和唯一允许的关系差异；服务端 TypeScript 双契约内存编译，禁止写回生成物或接管数据库，依赖保留的原生候选。
- `scripts/prisma8-native-runtime.cases.mjs` / `pnpm run test:prisma8:native:runtime`：六项离线回归，含真实 TypeScript 最小编译夹具，纳入 ready，不依赖候选或数据库。
- `pnpm run db:prisma8:native:skills:list`：通过现有 CLI 固定映射查询独立原生配置的根目录 Skills 列表；CLI 五项回归，正式同步入口不变。

### 原生候选发布关系只读查询评审

- `apps/server/prisma8-native-query-probe.mjs` / `pnpm run db:prisma8:native:query`：只连接已验收本机测试库，复用目录预检、保留契约和六字段关系差异门禁；在同一只读事务内比较独立 SQL、正式 ORM 和原生 ORM 发布状态/末次事件，不输出业务记录。
- `scripts/prisma8-native-query-review.mjs`：六字段闭包、bigint、空关联、显式事件读取与隔离范围结果的独立比较器。
- `scripts/prisma8-native-query.cases.mjs` / `pnpm run test:prisma8:native:query`：七项离线回归，纳入 ready；真实库查询仍为单独手工专项。

### Prisma 8 原生候选官方结构验证

- scripts/prisma8-cli.mjs / pnpm run db:prisma8:native:schema:verify：根目录精确白名单包装 Prisma 8 官方 db verify --schema-only；仅允许本机 adui_scada_test，连接强制只读、超时与 public search_path，不将凭据放入 CLI 参数。
- scripts/prisma8-cli.cases.mjs：CLI 离线模拟回归扩展为八项，验证 schema-only 参数、隔离库 URL 守卫、只读连接选项、离线生成不继承数据库 URL及拒绝写入命令。真实官方 verifier 仍需 Windows 单独执行。

### 原生迁移基线与注释补充评审（规划）

- 现有 `scripts/inspect-prisma8-migration-readiness.mjs` 的非主键索引目录查询不包含底层主键索引；历史 SQL 已确认两个归档主键索引有中文注释，需独立补充只读检查。
- [ADR-0072](adr/0072-prisma8-migration-adoption-review.md) 定义最终 119 个注释对象、主键索引补充核验、独立空迁移图的离线候选生成及后续真实重放门禁；补充只读核验和独立离线候选门禁入口见下节；真实重放尚无执行脚本。当前官方 schema-only 入口已通过维护者 Windows 真库验收，禁止签名及正式接管。

### Prisma 8 主键索引与最终中文注释补充核验

- `scripts/prisma8-native-catalog-supplement.mjs`：当前八项历史 SQL 固定字面量注释提取、最终注释对象检查、主键索引结构与双库定义对照、独立范围指纹。
- `scripts/inspect-prisma8-migration-readiness.mjs`：新增独立补充快照入口，仅该入口增加主键索引 SELECT；原非主键目录及指纹、既有报告和查询顺序保持。
- `scripts/compare-prisma8-catalog-supplement.mjs` / `pnpm run db:prisma8:native:catalog`：真实双库只读专项，校验历史原文 SHA-256、明确隔离 URL、旧指纹及补充证据，不输出数据库行或凭据。
- `scripts/prisma8-native-catalog-supplement.cases.mjs` / `pnpm run test:prisma8:native:catalog`：七项离线判定测试；原 `test:prisma8:migration:preflight` 扩至十九项，均纳入 ready，真实专项不纳入 ready。
- 离线基线候选生成及重放入口尚未开放，须单独批准。

### Prisma 8 原生迁移基线独立离线候选门禁

- `apps/server/prisma8-native-baseline.config.ts`：独立无数据库连接、无 dotenv 配置，消费根忽略目录 .artifacts/prisma8-native-baseline 中的保留候选副本及全新 migrations 图。
- `apps/server/prisma8-native-baseline-plan.mjs` / `pnpm run db:prisma8:native:baseline:plan --confirm-offline-baseline`：仅明确确认后进入真实离线规划。复核原生契约与正式契约物理及运行时评审、声明标识、历史迁移，保留两个原始生成目录。
- `scripts/prisma8-native-baseline.mjs`：固定版本与包内 CLI 路径、安全目录及环境白名单、独立原文副本、固定空起点规划、生成物形状与目标快照内容门禁；只返回 BASELINE_ARTIFACT_REVIEW_REQUIRED、签名和部署许可均否。
- `scripts/prisma8-native-baseline.cases.mjs` / `pnpm run test:prisma8:native:baseline`：原九项模拟 CLI 与本地文件系统测试已更新为十二项，纳入 ready；真实离线规划不纳入 ready。生成包 DDL、操作内容、注释、依赖解析及新空库重放仍须独立审查。

### 原生离线基线 E-144 复验入口

- scripts/prisma8-native-baseline.mjs：固定 RC 成功 Envelope、实际操作摘要及执行预览对照；拒绝非新增、诊断、临时值、扩展、已应用语句和异常目录，保留完整目标快照比较。
- pnpm run db:prisma8:native:baseline:review：复用 apps/server/prisma8-native-baseline-plan.mjs 的历史和原生评审，仅只读验收已有独立基线，不启动生成 CLI。生成入口原确认参数及禁止覆盖保护保持。
- 原九项模拟门禁更新真实形状并增加三项回归，共十二项，继续纳入 ready。真实候选缺少全部 119 项注释，待独立 DDL 评审。

### 原生基线固定原件 DDL/注释文本专项

- scripts/prisma8-native-baseline-ddl.mjs：固定实际原包十文件及历史八份 SQL 指纹；复用已验收物理 IR，独立生成受控类型、默认值、主键、CHECK、索引及外键的精确文本；按 ID、依赖阶段及全文核对 46 条实际 execute SQL，不执行 SQL。复用历史注释提取器生成 119 项 public 限定独立审查文本与指纹。
- pnpm run db:prisma8:native:baseline:ddl：复用既有候选只读复验入口，输出固定原包与 DDL/注释审查状态；pnpm run db:prisma8:native:baseline:comments：同门禁后向标准输出附加注释审查文本，不写入迁移目录。两个入口不运行规划、自发射或数据库。
- pnpm run test:prisma8:native:baseline:ddl：八项离线回归，纳入 ready；真实固定候选专项仍独立运行。原包仍缺 119 项注释，状态 DDL_TEXT_MATCHED_COMMENTS_BLOCKED，签名及部署许可否。

### 原生基线独立中文注释自发射候选

- scripts/prisma8-native-baseline-comments.mjs：受控注释文本转换、参数化预/后置检查、官方脚手架追加、干跑输出解析及完整迁移操作与元数据比较；不接触数据库。
- scripts/prisma8-native-baseline-comment-emission.mjs：独立文件副本、固定 Node 子进程、原件回读、干跑/自发射及 migration check 完整性门禁，失败保留证据。
- apps/server/prisma8-native-baseline-comments.config.ts：不加载环境或数据库连接，输出到服务端忽略目录，使用已安装固定依赖；原基线与正式生成物不变。
- pnpm run test:prisma8:native:baseline:comments：十项纯离线逻辑测试（含 E-146 脚手架语法定位回归），纳入 ready。pnpm run db:prisma8:native:baseline:comments:emit --confirm-offline-comments：明确确认后才运行真实离线自发射，不纳入 ready；成功仍仅 COMMENTS_EMITTED_REVIEW_REQUIRED。

### 独立原生中文注释候选部署前离线复验

- scripts/prisma8-native-baseline-candidate.mjs：固定已验收迁移标识与独立配置字节指纹，十四文件精确树、完整源码/操作/快照及历史成功证据比较、确定性证据清单与指纹。
- scripts/prisma8-native-baseline-comment-emission.mjs 的 runCandidateReview：仅复验已有候选，固定已安装 RC 的 dry-run 与 migration check，逐阶段复查原件和证据不变，不写新文件或执行数据库命令。
- pnpm run test:prisma8:native:baseline:candidate：七项离线合成回归，纳入 ready；pnpm run db:prisma8:native:baseline:comments:review：真实独立只读入口，不纳入 ready。输出 CANDIDATE_PREFLIGHT_REVIEW_REQUIRED、签名/部署许可否，真实首次文件指纹待采集。

### 固定候选证据与第三座专用空库只读预检

- scripts/prisma8-native-baseline-accepted-evidence.json：维护者 PR #222 实际十四文件证据清单及指纹，不含生成物正文或凭据。
- scripts/prisma8-native-baseline-preflight.mjs：固定完整证据、第三座专用库显式 URL 与连接参数、只读事务及 23 类目录/会话检查，回滚关闭和脱敏诊断。
- scripts/prisma8-native-baseline-comment-emission.mjs：候选复验前固定证据比较，requireLockedCandidateEvidence 用于数据库预检结束后的文件再核对。
- pnpm run test:prisma8:native:baseline:preflight：十项离线合成测试（含 E-147/E-148 字符码及脱敏诊断回归），纳入 ready；pnpm run db:prisma8:native:baseline:preflight --confirm-adui-scada-fresh-prisma8-native：只读真实入口，不纳入 ready，须单独设置专用环境变量 SCADA_PRISMA8_NATIVE_BASELINE_DATABASE_URL。输出 NATIVE_EMPTY_PREFLIGHT_REVIEW_REQUIRED；不创建库、不写数据库、不签名或部署。

### 原生基线独立迁移入口

- `apps/server/prisma8-native-baseline-migrate.config.ts`：第三座专用库固定配置，独立于原离线配置。
- `apps/server/prisma8-native-baseline-migrate.mjs`：原件与空库复验、官方在线路径及独立应用包装。
- `scripts/prisma8-native-baseline-migrate.mjs` / `.cases.mjs`：固定参数、机器响应、唯一迁移边和标记检查及离线回归。

### 原生基线迁移失败恢复检查

- `scripts/prisma8-native-baseline-recovery.mjs`：再次写入冻结门禁、固定进程/官方/SQLSTATE 诊断、第三座库只读目录及 marker/ledger 匹配统计。
- `scripts/prisma8-native-baseline-recovery.cases.mjs` / `pnpm run test:prisma8:native:baseline:recovery`：六项模拟回归；真实 PostgreSQL 与固定 RC 元数据待验证。
- `pnpm run db:prisma8:native:baseline:migrate --inspect-adui-scada-fresh-prisma8-native-state`：仅恢复只读入口，不启动官方迁移，不清理数据库，原有迁移确认暂时拒绝。

### 原生基线恢复评审后的单次诊断执行

- `scripts/prisma8-native-baseline-retry.mjs` / `.cases.mjs`：固定一次性确认、独占尝试记录及官方直接错误封装识别，五项独立回归。
- `scripts/prisma8-native-baseline-recovery.mjs` / `.cases.mjs`：保留旧确认冻结与只读状态检查，补充直接错误封装回归；`test:prisma8:native:baseline:recovery` 合计十二项。
- `pnpm run db:prisma8:native:baseline:migrate --confirm-adui-scada-fresh-prisma8-native-retry-once`：仅维护者人工确认后使用，原预检和候选保护不变，禁止重复调用及清理尝试记录。

### 真实单次恢复后的严格结构只读对照

- `apps/server/prisma8-native-baseline-migrate.mjs` / `scripts/prisma8-native-baseline-recovery.mjs`：原写入确认与单次恢复确认全部冻结，不依赖尝试记录是否存在，既有只读恢复入口保持可用。
- `scripts/prisma8-cli.mjs` / `.cases.mjs`：新增固定严格结构只读映射；沿用本机 adui_scada_test URL 白名单，不允许第三座专用库或附加参数。
- `pnpm run db:prisma8:native:schema:verify:strict`：官方 schema-only + strict + JSON，只用于本机控制组差异调查，真实 RC 结构校验结果待验收。原宽容入口不变。

### 固定候选执行检查离线评审

- `scripts/prisma8-native-baseline-execution-review.mjs` / `.cases.mjs`：结构检查条件提取及四项模拟回归；仅统计注释检查覆盖。
- `apps/server/prisma8-native-baseline-execution-review.mjs`：固定 RC、原包及十四文件门禁，读取并复核 ops.json，不启动任何 CLI 或数据库连接。
- `pnpm run test:prisma8:native:baseline:execution`：定向测试；`pnpm run db:prisma8:native:baseline:execution:review`：离线 JSON 证据入口，不加入自动迁移或自动部署流程。

### 固定迁移目标直接结构对照

- `scripts/prisma8-native-direct-schema-review.mjs` / `.cases.mjs`：固定历史验收库连接、公开直接校验顺序、目标及结果验证、脱敏路径、关闭与证据复核保护和七项模拟回归。
- `apps/server/prisma8-native-direct-schema-review.mjs`：复用固定证据门禁、核对快照与根契约，动态装载官方控制入口；只允许历史验收库两种只读验证。
- `pnpm run test:prisma8:native:baseline:direct-schema`：纯模拟定向测试，加入 ready；`pnpm run db:prisma8:native:baseline:direct-schema:review`：单独执行的真实只读专项，不加入 ready。

### 原生迁移结构失败离线诊断

- `scripts/prisma8-native-schema-failure-review.mjs` / `.cases.mjs`：唯一错误封装、差异类别及路径脱敏的离线解析，七项模拟回归。
- `scripts/prisma8-native-direct-schema-review.mjs`：导出既有 `allowedPaths`，复用契约路径白名单，不改变原有直接验证。
- `apps/server/prisma8-native-schema-failure-review.mjs`：固定候选证据、标准输入限制及报告入口，不连接数据库。
- `pnpm run test:prisma8:native:baseline:schema-failure`：纯离线测试，加入 ready；`pnpm run db:prisma8:native:baseline:schema-failure:review`：已有机器输出离线解析，不加入 ready。

## 2026-11-26 · 第四座独立实例复现入口

- `scripts/prisma8-native-isolated-repro.mjs`：固定第四座专用连接、Docker 镜像及资源边界、集群身份、一次性记录、两路脱敏差异提取与原始捕获文本加密保存。
- `scripts/prisma8-native-baseline-preflight.mjs`：内部共享二十三类只读检查，新增固定第四座角色/库名/170011/集群标识分支；第三座公开入口及连接白名单保持不变。
- `apps/server/prisma8-native-repro.config.ts`：只接受第四座专用连接，消费独立十四文件副本。
- `apps/server/prisma8-native-isolated-repro.mjs`：官方离线复验、独立候选、容器和 TCP 集群身份核验、唯一在线预览、再次预检、一次性记录和固定迁移调用；结果仅为取证评审。
- `pnpm run test:prisma8:native:baseline:repro`：八项离线测试，纳入 ready；原空库专项扩至十二项。
- `pnpm run db:prisma8:native:baseline:repro --confirm-adui-scada-fresh-prisma8-repro-once`：已单独授权的第四座本机单次实验，专用环境变量 SCADA_PRISMA8_NATIVE_REPRO_PASSWORD，真实入口不纳入 ready，不创建/重置数据库，不重复运行。

### 2026-11-26 · CHECK 表达式修复离线入口

- `scripts/prisma8-native-check-repair.mjs`：两项真实失败谓词的精确 PSL 属性替换；严格比较新官方契约与原契约，除两项 expression 和新 storageHash 外拒绝任何差异。
- `scripts/prisma8-native-check-repair.cases.mjs`：七项离线回归，纳入 ready。
- `apps/server/prisma8-native-check-repair.config.ts`：不含数据库连接的固定离线配置，独立输出根目录 .artifacts/prisma8-native-check-repair。
- `apps/server/prisma8-native-check-repair.mjs`：复核原包、十四文件指纹、正式生成物、历史八迁移及 119 项历史注释，固定 RC 的 contract emit，检查新契约声明哈希与官方静态装载；禁止覆盖、签名、部署或迁移。
- `pnpm run test:prisma8:native:baseline:check-repair`：离线回归；`pnpm run db:prisma8:native:baseline:check-repair --confirm-offline-check-repair`：独立发射，不连接数据库，不纳入 ready 的实际发射。
- 第四座原复现入口和专用 config 均已新增无条件写入冻结；原凭据校验、加密证据格式与诊断解析保留供历史审查。原八项测试外新增冻结回归一项。

### 2026-11-26 · CHECK 修复完整离线迁移包

- `scripts/prisma8-native-check-repair-package.mjs`：固定新契约三文件指纹、两项结构谓词严格差异及新包证据指纹；八项回归，纳入 ready。
- `scripts/prisma8-native-baseline.mjs`：提取共享离线规划产物检查，保留旧入口固定目标与名称；新入口明确传入固定修复目标。
- `apps/server/prisma8-native-check-repair-plan.config.ts`、`apps/server/prisma8-native-check-repair-complete.config.ts`：两份无数据库连接配置，独立生成目录 plan 与 complete，配置原文指纹受控。
- `apps/server/prisma8-native-check-repair-package.mjs`：原件和第四座副本复核、固定 RC 空起点规划、46 项 DDL、119 项注释、165 项操作官方干跑/自发射、迁移完整性检查，24 文件证据报告；不访问数据库，不改写旧候选。
- `pnpm run test:prisma8:native:baseline:check-repair-package`：纯离线回归；`pnpm run db:prisma8:native:baseline:check-repair-package --confirm-offline-check-repair-package`：真实离线生成，独立授权，不加入 ready 实际发射。
- `apps/server/.artifacts/prisma8-native-check-repair-package`：精确生成物排除，仍检查相邻目录和自有源码。四座数据库冻结、正式 Prisma 7 保持不变。

### 2026-11-26 · 固定 CHECK 修复迁移包复验

- `scripts/prisma8-native-check-repair-package-accepted-evidence.json`：维护者真实报告的 24 文件及两份配置固定证据。
- `scripts/prisma8-native-check-repair-package-review.mjs`：固定清单和原始字节门禁、阶段复核与封闭官方命令序列。
- `scripts/prisma8-native-check-repair-package-review.cases.mjs`：十项离线回归，纳入 ready。
- `apps/server/prisma8-native-check-repair-package-review.mjs`：复用既有规划、DDL、注释、执行检查语义，重新官方干跑与完整性校验。
- `apps/server/prisma8-native-check-repair-package.mjs`：新增明确的已有包复验模式，原生成确认与禁止覆盖保持不变。
- `pnpm run db:prisma8:native:baseline:check-repair-package:review`：只在原验收工作区复验固定产物，不纳入 ready 的真实官方执行；无数据库访问。

### 2026-11-26 · 固定 CHECK 往返离线计划

- `scripts/prisma8-native-check-roundtrip.mjs`：固定两项谓词的三阶段计划、精确元数据及输入结果判定，未认证观察不得宣称真实往返。
- `scripts/prisma8-native-check-roundtrip.cases.mjs`：八项纯离线回归，纳入 ready。
- `apps/server/prisma8-native-check-repair-package.mjs`：新增独立 `--plan-check-roundtrip` 模式，复用完整官方离线复验与固定证据门禁，不改变原生成及复验分支，不连接数据库。
- `pnpm run db:prisma8:native:baseline:check-roundtrip:plan`：原工作区已有包的只读计划输出，实际数据库执行与观察采集尚未实现或授权。

### 2026-11-26 · 固定 CHECK 往返事务模拟与隔离边界

- `scripts/prisma8-native-check-roundtrip-execution.mjs`：真实验收计划指纹复算、模拟目标边界和回滚式事务协议；无真实连接入口。
- `scripts/prisma8-native-check-roundtrip-execution.cases.mjs`：十二项离线模拟回归，纳入 ready。
- `apps/server/prisma8-native-check-repair-package.mjs`：仅为既有往返计划分支新增固定指纹门禁，不改变官方修复包生成及完整复验入口。
- `pnpm run test:prisma8:native:baseline:check-roundtrip-execution`：纯模拟，无数据库访问。

### 2026-11-26 · 第五座创建前宿主机只读预检

- `scripts/prisma8-native-check-roundtrip-host.mjs`：固定本机 Docker 端点、镜像、资源及 Windows TCP 记录检查；失败停止，报告不授予创建许可。
- `scripts/prisma8-native-check-roundtrip-host.cases.mjs`：八项模拟子进程回归，`pnpm run test:prisma8:native:baseline:check-roundtrip-host` 纳入 ready。
- `pnpm run db:prisma8:native:baseline:check-roundtrip:host-preflight`：只读宿主机实际入口，不纳入 ready，不连接数据库、不创建实例或保留端口。

### 2026-11-26 · 第五座创建前冻结库目录只读采集

- `scripts/prisma8-native-check-roundtrip-host.mjs`：提取内部已核验宿主机调用上下文，原宿主机只读报告不变；单独确认后才调用固定目录采集核心。
- `scripts/prisma8-native-check-roundtrip-reference.mjs`：受控容器身份、两个只读系统目录、四库排序规则及版本核验，不创建资源、不读取业务表、不输出原始标识。
- `scripts/prisma8-native-check-roundtrip-reference-entry.mjs`：独立真实只读入口，要求单独确认参数；失败固定脱敏诊断。
- `scripts/prisma8-native-check-roundtrip-reference.cases.mjs`：七项注入子进程回归，`pnpm run test:prisma8:native:baseline:check-roundtrip-reference` 纳入 ready；`pnpm run db:prisma8:native:baseline:check-roundtrip:reference-preflight --confirm-frozen-catalog-readonly` 真实入口不纳入 ready。

### 2026-11-27 · 冻结库排序规则报告修正

- `scripts/prisma8-native-check-roundtrip-reference.mjs`：明确区分版本 MATCHED 与 UNAVAILABLE；增加固定镜像 ID、挂载目标 JSON、指定运行环境路径的 docker diff 观察，完整运行时身份认证保持 false。
- `scripts/prisma8-native-check-roundtrip-reference.cases.mjs`：现为十二项注入子进程回归，原测试入口与 ready 注册不变；真实入口及确认参数不变，不新增依赖。

### 2026-11-27 · 第五座待审批创建契约

- `scripts/prisma8-native-check-roundtrip-creation.mjs`：固定参考报告、待审批资源与初始化契约、独立创建计划指纹及纯请求匹配器，不授予实际许可。
- `scripts/prisma8-native-check-roundtrip-creation-entry.mjs`：复用既有四库只读采集的真实入口，仅输出待审批计划；确认参数沿用冻结库只读确认。
- `scripts/prisma8-native-check-roundtrip-creation.cases.mjs`：八项离线回归，`pnpm run test:prisma8:native:baseline:check-roundtrip-creation` 纳入 ready；`pnpm run db:prisma8:native:baseline:check-roundtrip:creation-plan --confirm-frozen-catalog-readonly` 不纳入 ready，不创建资源。

### 2026-11-27 · 第五座停止态资源创建执行器

- `scripts/prisma8-native-check-roundtrip-create-stopped.mjs`：固定已验收创建指纹、专用凭据白名单、同一端点重新只读预检、工作区独占尝试登记、专用卷/网络/停止态容器创建及归属复验；不启动、不清理、不重试。真实 `db:prisma8:native:baseline:check-roundtrip:create-stopped` 不纳入 ready，须单独授权。
- `scripts/prisma8-native-check-roundtrip-create-stopped.cases.mjs`：八项注入子进程及真实临时目录回归，`test:prisma8:native:baseline:check-roundtrip-create-stopped` 纳入 ready。
- `scripts/prisma8-native-check-roundtrip-host.mjs`：新增只读上下文接口返回原已核验端点与报告，原宿主机和参考目录入口的公开报告不变。
- `.artifacts/prisma8-native-check-roundtrip-creation/attempt.json` 与 `result.json`：真实创建时生成的本地保留记录，已由既有 `.artifacts/` 忽略规则覆盖，不含凭据。

## 2026-11-27 · 原生全新安装

- `apps/server/prisma/contract.prisma`：Git 原生 PSL 全新契约，保留已验收业务约束。
- `apps/server/prisma/initial-comments.sql`：一百一十九条固定中文注释，不含历史迁移重放。
- `apps/server/prisma8-fresh.config.ts`：独立配置，生成产物位于根目录 .artifacts/prisma8-fresh。
- `apps/server/prisma8-fresh-install.mjs`：官方发射、固定本机空库身份核验、只读规划、显式首次初始化、注释与严格验证。
- `scripts/prisma8-fresh-install.mjs`、`scripts/prisma8-fresh-install.cases.mjs`：连接、契约与计划边界、诊断脱敏及离线回归。
- `scripts/prisma8-native-baseline-preflight.mjs`：复用二十三类目录只读检查，新增全新业务库集群标识与 PostgreSQL 19 实际版本核验。
- `scripts/docker-stack.mjs`：新增仅基础设施启动模式，根 docker:up 使用该模式，正式应用 Provider 尚未切换。

### 全新原生运行时评审

- `scripts/prisma8-native-runtime-review.mjs`：保留历史候选门禁，新增全新存储标识及原生生成物的服务端内存类型评审。
- `scripts/prisma8-fresh-runtime-probe.mjs`、`scripts/prisma8-fresh-runtime-probe.cases.mjs`：同一调用方连接的只读 ORM 探针、前后身份复核及失败脱敏关闭回归。
- `apps/server/prisma8-fresh-install.mjs`：新增独立只读 runtime-review 模式，复用严格结构及注释核验，不触发首次写入分支；正式 DatabaseModule 不变。
- `pnpm run db:prisma8:fresh:runtime:review`：实际原生契约类型与已初始化本机业务库的只读运行时验收，不属于自动 ready。

### 原生 NestJS 数据库提供方

- `apps/server/prisma8-runtime.config.ts`：固定原生 PSL 离线生成路径，不接受连接。
- `apps/server/src/database/prisma8-runtime-boundary.ts`：本机 URL、实际标记和生命周期硬门禁。
- `apps/server/src/database/prisma8.service.ts` 与 `prisma8-database.module.ts`：原生类型客户端、共享连接池、Nest 生命周期，尚未挂载正式业务模块。
- `apps/server/prisma8-provider-smoke.mjs`：使用编译后的独立模块完成真实只读装配烟测。
- `scripts/prisma8-provider.cases.mjs`：八项边界与生命周期专项，纳入 test:prisma8:fresh。
- `pnpm run db:prisma8:fresh:runtime:generate`：离线生成原生运行时契约，服务端 db:generate 同步生成两代客户端。
- `pnpm run db:prisma8:fresh:provider:smoke`：构建后执行的真实本机只读烟测，不纳入自动 ready 的真实连接阶段。

### 原生身份与工程 ACL 查询仓储

- `apps/server/src/auth/authorization-read-store.ts`：共同只读查询端口、输入与可信主体保护。
- `apps/server/src/auth/prisma7-authorization-read-store.ts`：旧正式模块显式过渡实现。
- `apps/server/src/auth/prisma8-authorization-read-store.ts`、`prisma8-authorization.module.ts`：新原生仓储和互斥装配，复用唯一原生 Provider。
- `apps/server/src/database/prisma8-read-transaction.ts`：同一事务内前后复核身份、标记、隔离与只读模式。
- `apps/server/src/auth/oidc-callback.service.ts`、`scada-project.guard.ts`：只依赖统一读仓储端口；身份模块显式导出跨模块注入令牌。
- `scripts/prisma8-authorization-read.cases.mjs`、`apps/server/src/auth/prisma8-authorization-read-store.spec.ts`：边界及查询回归。
- `apps/server/prisma8-provider-smoke.mjs`：真实 Nest 原生查询与 Guard 拒绝扩展烟测，不改变原有命令或初始化分支。

### 原生身份事务接入候选

- `apps/server/src/auth/prisma8-auth-transaction-port.ts`、`prisma8-session-operations.ts`、`prisma8-oidc-login-operations.ts`：共享原生会话和 OIDC 操作逻辑，历史隔离候选仍独立校验目标。
- `apps/server/src/auth/prisma8-runtime-identity.service.ts`、`prisma8-identity.module.ts`：新原生身份服务及独立 Nest 装配，不挂正式 HTTP 路由。
- `apps/server/src/database/prisma8-read-transaction.ts`：原生读事务与显式可写事务边界；`prisma8.service.ts` 提供共享运行时入口。
- `apps/server/prisma8-provider-smoke.mjs`、`apps/server/src/auth/prisma8-runtime-identity.service.spec.ts`：原生身份只读烟测与事务模拟回归。

### 原生工程查询候选

- `apps/server/src/database/prisma8-text-transaction.ts`：两代契约独立适配的参数化文本查询与影响行数，支持 BigInt；原身份端口转发并保持原异常语义。
- `apps/server/src/projects/prisma8-project-query-store.ts`：共享五项查询业务操作，历史候选原隔离门禁和构造签名保持。
- `apps/server/src/projects/prisma8-runtime-project-query-store.ts`、`prisma8-project-query.module.ts`：原生业务库查询及独立 Nest 装配；四项共享锁查询在严格只读配置提前拒绝。
- `apps/server/src/projects/prisma8-runtime-project-query-store.spec.ts`、`apps/server/src/database/database.module.spec.ts`：十项查询回归及一项原生模块隔离断言；既有只读烟测新增列表与锁模式拒绝。

### 全新原生工程持久化

- `apps/server/src/projects/prisma8-runtime-project-version-store.ts`：当前原生工程读写仓储；继承五项原生查询，新增创建和 CAS 追加。
- `apps/server/src/projects/prisma8-project-persistence.module.ts`：原生工程读写统一装配，取代独立查询模块。
- `apps/server/src/projects/prisma8-runtime-project-version-store.spec.ts`：十一项原生写事务模拟回归。
- `apps/server/prisma8-provider-smoke.mjs`：原生工程读写模块装配及严格只读写入拒绝。

### 全新原生发布仓储

- `apps/server/src/projects/prisma8-runtime-project-release-store.ts`：原生当前发布读取、发布及内部回滚，固定安全拒绝、参数化 SQL、独立 ACL、幂等及指针 CAS。
- `apps/server/src/projects/prisma8-runtime-project-release-store.spec.ts`：15 项原生模拟事务回归。
- `apps/server/src/projects/prisma8-project-persistence.module.ts`：共享原生版本与发布仓储装配。
- `apps/server/prisma8-provider-smoke.mjs`：新增当前发布锁读取、发布及回滚严格只读拒绝核验。

### 正式原生 HTTP 应用装配

- `apps/server/src/app.module.ts`：OIDC 启用根模块经现有 ProjectApiModule 统一使用原生业务仓储；默认应用不注册数据库。
- `apps/server/src/auth/scada-identity.module.ts`：正式身份 Controller、Guard、审计与原生身份模块重新导出。
- `apps/server/src/projects/project-persistence.module.ts`：正式工程令牌引用原生版本及发布仓储的同一实例。
- `apps/server/src/auth/prisma8-runtime-identity.service.ts`：正式可写模式恢复定时清理，严格只读模式禁用调度。
- `apps/server/test/oidc-module-bootstrap.e2e-spec.ts`：实际根模块的内存事务 HTTP 验收及唯一提供方检查。
- `apps/server/prisma8-provider-smoke.mjs`：正式根模块的真实 PostgreSQL 严格只读装配及关闭验证。

### 原生 Docker 启动与容器探针

- `scripts/docker-stack.mjs`：Windows 本机 Docker 上下文保护、固定启动顺序、严格库验证、标准输入烟测。
- `scripts/docker-stack.cases.mjs`：18 项 Docker 启动与部署安全配置回归。
- `apps/server/container-prisma8-smoke.mjs`：容器内部复用正式原生只读探针及双端 HTTP/SSE 代理核验。
- `apps/server/prisma8-provider-smoke.mjs`：宿主/容器共享只读根模块验收，容器 transport 独立受限。
- `apps/server/src/database/prisma8-runtime-boundary.ts`：容器只读 transport 必须绑定固定 postgres:5432 及已核验集群；默认宿主白名单不变。
- `deploy/docker/README.md`：当前原生安装、启动、访问与验收说明。

### 双端 Docker HTTPS 候选

- `deploy/docker/compose.yaml`、`deploy/docker/nginx.conf`、`deploy/docker/Dockerfile.web`：共享 HTTP/HTTPS 双监听、回环发布和叶证书只读挂载。
- `scripts/docker-web-https-smoke.mjs`：宿主严格 TLS 只读探针、六条固定 GET 路径、SSE 缓存策略与连接清理、脱敏机器标志。
- `scripts/docker-stack.mjs`、`scripts/docker-stack.cases.mjs`：端口冲突验证、宿主探针门禁及 22 项启动/部署安全回归定义。
- `.env.example`、`scripts/check-env-config.mjs`：双端 HTTPS 端口配置与旧根环境文件的缺省值兼容。

### Docker Keycloak 可信 Discovery/JWKS 只读候选

- `apps/server/container-oidc-discovery.mjs`：两种固定网络视角、公开 Issuer 与严格 TLS/IP 身份、有限 JSON、元数据/RS256 公钥校验、固定脱敏机器结果；仅按显式入口执行。
- `scripts/docker-oidc-probe.mjs`：复用本机公开 CA、标准输入、宿主/容器报告及公钥集合一致性；固定阶段错误诊断。
- `scripts/docker-stack.mjs`：新增受控只读 oidc 模式，保持原有启动及数据库验证流程；`deploy/docker/Dockerfile.server` 仅复制独立探针。
- `scripts/docker-oidc-discovery.cases.mjs` 10 项、原 `scripts/docker-stack.cases.mjs` 25 项，通过现有 test:docker 纳入 ready；真实 docker:oidc:probe 仅手工执行。

### 正式 OIDC Docker 传输候选

- `apps/server/src/auth/docker-oidc-transport.ts`：固定 Keycloak 内部 HTTPS 请求、公开 Host 与 IP 证书身份、仅授权码 Basic POST、有限 JSON、取消和错误脱敏；不实现 OIDC 协议本身。
- `apps/server/src/config/oidc-startup.config.ts` / `apps/server/src/auth/oidc-provider-discovery.service.ts`：可选受信 CA 注入、固定元数据端点、SDK 显式 JWS 签名验证；环境解析及 Docker 启用开关保持原状。
- `apps/server/container-oidc-discovery.mjs` / `scripts/docker-oidc-probe.mjs`：容器显式验收复用编译后正式 Discovery 服务，要求 formalClientVerified，宿主独立比较公钥集合。
- `scripts/docker-oidc-transport.cases.mjs`：六项离线传输测试进入 test:docker；`apps/server/src/auth/oidc-provider-discovery.service.spec.ts` 增加两项正式配置/签名测试。

### Docker 常驻原生只读数据库候选

- `apps/server/src/database/docker-readonly-config.ts`：固定显式容器模式、三字段绑定解析与固定容器只读 URL。
- `scripts/docker-runtime-binding.mjs`：宿主严格预检后建立独立本地文件，既有文件只核对不覆盖；`scripts/docker-runtime-binding.cases.mjs` 七项离线测试。
- `apps/server/src/app.module.ts`、`apps/server/src/main.ts`、`apps/server/src/database/prisma8-database.module.ts`：专用常驻只读根模块，正式 Prisma8Service 唯一装配，原默认与 OIDC 根模块不变。
- `apps/server/src/health/docker-database-readiness.controller.ts`：容器自身回环 GET /health/database，固定只读响应或 503；`apps/server/test/docker-readonly.e2e-spec.ts` 五项 HTTP 回归。
- `deploy/docker/compose.yaml`、`scripts/docker-stack.mjs`、`apps/server/container-prisma8-smoke.mjs`：单文件只读挂载、常驻数据库健康探针、报告硬门禁和双端公开接口拒绝。既有独立烟测保留。

### 容器原生临时事务探针候选

- `apps/server/src/database/docker-native-transaction-probe.ts`：单独确认参数、同一后端临时表提交/回滚回读及清理，禁止只读连接、后端漂移、影响行数异常和伪回滚成功。
- `apps/server/src/database/docker-readonly-config.ts`、`prisma8-runtime-boundary.ts`、`prisma8.service.ts`：新增仅独立探针使用的 docker-transaction-probe transport，复用固定库、角色、绑定及集群门禁，单连接池；原常驻模块装配不变。
- `apps/server/container-native-transaction-probe.mjs`、`deploy/docker/Dockerfile.server`、`scripts/docker-stack.mjs`：显式一次执行，严格数据库前置验证，标准输入绑定复核，固定脱敏报告及关闭。
- `scripts/docker-native-transaction-probe.cases.mjs`、`scripts/docker-stack.cases.mjs`：八项探针和三项宿主编排离线新增回归；真实执行不进入默认启动和 ready。

### Docker 原生业务角色只读核查候选（PR #257）

- `scripts/docker-db-role-review.mjs`：固定两库目录查询、只读事务、前后身份与集群复核、共享角色权限摘要、12 个业务表矩阵、脱敏及失败关闭。
- `scripts/docker-db-role-review.cases.mjs`：8 项 Node 离线专项，覆盖共享身份拒绝准入、权限与标记缺失、连接/后置漂移/关闭失败及脱敏。
- `apps/server/prisma8-fresh-install.mjs`、`scripts/prisma8-fresh-install.mjs`：新增独立 `--role-review`，复用现有严格核验及固定回环连接，前后核对 Docker 集群与旧容器拒绝；`package.json` 提供 `docker:db:role:review`，`test:docker` 只纳入离线用例。

### Docker 独立运行角色准备预览候选（B1）

- `scripts/docker-db-role-bootstrap-plan.mjs`：固定真实目录基线及 8 条 SQL 预览纯函数，不执行 SQL；`scripts/docker-db-role-bootstrap-plan.cases.mjs`：5 项离线测试。
- `apps/server/prisma8-fresh-install.mjs`、`scripts/prisma8-fresh-install.mjs`：新增 `--role-plan`，复用已验收的双库只读核查；`package.json` 提供 `docker:db:role:plan`，只将离线测试纳入 `test:docker`。实际入口不进入默认启动或 ready。
- [角色准备预览与权限矩阵](plans/docker-native-role-bootstrap-plan.md)：B1 边界、当前原生仓储权限、锁与 Keycloak 所有权阻塞。

### Docker 独立运行角色事务候选（B2）

- `scripts/docker-db-role-bootstrap.mjs`：固定 SQL 事务演练、独立确认提交及只读状态核查，事务内角色属性/精确 ACL/有效权限/启动读取校验、失败保护。
- `scripts/docker-db-role-bootstrap.cases.mjs`：8 项 Node 离线事务测试；`scripts/docker-db-role-review.mjs` 抽取同一业务事务目录核验，并在既有用例增加两项事务边界测试。
- `apps/server/prisma8-fresh-install.mjs`、`scripts/prisma8-fresh-install.mjs`：独立确认和只读状态入口，复用严格原生契约及双库目录，后置独立复验；`package.json` 与 `scripts/check-env-config.mjs` 约束不得进入常驻启动及 ready。
- [角色准备预览与事务门禁](plans/docker-native-role-bootstrap-plan.md)：执行边界、回滚演练及正式提交审批。

### B3 全集群权限与跨库隔离

- `scripts/docker-db-role-isolation.mjs` 与 `scripts/docker-db-role-isolation.cases.mjs`：六类固定只读目录、完整矩阵与四项独立回归，B2 事务集成另三项；`docker:db:role:isolation:inspect` 仅独立执行。
- `scripts/docker-db-role-isolation-plan.mjs` 与 `scripts/docker-db-role-isolation-plan.cases.mjs`：固定已验收 PG19.0 全目录基线、分组只读变更预览和五项离线测试，`docker:db:role:isolation:plan` 复用原只读入口，所有写入许可保持 false。

### 2026-11-28 · B3.2 实机验收及剩余 MVP 累计开发

维护者于 d3a7429779c5735e64c645e764017ffa7fc047b2 验收：Docker 98/98、Prisma 8 全新专项 29/29（合计 127/127），Vite+ 525 格式/364 受检零警告错误，中文 390、Markdown 99、环境及 LF 和 git diff --check 通过；格式化提交 e04775bcfa559b7d51001c9bb19c6ce319aa4690 已推送。真实 PG19.0 隔离预览 5 库/19 角色/25 ACL/95 有效权限，拟移除 8 项 PUBLIC ACL 并保留 17 项直接 ACL，指纹 0d0ead9db7e280d0d6e66464f36d392212206d71f3bdf5f57f05dbea55b45e37，rolesPrepared=true、rolledBack=true、databaseWritten=false、changeAllowed=false、isolationPassed=false；OIDC 只读和七服务回归退出 0。PR #261 经明确授权 Squash 合入 d8363fb476ee08521e1c9fb107ecd1088914ae2b。

维护者要求剩余 B3.3/B4/C/D/E/F 在累计分支开发并集中验收，不取消真实目录、授权、登录及服务切换的独立安全门禁。当前累计分支先实现 B3.3 候选：复用同一固定事务锁与原计划指纹，完整前后状态分别严格验证，五条固定 REVOKE，回滚演练及独立提交参数，提交后官方严格结构、注释、双库目录与独立只读状态复核。不改变角色 LOGIN、业务行、服务身份或发布门禁；未连接数据库，未实测 Windows 全链。B4 正式业务最小权限/行锁及 Keycloak 全对象所有权、C 正式运行连接、D 真登录、E 双端业务互通、F 完整验收仍待实现或实际验证。新增 mvp:verify:baseline 仅集中既有质量链与真实只读基线，不得作为 MVP 完成证据。

### B4 双库对象清单只读候选

新增 `pnpm run docker:db:role:object-review`。首先通过原生严格契约、注释、双库与 B3 完整状态核查，再分别以固定管理角色及 REPEATABLE READ READ ONLY 事务读取两库对象目录。核对 Schema、关系、显式列 ACL、例程、类型、默认 ACL、扩展、策略、事件触发器、外部服务/包装器、发布定义以及当前数据库共享角色依赖。对象名称与 ACL 仅在本地用于稳定 SHA-256 证据；报告输出分类数量、所有者类别、未知所有者及角色依赖数量，不返回原始对象名、函数正文、订阅连接信息、外部服务选项、业务行或凭据。该目录不等于所有可执行权限、完整所有权转移方案或行锁最小权限评审；仍需要核对实际 Keycloak 版本全部对象类型及 Schema 管理需求。缺失、重复或未知目录形状失败，角色或集群漂移拒绝结果。前后 B3 计划指纹和隔离状态必须一致。B4 正式授权、所有权转移、C 正式模式和 D/E 真联调仍未实现，不自动授予 UPDATE、GRANT ALL 或切换服务。

集中基线命令 `pnpm run mvp:verify:baseline` 串联现有完整 ready、严格数据库状态、上述双库对象评审、现有 OIDC 只读探针及七服务状态；只用于集中质量链和真实只读基线，不执行隔离、所有权变更、LOGIN 或业务写入。新增隔离前后投影/事务/故障测试、参数确认测试及对象目录离线回归尚未运行完整项目工具链；不登记为通过。

### B4 共享依赖范围修正

依据 PostgreSQL 19 官方 `pg_shdepend` 定义，该目录是全集群共享目录，`dbid=0` 表示共享对象，非零 `dbid` 指向对象所属数据库；依赖类型至少区分 OWNER、ACL、INITACL 和 POLICY。此前候选只筛选当前数据库 `dbid`，会漏掉同一集群其他数据库及共享对象的依赖。现改为按固定四个角色 OID 汇总全集群所有依赖，记录数据库范围分类、对象目录 OID、子对象号和依赖类型，原始 OID 仅用于指纹，不回显。新增当前库、其他库、集群共享及 INITACL 回归，并拒绝数据库 OID 与范围标签矛盾。该修正仍是只读审计，不执行任何角色变更或 ACL 授权。

### B4 全集群共享依赖复核补充

已将 `pg_shdepend` 读取从当前数据库改为全集群共享目录：按固定四个角色过滤，包含 `dbid=0` 的共享对象及其他数据库中的依赖，并按 OWNER、ACL、INITACL、POLICY 等依赖类别与共享/当前库/其他库范围汇总。原始对象 OID 仅进入指纹，不在报告中输出。该目录在 PostgreSQL 19 官方文档中明确为全集群共享目录，且 `dbid` 为零表示共享对象；依赖类型区分所有权、ACL、初始 ACL 和策略引用。参考：[PostgreSQL 19 pg_shdepend](https://www.postgresql.org/docs/19/catalog-pg-shdepend.html)。

- `scripts/docker-db-role-business-acl.mjs`：B4 固定业务列权限矩阵及只读候选，复用 `docker:db:role:object-review` 的 SCADA 事务；`scripts/docker-db-role-business-acl.cases.mjs` 对照原生契约并覆盖最小授权/漂移拒绝。候选不执行 SQL。

### B4 固定行锁例程候选

- `scripts/docker-db-role-lock-routines.mjs`：固定九条锁例程与最小所有者授权文本、独立指纹；不执行任何 SQL。
- `scripts/docker-db-role-lock-routines.cases.mjs`：五项 Node 离线回归，纳入 `test:docker`。
- `scripts/docker-db-role-business-acl.mjs`：现有只读预览增加 `lockRoutinePreview`，保留原列权限指纹与未通过的真实准入标志。

### B4 受限写入候选

- `scripts/docker-db-role-restricted-writes.mjs`：原子首版工程初始化及绑定固定本机 Issuer 的零参数有界清理候选、独立指纹；不安装函数或执行写入。
- `scripts/docker-db-role-restricted-writes.cases.mjs`：五项 Node 离线回归，纳入 `test:docker`。
- `scripts/docker-db-role-business-acl.mjs`：`restrictedWritePreview`，收敛工程主表直接 INSERT 候选，八项实际权限阻塞保持。

### B4 例程安装前置与未授权角色证据

- `scripts/docker-db-role-b4-preflight.mjs`：16 项固定安装前目录核验、三个角色创建候选、先前置后业务列权限编排、未来可写安装事务授权前三角色九项布尔核验；只读查询，不执行安装。
- `scripts/docker-db-role-b4-preflight.cases.mjs`：8 项 Node 离线测试，含候选清单精确对照、前置失败阻止业务列授权读取，纳入 `test:docker`。
- `scripts/docker-db-role-object-review.mjs`：SCADA 只读目录事务调用 `readScadaB4BusinessPreparation`；保留原双库边界、回滚和连接清理。

### B4 安装后例程目录核验

- `scripts/docker-db-role-b4-routine-review.mjs`：基于固定 11 例程构造预期签名、正文、属性与执行权限；仅执行目录 SELECT，后续安装事务调用。
- `scripts/docker-db-role-b4-routine-review.cases.mjs`：七项 Node 离线回归，纳入 `test:docker`，覆盖真实候选对照、目录漂移及执行 ACL 拒绝。

### B4 安装后角色与表列权限核验

- `scripts/docker-db-role-b4-permission-review.mjs`：`buildScadaB4PermissionExpectations` 复用固定业务/专用所有者候选；`verifyScadaB4InstalledPermissions` 五条 SELECT 核验角色、数据库、直接 ACL 和有效表列权限；`verifyScadaB4InstalledCatalog` 联合现有例程核验，供未来同一受控事务调用。
- `scripts/docker-db-role-b4-permission-review.cases.mjs`：九项 Node 回归（包含组合门禁），纳入 `test:docker`。
- `scripts/docker-db-role-business-acl.mjs`：共享 `scadaBusinessGrantCandidates`，保持原 21 条候选与指纹。

### B4 受控安装回滚演练

- `scripts/docker-db-role-b4-rehearsal.mjs`：`buildScadaB4RehearsalPlan`、`runScadaB4RollbackRehearsal`，固定计划、受控依赖、同事务执行和组合目录门禁、回滚及独立基线复核；尚无真实 CLI/宿主适配器。
- `scripts/docker-db-role-b4-preflight.mjs`：新增 `readScadaB4RehearsalPreparation`，固定可写 SERIALIZABLE 演练前置查询，不改变原只读入口。
- `scripts/docker-db-role-b4-rehearsal.cases.mjs`：九项 Node 回归，纳入 `test:docker`。

### B4 宿主及同事务适配与 CLI

- `scripts/docker-db-role-b4-host.mjs`：`createScadaB4IsolationReader`、`createScadaB4HostReader` 与 `readScadaB4HostPlan`，复用既有核验器，生成严格只读计划并为原回滚核心提供固定证据。
- `scripts/docker-db-role-b4-host.cases.mjs`：七项 Node 模拟连接与宿主证据回归，纳入 `test:docker`。
- `scripts/docker-stack.mjs`：`readDockerOidcPort`、`verifyLocalDockerOidcBoundary`，复用已有本机 Docker OIDC Discovery/JWKS 核验，不启动或修改服务。
- `scripts/prisma8-fresh-install.mjs`、`apps/server/prisma8-fresh-install.mjs`：新增 B4 白名单与真实宿主适配，根脚本 `docker:db:role:b4:plan`、`docker:db:role:b4:rehearse`；后者必须有独立确认和真实计划指纹，只允许回滚。

### B4 Keycloak 逐对象所有权候选

- `scripts/docker-db-role-keycloak-plan.mjs`：`buildKeycloakOwnershipPlan`、`verifyKeycloakOwnershipProjection`、`readKeycloakOwnershipPreview`，七项强化前置、六类对象图、固定表所有权候选与脱敏指纹；投影比较不连接数据库写事务。
- `scripts/docker-db-role-keycloak-plan.cases.mjs`：七项 Node 局部回归，纳入 `test:docker`。
- `scripts/docker-db-role-object-review.mjs`：可选 Keycloak 所有权预览在原 Keycloak 库只读事务中完成；原默认对象评审不变。
- `scripts/prisma8-fresh-install.mjs`、`apps/server/prisma8-fresh-install.mjs`：新增独立只读参数 `--role-keycloak-plan`，根脚本 `docker:db:role:keycloak:plan`；B3.3 未实际隔离时拒绝，前后仍核对原双库与集群；无演练或正式执行入口。

### B4 Keycloak 所有权前后目录门禁

- `scripts/docker-db-role-keycloak-plan.mjs`：新增 `readKeycloakOwnershipCandidate`、`verifyKeycloakOwnershipBaseline` 与 `verifyKeycloakOwnershipCatalog`，复用原始对象图、固定指纹及两种前置事务模式；四条固定目录查询核对原始/投影状态的共享依赖、直接数据库 ACL 和有效权限，仍无写事务入口。
- `scripts/docker-db-role-keycloak-plan.cases.mjs`：新增八项 Node 回归，共十五项；原 `test:docker` 注册入口保持不变。

### B4 双库回滚演练及运行角色业务探针

- `scripts/docker-db-role-keycloak-rehearsal.mjs`：`runKeycloakOwnershipRollbackRehearsal`，固定候选、隔离维护证据、事务锁与会话排除、逐表所有权投影、强制回滚与独立复核；`docker-db-role-keycloak-plan.cases.mjs` 扩展至 20 项。
- `scripts/docker-db-role-b4-runtime-probe.mjs`：`verifyScadaB4RuntimeProbe`，使用合成夹具、角色切换、受限业务操作、精确拒绝及回滚/无残留核验；`docker-db-role-b4-runtime-probe.fixture.mjs` 为测试专用模拟驱动，`docker-db-role-b4-runtime-probe.cases.mjs` 新增四项 Node 测试并注册 `test:docker`。
- `scripts/docker-db-role-b4-rehearsal.mjs`：组合目录后强制调用业务探针；计划版本 2 与独立 `--confirm-rollback-business-fixtures`，保留 92 条安装目录候选及完整外层回滚。
- `scripts/prisma8-fresh-install.mjs` / `apps/server/prisma8-fresh-install.mjs`：增加 `docker:db:role:keycloak:rehearse` 严格参数及停止容器核验，SCADA 回滚入口增加独立确认。不执行服务停启或正式安装。

### B4 双库跨阶段目录投影

- `scripts/docker-db-role-b4-phase.mjs`：`buildB4KeycloakDependencyScope`、`verifyB4KeycloakDependencyScope`，严格限定 101 个普通表 OID、固定目标库/角色、共享依赖类型及集群标识。
- `scripts/docker-db-role-keycloak-plan.mjs`：新增内部只读 `readKeycloakInstalledOwnership`，从已转移的六类对象恢复原候选和确认指纹，沿用原目录与有效权限核验；不输出内部表 OID。
- `scripts/docker-db-role-b4-permission-review.mjs`：新增 `verifyScadaB4CompletedCatalog`，双库只读投影组合及精确共享依赖；原六查询安装后核验保持严格基线。当前为内部校验器，未接实际宿主或 CLI。
- `scripts/docker-db-role-b4-rehearsal.mjs`：原连接未确认关闭时不启动独立复核；专项测试扩展。
- `scripts/docker-db-role-b4-phase.cases.mjs`：三项 Node 独立回归，纳入 test:docker；Keycloak 增三项及 SCADA 回滚增一项组合回归，后两组待真实 Node 复跑。

### B4 原生业务仓储例程接入

- `apps/server/src/database/prisma8-b4-routines.ts`：九条固定行锁例程及原子工程首版查询适配，严格绑定参数、文本列和首版状态，不回退直接表操作。
- `apps/server/src/auth/prisma8-session-operations.ts`：签发会话改用活动身份共享锁例程。
- `apps/server/src/projects/prisma8-runtime-project-version-store.ts`：首版例程及同事务快照/审计/初始状态/ACL 回读，追加锁内身份与授权复核。
- `apps/server/src/projects/prisma8-runtime-project-release-store.ts`：发布读、发布与内部回滚的受保护行锁接入固定例程；安全门禁保持。
- `scripts/docker-db-role-b4-native-routines.cases.mjs`：五项 Node 模拟事务专项，纳入 test:docker；三组现有原生仓储 Vitest 测试同步更新。
- OIDC 固定 Issuer 清理、真实宿主及持久化、实际并发与权限验收仍待完成；当前未切换部署身份。

### B4 持久化及集中验收候选

- `apps/server/src/database/prisma8-b4-oidc-cleanup.ts`：固定本机 Issuer 函数体、同语句绑定与零参数清理；`scripts/docker-db-role-restricted-writes.mjs` 共用定义。
- `scripts/docker-db-role-b4-arguments.mjs`：独立持久化、阶段状态及双连接夹具参数门禁。
- `scripts/docker-db-role-b4-installed-state.mjs`：双库独立事务、原 B3 隔离指纹恢复、阶段精确目录。
- `scripts/docker-db-role-b4-rehearsal.mjs` / `scripts/docker-db-role-keycloak-rehearsal.mjs`：保持回滚入口，独立持久化模式与提交后核验。
- `scripts/docker-db-role-b4-concurrency.mjs`：现有已审阅夹具的身份/授权共享锁与独立排他锁冲突探针，不提交业务数据。
- `scripts/docker-db-role-keycloak-schema-policy.mjs`：绑定实际维护镜像的 validate/manual 策略候选，不执行迁移。
- `apps/server/prisma8-fresh-install.mjs`：上述本机宿主入口；`docs/plans/b4-concentrated-acceptance.md` 为集中验收清单和独立审批顺序。当前完整真实验收未完成。

### 2026-11-28 · E-182 控制函数 ACL 候选修复

- `scripts/docker-db-role-b4-preflight.mjs`：固定控制函数 ACL 查询表达式，安装前精确三项（OWNER/PUBLIC/SCADA_RUNTIME），原所有者及授权属性绑定前置证据和指纹。
- `scripts/docker-db-role-b4-rehearsal.mjs`：计划版本 3，共 93 条固定目录语句；在未授权专用角色核验后首条新增本库固定 PUBLIC EXECUTE 撤销（RESTRICT），旧 S 作废。
- `scripts/docker-db-role-b4-permission-review.mjs`：安装后精确两项 ACL（OWNER/SCADA_RUNTIME）和原五角色有效权限矩阵；回滚独立原始前置与持久化独立后置保留。真实复验待执行。

### 2026-11-28 · B4.5 专用夹具生命周期

- scripts/docker-db-role-b4-lock-fixture.mjs：固定十二表空基线与九行精确夹具、预检/创建/清理编排、Core 快照端口、本机恢复清单、提交/回滚及独立复验；不新增生产授权。
- scripts/docker-db-role-b4-lock-fixture.cases.mjs：12 项模拟事务及本机临时文件专项，纳入 test:docker。
- scripts/docker-db-role-b4-arguments.mjs、apps/server/prisma8-fresh-install.mjs：新增三种严格确认动作，复用双库安装状态与原生宿主边界；真实 Core 从服务端既有工作区依赖加载。真实写入与清理尚待维护者单独验收，不改变原并发探针或安装入口。

### B4.5b-1 独立恢复宿主预检

- `scripts/docker-db-role-b4-restore-host.mjs`：只接受实际完整容器 ID；从 Docker inspect 的真实挂载读取原库与恢复库卷名，核对本机引擎、停机状态、镜像、网络、独立卷及卷独占引用；两次一致性复核，有限脱敏报告，无 SQL 或容器启停。
- `scripts/docker-db-role-b4-restore-host.cases.mjs`：8 项离线正反向回归，加入根 `test:docker`；根命令 `docker:db:role:b4:restore:host` 单独执行宿主预检，不是数据库准入。
- `scripts/docker-db-role-b4-restore-host.mjs`：只接受实际完整容器 ID，从 Docker inspect 的真实挂载中读取原库与恢复库卷名，并核验恢复卷独占引用；仅为宿主元数据只读检查，不创建/启动容器或连接数据库。

### B4.5b-1 独立恢复逻辑目录对照

- `scripts/docker-db-role-b4-restore-compare.mjs`：根命令 `docker:db:role:b4:restore:compare`，固定本机引擎、容器身份、Git 提交、宿主指纹及原双库六项指纹，原库只读、独立恢复实例临时启停、两库结构与全局角色导出摘要，有限脱敏差异计数及独立后置复核。原始摘要不一致始终拒绝，不修改数据库或执行导出 SQL。
- `scripts/docker-db-role-b4-restore-compare.cases.mjs`：新增八项 Node 测试，纳入根 `test:docker`。真实恢复库完整目录及业务授权仍未验收。

### B4.5b-1 定向目录差异证据

- `scripts/docker-db-role-b4-restore-difference.mjs`：固定脱敏行差异描述及只读目录证据查询；识别 pg_dump 对象头、实际 COMMENT ON、角色动作、已知初始化身份、非 pg_ 角色属性及相关计数、pg_control_system() 所有者和 ACL。仅诊断，不改变摘要验收。
- `scripts/docker-db-role-b4-restore-compare.mjs`：在既有 SCADA 或 Globals 不匹配时追加两侧固定只读查询，保留原三类摘要及停机、宿主、原库后置复核。无自动修复。
- 两组 `*.cases.mjs` 共 16 项 Node 回归，新增差异测试纳入 `test:docker`。

### B4.5b-1 同名初始化恢复准备

- `scripts/docker-db-role-b4-restore-bootstrap.mjs`：纯函数 `prepareSameBootstrapGlobals`，供后续受控新恢复编排使用；可信源新全局导出按固定历史比较键投影核对完整摘要，实际随机键保留，仅省略唯一已初始化的固定角色 CREATE ROLE；异常失败关闭，无 SQL 执行、文件写入、网络、Docker 或 CLI。
- `scripts/docker-db-role-b4-restore-bootstrap.cases.mjs`：6 项合成导出 Node 回归，纳入根 `test:docker`。实际目标 bootstrap、宿主、独立事务及恢复编排仍待实现与专项批准。

### B4.5b-1 同名初始化新实例恢复执行

- `scripts/docker-db-role-b4-restore-rebuild.mjs`：根入口 `docker:db:role:b4:restore:rebuild`，明确授权参数、真实 Git/原库/旧恢复宿主及六指纹/三摘要、源模板属性、内存新导出及摘要、随机新容器/卷，目标身份和初始化核验、仅目标恢复写入、定向目录对照、独立停机与后置复核；不复用原/旧资源，不自动重试或删除。
- `scripts/docker-db-role-b4-restore-rebuild.cases.mjs`：8 项编排模拟回归，注册根 test:docker。既有 `scripts/docker-db-role-b4-restore-host.mjs` 增加仅内部调用的 created/running 阶段核验；原 CLI 仍固定 exited，原指纹算法不变；宿主 cases 增加一项回归。真实 PostgreSQL 与完整权限契约待验收。

### B4.5b-1 初始目录差异只读诊断

- `scripts/docker-db-role-b4-restore-initial-diagnose.mjs`：根入口 `docker:db:role:b4:restore:diagnose`，针对已创建且停止的新目标固定 14 字段与默认展开 ACL 比较；复用宿主门禁、原库六指纹、独立只读查询与停机复核。不含恢复执行或创建/删除资源路径。
- `scripts/docker-db-role-b4-restore-initial-diagnose.cases.mjs`：7 项 Node 回归，纳入根 test:docker；诊断成功不等同严格恢复契约通过。

### B4.5b-1 已创建目标的同名初始化续作

- `scripts/docker-db-role-b4-restore-initial-acl.mjs`：纯函数 `buildInitialAclRepair`，仅接受实测三初始库 owner-only 与默认 ACL 差异和固定集群身份，生成前后事务门禁与两条目标 PUBLIC 撤权语句，不直接执行。
- `scripts/docker-db-role-b4-restore-rebuild.mjs`：新增明确续作模式（根 `docker:db:role:b4:restore:resume`），禁止创建资源，固定已有新目标停止宿主指纹及原创建标签，严格 ACL 修复后复用原恢复流程。原创建模式仍保留。
- 既有 `docker-db-role-b4-restore-rebuild.cases.mjs` 增六项回归，共 14 项；根 test:docker 已包含该文件。

### B4.5b-1 已恢复目标的权限目录只读核验

- `scripts/docker-db-role-b4-restore-contract.mjs`：只读查询计划/整批事务复验、物理身份与维护锁门禁、Keycloak 逻辑对象图和既有双库权限契约组合检查。目标独立生成指纹；不执行 DDL/DML、登录准入或跨库原子快照。
- `scripts/docker-db-role-b4-restore-compare.mjs`：新增 `docker:db:role:b4:restore:contract` 显式模式；三容器、两宿主指纹、原六指纹与三个历史摘要门禁，仅启停已恢复目标，停机与原/旧后置复核通过才报告权限目录成功。
- `scripts/docker-db-role-keycloak-plan.mjs`：新增 `readKeycloakInstalledPlanCandidate`，由已安装真实目录生成既有所有权候选；原审批指纹不改写。
- 对应三个 `.cases.mjs` 更新回归，新增契约模块用例注册根 `test:docker`。真实权限目录验收仍需 Windows 运行。

### B4.5b-1 Keycloak 恢复对象图差异诊断

- `scripts/docker-db-role-b4-restore-contract.mjs`：E-192 在原严格逻辑图不匹配时分别复验两侧 Keycloak 查询计划，再通过既有失败消息输出六类对象数量、完整图、名称及父依赖的脱敏多重集合差异计数。保持原指纹、SQL、严格拒绝和成功路径，不新增 CLI 或写入操作。
- `scripts/docker-db-role-b4-restore-contract.cases.mjs`：契约专项由 6 增至 9 项，新增 TOAST 数量、等数量名称与依赖差异、复验漂移及脱敏/拒绝断言。根 test:docker 已包含此文件。

### MVP 本机低权限业务连接

- `apps/server/src/database/prisma8-runtime-boundary.ts`：新增 local-business 传输类型、固定低权限账号及显式集群绑定，保留旧三种连接限制。
- `apps/server/src/database/docker-readonly-config.ts`：复用绑定解析，新增本机低权限模式校验与独立秘密文件读取。
- `apps/server/src/database/prisma8.service.ts`、`prisma8-read-transaction.ts`：启动及现有事务边界增加角色属性检查，不修改业务仓储 SQL。
- `apps/server/src/database/prisma8-database.module.ts`、`apps/server/src/main.ts`：接入显式本机低权限模式与启动失败关闭，复用原生 OIDC 业务根模块。
- 根 `.env.example`、`scripts/check-env-config.mjs`：新增默认关闭的 SCADA_DATABASE_RUNTIME_ENABLED；既有 `prisma8-provider.cases.mjs` 与 `docker-runtime-binding.cases.mjs` 补四项定向用例。

### MVP 独立运行角色凭据准备

- `scripts/docker-db-runtime-login.mjs`：两个独立随机凭据、固定秘密文件、不覆盖、固定角色 SCRAM 登录事务与独立连接只读核验；无授权扩展和服务切换。
- `scripts/docker-db-runtime-login.cases.mjs`：三项定向模拟测试，纳入现有 test:docker。
- `apps/server/prisma8-fresh-install.mjs`、`scripts/docker-db-role-b4-arguments.mjs`：根命令 `docker:db:runtime:prepare` 显式确认、固定实际集群、复用已安装双库目录；不进入默认启动或 ready 的真实操作链。新增参数用例待集中复验。

### MVP 低权限业务联调

- `apps/server/prisma8-business-smoke.mjs`：根命令 `docker:db:runtime:smoke`，使用真实构建产物和已授权活动测试主体，在同一低权限事务验证工程/版本/会话，主动回滚后独立核查残留。
- `deploy/docker/compose.business-keycloak.yaml`：仅覆盖 Keycloak 的独立数据库角色与正常 Schema 校验策略。
- `scripts/docker-stack.mjs`：新增根 `docker:keycloak:business` 显式启动动作，独立凭据和既有停止容器、本地镜像身份校验，不启动其他服务；默认演示仍不切换。

### MVP Docker 业务装配

- `apps/server/src/database/prisma8-runtime-boundary.ts`、`docker-readonly-config.ts`、`prisma8-database.module.ts`：docker-business 独立低权限传输及明确启动组合。
- `apps/server/src/config/oidc-startup.config.ts`、`main.ts`、`app.module.ts`、`health/docker-business-readiness.controller.ts`：正式业务 OIDC 根模块、固定公开 CA 与内部就绪。
- `deploy/docker/compose.business.yaml`、`nginx.business.conf`：替换原管理挂载，仅 HTTPS 开放现有 API；Realm 模板补充精确 Docker 回调，不改既有 Realm。
- `scripts/docker-stack.mjs`、`docker-web-https-smoke.mjs`：统一 docker:business:up/stop，复用旧 Docker 探针并区分演示与业务未登录契约。

### MVP Docker 业务联调入口

- `scripts/docker-business-host.mjs`：已验证根配置的 Docker 发布地址与管理端身份绑定目标解析，三项定向测试纳入 test:docker。
- `scripts/docker-stack.mjs`：共用实际 Docker 地址，独立身份维护入口复用严格本机数据库核验和运行角色绑定。
- `scripts/oidc-lab-identity.mjs`：docker:business:identity 复用既有预绑定与显式提交入口，增加实际集群参数，不改变运行角色授权。
- `scripts/test-project-browser-oidc.mjs`：docker:business:browser 复用原双端 Studio 验证；明确确认时额外执行一份专用工程的真实跨端 HTTP 版本往返。

### MVP · Docker 业务双端真实 Studio 编辑保存

- `scripts/docker-business-studio-save.mjs`：独立参数、唯一既有夹具、Core 契约摘要验证、单次工程追加 Fetch 守卫、正式图元库/保存 UI 探针及持久化内容断言。
- `scripts/docker-business-studio-save.cases.mjs`：七项 Node 定向模拟回归，接入根 `test:projects:oidc:config` 与既有 ready。
- `scripts/test-project-browser-oidc.mjs`：复用现有本机 Docker HTTPS、隔离浏览器、真实登录和显式载入入口；新增 `--verify-studio-save --confirm-lab adui_scada` 独立模式，默认只读与原新建夹具模式不变。详细安全边界见 [真实编辑保存验收](plans/docker-native-business-connection-review.md)。

### MVP · Docker 业务双主体授权与并发

- `scripts/test-oidc-dual-cas.mjs`：增加 Docker 宿主模式、原四版专用工程只读 SHA-256 与第二主体 404 检查、真实管理目标校验、独立专用工程授权前拒绝、事务前后集群与标记核验及原历史后置检查；复用原双浏览器 CAS、审计和连接回收。旧开发 Lab 模式保持原入口。
- `scripts/test-oidc-dual-cas.cases.mjs`：新增五项 Docker 定向回归，保留既有十六项；根 `test:oidc:dual:config` 与 ready 路径不变。
- 根 `docker:business:dual`：默认只读；仅显式 `--run-cas --confirm-lab adui_scada` 允许独立新测试工程及固定 ACL，详见 [业务联调](plans/docker-native-business-connection-review.md)。

- `docker:business:dual --verify-cross-tenant`：独立只读跨租户验收；`resolveDockerDualIdentity` 先核对第二主体跨端会话，再对不同租户强制禁写，原工程历史及两会话前后核对，禁止以跨租户通过替代同租户 CAS。

### MVP Docker 发布只读联调

- `scripts/test-oidc-release-preflight.mjs`：共享只读模式解析、Docker 原四版专用工程识别及历史复核；固定目标服务端预检，不允许额外写入参数。复用 `test-oidc-dual-cas.mjs` 既有四版历史函数，仅新增导出。
- `scripts/test-oidc-studio-release-preflight.mjs`：真实 Studio 发布预检按钮、模拟拒绝和本地保护复用 Docker 解析及原四版夹具；不改应用。
- `scripts/test-oidc-published-runtime-readonly.mjs`：Docker 只读模式使用实际存在的原四版工程验证独立发布读取 404，原开发 Lab 随机缺失工程模式保持。
- 根脚本：`docker:business:release:preflight`、`docker:business:release:studio`、`docker:business:published`，均禁止写入参数；三组既有配置专项仍进入 ready。

### V0.4 A2 · 共享只读采集契约候选

- `packages/core/src/gateway-acquisition.ts`：独立 v1 批次与样本类型、固定字段/稠密数组/UTF-8 文本预算/严格时间/质量校验、冻结结果及单会话映射和批次水位门禁。
- `packages/core/src/index.ts`：共享 Core 导出；不改 TagStore、Schema 或其既有导出。
- `packages/core/test/gateway-acquisition.test.ts`：27 项定向正常与安全负向场景，沿用根 Vitest glob，不新增依赖或脚本。

见 [ADR-0074](adr/0074-gateway-readonly-acquisition-contract.md)。A2 尚未创建 apps/gateway，不注册 HTTP 路由、机器身份、Tag 分发、真实设备、数据库写入、历史归档或正式发布。

### V0.4 A3 · 独立有限合成网关候选

- `apps/gateway/src/synthetic-driver.ts`：只读异步驱动端口、固定四类 Tag 目录、确定性采样及单次连接/关闭生命周期。
- `apps/gateway/src/synthetic-gateway.ts`：三批顺序采集，经共享 A2 契约验证后等待输出，最终关闭驱动。
- `apps/gateway/src/main.ts`：独立 CLI、随机实验会话、标准输出 SIMULATION 外层 NDJSON、固定错误与退出码。
- `apps/gateway/tsconfig.json`：继承共享 Node TSConfig；暂由根目录管理，不引入工作区清单。
- `apps/gateway/test/synthetic-gateway.cases.mjs`：14 项 Node 原生测试，含真实子进程启动、重启与拒绝。
- 根 `package.json`、`scripts/check-shared-config.mjs`：新增 lab:gateway/test:gateway/typecheck:gateway，后两项纳入 ready，纳入共享配置检查。

见 [ADR-0074](adr/0074-gateway-readonly-acquisition-contract.md)。本地合成进程不是常驻生产网关；没有网络监听、设备连接、真实机器身份、数据库或 UI 变更。

### V0.4 A4 · 有界合成调度及故障回归

- `apps/gateway/src/scheduled-gateway.ts`：一次性调度、每操作截止与宽限、串行采集、A2 固定映射门禁、新会话快照、有界重连、关闭与隔离诊断。
- `apps/gateway/src/main.ts`：有限默认入口及唯一可选持续参数、异步文件描述符输出、信号停止、有界隔离退出。
- `apps/gateway/test/scheduled-gateway.cases.mjs`：新增 17 项 Node 原生调度/故障/实际持续子进程回归；原 A3 14 项保留。
- 根 `package.json` 和 `scripts/check-shared-config.mjs`：新增持续入口、统一两份网关测试，既有 ready 链无需新增重复步骤。

仍由根目录管理，无工作区清单/锁文件/依赖变更。见 [ADR-0074](adr/0074-gateway-readonly-acquisition-contract.md)。

### V0.4 A5 · 本地私有接收与平台投影

- `packages/core/src/gateway-lab-catalog.ts`：共享四个实验 Tag 的目录；Core 根导出及原合成驱动兼容导出复用同一目录。
- `apps/server/src/gateway-lab/local-gateway-receiver.ts`：固定实验作用域、原始 NDJSON 字节/编码门禁、管道令牌撤销、A2 会话校验、平台 TagStore 投影、采样时间分离、失效及冻结订阅。
- `apps/server/src/gateway-lab/local-gateway-lab.module.ts`：隔离 NestJS 提供方，不自动启动、不注册控制器；同目录 module.spec.ts 为正式装配和销毁候选回归。
- `apps/server/scripts/lab-gateway-receiver.mjs`：实际固定子进程有限三批接收实验，期限与失败隔离。
- `apps/server/test/gateway-lab-receiver.cases.mjs`：17 项 Node 原生回归，包含实际子进程及 EOF 失效。
- 根 `package.json` 和 `scripts/check-shared-config.mjs`：新增 lab:gateway:receiver，test:gateway 先构建 Core 再执行三份 Node 测试；ready 原入口不变。

未新增依赖、工作区清单、锁文件、数据库操作、网络入口或现有 AppModule 导入。见 [ADR-0074](adr/0074-gateway-readonly-acquisition-contract.md)。

### V0.4 A6a · 持续监督与本地只读订阅

- `packages/core/src/gateway-lab-catalog.ts` / `index.ts`：共享固定实验作用域 GATEWAY_LAB_SCOPE，A5 接收器保留兼容导出。
- `apps/server/src/gateway-lab/local-gateway-supervisor.ts`：固定持续子进程、周期 freshness、退出确认、有界重启、撤销及停止。
- `apps/server/src/gateway-lab/local-gateway-http.ts`：固定回环 GET 快照/SSE、订阅上限、心跳、背压即断开及资源释放。
- `apps/server/src/gateway-lab/main.ts`：显式独立非生产 NestJS 实验启动候选，不导入默认业务模块。
- `apps/server/test/gateway-lab-supervisor.cases.mjs`：新增十项 Node 原生回归，含实际子进程及双回环 SSE。
- 根 `package.json` 和 `scripts/check-shared-config.mjs`：新增 lab:gateway:sse，test:gateway 增第四份测试定义；ready 原入口不变。

详见 [ADR-0074](adr/0074-gateway-readonly-acquisition-contract.md)。A6b 共享 Runtime、固定工程及 React/Vue 接入尚待开发。

### V0.4 A6b · 网关实验共享运行时与双端入口

- `packages/runtime/src/gateway-lab-runtime.ts`：固定来源、作用域、序列、采样时间与质量校验；独立只读运行状态、过期与释放。
- `packages/runtime/src/gateway-lab-document.ts`：固定四类 Tag 与 SVG 实验工程。
- `packages/runtime/src/tag-source.ts`：提取共用 SSE 传输生命周期，原两种模拟数据源路径保持。
- `apps/web-react/src/runtime/GatewayLabPage.tsx` 与 `apps/web-vue/src/runtime/GatewayLabPage.vue`：独立实验显示与挂载/卸载。
- `scripts/gateway-lab-dev-proxy.mjs`：仅实验开发模式固定回环同源代理。
- `packages/runtime/test/gateway-lab-runtime.cases.mjs`：原生回归；`scripts/test-runtime-sse-browser.mjs` 的 --gateway-lab 模式复用真实 TCP 故障代理，待实际双端验收。

### V0.4 A7 · 正式发布安全准入评审

[网关发布安全准入评审](GATEWAY_RELEASE_ADMISSION_REVIEW.md) 记录固定正式 gate（project-release-safety-gate.ts）、原生发布/内部回滚仓储（prisma8-runtime-project-release-store.ts）、工程 HTTP 权限及异常映射、PublishedRuntime 静态读取与隔离 gateway-lab 的实际路径和已有回归位置。A7 仅文档，不新增代码入口或依赖；11 个生产证据维度和 A8 集中验收矩阵待对应实测。

### V0.4 A8 · 代理声明及集合快照修复

- `scripts/gateway-lab-dev-proxy.d.mts`：与现有 MJS 同名的严格类型声明，复用两端 Vite 导入，固定本机代理配置及 ClientRequest 回调。
- `apps/server/src/gateway-lab/local-gateway-receiver.ts`、`local-gateway-http.ts`：具名集合快照，保持通知和关闭语义；详见 [VALIDATION](VALIDATION.md) 中 A8 Windows 实测与 E-201。

### V0.4 A8 · 网关实验根模块隔离回归

- `apps/server/test/app.e2e-spec.ts`：默认 AppModule 对 `/gateway-lab/tags`、`/gateway-lab/events` 不注册 GET/HEAD/POST 实验入口。
- `apps/server/test/oidc-module-bootstrap.e2e-spec.ts`：OIDC 业务根模块同样不装配隔离网关实验入口；新增两项 E2E 候选，待 `test:e2e:server` 实际复验。实验服务只由独立 `apps/server/src/gateway-lab/main.ts` 装配 LocalGatewayLabModule 和 LocalGatewayHttp。

## 2026-12-03 · A9-04 Gateway 运行器候选

- apps/gateway/src/readonly-driver.ts：协议无关的只读 connect / read / close 端口。
- apps/gateway/src/adapter-registry.ts：固定 synthetic 与 OPC UA local / docker 静态适配器装配；严格校验配置，不加载动态模块。
- apps/gateway/src/acquisition-runner.ts：单来源运行器，负责独立会话、快照/增量、取消、超时、有限重试、串行输出、关闭确认与隔离。
- apps/gateway/src/acquisition-host.ts：固定来源主机，最多 16 个来源并按并发预算运行；每个来源拥有独立运行器，不共享会话水位或重试预算。
- apps/gateway/src/scheduled-gateway.ts：A8 ScheduledGateway 兼容包装，保留 SIMULATION 记录和既有调用接口。
- apps/gateway/src/opcua-lab-main.ts：Docker OPC UA 实验通过静态 Registry 和 AcquisitionHost 运行，保留 18 批/72 样本证据协议。
- apps/gateway/test/acquisition-runner.cases.mjs、acquisition-host.cases.mjs、adapter-registry.cases.mjs：新增运行器、来源隔离、资源上限、失败隔离和静态配置测试。
- scripts/docker-opcua-lab.cases.mjs：静态断言更新为 Host / Registry 装配；实际 Docker 证据格式保持不变。

A9-04 候选不新增 Core、Runtime、NestJS 或数据库接口；Windows 和 Docker 复验尚待执行。

## 2026-12-03 · A9-05 Modbus TCP 候选入口

| 路径                                      | 职责                                                               |
| ----------------------------------------- | ------------------------------------------------------------------ |
| apps/gateway/src/drivers/modbus/          | 固定 Unit ID、local/docker 端点、FC01–FC04 只读读取、质量/量程映射 |
| apps/gateway/src/modbus-lab-main.ts       | Docker 专用 18 批/72 样本采集证据入口                              |
| apps/gateway/test/modbus-driver.cases.mjs | Driver 本机 TCP、质量码、取消与关闭测试                            |
| apps/modbus-simulator/src/                | 独立 Modbus ServerTCP 与确定性六步模拟帧                           |
| apps/modbus-simulator/test/               | 模拟帧与真实协议读写拒绝测试                                       |
| scripts/docker-modbus-lab.mjs             | 复用本机 Docker Desktop 白名单的独立实验 Runner                    |
| deploy/docker/compose.modbus-lab.yaml     | 无宿主端口/卷的 internal 双容器网络                                |
| deploy/docker/Dockerfile.modbus-lab       | 固定摘要 Node 镜像与最小运行目标                                   |

以上均为 A9-05 候选实现，未通过 Windows/Docker 验收前不得视为生产能力。

## 2026-12-05 · A9-06a MQTT 候选入口

A9-05 本机 Modbus 验收通过。新增 [ADR-0079](adr/0079-mqtt-readonly-adapter-poc.md)，根 Catalog、apps/gateway/package.json 与 apps/mqtt-simulator/package.json 声明 mqtt@5.17.0；发布端工作区仅有 Manifest，尚无运行入口。正式锁文件与安装待完成。

## 2026-12-05 · A9-06b1 MQTT 独立模拟发布与 Broker 候选

- `apps/mqtt-simulator/src/fixture.mjs`：固定 Topic、六步完整遥测帧、实验连接配置。
- `apps/mqtt-simulator/src/publisher.mjs`、`publisher-main.mjs`：独立 MQTT 5 串行 QoS 1 发布生命周期及固定 secret 入口。
- `deploy/docker/Dockerfile.mqtt-broker-lab`、`deploy/docker/mqtt-broker/`：固定摘要、非 root、密码插件、ACL、资源门限、tmpfs 启动约束。
- `apps/mqtt-simulator/test/fixture.cases.mjs`：四项无网络模拟与静态配置测试；根 `test:mqtt:fixture` 并入 ready 与共享配置检查。

本批为 A9-06b1 候选，不是 MQTT 真实协议验收。Broker 镜像安全扫描/风险处置、实际启动、MQTT 5 发布订阅、ACL 拒绝和三容器编排均未执行；不接入生产，不修改 main、不连接真实设备、不开放设备写入或可信上行。

### A9-06b1 · E-217 生命周期修正

- `apps/mqtt-simulator/src/publisher.mjs`：固定实验连接装配与会话委托，原公开入口保持不变。
- `apps/mqtt-simulator/src/publisher-session.mjs`：串行发布、有界关闭、异常汇总及监听清理的内部实现。
- `apps/mqtt-simulator/test/publisher.cases.mjs`：八项事件与 Promise 替身生命周期回归；根 `test:mqtt:publisher` 接入 ready 和共享配置检查。

### A9-06b2a · 镜像审核候选

- `scripts/docker-mqtt-image-review.mjs`：复用本机 Docker 预检，固定索引/平台摘要校验及显式 Docker Scout 只读扫描，保留漏洞退出码 2，不启动容器。
- `scripts/docker-mqtt-image-review.cases.mjs`：八项替身回归；`test:mqtt:image` 纳入 ready；`docker:mqtt:image:review` 仅维护者显式执行。

A9-06b1 已由维护者 Windows 复验关闭：模拟帧 4/4、发布生命周期 8/8、Vite+ 488 个受检文件零警告错误、中文 520 文件、文档 107 份及 Git 差异检查通过。PR #271 验收 HEAD e07a8ad2，授权 Squash 合入多协议分支 4ae4e2ca，合并树一致；E-217 关闭。A9-06b2a 仅准备固定镜像审核，未执行真实镜像扫描或启动。

### A9-06c1 · MQTT 接收候选

- `apps/gateway/src/drivers/mqtt/mqtt-lab-frame.ts`：固定实验消息元数据、载荷、Tag 与单连接序号门禁；无 SDK 或网络调用。
- `apps/gateway/test/mqtt-lab-frame.cases.mjs`：与现有模拟帧对照及负向、水位、实例隔离测试；`test:mqtt:frame` 接入 ready 与共享配置。
- [实验镜像风险评审](MQTT_LAB_IMAGE_RISK_REVIEW.md)、[工业协议接入路线](GATEWAY_PROTOCOL_ROADMAP.md)：真实扫描证据、隔离边界和后续协议候选。

未注册完整 MQTT Driver，不改变镜像或既有协议。

### A9-06c2 · MQTT 接收驱动候选

- `apps/gateway/src/drivers/mqtt/mqtt-lab-receive-driver.ts`：只读生命周期适配、传输端口、有限 FIFO、年龄与异常隔离。
- `apps/gateway/test/mqtt-lab-receive-driver.cases.mjs`：12 项真实 Node 原生回归，使用传输替身与现有模拟发布 fixture。
- `test:mqtt:receive`：接入 ready 与共享配置检查。

真实 MQTT.js SDK 传输、静态 Registry 装配及实际协议验收尚待实现。

### A9-06c3 · MQTT.js 订阅传输与静态装配候选

- `apps/gateway/src/drivers/mqtt/mqtt-lab-subscription.ts`：内部固定 MQTT 5 SDK 订阅传输、连接确认、SUBACK、单次会话及 TCP 关闭确认。
- `apps/gateway/src/drivers/mqtt/mqtt-lab-driver.ts`：SDK 与既有接收驱动的只读装配工厂。
- `apps/gateway/src/adapter-registry.ts`：新增固定 MQTT local/docker profile，受控调用另传实验口令。
- `apps/gateway/test/mqtt-lab-subscription.cases.mjs`：七项 SDK 替身与 Socket 对象测试；`test:mqtt:subscription` 纳入 ready 及共享配置检查。
- `apps/gateway/test/adapter-registry.cases.mjs`：补充 MQTT 注册表配置拒绝与实例隔离。
- `apps/mqtt-simulator/src/fixture.mjs` 与 fixture 测试：显式禁用 SDK SOCKS 环境代理。

实际 MQTT 通信、ACL 和三容器运行待 A9-06d，不扩大生产准入。

### A9-06d1 · MQTT 实验采集与证据门禁

- `apps/gateway/src/drivers/mqtt/mqtt-lab-frame.ts`：导出固定不可变 MQTT_LAB_TAG_IDS，复用既有帧校验。
- `apps/gateway/src/drivers/mqtt/mqtt-lab-catalog.ts`：固定四 Tag 目录，不推断物理单位。
- `apps/gateway/src/drivers/mqtt/mqtt-lab-evidence.ts`：逐批核对固定六步周期、单会话、连续快照/增量、18 批/72 样本和实际运行结果。
- `apps/gateway/src/mqtt-lab-main.ts`：单来源共享 Host、固定 docker profile 与 secret 文件、独立 SIMULATION/MQTT JSON 输出入口。
- `apps/gateway/test/mqtt-lab-evidence.cases.mjs`：8 项证据、目录及共享运行器传输替身测试；`test:mqtt:evidence` 纳入 ready。

本入口尚未加入 Docker 运行编排，真实协议与 ACL 待独立验收。

### A9-06d2a · 外部采集日志复核及实验 ACL 探针

- `scripts/docker-mqtt-evidence.mjs`：独立使用固定发布端夹具复算十八批、七十二样本及唯一末尾汇总；严格限制字节、字段、会话、序号和六步周期。
- `scripts/docker-mqtt-evidence.cases.mjs`：6 项外部日志验证回归，`test:mqtt:logs` 纳入 ready。
- `apps/mqtt-simulator/src/acl-probe.mjs`：独立固定实验 SDK 探针，匿名及错误口令拒绝、固定 Topic 读写角色、越权 PUBACK、同次授权交付及零越权观察、关闭双确认；工厂与两个独立实验口令由后续受控入口传入。
- `apps/mqtt-simulator/test/acl-probe.cases.mjs`：7 项 SDK 替身与 Socket 对象生命周期测试，`test:mqtt:acl:probe` 纳入 ready。

不新增真实 Broker 自动启动入口，不开放生产 Gateway Publish，真实协议、容器及 ACL 尚待独立验收。

### A9-06d2b · MQTT 实验编排及 ACL SDK 入口

- `deploy/docker/Dockerfile.mqtt-lab`：固定工具链、独立 publisher/acl-probe/gateway 镜像目标。
- `deploy/docker/compose.mqtt-lab.yaml`、`deploy/docker/mqtt-lab.env`：独立 internal 网络、角色秘密文件、两阶段 profile、未获准 Broker 固定拒绝入口，无默认启动。
- `apps/mqtt-simulator/src/acl-probe-main.mjs`：真实 MQTT.js SDK 固定入口，单条脱敏 ACL 证据输出。
- `scripts/docker-mqtt-evidence.mjs` 及对应测试：增加独立 ACL 汇总验证，累计 9 项。
- `scripts/docker-mqtt-lab-config.cases.mjs`：6 项编排静态测试，test:mqtt:docker:config 纳入 ready。

受控本机 Runner、实际 Compose/inspect、秘密回收和真实 Broker 验收仍待后续。

### A9-06d2c1 · MQTT 本机只读预检

- `scripts/docker-mqtt-lab-preflight.mjs`：复用受控本机 Docker 连接预检，固定项目标签残留查询、规范化配置验证和拒绝启动门禁，不修改资源。
- `scripts/docker-mqtt-lab-preflight.cases.mjs`：8 项命令及配置替身回归，纳入 ready。
- `deploy/docker/mqtt-lab.preflight.env`：仅用于 config 的两个非秘密占位路径。
- `docker:mqtt:lab:preflight`：维护者单独运行的只读本机预检；不进入 ready，不等于启动授权。

实际容器 inspect、秘密生成/回收、分阶段执行及清理待后续。

### A9-06d2c2 · MQTT 实验会话核心

- `scripts/docker-mqtt-lab-session.mjs`：一次性角色秘密文件租约及独立实验会话顺序，调用现有外部日志验证器；仅提供注入执行端口的内部函数，不接通真实 Docker 启动。
- `scripts/docker-mqtt-lab-session.cases.mjs`：10 项实际临时文件与执行端口替身回归，`test:mqtt:docker:session` 纳入 ready。

后续真实 Docker 执行端口须按独立准入、实际容器身份和资源边界提供证据，不增加生产启动入口。

### 2026-12-05 · A9-06d2c2 Docker 运行时身份核验候选

- `scripts/docker-mqtt-lab-runtime.mjs`：独立运行时身份、inspect、退出、日志、停止和精确资源清理命令层；复用现有本机 Docker Runner，暂不接通真实创建或启动。
- `scripts/docker-mqtt-lab-runtime.cases.mjs`：12 项无 Docker 命令替身回归；`test:mqtt:docker:runtime` 纳入 ready。

### A9-06d2c2 · 停止态资源准备

- `scripts/docker-mqtt-lab-prepare.mjs`：独立随机 Compose 项目、仅本地镜像停止态创建、实际归属发现、部分创建回收与临时路径配置回收；仅内部候选端口。
- `scripts/docker-mqtt-lab-prepare.cases.mjs`：7 项 Node 原生替身测试，`test:mqtt:docker:prepare` 纳入 ready。
- `scripts/docker-mqtt-lab-preflight.mjs`：保留固定占位预检，同时严格核验独立项目和本次秘密文件路径；新增两项规范化模型测试候选。

### MQTT 停止态验收入口

- `scripts/docker-mqtt-lab-stopped.mjs`：仅允许显式停止态确认，装配已有停止态准备与回收；不创建真实凭据、不启动容器。
- `scripts/docker-mqtt-lab-stopped.cases.mjs`：五项替身回归，`test:mqtt:docker:stopped` 纳入 ready。
- `scripts/docker-mqtt-lab-session.mjs`：共享角色文件租约，新增固定非法口令占位租约；完整会话仍使用独立随机口令。

### MQTT Windows NTFS 占位权限专项

- `scripts/docker-mqtt-lab-ntfs.mjs`：固定 Windows PowerShell 5.1 子进程，检查本机 NTFS、目录受保护 DACL 与两个角色空文件继承 ACL，独立占位验收入口，不连接 Docker。
- `scripts/docker-mqtt-lab-ntfs.cases.mjs`：8 项回归，包含实际文件租约的先核验后写入与失败回收；test:mqtt:docker:ntfs 纳入 ready。
- `scripts/docker-mqtt-lab-session.mjs`：共享租约增加可选占位权限核验端口；原真实随机口令路径尚未接入 Windows ACL，不作为实际启动许可。

### MQTT 受保护随机凭据租约

- `scripts/docker-mqtt-lab-ntfs-guard.mjs`：提取已验收的固定 Windows ACL 保护器，不包含 CLI 或 Docker 调用；原 ntfs 入口兼容导出。
- `scripts/docker-mqtt-lab-session.mjs`：Windows 默认随机凭据强制权限 guard，双空文件完整权限核验后才写入；先关闭句柄再回收；测试工厂注入不得进入真实 Docker 装配。
- `scripts/docker-mqtt-lab-secrets.mjs`：独立 Windows 随机凭据显式验收，仅格式、角色独立性和回收汇总；`scripts/docker-mqtt-lab-secrets.cases.mjs`：6 项回归，纳入 ready。

### 2026-12-05 · A9-06d2c2 Windows 随机凭据验收关闭与容器挂载读取候选

- `scripts/docker-mqtt-lab-mount.mjs`：独立本机 Windows 容器挂载读取探针；四角色、六份文件读取、固定客户端镜像 ID、无网络、隔离核验、精确回收，不运行 Broker。
- `scripts/docker-mqtt-lab-mount.cases.mjs`：9 项 Node 回归，含实际文件读取子进程；`test:mqtt:docker:mount` 纳入 ready。
- `docker:mqtt:lab:mount`：独立真实 Docker 入口，必须显式确认，不纳入 ready。

### 2026-12-05 · A9-06d2c2 容器挂载实机关闭与 Broker 独立准入核查

- `scripts/docker-mqtt-lab-admission.mjs`：独立 Windows 本地 Broker Image ID 核查、固定阻断汇总及无参数拒绝函数，不接通启动。
- `scripts/docker-mqtt-lab-admission.cases.mjs`：7 项 Node 原生回归；`test:mqtt:docker:admission` 纳入 ready。
- `docker:mqtt:lab:admission`：独立真实只读核查，须显式确认；成功取得身份仍退出 2，禁止启动。

### 2026-12-05 · 非生产风险接受实机关闭与镜像来源及许可证集中取证

- `scripts/docker-mqtt-lab-evidence.mjs`：固定本地镜像来源层及 SPDX 许可证信息的独立只读取证，不启动 Broker。
- `scripts/docker-mqtt-lab-evidence.cases.mjs`：四项 Node 原生命令替身回归；`test:mqtt:docker:source` 纳入 ready，实际入口 `docker:mqtt:lab:source` 单独执行。

### 2026-12-05 · 来源取证关闭及真实 MQTT 单次隔离会话候选

- `scripts/docker-mqtt-lab-live.mjs`：固定镜像单次真实实验装配、三个配置文件 SHA-256 核验、ACL 后采集及精确回收。
- `scripts/docker-mqtt-lab-live.cases.mjs`：五项 Node 装配替身测试，纳入 ready；`docker:mqtt:lab:run` 独立执行。
- 原 admission、preflight、prepare、runtime 复用固定镜像与受控入口，普通停止态仍拒绝启动。

### 2026-12-05 · A9-06d3 真实 MQTT 联调通过与 A9-06e 联合采集候选

- `apps/gateway/src/multiprotocol-lab.ts`：固定三来源装配、独立有界采集证据与联合汇总。
- `apps/gateway/src/multiprotocol-lab-main.ts`：后续受控 Linux Docker 联合实验入口候选，复用 Registry/Host；尚未接通联合 Docker 编排。
- `apps/gateway/test/multiprotocol-lab.cases.mjs`：8 项替身与实际共享 Host 回归，纳入 `test:gateway` 及共享配置检查。
- `scripts/docker-mqtt-lab-prepare.mjs`：E-223 删除可选参数冗余默认值，行为不变。

### 2026-12-05 · A9-06e2 三协议联合隔离编排候选

- `deploy/docker/compose.multiprotocol-lab.yaml`：六角色、三个 internal 网络、单联合 Gateway、固定拒绝入口及角色秘密映射。
- `deploy/docker/multiprotocol-lab.preflight.env`：两个只读配置占位路径。
- `deploy/docker/Dockerfile.mqtt-lab`：新增 `multiprotocol-gateway` 目标，继承 gateway，构建须显式指定目标。
- `scripts/docker-multiprotocol-lab-preflight.mjs`：实际只读配置及六镜像身份核查；同名 `.cases.mjs`：10 项 Node 回归，纳入 ready。

## 2026-12-05 · A9-06e2a 实际只读预检通过与 A9-06e2b 停止态候选

- `scripts/docker-multiprotocol-lab-stopped.mjs`：联合停止态准备、隔离配置及实际资源身份核验、占位与精确回收，不启动容器。
- `scripts/docker-multiprotocol-lab-stopped.cases.mjs`：九项 Node 替身回归，纳入 `test:multiprotocol:docker:stopped` 与 ready。
- `docker:multiprotocol:lab:stopped`：独立显式确认的本机停止态入口，正式实机验收待完成。

## 2026-12-05 · A9-06e2 验收关闭与 A9-06e3a 联合 ACL 单次实验候选

- `scripts/docker-multiprotocol-lab-stopped.mjs`：保留停止态入口，新增内部固定 ACL 单次执行、运行角色和网络成员复核及精确回收；只有独立 ACL 装配才能启用固定两角色。
- `scripts/docker-multiprotocol-lab-stopped.cases.mjs`：原九项及新增九项 ACL 替身，继续使用 `test:multiprotocol:docker:stopped`。
- `scripts/docker-multiprotocol-lab-acl.mjs`：独立 Windows 显式确认、真实 NTFS 凭据及 ACL 单次入口 `docker:multiprotocol:lab:acl`。
- `scripts/docker-mqtt-lab-live.mjs`：导出既有证据文件租约及三份 Broker 配置校验函数，原 MQTT 行为不变。

## 2026-12-05 · A9-06e3a 实机验收关闭与 A9-06e3b 联合采集候选

- `scripts/docker-multiprotocol-lab-run.mjs`：独立真实联合采集入口，固定 Windows 显式确认。
- `scripts/docker-multiprotocol-lab-stopped.mjs`：共用停止态、ACL、联合采集固定阶段及资源回收；同会话 ACL 后才开放采集角色。
- `scripts/docker-multiprotocol-evidence.mjs`：严格复核三协议原始日志及联合汇总，复用单协议证据校验。
- `scripts/docker-multiprotocol-evidence-fixture.mjs`：联合证据测试夹具。
- `scripts/docker-multiprotocol-evidence.cases.mjs`：八项外部证据替身；联合生命周期候选累计 24 项。

## 2026-12-05 · A9-06e3b E-224 关闭与 E-225 证据通道隔离候选

- `apps/gateway/src/multiprotocol-lab-entry.sh`：联合 Gateway 固定 Linux 启动参数、POSIX 文件描述符隔离和 exec 信号/退出码语义。
- `apps/gateway/src/multiprotocol-lab-main.ts`：经 fd 3 输出结构化证据；普通 stdout/stderr 为诊断流。
- `deploy/docker/Dockerfile.mqtt-lab`、联合预检/生命周期脚本及测试：新固定镜像入口、非 TTY 容器身份核验和旧入口拒绝；其他协议镜像不变。

## 2026-12-07 · A9-06e3b 实机验收关闭与 A9-06e3c1 独立连接故障证据候选

- `apps/gateway/src/multiprotocol-lab.ts`：正常 58 行输出保持，新增内部预期连接故障来源和独立 39 行故障记录。
- `scripts/docker-multiprotocol-evidence.mjs`：共用健康来源逐批校验及独立连接故障契约复核。
- `apps/gateway/test/multiprotocol-lab.cases.mjs` 与 `scripts/docker-multiprotocol-evidence.cases.mjs`：候选累计 12 项、16 项；原测试命令不变，未开放故障实机入口。

## 2026-12-07 · A9-06e3c1 验收关闭与 A9-06e3c2 连接故障会话候选

维护者 Windows 从 f05fd92e 快进至 622df4e0：Gateway 联合装配 12/12（291.1659ms）、外部证据 16/16（224.5747ms），累计 28/28，零失败、取消、跳过。Core 构建、Gateway 类型、中文 577 文件、Vite+ 725 个格式文件及 542 个受检文件零警告错误、109 份 Markdown、Git 差异通过。七文件格式提交 b9a8a020b95ef10c186dad374e6d372ac743413f 已推送并核实。A9-06e3c1 按增量证据关闭，不代表真实故障注入已通过。

- `scripts/docker-multiprotocol-lab-fault.mjs`：独立固定故障入口。
- `scripts/docker-multiprotocol-lab-stopped.mjs`：同会话 ACL、指定角色停止与退出、独立故障证据及精确回收。
- `apps/gateway/src/multiprotocol-lab-entry.sh`、`multiprotocol-lab-main.ts`：固定四种确认参数、故障 fd 3 输出和退出语义。
- 联合预检及生命周期 `.cases.mjs`：静态入口更新与四项候选回归；证据测试夹具复用。
- `scripts/check-shared-config.mjs`：独立故障实际入口与 ready 隔离门禁。

## 2026-12-07 · A9-06e3c2 实机关闭与 A9-06e3c3a 中途读故障证据候选

维护者 Windows 从 b9a8a020 快进至 37bc8299：联合预检 11/11、生命周期 30/30、外部证据 16/16，累计 57/57，零失败、取消、跳过；Core 构建、Gateway 类型、共享配置 11 个 TSConfig 消费端、中文 578 文件、Vite+ 726 个格式文件/543 个受检文件零警告错误、Markdown 109 份、Git 差异检查通过。四文件格式提交 d6e433189d89eed524ade137fc0633393ff68b2b 已推送并核对远端。固定目标联合 Gateway 镜像实际重新构建成功（22/22，59.7 秒），其余镜像复用。OPC UA、Modbus TCP、MQTT 三次连接故障实验分别返回 MULTIPROTOCOL_CONNECT_FAULT_PASS，宿主退出 0、Gateway 退出 1、故障来源 CONNECT_FAILED 且零批，其余两来源各 18 批/72 样本；每次 36 批/144 样本/8 Tag/2 会话，同次 ACL、探针移除、运行时隔离及转发、故障服务正常停止、资源/秘密回收均确认。MQTT 发布端未启动、退出码 null。A9-06e3c2 与 E-226 的正式配置检查待复验项按证据关闭；未独立重跑 E-226 非法配置变体，不将配置正常通过等同于新的负向测试。

- `apps/gateway/src/multiprotocol-lab.ts`：内部显式 READ_FAILURE 场景与部分来源证据。
- `scripts/docker-opcua-lab.mjs`、`scripts/docker-modbus-lab.mjs`、`scripts/docker-mqtt-evidence.mjs`：复用原单协议规则，增加独立前缀校验入口。
- `scripts/docker-multiprotocol-evidence.mjs`：独立中途读故障联合复核。
- `apps/gateway/test/multiprotocol-lab.cases.mjs`、`scripts/docker-multiprotocol-evidence.cases.mjs`：累计 16 与 21 项候选回归；真实中途断线 CLI 未接通。

## 2026-12-07 · A9-06e3c3a 验收关闭与 A9-06e3c3b1 运行中时序证据候选

维护者 Windows 从 d6e43318 快进至 ff73ca18：Gateway 联合装配 16/16（184.1727ms）、联合外部证据 21/21（184.1798ms）、MQTT 外部证据 9/9（78.6775ms），累计 46/46，零失败、取消、跳过；Core 构建、Gateway 正式 TypeScript、中文 578 个文件、Vite+ 726 个格式文件及 543 个受检文件零警告/Lint/类型错误、Markdown 109 份和 Git 差异检查通过。两文件纯格式提交 ecce8dc1048c3be368c3d30f12404fc543e0b82f 已推送并核对远端。A9-06e3c3a 正式验收关闭；本轮无真实中途断线实验。

- `apps/gateway/src/multiprotocol-lab-progress.ts`：有限串行实时证据写入器。
- `apps/gateway/src/multiprotocol-lab-main.ts`、`multiprotocol-lab-entry.sh`：内部固定读故障参数、SIGUSR2 单次通知、实时及独立终态分流。
- `scripts/docker-multiprotocol-progress.mjs`：独立动作前前缀及动作后时序证据复核。
- `apps/gateway/test/multiprotocol-lab.cases.mjs`、`scripts/docker-multiprotocol-evidence.cases.mjs`：累计 21 与 26 项；既有预检 11 项扩展固定入口断言。真实宿主启动入口未接通。

## 2026-12-07 · A9-06e3c3b1 验收关闭与 A9-06e3c3b2 真实中途故障编排候选

维护者 Windows 从 ecce8dc1 快进至 e14a4e94：Gateway 联合装配 21/21（180.5267ms）、联合外部证据 26/26（194.2821ms）、联合预检 11/11（82.7411ms），累计 58/58，零失败、取消、跳过；Core 构建、Gateway 正式 TypeScript、中文 580 个文件、Vite+ 728 个格式文件及 545 个受检文件零警告/Lint/类型错误、Markdown 109 份及 Git 差异检查通过。三文件纯格式提交 fa9ff5b0695edfb3a3c119cc6c6ca534d659d858 已推送并核对远端。A9-06e3c3b1 与 E-227 按实际增量证据关闭，不代表真实中途断线已通过。

- `scripts/docker-multiprotocol-fault-action.mjs`：有界采样快照、精确停止动作、单次通知及 MQTT 发布端退出门禁。
- `scripts/docker-multiprotocol-lab-stopped.mjs`：复用联合会话安全编排，新增中途故障、最终时序证据及回收。
- `scripts/docker-multiprotocol-lab-read-fault.mjs`：固定 Windows 真实专项入口。
- `scripts/docker-opcua-lab.mjs`：保留独立 stdout/stderr 返回；`scripts/check-shared-config.mjs`：独立入口与禁止误入 ready 检查。
- `scripts/docker-multiprotocol-lab-stopped.cases.mjs`：新增六项生命周期候选，累计 36；既有 OPC UA Runner 静态回归补充独立诊断通道断言。实机待验收。

## 2026-12-07 · A9-06e3c3b2 实机关闭与 A9-06e3c4 异常终止及恢复候选

维护者 Windows 从 fa9ff5b0 快进至 5ec7df02：联合生命周期 36/36、外部证据 26/26、预检 11/11、OPC UA 与 Modbus Runner 共 25/25，累计 98/98，零失败、取消、跳过；共享配置 11 个 TSConfig 消费端、中文 582 文件、Vite+ 730 个格式文件及 547 个受检文件零警告/Lint/类型错误、Markdown 109 份及 Git 差异检查通过。三文件纯格式提交 5e1534126d41ac1a2ed39af091b30cfd199ccba9 已推送并核对远端。联合 Gateway 镜像实际重建 22/22、62.5 秒。三次真实中途断线均 MULTIPROTOCOL_READ_FAULT_PASS，故障来源分别 OPC UA、Modbus TCP、MQTT 各 2 批/8 样本、READ_FAILED、CLOSED、零重试，另外两个健康来源各 18 批/72 样本；每次 38 批/152 样本/12 Tag/3 会话，健康来源各保守确认动作后继续读取 14、14、13 批（按三个实验顺序）。Gateway 退出 1、Broker 退出 0、MQTT 故障场景发布端自行退出 1 且诊断验证通过，其余发布端退出 0；同会话 ACL、探针移除、运行转发及网络隔离、资源与秘密回收均确认。三场景链最终退出 0。A9-06e3c3b2 与 E-228 正式关闭，不等于生产准入。

- `scripts/docker-multiprotocol-recovery.mjs`：有限采样前缀、固定异常终止动作及跨会话身份独立校验。
- `scripts/docker-multiprotocol-lab-stopped.mjs`：复用既有隔离编排，新增异常终止与两会话串行恢复。
- `scripts/docker-multiprotocol-lab-recovery.mjs`：独立 Windows 实机入口；`scripts/check-shared-config.mjs` 校验固定入口及禁止误入 ready。
- `scripts/docker-multiprotocol-lab-stopped.cases.mjs`：41 项生命周期候选；`scripts/docker-multiprotocol-recovery.cases.mjs`：九项独立模块测试，合计 50 项。

## 2026-12-07 · A9-06e3c4 验收关闭与 A9-07a 可信上行设计候选

本批仅文档变更，无新增生产 Registry、上行、数据库模型或 API。现有 `packages/core/src/gateway-acquisition.ts` 提供采集 v1 与进程内会话；`apps/server/src/gateway-lab/local-gateway-receiver.ts` 固定模拟且身份未认证，不能作为正式信任边界。详见 [ADR-0075](adr/0075-gateway-machine-identity-and-trusted-uplink.md)。

## 2026-12-07 · A9-07b 离线机器身份与可信批次决策候选

- [共享采集决策](../packages/core/src/gateway-acquisition.ts)：新增 evaluateGatewayAcquisitionBatch 与 GatewayAcquisitionDecision；既有 GatewayAcquisitionSession.accept 委托纯决策后保留原进程内状态语义。
- [离线可信策略](../apps/server/src/gateway-trust/gateway-trust-policy.ts)：登记状态迁移、映射版本替换、活动所有权唯一性、挑战签发候选、会话 fencing 与整批无副作用接收决策；无模块、控制器、数据库或网络接线。
- [可信策略单测](../apps/server/src/gateway-trust/gateway-trust-policy.spec.ts)：30 项候选 Vitest 用例，根 Vite+ 与 Server 既有测试匹配规则可发现；不新增依赖或脚本。
- [既有采集回归](../packages/core/test/gateway-acquisition.test.ts)：27 项保持不变，正式回归与 Server 类型检查待维护者运行。

## 2026-12-07 · A9-07b 正式验收关闭与 A9-07c1 持久化事务设计

本批仅新增 [ADR-0080](adr/0080-gateway-trust-postgresql-transaction.md) 与验收/防复发文档。[离线可信策略](../apps/server/src/gateway-trust/gateway-trust-policy.ts) 与 [Core 决策](../packages/core/src/gateway-acquisition.ts) 正式测试 30/30 和 27/27 通过。下一批依 [原生 Contract](../apps/server/prisma/contract.prisma)、[事务边界](../apps/server/src/database/prisma8-read-transaction.ts) 和 [B4 固定例程](../apps/server/src/database/prisma8-b4-routines.ts) 评审增量实现；本批不新增源码、模块、路由、Schema、SQL 或执行脚本。

### A9-07c2 · 可信采集离线增量契约候选（2026-12-07）

- [gateway-trust.prisma](../apps/server/prisma/gateway-trust.prisma)：十类增量 PSL 源；非独立安装契约。
- [gateway-trust-inventory.json](../apps/server/prisma/gateway-trust-inventory.json)：候选字段、主键、索引、外键与 CHECK 源审核清单。
- [gateway-trust-comments.sql](../apps/server/prisma/gateway-trust-comments.sql)：130 条仅供审查的新增对象中文注释。
- [prisma8-gateway-trust.config.ts](../apps/server/prisma8-gateway-trust.config.ts)：隔离离线发射配置，不读取数据库连接。
- [gateway-trust-contract-review.mjs](../scripts/gateway-trust-contract-review.mjs) 与 [gateway-trust-contract.cases.mjs](../scripts/gateway-trust-contract.cases.mjs)：源码、原生结构替身及权限职责预览校验。
- [emit-gateway-trust-contract.mjs](../scripts/emit-gateway-trust-contract.mjs)：独立固定 CLI 发射、原表结构比较与报告，无 DDL/DML/角色执行入口。

候选声明与 JSON 只写本地 .artifacts 独立目录；原正式运行时生成路径不变。Windows 实际官方发射和语义差异仍待验收。

## A9-07c3b1 · 可信采集离线规划输入预检

- [scripts/gateway-trust-plan-review.mjs](../scripts/gateway-trust-plan-review.mjs)：批准原始字节、固定仓库源、物理新增结构及独立输入摘要审核，不调用规划器。
- [scripts/review-gateway-trust-plan-inputs.mjs](../scripts/review-gateway-trust-plan-inputs.mjs)：显式 --run 入口、固定脱敏失败状态及非零退出码。
- [scripts/gateway-trust-plan-review.cases.mjs](../scripts/gateway-trust-plan-review.cases.mjs)：独立 Node 专项，纳入 ready；真实发射目录输入复验单独执行。

## A9-07c3b1 · 可信采集隔离离线迁移图候选

- [scripts/gateway-trust-plan-package.mjs](../scripts/gateway-trust-plan-package.mjs)：固定迁移边、原生双部分哈希、文件与快照边界审核；非 SQL 语义准入器。
- [scripts/gateway-trust-plan-package.cases.mjs](../scripts/gateway-trust-plan-package.cases.mjs)：四项新增 Node 夹具专项，累计 12 项进入既有 ready 输入专项。
- [apps/server/prisma8-gateway-trust-plan.config.ts](../apps/server/prisma8-gateway-trust-plan.config.ts)：独立离线目录配置，不继承父配置或使用数据库连接。
- [scripts/plan-gateway-trust-contract.mjs](../scripts/plan-gateway-trust-contract.mjs)：复用批准输入、固定 CLI 帮助门禁、基线与显式增量规划、前后证据核验及报告；实际生成单独执行，不进入 ready，不执行 SQL。

## A9-07c3b1 · 增量范围审核

- [scripts/gateway-trust-plan-package.mjs](../scripts/gateway-trust-plan-package.mjs)：增量边新增精确对象与依赖检查、索引和外键执行 SQL 对照；不批准建表正文、前后检查查询或生成源码。
- [scripts/gateway-trust-plan-package.cases.mjs](../scripts/gateway-trust-plan-package.cases.mjs)：新增五项范围与篡改负向候选回归，累计预期 17 项。

## A9-08 · S7 与 EtherNet/IP 固定本机只读实验

- [apps/gateway/src/drivers/plc-lab/plc-lab-driver.ts](../apps/gateway/src/drivers/plc-lab/plc-lab-driver.ts)：两种固定实验协议和有界串行 TCP 生命周期，返回共享 Sample，禁止任意目标及写入。
- [apps/gateway/src/drivers/plc-lab/plc-lab-catalog.ts](../apps/gateway/src/drivers/plc-lab/plc-lab-catalog.ts)：独立固定 Tag 目录。
- [apps/gateway/src/adapter-registry.ts](../apps/gateway/src/adapter-registry.ts)：新增两个仅 local 的静态注册分支。
- [apps/gateway/test/plc-lab.cases.mjs](../apps/gateway/test/plc-lab.cases.mjs)：19 项本机真实 TCP 实验；test:gateway:plc 独立入口并纳入既有 test:gateway。
- [apps/gateway/test/adapter-registry.cases.mjs](../apps/gateway/test/adapter-registry.cases.mjs)：新增固定配置、独立目录、getter 和额外参数拒绝回归。

## A9-09 · DNP3 与 BACnet/IP 固定本机只读实验

- [telemetry-lab-driver.ts](../apps/gateway/src/drivers/telemetry-lab/telemetry-lab-driver.ts)：固定 TCP/UDP 单点读取、序号/CRC/属性校验及生命周期；无通用地址或控制入口。
- [telemetry-lab-catalog.ts](../apps/gateway/src/drivers/telemetry-lab/telemetry-lab-catalog.ts)：独立数值 Tag 目录。
- [adapter-registry.ts](../apps/gateway/src/adapter-registry.ts)：新增两个仅 local 的静态协议分支。
- [telemetry-lab.cases.mjs](../apps/gateway/test/telemetry-lab.cases.mjs)：28 项真实本机 TCP/UDP 回归，纳入 test:gateway 和独立 test:gateway:telemetry；注册表新增一项配置与目录门禁。

共享 Core、现有联合 Docker 装配、正式服务及生产门禁不变。

## A9-10 · Modbus RTU 与 SNMPv3 固定离线报文实验

- [modbus-rtu-wire.ts](../apps/gateway/src/drivers/peripheral-lab/modbus-rtu-wire.ts)：固定 FC04、CRC 与完整帧校验，无串口操作。
- [snmpv3-wire.ts](../apps/gateway/src/drivers/peripheral-lab/snmpv3-wire.ts)：固定 authPriv 离线会话及加密报文校验，不提供网络或通用 USM。
- [peripheral-lab-driver.ts](../apps/gateway/src/drivers/peripheral-lab/peripheral-lab-driver.ts)：共享只读生命周期、64 次采样上限与离线设备角色。
- [peripheral-lab-catalog.ts](../apps/gateway/src/drivers/peripheral-lab/peripheral-lab-catalog.ts)：两个协议各自固定数值 Tag。
- [peripheral-lab.cases.mjs](../apps/gateway/test/peripheral-lab.cases.mjs)：32 项离线专项，独立密码学/CRC 金样。
- [adapter-registry.ts](../apps/gateway/src/adapter-registry.ts)、[adapter-registry.cases.mjs](../apps/gateway/test/adapter-registry.cases.mjs)：新增仅 offline 注册分支及两项装配/共享 Host 测试，纳入 test:gateway；另有 test:gateway:peripheral。

现有真实回环及 Docker 三协议实验、正式服务、数据库与生产门禁不变。

## A9-11 · IEC 104 与 IEC 61850/MMS 固定实验

- [iec104-lab-driver.ts](../apps/gateway/src/drivers/power-lab/iec104-lab-driver.ts)：固定回环 TCP、启动确认、单点读取、I/S 帧序号及接收确认、关闭与取消。
- [iec61850-mms-lab-driver.ts](../apps/gateway/src/drivers/power-lab/iec61850-mms-lab-driver.ts)：固定离线 MMS Read PDU、浮点报文校验与共享只读生命周期，无真实网络关联。
- [power-lab-catalog.ts](../apps/gateway/src/drivers/power-lab/power-lab-catalog.ts)：独立液位与电流 Tag 目录。
- [power-lab.cases.mjs](../apps/gateway/test/power-lab.cases.mjs)：35 项实际回环/离线专项，纳入 test:gateway 和独立 test:gateway:power；Registry 新增一项配置、目录和独立离线会话回归。

现有三协议 Docker 装配、正式服务、数据库和生产门禁不变。

## A9-12 · Sparkplug B 离线采集与固定设备实验模板

- [sparkplug-lab-frame.ts](../apps/gateway/src/drivers/sparkplug-lab/sparkplug-lab-frame.ts)：有界固定 Protobuf 解码、出生/死亡/别名与连续序号门禁。
- [sparkplug-lab-driver.ts](../apps/gateway/src/drivers/sparkplug-lab/sparkplug-lab-driver.ts)：固定离线消息与共享只读采集生命周期。
- [device-lab-templates.ts](../apps/gateway/src/device-lab-templates.ts)：15 个固定版本模板、复用既有 Tag 目录、冻结元数据，不建立连接。
- [sparkplug-lab.cases.mjs](../apps/gateway/test/sparkplug-lab.cases.mjs)：22 项离线专项，纳入 test:gateway 与独立 test:gateway:sparkplug；Registry 文件新增 4 项装配、模板与四来源 Host 回归。

不改变 Core、双端、正式服务及生产门禁。

## A9-13 · 固定回环模拟器及九来源联合采集候选

- [expanded-lab-simulator.mjs](../apps/gateway/lab/expanded-lab-simulator.mjs)：独立有限 Node 进程、五协议固定报文及单来源旧响应重放；仅本机回环，不导入被测驱动。
- [expanded-lab.cases.mjs](../apps/gateway/test/expanded-lab.cases.mjs)：11 项实际进程/驱动测试及 6 项完整 Host/Registry/模板集成候选，核对报文步骤、来源隔离、退出与端口重新绑定。
- 根 test:gateway 串行追加 test:gateway:expanded 对应专项，防止与原单协议测试端口冲突；同步共享配置精确断言。

原有三协议 Docker 与正式业务装配、数据库、生产门禁不变。

## A9-14a · Sparkplug B 固定 MQTT 5 接收候选

- [sparkplug-mqtt-receive-driver.ts](../apps/gateway/src/drivers/sparkplug-lab/sparkplug-mqtt-receive-driver.ts)：装配固定 Protobuf 门禁及共享接收队列。
- [sparkplug-mqtt-lab-driver.ts](../apps/gateway/src/drivers/sparkplug-lab/sparkplug-mqtt-lab-driver.ts)：MQTT.js 实际传输装配，仅固定 broker-local。
- [mqtt-lab-subscription.ts](../apps/gateway/src/drivers/mqtt/mqtt-lab-subscription.ts)：私有固定订阅计划复用原 SDK/TCP 生命周期，完整多主题确认；原遥测装配保留。
- [mqtt-lab-receive-driver.ts](../apps/gateway/src/drivers/mqtt/mqtt-lab-receive-driver.ts)：内部固定门禁和终态清除正常缓存，默认 JSON 语义不变。
- [sparkplug-mqtt-lab.cases.mjs](../apps/gateway/test/sparkplug-mqtt-lab.cases.mjs)：九项局部实测及两项实际 SDK/TCP 正式候选，纳入 test:gateway；test:gateway:sparkplug:mqtt 定向入口。

Registry 与设备模板新增独立固定 broker-local，原 offline、三协议 Docker、Core/双端及生产门禁不变。

## A9-14b2 · 固定 Edge 发布与发行包核验候选

- [sparkplug-edge-session.mjs](../apps/mqtt-simulator/src/sparkplug-edge-session.mjs)：固定发布配置、Protobuf 金样、Will、观察屏障与双重关闭确认。
- [sparkplug-edge.mjs](../apps/mqtt-simulator/src/sparkplug-edge.mjs)：已有 MQTT.js 内部装配，无公开 CLI。
- [sparkplug-edge-session.cases.mjs](../apps/mqtt-simulator/test/sparkplug-edge-session.cases.mjs)：10 项 SDK 替身和 Socket 生命周期回归。
- [sparkplug-broker-artifacts.mjs](../scripts/sparkplug-broker-artifacts.mjs)：固定发行包角色、长度与摘要核验，不负责文件读取或启动。
- [sparkplug-broker-artifacts.cases.mjs](../scripts/sparkplug-broker-artifacts.cases.mjs)：4 项元数据和负向归档测试。

两个测试入口纳入 ready；原 Gateway、Core、双端、Docker 和数据库均未修改。

## 2026-12-07 · Sparkplug 独立 Broker 本地取证与 RBAC

- [sparkplug-broker-source.mjs](../scripts/sparkplug-broker-source.mjs)：固定本地归档目录、文件身份复核、有界读取及双包 SHA-256 取证；不启动或解压。
- [sparkplug-broker-source.cases.mjs](../scripts/sparkplug-broker-source.cases.mjs)：六项本地文件及命令边界回归。
- [sparkplug-broker-rbac.mjs](../scripts/sparkplug-broker-rbac.mjs)：两身份、十条精确权限、独立随机盐与哈希认证内存 XML 候选。
- [sparkplug-broker-rbac.cases.mjs](../scripts/sparkplug-broker-rbac.cases.mjs)：四项权限、哈希与凭据约束回归；不启动 Java 或 Broker。

实际镜像安全及扩展加载、隔离网络与真实 MQTT 互操作尚待验证。

## 2026-12-07 · A9-14b2 实际来源验收与独立 Broker 镜像审核候选

- [sparkplug-broker-layout.mjs](../scripts/sparkplug-broker-layout.mjs)：有界 ZIP 目录/本地头和固定关键路径审核，不解压。
- [sparkplug-broker-jre.mjs](../scripts/sparkplug-broker-jre.mjs)：固定 Temurin 21 基线索引、平台清单与 Scout 取证。
- [sparkplug-broker-review.mjs](../scripts/sparkplug-broker-review.mjs)：两个唯一确认的只读入口。
- [sparkplug-broker-review.cases.mjs](../scripts/sparkplug-broker-review.cases.mjs)：9 项归档、镜像证据、配置候选回归。
- [sparkplug-broker-config.xml](../deploy/docker/sparkplug-broker-config.xml)：未接线的单监听与有限资源 XML 候选。

来源模块复用同次已校验缓冲区，原真实来源报告契约不变；无启动命令。

## 2026-12-07 · A9-14b2 独立候选镜像装配与构建上下文隔离

- [sparkplug-broker-build.mjs](../scripts/sparkplug-broker-build.mjs)：同次核验官方 ZIP，15 个固定文件提取、独立临时构建上下文、固定 JRE 和本地候选镜像身份取证，默认启动拒绝。
- [sparkplug-broker-build.cases.mjs](../scripts/sparkplug-broker-build.cases.mjs)：8 项原生 Node 解码、文件写入清理和 Docker 替身回归。
- 根 .dockerignore：排除本地实验归档与产物；测试纳入 ready，真实构建显式确认。

## 2026-12-08 · Sparkplug Docker 镜像身份审核

- [sparkplug-broker-build-identity.mjs](../scripts/sparkplug-broker-build-identity.mjs)：按 Docker 传统/containerd 镜像存储分别审核基础镜像 ID、Descriptor 和 Buildx 同次元数据，并绑定候选镜像身份。
- [sparkplug-broker-build-identity.cases.mjs](../scripts/sparkplug-broker-build-identity.cases.mjs)：八项双存储身份与负向配置回归，由 `test:sparkplug:broker:build` 统一加载。
- [sparkplug-broker-build.mjs](../scripts/sparkplug-broker-build.mjs)：固定 15 文件装配、独立临时构建上下文及候选镜像本地身份核验。
- [sparkplug-broker-build.cases.mjs](../scripts/sparkplug-broker-build.cases.mjs)：原八项回归及 containerd 构建流程替身测试；新增后总计预计 17 项。

## 2026-12-08 · Sparkplug Buildx 缺省元数据兼容

- [sparkplug-broker-build-identity.mjs](../scripts/sparkplug-broker-build-identity.mjs)：传统配置摘要必需、containerd 合法缺省配置摘要、同次目标描述符及本地 ID 精确绑定；固定字段/配置分阶段诊断。
- [sparkplug-broker-build-identity.cases.mjs](../scripts/sparkplug-broker-build-identity.cases.mjs)：新增三项缺省 manifest/index、传统拒绝、非法字段及脱敏诊断回归，共十一项。
- [sparkplug-broker-build.cases.mjs](../scripts/sparkplug-broker-build.cases.mjs)：新增两项缺省字段实际临时上下文流程与元数据失败清理回归，共十一项（另统一导入上述十一项身份测试）；专项总计 22 项。

## 2026-12-08 · A9-14b2 镜像构建验收关闭与独立内容取证候选

- [sparkplug-broker-image-content.mjs](../scripts/sparkplug-broker-image-content.mjs)：固定 OCI 描述符图、选中平台配置、七层实际字节/DiffID、受限 TAR 与十五文件白名单核验，不解包到宿主。
- [sparkplug-broker-content.mjs](../scripts/sparkplug-broker-content.mjs)：绑定已验收候选身份及载荷、固定本机 image inspect/save、临时归档有界读取与回收。
- [sparkplug-broker-content.cases.mjs](../scripts/sparkplug-broker-content.cases.mjs)：15 项原生回归；接入 ready 的离线专项，实际导出入口必须另行显式确认。

## 2026-12-08 · A9-14b2 只读凭据挂载入口阻塞与修复候选

- [sparkplug-broker-mount-contract.mjs](../scripts/sparkplug-broker-mount-contract.mjs)：纯挂载契约；固定目标、路径和控制字符拒绝、参数生成及双层只读挂载检查，共享错误类型，无 CLI 或 Docker 副作用。
- [sparkplug-broker-mount.mjs](../scripts/sparkplug-broker-mount.mjs)：保留原导出及独立确认入口，复用秘密租约、固定镜像和停止态 Runner。
- [sparkplug-broker-isolation.mjs](../scripts/sparkplug-broker-isolation.mjs)：依赖纯挂载契约，不反向导入挂载 CLI。
- [sparkplug-broker-mount.cases.mjs](../scripts/sparkplug-broker-mount.cases.mjs)：10 项挂载回归，新增全部 ASCII 控制字符及正确确认参数真实 Node 入口模块加载替身验证。

## 2026-12-08 · A9-14b2 只读挂载验收关闭与独立凭据读取候选

- [sparkplug-broker-read.mjs](../scripts/sparkplug-broker-read.mjs)：独立无网络固定读取探针，UID/GID、旧路径拒绝、双文件摘要、真实创建和退出态安全配置及精确回收。
- [sparkplug-broker-read.cases.mjs](../scripts/sparkplug-broker-read.cases.mjs)：13 项回归，包括正确确认参数的原生 CLI 替身、漂移拒绝和回收失败。
- [sparkplug-broker-secrets.mjs](../scripts/sparkplug-broker-secrets.mjs)：新增内部 assertCredentialDigest，同一租约初始摘要比较和身份/内容复核，不返回摘要。
- [sparkplug-broker-secrets.cases.mjs](../scripts/sparkplug-broker-secrets.cases.mjs)：新增摘要漂移、修改及失效拒绝回归，合计 13 项。
- [check-shared-config.mjs](../scripts/check-shared-config.mjs)：固定读取测试加入 ready，真实读取入口继续独立确认。

## 2026-12-08 · A9-14b2 凭据读取验收关闭与独立 JVM 预检候选

- [sparkplug-broker-jvm.mjs](../scripts/sparkplug-broker-jvm.mjs)：独立 Windows 唯一确认入口，只装配固定镜像、固定租约及独立 JVM 预检。
- [sparkplug-broker-jvm-contract.mjs](../scripts/sparkplug-broker-jvm-contract.mjs)：自有固定源码、压缩 Class、容器内 Class 摘要及固定 JVM 参数；默认读取不加载字节码。
- [AduiRbacProbe.java](../scripts/sparkplug-jvm/AduiRbacProbe.java)：固定来源类链接、实际 JAXB、用户/角色权限、哈希金样及负向校验，不调用 Broker 或扩展启动回调。
- [sparkplug-broker-read.mjs](../scripts/sparkplug-broker-read.mjs)：两种固定读取模式共享内部隔离、台账、回收，旧模式参数不变。
- [sparkplug-broker-read.cases.mjs](../scripts/sparkplug-broker-read.cases.mjs)：原 13 项加 7 项 JVM 回归，合计 20 项，默认 ready 只运行替身与产物核验。

## 2026-12-08 · A9-14b2 运行准入评审验收关闭与 Java 风险补证候选

- [sparkplug-broker-risk-evidence.mjs](../scripts/sparkplug-broker-risk-evidence.mjs)：固定组合镜像 Java 风险取证、实际许可原文、Maven PURL 限定投影与差异、Scanner 原始成功报告及前后固定身份，始终拒绝签发启动准入。
- [sparkplug-broker-risk-evidence.cases.mjs](../scripts/sparkplug-broker-risk-evidence.cases.mjs)：10 项 Node 原生测试，固定 Docker 与镜像身份替身、材料摘要、Maven 投影、异常和 CLI 参数拒绝。

## 2026-12-08 · A9-14b3 固定会话离线观察契约候选

入口：[Sparkplug 离线会话契约](../scripts/sparkplug-lab-session.mjs)。

A9-14b3 首批新增纯离线固定会话与观察契约：绑定原候选 Image ID、平台 Manifest、已收到的实际风险报告 SHA-256，固定随机会话标识格式、三个角色名称和资源标签、五个主题及 12 项越权观察用例。六阶段记录必须依次为准备、认证、ACL、正常断开、异常断开、回收；校验同一会话、递增累计时刻（120 秒仅为候选预算）、精确资源 ID、内部网络/零发布端口/零卷、正反向认证原因码、五项 SUBACK、固定出生/增量/Will 观察、独立客户端身份、唯一 BAD/null 与旧正常值零交付、逆序容器与同一网络回收。拒绝错代次、顺序、重复 ID、非法身份、额外字段、错误原因码、权限对照缺失、Will 或残留不一致。固定阶段脱敏，不回显外部证据原文。新增 `test:sparkplug:interop` 并接入 ready 与共享配置断言，不设真实运行 CLI。

本模块只验证测试夹具的归一化观察结构及约束，不装配真实 Docker 执行端口，不接收外部报告作为授权，不证明任何字段的现场真实性、实际资源所有权、完整容器隔离、认证 provider 或 Broker 原始 ACK、真实 Will、QoS 0 拒绝原因、观察窗口或 SP-B01～08 已通过。120 秒只是累计证据上限，不是操作超时或真实取消保证。实际 Edge 仍仅回环地址、Gateway 仅 broker-local，客户端固定 Docker 镜像/profile、真实包采集、过期死亡/断线/缺失扩展夹具、按实际台账回收及独立授权仍待实现。成功结果明确保留 startupAdmitted、brokerStarted、runtimeIsolationVerified、protocolInteropVerified=false；风险、许可、生产和设备写入门禁不改变，不创建资源、不启动 Broker、不重建或重扫镜像。固定身份和主题来自当前仓库与已评审报告，未修改既有接口或依赖。

## 2026-12-08 · A9-14b3 客户端固定 Docker profile 与角色凭据挂载候选

- [Edge 固定会话](../apps/mqtt-simulator/src/sparkplug-edge-session.mjs)及 [SDK 装配](../apps/mqtt-simulator/src/sparkplug-edge.mjs)：显式 Docker profile，保持本机默认行为及 Will。
- [Gateway MQTT 订阅](../apps/gateway/src/drivers/mqtt/mqtt-lab-subscription.ts)：固定内部地址与完整五主题授权，通用注册表不变。
- [凭据挂载契约](../scripts/sparkplug-broker-mount-contract.mjs)：原 Broker XML 与两个客户端专属口令共享私有路径及双层挂载校验。
- [客户端挂载测试](../scripts/sparkplug-client-mount.cases.mjs)：新增五项纯模型回归，由原挂载专项导入；Edge、Gateway 各新增一个 profile 回归。

不新增第三方依赖、镜像、Compose、真实启动 CLI 或生产配置，不拉取、重建、扫描、创建或启动容器。尚缺实际客户端入口/镜像、固定网络和资源台账、原始 MQTT 包级观察、拒绝原因与观察窗、过期死亡/断线/缺失扩展夹具、风险处置及独立单次授权；SP-B01～08 未关闭，licenseReviewComplete、imageSecurityVerified、riskAccepted、extensionCompatibilityVerified、runtimeIsolationVerified、startupAdmitted、brokerStarted 与 protocolInteropVerified 仍不作通过判断。禁止生产部署、再分发、真实设备与写入。

## 2026-12-08 · A9-14b3 客户端镜像构建与固定身份取证候选

- [客户端镜像构建](../scripts/sparkplug-client-build.mjs)：固定归档、双目标构建、同次镜像身份及静态配置核验、临时文件回收。
- [客户端镜像构建回归](../scripts/sparkplug-client-build.cases.mjs)：七项原生测试，含真实 Git 归档、默认拒绝子进程及 Docker 替身。

离线新增 `pnpm run test:sparkplug:client:build`，纳入 ready 与共享配置断言；真实构建独立于 ready。Windows 增量验收：先执行新专项、config:check、messages:check、vp check --fix、vp check、docs:check 和 git diff --check；通过后如有格式改动应提交，以当前已提交源码执行真实构建确认参数。只分享脱敏 JSON 与退出码，无需重复已完成的 Broker 风险、JVM、许可证、挂载及客户端会话专项。

本批仅构建候选，不执行 Docker run/create/start 或 Compose up，不启动 Broker 或客户端，不建立实验运行网络、不创建口令、不重建或重扫 Broker。实际镜像与平台身份取证、UID/NTFS 凭据读取、独占网络、资源回收、宿主监督和真实包级观察仍待验证；SP-B01～08 不关闭，风险接受、完整许可、镜像安全、扩展兼容、运行隔离、互操作、启动准入及生产设备写入均保持拒绝。

## 2026-12-08 · A9-15 HTTP / REST 固定只读协议候选

- [HTTP / REST 驱动](../apps/gateway/src/drivers/http-rest-lab/http-rest-lab-driver.ts)：固定回环只读、响应与生命周期门禁。
- [模拟器](../apps/gateway/lab/http-rest-lab-simulator.mjs)：normal/replay 固定实验对端。
- [HTTP 专项](../apps/gateway/test/http-rest-lab.cases.mjs)：真实本机传输与共享 Host 回归。
- [静态 Registry](../apps/gateway/src/adapter-registry.ts) 与 [版本化模板](../apps/gateway/src/device-lab-templates.ts)：新增 http-rest/local 与唯一液位 Tag。

仅新增固定非生产只读适配器；不支持任意 REST API、现场认证/TLS、动态 JSON 映射、网络发现、通用设备写入、生产可信上行或发布准入，不修改 Core Schema、双框架 UI、数据库或依赖锁文件。后续优先其他工业协议扩展，具体厂商协议、SDK 和阶段编号仍须按需评审，不将建议升级为已确认选型。A9-07 生产可信身份及 Sparkplug 未完成门禁独立保留。

## 2026-12-08 · A9-15 HTTP / REST 验收关闭与 A9-16 Mitsubishi MC / SLMP 候选

- [MC / SLMP 4E 固定只读驱动](../apps/gateway/src/drivers/mc-lab/mc-lab-driver.ts)：固定字读取、完整响应和单会话生命周期。
- [MC 独立模拟器](../apps/gateway/lab/mc-lab-simulator.mjs)：固定报文金样、正常及旧响应重放、关闭确认。
- [MC 专项测试](../apps/gateway/test/mc-lab.cases.mjs)：十项直接驱动/真实回环及两项共享 Host 集成候选。
- [静态协议注册](../apps/gateway/src/adapter-registry.ts) 与 [版本化设备模板](../apps/gateway/src/device-lab-templates.ts)：新增 mc/local、mc-local-v1 与规范液位 Tag。

本批为有限 MC / SLMP 4E 固定本机只读实验候选，不代表 3E、ASCII、其他设备类型、批量多点或任何三菱实际 PLC 兼容性。生产设备、通用写入、正式认证和可信上行仍待独立安全授权；不使用真实现场设备，Sparkplug 深度取证暂缓，原未完成门禁保持拒绝。后续按维护者已确认的扩展方向优先评审 Omron FINS；不凭本批模拟器声称生产级协议支持。

## 2026-12-08 · A9-16 MC / SLMP 验收关闭与 A9-17 Omron FINS 候选

- [FINS 固定只读驱动](../apps/gateway/src/drivers/fins-lab/fins-lab-driver.ts)：固定 FINS/UDP 读字、SID 及结束码校验、有界生命周期。
- [FINS 模拟器](../apps/gateway/lab/fins-lab-simulator.mjs)：回环单对端固定金样、有限拒绝与重放模式。
- [FINS 专项](../apps/gateway/test/fins-lab.cases.mjs)：真实 UDP、拒绝路径与共享 Host 联合采集候选。

Windows 增量验收：`pnpm run build:core && pnpm run test:gateway:fins && node --test apps/gateway/test/adapter-registry.cases.mjs && pnpm run typecheck:gateway && pnpm run config:check && pnpm run messages:check && vp check --fix && vp check && pnpm run docs:check && git diff --check`。预期 FINS 12/12、Registry 17/17，共 29 项，零失败及零警告；新增专项已列入 test:gateway 和 ready，配置校验断言入口。无需手工启动模拟器、构建 Docker 或重复 MC/HTTP/Sparkplug 已通过专项。

固定实验不代表 FINS/TCP、其他内存区域、实际欧姆龙设备或生产互操作；真实设备配置、现场认证、可信上行、正式发布及通用写入仍待独立评审授权。保留 Sparkplug 未完成门禁，不启动 Broker、不连接现场、不扩大生产权限。下一批按维护者已确认的协议扩展方向优先评审 Beckhoff ADS，具体参数与 SDK 尚未确定。

## 2026-12-10 · A9-07c3b2 原生工具安装名册核心候选

- [候选名册绑定与枚举](../scripts/gateway-trust-db-native-installation-roster.mjs)：独立固定锁候选图、同次包清单原文、有限槽位及入口拓扑；不签发完整安装、安全或运行准入。
- [名册核心回归](../scripts/gateway-trust-db-native-installation-roster.cases.mjs)：九项原生 Node 合成图与模型接口替身测试，加入 `test:gateway:trust:boundary`；真实归档编排与完整包内容审核待后续。

详见 [ADR-0080 第 11.8.33 节](adr/0080-gateway-trust-postgresql-transaction.md)。

## 2026-12-10 · A9-07c3b2 同次 OCI 双证据接线候选

- [独立安装名册编排](../scripts/gateway-trust-db-native-installation-roster-run.mjs)：独立双锁/输入前置绑定，原 OCI/载荷/回执/基础层和归档回收，双锁及构建输入后置复验。
- [固定载荷模型](../scripts/gateway-trust-db-native-payload.mjs)、[OCI 归档审核](../scripts/gateway-trust-db-native-archive.mjs)、[固定载荷编排](../scripts/gateway-trust-db-native-payload-run.mjs)：独立候选图可选参数，同一封存模型的双观察器；原三工具入口不变，安装名册证据独立嵌套。
- [归档集成回归](../scripts/gateway-trust-db-native-filesystem.cases.mjs)：原 27 项加 7 项候选，既有边界专项命令不变，完整候选回归待执行。

详见 [ADR-0080 第 11.8.34 节](adr/0080-gateway-trust-postgresql-transaction.md)。

## 2026-12-11 · A9-07c3b2 独立包归档原件审核核心

- [gateway-trust-db-native-package-archive.mjs](../scripts/gateway-trust-db-native-package-archive.mjs)：独立预期包身份、SHA-512 原件先验、有界单成员 gzip/USTAR 原件解析、确定性文件清单及补丁标识隔离；不执行解包或脚本，尚未连接实际安装名册和同次封存文件模型。
- [gateway-trust-db-native-package-archive.cases.mjs](../scripts/gateway-trust-db-native-package-archive.cases.mjs)：12 项原生 Node 回归，接入既有 `test:gateway:trust:boundary`；根共享配置同步检查精确入口，ready 不变。真实原件收集、实际文件及补丁后内容审核尚待完成。

## 2026-12-11 · A9-07c3b2 固定锁图与独立包原件绑定候选

- [gateway-trust-db-native-package-originals.mjs](../scripts/gateway-trust-db-native-package-originals.mjs)：完整快照选择、原始 SHA-512 请求去重、补丁上下文和候选缺失分类、确定性证据及固定独立目录只读/后置复验；真实默认材料装配为内部接口，尚未接入同次名册，不新增独立 CLI。
- [gateway-trust-db-native-package-originals.cases.mjs](../scripts/gateway-trust-db-native-package-originals.cases.mjs)：新增 14 项 Node 回归，接入既有 `test:gateway:trust:boundary`，同步共享配置，ready 不变。实际固定原件、安装槽位、包文件与补丁后内容审核未验收。

## 2026-12-11 · A9-07c3b2 同次封存未打补丁包文件比较核心

- [包文件比较](../scripts/gateway-trust-db-native-package-files.mjs)：同次已绑定快照、独立原件选择与清单摘要、普通包目录双向遍历、文件长度/字节/执行位与缺失/补丁分类；仅内部审核，完整准入仍拒绝。
- [安装名册](../scripts/gateway-trust-db-native-installation-roster.mjs)：可选内部同步原件审核端口，同一个已封存模型比较；原入口不传端口时原报告结构及摘要不变。尚未接入实际 payload/OCI/宿主导出编排。
- [真实 USTAR 比较回归](../scripts/gateway-trust-db-native-package-files.cases.mjs)：新增 15 项，接入原边界专项与共享配置，ready 不变。

## 2026-12-11 · A9-07c3b2 同次 OCI 包文件审核编排候选

- [包文件审核入口](../scripts/gateway-trust-db-native-package-files-run.mjs)：固定确认参数与原回执标准输入，复用固定原件目录及只读导出，不启动容器。
- [安装名册编排](../scripts/gateway-trust-db-native-installation-roster-run.mjs)：可选原件读取端口，独立锁/输入前后复验、同次证据分类及摘要约束；原入口行为保持不变。
- [载荷运行器](../scripts/gateway-trust-db-native-payload-run.mjs)、[OCI 归档审核](../scripts/gateway-trust-db-native-archive.mjs)、[载荷模型](../scripts/gateway-trust-db-native-payload.mjs)：向同次已封存名册传递原件端口，保留既有审核与回收边界。
- [OCI 集成回归](../scripts/gateway-trust-db-native-filesystem.cases.mjs)：增加七项，既有边界专项入口与 ready 不变；实际隔离探针 18/18，正式 OCI 七项待集中验收，所有完整准入保持拒绝。

## 2026-12-11 · A9-07c3b2 固定补丁后完整包文件审核候选

- [固定补丁材料及清单推导](../scripts/gateway-trust-db-native-package-patch.mjs)：绑定唯一固定补丁、独立原件两个前置摘要与全清单派生，不执行补丁或包。
- [包原件选择](../scripts/gateway-trust-db-native-package-originals.mjs)、[包文件比较](../scripts/gateway-trust-db-native-package-files.mjs)：在选定完整快照上绑定材料并重算预期清单，同次封存比较补丁槽位，未知或缺失原件保持待审核。
- [安装名册编排](../scripts/gateway-trust-db-native-installation-roster-run.mjs)：补丁分类计数后置核验，不修改旧名册无端口语义。
- [补丁专项](../scripts/gateway-trust-db-native-package-patch.cases.mjs)：八项合成元数据专项加入既有边界质量链，V8 适配 8/8，正式 Node 与真实包待验收。

## 2026-12-11 · A9-07c3b2 同次 npm 组件、许可证及供应链取证候选

- [内部 npm 组件证据](../scripts/gateway-trust-db-native-sbom.mjs)：有限许可声明、根目录许可文件长度与摘要、实际槽位和匹配分类、组件范围与确定性摘要，不宣称标准 SBOM 或许可合规。
- [安装名册](../scripts/gateway-trust-db-native-installation-roster.mjs)、[包文件比较](../scripts/gateway-trust-db-native-package-files.mjs)：同次实际清单投影，仅整包匹配后绑定许可证据，保持旧名册摘要和原件报告语义。
- [宿主编排](../scripts/gateway-trust-db-native-installation-roster-run.mjs)：重算组件报告及计数，保留原双锁、固定输入和归档回收门禁。
- [组件专项](../scripts/gateway-trust-db-native-sbom.cases.mjs)：新增八项实际原生 Node 8/8；[包文件名册](../scripts/gateway-trust-db-native-package-files.cases.mjs) 新增两项真实 USTAR 回归未执行，[完整 OCI 编排](../scripts/gateway-trust-db-native-filesystem.cases.mjs) 两项增加断言待复验，ready 不变。

## 2026-12-11 · A9-07c3b2 同次独立镜像 SBOM 与漏洞证据审核候选

- [独立镜像风险核心](../scripts/gateway-trust-db-native-image-risk.mjs)：绑定同次归档与内部组件摘要、CycloneDX 有限投影、npm 坐标/许可声明差异、Scanner 文本摘要及 0/2 区分。
- [显式扫描入口](../scripts/gateway-trust-db-native-image-risk-run.mjs)：复用原安装名册和同一本机 Runner，只读审核固定临时归档，完整后置门禁通过后输出报告，不进入默认 ready 真实操作。
- [导出器](../scripts/gateway-trust-db-native-export.mjs)：增加可选同步归档审核端口、字节复验及追加 inspect，保持旧入口和资源回收语义；[共享 Docker Runner](../scripts/docker-opcua-lab.mjs) 只扩大固定归档 CycloneDX 输出容量。
- [风险专项](../scripts/gateway-trust-db-native-image-risk.cases.mjs)：八项；[导出专项](../scripts/gateway-trust-db-native-export.cases.mjs) 增两项，隔离实际 10/10，Scanner/OCI 使用替身，正式验收保留。

## 2026-12-11 · A9-07c3b2 双容器停止态隔离与宿主只读登记候选

- [原生工具元数据与停止态候选](../scripts/gateway-trust-db-native-tool.mjs)：原构建记录、本机完整 inspect、固定停止态创建参数与权限/资源约束，不执行创建。
- [宿主登记](../scripts/gateway-trust-db-host.mjs)：同进程单库记录一次性转入双容器候选，精确名册与指纹复验、失效不可恢复，保留原单库严格独占。
- [工具专项](../scripts/gateway-trust-db-native-tool.cases.mjs) 增三项，原生 Node 14/14；[宿主资源专项](../scripts/gateway-trust-db-resources.cases.mjs) 增五项，同步子集 V8 适配 15/15，完整原生宿主待验收。

## 2026-12-11 · A9-07c3b2 双容器创建准入及本地生命周期候选

- [宿主登记](../scripts/gateway-trust-db-host.mjs)：两个复验入口在查询期间暂停登记，新增固定创建请求（当前无批准始终拒绝）和候选/停止态本地撤销；不创建、启动、停止或删除资源。
- [宿主资源专项](../scripts/gateway-trust-db-resources.cases.mjs)：新增六项回归，预计 31 项；V8 同步子集 21/21、原生 Node 函数片段独立探针 8/8，完整原生宿主及正式质量链待验收。

## 2026-12-11 · A9-07c3b2 受控工具停止态创建执行编排候选

- [停止态创建内部编排](../scripts/gateway-trust-db-native-create.mjs)：同步复验、独立审批、二次复验、单次创建、完整 ID 和冻结后置记录，阶段脱敏且不自行访问 Docker 或签发审批。
- [宿主登记](../scripts/gateway-trust-db-host.mjs)：原候选一次性消费，绑定固定参数及私有审批；现阶段审批始终拒绝，原外部 ID 只读记录与未来命令创建记录分开，原数据库契约不变。
- [原生创建专项](../scripts/gateway-trust-db-native-create.cases.mjs)：十项实际 Node 替身回归 10/10，接入 host 专项；[宿主资源专项](../scripts/gateway-trust-db-resources.cases.mjs) 新增一项，预计 32 项，同步 V8 适配 22/22，正式宿主和真实 Docker 待验收。

## 2026-12-11 · A9-07c3b2 双容器数据库启动及独立交接态候选

- [过渡比较](../scripts/gateway-trust-db-dual-runtime.mjs)：已经分别审核的双停止态与数据库交接态，只允许固定数据库生命周期、独占端点及凭据 tmpfs 展示差异；工具从未启动，其他证据不变。
- [宿主登记](../scripts/gateway-trust-db-host.mjs)：真实创建来源与同进程停止态消费、独立审批固定拒绝、未来数据库附着及工具停止态双快照、独立交接记录、复验及本地关闭废止；原单库独占不变。
- [过渡专项](../scripts/gateway-trust-db-dual-runtime.cases.mjs)：八项原生 Node 8/8，接入 host 专项；[资源专项](../scripts/gateway-trust-db-resources.cases.mjs) 增两项，预计 34 项，V8 适配 24/24。真实工具执行、完整宿主及实机待验收。

## 2026-12-11 · A9-07c3b2 原生工具固定一次性隔离探针及镜像载荷绑定候选

- [固定一次性隔离探针](../scripts/gateway-trust-db-native-entry.mjs)：无参数、固定 READY/FINISH/EOF/DONE、15 秒整体预算、无秘密和数据库操作。
- [构建固定入口](../scripts/gateway-trust-db-native-build.mjs)、[Dockerfile](../deploy/docker/Dockerfile.gateway-trust-native-tool)、[回执](../scripts/gateway-trust-db-native-receipt.mjs)：原独立 Git Blob、SHA-256、root:root 0444、默认 /bin/false。
- [OCI 载荷](../scripts/gateway-trust-db-native-payload.mjs)及[编排](../scripts/gateway-trust-db-native-payload-run.mjs)：固定新路径、原字节与属性审核、探针摘要交叉核验、同次证据；旧镜像不满足新审核要求。
- [入口专项](../scripts/gateway-trust-db-native-entry.cases.mjs)：真实 Node 6/6，接入 host；[构建专项](../scripts/gateway-trust-db-native-build.cases.mjs)和[OCI 专项](../scripts/gateway-trust-db-native-filesystem.cases.mjs)各增一项，待集中验收。固定宿主启动、双运行态与 SCRAM 待实现。

## 2026-12-11 · A9-07c3b2 固定工具附着监督器候选

- [固定附着监督器](../scripts/gateway-trust-db-native-probe.mjs)：固定 READY/FINISH/EOF/DONE、单调时钟预算、独立同步核验端口及本地回收；不授予实际启动或运行隔离。
- [附着专项](../scripts/gateway-trust-db-native-probe.cases.mjs)：真实 Node 9/9，接入 host 专项；实际宿主创建/运行/退出接线仍待开发。

## 2026-12-11 · A9-07c3b2 固定工具创建与三态宿主接线候选

- [固定生命周期核心](../scripts/gateway-trust-db-native-lifecycle.mjs)及[专项](../scripts/gateway-trust-db-native-lifecycle.cases.mjs)：固定命令、单次附着、created/running/exited、同次起止及双快照比较，实际 Node 6/6。
- [固定工具元数据](../scripts/gateway-trust-db-native-tool.mjs)：镜像默认拒绝与容器唯一固定命令分离，三态均核对独占资源及权限限额。
- [宿主编排](../scripts/gateway-trust-db-host.mjs)：原同进程交接记录消费、固定审批拒绝、附着监督、双运行与退出独立快照；实际宿主正向路径尚未开放。元数据及资源新增两项待正式验收。

## 2026-12-11 · A9-07c3b2 原生同连接 SCRAM 身份核验核心候选

- [原生控制会话核验核心](../scripts/gateway-trust-db-native-session.mjs)：固定只读双身份查询、PID 与后端/事务微秒代次、原驱动单次消费、预算与失败回收，不创建连接、不执行原生规划、不证明认证前强制 SCRAM。
- [原生控制会话专项](../scripts/gateway-trust-db-native-session.cases.mjs)：17 项实际 Node 通过，已接入 boundary 集中入口；驱动及身份行均为合成替身，正式 RC、SQL 与实机仍待验收。

## 2026-12-11 · A9-07c3b2 原生公开控制接口与认证前防降级取证

- 固定公开接口取证见 [ADR-0080 第 11.8.52 节](adr/0080-gateway-trust-postgresql-transaction.md)：本批仅记录源级发布映射及拟议控制组合，原 [原生会话专项](../scripts/gateway-trust-db-native-session.mjs) 仍为一次性查询后关闭候选，不接入规划或真实凭据。实际包导入、传输边界与规划生命周期代码尚未实现。

## 2026-12-11 · A9-07c3b2 固定原生 SCRAM 双向字节门禁候选

- [原生 SCRAM 双向字节门禁](../scripts/gateway-trust-db-native-scram.mjs)：固定非 TLS 认证、启动帧顺序、分段与预算；仅离线帧形状候选，不连接 Socket 或验证签名密码学。
- [协议门禁专项](../scripts/gateway-trust-db-native-scram.cases.mjs)：实际 Node 14/14；接入 boundary，固定 SDK 和传输装配待开发。

## 2026-12-11 · A9-07c3b2 原生认证前受控传输编排候选

- [认证前受控传输](../scripts/gateway-trust-db-native-auth-transport.mjs)：固定合成 StartupMessage、端口及连接 Promise 单次消费、原门禁整批审核后逐帧交付、连接拒绝观察屏障、主动取消及独立关闭；不提供真实 Socket、SDK、凭据或 SQL。
- [传输编排专项](../scripts/gateway-trust-db-native-auth-transport.cases.mjs)：15 项真实 Node 合成端口回归，接入 boundary；实际 SDK 与密码学、Socket/后端关闭及所有真实准入待验收。

## 2026-12-11 · A9-07c3b2 固定 pg 真实 SDK 独立回归

- scripts/gateway-trust-db-native-sdk-material.mjs：仅审核独立实验中由十四份固定原始归档展开的完整路径/内容清单、环境白名单、包身份、依赖解析关系及实际 SDK 公共构造器；不是生产依赖加载器或镜像准入模块。
- scripts/gateway-trust-db-native-sdk.cases.mjs：16 项独立真实 SDK 回归，含两项材料/环境负向及十四项 TCP 合成认证场景；复用原 SCRAM/认证传输门禁，验证独立证明、逐帧交付、认证拒绝、迟到回调、关闭及重绑，不执行 SQL。需要原始归档独立复核并在临时目录装配；不纳入默认 ready/boundary。

## 2026-12-12 · A9-07c3b2 原生认证至同连接合成事务交接

- [原生认证传输与交接](../scripts/gateway-trust-db-native-auth-transport.mjs)：新增 runGatewayTrustNativeAuthHandoff；原认证入口不变，共用端口与连接 Promise 独占、截止和独立清理；只接受固定三步合成事务、协议帧与返回形状，不暴露活连接、不提供任意 SQL 或真实数据库准入。
- [认证与交接回归](../scripts/gateway-trust-db-native-auth-transport.cases.mjs)：实际 24/24，新增九项并由原 boundary 入口覆盖。
- [固定材料审查](../scripts/gateway-trust-db-native-sdk-material.mjs) 与 [真实 SDK 独立回环](../scripts/gateway-trust-db-native-sdk.cases.mjs)：仅新增固定 Node 内部 worker 环境键，原完整名册与隔离保护不变；真实 pg 20/20，新增同 Client 三步、分片、签名及错误行拒绝四项；独立临时目录运行，不纳入默认 ready/boundary。原生 RC25 规划接线、实际事务和后端回收仍待验证。

### 2026-12-12 · 原生控制公开驱动固定合成接线

- [原生控制一次性交接](../scripts/gateway-trust-db-native-control-handoff.mjs)：受信合成 read 步骤的固定 descriptor/Driver、精确 SELECT 结果、单次消费及逻辑收回，不返回活连接，物理关闭由原认证传输负责。
- [固定 RC25 材料审核](../scripts/gateway-trust-db-native-control-sdk-material.mjs)：独立 Linux 材料树、133 槽位与 205 链接、完整普通文件名册摘要及固定公开模块加载路径门禁；不安装项目依赖。
- [真实 RC25 联合回归](../scripts/gateway-trust-db-native-control-sdk.cases.mjs)：复用原真实 pg SDK 回环 20 项，新增 17 项；与认证传输联合 61/61，独立于默认 ready/boundary，仍非实际数据库准入或原生规划。

### 2026-12-12 · 固定 RC25 计划及严格校验合成目录

- [固定合成目录请求序列](../scripts/gateway-trust-db-native-control-plan-transcript.mjs)：20 条计划及 19 条严格校验固定 SQL/参数摘要、合成目录与输出设置模型、异常永久拒绝；没有连接或执行器，不用于实际 SQL 授权。
- [固定原生计划与严格校验专项](../scripts/gateway-trust-db-native-control-plan.cases.mjs)：实际固定 SDK dbInit plan、schemaVerify strict、匹配/缺表与事务外 BEGIN 拒绝；6 项新增，联合 67/67，仍独立于默认质量链。未接入已认证物理连接或实际候选数据库。

### 2026-12-12 · 实际候选固定双向批次门禁

- [固定候选线协议](../scripts/gateway-trust-db-native-control-candidate-wire.mjs)：十场景独立向量摘要与全部响应批次预核验、双向完整批次匹配、非法状态永久拒绝与缓冲隔离；仅合成协议候选，不直接访问连接或执行 SQL。
- [独立固定候选回归](../scripts/gateway-trust-db-native-control-candidate-wire.cases.mjs)：固定 305002 字节的外部合成原件，实际 24/24；不纳入默认 ready/boundary。原 SCRAM/TCP 接线及实际数据库准入待验收。

### 2026-12-12 · 实际候选 SCRAM 同连接 TCP 合成专项

- [认证传输](../scripts/gateway-trust-db-native-auth-transport.mjs)：新增固定候选交接，材料在认证前复核、原连接 Promise/端口独占、截止/取消/关闭不变；固定双向完整批次、原生结果、合成事务三步，禁止任意 SQL 和真实准入。
- [RC25 材料](../scripts/gateway-trust-db-native-control-sdk-material.mjs)：明确独立固定紧凑投影入口，原图摘要入口保持严格；共用全文件/链接名册及模块解析审核。
- [固定候选线协议](../scripts/gateway-trust-db-native-control-candidate-wire.mjs)及[回归](../scripts/gateway-trust-db-native-control-candidate-wire.cases.mjs)：原十场景加连续 58 请求组合，实际 26/26。
- [固定 pg SDK 回环](../scripts/gateway-trust-db-native-sdk.cases.mjs)及[实际候选原生回环](../scripts/gateway-trust-db-native-control-candidate-sdk.cases.mjs)：原 20 项不减，新增 32 项；同一已认证 Client 与控制器、真实 RC25 计划/严格结果、失败结算与物理合成回环回收，联合 78/78。独立外部材料，未接默认质量链或实际数据库。

### 2026-12-12 · 十二表空库初始预览回归

- [固定合成目录请求序列](../scripts/gateway-trust-db-native-control-plan-transcript.mjs)：保留旧 probe 模型，新增 initial 合成输出设置、目录行和恢复请求摘要；不生成执行授权。
- [固定候选门禁](../scripts/gateway-trust-db-native-control-candidate-wire.mjs)及[回归](../scripts/gateway-trust-db-native-control-candidate-wire.cases.mjs)：独立 initial-preview 场景、外部 26079 字节固定原件、完整及逐字节 2 项。
- [认证传输](../scripts/gateway-trust-db-native-auth-transport.mjs)、[pg SDK 回环](../scripts/gateway-trust-db-native-sdk.cases.mjs)、[候选原生回环](../scripts/gateway-trust-db-native-control-candidate-sdk.cases.mjs)：39 请求、45 additive/45 预览、严格 189 缺项，新增 2 正向与 6 故障。联合 88/88，不代表真实目录/角色/ACL 审核通过。

## A9-07c3b2 双容器同进程候选编排

- `scripts/gateway-trust-db-dual-lab.mjs`：无实际 Docker 导入的内部一次性编排，先预检和审批、再凭据及资源准备、原登记消费、探针结果约束和独立本地回收。
- `scripts/gateway-trust-db-host.mjs` 的 `runGatewayTrustDbDualLab`：固定现有宿主接口接线，实际创建与启动审批仍固定拒绝，不提供 CLI。
- `scripts/gateway-trust-db-dual-lab.cases.mjs` 与 `scripts/gateway-trust-db-resources.cases.mjs`：离线核心及固定接线负向回归，统一进入 `test:gateway:trust:host`；不代表真实双容器或数据库准入。

## A9-07c3b2 原生工具独立身份装配

- `scripts/gateway-trust-db-native-archive.mjs` 的 `reviewGatewayTrustNativeToolArchiveIdentity`：原 OCI 元数据审核对象，仅绑定身份，不替代原逐层归档审核。
- `scripts/gateway-trust-db-native-export.mjs` 的 `runGatewayTrustNativeToolIdentityExport`：同进程原回执、固定本机导出及后置复核，保留原审核对象；旧完整导出仍要求层摘要通过。
- `scripts/gateway-trust-db-dual-identity-run.mjs` 与宿主 `preflightGatewayTrustDbDualHost`：独立只读双镜像及空资源预检，所有真实操作门禁仍拒绝，CLI 报告不可恢复原登记。

## A9-07c3b2 保留成功代次独立集群离线候选

- `scripts/gateway-trust-db-retained-auth-state.mjs`：固定成功代次宿主登记、一次性消费及 beginCluster 首尾复核范围。
- `scripts/gateway-trust-db-retained-cluster-state.mjs`：集群候选报告结构、无符号 64 位标识、同进程绑定与一次性消费，不签发真实访问权限。
- `scripts/gateway-trust-db-retained-cluster-session.mjs`：离线连接替身装配，复用固定 psql 参数和初始事务审核器，不启动真实进程。
- `scripts/gateway-trust-db-host.mjs` 的 createGatewayTrustRetainedClusterHostCandidate：绑定原宿主私有登记器，不提供真实 CLI。
- `scripts/gateway-trust-db-retained-cluster-state.cases.mjs`、`scripts/gateway-trust-db-initial.cases.mjs`、`scripts/gateway-trust-db-host.cases.mjs`：核心及接线正负向回归，进入原宿主/边界专项。

## A9-07c3b2 保留成功代次凭据元数据离线候选

- `scripts/gateway-trust-db-retained-credential-metadata.mjs`：固定原数据库容器元数据观察参数、tmpfs/mountinfo/inode 双读审核、脱敏一次性宿主边界，不提供实际执行或凭据读取。
- `scripts/gateway-trust-db-host.mjs` 的 verifyGatewayTrustRetainedCredentialHostCandidate：绑定原私有登记器及离线观察替身。
- `scripts/gateway-trust-db-retained-credential-metadata.cases.mjs` 与 `scripts/gateway-trust-db-host.cases.mjs`：八项核心及一项宿主接线回归，进入原宿主专项及共享配置断言。

## A9-07c3b2 保留成功代次实际凭据元数据观察入口

- `scripts/gateway-trust-db-retained-credential-observation.mjs`：独立固定确认、原报告标准输入摘要和有界固定观察端口。
- `scripts/gateway-trust-db-retained-credential-observation-cli.mjs`：复用原回执、镜像身份和私有宿主登记的独立实际元数据观察候选，默认质量链外显式授权，不读取凭据内容或访问数据库。
- `scripts/gateway-trust-db-retained-credential-observation.cases.mjs`：七项原生离线及实际子进程拒绝回归，进入原宿主专项。实际容器观察需另行授权与验收。

## A9-07c3b2 保留连接统一截止与事务四元身份

- `scripts/gateway-trust-db-retained-deadline.mjs`：同一单调截止、最多两次本地串行连接及清理预算的私有候选；无实际入口。

- `scripts/gateway-trust-db-psql.mjs`：第四参数可选接入原截止对象，约束启动、单帧及本地关闭，不改变既有默认调用。

- `scripts/gateway-trust-db-retained-identity.mjs`：固定自身事务四元身份 SQL、两次结果审核与一次性私有投影；不签发实际集群登记。

- `scripts/gateway-trust-db-retained-connection-boundary.cases.mjs`：15 项离线候选及实际本地模拟管道回归，加入 boundary 集中测试。

## A9-07c3b2 完整初始事务与后端回收离线候选

- `scripts/gateway-trust-db-retained-identity.mjs`：导出原严格单行审核器，原配对及一次性报告契约不变。

- `scripts/gateway-trust-db-retained-recovery.mjs`：原宿主范围、同一截止下两次串行初始只读事务、七次进程投影审核及脱敏回收候选；不装配真实端口。

- `scripts/gateway-trust-db-retained-recovery.cases.mjs`：12 项本地模拟管道与宿主/进程替身回归，纳入 boundary 集中测试。

## A9-07c3b2 原子描述符及封印副本离线契约

- `scripts/gateway-trust-db-retained-credential-boundary.mjs`：固定宿主范围与合成四阶段证据审核，目录/文件描述符对象身份、封印副本和重新打开/释放名册；复用原截止，仅离线，不打开真实文件或返回凭据。

- `scripts/gateway-trust-db-retained-credential-boundary.cases.mjs`：18 项 Node 原生合成投影回归，覆盖身份、严格形状、描述符/封印漂移、重入、迟到、释放失败及末次宿主复核；纳入 boundary 集中测试。

## A9-07c3b2 持续进程身份持有及回收离线契约

- `scripts/gateway-trust-db-retained-process-boundary.mjs`：同一原宿主范围下七次固定进程证据与释放名册审核，三个进程、六个合成句柄、命名空间/挂载/事务绑定、回收与末次宿主复核；不执行实际 pidfd、procfs 或数据库操作。
- `scripts/gateway-trust-db-retained-process-boundary.cases.mjs`：27 项 Node 合成回归，接入原 boundary 集中测试。

### 2026-12-15 · A9-07c3b2 E-306 凭据描述符逐阶段登记及释放门禁修正

- `scripts/gateway-trust-db-retained-credential-boundary.mjs`：各阶段立即登记已验证句柄，失败路径释放名册仍须覆盖原句柄，成功保持原五项精确顺序。
- `scripts/gateway-trust-db-retained-credential-boundary.cases.mjs`：增加六组 E-306 回归，当前总计 24 项，V8 适配通过，原生 Node 与 Windows 正式质量验收待执行。无新增真实执行器或依赖。

## A9-07c3b2 统一离线取证装配候选

- `scripts/gateway-trust-db-retained-assembly.mjs`：单一原宿主消费与 60 秒截止，五个凭据描述符合成对象贯穿两个串行固定只读事务；同管道四元身份与六个持续进程句柄匹配，独立回收、逆序进程释放、凭据释放和末次宿主复核。无真实执行器或可转交授权。
- `scripts/gateway-trust-db-retained-credential-boundary.mjs`、`scripts/gateway-trust-db-retained-process-boundary.mjs`、`scripts/gateway-trust-db-retained-recovery.mjs`：追加统一离线范围内部审核复用出口，保留原独立候选及固定 SQL。
- `scripts/gateway-trust-db-retained-recovery.cases.mjs`：原 12 项加联合 12 项，共 24 项，原 boundary 入口不变；实际候选 V8 适配 24/24，原生 Node、类型、Windows 正式验收待执行。

## A9-07c3b2 原生合成能力自检候选

- 原子描述符、持续进程及统一装配在 `05051020` 对应 Windows 格式化工作区正式 75/75，E-306 关闭；实际凭据及数据库门禁不变。
- `scripts/gateway-trust-db-native-capabilities.c`：固定 Linux C17 合成自检，不接受实际凭据、任意路径或外部 PID；限定数值身份、权限、openat2/statx、memfd 封印及 fork 继承、pidfd 自建子进程回收；协作原生编译及 10 项进程回归通过，源 Blob 与实际测试字节一致。
- `deploy/docker/Dockerfile.gateway-trust-native-capability`：独立固定编译基础、源码摘要与静态二进制配方；scratch 最终镜像、默认无参数拒绝、无数据库卷或入口；未构建或运行。详见 ADR-0080 §11.8.152。

### 2026-12-15 · A9-07c3b2 独立原生能力镜像固定构建与归档审核

- `scripts/gateway-trust-db-native-capability-image.mjs`：固定材料、构建回执、OCI 归档、层、权限及静态 ELF 审核。
- `scripts/gateway-trust-db-native-capability-run.mjs`：固定构建/归档审核两个独立确认入口、独立证据目录与本地镜像身份复核。
- `scripts/gateway-trust-db-native-capability-image.cases.mjs`：10 组原生 Node 回归（Docker 端口使用替身），纳入 `test:gateway:trust:boundary` 和共享配置精确断言。
- `scripts/gateway-trust-db-native-build-run.mjs`：仅导出既有默认构建器检查，供新独立编排复用。

独立 scratch 镜像的实际构建、导出与运行隔离均未通过实机验收；详见 ADR-0080 §11.8.153。

### 2026-12-15 · A9-07c3b2 保留归档实机验收及独立合成隔离计划候选

- `scripts/gateway-trust-db-native-capability-isolation.mjs`：只读复验固定实机归档、原始证据、独立审核回执、本地镜像、内置 seccomp 及专用资源空基线；输出候选计划摘要，不创建或启动资源。
- `scripts/gateway-trust-db-native-capability-isolation.cases.mjs`：9 组真实 Node/文件系统与合成 Docker/审核器回归；统一测试链 `test:gateway:trust:boundary`。

原 20 项专项及实际归档验收完成；本批实际只读计划待 Windows 验收。详见 ADR-0080 §11.8.158。

### 2026-12-15 · A9-07c3b2 E-310 正式关闭及独立停止态创建候选

- [原隔离计划](../scripts/gateway-trust-db-native-capability-isolation.mjs)：保留原空基线，新增创建后固定完整 ID、双次专用资源名册及原件复读，不签发启动授权。
- [停止态候选](../scripts/gateway-trust-db-native-capability-stopped.mjs)：固定单次创建、独占意图及回执、停止态配置审核和脱敏诊断；实际创建须单独批准。
- [隔离专项](../scripts/gateway-trust-db-native-capability-isolation.cases.mjs) 增三项，[停止态专项](../scripts/gateway-trust-db-native-capability-stopped.cases.mjs) 新增十项；联合 22/22，接入原 boundary 测试及共享配置断言。实际 Docker 和正式全仓质量仍待验收。

### 2026-12-15 · A9-07c3b2 独立原生能力运行核验候选

- [运行核验](../scripts/gateway-trust-db-native-capability-runtime.mjs)：固定已验收停止态容器，原件回执与宿主复验、独占一次运行意图、附着成功帧、退出及日志双重核验，失败保留现场，不签发启动或生产准入。
- [运行专项](../scripts/gateway-trust-db-native-capability-runtime.cases.mjs)：6 组实际原生 Node 合成端口回归，接入原 boundary 集中入口；真实 Docker 运行待单独授权。

### 2026-12-15 · A9-07c3b2 E-312 V2 独立隔离修正实现候选

- [V2 独立计划与停止态候选](../scripts/gateway-trust-db-native-capability-v2.mjs)：仅固定计划、创建确认；原证据及两代名册复验，显式禁用单文件日志压缩、独立空日志核验、独占新意图及回执。无真实运行 CLI。
- [原隔离契约](../scripts/gateway-trust-db-native-capability-isolation.mjs)、[停止态审核](../scripts/gateway-trust-db-native-capability-stopped.mjs)、[运行审核](../scripts/gateway-trust-db-native-capability-runtime.mjs)：复用既有门禁，新增固定 V2 配置及回执审核，V1 历史语义保留。
- [V2 专项](../scripts/gateway-trust-db-native-capability-v2.cases.mjs)：新增 7 项，接入原 boundary 测试及共享配置断言。真实 V2 计划、创建和运行仍分别待验收。

### 2026-12-15 · A9-07c3b2 E-312 V2 实机停止态通过及固定自检运行入口候选

- [固定 V2 实机自检入口](../scripts/gateway-trust-db-native-capability-runtime-v2.mjs)：绑定已实测新停止态回执，独占运行证据及唯一一次附着启动，复用原运行门禁。
- [独立运行接线专项](../scripts/gateway-trust-db-native-capability-runtime-v2.cases.mjs)：8 项，接入原 boundary 入口及共享配置，正式集中 21 项待验收，实际自检待独立确认。
- 旧 V1 及 V2 计划/创建入口保留，不重复创建或恢复 V1 执行授权。

### 2026-12-15 · A9-07c3b2 V2 实机附着自检拒绝及独立只读诊断（E-314）

- [V2 独立失败现场观察](../scripts/gateway-trust-db-native-capability-failure-v2.mjs)：只读固定附着失败原件、容器状态及适用日志摘要；不签发运行成功回执。
- [只读诊断专项](../scripts/gateway-trust-db-native-capability-failure-v2.cases.mjs)：7 组，接入原 boundary 及共享配置；真实只读现场取证待维护者执行。

### 2026-12-15 · A9-07c3b2 E-314 V2 实际退出阶段与主组重复表示候选

- [V2 独立失败现场观察](../scripts/gateway-trust-db-native-capability-failure-v2.mjs) 正式 Windows 专项 7/7 及实际只读观察通过，固定容器 exited/退出 3，未签发成功回执。
- [固定原 C](../scripts/gateway-trust-db-native-capabilities.c) 的 identity() 拒绝阶段已定位；主 GID 重复表示为有上游源码及局部 Linux 实验证据支持的候选原因，原代码与镜像保持冻结。
- 新代次源文件及执行入口尚未实施，详见 ADR-0080 §11.8.171。

### 2026-12-15 · A9-07c3b2 V3 独立原生材料与构建归档候选

- [V3 原生自检源码](../scripts/gateway-trust-db-native-capabilities-v3.c) 及 [独立镜像配方](../deploy/docker/Dockerfile.gateway-trust-native-capability-v3)：独立固定材料及身份退出阶段，原 C 和原配方保持冻结。
- [V3 构建及归档入口](../scripts/gateway-trust-db-native-capability-build-v3.mjs)：复用固定原件观察，绑定完整 V2 失败投影，前后核验新代次专用资源名册；仅构建或归档，无创建/启动命令。
- [共享镜像审核](../scripts/gateway-trust-db-native-capability-image.mjs)、[共享编排](../scripts/gateway-trust-db-native-capability-run.mjs) 及 [V2 固定只读观察](../scripts/gateway-trust-db-native-capability-failure-v2.mjs)：复用原门禁并严格区分代次。
- [新增 V3 固定入口专项](../scripts/gateway-trust-db-native-capability-build-v3.cases.mjs) 7 项及 [共享镜像专项](../scripts/gateway-trust-db-native-capability-image.cases.mjs) 新增 4 项。正式集中 38 项待 Windows 验收，详见 ADR-0080 §11.8.172。

### 2026-12-15 · A9-07c3b2 V3 固定只读隔离计划候选

- `scripts/gateway-trust-db-native-capability-plan-v3.mjs`：固定本机 V3 只读隔离计划，复验六文件原件、V1/V2 历史、宿主及镜像身份，输出绑定摘要，无创建或运行入口。
- `scripts/gateway-trust-db-native-capability-plan-v3.cases.mjs`：独立离线计划回归，接入 `test:gateway:trust:boundary`，不使用真实 Docker 或数据库。

### 2026-12-15 · A9-07c3b2 V3 实际只读计划验收与停止态创建候选

- `scripts/gateway-trust-db-native-capability-stopped-v3.mjs`：固定 V3 停止态独立创建、实际计划摘要绑定、独占意图、单次创建、两次 inspect、独立日志及原件复验；无运行入口。
- `scripts/gateway-trust-db-native-capability-stopped-v3.cases.mjs`：新增 13 项合成编排、实际临时目录及确认回归，接入 boundary。

### 2026-12-15 · A9-07c3b2 V3 独立内核能力自检接线候选

- `scripts/gateway-trust-db-native-capability-runtime-evidence-v3.mjs`：固定实际绑定、协议、独占运行意图和附着/成功回执，真实证据对象登记与阶段化文件复验。
- `scripts/gateway-trust-db-native-capability-runtime-v3.mjs`：独立 V3 运行候选及固定 CLI，仅允许已绑定新容器一次附着，独立日志和退出复验；不开放数据库访问。
- `scripts/gateway-trust-db-native-capability-plan-v3.mjs`：保留原计划和停止态创建边界，增加仅接受本次登记证据的 V3 运行只读复验。
- `scripts/gateway-trust-db-native-capability-runtime-v3.cases.mjs`：12 项专项定义，接入 boundary。真实启动与正式集中质量仍待验收。
