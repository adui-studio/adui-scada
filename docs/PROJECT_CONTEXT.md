# ADui SCADA · 长期项目上下文

> 2026-12-08 研发路线治理：维护者要求锁定原有研发路线，禁止 AI 反复调整研发目标。总路线、阶段编号、原任务及编号冲突见 [ROADMAP.md](ROADMAP.md)；本文件保留实际进度与验收事实，不再另行定义路线。已合并的扩展成果保留，Sparkplug 深度取证仍按既有决定暂缓，A9-07 已验收的离线步骤不得重复开发，未取得的生产及工业安全权限保持拒绝。本文历史记录只供追溯，不据旧记录重启已关闭工作。

> 2026-12-09 竞品证据刷新：Voltrus SCADA 已按 main 固定提交 `0d83c33402e689ffdc0272f3bb106de33c528db2`（v0.55.2）重新静态核查；协议成熟度、IEC 104、SNMPv2c 与 SNMPv3、Modbus RTU 及 IEC 61850 MMS 的区别见 [GATEWAY_PROTOCOL_ROADMAP.md](GATEWAY_PROTOCOL_ROADMAP.md)。本次不改变既定 A9 路线。

> 2026-11-27 原生收敛： PR #249 已通过维护者 Windows 增量验收 157/157 及真实只读原生根模块烟测，合并提交 `0c27ffa6ddd7348652af6e353da8e5648af645b1`。本分支删除旧数据库服务、候选仓储与历史迁移实验，保留原生会话、OIDC、工程版本、发布、ACL、安全审计和历史归档业务。依赖锁与 Windows 全量验收待完成，不将本分支登记为通过。

> 2026-11-27 最新决策：维护者已删除旧开发数据库环境，停止历史迁移接管及专用实例实验。后续以 [ADR-0073](adr/0073-prisma8-fresh-install.md) 为准；下文旧实验记录仅供追溯，不是当前验收前置条件。

- 日期：2026-11-09
- 版本阶段：V0.1，**Web/Server 工具链、React/Vue MSI 构建及桌面安装启动/离线模拟展示已通过维护者本机验证；工业安全及生产能力仍未验收**。
- 品牌：ADui Studio。
- 结构：React/Vue 两个正式 Web 应用，共享 Core 与 Runtime 业务逻辑。Studio 与 Runtime 位于同一个 Web 应用、不同功能模块。

## 已实现的源码

- Vite+ / pnpm Monorepo、现有 Agent 工程文档、Skills。
- `packages/core` 工程 Schema 校验、Tag 状态、SVG 和模拟器。
- `packages/runtime` 只读 SSE、快照/增量、STALE 质量、重连逻辑。
- `apps/web-react` / `apps/web-vue` 两个最小 Web Runtime，分别参考各自默认模板。
- 根 Catalog 管理 TypeScript 6.0.3、Vitest、Vue/React、NestJS 及 Tauri CLI 的 JS 依赖；Core/Runtime/Server 测试统一 Vitest。
- 新增根目录唯一 `.editorconfig`，以及 `@adui/tsconfig`、`@adui/tooling` 两个共享规范包，Web/Server/Core/Runtime 通过各自入口继承配置。
- `apps/server`：参考 NestJS 12 默认 ESM 模板创建模块化 Server，仅 GET /health 本地进程探针。
- `apps/desktop`：参考 Tauri 2 模板创建 Rust 桌面壳，默认嵌入 React Web，支持 Vue 配置覆盖，未提供特权设备命令。

## 尚未交付

完整 Studio 编辑器（V0.2 仅实现首批本地操作）、生产业务后端接口、真实网关、报警/历史、工程发布、Tauri 生产离线运行能力、3D、数据库、认证授权、真实协议与现场性能/安全验证。
当前两个 Web 应用不包含编辑器，亦不能作为现场 SCADA 使用。

## 当前未完成的验收

- React/Vue MSI 已在维护者 Windows 环境安装并启动成功；仍需在全新 Windows 环境验证卸载、升级、兼容性及长期运行。两个构建共用安装包名称/产品标识，不支持默认并行安装。
- React 桌面离线模拟已截图验证 STALE 状态；仍需核验 STALE → GOOD 恢复全过程、Vue 相同阶段以及 Web 开发 SSE 的连接/断线语义。MSI 使用共享 Core 离线模拟，不内置 HTTP SSE 服务。
- 核对 Cargo.lock 与 pnpm-lock.yaml 的实际提交状态，确保构建可重现。
- 明确开源许可证、生产工业安全准入与真实网关的隔离边界。

[工具链](V0.1_TOOLCHAIN.md) · [Harness](HARNESS.md) · [代码地图](CODEBASE_MAP.md)

## 2026-11-09 · 首轮 Windows 质量检查反馈

`pnpm install`、`pnpm run deps:check`、`pnpm run config:check` 已由维护者运行成功。
`pnpm run ready` 首先被格式差异阻断；`vp check --fix` 暴露 7 个类型错误与 1 个测试规则警告。已对源代码和共享格式忽略规则做针对性修复，**等待维护者本机复验**。

## 2026-11-09 · Windows 桌面打包更新

React Web 与 Rust Release 编译成功，Windows WiX 已输出 MSI 文件；NSIS 依赖文件 `nsis_tauri_utils.dll` 下载遇到 HTTP 504，导致原先的 all-targets 打包命令失败。已新增 React/Vue 单独构建 MSI 的命令以绕过非必需的 NSIS 下载。维护者随后已成功构建两套 Release MSI；MSI 尚未完成独立安装及实时监控验收。

## 2026-11-09 · 双框架 MSI 构建验收成功

维护者已在 Windows 实际运行 `pnpm run desktop:build:react:msi` 和 `pnpm run desktop:build:vue:msi`，Tauri 日志均显示 Rust Release 编译成功以及 `Finished 1 bundle`。React MSI 1.92 MiB，Vue MSI 1.88 MiB，均使用 `ADui SCADA_0.1.0_x64_en-US.msi` 文件名；后构建可能覆盖前一个同名文件。此里程碑为**构建通过**，不等于安装测试、NSIS 打包或现场生产能力通过。

## 2026-11-09 · Vue MSI 安装首测与离线模拟修复

维护者提供的截图确认 Vue MSI **可以安装并启动桌面窗口**，但监控页出现 `Unexpected token '<'`：Tauri 发布版不包含 Vite 的 `/demo` 开发代理，工程请求实际得到 HTML。故安装启动通过、Runtime 数据链路未通过。

本轮在共享 Core/Runtime 添加显式离线模拟分支，并让两套 Tauri Web 构建使用 `--mode desktop`：共享水处理工程、模拟数据、`STALE` 状态，不访问 PLC/DCS，不注册额外 Tauri 权限。原浏览器开发 SSE 链路保持不变，网页正式后端连接仍未开发。本修复源代码已进入 PR，**Windows 重新构建、安装和实际数据演示待验证**。

## 2026-11-09 · Vue / React MSI 安装运行验收

维护者确认两套 MSI 均已完成安装并可启动桌面窗口。Vue 截图显示 `SIMULATION` 状态、水处理 SVG 和三项模拟数据（含 `GOOD` 品质）；React 截图显示同一水处理 SVG 在离线模拟中断阶段将数值及设备质量标为 `STALE`，旧值没有伪装为实时 `GOOD`。

因此 V0.1 的**双框架桌面安装与模拟运行里程碑已达成**。截图没有涵盖完整断线恢复循环、卸载升级或干净环境复现；本轮不能认定现场工业协议、生产运行、设备安全或完整 SCADA 系统已经验收。

## 2026-11-09 · STALE → GOOD 自动恢复人工验收通过

维护者继续运行桌面离线模拟后确认，模拟断线期间 `STALE` 正确展示，并能够按预期恢复 `GOOD`。至此 V0.1 React/Vue 桌面模拟的构建、安装、显示及质量恢复主要演示链路均获人工确认。该结论不涵盖生产设备、工业协议、真实网络故障恢复、系统升级与安全认证，PR 合并应另经代码审查。

## 2026-11-09 · Docker 部署能力预留

响应未来 Docker 部署目标，新增 `deploy/docker/` 下的 Compose 演示拓扑（React Web、Vue Web、NestJS 健康检查、Node SSE 模拟器），共享 Node 24 + pnpm workspace 构建，并通过 Nginx 为两端提供同源 `/demo` 接口。仅将 Web 的 8080/8081 映射到宿主机 loopback，不将模拟器和 Server 公开发布；所有真实网关、数据库、认证、生产 API、正式 Docker 发布流程均尚未实现。

当前状态：**配置/源码已补充，未在实际 Docker 环境构建或启动**。后续验收参见 [Docker 演示说明](../deploy/docker/README.md)。Tauri Windows MSI 继续独立发行。

## 2026-11-09 · 开发环境与部署环境变量规范

新增 `.env.example`（根 Docker 端口模板），以及 React、Vue、NestJS、SSE 模拟服务各自的 `.env.example`。前端 Vite 开发服务器读 `SCADA_*`；NestJS 与 SSE 服务通过 Node 内置 `loadEnvFile` 加载可选的本地变量；Docker Compose 开放的仅为可自定义的 loopback Web 端口。

新增 `pnpm run env:check`，作为 `ready` 的前置检查。相关设计见 [环境变量说明](ENVIRONMENT.md) 与 [ADR-0008](adr/0008-env-configuration.md)。**当前仅提交开发配置代码及文档，等待维护者本机复验。**

## 2026-11-09 · V0.2 共享 SVG Studio 首批开发

在已合并的 V0.1 `main` 基线上新建 `feat/v0.2-svg-editor-foundation`，新增 `@adui/scada-core/editor` 框架无关编辑命令和单元测试，React/Vue Studio 双版本：图元选择、拖动及方向微调、Label 文案、撤销重做、本地 JSON 导入导出。现有 Runtime 仍按需独立加载，Demo/SSE/Docker/Tauri 默认运行监控入口不变。

**实际实现范围仅为本地首批编辑交互**，不包含服务端工程保存/版本发布、缩放、对齐、图层、复杂图元编辑、正式工业设备数据。开发分支仍待维护者本机 `pnpm run ready` 及两套框架交互测试，不得提前标记 V0.2 完成。

## 2026-11-09 · V0.2 编辑器互通验收与配置收敛

维护者实际验证 **React → Vue → React** 本地工程 JSON 往返，节点和 Tag 绑定一致，记录为已完成的人工交互验收；不扩展成全部 FR-013 或反向链路完成。

Windows 使用 `vp check --fix` 时大量 CRLF → LF，分析后保留项目的 LF 规范并增加 `.gitattributes` 强制检出 LF，避免重复格式化；.bat/.cmd 例外。将原本五处 `.env.example` 收敛为根目录唯一模板，各应用和 Docker 都读取根 `.env`；Nginx 上游端口也按 Compose 注入的变量同步生成。取代 ADR-0008 的分散环境方案，详见 [ADR-0010](adr/0010-root-env-lf.md)。

当前本轮代码修改尚待 Windows `pnpm run ready` 与 Docker 回归，不能将配置变更视为已运行成功。GitHub PR #4 仍为 Draft，main 不变。

维护者此前已确认 V0.1 Docker 本地演示成功运行；这项验收发生在本轮单一根 `.env` 和 Nginx 端口模板变更之前。本次 Docker 变更不能沿用旧结果，需重新验收。

## 2026-11-09 · V0.2 第二批画布能力开发

在 PR #4（共享 Studio 第一阶段与统一根 .env）获准并通过 GitHub Squash Merge 后，从最新 main `d0a6db5` 新建 `feat/v0.2-editor-canvas-operations`。新增共享 Core 多选/移动/对齐/图层排序及受控图元增删，并同步接入 React/Vue 的缩放与工具按钮。

**已提交源码的实现状态不等于通过本机验收**；新增 Core 用例、Vite+ 格式和 TS6、Web 双构建、双框架手动体验与 JSON 往返均需开发者在 Windows 实际执行后才能标记通过。本阶段不实现正式工程保存、网关或设备写入。

## 2026-11-09 · V0.2 框选与快捷键开发

在 PR #5 分支继续开发 Core 的 `findNodesInRect` 与原子 `selectMany`；React/Vue 两端增加框选 UI 和仅在 Studio 生命周期内有效的键盘操作。缩放和选择仍不持久化，不改变 Runtime、工业网关边界或工程 Schema。新增 5 个单元用例，共 22 个编辑器用例。

尚未获得本轮 Windows `ready`、浏览器操作、反向跨框架 JSON 往返的验收证据；PR #5 保持 Draft，不合并 main。

## 2026-11-10 · V0.2 Windows 回归测试阻塞

维护者执行 `pnpm run ready` 时，依赖/配置/根 .env/LF/Vite+ 检查及 React/Vue/NestJS 类型检查已通过；22 个编辑器单测及其他 Core/Runtime 共 41 项通过。NestJS Controller 单测在 5 秒时限超时，导致 **41/42 通过、ready 未通过**，E2E/文档/构建未执行。本次为减少不必要的测试启动成本，将 Controller 单测改为直接构造依赖并断言返回值，保留原 E2E 测试覆盖 Nest 容器与 HTTP 路由。不更改服务端业务代码或测试全局超时。

**状态：修复代码待本机 `pnpm run ready` 复验。PR #5 继续 Draft，不合并 main。**

## 2026-11-10 · 统一自有提示与测试描述为简体中文

维护者明确要求自有 `throw`、测试名称、日志、注释、JSDoc 等全部使用中文。本次在 V0.2 PR #5 开发分支统一 Core/Runtime/Studio/NestJS/示例服务/校验脚本/Docker/Tauri 的自有文案，同时保持工程 Schema、Tag ID、协议状态和 HTTP 路由不变。新增共享的 Tag 质量和 Runtime 状态中文显示名称，React/Vue 与 SVG 同步使用；单元测试名称与断言也随错误文案一起更新。

新增 `messages:check` 质量入口，并由 `ready` 执行，约束未来自有文案。仍需维护者本机测试所有修改；尚未提供本轮 `ready` 成功证据，PR #5 继续保持 Draft。

## 2026-11-10 · V0.2 画布网格与吸附开发

从已合并 PR #5 的 `main` 提交 `15f80ab` 开始下一批编辑器增强，分支 `feat/v0.2-canvas-grid-snap-guides`。新增独立共享 `snap.ts` 的网格与图元参考线吸附计算，Vue/React 采用相同拖动预览和提交位移；默认显示 20 单位网格，网格吸附、图元吸附可独立开关，参考线只在拖动时显示。

本批只处理视图和已有图元位置，工程 JSON、Tag ID、设备协议及 Runtime 保持不变；尚不包含属性尺寸/旋转面板、页面管理、保存发布。新增单元测试和自有中文文案，仍需维护者 Windows `pnpm run ready` 与两套 Studio 交互验收，不能预先声明测试通过。

## 2026-11-10 · 网格吸附小数边界一致性修复

复核 V0.2 画布吸附时发现：原 `resolveDragSnap` 对已限制在画布范围内的小数位移再次取整，可能造成拖动预览的落点与 `withNodesTranslated` 实际提交位置不一致。现调整为与共享 Core 一致的“先取整，再按精确边界截断”，分别增加靠近左、右小数边界的单元回归用例。不修改工程 Schema、双框架接口或工业数据链路。本修复仅完成源码/边界逻辑检查，新增测试及完整 `pnpm run ready` 仍待本机实际执行。

## 2026-11-10 · V0.2 网格编辑器 `ready` 格式化阻塞

维护者 Windows 首次执行本批 `pnpm run ready`：Catalog、共享配置、环境/LF 和中文文案检查通过；`vp check` 因 React Studio 的 JSX 网格叠加条件表达式缺少 `}` 而无法解析，同时列出 Vue Studio 与吸附测试的格式差异。本批的 TS、Vitest、E2E 和 Web/NestJS 构建尚未开始。本轮已直接修复 PR #6 分支中的 React 语法及相关格式，等待重新执行 `ready` 的完整结果，**不得把该次失败记录为测试通过**。

## 2026-11-10 · 吸附边界单元测试反馈

维护者再次执行 V0.2 `pnpm run ready`，前置环境、中文文案检查、格式/Lint 和双 Web/Server 类型检查均通过；57 个单测中 2 项小数边界失败（55 项通过）。根因是吸附提供的精确边界位移传入 `DocumentEditor.moveBy` 后，又被共享 `withNodesTranslated` 取整为 0。已在原 PR #6 分支修复边界端点保留逻辑、增加相应回归测试并更新详细设计；尚未运行修复后的 Vitest/ready，未开展 E2E 或构建，暂不合并。

## 2026-11-10 · V0.2 质量链复验结果（用户 Windows 日志）

维护者在当前功能分支提供 `pnpm run ready` 日志：环境、中文文案、Vite+ 格式检查（124 文件）、Lint/静态检查（49 文件）、React/Vue 与 NestJS 类型检查均通过；**59 项单元测试全部通过、2 项 NestJS E2E 全部通过**，27 个 Markdown 文档检查通过，React/Vue Web 构建成功。终端已输出 `nest build`，但未包含最终退出状态，不将 NestJS 构建记为已确认成功。尚未收到网格、吸附、拖动、缩放、撤销/重做、跨框架 JSON 双向互通的浏览器实测结论。PR #6 继续保持 Draft，不合并 main。

## 2026-11-10 · V0.2 双框架画布交互验收确认

维护者已回复「验收完成」，据此将 V0.2 第四批网格/图元吸附/辅助线的 Vue/React 七项交互验收记录为**维护者确认通过**：网格与开关、吸附辅助线、多选整体拖动、缩放、边界与撤销重做、React→Vue→React JSON/Tag 互通、Runtime 模拟数据显示。此声明不自动扩大为正式工业现场验收。

之前的 Windows `pnpm run ready` 输出明确确认：59 项单测及 2 项 NestJS E2E 全部通过，双前端构建和各项静态质量检查通过；`nest build` 尚未提供最终退出状态。当前仍不包含生产设备接入、网关、正式工程发布或 Docker/Tauri 专项回归。PR #6 暂维持 Draft，`main` 不变，等待明确合并指令。

## 2026-11-10 · V0.2 第五批图元位置、尺寸与旋转属性编辑

在上一批网格与吸附 PR #6 完成维护者交互验收但尚未合并 main 的情况下，从其已确认的分支提交 `5537033` 创建后续功能分支 `feat/v0.2-node-transform-properties`，避免未经授权合并 main。新增共享 Core 几何属性编辑纯函数、原子命令及 6 项单元测试；Vue/React 同步添加五个数值输入的单选属性面板与统一样式。工程 JSON 使用既有 `transform` 字段，不增加 Schema 版本、依赖或工业设备控制。

验收范围为合法手工输入、越界与非法输入拒绝、撤销/重做、两框架 JSON 互通和旧 Runtime 回归。**本批未实际运行 Vite+/类型检查/测试/构建；此前 PR #6 的质量通过记录不自动继承为本分支通过**。新 PR 先保持 Draft，待维护者 Windows 验证后再讨论合并。

## 2026-11-10 · V0.2 第五批测试状态反馈

维护者对 PR #7 所属图元几何属性编辑任务回复「测试完成」。当前未提供完整 `pnpm run ready` 退出状态、65 项预计单测的实际运行结果或六项双框架交互用例的逐项结论，故记录为**已反馈测试完成，是否全部通过待明确确认**。PR #7 继续保持 Draft，基于尚未合并的 PR #6 分支开发；不改动 main，不扩展为工业现场验收。

## 2026-11-10 · 第五批维护者确认全部通过

维护者针对 V0.2 第五批「图元位置、尺寸与旋转属性编辑」明确回复「全部通过」，即确认本地 `pnpm run ready` 及 Vue/React 六项交互测试无错误。本批功能的测试和双框架交互验收可记录为**维护者确认通过**，不是 Agent 亲自执行所得的自动化记录。未提供实际单测数量与原始命令日志，因此不将预计 65 项当作已独立核对的统计；此次文档提交后也未重新运行检查。PR #7 为基于 PR #6 分支的 Draft，二者均未经授权合并至 main；工业现场、Docker 和 Tauri 专项验收不在此次范围内。

## 2026-11-10 · V0.2 第六批：SVG 四角缩放与旋转

在 PR #6 和 PR #7 经维护者人工验收但尚未获授权合并 `main` 的前提下，从 PR #7 最新已验收分支创建 `feat/v0.2-transform-handles`，继续开发 SVG 单图元四角缩放、旋转控制点和原子撤销。核心 `transform-gesture.ts` 计算旋转图元局部缩放，React/Vue 用同一组共享数学函数并提供一致的控制点样式；错误候选保留最后合法预览，松开提交一次，Shift 旋转以 15° 吸附。

新增 12 项纯 Core 单测，单测源码预计 77 项；`ScadaDocument 0.1.0`、Tag ID/绑定、工业安全与 Runtime 不变。此为新开发分支的源码状态，**尚未运行本批 `pnpm run ready` 或真实双框架浏览器验收**，不提前认定验证通过；继续使用 Draft PR，不擅自合并上一批或主分支。

## 2026-11-10 · 第六批验收反馈与旋转鼠标样式优化

维护者确认 PR #8 第六批 SVG 四角缩放和旋转功能验收通过，同时提出「旋转鼠标样式更换」。基于其已存在的格式化提交继续最小修改：新增统一 `assets/cursors/rotate.svg`，React/Vue Studio 旋转控制点和旋转拖动状态改为环形旋转光标，结束或取消时清除状态。未更改几何计算、工程 Schema、Tag、Runtime 或工业安全边界。**光标修改发生在维护者验收之后，新的质量检查与实际浏览器验证仍待执行**；PR #6、#7、#8 保持 Draft，未合并 main。

## 2026-11-10 · 旋转光标变更后的质量链复验

维护者 Windows 日志已确认 `pnpm run ready` 的依赖/配置/环境/中文文案、128 文件格式、51 文件静态检查、React/Vue/NestJS 类型检查、**77/77 单测（8 文件）**、**2/2 E2E**、29 个 Markdown 文档检查和 React/Vue 构建通过；此前新增的 12 项缩放旋转手柄测试均通过。终端停在 `nest build` 输出，缺少该构建最终退出状态。仓库当前分支 `feat/v0.2-transform-handles` 已包含维护者的代码格式化提交 `00a179a`（仅涉及 Vue/React Studio CSS），无需重做其格式修改。新旋转 SVG 光标在实际浏览器中的完整悬停/拖动/取消反馈仍未收到。PR #8 保持 Draft，未合并 main；工业现场安全及 Docker/Tauri 不包含在本次复验。

## 2026-11-10 · 旋转光标 UI 验收确认

维护者回复「旋转光标正常」，确认第六批后续变更的双框架旋转箭头光标交互通过人工验收。先前本地日志已确认 77/77 单测、2/2 E2E、格式/Lint/类型检查、文档检查及双 Web 构建通过，惟 `nest build` 最终退出状态没有出现在所提供日志中。PR #8 的用户端交互项现已确认完成。PR #6～#8 继续保持 Draft，未经明确授权不合并 `main`；工业现场安全验收不在此次范围内。

## 2026-11-10 · V0.2 第七批八方向缩放开始开发

上一批 PR #6/#7/#8 已由维护者授权按序合并到 `main`（最新合并提交 `cc442bf`），维护者随后给出 77/77 单测、2/2 E2E、双框架与 NestJS 构建结果，其中 NestJS 独立构建退出码为 0。本批从该 `main` 创建独立 `feat/v0.2-eight-direction-resize`，为 Vue/React SVG Studio 增加四边中点缩放，扩展为八方向，并保持已实现的旋转和四角交互。

共享 Core 增加统一手柄坐标与中文 Aria 名称；旋转图元单轴缩放按尺寸投影中心变化固定对侧边中点，忽略垂直于缩放轴的鼠标位移；工程 JSON、Tag 绑定及工业安全边界不变。新增 7 项测试，整仓预计 84 项。**本批未在维护者 Windows 上执行完整检查或浏览器验收**，先以 Draft PR 交付，不合并 main。

## 2026-11-10 · V0.2 第七批维护者验收通过

维护者确认 PR #9 的八方向缩放功能「验收通过」，涵盖 Vue/React 单选八个控制点、边中点单轴缩放、旋转后对侧锚点、合法预览和撤销重做、工程 JSON/Tag 互通及原只读 Runtime 回归。验收确认来源于维护者，未提供原始 `pnpm run ready` 命令日志或实际单测统计；预计 84 项仅为源码计算值，不等同于已独立核对数量。当前功能分支还包含维护者格式提交 `82042df`。本批维持 PR #9 Draft，不自动沿用前次 PR #6～#8 的合并授权，`main` 继续保持 `cc442bf`。

## 2026-11-10 · V0.2 第八批 Shift 等比例缩放

PR #9 的八方向缩放已根据维护者明确授权以 Merge commit 合并到 `main`，合并提交 `47ca2f4`。本批在该基线创建独立开发分支 `feat/v0.2-aspect-ratio-resize`，为 Vue/React Studio 八方向缩放增加按住 Shift 锁定图元原有宽高比例，同时保持已实现的 Shift 旋转 15° 吸附、撤销/重做、只读 Runtime 和跨框架 JSON/Tag 互通。

新增 9 项 Core 回归用例，整仓源码单测预计 93 项；通过静态检查和独立数值算例核对了目标数学公式，但**尚未运行当前分支真实完整质量链和 Vue/React 浏览器验收**。Schema、依赖、工业通信和服务端持久化不变。本批以 Draft PR 提交，不擅自合并 `main`。

## 2026-11-10 · 第八批首轮测试及两条 Lint 警告修复

维护者 Windows 日志确认本批 **93/93 单测、2/2 E2E、130 文件格式、React/Vue/NestJS 类型检查、31 份文档和两套 Web 构建通过**。`vp check` 报告 0 错误、2 条 Vitest 警告（`toThrow()` 缺少匹配条件），不视为零警告检查全部通过。已在功能分支将两处断言改为 `toThrow(/画布范围/)`，提交 `1c1279b`；本次修复未改几何或工业安全逻辑。最后 `nest build` 缺少退出码，真实 Vue/React 等比例缩放交互没有新的验收确认。**最新修复及文档提交后的质量检查仍待重新运行**，PR #10 保持 Draft，`main` 未改动。

## 2026-11-10 · 第八批完整 ready 复验通过，交互验收待确认

维护者在 `toThrow(/画布范围/)` 修复后重新执行 `pnpm run ready`，并给出最终 **退出码 0**。**130 文件格式检查、51 文件零警告 Lint/静态检查、React/Vue/NestJS 类型检查、93/93 单元测试、2/2 NestJS E2E、31 份文档检查、双 Web 构建与 NestJS 构建均通过**。这是维护者提供的 Windows 实测日志，非 Agent 自行执行；本次新增验收文档后未重新检查。

PR #10 的自动化质量链可标记为通过；React/Vue 的 Shift 缩放、旋转锚点、撤销重做和双方向 JSON/Tag 互通仍需实际浏览器人工确认。PR 保持 Draft，`main` 暂不合并。

## 2026-11-10 · 第八批 Shift 等比例缩放交互验收完成

维护者确认「交互验收通过」：PR #10 既定六项 Vue/React 浏览器交互验收均确认完成，包括原比例、边中点主轴、旋转与缩放坐标、撤销/非法边界、双向 JSON/Tag 与只读 Runtime。此前 Windows 日志已明确 `pnpm run ready` 最终退出码为 **0**，**93/93 单元测试、2/2 E2E、51 文件零警告、React/Vue/NestJS 构建通过**。这是维护者自动化日志及人工反馈，不代表 Agent 独立运行。本次仅更新验收文档，未改变业务代码；PR #10 继续保持 Draft，`main` 尚未合并本批。工业现场验收及正式发布仍未开展。

## 2026-11-10 · V0.2 第九批平面图元组合开发

在 PR #10 Shift 等比例缩放经维护者授权以 `752ef39` 合并到 `main` 后，创建 `feat/v0.2-node-grouping`。本批以平面逻辑组合 ID 实现 Vue/React 双框架组合与解组，沿用现有图元渲染、Tag 绑定和共享 Editor/Runtime 隔离。新增组合 JSON 校验、组员自动选中、纯吸附/移动组合扩展、单体编辑保护与原子历史；**新增 13 项测试，预计 106 项单测**。

本批未在 Windows 实机执行全量质量检查，也未完成 Vue/React 浏览器交互验收；从新分支提交 Draft PR，**不修改 main、不发布**。兼容性限制：`ScadaDocument 0.1.0` 新增可选 `groupId`，当前双框架共享 Parser 可以完整往返，旧版 Parser 可能丢弃组合元数据，正式 Schema 升级/迁移需另行决策。尚未建设正式工程保存/发布、工业网关或现场设备写入功能。

## 2026-11-10 · 第九批多图元逻辑组合维护者验收通过

维护者明确回复「验收通过」，确认 PR #11 既定 7 项质量及 Vue/React 交互验收清单整体完成。分支新增维护者格式整理提交 `9c06def`，声明 Vite+ 质量检查通过；未附完整 `pnpm run ready` 原始输出、单测实测项数或最终退出码，因此本批预计 106 项单测不能记为已独立验证的 106/106。

本次仅同步验收文档与 PR 清单，未变更图元组合业务代码。PR #11 继续 Draft，不自动合并 `main`；`ScadaDocument 0.1.0` 的可选 `groupId` 仍存在旧版本解析器丢失元数据的兼容性风险，后续需规划 Schema 版本与迁移。

## 2026-11-10 · V0.2 第十批 Schema 0.2.0 迁移开发

PR #11 已合并，最新 `main` 为 `3f20f10`，维护者确认该版 `pnpm run ready` **106/106 单测、2/2 E2E、零警告、退出码 0**，本地工作区干净。新分支 `feat/v0.2-schema-migration` 将工程 Schema 升至 `0.2.0`，仅允许合法 `0.1.0` 草稿通过共享 `migrateScadaDocument` 迁移，拒绝未知版本/结构字段，并保留已有 `groupId` 和 Tag 绑定。Editor 导入失败保持原状态；Vue/React 使用相同中文升级提示。

新增 **12 项**单测源码，整仓预计 **118 项**；本批**尚未执行完整质量链或双框架人工验收**。功能不改变 Runtime 工业只读边界、网关、后端持久化及工程发布。应在 Windows 验收通过后再讨论合并；Draft PR 默认分配 `@adui-dev`。

## 2026-11-10 · 第十批首次测试发现旧 SVG Fixture 并已修复

维护者 Windows `pnpm run ready` 在 Vitest 阶段失败：**115 项通过、1 个 SVG 测试文件加载失败，3 项 SVG 用例未运行**。原因是 `svg.test.ts` 测试 Fixture 固定写入 `schemaVersion: "0.1.0"`，与本批当前 Parser 仅接受 `0.2.0` 的契约冲突。依赖/配置/中文文案、133 文件格式、52 文件零警告 Lint、React/Vue/NestJS 类型检查已通过；E2E、文档检查和构建因早停未执行。

已提交测试 Fixture 最小修复 `a6e94a5`，使用共享 `SCADA_SCHEMA_VERSION`，**未改生产校验规则**。等待修复后完整质量链与浏览器验收，不将此前 115 项通过当作 118 项全部通过。PR #12 保持 Draft，仍分配 `@adui-dev`。

## 2026-11-10 · 第十批 Schema 迁移 ready 全部通过，交互验收待确认

维护者在分支格式整理提交 `c0bb653` 后提供 `pnpm run ready` 完整 Windows 日志：**118/118 单测、2/2 NestJS E2E、133 文件格式、52 文件零警告 Lint/静态检查、React/Vue/NestJS 类型检查、33 份文档校验与三端构建均通过；退出码 0**。修复后的 `svg.test.ts` **3/3** 恢复运行。该结果属于维护者真实测试，并非 Agent 本地执行。

本批自动化质量链验收完成，仍待 Vue/React 旧版工程导入升级提示、合法组合/Tag 保真、当前版双向互通、非法版本/未知字段回滚、只读 Runtime 与编辑器无回归等人工交互验收。仅记录已获证据的自动化项，不提前宣称浏览器交互通过或合并 PR #12。

## 2026-11-10 · 第十批 Schema 迁移双框架交互验收完成

维护者明确回复「验收通过」，确认 PR #12 的 Vue/React 历史 `0.1.0` 导入升级、合法组合与 Tag 保真、当前 `0.2.0` 双向 JSON 往返、非法版本/未知字段拒绝、失败导入原子性、只读 Runtime 和原编辑功能回归等**剩余六项人工验收整体通过**。此前维护者 Windows 实测 `pnpm run ready` 已完成 **118/118 单元测试、2/2 E2E、全部三端构建并退出码 0**。人工结论不是 Agent 独立浏览器验证；新增文档后未重跑完整检查。

PR #12 已具备全部七项验收结论，仍保留 Draft、分配 `@adui-dev`，等待维护者另行授权合并 `main`。本批仅解决单段 Schema `0.1.0 → 0.2.0` 的受控迁移，不代表正式发布/工业设备接入完成。

## 2026-11-10 · V0.2 第十一批浏览器工程草稿开发

在 PR #12 已合并到 `main`（`fe6581c`）后，建立 `feat/v0.2-local-drafts`。此前维护者在 Schema 迁移特性分支上运行完整 `pnpm run ready`，**118/118 单测、2/2 E2E、三端构建及退出码 0**，并确认双框架交互；该结果不代表本批或合并后 `main` 已独立复验。

本批新增无框架依赖的 `local-draft.ts`，通过 `LocalDraftStorage` 注入支持按工程 ID 保存、读取、清除浏览器草稿及校验版本、容量、完整结构。Vue/React 均提供手动按钮与覆盖/恢复/删除确认，避免页面启动时自动覆盖工程。新增 **10 项** Core 单元测试，整仓单测入口预计 **128 项**；实际 `pnpm run ready`、浏览器刷新恢复、存储异常与双框架互通仍待维护者 Windows 验证。

实现仍属浏览器临时草稿，不是服务端工程管理、正式持久化/发布、自动保存或工业网关。开发分支 Draft PR 应分配给 `@adui-dev`，未经授权不得合并 `main`。

## 2026-11-10 · 第十一批 Vite+ 检查阻塞修复（待复验）

维护者 `vp check --fix` 实际发现 Core `TextEncoder` 无类型定义 **2 处 TS2304 错误**，以及 React Effect 同步状态更新、Vitest 空 `toThrow()` **2 项 Lint 警告**；格式化完成不代表检查通过。已在 PR #13 分支提交 `6ea0c00` 修复这四项问题，并加强中文多字节的 2 MiB 容量测试，不修改生产 Schema、不新增依赖。Node 独立字节计数样例与原生 `TextEncoder` 输出一致，但尚未得到本分支全量 `ready` 实测结果。PR 保持 Draft，仍由 `@adui-dev` 验收。

## 2026-11-10 · 第十一批自动化复验进展

维护者已提供 Windows `pnpm run ready` 日志：依赖/配置/中文文案 **75 文件**、**136 文件格式**、**54 文件零警告静态检查**、React/Vue/NestJS 类型检查、**128/128 单测**、**2/2 E2E**、**34 份 Markdown** 校验和两套 Web 构建均通过。日志结尾开始执行 `nest build`，**缺少最后退出码**，暂不登记完整 `ready` 退出码 0。新增维护者格式提交 `ed6a857` 仅修改代码排版。

单独 Node UTF-8 字节计数对照已验证 ASCII、中文、Emoji、孤立代理项与大文本结果同 `TextEncoder`，但不能替代仓库质量链；Vue/React 本地草稿交互验收仍未确认。PR #13 继续 Draft、分配给 `@adui-dev`，不自动合并。

## 2026-11-10 · 第十一批本地草稿保存验收与合并授权

维护者补充 `pnpm run ready` 最终退出码 **0**。此前 Windows 完整日志确认 **128/128 单元测试、2/2 NestJS E2E、34 份文档、136 文件格式、54 文件零警告、React/Vue/NestJS 类型检查和三端构建通过**。维护者明确回复「保存验证成功，同意合并」，因此**本地草稿保存功能已确认验收且 PR #13 已获合并授权**。未收到全部六项浏览器场景的逐项独立测试记录，不能额外声称所有操作已手动复测。

该结果由维护者终端日志与人工反馈提供，不是 Agent 独立 Windows/浏览器执行。新增本次文档后尚未重新运行文档检查，服务端正式工程管理、多标签页冲突和生产现场安全不包含在本批结果中。

## 2026-11-10 · V0.2 第十二批安全自动保存开发（待验收）

在第十一批 PR #13 已合并并核对 `main` 为 `27a2229` 后，从该提交创建 `feat/v0.2-safe-autosave`。上一批维护者 Windows 实际执行 `pnpm run ready` **128/128 单测、2/2 E2E、三端构建通过、退出码 0**，并确认本地草稿保存功能；这不是第十二批的测试结果。

本批在既有 `local-draft.ts` 扩展 `LocalDraftAutoSaveSession`，统一工程脏状态、同一存储记录冲突检测与人工保存基线；Vue/React 均增加默认关闭的自动保存开关、1000 ms 防抖、浏览器跨标签页停写，以及导入/恢复/清除时暂停。现有原子 `DocumentEditor.loadDocument`、`0.2.0` Schema 和工业只读 Runtime 不变。新增 **12 项** Core 单元测试，预计整仓 **140 项**，新增 ADR-0020 后文档预计 **35 份**。尚未在维护者 Windows 实测 `pnpm run ready`、浏览器并发及真实刷新恢复，不能声称功能已验收。

`localStorage` 无原子 CAS，保存前冲突检测只是尽力而为；本批不实现严格跨标签页锁、服务端工程版本/发布、自动恢复或工业设备写入。开发分支应保持 Draft PR，按规则分配 `@adui-dev`，未经单独授权不合并 `main`。

## 2026-11-10 · 第十二批改用 Dexie IndexedDB（待质量复验）

维护者明确要求采用 IndexedDB 并核实当前最佳库。在比较 Dexie、idb 和 localForage、核对 npm 已发布版本与许可证之后，选择 `dexie@4.4.7` 作为浏览器持久化层，测试依赖 `fake-indexeddb@6.2.8`，均使用 Catalog。改动继续保留于既有 `feat/v0.2-safe-autosave` / PR #14 Draft，不改 `main`。

本批新增 `@adui/scada-draft-storage` 包与独立的 Core 异步 `DraftRepository` 契约，Vue/React 改用共享 IndexedDB 数据仓储。保存时在读写事务内验证 `revision` 并写入，支持标签页冲突拒绝；旧 `localStorage` 合法草稿首次读取后受控迁移，数据库成功提交之前不删除原始草稿。Core 原同步函数仍保留支持历史迁移和单测。新增 **7 项异步 Core 用例与 9 项模拟 IndexedDB 用例**；加上已有第十二批 12 项，整仓单测源码预计 **156 项**、文档预计 **36 份**。该数字属于静态源码统计，**尚未完成新依赖安装及本批完整 `ready`**。

新增存储包及 TSConfig 检查、两套 Web 对等适配未在维护者 Windows 浏览器验收；正式服务端持久化、历史快照、工业网关、PLC/DCS 写入仍未实现，不能因为引入 Dexie 视为正式工程数据库已经交付。

## 2026-11-10 · 第十二批 Dexie 修复审查补充（待复验）

PR #14 仍为 Draft。继维护者 `2189eb4` 修复历史草稿确认删除后，新增 `0ef9c76`：统一异步拒绝错误，区分损坏历史草稿与数据库/浏览器存储权限故障；新增 `cbab4c8`：在事务内持久化 `lastRevision` 水位，避免删除重建后修订号归 1 导致旧标签页 ABA 覆盖。源码合计预计 **160 项单测**，**不代表已执行通过**；首次新依赖安装、双端 IndexedDB 验收和完整质量链仍待维护者 Windows 日志。

保留原有工业只读安全限制及 Vue/React 共享 Core 契约；不扩展服务端持久化、正式发布或 PLC/DCS 写入。

## 2026-11-10 · V0.2 第十三批模拟 Tag 绑定编辑（待验收）

已合并 PR #14 的 `main` 为本批基线，分支 `feat/v0.2-demo-tag-bindings`。共享 Core 新增 Tag 绑定编辑命令与槽约束，Vue/React Studio 同步提供水处理模拟 Tag 候选选择与解除，工程 Schema `0.2.0`、JSON 互通、IndexedDB 草稿和只读 Runtime 不变。

本批新增 6 项共享编辑器单元测试源码，整仓预计从此前维护者实测 **160 项增加到 166 项**。这只是静态统计，本轮还没有真实运行 `pnpm run ready` 或 Vue/React 交互验收。上批的 160/160 单测、2/2 E2E 和退出码 0 不得替代本轮结果。未经本批维护者验收与单独授权不合并 `main`。

## 2026-11-10 · V0.2 第十四批多页面编辑开发（待验收）

PR #15（模拟 Tag 绑定编辑）已获得维护者 Windows `pnpm run ready` **166/166 单测、2/2 E2E、三端构建成功、退出码 0** 验收，并合并至 `main`，合并提交 `a9d7aa6`。本轮从该基线新建 `feat/v0.2-multi-page-studio`，没有改变 `main`。

本批共享 `DocumentEditor` 支持页面创建、重命名、切换、删除与关联的撤销上下文；按页面扩展框选、移动、吸附和 SVG 预览，Vue/React 双端显示同样的页面管理导航。仍使用已存在的 `ScadaDocument 0.2.0` 的 `pages`，维持 Dexie 草稿存储、只读 Runtime 与设备隔离。

新增 12 项 Core 编辑器用例及 1 项 Runtime SVG 选页用例，整仓**源码预计 179 项单元测试**，NestJS E2E 预期仍 2 项，增加 ADR-0022 后文档预计 37 份。以上为源码静态计数；**本轮没有执行 Windows `pnpm run ready`、浏览器多页面实际交互、Docker/Tauri 或工业现场验收**，不能沿用此前 166/166 通过结果。待用户验收后另行确认合并权限。

## 2026-11-10 · V0.2 第十五批复制页面与跨页图元复制（待验收）

PR #16 多页面编辑管理已根据维护者授权以 Squash Merge 合并 `main`（提交 `850b7cd`），其最新 Windows `pnpm run ready` 完整日志为 **179/179 单测、2/2 E2E、146 文件格式、零警告、37 份 Markdown、三端构建成功、退出码 0**。该结果不代表第十五批代码的实际质量检查。

本批在独立分支 `feat/v0.2-page-copy-order` 实现页面复制、相邻排序和跨页面选中图元复制。共享 Core 统一生成全工程唯一的页面、图元及组合 ID，保护 Tag/规则/几何，保留原内容；复制组合不会拆散，不同画布目标超限则原子拒绝。Vue/React Studio 同步新增操作入口，仍使用 `ScadaDocument 0.2.0` 与现有 Dexie IndexedDB 草稿。增加 [ADR-0023](adr/0023-page-copy-and-reordering.md)。

新增 **15 项 Core 单元测试源码**，整仓预计 **194 项单元测试**，NestJS E2E 预计 **2 项**，Markdown 预计 **38 份**。这些均为源码静态计数，本批还未在维护者 Windows 运行 `pnpm run ready` 或完成双框架浏览器验收；不沿用先前 PR 的测试通过结论，也未获得本批合并授权。

## 2026-11-10 · V0.2 第十六批会话图元剪贴板（待验收）

第十五批 PR #17 已获得维护者完整 Windows `pnpm run ready` **194/194 单测、2/2 E2E、147 文件格式检查、零警告、38 份文档、三端构建成功、退出码 0** 验收，并经明确授权合并到 `main`，合并提交 `7bda1bb`。这些结果仅适用于第十五批。

本批在新分支 `feat/v0.2-node-clipboard` 实现共享 `DocumentEditor` 会话内图元复制、剪切、重复粘贴，支持组合成员自动展开、ID 重映射、跨页粘贴、整体边界限制及撤销重做。Vue/React Studio 同步增加按钮与 `Ctrl/Cmd+C/X/V`，保持用户文本输入和系统剪贴板隔离，不新增依赖、不升级 Schema、不影响 Dexie 草稿与只读 Runtime。新增 [ADR-0024](adr/0024-session-node-clipboard.md)。

本批新增 **13 项 Core 单测源码**，整仓预计 **207 项单元测试**、2 项 E2E、39 份 Markdown；**本轮没有运行完整 `pnpm run ready`，也没有在维护者 Windows 浏览器完成实际交互验收**。在获得本批日志与另行合并授权前，PR 保持 Draft，`main` 不变。

## 2026-11-10 · V0.2 第十七批图层锁定与显示隐藏（待验收）

第十六批 PR #18（会话图元剪贴板）已获得维护者 Windows `pnpm run ready` **207/207 单测、2/2 E2E、148 文件格式、零告警、39 份 Markdown 与三端构建、退出码 0** 的验收，明确授权合并 `main`（合并提交 `3c025e5`）。本记录仅是上一批实测，不代表第十七批结果。

当前从最新 `main` 新建 `feat/v0.2-node-layer-state`，新增 `props.__scadaStudio` 的严格布尔值校验、共享 Core 锁定和可见性批量命令、统一编辑提交保护、SVG Runtime 隐藏过滤、Vue/React 双端图层管理 UI。沿用 Schema `0.2.0` 与现有 Dexie 草稿；为防严格白名单兼容问题不增加顶层字段，新增 ADR-0025 明确旧 Runtime 无法识别隐藏的风险。

本批新增 Core 编辑器 14 项、Schema 3 项、SVG 2 项回归测试源码，**预计 226 项单测**、2 项 E2E、40 份 Markdown。尚未执行维护者 Windows `pnpm run ready` 或双端浏览器人工验收；不得沿用第十六批结果。未经本批明确合并授权，保留 Draft PR 且不修改 `main`。

## 2026-11-11 · V0.2 第十八批精确图层排序（待验收）

第十七批 PR #19 已经维护者 Windows `pnpm run ready` 验收：**226/226 单测、2/2 E2E、149 文件格式、零告警、40 份 Markdown 及 React/Vue/NestJS 构建通过，退出码 0**，并获明确授权合并 `main`（Squash 合并提交 `5341986`）。该结论仅适用于第十七批。

从当前 `main` 建立 `feat/v0.2-precise-layer-order`，共享 Core 新增 `moveLayer` 精确插入与源组合连续搬运；已有四个排序按钮对单一组合按整组移动，中央锁定图元索引约束继续生效。React/Vue 图层列表倒序展示并接入 HTML5 原生拖放与目标图元精确选择，不引入依赖、不升级 Schema、不修改 Runtime。新增 [ADR-0026](adr/0026-precise-layer-order.md)。

本批新增 **17 项共享 Core 单元测试源码**，整仓静态预计 **243 项单测**、2 项 E2E，新增 ADR 后 Markdown 静态预计 **41 份**。**本批尚未在维护者 Windows 执行 `pnpm run ready`、浏览器图层拖拽或草稿恢复实测**；不能沿用 PR #19 的 226 项成功记录。Draft PR 未获单独合并授权，`main` 不变。

## 2026-11-11 · V0.2 第十九批组合图层树（待验收）

上一批 PR #20 精确图层排序已获维护者回复「验收通过，同意合并」，于 GitHub 通过 Squash Merge 合并到 `main`（提交 `e7b276e`）。最新分支提交说明称已完成 Vite+ 质量检查，但在此前对话未获得完整 `pnpm run ready` 日志；因此 **243 项单测**属于上一批源码预期数，不能冒称当前环境独立实测。

本批从该 `main` 建立 `feat/v0.2-layer-group-tree`，在共享 Core 新增不持久化的 `buildLayerTree` 一层平面组合树投影，按真实 `nodes[]` 构建组和成员、搜索过滤、隐藏/锁定统计及非连续层序提示。Vue/React 图层面板同时增加组折叠、搜索、定位已选和画布选中同步；继续复用原 Core 的选择和拖拽命令，保持 Schema `0.2.0`、Dexie 草稿和只读 Runtime 边界。新建 [ADR-0027](adr/0027-layer-group-tree-projection.md)。

本批新增 **13 项 Core 回归测试源码**，整仓静态预计 **256 项单测**，NestJS E2E 预计 **2 项**，Markdown 预计 **42 份**。当前仅有 GitHub 远端源码提交与静态核对，**尚未执行维护者 Windows 的 `pnpm run ready`、双框架浏览器交互、IndexedDB 恢复实测**；本批必须单独验收并另行授权才能合并。

## 2026-11-11 · V0.2 第二十批 TDesign UI 选型与属性区首轮迁移（待验收）

上一批 PR #21 组合图层树已获维护者 Windows `pnpm run ready` 成功日志：**256/256 单测、2/2 E2E、153 文件格式检查、42 份 Markdown 及 React/Vue/NestJS 构建通过、退出码 0**；经明确授权 Squash 合并到 `main`（提交 `c836ca2`）。这仅是上一批实测结果。

维护者明确将双端 UI 选为 `tdesign-react` 与 `tdesign-vue-next`，图标使用 `tdesign-icons-react` 和 `tdesign-icons-vue-next`。本批从 `main` 创建 `feat/v0.2-tdesign-property-panel`，Catalog 固定版本，React/Vue Studio 首批迁移属性操作按钮与文案输入、图层搜索与清除图标；共享 Core 统一五项几何字段名称，Schema `0.2.0`、Runtime 和 IndexedDB 草稿不改。新增 [ADR-0028](adr/0028-tdesign-dual-framework-ui.md)，并在 AGENTS 固化新选型。

本批新增加 1 项 Core 测试源码，预计 **257 项单测**、2 项 E2E、43 份 Markdown。当前远端工具环境无法访问 npm Registry，尚未提交新的 `pnpm-lock.yaml`；维护者需在联网 Windows 更新锁文件并加入功能分支后，执行冻结安装、`vp check --fix` 与完整 `pnpm run ready`。**本批未在当前 Agent 环境完成实际安装、类型检查、编译、浏览器或工业现场验收**。Draft PR 未获本批明确合并授权，不能改 `main`。

## 2026-11-11 · 目标分支 V7 品牌主题统一（待维护者验收）

在 `feat/v0.2-tdesign-property-panel` 中保留已确认的 React/Vue TDesign 技术选型，新增共享主题 Token，统一 V7 品牌蓝、科技青与实时绿的语义，接入品牌包原版 SVG Logo，并通过两端主入口加载 `@adui/normalize.css@0.1.1` 默认 Normalize。不改变 Core、工程 Schema、Tag、工业只读边界或 TDesign 控件业务行为。未将原生样式统一替换为 UI 组件；Tauri 桌面窗口图标未在本批更换。

由于当前远端执行环境无法访问 npm Registry，本批未更新依赖解析锁文件；需要维护者在联网的 Windows 环境运行安装、`pnpm run ready` 与 React/Vue 浏览器手工回归，本次仅完成代码提交，不将未执行的检查标为通过。详见 [ADR-0029](adr/0029-brand-theme-v7.md)。

## 2026-11-11 · Tailwind CSS 与 Studio 全屏布局（待本机验收）

用户反馈旧 Studio 居中限宽和浏览器外层滚动条。依据仓库 `ui-ux-pro-max` 布局/无障碍规则，在 `feat/v0.2-tdesign-property-panel` 继续实施：Vue/React 接入 Tailwind CSS 4.3.5（关闭 Preflight）、共享 V7 设计 Token、替换 Studio 布局为动态视口全屏和内部滚动，保留 TDesign 组件与独立 SVG 交互逻辑。尚未联网更新 `pnpm-lock.yaml`、未在 Windows 执行完整 `pnpm run ready`、未实测两端浏览器及桌面 MSI。技术决策见 [ADR-0030](adr/0030-tailwind-fullscreen-studio.md)。

## 2026-11-11 · Tailwind 共享包与 React CSS 构建阻塞修复（待本机复验）

维护者 Windows 日志确认当前功能分支完成 Catalog、共享配置、环境、中文文案、159 个文件格式检查、61 文件静态检查、双 Web/Server 类型检查、**257/257 项单元测试、2/2 项 NestJS E2E 及 45 份 Markdown 静态校验**。进入 React Web 生产构建后，Vite+/Lightning CSS 因 Tailwind CSS 的 `@import ... source("./") layer(utilities)` 顺序产生不合法的 `@media layer(utilities)`，构建失败；后续 Vue Web/NestJS 构建未运行，因此该次 `pnpm run ready` **未通过**。

按维护者要求，抽取 `packages/tailwind` 作为内部 `@adui/tailwind` 包，两端应用统一引用共享 CSS 和 Vite 插件；从源头改正 `layer(utilities) source(none)` 顺序并通过显式 `@source` 扫描两套应用，避免组件样式漂移或意外引入 Tailwind Preflight。新增共享配置静态契约。此次修复在远端仓库直接提交，**尚未运行更新后的 pnpm 依赖安装、React/Vue 构建、完整 ready 或浏览器交互**，以维护者后续 Windows 复验为准。详见 [ADR-0030](adr/0030-tailwind-fullscreen-studio.md)。

## 2026-11-11 · V0.2 专业编辑器布局重排（待本机验收）

基于 Penpot、Figma、diagrams.net 和 Ignition Designer 的工作区分工，维护者要求改进原编辑器过度平铺按钮、画布权重不足、左右面板混乱的问题。本批在 `feat/v0.2-tdesign-property-panel` 重排双框架 Studio：顶部工程/页面操作收进可访问的展开菜单，左侧固定图元库并独立滚动图层树，中部画布独立滚动且允许侧栏隐藏，右侧几何与 Tag 属性优先展示，高级编排操作折叠到底部；状态与模拟警告移至底栏。

新增 `@adui/tailwind/studio.css` 作为 Vue/React 共享布局样式，未改变 Core、工程 Schema、Tag、SSE/模拟、Dexie 和 PLC/DCS 只读边界。已通过远端源码静态结构核对；**未运行改造后的 `pnpm run ready`、React/Vue 构建和浏览器交互测试，不能沿用上一轮 257/257 单测日志宣称本批通过。** 详见 [ADR-0031](adr/0031-canvas-first-studio-workspace.md)。

## 2026-11-11 · 16:9 画板无滚动与视图按钮合并（待本机验收）

维护者截图确认画布有纵向滚动条，要求 **画板 16:9、左右侧栏固定宽度、中部自适应，合并部分操作按钮**。本批在 `feat/v0.2-tdesign-property-panel` 中新增共享 Core 视区数学函数，将原 `zoom * 100%` DOM 宽度缩放改为 SVG `viewBox` 缩放和边界内平移；共享 `@adui/tailwind/studio.css` 使用 `container-type: size` 与 `100cqh` 让 16:9 画板等比适配中央可用空间，移除中间滚动条并保持桌面 252px / 320px 固定侧栏。网格、吸附和侧栏显隐折叠为“视图设置”；自动保存入口归入“文件与草稿”。

不强制更改已有 880×460 工程页面，以避免图元变形或 Schema 兼容性问题。Vue/React 双端逻辑对应，新增六项共享 Core 单测源码及静态校验。**该批尚未执行本机实际构建、自动化测试、浏览器/桌面端视觉验收。** 以维护者后续 `pnpm run ready` 及截图回归为准。详见 [ADR-0032](adr/0032-studio-16x9-fit-viewport.md)。

## 2026-11-11 · 修正画布四周留白（待本机验收）

维护者截图明确指出外框周围存在留白，本次在 `feat/v0.2-tdesign-property-panel` 上直接删除共享 CSS 中的 16:9 画板外框约束和桌面/窄屏画布内边距，中间编辑区改为全宽全高、背景连续、不出现独立画板边框。仍保留 SVG viewBox 与 `preserveAspectRatio="xMidYMid meet"`，不改变存量工程 880×460 的数据和图元比例。固定外框决策由 ADR-0033 取代 ADR-0032。尚未实测 React/Vue 浏览器几何尺寸或运行完整 ready。

## 2026-11-11 · 工作区网格铺满与工程页面分离（待本机验收）

维护者最新截图表明 CSS 虽已撑满中央工作区，网格 `rect` 仍仅使用 `page.size`，且 SVG 的等比适配在工程页面与工作区比例不同时出现空白。本批依据仓库 `ui-ux-pro-max` 的滚动、布局、键盘交互原则以及 Penpot、draw.io、Figma、Ignition Designer 的官方工作区设计，新增共享 Core `studioViewportRect`，React/Vue 各通过 `ResizeObserver` 采集真实 SVG 宽高，计算与可见工作区同宽高比的 SVG `viewBox`，用 `visibleRect` 铺满世界坐标网格，并单独绘制工程页面边框。保留原 `ScadaDocument` 的尺寸、图元坐标、模拟数据和工业设备安全边界，网格与边框不进入运行时或导出内容。

补充 6 项视区计算单测源码和双端静态配置检查。**这次远端提交后尚未执行本机 `pnpm run ready` 或浏览器真实 DOM 尺寸回归**；由维护者在 Windows 工作区验收。详见 [ADR-0034](adr/0034-studio-full-viewport-grid.md)。

## 2026-11-11 · 中央画布滚动条槽位与视区负零修复（待本机复验）

维护者浏览器截图中的画布右侧竖条来自双框架 `studio.css` 遗留的 `.studio-panel, .studio-stage { scrollbar-gutter: stable; }`：即使共享布局已设置 `overflow: hidden`，浏览器仍会为画布预留滚动条槽位。现仅移除该错误组合规则；真正可滚动的属性面板和图层树继续通过共享 `@adui/tailwind/studio.css` 独立预留滚动条空间，不修改 SVG 或页面布局。

维护者本机 `pnpm run ready` 已通过代码规范、类型检查并运行到单测；269 项中 268 通过，唯一失败是 `studioViewportRect` 返回 `y: -0`，导致严格对象比较与正零不相等。现由共享 Core 统一将零平移规范为 `+0`，新增负零回归测试并在 `config:check` 增加 Vue/React 画布槽位静态约束。**更新后的 `ready`、Web 构建和浏览器右侧间距仍待本机复验。**

## 2026-11-11 · V0.2 浏览器级回归入口（待 Windows 双端验收）

维护者最新反馈 `pnpm run ready` **退出码 0**，且 270/270 项单测、2/2 项 NestJS E2E、React/Vue 构建、NestJS 构建和文档检查全部通过。为覆盖此前多次出现的“网格未铺满、画布留白、滚动槽位、侧栏挤压、缩放不一致”等静态检查无法确认的问题，新增 `pnpm run test:browser`。脚本在隔离的 Chrome/Edge 中对两套 Web 的 1440×900、1024×768 页面执行实际 DOM 边界测量与基本交互冒烟测试，失败退出非零；不改 Schema、Core、UI 组件业务逻辑或工业安全边界，不增加 npm 依赖，也不改变已通过的 `ready`。**该测试尚未在维护者真实应用中运行，不能宣称浏览器 E2E 已通过。** 详见 [HARNESS](HARNESS.md)。

## 2026-11-11 · 修复浏览器验收默认入口与导航竞态（待本机复验）

维护者提供的 `pnpm run ready` 再次退出码 0（270 项单测、2 项服务端 E2E、React/Vue/NestJS 构建及文档检查通过），但 `pnpm run test:browser` 报 `未找到元素：.studio-workspace`。审查双框架 `App` 后确认：React/Vue 默认显示运行监控，浏览器验收脚本却未点击“组态编辑”即开始查找 Studio。现仅修复 `scripts/test-studio-browser.mjs`：先找到顶部导航按钮并点击、等待异步编辑器和 SVG 挂载；为每个视口生成不同本地测试 URL 规避连续导航竞态；新增详细失败诊断。已在独立 DOM 模拟中检查从运行监控进入编辑器与已在编辑器时无需重复点击两种路径；**尚未得到维护者 Windows 真实浏览器重新验收结果**，原 270/270 单测通过仅属于修复前版本。

## 2026-11-11 · 修复隐藏图层导致画布不扩展（待本机复验）

维护者运行 `pnpm run test:browser`：React/Vue 在 1440×900 和 1024×768 各完成 19 项检查，其中仅“隐藏图层后画布自动扩展”失败，共 4 项失败；其余各 18 项通过。仓库 CSS 检查显示：`data-left-collapsed="true"` 将左侧 Grid 轨道改为 `0px` 并隐藏左侧 DOM 元素，Grid 自动布局因此可能把中央舞台放进第 1 个 `0px` 轨道，属性面板移入中间轨道。修复仅在共享 `@adui/tailwind/studio.css` 为图层侧栏、中间舞台和属性侧栏指定固定 `grid-column: 1/2/3`、`grid-row: 1`，而非改动两个框架的状态逻辑；窄屏 Flex 布局不受 Grid 列属性影响。共享配置静态检查新增显式列锚定契约，以防再次回归。**本批没有重新运行 Windows 双端浏览器验收或完整 `ready`，需维护者后续复验。**

## 2026-11-11 · V0.3 第一批：FR-013 双框架工程互通自动化

此前 V0.2 PR #22 已经通过维护者 Windows `ready`（270/270 单测、2/2 服务端 E2E、双 Web/NestJS 构建）和 `test:browser`（76/76）验收，并以 Squash Merge 提交 `85a9f943` 合并至 `main`。新分支 `test/v0.3-dual-framework-interop` 在此基线上新增独立 `test:interop`：真实 React/Vue UI 导入/导出双向往返，分别在两端增加图元后核对完整 JSON，验证非法 JSON 原子拒绝。使用隔离浏览器，保持旧 `ready`、Schema、设备只读边界与生产源码不变。本批仅已提交测试源码；**尚未取得新增命令的 Windows 实测结果，不能认定 FR-013 自动化验收完成**。

## 2026-11-11 · V0.3 第二批：工程校验与不可变版本快照基础（待验收）

V0.3 首批 PR #23 已于 2026-11-11 Squash Merge 到 `main`（`ef18ec1`）；维护者提供的 `test:interop`、`test:browser`（76/76）和 `ready`（270/270 单测、2/2 E2E、构建全部成功）日志仅对应此前版本。本批从最新 `main` 新建 `feat/v0.3-project-snapshot-foundation`，增加共享 Core 结构化首错校验与不可变 SHA-256 版本快照，包含严格回读、深冻结、摘要篡改保护及容量上限，不涉及 UI、正式发布、服务器存储或工业写入；新增 10 项 Core 单测。独立环境 TypeScript 编译及模拟 Parser 算法冒烟检查通过；**新分支的完整 Vite+ 检查、实际 Core 单测和 Windows 构建尚未执行，不可沿用上批测试通过的结论。** 详见 [ADR-0035](adr/0035-project-validation-snapshot.md)。

## 2026-11-11 · V0.3 第三批：本地工程历史快照仓储（待验收）

V0.3 第二批 PR #24 已 Squash Merge 至 `main`（`9a42ed5`），维护者提供的 `ready` 退出码 0、280/280 单测、2/2 E2E、双 Web 和 NestJS 构建均通过。第三批从该提交新建 `feat/v0.3-local-version-history`：在 Core 增加 `ProjectVersionRepository`；在原有 Dexie 包中新增独立本地历史库，使用 CAS 事务分配递增修订号、只追加快照及倒序分页查询；复用 ADR-0035 SHA-256 真实回读。新增 13 项 fake-indexeddb 单测，不修改 UI、草稿数据库或 Runtime。**新增测试尚未在维护者 Windows 实际执行，预计总单测 293 项不能认定为通过。** 此处只是本地版本仓储，非正式服务端发布、回滚和工业权限控制。参见 [ADR-0036](adr/0036-local-version-history.md)。

## 2026-11-11 · V0.3 第四批：双框架本地历史版本管理（待验收）

V0.3 第三批 PR #25 已 Squash Merge 至 `main`（`3e264990`）。维护者 Windows 实测 `pnpm run ready` 退出码 0、293/293 单测、2/2 E2E、双 Web/NestJS 构建通过。第四批从该基线建立独立分支 `feat/v0.3-studio-version-history-ui`：React/Vue 两端增加同构历史菜单、创建快照、分页历史、共享 Core 差异比较、受确认载入；确认后停用自动保存且不覆盖草稿；新增 4 项 Core 比较单测及隔离浏览器命令 `test:versions`。既有草稿/历史数据库、工程 Schema、工业只读 Runtime 均不变。本批测试**尚未在维护者 Windows 执行**，不可沿用第三批通过结论。详见 [ADR-0037](adr/0037-studio-version-history-ui.md)。

## 2026-11-11 · V0.3 第五批：本地版本恢复可靠性（浏览器已验收，完整质量链待复验）

V0.3 第四批 PR #26 已 Squash Merge 至 `main`（`6395c578`）。维护者的 Windows 日志确认 `pnpm run ready` 退出码 0、297/297 单测、2/2 服务端 E2E、双 Web/NestJS 构建通过，`test:browser` 76/76、`test:interop` 与 `test:versions` 双框架通过。第五批在独立 `test/v0.3-version-history-recovery-safety` 分支修复 JSON 导入未在异步等待期间持锁的竞态，补充自动保存队列停写/存储故障 2 项 Core 单测；新增隔离 Chrome/Edge 命令 `test:versions:safety` 覆盖真实 IndexedDB 草稿、载入取消与确认、刷新后历史、两 Origin 隔离、模拟权限异常与导入互斥。维护者已在 Windows 完成 `test:browser`（76/76）、`test:interop`、`test:versions`、`test:versions:safety` 四组浏览器验收且最终退出码为 0；**本批完整 `pnpm run ready` 尚未提供实测日志**；仍无正式服务器工程发布、回滚或设备写入。参见 [ADR-0038](adr/0038-version-recovery-safety.md)。

## 2026-11-11 · V0.3 第六批：草稿并发与停写安全测试（完整质量链通过，警告待复验）

第五批 PR #27 已 Squash Merge 至 `main`（`0388bd3`）；维护者已提供 `test:browser` 76/76、`test:interop`、`test:versions`、`test:versions:safety` 的实际通过日志与退出码 0，但第五批完整 `pnpm run ready` 尚无本批实测结果。第六批最初以第五批分支为基线，现已非强制同步最新 `main` 并将 PR #28 的目标调整为 `main`；第六批新增 Core 排队停写与临时故障重试 2 项、Dexie 现有草稿并发更新与保存/清除竞争 2 项，总计 4 项测试。维护者于 2026-11-11 提供真实 Windows `pnpm run ready` 输出：**18/18 文件、303/303 单元测试、2/2 NestJS E2E 通过，181 个文件格式检查、类型检查、53 份 Markdown 检查及 React/Vue/NestJS 构建通过，最终退出码 0**。同时 Vite+ 在 74 个受检文件中报告 **5 条 `vitest(no-conditional-expect)` 警告、0 错误**，均来自保存/清除竞争测试的条件断言。已改为无条件断言以保持分支覆盖，修复后完整 `ready` 仍待维护者重新执行；不得将初次通过当作零警告结果。 不变更工程 Schema 0.2.0、数据库结构、Vue/React 功能、Runtime、服务端正式发布或设备写入。

## 2026-11-11 · V0.3 第七批：真实双标签页草稿并发验收（最终通过并合并）

V0.3 第六批 PR #28 已经维护者授权、以 Squash Merge 合并到 `main`（`a951efc`）。维护者最终 Windows 实测 `pnpm run ready` 退出码 0、303/303 单测、2/2 NestJS E2E、181 个文件格式通过、74 个文件零警告/零错误、53 份 Markdown 检查及 React/Vue/NestJS 构建通过。第七批基于该提交补充 `pnpm run test:multitab`：在同一隔离浏览器内真正打开两个同源标签页，分别覆盖 React/Vue 的跨标签页广播停写、无广播 CAS 兜底、删除重建、模拟 IndexedDB 写入失败及恢复。本批没有修改 Core、工程 Schema、数据库结构、任何 Vue/React 业务 UI 或工业通信。维护者已在 Windows 实测：`pnpm run ready` 因 `CODEBASE_MAP.md`、`HARNESS.md`、`PROJECT_CONTEXT.md`、`VALIDATION.md`、`test-studio-browser.mjs` 共 5 个文件格式不符合要求而退出码 `1`；手动运行 `vp check --fix` 后格式检查通过，但另发现 1 条 `typescript(unbound-method)` 警告。独立 `test:multitab` 已通过 React 的 BroadcastChannel 通知、无广播 CAS 防覆盖及草稿清除重建三个场景，在模拟写入异常阶段失败（退出码 `1`），Vue 尚未执行。第七批已改用原生 `IDBObjectStore.put()` 注入故障，并使用 `Reflect.get()` 避免未绑定方法警告；**修复后的完整质量链和浏览器测试尚未实测，不能标记通过**。真实存储配额、Tauri WebView2 及现场工业网络仍不在本批验收范围。

## 2026-11-11 · V0.3 第八批：服务端工程请求契约（待 Windows 验收）

第七批 PR #29 经维护者真实 Windows 验收：`pnpm run ready` 退出码 0、303/303 单测、2/2 NestJS E2E、182 个文件格式正确、74 个文件零警告、54 个 Markdown 文档检查以及三端构建通过；`pnpm run test:multitab` React/Vue 共 8/8 场景通过。随后 Squash Merge 至 `main`（`4e4a8d9`）。

第八批从最新 `main` 建立新分支，在共享 Core 中新增 `parseServerProjectSaveRequest` 与 9 项单元测试，明确未来服务端工程保存请求的两字段白名单、修订号 CAS 预期、工程 ID 和 Schema 一致性及 2 MiB 容量限制；另新增 2 项 NestJS E2E，验证未开放的工程版本读/写路由继续返回 404；配套 ADR-0040 与文档。**尚未开放 NestJS 工程写入路由、用户认证、项目权限、数据库事务、发布或工业设备写入。** 维护者在 Windows 执行 `vp check --fix` 后，报告 Core 的 `server-project-contract.ts` 触发 `typescript(TS2304): Cannot find name 'TextEncoder'`（1 个错误、0 警告），格式化已完成。经检查 `@adui/tsconfig/core` 仅启用 ES2022 类型库，现改用现有 `project-snapshot.ts` 中无 DOM/Node 依赖的 UTF-8 编码函数，保持 2 MiB 校验语义及原有单测不变。**此修复提交后的 `vp check` 与完整 `pnpm run ready` 仍待维护者 Windows 实测，不得宣称通过。**

## 2026-11-12 · V0.3 第九批：工程级权限策略与 PostgreSQL 存储模型（待验收）

第八批 PR #30 已在维护者 Windows 通过完整 `pnpm run ready`：312/312 单测、4/4 NestJS E2E、185 个文件格式检查、76 个文件零警告和类型错误、55 个 Markdown 检查以及 React/Vue/NestJS 构建，最终退出码 0。维护者授权后 PR #30 Squash Merge 至 `main`（`f1b67ea`）。

第九批基于该 `main` 提出 ADR-0041：候选 PostgreSQL 工程/授权/版本/审计四表复合键、同一事务内 CAS 与成功审计、ACL 撤销和提交的锁顺序；并在 NestJS 目录添加默认拒绝的纯权限判断及 11 项单元测试，保证不从客户端推导身份或特权。**当前没有 PostgreSQL 数据库连接、实际迁移、可调用的 Guard、正式工程 API、项目发布或工业设备写入**。预计单测总数 323，实际 `pnpm run ready` 尚未运行，不能宣称验收通过。

## 2026-11-12 · V0.3 第十批：采用 PostgreSQL + Prisma 7（待环境验证）

第九批 PR #31 已由维护者 Windows 实测 `pnpm run ready` 退出码 0、323/323 单测、4/4 NestJS E2E、188 个文件格式正确、78 个文件零警告、56 份 Markdown 检查和 React/Vue/NestJS 构建成功，随后授权 Squash Merge 到 `main`（`bf2bef3`）。维护者此后在 `main` 新增多组 Prisma/PostgreSQL/NestJS 等仓库 Skills；第十批重新读取相关技能并明确选用稳定的 Prisma ORM 7.10.1，避免当前 Prisma 8 RC 的不兼容。

第十批新增 NestJS 专用 Prisma Schema、初始迁移、根 `.env` 的可选数据库配置与本机 PostgreSQL Compose，以及根/服务端 CLI 命令。**本轮提交尚未在维护者 Windows 安装新依赖，`pnpm-lock.yaml` 需由 `pnpm install` 更新并提交；Prisma 校验、生成、SQL 迁移、真实事务和完整 `ready` 尚未执行。** 服务端没有接入 PrismaService 或新工程 API，工业设备写入与生产发布均保持关闭。

## 2026-11-12 · V0.3 第十批：Prisma Client 生成后文案检查故障及修复（待复验）

维护者已在第十批 PR #32 分支提交更新的 `pnpm-lock.yaml`（提交 `21cf6e0`），并执行 `pnpm run db:generate` 后的完整 `pnpm run ready`。依赖目录（41 项 Catalog）、共享配置和环境检查通过；`messages:check` 因第三方生成代码及 `.env.example` 配置示例共报告 1,379 处英文注释，退出码非零。经核对脚本此前递归扫描 `apps/server/src/generated/prisma/`，未按 AGENTS.md 排除 Prisma 生成产物。本批修复增加精确路径排除，并对 Vite+ Format/Lint 同步忽略；仍保留自有中文文案约束。**本次修复之后的完整质量链、Prisma Schema 校验与真实 PostgreSQL 迁移尚待维护者重新验证。**

## 2026-11-12 · V0.3 第十批：根目录 PostgreSQL + Prisma 默认环境（待验收）

按维护者要求，在 `.env.example` 中给出实际生效的本机 PostgreSQL 主机、端口、库名和用户名默认值；数据库密码及 Prisma 完整 URL 已按维护者最新要求提供可直接配套使用的**公开本地开发测试默认值**，正式部署必须更换，禁止将公开测试凭据用于生产。同步更新 `scripts/check-env-config.mjs` 默认项及类型化校验、`compose.postgres.dev.yaml` 数据库名插值和服务端 README/Harness。Prisma CLI 仍只读取完整 `SCADA_DATABASE_URL`，不会拼接其他数据库变量。**该配置修改后的 `pnpm run env:check`、`pnpm run ready` 和实际 PostgreSQL 迁移仍需维护者 Windows 验证。**

## 2026-11-12 · V0.3 第十批：开发数据库 Compose 环境文件与端口修复（待 Windows 复验）

维护者截图显示，在仓库根目录复制了 `.env.example` 为 `.env` 后，`pnpm run db:dev:up` 仍报告 `SCADA_DB_USER` 和 `SCADA_DB_PASSWORD` 缺失。根因是 Docker Compose 命令只指定 `deploy/docker/compose.postgres.dev.yaml`，未明确指定仓库根环境文件；另外维护者将 PostgreSQL 端口更改为 15432，但 Prisma URL 仍指向 5432，根环境检查脚本仍使用其他应用旧端口值。现已修改脚本使用 `--env-file .env`，同步 `.env.example`、端口默认契约和 URL 一致性校验，保留维护者自定义的 15xxx 端口。根目录 `.env` 需维护者手动同步 Prisma 连接 URL 的端口。**新的 `pnpm run env:check`、`db:dev:up`、`pnpm run ready` 与数据库迁移尚未在维护者 Windows 实测。**

## 2026-11-12 · V0.3 第十一批：PrismaService 与事务版本仓储（待验收）

第十批 PR #32 经维护者 Windows 实测 PostgreSQL 17 容器启动、首次迁移 `20261112000000_init_scada_projects` 成功、迁移状态最新，以及完整 `pnpm run ready` 退出码 0（323/323 单测、4/4 NestJS E2E、192 个文件格式正确、79 个文件零警告、57 份文档通过、React/Vue/NestJS 构建通过）。维护者授权后 Squash Merge 至 `main`，提交 `b2c70d8`。

第十一批决定**不增加新的第三方依赖**。复用 Prisma 7 Client、PostgreSQL Adapter、NestJS 与共享 Core，实现独立 `ProjectPersistenceModule`（未挂载现有 AppModule）、单实例 PrismaService 生命周期与服务端版本事务仓储，覆盖工程行锁、ACL 复查、CAS、不可变快照、成功审计、授权读取及 SHA-256 校验。新增 14 项模拟单测和 5 项需要显式隔离测试库的真实 PostgreSQL 回归，更新生成脚本与文档。**尚未运行本批 `pnpm run ready` 或真实 `test:db`，不能声称通过**。当前仍无认证 Guard、工程/设备写入路由、正式发布指针或工业 Gateway。

## 2026-11-12 · V0.3 第十一批：Mock 泛型警告与中文数据库注释补齐（待验收）

维护者 Windows 执行 `vp check --fix`，实际报告 0 错误、7 处 `vitest(require-mock-type-parameters)` 警告；并在 Navicat 发现工程、授权、版本和审计四张业务表的中文表/字段注释为空。本次修改按仓库 Vitest、PostgreSQL 表设计、Prisma Skills 修复七处模拟函数泛型，在 `schema.prisma` 的 29 个模型属性中补全中文文档注释，并新增纯注释迁移，覆盖四表、23 个实际字段、4 个索引；不回改已经执行的初始迁移。

为防止以后新表/新列再遗漏，增加 2 项 Schema/SQL 注释静态测试和 1 项隔离 PostgreSQL 注释实测，且把强制中文注释纳入根 AGENTS.md 与项目设计/验收文档。预计普通单测 339、独立真库测试 6、NestJS E2E 4；**这些属于修改后预期，尚未经维护者 Windows 实际复验**。PR #33 仍为 Draft，不合并 `main`。

## 2026-11-12 · V0.3 第十一批：修复 NestJS NodeNext 消费 Core 源码的 TS5097（待实测）

维护者 Windows `pnpm run ready` 前置 Catalog、共享配置、环境、中文文案、Prisma Client 7.10.1 生成、`vp check`（200 格式文件、86 源文件零警告）和 Web/Draft 类型检查成功，但服务端 TypeScript 遇到 Core 源码显式 `.ts` 导入，共 23 处 `TS5097`，退出码 1。由于第十一批新增了服务端对 Core 的 workspace 依赖，原本针对浏览器源码的包导出成为 NestJS `NodeNext` 直接编译的边界问题。

本批保留 Core 所有 `.ts` 源文件与 Vue/React 默认出口，使用 TypeScript 6 编译出 Node 专用 `.js` 和 `.d.ts` 条件产物，构建命令自动衔接根 `ready`、NestJS build/typecheck、安装 prepare，Docker 运行层复制 Core dist。未新增第三方依赖、未修改 Prisma 数据库和业务 API。**最新完整 Windows `pnpm run ready`、Docker 构建及真库事务测试尚待重新执行**。

## 2026-11-12 · V0.3 第十二批：持久化事务安全回归与 Docker 容器烟测（待验收）

前十一批已通过维护者 Windows 完整质量链（339 单元测试、4 NestJS E2E，退出码 0）、本机 PostgreSQL 隔离库 6/6 真库测试及两个迁移，随后 PR #33 获明确授权经 Squash Merge 合入 `main`，提交 `b1396c3`。第十二批继续在主分支基础上开发**安全验证**而非对外发布功能。

本批不新增第三方依赖、不修改业务表/字段或 Prisma 迁移、不挂载 ProjectPersistenceModule。新增 1 项普通配置单测、3 项隔离 PostgreSQL 测试（审计 CHECK 失败真实回滚、授权锁竞争、连接拒绝），并提供 `test:docker:server` 独立 Docker 镜像健康和 404 边界验证。预期普通单测 340、真库测试 9、E2E 4。**本批尚未实测 Windows ready、真库回归及 Docker 构建；不能声称通过。**

## 2026-11-12 · V0.3 第十三批：可信会话与工程级 Guard 基础（待验收）

第十二批 PR #34 经维护者 Windows 实测 `pnpm run ready` 退出码 0（340 单测、4 NestJS E2E）、独立 PostgreSQL 9/9 和 Docker 隔离烟测成功，并经明确授权 Squash Merge 到 `main`，提交 `f1045ab`。第十三批选定**数据库支持即时撤销的短期不透明会话 + 两层受控工程 Guard**，优先使用已安装 NestJS/Prisma 与 Node `crypto`；暂不引入未安装的密码/JWT/日志/Swagger 包，整理阶段化 [依赖推荐清单](DEPENDENCY_SELECTION.md)。NestJS 新发布的 `@nestjs/authentication` / `@nestjs/authorization` 仍为 0.1.x，需经过成熟度与适配评审后再考虑。

本批新增可信身份/会话两业务模型及含完整中文元数据的独立迁移，提供不透明会话的 15 分钟有效期、SHA-256 摘要、主体状态与撤销验证；新增 Session Guard、工程 ACL Guard 和组合装饰器，单独模块**未挂入 AppModule**，不注册任何登录或工程业务 HTTP API。新增 10 项常规单测、2 项隔离 PostgreSQL 会话测试及未开放认证接口的 E2E 安全检查；预计普通单测 350、E2E 5、真库 11。**本批未实际运行完整质量链、Docker 或 PostgreSQL 新迁移，不能宣称通过，也未进入认证生产阶段。**

## 2026-11-13 · V0.3 第十四批：Pino、Swagger 与 HTTP 安全基线（Windows 质量链通过，Draft 待合并）

第十三批 PR #35 已获维护者明确授权，通过 Squash Merge 合并至 `main`，提交 `0e1849e`。维护者 Windows 实测该批完整 `ready` 退出码 0（350 单元测试、5 NestJS E2E）、隔离 PostgreSQL 11/11、Docker 安全烟测通过。当前第十四批按已决定的技术路径建设 `nestjs-pino` / Pino 10 结构化日志、受控 `@nestjs/swagger` 12 文档与 Helmet 安全响应头。

实现包含服务端随机请求 ID、URL 查询/头/体白名单日志脱敏，Swagger 文档仅允许显式本机非生产模式访问，默认不注册路由；健康响应和未开放的认证/工程/工业设备写入接口保持不变。另引入 `@nestjs/config` 与仅开发使用的 `pino-pretty`，并修复其在 Vitest 中创建日志工作线程的风险。现在共有六项日志/文档纯单测及三项新增 E2E，Windows 实测普通单测 356/356、E2E 8/8；本批未重测旧 PostgreSQL 真库 11 项。没有修改 PostgreSQL 表、迁移或 Prisma Client，也没有激活登录/工业设备控制。

**验收记录**：维护者已使用 pnpm 12.18.0 更新并推送锁文件；2026-11-13 Windows 单独 `pnpm run test:e2e:server` 8/8、退出码 0，完整 `pnpm run ready` 退出码 0：356/356 单测、8/8 E2E、219 个文件格式检查、100 个受检文件零错误/警告、62 份 Markdown 检查及 React/Vue/NestJS 构建通过。此前 `beforeAll` 10 秒超时在排除测试环境 Pretty Worker 后未复现。Docker 隔离镜像构建与烟测也已在该批前一次实测通过、退出码 0。当前 PR #36 仍为 Draft、未合并，真库 11 项回归及生产级安全审计不属于此次 `ready` 的验证结果。

## 2026-11-13 · V0.3 第十五批：NestJS 启动配置时序修复（Windows 验收通过，Draft 待合并）

第十四批 PR #36 已获维护者授权，以 Squash Merge 合入 `main`（`28f20c7`）。Windows 已实测单测 356/356、NestJS E2E 8/8、完整 `ready` 退出码 0，上一轮 Docker 隔离烟测也通过。本批以最新 main 为基线，在独立分支 `feat/v0.3-server-startup-config` 修复服务端先静态初始化 AppModule/Pino 后从根 `.env` 加载 `SCADA_LOG_LEVEL` 的时序风险。

实现改为根环境变量加载完成后才动态导入正式 AppModule，并抽取纯函数统一解析端口、监听主机和受控文档条件；根 `.env` 唯一加载入口、配置优先级、Swagger 生产关闭、日志凭据脱敏均不改变。新增 5 项启动配置测试，`scripts/check-env-config.mjs` 增加顺序回归约束。维护者 Windows 已实测常规单测 **361/361**、NestJS E2E **8/8**，`vp check` 222 个文件格式正确、102 个受检文件零告警，63 份 Markdown 检查通过，React/Vue/NestJS 构建通过，完整 `ready` 退出码 **0**。独立 Docker 隔离镜像构建及烟测也通过，退出码 **0**；本批未执行 PostgreSQL 真库回归。未新增依赖、未修改 pnpm 锁文件、Prisma 模型、正式认证或设备写入接口。配套 [ADR-0047](adr/0047-server-configuration-startup.md)；PR #37 仍保持 Draft，记录性文档更新后需最终格式复检，未经明确授权不合并。

## 2026-11-13 · V0.3 第十六批：Guard 安全事件白名单（Windows 质量链与 Docker 已通过，Draft 待合并）

第十五批 PR #37 获维护者明确授权后通过 Squash Merge 合入 `main`（`c1e8096`）。Windows 实测 `ready` 361/361 单测、8/8 NestJS E2E，退出码 0；Docker 隔离镜像构建与安全烟测亦通过。

本批基于该 `main` 创建 `feat/v0.3-security-audit-boundary`，为现有 `ScadaSessionGuard` 和 `ScadaProjectGuard` 增加可注入的安全事件记录服务。只写固定事件、允许/拒绝结果和原因码，不传 Header、Bearer、查询参数、工程路径、租户/主体标识或错误对象；允许/拒绝仍沿用现有 Guard 逻辑及 HTTP 异常语义。新增 4 项独立白名单单测和 2 项 Guard 审计单测，Windows 实测常规单测 **367/367**、NestJS E2E **8/8**，完整 `ready` **退出码 0**。模块未挂入正式 AppModule，当前事件不是可追溯的数据库持久化审计，也未开放任何认证、工程版本或工业写入接口。

本批未改 PostgreSQL/Prisma 模型和迁移、Vue/React、共享 Core、pnpm Catalog 及锁文件。维护者已在 Windows 实测 `vp check` 225 个格式文件全部通过、104 个受检文件无警告或错误，64 份 Markdown 检查、Vue/React/NestJS 构建及独立 Docker 隔离烟测均通过（退出码 0）。本批未执行隔离 PostgreSQL 真库测试，PR #38 保持 Draft，未经明确授权不合并。详见 [ADR-0048](adr/0048-security-audit-event-boundary.md)。

## 2026-11-13 · V0.3 第十七批：Zod 与 NestJS 原生 Standard Schema（Windows / Docker 验收通过，Draft 待合并）

第十六批 PR #38 已经 Squash Merge 至 `main`（`099fe8e`），基线 Windows `ready` 367/367 单测、8/8 E2E、退出码 0，Docker 隔离烟测通过。

本批从主线创建 `feat/v0.3-zod-runtime-config`，采用 `zod@4.6.7` 校验 NestJS 启动端口与监听地址；原有中文异常、配置优先级及 Swagger 三重限制保持不变。新增 4 项无数据库启动配置测试，以及 4 项 NestJS 请求/响应/Swagger 集成测试；不改共享 Core Schema、Vue/React、Prisma 或正式业务路由。

维护者 Windows 首次执行 `ready`：Catalog 51 项、格式文件 227/227、105 个受检文件零错误/警告，类型检查通过；普通单测 **370 通过、1 失败**，另一测试文件在模块导入时出错，整条链路在单测阶段中断，**并未完成 E2E、文档检查和构建**。根因一：使用 `??` 导致测试传入的非法 `null` 被识别为“未配置”；已调整为仅 `undefined` 才回退。根因二：`nest-zod@2.1.0` 的 `ZSerialize` OpenAPI 处理存在 `safeParse` 描述符恢复问题，且其实际 Peer 声明不包含 NestJS 12 / Swagger 12；已撤销第三方适配器并采用 NestJS 12 原生 Standard Schema Pipe、序列化与 OpenAPI 集成。

当前 Catalog/Manifest 仅保留 `zod`，测试文件改为 `standard-schema-integration.spec.ts`。维护者已使用 pnpm 重新计算并推送锁文件（GitHub 核对不再包含 `nest-zod`）。修复后 Windows 完整 `ready` **退出码 0**：格式 227/227、105 个受检代码文件零告警/错误、**375/375 单测**、**8/8 E2E**、65 份 Markdown 文档检查以及 React/Vue/NestJS 类型检查与构建通过。独立 Docker 镜像构建、冻结安装和隔离烟测也已通过，**退出码 0**；容器健康接口正常，工程与设备写入接口未开放。本批未运行 PostgreSQL 真库回归或工业现场测试。配套 ADR-0049 已同步修订。PR #39 仍保持 Draft，未经明确授权不合并。

## 2026-11-13 · V0.3 第十八批：Terminus HTTP 就绪探针（Windows / Docker 验收通过，Draft 待合并）

第十七批 PR #39 已获维护者明确授权，以 Squash Merge 合入 `main`（`8bba4de`）。维护者 Windows 已实测 `ready` 单测 375/375、E2E 8/8、退出码 0，Docker 冻结依赖安装、隔离镜像烟测退出码 0。本批基于该主线建立 `feat/v0.3-http-readiness-terminus`。

经核对已发布 `@nestjs/terminus@12.1.0` 发行包的 Peer 声明，支持仓库 NestJS 12 / Swagger 12 / Node 24。由于正式业务 HTTP 入口仅有健康接口，登录、工程版本和工业设备写入尚未开放，因此暂不引入 `@nestjs/throttler`，避免对容器健康探针造成全局限流误伤。本批只通过 Terminus 增加独立 `GET /health/ready`：HTTP 应用初始化后返回就绪，关闭时 503，禁止缓存，固定返回 `dependencies:"not_checked"`。保留 `GET /health` 进程存活契约及未开放业务 API 的 404。

新增 3 项就绪指示器单测和 2 项 NestJS E2E，Docker 隔离烟测新增 HTTP 就绪验证。维护者已在 Windows 用 pnpm 正式生成并推送锁文件；GitHub 确认包含 Terminus 12.1.0。**完整 `ready` 退出码 0**：30 个测试文件 **378/378 单测**、NestJS E2E **10/10**、231 个文件格式正确/108 个受检源文件零告警、66 份 Markdown 检查及 Vue/React/NestJS 构建通过。Docker `pnpm install --frozen-lockfile`、服务端镜像构建与隔离烟测均通过，**退出码 0**，HTTP 存活与就绪探针均正常，未开放工程/登录/设备接口仍为 404。E2E 中 503 / Terminus 失败日志属于预期关闭状态负面测试。无数据库/Prisma 迁移或 Redis/工业设备实测，不代表真实业务就绪或生产认证。详见 [ADR-0050](adr/0050-http-readiness-terminus.md)。PR 保持 Draft，未经授权不合并；记录性文档更新后建议复查格式与文档检查。

## 2026-11-13 · V0.3 第十九批：HTTP 连接资源保护与关闭拒绝（Windows / Docker 验收通过，Draft 待合并）

第十八批 PR #40 已经维护者明确授权，经 Squash Merge 合入 `main`（`c67261e`）。Windows `ready` **378/378 单元测试、10/10 E2E、退出码 0**，Docker 冻结安装与隔离镜像烟测退出码 0。当前第十九批从该提交建立 `feat/v0.3-http-ingress-shutdown-guard`，继续补充服务端可靠性基础，不提前开放登录、工程版本或工业设备写入接口。

核对 NestJS 12.0.3 官方 Express Adapter 源码确认 `return503OnClosing:true` 为已有功能，关闭一开始即可拒绝新请求，且不会主动销毁现有处理中请求。Node 24 原生 HTTP Server 提供请求接收/连接资源边界，无需额外依赖。正式 `main.ts` 继续先加载根 `.env` 后再导入 `AppModule`，仅调整已有 `NestFactory.create` 选项并在 `listen` 前配置 HTTP Server：请求头 15 秒、完整请求 60 秒、Keep-Alive 空闲 5 秒、请求头最多 100 个、单连接最多 1000 次请求。没有设置通用响应超时，以保留未来 SSE 长连接能力。

新增 3 项纯单测和 2 项真实 Node HTTP E2E（包含关闭钩子屏障和拒绝新连接 503）；Docker 隔离烟测复用正式 HTTP 限制配置。维护者 Windows 完整 `ready` **退出码 0**：31 个测试文件 **381/381 单测**、2 个 E2E 文件 **12/12 E2E**、`vp check` 235 个文件格式正确及 111 个文件零警告/错误、67 份 Markdown 检查、Vue/React/NestJS 类型检查及构建全部通过。Docker `pnpm install --frozen-lockfile`、服务端镜像构建和隔离烟测均通过，**退出码 0**；健康/就绪探针 200，未开放工程/设备接口 404。E2E 期间预期关闭状态 503 和 Terminus 错误日志不是非预期故障。本批无新依赖、Catalog/锁文件不变，不修改 Prisma、Vue/React、Core、工业网关或正式 API。真实 Linux SIGTERM、PostgreSQL 真库与工业现场仍未在本批验证。详见 [ADR-0051](adr/0051-http-ingress-shutdown-policy.md)。PR 保持 Draft，未经授权不合并；本次仅追加文档，建议复查 `vp check` 与 `pnpm run docs:check`。

## 2026-11-13 · V0.3 第二十批：Linux 容器实际 SIGTERM 关闭验证（Draft 待 Windows/Docker 验收）

第十九批 PR #41 已根据维护者明确授权通过 Squash Merge 合入 `main`（`711ef6c`），Windows 381/381 单测、12/12 NestJS E2E、完整 `ready` 退出码 0，Docker 冻结安装和隔离烟测退出码 0。本批在 `test/v0.3-linux-sigterm-container` 独立验证 Linux 正式 Node 进程作为容器 PID 1 收到 `SIGTERM` 后完成 NestJS 关闭钩子和正常退出。

实查 NestJS 12.0.3 源码：原 `enableShutdownHooks()` 会在清理后重发 SIGTERM，可能以 143 退出；正式入口改用上游原生 `enableShutdownHooks([], { useProcessExit: true })`，在全部关闭钩子执行完成后退出 0。Docker 同一隔离镜像新增第二阶段：`--network none` 启动正式 `CMD`，容器内部用回环探针等待就绪并确认工业设备写入仍为 404，再通过 Docker 发送真实 SIGTERM，等待并检查退出码严格为 0；最后无论成功失败清理容器。原有第一阶段烟测保留。

本批**无新 npm 依赖、Catalog、pnpm 锁文件、Prisma、Core、Vue/React 或业务 HTTP 路由变更**；维护者已在 Windows 实测 **381/381 单测、12/12 E2E**、完整 `ready` **退出码 0**，并通过 Docker 冻结安装、隔离烟测及正式 Linux Node PID 1 SIGTERM / 退出码 0 验证，Docker 退出码 0。此后追加仅在显式允许本机 Swagger 时打印实际文档地址的 Pino 启动日志，复用注册路由常量并增加 2 项单测；预计最新分支 **383 项单测、12 项 E2E**，新增改动仍待 Windows/Docker 复验。实际在途请求排空、SSE/WS、代理摘流与工业现场仍属于后续专项，见 [ADR-0052](adr/0052-linux-sigterm-container-shutdown.md)。

按维护者 2026-11-10 已确认的规则，所有由 AI 创建的 GitHub PR（包含 Draft）创建后立即指派 `@adui-dev` 并核验。此前漏掉的 PR #39、#40、#41 已补充指派，本批 PR 也必须在创建后验证；未经授权不合并。

## 2026-11-13 · V0.3 第二十一批：本机只读模拟工程与 Tag SSE（Windows / Docker 验收通过，Draft 待合并）

前第二十批 PR #42 已在维护者授权下通过 Squash Merge 合并至 `main`（`7e78de4`）。维护者曾实测 Swagger 日志增量前的 381/381 单测、12/12 E2E、完整 `ready` 与 Docker Linux SIGTERM 双阶段退出码 0；之后 2 项 Swagger URL 单测及终端编码说明仍缺最新合并提交的完整 Windows 验收，不能把 381 项当成 383 项已通过。

第二十一批选择为更贴近 FR-004、FR-009 的**本机诊断型模拟数据接入**，而非继续增加无关服务端依赖。正式 `AppModule` 仍只挂载健康与就绪接口；另有 `LocalDemoAppModule` 只在 `SCADA_LOCAL_DEMO_API_ENABLED=true`、非生产、实际监听 `127.0.0.1` 时由 `main.ts` 显式选择。新增 `GET /api/dev/demo/project`、`GET /api/dev/demo/tags`、`GET /api/dev/demo/events`，复用 Core 水处理工程、TagStore、WaterTreatmentSimulator 和 snapshot/delta 质量协议；所有数据均为本机模拟，模拟中断产生 STALE，恢复后新序列号递增。

新增访问策略 2 项单测、模拟服务 4 项单测、正式根模块默认 404 的 1 项 E2E，以及本机演示模块的 4 项 E2E（含 Swagger JSON、SSE 快照、断流清理），维护者 Windows 已实测 **389/389 单测（33 个文件）、17/17 E2E（3 个文件）**，完整 `ready` **退出码 0**，`vp check` **245 个格式文件通过、119 个受检文件零警告/错误**，69 个 Markdown 检查及 Web/Server 类型检查与构建成功。Docker 镜像冻结安装、原隔离烟测和正式 Linux SIGTERM / 退出码 0 回归通过，**Docker 退出码 0**；E2E 的 503 / Terminus 错误日志为预期关闭状态负面测试。无新依赖、锁文件、Prisma、Core、Vue/React 或工业接口修改。旧 `/demo` SSE 服务、双框架 Runtime 和 Docker 生产默认行为不变；这不是正式工业网关、真实认证、工程版本 API 或生产 Tag 流。本批未执行 PostgreSQL 真库回归、工业现场验证或手工 Swagger/SSE 浏览器交互验收；仅追加验收文档后建议复查格式和文档检查。PR #43 仍保持 Draft，未经明确授权不合并。参见 [ADR-0053](adr/0053-local-readonly-demo-telemetry.md)。

## 2026-11-13 · V0.3 第二十二批：共享 Runtime 只读 Tag 数据源抽象（Windows / Docker 已通过，Draft 待合并）

第二十一批 PR #43 已依据维护者明确授权 Squash Merge 至 `main`（`9d592c4`）。其 Windows 基线为 **389/389 单测、17/17 E2E**，完整 `pnpm run ready` 与 Docker 冻结安装/隔离烟测/Linux SIGTERM 退出码均为 0；尚无手动浏览器 Swagger/SSE 交互记录，不能当作正式生产订阅验证。

本批按照 [ADR-0054](adr/0054-readonly-tag-source-adapters.md) 将 `packages/runtime/src/runtime.ts` 内部的 `fetch("/demo/project")` 与 `EventSource("/demo/events")` 抽出为可注入 `ReadonlyTagSource`。同源固定预设 `standalone` 保持两套 Web 当前 `/demo` 行为不变，`nest-local` 仅指向上批已实现的受控 `/api/dev/demo` 路由；不新增任意 URL、自定义设备地址或浏览器代理。React/Vue 原有 Runtime 构造函数继续兼容；Tauri 离线模拟未修改。

新契约为 `loadProject(AbortSignal)`、`subscribe({onMessage,onDisconnected})`、`close()`，原始消息仍由共享 Core `applyDemoChange`、`TagStore` 校验；首次订阅或每次断线后必须接收 snapshot，才允许 delta。重新启动按代次隔离，stop 中止挂起请求、清理订阅并将旧值标记 STALE，防止迟到回调覆盖新会话。新增 4 项固定 SSE 适配器测试、7 项 Runtime 生命周期及安全回归。维护者于 2026-11-13 Windows 实测：**Runtime 专项 21/21（3 文件）**、**全量单测 400/400（35 文件）**、**NestJS E2E 17/17（3 文件）**，`vp check` **249 个文件格式正确、122 个文件零错误和零警告**；Prisma Client 7.10.1 生成、70 个 Markdown 检查、Core/双 Web/NestJS 类型检查及构建均通过，完整 `ready` **退出码 0**。Docker 镜像冻结安装、隔离烟测、正式 Linux PID 1 SIGTERM 进程正常退出 **退出码 0**，Docker 命令 **退出码 0**。E2E 中的 Terminus 503 是主动模拟关闭的预期负面用例。无依赖、数据库、NestJS、Vue/React 页面或工业 Gateway 变更；本批不算真实工业订阅实现，尚无手工页面断连演练、PostgreSQL 真库及工业现场测试。PR #44 保持 Draft，未经明确合并授权不合并；本次仅更新验收记录，建议复查格式与文档检查。

## 2026-11-13 · V0.3 第二十三批：模拟 SSE 心跳与 Tag 数据静默监测（Windows / Docker 验收通过，Draft 待合并）

第二十二批 PR #44 已经维护者明确授权 Squash Merge 合入 `main`（`23d29fa`）。维护者 Windows 实测基线 **400/400 单测、17/17 NestJS E2E**，完整 `ready` 与 Docker 独立镜像/HTTP 隔离烟测/Linux SIGTERM 退出码均为 0。上批新增的可注入 `ReadonlyTagSource`、固定同源 SSE 预设和 snapshot 优先策略已合并；人工浏览器断线演练与工业现场尚未验证。

本批依照 [ADR-0055](adr/0055-sse-heartbeat-and-tag-silence.md)，在原水处理 SSE 与本机受控 NestJS SSE 中每 5 秒发送一次**具名 heartbeat 事件**，不混入共享 `TagChange`；浏览器源适配器将任何 SSE 活动视为传输存活，连续 15 秒完全静默才关闭旧 EventSource 并以原固定同源 URL 重建；共享 Runtime 另以 12 秒无有效 Tag 值检测数据过期，降级旧读数为 STALE，增加中文 `stale` 状态，不允许心跳或空增量伪造正常更新。既有 30 秒模拟周期中的 8 秒停采样与质量演练保留，断连后仍要求先 snapshot 再 delta。

新增 5 项适配器心跳/重连单测、3 项 Runtime 数据质量单测及 1 项 NestJS SSE 控制器单测。维护者 2026-11-13 Windows 实测 **Runtime 专项 29/29、Server 专项 79/79、全量单测 409/409（36 个文件）、NestJS E2E 17/17（3 个文件）**；`vp check` **251 个文件格式正确、123 个受检文件零警告/错误**，Prisma Client 7.10.1 生成、71 份 Markdown 文档检查、Core/双框架/NestJS 类型检查及构建均成功，完整 `ready` **退出码 0**。Docker 镜像冻结安装、隔离 HTTP 烟测、正式 Linux PID 1 SIGTERM 退出码 0，**Docker 命令退出码 0**。E2E 的 HTTP 503 / Terminus 错误为预期关闭负面测试。无新依赖、锁文件、Prisma、Core Schema、Vue/React 页面、工业 Gateway 或生产 API 修改。Tauri 离线运行时和浏览器默认 `/demo` 保持不变；5/12/15 秒阈值仅为本机模拟参数。尚无人工浏览器断流演练、SSE 并发压测、PostgreSQL 真库和工业现场验证。本次仅追加验收文档后建议复查格式和文档检查。PR #45 保持 Draft，未经明确授权不得合并。

## 2026-11-13 · V0.3 第二十四批：浏览器 SSE 回归与前台恢复时效

基于已合并第二十三批的 `main`（`e9c2516`），在分支 `feat/v0.3-sse-browser-recovery` 开展本批工作。新增真实 Chrome/Edge 的 React/Vue SSE 浏览器回归脚本，模拟“具名心跳继续但 Tag 停更”和“整个 SSE 事件回调静默”两种独立故障，检查断流自动重建与退出页面后的资源释放。共享 Runtime 在后台标签页恢复前台时立即复查 15 秒传输静默与 12 秒 Tag 数据时效，并注销可见性监听，不修改双框架页面及真实工业接口。

当前仅实现源码与测试方案。新增浏览器脚本已在协作容器做 Node 语法检查，**Windows Vite+ 全链、真实 Chrome/Edge 浏览器执行、代理半开及多客户端负载仍待维护者实测**。具体设计见 [ADR-0056](adr/0056-sse-browser-visibility-recovery.md)，验收项见 [VALIDATION](VALIDATION.md)。本批 Draft PR 未获验收授权前不合并。

## 2026-11-13 · V0.3 第二十四批首轮 Windows 验收阻塞及修复

维护者提供首轮实际日志：`pnpm run test:sse:browser` 因 `fetch failed` 退出码 1（尚无三项服务的运行日志，原因未确认）；`pnpm run test:runtime` 结果为 **30/31**，新版前台唤醒用例在本地 `STALE` 后收到 `sequence=2` 不能恢复。复核发现将本地显示过期写回共享 TagStore 会占用远端序列号，存在真实新值被错拒风险。已在本批分支改为按 Tag 的 Runtime 展示层过期覆盖，不修改共享序列校验，补充旧序列仍被拒绝、下一条真实新序列恢复及多 Tag 独立恢复的回归。浏览器脚本同时读取根 `.env` 开发端口并补充可定位失败 URL 的前置检查。**修复后 Windows 专项和完整质量链尚未重新实测**；Draft PR #46 仍不合并。

## 2026-11-13 · V0.3 第二十四批：第二轮 Windows 自动化验收通过

维护者继第一轮失败后同步最新分支并重新执行了本机质量链，现已提供日志证明：**React / Vue SSE 浏览器回归均通过（`test:sse:browser` 退出码 0）、Runtime 专项 32/32（3 文件）、全量单测 412/412（36 文件）、NestJS E2E 17/17（3 文件）**；`vp check` 检查 253 个文件格式正确、124 个受检文件零错误零警告；72 份 Markdown 检查通过。完整 `pnpm run ready` 退出码 **0**，包含 Catalog/配置/中文文案、Prisma Client 7.10.1、双 Web 与 NestJS 类型检查和构建。此前 `fetch failed` 源于浏览器预检查服务/端口未与实际运行环境对齐，现脚本读取根 `.env` 并能确认两端本机地址；此前 STALE 与 sequence 冲突已通过 Runtime 展示层过期质量覆盖修复。

这证明本机浏览器接收/重连生命周期自动化成功，不等于真实网络丢包、Nginx 半开或工业现场可靠性已确认；本批未执行 Docker 增量回归、人工后台标签页节流、SSE 高并发、生产身份权限或 PostgreSQL 真库验证。**PR #46 仍保持 Draft、Assignee 为 `@adui-dev`，等待维护者明确合并授权**。上述实测发生在本次验收文档追加之前，文档最新提交需按需复查 `vp check` 和 `pnpm run docs:check`。

## 2026-11-13 · V0.3 第二十五批：本机 SSE 多客户端与背压保护（待验收）

以 PR #46 已合并的 `main` 提交 `a2b3685` 为基线，新建 `feat/v0.3-sse-backpressure-proxy-check`，针对独立 Node 水处理 SSE 模拟服务原先无连接数上限、无写缓冲背压处理的问题，增加 32 路上限、每路 64 KiB 待发送字节保护、慢客户端快速断开、响应关闭自动回收；新增六路并发真实 HTTP SSE 及 Docker Nginx 双框架代理独立烟测入口。共享 Core、Runtime、Vue/React 页面、NestJS、Tauri、工程 Schema、数据库与设备写入边界均未改变；不增加 npm 依赖。

已在协作容器以 Node 内置测试器对隔离副本执行连接管理 8 项检查，8/8 通过，其中包含真实回环 HTTP 32 路连接、超额 HTTP 503 和释放后重入；源文件静态语法检查亦完成。本批尚未完成维护者 Windows `pnpm run ready`、独立模拟服务实际端到端、Docker Nginx 双代理烟测、真实半开代理、后台页计时器及高并发现场性能验证。应按 [VALIDATION](VALIDATION.md) 和 [ADR-0057](adr/0057-local-sse-capacity-and-proxy-validation.md) 实测，Draft PR 未获授权前保持不合并。

## 2026-11-13 · 第二十五批首轮 Windows Lint 警告修复

维护者提供本批 `vp check --fix` 日志，发现 **9 条警告、0 个错误**：其中 8 条来自新 Node 原生测试未处理顶层 Promise，1 条来自 SSE 网络测试中的异步读取任务类型推断。仅对新增测试文件做最小必要修正：八项顶层 `await test(...)` 保持完整断言，网络客户端以 `Promise.resolve()` 声明可等待读取任务。没有修改 SSE 服务端容量、写缓冲、Tag 协议、Core 或双框架页面。最新修复完成静态语法检查，实际 Windows 质量链仍待重新执行；PR #47 继续 Draft、不合并。

### 第二十五批 Windows Docker Nginx 代理端口漂移（2026-11-13）

维护者实际执行了 `pnpm run test:sse:clients`：Node 资源测试 **8/8 通过**；`pnpm run test:sse:network`：本机 `127.0.0.1:14178/events` 六路快照、具名心跳、单路断开隔离及重订阅通过，**退出码 0**。`pnpm run docker:demo:up` 已完成四个镜像构建，Demo 和 NestJS 容器为 Healthy，React/Vue 容器已启动。

但 `pnpm run test:sse:proxy` 在首个 React 代理入口 `127.0.0.1:18080/demo/events` 返回 **ECONNREFUSED，退出码 1**，没有运行到 Vue 代理。Docker Desktop 显示实际宿主机发布端口为 React `8080`、Vue `8081`；维护者根目录 `.env` 则配置 `18080`、`18081`。检查发现 Docker 演示脚本的 Compose 命令缺少显式 `--env-file .env`，且 `scripts/check-env-config.mjs` 与 Compose 内端口回退值同根模板存在漂移。

本批补丁仅修复 Docker 配置读取：演示栈 `up/down/logs` 与新增 `ps` 命令统一显式加载仓库根 `.env`；Compose 四组端口回退值同步为根 `.env.example` 默认值；`env:check` 强制验证脚本及四组默认值，防止再次静默降级到旧端口。**没有修改 SSE 服务、NestJS 或 Vue/React 业务代码，也未执行 Docker 或重启维护者计算机上的容器。**

维护者同步分支后，建议在仓库根目录执行 `pnpm run env:check`、`pnpm run docker:demo:up`、`pnpm run docker:demo:ps` 和 `pnpm run test:sse:proxy`；`docker:demo:ps` 的宿主机端口应分别显示 `127.0.0.1:18080->8080/tcp` 和 `127.0.0.1:18081->8080/tcp`。如仍不一致，需检查 PowerShell 是否存在 `SCADA_REACT_PORT`/`SCADA_VUE_PORT` 同名进程环境变量覆盖；切勿粘贴完整 `docker compose config --environment`，其中可能包含凭据。修复后的 Windows Docker Nginx 代理烟测、`vp check`、`docs:check` 和完整 `ready` 尚未实测。

## 2026-11-13 · 第二十五批 Docker Nginx 代理复验通过

继旧 Compose 命令遗漏根 `.env` 造成端口漂移后，维护者已重新运行 `pnpm run env:check`、`pnpm run docker:demo:up`、`pnpm run docker:demo:ps` 和 `pnpm run test:sse:proxy`：环境/LF 检查通过，四镜像构建并启动，Demo/Server Healthy；Docker 真实宿主机映射为 React `18080->8080`、Vue `18081->8080`，两条 Nginx SSE 代理均通过六路 snapshot、具名 heartbeat、单路断开隔离和重订阅，**代理测试退出码 0**。结合上一份日志，独立 SSE 客户端单测 **8/8**、直连网络六路回归 **退出码 0**。

本批 Windows Docker 代理验收确认已完成，但 **最新 `vp check`、`docs:check` 和完整 `ready` 尚未提供**，真实 Nginx 半开故障、持续高并发、生产身份权限、真库和工业现场仍未验证。只追加验收记录，不修改已验收业务代码；PR #47 Draft 待最终验收与明确合并授权。

### 第二十五批 Windows 完整质量链最终复验（2026-11-13）

维护者上传 PowerShell 实测日志，针对本批已修复代码确认：

- `vp check`：**257 个文件格式正确**，127 个受检文件**无警告、Lint 错误或类型错误**，命令退出码 **0**。此前 9 条类型感知 Lint 警告均已消除。
- `pnpm run docs:check`：**73 份 Markdown 文档通过**，退出码 **0**。
- `pnpm run ready`：**退出码 0**。依赖检查 **11 个清单、51 项 Catalog**，共享配置 9 个 TSConfig 消费端，中文文案 153 个自有文件，根环境与 LF 检查通过；Prisma Client **7.10.1** 生成成功。
- 全量 Vitest **412/412 通过（36 个文件）**；纳入 ready 的 SSE Node 专项 **8/8 通过**，含真实回环 HTTP 32 路容量、第 33 路 HTTP 503 和释放后重新订阅。
- NestJS E2E **17/17 通过（3 个文件）**，包含预期的服务关闭负面检查；日志中的 HTTP 503 / `Health Check has failed!` 属于通过的故障场景，不是失败。
- Vue、React、NestJS 类型检查与构建全部通过。
- 结合此前维护者独立网络日志：`test:sse:network` 实际六路 HTTP SSE 通过、退出码 0；`test:sse:proxy` 在 React `18080` 与 Vue `18081` 的 Docker Nginx 双入口通过、退出码 0，Demo 与 Server 为 Healthy。

**自动化验收结论：第二十五批 Windows 完整质量链及 Docker Nginx SSE 代理专项均通过。** 注意本段验收记录追加后尚未再次执行最新文档的格式与静态检查，建议合并审查前运行 `vp check`、`pnpm run docs:check`。仍未验证真实 Nginx 半开连接、持续高并发/慢消费者长期负载、生产认证、PostgreSQL 真库和工业现场设备；不能把本机 Demo 资源上限视为工业 SLA。PR #47 继续 Draft，待维护者明确同意后才能合并。

## 2026-11-13 · V0.3 第二十六批：TCP 下行静默与持续多客户端回归（待维护者验收）

从第二十五批已合并的 `main` 提交 `cf13808` 创建 `feat/v0.3-sse-transport-fault-soak`。本批只扩展本机 SSE 自动化：新增回环透明 TCP 代理，可让已建立的 SSE socket 保持连接、只暂停下行字节；基于现有 Chrome/Edge 检查 Vue/React Runtime 是否按 12/15 秒时效完成 STALE、主动重连、快照恢复与资源释放，并可通过 Docker Nginx 演示入口执行相同流程。另为已有 Node 六路 SSE 测试添加显式的至少 12 次心跳与增量持续观测。正常浏览器和网络烟测的默认行为不变，不增加依赖，不修改任何产品运行时或设备接口。

协作环境的 Node 22 原生 HTTP/TCP 故障代理单测 **3/3 通过**，证明工具自身可阻断真实下行字节而保留连接，其他 SSE 仍可收消息。分支源码已通过静态 JavaScript 解析。**尚未在维护者 Windows 完整 pnpm 工作区执行新脚本、真实 Chrome/Edge 双框架恢复、Docker Nginx 故障模式或六路持续测试**；`vp check`、`pnpm run docs:check` 与 `pnpm run ready` 待维护者实测。验收计划详见 [ADR-0058](adr/0058-tcp-sse-fault-and-soak-tests.md) 和 [VALIDATION](VALIDATION.md)。PR 保持 Draft，未经明确授权不合并。

### 第二十六批首轮 Windows 浏览器与 Lint 反馈（2026-11-13）

维护者已启动 `dev:react`（`127.0.0.1:15173`）和 `dev:vue`（`127.0.0.1:15174`），均显示 Vite+ Ready。运行 `pnpm run test:sse:fault:browser` 后，**React 的真实 TCP 下行阻断、STALE、主动重连和连接回收通过**；Vue 在注入前断言失败：`故障注入前必须只有一条有效 SSE TCP 流`（实际 **0 !== 1**），因此整条命令退出码 1，**不能标记为双框架通过**。`vp check --fix` 反馈 129 个受检文件 **0 errors、1 warning**：浏览器脚本 `recovered` 变量未使用，并已运行格式修复。

**已定位代码根因：** 测试专用 TCP 故障代理原先仅用 socket 的第一条 HTTP 请求行决定是否为 SSE；浏览器可能复用 Keep-Alive 连接，先获取 Vue 页面资源，再在同一 socket 上请求 `/demo/events`，从而出现 UI 已经 live、代理 `activeSseCount() === 0` 的分类遗漏。该结论来自代理实现缺陷；当前日志没有直接抓到 Vue 每个 socket 的请求顺序，故不将复用行为描述为已经抓包证实。

**本分支定向修正：** TCP 代理对同一个下游连接持续识别后续的 `GET /demo/events`/`GET /events` 请求行，使用最多 256 字节尾部缓存跨 TCP 分块解析，不改变普通流的转发规则。新增第 4 条 Node 回归，用同一个 `http.Agent({ keepAlive: true, maxSockets: 1 })` 确认同一 socket 先访问 `/health`、再访问 `/demo/events`，随后可以冻结真实 SSE 字节且完成连接回收。浏览器脚本要求页面恰有一条有效 EventSource 且测试代理恰有一条 SSE socket，稳定 400ms 才故障注入，消除初次页面加载时的判断竞态；`recovered` 现参与同源订阅路径一致性断言，修复未使用变量警告。

**修复后验证状态：** 代码通过静态 JavaScript 语法解析，协作环境的独立 Node 22 Keep-Alive 实验复现成功，但**没有在完整仓库执行修改后的四项 Node 单测、双框架真实 Chrome/Edge、`vp check` 或 `pnpm run ready`**。维护者需同步分支后重跑 `pnpm run test:sse:fault:unit`、`pnpm run test:sse:fault:browser`、`vp check`、`pnpm run docs:check`、`pnpm run ready`；Docker 专项与持续长连接仍独立待测。

只更新测试工具和验收文档，没有改动共享 Runtime、Core、Vue/React 页面或生产服务；PR #48 继续 Draft，不经明确授权不合并。

### 第二十六批第二轮 Windows 双框架与完整质量链复验通过（2026-11-13）

维护者上传最新 PowerShell 日志证实：`pnpm run test:sse:fault:browser` 分别打印 **React 和 Vue 真实 TCP 下行阻断、STALE、主动重连及连接回收通过**，浏览器测试退出码 **0**。此前 Vue 的 `0 !== 1` SSE socket 分类失败已由 Keep-Alive 复用识别及稳定就绪判断修复；本轮不再复现。

`vp check` 实测 **260 个文件格式正确，129 个受检文件零警告、零错误，退出码 0**；此前 `recovered` 未使用变量告警已经消除。`pnpm run docs:check` **74 个 Markdown 文件通过**。`pnpm run ready` **退出码 0**，包括依赖检查 11 个清单/51 项 Catalog、9 个 TSConfig 消费端、155 个自有文件中文文案检查、根环境与 LF 检查、Prisma Client 7.10.1 生成、Vue/React/NestJS 类型检查和构建。全量 Vitest **412/412（36 文件）**、Node SSE 连接资源专项 **8/8**、Node TCP 故障代理专项 **4/4**（含同一 Keep-Alive socket 的后续 SSE 请求）、NestJS E2E **17/17（3 文件）**。

E2E 中的 HTTP 503 / `Health Check has failed!` 属于主动模拟服务不可用的预期负面测试，不代表 E2E 失败。

**仍待独立验收：** `pnpm run test:sse:fault:proxy`（Docker Nginx 双框架故障注入）、`pnpm run test:sse:soak` 与 `pnpm run test:sse:soak:proxy`（六路持续心跳及增量）。本批实际故障注入为本机测试代理阻断 TCP 下行字节，不等同真实 Nginx 半开、长时高并发、生产鉴权、PostgreSQL 真库或工业现场验收。

本次仅提交验收文档，**文档提交后的 `vp check` 与 `docs:check` 尚未重新执行**。PR #48 保持 Draft、Assignee `@adui-dev`，没有收到明确合并授权。

### 第二十六批最终 Docker TCP 故障与持续连接验收通过（2026-11-13）

维护者提供最新 Windows PowerShell 日志，本批剩余 **3 条专项测试全部通过，均退出码 0**：

- `pnpm run docker:demo:ps`：本机演示栈 Demo、NestJS Server 均 `healthy`；React 宿主机映射 `127.0.0.1:18080->8080/tcp`，Vue `127.0.0.1:18081->8080/tcp`，与统一根 `.env` 一致。该日志不代表更改或重新部署 Docker。
- `pnpm run test:sse:fault:proxy`：**React/Vue Docker Nginx 双框架均通过**真实 TCP SSE 下行静默注入、Tag STALE、主动重连、快照恢复和连接回收，**退出码 0**。
- `pnpm run test:sse:soak`：独立 Demo `127.0.0.1:14178/events` 六路流通过首包快照、具名心跳、单路断开隔离、新快照，随后每路持续至少 **12 次心跳和有效增量**、连接清理通过，**退出码 0**。
- `pnpm run test:sse:soak:proxy`：Docker Nginx 的 React `18080/demo/events` 与 Vue `18081/demo/events` 两入口各六路全部通过上述持续事件与连接回收验证，**退出码 0**。
- 专项完成后再次执行 `vp check`：**260 个文件格式正确、129 个受检文件零警告零错误，退出码 0**；`pnpm run docs:check`：**74 份 Markdown 文件通过，退出码 0**。

结合前轮维护者实测，双框架开发环境 `test:sse:fault:browser` **退出码 0**，完整 `pnpm run ready` **退出码 0**：全量 Vitest **412/412（36 文件）**、Node SSE 资源 **8/8**、Node TCP 故障代理 **4/4**、NestJS E2E **17/17（3 文件）**，双框架和 NestJS 类型检查、构建通过。**第二十六批本机 Windows/Docker 自动化验收项已全部通过。**

**范围限制：** 真实被阻断的是本机测试代理内的 TCP SSE 下行字节，未直接模拟真实 Nginx 宕机、物理断网、工业网关故障。有限六路持续观测不是长期高并发/慢消费内存背压或生产 SLA，生产鉴权、PostgreSQL 真库与现场设备仍未验收。本次仅追加验收记录，**最新文档提交后的 `vp check` 与 `docs:check` 尚未重新执行**；建议合并前再做一次静态复查。PR #48 继续 Draft，未经维护者明确授权不得合并。

## 2026-11-13 · V0.3 第二十七批：共享 Runtime 链路诊断（待 Windows 验收）

基于第二十六批已合并 `main`（`1ae6b29`），从 `feat/v0.3-runtime-diagnostics` 新增共享的本机运行时诊断快照，并在 Vue/React 两套运行监控页以相同字段展示：当前状态、断连过程累计次数、最后一次有效 Tag 被本机接受的时间、状态发布时的数据年龄、四档 Tag 质量分布。Tauri 离线模式复用快照但不虚构重连，且仅使用本机内存，不增加工业接口、数据库或新的依赖。诊断年龄是本机收到有效更新后的时长，不能解释为 PLC 采样或网络传输延迟。

新增 Vitest 回归覆盖断连去重、12 秒过期后显示质量、按序列恢复和重启清零等。本批代码、测试、ADR-0059 已提交开发分支；**维护者 Windows `test:runtime`、`ready`、双框架浏览器/桌面 UI 验证尚未执行**，不能继承第二十六批已通过结果。进度和验收边界见 [VALIDATION](VALIDATION.md) 与 [ADR-0059](adr/0059-runtime-local-diagnostics.md)。PR 保持 Draft，需经明确授权后才能合并。

### 第二十七批 Windows 完整质量链与双框架浏览器复验通过（2026-11-13）

维护者上传 PowerShell 日志，确认本批新增诊断与既有 SSE 能力在 Windows 仓库工作区通过：

- `pnpm run test:runtime`：**退出码 0**；其中新增 `packages/runtime/test/diagnostics.test.ts` **5/5 通过**，共享 Runtime、TagSource 与离线 Runtime 测试通过。
- `vp check`：**263 个文件格式正确，131 个受检文件零警告、Lint 错误与类型错误，退出码 0**。
- `pnpm run docs:check`：**75 个 Markdown 文件通过，退出码 0**。
- `pnpm run ready`：**退出码 0**；依赖 11 个清单/51 项 Catalog、9 个 TSConfig 消费端、157 个自有代码或配置文件中文文案检查、根 `.env` 与 LF 检查通过；Prisma Client **7.10.1** 生成成功。
- 全量 Vitest：**417/417（37 个文件）**；其中 Runtime 诊断测试 5/5。
- Node SSE 连接资源专项：**8/8**；TCP 故障代理专项：**4/4**。
- NestJS E2E：**17/17（3 个文件）**。其中主动模拟关闭的 HTTP 503 / Terminus Health Check 失败日志属于预期负面测试，不是失败。
- Vue、React、NestJS 类型检查及构建全部通过；日志显示 React 3899 个模块、Vue 3844 个模块完成构建，NestJS 服务端构建完成。
- `pnpm run test:sse:browser`：React、Vue 的 SSE 心跳、Tag 过期、静默重连和资源清理通过，**退出码 0**。
- `pnpm run test:sse:fault:browser`：React、Vue 的真实 TCP 下行阻断、STALE、主动重连和连接回收通过，**退出码 0**。该浏览器脚本同时检查诊断面板存在、四档质量总数与可见 Tag 数一致、STALE 统计和重连过程计数。

**本批 Windows 自动化质量链与双框架浏览器回归通过。** 浏览器自动化断言已覆盖诊断面板的数据一致性；维护者尚未单独报告手工视觉验收或 Tauri 桌面人工验收，因此不将两项标记为完成。

诊断的 `dataAgeMs` 仍只代表本机接受有效 Tag 后经过的时间，不是 PLC 采样延迟或网络 RTT；`reconnectCount` 是去重后的连续断连过程数，不是实际 TCP 重建计数。生产认证、真实工业网关、PostgreSQL 真库、历史诊断持久化及工业现场尚未验收。

本段为验收记录追加后，**尚未重新执行最新文档的 `vp check` / `docs:check`**；建议合并审查前再运行一次。PR #49 继续保持 Draft，Assignee `@adui-dev`，未经明确授权不得合并。

## 2026-11-13 · V0.3 第二十八批：本机 Runtime 状态事件时间线（开发分支，待验收）

第二十七批 PR #49 已按维护者授权 Squash Merge，`main` 为 `ee996c0`。从该提交创建 `feat/v0.3-runtime-status-history`，仅扩展共享诊断快照：会话内最近 20 条状态变化，按连续状态去重，提供唯一序号与本机时间；React/Vue 共用字段、中文状态标签及样式，Tauri 离线模拟只记录 `simulation`。新增 Vitest 与浏览器 SSE 状态历史断言，不改变 Runtime 12/15 秒过期重连策略、TagStore、工业只读接口或 Schema。

本批新增逻辑与 ADR-0060 均提交开发分支，**Windows 的 `pnpm run test:runtime`、`vp check`、`docs:check`、`ready` 和双框架浏览器检查尚待维护者执行**，不能继承第二十七批 417/417 的成绩。工业报警/日志历史、PLC 端时间同步、生产认证、工业网关与现场设备均不在本批范围。PR 保持 Draft，明确授权后才能合并。

### 第二十八批 Windows 双框架 SSE 浏览器回归（2026-11-14）

维护者提供 PowerShell 实测日志，当前分支针对第二十八批状态时间线功能执行：

- `pnpm run test:sse:browser`：React `127.0.0.1:15173` 与 Vue `127.0.0.1:15174` 均输出“浏览器 SSE 心跳保活、Tag 过期、静默重连、资源清理通过”，**明确退出码 0**。脚本额外断言共享状态时间线初始 live、Tag 过期 stale、传输静默 reconnecting 与快照恢复 live，以及会话内事件上限。
- `pnpm run test:sse:fault:browser`：React/Vue 两端均输出“真实 TCP 下行阻断、STALE、主动重连及连接回收通过”。提供的输出到此结束，**未附 `Write-Host "TCP 故障退出码：$LASTEXITCODE"`**，因此只确认两端成功信息及脚本未输出错误，**暂不记录该命令的实际退出码**。

**仍待 Windows 实测**：`pnpm run test:runtime`、`vp check`、`pnpm run docs:check`、完整 `pnpm run ready`；以及手工 UI 和 Tauri 桌面验证。上述浏览器测试不能证明 Node/Vitest、Lint、类型、全量构建、真实工业网络、生产报警持久化已完成。

本次仅补充验收文档与 PR 说明，无业务代码变更。新增文档提交后的格式及文档静态检查仍待执行；PR #50 保持 Draft，需维护者明确授权方能合并。

## 2026-11-14 · V0.3 第二十九批：共享 Tag 定义目录与类型校验（待 Windows 验收）

第二十八批 PR #50 已合并，`main` 当前提交 `b018518`。基于此创建 `feat/v0.3-tag-definition-catalog`，开始 FR-004 的本机演示子集：Core 定义稳定 Tag ID、可变展示名称、数据类型、单位与描述；TagStore 可选注入目录并在 `apply/replaceSnapshot` 前验证非空值类型，整批失败保持原状态。水处理三项 Tag 定义由在线 Runtime、Tauri 离线模拟、独立 SSE 服务共用；Vue/React Studio 的模拟绑定候选展示类型、单位和描述。质量仍由实时 TagValue 动态表达。

本批没有升级工程 Schema 0.2.0、没有持久化项目级 Tag 定义、没有设备地址或协议映射；目录内存重命名不代表已保存。新增 Core/Runtime 测试与 ADR-0061 已提交分支，**Windows `test:unit`、`test:runtime`、`vp check`、`docs:check`、`ready` 和双框架浏览器尚待验收**，不得继承第二十八批成绩。FR-004 继续部分实现，详见 [VALIDATION](VALIDATION.md) 和 [ADR-0061](adr/0061-tag-definition-catalog.md)。

### 第二十九批首轮 Windows `vp check --fix` 解析失败（2026-11-14）

维护者首次执行本批格式修复时报告 `apps/web-react/src/studio/StudioPage.tsx:2016` 的 JSX 三元分支根节点数量错误，`vp check --fix` 在解析阶段失败。本轮已在 PR #51 中加入 Fragment 修复，并检查、修正了新增 Core readonly 字段测试与 Vue 未绑定 Tag 的提示。**代码修复已经提交，但尚无本批 Windows 复验通过证据**；后续仍需执行 `vp check`、`test:unit`、`test:runtime`、`docs:check`、`ready`、Vue/React SSE 回归和人工 UI 验证。

### 第二十九批 Windows `ready` 检查 TS1294 阻塞与修复（2026-11-14）

维护者本轮执行 `pnpm run ready` 的实际结果：

- **已通过**：依赖 Catalog 检查（11 个清单、51 项）、共享配置（9 个 TSConfig 消费端）、统一环境和 LF、中文文案（159 个自有文件）、Prisma Client 7.10.1 生成、`@adui/scada-core` Node 构建（`tsc -p tsconfig.build.json`）、`vp check`（267 文件格式正确，133 个受检文件零警告、Lint 错误和类型错误）。
- **首次失败**：`typecheck:web` 阶段的 `tsc --build` 报 `TS1294`，定位 `packages/core/src/tag-store.ts:60` 的 `constructor(private readonly catalog?: TagDefinitionCatalog) {}`。项目启用 `erasableSyntaxOnly`，不允许该参数属性语法。`ready` 因此中断，**不能宣称单测、E2E、文档检查或 Web/Server 构建通过**。
- **已修复但尚待复验**：在同一 Draft PR #51 分支将上述参数属性替换为显式 `private readonly catalog?: TagDefinitionCatalog` 字段及 `constructor(catalog?: TagDefinitionCatalog) { this.catalog = catalog; }`。对外调用方式、目录可选行为及 TagStore 原子校验逻辑未改变；未升级依赖、修改 tsconfig、变更业务协议。
- **后续验证**：维护者同步分支后重跑 `pnpm run ready`，记录真正执行到单测、NestJS E2E、docs 和双框架构建的结果；必要时分别执行 `pnpm run test:runtime` 和 React/Vue SSE 浏览器回归。

本段仅记录实际日志与代码修复，不代表修复后的 `ready` 已通过。PR 继续保持 Draft 和 `@adui-dev` 指派，未经明确合并授权不合并。

### 第二十九批 Windows 完整质量链复验通过（2026-11-14）

维护者上传最新完整 PowerShell 日志，确认此前 React JSX 分支解析错误与 `TagStore` 的 `TS1294` 参数属性错误已消除；`pnpm run ready` 已从头执行至最后的 NestJS 构建并返回 **退出码 0**：

- 单独 `pnpm run test:unit`：**426/426 通过（38 个文件），明确退出码 0**。其中新增 `tag-definition.test.ts` **6/6**，包括定义校验、稳定 ID、重命名、原子拒绝及动态质量。
- 单独 `pnpm run test:runtime`：**40/40 通过（4 个文件），明确退出码 0**。其中 `diagnostics.test.ts` **8/8**，包含错误值类型被 Runtime 拒绝的回归。
- `vp check`：**267 个文件格式正确、133 个受检文件零警告、Lint 错误或类型错误**；`pnpm run docs:check`：**77 个 Markdown 文件检查通过**。
- `pnpm run ready`：**退出码 0**；依赖 Catalog **11 个清单 / 51 项**、共享配置 **9 个 TSConfig 消费端**、环境/LF、中文文案 **159 个自有文件**、Prisma Client **7.10.1**、Core Node 构建、React/Vue/草稿存储与 NestJS 类型检查均通过。
- `ready` 中全量 Vitest 再次 **426/426（38 文件）**，Node SSE 连接资源 **8/8**、TCP 故障代理 **4/4**、NestJS E2E **17/17（3 文件）**，React **3900 个模块**和 Vue **3845 个模块**完成构建，NestJS 服务端构建结束。
- E2E 日志中预期的 HTTP 503、Health Check 失败由负面测试产生，不代表 E2E 失败；最终 **17/17 通过**。

**尚待本批专项实测**：React/Vue Studio 手工检查水位/水泵/流量 Tag 的类型、单位、描述和绑定撤销/导入导出，以及 `pnpm run test:sse:browser` 与 `pnpm run test:sse:fault:browser`。本轮 `ready` 不包含浏览器测试。Tauri 桌面人工测试、项目级 Tag 持久化、工业驱动、真实设备和工业现场同样不在本批已验证范围。

以上是**维护者 Windows 实测日志**，不是当前协作环境自行执行的结果。本次只新增验收文档记录；**最新文档提交后的 `vp check` / `docs:check` 尚未再次执行**。PR #51 保持 Draft，Assignee `@adui-dev`，未经明确授权不合并。

### 第二十九批 Windows 双框架 SSE 浏览器与最新静态检查通过（2026-11-14）

维护者在第二十九批 Tag 目录类型校验修复后再次执行本机检查，实际日志确认：

- `vp check`：**267 个文件格式正确，133 个受检文件零警告、Lint 错误和类型错误**。
- `pnpm run docs:check`：**77 个 Markdown 文件静态检查通过**。
- `pnpm run test:sse:browser`：React `http://127.0.0.1:15173`、Vue `http://127.0.0.1:15174` 均输出 SSE 心跳保活、Tag 过期、静默重连和资源清理通过，**退出码 0**。
- `pnpm run test:sse:fault:browser`：React/Vue 均输出真实本机 TCP 下行阻断、STALE、主动重连与连接回收通过，**退出码 0**。

结合上一轮完整 `pnpm run ready` **退出码 0**、全量 Vitest **426/426**、Runtime **40/40**、NestJS E2E **17/17**，本批自动化质量链及双框架 SSE 专项已得到 Windows 实测通过。

**未验收内容**：React/Vue Studio 手工检查三项演示 Tag 的类型、单位、描述、稳定 ID、绑定撤销、工程导入导出；Tauri 桌面人工回归；项目级 Tag 持久化、真实工业协议和现场设备。浏览器 SSE 通过不等于 Studio Tag 管理 UI 已人工确认。

本次仅更新验收文档及 PR 正文，不改变业务代码。**上述日志对应文档更新前的分支；最新验收文档提交后的 `vp check` / `docs:check` 尚未重跑**。PR #51 保持 Draft，指派 `@adui-dev`，未经维护者明确授权不得合并。

## 2026-11-14 · V0.3 第三十批：项目级 Tag 定义持久化与工程 Schema 升级

第二十九批 PR #51 已合并至 `main`，合并提交为 `69f36d64189ec0c4d6acda0dab6e142ae9eb6d2b`。第三十批实施基线为 `feat/v0.3-project-tag-definitions`，当前仍是开发分支，尚未合并。

本批将项目 Tag 元数据纳入框架无关的 `ScadaDocument 0.3.0` 根字段 `tags`，沿用稳定 `tagId`、可变 `displayName`、`dataType`、`unit` 和 `description`。图元绑定继续只保存稳定 Tag ID；质量、实时值、时间戳和序列号仍属于动态 `TagValue`。

显式迁移入口支持 `0.1.0/0.2.0 → 0.3.0`。历史工程按现存绑定生成 `unknown` 类型占位定义，不推断工艺类型或单位、不改写原绑定；未知类型不进入新的绑定候选，维护者确认类型后再使用。当前解析器只接受 0.3.0，未来或未知 Schema 拒绝。

工程 JSON、IndexedDB 草稿、旧 localStorage 草稿和 Project Snapshot 共用迁移契约。IndexedDB 历史草稿在事务内升级并推进 revision；历史快照先验证原 SHA-256，再返回带来源元数据的 0.3.0 查看副本，不原地覆盖历史记录。Dexie 数据库版本和 Project Snapshot 容器格式保持不变。

Vue/React Studio 均从当前工程 `state.document.tags` 读取目录与绑定候选，不再以代码常量作为项目目录。本批不包含完整 Tag 新增/编辑/删除表单；不新增 Prisma 表、项目保存 API、设备地址字段、工业协议映射或设备写入。完整 Tag 管理 UI 留待后续独立批次双框架对等实现。

当前代码、迁移、草稿存储、快照和 Core 测试已提交开发分支；Windows `test:unit`、`test:runtime`、`test:e2e:server`、`vp check`、`docs:check`、`ready` 与双框架 SSE 浏览器回归尚未针对本批执行。不得继承第二十九批的验收结果。实施决策见 [ADR-0062](adr/0062-project-tag-definitions-schema-030.md)。

### 第三十批 Windows 首轮质量链问题定位（2026-11-14）

维护者在历史快照 TS2345/TS2322 修复后实测：`vp check`（268 文件、133 受检文件零错误）及 `docs:check`（78 份文档）通过；`ready` 已通过 Core 构建、Vue/React/Draft Storage/NestJS 类型检查，但在 Vitest 阶段出现一个 SVG 测试套件初始化失败与一个历史工程测试断言失败，未执行到完整 E2E/构建。原因均是 Schema 0.3.0 升级后测试夹具保留了错误版本结构，现已在第三十批功能分支调整。

React SSE 浏览器和 TCP 故障测试均在进入 EventSource 订阅前报 `error`，并未进入 Vue 验收。已为浏览器脚本增加工程版本及 Tag 目录预检查和实际 Runtime 错误文案输出。当前仅怀疑旧模拟服务进程未重启或返回不匹配的工程版本，缺少实际响应记录，不能据此声称已修复 SSE 运行时故障。代码修复提交后仍需维护者执行 Windows 全链、双框架浏览器及人工验证，详见 [VALIDATION](VALIDATION.md)。PR #52 保持 Draft，未合并。

### 第三十批 Windows 完整质量链已跑通，模拟服务版本阻塞 SSE 浏览器（2026-11-14）

维护者第二轮 PowerShell 实测确认：`test:unit` **438/438**（38 文件）、`test:runtime` **40/40**（4 文件）、`test:e2e:server` **17/17**（3 文件）通过；`vp check` **268 文件格式正确、133 文件零错误**，`docs:check` **78 份 Markdown 通过**。`pnpm run ready` 已执行完整单测、SSE 资源 8/8、TCP 故障代理 4/4、NestJS E2E 17/17、双框架类型检查和构建（React 3900、Vue 3845 模块）及 NestJS 构建，日志末尾没有报错；维护者未单独打印该命令的退出码。原有 SVG 测试夹具和历史工程迁移测试故障已被最新修复覆盖，不再复现。

`test:sse:browser` 和 `test:sse:fault:browser` **仍未通过**：React 入口经 Vite 代理读取 `/demo/project` 返回 **Schema 0.2.0、没有 tags**，而当前代码需要 0.3.0。两条测试均在 React 的工程预检查阶段终止，Vue 尚未执行。版本不一致已确认，但其具体进程原因仍须本机确认；不能把错误直接认定为已修复或宣称双框架浏览器回归通过。应确认实际监听端口的工程进程并停止旧 Demo，启动当前分支 `dev:demo`，确认两个 Web 入口代理都返回 0.3.0 与三项 Tag 后再回归 SSE。

本批尚待真实跨框架 Studio 人工验证、旧浏览器草稿及历史快照实际迁移、Tauri/工业现场等限定范围验收。PR #52 继续 Draft，Assignee `@adui-dev`；最新验收文档提交后仍需静态复验。

### 第三十批自动化质量链及双框架 SSE 浏览器回归通过（2026-11-14）

维护者 Windows 最终复验：全量单测 438/438、Runtime 专项 40/40、NestJS E2E 17/17、SSE 资源 8/8、TCP 故障代理 4/4、`vp check` 268 文件/133 受检文件零错误、`docs:check` 78 文档通过，`ready` 全链执行到 NestJS 构建完毕；React/Vue 双端 SSE 和 TCP 故障浏览器回归均成功，最终浏览器测试退出码 0。之前 `/demo/project` 返回 0.2.0 的旧服务版本阻塞已被解除。维护者已明确授权合并 PR #52；合并后续进度另行记录。

未人工验收的是 Studio 两框架目录操作、跨框架 JSON 历史导入导出、真实旧版 IndexedDB/localStorage 与历史快照迁移体验。工业网关、PLC/DCS、生产设备写入不在本次范围。详见 [VALIDATION](VALIDATION.md)。

### V0.3 第三十批合并与第三十一批双框架 Tag 管理启动（2026-11-14）

维护者明确授权后，PR #52 已通过 Squash Merge 合并至 main，合并提交为 5781d6903de83ba25f4df8172538f6208c0b0c5d；合并前 GitHub 核验无冲突、未解决审查线程 0，Assignee 为 @adui-dev。第三十批 Windows 自动化验收记录显示全量单测 438/438、Runtime 40/40、NestJS E2E 17/17，以及 Vue/React 双端 SSE 和 TCP 故障回归通过；Studio 人工目录与历史旧草稿真实迁移体验仍需单独验收。

第三十一批基于以上 main 提交创建 feat/v0.3-studio-project-tag-management。已在 Vue/React Studio 增加项目 Tag 新增、编辑、删除表单，保持稳定 Tag ID、unknown 历史占位及绑定保护，全部变更调用共享 Core Editor；另增加 test:tags:browser 双框架浏览器回归入口。本批不改工程 Schema 或工业协议，不提供设备写入。当前分支尚未执行 Windows ready 或完整浏览器验收，不得视为通过。详见 [ADR-0063](adr/0063-studio-tag-management-dual-framework.md)。

### 第三十一批 Windows 首轮验收与浏览器断言时序修复（2026-11-14）

维护者 Windows 日志确认第三十一批 `vp check`（271 文件、135 受检文件零错误）、`docs:check`（79 Markdown）及 `pnpm run ready` 完整执行至 NestJS build，438/438 单测、SSE 8/8、TCP 代理 4/4、NestJS E2E 17/17、React/Vue 类型检查和构建均通过。React/Vue 工程互通 `pnpm run test:interop` 通过，退出码 0。

`pnpm run test:tags:browser` 在 React 的绑定删除保护断言处失败。代码审查发现测试在捕获删除拒绝状态栏消息前先触发 JSON 导出，导出成功提示覆盖了删除拒绝提示；Core 删除保护逻辑仍然有效。已调整浏览器脚本为先等待并断言“仍被…绑定”提示，再导出 JSON 验证绑定 Tag 仍存在。此为测试时序修复，最新脚本尚未由维护者 Windows 重新执行，不能记录为通过；Vue 测试尚未在首轮失败时执行。详见 [VALIDATION](VALIDATION.md)。

### 第三十一批最终 Windows 验收通过（2026-11-14）

维护者复验确认：`pnpm run test:tags:browser` 中 React、Vue 两端的 Tag 新增、编辑、绑定删除保护、删除与 JSON 往返均通过，退出码 0；`vp check` 271 文件格式正确、135 个受检文件零错误；`docs:check` 79 Markdown 通过。此前同一分支 `ready` 全链及 `test:interop` 已通过。浏览器测试断言时序修复已在双框架实际浏览器中验证。PR #53 达到合并条件，维护者已明确授权合并。仍保留键盘/视觉人工检查与真正历史浏览器草稿迁移体验的后续核验。

### 第三十一批合并与第三十二批历史数据迁移浏览器验收启动（2026-11-14）

PR #53 已 Squash Merge 到 main，合并提交 7fccc1e2285d6ebb1190120142fcf998181460e6，并核验 main 指向同一 SHA；Assignee @adui-dev 已核验。维护者 Windows 实测 React/Vue 项目 Tag 新增、编辑、已绑定删除保护、删除及 JSON 往返均通过，test:tags:browser 退出码 0；vp check 271 文件/135 受检文件零错误，docs:check 79 Markdown 通过；此前 ready、test:interop 通过。键盘/视觉人工检查及旧浏览器草稿迁移体验仍需后续核验。

第三十二批基于该 main 提交创建 feat/v0.3-browser-legacy-project-migration。新增 pnpm run test:legacy:browser，准备在 React/Vue 两个真实浏览器 Origin 中分别验证旧 localStorage 草稿、已有 IndexedDB 0.2.0 草稿的事务迁移与 revision 推进、旧 Project Snapshot 的原 SHA-256 校验和只读归一化。测试不更改迁移业务代码、Schema、Dexie 版本或快照格式。当前只完成浏览器测试实现和 ADR-0064，尚未执行 Windows 浏览器测试与完整质量链，不得报告通过。

### 第三十二批 IndexedDB 浏览器测试夹具版本冲突修复（2026-11-14）

维护者首轮 `test:legacy:browser` 已通过 React localStorage 草稿迁移，随后报 `VersionError: requested version 1 < existing version 10`。原因是 Dexie `version(1)` 对应原生 IndexedDB version 10，而测试夹具把逻辑版本 1 传给原生 `indexedDB.open`。已修复两个测试夹具：先由 Studio/Dexie 初始化数据库，检查数据库存在后不带版本参数打开并校验现有 stores；历史快照路径也先通过 Studio 版本菜单初始化数据库并关闭菜单，再注入快照以触发后续刷新。此为浏览器测试夹具修复，不更改迁移业务实现。修复尚待 Windows 重新执行，IndexedDB 草稿、快照路径及 Vue 端仍未验证通过。

### 第三十二批 Project Snapshot 浏览器测试函数作用域修复（2026-11-14）

维护者第二轮实测：React localStorage 草稿迁移、旧副本清理与恢复通过；React IndexedDB 0.2.0 草稿事务迁移、revision 推进与恢复通过；Project Snapshot 注入报 `ReferenceError: stableLegacyValue is not defined`。根因是 CDP `evaluateStudioPage` 只序列化当前函数，不带 Node 作用域闭包。已把与 Core 相同的递归稳定排序函数内聚至 `seedLegacyProjectSnapshotInPage`，不更改 SHA-256 算法或快照格式。最新修复尚未由维护者 Windows 复验；Project Snapshot 和 Vue 路径仍待执行。

已将稳定排序 helper 内聚到 CDP 页面函数，并删除不再使用的 Node 作用域 helper；最新提交为后续 Windows 复验准备，仍未报告 Project Snapshot 或 Vue 路径通过。

### 第三十二批六条历史迁移路径与跨框架互通通过（2026-11-14）

维护者最新 Windows 日志确认 `pnpm run test:legacy:browser` 退出码 0：React、Vue 两端 localStorage 0.2.0 草稿迁移、旧副本清理与 Studio 恢复，IndexedDB 0.2.0 草稿事务迁移与 revision 推进，Project Snapshot 原 SHA-256 校验、只读归一化和原记录保留共六条路径全部通过。`pnpm run test:interop` 双向及完整 React→Vue→React→Vue 往返、非法导入保护通过，退出码 0。`vp check` 272 文件格式正确、135 个受检文件零错误；`docs:check` 80 Markdown 通过。此前 `ready` 输出确认 438/438 单测、SSE 8/8、TCP 故障 4/4、NestJS E2E 17/17、React/Vue 类型检查和构建通过，但提供的日志截断在最终 NestJS build 的 Prisma Client 生成阶段，没有最终 build 结束或 `ready` 退出码，故不能据此宣称完整 ready 成功。PR #54 继续等待最后全链证据和维护者合并授权。

### 第三十二批完整 ready 质量链最终确认（2026-11-14）

维护者补充确认 `pnpm run ready` 最终退出码为 **0**。结合此前日志，第三十二批完整质量链中的 438/438 单测、SSE 客户端 8/8、TCP 故障代理 4/4、NestJS E2E 17/17、React/Vue 类型检查与构建、NestJS 最终构建全部完成。历史迁移浏览器六路径及跨框架互通此前均退出码 0；本批自动化验收条件已满足。

### 第三十三批 OIDC 与服务端工程 API 规划获维护者同意（2026-11-14）

PR #54 已合并到 main，合并提交 8a9dbf5b37a14c3f46b00e28561abcedf5e92c96。第三十二批 Windows 实测六条历史迁移浏览器路径、test:interop、vp check、docs:check 和 pnpm run ready 全部通过，ready 最终退出码 0。

维护者同意第三十三批采用厂商无关 OIDC 架构，具体 Issuer 通过服务端配置决定。当前实施分支 feat/v0.3-oidc-project-api 已创建，先固化 ADR-0065 与实施计划：openid-client 6.8.9、Authorization Code + PKCE、预绑定 (iss, sub) 身份映射、BFF HttpOnly Cookie、CSRF、统一 PrismaService、/api/v1 工程版本 API 和共享 API Client。OIDC 默认关闭，未完成身份认证和工程 ACL 不挂载工程路由。此时只完成设计文档，未增加依赖、数据库迁移或业务代码，不能声称 OIDC 或工程 API 已实现。

### 第三十三批阶段 A · OIDC 默认关闭配置与数据库模块（2026-11-14）

维护者已在 Windows 执行本分支 `vp check`（274 个文件格式正确、135 个受检文件零错误）和 `pnpm run docs:check`（82 份 Markdown 通过，退出码 0）。以上均为本次代码新增**之前**的架构文档验收，不代表本次阶段 A 代码已经通过检查。

阶段 A 提交时：共享 DatabaseModule 统一提供 PrismaService，可信身份/工程持久化模块不再各自声明 PrismaService；OIDC Zod 启动配置默认关闭，严格验证固定 HTTPS Issuer、回调 URI、浏览器 Origin、客户端凭据和 32 字节 Base64URL 加密密钥。非生产回环 HTTP 测试必须显式开启。当时 `main.ts` 对 OIDC enabled 主动拒绝启动；第五小批后，完整配置通过且显式启用时会加载仅包含身份路由的 OidcEnabledAppModule，默认 AppModule 仍不连接数据库或注册身份/工程路由。

Prisma Schema 已增加 ScadaExternalIdentity 外部身份预绑定、ScadaOidcTransaction 一次性登录事务和 ScadaAuthSession 可空 CSRF 摘要，并新增带中文表/字段/索引注释的独立增量 SQL 迁移；**尚未在任何数据库执行迁移**。新增 OIDC 配置安全单测和 Nest 模块装配测试，尚未在 Windows 执行。openid-client 仍待下一次由 pnpm 原生安装并同步锁文件，当前不能声称 OIDC 流程或工程 API 已实现。

### 第三十三批 OIDC 单测规则警告修复（2026-11-14）

维护者 `vp check --fix` 报告 0 错误、7 警告（五处空 `toThrow()`、一处条件式 `expect`、一处字符串展开遍历）。本分支已将异常断言改为具体中文消息、完整异常正则校验，并将控制字符检测改为索引式 `charCodeAt` 遍历。仅更改 OIDC 配置及其单测，尚未收到修复后 Windows `vp check`、单测或完整质量链退出码；PR #55 仍为 Draft。

### 第三十三批 Prisma 注释单测失败及最小修复（2026-11-14）

维护者 `test:unit` 实测 447/448 通过，仅 Prisma 中文数据库注释约束测试失败。根因是新增 OIDC 增量迁移文件中部分 COMMENT ON TABLE/COLUMN/INDEX 语句的 `IS` 与中文文本分行，而仓库测试按单行解析，导致 commentText 返回 null。仅将 10 处注释规范为单行，无 DDL 和 Prisma 模型语义变化。按现有逐行匹配规则静态核对 8 个模型、全部 4 份迁移、58 个表/物理字段注释，均能匹配中文内容。仍待 Windows 重跑 `test:unit`，不可据静态检查宣称单测通过。PR #55 保持 Draft。

### 第三十三批阶段 A Windows 全链实测通过（2026-11-14）

维护者最新实测：`vp check` 278 文件格式正确、139 受检文件零错误；`test:unit` 40/40 文件、448/448 测试通过（OIDC 配置 7/7、共享数据库模块 3/3、Prisma 中文注释 2/2）；`docs:check` 82 Markdown 通过；完整 `pnpm run ready` 最终退出码 **0**，其中 SSE 8/8、TCP 故障代理 4/4、NestJS E2E 17/17、React/Vue 构建及 NestJS 构建成功。此前 SQL 单行中文注释测试失败已解决。PostgreSQL 实际增量迁移、OIDC 协议、Cookie/CSRF 和工程 API 尚未执行或实现；服务默认 fail-closed。

### 第三十三批 openid-client 依赖与 AI 复盘规范落地（2026-11-14）

维护者已在 Windows 使用 pnpm 12.18.0 将 `openid-client@6.8.9` 加入根 Catalog / Server Manifest 并生成 `pnpm-lock.yaml`；`pnpm install --frozen-lockfile` 成功，`deps:check` 确认 11 清单/52 Catalog，`vp check` 278 文件格式正确、139 受检文件零错误，`pnpm run ready` 最终退出码 0，448/448 单测、SSE 8/8、故障代理 4/4、NestJS E2E 17/17 和双框架/服务端构建通过。OIDC 仍默认关闭且 enabled 时 fail-closed；真实 PostgreSQL 增量迁移、OIDC Discovery/PKCE/CSRF、工程 HTTP API 尚未完成。

按维护者新要求，新增 `docs/AI_MISTAKES.md` 记录 9 项真实编码错误及避坑/复验方法，在 `AGENTS.md` 强制每次写代码之前重新阅读全文，在 `HARNESS.md` 与 `CODEBASE_MAP.md` 加入入口，文档校验脚本要求该文件存在。新增文档和校验脚本的修改**尚未进行 Windows 复验**；先前 82 份 Markdown 检查不覆盖新增文件。

### 第三十三批错误复盘文档后的最终静态检查（2026-11-14）

维护者 Windows 最新日志确认：`pnpm run docs:check` **83 个 Markdown 通过、退出码 0**；`vp check` **279 个文件格式正确，139 个受检文件零警告、Lint 和 TypeScript 错误**。两项结果已覆盖新增 `docs/AI_MISTAKES.md`、AGENTS 必读门禁、Harness/代码地图入口和文档检查器必需文件校验。

此前 pnpm 12.18.0 依赖安装、冻结安装、52 项 Catalog 检查、448/448 单测及完整 ready（退出码 0）已由维护者确认；完整 ready 当时的文档数是 82，最新 83 份则由本次单独 docs:check 确认。隔离 PostgreSQL 实际迁移仍待执行。

### 第三十三批 OIDC 增量迁移真实数据库测试用例（2026-11-14）

新增 `apps/server/test/oidc-schema.db-spec.ts`，纳入现有 `pnpm run test:db` 隔离数据库测试入口。测试严格限制连接目标为本机 `adui_scada_test`，核验迁移登记、OIDC 表/15 个字段/外键/约束/三个索引及中文数据库注释。该测试尚未执行；等待维护者创建独立数据库、应用迁移并提供 `db:migrate:deploy`、`db:migrate:status`、`test:db` 的退出码。不会使用普通开发库或生产库。

## 2026-11-14 · V0.3 第三十三批：OIDC 隔离 PostgreSQL 增量迁移验收通过

维护者在 Windows 本机对隔离数据库 `127.0.0.1:15432/adui_scada_test` 完成真实 PostgreSQL 验收，所有命令均有实际终端输出：

- `pnpm run db:validate`：Prisma Schema 校验通过。
- `pnpm run db:migrate:deploy`：成功应用 `20261114000000_oidc_identity_transactions` 增量迁移。
- `pnpm run db:migrate:status`：4 项迁移均已登记，数据库 Schema 为最新状态。
- `pnpm run test:db`：2 个测试文件、17/17 测试通过；OIDC Schema 5/5，既有工程版本数据库回归 11/11；最终退出码 **0**。

本次真实数据库检查覆盖迁移登记、两张 OIDC 新表、15 个新增物理字段及中文注释、复合外键、检查约束、可空字段和三个新增索引及其中文注释。未执行数据库重置、删除或重建，没有覆盖既有数据库数据。

**验收边界**：这是既有隔离测试库上的增量迁移与真库集成测试通过；尚未在另一全新隔离数据库从空库完整部署全部迁移，也尚未重复执行部署命令验证幂等。OIDC 协议流程、BFF Cookie/CSRF 和工程 HTTP API 仍未实现，`SCADA_OIDC_ENABLED` 必须保持默认关闭及服务端 fail-closed。PR #55 继续 Draft，Assignee 为 `@adui-dev`，未经维护者明确授权不得合并。

## 2026-11-14 · V0.3 第三十三批阶段 B 第一小批：固定 Issuer OIDC Discovery（代码已提交，待 Windows 验证）

在 PR #55 分支新增 `OidcProviderDiscoveryService`，使用仓库已锁定的 `openid-client@6.8.9`，不增加依赖：

- 仅从服务端固定 Issuer Identifier 执行 Discovery；配置层拒绝 `/.well-known/` 路径，避免使用 Discovery 文档 URL 绕过库的 Issuer 匹配校验。
- 10 秒超时、惰性发现、并发请求共享发现任务；成功配置进程内复用，失败后清理任务以便重试。
- 严格检查授权码响应、主体标识类型、RS256、PKCE S256，以及声明的授权码许可、openid Scope 和 `client_secret_basic` 能力。
- 必须提供 Authorization Endpoint、Token Endpoint、JWKS URI；端点只允许 HTTPS，显式非生产本机测试模式仅允许回环 HTTP。自定义 Fetch 不自动跟随重定向，错误不暴露 Issuer、端点、响应体或底层异常。
- 客户端认证固定为 `client_secret_basic`，ID Token 签名算法固定为 RS256。服务注册在未挂载的 `ScadaIdentityModule`，不会改变默认 AppModule 或现有 Bearer 会话。

新增 Mock Fetch 单测覆盖正常发现、并发复用、Issuer 不匹配、元数据能力拒绝、不安全端点、本机 HTTP 边界和失败重试。**这些测试代码尚未在维护者 Windows 环境执行**；当前仍需 `vp check`、`pnpm run test:unit`、`pnpm run docs:check` 和完整 `pnpm run ready` 实测。测试不访问真实 IdP；当时未开放登录接口，`main.ts` 对 `SCADA_OIDC_ENABLED=true` 保持 fail-closed。该状态已由第五小批更新为仅在配置完整时挂载身份路由。

下一小批再实现 Authorization Code + PKCE、State/Nonce 和数据库一次性事务；不得提前启用 OIDC。

## 2026-11-14 · V0.3 第三十三批阶段 B 第二小批：OIDC 一次性登录事务（代码已提交，待 Windows 验证）

新增 `OidcLoginTransactionService`，在服务端生成授权码请求并保存短时事务：

- 使用 openid-client 生成 State、Nonce、PKCE verifier 与 S256 challenge；授权请求使用固定 Redirect URI 和 `openid` Scope。
- State 与浏览器绑定 Cookie 仅保存 SHA-256 摘要；PKCE verifier 使用 AES-256-GCM 加密，State 摘要作为 AAD。
- 事务固定有效期 5 分钟；回调按固定 Issuer、浏览器绑定、创建/过期时间及未消费状态筛选，并通过数据库条件更新原子消费。
- 同一浏览器可复用短时绑定 Cookie 支持多标签页；每次登录仍有独立 State/Nonce/Verifier。
- 严格校验站内回跳路径，拒绝外部 URL、协议相对地址、反斜杠、片段和控制字符。
- 第二小批提交时服务仅注册在尚未挂载的 `ScadaIdentityModule`，当时没有 OIDC HTTP 路由；第五小批已补充身份 Controller 和显式启用根模块。

新增 Mock Prisma 单测覆盖授权请求、加密往返、重复/并发消费、跨浏览器、过期、回跳路径和异常脱敏。**尚未在维护者 Windows 环境执行**，需完成 `vp check`、`pnpm run test:unit`、`pnpm run docs:check` 和 `pnpm run ready`。

### 第三十三批阶段 B 第二小批控制字符 Lint 警告修复（2026-11-14）

维护者 Windows `vp check --fix` 报告 OIDC 回跳路径控制字符正则触发 `eslint(no-control-regex)`（0 错误、1 警告）。已改为逐字符 `charCodeAt()` 检查，继续拒绝 ASCII 控制字符，不关闭规则；增加原始换行、NUL、DEL 测试输入。**修复后尚未收到 Windows 复验结果**，需重新执行 `vp check` 与单测，不能将格式化完成等同于零警告通过。

### 第三十三批阶段 B 第一、二小批 Windows 全链验收通过（2026-11-14）

维护者 Windows 最新日志确认：`vp check` 284 个文件格式正确、144 个受检文件零警告/Lint/TypeScript 错误；`pnpm run test:unit` 42/42 文件、465/465 测试通过（OIDC Discovery 7/7、登录事务 10/10）；`pnpm run docs:check` 83 份 Markdown 通过；完整 `pnpm run ready` 最终退出码 **0**。该次 ready 同时通过依赖 11 清单/52 Catalog、中文文案 170 个文件、SSE 8/8、故障代理 4/4、NestJS E2E 17/17、React/Vue 与 NestJS 构建。

### 第三十三批阶段 B 第三小批：OIDC 授权码回调与身份验证（代码已提交，待 Windows 验证）

新增 `OidcCallbackService` 与 Mock 单测：先消费一次性 State/浏览器绑定事务，使用 openid-client 6.8.9 `authorizationCodeGrant()` 兑换授权码并验证 State、Nonce、PKCE；按 Discovery 元数据要求校验响应 `iss`；使用固定服务端 Redirect URI 构造 Token Exchange 回调地址，不信任请求 Host。ID Token 由 openid-client 验签并检查 Issuer/Audience/有效期/Nonce，应用层补充 `azp`、Subject 和时间声明边界。

认证成功后只按 `(iss, sub)` 查询预绑定外部身份，要求本地身份 active，再复用 `AuthSessionService` 签发内部会话；不按邮箱/用户名自动创建主体，不保存或记录 IdP Token。第三小批提交时服务仅在未挂载的 `ScadaIdentityModule` 中注册，尚无 HTTP Controller；第五小批已新增 Controller，将内部 sessionToken 仅写入 HttpOnly Cookie。**本小批新增代码和 Mock 测试尚未在维护者 Windows 执行**；真实 IdP、JWKS 轮换、Cookie/CSRF 和工程 API仍未验收，OIDC 继续 fail-closed。

### 第三十三批阶段 B 第三小批：OIDC 回调测试夹具修复及完整质量链通过（2026-11-14）

维护者 Windows 实测确认：修复 `oidc-callback.service.spec.ts` 中 Mock 记录类型过窄导致的 TS2322 后，`vp check` 286 个文件格式正确、146 个受检文件零警告/Lint/TypeScript 错误；`pnpm run test:unit` 43/43 文件、477/477 测试通过（OIDC Discovery 7/7、登录事务 10/10、OIDC 回调 12/12）；`pnpm run docs:check` 83 个 Markdown 通过；完整 `pnpm run ready` 最终退出码 **0**，SSE 8/8、故障代理 4/4、NestJS E2E 17/17 及 React/Vue/NestJS 构建全部完成。

本次 TS2322 的根因、类型派生修复和复验命令已记录为 `docs/AI_MISTAKES.md` E-011。阶段 B 第三小批服务层代码及 Mock 测试通过当前 Windows 工程质量链；真实 IdP/JWKS 联调、HTTP Controller、Cookie/CSRF 和工程 API仍未完成，`SCADA_OIDC_ENABLED=true` 继续 fail-closed。

### 第三十三批阶段 B 第三小批最终 Windows 全链验收（2026-11-14）

维护者最新日志确认，修复 OIDC 回调 Mock 类型 TS2322 后：

- `vp check`：286 个文件格式正确，146 个受检文件零警告、Lint 错误和 TypeScript 错误。
- `pnpm run test:unit`：43/43 文件、477/477 测试通过；OIDC Discovery 7/7、登录事务 10/10、回调 12/12。
- `pnpm run docs:check`：83 个 Markdown 文件通过。
- 完整 `pnpm run ready`：依赖 11 清单/52 Catalog、中文文案 172 个文件、SSE 客户端 8/8、故障代理 4/4、NestJS E2E 17/17、React/Vue/NestJS 构建全部通过，最终退出码 **0**。

E-011 已在 `docs/AI_MISTAKES.md` 记录；其类型派生修复与第三小批代码现已通过 Windows 工程质量链。真实 IdP/JWKS 联调、生产 HTTPS Cookie 和工程 API仍未完成；第五小批已提交身份 HTTP Controller，启用仍需维护者质量验收。

### 第三十三批阶段 B 第四小批提交时状态记录（2026-11-14）

第四小批提交时，Cookie/CSRF 会话服务、Cookie 头构造函数和 Bearer/Cookie 双路径 `ScadaSessionGuard` 已进入 PR #55；当时尚未注册 HTTP Controller，默认 AppModule 不加载身份模块，`main.ts` 仍 fail-closed。该状态已由第五小批更新：身份 Controller 仅在 OIDC 启用根模块中注册。第四、五小批仍待维护者 Windows 质量验收；真实浏览器 Cookie/HTTPS 代理行为待联调。

### 第三十三批阶段 B 第五小批：OIDC BFF HTTP 控制器与认证路由（Windows 工程质量验收通过）

新增 `ScadaAuthController`，提供 `/api/v1/auth/oidc/start`、`/api/v1/auth/oidc/callback`、`/api/v1/auth/me` 和 `/api/v1/auth/logout`。Start/Callback 复用现有 OIDC 登录事务与回调服务；使用短时 HttpOnly 浏览器绑定 Cookie，成功回调后仅通过安全 Session/CSRF Cookie 建立浏览器会话，不在响应 JSON 暴露令牌。`/me` 只返回已验证的租户/主体上下文；`/logout` 撤销当前本地会话并清理 Cookie，Cookie 写请求继续受 CSRF Guard 保护。

新增 `OidcEnabledAppModule`，`main.ts` 仅在 OIDC 配置完整且开关启用时选择该根模块；它只加载 `AppModule + ScadaIdentityModule`，没有加载 `ProjectPersistenceModule`。默认 `AppModule` 仍不注册身份路由、不连接 PostgreSQL；OIDC 与本机模拟 API 同时启用会拒绝启动。新增认证 Controller HTTP E2E 与默认根模块 404 回归。

**验收状态**：维护者 2026-11-14 Windows 已完成第四、五小批完整质量验收：`vp check` 291 个文件格式正确、151 个受检文件零警告/Lint/TypeScript 错误；`test:unit` 45/45 文件、494/494 测试；`test:e2e:server` 4/4 文件、26/26 测试（OIDC Controller 9/9）；`docs:check` 83 Markdown；完整 `ready` 最终退出码 0，React/Vue/NestJS 构建成功。Mock E2E 不代表真实 IdP/JWKS、HTTPS 浏览器 Cookie、反向代理或企业身份映射已验收。工程 API 仍未开放，工业设备写入仍未实现。

### 第三十三批阶段 B 第五小批：Windows 首轮静态检查问题修复（已复验通过）

维护者首次 `vp check --fix` 反馈：401 E2E 缺少 Vitest 显式断言、Supertest `set-cookie` 类型为字符串却被当数组调用 `.join()`、数据库模块测试导入 Controller 后未使用。已分别补充状态断言、兼容字符串/数组且避开 Expires 逗号的 Cookie 头解析函数，以及身份模块 Controller 元数据断言。防复发记录为 `docs/AI_MISTAKES.md` E-012。

**状态**：修复已提交至 PR #55，并已由维护者 Windows 完整复验通过。`vp check` 291 文件/151 受检零警告错误；单测 494/494；NestJS E2E 26/26（OIDC Controller 9/9）；文档 83 Markdown；完整 `ready` 最终退出码 0。详细记录见 `docs/VALIDATION.md`。

### 第三十三批阶段 B 第四、五小批最终 Windows 验收（2026-11-14）

维护者提供的最新 Windows 日志确认：`vp check` 291 个文件格式正确、151 个受检文件零警告/Lint/TypeScript 错误；`pnpm run test:unit` 45/45 文件、494/494 测试通过；`pnpm run test:e2e:server` 4/4 文件、26/26 测试通过，其中 OIDC Controller E2E 9/9；`pnpm run docs:check` 83 个 Markdown 通过；SSE 客户端 8/8、故障代理 4/4；React、Vue、NestJS 构建成功；完整 `pnpm run ready` 最终退出码 **0**。

E-012 的 HTTP 测试断言、Supertest Set-Cookie 类型和 Controller 元数据导入问题已复验关闭。当前阶段 B 第四、五小批工程质量验收通过；真实 IdP/JWKS、真实浏览器 Secure Cookie、生产 HTTPS/反向代理和企业身份映射仍需专项验收。工程 HTTP API 尚未开放。

## 2026-11-14 · 第三十三批第六小批工程 API 实施草稿

本批在功能分支准备工程 API 事务仓储扩展、六条 NestJS 工程路由、明确的领域错误映射及单元/HTTP E2E/隔离 PostgreSQL 测试。工程列表只返回有权限的摘要；创建操作对工程、创建者 ACL、revision 1 快照、水位和成功审计执行原子事务。不新增数据库 Schema 与迁移、不开放删除/发布/回滚/工业写入。默认 AppModule 保持 API 404；OIDC 根模块在完整配置启用时才挂载工程接口。

**重要**：该第六小批目前只是待验证的代码实施草稿。当前执行环境没有仓库 pnpm 依赖及本机隔离 PostgreSQL，不能声称 `vp check`、`ready`、真实数据库或 HTTP E2E 已通过；第五小批此前的 Windows 验收仍独立有效，不适用于本批新增代码。

### 第三十三批第六小批候选安全复核（2026-11-15）

候选工程 API 的六条成功响应新增 `Cache-Control: no-store`，防止工程文档和版本摘要被 HTTP 缓存。创建事务增加本地受信主体 `active` 状态的 `FOR SHARE` 共享锁内复核，避免 Guard 验证后主体被停用却继续写入工程、ACL 与审计。单元和隔离 PostgreSQL 用例已补充，但尚未执行。候选提交仍未进入 PR #55 功能分支，不得沿用第五小批质量验收结果。

### 第三十三批第六小批 · 2026-11-16 启动入口语法修复

维护者在已推送至 PR #55 的第六小批候选代码上运行 `vp check --fix`，于 `apps/server/src/main.ts:73` 遇到 EOF 缺少 `)` 的格式化解析错误。已定位为启动入口 `bootstrap().catch(...)` 结尾只写了 `}`，缺失 `);`，按最小改动修复为 `});`。修正后 Git Blob 内容与容器内完整文件 SHA 一致，TypeScript 5.8.3 语法解析 0 错误。记录为 `docs/AI_MISTAKES.md` E-013；当前未执行完整 Windows 工程质量链或真实 PostgreSQL 测试，第六小批继续保持 Draft 待验收。

### 第三十三批第六小批 · 2026-11-16 Windows 工程质量验收结果

维护者最新 PowerShell 日志确认：`vp check` 297 文件/157 受检零警告错误；单元测试 46/46 文件、505/505 项通过（新增工程 API 仓储单测 10/10）；NestJS HTTP E2E 5/5 文件、40/40 项通过（工程 API E2E 13/13）；SSE 客户端 8/8 和故障代理 4/4；83 份 Markdown 检查、React/Vue/NestJS 构建成功；完整 `pnpm run ready` 最终退出码 **0**。`main.ts` EOF 的 E-013 已由 Windows Vite+ 复验关闭。功能分支最新已检索到用户格式化提交 `e15f058b`；该日志没有独立输出 Git HEAD，不能强称日志包含精确提交指纹。

第六小批**工程质量门禁通过、真实 PostgreSQL 与真实身份/代理专项仍待验收**。`project-api.db-spec.ts` 新增测试不属于通用 `ready`；未取得本批 `test:db` 结果，不标记事务竞争、租户隔离或审计失败回滚在真实数据库中通过。PR #55 保持 Draft，未经维护者明确授权不得合并。本记录同步后仍需执行最新文档提交的 `docs:check`。

### 第三十三批第六小批 · 2026-11-16 PostgreSQL 真实事务验收补录

维护者 Windows 在本机隔离库 `127.0.0.1:15432/adui_scada_test` 完成 Prisma Schema 校验、迁移状态检查及 `pnpm run test:db`。现有四项迁移均无待执行项；真实数据库测试 3/3 文件、22/22 项通过（OIDC 5/5、工程版本 11/11、工程 API 6/6）。与此前 `ready` 退出码 0、单测 505/505、E2E 40/40 的工程质量验收分别记录。首次漏配 `SCADA_TEST_DATABASE_URL` 引发的 0-test 拒绝为安全门禁生效，补充受控变量后成功完成全部测试。

下一项“全新隔离空库首次迁移及重复部署”仅准备了受控 Node 脚本和目标校验单测（6/6 静态/纯逻辑验证）；尚未在 Windows 新建空库并运行真实 Prisma 迁移。此项与真实 IdP、HTTPS Cookie/代理和 Vue/React API Client 仍待验收。PR #55 继续保持 Draft，未经明确授权不得合并。

### 2026-11-16 · 空库迁移专项测试的七条 Lint 警告修复

维护者最新 `vp check --fix` 日志显示，新增 `node:test` 文件的一处 `describe()` 和六处 `it()` 因未显式处理 `Promise<void>` 触发 `typescript(no-floating-promises)` 七条警告，虽然格式化已经完成，但不满足零警告质量门禁。按 E-014 最小修复为 `void describe(...)` 与 `void it(...)`，不调整六个数据库目标保护测试的断言和空库安全策略。修复后 `vp check`、`node --test`、`docs:check`、`ready` 以及真实空库迁移尚待实测，PR #55 继续保持 Draft。

### 2026-11-16 · E-014 与空库目标校验工具 Windows 全链验收通过

维护者 PowerShell 完整日志确认，`node --test scripts/verify-fresh-postgres-migrations.cases.mjs` 6/6 通过，`vp check` 299 个格式正确文件、159 个受检文件零警告/错误，`docs:check` 83 份 Markdown 通过。完整 `ready` 中单测 505/505、NestJS HTTP E2E 40/40、SSE 客户端 8/8、故障代理 4/4、React/Vue/NestJS 构建均通过，最终退出码 0；E-014 的 7 条 Promise Lint 警告已经复验关闭。

当前功能分支 GitHub 已有格式化提交 `7e5aac7`，该日志没有单独输出本地 Git HEAD，不强称已验证精确提交指纹。现有隔离 PostgreSQL 事务测试 22/22 已由此前维护者日志证实；**全新空库首次迁移及二次部署幂等性仍未运行**，实际数据库连接与真实 IdP、HTTPS Cookie、代理、React/Vue 互通继续待专项验收。PR #55 保持 Draft，未获合并授权。

### 2026-11-16 · 空库迁移全链实测通过，E-015 子进程警告待复验

维护者已在本机新建空库 `adui_scada_fresh_20261116` 实际完成四项 Prisma 迁移首次部署、第二次无待执行迁移以及 `migrate status`，八个预期业务表和迁移元数据均通过脚本检查，最终退出码 0；`docs:check` 同时通过 83 份 Markdown。阶段 A 的**全新空库及重复部署专项正式通过**，区别于先前 `adui_scada_test` 的 22/22 事务回归。

本次日志同时暴露 Node.js `DEP0190`：Windows `pnpm.cmd` 配合 `shell: true` 传参。已按 E-015 最小改为当前 Prisma CLI 由 `process.execPath` 无 shell 调用，保留现有隔离和失败即停止策略；协作容器只验证了语法、目标保护 6/6 与模拟进程执行，**真实 Windows Prisma 调用及最新质量链仍待复验**。现有空库不得重置或用于再次执行“全新空库”的验证；实际复验必须另建新空库。PR #55 继续 Draft，不合并。

### 2026-11-16 · E-015 Windows Prisma 无 shell 子进程专项验证通过

维护者修复后 Windows `node --test` 6/6、`vp check` 299 格式文件/159 受检零警告错误、`docs:check` 83 Markdown、`ready` 505 单测、40 HTTP E2E、SSE 8/8、故障代理 4/4、React/Vue/NestJS 构建通过，最终退出码 0。随后在另一座全新空库 `adui_scada_fresh_20261116_b` 上运行无 shell Prisma 7.10.1 子进程：四项迁移全部首次成功，二次无待执行项、`migrate status` 最新、迁移元数据一致、退出码 0，**未再出现 DEP0190**。E-015 已关闭，原有 `adui_scada_fresh_20261116` 和本轮新空库均保留；不能用已部署的库冒充空库。Prisma 8 RC 更新提示无需升级。

目前第三十三批数据库专项与工程 API 的单元/Mock E2E/隔离 PostgreSQL 事务均通过；真实 IdP/JWKS、生产 HTTPS 安全 Cookie/同源代理、React/Vue 双框架 API Client 及现场安全仍未验收。PR #55 继续保持 Draft，不合并。用户日志未单独输出本地 HEAD SHA，文档变更后的 `docs:check` 仍待复验。

### 2026-11-16 · 第三十三批第七小批：共享工程 API Client 候选

新增工作区 `@adui/scada-api-client`，将身份 `me/logout`、六条受保护工程 API 的请求/响应契约、同源 Fetch、CSRF Cookie 读取、中文错误映射与 Core SHA-256 快照验证封装为框架无关代码。React/Vue Manifest 引用同一个工作区包，但本小批不接入现有 Studio 保存按钮，不改变 IndexedDB 离线草稿或现有演示 SSE，不开启真实 OIDC，也不开放 PLC/DCS 写入。Core 和服务器业务接口保持不变。

已在协作容器 Node 22/TypeScript 5.8.3 临时 Core 声明下完成源码类型检查和模拟 Core 的 Fetch 烟测；**尚未运行仓库 TypeScript 6 / Vite+ / Vitest / pnpm 12 完整检查**。新工作区仅引用既有 `@adui/scada-core`、`@adui/tsconfig`、TypeScript 和 Vite+，锁文件仅作已知 workspace 链接增量，必须在维护者 Windows 使用真实 pnpm 生成及验证。真实 IdP、HTTPS Cookie/同源代理、Vue/React Studio 接线和浏览器互通仍待后续专项，PR #55 保持 Draft。

### 2026-11-16 · 第三十三批第七小批共享 API Client：Windows 全链通过

维护者 Windows 日志确认独立工作区 `@adui/scada-api-client` 已通过 TypeScript 6 对应的根质量门禁：`vp check` 303 格式文件/161 受检零告警错误、`typecheck:web`（含新增客户端包）、单元测试 47 文件 **520/520**（新增 Mock Fetch **15/15**）、NestJS E2E **40/40**、SSE 客户端 8/8、故障代理 4/4、文档 83 个 Markdown 与 React/Vue/NestJS 全部构建；完整 `pnpm run ready` 最终退出码 **0**。仓库当前功能分支仅额外存在一次源码/测试格式提交 `d95bf224`；用户日志未显示本地 Git SHA，不冒充精确提交指纹证据。

目前共享 API Client 的**工程质量门禁已通过**，但上传日志未证明 pnpm 12.18.0 `--lockfile-only` 和 `--frozen-lockfile` 安装专项通过；React/Vue UI 未接线，真实 OIDC/JWKS、HTTPS Cookie/同源代理及浏览器工程互通仍未验收。继续保持 PR #55 Draft，后续优先核对锁文件冻结安装，再分批接线 Vue/React，不改变 IndexedDB 草稿与设备只读安全边界。

### 2026-11-16 · 第七小批 pnpm 冻结锁文件验收完成

维护者 Windows 已实际执行 `pnpm install --frozen-lockfile`，覆盖 12 个 workspace，锁文件供应链策略通过，提示锁文件已是最新并跳过依赖解析，pnpm 版本 12.18.0；随后 `docs:check` 83 个 Markdown 通过、最终退出码 0。结合此前共享 API Client 15/15 Mock Fetch、全量 520/520 单测、40/40 E2E、`vp check` 303/161 零警告与 `ready` 退出码 0，第七小批的**工程质量及冻结锁文件安装验收完成**。

仅有 `--frozen-lockfile` 的明确执行证据，没有 `--lockfile-only` 独立执行记录；此次文档更新后需重新执行 `docs:check`。React/Vue UI 接线、同源代理、真实 IdP/JWKS、HTTPS Cookie 与双框架浏览器互通仍待下一小批，PR #55 保持 Draft，不合并。

### 2026-11-16 · 第三十三批第八小批：双框架 Studio 服务端工程操作候选代码

在已验收的共享 `@adui/scada-api-client` 上新增 `StudioServerProjectSession`：必须由当前可信服务端身份与显式载入的最新修订号建立会话内 CAS 保存基线；本地 IndexedDB 修订号与服务端版本绝不混用，首次创建与版本追加失败不清理草稿、不静默覆盖画布。React/Vue 两端各新增独立“服务端工程”菜单，支持检查登录、保存服务端工程、查询分页历史、查看差异及确认后载入；保留原有本地草稿与本地版本功能。导入 JSON、恢复草稿、载入本地历史均撤销旧服务端基线，服务端载入先停止并等待本地自动保存会话结束。

新增 9 项 Mock 测试候选；**尚未执行本批仓库真实 TS6 / Vite+ / 单测 / ready 与浏览器 E2E，不能把第七小批 520/520 验收当作本批通过**。真实 OIDC/JWKS、HTTPS Cookie/同源代理仍待联调，默认模块不暴露受保护路由，也没有工业写入或正式发布。PR #55 继续 Draft，不合并。

### 2026-11-16 · 第八小批首次 Windows 检查与 E-016 修复候选

`vp check --fix` 在新增 `studio-session.test.ts` 中发现 `typescript(unbound-method)` **19 条警告**（163 个受检文件零错误），第八小批质量门禁尚未通过。根因是 Mock 夹具被显式声明为 `ScadaApiClient` 后丢失各字段 Vitest Mock 类型。已准备最小测试夹具修复：使用 `satisfies ScadaApiClient` 保留方法 Mock 属性类型，去除 6 次冗余 `vi.mocked` 包裹，保留全部 9 项安全测试与 29 处断言。需维护者 Windows 重跑 `vp check`、单测、`ready`，成功后方可将 E-016 关闭。本次未改动 React/Vue、服务端权限或 IndexedDB 草稿逻辑，真实 OIDC/HTTPS 浏览器集成仍待验收，PR #55 保持 Draft。

### 2026-11-16 · 第八小批 E-016 关闭、第九小批本机 HTTPS 联调准备

维护者 Windows 已通过第八小批 vp check（305 格式文件、163 受检零警告）、529/529 单测（新增 CAS 9/9）、40/40 NestJS E2E、SSE 8/8、故障代理 4/4，React/Vue 双分辨率各 19/19 浏览器回归及历史安全回归；全部构建、83 Markdown、完整 ready 退出码 0。E-016 已关闭；尚未进行真正的 IdP/HTTPS 浏览器写入验收。

第九小批准备共享的本机 Vite HTTPS 代理：默认关闭，开启时要求可信 OIDC、回环 Web/Nest、精确 React/Vue HTTPS Origin 和固定回调，代理 /api/v1 到回环 NestJS。协作容器 Node 22 的配置安全测试 10/10 通过，真实 Windows 全链和实际 TLS/IdP 仍待维护者执行。默认 AppModule 不开放未认证工程 API，工业设备写入仍禁止。PR #55 保持 Draft。

### 2026-11-16 · 第九小批 Windows 验收归档与第十小批真实 HTTPS 前置检查

维护者 Windows 复验第九小批：HTTPS 本机代理配置测试 10/10、`vp check` 308 文件格式/166 受检零警告、单元测试 529/529、NestJS HTTP E2E 40/40、SSE 客户端 8/8、故障代理 4/4、83 个 Markdown 与 React/Vue/NestJS 全部构建成功，完整 `pnpm run ready` 退出码 0。日志未包含本地 Git HEAD 的独立证据。

第十小批仅新增本机 HTTPS **匿名只读** `/api/v1/auth/me` 诊断脚本和九项安全测试。离线测试属于默认 `ready`，实际 TLS 网络探针保持单独显式命令；不得将配置单测或匿名 401 响应解释为已完成 OIDC IdP、Cookie/CSRF 或服务端工程保存联调。无需改动 React/Vue Studio、NestJS Guard、Prisma、数据库迁移或共享 API Client。真实本机 TLS、IdP/JWKS、隔离测试租户与跨框架服务端往返仍待维护者单独验收。PR #55 保持 Draft，Assignee 继续指派 `@adui-dev`，未获授权不合并。

### 2026-11-16 · 第十小批 Windows 工程质量通过，真实 HTTPS 专项继续受阻

维护者上传的 Windows 日志确认：HTTPS 匿名只读离线测试 9/9、`vp check` 310 格式文件/168 受检零警告、`docs:check` 83、全量单测 529/529、OIDC 代理配置 10/10、HTTP E2E 40/40、SSE 8/8、故障代理 4/4 及 React/Vue/NestJS 构建均通过，完整 `ready` 退出码 0。随后真实 `verify:oidc:https:readonly` **退出码 1**，仅输出通用联调失败消息；不将之判定为 TLS 或 OIDC 实际通过。维护者本地 `.env`、启动服务和证书状态未随日志提供，失败根因待排查。

针对反馈，脚本已增强脱敏失败分类并增加两项安全测试；Node.js 22 候选验证 11/11，通过但需要新提交后的 Windows `vp check`、`ready` 及真实探针专项复验。保持 OIDC 和 HTTPS 开关默认关闭，不创建伪造 IdP 或匿名工程写入，不访问生产数据库，PR #55 仍 Draft。

### 2026-11-16 · OIDC Lab 一键依赖栈与复制即用的根环境模板

在 PR #55 功能分支中为本机联调新增独立 `deploy/docker/compose.oidc.lab.yaml`，以单一 Compose 项目管理本机 PostgreSQL、Redis、Keycloak；新增 `scripts/prepare-oidc-lab.mjs`，自动生成并复用不会入库的随机凭据与 mkcert 回环 HTTPS 证书，默认不改写根 `.env` 和现有数据库。根 `.env.example` 增加三个 Lab 端口并维持 OIDC/HTTPS 默认关闭，因此直接复制可用于原有普通 HTTP 开发；真实 OIDC 需要可信 Client、预绑定身份和隔离测试数据库才能另行启用。

已在隔离 Node.js 22 环境完成脚本语法、六项准备脚本离线安全测试及 Compose YAML/Realm JSON 静态解析；**Windows Docker 启动、Keycloak Discovery、PostgreSQL 实例、Redis 实例、React/Vue HTTPS/真实登录与生产单镜像交付尚未实测**。保留 PR #55 Draft，Assignee `@adui-dev`；不触及 Prisma 历史迁移或生产数据。

### 2026-11-16 · OIDC Lab 联调真实启动被 E-018 阻断

维护者 Windows 已通过 Keycloak OIDC Discovery HTTP 200、隔离 `adui_scada_oidc_lab` 四项 Prisma 迁移及 React HTTPS 15173 启动，首次真实启用 OIDC 根模块发现 `ProjectApiModule` 内 `ScadaSessionGuard` 的审计服务跨模块注入失败，NestJS 无法监听 13001，Vite 代理报 `ECONNREFUSED`，匿名 401 探针失败。修复候选仅向身份模块导出审计、OIDC 配置及共享数据库模块，增加真实根模块的 Mock 数据库 E2E，维持原 Guard、CSRF、ACL 与默认关闭策略。Windows 新提交的工程质量链和真实 NestJS 启动待验收。此前粘贴的本机秘密需受控轮换，不得写入仓库。

### 2026-11-16 · 第十二小批 E-018 真实 Windows 复验关闭

维护者 Windows 已验证：`test:e2e:server` 6 文件/42 项、`vp check` 315 格式/171 受检零告警；完整 `ready` 48 文件/530 单测、HTTP E2E 42、OIDC 代理 10、OIDC Lab 6、HTTPS 匿名离线 11、SSE 8、TCP 故障 4、83 Markdown 与双 Web/服务端构建均通过。真实 `OidcEnabledAppModule`、`ProjectApiModule`、`ScadaIdentityModule` 初始化成功，NestJS `127.0.0.1:13001` 实际监听；React/Vue 两端 HTTPS 同源 `/api/v1/auth/me` 匿名探针均为受控 401 JSON，退出码 **0**，**E-018 关闭**。原日志未独立打印本地 HEAD 和完整 `ready` 的数字退出码，依其连续执行和失败即停止分支确认本次质量链已完成。

当前已具备真实 Keycloak OIDC 登录的网络前置条件，但服务端发出的 302 不等于真实用户成功登录；身份预绑定、Secure Cookie/CSRF 及双框架服务端工程历史/CAS 往返仍未验收。此前在对话暴露的本地 Lab 随机密钥需要受控轮换并同步配置，禁止在 PR/文档/日志中出现原值。PR #55 继续 Draft，未获授权不合并。

### 2026-11-16 · 第十三小批 OIDC Lab 身份预绑定最小实现

此前 Keycloak OIDC Discovery、NestJS 根模块及双框架匿名 HTTPS 401 已由维护者 Windows 实测（E-017/E-018 已关闭）。为开启真正的普通用户登录联调，在原 PR #55 中新增本机隔离 Lab 的**显式预绑定**工具：Keycloak 用户由人工创建并核对 UUID，工具默认只读、在严格回环数据库和 Issuer 校验通过后，仅经 `--apply --confirm-lab adui_scada_oidc_lab` 才创建 active 本地主体和一条外部映射。会阻止已有权限主体被错误绑定，不自动授予工程 ACL、创建工程或开放写接口，亦不改变现有 Prisma Schema/迁移。

新增 14 项离线测试，使用隔离 V8 运行环境对原候选逻辑及 Mock PG 事务验证 **14/14**，但并非本机完整 Node/Vite+ 检查，Windows `ready`、真实隔离数据库写入、Keycloak 用户授权码回调、Secure Cookie/CSRF 与跨框架工程往返均待专门验收。此前粘贴的本机 Lab 测试密钥需后续安全轮换，不保存在仓库文档。

### 2026-11-16 · 单 Compose 本机统一栈候选

维护者 Chrome 已验证 React/Vue 共享同一 SCADA OIDC 本地身份 `lab-tenant/lab-engineer`，Docker Desktop 当前有 3 个项目组。第十三小批后续新增统一本机 `adui-scada` Compose 项目候选，包含 Demo 4 服务、OIDC Lab 3 服务及旧开发 PostgreSQL 1 服务（旧数据库单独 profile），继续绑定原 Keycloak/SCADA/Redis 三份数据卷，不自动迁移或清库、不更改原 `.env` 的数据库凭据，也不把 HTTP Demo 当成真正的 OIDC HTTPS 部署。

新增显式预检/迁移/启动/关闭命令与 13 项 Node.js Mock 回归测试。当前协作环境 Node.js 22 的候选测试 13/13 通过，Python YAML 结构和回环端口校验通过；协作容器**没有 Docker CLI**，真实 `docker compose config`、老项目切换、新容器健康、Keycloak 现有主体与双框架认证仍待 Windows 验收。正式单应用镜像打包属于后续独立工作。

### 2026-11-16 · 统一本机 Docker 最终收敛为一个 PostgreSQL

维护者明确要求删除遗留开发数据库及重复 Docker 配置，只保留项目名 `adui-scada`。因此新版本仅保留 `deploy/docker/compose.yaml`，七个容器：React/Vue/NestJS Demo/模拟服务、单 PostgreSQL、Redis、Keycloak。旧开发库 `15432` 不再启动；现有 SCADA/Keycloak 数据所在的 PostgreSQL `15433` 继续挂原持久化卷，两套逻辑数据库保留原名避免重建或丢失 OIDC 预绑定。原物理卷名称虽然带历史 OIDC Lab 前缀，但 Docker Desktop 项目名将固定为 `adui-scada`，不再运行其他 Compose 项目。

旧 `compose.demo.yaml`、`compose.postgres.dev.yaml`、`compose.oidc.lab.yaml`、`compose.all.dev.yaml` 和对应多套命令清理。新 `docker:plan` / `docker:migrate` 白名单识别历史容器，显式迁移不会删除卷；日常使用 `docker:up` 等单一入口。候选 17/17 隔离 V8 Mock 逻辑检查通过，Windows 真实 `vp check`/`ready`、Docker Compose 配置解析、备份和容器切换仍待维护者实测。

### 2026-11-16 · Docker 单 Compose Windows 首次质量验收受文档规则阻断

维护者的唯一 `adui-scada` 七服务、单 PostgreSQL 方案已完成 Windows `test:docker` 17/17、`env:check`、`vp check` 318/175 零告警、530/530 单测及 NestJS 42/42 E2E。首次 `docs:check` 在 ADR-0066 上发现状态行带额外括号说明，违反严格枚举；完整 `ready` 因此中断，不能记为通过。按 E-019 将 ADR 状态改成单独 `Proposed` 并分离验收说明；修复后 Windows `docs:check` / `ready` 和真实 Docker 迁移继续待验收，旧数据库及 Keycloak 数据卷未执行删除。

### 2026-11-16 · 维护者删除旧三个 Docker 项目及旧数据卷，改用全新安装

维护者确认旧的 Demo、旧开发 PostgreSQL、OIDC Lab 三组容器已全部删除，随后明确连其数据卷也删除且未留数据库备份。新方案因此不再保留“复用旧卷/迁移旧数据库”的假设：仅一份 `adui-scada` Compose，七服务、一个 PostgreSQL 容器；业务库与用户固定 `adui_scada`，Keycloak 逻辑库 `adui_scada_keycloak`；数据存储在新项目的两个持久化卷。根 `.env.example` 重新整理，默认不开启 OIDC，首次 `docker:up` 使用本机安全随机凭据、证书并运行 Prisma `migrate deploy`，无需旧卷。旧 Keycloak 用户、身份预绑定与项目历史**没有恢复**，后续需重新创建和验收。Windows Docker 实际执行尚待验收。

### 2026-11-16 · 单 Docker 新安装 PostgreSQL 端口收敛为 15432

维护者在已确认旧三个项目及数据卷均删除、无备份后，进一步要求 **PostgreSQL 端口统一为 15432**。最新 `adui-scada` 单 Compose 的 PostgreSQL 服务仍映射容器内 `5432`，宿主机端口改为 `127.0.0.1:15432`；根环境模板、默认检查、初始化、OIDC 身份绑定用例与端口拒绝测试按此同步。数据库名、用户 `adui_scada`，Keycloak 独立逻辑库 `adui_scada_keycloak`、数据卷及安全策略不变。此前旧 Lab `15433` 仅属于历史实施记录。Windows 实际 `ready`、新容器与 Prisma 迁移尚待验收。

### 2026-11-16 · 唯一 Docker PostgreSQL 四项迁移成功，status 需匹配随机密码

最新 `adui-scada` 单项目容器已由维护者启动。Windows 实测 `docker:db:init` 在业务库 `adui_scada`（回环 15432）成功部署 4 项 Prisma 迁移，退出码 0；容器内 PostgreSQL `pg_isready` 与 `SELECT 1` 均成功。通用 `db:migrate:status` 仍使用根目录 `.env` 里的旧固定密码，因与 `.local/docker/secrets.env` 中新 Docker 随机密码不同而报 P1000。新增 Docker 专用 `docker:db:status`，通过同一安全脚本调用只读 Prisma 状态查询，禁止回显/提交密码，不修改数据库、卷或通用命令；Windows 真实新命令与全量质量链待复验。宿主机 OIDC Client Secret、事务加密密钥和证书路径也需针对新 Keycloak 在本机安全同步并重新验收。

### 2026-11-16 · Docker 数据库状态真实验收成功、ready 在中文日志门禁被阻断（E-022）

维护者本机 `test:docker:db` 已 9/9 通过，`docker:db:status` 对 15432 端口的 `adui_scada` 业务库真实返回最新迁移状态（共 4 项），`vp check` 320/177 零警告，`docs:check` 84 个 Markdown 通过；但本轮 `ready` 在 `messages:check` 发现 `scripts/init-docker-db.mjs` 内包含英文 `"status"` 的单行 `console.log`，未进入本轮后续单元测试、E2E 或构建。E-022 最小修复只拆分分支计算与中文结果输出，复验后方可宣称完整 `ready` 通过。OIDC 全新 Keycloak 用户绑定与真正 HTTPS 认证尚未完成验收。

### 2026-11-16 · 第三十三批主业务闭环通过，继续 HTTP 安全收尾

维护者已提供 E-022 修复后完整 `ready` 退出码 0 的 Windows 日志，且实际通过新 Keycloak 用户身份绑定、React/Vue 双 HTTPS 认证、Cookie 安全属性、CSRF 拒绝和跨端注销浏览器检查；服务端工程创建/历史版本/CAS 409/IndexedDB 草稿保护六项也由维护者确认通过。详细实测与候选补测边界记录于 `docs/VALIDATION.md`。

下一小批不修改 Guard 或数据库，仅向既有 NestJS OIDC HTTP E2E 增加跨 Origin、异常 Fetch Metadata、Bearer/Cookie 混用拒绝回归。候选必须先经 Windows `test:e2e:server`、`vp check`、`docs:check` 和 `ready` 复验；真实旧 Session 凭据持久化撤销、跨租户 ACL、过期及工业生产安全另行专项验收。

### 2026-11-16 · 第三十三批 HTTP 安全回归 Windows 通过，数据库会话断言待复验

维护者原始日志确认：`test:e2e:server` 45/45、`vp check` 320/177 零警告、`docs:check` 84 Markdown、完整 `ready` 530/530 单测与 45/45 HTTP E2E，React/Vue/NestJS 构建成功，最终退出码 0。已追加 PR #55 验收记录。原有真实 PostgreSQL 测试涵盖跨租户 ACL、并发 CAS、Session 撤销和到期拒绝；本轮只增补已存在用例中的 Cookie 旧凭据重放、CSRF 摘要、撤销持久化和主体停用覆盖。**新增真实数据库断言待 Windows 在专用 `adui_scada_test` 复验，绝不运行在开发业务库或生产库。**

### 2026-11-16 · 第三十三批隔离 PostgreSQL 与全量质量链复验完成

维护者已在 Windows 上创建独立 `adui_scada_test`（回环 15432），四项 Prisma 迁移首次应用全部成功，`migrate status` 为最新；`pnpm run test:db` **3/3 文件、22/22 项通过**，包括真实 PostgreSQL 下的 Session/CSRF 摘要、撤销时间持久化、旧 Bearer/Cookie 失效、主体停用/过期拒绝、跨租户 ACL 及并发 CAS。随后单独 `vp check` 320/177 零告警、`docs:check` 84 Markdown，通过完整 `ready` 的 530/530 单测、45/45 HTTP E2E、两套 Web 与 NestJS 构建；末尾退出码检查未触发异常，未额外显示 `ready` 数字退出码。**本机 V0.3 第三十三批主闭环与受控回归完成，生产安全/密钥轮换另行验收。** PR #55 仍应保持 Draft、Assignee `@adui-dev`，未经批准不得合并。

### 2026-11-16 · 第三十三批最终 Review P1/P2 最小修复待复验

在已有主业务与安全验收后，PR #55 审查发现匿名 OIDC 登录事务会持续累积，以及有效保存请求在追加快照元数据后可能超过 2 MiB 并返回 500。已补服务进程内速率/并发兜底、每 30 秒限量回收已过期事务、最终快照明确容量错误映射 400，并追加单元和 HTTP E2E 用例；不修改已应用迁移和工业设备接口。**本批补丁尚待 Windows Vite+ / 全量质量链 / 隔离 PostgreSQL 验收；多实例统一网关限流属生产上线前置条件。**

补充真实 PostgreSQL 回收专项：在已有隔离 `adui_scada_test` 数据库测试中新增 1 项，对到期与有效 OIDC 登录事务进行真实创建、分批清理及状态核验，并在 `finally` 清理测试行；必须由维护者在 Windows 重新执行 `test:db`，且确认环境只指向隔离库。

### 2026-11-16 · 第三十三批合并完成，第三十四批工程分页候选

PR #55 已由维护者授权 Squash 合并至 `main`，合并提交 `412a5475fd206e43e1f862b3c4d5a37cdd0e9d40` 已通过 GitHub 核验。维护者此前 Windows 运行完整 `ready`：534/534 单测、47/47 HTTP E2E、退出码 0；隔离 `adui_scada_test` 真库 `test:db` 23/23、退出码 0。这些结果仅属于**第三十三批已合并代码**，不代表本批代码通过。

第三十四批第一小批新增按工程 ID 的有界列表、Core 共享查询类型、API Client 参数和响应验证，以及 Mock 单元/HTTP E2E/隔离 PostgreSQL 游标测试。原租户 ACL、OIDC 默认关闭、Vue/React 工程格式、浏览器草稿与工业只读边界保持不变。**候选尚未在 Windows 执行 Vite+、单测、真库与完整 ready**。参见 [ADR-0067](adr/0067-bounded-project-list-pagination.md)。

### 2026-11-16 · 第三十四批第一小批正式合并，第二小批 Studio 工程管理候选

PR #56 经维护者授权已 Squash 合并到 `main`，提交 `30aa9908fdd43953df6ce1306cdadc2ac4f5c073`。前一小批维护者 Windows `ready` 537/537 单测、49/49 HTTP E2E、退出码 0，受控隔离 `test:db` 23/23、退出码 0；不把这些结果当作第二小批的验收。

本小批创建新的工程浏览 UI，Vue/React 共用 `StudioProjectBrowser` 分页游标会话；用户显式选择服务端最新版本时复用现有 SHA-256、身份和 CAS 验证，暂停自动保存，保持 IndexedDB 草稿不变；服务端未启用、未登录或无权时失败关闭，绝不静默打开工程。Vue 工程切换后同步重订阅正确的草稿来源。当前只是 GitHub 功能分支**候选代码**，真实 Windows `vp check`、`ready`、双端浏览器/UI 互通还没有执行。未修改工业网关、Prisma Schema 或设备写入权限。

### 2026-11-16 · 第三十四批第二小批合并、第三小批 OIDC 浏览器专项候选

PR #57 经维护者人工验收和单独合并授权，以 Squash Commit `c426d26855d3d707a75869f8c770b65e8b55c82f` 合并 `main`。维护者上一小批 Windows 质量链 `ready` 544/544 单测、49/49 HTTP E2E、86 Markdown，双端 76/76 通用浏览器检查与草稿版本安全专项均通过；这些只是第三十四批第二小批已合并代码的证据。

第三小批候选专注新增交互式真实 OIDC 工程浏览器验收工具和离线环境白名单测试，不改变 Vue/React 业务组件、Core Schema、NestJS、Prisma 或工业接口。维护者必须先准备隔离 Lab 的普通预绑定测试身份、已有获授权工程和可信 HTTPS，再运行真实浏览器。脚本不发服务端工程写请求，取消/模拟冲突路径比较临时浏览器画布与草稿摘要，确认打开则检查可见 CAS 基线与停写保护；不把模拟冲突描述为实数据库并发验收。**所有新脚本及当前 HEAD 质量验证待维护者 Windows 实测，不得宣称通过**。

### 2026-11-16 · 第三十四批第三小批真实 OIDC 登录后脚本失败、E-024 候选修复

维护者已通过 Windows 全量 `ready`：544/544 单元测试、49/49 HTTP E2E、7/7 新 OIDC 离线配置用例及 React/Vue/NestJS 构建，退出码 0。但首次 `test:projects:oidc:browser` 实测仅证明 React Origin 的真实 Keycloak / BFF 登录成功，随后被不透明的 CDP 页面异常阻断，退出码 1；浏览器按安全清理流程关闭，不代表 Vue 或工程 CAS 实际完成。新补丁只改测试脚本的分阶段脱敏诊断、受控 HTTP 状态和离线回归测试，明确 `project:read` / `version:read` 验收前提；尚未执行最新 HEAD 质量链或真实双端 OIDC 浏览器复验。PR #58 继续保持 Draft，不能因登录成功而合并。

### 2026-11-16 · 第三十四批第三小批 E-025：真实 OIDC 浏览器草稿快照跨上下文异常

维护者已实测新诊断版本：`test:projects:oidc:config` 10/10、Windows `vp check` 328/183 零告警、完整 `ready` 544/544 单测、49/49 HTTP E2E 和两 Web/NestJS 构建退出码 0。Keycloak / React BFF 会话和工程管理授权摘要与分页已运行到草稿阶段，随后 CDP 页面脚本出现 `ReferenceError`，浏览器专项退出码 1、Vue 尚未测试。确认是 `stateInPage` 序列化后引用 Node 模块的 `readBrowserDraftsInPage`，重现旧 E-002 错误；已按 E-025 拆分独立页面调用并补离线回归，**新分支 HEAD 的完整质量链与真实浏览器验收仍待维护者 Windows 复验**。PR #58 保持 Draft，未获合并授权。

### 2026-11-16 · 第三十四批第三小批 E-026：冲突后的真实确认载入测试时序候选修复

维护者已再次通过 Windows 完整质量链（544 单测、49 HTTP E2E、11 项浏览器离线检查，`ready` 退出码 0）。真实 Keycloak、React 工程列表、分页、草稿保存、取消与模拟冲突均执行至确认载入阶段，但旧冲突提示可能被原浏览器脚本立即当作新请求失败，专项退出码 1，Vue 仍未验证。最小补丁仅为浏览器测试增加新操作开始的可观察条件，并补“旧错误残留后成功 / 真正新错误仍失败”两项正反用例（预计离线 13 项）。不修改生产业务代码和隔离 Lab 数据。**新的 Windows 质量链与真实双端浏览器成功证据仍待验收**，PR #58 继续 Draft / 未合并。

### 2026-11-17 · 第三十四批第四小批：真实多页与独立 Prisma 连接 CAS

第三十四批第三小批 PR #58 已经维护者授权 Squash 合并至 `main@d95ee4d1`。完整 Windows `ready` 已通过（544/544 单测、49/49 HTTP E2E、13/13 专项离线、退出码 0）；真实 OIDC 浏览器 React/Vue 双端确认打开与模拟水位冲突专项也已通过，但实际授权工程少于 11 项，没有覆盖有数据的第二页与真实 PostgreSQL 双主体竞争。

第四小批在现有独立 `test:db` 里补真实 PostgreSQL 的 12 项工程分页/ACL 与两套 Prisma 连接双主体同水位 CAS 冲突测试；另给真实 OIDC 浏览器增加显式 `--require-multipage` 严格验收入口，不自动创建、授权或覆盖运行中 Lab 的任何工程。**本批没有修改 SCADA 业务接口、前端组件、Schema、迁移、工业设备协议或设备写入权限**。新测试均未在 Windows 实际运行；PR 应保持 Draft，独立真库写测试只允许显式指定的本机 `adui_scada_test`，严格浏览器模式需受控准备至少 11 项现有授权工程，否则必须报告未通过。

## 2026-11-17 · 第三十四批第四小批：严格多页 Lab 数据准备候选

维护者 Windows 真实 PostgreSQL `adui_scada_test` 迁移状态最新，`test:db` **25/25 通过**、退出码 0。严格 OIDC 浏览器多页专项已触发真实 React 登录/工程列表，但第二页数据条件尚未覆盖，退出码 1，未进入 Vue；不把它冒充两端多页通过。

维护者现已明确授权为本机可信 OIDC Lab 准备严格多页所需的测试工程。PR #59 原有隔离浏览器工具增加**单独显式命令** `oidc:lab:projects:pages`，要求确认 `adui_scada` 本机 Lab、真实 Keycloak 普通测试账号登录与合法 CSRF，通过正式工程 API 只补齐当前账号的可读工程至 11 项，后端事务自动创建首版、三项权限和审计。使用无 Tag/图元的空白组态，不复制现有内容、不直接写数据库表、不中断服务、不清理卷。正常浏览器验收仍保持只读，准备命令不会纳入 `ready`。**代码候选已更新，尚未在维护者本机执行数据准备、完整 Windows 检查或再次运行严格双端浏览器专项**；PR 继续 Draft，合并仍须明确授权。

## 2026-11-17 · 第三十四批第五小批：真实 HTTP 双 BFF Cookie 会话 CAS 专项（待验收）

第四小批 PR #59 已合并至 `main@4c3cb0d7`，真实 PostgreSQL 25/25 与 React/Vue 严格多页（本机预绑定普通 Keycloak 用户、11 项授权工程）均由维护者 Windows 退出码 0 验证。为关闭仓储层竞争与 HTTP 409 映射之间的缺口，新分支只增加真实数据库 HTTP 集成测试，使用两个不同可信主体和独立 BFF Cookie/CSRF，会话持久化、Guard、ACL、控制器、Prisma 事务、审计全走真实业务实现。四项新用例预计将独立数据库测试总数提升到 29；只触碰本机显式隔离测试库内随机租户并定向清理，不变更业务代码、前端工程、数据库迁移或生产控制权限。

**测试本身不包含双 Keycloak 授权码登录**，也不验证企业 IdP、生产 TLS 或多进程部署。最新本地 `ready`、新增 HTTP CAS 的真实 PostgreSQL 结果与原第 34 批四小批准备工具的 18/18 离线回归仍待 Windows 证据，PR 将保持 Draft 直至人工验收及明确合并授权。

## 2026-11-17 · 第三十四批第五小批：Windows 双 BFF Cookie HTTP CAS 验收完成

维护者 Windows 实测候选：新增真实双 Cookie HTTP CAS 专项 **4/4**，全部隔离 PostgreSQL 回归 **29/29**、退出码 0；离线 OIDC 浏览器保护 **18/18**、`vp check` **329 个格式文件 / 184 个受检文件零告警**、完整 `pnpm run ready` **544/544 单元测试、49/49 服务端 E2E**、React/Vue/NestJS 构建成功、退出码 0。HTTP 竞争场景验证两份真实服务端签发并存储的 Cookie/CSRF 会话只产生一个 HTTP 201 与一个 HTTP 409，数据库修订号、历史与审计一致；并非两次真实 Keycloak 授权码登录。

此前数值数组未带比较器导致的 Vite+ 1 条 Lint 警告，已最小修复并在复验日志中关闭，记录 E-027。PR #60 仍保持 Draft、Assignee `@adui-dev`，未获本次合并授权。Windows 日志未附 `git rev-parse HEAD`，新补的文档提交须再跑 `docs:check`；不需要再次运行会写入随机测试租户的数据库专项来验证纯文档变化，除非代码 HEAD 又发生改变。

## 2026-11-17 · 第三十四批第六小批：真实双 Keycloak 主体 HTTP CAS 候选（待验收）

以已合并 PR #60 的 `main@e7c345b8` 为基线，新增两个独立浏览器 Profile 的真实 Keycloak 双主体登录与受控 HTTP CAS 专项。已有第一位普通预绑定用户，**第二位同租户不同本地主体是否已在 Lab 中预绑定尚未确认**；工具不能创建 Keycloak 身份，不模拟第二用户。默认预检只核对两次真实 BFF 会话；需维护者显式执行 `test:oidc:dual:cas` 才通过正式 API 创建新专用空白工程，并仅给第二主体授予这一新工程的三项 ACL；两个浏览器从 React/Vue Origin 同时提交相同修订号，核对 201/409、最终快照、PostgreSQL 水位/审计。新工程保留、不删除、不触碰现有 11 项分页测试工程。

本批暂只有候选 GitHub 代码及有限语法/Mock 静态核对，真实两个 Keycloak 用户登录、Windows 质量链、隔离 Lab 写入验证均待维护者执行；不修改生产业务、工程 Schema、Prisma 迁移、工业协议或设备写入权限。PR 必须保持 Draft 并指派 `@adui-dev`，未获明确授权不得合并。

## 2026-11-17 · 第三十四批第六小批：Windows 全量质量链已过，真实双主体身份待核对

维护者 Windows 日志确认候选：`test:oidc:dual:config` 11/11、`vp check` 331 个格式文件 / 186 个受检文件零警告、`docs:check` 86 份、完整 `ready` 单测 544/544、NestJS HTTP E2E 49/49、React/Vue/Server 构建成功及退出码 0。E-028 三个模块级未使用变量已经移除且该代码候选获得零告警复验。

真实 OIDC 双人预检与显式 CAS 测试在两个浏览器登录后均因本机可信身份不满足“同租户、不同主体”而**退出码 1**。原有断言把“重复本地主体”和“跨租户”混合为一条错误，因此尚不清楚真实 Lab 的具体冲突原因。失败发生在工程创建及第二主体 ACL 授权前，不能将本轮记为 CAS 201/409 通过。为改进真实诊断，PR #61 在不改身份逻辑前提下细分两种中文脱敏失败信息和离线断言，记录为 E-029；**最新诊断与文档提交仍待 Windows `vp check` / `ready` / 真实双人预检复验**。PR 保持 Draft 并指派 `@adui-dev`，不在身份未核实时写业务工程或扩大权限。

## 2026-11-17 · 第三十四批第六小批真实双 Keycloak 主体 CAS 已完成本机验收

维护者先用 Keycloak `adui`、`test` 两个不同普通账号分别在独立隔离浏览器登录，本机 OIDC Lab 的 `test:oidc:dual:preflight` 证明**同租户不同主体、退出码 0**；预检未创建工程或修改 ACL。随后执行 `test:oidc:dual:cas` **退出码 0**：新建一份 `b34-oidc-cas-<UUID>` 专用空白工程，仅将该工程的三项固定 ACL 授予第二主体，双方真实 BFF HTTP 并发提交同一修订号得到**201＋409**，最终修订号 2，版本、内容摘要及审计主体核对通过；测试工程与审计按设计保留。至此，第五小批的内部签发双 Cookie HTTP 真库 CAS 与第六小批的**真实双 Keycloak 用户授权码登录 CAS**都有独立成功证据。

**尚待结束项**：用户这次的日志没有本地 HEAD SHA，也没有包含 E-029 诊断与本文档新提交之后的完整 `ready`、`vp check`、`docs:check` 结果。PR #61 仍为 Draft / 未合并，且需维护者明确合并授权；不应将该专项扩大解释为多实例或生产现场验收。

## 2026-11-17 · 第三十四批第七小批：会话注销与工程 ACL 即时撤销候选

第六小批 PR #61 已由维护者明确授权 Squash 合并至 `main@669c9ff3bb2d6194890cbc5049b58803ca775c5e`。维护者 Windows 已实测第六小批完整 `ready` **544/544 单测、49/49 服务端 E2E、退出码 0**，真实不同 Keycloak 用户在两个独立浏览器通过 HTTP CAS **201 + 409**，修订号 2 与审计一致；原始日志未附本地 SHA 对照，这一限制已在合并提交保留。

第七小批只补两项**独立真实 PostgreSQL HTTP** 回归：注销主体 A 的当前 BFF Cookie 会话后旧凭据立即拒绝但主体 B 仍能成功保存；撤销主体 B 在唯一测试工程上的全部 ACL 后原身份仍有效但不可发现、查看历史或追加该工程，主体 A 不受影响。复用现有随机租户夹具及定向清理，不实现对外用户/ACL 管理接口，不对真实 Lab 两位用户及历史工程做任何写入，不修改前端、Core、Prisma Schema、迁移或工业控制权限。本批预期独立 `test:db` **31/31**，**尚未执行 Windows 实测**，完整质量链和真实数据库专项必须经维护者验证后才能申请合并。新 PR 保持 Draft 并立即指派 `@adui-dev`。

## 2026-11-17 · 第三十四批第八小批：React/Vue 共享服务端授权失效状态（候选）

PR #62 经维护者授权已 Squash 合并至 `main@d743e17df42fda97a1cd9bce8676ad75b5ed37c9`；第七小批的独立本机 PostgreSQL 真库已实际通过 **31/31**，以及 Windows `vp check`、`docs:check`、完整 `ready` 的 544/544 单测和 49/49 HTTP E2E。第八小批聚焦下一次真实服务端请求收到 401/403/404 时对过时授权信息的前端保护：共享 API Client 失效 CAS 基线并阻断被撤权工程自动创建、重复保存；React/Vue 同构清空服务端历史摘要和授权工程分页缓存、保留 IndexedDB 草稿及当前画布。只有显式重新确认合法服务端版本载入才恢复 CAS；网络中断不误判权限撤销。

本批无 Prisma 迁移、OIDC 后端或工业控制写入变更；新增 6 项共享单测，预计普通单测 **550 项**，**尚未在维护者 Windows 运行 `vp check`、`ready` 或真实浏览器回归**。因没有在 OIDC Lab 做破坏性 ACL 变更，不能把前端“撤权 UI”称作真实多用户 E2E 已验收。新分支提交 Draft PR、必须指派 `@adui-dev`，未经单独授权不得合并。

## 2026-11-17 · 第三十四批第九小批：浏览器模拟访问拒绝候选

PR #63 已由维护者授权 Squash 合并为 `main@6f09e1930fe55f567245708bf5eb80edacd7b42a`。此前双端已通过真实 Keycloak 正常授权 OIDC 浏览器专项，完整 `ready` 550/550 单测、49/49 服务端 E2E、退出码 0。第九小批复用同一浏览器/CDP 测试框架新增独立 `test:projects:oidc:denial`：在临时 Profile 安装对工程写请求的永久拒绝，并对三个固定只读 API 路径模拟 401/403/404，分别验证 React/Vue 的旧 CAS/工程摘要清理、本地 SVG 与 IndexedDB 草稿保护及 404 后重复保存无误创建。普通 OIDC 浏览器命令和真实用户/ACL/数据库保持不变。

新增 3 项离线安全测试，预期相关 Node 专项 21 项；**尚未在维护者 Windows 执行真实浏览器、完整 ready 或 vp check**，不能提前标记通过。本批是对客户端拒绝处理的真实 UI + 模拟 HTTP 测试，不是从 Keycloak 撤销实际权限的完整 E2E。后续需在独立临时权限夹具和受控事务下补全真实 ACL revoke 浏览器专项，不能直接删改 Lab 用户的历史工程权限。

## 2026-11-17 · 第三十四批第十小批：真实双 Keycloak ACL 撤销浏览器候选

第三十四批第九小批 PR #64 已按维护者明确授权 Squash 合并到 `main@d59df5e9ef2d702954f6b20173990abe53dffc3a`，维护者 Windows 实际通过离线 21/21、550/550 单测、49/49 E2E，以及真实 Keycloak 登录＋React/Vue 浏览器模拟 401/403/404、CAS/草稿保护（专项退出码 0）。第十小批为该模拟验证补充**真正的本机 PostgreSQL ACL 撤销及 React/Vue UI 端到端证据**。

候选分支只新增独立双主体登录与专用工程撤权脚本、8 项 Node 离线安全测试和根脚本，并复用暴露原有浏览器 CDP/Studio 辅助函数，无产品前端或 NestJS/Prisma 变更。写入模式必须显式确认本机 `adui_scada` Lab，每框架新建一份 UUID 空白工程；严格串行化事务核对首版、创建者和 ACL 后定向撤销第二主体三项授权，UI 及 API 检查真实 404、CAS 状态和草稿保护，异常清理只针对新项目。旧用户/工程/ACL 和生产工业设备数据保持不变；不自动清除新测试工程审计。

候选**尚无 Windows `vp check`、完整 `ready` 或真实权限撤销浏览器输出**。协作端有限 V8 模拟复核修正新测试 Mock 的 SQL 分支顺序后 8/8 通过，不能当成真实 Node/PG/Chrome 成功。下一步维护者需先运行只读预检并核对实际数据库连接，再单独执行显式写入浏览器专项；PR 仅 Draft，立即指派实际 GitHub 账户 `@adui-dev`，未经明确授权不得合并。

## 2026-11-17 · 第三十四批第十一小批：切回标签页时复核已确认 CAS 基线（候选）

第十小批 PR #65 已按维护者授权 Squash 合并到 `main@e809d306743bd20508630c1809d6993b755f1874`。维护者 Windows 已真实完成 React/Vue 两份新专用空白工程的 PostgreSQL ACL 撤销、HTTP 404、CAS 状态/草稿保护及首版审计（浏览器专项退出码 0），质量链单测 550/550、服务端 HTTP E2E 49/49。该实测不能替代本小批的重新可见事件验收。

本批只扩展共享 `StudioServerProjectSession.revalidateBaseline`、React/Vue Studio 的 `visibilitychange` 可见事件监听、原有单元测试及只读 OIDC 浏览器模拟专项。已建立 CAS 基线的后台标签恢复时，按原始已加载的可信租户/主体与 revision 重新读取真实 BFF 身份与工程摘要：401/403/404、主体换号会失效旧基线并保留误创建阻断，远端水位变化清空旧 CAS、普通网络失败保留原基线，不覆盖 SVG 或 IndexedDB 草稿，旧请求异步返回不能清空新加载基线。未建立基线、正在保存或卸载的组件不强制发起请求。

新增 8 项共享单测和 3 项 OIDC 浏览器离线安全测试，预计常规单测 **558 项**、浏览器离线 **24 项**，真实交互专项 `test:projects:oidc:resume` 尚待维护者 Windows 验证。此模式是**真实 BFF 登录＋模拟可见事件与 HTTP 拒绝**，不是后台推送或真正的其他标签注销 E2E；不动 Keycloak 用户、Lab ACL 和现有工程，不发送工业设备写入请求。新分支 PR 默认 Draft、立即指派实际 GitHub 账号 `@adui-dev`，未经维护者再授权不得合并。

## 2026-11-17 · 第三十四批第十一小批 React 检查修复与待复验

PR #66 仍为 Draft，维护者在 Windows `vp check --fix` 实测发现 React Studio 恢复监听中的 `react(immutability)` **1 条警告**与 TypeScript **TS2339 1 个错误**，188 个受检文件的格式化完成但完整检查失败。修复已提交至同一 PR 分支：`e5bddb6c98682130fc80841368466fa1aacccb51`，以 `AbortController` 替代 Effect cleanup 可变闭包标记，并提前缓存访问拒绝/CAS 冲突两种条件，保留 Vue/React 功能与共享状态机。已在协作容器 TypeScript 5.8.3 对等价收窄片段进行严格静态编译，未运行项目 TS6/Vite+。本批仍须 Windows 重新执行 `vp check`、完整质量链及双框架只读浏览器专项；**不应将格式化成功写成 Lint 或构建通过**，不得提前合并。错误复盘见 E-031。

## 2026-11-17 · 第三十四批第十一小批 Windows 验收结果

PR #66 的 React / Vue 标签页恢复只读复核已由维护者在 Windows 完成复验：`vp check` **333/188 零警告错误**；OIDC 浏览器离线 **24/24**；完整 `pnpm run ready` 中 Vue `vue-tsc --build`、React 类型检查、Vitest **558/558**、NestJS HTTP E2E **49/49**、React/Vue/Server 构建及文档检查 **86 个 Markdown** 均完成，质量链结束后未触发退出码断言。独立的 `test:projects:oidc:resume` 中 React/Vue 均通过模拟 401、404、修订水位变化三组页面重新可见场景，退出码 **0**；本地画布、IndexedDB 草稿和自动保存不变，浏览器内阻断真实工程写入，未修改 Lab ACL。

此前 React Compiler/TS2339、Vue TS2339 及浏览器准备阶段失败保留为历史错误记录，目前 Windows 已复验通过。**仍需确认本机 `git rev-parse HEAD` 与 PR 最新 HEAD 一致**；此次文档更新提交后需要按需重跑检查。该专项使用真实 Keycloak/BFF 登录但模拟标签页可见事件及受控 GET 失败，不能等同多物理标签真实注销或生产工业安全验证。PR #66 保持 Open/Draft、指派 `@adui-dev`，未经当前批次明确合并授权不合并。

## 2026-11-17 · 第三十四批第十二小批：迟到版本读取与新工程上下文隔离（候选）

前置 PR #66 已获维护者单独授权并 Squash 合并到 `main@19752e6219bffd3de9b672e89e95e6dabfb14535`；第十一小批 Windows `ready`、React/Vue 标签页恢复浏览器模拟专项已通过（真实测试退出码 0，详见 VALIDATION）。本小批进一步补齐共享 `readVersion` 的异步上下文边界：旧读请求在 `reset`、新的服务端确认载入或 CAS 推进后才结束时，原先旧 401/404 的统一拒绝处理可能污染新基线，旧正常响应也可能在新上下文被确认载入。

候选最小修改只涉及共享 `packages/api-client/src/studio-session.ts` 和 3 项单测，使用内存代次保护迟到只读结果；生产代码不依赖 React/Vue、未新增依赖、数据库、服务端写入或工业设备权限。初版预期 `test:unit` **561/561**（旧 558 + 新 3），实际结果须以 Windows TypeScript 6、Vite+、Vitest 与完整 `ready` 输出为准。浏览器真实旧请求竞态尚无专项 E2E；本次既不模拟真实撤权也不触碰 Lab ACL。Draft PR 默认指派 `@adui-dev`，未经单独授权不得合并。

## 2026-11-17 · 第三十四批第十二小批：Windows 全链验收通过，PR #67 待审查

维护者 Windows 已真实执行本批 `pnpm run test:unit`：**561/561** 通过，新增共享会话迟到 401/404/正常快照回归包含在 **25/25** 项内；独立 `vp check`：333 个文件格式正确、188 个受检文件零警告或错误；完整 `pnpm run ready`：React/Vue/共享包/NestJS TypeScript 检查、561/561 单测、SSE 8/8、故障代理 4/4、OIDC 浏览器安全规则 24/24、NestJS HTTP E2E 49/49、86 个 Markdown 检查和 React/Vue/NestJS 构建均成功，PowerShell **退出码 0**。

本批仅涉及共享 API Client 的 `readVersion` 内存代次保护和 3 项单元测试，未修改 React/Vue UI、数据库、服务端授权、OIDC Lab、工业控制设备写入。日志未提供 `git rev-parse HEAD`，新文档提交后的完整质量链也尚未复验；新增竞态真实浏览器专项仍未执行。PR #67 仍为 Draft，指派 `@adui-dev`，未经维护者明确授权不得合并。

## 2026-11-17 · 第三十四批第十三小批：保存过程中切换工程上下文（候选）

前置 PR #67 已按维护者明确授权 Squash 合并为 `main@0d5962b5b7d5b208a550d8cd3ba9a4b72b508c6d`，维护者 Windows 已在上一批通过 561/561 单测、49/49 服务端 E2E、`vp check`、React/Vue/NestJS 构建与 `ready` 退出码 0。本批复核了共享 `saveDocument` 的网络等待边界：若本地会话中途 `reset`、重新确认载入或访问失效，迟到的旧 401/404/409、创建或追加成功回包不能覆盖/清空新 CAS 基线；服务端 POST 已发出时仍可能成功，所以必须提示人工重新读取最新版本，不可自动重试或冒称远端已回滚。

候选仅更改 `packages/api-client/src/studio-session.ts`、新增五项 `studio-session.test.ts` 单测并同步需求/设计/验收等文档。Vue/React 仍共用现有服务端会话；未修改编辑器、IndexedDB、API、Prisma、OIDC Lab、工业设备。目标单测共享 **30/30**、全量 **566/566**，**本批 Windows `vp check`、`test:unit`、`docs:check`、`ready` 均待实测**；现有浏览器专项不能替代此批异步写入竞态回归。Draft PR 指派 `@adui-dev`，未经单独明确授权不得合并。

## 2026-11-17 · 第三十四批第十三小批：Windows 全链验收通过，PR #68 待审查

维护者 Windows 实测确认共享 Studio 服务端会话 **30/30**、整仓 Vitest **566/566**（49 文件），新增的五项“保存请求中切换上下文”的迟到 401/404/创建或追加回包回归均包含其中。独立 `vp check` **333 个格式文件 / 188 个受检文件零警告错误**；`docs:check` 86 份 Markdown 通过；完整 `pnpm run ready` 完成 React/Vue/共享包/NestJS 类型检查、OIDC 工程浏览器离线 24/24、SSE 8/8、故障代理 4/4、服务端 HTTP E2E 49/49 以及 React/Vue/Server 构建，PowerShell **退出码 0**。此前文档中的“候选、待复验”属于开发当时的历史状态，不代表当前仍未通过。

本批仍限定共享 API Client 的保存会话状态保护、五项 Promise 单测及相关文档，不执行真实 Lab 工程写入、ACL 修改、数据库迁移或工业设备控制。验收日志未显示本机 Git HEAD；新增竞态尚无真实浏览器/真实 PostgreSQL 延迟写入验证；本段文档提交后的质量链没有重新运行。PR #68 保持 Open / Draft，Assignee 为 `@adui-dev`，必须单独获得维护者明确合并授权。

## 2026-11-17 · 第三十四批第十四小批：浏览器延迟保存与重复提交回归（候选）

PR #68 已获维护者明确授权并 Squash 合并为 `main@a1e710d2be86675f156fe0c36534e528b2203cae`。上批 Windows `ready` 566/566 单测及 49/49 HTTP E2E 通过；第十三小批的 POST 迟到成功/拒绝仍仅有共享 Promise 单测。本小批按原有 Lab 边界增加 React/Vue 实际浏览器按钮行为验收：真实 Keycloak 登录、同源工程只读 GET 建立 CAS；模拟延迟 POST 409、401、503 在浏览器端返回，不会写真实工程、版本或 ACL。断言重复点击只尝试一次、等待时按钮禁用、CAS 状态正确，以及 SVG/IndexedDB/自动保存状态不变。

候选仅涉及现有 `scripts/test-project-browser-oidc.mjs`、`scripts/test-project-browser-oidc.cases.mjs`、根 `package.json` 和相关文档，不改变 React/Vue 业务代码、共享 Core/客户端、NestJS、Prisma、OIDC 用户或工业网关。预计 Node 离线浏览器安全用例 28/28（原 24 + 新 4），所有实际 `vp check`、`ready` 与双框架交互式专项均待维护者 Windows 复验。PR 仍保持 Draft，必须指派 `@adui-dev`，未获单独授权不得合并。

## 2026-11-17 · 第三十四批第十四小批：Windows 全链通过，Vue 交互式回归仍待修复后复验

维护者 Windows 已实际通过 OIDC 浏览器离线 **28/28**、`vp check` **333/188 零警告错误**、完整 `ready`（Vitest **566/566**、HTTP E2E **49/49**、React/Vue/NestJS 构建及 86 份 Markdown），但独立 `test:projects:oidc:save:browser` **退出码 1**。React 完整保存时序 409、401、503 通过；Vue 完成真实登录、分页及 IndexedDB 草稿，在“取消载入与画布保护”的载入确认之前失败，未进入 Vue 三种保存拒绝场景。

PR #69 已针对浏览器脚本确认存在的旧错误残留判定风险最小修正，并新增脱敏的受控错误类别及三项离线回归（预期 **31/31**），未修改 React/Vue 组件、共享 API Client、NestJS、PostgreSQL、OIDC ACL 或工业设备。原始失败的具体 HTTP/页面根因尚无证据定论；修复提交后的 Windows 全链和实际 Vue 交互式浏览器结果**仍待复验**。PR 继续保持 Open/Draft，Assignee `@adui-dev`，未经明确授权不得合并。

## 2026-11-17 · 第三十四批第十四小批：第二轮 Windows 失败与测试诊断契约修复

第二轮真实 Windows `test:projects:oidc:config` **30/31**：新增诊断用例把既有安全脱敏回退文案误认成另一句通用提示；`vp check` **333/188** 零警告，`ready` 中共享 Vitest **566/566** 通过，但在相同 30/31 离线测试处终止，完整质量链**退出码 1**。交互式浏览器专项 React 的 409/401/503 延迟保存均通过，Vue 在“真实 BFF 会话与授权工程列表”阶段失败，退出码 **1**；该阶段的原有布尔断言导致具体失败类别被通用错误信息覆盖，身份/网络原因尚未判定。

候选已对齐原有脱敏契约测试，追加 React/Vue BFF 会话固定中文拒绝诊断并保留必须身份有效的验证。预计离线测试 **31/31**，但该候选及新 HEAD 的 `ready`、真实 Vue BFF/浏览器保存专项均**未在 Windows 复验**。不修改前端业务组件、生产 API、Cookie、Lab ACL、数据库或工业设备接口。PR #69 保持 Draft，等待后续实际验收和单独合并授权。

## 2026-11-17 · 第三十四批第十四小批：第三次浏览器专项停在 React 503 场景

第三次 Windows 真实 `test:projects:oidc:save:browser` 退出码 **1**：React 完成正式登录、授权工程列表/分页、草稿、取消与模拟冲突、确认载入；随后依次进入 409、401、503 延迟保存，**在打印 503 开始消息后、尚未进入 Vue 前**抛出被统一脱敏的页面未达到预期状态。场景标题不是通过证据，503 内具体超时阶段未知。上一轮 `test:projects:oidc:config` 30/31、`ready` 失败属于历史日志，本轮没有新的质量链成功记录。

PR #69 继续只修改浏览器测试脚本和离线保护测试，用严格固定分类保留等待阶段超时及保存等待的布尔状态，新增两项用例（目标离线 **33 项**），不改变测试的真实登录、工程 API 写入阻断、CAS、SVG/IndexedDB/自动保存断言，不触碰 NestJS/Prisma/工业接口。协作端的 V8 静态解析与分类函数模拟不代表 Windows 验收；当前真实 503/双框架专项仍未通过，PR Draft、Assignee `@adui-dev`，未经授权不合并。

## 2026-11-17 · 第三十四批第十四小批：第四次 Windows 失败后的双框架 CAS 显示修复候选

维护者新日志明确 `test:projects:oidc:config` **32/33**、退出码 1：仅新加的未知超时诊断断言与仓库已有固定安全回退消息不一致；已最小修正预期，未放宽脱敏。真实 `test:projects:oidc:save:browser` **退出码 1**：React 409/401/503 全部完成请求挂起与合成响应释放；Vue 已通过真实 BFF、授权分页、草稿、取消、冲突和确认载入，并在 409 POST 合成回包释放后报告通用安全断言失败。

静态检查发现 Vue Studio 的 `serverBaselineRevision` 独立响应式缓存未在 409 保存失败后跟随共享会话清空，而 React 直接读取共享 CAS。候选补丁仅同步 Vue 保存异常后的当前共享 CAS 基线（503 保留、409 清除、401 继续失效）；新增固定安全诊断，保留已有真实 UI、唯一 POST、无真实写入、草稿保护断言。离线测试仍 33 项，尚未经过本机修复后完整验收。PR #69 继续保持 Open / Draft，未合并，Assignee `@adui-dev`，未经授权不得合并。

## 2026-11-17 · 第三十四批第十四小批：Windows 全链及双框架延迟保存专项验收通过

维护者最新 Windows 真实执行确认 `test:projects:oidc:config` **33/33**、`vp check` **333 个格式文件 / 188 个受检文件零错误警告**、`docs:check` **86 份 Markdown**；完整 `pnpm run ready` 已执行到末尾且非零退出码断言未触发，包含 Vitest **566/566**、共享 Studio Session **30/30**、SSE **8/8**、TCP 故障代理 **4/4**、NestJS HTTP E2E **49/49**、React/Vue/Server 类型检查与构建。独立 `test:projects:oidc:save:browser` 通过：React/Vue 在可信 Keycloak/BFF Lab 分别载入授权工程并完整通过合成 POST **409/401/503**、一次写入尝试/忙碌互斥、错误后 CAS 状态与本地草稿保护，维护者明确报告**退出码 0**。浏览器写入拦截仍生效，未修改真实 Lab 工程版本和 ACL。

此前第四轮 **32/33**、Vue 409 合成响应后的失败和更早的脱敏/载入问题保留为历史；Vue CAS 响应式副本不同步的 E-035 已经获得双框架真实 UI 回归结果支持，当前本批验收通过。**尚缺本机 `git rev-parse HEAD`**，不声称 Windows 运行提交与 PR 最新 HEAD 精确一致；本段文档提交后的质量链也未重新执行。本批不覆盖真实 PostgreSQL 完成 POST 后的延迟回包、跨会话写入或工业设备控制。PR #69 仍为 Open / Draft、Assignee `@adui-dev`，等待最终审查与明确合并授权。

## 2026-11-17 · 第三十四批第十五小批：真实数据库提交后的迟到回包分层验收候选

前置第十四小批 PR #69 经维护者明确授权已 Squash 合并至 `main@c5df29fb7a769235237c5c4da33f20a0c013fe2e`。前批已在 Windows 通过离线保护 33/33、Vitest 566/566、HTTP E2E 49/49、`ready` 全链及 React/Vue 双框架真实浏览器合成 409/401/503 保存拒绝专项（退出码 0）。这些不是本批真实数据库新用例的运行结果。

本批针对“POST 确实已成功提交，旧 201 较晚交付”补齐两层互补测试：共享 `StudioServerProjectSession` 的旧成功回包迟到后保护新修订号 3 并安全续写 CAS 4；以及原有独立 PostgreSQL `test:db` 中真实双 Cookie HTTP 写入到 2，再由另一主体写到 3，延迟把先前真实 201 交给模拟消费端，旧 CAS 2 必须返回 409，数据库水位/版本/审计均保持 3。只向原有随机临时租户写入并在 finally 清理，不操作实际 Lab 或已有业务工程。前后两个测试**不是同一条真实浏览器/数据库链路**；模拟延迟为消费端交付门控，而非物理网络断流。

候选仅改共享客户端测试、真实数据库 HTTP 测试和配套需求/设计/验收文档，无生产代码、依赖或迁移变更。目标全量 Vitest **567/567**、共享会话 **31/31**、真实 `test:db` **30/30**，均**等待 Windows 实际执行**；`test:db` 不在默认 `ready` 中。Draft PR 必须指派 `@adui-dev` 并核实，未获维护者本次明确授权不得合并。

## 2026-11-17 · 第三十四批第十五小批：TS2740 单点修复待 Windows 复验

首次 Windows `vp check --fix` 报新增共享 Session 单测一处 **TS2740、0 警告**，格式化虽完成但 Lint/类型检查没有通过。原因是 Core 异步 `createProjectSnapshot` 返回 `Promise<ProjectSnapshot>`，而 `mockResolvedValueOnce` 需要已解析快照。PR #70 原分支仅在 `mockResolvedValueOnce` 中先 `await createProjectSnapshot`，不更改共享会话业务逻辑、真实 PostgreSQL HTTP 测试或测试库安全约束。

修复后本地 `vp check`、Vitest 31/31（全量目标 567/567）、`ready` 及单独 `test:db` 仍需维护者重新执行。保持 Draft、Assignee `@adui-dev`、未经授权不得合并。

## 2026-11-17 · 第三十四批第十五小批：真实 PostgreSQL 回归通过，SSE 代理坏端口阻断 ready

维护者最新 Windows 验收确认本机隔离 `adui_scada_test` 四项迁移为最新，`pnpm run test:db` **4/4 文件、32/32 项通过、退出码 0**；这覆盖新加的真实 HTTP 201 已提交/旧回包迟到/第二主体 CAS 追加/持久化审计一致性。历史计划预期 `30/30` 已被真实统计 `32/32` 覆盖。单独 `test:unit` **567/567**、`vp check` **333/188 零告警**、`docs:check` **86** 项通过。但完整 `ready` 在 SSE 故障代理四项中两项 `fetch failed: bad port` 处停止，**退出码 1**；同次质量链后续保护与构建未执行完毕。

已在原 Draft PR #70 的 SSE 故障代理测试工具内将 OS 随机端口改为 Fetch 允许的随机高端口（20000～49151，本机监听，冲突重试最多 32 次），并在现有四项 SSE 测试夹具中增加安全端口断言；不改变实际 SSE 业务行为、SCADA Core、PostgreSQL、NestJS 或工业设备接口。禁用端口这一机制与日志吻合，但**未保存真实端口号码**，修复后 `test:sse:fault:unit` / `ready` 仍待 Windows 复验。PR #70 继续 Open/Draft、Assignee `@adui-dev`，不得提前合并。

## 2026-11-17 · 第三十四批第十五小批：Windows 完整质量链结案通过

维护者最新 Windows 再次执行 SSE 故障代理专项 **4/4**、`vp check` **333/188 零警告错误**、`docs:check` **86**；随后 `pnpm run ready` 完整执行至 React/Vue/NestJS 构建结束，**退出码 0**，包括单测 **567/567**、共享 Session **31/31**、SSE 客户端 **8/8**、故障代理 **4/4**、工程浏览器安全离线 **33/33**、NestJS HTTP E2E **49/49**。此前 PostgreSQL 隔离库 `test:db` **32/32、退出码 0** 且 4 项迁移最新的实测结论保持成立。原始 `ready` 的 `bad port` 失败已有修复后复验通过证据，E-037 结案；E-036 的 TS2740 Mock 修复也已在 Windows TypeScript、`vp check` 与单测中通过。

上述结果覆盖本批预定共享 Session 和真实数据库分层 CAS 验收；不等于同一真实浏览器内物理 TCP 断流或工业现场验证。Windows 原始日志未打印本地 HEAD，因此无法精确匹配 PR Git SHA；本次结案文档追加提交后质量链亦未再次执行。PR #70 继续 Open/Draft、Assignee `@adui-dev`，仍待本次明确合并授权。

## 2026-11-17 · 第三十四批第十六小批：真实浏览器迟到 201 联合验收候选

基于 PR #70 已授权合并的 `main@95fb9df6cb590b87de3c4a71842e54bce86d6df4`，仅扩展已有真实双 Keycloak 主体 CAS 测试脚本和本机 Lab 命令。目标：第一浏览器收到真实 201 后暂缓消费、第二浏览器读取 2 并写入 3、旧 201 最终交付、旧 CAS 必须 409、两端实际读取版本 3、PostgreSQL 三条版本与审计完全一致。原双主体写入门禁与仅新建随机专用工程限制不变。

新增 5 项 Node 离线安全测试，原 `test:oidc:dual:config` 从 11 项预计增至 **16 项**；完整 `ready` 仍需 Windows 实测，真实 `test:oidc:dual:late` 必须额外在安全隔离的本机 Keycloak/HTTPS/PostgreSQL Lab 中手工执行并提供最终退出码。当前未获得本次候选的 Windows 运行证据，不声称联合场景通过、真实物理 TCP 断流被覆盖或 Studio UI 内部恢复被验证。Draft PR 不合并。

## 2026-11-17 · 第三十四批第十六小批：Windows 验收通过，PR #71 待审

维护者 Windows 已实测 `test:oidc:dual:config` **16/16**，独立 `vp check` **333 文件/188 受检零告警**、`docs:check` **86 个 Markdown**、完整 `pnpm run ready` **退出码 0**（567/567 单元测试、49/49 NestJS HTTP E2E、SSE 8/8 与 4/4、React/Vue/NestJS 类型检查及构建）。

独立 `pnpm run test:oidc:dual:late` 在本机可信 Keycloak 双主体、两套隔离浏览器、React/Vue HTTPS BFF 和 PostgreSQL Lab 上 **退出码 0**：新建随机专用工程，真实版本 2 已提交、原 201 浏览器暂缓消费，第二主体推进至 3，释放旧 201 后再使用旧 CAS 得到 409，最终三版历史、摘要和审计核对一致。测试工程按设计保留。此专项不同于物理 TCP 断流，也不调用 Studio UI 保存按钮和共享 Session。

上传日志未记录本地 `git rev-parse HEAD`。补录前 GitHub PR #71 HEAD `e2f2133d1db25a054591e3b5fa9a243a0f4cc8ba`；维护者新增的一次提交只有两份测试脚本格式化变化。此次文档补录后尚未重跑质量链；PR #71 继续 Open/Draft，Assignee `@adui-dev` 已核对，**等待明确合并授权**。

## 2026-11-17 · 第三十四批第十七小批：真实 Studio 迟到 201 联合浏览器候选

已获授权合并的 PR #71 进入 `main@c6460177fe38aa3532e4a956aad60143e7fd2d14`。新小批只增加独立安全浏览器专项和离线测试，不改变现有共享 `StudioServerProjectSession`、React/Vue 页面业务流程、NestJS API、Schema、Prisma、工业设备权限或第三方依赖。

上一小批虽然让双浏览器通过真实 BFF API 推进版本 2→3，但没有操作 Studio 保存按钮。本批针对两位真实 Keycloak 测试主体分别在 React/Vue Studio 建立首版 CAS、保存本地草稿、真实 UI 提交版本 2 并持有已到达的 201；第二主体推进 3 后再释放旧回包，通过页面可见性只读复核撤销旧 CAS，阻止 UI 再次提交，并比较本地画布/草稿。复用原 UUID 专用工程及三项 ACL 门禁，测试工程留存。默认 `ready` 仅运行新增的 **9 项**离线安全测试。

**当前状态：候选，尚无 Windows `test:oidc:dual:studio:config` / `vp check` / `ready` 及双框架真实 Lab 浏览器专项通过证据。** 离线 Node 9/9 和完整质量链的实际退出码必须来自维护者运行；真正写入也须先确认本机可信 OIDC Lab，并使用显式命令。Draft PR 继续要求 Assignee `@adui-dev`，未经授权不合并。

## 2026-11-17 · 第三十四批第十七小批：Windows 首轮质量链通过，真实 Studio 专项待定位

维护者 Windows 已提供第十七小批候选的离线安全测试 **9/9**、`vp check` **335 文件格式正确/190 受检零警告错误**、`docs:check` **86 Markdown**，完整 `pnpm run ready` 已执行至 React/Vue 与 NestJS 构建完成，最终退出码 **0**。单测 **567/567**、NestJS HTTP E2E **49/49**、SSE 客户端 **8/8**、故障代理 **4/4**、双主体离线 **16/16**。

同一轮单独执行 `pnpm run test:oidc:dual:studio:late` 时，两位主体登录、两份专用工程准备以及 React Studio 真实 201 到达/挂起均已输出；随后在推进/释放/消费阶段报通用“真实 Studio 迟到保存未达到受控状态”，退出码 **1**。当前没有证据区分其具体失败阶段，**不能宣称真实 Studio 双框架专项通过**。

PR #72 候选已新增固定阶段与安全状态摘要，方便下一轮定位；本次修改后 Windows 离线测试、质量链和真实浏览器均需重跑。维护者提供的日志未包含 `git rev-parse HEAD`，不能将此前质量链结果归属到 PR 的某个精确 SHA。PR 保持 Draft、Assignee `@adui-dev`，不合并。

## 2026-11-17 · 第三十四批第十七小批：第二轮真实 Studio 窗口可见性故障

维护者第二轮 Windows `test:oidc:dual:studio:late` 已实测 React 双主体真实 CAS 2→3 HTTP 201 成功、第一主体保存真实 201 消费成功且 UI 显示 CAS 基线 2；但 `Page.bringToFront` 后仍输出 `visible=false`，专项退出码 **1**。后续真实只读 CAS 复核、旧水位阻止第四版以及 Vue 全流程**没有得到本次通过证据**。

候选仅修正隔离测试的第二浏览器窗口管理，不修改生产 UI、共享 CAS、API、数据库与工业控制安全：第二主体真实操作时使用正常窗口，第一主体恢复可见前最小化第二窗口，仍严格要求真实 `visible`。新增 2 项离线测试（目标 **11/11**）。新代码和文档尚未经 Windows `vp check`、`docs:check`、`ready` 与真实 Lab 复验；PR #72 保持 Draft、Assignee `@adui-dev`，不合并。

## 2026-11-17 · 第三十四批第十七小批：第三轮真实浏览器本地一致性异常

维护者第三轮 `pnpm run test:oidc:dual:studio:late` 仍然**退出码 1**。此次已越过第二轮窗口可见性阻塞：React 真实版本 2 的 201 交付、第二主体 CAS 2→3、Studio 返回可见均成功。日志随后报本地数据变化；结合当前脚本顺序，真实 CAS 复核使基线清空、UI 再次保存被拒绝且无额外 POST 等前置断言也已通过，失败在最后的 SVG、IndexedDB 草稿及自动保存一致性比较，Vue 与最终 PostgreSQL 三版审计尚未执行。

尚不知道哪类数据改变，也无法判断发生于 CAS 复核还是最终再次点击保存。PR #72 新增四类布尔脱敏诊断及五个强制比较点，**没有放宽数据安全断言**、没有改生产业务逻辑。离线测试新增两项，目标 **13/13**。最新候选仍待 Windows Node、`vp check`、`docs:check`、`ready`、真实浏览器复验；PR Open/Draft，Assignee `@adui-dev`，未经授权不合并。

## 2026-11-17 · 第三十四批第十七小批：第四轮 SVG 内容误报候选修正

维护者第四轮真实 Lab `pnpm run test:oidc:dual:studio:late` **退出码 1**：React 完成真实 POST 201、第二主体 CAS 2→3、旧 201 交付、浏览器恢复可见及 CAS 只读复核；本地变化分类确认**仅 `canvasChanged=true`**，自动保存、IndexedDB 草稿数量和原始记录哈希均未改变。真实数据库最终三版审计与 Vue 整套测试仍未执行。

源码检查发现 `.studio-svg.innerHTML` 包含位置随 `visibleRect` 的辅助视口网格矩形；当前提出仅调整本专项的画布快照口径，忽略**单个直系网格元素**，保留其余全部 SVG/草稿/SQL 安全断言和 React/Vue 业务逻辑。根因是否仅为网格重算仍需真实浏览器验证。新增 3 项离线安全用例，累计目标 **16/16**；当前未取得该补丁的 Windows `vp check`、`ready` 或真实 Lab 退出码 0。PR #72 继续 Draft，Assignee `@adui-dev`，未获合并授权。

## 2026-11-17 · 第三十四批第十七小批：Windows 双框架真实迟到 201 验收通过

维护者 Windows 完整 `pnpm run ready` **退出码 0**；Studio 本批 Node 离线 **16/16**、`vp check` **335 文件格式正确 / 190 受检零警告错误**、`docs:check` **86 份**、Vitest **567/567**、NestJS HTTP E2E **49/49**、SSE 客户端 **8/8** 与故障代理 **4/4**、React/Vue/NestJS 类型检查和构建均完成。此前文档标记的“最新补丁待 Windows 实测”为验收前历史状态，最新结论以此段为准。

独立真实 `pnpm run test:oidc:dual:studio:late` 也**退出码 0**：两个不同的真实 Keycloak 预绑定主体分别在隔离浏览器中建立同租户会话；React 与 Vue 的真实 Studio 保存按钮在两个新建的专用工程上分别提交修订 2，第二主体推进至 3，再交付已到达的旧 201；页面恢复可见后，真实只读复核撤销过期 CAS，阻止额外写入，并核对工程 SVG 内容、IndexedDB 草稿与数据库三版审计。每个专用工程只保留 1/2/3 三版并留存供复核。视口辅助网格不属于持久化工程内容，测试仅将其排除于 SVG 内容快照，其余图元继续严格比较。

未模拟物理 TCP 断流、生产或工业现场安全验收。成功日志未含本地 Git HEAD，无法绑定具体 SHA；本次结案文档提交后未重新运行质量链。PR #72 保持 **Open / Draft**，已指派 `@adui-dev`，仍待明确合并授权，不合并。

## 2026-11-17 · 第三十四批第十八小批：409 后只读查看最新版本候选

基线为维护者授权合并的 PR #72（`main@cee62c31a7b9750f75765f3236ecaba9a38b58da`）。当前共享 `StudioServerProjectSession` 已覆盖真实迟到成功回包、过期 CAS 复核与权限失效，但保存返回 409 后界面只能提示手动查询历史。本批候选为 React/Vue 双端增加一条**用户主动执行的只读恢复路径**，复用共享上下文代次保护和人工确认载入；不自动覆盖画布、不修改 IndexedDB、不引入工业设备写入。

新增 6 项共享 Vitest 测试和 2 项 Node 浏览器离线安全用例；现有 `test:projects:oidc:save:browser` 的 409 分支扩展只读预览，所有工程非 GET 请求仍由浏览器拦截。若本批代码基于上一轮质量数据未变，理论目标为共享 Session **37 项**、Vitest **573 项**、工程浏览器离线 **35 项**；数字仅为候选目标，**当前尚无该代码的 Windows `vp check`、完整 `ready` 或真实浏览器复验日志**。PR 保持 Open/Draft 并指派 `@adui-dev`，需明确合并授权。

## 2026-11-17 · 第三十四批第十九小批：人工确认后水位复核候选

以维护者授权合并的 PR #73（`main@41f731afa73231011e65bb57aa26d6009a0a8e3d`）为基线。第十八小批已实现 React/Vue 409 冲突后的只读最新预览，Windows `ready` 与真实 Keycloak 双框架浏览器专项均有退出码 0 的维护者证据。本批针对预览之后及从工程列表直接“打开”时**确认对话框内远端水位/主体变化**的剩余风险，新增共享只读复核与双框架对等调用。

生产变更限于 `StudioServerProjectSession` 一个方法、React/Vue 两处确认载入顺序；不新增 API、依赖、Prisma 迁移、Schema 或设备写入。共享 Session 新增 **8 项** Mock 测试，工程浏览器安全测试新增 **2 项**；预计全量 Vitest **581** 项、共享 Session **45** 项、OIDC 工程浏览器离线 **37** 项，均仅为**目标数量**。真实浏览器新增模拟确认后 GET 修订号漂移和真实 409 预览后的人工确认载入检查。当前这些测试与最新 `vp check`、`docs:check`、完整 `ready` 尚未在 Windows 执行。

并发边界：再次 GET 检查不能提供跨浏览器事务锁；最后一次只读校验之后仍可能发生新的远端提交，后续保存必须继续使用原服务端 CAS 和标签页恢复只读复核。PR 默认 Open/Draft、Assignee `@adui-dev`；未经维护者新授权不得合并。

## 2026-11-18 · 第三十四批第二十小批：真实多标签页会话与工程一致性候选

基于已合并 PR #74 的 main@8cd2223853e7e5dc05695b8ab1226911ec7bd734 新建分支 feature/v0.3-b34-multitab-oidc-session。本批先补真实浏览器验收工具，不修改生产 React/Vue 页面、共享 API Client、NestJS、Prisma、数据库迁移或工业设备权限。

新增一个隔离 Chrome/Edge Profile 中的四个真实标签页：React 写入/跟随、Vue 写入/跟随。只登录一次 Keycloak 普通预绑定测试用户，通过同一 Host 的 React/Vue HTTPS Origin 验证 Cookie 会话共享；正式 API 创建一份随机专用工程并真实推进版本 1→2→3。两个跟随标签页实际切回前台时，验证原有 visibilitychange 复核发现远端水位变化、失效 CAS，且保存操作没有工程 POST 穿透。随后真实 CSRF 注销 BFF 会话，隐藏标签页保持既有内存状态，分别切回前台后由真实 BFF 401 失效服务端缓存。

新增 scripts/test-oidc-real-multitab.mjs 和 9 项 Node 离线安全测试；根 ready 纳入离线配置门禁，真实浏览器写入/注销专项仅在 --run-multitab --confirm-lab 数据库名 显式确认后手工执行。当前属于开发候选：Windows Node 离线、vp check、docs:check、完整 ready 和真实四标签页 Keycloak/HTTPS 浏览器专项均尚未执行；所有测试数量均为目标，不作为通过证据。测试专用工程按既有安全测试惯例保留；新工程仅由现有创建 API 创建创建者默认权限，不手工授予其他主体或修改既有 ACL。

## 2026-11-18 · 第三十四批第二十一小批：测试快照缺失即拒绝（候选）

PR #76 已获维护者明确授权并通过 GitHub Squash 合并，main@7d2adb04e08bea3303797a6ac379d33068ac7322。维护者日志显示前批离线 11/11、完整 ready 退出码 0，真实 Keycloak 四标签页专项退出码 0；日志未单独证明本地 Git HEAD。

本批以已合并 main 为基线，新增多标签页保护快照的缺失/无效值安全门禁和两项 Node 用例，不调整生产行为。此批后续 Windows 离线目标 13/13，完整质量链和真实浏览器尚未执行，PR 默认 Draft 且指派 @adui-dev，未经新的授权不合并。

## 2026-11-18 · 第三十四批第二十二小批：真实四标签页注销后身份全覆盖候选

第二十一小批 PR #77 经维护者授权已 Squash 合并，`main@1969ae47ac5da2a9c5b3cc5c36003642f35f245f`。原 Windows 质量记录为多标签页离线 13/13、`ready` 退出码 0（Vitest 581/581，NestJS HTTP E2E 49/49，双 Web/NestJS 构建通过）；原日志无本地 HEAD 且第二十一小批未重跑真实 Keycloak 浏览器专项。

本批仅补足原四标签页脚本中两个**写入页**的注销后真实 BFF 状态核验：React 写入页注销后同源身份 GET 必须 401，Vue 写入页重新真实可见后自身 Origin 身份 GET 必须 401，两个跟随页已有的真实 CAS 失效、草稿/画布保护及零工程 POST 断言不变。仅修改测试脚本、离线用例及相应需求/设计/验收文档，不修改正式双框架、认证后端、数据库或工业权限。新离线目标 14 项，**尚未执行**新候选的 Windows 质量链与真实四标签页浏览器；PR 应保持 Draft、指派 `@adui-dev`，不得在未获新授权前合并。

## 2026-11-18 · 第三十四批第二十三小批：四个 Studio 页注销恢复安全回归候选

PR #78 经维护者授权已 Squash 合并到 `main@43a2236bec8b528e0d7e1763dba58a558ddfab0a`；对应维护者 Windows 离线 14/14、完整 `ready` 退出码 0，真实 Keycloak 四标签页专项退出码 0。日志未单独给出本机 HEAD；前批写入页只检查 BFF 401，**没有**进入 Studio 进行页面 CAS 清理验收。

本批在完成原随机工程真实修订 1→2→3 后，增加两个写入页的 Studio 授权确认载入、只读保护快照和写请求本地阻断。注销后四个标签页各自真实变为可见并验证 CAS/授权失效、BFF 401、本地 SVG/IndexedDB/自动保存保持与旧 CAS 保存零穿透。由于同 Origin 标签页共享 IndexedDB，写入页不再次保存草稿或开启自动保存，避免测试自身改写跟随页草稿。正式 React/Vue 页面、共享 API Client、NestJS、数据库和工业网关逻辑未改变。

新增 1 项 Node 安全回归，目标为 15/15；当前尚未在新 HEAD 执行 Windows 离线、`vp check`、`docs:check`、`ready` 或真实四 Studio 标签页专项，PR 默认 Open/Draft 且必须指派 `@adui-dev`，未经新授权不合并。

## 2026-11-18 · 第三十四批第二十四小批：后台隐藏页快照保护候选

第三十四批第二十三小批 PR #79 已获维护者明确授权并通过 GitHub Squash 合并，`main@922a72d808658e81d80930436dfabae081b4f83c`。Windows 维护者日志确认离线 **15/15**、完整 `ready` 退出码 0，真实 Keycloak 四 Studio 标签页专项退出码 0；没有独立本地 HEAD 输出，不能宣称日志绑定 GitHub 新提交。

本批检查到前批注销后仅即时比较三个隐藏页的 CAS 修订号和身份标记，完整本地保护快照直到恢复可见才比较；后台页在恢复前的异常修改缺乏第一现场的单独验收。本批扩展隐藏页只读验证：真实隐藏状态、CAS 修订号及水位不提前失效、后台操作不忙/零工程写入、SVG 内容与 IndexedDB 草稿及自动保存保持原值。四页恢复后的原断言全部保留；仅修改浏览器测试脚本、其离线安全用例及需求/设计/验证文档，不更改正式 React/Vue、共享 API、NestJS、Prisma 或工业控制权限。

新增 2 项离线测试，覆盖隐藏页异常状态拒绝与严格读取顺序，目标 **17/17**；新候选尚未在 Windows 执行 `vp check`、离线脚本、完整 `ready` 和真实四 Studio 标签页专项，维持 Draft PR、指派 `@adui-dev`，未经新授权不合并。

## 2026-11-18 · 第三十四批第二十五小批：共享注销后受保护工程只读 API 安全回归候选

第二十四小批 PR #80 已经维护者 Windows 通过离线 17/17、完整 `ready` 退出码 0、真实 Keycloak 四 Studio 标签页专项退出码 0，并获明确授权 Squash 合并至 `main@2559d6ff7375cac22ad9741d98e121408269e3ad`。用户日志缺少独立本地 Git HEAD，不臆断验收执行的精确提交。

本批从已验收四页注销后身份 BFF 401 出发，补齐同一 Cookie 会话对真实工程业务只读接口的拒绝：分别在 React/Vue Origin 确认列表及本轮专用工程第三版 GET 均为 401，拒绝 200、302、403、网络失败及非法工程 ID，且不读取工程响应正文或输出凭据。新增 2 项 Node 安全回归，目标离线 **19/19**。保留全部原可见性、CAS、水位、草稿/画布/自动保存和零工程 POST 断言。仅修改浏览器测试脚本、Node 用例及需求/设计/验证文档，不改正式双框架或服务端工业权限。

本批仅为 GitHub 候选，**尚未**运行新 HEAD 的 Windows 离线、`vp check`、`docs:check`、完整 `ready` 或真实 Keycloak 四标签页专项；新 PR 默认 Draft，Assignee 立即指派并核实 `@adui-dev`，未经本批新明确授权不合并。

## 2026-11-18 · 第三十四批第二十六小批：注销后全部工程 GET 路由拒绝候选

第二十五小批 PR #81 经维护者 Windows 验收离线 19/19、完整 `ready` 退出码 0、真实 Keycloak 四标签页浏览器专项退出码 0；已在维护者新明确授权后经 GitHub Squash 合并至 `main@21085c1ebde325c8420e7f31e75294e030d8cd0a`。日志未提供独立本地 Git HEAD，不能将执行证据自动关联至确切 SHA。

核对 NestJS 当前 Controller 而非按规划推断：工程共四条受保护 GET 路由。上批已验收工程列表与指定版本两个 GET，本批新增工程详情及历史版本列表两个 GET，在同一个真实注销会话的 React/Vue 两个 HTTPS Origin 上均要求 HTTP 401。只读请求仅访问本轮随机专用工程，不读取响应正文，不触碰正式 React/Vue、NestJS、Prisma、ACL 或工业设备权限；原四 Studio 页身份/CAS/画布/草稿/零写入断言继续保留。

两项已有离线用例调整为四路由契约，并新增一项逐路由拒绝回归，目标 Node 离线 **20/20**。当前只是 GitHub 候选，**尚未执行**新 HEAD 的 Windows 离线、`vp check`、`docs:check`、完整 `ready` 和真实 Keycloak 浏览器专项；PR 默认 Draft，立即指派并复核 `@adui-dev`，未获本批新的明确授权不得合并。

## 2026-11-18 · 第三十四批第二十七小批：Session Guard HTTP 拒绝响应禁缓存候选

第二十六小批 PR #82 经维护者实际 Windows 验证：多标签页离线 **20/20**、完整 `ready` 退出码 0、真实 Keycloak 四 Studio 标签页专项退出码 0，已在用户明确授权后 Squash 合并至 `main@9fd3b863af8c2af7518d1f8a2e256c85e3bc08ab`。原上传日志未包含独立本地 HEAD，不能将其与当前候选新提交的验收结果混同。

本批经 NestJS Controller/Guard 代码核对发现：成功路由的 `@Header(no-store)` 无法单独证明被 Guard 提前拒绝的 401/403 也禁止缓存。本批做最小服务端防护：Session Guard 在 HTTP 分支所有认证逻辑之前统一设置 `Cache-Control: no-store` 与 `Pragma: no-cache`，不更改原鉴权、CSRF、BFF Cookie、租户或 ACL 逻辑。新增 Guard 401/403 单测及两条真实根模块装配 E2E 的响应头断言。只改服务端 Guard、相邻测试与对应项目文档，Vue/React 双版本、SCADA Core、Prisma、工业网关与设备权限保持不变。

新 Vitest 目标 **583/583**，NestJS HTTP E2E 仍 **49/49**（仅为目标）；**新 HEAD 尚未在 Windows 实际执行** `vp check`、`ready` 或真实 Lab 浏览器专项。PR 默认 Draft，立即指派并核验 `@adui-dev`，未经本批新的合并授权不得合并。

## 2026-11-18 · 第三十四批第二十七小批 E-047 单元测试 Mock 修复候选

维护者 Windows 首轮质量验收：`vp check` **337/192** 零警告，HTTP E2E **49/49**、`docs:check` **86** 份均通过；但全量 Vitest **580/583**，有三项 `scada-identity.spec.ts` 原身份与审计回归失败，`ready` 退出码 **1**。原因已由日志与候选源码定位为该文件共用 HTTP Context Mock 缺少本批 Guard 新依赖的 `getResponse().setHeader`，并非已观察到生产认证策略错误。

PR #83 修复候选只补全旧身份测试的共用 Context Mock，保留生产 `no-store/no-cache`、401/403、Bearer/Cookie、CSRF、会话审计与工程权限；在既有无效 Bearer 和正常认证场景检查响应头。错误复盘编号 E-047。**修复后 Windows 单测目标 583/583，完整 `ready` 尚待真实退出码为 0 的验收**；PR 保持 Draft、Assignee `@adui-dev`，不得在本轮未获新合并授权时合并。

## 2026-11-18 · 第三十四批第二十八小批：OIDC 根模块 CSRF/Origin 403 禁缓存候选

第二十七小批 PR #83 曾因旧 `scada-identity.spec.ts` Mock 缺失 `getResponse` 触发 E-047 的 3 项失败（580/583、`ready` 退出码 1）；修复后维护者 Windows 已通过 **583/583**、完整 `ready` **退出码 0**，含 HTTP E2E **49/49**。PR #83 经新的明确授权 Squash 合并到 `main@650b084f770bb92241b3b93a02689160b7b8bc41`；用户日志未提供独立本地 Git HEAD，对测试执行 SHA 不做额外推断。

本批核对真实 `OidcEnabledAppModule` E2E 发现之前只有两个匿名 401 HTTP 响应头断言，虽然 Guard 单测覆盖 403，还没有通过根模块实际 HTTP 异常处理验证 CSRF/Origin 拒绝时的禁止缓存头。仅在既有 E2E 增加两条受保护 `POST /api/v1/auth/logout` 测试：缺少 CSRF Header 或不可信 Origin 时，真实 HTTP 403、no-store/no-cache、无会话 Cookie 清除或重定向。测试使用无效但格式合法的静态测试 Cookie 与 Mock Prisma，不访问真实数据库/Keycloak；正式服务端业务逻辑、React/Vue、Prisma、ACL、工程 Schema 和工业设备权限不变。

新增 2 条 HTTP E2E，目标由 **49** 增至 **51/51**；Vitest 单元测试仍为 **583/583**。新提交尚未 Windows 实测，维持 Draft PR、立即指派并复核 `@adui-dev`，未经本批明确授权不合并。

## 2026-11-18 · 第三十四批历史遗留 PR #75 合流候选

PR #84（第三十四批第二十八小批）已根据维护者提供的 51/51 HTTP E2E、583/583 Vitest 和完整 `ready` 退出码 0 实测记录，由用户明确同意后 Squash 合并到 `main@fd2a600b45f4c2c7400984932b69c46da18ab028`。

排查遗留 PR #75 确认其仍为 Open / Draft，最早在 PR #74 之后创建，实际保留两份尚未集成的同源双标签 CAS 浏览器与 Node 安全测试脚本。当前已有的四标签共享 OIDC 注销测试不能代替同一 Origin 两标签提交同一工程的版本 1→2→3、过期 CAS 阻断、只读预览、人工载入及同主体审计。因为 #75 老主线基线与后续代码、文档冲突，本轮以**保留原分支历史和最新 main 内容**的双父提交合流，修复两处 CDP 模块常量引用并补 1 项离线测试，不回改正式业务源码。

本批新候选安全离线目标 **19/19**、HTTP E2E 保持 **51/51**、Vitest 保持 **583/583**，全部都**需要在新分支实际执行复验**。真正的同源双标签 Lab 仅可显式确认后独立手动启动；会新建两份随机测试工程和有限版本，用户/ACL/既有工程及工业设备不做任何修改。PR #75 继续 Draft、Assignee `@adui-dev`，无新明确合并授权不合并。

## 2026-11-18 · V0.3 第三十五批第一小批：FR-008 发布静态预检候选

PR #75 的同源双标签 CAS 质量和真实浏览器专项经 Windows 19/19、ready 退出码 0、React/Vue 实测退出码 0 验收后，已按明确授权 Squash 合并 main@46dd07177bdd9528443f7fe621f1a48deac483a0；没有剩余 Open PR。

下一阶段从反复的 OIDC/CAS 回归转向 FR-008 的静态安全基础。新候选只在共享 Core 增加 validateProjectReleasePreflight 与 10 项测试，识别当前 SVG 运行时不支持的图元及版本、未消费的绑定、已绑定 unknown Tag 和规则。不会创建发布指针、数据库写入或设备命令，也不会改变 React/Vue 现有版本保存。预检通过不等于有权限发布或可进行工业现场运行。

新候选 Vitest 目标 593/593，Windows vp check、单元测试、docs:check 和完整 ready 尚待执行。PR 默认 Draft，必须指派并复核 @adui-dev；用户未明确授权此新 PR 合并之前不得合并。

## 2026-11-18 · 第三十五批第二小批：React/Vue Studio 发布静态预检候选

前批共享 Core 静态预检 PR #85 在 Windows 完成单测 593/593、`vp check` 341/196 零警告、完整 `ready` 退出码 0，获用户明确授权后 Squash 合并至 `main@b0bf3f683030d3e87e2f3a9b360294ff332cdbc7`。维护者日志未附独立的本地 Git HEAD，保留此证据边界。

本批将已有 `validateProjectReleasePreflight` 接入 React/Vue 双框架 Studio 工具栏的「发布预检」只读面板。两端均根据当前文档派生结果：兼容时明确只为静态 SVG 预检通过，不兼容时展示数量、字段路径和中文原因；不创建版本、不触碰草稿与 CAS。另新增临时 Chrome/Edge 双框架独立专项 `test:release:preflight:browser`，通过合法/不支持/恢复三个实际 JSON 导入阶段验证结果更新与工程无损。

新 UI 与浏览器测试尚未在 Windows 完成 `vp check`、全量 `ready`、`test:browser` 和 `test:release:preflight:browser`；不得将第一小批的 Core 单测通过视为本批双框架 UI 验收。PR 默认 Draft、必须指派并核验 GitHub `@adui-dev`，无新明确合并授权不合并。正式发布授权/持久化、运行时发布态、回滚及工业安全仍未交付。

## 2026-11-18 · 第三十五批第三小批：SVG 属性静态兼容性候选

PR #86 依据维护者明确授权 Squash 合并至 `main@a934a33ba2251880f934ff4f5e9937ff78711f5c`。维护者上传日志证明单元测试 593/593、HTTP E2E 51/51、`vp check` 341/196 零告警、完整 `ready` 退出码 0；**未提供**单独 Git HEAD、`test:browser` 和 `test:release:preflight:browser` 退出码。该浏览器验收缺口保持待补，不得记作已通过。

第三小批继续 FR-008 静态门禁：Core 增加已知 SVG 图元 `props` 消费检查，对未被渲染器处理的属性报告路径与受控错误，不改变现有工程文件或工业设备。新增三项单测，候选全量 Vitest 目标为 596/596。候选的 `vp check`、`docs:check`、`ready` 和浏览器专项均待执行；新 PR 保持 Draft，需先验收并取得独立合并授权。

## 2026-11-18 · PR #87 HTTPS Studio 浏览器专项探测修复候选

维护者 Windows 新上传日志：本批 Core 属性兼容性预检的 Vitest **596/596**、HTTP E2E **51/51**、`vp check` **341/196 零告警**、文档 **86 份**、完整 `ready` **退出码 0**。但真实 Vite Web 为 HTTPS 15173/15174，旧 `test-studio-browser.mjs` 默认探测 HTTP，导致布局与发布预检浏览器专项均在 React 首页阶段 **退出码 1**，其余 UI 断言未运行。

当前 Draft PR #87 追加不降级协议的双 Web 回环地址解析、Node 可信 TLS GET 预检、6 项配置/安全离线测试，并将配置专项纳入 `ready`。协作容器已以 GitHub 原文件 Blob 校验执行 Node 离线 6/6，并以临时 HTTPS 服务验证证书拒绝/显式信任路径；Windows 新 HEAD 的 `vp check`、`ready`、真实 React/Vue Chrome/Edge 布局与发布预检专项尚待维护者复测。PR 保持 Open / Draft，未获本次单独合并授权，不合并。

## 2026-11-18 · PR #87 授权合并与第三十五批第四小批服务端只读预检

维护者 Windows 已真实完成 PR #87：React/Vue 两种分辨率共四组浏览器布局 **19/19**，双框架发布预检专项退出码 **0**；Vitest **596/596**，HTTP E2E **51/51**，`vp check` **343/198** 零告警，文档 **86 份**，完整 `pnpm run ready` **退出码 0**。日志未附本机 Git HEAD；GitHub PR #87 合并前 HEAD 为 `c16595774798e213f2da4bfea4cfd718677cf3be`，维护者本次明确授权后 Squash 合并到 `main@602540baa570dfca21bd56f71ec634bb0263312d`。

第四小批从该 main 建立 `feat/v0.3-b35-server-release-preflight-readonly`：NestJS 工程 API 新增受 OIDC 会话及 `version:read` ACL 保护的 GET 当前版本预检，Prisma 在单个工程共享锁事务里检查 head、完整历史快照，再复用 Core SVG 只读报告。新增 6 项仓储单测与 4 项 HTTP E2E；全量 Vitest 目标 **602/602**、NestJS HTTP E2E 目标 **55/55**，都只是候选目标，**Windows 尚未实测**。不实现正式发布指针、写入、回滚、ACL 变更或工业设备操作；新 PR 继续 Draft 并指派 `@adui-dev`。

## 2026-11-18 · 第三十五批第五小批：真实隔离 PostgreSQL 只读发布预检联调

第四小批 PR #88 在维护者 Windows `602/602` Vitest、`55/55` HTTP E2E、Vite+ `343/198` 零告警、完整 `ready` 退出码 0 的证据下，经本轮明确授权 Squash 合并至 `main@058277f20088d20e0d3f6cd58ff553868cc92c48`；仍未获得本地 Git HEAD 与真实 Keycloak+PostgreSQL 新 GET 专项结果。

第五小批从该 main 建立 `feat/v0.3-b35-release-preflight-db-http`，**不修改生产接口**，只在既有隔离数据库 Cookie HTTP E2E 的随机租户夹具中新增 4 项真实 PostgreSQL 回归，覆盖报告 200/401、旧 head 409/当前版本不兼容报告、动态 ACL 404、篡改测试版摘要 500 与零额外版本/审计。沿用 `SCADA_TEST_DATABASE_URL` 仅允许本机 `adui_scada_test` 的前置保护；不引入 Keycloak 交互、测试库之外的写入、Schema 迁移或工业设备写入。候选 Windows `vp check`、`docs:check`、`ready` 与独立 `test:db` **待运行**，Draft PR 等待新一轮验收和授权。

## 2026-11-18 · 第三十五批第六小批：真实 OIDC 发布预检只读联调候选

PR #89 在维护者 Windows 真实 PostgreSQL 36/36、单测 602/602、HTTP E2E 55/55、Vite+ 343/198 零警告、完整 `ready` 退出码 0 的证据下获明确授权，已 Squash 合并至 `main@9825a80badffa7863590b893a337c4c52e9e0d29`。终端日志没有本地 HEAD，不能声明严格 SHA 绑定。

本批从该 main 创建 `feat/v0.3-b35-oidc-release-preflight-readonly`，不改生产 Controller/仓储/Schema/双 Web UI，只增加复用真实 Keycloak 隔离浏览器及双 HTTPS Origin 的服务端发布预检 GET 验收脚本和 11 项 Node 离线安全测试。浏览器仅检查已有、同时具备工程和版本读取权限的当前已保存工程，核对报告/摘要/水位与 400/409/no-store，不修改工程、版本、ACL、数据库 Schema 或工业设备。离线专项纳入 `ready`；真实交互需要手工登录并单独运行。Windows 质量链与真实 Keycloak 浏览器结果**待维护者复验**。FR-008 正式发布与回滚仍未交付，新 PR 必须 Draft 并指派 `@adui-dev`。

## 2026-11-18 · PR #90 授权合并与第三十五批第七小批候选

维护者上传 PR #90 Windows 原始日志：OIDC 发布预检 Node 专项 **11/11**、`vp check` **345 格式文件 / 200 受检文件零告警**、86 份文档检查、Vitest **602/602**、NestJS HTTP E2E **55/55**、React/Vue/NestJS 类型检查与构建及完整 `ready` **退出码 0**。真实 Keycloak 双 HTTPS Origin 发布预检浏览器专项独立连续执行两次，React/Vue 版本摘要、400/409、无缓存均通过，两次退出码均 **0**。未提供独立 `git rev-parse HEAD`，不能声称 Windows 结果已严格 SHA 绑定。经本轮维护者明确授权，PR #90 已 Squash 合并至 `main@1e891193f0a4fb9191b1f24bdf369713c7e54aeb`。

第七小批从新 main 建立 `feat/v0.3-b35-api-release-preflight-readonly`，仅增加共享 API Client 的 `preflightRelease` 同源 GET、服务端最小只读报告严格解析及 8 项单测；更新现有 Studio 会话类型 Mock 和需求/设计/代码索引。React/Vue Studio 尚**未**改用此 API，当前本地静态预检 UI 保持不变；正式发布、发布回滚与设备写入仍未实现。候选 Vitest **610/610** 为待测目标，既有 HTTP E2E **55/55** 亦须复验；新分支 Windows `vp check`、`test:unit`、`docs:check`、`ready` 均尚未执行，新 PR 必须 Draft 并指派 `@adui-dev`。

## 2026-11-18 · 第三十五批第八小批双框架 Studio 服务端只读预检候选

维护者 Windows 已真实通过 PR #91：Vitest **610/610**、NestJS HTTP E2E **55/55**、Vite+ **345 文件格式 / 200 文件零告警**、86 个 Markdown 文档检查、React/Vue/NestJS 类型检查与构建，完整 `pnpm run ready` **退出码 0**。维护者本轮明确授权后，PR #91 以 `ea4c6f93cf16edabb070e81fb0c9fc23c455c3f0` Squash 合并到 `main@1e4626bf7e8a2f08e5c4bc52c8907f3bc2149b28`。用户原始日志未附单独本地 `git rev-parse HEAD`，因此不声明严格 SHA 绑定。

第八小批从新 main 建立 `feat/v0.3-b35-studio-server-preflight-readonly`；新增共享 API Client 四段 GET 编排及 5 项单测，React/Vue Studio 独立手动预检面板，保留本地当前画布静态预检、对照已保存快照避免把未保存编辑内容误认为已获服务端许可。更新原浏览器 `test:release:preflight:browser` 对应 UI 入口检查。**候选尚未在 Windows 执行新的 `vp check`、`test:unit`、`docs:check`、`ready` 或浏览器专项**；目标 Vitest **615/615**、HTTP E2E **55/55** 为待测基线。正式发布、回滚、工程发布指针和工业设备写入未开放。

## 2026-11-18 · PR #92 已授权合并与第三十五批第九小批候选

维护者 Windows 原始日志确认 PR #92：Vitest **615/615**（51 文件）、NestJS HTTP E2E **55/55**（6 文件）、`vp check` **349 格式文件/204 受检零告警**、文档检查 **86 份**，React/Vue/Server 类型检查与构建均通过，完整 `pnpm run ready` 最终退出码 **0**；独立 `test:release:preflight:browser` React/Vue 双端合法、问题展示、JSON 恢复通过，退出码 **0**。日志未附独立 `git rev-parse HEAD`，不能严格 SHA 绑定；GitHub PR #92 HEAD `8c779edf1cbd59d2700e842fa75a6750ead8aeb2`，经本轮维护者明确授权 Squash 合并至 `main@172181972b424a19f8a00def6127fd35cb15a389`。

第九小批从该 main 创建 `feat/v0.3-b35-oidc-studio-preflight-browser`，只新增真实 Keycloak 双框架**UI 按钮点击**的交互浏览器专项及 12 项离线安全用例和根命令/文档。通过现有授权工程的正式 UI 载入后，以只读门禁检查四段 GET、未保存画布变更/旧结果清理、401/404/409 模拟拒绝，以及本地草稿/CAS 保护。**没有正式发布/回滚/设备写入，也没有新增工程或 ACL 写入模式**。隔离 V8 正反向模拟 12/12 仅属本轮源码模拟，Windows Node `--test`、`vp check`、完整 `ready` 与真实 Keycloak 浏览器**均待维护者实测**。

## 2026-11-18 · PR #93 E-052 质量门禁提醒

维护者 Windows 提供 PR #93 的首次 `vp check --fix`：206 个受检文件，**0 错误但 3 条 TypeScript Lint 警告**（两条对象方法未绑定、一条未知 Fetch 对象隐式字符串化）。原分支的 12 项 Node 安全用例和真实 Keycloak UI 验收不能因此声明已通过。GitHub 当前 Draft 分支仅修复两个脚本的相关表达式与测试断言，继续保持安全的只读 GET、跨 Origin/非 GET 阻断和 React/Vue 对等要求，未改生产代码。Windows 无警告 `vp check`、完整 `ready` 与真实浏览器按钮专项继续待验收，不合并 PR #93。

## 2026-11-18 · PR #93 验收合并与第三十五批第十小批候选

用户 Windows 日志：Studio OIDC 配置 **12/12**，`vp check` **351 格式文件/206 受检零告警**，Vitest **615/615**、HTTP E2E **55/55**、文档 **86 份**、完整 `ready` **退出码 0**；另独立真实 Keycloak 双 HTTPS Origin Studio 发布预检按钮专项 React/Vue 均通过，退出码 **0**，包含当前画布与已保存版本差异及模拟 409/401/404。日志没有独立 `git rev-parse HEAD`，不能严格绑定 GitHub SHA。PR #93 经本轮维护者明确授权 Squash 合并至 `main@3d1a08ba44b5a3d7a78a90b9dbb2fd515a67f77f`，合并前 HEAD `f0f09b5fb48fb488a12a01c393c07da33e046358`。

第十小批从新 main 建立 `fix/v0.3-b35-preflight-late-auth-rejection`，按源码发现的 E-053 对等修复 React/Vue：即使只读预检期间编辑导致文档引用变化，迟到的 401/403/404 仍必须让父级服务端授权和 CAS 失效；过时报告和局部错误不转移至新画布。扩展原真实 Keycloak 专项的单次延迟 401 并新增 1 项离线测试，预计离线 **13/13**，Vitest **615/615** 和 E2E **55/55** 为候选目标，**尚未在 Windows 实测**。未新增数据库、Schema、工程写入或正式发布；FR-008 发布事务仍未实现。

## 2026-11-18 · PR #94 验收合并与第十一小批正式发布方案候选

维护者 Windows 原始日志确认 PR #94：Node Studio OIDC 离线安全测试 **13/13**，`vp check` **351 格式文件/206 受检零告警**，Vitest **51/51 文件、615/615**，NestJS E2E **6/6 文件、55/55**，Markdown **86 份**，React/Vue/Server 类型检查与构建均通过，完整 `pnpm run ready` **退出码 0**。维护者另在本机可信 Keycloak 双 HTTPS Origin 真实运行 Studio 按钮专项：React/Vue 的编辑期间迟到 401、409、404、CAS 失效和草稿保护均通过，退出码 **0**。日志未附独立 `git rev-parse HEAD`，不能严格 SHA 绑定。PR #94 经本轮明确授权，从 GitHub HEAD `19f86ee6c99632b4c2e1b8ea17c634e083da8855` Squash 合并至 `main@9727acdcf45516661f92a9f094d1158aa2c24651`。

第三十五批第十一小批从新 main 建立 `docs/v0.3-b35-release-transaction-design`，仅增加 [ADR-0069](adr/0069-release-pointer-atomic-publication-design.md) **Proposed**，形成正式发布指针、发布代次 CAS、成功审计事件、事务内授权、回滚限制与双框架 Runtime 安全验收的**候选**契约；同步需求、设计、架构与测试边界。**没有新增 Schema、迁移、发布 ACL、HTTP 写入或设备操作，也没有将 FR-008 标为已完成**。该文档分支的 Windows `docs:check` 与完整 `ready` 尚待维护者执行。

## 2026-11-18 · PR #95 授权合并与第三十五批第十二小批候选

维护者 Windows 原始日志确认 PR #95：文档检查 **87 份**、Vite+ **352 格式文件/206 受检零告警**、Vitest **615/615**、HTTP E2E **55/55**、OIDC Studio 离线安全 **13/13**、React/Vue/Server 类型检查及构建通过，完整 `pnpm run ready` **退出码 0**。GitHub 合并前 HEAD `d5ceea382b92734b408b41d546b9ba93646e9914`，获得维护者本轮明确授权后 Squash 合并至 `main@0bc70202f8d1cced27edd72d49fb1de05c44c58f`。Windows 日志未含本地独立 HEAD，不能严格绑定到该 SHA。

第十二小批从新 main 建立 `docs/v0.3-b35-release-decision-gates`，新增 [发布事务评审决策与验收矩阵](RELEASE_TRANSACTION_REVIEW.md)，把 Proposed ADR-0069 未决项拆分为 R-01～R-08 推荐但未批准的选项、I-01～I-06 不变量和 T-01～T-22 **未来**安全测试。同步需求/架构/SDD/代码索引与验收。此次**未新增** Prisma 迁移、权限、HTTP 写接口、Runtime 发布状态或工业设备操作；Windows `docs:check`、`vp check`、完整 `ready` 尚待实测。ADR-0069 继续 Proposed、FR-008 继续规划中。

## 2026-11-18 · 第三十五批第十三小批：ADR-0069 已获维护者批准

PR #96 的发布事务评审矩阵已完成 Windows 质量验收并经维护者明确授权后合并。随后维护者明确同意 ADR-0069 进入 **Accepted**，并批准 R-01～R-08 推荐基线。

本次批准确定以下架构边界：

- 发布与回滚采用独立工程级 `release:publish` / `release:rollback`，默认拒绝，不从编辑或读取权限自动继承。
- 首次正式发布只能针对事务内重新验证的当前已保存 head，使用 `expectedHeadRevision`、`targetRevision` 和 `expectedReleaseGeneration`。
- 幂等按租户/工程/操作主体/操作类型隔离；同语义重试复用成功结果，异语义冲突。
- 回滚只能指向本工程历史上成功正式发布且仍可验证的不可变版本，并产生新的发布代次。
- Runtime 只认独立发布指针，发布事务提交前不可见，异常时 fail-closed，不回落到编辑 head 或浏览器草稿。
- 成功发布/回滚事件、发布指针和 `releaseGeneration` 必须在同一 PostgreSQL 事务中原子提交。
- 发布前必须重新执行 Tag、数据源、Runtime/资源和工业安全门禁；本 ADR **不授予 PLC/DCS 或其他设备写入权限**。

ADR-0069 Accepted 只完成架构决策，不代表 FR-008 已实现。当前仍没有正式发布/回滚写 API、Prisma 发布模型、Runtime 发布指针加载或工业设备写入能力。后续 B～F 阶段必须分别建立独立 Draft PR，并完成隔离 PostgreSQL、双框架 Runtime、真实 Keycloak/HTTPS 和工业安全专项验收后再进入下一阶段。

当时 PR #97 承载本次 Accepted 决策文档更新并保持 Draft，Assignee 为 `@adui-dev`；该句记录的是本段形成时的状态，不代表当前 PR 状态。

## 2026-11-18 · PR #99 B 阶段 Prisma Client 类型错误修复待复验

维护者在 PR #99 Windows 分支执行 `vp check --fix`，发现 12 项 TypeScript 错误：本地 Prisma Client 仍为旧 Schema 生成物，缺少发布状态/事件 delegate；工程创建 DB 测试新增第五个 Promise 查询后遗漏第五个解构变量，导致 `releaseState` 未声明；发布事件目标版本关系还需补齐 Prisma 反向关系。

PR #99 已最小修复：

- `ScadaProjectVersion.releaseTargetEvents` 反向关系。
- `project-api.db-spec.ts` 五项查询与五个解构变量对应。
- 在 `docs/AI_MISTAKES.md` E-054 与 `docs/VALIDATION.md` 记录防复发及验收边界。

**修复后尚未在 Windows 复验**。下一步必须先执行 `pnpm run db:validate`、`pnpm run db:generate`，再运行 `vp check`；随后进行隔离 PostgreSQL 首次/二次迁移、`test:db`、`test:unit`、文档检查及完整 `ready`。不把旧生成客户端造成的类型错误解释成数据库模型已经迁移成功。

## 2026-11-18 · PR #99 B 阶段迁移与单测失败修复待 Windows 复验

维护者上传的 PR #99 Windows 日志：

- Prisma `db:validate` **0**、`db:generate` **0**，Vite+ **354 格式文件、207 受检文件零告警/错误，退出码 0**。
- 新迁移首次部署 **P3018 / SQLSTATE 42601**，二次部署 **P3009**。
- 日志显示迁移目标是本机开发库 `adui_scada`，**不是** `adui_scada_test`；不能计为隔离 PostgreSQL 验收。
- 真实 DB 测试未配置 `SCADA_TEST_DATABASE_URL`，5 个数据库测试文件按既有安全保护拒绝加载，没有执行用例。
- Vitest **615/616**：唯一失败是工程创建单测 Mock 缺少新增的发布状态 delegate；完整 `ready` 同样退出码 1。
- 文档检查 **88 份通过**。

PR #99 已修复：

- 完整重建正式发布 migration，恢复哈希/生命周期/事件约束，移除重复片段并用单一事务包裹；首条权限 CHECK 做存在性保护。
- 增加迁移 SQL 静态回归。
- 补齐工程创建测试的 `releaseStates.create` Mock、调用顺序及 generation=0 断言。
- 同步 `docs/HARNESS.md` 隔离库流程、`docs/VALIDATION.md` 和 E-055～E-057。

**重要：原 `adui_scada` 数据库中是否已保留首条权限 CHECK 尚未确认。** 暂停对该库的迁移和任何 resolve/删除操作，先做只读检查。修复后的 SQL 尚未在 PostgreSQL 执行，Vitest/ready 也尚未复验。下一步只允许把 `SCADA_DATABASE_URL` 与 `SCADA_TEST_DATABASE_URL` 临时指向本机 `adui_scada_test`，按 `docs/HARNESS.md` 的 `try/finally` 步骤完成首次/二次迁移和数据库测试；随后再根据只读检查结果制定原 `adui_scada` 的恢复方案。
本轮新增 1 项迁移 SQL 静态回归，修复后全量单元测试验收目标为 **618/618**；这是待 Windows 实测目标，不是通过结果。

## 2026-11-18 · PR #99 失败迁移状态已只读确认，修复约束恢复逻辑待验收

维护者 Windows 使用仓库当前 Compose 参数完成 PostgreSQL 只读检查，退出码 0。实际数据库为 `adui_scada`；迁移 `20261118000000_release_state_and_events` 有 started_at、finished_at 与 rolled_back_at 均为空。首条 `scada_project_grants_permission_check` 已持久化，但仍只允许原三项工程/版本权限；发布事件表和发布状态表均不存在。

因此原失败迁移留下了部分 DDL，不能称为整体回滚。PR #99 已将迁移开头改为在事务内先删除同名旧 CHECK，再按五项权限重建，并增加静态测试防止只按约束名称存在性而跳过旧定义（E-059）。**开发库尚未执行任何恢复写入**。

下一步：先在独立 `adui_scada_test` 验收修复迁移首次/二次部署、状态及数据库测试；对现有 `adui_scada` 完成可恢复备份并取得维护者明确授权后，才执行 `migrate resolve --rolled-back` 和修复迁移重试。修复后的 Windows `vp check`、`test:unit`、`test:db`、`ready` 均待复验。另：本轮对话上传的根 `.env` 含有凭据类配置，应按已披露凭据受控轮换，具体见安全提醒；不得将值写入仓库文档。

## 2026-11-18 · PR #99 Windows 代码质量复验通过，隔离 PostgreSQL 验收待执行

维护者提供的最新 Windows 日志：

- `pnpm run db:validate`：Prisma Schema valid，退出码 0。
- `pnpm run db:generate`：Prisma Client 7.10.1 生成成功，退出码 0。
- `vp check`：354 个文件格式正确，207 个受检文件零警告、Lint/TypeScript 错误，退出码 0。
- `pnpm run test:unit`：51/51 文件、**618/618** 项通过，退出码 0。
- `pnpm run docs:check`：88 份 Markdown 通过，退出码 0。

本轮单测已覆盖发布 Schema SQL 静态完整性、失败迁移旧权限 CHECK 替换和新工程 generation=0 状态 Mock；此前 615/616 的唯一失败已关闭。日志未提供本机 `git rev-parse HEAD`，不作 GitHub HEAD 严格绑定。

**尚未完成**：本机隔离 `adui_scada_test` 的首次/二次迁移、`migrate status`、真实 PostgreSQL `test:db` 和完整 `pnpm run ready`。现有开发库 `adui_scada` 的部分失败迁移已只读确认，仍保留旧三项权限 CHECK；未经隔离库验收、可恢复备份及维护者明确授权，不执行 `migrate resolve --rolled-back` 或任何开发库恢复写入。PR #99 继续 Draft，Assignee `@adui-dev`。

## 2026-11-19 · PR #99 隔离数据库状态已确认，待执行正式发布迁移

维护者 Windows 已确认 `adui_scada_test` 存在，`docs:check` 88 份通过，退出码 0。隔离库 `db:migrate:status` 成功连接本机 `127.0.0.1:15432/adui_scada_test`，报告 5 条已发现迁移及唯一待执行项 `20261118000000_release_state_and_events`，未报告 failed migration / P3009；该状态命令在当前 Prisma CLI 下返回退出码 1，PowerShell `finally` 已恢复原环境变量，且本次没有执行迁移写入。

这表示隔离库处于正常待部署状态，不是迁移失败。E-060 已记录退出码误判，`docs/HARNESS.md` 已修正。下一步在确认 PR 分支 HEAD 后，直接在隔离库执行首次 `db:migrate:deploy`、二次部署、部署后 `migrate status` 和 `test:db`；之后执行完整 `ready`。原开发库 `adui_scada` 的部分失败迁移仍不做恢复，等待隔离库验收、可恢复备份和维护者明确授权。

## 2026-11-19 · PR #99 隔离迁移通过，数据库测试清理逻辑已修复待复验

维护者 Windows 在本机隔离 PostgreSQL `adui_scada_test` 上实测：

- 首次 `db:migrate:deploy` 成功应用正式发布迁移，退出码 0。
- 二次部署提示无待执行迁移，退出码 0。
- `db:migrate:status` 提示 Database schema is up to date，退出码 0。
- `test:db`：4/5 文件、30/41 项通过；双 Cookie HTTP 数据库测试 11 项失败，均因 fixture finally 删除工程前未删除新建的发布状态行，触发 `scada_project_release_state_project_fkey` RESTRICT。

PR #99 已修复三个真实 PostgreSQL 测试文件的 teardown 顺序：先删发布状态，再删发布事件，再删审计、版本、授权和工程；并在 HARNESS / VALIDATION / AI_MISTAKES E-061 记录。生产外键、迁移 SQL 与业务代码均未修改。

**待 Windows 复验**：修复后的 `pnpm run test:db`、最新 `docs:check` 和完整 `pnpm run ready`。原开发库 `adui_scada` 的失败迁移仍不恢复，直到隔离验收、可恢复备份和维护者明确授权。

## 2026-11-19 · 第三十五批 B 阶段正式发布 Schema 验收通过

维护者 Windows 已完成 PR #99 对应候选代码的隔离 PostgreSQL 专项与完整质量链：

- 隔离库 `adui_scada_test`：正式发布迁移首次部署成功、二次部署无待执行项、部署后 `migrate status` up to date，均退出码 0。
- `pnpm run test:db`：5/5 文件、41/41 项通过；双 Cookie HTTP CAS 11/11、工程版本 12/12、工程 API 7/7、OIDC Schema 6/6、发布 Schema 5/5。
- `pnpm run ready`：最终退出码 0；包括 618/618 单测、55/55 HTTP E2E、354 文件格式正确、207 受检文件零警告/错误、88 份文档检查、React/Vue/Server 类型检查及三端构建。

此前新增发布状态 RESTRICT 外键导致的 11 项 DB 测试清理失败已通过调整测试夹具依赖顺序修复；没有放宽或删除生产外键，没有修改已应用迁移。

**仍未完成**：维护者日志没有提供 `git rev-parse HEAD`，所以实测结果不能严格绑定到当前 GitHub SHA；本次文档同步后需再运行 `docs:check`。原开发库 `adui_scada` 的历史失败迁移仍未恢复，必须先备份并取得维护者明确授权。正式发布/回滚 API、Runtime 发布指针切换、CAS/幂等业务逻辑、双人审批和工业设备写入仍未开放。

当时 PR #99 继续保持 Open / Draft，Assignee 为 `@adui-dev`；当时 PR #97 仍为 Open / Draft，需先完成 Accepted 决策文档验收与合并。该记录是 PR #97 合并前的历史状态。

## 2026-11-19 · PR #97 合并与 PR #99 分支同步

PR #97 已完成维护者 Windows 文档验收后 Squash 合并至 `main`，合并提交为 `8a622f8766856069065ee7d5cbadeb826646e676`。该提交正式将 ADR-0069 Accepted 决策、R-01～R-08 批准基线及对应文档同步纳入主线。

PR #99 已从原功能分支 `c38de5ca38cc619a1128a84b63eca3523f42c9d7` 合流最新 `main`。本次只合并 PR #97 的十份文档变更；PR #99 原有 Prisma Schema、迁移 SQL、权限实现和测试源码保持不变。该同步不执行任何数据库命令，也不触碰原开发库 `adui_scada`。

PR #97 的 Windows `docs:check` 为 89 份 Markdown、退出码 0；该终端记录没有同时提供本地 HEAD，因此不声称其结果严格绑定到 PR #99 同步后的 HEAD。PR #99 同步后仍须在 Windows 最新 HEAD 执行 `vp check` 与 `pnpm run docs:check`；此前 618/618 单测、41/41 隔离 PostgreSQL 测试、55/55 HTTP E2E 和完整 `ready=0` 对应的代码未被本次文档合流修改，但本次同步本身不构成重新执行这些测试的证据。

PR #99 继续保持 Open / Draft，Assignee 为 `@adui-dev`。原开发库 `adui_scada` 的失败迁移仍冻结；恢复操作必须等待可恢复备份和维护者单独明确授权。

## 2026-11-19 · PR #99 发布状态复合引用完整性修复（E-062）

PR #99 分支同步 PR #97 后的静态评审发现，原发布状态 lastReleaseEventId 仅以全局 UUID 引用发布事件，没有在数据库级绑定租户、工程、发布代次、目标修订和摘要；发布状态及事件的版本引用也未把 SHA-256 与不可变版本联合约束。该问题在正式发布 API 尚未实现时发现，没有真实跨工程发布写入事故证据。

已在 PR #99 新增增量迁移 20261119000000_release_state_event_integrity，不修改已应用的 20261118000000_release_state_and_events。新迁移为工程版本建立摘要复合唯一键，将发布事件来源/目标版本、发布状态目标版本与最后发布事件全部改为租户/工程/修订/摘要/代次复合外键；Prisma Schema、静态迁移测试和隔离 PostgreSQL 负向测试同步更新。目标是让 PostgreSQL 直接拒绝跨工程事件引用、代次不匹配和摘要不匹配。

新增 Windows 验收目标：单测 **620/620**、隔离 PostgreSQL **42/42**，另需新迁移首次/二次部署、status、vp check、docs:check 和完整 ready 实测。此前 618/618、41/41 和完整 ready=0 属于本次完整性修复之前的代码，不得作为新迁移验收结果。

原开发库 adui_scada 的失败迁移仍冻结；本次新增迁移只允许先在隔离 adui_scada_test 验收。PR #99 继续保持 Open / Draft，Assignee 为 @adui-dev，未获得合并授权。

## 2026-11-19 · PR #99 Prisma Schema 关联属性语法修复（E-063）

维护者 Windows 在最新候选执行 db:validate 时，Prisma 7.10.1 对 releasedVersion、lastReleaseEvent、fromVersion、toVersion 四个字段报告 P1012；根因是将字段级 @relation(...) 属性拆成多行，Prisma Schema 解析器不接受这种字段声明形式。db:generate 同样失败；test:unit 在 Vitest 启动前执行 db:generate，因此本次没有进入单元测试。

已在 PR #99 将四个完整 @relation 属性恢复为单行，并在 prisma-schema-comments.spec.ts 增加静态回归，防止再次拆行。保留关系名称、复合字段、引用字段和删除/更新行为；没有修改两条迁移 SQL、数据库或业务权限代码。

维护者随后在 HEAD e02e48e4ae46fb0e02ab6ee3ab3b21872d58134f 重新执行 db:validate 与 db:generate：E-063 的 28 条字段解析错误已消失，但出现 lastReleaseEvent 一对一复合字段不唯一的第二条 P1012（E-064）；test:unit 在 Prisma Client 生成阶段中止，Vitest 未启动。同期 vp check 355 个格式文件、207 个受检文件零警告/错误，docs:check 89 份通过。这些是 E-064 修复前结果。

## 2026-11-19 · PR #99 Prisma 一对一发布事件关系修复（E-064）

维护者 Windows 在 HEAD e02e48e4ae46fb0e02ab6ee3ab3b21872d58134f 重新执行 Prisma 检查时，E-063 的字段多行解析错误已消失；Prisma 7.10.1 随后报告 lastReleaseEvent 一对一关系的六个关联字段没有匹配唯一约束。db:generate 同样失败，test:unit 在 Vitest 启动前因 Prisma Client 生成失败而中止。vp check 355/207 零警告错误、docs:check 89 份通过。

根因是复合关系字段包含 releasedRevision、releasedContentHash、lastReleaseEventId 三个可空字段；Prisma @@unique 要求全部组合字段必填，不能通过修改未发布状态语义解决。

已将 Prisma ORM 导航关系改为使用已有唯一 lastReleaseEventId -> eventId 建立一对一；数据库层第二条迁移中的六字段复合外键保持不变，继续校验租户、工程、代次、目标修订、摘要与事件 UUID。没有新增或修改迁移 SQL，也没有执行数据库写入。静态回归同步检查 ORM 单字段关系与 SQL 六字段约束。

维护者随后完成 Windows 验收：Prisma Client 7.10.1 生成成功、单测 620/620、Vite+ 355 文件/207 受检零警告错误、完整 ready 退出码 0；隔离 PostgreSQL 第二条迁移首次/二次部署、status 与 test:db 42/42 均通过。E-064 已关闭；原开发库 adui_scada 的失败迁移继续冻结。

## 2026-11-19 · PR #99 复合外键静态断言误报修复（E-065，后续验收通过）

维护者 Windows 复验确认 E-063/E-064 的 Prisma P1012 已解除：`db:validate`、`db:generate` 均退出码 0；`vp check` 355/207 零警告错误、`docs:check` 89 份通过。Vitest 已实际运行，共 **619/620** 项通过；唯一失败项为 `prisma-schema-comments.spec.ts` 中六字段复合外键的单行字符串 `toContain` 与原 SQL 多行排版不一致，`test:unit` 退出码 1。

已最小修复静态测试：仅忽略外键 DDL 排版空白，同时完整核验约束名、六列外键字段、六列被引用字段、删除/更新规则，去除重复断言；不修改迁移、Prisma Schema、PostgreSQL 或生产逻辑。随后 Windows 实测 620/620 单测、vp check、docs:check 与完整 ready 通过；第二条迁移首次/二次部署、status 和真实 PostgreSQL test:db 42/42 也通过。用户日志未附本地 HEAD SHA，因此只记录实测内容，不虚构提交绑定。

PR #99 保持 Open/Draft，指派 `@adui-dev`，不合并；原开发库 `adui_scada` 失败迁移保持冻结。

## 2026-11-19 · PR #99 E-065 修复后完整质量链与真实数据库验收通过

维护者 Windows 最新日志确认：

- `pnpm run test:unit`：51/51 文件、620/620 项通过，退出码 0。
- `vp check`：355 个文件格式正确、207 个受检文件零警告/Lint/类型错误，退出码 0。
- `pnpm run docs:check`：89 个 Markdown 文件通过，退出码 0。
- 完整 `pnpm run ready`：退出码 0；依赖、共享配置、环境、中文文案、Prisma Client 7.10.1、React/Vue/Server 类型检查、620 项单测、SSE/OIDC/Docker/浏览器配置专项、NestJS HTTP E2E 55/55、文档和 React/Vue/NestJS 构建全部通过。

这证明 E-063 的 Prisma Schema 解析问题、E-064 的一对一关系语义问题和 E-065 的多行 SQL 静态断言问题均已从当前测试执行路径中排除。维护者日志没有提供本地 `git rev-parse HEAD`，因此不声称这组结果已严格绑定某个提交 SHA；远端分支在本轮数据库测试记录时为 `d217dde085a5654d8dfe4cc01ef3756ab338466e`，该提交只调整三份文档格式，不修改业务代码或迁移。

**真实 PostgreSQL 验收已完成**：第二条迁移 `20261119000000_release_state_event_integrity` 首次部署、二次部署、status 均退出码 0；`pnpm run test:db` 5/5 文件、42/42 项通过。旧 41/41 是第一条迁移验收，不再作为本轮最终结果。

原开发库 `adui_scada` 的部分失败迁移继续冻结，未获得可恢复备份和维护者单独明确授权前，不执行任何恢复写操作。PR #99 保持 Open / Draft，Assignee `@adui-dev`，尚未授权合并。

## 2026-11-19 · PR #99 第三十五批 B 阶段最终验收通过

维护者 Windows 已完成本批工程质量链与真实 PostgreSQL 专项：

- `pnpm run test:unit`：51/51 文件、620/620 项通过，退出码 0。
- `vp check`：355 个文件格式正确、207 个受检文件零警告/Lint/类型错误，退出码 0。
- `pnpm run docs:check`：89 个 Markdown 文件通过，退出码 0。
- 完整 `pnpm run ready`：最终退出码 0；Prisma Client 7.10.1、React/Vue/Server 类型检查、620 项单测、SSE/OIDC/Docker/浏览器专项、HTTP E2E 55/55、文档及 React/Vue/NestJS 构建均完成。
- 隔离数据库 `adui_scada_test`：第二条迁移 `20261119000000_release_state_event_integrity` 首次部署成功，二次部署无待执行迁移，`migrate status` up to date，均退出码 0。
- `pnpm run test:db`：5/5 文件、42/42 项通过，退出码 0；其中发布 Schema 6/6，真实 PostgreSQL 验证复合外键拒绝跨工程、错误代次和错误摘要，并接受正确引用。

E-063、E-064、E-065 的 Prisma Schema 解析、一对一关系唯一性和多行 SQL 静态断言问题均已关闭。日志中出现的“数据库工程版本元数据与快照不一致”TypeError 属于主动篡改随机测试租户摘要的预期负向 HTTP 500，相关测试通过，不是数据库专项失败。

本次 Windows 终端日志未包含 `git rev-parse HEAD`。GitHub 分支在测试记录时已存在 `d217dde085a5654d8dfe4cc01ef3756ab338466e` 文档格式提交（仅三份文档各移除一行空白，不涉及业务代码或迁移），但不伪称终端输出提供了该 SHA。

原开发库 `adui_scada` 的历史失败迁移继续冻结；本轮迁移与测试只针对隔离 `adui_scada_test`。恢复开发库仍须可恢复备份及维护者单独明确授权。正式发布 API/回滚 API、Runtime 发布指针切换、发布事务 CAS/幂等业务逻辑、双人审批和工业设备写入仍未实现或开放。PR #99 保持 Open / Draft，Assignee 为 `@adui-dev`，尚未获得合并授权。

## 2026-11-19 · 第三十五批 C1 发布事务 Mock 警告修复候选（E-066）

维护者 Windows 首次 `vp check --fix` 在 `apps/server/src/projects/prisma-project-release-store.spec.ts` 报告 7 处缺少 Mock 类型参数及 1 处 unbound-method 警告。候选提交 `6bc35e269b4f7c6099fa1c8da9933263cad3f0a5` 已为所有 Mock 补充显式签名，并把安全门禁 spy 作为独立 `gateAssertReady` 引用。

GitHub 源码回读静态核对确认未泛型化的 `vi.fn()` 数量为 0，unbound-method 的旧断言已消失。**Windows 修复后 vp check、单测、docs:check 和完整 ready 尚待执行**，不得将静态检查视为通过。当前 C1 仍为候选，不合并、不启用生产发布；默认工业安全门禁保持 fail-closed。

## 2026-11-19 · 第三十五批 C1 请求校验单测断言修复候选（E-067）

维护者 Windows 已确认：`vp check` 359 个文件格式正确、211 个受检文件零警告/错误，退出码 0；`test:unit` 632/633 项通过，唯一失败是发布仓储无效输入测试把目标修订不匹配的专属错误误判为失败；`docs:check` 89 份通过，退出码 0。

根因是多个不同校验分支共用宽泛错误正则。候选修复为每类非法输入单独声明预期错误，保留“不得开启数据库事务”断言，不修改生产校验。修复后的 Windows 定向测试、全量单测及完整工程质量链待维护者复验；PR #100 继续保持 Open/Draft，未授权合并。

## 2026-11-19 · 第三十五批 C1 发布事务单元阶段验收通过

维护者 Windows 最新日志确认：

- 发布事务定向测试：13/13 通过，退出码 0。
- `vp check`：359 个文件格式正确，211 个受检文件零警告/Lint/TypeScript 错误，退出码 0。
- `pnpm run test:unit`：52/52 文件、633/633 项通过，退出码 0；Prisma Client 7.10.1 生成成功。
- `pnpm run docs:check`：89 个 Markdown 文件通过，退出码 0。
- E-066（Mock 类型与 unbound-method 警告）和 E-067（无效输入测试错误断言）已关闭。

维护者日志未附本地 `git rev-parse HEAD`，不声称本轮结果严格绑定本地 SHA；GitHub PR #100 当前远端候选 HEAD 为 `7c619941f486b639298e4015d6538b995919d8c5`。

C1 当前已通过静态检查、发布事务单测和全量单测；真实 PostgreSQL `test:db`、完整 HTTP E2E/`ready` 仍待维护者验收。当前生产发布安全门禁固定 fail-closed；没有开放 Runtime 发布态、回滚、双人审批、生产发布或工业设备写入。PR #100 继续 Open/Draft，Assignee 为 `@adui-dev`，未经新的明确授权不得合并。

## 2026-11-19 · 第三十五批 C1 PostgreSQL 首次验收因隔离 URL 未设置而中止（E-068）

维护者 Windows 本轮 `docs:check` 89 份 Markdown 通过、`vp check` 359 个文件格式正确且 211 个受检文件零警告/错误，均退出码 0。`pnpm run test:db` 的 Core 构建和 Prisma Client 7.10.1 生成成功，但六个数据库测试 Suite 因当前 PowerShell 未设置 `SCADA_TEST_DATABASE_URL`，在模块加载阶段全部 fail-closed，0 个测试用例执行，退出码 1。没有证据显示 PostgreSQL 连接或数据库写入发生。

根因是助手只提醒参考 `docs/HARNESS.md`，没有给出可直接复制的环境包装命令，重复了历史 E-057 类错误。已在 `docs/HARNESS.md` 新增 C1 专用 `try/finally` 脚本：从根 `.env` 推导本机 `adui_scada_test`，同时设置 `SCADA_DATABASE_URL` / `SCADA_TEST_DATABASE_URL`，只运行 `pnpm run test:db`，最后恢复环境变量。C1 不新增迁移，不执行迁移部署。

**C1 真实 PostgreSQL 验收仍待重跑**；文档更新后的 `docs:check` / `vp check` 也待维护者复验。PR #100 保持 Open/Draft，Assignee `@adui-dev`；生产发布安全门禁继续 fail-closed，原开发库 `adui_scada` 失败迁移继续冻结。

## 2026-11-19 · C1 真实 PostgreSQL 测试模块 DI 修复，等待复验

维护者 Windows 在正确设置隔离数据库环境后，C1 数据库专项已真实执行：OIDC Schema 6/6、工程版本 12/12、工程 API 7/7、发布 Schema 6/6、正式发布事务 10/10 通过；双 Cookie HTTP Suite 因手工 NestJS TestingModule 漏注册 `PrismaProjectReleaseStore` 及其 `ProjectReleaseSafetyGate` 依赖，在模块编译阶段失败，11 项跳过。汇总 5/6 文件、41 项通过、11 项 skipped、1 个 Suite 初始化失败，退出码 1。

PR #100 已提交最小测试夹具修复 `055e2115174fba27cc745f2277e251b94ab4eb74`：双 Cookie 测试模块补齐真实发布仓储和默认 fail-closed 安全门禁 Provider；未修改生产代码、数据库或迁移。修复后 PostgreSQL 定向/全量测试、`vp check` 和完整 `ready` 尚待维护者 Windows 复验。PR #100 保持 Open/Draft，Assignee `@adui-dev`；生产发布门禁继续 fail-closed，原开发库 `adui_scada` 的历史失败迁移继续冻结。

## 2026-11-19 · 第三十五批 C1 最终验收通过，PR #100 已合并

PR #100 已 Squash 合并至 `main`，合并提交 `8db55e4b1bb97d69c08dc9238eb61f76071b7e72`。维护者 Windows 在合并前验收 HEAD `f576cacaadd2376f8e75d5270482ac9a356f81ed` 完成：

- 真实隔离 PostgreSQL：6/6 文件、52/52 用例通过；双 Cookie HTTP CAS 11/11，正式发布事务 10/10，发布 Schema 6/6。
- 单元测试：52/52 文件、633/633 用例通过。
- `vp check`：359 个文件格式正确、211 个受检文件零警告/Lint/TypeScript 错误。
- `docs:check`：89 个 Markdown 文件通过。
- SSE 客户端 8/8、故障代理 4/4、NestJS HTTP E2E 59/59。
- React、Vue、NestJS 类型检查与构建完成；完整 `pnpm run ready` 退出码 0。

E-068（数据库测试隔离 URL 指引遗漏）和 E-069（双 Cookie 测试模块缺少发布仓储 Provider）已由后续真实 Windows 复验关闭。PR #100 Assignee 已核对为 `@adui-dev`。

**当前实际能力边界**：B 阶段发布状态/事件 Schema 已合并；C1 已实现正式发布事务，但生产 `ProjectReleaseSafetyGate` 仍固定 fail-closed 并返回 503，不能真实发布成功。D1 候选新增独立 `release:read` ACL、当前发布指针只读接口和不可变快照校验；尚待隔离 PostgreSQL、Windows 质量链与真实 OIDC/HTTPS 验收。共享 Runtime Core、SSE 实时 Tag 质量、React/Vue Runtime UI、回滚事务、双人审批和生产安全评审尚未交付。原开发库 `adui_scada` 的历史失败迁移继续冻结。

**下一阶段准入**：`release:read` 已获批准，D1 服务端读取能力进入候选实现。权限默认拒绝，不继承 `project:read`、`version:read` 或其他权限；工程创建时不自动授予。当前候选接口为 `GET /api/v1/projects/:projectId/releases/current`，不读取 `head_revision`，只从独立发布指针加载快照。D1 验收后再继续共享 Runtime Core 和 React/Vue 对等接入。

## 2026-11-19 · 第三十五批 D1 服务端只读发布读取候选

候选分支 `codex/b35-d1-release-read-runtime` 从 PR #101 合并后的 main 开始，完成以下最小实现：

- `ProjectAccessAction` 新增独立 `release:read`；默认拒绝，不加入 `OWNER_PERMISSIONS`，不从工程/历史版本/发布写权限继承。
- 新增增量迁移 `20261119180000_release_read_permission`，只扩展工程授权表权限 CHECK 白名单并更新权限列中文注释，不修改已有授权记录。
- 新增 `GET /api/v1/projects/:projectId/releases/current`，返回 `UNRELEASED` 或 `RELEASED`；已发布响应包含事件元数据和经 SHA-256 校验的不可变快照。
- 仓储在同一事务内锁定工程身份、会话/主体、ACL、发布状态、版本和最后事件；工程锁只选择 `project_id`，不读取编辑 `head_revision`。
- 新增权限单测、仓储完整性单测、HTTP E2E 和隔离 PostgreSQL 事务/跨租户/篡改快照测试。

**验收状态**：代码与文档已提交至候选分支，按独立 Draft PR 交付并指派 `@adui-dev`；GitHub 实际 PR/Assignee/HEAD 状态以创建后核验为准。真实 PostgreSQL 迁移/测试、Windows `vp check`、单测、HTTP E2E、`docs:check` 和完整 `ready` 尚未执行。未验收前不合并、不部署；生产发布门禁保持 fail-closed。

## 2026-11-20 · 第三十五批 D1 PostgreSQL 专项已通过，PR #102 仍待完整质量验收

维护者 Windows 已使用限定到 `127.0.0.1:15432/adui_scada_test` 的 PowerShell `try/finally` 流程完成 D1 权限迁移：Prisma 识别 7 条迁移，成功应用 `20261119180000_release_read_permission`；二次部署无待执行迁移，`migrate status` up to date。真实 `test:db` 为 **6/6 文件、57/57 项通过**，发布事务 **15/15**、发布 Schema **6/6**；测试结束后环境变量恢复。新 5 项 D1 数据库场景（授权隔离、未发布、仅发布读取权限、跨租户同名工程、快照篡改拒绝）均通过。

两段 NestJS 异常栈是随机测试数据被主动篡改时的预期 fail-closed 用例，测试套件并未失败。此前未限定数据库时发生的 P3009 目标是**冻结开发库** `adui_scada`，另一次未设置 `SCADA_TEST_DATABASE_URL` 的 `test:db` 在加载阶段中止且未运行测试；不得误记为 D1 代码缺陷，也不得操作该开发库的历史迁移。

PR #102 当前为独立 Draft，已指派 `@adui-dev`，生产发布安全门禁继续 fail-closed；没有生产发布、回滚、设备写入或 Runtime React/Vue UI。用户实测日志不含 `git rev-parse HEAD`，因此不能声称 57 项测试严格绑定到远程格式整理后 HEAD `45eb631f452f10aeffa0dbe30a8485afc37864aa`。完成该 HEAD 的 `vp check`、`docs:check` 和完整 `pnpm run ready` 后，方可提请最终合并核验；尚未获得本 PR 合并授权。

## 2026-11-20 · PR #102 D1 已合并；第三十五批 D2a 共享发布 Runtime 候选

PR #102 在维护者明确授权后 Squash 合并至 `main`，合并提交 `7056a4bd1347cdbc9741e2aebdfa96e19bd347bc`；GitHub 验证合并提交与 `main` HEAD 一致，原 PR Assignee `@adui-dev`。维护者 Windows 隔离 PostgreSQL 已完成 7 条迁移、57/57 用例；另提供完整质量链：`vp check` 359/211 零告警、`docs:check` 89 份、单测 639/639、服务端 E2E 62/62、React/Vue/Server 构建完成、`pnpm run ready` 退出码 0。用户日志未附本地 SHA，按实际记录表述。

D2a 独立候选分支 `feat/b35-d2-published-runtime-core` 从上述 main 合并提交建立。候选新增：

- Core `parsePublishedRelease`：发布指针/事件/快照内容摘要一致性；禁止附加编辑字段。
- API Client `readCurrentRelease`：固定同源只读 BFF GET、`no-store`、AbortSignal、大小限制及受控拒绝。
- Runtime `PublishedRuntime`：未发布、已验证、离线、授权拒绝及异常独立状态；新旧请求隔离、撤权清空、代次回退拒绝；所有状态 Tag 质量固定 `UNAVAILABLE`。
- Core/API Client/Runtime 三处增加自动化单测用例；不修改 React/Vue 页面、不改 NestJS、数据库、生产发布安全门禁或设备写入边界。

D2a 代码与文档**尚未在 Windows 实测**；需 Draft PR 绑定 Assignee `@adui-dev`，等待全量质量检查，不合并。D2a 不是正式生产运行能力；共享 Runtime/UI 接入、真实 Tag、回滚、工业安全评审分批进行。

## 2026-11-20 · 第三十五批 D2a 已合并，D2b 发布刷新候选开发中

维护者明确授权合并 PR #103；GitHub 已完成 Squash Merge，合并提交和 `main` HEAD 均为 `5f45bacbc90dd841dfb8b1992605d4652464361a`。维护者 Windows D2a 质量链：`vp check` 364 个格式文件与 216 个受检代码文件零警告错误；单测 55/55 文件、662/662 用例；服务端 E2E 62/62；文档 89 份；React/Vue/Server 构建通过；完整 `pnpm run ready` 退出码 0。用户日志未提供 `git rev-parse HEAD`，不宣称严格关联提交 SHA。

D2b 独立候选分支 `feat/b35-d2b-release-pointer-refresh` 从上述 main 建立；本小批新增共享 Runtime 发布指针自动刷新控制器，不依赖框架 UI 或真实现场数据。支持手动启动/停止、外部可见性驱动、串行定时刷新、离线退避、读取超时、撤权和校验异常默认停止轮询、发布代次单调保护、版本切换与合法回滚读取。隐藏时清空正文但保持同会话发布水位；登出/切工程停止时清除全部状态。所有 Tag 质量仍 `UNAVAILABLE`，生产发布门禁保持 fail-closed。

**D2b 验收状态：候选源码及测试已提交到分支，未在维护者 Windows 环境执行 Vite+、单元测试、构建或完整 ready。** 当前工作不包括 React/Vue UI、真实 TLS/OIDC 双框架浏览器验证、工业网关或设备写入。待独立 Draft PR 与维护者实测，不得未经批准合并。

## 2026-11-20 · PR #104 已合并，D3/D4 双框架已发布运行候选开发中

维护者明确同意合并 PR #104，GitHub Squash 合并提交 `95c1c0e4b3423ba9acfcf425f3b82de304f04633` 且与 main HEAD 一致。维护者 Windows 的 D2b 日志：`vp check` 366 文件 / 218 受检零警告，`test:unit` 56/56 文件 / 677/677 用例，新增刷新专项 15/15，服务端 HTTP E2E 62/62，文档 89 份，React/Vue/NestJS 构建成功，完整 `pnpm run ready` 退出码 0。本次终端日志未附本地 SHA，不宣称严格绑定。

D3/D4 候选从 D2b 合并后的 main 建立独立功能分支，同步向两端增加明确标识的“已发布运行”只读入口，原 Demo Runtime 和 Studio 入口不变。双端均复用同一个 `release:read` API Client 与 PublishedRuntimeRefresher 逻辑；静态 SVG 传入空 Tag 列表、显示不可用质量和缺失值占位说明。用户显式选择工程 ID，不使用 project:read 列表权限。页面隐藏、卸载及登出后的状态保护仍需真实浏览器专项覆盖。

**当前候选源码/文档尚未在维护者 Windows 上通过 `vp check`、`test:unit`、`docs:check` 或完整 `ready`。** 生产发布安全门禁继续拒绝真实发布；回滚与真实现场 Tag/工业设备写入未开放。D3/D4 后续还需真实 Keycloak/HTTPS 双端浏览器权限、刷新、撤权和故障恢复专项验收。

## 2026-11-20 · PR #105 已合并，第三十五批 D5a 真实发布只读拒绝专项候选

维护者确认并同意合并 PR #105；GitHub 验证当前 PR 为 Merged，合并 SHA `637ebbce3191c998b3264733645da947a3739e9f`，main HEAD 相同。此前 Windows D3/D4 完整离线质量链：`vp check` 370/222 零告警、单测 680/680、HTTP E2E 62/62、`docs:check` 89 份、React/Vue/NestJS 构建完成、`pnpm run ready` 退出码 0；原日志不含 git SHA。

D5a 候选分支 `test/b35-d5a-published-runtime-oidc-readonly` 新增真实 HTTPS 双框架已发布运行只读拒绝测试脚本及 10 项安全门禁 cases；复用现有 Keycloak 同一主体验证、隔离 CDP 浏览器、同源 fetch 边界。自动 cases 加入 `ready`，真实浏览器脚本需维护者在本机可信 OIDC Lab 手动登录后单独执行。测试随机不存在工程，只断言两个框架无权限时 404 安全拒绝和零快照/零写入。

**尚未实测 D5a；不允许提前合并。** 本阶段没有生产正式发布、真实 `release:read` 授权、动态 Tag、PLC/DCS 写入，也不能证明已授权发布/撤权/断网等后续 D5b 场景通过。

## 2026-11-20 · D5a 离线质量链通过，真实浏览器等待函数误报登录失败

维护者 Windows 已验证 D5a 门禁 10/10、`vp check` 372/224 零告警、`docs:check` 89 份、单测 680/680、NestJS HTTP E2E 62/62，完整 `ready` 退出码 0；未提供本机 HEAD SHA。真实 Keycloak/HTTPS D5a 浏览器运行在人工登录成功后显示“真实登录失败”、退出码 1，不能将此误报记录为真实登录失败或专项通过。

通过当前 PR #106 源码确认 E-071：`waitForState` 错误引用 `run()` 局部 `browser` 并吞掉 `ReferenceError`。修复候选在原 Draft 分支最小修改等待逻辑与 Node 回归测试，不涉及 React/Vue 正式业务、NestJS、Prisma、发布授权或任何设备写入。修复后的 Windows `ready` 与真实双框架 OIDC 浏览器专项均待复验；D5b 未开始。

## 2026-11-20 · D5a 阶段诊断候选（E-072，尚未实测）

维护者 Windows 在 HEAD `e12599a94c0c11f97e95a26ff978281812ee39ac` 完成 D5a 离线门禁 12/12、`vp check` 372/224 零告警、`docs:check` 89 份、单测 680/680、HTTP E2E 62/62 和完整 `ready` 退出码 0。交互式 Keycloak/HTTPS 浏览器专项在人工登录成功后仅返回脱敏通用错误、退出码 1；真实失败步骤尚不明确。

D5a Draft PR #106 增补固定阶段的安全诊断、导航 DOM 就绪等待及两项 Node 回归，保留失败后销毁隔离浏览器 Profile，不放宽同主体、GET 404、零工程写入与隐藏敏感数据规则。新提交的 Windows 质量链和真实浏览器尚待执行；D5b 未开始。

## 2026-11-20 · PR #106 D5a 已合并；第三十五批 D5b1 真实授权只读候选

D5a Windows HEAD `1b7eaab6e4637361e4c84d316902a62cd6f09d9a` 已通过 14/14 Node 门禁、`vp check` 372/224 零告警、`docs:check` 89 份、680/680 单测、62/62 HTTP E2E 和完整 `ready` 退出码 0。React/Vue 真实 Keycloak/HTTPS 双框架无授权 404 拒绝专项也退出码 0。维护者明确授权合并 PR #106；已 Squash 合并至 `main`，提交 `fede2b649c4c6d6ca0ffcc79ee3b56ccef9d932a` 且 main HEAD 一致。

D5b1 独立候选 `test/b35-d5b1-published-runtime-authorized-readonly` 继续验证真实 `release:read` 授权下两端 `UNRELEASED/RELEASED` 状态、同源 GET、状态摘要与静态 SVG 的一致性。新脚本**只读**、必须手动输入已预置的隔离工程 ID，不自动创建工程/权限/发布记录；生产 `ProjectReleaseSafetyGate` 仍 fail-closed，真实 `RELEASED` 验收需要另行合法预置隔离快照，绝不能临时开启发布门禁。候选待 Windows 全量 `ready`、真实授权浏览器和预置数据验收，不提前合并；ACL 撤销、离线和页面恢复仍留在后续 D5b 子批次。

## 2026-11-20 · D5b1 真实授权读取失败复核（E-073，待 Windows 复验）

维护者 Windows D5b1 门禁 **7/7**、`vp check` **374/226** 零错误告警、`docs:check` **89**、完整 `ready` **680/680 单测、62/62 HTTP E2E** 且退出码 **0**。真实 Keycloak/HTTPS 在 React 已登录并通过页面输入后，使用文档的格式示例工程 ID 时，于发布读取阶段收到“异常已脱敏”、退出码 **1**；尚无证据证明该工程真实存在或已授予当前主体独立 `release:read`，也未观测实际 HTTP 状态，不能把失败误记为 Keycloak 故障或已授权验收成功。

PR #107 D5b1 E-073 候选将 `denied/offline/error` 纳入状态等待终态，依据受控单次 GET 的 HTTP 状态分类 404/401/403/非 200 与客户端状态不符，仍全部 fail-closed，新增 3 项 Node 门禁；文档改为人工输入已预置工程，不再使用可复制的示例 UUID。**修复后的 Windows 质量链和真实授权双框架尚未实测，PR 保持 Draft；RELEASED 不能绕过生产默认拒绝门禁造数据。**

## 2026-11-20 · D5b1 本机专用 UNRELEASED 夹具准备候选（PR #107）

维护者在 Docker 原开发库 `adui_scada` 成功恢复 7 条 Prisma 迁移，未解决迁移 0，39 原工程、168 ACL、39 未发布状态及 0 发布事件保留；明确批准仅对本机一个新专用工程及 `lab-engineer` 的独立 `release:read` 进行准备。本批新增只读默认的 Lab 工具和单独的 `--apply --confirm-lab adui_scada` 写入模式。工具通过正式同源 OIDC/CSRF 工程创建 API 创建随机前缀工程，再在严校验的 SQL 事务中只增加同主体单条 `release:read`，并通过真实发布 GET 只读确认。脚本没有在用户 Docker 数据库运行，不能声称夹具已存在；真实授权双框架仍待验收。

## 2026-11-20 · D5b2 真实未发布只读刷新故障与恢复候选

在 D5b1 完成 7/7 迁移、真实 Keycloak 授权未发布读取双框架通过并合并 PR #107 后，开发 D5b2：复用唯一现有 `d5b-unreleased-*` 隔离工程，不创建新工程、不撤 ACL、不发布；测试 React/Vue 的真实首次授权 200、单次仅 Fetch 层模拟网络失败、撤画面并标记离线、随后真实 200 恢复、停止运行资源清理。由于 API Client 捕获挂载时 fetch，故障层先于运行页挂载再在首个成功读取后启用。源码与文档待 Windows 验收，不视为已经通过真实浏览器。

## 2026-11-20 · D5b3 模拟发布读取拒绝与恢复候选

在 D5b2 双框架真实 Keycloak/HTTPS 授权未发布的单次离线异常恢复通过并合并 PR #108 后，继续 D5b3 **浏览器模拟单次 HTTP 404 拒绝**。继续使用已有的 `d5b-unreleased-*` 隔离工程；从真实 200 UNRELEASED → 浏览器模拟 404 且进入 denied、清空画面 → 再真实 200 恢复 → 停止读取。仅补充自动化测试，不修改真实 ACL/工程/发布状态，不涉及设备写入。此批不能代表真实撤销 PostgreSQL 授权的行为已通过，仍待单独授权的安全专项。

## 2026-11-20 · D5b3 已合并，D5b4a 独立真实撤权只读预检

PR #109 真实 Windows 全量 `ready`、D5b3 React/Vue HTTPS 浏览器 404 模拟拒绝和恢复专项全部通过后，经授权合并 `main@33c8d31d8eae6c46b8a3ab5ddaabf44a3f8fa227`。下一小批只为未来真实 `release:read` ACL 撤销准备隔离门禁：必须另建 `d5b4-revoke-<UUID v4>` 专用工程，不动 D5b1 `d5b-unreleased-*` 及原有授权；新增 CLI 默认只读、SQL READ ONLY 事务校验当前 7 条迁移、可信主体、既有 D5b1 基线完整及 D5b4 工程不存在，查询后 ROLLBACK。无工程或 ACL 写操作，无生产安全门禁/设备变化。新候选待 Windows `ready` 与本机 PostgreSQL 预检真实验收。

## 2026-11-20 · PR #110 已合并，D5b4b 专用真实撤权夹具准备候选

维护者 D5b4a 本机 READ ONLY 预检与完整 Windows `ready` 均退出码 0，PR #110 已合并到 `main@bbcf827b95d609b73052aaa2076d137ae01e92b5`。下阶段不复用原 D5b1 的 `d5b-unreleased-*` 工程做撤权，而是准备独立 `d5b4-revoke-<UUIDv4>` 工程。新增显式确认创建脚本（默认只读）：只经可信 Keycloak/BFF + 正式 POST/CSRF 新建空白工程，事务内核对新工程初始三项授权、首版/审计/未发布以及旧 D5b1 四项授权，然后仅对新工程添加一条 `release:read`；无数据库 ACL DELETE、无发布/设备操作。真实写入需维护者额外授权；本批只提交候选代码、测试与文档，尚未进行本机写入或完整 Windows 质量验收。

## 2026-11-22 · D5b4c 独立撤权工程后置只读核查候选

在 D5b4b Windows 质量链、默认只读真实 PostgreSQL Lab 预检通过并 Squash 合并 PR #111 后，继续 D5b4c。候选只读取未来获单独授权创建的 `d5b4-revoke-<UUIDv4>` 工程，核查专用工程唯一性、首版/发布状态/四项 ACL，并并行核查原 D5b1 工程及四项 ACL 不变。SQL 全程 READ ONLY/ROLLBACK，不含 DELETE/INSERT、无生产发布或工业设备写入。此阶段不能证明真实 ACL 已撤销或服务端 404 已通过；D5b4 创建与撤权均须不同阶段显式授权。

## 2026-11-22 · D5b4c Windows 首轮质量阻塞：2 MiB 测试夹具构造超时

D5b4c 新增 10 项 Node 安全测试通过、Vite+ 386/238 零警告、文档 89 份通过；但全量 `ready` 中的原有工程 API 近 2 MiB 容量拒绝测试用例超出 5 秒时限，单测实际为 679/680，`ready` 退出码 1。候选最小修复只改变测试数据填充算法，保留原字节边界和零数据库写入拒绝，详见 E-074。最新 HEAD 仍待 Windows 完整 `ready` 验收；PR #112 保持 Draft，真实 D5b4 工程、ACL 撤销和浏览器服务端 404 尚未实施。

## 2026-11-22 · PR #112 D5b4c Windows 质量复验通过，准备下一只读阶段

维护者确认接近 2 MiB 测试夹具的增量字节构造修复有效：定向工程 API **13/13**（超限边界用例 103 ms）、新增 D5b4c Node 门禁 **10/10**，`vp check` **386/238 零告警**、`docs:check` **89 份**；完整 `ready` **680/680 单测、62/62 E2E、双框架及 NestJS 构建成功，退出码 0**。此前首轮 `ready` 退出码 1 已作为历史保留。GitHub 审批前代码 HEAD 为 `061c42ba756ccbf8d91788a57f615c1faac9b406`；Windows 日志没有独立打印本机 HEAD，文档补录之后也没有新的 Windows 全链证据。

维护者已明确授权 **仅合并 PR #112 并继续下一阶段只读准备**，仍未授权创建 D5b4 专用工程或任何真实数据库写入。下阶段可审查与准备离线安全门禁、撤权前后只读验收契约及双框架只读验证方案；真实 D5b4 专用工程创建、ACL 撤销/恢复、生产发布和工业设备写入仍禁止执行，必须另行授权。

## 2026-11-22 · PR #112 已合并，D5b4d 只读安全验收设计阶段

PR #112 已按维护者明确授权 **Squash 合并**，`main@73df3e1debd4cce16ce9cfd6606196f05541f65c`，GitHub 显示 merged。上一小批 Windows 修复后 `ready` 退出码 0、680/680 单测、62/62 E2E；补录文档提交未再执行完整 Windows 质量链。D5b4c 仅核查**已创建的**独立工程，当前并不存在 D5b4 专用工程。

下一小批 D5b4d 将真实撤权前后核验拆成可独立审查的只读契约，优先明确身份、唯一目标、四项 ACL、真实 React/Vue 首次 200、撤权后真实拒绝、清空本地发布状态、旧 D5b1 不变与零写入门禁。当前只制定测试矩阵，不执行任何数据库或 API 写入，也不修改现有业务安全策略。任何未来创建专用工程、单条 ACL 撤销和可能的恢复均须分别获得维护者明确授权。

## 2026-11-22 · D5b4d 只读浏览器双阶段候选已编写

在 PR #113 分支上新增 `scripts/test-oidc-published-revocation-readonly.mjs` 与 15 项 Node 安全用例候选，并将离线安全门禁接入根 `ready`。新的真实浏览器命令需手工选择撤权前 `before` 或撤权后 `after`，对 React/Vue 同一可信会话、发布 API 唯一 GET、真实 HTTP 200/404、no-store、非重定向同源响应、状态清空、停止后零额外请求分别 fail-closed；不自动创建工程、注入 404、撤销或恢复 ACL。任何 HTTP 404 仍必须配合未来真实 PostgreSQL 只读审计证明确有专用工程且只是目标授权缺失。

该候选尚未在 Windows 完整工作区、真实 Keycloak/HTTPS 或 PostgreSQL 实测；当前没有已获授权的 D5b4 专用工程。仅完成远端源码提交、隔离 V8 语法核对、12/12 纯函数反向检查及受限 V8 Mock 执行 15/15 用例定义，不等于正式 Node 15/15 或 `ready` 通过。生产 SCADA 安全策略与旧 D5b1 工程授权保持不变。

## 2026-11-22 · PR #113 D5b4d 已验收合并，D5b4e 后置只读审计候选

维护者 Windows 验证 D5b4d 离线 15/15、`vp check` 388/240 零警告、`docs:check` 89、完整 `ready` 680/680 单测和 62/62 HTTP E2E 且退出码 0。PR #113 经授权 Squash 合并为 `main@19f027838908a385f5966cc4285f41528a436dde`；原始日志未绑定本地 HEAD。真实 D5b4 专用工程仍未创建，尚无真实 ACL 撤销或撤权后浏览器 404 证据。

D5b4e 新候选仅增加撤权后 PostgreSQL `REPEATABLE READ READ ONLY` 审计：对唯一独立专用工程严格要求三项既有基础权限，原 D5b1 保持四项权限，首版/审计/零发布及迁移/身份不变。复用 D5b4c 原只读查询，默认撤权前校验逻辑不变。新增 11 项离线测试定义；真实数据库查询在当前尚无专用工程时不能宣称成功。候选等待维护者 Windows 全量质量链验收，不包含任何数据库写入或工业设备操作。

## 2026-11-22 · PR #114 已合并，D5b4f 同一阶段只读验收编排候选

D5b4e Windows 完整验收中，新旧只读安全门禁 21/21、`vp check` 390/242 零错误警告、`docs:check` 89、`ready` 680/680 单测与 62/62 HTTP E2E 及双框架/服务端构建完成，退出码 0。PR #114 经维护者授权 Squash 合并为 `main@aa512cf30d4b524f187d6cb8e46c77840fd72036`；原始日志没有本地 HEAD 对照。

D5b4f 仅新增只读 CLI 的阶段编排与离线门禁：在真实 `before` 或 `after` 中，固定执行数据库只读、React/Vue 真实只读 GET、数据库再只读，不允许切换阶段、创建工程、撤销/恢复 ACL、自动补偿、生产发布或操作工业设备。此候选待 Windows 全量质量链验收，真实工程尚未获创建授权；D5b4f 不是替代未来真实审批与撤权执行的自动化事务。

## 2026-11-22 · PR #115 已合并，D5b4g 专用单条 ACL 撤销工具候选

维护者 Windows D5b4f 离线 **10/10**、`vp check` **392/244 零错误警告**、`docs:check` **89**、完整 `ready` **680/680 单测、62/62 HTTP E2E、React/Vue/NestJS 构建完成、退出码 0**；PR #115 经授权 Squash 合并为 `main@7fa1ad5734aed653140cb0ec56a1473d036a8cd4`。日志没有独立的本地 HEAD 对照。真实 D5b4 专用工程仍未获创建授权。

D5b4g 候选新增默认只读、未来需双重确认的 `d5b4-revoke-UUIDv4` 单条 `release:read` 撤权事务工具；先 D5b4c 只读预检，锁内完整复核前置四项及原 D5b1 基线，只允许单条 DELETE RETURNING，检查三项 ACL 后提交并再次只读核验。现阶段只完成代码候选及离线模拟检查，**没有执行数据库连接、权限变更或创建工程**。下一步等待维护者 Windows 完整 `ready` 复验；未来真实写入和 D5b4f 前后真实浏览器专项须另行授权。

## 2026-11-22 · 第三十五批 D5b4 真实单条 ACL 撤销专项验收通过

PR #116 已按维护者授权 Squash 合并至 `main@2dd95347c86c15261dfb71f6f0a756d9d0a61362`。维护者随后再次明确授权本机可信 OIDC Lab **仅创建一份独立 D5b4 工程、授予并撤销该工程一条 `release:read`，执行双框架前后验收**。

维护者真实 Windows 命令输出确认：D5b4b 正式 API 创建新工程及单条 ACL 授予通过；D5b4c/f 撤权前数据库两次只读与 React/Vue 真实 HTTP 200 / UNRELEASED 均通过；D5b4g 单条 ACL DELETE 事务及提交后只读审计通过；D5b4e/f 撤权后数据库两次只读证明专用工程只余三项基础权限、原 D5b1 完整，React/Vue 真实 HTTP 404 / denied、停止读取及资源清理均通过。撤权前抢先运行的 `after` 命令被严格拒绝并停止，随后按正确顺序实测通过；不得用第一次失败或手工 `Write-Host` 代替最终成功命令。

**仅 D5b4 真实发布运行时单工程撤权闭环已通过**。Windows 日志没有独立 HEAD/所有退出码明细；未在本次补录后重跑 `ready`。独立测试工程保持仅三项基础 ACL，不重复执行撤权、不自动恢复。Studio IndexedDB 草稿字节级不变、画布保护和真实多标签页并发场景尚未单独实测，列为后续优先专项；仍不开放工业设备写入。

## 2026-11-22 · PR #117 已合并，D5b5 Studio 本地草稿保护只读候选

PR #117 仅追加三份 D5b4 真实撤权历史证据文档，维护者已明确同意合并，Squash 提交 `main@3c2e51c385ddaacb5015b0ea600610e9f3f764a1`。实际 D5b4 测试工程已撤销一条 `release:read`，剩余三项工程/版本基础 ACL；原 D5b1 未修改。真实 React/Vue 发布运行页 HTTP 404 专项已通过，但不能代表 Studio 未保存画布、IndexedDB 草稿或并发会话已验证。

D5b5 候选沿用现有 Studio UI/本地 IndexedDB 数据抽样能力及发布读取零写入安全门禁，双框架分别只读载入**同一现有 D5b4 工程**、在临时浏览器 Profile 保存草稿、新增未保存文本、执行真实发布接口一次 404、确认草稿摘要/画布/JSON/CAS 无变化。本次只添加测试与文档，不修改生产代码或真实数据库；该测试仅验证“独立同源发布 GET 不影响本地编辑”，更严格的 Studio 自身拒绝消费、迟到响应与多标签页竞态仍列为后续独立专项。离线测试候选尚待 Windows 原生质量链和真实 Keycloak/HTTPS 双框架验收。

## 2026-11-22 · D5b5 首轮 Windows 质量门禁失败，E-075 修复待验收

PR #118 的首次 Windows `test:published:oidc:revoke:studio:config` **10/11**，`ready` 在同一用例中止（退出码 **1**）；`vp check` **396/248 零警告错误**、`docs:check` **89**、Vitest **680/680** 成功，但后续 HTTP E2E 与构建未执行。唯一失败由测试 `node:vm` 跨 Realm 嵌套请求对象的原生 `assert.deepStrictEqual` 引起；旧隔离 V8/Mock 未复现此语义，详见 E-075。

已在 PR #118 分支仅修正该测试一行：`structuredClone(requests)` 后仍按原字段及数量严格断言；协作端原生 Node 最小复现及六种负向篡改检查通过，**不代表 Windows 最新 HEAD 的完整质量链已通过**。PR 继续保持 Draft，未合并；D5b4 真实 ACL 撤销仍有效，本小批不恢复权限、不创建新工程、不改动数据库或工业设备。

## 2026-11-22 · D5b5 第一小批真实 React/Vue Studio 草稿保护验收完成

PR #118 E-075 修复后 Windows 离线门禁 **11/11**、`vp check` **396/248 零警告错误**、`docs:check` **89**、完整 `ready` **680/680 Vitest 单测、62/62 HTTP E2E、React/Vue/NestJS 构建成功、退出码 0**；经维护者授权 Squash 合并为 `main@039bfd01ecf34e3641556fc5536a6bda377cf732`。随后维护者在清洁 Windows `main` 中检查了真实 HEAD 与该合并 SHA 相等，未触发异常。

维护者在本机可信 OIDC/Keycloak HTTPS Lab 对**既有已撤销 `release:read` 的 D5b4 专用工程**完成 D5b4e 真实 PostgreSQL 只读后置审计和 D5b5 双框架真实浏览器专项。React/Vue 均通过 Studio 正式 UI 只读载入、IndexedDB 本地草稿保存、新增未保存图元、独立同源真实发布 GET **404**，且 SVG、工程 JSON、草稿数量/摘要、自动保存状态及 CAS 基线**全部保持一致**；最终命令成功并未发生数据库/ACL 写入或恢复。

本次**只**关闭“Studio 页面发起独立发布 GET 404 后本地编辑内容不变”的真实专项，**不**代表 Studio 自身拒绝消费、迟到 200/401/404 交错响应或多标签页并发安全已通过。建议下一小批优先设计无写入的同源多标签页只读浏览器回归；不能重建工程或恢复 `release:read` 伪造前置状态。本次文档更新未重新执行 `ready`。

## 2026-11-22 · PR #119 合并，D5b5b 同源双标签页只读候选

维护者提交 PR #119 文档分支 Windows `docs:check` **89 份通过**、`vp check` **396 格式文件/248 受检零错误警告**，明确授权 Squash 合并，主线提交 `main@8855becab403a334231be7b2fb253452a71c0c76`。D5b5 第一小批已由维护者在真实 Keycloak/HTTPS 环境验证：React/Vue Studio 同一既有已撤权 D5b4 工程，独立同源发布 GET 404 后 SVG、工程 JSON、IndexedDB 草稿和 CAS 基线不变。

D5b5b 当前仅为**同一浏览器 Profile、每个框架独立的同源双标签页只读回归**：复用现有真实 CDP 新标签页、身份/页面可见性检查和 D5b5 单页保护，第一标签在隔离浏览器本地保存一次草稿，两标签分别建立未保存图元、顺序执行已撤权发布 GET 404，切回再核对双页本地快照与零工程 API 写入。没有后台工程创建、版本追加、授权恢复、再次撤销或设备操作。新增 11 项离线安全测试候选尚待 Windows 原生完整质量链和真实双框架浏览器复验；HTTP 迟到响应竞态仍未覆盖，不得在此批宣称解决。

## 2026-11-22 · PR #120 已合并，D5b5c 响应交付时序候选

维护者 Windows `D5b5b` 离线 11/11、`vp check` 398/250 零告警、`docs:check` 89、完整 `ready`（680/680 单测、62/62 HTTP E2E、双框架及服务端构建）退出码 0；GitHub 按明确授权 Squash 合并 PR #120 至 `main@eb3fdc5105d3cb5d88593db7fffd7702e91625c8`。真实 D5b5b Chrome/Keycloak 双标签页专项仍待补证。

接续 D5b5c 只读响应逆序交付候选：两标签各自真实 GET 已撤权 404，页面内让两个原始 Response 的 Promise 同时挂起，第二页先释放、第一页后释放；严格比较无网格 SVG、工程 JSON、IndexedDB 草稿摘要、自动保存及 CAS，不修改任何生产组件或 ACL。Node 原型 13/13，最新分支 Windows 质量链和真实浏览器专项待维护者验收；不把 Promise 交付顺序描述成服务端 HTTP 请求时序或 Studio 业务组件迟到响应处理。

## 2026-11-22 · D5b5b/D5b5c 真实浏览器失败，PR #121 保持 Draft

维护者 Windows D5b5c 离线 13/13、`vp check` 401/253 零告警、`docs:check` 89、完整 `ready` 退出码 0（680/680 Vitest、62/62 HTTP E2E、双框架和服务端构建）；D5b4e 原已撤权工程的 PostgreSQL READ ONLY 核验通过。真实 D5b5b React 第一标签页发布 GET 后严格保护断言失败；D5b5c React 第二标签已收到真实 404 且双页 pending 检查通过，但优先释放第二页后失败，两项专项退出码都是 1，Vue 尚未完成。根因（请求数/真实响应/草稿/CAS）尚未获得分类证据。

E-077 修补仅在原严格断言失败后映射固定中文类别，并为 D5b5c 增加白名单，附加 5+1 项离线安全回归；未修改任何业务组件、数据库或 ACL。最新 PR HEAD 的 Windows 门禁及真实浏览器仍需重跑，PR #121 继续 Draft，未经授权不得合并。

## 2026-11-22 · E-078 真实双标签异步只读响应记录结算修补（待复测）

维护者 Windows E-077 离线质量链 D5b5b 16/16、D5b5c 14/14、`vp check` 401/253 零告警、`ready` 退出码 0；撤权后 PostgreSQL READ ONLY 核验通过。真实 D5b5b React 两次 404 后最终守卫检查失败，D5b5c React 双页真实 404 同时 pending 后在第二页先释放时报“工程响应数量不符”，两个浏览器专项均退出码 1，Vue 未验收。只读守卫先登记路径后登记真实响应状态，当前测试缺少异步响应结算等待。

PR #121 E-078 候选复用现有有界轮询在两标签逐次 GET 前后及最终检查时确保守卫请求/响应均完成，但不清除额外请求、也不放宽每次 GET 恰好新增 1 项、零写入或 SVG/JSON/草稿/CAS 保持的严格断言。新增 4 项 Node 测试定义，最新分支正式 Windows 质量链及 Keycloak/Chrome React/Vue 回归待执行，仍保持 Draft 未合并。

## 2026-11-22 · E-079：D5b5b 真实双框架结案，D5b5c 仍需第一标签隐藏交付复测

维护者明确核对 Windows Git HEAD `baa612ca029ff3f8a3bd6fe75b03ba24c7d85f9b`，D5b4e PostgreSQL READ ONLY 审计通过；D5b5b React/Vue 真实双标签已全部通过两次顺序发布 GET 404、可见性恢复和 SVG/JSON/IndexedDB/CAS 保护。D5b5c React 两页真实 404 同时 pending、第二页先交付通过，但第一标签切回可见后“工程请求数量不符”失败，Vue 未执行，真实 D5b5c 整体阻塞未关闭。

本批候选只调整 D5b5c 测试编排顺序：第一标签先保持隐藏，交付并严格检查第二个原始 Response 后，才切回第一标签作最终完整本地保护复核；不改生产代码、HTTP 状态、ACL 和数据库。新增 1 项 Node 用例（D5b5c 目标 15 项），相关最新 Windows 质量链与真实浏览器待复验；PR #121 仍 Draft 未合并。

## 2026-11-22 · PR #121 已合并；D5b6 正式运行页隐藏重显只读候选

PR #121 D5b5c E-079 已由维护者 Windows 完成离线 15/15、`vp check` 401/253 零警告错误、`docs:check` 89、全量 `ready` 退出码 0；同一已撤权 D5b4 工程 PostgreSQL READ ONLY 审计通过；React/Vue 真实双标签页原始 404 同时 pending、第二页先交付、第一页后交付、画布/工程 JSON/草稿/CAS 无变化均通过。此前 D5b5b React/Vue 顺序双标签也已真实通过。PR #121 按维护者明确授权 Squash 合并到 `main@87f50a56fdf4372afdf9d65e2ddef9e476b0bcfc`。

D5b6 在独立候选分支只新增**正式运行页**已撤权状态的隐藏重显浏览器专项和 Node 安全门禁：双端真实业务按钮首次 GET 404，隐藏页清空无新增 GET，恢复可见重发**仅第二次**真实 404，最终停止清空且零第三次 GET。继续复用原 D5b4 专用工程，要求两标签同源同身份、所有工程只读、无过期画面与 Tag 质量不可用。不改 React/Vue/NestJS、数据库迁移、ACL、发布/回滚写或工业设备。该候选 Windows 完整质量链、数据库只读审计与真实双框架浏览器专项均待维护者执行，必须保持 Draft。

## 2026-11-22 · PR #122 合并，D5b6 真实 React/Vue 运行页隐藏重显验收完成

PR #122 已按维护者明确授权 Squash 合并到 `main@28c057b5e551c54bc95c0864753718e0a8b348d4`。维护者此前 Windows 验证 D5b6 13/13 Node 离线门禁、`vp check` 403 格式文件/255 受检零错误警告、`docs:check` 89、Vitest 680/680、HTTP E2E 62/62、React/Vue/NestJS 构建与完整 `ready` 退出码 0。

本轮补齐 Issue #123 真实证据：在同一可信 Keycloak/HTTPS 隔离 Chrome 浏览器中，React 与 Vue **正式“已发布运行”页面**均通过首次 404/拒绝、隐藏后清空且不读取、恢复可见后恰好第二次真实 404/拒绝、停止读取后零第三次 GET，含原生 HTTP `no-store`/无重定向、零工程写入、无旧发布快照/水位和不可用 Tag 质量。浏览器专项实际退出码 0。既有已撤销 `release:read` 的 D5b4 专用工程在浏览器前、后两次 **READ ONLY** PostgreSQL 审计均通过，另外三项 ACL 与 D5b1 基线保持完整；无数据库写入或恢复。浏览器完成后维护者打印本地 Git HEAD `eda30a5f66930dfbfc9b39f404e1161e157b0613`，对应 PR #122 合并前最终提交；不将其误称为 Squash 合并 SHA 的本地运行证据。

**已关闭的验证范围**：已撤权工程的双框架已发布运行页隐藏/重显与继续拒绝，Issue #123 可以结案。**仍未验证**：真正已发布 `verified → denied` 的运行中动态撤权、异步授权与缓存竞态、服务端网络故障以及任何发布写入或工业设备控制。下一批应独立设计严格只读预检，生产业务、Prisma 及 ACL 变更必须单独审批。此次仅补录验收文档，未重新运行质量链；新文档变更仍须通过 `docs:check` 后才能合并。

## 2026-11-22 · PR #124 已合并，Issue #123 已关闭；D5b7a 纯单测候选

维护者 Windows PR #124 HEAD `f7eb8b72f4a6275ae12dc4ec84ce1c20f2415314`、文档检查 89 份和 Vite+ **403/255 零告警**通过，明确同意合并；GitHub 核实其 Squash 合并到 `main@b0f00aa5034cd2f9a7196c506e3affbe4825abe4`。Issue #123 的 React/Vue 正式运行页真实已撤权 404 隐藏重显以及浏览器前后 PostgreSQL READ ONLY 审计已完整登记并按 `completed` 关闭，Assignee 仍为 `@adui-dev`。

下一批 D5b7a 仅补充共享 `PublishedRuntimeRefresher` 纯单测，针对已验证 `RELEASED` 快照的刷新等待期间立即清空画面、后续拒绝自动停止，以及隐藏期间的迟到合法发布 Response 不能覆盖重显后的 `denied`。两个新用例使用受控模拟读取器与已有手动时钟，**不修改生产代码、权限、数据库、发布状态或设备**。本批 Windows 定向测试、`vp check`、`docs:check`、`ready` 待执行；真实已发布工程 `verified → denied` 受控撤权实验还缺隔离已发布 fixture 和单独权限授权，不能从模拟通过推断已真实验收。

## 2026-11-22 · D5b7b 元数据离线预检开发候选

PR #125 已合并为 `main@834defd4e50ad8f8e199e130e9bfc986a618ff52`；历史 PR #98 为关闭未合并的旧堆叠候选，其正式发布 Schema 已由合并的 PR #99 接替，不应重新合并或重复迁移。当前没有开放 PR 需要合并，历史分支清理按维护者最新指令暂停。

基于 Issue #126 从最新主线创建 `test/d5b7b-published-fixture-metadata`：只增加无数据库连接的 D5b7b 元数据分类纯函数与 14 项 Node 安全回归。分类严格区分 `DENIED`、`UNRELEASED` 和仅有元数据一致性的 `RELEASED_METADATA_ONLY`，最后者不得解释为真实 `verified`。测试夹具为合成值，不能作为已存在工程或真实发布状态的证据；生产发布安全门禁未修改。

隔离 Node v22.16.0 运行新用例 14/14；Windows `vp check`、`docs:check`、完整 `ready`、真实独立发布工程只读审计、React/Vue 双框架在线撤权均**待验证**。不创建或修改 Lab 工程、ACL、数据库、发布事务或工业设备。

## 2026-11-22 · PR #127 已合并，D5b7c 独立已发布夹具只读审查候选

维护者提供 D5b7b PR #127 Windows 14/14、Vite+ 405/257、文档 89、Vitest 682/682、服务端 E2E 62/62、完整 `ready` 退出至末尾的实际日志，并明确同意合并。GitHub 检查最新 HEAD 后，按 `expected_head_sha` Squash 合并为 `main@0c3d3b2592121c6963c9e7a7112a92a8920b3ef0`。未删除历史分支。

下一批 `test/d5b7c-published-fixture-readonly` 在隔离 Lab 规范下增加**仅显式触发的** PostgreSQL 元数据只读审查入口、带参数 SQL 和事务失败回滚 Node 安全 Mock 测试。要求真实连接目标、已应用发布迁移、可信主体和外部预绑定、独立 `release:read` 与发布指针/事件一致性；无权限不读取发布状态，绝不选取工程快照正文。D5b7b 元数据一致性仅为 `RELEASED_METADATA_ONLY`，不是实际 `verified`。

此批新文件尚待 Windows 离线安全、`vp check`、`docs:check`、完整 `ready` 及独立真实 READ ONLY 实测；未创建已发布工程、未执行发布或权限写入、未改生产安全门禁。

## 2026-11-22 · PR #128 已合并；Issue #126 唯一开放，D5b7d 原基线保护候选

GitHub 重新核实仓库仅有一个开放普通 Issue #126，未发现其他未解决普通 Issue。维护者上传 PR #128 Windows D5b7c 专项 12/12、Vite+ 407/259、文档 89、单测 682/682、HTTP E2E 62/62、完整 `ready` 通过日志；按本次明确授权及预期 HEAD 检查 Squash 合并为 `main@bdc35bafb9951b911dccfc4f99976b33e28a24ae`，没有删除历史分支。

发现 PR #128 的 D5b7c 工具只核对目标发布元数据，尚未覆盖 Issue #126 明确要求的**原 D5b1 未发布基线及 ACL 不漂移**。D5b7d 从最新 main 单独补充纯函数基线门禁，在同一 READ ONLY/ROLLBACK 事务、查询目标之前核验原 D5b1 工程首版、审计、空发布指针、零事件和四项 ACL；异常一律停止、不发目标查询。不修改生产接口/安全门禁/迁移/ACL/工程，也不创建发布快照或连接工业设备。

隔离 Node 新基线单测 5/5 通过；新分支 Windows `vp check`、`docs:check`、完整 `ready` 与真实 Lab 只读验收尚未执行。Issue #126 保持开放，因为没有真实已发布测试夹具的证据，真实 `verified → denied` 仍不能宣称完成。

## 2026-11-22 · PR #129 合并，D5b7e 完整目标 ACL 安全审查候选

PR #129 已在维护者 Windows D5b7d 5/5、D5b7c 14/14、Vite+ 409/261、89 份文档、Vitest 682/682、HTTP E2E 62/62、完整 `ready` 实测后，按本轮明确授权 Squash 合并至 `main@fb320f4731cd59535c0bd00222be93ce3fe486b7`。Issue #126 仍是唯一未关闭普通 Issue，历史分支不清理。

继续复核发现 D5b7c 实际 SQL 只返回目标主体 `release:read` 一项，无法反映额外权限、跨主体或不完整基础 ACL；离线分类器对脏授权的严格检查在数据库过滤后无法发挥作用。D5b7e 候选改为**全量读取目标工程 ACL 元数据，先做最小权限白名单核对**，拒绝异常后才读取发布指针，保留 D5b7d 同事务原工程基线。测试定义扩至 17 项，不自动执行真实 DB。

真实已发布隔离夹具、可信快照摘要/发布来源、真实 React/Vue `verified → denied` 动态撤权和独立恢复审批仍未满足，不能以合成 Mock 结案。新分支质量链需 Windows 复验。

## 2026-11-22 · D5b8a 正式发布安全门禁的第一段实际代码候选

Issue #126 仍无合法真实 `RELEASED` 夹具，D5b7f 本机受控只读发现为 `NOT_FOUND`。维护者已提供 D5b8 Proposed ADR-0070 修复后的 Windows `docs:check` **90**、`vp check` **412/263**、Vitest **682/682**、HTTP E2E **62/62**、React/Vue/Server 构建以及完整 `ready` 的成功日志；该 PR #132 仍为 Draft，未获新的明确合并授权，不能将 ADR 视为工业安全方案已批准。

为真正推进正式发布门禁，从当前 `main@53e686d04e7bce5ad360c8901aa965db6e838cfe` 独立创建 `feat/d5b8a-release-gate-assessment`。在现有生产 `ProjectReleaseSafetyGate.assertReady` 调用路径新增确定性的**安全阻塞清单**：可信租户/主体、工程快照上下文一致性、共享 Core Runtime 兼容性、缺少可信 Tag 来源及尚未交付的 Runtime / 工业只读准入。诊断只返回固定代码和路径，**不包含原始工程内容、凭据或设备地址**。生产门禁始终抛原 `ProjectReleaseGateUnavailableError`，不能因为静态 SVG 没有 Tag 就放行。

新增 6 项 Vitest 用例（仅测试定义，当前分支 Windows 质量链未执行）。没有新增发布/撤权命令、Prisma 模型、数据库迁移、环境绕过、双框架不一致或工业设备写入。该批不代表真正的 Runtime/Tag/数据源策略已实现，也不能据此批准任何真实已发布夹具；Issue #126 保持 Open。

## 2026-11-22 · D5b7f 无工程 ID 受控发现候选

Issue #126 是当前唯一开放普通 Issue。PR #127～#130 的离线分类、发布元数据只读审查、原 D5b1 基线保护及全量目标 ACL 校验均已验收合并，最新主线 `4a39abc42e267f541c7990b3402d368658307866`。维护者目前无法提供独立已发布工程 ID；不能把 D5b1 未发布工程或 D5b4 已撤权工程冒充真实 `RELEASED`。

从此主线新增 `feat/d5b7f-readonly-discovery`：先核对可信 Lab/迁移/主体/OIDC 映射及原 D5b1 基线，再以固定 `d5b7b-published-%` 范围、独立读取 ACL 和发布指针过滤最多两条工程标识；零条或多条不输出 ID，仅唯一且经过第二次完整只读审查的候选才向本机维护者显示工程 ID，仍仅是 `RELEASED_METADATA_ONLY`。

离线 Node 安全用例纳入 `ready`；真实 DB 发现独立人工执行，不在本轮自动运行。尚无真实 PostgreSQL、快照 SHA-256、受保护 HTTP 200/RELEASED 或在线 `verified → denied` 证据，发布门禁继续固定拒绝，Issue #126 保持 Open。

## 2026-11-22 · D5b8 正式已发布测试夹具准入评审候选

D5b7f 的无 ID 受控只读发现已通过维护者 Windows 16/16 Node、Vite+ 411/263、文档 89、Vitest 682/682、HTTP E2E 62/62、完整 `ready` 验收，并以 PR #131 合并至 `main@53e686d04e7bce5ad360c8901aa965db6e838cfe`。维护者在可信本机 Lab 实际执行 `oidc:lab:published:fixture:discover` 后获得 `NOT_FOUND`、退出码 1，未得到可用的独立已发布测试工程 ID。这不是软件故障，也不证明整个数据库没有工程。

针对唯一开放的普通 Issue #126，从最新 main 建立 `chore/d5b8-published-fixture-design`，新增 [ADR-0070](adr/0070-isolated-published-fixture-safety-review.md) 的 **Proposed** 独立 Lab 已发布夹具准入设计。原则是必须先完成并安全验收真正的 `ProjectReleaseSafetyGate`；禁止 SQL 伪造状态、环境开关、仅测试宽松 Provider、复用 D5b1/D5b4 或无条件 Mock。设计了审批职责、最小无设备数据静态快照边界（是否合格须评审）、单次正式 API 发布、真实不可变快照/双框架运行读证据、单项撤权授权以及保留/恢复与 LF-01～LF-12 未来测试矩阵。

**此分支只包含文档候选**；没有新增生产代码、数据库 SQL、迁移、API、运行时、工程权限写入、真实发布或设备动作。ADR 尚未获得维护者工业安全评审批准，不等于任何发布/撤权授权；Windows 文档和质量链待维护者验收，Issue #126 保持 Open。

## 2026-11-22 · D5b8b 已发布 Runtime 兼容性二次准入候选

PR #132、#133 已按维护者明确授权先后 Squash 合并，主线分别为 `86d078b942766d9bac2e5d383e91295385260621` 与 `129f804b2c3ff0055ef3b9d6a554e02c5e8c9aae`；前者仅归档 ADR-0070 Proposed，后者使正式发布门禁能生成内部受控阻塞清单，但仍无条件返回 503。

本轮 D5b8b 在共享 `PublishedRuntime` 接受已验证 RELEASED 快照后、进入 `verified` 前，重新运行现有 Core `validateProjectReleasePreflight`；对静态 `publishedSnapshotSvg` 增加相同的只读兼容性拒绝。有效 SHA-256 但包含当前运行时不支持的图元版本、规则或绑定时不得以 `verified` 展示，也不得静默生成降级静态画面。变更完全位于共享 Runtime，不引入框架分叉、外部数据源、设备写入或发布事务改动。

新增两组负向 Vitest 测试定义，分别覆盖已验证发布状态拒绝及静态 SVG 拒绝。当前 GitHub 分支代码尚无 Windows 原生 `vp check`、Vitest、`docs:check`、完整 `ready` 和 React/Vue 浏览器实测；不能声称已通过。正式发布 `ProjectReleaseSafetyGate` 仍固定拒绝，真实 Tag/资源可用性与工业只读准入及独立审批仍未完成，Issue #126 保持 Open。

## 2026-11-22 · D5b8b 已合并与 D5b8c Tag 来源只读安全评估候选

经维护者明确授权，PR #134 以 Squash 合并至 `main@445424024b7faf82dd94c0a4faa6620a7d3049bd`。D5b8b 的 Windows 日志确认 Vitest **690/690**、HTTP E2E **62/62**、Vite+ **413/264 零告警错误**、Markdown **90** 份、React/Vue/NestJS 构建及完整 `ready` 成功；日志未输出本地 HEAD，因此不将其严格绑定到远端 SHA。合并只增强已发布静态快照的兼容性复核，不批准正式发布或工业数据源。

D5b8c 从上述主线独立分支新增服务端 Tag 数据来源阻塞细分类别。当前共享 `TagDefinition` 仅包含 ID、类型、展示名称、单位和描述，**没有可信网关来源绑定、采集主体、来源授权、运行态质量/时效或资源准入元数据**；`description` 和 `displayName` 不得充当可信证明。正式安全门禁只读遍历所有页面/图元（含隐藏图元）绑定，区分 Tag 目录缺少可信源、真实绑定未获来源核验、已绑定未知类型等固定类别，并保留 Core 静态预检原有阻塞。无绑定但存在 `unknown` 的 Tag 不擅自推断已绑定类型；纯静态工程仍由 Runtime 和工业政策缺失阻塞。

本小批新增 **3 项** Vitest 负向用例定义，修改限于服务端 Gate、单测和文档，既有 503 对外固定消息仍不变。所有阻塞包含固定代码和常量字段路径，不回显 Tag ID、设备地址、字段描述和凭据；既不连接 PostgreSQL、网关或现场设备，也不增加客户端脚本、Schema 字段或生产放行开关。**尚未在维护者 Windows 环境执行 `vp check`、Vitest、`docs:check`、`ready` 或真实 Lab 检查**，不标为已通过。工业数据源真实身份、独立授权、白名单、质量与时效审查仍须后续独立设计、评审和实测；Issue #126 继续 Open，ADR-0070 仍 Proposed。

## 2026-11-22 · D5b8c 已合并与 D5b8d 工业只读安全策略阻塞细分候选

维护者 Windows 日志明确打印本地 HEAD `c555caf56c1208cf46c584aec72dd3533344072e`，与 D5b8c PR #135 HEAD 一致；`test:unit` **693/693**、Vite+ **413 格式文件/264 受检零警告错误**、`docs:check` **90 份**、HTTP E2E **62/62**、React/Vue/NestJS 构建和完整 `ready` 均通过。经本轮明确授权，PR #135 已 Squash 合并至 `main@b0e37d57e6c6c755e1a0ebe4198f3aa0905fbc23`。该结果属于与 HEAD 精确绑定的 Windows 离线质量验收，不表示 PostgreSQL、工业网关和已发布夹具现场认证通过。

D5b8d 从合并主线独立创建候选分支，只细化服务端 `assessProjectReleaseSafety` 的工业只读风险阻塞：任何图元绑定均不能仅凭 Tag 数据源元数据推断工业通道已获只读授权；任何非空 `rules[]`（包括隐藏及非首屏图元）都属于未经审核的规则/动作面，不能按任意 JSON 内容推断执行语义或放行。新增固定诊断 `INDUSTRIAL_BINDING_POLICY_UNVERIFIED`、`INDUSTRIAL_RULES_UNREVIEWED`，与既有 Tag 来源阻塞、Core 静态规则预检及无条件 `INDUSTRIAL_READ_POLICY_UNAVAILABLE` 互补，不以描述中的“只读/已审核”字样作为可信证明。

本次 **新增 3 项 Vitest 负向用例定义**，预计安全门禁从 9 项至 12 项；所有诊断只携带固定类别和常量字段路径，绝不回显节点/Tag ID、设备地址、规则正文或凭据。无客户端/网关接入、真实规则执行、数据库/ACL/Schema 变更或放行开关；`ProjectReleaseSafetyGate.assertReady` 仍无条件抛错，对外发布仍固定 HTTP 503。该 Draft PR 尚未经 Windows `vp check`、Vitest、HTTP E2E、文档或 `ready` 实测，不能把目标测试数写为通过证据。Issue #126 保持 Open；ADR-0070 继续 Proposed，工业策略审批 S0/S1 和真实 Lab 写入专项未完成。

## 2026-11-22 · D5b8d 合并与 D5b8e 发布安全评估异常兜底候选

维护者 Windows 日志核实 D5b8d PR #136：`test:unit` **58/58 文件、696/696 用例**（正式 Gate 12/12），`vp check` **413 个文件格式正确、264 个文件零警告/错误**，`docs:check` **90 份**，NestJS HTTP E2E **62/62**，React/Vue/NestJS 构建和完整 `ready` 均成功。日志**未打印**实际本地 Git HEAD；不把此运行结果严格绑定到远程 SHA。经维护者本轮明确授权，PR #136 已按精确远端 HEAD `a4103ab8bca6aa4a80ce4d15a6f961d1e55bf4e6` Squash 合并为 `main@e76d82e63fa36c754ed0ce0affb656c5a5bb0efb`。这些是离线质量证据，不是现场工业安全准入。

D5b8e 从上述主线创建独立候选，仅处理正式发布安全评估自身的异常边界：`assessProjectReleaseSafety` 对不完整结构、异常属性读取或其他评估错误抛出原始异常时，`ProjectReleaseSafetyGate.assertReady` 不再向上冒泡原始错误文本，而是生成固定 `SAFETY_ASSESSMENT_UNAVAILABLE` + `assessment` 内部阻塞并抛原有 `ProjectReleaseGateUnavailableError`，继续由 HTTP 层返回固定中文 503。正常评估的阻塞顺序和安全策略一律不变。

新增 **2 项** Vitest 负向用例定义：破损 Tag 目录/零数据库查询、恶意属性读取异常中不泄露原始敏感文本。测试目标是 Gate 由 12 项增至 14 项，全量单测由 696 项增至 698 项，**新分支尚未实测**。服务端发布事务、Prisma、ACL、Client/Runtime、工程 Schema 和工业网关均未修改；正式发布仍无条件拒绝。Issue #126 保持 Open，ADR-0070 继续 Proposed，不批准真实已发布夹具或设备控制。

## 2026-11-22 · D5b8e 完成验收合并与 D5b8f 发布跨层负向回归候选

维护者 Windows 日志明确打印 D5b8e PR #137 的本地 HEAD `88c2c285b8361fd99c51eed48df8e6130484e647`，与 GitHub HEAD 精确一致；实际通过 Vitest **698/698**（安全 Gate **14/14**）、Vite+ **413 格式文件/264 受检零告警错误**、Markdown **90 份**、NestJS HTTP E2E **62/62**、React/Vue/NestJS 构建和完整 `ready`。本轮获维护者明确授权，PR #137 Squash 合并至 `main@a56549dbe614e4f4c18d17e0d01e7eff6d7a4c70`。属于离线质量验收，不是工业现场认证。

D5b8f 从该最新 main 独立开发，针对两个尚缺少跨层回归的拒绝分支，仅新增测试：①通过真实 `PrismaProjectReleaseStore.publish` 与现有生产 `ProjectReleaseSafetyGate`，断言合法 SHA-256 的纯静态、零 Tag、零绑定工程在锁内通过现有 Core 静态预检后仍被工业与 Runtime 全局策略拒绝，并且不插入发布事件、不更新发布指针；②通过现有 NestJS 正式发布 HTTP 控制器和异常过滤器，模拟已捕获的 `SAFETY_ASSESSMENT_UNAVAILABLE`，确保只返回固定中文 503、不泄漏内部阻塞代码、路径或设备信息，也不触发其他工程写入入口。

本轮**不修改生产代码、Prisma、ACL、Schema、工程快照、工业网关、前端或生产门禁行为**；不新增已发布测试夹具或任何写入授权。预期全量 Vitest **699**、NestJS HTTP E2E **63**，仅为待实测目标，不能声称已通过。ADR-0069 对已提交结果的同键同语义幂等回放规则仍维持原批准语义，不能把历史结果回放误称为新发布指针写入。正式发布仍默认 fail-closed，ADR-0070 Proposed、Issue #126 Open。

## 2026-11-22 · D5b8f 已合并与 D5b8g HTTP 错误日志原始异常脱敏候选

维护者 Windows 日志记录 D5b8f PR #138 的本地 HEAD `6012008684253b36e92168312baebcde667cfd11`：Vitest **699/699**、NestJS HTTP E2E **63/63**、Vite+ **413 文件格式正确/264 文件零警告或错误**、Markdown **90**、React/Vue/NestJS 构建及完整 `ready` 均通过。合并前远程 HEAD 更新为 `1347566d1aef13cfee9875f7ba963d76e6699a91`，GitHub 比较与逐行回读确认唯一差异是 `docs/VALIDATION.md` 有序列表前新增空行（+1/-0），业务代码和测试未改变。经本轮维护者明确授权，以远程精确 HEAD Squash 合并至 `main@a738086b088c025176adcd4d9c49be7ae9414648`；完整 `ready` 是原 HEAD 的 Windows 实测，不能说在排版提交上重跑。

D5b8g 从最新主线另开候选。既有 `createHttpLoggingOptions` 已对白名单请求 ID/方法与响应状态做序列化，但 HTTP 503 等失败时的 `err` 仍使用 Pino 默认错误序列化。维护者 E2E 输出显示默认 `err.message`、`err.stack` 和本机堆栈路径，虽然没有真实密钥泄漏证据，仍与既有“HTTP 日志只记录受控字段”的安全约束不一致。因此仅为 `serializers.err` 增加不访问错误对象的固定 `{ type: "HTTP_ERROR" }` 输出，保留 `req`/`res`、`x-request-id`、日志等级、HTTP 状态与公开响应原样。

本批新增 **3 项 Vitest 用例定义**：异常正文/堆栈/原因/附加字段不可见、恶意 getter 不执行、实际 Pino JSON 输出保留关联信息且无原始错误及 URL。同步 E-084 复盘与验证边界。预计全量单测从 **699 → 702**、HTTP E2E 保持 **63**；当前未经维护者 Windows 本机实际验证，不能把目标数量写为通过证据。没有修改 Core/Runtime、Vue/React、Prisma/ACL、发布事务、设备接口或发布门禁。ADR-0070 仍 Proposed、Issue #126 Open、正式发布依然无条件 fail-closed。

## 2026-11-22 · D5b8g 合并与 D5b9a 已发布 Runtime 不可信错误分类修复候选

维护者 Windows 在 PR #139 **精确 HEAD `dd0c72ec3ddfebde701c4d8bd4fc811454a193bd`** 实测 Vitest **702/702**、HTTP E2E **63/63**、Vite+ **413 格式文件/264 零警告错误**、Markdown **90**、React/Vue/NestJS 构建和完整 `pnpm run ready` 均通过。预期 HTTP 503 记录现仅含 `err: { type: "HTTP_ERROR" }`，不再附带原始堆栈。按本轮维护者明确授权，PR #139 已 Squash 合并为 `main@ba1fa7f896ea57d6dfa9516f645bd460ac7955c0`；E-084 复盘关闭。上述质量结果已验证，**不重复执行旧批次测试**。

D5b9a 直接从最新 main 修复共享 `PublishedRuntime` 的**不可信读取错误分类**：原 `failureStatus(error)` 读取 `error.kind`，若外部数据源抛出的异常对象带恶意 getter / Proxy，读取分类本身可再次抛错，导致 `load()` Promise 非预期拒绝、运行状态停在 `loading`。现在只为错误类别访问加异常隔离，访问失败一律落入原有 `error` 状态；`loading` 开始时已撤去的可显示快照不会复活，输出只用已有固定中文说明，不泄漏原异常。新增**一项**精准 Runtime 测试覆盖已验证快照→恶意错误→固定异常态的状态轨迹。原有 `network` 离线重试、401/403/404 撤权终止行为不变，两套前端通过共享 Runtime 同时受益。

本批**不重复**运行或要求维护者重跑未变动的完整 `ready` / HTTP E2E / React-Vue 构建。候选新用例尚未实测，需只执行 `packages/runtime/test/published-runtime.test.ts` 定向测试与一次 `vp check`；不具备本机执行证据时不得声称通过。没有修改发布 Gate、正式发布事务、ACL、数据库、Tag 来源、工业网关或真实发布夹具；ADR-0070 Proposed，Issue #126 Open，生产发布仍无条件 fail-closed。

## 2026-11-22 · D5b9a 验收合并与 D5b9b 发布刷新生命周期修复候选

D5b9a PR #140 在维护者 Windows **精确 HEAD `8071ecdbbfcb5ea1cf20e62772f718f26de27f8d`** 上仅执行改动相关验收：`vp test run packages/runtime/test/published-runtime.test.ts` **12/12**，`vp check` **413 个文件格式通过、264 个文件零告警与类型错误**；均有非零退出保护。用户明确同意合并，PR #140 已 Squash 合并为 `main@38dea9628c1130f532736ccd76f8d4202d0dfa41`。此前 PR #139 的完整 `ready` 和 HTTP E2E 已通过，未重复执行。

D5b9b 从上述主线独立开发，修复 `PublishedRuntimeRefresher` 页面隐藏或停止时潜在的异步等待悬挂：若底层只读 Reader 忽略 `AbortSignal` 且返回永远不结算的 Promise，原有 `clearWatchdog()` 使超时 Promise 也不再结算，`start()` / `refresh()` 可能无限等待。此次仅在共享刷新器添加单个受控的本地取消完成机制，在 `setVisible(false)` 与 `stop()` 时完成等待，仍由既有 Runtime 撤下画面、废弃迟到结果，且不重新轮询。新建 **1 项**定向 Vitest 用例定义覆盖隐藏后重新显示再停止两条路径，使用故意不响应取消的 Reader 且不触发模拟定时器；此前关于迟到 200、404、超时与资源回收的测试继续沿用。

本轮尚未在维护者 Windows 执行新测试或静态检查，不将测试定义算作通过；只需该刷新器定向文件与 `vp check`，不重复运行完整 `ready`、HTTP E2E 和 React/Vue 构建。React/Vue 共用同一 Runtime，未改前端或工程 Schema。真实发布门禁仍无条件 HTTP 503，ADR-0070 Proposed，Issue #126 Open，不授权数据库、ACL、工业网关或设备写入。

## 2026-11-22 · D5b9b 合并与 D5b9c 双框架已发布多页面预览候选

维护者 Windows 提供 PR #141 精确本地 HEAD `7b8cc314b394d6a850ad5c33b5a7c9e27ecf1c8e`：共享刷新器 Vitest **18/18**，`vp check` **413 格式文件正确/264 文件零警告错误**。本轮明确同意合并，PR #141 已 Squash 合并到 `main@9bbad56e76ae9a9de83c193950ec29fbd2c13979`，没有重复运行上一批已通过的完整 `ready`、HTTP E2E 和双框架构建。

D5b9c 从该最新主线独立开发一项可直接使用的双框架功能：当前 React/Vue 的“已发布工程运行”静态预览始终调用无页面 ID 的 `publishedSnapshotSvg`，仅展示 `pages[0]`；共享 `svgDataUrl` 已经具备可信页面 ID 选择。候选复用此能力，在静态发布预览添加可见的“组态页面”选择器，两套 Web 使用相同的页面集合、切换与失效回退规则；只有经过只读发布响应校验的 `verified` 快照才能提供选项。多页面切换不触发新 GET、不加载编辑 head、本地草稿或模拟数值，也不将 `TagQuality.UNAVAILABLE` 提升为 GOOD。已选择页面在新发布快照中消失则回退该新快照首页；启动新工程/停止会话清除选择。

本批只改共享静态预览函数、共享 Runtime 1 项定向 Vitest 及 React/Vue 的对等页面，未修改服务器 Gate、Prisma、ACL、工业网关或生产发布许可。**尚未在维护者 Windows 执行新测试与双端类型检查**；只安排 `packages/runtime/test/published-runtime-view.test.ts` 的定向单测与一次 `vp check`。不存在已批准的真实多页面 RELEASED Lab 夹具，本次不请求创建。Issue #126 继续 Open、ADR-0070 Proposed，正式发布继续无条件拒绝。

## 2026-11-22 · D5b9c 已合并与 D5b9d FR-011 共享报警状态机候选

PR #142 维护者 Windows 在精确 HEAD `36c1ecd6d096e5403559a2f92fa6a50be6b846ba` 实测共享已发布多页面 SVG 定向测试 **5/5**、`vp check` **413 文件格式正确、264 受检零警告错误**；本轮明确同意合并，按该 SHA Squash 合并到 `main@228965e702e372d67737a9866f1af77107b3bc55`。没有重复执行此前已通过的完整 `ready`、HTTP E2E 或双框架构建。真实多页面 RELEASED OIDC 浏览器专项仍需独立合法夹具，不能由离线单测推断已通过。

D5b9d 从最新主线独立推进 **FR-011 的首个框架无关 Core 基础能力**，不再扩充同类发布拒绝测试。新增 `packages/core/src/alarm-state.ts`，以 SDD 已确定的四个生命周期状态实现纯函数 `transitionAlarmState`：首次触发、持续激活、确认、工艺条件恢复、恢复后确认及重触发分别区分；不存在报警实例时不能确认或恢复，未知状态和未知事件明确拒绝。共享 `index.ts` 导出稳定的状态、事件、中文标签及函数；新增 **8 项**单元测试定义覆盖正常、重复、重触发与非法操作。

本批不实现阈值、死区、延时、Tag 质量校验、数据源、报警持久化、服务端确认授权、审计或现场告警。没有修改 Vue/React 页面、Runtime 实时数据、Prisma/ACL、发布事务、工业网关与设备写入；**FR-011 总体依然规划中**。新分支的代码尚未在维护者 Windows 执行测试，定向 `alarm-state.test.ts` 和 `vp check` 为唯一必要新检查（有新增中文异常时按需补 `messages:check`），不能冒称通过。Issue #126 保持 Open，ADR-0070 Proposed，正式发布 Gate 不变且继续 fail-closed。

## 2026-11-22 · D5b9d 已验收合并与 D5b9e 报警事件回放候选

维护者 Windows 在 PR #143 最新精确 HEAD `11b8f90689415974a1c74db2d610b471007c4f73`（相对初始 HEAD 多一笔 `packages/core/src/index.ts` 的导出排版调整）执行 `vp test run packages/core/test/alarm-state.test.ts` **8/8** 通过，`vp check` **415 格式文件正确/266 受检零告警或错误**。经维护者明确同意合并，PR #143 Squash 合并到 `main@597a6eabde176f4b5d17dfb7eb685c253c71c2ea`。本轮遵守不做重复验证原则，没有重新运行此前已验收的完整 `ready`、NestJS HTTP E2E 或双端构建。

D5b9e 从最新主线继续 FR-011，新增共享 Core `replayAlarmEvents(events)`：对可信上游给出的报警生命周期事件序列从 `null` 开始确定性重放，输出最终四态与完整转换步骤 `sequence,event,before,after,changed`。重复输入保留事件位置但标记未发生状态变化；非法初始确认/恢复或非法事件整体拒绝，不返回部分轨迹；不修改原事件数组。提供 `index.ts` 公共导出与 **5 项**新定向 Vitest 定义。

本批仅为无副作用的内存回放基础，不是报警数据库、真实触发、持久化审计、权限授予或事故追溯。序列号只对应当前输入数组下标，不可用作服务器全局唯一事件 ID，尚无报警规则与 Tag 质量绑定或生产数据来源。**FR-011 仍未完整交付**。新分支还没有维护者 Windows 测试证据，仅请求 `alarm-replay.test.ts` 定向检查与一次 `vp check`，不重复全链验证。生产发布 Gate 仍无条件 fail-closed，Issue #126 与 ADR-0070 的独立发布安全障碍不因报警 Core 工作改变。

## 2026-11-22 · PR #144 Windows 定向验收、Squash 合并与 D5b9f 候选

维护者在 PR #144 精确 HEAD `3e44212868462bfbc2f86f64d6f973510429ef9f` 执行 `alarm-replay.test.ts` **5/5**、`vp check` **417 格式文件/268 受检零警告错误**，明确授权合并；GitHub 确认 Squash 至 `main@ed32c0807148cd3370f8213a7f9d113c34f0c81b`。没有重复执行完整 ready，也没有 GitHub CI 通过记录。

D5b9f 从已合并主线添加共享 Core 数值报警输入质量分类候选：GOOD 且数值有限方可返回 READY；UNCERTAIN/BAD/STALE 和非数值读数不能误入数值报警规则。新增 5 项测试定义，**尚无本批 Windows 实测**。此筛选不证明数据来源可信、时间新鲜、顺序完整，更不生成 TRIGGER/RECOVER/ACKNOWLEDGE、阈值或持久化审计。FR-011 仍规划中，正式发布门禁继续 fail-closed。

## 2026-11-22 · PR #145 Windows 定向验收与 D5b9g 纯时间窗口候选

维护者在 PR #145 `d41a4859fae150031f8fe96d45fd74c2e23e313e` 上执行 `alarm-tag-quality.test.ts` **5/5**、`vp check` **419 格式文件 / 270 受检零警告错误**、`docs:check` **90**。随后 GitHub 远端仅增加 `b896a1ca2b3779bad9c0724f2c05fa0a6111e322` 中测试 `toThrow` 断言的单行排版修改，已审查为无行为变化，但**没有在该远端最终 SHA 上重新 Windows 实测**。维护者明确同意后 PR #145 Squash 合并到 `main@cd7b9df5a92c0876bac02a7e7dda1af1c424f9e8`。

D5b9g 基于最新主线新增时间窗口纯函数，使用显式 `nowMs/maxAgeMs` 检查 `serverTimestamp` 并拒绝超龄与未来读数，复用既有 GOOD/有限数值筛选。新增 **6 项单测定义尚未 Windows 验收**，无默认年龄或工业规则。此步骤不验证来源、时钟赋值权和采集会话，更不实施报警触发、持久化、确认 API 或真实工业采集。FR-011 仍规划中，正式发布 Gate fail-closed 不变。

## 2026-11-22 · PR #146 合并与 D5b9h 同会话序列候选

维护者 Windows 在 PR #146 精确 HEAD `d4d1575e931a40d57a4a9fafe54d12f5c2abefad` 上验收 `alarm-tag-freshness.test.ts` **6/6**、`vp check` **421 格式文件、272 受检零错误或警告**、`docs:check` **90 份**及 `messages:check` **296 份**。经维护者明确同意，PR #146 Squash 合并至 `main@4729211eb48dd1914a4be9e22e1bae6a5dadcc11`，无需重复已通过的其他全链测试。

D5b9h 新增共享 Core 同一订阅会话的候选序列检查：只有外部已建立基线、相同 Tag 且序列号严格前进时才返回 READY。其他情形拒绝，不建立首个可信基线，也不判定跨会话顺序。新增 **6 项定向测试定义，尚无维护者 Windows 实测**。本批不改已存在的 TagStore 和业务端订阅流程，不涉及真实报警、持久化确认审计、阈值、网关或设备写入。FR-011 仍规划中，发布 Gate 继续 fail-closed。

## 2026-11-22 · PR #147 验收合并与 D5b9i 会话代次隔离候选

维护者 Windows 在 PR #147 精确 HEAD `c5ed85ffe34503b9c085ffa02c20433bf79c4a28` 上完成 `alarm-tag-sequence.test.ts` **6/6**、`vp check` **423 格式文件/274 受检零警告错误**、`docs:check` **90 份**及 `messages:check` **298 个自有文件**；GitHub 复核分支无其他提交、无合并冲突或阻塞审查。维护者明确授权后 Squash 合并到 `main@c3444faa00bbb74ffbcb8228e93e1d21cb118126`。

D5b9i 在此基线上增加纯函数会话代次检查，三份显式代次均匹配活跃会话才能继续原有质量/时间/序列筛选，拒绝迟到回调和跨会话旧基线。新增 **6 项测试定义，尚未取得维护者 Windows 实测**。本批不更改 Runtime 订阅或 TagStore，不意味着可信会话已建立、报警已触发或生产安全已验收。FR-011 与正式发布安全门禁状态不变。

## 2026-11-22 · PR #148 验收合并与 D5b9j 初始快照基线候选

维护者 Windows 在 PR #148 精确 HEAD `c7b63389bc41a61eb5b29dbb85f107cd9ec303e2` 执行会话代次定向单测 **6/6**、`vp check` **425 格式文件/276 受检零警告错误**、`docs:check` **90 份**、`messages:check` **300 个自有文件**；经维护者明确同意，PR #148 以 Squash 合并至 `main@9d11fedaf044598ccb57b1bc596ac2f3d2668d20`。

D5b9j 基于该主线增加纯函数初始快照基线建立：显式已核验来源标记、同代次 snapshot、全批合法且无重复、目标 Tag 数值质量与时间窗口通过，才提供只读基线。新增 **7 项定向测试定义，尚无本批 Windows 实测**。上游标记本身不是安全证明；本批不挂载可信服务端采集、工业网关或报警事件，不改变 TagStore、双端 UI、Prisma、权限或正式发布门禁。FR-011 仍规划中，发布 Gate 继续 fail-closed。

## 2026-11-22 · PR #149 合并与 D5b9k 同会话报警增量推进候选

维护者 Windows 对 PR #149 新增 `alarm-snapshot-baseline.test.ts` 完成 **7/7**，`vp check` **427 个文件格式正确/278 受检零警告错误**、`docs:check` **90 份**、`messages:check` **302 个自有文件**。本次远程最终分支在 PR 创建后增加了仅调整测试排版的一笔提交；经审查无业务行为变化。维护者明确同意后，PR #149 Squash 合并到 `main@f5fdc99a8247299aa76f77005594788c916f1ac4`。

D5b9k 基于该主线增加 `advanceAlarmTagDeltaBaseline` 纯函数，消费上游已核验的同代次 delta，整批校验后只在目标 Tag 的有效递增读数上创建新的冻结基线，其他拒绝不带数值或可沿用的旧基线。新增 **9 项定向测试定义，尚未取得 Windows 实测结果**。不改 TagStore、Runtime、Vue/React、NestJS、数据库、工业网关及发布门禁；来源认证、会话续接和失效清理尚待上游实际实现，FR-011 不能认定为生产报警能力。

## 2026-11-23 · PR #150 验收合并与 D5b9l 会话归约候选

维护者 Windows 提供 PR #150 定向测试 `alarm-tag-delta.test.ts` **9/9**、`vp check` **429 格式文件/280 受检零警告错误**、`docs:check` **90**、`messages:check` **304**。GitHub 审查 PR #150 远端额外一笔仅调整测试排版的提交，没有改变断言或业务逻辑；经维护者明确同意已 Squash 合并至 `main@83cf07da36ced869a26f6ebbdb1b992a6cad92f7`。该 Windows 日志没有包含 HEAD，不强行将其绑定到特定远程 SHA。

D5b9l 基于上述主线增加共享 Core 纯会话归约：等待快照、快照建基线、同会话增量推进、无目标更新、质量拒绝失效、显式时间超时失效、断连清除和旧会话回调忽略；重启必须使用严格递增代次。新增 **11 项定向测试定义，尚未维护者 Windows 实测**。不变更 TagStore、Runtime、Vue/React、NestJS、数据库或工业网关；仅是共享候选能力，来源认证、实际订阅、报警阈值、权限及不可变审计均未实现。

## 2026-11-23 · PR #151 Windows 验收合并与 D5b9m 本地托管候选

维护者 Windows 针对 PR #151 `alarm-baseline-session.test.ts` 执行 **11/11**，`vp check` **431 格式文件/282 受检零警告错误**、`docs:check` **90 份**、`messages:check` **306 个文件**。远端新增的最后一笔提交仅将测试数组改为单行格式，不改变断言或生产逻辑；维护者明确授权后，PR #151 Squash 合并到 `main@1c27139a205f8074beb83f64ea5b473457dc9c71`。

D5b9m 基于新主线新增 `AlarmBaselineSessionController`，同步保存每次纯归约返回的新基线，使用每会话独立的对象引用令牌过滤旧/伪造回调，在断连、拒绝和过期后自动清空持有的基线并撤销令牌。新增 **9 项定向测试定义，尚未 Windows 实测**，新版本不包含网络、定时器、可信来源认证或报警触发。仍须后续受控采集适配、时效调度、确认权限与不可变审计专项，FR-011 完整工业报警仍规划中。

## 2026-11-23 · PR #152 验收合并与 D5b9n 订阅适配候选

维护者 Windows 已在 PR #152 运行新增 `alarm-session-controller.test.ts` **9/9**、`vp check` **433 文件格式正确/284 受检零警告错误**、`docs:check` **90 份**、`messages:check` **308 文件**。远端最终多一笔仅调整测试排版的提交，无行为变化，经维护者授权 Squash 合并至 `main@ae0ed62b9fab5cf2f91a1999bd26603f778d64f0`。

D5b9n 从该主线新增可注入的同步只读订阅适配器，连接已合并的会话托管器和外部 `subscribe/every/nowMs` 契约，覆盖资源释放、断连/超龄失效、同步首次回调、旧闭包保护、安装失败和外部配置修改风险。新增 **13 项单测定义，尚无 Windows 实测**。该能力未接入可信设备来源、服务端采集会话、真实时钟定时器或 Vue/React；FR-011 的报警规则、确认权限和不可变审计仍未完成，发布 Gate 不变。

## 2026-11-23 · PR #153 Windows 验收合并与 D5b9o 资源清理重入修复

维护者 Windows 对 PR #153 的报警订阅适配测试 **13/13**、`vp check` **435 格式文件/286 受检零警告错误**、`docs:check` **90 份**、`messages:check` **310 个自有文件**均提供成功日志。PR #153 远程新增最后一笔仅针对函数签名和测试排版的格式化提交；在明确授权下 Squash 合并到 `main@7d82b3d2889db16c4b8423cd140e09e180d40bf0`。

D5b9o 在代码审查中发现外部取消函数重入可使旧基线在撤销前被新 `start` 复用，以及旧安装异常可能关闭新会话。最小修改 `AlarmSubscriptionAdapter` 的停止顺序、安装代次保护及异常回收判断，新增 **4 项定向测试定义**（累计本文件 **17 项**），并同步 SDD、代码映射、错误复盘与验收文档。**D5b9o 尚无 Windows 运行记录**；修复不证明外部取消函数成功释放真实网络/调度资源或可信工业数据源已经建立。FR-011 仍规划中。

## 2026-11-23 · PR #154 Windows 验收合并与 D5b9p 异常保留候选

维护者 Windows 对 PR #154（D5b9o）提供 `alarm-subscription-adapter.test.ts` **17/17**、`vp check` **435 格式文件 / 286 受检零警告错误**、`docs:check` **90 份**、`messages:check` **310 个自有文件**。原 `vitest(no-conditional-expect)` 警告经 E-086 修复得到后续零告警复验；远程无额外提交与未解决审查线程。维护者明确授权后 PR #154 Squash 合并至 `main@255c5a2ec3b88f0dd4dc54894cb6c03dda0aca6d`，不把没有本地 HEAD 的日志伪绑定特定 SHA。

D5b9p 基于该主线，审查发现取消周期和取消订阅同时抛错时第二个异常可能覆盖第一个，订阅原始失败后清理异常也可能覆盖原始原因。本批仅在现有适配器保留各异常对象，原单测 17 项增至 **20 项测试定义**，同步 SDD、CODEBASE_MAP、VALIDATION、AI_MISTAKES；**尚未运行新批 Windows 测试**。仍不新增工业来源认证、报警规则、数据库、业务授权或生产发布能力。

## 2026-11-23 · PR #155 Windows 验收合并与 D5b9q 读取时效保护候选

维护者 Windows 实测 PR #155 `alarm-subscription-adapter.test.ts` **20/20**、`vp check` **435 个文件格式正确/286 个受检零警告错误**、`docs:check` **90 份**、`messages:check` **310 个自有文件**。远程最终一笔提交仅格式化测试断言，审查无未解决线程，维护者明确同意后 Squash 合并至 `main@bec400c3cb8ad8cef22416712eaaf481e1e9105d`。这些统计来自维护者 Windows 日志，不冒充测试运行在协作环境。

D5b9q 基于该主线增强 `AlarmSubscriptionAdapter.snapshot()`：正在运行且已有基线时，每次对外读取均通过受控时钟重新检查已有时间窗口；即使调度回调延迟，过期数据也在读取时 fail-closed 清理并返回空基线。无基线等待期不读取时钟；时钟错误按原有异常路径停止资源。新增 **4 项单测定义**，本文件共 **24 项**，**尚无 D5b9q Windows 实测**。仍未实现可信设备来源、真实工业调度、报警事件/确认/审计及生产发布许可。

## 2026-11-23 · PR #156 Windows 验收合并与 D5b9r 超龄基线续接阻断候选

维护者 Windows 对 PR #156 `alarm-subscription-adapter.test.ts` 实测 **24/24**、`vp check` **435 格式文件/286 受检零警告错误**、`docs:check` **90 份**、`messages:check` **310 个自有文件**。远程 PR HEAD 没有额外提交，审查无未解决线程，在维护者明确同意后 Squash 合并至 `main@fe02273d38d3291c2483061dbe8990b6024deff0`；该日志不提供本地 HEAD，不虚构具体实测提交绑定。

D5b9r 基于上述主线，在共享 Core 会话归约器处理 delta 前先校验**旧基线**的新鲜度，防止周期调度和 `snapshot()` 均未执行时，被一条新鲜增量静默续接超龄序列。修改归约器及两份定向测试：会话归约器 **11→16 项**，订阅适配器 **24→25 项**（共新增 **6 项测试定义**）。同时更新 SDD、PROJECT_CONTEXT、CODEBASE_MAP、VALIDATION、AI_MISTAKES。**D5b9r 本批尚无 Windows 实测结果**，不声称源时钟、来源认证、真实订阅或工业报警已完成。

## 2026-11-23 · PR #157 Windows 验收合并与 D5b9s 底层增量时效候选

维护者 Windows 已对 PR #157 执行 `alarm-baseline-session.test.ts` **16/16**、`alarm-subscription-adapter.test.ts` **25/25**（合计 **41/41**），`vp check` **435 格式文件/286 受检零警告错误**、`docs:check` **90 份**、`messages:check` **310 个自有文件**。PR #157 远程增加一笔仅调整测试排版的提交，无审查阻塞；维护者授权后 Squash 合并至 `main@54cec31bd1e7a6c1ae0d1e1a0b3d2a128515e845`。该 Windows 日志未提供本地 HEAD，不假定已对特定远程提交逐字复验。

D5b9s 从这份主线检查独立导出的 `advanceAlarmTagDeltaBaseline`，发现直接调用时仍可跳过 D5b9r 的归约器旧基线时效保护。此次对低层 API 增加既有数值/质量/时间窗口筛选，补充 **6 项单测定义**，原 `alarm-tag-delta.test.ts` **9→15 项**。旧测试夹具基线时间由年龄 2000ms 调整为 1000ms，以确保其「有效增量」测试在既有 1000ms 窗口内合法，避免旧夹具无意依赖违规行为。本批还未取得新增 Windows 实测结果；FR-011 仍不是可用的生产工业报警功能。

## 2026-11-23 · PR #158 Windows 验收合并与 D5b9t 重复快照保护候选

维护者 Windows 验收 PR #158 的三份定向测试 `alarm-tag-delta.test.ts` **15/15**、`alarm-baseline-session.test.ts` **16/16**、`alarm-subscription-adapter.test.ts` **25/25**（合计 **56/56**），`vp check` **435 格式文件/286 受检零警告错误**、`docs:check` **90 份**、`messages:check` **310 个自有文件**。PR 分支增加一笔仅调整测试排版的提交，无业务逻辑变化；维护者明确同意后 Squash 合并至 `main@ac39b5876fa2f255d993b0e8665cad51fe675bff`。这些数据来自维护者 Windows 日志，不冒充协作环境已运行检查。

D5b9t 基于上述主线，发现共享会话归约器在已有基线时仍会用第二次同代次 snapshot 覆盖序列。最小修复增加本地拒绝原因 `SNAPSHOT_ALREADY_ESTABLISHED` 并清空基线，受控托管器/适配器既有失效路径负责撤销令牌和订阅。新增 **5 项单元测试定义**：会话归约器 **16→18**、会话托管器 **9→10**、只读订阅适配器 **25→27**，三份共 **55 项**，**尚无 D5b9t Windows 实测**。不新增设备来源认证、真实工业协议或自动报警、确认、不可变审计能力。

## 2026-11-23 · PR #159 合并与 D5b9u 失效态终止边界

维护者 Windows 对 PR #159 修复后的三个定向测试文件实际执行 **55/55**（18/18、10/10、27/27），`vp check` **435 格式文件/286 受检零警告错误**、`docs:check` **90 份**、`messages:check` **310 个文件**。GitHub 已核对 PR 最后仅追加测试排版提交，且无未解决审查线程、无合并冲突。维护者明确授权后 Squash 合并至 `main@8cbd1d721f8e2a2c7b83733ff64bdb88b28d0dd6`；E-091 的重复 snapshot 基线覆盖缺口和 E-092 旧断言阻塞均有本轮 Windows 定向回归证据，不推断全量 ready 或工业现场验收已完成。

D5b9u 从上述 main 继续核对：公开纯归约器在 `BASELINE_INVALIDATED` 后仅有空基线，直接调用者仍可复用同代次新 snapshot 复活状态，而受控 Controller 早已拒绝该路径。本批给失效状态增量增加只读 `invalidated?: true` 及后续固定拒绝 `SESSION_INVALIDATED`；新会话必须显式更高代次重启。归约器测试定义 **18→21**，托管器 **10**、适配器 **27** 不变，合计目标 **58**；当前无 D5b9u Windows 实测，不扩展到真实采集或报警规则。

## 2026-11-23 · PR #160 合并与 D5b9v 低层序列基线候选

维护者 Windows 实测 D5b9u PR #160 三份测试 **58/58**（21/21、10/10、27/27），`vp check` **435 格式文件 / 286 受检零告警错误**、`docs:check` **90 份**、`messages:check` **310 个文件**。合并前最新远程提交 `f8a5818786633c6d60b91dcf8c025d0f1246c186` 对此前 `cffdbf4e71e657b35be1fbe6ff21ff4af6e9371d` 仅有测试排版变化，经明确授权已 Squash 合并至 `main@8f09f296fc5c3fc5df1c6633939ce80414e137f8`。E-093 候选变更已完成本批 Windows 定向质量验收，尚不表示完整 ready 或真实工业安全验收。

D5b9v 基于该主线审查公开序列 API：`classifyOrderedNumericAlarmSample` 未复核先前基线时效，直接调用与相同代次包装可接受不合法旧基线。本批在底层增加旧基线质量、数值、时间窗口核验，并校正旧测试中年龄 2000ms 超过 1000ms 上限却标为合法的夹具。新测试定义：序列 **6→9**、会话代次 **6→7**，上层增量 15、会话归约 21、托管器 10、适配器 27 不变，共 **89 项**关联回归待 Windows 实测。生产报警、工业协议、来源认证及确认/审计功能未扩展。

## 2026-11-23 · PR #161 合并及 D5b9w 服务器时间倒退保护候选

维护者 Windows 已对 D5b9v PR #161 执行六份关联测试 **89/89**，`vp check` **435 个格式文件 / 286 个受检零警告错误**，`docs:check` **90 份**、`messages:check` **310 个文件**。GitHub 已核验 PR 原 HEAD `489cb9d101988519c0e75bf5570d4e73343fda7f`、8 个修改文件、无审查阻塞，按维护者明确授权 Squash 合并至 `main@0db4b4f48511a5d6d6e7606586a16f12c6500088`。Windows 日志未打印本机 HEAD，不虚构 SHA 直接绑定，也不把定向检查等同完整 `ready` 或工业现场验收。

D5b9w 基于上述最新主线发现：同代次较大序列号仍可能携带**更早但尚在有效窗口内**的 `serverTimestamp`，低层函数返回 READY，上层也会正常推进基线。拟在 FR-011 报警候选低层仅阻止服务端时间倒退，允许相同毫秒，`sourceTimestamp` 不参与排序。新增 5 项回归测试，预期六份关联测试由 **89→94**；无网关/PLC、NestJS/Prisma、React/Vue、报警触发或确认审计变更。D5b9w Windows 检查尚未实测。

## 2026-11-23 · PR #162 合并与 D5b9x 等待快照时效参数防护候选

维护者 Windows 已对 PR #162 的六份 Core 定向回归实际执行 **94/94**（序列 10、代次 8、增量 16、会话归约 22、托管器 10、适配器 28），`vp check` **435 个格式文件/286 个受检零告警错误**，`docs:check` **90 份**、`messages:check` **310 个文件**。GitHub 复核最后 HEAD `37a3e5a12521ad52105d0136b7a72edd27cfa29e`、11 个修改文件、无审查阻塞，维护者明确授权后 Squash 合并至 `main@fd783df24b3748870c4a4b3825886cfb560f7152`。用户 Windows 日志未提供本机 HEAD，不能虚构 SHA 绑定，也不能由定向测试推断完整 `ready` 或真实工业安全认证。

D5b9x 基于上述主线检查：等待首次快照时的 `CHECK_FRESHNESS` 绕过了 `nowMs/maxAgeMs` 参数校验，可能把无效调度时钟视作正常等待。此批仅在 Core 归约器显式检查这两项，非法参数立即终止代次；新增归约器、托管器、订阅适配器各一项回归，目标从 **94→97**，沿用原令牌失效及资源释放行为。尚未完成 D5b9x Windows 实测，不修改 TagStore、网关、双框架、NestJS、数据库或工业报警业务。

## 2026-11-23 · PR #163 合并与 D5b9y 时效检查基线归属校验候选

维护者 Windows 对 PR #163 六份 Core 测试实测 **97/97**（序列10、代次8、增量16、归约23、托管11、适配29），`vp check` **435 个文件格式正确/286 个受检零警告错误**、`docs:check` **90 份**、`messages:check` **310 个文件**。GitHub 复核远端最后仅增加测试排版提交，HEAD `9364ae11753ba22d642221f27249bf411fc623ec`，无未解决审查意见，维护者授权后 Squash 合并至 `main@2a0834c454e332ae2d9182748503f95039822091`。Windows 日志未显示本地 HEAD，不能伪称维护者对合并提交逐字本机验收，亦不能据此认定完整 `ready` 或现场工业安全验收通过。

D5b9y 基于该 main 静态审查发现：直接调用纯归约器对带有效质量/时效的错代次或错目标 Tag 基线执行 `CHECK_FRESHNESS`，可能返回 `BASELINE_UNCHANGED`；受控托管器正常路径并不主动产生这类错配。候选在共享 Core 归约器增加两项归属验证，失败后使用原失效态。新增两项纯归约器测试定义（23→25），其余关联测试不变，目标六份 **99 项**，尚未获得 D5b9y Windows 实测。没有工业网关、NestJS、Prisma、Vue/React、现场报警业务或发布权限修改。

## 2026-11-23 · PR #164 合并与 D5b9z 矛盾终止态清理候选

维护者 Windows 已对 PR #164 六份 Core 关联测试实测 **99/99**（序列10、代次8、增量16、纯会话归约25、托管11、适配29），`vp check` **435 个格式文件正确/286 个受检零警告错误**、`docs:check` **90 份**、`messages:check` **310 个文件**。GitHub 复核远端 HEAD `b87985092b60e45623ebcecf1c411526591b29fc` 较上批仅有一处测试排版提交，无冲突或未解决意见；经维护者本轮明确授权，Squash 合并至 `main@e8d36863b4887ad151f9e41affed4042556a02a0`。本机日志没有 HEAD，不伪称对 Squash SHA 的本机复验，也不将定向回归等同完整 ready 或现场工业安全验收。

D5b9z 从最新 main 审查公开归约状态发现：直接调用者可以构造 `invalidated: true` 与非空 `baseline` 的矛盾状态，原归约器在同代次终止、其他代次忽略时均原样回传旧候选值。仅在共享归约器入口对这种矛盾状态优先清空并返回冻结终止态，不影响正常终止态的引用稳定性。新增两项纯归约器测试定义，归约器 25→27，关联六份目标 **101 项**；尚无 D5b9z Windows 实测。没有改变 NestJS、Prisma、Vue/React、工业协议、实际报警触发、确认及审计。

## 2026-11-23 · PR #165 合并与 D5c0a 报警时间戳显式时区候选

维护者 Windows 已对 D5b9z PR #165 的六份 Core 定向测试实测 **101/101**（序列10、代次8、增量16、会话归约27、托管11、适配29），`vp check` **435 个文件格式正确/286 个受检文件零警告错误**、`docs:check` **90**、`messages:check` **310**。GitHub 核实最终 PR HEAD `c5b1a78c4879cbafbda7761a5e1c75640aa6dc1a`、7 个变更文件、无未解决审查意见或冲突；维护者本轮明确授权后 Squash 合并至 `main@25a468aa7fc45e0a09712c9295bebb04f6618459`。维护者日志未打印本机 HEAD，不能伪造精确提交绑定，定向结果也不是完整 ready 或工业现场认证。

D5c0a 基于上述 main 发现报警候选 `serverTimestamp` 对可解析但没有时区的字符串存在不同运行环境下的时间解释歧义。拟仅对报警候选 GOOD 数值强制明确 `Z` 或数值时区偏移，旧 `TagStore` 校验契约不变。直接公开函数对非法格式抛 TypeError；共享归约器用既有 `INVALID_INPUT` 终止，适配器沿用原资源清理。新增 5 项测试定义，八份关联测试目标 **119 项**，目前还没有 D5c0a Windows 实测。网关来源认证、受控时钟赋值、正式报警触发/确认/审计尚未实现。

## 2026-11-23 · PR #166 合并与 D5c0b 无效公历日期闭包候选

维护者 Windows 已对 D5c0a PR #166 的八份 Core 回归执行 **119/119**（时效7、初始快照8、序列10、代次8、增量17、会话归约28、托管11、适配30），`vp check` **435 个格式文件/286 个受检零警告错误**、`docs:check` **90 份**、`messages:check` **310 个文件**。合并前仅新增测试排版提交，远端 HEAD `319e424005cf0bb6a6c77f74037e85f5a93f8678`，无未解决审查线程；经维护者授权 Squash 合并至 `main@abc6c0913c1510da0797c2a6dd9acd6761c9370c`。维护者日志未打印本地 HEAD，不虚构对该 Squash SHA 的本机复测，也不把定向测试当作完整 ready 或工业安全验收。

D5c0b 从该 main 发现 `Date.parse` 即使在 `serverTimestamp` 携带时区时，也可能把不存在的日期（例如 `2026-02-30`）滚动到下月。仅在报警候选层增加公历日期真实存在校验，不动通用 TagStore 或双端协议。新增 5 项回归测试定义，八份关联目标 **124 项**，尚未完成 D5c0b Windows 验收。持续不接入可信源采集、正式报警触发、确认或审计。

## 2026-11-23 · PR #167 合并与 D5c0c 小时规范安全边界候选

维护者 Windows 已对 D5c0b PR #167 的八份 Core 定向测试执行 **124/124**（时效8、快照9、序列10、代次8、增量18、会话归约29、托管11、适配31），`vp check` **435 文件格式正确 / 286 受检零警告错误**，`docs:check` **90 份**、`messages:check` **310 个文件**。GitHub 核验 PR HEAD `1ccf2d7ac7a9fcd7a1cdb17bc71d892fdef9ce87`、11 个变更文件、无审查阻塞，按维护者明确授权 Squash 合并至 `main@1acb4b1d3750a67f6741ae7899d49c017b8946a8`。本机日志没有 HEAD，不虚构合并 SHA 上完整本机实测，也不把定向测试当作完整 ready 或生产工业安全验收。

D5c0c 从上述主线核对时间格式发现：Node/V8 把 `24:00:00Z` 解释为次日零点，符合部分 ISO 8601 语义但不符合 RFC 3339 §5.6 的 `00–23` 小时约束。此批仅在报警候选层明确使用后者，新增时效筛选、首次快照、直接增量、纯归约及适配器共 **5 项测试定义**，八份关联测试目标由 **124→129**；D5c0c 尚无 Windows 项目测试结果。通用 TagStore、工业网关、NestJS、Prisma、双框架、正式报警及审计均未修改。

## 2026-11-23 · PR #168 合并与 D5c0d 亚毫秒截断拒绝候选

维护者 Windows 对 D5c0c PR #168 的八份 Core 定向回归实测 **129/129**（时效9、快照10、序列10、代次8、增量19、会话归约30、托管11、适配32）；`vp check` **435 个文件格式正确/286 个受检零告警错误**、`docs:check` **90 份**、`messages:check` **310 个文件**。GitHub 核验 PR HEAD `97cc7e91eae4de44253e0319554fed64d5033c69`、无未解决审查或冲突后按明确授权 Squash 合并到 `main@93d3fe63b47c37a2c9ad72901920cbfe4ef33104`。维护者日志未提供本地 HEAD，不能将测试结果伪装为在该 Squash SHA 上执行，也不推导完整 ready 或现场安全验收。

D5c0d 从最新 main 检查到 `Date.parse` 将 4 位以上小数秒截断为毫秒，亚毫秒未来时刻及同毫秒内的时间倒退可能被局部候选判为有效；只在 Core 报警候选层要求小数秒最多三位，不修改通用 TagStore。新增六项测试定义，八份关联测试由 **129→135**，仍需维护者 Windows 实测。来源认证、受控时间赋值、报警确认和审计仍未开发完成。

## 2026-11-23 · PR #169 合并与 D5c0e FR-011 上游可信性待决

维护者 Windows 已对 PR #169 八份共享 Core 定向测试实测 **135/135**（时效10、快照11、序列11、代次8、增量20、归约31、托管11、适配33），`vp check` **435 个格式文件/286 个受检零警告错误**、`docs:check` **90 份**及`messages:check` **310 个文件**通过。GitHub 核对最终 PR HEAD `b9977f6f2d2cf0506eaa8580e8609b7143ee6b89`、12 个文件、无未解决审查意见/冲突，按维护者明确授权 Squash 合并到 `main@50148bfd5ce5f66bdf18c32009ce2b076ddb9e3f`。维护者日志未打印本地 HEAD，不能虚构对合并 SHA 的本机直接复测，定向门禁也不等于完整 ready 或现场工业安全认证。

D5c0e 先停止对时间格式与本地候选持续叠加未经必要性证明的防御补丁，集中整理 FR-011 **尚未确定**的可信采集入口、服务器时间赋值权、逐 Tag 序列是否连续、跳号是否丢帧、重同步及业务报警/审计边界。现有 TagStore 与报警候选代码只要求序列严格增长，不能擅自把 `5→7` 判断成失效；更不能认为跳号必然无损。当前仅提交设计待决清单和验收计划，**不改变任何代码和生产行为**，也不声称新的来源认证、网关或报警能力已交付。

## 2026-11-23 · PR #172 合并与 D5c0h 非连续业务序列契约回归

维护者 Windows 对 D5c0g PR #172 的 HEAD `ca3bf22a0b9877b6ce3dea5bb809d8a1228f6f23` 实测 `vp check` **437 个格式文件、286 个受检零警告错误**、`docs:check` **92 份**、`messages:check` **310 个文件**通过。GitHub 按明确授权 Squash 合并至 `main@e50d41e6bd546a25082fe889958839eb4199b1c9`。D1～D5 是待批准的架构推荐，并未因文档合并自动批准或获得工业安全实施授权。

D5c0h 不继续新增未经确认的可信入口协议，而先为当前已实现的业务序列语义补齐回归：`TagStore` 5→7 推进且迟到 6 无法覆盖，报警底层候选 5→7 在新鲜且时间非回拨时接受，直接增量 5→7 在调用方提供有效前提时接受，未核验来源仍拒绝。**这只是观察当前算法的行为，不证明传输连续性或来源身份真实性。** 本批只修改三份既有 Core 测试与验收文档；没有改变生产实现、TagStore 公共类型、React/Vue、NestJS、工业网关、数据库或设备写入。三个目标测试文件新增后合计 39 项用例定义，Windows 定向测试和质量门禁待执行。

## 2026-11-23 · PR #173 合并与 D5c0i 会话、订阅跨层回归

维护者 Windows 提供 D5c0h 三份共享 Core 定向测试 **39/39**、`vp check` **437 个格式文件/286 个受检零警告错误**、`docs:check` **92 份**和 `messages:check` **310 个文件**通过。GitHub 复核 PR #173 最终 HEAD `beffe5089bf475340f5a04078c2ee53eaffda8c6`，无审查阻塞后按明确授权 Squash 合并到 `main@6cee05def85e2d9026d43a633dca577ddbff2c96`。用户这次终端日志没有 HEAD 命令，因此不声称上述 Windows 测试在合并提交上直接执行。

D5c0i 在现有业务 Tag 序列允许 5→7 的前提下，进一步补充托管会话和只读订阅两个跨层测试：合法跳号仅推进本代次候选；未核验来源让当前会话 fail-closed，显式重启后旧回调不得改变新会话。**生产代码及 API 未修改；两份目标测试合计由 44 项增加至 46 项定义，Windows 验收待执行。** 正式可信来源、独立连续游标、跨进程时钟、缺口重同步、服务端报警事务及确认审计仍取决于 D1～D5 专项审批，没有开始工业采集或设备写入。

## 2026-11-23 · PR #174 合并与 D5c0j FR-011 S0 进程内模拟研究

维护者 Windows 实测 D5c0i 的两份 Core 定向回归 **46/46**、`vp check` **437/286 零警告错误**、文档 **92 份**、中文文案 **310 个文件**通过。GitHub 确认 PR #174 最新 HEAD `82f2300102c7be5fc4d8b4e16555cae735266a74`，经授权 Squash 合并至 `main@0297a74bd67a87a985f195b0d7c40d6697b886e2`；维护者本地日志未打印 HEAD，不能将 Windows 结果冒充合并提交的直接测试。

D5c0j 停止只增加 Core 单一状态的局部回归，改用**无网络、无真实设备、无业务写入**的独立 Node Lab，实际串联 `TagStore → AlarmSubscriptionAdapter`：进程内 GOOD 快照、合法跳号、过时序列过滤、未核验来源停止订阅、旧回调无效，显式返回身份与历史完整性**未证明**。新增一个 `.mjs` Lab 脚本与五项 Node 内置测试定义，不添加生产 API、认证字段、网络或工业网关，不修改共享核心行为、NestJS、Vue/React、数据库和发布安全 Gate。D1～D5 仍为待审批技术方案；Windows Node/Vite+/文档/中文专项待独立验收。

## 2026-11-23 · D5c0j PR #175 中文文案阻塞与 E-103 修复候选

维护者 Windows 首轮对进程内 Lab 实测 **5/5 Node 测试通过**，模拟诊断符合设计；`vp check` **439/288 零警告错误**，`docs:check` **92 份**，但 `messages:check` 因四个 JSDoc 类型注释缺中文失败（退出码 1），故 PR #175 **未完成全部门禁、尚不能合并**。D5c0j 仅为四处 `@type` 增加中文说明，保持原有模拟入口与测试不变；根因、防复发和待复验范围记入 E-103 / `docs/VALIDATION.md`。后续需在 Windows 最新 HEAD 重跑 Node 5 项、独立 Lab、Vite+、文档与中文门禁，再进行 PR 复核和新合并授权。生产工业认证、正式报警和设备控制仍未开放。

## 2026-11-23 · PR #175 合并、E-103 复验关闭与 D5c0k 自动 Lab 门禁

维护者 Windows 最终实测 D5c0j 的 S0 Node **5/5**、独立诊断、`messages:check` **312**、`vp check` **439/288 零错误警告**、`docs:check` **92 份**通过；GitHub 核验最终 PR HEAD `9f7fecfab4432f37e9be7ae882f5d481d5c8870f`，按明确授权 Squash 合并至 `main@54a3d4b9868474e94ecbed81f088cdd8c259710e`。E-103 四处 JSDoc 中文缺失问题已由 Windows 正式文案门禁复验关闭。原终端日志没有本地 HEAD，不能把上述检查声称为在新的合并提交直接执行。

D5c0k 为现有 S0 Lab 配置根命令 `pnpm run test:alarm:lab` / `pnpm run lab:alarm`，并将离线测试接入 `pnpm run ready`，不改变 `TagStore`、`AlarmSubscriptionAdapter` 代码、既有测试、任何公共协议或双框架工程行为。新增流程只演示无网络本地候选，禁止当成已认证工业网关、传输历史完整或正式报警已上线。当前仅生成 GitHub 代码候选，Windows 两条短命令、质量门禁及完整 `ready` 均待运行；D1～D5 仍待维护者明确安全决策批准。

## 2026-11-23 · PR #176 合并与 D5c0l 工业软件 UI 整体基线候选

维护者提交了 PR #176 的 Windows 日志：S0 Lab **5/5**、Vitest **863/863**、NestJS E2E **63/63**、React/Vue Web 构建、`vp check` **439/288**、文档 **92 份**和中文文案 **312 个文件**均有成功输出。GitHub 核对实际 PR #176 HEAD `ef26992f43c4eae6da2100a19a8d23be5da97b69`，包含维护者新增 `web-design-guidelines`、`tdesign-skills` 与锁文件记录（共 13 份文件），无未解决线程或冲突、Assignee `@adui-dev`，按明确授权 Squash 合并至 `main@a3bca59ba176eb6d367b12c9d0264405d589d397`。**上传日志停在 NestJS 最后构建阶段的 Prisma Client 生成，没有 `ready` 最终退出码，不能登记完整 ready 为 0。**

D5c0l 基于现有共享主题和三套仓库设计规范，启动工业 UI 双框架重设计：先覆盖主导航、模拟运行、发布静态只读预览与 SVG Studio 主框架，统一视觉层级、宽屏/窄屏、空态、可聚焦主内容及非现场控制标记。React/Vue 使用相同的共享 Runtime/Tailwind Studio CSS，不改变 TDesign 既有组件 API、16:9 中央画布、项目数据或服务端授权；设计基线见 `docs/UI_DESIGN_SYSTEM.md`。当前仅在 GitHub 候选分支修改样式与页面标记，Windows 构建、浏览器截图、交互及完整 ready 都待专项验收。

## 2026-11-23 · D5c0l PR #177 Windows 首轮浏览器回归与 TDesign 复用约束

维护者 Windows 日志表明 D5c0l `ready` 中的 Vitest **863/863**、Lab **5/5**、E2E **63/63**、双框架 Web 构建及文档 **93 份**等分项成功，但未包含最终 `ready` 退出码或本地 HEAD；随后 `test:browser` 在 React/Vue **1440×900、1024×768** 四组均仅 **16/19**，失败集中于左右固定侧栏及画布剩余宽度。定位到 UI 共享 CSS 末尾新增 260px/324px、≤1250px 的 238px/292px 覆盖原有 252px/320px。E-104 修复候选已撤销新覆盖、保持既有浏览器断言不变；`test:tags:browser` 和 `test:interop` 因命令链提前失败尚未运行。修复后 Windows 回归与质量检查待复验。

维护者进一步明确 **TDesign 已有组件必须优先直接使用，不重复造同职责控件、不无故封装**。设计基线 `docs/UI_DESIGN_SYSTEM.md` 已增加 TDesign/API 工具查证、Tailwind 只负责布局、工业自研 CSS 边界与回归契约。当前尚无可调用的 `tdesign-mcp-server`，不能猜测新组件 API；本轮仅修复布局及规范，不继续替换尚未核实的复杂文件/发布/草稿控件。

## 2026-11-23 · PR #177 合并与 D5c0m 全宽运行工作区及通用工具复用边界

维护者在 PR #177 的 Windows 最终 HEAD `7611dc27ac8ca70c19d80f29d1b4fae4725faec1` 运行 `pnpm run ready`，明确打印 **退出码 0**，此前 76/76 Studio 浏览器、双端 Tag CRUD/互通亦通过；GitHub 经明确授权 Squash 合并到 `main@76a2e697eba6d8034bc095e498328e68e0482edf`。三张真实截图显示运行与已发布页面留白、信息层级不够合理，Studio 固定侧栏和画布布局则须保留。

D5c0m 基于最新 main 只改共享 Runtime CSS 与 React/Vue 运行页展示顺序：宽屏把模拟工艺 SVG 提到首屏左侧，诊断和 Tag 置于右侧；两端 DOM 与视觉保持一致；已发布页在无有效快照时展示具有合理高度的受控空态。无新增 UI 封装、依赖或工业业务逻辑修改，Studio 252px/320px 与 16:9 不动。

维护者明确“工具”包含 **Zod、Day.js 等成熟第三方库**，而不只是 TDesign UI 组件。现有 Zod 4.6.7 已列入 Catalog，但 Day.js 尚未引入；本批已有日期显示可复用 Runtime 格式化入口，因此**不为避免几行既有代码而无条件引入 Day.js**。后续遇到真实重复能力先检查已有 Schema/库/工具链，再做最小迁移，所有新依赖必须准确维护消费者及锁文件。此批 PR 尚无 Windows 测试及实际新布局截图，严格保持 Draft 等待验收。

## 2026-11-23 · PR #178 合并与 D5c0n 发布只读页面 UI 控件复用

PR #178 在本地最终候选 HEAD `3f0998a5728015ea22ff3ffc0a34678e2fc32427` 已由维护者 Windows 执行完整 `ready` 及 Studio 浏览器、Tag 与互通验收，GitHub 按明确授权 Squash 合并至 `main@be5084ef9621f93fa8ede3cc539686d56c248db5`。截图显示全宽运行监控、发布空预览和 Studio 均符合本批改动方向，但未覆盖真实服务端已验证发布内容与身份失效情况。

D5c0n 在新 Draft 分支上直接复用 TDesign React/Vue 的 Button，替换已发布只读页三项原生按钮；现有 `input`、`select` 及 CDP 安全测试定位所依赖属性不改。新增 Runtime 共用的 `PUBLISHED_RUNTIME_EMPTY_HINTS`，七种状态展示具体且不误导为现场数据的提示；只增加静态状态映射测试和样式可读性，不新增依赖或重复封装控件。该分支 Windows 构建/浏览器专项未执行，PR 必须保持 Draft 待新一轮验收。

## 2026-11-23 · PR #179 合并，D5c0o 统一 @adui/theme 设计 Token 候选

维护者本次提供 PR #179 的 Windows 日志：`pnpm run ready` 中单测 864/864、NestJS E2E 63/63、双框架 Web 构建及文档 93 份均成功，随后 `test:browser` React/Vue 四组各 19/19、双端 Tag 与 JSON 互通成功；命令链按 `&&` 执行到最后，但日志未给本地 HEAD 和单独的 `$LASTEXITCODE` 数值。GitHub 无未解决 Review、分支可合并、Assignee `@adui-dev`，维护者明确授权后 PR #179 Squash 合并至 `main@33c594c61d6155b2bc782d6114ccae0e43d2e9d8`。截图也发现 Studio Tag 按钮仍重复且强调色过重；需待基础主题统一后另行优化，不以本批强改编辑器按钮行为。

D5c0o 已建立 `packages/theme` 的纯 CSS 工作区包，统一 V7 色板、工业状态语义色、字体刻度/行高、间距、圆角以及官方 TDesign 深色 CSS Variables；原 `packages/runtime/src/theme.css` 保留兼容导入，两个 Web HTML 开启 `theme-mode="dark"`，Studio 之前两份局部 TDesign 变量声明已去重，Tailwind 开始复用基础字号/间距刻度。**新分支仅为 GitHub 代码候选**：本环境不能用 pnpm 12.18.0 真实生成锁文件，必须先在 Windows 更新 `pnpm-lock.yaml`，再做双框架 TDesign 视觉和全部项目测试。发布运行的授权、报警、模拟数据质量与设备写入边界未变。

## 2026-11-23 · PR #180 合并与 D5c0p 共享主题等值迁移候选

维护者提供 PR #180 的 Windows 日志：`pnpm run ready` 执行到末尾，Vitest 70 文件/868 用例通过，其中 `theme-tokens.test.ts` 4/4；NestJS E2E 63/63、Vite+ 445 文件格式正确/289 受检零告警、Web/Server 构建和文档 93 份均通过。其后同一 `&&` 链上 React/Vue 双分辨率 Studio 76/76、Tag 管理与 JSON 双向往返通过。日志未单独打印本地 HEAD，验收绑定 GitHub 最终头 `e93eb74e16325c34e7daf29a793ba7fd17552059` 的差异核对。GitHub 已确认锁文件仅新增工作区 importer、无未解决评论、Assignee `@adui-dev` 且可合并；维护者明确同意后 PR #180 Squash 合并至 `main@8ff4ca82b8f983a32bbd9f98bdf99087b41877c0`。

D5c0p 基于上述 main 在共享 Runtime 样式做 19 处、共享 Studio CSS 做 11 处**原值不变**的字号、间距、字重与圆角 Token 替换；不触碰应用组件、状态、图元和服务器。静态比较两份 CSS 仅 30 行不同，Token 解析均为原数值，并加了导航/发布空态/工程列表回归断言。初版 CSS 断言误以为最后同名选择器就是目标，修复后改为收集所有规则，详见 E-105。**本批尚未运行 Windows Vite+、单元测试和浏览器验收；保持 Draft 待维护者验证。**

## 2026-11-23 · PR #181 合并与 D5c0q 属性面板/控件状态小批次

维护者 Windows 日志确认 PR #181 的 `vp check` **445 个格式文件、289 个受检零告警错误**、主题单测 **6/6**、完整 Vitest **870/870**、NestJS E2E **63/63**、文档 **93** 份以及 React/Vue Web 构建通过，服务端构建日志运行至 Prisma Client 生成。原始记录未单独打印最后退出码、机器本地 HEAD 或浏览器回归结果，故不把这些项目虚报为已实测；GitHub 核对 PR 最终头 `44cd8b562f5b0434172d1823531f7a780f00b919`、无未解决审查、Assignee `@adui-dev`，维护者明确授权后 Squash 合并至 `main@66c006de3fb915138ca79608afac5bb1b9c542a7`。

D5c0q 在独立功能分支继续等值迁移共享 Studio 属性面板的字号、间距和圆角，并为本地 hover 强调增加禁用态守卫；不修改 React/Vue 的 DOM、TDesign 组件 API、工程 Schema、工业数据质量、已发布只读读取、侧栏宽度或画布比例。新增两项 Runtime 主题回归定义，实际 Windows 工具链与双框架浏览器尚待维护者验收，PR 保持 Draft。

## 2026-11-23 · PR #182 已合并与 D5c0r 版本历史主题候选

维护者 Windows 对 PR #182 的 `ready` 质量链实际执行：`vp check` 445 个格式文件/289 个受检零告警，单测 **872/872**（主题 **8/8**），NestJS E2E **63/63**、文档 **93** 份及 React/Vue/Server 构建完成。第一次真实浏览器运行被本机 HTTPS 根证书信任阻断；恢复可信 CA 后 React/Vue 在 1440×900 和 1024×768 四组 Studio 测试 **76/76**，双端 Tag CRUD 和 React↔Vue JSON 全往返均通过，且失败退出检查未触发。日志未单独包含本地 HEAD，不能宣称直接测过合并 SHA。GitHub 确认 PR 最终头 `54ebf3236c39d2ab66f1ea68b055714a4d8e1ddb`、Assignee `@adui-dev`、零未解决审查；经明确授权 Squash 合并至 `main@62265b14f11d20580c0dd58123977fef8304ccdb`。

D5c0r 在此 main 上仅对共享 Studio 历史版本弹层做 **12 条 CSS 等值 Token 替换**，增加 1 项主题静态回归，保持版本业务动作、UI DOM、工业监控、工程 Schema 与画布尺寸不变；开发分支为 GitHub Draft 候选。GitHub 已逐行核对 CSS 声明及 Token 原值，但 Windows 构建和浏览器验收尚未运行。

## 2026-11-23 · PR #183 合并后转向 TDesign 组件复用审计

维护者在 PR #183 的 Windows 实际执行 `vp check` **445 格式/289 受检零告警**、主题专项 **9/9**、`docs:check` **93 份**及 React/Vue 1440×900、1024×768 四组 Studio 浏览器 **76/76**，相关失败退出检查未触发，`git status --short` 输出为空；日志未单独显示本地 HEAD。GitHub 核对 Draft PR #183 的最终 SHA `3c7cc6800ba095ca6134356ab927317672282a92`，Assignee 为 `@adui-dev`，无未解决审查，经维护者明确授权 Squash 合并至 `main@e252ecce8630e38e12a51bdef088ebb8b905c846`。

维护者明确指出旧 UI 在 TDesign 已有组件能力的情况下仍使用自有弹层和菜单，反复做 CSS Token 等值迁移不是优先方向。本批先以 `docs/TDESIGN_COMPONENT_AUDIT.md` 对应固定 React/Vue TDesign 版本审查组件能力与双端 20 处自定义 `details` 入口，调整 AGENTS 规则，制定从「页面管理 Dropdown」开始的分批替换与浏览器验收计划。**本 PR 为文档审计候选，不包含任何组件重构或 UI 行为变更；TDesign 组件 API 的项目专用 MCP 当前不可用，后续代码更改须先解决 API 验证前置。**

## 2026-11-23 · PR #184 合并与 D5c0t 页面管理 Dropdown 候选

维护者的 PR #184 文档验收日志确认 `docs:check` **94 个 Markdown 文件通过**。GitHub 核对该 PR 最终 HEAD 为 `1f41a45783b0f827060a805003bb5d0e7161efe4`（比初稿仅多一次表格格式化），Assignee 为 `@adui-dev`、无未解决审查且可合并。维护者明确同意后已 Squash 合并到 `main@343120d9019e28d59a254977c3bc6e70c5f7c4b1`。

D5c0t 从这个 main 创建独立分支，将 React/Vue 「页面管理」各 1 处原生 `details/summary` 改为本仓库已安装的 TDesign Dropdown + Button，并删除此入口的手工菜单定位 CSS。六条命令委托原有 Core 编辑器行为且保留禁用条件，未改工程 JSON/Tag/权限/安全边界；新增 8 项实际浏览器检查，历史版本、发布预检和文件草稿弹层暂不动。官方对应固定 tag 的组件 API/菜单项禁用行为已直接核对，但项目 `tdesign-mcp-server` 当前不可用；尚未在 Windows 执行本批 Vite+、类型或浏览器测试，PR 只作为 Draft 候选。

## 2026-11-23 · PR #185 合并；D5c0u 文件草稿 TDesign Popup 候选

维护者 Windows 对 PR #185 最终候选代码执行 `typecheck:web`（React/Vue/草稿存储/API Client 类型检查通过）、`vp check`（446 格式文件/289 受检零告警错误）、`docs:check`（94 Markdown 通过），React/Vue 1440×900、1024×768 Studio 四组真实浏览器分别 **27/27**（总 **108/108**），失败退出检查未触发。GitHub 最终 HEAD `9963000ac0cdd42dd281df928809922582b25c86` 比前一提交只变动 React 模板和浏览器脚本格式；Assignee `@adui-dev`、零未解决审查，维护者明确授权后 Squash 合并为 `main@63cce4d6a0824ae766a4b9f436e65665ad568030`。日志没有单独打印本机 SHA。

D5c0u 在新分支将 React/Vue「文件与草稿」原生 details 改为 TDesign Popup（固定版本 React 1.18.6、Vue 1.20.11）并清理旧浮层定位 CSS。保留所有原有按钮、本地文件输入、2 MiB 大小限制、IndexedDB CAS 和历史版本并发安全。同步更新文件导入导出、自动保存、并发与草稿 DOM 浏览器入口，新加 3 个普通 Studio Popup 回归点。静态核对仅确认源码范围，未在 Windows 完成新分支验证，仍为 Draft 候选。

## 2026-11-23 · PR #186 D5c0u 首次 Windows 回归与待诊断阻塞

维护者已实测 PR #186 的双端类型检查、`vp check`（446 格式/289 受检零告警错误）、文档 94 份、正常 Studio 120/120、JSON 双向互通、版本并发安全、React/Vue 历史草稿迁移均通过。真实 `test:multitab` 的 React 四个子场景成功后，首次切换到 Vue 时异步 `StudioPage` 未在 `.studio-workspace` 门禁内出现，命令退出码 1；**Vue 多标签页未验收**。当前仍为 Draft，不得合并。

源码已确认 Vue App 使用 `defineAsyncComponent`，两页导航通过 `Promise.all` 并发触发，但日志尚不足以把问题归因于 Vue 业务代码、TDesign Popup、Vite 资源、时序或环境。D5c0u 只增强浏览器脚本的异步导航失败分类，保留超时与全部安全断言；记录 E-106 待 Windows 重新运行并依据证据决定真正的最小修复。不重复已通过的前七项业务专项，也不把其他 Vue 浏览器通过冒充本次多标签安全通过。

## 2026-11-23 · E-106 动态导入失败已确认、CDP 状态追踪待复验

维护者第二次 Windows 复验 `node --check`、`vp check`（446/289 零告警）、`docs:check`（94）成功；`test:multitab` React 四阶段成功后首次 Vue 导航再次因 Studio 动态模块加载失败退出 1。浏览器观测模块请求=true、模块加载异常=true、未处理异步拒绝=true，但没有 HTTP 响应码，尚不能判定 Vite 预构建过期、HTTPS 或 Dev Server 网络故障。现有 PR #186 Draft 中仅新增双标签 CDP 同源模块 HTTP/网络错误类别观察，真实同时导航、原始超时、Schema、CAS、IndexedDB、授权和工业安全语义未修改。最新候选仍待 Windows 复验，不合并、不谎称根因已修复。

## 2026-11-23 · E-106 第三次定位：Vue Studio 模块 200，预构建依赖网络失败

PR #186 维护者最新 Windows：`node --check`、`vp check`（446 格式/289 受检零告警）、`docs:check`（94）均通过；`test:multitab` React 四场景成功，Vue 首次双标签 Studio 动态导入仍失败并退出 1。CDP 观察首标签 Studio 源模块 HTTP 200、Vite 预构建依赖发生尚未识别具体码的网络失败；次标签 Studio 模块 200、另有同源导航中断。排除“Studio 源文件根本未返回”这一解释，但**不能直接认定 Vite 504、缓存损坏、TDesign 生产组件错误或业务 CAS 问题**。

依照当前 Vue `App.vue` 的按需引入关系及 Vite 官方优化文档，在 PR #186 Draft 仅为 Vue 开发环境新增两个已安装 TDesign 包的 `optimizeDeps.include`，测试诊断额外保留安全格式化的 Chromium 网络错误码；实际双标签并发、CAS、安全门禁、HTTPS、业务应用和 React 配置均未改变。必须在 Windows 重启 Vue Vite 服务使优化选项生效，再执行受影响的类型、代码、文档与多标签页回归。当前所有新增修改均尚未实测，不合并 PR。

## 2026-11-23 · E-106 第四次定位：Chromium HTTP 缓存写入失败

维护者再次在 Windows 实际执行语法、Web 类型、Vite+（446/289 零告警）、文档（94）和普通 Studio React/Vue 120/120 均成功；`test:multitab` 在 React 四阶段完成后，Vue 首次双标签 Studio 导航失败。最新 CDP 明确报告首标签 Studio 源模块 HTTP 200、预构建依赖 `net::ERR_CACHE_WRITE_FAILURE`，次标签 Studio 模块 HTTP 200、未见网络失败。**已锁定失败类别为测试用隔离 Chromium HTTP 缓存写入，底层磁盘/权限/安全软件诱因尚不明**。正常运行监控截图显示过期 Tag 的降级状态，不证明 Studio 已加载，也不能据此判断工业实时采集质量。

PR #186 已回滚上一轮 Vue Vite 预构建配置猜测；最小修复候选只在浏览器多标签 Vue 测试进入导航前对两个 CDP 标签页设置网络缓存忽略，不影响 IndexedDB/BroadcastChannel、原有 CAS 安全测试、真实双标签并发、业务应用或 HTTPS。当前尚未 Windows 复测，保持 Draft 和主理人指派，需实际完成 Vue 多标签页全流程后才评估合并。

## 2026-11-23 · PR #186 合并与 D5c0v 本地版本历史 Popup 候选

维护者 Windows 对 PR #186 完成本批分层验收：`node --check`、`vp check`（446 文件格式正确/289 受检零告警）、`docs:check`（94 份）成功；较早的 `typecheck:web`、正常 Studio **120/120**、JSON 双端互通、版本并发安全和旧草稿迁移专项通过。最后 `test:multitab` 在 Chromium HTTP 缓存隔离后，React 与 Vue 各完成 **4 个安全阶段**（广播停写、无广播 CAS、墓碑重建、IndexedDB 故障恢复），命令无非零退出。GitHub 最终 PR 头 `c67bc33d1520b10a0a046e51d52213a8115bff0c`，经维护者明确授权 Squash 合并到 `main@1faca1a386c83314e24f245b7ea394c80f1c7cb0`；Windows 日志未单独输出本地 HEAD。已证实测试隔离绕过 HTTP 缓存后本轮通过，底层磁盘/权限/安全软件原因仍未证明。

D5c0v 基于合并后的 main，限定本地版本历史一个入口/框架：复用 TDesign Popup，保留原有 IndexedDB 历史业务、导入竞争和确认保护；对应真实浏览器历史辅助函数改为触发官方按钮，并新增 3 项普通 Studio 检查。未更改 Schema、Tag、服务端版本 API、OIDC、已保存发布预检或工业设备边界。仅做了 GitHub 静态源码核对，**本批 Windows 真实测试尚未执行，PR 只作为 Draft 候选**。

## 2026-11-23 · PR #187 已授权合并；D5c0w 全量 TDesign UI 迁移

维护者 Windows 对 PR #187 最终候选执行 `node --check`、`vp check`（446 格式/289 受检零告警错误）、`docs:check`（94 份）、`test:legacy:browser` 双端各三条旧迁移路径、`test:versions`、`test:versions:safety` 和 `test:release:preflight:browser`，均成功；此前普通 Studio 132/132 已通过。维护者明确授权合并，GitHub Squash Merge 至 `main@6c2200fe3d0419bb31f4226eec524e944d0c524e`。日志未单独提供 Windows 本地 HEAD，保留证据边界。

下一功能分支 `feat/d5c0w-tdesign-unified-ui` 按维护者新要求集中统一全部通用 UI 控件，**完成代码与测试适配后才统一要求 Windows 验收**，不再拆分多个小 PR。React/Vue 对等更换 Button、Popup、Collapse、Input、Select、Checkbox、Textarea、Upload、Dialog，并保持本地 JSON 不上传、旧版 SHA-256、IndexedDB CAS、服务端确认二次校验以及原有 OIDC 拒绝路径。SVG 组态画布及工业特殊交互继续自研；工程 Schema、后端服务、网关与工业写入权限未变。

**当前状态**：该分支代码及相关浏览器测试在 GitHub 提交，仍属静态候选。已阅读固定版本官方组件源码，未运行本机 Windows 浏览器、Vite+、Vue/React 全量类型或 Lab 测试；不得冒充完整验收通过。验收条件及未确认范围见 `docs/VALIDATION.md` 和 `docs/TDESIGN_COMPONENT_AUDIT.md`。

## 2026-11-23 · PR #188 D5c0w 首次 React 组件类型门禁反馈与最小修复

维护者 Windows `vp check --fix` 报 React Studio TDesign Button 拖拽 **3 个 TS2345**、React Studio 和已发布运行页的 Select 值隐式字符串化 **4 个 Lint 告警**（291 个受检文件），仅完成格式化，不能视为通过。已按 `AGENTS.md` 与 `AI_MISTAKES.md` 复盘并核对固定版本 TDesign Select 的联合类型；PR #188 候选只修改 React 两个页面：拖拽函数参数改为 `ReactDragEvent<HTMLElement>`，四处 Select 值回调仅接受字符串 ID。Vue/共享引擎/安全协议及业务流程未改；文档详见 E-109 和 `VALIDATION.md`。

修复尚未由维护者在最新 HEAD 运行 `typecheck:web`、`vp check`、双端浏览器专项；继续保持 Draft 和主理人 `@adui-dev` 指派，未授权合并。

## 2026-11-23 · PR #188 Vue 选择器真实类型检查阻塞（E-110）

维护者在 Windows 运行 `pnpm run typecheck:web`，React tsc 命令完成后，Vue `vue-tsc` 共报 **6 个 Select `@change` TS2322** 与 **1 个 Tag 模板 TS2339**，导致验收链提前终止，后续检查未执行。根因是双框架迁移时为 Vue Select 声明了过窄的回调参数类型，且在 Vue 模板中直接计算复杂 Tag 下拉候选项。已按固定版本 `tdesign-vue-next@1.20.11` 值域和项目 Vue 最佳实践，直接提交三处 Vue 文件的最小修复：回调以 `unknown` 接收、严格收窄为 ID/枚举；Tag 绑定选项由脚本 `computed` 生成，模板只绑定结果。保留 Vue/React 工程 Schema、Tag 规则、历史缺失占位和工业安全边界。**只有 GitHub 静态核对，Windows 最新 HEAD 类型/浏览器验收尚待实际执行**。PR #188 仍为 Draft、指派 `@adui-dev`，未经授权不得合并，详见 E-110 与 `VALIDATION.md`。

## 2026-11-23 · D5c0x Studio TDesign 控件密度与边框优化候选

维护者提交 PR #188 完成后的 Studio 截图，指出左侧图层区边框/焦点过于明显、右侧 Tag 行操作按钮过大及按钮尺寸不齐；本轮 `typecheck:web`、`vp check`、`messages:check`、`docs:check` 实测通过，并明确授权合并。PR #188 经 Squash Merge 合入 `main@30d1133e711361640e9b86bd89664a19aee6c085`，浏览器/安全专项仍待复验。

已建立 `feat/d5c0x-studio-controls-polish`，同步清理双端原生控件覆盖，按共享 Token 收敛 Tag 动作 28px 双列、输入边框、图层选中态和侧栏边界；增加 React/Vue 真实 DOM 的 Tag 按钮尺寸验收。不改工程 Schema、工业只读、OIDC/CAS、SVG 画布几何与 Core。新分支源码仅静态复核，Windows Vite+/浏览器尚未运行；后续在 PR 中维护 Draft 直至真实验收并另获合并授权。

## 2026-11-23 · PR #189 React 19 TDesign DialogPlugin 适配阻塞（E-112）

维护者 Windows 已验证 PR #189 的 React/Vue Web 类型检查、`vp check` 448/291 零告警、中文文案 318、文档 94 和四组普通浏览器 33/33；`test:tags:browser` 却在真实 Tag 删除 Dialog 确认按钮未出现时失败并中断后续测试。根目录 Catalog 使用 React/React DOM 19.3.1、TDesign React 1.18.6；固定官方源码及指南明确要求 React 19 导入 `tdesign-react/es/_util/react-19-adapter`，当前 `main.tsx` 遗漏此步骤，使插件式动态 Dialog 无法挂载。已将官方适配器导入加至 React 应用入口，补充双端 Tag 取消删除不写入浏览器断言，保留已绑定 Tag 删除保护与所有已存在的业务规则。**最新分支修复尚未实际运行 Windows 检查或浏览器验收；以上已通过的原日志不代表新提交已通过**。PR #189 继续保持 Draft，指派 `@adui-dev`，待实测并由维护者另行授权合并。

## 2026-11-23 · PR #189 Tag 浏览器首次 React 导航阻塞（E-113）

维护者在 React 19 TDesign 适配器候选后执行 Windows `typecheck:web`、`vp check`（448/291 零警告错误）、中文文案（318）及文档（94）均通过；`test:tags:browser` 则在首次 React HTTPS 导航阶段直接失败，未到 Tag 删除确认路径，其后专项未执行。初步定位为浏览器导航诊断不足，尚无实际 Chromium 网络错误码，不能断言是适配器、证书或缓存引起。根据 E-106 先前真实 `ERR_CACHE_WRITE_FAILURE` 证据，现仅在 `--tags` 临时 Chromium 的 HTTP 缓存上使用 CDP 隔离，同时为导航失败补充严格白名单网络/加载状态诊断。保持全部真实 Tag 删除取消/确认、绑定保护、CAS 及 HTTPS 约束。相关文档 E-113；本提交 Windows 实测待补，PR #189 仍为 Draft、Assignee `@adui-dev`、未授权合并。

## 2026-11-23 · PR #189 React Tag 最终删除失败与实例级弹窗定位候选（E-114）

维护者本轮 Windows `node --check` 成功，`vp check` 448/291 零告警；`test:tags:browser` 已通过 React 首次页面导航并运行至最终正常删除，导出工程 JSON 仍含测试 Tag，退出码 1，Vue/其他专项未开始。源码显示连续确认/取消后，测试仍选全局首个 TDesign Dialog 按钮；固定 React 1.18.6 插件销毁存在动画滞后，可能误点旧弹窗，但暂无浏览器实例级证据确认根因。候选补丁仅在真实点击前记录旧 Dialog、定位本轮新弹窗，并等待既有删除成功提示后导出，完整保留取消、绑定保护及 JSON 不存在断言。没有修改 React/Vue UI、Core、权限、持久化或工业安全边界。协作环境只完成 Node 22 选择器 2/2 模拟验证及源码静态检查；最新 HEAD Windows Vite+/浏览器与跨框架回归待维护者复验。PR 仍为 Draft、Assignee `@adui-dev`，未经授权不得合并。

## 2026-11-23 · D5c0y 合并后 Studio 历史和多标签页弹层回归修复候选

维护者在 PR #189 合并后独立运行回归，`test:versions` 和 `test:versions:safety` 均因等待本地版本 #1 载入提示超时而失败；`test:multitab` 在 React 广播和无广播 CAS 两阶段通过后，遇文件草稿 Popup 关闭超时；`test:interop` 以及普通 Studio 四视口各 33/33 通过。本轮日志未明确打印本地 HEAD。经检查固定 React/Vue TDesign 源码和测试，发现两处相符的时序风险：测试可能选择旧 Dialog 的确认按钮，以及 Popup 关闭动画中再次点击触发器而重新打开。分支 `fix/d5c0y-studio-popup-browser-regression` 仅修改浏览器测试的确认实例选择与外部 `mousedown` 幂等关闭，不改变真实工程、旧版本、CAS、IndexedDB 或工业业务。E-115 / E-116 已记录，最新 HEAD Windows 真实浏览器、Vite+ 和文档门禁均待复验；新 PR 保持 Draft 并指派 `@adui-dev`，未经另行授权不得合并。

## 2026-11-23 · PR #190 已合并，D5c0z Studio Tag 可访问性与窄屏门禁候选

维护者已完成 PR #190 Windows 双端历史版本创建/载入、自动保存安全、Origin 隔离、四阶段多标签页、旧草稿三类迁移及普通 Studio 132/132 回归；`vp check` 448/291 零告警，中文文案 318、文档 94 通过。PR #190 经明确授权 Squash 合入 `main@493a793614dbbe21c7d97a3c6400442de9d88bff`；原 E-115/E-116 浏览器超时阻塞已解除，内部竞态根因仍保留推断边界。D5c0z 新候选只增强 `test:tags:browser` 对两端 TDesign Tag 行的 1024px 最大长度 ID 换行、操作按钮不溢出以及 Chromium 真实 Tab 焦点顺序/`:focus-visible` 检查；使用临时 DOM 压测并恢复，不变更真实数据或生产 UI。最新 Windows 浏览器与完整质量链待验收，PR 只保持 Draft，指派 `@adui-dev`。

## 2026-11-23 · D5c1 全新 UI/UX 单 PR 重设计（待统一最终验收）

维护者已提供 PR #191 最新 HEAD `031f496d68782bbd0beacea87cca171d588dbe9b` 的 Windows 验收：双端 Tag 长 ID/键盘焦点/CRUD、Studio 132/132、跨框架 JSON 往返、Vite+ 448/291、中文文案 318、文档 94 均通过；PR #191 经明确授权 Squash 合并至 `main@66c14fd067dea7c20cf69a085ab004a83d307081`。此后维护者明确要求完全放弃旧版 UI/UX 视觉结构、使用内置 `ui-ux-pro-max`、**所有设计和测试适配在一个 PR 内完成、最终只统一验收一次**。

独立分支 `feat/d5c1-full-ui-ux-rebuild` 以已合并的 #191 主线为基线，重新定义 `@adui/theme` 为浅色工作区与深色 SVG 舞台，重建独立 84px 功能导航、运行监控主工艺画面、已发布运行的只读两栏空间、Studio 图元/画布/属性层级以及 `test:ui:browser` 十二场景浏览器验收。当前仍保留 V7 原始 Logo、TDesign 官方控件、React 19 适配器、Vue 生命周期、共享 Core 和工程 Schema、252/320 侧栏与 viewBox、IndexedDB CAS、OIDC/发布只读边界。新的主设计文档见 `docs/UI_DESIGN_SYSTEM.md`。本批尚无 Windows 新 UI/UX 或完整 ready 实测，不能据先前结果判定其通过；单一 PR 应保持 Draft，指派 `@adui-dev`，未经单独授权禁止合并。

## 2026-11-24 · PR #192 加入 FUXA 竞品参照与 Tag UI 任务重划分

维护者给出 320px 属性侧栏截图，要求停止将 Tag 目录、描述、逐条操作及全部新增字段永久堆叠在一起，并提供 FUXA 开源仓库作为参照。已按 FUXA Editor/Connections 的任务隔离思路调整 React/Vue：侧栏是轻量可搜索的元数据目录，新增与编辑打开独立宽 TDesign Dialog，必填反馈就近展示，编辑 ID 锁定；删除仍走现有受控确认与共享 Core 绑定保护。修改和浏览器用例全部留在唯一 PR #192；尚未在 Windows 实测，不能据此宣称完整 UX 已验收。

## 2026-11-24 · D5c1 默认画板 1920×1080，Figma 交互模式纳入单 PR #192

维护者进一步明确“参考不限于 SCADA，Figma 也可以；画布默认 1920×1080”。已在共享 Core 增加 Studio 专用默认 1920×1080 工作区，React/Vue 从相同 Core 导出使用；只读水处理原工程和旧项目仍保留各自原有尺寸，新增空白页仍继承当前页。画布继续使用 SVG viewBox + CSS 视口自适应，绝不把 1920×1080 当成固定浏览器元素尺寸。

已调整双端页面尺寸文案、Core 专项三组测试与 UI 12 场景画板边界断言，并同步需求/设计/验证文档。下一步只在 #192 内完成设计/测试问题收敛，待最终统一验收，任何先前 PR #191 成功不代表本分支已经通过。

## 2026-11-24 · PR #192 基于两张 Figma 实际截图重组完整工作区

维护者要求直接改造并深入研究 Figma，两张截图分别为浅色工作区首页（侧栏/可用文件）和编辑器（左 Pages/Layers、居中画板、底部工具、右 Design 属性）。已阅读 Figma 官方 UI3 信息架构、左侧导航、右属性、缩放及重新设计说明；不复制 Figma 源码或资产。

#192 新增工作台首页并与 React/Vue 三个现有功能真实跳转，未编造最近文件；工作台导航184px，Studio 紧凑导航52px。Studio 页面管理移到236px左侧面板，四种已有图元创建按钮置于画布底部，288px右侧仍为上下文属性/Tag。中央改为中性灰背景 + 带留白的白色 1920×1080 画板；Core 为 Studio 可选 light SVG，仅编辑预览受影响，Runtime/发布默认 dark。新首页初始呈现时，SSE 浏览器测试必须先真实导航运行页面，原连接/质量/断线断言不降级。新增浏览器16视图、Studio 位置和面板门禁及 Core/Runtime 单元测试候选。

**现阶段均为远端候选实现，未运行本次代码的完整 Windows/Chrome 质量链；PR #192 保持 Draft 且需要最终统一验收才可申请合并。**

### 2026-11-24 · 维护者授权废弃历史 UI 像素约束

当前唯一 Draft PR #192 采用新工作空间布局：工程示例优先的文件列表、Studio 顶部横向导航、可调整左右面板、中央画板及底部创建工具，缩放回归视图栏。此前 52/236/288 和 252/320 固定值仅是历史设计记录，不再作为视觉门禁。最新候选待实机统一验收，数据与工业安全契约不变。

### D5c1 · 全工作区信息架构与画布交互收敛

模拟监控与发布预览统一使用顶部导航，独立诊断及控制侧栏；Studio 主选定位、实际百分比、固定屏幕手柄、画布 V/H 快捷键双端共享语义。PR #192 仍保持 Draft，开发候选未完成实机验收。

面板增加真实指针拖动及键盘分隔条；画布点击后可直接使用 V/H。共享视区数学候选已在独立 Node 环境执行 10/10 测试，非全量仓库测试；Windows 与浏览器验收尚未执行。

### D5c1 · Pixso 参考工作台

维护者确认绿紫浅色工作台与精密 Studio 视觉方向。双端候选复用共享工作台目录和搜索，采用真实内置 SVG 缩略图、快速入口和工程卡片；不新增尚未实现的设备驱动、协作或历史趋势入口。Studio 更新真实操作工具图标和选中视觉，保留原工程、安全及编辑逻辑。PR #192 继续 Draft，完整验证尚未执行。

### D5c1 · 工作台真实工程操作与总览示例

PR #192 的候选已增加独立空白工程、JSON 校验导入、本地真实草稿目录、图层/图元库模式、属性空态和新版可编辑工业 SVG。独立总览示例使用三个已有模拟 Tag；不覆盖原示例或已保存工程，不新增工业写入或虚假设备状态。完整 Windows 工程质量与视觉验收仍待执行。

### D5c1 · V7 品牌与明暗主题

维护者确认继续原 PR #192 优化主题。候选按实际 V7 品牌包恢复科技蓝、替换导航透明明暗标识，统一 TDesign 反白文本、弱操作按钮、状态语义与深色应用外壳。偏好只保存在当前浏览器，工程画板和 Schema 不变。已核对品牌文件哈希与静态对比度；完整门禁、32 场景 Chromium 和截图待维护者统一验收，保持 Draft。

### D5c1 · 图标与画板收尾候选

按维护者真实明暗截图调整：复用现有 TDesign 图标依赖；修复深色导航选中前景与运行消息条固定浅色背景；默认 Studio 1920×1080 适应边距由每侧 48 缩至 8 CSS px，保持等比显示、工具栏独立和原工程尺寸。PR #192 继续 Draft，等待统一实机验收。

### D5c1 · 工作区网格铺满

根据维护者澄清，修复 Studio 底部独立工具带网格断层，使用共享视口周期/相位计算延续至工作区边缘，保留 1920×1080 默认画板和原适应留白。PR #192 保持 Draft，浏览器回归待验收。

### D5c1 · 连续工作区收尾

维护者确认底部及左上接缝仍需消除。React/Vue 共享布局改为单一 SVG 连续网格、真正悬浮底部工具栏和统一标题高度；删除前一轮的工具带相位补画逻辑。工程 Schema、48px 适应边距、1920×1080 默认画板和原有安全边界不变。PR #192 维持 Draft，完整实机验收待执行。

### D5c1 · 官网扫屏动效与深色画板

按维护者澄清，新增 TDesign 官网 animation.less 对应的 8 度斜切双向扫屏，并让 Studio 工程预览随主题变更底色、文本与状态色，保留新版设备和指标造型、1920×1080 默认尺寸、工程 Schema 及既有运行时默认 SVG。原 PR #192 保持 Draft，实机验收待执行。

### D5c1 · 工程名称与视图工具

按维护者截图增加工程显示名称及重命名入口，工作台按名称或 ID 搜索本地草稿，统一视图按钮高度；保留原生搜索清空提交。新增名称为可选工程内容，旧文档不补字段；旧版读取器不接受新字段，需同步部署，服务端目录名称未修改。原 PR #192 继续 Draft，实际质量门禁待运行。

### D5c1 · 通用图标规范

PR #192 内统一 React/Vue Studio 通用操作图标为 TDesign，工业设备三项使用共享本地 SVG 作为语义例外，明暗主题继承前景，不增加依赖；工程内容与工业安全边界不变。继续保持 Draft，最终统一验收。

### D5c1 · 菜单交互与路由评估

顶部菜单裁剪及工程管理拒绝后弹层卸载候选已修复，保持 PR #192 Draft。当前应用导航仍是 React state / Vue ref 的视图切换，不是真正 URL 路由。建议正式引入 React Router / Vue Router，共享路由语义、直接访问和刷新策略、离开编辑时草稿保护及运行订阅释放；依赖 Catalog 和锁文件需由实际 pnpm 解析生成，不手写锁文件。路由尚未实施。

### D5c1 · 工作区路由候选实施

维护者授权直接修改仓库。原 PR #192 接入 React Router / Vue Router Hash 模式，统一实际工作区路径与本地工程路由，保留安全边界。Catalog 已声明版本，锁文件须经真实 pnpm 更新；当前不满足最终质量门禁，保持 Draft。

### D5c1 · 下拉菜单去卡片化

维护者要求移除下拉中的嵌套卡片。双端文件与草稿使用紧凑文本菜单，顶部其他 Popup 与视图设置统一单层浮层，版本和工程列表使用分隔线。原有业务和安全契约保持不变，PR #192 继续 Draft；Router 依赖锁文件及完整实机验收仍待完成。

### D5c1 · 集中验收首轮阻塞

维护者本机已安装 Router 并通过冻结锁文件安装，首次 ready 阻塞于旧 Studio CSS 路径，UI 专项阻塞于 React 浅色运行监控导航对比度。E-123 / E-124 候选修复继续留在 PR #192，保留本地真实 pnpm 生成的锁文件；远端锁文件仍待维护者同步。PR 保持 Draft，未完成最终验收。

### D5c1 · 普通 Studio 浏览器回归阻塞

依赖锁文件已由维护者提交，E-123/E-124 原阻塞复验解除，32 项 UI 场景通过。普通 Studio 四视口 308/312，E-125 文件文本菜单样式候选修复留在 PR #192；剩余浏览器专项待执行，保持 Draft。

### D5c1 · E-125 对齐诊断已定位

维护者本机最新诊断确认 20 个按钮尺寸等全部符合规范，失败为浏览器起始对齐计算值 flow-start 与测试预期 flex-start 不一致。候选修正测试序列化兼容并追加真实文本位置验证，正式 UI 不变。仍保持 PR #192 Draft，等待真实浏览器四视口及剩余专项回归。

### D5c1 · 普通 Studio 312/312 与 Tag 专项阻塞

维护者在 Windows HEAD `c31c86ef1bf25e51987251fe277bade1de38c027` 通过 Vite+、95 份 Markdown 及双端四视口普通 Studio 全部 312 项断言，关闭 E-125。Tag 专项首次失败于 React Dialog 宽度，E-126 候选仅等待稳定视觉尺寸并增强诊断，600px 门槛及正式 UI 不变。PR #192 保持 Draft，剩余专项未完成。

### D5c1 · Vue Tag 初始挂载阻塞

维护者 Windows HEAD `bd9e699d95890a5a06ec0d10d4ccc5e09e476ab6` 通过 Vite+、95 Markdown 和 React Tag 专项；Vue 仅初始目录 noSidebarForm 断言失败。E-127 候选明确 Vue Dialog 的 body 挂载与懒加载，补充关闭销毁等待及编辑弹窗复核，保留所有原业务断言。PR #192 保持 Draft，双端 Tag 与后续八项专项待真实复验。

### D5c1 · 七项专项通过，剩余 SSE 双项

维护者在 Windows HEAD `a5ff6a855e79d8b6d8a4306545c138ec752f96b8` 实测脚本语法、Vite+ 456/298 零警告错误、95 份 Markdown、双端 Tag 全流程、双框架 JSON 互通、历史版本及安全、多标签页各四阶段、历史迁移各三路径、发布预检双端全部通过。E-126/E-127 原验收阻塞已解除。 SSE 在 HTTP 首页预检处失败，而两端本机 Vite+ 均为 HTTPS。E-128 候选统一目标协议、修正运行监控 Hash 路由并补齐本机 HTTPS 故障代理；PR #192 保持 Draft，待代理单测与两个 SSE 专项实机通过。

### D5c1 · UI/UX 重设计完成累计验收

维护者 Windows 最终日志：两份 SSE 脚本语法检查、Vite+（456 格式文件、298 受检零警告错误）、95 Markdown、协议配置 6/6、代理单测 5/5 均通过；React/Vue HTTPS 15173/15174 的普通 SSE 心跳、Tag 过期、静默重连、资源清理及真实下行阻断、STALE、主动重连、连接回收均通过，九项功能专项累计完成。最终日志未单独打印本地 SHA；GitHub 核对候选 HEAD ae249f55d372fc3babb2aec8011fdca45c62f99e 相对 85f30ff7 仅有条件语句格式化，无语义改动。维护者明确同意合并。 前序 900 项单测、63 项 E2E、32 项 UI 场景、312 项 Studio 回归均已有通过证据。E-123 至 E-128 对应阻塞已关闭。按授权进入合并流程，后续以实际 main 为基线继续开发；未宣称最终提交单次完整 ready 或现场工业安全验收。

### D5c2 · FR-012 只读历史趋势前置

PR #192 已按维护者授权 Squash 合并至 `main@c1d61982b13dc4bc61d31845e21795ce521ad614`。下一批仅推进共享 Core 的本地只读历史选择与质量保留投影；FR-011 D1～D5 保持待批准。未增加实际归档、服务端 API、数据库、真实工业网关或 UI；目标 8 项定向测试，尚待 Windows Vite+、Vitest、文档与中文门禁。

### D5c2 · Windows 定向验收完成（PR #193）

维护者 Windows 实测 D5c2 定向验收通过：Vite+ 458 个格式文件、300 个受检文件零警告错误，历史查询 8/8、TagStore 6/6，合计 14/14；中文文案 327 文件、Markdown 95 份均通过。最终日志未打印本地 HEAD；GitHub 候选 b51b8e9e6ce40a8a886c261d011ff186cf1c9c4e 相对初始候选 7f6bbe1d 仅测试排版变化。维护者明确同意合并。仅证明定向本地契约及既有 TagStore 回归，不代表全量 ready、持久化历史或现场工业验收。

### D5c3 · FR-012 有界本地历史缓冲区候选

PR #193 经维护者明确授权 Squash 合并至 `main@ac0fb3773e6f5618a87d49432e6be3b534b9abeb`。本批新增本地历史缓冲区及 11 项定向用例定义（含稀疏数组和源时间长度边界）；容量不足拒绝整批，显式清理单调边界，拒绝运行时派生质量，保留真实采样原始质量。无网络、数据库、依赖、Runtime、双端界面或工业安全边界修改。Windows 最新候选尚待定向验收。

### D5c3 · E-129 Lint 警告候选修复

Windows 301 文件零错误、1 项 no-new-array 警告；PR #194 仅改稀疏数组测试构造并补充空位断言，保持原 11 项缓冲区测试与全部业务门槛，生产代码不变。待 25 项定向测试及质量门禁复验，保持 Draft。

### D5c3 · Windows 定向验收完成（PR #194）

维护者 Windows 实测：Vite+ 459 文件格式正确、301 个受检文件零警告和错误；历史缓冲区 11/11、历史查询 8/8、TagStore 6/6，共 25/25；中文文案 328 文件及 Markdown 95 份全部通过。日志未独立打印本地 SHA；GitHub 最终候选 54b116e64a96acad12d0af75bbe9c23898c9b4f7 相对 069c63b9 仅三份 TypeScript 文件格式化，无业务或测试语义变化。维护者明确授权合并。 E-129 已关闭，进入授权合并流程；FR-012 正式归档与 FR-011 安全决策仍未交付。

### D5c4 · FR-012 本地历史采样策略候选

PR #194 已经维护者授权 Squash 合并至 `main@b4a29b89b74be37c2cc63aee60739e8ef0e83bd2`。新批增加单 Tag 本地采样策略，质量及数值可用性优先，显式周期和可选绝对变化阈值，以成功进入内存缓冲区为基线；写入失败不推进观测或记录基线。新增 13 项定向用例定义，Windows 待验收。生产网关、真实归档、正式报警、双端 UI、数据库与发布安全门禁不变。

协作容器 Node.js 22.16.0 使用独立 node:test 驱动运行 13 个对应采样场景，13/13 通过、0 失败、0 跳过；受测 tag-history.ts 与 tag-store.ts 的 Git Blob SHA 分别为 372572d59850f021e5b732ade763bef9b9566c2b 和 78e22557523275fecb9e6172cc6b02230c60c58b，均与远端候选一致。GitHub 域名在容器无法解析，未直接克隆完整仓库；独立 Node 测试不等同正式 Vitest、Vite+、全量 ready 或真实工业归档验收。

### D5c4 · Windows 定向验收完成（PR #195）

维护者 Windows 实测 D5c4：Vite+ 460 文件格式正确、302 个受检文件零警告和错误；采样策略 13/13、历史缓冲区 11/11、历史查询 8/8、TagStore 6/6，共 38/38；中文文案 329 文件、Markdown 95 份全部通过。日志未独立打印本地 SHA；GitHub 最终候选 27786fc8ec54fd7fc43ca19863158840520c6f1c 相对 62f59651 仅测试格式化。维护者明确授权合并。定向测试不代表完整 ready、生产采集、持久化归档或现场工业安全验收。

### D5c5 · FR-012 本地归档确认候选

PR #195 经维护者授权 Squash 合并至 `main@cadf44b854688be2ae8b4bb40633b32dfdcc3751`。本批新增不可变单在途归档批次及本地身份确认，未确认记录保留，确认只移除前缀。新增 8 项定向测试定义；未引入依赖、数据库、API、设备写入、正式报警、Runtime 或 UI 修改。尚待 Windows 正式验收；对象身份不证明实际持久化。

协作容器 Node.js 22.16.0 独立 node:test 验证：新增归档对应 8 项及既有采样对应 13 项，共 21/21 通过、0 失败、0 跳过。受测 tag-history.ts、tag-store.ts 的 Git Blob SHA 分别为 28a2cc4e90135ebdf658ed9ff67ed701dd77632b、78e22557523275fecb9e6172cc6b02230c60c58b，与远端完全一致。首次仅 strip-types 参数不能处理已存在的 TypeScript 参数属性，未执行用例；切换 Node 支持的 experimental-transform-types 后实际通过。容器 GitHub 域名解析失败、无 Vite+，独立原生断言测试不等同仓库 Vitest 或完整 ready。

### D5c5 · E-130 Lint 警告候选修复

PR #196 的归档冻结测试无参数 toThrow 触发 E-003 同类警告；改用 Reflect.set 明确验证写入拒绝，保留其余不可变性与归档安全断言，生产代码不变。待 Windows 定向 46 项及质量门禁通过，PR 保持 Draft。

### D5c5 · Windows 定向验收完成（PR #196）

维护者 Windows 实测 D5c5：Vite+ 461 文件格式正确、303 个受检文件零警告和错误；归档 8/8、采样 13/13、历史缓冲区 11/11、历史查询 8/8、TagStore 6/6，共 46/46；中文文案 330 文件及 Markdown 95 份全部通过。日志未独立打印本地 SHA，当前远端候选为 73a06349e114a73465dd6551723820eb02cd589b。维护者明确授权合并。定向测试不代表完整 ready、生产采集、真实数据库持久化或现场工业安全验收。 E-130 已关闭，进入授权合并流程。

### D5c6 · FR-012 历史持久化协调候选

PR #196 经维护者授权 Squash 合并至 `main@98bfc2791e8c1f231107f2408bf1e2e18b83f661`，E-130 关闭。本批新增本地异步协调器、复合幂等键与持久化端口，9 项新增定向用例。协作容器 Node.js 22.16.0 独立 node:test 共 30/30（新增持久化 9 项、既有归档 8 项、采样 13 项）通过，0 失败。新增测试采用原 Vitest 用例逻辑及 Node 断言适配（仅替换测试入口及相对导入）；既有归档、采样为此前独立对应场景。源码本地 Git Blob：tag-history-persistence.ts 9a9d52cfbaec98c7ca82cee942a762df953b0d54、tag-history.ts 28a2cc4e90135ebdf658ed9ff67ed701dd77632b、tag-store.ts 78e22557523275fecb9e6172cc6b02230c60c58b；新增仓库测试还原导入后的 Blob f5e514878ad8306431c4d107149bfc3665e07dce。未运行正式 Vitest、Vite+ 或完整 ready；模拟端口不代表真实数据库事务、幂等约束或崩溃恢复。 Windows 正式定向门禁待验收。

### D5c6 Windows 定向验收与合并；首个 MVP 集成候选

维护者 Windows 实测 D5c6：Vite+ 463 格式文件、305 受检零警告错误；六份 Core 历史及 TagStore 测试 55/55，中文文案 332 文件、文档 95 份通过。PR #197 经维护者明确授权 Squash 合并至 main@4aabaa8a49e944daa3fe3c4232edc3f22cc7dd0c。定向记录不是完整 ready 或真实数据库验收。

维护者要求继续开发至第一个 MVP 完成后集中验收。建立 feat/mvp-first-integration 分支，先追加 D5c7 归档事务模型、规范编码、内部查询、隔离数据库回归，再增加双端导入工程本地模拟、页面选择、会话趋势及 CSV。该分支保持 Draft，不自动合并；迁移、正式 Vitest/Vite+、真实 Chromium、完整 ready 尚待实际运行。未开放正式历史 API、真实工业协议或生产发布，不宣称 MVP 已验收。

### D5c7 · E-131 运行页语法阻塞

维护者在 PR #198 Windows 格式化时报告 React RuntimePage.tsx 第 123 行 Unexpected token。最小修复已提交 15f98671dfe5f8a01c35f463b0b1cdeb040faef2；完整 TSX 文件独立语法解析由 3 条诊断降至 0 条，远端修复 Blob 与容器验证一致。Vue、共享模拟、归档模型及安全门禁未修改。E-131 待 Windows Vite+ 与完整质量链复验；PR 保持 Draft，不视为首个 MVP 已完成。

### D5c7 · 生成产物刷新与共享 TypeScript 语法修复

维护者 Windows 已通过 Prisma Schema 校验与 Client 7.10.1 生成、Core 编译、469 文件格式及 311 文件零警告错误检查，原 E-131 TSX 语法和 E-132 生成产物类型阻塞消失。React 独立类型检查发现共享历史类四项 TS1294（E-133）；已用显式字段与赋值修复两个类，保持原公共契约及业务逻辑。协作端构造函数摘录的 TypeScript 5.8.3 严格可擦除语法检查由四项错误降至零项，Node 构造验证通过；完整 TypeScript 6、正式测试、数据库和浏览器仍待复验。PR #198 保持 Draft，不标记 MVP 完成。

### MVP · 全量依赖升级候选（2026-11-24）

维护者要求所有可兼容升级的第三方依赖采用当前 latest 对应的插入符范围，TypeScript 保留 6.x，PostgreSQL、Redis 同样纳入升级。为隔离未完成的新依赖解析，从 PR #198 的 f0261a93afbfdee635d27a851f1b610c7c1570d7 建立 chore/mvp-latest-dependencies-20261124，保留已通过的原质量基线。按维护者提供的实际 Registry 查询升级 NestJS、React/Vue 路由、Vue、Vite+、TDesign 图标等；TypeScript ^6.0.3，Vite+ ^1.8.0 与官方配套 Vite alias 8.3.8001、Vitest 5.1.1 精确一致，新增安装后的配套检查。维护者随后明确保留 Node.js 24.18.0，根 engines.node 与三个 Dockerfile 基础镜像固定到该版本；Node 类型保留 ^24.19.2，不引入仅 Node 26 支持的 API，运行时兼容性以 24.18.0 实测为准。pnpm 12.23.0；Tauri CLI ^2.12.6；Rust Tauri 和 tauri-build 保留原 2.x 声明与 Cargo.lock（2.12.5、2.7.4），其升级另行验证。保留 workspace:* 和构建许可白名单。

Prisma 8 当前为不同 API 与 CLI 的 RC；既有 Prisma Client、适配器和迁移仍使用 ^7.10.1，不能直接替换 CLI。Docker 单项目及七服务拓扑保持，PostgreSQL、Redis、Keycloak、Nginx 使用 latest，PostgreSQL 卷名称不变、挂载改为 /var/lib/postgresql。该候选禁止直接启动现有数据环境：须先备份、恢复验证并专项迁移 PostgreSQL 17 数据目录，核对 Redis AOF、Keycloak 数据和版本兼容，不删除或重置已有卷，不应用 Prisma 迁移。

当前仅版本声明和配套配置已提交；协作环境无可用 Registry 网络、pnpm、Cargo、Docker，维护者 Windows 已生成 npm 锁文件并完成本轮冻结安装、Vite+、独立类型检查、956 项单测、63 项 HTTP E2E 及双端 Web 构建，GitHub 已收到锁文件提交。Rust 版本声明恢复与原锁文件一致；真实数据库、双端浏览器和桌面构建仍待统一验收，禁止以此宣称 MVP 完成。未声明升级运行成功。

### MVP · Prisma 8 渐进升级第一阶段（2026-11-24）

维护者明确授权 PR #199 合入 MVP 集成分支，Squash 结果 9424b167a78f8ab3b4a85683ce03249ed8786d80；PR #198 仍为 Draft，未合入 main。按维护者继续升级 Prisma 8 的要求，建立 feat/mvp-prisma8-migration。Catalog 声明 prisma ^8.0.0-rc.35、@prisma/orm-postgres ^8.0.0-rc.25，官方兼容包 @prisma/prisma7 ^7.10.1；Node 24.18.0、TypeScript ^6.0.3、pnpm 12.23.0、Vite+ 配套约束不变。旧版 Client、适配器和已应用迁移暂保留，Prisma 8 第一阶段只生成契约，不初始化运行时连接或接管迁移。

协作环境未安装新依赖；真实 npm 锁文件、Contract 生成、完整质量门禁与数据库回归仍待执行。禁止在此阶段运行 Prisma 8 数据库签名或迁移、替换现有迁移记录、启动未迁移数据卷。后续先验证实际契约及包入口，再迁移有界只读查询、身份及事务模块，最后专项评审数据库迁移接管。

### MVP · Prisma 8 阶段一合并与阶段二候选（2026-11-24）

维护者提交 npm 锁文件、Prisma 8 Contract、Cargo.lock，并实际在 Windows 完成双版本 CLI、冻结安装、956/956 单测、63/63 HTTP E2E、472 格式文件及 314 受检文件零警告错误、Docker 数据库脚本 13/13、双端构建与文档 95 份检查。用户确认 Skills 安装完成并授权 PR #200 合入 MVP 集成分支；合并提交 e75a763821d6215c6b66a1e01a43051d7c7275b3，PR #198 仍为 Draft。日志没有独立 ready 最终退出码，未实际验证新版 ORM 查询、数据库迁移、桌面构建或生产运行。

阶段二从上述合并提交建立 feat/mvp-prisma8-runtime，新增实际 Prisma 8 只读客户端探针，独立验证连接池所有权及租户工程联合主键查询。所有旧业务仓储保持 Prisma 7；不接管数据库迁移，不启动新 Docker 镜像，不改变设备访问或发布安全门禁。下一步取决于真实隔离库查询结果，不以空库通过冒充正向数据等价性。

### 2026-11-24 · Prisma 8 第二阶段验收及历史查询候选

- PR #201 在 Windows HEAD `3fe7985a0f5553ee73fb91efff21f7a9330c8a3e` 验收：974/974 单测、63/63 HTTP E2E、476 文件格式检查、318 文件 Lint/类型检查零警告零错误、345 个自有文案文件、95 份 Markdown、React/Vue/NestJS 构建及 `ready` 退出码 0。获维护者授权后合入 MVP 集成分支，提交 `dca35d38f3e14592e8755e6d41966740a6f90b8a`。
- 新分支 `feat/mvp-prisma8-history-read` 增加独立历史只读查询及原生 SQL 对照探针，沿用现有历史规范编码和数据隔离边界，不切换生产历史仓储、归档事务或迁移所有权。
- Prisma 8 真实数据库探针仍待 Windows 本机隔离数据库运行；空库不算正向样本对照通过。Skills 同步提示与 React 591.62 kB 分包提示仍待处理。MVP 集成 PR #198 保持 Draft。

### 2026-11-25 · Prisma 8 Skills 根目录治理与只读类型修复（PR #202）

维护者要求所有 Skills 统一在根 `.agents/skills/`，并提交 Windows 验收日志：服务端四份第三方技能造成 Vite+ 大量报错，另有只读客户端 TS2883；命令退出码 1。本批在既有 Draft PR #202 补充根目录 CLI 入口、三项入口保护测试、共享配置门禁、官方公开客户端类型及文档；不变更依赖、锁文件、契约 Schema、迁移或业务查询。真实 Skills 同步、完整 ready、979 项预期单测和数据库对照仍待复验，PR #198 与 #202 均不提前合并。

### 2026-11-25 · Prisma 8 CLI 入口修正（PR #202）

维护者 Windows 冻结安装与原模拟入口测试 3/3 已通过；真实 Skills 同步因配置选项前置报 CLI.UNKNOWN_COMMAND，退出码 2。E-136 修复候选调整三个 CLI 入口的参数顺序并加强模拟解析约束，保留根目录、固定配置和数据库安全边界。协作端局部测试通过，真实同步、契约生成、完整 ready 和隔离库专项仍待验收。

### 2026-11-25 · Prisma 8 根目录 Skills 实测与残留处理（PR #202）

维护者 Windows 已实测入口测试 3/3、真实根目录列表及同步成功，版本检查启用，两项当前包内技能均已同步。CLI 自动删除已跟踪的孤立 Composer 技能；仓库候选同步移除该文件并更新文档。配置检查因本机未跟踪的旧 Prisma 副本正确失败，退出码 1；需备份迁出旧副本后复验。E-136 的 Skills 参数解析阻塞解除，E-134/E-135、完整 ready 和真实隔离库只读查询仍待验收，不合并 PR。

### 2026-11-25 · PR #202 根 Skills 治理实测通过与中文文案修复

维护者 Windows 已备份迁出 12 份重复 Skills，实际通过根目录 CLI 同步、列表、共享配置检查和两版 Prisma 生成；Vite+ 482 格式文件、324 受检零警告错误，原 TS2883 未再出现。ready 在中文文案检查发现模拟 CLI JSON 输出的一处误判，退出码 1。维护者提交 ff92a981 保留根 Skills 与格式化成果；本批 E-138 仅修正模拟标准输出及文档，不改业务、依赖或质量规则。局部检查与入口测试通过，完整 ready、真实 PostgreSQL 只读对照仍待验收。

### 2026-11-25 · PR #202 工程质量及真实只读验收、非空对照候选

维护者 Windows HEAD 06a38de6 的完整 ready 退出码 0，979 单测、63 HTTP E2E、351 中文文案文件、95 Markdown、双框架及服务端构建、Vite+ 482/324 零警告错误。原只读专项历史阶段失败经预检确认为隔离库缺少第八项历史归档迁移；维护者显式确认后由 Prisma 7 成功应用，8 项迁移状态最新，真实只读专项 2/2 退出码 0（工程 MATCHED、历史 EMPTY）。当前获得维护者授权新增独立历史非空三方对照，复用现有 Prisma 7 仓储写随机合成夹具，原生 SQL 与 Prisma 8 只读对照，严格比较和清理，原只读入口保持不变。局部语法、文案和八条模拟路径通过；最新候选的正式质量链及真实非空对照待验收，PR #202 继续 Draft，不切换正式 Prisma 7 仓储、不签名、不合并。

### 2026-11-25 · Prisma 8 只读结案与历史写入候选

PR #202 真实非空三方对照 1/1、只读专项 2/2、979 单测、63 HTTP E2E、完整 ready 退出 0；维护者格式化差异已核对并明确授权，Squash 合并至集成分支 f649105a。MVP PR #198 继续 Draft。新批仅新增历史写入候选、输入/内容校验及真实隔离库写入事务专项；仍由 Prisma 7 执行正式业务和迁移，Prisma 8 无签名、不挂载生产路由、不开放设备写入。局部模拟和语法/文案检查通过，正式质量链及真实数据库写入并发、约束回滚待 Windows 验收。

### 2026-11-25 · Prisma 8 工程版本持久化候选

PR #203 历史归档事务候选由维护者 Windows 验收：984/984 单测、63/63 HTTP E2E、四项真实 PostgreSQL 专项及 ready 退出码 0；最终工作区干净，日志未独立输出最终 HEAD。远端最终提交 9cdc4b9aead2334277b12805a5d5b6fd0e05bfa2 与初始候选的差异为格式化。维护者明确授权后 squash 合并至 MVP 集成分支 2b0030232a32745f944373cdeb68cc559e208ffd；主 MVP PR #198 仍为 Draft。

新增独立工程版本写入候选分支 feat/mvp-prisma8-project-version，当前覆盖创建和追加，不替换生产仓储；新单测和真实数据库专项待实际执行。发布 CAS、OIDC/ACL 模块迁移及 Prisma 8 数据库标记、迁移管理均未接管。

### 2026-11-25 · Prisma 8 工程版本写入结案与查询候选

维护者 Windows 在 PR #204 最终 HEAD `07983561cf1bc87a84e9ba3f5519423ee01750c0` 验收 989/989 单测、63/63 HTTP E2E、5/5 Prisma 8 真实数据库测试、完整 ready 退出码 0，工作区干净；明确授权后 Squash 合入 MVP 集成分支 `e7718de45e77f40bb46acfe44989d5924c4f75b9`，MVP PR #198 继续 Draft。

新候选分支 feat/mvp-prisma8-project-query 增加五项工程查询入口和六项单测定义、一个真实数据库综合测试定义。沿用 Prisma 7 正式 ACL、发布预检与快照语义，不切换生产仓储；尚待 Windows 完整验收。后续仍需发布/回滚、身份与会话、迁移管理及生产切换独立评审。

### 2026-11-25 · Prisma 8 工程查询结案与发布候选

PR #205 的维护者 Windows 最终 HEAD `37f5d89761bf51c8fa5b48e153e0f3e7b91f6ebe` 已通过 995/995 单测、63/63 HTTP E2E、6/6 Prisma 8 真实数据库用例、完整 ready 退出码 0；最终工作区干净，按明确授权 Squash 合入集成分支 `d7d768100771a615708de11602a8a1ba40b851fe`。MVP PR #198 保持 Draft。维护者明确要求常规批次不再重复执行完整 ready，改按影响范围验收，阶段集成及 MVP 验收保留全链检查。

新增发布候选分支 feat/mvp-prisma8-project-release，迁移现有发布和当前发布指针读取，不新增尚未正式实现的回滚写入口；默认安全拒绝，隔离测试门禁仅在专用真实数据库测试使用。候选待 Windows 增量质量及真实数据库专项，生产仓储及正式发布安全门禁不变。

### 2026-11-25 · Prisma 8 发布候选结案与身份会话候选

PR #206 的维护者 Windows 最终 HEAD `ecdb4abec813b2f93fec48970214f5d9c97edaf1` 已通过 38/38 定向单测、1/1 真实 PostgreSQL 发布事务专项、495 格式文件、337 受检文件零警告错误、服务端独立类型检查、364 中文文案及 95 Markdown，工作区干净。明确授权后 Squash 合入集成分支 `be332e87977b60ee6fae13de33d8d0c9f0fd0f39`；MVP PR #198 仍为 Draft，正式发布安全门禁不变。

新候选分支 feat/mvp-prisma8-auth-session 聚焦预绑定身份查询和会话签发、认证、撤销；登录事务加密 PKCE 与一次性消费留待独立批次。四项新单测与一项真实数据库综合专项待 Windows 增量验收。正式 Prisma 7 认证服务、迁移管理及工业设备写入边界保持不变。

### 2026-11-25 · Prisma 8 身份会话结案与 OIDC 登录事务候选

PR #207 的维护者 Windows 最终 HEAD `7ac87c77a2e8a6ae3577bc631f1ecd7c885f79f4` 已通过 39/39 关联认证单测、1/1 真实 PostgreSQL 身份会话专项（738 ms）、498 格式文件、340 受检文件零警告错误、服务端独立类型检查、367 中文文案及 95 Markdown，工作区干净；最后提交与初始候选相比仅三份文件格式化。维护者明确授权后 Squash 合入集成分支 `46d3142ae6afa156baf4de0771127ad553a51b6f`；MVP PR #198 继续 Draft。

新候选分支 feat/mvp-prisma8-oidc-transactions 迁移登录事务创建、一次性消费和专用 Issuer 清理；原 AES-GCM/PKCE、State、Nonce、浏览器绑定、回跳路径和限流语义保持。五项新单测定义及真实 PostgreSQL 双版本综合专项待 Windows 增量验收。正式身份 Provider、真实 IdP 协议、ACL、数据库迁移及工业安全边界不变。

### 2026-11-25 · Prisma 8 OIDC 登录事务结案与工程 ACL Guard 候选

维护者 Windows 在 PR #208 初始候选 HEAD `30a58668771a8c687ba2fad9435e093efecec34e` 拉取并执行增量验收：501 格式文件、343 受检文件零警告错误、服务端独立类型检查、370 中文文案、95 Markdown、30/30 关联单测、1/1 真实 PostgreSQL OIDC 专项（1178 ms），日志末尾工作区无变更。远端随后为 `f032c8ec0eb7778e420f666562b020b594baede5`，对三份格式化文件归一化空白与尾逗号核对，未发现业务逻辑变化；维护者明确授权后 Squash 合入集成分支 `920c95d1669bc4a0e8e9f5cb8617caae60d67318`。MVP PR #198 继续 Draft。

检查实际 ACL 代码确认，既有工程创建授权与仓储锁内 ACL 候选已在前批实现，不存在独立公开授权管理仓储。新分支 feat/mvp-prisma8-project-acl 补齐工程前置 Guard 的 Prisma 8 查询候选，不擅自实现授权/撤权管理功能。新增七项单测定义和一项真实数据库双版本综合专项，待 Windows 增量验收。后续进入数据库迁移管理的专项审查、正式 Provider 切换与旧依赖退出；不得把候选合并描述为生产切换。

### 2026-11-25 · Prisma 8 ACL 候选结案及迁移接管预检

维护者 Windows 在 PR #209 初始 HEAD `1289802eca1d442cc13b8a63cd88dcb90cd922c7` 完成 504 格式文件、346 受检文件零警告错误、服务端独立类型检查、373 中文文案、95 Markdown、43/43 定向单测和 1/1 真实 PostgreSQL ACL 专项（1013 ms），日志末尾工作区无输出。远端最终 HEAD `7b9d0e0cbedf392259d18ffddefefa39248abf57` 多一个三文件排版提交，差异核对未发现业务逻辑变化；维护者明确授权后 Squash 合入 `8bc5458deb13541c90f7b8b2e298ca2b94a296c5`，MVP PR #198 保持 Draft。

新分支 feat/mvp-prisma8-migration-preflight 进入迁移管理评审，当前八项迁移和生成 Contract 确认存在三十六个原生 CHECK 的表达缺口及末次事件六字段外键与单字段关联差异。ADR-0072 Proposed；只读预检及九项离线测试定义待本机验收，签名、基线生成、新库重放、正式迁移所有权及生产 Provider 切换均未执行。

### 2026-11-25 · PR #210 只读预检 Lint 修复候选

维护者 Windows 首轮 Vite+ 出现一条对象展开警告，格式、中文文案及文档检查已通过。E-140 修复提交 `5cee243361a1ebfac7560b019b5e59a05db0fe0e` 仅调整测试参数为具名对象，保留全部原断言；独立参数等价性 5/5 及类型推断复核通过。正式增量验收及真实数据库目录指纹仍待核对，PR #210 保持 Draft，ADR-0072 Proposed，Prisma 7 继续作为唯一正式迁移执行者。

### 2026-11-25 · PR #210 只读预检结案与原生约束保留评审候选

维护者 Windows 已通过九项离线预检、CLI 三项、Vite+ 507/348 零警告错误、375 中文文案文件、96 Markdown、增量退出码 0、真实 PostgreSQL 只读预检退出码 0。目录指纹 `73079d85974ddc9cbabf59741f2a4a94dd7bfff3d70a23bab27a7283456e8c52`；REVIEW_REQUIRED 且无签名许可。最终格式化提交已核对，按授权 Squash 合入集成分支 `24391af99df003f19dbcec5a46d891874df03be7`。E-140 关闭；MVP PR #198 保持 Draft。

新分支 `feat/mvp-prisma8-native-constraint-review` 在原预检基础上新增独立参考库目录对照及六项离线测试定义，现有 Prisma 7 迁移和 Prisma 8 Contract/运行时不改。固定包内文档支持 PostgreSQL 原生 CHECK 的精确名称采用方式 `@@check(..., map: ...)`，后续须独立候选 Contract 验证 36 个 CHECK、六字段外键及其运行时关系兼容性，中文注释和其他原生定义继续单独核对。ADR-0072 保持 Proposed。独立空库建立及历史重放尚未授权；现有目录对照只读，不执行迁移、签名或接管。

### 2026-11-25 · PR #211 结案与独立参考库重放候选

PR #211 Windows 增量验收：CLI 3/3、离线预检/对照 15/15、Vite+ 508/349 零警告错误、服务端独立类型检查、376 中文文案文件、96 Markdown、现有隔离库真实只读预检回归退出码 0，目录指纹 `73079d85974ddc9cbabf59741f2a4a94dd7bfff3d70a23bab27a7283456e8c52` 保持不变，最终工作区干净。最终 HEAD `a50077a417959520ab6dd5790116b17f1cbc75a9` 两份脚本格式化差异核对后按授权 Squash 合入 `ce8c1fefe1a3a8bcd56fb42f30274cdd6109d97d`。MVP PR #198 仍为 Draft。

新分支 `feat/mvp-prisma8-reference-replay` 增加独立参考库历史重放入口及九项安全门禁离线测试，采用手工建立空库、严格双 URL 和显式确认、固定 Prisma 7.10.1 deploy/status、两次真实目录对照与迁移登记稳定性验证。局部 Node 9/9、配置输入模拟 8/8、限定文案检查通过，尚待维护者 Windows 固定工具链及参考库实测。仍未生成原生 Prisma 8 Contract 候选、签名或正式基线；ADR-0072 Proposed，Prisma 7 唯一正式迁移执行者。

### 2026-11-25 · PR #212 结案及原生 Prisma 8 Contract 候选

PR #212 Windows 离线 27/27、Vite+ 511/352 零警告错误、服务端类型检查、379 中文文案文件、96 Markdown、增量退出码 0；真实独立参考库八项历史重放及二次部署、迁移登记稳定性通过，双方目录指纹 `73079d85974ddc9cbabf59741f2a4a94dd7bfff3d70a23bab27a7283456e8c52`，退出码 0，签名许可否。最终远端格式提交核对后按授权 Squash 合入 `e4afdd4040dca4ebcdfb3a1abfcdb6ff2b86a473`。保留参考库。MVP PR #198 仍为 Draft。

新分支 `feat/mvp-prisma8-native-contract` 新增独立原生 PSL 模板及真实双库只读 CHECK 采集、独立离线生成和物理/运行时 IR 评审入口。模板静态含十二模型、八十五物理字段、十二主键、十三外键（含六字段末次事件）及二十索引；生成时从已核对目录取得三十六 CHECK 精确谓词，不假造 PostgreSQL 重打印。正式过渡 Contract/Provider 保持不变；候选不定义事件反向单值导航，记录兼容性阻塞，不新增冗余唯一约束。局部 Node 新增测试 8/8、CLI 回归 4/4、编排脚本语法通过；真实候选 emit、物理 IR 与运行时差异和完整固定工具链待 Windows 验收。Prisma 7 唯一正式迁移执行者，ADR-0072 Proposed，签名禁止。

### 2026-11-25 · PR #213 真实原生候选物理 IR 通过，运行时兼容仍阻塞

维护者 Windows 37/37 离线测试、515/356 Vite+ 零错误但一条 E-142 排序警告、服务端类型检查、383 中文文案文件、96 Markdown 及增量退出码 0。真实原生候选生成及 36 个 CHECK 受检物理 IR 核验退出码 0，存储哈希 `6eec3e7459bdfa2646dc156bd6eaf22ffe60b0a0eac309622262b9742a0c68cc`，正式生成物不变，execution/profile 哈希一致。明确返回 STORAGE_REVIEW_REQUIRED_RUNTIME_BLOCKED、签名许可否，两个关系差异为 ScadaProjectReleaseEvent.currentReleaseState 与 ScadaProjectReleaseState.lastReleaseEvent。候选 d.ts 依赖可见性及独立配置 Skills 提示亦待审查。E-142 修复保持历史 UTF-16 表名排序，新增第九项离线测试，局部 4/4 通过，待 Windows 零警告复验。PR #213 Draft；后续专门验证关系与候选类型兼容、官方结构验证及新基线等价性。保留现有两库和候选证据，禁止重放、签名、迁移或正式 Provider 切换；Prisma 7 唯一正式迁移执行者，ADR-0072 Proposed。

### 2026-11-25 · PR #213 排序复验通过与中文注释门禁

维护者 Windows 在 `8252e1fc058b8f517f46efa5d93b7c71a4393633` 实测原生候选 9/9、Vite+ 515/356 零警告错误，E-142 关闭；中文检查失败一处，增量退出码 1，docs:check 未执行。E-143 修复提交 `a19457229be7c590850f329f8c0af36f3ef64a9e` 仅补充集合 JSDoc 中文说明，真实扫描器最小夹具修复后通过，完整仓库复验待执行。PR #213 保持 Draft；此前已验收原生物理 IR 和两库保持不变，两个运行时关系差异、候选类型依赖可见性及独立配置 Skills 仍待下一专项，签名许可否。

### 2026-11-25 · PR #213 已合入，原生候选离线运行时评审

PR #213 已通过维护者 Windows 九项原生候选测试及 Vite+ 515/356 零警告错误、383 中文文案文件、96 Markdown，退出码 0，E-143 关闭；授权 Squash 合并到 `4bada62a85fd099eb7a24857f66e2b411eb6a2bf`，维护者本机 HEAD 已确认。新分支 feat/prisma8-native-runtime-review 增加独立评审：核对已验收契约哈希标识与完整领域模型/根/执行信息，仅允许六字段末次事件关联及省略反向导航；在 TypeScript 编译器内存中将保留候选 JSON/d.ts 映射到正式生成物路径，用同一服务端 tsconfig 分别类型检查，不改任何生成物、生产业务、数据库或依赖。十二个 Prisma 8 生产模块直接名称静态检查未发现两个导航名引用，发布事件由标量 ID 显式读取。新增六项离线回归，独立夹具实测 6/6；真实 Windows 双契约类型评审和原生 Skills 列表待验收。继续保留两库、原候选、原始 IR 阻塞及签名禁止，Prisma 7 为唯一正式迁移执行者，ADR-0072 Proposed。

### 2026-11-25 · PR #214 合入与原生候选发布关系只读查询评审

维护者 Windows 在 `c3a03056f7375d9dd4d42969720cb8e6ae6de625` 实测 CLI 5/5、物理评审 9/9、运行时评审 6/6；正式与原生候选服务端离线类型检查均通过；Prisma 两项根 Skills 已同步（ORM Postgres 8.0.0-rc.25、CLI 8.0.0-rc.35）。Vite+ 517 个格式文件、358 个受检文件零警告错误，中文文案 385、Markdown 96，增量退出码 0。最终 HEAD `8310c986a1619a47b9b121d6e3db172b8d8f30cb` 仅两份脚本排版变化，按授权 Squash 合入 `63cdc5d9ff5fca03267a3a52d15cdb9189f3447f`。

新分支 `feat/prisma8-native-query-review` 复用正式与保留原生契约，先验收测试库目录，再于同一只读可重复读事务内抽取最多一条已发布和一条未发布状态，独立 SQL 六字段关联结果与两个 ORM 的正向导航、标量和显式末次事件读取比较。错误租户/工程不得返回对应记录，未发现样本报告 EMPTY，不计为非空通过。无反向导航的阻塞仍保留；独立 SQL 快照与 ORM 共用单一连接，目录预检为前置独立快照，要求期间无并发 DDL。Prisma 7 唯一正式迁移执行者，ADR-0072 Proposed，真实查询待 Windows 验收。

### 2026-11-25 · Prisma 8 官方只读结构验证入口候选

PR #215 已合入 c11e7ae5f37a37736c77d38050e5fcfe3ec21cea。维护者真实查询只读结果：未发布样本 MATCHED，已发布样本 EMPTY；退出码 0。EMPTY 不代表非空发布关系已验收，不自动创建发布夹具。

下一批增加固定 Prisma 8 Skill 的官方 db verify --schema-only 诊断入口，复用已验收原生候选及 adui_scada_test 只读 URL 守卫；连接层强制 PostgreSQL 默认事务只读、超时与 public search_path，连接 URL 不进入命令行。Schema-only 跳过缺失 marker，未使用 strict 以允许保留的 Prisma 7 元数据。根 CLI 仅开放精确命令，写入/签名/迁移命令仍拒绝。官方 verifier 尚未在 Windows 实际运行，需维护者执行新增命令并提供 exit code 与 schema findings；不执行签名、迁移、DDL 或 Provider 切换。

### 2026-11-25 · PR #216 结案与原生基线专项评审方案

维护者 Windows CLI 8/8、Vite+ 520/361 零警告错误、中文文案 388、Markdown 96、增量退出码 0；真实官方 schema-only (tolerant) 对原生候选报告 Database schema satisfies contract，退出码 0。远端最终 HEAD `adec9fa04873263ac35eef06b22974c24c460667` 相对原提交仅三份文件格式变化（本次日志未单列本机 HEAD）；按授权 Squash 合入 `647fd455d901d4786b2fb2c7b4d179290804d3f7`。

对八项历史 SQL 实际静态提取 12 项表、85 项最终列、22 项索引中文注释；其中归档批次和记录的两个主键索引被现有非主键索引目录查询排除，现有指纹未覆盖其底层定义与注释。未证明实际注释缺失。下一阶段先补齐独立主键索引及精确注释只读验收，再按 ADR-0072 评审无数据库连接、独立空迁移图的离线候选生成与操作审查；基线生成范围须明确批准，第三座隔离空库部署、真实非空夹具和签名分别另行授权。PR #215 的已发布样本 EMPTY 仍未关闭。当前只提交评审文档，未修改代码、生成物、历史迁移或数据库。

### 2026-11-25 · PR #217 合入与主键索引、精确中文注释补充核验

维护者 Windows Markdown 96 份、Vite+ 520 个格式文件及 361 个受检文件零警告错误、增量退出码 0，工作区干净；日志未单列本机 HEAD。PR #217 按授权 Squash 合入 `c228eff92d12f9b643128d6020ef0af239efc43f`。

新分支 feat/prisma8-native-catalog-supplement 新增补充只读目录专项。复用双库原有可重复读快照、迁移登记、查询上下文及完整旧目录比较，在同一各库事务中仅补充读取十二个主键索引；保留原查询入口、报告及验收指纹。按八项历史 SQL 顺序及校验和提取最终 119 个注释对象，严格比对两库实际文案、主键约束归属、列序、索引属性与完整定义；未声明主键注释的十个索引只做真实对照，不要求补写。补充范围 PRISMA8_PRIMARY_INDEX_AND_COMMENTS_V1 独立产生 SHA-256，旧指纹不改。新增七项纯判定离线测试协作容器实测通过，预检测试定义扩展为十九项，固定 Windows 工具链及两库实测待验收。尚未执行离线基线生成、签名、DDL、重放或正式 Provider 切换；已发布样本 EMPTY 与运行时阻塞仍保留，ADR-0072 Proposed。

### 2026-11-25 · PR #218 真实双库验收与独立离线基线候选门禁

维护者 Windows 验收前 HEAD `7e9362ef4bf6b62b2b1314946d62d21c4c80ed75`，预检 19/19、补充核验 7/7，Vite+ 523 个格式文件及 364 个受检文件零警告错误，中文文案 391、Markdown 96，增量退出码 0。真实两库补充核验原目录指纹 `73079d85974ddc9cbabf59741f2a4a94dd7bfff3d70a23bab27a7283456e8c52` 保持，主键索引 12、最终中文注释 119、补充指纹 `b7ce46a8e3a203dce7a63fc94bbf1a11d0244521b6efc697e64b1b1a34fd02ad`，MATCHED_REVIEW_REQUIRED、签名许可否、退出码 0。远端最终 HEAD `48b71dfd6b4ead3df51b5ea28bffbfca6bdc0e85` 相对此验收起点仅六份文件格式化；经明确授权 Squash 合入 `e98168711a1a52c0bba76adc6fe1ffcda3cd8076`。

下一批独立离线规划入口仅允许明确确认的空起点基线候选，复用保留的原生 PSL、契约 JSON 和声明、固定 CLI 与 Provider 版本。生成前重新核对历史物理模型、三十六项 CHECK 的名称/来源文本与 IR 一致性、已知两个运行时关系差异及声明标识；从候选复制三份原文到全新根忽略目录，使用无数据库连接、无 dotenv 的独立配置和子进程环境白名单。生成包要求唯一空起点边、预览、非空操作、无占位符、目标快照内容匹配；拒绝非新增操作或额外图对象。当前九项模拟 CLI/文件系统离线回归在协作容器通过；尚未执行真实固定 RC migration plan 或完整 Windows 工具链。文件哈希标识核对不是独立内容真实性证明，候选 CHECK 未重新向真实库取证，正式 DDL 与 119 个注释仍待后续专项。只有维护者明确使用确认参数后才能实际生成，失败保留输出、不自动重试；签名、部署、非空发布样本和正式接管仍禁止或待评审，ADR-0072 Proposed。

### 2026-11-25 · PR #219 真实规划与 E-144

维护者已经明确确认并实际生成独立基线，官方 CLI 退出 0，但原包装器误读真实 RC 的 envelope.result 使门禁退出 1。上传 ZIP 证明 46 项新增操作、无占位符、目标完整 JSON 相等及三项声明哈希相符；预览含 12 表、12 主键、36 CHECK、13 外键、20 非主键索引，未生成 COMMENT ON，119 项历史中文注释仍需独立评审。修复候选严格解析成功封装并核对实际操作与预览，新增 db:prisma8:native:baseline:review，只读检查既有目录，不重新生成。协作容器局部 12/12 及真实归档核心检查通过，最新远端 Windows 完整门禁与入口复验待维护者执行。PR #219 仍 Draft，ADR-0072 Proposed，禁止部署、签名、写入及 Provider 切换；不将一致性判断当作 DDL 等价。

### 2026-11-25 · PR #219 结案与固定原生基线 DDL/注释文本审查

维护者 Windows 实测 12/12 基线、9/9 原生、6/6 运行时、Vite+ 527 格式/368 受检零警告错误、中文文案 395、文档 96、真实已有候选复验 46 项，目标、原文及迁移标识与原包一致，退出码 0。日志未单独打印本机 HEAD；远端最终 `fbe2fc2e370ab3cca807311fbb134a40022f5e0e` 相对 `21fcc5472fc0a91a283d924186ba8161fb50fbc8` 仅两份文件排版。经维护者授权 PR #219 Squash 合入 `55688fe7e261bdade6f7f72cb80329d31b1d478b`，E-144 关闭。

本批新增固定候选 DDL 与注释文本审查：保持原包十个文件与八份历史迁移 SHA-256，独立从物理 IR 构造精确 DDL 并按操作标识、顺序和全文比较；历史 121 条注释最终 119 项，生成 public 限定的独立审查文本，不写入原包。实际 ZIP 核心检查 46 项全文一致，新增八项离线测试实测通过；独立读取真实八份历史 SQL 获得审查文本 SHA-256 06a47418f3477c263cb19c7a3550a6be3810a4ffd9c22afada7ecd28f6322fb7，完整 Windows 新入口仍待验收。状态 DDL_TEXT_MATCHED_COMMENTS_BLOCKED；原包仍缺 119 项注释，不可部署。下一步分别评审独立迁移图副本的 rawSql 预/后置检查和框架 self-emit、依赖解析；禁止手工改 ops.json/manifest 或把审查文本作为部署脚本执行。Prisma 7 仍唯一正式迁移执行者；ADR-0072 Proposed，真实非空发布查询、第三隔离空库及正式接管仍待单独批准。

### 2026-11-26 · PR #220 合入与原生基线独立中文注释自发射候选

PR #220 已按维护者授权 Squash 合入 66dd3bb6aff59ed158f9373d5e63041bda65d40c；保留原包十文件及原注释缺口证据。本批实现同一空起点边独立副本的 rawSql 注释转换、完整操作比较、官方干跑/自发射/完整性检查入口。目标为原 46 项 DDL 加 119 项注释共 165 项，保留原始契约和快照，不手改官方哈希。为解决 pnpm 服务端包的 Node 解析，生成目录位于 apps/server/.artifacts/prisma8-native-baseline-comments；该精确生成目录不纳入自有代码检查。协作容器八项离线逻辑测试通过，实际历史注释文本 119 项转换成功；未执行固定 RC 自发射、真实数据库或 Windows 全仓质量门禁。待维护者验收，ADR-0072 Proposed、Prisma 7 正式迁移边界不变。

### 2026-11-26 · PR #221 首次 Windows 验收及 E-146 修复

28 项增量测试及 Vite+、中文、文档全通过；真实十文件与 DDL/注释文本核对通过，但固定脚手架文本匹配退出 1，尚未自发射。修复候选复用已有 TypeScript 语法树定位并仅插入源码，增加两项回归及分阶段诊断；协作容器同逻辑 10/10，固定 RC 与 Windows 复验待完成。保持 Draft，原候选、历史和 Prisma 7 正式迁移边界不变。

### 2026-11-26 · PR #221 真实自发射结案与独立候选部署前离线复验

维护者 Windows 30/30、533/374 Vite+ 零警告错误、中文 401、文档 96，真实独立候选 165 项、官方 migration check 与自发射退出码 0；迁移标识 e6b95ed88834dce3f6448445a5ba12a00ba34c8e5c68f4335751659b15a77f17。最终格式提交 47d2d5fe137e1cc58076f0b9243584edf49bb454 核对无业务变化，按授权 Squash 合入 6dd53088aac7b48a7a76f37c594e6d176c65c1b0，E-145/E-146 关闭。

本批固定新官方迁移标识和无数据库连接配置原文，新增十四文件精确清单、原件重构、完整操作/快照及历史成功证据复验、重新官方 dry-run 与 migration check、原始证据不变检查和逐文件指纹输出。七项离线合成测试实测通过；真实独立候选指纹及 Windows 复验待取得。第三座隔离空库及实际部署另行批准，本批没有数据库连接、签名、部署或 Provider 切换，ADR-0072 Proposed。

### 2026-11-26 · PR #222 真实离线复验结案与第三座专用空库只读门禁

维护者 Windows 37/37、535/376 Vite+ 零警告错误、中文 403、Markdown 96；真实十四文件、165 项及官方再次干跑/完整性检查退出 0，证据指纹 02c5020befa825293d7e7dae68fd274f32c089aecb7e0d7929cdf06d2a79321e。最终格式提交 bda0dd823417af24bf99280c6d747757099b9df8 核对仅三脚本排版，按授权 Squash 合入 4212160faabec482963b071bff5b34e1e06d3f50。

本批固化维护者完整十四文件证据清单，重新计算指纹与实际报告一致；在已有离线复验启动官方进程之前核对固定字节证据。暂定第三座专用空库 adui_scada_fresh_prisma8_native，仅在独立显式环境变量、确认参数、固定 127.0.0.1:15432 及候选复验通过后开启只读事务；检查实际库名、角色与所有者、必要权限、23 类受检目录及其他会话，回滚关闭后再核对候选原件。Node 八项合成测试实测通过；真实第三座数据库是否存在及真实 SQL/Windows 门禁待验收，尚未创建、连接或部署任何数据库。ADR-0072 Proposed，Prisma 7 正式迁移边界不变。

### 2026-11-26 · PR #223 首次 Windows 验收阻塞及 E-147/E-148 修复

五组 45/45、固定候选证据与官方再次干跑/完整性检查退出 0；Vite+ 538/378 零错误但两条控制字符正则警告，真实第三座空库预检通用错误退出 1。最小修复保留安全逻辑，字符码替代正则并增加固定阶段与白名单错误码脱敏诊断，协作容器完整新专项 10/10；Windows 零警告和真实 SQL 诊断待复验。真实失败原因、专用库存在性和所有者仍未确认，不创建或写入任何数据库。PR #223 保持 Draft，签名和部署许可否。

### 2026-11-26 · PR #223 第二次 Windows 验收与第三座空库创建授权

五组专项 47/47、Vite+ 538/378 零错误但一条冗余默认赋值警告、中文 405、文档 96，增量退出码 0。E-147 两条警告未再出现；E-149 仅修复模拟参数可选类型及错误诊断用例元组类型，原专项十项及正式只读核心不变；局部模拟回归 2/2，完整 Windows 复验待执行。

维护者明确同意创建本机第三座专用空库 adui_scada_fresh_prisma8_native；尚未执行实际创建。保留现有数据库、原包与独立候选，禁止同名库重建或清理。真实只读预检与 E-148 失败原因仍待确认，PR #223 继续 Draft，签名、部署及正式 Provider 切换均未授权。

### 2026-11-26 · PR #223 真实空库预检结案及第三座独立迁移授权

维护者精确 HEAD f1c6b7cb 的 47/47、538/378 零警告错误、中文 405、Markdown 96 与真实 PostgreSQL 17.11 空库 23 类通过，固定十四文件证据不变，两个验收退出 0。PR #223 按授权 Squash 合入 2f8b692a8284f2eab182b5a44155bebaeff1c696。已明确授权第三座专用空库迁移；独立执行入口仅复用已验收候选及固定 RC，预览必须唯一原生基线边，写入前重新预检，不推进本地 ref，失败不自动重试。后续真实官方预览、应用、官方校验及目录/注释/约束对照尚待验收；原有库和正式 Provider 不改变，ADR-0072 Proposed。

### 2026-11-26 · PR #224 原生迁移执行失败，进入只读恢复评审

维护者 Windows 52/52、542/382 零警告错误、中文 409、Markdown 96、增量退出 0；第三座专用库在线路径与固定十四文件证据核对通过，真实写入前预检通过，但官方迁移调用失败、包装退出 1。E-150 确认为诊断丢失，实际执行失败原因及数据库当前状态仍未知。冻结再次迁移确认，新增只读恢复统计及白名单诊断，局部模拟六项通过。保持原包、候选、历史及其他数据库不变；不宣称已迁移或已回滚，PR #224 Draft、ADR-0072 Proposed，正式 Prisma 7 Provider 不变。

### 2026-11-26 · PR #224 恢复验收结案与受控一次性迁移诊断

维护者 Windows 58/58、544/384 零警告错误、中文 411、Markdown 96，增量退出 0。真实第三座专用库恢复退出 0，业务目录与注释计数为零，无迁移元数据，严格空库 23 类通过，固定十四文件证据不变。PR #224 按授权 Squash 合入 0ffb6672134c4676da31970d74b9bf7f7462bf89。Docker 日志没有可关联首次官方迁移失败的直接诊断；不认为旧连接错误是本次迁移根因。后续候选保留旧写入确认冻结，增加一次性人工确认与独占本地尝试记录，保留原有所有门禁并扩展直接官方错误封装脱敏诊断。未再次连接或写入维护者数据库，实际迁移和完整结构对照仍待验证。ADR-0072 Proposed，正式 Prisma 7 Provider 不变。

### 2026-11-26 · PR #225 单次恢复尝试结束，进入结构差异评审

维护者在 HEAD `240d70a3a2fbb3efeb43257ac1bb874d594bd75c` 开始 Windows 验收，恢复 12/12、迁移 5/5、空库预检 10/10（合计 27/27），Vite+ 546 格式/386 受检零警告错误、中文 413、Markdown 96，增量退出 0，工作区干净。最终 HEAD `ef8782371e3aaa0f56d557d3772ccc88e6db6ac3` 相对验收起点仅一份测试排版；经维护者授权 PR #225 Squash 合入 `9a8bfe5bb630c0c2dbb8b2df1c505f33d0948664`。真实一次性执行两次空库预检、唯一在线路径及固定证据核对通过，独占尝试记录已登记；官方迁移退出 2、诊断 `MIGRATION.SCHEMA_VERIFY_FAILED`，包装退出 1。随后真实第三座库 PostgreSQL 170011 只读恢复退出 0，九类目录及注释计数均零，无 marker schema、marker、ledger 或旧迁移记录，严格空库 23 类通过，十四文件指纹 `02c5020befa825293d7e7dae68fd274f32c089aecb7e0d7929cdf06d2a79321e` 不变。该证据不证明实际迁移成功或全部回滚过程。

已核对固定 PostgreSQL Provider v8.0.0-rc.25 上游源码 `packages/3-targets/postgres/1-target/src/core/migrations/runner.ts`（https://github.com/prisma/orm/blob/v8.0.0-rc.25/packages/3-targets/postgres/1-target/src/core/migrations/runner.ts）：app 空间在执行计划后、提交事务和更新 marker/ledger 之前，以同一 driver introspect 并调用 verifySchema，默认 strictVerification 为 true；失败携带 meta.schemaIssues。既有 #216 是宽容 schema-only 对照，不能代替迁移严格验证。尚未确认固定 CLI rc.35 是否覆盖默认选项，也未保留此次 schemaIssues 具体内容，严格模式只是待验证的差异假设，不得认定历史登记、中文注释或某一约束为根因。

本批冻结原确认和已消耗的单次恢复确认（无论本地记录是否存在），保留一次性记录和原件。只在既有 CLI 白名单新增 `db native-schema-verify-strict`，映射固定 `db verify --schema-only --strict --json`，复用原生配置、原 adui_scada_test URL 守卫与 PostgreSQL default_transaction_read_only、超时和 search_path 参数；不扩大允许库名，不运行任何写入，不改第三座库、候选、历史、正式 Provider 或依赖。严格 JSON 是官方机器输出，仅供维护者在本机提取诊断码、结构路径和差异类别，不分享原始输出、凭据、任意元数据或业务值。严格对照可能返回历史 Prisma 7 登记等未声明对象，不能据此推断第三座库实际失败点，也不应删除对象、放宽验证或签名。 ADR-0072 保持 Proposed，禁止再次迁移、签名、重置、清理和切换正式 Provider。

### 2026-11-26 · PR #226 严格控制库验收与离线执行检查评审

维护者 Windows 实测 CLI 9/9、恢复 12/12、迁移 5/5、空库 10/10，共 36/36；Vite+ 546 格式/386 受检零警告错误、中文 413、Markdown 96、增量退出 0、工作区干净。固定 RC 与两份 Contract SHA-256 通过；历史验收库真实宽容及严格 schema-only 均退出 0，严格官方机器结果 True。日志未单独输出本机 HEAD，远端 PR #226 HEAD ac0b7abad8094b0ce38036f1fe5a2a234709cbd7，经明确授权 Squash 合入 5797d5388eac7b531ae13e51e0b336ef770bf460。仅确认控制库结构符合契约，不证明第三座库迁移后的实际目录或失败原因。

固定 Provider rc.25 Runner 源码 https://github.com/prisma/orm/blob/v8.0.0-rc.25/packages/3-targets/postgres/1-target/src/core/migrations/runner.ts 的 applyPlan 在 postcheck 和幂等检查均启用时先执行 postcheck；非空且全部满足则跳过该操作，否则继续执行 precheck、execute、postcheck，随后 app 空间整体 schema 验证。已有 DDL 对照只验证 execute 文本，并未分析真实 precheck/postcheck 参数及是否可能提前满足。此为调查方向，不能断言实际发生过跳过，也不能把空检查或相同检查判定为故障。控制库严格验证已通过，不再把宽容/严格差异单独作为根因。CLI rc.35 实际参数、真实失败 schemaIssues 和失败瞬时结构仍缺证据。

新增固定离线执行检查评审入口，仅校验已安装 CLI/Provider 版本及入口路径，不启动 CLI，不创建连接或子进程。复用固定原包十文件、独立候选十四文件、离线配置指纹门禁，读取候选 ops.json 后按已验收清单再次核对长度及 SHA-256；检查 46 项结构与 119 项注释顺序边界、唯一标识、additive/postgres/单 execute、precheck/postcheck 形状；导出结构操作的检查 SQL 和参数及缺失/相同检查标识，注释仅统计覆盖，不导出注释 SQL/参数、执行 SQL、任意元数据或连接凭据。输出前再核对原包和候选。不执行 SQL，不写任何候选或数据库，不授权签名、部署或再次迁移。报告是静态证据，不代表真实执行或 PostgreSQL 结构验证。

ADR-0072 仍为 Proposed，第三座库及一次性尝试记录冻结，正式 Prisma 7 Provider 不变。

### 2026-11-26 · PR #227 执行检查验收与直接结构只读对照

维护者 Windows 实测 PR #227：执行检查 4/4、DDL 8/8、候选完整性 7/7，共 19/19；Vite+ 549 格式/389 受检零警告错误，中文 416，Markdown 96，增量退出 0，工作区干净。真实固定离线报告退出 0，十四文件指纹 02c5020befa825293d7e7dae68fd274f32c089aecb7e0d7929cdf06d2a79321e 不变，46 项结构、119 项注释，缺前置 1、缺后置 1、相同前后 0，状态 EXECUTION_CHECK_REVIEW_REQUIRED。日志未打印具体操作标识或报告全文，不能断言两项为同一操作或判定实际发生错误跳过。日志未单独打印 HEAD；远端唯一 HEAD 8328529cd078bfb6ff37df206c426ca864c0dcd5，经明确授权 Squash 合入 46d9e0e757d1ad46c3b88f302f012612da4356f0。

新增上游证据：v8.0.0-rc.25 标签的 CLI 共享源码 https://github.com/prisma/orm/blob/v8.0.0-rc.25/packages/1-framework/3-tooling/cli/src/control-api/operations/run-migration.ts 在 perSpaceOptions 显式传入 strictVerification: false，不能继续将 Runner 默认 true 当作实际迁移参数；此标签 CLI 源码不等同维护者已安装的 CLI rc.35，后者实际选项仍未核实。相同标签的 https://github.com/prisma/orm/blob/v8.0.0-rc.25/packages/1-framework/3-tooling/cli/src/control-api/operations/db-verify.ts 使用 collectAggregateNamespaces(aggregate) introspect，再按空间 verify；而 Runner 使用 destinationContract 直接 introspect/verifySchema。Provider 公开控制入口 https://github.com/prisma/orm/blob/v8.0.0-rc.25/packages/3-targets/postgres/9-facade/src/exports/control.ts 与 https://github.com/prisma/orm/blob/v8.0.0-rc.25/packages/1-framework/3-tooling/cli/src/control-api/client.ts 的 schemaVerify 使用完整反序列化契约直接 introspect/verifySchema。该差异值得对照，但不证明第三座库失败由聚合或非严格模式导致。

新增固定直接只读入口，锁定 CLI rc.35/Provider rc.25 及原包、十四文件，核对唯一迁移目标快照与候选根契约的文件哈希和 JSON 深度相等。仅复用 adui_scada_test URL 守卫并进一步限定 127.0.0.1:15432、非空凭据及固定只读启动参数，不接受额外命令行参数；以公开 createPostgresControlClient、connect、schemaVerify、close 顺序执行宽容及严格两种直接验证。结果仅返回严格标志、真假、问题与警告计数及契约声明范围内脱敏路径；目标存储哈希、strict 及结果形状不一致即失败。连接、验证或关闭异常不回显原文；关闭后再核对证据。该公开 API 不暴露连接内独立 SQL 查询，因此只读启动设置由 URL 和 sessionSettings 固定，不声称已在同一事务查询 read_only 或复现失败瞬间；禁止并发 Schema 变更。未连接第三座库，不调用迁移、签名、自定义 SQL 或写入，不修改原包、候选、历史、依赖或正式 Provider。

ADR-0072 保持 Proposed，原迁移及已消耗单次确认继续冻结。

### 2026-11-26 · PR #228 历史库直接验证与质量警告修复

维护者 Windows 实测 PR #228：直接结构 4/4、执行检查 4/4、候选完整性 7/7，共 15/15；Vite+ 552 格式/392 受检，0 错误、1 条 eslint(no-unsafe-finally) 警告，中文文案 419、Markdown 96、增量退出码 0，工作区干净。日志未单独打印本机 HEAD；远端 b7d5bcd0e607485e75d11fd880447ea0bc8b0105 相对交付 HEAD ea5cb8760751cf60078e46e291500dd9710f0303 为三份源码排版提交。真实历史验收库 adui_scada_test 的直接宽容与严格验证均 ok=true，issueCount=0、warningCount=0、issuePaths=[]，退出 0，十四文件证据指纹 02c5020befa825293d7e7dae68fd274f32c089aecb7e0d7929cdf06d2a79321e 不变，状态 DIRECT_SCHEMA_REVIEW_REQUIRED，签名与部署均 false。这里的数据库结构警告为零不等于 Vite+ 零警告。

维护者从已存在的离线报告提取出 missingPrecheck 与 missingPostcheck 均仅为 schema.public，identicalChecks=[]。该项为已验收的 CREATE SCHEMA IF NOT EXISTS public（实际 SQL 使用双引号）；Runner 的空 postcheck 不会触发预满足跳过，其余 164 项均具备前后检查。不能据此确认实际执行情况，也没有证据将该项视为失败根因。历史库聚合、直接两种路径各自宽容与严格均通过；未复现失败事务内目录，仍无第三座库原始 schemaIssues，CLI rc.35 实际选项仍未核实。

最小修复：E-107 同类复发。入口原 finally 中直接 throw 违反 no-unsafe-finally，且证据复核失败会覆盖先前验证或关闭失败。将成功与异常路径统一交给 runLockedDirectSchemaReview：先等待原只读验证及关闭，捕获既有脱敏诊断，再独立复核固定指纹；指纹不同或复核异常都记录固定中文原因，最后在普通控制流汇总抛出，不在 finally 内改变控制流。成功或失败均执行证据复核，双重失败不输出成功 JSON、不掩盖原始脱敏阶段，不回显第三方异常。保持原 CLI 参数、连接白名单、超时、只读设置、快照、候选、输出格式、退出码 0/4/1、签名及部署冻结。

本批不连接第三座库，不增加新的迁移授权。ADR-0072 保持 Proposed，正式 Prisma 7 Provider 保持不变。PR #228 仍为 Draft，等待 Windows 零警告复验及明确合并授权。

### 2026-11-26 · PR #228 验收关闭与原生迁移失败取证

维护者在明确打印的 HEAD c10e154cb38170b4c58fa4ab9917a089e5bdadb6 实测 PR #228 E-152 修复：直接结构 7/7、执行检查 4/4、候选完整性 7/7，共 18/18，Vite+ 552 格式/392 受检零警告错误、中文 419、Markdown 96、增量退出 0，工作区干净。按明确授权 Squash 合入 3bfb92229980f5f46a1f7c9244d4e3c59ff83d4c。E-152 静态质量与模拟保护复验关闭；修复前真实历史库直接验证两种模式均通过，但此次日志未包含修复后的真实数据库复验，不重复登记为新的数据库实测。

固定 Provider rc.25 上游 Runner 源码 https://github.com/prisma/orm/blob/v8.0.0-rc.25/packages/3-targets/postgres/1-target/src/core/migrations/runner.ts 在事务内结构验证失败时返回 MIGRATION.SCHEMA_VERIFY_FAILED 并携带 meta.schemaIssues；CLI 共享源码 https://github.com/prisma/orm/blob/v8.0.0-rc.25/packages/1-framework/3-tooling/cli/src/utils/runner-failure-error.ts 将 failure.meta 保留在 CLI 错误对象。上游 https://github.com/prisma/orm/blob/v8.0.0-rc.25/packages/1-framework/1-core/framework-components/src/control/schema-diff.ts 的 issueOutcome 明确从 expected/actual 是否存在派生 not-found、not-expected、not-equal；解释类别仅为 differs、possibly-equivalent。固定 CLI rc.35 的最终 JSON 序列化仍须实测，不能将 rc.25 标签共享源码认定为安装包完整实测。现有迁移包装器在内存捕获 stdout/stderr 后仅输出白名单错误码；一次性尝试记录只含范围和指纹。仓库代码未持久化原始 schemaIssues；不能确认维护者是否另有原始机器输出，也不能从恢复后空库反推失败时具体差异。

新增只读离线诊断解析器：只接受已有机器诊断的标准输入，16 MiB 上限，匹配唯一 db.migrate 结构失败封装，兼容直接错误、逐行事件最终错误及最终诊断数组；命令、严重度和结果状态矛盾、重复或畸形结果拒绝。仅输出契约白名单结构路径、由 expected/actual 存在性派生的类别、两种已知解释类别和数量，未知路径脱敏，不输出节点原值、摘要、解释正文、凭据、连接串或任意元数据；缺失列表与空列表分别用 null 与 0 表达，均不代表零差异通过。入口复用原包/固定十四文件门禁，另核对候选 contract.json 长度及 SHA-256，复用已有路径白名单，输出前复核固定证据。离线入口不认证日志来源，不调用 Prisma CLI、数据库驱动、迁移、签名或任何写入；不能通过旧错误码重构丢失的具体结构差异。退出 0 仅表示取得非空合法脱敏差异，4 表示唯一失败但缺少具体差异，1 表示输入或证据拒绝。所有报告 signingAllowed 和 deploymentAllowed 均为 false；旧迁移入口及写入冻结门禁不变。

下一阶段隔离复现方案（仅提议，尚未获得单独数据库操作授权）：保留第三座库、一次性尝试记录、历史验收库、参考库和固定原件。使用完全独立的本机临时 PostgreSQL 实例，选择未占用的专用回环端口、独立数据卷、专用库及一次性凭据，不继承现有容器卷、数据库连接串、根 .env 或其他服务网络。优先核对与既有 PostgreSQL 17.11 相同的实际镜像摘要及环境，不擅自升级。使用候选的独立只读来源副本，核对 CLI rc.35/Provider rc.25、十四文件证据和唯一空起点迁移边；任何执行入口须另行评审连接白名单、实际库/角色/版本、严格空库门禁及一次性授权。仅在明确批准的独立实例执行一次官方原生迁移，捕获官方机器输出，失败时在丢弃原文前提取脱敏 schemaIssues；成功也仅作隔离复现结果，保留现场并停止。若无法取得具体结构差异，再单独评审同一事务内逐项 DDL、目录读取与回滚的实验，而不是继续重复历史库验证。禁止自动创建、重置或清理数据库，禁止重试第三座库、改动正式 Provider、签名、发布或推进引用。本批未实现或执行任何新的在线复现入口。

ADR-0072 保持 Proposed；正式 Prisma 7 Provider 不变。

## 2026-11-26 · 第四座独立实例真实创建与单次迁移取证候选

PR #229 经维护者授权 Squash 合入 68e9cf856d6f8d95b0cea84f69c8cd073c7fb29c。Windows 四组专项 33/33、Vite+ 555 格式/395 受检零警告错误、中文 422、Markdown 96，增量退出 0；未提供本机 HEAD 或工作区状态，远端最后一项仅测试排版。维护者已单独授权第四座独立实例及一次官方迁移，原三库继续冻结。

维护者 Windows 真实离线候选复验退出 0：原件 10、候选 14、结构 46、注释 119、操作 165，官方重新干跑与完整性检查通过，固定指纹 02c5020befa825293d7e7dae68fd274f32c089aecb7e0d7929cdf06d2a79321e。独立容器 adui-scada-prisma8-repro 已创建，镜像 sha256:e5d2edd28b1f8d40a0a6c0c9cdc545b19b56a0d5d88f94bc11a97d970d4700d0，独立卷 adui-scada-prisma8-repro-data、网络 adui-scada-prisma8-repro-net，绑定 127.0.0.1:15433，实际库 adui_scada_fresh_prisma8_repro、角色 adui_scada_native_repro、版本 170011。尚未执行迁移。

本分支新增固定独立入口：拒绝通用连接、额外参数及远程 Docker 上下文，核对镜像、标签、卷、网络、端口、容器身份和真实 PostgreSQL 集群标识；复用二十三类只读预检，保留旧第三座连接守卫和全部写入冻结。固定 CLI rc.35/Provider rc.25、原件、十四文件及独立副本，离线复验、在线唯一边预览及再次只读检查后独占登记；仅执行一次官方 db migrate --to 固定存储哈希 --no-advance-ref。失败捕获两路机器文本，提取脱敏 schemaIssues 并以独立随机密码经 HKDF-SHA256 派生密钥、AES-256-GCM 加密保存原始捕获文本；未知封装不得重试。保留容器、卷、凭据、候选副本及尝试记录，不创建或清理其他资源。新增测试八项独立门禁、两项第四座空库回归；真实迁移、Windows 质量链及固定 RC 机器诊断仍待验收。ADR-0072 Proposed、正式 Prisma 7 Provider 不变。

### 2026-11-26 · PR #230 暂存检查阻塞（E-153）

维护者 Windows 六组专项 51/51、Vite+ 559/399 零警告错误、中文 426、Markdown 96，增量退出 0；但五份格式化文件暂存，真实迁移指令在干净工作区门禁停止，随后 JetBrains 提交 Hook 对独立迁移配置报 TS2591，未提交、未执行迁移或消耗本轮单次许可。仅增加该配置的文件级 Node 类型引用，局部模拟 TypeScript 复现及修复退出 2→0、模拟配置白名单 8/8；Windows 实际暂存检查及提交 Hook 待复验。PR #230 继续 Draft，第三座及其余旧库仍冻结，第四座真实迁移、失败诊断及 Prisma 8 接管仍未验收。

### 2026-11-26 · 第四座真实失败取证结案及 CHECK 修复专项

维护者 Windows PR #230 六组专项 51/51、Vite+ 559 格式/399 受检零警告错误、中文 426、Markdown 96、增量退出 0，最终工作区干净。E-153 修复后的排版提交 a25962d7f4eee6db5a7b5cd35080486ec205c0bd 与真实实验中打印的本机及远端 HEAD 一致；未单独取得 Git Hook 成功原始日志。维护者授权后 Squash 合入 265c02a7fd679abf3771140c4196135b1cbdb40f。

第四座真实 PostgreSQL 17.11 两次身份与 23 类空库检查、唯一空起点在线预览、一次性登记通过；官方原生迁移退出 2、包装退出 1，MIGRATION.SCHEMA_VERIFY_FAILED，捕获未中断，实际操作数量未知。加密原始输出保存、固定十四文件证据复核、容器身份复核均 true，单次授权已消耗。真实密文离线认证解密及两次诊断退出 0：仅 scada_identities_status_check 和 scada_project_release_event_action_check 的 expression 不同，预期 ARRAY_CAST、实际 ELEMENT_CAST，两个原文精确匹配均 true，其他变化字段 0。固定 rc.25 的 SqlCheckConstraintIR 对 exact-named CHECK 直接比较 expression 文本。已确认第四座失败的直接结构原因；第三座没有原始差异，第四座实际回滚目录未检查，不推断其根因或回滚结果。

新专项仅准备独立离线修复 PSL 与官方 Contract：固定两条已观测的表达式文本，将 ARRAY_CAST 改成 ELEMENT_CAST，保持原约束名称和允许值，所有其他 JSON 字段严格相等，仅允许官方新 storageHash；原包、十四文件、八项历史迁移及 119 项历史注释复核不变。新输出仅在根 .artifacts/prisma8-native-check-repair 中生成，不读取数据库口令、不连接任何库、不生成迁移包。第四座原入口和专用配置明确冻结，不依赖本地记录存在。当前仅局部 Node 16/16 实测；固定 RC 发射及 Windows 质量链待验收。新候选往返稳定性及历史库接管均未确认，四库保持冻结，正式 Prisma 7 不变。

### 2026-11-26 · PR #231 工程质量门禁修复（E-154）

维护者 Windows 五组专项 43/43、Vite+ 563/403 零警告错误，中文扫描把第四座保留副本根契约及快照自动生成英文注释误报四处，增量退出 1，文档未执行。精确补齐中文扫描、共享 Format/Lint 对该独立副本的排除，不扩大自有文案豁免，新增两项实际子进程扫描回归并纳入 ready；局部 Node 实测修复前 0/2、修复后 2/2，局部文案检查 7 文件通过。Windows 实际质量复验及第四座副本十四文件指纹尚待核对；没有新修复契约发射结果，PR #231 仍 Draft，四库保持冻结。

### 2026-11-26 · CHECK 修复契约验收与完整离线迁移包候选

维护者 Windows 在 HEAD 15b533cf43cb37b4d378a41248381cc46f3f5b66 完成 PR #231 验收：累计专项 45/45，Vite+ 564 格式/404 受检零警告错误、中文 431、Markdown 96，增量退出 0；固定 RC 官方修复契约发射退出 0，第四座十四文件指纹 02c5020befa825293d7e7dae68fd274f32c089aecb7e0d7929cdf06d2a79321e 单独复核退出 0。维护者授权后 Squash 合入 3537b9b878a2e33da442c9a7ce16d4c41eb9df26。新 storageHash 为 9ab29293ba3d8ce61b05d057a1bfe85acd0b730793971d16dfaa199d4a514436；仅两项已定位的 CHECK expression 与新存储标识改变，正式 Prisma 7 和四座数据库均不变。尚未验证 PostgreSQL 往返。

本批新增完整离线修复包入口：固定已验收三份修复契约 SHA-256、原包、正式生成物、八项历史迁移、119 项历史注释、原十四文件与第四座副本，使用固定 CLI rc.35/Provider rc.25 和两份固定无连接配置。仅在 apps/server/.artifacts/prisma8-native-check-repair-package 下新建 plan（十份证据）及 complete（十四份证据）；从 @empty 官方规划，核对完整快照及 46 项独立 DDL，并按原顺序深比较所有结构操作，只允许目标两张表的已知谓词原文替换，前后置检查及参数不可任意漂移。复用既有中文注释构造和 TS 语法节点插入、官方干跑、自发射及 migration check，要求完整 165 项操作与干跑一致，检查覆盖保持原有 schema.public 无前后置检查、其他无相同检查的事实。最终输出官方新迁移标识及本地独立证据指纹，后者不是官方迁移哈希；roundTripVerified、signingAllowed、deploymentAllowed 均 false。新输出目录禁止覆盖、失败保留诊断，精确排除生成目录而非全部 .artifacts；不读连接变量、不执行数据库命令、不改变旧迁移/正式 Provider/冻结策略、不推进引用。

协作容器实际 Node.js 22.16.0 执行新增纯离线专项 8/8、中文扫描实际子进程回归 2/2，均退出 0。核对本机与远端 Blob：共享规划检查 bd6d87702881de12be81b66227965dc3b4b32784、修复包核心 ae67598198fef821af8d6d7f88a116249126cc3f、测试 0a63a04c27802b91cc7618b69537a2a6a35e99e5、既有修复契约核心 f1c0ce1e1b8c3df6cc4e7f4892b73387d16e4047、中文扫描 48564f4a5fda754f6ab2f9df9b24f4755be29019、中文回归 a1d93726f0d1d0ac2dc4d69e1323f78fe150215b。协作容器缺少完整仓库、固定 Prisma RC、pnpm、Vite+，未执行真实规划、自发射、完整性检查、全仓质量链或任何数据库命令。必须由 Windows 验收实际官方产物；若 RC 输出或检查条件与已固定证据不同，拒绝并保留，不能放宽门禁以通过。

### 2026-11-26 · PR #232 验收与固定修复包离线复验

维护者 Windows 在 HEAD `31851343f513681db6eb063bcd4aee286f9fad96` 实测 PR #232：累计专项 54/54、Vite+ 569 格式/409 受检零警告错误、中文文案 436、Markdown 96；固定 RC 真实完整离线迁移包生成及生成后质量复验均退出 0，工作区干净。GitHub 确认合并提交 `f39176464e1805a4443cd4360b70891fa0093cb2`。固定结构迁移标识 `fce9c3dfdc0b5300cc1d128b07a6be03f618f89df7dd8d43ed2712881aee93c8`，完整迁移标识 `5cc4b025c41e1b5479cf29a86d6252806ff5bd517ef5c24b80fa6b89cf3c182e`，真实目录 `20261126T0620_scada_native_check_repair`，24 文件及两份配置的证据清单指纹 `13360ad35e8a1742f7d6a8eea99162fc11f33aea4d45d2075390ce4d2bef9a86`。

新增固定证据清单与已有修复迁移包离线复验模式：先验证固定清单指纹，再逐个读取精确目录、拒绝链接或额外对象并核对实际文件长度及 SHA-256；复用历史原包、第四座保留副本、修复契约、固定 CLI rc.35/Provider rc.25、无连接配置门禁。逐项复核 46 项结构、两处允许谓词变化、119 项历史注释、完整 165 项操作、快照与保存的官方干跑，重新运行固定官方 --dry-run 与 migration check，动作前后及失败后重新核对原件，拒绝非零退出、信号、标准错误和证据漂移；失败短路，不覆盖文件、不写新日志、不重新规划或实际自发射、不读取数据库连接信息、不连接或改写数据库。只允许原验收工作区，因为已保存规划包含实际绝对路径。报告只证明离线复验，roundTripVerified、signingAllowed、deploymentAllowed 均 false，四座数据库继续冻结，正式 Prisma 7 不变。

协作容器 Node.js 22.16.0 实际新增纯离线回归 10/10，核心、测试及新服务端模块 node --check 通过；本地与远端 Git Blob 一致：核心 `698f377a503d1f82800fdfac5571fbfef8ec6928`、测试 `45533fc2727e37828bbaf125f8b2c2f77aa5b481`、清单 `f1349416d5d365c3553720d58491d40f320c86c3`、服务端复验模块 `4704f7ff307d1429e6124acf01d6bff7d4173ffe`。清单从维护者上传的真实生成报告独立提取并重算指纹匹配；协作容器没有真实候选的 24 文件、完整仓库、固定 RC 或 Vite+，没有执行新入口真实官方复验及全仓检查，不能把清单一致或模拟命令测试视为真实复验通过。

### 2026-11-26 · 固定修复包真实复验与 CHECK 往返计划

维护者 Windows 在 HEAD `687f17766b02f2d1e7a1b4747bd0545985e1bd64` 实测 PR #233 专项 25/25（10+8+7），Vite+ 573 格式/412 受检零警告错误，中文文案 439 文件、Markdown 96，增量及连续两次官方离线复验退出码均为 0，工作区干净。两份报告均为 NATIVE_CHECK_REPAIR_PACKAGE_LOCKED_REVIEW_REQUIRED、46 项结构、119 项注释、165 项完整操作、24 文件及两配置，证据指纹 `13360ad35e8a1742f7d6a8eea99162fc11f33aea4d45d2075390ce4d2bef9a86` 不变；offlineReviewPassed/evidencePreserved=true，regenerated/roundTripVerified/signingAllowed/deploymentAllowed=false。远端相对交付 HEAD 仅四份源码排版；按明确授权 Squash 合入 `713c638ecb3bb77b0fae85ce474e5b1298d0e407`。GitHub 未返回额外 CI 记录。该验收关闭固定离线复验阻塞，不等于 PostgreSQL 迁移成功。

下一批仅准备两个 CHECK 谓词最小往返验证的离线计划与观察判定器。固定 PostgreSQL Provider rc.25 上游 `packages/3-targets/postgres/2-adapter/src/core/control-adapter.ts`（https://github.com/prisma/orm/blob/v8.0.0-rc.25/packages/3-targets/postgres/2-adapter/src/core/control-adapter.ts）确实以 pg_get_expr(c.conbin, c.conrelid) 取得裸谓词并保留原文，筛选本地表 CHECK；不能以 pg_get_constraintdef 或自行格式归一化替代。计划绑定原始及修复契约、已验收 24 文件两配置证据，复用完整官方离线复验。仅目标 public.scada_identities.status 和 public.scada_project_release_events.action，保留实际 varchar(16)、NOT NULL、exact-named 约束名。每项包含 legacy（已确认第四座的旧形式到修复形式差异）、repair（直接提交修复形式）、replay（未来将已核验相同的 repair 反向提取原文再次提交）三阶段；后两阶段预期 pg_get_expr 原文与修复形式逐字一致。共六个阶段，每阶段两个允许值、五个非法值及一个 NULL，预期分别为 accepted、23514、23502，共 48 项计划输入。NULL 拒绝来自 NOT NULL 而非 CHECK。本计划省略其他业务列及默认值，仅测试单列显式输入，不能证明完整表及迁移行为。

本批不包含数据库客户端、SQL 执行器、创建容器或新数据库命令。未来如另获授权，须在独立 PostgreSQL 17.11（170011）、同镜像及经核实的排序规则环境，以相同 public 表名分别创建最小关系并在阶段间回滚恢复空目录；通过 pg_catalog 核对约束元数据及精确表达式，用受控合成输入和独立保存点检查结果及错误码，核实回滚和退出，不访问业务数据。实际报告采集及来源认证、隔离目标身份、一次性执行门禁另批实现并评审。观察判定器严格要求固定计划指纹、版本、六个有序阶段、元数据、提交与提取原文、48 个结果，只输出匹配分类和计数，不回显任意输入；匹配仍不证明来源真实，始终 observationSourceAuthenticated/roundTripVerified/historicalAdoptionVerified/databaseExecutionAllowed/signingAllowed/deploymentAllowed=false。四座现存数据库及证据持续冻结，不创建第五座，不启用旧入口，不签名、部署、切换正式 Provider 或修改历史迁移。ADR 保持 Proposed。

### 2026-11-26 · 固定 CHECK 往返事务模拟与隔离边界

PR #234 已按维护者明确授权合入集成分支，Squash 提交 `1641e2277706c00903d6350b7aa803d3adb20d36`。维护者 Windows 实际 HEAD `92d32648ff23e7d1dd501fc5635a0691630d66d7` 的四组专项 33/33（8+10+8+7）、共享配置、Vite+ 575 格式文件/414 受检文件零警告错误、中文 441 文件、Markdown 96 份均通过；增量退出码 0，真实固定包离线计划退出码 0，工作区干净。远端相对交付 HEAD 仅三份源码排版调整，未返回额外 CI 记录。真实计划指纹 `17c106877fe8e3177d405ac31fb335ce76c714511ce1eef537d3cf139e723d3a`，六阶段 48 个计划输入，所有执行、真实往返、接管、签名和部署许可均 false。

本批将真实验收指纹固定到既有离线计划入口和事务协议模拟器，复算完整 payload 并要求所有许可仍为 false；计划篡改后重算亦拒绝。拟议第五座仅为模拟配置：PostgreSQL 17.11（170011），沿用第四座的镜像 ID，独立容器 `adui-scada-prisma8-check-roundtrip`、同名前缀独立卷 `-data` 与网络 `-net`、仅回环 `127.0.0.1:15434`、数据库 `adui_scada_fresh_prisma8_roundtrip`、角色 `adui_scada_native_roundtrip`。端口可用性与实际镜像、卷、网络、排序规则及集群身份尚未核验。模拟边界要求本机 Linux Docker、独立资源、容器与 TCP 集群标识相等且不同于四座冻结库的标识（允许旧库共享集群）、参照与目标排序规则元数据完全相同、23 类空库及无其他会话、数据库所有权与默认只读。模拟事实不认证来源，真实采集和同一连接的事务内复核、独占一次性许可及真实证据留存仍未实现。

模拟器按两项目标各 legacy、repair、replay 六阶段发出固定 BEGIN / CREATE TABLE / 目录反向提取；核对真实计划预期的精确谓词、约束名、列、类型、非空、验证、本地、普通持久关系及唯一单列 CHECK 等元数据，replay 只接受上一 repair 目录返回且已精确核验的表达式。每个合成值单独 SAVEPOINT，参数化 INSERT RETURNING，接受必须返回一行精确值；23514 必须对应本表指定 CHECK，23502 必须对应本表指定列。每项均 ROLLBACK TO SAVEPOINT 再 RELEASE；每阶段外层仅 ROLLBACK，确认命令状态并重新检查空库和身份。失败停止并尽力回滚，独立保留回滚与后置核验失败分类，不回显任意异常原文。该协议仅由注入的模拟适配器运行，没有真实驱动、Docker 或数据库入口，报告为 NATIVE_CHECK_ROUNDTRIP_EXECUTION_SIMULATED，所有真实许可和来源认证均 false。没有运行任何 PostgreSQL SQL、创建第五座、访问或修改四座冻结库、删除证据、重试旧迁移、签名或部署；正式 Prisma 7 不变，ADR 保持 Proposed。

协作容器 Node.js 22.16.0 实际运行新增纯模拟测试 12/12、两文件 node --check 通过，远端 Git Blob 与本地一致：核心 `3cbd314dddc3099db0d65783ca81639d25b96683`、测试 `07f4f8b43df0a7fcfc4f802bd4d17a4a056a0da9`。模拟覆盖固定指纹与篡改、身份及排序规则、六阶段 48 次参数化保存点、真实目录输出的模拟漂移、错误约束与列、错误 SQLSTATE、事务开始失败、保存点回滚异常、外层回滚失败、后置边界漂移及失败停止。没有完整仓库工具链、固定 RC 产物或 PostgreSQL 服务；Windows Vite+、文案、文档、原固定包真实离线计划复验尚待验收。48 项为模拟输入结果，不是数据库实际验证。

### 2026-11-26 · 第五座独立实例宿主机只读预检

PR #235 已按维护者明确授权 Squash 合入集成分支 `449a81b406de2a895639126e68327072f22c60e9`。Windows 验收 HEAD `091af5eaef1ae80ed19479d9b5b5edbc03e3b945`：三组专项 30/30（12+8+10），Vite+ 577 格式文件、416 受检文件零警告错误，443 个中文文案文件、96 份 Markdown，增量和真实离线计划退出码 0，工作区干净。固定计划指纹 `17c106877fe8e3177d405ac31fb335ce76c714511ce1eef537d3cf139e723d3a`，全部数据库执行及签名部署许可仍为 false。

本批只增加第五座创建前宿主机只读预检。拒绝非 Windows、附加参数和 Docker 环境覆盖；先从本机上下文取得端点，仅允许两种固定 Windows 命名管道，后续 Docker 查询显式固定 --host，并要求 Linux 引擎、第四座保留容器镜像 ID 与本机固定镜像完全相同、第五座容器/卷/网络均不存在（含停止容器），再用无 Profile 的固定 Windows PowerShell Get-NetTCPConnection 检查所有本地 TCP 记录中的 15434。任何子进程异常、非零、信号、标准错误、资源重名或端口异常均短路并仅返回固定中文诊断；子进程不继承数据库连接串或凭据。不执行 Docker exec、run、pull、create、删除或 PostgreSQL 操作。报告 NATIVE_CHECK_ROUNDTRIP_HOST_REVIEW_REQUIRED，仅表示当前宿主机观察通过，不认证真实数据库来源；portReserved、resourceCreationAllowed、observationSourceAuthenticated、databaseExecutionAllowed、roundTripVerified、historicalAdoptionVerified、signingAllowed、deploymentAllowed 均为 false。端口检查不是端口预留，不能证明排除端口范围、未来竞争或 Docker 发布成功。第五座仍未创建，后续身份、排序规则、23 类空库与实际执行许可需分别核实；四座数据库及正式 Prisma 7 保持冻结边界。

### 2026-11-26 · 第五座创建前冻结库目录只读采集

维护者 Windows 在 HEAD `ea010893095dcaf434f06dba844f819822b4e45a` 实测 PR #236：三组定向专项 28/28（8+12+8），共享配置通过，Vite+ 579 个格式文件/418 个受检文件零警告错误，445 个自有代码或配置文件通过中文文案，96 份 Markdown 通过；增量及真实离线计划、宿主机只读预检退出码 0，工作区干净。固定计划指纹 `17c106877fe8e3177d405ac31fb335ce76c714511ce1eef537d3cf139e723d3a` 不变。真实宿主机报告 NATIVE_CHECK_ROUNDTRIP_HOST_REVIEW_REQUIRED，hostPreflightPassed/portObservedUnused=true，portReserved、resourceCreationAllowed、observationSourceAuthenticated、databaseExecutionAllowed、roundTripVerified、historicalAdoptionVerified、signingAllowed、deploymentAllowed 均 false。GitHub 核实最终 HEAD 与 Windows 日志一致、无冲突和未解决审查意见，维护者明确授权后 Squash 合入 `41a13e7679668c60307e85a8db583b88eba6d209`。端口观察不是预留，未创建第五座实例。

本批仅开发第五座创建前的冻结库系统目录只读采集入口，不提供创建或写入命令。单独确认参数 `--confirm-frozen-catalog-readonly` 之外的任何参数均拒绝；先复用既有宿主机预检，在同一个已核验 Windows 本机 Docker 端点内，以固定 Compose 项目/服务标签定位唯一历史 PostgreSQL 容器并核对运行状态和完整容器 ID；核对第四座容器运行状态、独立实验标签、固定镜像与不同容器 ID。仅两次固定 `docker exec`：通过容器内 `postgres` 系统用户、清空进程继承环境、固定 Unix socket、非交互 psql、不加载 psqlrc、不提示口令，分别访问 adui_scada_test 和第四座专用库。每次使用 `BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY`、固定超时及 default_transaction_read_only、只读 SELECT `pg_catalog.pg_database`/`pg_control_system()` 并 ROLLBACK；前三库通过同一共享系统目录精确核对三条目标元数据，不分别连接其业务数据库。真实连接身份、角色、170011 版本、当前和默认只读、重复读、目标数据库集合、两个集群标识不重复均须通过。仅比较四个冻结库的 UTF8、locale provider、LC_COLLATE、LC_CTYPE、locale、记录版本及实际排序规则版本；缺失、未知、自定义 ICU 规则或版本漂移一律停止另行评审。不读取业务表、配置凭据、根 .env 或完整容器环境，不修改数据库、容器、卷、网络、访问权限或既有证据，不自动降级认证或重试。此阶段保守地要求四个库的排序规则完全相同；实际存在不同合法设置也必须人工评审，不能为通过而刷新排序规则版本。报告只输出经白名单校验的参考排序规则及计数，不输出容器/集群原始标识。报告状态 NATIVE_CHECK_ROUNDTRIP_REFERENCE_REVIEW_REQUIRED，observedDatabaseCount=4、observedClusterCount=2、referenceCatalogObserved/allFrozenCollationsMatch/recordedCollationVersionMatches=true，沿用宿主机八个 false 许可字段；不认证后续目标 TCP 集群或保证下一次状态不变。第五座创建、独立凭据、目标同一连接内核验及真实 48 项实验仍须单独授权和实现。

### 2026-11-27 · 冻结库排序规则版本证据语义修正

PR #237 已经维护者明确授权 Squash 合入 `fc459570f39708cc3746bc140d8d9e3fe96d6425`。Windows 增量验收四组专项 35/35（7+8+12+8），共享配置通过，Vite+ 582 格式文件/421 受检零警告错误，中文文案 448 文件、Markdown 96，退出码 0、工作区干净；增量日志未独立打印本机 HEAD。维护者另行明确授权四个冻结库系统目录只读核验，并在已打印的合并 HEAD 上实际执行固定离线计划与目录采集，退出码 0；计划指纹 `17c106877fe8e3177d405ac31fb335ce76c714511ce1eef537d3cf139e723d3a` 不变，四库两集群、UTF8、libc（c）、LC_COLLATE/LC_CTYPE 均为 en_US.utf8、locale=null、记录版本=null，旧报告 recordedCollationVersionMatches=true。旧源码将实际版本与记录版本作严格相等比较，由此可知实际版本亦为 null；这只能证明目录字段相同，不能视为排序规则版本或运行库身份已获认证。八项宿主机许可均为 false。

本批修正 PR #237 的目录报告语义，保留已记录的历史原始结果，不改 SQL 查询、只读事务、角色、库名、端口、固定证据及正式 Prisma 7。新增 actualVersion 字段；仅两版本均存在且相等才报告 recordedCollationVersionAvailable=true、recordedCollationVersionMatches=true、recordedCollationVersionStatus=MATCHED；libc 两版本均为 null 时报告 false/null/UNAVAILABLE，缺失字段、单侧 null、版本不一致、非 libc 双 null、自定义规则均拒绝。保留 allFrozenCollationsMatch 兼容字段，其含义仅为目录元数据一致，并以 allFrozenCollationCatalogMetadataMatch 明确说明。两座容器必须与已固定镜像 ID 相同；仅通过 Docker inspect 的固定模板读取挂载目标 JSON（不读取源路径或环境），并以两次 docker diff 检查指定 libc/locale 路径及其祖先和子树的可见变更。路径不规范、挂载覆盖、可见文件变更、异常输出均先于数据库连接拒绝，保留固定中文诊断。本次保守规则也可能因 Docker 报告的祖先目录变更而拒绝正常容器，须评审实际观察，不删除、重建、清理或修改冻结容器以通过。成功仅报告 containerImageIdentityMatched=true、localeRuntimePathsObservedUnchanged=true，collationRuntimeIdentityVerified 始终为 false；Docker inspect/diff 不是实际进程加载库的内容哈希或 locale 行为认证，亦不排除未列路径、环境覆盖、并发变化。第五座尚未创建，后续创建与真实执行仍须分别授权；所有许可及来源认证继续为 false。

### 2026-11-27 · 第五座实验端口改为 15444

维护者在原端口候选 HEAD `9addf51f408c1a326183c4bf0593bdc38bfbfc0c` 的 Windows 验收：四组专项 40/40，共享配置通过，Vite+ 582 格式/421 受检零警告错误，中文 448、Markdown 96，增量退出 0；真实离线计划成功并返回固定指纹，随后真实只读入口因宿主机端口存在 TCP 记录或检查结果异常而退出 1，工作区干净。未定位到具体占用或输出异常原因，未取得更新后的四库目录报告。

维护者明确要求将尚未创建的第五座 CHECK 往返实验宿主机端口由 15434 改为 15444。当前唯一固定目标为 `127.0.0.1:15444`，容器内 PostgreSQL 端口仍为 5432；其他目标身份、镜像、库名、角色、卷、网络和四个冻结库均保持原状。此决定取代前文的第五座 15434 拟议配置，不修改前文历史验收证据。`roundTripTarget.port` 是运行时单一配置源；宿主机预检继续要求所有目标端口 TCP 记录为空数组，旧 15434 及其他目标端口的模拟身份拒绝。不接受环境或参数覆盖，不自动选择端口，不清理进程，不改变创建或执行许可。固定离线往返计划不包含宿主机端口，计划指纹 `17c106877fe8e3177d405ac31fb335ce76c714511ce1eef537d3cf139e723d3a` 不变。15444 实际可用性、排除端口范围及未来发布绑定尚未核实。

### 2026-11-27 · 第五座待审批创建契约

维护者 Windows 在 HEAD `1321aab1a1a1f52289e1d43d5b6f9b50aef4201b` 完成四组专项 40/40、共享配置、Vite+ 582 格式/421 受检文件零警告错误、中文 448 文件、Markdown 96，增量退出码 0。15434 实际由其他项目容器占用，按维护者决定改用 15444；历史及第四座容器退出后已由维护者恢复原有容器运行。固定离线计划及四库目录真实复验退出码 0，15444 观察无占用，四库两集群及固定镜像、指定路径检查均通过。UTF8、libc、LC_COLLATE/LC_CTYPE 均为 en_US.utf8，locale/version/actualVersion 均 null；recordedCollationVersionAvailable=false、recordedCollationVersionMatches=null、状态 UNAVAILABLE，collationRuntimeIdentityVerified=false，八项许可均 false。工作区干净，维护者明确授权后，PR #238 Squash 合入 `fb0cbd681b19ddd8997401b8f5b9d95ab86fd4ea`，无额外远端 CI 记录。端口未预留，尚未创建第五座。

本批仅增加第五座待审批创建契约及请求匹配器。只读入口复用同一固定本机 Docker 端点的四库目录采集，要求整份参考报告与 PR #238 真实观察完全一致；拒绝缺失、额外、伪造许可、旧端口、资源或镜像变化、排序规则漂移。计划固定 127.0.0.1:15444 -> 5432、原镜像 ID、新独立容器/本地命名卷/专用 bridge 网络、禁止复用现存资源、禁止拉取镜像、禁止自动重启，部分创建失败应保留现场。卷目标拟定为 /var/lib/postgresql/data；实际固定镜像卷声明及入口行为尚待验证。初始化拟定 UTF8、libc、--locale=en_US.utf8（统一 locale 类别，不将其他类别视为已核验）、本地和 TCP 均 SCRAM-SHA-256；专用角色作为隔离实例 bootstrap superuser，禁止用于生产。凭据策略为专用环境变量 SCADA_PRISMA8_NATIVE_ROUNDTRIP_PASSWORD、32 字节随机数十六进制编码；本批不读取、生成、保存或输出任何真实凭据，不修改根 .env。实际初始化阶段不得提前开启阻止 bootstrap 的全局只读；初始化后未来受控连接必须验证默认只读设置。参数根据 PostgreSQL 17 initdb 文档 https://www.postgresql.org/docs/17/app-initdb.html 拟定，Docker 固定镜像实际初始化、SCRAM 本地认证及 locale 可用性仍需后续验证，失败不得降级、改变既有库或自动重试。创建计划 SHA-256 独立于原 CHECK 往返计划指纹。请求匹配器仅核对专用确认字符串与重新计算的创建计划指纹，不能认证操作者、消费一次性授权或发出 Docker 写命令；当前只读 CLI 不接受创建参数，没有实例创建入口。即使请求匹配，所有许可、creationAttemptClaimed 及完整运行时身份认证仍为 false。未来须在单独明确授权后实现并复验创建执行器、一次性记录、目标资源所有权与竞争检查、凭据传递、实际集群身份排除、排序规则、23 类空库及其他会话检查；不得将已匹配指纹当作真实写入授权。

### 2026-11-27 · 第五座停止态资源创建执行器

维护者 Windows 在 HEAD `9fb7261f692b7d1b2756a18719a660c13f36b5d0` 完成 PR #239 验收：五组专项 48/48、共享配置、Vite+ 585 格式/424 受检文件零警告错误、中文 451 文件、Markdown 96、增量退出码 0；正常提交并推送两份源码格式化，远端核对无业务语义变化，真实离线往返计划及创建计划复验退出码 0，工作区干净。原往返计划指纹 `17c106877fe8e3177d405ac31fb335ce76c714511ce1eef537d3cf139e723d3a`、创建计划指纹 `69cd50940b9e3ff9752aa45eea3ff60bc34214ca7127908259a54897c6013dd7` 均一致，所有许可及 creationAttemptClaimed=false。维护者明确授权后 Squash 合入 `8b8f5b569b375e11a0fb0c4d2bcd1caec302caa1`，无额外远端 CI 记录。

本批新增受控停止态资源创建执行器：固定 Windows 本机、已验收的专用确认字符串及创建计划指纹，专用凭据只接受 64 位小写十六进制格式，不将格式检查视为随机性证明。重新执行已授权的四库系统目录只读采集，并保留同一预检取得的本机 Docker 端点（不改变原公开报告）；严格复算创建计划并检查固定镜像 ID、唯一卷声明 /var/lib/postgresql/data、入口 docker-entrypoint.sh 和命令 postgres。首次 Docker 写命令前，在同一工作区根目录 `.artifacts/prisma8-native-check-roundtrip-creation` 原子独占创建目录并以 wx 及 flush 写入 attempt.json，记录固定指纹与 128 位随机尝试标识，不含凭据；路径链接、任何已有目录或登记失败均拒绝。依次创建专用 local 数据卷、bridge 网络、停止态容器，仅回环 127.0.0.1:15444 映射 5432，镜像 pull=never、restart=no、volume-nocopy，所有资源带固定 scope 与本次尝试标签；检查卷驱动、标签、无额外选项、容器占用，网络完整 ID、唯一名称、标签及端点占用，随后检查容器完整 ID、created 状态、固定镜像、卷挂载、HostConfig 端口配置、网络模式、禁止特权/自动移除/全部端口发布、入口及命令，最后复验卷与网络归属并独占保存 result.json。Docker volume create 同名可能复用，不能仅凭返回名称判成功；任何异常均停止、保留记录和部分资源，不清理、不重试、不启动。专用环境变量 SCADA_PRISMA8_NATIVE_ROUNDTRIP_PASSWORD 仅通过创建容器子进程 POSTGRES_PASSWORD 传递，不进入命令参数、报告、记录或源码；其他子进程仅继承既有系统白名单。不读取完整容器环境，Docker 管理员仍可访问容器保存的环境值，后续必须保护该本机凭据。停止态成功报告只描述观察到的资源及已消费的尝试记录；containerStarted、databaseInitialized、portReserved、resourceCreationAllowed、databaseExecutionAllowed、roundTripVerified 等均 false。停止态端口映射配置不等于实际端口绑定，卷标签及本地登记不能防御具备 Docker/文件系统管理权限的并发操作者或跨工作区故意重置；实际启动前须重新核验归属、容器配置、端口及证据。本批未创建真实资源、未运行 Docker start/SQL/迁移，不改变四个冻结库、历史证据或正式 Prisma 7。真实停止态创建必须在验收、合并后取得维护者单独明确授权；启动与初始化仍为后续独立阶段。

## 2026-11-27 · Prisma 8 全新安装路线

维护者已完成旧项目八容器、六命名卷、三网络清理，重新启动基础设施 PostgreSQL 19.0、Redis 8.12.0、Keycloak 26.8.2。新业务库 public 表数量为零，Keycloak 独立逻辑库存在。PR #240 已合并的历史实验停止推进。新增 Git 原生契约、中文注释、独立首次初始化及只读预览入口，默认 Docker 启动仅启动基础设施。正式 NestJS Provider 仍为 Prisma 7，禁止旧迁移和旧应用启动路径接管新库；真实原生发射、只读规划、首次初始化及正式运行时切换待验证。第三方服务镜像 latest，Node 镜像、pnpm 与 Prisma 固定版本不变。

### 2026-11-27 · PR #241 已合并，原生业务库初始化完成

维护者在 Windows 已验收 PR #241 四组专项 54/54、Vite+ 592 格式/430 受检零警告错误、中文 457、Markdown 97、增量退出码 0；格式化提交 09385336fa9a7880965c89597b85dea7b1742a99 正常 Hook 通过并推送，实际原生发射及 PostgreSQL 19 空库只读预览退出 0（23 类、45 项新增）。明确授权后 Squash 合入 4a06766da5d9ec99bed96104dc26c17d21112d43。合并后再次空库预览成功；维护者另行授权并在检查分支、提交和干净工作区后真实首次初始化，返回 FRESH_DATABASE_INITIALIZED；独立 docker:db:status 返回 FRESH_DATABASE_VERIFIED，退出码 0、工作区干净。两次报告均为 serverVersion=190000、databaseInitialized=true、存储指纹 9ab29293ba3d8ce61b05d057a1bfe85acd0b730793971d16dfaa199d4a514436、12 表、85 字段、36 CHECK、20 非主键索引、13 外键、119 注释。此后禁止重复首次初始化或运行旧迁移。

当前工作为全新原生契约运行时切换前评审，尚未替换正式 Provider，待维护者实际原生类型与 PostgreSQL 只读运行时验收。

### 2026-11-27 · PR #242 已合并，开始正式 Provider 实现

PR #242 维护者 Windows 实测 Core 构建与旧客户端离线生成成功，专项 24/24（17+7），Vite+ 594 格式/432 受检文件零警告错误，中文 459 文件、Markdown 97、增量退出 0；两份源码格式化正常提交 Hook 通过并推送 HEAD f1324c126bf7e7954cce30c207776f14d1d2412b，远端差异仅排版。实际 FRESH_RUNTIME_REVIEW_READY，PostgreSQL 190000、存储指纹 9ab29293ba3d8ce61b05d057a1bfe85acd0b730793971d16dfaa199d4a514436、12 表、85 字段、36 CHECK、20 非主键索引、13 外键、119 注释；databaseInitialized、nativeRuntimeTypesVerified、missingScopeVerified、readOnlyBoundaryVerified 均 true，providerSwitched=false，退出码 0、工作区干净。已按维护者明确授权 Squash 合入 87c8382b41418bee1e65d354705ec12ccdeb2d69，未取得额外远端 CI 记录。

实现独立 Prisma8Service 与 Prisma8DatabaseModule，原生 PSL 离线发射到 src/generated/prisma8-runtime，固定版本、存储指纹、声明和注释门禁沿用全新安装入口；旧 Prisma 7 客户端及旧 Prisma 8 候选生成物暂保留，禁止互相覆盖。原生生成纳入服务端 db:generate 及构建/启动依赖，Git、Docker 上下文及共享 Format/Lint、中文扫描仅排除新增的精确生成路径。Provider 由 Nest 管理一个进程内连接池，初始仅支持本机 adui_scada:15432 固定开发边界，拒绝生产环境默认配置、远程/Keycloak/历史库、额外连接参数；启动查询核验实际数据库、角色、Schema、PostgreSQL 19、只读设置、集群标识及 app 原生标记 core_hash，不能把官方运行时的 marker 告警当作硬门禁。随后以实际原生 ORM 查询随机不存在工程联合键，再复核连接；启动失败或关闭期间拒绝暴露客户端，按顺序释放运行时和调用方连接池，保留脱敏失败阶段。单独只读烟测复用既有严格结构、注释和本机 Docker 集群身份核验，使用编译后的 Nest TestingModule 实际装配 Provider，配置只读且传入真实集群标识，确认启动、同一提供方客户端、关闭后拒绝访问。当前不导入正式身份或工程 HTTP 模块、不改变旧业务仓储隔离门禁；providerSwitched=false。正式生产角色及容器内连接策略、业务写事务、实际 Docker 构建和完整应用切换另行验收。

### 2026-11-27 · PR #243 已合并，身份与工程 ACL 原生查询端口

PR #243 维护者 Windows 实测 Core 构建、Prisma 7 客户端及 Prisma 8 原生运行时契约离线生成成功（FRESH_RUNTIME_CONTRACT_EMITTED、databaseAccessed=false）；三组专项 34/34（25+7+2），Vite+ 600 格式文件/438 受检文件零警告错误，中文 465 文件、Markdown 97、NestJS 构建及增量退出码 0。三文件正常格式提交 34dc2a20f39770f33085a8babefb094d54a85931 已推送，远端核对仅排版。真实 FRESH_PROVIDER_SMOKE_READY，PostgreSQL 190000、providerReady/providerClosed/readOnlyBoundaryVerified/databaseInitialized=true、providerSwitched=false，原存储指纹及 12 表、85 字段、36 CHECK、20 非主键索引、13 外键、119 注释一致，退出码 0，工作区干净。按维护者明确授权 Squash 合入 b9248081590337c50f4151eb5cc2b5c09b1f9fce；未取得额外远端 CI 记录。

将正式 OIDC 回调的已验签外部身份预绑定查询与工程 Guard 的前置 ACL 查询从具体 Prisma 客户端抽离为 AuthorizationReadStore，保留旧模块显式 Prisma 7 过渡绑定及已有联合键、权限投影、会话签发、HTTP 与锁内授权语义。新增 Prisma8AuthorizationModule，仅导入已验收 Prisma8DatabaseModule，使用新原生生成 Contract 实现相同端口，不复制连接池，不使用旧隔离候选或将隔离库写入门禁改为业务库。身份只查询既有活跃映射，不自动注册；完整权限集合仍由 hasProjectPermission 按可信租户、主体、工程及操作判定，非法标识查询前拒绝，固定主体副本，数据库异常固定 503，不记录授权成功。原生仓储使用 Prisma8Service.readTransaction 及新 readPrisma8Transaction，在同一 ReadCommitted 事务前后核验实际数据库、角色、Schema、PG19、集群标识、原生 marker core_hash、配置与实际只读状态及非恢复模式；只有查询及边界复核均成功才返回结果。读仓储只包含 SELECT/ORM 查询；真实烟测强制 PostgreSQL 默认及事务只读，正常可写配置只核验模式一致，不宣称所有未来业务事务都强制只读。扩展原有真实 Provider 烟测：实际 Nest 装配原生端口及正式 ScadaProjectGuard，以随机不存在的身份及租户/工程联合键核验空映射、空授权、固定 404 与 permission_denied 审计，不打印凭据或业务行，不写业务数据、不挂载 HTTP 根模块。当前正式 HTTP 根模块仍明确使用旧过渡绑定，providerSwitched=false；会话及 OIDC 事务、工程版本和发布写事务统一切换后再启动原生正式应用，禁止混合两代数据库运行。

### 2026-11-27 · PR #244 验收阻塞及修复

维护者 Windows 修复前全新原生专项 28/28、原生运行时 7/7、四份身份及装配专项 39/39、HTTP E2E 63/63，共 137/137；Core 构建、双版本客户端/契约生成及共享配置通过。vp check --fix 在 445 个受检文件中报告 TS2739 一项错误、零警告，格式化完成但增量退出码 1；后续独立 vp check、中文、文档、服务端构建和真实原生授权只读烟测未执行。日志未给本机 HEAD。

已定位 E-157，仅为 apps/server/test/prisma8-project-acl.db-spec.ts 中的历史 Prisma 7 Guard 构造调用补充 Prisma7AuthorizationReadStore 导入并包装原 database；复用现有适配器，不新建客户端、不改变 Prisma 8 对照 Guard、隔离库 URL、授权断言、撤权及清理逻辑。不改生产代码、数据库或配置。 当前仅完成修复候选及最小类型复现；完整 Windows 零警告错误门禁、构建和真实原生授权烟测待验收。PR #244 保持 Draft，不切换正式根模块，不执行历史迁移。

### 2026-11-27 · PR #244 合并及原生身份事务接管候选

PR #244 Windows 修复后 Core 构建、双契约离线生成、Vite+ 607 格式文件/445 受检文件零警告错误、中文 472、Markdown 97、NestJS 构建、git diff --check 均通过，增量退出 0；此前修复前专项与 HTTP E2E 137/137。正常 Hook 格式化提交 c0990870e13e8cf143af144344c3f96d49b563ae 已推送，五文件远端差异仅排版。真实 FRESH_PROVIDER_SMOKE_READY，PostgreSQL 190000、databaseInitialized/providerReady/providerClosed/readOnlyBoundaryVerified/authorizationReadVerified/missingProjectDenied=true、providerSwitched=false，存储指纹 9ab29293ba3d8ce61b05d057a1bfe85acd0b730793971d16dfaa199d4a514436、12 表、85 字段、36 CHECK、20 非主键索引、13 外键、119 注释，退出 0、工作区干净。维护者明确授权 Squash 合入 02087974c7cba37857cae1984c0a5fc2a09fb16d；无额外远端 CI 记录。E-157 的 Windows 类型修复已复验，历史隔离库写入测试未执行。

新增共享 Prisma8AuthTransactionPort、Prisma8SessionOperations 与 Prisma8OidcLoginOperations；共享层仅使用参数化 raw/query/execute，历史候选保持原构造签名、隔离库名、只读模式、隔离级别、专用随机测试 Issuer 及旧清理定时器门禁，独立原生实现通过 Prisma8Service.readTransaction/writeTransaction 接入新生成 Contract。原生写事务明确拒绝只读配置，在同一 ReadCommitted 事务业务执行前后复核真实业务库、角色、Schema、PG19、集群标识（配置时严格比对）、原生 marker core_hash、可写模式及非恢复状态，后置校验抛错依 SDK 事务约定回滚。保留会话十秒/OIDC 五秒事务超时、主体共享锁与独立摘要、租户主体会话精确撤销、State/浏览器绑定摘要、PKCE S256、AES-GCM、Nonce、一次性 FOR UPDATE 加条件更新和按 Issuer 的 128 条有界清理。原生身份模块仅绑定现有会话及 OIDC 服务令牌、共享授权模块与原生数据库，不挂 HTTP 路由，不导入旧数据库模块；旧正式根模块不变。只读烟测覆盖随机不存在会话、Bearer/Cookie 拒绝、会话签发撤销与 OIDC 创建消费清理的拒绝，使用内存合成 OIDC 配置和禁止网络访问的发现替身；原生模块暂不启动清理定时器，正式根模块切换后另行验收。

后续工程查询、版本、发布及历史仓储统一接管后再评审正式 HTTP 根模块切换、独立真实写入验收和移除旧依赖。当前原生身份候选仍待完整 Windows 验收，不声明正式 Provider 已切换。

### 2026-11-27 · PR #245 首轮验收阻塞及 E-158 修复

维护者 Windows 首轮 Core 构建、Prisma 7 客户端与新原生运行时契约离线生成（databaseAccessed=false）、共享配置通过；全新专项 28/28、运行时 7/7、身份与装配 58/58、HTTP E2E 63/63，合计 156/156。vp check --fix 报历史会话与 OIDC 候选 operation(tx) 两项 TS2345，原生身份测试 timeout 默认值一项 typescript(no-useless-default-assignment) 警告（451 受检文件）；格式化完成但增量退出 1。日志未提供本机 HEAD，后续独立检查、文案、文档、构建、真实烟测未运行。

根因为共享端口 Pick<Prisma8Transaction, raw/query/execute> 仍携带新原生 Contract，历史 Contract 的主键声明缺少新生成物要求的 name，raw.sql 类型不可赋值。改为仅暴露参数化文本查询与影响行数的共享端口，两套适配器分别以自身强类型事务构造和执行 SDK 计划；保留相同的八条业务 SQL（模板逐字核对）、参数、事务超时、历史隔离库/Issuer 门禁、原生前后边界及只读拒绝、业务锁和影响行数判断。不跨契约断言、不拼接 SQL、不新增连接或修改生成产物。返回列缺失或非文本时失败关闭；移除测试模拟函数冗余默认值。新增两项 Vitest 候选覆盖两代适配器参数转发及异常行、原生签发遇异常行模拟回滚。

协作容器 Node.js 22.16.0、TypeScript 5.8.3，以最小 SDK 类型模型（两代 Contract 主键 name 差异、参数化 raw/query/execute 签名）复现旧端口类型不兼容并通过新端口 strict/noUncheckedIndexedAccess/exactOptionalPropertyTypes 检查；四项独立模拟测试通过，覆盖两代适配器参数转发、影响行数及缺失/继承/非文本列拒绝。该模型不等于已安装 Prisma 8 RC 或仓库 TypeScript 6；协作容器无固定 SDK、完整依赖、pnpm/vp 或本机 PostgreSQL。Windows 完整增量质量门禁及真实只读烟测仍待复验。保持 Draft，不切换正式根模块、不启用定时清理、不执行数据库写入或迁移。

### 2026-11-27 · PR #245 合并及原生工程查询接管候选

维护者 Windows 复验全新专项 28/28、原生运行时 7/7、身份与装配 60/60（原生身份 11/11）、HTTP E2E 63/63，共 158/158；Vite+ 613 格式文件/451 受检零警告错误、中文 478、Markdown 97、NestJS 构建和 git diff --check 均通过，增量退出码 0。正常 Hook 格式化提交 da0c6a5eb348e5c4238b032bf30eed26f0ee937b 已推送，核对 13 文件差异仅排版。真实 FRESH_PROVIDER_SMOKE_READY，PostgreSQL 190000、12 表、85 字段、36 CHECK、20 非主键索引、13 外键、119 注释及存储指纹 9ab29293ba3d8ce61b05d057a1bfe85acd0b730793971d16dfaa199d4a514436 一致，databaseInitialized/providerReady/providerClosed/readOnlyBoundaryVerified/authorizationReadVerified/sessionReadVerified/identityWriteDenied/oidcDiscoverySkipped/missingProjectDenied=true，providerSwitched=false，退出 0、工作区干净。维护者明确授权 Squash 合入 feat/mvp-first-integration 的 961c4b0278d3de5fbd4fdc3515b3783fb58f43e8；E-158 类型与 Lint 复验关闭，真实身份写入、并发消费及回滚仍未验收。

将已实现的历史 Prisma 8 工程查询候选五项业务逻辑抽出 Prisma8ProjectQueryOperations，历史构造签名、隔离库名、读已提交且非只读事务门禁不变。原生 Prisma8RuntimeProjectQueryStore 和独立 Prisma8ProjectQueryModule 仅使用已验收 Prisma8Service/Prisma8DatabaseModule，不增加连接池、控制器或正式根模块。将 E-158 已验收的参数化文本适配器移至数据库公共层 Prisma8TextTransaction，分别使用历史与原生强类型 SDK 事务构造计划，增加 BigInt 参数支持并保留身份适配器原错误文案；工程端口仅暴露 queryText 与完整 ACL 投影，不暴露 executeCount。

五条业务 SQL 模板逐字比较一致，保留租户/主体/工程联合条件、工程 ID 升序及稳定游标、历史修订号 BigInt 倒序分页、最多 100 条、轻量摘要与原 SHA-256/元数据完整性、发布预检 head 一致性。详情、历史列表、指定快照及发布预检必须先取得同一工程共享锁，再查询完整权限集合并使用既有纯策略复核，拒绝未知权限；不得把前置 Guard 当成锁内授权。原生列表允许严格只读，四项锁内查询要求非只读事务配置（PostgreSQL 不允许 READ ONLY 执行 FOR SHARE），在取得事务前调用现有 assertWritable 拒绝，不通过无锁替代、自动改变连接模式或 DML 绕过；正常非只读模式仅执行 SELECT/ORM 查询，统一由 readTransaction 在同一 ReadCommitted 事务前后核验真实身份与标记，超时十秒。

协作容器 Node.js 22.16.0 使用与远端 Git Blob 18e7d905a9d1b3c70b5e0301bc728c01d43cb4a1 一致的 Prisma8TextTransaction 源码，执行 node --experimental-strip-types --test 的六项独立模拟测试，6/6 通过，覆盖两代参数化 BigInt 转发、影响行数、缺失/继承/非文本列及调用方错误消息。源码迁移的五条业务 SQL 模板已静态逐字比较一致。容器 DNS 无法访问 GitHub、未安装固定 Prisma SDK、NestJS、pnpm/vp 或维护者 PostgreSQL；新增十项仓库 Vitest、一个模块装配断言、历史/身份回归、完整 Windows 质量链与真实只读烟测均待执行，不声称真实锁并发、正向授权工程读取或写事务通过。真实烟测扩展为随机不存在主体的空工程列表与四项锁查询提前拒绝，新增 projectListReadVerified、projectLockedReadDenied；原全部字段保留，providerSwitched=false。未执行数据库写入、历史迁移、重复初始化或正式 HTTP 启动。后续工程创建/追加版本的 CAS、审计与发布初始状态事务单独迁移并验收。

### 2026-11-27 · PR #246 合并与全新原生工程版本持久化

维护者 Windows 完成 PR #246 专项与 HTTP E2E 175/175、617 格式文件/455 受检文件零警告错误、482 中文文案、97 Markdown、NestJS 构建及增量退出 0。格式提交 2a9e4c2b47611dde4764a7097a7c6af16a06a83d 推送且五文件差异为排版。真实 FRESH_PROVIDER_SMOKE_READY，projectListReadVerified、projectLockedReadDenied、missingProjectDenied=true，providerSwitched=false，存储指纹与结构数量一致，退出 0、工作区干净。按维护者授权 Squash 合入 c4ebce33dc210e5e4b38492f37f726aede28ed22。

维护者再次明确从零建设，不继续旧数据工作。本批直接新增原生工程创建及版本追加 CAS，统一工程持久化模块；不新增旧 Contract 适配、旧库对照或迁移。下一步实现原生发布/回滚及剩余正式依赖，集中切换根模块和清理废弃入口。真实写入、并发及原生正式 HTTP 运行仍待验收。

### 2026-11-27 · PR #247 原生工程写入复验

维护者 Windows 在 2cdbbd7441c7bb7bc7b74d5cfbba9b7ff3f1c781 完成全新专项 28/28、原生工程写入 11/11、查询 10/10、模块装配 9/9，共 58/58；Vite+ 619 格式文件/457 受检文件零错误但一条 vitest(require-to-throw-message) 警告，中文 484 文件、Markdown 97 份、NestJS 构建、git diff --check 及增量退出码 0。正常 Hook 格式化提交 bc8c9ecd03988c97c1349427be59f9aca7c374c4 已推送，三文件差异仅排版。真实 FRESH_PROVIDER_SMOKE_READY，PostgreSQL 190000、存储指纹 9ab29293ba3d8ce61b05d057a1bfe85acd0b730793971d16dfaa199d4a514436、12 表/85 字段/36 CHECK/20 索引/13 外键/119 注释一致，全部既有只读核验及 projectWriteDenied=true，providerSwitched=false，退出 0、工作区干净。

E-159 为测试专属消息遗漏，已最小修复；不改变生产代码。保持 Draft，零警告复验待完成。后续仅推进全新原生发布与回滚、正式应用装配及废弃入口清理，不增加旧库兼容工作。

### 2026-11-27 · PR #247 合并与全新原生发布仓储

维护者 Windows E-159 复验 HEAD 8d18844f189afb726a27e95f66b84ffeda41e7b2：原生工程写入 11/11、619 格式文件、457 受检文件零警告/Lint/类型错误、中文文案 484、Markdown 97、git diff --check 均通过，退出码 0、工作区干净。此前 58/58 增量及 PostgreSQL 19 真实 FRESH_PROVIDER_SMOKE_READY（projectWriteDenied=true、providerSwitched=false、指纹和结构数量一致）通过，修复只修改测试及文档，未改变业务或烟测代码。维护者明确授权，PR #247 已 Squash 合入 feat/mvp-first-integration 的 6ef45e964c2b2bb87b4a01eed1e66cd3321fda9d。E-159 已关闭。

新增 Prisma8RuntimeProjectReleaseStore，统一由 Prisma8ProjectPersistenceModule 与工程读写仓储共用 Prisma8Service，直接采用原生 Contract 的 readTransaction/writeTransaction；严格只读时三个需行锁入口均提前拒绝。当前发布读取不读取编辑 head；发布按现有双 CAS 与幂等契约；内部回滚独立 release:rollback ACL、正发布代次、仅限同租户工程较早 PUBLISH 事件证明的目标快照，不依赖或更改编辑 head。锁内复核会话、活动主体、完整 ACL、指针、目标摘要和安全门禁；幂等按租户/工程/主体/动作/UUID v4 作用域，复核语义摘要、目标和原代次。同一目标的新请求拒绝；原同键同语义重放复用原事件。事件及指针 CAS 使用统一原生写事务并回读一致性，固定安全门禁始终拒绝新发布/回滚且不提供可注入放行参数。 本批仅新增原生仓储与独立装配，不开放回滚 HTTP 路由，不改变正式根模块、现有发布 HTTP 契约、工程 Schema、权限授予或工业设备能力。FR-008 仍为部分实现，正式切换及真实事务验证待后续。

### 2026-11-27 · PR #248 合并与正式根模块原生装配

维护者 Windows 完成 PR #248 全新专项 28/28、原生运行时 7/7、发布/回滚 15/15、工程写入 11/11、工程查询 10/10、装配 9/9，共 80/80；Vite+ 621 文件格式正确、459 受检文件零警告/Lint/类型错误、中文 486、Markdown 97、NestJS 构建及 git diff --check 均通过，增量退出码 0。格式化提交 ef817ad58bb2eae05322d674c8b3353cc5494ad8 已推送，三文件差异为排版与尾逗号。真实 PostgreSQL 190000 FRESH_PROVIDER_SMOKE_READY，原存储指纹 9ab29293ba3d8ce61b05d057a1bfe85acd0b730793971d16dfaa199d4a514436、12 表/85 字段/36 CHECK/20 索引/13 外键/119 注释一致，releaseLockedReadDenied/releaseWriteDenied/rollbackWriteDenied 及既有只读标志均 true，providerSwitched=false，退出码 0，工作区干净。维护者明确授权，PR #248 已 Squash 合入 feat/mvp-first-integration 的 a6b388334addb25b39e3a06a9f4b2da77339b09c。

正式 OidcEnabledAppModule 仍经 ProjectApiModule 导入 ScadaIdentityModule 与 ProjectPersistenceModule，二者直接复用已验收的 Prisma8IdentityModule、Prisma8AuthorizationModule、Prisma8ProjectPersistenceModule，共用唯一 Prisma8DatabaseModule/Prisma8Service。身份模块通过重新导出原生模块提供会话、授权及可信 OIDC 配置，保留现有 Controller、Guard、CSRF、审计和授权码兑换；工程控制器既有两个类令牌暂以 useExisting 指向同一原生版本/发布仓储实例，不实例化旧 Prisma 7 仓储，不增加旧库兼容适配。默认 AppModule 仍无数据库、身份或工程 API；OIDC 启用的正式应用代码已切换，保持本机非生产连接白名单，实际新根模块验收待完成。正式可写模式恢复当前 Issuer 每 30 秒、最多 128 条过期 OIDC 登录事务清理，启动幂等、关闭清理定时器并等待正在执行的任务；严格只读模式禁用调度。发布/回滚生产安全门禁不变，回滚仍无公开 HTTP 路由，不增加工业设备操作。

新增两项原生 OIDC 清理生命周期测试及两项正式根模块 HTTP E2E，现有九项模块装配断言更新为实际原生路径；HTTP 工程 Mock 改为直接授权读取端口，不再借用旧 Prisma 7 Mock ORM。真实 Provider 烟测编译实际 OidcEnabledAppModule，覆盖两个正式 Controller、唯一原生服务、旧 DatabaseModule/PrismaService 未注册、两个工程令牌与原生实例相同及原生授权/会话绑定。烟测仅对进程模块导入临时设置同步静默日志并恢复原环境值，强制真实业务库严格只读且禁止 IdP 网络发现，不监听 HTTP 端口，不启动过期清理。成功后由探针本身返回 nativeRootAssemblyVerified、singleNativeProviderVerified、legacyProviderAbsent、providerSwitched=true；独立 runtime-review 不验证根模块，不能代替本烟测。 协作容器 Node.js 22.16.0、TypeScript 5.8.3，实际执行正式身份及工程持久化模块两个精确 Git Blob（dc6c9db63cb1b79f14a0d0ba1b475bd50410040e、d945547c8c30b3fb4f79388a26bd31b531891cd6）的 SHA-1 核对、语法解析及转译，均通过；未执行完整仓库类型检查、Vitest、NestJS 装配、真实 PostgreSQL 烟测。协作容器 GitHub Git 网络 DNS 不可达且无固定仓库依赖、pnpm/vp；本次没有真实数据库写入、重新初始化、历史库迁移/验收、正式应用监听或生产发布。 下一阶段删除旧类令牌、Prisma 7 与废弃实验入口，恢复 Docker 全新启动和真实 Keycloak、Vue/React 联调。

### 2026-11-27 · PR #250 合并与原生 Docker 七服务启动

维护者 Windows 已完成 PR #250 最终复验：中文注释 2/2、OIDC 身份 14/14、全新安装 28/28、CLI 4/4、82 个文件 966/966 单测、6 个文件 65/65 HTTP E2E；498 格式文件、339 受检零警告/Lint/类型错误，中文 365 个自有文件、文档 97 份，React/Vue/NestJS 构建通过。React 单个 chunk 591.62 kB 的构建体积警告暂保留。锁文件刷新与冻结安装已通过，移除 Prisma 7 三项直接依赖及 98 个包。真实 PostgreSQL 19 只读 FRESH_PROVIDER_SMOKE_READY，存储指纹 9ab29293ba3d8ce61b05d057a1bfe85acd0b730793971d16dfaa199d4a514436、12 表/85 字段/36 CHECK/20 索引/13 外键/119 注释一致，所有原生根模块及只读标志为 true，最终退出码 0、工作区干净。远端验收提交 dbab7c2a7ca3737e23fd451811aef92981378801，维护者明确授权，PR #250 已 Squash 合并至 feat/mvp-first-integration 的 94106b29b328833d944f35361004411b5a3ddab2。E-160 已关闭。

恢复唯一 adui-scada Compose 七服务一键启动，新增 docker:infra 保留三服务基础设施入口。docker:up 先准备本机随机凭据与证书、验证 Compose 和固定本机 Linux Docker Desktop 命名管道，等待基础设施，再执行已有 Prisma 8 --status 官方严格结构/标记及真实中文注释只读验证；只在成功后构建并启动 server、demo、web-react、web-vue，等待应用服务运行。容器内显式探针经 server 的 lab 网络访问固定 postgres:5432/adui_scada，必须严格只读且与宿主验证的 PostgreSQL 集群 systemIdentifier 一致；复用正式原生根模块全部只读核验与关闭流程。凭据从现有 Git 忽略的随机秘密文件读取，仅经 docker exec -T 标准输入传给一次性探针，不进入服务环境、命令行或报告。两端 Web 探针验证容器网络内静态入口、/api/health、/demo/project、/demo/events 的响应状态及 SSE 内容类型、受保护工程路由保持 404。宿主默认连接白名单和正式数据库生产禁令保持不变。Docker HTTP Server 仍显式关闭 OIDC，不开放身份、工程或设备写入接口；Keycloak 本轮仅验证容器启动，不验证真实登录、JWKS、HTTPS 回调、Cookie 或双端浏览器渲染。不存在数据库自动初始化、迁移、清卷、失败回退、旧库接管或自动授权。

协作环境 Node.js 22.16.0 对从当前远端原生 URL 解析函数提取的类型擦除片段及同等参数断言运行 node --test，2/2 通过（宿主两模式不变；容器允许路径及九种非法配置拒绝）。从远端启动编排和测试文件提取新增/调整的四个模拟编排用例，在 V8 隔离环境以基础等价断言执行，4/4 通过（启动顺序及秘密仅标准输入、数据库失败不启动本次应用、烟测失败不报告成功、基础设施入口独立）。这不是完整仓库 Node/Vitest 测试或真实 Docker 验收。Docker、pnpm、Vite+ 及固定依赖在协作容器不可用，Git 网络 DNS 不可达；Windows 增量测试、完整构建和实际七容器启动待验收。 下一阶段推进真正的 Docker HTTPS OIDC 网络与回调联调，不继续旧库实验。

### 2026-11-27 · PR #251 已验收与 Docker 双端 HTTPS 候选

维护者 Windows 完成 18/18 Docker、8/8 数据库配置、29/29 全新原生专项，共 55/55；499 格式文件/340 受检零警告错误、366 中文文案、97 Markdown、NestJS 构建，真实 Linux 容器隔离、PID 1 SIGTERM、七服务启动及真实 PostgreSQL 19 原生只读烟测通过，增量与真实验收退出码均 0。最终格式化提交 46de15eb15210e97f4195c80c61a211184807c08 经远端核对与维护者授权 Squash 合入 71585ee998f6f6e72bf8042e231165128d7a9a76。维护者已同步该提交，七服务仍运行，Vite+ 340 受检零警告错误，工作区干净。

下一批仅完成传输层候选：保持 HTTP 18080/18081，同时增加仅回环 HTTPS 18480/18481，复用证书而不共享秘密目录；统一启动必须通过宿主 TLS 及六路径只读探针，受保护工程和认证回调仍 404。协作环境已执行实际 Node TLS 六项、Nginx 三项及远端候选 V8 提取八项回归；Windows 22 项 Docker 专项、真实七服务 HTTPS 启动及浏览器查看待验收。未开启 OIDC 或正式业务写入，不改 Realm、数据库、依赖或旧数据迁移。后续推进容器可信 OIDC 与原生业务连接。

### 2026-11-27 · PR #252 已验收与 Docker Keycloak 可信只读候选

维护者 Windows 在候选 HEAD 3e677cd2dca74b0d621cb8bed029018f8b5e62a0 实测 Docker 22/22、环境和 LF、中文文案 367 文件、Markdown 97 份、Vite+ 500 格式/341 受检零警告错误、git diff --check、四镜像构建、七服务运行、容器原生只读、双端 HTTP 及宿主 HTTPS 探针均通过，增量与真实验收退出码均 0。正常 Hook 格式化提交 56f48c2f81e9df95f9d97253098abef300ea665d 已推送，远端三文件差异仅 Markdown 围栏及 JavaScript 排版，无业务变化；无审查阻塞或额外远端 CI 记录。经维护者明确授权 PR #252 Squash 合入 feat/mvp-first-integration 的 b1218c0fd290344cf152500b4105e24ee9b29745。E-161 已关闭。日志未包含双端真实浏览器渲染证据，不将其视为浏览器或登录验收。

下一批复用原单项目七服务、现有证书和公开 Issuer，增加独立宿主/容器 Discovery/JWKS 只读探针，严格 TLS、固定端点、RSA 签名公钥集合匹配、白名单阶段诊断。原生产及容器 OIDC 开关不变，不修改 Realm、ACL、身份映射、数据库连接或任何写入规则；不新增依赖或旧库实验。局部 Node 10 项、真实临时 TLS 七项、远端编排提取三项通过；完整 test:docker 预计 35 项，Windows 全仓质量、新镜像和真正 Keycloak 联调仍待验收。下一步在真实网络验证后设计正式 openid-client 容器传输适配及原生业务连接，不提前开放登录。

### 2026-11-27 · PR #253 已验收与正式 OIDC 容器传输候选

维护者 Windows 在候选 HEAD f75b7e6fd06f7031b475b62be7b30b0b8f0e8a05 实测 Docker 35/35（编排 25、Keycloak 探针 10），环境/LF、中文文案 370 文件、Markdown 97 份、Vite+ 503 格式/344 受检零警告错误、git diff --check、四镜像构建、七服务运行、容器原生只读、双端 HTTP/HTTPS 及真实宿主与容器 Keycloak Discovery/JWKS 一致性均通过，增量与真实验收退出码均 0。正常 Hook 格式化提交 b74a3fe6b8ac5e2d1b2d4da9dfb2524d4375799d 已核对五文件仅排版；经维护者授权 PR #253 Squash 合入 feat/mvp-first-integration 的 b5378e263962d25883894e3416038472f845f1cb。E-162 已关闭。尚无正式授权码兑换、ID Token 验签或登录会话实测证据。

正式 OidcProviderDiscoveryService 增加受信装配显式注入公开 CA 的 Docker 固定传输选择；当前环境解析器不读取该字段，Docker HTTP 进程的 OIDC 开关仍关闭。仅允许固定公开 Realm 的 Discovery/JWKS GET、Token 授权码 POST，通过 Keycloak 内部 TLS 连接并保留公开 IP 证书身份与 Host；SDK 自身负责协议和显式 JWS 签名检查。已有 docker:oidc:probe 容器侧改用实际编译后的正式 Discovery 服务及其 Fetch，宿主仍独立探测并比较签名公钥集合，报告必须有 formalClientVerified=true。容器探针只读，不读取真实客户端秘密、不兑换 Token、不连接业务数据库。局部 13/13 通过，正式 SDK 测试和真实新镜像探针待验收。下一步为正式原生业务连接及受控 OIDC 启动、双端回调联调，不开展旧库实验。

### 2026-11-27 · PR #254 已合并与常驻原生数据库连接候选

维护者 Windows 实测 PR #254：Docker 编排/只读探针/传输 41/41，Discovery 9/9（含真实 SDK 合法及错误 RSA 签名），Callback 12/12，共 62/62；Vite+ 505 格式文件/346 受检零警告错误、中文文案 372、Markdown 97、NestJS 构建及 git diff --check 通过，增量退出码 0。四镜像构建、七服务、容器原生只读、双端 HTTP/HTTPS、宿主与容器正式 OIDC Discovery/JWKS 通过，真实验收退出码 0。验收起点 d4494ef95e7b8c2aa0af799cfe0b9f68cfdbb20c，Hook 格式化提交 8f517321f2f4d2b10f85e960438f9b6db18f0821 经远端逐文件核对仅排版，无语义变更；维护者明确授权 Squash 合入 feat/mvp-first-integration 的 88024689f43419a01f9008b047643181498b853c。E-163 SDK 验签回归关闭，不代表真实 Keycloak 授权码、登录或写事务已验收。

下一批将只读验证从独立烟测推进至实际常驻 NestJS 进程。受控 docker:up 完成原严格只读数据库核验后，准备独立 Git/镜像忽略目录中的单一绑定文件，仅 server 只读挂载；若既有凭据、集群或契约不符，拒绝覆盖及本次应用启动。显式容器内部模式挂载 DockerReadOnlyDatabaseAppModule 和唯一 Prisma8Service，继续沿用 postgres:5432/adui_scada、集群/角色/标记与事务只读硬门禁。内部 GET /health/database 每次调用正式事务验证并仅返回固定状态；真实烟测同时验证常驻进程与既有独立烟测。默认无数据库根模块、OIDC 禁用、工程 API 隔离和 Nginx 公开代理边界不变。协作环境 7/7 Node 绑定专项、25/25 V8 模拟编排（另有一项未运行）通过；新镜像、完整 Windows 门禁及真实常驻连接待验收。后续受控认证业务连接及写事务另行评审。

### 2026-11-27 · PR #255 常驻原生连接实机通过，零警告门禁待复验

维护者 Windows 已验证七服务启动、常驻 NestJS 原生数据库严格只读连接、独立原生烟测、双端 HTTP/HTTPS 和正式 OIDC Discovery/JWKS，真实验收退出码 0；Docker 49/49、HTTP E2E 71/71、服务端构建与类型检查、环境/LF、中文文案 377、Markdown 97 均通过。Vite+ 510 格式文件/351 受检文件仍有 1 条 vitest(expect-expect) 警告，零错误。格式化提交 bf7b408883d6a427dac4e3e7d986edef827b6c79 已核对。E-164 候选仅补全默认根模块 404 测试的显式断言，待真实 E2E 和零警告复验；PR #255 保持 Draft，不提前合并，不改变已验收的只读部署。真实 OIDC 登录、授权码兑换及正式业务写事务仍待后续联调。

### 2026-11-27 · 常驻只读连接验收与独立原生临时事务候选

维护者 Windows 在 HEAD e7be1b522cf66e507ab7e2af5d83e61d51cb98b6 复验 HTTP E2E 7 文件/71 项、Vite+ 510 格式文件/351 受检零警告、Lint、类型错误、Markdown 97、git diff --check，退出码 0、工作区干净；前一轮 Docker 49/49 与真实七服务、常驻原生严格只读连接、双端 HTTP/HTTPS、正式 OIDC Discovery/JWKS 验收有效。维护者明确同意后 PR #255 Squash 合入 feat/mvp-first-integration 的 1870937aa0c2d77103c06a55f219491a1c87dd34，E-164 关闭。未取得额外远端 CI 运行记录。

正式身份与工程写事务已有原生实现，但尚无真实容器提交和回滚证据。本批只增加独立显式临时事务探针，沿用本机 Docker 和当前原生契约，不改变常驻只读装配、公开 API、OIDC、发布安全门禁或正式业务表。真实探针只操作本会话 pg_temp 临时表，独立单连接池、宿主严格结构/集群复核、绑定一致性、前后事务边界检查、跨事务提交回读、主动异常回滚回读与清理；只报告固定阶段和标志。真实运行须维护者单独确认，不能自动进入 ready 或 docker:up。局部 Node 8/8 及远端摘取宿主编排模拟 3/3 通过；正式 SDK、Windows 全量检查、Docker 镜像及真实临时表事务待验收。真实业务 DML、OIDC 登录、工程读写和发布权限未验收，不得将临时表通过认定为业务写入通过。

### 2026-11-27 · PR #256 首轮验收与 E-165 候选修复

维护者 Windows Core 编译、原生契约离线生成、服务端类型检查通过，Docker 59/60（临时事务 8/8），宿主编排一项 Node 原生异常正则匹配失败，增量退出 1。只修正同一测试的三个机器诊断精确异常对象断言，不变更常驻只读连接、生产源码及安全门禁。真实 Node.js 22.16.0 局部复现旧版失败、修复后两项测试通过；完整 Windows 增量、Docker 新镜像和真实临时表事务仍待验收。保持 PR #256 Draft。

### 2026-11-27 · PR #256 增量与常驻只读回归通过

维护者 Windows 于 2026-11-27 在 HEAD 47b84f8e2ece8cffebe931013b1cca865dc3cc41 完成两轮增量验收，均退出 0；Core 编译、Prisma 8 原生契约离线生成（databaseAccessed=false）、NestJS 类型检查、Docker 五套件 60/60（独立临时事务模拟 8/8）、HTTP E2E 七文件 71/71、环境及 LF、中文文案 380 文件、Markdown 97 份、Vite+ 513 格式文件/354 受检文件零警告、Lint、类型错误及 git diff --check 均通过。首次增量后工作区干净。存储指纹 9ab29293ba3d8ce61b05d057a1bfe85acd0b730793971d16dfaa199d4a514436，12 表、85 字段、36 CHECK、20 索引、13 外键、119 注释保持一致。

同一候选的四个 Docker 应用镜像构建、七服务启动、容器独立原生只读及常驻连接、React/Vue HTTP 和宿主 HTTPS、宿主与容器正式 OIDC Discovery/JWKS 严格只读验证均通过，常驻只读回归退出 0。OIDC 登录尚未启用。没有真实临时表 DDL/DML、SDK 实际提交/回滚/清理、正式业务写入或浏览器登录证据。 E-165 已关闭；PR #256 保持 Draft。本轮不改生产代码、依赖、Compose、数据库配置或权限，仅同步实测记录。下一步为已有独立显式临时事务探针，实机验证同一会话的提交、主动回滚及清理；常驻服务继续严格只读，不开放正式身份、工程、发布或设备写入。不提前开始下一批或合并。

### 2026-11-28 · PR #256 真实临时事务验收完成

维护者于 2026-11-28 提供 Windows 本机真实执行记录：`pnpm run docker:db:transaction:probe --confirm-temp-transaction-probe` 成功，宿主按现有七字段严格机器报告核验实际提交、跨事务回读、主动回滚恢复原值、同一 PostgreSQL 后端会话、临时表移除和 Provider 关闭，且 businessDataWritten=false。随后 `docker:oidc:probe`、`docker:ps` 与 `git diff --check` 全部成功，七服务均运行，OIDC 登录尚未启用，最终退出码 0，`git status --short` 无输出。日志未独立打印本次 HEAD；上轮已验收生产源码 HEAD 为 47b84f8e2ece8cffebe931013b1cca865dc3cc41，当前远端 02f3e2c438a0de1cdda17da33fd0778f817cf34b 相对此仅三份验收文档追加，无生产代码或配置变更。此次真实事务仅涉及会话临时表，不证明正式业务表写入、角色最小权限、正式 OIDC 登录或发布安全门禁已验收。

独立临时事务阶段结案条件满足，维护者同意合并至 feat/mvp-first-integration。下一阶段先评审受控本机 Docker 正式业务连接和认证启用边界，明确数据库身份与权限、默认关闭、网络和会话隔离及失败关闭策略；不得将临时表成功扩大为业务 DML 授权，不自动修改角色、清库、初始化、迁移、开放工程发布或工业设备写入。

### 2026-11-28 · PR #256 合并与原生业务连接安全评审

维护者同意合并后，PR #256 已 Squash 合入 feat/mvp-first-integration 的 2783cbc5d2376d1269387a8daa5d9fd20fdd8af3；真实原生临时事务及常驻只读回归通过。当前 Compose 业务库及 Keycloak 使用同一登录身份和数据库密码，实际角色属性、数据库所有权、有效权限及 PUBLIC 权限仍需只读目录核验。新增 [Docker 原生业务连接安全评审](plans/docker-native-business-connection-review.md)，提出管理、SCADA 与 Keycloak 独立身份，保持一个 PostgreSQL 实例及现有七服务。当前只提交评审文档，未实施角色分离、权限变更、正式连接或 OIDC 启用；先评审并实现只读角色预检，再根据真实目录结果单独授权角色配置与业务模式。禁止使用临时事务探针放行常驻业务连接或提前打开工程/发布/设备写入。

### 2026-11-28 · PR #257 A 阶段只读角色核查候选

维护者已同意继续实施 A 阶段。新增 `docker:db:role:review`，复用当前 Prisma 8 严格契约和 Windows 本机 Docker 固定集群边界，分别建立业务库及 Keycloak 库只读事务，报告共享角色属性、直接与递归成员能力、两库有效权限及 PUBLIC CONNECT、Schema、12 个业务表及序列权限。其他 Schema 仅计数；Keycloak 表与序列不回显对象名。目录核查完成不代表最小权限，正式准入固定 false。未修改数据库、角色、凭据、Compose、OIDC、生产根模块或业务接口。协作环境 Node.js 22.16.0 实际执行新增角色核查核心及测试的 node --check 和 node --test，8/8 通过。远端 Git Blob 分别为 ef9dc9d5810457d0d9e745fdf8ca5872bee34ffb、7115a369da54aacf7bb3324badc25c0d0a9215f5，与本地实际执行文件一致。已逐项核对入口、参数白名单、严格契约验证分支及 package.json 质量链；未运行完整 Docker 68 项、Prisma 8 全新专项、全仓 Vite+、env/messages/docs 或真实 PostgreSQL 19 目录查询。 待维护者真实执行只读核查，获得报告后再评审 B 阶段，保持 Draft。

### 2026-11-28 · PR #257 增量质量门禁通过

维护者 Windows 实测 Docker 六套件 68/68（新增角色核查 8/8）、Prisma 8 全新专项 29/29，合计 97/97；环境及 LF、中文文案 382 文件、Markdown 98 份、Vite+ 516 格式文件与 356 受检文件零警告、Lint 错误及类型错误、git diff --check 均通过，增量验收退出码 0。格式化提交 8777837592c5bc0e81dae102608616f8d9922e17 已推送；相较候选 e821d861754106c378b000e4715a3d761762ea7c 的四文件差异已逐项核对，只有排版及测试对象展开中等价的冗余空对象回退清理，不改变数据库核查语义。

真实双库角色权限目录报告尚未提供，A 阶段仅完成自动化质量验收。待维护者执行 `docker:db:role:review`，核实 DOCKER_DB_ROLE_REVIEW_READY、directoryReviewPassed=true、admissionPassed=false、databaseWritten=false 及退出码 0，再根据实际权限报告评审 B 阶段。保持 Draft，不提前合并或修改角色、授权、凭据、数据库、Compose、OIDC 或业务接口。

### 2026-11-28 · PR #257 真实角色核查结案

维护者 2026-11-28 Windows 日志显示从 8777837592c5bc0e81dae102608616f8d9922e17 快进至 21f574036cf02178ae48d3e6664ad983b0b32b6b；docs:check 98 份 Markdown 通过；docker:db:role:review 返回 DOCKER_DB_ROLE_REVIEW_READY、directoryReviewPassed=true、admissionPassed=false、databaseWritten=false，退出码 0，git status --short 无输出。真实 PostgreSQL 19.0（190000），存储指纹 9ab29293ba3d8ce61b05d057a1bfe85acd0b730793971d16dfaa199d4a514436，12 表、85 字段、36 CHECK、20 索引、13 外键、119 注释均一致。共享 adui_scada 角色为登录超级用户，CREATEDB、CREATEROLE、REPLICATION、BYPASSRLS、INHERIT 均 true，四类成员计数均 0，两个拟议独立运行角色不存在。两库当前角色直接拥有数据库且 CONNECT/CREATE/TEMP、PUBLIC CONNECT 均 true。两库 public Schema 的 owner=false、ownerPrivileges/USAGE/CREATE=true、PUBLIC CREATE=false；业务库 prisma_contract 直接拥有且可 USAGE/CREATE。两库额外非系统 Schema 均为 0、public 序列均为 0；SCADA 12/12、Keycloak 101/101 public 表均直接拥有且报告所列有效表与列权限全部存在；业务 marker SELECT 与 pg_control_system EXECUTE 均 true。

共享超级用户风险已获得真实目录证据，A 阶段完成，维护者同意合并。下一阶段依据当前原生仓储、固定标记/集群核验及 Keycloak 对象管理需求建立最小权限矩阵和可审查变更方案，先提交候选，不在现有库自动执行角色变更、业务 DML、DDL、权限回收、服务切换、OIDC 启用或数据卷操作。

### 2026-11-28 · PR #257 合并与 B1 角色准备预览候选

维护者已在 Windows 完成 PR #257 真实双库角色目录核查，退出 0，PR #257 已合并至 8d94a418021376d6803b16bb793eefcf4a79b280。B1 新增独立 docker:db:role:plan，复用真实双库只读核查与固定原生契约、集群和当前权限基线，仅生成两条 NOLOGIN 角色创建和六条精确授权 SQL 文本，不执行 SQL，不改实际角色、ACL、所有权、数据库、容器或 OIDC。当前方案仅准备 SCADA Provider 启动查询所需列、Schema 与集群函数权限及两库显式 CONNECT；PUBLIC 权限、行锁、正式业务 ACL、Keycloak 对象所有权及实际 LOGIN 均尚待单独评审。 参见 [角色准备预览](plans/docker-native-role-bootstrap-plan.md)。新增 Node 实测 5/5 通过，维护者真实报告离线复现预览成功；全仓及实际只读命令待 Windows 复验。新 PR 保持 Draft，禁止提前执行预览 SQL。

### 2026-11-28 · PR #258 B1 真实角色准备预览结案

维护者 2026-11-28 Windows 增量：Docker 七套件 73/73、Prisma 8 全新专项 29/29，合计 102/102；环境及 LF、中文文案 384 文件、Markdown 99 份、Vite+ 519 格式文件/358 受检文件零警告、Lint/类型错误、git diff --check 全部通过，退出码 0。维护者格式化提交 76bfcb156d82d151ab56e667dbd9f13628c753ba 已推送；相较 b15e400d68d4a9428f2a1fc12f512f42b41cd856 的两文件差异已核对仅为排版。随后实际 docker:db:role:plan 返回 DOCKER_DB_ROLE_BOOTSTRAP_PLAN_READY、directoryReviewPassed=true、planOnly=true、admissionPassed=false、databaseWritten=false、serviceSwitched=false，PG19.0、目标 adui_scada、固定指纹 9ab29293ba3d8ce61b05d057a1bfe85acd0b730793971d16dfaa199d4a514436、八条 SQL 及五个待审批门禁完全符合预期，退出 0。未执行 SQL 预览；真实预览日志未再次打印 HEAD 或工作区状态。

B1 完成，维护者同意继续。B2 开发独立确认的受控事务执行器，不能把预览文本当作任意 SQL 执行入口；实际角色变更另行授权。继续保留共享管理身份、现有服务绑定、只读常驻服务、原生结构及 OIDC/发布安全门禁，不提前启用独立 LOGIN 或回收 PUBLIC 权限。

### 2026-11-28 · PR #258 合并与 B2 角色事务候选

PR #258 已 Squash 合入 `feat/mvp-first-integration` 的 `569bc45c2162eda28d8161011455d5810e6804fc`。B2 候选实现复用 B1 八条固定 SQL，在独立 SERIALIZABLE READ WRITE 事务中获取固定事务级 advisory lock，前后重验同一业务库目录、集群、会话身份及读写模式。仅允许两个既定 NOLOGIN/NOSUPERUSER/无密码角色及原预览启动读权；验证角色属性、成员和配置不存在、无非预期所有权/跨库依赖、十项直接 ACL（包含五个列权限）、有效表/列/序列/Schema/数据库 CREATE 边界，并以 SET LOCAL ROLE 执行固定启动读取探针，再恢复管理身份。明确保留 PUBLIC CONNECT，两个候选角色仍可获得跨库有效 CONNECT，尚未完成隔离或正式 LOGIN 准入；Keycloak 对象所有权、完整权限及业务写入授权仍待专项。事务演练执行真实目录 DDL 和 GRANT 但 ROLLBACK，随后重新严格结构、注释与双库只读核查确认两角色不存在；独立创建模式只有精确确认参数才可 COMMIT，提交后重验相同基线和实际角色属性/ACL。提交结果未知、关闭失败、后置失败均拒绝成功，不自动重试、删除角色、清理容器或卷。没有业务 DML、现有角色密码或服务绑定修改；不启用 OIDC、发布或正式运行身份。事务级锁仅协调同一执行器，不替代对外部并发管理员变更的控制；实际操作前禁止并发权限维护。

本次协作环境 Node.js 22.16.0 对新增执行核心及测试文件执行 node --check 和 node --test，8/8 通过；实际执行文件 Git Blob 核心 6435e52a8a998070921ca3ce16f8f35eee45276e、测试 b91cf3685dd6085e469b3f96e49b24a9a9520aad 与远端回读一致。新增两项事务内目录核查测试及扩展 CLI 参数断言、完整 Docker 专项预计 83 项、Prisma 8 全新专项预计 29 项、env/messages/docs、Vite+、真实 PG19 SQL 与演练均待维护者 Windows 复验；未连接数据库或执行 SQL。

本轮不执行实际目录事务；下一步 Windows 增量验收与独立回滚演练，正式角色创建单独审批。[角色事务门禁](plans/docker-native-role-bootstrap-plan.md)。

### 2026-11-28 · PR #259 B2 真实演练阻塞（E-166）

维护者 Windows 实测 PR #259：Docker 83/83（角色事务 8/8、事务内目录 2/2），Prisma 8 全新专项 29/29，共 112/112；环境/LF、中文 386 文件、Markdown 99 份、Vite+ 521 格式文件及 360 受检文件零警告/Lint/类型错误、git diff --check 均通过，增量退出码 0。维护者已推送格式化提交 6426a35570f6fd71d5b3baedc5eef44004da2b67，相较 1f009bd683dc28263a6501837e9a02b1e2a5d4f3 的四文件差异已核对为排版。真实 `docker:db:role:bootstrap --confirm-rehearse-docker-roles` 进入角色属性、精确授权及有效权限核验阶段后失败，退出码 1；&& 短路导致独立状态核查未执行。未获得具体 SQLSTATE、断言差异及独立角色状态；不据此宣称数据库层根因已定位或真实演练通过。

最小诊断修复：仅修改 `scripts/docker-db-role-bootstrap.mjs` 及对应 Node 测试。对角色属性、直接 ACL、有效对象权限、有效列权限、切换运行角色、运行角色身份及标记、启动工程读取、恢复管理身份八个固定步骤分别脱敏；仅允许 PostgreSQL 官方白名单 SQLSTATE（未知为 UNKNOWN），精确匹配失败仅报告预期/实际行数、未匹配的固定预期项序号和预期字段名，不回显实际目录名、值、连接串、凭据、SQL 原文或第三方错误正文。失败路径只有收到 ROLLBACK 命令标签才补充回滚确认，回滚未知及提交未知仍拒绝成功、禁止自动重试。原八条 SQL、所有权限白名单、精确匹配条件、确认参数、Compose、业务数据和正式准入均不变；真实根因尚待新诊断证据。

先单独执行 `pnpm run docker:db:role:bootstrap:status` 并检查退出码 0、`rolesPrepared=false`；若已存在角色、状态不一致或失败，停止并保留现场，不删除、不回收权限、不执行创建。再完成定向测试与全仓增量质量复验，只有只读状态明确确认两个角色不存在且质量门禁通过后，才单独重新执行已明确确认的回滚演练；如仍失败，只提供新脱敏诊断，不执行正式创建或反复重试。PR #259 保持 Draft。

### 2026-11-28 · PR #259 B2 真实演练定位 SQLSTATE 42809

维护者 2026-11-28 Windows 于 096f5962c8126646773062ad8f0faf33c746bf7e 实测：演练前角色只读状态退出 0、rolesPrepared=false；Docker 85/85（角色事务 10/10）、Prisma 8 全新专项 29/29，合计 114/114；环境及 LF、中文 386 文件、Markdown 99 份、Vite+ 521 格式文件/360 受检文件零警告、Lint/类型错误及 git diff --check 全通过，增量退出 0。真实演练进入有效对象权限查询后返回 SQLSTATE=42809，并明确报告事务已确认回滚，退出 1；演练后独立只读状态退出 0，rolesPrepared=false、admissionPassed=false、databaseWritten=false、publicConnectRetained=true，存储指纹 9ab29293ba3d8ce61b05d057a1bfe85acd0b730793971d16dfaa199d4a514436 不变。维护者随后推送 195194ec103c846b995f3e0a1e8692ec31b3d870，两文件差异核对仅为格式化。E-166 的脱敏分阶段诊断及失败回滚确认已获真实证据，诊断缺陷关闭，但 B2 演练仍未通过。

SQLSTATE 42809 是 wrong_object_type。当前有效对象权限 SQL 从含表、索引等多种 relkind 的 pg_class 查询混合关系目录，却依赖 AND/OR 中 relkind 过滤保护类型专用权限函数。依据 PostgreSQL 19 [表达式求值规则](https://www.postgresql.org/docs/19/sql-expressions.html) 与 [访问权限查询函数](https://www.postgresql.org/docs/19/functions-info.html)，优化器可调整布尔表达式求值顺序；官方源码 acl.c 的 has_sequence_privilege_id_id 对非序列 OID 抛出 ERRCODE_WRONG_OBJECT_TYPE。已确认存在该查询缺陷，与实测阶段及错误码一致，但尚无数据库原始错误正文或执行计划来确认具体先执行了哪个函数。最小修复在 effectiveSql 与 effectiveColumnsSql 的表/列、序列及列 SELECT 三处使用 CASE WHEN relkind ... THEN 对应权限函数 ELSE false END，确保仅对适用对象调用函数。保持原关系类型、Schema、权限集合、八条角色准备 SQL、十项直接 ACL、五项列权限及所有精确证据断言不变；不吞掉 42809，不增加授权，不改角色属性、业务数据、Compose、PUBLIC 或服务绑定。

先同步代码并单独运行 docker:db:role:bootstrap:status，确认退出 0、rolesPrepared=false；再运行 test:docker（预计 86 项）、test:prisma8:fresh（29 项）、env/messages/docs、Vite+ 零警告、git diff --check。仅在质量检查及只读状态通过后，独立执行 docker:db:role:bootstrap --confirm-rehearse-docker-roles，确认真实混合目录查询和完整角色演练通过；无论结果如何，再独立运行 docker:db:role:bootstrap:status，确认角色仍不存在。失败保留现场，提供固定脱敏诊断；不执行正式创建，不自动重试、清理或调整权限。PR #259 保持 Draft。

### 2026-11-28 · PR #259 B2 回滚演练完成，待正式持久化验收

维护者 2026-11-28 Windows 于 HEAD b67c230a140d79664620962805fecffd2e18c1be 实测：演练前独立角色状态核查退出 0、rolesPrepared=false；Docker 九套件 86/86（角色事务 11/11）、Prisma 8 全新专项 29/29，合计 115/115；环境及 LF、中文文案 386 文件、Markdown 99 份、Vite+ 521 格式文件及 360 受检文件零警告、Lint 和类型错误、git diff --check 均通过，退出 0，工作区干净。随后真实 PostgreSQL 19.0 回滚演练返回 DOCKER_DB_ROLE_BOOTSTRAP_REHEARSED、catalogStatementsExecuted=true、rolledBack=true、committed=false、rolesPrepared=false、directoryReviewPassed=true、postVerificationPassed=true、admissionPassed=false、databaseWritten=false、businessDataWritten=false、serviceSwitched=false、publicConnectRetained=true，退出 0；演练后独立状态核查返回 DOCKER_DB_ROLE_BOOTSTRAP_STATUS_READY、rolesPrepared=false，退出 0。存储指纹始终为 9ab29293ba3d8ce61b05d057a1bfe85acd0b730793971d16dfaa199d4a514436。E-167 对象类型保护修复通过真实完整演练，关闭；无需再次改动已验收 SQL。

下一步为维护者独立执行正式创建验收，先同步仅追加文档的候选、检查工作区干净、文档检查及只读状态，确认 rolesPrepared=false、退出 0；确认本机固定 Docker 集群及无并发数据库权限维护后，使用已存在的精确确认命令 `pnpm run docker:db:role:bootstrap --confirm-create-docker-roles`。该命令会持久化两个 NOLOGIN、无密码、无管理权限角色及原八条固定语句对应的十项直接 ACL，不修改现有角色、业务行、PUBLIC CONNECT、Compose、服务凭据、OIDC 或发布门禁。只有返回 DOCKER_DB_ROLE_BOOTSTRAP_CREATED、rolesPrepared=true、committed=true、rolledBack=false、catalogStatementsExecuted=true、directoryReviewPassed=true、postVerificationPassed=true、databaseWritten=true、businessDataWritten=false、admissionPassed=false、serviceSwitched=false、publicConnectRetained=true、退出 0，并独立状态核查 rolesPrepared=true、原生指纹不变及既有 OIDC 只读和七服务状态回归通过，才完成 B2 持久化验收。无论创建结果如何都独立核查状态；失败或提交结果未知时禁止重试、手动删除或调整授权，保留现场。当前协作环境仅同步文档，不操作维护者数据库；未重新执行新增文档后的全仓检查。PR #259 保持 Draft 至真实持久化验收及维护者明确合并授权。B3 全集群 PUBLIC/跨库隔离及 B4 正式业务 ACL、Keycloak 所有权均不提前实施。

### 2026-11-28 · B2 正式角色持久化验收完成

维护者 Windows 于 `cb45fdaede179f82ec4c7f93e67f0ae9295abc87` 实测：99 份 Markdown 通过；前置状态 rolesPrepared=false，正式创建 committed=true、rolesPrepared=true、postVerificationPassed=true、databaseWritten=true、businessDataWritten=false，退出 0；独立状态 rolesPrepared=true、退出 0；存储指纹保持一致，OIDC Discovery/JWKS 只读探针、七容器状态及 git diff --check 通过，工作区干净。PR #259 经维护者授权 Squash 合入集成分支 `2278e69b6cce9b163d3d9f0046e1de41bb5a77b8`。PUBLIC CONNECT 保留，正式准入、登录及服务切换未启用。

B3 当前仅进入只读核查与预览设计，实际查询、测试和权限变更尚未实施；见角色准备设计文档。

### 2026-11-28 · PR #260 B3.1 全集群权限只读核查候选

B2 已真实持久化验收并合入 MVP 集成分支。PR #260 新增 `docker:db:role:isolation:inspect`，仅在 B2 严格已准备角色状态下使用既有固定只读事务采集全库、角色、ACL 来源/行数、有效权限、显式成员关系、当前客户端连接聚合；未知名称脱敏，消费者仍需独立确认。模块与独立测试 Node.js 22.16.0 实测 4/4；三项新增事务集成回归、全仓质量检查和真实 PostgreSQL 19 核查待 Windows 验收。未执行数据库授权、写入、登录、服务切换或跨库隔离，B3.2/B3.3 尚未实施。详见 [独立运行角色准备计划](plans/docker-native-role-bootstrap-plan.md)。

### 2026-11-28 · B3.1 真实验收完成

维护者 Windows 在 `4ba641356db84b4286fa58350efd98138b88af66` 实测 Docker 93/93、Prisma 8 全新专项 29/29、Vite+ 523 个格式文件/362 个受检文件零警告错误、中文 388、Markdown 99、环境及 LF 和 git diff --check，增量退出 0。正常 Hook 格式化提交 `b3c6e5c433d63025456765aa0c310796cd604f09` 已推送，五文件仅排版。真实 B2 状态及 B3.1 目录核查均退出 0，5 库、19 角色、25 ACL、95 有效权限、3 显式成员关系、两组共享管理身份连接各 2，未知数据库/登录角色/未解析会话均 0；确认回滚、存储指纹不变、七服务及 OIDC Discovery/JWKS 只读回归退出 0。PR #260 经明确授权 Squash 合入 `0c25d7477693e15abeea6bb094b880c3f0943ec6`；无额外远端 CI 状态记录。未执行 PUBLIC 权限回收或登录切换。

### B3.2 只读隔离变更预览候选

固定真实 B3.1 目录基线，新增 `docker:db:role:isolation:plan`，仅在严格只读事务成功、确认回滚和集群复核后生成分组权限预测。建议完整候选 5 条 SQL 文本、8 条 PUBLIC 授权移除及 17 条直接 ACL 保留，消费者、维护库和模板库各自评审，所有变更许可仍为 false。协作环境 Node.js 22.16.0 新增专项 5/5，实际日志离线复验成功；Windows 127 项增量及真实预览待执行。详见 [角色准备与跨库隔离计划](plans/docker-native-role-bootstrap-plan.md)。

### 2026-11-28 · B3.2 实机验收及剩余 MVP 累计开发

维护者于 d3a7429779c5735e64c645e764017ffa7fc047b2 验收：Docker 98/98、Prisma 8 全新专项 29/29（合计 127/127），Vite+ 525 格式/364 受检零警告错误，中文 390、Markdown 99、环境及 LF 和 git diff --check 通过；格式化提交 e04775bcfa559b7d51001c9bb19c6ce319aa4690 已推送。真实 PG19.0 隔离预览 5 库/19 角色/25 ACL/95 有效权限，拟移除 8 项 PUBLIC ACL 并保留 17 项直接 ACL，指纹 0d0ead9db7e280d0d6e66464f36d392212206d71f3bdf5f57f05dbea55b45e37，rolesPrepared=true、rolledBack=true、databaseWritten=false、changeAllowed=false、isolationPassed=false；OIDC 只读和七服务回归退出 0。PR #261 经明确授权 Squash 合入 d8363fb476ee08521e1c9fb107ecd1088914ae2b。

维护者要求剩余 B3.3/B4/C/D/E/F 在累计分支开发并集中验收，不取消真实目录、授权、登录及服务切换的独立安全门禁。当前累计分支先实现 B3.3 候选：复用同一固定事务锁与原计划指纹，完整前后状态分别严格验证，五条固定 REVOKE，回滚演练及独立提交参数，提交后官方严格结构、注释、双库目录与独立只读状态复核。不改变角色 LOGIN、业务行、服务身份或发布门禁；未连接数据库，未实测 Windows 全链。B4 正式业务最小权限/行锁及 Keycloak 全对象所有权、C 正式运行连接、D 真登录、E 双端业务互通、F 完整验收仍待实现或实际验证。新增 mvp:verify:baseline 仅集中既有质量链与真实只读基线，不得作为 MVP 完成证据。

### B4 双库对象清单只读候选

新增 `pnpm run docker:db:role:object-review`。首先通过原生严格契约、注释、双库与 B3 完整状态核查，再分别以固定管理角色及 REPEATABLE READ READ ONLY 事务读取两库对象目录。核对 Schema、关系、显式列 ACL、例程、类型、默认 ACL、扩展、策略、事件触发器、外部服务/包装器、发布定义以及当前数据库共享角色依赖。对象名称与 ACL 仅在本地用于稳定 SHA-256 证据；报告输出分类数量、所有者类别、未知所有者及角色依赖数量，不返回原始对象名、函数正文、订阅连接信息、外部服务选项、业务行或凭据。该目录不等于所有可执行权限、完整所有权转移方案或行锁最小权限评审；仍需要核对实际 Keycloak 版本全部对象类型及 Schema 管理需求。缺失、重复或未知目录形状失败，角色或集群漂移拒绝结果。前后 B3 计划指纹和隔离状态必须一致。B4 正式授权、所有权转移、C 正式模式和 D/E 真联调仍未实现，不自动授予 UPDATE、GRANT ALL 或切换服务。

集中基线命令 `pnpm run mvp:verify:baseline` 串联现有完整 ready、严格数据库状态、上述双库对象评审、现有 OIDC 只读探针及七服务状态；只用于集中质量链和真实只读基线，不执行隔离、所有权变更、LOGIN 或业务写入。新增隔离前后投影/事务/故障测试、参数确认测试及对象目录离线回归尚未运行完整项目工具链；不登记为通过。

累计开发 PR #262 保持 Draft，已指派 adui-dev。协作环境仅对隔离事务模块执行了独立模拟编排回归 12/12；未连接维护者数据库。对象评审兼容零条共享依赖记录，不能视为正式业务 ACL 或所有权转移许可。B4 正式授权、C/D/E/F 尚未完成，不进行逐批实机验收或宣布 MVP 交付。

### B4 共享依赖范围修正

依据 PostgreSQL 19 官方 `pg_shdepend` 定义，该目录是全集群共享目录，`dbid=0` 表示共享对象，非零 `dbid` 指向对象所属数据库；依赖类型至少区分 OWNER、ACL、INITACL 和 POLICY。此前候选只筛选当前数据库 `dbid`，会漏掉同一集群其他数据库及共享对象的依赖。现改为按固定四个角色 OID 汇总全集群所有依赖，记录数据库范围分类、对象目录 OID、子对象号和依赖类型，原始 OID 仅用于指纹，不回显。新增当前库、其他库、集群共享及 INITACL 回归，并拒绝数据库 OID 与范围标签矛盾。该修正仍是只读审计，不执行任何角色变更或 ACL 授权。

### B4 全集群共享依赖复核补充

已将 `pg_shdepend` 读取从当前数据库改为全集群共享目录：按固定四个角色过滤，包含 `dbid=0` 的共享对象及其他数据库中的依赖，并按 OWNER、ACL、INITACL、POLICY 等依赖类别与共享/当前库/其他库范围汇总。原始对象 OID 仅进入指纹，不在报告中输出。该目录在 PostgreSQL 19 官方文档中明确为全集群共享目录，且 `dbid` 为零表示共享对象；依赖类型区分所有权、ACL、初始 ACL 和策略引用。参考：[PostgreSQL 19 pg_shdepend](https://www.postgresql.org/docs/19/catalog-pg-shdepend.html)。

### B4 业务列权限只读候选（PR #262）

在累计分支增加原生 12 表/85 列、两个运行角色 170 组合的有效列权限固定基线及待评审列级授权文本。仅允许既有 B2 三个启动读权；五项保护表行锁和三项受限写操作明确阻塞。修正例程 proconfig 文本数组及角色属性报告，配置匹配不代表 SECURITY DEFINER 安全。无数据库写入、登录或服务切换；B4/C/D/E/F 未完成，保持 Draft。

B4 新增 22 条固定列级授权候选与八项待解决专用操作；Node 独立回归 12/12（真实原生契约对照 5/5、模拟对象目录 7/7），记录 E-168，未验收真实 SQL 或执行写入。

### 2026-11-28 · B4 固定行锁候选接入累计 Draft

PR #262 新增九条固定行锁例程预览并接入 SCADA 业务 ACL 只读评审；独立锁所有者、六表最小候选列授权及例程 EXECUTE，仍保留全部八项原有阻塞、B3.3 隔离候选及正式发布安全门禁。Node.js 22.16.0 独立锁候选测试 5/5，非真实数据库验证；集成测试、受限写操作、Keycloak 所有权及 C/D/E/F 待后续累计开发验收，不安排维护者中途运行。详见 [角色准备计划](plans/docker-native-role-bootstrap-plan.md)。

### 2026-11-28 · B4 受限写入候选与局部复验

PR #262 进一步增加原子首版工程初始化、固定初始 ACL/发布状态及零参数有界 OIDC 清理候选。原业务直接候选由 22 条收敛至 21 条，INSERT 47 降至 42，SELECT 72 / UPDATE 4 不变，仍不开放运行角色 DELETE 或保护表 UPDATE。原生契约与 B3.3 不变，真实角色及例程未创建。协作 Node 22.16.0 锁例程/业务 ACL/受限写入三套件 15/15，含实际原生 PSL 精确对照；完整 ready、真实 PostgreSQL、Docker、角色后置核验、原生仓储切换及 Keycloak 对象所有权均待累计验收，不安排中途验收。

### 2026-11-28 · B4 安装前置与新角色无权核查

PR #262 接入 SCADA 只读安装前置 16 项证据门禁，固定三个专用 NOLOGIN 所有者候选、11 个例程名及先前置后列权限调用顺序。新增未来安装事务的授权前 3 角色×9 布尔证据核验；实际角色、例程、ACL、业务数据与服务身份均未改变。Node.js 22.16.0 四组局部回归 23/23（新增 8、原业务列/锁/受限写入各 5），包含真实原生 PSL 文件对照及真实候选名称一致性。B3.3 和发布安全门禁不变；完整 `ready`、PostgreSQL 19 目录实测、后置 ACL/例程证明、受控安装事务、Keycloak 所有权及 C/D/E/F 待累计开发验收，不安排维护者中间验收。

### 2026-11-28 · B4 安装后例程目录核验

PR #262 新增 `verifyScadaB4InstalledRoutines`，从固定候选精确核对 11 例程签名、原始函数正文、安全属性及 23 项直接执行 ACL，并扫描全部非超级用户的有效 EXECUTE。Node 22.16.0 新专项 7/7；未安装例程、未连接真实 PostgreSQL，尚须专用所有者精确表列权限与成员路径、B4 受控事务、Keycloak 所有权、真实锁和业务回归。原 B3.3 与发布门禁不变，累计 Draft 不安排中间验收。

### 2026-11-28 · B4 安装后角色权限及组合目录门禁

PR #262 新增五角色强化属性、成员/共享依赖与 Schema 信任核查，25 项数据库、205 项直接 ACL、60 项业务表和 427 项有效列权限精确比较；联合已有 11 条例程及 23 个执行 ACL，组合后置目录核验六条 SELECT。21 条业务授权候选与原指纹不变。Node 22.16.0 六套 B4 专项 39/39（新增九项），未执行真实 PostgreSQL、完整 test:docker 或 Vite+，未安装角色/例程或授权。当前核验仅适用 SCADA 安装后、Keycloak 所有权转移前；待受控安装/回滚事务、Keycloak 专项、真实业务及 C/D/E/F。保持同一累计 Draft，不要求中间验收。

### 2026-11-28 · B4 回滚演练编排核心

PR #262 新增只回滚的固定安装演练核心：计划指纹、独立确认、宿主/B3.3 双边证据、同事务前置检查、三个专用角色及 92 条固定目录语句、组合后置检查、强制回滚和独立基线复核；没有 COMMIT 路径。七组 B4 Node 22.16.0 专项 48/48（新增九项），仅模拟驱动与静态契约测试。真实宿主适配、CLI、数据库执行、Keycloak 对象所有权与 C/D/E/F 待开发；不安排中间验收。

### 2026-11-28 · B4 宿主适配与回滚演练入口

PR #262 新增实际宿主核验与同事务 B2/B3.3 隔离适配、独立只读计划及确认指纹的回滚演练 CLI，复用既有严格原生契约、中文注释和正式 Docker OIDC 探针；没有 B4 正式安装或 COMMIT 路径。八组 Node 局部 B4 专项 55/55（新增七项），另实际执行新增 CLI 白名单提取用例 1/1。真实 Windows CLI、PostgreSQL、Docker 和全仓质量链尚未执行，未创建角色/安装例程或授权。后续仍须 Keycloak 对象所有权、原生仓储接入及真实正反向权限和业务测试，不安排中间验收。

### 2026-11-28 · B4 Keycloak 所有权只读计划

PR #262 新增 Keycloak 逐对象所有权图核验、七项前置证据、六类目录对象投影及独立只读 `docker:db:role:keycloak:plan`，在实际隔离后才运行候选核查；基于历史 101 表/零序列计数，不假定真实名称清单已审核。运行角色保持 NOLOGIN，数据库和 Schema 所有者保持不变，不授予 Schema CREATE。新增 Node 22.16.0 专项 7/7、CLI 参数提取回归 1/1；此前 B4 八组 55/55 是历史局部记录，本轮未重新执行。真实 PostgreSQL/Keycloak、Schema 演进方案、对象身份审批、所有权回滚事务、原生仓储与 C/D/E/F 待完成；不安排中间验收。

### 2026-11-28 · B4 Keycloak 所有权前后目录核验

PR #262 增加同事务原始/所有权投影目录核验，固定 101 表、投影 102 共享依赖及 202 项角色表权限组合，原始状态仅保留 1 个 CONNECT 依赖；原始指纹用于演练前后独立复核，原只读计划与 101 条候选保持不变。实际 Node 22.16.0 Keycloak 专项 15/15（新增八项）；真实对象身份、Schema 演进、所有权事务/回滚、B3/B4 跨阶段模型、原生仓储接入及完整 MVP 验收仍待完成。未执行真实数据库或服务操作，不安排中间验收。

### 2026-11-28 · B4 双库回滚演练及运行角色权限探针

PR #262 接入 Keycloak 独立维护窗口、明确确认、101 张表所有权回滚演练及前后目录复核；SCADA 在原 92 条目录语句之后增加 36 项正向、15 项精确拒绝的随机合成业务夹具探针，含独立 SAVEPOINT 和无残留检查。SCADA 新增夹具确认参数并提升计划指纹版本，禁止旧指纹/旧命令执行新增 DML。真实 Node.js 22.16.0 独立 Keycloak 20/20、运行角色探针 4/4；另提取 CLI/维护窗口白名单测试 3/3，非全仓测试。两个演练均无 COMMIT、LOGIN 或服务切换路径。B4 正式持久化、跨阶段状态、原生仓储适配、并发/行级授权及真实 Keycloak Schema 演进尚未完成。按维护者要求，B4 代码完成后再集中验收，不安排当前中途验收。

### 2026-11-28 · B4 双库跨阶段目录与回滚关闭边界

PR #262 继续保持 Draft 并指派 adui-dev。代码提交 cd4bbc47c5ab452d48fe20b3fc0bb9cda5805174；新增双库持久化目录只读投影，先核对 Keycloak 完整实际对象图恢复的原指纹，再严格核对 SCADA 共享依赖及安装后角色权限/例程；不以任意 OID 或计数放宽 B3/B4 边界。原 SCADA 安装后基线不变，原连接关闭失败不尝试独立只读复核。新增三项 Node 独立专项实际通过；组合模块与新测试仅进行了 V8 源码解析及外围替身探索，完整原生 Node 集成、Windows 全质量链、实际 PostgreSQL、Docker 未执行。正式持久化、实际宿主接入、Schema 演进、原生业务仓储和真实并发/行级授权仍未完成，保持所有正式准入标志为 false。不执行真实授权、LOGIN、服务切换、不安排中间验收，C/D/E/F 不提前放行。

### 2026-11-28 · B4 原生仓储固定例程接入

PR #262 原 Draft 分支代码提交 f8930a8c597ea2b117b23fadc2c05c2c81825eac：九条行锁与工程首版原子例程已接入原生会话、版本与发布仓储；首版在原事务复核快照/审计、空发布状态、创建者精确三项 ACL，版本追加锁内复核活动主体及工程授权。未开放发布/回滚安全门禁，不引入缺失例程时的高权限回退。尚未完成 B4 安装前上述业务路径会拒绝，保持现有严格只读部署与连接身份不变。新增 Node 模拟驱动专项实际 5/5，通过 Git Blob 核验；三组 Vitest 更新后未实跑，完整质量链和真实 PostgreSQL/Docker 均未执行。OIDC 零参数清理的固定 Issuer 绑定、正式权限持久化及跨阶段宿主、Keycloak Schema 演进、并发锁和行级授权仍待完成；不安排中间实机验收、不实际授权、不合并。

### 2026-11-28 · PR #262 B4 集中验收候选

本轮已提交 OIDC 清理绑定、正式持久化独立审批及分阶段目录状态核验、双连接现有夹具锁探针、Keycloak Schema 演进策略候选。新入口均未实机执行，完整 B4 仍未关闭：全质量链及组合测试、真实 PostgreSQL/Docker 双库演练与独立批准后的持久化、完整原生仓储行级授权与并发证据、Keycloak 实际镜像和 validate 启动兼容性未确认。不能用局部 Node 模拟或目录成功替代完整验收，不提前进入 C/D/E/F。保持 Draft、原服务身份和 NOLOGIN，不自动执行授权或合并。

### 2026-11-28 · B4 首轮 Windows 集中验收阻塞及修复

PR #262 维护者真实日志：完整 ready 于中文文案两处失败（退出 1），Docker 七服务、真实 PostgreSQL 19 严格契约和 OIDC Discovery/JWKS 只读通过。B3.3 仅角色准备完成，尚未实际隔离；B4 双库计划按设计拒绝，回滚演练未执行。已针对 E-174 修改两条 Keycloak 错误字面量拼接为等价模板字符串，局部原检查器实测通过，不等于全质量链通过。后续先修复质量门禁，再取得 B3.3 当前只读计划、审阅消费者、独立确认回滚及另行审批持久化；B4 尚未准入，不自动授权或合并。

### 2026-11-28 · B4 第二轮 Windows 质量验收

PR #262 在 HEAD 8e00b77d61b2a9cbe3e10b4f343e92398ae2f0fa 已通过中文 428 文件、中文专项 2/2 及原生契约生成。完整 ready 在 Prisma 8 31/33 停止；两个非法持久化请求仍被正确拒绝，旧测试诊断断言未同步（E-175）。仅修 CLI 测试并增加顶层分派回归，协作容器真实 Node 片段及专用参数测试 8/8；不代表完整质量链。B3.3 仍未取得实际隔离证据，本轮未进入数据库阶段。保持 Draft，不实际授权、不切换身份、不合并。

### 2026-11-28 · B4 第三轮 Windows 验收

PR #262 在 b67101a4 已实测 Prisma 8 34/34、B4 参数 5/5、Prisma CLI 4/4，E-175 关闭；ready 在格式检查停止。维护者格式化后推送 5b8ca25c，Vite+ 402 文件零错误、7 警告。E-176 针对三个文件最小修复，原生例程完整 Node 专项实测 5/5，尚待 Windows 零警告与完整 ready。B3.3/B4 未进入数据库执行阶段，保持 Draft、原部署身份和独立授权门禁。

### 2026-11-28 · B4 第四轮 Windows 验收

PR #262 在 c1b48b6e 已实测 B4 定向 26/26、Vite+ 564 格式/402 受检零警告错误，中文、Prisma 8、Core 构建及双端/共享包/服务端类型检查通过，E-176 关闭。完整 ready 在 962/969 单测停止，七项失败集中于旧会话 Guard 模拟查询未同步 B4 身份例程（E-177）。仅修测试夹具及拒绝无写入断言，局部 Node 5/5 实测，不代表完整 Vitest 通过。B3.3/B4 尚未进入数据库验收，继续保持 Draft 和独立授权边界。

### 2026-11-28 · B4 第五轮 Windows 验收

PR #262 在 ac056982 实测身份 49/49、全量 969/969、Vite+ 564 格式/402 受检零警告错误及类型检查通过，E-177 关闭。完整 ready 推进到 Docker 221/222，唯一失败为合法 objectIdentityReviewed 标志被脱敏子串断言误报（E-178）。只修测试断言并保持实际标识泄漏拒绝、未审阅状态断言；真实日志样本及六反例局部 Node 7/7，完整 Docker/ready 待复验。B3.3/B4 实际数据库阶段尚未执行，PR 保持 Draft，不实际授权或合并。

### 2026-11-28 · PR #262 完整质量门禁通过，进入 B3.3 实机演练准备

维护者在 df3737688f49c6ad9102b6d6c13df29dc7eb6c61 完整 ready、Docker 222/222、单测 969/969、HTTP E2E 71/71、Vite+ 564 格式/402 受检零警告错误、Markdown 100 份及双端/服务端构建通过。E-174 至 E-178 质量阻塞关闭；React 591.62 kB 分块提示留待后续性能优化。真实 B3.3 只读状态与计划指纹一致，五库、19 角色、25/8/17 ACL、95 项有效权限；尚未隔离、PUBLIC CONNECT 保留。当前仅进入消费者评审及独立回滚演练，实际持久化需另行明确批准，后续 B4 两库权限、真实并发/行级授权、Schema 演进及 C/D/E/F 仍未放行。保持 Draft，不合并，不切换服务身份或 LOGIN。

### 2026-11-28 · PR #262 B3.3 真实回滚演练完成

维护者在 5eac0a25bdf15443a1f058a955b3bc2174ee5e0d 通过 Markdown 100 份、Git 差异、真实 PG19.0 固定五库隔离事务、独立回滚后状态、原生数据库结构契约及 OIDC 只读/Docker 七服务复验。实际计划指纹 0d0ead9db7e280d0d6e66464f36d392212206d71f3bdf5f57f05dbea55b45e37 与此前一致；DOCKER_DB_ROLE_ISOLATION_REHEARSED、postVerificationPassed=true、rolledBack=true，实际权限仍未持久化，PUBLIC CONNECT 保留，业务数据无写入、服务未切换、准入关闭。消费者确认已输入 REHEARSE，仅表示维护者的审阅声明。现有独立持久化入口无需修改；下一步同一隔离环境重新检查消费者、计划及原始状态，在独立明确批准后执行一次持久化并核对真实独立状态，再进入 B4 双库只读计划。保持 PR #262 Draft、NOLOGIN、既有服务身份，不合并、不提前进入 C/D/E/F。

### 2026-11-28 · PR #262 B3.3 正式隔离验收完成，进入 B4 只读计划

维护者在 00c1e65315edb41451f15221a4d94320d5227c9c 实测文档与 Git 差异检查、三组消费者复核声明及独立 APPLY 批准、固定五库八项 PUBLIC 权限撤销持久化、独立状态、原生结构契约、OIDC 只读和 Docker 七服务回归均通过。原计划指纹 0d0ead9db7e280d0d6e66464f36d392212206d71f3bdf5f57f05dbea55b45e37 不变；DOCKER_DB_ROLE_ISOLATION_APPLIED、committed=true、catalogIsolationPersisted=true、publicConnectRetained=false、postVerificationPassed=true，独立状态确认相同隔离结果。仅数据库目录写入，业务数据无写入、服务身份未切换、准入与真实登录仍未开启。B3.3 实际隔离完成，不重复提交；下一步 B4 双库只读计划及独立对象身份评审，未批准实际业务权限、所有权转移、LOGIN 或服务切换。B4 真实演练、独立批准持久化、行级授权/并发、Keycloak Schema 兼容性及 C/D/E/F 仍待验收。保持 PR #262 Draft，不合并。

### 2026-11-28 · PR #262 B4 SCADA 只读计划通过，Keycloak 目录阻塞

维护者在 29225762d5b2da872a6d354d1a8ecb58d184aa2e 实测文档、B3.3 已持久化状态、严格原生契约、OIDC 只读、Docker 七服务及 SCADA B4 只读计划通过。实际 S 指纹 aac93ff83a3baaa8b97781bd32e35afb049209e38a40c63c8487d3511b65ade0，3 专用角色、92 条候选语句、36/15 探针预期。Keycloak 对象所有权候选被复合目录断言拒绝，尚无 K 指纹，本轮后置检查及两库演练未执行。根因待同集群只读目录聚合诊断，不将猜测作为实际故障，不放宽安全门禁。保持 B3.3 已持久化结果、原服务身份、NOLOGIN 和 Draft；不执行 B4 权限安装、转移或合并。

### 2026-11-28 · PR #262 E-179 已定位并局部修复

维护者在 d02c834fc37426942a59773497da19af662fd5d8 完成同集群只读诊断，B3.3 已持久化基线与 Markdown 100 份通过。真实 Keycloak 687 项对象中仅四个普通索引名称不符合原统一正则，三个仅大小写差异；其余聚合校验均通过，诊断已回滚。仅普通索引名称改作非空、无 NUL、UTF-8 无损且不超过 63 字节的目录证据，原表 SQL 白名单、完整对象图、权限、指纹和审批不变。新增三项回归，协作环境经校验的源码片段测试修复前 2/4、后 4/4；完整 Keycloak/Docker 专项、Vite+、中文文案、文档及真实双库计划待 Windows 复验，第四个名称未知。尚无 K 指纹，不进入 B4 演练或持久化，不停启服务、不合并。

### 2026-11-28 · PR #262 E-179/E-180 关闭，进入 SCADA B4 真实回滚演练

维护者格式化唯一测试调用后在 d9f05cb411377eec639e24f467333b88035128f2 实测 Keycloak 28/28、Docker 225/225、Vite+ 564 格式/402 受检零警告错误、中文 428 文件、Markdown 100 份、Git 差异检查及真实双库计划与独立后置核验全部通过。I=0d0ead9db7e280d0d6e66464f36d392212206d71f3bdf5f57f05dbea55b45e37，S=aac93ff83a3baaa8b97781bd32e35afb049209e38a40c63c8487d3511b65ade0，K=60ae2f485107105ee98172cd69fc79cface21a40878b3f1f5e50bccc8011bbeb；SCADA 3 角色/92 语句/36 正向与 15 拒绝预期，Keycloak 101 表/101 语句/687 目录对象。B3.3 持久化基线未变，B4 未写入、未安装、未转移所有权、未切换服务，OIDC 登录仍关闭。E-179/E-180 已关闭；下一步在维护者独立批准及无并发权限维护条件下，仅执行 SCADA B4 真实回滚演练并保存 SC 指纹，随后独立核对原始双库计划。Keycloak 完整对象身份审阅、独立维护窗口和演练另行批准；两库持久化、C/D/E/F 未放行，保持 Draft。

### 2026-11-28 · PR #262 B4.2 安装后角色目录阻塞

维护者在 af5d57732284df753a9e62d6fd81cd67fc51c03b 实测文档、严格契约、OIDC 只读、Docker 七服务、原 I/S/K 计划通过；独立批准 REHEARSE 后，SCADA B4 真事务在安装后角色属性及依赖精确比较失败，收到目录事务回滚标签；无 SC、无业务探针结果、外部独立后置检查未执行。E-181 仅补充固定角色/字段脱敏诊断，保留 SQL、矩阵、所有失败关闭规则和指纹；局部 5/5，完整 Windows 复验待执行。先独立只读确认原状态，质量门禁通过后维护者另行批准一次诊断演练；根因尚未知，不修改 ACL、不自动重试、不执行 Keycloak 演练或双库持久化、不合并。

### 2026-11-28 · PR #262 E-181 关闭，B4.2 控制函数 ACL 待溯源

维护者在 1dcb9234e33234983eb4ccc55b9977c4921beee8 实测权限目录 10/10、Docker 226/226、Vite+ 564 格式/402 受检零警告错误、中文 428 文件、Markdown 100 份及 Git 差异通过。第二次真实演练明确定位 Keycloak 运行角色与三个专用所有者的 clusterFunctionExecute 差异，收到回滚标签；finally 独立原 I/S/K、严格契约、OIDC 只读和七服务恢复复验通过。E-181 关闭；无 SC 指纹、无业务探针证据，E-182 待实际函数 ACL 溯源及消费者审阅。原 92 条候选不重复执行。只有确认本库 PUBLIC EXECUTE 来源及维护影响后才评估固定收紧候选、新计划指纹与审批，不改权限预期或手工修改 ACL。保持原服务、NOLOGIN、Draft，B4.2 未通过，不进入后续阶段。

### 2026-11-28 · PR #262 E-182 控制函数 ACL 根因确认与候选修复

维护者在 daa1eb9bc0b237663fc4523fd7480e481d1f7517 完成固定 SCADA 库只读 ACL 溯源、文档 100 份及 Git 差异：pg_control_system() 显式三项 ACL 为 OWNER/PUBLIC/SCADA_RUNTIME，PUBLIC、SCADA、Keycloak 有效 EXECUTE 均 true，SCADA 无 grant option、残留专用角色零，ROLLBACK 成功。候选仅增加一条固定本库 PUBLIC EXECUTE REVOKE RESTRICT，原 SCADA 直接授权保留；前置精确三项 ACL、安装后精确两项 ACL 及原有效权限矩阵，独立回滚前置复验原 ACL。计划版本 3、93 语句，旧 S 失效，36/15 探针不变。局部 Node 4/4（与远端候选校验一致的片段及模拟依赖），完整 Windows 定向、Docker 226、Vite+、中文、文档及真实新 S、消费者审阅和独立批准回滚待完成。E-182 未关闭，无 SC、不执行持久化、Keycloak 停止/演练、LOGIN 或服务切换，保持 Draft。

### 2026-11-28 · PR #262 E-182 已关闭，B4.2 真实回滚通过

维护者在 273d34b4715a4272b9c842e4917ca2d2966e9683 实测 37/37 定向、Docker 226/226、Vite+ 564 格式/402 受检零警告错误、中文 428 文件、Markdown 100 份及 Git 差异均通过。明确批准新计划回滚，93 条目录及 36/15 正反业务探针全部匹配，真实 SC=2d6b202e637bc16685557603b2aab496546bc1db6ac16b6c15530340abfcb360；新 S=cbfc3852bc860a6e576c933b5247e028d5b8056d408b42bc426cc038324f3314，I/K 保持原值。目录及夹具已回滚，独立原 I/S/K、原三项 ACL、零残留所有者、严格契约、OIDC 只读及七服务复验通过，未实际持久化 B4、不开放 LOGIN 或准入。E-182 与 B4.2 关闭；进入 B4.3 Keycloak 实际对象/镜像审阅与独立维护窗口回滚，必须另行明确批准手动停止、演练及恢复同一容器。KC 尚未取得，不执行双库 apply、服务身份切换、C/D/E/F 或合并。

### 2026-11-28 · PR #262 B4.3 Keycloak 实机回滚及恢复通过

维护者在 77b32f67a163525dc18b2f826691e7f8b2a4ee29 实测文档 100 份、Git 差异、严格契约及 OIDC 只读通过；实际 Keycloak 26.8.2、image ID sha256:7e66a96e4739239070aeaf72e4c5decf0f7f682cfc725b9f7ea2b336eaba38b3，固定只读目录 687 对象全部为原所有者且 clean=true，父对象引用完整。独立批准停止窗口及 REHEARSE 后，101 条真实所有权语句、事务投影和独立基线匹配，强制回滚，无持久化、LOGIN 或准入。KC=877ba8254960856e364edd816281f74ab24c4f6fa3a815d9a52fea4fe8192ab9，原始目录指纹 ad6a85a866cffc738b0b1e1c8d7b467382685a786b5150c2ba43386ff40d8879；手动恢复原容器，前两次只读 Discovery 连接失败，第三次完整 I/S/K、契约、OIDC 和七服务复验通过，未确认启动失败具体原因。B4.3 关闭。B4.4 先独立批准 SCADA 持久化，保持 Keycloak 原服务及 NOLOGIN；仅使用现有 apply 及 scada-installed 状态入口，禁止在同一审批或脚本中提交 Keycloak。未验证备份恢复可用性、实际持久化、并发及应用层行级权限、Schema 兼容和正式准入，保持 Draft。

### 2026-11-28 · PR #262 B4.4a SCADA 正式持久化通过

维护者在 1fb8b8e042fa927014b75cc8270968f177c6149c 实测文档 100 份、Git 差异、固定集群、原 I/S/K 及 OIDC 只读前置通过，明确输入 APPLY-SCADA 后真实 SCADA_B4_PERSISTED_STATE_VERIFIED、93 条目录变更、36 正向/15 拒绝探针、夹具回滚、目录 COMMIT 与独立安装状态匹配。SC=2d6b202e637bc16685557603b2aab496546bc1db6ac16b6c15530340abfcb360 不变，三个专用所有者已持久化且无数据库连接/临时/创建权限，Keycloak 原目录 ad6a85a866cffc738b0b1e1c8d7b467382685a786b5150c2ba43386ff40d8879 不变；外部 scada-installed 独立只读、严格契约、OIDC 与七服务复验通过，工作区干净。B4.4a 关闭；现为 scada-installed，禁止再次 SCADA apply 或以原始角色计划充当安装态检查。下一步仅独立批准 B4.4b：复核已安装 SCADA、原 Keycloak 101 表/687 对象及实际镜像，手动停同一既有 Keycloak、无其他目标库会话后使用固定 apply，以 I/SC/K/KC 核验目录提交；随后独立 dual-installed 及 Schema 策略候选复验。保持 Keycloak 停止、NOLOGIN，未验证真实并发、应用层行级权限或 Schema 启动兼容性，不提前切换身份、恢复旧管理身份服务、开放准入或合并。

### 2026-11-28 · PR #262 B4.4b Keycloak 正式持久化通过

维护者在 16aa8d548064100ae1fce6e771305406f6ab01c6 实测文档 100 份、Git 差异、固定容器/镜像与 Keycloak 26.8.2、停机前 OIDC、SCADA 已安装及 Keycloak 原目录通过；手动停止原容器、独立明确输入 APPLY-KEYCLOAK 后，101 条真实所有权语句、COMMIT、事务投影、独立安装态及外部 dual-installed 复验通过。I/SC/K/KC 不变，DC=5327e4a3e6c1abefad8824048c6b5e20af29a866dde348d50085091500524862，KP=f4b7ac5a5aac70c21ca38107a1fad8124d11d95992d7a55a5d4309e3aee4097b，严格契约与原容器停止状态复验通过，工作区干净；无业务数据持久化、LOGIN 或服务切换。B4.4 两库分别持久化关闭，禁止重复 apply。进入 B4.5，先只读确认固定本机测试夹具或候选数量，不自动选择工程或创建业务数据；仅在维护者实际审阅既有隔离测试工程和独立确认后执行双连接锁探针。两个精确冲突及释放不等于全部行锁或应用层行级授权。Schema 策略仅候选，真实启动兼容性及备份恢复仍待验证。保持 Keycloak 停止、NOLOGIN、Draft，不恢复旧管理身份或提前合并。

### 2026-11-28 · PR #262 B4.5 前置核查通过，缺少真实测试夹具

维护者在 7a0c1454b0aa6a30fc8893aebfa32e43cf505fc7 完成 Markdown 100 份、Git 差异、dual-installed 前后独立状态、I/SC/K/KC/DC/KP 与固定容器维护窗口、PG19.0 严格原生契约及现有并发锁 Node 专项 3/3（零失败、零跳过）。固定 SCADA 库只读身份验证成功，工程/身份/活动身份/授权/合格授权组均为 0；事务 ROLLBACK，固定本机夹具文件不存在，未创建任何业务行、未执行真实双连接探针。B4.5a 前置已通过但实机锁验收仍阻塞。下一步设计独立、可审阅、可回收的专用合成夹具生命周期：随机隔离租户、两个活动主体、一个合法首版工程与三项精确授权，创建、探针、清理分别确认；清理只允许本次联合标识及预期行，拒绝漂移、非空基线和未知提交结果。不得修改既有业务记录、重复 apply、开启 LOGIN、启动 Keycloak 或进入 C/D/E/F；真实 Schema 兼容性与备份恢复仍待验证，PR 保持 Draft。此节记录实测前置及设计边界，尚无夹具创建或清理实现/实测证据。

### 2026-11-28 · PR #262 B4.5 专用夹具生命周期代码候选

维护者 Windows 于 3407ad34e39cc72f03ead7168e975fec5431ffcd 实测 Git 快进与差异检查、Markdown 100 份、原并发专项 3/3（零失败零跳过）、原 Keycloak 停止、工作区干净；没有真实夹具或业务写入。新增独立 preflight/create/cleanup 三个固定 CLI：六项双库指纹及当前固定集群、12 张业务表空基线、无其他目标库会话、合成空白工程合法 Core 快照、恢复清单先于 DML 保存、本机文件 Git 忽略、事务内精确九行及独立复验、清理按联合标识和外键顺序执行。写入和清理分别要求独占维护与备份恢复审阅确认；未知提交、资源关闭或证据变化禁止重试或自动逆向处理。新增生命周期和参数专项本地 Node 22.16.0 实测 18/18（12 新生命周期、1 新参数、5 既有参数），四份本地实测文件 Blob 与候选远端一致；数据库驱动及 Core 使用替身，不是 PostgreSQL 或真实 Core 验收。下一步先同步并完成 Windows 定向质量链和新增真实只读预检；不执行 create/cleanup 或现有真实锁探针，待维护者另行批准。B4.5a/B4.5b、Keycloak Schema 实测及 C/D/E/F 仍阻塞；不重复 apply、不启用 LOGIN、不自动启停、保持 Draft。

### 2026-11-28 · PR #262 B4.5a 实机生命周期关闭

维护者 Windows 在 86d9ed21b781bdc1e05fb8e700d00b5cec473168 实测 B4.5a 完整生命周期：Docker 专项 239/239、Prisma 8 专项 34/34（均零失败、零跳过），Vite+ 566 个格式文件、404 个受检文件零警告错误，中文文案 430 个文件、Markdown 100 份通过。首次真实只读预检由常驻 NestJS 连接拦截，五次只读采样均为维护锁可得、其他业务库会话 1、quiet=false；维护者独立确认停止原 NestJS 后会话为零，预检成功（12 表零行、真实 Core 快照、六指纹一致、无 DML）。原 Keycloak 继续 exited/no。三份逻辑备份 SHA-256 经复验，使用原 PostgreSQL 实际镜像的独立无网络实例与新卷恢复全局角色、SCADA 12 表、Keycloak 101 表及 2 个 NOLOGIN 运行角色，恢复实例已停止并保留；仅为逻辑恢复烟测，不证明完整灾难恢复、角色密码、物理备份或恢复目录指纹等价。维护者分别批准创建、锁探针、清理。创建 B4_LOCK_FIXTURE_CREATED_VERIFIED 确认九行合成记录与真实快照、恢复清单及独立回读；真实 B4_IDENTITY_GRANT_LOCK_CONCURRENCY_VERIFIED 确认身份和工程授权两次 SQLSTATE 55P03、回滚释放、授权主体三项授权及其他主体无授权，无 DML/COMMIT；清理 B4_LOCK_FIXTURE_CLEANUP_VERIFIED 精确删除九行并提交，独立只读连接确认全部十二表零行、维护锁可得、其他会话为零。创建与清理各自 databaseWritten=true，锁探针与状态复验 databaseWritten=false，不能混用。I/SC/K/KC/DC/KP 前后保持一致，独立连接关闭，两个本机夹具证据及备份完整性保持，原 NestJS/Keycloak 停止，工作区干净。 B4.5a 局部身份/授权行锁及专用夹具完整生命周期关闭，不重复安装、创建或清理。B4.5b 仍需真实原生仓储主体、租户、权限与事务验证；当前 Prisma8Service 连接和事务身份边界仍固定管理身份 adui_scada，不能将现有 Provider 或 SET LOCAL ROLE 例程测试宣称为正式低权限服务连接。首批先设计独立隔离实例中的真实查询仓储验证，保留原库空基线、旧证据、NOLOGIN、正式发布门禁和 Draft；不得提前启用正式运行角色或服务。Keycloak Schema 实际兼容性、完整行锁、行级授权及 C/D/E/F 尚未验收。

## 2026-11-28 · B4.5b-1 工程查询授权复核候选

维护者在 f64422c0af4c92c1e708486157d4246d1ae4004a 实测文档 100 份、Vite+ 566 格式文件及 404 受检文件零警告错误，原 NestJS/Keycloak 停止、B4.5a 本机证据与清单摘要一致，工作区干净。B4.5a 已关闭。

本批审查发现原生工程列表未在同一查询约束活动身份，四项锁内读取只锁工程并直接查询授权，没有复用 B4 身份及授权锁例程。候选列表以租户与主体联合键连接活动身份；详情、历史列表、快照读取和发布预检统一按工程、身份、授权顺序加锁并复核活动状态与完整权限集合。现有业务列 ACL 已允许身份三列读取及两项例程执行，不新增授权、不调整正式 Provider、不引入新依赖。查询仓储定向测试由 9 项增至 11 项，新增无活动身份拒绝及联合参数隔离；局部 Node 模拟片段 7/7 通过，Windows 完整仓储定向、全量质量及独立恢复实例真实低权限仓储验收待执行。B4.5b-1 仍进行中，原服务继续维护停机，禁止自动启动、写库、启用 LOGIN 或合并 Draft。

### 2026-11-28 · PR #262 B4.5b-1 查询代码验收与恢复宿主预检

维护者 Windows 在 7577793bf9e9242887e6e6afea0c3042fd4633a6 实测原生查询 11/11、版本仓储 12/12、授权读取 6/6、全量单测 82 文件 971/971，Vite+ 566 格式文件/404 受检零警告错误、中文 430、Markdown 100、Core 构建与离线原生契约通过，原 NestJS/Keycloak 停机、工作区干净。E-183 代码回归已关闭，真实低权限仓储及双会话验收仍待完成。

新增独立恢复宿主只读预检：严格参数固定历史恢复容器完整 ID 与令牌；仅 Windows 本机 Linux Docker 引擎，无环境连接覆盖，核对原 Compose 容器和停机状态、镜像 ID 与恢复标签、无网络/端口、独立本地卷及挂载，前后两次目录比较并输出有限指纹。没有启动或连接恢复库，没有验证其 SQL 目录、ACL 或主体隔离；真实仓储适配、多租户夹具及实际数据库验收尚待实现。原库、备份、旧夹具证据和正式 Provider 均不变，保持 Draft。

### 2026-11-30 · B4.5b-1 恢复宿主预检修正

维护者 Windows 在 HEAD 0d6a3ff0b9e30985359787c8a821d3cba7344b32 实测恢复宿主 Node 7/7、Docker 246/246。Vite+ 自动格式化后仍有七条 `no-floating-promises` 警告；随后格式提交 e9e2093a 已推送，但尚无普通 `vp check` 零警告结果，实际 Docker 宿主命令未执行。回查确认此前恢复 Token、Container ID、恢复标签和派生卷名并无用户实机 Docker 输出，上一版预检不能按那些助手计划值执行。

新候选改为仅接受实际完整 Container ID，并从原 PostgreSQL 与目标容器真实挂载读取卷名，核对恢复卷独立性和独占引用；不创建、启动或连接恢复容器。修复后质量门禁及真实宿主只读核验待 Windows 复验。B4.5b-1 真实恢复目录、ACL、低权限仓储和多租户测试均未完成；原 NestJS/Keycloak 停止，保持 Draft。

恢复宿主候选进一步区分 Docker inspect 读取失败与 JSON 格式错误，Node 定向测试增至 8/8（协作容器实测）；Windows Vite+ 和真实 Docker 目录核验仍待执行。

### 2026-11-30 · B4.5b-1 首次逻辑目录对照失败与仓库化诊断

维护者在 bc179adcf3a95ae88e976f71c48f09bbd1253d3f 完成真实恢复宿主前后核验、原库启动前六指纹、独立集群身份、双侧十二表空基线、存储标记、五个角色及控制函数权限核验；Keycloak 逻辑摘要相同，SCADA 和 Globals 摘要不同，恢复实例停止。原库后置独立复核因临时 PowerShell 的 $I/$i 变量覆盖失败（E-188），未完成验收，不能推断原库目录已变化。仓库新增 Node 对照命令和八项回归，具名指纹不被轮询计数覆盖，原始摘要仍为硬门禁，固定脱敏差异计数及分别记录停机、宿主和原库后置错误。协作容器完整定向 8/8，真实差异类别、完整恢复目录契约、低权限真实仓储、多租户与 C/D/E/F 尚待验收；原库继续保持零业务基线待独立复核，原 NestJS/Keycloak 保持停机，不再重复 B4.5a、不开放 LOGIN 或正式业务准入，PR #262 保持 Draft。

### 2026-11-30 · B4.5b-1 实机差异收敛

维护者在 183de7810222cb770423aff43d480b59af53eb13 的实机 Node 对照返回 DIFFERENT、退出码 1、failures=[]，原库后置六指纹、恢复停止和宿主复核及既有独立集群、标记、空基线、角色属性与控制函数有效权限均通过，E-188 控制流问题关闭。SCADA 2594 行仅一行 comment 替换（首差 1863），Keycloak 4221 行原始摘要完全一致，Globals 原 46 行、恢复 48 行仅多两条 role 行（首差 28）。两类差异的语义及真实根因尚未确定。新增脱敏对象头配对、角色动作及固定只读角色/初始化身份/控制函数 ACL 定向诊断，原始摘要仍为硬门禁，16/16 局部 Node 组合回归通过，真实新目录查询和 Vite+ 等待 Windows 验收。不删除或修复角色，不重建恢复实例，不启动原 NestJS/Keycloak，不修改正式 Provider 或发布门禁。保持 Draft，B4.5b-1 未完成。

### 2026-11-30 · B4.5b-1 初始化角色差异根因确认

维护者 e3b9cfbc86e471e97c85b12f0de37718a2b73064 的 Windows 定向 16/16、Vite+ 572/410 零警告错误、中文 436、Markdown 100、Git 差异/工作区通过；实机 DIFFERENT、退出 1、failures=[]，原库六指纹后置、独立集群、空基线、角色属性、有效权限及恢复停机/宿主复核通过。SCADA 单行是 pg_catalog ACL 对象头所有者差异，另有真实控制函数所有者及授权来源漂移；Globals 多一角色的 CREATE/ALTER，原库 6/恢复 7 个非 pg_ 角色，原 adui_scada 为 OID 10 初始化超级用户，恢复库由额外不同角色初始化。E-189 根因已证实，禁止将旧恢复实例用于严格角色契约仓储验收，保留旧备份及独立实例。下一步拟从固定可信原库只读获取新的全局和双库逻辑导出，另建同名 adui_scada 初始化的独立恢复实例；实际旧备份路径和 SHA 清单未取得，不能冒用历史示例。新增全局材料纯准备模块及 6 项 Node 实测回归，仅在完整摘要一致时省略重复的唯一 bootstrap CREATE ROLE，保留随机限制键和所有其他语句；没有实际恢复命令、数据库写入、容器创建或服务切换。新隔离资源及恢复写入须单独批准。B4.5b-1、正式低权限仓储、多租户及后续 C/D/E/F 尚待实机验收，PR #262 保持 Draft。

### 2026-11-30 · B4.5b-1 准备模块 Windows 验收关闭

维护者在 d4321834ccfbd2395331c27e03b8320d517fc3d3（格式修复提交）实测 6/6、Vite+ 574/412 零警告错误、中文 438、Markdown 100、Git 差异及干净工作区。纯准备模块质量通过；实际新恢复实例及执行编排尚未完成。本轮不再诊断旧实例，不改变原始摘要门禁；下一次集中开发、审阅、验证新隔离恢复编排，先从原库只读确认模板库编码、locale provider、collation 及实际镜像，所有新资源创建与恢复写入须明确单独批准，保留旧恢复与备份。无实机新写入、服务切换或合并。

### 2026-11-30 · B4.5b-1 新独立恢复编排候选

维护者已明确同意新隔离实例创建、独立卷及仅新库恢复写入，原库、旧恢复实例和备份不变。新增仓库入口 docker:db:role:b4:restore:rebuild：源身份与原六指纹、旧宿主及三个实际摘要、模板 locale、空基线前置；内存新导出、同名 adui_scada 初始化新随机独占容器/卷、固定目标身份和失败关闭恢复、三类摘要及目录对照、新实例停机与旧宿主/原库独立后置核验。协作环境 8 项完整编排模拟测试与 2 项宿主阶段补充测试合计 10/10；完整宿主套件及 Windows Vite+/Docker 实测待执行。本轮未实际创建或写入，E-189 仍待实机复验；逻辑匹配也不等同完整权限契约或真实低权限仓储验证。保持原服务停机、原 NOLOGIN、PR #262 Draft。

### 2026-11-30 · B4.5b-1 新实例初始化目录失败

维护者 45ddcd3a66a25f5aff6059495011f900aec62bf8 实测 39/39、Vite+ 576/414 零警告错误、中文 440、Markdown 100、Git 差异及干净工作区；真实新恢复 sourceArchivesVerified=true、新容器和卷创建及初始化尝试发生，initialize 阶段三库 14 字段整体比较失败，restoreStepsCompleted=[]；新实例停止，旧宿主及原库后置核验通过。E-190 缺少字段级证据，实际根因待确认，E-189 尚未关闭。已新增仓库只读诊断命令与 7 项实测 Node 模拟回归，复用当前新实例，保留严格比较及原库、旧实例安全复核；不创建资源、不执行恢复写入、不改变原库权限。Windows 质量与新命令实机待验收。后续根据实际差异设计安全续作，禁止重复 rebuild 或删除现有证据。

### 2026-11-30 · B4.5b-1 初始三库 PUBLIC ACL 根因及续作

维护者 3640c1291b2792589f31a9f4f33980f33ac27f58 定向 7/7、Vite+ 578/416 零警告错误、中文 442、Markdown 100、Git 差异/干净工作区通过。实机诊断成功、原库/旧恢复后置及新目标停机通过；仅 postgres/template0/template1 的 datacl 漂移（新目标默认 PUBLIC CONNECT/TEMPORARY、CONNECT、CONNECT），其余字段及同名初始化身份一致。E-190 诊断闭环，E-191 初始 ACL 收紧候选，E-189 待实际恢复关闭。新增显式 resume 入口，仅对本次实际新目标执行固定事务撤权，经原 14 字段严格比较后复用原有全局/双库恢复，禁止新建或删除资源。协作环境本地上一候选副本同逻辑修改 14/14 模拟通过；最终远端完整文件及真实恢复待 Windows。保持原库只读、原服务停机、旧恢复和备份保留、PR #262 Draft。

### 2026-11-30 · B4.5b-1 同名初始化恢复实机闭环与只读权限核验

维护者 0e5f053d54f3aa256eecdad52b0befde49d5dfb2 实测 14/14、Vite+ 579/417 零警告错误、中文 443、Markdown 100、Git 差异及干净工作区通过。真实续作退出 0，B4_SAME_BOOTSTRAP_RESTORE_LOGICAL_MATCHED；三摘要匹配、ACL 修复与全局/双库恢复完成、目标停止、原库及旧恢复未变、没有新建卷。E-189/E-191 逻辑恢复修复闭环；完整目录、行授权与业务准入仍未验收。第九小步新增现有目标只读权限目录入口，复用原六指纹及三摘要并以目标自身物理标识构造新指纹，比较 Keycloak 逻辑对象图，复用既有 ACL/例程与双库权限门禁。新增模块 6/6 Node 模拟通过，最终集成、Windows 质量与真实目录核验待验收。原服务继续停机，旧恢复与备份保留，PR #262 Draft；禁止重复恢复、运行角色登录或服务切换。

### 2026-11-30 · B4.5b-1 第九小步权限目录失败与诊断修正

维护者 6ca16022e4068034a5e5b6d39de2b66b1ef6115e 实测定向 47/47、Vite+ 581/419 零警告错误、中文 445、Markdown 100、Git 差异及干净工作区。真实三历史摘要精确匹配，唯一拒绝来自目标 Keycloak 逻辑对象图，退出 1；独立集群、空基线、标记、专用角色、控制函数权限、原库后置、恢复停机和宿主复核通过。E-189/E-191 逻辑恢复闭环保持，完整权限目录未通过。E-192 仅修复差异证据不足：对象图不匹配后独立复验两侧 Keycloak 目录，固定六类数量、完整图、名称及父依赖脱敏计数，严格比较不变。协作完整契约模块 9/9 模拟回归，真实差异类别仍待本机诊断，不能先放宽 TOAST 或其他对象契约。禁止重复恢复、写入原库、开放 LOGIN 或服务切换；PR #262 保持 Draft。

### 2026-11-30 · MVP 研发重新聚焦及本机低权限业务连接

维护者在 ea68df7916b7fb766ad5feca4d60ac4e8a8facfe 实测定向 50/50、Vite+ 581/419 零警告错误、中文 445、Markdown 100。原三摘要一致，Keycloak 普通表 101/101、索引 252/252、行类型和数组类型各 101/101，完整图一致；仅 TOAST 和 TOAST 索引各为 66/65 且源侧多一项父对象。E-192 差异诊断已取得实际证据，严格恢复契约仍失败、原库后置及目标停机正常。维护者要求不再反复人工验收和扩展灾备物理目录诊断，转入 MVP 产品开发，保留真实失败及生产准入门禁。

新增默认关闭的本机低权限业务连接，绑定独立 adui_scada_runtime、固定回环目标与独立秘密文件，启动及原生事务前后核验运行身份与角色安全属性，复用现有 OIDC/工程模块和原生仓储。普通开发不再反复要求维护者核对分支和 HEAD、执行无关测试。已运行受影响的 Node 提供方和绑定测试 20/20；未运行真实 PostgreSQL、固定 SDK 全仓编译、Vite+ 或完整 ready。后续集中完成独立角色凭据准备、真实低权限仓储、Keycloak 与双端业务联调。原服务停机、原数据库和旧/新恢复实例不变；不启用 LOGIN、不切换部署、不合并 Draft。

### 2026-11-30 · MVP 独立运行角色登录准备

新增独立显式确认的本机 `docker:db:runtime:prepare`，复用已安装双库权限目录及本机实际集群核验。SCADA 与 Keycloak 各使用独立随机秘密文件，同一事务仅设置两个已安装运行角色的 LOGIN 和 SCRAM 验证器，成功后分别连接核验；未获真实变更授权不得执行。当前仅代码提交，未生成维护者本机凭据、未改实际角色、未切换服务或数据库。协作环境新增模块 3/3 模拟测试通过，实际 PostgreSQL、命令集成及完整质量链集中验收。后续完成低权限仓储真实业务事务、Keycloak 启动及双端业务联调。

### 2026-11-30 · MVP 真实业务仓储回滚入口与低权限 Keycloak 启动

新增实际原生业务仓储烟测，复用低权限 Prisma8Service，在同一主动回滚事务中执行工程创建、版本追加/读取、冲突与越权拒绝、Cookie/CSRF、会话签发撤销，独立事务检查六类本次夹具均未残留。明确要求现有活动测试主体及授权，不生成身份、不提交业务数据、不启动服务。另新增低权限 Keycloak 专用 Compose 覆盖和显式启动入口，独立凭据、固定现有本机镜像及 validate 策略，不改变默认演示。新增业务脚本 Node 22.16.0 语法及三组参数拒绝实测通过；固定 SDK、真实数据库和 Docker 启动仍待集中联调，不宣称业务通过。未修改实际数据库、密码、服务或恢复实例。

### 2026-11-30 · MVP 本机业务容器集成候选

接入 docker-business 独立运行角色、NestJS 业务根模块与内部数据库/Discovery 就绪接口、固定 Keycloak CA 和双端 HTTPS 同源 API；统一 docker:business:up/stop 候选复用现有七服务项目与两个低权限凭据，避免旧管理启动回退。既有 Realm 需要一次精确 Docker 回调登记及测试身份，不能靠修改导入模板自动覆盖。协作环境两份与最终 Blob 一致的完整连接边界模块通过 4 项独立 Node 定向用例；未执行全仓、NestJS/Prisma 实编译、真实容器或登录。实际角色仍未启用，未修改数据库或服务。后续不扩展灾备验证，以一次本机业务准备和真实双端联调集中取得证据。

### 2026-11-30 · MVP Docker 身份与双端工程联调入口

现有业务容器启动候选之上的实际联调工具统一读取根环境中 Docker HTTPS 发布端口与固定本机数据库，不再依赖 Vite 开发端口或重写根 .env。新增 docker:business:identity 复用既有主体预绑定工具，仅管理端使用经过严格原库核验的本机管理连接，并与独立运行角色绑定及事务内实际集群标识对照；默认回滚预览，显式 apply 才新增活动测试主体及外部映射，不授予工程 ACL。新增 docker:business:browser 复用现有真实 OIDC 和双框架 Studio 浏览器检查，默认不写工程；显式确认可创建一份随机测试工程，React 创建、Vue 追加、React 读取两版及摘要，不自动删除、发布或修改其他工程。协作环境新共享地址与身份目标模块完整 3/3 Node 定向测试通过，实际 NestJS/Prisma/Docker 与双端浏览器仍未运行。下一步一次集中本机业务联调，需维护者明确批准角色登录与测试数据操作；不再扩展灾备诊断。

### 2026-12-01 · MVP 集中质量通过，待完成本机角色启用

完整 ready 已通过，原数据库第二次 status 已通过；真实运行角色准备失败（E-193），保留现场。修复先核验空闲及两角色未登录状态再落盘，明确确认续作时只复用既有两份独立凭据。停止现有 NestJS/Keycloak 后使用原指纹和集群确认，禁止删除凭据、清库、重建恢复实例或自动重复提交。真实低权限连接和 Docker 业务启动尚未验收；严格灾备目录差异仍保留未通过记录。

### 2026-12-01 · 低权限角色实际登录成功与 SDK 兼容修复

E-193 的真实凭据续作已返回 LOCAL_RUNTIME_LOGINS_READY；两个独立角色已启用并完成实际登录核验。Keycloak 已运行，NestJS 业务启动阶段因 marker 表权限拒绝未完成，双端未启动。E-194 候选仅关闭低权限模式下 SDK 重复的首次标记检查，项目自身强制存储哈希及角色核验不变，不改数据库权限或依赖版本。核心函数三组独立定向检查通过；固定 SDK 与真实容器启动尚待复验。不要重复执行角色准备或清理原库、凭据、恢复实例。

### 2026-12-01 · MVP 本机业务启动通过，进入真实双端联调

维护者在 bf42376c45d4b3fc0df26efac0a55a4ccb4e27d4 同步 E-194 修复后实际启动本机业务模式，终端确认业务服务启动、OIDC 发现和 React/Vue 未登录接口验证通过。E-194 启动阻塞解除，独立低权限运行身份与现有数据库权限不变。本轮仅记录验收并完善[真实联调操作顺序](plans/docker-native-business-connection-review.md)，不修改已工作的运行时代码。接下来复用已安装的本机 Keycloak Realm，核对固定 HTTPS 回调、普通测试用户及可信预绑定；在维护者明确确认后通过现有业务浏览器入口完成一份专用工程的真实 HTTP 创建、追加和跨端回读，再验收两端 Studio 的实际编辑保存。未经真实结果不得标记行授权、多租户、发布、完整 MVP 或生产准入通过。严格恢复物理目录差异仍保留为独立未通过专项。PR #262 保持 Draft，不重新初始化数据库、不重复准备凭据、不自动修改身份或工程。

### 2026-12-01 · 真实 OIDC 与双端 HTTP 工程往返通过

维护者实机业务浏览器返回“真实双端工程往返通过：React 创建、Vue 追加、React 回读两版；保留一份专用测试工程”，真实 BFF 会话已验证。后续 React Studio 工程管理菜单与首页摘要阶段失败，退出 1，未通过完整双端 Studio 验收。E-195 候选仅修复共用浏览器脚本页码选择器与五项首页断言脱敏诊断，保留实际工程与既有保护。下一轮复用现有授权工程，以不带创建确认参数的业务浏览器命令验收，不重复初始化、准备角色、绑定身份或创建工程。真实编辑保存、业务越权拒绝及集中验收尚未完成，PR #262 保持 Draft，恢复物理目录差异仍为独立未通过专项。

### 2026-12-01 · 真实 Studio 首页通过，取消保护待复验

维护者本机不带创建参数复用已有测试工程，真实登录、React 工程管理首页与授权列表通过，E-195 首页阻塞解除；分页流程进入后续草稿保存及自动保存，取消载入与画布保护阶段退出 1，Vue 尚未执行。E-196 候选同步历史 E-044/E-114/E-115/E-116 浏览器测试保护方式，规范化视口网格几何、隔离本轮 Dialog、严格等待取消完成与固定断言分类。候选局部模拟 8/8，未执行真实 Node 全套或本机浏览器。继续复用已有工程；无容器重启、身份写入、正式应用变更或权限放宽。实际双端 Studio 编辑保存、行授权和 MVP 完整验收仍未通过，PR #262 保持 Draft。

### 2026-12-01 · 双框架真实 OIDC 工程管理通过

维护者同步 8d467be3 后复用既有授权工程，React/Vue 双端完成可信会话、首页摘要、临时草稿与自动保存、取消载入、确认前后模拟远端水位变化阻断及确认载入 CAS；最终专项通过，未新增、覆盖或发布服务端工程。E-196 实机阻塞解除，有效第二页因授权工程不足十一项未覆盖。下一步复用原 HTTP 往返专用工程，按[实际 Studio 双端编辑保存验收](plans/docker-native-business-connection-review.md#136-双端真实工程管理通过后的-studio-编辑保存) 完成两个不同内容的真实 UI 版本追加和跨端回读；已有旧开发 Lab 的真实并发脚本不直接套用到 Docker 业务入口。仅更新记录及手工验收指引，不变更应用、数据库、身份、权限或部署；未自动执行任何写入，不将模拟冲突当作真实并发结果。PR #262 保持 Draft，行授权、真实回滚、发布/运行时与最终质量验收仍须取得证据，严格恢复物理目录专项保留未通过。

### 2026-12-01 · MVP 双端真实 Studio 编辑保存自动验收候选

在已通过的真实 Docker OIDC 工程管理之上，新增互斥的 `docker:business:browser --verify-studio-save --confirm-lab adui_scada` 模式。默认只读、原 HTTP 创建夹具入口保持原语义；新模式只接受完整首页（少于十项）中唯一 b34-oidc-cas-UUID、headRevision=2 且两版均为精确原空白夹具的既有授权工程。复用正式 UI 的显式载入与图元库/保存按钮：React 添加水箱后追加 3，Vue 载入并添加水泵后追加 4，React 回读四版。每页预装未武装时拒绝工程写入的 Fetch 测试守卫，只放行一次指定工程、Origin、CAS、CSRF 和精确内容变化的版本 POST；旧内容、绑定、重复提交、创建、发布均拒绝，最终按 Core 快照契约独立校验 SHA-256 及历史完整性。协作 Node 22.16.0 对两份最终 Blob 完整执行 7/7 定向模拟用例；主脚本 ESM 剥离后 V8 解析及固定诊断四组检查通过，真实 Docker/UI 与完整质量链未运行。不改应用、角色、数据库、发布策略或恢复目标，不自动执行真实写入，PR #262 保持 Draft。

### 2026-12-02 · MVP 真实 Studio 保存前置离线断言修复

维护者在 d5da2f98 执行合并后的 OIDC 浏览器离线专项 48/50，新增模块 7/7；旧首页及载入保护固定脱敏诊断 2 项失败，真实保存命令因 && 未启动。随后 vp check --fix 427 受检文件零警告错误，格式化提交 dca812b3 已推送。E-197 候选以该提交为基线，保留既有严格比较及白名单，改用固定 Error 对象避免 Node AssertionError 自动附加业务差异，并加强精确诊断回归。协作 Node 22.16.0 对最终源码提取的五函数及依赖独立定向 5/5，通过范围不等同完整 50 项。真实 Studio 保存、真实行授权、发布与 Runtime 和最终质量链仍待验收；不增加工程、不重启服务、不修改正式应用或数据库权限。PR #262 保持 Draft。

### 2026-12-02 · MVP 双端真实 Studio 编辑保存通过

维护者同步 a3134903 后完整 OIDC 工程浏览器离线专项 50/50、零失败零跳过，E-197 关闭。明确确认的真实 Studio 保存模式通过：既有专用工程 React 添加水箱并真实 HTTP 201 追加第 3 版，Vue 载入后添加水泵并真实 HTTP 201 追加第 4 版，双端界面 CAS、内容及摘要核验成功，React 重新载入第 4 版并核对全部四版历史快照，未创建或发布工程。原两版保存验收不可再次执行，不重置或删除工程。下一步复用既有 `docker:db:runtime:smoke`，由维护者明确确认实际普通活动测试主体，使用独立低权限连接执行随机夹具主动回滚、冲突/其他主体和其他租户拒绝、会话与 CSRF 及六类残留检查。该烟测仍待实机，不等同两个实际 OIDC 用户并发或完整权限矩阵。发布/Runtime 联调与最终质量链尚待验收；正式发布及设备写入门禁保持，严格恢复物理目录专项仍未通过。PR #262 保持 Draft，本轮只更新文档。

### 2026-12-02 · 本机低权限真实业务事务回滚通过

维护者同步当前分支后实际完成宿主服务端构建及 `docker:db:runtime:smoke`，返回 LOCAL_RUNTIME_BUSINESS_ROLLBACK_VERIFIED。Prisma 8 运行时契约生成成功（storageHash 9ab29293ba3d8ce61b05d057a1bfe85acd0b730793971d16dfaa199d4a514436，12 表、85 列、36 检查、20 索引、13 外键、119 注释），生成过程未访问数据库；独立低权限业务仓储真实验证工程版本、过期 CAS 拒绝、其他主体/租户读取拒绝、Cookie/CSRF 与会话撤销、主动回滚、六类本次夹具无残留及提供方关闭，未提交业务夹具。该烟测使用随机其他主体和租户，不证明第二个真实活动 OIDC 用户的授权或并发。下一步准备同租户另一普通 Keycloak 测试主体，复用现有显式预绑定工具；旧双主体脚本仍依赖开发 Lab 及管理授权夹具，尚未适配当前 Docker 业务入口，不直接运行或自动授予既有工程权限。保留四版工程，实际跨用户并发、发布/Runtime 与最终质量验收仍待完成；PR #262 保持 Draft，严格恢复物理目录专项和生产准入不因本机烟测而通过。

### 2026-12-02 · MVP Docker 双主体真实授权与并发候选

维护者确认两位测试用户均已完成预绑定，实际双会话身份仍须浏览器核对。复用已有双主体 CAS 脚本，新增 `docker:business:dual` 默认只读模式及显式 `--run-cas --confirm-lab adui_scada`；Docker 仅使用经校验的根环境公开 HTTPS 端口，不调用旧开发 Lab 目标，拒绝非本机目标、生产宿主和不安全 TLS。两独立隔离浏览器须为同租户不同活动主体，核对原唯一四版 Studio 专用工程四份 SHA-256，第二主体对工程、历史列表及快照的正式 GET 须均返回 404。显式写入模式另创建一份随机空白专用工程，先验证第二主体真实 GET/POST 均被 404 拒绝，再复用现有三项 ACL 夹具授权，在同一事务前后核对管理连接实际集群和标记。竞争同一修订号必须取得 201 与 409，最终版本 2、审计操作者和双端回读摘要一致，原四版工程保持不变。仅专用测试授权与工程可持久化，不改应用、数据库角色或正式发布门禁。Node 22.16.0 原生独立定向 6/6（五新增、一既有）通过，完整双主体 21 项、Vite+ 与真实双登录/并发待实机。PR #262 保持 Draft。

### 2026-12-02 · MVP 双主体租户诊断与跨租户只读候选

364c0cc3 的离线 21/21 已由维护者实测，真实同租户门禁退出 1，未创建工程或授权。先区别跨端会话漂移与真实租户差异；新增显式跨租户只读验收，原四版工程三条 404、前后摘要及两会话复核；意外跨租户禁止 CAS 写入并以非零退出。既有身份映射不覆盖、不迁移，真实同租户并发仍需另一正确预绑定用户。PR #262 保持 Draft，真实跨租户、同租户 CAS、发布及生产准入均未通过。

### 2026-12-02 · MVP 真实跨租户读取隔离通过

6f9aa29e 维护者实测完整离线 24/24、真实跨租户两会话与原四版工程三条读取 404、历史及两会话一致性通过，无新工程或 ACL 写入；未单独打印数值退出码。E-198 实机诊断阻塞解除。保留两位既有测试用户的租户映射，准备第三位（或复用尚未获得原工程授权的现有同租户普通用户），采用与第一主体相同的本地租户、不同主体和独立真实 Keycloak UUID。下一步直接复用 `docker:business:dual --run-cas --confirm-lab adui_scada`，仅在维护者明确同意新建专用工程与固定 ACL 后执行。跨租户写入拒绝、同租户真实授权与并发、发布/Runtime、完整质量链及生产准入仍未验收；PR #262 保持 Draft。

### 2026-12-02 · MVP 同租户真实双主体授权与并发通过

22ccacd3 维护者实机完成第三位普通测试用户可信预绑定，未隐式授权。真实同租户双主体 CAS 通过：原四版工程三条读取 404；独立新工程未授权 GET/POST 404，固定三项 ACL 后同修订竞争 201+409，最终修订 2、审计及双端摘要核验通过；原四版历史不变。保留三位测试身份、原四版工程和新两版 CAS 工程，不重复创建或改绑。此前真实跨租户 GET 与低权限回滚通过；跨租户 POST 仍未覆盖。下一阶段只做已保存版本发布预检、未授权正式发布读取拒绝、模拟 Runtime 联调与集中质量验收。当前正式发布安全门禁固定拒绝，不能以预检通过或本机模拟代替正式发布准入；旧开发 Lab 发布浏览器专项需单独适配 Docker 业务 Origin 后才能运行。PR #262 保持 Draft，正式发布、生产准入和最新完整质量链未验收。

### 2026-12-02 · MVP Docker 只读发布与 Runtime 验收入口候选

复用已验收的本机 Docker、原四版工程与原持有者身份，新增 `docker:business:release:preflight`、`docker:business:release:studio`、`docker:business:published` 三个只读入口，限定可信公开 HTTPS Origin、原四版专用工程及前后完整摘要；不误选新两版 CAS 夹具。HTTP 预检 400/409 与无缓存、双框架 Studio 本地保护、实际存在工程的正式发布读取 404 和无 SVG/实时数据冒充为验收目标。原生发布安全门禁、业务权限、数据库及应用代码保持不变。Node 22.16.0 提取真实预检函数与完整预检用例实际 15/15；其余两组 29 项、完整质量链与真实浏览器待实机，不声明 FR-008 正式发布或生产准入完成。PR #262 保持 Draft。

### 2026-12-02 · MVP 三项发布只读实机通过

c5b07ed5 的三组配置专项 44/44 和真实服务端预检、双端 Studio 预检及实际存在工程的已发布 Runtime 读取拒绝全部获得维护者 Windows 成功日志；原四版历史未变，无工程写入、ACL 或发布记录修改。首次 Studio 夹具识别失败在相同提交的后续执行中未复现，原因未定，不新增放宽门禁的修复。下一步复用现有 ready 及 UI、Studio、Tag、互通、SSE 浏览器入口完成集中质量验收，并补充两端导入工程的独立模拟、Tag 质量、趋势 CSV 与返回内置示例的页面检查。现有本机 Docker 服务及三位身份、两份专用工程保留；不重复创建、重新绑定或重跑此前已通过的真实发布和 CAS。FR-008 正式发布、跨租户追加拒绝、工业现场及生产准入不视为通过。PR #262 保持 Draft，最终 MVP 验收尚待完成。

### 2026-12-02 · MVP 集中自动化验收通过

维护者 b687fe46 实机完成七脚本格式修复，最新 ready 完整运行：591 文件格式、427 文件无警告/Lint/类型错误、中文 455 文件、Vitest 971/971（82 文件）、30 组 Node 720/720、HTTP E2E 71/71（7 文件），合计 1762 项；100 份 Markdown 通过，双端及 NestJS 构建日志无失败。随后实际 Docker HTTPS 双端 Studio 312/312、UI 32 场景、Tag、Interop、SSE 心跳/STALE/静默重连和释放均通过。日志未单独打印最终数值退出码。React 591.62 kB 入口触发非阻断分包建议，待后续性能测量，不因此重构或调高警告阈值。MVP 自动化主链已通过，最终只需两端导入工程本地模拟、趋势切换及 CSV 真实下载的人工检查，随后维护者审阅与明确合并授权。正式发布、跨租户 POST、Docker HTTPS 真 TCP 故障及生产准入仍未验收；保留全部身份、工程和 Docker 服务。PR #262 保持 Draft。

### 2026-12-02 · 本地模拟 MVP 最终功能验收完成

维护者明确确认 React/Vue 导入工程模拟运行 20/20（各十项）通过，补齐工程导入、只读模拟 SVG、四种 Tag 声明类型与质量、单 Tag 趋势隔离、CSV、非法导入保护及返回示例/页面切换。本次为维护者人工确认；既有 b687fe46 的 1762 项自动化、Studio 312/312、UI 32 场景、Tag/Interop/SSE 及此前真实业务联调证据保持不变。按需求第 5 节本地模拟第一闭环完成阶段验收，未标记 V1、正式工业发布或生产准入完成。

PR #262 仍为 Draft，指派 adui-dev，目标 feat/mvp-first-integration 而非 main；最终阶段审阅已核对目标、差异范围及关键安全边界，远端未返回 CI 结果。当前只同步文档，尚待最终 docs:check 及维护者明确合并授权。保留原四版工程、两版 CAS 工程、三位测试身份及现有 Docker 服务。后续独立处理正式发布安全准入与授权成功路径、跨租户追加拒绝、Docker HTTPS 真实 TCP 故障、生产灾备、真实工业采集及 React 入口分包优化；不得以阶段合并替代这些验收。

### 2026-12-02 · #262 已合并，进入主分支集成审阅

维护者同步 bf9ea933 后实际 docs:check 100 份 Markdown、退出码 0，并明确授权合并 #262。GitHub 返回 Merge commit 4eac6f4afd57eea935639977433b4de5274094ba，目标 feat/mvp-first-integration；文件树与已验收 bf9ea933 完全一致。相对完整质量链代码基线 b687fe46 仅六份文档变更。现有 #198 已覆盖该集成分支进入 main，不再新建重复 PR。审阅时 main 为 4aabaa8a，集成分支 ahead 212、behind 0，#198 涉及 391 文件；GitHub 报告可合并，未见远端 CI 或已有审阅线程。保持 Draft、adui-dev 指派，不自动合并 main。

本轮收口 README、Docker 使用说明及 Agent 当前阶段说明，解决旧端口、旧管理身份启动和过时候选描述；不修改运行代码、依赖、数据库或部署。Prisma 8 仍为固定 RC（CLI rc.35、ORM rc.25），Docker 三个基础设施镜像仍使用 latest，仓库暂无 LICENSE 与 GitHub Actions 工作流，列为正式对外发布/可复现生产部署前的独立事项；不擅自选许可证、升级依赖或替换镜像。当前最终审阅仅针对已验收本地模拟范围，主分支合并仍需维护者明确授权及本次文档变更校验。

### 2026-12-02 · 首个本地模拟 MVP 合并 main，启动 V0.4 A1

维护者在 9e9917dd 的最终 docs:check 验收 100 份 Markdown、退出码 0 后授权 #198 合并 main。GitHub 返回 Merge commit 19671051cad40e33588d88f6d6eff0e5c6f9668b，回读已合并且与 9e9917dd 文件差异为零。随后维护者提交 1de3108c91302ee91db6b344594aa78fef17d901，仅整理 VALIDATION.md 人工验收表格；保留此提交为新阶段基线，不改变已验收业务。下一阶段暂称 V0.4，按维护者确认的集中开发方式推进 A1 至 A8。A1 仅提交 [ADR-0074](adr/0074-gateway-readonly-acquisition-contract.md) 及同步文档，当前尚无独立网关源码、真实工业协议或机器身份接收。正式发布固定拒绝；真实跨租户追加、Docker HTTPS TCP 故障、生产灾备及许可证/CI/镜像固定仍待独立处理。保留现有数据和部署，不重新初始化数据库，不更改依赖。

### 2026-12-02 · V0.4 A2 共享采集契约与会话门禁候选

PR #263 在既有 feat/v0.4-trusted-acquisition 上累计 A2：共享 Core 新增独立采集 v1 批次、严格对象/文本解析、冻结数据及已隔离会话的快照/连续增量水位门禁；新增 27 项正常、非法、超限、错会话、越权、缺口、时钟和关闭回归。候选源码与本地测试文件分别核对 Git Blob 3faa28aacdc2c57c60c78899806bcd27889adf04、3543ff47290f8f055fd38894e3a5b7657e9c1528。协作环境 Node 22.16.0 用临时 node:test/断言适配执行原 27 项测试定义，27/27；TypeScript 5.8.3 严格 ES2022/erasableSyntaxOnly 局部检查通过，复用实际 Tag 定义和 TagStore 源码。正式 Vite+、Vitest、完整 docs:check、messages:check 与 ready 待集中验收，详见 [VALIDATION](VALIDATION.md)。A3 后续才创建独立合成网关进程；真实机器身份、平台投影序列、网络传输、来源授权和正式发布安全门禁不变。

### 2026-12-02 · V0.4 A3 独立有限合成网关候选

PR #263 在 ce2ce47 的 A2 共享采集候选上新增 apps/gateway 独立有限合成进程、四类固定实验 Tag、一次性只读驱动生命周期及原生 Node 14 项测试。输出三行 SIMULATION NDJSON（快照及两个连续增量），随机实验会话 ID，全部源时间 null；未知类型 BAD/null。实际进程启动、重启、退出及旧会话拒绝均通过局部测试。根目录新增 lab:gateway、test:gateway、typecheck:gateway，后两项进入 ready，继续复用共享 TSConfig。协作环境缺少 pnpm/Vite+，暂不新建应用 package.json 或手工调整锁文件。Node 22.16.0 原生 14/14、TypeScript 5.8.3 局部类型和中文检查通过，正式 Node 24.18.0/Windows 工具链及完整 ready 尚待集中验证。A4 进入持续调度、超时、背压、取消、断线与故障恢复设计和实现；A5 才涉及平台真实接收边界。现有 Docker、业务库、双端与正式发布固定拒绝不变。

### 2026-12-02 · V0.4 A4 有界持续采集及故障隔离候选

PR #263 基于 A3 c7473608，新增 ScheduledGateway 并将实际 CLI 接入；保留默认三批及原 14 项测试，显式持续模式顺序读/写/间隔、独立取消和截止、旧驱动确认关闭后有界重连、新会话首份完整快照、输出失败不重发、挂起资源隔离退出。新增 17 项 Node 原生测试，Linux Node 22.16.0 实际完整网关 31/31，无跳过；另真实饱和/关闭 stdout 管道均退出 1，局部类型/中文检查通过。详见 [VALIDATION](VALIDATION.md)。根目录管理，无新增依赖、锁文件、网络监听、业务 API、数据库或生产门禁变更。正式工具链与 Windows 信号验收待集中执行；A5 进入本地受控接收、会话 fencing、受信映射和平台投影，不将模拟输出标记为真实工业来源。

### 2026-12-02 · V0.4 A5 本机接收及平台 Tag 投影候选

PR #263 基于 A4 7d5a07f，新增共享固定实验目录、私有 stdout NDJSON 接收器、固定作用域及管道/会话撤销、原始字节和规范 UTF-8 JSON 限制、平台序列/接收时间分配、TagStore 冻结事件及 EOF/读时过期失效。有限子进程实验实际得到 snapshot/delta/delta 三批、液位 44；EOF 后正常三个 Tag 为 STALE，未知 Tag 保持 BAD/null，最后采样时间独立保留。原 A3/A4 31 项及新增 17 项 Node 测试合计 48/48；局部类型和中文检查通过。隔离 NestJS 模块及装配测试已准备，未挂载默认 AppModule，也未实际执行 NestJS 测试。A6 补齐持续进程监督、周期 freshness、只读 SSE 和 React/Vue 联调。真实租户/机器认证、网络传输、生产安全、正式工具链与 Windows 待验证。无新依赖、设备、数据库、锁文件或发布门禁变化，详见 [VALIDATION](VALIDATION.md)。

### 2026-12-02 · V0.4 A6a 持续监督与只读 SSE 候选

PR #263 基于 A5 c8026b8f，新增固定持续进程监督、250ms 周期 freshness、10 秒管道静默保护、确认旧进程退出后最多两次重启、正常停止与退出失败隔离；新增仅本机固定 GET 快照/SSE，16 路上限、无采样心跳及背压立即断开。真实子进程故障后 STALE→新快照 GOOD、实际暂停过期及恢复、两条真实回环 SSE 一致通过；四份原生用例 58/58，局部 TypeScript/中文检查通过。隔离 NestJS 显式入口候选未实际装配，不接入业务根模块；A6 拆成 A6a、A6b，后一批完成固定工程、共享 Runtime、React/Vue 及后续集中验收。仍无新依赖、锁文件、设备连接、数据库操作或生产安全门禁变更。

### 2026-12-02 · V0.4 A6b 共享 Runtime 与双端候选

PR #263 基于 A6a 6655e1e93287be418577e4f7878e299fd80883c6，新增固定工程、独立 GatewayLabRuntime、共享 SSE 传输、React/Vue 运行页、固定回环开发代理、九项原生回归及真实双端 TCP 静默浏览器专项入口。协作环境 Node 22.16.0 对代理候选 Blob 哈希一致的源码实际执行非生产门禁、固定地址和认证头移除探针，退出码 0；其余原生回归、正式 Vite+、Windows、NestJS 装配与双框架真实浏览器待验收。A6b 为代码候选，A6 尚未整体验收。保持 Draft，A7 只做发布安全准入证据评审，固定拒绝不放宽。

### 2026-12-02 · V0.4 A7 正式发布安全准入专项评审

PR #263 基于 A6b 6c14151f04f2a8ac61c00c87fd59953c32b714c1 完成源码及证据评审，新增 [网关发布安全准入评审](GATEWAY_RELEASE_ADMISSION_REVIEW.md)。完整 Git tree 比对 47 个变化路径，11 个关键正式路径及锁文件 Blob 与 main 一致。实际 Node 22.16.0 隔离探针使用哈希一致的正式门禁源码与静态预检替身，7/7 通过，明确不是项目 Vitest/真实事务或 HTTP 验收。新发布、内部回滚固定拒绝，合法旧幂等回执读取语义保留。11 个生产证据维度仍无本轮完整准入证明；A7 仅文档评审，不修改生产代码或执行数据库/工业操作。下一批 A8 统一验收正式工具链、原生网关、NestJS、双端真实浏览器、Windows 停止与适用既有安全专项。保持 Draft，生产准入拒绝。

### 2026-12-02 · V0.4 A8 第一轮集中验收

PR #263 在 A7 23747e9f2c6743d133edfc7348c01a71b248029e 上实际运行哈希一致的 A6b 九项原生回归，使用实际 Core 源码子集而非 Mock，Node 22.16.0 9/9、无失败/跳过，局部 TypeScript 5.8.3 严格类型检查退出码 0。前序 A6a 19 个路径 Blob 不变，58/58 仍为历史实测，不将不同批次合成当前 HEAD 的 67/67。协作 Chromium 首次导航因环境管理策略 ERR_BLOCKED_BY_ADMINISTRATOR 失败，正式 Vite+/ready、完整网关测试、独立 NestJS 启停、React/Vue 真实浏览器、Windows 与适用真实业务安全专项尚待验收。A8 仅更新实际证据和验收说明，不修改代码、配置、锁文件、数据库或生产准入；PR 保持 Draft，生产固定拒绝。

### 2026-12-02 · V0.4 A8 Windows 格式与类型修复候选

维护者同步 25dd78b1 后，冻结安装、初始质量检查、43 项离线测试及 Core 构建通过；ready 在 22 个格式文件处退出 1，随后 vp check --fix 格式化完成但报告双端 TS7016 和两条集合展开 Lint（E-201）。本轮补齐网关代理 d.mts，保留固定回环只读配置与认证头清理；两个集合遍历改为具名 Array.from 快照，通知及关闭语义不变。协作实际局部 TypeScript 两种模块解析通过，原代理和集合语义探针 3/3；不是完整 Vite+。本机格式化尚未推送，须保留改动、快进同步、重新格式化并完成零告警 vp check、完整 ready 及双端实际联调。A8 仍待验收，正式发布固定拒绝。

### 2026-12-02 · V0.4 A8 Windows 集中验收进展

维护者在 Windows 提交并推送格式整理提交 `8d0d6969`（22 文件），`vp check --fix` 后正式 `vp check` 619 文件格式通过、452 文件零警告/Lint/TypeScript 错误；完整 `pnpm run ready` 退出码 0，单元 999/999、网关 65 通过/2 个 Windows 平台跳过/0 失败、服务端 E2E 71/71、文档 102 份，React/Vue/Server 构建通过。随后 `test:gateway:browser` 退出码 0，React 和 Vue 两端实际 SSE、TCP 静默、STALE/采样时间保护、完整快照恢复及卸载释放均通过。React 主 chunk 591.62 kB 有非致命分包建议。Prisma 生成报告 databaseAccessed=false，未执行数据库写入。

A8-01、A8-02、A8-04 已取得 Windows 实际证据；A8-03 服务端及双端端点实际可用，但独立启动/停止和根模块隔离仍需补证；A8-05 等待 Ctrl+C、子进程退出与端口释放；A8-06 真实 PostgreSQL/IdP/工业现场专项未执行；A8-07 11 个关键正式安全路径与 main 保持一致，固定发布拒绝不变。新增默认 AppModule 与 OIDC 根模块对网关实验路由 404 的两项 E2E 回归候选，待本次更新 HEAD 复验。PR #263 保持 Draft。

### 2026-12-02 · V0.4 A8 最新 HEAD 增量复验与端口释放检查（b612c47b）

维护者 Windows 在 `b612c47b3c5b0614169c46e5ac4eb1a35e1ca46b` 执行增量复验：

- `vp check`：619 个文件格式正确，452 个受检文件零警告、零 Lint 错误、零 TypeScript 错误。
- `pnpm run test:e2e:server`：7 个测试文件、73/73 通过。默认 AppModule 与 OIDC 根模块分别验证 GET `/gateway-lab/tags`、HEAD `/gateway-lab/events`、POST `/gateway-lab/tags` 均返回 404。
- `pnpm run docs:check`：102 个 Markdown 文件通过，退出码 0。该结果对应本次文档提交之前的 b612c47b；文档再次更新后须重跑。
- `Get-NetTCPConnection -State Listen -LocalPort 4181, 4182, 4183` 无输出，确认检查时三个实验端口均无监听。终端 Ctrl+C/网关子进程最终退出码未单独留档，因此只确认端口释放，不推断完整进程树退出。

完整 `pnpm run ready`、单测 999/999、网关原生 65 通过/2 个 Windows 平台跳过/0 失败及 React/Vue/Server 构建仍引用 `8d0d6969` 基线；未在 b612c47b 重跑完整 ready。

A8 状态：A8-01 完整 ready 基线及最新增量检查通过；A8-02 最新服务端 E2E 73/73，单测与网关统计保留原基线及两项平台跳过；A8-03 根模块隔离 E2E 通过但进程退出码未留档；A8-04 React/Vue 自动浏览器专项通过，人工视觉检查未单独记录；A8-05 端口释放通过但进程退出码未留档；A8-06 真实 PostgreSQL、IdP/OIDC HTTPS 和工业现场专项未执行；A8-07 main 与候选分支比较为 15 ahead/0 behind，11 个关键正式路径未进入 PR 变更，固定发布/回滚拒绝保持。本次文档提交后的 docs:check 待复验。

本机模拟闭环不构成真实设备认证、生产发布或现场安全准入。PR #263 保持 Draft、指派 `adui-dev`；不合并、不发布、不连接真实设备、不执行数据库迁移或业务写入。

### 2026-12-02 · V0.4 A8 最终收口评审

维护者在 Windows 对 PR #263 当前评审 HEAD `3860b383fa15bd0ea678f60bc0e22522b38d537b` 实际执行 `pnpm run docs:check`，102 个 Markdown 文件通过，退出码 0。此前 `8d0d6969` 的完整 ready 退出码 0、999/999 单测、网关 65 通过/2 个 Windows 平台跳过/0 失败和 React/Vue 浏览器专项通过；`b612c47b` 的最新代码增量检查为 vp check 619/452 零警告错误、服务端 E2E 7 文件 73/73。三个实验端口 4181/4182/4183 均无 LISTEN 记录。

**阶段结论：本机模拟采集功能闭环的核心验收通过，按已取得证据完成阶段性验收；A8 全部子门禁不宣告全部通过。** A8-03/A8-05 的 Ctrl+C 和子进程最终退出码未留档；A8-04 人工 SVG/Tag 视觉检查未单独留档；A8-06 真实 PostgreSQL、IdP/OIDC HTTPS、跨租户追加及工业现场机器身份/协议只读专项未执行。正式发布和内部回滚新状态切换继续固定拒绝，PR #263 保持 Draft、指派 adui-dev，不合并、不发布、不连接真实设备、不执行未经授权的数据库操作。

### 2026-12-02 · V0.4 A8 阶段收口与生产可信接入设计准备

维护者在 Windows 将 `33012666` 快进同步后，执行 `vp check --fix`：格式整理完成，452 个受检文件零警告、零 Lint 错误、零 TypeScript 错误；随后提交并推送 `c935e24d`，仅修改 `docs/GATEWAY_RELEASE_ADMISSION_REVIEW.md` 与 `docs/VALIDATION.md` 的表格格式/空行。该次 `docs:check` 在格式整理前的 `33012666` 执行通过；`c935e24d` 之后尚未提供新的 docs:check 记录。

A8 本机模拟采集功能闭环按既有证据完成阶段性验收；A8-03/A8-05 的 Ctrl+C/子进程最终退出码未留档，A8-04 人工视觉验收未单独记录，A8-06 真实服务和工业现场专项未执行，不能宣称生产准入通过。

下一阶段独立设计见 [ADR-0075](adr/0075-gateway-machine-identity-and-trusted-uplink.md)，当前仅为 Proposed 文档提案：研究机器身份、登记/证书生命周期、服务端授权映射、跨重启 fencing/防重放及协议级只读准入。新分支 `docs/gateway-trust-design` 以 `feat/v0.4-trusted-acquisition` 为基线，属于依赖 PR #263 的 stacked 文档评审；本批不修改代码、数据库 Schema、依赖、锁文件、网络配置或设备，不创建证书/密钥，不执行生产操作。设备清单、运行平台、PKI 所有者、网络拓扑和第一种 PoC 协议仍待维护者确认。

### 2026-12-02 · PR #264 Windows 验收及 A9 前置输入

PR #264（`docs/gateway-trust-design`）最新已验证提交为 `842501d52f7d2eafe67478a1547425d6cbcaa8c2`，以 PR #263 分支 `feat/v0.4-trusted-acquisition` 为 base，属于 stacked Draft PR。GitHub 已核实 PR #264 与 PR #263 均指派给 `adui-dev`，均未合并；PR #263 HEAD 为 `c935e24d472cf0f99ab24219b2377e0367dd96cb`。

维护者 Windows 验收：首次 `vp check` 发现 `docs/ARCHITECTURE.md` 与 ADR-0075 格式问题；执行 `vp check --fix` 后提交 `842501d5`，仅整理这两份文档（35 insertions / 35 deletions）。在该提交上再次执行 `vp check`：620 个文件格式正确，452 个受检文件零警告、零 Lint 错误、零 TypeScript 错误；同一 HEAD 上 `pnpm run docs:check`：103 个 Markdown 文件通过。第二次 `git switch --track` 因本地分支已存在而提示失败，不影响已在该分支上完成的检查。

以上仅为格式、Lint、类型及静态文档检查证据，不代表完整 `pnpm run ready`、单元/E2E、真实 NestJS/数据库、机器身份、协议驱动或工业现场安全验收。PR #264 仍只包含 9 份文档变更，没有代码、数据库 Schema/迁移、依赖、锁文件或设备连接变更。

ADR-0075 继续保持 Proposed。A9-01/A9-02 仍需确认第一批设备品牌/型号/固件及可用协议、Gateway 运行 OS 与密钥保护能力、CA/PKI 责任、Gateway 到平台的网络拓扑/接入端点，以及隔离 PoC 环境。输入确认前不安装真实协议库、不创建生产证书/密钥、不新增生产身份 Schema/API、不连接真实 PLC/DCS、不开放设备写入。PR #263 与 PR #264 均保持 Draft，不合并、不发布。

### 2026-12-02 · A9 第一批输入确认与 Docker 模拟实验设计

维护者最初确认：第一批没有真实设备，先使用模拟器；Gateway 目标运行环境为 Docker。当时优先协议尚未确定，因此先形成 Docker 协议模拟实验设计。该初始状态已由后续决策更新：维护者现已选择 OPC UA 作为首个协议，长期目标为多协议网关；当前阶段仍不连接 PLC/DCS。

新增 [ADR-0076](adr/0076-docker-protocol-simulator-lab.md)（Proposed），明确模拟器与 Gateway 客户端分离部署、专用内部网络、默认不发布宿主端口、无 Docker socket/业务凭据挂载、非 root/只读文件系统/最小权限/资源限制目标，以及 OPC UA、Modbus TCP、MQTT 三种独立候选 profile 和统一 Tag/故障/只读验收场景。该 ADR 仅为设计提案，尚未创建 Compose、容器、网络、镜像、驱动或测试证书。

原计划先比较三个协议再选择首个协议；该选择步骤已完成，当前按后续 OPC UA 决策推进。A8 固定 SIMULATION 本机合成链路不等于协议模拟器，不构成生产机器身份、mTLS、授权映射或工业安全证明。

### 2026-12-02 · A9 协议模拟器候选资料初筛

完成公开资料初筛，尚未下载、安装或运行任何镜像：

- OPC UA：umati Sample-Server 基于 open62541，提供 Docker 镜像和多类工业伴随规范示例；其 README 表明客户端只读、写请求被忽略，许可证为 MPL-2.0，但模拟值不保证工艺相关，公开实例含匿名/无安全模式，不作为可信身份测试环境。
- Modbus：PY Modbus Test Suite 基于 pymodbus，提供 Docker Compose、多协议变体和故障注入；许可证与镜像来源尚待核验。
- MQTT：Eclipse Mosquitto 官方 Docker Image 由 Eclipse Foundation 维护，支持 MQTT 5.0/3.1.1/3.1，采用 EPL/EDL；它是 Broker，不是完整设备模拟器，仍需独立确定模拟发布端。
- 多协议：Cowpoke 项目说明支持 Modbus TCP、OPC UA、MQTT/Sparkplug B 等并提供 Docker 镜像，但采用 AGPL-3.0，且同时包含写能力，须单独评估许可证和禁写边界。

详细对比及公开来源见 [ADR-0076](adr/0076-docker-protocol-simulator-lab.md)。目前不选定首个协议、不拉取镜像、不引入依赖。

### 2026-12-02 · A9 首个协议 OPC UA 与多协议网关架构决策

维护者确认首个协议为 OPC UA，主要目标为建立长期可扩展的多协议网关。新增 [ADR-0077](adr/0077-multiprotocol-gateway-adapter-architecture.md)（Proposed），规定协议驱动独立于共享 Core/Runtime，通用运行器统一处理会话、取消、超时、重试、背压和资源回收；协议注册采用显式静态装配，设备地址与 NodeId/寄存器/Topic 映射不进入工程 JSON。现有 `ScheduledGateway` 仍硬编码 SIMULATION 目录与会话，不直接复用为生产运行器。

首个 OPC UA 模拟器采用项目自有确定性只读 Server 作为主测试夹具，SDK 候选为 `node-opcua-server@2.189.0` 和 `node-opcua-client@2.189.0`；上游包清单声明 MIT、Node.js >=22.13.0，目标仓库 Node 24.18.0 满足最低版本。依赖尚未安装或写入 Catalog/Manifest/锁文件，待 Windows pnpm 12.23.0 进行 registry/依赖树审查后再实施。模拟 Server 固定 NodeId、CurrentRead、无 setter，需实际验证 Write 被服务端拒绝。

另审查 umati Sample-Server（open62541）源码：存在 AcceptAll、SecurityPolicy None、匿名访问、证书加载失败回退默认配置，部分 NodeSet AccessLevel=3；因此不作为只读安全/证书认证验收，只保留为后续隔离 Browse/Read 互操作烟测候选。详细证据、版本和阶段边界见 [ADR-0076](adr/0076-docker-protocol-simulator-lab.md)。

本轮仍为文档决策：没有新增依赖、锁文件、Docker Compose、Dockerfile、容器、证书、协议驱动或设备连接。下一步在 Windows 核对并引入固定 SDK 依赖，建立 internal 网络的独立 OPC UA simulator/Gateway Docker 实验环境。

### 2026-12-02 · A9-01 设计验收与 A9-02 首批代码候选

维护者在 PR #266 最新提交 `c20cc764` 完成 Windows Vite+ 622 个格式文件、452 个受检文件零警告/Lint/类型错误，105 份 Markdown 检查通过。经明确同意，PR #266 已 Squash 合入上游 `docs/gateway-trust-design`，提交 `c4febc90`；#263/#264 尚未合入 main，#265 的无网络合成模拟方案仍不进入 OPC UA 路线。ADR-0076/0077 保持 Proposed。

A9-02 已新增独立模拟器固定节点、质量与时间夹具及 7 项原生回归；通过根 Catalog 和模拟器 Manifest 声明两个 2.189.0 SDK 候选依赖。协作环境 npm Registry DNS 失败，尚未完成锁文件解析、传递依赖审查、冻结安装或正式 Vite+，本 Draft 不得合并；源代码夹具局部实测 7/7。下一步完成锁文件和供应链门禁后，在同一开发分支实现独立 Server、真实只读协议探针及 Docker internal 网络。未创建容器/证书/设备连接，不改变正式应用或业务栈。

### 2026-12-02 · A9-02 依赖锁定与本机真实协议候选

维护者使用固定 pnpm 12.23.0 完成 14 工作区真实锁定和安装，供应链策略 755/755，生产依赖审计未发现已知漏洞，夹具 7/7、Vite+ 格式修复及 454 个受检文件零警告错误。已推送真实锁文件 `6d4833f8`，Server/Client 均为 2.189.0。两项弃用依赖为 yuku-core@0.19.0 和 yuku-parser@0.19.0，记录但不擅自升级。依赖扫描不等于许可证全量或生产供应链安全审计。维护者再次明确不再执行手工分支/HEAD 校验，由 Agent 核对。

本批继续在 PR #267 新增独立回环 OPC UA Server、私有 IPC 启停/采样子进程及真实 TCP Client 负向专项候选。协作环境 Node 22.16.0 已完成新增 MJS 语法检查，夹具复验 7/7；实际协议专项因 SDK 未安装 ERR_MODULE_NOT_FOUND 中止，npm Registry DNS 仍失败，未建立真实协议连接。待维护者执行 `pnpm run test:opcua:protocol`。保持 Draft；暂不创建 Docker 容器、生产证书、设备连接或 Gateway 上行。

### 2026-12-03 · A9-02b 回环协议验收通过，A9-03/02 Docker 候选提交

维护者 Windows 实际执行 `pnpm run test:opcua:protocol`：1/1 通过、0 失败、0 跳过，真实独立 Server/Client 连接、Namespace、四节点 Read、八项权限、四次 Write 拒绝、写后数据不变、未知 NodeId、质量循环及子进程正常退出均通过。随后 `vp check --fix`：457 个受检文件零警告/Lint/类型错误；`messages:check` 484 个自有代码/配置文件通过；`docs:check` 105 份 Markdown 通过。NodeOPCUA 的 getter 缺少 minimumSamplingInterval 警告已定位，后续 Server 代码显式设为 1000ms。

下一批代码在 PR #267 同一分支增加协议无关驱动端口提取、固定 OPC UA 只读适配器、本机 Core 会话实验 Runner、独立 Dockerfile/Compose/本机 Docker Desktop 安全执行脚本。新增 `apps/gateway/package.json` 使 node-opcua-client 成为 Gateway 直接依赖，**pnpm-lock.yaml 尚待新增 workspace importer**；Docker Compose 和新 Driver 尚未在 Windows 运行，不能沿用上述旧 HEAD 的 457 文件结果作为新代码通过证据。保持 PR Draft。

### 2026-12-03 · A9-03 OPC UA Gateway 适配器与 Docker 实验候选

本机 OPC UA 真实 Server/Client 专项已由维护者 Windows 在 49b38ae3 通过（1/1）；Vite+ 457 受检文件零警告/Lint/类型错误，中文文案 484 文件、Markdown 105 份通过。此前运行产生的四条 NodeOPCUA W30 警告已定位为 getter 未设置 MinimumSamplingInterval；Server 候选已显式设为 1000ms，待维护者复验警告消失。

继续新增独立协议无关 ReadonlyGatewayDriver 端口、OPC UA 固定端点/NodeId 白名单适配器、共享 GatewayAcquisitionSession 本地 Docker Runner；新增 apps/gateway 工作区 Manifest 直接依赖 node-opcua-client。当前锁文件没有 Gateway importer，需维护者执行 lockfile-only 解析、审阅差异、冻结安装和 deps:check；Windows Vite+ 类型检查及扩展后的真实协议专项待复验。Docker Compose 使用固定 Node 24.18.0 镜像索引摘要、内部网络和两个隔离容器；运行脚本只允许 Windows 本机 Docker Desktop Linux 引擎，失败保留现场，成功清理本实验容器/网络但保留镜像。协作环境未运行 Docker；容器互通尚未验收。Driver 仅输出 SIMULATION 数据，不上行平台，不代表生产机器身份或设备采集。

### 2026-12-03 · A9-03 Docker 首轮运行与证据门禁补强

维护者 Windows 在 HEAD `782a2f34` 完成 Docker 首轮运行：Engine 29.10.1、Compose 5.8.1；镜像构建、internal 网络及两个容器启动、模拟器健康、Gateway 固定 OPC UA 连接、退出码 0 和实验容器/网络回收均成功，未创建持久化卷。日志只有 batchSequence 1/2/3 三批且数据相同；Server 输出 W27，提示 `opcua-simulator` 不在证书 SAN。源码使用真实 OPC UA Driver，SIMULATION 是实验来源标记，不代表合成驱动。首轮不证明 18 次读取或 GOOD/UNCERTAIN/BAD 覆盖。

提交 `98f1a8d3` 已增加 Docker 服务名 SAN 和启动校验。本轮候选再增加 18 次/1100ms 只读采样、72 个 Tag 样本、三种液位质量、源时间递增及清理前容器日志证据门禁；证据失败保留实验现场。新增代码尚待 Windows 复验，PR #267 保持 Draft、Assignee `adui-dev`，不连接真实 PLC/DCS、不开放写入或生产上行。

### 2026-12-03 · A9-03 E-209 回归修正待复验

维护者 Windows 在 HEAD `bd87393b` 运行 Docker Runner 专项为 15/16；质量缺口负向测试只修改 18 批周期数据中的第一处 UNCERTAIN，另外两处仍存在，导致验证器正确进入汇总一致性拒绝，而测试误期待质量覆盖拒绝。同次 `vp check --fix` 格式化完成但遗留两条字符串 `.sort()` 比较器警告。

当前 PR 候选已将测试改为完整替换三处 UNCERTAIN 并断言修改数量，覆盖部分替换仍有效、完整移除应拒绝及汇总非字符串元素应拒绝；Runner/Gateway 的字符串排序改为显式 UTF-16 码元比较器，汇总数组先执行字符串类型校验。该候选尚未在 Windows 复验；16 项 Node 专项、OPC UA 协议、Gateway 类型、Vite+、中文、文档和 Git 检查仍待执行，Docker 实际运行未执行。

### 2026-12-03 · A9-03 Windows Docker OPC UA 验收通过

维护者 Windows 在 PR #267 HEAD `4f23b0ea05eae1766be9b7a02cbf34b67b5974dd` 完成最终增量验收：Docker Runner 16/16、本机真实 OPC UA 协议 1/1、Gateway TypeScript 检查通过；Vite+ 637 个文件格式正确、463 个受检文件零警告/Lint/TypeScript 错误；中文 492 个自有文件、Markdown 105 份及 `git diff --check` 通过。维护者执行 `vp check --fix` 后再次运行正式 `vp check`，零警告/错误。随后提交 `4f23b0ea` 只修改三个代码/测试文件用于格式整理。

Docker Engine 29.10.1 / Compose 5.8.1。运行前状态检查无实验残留；Simulator/Gateway 两镜像构建成功，internal 网络和两个容器启动成功。Gateway 真实连接固定 OPC UA 服务名，完成 18 次只读 Read、72 个 Tag 样本；液位质量覆盖 GOOD/UNCERTAIN/BAD，未知节点及 BAD 样本为 null，SourceTimestamp 递增，最终汇总 PASS。Gateway 与 Simulator 均以退出码 0 正常结束；Runner 核验日志后清理两个容器和网络，保留镜像，无持久化卷。Docker profile SAN 启动检查通过，日志未见 W27 服务名警告。镜像摘要：Simulator `sha256:ba76d6449070686cc49ce6c040d5ab084b4c158bcbae3cf181d3e99bdff67f7f`；Gateway `sha256:10eee737411ffd5f2fb2e7447eca6f6c1ad1c47609eb8eb0499eab5a40e34cc7`。

A9-03 本机非生产 OPC UA Docker 端到端实验按证据关闭。PR #267 继续 Draft、Assignee `adui-dev`，未合并。该实验使用 SecurityPolicy None/匿名，只能证明 internal 隔离网络中的模拟协议读数与资源生命周期，不代表生产证书认证、真实 PLC/DCS、机器身份、mTLS 可信上行或现场准入。下一步按 A9-04 设计通用多协议运行器，再分别推进 Modbus TCP/MQTT PoC。

## 2026-12-03 · A9-04 通用多协议只读运行器候选

以 ADR-0077 为准，A9-04 采用每来源一个 GatewayAcquisitionRunner、固定 GatewayAcquisitionHost 和静态 Adapter Registry。Host 最多管理 16 个来源，并通过并发预算限制同时运行数；来源之间不共享驱动、会话、批次水位或重试预算。Runner 统一管理只读 connect / read / close、完整首快照、连续增量、取消、超时、有限重试、关闭确认、输出背压及失败隔离。

Registry 当前只装配 synthetic 兼容驱动和 OPC UA 固定 local / docker profile。OPC UA Docker 实验入口已改为经 Host / Runner / Registry 执行，并保留 opcua-UUID 会话格式、18 次读取、1100ms 间隔、72 个 Tag 样本及 SIMULATION / OPCUA 输出契约。A8 ScheduledGateway 保留原有外部调用与 SIMULATION 兼容语义。

本阶段仅为代码候选，尚未取得 Windows / Docker 复验。未修改 Core、Runtime、工程 Schema、NestJS、数据库和平台可信上行；未接入真实 PLC/DCS、Modbus TCP 或 MQTT；未开放设备写入。ADR-0077 保持 Proposed。

## 2026-12-03 · A9-04 Windows 首轮复验进展

维护者 Windows 已实测 Gateway 82 项（80 通过、2 跳过、0 失败）、Gateway TypeScript 检查、OPC UA 真实协议 1/1、Docker Runner 静态测试 16/16、中文 498 文件、Markdown 105 份及 Git 差异检查。Docker Engine 29.10.1 / Compose 5.8.1 真实 internal 实验完成 18 次 OPC UA 只读读取、72 个样本、GOOD/UNCERTAIN/BAD 液位质量覆盖、PASS 汇总、两个容器退出码 0 和实验容器/网络清理。Vite+ 仍报告一条 unicorn(no-new-array) 警告，已在 A9-04 分支修复结果数组初始化并增加稠密/顺序断言；修复后最新 HEAD 的零警告复验待执行。历史 Docker 证据不冒充修复后提交的复验。

## 2026-12-03 · A9-04 最新 Windows 复验

5909d499 对应 Windows 工作区已通过 Gateway 80/82（2 项跳过）、Gateway TypeScript、Vite+ 643 格式/469 受检零警告错误、105 份 Markdown 和 Git 差异检查。E-210 关闭。此前 Docker internal 实验 18 次只读读取、72 样本、质量覆盖与资源回收通过；最新数组初始化修复后没有重新运行 Docker，故保留该证据的历史提交边界。

## 2026-12-03 · A9-05 Modbus TCP 只读适配器候选实现

PR #269 的 feat/a9-modbus-tcp-adapter 分支已新增固定 Modbus TCP Driver、Tag 映射、独立 ServerTCP 模拟器、本机真实协议用例、Docker internal 双容器实验及 Gateway Host 意外拒绝隔离。仅允许固定 local/docker profile、Unit ID 1、FC01–FC04；所有 sourceTimestamp 固定 null；FC05/06/15/16/22/23 和其他未授权功能码拒绝。

当前锁文件已有 modbus-serial@8.0.25 importer，但保留 optional serialport 原生依赖图。根 workspace 新增 optional override 后，必须由维护者 Windows 使用 pnpm 12.23.0 重生锁文件并执行 frozen install。Windows Gateway、Vite+、中文/文档、真实本机 TCP 和 Docker internal 18 批/72 样本均尚未取得本轮验收日志。

PR #269 继续保持 Draft、Assignee adui-dev，不合并 PR #268、不修改 main。ADR-0078 保持 Proposed。没有连接真实 PLC/DCS，没有开放设备写入、NestJS 接入、数据库持久化或平台可信上行。

## 2026-12-05 · A9-05 Windows 首轮验收与 E-211 修复

2026-12-05 维护者 Windows 已在 73b5dbb4 工作区使用 pnpm 12.23.0 完成正式锁文件生成、冻结安装及供应链检查；依赖目录检查 16 个清单、57 项 Catalog 通过。安装新增 1 个包、移除 19 个包；两项废弃依赖警告暂不处理。本地锁文件差异未提供，尚待审阅并提交，不能据此认定 serialport 依赖图已全部移除。ready 在共享配置检查器的旧 test:gateway 断言处退出 1，git diff --check 通过；后续质量门禁和 Docker 未执行。

共享配置修复提交 b9cb7b5d 同步 Gateway 测试入口及 Modbus 专项门禁，原业务、协议、依赖及安全边界不变。Node 22.16.0 局部断言探针 17/17 通过，完整 config:check 与 ready 待 Windows 复验；锁文件仍须审阅提交，真实 TCP 与 Docker internal 18 批/72 样本未验收。PR #269 保持 Draft，不合并、不修改 main。

## 2026-12-05 · A9-05 第二轮 Windows 验收与 E-212 修复候选

维护者在 0a577882 通过独立及 ready 内共享配置检查，E-211 旧断言阻塞关闭；ready 在 Vite+ 11 文件格式门禁失败，随后 vp check --fix 完成格式化但有 TS2709、TS2351 和两条类型感知 Lint 警告。已准备固定 modbus-serial@8.0.25 CommonJS default 构造器的 NodeNext 类型修复，以及 Host 回归的原型方法接收者修复；局部等价夹具探针通过，不替代固定工具链复验。依赖、锁文件、Core 采集契约、固定只读功能码及隔离边界不变。正式锁文件与本地格式化差异待审阅提交；真实 TCP、Gateway、完整 ready 与 Docker 18 批/72 样本仍未验收。PR #269 保持 Draft、Assignee adui-dev，不合并，不修改 main。ADR-0078 保持 Proposed。

## 2026-12-05 · A9-05 第三轮 Windows 验收

维护者在 b04c22ae 对应本地工作区通过 Vite+ 658 个格式文件/481 个受检文件零警告错误、Web/Server/Gateway 类型检查，E-212 关闭。随后提交并推送 8db99f21 的格式及正式锁文件更新，远端确认 Gateway/Simulator 均为 modbus-serial@8.0.25，serialport optional override 已写入，原生串口依赖图已移除。Vitest 5.1.1 全量 998/999，唯一失败为既有 NestJS 隔离网关装配与关闭撤销接收测试的 5000ms 超时（E-213）。超时根因尚未定位，保留原测试超时与门禁，先独立复验再执行完整 ready。Gateway、真实 Modbus TCP、Docker internal 18 批/72 样本仍未验收；不进入 A9-06，不开放设备写入或生产上行。PR #269 保持 Draft、Assignee adui-dev，不合并，不修改 main；ADR-0078 保持 Proposed。

## 2026-12-05 · A9-05 第四轮 Windows 验收

bc56e960 已通过 658 个格式文件/481 个受检文件零警告错误，Web/Server/Gateway 类型检查，Vitest 84/84 文件及 999/999，Gateway 85/87（2 个既有平台跳过），Modbus Driver 3/3，OPC UA fixture 7/7 与真实协议 1/1，Modbus fixture 2/2。E-213 原超时阻塞解除但瞬时根因未确定。独立 Modbus 协议测试超时及模拟器启动失败后长期挂起，维护者手动中断（E-214）；完整 ready 及 Docker 未通过验收。修复候选仅调整测试报文、连接与事务超时、资源清理，并增加拒绝与回收断言。保持锁文件、生产代码、固定只读功能码及非生产隔离不变。先复验独立协议，再执行完整质量链与 Docker，暂不进入 A9-06。PR #269 保持 Draft、Assignee adui-dev，未合并；ADR-0078 保持 Proposed。

## 2026-12-05 · A9-05 完成，A9-06a 开始

E-214 验收阻塞关闭；原失败的唯一根因仍未证实。经维护者同意，PR #269 已 Squash 合入 feat/a9-multiprotocol-runner 的 8c069b45f8f4d3473ab0723d268fe840bf51129e，文件树与验收 HEAD 完全一致。#268 仍 Draft，未合并 main，无额外远端 CI 证据。 完整 ready、Modbus 协议 3/3 两轮、999/999 单测、73/73 E2E、真实 Docker 18 批/72 样本及回收通过。A9-06a 按 ADR-0079 声明固定 mqtt@5.17.0 候选；新增独立模拟发布端 Manifest，正式锁文件、冻结安装与供应链审阅待完成。尚无 Broker、发布程序或 MQTT Driver。联合模拟归 A9-06 后续子阶段；A9-07 按 ADR-0077 为生产可信身份及准入，另行授权。 不改变生产安全边界。

## 2026-12-05 · A9-06a 依赖安全审计阻塞与修复候选

维护者 Windows 使用 pnpm 12.23.0 正式生成锁文件，供应链策略检查 889/889，冻结安装成功；新增 32 个包，保留两项既有废弃依赖警告。随后 `pnpm audit --prod` 报告 1 个高危漏洞 GHSA-37g9-w4hg-h9qr（CVE-2026-140009），两条生产路径为 Gateway / MQTT Simulator → mqtt → ws，命令链中断。维护者另行执行 `vp check --fix`，481 个受检文件零警告、Lint、类型错误，将正式锁文件和 REQUIREMENTS 格式化提交并推送至 `4295c7857c6a1abba29773f47e7dce8b8122dca8`。本次日志未证明独立 deps:check、config:check、docs:check 或 git diff --check 已完成。

远端锁文件确认 mqtt@5.17.0 及其他工具链路径解析为 ws@8.22.1。上游 MQTT.js 固定 Manifest 声明 ws 为 ^8.18.3；官方安全公告确认 8.x 修复下限为 8.23.0，ws 8.23.1 已于 2026-11-27 发布并包含后续补丁。根 workspace 新增 `"ws@8": "8.23.1"` 精确覆盖，范围限 8.x，不改变 MQTT Catalog、消费端 Manifest 或其他主版本；不新增审计忽略、不调整发布年龄、信任策略、构建许可。原锁文件保留，必须由维护者使用固定 pnpm 12.23.0 正式重生并审阅所有 ws 路径，确认旧受影响版本不再解析，再执行冻结安装、生产及全量审计、依赖与共享配置、Vite+、文档及 Git 差异门禁。覆盖项待上游安全依赖及锁文件收敛后再评估移除。

当前仅修复候选配置，未执行修复后真实安装、审计或正式 Vite+，E-215 待 Windows 复验；PR #270 保持 Draft、Assignee adui-dev，未授权合并。未实现 Broker、发布端或 Driver，暂不推进 A9-06b；不修改 main、不连接真实 PLC/DCS、不开放设备写入或生产可信上行。

## 2026-12-05 · A9-06a E-215 关闭，E-216 阻塞

维护者 Windows 从 687039c3 快进后，pnpm 12.23.0 正式更新锁文件（23 行新增、22 行删除），供应链策略和冻结安装通过；pnpm -r why ws 显示仅 ws@8.23.1，生产依赖审计未发现已知漏洞。全量审计报告 24 项（1 critical、21 high、1 moderate、1 low），中断后续检查；维护者独立执行 vp check --fix，481 个受检文件零警告、Lint、类型错误，并推送仅含正式锁文件的 3086a75ab87726e30451e843393b2bad97b8a1d5。远端锁文件确认 ws@8.22.1 不再解析，E-215 的原 ws 漏洞关闭；A9-06a 全量门禁未通过，deps:check、config:check、docs:check 和 git diff --check 未取得本轮证据。

E-216：全量审计集中于 cross-spawn@7.0.6（3 项，修复下限 7.1.1）、minimatch@11.0.9（1 项，修复下限 11.0.10）及 tar@7.5.23（20 项，全部修复下限至少 8.0.2）。根 workspace 仅新增 `"cross-spawn@7": "7.1.2"` 与 `"minimatch@11": "11.0.10"` 固定同主版本覆盖，保留 ws 覆盖。cross-spawn 7.1.2 包含 7.1.1 安全修复及 Windows PATH 批处理回归修复，符合 execa 的 ^7.0.6；minimatch 11.0.10 为补丁版本，Nest CLI 原精确 11.0.9 也会受覆盖影响，须实际验证 CLI。正式锁文件保留由固定 pnpm 重生，不降低发布年龄、安装许可、审计或信任策略。

tar 独立阻塞：远端解析链为 prisma@8.0.0-rc.35 → @prisma/compute-sdk@0.43.0 → @vercel/nft@1.11.12 → @mapbox/node-pre-gyp@2.0.3 → tar@7.5.23。已核对固定上游 node-pre-gyp Manifest（tar ^7.4.0）、install.js 的 Node 流 pipe/close/error 和 package.js 的 tar.create 回调；tar 8.1.2 的 CHANGELOG 明确移除 Node 流、回调，改用 Promise 与 Web Stream。已核查 node-pre-gyp 最新稳定 GitHub 发行仍为 2.0.3、其 master 2.0.4-pre.0 仍声明 tar 7，nft 最新 1.11.20 及主分支仍引用 node-pre-gyp 2.x（主分支 Manifest）。因此不得将 tar 7 强制覆盖为 8，不删除必要依赖或伪造安全审计结果。后续独立评审可兼容的上游版本或经过真实安装/归档回归的受控补丁，并验证 Prisma 离线生成、CLI、服务端构建与全量审计；本轮未解决 tar 风险。

E-216 保持开放；两项覆盖仅为候选，未执行修复后实际安装或审计，不推断剩余漏洞数为实测。PR #270 保持 Draft、Assignee adui-dev，暂不进入 A9-06b，不修改 main、数据库、工业写入、真实设备或生产可信上行。

## 2026-12-05 · A9-06a 仅剩 tar 安全阻塞

维护者 Windows 从 b467b62a 快进，pnpm 12.23.0 正式重生锁文件（12 行新增、10 行删除），供应链策略和冻结安装通过。递归依赖路径各仅一个版本：ws 8.23.1、cross-spawn 7.1.2、minimatch 11.0.10、tar 7.5.23；生产审计无已知漏洞。依赖目录 17 个清单/58 项 Catalog、共享配置 11 个消费端、Prisma 离线契约生成（存储指纹不变，databaseAccessed=false）、CLI 4/4、Vite+ 481 个受检文件零警告错误、NestJS 构建、107 份 Markdown、Git 差异均通过。全量审计仍有 tar 20 项（19 high、1 moderate），cross-spawn 与 minimatch 公告不再出现；维护者推送仅含正式锁文件的 490afb4050c920238e4273afe288c67fd78d12ae，远端解析图核对一致。

在未找到兼容 tar 8 的 node-pre-gyp 正式版本时，选择受控临时补丁，而非无条件跨主版本覆盖。固定仅 @mapbox/node-pre-gyp@2.0.3 的 tar 边为 8.1.2（官方 2026-12-03 发行，Node >=22，项目固定 Node 24.18.0），不改变 Prisma、NestJS、MQTT 或数据库依赖版本。根 patchedDependencies 绑定精确 node-pre-gyp 2.0.3，补丁只迁移 lib/install.js、lib/package.js：本地/HTTP/认证 S3 输入流改用 tar 8 input 与 Promise，保留 strip:1、启用严格提取、finally 销毁输入，等待解包完成后回调；本地 file URL 使用 fileURLToPath，支持 Windows 路径及空格；打包移除旧回调参数，等待 tar.create Promise。原 testpackage.js 的 file 形式和 onentry 别名符合 tar 8 文档，保持不变。不修改默认路径安全规则，不启用 preservePaths、构建回退、依赖审计忽略或发布年龄豁免；补丁源代码许可证 BSD-3-Clause，随官方兼容版本到来重新审查并移除。

新增 test:deps:archive，沿实际 Prisma/compute/nft/node-pre-gyp/tar 依赖解析路径核对精确版本，使用临时目录、文本占位 .node 文件（不加载或执行）、本地 file URL 与仅 127.0.0.1 动态端口 HTTP，验证实际 package/install、内容一致、坏归档拒绝与资源回收；子进程仅继承基础环境，不继承代理、数据库或凭据。并入 ready 及共享配置检查。Docker 现有安装阶段均 COPY . .，dockerignore 未排除该补丁，仍须在阶段集成时实际核对过滤安装和镜像构建。

当前补丁基于固定上游 Git Blob 51839cc88eb07eaf57b484f52032f65abe0a50f9 / 5a8a759affc327d8aa3db9bdbe2a19b004e14939 的精确行锚点生成，6 个修改块重建一致；协作容器无法解析 npm Registry 且无固定 pnpm，不声称已应用实际 npm 包补丁、完成真实归档、审计或 Vite+。保留维护者正式锁文件，由 pnpm 12.23.0 重新生成；新版本和补丁必须共同通过实际安装。S3 认证分支及真实原生二进制加载未实测。E-216 待完整安全复验，PR #270 Draft、Assignee adui-dev，暂不进入 A9-06b，不合并、不修改 main、不连接真实设备、不开放设备写入或生产可信上行。

### 2026-12-05 · A9-06a 关闭，A9-06b1 候选

维护者 Windows 正式复验：pnpm 12.23.0 锁文件生成和冻结安装、供应链检查通过，tar 仅 8.1.2，真实归档 2/2（1119.3938ms），生产与全量审计均无已知漏洞；17 个清单、58 项 Catalog、11 个 TSConfig 消费端、513 个中文文案检查文件、Prisma 离线契约生成（未访问数据库、存储指纹不变）、CLI 4/4、Vite+ 482 个受检文件零警告错误、NestJS 构建、107 份 Markdown 和 Git 差异检查通过。验收 HEAD 70e74dfb；维护者授权后 PR #270 Squash 合入多协议开发分支 282aa65f，文件树一致。E-216 在上述证据范围内关闭；S3 认证、真实原生二进制加载、Docker 过滤安装仍未实测。

继续 MQTT：固定六步完整帧，四个实验 Tag，单会话正安全序号，源时间 null；独立发布端 MQTT 5、QoS 1、非 retained、串行等待确认、无自动重连，固定 local/docker profile。Broker 候选使用 Mosquitto 2.1.4-alpine 官方摘要，非 root，双实验角色，固定 secret、tmpfs、禁止匿名及持久化。本批为 A9-06b1 候选，不是 MQTT 真实协议验收。Broker 镜像安全扫描/风险处置、实际启动、MQTT 5 发布订阅、ACL 拒绝和三容器编排均未执行；不接入生产，不修改 main、不连接真实设备、不开放设备写入或可信上行。

协作容器 Node 22.16.0 中，按 Git Blob SHA 逐一核对候选文件后，执行 `node --test apps/mqtt-simulator/test/fixture.cases.mjs`，4/4 通过（18 帧/72 样本、质量/类型/空源时间、非法输入及固定连接配置、Broker 静态权限与 tmpfs 约束）。发布端与入口 `node --check`、Broker 启动脚本 `sh -n` 均通过。容器无固定 pnpm、Vite+、Docker；未实际加载 MQTT.js 或启动 Broker。

### 2026-12-05 · A9-06b1 发布端生命周期修正

维护者 Windows 执行初始 MQTT 模拟帧及静态配置 4/4，配置、中文、文档和 Git 差异检查通过；Vite+ 486 个受检文件、0 错误、1 条 no-unsafe-finally 警告，格式提交为 2f119b25。E-217 仍阻塞零警告验收。现修正内部会话控制流，保留运行、关闭和强制释放各阶段的脱敏诊断，不在 finally 抛出异常；新增发布端生命周期回归 8/8 已在协作容器 Node 22.16.0 通过。固定 MQTT 端点、依赖、Topic、QoS、遥测帧及安全边界不变，未执行真实 MQTT 或 Broker。PR #271 保持 Draft，待维护者零警告复验与明确合并授权。

### 2026-12-05 · A9-06b1 验收完成与 A9-06b2a 镜像审核候选

维护者 Windows 从 2f119b25 快进至 41d74350，MQTT fixture 4/4（75.3783ms）、发布端生命周期 8/8（3083.7367ms，其中关闭挂起门限 3001.9776ms）、共享配置 11 个 TSConfig 消费端、中文文案 520 个文件、Vite+ 488 个受检文件零警告错误、107 份 Markdown 与 Git 差异检查均通过。维护者最终提交 e07a8ad233cbfc9390abc2e6fd0a1c2b09dcef5f，仅发布端测试文件格式变化；按明确授权，PR #271 已 Squash 合入 feat/a9-multiprotocol-runner，提交 4ae4e2ca58ace37adacfe659142c7860ace67fe6，验收与合并文件树一致。E-217 关闭，A9-06b1 静态及替身生命周期验收完成；真实 MQTT、Broker 镜像风险、ACL 与容器尚未验收，PR #268 仍 Draft，main 未修改。

A9-06b2a 先核查 Broker 镜像，不直接启动。保留 Mosquitto 2.1.4-alpine 固定索引 sha256:fa12172a051310efe5bcb7a6a11b77bd5faacb82cbacd7742aa758bf024fd8e4；本批仅 Linux AMD64，目标平台清单 sha256:339bc867f81aff6a22c106563858b2b52612b38e4aa783d8a8e018202168d984。Docker Hub 对该平台页面检索摘要显示 8 项高危、3 项中危提示，尚未取得逐项 CVE 与修复版本，不能替代真实扫描。复用现有 Windows 本机 Docker Desktop 连接预检；新增 docker:mqtt:image:review，先检查引擎架构及固定索引唯一平台摘要，再使用 Docker Scout registry:// 固定平台清单扫描，不设置严重性、仅已修复、忽略基础镜像或漏洞排除参数。扫描器退出 2 表示发现漏洞，其他非零、超时、架构或摘要不符均阻断；退出 0 仅记录扫描器未报告漏洞，不能自动批准启动。真实扫描单独执行，不进入 ready；不主动拉取至本地引擎、不构建、不创建容器或网络，扫描器可能联网读取公开镜像及缓存数据。镜像及锁文件均不改变。

源码核对：Mosquitto v2.1.4 文件 ACL 插件 acl_check.c 对 MOSQ_ACL_SUBSCRIBE/UNSUBSCRIBE 返回成功，真正读写权限另行检查。因此 SUBACK 成功或失败本身都不能证明越权消息未交付；下一步须同时验证授权接收、越权发布拒绝及未授权接收窗口内零交付，禁止客户端任意订阅。若后续要求 Broker 层拒绝订阅过滤器本身，须另评审支持该能力的插件或配置，不能冒称现有 ACL 已实现。上游 LICENSE.txt 标注 EPL-2.0 OR BSD-3-Clause（EPL 2.0 或 EDL 1.0），仍需审阅目标镜像实际 SBOM、第三方组件许可证及漏洞处置。

协作环境 Node 22.16.0 实际执行两份新增 MJS 的 node --check 及 node --test scripts/docker-mqtt-image-review.cases.mjs，8/8、0 失败/取消/跳过（64.536494ms）；本地脚本 Blob 23fb32750b4086d91fdcd84ff6afd43018e1a3ce、b8cbc1760ce0ba74736258431a7688c36e902bb5 与 GitHub 候选一致，原 Dockerfile Blob 12253972cc3ac180773a69bafa510672c77ab79c 一致。仅使用命令返回值替身测试，未执行真实 Docker、Scout、镜像构建、协议通信或 Windows Vite+。本批不修改 Broker 配置、依赖、数据库、工业写入或生产准入。

### 2026-12-05 · A9-06b2a 实测与 A9-06c1 候选

维护者 Windows 在 963738ef 对应格式化工作区实测镜像替身 8/8（72.6313ms）、共享配置 11 个消费端、中文 522 文件、Vite+ 490 个受检文件零警告错误、文档 107 份及 Git 差异检查；Docker Scout v1.28.0 对固定 AMD64 清单报告 22 项（14 high、7 medium、1 unspecified），退出码 2。审核机制验证通过，但镜像安全未通过，禁止启动。

按维护者要求，实验 Broker 与生产 Gateway 安全准入分离，现有镜像和扫描退出码保持不变；无网络驱动开发不再等待第三方镜像漏洞清零。新增接收帧解析及单连接水位门禁，尚未接入 SDK、Registry 或实际 Socket。真实 ACL、许可证、容器及生产准入独立待验收。

长期协议覆盖按 [工业协议接入路线](GATEWAY_PROTOCOL_ROADMAP.md) 规划；Voltrus v0.54.0 仅作功能与架构参考，不复制 AGPL 实现。详见 [镜像风险评审](MQTT_LAB_IMAGE_RISK_REVIEW.md)。PR #272 保持 Draft，不合并 main 或上游 PR #268。

协作容器 Node.js 22.16.0 使用实际模拟发布端 fixture 执行 `node --experimental-strip-types --test apps/gateway/test/mqtt-lab-frame.cases.mjs`：9/9、0 失败/取消/跳过，229.498663ms；新增源码及测试语法检查通过。源码 Blob 2ec3b2fd2960cbe20a864dd279b010e6d0cd87a3、测试 Blob 1e85fabe0f7123a5403c07a613a1537868087138、既有 fixture Blob f45797c63d226f6db8b7670ec8e4957a5be963f3 与远端一致。TypeScript 5.8.3 最小契约类型夹具局部检查通过，不代表正式 Gateway TypeScript 6、Vite+ 或 Windows 全仓检查通过。协作容器无固定 pnpm/Vite+/Docker 且无法直接访问 GitHub 域名；未执行真实 MQTT、正式 docs:check、config:check 或 ready。

### 2026-12-05 · A9-06c2 接收生命周期候选

维护者明确要求暂缓不涉及实际部署的漏洞治理。仅开发测试且不进入生产、不影响开发主机或正式构建的第三方组件保留风险登记、不安排专项修复或重复扫描；现有实验 Broker 22 项仍开放，禁止冒称安全通过或未经授权启动。生产依赖、部署镜像、工业只读权限及可信上行不降低门禁。

A9-06c2 新增 MqttLabReceiveDriver，实现共享 ReadonlyGatewayDriver 生命周期和单次只读传输端口，复用原帧校验。FIFO 上限 4 帧，缓存年龄达到 2000ms、溢出、帧/序号异常、断线、取消或重复就绪立即使实例失效并清空缓存；重复帧不再次交付，连接/读取/关闭各有 3000ms 本地门限，Runner 保留原操作预算。先撤销会话再单次关闭传输，不暴露原始异常或自动重连。未接入 MQTT.js 实际网络、Registry 或生产。

协作 Node.js 22.16.0 实测 `node --experimental-strip-types --test apps/gateway/test/mqtt-lab-receive-driver.cases.mjs` 12/12，0 失败/取消/跳过（9134.15497ms）。源与测试语法检查及 TypeScript 5.8.3 最小采集契约类型夹具严格检查通过；源 Blob 3cdccaeddd025e29dd60dfe54e3bb613990a0f8a、测试 558bb164e187bbcf984aeac0d67fd3c2209d77f7 与远端一致。协作容器无法解析 GitHub/npm DNS，无固定 pnpm/Vite+/Docker；未加载 MQTT.js 或完成正式 Windows 类型、格式、文档、真实 ACL 和全量 ready。

PR #272 保持 Draft、Assignee adui-dev；不合并 PR #268 或 main。

### 2026-12-05 · A9-06c1/c2 Windows 验收及 A9-06c3 候选

维护者 Windows 在 `9caf5e58` 快进后完成 A9-06c1/c2 增量验收：接收帧 9/9、接收驱动 12/12（9135.9512ms），共享配置 11 个 TSConfig 消费端、中文文案 526 个文件、Gateway 类型检查、Vite+ 494 个受检文件零警告/Lint/类型错误、109 份 Markdown 及 Git 差异检查通过；维护者随后提交两份文件纯格式修改 `6555e533d7e86c8e6ea8cbcc27886bc5d588de1b` 并推送，远端 HEAD 已核实。该证据关闭 A9-06c1/c2 的局部增量门禁，不证明真实协议或完整 ready。

A9-06c3 接入固定 mqtt@5.17.0 的命名导出 connect：通过 manualConnect 先注册监听再建立连接，固定 local `127.0.0.1:18883` / docker `mqtt-broker:1883`、临时 UUID 客户端标识、实验身份 `lab-gateway`、独立 43 字节实验口令；Registry 配置仍只接受 protocol/profile，口令由受控调用方另行传入，不接受 URL、Topic、任意凭据路径或额外属性。只订阅 `adui/lab/mqtt/telemetry/v1`，MQTT 5 clean session、零会话保留、QoS 1、RAP=true、RH=2；仅在成功且无旧会话的 CONNACK 后发出订阅，单一 Topic 的 SDK 授权及实际 SUBACK reason code 均为 1 才就绪。订阅确认前合法提前到达的消息仍由既有 FIFO 暂存，原 Topic/QoS/retain、帧及序号门禁继续生效。禁止自动重连、重订阅、离线 QoS 0 队列及 SOCKS 环境代理回退；模拟发布端也显式关闭该代理。接收最大报文 4096 字节、receiveMaximum=4，仍执行 2048 字节应用载荷门禁。断线、错误、意外重连或重复确认使传输失效；关闭先撤销回调，再等待 SDK endAsync(true) 与实际 Node TCP Socket close 双确认，内部关闭门限 2500ms，小于既有驱动 3000ms；失败尝试 destroy 并拒绝确认清理，移除自有监听。SDK 客户端仅存在于内部装配，不提供 Publish 或设备写入。

协作环境 Node.js 22.16.0 在本轮复跑 `node --experimental-strip-types --test apps/gateway/test/mqtt-lab-subscription.cases.mjs`，7/7、0 失败/取消/跳过（2709.001912ms），测试文件 node --check 退出 0；TypeScript 5.8.3 在最小 Node/MQTT 声明与采集类型夹具上对驱动及依赖进行严格 NodeNext 检查退出 0。实际测试的传输源码 Blob `51b70a8f63eb839ef7dc581b84fd792c5e6edc72`、驱动工厂 `7c6a9859a599125afb9abb270641117e53c0d4f5`、测试 `0f2a380d42f0f98c6500bd8b9579c1ffd86d840c` 与远端候选一致。传输测试使用 SDK 事件替身和 Node 原生 Socket 对象，不连接 Broker。新增 Registry 断言和发布端配置断言待维护者实测；协作容器无正式 pnpm/Vite+/Docker，无法解析 GitHub/npm 域名，未执行正式 Gateway 类型检查、完整 ready、真实 MQTT、ACL 或 Docker。

不新增依赖、不修改锁文件、Core、Runner/Host 公共契约、数据库、Broker 镜像及既有 22 项漏洞风险登记。不重复真实镜像扫描，不启用已知风险实验 Broker；A9-06d 真实协议、ACL、固定秘密文件入口及三容器隔离验收仍独立实施，A9-06e 三协议联合采集、A9-07 生产可信身份及准入待后续，不连接真实 PLC/DCS、不开放设备写入及生产上行。PR #272 保持 Draft、Assignee adui-dev，未授权合并。

### 2026-12-05 · A9-06c3 验收与 A9-06d1 采集入口候选

维护者 Windows 从 a7dbedfb 快进后完成 A9-06c3 增量验收：订阅传输 7/7（2636.9781ms）、Adapter Registry 5/5（1587.6726ms）、模拟帧 4/4（74.3742ms）；共享配置 11 个 TSConfig 消费端、中文文案 529 文件、正式 Gateway 类型检查、Vite+ 497 个受检文件零警告/Lint/类型错误、109 份 Markdown 及 Git 差异检查通过。随后六份文件格式化提交 `d58112c057063ff314956f41d764efbd1f3e3625` 已推送，远端 PR #272 HEAD 核对一致。A9-06c3 局部增量门禁通过，真实网络、ACL 和 Docker 尚未验收。

A9-06d1 准备固定实验采集入口：从既有帧解析导出唯一不可变四项 Tag ID；新增 createMqttLabCatalog，布尔运行/报警、数值液位/压力，模拟帧未规定工程物理单位，目录暂保留 null，不推断单位或地址。新增 MqttLabEvidence 验证共享采集契约版本、固定 mqtt-UUID v4 单一会话、批次序列 1–18、首快照与连续增量、每批四项固定顺序和空源时间；首批压力确定六步周期相位，允许中途订阅，随后核对连续相位、运行/报警布尔值、液位 GOOD/UNCERTAIN/BAD 与 BAD/null、压力数值和质量。无效批次永久拒绝，超过 18 批拒绝；最终必须同时满足 18 批/72 样本、三类质量实际覆盖、运行器 COMPLETED、实际交付数匹配、关闭 CLOSED、不隔离、零重试、未被中断才报告 PASS。新 mqtt-lab-main.ts 仅使用固定 docker profile、固定 `/run/secrets/scada_mqtt_gateway_password` 文件和静态 Registry；不接受额外 CLI 参数或用户端点。单来源 Host 复用真实 Runner，推送读取不叠加轮询等待（intervalMs=0）、外层操作 4000ms、取消宽限 500ms、最多 18 批、零重试，保留驱动原缓冲/超时；按实际批次逐条输出 SIMULATION/MQTT JSON，资源未确认则隔离退出，不把凭据或第三方异常写入输出。仅为后续独立实验入口，不接入生产。

协作容器 Node.js 22.16.0 实际运行 `node --experimental-strip-types --test apps/gateway/test/mqtt-lab-evidence.cases.mjs`：8/8、0 失败/取消/跳过（138.263431ms），四份 TypeScript 源与 MJS 测试语法检查退出 0。集成测试使用与基准 Git Blob 一致的真实 Core gateway-acquisition（1d4e02a15c885166884faffca9e99b6f41f7422c）、TagDefinitionCatalog（73789f9c765bd971244e9f5ba947ca2cb61fcb24）、Runner（bc5099b0c596ff7d78bbfc9b1dda767d0b5ec1af）、Host（eb3dd2355b8a2e47b5358bd4f4b17fe7a57e0df5）、接收驱动（3cdccaeddd025e29dd60dfe54e3bb613990a0f8a）及模拟发布 fixture（ac7baa4323b88569bade6acf6c534ad03f000d12），仅替换 MQTT 订阅传输，不伪造 Runner 成功；正常实际交付 18 批、关闭一次，发布缺口仅交付首批、READ_FAILED、关闭一次、零重试。所有候选源码与测试 Git Blob 已与本地测试字节核对一致。TypeScript 5.8.3 严格 NodeNext（含 noUncheckedIndexedAccess 和 exactOptionalPropertyTypes）用实际上述模块及 TagStore/Registry 最小声明夹具局部检查退出 0；不代表正式 Gateway TypeScript 6、Vite+、真实 MQTT.js 或 Docker。

新增 test:mqtt:evidence 纳入 ready 和共享配置门禁；不增加依赖或重生锁文件，不修改 Core/Runner/Host 公共契约、不安排实验镜像漏洞重复扫描或第三方源码修复。当前未新增 Docker 运行编排、未启动 Broker，也未取得真实 ACL；A9-06d2 需准备独立 ACL 与隔离运行验证、外部逐条日志复核及固定镜像启动准入；保留既有 22 项风险登记和未经授权不得启动的门禁。PR #272 维持 Draft、Assignee adui-dev，未合并，不触碰真实 PLC/DCS、生产数据上行、设备写入。

### 2026-12-05 · A9-06d1 验收与 A9-06d2a 候选

维护者 Windows 从 f3df7c7e 快进后完成 A9-06d1 增量验收：采集证据 8/8（136.0903ms）、接收帧 9/9（105.5871ms）、共享配置 11 个 TSConfig 消费端、中文文案 533 文件、正式 Gateway TypeScript 检查、Vite+ 501 个受检文件零警告/Lint/类型错误、109 份 Markdown 和 Git 差异检查通过；第二次 vp check --fix 仍为 501 文件零警告错误。维护者随后提交并推送两份文件的纯格式修改 `6db1765920b6df84afda5fe55bcee5995c34ef72`，远端 PR #272 HEAD 核对一致。A9-06d1 局部增量门禁通过，真实 Broker/ACL/Docker 未验收。

A9-06d2a 新增外部独立日志复核 `scripts/docker-mqtt-evidence.mjs`，以固定发布端六步夹具逐条重新计算 Gateway 输出，不调用 Gateway 内部证据类或信任 PASS。严格接受十八条连续采集和唯一末尾汇总、64KiB 总文本/4096 字节单行、紧凑 JSON（LF/CRLF）、固定外层及字段、同一 mqtt-UUID v4 会话、首快照和连续增量、四项 Tag 全部值/质量/空源时间与确定性相位、72 样本和三类质量、COMPLETED/CLOSED、未隔离及零重试；缺批、额外日志、重复键、错误顺序、虚假汇总拒绝。新增仅位于 MQTT 模拟器的 `acl-probe.mjs`，由受控调用方传入 SDK 工厂和两个不同的固定实验口令，连接固定 docker 端点，独立 UUID、clean session、无重连/重订阅/代理。匿名和错误口令需实际 CONNACK 134/135；授权连接须声明 maximumQoS=1 与 retainAvailable=false；Gateway 固定 Topic 订阅需 QoS 1；发布端固定 Topic 及固定通配过滤器允许 SUBACK 1 或明确 135（不将订阅确认当作读授权）。Gateway 越权发布固定 Topic、发布端越权发布固定拒绝 Topic 均要求关联真实 PUBLISH/PUBACK 消息 ID 与拒绝码 135；授权发布要求 PUBACK 0、Gateway 实际收到唯一随机会话帧且 QoS 1 非 retained，发布端同次保持连接但不收到遥测，正向交付后继续观察 1000ms。断线、错误、缺失实际确认、越权交付、未确认关闭均失败；3000ms 单项门限，SDK 结束与 TCP Socket close 双确认，错误不回显口令或第三方原始异常。探针不向生产驱动暴露 Publish；未新增自动执行网络的脚本。

协作容器 Node.js 22.16.0 实际执行 `node --test scripts/docker-mqtt-evidence.cases.mjs apps/mqtt-simulator/test/acl-probe.cases.mjs`，13/13、0 失败/取消/跳过（5097.470433ms），四份 MJS `node --check` 通过。日志复核 6/6（任意首相位、LF/CRLF、缺批/额外日志、会话/序号、值/类型/质量/源时间/周期、虚假汇总和超限/重复键）；ACL SDK 替身 7/7（两种 SUBACK 策略、认证拒绝报文、错误口令被误接受、无 PUBACK、错消息 ID、越权发布/交付、断线、能力声明、无正向交付真实超时、关闭失败及非法凭据）。使用真实 Node Socket 对象验证关闭/监听回收，但未建立网络连接。实际测试字节与候选 Git Blob 一致：日志复核 b8fde16c495ff145d133757446f84434a8aa098d、日志测试 4732515f8e9c636b765091325c8a64e43e78ce4a、探针 28eaa24cda66fb7e67a8614a22b78c40e21d9800、探针测试 5d1500656b6efc829b752a82fc0f565332af29f1；既有发布 fixture ac7baa4323b88569bade6acf6c534ad03f000d12 与远端一致。

新增 test:mqtt:logs 与 test:mqtt:acl:probe 进入 ready 及共享配置门禁，均不联网。不改生产 Gateway/Core/Runtime/Host、依赖、锁文件、镜像或既有 22 项实验漏洞风险登记，不重复扫描，不启动 Broker。ACL 探针仅为受控调用候选，尚未接入真实 SDK 入口或 Docker 编排；能力声明不等于实际 retained/QoS 2 负向请求拒绝，后者仍待真实实验。后续 A9-06d2b 实现独立隔离容器、固定秘密文件、显式启动准入与证据复核/清理编排，再按风险评审和维护者明确实验启动授权执行真实 MQTT/ACL；A9-06e、A9-07 待后续。协作环境无正式 pnpm/Vite+/Docker、无法解析 GitHub/npm DNS，未执行正式共享配置、中文文案、Vite+ 或文档检查，也未加载真实 SDK、运行 Broker、真实 ACL 或完整 ready。PR #272 保持 Draft、Assignee adui-dev，不合并、不连接现场设备、不开放生产写入或可信上行。

### 2026-12-05 · A9-06d2b 隔离编排候选

上一轮对话中断后核对远端：A9-06d2a 提交 `80182df011601983c0ebcec53f3f1770c7ad0075` 已位于 PR #272，父提交 `6db1765920b6df84afda5fe55bcee5995c34ef72`，15 文件、847 行新增/1 行删除；PR 描述已更新、Assignee adui-dev、Draft，未合并。无需恢复或重复提交；维护者尚未提供该批正式 Windows 验收，保持候选状态。

A9-06d2b 新增 `deploy/docker/Dockerfile.mqtt-lab`，复用仓库现有固定 Node 24.18.0 build/runtime 索引与 pnpm 12.23.0，生产过滤、冻结安装、忽略安装脚本；独立 publisher、acl-probe、gateway 镜像目标，Gateway 目标不复制模拟器源码，不改依赖及锁文件。新增 `compose.mqtt-lab.yaml` 与无口令 `mqtt-lab.env`：固定项目、Linux AMD64、单 internal bridge、无宿主端口/任意卷/Docker Socket/宿主网络/生产环境配置，所有服务仅 profile 显式选择。Broker 与 ACL 探针属于 mqtt-acl 阶段；Broker、发布端、Gateway 属于 mqtt-acquisition 阶段，未来受控 Runner 必须先确认 Broker 就绪、完成 ACL 及退出证据，再开始持续采集，不能同时运行探针与采集。Broker UID/GID 1883，其余 1000，read_only、全部 capability drop、no-new-privileges、init、no restart、固定 pids/CPU/内存/停止预算、noexec/nosuid/nodev tmpfs；Broker /mosquitto/data 与 /mosquitto/log 额外 tmpfs 覆盖基础镜像 VOLUME。两份秘密文件路径由未来受控 Runner 单独提供，Compose 不接收口令环境变量；发布端仅挂发布秘密，Gateway 仅挂网关秘密，Broker 和单次探针需要两份。不得将 Compose file secrets 的 UID/GID/mode 语义推断为 Windows 实际可读性或隔离证据，待运行时 inspect 与权限复核。当前 22 项镜像风险无单次启动批准，候选 Compose 显式覆盖 Broker 入口为中文拒绝并退出 1；不提供 up/run 命令、不创建口令或资源，不修改原镜像 Dockerfile/扫描退出码。后续只能在独立风险准入后变更此入口，不能把 profile 或任意环境变量视为批准。

新增 `apps/mqtt-simulator/src/acl-probe-main.mjs`：加载固定 MQTT.js 命名 connect，仅接受零额外参数与两份固定 secret 文件，通过已有探针执行独立 ACL 验证，成功仅输出单条 SIMULATION/MQTT/aclVerification 紧凑 JSON，失败固定中文且退出非零，不回显第三方异常或口令。扩展 `scripts/docker-mqtt-evidence.mjs` 的 validateMqttAclEvidence，严格校验单条、4KiB 总量、紧凑 JSON/重复键、外层和 13 个固定字段、匿名和错口令 134/135、Gateway SUBACK 1、发布端精确和通配订阅 1/135、两个越权 PUBACK 135、授权 PUBACK 0、1 次授权/0 次越权交付、1000ms 观察、CLOSED；只验证探针证据，不代替网络或运行时隔离实测。

协作容器 Node.js 22.16.0 实际运行 `node --test scripts/docker-mqtt-lab-config.cases.mjs scripts/docker-mqtt-evidence.cases.mjs apps/mqtt-simulator/test/acl-probe.cases.mjs`，22/22、0 失败/取消/跳过（5096.124918ms）：6 项新增编排静态、9 项外部证据（原 6 项 Gateway 日志及新增 3 项 ACL）、7 项原 ACL SDK 替身。4 份新增或修改 MJS 语法检查通过；PyYAML 6.0.3 独立解析实际候选配置、核对四服务、网络、用户和禁止项；本机执行配置所列拒绝入口，实际退出 1，stderr 固定中文、stdout 为空，不执行 Broker。新增/修改 7 个文件的远端 Blob 与本地实际测试文件逐一一致；静态测试读取的既有 Gateway 入口、发布端入口及 .dockerignore 与基准 Blob 80390c48ca0496d9913dfaff1f4f44ac6649e1c9、8be141b8ebe1964015b5a598801f24fdce0d0a19、31111946ef7fbc352e9be3aea64b8ff2a837c907 一致。

新增 test:mqtt:docker:config 纳入 ready 与共享配置门禁，既有 test:mqtt:logs 现包含 9 项。协作环境无固定 pnpm/Vite+/Docker，未执行正式 config:check/messages:check/Vite+/文档检查、Docker Compose config、镜像构建、真实 MQTT.js 加载、真实 ACL、网络和 secret 挂载验证；YAML 解析与 Shell 拒绝探针不能代替 Docker 验收。下一阶段 A9-06d2c 受控本机 Runner、真实 Compose 规范化配置与实际 inspect、秘密生成/回收、分阶段 ACL/采集证据及异常清理；真实启动仍须独立风险准入与明确授权。现有实验 Broker 22 项风险保留，不重复扫描、不自行维护第三方源码、不改变生产准入，不触碰现场设备或生产数据上行。PR #272 维持 Draft、Assignee adui-dev，不合并。

### 2026-12-05 · A9-06d2c1 只读 Docker 预检候选

维护者 Windows 从 `6db17659` 快进至 `15f7f3ff` 后完成 A9-06d2a/b 累计增量验收：外部证据 9/9（85.5053ms）、ACL 探针替身 7/7（5132.8354ms）、编排静态 6/6（74.9519ms），共享配置 11 个 TSConfig 消费端、中文文案 541 个文件、Vite+ 507 个受检文件零警告/Lint/类型错误、109 份 Markdown 及 Git 差异检查全部通过。五文件纯格式提交 `7e133c5218389f01e82a47616e733ad2f1153898` 已推送，远端 PR #272 HEAD 核对一致。关闭 A9-06d2a/b 局部增量门禁；E-218 的正式 Windows 替身回归通过，不代表真实 SDK/ACL 验收。

A9-06d2c1 新增 `scripts/docker-mqtt-lab-preflight.mjs`，复用既有 Windows 本机 Docker Desktop 命名管道及 Linux Engine、Compose V2/V5 连接预检；本阶段仅调用固定架构查询、按 `com.docker.compose.project=adui-scada-mqtt-lab` 标签查询容器（含停止容器）、网络、卷残留和双 profile 的 Compose `config --format json --no-path-resolution --no-env-resolution`。固定项目、文件、env 文件和参数，不使用 shell 拼接，不接受额外 CLI 参数或远程连接。新增 `deploy/docker/mqtt-lab.preflight.env` 仅含两个未创建的秘密文件占位路径，不含口令，不创建任何凭据，不读生产根 .env；现有 MQTT 实验 env 与 Broker 拒绝入口不变。规范化 JSON 限制 128KiB，核对唯一 internal bridge、精确四服务、双阶段 profiles、固定镜像及构建目标、角色秘密文件、非 root、只读根、cap_drop、no-new-privileges、全部 tmpfs 及 CPU/内存/PID/停止预算；要求 Broker 固定拒绝启动入口，拒绝额外字段、任意端口/挂载/特权/执行覆盖，允许明确等价的空网络/默认命令/字节表示。Docker 查询失败、异常、非 AMD64 或项目标签资源残留立即失败，不自动清理、不输出原始 stderr、stdout 或凭据；只输出固定 `PREFLIGHT_PASS` 汇总，同时 `brokerStarted=false`、`startupAdmitted=false`。

协作容器 Node.js 22.16.0 实际执行 `node --test scripts/docker-mqtt-lab-preflight.cases.mjs`：8/8、0 失败/取消/跳过（最终复跑 76.94858ms），两份 MJS node --check 通过；直接传入额外参数实际退出 1，未调用 Docker。测试覆盖固定规范化替身及等价默认表示、未知项目字段/外部网络、端口/挂载/特权/资源限制/构建及执行配置、启动门禁/跨角色秘密、固定五项只读命令、架构/残留早停、查询失败/畸形/超限/脱敏、占位环境文件。另使用 PyYAML 6.0.3 解析与远端一致的实际 Compose YAML（Blob `518f9724a1995bccbc6f7044ad21d561567b983b`），按已核对的上游类型构造规范化模型夹具并通过验证；这不是实际 Docker 输出。最终三份候选 Git Blob 与本地实测字节一致：预检源码 `83e9607389bf45478e985392c49e1fe8d4320bac`、测试 `06b0da3a89c968eb0123b4d1bf348ea53679432c`、环境占位 `46e3773428f8723cea7a9433e082db126134c13b`。

固定版本接口依据：[Compose v5.8.1 config.go](https://github.com/docker/compose/blob/v5.8.1/cmd/compose/config.go)、[compose-go v2.17.0 类型](https://github.com/compose-spec/compose-go/blob/v2.17.0/types/types.go)、[字节序列化](https://github.com/compose-spec/compose-go/blob/v2.17.0/types/bytes.go)、[规范化](https://github.com/compose-spec/compose-go/blob/v2.17.0/loader/normalize.go)。新增 `test:mqtt:docker:preflight` 进入 ready，真实只读 `docker:mqtt:lab:preflight` 不进入 ready。协作环境未安装 Docker、固定 pnpm 或 Vite+，未取得实际 Compose 输出、真实共享配置/中文/文档/Vite+ 检查。预检只证明该时刻的目标模型和项目标签残留查询，不证明容器实际网络隔离、秘密文件权限或不存在未标记同名资源，更不代表启动准入。A9-06d2c2 后续补齐受控运行阶段、实际 inspect、秘密生成/回收及异常清理；真正启动须另行明确风险准入。保留现有 22 项非生产漏洞登记、固定拒绝、生产准入和锁文件，不重复扫描、不构建或启动 Broker，不连接现场设备。PR #272 保持 Draft、Assignee adui-dev，不合并。

### 2026-12-05 · A9-06d2c1 预检失败及 E-219 修复候选

维护者 Windows 从 `7e133c52` 快进至 `88443317`：本机预检 8/8（83.3295ms）、隔离编排 6/6（72.038ms）、共享配置 11 个 TSConfig 消费端、中文文案 543 个文件、109 份 Markdown、Git 差异检查通过；Vite+ 509 个受检文件零错误但三条 typescript(unbound-method) 警告，位置为预检测试中直接传递 fixture.run 的三处。实际 `docker:mqtt:lab:preflight` 到达 mqtt-broker 服务模型校验后报告固定契约不一致并退出 1。格式化提交 `9996af61d59afe51f37d7531edb555a2231bfa3c` 已推送，远端 PR #272 HEAD 核对一致。A9-06d2c1 尚未通过，不以脚本链最终退出码 0 或格式提交说明替代零警告和真实 Docker 证据。

源码复核确认 Docker Compose v5.8.1 使用 compose-go v2.17.0；其 `transform/secrets.go` 的 defaultSecretMount 将短格式 secret 补全为 `{ source, target: "/run/secrets/" + source }`，`transform/defaults.go` 注册该转换，`loader/loader.go` 默认执行 SetDefaultValues。旧预检仅接受 `{ source }`，旧夹具亦缺少明确的默认 target。协作环境以与 9996af61 远端源码一致的旧校验器及基于既有实际 YAML 的规范化夹具复现：四服务加入该默认 target 即首先拒绝 mqtt-broker。该缺陷已确认并与维护者错误吻合，但维护者未提供原始 Compose 模型，不断言它是现场失败的唯一原因。三条未绑定方法警告的原因则由实际 Lint 日志及对象方法声明直接确认。

最小修复：fixtureRunner 的 run 改为闭包箭头函数，保留现有三处调用、五项命令断言及全部旧测试。规范化服务秘密时仅将恰好具有 source 与对应 `/run/secrets/<source>` 默认 target 的对象转换为旧等价表示，之后仍进行完整服务深比较；不接受其他路径、跨角色 source、额外 uid/gid/mode、重复或缺失秘密。新增脱敏差异诊断，列出固定期望字段名，对所有未知键仅报告“额外字段”，不回显未知键名、任何配置值、路径、口令、原始 Docker 输出。未改变 Compose、CLI 参数、Broker 拒绝入口、固定隔离门禁、依赖或锁文件。

协作环境 Node.js 22.16.0：复制维护者格式化后两份远端源码并用 Git Blob SHA 核对完全一致（旧预检 `457f83ff87bc1b91062fc89699d52f24ffd9b6c9`、旧测试 `d02f3520cb83a55cbe86f871fd2a622c932addb5`），旧测试 8/8 通过，独立补全默认 target 的旧校验器复现 mqtt-broker 拒绝；修复后实际执行 `node --test scripts/docker-mqtt-lab-preflight.cases.mjs` 11/11、0 失败/取消/跳过（68.659498ms）。新增三项覆盖四服务明确默认 target 及混合旧表示、十二组非法秘密配置、仅允许固定字段名的诊断。两份 MJS 语法检查通过；基于既有 YAML 规范化夹具再次验证默认目标通过、错误目标拒绝且诊断 secrets；CLI 额外参数实际退出 1，无 stdout、固定中文 stderr。修复后实际测试字节与 Git Blob 一致：源码 `0de921f2df294b5552ed65328519741adbd2e4d4`、测试 `394c7ee1f99d335e9b2bd316fbe5885df7d83097`。无 Docker、正式 pnpm/Vite+，尚未运行真实 Compose 或正式质量链，不能宣告现场故障已关闭。

仍须维护者 Windows 复验 11/11、编排 6/6、正式 Vite+ 零警告零错误及真实只读 Docker 预检。若仍失败，保留脱敏差异字段诊断，不自动放宽契约或启动容器。E-219 保持待复验；实验 Broker 22 项风险登记、固定启动拒绝、生产安全准入不变，不重复扫描、不生成凭据、不连接现场设备。PR #272 保持 Draft、Assignee adui-dev，不合并。

### 2026-12-05 · A9-06d2c2 会话核心候选

维护者 Windows 从 `9996af61` 快进至 `be6c9e76`，MQTT 预检 11/11（81.2527ms）、编排 6/6（73.9537ms）、共享配置 11 个 TSConfig 消费端、中文文案 543 个文件、Vite+ 509 个受检文件零警告/Lint/类型错误、109 份 Markdown 与 Git 差异检查均通过；实际 Docker 只读预检输出 `PREFLIGHT_PASS`、serviceCount=4、residualResources=false、brokerStarted=false、startupAdmitted=false，退出码 0。单文件纯格式提交 `4868ed468b2f3d5f3b193804302e39e372b15e7f` 已推送，远端 PR #272 HEAD 核对一致。E-219 和 A9-06d2c1 关闭；真实预检证明当时实际 Compose 规范化及项目标签资源查询通过，不代表实际容器隔离、Broker 启动许可或协议验收。

A9-06d2c2 新增 `scripts/docker-mqtt-lab-session.mjs`，将未来独立受控 Docker 执行端口的会话顺序固化：独立风险准入、只读预检、一次性秘密文件、仅停止状态的资源准备与隔离核验、Broker 就绪、ACL 探针退出码 0/非 OOM 及外部证据复核、ACL 探针移除且仅 Broker 运行、连续遥测采集、Gateway 与 Publisher 退出码 0/非 OOM、Broker 仍运行及 Gateway 外部逐批证据复核、资源回收与秘密文件回收。预检固定结果不等于准入；准入/预检失败不得创建或清理其他项目资源；资源准备已进入即使部分失败也调用本次资源回收端口。资源回收要求容器/网络/卷均为零，失败仍尝试本次秘密文件回收；阶段错误和回收错误分别以固定中文聚合，不回显原始错误/日志。复用 validateMqttAclEvidence 与 validateMqttGatewayEvidence，不复制协议判定。仅全部证据与清理通过才返回 SESSION_PASS；当前无真实 Docker 执行端口、无启动 CLI，无实际风险授权或真实运行通过声明。执行端口后续必须按实际容器/网络身份、源挂载、隔离、退出、资源归属与期限提供证据，不得只凭任意布尔值或环境变量接通真实启动。

秘密文件租约使用操作系统临时目录的唯一 mkdtemp 子目录，独立随机 32 字节 base64url 口令（43 字节、无换行、不得重复），固定两文件名，wx 独占创建、POSIX mode 0600，只将路径交给执行端口；不写根 .env、不把口令放入 CLI、环境或日志。记录目录和文件 dev/ino 身份，清理前核对身份，逐个 unlink 已创建文件，仅 rmdir 本次空目录；不递归删除未知文件或身份变化的对象，成功回收幂等，异常回收不报告成功。此机制不承诺防御同一用户权限下的恶意并发竞态，也不把 Windows mode 0600 当成 NTFS ACL 证明；真实运行前须核验本机秘密目录位置、权限、Docker Desktop 挂载来源与容器用户可读性。若目录身份无法确认，停止并保留现场，不自动删除。删除文件并非磁盘安全擦除，也不等同于撤销尚未退出的 Broker 内存凭据。

协作容器 Node.js 22.16.0 实际运行 `node --test scripts/docker-mqtt-lab-session.cases.mjs` 最终 10/10、0 失败/取消/跳过（86.780098ms）；两份 MJS node --check 通过。实际创建独立随机秘密文件、POSIX 0700/0600 权限核对、幂等回收、不同租约互不影响、保留未知文件、替换文件身份拒绝及测试临时目录回收通过；流程测试仅使用受控执行端口替身，但直接导入与当前远端一致的外部证据校验器（Blob `aa40647daf8fbfedbf431900c976d08140cdd7cb`）及发布端夹具（Blob `ac7baa4323b88569bade6acf6c534ad03f000d12`），覆盖独立准入/预检早停、部分准备回收、Broker/ACL/探针退出早停、非零退出/OOM/不完整采集拒绝、回收失败以及双重故障脱敏。两份最终源码与本地实测 Git Blob 一致：会话 `468bbc96c932951bde218c1e749e82a6c0deda51`、测试 `ee09d56d5a6b33c23b35e85b3aef253aa931c33d`。本机测试生成的随机秘密仅用于测试，未提交或回显。

新增 `test:mqtt:docker:session` 纳入 ready 和共享配置；本轮无固定 pnpm/Vite+ 或 Docker，尚未执行正式 Vite+、Windows 文件权限与回收、真实运行时 inspect、真实 ACL/采集/容器清理。执行端口的有界命令、取消、实际资源身份核验和 Docker 装配仍待实现；会话核心替身 PASS 不构成真实运行证据。保留现有 Compose Broker 拒绝入口、22 项非生产风险登记及生产准入，不重复扫描、不自行修复第三方 Broker、不连接真实设备。PR #272 保持 Draft、Assignee adui-dev，不合并。

### 2026-12-05 · A9-06d2c2 Docker 运行时身份核验候选

维护者 Windows 在 d96b7e6e 基础上通过会话 10/10、外部日志 9/9、共享配置、中文 545 文件、Markdown 109 份及 Git 差异；Vite+ 511 个受检文件 0 错误、1 条 typescript(no-base-to-string) 警告，随后格式化提交 c9afcb35 已推送。E-220 待零警告复验，不关闭会话质量门禁。

新增内部 Docker 运行时命令层 `scripts/docker-mqtt-lab-runtime.mjs`，基于后续创建阶段提供的独立随机项目名、完整容器/镜像及网络 ID 台账，核对实际 inspect 的角色标签、名称、镜像、环境与命令、固定拒绝入口、非特权只读配置、资源限制、internal bridge 与角色秘密挂载；仅接受固定 Windows 路径或明确的 Desktop 主机挂载表示。命令不显示输出，查询及停止/删除各 30 秒、等待退出 60 秒、日志 64 KiB 上限。等待码和 inspect 退出状态交叉核对；发布端仅在 Gateway 正常退出后停止，ACL 探针正常退出后按 ID 移除。删除前核对归属、删除后按 ID 查询且复查项目标签容器/网络/卷为零；不删除未知对象、卷或镜像。会话核心仍负责协议证据校验和顺序门禁，尚未装配创建阶段或启动入口。

协作 Node.js 22.16.0 实际执行 `node --test scripts/docker-mqtt-lab-runtime.cases.mjs`，12/12、0 失败/取消/跳过（97.196505ms），两份 MJS 语法检查通过。源码 Git Blob f11ad692f8805ae00eead8fe9c42dc0c6acca4b9、测试 e6a755b4681d0f0b2c9c3b91f4117915dd963cab，与协作本地测试文件一致。用例仅模拟 Docker 输出与资源副作用，覆盖准备、归属、镜像、入口、跨角色挂载、额外权限和网络、退出、日志上限、停止、精确回收、残留与命令失败。新增 test:mqtt:docker:runtime 纳入 ready 和共享配置。

本批不调用真实 Docker；未核验固定 pnpm/Vite+、Windows NTFS ACL、Desktop 实际 Mounts/HostConfig 兼容性、镜像构建来源、资源创建台账或超时后 Engine 端状态。独立项目名尚未与现有固定 Compose/预检装配；30/60 秒仅是单次 CLI 期限，不是会话全局取消或 Engine 端终止证明。该模块只接受未来可信创建阶段提供的台账，不能将调用方传入 ID 当作创建归属的证明；不得提供用户输入台账或公开清理入口。现有 Broker 固定拒绝入口、22 项风险登记和生产准入不变，未启动 Broker，不重复扫描、不连接现场设备，PR #272 保持 Draft、Assignee adui-dev，不合并。

### 2026-12-05 · A9-06d2c2 停止态资源准备候选

从远端 `064d3c580f166bbe25ce804596ff783a2744eaf8` 继续，上一批运行时核验和 E-220 候选已提交，Windows 正式复验尚未提供。本批新增内部停止态准备端口，复用只读预检、严格 Compose 规范化及运行时核验，基于随机项目名与本地镜像完整 ID，限制仅停止态创建和本次归属回收。新增 7 项替身回归并实际通过，正式预检扩展、Vite+、真实 Docker 及 NTFS ACL 未验证。不新增第三方依赖、锁文件或公开启动入口；Broker 22 项风险登记及固定拒绝保持，PR #272 保持 Draft，不合并。

### 2026-12-05 · A9-06d2c2 显式停止态实际验收入口

新增 `docker:mqtt:lab:stopped`，必须且仅接受 `--confirm-stopped-only`。复用现有 Windows 本机 Docker 连接、只读预检、停止态资源准备及精确回收；依赖预先存在的四个固定本地镜像，不自动构建、拉取或启动。以两个含非法口令字符且长度不符的固定占位内容复用角色文件租约，不生成真实凭据，不改变原随机口令生成契约。准备失败仍尝试回收本次资源及占位文件；仅准备及两类回收证据均通过才输出 STOPPED_PREPARATION_PASS，brokerStarted 与 startupAdmitted 均为 false。真实命令不进入 ready，替身测试进入 ready；本入口不是协议验收或风险准入。

协作环境 Node.js 22.16.0 实际执行停止态入口替身 5/5、无失败/跳过（71.956101ms），两份新 MJS 语法检查通过，未传确认参数实际退出 1；新入口源码 Git Blob 91cf9c4fc098317fe6be878ebe3136d8328e2584、测试 efa8670a1bd1902628fff8bf901dad6c2f70b888 与本地测试字节一致。新增占位租约用例及改动后的完整会话回归、正式 Vite+、Windows ACL、Docker 实际创建和 inspect 尚未执行。协作容器无 Docker/pnpm，不能将替身结果当作真实隔离或镜像来源证明。保留 Broker 固定拒绝、22 项风险登记及生产准入。PR #272 保持 Draft、不合并。

### 2026-12-05 · A9-06d2c2 Windows 累计回归与 E-221 修复候选

维护者从 c9afcb35 快进至 89a0d36b，实际执行预检 13/13（98.9696ms）、会话 11/11（133.2547ms）、运行时 12/12（83.0189ms）、准备 7/7（85.6877ms）、停止态入口 5/5（67.5659ms）、外部日志 9/9（75.0083ms），累计 57/57、无失败/取消/跳过；共享配置 11 个 TSConfig 消费端、中文 551 文件、109 份 Markdown、Git 差异检查通过。Vite+ 格式化后 699 文件格式正确、517 受检文件零错误但四条 require-array-sort-compare 警告，均在运行时资源集合比较；E-220 原警告消失，关闭 E-220，E-221 待复验。维护者七文件格式提交 a04818299c9d1c5789fbe2adca7f606043fab6e9 已推送并核对远端 HEAD。未提供真实停止态 Docker 执行结果。

最小修复按 UTF-16 码元显式比较本模块六处排序，保留原字典序及集合严格相等门禁；新增逆序枚举与同数量身份漂移拒绝回归。协作 Node 22.16.0 基准文件与远端 Blob 一致，旧测试 12/12；候选两份 MJS 语法通过，运行时 13/13（70.358691ms），最终源码 47970d78754ae0279483f75857ea9ee6379df83c、测试 2273a0c97f95a1d0999902742d70761fae6b5a53 与实测字节一致。仅重跑运行时专项、正式 Vite+、中文/文档/差异检查，确认零警告后方可进入独立停止态 Docker 实验。协作环境无 pnpm、Vite+、Docker；真实停止态、NTFS ACL、镜像来源和独立启动准入未验收。保留固定 Broker 拒绝入口、22 项风险登记及生产准入，不构建或启动容器，不合并 PR #272。

### 2026-12-05 · A9-06d2c2 E-221 关闭与停止态前置条件诊断

维护者 Windows 在 090497b5 实际运行 MQTT 运行时 13/13（88.1915ms），无失败、取消或跳过；Vite+ 699 个文件格式正确、517 个受检文件零警告/Lint/类型错误；中文文案 551 文件、Markdown 109 份、Git 差异检查通过。E-221 关闭。结合上一轮未修改的五组专项，累计功能回归 58 项通过，不重复要求已通过的其他专项。

维护者执行 `docker image ls --filter "reference=adui-scada-mqtt-lab/*:local"` 返回空列表，随后显式停止态验收输出通用失败并退出 1。确认四个本地镜像准备条件尚未满足，不能从通用诊断断言唯一实际失败阶段或资源回收结果。既有脚本不得隐式构建、拉取或启动。补充固定阶段诊断及多项回收故障分别输出：只读预检、占位路径、项目基线、四个固定镜像角色、环境文件、Compose 配置、停止态创建、身份台账、隔离核验；未知阶段、外部 AggregateError、原始 Docker 输出及路径不回显。原创建与清理门禁不变。

协作容器 Node.js 22.16.0 对三份与候选 Git Blob 完全一致的 MJS 执行 node --check，实际停止态入口测试 7/7（66.035669ms），无失败、取消、跳过；新增缺少镜像的真实准备端口替身组合及未知阶段/外部聚合错误脱敏用例。实际用上一批格式化前、断言相同的准备测试 Blob a0da10f639648adb485819d894cfc8be50f37790 对新准备源码回归 7/7（87.626742ms），未使用最新格式化版测试文件；未传确认参数 CLI 实际退出 1、stdout 0 字节。最终准备源码 6f7fceb80b3d27960fe552428c2895a1619cac36、入口 5c2fa1eee98a1630a3b60b8c129ff4a2f63f64f2、入口测试 eb5b473deb5b31ef4f2078076f36dc7f14d57812。协作环境没有固定 pnpm/Vite+ 或 Docker，最新 Windows 正式质量检查与真实停止态仍待复验。

仅在维护者显式操作的本机 Docker Desktop Linux 引擎构建固定 Dockerfile 的四个 linux/amd64 实验镜像：adui-scada-mqtt-lab/broker:local 使用 deploy/docker/Dockerfile.mqtt-broker-lab；其余使用 deploy/docker/Dockerfile.mqtt-lab 的 acl-probe、publisher、gateway 目标。构建上下文为仓库根目录，基础镜像摘要、工具链及冻结安装约束不变；构建可能联网获取基础镜像与依赖，不启动实验服务，不等同镜像来源/安全准入。构建及四镜像检查通过后才单独执行 docker:mqtt:lab:stopped，仍要求 STOPPED_PREPARATION_PASS、brokerStarted=false、startupAdmitted=false、资源和占位文件回收确认。未启动 Broker，22 项风险登记及生产准入不变，PR #272 保持 Draft。

### 2026-12-05 · A9-06d2c2 四镜像构建与停止态回收专项

维护者从 090497b5 快进至 4f334d78，准备和停止态入口各 7/7；首次 vp check 仅有停止态入口格式问题，vp check --fix 后 517 个受检文件零警告错误，纯格式提交 0a8f14a050c16f76fc3da3106f3f4043c0989eca 已推送并核对一致。该 HEAD 再执行准备 7/7（88.047ms）、停止态入口 7/7（75.4538ms）、Vite+ 699 个文件格式正确、517 受检文件零警告/Lint/类型错误、中文 551 文件、Markdown 109 份、Git 差异检查均通过；累计六组不同专项 60 项通过，不重复要求其余已通过专项。

维护者通过本机 Docker Desktop desktop-linux、固定 linux/amd64 Dockerfile 与冻结依赖图实际成功构建四镜像：broker（57.4s，列表 ID f1aaf11dabef）、acl-probe（73.6s，5f70a33b85b9）、publisher（18.9s，4effa00bc662）、gateway（42.2s，8f0752c6625f）。构建日志与本地镜像列表通过；未宣称完整镜像来源认证、风险关闭或启动准入，不要求重新构建或重复扫描。实际 docker:mqtt:lab:stopped --confirm-stopped-only 仅输出停止态资源回收未确认，退出 1；按现有控制流准备与隔离检查未报失败，占位文件回收未报失败，但 Docker 容器/网络/卷和临时环境文件均未取得独立零残留证据。没有原始错误或残留列表，不能断言实际回收失败的唯一原因。

本批修复已确认的诊断及跨随机项目具名残留检查缺口（E-222）：新会话创建前查询实验名称范围内的容器、网络、卷，发现具名资源则停止，不接管或删除前次资源；保留原精确项目标签及名称检查。清理按本次完整 ID 查询结果、身份/停止状态、删除及删除后确认分别记固定阶段和角色；单个失败不阻止其余已知资源回收、独立残留检查和环境文件回收。未知对象保留，禁止强制删除，不使用全局 prune，不输出 Docker 原始输出、任意诊断内容或文件路径。诊断改进不等于真实回收根因修复，待维护者先查询实际残留再复验；有残留不得重跑或盲目清理。

协作 Node.js 22.16.0 对四份最终 Git Blob 完全一致的 MJS 执行 node --check 全部通过，实际 node --test 同时运行准备与停止态入口两份仓库候选测试，18/18（111.139451ms），无失败、取消或跳过；准备 10 项、停止态入口 8 项，新增前次具名残留阻断、角色删除故障与独立残留查询、多项确认故障及固定诊断白名单。最终准备源码 c2f989350510d7ec613bfa0cd4a301b6e4b4a75a、准备测试 351289fcd99f6e43e110015bad28ae4fc8687cc0、停止态入口 b79cdad7120b383f134d695d34650f64a7666442、入口测试 bbb5b2ba43e93963af2b177f9032019c4eec1623。实测使用 Docker 替身和真实本机临时环境文件，非 Windows/Docker 实验。正式 Vite+、实际回收复验、NTFS ACL 和独立启动准入待完成；保留 Broker 固定拒绝、22 项风险登记及生产准入，PR #272 保持 Draft，不合并。

### 2026-12-05 · A9-06d2c2 真实停止态验收通过；Windows NTFS 占位权限候选

维护者从 0a8f14a0 快进至 d9f0ca10，实测准备 10/10（91.5607ms）、停止态入口 8/8（75.7775ms），无失败、取消、跳过；Vite+ 两轮零警告/Lint/类型错误（699 格式文件、517 受检文件），中文文案 551、Markdown 109 份、Git 差异检查通过。维护者随后推送仅格式化两份脚本的 cdaae5c471b6421433b4a11adf9d9e0f61aa2f56，远端 PR #272 HEAD 核对一致。累计六组不同专项 64 项通过。维护者确认本机 desktop-linux 命名管道，实验具名容器、网络、卷残留分别为零；实际执行 docker:mqtt:lab:stopped --confirm-stopped-only 输出 STOPPED_PREPARATION_PASS、serviceCount=4、brokerStarted=false、startupAdmitted=false、resourcesReclaimed=true、placeholdersReclaimed=true，退出码 0。关闭 E-222 的本机停止态验收阻塞；原失败的唯一根因仍未取得，不把停止态 inspect 或文件挂载存在当作实际容器读取、MQTT ACL 或启动准入证据。不重复构建四个已验收构建的本地镜像，不重复扫描既有 22 项非生产风险。

下一批新增独立 Windows NTFS 占位权限入口 docker:mqtt:lab:ntfs，必须且仅接受 --confirm-ntfs-probe，不接触 Docker、不生成真实 MQTT 口令、不进入 ready。候选只对本次新建空临时目录调用系统自带 Windows PowerShell 5.1/.NET 文件系统 ACL API；拒绝非 Windows、非本机固定 NTFS 卷及重解析路径。受保护目录 DACL 仅允许当前用户与 LocalSystem 两个 SID 的 FullControl 及子对象继承；角色文件需继承相同两条规则、所有者为当前用户、无额外 ACE，先核验空文件再写固定无效口令占位内容。保留原独占创建、文件/目录身份核验、逐文件回收和禁止递归删除。固定子进程程序使用绝对系统路径、无 shell、无 Profile、15 秒期限、4 KiB 输出门限；路径仅经标准输入，拒绝原始异常、额外输出、SID 和路径回显。若任一阶段或回收失败，返回非零及固定脱敏阶段诊断。该严格 ACL 方案为本批非生产探针设计，不声称抵御管理员、同一用户或系统权限，不修改现有随机口令租约调用契约；必须先实机验证再接入实际随机凭据路径。仍需单独验证 Docker Desktop 挂载及容器角色读取权限、独立启动风险准入。无 Broker 启动或生产权限变更。

协作 Linux Node.js 22.16.0 实测：恢复 session、evidence、fixture 基准 Blob 与远端一致；三份最终 MJS node --check 通过，新增 test:mqtt:docker:ntfs 共 8/8（71.460558ms），0 失败/取消/跳过，含六项子进程与流程替身回归及两项实际本机临时文件创建/回收回归（空目录先保护、零字节文件先核验、第二角色核验失败回收）。未传确认参数和 Linux 传确认参数分别实际退出 1。最终源码 Blob 82a74d420bc387afb2490d6e72d59b34b529c605、测试 455d3b9595efc898b97c88fbc82e6d5cb4396931、共享租约 2b97ceed79154e4a9162193b6a34c4f9db88ce01 与实测文件完全一致。未运行 Windows PowerShell/NTFS ACL、完整原会话及停止态回归、正式 pnpm/Vite+、真实 Docker；候选不代表实际 NTFS 已验收。新增替身测试命令纳入 ready 与共享配置检查，真实权限入口只允许显式独立执行。PR #272 保持 Draft、不合并。

### 2026-12-05 · A9-06d2c2 Windows NTFS 占位实机通过及真实随机凭据保护候选

维护者从 cdaae5c4 快进至 b888b1bc，实测会话 11/11（132.7184ms）、NTFS 8/8（84.2744ms）、停止态入口 8/8（78.4543ms），无失败、取消或跳过；共享配置 11 个 TSConfig 消费端、中文文案 553 文件、Vite+ 701 个格式文件及 519 个受检文件零警告/Lint/类型错误、Markdown 109 份及 Git 差异检查通过。纯格式提交 1bbe29cd2feca5711cd98a030d9a7f64dc71dbbd 已推送且核对远端一致。累计七组专项 72 项通过。实际 Windows docker:mqtt:lab:ntfs --confirm-ntfs-probe 输出 NTFS_PLACEHOLDER_PASS、directoryProtected=true、roleFilesVerified=2、placeholdersReclaimed=true、dockerAccessVerified=false、brokerStarted=false、startupAdmitted=false，退出码 0。主机占位 ACL 专项关闭；不能推断真实随机口令、容器可读性、MQTT ACL 或启动准入已通过。

本批把已实机验收的 PowerShell ACL 算法与固定子进程保护器原样提取至 scripts/docker-mqtt-lab-ntfs-guard.mjs，既有占位入口保留兼容导出，避免会话模块与顶层异步 CLI 循环依赖。默认 Windows 随机凭据租约强制创建真实 NTFS guard，不降级到 mode 0600；共享租约先保护目录，再独占创建两个零字节文件，逐角色核验及双角色权限汇总完成后重新核验目录和两文件身份/空状态，才生成独立 256 位随机值并通过已打开文件句柄写入。失败时先尝试关闭全部句柄，再按原身份台账逐个回收；任一关闭或回收未确认均不报告成功。不更改 POSIX 0700/0600、固定角色文件名、权限算法、独立准入先于凭据生成、占位内容及 Docker 资源门禁。会话新增第二参数，仅供无真实系统权限的回归注入租约工厂；后续真实运行装配必须使用默认工厂，不接受外部指定租约或跳过 Windows guard。常规测试不自动调用 Windows ACL 子进程。

新增独立 Windows 主机验收 docker:mqtt:lab:secrets --confirm-secret-probe，使用会话默认受保护随机租约，核验两个 43 字符 base64url 凭据格式与不同值并完成回收。只输出固定 NTFS_SECRET_PASS 汇总，不输出凭据、路径、SID 或原始异常；非 Windows 或缺失/额外确认参数拒绝，不接触 Docker、不启动 Broker、不代表启动准入。实际命令不纳入 ready，新增 test:mqtt:docker:secrets 替身回归纳入 ready 和共享配置。

协作 Linux Node.js 22.16.0 实际恢复基准 NTFS guard 来源、会话及相关测试/依赖并核对远端 Git Blob；本次六份修改或新增 MJS node --check 通过，实际运行会话 12、NTFS 8、随机凭据 6、停止态入口 8 项，共 34/34（178.178056ms），无失败、取消或跳过。覆盖双角色零字节及完整权限门禁先于写入、权限不全/汇总失败/意外非空拒绝、实际随机凭据格式/独立性与回收、未准入不创建凭据及凭据失败不操作 Docker、错误聚合脱敏等。实际 Linux 缺确认参数及传确认参数分别退出 1，stdout 均 0 字节。最终源码及测试 Blob：ntfs 6e6336ce3453a87e105271a3c95818746ccf6f13、ntfs-guard da7e33006664f0343825f749a00ad9f6594e0f14、session 846ba5e4b74af2e80be89befdef0cf3381b01271、session.cases c68048d256693193e9e563009e204894585826cc、secrets 01c9dec0eec814e22471b1c1051c3c2ed081c32e、secrets.cases 84270522aca9826e378b21045c0c69f44474b228，与实际测试字节一致。实际 Windows 新随机凭据租约、正式 pnpm/Vite+、实际 Docker 容器读取仍待验收。本次不修改 Compose、镜像、锁文件或 22 项风险登记，不启动 Broker，不合并 PR #272。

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

### 2026-12-05 · 非生产风险接受实机关闭与镜像来源及许可证集中取证

维护者 Windows 从 17cb457a 快进至 a5e8219a 后，准入 8/8（75.0435ms），零失败、取消、跳过；Vite+ 708 个格式文件/526 个受检文件零警告、Lint 或类型错误，109 份 Markdown 及 Git 差异通过。纯格式提交 c70aa60df90f3e8477b83c9bff2940614db70bcc 已推送且核对一致；本批不重复已接受的 22 项历史漏洞修复、CVEs 扫描或风险审批，不重复前序 NTFS 与挂载实机验收。

剩余来源和许可证证据一次集中取证：新增只读 `docker:mqtt:lab:source --confirm-source-evidence`，复用 Windows 本机 Docker Desktop 连接及既有准入身份核查，绑定已接受风险的实际本地 Image ID 与固定上游 Linux AMD64 平台清单。以 Buildx `imagetools inspect --format "{{json .Image}}"` 获取固定清单的公开镜像配置，核对实际本地 rootfs DiffID 完整基础层前缀及恰好三个附加层（与 Dockerfile 三次 COPY 结构一致）；不宣称已核对三层内容或取得签名构建证明。用 Docker Scout `sbom --format spdx --platform linux/amd64 local://<固定 Image ID>` 取得本地软件清单，不执行 cves、不构建、不拉取镜像、不创建或启动容器。输出 SBOM 原始 UTF-8 文本 SHA-256、SPDX 版本、包名/版本及声明和结论许可证，缺失与 NOASSERTION/NONE 不伪造许可证。仅输出受限字段，不输出完整 inspect、环境变量、文件路径或原始异常。固定上游注册表元数据查询需要网络；SBOM 本地镜像 ID 解析和实际 1 MiB 输出上限兼容性待实机。`SOURCE_EVIDENCE_COLLECTED` 退出 0 仅表示取证完成，不是完整构建来源或许可证审阅证明，仍保持 buildProvenanceVerified=false、sbomLicenseReviewed=false、scanPerformed=false、brokerStarted=false、startupAdmitted=false。下一步依据实际层证据、已知构建记录及 SPDX 清单集中评审，并进入受控 Broker 启动及真实 ACL，不为已接受漏洞重新开设专项。

### 2026-12-05 · 来源取证关闭及真实 MQTT 单次隔离会话候选

维护者 Windows 在 50977268 上实际镜像取证专项 4/4、共享配置 11 个 TSConfig 消费端、中文 562 文件、Vite+ 710 个格式文件及 528 个受检文件零警告/Lint/类型错误、109 份 Markdown 与 Git 差异通过；纯格式提交 0771aa88ab2ff03f71ca82404659dfa7f8333ed0 已推送且远端核对一致。真实 `docker:mqtt:lab:source --confirm-source-evidence` 输出 SOURCE_EVIDENCE_COLLECTED、基础层 3/3 一致、额外层 3、SPDX-2.3、53 条软件包记录（名称及版本去重 45）、3 条许可证声明缺失，退出码 0。固定本地镜像仍为 sha256:f1aaf11dabef92f8719302e4fedfff6eb85a497ef98740638f87ddf9e2323b42。取证并非完整签名构建证明；22 项已接受的非生产漏洞保持原决策，不重复扫描、修复或审批。

新增 `docker:mqtt:lab:run --confirm-mqtt-session`，仅 Windows 本机 Docker Desktop，单次明确调用且固定已接受的 Image ID、AMD64 清单；复用原会话核心、实际 NTFS 秘密租约、只读预检及独立随机项目资源准备/运行核验。原 Compose 文件及普通核查继续默认拒绝；新会话仅临时生成固定 Broker entrypoint JSON 覆盖，实际规范化模型除该固定入口外仍完全相等，创建前核对本地镜像 ID，创建后核对容器/网络/挂载/运行用户/资源预算/入口。停止态容器逐个复制三份固定非秘密配置并与本轮已审核仓库 Blob 的 SHA-256 对照，再次核验停止态；任何不一致禁止启动。按确切 ID 依次启动 Broker、固定 IPv4 监听就绪探针、真实 ACL 探针及退出移除、Publisher、Gateway；必须通过原 ACL 证据校验和十八批/72 个样本逐批外部校验；正常停止及精确回收本次资源和凭据，真实会话清理不使用强制移除。未改变镜像、Compose 原文件、依赖、锁文件、生产安全准入，不连接真实设备或开放设备写入。普通只读 admission 仍返回 ADMISSION_BLOCKED，不能用该核查或原 Compose 直接启动；仅此单次显式运行路径可在完成各项前置证据后启动。Ctrl+C 或宿主进程强制终止的实际回收尚未验收，残留需按现有精确资源规则处理，不自动接管或强制清理未知资源。

### 2026-12-05 · A9-06d3 真实 MQTT 联调通过与 A9-06e 联合采集候选

维护者 Windows 在 45d7318b 上实际通过 live 5/5、runtime 16/16、prepare 10/10、preflight 13/13、admission 8/8、session 12/12，共 64/64，零失败、取消、跳过；共享配置 11 个 TSConfig 消费端、中文 564 个文件、Markdown 109 份及 Git 差异通过。Vite+ 712 个格式文件/530 个受检文件零错误，但有一条 typescript(no-useless-default-assignment) 警告。维护者纯格式提交 5ba457db7978cb109353eb219369d4fe7ac18c17 已推送并与远端核对一致。该提交实际执行 `docker:mqtt:lab:run --confirm-mqtt-session`，输出 SESSION_PASS、readCount=18、sampleCount=72、levelQualities=[BAD,GOOD,UNCERTAIN]、resourcesReclaimed=true、secretsReclaimed=true、brokerImageId=sha256:f1aaf11dabef92f8719302e4fedfff6eb85a497ef98740638f87ddf9e2323b42、brokerFilesVerified=3、aclVerified=true、brokerStarted=true、startupAdmitted=true、nonProductionOnly=true，退出码 0。A9-06d3 真实协议专项通过；零警告门禁仍待复验。仅删除 prepare 可选参数冗余 undefined 默认赋值，保留可选 JSDoc，不改变执行行为；E-223 记录复发原因。22 项固定非生产风险接受、生产准入及对外分发边界不变，不重复已通过的 MQTT 实机专项。

A9-06e 首批新增 `multiprotocol-lab.ts`、`multiprotocol-lab-main.ts`，在同一个 GatewayAcquisitionHost 中固定并发 3 个来源（opcua、modbus、mqtt），复用现有只读 Adapter Registry、Tag 目录与共享 Runner。每来源独立会话、固定四个 Tag、18 批，OPC UA/Modbus 轮询间隔 1100ms、操作超时 7000ms，MQTT 推送等待、操作超时 4000ms，取消宽限 500ms，重试次数 0。逐批核验会话前缀/UUID、连续序列、首批快照、Tag 顺序与类型、质量、OPC UA 单调源时间、Modbus 空源时间和数值范围、MQTT 原六步证据。每来源最多保留 18 条、单条最多 4096 字节，全部来源完成并正常关闭后才按来源输出 54 批及三个兼容旧格式的来源汇总，再输出 MULTIPROTOCOL 联合汇总。目标为 54 批、216 个样本、12 个唯一 Tag，三个来源均覆盖三种液位质量，禁止部分成功冒充整体成功。失败保留各来源汇总，未确认资源时隔离进程退出。新增 Linux 容器入口候选固定参数、MQTT 秘密文件及 Docker profile；未接通真实联合启动命令、镜像或 Compose，不改变依赖、锁文件、设备写入或生产准入。下一批再设计受控联合网络、镜像构建、ACL 复用、外部逐批证据复核及联合回收。

### 2026-12-05 · A9-06e1 验收关闭与 A9-06e2 联合隔离编排候选

维护者 Windows 在 77edf4b1 工作区实际完成 MQTT prepare 10/10、Gateway 94 通过/2 个既有 Windows 跳过/0 失败（含三协议装配 8/8）、Core 构建、Gateway TypeScript、共享配置 11 个消费端、中文 567 个文件、Vite+ 715 个格式文件/533 个受检文件零警告/Lint/类型错误、109 份 Markdown 与 Git 差异检查通过。随后纯格式提交 43c14c5a60e73a5903c9fff86e9d68f9e7f6da20 已推送且核对远端一致。关闭 A9-06e1 与 E-223；两项既有 Windows 跳过不计为通过，不重复已经通过的 MQTT 实机、漏洞扫描、NTFS、挂载及 SBOM 取证。

A9-06e2 首批候选新增独立 `adui-scada-multiprotocol-lab` Compose 六服务三 internal bridge：OPC UA/Modbus 模拟器各只接自身网络；Broker、Publisher、ACL 探针只接 MQTT 网络；仅一个联合 Gateway 同时连接三网，固定 IPv4/IPv6 转发配置为 0。六角色均为固定拒绝入口、单一显式 profile、pull_policy=never、无 Compose build、无宿主端口/任意卷/Docker Socket/host network、非 root、read_only、cap_drop ALL、no-new-privileges、init、no restart、固定 tmpfs 及资源预算。Broker 保留 128MiB/0.5 CPU/64 PID 和三处 tmpfs；普通客户端 512MiB/1 CPU/128 PID；联合 Gateway 候选预算 1024MiB/2 CPU/192 PID。两份角色秘密按既有分配，OPC UA/Modbus 不挂载秘密。占位 env 只供 config 解析，不创建秘密。保留原单协议 Compose 不变；仅在原 MQTT 客户端 Dockerfile 末尾追加 `multiprotocol-gateway` 目标，继承 gateway 的固定生产依赖/源码/非 root 层、替换内部实验 CMD。既有明确指定 `--target gateway` 的构建不变；构建须显式指定目标，裸 Dockerfile 默认最后阶段已改变。不重建 Broker、Publisher、ACL 或两个模拟器；不改依赖、锁文件、采集契约或生产门禁。

只读预检 `docker:multiprotocol:lab:preflight --confirm-multiprotocol-preflight` 复用 Windows 本机 Docker Desktop 连接边界及原固定 Broker 身份/22 项接受记录，核验 Linux AMD64、联合项目具名及固定标签的容器/网络/卷空基线、实际 Compose 规范化 JSON（严格字段与已知等价表示）、六个不同本地镜像 ID、平台、非 root 用户、固定入口及角色 CMD（Broker 复用原审核）。返回 MULTIPROTOCOL_PREFLIGHT_PASS 仅表示当前配置及本地镜像身份取证；不代表实际运行时 sysctl/网络隔离、镜像构建来源、单次真实联合运行批准或采集成功。不创建资源、凭据、镜像，不执行 build/pull/up/start，不自动清理，不允许环境变量或参数放开拒绝。镜像标签后续可能变化，真实联合执行端口须重新绑定精确 ID 并复核运行时配置、隔离、ACL、配置字节、退出证据与精确回收；不直接使用普通 Compose 启动。22 项固定非生产风险仍保留，不重复扫描或修复；联合运行仍需独立受控启动，生产与分发准入不变。

## 2026-12-05 · A9-06e2a 实际只读预检通过与 A9-06e2b 停止态候选

维护者 Windows 在 d07ac166 对应工作区完成联合预检 10/10、MQTT 编排 6/6、共享配置 11 个 TSConfig 消费端、中文 570 文件、Vite+ 718 个格式文件/535 个受检文件零警告错误、Markdown 109 份及 Git 差异检查；纯格式提交 d07ac166 已推送。联合 Gateway 镜像实际构建成功，真实只读预检 MULTIPROTOCOL_PREFLIGHT_PASS、六本地镜像、三网络、转发配置禁用、无实验残留、containersCreated=false、brokerStarted=false、startupAdmitted=false，退出码 0。关闭只读预检子阶段，不重复构建或扫描，不把配置核查当作实际网络隔离。

新增 `scripts/docker-multiprotocol-lab-stopped.mjs`：复用既有本机连接、六镜像只读预检、固定拒绝态 Compose 校验、Windows NTFS 占位租约，独立随机项目及路径环境文件，仅执行 `compose create --no-build --pull never --no-recreate`。按完整 ID、角色、名称、镜像、三 internal 网络及角色秘密映射核对实际停止态 inspect；Gateway 核对双栈转发配置，停止态网络 ID 尚未分配时只接受空字符串或本次网络 ID，不等于内核实际隔离生效。部分创建失败仅回收本次已确认归属、从未启动的容器和无连接网络，按 ID 删除前后确认并检查残留、独立回收占位与环境文件；不强制删除、未知资源或运行中容器保留。命令有界，不将 CLI 超时等同于 Engine 操作终止。不修改原 Compose、镜像、依赖、锁文件、22 项风险接受或生产门禁，不启动任何容器。

本轮恢复上次已写入但尚未提交的源码 Blob 4b8cee9c8e3e02081506ac47eb6898715c1c64f3，重新补齐九项 Node 原生替身测试（Blob 917f3f1364cfa58f3d70446547e536912db608c0）及质量入口；测试覆盖确认、规范化路径、六容器三网络台账及真实临时环境文件、预检和残留拒绝、网络/转发/挂载漂移、镜像与运行状态保护、部分创建、回收异常。协作 Linux Node 22.16.0 从远端恢复三份 MJS 并逐份核对 Git Blob（停止态源码 4b8cee9c8e3e02081506ac47eb6898715c1c64f3、测试 917f3f1364cfa58f3d70446547e536912db608c0、预检 63bcfdb59d7718e07eb54ecb316d08cce0041a7e），三份语法检查、九项完整停止态替身回归 9/9（143.352565ms，零失败、取消、跳过）通过；Linux 实际 CLI 带确认参数拒绝、退出 1。正式 Windows Vite+、全仓配置/中文/文档检查及真实 Docker 停止态尚待验收。PR #272 保持 Draft、Assignee adui-dev，不合并。

Windows 增量：同步后执行 `pnpm run test:multiprotocol:docker:stopped && pnpm run config:check && pnpm run messages:check && vp check --fix && vp check && pnpm run docs:check && git diff --check`；预期九项替身通过、零警告零错误。之后确认原六镜像仍在本机、无实验残留，独立执行 `pnpm run docker:multiprotocol:lab:stopped --confirm-multiprotocol-stopped`，预期 MULTIPROTOCOL_STOPPED_PASS、serviceCount=6、networkCount=3、forwardingDisabledInConfig=true、brokerStarted=false、startupAdmitted=false、resourcesReclaimed=true、placeholdersReclaimed=true，退出 0。失败保留固定阶段诊断，禁止自动重试、强制清理或 Compose up。真实三协议运行、ACL 与故障隔离另行验收。

## 2026-12-05 · A9-06e2 验收关闭与 A9-06e3a 联合 ACL 单次实验候选

维护者 Windows 从 d07ac166 快进至 f747fa93：停止态专项 9/9（119.5788ms，零失败、取消、跳过）、共享配置 11 个 TSConfig 消费端、中文 572 文件、Vite+ 720 个格式文件/537 个受检文件零警告/Lint/类型错误、Markdown 109 份及 Git 差异检查通过。纯格式提交 ecd046b9cd17bac407adc9ca7125db9814f818ba 已推送并核实。实际 `docker:multiprotocol:lab:stopped --confirm-multiprotocol-stopped` 输出 MULTIPROTOCOL_STOPPED_PASS、serviceCount=6、networkCount=3、forwardingDisabledInConfig=true、brokerStarted=false、startupAdmitted=false、resourcesReclaimed=true、placeholdersReclaimed=true，退出 0。A9-06e2a/b 关闭；仅实际停止态，不代表运行中的隔离、内核转发或三协议采集验收。

A9-06e3a 候选在已验收的联合准备/隔离/回收内部实现上增加独立 ACL 单次会话，原停止态入口继续固定拒绝；不改变原 Compose、六镜像、依赖、锁文件及 22 项固定 Broker 非生产风险接受。实际入口仅限 Windows 本机 Docker Desktop、精确单次参数 `--confirm-multiprotocol-acl`；重新核查已接受 Broker 镜像 ID、平台清单与联合预检，在生成真实一次性 NTFS 角色秘密前确认准入。独立临时覆盖只允许 Broker 固定入口、ACL 探针固定入口及 CMD；其余四角色仍保持拒绝入口。覆盖模型继续交给原严格规范化校验；仅执行停止态 create，不 build/pull/up；核对三网及六容器的完整身份、网络成员、角色秘密、资源限制、状态和实际镜像入口。复用原 MQTT 三份非秘密 Broker 配置 SHA-256 取证，失败禁止启动。仅按本次确切 ID 启动 Broker，非特权固定监听检查（单次 CLI 30 秒），重新核验资源集合与网络成员；随后仅启动 ACL 探针（等待上限 60 秒），交叉检查退出码、OOM 与外部 ACL 日志（固定拒绝码、授权交付、零越权交付和正常关闭）。探针正常退出、证据通过后精确删除，确认 Broker 为唯一运行角色，再正常停止 Broker、复查退出 0，最终按归属精确回收容器、无连接网络、证据、环境文件和临时秘密。部分失败只停止本次获准尝试启动的两个角色；未知、其他运行中或身份变化对象保留，不强制删除，不自动重试整个会话。CLI 限时不能证明 Engine 端全局取消。成功输出已核验 ACL 汇总及 Broker 退出码；Gateway、OPC UA/Modbus 模拟器和 MQTT 发布端均未启动，不代表运行中的三网隔离及实际 Gateway 转发状态已验证。真实联合采集必须在其自身同一会话内重新通过 ACL，不能复用本次凭据或把此次 ACL 成功当作跨会话启动准入。

协作 Linux Node 22.16.0 使用实际远端固定源码、原 Broker 三份配置（实际哈希验证）和原 MQTT 外部 ACL 校验器执行 `node --test scripts/docker-multiprotocol-lab-stopped.cases.mjs scripts/docker-mqtt-lab-live.cases.mjs`，最终 23/23（173.006745ms），零失败、取消、跳过；联合专项 18 项（保留原九项并新增九项 ACL），既有 MQTT live 五项回归。新增覆盖唯一显式确认、固定入口、仅两角色启动和探针快速退出、准入与镜像漂移、配置哈希失败、运行时串网/未就绪/启动失败、退出码/越权交付拒绝、未知运行角色保护、停止回收失败及 Broker 消失/异常退出拒绝。四份 MJS 语法通过；Linux 实际 ACL CLI 带确认参数拒绝、退出 1（新增正常退出门禁前的 CLI 检查，入口未变）。最终实测 Git Blob：联合内部实现 05bed9332ec272515eff058fb8725f79a931fc0b、联合测试 a0f956ceff08f0e37a287d19d621438dc2b1831a、ACL CLI 3ec79e723497a1aca7b324df974a33ccc99bf5fb、MQTT live c02b13f904e0be86355495073fbf8d3f04c033d4。测试为 Docker 命令和资源副作用替身，实际临时文件和配置哈希验证，不是实际 Broker/ACL 网络。协作环境未执行正式 Windows Vite+、全仓中文/共享配置/文档检查或真实 Docker；本轮实际 ACL 待维护者验收。PR #272 保持 Draft、Assignee adui-dev、不合并。

Windows 增量：同步后执行 `pnpm run test:multiprotocol:docker:stopped && pnpm run test:mqtt:docker:live && pnpm run config:check && pnpm run messages:check && vp check --fix && vp check && pnpm run docs:check && git diff --check`，预期联合 18/18、MQTT live 5/5、Vite+ 零警告错误。随后独立执行 `pnpm run docker:multiprotocol:lab:acl --confirm-multiprotocol-acl`，预期 MULTIPROTOCOL_ACL_PASS、serviceCount=6、networkCount=3、brokerFilesVerified=3、aclVerified=true、aclEvidence（授权交付 1、越权交付 0）、probeRemoved=true、brokerExitCode=0、brokerStarted=true、startupAdmitted=true、acquisitionStarted=false、gatewayStarted=false、forwardingDisabledInConfig=true、runningGatewayForwardingVerified=false、resourcesReclaimed=true、secretsReclaimed=true、nonProductionOnly=true，退出 0。使用先前已构建的六镜像；不重复镜像构建或风险扫描，不直接 Compose up，不自动重试或强制清理。仅在本机新实验资源范围执行，不连接实际设备或生产环境。实际 ACL 通过后再开发同会话完整三协议采集和运行中的 Gateway 转发/故障隔离核验。

## 2026-12-05 · A9-06e3a 实机验收关闭与 A9-06e3b 联合采集候选

维护者 Windows 从 0ae12d68 快进，联合专项 18/18（226.8899ms）、MQTT live 5/5（99.5227ms），无失败、取消或跳过；共享配置 11 个 TSConfig 消费端、中文 573 文件、Vite+ 721 个格式文件及 538 个受检文件零警告/Lint/类型错误、109 份 Markdown 和 Git 差异检查通过。六文件格式提交 58db61199a5acc8180e7e8a9e2dbde0380e4833c 已推送并核实。实际 ACL 单次实验 MULTIPROTOCOL_ACL_PASS：六服务三网络，三份 Broker 文件 SHA-256 一致，匿名及错误口令均拒绝 135，Gateway 订阅、Publisher 订阅及通配符订阅确认均为 1，Gateway 发布及 Publisher 越权主题均拒绝 135，授权发布 0、授权交付 1、越权交付 0、观察 1000ms、CLOSED；探针移除，Broker 退出 0，资源和秘密回收，进程退出 0。订阅确认不等于越权交付，按实际交付证据关闭 A9-06e3a；Gateway 未启动，真实联合采集及运行时转发尚未验证。

A9-06e3b 新增独立 Windows 显式入口 `docker:multiprotocol:lab:run --confirm-multiprotocol-session`；保持原 Compose 默认拒绝、停止态及 ACL 独立入口不变，不改变六镜像、依赖、锁文件及固定 Broker 非生产风险接受。每次真实采集会话必须重新核查六镜像及 Broker 风险身份、建立随机项目及独立 NTFS 秘密、验证固定覆盖、停止态身份隔离及三份 Broker 文件哈希；先启动 Broker 并就绪，再实际 ACL 及探针退出、日志核验、移除。只有同一会话 ACL 门禁通过后，才按固定顺序启动 OPC UA 模拟器、Modbus TCP 模拟器、MQTT 发布端、Gateway。模拟器仅在本容器读取内核监听表核查固定端口，避免发送额外协议报文；运行中复核各角色网络成员及身份，Gateway 非特权只读检查 IPv4/IPv6 转发值均为 0。Gateway 最长等待 180 秒，必须正常退出且无 OOM，再独立核对完整原始日志。三组每组十八批及一个来源汇总，末尾唯一联合汇总，共 58 条紧凑 JSON，严格长度、顺序、字段、固定协议、独立会话及十二 Tag，复用三个既有单协议校验器逐批校验并与全部汇总交叉核对，拒绝重复键、额外日志、丢批、错误计数、非成功状态及不一致证据。随后按发布端、Modbus、OPC UA、Broker 顺序停止并验证正常退出；失败时先尝试回收 Gateway，再处理本次已获准启动的其他角色，不接管未知资源或强制删除，保留原阶段及回收失败诊断。最终成功才输出 MULTIPROTOCOL_SESSION_PASS、三来源/54 批/216 样本/12 Tag/3 会话、运行时转发及网络成员核验、ACL、各退出码、资源及秘密回收。运行时快照并非连续隔离监测或真实跨网络故障注入，A9-06e3c 另行验证。不能连接现场设备或开放生产准入。

协作 Linux Node 22.16.0 已将候选联合运行模块及集成测试还原并核对 Git Blob，分别为 ee41ed647008fd117c1f215ea81b1641dbf54b00、a5a0672eebbf14c80e13b999fcecde9660f51104，两份 node --check 通过。协作环境完整依赖还原受限；原 MQTT live 5 项实际回归通过，但新联合测试因缺少还原的本地单协议模块未完成，不能把 24 项联合生命周期及 8 项独立证据候选测试视为已通过。正式 Windows Vite+、全仓配置/中文/文档及真实 Docker 联合采集均待维护者执行。

Windows 增量：同步后执行 `pnpm run test:multiprotocol:docker:evidence && pnpm run test:multiprotocol:docker:stopped && pnpm run test:mqtt:docker:live && pnpm run config:check && pnpm run messages:check && vp check --fix && vp check && pnpm run docs:check && git diff --check`，预期独立证据 8/8、联合生命周期 24/24、MQTT live 5/5，Vite+ 零警告错误。通过且本机无残留后，独立执行 `pnpm run docker:multiprotocol:lab:run --confirm-multiprotocol-session`，使用之前已构建的六镜像，不重复构建、扫描或单独 ACL 实机验收。该命令必须自行重新完成同会话 ACL；预期 MULTIPROTOCOL_SESSION_PASS、gatewayExitCode=0、brokerExitCode=0、simulatorExitCodes 三个角色均为 0、aclVerified=true、probeRemoved=true、runningGatewayForwardingVerified=true、runningNetworkMembershipVerified=true、acquisitionEvidence.readCount=54、sampleCount=216、tagCount=12、sessionCount=3、resourcesReclaimed=true、secretsReclaimed=true、nonProductionOnly=true、进程退出 0。失败不自动重试、不强制清理、不直接 Compose up。PR #272 保持 Draft、Assignee adui-dev、不合并。

## 2026-12-05 · A9-06e3b 实机日志复核未通过及 E-224 诊断候选

维护者 Windows 从 c26cb9f8 快进：外部联合证据 8/8（122.4038ms）、联合生命周期 24/24（312.7897ms）、原 MQTT live 5/5（101.3451ms），无失败、取消或跳过；共享配置 11 个 TSConfig 消费端、中文 577 文件、Vite+ 725 个格式文件与 542 个受检文件零警告/Lint/类型错误、109 份 Markdown、Git 差异检查通过。纯格式提交 7b608ab46dbce7191b91d452c4268378353381a4 第二次推送成功，远端 HEAD 核对一致。实际 `docker:multiprotocol:lab:run --confirm-multiprotocol-session` 输出“三协议联合采集：联合采集日志复核”，进程退出 1。按当时脚本控制流，同次 ACL、探针移除、模拟器及 Gateway 启动、运行中网络成员和转发快照、Gateway 正常退出证据已经到达通过路径；但没有取得完整外部采集证据或最终成功输出。未报告额外回收故障不等于取得独立成功报告，下一次仍须保留残留门禁。A9-06e3b 未关闭，A9-06e3c 不提前启动。

已确认诊断缺陷：宿主机将 Docker 日志读取、联合校验器拒绝与后置资源快照都归入相同阶段，外层吞掉固定子校验错误，无法区分日志命令失败、额外或缺少日志、JSON 格式、单协议样本、联合汇总或资源漂移。尚无上一次真实日志，不能断言实际根因是第三方 SDK stdout、采样值或 Docker 输出。本轮最小修改仅将日志读取、日志复核、日志后资源复核拆分；联合校验器增加私有错误类型、日志总行数/对象前缀行/空行/其他行分类计数及行号，三协议子错误只传递从固定现有校验器源码审核的精确白名单文本，未知错误统一脱敏；不回显原始日志、实际样本值、未知字段名、命令输出、口令、路径或堆栈。保持原 58 行、54 批、216 样本、12 Tag、3 会话、JSON 紧凑编码、顺序、质量及生命周期严格拒绝；不跳过额外日志、不放宽 ACL、镜像、网络、正常退出及回收门禁，不修改容器镜像或依赖。本轮为诊断修复，不宣告实际采集根因已修复。

协作容器 Linux Node.js 22.16.0：实际还原新联合校验器，git hash-object 确认为 b389786c6138682b7c8f473e8e410811bd3f0780，与候选 Blob 一致，node --check 通过。使用三个单协议验证函数的独立替身实际执行六项临时诊断探针，6/6（114.950646ms），零失败、取消、跳过，覆盖额外/空行、缺行、畸形 JSON 行号、三协议固定错误、未知异常及冒充诊断脱敏、额外字段与错误汇总仍拒绝。该探针不是完整仓库回归，不具备真实协议或 Docker；仓库新增三项外部证据诊断和一项生命周期诊断候选（累计 11 项及 25 项）尚待维护者 Windows 实测。协作容器不能解析 github.com，不能直接克隆完整仓库，无 Docker 和固定 Vite+ 环境。未运行正式质量链、真实联合实验或本轮真实根因复验。

Windows 增量：`git pull --ff-only` 后执行 `pnpm run test:multiprotocol:docker:evidence && pnpm run test:multiprotocol:docker:stopped && pnpm run messages:check && vp check --fix && vp check && pnpm run docs:check && git diff --check`，预期 11/11、25/25 和零警告错误；不重复此前无关已通过专项、不重新构建镜像。无前次残留且质量检查通过后，显式执行同一 `pnpm run docker:multiprotocol:lab:run --confirm-multiprotocol-session`，记录真实退出码。若失败，仅提供脱敏固定阶段诊断与计数，不提交原始日志或凭据；不自动重试、不强制清理、不跳过任何门禁。PR #272 保持 Draft、Assignee adui-dev，不合并。

## 2026-12-05 · A9-06e3b E-224 关闭与 E-225 证据通道隔离候选

维护者 Windows 从 7b608ab4 快进至 67fb32a7 后，外部联合证据 11/11（119.841ms）、联合生命周期 25/25（341.7295ms），均无失败、取消、跳过；中文 577 文件、Vite+ 725 格式文件/542 受检文件零警告及错误、Markdown 109 份、Git 差异检查通过。三文件纯格式提交 e69d9ea8fcf1769c3d4a805da73f1f0f31e65709 已推送且远端核实。再次真实联合采集在日志复核明确拒绝：预期 58 行、实际 59 行、对象前缀 58、空行 0、其他 1；进程退出 1。E-224 脱敏诊断可关闭；尚未解析并独立复核这 58 个对象前缀记录，不能认定三协议已取得完整采样证据。未取得额外一行原始内容，不能确认它具体来自 NodeOPCUA 或其他 SDK。

E-225 候选修复已确认的输出通道设计缺陷：联合 Gateway 原先使用 fd 1 写入结构化证据，同一进程普通 stdout（含第三方诊断及直接写 fd 1）也进入 Docker 证据流，严格行数校验因此存在真实污染路径。本轮仅修改联合镜像 CMD 为固定 `/bin/sh apps/gateway/src/multiprotocol-lab-entry.sh --confirm-multiprotocol-lab`。脚本要求唯一固定确认参数，不接收任意命令或用户输入，按 POSIX 顺序 `3>&1 1>&2` 先将原始容器 stdout 复制为专用证据 fd 3，再将普通 stdout 重定向至 stderr；`exec` 保持进程、退出码和信号传递，不增加常驻监督进程。联合 Gateway 的完整记录写入仅由 fd 1 改为 fd 3，保留全部原有采样、输出及退出语义；其他协议镜像、SDK、依赖、锁文件、原 Compose 和 Broker 22 项固定风险范围不变。预检镜像 Cmd 与实际覆盖入口使用新固定命令，旧直启 Node 的联合 Gateway 镜像拒绝；实际资源快照进一步要求每个容器 Config.Tty=false，防止 stdout/stderr 合流。Docker CLI 官方 logs.go 非 TTY 分流实现（https://github.com/docker/cli/blob/master/cli/command/container/logs.go）与现有宿主 run 的独立 stdout/stderr 管道一致；当前未确认本机 Docker CLI 固定版本实现，必须以新镜像实机验收为准。宿主证据校验器不变，仍要求恰有 58 行、54 批、216 样本、12 Tag、3 会话，不跳过未知行或放宽任何安全、正常退出、回收门禁。

协作 Linux Node.js 22.16.0 实测：固定 shell 启动脚本 Git Blob 56ed74284e5d141a740871bb568c969b05be7d4f 字节一致，`/bin/sh -n` 通过。实际启动同一脚本和模拟 Node 入口，三种非法参数拒绝且无 stdout，58 条模拟结构化记录全部进入独立 stdout，普通 console.log、process.stdout.write、直接写 fd 1、console.error 四种诊断全部进入 stderr，非零退出码 19 保持、SIGTERM 到达 Node 并按夹具退出 23；六项进程场景均通过。该探针不连接协议模拟器、不运行 Docker、不证明真实 SDK 或采样通过。实际还原预检模块，Git Blob 0174b5fe631aa8ac6c6001fd16640803bbf1072c 一致，node --check 通过；独立 Node 局部替身探针 4/4（92.807377ms），验证新固定命令预检通过且仍拒绝启动、旧 Node 入口拒绝、任意或缺失参数拒绝、Compose TTY 漂移拒绝。完整仓库文件还原受限，新增静态入口回归及生命周期 TTY/旧入口回归未在协作环境完整执行，正式 Windows 预检 11 项、生命周期 26 项、外部证据 11 项、Gateway 类型、Vite+ 与真实联合采集待维护者验收。

Windows 增量：同步后执行 `pnpm run test:multiprotocol:docker:preflight && pnpm run test:multiprotocol:docker:stopped && pnpm run test:multiprotocol:docker:evidence && pnpm run typecheck:gateway && pnpm run messages:check && vp check --fix && vp check && pnpm run docs:check && git diff --check`，预期 11/11、26/26、11/11 与零警告错误。本轮必须且仅重新构建联合 Gateway：`docker build --platform linux/amd64 --file deploy/docker/Dockerfile.mqtt-lab --target multiprotocol-gateway --tag adui-scada-multiprotocol-lab/gateway:local .`，确认构建成功，原五个镜像继续复用，不重新扫描或修改 Broker 风险接受。确认无残留后执行原 `pnpm run docker:multiprotocol:lab:run --confirm-multiprotocol-session`，它必须在同一会话重新完成全部 ACL、运行中网络及转发、完整 58 条证据和资源回收。仅 MULTIPROTOCOL_SESSION_PASS、54/216/12/3、各正常退出码及进程退出 0 才关闭 A9-06e3b/E-225；失败保留固定脱敏诊断，不自动重试或强制清理。PR #272 保持 Draft、Assignee adui-dev、不合并。

## 2026-12-07 · A9-06e3b 实机验收关闭与 A9-06e3c1 独立连接故障证据候选

维护者提供的 Windows 验收日志：从 e69d9ea8 快进至 05cf1f2c，联合预检 11/11（90.8019ms）、生命周期 26/26（380.0461ms）、外部证据 11/11（124.3864ms），累计 48/48，零失败、取消、跳过；Gateway TypeScript、中文 577 文件、Vite+ 725 个格式文件与 542 个受检文件零警告/Lint/类型错误、Markdown 109 份、Git 差异检查通过。六文件格式提交 f05fd92e25da7963918bccffe75f422193a42fbe 已推送且远端核实。联合 Gateway 镜像按固定 linux/amd64 目标重新构建，22/22，构建 59.6 秒；镜像构建配置摘要 sha256:52ee6931626c700c9c85e1de66722a1c57aa55fc75b4e3ba605c95dfe3ed9411，原五镜像复用。实际联合采集输出 MULTIPROTOCOL_SESSION_PASS：6 服务、3 网络、3 份 Broker 文件验证、同会话 ACL PASS、授权交付 1、越权交付 0、探针移除、运行态网络成员及双栈转发禁用核验通过。三个来源各 18 批/72 样本，合计 54 批/216 样本/12 Tag/3 会话，三种液位质量 BAD/GOOD/UNCERTAIN，所有来源 COMPLETED/CLOSED、未隔离、零重试；Gateway、Broker 及三模拟角色退出码均为 0，资源与秘密回收成功，非生产限定为 true，命令退出 0。E-225 和 A9-06e3b 按实际证据关闭，额外日志原具体来源仍未知；不以该正常运行证明故障隔离或生产准入。

A9-06e3c1 只实施连接故障证据候选，不接通真实 Docker 故障注入。正常联合采集入口、原 58 行契约、54 批/216 样本、退出码语义、隔离与 ACL 门禁均保持不变。`createMultiprotocolLab().finish` 增加可选内部预期故障来源参数及独立 `faultRecords`，默认不输出部分成功记录；仅当预期固定来源 opcua/modbus/mqtt 在首批前 CONNECT_FAILED 或 CONNECT_TIMEOUT、零批零样本、未接受非法批次、CLOSED、无隔离、零重试、无取消、另两个来源均正常完成 18 批/72 样本、全部结果身份和数量一致时，生成健康来源的两个原格式来源组及唯一 SIMULATION/MULTIPROTOCOL_FAULT 汇总。故障契约版本 1，场景 CONNECT_FAILURE，故障来源必须由调用端独立指定；联合状态保持 FAILED，故障来源为 FAILED，两个健康来源 PASS。共 39 行（36 批、两个来源汇总、一个故障联合汇总）、144 样本、8 个健康 Tag、2 个健康会话；BAD 样本仍属于符合质量契约的采集证据，不称全部 GOOD。错源、无故障、多源故障、取消、读失败、部分批次、异常退出语义、关闭不确认和重试均不得产生专项通过证据。原 `records` 仍仅在正常完整成功时保留，正常 CLI 不读取新增 faultRecords。

宿主 `validateMultiprotocolFaultEvidence(output, expectedFaultSource)` 独立校验固定预期来源、39 行、字节上限、紧凑 JSON 和重复键；健康来源复用原单协议逐批校验、会话前缀/UUID、Tag 隔离和来源汇总核验（从正常校验器提取共用内部函数，保留正常拒绝逻辑），严格对比完整故障汇总、故障状态/代码/零批/零样本/空质量/关闭/隔离/重试。正常和故障校验器相互拒绝对方输出，未知异常按原规则脱敏。不新增真实网络目标、写入能力、凭据、Compose 入口、镜像 CMD 或依赖；当前证据只证明日志内容一致，不证明故障动作或真实进程退出。A9-06e3c2 须再接入固定 Windows 本机故障入口、同会话 ACL、独立故障动作/退出码/网络/资源与秘密回收实机证据；不能将日志中的失败声明当作故障注入完成。采集中途断线和恢复另行开发。

新增仓库回归：Gateway 联合装配原 8 项扩展为 12 项（四项新增），宿主外部证据原 11 项扩展为 16 项（五项新增）；继续使用现有 test:gateway 和 test:multiprotocol:docker:evidence 质量入口，无新依赖。协作 Linux Node 22.16.0 无法解析 github.com、无法克隆完整仓库，无 Docker/Vite+；实际将候选源码的故障生成分支、独立故障复核函数及共享解析/来源复核函数片段还原，FNV-1a 字节校验分别 d84a826f、1d014198、1325d7bb 与候选片段一致，组合局部脚本 node --check 通过，使用真实 node:test 和 node:assert/strict、单协议校验器替身及固定记录夹具实测 5/5（112.145605ms），零失败、取消、跳过。覆盖三个来源与两种连接失败代码、正常与未指定故障输出隔离、拒绝错误阶段/未关闭/重试/虚报批次、来源不匹配/缺行/额外行/重复键、伪造汇总及健康来源序号拒绝。此为片段探针，不是完整仓库 12 项 Gateway 装配、16 项宿主证据或真实 SDK/Docker 测试。候选源 Blob：Gateway 6143dec47f93c0b81dadb896ec5b00b09b305d05，宿主 d8cc7771b89e8f6397a1253a4c090d01ea90a7cd；正式 Windows 定向测试、Gateway 类型检查、Vite+、中文与文档门禁仍待维护者验收。

Windows 增量：同步后执行 `pnpm run build:core && node --test apps/gateway/test/multiprotocol-lab.cases.mjs && pnpm run test:multiprotocol:docker:evidence && pnpm run typecheck:gateway && pnpm run messages:check && vp check --fix && vp check && pnpm run docs:check && git diff --check`，预期 12/12、16/16、零警告错误。此批不重复构建镜像或实际正常采集，不执行故障注入；下批接入实际故障会话时将按最新镜像重新构建并进行联合故障实验。PR #272 保持 Draft，Assignee adui-dev，不合并。

## 2026-12-07 · A9-06e3c1 验收关闭与 A9-06e3c2 连接故障会话候选

维护者 Windows 从 f05fd92e 快进至 622df4e0：Gateway 联合装配 12/12（291.1659ms）、外部证据 16/16（224.5747ms），累计 28/28，零失败、取消、跳过。Core 构建、Gateway 类型、中文 577 文件、Vite+ 725 个格式文件及 542 个受检文件零警告错误、109 份 Markdown、Git 差异通过。七文件格式提交 b9a8a020b95ef10c186dad374e6d372ac743413f 已推送并核实。A9-06e3c1 按增量证据关闭，不代表真实故障注入已通过。

A9-06e3c2 增加独立 Windows 固定确认入口 `docker:multiprotocol:lab:fault`，逐次选择 opcua/modbus/mqtt；不接受任意地址、容器、命令或外部台账。沿用六镜像预检、随机项目、独立 NTFS 凭据、固定风险准入、三份 Broker 配置取证、同会话 ACL、探针移除和运行时隔离。OPC UA/Modbus TCP 启动并核验监听后，在 Gateway 启动前正常停止选定模拟器；MQTT 在 ACL 通过后正常停止已就绪 Broker，发布端保持未启动（退出码 null，不伪报 0）。独立核对本次精确容器 ID、停止/正常退出、无 OOM、后续快照无活动网络成员；不修改网络、权限、现场设备或生产服务。Gateway 镜像默认 CMD 保持正常，故障会话仅覆盖固定确认参数。Gateway 使用既有 fd 3 输出独立 39 行、36 批/144 样本/8 Tag/2 会话，联合状态 FAILED；有完整预期故障证据时退出 1，故障模式其他异常或取消退出 2；正常入口保持 58 行及原退出语义。宿主独立核对退出码、实际停止动作、故障证据、健康来源、运行中双栈转发、退出及资源/秘密回收；仅全部通过才输出 MULTIPROTOCOL_CONNECT_FAULT_PASS、进程退出 0。禁止直接 Compose up、自动重试、拉取或构建、未知资源接管和强制回收。该专项模拟目标服务在建立连接前不可用，不证明采集中途断线、重连恢复或生产准入。

协作环境 Linux Node 22.16.0 无法解析 github.com，不能克隆完整仓库，无 Docker/Vite+。实际还原并核实候选 Shell Git Blob a3661ecc701fa7783d9a6e45c0fdcdb52019e2ee、TypeScript 入口 Git Blob 24df4177bc006b2faec84444d0ec64cb8666055f；`/bin/sh -n`、`node --experimental-strip-types --check` 均通过。Shell 使用模拟 Node 入口，实际验证四个固定参数及三种非法参数、fd 3 日志隔离和退出码 7/7（302.679132ms）；实际候选 TypeScript 入口使用 Host、Lab、Registry、目录及秘密文件读取替身，验证正常 58 行退出 0、三种预期故障各 39 行退出 1、证据不足/隔离/取消退出 2，7/7（1401.31199ms）。E-226 配置断言片段旧缺陷复现与新门禁 4/4（57.688775ms）。局部合计 18/18、零失败、取消、跳过。未运行真实协议、真实凭据、完整仓库生命周期、正式类型检查或 Vite+；新增四项仓库生命周期测试（预计 30 项，涵盖配置漂移、活动网络成员残留等）仍待 Windows 验收。

Windows 增量：同步后执行 `pnpm run build:core && pnpm run test:multiprotocol:docker:preflight && pnpm run test:multiprotocol:docker:stopped && pnpm run test:multiprotocol:docker:evidence && pnpm run typecheck:gateway && pnpm run config:check && pnpm run messages:check && vp check --fix && vp check && pnpm run docs:check && git diff --check`。预期 11/11、30/30、16/16，零警告零错误。仅重新构建联合 Gateway：`docker build --platform linux/amd64 --file deploy/docker/Dockerfile.mqtt-lab --target multiprotocol-gateway --tag adui-scada-multiprotocol-lab/gateway:local .`；确认固定本机 Docker Desktop Linux 上下文和无残留后，分别显式执行 `pnpm run docker:multiprotocol:lab:fault --confirm-multiprotocol-fault-opcua`、`pnpm run docker:multiprotocol:lab:fault --confirm-multiprotocol-fault-modbus`、`pnpm run docker:multiprotocol:lab:fault --confirm-multiprotocol-fault-mqtt`；每次退出 0 且独立 ACL/故障动作/39 行/36/144/8/2/预期 Gateway 退出 1/回收均确认才继续下次。任何失败保留固定脱敏诊断并停止，不自动重试或强制清理。PR #272 保持 Draft、Assignee adui-dev，不合并。

## 2026-12-07 · A9-06e3c2 实机关闭与 A9-06e3c3a 中途读故障证据候选

维护者 Windows 从 b9a8a020 快进至 37bc8299：联合预检 11/11、生命周期 30/30、外部证据 16/16，累计 57/57，零失败、取消、跳过；Core 构建、Gateway 类型、共享配置 11 个 TSConfig 消费端、中文 578 文件、Vite+ 726 个格式文件/543 个受检文件零警告错误、Markdown 109 份、Git 差异检查通过。四文件格式提交 d6e433189d89eed524ade137fc0633393ff68b2b 已推送并核对远端。固定目标联合 Gateway 镜像实际重新构建成功（22/22，59.7 秒），其余镜像复用。OPC UA、Modbus TCP、MQTT 三次连接故障实验分别返回 MULTIPROTOCOL_CONNECT_FAULT_PASS，宿主退出 0、Gateway 退出 1、故障来源 CONNECT_FAILED 且零批，其余两来源各 18 批/72 样本；每次 36 批/144 样本/8 Tag/2 会话，同次 ACL、探针移除、运行时隔离及转发、故障服务正常停止、资源/秘密回收均确认。MQTT 发布端未启动、退出码 null。A9-06e3c2 与 E-226 的正式配置检查待复验项按证据关闭；未独立重跑 E-226 非法配置变体，不将配置正常通过等同于新的负向测试。

A9-06e3c3a 仅实现内部 READ_FAILURE 证据契约，不接通真实故障 CLI、宿主故障动作或新的 Docker 启动权限。Gateway finish 显式选择场景，既有 CONNECT_FAILURE 默认及正常采集契约不变；指定故障来源必须已有一至十七个连续合法实际交付批次、READ_FAILED 或 READ_TIMEOUT、CLOSED、零重试、未隔离、无取消，交付数与前缀一致，另外两来源各完整十八批。独立故障汇总按固定来源顺序输出，保留部分来源的原始批次和独立 FAILED 来源汇总，末尾联合状态 FAILED、faultContractVersion=1、scenario=READ_FAILURE；若前缀为 n 批，总数 36+n 批、144+4n 样本、12 个已观测 Tag、3 个已建立会话、40+n 行（41 至 57）。不将故障来源的历史前缀视为当前健康值。零批、十八批、无故障、错源、重复/非法样本、取消、关闭不确认、多源故障或重试均拒绝专项证据。宿主独立 validateMultiprotocolReadFaultEvidence 由调用端指定来源并复核完整紧凑 JSON、字段、行数、独立 Tag/会话及全量汇总；三个单协议校验器共用原逐批规则，正常公开入口仍严格要求十八批及成功汇总；独立前缀入口仅接受一至十七批而不报告正常完成，OPC UA 源时间、Modbus 值域及 MQTT 六步周期不降级。正常、连接故障和中途读故障契约互相拒绝。

新增四项 Gateway 装配回归（累计 16）和五项宿主联合证据回归（累计 21）。协作 Linux Node.js 22.16.0 无法解析 github.com 或下载完整仓库归档，无固定 pnpm/Vite+、Docker；实际还原候选 Git Tree 3da5654305ca8f769081eb416c9cedcb468fae45 的 Gateway 新故障分支、宿主共享辅助函数和中途读故障校验器，及三协议完整/前缀校验函数片段；字节 FNV-1a 分别 f616e94f、10d36dce、ea5a6b87、58021f0b、92937f53、9581db82，与候选源片段一致。使用 Node 原生 Buffer、isDeepStrictEqual、node:test 与独立结果/批次夹具，复用 MQTT 模拟帧生成片段；宿主固定错误白名单使用空集合替身，未验证具体诊断转发。局部模块 node --check 通过；组合探针实测 15/15（267.776419ms），零失败、取消、跳过，覆盖三来源一至十七批、两种读故障代码、MQTT 六种起始相位、正常与前缀相互拒绝、时间/值域/周期/序号/Tag 异常、关闭/重试/隔离/取消、错源、额外日志、汇总伪造和多源故障。未运行完整仓库 37 项测试、真实 Host/Runner、正式 TypeScript/Vite+、全仓中文和文档检查、真实 Docker；局部探针不证明采集中途真实网络断线。

Windows 增量：同步后执行 `pnpm run build:core && node --test apps/gateway/test/multiprotocol-lab.cases.mjs && pnpm run test:multiprotocol:docker:evidence && pnpm run test:mqtt:logs && pnpm run typecheck:gateway && pnpm run messages:check && vp check --fix && vp check && pnpm run docs:check && git diff --check`；预期 Gateway 16/16、外部证据 21/21，MQTT 原日志专项按现有用例通过，Vite+ 零警告错误。本批不重建镜像、不重跑已通过的 Docker 连接故障。后续 A9-06e3c3b 须以运行中已核验真实批次作为注入前置条件，独立记录故障动作及退出、确认健康来源在故障后继续采集，并完成同会话 ACL、网络隔离及回收；不能以固定睡眠、部分日志或 READ_FAILED 单独证明真实断线。原 Compose、依赖、锁文件、22 项固定非生产 Broker 风险接受、正式生产准入和设备只读边界保持不变。PR #272 保持 Draft、Assignee adui-dev、不合并。

## 2026-12-07 · A9-06e3c3a 验收关闭与 A9-06e3c3b1 运行中时序证据候选

维护者 Windows 从 d6e43318 快进至 ff73ca18：Gateway 联合装配 16/16（184.1727ms）、联合外部证据 21/21（184.1798ms）、MQTT 外部证据 9/9（78.6775ms），累计 46/46，零失败、取消、跳过；Core 构建、Gateway 正式 TypeScript、中文 578 个文件、Vite+ 726 个格式文件及 543 个受检文件零警告/Lint/类型错误、Markdown 109 份和 Git 差异检查通过。两文件纯格式提交 ecce8dc1048c3be368c3d30f12404fc543e0b82f 已推送并核对远端。A9-06e3c3a 正式验收关闭；本轮无真实中途断线实验。

A9-06e3c3b1 新增独立运行中时序证据候选。联合 Gateway 固定 Linux 启动脚本新增三个内部 read-fault 确认参数；正常与连接故障路径保持原 58/39 行及退出语义，默认 CMD、原 Compose 拒绝、Windows 启动入口及生产准入不变。仅 READ_FAILURE 模式将现有已校验来源 emit 包装为等待实时输出的 sink，通过 fd 3 序列化 MULTIPROTOCOL_PROGRESS 记录。写入队列最多四项（三来源各一采样及一个动作标记），全局最多 54 批，每行最多 4096 UTF-8 字节，拒绝取消、重复标记、写入异常、超量及封存后写入。仅在采集运行中接受固定 SIGUSR2，生成唯一 HOST_ACTION_ACK 表示收到宿主动作通知，不等于故障已实际发生；缺少通知或通道失败不得输出完整终态。独立保留原 READ_FAILURE 分组终态（41 至 57 行）；实时加终态最多 111 行，避免跨来源异步写入交错。

宿主 validateMultiprotocolProgressPrefix 在动作前独立复用三个已验收单协议前缀校验器，逐来源必须已确认至少一批且不超过十六批；空日志或未齐返回 ready=false，超窗、错误会话、重复键、额外日志及非法前缀拒绝。validateMultiprotocolReadFaultTimeline 要求动作前快照是最终日志的精确前缀、唯一通知晚于快照、实时记录与最终独立复核的批次逐字一致、健康来源各至少两条标记后连续批次。每个健康来源扣除第一条可能已经在途的读取，只计保守确认的后续 Gateway 读取；不声称所有 MQTT 记录均为标记后由网络新发布的帧，不将故障来源前缀视为健康实时值。动作通知本身不能代替实际停止动作、网络与退出证据。

协作 Linux Node.js 22.16.0 实际恢复并执行四份新/改源码：progress writer Blob b07f20dc82855f1a1799e2deeb73e5a97dad13ce、宿主时序复核 Blob e44aac420b5b2e1cb0831da2d885523ad5e1834a、真实入口 Blob b2724626c54e5ce67081a80a5d596d4f514efd11、固定 Shell Blob 2ed177336c2b9e290cb773244ea27737496edd61；git hash-object 与候选树逐字节一致，两份 TS node --experimental-strip-types --check、MJS node --check、sh -n 通过。新增写入器局部原生测试 5/5（123.442651ms）；宿主时序探针初次 4/5 因测试对象别名，修正独立深拷贝后 5/5（93.446284ms）；真实 Shell/TS 入口配 Host、Lab、Registry、Catalog 与单协议/终态验证替身，真实子进程 SIGUSR2/SIGTERM、fd 3、固定参数、退出码和取消/隔离探针 7/7（4689.935226ms）。三个成功读故障入口替身各 79 行（37 实时批次、1 动作标记、41 终态行），旧正常 58 行和旧连接故障 39 行保持；缺失/重复动作通知、取消、资源隔离和非法参数拒绝。实际局部累计 17/17，零失败、取消、跳过；独立探针不是完整仓库 21 项 Gateway 或 26 项外部证据测试，宿主探针依赖既有协议与终态校验器替身，真实 Host/Runner、固定 TypeScript 6/Vite+、全仓中文/文档及 Docker 未执行。临时无效凭据文件已回收；未连接协议网络或真实设备。

Windows 增量：同步后执行 `pnpm run build:core && node --test apps/gateway/test/multiprotocol-lab.cases.mjs && pnpm run test:multiprotocol:docker:evidence && pnpm run test:multiprotocol:docker:preflight && pnpm run typecheck:gateway && pnpm run messages:check && vp check --fix && vp check && pnpm run docs:check && git diff --check`。预期 Gateway 21/21、外部证据 26/26、预检 11/11，累计 58/58，Vite+ 零警告错误；本批无须重建镜像或运行真实故障专项。A9-06e3c3b2 待将时序复核接入固定 Windows 宿主真实停止动作：同会话 ACL、运行中身份/隔离确认、完整日志快照、指定精确容器停止、独立实际退出/网络证据、单次动作通知、最终时序与退出码复核及回收。必须限定操作期限，错过窗口失败即停、不自动重试；MQTT Broker 中途停止后发布端的实际断线及退出语义须独立验证，不预设其正常退出。禁止仅凭 SIGUSR2、固定等待或 READ_FAILED 判定真实故障成功。保持既有生产准入、22 项固定非生产 Broker 风险接受、只读设备边界、依赖及锁文件；PR #272 保持 Draft、Assignee adui-dev，不合并。

## 2026-12-07 · A9-06e3c3b1 验收关闭与 A9-06e3c3b2 真实中途故障编排候选

维护者 Windows 从 ecce8dc1 快进至 e14a4e94：Gateway 联合装配 21/21（180.5267ms）、联合外部证据 26/26（194.2821ms）、联合预检 11/11（82.7411ms），累计 58/58，零失败、取消、跳过；Core 构建、Gateway 正式 TypeScript、中文 580 个文件、Vite+ 728 个格式文件及 545 个受检文件零警告/Lint/类型错误、Markdown 109 份及 Git 差异检查通过。三文件纯格式提交 fa9ff5b0695edfb3a3c119cc6c6ca534d659d858 已推送并核对远端。A9-06e3c3b1 与 E-227 按实际增量证据关闭，不代表真实中途断线已通过。

A9-06e3c3b2 新增独立 Windows 固定入口 `docker:multiprotocol:lab:read-fault`，只接受三个 `--confirm-multiprotocol-read-fault-` 固定来源参数，不接受任意容器、命令、地址或外部台账，不进入 ready。复用既有 Windows 本机 Docker Desktop Linux 命名管道、固定六镜像与 Broker 22 项非生产风险接受、随机项目/独立秘密、同会话 ACL、探针移除、停止态及运行态容器网络/转发核验，三模拟角色全部启动。仅中途故障的固定覆盖切换 Gateway 内部 read-fault 参数，原正常/连接故障入口、Compose 默认拒绝、镜像默认 CMD、依赖和锁文件保持不变。宿主通过专用 stdout `container logs` 累积采样快照，单调时钟最多等待 12 秒、每次查询不超过 3 秒、200ms 轮询仅用于等待证据；不是固定睡眠注入。每次快照必须完整行并严格追加，复用三来源前缀校验；三来源均至少一批且各不超过十六批后复核当前精确角色身份及运行状态，再读取新完整前缀，未就绪、日志漂移或错过窗口均失败。

唯一真实故障动作：只对本次台账内指定模拟器或 Broker 精确 ID 执行 `container stop --time 10`，外部命令上限 15 秒；独立 inspect 核验退出 0、无 OOM、原隔离网络无该活动成员；再次核对 Gateway 仍运行，再对本次精确 Gateway ID 发送一次 SIGUSR2（仅动作通知，不将其单独作为故障证据）。MQTT 场景发布端必须在动作前运行，未被宿主主动停止而在通知后通过 wait/inspect 观测到退出 1、无 OOM、退出网络、专用 stderr 固定失败诊断；stdout 为空，诊断不回显。该固定诊断与时序证明同会话异常退出，不单独证明 SDK 内部唯一根因或发布端精确断线时刻。OPC UA/Modbus TCP 场景发布端正常收尾退出 0。Gateway wait/inspect 退出 1、无 OOM，运行态与终态资源核验通过，复用原中途读故障时序校验（动作前快照严格一致、唯一通知、真实前缀和独立终态逐批一致、健康来源各至少两条通知后连续批次并扣除第一条可能在途读取），才报告 MULTIPROTOCOL_READ_FAULT_PASS、宿主退出 0。故障来源 n=1～17 批、两健康来源各 18 批，总批次 36+n、样本 144+4n、12 个已观测 Tag、3 个已建立会话；终态 40+n 行，实时与通知叠加后总日志 77+2n 行（79～111）。不将故障来源历史样本视为当前正常值；不证明 MQTT 每条通知后读取均为新发布帧。任何失败不自动重试、不接管未知资源、不强制删除，沿原受控清理先处理 Gateway，再独立回收已获准启动的角色、网络与秘密，并保留固定脱敏阶段诊断。

协作 Linux Node.js 22.16.0 无 Docker、固定 pnpm/Vite+，github.com DNS 解析失败，raw 文件下载也不可用。实际 `node --check` 及本地真实故障动作模块 `scripts/docker-multiprotocol-fault-action.mjs`（Git Blob 8769612255ddf367d359cd094b74b5bc14b38837 与候选完全一致）配独立命令、身份、前缀、网络替身执行 10/10（12714.431854ms，真实 12 秒前缀超时）；候选宿主动作接线及原 Docker Runner 修正片段逐字节 FNV-1a d2144e5d、1b452167 一致，局部 Node 4/4（87.541219ms），其中实际 spawnSync 调用临时假 Docker 子进程验证 stdout/stderr 独立返回，未启动 Docker；新增共享配置两个独立断言配配置夹具 3/3（101.47338ms），覆盖正常、缺失/错误入口及真实实验误入 ready。实际局部累计 17/17、零失败取消跳过。新增六项正式生命周期候选（累计 36），既有 OPC UA Runner 静态回归补充 stderr 断言。完整仓库生命周期、正式 Vite+ / 中文 / 文档检查、真实 Docker 及信号转发仍待维护者 Windows 验收。局部动作与接线探针使用替身，不证明真实协议、Docker 或真实工业安全；E-228 记录候选阶段发现原 Runner 捕获但丢弃 stderr 并修正。

Windows 增量：同步后执行 `pnpm run test:multiprotocol:docker:stopped && pnpm run test:multiprotocol:docker:evidence && pnpm run test:multiprotocol:docker:preflight && node --test scripts/docker-opcua-lab.cases.mjs scripts/docker-modbus-lab.cases.mjs && pnpm run config:check && pnpm run messages:check && vp check --fix && vp check && pnpm run docs:check && git diff --check`；预期生命周期 36/36、外部证据 26/26、预检 11/11、OPC UA/Modbus Runner 16/9，合计 98，Vite+ 零警告错误。Gateway 镜像须重新构建（含上一批 b1 的新参数及证据通道）：`docker build --platform linux/amd64 --file deploy/docker/Dockerfile.mqtt-lab --target multiprotocol-gateway --tag adui-scada-multiprotocol-lab/gateway:local .`，其他五镜像复用。质量门禁通过并确认本机隔离 Docker 环境后，依次执行 `pnpm run docker:multiprotocol:lab:read-fault --confirm-multiprotocol-read-fault-opcua`、`pnpm run docker:multiprotocol:lab:read-fault --confirm-multiprotocol-read-fault-modbus`、`pnpm run docker:multiprotocol:lab:read-fault --confirm-multiprotocol-read-fault-mqtt`。每次宿主退出 0 且实际停止、时序、健康来源后续读取、Gateway 退出 1、ACL、运行隔离、资源和秘密回收、MQTT 专项发布端异常退出证据均满足才执行下一次；故障批数按实际报告，不强行要求固定 n。首轮若失败保留固定诊断并停止，不自动重试或降低门禁。A9-06e3c4 异常退出及恢复继续等待三场景实机验收；不连接真实设备，不开放生产或写入，PR #272 保持 Draft、Assignee adui-dev，不合并。

## 2026-12-07 · A9-06e3c3b2 实机关闭与 A9-06e3c4 异常终止及恢复候选

维护者 Windows 从 fa9ff5b0 快进至 5ec7df02：联合生命周期 36/36、外部证据 26/26、预检 11/11、OPC UA 与 Modbus Runner 共 25/25，累计 98/98，零失败、取消、跳过；共享配置 11 个 TSConfig 消费端、中文 582 文件、Vite+ 730 个格式文件及 547 个受检文件零警告/Lint/类型错误、Markdown 109 份及 Git 差异检查通过。三文件纯格式提交 5e1534126d41ac1a2ed39af091b30cfd199ccba9 已推送并核对远端。联合 Gateway 镜像实际重建 22/22、62.5 秒。三次真实中途断线均 MULTIPROTOCOL_READ_FAULT_PASS，故障来源分别 OPC UA、Modbus TCP、MQTT 各 2 批/8 样本、READ_FAILED、CLOSED、零重试，另外两个健康来源各 18 批/72 样本；每次 38 批/152 样本/12 Tag/3 会话，健康来源各保守确认动作后继续读取 14、14、13 批（按三个实验顺序）。Gateway 退出 1、Broker 退出 0、MQTT 故障场景发布端自行退出 1 且诊断验证通过，其余发布端退出 0；同会话 ACL、探针移除、运行转发及网络隔离、资源与秘密回收均确认。三场景链最终退出 0。A9-06e3c3b2 与 E-228 正式关闭，不等于生产准入。

A9-06e3c4 新增独立 `docker:multiprotocol:lab:recovery --confirm-multiprotocol-recovery`，仅允许 Windows 本机唯一确认；禁止任意容器 ID、额外参数及进入 ready。复用本机 Docker Desktop Linux 命名管道、固定镜像和 22 项 Broker 非生产风险接受、随机项目、独立秘密、同会话 ACL、资源归属、网络和转发门禁。第一会话仅复用已经验收的 Gateway 内部 `--confirm-multiprotocol-read-fault-opcua` 实时证据入口，不实施 OPC UA 或其他协议服务断线、不发送 SIGUSR2；该内部参数仅用于获得运行中证据，避免修改或重建镜像。三来源均取得完整合法采样前缀后，两次核验本次 Gateway 精确归属与运行状态、最终采样快照严格追加、完整尾行且仍在前缀窗口内（每源 1 至 16 批）；仅向本次台账中 Gateway 容器发送一次固定 SIGKILL，不接受外部目标、不重新启动原容器、不自动重试。沿已验收前缀等待最多 12 秒，日志查询及终止命令各最多 3 秒，wait 最多 15 秒。wait/inspect 必须共同确认退出码 137、非 OOM、原三网络均无该活动成员，并持续核对其他角色与隔离状态。最终日志须完整保留动作前精确前缀且仍通过原逐源前缀复核，不允许动作标记、正常或故障终态、非法数据、截断或超窗；报告 INTERRUPTED、terminalAbsent=true、driverCleanupVerified=false，明确不声称 SDK 正常关闭、不把部分数据视为正常完成。其余模拟器、发布端及 Broker 走原正常退出 0，确认全部容器、网络、秘密与临时文件回收。

只有第一会话成功返回（包括全部回收门禁）后，才进行一次新的独立联合采集会话：重新风险准入与只读预检、独立秘密租约、随机项目、同会话 ACL、探针回收、隔离与转发验证、正常 Gateway 退出 0 及原 58 行完整证据（每源 18 批、共 54 批/216 样本/12 Tag/3 会话）。新会话也必须全部回收。仅内部比较两个随机项目名、各六容器（含已移除探针）与三网络的九个完整资源 ID、两个规范化秘密文件路径、三个经实际日志校验提取的采集会话 ID；新旧集合互不重叠才返回 MULTIPROTOCOL_RECOVERY_PASS，公开报告仅布尔身份核验，不输出原始 ID、秘密路径、口令或日志。路径独立与两次秘密租约调用不代表比较了秘密明文；不声称证明了真实设备恢复或生产 HA。任何一轮失败立即终止后续编排，不自动重试或接管残留；保留原按台账清理及脱敏阶段错误。

协作 Linux Node.js 22.16.0，实际 git ls-remote 因 github.com DNS 失败；无 Docker 和固定 pnpm/Vite+。首次局部测试复用格式化前的故障动作模块 Blob 8769612255ddf367d359cd094b74b5bc14b38837；提交前校验发现维护者格式化后 SHA 已变化，恢复为当前 HEAD 精确 Blob 0acc760235aa6f053d9ba9ad4e30e6f3e85d09f8（仅一处调用换行），与新恢复模块 3cef3195df61121624a24d46b81bf156cb5bced8、新专项测试 4a8e90b5ce8c0f2a6cdf24628416f4161a14809d 对应；新模块及测试 node --check 通过，实际运行 node --test 9/9（98.173838ms），覆盖唯一固定终止动作、错目标、运行状态、日志回退截断、信号失败、伪造终态、会话身份及新旧台账重叠。前缀校验为明确替身，未重跑完整单协议验证。真实候选两轮编排函数片段 FNV-1a b1184777 与本地一致，使用原生 Node 测试及生命周期替身执行 4/4（88.355565ms），覆盖顺序、首轮失败阻断、第二轮失败不重试及旧身份拒绝；局部累计 13/13，零失败、取消、跳过；以当前精确格式化依赖重新运行两份测试仍为 13/13（80.996613ms），未覆盖维护者源码。新增五项全生命周期候选（原 36 扩至 41），另九项独立恢复模块测试纳入已有 stopped 测试脚本及 ready 的无 Docker 路径，合计 50 项。完整仓库测试、正式 Vite+、中文/文档、真实 Docker SIGKILL 和恢复均待维护者验收；本次未连接任何实际设备或运行 Docker。复审时移除了替身重构后不再使用的全局网络 ID，未观察到新的正式质量门禁失败。

Windows 增量：同步后执行 `pnpm run test:multiprotocol:docker:stopped && pnpm run test:multiprotocol:docker:evidence && pnpm run config:check && pnpm run messages:check && vp check --fix && vp check && pnpm run docs:check && git diff --check`，预期 50/50、26/26，合计 76 项，Vite+ 零警告错误。当前仅修改宿主及测试配置，不需重建 Gateway 镜像，不重复前三个真实断线实验。通过后在原本机隔离环境显式执行 `pnpm run docker:multiprotocol:lab:recovery --confirm-multiprotocol-recovery`；第一会话状态 MULTIPROTOCOL_ABORT_PASS、Gateway 137、INTERRUPTED、无终态且不确认驱动正常关闭，第二会话 MULTIPROTOCOL_SESSION_PASS、Gateway 0、54 批/216 样本/12 Tag/3 会话，两轮 ACL/隔离/秘密和资源回收、新旧四类身份独立，最终 MULTIPROTOCOL_RECOVERY_PASS、宿主退出 0 才关闭 A9-06e3c4。失败即停止，不自动重试。A9-07 生产可信身份与数据上行需继续独立设计及验收；生产准入、设备只读权限、原 Compose 默认拒绝、镜像与依赖锁文件不变。PR #272 保持 Draft、Assignee adui-dev，不合并。

## 2026-12-07 · A9-06e3c4 验收关闭与 A9-07a 可信上行设计候选

维护者 Windows 从 5e153412 快进至 2a677fa1：联合生命周期及独立恢复模块 50/50（974.6523ms）、联合外部证据 26/26（224.6838ms），累计 76/76，零失败、取消、跳过；共享配置 11 个 TSConfig 消费端、中文 585 个文件、Vite+ 733 个格式文件及 550 个受检文件零警告/Lint/类型错误、Markdown 109 份、Git 差异检查通过。四文件格式提交 40fb6154e54e3ce4bf42b5b769f896e20d641699 已推送且核实远端。真实 Docker 返回 MULTIPROTOCOL_RECOVERY_PASS，宿主退出 0：第一会话 MULTIPROTOCOL_ABORT_PASS，Gateway 137、INTERRUPTED，动作前 OPC UA/Modbus/MQTT 为 1/2/1 批，最终 2/2/1 批，共 5 批/20 样本，terminalAbsent=true、driverCleanupVerified=false；第二会话 MULTIPROTOCOL_SESSION_PASS，Gateway 0，三来源各 18 批/72 样本、COMPLETED/CLOSED/零重试，共 54 批/216 样本/12 Tag/3 会话。两轮 Broker、模拟器及发布端均退出 0，ACL、探针移除、运行隔离/转发、资源与秘密回收通过；新旧项目、资源、秘密路径、采集会话四项独立性均为 true。A9-06e3c4 及 A9-06 三协议非生产实验闭环关闭，不等于机器认证、持久防重放、真实设备或生产 HA。

A9-07a 仅细化可信上行 Proposed 设计：登记、可信连接身份、服务端授权映射、唯一 Tag 所有者、持久会话 fencing、单次挑战、事务内水位/投影、启动代次及拒绝路径。按 ADR-0077 拆分 A9-07a～f；下一批离线纯逻辑 A9-07b 待明确确认，数据库、测试 PKI、实际网络和生产准入分别审批。当前不生成密钥、不建监听、不迁移数据库、不改变设备权限。 详见 [ADR-0075](adr/0075-gateway-machine-identity-and-trusted-uplink.md)。

本批只变更 Markdown；已核对 ADR-0075/0074/0077、Core 采集契约、Lab 接收器、维护者日志与远端分支。设计不是实现，未执行机器身份、mTLS、持久事务及跨重启防重放测试。正式 Windows 文档检查待同步后执行 `pnpm run docs:check && git diff --check`，无需重复已通过的实验或构建镜像。

## 2026-12-07 · A9-07b 离线机器身份与可信批次决策候选

维护者已通过 A9-07a 文档增量验收并明确批准 A9-07b。继续 PR #272 的 feat/a9-mqtt-image-review 分支。A9-07b 候选新增离线服务端登记生命周期、映射版本替换、唯一活动 Tag 所有者、连接绑定/挑战消费/启动与登记代次 fencing；Core 提取共享纯批次决策，原本地会话兼容。新增 30 项服务端专项，既有 Core 27 项保持不变。协作环境读取最终候选源码 Blob，去除 TypeScript 类型声明后在隔离 JavaScript 环境用独立断言实际执行 30/30 与 27/27，合计 57/57；该结果不代表正式 Vitest、TypeScript 6 或 Vite+ 通过。协作容器无法解析 GitHub，缺少固定工具链，正式 Core 构建、服务端类型、Windows 专项、中文/格式/文档门禁待验收。TypeScript 5.8.3 局部类型探针确认 Array.isArray 对只读数组的元素类型收窄为 any，候选使用返回 boolean 的数组形状检查保留已声明元素类型；不是已确认的正式 Lint 故障。

ADR-0075/0077 保持 Proposed。未连接实际设备、不创建证书/密钥、数据库对象、监听或生产上行，不开放写入、正式发布/回滚。PR #272 保持 Draft、Assignee adui-dev；A9-07b 完整验收后再评审 A9-07c PostgreSQL 事务及权限。

## 2026-12-07 · A9-07b 正式验收关闭与 A9-07c1 持久化事务设计

维护者 Windows 首次快进至 721965ef 后，vp check --fix 在 Server 新增 Core 导出处报告 TS2724（552 个受检文件，1 错误、0 警告），因命令顺序先检查后构建而中断。调整为先 build:core、再 vp check --fix、再 build:core 后，正式 Vitest 5.1.1 共 57/57（Core 27、Server 30，1.41s）；Server 类型检查通过，Prisma 8 原生发射 FRESH_RUNTIME_CONTRACT_EMITTED，databaseAccessed=false，存储指纹 9ab29293ba3d8ce61b05d057a1bfe85acd0b730793971d16dfaa199d4a514436，12 表/85 字段/36 CHECK/20 非主键索引/13 外键/119 注释不变。中文 587 个文件、Vite+ 735 个格式文件及 552 个受检文件零警告/Lint/类型错误、Markdown 109 份和 Git 差异检查通过，增量退出码 0。维护者随后正常 Hook 提交五文件格式调整 82e334b9289abc5aad9e6e716d0a14ec6a496c56 并推送；已核实远端 HEAD、父提交与五文件范围。测试日志来自提交前格式化工作区，不另称提交后独立 CI。E-229 和 A9-07b 离线专项按证据关闭。

维护者同意继续 A9-07c。新增独立 [ADR-0080](adr/0080-gateway-trust-postgresql-transaction.md)，保持 Proposed；拆分 c1 设计、c2 离线 Contract/权限预览、c3 隔离 PostgreSQL 对象/ACL、c4 权威事务仓储、c5 并发/重启/未知提交专项。本批仅 c1 设计与防复发文档；Schema/权限实现范围和实际数据库操作分别确认。保持 ADR-0073 原生路线，不恢复旧迁移、不重复初始化业务库；实验机器身份未认证，正式发布/回滚固定拒绝。PR #272 保持 Draft、Assignee adui-dev，未合并。

## 2026-12-07 · A9-07c1 验收关闭及 A9-07c2 离线增量候选

维护者 Windows 从 82e334b9 快进至 8bfda2bc，文档 110 份及 Git 差异检查通过、退出码 0，Vite+ 552 个受检文件零警告和错误；ADR 格式提交 2b5be452370588759271a9049b4dcfb8dfebcc5b 已推送且核实。A9-07c1 文档验收关闭，继续 A9-07c2，不批准真实数据库操作。

A9-07c2 候选独立于既有十二表 Contract：十表、88 字段、46 CHECK、22 非主键索引、12 外键、130 中文注释，均为源码统计。独立审核清单、原表存储比较、声明哈希和无授权职责预览；新增专项纳入 ready，实际候选发射独立显式执行。15 项协作 JS 适配断言通过（使用候选 Git Blob 原文，Node 断言、深比较及 JSON 克隆为适配替身），正式 Node/Vite+/Prisma 发射和原生语义复核待 Windows 验收。参见 [ADR-0080](adr/0080-gateway-trust-postgresql-transaction.md) 与 [验收](VALIDATION.md)。不改变现有正式运行时指纹、角色或数据库，未授权 c3 真实 DDL，不合并 PR #272。

## 2026-12-07 · A9-07c2 首次 Windows 增量验收失败

维护者 15/15 正式 Node 专项、原正式 Prisma 8 发射、中文 591、Markdown 110 通过；Vite+ 556 个受检文件两条警告，候选独立发射退出 1。五文件格式提交 5ad02c1c228158840e8b426557524a152436e110 已推送。E-230 修正两条警告对应源码，新增固定阶段与脱敏原因/系统/官方诊断码，协作 JS 适配回归 19/19，非正式 Node/Vite+/Prisma。真实发射根因仍待 Windows 诊断确认，详见 [错误复盘](AI_MISTAKES.md) 与 [验收](VALIDATION.md)。原正式 PSL、角色、数据库及生产门禁不变，A9-07c2 未关闭，PR #272 保持 Draft、Assignee adui-dev。

## 2026-12-07 · A9-07c2 第二次复验定位 E-231

维护者 e58187bb 正式 Node 19/19、Vite+ 741/556 零警告错误、中文 591、Markdown 110、共享配置 11 与 Git 差异检查通过；候选已发射，CANDIDATE_REVIEW 失败、原因码 null、退出 1。固定上游 RC25 源码证实零 CHECK 时省略 checks；唯一零 CHECK 候选表 scada_gateway_ownership 暴露旧审核器 undefined.length 缺陷。旧 Blob 在该形态夹具实际复现 TypeError，新修正仅兼容已证实的可选字段，强化实际 CHECK 名称和必需数组形状审核。局部 JS 适配断言 22/22，非正式 Node/Vite+/Prisma，未直接读取维护者发射 JSON。E-230 Lint 与诊断子项通过，E-231 与 A9-07c2 整体待正式复验和实际生成物语义审查；不改 PSL、权限、数据库或正式 Runtime，PR #272 保持 Draft、Assignee adui-dev。详见 [错误复盘](AI_MISTAKES.md)。

## 2026-12-07 · A9-07c2 正式离线发射通过与 c3a 隔离准入准备

维护者 Windows 22/22（106.1688ms）、Vite+ 741/556 零警告错误、共享配置 11、中文 591、Markdown 110、Git 差异检查及增量退出 0。真实固定原生候选发射通过，基准指纹不变，候选指纹 2d92a256136a7a5eba77d08a936fe85e66c1d1632d43bbb759f00b5ddf3d41de，十表及审核清单通过、无数据库访问或写入；46b62b9aec29eaf1b66a5ea55b9179f5d48ec540 三文件纯格式提交已核实。E-230/E-231 正式关闭。nativeSemanticReviewRequired=true，等待同次两份 contract.json 与 review.json 原文，c2 整体语义审核未关闭。先按 [ADR-0080](adr/0080-gateway-trust-postgresql-transaction.md) 准备 c3a 独立隔离 Lab 设计，原正式 PostgreSQL、Keycloak、存储标记、依赖及运行时均不动；真实 DDL/ACL 仍另行批准。PR #272 保持 Draft、Assignee adui-dev。

## 2026-12-07 · A9-07c2 实际原生语义终审及 c3a 文档验收

维护者 Windows 09d8d0ed 完成 110 份 Markdown、Git 差异检查及退出 0；实际发射 ZIP 三个 JSON 原文已取得，CRC、JSON 无重复键及报告指纹核对通过。原十二表及整个命名空间保持相等，原领域模型/roots 不变；新增十表 88 列、10 主键、22 索引、12 外键、46 CHECK 全部与远端清单及 PSL 一致，130 条中文注释源码覆盖通过。完整独立规范化结构 SHA-256 为 e80915ce7498a89ee3c4c5e3c94ef533b374d6edd0844c030074f571fe0a6bb5，非原生存储指纹；原始证据和分项摘要见 [ADR-0080](adr/0080-gateway-trust-postgresql-transaction.md) 第十一节。A9-07c2 本次实际生成物存储语义审核关闭，c3a 文档验收通过；权限、事务与实际数据库尚未验收。发射器继续要求独立语义审核，不修改正式 marker 或 Provider。

c3b 先评审固定 CLI 离线显式基准规划与隔离真实只读目录核查的分离方案；实际迁移包、Lab 资源和目标身份仍待实现及批准。未实际运行 CLI、访问数据库、执行 DDL/DML 或授予角色权限；正式运行时、发布拒绝、设备权限和依赖保持不变。PR #272 保持 Draft、Assignee adui-dev。

## 2026-12-07 · A9-07c3b1 首批规划输入门禁候选

已恢复 588a035f 六份语义审核文档提交。新增纯 Node 输入预检固定三份已批准 JSON、五份源文件、有界读取及独立完整语义复算；八项实际 Node 22.16.0 局部通过，实际三份发射文件审核及三项单字节篡改拒绝通过，固定工具链和完整仓库八文件 CLI 待 Windows 验收。原生规划器显式 origin 仍须核对迁移图与快照，下一批再验证实际固定 CLI 能力及生成包。详见 [ADR-0080](adr/0080-gateway-trust-postgresql-transaction.md) 与 [验收](VALIDATION.md)。不改变正式 PSL、运行时、依赖、数据库角色、ACL 或生产门禁；PR #272 Draft、Assignee adui-dev。

## 2026-12-07 · A9-07c3b1 固定离线迁移图候选

远端 92dedc01 输入门禁已确认，Windows 正式结果尚未取得。按 [ADR-0080](adr/0080-gateway-trust-postgresql-transaction.md) 第 11.4 节采用独立目录两步显式原生规划：仅以已审核十二表生成本地空图基线边，再以精确原生基准指纹生成候选增量边。复用八份原始输入保护、声明哈希标识、固定 CLI 与无连接白名单，核对两条迁移边、原生包哈希、非空新增操作、文件集合、原基线和快照完整性。新增显式生成入口，不进入 ready，累计纯 Node 12/12 局部通过，正式固定 CLI 与 Windows 待复验。实际包完整 SQL 操作语义与官方输出尚未审核；planAdmitted=false，数据库、角色、标记、正式 Provider 和设备权限均不变。PR #272 保持 Draft、Assignee adui-dev。

## 2026-12-07 · A9-07c3b1 增量操作范围审核候选

基于 05755752 继续现有 PR #272。按固定 RC25 内联主键/CHECK 的规则，从已审阅契约构造预期十表、22 索引、12 外键（44 个增量操作）的精确对象清单，复核依赖顺序及索引/外键执行 SQL，拒绝遗漏、替换、重复和额外步骤。建表正文、前后检查查询及 migration.ts 的实际语义仍待同次原生包独立复审。新增五项 Node 回归候选；协作 JS 适配断言通过 5/5，正式 Windows 累计专项及原生规划未验收。无数据库访问、DDL、角色、marker 或生产权限修改；PR 保持 Draft，不合并。

## 2026-12-07 · A9 阶段集中验收与主线收口

维护者明确授权合并已验收 PR、立即完成可执行的验证并清理无用分支，不再将同一可交付任务人为拆成多个需要维护者反复运行的微批次。PR #263、#264、#267、#268 已按依赖顺序合入 main（32998527、70fc4373、88efbb50、0f61746a），每次合并文件树与对应验收分支完全一致。使用合并提交保留堆叠祖先关系，不重复引入历史 Squash 内容。

维护者在 1023c273 拉取后的 Windows 工作区实际通过 17/17 离线专项、共享配置 11、中文 598、Vite+ 748 个格式文件及 563 个受检文件零警告/Lint/类型错误、Markdown 110 份、Git 差异检查和退出码 0。固定 Prisma 原生规划实际生成 gateway-trust-plan-vnYGIk，基线 46 操作、增量 44 操作（10 表、22 索引、12 外键），退出码 0。A9-07c3b1 的输入、生成及范围门禁按证据通过；实际包正文与前后查询、TypeScript 及官方输出仍待一次集中语义终审。PR #272 的离线候选代码已获合并授权；代码合入不授予 DDL、角色、marker、生产可信上行或设备写入权限，planAdmitted=false 保持。详见 [验收](VALIDATION.md) 与 [ADR-0080](adr/0080-gateway-trust-postgresql-transaction.md)。

下一批集中完成现有实际迁移包语义审查、隔离 Lab 固定方案和可离线完成的代码/测试，不为每个辅助函数创建 PR 或要求单独 Windows 验收。真实数据库操作仍分别受明确目标及安全准入约束。

## 2026-12-07 · 历史事项归档与离线迁移终审

PR #272 已随主链合入 main 的 2321fc95，维护者随后提交 0b9ca80c 仅整理九份文件格式。历史 PR #265 已被后续协议方案替代并关闭，原分支保留独有提交；远端分支由 182 降到 7。维护者要求继续收口，Issue #126 以 not_planned 延期归档关闭，开放 PR 与 Issue 均为零；真实 RELEASED 在线撤权仍由 [ADR-0070](adr/0070-isolated-published-fixture-safety-review.md) 和 [发布事务审查](RELEASE_TRANSACTION_REVIEW.md) 跟踪，未作为已通过专项。剩余六个历史分支均有未纳入主线祖先的提交，待维护者一次性建立精确归档 Tag 后删除，不重新合并过时实现。

已直接审核维护者上传的实际离线迁移 ZIP，90/90 执行操作、178/178 前后检查、两份生成源码、配对契约及原生包/报告哈希通过；A9-07c3b1 本次实际离线语义审核关闭。后续集中实施独立 Lab 准入及权威事务，不要求重跑本包。实际数据库目标、目录/ACL、回滚、持久化、生产发布及设备写入仍未批准。

## 2026-12-07 · A9-08 矿山优先协议扩展候选

维护者要求继续补齐竞品协议。重新核对 Voltrus SCADA v0.55.2 固定 85e56ef9，差距为 S7、EtherNet/IP、DNP3、BACnet/IP 采集与 SNMP 资产发现。本轮从 main 32adea5b 独立集中推进 S7/EtherNet/IP 两种固定回环只读报文子集、模拟夹具、统一静态注册、Tag 目录与质量链，无新增依赖。协作 Node 22.16.0 实际 TCP 测试 19/19（3351.731208ms），驱动与测试 Git Blob 和实测字节一致；正式 Windows Vite+、类型检查、注册表和完整 Gateway 回归待验收。仅实验候选，不宣称实际 PLC、第三方模拟器或 Docker 互操作；不新增生产上行、设备写入或数据库权限。后续继续集中完成协议覆盖与 A9-07 权威事务，详见 [工业协议路线](GATEWAY_PROTOCOL_ROADMAP.md)。

## 2026-12-07 · A9-08 正式增量验收关闭及 A9-09 遥测协议实验候选

维护者 Windows 在 PR #273 工作区实际完成 Gateway 129 项（127 通过、0 失败、2 个既有平台专项跳过，其中 S7/EtherNet/IP 19/19）、Gateway 类型检查、共享配置 11 个消费端、中文文案 601 文件、Vite+ 751 个格式文件/566 个受检文件零警告错误、110 份 Markdown 和 Git 差异检查。维护者格式提交 304296ea 已推送；实际差异仅三个文件格式调整。PR #273 经授权 Squash 合入 main 33cc2c0b，验收与合并文件树一致。远端无独立 CI 运行记录。只关闭本机固定协议实验，不提升生产准入。

A9-09 从该 main 增加 DNP3/TCP 和 BACnet/IP/UDP 的固定本机回环单点读取实验。DNP3 仅单数据块未确认链路用户数据、静态模拟数值读取、固定链路/应用标识、头及数据 CRC-16/DNP、IIN 和数值标志门禁；BACnet/IP 仅固定单播 ReadProperty/ComplexACK、BVLC/NPDU/APDU、Invoke ID、对象/属性和 REAL 值检查。两者均只支持 local、有限会话序号（16/256 次，不回卷）、单在途、1500ms 单操作超时、取消/关闭销毁、0～100 量程、独立规范 Tag；GOOD 仅表示固定模拟读取成功，源时间为 null。UDP connect 仅固定本机对端，不是远端身份或可达性证明。未开放写入、广播、发现、任意地址或生产上行；无新依赖及锁文件变化，既有三协议 Docker 入口不变。

协作 Node.js 22.16.0 实际执行 node --experimental-strip-types --disable-warning=ExperimentalWarning --test apps/gateway/test/telemetry-lab.cases.mjs：28/28、零失败、取消、跳过（3246.698166ms），两份源码语法检查通过。固定真实回环 TCP/UDP 夹具独立构造响应，DNP3 CRC 金样以独立正向位序计算生成，覆盖两次读取、TCP 分片、CRC/标识/IIN/质量/量程/对象/长度异常、NaN、静默、取消、并发、关闭与序号耗尽；驱动 Git Blob 78ab3a1279ed1d741af3d79b39b8c0fa3b7c4fda、测试 66fc4de987eda85646c17eeaf90483415955c664 与实际测试文件一致。未运行固定 pnpm/Vite+、完整 Gateway 注册表及 Host、正式类型检查、真实 Docker、独立第三方模拟器、厂商设备或生产安全验收。

Windows 增量：`pnpm run test:gateway && pnpm run typecheck:gateway && pnpm run config:check && pnpm run messages:check && vp check --fix && vp check && pnpm run docs:check && git diff --check`。新增 28 项协议及 1 项注册表回归，预期综合 158 项（156 通过、2 既有跳过、零失败），以实际日志为准。无需重复数据库迁移、依赖安装或既有三协议 Docker 验收。

## 2026-12-07 · A9-09 正式增量验收关闭及 A9-10 外围协议离线候选

维护者 Windows 实际完成 Gateway 158 项（156 通过、0 失败/取消、2 个既有平台专项跳过，其中 DNP3/BACnet/IP 28/28 与新增注册表通过）、Gateway 类型检查、共享配置 11 个消费端、中文文案 604 文件、Vite+ 754 个格式文件/569 个受检文件零警告错误、110 份 Markdown、Git 差异检查。远端格式提交 eb51a7f6 仅两个文件排版调整，经明确授权 PR #274 Squash 合入 main 7cea0a30，验收与合并文件树一致。无独立远端 CI 运行证据。A9-09 固定回环协议实验关闭，不提升生产准入。

A9-10 新增仅 offline 的 Modbus RTU 与 SNMPv3 固定进程内报文实验；保留 Catalog、现有 modbus-serial 可选 serialport 排除、依赖及锁文件。RTU 固定 FC04 单输入寄存器，CRC16/Modbus、完整帧长度、站号、功能、字节数、数值量程门禁；不打开串口，不将 TCP/内存帧冒称真实 RTU 总线。SNMPv3 固定 sysUpTime.0 GET 与 TimeTicks（秒）映射，使用 Node crypto 的 HMAC-SHA-256 截断 24 字节与 AES-128-CFB、固定 BER/USM 形状、先认证再解密、标识/固定引擎参数/安全级别/PDU/OID/量程门禁。每个正常离线实例独立生成局部密钥及盐起点，64 次会话采样上限且不同方向盐不复用；关闭清除内部密钥 Buffer，不声称证明运行时全部内存擦除。固定公开向量只存在测试；不使用真实凭据。两种驱动只通过静态 Registry 的 offline profile 创建，拒绝 local/docker、地址、串口、OID、密钥、广播、扫描、写入及控制。独立 Tag、只读生命周期、取消与并发保护；GOOD 仅表示模拟报文读取成功、源时间 null。

离线固定会话不是完整 SNMPv3 USM：不实现实际 UDP、远端权威引擎发现、150 秒动态时间窗、真实密码到本地化密钥、跨重启防重放或 VACM。RTU 未实现串口驱动、波特率/奇偶、总线 t1.5/t3.5 时序、迟到帧和真实物理设备互操作。不得将本批登记为现场设备支持或真实设备身份认证；不改变已有三协议 Docker、共享 Core、正式发布拒绝、生产上行或数据库权限。后续串口/SDK、外部模拟设备及实际部署须独立验收。

协作 Linux Node.js 22.16.0 实际执行 node --experimental-strip-types --disable-warning=ExperimentalWarning --test apps/gateway/test/peripheral-lab.cases.mjs：首次 31/32（认证字段偏移错误），修正后 32/32、0 失败/取消/跳过（157.218435ms）。独立 Python 正向位序 CRC 与 cryptography AES-CFB / 标准库 HMAC 生成金样；覆盖合法请求与响应、有效 CRC 的错站/功能/字节数/范围、异常长度、真实 HMAC 与 AES 密文逐字比对、已认证的错误 PDU/OID/请求 ID/状态/引擎时间/引擎 ID/降级/数值、密文与认证字段篡改、旧报文、不同会话、盐字段唯一性、会话上限、取消、关闭及并发拒绝。三份 TS 和 MJS 语法检查通过。TypeScript 5.8.3 采用实际可用 Node 类型声明、等价共享 Sample 类型及当前相同只读接口的局部严格检查退出 0；首次路径无 Node 类型，修正为实际安装路径后通过，非仓库固定 TypeScript 6。实测 Blob：RTU c12a657924377133d6ad61750a086d03ba6a6b74、SNMP 22119d81a6e18535b3514c7d63107aa826cab842、驱动 980261531d06e470acd372b5c2b64bcee9ebdda1、测试 47f068c465bc81d9479f6e28bbbaf87b791002c8。四份与远端候选 Blob 一致。尚未实跑完整 Registry/Host、新增两项装配测试、仓库固定 pnpm/Vite+、正式类型、中文/文档或真实串口/网络。

Windows 集中增量：`pnpm run test:gateway && pnpm run typecheck:gateway && pnpm run config:check && pnpm run messages:check && vp check --fix && vp check && pnpm run docs:check && git diff --check`。原 Gateway 158 项，新增 32 个报文与生命周期专项及 2 项注册表/共享 Host，预期 192 项（190 通过、2 既有平台跳过、0 失败），以正式结果为准。无需依赖重装、数据库迁移或重复已通过的 Docker 专项。

## 2026-12-07 · A9-10 正式增量验收关闭及 A9-11 电力协议候选

维护者 Windows 在 PR #275 实际完成 Gateway 192 项（190 通过、0 失败/取消、2 个既有平台专项跳过，其中 RTU/SNMPv3 离线 32/32 及新增 Registry/Host 两项均通过）、Gateway 类型检查、共享配置 11 个消费端、中文文案 609 文件、Vite+ 759 个格式文件/574 个受检文件零警告错误、110 份 Markdown 及 Git 差异检查。远端格式提交 1a7651050a9b1dc99ecd1f1fdfcbb044ceb2525a 仅五文件排版调整；经维护者明确授权 PR #275 Squash 合入 main 6acb584f78dd784235640edcc8f88fc159027db4，合并与验收文件树一致。无独立远端 CI 检查记录。E-232 正式离线复验关闭，不提升生产、真实串口或 SNMPv3 网络准入。

A9-11 增加 IEC 60870-5-104 固定本机回环 TCP 与 IEC 61850/MMS 固定离线应用层实验。IEC 104 仅 local profile，固定回环高端口，STARTDT 启动确认、C_RD_NA_1 单信息对象只读请求、M_ME_NC_1 单浮点响应、APCI I/S 帧序号、COT/公共地址/对象地址/长度/质量/有限数值门禁；正确读取后发送 S 帧接收确认，异常立即关闭，不重用会话。单连接单在途，单操作 1500ms，64 次读取上限，不回卷序号。IEC 61850 仅 offline profile，固定逻辑设备与浮点属性的 MMS Confirmed Read PDU、Invoke ID、BER 固定形状、数据类型/指数宽度/量程门禁，拒绝错误服务和访问失败，64 次离线调用上限。两者独立 Tag 目录，复用共享 ReadonlyGatewayDriver，不扩大公共 Schema；GOOD 仅为固定模拟值验证成功，源时间 null。Registry 拒绝额外字段、任意地址、错误 profile、外部凭据、控制及写入。

IEC 104 仅验证固定请求/响应与 S 帧确认的实验路径，不支持一般异步自发上报、全量总召、动态链路窗口、TESTFR/STOPDT 完整状态机、远端设备认证或 IEC 62351；关闭仅销毁实验 Socket。IEC 61850 未实现 RFC 1006/TPKT、COTP、ACSE、MMS 真实关联、在线模型发现、报告、SCL 导入、GOOSE/SV 或真实设备质量/源时间映射，不能登记为实际 IEC 61850 网络接入。两种驱动未验证第三方模拟器、厂商设备、Docker 或现场互操作；不增加第三方依赖及锁文件，不改变三协议 Docker 联合实验、生产可信事务、发布门禁、设备权限或数据库。

协作 Linux Node.js 22.16.0 实际执行 node --experimental-strip-types --disable-warning=ExperimentalWarning --test apps/gateway/test/power-lab.cases.mjs，35/35、0 失败/取消/跳过（4707.984773ms），三份 TS/MJS 语法检查通过。其中 IEC 104 17 项包含真实回环 TCP 分片、两次递进采样及独立 S 帧确认计数、错收发序号/COT/地址/类型/质量/范围/NaN/声明长度、错误启动、静默、对端关闭、取消、主动关闭、并发拒绝、64 次采样及配置拒绝；IEC 61850/MMS 18 项为独立 Python BER 拼接/struct 浮点金样逐字比对、调用标识/服务/数据类型/指数宽度/访问失败/长度与非法值拒绝、固定对象和只读服务门禁、离线生命周期。TypeScript 5.8.3 使用本地实际 Node 类型声明、等价共享 Sample 类型与同形只读接口的局部严格检查退出 0；未执行正式仓库 TypeScript 6。实际测试文件的 Git Blob：IEC104 2b2fc2b88fa5cf07e2961a66dc0326c47cf174d7、MMS 2ea17806e719db64db73af3619d8c000369c6b69、测试 6c3b8de359919b862bf43f008a0d691deab19e60，已与候选远端 Blob 一致。新增 Registry 与 Tag 目录测试待正式 Windows 执行，未运行完整 Gateway、Host 实际联合采集、固定 pnpm/Vite+、中文/文档检查、真实 Docker 或第三方互操作。

Windows 集中增量：`pnpm run test:gateway && pnpm run typecheck:gateway && pnpm run config:check && pnpm run messages:check && vp check --fix && vp check && pnpm run docs:check && git diff --check`。原 Gateway 192 项，新增 35 项协议专项及 1 项 Registry/目录回归，预期 228 项（226 通过、2 个既有跳过、0 失败），以实际日志为准。无需重装依赖、迁移数据库或重复已通过的 Docker 专项；固定回环端口占用时停止，不终止未知进程。

## 2026-12-07 · A9-11 正式增量验收关闭及 A9-12 Sparkplug B 与设备模板候选

维护者 Windows 在 PR #276 实际完成 Gateway 228 项（226 通过、0 失败/取消、2 个既有平台专项跳过，其中 IEC 104/MMS 35/35 及新增 Registry 1 项通过）、Gateway 类型检查、共享配置 11 个消费端、中文文案 613 文件、Vite+ 763 个格式文件/578 个受检文件零警告错误、110 份 Markdown 及 Git 差异检查。远端格式提交 29980961dab6f51f512a3a8905c1250df2695a72 仅五文件排版调整；维护者明确授权后 PR #276 Squash 合入 main 2759a6a591b37c464914c4ccba2cec9b2bbd727d，验收与合并文件树一致。无独立远端 CI 检查记录；仅关闭固定回环/离线实验。

A9-12 新增固定 Sparkplug B 离线实验：单节点、单设备、单 Float 液位，512 字节/每层 8 字段、512 消息预算，Protobuf 仅接受固定字段和安全最短 varint、长度及 Float 线型。NBIRTH 声明 bdSeq、固定别名、重生布尔 false；DBIRTH 建立唯一数值别名，DDATA 只按别名读取。序号连续且按 256 回卷，固定模拟时间严格递增，指标时间等于报文时间，拒绝未知字段、重复、历史/空值标志、错误 Topic/QoS/retain、越界及非有限数值。NDEATH 仅用 bdSeq 关联，不匹配通知不刷新数据水位；DDEATH 须连续序号。匹配死亡令会话终止，有已建立设备时输出 BAD/null，不再交付正常值。离线 Driver 首次 read 返回 DBIRTH 样本，后续返回 DDATA，64 次读取上限，独立实例、取消/并发/关闭门禁，源时间 null，GOOD 仅表示离线模拟报文有效。Registry 仅接受 sparkplug/offline。新增设备实验模板模块，复用原有目录与新增 Sparkplug 目录，12 个协议目标/15 个版本化固定模板（OPC UA、Modbus TCP、MQTT 各 local/docker，其余固定 local 或 offline）；返回独立冻结的元数据、固定配置及 Tag 定义，标注 experimental/readOnly，拒绝未知版本、外部对象或隐式转换；查询不创建驱动或连接，模板不生成设备实例 ID、凭据或正式工程映射。

本批是应用层固定 Sparkplug B 子集，不接入真实 MQTT Broker、Will、STATE、重生命令、复杂多设备、完整 Protobuf/Sparkplug UDT Template、一般别名发现或持久防重放。死亡处理的 BAD/null 是共享采集质量保守投影，并非平台 STALE 端到端验收。固定模板是 Gateway 研发配置目录，不是厂商设备库、用户可编辑模板、真实设备连接许可或 Sparkplug UDT 数据类型；同协议 local/docker 共享原有实验 Tag，不保证同时作为两个独立实例装配，跨协议或同协议实例化仍需显式映射审核。保留三协议 Docker 已验收事实，未扩展真实网络、串口、控制、写入、生产身份或可信事务，未新增依赖及锁文件。

协作 Linux Node.js 22.16.0 实际执行 node --experimental-strip-types --disable-warning=ExperimentalWarning --test apps/gateway/test/sparkplug-lab.cases.mjs，最终 22/22、0 失败/取消/跳过（139.382658ms）；独立 Python google.protobuf 动态 proto2 描述符按公开字段编号生成正负向字节金样，另用 BigInt 独立编码器验证序号回卷和旧时间重放。初版负向夹具修改了 bdSeq 字段标识而非值，审查后替换为独立生成的五种出生异常金样并复验，记 E-233。局部 TypeScript 5.8.3 使用真实可用 Node 类型、等价共享 Sample 类型及实际同形只读接口，严格检查退出 0，不等同正式 TypeScript 6。已测试源码/测试 Git Blob：frame 103a3c3c1fb3b715748e1a6214946ab4bb2b163f、driver 0ac47164be39bb57593a657a544d40406344800c、test 000cf004d8a8c2094268b32df295393bd5315c1c，与远端候选一致。新增四项 Registry、15 模板目录一致性/冻结/白名单、四离线来源共享 Host 回归尚未实际执行；完整 Gateway、固定 pnpm/Vite+、中文/文档检查、真实 Broker 和厂商互操作待正式验收。

Windows 集中增量：`pnpm run test:gateway && pnpm run typecheck:gateway && pnpm run config:check && pnpm run messages:check && vp check --fix && vp check && pnpm run docs:check && git diff --check`。原 228 项，新增 22 个独立离线专项及 4 个 Registry/模板/Host 回归，预期 254 项（252 通过、2 既有平台跳过、0 失败），以实测为准。无需重装依赖、迁移数据库或重复既有 Docker 专项。

## 2026-12-07 · A9-12 正式增量验收关闭及 A9-13 扩展协议联合采集候选

维护者 Windows 在 PR #277 实际完成 Gateway 254 项（252 通过、0 失败/取消、2 个既有平台专项跳过，Sparkplug B 22/22 及 Registry、模板、四来源 Host 4/4 全部通过）、Gateway 类型检查、共享配置 11 个消费端、中文文案 617 文件、Vite+ 767 个格式文件/582 个受检文件零警告错误、110 份 Markdown 及 Git 差异检查。远端 f448aafaabbb952a261161005d683b1331d61344 六文件仅排版调整；维护者明确授权后 PR #277 Squash 合入 main b5a437a41ad2038d449d45b1128cf15967f67ed1，验收与合并文件树一致。无独立远端 CI 记录；E-233 固定离线范围正式复验关闭，不提升真实 Broker、设备或生产准入。

A9-13 新增独立有限 Node.js 模拟器进程 apps/gateway/lab/expanded-lab-simulator.mjs，严格绑定 127.0.0.1 的 S7、EtherNet/IP、DNP3、IEC 104 四个 TCP 固定高端口及 BACnet/IP 一个 UDP 固定端口。仅接受明确确认参数及 normal 或一个固定协议故障标识；固定报文金样独立于驱动编码器、只允许每个协议一轮两次读取及必要启动/接收确认，不提供真实设备配置、控制、写入或任意输入解释。TCP 限单次会话、256 字节接收预算、5 秒空闲；UDP 锁定首个合法本机对端端口；每来源最多四个拒绝事件，超额实验关闭；进程 30 秒有限寿命、IPC STOP/断连及信号清理。第二次读取可单独重放第一次合法响应，验证响应标识或序号不匹配导致拒绝。IPC 就绪、步骤、拒绝及关闭报告独立计数，清理成功与运行成功分别表达；启动冲突只回收本进程资源，不干预其他进程。联合测试使用五种实际回环网络驱动及 Modbus RTU、SNMPv3、IEC 61850/MMS、Sparkplug B 四种实际离线驱动。新增六项完整共享 GatewayAcquisitionHost/Registry/版本模板/Core 集成候选：正常九来源各两批共 18 批，逐个网络来源第二次读取故障时仅该来源保留第一批、其他八来源各两批共 17 批；逐项断言快照、增量、Tag、值、质量、源时间、会话独立性、终态、无重试及关闭。

协作 Linux Node.js 22.16.0 局部实际测试：新增两个 MJS 文件 node --check 通过；最终 node --experimental-strip-types --disable-warning=ExperimentalWarning --test --test-name-pattern='^扩展协议' apps/gateway/test/expanded-lab.cases.mjs 执行 11/11，0 失败/取消/跳过（1386.651009ms）。包含非法启动参数、TCP/UDP 绑定冲突及先前监听回收、非法报文拒绝不污染健康来源、异常预算耗尽回收、九来源直接实际驱动并发采样正常场景和五种独立旧响应重放场景；核对五个实际监听收到的步骤及重放计数、子进程退出和所有固定端口实际重新绑定。两个新增文件实测 Git Blob：模拟器 e87e56c5775e261f5d8a0d31050feb1c710b0ce7、测试 03401d84ad91865844c6c74384f7927b3438b5f3。局部目录使用此前已经实测的实际驱动源码，S7/ENIP 与 RTU wire Blob 同 main，其余已逐文件核对为此前 Windows 格式调整（去空白/尾随逗号比较一致）；不是完整仓库工作区。首次错误地使用负向名称正则 ^(?!共享 Host)，导致六项正式 Host 用例仍加载不存在的本地仓库模块：10 项通过、6 项因模块缺失失败；改为正向选择本地实际测试，并补一项异常预算测试后 11/11。六项 Host/Registry/模板/Core 集成仍待正式仓库执行，不宣称通过。

当前为项目自有固定本机模拟器及离线实验，并非独立第三方厂商模拟器、真实设备或完整协议栈。仅两次采样，不支持持续生产采集；30 秒与四拒绝预算是实验保护而非生产 SLA。五种真实回环驱动与四种离线驱动共同测试不等于十二协议同一运行会话；原三协议 Docker 实验入口保持不变。故障拒绝新样本不等于平台 STALE/BAD 端到端投影已验收；Host 集成、全量 Vite+、正式类型、中文文案、Markdown、真实 Docker/第三方设备及 Windows 手工信号关闭未在协作环境运行。禁止现场地址、写入、控制、生产可信上行或数据库权限扩大；未新增第三方依赖、锁文件、共享 Core Schema 或 React/Vue 契约变更。

Windows 集中增量：`pnpm run test:gateway && pnpm run typecheck:gateway && pnpm run config:check && pnpm run messages:check && vp check --fix && vp check && pnpm run docs:check && git diff --check`。test:gateway 原 254 项完成并退出 0 后串行启动扩展专项 17 项，避免同端口测试文件并行争抢；预期两个汇总分别 252/254（2 个既有跳过）及 17/17，合计 269/271、零失败，以正式日志为准。独立排查 `pnpm run test:gateway:expanded`；手工独立模拟器可运行 `node apps/gateway/lab/expanded-lab-simulator.mjs --confirm-expanded-lab normal`，30 秒自动结束；不得与 Gateway 综合测试同时运行。无需重新安装依赖、迁移数据库或重复既有 Docker 专项。

## 2026-12-07 · A9-13 正式增量验收关闭与 A9-14a Sparkplug B MQTT 5 只读接收候选

维护者 Windows 在 PR #278 完成原 Gateway 254 项（252 通过、0 失败、2 个既有平台跳过），扩展协议联合专项 17/17（含六项共享 Host/Registry/模板/Core 联合回归），合计 269/271、0 失败/取消；Gateway TypeScript、共享配置 11 个消费端、中文文案 619 文件、Vite+ 769 个格式文件/584 个受检文件零警告错误、110 份 Markdown 与 Git 差异检查通过。远端格式提交 1bebc299c6633200411d9ca80c8d82639c4c7a5f 两文件排版差异已审查；维护者明确授权后 PR #278 Squash 合入 main b199f0c9c3d7eee29641b866ed7b8607c3695dee，合并与验收文件树一致。无独立远端 CI 记录。E-234 的六项正式 Host 复验完成，关闭固定本机联合实验，不提升现场或生产准入。

A9-14a 以仓库已锁定 MQTT.js 5.17.0 为实际传输 SDK，新增 Sparkplug B 固定 broker-local profile，保留原 offline profile。独立固定本机 MQTT 5 端点 mqtt://127.0.0.1:18884、实验身份 lab-sparkplug-gateway、独立传入的 43 字符 base64url 实验口令；不接收任意 URL、Topic、设备地址或配置凭据字段。复用原 MQTT 私有静态订阅传输、SDK/TCP 关闭确认和有界接收驱动，既有 MQTT local/docker 单主题装配不变；固定五个 Sparkplug Topic（NBIRTH、DBIRTH、DDATA、NDEATH、DDEATH），一次订阅请求全部 QoS 1、RAP=true、RH=2，完整逐主题 SUBACK 授权和原因码一致才就绪，原发布 QoS 0/1 与 retain 元数据保留并由固定报文门禁验证。拒绝控制主题、未知主题、降级或不完整授权；不开放 SDK Client、发布、重生、自动重连或重放。

共享接收驱动可装配内部固定报文门禁，默认 JSON 遥测门禁不变；Sparkplug 使用既有 Protobuf 门禁与原始 Buffer，复用 4 样本队列、2000ms 缓存期限、3000ms 操作期限和关闭生命周期。匹配死亡清空尚未消费的 GOOD 缓存，仅交付一次 BAD/null；未建立设备即匹配死亡则拒绝采集，终态不能由后续出生或增量恢复。旧 bdSeq 死亡不推进数据水位；异常/断线/过期使队列失效。已交付的正常样本不能追溯撤回，平台 STALE/报警端到端投影仍需独立验收。新增 sparkplug-broker-local-v1 模板，现有 12 协议目标共 16 固定实验模板，沿用相同规范 Tag，不表示可同时装配两个拥有相同 Tag 的来源；模板查询不连接网络或生成凭据。

协作 Linux Node.js 22.16.0 在局部目录实际执行 `node --experimental-strip-types --disable-warning=ExperimentalWarning --test --test-name-pattern='^Sparkplug B (接收|订阅)' apps/gateway/test/sparkplug-mqtt-lab.cases.mjs`，9/9（285.57983ms）、0 失败/取消/跳过，含七项接收状态、两项 SDK 接口替身订阅用例（Socket 实际释放）；实测候选测试 Blob 61584f0fc845b924a602836ffbb0aa4634bdb0fd，接收 f4a1b7e7177a2938b5ddb429f1c636e799b62a12、订阅 77e93fd1be363625f91914563fd5c7b2e76f2500、Sparkplug 门禁 11545ff7be8f494ee489d63a6f1c9f810dddb5fa、接收装配 4f83b86890c47a61fadfd1367429be3cbf8fc55f 与远端候选一致。既有 Sparkplug 离线测试 22/22（289.019339ms），使用此前验收前的格式版本驱动和测试源码、当前候选门禁；不冒称完整主线复跑。新旧 MQTT/Sparkplug TS 与新 MJS 语法检查通过。已审查固定 MQTT.js v5.17.0 源码的 subscribe 数组、SUBACK、manualConnect 接口；新增两项真实 SDK/TCP 固定对端测试（CONNECT、五主题 SUBSCRIBE、完整/拒绝 SUBACK、Protobuf PUBLISH、死亡 QoS 1 PUBACK）尚未执行：协作环境未安装锁定 mqtt SDK、固定 pnpm/Vite+，不能直接验证正式类型或实际 Broker。原 MQTT 接收/订阅正式回归、Registry/模板、完整 Gateway、配置、中文与文档待 Windows 验收。

本轮是 Sparkplug B 的 MQTT 传输候选，不是完整 Sparkplug 3.0 Host 实现或成熟第三方设备互操作验收；固定 TCP 报文对端不是通用 Broker，不验证实际 Broker ACL、Will 自动发布、STATE、第三方 Edge Node 或 TLS。现有 Mosquitto 实验镜像已登记的 22 项风险不改变、未启动该镜像；独立安全 Broker 的实际运行、身份隔离、控制消息拒绝及真实 Edge Node 互操作留待专项。Modbus RTU 真实串口、SNMPv3 网络、IEC 61850 MMS 关联及其他厂商设备互操作仍待 A9-14 后续。无新增第三方依赖及锁文件、无真实设备/生产权限、无 Core Schema、数据库或双端 UI 改动。

Windows 集中增量：`pnpm run test:gateway && pnpm run test:mqtt:receive && pnpm run test:mqtt:subscription && pnpm run typecheck:gateway && pnpm run config:check && pnpm run messages:check && vp check --fix && vp check && pnpm run docs:check && git diff --check`。新增 11 项归入既有 Gateway 第一组（原 254 项 +11），第二组扩展实验 17 项保持串行；预计 282 项（280 通过、2 个既有平台跳过、0 失败），实际日志为准。另两项既有 MQTT 受影响测试入口预计 12/12 与 7/7，必须实际运行。仅定向排查使用 `pnpm run test:gateway:sparkplug:mqtt`，无需重复执行已有扩展实验或旧 Docker 专项，也无需重装依赖或数据库迁移。固定 TCP 18884 占用时停止并报告，不结束其他进程。

## 2026-12-07 · A9-14a 正式验收关闭与 A9-14b1 独立 Broker 设计

维护者 Windows 在 PR #279 完成 Gateway 第一组 263/265（2 个既有平台专项跳过）、扩展专项 17/17，累计 280/282、0 失败/取消；新增 Sparkplug MQTT 专项 11/11（含两项真实 MQTT.js/TCP），原 MQTT 接收 12/12、订阅 7/7，Gateway TypeScript、共享配置 11 个消费端、中文文案 622 文件、Vite+ 772 个格式文件/587 个受检文件零警告/Lint/类型错误、110 份 Markdown 和 Git 差异检查通过。维护者格式提交 f4f323808e34888fbaa260866a05e9c0a996580b 七文件排版差异经审查未发现逻辑或断言变化；明确授权后 PR #279 Squash 合入 main d860b665b4794f0e8561458ce7d49778f3b14210，文件树 556a350c4a88847362b2d6a7815d48b8a5ae7b14 与验收 HEAD 完全一致。A9-14a 固定回环接收实验关闭，不代表实际第三方 Broker、Will、ACL、Edge Node 或生产采集通过。

A9-14b1 新增 [ADR-0081](adr/0081-sparkplug-independent-broker-lab.md)（Proposed），优先评审 HiveMQ CE 2026.5 与 File RBAC Extension 4.6.20 的固定发行、SHA-256 元数据、源码许可证和 Extension SDK 版本。实际发行包未下载；JRE/OCI 摘要、归档安全、扩展实际兼容性、镜像 SBOM 与漏洞及真实互操作均未验证。设计独立 internal 网络、精确主题双角色权限、Will 证据和八组验收；现有 broker-local 保持不变，broker-docker 仅为候选设计，不存在新代码或 Compose。保留旧 Mosquitto 固定风险授权的原范围、不扩大生产或设备权限。A9-14b2 集中实现 Edge 与安全装配，A9-14b3 取得真实启动许可后统一验收。

## 2026-12-07 · A9-14b1 验收关闭与 A9-14b2 发布及归档门禁候选

维护者 Windows 在 PR #280 实际完成 Vite+ 773 个格式文件/587 个受检文件零警告、Lint 与类型错误、111 份 Markdown 及 Git 差异检查。远端 80e06341 仅 ADR-0081 三个表格排版调整；经明确授权 Squash 合入 main 897e553a，文件树 7ea44adbc173f85ee630ccb67b467086de2531d8 与验收提交完全一致。A9-14b1 文档与选型阶段关闭，ADR 保持 Proposed。

A9-14b2 首批增加固定本机 Sparkplug Edge 发布端与固定发行包字节核验。复用 MQTT.js 5.17.0，无新依赖。固定 127.0.0.1:18884、独立 lab-sparkplug-edge、43 字符凭据、MQTT 5 clean、session expiry 0、手动连接、禁止代理及重连；固定 Protobuf 金样 NBIRTH/DBIRTH/DDATA 三次 QoS 0 非 retained 发布，液位 21/22、bdSeq=7，CONNECT 注册匹配 NDEATH 的 QoS 1 非 retained Will，不主动发布 NDEATH。出生及增量分别等待可信调用方观察屏障，每次操作限 3000ms；正常/Will 模式分别非强制/强制结束，确认 SDK 结束及真实 Socket close 后才成功，运行与清理异常分别脱敏。published=3 不单独证明 Broker 交付，willVerified 始终 false。固定 bdSeq 仅适用于独立清洁实验，不证明跨会话防重放；动态 bdSeq 与真实观察器待开发。固定发行包校验仅接收调用方已读入的 Buffer，核对角色、长度、SHA-256；两包合计 108,580,531 字节。双包全部通过只证明本次所见字节，后续须绑定同一不可变内容；不下载、解压、执行或接受文件路径，startupAdmitted 始终 false。

协作 Linux Node.js 22.16.0 实际运行两个新增 Node 原生测试文件：14/14、0 失败/取消/跳过（3089.221642ms），其中 Edge 10 项、归档 4 项；五份 MJS 语法检查通过，本地源码与远端候选 Git Blob 完全一致。原中文检查器在隔离五份候选源码与空配置占位目录实测通过（11 文件含占位），并非全仓中文检查。已核对 MQTT.js v5.17.0 client.ts 的 manualConnect、publishAsync、endAsync 与强制销毁路径。SDK 替身使用真实未联网 Socket 清理；未安装固定 SDK、pnpm/Vite+，未执行真实 Broker、实际发行 ZIP 正向摘要、Docker 或完整工具链。归档负向测试使用实际 SHA-256 运算，拒绝同尺寸伪造数据。固定 JRE/OCI 安全、RBAC、broker-docker、实际独立 internal 网络及 SP-B01～08 均待开发验收，无公开运行命令，旧 Mosquitto 风险接受及生产准入不变。

## 2026-12-07 · A9-14b2 首批验收及固定发行包本地取证与 RBAC 候选

维护者 Windows 在 PR #281 实际完成 Edge 10/10、归档 4/4，均零失败、取消、跳过；共享配置 11 个 TSConfig 消费端、中文文案 627 个文件、Vite+ 778 个格式文件及 592 个受检文件零警告/Lint/类型错误、111 份 Markdown 和 Git 差异检查通过。维护者格式提交 000644b7529a892dcaa5a7aa7824ab65d711ac31 三文件差异已审核；明确授权后 PR #281 Squash 合入 main 06ded5a3a05866d485a42c90be85f307997b5089，文件树 dbba4b3574d6328ec45e9229bff4b829d965159e 与验收提交一致。仅关闭首批发布生命周期及归档负向门禁，不重复既有专项。

本批在固定 `.artifacts/sparkplug-broker` 增加实际本地 ZIP 取证入口；显式确认、不接受路径或版本参数、不自动下载，拒绝目录/链接/联接/硬链接及长度漂移，有界读取前后复核文件身份、关闭描述符后复用已验收 SHA-256 门禁。双包匹配仅证明本次读取字节，后续使用必须重新绑定同一不可变内容；不宣称路径并发攻击完全不可行。RBAC 内存候选按固定 File RBAC 4.6.20 的 Permission、ExtensionConfig、CredentialsValidator、CredentialsHasher、Hashing 及 FileAuthAuthenticator 源码生成两个独立角色和十条精确权限；Gateway 五主题仅 SUBSCRIBE/ONE/NOT_SHARED，Edge 仅 PUBLISH，NDEATH 为 ONE、其余 ZERO，全部非 retained；固定 HASHED 与 next-extension-instead-of-fail=false，无默认示例身份、任意主题、控制写入或共享凭据。规范 43 字符 Base64URL 密码由后续受控会话生成，内存候选使用原始 UTF-8 字节、32 字节独立随机盐、210000 次 PBKDF2-HMAC-SHA512、64 字节摘要的上游三段式；迭代数为本项目候选选择，实际 Java 兼容和认证性能待验证。不打印或持久化明文或哈希，不创建秘密文件，不启动 Broker。

协作 Linux Node.js 22.16.0 实际执行两份新增原生测试，10/10（本地来源 6、RBAC 4），零失败、取消、跳过（1587.846724ms），四份 MJS node --check 通过。候选源码与实测 Blob 完全一致：source 09b35302d2271e42aa87f5e55f860bf84c2161b8、source 测试 1da0752879adb1f35df32468d559dd3ed3d8ac5c、RBAC ccb8cebfc2a7646afc38946f2af0f09de3983d77、RBAC 测试 2229cc6ee476b4ba7951b3acf7aa471cdede1e90。旧归档纯门禁 Blob 87f50b4ae8609170d492916222f890249453d92b 一致。真实文件读取负例、权限 XML 结构及 Node 哈希复核不是实际 Java XML 解析、认证、SUBACK/PUBLISH/Will 或 Broker ACL 证据。协作环境 DNS 无法下载 GitHub 发行包，无固定 pnpm/Vite+ 或 Docker；实际归档正向取证、镜像/JRE/SBOM、扩展加载及运行态授权仍待实机。不得复用旧 Mosquitto 风险接受；startupAdmitted=false、brokerStarted=false、SP-B01～08 未关闭。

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

参见 [风险登记](SPARKPLUG_LAB_IMAGE_RISK_REVIEW.md)。下一批集中完成固定归档内容、XSD、SBOM/许可、生产构建隔离及受控镜像装配，startupAdmitted=false、brokerStarted=false、imageSecurityVerified=false。

## 2026-12-07 · A9-14b2 独立候选镜像装配与正式构建上下文隔离

维护者 Windows 在 PR #283 从 80e7b891 快进至 d96ea544 后，实际 vp check 787 个格式文件、600 个受检文件零警告/Lint/类型错误，docs:check 112 份 Markdown 及 Git 差异检查通过。结合此前 15/15、实际 49/7 归档布局、固定 JRE 平台取证和 260 项风险登记，明确授权后 PR #283 Squash 合入 main 0ca4899886b977a64b51cda749a1eae6f8bbd312，合并树 72fc6aaaeabc5e084a8dfc9da1500f32daa7c7d7 与远端验收提交 d96ea5442ea91eb4515574e7fe12bb13bdfe3a6b 一致。原 JRE_SCAN_FINDINGS 与退出 2 不变，不重新要求同一非生产基线漏洞清零或扫描。

本批修正根 .dockerignore，明确排除 .artifacts 与 **/.artifacts；仓库树无 Dockerfile 专用 dockerignore 覆盖规则。现有根上下文 Server/Web 的 COPY . . 不再按原规则包含实验归档；此为构建上下文配置修复，真实生产镜像与 CI/发布制品仍未重新构建核验。新增独立构建入口复用同次双 ZIP 长度/SHA-256、实际 49/7 目录投影摘要、固定 Broker 配置 SHA-256。按固定上游发行路径提取 10 个 Broker 文件（JAR、XSD、logback、双 SBOM、四个第三方许可材料及 README）、3 个 RBAC 文件（描述符、JAR、LICENSE），替换两份自有配置，共 15 文件；STORE/DEFLATE 仅对选定文件有界解码，验证长度、CRC32、压缩输入消耗，单文件最多 256 MiB，复用既有 512 MiB 每归档膨胀上限。排除 allow-all、官方启动脚本、示例凭据及所有非白名单文件；不提供通用解包路径，不执行 JAR、不生成真实凭据。SBOM 与许可文件仅装配并记录摘要，未完整审阅许可证、实际 XSD 或运行时兼容。

真实显式入口仅复用既有 Windows 本机 Docker Desktop Linux 命名管道门禁，拒绝外部构建器覆盖，选择默认 Docker driver（[Docker 官方说明](https://docs.docker.com/build/builders/)）。在系统临时目录生成单独 context（Dockerfile 与 payload，不传仓库根、源码、原 ZIP 或凭据），固定获取 Linux AMD64 Temurin 平台清单 sha256:540a2213eec76caba2ed5ec727034267a0537c98e94d0d469003f5db909fee72，核对配置 Image ID sha256:c0354c31371187cc74d3db319eb0d02e4fe5e748a5a680baab9897e1b9e47762 与五层；显式 docker build --builder default --platform linux/amd64 --network none --pull=false --load --metadata-file，不含 RUN/ADD/VOLUME/EXPOSE，不执行安装、升级或第三方入口。仅 COPY 固定 payload 至 /opt/hivemq，UID:GID 10000:10000、默认 ENTRYPOINT 为 /bin/false、候选实验标签、无默认 CMD/端口/卷；构建允许固定基础镜像网络获取及元数据解析，不等于完全离线。由 Buildx 配置摘要读取实际本地候选 Image ID，核对基础 DiffID 前缀与独立追加层、平台及配置；不覆盖固定标签、不推送、不开启运行容器或网络。临时上下文成功或失败均尝试回收，独立保留主故障与回收故障。保留本地构建候选和缓存；仅成功取得上述证据后输出 SPARKPLUG_BROKER_CANDIDATE_BUILT、15 项载荷摘要、contextReclaimed=true，imageSecurityVerified=false、extensionCompatibilityVerified=false、startupAdmitted=false、brokerStarted=false。默认拒绝入口不是恶意宿主覆盖的安全边界，后续实际运行仍须独立准入。

协作 Linux Node.js 22.16.0 原生新专项 8/8、0 失败/取消/跳过（260.332066ms）；真实 STORE、DEFLATE、CRC/破损负向、固定 15 项白名单、入口与基础层漂移、实际临时文件写入及清理、Docker 调用替身和真实 CLI 参数拒绝通过；独立 Python zipfile 生成的 DEFLATE/数据描述符夹具实际提取 600 字节（压缩 11 字节）。两个新 MJS node --check 通过；原中文检查器在含候选和复用模块的隔离目录 12 个代码/配置文件（含空配置占位）通过，非全仓检查。候选三个本地实测 Git Blob 与远端一致：dockerignore 23a794d56f33bc4fafe444834ae029eea785eaf0、build 5de2d23a4619e7250004f6866acffe0ebc98dac1、test d044c43aa1e3a0f57c73eb555c259020d9ce1530；复用布局模块的本地副本为正式格式调整前源码，已审查格式差异，原来源/RBAC/摘要模块一致。没有 Docker 或固定 pnpm/Vite+，未实际装配官方 ZIP 内容、执行 JRE、构建镜像或完成全仓门禁。错误复盘全文已重新获取并筛查相关条目，未完成逐段全文审阅。

## 2026-12-08 · A9-14b2 镜像身份兼容修复

PR #284 的真实 Docker 构建在固定基础镜像身份核验阶段失败。根因来自 Docker 两种镜像存储后端的 inspect 身份字段差异：传统存储使用配置摘要 ID；containerd 存储返回目标 Descriptor 摘要作为 ID，并附带 Descriptor。候选代码现按基础镜像的实际返回形状识别存储模式，分别校验固定配置摘要或固定平台 manifest Descriptor；候选镜像按同次 Buildx metadata 的 config digest / target digest / descriptor 选择并核验本地 ID。固定 JRE、平台、五个基础层、15 文件载荷、非 root、/bin/false 默认入口和不启动策略不变。

新增身份审核模块、八项身份回归、一项 containerd 构建流程回归及共享配置接线断言；原八项测试保留，专项预计 17 项。Windows 最新质量链及真实 Docker 重建仍待验收；不重新下载发行 ZIP，不重复扫描 260 项已登记非生产发现，不启动 Broker。

## 2026-12-08 · A9-14b2 Buildx 元数据兼容修复

维护者 Windows 已通过 17/17、共享配置、中文、Vite+ 零警告错误及 112 份 Markdown；格式提交 02ff2a91 后真实构建越过基础身份与 Docker 构建调用，但在 metadata 身份审核退出 1。E-236 核对 Buildx 实际导出响应：containerd 模式可经 prefer-image-digest 删除配置摘要，索引也可无单一配置摘要。候选按已核验基础存储模式区分必填字段：传统必须有配置摘要，containerd 可合法缺省并报告 null；目标摘要、本地描述符及禁止启动配置继续严格匹配，缺省与显式非法值严格区分。新增五项回归与脱敏原因，实际协作 Node 22/22。保持固定 JRE、provenance 和十五文件白名单，正式 Windows 与实际候选镜像身份待复验；不启动、不重扫已登记漏洞，SP-B01～08 未关闭。

## 2026-12-08 · A9-14b2 真实候选镜像构建通过

维护者 Windows 22/22 与配置、中文、112 份 Markdown 检查通过；Vite+ 仍有两条类型感知警告。ae1d8507 后实际构建 SPARKPLUG_BROKER_CANDIDATE_BUILT、退出码 0，TARGET_DESCRIPTOR=sha256:43e47ec92787b437e9695763ef86e901bf8ff50816a5c7e541206ceb49d6fa7f，配置摘要合法缺省，5+2 层、15 项载荷及临时上下文回收通过。E-235/E-236 实际构建阻塞解除，E-237 类型收窄候选局部 22/22，最新正式零警告待验收。构建成功证据和输入载荷摘要见 VALIDATION；尚未独立回读镜像内容，不等于镜像安全、XSD、许可、扩展兼容或启动准入。保留四个 false 标志和原生产门禁，不重复构建或历史扫描。

## 2026-12-08 · A9-14b2 镜像构建验收关闭与独立内容取证候选

维护者 Windows 在 f6971257c89991550a297826285af0eb3d976ddc 实测专项 22/22（322.6828ms），共享配置 11、中文 639、Vite+ 791/604 零警告错误、112 份 Markdown 通过；结合 ae1d8507 真实构建退出码 0，E-235/E-236/E-237 对应阻塞关闭。明确授权后 PR #284 Squash 合入 main c0b5d90362c1c122b79b090132545968e1ef4405，验收与合并树完全一致。

本批候选独立审核同一 TARGET_DESCRIPTOR sha256:43e47ec92787b437e9695763ef86e901bf8ff50816a5c7e541206ceb49d6fa7f，核对 OCI 目标与选中 Linux AMD64 平台的实际字节、七层、十五个文件，使用只读 image save 与短命临时归档，不启动或创建容器。新增协作专项 15/15，正式 Windows 增量与实际候选取证待验收。XSD/许可语义、扩展兼容、运行隔离与 SP-B01～08 仍未验收，不重复已完成构建或扫描。

## 2026-12-08 · A9-14b2 实际镜像内容取证通过

维护者 Windows 在 PR #285 分支首次验收：专项 15/15（200.9422ms），零失败、取消、跳过，共享配置 11 个 TSConfig 消费端通过；messages:check 报告五处 JSDoc 缺少中文、退出 1，后续 Vite+、文档及 Git 差异检查未执行。另行真实运行 sparkplug:broker:content 返回 SPARKPLUG_BROKER_IMAGE_CONTENT_VERIFIED，退出码 0。

固定候选 ID sha256:43e47ec92787b437e9695763ef86e901bf8ff50816a5c7e541206ceb49d6fa7f，平台 Manifest sha256:c37f41fef9e7790d107eb5b81108b8b388913d99f0a6a96ce534f06bf2a6cdc5，Config sha256:abf37322b4f2db95de240fbf4c6a11ab153fbaef85b995f38c2ea33a12018ae8；5 个基础层、2 个新增层、15 个文件、116284248 字节、归档 208478208 字节，imageContentVerified=true、archiveReclaimed=true、containersCreated=false。

E-238 为 E-103/E-143 同类复发：四处测试 JSDoc（typedef、两个 param、type）和一处核心 param 缺中文。只在原类型标签同行补充中文说明，保留类型、业务代码、原断言及中文检查器。按原扫描器逐行判定规则对两份完整远端源码复现 4+1 处并确认候选 0 处；移除 JSDoc 后逐字比较一致。该局部规则复核不等于运行全仓 messages:check 或正式 Vite+，本批未重新执行 Node 专项。

真实镜像内容证据沿用上述首次运行；不冒称修复提交已实际重新导出。保留 configSchemaVerified=false、licenseReviewComplete=false、imageSecurityVerified=false、extensionCompatibilityVerified=false、startupAdmitted=false、brokerStarted=false；不关闭 SP-B01～08。保留镜像，不重复构建、导出、扫描或启动。PR #285 保持 Draft；正式中文、Vite+、文档与差异复验通过后再按维护者授权合并。

## 2026-12-08 · A9-14b2 镜像内容验收关闭与固定元数据审核候选

维护者 Windows 在 e32c27b3 快进工作区完成中文文案 642 文件、Vite+ 794 个格式文件/607 个受检文件零警告、Lint 与类型错误、112 份 Markdown 及 Git 差异检查；随后格式提交 9b923a1c65566c32056c85b84c0a0cf0e2c5031a 已推送。三份 MJS 排版差异经审查未发现业务逻辑或断言变化；结合此前 15/15 与真实镜像内容取证退出码 0（5+2 层、15 文件、116284248 字节、归档已回收、未创建容器），E-238 中文门禁及候选镜像内容取证专项关闭。经维护者明确授权 PR #285 Squash 合入 main 0512cc321f0cf935a736b19923766e881c6a58f0，Git Tree 1901007bf5affdc8e80aa400b02f236f0f0b035e 与验收提交完全一致。不冒称最终格式提交再次运行实际 Docker。

新增固定元数据审核候选：读取原本机两个固定官方 ZIP，复用已审核同次字节、目录与 CRC 读取逻辑，仅读取 11 项上游小型材料及 2 项自有配置（13 项合计预计 320450 字节）；逐项与已验收候选镜像库存长度和 SHA-256 匹配，不重新解码两个大型 JAR，不重新导出镜像，不改变固定候选 ID。复用系统 Windows PowerShell 的 .NET XML SchemaSet/XmlReader，仅通过标准输入传递 Base64 材料，固定编码命令、无 shell、无 profile、15 秒超时、输出有界；禁止 DTD、外部 XML 解析、include/import/redefine，先实际编译 XSD 并验证固定 Broker XML，再检查错误根节点负向对照。仅验证 Broker config.xsd，不验证 RBAC 扩展配置 schema、实际扩展 ABI 或运行行为。分别解析 CycloneDX JSON 和 XML 根及顶层组件，统计有/无非空许可声明的数量，不假定两种文件计数相同、不认定声明合法或完整，也不证明全部依赖、JRE 或扩展许可合规。实际成功才报告 SPARKPLUG_BROKER_METADATA_REVIEWED、configSchemaVerified=true、licenseInventoryCollected=true；licenseReviewComplete、imageSecurityVerified、extensionCompatibilityVerified、startupAdmitted、brokerStarted、containersCreated 均 false。

协作 Node.js 22.16.0 新增 9 项测试，实际 8 通过、0 失败、0 取消、1 个 Windows 原生 XML 专项按平台跳过（149.292569ms）；两份 MJS 语法检查通过。原中文扫描器 Git Blob 3b0b0a862ca3b15018d8fbd04cbb8f1eceb99cd9 在含两份候选代码与空配置占位的独立目录实际检查 8 个文件通过。局部 TypeScript 5.8.3 checkJs 首次发现非法 SBOM 夹具的参数类型过窄，追加同行中文 JSDoc unknown 后仅剩四个未恢复的仓库动态导入模块缺失，不冒称正式类型门禁通过。两份最终实测源码 Blob：审核 27917b0170a9d6fd3ae97c5788ae61da5f6ff42e，测试 ed91118fe45c4ffda897e6399f91e97deb243232。实际 Windows .NET XML、官方 ZIP 内容审核与 Vite+ 未执行。错误复盘全文已重新获取并筛查相关条目，未逐段全文通读。

继续禁止启动或创建 Broker 容器，禁止真实设备、宿主端口、生产凭据和生产发布，不升级依赖、不安装 Java、不重扫已登记 JRE 风险。许可声明数量仅为后续人工审查输入；扩展和 JRE 实际第三方许可材料、组合镜像安全与运行隔离证据仍待取得。运行隔离下一步须绑定固定 Image ID，验证 internal 网络、非 root、只读根、无宿主可写挂载或 Docker Socket、capabilities 全部移除、no-new-privileges、独立秘密租约、资源限额及同会话回收。此处仅定义门禁，不提供运行入口，不宣称实际隔离通过。SP-B01～08 与生产安全准入不关闭。

## 2026-12-08 · A9-14b2 固定 XSD 实测关闭与组件级许可证据候选

维护者 Windows 在 PR #286 初始候选完成专项 8 通过、0 失败、1 个非 Windows 平台拒绝专项跳过（1233.3084ms），实际 .NET XML 正负对照与 DTD 拒绝通过；共享配置 11 个 TSConfig 消费端、中文文案 644 文件、Vite+ 796 格式/609 受检零警告、Lint 与类型错误、112 份 Markdown 和 Git 差异检查通过。最终格式提交 b3c3f3add209ce13857944352c761d237dd2bf2e 两份 MJS 排版差异经审核未发现业务逻辑或断言变化。真实固定元数据审核 SPARKPLUG_BROKER_METADATA_REVIEWED、退出 0，13 文件、320450 字节、CycloneDX 1.6 JSON/XML 均 58 个顶层组件、57 项声明存在、1 项缺少声明；configSchemaVerified=true、licenseInventoryCollected=true，其余安全、合规、兼容、启动和容器创建标志 false。维护者明确授权后 Squash 合入 main 847d7d399c5f35bd06fa4d38488bb8f583c1fbce，合并树 4f676d076b7f26b27dfdfdef0bd909dc2d2bfee7 与验收树完全一致。仅关闭固定 Broker XSD 与元数据统计专项。

新增独立组件级许可证据审核入口，复用本机固定官方双 ZIP 及已验收镜像 sha256:43e47ec92787b437e9695763ef86e901bf8ff50816a5c7e541206ceb49d6fa7f 的实际库存：仅提取 JSON/XML 两份 SBOM、四份 Broker 第三方许可材料和 RBAC LICENSE 共 7 项（固定预计 288444 字节），先逐项核对长度与 SHA-256，再读取两份 SBOM。Windows 固定系统 PowerShell 只读 XML 解析，Base64 标准输入、无 shell、无 profile、禁止 DTD/外部解析，15 秒及 2 MiB 输出上限。依据 [CycloneDX 1.6 JSON Schema](https://github.com/CycloneDX/specification/blob/1.6/schema/bom-1.6.schema.json) 与 [XSD](https://github.com/CycloneDX/specification/blob/1.6/schema/bom-1.6.xsd) 的 licenseChoice，独立投影顶层组件的 type/group/name/version/purl/bom-ref，保留原许可 ID、名称、表达式及 acknowledgement；不解析表达式语义，不下载许可 URL。拒绝重复身份或 BOM 引用、非法/控制字符、混合许可表达式、额外或篡改材料及越界数量；组件和许可排序使用显式比较器，不改变原值。同一身份以完整投影逐项比较，区分缺失组件与空许可声明，输出 missingJson、missingXml、mismatches、components；即使计数相等也不伪造身份或声明一致性。真实固定入口必须仍为 JSON/XML 各 58 项、各 1 项缺失，否则拒绝。

协作 Linux Node.js 22.16.0 实际新增专项 9 项，8 通过、0 失败/取消、1 个 Windows 原生 XML 投影测试按平台跳过（193.742974ms）；两份 MJS node --check 通过。与远端原中文扫描器 Git Blob 3b0b0a862ca3b15018d8fbd04cbb8f1eceb99cd9 一致的实际扫描器在两份候选及空根配置占位的隔离目录检查 8 文件通过。局部 TypeScript 5.8.3 配本地 Node 类型执行 checkJs，仅报告三个未恢复的动态导入模块缺失，不代表正式类型检查。实测文件 Git Blob：审核 4d776a1ad9228fffe12c992b826b86adb4a6f6d0，测试 05d2524f80d15fdbd682e0951a9d9d5206e2bd86；远端创建的 Blob 已匹配。错误复盘全文重新获取并筛查相关 E-103/E-143/E-176/E-187/E-220/E-238 等条目，未逐段全文通读。协作没有实际 ZIP、Windows PowerShell、固定 pnpm/Vite+；缺少声明组件身份目前未知。

该报告仅比较限定的组件和声明字段，不证明完整 CycloneDX Schema、全部依赖覆盖、许可证合法性、许可文本内容合规、许可义务满足、RBAC/JRE 传递组件或运行安全。五份许可文本仅核对固定摘要，未完成逐项人工审阅；不根据 PURL/名称猜测缺失许可证、不自动写入风险接受。licenseReviewComplete、imageSecurityVerified、extensionCompatibilityVerified、startupAdmitted、brokerStarted、containersCreated 均 false。保留既有 XSD 通过证据，不重复构建、镜像导出、XSD 核验或历史 JRE 漏洞扫描。运行隔离及扩展兼容仍待独立完成，不创建或启动容器，不开放生产网络、真实设备或写入；SP-B01～08 不关闭。

## 2026-12-08 · A9-14b2 组件许可证据实测与上游补证

维护者 Windows 在 PR #287 初始候选执行专项 9 项，8 通过、0 失败/取消、1 个非 Windows 平台拒绝专项跳过（751.7559ms），真实 Windows 原生 XML 投影、多许可、缺失项与 DTD 拒绝通过。共享配置 11 个 TSConfig 消费端、中文 646 个自有文件、Vite+ 格式化后 798 个格式文件/611 个受检文件零警告、Lint 与类型错误、112 份 Markdown 和 Git 差异检查通过。真实固定许可证据审核返回 SPARKPLUG_BROKER_LICENSE_EVIDENCE_COLLECTED，退出码 0。候选 ID sha256:43e47ec92787b437e9695763ef86e901bf8ff50816a5c7e541206ceb49d6fa7f，7 项材料 288444 字节，JSON/XML 顶层组件各 58 项，完整身份及许可声明投影逐项匹配，差异 0；各 1 项缺失许可声明，身份完全相同。原始 JSON 单行（不含换行，UTF-8 26754 字节）SHA-256 96ce8b940db15b4cf73ba7eff9d8e991db635e204b915b655b59a13a6a4b3963；来源为维护者提供的实际 Windows 控制台记录，不冒称协作环境重新执行。完整组件数组按原字段与数组顺序、UTF-8 紧凑 JSON 序列化 SHA-256 为 629cfb643fb067ed0c19c5f8f592a1af38bc12cc61f57662bcd82ae9dd27e106。

本轮日志未包含 git commit/push，远端 PR #287 在补录前仍为 12899920aa658fab7d32c98a8fe8fd849f95d3f6；不能证明本地格式化结果已经进入远端文件树。维护者已授权继续及合并，但先同步本地格式差异，核实最终提交后再执行 Squash。当前仅补录文档，原两份已实测 MJS、命令、测试和依赖均未改变；PR 保持 Draft，Assignee adui-dev，不要求重复已通过的许可证据提取、XSD、构建、导出或 JRE 扫描。

唯一缺失项为 javax.annotation:javax.annotation-api:1.3.2，PURL 与 BOM Ref 均为 `pkg:maven/javax.annotation/javax.annotation-api@1.3.2?type=jar`，type=library；原 JSON/XML 声明为空数组，禁止修改固定 SBOM 或补写成上游实际声明。2026-12-08 通过 GitHub 仓库固定标签 `1.3.2` 读取[发行 POM](https://github.com/javaee/javax.annotation/blob/1.3.2/pom.xml)（Git Blob `0c982b4446ef067de04111a88db82c5665f0d9c0`，14478 字节）、[LICENSE](https://github.com/javaee/javax.annotation/blob/1.3.2/LICENSE)（Git Blob `b1c74f95ede8b5e0701e88137e3aecd726b6031f`）和[Generated.java 版权头](https://github.com/javaee/javax.annotation/blob/1.3.2/src/main/java/javax/annotation/Generated.java)（Git Blob `f14d31038e564e986129146b96d65fcd00668edf`）。POM 精确声明版本 1.3.2，许可名为 CDDL + GPLv2 with classpath exception；LICENSE 包含 CDDL 1.1、GPLv2 及 Classpath Exception；该源文件版权头明确 CDDL 或 GPLv2 的选择及该文件适用的 Classpath Exception。Apache Maven [3.9.13 依赖记录](https://maven.apache.org/ref/3.9.13/maven-embedder/dependencies.html) 对精确坐标的许可名称一致。可将 `CDDL-1.1 OR GPL-2.0-only WITH Classpath-exception-2.0` 作为源材料支持的待审查表达式，而非原 SBOM 字段、整个 JAR 全部文件的自动许可证结论或项目选择；适用范围、其他文件版权头及义务须进一步核实。Maven Central 精确 POM 直读未成功，未下载或比对单独发行 JAR，更未核验候选 fat JAR 内该组件的所有原始版权材料。上游许可身份补证完成，实际制品许可义务与再分发准入未完成。

当前处置边界：非生产独立本机实验，仅保留原固定候选与来源材料；不推送镜像、不发布发行制品、不将第三方 JAR/ZIP/许可补证副本加入产品依赖或根构建上下文。后续再分发前分别核对真实 Broker 五份许可材料、扩展传递依赖及固定 JRE 的许可/NOTICE、适用许可选择、源码提供及声明保留义务。现有 GitHub 上游 LICENSE 不能替代实际镜像内许可文本；此前材料仅摘要核验。真实报告 licenseInventoryCollected=true，但 licenseReviewComplete、imageSecurityVerified、extensionCompatibilityVerified、startupAdmitted、brokerStarted、containersCreated 均 false；本轮不改变任何门禁。该技术评审不是法律合规意见。

下一批隔离候选集中推进：复用 `scripts/sparkplug-broker-build-identity.mjs` 的固定基础/候选身份门禁、`scripts/docker-opcua-lab.mjs` 的本机 Docker Runner 和既有 MQTT 停止态资源台账设计，不再独立重复内容取证。先实现纯编排模型及负向回归：唯一随机会话资源标签、固定镜像 ID、默认 `/bin/false` 禁止启动、独立 internal bridge 网络、无宿主发布端口、非 root 10000:10000、只读根、cap_drop ALL、no-new-privileges、禁 privileged/设备/host namespace/Docker Socket/宿主可写挂载、有限 CPU/内存/PID、禁止自动重启、秘密与可写目录受控临时空间。未来实际停止态创建与运行态检查分离；创建之前需明确授权与环境安全复核，检查容器、网络、挂载及资源标签的实际 Docker inspect 结果、异常回收与无残留，不能仅以静态模型宣称隔离通过。实际 RBAC 加载、匿名拒绝、扩展兼容、SP-B01～08 与协议 Will 验收须在真实安全准入和单次运行授权后执行；本轮没有实现或执行隔离代码、未创建/启动容器、无生产设备或写入。

## 2026-12-08 · A9-14b2 许可证据验收关闭与停止态隔离候选

维护者 Windows 在 PR #287 补录文档后完成 Vite+ 798 个格式文件/611 个受检文件零警告、Lint 和类型错误，112 份 Markdown 与 Git 差异检查通过。最终提交 fb6a71e31895bda936a7e8fdcf33f0babce57827 已推送，三份 MJS 排版差异经审查未发现业务逻辑或断言变化；经维护者明确授权 Squash 合入 main eec502f103c08fab0ed3729d5662666d63fd3d9e，合并树 cdd76dd44a277bc97ff2b35210789a6dae04f98a 与验收树一致。沿用前次真实许可证据 58 项逐一一致、零差异及 javax.annotation-api 1.3.2 上游补证，不冒称最终提交再次执行真实取证。完整制品许可、镜像安全、扩展及启动准入仍未通过。

A9-14b2 新增独立停止态资源验收候选（FR-003/004/007、NFR-001/003/005/006 实验范围）：真实入口仅接受唯一显式参数 `--confirm-sparkplug-stopped-only`，复用原本机 Docker Desktop Runner、固定候选 ID 43e47ec9… 与基础身份审核，额外绑定独立内容取证实际平台 Manifest sha256:c37f41fef9e7790d107eb5b81108b8b388913d99f0a6a96ce534f06bf2a6cdc5（[Moby containerd GetImage](https://github.com/moby/moby/blob/master/daemon/containerd/image.go) 与 [container inspect API](https://github.com/moby/moby/blob/master/api/types/container/container.go) 区分目标 ID 与平台 Manifest；实际 Docker 版本行为仍待核实）。独立随机 128 位会话名和固定作用域标签；先按标签和名称前缀查容器、网络、卷残留，有残留拒绝任何创建及删除。只创建一个 internal bridge IPv4 网络，检查后再创建一个 `--pull=never`、linux/amd64、入口 `/bin/false` 的未启动容器。非 root UID/GID 10000、只读根、ALL capabilities 移除、no-new-privileges、private IPC/cgroup、runc、512 MiB 内存与同等 memory-swap、1 CPU、128 PID、禁止重启及健康检查、停止态 log-driver=none；仅声明 /tmp 32 MiB、data 64 MiB、log 32 MiB 三个 noexec/nosuid/nodev tmpfs，无发布端口、host namespace、设备、宿主挂载、Docker Socket、环境覆盖、秘密文件和数据卷。实际 inspect 检查容器 ID、名称、标签、目标 ID、平台 Manifest、从未启动状态及配置；允许创建态网络 ID 空表示但不视为实际运行网络证据。

协作 Node.js 22.16.0 实际新专项 10/10（147.571264ms），零失败、取消、跳过；两份 MJS node --check 通过。原中文扫描器 Git Blob 3b0b0a862ca3b15018d8fbd04cbb8f1eceb99cd9 在独立目录的两份候选及根配置占位实际检查 8 个文件通过。局部 TypeScript 5.8.3 checkJs 首次报告异常断言回调 unknown；加 Error 类型收窄后仅剩三个未恢复的动态导入模块缺失（非正式类型检查）。实际源码 Blob bf730594a40c92bb29087bb8f5e7ed7b3de42917、测试 ed8e0956c9d1ddaf29229a7318eafd5332c807b8 已匹配远端 Blob；真实 Docker 未执行。错误复盘全文已取得并核对 E-103/E-143/E-176/E-187/E-219/E-220/E-221/E-222/E-228/E-235/E-237/E-238 等相关条目，未完成逐段全文通读。协作环境缺少固定 pnpm/Vite+ 和真实 Docker。

停止态配置及回收证据不是实际挂载权限、网络隔离或 JVM/扩展加载证明。512 MiB/1 CPU/128 PID 为停止态实验建议限额，未作 HiveMQ 性能容量承诺；后续真正运行须单独核对 Java 写入目录、JVM 资源、独立秘密租约、扩展和许可义务及镜像安全，独立取得启动授权，不能启动本停止态容器（入口固定 /bin/false，日志关闭）。SP-B01～08 不关闭，不接入现场或开放写入，不重建/重新导出镜像、不重复 XSD、许可证据提取或历史 JRE 扫描。

## 2026-12-08 · E-239 停止态网络核验修复候选

维护者 Windows 在 PR #288 初始候选实际停止态专项 10/10（180.1878ms），零失败/取消/跳过；共享配置 11 个 TSConfig 消费端、中文 648 文件、Vite+ 800 格式文件/613 受检零警告、Lint 与类型错误、112 份 Markdown 和 Git 差异检查通过。三份格式化提交 `1623ac080ecf1df09c3520b4a4538061f57e1bf9` 已推送并核对远端。实际 `pnpm run sparkplug:broker:stopped --confirm-sparkplug-stopped-only` 报告重复前缀的独立网络身份或隔离不匹配，退出 1，未取得停止态验收。按控制流故障位于网络创建后的校验，未进入容器创建；未报告回收失败，不代表独立现场残留复核已取得。

原 verifyNetwork 将十余项检查合并，`!empty(network.Options)` 拒绝所有非空选项。Docker 官方 [dockerd 默认网络选项](https://docs.docker.com/reference/cli/dockerd/#default-network-options) 明确给出自动注入 host_binding_ipv4=127.0.0.1、MTU=1234 的 inspect 示例；[bridge 文档](https://docs.docker.com/engine/network/drivers/bridge/#options) 定义两者用途；[Moby createNetwork](https://github.com/moby/moby/blob/master/daemon/network.go) 已获取源码 Blob `efa72c13f57d604a53f89a1a6259e68b6496a3d6`，确认 daemon DefaultNetworkOpts 与 create.Options 合并后返回 DriverOptions。此为已验证的兼容缺陷，但实际 Windows 网络 inspect 原始字段未提供，不能断言它是现场唯一根因。

仅在已格式化的远端源码补入限定兼容与诊断：Options 仅接受空表示或 MTU 字符串 0/576～65535、默认端口绑定 127.0.0.1/0.0.0.0；未知选项（包括 nat-unprotected）、非法值和数组均拒绝，不回显外部字段名或值。默认绑定地址的兼容只针对该停止态无端口发布契约，不意味着许可发布端口。创建明确 `--ipv4=true` 并要求实际 EnableIPv4=true，保持 Internal=true、EnableIPv6=false、bridge/local、Ingress/Attachable=false、精确身份和网络成员检查，增加固定字段诊断，消除内部重复前缀。其他容器、启动、镜像、资源回收逻辑、依赖和质量脚本不变。

协作 Node.js 22.16.0 从上一次已核验的原始未格式化 Git Blob `bf730594a40c92bb29087bb8f5e7ed7b3de42917` / `ed8e0956c9d1ddaf29229a7318eafd5332c807b8` 恢复局部源码；旧测试 10/10。新增文档默认选项正向用例在旧代码实际复现相同通用错误（0/1），应用同样逻辑补丁后 13/13（152.716296ms），零失败、取消、跳过；两份 node --check 及原中文检查器独立 8 文件通过。局部 TypeScript 5.8.3 checkJs 仅三个未恢复动态导入模块缺失，不是正式类型检查。局部实测源码 Blob `e07aba79ef46790157852e8744b511d23b8b45f9`、测试 `9906f94e565317bff70d1db8c2bfba6ea36b67a0` 为未格式化基线的修补版本；远端在维护者格式化基线上施加相同逻辑和用例，保留原格式，不冒称完整文件字节一致。错误复盘全文已获取并核对相关 E-187/E-204/E-219/E-222/E-235/E-238，未完成逐段全文通读。协作无真实 Docker、固定 pnpm/Vite+。

PR #288 保持 Draft、Assignee adui-dev，E-239 待真实复验。新代码可定位不匹配的固定字段，但不能宣称现场故障已解决。Windows 定向执行 `pnpm run test:sparkplug:broker:stopped && pnpm run messages:check && vp check --fix && vp check && pnpm run docs:check && git diff --check`，预计 13/13；通过后维护者显式重试一次 `pnpm run sparkplug:broker:stopped --confirm-sparkplug-stopped-only`。脚本仍先查询旧残留，失败时保留诊断，不强制删除或自动重试。未完成真实停止态隔离、完整许可、安全、扩展或启动门禁；不启动 Broker、不重建/扫描/导出镜像、不重复许可证据或 XSD。

## 2026-12-08 · A9-14b2 停止态验收关闭与临时凭据租约候选

维护者 Windows 在 PR #288 修复候选 5ee36464 实际通过停止态专项 13/13（187.6792ms）、零失败、取消及跳过；中文 648 文件、Vite+ 800 个格式文件/613 个受检文件零警告/Lint/类型错误、112 份 Markdown 和 Git 差异检查通过。最终格式提交 9a4b043b6885720f6220970f4f5d036e8df38294 已推送，两份 MJS 格式差异经审查未发现业务语义或断言变化。该提交对应真实固定镜像 sha256:43e47ec92787b437e9695763ef86e901bf8ff50816a5c7e541206ceb49d6fa7f 返回 SPARKPLUG_BROKER_STOPPED_ISOLATION_VERIFIED、退出码 0；containersCreated=1、networksCreated=1、resourcesReclaimed=true、residualResources=false、stoppedIsolationVerified=true。runtimeIsolationVerified、secretFilesCreated、licenseReviewComplete、imageSecurityVerified、extensionCompatibilityVerified、startupAdmitted、brokerStarted 均 false。经维护者明确授权 PR #288 Squash 合入 main 7085653d3de4b4c921069707e63ead85d3d7a5ae，Git Tree 214a990df48afa1d3f0cb5e8fc93f16f2b82ae85 与验收树完全一致。E-239 实机验收阻塞关闭，不推断首次失败的唯一字段或根因。

A9-14b2 新增独立 Sparkplug 临时凭据租约与真实 Windows 主机核验入口，复用原已评审 RBAC 生成器，不改变固定 Topic、QoS、保留消息、角色及哈希策略。将现有 MQTT NTFS 权限探针的固定 PowerShell 程序抽取为内部协议白名单配置；保持 MQTT 双文件目录、生成脚本、参数及输入逐字一致，不对外开放任意策略。Sparkplug 独立随机临时目录仅允许 scada_sparkplug_gateway_password、scada_sparkplug_edge_password、credentials.xml 三个固定文件；真实 Windows 仅允许固定本机 NTFS，目录不得包含重解析点，目录及空文件所有者/ACL 仅当前用户和 SYSTEM，先保护空目录并独占创建、核实全部三个空文件后才生成两个独立 32 字节随机口令（规范 43 字符 Base64url）；不接受外部口令、文件名或路径。固定 PBKDF2-HMAC-SHA512、210000 次迭代、每用户独立 32 字节盐、64 字节派生哈希；独立重算并恒时比较角色哈希，XML 只含哈希不含明文。通过原独占文件句柄写入、按实际长度回读比较，核对 dev/ino、单硬链接及长度；关闭全部句柄后返回内部租约，真实 CLI 立即按身份精确回收，只删除本次文件及空目录，不递归删除、拒绝未知和硬链接替换对象。固定阶段错误脱敏，报告不含口令、哈希、路径或外部原始异常；不将秘密传入子进程命令、环境或 Docker。

协作 Linux Node.js 22.16.0 实际新增专项 11/11（1589.261479ms），零失败、取消、跳过，包括固定 PowerShell 路径输入、三文件权限、协议白名单隔离、固定诊断、真实临时文件读写、哈希复核、五阶段权限失败回收、写入前篡改、外来文件及硬链接拒绝、CLI 参数拒绝、非 Windows 真实入口拒绝。原中文检查器在隔离目录实际检查 10 个自有或占位配置文件通过；三份 MJS node --check 及本地 TypeScript checkJs 通过（使用本地 Node 类型，非正式 Vite+）。对与 main 完全一致的原 MQTT NTFS 源码 da7e33006664f0343825f749a00ad9f6594e0f14 和新版本实际执行注入端口，旧/新 MQTT 权限脚本、命令参数、标准输入及固定角色阶段一致。三份最终实测 Git Blob 已核对：秘密租约 21fd088218107ab6deefb3425464638641aeb833、测试 8f5496d845245064afe5ef2534f7ed6606743ce9、共享权限 35d80de15d965f761a8d2fa752f6fb3180aa2a50；原 RBAC Blob ccb8cebfc2a7646afc38946f2af0f09de3983d77 原样保留。错误复盘全文已取得并核对相关条目，未逐段全文通读。协作环境无实际 Windows NTFS、Docker、固定 pnpm/Vite+，原 MQTT NTFS 与 RBAC 全部专项尚待维护者集中回归，不冒称运行。

该阶段仅验证主机侧一次性凭据文件的 ACL、内容与回收，不是容器 UID 10000 文件访问、Docker 挂载、Java 内存/文件行为、实际 Broker 认证/授权或运行隔离验收。回收为逻辑删除，不承诺 SSD、备份或 JS 字符串内存的安全擦除，不抵御本机管理员、同用户恶意并发或进程强制终止。测试使用独立短命随机测试口令、注入的权限替身与本地临时文件，不是 Windows ACL 实测；真实入口不会以 POSIX 模式降级。现有固定候选镜像和停止态入口不改变，不重建、导出、扫描镜像，不重复 XSD、许可或停止态验收；不创建容器、不运行 Broker、不接入现场设备。完整许可义务、镜像安全、扩展兼容、SP-B01～08 与启动准入仍未关闭，下一批须独立准备受控只读挂载和扩展配置兼容证据。

## 2026-12-08 · A9-14b2 临时凭据实机关闭与只读挂载候选

维护者 Windows 在 PR #289 完成新租约专项 10 通过/1 个非 Windows 平台跳过/0 失败（1197.583ms）、RBAC 4/4、原 MQTT NTFS 8/8，合计 22/23、无失败；11 个 TSConfig 消费端、中文 650 文件、Vite+ 802 个格式文件/615 个受检文件零警告/Lint/类型错误、112 份 Markdown 与 Git 差异检查通过。最终三份格式提交 9c7ba6ef2b989eef9c485dc38a46b5653704e8ac 已推送，经实际差异审查未发现业务逻辑变化。真实 Windows SPARKPLUG_BROKER_SECRET_LEASE_VERIFIED 退出码 0，secretFilesVerified=3，directoryProtected、independentRolePasswords、rbacHashesVerified、readbackVerified、secretsReclaimed 均 true；Docker 挂载、完整许可、镜像安全、扩展兼容、运行隔离、启动及容器创建仍 false。经维护者明确授权 PR #289 Squash 合入 main 074aa9b877fef779227383b55a62753bbba1d323，合并树 bc624cc69876938a834e51a1d46109f85689ba22 与验收树一致。

A9-14b2 只读凭据挂载候选：新增 `scripts/sparkplug-broker-mount.mjs`，复用真实 Windows NTFS 临时租约、固定候选镜像身份、已验收停止态 Runner 与精确回收。只允许该租约下固定 credentials.xml 单文件，以 `--mount type=bind,src=...,dst=/opt/hivemq/extensions/hivemq-file-rbac-extension/conf/credentials.xml,readonly,bind-propagation=rprivate` 注入。拒绝 UNC、相对路径、路径穿越、CSV 注入、非固定名称、旧凭据目录及明文角色口令文件。按原 MQTT 已审核表示核对 Windows 盘符路径及 `/run/desktop/mnt/host/`、`/host_mnt/` 的精确映射。要求 HostConfig.Mounts 恰为一个固定只读 bind、rprivate、不可自动创建源路径，实际 Mounts 唯一固定目标且 RW=false，允许原三处 tmpfs 声明，不接受未知、重复、额外或可写挂载。默认原停止态模式仍禁止全部宿主绑定。保留固定 `/bin/false`、internal 网络、固定身份、非 root、无端口、资源限额和原回收台账；不调用 start/run/exec/cp。新增独立显式入口，默认 ready 只执行替身测试。

协作 Node.js 22.16.0 实际执行新增独立 `sparkplug-broker-mount.cases.mjs` 8/8（133.958211ms），零失败、取消、跳过；新模块与新测试经 node --check，远端 Blob 分别 f84d2a3c1a1dc69efd5edf05c999a557d2e5ad02、07ef9fdaff0870bbe0086e3809ba520c591f4223，与实测字节一致。另从 GitHub 实际 Blob 944a732f093a89d5757a1f74378c0cd6bef385be/05e5cf0fa024c1a3c68243d1867f550cad556807 读取改后停止态源码和用例，在 V8 隔离环境以模拟 Node Buffer/深比较/断言端口执行 15 项通过、0 失败；显式排除 1 个真实 CLI 子进程用例，非 Node 原生测试。租约同内容复核 Blob 8113047874eee09d714ca179d183b6cb380c9bf3 与对应新增测试 afc61a5055426d76b84b07ac2c5604d9a4156297 尚未在完整 Node 仓库运行。协作环境无法解析 github.com 以拉取完整工作区；固定 Vite+、全仓中文门禁、文档检查、真实 Windows/Docker 联动及完整相关回归待维护者执行。错误复盘全文已获取并筛查相关条目，未逐段全文通读。

本批只验证 Docker 停止态挂载声明及主机租约联动，不能证明实际挂载可读性、UID/GID 10000 读取权限、JVM 文件访问、扩展配置解析/归档、认证或运行隔离。上游现代路径已在前批核实，旧路径覆盖仍须实际启动前独立检查。源文件权限沿用已通过的 Windows NTFS 核验，不修改全局 Docker 配置、不重新构建、导出或扫描镜像、不重复已独立验收的 XSD、许可和主机真实租约入口，不启动 Broker、不连接真实设备、不开放写入，完整许可、安全和 SP-B01～08 不关闭。临时文件逻辑删除不代表安全擦除，不能抵御同用户恶意并发或强制终止。

## 2026-12-08 · A9-14b2 只读凭据挂载入口阻塞与修复候选

维护者 Windows 在 PR #290 的旧代码上实际通过挂载 8/8、停止态 16/16、临时凭据 11 通过/1 个非 Windows 平台跳过，合计 35 通过、0 失败；共享配置 11 个 TSConfig 消费端、中文 652 文件、Markdown 112 份及 Git 差异检查通过。格式提交 8536856259fa2775baac2a9b29a19a018c5136cb 已推送。Vite+ 804 格式文件/617 受检文件仍有一条 eslint(no-control-regex) 警告，真实挂载入口在动态导入停止态模块时报告 unsettled top-level await、退出 13；维护者再次拉取仍为同一旧提交，重复验证未取得新的挂载证据。不能宣告本批验收通过。

E-241/E-242 修复候选：将原挂载错误类型、目标、来源校验、参数构造及双层挂载核验移至无副作用的 `scripts/sparkplug-broker-mount-contract.mjs`；停止态模块只依赖共享契约，原挂载 CLI 保留旧导出及显式确认参数，消除 CLI 顶层 await 动态导入与反向静态依赖的循环。来源检查逐码元拒绝 ASCII 0～31 和 127，原 CSV/路径/只读检查保持不变；不关闭 Lint 规则。

修复后协作 Node 挂载专项 10/10、四份 MJS 语法通过；旧代码正确确认参数负向回归实际复现退出 13。证据范围及复验命令见 [验收记录](VALIDATION.md)。

PR #290 保持 Draft，Assignee adui-dev；不改变固定镜像、权限租约、停止态入口 /bin/false、internal 网络、只读单文件绑定、精确回收或生产安全门禁，不新增依赖，不启动 Broker，不重复镜像构建、内容导出、漏洞扫描或已通过的独立主机凭据验收。

## 2026-12-08 · A9-14b2 只读挂载验收关闭与独立凭据读取候选

维护者 Windows 快进至 PR #290 修复提交 `08d49577e21edbac6ce6a42f1778c5cfa52cf1eb`，挂载 10/10（282.2611ms）、停止态 16/16（174.8592ms），零失败、取消和跳过；沿用旧提交未改变的临时凭据 11 通过/1 平台跳过，累计 37 通过/1 跳过。共享配置 11 个 TSConfig 消费端、中文文案 653 文件、Vite+ 805 个格式文件/618 个受检文件零警告、Lint 与类型错误、112 份 Markdown 及 Git 差异检查通过。格式化后工作区干净，无新增格式提交。真实固定候选镜像挂载返回 SPARKPLUG_BROKER_CREDENTIAL_MOUNT_VERIFIED、退出 0，唯一绑定、停止态隔离、Docker 资源及秘密回收均 true、无残留、明文口令未挂载；实际凭据读取、运行隔离、完整许可、镜像安全、扩展兼容、启动准入及 Broker 启动均 false。E-241/E-242 按 Windows 实测关闭。经维护者授权，PR #290 Squash 合入 main `c605703b6111353f94f000c16dad6d1c512394ae`，Git Tree `cd7ac07aa7d2e37fa6f2713df81d0472ec46e3f9` 与验收提交完全一致。

新增独立读取探针候选 `scripts/sparkplug-broker-read.mjs`，复用已验收固定 Image ID/平台清单、Windows NTFS 三文件租约与双层挂载契约。不修改原停止态 `/bin/false` 入口。真实入口只在 Windows 接受唯一参数 `--confirm-sparkplug-credential-read`，不接受用户镜像、命令、路径或设备目标。单次随机会话、同范围残留预检、唯一只读 credentials.xml、`--network=none`（不创建网络）、UID/GID 10000、只读根、ALL capabilities 移除、no-new-privileges、private IPC/cgroup、runc、64 MiB 内存与等额 memory-swap、0.5 CPU、32 PID、禁止健康检查、重启和日志，不发布端口、不挂载明文角色口令。固定镜像默认禁止 Broker 启动；新探针唯一例外覆盖入口为固定 `/bin/sh -c` 程序，仅调用固定 Linux id/stat/sha256sum，无 Java、HiveMQ、协议进程或外部命令注入。创建后核对真实容器身份、固定命令、环境、权限、网络和挂载，再启动一次性读取探针，退出后再次核验隔离和退出状态。

再次取得 HiveMQ File RBAC 4.6.20 固定提交 7d52639009d67abb65149aac3643872bbae69d88 的 [ConfigResolver](https://github.com/hivemq/hivemq-file-rbac-extension/blob/7d52639009d67abb65149aac3643872bbae69d88/src/main/java/com/hivemq/extensions/rbac/file/configuration/ConfigResolver.java)（Blob 6a293e88a422eb0b1bd69d3d76dd148848f7ee0b）及 [ExtensionConstants](https://github.com/hivemq/hivemq-file-rbac-extension/blob/7d52639009d67abb65149aac3643872bbae69d88/src/main/java/com/hivemq/extensions/rbac/file/ExtensionConstants.java)（Blob 2487e69a53f7375335a049da3141fbe7b038c1ef），确认旧凭据 credentials.xml 与旧扩展配置 extension-config.xml 均在存在时优先。探针确认扩展目录可遍历、两处旧路径不存在且不是悬空链接、现代两个固定 XML 为非符号链接普通文件；实际读取凭据（1～65536 字节）和固定扩展配置（286 字节）的 SHA-256。仅捕获严格两行私有输出，与租约初始回读摘要及自有固定扩展配置摘要分别匹配，不将摘要写入最终报告或日志，不将摘要、口令作为命令参数或环境变量。租约新内部 assertCredentialDigest 在原身份、长度、摘要复核之后比较同一租约，回收后再复核租约才释放。只处理确切会话、名称和镜像身份一致的容器，启动失败仅停止已经确认属于本次的固定探针，不强制删除；未知资源、回收失败或残留不报告通过。

新专项协作 V8 替身 11/11，两个 CLI 子进程、新租约摘要回归及正式 Windows 质量/真实读取均待验收，详见 [验收记录](VALIDATION.md)。

本批只证明限定探针内读取和文件路径契约，不证明 HiveMQ/JVM 实际读取、XML schema 完整合法、扩展 ABI、配置重载或归档行为、RBAC 认证授权和 Will、Broker 运行隔离、完整许可与镜像安全。未单独取得启动准入和授权时，licenseReviewComplete、imageSecurityVerified、extensionCompatibilityVerified、runtimeIsolationVerified、startupAdmitted、brokerStarted 均保持 false；SP-B01～08 不关闭，不启动 Broker、不接入真实设备、不开放写入或生产网络。探针使用的 Ubuntu coreutils 在固定镜像实际可用性待实机核验，缺失即失败，不拉取替代镜像、不扩大权限或改 ACL。

## 2026-12-08 · A9-14b2 凭据读取验收关闭与独立 JVM 预检候选

维护者 Windows 在 PR #291 完成读取 13/13、凭据租约 12 通过/1 非 Windows 平台跳过、挂载 10/10，合计 35 通过/1 跳过/0 失败；11 个 TSConfig 消费端、655 个中文文案文件、Vite+ 807 格式文件/620 受检文件零警告、Lint 与类型错误、112 份 Markdown 及 Git 差异检查通过。最终格式提交 `f699cb1698cc63e4020cb0a29fda926a95c35e90` 已推送，三份 MJS 差异审查仅格式调整，未发现业务或断言变化。真实固定镜像读取返回 SPARKPLUG_BROKER_CREDENTIAL_READ_VERIFIED、退出 0，UID/GID 10000:10000、单文件只读绑定、同一凭据与固定扩展配置读取、两旧路径不存在、资源和秘密回收均通过；无网络创建、无残留、无明文口令挂载。运行隔离、完整许可、镜像安全、扩展兼容、启动准入、Broker 启动仍 false。经维护者授权 PR #291 Squash 合入 main `7046d2b4d037415cc28bef89a224354875dbbbc9`，Git Tree `2193c7a550b2a5cb8455377e256b48215c3beedb` 与最终验收提交一致。

新增 `scripts/sparkplug-broker-jvm.mjs` 独立 Windows 确认入口，只允许 `--confirm-sparkplug-jvm-preflight`。复用已验收固定镜像及清单、NTFS 三文件租约、同一 XML 单文件只读挂载、无网络模式、UID/GID 10000、只读根、全部 capability 移除、no-new-privileges、private IPC/cgroup、runc、无端口、无日志、无重启、精确回收。只在新模式允许专用 `/tmp` 16 MiB noexec/nosuid/nodev tmpfs、256 MiB 内存及等额 memory-swap、1 CPU、64 PID、60 秒执行超时。原 Shell 读取模式的固定命令、64 MiB 内存、0.5 CPU、32 PID、无 tmpfs 和报告不变；两模式共享内部编排，不提供任意命令、路径、镜像或 JVM 参数注入端口。

已重新读取 HiveMQ File RBAC 4.6.20 固定提交 7d52639009d67abb65149aac3643872bbae69d88 的 [XmlParser](https://github.com/hivemq/hivemq-file-rbac-extension/blob/7d52639009d67abb65149aac3643872bbae69d88/src/main/java/com/hivemq/extensions/rbac/file/configuration/XmlParser.java)（fd5c2fe70390fa683e724d1632ad5816ea191475）、[ConfigCredentialsValidator](https://github.com/hivemq/hivemq-file-rbac-extension/blob/7d52639009d67abb65149aac3643872bbae69d88/src/main/java/com/hivemq/extensions/rbac/file/configuration/ConfigCredentialsValidator.java)（80fa3d78bf4bf3ec92f2debedb51298e6e25684c）、[FileAuthMain](https://github.com/hivemq/hivemq-file-rbac-extension/blob/7d52639009d67abb65149aac3643872bbae69d88/src/main/java/com/hivemq/extensions/rbac/file/FileAuthMain.java)（d6f45859d8c7a78c76138b90da4111fe016431ee）、[Hashing](https://github.com/hivemq/hivemq-file-rbac-extension/blob/7d52639009d67abb65149aac3643872bbae69d88/src/main/java/com/hivemq/extensions/rbac/file/utils/Hashing.java)（467d5f1b775390c760344e508209b74cf89c2566）、[CredentialsConfiguration](https://github.com/hivemq/hivemq-file-rbac-extension/blob/7d52639009d67abb65149aac3643872bbae69d88/src/main/java/com/hivemq/extensions/rbac/file/configuration/CredentialsConfiguration.java)（3838b3def5cb317b6f1fb67cb8c95323d3bb064e）及 [ConfigArchiver](https://github.com/hivemq/hivemq-file-rbac-extension/blob/7d52639009d67abb65149aac3643872bbae69d88/src/main/java/com/hivemq/extensions/rbac/file/configuration/ConfigArchiver.java)（56675f74480a554e86abf36f7c8363626182eaa6）。固定源码中首次 init 读取凭据，不归档；后续定时任务在当前配置有效且文件未修改时跳过，读取到有效变更后才尝试归档旧配置到扩展根 credentials-archive，IOException 记录警告后仍应用新配置。故本实验继续不可变凭据、不允许热重载或可写归档目录；这属于源码证据，不是实际扩展生命周期或归档负向验收。

局部证据及集中验收见 [验收记录](VALIDATION.md)。

独立 URLClassLoader 的链接和 XML 解析不等价于 HiveMQ 实际扩展装载器、SDK Services 生命周期、定时任务、日志、归档、RBAC 认证/授权或 Will。licenseReviewComplete、imageSecurityVerified、extensionCompatibilityVerified、runtimeIsolationVerified、startupAdmitted、brokerStarted 均保持 false，SP-B01～08 仍待独立验证。不得据 JVM 预检成功自动授权 Broker 启动。无需重建镜像、重复扫描/导出或重新安装依赖；不接入真实设备、不开放写入。

## 2026-12-08 · A9-14b2 JVM 实机验收关闭与运行准入评审

维护者 Windows 在 PR #292 完成 Node 原生读取及 JVM 专项 20/20（459.7939ms），零失败、取消、跳过；共享配置 11 个 TSConfig 消费端、中文文案 657 文件、Vite+ 809 个格式文件/622 个受检文件零警告、Lint 与类型错误、112 份 Markdown 及 Git 差异检查通过。最终格式提交 `7b6509a573a467b57744b8c258bc35a977e4af7f` 已推送，三份 MJS 差异审查仅格式调整。真实固定镜像 JVM 报告 `SPARKPLUG_BROKER_JVM_PREFLIGHT_VERIFIED`、退出 0；UID/GID 10000、两份 XML 读取、两处旧路径不存在、实际解析、SDK 链接、2 用户/2 角色/10 权限、哈希金样、缺失用户负向对照、无归档、资源与秘密回收均通过。无网络创建、无残留、无明文口令挂载。维护者明确授权后 PR #292 Squash 合入 main `647ae86e612ddd66b5ec04a558abee90ec2646de`，Git Tree `c5ea081b680698ac704564a855beda7c4e4c1750` 与验收提交一致。

下一阶段见 [Sparkplug 独立 Broker 运行准入评审](SPARKPLUG_BROKER_RUN_ADMISSION.md)。固定版本上游源码核实：run.sh 要求 home 可写且启用 OOM 堆转储；Broker 扩展系统和 RBAC 主类可能记录错误或无认证 provider 警告而不退出进程。后续保持只读根，固定独立启动入口，不能以进程或监听代替正反向认证；缺失扩展按外层门禁失败关闭。历史基础 JRE 风险修复延期不等于组合镜像风险接受；实际制品许可、组合镜像风险处置与独立单次授权仍缺失。本轮仅设计与文档，不创建/启动容器，不改依赖、配置或代码，不重复已通过专项。SP-B01～08 及所有运行/生产准入标志仍 false。

## 2026-12-08 · A9-14b2 运行准入评审验收关闭与 Java 风险补证候选

维护者 Windows 在 PR #293 完成 Vite+ 810 个格式文件、622 个受检文件零警告、Lint 与类型错误，113 份 Markdown 和 Git 差异检查通过。最终格式提交 `3f95f23c9bf5fe34951dd652310c5b3addcd7d0c` 已推送，实际差异仅一份 Markdown 表格排版。经维护者明确授权 Squash 合入 main `42ef6195640827d19d766257bdd9d9b47cb8e373`，Git Tree `2011fea6790e358c720fae43430843fcb9873a6a` 与验收提交完全一致。该文档合并不构成独立风险接受或 Broker 启动授权。

新增 `scripts/sparkplug-broker-risk-evidence.mjs`，只接受 Windows 本机唯一确认参数 `--confirm-sparkplug-java-risk-review`。复用现有固定发行包读取、受限 ZIP 提取和已验收候选库存，核对官方 SBOM JSON 与五份公开许可材料的长度、SHA-256 和 UTF-8 字节解码；确认原官方 SBOM 顶层 58 项，保留五份许可原文，供实际材料义务人工评审，不以摘要或上游 LICENSE 替代实际文件，不擅自选择许可证。复用现有本机 Docker Runner 及 `inspectFixedSparkplugImage` 前后核对固定组合镜像与平台清单，不接受可变标签、任意镜像、任意文件、任意命令或外部报告。

已核对 [Docker Scout SBOM CLI](https://docs.docker.com/reference/cli/docker/scout/sbom/) 与 [Docker Scout CVE CLI](https://docs.docker.com/reference/cli/docker/scout/cves/) 官方参数：`local://` 只从本地镜像存储解析，不回退镜像注册表；不意味着扫描器完全离线，漏洞数据库查询可能需要网络。先查询版本和固定组合镜像 CycloneDX SBOM，再投影实际识别的 Maven PURL（最多 2048 个组件、8 层嵌套，去除重复 PURL，区分 type=pom）。按原 PURL 的 group/name/version 字段（保持编码原值，忽略 qualifier）比较非 POM 组件与官方顶层 SBOM，保留实际识别清单、官方缺项和额外识别项。额外项不是已证明属于 RBAC 的全部依赖，匹配不证明分类器、制品字节或 shaded JAR 完整覆盖。零非 POM Maven 识别即阻断。只调用固定 `scout cves --exit-code --format packages --only-package-type maven --platform linux/amd64 local://固定组合镜像ID` 取证，不调用原基础 JRE 扫描入口，不使用 --ignore-base、--only-fixed 或严重性过滤；基础 JRE 历史 260 项及退出 2 保持原样。Maven 过滤限定报告范围，不声称扫描器内部不索引基础镜像。扫描器版本、起止时刻、SBOM 摘要、原始标准输出及摘要保留在 JSON；每次查询/扫描有界，SBOM 与扫描分别最多 300 秒，沿用 Runner 1 MiB 输出上限，外部异常和 stderr 不回显。退出 0 仅表示扫描器未报告发现，退出 2 表示扫描发现且须有实际标准输出，其他退出/输出缺失/身份漂移均拒绝并退出 1。

实测与待验证详见 [验收](VALIDATION.md)。

本批新增的是固定组合镜像 Java 风险和实际许可材料取证能力，不是完整 SBOM、完整许可法律结论、漏洞可达性分析、镜像安全通过或风险接受。报告只在维护者显式命令后产生，不自动写入仓库或上传；原文与扫描输出仅供本机审核（分享前核对可能存在的本机路径等信息），不创建容器、网络或秘密，不启动 Broker、不重建、导出、拉取镜像，不重复基础 JRE 历史扫描，不新增第三方依赖，不开放生产和设备写入。licenseReviewComplete、imageSecurityVerified、riskAccepted、extensionCompatibilityVerified、runtimeIsolationVerified、startupAdmitted、brokerStarted 仍 false；SP-B01～08 不关闭。

## 2026-12-08 · A9-14b2 组合镜像 SBOM 读取阻塞与修复候选

PR #294 维护者在 `40e78342` 完成风险专项 10/10、共享配置、中文文案、Vite+ 812/624 零警告错误、113 份文档及 Git 差异检查；真实风险入口在组合镜像 SBOM 读取阶段退出 1，尚未取得实际组件及漏洞证据。E-243 修复候选仅将固定形式本地 CycloneDX 查询的捕获及读取上限提高至 8 MiB，其他 Docker 命令、许可材料和 Maven CVE 仍为 1 MiB，区分外部子进程异常、输出超限、超时、权限及非零退出，保留脱敏计数与原安全边界。协作独立 Node 探针实际 6/6，不是全仓专项；新增风险专项预期 13/13，Windows 真实 Scout 和正式质量链待复验。实际失败根因仍未确定，不重复基础 JRE 扫描，不重建、拉取、启动镜像或自动重试，不放行 Broker。详见 [验收](VALIDATION.md)。

## 2026-12-08 · A9-14b2 Scout 空镜像引用阻塞与固定本地名称候选

PR #294 在 `00f02b21` 的维护者 Windows 风险专项 13/13、共享 Docker Runner 16/16、Vite+ 812/624 零警告错误、113 份文档和其他增量门禁通过，工作区干净。实际 Scout v1.28.0 缓存索引 244 个全部包后报 `could not parse reference: `，退出 1；未取得实际 Maven 风险证据。原构建没有 `--tag`，E-244 候选使用固定摘要命名的专用本地别名，查询缺失才创建、已有只复用同身份，扫描前后核验，不自动覆盖或删除、不自动重试。新的 Windows 唯一确认参数为 `--confirm-sparkplug-java-risk-review-with-local-alias`；旧参数拒绝。显式执行仅可能增加一个持久本地标签，即使失败也保留；仅本次进程及其子进程请求 `DOCKER_SCOUT_NO_CACHE=true`，不清理全局缓存。要求独占本机 Docker，不与 retag 或清理并发。保留固定目标及平台身份、Maven 限定、300 秒和原安全门禁；不拉取、构建、导出、启动镜像或容器，不重复基础 JRE CVE 扫描。协作独立 Node 探针 6/6；正式风险 16 项、共享 Runner 16 项、Vite+、真实 Scout 待复验。根因解释及新方案兼容性尚未实机闭环。详见 [验收](VALIDATION.md)。

## 2026-12-08 · A9-14b2 真实组合镜像风险报告评审及处置候选

PR #294 已按维护者授权 Squash 合入 main `473ba7d04ed0f62ba95fd623efc93eb3f1d9b747`，最终验收 `6f0ef54fd02f4c08eed98c9c1d2c6f0397397769` 与合并 Git Tree `5cad9f89bfc6204642b3fe7c5acffd43c09ef86d` 一致。E-243/E-244 取证阻塞关闭；两次真实 Scout 均退出 2，固定本地别名创建及复用均通过。维护者提供第二次完整报告（75,463 字节，SHA-256 `afec01304ef7609c9e5bd4c2e843e0bc85670ace94f6b92392f4332337ee327a`），实际 Maven 37 项（1 严重/16 高危/18 中危/2 低危），7 个受影响组件；官方非 POM 56、Scout 48、共同 38、缺 18、额外 10。原始扫描及五份许可原文字节摘要重新计算一致，57 行纯文本/HTML 四字段一致；实际许可清单与官方非 POM 坐标精确匹配 44/56、缺 12，8 个 Netty 和 3 个 Metrics 模块为旧版本，另缺 SDK。基础 JRE 历史 260 项未重复扫描。Netty CVE-2026-75595 及其后续不完整修复公告已补查；固定 TCP 1883 配置没有声明 TLS/WebSocket/HTTP 监听，但实际运行风险和缺项可达性仍不作通过判断。

沿维护者既有非生产修复延期边界，建议保留固定候选，不因清零重建或手工替换 fat JAR，不复制原报告或许可原文到仓库。完整许可、镜像安全、风险接受、启动授权与 SP-B01～08 仍未完成，禁止启动、发布、再分发、生产网络及设备写入。后续集中实现 A9-14b3 固定会话与事前约束，必要离线核验未覆盖组件和调用路径，只有独立明确授权且具备隔离约束才可执行一次真实实验。本批为文档，不改执行入口、镜像、配置或依赖，不重扫、不重新安装。详见 [实际风险与许可处置评审](SPARKPLUG_BROKER_RUN_ADMISSION.md)。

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

详见 [运行准入评审](SPARKPLUG_BROKER_RUN_ADMISSION.md)。

## 2026-12-08 · A9-14b3 固定客户端会话入口与镜像候选

PR #297 已经维护者授权 Squash 合入 main `ad3436f7ca8f48dfddae93de715cc95df2117a87`，最终验收提交 `ea27255f1aaec2413d48dea67b5ae100fc0cfab9` 的五份文件仅格式化，Git Tree `0fc73793dc242aae6e0f9eeb7868d74c05736534` 与合并树完全一致。Windows Edge 11/11、Gateway Sparkplug MQTT 12/12（含真实 SDK 测试对端）、角色挂载 15/15，合计 38/38；Gateway TypeScript、共享配置 11 个 TSConfig 消费端、中文 662 文件、Vite+ 815 格式/627 受检零警告错误、113 份 Markdown 和 Git 差异检查通过。

本批新增两个独立内部进程入口和共享有限会话候选：参数严格限定角色、固定确认、32 位小写十六进制会话及 graceful/will 模式；默认命令缺少确认即退出 1，先收到当前会话 start 确认才读取固定角色口令文件，检查非符号链接打开、普通文件、43 字节及字符集，不读环境变量或任意路径，不回显口令。私有 stdin 控制只接受当前会话、角色和阶段的精确字节，支持分片但拒绝提前、错代、重复、额外字节和 EOF；stdout 仅输出固定阶段 JSON 记录。Edge 复用固定发布生命周期，出生和增量均需外层观察确认；Gateway 复用只读订阅和接收门禁，严格正向顺序 NBIRTH、DBIRTH、DDATA，will 模式额外 NDEATH；核对 QoS/retain、21/22 GOOD 和唯一 BAD/null 样本，拒绝额外报文及失效会话，收到 close 确认并完成资源关闭才输出 complete。

在既有 MQTT Dockerfile 中复用 simulator-runtime 与 gateway 固定依赖层新增 `sparkplug-edge`、`sparkplug-gateway` 构建目标，默认 CMD 不携带内部确认；原最终 multiprotocol-gateway 目标、已有 Compose、原 MQTT 实验入口、固定基础镜像摘要、用户和锁文件保持不变。新增 `test:sparkplug:client` 离线测试接入 ready 与共享配置断言，扩展现有 `test:mqtt:docker:config` 静态用例；不新增第三方依赖或公开 Sparkplug 启动命令。

协作环境 Node.js 22.16.0 实际运行新专项 9/9（238.516996ms，零失败、取消及跳过），包括两个真实 Node 默认拒绝子进程、角色/阶段确认、管道故障、顺序和关闭故障等用例；正向网络驱动和秘密读取为替身，四份候选文件与实测 Git Blob 一致。新增镜像阶段位置、复制路径、默认 CMD 及保留原最终目标已做局部静态核对；完整 Docker 配置测试、Vite+、中文、共享配置、文档检查及正式 Windows 验收未执行。协作环境未能直连 GitHub 拉取完整工作区，缺固定 pnpm/Vite+ 和 Docker；AI 错误复盘全文已获取并针对本次相关错误筛查，未完成逐段全文通读。

30 秒为本批选择的候选进程协作取消预算，不保证强制终止或已回收全部资源；控制确认和本端 complete 不证明外部观察真实性、实际 Will 来源、无死亡观察窗口、ACL 或认证原因码。实际镜像构建及身份、UID/NTFS 读取、独占网络与资源台账、宿主硬截止和管道监督、原始 MQTT 包级证据、负向对照、风险处置及独立单次启动授权均待完成。未启动 Broker、未创建任何容器或网络、未重建或重扫 Broker 镜像；SP-B01～08 保持未关闭，startupAdmitted、protocolInteropVerified、brokerStarted、riskAccepted 等运行及安全标志仍不得置 true，禁止生产、再分发和真实设备写入。

## 2026-12-08 · A9-14b3 客户端镜像构建与固定身份取证候选

PR #298 经维护者明确授权 Squash 合入 main `4be7245d18169095032ca948d3da1fbbebe655b0`，最终验收提交 `166f30200a9214ac14678637140da419475c9e09` 与合并 Git Tree `72e8374fb04817ef0ea9eeb2780279d7475f23e3` 完全一致。维护者 Windows 增量 Sparkplug 客户端 9/9，Vite+ 819 个格式文件、631 个受检文件零警告、Lint 或类型错误；此前两处方法绑定警告已关闭。首次验收 Docker 静态配置 7/7、共享配置 11 个消费端、中文 666 文件、Markdown 113 份。合并不构成运行或风险授权。

新增固定 Windows 显式构建入口 `pnpm run sparkplug:client:build --confirm-build-sparkplug-clients`。复用本机 Docker Desktop Runner 和既有 `Dockerfile.mqtt-lab` 的两个固定目标；从当前 Git HEAD 生成独立归档与临时上下文，不复制未提交工作区或未跟踪文件，记录提交、归档 Dockerfile 与锁文件 SHA-256。固定 linux/amd64、default builder、两角色及来源标签、--load，不使用可变名称、不上传；本批选择每个构建 600 秒预算，构建网络使用 default 以满足既有固定工具链及冻结依赖安装，缺失的固定基础镜像或依赖可能联网获取。Git 与 tar 须在本机 PATH 可用。请独占本机 Docker；超时不证明后台构建已强制终止。

同次 iidfile、metadata-file 与本地 inspect 绑定，传统存储使用配置摘要，containerd 存储使用目标描述符并允许真实缺省配置摘要；校验平台、层摘要结构、UID/GID、目录、角色与提交标签、默认 CMD/入口、环境白名单、无卷/端口/健康检查。失败不输出成功报告，回收临时源码与元数据，已构建镜像保留，不删除镜像或全局缓存。候选输出 `SPARKPLUG_CLIENT_CANDIDATES_BUILT` 及两种身份、镜像与来源信息。默认命令静态检查不证明实际运行拒绝、独立平台 manifest/配置摘要、固定基础层、完整内容或供应链安全；不得把标签当作签名。未改现有 Dockerfile、Compose、依赖、协议或业务逻辑。

协作 Linux Node.js 22.16.0 独立执行新源码与测试 7/7，零失败、取消、跳过（207.452294ms）；真实临时 Git 仓库归档与解包，其他 Docker 调用为替身。实测两份源码 Git Blob 与远端一致：构建 `1cdc6c079f1bee3949b589e13044dc8a7d4b4ae6`、测试 `6300f8d82264d533fc8c4dec51c7124f3d540b7d`。协作环境无法直接克隆仓库，缺固定 Vite+/pnpm 和 Docker，未执行正式配置、中文、文档及真实构建。AI 错误复盘全文已取得，核对相关方法绑定、归档、Buildx 身份及失败回收条目，未完成逐段全文通读。

本批仅构建候选，不执行 Docker run/create/start 或 Compose up，不启动 Broker 或客户端，不建立实验运行网络、不创建口令、不重建或重扫 Broker。实际镜像与平台身份取证、UID/NTFS 凭据读取、独占网络、资源回收、宿主监督和真实包级观察仍待验证；SP-B01～08 不关闭，风险接受、完整许可、镜像安全、扩展兼容、运行隔离、互操作、启动准入及生产设备写入均保持拒绝。

## 2026-12-08 · A9-15 HTTP / REST 固定只读协议候选

维护者明确要求恢复工业协议扩展优先级。PR #299 已授权 Squash 合入 main `45bab004e5c9e0c50fe665f2e15b3c596d41c53a`；最终验收 `e25cc1c4e526d2be852af86ca7befd92f2887124` 与合并 Git Tree `58d38cd085bc4a2a2f2537c88fcb84ae4fc5793b` 完全一致。Windows 镜像构建专项 7/7、共享配置 11 个消费端、中文 668 文件、Vite+ 821 格式/633 受检零警告错误、113 份 Markdown 通过；固定 Edge 目标摘要 sha256:800dce8038ed07fc43b3a8c565c7edb23e9ef9187c004f2678d9cb96406010fa（12 层），Gateway sha256:e06a784e986472efe71d562fc772b2f1f1c15e8c23a762a35232889719a554a7（14 层），两者为 OCI index，配置摘要未取得，临时上下文回收。Sparkplug 深度取证暂缓，不视为 SP-B01～08、风险或运行准入通过，不重新构建或启动。

FR-003/004/007/009/010、NFR-001/002/003/005/006 的固定本机实验范围新增 `http-rest/local`；沿用共享 `ReadonlyGatewayDriver`、静态 Registry、Host/Runner 和 Core 采集契约。使用 Node 原生 HTTP，不增依赖。固定 `127.0.0.1:18485`、GET `/health` 和 `/v1/telemetry`，不接受地址、方法、路径、请求头、外部凭据或代理配置，不跟随重定向、不接受压缩。每次独立连接，整次操作 1500ms，响应头 8192 字节、正文 4096 字节上限，拒绝非 200、非 JSON、重复 Content-Type、非 UTF-8、截断、额外解析后字段、错误序号/质量/数值；等待请求和 Socket 关闭才交付。固定会话至多三次读，故障永久关闭，不自动重试；并发读拒绝，取消和 close 销毁在途请求。Tag `lab.http-rest.level` 映射 21/GOOD、22/UNCERTAIN、null/BAD；源时间缺失统一 null。版本化实验模板新增 `http-rest-local-v1`，累计 17 个模板、13 种非合成适配器（12 类接入协议或方式及 MQTT 上的 Sparkplug B）。固定响应序号只用于实验同会话，不证明通用 REST 防重放或来源认证。

独立模拟器只监听固定回环端口（仓库代码检索无同号结果，实际占用仍由 bind 拒绝），一次就绪、三次读取，normal/replay 两种固定模式；拒绝 POST、其他路由、凭据、请求体与重复就绪，最多八个连接、每 Socket 一个请求，CLI 唯一确认参数及模式，最长三十秒、信号关闭，不创建 Docker 容器。测试使用真实本机 HTTP，端口冲突不接管原进程；Host 联合测试 HTTP 与 Modbus RTU、Sparkplug B 离线驱动，验证正常 7 批及 HTTP 第二次旧序号拒绝时 5 批、三独立会话、snapshot/delta、Tag、值、质量、关闭和零重试。

协作 Linux Node.js 22.16.0 实际执行 `node --experimental-strip-types --disable-warning=ExperimentalWarning --test --test-name-pattern='^HTTP' apps/gateway/test/http-rest-lab.cases.mjs`，10/10 通过，零失败、取消、跳过（2000.224047ms），包含真实模拟对端、真实 HTTP 异常/取消/截止及回收、绑定冲突、非法 CLI。新增驱动与模拟器语法检查通过，独立 TypeScript 5.8.3 严格检查驱动通过（以最小共享类型声明及本地 Node 类型为夹具，不是仓库正式 typecheck）。新增三份实测源码 Git Blob 与远端一致：driver e8aea4a81143c92beb2815b0061b9ff5c7180b93、simulator 20765fb56db4973d7525d21bb6ab0443c413474f、test 7320f3dc665a57345ad2f973dd68ddf9cee73923。完整仓库无法通过协作环境 DNS 克隆，未运行正式固定 pnpm/Vite+、共享配置、中文、文档、Registry 与两项 Host 集成测试；错误复盘全文重新获取并检查相关条目，未完成逐段全文通读。Windows 须实际执行定向验收，不提前声称全部 12 项通过。

仅新增固定非生产只读适配器；不支持任意 REST API、现场认证/TLS、动态 JSON 映射、网络发现、通用设备写入、生产可信上行或发布准入，不修改 Core Schema、双框架 UI、数据库或依赖锁文件。后续优先其他工业协议扩展，具体厂商协议、SDK 和阶段编号仍须按需评审，不将建议升级为已确认选型。A9-07 生产可信身份及 Sparkplug 未完成门禁独立保留。

## 2026-12-08 · A9-15 HTTP / REST 验收关闭与 A9-16 Mitsubishi MC / SLMP 候选

维护者 Windows 实际通过 HTTP / REST 12/12（含两个真实 HTTP 与两种离线协议共享 Host 场景）、Registry 15/15，累计 27/27、零失败取消或跳过；Core 构建、Gateway TypeScript、共享配置 11 个消费端、中文 671 文件、Vite+ 824 格式文件/636 受检文件零警告、Lint 和类型错误、113 份 Markdown 及 Git 差异检查通过。最终格式提交 `de5c384bdb05fcdadaa10b04484facc40108c719` 五个文件经差异审查未发现业务逻辑或断言变化，维护者授权 PR #300 Squash 合入 main `2835aaa17415461ce69cfb539666ba4f01bb8cd4`；Git Tree `7c993fbb60b3d84e2d2c18f08a91bc81256c72ac` 与验收提交完全一致。HTTP / REST 固定本机模拟专项关闭，不代表任意第三方 API 或生产准入。

A9-16 依 [三菱 SLMP Reference Manual](https://dl.mitsubishielectric.com/dl/fa/document/manual/plc/sh080956eng/sh080956engn.pdf) 第 4 章及 5.2 节，采用 4E 二进制帧、0401/0000 固定读字，使用递增事务序号关联同一 TCP 连接的请求和响应。选择固定自身站路由、D100 一个无符号字、原始值 0～1000 按 0.1 缩放至 0～100% 规范液位 `lab.mc.level`；成功输出 GOOD、sourceTimestamp=null，不虚构设备时间或设备质量。仅开放 `mc/local` 静态 profile，新增 `mc-local-v1` 冻结模板，累计 18 个模板、14 种非合成协议标识（包括 MQTT 上的 Sparkplug B，不将它重复计为新传输协议）。不新增第三方依赖或改变锁文件、Core、双端、正式 Server 与既有协议。

驱动使用 Node 原生 TCP，固定回环 IPv4 127.0.0.1:15016，单连接单在途操作，两次读取预算，监视定时器一秒、宿主单操作 1500ms 为本批候选参数。固定 25 字节请求、17 字节正常响应，逐段检查帧型、事务序号、保留区、路由、长度、结束码；拒绝旧序号、超长、截断、非零结束码、越界值和无请求数据，失败关闭等待 Socket close，不在原实例重连；同一连接内拒绝旧序号不等于跨连接防重放或消息认证。独立模拟器使用手写固定金样，仅允许一个连接、两次读取、normal/replay 固定模式，空闲 2000ms、显式确认 CLI 最长 30 秒，拒绝非固定请求及多余连接；关闭同时等待监听和本次已登记 Socket close，端口可重新绑定。模拟器不提供任意地址、写入、远程控制或生产 PLC 能力。

协作 Linux Node.js 22.16.0 真实本机 TCP 定向测试最终 10/10、零失败/取消/跳过（1786.86484ms）；首轮 9/10，第二项模拟器关闭后 activeConnections 仍为 1，修复监听 close 与 Socket close 事件的先后竞态后复验全部通过。覆盖固定生命周期、实际两次读字、独立端口重绑、非法启动、绑定冲突、写/地址及额外连接拒绝、旧响应重放、分片、非法字段、超限/截断/数值越界、截止、并发和取消。三份本地候选与远端 Git Blob 一致：驱动 `87969b67bd01e257b7f6c0e6c63490f062cbaceb`，模拟器 `2e5facdd5f1b32b546c691b2035de2cc6e2f2255`，专项 `afd26e0df4799f85c77eb9c294493582041e7655`。两份 MJS node --check 通过。局部 TypeScript 5.8.3 使用最小共享 Sample 类型声明夹具、Node 类型及 ES2024 lib 严格检查通过；首次 Node 类型根目录选择错误、随后默认 DOM lib 与本地 Node 声明冲突，纠正本地检查命令后退出 0，不修改仓库 TSConfig。协作环境无法解析 GitHub 克隆域名，缺固定 Vite+/pnpm 与完整依赖；正式 Registry、两项共享 Host 集成、全仓类型及文档/中文质量检查未执行。错误复盘全文已获取并核对相关条目，未完成逐段全文通读。

本批为有限 MC / SLMP 4E 固定本机只读实验候选，不代表 3E、ASCII、其他设备类型、批量多点或任何三菱实际 PLC 兼容性。生产设备、通用写入、正式认证和可信上行仍待独立安全授权；不使用真实现场设备，Sparkplug 深度取证暂缓，原未完成门禁保持拒绝。后续按维护者已确认的扩展方向优先评审 Omron FINS；不凭本批模拟器声称生产级协议支持。

## 2026-12-08 · A9-16 MC / SLMP 验收关闭与 A9-17 Omron FINS 候选

维护者 Windows 在 PR #301 实际通过 MC / SLMP 12/12（含两个共享 Host 联合场景）和 Registry 16/16，累计 28/28、零失败、取消或跳过；Core 构建、Gateway TypeScript、共享配置 11 个消费端、中文 674 文件、Vite+ 827 个格式文件及 639 个受检文件零警告、Lint 和类型错误、113 份 Markdown 及 Git 差异检查通过。最终格式提交 `847f7e8f66446e8005a2ff091c4b64aa107004e7` 三个文件经审查未发现业务或断言变化。维护者明确授权后 Squash 合入 main `681cafdf680c6aa91c2d966ce535ecabef781eaf`，合并 Git Tree `c309a86eeaf2a4bd6dba5c99bd17eb79aada773b` 与最终验收提交完全一致，已二次核对。MC 固定本机实验关闭，不代表生产设备接入。

A9-17 参考欧姆龙 [W342 通信命令参考手册](https://assets.omron.eu/downloads/manual/en/v6/w342_cs_cj_cp_nsj_communications_commands_reference_manual_en.pdf) 5-1-1 命令表及 [W421 以太网单元手册](https://www.omron-ap.com/data_pdf/mnu/w421-e1-04_cs1w_cj1w-etn21.pdf?id=1992) 7-3 节公开的 FINS/UDP 命令示例摘录（完整 PDF 页面未能打开）。仅实现 FINS/UDP 固定本机 IPv4 127.0.0.1:19617，显式回环临时源端口、连接型 UDP 套接字限制对端；固定逻辑节点 2 到 1、0101 MEMORY AREA READ、0x82 DM100 一个字，18 字节请求、16 字节正常响应；核对方向、路由、SID、命令、结束码及长度。仅成功的原始无符号字 0～1000 按 0.1 缩放，映射 lab.fins.level、GOOD、sourceTimestamp=null，不虚构设备源时间。两次读取、单在途、1500ms 整操作预算、固定 SID 1/2 为实验选型，任何报文或传输故障关闭并等待 Socket close，不在原实例重连，不开放动态地址、命令或凭据。UDP connect 仅表示本地传输就绪，不证明对端连接、认证或可达；同一会话 SID 校验不证明跨会话防重放、来源真实性或设备质量。

独立模拟器使用手写金样，normal/replay 两种模式，仅接受两次固定请求、锁定首个合法回环对端端口，拒绝写入、地址变化、多余报文及其他对端；四次拒绝后关闭，确认 CLI 最长运行 30 秒。新增 `fins/local` 静态 profile、`fins-local-v1` 冻结模板，累计 19 个版本化模板、15 种非合成适配器标识（包括 MQTT 上的 Sparkplug B 数据规范）。复用共享 Host/Runner 和 Core 契约；新增真实 UDP 专项及两项 FINS、Modbus RTU 离线、Sparkplug 离线联合采集用例，正常 6 批、重放时 5 批并独立终态。未新增依赖，未改锁文件、Core、数据库、双端 UI 或其他协议。

协作 Linux Node.js 22.16.0 实际定向执行十项 FINS 回环 UDP 测试，10/10、零失败/取消/跳过（1863.750098ms），含正常、重放、全部十四个响应头字段变更、长度、值域、静默超时、主动关闭与取消、立即连接阶段取消、固定端口冲突及重新绑定、写入/其他对端/超额拒绝。两份 MJS `node --check` 通过；TypeScript 5.8.3 局部严格 NodeNext 检查使用最小共享 Sample 类型声明夹具，退出 0。三份已实测源码 Git Blob 与远端一致：驱动 `21918c8c95f1b5e822a43fc0f8f4941e6dfdeafa`、模拟器 `d9331f46f9364ca0878b06ebe25d39109ad59f9e`、测试 `f4b48b9708d4e43513fc251165e802d86cf36f2f`。完整仓库的 Registry、两项 Host 集成、Windows、正式 Vite+/pnpm、中文及文档检查尚未执行；错误复盘全文已获取并筛查相关项，未逐段通读。

固定实验不代表 FINS/TCP、其他内存区域、实际欧姆龙设备或生产互操作；真实设备配置、现场认证、可信上行、正式发布及通用写入仍待独立评审授权。保留 Sparkplug 未完成门禁，不启动 Broker、不连接现场、不扩大生产权限。下一批按维护者已确认的协议扩展方向优先评审 Beckhoff ADS，具体参数与 SDK 尚未确定。

## 2026-12-09 · 生产相关研发优先级调整

维护者明确要求不执行 PR #306 的虚拟串口互操作，只推进生产相关研发。PR #306 自动化及文档验收成果保留，真实串口互操作未验收，E-254 不关闭，现有生产拒绝不放宽；其他非生产模拟器扩展、额外实验验收暂缓，开放 PR 保持原 Draft 状态。详见 [研发路线 RC-20261209-01](ROADMAP.md#rc-20261209-01--生产相关任务优先)。

恢复既有 A9-07 可信采集工作线，A9-07b 57/57、c2、c3a 与 c3b1 实际离线迁移包语义审核已经关闭，下一项为 [ADR-0080](adr/0080-gateway-trust-postgresql-transaction.md) 所定 c3b2 隔离 Lab 身份、基准、目录及 ACL 只读核查；不重新生成已验收迁移包，不改阶段编号。A9-15 设备管理与 Tag 映射、A9-16 统一部署和质量监控保留。必要生产安全、数据完整性、真实事务和设备准入验收仍然执行。本次只调整研发优先级，不授权连接数据库、执行迁移、签发证书、连接现场设备、开放写入、正式发布或合并。

## 2026-12-09 · A9-07c3b2 隔离 PostgreSQL 只读准入实施方案

生产相关研发优先（RC-20261209-01），续接已验收的 c3b1，不恢复虚拟串口或其他协议模拟实验。[ADR-0080](adr/0080-gateway-trust-postgresql-transaction.md) 第 11.8 节提出独立项目、容器、网络、卷、数据库、安装与只读检查身份、无宿主端口、原十二表基准、真实角色/对象/有效权限核查、两次只读事务及回收证据。实际镜像 digest、独立资源和身份仍待确认；已有正式业务库、Keycloak、连接白名单、依赖及生产权限保持不变。下一步按获准目标集中实现固定宿主检查及真实只读核查，不重复离线迁移包审核。当前仅 Proposed 文档，未实施数据库入口或实际操作。

## 2026-12-09 · 产品交付路线调整（RC-20261209-02）

维护者要求对照 Voltrus 并重新制定开发计划，随后明确同意新版产品路线。竞品固定源码为 8d198563，正式发行 v0.55.2；ADui main 为 `e2d94322cb46e23e356d9ec4660b2b17d172ac7f`，PR #307 路线登记前为 `257b2cf0559fb5fa9cd594fb4499d79bd24519dd`。参见 [研发路线 RC-20261209-02](ROADMAP.md#rc-20261209-02--面向产品交付的研发路线)。未部署竞品或复测性能，保留独立实现和许可证边界。

当前目标是 V0.4 可信采集与设备管理，按 A9-07 → A9-15 → Modbus TCP/OPC UA/MQTT 产品化 → A9-16 → 集中验收推进。后续版本依次补齐实时/报警/历史、工业组态、部署运维、V1.0 只读正式产品，再开展行业扩展、3D、AI 和企业能力。以前的里程碑、阶段编号、已验收成果、原有暂停事项与冲突登记保留。

PR #307 继续 c3b2，沿用 ADR-0080 第 11.8 节设计；当前隔离资源、实际镜像身份和数据库操作仍待独立授权与验证。#303/#304/#306 与 Sparkplug 深度验证暂缓，E-254 未关闭；不得恢复非生产协议扩展替代当前工作。本轮仅登记批准路线、同步需求及设计，未编码、未改依赖、未执行数据库或现场操作，未放宽正式发布与生产门禁。

## 2026-12-09 · A9-07c3b2 固定宿主身份核验候选

PR #307 已合入 main `5d91c8bb08646b8af5c3e7caff5674c10ef982ee`，按 RC-20261209-02 继续 c3b2。维护者本机 `desktop-linux`、`linux/x86_64`、PostgreSQL 19.0-trixie OCI index `sha256:4ea94de574c17f0372722806c949757050fbb1cd7648410fe45d6bba275cc00e` 与 AMD64 manifest `sha256:3fb624f672a1cb628d0bdc0f533cffad31345421eedf16ab1f85ed1ea0d07d2e` 已由实际清单查询核对，同名容器、网络、卷当时为空；证据见 [PR #307 维护者日志登记](https://github.com/adui-studio/adui-scada/pull/307#issuecomment-7543784053)。固定平台镜像配置摘要 `sha256:d4bc84774caeb69f85d1453368c340824392d6ca9bca20ba8594b7f47ffa39e2`、数据卷目标 `/var/lib/postgresql`（PGDATA `/var/lib/postgresql/19/docker`）来自 [官方镜像目录](https://github.com/docker-library/repo-info/blob/master/repos/postgres/remote/19.0-trixie.md)，不是本机实际镜像 ID；本批实际本地拉取或 inspect 未执行。

新增 `scripts/gateway-trust-db-host.mjs`，复用既有 Windows 本机 Docker Runner，固定镜像引用为 AMD64 manifest digest，区分传统配置 ID 与 containerd 平台描述符 ID，不自动拉取或接受 index ID 代替实际平台。新建前分别按固定名称和 Compose 项目标签查询容器、网络、卷，检查本地固定镜像与前后证据；已有运行态核验仅作为未来受控创建入口的内部函数，要求实际完整容器、网络 ID、卷创建时间及镜像 ID，核对固定 Compose 标签、独立 internal bridge、唯一网络成员、无端口发布、无特权/附加能力及设备、唯一独占本地卷与 `/var/lib/postgresql` 实际挂载；两次目录严格一致后按固定 UTF-16 键序规范化实际投影并计算 SHA-256。公开报告不返回外部目录原文、路径、凭据。没有创建记录的同名资源一律拒绝，不支持操作者通过 CLI 传入 ID 或 JSON 接管已有目标。宿主取证不等于原子资源锁、实际数据库身份/权限、安全签名或操作授权，须由后续受控创建流程生成可信记录并在真实操作前后复核。

协作 Linux Node.js 22.16.0 实际运行 `node --check` 两份 MJS 通过，`node --test scripts/gateway-trust-db-host.cases.mjs` 11/11、零失败/取消/跳过（117.09358ms）。包括两个镜像存储后端、平台和查询拒绝、名称/标签冲突、资源与镜像漂移、容器记录、网络/端口/权限、数据卷、双次目录、固定指纹和真实子进程额外参数拒绝；Docker 使用替身。实测源码 Blob `902d964f9a6f38f21820c42b54deee0225f55464`、测试 Blob `8caad39510ff67549558f2090133b3f3d8268e27` 已与远端候选逐字匹配。

实际 Docker CLI、PostgreSQL、Windows 固定 Node/pnpm/Vite+、全仓中文、配置和文档检查尚未执行；新增质量链只运行离线专项，实际宿主预检入口保持独立。`databaseAccessed=false`、`databaseWritten=false`、`databaseAdmissionPassed=false`、`planAdmitted=false`、`databaseWriteAdmitted=false`、`productionAdmitted=false`。没有创建/删除资源、DDL/DML、数据库连接、权限变更或生产部署；尚未实现独立基准安装、两种真实身份事务、完整目录与 ACL 核查，不关闭 c3b2，不重新审核已验收 c3b1。 #303/#304/#306 及 Sparkplug 深度验证继续暂缓，不改变路线。

## 2026-12-09 · A9-07c3b2 双身份只读事务边界增量（PR #308）

新增 `scripts/gateway-trust-db-boundary.mjs`，复用宿主模块固定数据库与角色，不增加依赖或真实连接入口。内部连接工厂依次提供安装、检查两个独立连接；固定 REPEATABLE READ READ ONLY、statement/idle timeout 5s、lock timeout 1s、UTC、pg_catalog search_path、UTF8 及 standard_conforming_strings。每个连接前后核对固定库名、实际集群 ID、版本、角色、主从、后端 PID、只读设置及唯一 app marker（原十二表存储指纹）；检查角色须无高权限及成员关系、不是数据库所有者，四个未来采集角色不得提前出现。检查角色仅允许目标库 CONNECT，四库完整集合、跨库连接、CREATE/TEMP 与授权选项异常拒绝。安装角色的属性与成员状态仅检查布尔形状及事务内一致性，不据此宣称安装身份完整权限审核。两次读取的标量身份快照独立复制；查询或命令标签异常仍尝试 ROLLBACK 与独立关闭，错误脱敏并汇总，首个身份未完成不进入下一身份，无 COMMIT、重试或任意 SQL。

协作 Linux Node.js 22.16.0 实际执行两份新增 MJS 的 node --check，并联合 `node --test scripts/gateway-trust-db-boundary.cases.mjs scripts/gateway-trust-db-host.cases.mjs`：23/23（新增边界 12/12、宿主 11/11），零失败/取消/跳过，114.395675ms。覆盖固定连接与事务命令、身份与权限负例、marker 缺失/重复、后置漂移及共享行对象、打开/查询/回滚/关闭故障与诊断脱敏。新增代码 Git Blob `b5d74f0b7475310f0c080fda3c54f1d60c97bfe8`、测试 `1685956dd9ddfe471124961f1b37330988710bbf` 与本地实际测试文件一致。测试使用连接与 Docker 替身，不是真实 PostgreSQL 查询。两份新增文件按仓库中文扫描主要规则局部核对无问题；TypeScript 5.8.3 局部 checkJs 在补充 Node 类型路径后仅报原宿主模块未恢复的 Docker Runner 动态导入，不能视为正式类型检查。正式 Vite+、全仓中文、配置和文档检查未执行。

本增量仅实现边界子模块，尚未绑定真实创建记录、宿主首尾复核、真实连接传输和打开/关闭硬截止，未完成十二表逐对象结构、完整 ACL、所有权、默认权限、原生严格校验或空数据核验。内部子报告的 `baselineCatalogVerified`、`baselineAclVerified`、`databaseAdmissionPassed`、`planAdmitted`、`databaseWriteAdmitted`、`productionAdmitted` 均为 false；不将替身子报告当作实际数据库证据。无资源创建、数据库连接、DDL/DML、授权或工业现场操作，不关闭 c3b2，不重复已验收 c3b1。

## 2026-12-09 · A9-07c3b2 物理目录及选定 ACL 核查候选

沿用 [ADR-0080](adr/0080-gateway-trust-postgresql-transaction.md) 11.8.7 和 PR #308；在同一双身份只读事务内核查十二表 85 物理列、四库直接 ACL、两个 Schema、表/列有效权限、marker 两列及固定控制函数授权；安装身份独立检查额外角色、默认 ACL、设置和未批准目录对象。共同标量证据规范化指纹须在事务内及两身份之间一致。原宿主门禁和生产拒绝不变；无依赖、CLI、数据库连接或资源变更。完整索引/约束语义、注释、marker 完整定义、共享角色依赖、原生严格校验及真实操作待完成。

协作 Linux Node.js 22.16.0 实际联合宿主与事务目录专项 27/27（11+16，390.932275ms），零失败/取消/跳过；三份 MJS 语法通过，三份实际源码 Blob 与远端一致。首次 SELECT 换行断言及局部类型收窄问题已修正，见 E-256；局部 checkJs 仍因原宿主模块缺失 Docker Runner 导入无法完成。正式 Windows Vite+、全仓中文、配置及文档检查未执行，SQL 为连接替身测试而非真实 PostgreSQL。当前边界脚本已有 test:gateway:trust:boundary/ready 接线，无需新建脚本或重复离线迁移包。集中验收可使用 `pnpm run test:gateway:trust:host && pnpm run test:gateway:trust:boundary && pnpm run config:check && pnpm run messages:check && vp check --fix && vp check && pnpm run docs:check && git diff --check`；本轮不要求单独立即验收。保持 Draft 与 c3b2 未完成状态。

## 2026-12-09 · A9-07c3b2 基准定义与注释逐项核查候选

本轮将固定十二表契约和 119 条初始注释源分别绑定 SHA-256，在既有两身份只读事务内前后复核。新增 85 列物理类型、typmod、空值及固定数据库默认值核查（77 个非空列，11 个数据库默认值；运行时生成规则不当作数据库默认值）、12 个主键、36 个 CHECK、13 个外键、32 个物理索引（含主键索引）及 119 条注释的逐项候选检查。包含 PostgreSQL 19 的 NOT NULL 目录约束、约束生效状态、索引列序和排序规则；目录查询拒绝缺失、重复、额外或语义变化。固定有限默认值与原生表达式表示仍须真实 PG19 核验；不把替身结果当作实际数据库证据。

本轮实际取得固定基准源，在协作 V8 中执行候选纯解析函数，得到 61 项 PK/CHECK/FK、32 索引、119 注释、85 列；非空 77、数据库默认值 11（bigint-zero 2、now 8、active 1），并验证改坏模型名、默认值会拒绝。协作 Linux Node.js 22.16.0 对与候选片段 FNV-1a 校验一致的列解析、精确行比较及规范排序函数，执行两份片段语法检查及四项独立 node:test，4/4（126.49262ms），覆盖正常映射、非法默认值、缺失/重复、字段漂移及有序数组；使用独立合成输入，不是完整仓库回归。四份候选在移除 ESM 导入导出并替换 import.meta.url 后通过 V8 语法解析，不冒称完整 MJS 的 Node 检查。原两套专项预计 31 项（宿主 11、事务 20）；完整 Node 专项、Windows Vite+、全仓中文/配置/文档检查和实际 PostgreSQL 查询均未执行。协作环境无法解析 GitHub 域名，未完整克隆仓库；错误复盘重新获取全文并按相关条目核对，未逐段重新通读。

继续在 PR #308 集中开发，不新增依赖、不改变正式 Provider、迁移包、生产准入或路线。marker 完整定义、角色共享依赖、系统 ACL、独立基准准备、真实连接、原生严格核验和空数据证据仍待完成；baselineCatalogVerified、baselineAclVerified、databaseAdmissionPassed、planAdmitted、databaseWriteAdmitted、productionAdmitted 均为 false。未执行数据库连接、DDL/DML、创建资源、授权或现场操作；不要求维护者本轮单独验收，不合并。

## 2026-12-09 · A9-07c3b2 原生标记、角色共享依赖与系统 ACL 核查候选

固定 Prisma PostgreSQL Provider RC25 的 [control-bootstrap.ts](https://github.com/prisma/orm/blob/e023771490d318a8586017871db80d4cc9f618d5/packages/3-targets/postgres/1-target/src/contract-free/control-bootstrap.ts) 中签名标记 DDL：九个物理列（space、core_hash、profile_hash、contract_json、canonical_version、updated_at、app_tag、meta、invariants）、space 主键及唯一有效 B-tree 索引、非空/类型/默认值和数组维度。meta 按 DDL 为非空 jsonb（不能以运行时可空读写类型替代 DDL），invariants 为非空 text[]；space 默认 app，updated_at 默认 now()，meta 与 invariants 分别为空对象和空数组默认值。候选只允许 marker 表，不允许提前引入 ledger/contract/序列；先完成 marker 目录和 ACL 核对，再读取固定 space/core_hash 两列，拒绝同名异物、额外字段和约束/索引定义漂移。标记中 profile、meta 策略、contract_json 内容的实际完整核验仍需合法原生基准及明确政策证据，不读取其原始数据、不直接改写 marker。

依据固定 PostgreSQL 19.0 [pg_authid.dat](https://github.com/postgres/postgres/blob/REL_19_0/src/include/catalog/pg_authid.dat)、[pg_auth_members.dat](https://github.com/postgres/postgres/blob/REL_19_0/src/include/catalog/pg_auth_members.dat) 和 [pg_auth_members.h](https://github.com/postgres/postgres/blob/REL_19_0/src/include/catalog/pg_auth_members.h)，安装身份须为 OID 10 的固定初始化角色且拥有预期角色属性；两种身份核验全集群恰有三项预定义 pg_monitor 成员关系（无 ADMIN、有 INHERIT/SET，授权者为安装角色）。两身份查询 [pg_shdepend](https://www.postgresql.org/docs/19/catalog-pg-shdepend.html) 的全部检查角色依赖，按 dbid、目录、对象及子对象号分类，只允许目标库 CONNECT、两个 Schema、marker 两列、固定 pg_control_system 函数对应的六项 ACL 依赖；其他库、未知对象、OWNER/INITACL/POLICY、重复或遗漏均拒绝。引用 pg_authid 的 regclass 仅用于目录标识，不读取其敏感行。固定初始化角色属于 pinned role，不能靠缺少共享依赖证明其所有权完整，仍核验明确的对象所有者与角色属性。

安装身份另在前后只读查询中，将当前库系统 Schema、关系、列、例程、类型、语言的 ACL 与 [pg_init_privs](https://www.postgresql.org/docs/19/catalog-pg-init-privs.html) 或对象默认 ACL 展开后的授权集合进行双向 EXCEPT ALL 比较；保留 NULL 与显式空 ACL 差异，固定控制函数的明确额外授权继续由既有单独查询核对。不输出原始 ACL、未知对象名、密码或业务数据。该检查仅为当前库选定系统目录的初始 ACL 差异检测，依赖 initdb/扩展初始目录的真实性，并非独立系统对象金样、全集群 PUBLIC/有效权限证明或系统目录恶意篡改检测；其他 ACL、所有者、系统对象完整清单和实际耗时仍需隔离 PG19 实机审核。

协作环境实际 Node.js v22.16.0，但 git ls-remote 无法解析 GitHub 域名；尝试精确公开 raw 文件读取亦不可用，未恢复完整工作区。使用 GitHub 实际候选 Blob 与固定仓库 PSL/注释原文，在 V8 中适配执行全部 24 项事务回归（ESM 导入及 Node assert/fs/crypto/structuredClone 使用受限适配，SHA-256 标准向量及两个固定源摘要核对通过）；首轮 23/24，修正将目录身份引用误认作敏感表读取的旧断言后 24/24，零失败，见 E-257。最终基准 Blob 相对适配测试版本仅追加中文 JSDoc 元组类型，已逐字验证去掉注释后源码一致。四份代码未执行完整 Node 原生测试/正式 Vite+、全仓中文、配置、文档及真实 PostgreSQL SQL。现有两组原生专项预计 35 项（宿主 11、事务 24），本轮不另行要求维护者立即执行。错误复盘全文已重新取得并核对相关原文，但未逐段重新通读。

新增内部子报告 markerDefinitionChecked、inspectorSharedDependenciesChecked、clusterMembershipsChecked、selectedSystemAclChecked；完整 baselineCatalogVerified、baselineAclVerified、databaseAdmissionPassed、planAdmitted、databaseWriteAdmitted、productionAdmitted 均保持 false。不新增依赖、连接入口或数据库操作，不创建资源、不连接数据库、不执行 DDL/DML、不改变授权、不切换 Provider。继续 A9-07c3b2 原 PR #308；独立基准准备、真实连接的硬期限与资源回收、完整 marker 政策、原生严格校验、空数据和真实 ACL 证据仍未完成。

## 2026-12-09 · A9-07c3b2 固定 psql 持续连接装配与空数据核查候选

新增 gateway-trust-db-psql.mjs，复用原双身份事务，按角色从既有固定 SQL 构造精确白名单。使用同一 psql 子进程连续收发 BEGIN、SET LOCAL、SELECT 和 ROLLBACK；禁止额外 SQL、同时在途请求、Shell、TTY、自动重试与用户连接参数。每个 SELECT 由固定 SQL 包装为 row_to_json 单列输出，以随机会话 nonce 加递增序号及 psql 的 SQLSTATE/ROW_COUNT 完成帧校验；非 SELECT 保留实际 psql 输出的命令标签，SELECT 标签来自固定语句及已核验结果帧，不声称取得 libpq 原始 SELECT CommandComplete。依据固定 PG19 [common.c](https://github.com/postgres/postgres/blob/REL_19_0/src/bin/psql/common.c)、[mainloop.c](https://github.com/postgres/postgres/blob/REL_19_0/src/bin/psql/mainloop.c) 与 [startup.c](https://github.com/postgres/postgres/blob/REL_19_0/src/bin/psql/startup.c) 的输出、SQLSTATE、ROW_COUNT 与启动选项实现，不使用 quiet 隐藏命令标签。原生 psql 输出形态仍待实际固定镜像验证。握手与单查询各 8 秒、关闭及强制终止确认各 3 秒、每帧 1 MiB / 1685 行上限，严格 UTF-8、命令标签、行数及 JSON 行对象核对；stderr、提前退出、超时、超限、格式异常均固定中文诊断且尝试终止，仅正常 close 事件、退出 0、无信号/异常才接受进程关闭。原始输出与异常不写日志。内部测试可收紧而不可扩大预算。

新增内部 verifyPreparedGatewayTrustDbReadBoundaries：由未来受控创建流程提供实际资源/集群记录，宿主首次、每次打开及成功/失败后独立复核固定指纹，发现变化拒绝并保留失败阶段；同一 Windows 本机 Docker Runner 新增管道启动端口，绑定原已核验命名管道，清除连接覆盖与业务/PG 环境变量。固定完整容器 ID，直接执行容器内 /usr/bin/env -i 与 /usr/lib/postgresql/19/bin/psql，固定操作系统 postgres、127.0.0.1:5432、数据库名、两独立数据库角色、只读会话初始设置；仅传固定角色专用 /run/adui-scada-gateway-trust/*.pgpass 路径，不传明文口令、URL，不继承正式业务凭据。该路径、权限及 SCRAM/pg_hba、容器内程序可用性尚待独立准备和实机核验；当前无创建者、凭据文件或对外 CLI，不接受操作者 JSON。宿主 CLI 正常退出与远端 psql/数据库后端已消失分别证明：汇总 transportProcessesClosed=true 只表示本机传输端口正常关闭，connectionsClosed=false、databaseBackendsReclaimed=false，强制终止绝不作为正常关闭或真实准入证据。

安装身份在已核验目录及权限之后，事务内前后以固定十二表的 NOT EXISTS (SELECT 1 FROM ONLY public.固定表) 核对空数据；只返回固定表名及布尔值，拒绝任何非空、缺失、额外、重复或异常字段；检查身份仍无业务表读取权限。ownerEmptyDataChecked 只表示对应内部检查完成，不是实库空数据验收。独立基准准备下一步复用已验收正式业务库使用的固定原生能力（db update --dry-run、空库及实际资源二次核验、原生初始化、119 条注释、db verify --strict），但需单独配置与实际目标授权、原生输出语义/marker 政策评审、一次性创建记录、秘密租约及后端回收证明；不修改或调用绑定正式业务库的初始化入口，不直接写 marker，不擅自应用离线迁移包。

协作 Linux Node.js 22.16.0 实际执行两份新增 psql MJS 的 node --check 和 node --test scripts/gateway-trust-db-psql.cases.mjs：7/7、0 失败/取消/跳过（1003.086249ms），使用真实 Node 子进程与 STDIN/STDOUT/STDERR 管道模拟 psql 帧，覆盖 UTF-8 分片、固定命令/参数、打开及查询超时、提前退出、坏标签/SQLSTATE/行数/JSON/编码、输出超限、并发拒绝、关闭超时及资源回收。TypeScript 5.8.3 对两份新增文件局部 checkJs 退出 0；新代码及测试 Git Blob 分别 e34d55b80e432643c1e0a47b02ea65103b34291b、8555d1295866fb0d7f479b2436f36d69808a6fbd，已与本机实际测试字节核对一致。协作环境无法解析 github.com、无 Docker/psql/pnpm/Vite+，未完整克隆；实际远端候选原文及固定源摘要在 V8 适配执行事务 25/25、宿主 12/12（宿主原 1 项真实子进程测试未运行），37 项通过、零失败，使用有限 Node 内置替身，不是原生完整套件；包含 SQL 白名单与实际事务语句集合对照、空数据负例、连接前失败/后置宿主漂移。现有 test:gateway:trust:boundary 已包含新增 psql 套件，ready 复用该入口；正式累计专项预计 45 项（宿主 13、事务 25、psql 7）。未执行完整 Node 套件、共享 Docker Runner 正式回归、Windows Vite+、全仓中文、配置、文档或真实 PostgreSQL 查询。错误复盘全文已重新取得并核对相关条目，未逐段重新通读。

保留 baselineCatalogVerified、baselineAclVerified、databaseAdmissionPassed、planAdmitted、databaseWriteAdmitted、productionAdmitted 全部 false。未创建/删除实际资源、拉取镜像、连接数据库、执行 DDL/DML、改变权限、启用生产或设备写入；不增加依赖，不改变路线，不创建新 PR，不合并。集中验收仍待准备编排、固定认证、完整 marker 政策、实际原生严格核验与真实后端回收完成。

## 2026-12-09 · A9-07c3b2 独占资源登记与独立凭据租约候选

新增宿主内部 reserveGatewayTrustDbResources / verifyGatewayTrustDbReservation，沿用固定镜像与本机 Docker 预检。先确认项目标签及名称对应容器、网络、卷全部不存在，再生成本进程随机 128 位创建标签，仅按固定命令创建 internal IPv4 bridge 网络和 local 数据卷；创建网络后双次确认完整 ID、标签、驱动、隔离属性、唯一成员为空及镜像身份，再创建卷。实际读取卷创建时间、固定名称、标签、驱动、选项、挂载点及无容器引用；双次目录一致，核对网络/镜像前后不变后生成 SHA-256 指纹与冻结记录，通过 WeakMap 绑定原 run 端口。后续容器创建前只接受本进程生成的同一记录对象，拒绝复制、JSON 恢复、切换端口、未知或同名资源及后置漂移。创建结果未知或中途失败均停止，保留实际资源，不自动重试、接管、启动或删除；当前尚无真实准备 CLI，不创建容器，不把未挂载卷当作已通过物理空卷或空库证明，不声称解决同用户恶意并发或提供 Docker 原子锁。

新增 gateway-trust-db-secrets.mjs 和独立可信采集 Windows NTFS 守卫，复用现有 PowerShell 固定本机磁盘/重解析点/所有者及当前用户与 SYSTEM ACL 核查，不放宽 MQTT 或 Sparkplug 文件契约。秘密目录随机、仅 owner.password 和 inspector.password 两个文件，独占创建、先保护目录并核对全部空文件后才生成两个独立 32 字节随机口令（43 字符 Base64url），通过原句柄写入、精确回读、身份/硬链接/长度/内容摘要校验。写入后及每次受控使用前后再次调用固定 file-current 动作只读核对目录和文件 ACL 与 43 字节长度；不向外返回路径、口令或摘要，内部 withPassword 仅传临时 Buffer 给固定角色消费者，拒绝并发与使用中回收，完成或异常时清零本次读取缓冲；消费者仍须由后续受控传输实现硬期限，不能保证其不复制口令。回收按实际目录/文件 dev、ino 和单硬链接身份，仅删除本次已登记文件及空目录，未知对象或替换对象不得删除，失败保留现场并固定脱敏诊断。逻辑删除与缓冲清零不等于安全擦除，不抵御本机管理员、同用户恶意竞态、外部复制、备份或进程强制终止。真实入口仅允许 Windows 本机 NTFS，不以 POSIX 文件模式代替 ACL。尚未实现容器内引导凭据文件传输、SCRAM/pg_hba、两角色 pgpass 装配、真实认证、实际集群 ID 记录或原生初始化。

协作 Linux Node.js 22.16.0 对两份独立凭据 MJS 实际 node --check 通过，node --test scripts/gateway-trust-db-secrets.cases.mjs 最终 8/8、零失败/取消/跳过（86.316611ms），使用真实临时文件、随机数、读写缓冲及硬链接/替换操作和受控权限替身；两份实际测试文件 Git Blob 3dc08b6b07516383631b6186c3162b635cdfa3bc、9b6d07a8b06e8aba1ce41bb89eae1a7c89824bfd 与远端一致。使用最终候选源码在 V8 适配执行资源 6/6 和 NTFS 3/3，共 9 项零失败；随机数、摘要、Node 断言、Buffer 编码及 win32 路径使用受限替身，未运行 Docker 或 PowerShell。既有 MQTT、Sparkplug 的生成 ACL 脚本按原字符串与候选逐字比较一致。没有将适配执行当作完整 Node 测试或真实 Windows ACL 证明。扩展原 test:gateway:trust:host 入口包含三组新增测试；同步 config:check 的宿主及上轮遗漏的事务入口精确命令断言，静态确认与 package.json 一致（E-258），未实际运行正式 config:check。累计正式可信数据库专项预计 62 项（宿主 13、资源 6、凭据 8、NTFS 3、事务 25、psql 7）。协作环境仍无法解析 GitHub 克隆，未执行完整 Node、真实 Windows ACL、Docker、PostgreSQL、Vite+、全仓中文及文档检查；错误复盘已重新取得全文并核对适用原文，未逐段重新通读。

本轮仅编写及验证独占资源创建子模块与独立凭据租约，未连接 Docker 或创建、删除实际容器/网络/数据卷，未执行数据库连接、DDL/DML、授权、原生 Prisma 初始化或生产操作。继续原 A9-07c3b2 / PR #308 Draft；正式业务库初始化入口、正式 Provider、固定离线迁移包、生产权限和计划均不改变。后续须绑定本次资源记录完成固定容器创建、引导凭据与真实集群记录、独立空库 23 类核查、原生预览/初始化及中文注释、固定 ACL 与严格验证、两身份回归及真实后端回收。baselineCatalogVerified、baselineAclVerified、databaseAdmissionPassed、planAdmitted、databaseWriteAdmitted、productionAdmitted 继续 false。操作须独立授权，不因代码提交或替身测试视为资源创建许可。

## 2026-12-09 · A9-07c3b2 固定停止态容器与 SCRAM 引导候选

新增 createStoppedGatewayTrustDbContainer / verifyStoppedGatewayTrustDbContainer，在原资源登记及双次复核基础上，消费同进程同 run 端口的一次性网络/卷记录，使用固定 AMD64 manifest、--pull never、固定网络 ID、项目/服务/本次创建标签、本地数据卷及 volume-nocopy、唯一非持久凭据 tmpfs 创建停止态容器。显式限制 0:0 初始用户、STDIN、无 TTY、无端口发布、无额外 bind/设备/权限、no-new-privileges=true、无重启、log-driver=none、固定 env -i 引导命令；不传任何口令、连接串、外部 SQL、路径或自定义参数。复核实际返回完整容器 ID、创建标签、created/未启动/零重启、入口及参数、挂载配置与独占引用、网络身份和镜像；对 Docker 停止态尚无实际 endpoint 的目录表示，只接受空网络成员或唯一已登记成员，容器网络设置只能为空或固定网络；不声称这一候选已覆盖运行态。两次快照和原网络/卷/镜像的稳定部分须一致；记录冻结并以 WeakMap 绑定原端口，成功、失败或不确定结果均消费原记录，不重试、不接管、不删除。

新增 gateway-trust-db-bootstrap.mjs 固定引导程序。依据官方镜像 19/trixie [Dockerfile](https://github.com/docker-library/postgres/blob/431640c75318610961eabb6417cd3ea8140c643f/19/trixie/Dockerfile)（postgres UID/GID 999、en_US.utf8、固定程序路径）与 [docker-entrypoint.sh](https://github.com/docker-library/postgres/blob/431640c75318610961eabb6417cd3ea8140c643f/19/trixie/docker-entrypoint.sh) 的初始化语义，本候选不调用默认入口的宽泛 host 授权及 POSTGRES_PASSWORD 导出。固定 env -i Bash 脚本仅作为容器内部受审阅入口，不允许宿主 Shell 或任意用户脚本；先核验空数据卷、内存目录 tmpfs 类型/所有者/0700/空目录（find 失败即停止，不视为目录为空），两次有界 read（每行 20 秒、最多 44 字符）及两个独立 43 字符 Base64url 口令检查通过后才写入固定文件。64 KiB tmpfs 采用 noexec/nosuid/nodev、固定 UID/GID 999，不新增持久秘密卷；四个秘密文件独占创建、0600、postgres 所有，原变量不导出、不回显，清除变量，initdb 仅通过临时 pwfile 创建固定 bootstrap owner，UTF8/en_US.utf8 保持官方镜像默认 locale 选型。initdb 后移除 pwfile；临时服务器固定容器回环 5432、禁用 Unix socket/SSL、SCRAM，HBA 只允许安装身份连接 postgres 维护库，createdb 使用固定维护 pgpass 创建隔离目标库后正常停止临时服务器，移除维护 pgpass 和临时日志，替换为只允许 owner/inspector 连接固定目标库的 IPv4 回环 SCRAM 规则，其他 IPv4/IPv6 及 local 一律拒绝。脚本不创建检查角色或授予权限，检查身份 pgpass 仅是候选装配；最终 GATEWAY_TRUST_BOOTSTRAP_HANDOFF 只是进程交接信号，不能当作 PostgreSQL 启动、认证、空库或准入成功。默认无 Docker 日志驱动，固定脱敏失败标识，不输出原始初始化或服务器日志；是否提供独立脱敏诊断待实机评审。

本轮没有受控 docker start 及附着进程/STDIN 租约桥接，未传输任何真实口令；未执行引导、initdb、createdb 或实际 Docker/PG19。新增 tmpfs 是明确的候选实现决策，不是持久挂载或实际 Windows/Docker 证据。既有运行态宿主门禁的单一持久卷投影未放宽，下一步必须严格装配已登记的固定 tmpfs 与运行态参数核验（不能将任意额外挂载放行），并验证实际 Docker 停止态/运行态字段及 tmpfs 规范化、附着通道生命周期、失败与后端回收、实际 SCRAM 与集群 systemIdentifier、四库及 HBA 证据。当前仅回环连接，原生 Prisma 同网一次性验证进程须另行设计受控目标连接并评审，不因本引导候选而放宽 HBA 或公布端口。随后补齐 23 类空库预检、原生预览/初始化、119 条注释、检查角色/ACL、marker 政策及原生严格验证。

协作 Linux Node.js 22.16.0 实际执行两份新增 MJS node --check、node --test scripts/gateway-trust-db-bootstrap.cases.mjs：5/5、0 失败/取消/跳过（61.914397ms），包含真实 /bin/bash -n，仅解析固定脚本而未执行；TypeScript 5.8.3 对两份新增文件局部 checkJs 退出 0。最终代码 Git Blob b1e88a2c39a89ffb8dedb9ad5d8d80b00ac8aa44、测试 5dd7e91d1486f7db8aa35eb6bf9218a052836f27 与实际本机测试字节一致。最终远端候选资源测试 V8 适配 10/10（含新增停止态四项，Node 随机数、SHA-256 和断言使用受限替身、Docker 替身），零失败；不冒称原生 Node 或真实 Docker 回归。既有 test:gateway:trust:host 与共享配置精确断言同步更新，实际 JSON 与精确字符串一致；ready 沿用该入口，正式累计预计 71 项（宿主 13、资源 10、凭据 8、NTFS 3、引导 5、事务 25、psql 7），Windows 本机 Bash 语法项按平台明确跳过，待固定 Linux 镜像内验证。协作环境无法解析 GitHub 克隆，缺 Docker、psql、pnpm/Vite+；未执行完整 Node、全仓类型、正式 Vite+、Windows ACL、配置、中文及文档门禁。错误复盘全文已取回并核对相关条目，未逐段通读。

保留 baselineCatalogVerified、baselineAclVerified、databaseAdmissionPassed、planAdmitted、databaseWriteAdmitted、productionAdmitted 为 false。只修改候选代码和测试，未创建、启动、停止或删除实际资源，不连接数据库，不执行 DDL/DML、授权或原生 Prisma 初始化，不改正式业务库、Provider、离线包或既定研发路线。继续原 PR #308 Draft，真实资源/数据库操作仍须独立授权。

## 2026-12-09 · A9-07c3b2 受控启动与运行态宿主核验候选

新增 `gateway-trust-db-start.mjs` 及六项启动传输回归。固定凭据租约在同进程仅消费一次；按 owner、inspector 顺序在受控回调内读取两份独立 43 字节 Base64url 口令，拒绝格式、长度及重复口令，以 88 字节缓冲（两个 43 字节口令各加 LF）通过独立 STDIN 传入固定附着进程；前后复核租约并清零本次传输缓冲，不把口令写入命令参数、环境或诊断。引导等待上限 120 秒、本地附着回收上限 3 秒为候选内部预算，测试仅可收紧；固定交接标识逐字节比较，拒绝提前退出、额外输出、stderr、管道异常及超时。交接后迟到输出使附着失效。仅等待本机子进程 close，不将此视为远端 PostgreSQL 停止、回收或认证成功。

宿主新增 `startGatewayTrustDbContainer` / `verifyRunningGatewayTrustDbContainer`。同一 run 端口的已登记停止态记录在异步操作之前消费，复制记录、更换端口、失败或结果不确定后重试均拒绝；实际启动前再次双次复核停止态快照，以固定容器完整 ID 执行 `docker container start --attach --interactive`，不提供用户命令或 CLI。交接后复用停止态严格命令、标签、镜像、独占卷、网络、权限、无端口发布、无重启、无日志驱动和唯一固定 64 KiB tmpfs 配置核验，并要求运行态及非零启动时间、独占网络唯一成员和固定网络 ID。Docker inspect 的 Mounts 只接受一个固定数据卷和至多一个精确匹配的 tmpfs 投影；HostConfig.Tmpfs 必须精确匹配固定路径和选项，不接受任意额外挂载。实际容器内部挂载及选项规范化仍待实机核对。启动前后镜像/卷及网络稳定字段一致，运行态两次快照一致；冻结记录绑定原 runner、租约及附着，后续核验前后检查附着、租约和指纹，漂移永久废止记录；本地关闭显式废止记录，不自动停止或删除远端资源。现有 `verifyPreparedGatewayTrustDbHost` 与事务装配保持原拒绝边界，下一步须接入新运行态记录与实际集群身份，不能把交接直接视为 preparedHostVerified 或数据库认证成功。

协作 Linux Node.js 22.16.0 已按上轮两个未提交 Git Blob 精确恢复字节（实现 6731553042796347e5dc193e68383b21b2062af6、测试 be8ddc885357402ae5e58c9dd71f4a16658177cf），两份 node --check 通过；实际 node --test 启动传输专项 6/6，0 失败/取消/跳过，606.432311ms；真实 Node 子进程使用合成口令、固定输出及故障夹具，未启动 Docker。TypeScript 5.8.3 使用本地 Node 类型局部 checkJs 两份启动文件通过。实际候选宿主 Blob 8e7ca66cd5950379dc04326ba7f63b8bf8c12af0、资源测试 Blob d82bb4e5587daf51d1bd7238d885d29a3c63ff03 连同固定引导及启动源在 V8 适配执行资源回归 14/14（含新增 4 项及 9 个启动后漂移子场景），Node 随机数、指纹摘要、断言、Buffer 和子进程均使用受限替身；适配器首次两次装配错误（模块同名标识及导入别名）已修正后执行，未声称完整 Node 资源回归或 SHA-256 实测。已同步 test:gateway:trust:host 与共享配置精确命令并静态比较，ready 沿用现有入口；集中预计 81 项（宿主 13、资源 14、凭据 8、NTFS 3、引导 5、启动 6、事务 25、psql 7）。未执行正式 Windows/Vite+、全仓类型、配置、中文与文档命令；本机 GitHub 域名无法解析，未恢复完整工作区。已重新取得错误复盘全文并核对本轮相关条目，未逐段完整通读。

真实 Docker 附着与 STDIN EOF 语义、运行态 tmpfs/宿主核验、实际 SCRAM 及 systemIdentifier、四库/HBA/23 类独立空库、原生预览/初始化、检查角色及完整 ACL、原生严格校验与数据库后端回收待完成。六项 baselineCatalogVerified、baselineAclVerified、databaseAdmissionPassed、planAdmitted、databaseWriteAdmitted、productionAdmitted 仍为 false；不创建、启动、停止、删除真实资源，不连接数据库，不执行 DDL/DML、授权、正式业务库初始化或生产操作，不改离线包、依赖与既定路线。继续原 PR #308 Draft，真实操作仍须独立授权。

## 2026-12-09 · A9-07c3b2 安装身份 SCRAM、实际集群登记及空库核验候选

新增 `gateway-trust-db-initial.mjs` 固定初始只读核验，使用原独占运行态目标、安装身份及 PostgreSQL 19 固定参数。psql 环境增加 `PGREQUIREAUTH=scram-sha-256`，服务端以 `SYSTEM_USER` 比较认证方法及当前身份，核对 IPv4 双端回环、端口、事务及固定运行设置，读取实际 pg_control_system().system_identifier，不接受外部预期集群 ID；两次查询核对同一集群及后端身份。固定初始集群查询只返回布尔量，核对安装身份 OID 10、角色属性及 SCRAM 验证器前缀、仅一个可登录角色、四库名称/所有权/编码/locale provider/模板及连接属性、无额外客户端会话/角色设置/预备事务/复制槽。不得返回口令验证器或不受检对象名称。四条 HBA 文件规则按文件、顺序、地址、掩码、数据库、角色、方法、无选项及无解析错误逐项核对；pg_hba_file_rules 仅是磁盘内容证据，不代表每条当前生效或拒绝路径已经实际验证。独立复用既有全新库 23 类固定目录 SELECT 与冻结字段集合，不调用正式业务库初始化入口；两轮必须全部 false、无缺项或额外字段。查询失败仍尝试回滚和关闭，未确认任一环节则拒绝登记，固定脱敏诊断。

新增 `gateway-trust-db-initial-session.mjs`：同进程有效运行态记录仅消费一次，先复核实际宿主，再以固定 owner psql 命令及白名单打开连接，回滚和本地传输关闭后独立复核宿主，冻结集群记录并通过 WeakMap 绑定原 runner、运行态及实际查询结果。伪造、复制、序列化、不同端口、运行态漂移均拒绝；失败或不确定结果不得自动重试或删除。历史初始空库证据不代表随后状态未改变。既有双身份只读事务装配改为从内部登记恢复目标及 systemIdentifier，并在打开连接前、各身份连接前后复核原运行态绑定；两种身份均增 SCRAM 与回环门禁，不再接受调用方自报的普通容器/集群对象。未创建检查角色或授权，仍未实现实际原生基准准备及远端后端回收。初始核验返回的 transportClosed 只表示本地 psql 传输关闭，databaseBackendsReclaimed 保持 false。

协作 Linux Node.js 22.16.0 实际执行新初始核验两份 MJS 的 node --check 及 node --test，最终 7/7、0 失败/取消/跳过（78.56358ms）。使用查询替身和从仓库精确投影的固定引导配置、既有 23 类 SELECT 及字段集合；投影 FNV-1a c4658331 与候选实际导出一致，本机实测代码 Git Blob e68482d489f77b2beed5f134fd9df7275e5d1ac9、测试 3dfae206d6fd0cd318bab7666260279b4a793502 与远端一致。以实际候选宿主、引导、启动、psql、初始核验、登记及资源测试原文执行 V8 适配回归 18/18，含四项新登记专项（复制/重复消费、安装身份异常、连接后宿主漂移、登记永久失效）；Node 随机数、摘要、Buffer、TextDecoder、断言、子进程及 Docker 目录均为受限替身，未声称原生完整资源测试、实际 SHA-256 或数据库认证。新增集中 test:gateway:trust:boundary 项目并同步共享配置精确命令静态断言；正式累计预计 92 项（宿主 13、资源 18、凭据 8、NTFS 3、引导 5、启动 6、事务 25、psql 7、初始核验 7）。原宿主两项连接测试改为拒绝普通自报对象；正式完整宿主、事务、psql、资源及原业务空库回归、类型/Vite+、配置、中文、文档检查尚未执行。本机无法解析 GitHub 域名克隆，未恢复完整工作区；错误复盘全文已取回并核对相关条目，未逐段完整通读。

PG19 实际 SQL、SYSTEM_USER、PGREQUIREAUTH、HBA 行号/路径/掩码表示、初始化 locale provider、角色与四库目录及附着生命周期仍待独立实机验证；引导交接与最终数据库就绪存在时间差，当前不做自动登录重试，失败保留现场。后续继续独立原生预览/初始化、固定十二表基准与 119 条注释、检查身份及完整 ACL/marker 政策、原生严格校验、真实后端回收；六项 baselineCatalogVerified、baselineAclVerified、databaseAdmissionPassed、planAdmitted、databaseWriteAdmitted、productionAdmitted 保持 false。未执行真实 Docker、数据库连接、DDL/DML、授权、原生 Prisma 初始化或生产操作，不改依赖、离线包或既定研发路线。继续原 PR #308 Draft，真实操作仍须独立授权。

## 2026-12-10 · A9-07c3b2 独立原生基准连接及预览设计审查

本轮依据维护者继续研发授权，仍处于 A9-07c3b2，不重新生成或执行已审阅 c3b1 离线包，不修改正式业务库配置、Provider、依赖、HBA 或监听地址。对 HEAD 3f81a0dedb1f55b6cb995528e065f2cd66ac4148 的实际源码进行原生准备专项设计审查，尚未开始原生连接/执行代码。

**一、基准材料及工具固定。** 继续使用已经人工审核的十二表原生契约，不采用二十二表候选或历史迁移。固定 PSL SHA-256 为 `e35bc6e946220df310ce39bdc61e3072ac00630c76efdbb449770e6606e8d61b`，初始中文注释 SQL 为 `06a47418f3477c263cb19c7a3550a6be3810a4ffd9c22afada7ecd28f6322fb7`，已审阅原生 baseline/contract.json 原始字节为 `715e66ae145d69dbce57c56ddad7bf8cb4569b5ae047abc9bd9ffd73d8e0887d`，存储指纹为 `9ab29293ba3d8ce61b05d057a1bfe85acd0b730793971d16dfaa199d4a514436`。复用 gateway-trust-plan-review.mjs 的有界常规文件读取和固定指纹、reviewFreshContract 以及声明标识核验，不接受报告自报的哈希、任意路径或新发射物自动替换批准原文。已审阅基线 JSON 和声明的实物仍须在维护者原受控产物中读取，当前协作仅取得固定摘要、源码与既有审核记录。现有 Catalog 锁定 prisma@8.0.0-rc.35 和 @prisma/orm-postgres@8.0.0-rc.25；沿用 resolveFreshCli 的包入口核验原则，固定 Linux AMD64 原生验证工具镜像的实际摘要、Node/pnpm/锁文件及镜像内容须独立取得并评审，禁止拉取或选择浮动版本作为兜底。正式 Dockerfile.server 的 Node 24.18.0 bookworm 系列及 pnpm 12.23.0 是可参考的已提交配置，不等于已经批准的隔离原生工具镜像；不直接运行正式 Server 镜像入口。

**二、连接方案及必须处理的宿主门禁。** 已有 gateway-trust-db-bootstrap.mjs 固定 listen_addresses=127.0.0.1、5432、禁用 Unix Socket、IPv4 回环 SCRAM；普通同 bridge 网络的独立容器无法访问该回环地址。freshConnection 和 apps/server/prisma8-fresh.config.ts 只允许本机 15432/adui_scada 正式目标，不得修改白名单复用。依据 [Docker 容器网络说明](https://docs.docker.com/engine/network/) 与 [PostgreSQL 19 监听配置](https://www.postgresql.org/docs/19/runtime-config-connection.html)，优先评审一次性独立原生工具容器共享**本次 PostgreSQL 完整容器 ID**的网络命名空间（container 网络模式），仍通过容器内部 127.0.0.1:5432 访问固定隔离库。不使用 host 网络、不发布端口、不扩大 listen_addresses 或 HBA、不共享 PID/IPC、数据库数据卷、凭据目录、Docker Socket、宿主目录或额外设备；独立非 root、只读根文件系统、仅明确非持久工作区、无额外 capability（候选全部 drop）、no-new-privileges、无日志驱动、无自动重启、不自动删除。该模式会共享网络栈，并不证明进程隔离或网络绝对安全；工具镜像信任与运行期独占维护窗口是先决条件。共享网络方案仅是候选选型，不代表维护者已授权创建、启动或改变当前宿主门禁。

现有 requireResources 通过项目标签及固定名称核验只有一个 PostgreSQL 容器，registeredSnapshot 又核验唯一 bridge 成员及独占卷。原生工具容器存在期间会增加项目容器清单；不得通过另一个无关项目标签隐藏工具、跳过宿主检查、允许任意附加容器或把网络模式直接放宽。须为原生阶段单独建立一次性工具创建记录（原运行态、实际工具完整 ID、实际镜像摘要、固定标签、网络命名空间引用、命令及隔离配置）；先验证原唯一数据库，再严格验证唯一已登记工具和数据库的组合，按实际 Docker inspect 语义确认无新增独立端点、卷仍唯一引用；退出后独立证明工具和后端回收，恢复原单容器门禁。Docker Desktop Linux 容器共享命名空间、inspect 投影、停止态/运行态与回收语义需实机独立验证。原生工具进程只通过受控标准输入获得安装身份租约，进程内构造固定连接，不传口令到 Docker 环境、命令行、镜像层、普通挂载或诊断。现有 psql 的 PGREQUIREAUTH 不能自动推导原生 Prisma 驱动具备相同强制认证能力；须核对固定原生工具 API/实际连接行为，并以其真实会话身份、集群、回环、SCRAM 及只读设置证明目标。若无法证明原生连接本身的目标或认证方法，则拒绝，不用另一条 psql 会话的结果代替。

**三、实时预览与独立执行授权边界。** 复用既有初始登记，但 verifyRegisteredGatewayTrustDbInitial 仅重新证明宿主/集群记录归属，不能证明历史空库仍为空。原生预览前后及未来写入前需要重新打开固定安装身份只读连接，比较原 systemIdentifier 并复核实际初始目录、HBA 文件、无其他客户端/事务和全部 23 类空库；另补固定四个系统 Schema 的实际存在性、public 所有权/必要权限及实际初始化 locale 证据。既有 extra_schema 检查只拒绝集合外名称，不证明 public 必然存在，不能仅凭 23 类全 false 得出完整初始目录结论。HBA 文件内容仍与实际生效认证区分。

先实现独立固定原生配置及只读预览候选（不继承父配置、不加载根 .env、不接受任意 URL），使用既有实际验收的 `db update --dry-run --json` 命令与安装身份默认只读连接；核查官方成功封装、无未审阅诊断、目标存储指纹、仅完整 45 个新增对象 ID（12 表、20 索引、13 外键，前置已确认 public 存在）、无数据损失/访问变化/已执行语句/临时值/marker 写入。历史离线空图基线含额外 Schema 操作，共 46 项，仅用于离线图装配；不能拿来当作该实际空库预览，更不能执行原离线迁移包。reviewFreshUpdate 当前主要比较 ID 集合、操作类别和目标指纹，不等于完整操作参数和依赖语义审核；须结合固定 RC 的真实机器结果核对有序操作、实际定义及前后检查。为实际预览形成独立版本化指纹，绑定批准材料、工具身份、实际宿主与集群、初始空库证据以及真实完整预览结果，失败不缓存为通过。不得自行假设固定 RC 存在可提交的预览 token、原子应用旧预览或任意 plan 文件接口。若官方实时 apply 重新规划，则预览/写入非原子，必须在独占维护窗口重新核对前置证据、实际结果和完整后置目录；不能保证对抗恶意 Docker 管理员的并发。

真正 `db update --json` 初始化须在只读预览完成并获得维护者独立明确批准后设计执行入口，不能由普通“继续开发”或 PR 合并推导批准。仅允许固定十二表目的，不重复初始化、不运行历史 SQL 或离线迁移包，不直接构造原生 marker。其后按既有固定 119 条注释原文在受控事务内写入并逐条核验，再运行官方 `db verify --strict --json`，同时核对实际物理目录和原生 marker 完整政策；检查角色创建、ACL 收紧及真实双身份查询、后端回收必须分别验证。任何超时、退出不确定、计划/集群/宿主/权限漂移、未确认回滚或回收均保留现场，禁止自动重试、自动删除、生成伪成功证据或降低既有门禁。当前不提供可执行初始化命令。

**四、本轮实际取证与未完成项。** 通过 GitHub 连接读取当前仓库两份固定源，在协作 V8 中独立计算 SHA-256（空字符串、abc 两个标准向量通过），两份摘要逐字匹配上述锁定值；提取并执行现有 gateway-trust-db-baseline.mjs 的原解析函数，得到 12 表、85 列、12 主键、36 CHECK、13 外键、20 非主键索引（32 物理索引含主键）、119 注释。此为当前源码的局部静态/纯逻辑取证，不是新测试套件、真实 Node 完整仓库回归、原生 CLI 生成或实际 PostgreSQL 目录。现有集中测试仍预计 92 项，本轮未添加测试，未重新运行此前报告的通过项。协作 Node 22.16.0 可用，但 git ls-remote 实际报 GitHub 域名无法解析，且未找到 pnpm、Docker、psql；GitHub 仓库连接可读写。错误复盘全文已重新取得，已阅读部分及相关索引/记录，尚未逐段完整通读；按 AGENTS.md 强制规则，本轮只提交文档设计与证据，不开始修改代码。正式 Vite+、类型、配置、中文、文档和实际固定 Prisma/Docker/PG19 验证未运行。

ADR 保持 Proposed；保留 baselineCatalogVerified、baselineAclVerified、databaseAdmissionPassed、planAdmitted、databaseWriteAdmitted、productionAdmitted 为 false。未创建/启动/停止/删除资源，未连接数据库、执行 DDL/DML 或授权。下一步在完成仓库强制阅读及明确原生工具隔离方案后，实现上述独立工具身份和只读预览装配，后续初始化及角色 ACL 仍保持独立操作授权；不改变既定路线或另开 PR。

## 2026-12-10 · A9-07c3b2 空库复核及原生实时预览审核候选

本轮实现初始目录及空库复核候选，固定基准输入与原生实时预览机器结果的范围审核。初始核验增加四库 libc locale 目录字段、四个 Schema 的准确集合及所有者、public 初始 ACL 的精确展开检查，继续保留两轮证据比较及 23 类独立空库检查，不宣称已核验排序规则版本或完整 ACL。实际 PG19 目录字段、初始 ACL 及 SQL 仍须实机验证。

新增 refreshGatewayTrustDbInitial：仅原运行态记录及同一 runner 可以重新打开固定安装身份的只读连接，复核原 systemIdentifier、宿主身份及当前空库，回滚和关闭传输后才返回有限证据；同一记录并发复核拒绝，失败永久废止原登记，不自动重试。成功的复核报告不是新登记。仍不允许附加原生工具容器，不放宽原宿主唯一数据库容器门禁。

新增 loadGatewayTrustBaselineOperationIds，从固定 SHA-256 十二表 PSL 独立推导 12 表、20 非主键索引、13 外键的 45 个唯一新增对象 ID，不接受外部预期清单。readGatewayTrustReviewedBaseline 复用既有目录名和有界文件读取门禁，检查原源、发射副本、注释、已审阅 baseline/contract.json 原始字节摘要及声明读取；reviewGatewayTrustNativeBaseline 复用既有原生契约和声明标识核验，比较独立对象 ID，记录四份材料摘要及输入指纹，声明标识通过不代表完整声明语义审核通过。实际已审阅 JSON/声明原件在本环境不可取得，正向原件审核未运行。

reviewGatewayTrustNativePreviewOutput 仅接收非空且至多 16 MiB 的 Buffer，严格 UTF-8、JSON、官方结果封装、零诊断、plan 模式、固定存储指纹、45 项新增对象 ID，拒绝额外 schema.public、非新增操作、已应用语句、临时值、数据损失、权限变化、marker 与实际执行结果。原始输出字节 SHA-256 绑定顺序和内容；仍须独立审核真实操作语义、顺序和前后检查，合成或自报机器输出不证明实际连接、进程退出或数据库准入。未提供任何数据库执行 CLI。

实际验证：从本轮候选 Git Blob 在协作 V8 适配执行初始核验 8/8、原生预览范围审核 6/6（共 14/14，Node fs/Buffer/assert 等替身，SHA-256 JS 实现通过 abc 标准向量并核对实际仓库 PSL 固定摘要）；资源及登记组合 20/20（使用 Docker 目录、子进程、随机数、摘要等替身，资源适配摘要并非实际 SHA-256）。合计 34/34 V8 适配回归，无失败，非原生 Node 或真实数据库测试。集中预计 101 项（宿主 13、资源 20、凭据 8、NTFS 3、引导 5、启动 6、事务 25、psql 7、初始 8、原生审核 6）。test:gateway:trust:boundary 同步新增原生审核专项，共享配置精确命令及 package.json JSON 解析静态一致；完整 Node、正式 Vite+、类型、中文、配置与文档检查未运行。协作容器有 Node 22.16.0，但 GitHub DNS 解析失败无法克隆完整仓库，缺少固定 pnpm、Docker、psql、Prisma RC 和原件。错误复盘全文 2316 行已重新取得并对全文程序化扫描，阅读首段及相关原文，未逐段完整通读；仓库强制全文阅读要求仍未完整满足，不宣称已完成。

未实际创建、启动、停止、删除资源或连接数据库；未执行 Prisma 命令、DDL/DML、授权。独立工具镜像固定摘要、供应链证据、双容器阶段宿主核验、STDIN 安全凭据装配、真实原生会话身份与 SCRAM、实际只读预览、后端回收、原生初始化、完整 ACL 和严格验证待完成。六项 baselineCatalogVerified、baselineAclVerified、databaseAdmissionPassed、planAdmitted、databaseWriteAdmitted、productionAdmitted 均保持 false；不改依赖、正式业务库白名单、HBA、监听地址或已审核离线迁移包。不另开 PR、不合并。

## 2026-12-10 · A9-07c3b2 原生工具镜像元数据与候选双容器隔离审核

新增独立纯审核模块 scripts/gateway-trust-db-native-tool.mjs：只接受调用方提供的有界原始元数据 Buffer（单份 2 MiB），核对 UTF-8、JSON、清单/配置/目标索引的 SHA-256 与字节大小、Linux AMD64、层描述符及配置 diff_ids 与 inspect 层标识。区分传统存储 CONFIG_DIGEST 和 containerd TARGET_DESCRIPTOR；后者支持平台清单及唯一 AMD64 平台的索引，额外条目仅允许形状符合并指向该平台清单的 Buildx 证明描述符，不证明其内容或签名。传统存储候选不接受索引。参考既有 Sparkplug E-235/E-236 及 OCI 1.1.1 清单和配置规范。

工具镜像候选默认 /bin/false、无实际执行命令、非 root（本轮选定 UID/GID 10000:10000）、工作目录 /workspace、无卷/端口/OnBuild/活动健康检查、固定 scope 标签及最小环境白名单。NODE_VERSION 字段只是配置匹配，不证明 Node、pnpm、Prisma 或依赖实际内容。双容器停止态纯审核绑定同一模块的冻结镜像报告对象，拒绝复制报告、重复/额外资源、错名错标签、错误共享网络目标、已启动状态及越权配置；仅允许数据库独占网络端点与卷引用，工具候选使用 container:<完整数据库容器 ID>、只读根、无额外能力/设备/绑定、禁止端口发布、禁止重启与自动删除、日志驱动 none；本轮选定仅 /tmp 的 64 MiB 非持久 tmpfs（noexec/nosuid/nodev/0700）。这些候选值及真实 inspect 表示尚待实际 Docker 证据复核。输入名册与元数据可由调用方合成，不能认证宿主归属、真实隔离或供应链；不接入旧单库宿主门禁，不增加任何真实执行入口。

实际验证：协作 Linux Node v22.16.0，对两个新增完整文件 node --check 通过，node --test 专项 7/7 通过（0 失败、0 跳过；合成 OCI/Docker 字节和资源快照，真实 Node SHA-256/assert，无 Docker 或数据库）；TypeScript 5.8.3 局部 checkJs 首轮夹具回调形参与联合类型属性两处诊断，修正为显式回调形参及 annotations 存在性收窄后局部 checkJs 退出 0（E-259）。源码与测试本地 Git Blob SHA 分别 428e9f93bca3323b8950c21e230b88444d11f704、f54bcbf6b6b8ed205fdddf1fc03228f1b056cd60。package.json 与共享配置检查器同步精确命令，预计集中专项 108 项（原 101 + 新增 7），未执行完整联合专项、正式固定工具链/Vite+/配置/中文/文档检查。编写代码前已按当前分支逐段完整阅读 docs/AI_MISTAKES.md 原文 2316 行（父提交 Blob f571b6c225e924afee3360b4c0d35a2d827e0f9f），并核对适用仓库规范。

本轮未取得或构建真实独立原生工具镜像，未固定新工具镜像摘要、核验镜像层/供应链、创建/启动/停止/删除容器、传入真实凭据或连接数据库，未执行 Prisma、DDL/DML 或授权。继续固定工具镜像材料和内容证明、实际双容器阶段宿主登记及复核、固定命令和安全 STDIN 装配、真实 SCRAM 与原生只读预览及回收，随后按独立授权完成基准初始化、检查角色、完整 ACL 与严格核验。六项 baselineCatalogVerified、baselineAclVerified、databaseAdmissionPassed、planAdmitted、databaseWriteAdmitted、productionAdmitted 保持 false。无依赖或原 PostgreSQL 宿主门禁变更，不改变路线，不另开 PR、不合并。

## 2026-12-10 · A9-07c3b2 固定原生工具构建材料及认证审查

固定工具构建材料与同连接认证审查：已核对当前完整 pnpm 锁（两个 YAML 文档）、固定 Linux 包管理器 integrity、CLI 为 Server devDependency、实际 Provider/pg 依赖及传递依赖。不能使用 --prod 构建替代 CLI 验证，不能假定 psql 的 PGREQUIREAUTH 被原生 pg Driver 支持；固定 rc.25 上游控制 Driver、pg@8.23.1 客户端与会话配置提供了明确的源码证据，仍须以实际 RC 公开 API 验证同一控制连接认证及后端回收。详见 [ADR-0080 第 11.8.18 节](adr/0080-gateway-trust-postgresql-transaction.md)。本轮仅源码/锁证据审查及文档，未重新完整通读错误复盘，未修改代码或执行测试、构建、Docker、数据库；集中预计 108 项不变，所有准入保持 false。

## 2026-12-10 · A9-07c3b2 固定原生工具构建候选提交

承接已上传的三个候选 Git Blob，新增独立固定材料审核及 Dockerfile：20 个固定源文件、两份 SHA-512 锁定归档、专用上下文、禁网离线冻结装配、固定平台及版本探针候选，默认禁止启动。协作 Linux Node 22.16.0 实际重新通过新增专项 8/8（114.370454ms，零失败、取消、跳过），两份 MJS 语法检查及三个本地/远端 Git Blob 身份一致；远端固定树 20 项材料元数据逐一通过。已同步既有只读边界测试入口及共享配置精确断言，集中预计 116 项，不重复原 108 项。详见 [ADR-0080 第 11.8.19 节](adr/0080-gateway-trust-postgresql-transaction.md)。没有实际归档、Docker 构建、Prisma 版本运行、完整载荷、安全或真实双容器隔离证明；固定工具链、完整回归、Vite+、中文及文档检查仍待集中验收。无真实数据库操作、资源创建、凭据传递或授权，六项准入保持 false。继续原 PR #308，下一步固定构建执行入口及完整镜像身份/载荷取证，不提前初始化或合并。

## 2026-12-10 · A9-07c3b2 原生工具检查器权限及构建报告身份绑定

当前父提交 534d8747 的两个既有原生工具专项基线 15/15；修复 Dockerfile 检查器复制权限并新增 Buildx 构建报告与原始 OCI 清单/索引、配置及 Docker inspect 的摘要、长度和媒体类型绑定后，协作 Linux Node.js 22.16.0 实际执行两个完整专项 20/20（123.734583ms，零失败、取消及跳过），新增五项；三个变更 MJS 的 node --check 通过，四份原生工具 MJS 的 TypeScript 5.8.3 局部 checkJs 通过。四个最终变更文件 Git Blob 与实测本地字节一致，见 [ADR-0080 第 11.8.20 节](adr/0080-gateway-trust-postgresql-transaction.md)。现有 test:gateway:trust:boundary 接线保持不变，集中预计 121 项（116+5）。本轮仅候选元数据审核及权限缺陷修复，没有实际 Docker 构建、镜像内容或供应链认证、实际双容器隔离、原生 Prisma 同连接认证和数据库操作证据。固定构建执行入口、完整镜像归档与基准载荷及 SBOM 取证仍待完成；正式 pnpm/Vite+、完整 Node、中文及文档检查待集中验收。所有准入标志保持 false，继续原 Draft PR #308，不提前合并。

## 2026-12-10 · A9-07c3b2 固定原生工具构建执行及本地回执候选

新增独立 `db:prisma8:gateway:native-tool:build` 入口（唯一确认参数 `--confirm-build-gateway-trust-native-tool`），不进入 ready。复用 Windows 本机 Docker Desktop Linux 命名管道 Runner，仅接受固定默认内置 Docker builder；按上游 inspect 实际展示字段核对唯一节点、驱动、端点及运行状态，不允许外部构建器、证据配置覆盖。输入固定为仓库忽略目录 `.artifacts/gateway-trust-native-tool/bootstrap/` 的两份官方归档 `pnpm-12.23.0.tgz`、`exe.linux-x64-12.23.0.tgz`；仅接受普通有界文件、准确名册及固定 SHA-512，不自动下载、替换或修改。仍从固定 Git 对象装配二十份材料。独立上下文使用失败回收，构建元数据及 iidfile 位于独立临时目录，不进入 Docker 构建上下文。

固定 build 参数为 linux/amd64、默认内置 builder、pull=false、load、metadata-file、iidfile、默认网络及明确空的大小写代理参数；保留原 Dockerfile 分阶段联网/离线限制，15 分钟构建超时，外部输出不回显。按同次 iid、Buildx 目标/配置摘要及本机 inspect 核对存储形态、平台、非执行配置、环境白名单及层标识。成功仅记录 GATEWAY_TRUST_NATIVE_TOOL_BUILD_RECEIPT_RECORDED，localBuildReceiptMatched=true，buildMetadataBound=false；原始 OCI 字节未取得，不宣称上一阶段原始清单绑定或内容审查已通过。仅在同次独立证据目录 `.artifacts/gateway-trust-native-tool/build-evidence-*` 保存四份原始/输入记录及逐项 SHA-256，目录与文件不覆盖；Windows mode 不等于已核验 NTFS ACL，原件仅本机保留，不共享原始构建元数据或配置。上下文及临时报告独立回收，失败移除不完整证据，不自动删除镜像、重试或启动容器。外部 Dockerfile frontend、基础平台清单、实际构建器与 CLI/SDK、层内容、完整依赖/SBOM 和安全均须继续独立审核。

实际协作 Linux Node 22.16.0 对原两个完整专项及新增八项固定编排专项执行 node --test，28/28（136.554776ms，零失败、取消、跳过）；四份变更 MJS 语法检查通过。TypeScript 5.8.3 局部 checkJs 首轮因测试准备器返回类型推宽而失败，已使用真实准备器签名修复；最终六份 MJS 局部检查通过，其中缺失的既有 Docker Runner 使用独立结构化声明替身，不代表真实仓库类型检查。四份代码最终 Git Blob 分别为 055ff2389af4869c9f83198eb4ac5987a79fd6f4、702f02198b1e102dcbee2e2e012201a452516eaa、79b262e45faf9441ee069297d74567b4be051ae1、606f385fa81780332dc92efebac32bc1d24408b6，与本地实测字节一致。同步原只读边界专项及共享配置精确入口，JSON 解析和脚本字符串一致性检查通过，集中预计 129 项（121+8），未实际执行完整 config:check、Vite+、中文及文档。承接紧邻上轮完整错误复盘阅读，本轮重新取得当前全文并核对新增 E-260 和相关条目，未在本轮逐段重读全部 2328 行。协作环境无真实 Docker、固定 pnpm/Vite+，没有真实镜像构建、归档下载、镜像内容/供应链或数据库执行证据。继续原 Draft PR #308，所有六项数据库及生产准入仍 false，原始 OCI 内容审核、双容器宿主及同连接 SCRAM 仍待完成，不合并、不改变路线、实际构建与数据库操作须独立授权。

## 2026-12-10 · A9-07c3b2 原始 OCI 归档与链接载荷取证设计审查

当前父提交 `81766172` 的固定构建回执入口已在远端，协作 Linux Node 22.16.0 核对六份 MJS、Dockerfile 的 Git Blob 与父提交一致，重新实际执行现有三组专项 28/28（155.51259ms，零失败、取消、跳过）。固定 Moby 源码确认：containerd save 可能省略缺失的后代 blob，单平台导出可能改变目标层级；传统存储导出重新生成 manifest，不能冒充 Buildx 原始目标。现有 Sparkplug TAR 访问者未暴露链接目标，其固定普通文件语义不能直接用于 pnpm。当前 Server 固定锁明确存在 Core 与 TSConfig 两个 workspace link，而最终镜像不复制 packages，实际链接状态及依赖闭包仍须实机核验，不将可能悬空描述为已发生故障。详见 [ADR-0080 第 11.8.22 节](adr/0080-gateway-trust-postgresql-transaction.md)：独立原始目标/层摘要、基础平台前缀、有限 TAR 链接语义及载荷审核边界。未逐段重读错误复盘全文，按 AGENTS.md 本轮只提交源码审查与设计文档，不修改代码、测试或依赖，不增加专项（集中预计 129 项）。没有真实 Docker/Prisma、镜像归档/实际 SBOM、完整安全或正式 Vite+ 证据，不操作真实数据库及资源，所有准入保持 false，不合并 PR #308。

## 2026-12-10 · A9-07c3b2 原生工具 OCI 归档身份与逐层摘要审核

在原 Draft PR #308 新增 gateway-trust-db-native-archive.mjs 和十项独立测试。仅内存审核有界 USTAR 外层归档，实际 Blob 字节、唯一原始目标、Buildx/inspect 绑定、按序压缩摘要及解压 DiffID、证明 Blob 存在性与摘要均需核验；不解包、不执行归档、不访问 Docker 或数据库。保守限制 512 MiB 外层/单层解压、1 GiB 累计解压；不支持外层特殊 TAR 扩展及多帧/字典 Zstd，真实格式和容量待实机。协作 Node 22.16.0 原三组与新增十项实际 38/38（207.319446ms，零失败、取消、跳过），两份语法检查、TypeScript 5.8.3 局部 checkJs 通过，最终 Blob c0dd435bf2c889a7a62e73fb74aafafc98efcff1、07b7c071f0e0fd5431192e37e07276e260b789d0 与实测一致；修复 info 返回类型收窄及实际 Zstd 截断探针发现的完整帧边界问题，见 E-261。新增十项接入既有只读边界专项及共享配置精确断言，预计集中 139 项（129+10），未执行全仓质量链。详见 [ADR-0080 第 11.8.23 节](adr/0080-gateway-trust-postgresql-transaction.md)。真实归档导出及回执前后绑定、基础层、内层文件系统/链接与完整依赖、供应链和 SBOM、双容器及同连接认证仍待完成；内容、安全、启动及六项准入均保持 false，不合并、不初始化、不改变路线。

## 2026-12-10 · A9-07c3b2 原生工具构建回执独立复验

原 Draft PR #308 新增 `scripts/gateway-trust-db-native-receipt.mjs` 及七项回归；仅从标准输入读取独立保留的原构建报告，固定确认参数 `--confirm-review-gateway-trust-native-tool-receipt`。严格限制随机证据目录名、普通有界单链接文件、四件名册及原报告 SHA-256，重新执行原 Buildx/inspect 回执审核并逐字段比较，再独立核对 20 项固定 Git Blob、两份包管理器归档和当前 Dockerfile/构建检查器字节摘要；读取后再次核对原始四件字节，不搜索任意路径或覆盖证据。Git 读取请求禁止延迟拉取，不自动下载材料；固定对象缺失或当前构建定义变化应拒绝。报告仅证明与独立提供的原回执及固定材料一致，`sourceAuthenticated=false`，不是签名、同机恶意修改防护或实际镜像证据。未调用 Docker、数据库或写入原证据。

协作 Linux Node 22.16.0 五组实际 45/45（264.964054ms，零失败、取消、跳过），三份修改/新增 MJS 语法通过，TypeScript 5.8.3 局部 checkJs 通过（未恢复的 Docker Runner 仅用局部声明替身）；首次检查发现测试报告字面类型推宽，使用实际准备器返回类型修复，见 E-262。七项新增回归使用实际本机临时文件、原构建回执编排和 Node 子进程；Docker 及正向固定材料加载为替身，不代表两份真实 bootstrap 归档或固定构建已实测。三个实测 Git Blob：receipt e7c84c130e723fa4b41d7176088ab9dd6d39ef0a、cases 817d514525614edcf1c4bc3cbe68939777662e9b、build-run bf1814960afff18fbe2dcb54b7f0a264c904360f（后者仅导出两个既有文件读取 helper）。编码前重新分段读取当前错误复盘至 E-261。同步根脚本及共享配置精确命令，JSON 与入口接线静态核对通过；集中预计 146 项（139+7），未实际运行完整 config:check、Vite+、中文及文档检查。下一步接入完整本地镜像 ID 的实际 docker save 和导出前后 inspect 绑定；独立基础层、内层文件系统及 pnpm 链接/完整依赖、供应链和 SBOM、实际双容器隔离与同连接 SCRAM 仍待完成。内容、安全、启动及六项数据库/生产准入保持 false，不合并、不初始化、不改变路线或独立授权。
详见 [ADR-0080 第 11.8.24 节](adr/0080-gateway-trust-postgresql-transaction.md)。

## 2026-12-10 · A9-07c3b2 原生工具镜像导出及身份绑定候选

独立入口 `db:prisma8:gateway:native-tool:export` 仅接受固定 `--confirm-review-gateway-trust-native-tool-export`，从标准输入读取独立保留的原构建报告。先复验原四件套及固定输入，再复用共享本机 Docker Runner 的同一命名管道，按完整镜像 ID 执行 inspect、image save、inspect，不使用可变标签、平台筛选、pull、load、构建或启动。两次 inspect 的完整解析对象均须与构建原快照深相等；分别记录原始字节 SHA-256，不要求 JSON 排版相同。原始二进制 stdout 流按 512 MiB 上限写入独占普通临时文件，同时记录长度与 SHA-256；检查输出 2 MiB、诊断 1 MiB，分别设置 30 秒及 900 秒进程截止，超时或超限终止并独立确认关闭，任何额外 stderr、空输出或非零退出拒绝。复读归档核对管道长度及摘要，复用原始 OCI/逐层 DiffID 审核，再复验原回执，删除本次临时归档后才可报告 GATEWAY_TRUST_NATIVE_TOOL_IMAGE_EXPORT_REVIEWED。原构建材料不覆盖、不清理，候选镜像保留。

协作 Linux Node 22.16.0 已恢复上一轮两份本地候选，先实际复跑原 12/12，再增加正确确认参数下的真实 CLI 子进程回归。旧回执模块未导出 readOriginalReport，新增用例复现 0/1（退出 1，通用脱敏错误），仅补齐该函数 export 后完整新专项实际 13/13（916.252931ms，零失败、取消、跳过）。三份 MJS node --check 通过；TypeScript 5.8.3 对新增两份 MJS 局部 checkJs 通过（四份依赖声明替身）。CLI 回归使用真实导出和回执源码，其他五个未恢复模块使用调用即退出 97 的局部运行替身；无真实 Docker、固定 Git 材料或数据库访问。三个最终实测 Git Blob：export 35f88675e7ab6f499db71365bc48bc37d0a1604f、cases 3990f26760be3df0cc20c07c870f36c0cfbbcacb、receipt 2bf0eccb4cc9c0d61918f20f2220914b0b36654d。共享配置精确入口及 package JSON 静态核对通过，ready 原命令不变；集中预计 159 项（146+13），本轮仅实际执行上述 13 项，不把上轮历史实测累加为本轮通过。正式 config:check、Vite+、中文、文档、真实 Docker 归档尚待维护者集中验收。

此次仅完成本机镜像原始归档导出和前后身份绑定代码候选。全量 inspect 对比采取保守策略，标签或其他目录字段变化也拒绝；不自动重新打标签或放宽字段。进程关闭未确认仍失败；临时文件逻辑删除不承诺物理安全擦除或抵御同机管理员。传统存储若不能取得 Buildx 原始目标仍拒绝。基础镜像前缀、内层文件系统及 pnpm 链接、完整依赖闭包、SBOM/许可/漏洞、双容器隔离及同连接 SCRAM 仍待完成。所有内容、安全、启动及数据库/生产准入保持 false；不初始化、不执行真实数据库写入、不合并、不改变 ADR-0080 原路线及独立操作授权。

详见 [ADR-0080 第 11.8.25 节](adr/0080-gateway-trust-postgresql-transaction.md)。

## 2026-12-10 · A9-07c3b2 独立基础镜像层前缀核验候选

新增 `scripts/gateway-trust-db-native-base.mjs` 及独立入口 `db:prisma8:gateway:native-tool:base`，唯一确认参数 `--confirm-review-gateway-trust-native-tool-base`，标准输入仍为独立保留的原构建报告。固定两组原始证据分别为 `.artifacts/gateway-trust-native-tool/base-evidence/bookworm/` 和 `.artifacts/gateway-trust-native-tool/base-evidence/bookworm-slim/`，每组严格只允许 `index.json`、`manifest.json`、`config.json` 三个普通单链接文件，每份最多 2 MiB，复用原固定目录/文件身份读取器；已有目录被 Git 及 Docker 构建上下文忽略。先于 Docker 读取并审核两组证据，原构建报告和候选归档沿 11.8.24/25 同次复核，按完整 ID 导出，不使用标签或平台筛选；只在同次真实归档的 buildMetadataBound、layerDigestsVerified 均成立、层数一致且存在新增层时，对运行基础镜像的完整有序 DiffID 与候选归档前缀逐一比较。压缩层描述符摘要及大小是否完全相同另行报告，不将正常重压缩等同于 DiffID 漂移。基础前缀失败仍让原只读导出完成回执后置复核及临时归档回收，随后拒绝；原导出失败不冒称回收完成。成功返回前再次读取并比较两组六份原始字节；任何漂移、额外文件、身份或摘要异常均拒绝。

协作 Linux Node 22.16.0 首轮新增 12/12；强化正确确认参数下真实 CLI 空回执的固定诊断后，实际复跑新增基础层 12 项与既有导出 13 项，共 25/25（1014.674464ms，0 失败、取消、跳过），两份新增 MJS node --check 通过。真实 Node 子进程、临时文件、硬链接拒绝、既有 readBounded/fixedDirectory、原镜像导出编排及原回执读取入口实际执行；正向基础元数据为独立合成 JSON，候选 OCI 审核端口、Docker 与正向回执为替身，真实材料和归档尚未取证。局部 TypeScript 5.8.3 checkJs 通过（四份依赖声明替身），原中文检查器实际扫描新两文件加六个空配置占位，8 个受检文件通过，不能代替全仓 messages:check。实测新增源码 Blob 375649292e1e6b228d90c2da55450082c48a0432、测试 Blob 93af1824ca22533a43657028c0111e965849135c；既有导出源码 35f88675e7ab6f499db71365bc48bc37d0a1604f、导出测试 3990f26760be3df0cc20c07c870f36c0cfbbcacb、回执 2bf0eccb4cc9c0d61918f20f2220914b0b36654d、构建读取器 bf1814960afff18fbe2dcb54b7f0a264c904360f、Dockerfile 5ec7335892d146701eac357049b4fea3dd523dc3 与当前父提交一致。未恢复的模块仅用于无副作用拒绝替身，不纳入 Git。同步根 package 与共享配置精确断言，ready 原命令不变，真实入口不接入默认质量链；集中预计 171 项（159+12），本轮实际仅 25 项，正式 config:check、Vite+、全仓中文及 docs:check 待集中验收。重新取得当前 AI_MISTAKES 全文并筛查 E-169/E-171/E-235/E-236/E-258/E-261/E-263 等相关条目，未逐段通读全文；本轮无新增已确认代码事故，不虚构 E 编号。

实际成功时才报告 GATEWAY_TRUST_NATIVE_TOOL_BASE_PREFIX_REVIEWED、buildBaseMetadataVerified、runtimeBaseMetadataVerified、runtimeBaseLayerPrefixVerified、baseEvidenceRechecked；此为固定元数据与候选实际解压层的前缀证据，不表示独立基础层全部 Blob 已取得、构建阶段执行已认证、签名/SBOM、内层文件系统语义或完整供应链安全。baseImageVerified、buildStageExecutionVerified、imageContentVerified、imageSecurityVerified、toolImageApproved、startupAdmitted 及六项数据库/生产准入仍为 false。不自动 pull、build、load、启动容器或连接/初始化数据库，不更改既有构建定义、锁文件、导出入口或原路线。下一批继续内层文件系统、whiteout/链接及 pnpm 依赖语义审核，后续完整依赖/SBOM、双容器和同连接 SCRAM；真实操作独立授权，PR #308 保持 Draft，不合并。

详见 [ADR-0080 第 11.8.26 节](adr/0080-gateway-trust-postgresql-transaction.md)。

## 2026-12-10 · PR #308 内层文件系统与依赖链接审核候选

在原 OCI 摘要审核内部复用已校验 DiffID 的解压字节，新增独立内存文件系统模型与 pnpm 依赖链接审核，不改变旧摘要入口；不向宿主解包或执行文件。依据 [OCI Image Spec v1.1.1 Layer](https://github.com/opencontainers/image-spec/blob/v1.1.1/layer.md)，先应用同层 whiteout/opaque whiteout 对下层的删除，再应用本层普通条目；预检所有声明条目的同层祖先，拒绝非目录父路径、通过符号链接写入、重复/穿越/控制字符路径。支持 USTAR 前缀、局部 PAX 的 path/linkpath 及三个时间字段的有限验证；未知 PAX（包括 xattr/ACL/capability）、GNU 扩展、特殊设备等未支持语义拒绝。非空目录替换须显式 whiteout。同层先出现的普通文件可作为硬链接目标，验证模式/uid/gid 与依赖区域，拒绝前向及跨层硬链接；后续覆盖源文件不改变已有别名身份。记录可见普通文件 SHA-256、大小、权限、所有者、链接身份与清单摘要；隐式目录属性不推定。系统目录链接仅做词法检查，不声称全部系统链接已解析。最终两个依赖根 /workspace/node_modules、/workspace/apps/server/node_modules 须为普通目录，依赖区所有存活符号链接按路径分量动态解析，只允许相对链接及两根间必要祖先路径；拒绝越界、悬空、绝对目标、非目录经过、循环和祖先链接。单层 512 MiB、累计 1 GiB、128 层、300000 条目/节点预算及累计路径 64 MiB；单路径 4096 UTF-8 字节、128 分量、单分量 255 字节；局部 PAX 64 KiB/16 字段；链接 40 跳、单链接 4096 步、累计 4000000 步及队列 256。模式中的 setuid/setgid 计数用于后续审核，并非批准。

独立 CLI `pnpm run db:prisma8:gateway:native-tool:filesystem -- --confirm-review-gateway-trust-native-tool-filesystem` 使用原留存构建报告标准输入，复用独立基础层、回执和完整镜像导出链路。成功时才签发 GATEWAY_TRUST_NATIVE_TOOL_FILESYSTEM_MODEL_REVIEWED、innerTarModelVerified、dependencyLinkTargetsVerified，并保留基础前缀证据；成功路径完成回执和基础证据后置复核及临时归档回收；模型拒绝路径也回收，但不宣称后置复核完成。真实入口不加入 ready；旧摘要入口不改变。filesystemSemanticsVerified、dependencyClosureVerified、baseImageVerified、buildStageExecutionVerified、imageContentVerified、imageSecurityVerified、toolImageApproved、startupAdmitted 及六项数据库/生产准入仍为 false。实际 workspace 依赖链接及新增层载荷尚未取得，不推定官方镜像布局已符合模型，不复制源码或删除链接。

局部 Node 22.16.0：首轮模型 11/12，复现同层符号链接父路径与 whiteout 冲突未拒绝，修复预检后模型 12/12（81.69759ms），新完整专项 17/17（449.227392ms）；最终三组实际 42/42（1111.268934ms，0 失败、取消、跳过；新 17、基础层 12、导出 13）。四份 MJS node --check 通过；TypeScript 5.8.3 局部 checkJs 通过（Docker Runner、构建读取器、回执三份局部声明替身）；原中文检查器在四份变更代码及六份空配置占位文件的独立夹具中实际检查 10 个文件通过，不代表全仓通过。运行复用真实 OCI、身份、基础层、导出、回执及构建读取器代码；未恢复的构建模块和 Docker Runner 使用调用即退出 97 的运行替身，未提交替身。正向使用合成 OCI raw/gzip/Zstd、独立合成基础元数据、回执端口替身及真实 Node 二进制子进程代替 Docker，覆盖恶意内层摘要自洽拒绝、回收及 CLI 空报告拒绝。此前独立归档专项文件恢复遇压缩传输距离错误（E-171 类），未重新执行该旧专项 10 项；恢复的实际归档与身份模块 Blob 已核对。没有真实 Docker、官方六份基础原始元数据、固定 Git 材料或数据库访问；固定 pnpm/Vite+、全仓 config:check/messages:check/docs:check 及真实归档待集中验收。重新获取 AI_MISTAKES 全文并筛查相关条目，未逐段通读。

最终实测并上传的 Git Blob：filesystem db0c8884b698b970b5e9e7876f620363ea860713、filesystem-run 020ad301cc26a4106b12bb3530e2f354cf37255b、filesystem cases c667e9b6c4252f4c0329763f9c5477b4ee6bdc20、archive 665ec07aba52401e2921ec43dff4fcadb9b7bc64。根 package JSON 和共享配置精确命令静态核对通过，ready 原值不变。集中预计 188 项（171+17），不把历史实测累加为本轮通过。

下一批继续原路线的内层载荷与依赖闭包：固定新增层路径、包清单与实际文件及链接关系、权限/敏感载荷审核，再继续 SBOM/供应链、双容器和同连接 SCRAM。保留真实操作独立授权，不自动 pull/build/load、启动容器、连接或初始化数据库；不改构建定义、锁文件或 main。PR #308 保持 Draft，不合并。

详见 [ADR-0080 第 11.8.27 节](adr/0080-gateway-trust-postgresql-transaction.md)。

## 2026-12-10 · A9-07c3b2 固定新增层载荷与三包实际文件绑定候选

新增固定载荷模型及独立入口 `db:prisma8:gateway:native-tool:payload`，唯一确认参数 `--confirm-review-gateway-trust-native-tool-payload`，标准输入仍为独立保留的原构建报告。生产入口先复用 readNativeToolBuildInputEvidence 重新取得固定 Git 材料及两个原始归档证据，再复用原基础镜像元数据、回执复验、完整 ID 导出及后置复核。按独立运行基础镜像的有序 DiffID 分隔基础/新增层，拒绝错误、稀疏及越界列表；同次归档实际解压层摘要前缀匹配后才签发有限载荷报告，外层编排仍执行完整基础描述符/前缀复核。仅复用内层模型的解析、元数据和链接解析，不重复解包、不执行归档文件；原摘要、基础层和文件系统入口行为保留。

新增层仅允许 /workspace、/workspace/apps、/workspace/apps/server、/workspace/evidence 及两个固定 node_modules 根与其子路径，以及 Server package.json、input-evidence.json、evidence/tool-payload.json 三个固定普通文件。基础镜像不得预置 /workspace，新增层不得 whiteout/opaque、额外系统目录或项目源码、明确敏感文件名（.git、.env 及 .env.*、.npmrc、id_rsa/id_ed25519/id_ecdsa）；非符号链接不得组/其他可写，拒绝 setuid/setgid/sticky 位，除证据目录及探针文件可在 root:root 与 10000:10000 间受限装配外，其余条目 root:root。固定六个目录须有显式属性，最终证据目录及文件属 10000:10000。其余隐式目录属性仍未知；敏感名称拒绝不是完整内容秘密扫描。仅收集固定三文件与三包候选清单原文，单文件限制 2 MiB（输入证据）、64 KiB（探针）、256 KiB（其余清单），累计 16 MiB、64 项且不接受重复路径或选定文件硬链接替代；原模型资源预算不放宽。实际镜像若存在其他合法目录、权限、硬链接或格式，须按真实证据另行审阅，不自动降低门禁。

固定 Server Manifest 原文 1848 字节，Git Blob 58880a329e51501bbcb4b72d0288da1f4e30d2af，独立 SHA-256 918e812b2d3b57aa4b771a4ede9ca678a5b4653ebe7735b18af1f501cda65d23，模式 0444；实际原文同时核对固定 Git Blob、大小、独立构建输入报告的摘要。镜像内 input-evidence.json 与独立复验的完整输入 report 语义深相等，不依赖镜像自报。通过同一已封存内存模型，按实际 pnpm 链接解析 Server 的 prisma@8.0.0-rc.35、@prisma/orm-postgres@8.0.0-rc.25、pg@8.23.1，要求最终位置为根虚拟存储内单槽位的对应包目录，按实际包清单名称、版本及原文摘要验证；Prisma bin 仅规范相对路径，实际普通非空入口文件摘要和基础 /usr/local/bin/node 普通可执行文件摘要，与探针的 packages、nodeSha256、cliSha256 及所有关闭标志精确匹配。探针 stdout/stderr 摘要仅校验格式，不取得其原始输出、不重新执行 Node/Prisma，versionProbeOutputVerified=false；不宣称二进制版本、全部依赖或供应链已认证。

协作 Linux Node 22.16.0 先复跑上一轮三组 42/42（1174.382783ms）。接入固定载荷时首轮原三组 41/42，旧导出真实 CLI 退出 13 而非预期 1，定位归档静态引用基础层编排模块、基础模块又引用正在动态加载归档的导出入口，形成顶层 await 依赖环（E-265）。删除该反向导入，以有界独立 DiffID 列表在原归档内复核前缀，基础编排仍独立验证原完整证据；原三组恢复 42/42（990.990627ms）。新增 10 项并入已有 filesystem cases，完整该组 27/27（917.696827ms），最终三组实际 52/52（1108.85038ms，0 失败、取消、跳过）。五份变更 MJS node --check 通过；TypeScript 5.8.3 局部 checkJs 通过（原三份局部依赖声明替身，回执声明增加实际已存在的输入复验导出）。原中文检查器 Blob 3b0b0a862ca3b15018d8fbd04cbb8f1eceb99cd9 在五份变更代码及六份空配置占位文件上实际检查 11 个文件通过。正向测试使用从固定 Git Blob 还原并重算一致的真实 Server Manifest 金样，其余包清单、Node/CLI、OCI 和独立基础/输入证据为合成夹具；真实 Node 子进程二进制、原归档/文件系统/基础层/导出编排及回执空报告入口实际执行，Docker、正向回执、固定材料加载使用替身。测试子进程参数改用 gzip 后 Base64，仅为避免 Windows 长命令行，子进程仍输出原始归档字节。独立旧归档十项未在本轮执行；无 Docker、官方六份元数据、实际固定材料或数据库访问。固定 pnpm/Vite+、全仓 config:check/messages:check/docs:check 及真实归档待集中验收。重新取得 AI_MISTAKES 当前全文并核对最新 E-264 及上一轮已读取的相关条目，未逐段重新通读全文。

最终实测源码 Git Blob：payload a46726498b6be86b91990d1bf6022ce95f2cf77f、payload-run da9a73c8ebfddb06e3d87db889daf00b7d3ff6af、filesystem b8cd334d1b8d164e9e5b4c956666c50a0ed59013、archive 6ab7ceffa9dfdde6778ad8f43a115039dd93cb4e、filesystem cases c7bdacfb31505ce3c2b90b20c7dab168e6971d09。根 package JSON 与共享配置精确断言静态核对通过，原 `test:gateway:trust:boundary` 及 ready 字符串不变；真实新入口不进入默认质量链。集中预计 198 项（188+10），本轮实际仅 52 项，不把历史实测累加。

实际入口成功才签发 GATEWAY_TRUST_NATIVE_TOOL_FIXED_PAYLOAD_REVIEWED、addedPayloadPolicyVerified、fixedInputEvidenceMatched、fixedToolFilesMatched 等有限证据。保留原基础前缀、内层模型、原始回执及临时归档回收证据；拒绝路径回收但不宣称后置复核完成。filesystemSemanticsVerified、dependencyClosureVerified、baseImageVerified、buildStageExecutionVerified、imageContentVerified、imageSecurityVerified、toolImageApproved、startupAdmitted 及六项数据库/生产准入保持 false。下一批继续按固定双文档锁核对实际包清单、peer/optional 及依赖链接闭包、实际包身份与文件完整性，再推进 SBOM、许可/供应链、双容器隔离与同连接 SCRAM。真实 workspace 链接仍未核验，不复制业务源码、不删链接、不改锁、构建定义或既定路线；不自动 pull/build/load、启动容器、连接或初始化数据库；PR #308 保持 Draft，不合并。

详见 [ADR-0080 第 11.8.28 节](adr/0080-gateway-trust-postgresql-transaction.md)。

## 2026-12-10 · A9-07c3b2 固定锁预期依赖图候选

新增独立固定锁预期图候选 `scripts/gateway-trust-db-native-lock-graph.mjs` 与 `gateway-trust-db-native-lock.mjs`。入口 `pnpm run db:prisma8:gateway:native-tool:lock -- --confirm-review-gateway-trust-native-tool-lock` 只接受唯一显式参数，从本机固定 Git Blob 读取原始字节（禁替换对象、禁 lazy fetch、禁交互，10 秒与固定字节预算），复用原 nativeToolSourceFiles 及 reviewNativeToolSourceFile，先核对长度、Git 对象及独立 SHA-256，再解析完整固定 UTF-8 字节；不读取当前工作区锁文件，不加载候选镜像解析器，不安装依赖。成功才输出 GATEWAY_TRUST_NATIVE_TOOL_EXPECTED_LOCK_GRAPH_REVIEWED、固定输入及有序预期图的 SHA-256。固定双文档锁的有限解析器只处理已审查形态，不作为通用 YAML 解析器，不接受任意锁作为生产证据。第一文档的引导锁与第二文档工作区锁分离，解析第二文档 apps/server 的三固定入口及其可达快照、完整嵌套 peer/补丁键、别名边、包完整性字段、直接 peer 声明、传递 peer 提示、可选标记、Linux x64 glibc 平台限制，拒绝重复/缺失/歧义引用、不可满足的必需边或 peer、可达的未支持内置依赖等；不重新实现 semver 或推定实际安装情况。

固定源提交 380b605e2f292128df17b0db56c5062bd3f4bf08 的锁原文 335065 字节，Blob c84d33e449f228fee0e2818966603a8713d78efb。协作连接器取得该原文并重新创建同内容 Blob，实际 SHA 一致；以生成候选源码的同一纯解析函数在 V8 执行实际原文，240 个兼容可达快照（200 必需边可达、40 仅经可选关系可达）、364 条兼容边（含 43 peer、33 optional）、68 个被平台排除的快照/68 条平台排除边、29 项 Server 直接依赖含 2 条 workspace link，命中固定 @mapbox/node-pre-gyp@2.0.3 补丁上下文。这是三固定工具的预期图，不是全部 Server/根工作区安装名册或实际镜像包数量；未验证可选包是否真实安装、peer 版本范围是否满足、包归档原件、补丁后文件及实际链接。

协作 Linux Node 22.16.0 新增十项专项首次实际 9/10，正向夹具预期少算 optional 返回 Prisma 的循环边，实际兼容边 8 条；修正预期计数及无效重复字符串替换后实际 10/10（215.899735ms，0 失败、取消、跳过），三份新增 MJS node --check 通过，TypeScript 5.8.3 strict checkJs 局部通过。Graph 模块为本地完整实测源码；固定锁 CLI 局部依赖使用原固定材料记录及实际校验函数的精简副本，未恢复完整构建模块；本地真实 Git 缺失对象拒绝及 Node CLI 缺确认拒绝通过，真实完整固定 Git 对象正向 CLI 未执行。完整实际锁的纯函数执行为 V8 而非 Node 全入口；未实际复跑旧 198 项、全仓 Vite+、中文文案、config:check、docs:check、Docker 或数据库。已重新读取当前相关文档与错误复盘相关条目，未逐段重新通读全文。新增测试已接入既有 test:gateway:trust:boundary，并同步共享配置精确断言，package JSON 静态核对通过；ready 原字符串不变，真实固定 Git 复验独立执行。集中预计 208 项（198+10），本轮实际仅 10 项。

本地最终 Git Blob：lock-graph 078afd78f0e42b77d913eae0b734f0aaca1e3355、lock a5727b0c3dc1f19c2443d9272a7d4299cd849a05、lock cases f58c804f51b9309abb38c53a6c2613c597b7a24f，均与创建的远端 Blob 一致。

本批仅固定预期图，不把推导结果作为真实安装图或完整依赖闭包通过。actualDependencyGraphVerified、dependencyClosureVerified、packageFilesVerified、imageContentVerified、imageSecurityVerified、toolImageApproved、startupAdmitted 和六项数据库/生产准入保持 false；不改固定锁、构建定义、真实载荷审核或原路线。下一批按实际虚拟存储包清单和链接逐边比对预期完整快照，明确平台不符、缺失可选包、同名不同 peer 上下文、workspace 悬空及额外载荷的边界，再进入包文件/SBOM/供应链及双容器和同连接 SCRAM。仍需独立真实操作授权，PR #308 保持 Draft、不合并。

详见 [ADR-0080 第 11.8.29 节](adr/0080-gateway-trust-postgresql-transaction.md)。

## 2026-12-10 · A9-07c3b2 三工具实际依赖图结构比对候选

新增 `gateway-trust-db-native-dependencies.mjs` 及独立入口 `db:prisma8:gateway:native-tool:dependencies`，唯一确认参数 `--confirm-review-gateway-trust-native-tool-dependencies`，标准输入仍为独立原构建报告。先独立读取固定 Git 锁与构建输入报告，精确核对源提交、唯一锁文件记录（路径、Blob、大小、SHA-256）及预期图摘要，复制独立图；随后复用同次 OCI 摘要、基础层、固定新增载荷、实际三工具文件及原回执审核。原载荷、归档和导出编排增加可选内部预期图参数，原入口不传图、行为不扩展。只在原内层 TAR 解析观察器中读取新增层的规范虚拟槽位 package.json 原文，单份最多 256 KiB、最多 3000 份、累计 32 MiB；拒绝重复、硬链接替代及非普通文件。封存后核对实际最终文件长度及 SHA-256，新增只读目录直属项枚举（依赖根内普通目录、封存后使用，返回冻结排序名称），不解包、不执行候选 JS、不增加 Docker 命令。

从 Server 三固定入口沿实际符号链接进入根 .pnpm 单槽位的对应包目录，保留完整快照键，不推定槽位名称编码；快照到路径、路径到快照及槽位到快照均为唯一绑定，拒绝普通目录替代链接及提升目录伪装槽位。对遍历包逐项比较实际清单名称、版本、依赖声明名、peer 声明及可选性；实际必需声明不得被锁的可选关系弱化，未锁定声明拒绝（未安装的可选 peer 除外），拒绝缺失必需链接及平台排除链接。兼容可选边省略时拒绝已建模根和提升位置的同名回退候选；实际装配的可选子图仍递归核验其必需边。访问槽位的实际包入口名册必须与本包和已装配锁定边一致，拒绝额外入口、非普通作用域目录、包内嵌 node_modules；.bin 辅助目录仅核对类型，不审核脚本内容。其他未遍历规范清单数量单独记录，不把三工具预期图（240 个兼容快照）当作完整 Server/根安装名册；不解释 semver、未证明真实运行时解析与传递 peer 上下文的全部语义，实际包归档与补丁后文件真实性留后续。

协作 Linux Node 22.16.0 实际运行新增比较核心 12/12，再按真实远端 Blob 恢复原内层模型并增加封存目录、真实 USTAR 相对符号链接、悬空 workspace 与多余入口回归，14/14；补齐独立锁绑定与同槽位普通目录替代拒绝，最终两组实际 26/26（新增 16、既有固定锁 10；265.362996ms，0 失败、取消、跳过）。真实锁解析器及真实内层 TAR 模型参与新增测试；锁、包清单、归档层为合成夹具，部分纯比较用例使用封存接口替身。四份本地变更 MJS node --check 通过，核心、测试及其导入的锁图/文件系统模块 TypeScript 5.8.3 strict checkJs 局部通过。原构建模块仍为前批精简固定材料校验副本，仅用于旧锁专项。恢复文件时一次 Base64 传输截断导致 Incorrect padding，未生成候选文件；改用原文恢复并重算原 Blob b8cd334d1b8d164e9e5b4c956666c50a0ed59013，增加目录接口后精确匹配远端 Blob，记录 E-267。未恢复完整 OCI、载荷及 Docker 编排源码到本地；这三份接线的变更通过远端原文锚点逐项静态核对，未实际运行新 CLI 全导入、正向 OCI 编排、正式全仓类型/Lint/中文/文档、真实 Docker、实际包和数据库。已获取当前错误复盘并筛查相关条目，未逐段重新通读全文。

本地最终实测/检查字节 Blob：dependencies ebaca580c01f5c5c0b857ecc7818112519a99ded、cases 22c42660c4f75a93430f9213b8ba21de0e94f3e0、filesystem af5c20a0ec4314d1404ec81380cb7efe849081a2、dependencies-run 49ab9c1afb06668f8ceb4f657ca911b1d14cd672（该入口仅语法检查）；远端静态接线 payload 7590f6f37c1e0589c40eadcc01098c744de61e3d、archive fc252860eee62652e50cd7e2ce40adcd505fbdf0、payload-run 2adf41bc8dc7d90c024a51c890893d4da3dc869c。同步 test:gateway:trust:boundary 与共享配置精确断言；ready 原命令不变，实际入口独立确认。集中预计 224 项（208+16），本轮实际仅 26 项。

真实入口成功须同时满足同次三工具图结构、原载荷、独立基础层前缀、原回执及归档回收，最后再次读取并深比较独立固定锁报告；签发 GATEWAY_TRUST_NATIVE_TOOL_ACTUAL_GRAPH_REVIEWED、actualToolGraphMatched、实际图 SHA-256、各类边及未遍历清单数量、expectedLockEvidenceRechecked。所有 actualDependencyGraphVerified、dependencyClosureVerified、packageFilesVerified、imageContentVerified、imageSecurityVerified、toolImageApproved、startupAdmitted 及六项数据库/生产准入继续 false；固定 workspace 悬空链接按原内层模型拒绝，不复制源码、不删除链接、不改锁或构建定义。下一批优先完成真实归档编排离线回归和完整安装名册边界，再推进独立包归档完整性及补丁后文件审核、SBOM/许可、供应链、双容器隔离与同连接 SCRAM；真实操作独立授权不变。PR #308 保持 Draft，不合并。

详见 [ADR-0080 第 11.8.30 节](adr/0080-gateway-trust-postgresql-transaction.md)。

### PR #308 补充：原生 Node 实际依赖图集成取证

固定源码 `1755d620a12cb2f5de61ced5623cc66adfc7d9f2` 的 15 份生产 MJS 已恢复、逐份重算 Git Blob 与远端一致，Linux Node 22.16.0 语法检查 15/15。真实新 CLI 负向 4/4；真实 Node 同次 OCI 集成临时探针 9/9，完整合成图 7 快照 8 边、缺省可选图 6 快照 6 边，raw/gzip/zstd、实际子进程、后置漂移拒绝及归档回收通过；旧载荷入口兼容。首次探针 6/9 为临时夹具 ACL 字段误名，修正并加强阶段计数后 9/9。上次 V8 适配 8/8 不等于原生测试，文档未落入分支；本轮独立记录原生取证 13/13，不变更集中预计 224 项。详见 [ADR-0080 第 11.8.30 节](adr/0080-gateway-trust-postgresql-transaction.md) 补充记录。

仅文档提交；GitHub DNS 直连、完整工作区和 pnpm/Vite+ 未恢复，未重新逐段通读错误复盘全文，临时探针不进入仓库。未恢复真实 Docker runner、未执行实际 Docker/真实锁全装配、完整包与供应链审核、全仓质量链或数据库。闭包、文件真实性、安全、启动及数据库/生产准入保持 false；下一批继续完整安装名册边界，不扩大授权；PR #308 保持 Draft。

## 2026-12-10 · A9-07c3b2 完整安装名册范围设计取证

PR #308 在 e613018c 已完成原生 Node 离线集成补充取证 13/13，本批不重复开发三工具审核。依据固定构建材料的双文档锁（335065 字节、Blob c84d33e449f228fee0e2818966603a8713d78efb）和实际锁解析函数，进一步分析 17 个工作区导入器、917 个包与 917 个快照；Server 单独 519 个兼容可达快照，Server/Core/TSConfig 加根与 Tooling 的候选五导入器合计 533 个（488 必需关系可达、45 仅可选关系可达、926 兼容边、111 平台排除快照），比三工具多 293 个。全工作区 786 个兼容可达快照不是候选安装许可名册；第一文档引导锁与运行包分离。实际装配数量及根导入器选择仍待固定 pnpm/真实 OCI 证明。

固定 Dockerfile 只复制根和 Server 两棵 node_modules；锁内四种根/Server workspace 链接如在最终镜像保留，将触发现有依赖区域门禁。Linux Node 22.16.0 使用实际 filesystem 模块及 GNU tar 合成 USTAR 探针 5/5（一个内部链接成功、四个 workspace 链接固定拒绝），临时目录回收。不能把合成探针视为真实镜像布局。候选完整名册需枚举实际槽位、入口、提升目录及辅助文件并逐项绑定独立完整锁；包归档先核对独立 SHA-512，再比对补丁后路径、类型、大小和摘要。详见 [ADR-0080 第 11.8.31 节](adr/0080-gateway-trust-postgresql-transaction.md)。

本批仅设计及离线取证，不改生产代码、正式测试、配置、Dockerfile、锁或 ready。AI_MISTAKES 全文已取得但未逐段重新通读，按 AGENTS 保留代码修改门禁。集中预计 224 项不变；实际 Docker、固定 pnpm 完整安装、包归档、全仓质量链及数据库未执行，独立操作授权不变。PR #308 保持 Draft，继续完整实际名册、包原件及补丁后文件、SBOM/许可证与供应链，再推进双容器隔离和同连接 SCRAM。

## 2026-12-10 · PR #308 五导入器预期安装候选图实现

- 五导入器预期安装候选图已实现，原三工具图保持逐字兼容。固定锁原文 V8 复验：533 兼容快照、488 必需关系、45 仅可选、926 兼容边、111 平台排除快照、36 外部直接引用/29 不同快照、5 个工作区链接；不等于实际安装。独立确认 CLI 仅从固定本地 Git Blob 推导，报告与旧三工具图分离，所有真实准入继续 false。
- 协作 Node 22.16.0 实际锁专项 16/16（原 10+新 6，315.800544ms，无失败、取消、跳过），三份变更和原构建辅助模块 Git Blob 一致、四份语法检查及 TypeScript 5.8.3 strict checkJs 局部通过。首次类型目录选择错误，改用已安装 Node 类型后通过。编码前逐段阅读错误复盘 2375 行。既有测试入口已接入 ready，集中预计 230 项（224+6）。
- 未恢复完整固定工具链、未运行完整质量链、真实固定锁本地 CLI 正向、Docker、包归档及数据库；固定锁原文计算为 V8 适配。未改锁、依赖、构建或链接门禁。继续同次 OCI 完整实际安装名册、包归档及补丁后文件真实性；保持 Draft 和独立真实操作授权。详见 [ADR-0080 第 11.8.32 节](adr/0080-gateway-trust-postgresql-transaction.md)。

## 2026-12-10 · A9-07c3b2 实际安装名册核心候选

新增独立安装名册核心，枚举两棵复制依赖根及根虚拟存储，核对普通槽位、作用域、清单原始字节与最终身份、直接/传递链接、提升目标及限定辅助项类型。可见 Server 必需外部入口缺失、额外直接入口、工作区入口、未知名称版本、空槽或多包槽、绑定冲突、额外边及可选回退入口均拒绝；根缺失入口、不可由可见入口绑定的候选槽和未匹配快照分项计数，不按槽名或同名版本猜测 peer/补丁身份。

Linux Node 22.16.0 实际执行 `node --test scripts/gateway-trust-db-native-installation-roster.cases.mjs` 9/9（79.239435ms，零失败、取消、跳过），两份候选源码语法检查通过；TypeScript 5.8.3 strict checkJs 采用根据当前锁图返回字段建立的独立声明替身局部通过，未恢复正式工具链。测试使用合成锁图和已封存模型接口替身，不是实际 USTAR、OCI 或 Docker 验收。实际本地 Git Blob 与远端上传一致：核心 7b1b930467ab759745e442a685fdaf308d03ab2f，测试 27443135b40a7368e0c1292b9883c3250e850945。编码前逐段重读当前 AI_MISTAKES.md 全部 2375 行。既有边界专项与共享配置精确断言同步追加测试，ready 原命令不变；集中预计 239 项（230+9），本轮仅实际运行新增 9 项。

本批仅独立核心及回归，尚未接入真实归档编排或新增 CLI，不执行 Docker、不改依赖、锁、Dockerfile 或现有三工具审核。未验证实际根安装选择、未绑定槽的完整边、包声明与 peer 范围、提升许可、辅助内容、包文件与补丁真实性；actualInstallationRosterVerified、actualDependencyGraphVerified、dependencyClosureVerified、packageFilesVerified、auxiliaryContentsVerified 及全部运行、安全、数据库/生产准入保持 false。后续先接入同次封存模型和独立前后锁证据，再做真实 USTAR/OCI 回归、独立包归档及补丁后文件、SBOM/许可、供应链、双容器和同连接 SCRAM；不改变既定授权。PR #308 保持 Draft。

详见 [ADR-0080 第 11.8.33 节](adr/0080-gateway-trust-postgresql-transaction.md)。

## 2026-12-10 · A9-07c3b2 同次 OCI 双证据接线候选

- 原固定载荷、OCI 描述符/层摘要/压缩边界、三工具图和原回执审核均保留。仅增加独立五导入器图参数，同一次新增层观察、同一个封存模型先核对三工具图再枚举安装名册；缺失三工具图时不得单独启用名册。完整名册结果置于 installationRosterEvidence，保留原三工具 absentOptionalEdgeCount 等计数语义。
- 独立入口 gateway-trust-db-native-installation-roster-run.mjs 仅接受 --confirm-review-gateway-trust-native-tool-installation-roster 和原构建报告标准输入。固定三工具图、五导入器图与构建输入分别绑定唯一固定锁记录及各图摘要；沿用原镜像身份、临时归档回收和原回执/基础层复验，成功后重新读取并精确核对两份锁证据和构建输入。只签发有限枚举与摘要证据，actualInstallationRosterVerified、actualDependencyGraphVerified、dependencyClosureVerified、packageFilesVerified、auxiliaryContentsVerified 及全部运行、安全、数据库/生产准入仍为 false。
- 新增 7 项 USTAR/OCI 与编排回归候选至原 filesystem.cases.mjs（旧 27 项+新 7 项，集中预计 246 项），原 test:gateway:trust:boundary、共享配置和 ready 命令未改变。测试夹具覆盖三种层编码、未绑定槽位、旧三工具报告兼容、范围外槽位、双图绑定与归档回收、双锁/输入漂移及 CLI 参数拒绝；完整候选回归尚未实际执行。
- 协作 Node 22.16.0 实际复跑旧名册核心 9/9（112.058433ms），新入口源码 Git Blob 9e5050d3221b93a619214af5de6a3fcb13d1d1e1 与本地一致并通过 node --check。独立本地编排探针 6/6（90.767937ms，实际入口和名册绑定、提取的原三工具绑定函数、载荷/基础/本地锁替身），覆盖成功、错误双图、三类后置漂移、七项前置条件、异常脱敏、确认参数；不是仓库新增 7 项回归或完整 OCI 验收。受限网络未恢复完整工作区和固定工具链，未执行 Vite+、完整类型检查、质量链、真实 Docker 或数据库。编码前已逐段重读错误复盘 2375 行。
- 未变更依赖、锁、Dockerfile、旧真实操作门禁或 main；PR #308 保持 Draft。下一步优先补齐原生 OCI 集成复验、包归档原件和补丁后文件真实性，后续 SBOM/许可、供应链、双容器隔离和同连接 SCRAM。

详见 [ADR-0080 第 11.8.34 节](adr/0080-gateway-trust-postgresql-transaction.md)。

## 2026-12-10 · A9-07c3b2 同次 OCI 回归状态复核与独立包原件取证

- 复核父提交 39f21f7f 的原生文件系统专项实际存在 34 个测试声明（原 27、新增 7），根边界专项及 ready 接线保留；新七项完整 OCI 集成尚未执行，不将源码断言当作通过。
- 固定锁远端原文及当前纯锁解析函数在 V8 中复验：三工具 240、五导入器 533 个不同名称/版本和不同 SHA-512；两者各含同一个带补丁快照 @mapbox/node-pre-gyp@2.0.3。实际 Node/Git 复算固定补丁 3666 字节、Blob a6ab3f8af21e1dcdaec38da6bf509cc130d9119d、SHA-256 fc6dc26d54c0ffdfb451761e6c999eb6b15138a2e67c3d417e277a6bd34b57c8 与锁一致；git apply --numstat 仅读取两个受影响文件，未应用补丁。
- GitHub 直接 Git、npm registry DNS 不可用，未恢复完整仓库、固定 pnpm/Vite+ 或取得真实 npm tgz。错误复盘全文已取得但未逐段通读，按 AGENTS 仅更新取证文档。未执行新增七项正式集成、Vite+、全仓中文/文档/类型、真实 Docker 或数据库；集中预计 246 项不变。
- 下一步仍先完成新增七项同次 OCI 集成复验，再做独立原始包 SHA-512、有界包归档解析、同次封存包文件名册比较及补丁后真实性。不得把固定锁候选数量、补丁标识或模型库存摘要作为实际内容准入。全部未通过门禁及 Draft、真实操作独立授权不变。

详见 [ADR-0080 第 11.8.35 节](adr/0080-gateway-trust-postgresql-transaction.md)。

### 2026-12-10 · A9-07c3b2 原同次 OCI 受限复验补充

固定源码和原测试函数在 V8 适配环境实际执行新增六项逻辑回归 6/6、旧相关三项 3/3（两项重复复验不累计）。四项编排调用原 OCI/载荷/基础层/名册/导出实现，模拟 15 个子进程并回收 5 个模拟临时目录，最终模拟文件、目录和打开描述符均为零。Buffer、摘要、gzip/Zstd、深比较、内存文件系统、子进程与计时器使用适配或替身；初次适配初始化因缺少 SharedArrayBuffer 中断，修正适配后通过，不是仓库代码错误。未运行真实 Node CLI 第七项，也未取得任何新增七项完整原生执行证据。实际 Node/Git 固定补丁原件复算一致，未应用补丁。网络及完整工具链仍受限，不修改源码、测试、配置、依赖、锁或真实准入。集中预计 246 项不变，保留 Draft。详见 [ADR-0080 第 11.8.35 节补充](adr/0080-gateway-trust-postgresql-transaction.md)。

## 2026-12-11 · A9-07c3b2 同次 OCI 七项原生隔离复验

- 从父提交 40178fbd 恢复 11 份生产模块的规范化本地副本（去注释和行首尾空白，不改生产控制流），远端/本地字节数与 FNV-1a 64 位传输校验均一致，11 份 node --check 通过；不是原始 Git Blob 重算。原新增七项完整测试函数原文校验一致，抽取关联夹具在本地独立执行，未改断言。
- Linux Node 22.16.0 原生选定专项 7/7（743.711117ms，退出 0，零失败/取消/跳过），真实 gzip/Zstd、Buffer、摘要、OCI/TAR、二进制子进程、临时文件及目录回收；四组真实 CLI 拒绝断言通过，专用 TMPDIR 无残留。原测试依赖合成锁/基础/回执和 Node 子进程替代 Docker；未恢复的 lock/build/build-run/Docker Runner 默认材料入口使用调用即退出 97 的本地替身，实际未触发，未提交替身。先行 2/2 不重复累计。
- 局部原生执行证据已取得，不等于完整原文件 34 项或全仓集中验收。固定 pnpm/Vite+、全仓类型/中文/文档/246 项、真实 Docker、固定 Git 材料正向 CLI、实际 npm tgz、数据库均未执行；网络仍受限。错误复盘尚未逐段重读，本轮仅更新文档，无生产代码或正式测试改动。集中预计 246 项不变。后续按原路线进入独立包原件及补丁后文件审核，完整集中门禁及独立授权保留。

详见 [ADR-0080 第 11.8.36 节](adr/0080-gateway-trust-postgresql-transaction.md)。

## 2026-12-11 · A9-07c3b2 独立包归档原件审核核心候选

新增独立包归档原件审核核心 `reviewNativeToolPackageArchive(raw, expected)`。调用方必须提供独立锁定的包名称、版本、SHA-512 SRI 与补丁标识（64 位小写十六进制或 null）；审核先复制原始字节并验证 SRI，再执行解压和归档解析。拒绝 SharedArrayBuffer、空原件、超过 128 MiB 的压缩输入；限定单一无扩展头的 gzip 成员，原生 inflateRawSync 最多输出 256 MiB，并核验完整 DEFLATE 消费长度、CRC32、ISIZE。拒绝拼接成员、截断和尾随数据。

仅解析 package/ 根下的 USTAR 普通文件和目录，不执行解包或脚本，不写入磁盘；严格校验头校验和、字段及载荷填充、终止块、路径与祖先冲突，拒绝路径穿越、特殊模式、重复项、链接、设备、PAX/GNU 扩展、嵌套 node_modules 及 OCI whiteout。约束头与清单条目各不超过 100000、路径累计文本不超过 16 MiB、路径深度不超过 128、package.json 不超过 256 KiB；验证 package.json 的名称版本。输出按相对路径排序并冻结的类型、大小、模式、文件 SHA-256 清单及独立清单 SHA-256；隐式目录模式为 null。上述格式和预算属于保守候选边界，未受支持的真实 npm 归档必须拒绝，不自动放宽。

原件摘要与清单核验仅针对调用方提供的独立预期记录，不等同于来源认证、实际安装文件核验、补丁应用验证、完整依赖闭包或镜像安全。带补丁包仅绑定补丁标识；所有后续实际内容、运行、安全、数据库与生产准入保持 false。尚未接入固定锁图的包原件收集、同次封存文件模型的逐项比较或补丁后文件重建；不新增联网、Docker 或数据库操作。

实际隔离验证：Node 22.16.0 原生测试 12/12 通过（143.048282ms，零失败、取消、跳过及 todo），两份 MJS 的 node --check 通过，TypeScript 5.8.3 strict checkJs/noEmit/NodeNext 局部检查通过（真实 Node 类型声明，无类型替身）。原中文检查器在隔离目录检查两份新增源码及六份空配置占位文件，8 文件通过。最终实测源码 Git Blob 与上传一致：核心 20cce0d46f01f7547024d06aa9c1447fe8c3a194，测试 299d58776216adfc9729847fd27255e432dbcb8c。根 package.json 与共享配置精确入口同步追加测试，静态核对一致，ready 原值不变；集中预计 258 项（246+12），并非已运行 258 项。编码前已全文重读当前 AI_MISTAKES.md（2375 行）。完整固定 Node/pnpm/Vite+、真实 npm 原件及安装布局、全仓共享配置/中文/文档检查、真实 Docker 和数据库均未执行；GitHub/npm Registry 直连 DNS 仍受限。

PR #308 保持 Draft；下一步为固定锁图原件独立绑定和同次封存文件模型比对，禁止依据候选原件清单提升实际文件或运行准入。

## 2026-12-11 · A9-07c3b2 固定锁图与独立包原件绑定候选

新增 `reviewNativeToolPackageOriginals`，复用 `bindNativeToolInstallationLock` 绑定独立固定构建输入与五导入器候选锁报告，完整核对选定快照后才开始读取。选择只接受兼容候选图中的完整 snapshot，不根据名称/版本或槽位拼写猜测；空选择、重复、平台排除、陌生快照、非规范 SRI、补丁标识及同一 SHA-512 跨包身份冲突拒绝。原始 SRI 规范解码为 64 字节并重新编码比较，文件名只由这 64 字节生成 `sha512-<128位小写十六进制>.tgz`，不拼接包名、版本、URL 或外部路径。按原始 SHA-512 合并相同名称/版本的不同上下文，每个完整快照独立保留 required 和 patchHash；只对原始未应用补丁的字节调用上一批归档审核，不将原件完整性推导为补丁已应用。未选中候选、选中原件缺失、必需候选与可选候选缺失分别计数，selectedOriginalsComplete 只表示选定集合原件齐全。缺失原件为明确 undefined，空文件、读失败、非 Buffer、共享缓冲、摘要或格式拒绝不得计为缺失或部分成功。请求及原件清单确定性排序、冻结并分别生成 SHA-256 摘要。

候选预算：最多 3000 个快照、选择文本 1 MiB、单压缩原件 128 MiB、累计压缩 512 MiB、累计展开 1 GiB、累计清单 300000 项和路径文本 64 MiB，复用上一批单包 gzip/USTAR 预算；累计展开和清单在逐包审核后核验，不声称所有极限负载已实际测试。

新增 `runGatewayTrustNativeToolPackageOriginals`：固定目录 `.artifacts/gateway-trust-native-tool/package-originals`，与 bootstrap、构建上下文、镜像和 pnpm 缓存分离；目录不存在整体拒绝，不扫描或读取未选中原件。复用原 fixedDirectory/readBounded 普通文件、有界读取、单硬链接、身份前后核对及关闭边界；逐次核对三层目录的设备、inode、修改和状态变更时间，成功后重新读取两份独立固定证据及目录。此为保守目录漂移检查，并非对恶意并发的原子目录锁。真实默认装配 `readGatewayTrustNativeToolPackageOriginals` 延迟引用原固定 Git 锁和构建输入读取器，不增加独立 CLI、下载、写入或镜像操作；后续同次封存名册必须提供已绑定实际槽位的快照集合，本批未接入名册或实际包文件比较。

协作 Linux Node 22.16.0 实际先复跑上批完整归档 12/12（235.494748ms），新增绑定首轮 13/13；补充缺少目录负例后两组 25/26，测试 rmSync 删除空目录未指定递归导致 ERR_FS_EISDIR（E-268）。修正限定临时测试目录的删除参数，最终两组实际 26/26（原 12 + 新 14，252.511643ms，0 失败、取消、跳过或 todo），两份新 MJS node --check 通过，TypeScript 5.8.3 strict checkJs/noEmit/NodeNext 局部通过（四份依赖声明替身，真实 Node 类型）。使用原归档模块和测试完整 Git Blob，与远端一致；原名册绑定及原构建读取器的实际函数原文片段分别 1539/1526 个 UTF-16 码元、FNV-1a 2370ae76/ef35c691，与固定远端原文一致，未恢复两份完整模块。新增测试使用合成独立锁与构建报告、真实 Node gzip/TAR、文件系统、硬链接、目录链接、文件身份和目录时间变化；不是实际固定 Git 材料正向装配或 npm Registry 归档验证。真实默认材料装配未调用；原中文检查器在两份新增代码及六份空配置占位文件的隔离目录检查 8 文件通过。最终实测 Git Blob：核心 a816b6aaac78f082b58a397bbbd44d4a5db1fd65，测试 c7be8720f2421967013366f4565aaab7899f558c；两份上传一致。测试入口与共享配置精确命令同步追加，ready 原字符串未变，集中预计 272 项（258+14），不将历史证据累计为本轮通过。重新读取错误复盘完整原文（同一 Git Blob，2375 行），对全部 686 段落进行程序化关联审查并复读相关条目，未声称逐段人工通读。完整 Windows 固定工具链、全仓 Vite+/中文/配置/文档、实际固定 Git 正向装配、真实包原件和 Docker/数据库未执行；GitHub/npm Registry 直连 DNS 仍受限。

原件选择完整不等于实际名册、包文件、补丁后内容或供应链可信；sourceAuthenticated、actualInstallationRosterVerified、actualDependencyGraphVerified、dependencyClosureVerified、packageFilesVerified、patchAppliedVerified、auxiliaryContentsVerified、imageContentVerified、imageSecurityVerified、toolImageApproved、startupAdmitted 及数据库、生产准入继续 false。下一步接入同次已封存实际名册的快照/槽位，逐项比对未打补丁的包文件，独立保留未绑定、缺失及带补丁对象；继续补丁后文件、SBOM/许可证、供应链、双容器隔离与同连接 SCRAM。PR #308 保持 Draft，不修改依赖、锁、Dockerfile、main、已有 OCI 审核语义或真实操作授权。

详见 [ADR-0080 第 11.8.38 节](adr/0080-gateway-trust-postgresql-transaction.md)。

## 2026-12-11 · A9-07c3b2 同次封存未打补丁包文件比较核心

新增 `reviewNativeToolPackageFiles`，仅从同次安装名册完成全部入口/依赖边绑定后形成的实际槽位记录选出完整快照；可选内部同步原件审核端口接收冻结、排序的已绑定快照，不接收镜像自报 JSON 或猜测槽位拼写。零绑定不读取原件；原有名册未传入端口时保持原报告字段及 installationRosterSha256 语义。端口必须由上层独立固定锁与原始压缩字节审核装配；本层复核候选图摘要、原件选择摘要、精确快照集合、名称/版本/SRI、补丁/必需性上下文及原件清单摘要，拒绝选择遗漏、额外、重复、图漂移或报告变化。不能单凭自洽摘要认证外部报告，实际材料来源和固定输入的上层复核仍是必要门禁。

只对原件已取得且未打补丁的已绑定槽位，使用同一已封存模型的 inspect/listDependencyChildren 从普通包根逐层双向枚举。清单原文、相对路径、目录/文件类型、文件长度、SHA-256 及三位执行权限掩码须匹配；拒绝缺少或多余文件/空目录、非规范路径、链接类型替换、内容及执行位差异，失败后名册不可复用、不签发报告。比较最多 300000 个条目、累计相对路径文本 64 MiB，单分量 255 字节、深度 128。目录只比较类型，不宣称所有权或目录模式一致；文件普通读写位不比较，由原新增层权限策略独立约束，原件执行位精确匹配为本批保守候选，尚未验证真实 pnpm 归一化语义。硬链接在现有模型中已经折叠为最终普通文件节点，本批只证明对应字节与执行位，不证明原始链接结构或隔离。未绑定、未打补丁但原件缺失、带补丁三类单独统计，带补丁原件缺失为带补丁子计数，不把未知内容当作匹配。结果作为可选 packageFileEvidence 嵌套在原名册内，比较摘要绑定同次名册摘要、候选图、独立原件集合和各实际槽位分类/匹配清单；不公开包文件原文。所有完整名册、实际依赖闭包、包文件、补丁、辅助内容、来源、镜像安全、运行、数据库与生产准入保持 false。

Linux Node 22.16.0 实际从固定远端原文恢复完整原名册及内层文件系统模块，复算原始 Git Blob 7b1b930467ab759745e442a685fdaf308d03ab2f、af5c20a0ec4314d1404ec81380cb7efe849081a2 一致；复核原归档、原件绑定及其测试的原始 Blob 与前批一致，原名册九项测试 Blob 27443135b40a7368e0c1292b9883c3250e850945 一致。新增测试使用真实 Node SHA-256/SHA-512、gzip/USTAR、完整实际内层模型、原名册拓扑和原件选择绑定，独立锁与构建输入为合成夹具。先三组 39/39，补充两项负例后三组 41/41；最终四组实际 50/50（新增 15、旧名册 9、原件归档 12、原件绑定 14；513.789315ms，0 失败、取消、跳过或 todo）。旧原件绑定的实际本地文件读取复用上一批原构建读取器原文片段，非完整构建模块；真实默认固定材料装配未调用。三份变更 MJS node --check 通过，TypeScript 5.8.3 strict checkJs/noEmit/NodeNext 对新增、变更、旧名册测试及实际文件系统模块和导入依赖局部通过（四份前批依赖声明替身，真实 Node 类型）；首轮检查命令指定了无 Node 类型声明的目录，改为本机已安装 ts-node 的 Node 类型目录后退出 0，未通过修改业务代码掩盖。原中文检查器在隔离目录 16 个自有代码或配置文件通过（含六份空配置占位文件）。最终实测 Git Blob：比较核心 077c295a87448b7b2ed427d96a8cf9a1791de757、名册 0f668d2196611afaab40c95aed473541e7b71bda、测试 1d043badeaf0d5bbd50d53948695682fd8493997；与上传一致。根边界专项与共享配置精确命令同步追加，ready 原命令不变。集中预计 287 项（272+15），不是已经运行 287 项。编码前重新取得当前 AI_MISTAKES.md 全文（2381 行、340477 字符），对全文分段程序化审查并复读相关条目，未声称逐段人工通读。GitHub Git 直连 DNS 实际失败，完整固定工具链未恢复；全仓 Vite+/类型/共享配置/中文/文档、实际固定 Git 正向装配、真实 npm 原件及实际镜像布局未执行。

本批已在原名册 finish 中完成同次已封存模型接线及局部 USTAR 回归；现有 payload/OCI/宿主导出编排尚未传入原件审核端口，未新增 CLI。下一批须将内部原件读取端口沿现有单次 OCI 导出链传递，保持原三工具、独立双锁与构建输入、原回执及基础层后置复验和真实归档回收；验明同次文件证据及失败拒绝后继续补丁后完整清单、SBOM/许可证、供应链、双容器隔离和同连接 SCRAM。PR #308 保持 Draft，不修改依赖、锁、Dockerfile、main 或实际操作授权，不执行 Docker/数据库。

详见 [ADR-0080 第 11.8.39 节](adr/0080-gateway-trust-postgresql-transaction.md)。

## 2026-12-11 · A9-07c3b2 同次 OCI 包文件审核编排候选

本批将原件审核端口从原安装名册编排经载荷运行器、OCI 归档审核传入载荷模型，最终由同次封存的名册触发同步读取，不从外部清单猜测已安装包。独立新入口 `node scripts/gateway-trust-db-native-package-files-run.mjs --confirm-review-gateway-trust-native-tool-package-files` 仅接收标准输入中的原构建报告，复用固定原件目录、原始压缩包审核及有界普通文件读取器。原件读取前后再次读取五导入器锁及构建输入并与本次初始证据深比较；核对选中集合摘要、名册摘要、候选图摘要、已绑定和未绑定槽位计数、原件缺失和补丁分类。拒绝缺少名册、重复原件审核或缺失同次文件证据。旧入口不传原件端口时保持原报告语义。成功报告须通过原三工具图、基础前缀、原回执后置复验、归档回收及独立双锁/输入最终复验。失败路径沿既有导出清理流程回收临时归档，不把失败视为成功后置复验。

协作 Linux Node 22.16.0 实际隔离探针 18/18（1702.497674ms，零失败、取消、跳过、todo），覆盖旧入口、新入口、缺失与补丁隔离、缺少名册、额外文件、原件损坏、缺失证据、分类篡改、重复审核、回执漂移、构建输入及五导入器锁读取前/后/最终漂移、三工具锁最终漂移和真实 CLI 四种确认参数拒绝。使用实际固定目录、SHA-512、gzip/USTAR、包文件比较、Node 子进程二进制管道及原导出回收实现；本地完整恢复并核对三个变更模块 Git Blob：installation-roster-run 20a3567de30a5c99260208d7144e84e23d8de7b2、payload-run d25a27fa0121c95d9986a47e0b44f194e5b9dfe8、package-files-run 3b491fcdf9bdf71520235d2433a7f02258d66900，三份 node --check 通过。原 package-archive、package-originals、package-files、export 四份完整源码 Blob 分别与父提交 20cce0d46f01f7547024d06aa9c1447fe8c3a194、a816b6aaac78f082b58a397bbbd44d4a5db1fd65、077c295a87448b7b2ed427d96a8cf9a1791de757、35f88675e7ab6f499db71365bc48bc37d0a1604f 一致；基础前缀/编排、锁绑定及固定读文件、标准输入等使用原函数片段，完整 OCI 内层、安装拓扑、真实固定材料与 Docker Runner 使用隔离夹具/替身。没有把隔离探针等同于正式 OCI 集成验收，替身和临时探针不提交。六份候选原文另进行 V8 去除模块导入导出及 import.meta 后的适配语法解析，静态核对四层参数传递、固定 CLI 装配及七项新增测试。新增测试仍在已登记的 filesystem.cases 中，既有 test:gateway:trust:boundary 和共享配置精确命令一致，ready 字符串未改；集中预计 294 项（287+7），新增七项正式集成测试、完整类型、Vite+、中文/文档/共享配置门禁未实际运行。Git 直连 DNS 实际失败，无现成 GitHub Actions 工作流；本轮接续上一轮已编写的六份 Git Blob，沿用前一轮重新获取错误复盘全文并程序化关联审查的证据，未逐段人工通读。

不新增依赖、不修改锁文件、Dockerfile、main 或正式操作授权；未执行实际 Docker、数据库、Prisma、DDL/DML、授权、设备或生产操作。原件缺失、未绑定及带补丁包不能视为已匹配。完整名册、包文件、补丁、供应链、镜像安全、启动、数据库和生产准入保持 false。PR #308 继续 Draft。下一步为补丁后文件完整性，再按原路线推进 SBOM/许可证与供应链、双容器隔离、同连接 SCRAM 及集中验收；保留正式 OCI 集成复验门禁。

详见 [ADR-0080 第 11.8.40 节](adr/0080-gateway-trust-postgresql-transaction.md)。

## 2026-12-11 · A9-07c3b2 固定补丁后完整包文件审核候选

固定构建源提交 380b605e2f292128df17b0db56c5062bd3f4bf08 的锁仅有 @mapbox/node-pre-gyp@2.0.3 补丁；实际获取补丁原件（3666 字节，Git Blob a6ab3f8af21e1dcdaec38da6bf509cc130d9119d，SHA-256 fc6dc26d54c0ffdfb451761e6c999eb6b15138a2e67c3d417e277a6bd34b57c8 与锁一致）及上游 v2.0.3 两个原始文件。隔离 V8 实际用已知 abc 向量验证 SHA-1/SHA-256 实现，重算三个原始 Git Blob 一致，严格按旧新行号、上下文、增删行数及顺序重建六个修改块（install 五、package 一），不接受模糊匹配。lib/install.js 原件 Blob 51839cc88eb07eaf57b484f52032f65abe0a50f9、10875 字节、SHA-256 d8aa09d97ea682525b8921d9974cd668015234625a03c73b215379cc260a5ccb；重建后 Blob 009b72610e8dd01c1195ce6e3870aa1349fee1d3、10608 字节、SHA-256 cd71fedeadb84516a7615c136df895ebd5ecb9ad7f054f225e623fde5163cd2e。lib/package.js 原件 Blob 5a8a759affc327d8aa3db9bdbe2a19b004e14939、2309 字节、SHA-256 f252a3fac0dd1b36bbbb160b5fadaedefeff20b74eaeb82f496ac39c039e2d9d；重建后 Blob eac0819dc172e2a52fe53fbecd1fc7dd141226df、2268 字节、SHA-256 6f87e8dbe293eeef54fc0b556020fe51219d7983c6dbdca6730e36d854447f1c。不是 Git apply 或固定 pnpm 实际应用结果，亦未取得真实 npm 原件。

新增固定补丁材料与预期清单推导模块；选择快照时在读取任何原件前，精确绑定固定构建来源、包名称/版本、固定 SHA-512、完整快照补丁标识及独立构建输入中唯一补丁路径/Blob/长度/SHA-256（既有真实材料入口从固定 Git Blob 读取并计算原始证据）。固定补丁材料随原件选择摘要绑定，封存名册重新校验材料与来源、原件清单摘要、两个目标原件的类型/长度/SHA-256 和普通文件权限；仅替换两个目标条目的预期长度和摘要，保留原有路径、所有其他文件/目录及执行位，不在宿主应用补丁、执行任意补丁命令或写入原件。沿原同次已封存文件模型完整双向比较，固定补丁匹配独立计数 matchedPatchedSlotCount/matchedPatchedFileCount，patchedSlotCount 仍为所有带补丁槽位总数，pendingPatchedSlotCount 为其未匹配部分，缺失补丁原件仍为待审核子集。原未打补丁计数及无原件端口的名册入口保持原语义；未识别补丁不提升状态，固定补丁材料遗漏、错来源、原件前置文件不一致或实际任意条目变化拒绝。上层继续复核分类总数、双锁、固定输入、原回执及归档回收，所有完整准入及 patchAppliedVerified/packageFilesVerified 仍为 false。

新增八项仓库专项：实际候选源码经 V8 去除 ESM 导入导出后以 Node 内置模块适配器执行 8/8、53 个断言（SHA-256 实现已知向量复核；Buffer、assert、深比较、克隆为有限适配，原件报告和封存文件系统为合成元数据）。覆盖材料与包身份、固定前置文件、仅两个变更且其他文件/执行位保留、缺失/重复/篡改、补丁后完整清单匹配、漏应用或额外/缺失/其他文件/执行位变化拒绝、材料/来源漂移和缺失原件待审核；五份候选适配语法解析通过。实测测试 Blob 04f704b6499856baec4ae2d2bf75705fa32d6aaf，最终 dbc5660859786a5529590999c34ec4c4a0200cc6 仅对两个故意非法元数据用例增加 JSDoc 双重类型转换，经程序化核对还原后逐字一致，断言和运行语义未变。原件选择、同次导出外层接线静态核对，未执行真实固定材料/OCI 全链。Linux Node 22.16.0 可用，但两次本地压缩恢复 Blob 不匹配，均拒绝生成错误候选（E-269）；首轮临时 V8 适配器 SHA-256 局部变量遮蔽触发 TDZ，修正适配器后八项全通过，未修改生产算法。未执行原生 Node 专项、TypeScript、正式 Vite+、全仓中文/文档/共享配置、真实 npm 归档、固定 pnpm 应用及真实 OCI 回归。根边界专项与共享配置精确命令同步追加，ready 原值不变；集中预计 302 项（294+8），不是本轮已通过 302 项。GitHub 直连 DNS 失败；重新取得当前 AI_MISTAKES 全文（2381 行、340477 字符）并程序化筛查全部段落及复读相关条目，未逐段人工通读。

不新增依赖，不修改现有锁文件、补丁、Dockerfile、main 或真实操作授权，不执行实际 Docker、Prisma、数据库、DDL/DML、授权或生产操作。固定摘要表为仅针对一个既有固定补丁的保守候选；真实 npm 原件若与上游前置字节不同必须拒绝，不能为通过而放宽。下一批按原路线推进 SBOM、许可证与供应链，仍保留补丁正向实际原件、固定 pnpm 语义、完整 OCI、双容器隔离、同连接 SCRAM 和集中验收门禁。PR #308 保持 Draft。

详见 [ADR-0080 第 11.8.41 节](adr/0080-gateway-trust-postgresql-transaction.md)。

## 2026-12-11 · A9-07c3b2 同次 npm 组件、许可证及供应链取证候选

新增 gateway-trust-db-native-sbom.mjs，复用同次实际安装名册、独立固定候选锁图、原件选择及原有未打补丁/固定补丁完整文件比较。在实际包清单原文与最终封存文件身份核对后，从该已解析对象提取有限 license 声明；仅整包文件匹配且 package.json 原文 SHA-256 与独立原件或固定补丁派生清单吻合的槽位，才将声明及许可文件长度/SHA-256 作为已绑定证据。不再解压原件，不修改归档审核报告结构；无原件端口的旧名册不执行声明投影且旧 installationRosterSha256 不变，packageFileComparisonSha256 的原摘要语义保持不变。只输出安全长度不超过 256 的有限原文，区分 MISSING、UNSUPPORTED（含旧 licenses 字段、对象、冲突、超长、非法字符或不支持的文件路径）、DECLARED（不验证 SPDX 语法或选择许可证）、UNLICENSED、FILE_REFERENCE。SEE LICENSE IN 仅接受固定安全语法的根目录文件名，不访问声明路径、URL、宿主文件或执行包；已匹配清单中仅选择安全 ASCII 根目录普通文件（LICENSE/LICENCE/COPYING/NOTICE/COPYRIGHT 常见后缀及精确引用），每槽位最多 32 项，文件名最多 128 字符，记录文件长度和 SHA-256，不推断许可正文内容、覆盖全部许可文件或义务满足。缺少引用文件单独统计，空声明、未知格式、未授权、缺失证据各自分类，不以文件存在证明声明有效。

同次包文件报告增加 npmComponentEvidence，schemaVersion=1、scope=NPM_INSTALLED_SLOTS_ONLY，以实际槽位为单位保留同名同版本不同快照，记录名称、版本、位置、完整快照或 null、实际清单 SHA-256、独立锁 SRI 与补丁标识、原件归档和原始清单摘要、匹配分类与已匹配预期清单摘要；未绑定、缺失原件及未知补丁不输出已绑定许可材料，不猜测身份。仅内部原件端口可用的流程生成该清单，组件位置严格排序去重、最多 3000 槽位、组件序列化累计 16 MiB；以同次 packageFileComparisonSha256 和有序组件重新计算确定性 componentInventorySha256。宿主原编排在回执、基础层和归档回收后复核组件总数、匹配数、许可投影数以及完整组件报告重算一致，继续执行双锁/输入最终复验。生产路径所有已匹配组件须有声明投影，即使缺失或不支持也须明确记录，测试端口未提供投影时保持不可用。所有 sbomComplete、licenseReviewComplete、vulnerabilityReviewComplete、supplyChainVerified、sourceAuthenticated、imageSecurityVerified、startupAdmitted、数据库及生产准入仍 false。该清单仅是内部 SBOM 输入，不宣称 CycloneDX/SPDX 标准兼容、完整依赖关系、操作系统/Node 基础层组件覆盖、完整制品或供应链来源认证。

本批新增核心八项、现有真实 USTAR 包文件名册两项，共十项；两项既有完整 OCI 编排增加组件数量、匹配/许可计数、同次摘要及不完整门禁断言，不增加该组用例数。协作 Linux Node 22.16.0 已按 Base64 分段恢复两份新增完整源码并重算真实 Git Blob，sbom ae5461b9386c24dfe1e96a44b069e64466c5fed6（8442 字节）、sbom.cases dcf2abafa2d148a43887a49f0d3abdc5a55f351b（8964 字节）与远端候选完全一致；实际 node --check 两份通过，node --test 新增八项 8/8（179.015722ms，零失败、取消、跳过、todo）。覆盖声明原文、歧义/非法/长文本、根目录许可文件、未绑定/缺失/补丁分类、补丁派生清单、缺少引用或声明、未投影、身份漂移、文件数量与序列化累计上限、确定性摘要及准入拒绝；使用合成清单/组件元数据，真实 Node crypto、Buffer、assert/test，不使用 V8 适配器替代 Node。TypeScript 5.8.3 strict checkJs/noEmit/NodeNext 对两份完整源码及实际 Node 类型通过；首次 typeRoots 指定了不存在的全局目录，实际报 TS2688，改用 npm root -g 下 ts-node 已安装的 Node 声明后退出 0，未改源码。七份变更代码另外做去除模块导入导出和 import.meta 的 V8 适配语法解析及 LF 核对；名册、包文件、宿主编排及两份既有测试接线为远端静态核对，未恢复到本地执行。新增两项真实 USTAR 名册回归及增强的完整 OCI 回归仍待实际 Node 验收，未宣称全仓或真实 OCI 通过。原边界专项追加 sbom.cases 并同步共享配置精确命令，原 ready 字符串不变；集中预计 312 项（302+10），本轮实际只执行八项。GitHub 直连 DNS 仍实际失败；编码前重新取得当前 AI_MISTAKES 全文（2386 行、340999 字符）并程序化筛查全部段落及相关条目，未逐段人工通读。完整类型/Lint、Vite+、中文/文档/共享配置门禁、真实固定原件、实际 npm 安装、完整 OCI 和 Scanner 未执行。

下一步继续独立完整镜像 SBOM、许可证原文义务与扫描器漏洞证据绑定及差异审核，区分 npm 槽位、基础系统和辅助载荷；不得凭本报告认定供应链可信、许可证合规或风险已处置，再按既定路线推进双容器隔离、同连接 SCRAM 认证及集中验收。不修改依赖、锁文件、原补丁、Dockerfile、main 或真实操作授权，不运行真实 Docker、数据库、Prisma、DDL/DML、授权、设备或生产操作。PR #308 保持 Draft。

详见 [ADR-0080 第 11.8.42 节](adr/0080-gateway-trust-postgresql-transaction.md)。

## 2026-12-11 · A9-07c3b2 同次独立镜像 SBOM 与漏洞证据审核候选

依据 [Docker Scout SBOM](https://docs.docker.com/reference/cli/docker/scout/sbom/) 和 [Docker Scout CVE](https://docs.docker.com/reference/cli/docker/scout/cves/) 支持的 archive:// 输入，新增独立镜像风险取证入口 `node scripts/gateway-trust-db-native-image-risk-run.mjs --confirm-review-gateway-trust-native-tool-image-risk`，仍只接收原构建报告标准输入，不接收任意路径、镜像名或命令。采用原只读导出器的可选同步临时归档审核端口，直接在单次已审核的 docker save 归档回收之前扫描，不使用新标签、第二次导出、 registry:// 或镜像名回退。选择原因是新增标签会改变原构建回执的完整 inspect 对象，并非已证实的 Scout 归档模式实机兼容结果。生产入口复用同一次 Windows 本机 Docker Desktop 连接、固定输入、独立基础层、双锁、原件选择、补丁后完整文件比较及 npm 组件证据；将 imageId、archiveDigest、componentInventorySha256 和重算组件规范摘要绑定到扫描器。仅使用固定 `scout version`、`scout sbom --format cyclonedx --platform linux/amd64 archive://...`、`scout cves --exit-code --format packages --platform linux/amd64 archive://...`，不加 npm/严重性/仅已修复等过滤，记录版本前后、起止时间和 0/2 退出状态。SBOM 和 CVE 每项 300 秒，版本 30 秒，SBOM 8 MiB、其他调用 1 MiB，超限、异常、退出 2 无标准输出均拒绝。共享 Runner 仅为严格命令形状和独占临时目录 image.tar 的本地归档 SBOM 扩展原捕获预算；不扩大其他调用。入口只在本次进程删除 SCADA_/COMPOSE_/PG*/DATABASE_URL 环境变量并设置 DOCKER_SCOUT_NO_CACHE=true，不改全局配置或清除缓存。Scanner 仍可能访问自身漏洞数据服务或缓存，未认证其来源、更新时效或外部网络行为。

CycloneDX 有限投影支持顶层/嵌套组件（最多 20000、深度 8），保留各 PURL 生态计数与无标识组件；严格解码 npm PURL 名称/版本，按坐标比较内部实际槽位，保留同坐标多个扫描组件的数量、内部缺失及扫描额外坐标，不以 PURL、限定符或名称版本一致证明字节、peer/patch 快照或安装位置身份。仅对已经独立匹配包文件且内部为 DECLARED 的许可声明，比较扫描器单个有限声明的原文；冲突/不支持/缺失分别保留，EXACT_TEXT_MATCH 仅为原文相同，不证明 SPDX 语义等价、许可正文或义务满足。保留 Scanner stdout 解码文本及 UTF-8 重编码长度/SHA-256，不冒称捕获原始进程字节或完整 Schema 验证；漏洞报告未解析为逐 CVE 处置或可达性结论，真实许可正文与风险评审仍待取证。报告包含 npm 对照、生态计数、扫描输出文本及 scanEvidenceSha256；不自动上传含可能本机路径的原始输出。扫描前、两项扫描后重核临时归档原始长度和 SHA-256；导出器独立再次复核字节、完整本机 inspect 和原回执，仍须经原基础层与双锁/固定输入后置复验和成功回收才输出最终报告。退出 2 为扫描报告发现漏洞，仍输出证据并返回 2；退出 0 仅为扫描器未报告发现。sbomComplete、licenseReviewComplete、vulnerabilityReviewComplete、supplyChainVerified、sourceAuthenticated、imageSecurityVerified、startupAdmitted 及全部数据库和生产准入保持 false。

新增核心八项、原导出组两项，共十项；原 Sparkplug 捕获容量专项增加三条断言，不增加用例数。协作 Linux Node 22.16.0 实际运行完整新增核心八项及从最终远端测试复现的两项导出夹具，合计 10/10（447.833235ms，零失败、取消、跳过、todo）；真实 Node crypto、Buffer、assert/test、二进制子进程及独占临时文件，Scout、Docker、OCI 内容与回执为替身/合成证据。实际核对完整源码 Git Blob：image-risk e90734155147d2e42b17ca6bc71d23ab5b0b8f42、image-risk.cases cba65793ff2648e9faf47e08e936b597ac9d1589、native-export 3e4d51be6a77295bc3bc573fcd70b7026b4565c2；三份 node --check、核心两份 TypeScript 5.8.3 strict checkJs/noEmit/NodeNext 通过。两项导出断言/夹具为本地提取复验，不是完整 export.cases 测试文件；实际验证保留归档、回执/镜像后置复核、篡改及外部异常拒绝与回收。新 CLI、共享 Runner 容量及增强 Sparkplug 测试仅远端源码适配语法和接线核对，未运行正式全链。新核心专项追加到原 test:gateway:trust:boundary，与共享配置精确命令同步；原 ready 字符串不变，集中预计 322 项（312+10）。Git 直连 DNS 仍失败，重新取得当前 AI_MISTAKES 全文（2386 行、340999 字符）并筛查全部段落和复读相关扫描器、传输条目，未逐段人工通读。完整固定 Vite+、全仓类型/Lint/中文/文档、真实 npm 原件/OCI、Windows Scout 与实际归档兼容性待集中验收。

保持原 PR #308 Draft，未执行任何真实 Docker、Scanner、Prisma、数据库、授权、设备或生产操作，不修改依赖、锁文件、补丁、Dockerfile 或 main。继续按原路线实现双容器停止态隔离及同连接 SCRAM 认证；取得实际固定镜像扫描报告后再完成逐项 CVE、许可原文义务、组件覆盖与风险处置，不能将候选取证实现作为运行授权。

详见 [ADR-0080 第 11.8.43 节](adr/0080-gateway-trust-postgresql-transaction.md)。

## 2026-12-11 · A9-07c3b2 双容器停止态隔离与宿主只读登记候选

复用既有数据库停止态同进程登记与原生工具元数据审核，不改变数据库引导命令、原单库启动路径或原镜像审核范围。工具构建审核原对象登记完整 inspect，新增本机镜像深度复验及仅生成参数的固定停止态候选：精确镜像 ID、--pull never、container:<数据库完整 ID> 网络模式、同创建标签、非 root 10000:10000、/workspace、/bin/false、只读根、cap-drop ALL、no-new-privileges、私有 IPC/cgroup、runc、1 CPU、256 MiB 内存及等额 memory-swap、64 PID、16 MiB shm、64 MiB /tmp tmpfs（noexec/nosuid/nodev），无宿主挂载/端口/健康检查/重启/日志。上述限额为保守候选，尚无真实原生工具资源消耗或 Docker 兼容性证据，数据库原限额契约不变。停止态网络成员可为仅数据库或空集合，不能因此认定运行时网络已建立。

新增 prepareGatewayTrustDbDualStoppedPlan、verifyGatewayTrustDbDualStoppedPlan、registerGatewayTrustDbDualStopped、verifyGatewayTrustDbDualStopped。候选准备消费同进程数据库停止态记录，失败也不能回退旧启动记录；准备前后复验原构建镜像与数据库，拒绝同名工具。登记只读接收未来独立授权创建器返回的完整工具 ID，消费候选，双次复验创建标签、项目/角色名册、独占数据卷与网络、数据库原指纹、工具完整 inspect 及镜像；工具不能复用数据库卷或成为独立网络端点。登记和复验保持同一运行端口及原对象身份，漂移后永久失效，拒绝额外资源。只读登记不证明工具创建来源；stoppedHostSnapshotMatched 为有限宿主快照匹配，toolCreationVerified、actualToolIsolationVerified、runtimeIsolationVerified、startupAdmitted 及原数据库/生产准入均为 false。未接入真实创建、删除、启动命令或 CLI，未将原生镜像风险证据提升为准入。原单库门禁仍严格独占；双容器运行态尚未开放。

新增原生工具三项及宿主资源五项，共八项，分别留在已登记的 boundary 与 host 专项中。Linux Node 22.16.0 恢复原生工具及其测试完整源码，Git Blob 与候选一致（fc559b1c974a84b659b4f9503708c9032a6f4f00、be3f1417ff8c705f609cc4debe24a9b0e30a5a5e），两份 node --check 通过，完整原生工具专项实际 14/14（87.452375ms，零失败/取消/跳过/todo）。最终宿主候选 5fc84c74b4b556473ba744bd12f86aaa438ac13a、资源测试 2205f878ce1c6bb53bd859cb2b3acdc35a6b4340，使用远端原模块体、原 bootstrap 和原前十项同步资源夹具及新增五项执行 V8 适配回归 15/15（21292 个断言，含夹具调用）；Node 内建 API 使用有限替身，真实启动禁用。首次临时同步 Function 适配加载含顶层 await 的宿主模块失败，断言尚未执行，改用 AsyncFunction 后完成，不属于生产模块实机故障。四份候选另通过移除 ESM 导入导出后的 V8 适配语法及 LF 核对，按原中文检查器行规则复核无缺失中文；不是正式全仓门禁。原 boundary 预计 325 项（322+3），资源文件预计 25 项（20+5），原 host/boundary/ready 配置均不改。未恢复完整宿主至原生 Node、未运行原异步宿主组、完整类型/Lint/Vite+/中文/文档检查或真实 Docker。Git 直连 DNS 失败；已获取 AI_MISTAKES 全文（2386 行、340999 字符、690 段）并程序化筛查相关复盘，未逐段人工通读。

原 PR #308 保持 Draft，未执行真实 Docker、Scanner、Prisma、数据库、授权、设备或生产操作，不改依赖、锁、Dockerfile 或 main。下一步继续受控双容器创建与生命周期契约、同连接 SCRAM 身份认证及后置回收候选；真实创建仍依赖镜像风险/许可与独立授权，实际启动前后网络、挂载、权限、限额及数据库身份尚待集中验收。

详见 [ADR-0080 第 11.8.44 节](adr/0080-gateway-trust-postgresql-transaction.md)。

## 2026-12-11 · A9-07c3b2 双容器创建准入与本地生命周期候选

继续原 Draft PR #308：复验期间暂停原候选和停止态登记，拒绝重入，成功恢复登记，失败永久失效。增加固定创建请求的只读复验与未获批准拒绝入口，以及原候选/停止态登记的纯本地撤销。撤销不代表远端资源回收；创建请求在当前阶段始终拒绝，不能通过外部 ID、布尔值或扫描结果签发授权。保持原单库独占、工具隔离、固定镜像身份及全部真实准入不变。新增六项宿主回归，预计 31 项；V8 适配同步子集 21/21，原生 Node 生命周期片段探针 8/8，完整仓库与实机仍待集中验收。未运行真实 Docker 或数据库，不修改依赖、锁文件、Dockerfile 或 main。

详见 [ADR-0080 第 11.8.45 节](adr/0080-gateway-trust-postgresql-transaction.md) 及 [验收](VALIDATION.md)。实际创建、启动/回收和同连接 SCRAM 仍待后续开发，供应链风险/许可及操作授权必须独立取得。

## 2026-12-11 · A9-07c3b2 受控工具停止态创建执行编排候选

复用原单库停止态、双容器候选 WeakMap、固定原生工具 createArgs 及双次宿主快照。新增无 Docker 导入、无 CLI、无授权签发的同步内部执行编排 executeGatewayTrustNativeStoppedCreation：校验完整数据库 ID，复验原候选，独立审批，审批后再次复验，执行一次固定创建，核对新完整工具 ID（不能等于数据库 ID），取得冻结且绑定本次工具、startupAdmitted=false 的后置记录。布尔或异步审批/复验结果、短 ID、非法 ID、额外输出、异步或身份漂移记录均拒绝；阶段诊断固定脱敏，不输出外部命令原文，不自动重试、停止、删除或接管资源。

原宿主 requestGatewayTrustDbDualStoppedCreation 仍仅接受同一端口与原对象，先永久消费候选，再将闭包固定复验、审批、命令与后置审核接入内部编排。两次创建前复验均重新从原镜像/数据库/创建标签生成参数并与冻结候选完整比较；创建步骤仅使用 checked 与该固定 argv、既有 30 秒预算。外部附加布尔值、审批器、容器 ID 或命令无法替换宿主内部端口。当前私有 requireDualCreationApproval 仍无任何成功分支，必须在取得独立镜像安全、许可及实际操作授权后另行实现绑定审批记录；因此当前宿主实际创建分支不可到达，不是已经获准执行。无新 CLI。复用双次停止态核验，原外部 ID 只读登记状态与 toolCreationVerified=false 保持不变；未来仅同次固定命令返回的完整 ID 经双次审核后生成 GATEWAY_TRUST_DUAL_STOPPED_CREATION_VERIFIED、toolCreationVerified=true，仍不证明实际运行隔离、镜像已获批准、数据库访问、写入、启动或生产准入。现阶段不签发该正向真实记录。

同时为本模块六处资源 ID 排序补显式 UTF-16 比较器，保持原字典序、精确成员及独占卷门禁；该问题为源码复核发现（参照 E-221），未取得本机正式 Lint 失败日志。原数据库启动及数据卷契约不变。未实际创建、启动、连接或初始化容器；共享网络命名空间在实际 Docker 停止态创建时的兼容性仍待验收。

新增十一项，原生编排专项实测 10/10，宿主 V8 同步适配 22/22，完整 Node 宿主、正式质量链及真实操作未验收。详见 [ADR-0080 第 11.8.46 节](adr/0080-gateway-trust-postgresql-transaction.md) 和 [验收](VALIDATION.md)。不改变原路线，PR #308 保持 Draft，继续双容器运行态隔离及同连接 SCRAM；风险、许可和真实操作授权独立保留。

## 2026-12-11 · A9-07c3b2 双容器数据库启动及独立交接态候选

现有工具镜像及停止态容器均固定 /bin/false、空 CMD，不能把 docker start 当作替换启动命令的接口，也不能对从未启动或已退出的工具直接 docker exec；核对 [Docker start](https://docs.docker.com/reference/cli/docker/container/start/) 与 [Docker exec](https://docs.docker.com/reference/cli/docker/container/exec/) 的公开契约。保留原镜像、固定创建参数、独占网络/数据卷、回环 HBA、非 root 工具及全部资源限制，不引入常驻 Shell、任意 keeper、通用 exec 或开放端口。本批只推进数据库引导交接而工具仍从未启动的独立过渡态，不声称两个进程均已运行。工具实际一次性入口、运行态命名空间与同连接认证仍需继续实现并验收。

新增 reviewGatewayTrustDualDatabaseTransition 比较分别通过完整宿主核验的双停止态与数据库交接态快照；仅允许数据库 created→running、合法首次 StartedAt、唯一数据库网络成员/端点及固定凭据 tmpfs 的 inspect 展示差异；其余数据库、网络、卷、工具完整快照、项目和创建名册、审核报告均必须不变。数据库实际运行态仍须唯一固定网络端点，工具仍严格满足原从未启动、完整镜像/标签、无独立网络端点/端口、私有资源及无持久挂载审核。该比较不是可独立签发宿主或运行准入的公开证据；只在两侧实际宿主核验后使用，不把配置匹配当成内核网络命名空间、认证或数据库就绪证明。

新增独立 startGatewayTrustDbDualDatabase、verifyGatewayTrustDbDualDatabaseRunning。启动入口仅接受同一 run 和本次真实命令创建来源记录，先永久消费；外部 ID 只读登记、复制或替换端口拒绝，不能回退单库入口。双次停止态与指纹复核后，私有镜像风险及数据库初始化操作审批目前固定拒绝，无法以外部参数覆盖。未来批准后只允许复用既有引导及独立凭据租约，经原停止态双次复验执行固定数据库 ID 的 start --attach --interactive，工具不启动；数据库交接后完整双容器快照、过渡比较、再次快照及附着/租约复验通过才签发独立冻结记录。bootstrapHandoff 与 toolStopped 只表示有限交接及停止态证据；runtimeIsolationVerified、databaseAuthenticated、databaseAdmissionPassed、databaseWriteAdmitted、startupAdmitted、productionAdmitted 保持 false，不声称数据库未写入（既有引导包含 initdb/createdb）。运行记录绑定原 Runner 与租约，复验期间暂停登记、失败永久失效，关闭本地附着先废止记录且不可重入恢复；失败仅尝试本地附着回收，远端状态需独立确认，不自动重试、停止、删除或接管。旧单库公开入口仍严格独占，不接受新记录。当前正向宿主启动分支不可到达，不新增 CLI，也不执行真实数据库操作。

新增十项，原生过渡比较 8/8，宿主 V8 适配 24/24；完整宿主和真实操作未验收。详见 [ADR-0080 第 11.8.47 节](adr/0080-gateway-trust-postgresql-transaction.md) 及 [验收](VALIDATION.md)。保持 PR #308 Draft、Assignee adui-dev，不合并，不运行实际 Docker、Scanner、Prisma、数据库初始化、DDL/DML、授权、设备或生产操作，不改依赖、锁文件、Dockerfile 或 main。独立供应链风险/许可及真实操作授权保持拒绝；下一步继续固定工具一次性执行入口、双运行态隔离及同连接 SCRAM，不变更既定路线，不提前标记双容器实机验收或准入。

## 2026-12-11 · A9-07c3b2 原生工具固定一次性隔离探针及镜像载荷绑定候选

在 11.8.47 的数据库交接态与工具从未启动边界之上，新增独立 gateway-trust-db-native-entry.mjs。仅在无额外参数时输出固定 READY 标记，接受唯一 ASCII FINISH 帧并等待标准输入 EOF，完整一致后输出固定 DONE 标记且退出 0；空、截断、错误、重复、尾随、二进制、超长输入及额外参数均拒绝。15 秒整次预算覆盖输入、输出和 EOF 等待，超时退出 1；不回显输入、不读取秘密、不执行任意代码或子命令、不导入数据库驱动、不连接网络。15 秒是候选探针预算，实际 Docker Desktop 宿主核验时延尚未实测。探针仅用于未来运行态观察窗口，不是 SCRAM 认证或 Prisma 执行器。

固定入口原文独立绑定 Git Blob eebff68197fcc4fff69d75fb91ecbc62368f3877、1452 字节及 SHA-256 3d66999a15f64029571cb3ebde37b588ab48a2af9521324f31431ec8551b600b；不把当前新增文件混入历史固定二十项依赖材料。构建准备从固定 Git 对象读取并审核后以独占文件写入专用上下文 entry.mjs，Dockerfile 仅新增复制到 /workspace/native-entry.mjs，root:root、0444；默认 ENTRYPOINT /bin/false、空 CMD、用户及其他运行配置均不变。最终镜像内版本探针审核入口文件属性、原始字节与摘要，但不执行入口。原构建回执复核另行读取该固定 Git 对象；当前构建定义和检查器摘要仍绑定原回执。原始依赖、锁、基础镜像、归档和安装材料不变。固定入口任何字节变化（包括自动格式化）必须重新核对真实源码并更新固定证据、复验，不允许仅为消除告警取消完整性约束。

同次 OCI 载荷审核只新增一个明确白名单路径，要求普通文件、精确 root:root 与 0444、最终原字节、Git 对象及 SHA-256，并将独立计算摘要与镜像内探针报告交叉核对；新增 fixedEntryFileMatched、nativeEntrySha256 仅为固定文件证据。同次原始归档、原镜像、基础层、构建回执及回收门禁保持不变；载荷编排额外要求该固定入口证据。旧镜像或旧回执没有新文件/证据或摘要不匹配时不得按新候选准入；需要按既定流程重新构建与审核，未实际执行。当前仍无真实执行容器入口覆盖、固定工具启动附着、双运行态或后置退出证明。下一步须将明确批准的同次创建记录绑定固定 Node/入口参数、实际附着、完整运行态隔离和退出回收，再实施同连接 SCRAM，禁止通过任意 exec、Shell 或外部参数绕过。

新增八项，真实 Node 入口 6/6，构建/OCI 新增两项及完整正式质量链待验收。详见 [ADR-0080 第 11.8.48 节](adr/0080-gateway-trust-postgresql-transaction.md) 及 [验收](VALIDATION.md)。保持原 PR #308 Draft、Assignee adui-dev，不合并。不运行实际 Docker、Scanner、Prisma、数据库初始化、DDL/DML、授权、设备或生产操作，不改依赖、锁文件或 main。固定文件审核及握手通过均不授予镜像风险/许可、启动、认证、数据库或生产准入；宿主固定拒绝不变。

## 2026-12-11 · A9-07c3b2 固定工具附着监督器候选

新增独立固定工具附着监督器：同次 READY、运行态核验、唯一 FINISH 与 EOF、DONE、正常本地 close 和独立远端退出核验；15 秒单调预算及 3 秒本地回收预算，失败不重试或自动删除。

协作 Linux Node 22.16.0 重新对前轮两份候选文件实际复验：9/9（1274.605164ms，0 失败、取消、跳过、todo），两份 node --check 及 TypeScript 5.8.3 strict checkJs/noEmit/NodeNext 局部检查退出 0。实测 Git Blob 32f5edab0e1c9e81c53ac9ccd7c23a2080cadb09（监督器）、adef5c9cc37bff512f92b56ee75d023b0fc03290（测试）、eebff68197fcc4fff69d75fb91ecbc62368f3877（原固定入口）一致。测试使用真实本机 Node 子进程及合成核验回调，不代表真实 Docker 或远端退出；九项追加原 host 专项并同步共享配置精确命令，boundary 预计 327 项及 ready 原命令不变。正式 Vite+、全仓、OCI 与真实 Docker/数据库未运行；Git 直连 DNS 失败。已重新获取错误复盘全文并复核相关条目，未逐段人工通读。

本批仅提交独立附着候选，不接入真实 Docker 启动端口，不改变镜像默认入口、停止态创建参数或宿主审批。实际工具创建参数、双运行态宿主快照及生命周期接线、同连接 SCRAM 仍待完成；所有实际启动、风险/许可、数据库写入及生产准入保持拒绝。 保持 PR #308 Draft、Assignee adui-dev，不合并。详见 [ADR-0080 第 11.8.49 节](adr/0080-gateway-trust-postgresql-transaction.md)。

## 2026-12-11 · A9-07c3b2 固定工具创建与三态宿主接线候选

固定容器创建参数改为绝对路径 /usr/local/bin/node 与唯一 /workspace/native-entry.mjs；镜像默认 /bin/false、空 CMD 不变。明确 STDIN/STDOUT/STDERR 单次附着、非 TTY；Config.Entrypoint/Cmd 与 Path/Args 双重核验，created/running/exited 三态分别检查 PID、起止时间（九位小数顺序）、OOM、退出码、错误、暂停、重启及原镜像、权限、网络、卷与限额。

宿主新增 startGatewayTrustDbDualNativeProbe，只消费同一 Runner 已登记的数据库交接记录，核验前后租约与数据库附着，审批前后原双快照，固定工具 ID 的 start --attach --interactive；READY 后两次运行态宿主快照并比较原状态，观察查询按剩余单调预算收紧，DONE 与本地 close 后两次独立退出快照并比较启动时刻。失败永久消费记录，无任意命令、外部审批器或自动停止/删除；数据库本地附着仍归原调用方，成功结果仅有限证据，非新认证授权。当前私有审批始终拒绝；正向宿主调用不可达。

Linux Node 22.16.0 新三态核心与测试实际 6/6（67.188336ms，0 失败、取消、跳过、todo），两份 node --check 与 TypeScript 5.8.3 strict checkJs/noEmit/NodeNext 退出 0；实际 Git Blob 726b3479c8657e5ed527c6322529cb1e6d1efd70、281fe082ba4cd71ba3074530023061568439fd28 与远端一致。固定工具元数据/宿主原测试夹具同步改动并各新增一项，四份接线候选仅经锚点及 V8 去 ESM 适配语法核对，未运行完整 Node 元数据、宿主资源或 Vite+，不把六项独立核心测试视为宿主验收。新增六项加入 host 专项并同步共享配置，资源专项预计 35 项、boundary 预计 328 项，原 ready 与 boundary 命令不变。

实际 Docker Desktop 字段、启动时延、STDIN EOF、共享网络命名空间的内核身份、真实退出及数据库认证仍未验收；15 秒观察与每次剩余查询预算是候选约束，同步外部命令超时不证明硬终止。严格快照比较可能拒绝 Docker 实际展示变化，须取得真实证据再评估，不提前放宽。未执行 Docker、Scanner、Prisma、数据库、授权或现场操作。所有启动、风险/许可、基准、ACL、写入及生产准入仍拒绝，下一步继续同连接 SCRAM 与原生事务安全门禁；一次性隔离探针退出后不可复用为任意 exec 或数据库连接。 PR #308 保持 Draft、Assignee adui-dev，不合并。详见 [ADR-0080 第 11.8.50 节](adr/0080-gateway-trust-postgresql-transaction.md)。

## 2026-12-11 · A9-07c3b2 原生同连接 SCRAM 身份核验核心候选

新增 gateway-trust-db-native-session.mjs，按固定 Provider rc.25 源码已核对的控制驱动 familyId=sql、targetId=postgres、query 返回仅 rows、close 异步契约实现独立一次性核验。接收已打开且由未来独立批准入口独占的驱动和独立登记的 systemIdentifier，不打开连接、不接收 URL、口令、任意 SQL 或规划回调。固定 BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY、两次完全一致的身份 SELECT、ROLLBACK 及同对象 close；两次查询绑定角色、数据库、PostgreSQL 190000、SYSTEM_USER 的 SCRAM 结果、IPv4 双端回环 5432、实际集群标识、PID、后端启动及事务起始微秒整数文本、固定只读启动/事务参数和服务端配置。额外/缺失行、PID 复用、事务代次漂移、类型/方法替换及重复消费拒绝。固定安装库、角色和回环设置与现有 bootstrap 源码静态对照一致。

预算候选为 15 秒观察、单次查询最多 5 秒、回滚与关闭各最多 3 秒；只能收紧，异步执行前固定，单调时钟防止同步阻塞使定时器迟到。正常响应但身份不匹配时尝试固定回滚；驱动 Promise 拒绝或等待超时时不假定服务器已经停止查询，不并发发送回滚，只尝试原驱动关闭，明确保留回滚及远端状态未知。原始异常、行内容及连接信息不回显，不重试。rows 为空只证明驱动返回预期形状，不证明实际 ROLLBACK 命令标签；close 返回也不证明后端已消失。

重新核对固定上游 Provider rc.25 提交 e023771490d318a8586017871db80d4cc9f618d5 的控制 Driver、配置组件、控制 facade、会话设置、CLI 控制客户端源码以及 pg@8.23.1 client.js/connection-parameters.js/defaults.js。Provider 控制 Driver query 仅返回 rows，close 吞掉底层 end 拒绝；公开 createPostgresControlClient 的选项仅 connection/extensions，不接受任意 driver，CLI 内部连接私有。pg 源码注册明文、MD5、SASL 处理器，所核对连接参数和默认配置未发现 PGREQUIREAUTH/requireAuth。没有取得实际安装的 rc.35/rc.25 公开包原件或成功验证其程序化组合接口；不得凭源码布局推导发布导出，不猴子补丁、不以 psql 或独立 Client 结果冒充同一规划连接。

Linux Node 22.16.0 实际两份 node --check 和 TypeScript 5.8.3 strict checkJs/noEmit/NodeNext 局部检查退出 0；新增原生 Node 专项最终 17/17（293.825128ms，零失败、取消、跳过、todo）。使用实际候选模块、Node 断言/计时器及合成控制驱动，未执行真实 SQL 或 SCRAM 协议。两份最终实测 Git Blob 与远端一致：83d60a8a538d7e71e043bfb19ffa4b40c7b1e187、45fc9c765aa11ec11e4e1d4b4a1b7f60af25e843。新增 17 项接入既有 test:gateway:trust:boundary，package JSON 和共享配置命令静态一致，预计 345 项（328+17），host 及 ready 原字符串不变。Git 直连 DNS 失败；缺固定 pnpm/Vite+、Docker、真实已安装 Prisma RC 和 PostgreSQL，未执行正式共享配置、中文、文档或全仓验收。错误复盘全文已获取并筛查相关条目，未逐段人工通读。

本次仅为认证后同一候选控制会话身份核心，不接入容器固定入口、不签发任何真实授权。clientScramRequired、nativeConnectionVerified、planningConnectionVerified、databaseAuthenticated、databaseBackendsReclaimed、baselineCatalogVerified、baselineAclVerified、databaseAdmissionPassed、planAdmitted、databaseWriteAdmitted、startupAdmitted、productionAdmitted 均为 false。不能证明在发送口令前拒绝认证降级、实际同一规划连接、SQL 真实可运行或实际事务/后端回收；不得因候选通过开放凭据。下一步核实已安装公开控制接口、认证前强制约束及同连接原生规划接线，缺证据继续固定拒绝，再推进基准、目录及 ACL。PR #308 保持 Draft、Assignee adui-dev，不合并，不运行真实 Docker、Prisma、数据库、DDL/DML 或授权，不改依赖、锁文件、HBA、监听地址、固定镜像入口或 main。

详见 [ADR-0080 第 11.8.51 节](adr/0080-gateway-trust-postgresql-transaction.md)。

## 2026-12-11 · A9-07c3b2 原生公开控制接口与认证前防降级取证

固定 Provider RC25 的发布壳清单（非内部 workspace 包清单）明确映射 @prisma/orm-postgres/driver/control、/family/control、/target/control、/adapter/control，以及 @prisma/orm-toolchain/cli/control-api。后者公开 createControlClient，允许传入 driver descriptor；PostgresControlDriver 构造器接受已有 pg Client。Provider 源码的 toolchain 依赖为 workspace:8.0.0-rc.25，当前仓库锁定的实际依赖快照为 8.0.0-rc.25；不依赖 pnpm 偶然提升或假定 prisma/control-api 存在。已核对 dbUpdate(mode=plan) 将当前登记的 driver 传给 executeDbUpdate，显式连接后省略 connection 可避免再次连接。上述均为固定上游源码及仓库锁证据，不是已安装发布包、实际规划或认证证明。

pg@8.23.1 的明文、MD5 与 SASL 处理均可调用同一密码获取流程；password 回调、PGREQUIREAUTH、连接后 SYSTEM_USER 检查均不能单独证明在发送口令前强制 SCRAM。该版本源码允许构造时传入 stream，但 Provider URL descriptor 的固定连接配置并未提供该注入端口；自有 Client 与固定传输边界仅作为下一步候选，须先核实实际包公开类型、模块解析、装配和无真实凭据的协议负向证据。不实施私有 Client 猴子补丁、不通过另一个连接证明同一规划连接、不重写 SCRAM 密码算法。

下一步优先取得既有固定锁归档与已审核镜像内实际公开导出，使用一次性受控 driver descriptor 绑定同一个原生 Client/ControlDriver；不设置默认连接、禁止重复 create、无任意 URL、规划仅 mode=plan、禁止传 connection 和任何 apply/授权参数。原 native-session 专项会回滚并关闭连接，不得将其报告当作后续新连接的授权；未来必须在同一受控生命周期内先核验后端和事务，再执行官方规划、复核后回滚并关闭。程序化 DbUpdateResult 不等同于 CLI JSON envelope，须独立核对真实结果形状，禁止自行包装为官方 CLI 输出。固定 migrationsDir 原件及目录范围、拒绝 consent、事务代次、实际后端消失仍须验证。

本批通过 GitHub 重新取得当前分支源码、固定锁、ROADMAP、相关上下文与验收、ADR 及固定上游 rc.25 发布壳与控制源码；对发布版本、六个 Provider 公开子路径、toolchain 公开控制入口、构造器、descriptor 注入、规划 mode 及连接复用路径进行源码静态对照，首次将 workspace: 前缀误当作实际发布版本的字符串比较已按源清单与本仓库 lock 快照区分，不视为发布包实测。协作 Node 22.16.0，git ls-remote 直连 GitHub DNS 失败，无固定 pnpm/Docker/已安装 RC；公开 npm/CDN 原件尝试未取得。已重新获取 AI_MISTAKES 全文并筛查相关条目，但未逐段通读。依据 AGENTS.md 本批只修改研发与验证文档，不编写或接线新执行代码，不新增测试、不重新运行历史 17 项；boundary 预计 345 项不变，正式 Vite+、文档检查与实机待验收。

clientScramRequired、nativeConnectionVerified、planningConnectionVerified、databaseAuthenticated、databaseBackendsReclaimed 及所有启动、基准、ACL、计划、数据库与生产准入仍为 false。不修改依赖、锁文件、镜像入口、HBA、监听地址或 main，不使用真实口令、不执行 Docker、Prisma、数据库、DDL/DML 或授权。PR #308 保持 Draft、Assignee adui-dev，不合并。 详见 [ADR-0080 第 11.8.52 节](adr/0080-gateway-trust-postgresql-transaction.md)。

## 2026-12-11 · A9-07c3b2 固定原生 SCRAM 双向字节门禁候选

新增 gateway-trust-db-native-scram.mjs，从未来独立固定 StartupMessage 之后开始，限定 PostgreSQL 19 非 TLS、协议 3.0、pg@8.23.1 源码形状的双向认证与启动帧。仅接受 SCRAM-SHA-256 唯一机制、固定 n,,n=*,r= 初始响应、18 字节规范 Base64 客户端随机数及服务端扩展随机数、1–64 字节盐、4096–100000 次迭代、c=biws 的同一随机数及 32 字节证明形状、32 字节服务端签名形状、AuthenticationOk，随后参数、唯一 8 字节 BackendKeyData 和空闲 ReadyForQuery。拒绝明文、MD5、直接成功、其他 SASL、重复或越序、非法类型/长度/方向、截断及尾随帧。

候选边界：单帧（含类型字节）8192 字节、累计双向 65536 字节、启动参数最多 128 项、单调观察预算至多 15 秒，只允许收紧。按方向累积拆包，每次仅返回审核完成的独立帧副本，整批发现非法帧不返回本批数据；失败永久失效，诊断不回显原始帧。截断须在未来 EOF/关闭时显式调用失败路径，单调预算只在调用中检查，不能自动断开真实 Socket。已返回帧无法撤回，清空当前缓冲引用不证明 JavaScript 内存安全擦除。固定迭代、nonce、启动顺序及消息大小是本次选择的收紧候选，不是通用 PostgreSQL 兼容层。

协作 Linux Node 22.16.0 实际最终 node --test 14/14（122.746346ms，零失败、取消、跳过、todo），两份 node --check 与 TypeScript 5.8.3 strict checkJs/noEmit/NodeNext 局部检查均通过。首次类型检查错误包括 Node 声明路径错误及 TS2367 阶段收窄（E-273）；调整至现有 Node 声明目录及统一方向函数，补充非法方向、初始响应内层长度、128 参数边界后重跑。最终实测与远端 Git Blob 一致：核心 cb8750b4c8bfa19f60e978f8d14943f2f8820567、测试 3b8a41b1d7d62709d85f065a320fa19a38af57c1。专项接入 test:gateway:trust:boundary 并同步共享配置精确命令，预计 359 项（345+14），host/ready 原命令不变；未运行全量 boundary、正式 config:check、Vite+、messages:check 或 docs:check。

正向夹具使用合成 nonce、盐、证明及签名字节，仅校验协议形状和顺序，不运行 pg SDK、密码计算、签名密码学验证、真实 TCP、Docker、Prisma、数据库或现场操作。clientScramRequired、serverSignatureVerified、nativeConnectionVerified、planningConnectionVerified、databaseAuthenticated、databaseBackendsReclaimed、baselineCatalogVerified、baselineAclVerified、databaseAdmissionPassed、planAdmitted、databaseWriteAdmitted、startupAdmitted、productionAdmitted 均为 false。不接入容器入口、不修改依赖、锁、镜像材料、HBA、监听地址或 main。固定 npm 原件及实际公开装配未取得；Git 直连 DNS 失败。错误复盘全文已重新获取并筛查相关条目，未逐段通读；正式仓库编码前全文阅读要求仍有缺口，不视为已满足。

下一步须在无真实凭据的固定 SDK 与合成协议端中验证受控双向传输实际拦截及关闭：审查启动消息、连接独占、硬期限和分批传递顺序，尤其避免同次签名错误后仍向 SDK 投递 AuthenticationOk/ReadyForQuery，只有固定 SDK 自身签名核验及成功连接后才能形成后续有限证据；错误、EOF、异步发送和重入须永久关闭。之后才进入同一 Client 的原生规划及目录/ACL，不以合成帧通过开启真实凭据。PR #308 保持 Draft、Assignee adui-dev，不合并。 详见 [ADR-0080 第 11.8.53 节](adr/0080-gateway-trust-postgresql-transaction.md)。

## 2026-12-11 · A9-07c3b2 固定 SDK 受控传输装配前置审查

前次固定 pg@8.23.1 源码及锁审查发现认证期签名错误可能只拒绝连接 Promise 而不触发 Client error；继续交付同包后续 ReadyForQuery 仍可能触发 connect 事件及就绪队列。前次三组固定方法原文 V8 合成控制流探针实际 3/3：错误签名无屏障复现假就绪、观察拒绝后阻断后续投递、匹配签名文本对照完成，非完整 SDK 或真实密码学/Socket 验收。本轮确认前次写入未更新分支，重新补交审查文档；实际 Git 和 npm 固定归档请求仍因 DNS 失败，未取得固定 SDK 原件，未复跑探针。装配须固定依赖解析与启动消息、独占连接、逐帧串行交付、SASL final 与后续帧拒绝观察屏障、主动终止及实际关闭；不能等待整体连接成功后才交付 ReadyForQuery。负向须核对无口令或证明发送，保持认证后 SQL 拒绝。详见 [ADR-0080 第 11.8.54 节](adr/0080-gateway-trust-postgresql-transaction.md)。

编码前错误复盘全文阅读仍未完成，依据 AGENTS.md 本批仅文档，不修改代码、配置、依赖或锁。boundary 预计 359 项不变，正式质量链未运行，实际 SDK 受控传输和合成协议端仍待开发。真实认证、连接、后端回收、规划、基准、ACL、数据库写入及生产等准入保持 false，未执行 Docker、Prisma、数据库、DDL/DML 或授权。不修改 main，不合并 PR #308。

## 2026-12-11 · A9-07c3b2 原生认证前受控传输编排候选

新增 gateway-trust-db-native-auth-transport.mjs 及独立专项，复用原双向 SCRAM 字节门禁。固定合成 StartupMessage、端口及连接 Promise 单次消费、整批审核与逐帧异步投递、签名帧后观察连接拒绝及阻断后续成功/就绪帧、15 秒运行与 3 秒独立关闭预算、先取消再清理、迟到完成不得恢复交付。关闭响应不证明实际 Socket 或后端消失；不读取就绪之后的业务消息。合成端口不提供实际 SDK、网络、真实口令、密码学或 SQL。

协作 Linux Node 22.16.0 新增专项实际 15/15，语法及 TypeScript 5.8.3 strict checkJs 局部检查通过，boundary 预计 374 项。同步 package.json 与共享配置精确命令，ready 不变。全量 boundary、正式 Vite+、共享配置、中文、文档和 Windows 验收未执行。错误复盘全文重新取得，前 663 行逐段查看，其余全文程序化规则审查及相关条目全文复读，未逐段展开其余历史日志，正式全文通读门禁仍有缺口。Git 与 npm registry 直连 DNS 不通，固定发布包未取得，未安装替代版本。实际 SDK/合成密码学协议端、同连接规划、目录/ACL 与实际关闭仍待开发和验收。全部真实准入 false，不改依赖、锁、镜像入口、HBA、监听地址或 main，不执行 Docker、数据库、Prisma、DDL/DML 或授权。详见 [ADR-0080 第 11.8.55 节](adr/0080-gateway-trust-postgresql-transaction.md)。PR #308 保持 Draft、Assignee adui-dev，不合并。

## 2026-12-11 · A9-07c3b2 固定上游密码学源码独立验证

固定 pg@8.23.1 上游三个完整密码学模块经实际 Git Blob 核对一致、Node 语法检查通过；协作 Linux Node 22.16.0 在清空环境的独立进程实际通过七项合成对端密码学回归（137.053542ms），包括从真实客户端证明恢复 ClientKey、独立 StoredKey 验证与 ServerKey 签名、错误口令及篡改签名拒绝。未运行实际完整 SDK、parser、Socket、真实数据库或凭据。固定 npm 原件仍不可得，现有锁定 14 包 pg 依赖闭包的公开原始归档及 SHA-512 SRI 核验是下一步实际装配的材料前置；不以重打包或替代版本绕过。本轮未逐段重读错误复盘全文，不修改仓库代码、测试、配置、依赖或锁，仅补录取证；boundary 预计 374 项不变，正式质量链及真实操作均未执行。全部真实准入 false；PR #308 保持 Draft、Assignee adui-dev，不合并，不改 main。详见 [ADR-0080 第 11.8.56 节](adr/0080-gateway-trust-postgresql-transaction.md)。

## 2026-12-11 · A9-07c3b2 固定 pg 发布原件与真实 SDK 回环合成验证

维护者提供的 14 包原件逐一与固定锁 SHA-512 SRI 匹配，实际独立展开 138 项归档成员、14 个依赖关系解析到预期版本，ESM/CJS 公共 Client 一致、pg-native 不存在，解除 pg 合成实验材料阻塞。Linux Node 22.16.0 清空子进程环境，原两份门禁 Blob 精确恢复，实际固定 pg@8.23.1 及 pg-protocol@1.16.1 与独立 127.0.0.1 合成 TCP 对端完成密码证明、签名、真实连接与关闭验证。最终 14/14，另全新目录复跑 14/14。正确口令正常完成、错误口令和签名拒绝，错误签名同 TCP 块后续就绪帧受控阻断且 connect 事件 0，未受控对照 connect 事件 1；五种降级负向无口令/证明发送、截断/沉默/非法尾随/迟到异步口令拒绝，全部双方 Socket、注入 stream、Client end、监听关闭和端口可重新绑定。无真实数据库、真实凭据或 SQL。

已另行交付实际探针、原门禁副本、归档验证及日志的复现材料包。独立合成装配不证明正式工具镜像、Provider/Toolchain RC25 原件及公开控制接口、生产背压和实际后端回收；仍需将实验接线固化至仓库，再进入同连接规划。未完成编码前错误复盘逐段通读，本轮仅文档，正式 boundary 预计 374 项不变，未运行全量质量链。所有正式真实准入 false，不修改依赖、锁、镜像入口或 main，不执行 Docker、数据库、Prisma、DDL/DML 或授权。PR #308 继续 Draft、Assignee adui-dev，不合并。详见 [ADR-0080 第 11.8.57 节](adr/0080-gateway-trust-postgresql-transaction.md)。

## 2026-12-11 · A9-07c3b2 固定 pg SDK 回归固化

原临时真实 SDK 探针整理为 gateway-trust-db-native-sdk-material.mjs 与 gateway-trust-db-native-sdk.cases.mjs，原两份认证门禁不变。十四份固定原件完整清单、十四依赖解析关系、环境白名单及真实 pg/parser 加载证据纳入独立专项；材料篡改/额外文件/数据库环境拒绝、十四项真实合成认证、实际连接关闭及重绑均验证。Linux Node 22.16.0 最终 16/16，全新目录重验原件后复跑 16/16，语法和 TypeScript 5.8.3 局部 strict checkJs 通过。完整复盘 2409 行已读，新增 E-274 修复 Socket data 联合类型。依赖材料独立审核，不加入 ready 或 boundary（预计 374 项不变），不改 Manifest、共享配置或锁。固定 RC25 两个完整快照及依赖尚缺实际原件，继续 Provider/Toolchain 公开接口装配，随后同连接规划；不把合成回环证据升级为生产安装/数据库证据。正式质量链与 Windows 待验收，全部真实准入 false，无真实数据库、Docker、SQL、凭据或 main 变更。PR #308 Draft、Assignee adui-dev，不合并。见 ADR-0080 第 11.8.58 节。

## 2026-12-11 · A9-07c3b2 固定 RC25 独立控制接口材料闭包

实际读取最新 a40a13b5，已有独立 pg SDK 专项 16/16 与复跑证据，未重复执行。用现有固定锁图解析器及实际锁计算 Provider RC25 子图：Linux x64 glibc 133 快照/归档、205 兼容边、90 必需路径/43 仅可选路径、54 排除平台快照，原 14 个 pg 包可复用，缺 119 原件；9 组同名多版本要求按锁快照装配。固定 Node 24.18.0，当前协作 Node 22.16.0 不满足完整子图含 Vite 的引擎范围；registry 与 nodejs.org DNS 实际失败，材料仍阻塞。已另行交付固定锁材料下载脚本，清单与锁摘要规则静态核验 119/119，未实际执行 Windows 下载及发行签名验证。仅文档，未重跑正式质量链、未修改执行代码或依赖；boundary 预计 374、独立 pg 历史 16 不变。继续固定 RC25 发布原件、精确解析槽位与公开控制入口，再推进同连接规划；所有真实准入 false，PR #308 Draft、Assignee adui-dev，不合并。详见 ADR-0080 第 11.8.59 节。

## 2026-12-12 · A9-07c3b2 固定 RC25 原件与 Node 发行身份实际核验

原 Draft PR #308 基线 0da63edb，维护者提交新增 119 包 ZIP 与 Node 24.18.0 材料。实际逐包 SRI 对照原锁图 119/119，无重复包坐标；独立取得 Node 官方发布公钥，GPG VALIDSIG 完整指纹匹配、签名清单逐字节匹配、发行 SHA-256 一致，实际独立 Linux Node v24.18.0/x64/glibc 2.41 版本查询通过。读取实际 RC25 公共控制 API、默认 Driver 自行建连、同一内部 driver 的操作委托及 close 吞掉拒绝的实现；候选采用可注入 descriptor 的公开 Toolchain 接口，独立验证真实同连接与回收，不直接使用默认 facade 自动连接。上轮 14 包原件已实测但历史文件原始字节在本会话复制失败，不能完成完整闭包装配。编码前复盘全文未逐段通读，仅提交材料及源码取证文档；无正式代码、依赖、锁、ready/boundary 变化，预计 374 项及独立 pg 历史 16 项不变。全仓质量链未执行，未操作 Docker、数据库或权限，不改变全部真实拒绝状态，不合并。详见 ADR-0080 第 11.8.60 节。

## 2026-12-12 · A9-07c3b2 完整 RC25 独立装配与公开控制接口实证

维护者补交原十四包，实际固定锁 133/133 SRI 完整名册与 205 边图 SHA-256 对照一致；5690 文件、150830573 字节独立展开、精确链接。Node v24.18.0/Linux x64 glibc 2.41 实际公开 Provider/Toolchain/pg 导入，482 文件 URL、49 对跨槽位关系审核；真实 SDK 经合成 Client 进行 marker/markers/ledger 三读、单次消费与重复连接、并发进入 descriptor 对照及 end 拒绝被吞对照。原生自省调用者事务内 19 条、外 20 条合成捕获，验证临时 GUC 与自主管理事务分支，未执行 SQL。完整装配从原件独立复跑日志逐字节一致，材料与公开接口加载阻塞解除。原认证 transport 总是关闭，后续必须实现单次受控同连接交接，不假装既有 pg 专项为存活连接；继续规划与严格核验、ACL，保留实际操作授权。独立实验证据包另交付，不改正式代码（编码前复盘全文尚未逐段通读）、依赖、锁、ready/boundary；预计 374 项及历史独立 pg 16 项不变。正式 Vite+、Windows、真实 Docker/数据库未验收，全部真实准入保持 false。见 ADR-0080 第 11.8.61 节。

## 2026-12-12 · A9-07c3b2 原生认证至同连接只读事务交接

在原 Draft PR #308 基线 f2249e2c 上新增 runGatewayTrustNativeAuthHandoff，仅受信合成端口可执行固定 BEGIN/SELECT 1/ROLLBACK 探针；共享原端口、连接 Promise、取消与截止，精确检查 Query、RowDescription、DataRow、CommandComplete、ReadyForQuery 和回调结果，失败先失效再独立关闭，不返回活 Client 或自动重连。旧认证入口保持原行为。真实 pg 8.23.1 独立回环同一个 Client、一次连接、独立密码学证明、精确三条查询和双方回收重绑成立；错误签名零查询，错误行值拒绝且不擅自回滚。固定 Node 24.18.0 实际 24/24 + 20/20，联合 44/44；TS6.0.3 局部 strict checkJs 与语法通过。新增 E-277（Node 测试内部变量）。本轮已完整重读 AI_MISTAKES 后修改正式候选代码，boundary 预计 383 项、独立 pg 20 项，原入口与依赖锁不变；全仓质量链、正式原生规划、真实数据库/回收及 Windows 未验收，所有真实准入保持 false。继续固定 RC25 公开 descriptor 一次性绑定及同事务规划，见 ADR-0080 第 11.8.62 节。

## 2026-12-12 · A9-07c3b2 RC25 公开驱动同一认证连接固定读接线

原 Draft PR #308 在 d10b2646 基线增加三个独立原生控制接线/材料/回归模块，并仅扩展原 SDK 回环的 read 步骤受控回调与临时副本权限。固定合成 token、DateStyle ISO 创建选项、单次消费、固定查询对象及底层 command/rows、逻辑关闭独立计数；外部旧认证传输负责三步协议、截止及实际连接结束。真实 RC25/pg 合成完整批次、逐字节分片及错误签名/行值四项通过，材料锁图/错误链接/等长文件漂移拒绝，固定原件与真实公开导出/解析槽位复核。联合非 root 实际 61/61（24 传输、20 原 SDK、17 新增），局部 TS6.0.3 strict、语法、原中文扫描器通过；E-278/E-279 记录实际错误。未接入默认入口，boundary 预计 383 项、独立 pg 20 项不变，不重复累计。无真实数据库、SQL、GUC、规划、权限、Docker 或 Windows 全质量链证据；继续固定原生规划与严格验证，所有实际准入及独立授权保持不变。见 ADR-0080 第 11.8.63 节。

## 2026-12-12 · A9-07c3b2 固定 RC25 原生计划与严格校验合成目录

原 Draft PR #308 基线 043856ed，复跑八份一致源码 61/61。新增两份独立专项模块，复用固定原件及公开控制/驱动，固定 20 条 plan、19 条 schemaVerify 请求的原文及有序参数 SHA-256，独立输出设置恢复模型、非法请求永久拒绝。真实计划只返回一项 additive 预览，同逻辑驱动严格校验缺表拒绝三路径，独立匹配目录通过；故障夹具触发真实 SDK BEGIN 后由门禁拒绝。最终非 root 67/67，局部 TS6.0.3 strict、语法、中文通过。E-280 至 E-282 已局部修正。无实际 pg Client 或 SQL 执行器参与新专项，未接入原认证物理连接，保留原门禁及默认质量链；待实现扩展查询协议、实际候选契约、后端身份/事务/GUC、权限及完整实机验收。见 ADR-0080 第 11.8.64 节。

## 2026-12-12 · A9-07c3b2 RC25 固定同连接规划线协议

原 Draft PR #308 基线 04b1f9fd，复用固定原件及独立合成 SCRAM 对端、原三步只读探针、固定目录请求摘要。新增线协议金样模块及共享测试夹具，扩展独立合成交接入口和真实 pg 回环专项。20 规划/19 严格校验完整批次长度与 SHA-256 复核、响应逐字匹配、同一真实 pg Client 和 RC25 原生控制驱动执行，保留外部取消/关闭、物理 Socket 及监听回收。固定空目录计划只返回预览；严格仍拒绝缺表，39 条目录请求、328 个交接协议消息，两个正向及四个负向均通过。非 root 固定 Node 联合 73/73，局部 TS6/语法/中文通过；未访问实际 PostgreSQL、未执行 DDL/DML、未进行真实候选契约/GUC/权限核验或 Docker/正式全仓验收，原质量入口、依赖、锁文件与全部实际准入不变。见 ADR-0080 第 11.8.65 节。

## 2026-12-12 · A9-07c3b2 实际十表同连接规划范围取证

原 Draft PR #308 父提交 a89d4fd55166f3b81a7bad497f7f6feb883fe0ac。五份固定 PSL、注释和库存源的 UTF-8 SHA-256 与既有计划审核锁定值 5/5 相符；独立解析十二表及十表模型、列映射、主键、索引、外键和 CHECK 名称，十表与库存逐表一致且不与基准表重名。增量 88 列、10 主键、22 非主键索引（12 唯一）、12 外键、46 CHECK，130 条中文注释目标精确覆盖（88 列、10 表、32 物理索引）。唯一跨增量边界外键为 mappings 指向原工程版本四列唯一引用，故原生增量计划必须采用十二表基准合成目录及二十二表完整目标，不将十表孤立为独立空库目标；44 项历史离线增量不是本轮原生在线计划实测。

原单表空目录 20/19 请求及线协议金样只保留作回归，不能直接当作十表的请求或结果名册。后续绑定已审阅原始 baseline/candidate contract.json 与 review.json，先建立原十二表独立目录行及严格匹配基准，再取证候选 44 项、计划后严格拒绝及独立完整目标通过，逐场景固定实际 SQL/参数、线协议、GUC 和关闭回收。当前会话未恢复上轮固定 Node/RC25 原件及离线发射证据文件，GitHub Git 直连 DNS 失败，错误复盘全文已取得但未逐段通读，因此本轮仅修改文档；原 73 项未复跑，默认 boundary 预计 383、独立 pg 20 项不变，不签发任何实际数据库/计划/写入/生产准入。详见 ADR-0080 第 11.8.66 节。

## 2026-12-12 · A9-07c3b2 实际十表原生规划及目录编解码实证

原 Draft PR #308 父提交 75125ebce6a55d57d3aa40dbb608d2acfa751638。维护者重新附加固定 Node、119 RC25 归档、14 pg 归档及 gateway-trust-contract-1KsPwn 原始发射 ZIP，四份 SHA-256 和三份契约 JSON 摘要匹配历史审核值。固定 Node 24.18.0 二进制、133/133 SRI 名册、205 条依赖链接、5690 个文件/150830573 字节名册重新恢复，原命名空间去除新增十表后完全一致，十表完整存储语义摘要一致；未重新发射或重新生成离线迁移图。独立锁投影使用已审核紧凑摘要 16bfffb4d7438bf25bf211e18183a21b3092e0cff38212bd994e9b2a7258697b，不冒称原材料加载器所要求的另一原始 graph.json 摘要已恢复。

以真实固定 RC25 公开控制接口，基准十二表合成目录 strict 零差异，二十二表目标 dbInit(mode=plan) 精确 10 表+22 索引+12 外键共 44 additive/44 SQL 预览，未转发预览；同一逻辑驱动基准目录保持不变，严格拒绝 188 缺项，另起完整二十二表目录 strict 零差异。七个独立结构漂移均拒绝：可空性、主键列序、跨边界外键目标列序、唯一性、缺 CHECK、额外表和 RLS。直接逻辑探针及真实 pg-protocol/pg Result 内存协议编解码探针各 10 场景、11 次实际原生调用。后者 210 个固定请求、742 个客户端帧、5777 个服务端帧，完整批次及逐字节解析结果一致，非 root 进程禁止 socket/connect/bind/listen/accept/accept4，重复运行日志逐字节一致。目录行及响应 OID 为由已审阅契约派生的合成模型，不是独立真实 PostgreSQL 目录取证，未经过 SCRAM/TCP，也未确认真实事务、GUC、ACL 或后端回收。

证据包 ADui-SCADA-PR308-RC25-candidate-evidence.zip（SHA-256 2b7f66161beaaa7ccfb5c4942bb93d28e2efe5f717d922e18a074717a33e1fe9）含实际临时装配与探针、日志和复现说明，不含第三方原件或秘密。当前 AI_MISTAKES 全文已取得但未逐段通读，依 AGENTS 本批仅提交实际独立取证文档，不修改正式代码、测试、入口、依赖或锁；原 73 项未复跑，默认 boundary 预计 383、独立 pg 20 项及全部实际准入不变。继续固定基准与完整目标目录响应金样接入既有认证传输、实际 TCP 负向回归及后续独立安全门禁。见 ADR-0080 第 11.8.67 节。

## 2026-12-12 · A9-07c3b2 实际候选双向批次门禁固化

原 Draft PR #308 父提交 7813ff64。本轮五份固定 ZIP 实际 SHA-256 复验匹配，复用恢复后的固定 Node 24.18.0、RC25 及 pg 实验槽位，不重新发射契约。按 §11.8.67 无 Socket 探针增加独立原始请求/响应捕获，全部 210 对批次与上轮长度、摘要相符；10 场景、55 份唯一批次组成 305002 字节固定原件。新增两份独立合成候选门禁与专项，先固定十场景向量 SHA-256 及各响应原件，再按客户端/服务端方向完整批次审核；非法输入不可恢复，复制缓冲隔离，不接收 SQL 或访问数据库。

实际固定 Node 非 root 专项 24/24、局部 TS6 严格、两份语法及原中文扫描器局部通过。新证据包 ADui-SCADA-PR308-candidate-wire-evidence.zip SHA-256 d4130fc9c961ae21ee159afd6c1927b0944508af9db04cf844a6635a106efe60，含两份代码、固定原件、重采集脚本及日志。原件独立于 Git 运行目录，不进入默认 ready/boundary；未将新增门禁接入原认证传输，未运行原 73 项、正式全仓、Windows/Docker/PG19 或真实 ACL/GUC 核验。下一步保留原单表探针，继续同一已认证合成 pg Client 的十表计划、严格缺项及独立完整目标与失败回收接线；实际准入及独立授权不变。见 ADR-0080 第 11.8.68 节。

## 2026-12-12 · A9-07c3b2 实际候选 SCRAM 同连接 TCP 合成回环

原 Draft PR #308 父提交 7407ce0869a771d599bc724a7df4e13f530258c0。新增固定候选认证交接入口，复用原端口/连接 Promise 单次消费、同一截止、取消及独立清理；客户端完整请求和服务端完整响应分别经已固定的候选门禁，全部匹配且原生结果与固定场景一致后才进入原合成回滚。新增明确的紧凑锁图加载入口，原 c90b3bb7 图校验保留并拒绝紧凑图，16bfffb4 紧凑入口沿用所有 133 槽位/205 边/5690 文件、固定 Node 与实际公开模块解析门禁。未更改依赖、锁或实际数据库入口。

实际 RC25 在同一已认证真实 pg Client、同一逻辑控制器中连续 baseline strict（19 请求、零差异）、candidate plan（20 请求、44 additive/44 SQL 预览）、candidate strict（19 请求、188 缺项、完整差异摘要一致），共 58 个固定目录请求、206 客户端及 1106 服务端目录帧，随后合成 ROLLBACK。独立完整二十二表零差异，七类结构漂移准确拒绝；11 场景完整与逐字节两种方式各通过。错误签名、Bind 参数漂移、客户端尾帧、服务端响应篡改、截断、沉默、提前结果及完整回环后错误结果均拒绝，失败无成功报告、无额外回滚请求；已开始的原生调用均结算并逻辑结束一次。实际回环双方 Socket、Client/stream、监听与端口重绑均核对。合成对端不执行 SQL，不代表真实数据库后端、事务、GUC 或 ACL 证明。

固定 Node 24.18.0 非 root 实际联合 78/78（原独立 pg 20、固定候选门禁 26、新候选回环/材料 32）；六份语法、固定 TS6 局部 strict、原中文扫描器局部通过。证据包 ADui-SCADA-PR308-candidate-tcp-evidence.zip SHA-256 b737480914889dca9c9cac0dd3941badc161c8ceb23d820de8149814cc3e9688。原 73 项联合未整体复跑，默认 boundary 预计 383、独立 pg 20 项、正式质量链及所有真实准入保持原边界。继续按 ADR-0080 第 11.8 节完成实际隔离身份、目录与 ACL 独立门禁，不重新发射契约、不初始化或操作真实数据库。

## 2026-12-12 · A9-07c3b2 十二表初始预览及合成身份/设置响应边界

父提交 2368757e63e27334716c692711ea78a0e3d0a6fc，保留已有候选 44 项及连续 58 请求场景。复用原固定十二表契约、Node 24.18.0、RC25/pg 与紧凑材料。新 initial-preview 模型仅模拟 public 已存在、安装角色 adui_scada_gateway_lab_owner、pg_catalog.plpgsql、搜索路径 pg_catalog、UTC/ISO DMY/postgres/hex/en_US.utf8 输出设置；这些目录和 locale 是合成选择，不是实际 PG19 集群观察。真实 RC25 计划 45 additive、45 SQL 预览，12 表/20 非主键索引/13 外键对象 ID 与当前 PSL 完整一致；同一原目录不变下严格 189 缺项（12 表、85 列、12 主键、20 索引、13 外键、36 CHECK、11 默认值）。合成缺角色、缺扩展及旧输出设置三对照仍返回同一完整计划与严格差异，不能用计划成功替代独立身份、目录及权限准入。

固定新外部 26079 字节原件及 39 请求向量（20 plan/19 strict、139 客户端/185 服务端帧），复用原 SCRAM 已认证合成 TCP 交接生命周期；完整与逐字节双向通过。时区、安装角色、扩展、搜索路径、恢复响应与恢复 Bind 六类篡改均拒绝，未签发成功结果，逻辑结束及物理合成回环回收仍核对。实际联合 88/88（原 78 项在父提交独立复跑通过，新增 10 项），六份修改局部 TS6 严格/语法/中文检查通过。证据包 ADui-SCADA-PR308-initial-preview-evidence.zip SHA-256 5436bbe132a8b00faf53cdffc5a3783b7ec58b1ac3fb7a2a804fd1362ebb4c3c，20 文件。未重新发射契约或执行 SQL；未接独立真实身份/ACL 读门禁，未核验实际 PG19 的 GUC、事务与后端回收；没有改依赖/锁、默认 boundary/ready 或真实入口。所有真实准入 false。下一步仍为同一实际隔离身份及初始目录/ACL 独立核查门禁与正式质量链，非真实数据库初始化授权。见 ADR-0080 第 11.8.70 节。

## 2026-12-12 · A9-07c3b2 同一原生连接身份、初始目录与 ACL 接线审查

父提交 `321776cc80f96cdfdb5e2ce7e36ba0680b67c762` 实际已位于 PR #308 HEAD，Draft、Assignee adui-dev。已有 `gateway-trust-db-native-session.mjs` 固定身份行（含后端/事务启动时间）、一次性消费、有界操作及未知在途拒绝回滚；已有 psql 初始登记核验及原生固定 39 请求合成回环。不能将两个拥有 BEGIN/ROLLBACK/close 的入口直接串联，也不能以单容器阶段的 psql 行或合成帧替代原生连接的真实 SCRAM 和身份。最小后续设计为复用既有内部身份及目录核查，单一连接生命周期先核验、再预览、再复核并确认回滚，独立回收仍在外部宿主门禁；不得新增任意 SQL 或公共操作入口。

源码审查确认初始空库 23 类仅拒绝非 plpgsql 扩展，不能证明 plpgsql 存在；初始 public ACL 并不覆盖四库直接授权、固定内置成员关系及初始系统 ACL，后安装 `gateway-trust-db-catalog.mjs` 又依赖检查角色、marker 及其授权，不得原样移用。现有 psql PGOPTIONS 提供只读默认，数据库固定 serverOptions 未设置该默认，原生会话需独立固定客户端启动选项并验证实际生效；合成 ISO DMY/locale 不视为真实镜像初始值。见 ADR-0080 第 11.8.71 节。当前仅完成八份源码十项静态检查与两份相关模块审阅，未恢复固定 Node/RC25 原件和原回环证据包，未重新逐段通读 AI_MISTAKES 全文，不修改代码或测试，不执行真实 Docker/数据库。历史 88/88 保留为历史记录，默认 boundary 预计 383、独立 pg 20 项及全部实际准入 false 不变。

## 2026-12-12 · A9-07c3b2 初始原生控制候选实现

在原 Draft PR #308 父提交 `0254e930a8f8da23aac8fa6aaa0241c598fc2f88` 上实现 `verifyGatewayTrustNativeInitialControlSession`，与旧身份入口共享唯一消费、同一事务、固定预算、未知在途拒绝回滚及脱敏清理。原 psql 初始目录核验抽为内部固定读取函数；安装后成员关系及系统 ACL SQL 提取后保持原字节，初始查询单独纳入 pg_control_system，角色固定名册及成员深冻结。初始候选六项 SET LOCAL 后核验身份与已有三项目录，新增唯一 plpgsql（名称、Schema、所有者、观察版本）、四库原始 ACL 与选定越权、固定内置成员、选定系统 ACL 和五项输出设置两次一致，再核验同一后端/事务身份并回滚关闭。两次观察不证明实际完整初始名册、无并发或 RC25 恢复；原始 ACL、版本及 GUC 不进入报告，独立初始基准及所有真实准入均 false。

协作环境 Git DNS 不通、无固定 Node 24.18.0/RC25 材料，使用连接器获取最终原文执行 V8 适配，35/35（原身份17、原 psql8、新10），未运行真正 Node test runner、固定 TS、Vite+、完整文档/中文检查及历史88项。默认 boundary 预计393（383+10），独立pg20不变；已重新获取错误复盘全文并核对相关条目，未逐段重读，作为 Draft 候选明确记录规范缺口。见 VALIDATION、ADR-0080 第11.8.72节；尚无真实初始化或其他操作授权。

## 2026-12-12 · A9-07c3b2 PostgreSQL 19.0 独立初始权限源码取证

在 PR #308 父提交 `50b098a1675d1aca82403a4b2022430a4db7e23e` 核对现有初始原生候选与固定引导脚本。独立取得 PostgreSQL REL_19_0 固定提交 `5c839a2a08b9b87a349be97371fac6c5a2873b10` 源码：initdb 在两个模板库撤销 PUBLIC CREATE/TEMPORARY，createdb 新记录 datacl 为 NULL、不复制模板数据库 ACL；默认数据库 ACL 为 owner CREATE/CONNECT/TEMPORARY 和 PUBLIC CONNECT/TEMPORARY，普通权限无显式 grant option。由此推导目标库和 postgres 原始 ACL NULL、template0/template1 显式非空 ACL，两个模板库 PUBLIC 仅 CONNECT；后续需按原始状态及双向精确展开名册检查，不比较 ACL 文本顺序，不因缺项而误通过。plpgsql 源码默认版本1.0、pg_catalog，安装脚本定义三个固定函数及一个受信语言；具体依赖成员、二进制及完整初始 ACL/系统名册仍要核实指定镜像。GUC 的编译默认与 initdb locale 生成值不同，原合成 ISO DMY 不能直接用于真实启动与恢复。

实际执行六个当前共享读取器 V8 合成观察，五个接受、明确额外越权标志拒绝；稳定空 ACL、稳定错误扩展版本和稳定非默认输出设置仍能成为有限候选，独立基准始终未获准。这次为独立上游源码证据和实现约束，未修改代码或测试。Git 直连与原始源码下载失败，当前提交无 pull_request/push Actions 记录；固定 Node/RC25 原件仍未恢复，未运行正式 Node/TS/Vite+、真实 Docker/数据库，已重新取得错误复盘全文但未逐段重读，保持仅文档取证。下一步按 ADR-0080 §11.8.73 补齐独立名册及实际镜像证据，再接真实身份与固定原生规划；所有实际准入 false。

## 2026-12-12 · A9-07c3b2 初始四库精确 ACL 候选

在原 Draft PR #308 父提交 `7552f8571177d18d922fd16d92e28aa9ddcc6f2b` 实现 §11.8.73 的源码推导名册。初始四库不再接受数据库自报越权布尔值：分别核对原始 datacl NULL 状态和完整展开授权 JSON 文本，按 owner OID10、PUBLIC OID0、grantor OID10、普通权限及无显式 grant option 精确匹配 18 项，无顺序依赖；目标库/postgres 各5项、template0/template1 各4项。允许 NULL 展开默认授权，不允许显式空或模板 PUBLIC TEMPORARY。拒绝稳定但错误的 ACL/扩展版本/确定 GUC，固定 plpgsql 1.0、UTC、IntervalStyle postgres、bytea_output hex；DateStyle 与 lc_monetary 仍为受限双次观察，不能冒充真实镜像恢复值。原初始系统 ACL、安装后系统 ACL、成员关系 SQL 与固定名册保持不变，复用同事务生命周期，不扩大真实连接或执行权限。

本批已分段通读 AI_MISTAKES 全2484行。协作 Node22.16.0 恢复核心模块和引导模块实际字节并核对 Git Blob，独立临时合成探针6/6、核心语法及 TS5.8.3 strict checkJs 通过；远端 native-session30 与旧初始8 项使用 V8 适配验证38/38（替换 ESM、深比较、断言、计时/同步阻塞替身）。没有完整本地仓库 Node runner、固定 Node24/TS6/Vite+、中文/文档正式校验、指定镜像或 RC25 原件，未连接真实 PG。默认 boundary 预计396、独立 pg20 不变；独立实际初始基准和所有真实准入仍 false。下一步继续固定扩展实际成员与独立镜像/系统 ACL/GUC 证据，不提前接入真实认证或规划。详见 VALIDATION 与 ADR-0080 §11.8.74。

## 2026-12-12 · A9-07c3b2 原生扩展成员候选

按固定 PostgreSQL REL_19_0 提交 `5c839a2a08b9b87a349be97371fac6c5a2873b10` 的 plpgsql 安装脚本、控制文件、pg_proc、proclang、pg_depend、functioncmds 和固定类型/语言目录，精确读取并核验指向唯一 plpgsql 1.0 的全部 e 类成员依赖：三个 C 函数和一个受信过程语言，双端 subid 为0，固定 Schema/所有者/参数类型/返回类型/严格性/函数种类/安全属性/库路径及 C 符号，语言必须引用实际三函数 OID。未知对象类别保留后拒绝；稳定错误、缺项/重复/额外及错误关联拒绝。动态成员 OID 仅用于同事务两轮精确一致性，不固定实际数值、不进入报告。扩展不可迁移且无配置表及条件；原八项读取/轮、事务边界、四库 ACL 和安装后核验均不变。未涵盖其他类型依赖边、全部函数属性、实际共享库字节或完整系统 ACL；不得视为独立镜像基准。

本批已逐段通读 AI_MISTAKES 全2484行。实际 Node22.16.0 隔离 ESM 探针6/6（合成目录行、真实 node:test/assert），新核心 Git Blob 与本地字节一致，语法和 TS5.8.3 strict checkJs 通过。仓库新增3项尚未运行完整 Node runner，默认 boundary 预计399、独立 pg20 不变；历史88项未复跑。固定 Node24/TS6/Vite+、中文/文档检查、实际镜像/数据库及 RC25 原件仍待验收；所有实际准入保持 false。下一步独立取得固定镜像系统 ACL、扩展实际目录及 GUC 证据，再推进 SCRAM/RC25 同连接和双容器回收。

## 2026-12-12 · A9-07c3b2 系统 ACL 独立源码取证及候选兼容缺口

重新固定官方 PG19.0-trixie 镜像目录提交 `c0314bde8d86ef4bdf06678d1dd8634e9afdcb86`：index、AMD64 manifest、config 三摘要一致，12 层压缩大小逐项合计 169873667 字节；实际 AMD64 软件包为目录声明的 19.0-2.pgdg13+1，未取得镜像实际文件字节。独立提取固定 PG19 上游 67 个显式 proacl（51 owner、11 owner+pg_monitor、5 owner+pg_read_all_stats，共83条直接 EXECUTE）及 information_schema 69 个关系声明、63 个 GRANT（1 Schema、62 关系）。确认 initdb 的 setup_privileges 先于 setup_schema，而普通授权不会自动记录 pg_init_privs；现有初始和安装后共享 systemAclSql 的默认回退会在固定源模型误拒绝 information_schema 的 63 个合法授权对象。pg_control_system() 初始源码候选为原始 NULL、owner/PUBLIC EXECUTE、无 i 类初始记录，安装后专用门禁不混用。完整名册、来源、反例及后续独立取证要求见 [ADR-0080 §11.8.76](adr/0080-gateway-trust-postgresql-transaction.md)。

仅文档取证及候选缺陷登记；未逐段重读 AI_MISTAKES 全文，不改代码/测试/依赖/锁或执行入口，不执行真实 SQL、数据库、Docker 或正式 Node/TS/Vite+。默认 boundary 预计399、独立 pg20 不变，未复跑历史88项；实际镜像字节及完整系统 ACL 仍待取得，全部真实准入 false。保持原 Draft PR。

## 2026-12-12 · A9-07c3b2 系统 ACL 独立候选门禁

按 ADR-0080 §11.8.76 将固定 REL_19_0 67 个显式 proacl 函数（83 条直接 EXECUTE）、information_schema 一个 Schema 与全部69个关系（62个 PUBLIC SELECT、7个未授予），以及初始 pg_control_system() 精确候选名册接入初始和安装后共享 SQL。两个阶段分别核验138/137个对象；按固定名称、类别、函数 OID/输入类型 OID、owner、原始 ACL NULL 状态、完整 grantor/grantee/privilege/grantable 及初始记录 subid/类型/完整授权匹配。只排除进入独立名册核验的对象原通用自比较，列/类型/语言及其余系统对象保留原双向 EXCEPT ALL；安装后控制函数仍由原专用契约核验。额外显式或记录初始 ACL 的 pg_catalog 函数进入独立比较后拒绝，不按权限过滤授权条目；无序名册、稳定错误、伪造初始 ACL 和错误阶段独立验证。仍为上游源码候选，动态关系/Schema OID 不作为固定金样，其他对象完整独立名册与实际指定镜像待核实。

本批已逐段通读父提交 AI_MISTAKES 全2484行（补读截断段）；新核心及独立回归的最终 Git Blob 与本地逐字节一致。固定源码重新逐项解析和对比 67/67 函数、69/69 关系、62个唯一 PUBLIC SELECT 及 Schema USAGE 一致。Node22.16.0 实际运行新增独立仓库专项6/6（合成目录证据和固定 SQL 字符串检查；524.658863ms，零失败/取消/跳过），两文件 node --check 与 TS5.8.3 strict checkJs 通过；初始/安装后合成 JSON 字节43007/42812，初始 SQL 字节5160，不改变已有查询数、超时、输出预算或驱动权限。新增会话集成用例1项、扩充安装后既有回归，两个入口和测试配置静态核对通过，未运行完整会话/边界套件或固定 Node24/TS6/Vite+、全仓中文/文档检查、真实 SQL、Docker、PG 或 RC25。默认 boundary 预计406（399+7）、独立 pg20 不变，历史88项未复跑。独立镜像基准与全部真实准入保持 false，原 Draft PR 不合并。 下一步取得固定镜像安装文件字节及其完整系统 ACL/目录和 GUC 证据，再推进同连接原生认证、事务、RC25 规划及回收；禁止从受检数据库学习金样。

## 2026-12-12 · A9-07c3b2 PostgreSQL 原件采集预检与阻塞

已核实 [PGDG 官方软件包目录](https://ftp.postgresql.org/pub/repos/apt/pool/main/p/postgresql-19/) 列有 `postgresql-19_19.0-2.pgdg13+1_amd64.deb`，目录日期 2026-11-20 17:54（原目录未标时区），大小 7728968 字节，与既有固定 Dockerfile 声明的 PG_VERSION 一致；对应 client 包目录大小 2220368 字节。公开目录不是包的 SHA-256、APT 签名、真实安装文件或镜像身份。

协作容器实际 Node 22.16.0，找不到 Docker、skopeo、crane 或 psql；curl 访问 registry-1.docker.io 与 apt.postgresql.org 均为 DNS 无法解析（退出 6、HTTP 000），网页端固定 registry manifest 及确切 .deb/.buildinfo 不能直接读取，二进制下载端口失败。未取得任何镜像或包原始字节；不宣称实际 PostgreSQL 19 安装内容通过。

下一步优先采集固定官方 registry 原始 index、AMD64 manifest、config 与12个压缩层（15个原始对象；层大小合计169873667字节），按固定摘要及描述符大小验证全部对象，并用 config 的有序 DiffID 核验完整解压层。已存在的本机镜像可用 `docker image save --platform linux/amd64` 导出固定 manifest 引用作备用原件，只允许保存镜像、不自动 pull 或启动；导出可能重建清单或重压缩，必须区分导出证据与原始 registry 证据。 详细采集与审核边界见 ADR-0080 §11.8.78。保留原生工具归档的构建回执及依赖目录约束，不为官方 PostgreSQL 镜像伪造工具构建回执或修改该门禁。只在实际原件取得后评审独立 PostgreSQL 审核路径；不将受检镜像自报文件或数据库目录用作独立预期。默认 boundary 预计406、独立 pg20 不变，历史88项及正式质量链未复跑。已重新取得当前错误复盘2490行并筛查相关条目，未逐段通读；本批仅取证及文档，不编写或修改仓库代码、测试、配置或依赖。所有真实数据库、启动、写入与生产准入仍关闭，PR #308 保持 Draft。

## 2026-12-12 · A9-07c3b2 非生产集成验证优先

维护者于 2026-12-12 明确同意收敛验证范围、优先真实 PostgreSQL 集成验证。维护者 Windows 实际执行 `docker image inspect postgres:latest --format '{{json .RepoDigests}}'`，返回 `["postgres@sha256:4ea94de574c17f0372722806c949757050fbb1cd7648410fe45d6bba275cc00e"]`，与已锁定 index 完整摘要一致。这是本地 RepoDigest 观察，不是 AMD64 manifest/config 原始字节或实际运行版本的证明；仍使用 §11.8.76 固定 AMD64 manifest（`sha256:3fb624f672a1cb628d0bdc0f533cffad31345421eedf16ab1f85ed1ea0d07d2e`），禁止按 latest 启动。

本次批准调整的是验证范围，不是执行许可或安全放行。保持 A9-07c3b2 及 c3c/c3d、c4/c5、d/e/f 原阶段顺序；保留既有实现、离线证据、测试及拒绝门禁。完整 OCI 层/文件/软件包原件自研审核和全量 PostgreSQL 内置系统对象独立 ACL 名册列为延期的专项审计，不再作为开发、准备及经独立授权的非生产真实集成验证的串行前置。不要求维护者导出上传镜像，不再追加原件解析器；不得把延期标为已通过，不从受检库学习独立金样，不伪造完整镜像/ACL 基准或将生产、数据库写入及计划准入置 true。

复用当前 `pnpm run db:prisma8:gateway:host:preflight`（固定 Windows 本机 Docker Runner，仅读取 info/inspect/ls，检查固定 manifest 引用、平台和同名/同项目资源为空并双次复核；不拉取、创建、删除、启动或访问库）。实际预检未取得，不能以 RepoDigest 替代。若固定 manifest 无法在本地解析或资源不为空，停止并诊断，不自动拉取、接管、清理或改锁。

下一步按 [ADR-0080 第 11.8.79 节](adr/0080-gateway-trust-postgresql-transaction.md) 推进真实隔离 Lab；独立初始化和权限变更仍需单独授权。本次仅核对维护者提供的完整摘要、远端固定候选与现有只读入口；未取得原始 registry 对象、未运行 Docker 宿主预检、数据库、原生 Prisma、正式 Node/Vite+ 或文档质量链。协作环境只有 Node 22.16.0，未找到 Docker、pnpm、vp，Git 克隆因 DNS 失败；未修改代码、测试、配置、依赖或执行入口，不宣告任何新增测试通过。默认 boundary 预计 406，原独立 pg20 与历史 88 项证据不变，PR #308 保持 Draft，待独立操作授权。

## 2026-12-12 · A9-07c3b2 Docker 固定 Index 解析修复

维护者 Windows 宿主预检先报“可信采集宿主查询失败：固定本地镜像”，退出 1。随后同机只读对照：直接 `docker image inspect --format ... docker.io/library/postgres@sha256:3fb624f672a1cb628d0bdc0f533cffad31345421eedf16ab1f85ed1ea0d07d2e` 返回 No such image（退出 1）；以 `postgres@sha256:4ea94de574c17f0372722806c949757050fbb1cd7648410fe45d6bba275cc00e` 并显式 `--platform linux/amd64` 查询退出 0，Id 与 descriptor.digest 均为固定 AMD64 manifest，媒体类型为 application/vnd.oci.image.manifest.v1+json、size=3251、os=linux、architecture=amd64、版本 annotation=19.0。证明该本地存储未提供可独立解析的子 manifest 仓库引用，但已能通过固定 index 选择目标平台；不等于完整镜像原件或 PostgreSQL 实际运行版本验收。

最小修复：宿主只读 inspect 改用固定 index 引用及显式 AMD64 平台，非镜像 inspect 参数不变；停止态 PostgreSQL 创建同步使用相同固定 index、原有 --platform linux/amd64 和 --pull never。仍严格核验选定平台 manifest Id/描述符或既有传统固定 Config Id 形态，拒绝用 index Id 代替平台身份、摘要/架构/描述符异常及查询失败；不使用 latest、不切换镜像、不重试或拉取。资源独占、双次复核、停止态/运行态容器实际 Image 身份核验、密码、ACL 和全部准入门禁原样保留。真实容器创建的选定镜像身份仍须在独立授权后实测；不能由 inspect 成功推断 create 成功。

协作 Linux Node 22.16.0 使用从本次候选实际提取的 inspect/readImage、固定身份与容器创建参数函数（引导命令采用有限替身）运行独立原生 node:test 6/6，0 失败、取消、跳过（94.570806ms）；两份提取模块 node --check 通过。覆盖真实返回形状、传统 Config、错误平台/摘要/描述符、缺失时无回退及脱敏、非镜像参数保持、固定创建参数及禁止拉取。提取模块 SHA-256 分别为 d57bd745dd78f73f2c7f188ccd3274945f50792982a8cdf523d1aac97c4f40ef 和 490b7501694de9249d06cfe85d1d0bb39ccb970c5f574845933e09f3b505bed3。五份候选 MJS 使用移除 ESM 导入/导出及替换 import.meta.url 的 V8 适配语法解析通过，非完整 Node 模块执行。新增一项宿主回归，扩充原宿主、资源及引导测试断言；未执行完整仓库宿主联合测试、正式 Node24/Vite+、中文或文档门禁、修复后 Windows 宿主预检和真实 Docker/PG19。错误复盘重新获取完整 2490 行并核对 E-187/E-204/E-235 等相关案例，未将历史结果作为本轮实测。

本轮不改依赖、锁文件、业务库、网络/卷隔离或生产权限；不创建、启动、删除资源或操作数据库。按 §11.8.79 继续原 Draft PR #308，全部实际准入保持 false。下一步只需维护者复验 `pnpm run db:prisma8:gateway:host:preflight`；正式宿主回归和质量检查集中执行，不重复原镜像取证或 c3b1。

## 2026-12-12 · A9-07c3b2 Windows 宿主预检实际通过

维护者于 2026-12-12 提供修复后 Windows 实际命令 `pnpm run db:prisma8:gateway:host:preflight` 的完整 JSON：version=1、status=GATEWAY_TRUST_HOST_PREFLIGHT_PASS、imageId=imageManifestDigest=sha256:3fb624f672a1cb628d0bdc0f533cffad31345421eedf16ab1f85ed1ea0d07d2e、imageIdKind=TARGET_DESCRIPTOR、descriptorSize=3251、descriptorMediaType=application/vnd.oci.image.manifest.v1+json、resourcesAbsent=true、preparedHostVerified=false。databaseAccessed、databaseWritten、resourcesCreated、resourcesRemoved、databaseAdmissionPassed、planAdmitted、databaseWriteAdmitted、productionAdmitted 全部 false。终端正常返回提示符，未单独打印数值退出码和本机 HEAD，不将日志严格绑定到某 SHA。E-288 实际只读宿主解析阻塞关闭，不再重复取证或预检验收；后续实际创建前的程序内身份复核仍保留。

协作环境实际 Node v22.16.0，仍缺 Docker/pnpm/vp，GitHub 直接 git ls-remote DNS 失败。通过 GitHub 读取并恢复引导模块，git hash-object 与远端 Blob 9d32d38bd33f38d6fa392b84980770f9b27197f5 一致；实际 node --check 及 Node assert 独立三组局部检查退出 0：固定 index+AMD64+--pull never、固定网络与禁止端口/特权等参数；四种非法创建记录拒绝；固定 Bash 脚本 /bin/bash -n 仅解析成功。原 cases 文件本地 Base64 转录失败，Blob 不匹配，未运行该文件，不宣称完整 Node 测试套件通过。上一轮提取函数 6/6 属历史报告，本轮不重复计入实测。正式宿主/边界联合回归、Vite+、中文、文档及真实 Docker 创建/PG19 未执行。

下一可交付范围：一次性本机隔离 Lab 准备及实际空库核验的受控编排。复用 createLocalDockerRunner、preflightGatewayTrustDbHost、createGatewayTrustSecretLease、reserveGatewayTrustDbResources、createStoppedGatewayTrustDbContainer、startGatewayTrustDbContainer、registerGatewayTrustDbInitial；在同一 Node 进程和同一 runner 中保留实际记录，不跨进程序列化恢复，不允许使用任意容器、库、SQL 或口令。目标仅 adui-scada-gateway-trust-postgres、adui-scada-gateway-trust-net、adui-scada-gateway-trust-data、adui_scada_gateway_trust_lab；无宿主端口，随机秘密，固定 SCRAM、实际集群身份、初始目录、回滚与本地关闭。当前 package.json 仅有实际只读 host:preflight CLI，创建和启动仍为内部候选。不得通过临时拼接命令绕过审批或将同进程创建记录持久化冒充有效授权。编排须先明确成功后远端资源生命周期及后续原生阶段衔接，避免单次运行留下无法按现有记录接管的 Lab；失败保留实际现场，禁止自动重试、接管或删除。集中完成编排和定向回归后再安排真实实验。普通继续开发不替代具体实际创建、启动、空库引导及后续业务基准写入授权。正式业务库、其他项目资源、生产准入和十二表原生初始化均不在本次授权范围内。

本轮仅实际预检验收记录、原引导模块局部核验与既有内部入口衔接审查。重新获取当前 AI_MISTAKES 全文 2496 行，未逐段完整重读；因此不修改代码、测试、配置、依赖，不新增可执行入口。未创建、启动、停止、删除 Docker 资源或连接数据库。原 Draft PR #308 保持不合并，准入全部关闭。

#### 2026-12-12 · A9-07c3b2 首次隔离空库入口

维护者已明确同意首次专用隔离 Lab 的网络、数据卷、容器创建、启动及空库只读核验，不授权业务基准写入、既有资源删除、生产部署或合并。新增 `pnpm run db:prisma8:gateway:lab:empty --confirm-create-start-empty-lab`，仅接受固定确认参数及 Windows，实际 Docker 入口独立于 ready。复用既有固定镜像、宿主预检、随机凭据、登记、创建、引导、SCRAM、初始目录、回滚及传输关闭模块；同一 runner 和进程保持对象身份。引导交接后只在固定容器回环执行 pg_isready，最多六次，只有退出码 1/2 且无输出及执行异常可有限等待；实际认证和初始化不重试。成功必须匹配本次集群/宿主指纹及 23 类空库证据。任何阶段失败停止后续步骤，独立尝试关闭本地附着及释放本地凭据，固定脱敏诊断。成功同样关闭本地附着及释放凭据，不自动停止、删除或接管远端资源，不宣称关闭附着后远端运行态已验证，不持久化可接管的会话记录；首次有限验证结束后保留专用现场，禁止自行重跑。后续十二表原生初始化须在独立授权下设计同进程完整流程及专用资源生命周期，不复用本次已关闭的凭据租约，不直接接管遗留 Lab。实际成功时 clusterInitialized/databaseWritten/databaseAccessed 为 true（只包含新集群引导及目标库创建等），businessSchemaWritten、数据库/计划/写入/生产准入均为 false，inspectorAuthenticated、databaseBackendsReclaimed、remoteRuntimeAfterDetachVerified、reusableSession 为 false。

协作环境实测 Node v22.16.0，核心 Blob 340ac5db644bf2b0a002fd0bc83357b8d61ffb56、CLI Blob 8b1d59af006b36407841b93ac16142e282f127a0 本地 git hash-object 与远端候选逐字节一致；两个 node --check 通过；TypeScript 5.8.3 对核心 strict checkJs 通过。基于精确核心及 CLI 的独立替身 Node 探针实际 8/8 通过，覆盖参数/平台拒绝、阶段顺序、同一对象、就绪超时及异常输出、指纹/证据缺失、失败脱敏、两项独立回收、CLI 拒绝。正式新增 cases Blob 0abe13fcf8b5c4298c9c0eba9bfde74f47bd8612 本地传输解码不一致（E-171 同类）而未运行该文件，不将独立探针算作正式仓库测试；新增 cases 已接入原宿主回归脚本及共享配置检查，脚本映射静态核对通过。协作环境无 Docker、psql、pnpm、Vite+，未执行全量正式 Node24、Vite+、中文、文档门禁或真实 Docker/PostgreSQL，不声称实际空库验证通过。

#### 2026-12-12 · A9-07c3b2 首次实际空库失败及只读诊断候选

维护者 Windows 同步父提交 216b10a 后执行宿主专项 118 项（117 通过、0 失败、1 项 Windows Bash 平台跳过），共享配置 11 个消费端及中文文案 776 个文件通过；首次实际空库入口在“停止态容器创建与核验”阶段退出 1，随后再次运行在“固定宿主预检”阶段退出 1。首次失败发生在启动入口之前，第二次失败可能与首次保留资源有关，尚无现场目录证据，不能认定具体 Docker 失败原因或资源状态；禁止继续重试。

新增固定 Windows 本机只读入口 `pnpm run db:prisma8:gateway:lab:diagnose`，仅通过原 Runner 执行 info、ls、inspect，核对固定容器、网络、卷、创建标签、镜像摘要类别、启动策略及挂载的脱敏观察，复用原停止态快照断言，不恢复原登记或凭据、不生成可启动记录。输出 GATEWAY_TRUST_STOPPED_LAB_DIAGNOSTIC；CONTAINER_ABSENT 表示现场未找到目标容器，CREATE_RESULT_UNKNOWN 不是证明未发生创建；MISMATCH、READ_FAILED 或 METADATA_MATCH_ONLY 均不是原创建证据、数据库身份或准入，后者只表示本次观察目录符合当前比较条件。READ_FAILED 退出 1，其他观察结果退出 0，不表示空库成功。原创建失败只从本模块签发的对象映射 CREATE_PRECHECK、CREATE_COMMAND、CREATE_POSTCHECK；编排仅输出固定白名单，不传播外部错误文本。

协作环境 Node v22.16.0，缺 Docker、pnpm、Vite+，GitHub Git 直连 DNS 失败；从实际远端候选 Blob 提取固定宿主函数及原夹具、执行新增资源测试 6 项及 Lab 编排测试 9 项，V8 适配 15/15，使用密码学摘要、随机数、深比较、计时及 Node 断言替身，未执行真实 CLI 子进程项；五份 MJS 去除 ESM 声明并替换 import.meta.url 后适配语法解析通过，非原生 Node、TypeScript 或 Vite+ 通过。正式宿主专项预计 126 项（原 118 + 新 8），配置、中文、文档及真实只读诊断待本机验证。不重新运行已失败的空库入口。

原固定镜像、资源独占、双次核验、同进程记录、认证及生产/计划/数据库写入准入保持拒绝；不创建、启动、接管、删除资源，不执行 SQL 或 Prisma，不合并原 Draft PR #308。下一步只收集现有现场脱敏诊断，然后针对实际拒绝项修正；现场处置及下一次实际运行须独立授权。

#### 2026-12-12 · A9-07c3b2 实际容器镜像身份差异与候选修复

维护者 Windows 同步 70b89d7 后执行固定 `pnpm run db:prisma8:gateway:lab:diagnose`，实际退出 0，返回 MISMATCH / CONTAINER_IDENTITY_OR_STATE。同名及项目容器各 1、网络及卷各 1；volumeReferencesMatch、creationLabelsMatch、neverStarted、bootstrapMatches、securityOptionsMatch、tmpfsMatches、dataMountMatches 均 true。本地 imageIdKind=TARGET_DESCRIPTOR，容器 .Image=INDEX_DIGEST，实际 ImageManifestDescriptor=TARGET_DESCRIPTOR，原直接比较结果 containerImageMatches=false。六项准入及资源创建/删除、数据库访问/写入均 false。此为实际现场只读观察，证明原直接摘要等式拒绝已创建且从未启动的目标容器；不证明其余完整停止态断言均通过，也不证明可接管、空卷内容或实际数据库。E-289 诊断入口实机有效，首次创建后核验的已知身份不兼容定位完成。

最小兼容修复：在同一次固定容器 inspect 投影中读取 .ImageManifestDescriptor，沿用原本地 linux/amd64 平台及固定镜像摘要核验。传统 CONFIG_DIGEST 模式仍仅接受固定 config 摘要、无描述符；TARGET_DESCRIPTOR 模式仅允许容器 .Image 为固定 index 或固定平台 manifest，同时强制实际描述符 digest 等于锁定 AMD64 manifest，size 与本地已核验描述符一致且为正安全整数，mediaType 与本地一致且属于允许的 manifest 类型；若提供 platform，必须为 linux/amd64。仅索引、描述符缺失、错误摘要/大小/类型/架构、其他镜像引用均拒绝。原停止态、运行态、双容器数据库宿主核验及旧准备态宿主核验共享该判定；原始引用及描述符留在快照指纹内，单库启动前后保持一致，双容器交接原完整比较也拒绝该漂移。只读诊断新增 containerImageIdentityVerified，保留 containerImageMatches 表示原始值严格相等，固定 Index 表示下后者 false 并非单独拒绝原因；不再分两次读取容器描述符。不得以现场自报身份恢复原登记、凭据或签发启动准入。

本轮 Node v22.16.0 独立原生探针 7/7（0 失败、0 跳过），仅对从候选提取的 matchesContainerImage 函数及固定摘要运行，函数源码 1166 字符、FNV-1a 7327151e 一致，不是完整仓库测试。实际四份候选 MJS 适配语法解析通过；提取固定宿主函数并使用原资源/宿主/双容器测试夹具，V8 适配 41/41（含新增 6 项），密码学、Node 断言、附着及子进程为替身。正式宿主专项预计 132 项（126 + 6），Windows 正式 Node、Vite+、中文、文档及实际诊断复验待执行。协作无 Docker、pnpm、Vite+，不宣称实际镜像全量验证或真实数据库通过。

现有专用容器、网络、数据卷均保留，不执行删除、停止、启动、创建、接管、SQL 或 Prisma；旧一次性进程登记不可恢复，不能直接启动现有容器。更新后先运行原固定只读诊断，检查 containerImageIdentityVerified=true 与完整快照是否返回 METADATA_MATCH_ONLY；如仍不匹配，保留现场继续定位。即使只读匹配，也须另行明确授权并设计固定资源精确处置及新一轮同进程 Lab，禁止自动清理或重试。原路线不变，所有业务/生产准入关闭，PR #308 保持 Draft。

#### 2026-12-12 · A9-07c3b2 镜像身份实机复验及专用残留处置

维护者 Windows 同步 42e0bfb8 后执行 `pnpm run db:prisma8:gateway:lab:diagnose`，退出码 0，实际返回 GATEWAY_TRUST_STOPPED_LAB_DIAGNOSTIC、METADATA_MATCH_ONLY、rejectedCheck=NONE、containerImageIdentityVerified=true、containerImageMatches=false、localImageKind=TARGET_DESCRIPTOR、containerImageKind=INDEX_DIGEST、containerManifestKind=TARGET_DESCRIPTOR。固定容器、网络、卷各 1，创建标签、独占卷引用、neverStarted、引导命令、安全选项、tmpfs 和数据挂载均匹配；访问、写入、资源变更、恢复记录、启动及生产准入均 false。E-290 镜像身份兼容问题的实际只读复验通过，不再重复镜像取证；这不是空卷内容、数据库启动、SCRAM、业务基准或生产安全验收。

新增独立维护处置入口 `pnpm run db:prisma8:gateway:lab:cleanup --confirm-delete-disposable-stopped-lab`。维护者执行该命令须明确确认仅这三个专用资源可丢弃，特别是 adui-scada-gateway-trust-data 的内容无需保留；不得仅凭 neverStarted 或元数据推断数据卷为空。关闭其他可能操作这些资源的进程，确保 Docker 独占维护窗口。真实入口仍仅 Windows 本机 Docker Desktop、固定目标及唯一明确参数，独立于 ready 与空库入口。复用原诊断的完整停止态快照，私有保存本次观察对象、删除前再次核对，不恢复旧创建登记或凭据；依次使用非强制 container rm 完整 ID、volume rm 固定名称、network rm 完整 ID。每次删除后检查项目及创建标签、同名资源、独占卷引用、网络成员、剩余卷和网络身份；漂移、失败或结果未知立即停止并保留剩余资源，不重试、强制删除、prune、停止容器或自动启动新实验。最终要求原标签全部消失及原新建前预检通过，才返回 GATEWAY_TRUST_STOPPED_LAB_REMOVED、resourcesRemoved=true、resourcesAbsent=true，其余数据库及生产准入仍 false。Docker inspect 与删除不是原子操作，卷删除不可恢复；不抵御同宿主高权限操作者并发替换，不支持运行过、部分残留或不匹配资源的自动清理。

最终候选两份 MJS 适配语法解析通过；提取实际候选宿主函数和原资源夹具，V8 适配 21/21（新增处置 6 项），Node 密码学及断言为替身。覆盖缺少确认、全流程精确处置、已启动或身份漂移、逐项删除失败、外部引用、卷/网络身份及最终残留。另扩展原真实 CLI 子进程参数拒绝用例（本轮未运行），脚本和共享配置静态映射一致，默认宿主专项预计 138 项（原 132 + 6）。协作环境 Node v22.16.0，缺 Docker、pnpm、Vite+；未执行完整正式 Node、Vite+、中文、文档门禁或真实 Docker 处置。已获取 AI_MISTAKES 全文并核对相关历史约束，未逐段完整重读。

维护者同意继续原阶段；先集中执行 `pnpm run test:gateway:trust:host`、`pnpm run config:check`、`pnpm run messages:check`、`vp check`、`pnpm run docs:check`。全部通过并明确确认专用卷可删除后，仅执行上述独立处置一次，核对其退出 0 与删除/无残留字段；随后由维护者明确执行一次原 `pnpm run db:prisma8:gateway:lab:empty --confirm-create-start-empty-lab`，使用新的同进程创建记录与凭据，保留原有失败门禁及新实验现场。禁止直接恢复原容器、自动重试、运行十二表基准或连接正式库。PR #308 保持 Draft，原路线与依赖、锁文件不变；实际处置及空库验证尚未执行，不视为已授权合并。

#### 2026-12-12 · A9-07c3b2 正式宿主回归通过与质量门禁修复

维护者 Windows 在 53cb6dff 及格式提交 511b1e16 上两次完成宿主专项 138 项（137 通过、1 项 Windows Bash 平台跳过、0 失败），共享配置 11 个消费端通过。首次中文检查 776 个文件通过，随后 Vite+ 报 106 个文件格式问题；维护者执行 vp check --fix，740 个受检文件零错误、4 警告，并推送 106 文件格式提交 511b1e164a891b3d43944a98f66e82ce87951d75。再次验收在中文检查报告 8 处 JSDoc 缺少中文后中止，未执行 docs:check、专用资源删除或新空库实验。未将格式提交说明视为零警告或全部验收。

最小修复：三份原生测试的 JSDoc 类型断言补充中文解释，避免格式器将双重断言分行后触发既有中文检查；删去未使用 expectedFailure，边界测试保留 close 参数并按既有约定命名为 _role。两个归档路径控制字符正则改为 E-242 已用的 charCodeAt 逐码元拒绝 0～31、127，原绝对路径、固定目录及文件名、扫描器命令和输出容量规则不变，不关闭 Lint 或调整中文检查。新增两项定向测试，穷举全部 33 个 ASCII 控制字符，分别验证容量降级及扫描器调用前拒绝；保留合法空格路径。

协作 Node v22.16.0 独立探针 4/4，通过固定候选提取的控制字符函数及 Docker 容量函数 FNV-1a 指纹核对（90e24e3e、bb02d739），使用实际 node:path、全部 65536 个 UTF-16 码元及 Windows/POSIX 路径语法，零失败。候选八份 MJS 移除 ESM 声明后的 V8 语法解析通过；按原中文检查规则在八份源码上复现原 8 处失败、修复后 0 处，原风险入口路径前置检查片段拒绝 33/33 控制字符且接受合法空格路径（路径替身，未执行扫描）。Git 直连 DNS 失败，协作无 pnpm、Vite+、Docker，未运行正式全仓质量链、SDK 原件测试或真实资源操作；已重新取得 AI_MISTAKES 全文并审阅相关复盘，未逐段完整重读。

正式验收先执行 vp check --fix，再检查中文文案、Vite+ 零警告、共享配置及文档，定向验证两处路径守卫；保留既有 511b1e16 的宿主专项证据（本批未改变宿主编排、身份和认证逻辑，最终全量验收仍待实际执行）。通过后由维护者明确确认专用数据卷可丢弃，再执行已有 lab:cleanup 和一次 lab:empty；任何失败保留现场，不重试、不接管、不执行十二表初始化。PR #308 继续 Draft，不合并，不改变依赖、路线或生产准入。

#### 2026-12-12 · A9-07c3b2 真实空库验收通过

维护者 Windows 从 511b1e16 快进至 b9603c2cc9be214e33eb84a73f7fe591ea6084d6 后执行集中验收。vp check --fix 后 messages:check 776 个自有文件通过；vp check 929 个文件格式正确、740 个受检文件零警告/Lint/类型错误；config:check 11 个 TSConfig 消费端通过；两份路径安全及原生镜像风险专项 26/26，零失败、取消、跳过（95.4449ms），覆盖全部 33 个 ASCII 控制字符拒绝；docs:check 114 份 Markdown 通过，git diff --check 通过。git status --short 仍显示 scripts/gateway-trust-db-native-package-patch.cases.mjs 有本机修改，未提供差异原文或格式提交；以上质量证据绑定格式化后的实际工作区，不冒称远端 HEAD 逐字节一致或该测试文件已执行完整边界专项。既有宿主专项 137 通过、1 平台跳过、0 失败不重复计数；E-291 的中文与 Lint 阻塞在本机工作区关闭。

维护者输入 DELETE-LAB 后实际执行原固定停止态专用资源处置，返回 GATEWAY_TRUST_STOPPED_LAB_REMOVED：resourcesAbsent、containerRemoved、volumeRemoved、networkRemoved、resourcesRemoved 均为 true，databaseAccessed、databaseWritten、resourcesCreated 及全部准入为 false。随后一次独立 lab:empty 实际退出 0，返回 GATEWAY_TRUST_EMPTY_LAB_VERIFIED：resourcesCreated、resourcesRetained、clusterInitialized、databaseWritten、databaseAccessed、ownerScramVerified、initialClusterCatalogChecked、hbaFileChecked、initialSchemasChecked、initialPublicAclChecked、initialLocaleChecked、transactionRolledBack、transportClosed、localAttachmentClosed、hostSecretLeaseReleased 均为 true，checkedEmptyCategories=23。databaseWritten=true 指本次专用 PostgreSQL 集群引导而非业务写入；businessSchemaWritten=false。remoteRuntimeAfterDetachVerified、reusableSession、inspectorAuthenticated、databaseBackendsReclaimed、baselineCatalogVerified、baselineAclVerified、databaseAdmissionPassed、planAdmitted、databaseWriteAdmitted、productionAdmitted 均为 false。HBA 文件核验不是完整生效策略证明，本地关闭及秘密释放不是远端进程、数据库后端或资源回收证明。按实际证据完成有限真实空库验收，不宣告 A9-07c3b2 整体通过。

源码核对：runGatewayTrustEmptyLab 在返回报告前独立关闭本地附着和释放秘密租约；registerGatewayTrustDbInitial 与 verifyRegisteredGatewayTrustDbInitial 使用本进程 WeakMap/WeakSet 绑定原 Runner 和运行态登记，refreshGatewayTrustDbInitial 仅支持仍有效的原单数据库容器阶段。上次报告、集群标识、容器 ID 或指纹均不是新进程连接凭据，不可重新登记、接管或恢复已关闭的租约。当前返回 resourcesRetained=true 且未核验脱离附着后的远端运行态，保留新现场，不推断其运行或停止状态；既有 lab:cleanup 仅允许精确核验从未启动的停止态现场，不得用于本次已初始化集群，不重复执行 lab:empty、自动停止/删除、重置口令或扩大 HBA。

后续按 ADR-0080 §11.8.87 先解决已使用现场独立诊断、授权退役及新同进程双容器编排；未获独立许可不运行十二表初始化、不操作数据库及 Docker。本轮只记录维护者日志、核对实际远端实现并锁定下一研发边界；重新取得错误复盘全文并筛查相关条目，未逐段完整重读，按 AGENTS.md 未修改代码、测试、配置、依赖或锁文件。协作未执行新的正式质量链、Docker 或 SQL，不声称本次文档提交已通过本机检查。原 PR #308 保持 Draft、Assignee adui-dev，不合并。

#### 2026-12-12 · A9-07c3b2 保留现场独立只读诊断

新增 `pnpm run db:prisma8:gateway:lab:diagnose-retained`，仅允许 Windows 本机 Docker Desktop 已有受限 Runner 的 info、list、inspect 读取，精确命令行参数，不纳入 ready 自动执行。复用原固定项目、创建标签、资源独占、实际 AMD64 镜像身份、引导命令、权限、网络及数据卷核验；内部快照明确区分 created、running、exited，运行/退出均要求可解析且非零的启动时间，退出态要求网络无活动成员。双次复核、拒绝同名工具及外部引用。原停止态处置仍要求从未启动，新诊断不向处置提供私有快照。

报告 `GATEWAY_TRUST_RETAINED_LAB_DIAGNOSTIC` 区分 METADATA_MATCH_ONLY、RESOURCES_ABSENT、MISMATCH、READ_FAILED；容器状态为 CREATED、RUNNING、EXITED、OTHER 或 UNKNOWN，仅是元数据观察，漂移时不证明当前状态。读取失败退出 1，其余结构化诊断退出 0，不得将退出 0 或 METADATA_MATCH_ONLY 当作退役、集群身份或连接许可。完整无残留需要固定名称及项目标签重复核对；部分残留、未知状态、隔离漂移或读取失败保留现场。报告不输出口令、宿主路径、原始容器/网络 ID 或未知外部错误原文；不恢复旧登记、秘密租约或会话，retirementAdmitted、clusterIdentityVerified、databaseAuthenticated、databaseBackendsReclaimed、recordRecreated、reusableSession、数据库访问/写入、资源创建/删除及既有全部准入字段保持 false。

协作环境以远端候选精确宿主核心、引导常量、资源夹具及新增测试原文进行 V8 适配执行，新增 5/5 通过；覆盖两类镜像存储及三态、空现场/部分残留/同名工具/项目额外资源、异常容器状态、外部卷引用、网络成员及权限挂载漂移、两次观察变化和读取失败，并验证旧处置拒绝已启动现场。使用深等、摘要、随机字节、断言、Docker 等替身，不是 Node 原生完整测试。静态核对注册快照调用、CLI 分支、JSON 脚本及共享配置断言；旧 CLI 非法参数测试扩充但未实际运行。新增后完整宿主专项预计 143 项，原平台跳过项保留。已逐段通读当前 AI_MISTAKES 全文 2524 行。协作无 pnpm、Vite+、Docker，完整 Node/Vite+/中文/共享配置/文档门禁及真实诊断待维护者本机执行。上轮本机未提交格式差异保持不动。

通过本机质量链后，仅执行一次新只读入口并回传脱敏 JSON；仍不执行原 lab:cleanup、lab:empty，不停止、删除、接管或重启现有资源，不读数据库秘密或执行 SQL。取得实际状态证据后再设计并单独授权已使用专用现场精确退役及新同进程双容器编排；原阶段、依赖/锁文件、镜像固定身份、十二表基准及所有生产/计划/写入门禁不变，原 PR #308 保持 Draft。

#### 2026-12-12 · A9-07c3b2 保留现场只读诊断验收及独立停止候选

维护者 Windows 从 b9603c2c 快进至 afe92f85 后执行正式增量验收：宿主专项 143 项，142 通过、1 个既有 Windows Bash 平台跳过、零失败/取消/todo（15856.4948ms），新增保留现场诊断五项通过；中文文案 776 文件、Vite+ 929 格式文件及 740 受检文件零警告/Lint/类型错误、共享配置 11 个消费端、114 份 Markdown、Git 差异检查通过。实际独立只读诊断返回 GATEWAY_TRUST_RETAINED_LAB_DIAGNOSTIC、containerState=RUNNING、METADATA_MATCH_ONLY、rejectedCheck=NONE、containerImageIdentityVerified=true、neverStarted=false、容器/网络/卷各一且创建标签、独占引用、固定引导、安全选项及挂载匹配，退出码 0；原始容器引用与本地 Id 不等是已确认的固定索引/平台描述符合法形态。所有认证、集群身份、后端回收、会话复用、退役及实际操作准入仍 false。随后维护者提交并推送 a1e796e9ed8296186b7cf051ad19f33fc9598ba9；远端三文件 diff 仅排版，包含此前未提交的原生包补丁测试格式差异。不将该日志扩展为完整 boundary 套件或数据库后端实测。

新增 `pnpm run db:prisma8:gateway:lab:stop:plan` 只读核对固定 RUNNING 现场。私有元数据快照在既有独占资源、固定镜像、命令、隔离、挂载门禁上，追加同次容器 Id、状态、实际正 PID、启动时间、未结束时间、退出码、OOM 和错误为空等固定字段的独立两次复核；禁止同名工具或漂移。SHA-256 stopFingerprint 绑定用途版本、完整快照及当前进程代次，仅供维护者确认目标，不是数据库身份或操作授权。公开原诊断不返回私有快照，既有仅从未启动的 lab:cleanup 限制不变。独立停止入口 `pnpm run db:prisma8:gateway:lab:stop` 仅接受精确 `--confirm-stop-retained-lab` 及本次实际摘要；未获明确实际停止许可不执行，不能根据上次报告或摘要恢复登记。

停止编排再次读取并核对摘要后，仅对核验的完整容器 Id 发送一次 `docker container kill --signal SIGINT`，按 Docker 官方 CLI 的显式信号语义和 PostgreSQL 19 的 Fast Shutdown 语义设计（https://docs.docker.com/reference/cli/docker/container/kill/ ，https://www.postgresql.org/docs/19/server-shutdown.html）；可能中断活跃事务、写入内部持久化状态。仅一次 `docker container wait`（https://docs.docker.com/reference/cli/docker/container/wait/），沿用 30 秒单命令预算，要求返回唯一零退出码，再独立双次复核 EXITED、PID=0、退出码 0、非 OOM、无状态错误、同一启动代次、合法结束时间，固定镜像/容器/卷/网络身份与数据挂载不变，仅允许已复核的运行状态和网络端点、非持久挂载表示变化。资源全部保留；不执行 Docker 默认 SIGKILL 或超时升级、不发第二个信号、不执行 SQL、读取口令或删除资源。任何失败脱敏、非零退出、保留现场并停止编排；跨进程的人工重复调用和外部并发操作不由指纹原子阻断，必须独占本机 Docker 且失败后禁止重跑停止命令，改用只读诊断。成功仅证明同次容器退出元数据，不独立证明 PID1 的实际二进制、PostgreSQL 内部事务回收/磁盘内容、集群身份或清洁检查点；databaseWritten=false 指本入口未执行 SQL 写入，postgresMayFlushData=true 明确保留可能的数据库关闭内部写入。退役删除、原生工具双容器、业务初始化及计划/数据库写入/生产准入保持关闭。

本轮协作 Linux Node.js 22.16.0 实际从候选恢复独立停止核心 7900 UTF-8 字节（FNV-1a 1b322208，与远端提取一致），执行 node --check 及真实 Node 原生探针 8/8（111.960374ms，零失败、取消、跳过），使用 Node crypto、assert/strict、util 和受限宿主替身，验证稳定 SHA-256 与 PID 变化、拒绝非法参数/旧摘要、单次 SIGINT 与等待、非预期信号输出/等待结果、后置进程/资源漂移及生命周期复验。实际远端候选宿主和资源夹具原文的 V8 适配回归 13/13（原保留诊断 5 项+新增停止 8 项），摘要、随机字节、Node 断言和 Docker 使用适配替身，不是完整 Node ESM 执行。四份 MJS 适配语法解析通过：首次解析遇原有 import.meta 非模块语法限制，替换适配器中的 import.meta 后通过，未修改仓库 ESM；不计正式语法验收。JSON 解析、两个脚本及共享配置精确断言核对通过，原 ready 和宿主测试入口逐字不变，真实入口不进入默认链。当前错误复盘全文重新获取（2524 行，同上一轮版本），结合前轮全文与相关 E-222/E-224/E-241/E-289/E-290/E-291 核对，未逐段重新通读；协作缺固定 pnpm/Vite+、Docker 且 GitHub Git 直连 DNS 失败，未执行正式全仓 Node/TS/Vite+/中文/文档质量链、真实只读计划、停止或数据库操作。宿主正式增量预计 151 项（143+8），保留 1 项平台跳过，须以维护者实际日志为准。

维护者下一步仅执行定向质量验收和新只读停止计划，回传脱敏 JSON（不回传容器原始标识或秘密）。当前继续保留运行现场，不执行 stop、旧 cleanup、lab:empty 或任何删除/启动、SQL 操作；取得实际 stopFingerprint 后，停止本次专用运行 Lab 仍需独立明确许可。后续在实际同次零退出及资源保留证据基础上另行设计并明确授权已初始化专用卷精确退役；不得自动清理、重启、创建新库或改变原路线、依赖、锁文件及所有准入门禁。PR #308 保持 Draft、Assignee adui-dev，不合并。

#### 2026-12-12 · A9-07c3b2 独立停止计划实际验收及单次停止边界

维护者 Windows 从 a1e796e9 快进至 d6dbcac67e0f43cbcc71807ea5a6f0d234cc9527 后先格式化，再完成中文文案 776 文件、Vite+ 929 格式文件及 740 受检文件零警告/Lint/类型错误、共享配置 11 个 TSConfig 消费端、正式宿主专项 151 项（150 通过、1 个既有 Windows Bash 平台跳过、零失败/取消/todo，15897.2012ms）、114 份 Markdown 及 Git 差异检查。新增停止编排八项均实际通过。维护者随后提交并推送 ceeb2950a9ed526ef7d82f5601647a463a2c6af7；已核对远端两份 MJS 差异，仅 CLI 布尔表达式与测试调用排版调整（10 行新增、2 行删除），未发现逻辑或断言改变。上述证据对应格式化后的实际工作区，不冒称最终提交后再次运行完整质量链或关闭全部数据库专项。

真实 `pnpm run db:prisma8:gateway:lab:stop:plan` 返回 GATEWAY_TRUST_RETAINED_STOP_PLAN、containerState=RUNNING、diagnosticOnly=true、resourcesRetained=true，退出码 0。固定 TARGET_DESCRIPTOR 平台描述符 sha256:3fb624f672a1cb628d0bdc0f533cffad31345421eedf16ab1f85ed1ea0d07d2e、3251 字节、OCI Manifest 媒体类型与原身份一致；stopFingerprint 为本次实际生成的合法 64 位小写十六进制 SHA-256，完整值保留于维护者原始日志，不写入仓库。stopAdmitted、retirementAdmitted、containerStopped、clusterIdentityVerified、databaseAuthenticated、databaseBackendsReclaimed、recordRecreated、reusableSession、数据库访问/写入、资源创建/删除及既有全部准入均 false。只读停止计划验收关闭，不代表实际停止、远端数据库后端回收、完整退役或业务准入通过。

维护者在提供上述实际验收日志和停止计划后回复“同意，继续”；本轮将其限定为继续当前专用 Lab 的单次受控停止，不扩展为数据卷删除、其他容器操作、新建或业务初始化授权。由维护者在本机独占 Docker 环境，核对专用实验允许中断后，以原计划摘要和固定 `--confirm-stop-retained-lab` 参数执行既有 `pnpm run db:prisma8:gateway:lab:stop` 一次。不得使用自动生成的新摘要替换原确认目标；若当前快照与原摘要不符、发送信号结果未知、等待非零/超时或退出后复核失败，保留现场，不重试停止、不升级信号、不清理，仅独立只读诊断并回传结果。成功需实际返回 GATEWAY_TRUST_RETAINED_LAB_STOPPED、EXITED、containerExitCode=0、containerStopped=true、fastShutdownSignalSent=true、exitMetadataVerified=true、resourcesRetained=true、resourcesRemoved=false、postgresMayFlushData=true，所有退役及既有数据库/生产准入仍 false。仍不证明 PostgreSQL 内部事务回收或清洁检查点。当前不执行旧 lab:cleanup 或 lab:empty；取得实际退出证据后另行设计并明确授权已初始化专用资源精确退役，再按原顺序推进同进程双容器和原生基准。

本批仅同步维护者实测证据、审查远端格式提交及现有停止入口，未修改代码、测试、配置、依赖或锁文件，不重复正式测试、镜像取证或实际空库实验；协作环境未连接维护者本机 Docker、未发送任何停止信号、未访问数据库、未创建或删除资源。新增文档尚待静态文档检查。原 PR #308 保持 Draft、Assignee adui-dev，不合并。

#### 2026-12-12 · A9-07c3b2 受控停止实机验收及已初始化现场精确退役候选

维护者 Windows 从 ceeb2950 快进至 e3441f4807385d214e790b8289387c04b8de6ae1，114 份 Markdown 静态检查通过；以此前真实计划原摘要执行一次固定 stop 入口，实际退出码 0，返回 GATEWAY_TRUST_RETAINED_LAB_STOPPED、containerState=EXITED、containerStopped=true、containerExitCode=0、fastShutdownSignalSent=true、exitMetadataVerified=true、resourcesRetained=true、postgresMayFlushData=true。固定平台描述符仍为原 TARGET_DESCRIPTOR、3251 字节。resourcesRemoved、databaseAccessed、databaseWritten、resourcesCreated、retirementAdmitted、clusterIdentityVerified、databaseAuthenticated、databaseBackendsReclaimed、recordRecreated、reusableSession、databaseAdmissionPassed、planAdmitted、databaseWriteAdmitted、productionAdmitted 均 false。关闭本次实际受控停止专项，不据此宣告 PostgreSQL 内部事务、清洁检查点、集群身份或磁盘内容验收通过；停止可能刷新数据。保留原 151 项正式宿主（150 通过、1 平台跳过、0 失败）和零警告质量证据，不重复停止或空库实验。

新增独立 `pnpm run db:prisma8:gateway:lab:retire:plan`，只读取现有专用 EXITED 零退出现场。复用 readRetainedRetirementSnapshot 的完整固定镜像、容器、独占网络/卷、创建标签、权限/命令/挂载、同次启动及结束时间、PID=0、非 OOM、无状态错误及双次复核；拒绝 CREATED、RUNNING、其他状态、外部引用、未知或漂移现场。新 retirementFingerprint 使用独立 GATEWAY_TRUST_RETAINED_RETIREMENT_V1 用途及完整当前退出快照 SHA-256，不接受此前 stopFingerprint，报告不返回原始 ID、路径或口令。该摘要绑定本次重新观察的现场而不是历史停止报告的签名证明；dataVolumeDeletionRequired=true、dataVolumeContentVerified=false、retirementAdmitted=false，不证明卷内无数据或可自动删除。

独立 `pnpm run db:prisma8:gateway:lab:retire` 只接受精确 `--confirm-delete-disposable-retained-lab` 加实际退役摘要。重新核验完整退出现场和摘要后，固定顺序单次删除完整容器 ID、专用卷名、完整网络 ID；不使用 force、prune、compose down、自动重试或其他容器/镜像操作。每次删除后复用原 reserveSnapshot 的项目和创建标签名册、卷引用、固定镜像和网络隔离核验，确认剩余卷身份、空活动网络成员、网络身份及同名原生工具不存在后才继续。最后执行宿主只读预检、原镜像身份、同名工具、原创建标签及固定资源名册复核；仅全部满足才报告 GATEWAY_TRUST_RETAINED_LAB_REMOVED、retirementCompleted=true、resourcesAbsent=true、resourcesRemoved=true、三项删除与 imageRetained=true。失败只报告固定阶段，保留剩余现场，禁止重新发出删除命令；不恢复旧会话、读取卷内容、SQL、创建或启动资源。Docker 卷按名称删除，重复读取不是原子锁或安全擦除证明，必须独占本机 Docker，确认已初始化专用数据卷永久删除且无需备份；跨进程竞争或外部管理员行为不由摘要防止。原从未启动的 lab:cleanup 函数逐字保持，退役及计划不纳入 ready；所有数据库、启动、业务写入和生产准入继续拒绝。

协作对远端候选原文、原资源/停止/旧清理夹具和新增用例进行 V8 适配执行，27/27（新增退役 8、保留诊断 5、停止 8、旧清理 6），使用摘要/随机字节/深等/Node 断言及 Docker 替身，不是完整 Node ESM 或真实 Docker；覆盖两种镜像存储、稳定摘要与结束代次、错误确认和旧停止摘要、异常退出/状态/卷、唯一删除顺序、删除失败或结果未知、外部引用、同名工具、网络漂移及最终残留。四份候选 MJS 移除模块声明并替换 import.meta 后适配语法解析通过；package JSON 解析及两条共享配置断言核对通过，原 ready、宿主专项脚本和旧处置函数逐字不变。实际协作 Node v22.16.0 可用但 GitHub Git 直连 DNS 失败，无固定 pnpm、Vite+ 和 Docker；本轮未运行完整原生 Node、Vite+/中文/共享配置/文档质量链或任何真实退役操作。AI_MISTAKES 重新读取全文 2526 行、358746 字符，按全部 285 段程序筛查并定向复核资源回收/漂移相关案例及 JSDoc、共享脚本约束；未人工逐行完整通读，不宣称完成该层级的复核。正式宿主预计 159 项（151+8），保留 1 项平台跳过，以维护者实际日志为准。

本轮仅批准代码候选、正式质量复验及实际只读退役计划；不将维护者“同意，继续”扩大为已初始化卷永久删除授权。质量门禁通过后只执行 retire:plan，取得实际 retirementFingerprint 及脱敏报告再明确确认删除；不执行 retire、旧 lab:cleanup、lab:empty 或任何停止、启动、SQL、强制清理。取得实际退役无残留证据后，按原路线推进新同进程双容器编排，原生工具身份、十二表初始化、角色与 ACL、事务及各级准入分别评审。PR #308 保持 Draft、Assignee adui-dev，不合并，不改变依赖或锁文件。

#### 2026-12-12 · A9-07c3b2 独立退役实机验收关闭及新同进程双容器编排边界

维护者 Windows 从 e3441f48 快进至 3d1deff34e187e9c74ebea539a23c0350787509c，先格式化再完成正式宿主专项 159 项（158 通过、1 个既有 Windows Bash 平台跳过、零失败/取消/todo，15853.2787ms），新增退役八项均通过；中文文案 776 文件、Vite+ 929 个格式文件/740 个受检文件零警告/Lint/类型错误、共享配置 11 个消费端、114 份 Markdown、Git 差异检查通过。维护者随后推送 de003c1f36b9c48104b874c1e94dc836931f5941，已核对两份测试文件差异（10 行新增、6 行删除），仅数组与条件表达式排版，未发现逻辑或断言变化。上述证据对应格式化工作区，不声称最终提交后重复正式质量链。

实际 `pnpm run db:prisma8:gateway:lab:retire:plan` 返回 GATEWAY_TRUST_RETAINED_RETIREMENT_PLAN、EXITED、containerExitCode=0、exitMetadataVerified=true、diagnosticOnly=true、resourcesRetained=true、dataVolumeDeletionRequired=true，退出 0，固定 TARGET_DESCRIPTOR、3251 字节及 OCI Manifest 与原身份一致。取得独立 64 位十六进制 retirementFingerprint，完整值仅保留在维护者日志；dataVolumeContentVerified、retirementAdmitted、resourcesRemoved 与数据库各项准入均 false。

维护者明确同意并在 Windows 以原摘要和 `--confirm-delete-disposable-retained-lab` 执行 `pnpm run db:prisma8:gateway:lab:retire` 一次，实际退出 0，返回 GATEWAY_TRUST_RETAINED_LAB_REMOVED、resourcesAbsent=true、containerRemoved=true、volumeRemoved=true、networkRemoved=true、imageRetained=true、retirementCompleted=true、resourcesRemoved=true。固定 PostgreSQL AMD64 manifest sha256:3fb624f672a1cb628d0bdc0f533cffad31345421eedf16ab1f85ed1ea0d07d2e 保留；retirementAdmitted、dataVolumeContentVerified、clusterIdentityVerified、databaseAuthenticated、databaseBackendsReclaimed、recordRecreated、reusableSession、startupAdmitted、databaseAccessed、databaseWritten、resourcesCreated、databaseAdmissionPassed、planAdmitted、databaseWriteAdmitted、productionAdmitted 均 false。按该实际报告关闭本次单库实验的精确退役专项，不把 Docker 无残留解释成 PostgreSQL 内部后端回收或安全擦除，不重复原空库、停止或退役。

依 §11.8.79、§11.8.87 推进新同进程双容器候选，不改变阶段编号或延期审计范围。实际审查 scripts/gateway-trust-db-host.mjs 与 gateway-trust-db-lab-run.mjs：旧单库入口只装配原停止态、单库启动、就绪及初始认证；双容器 prepareGatewayTrustDbDualStoppedPlan 消费原停止态记录，绑定原 NativeImageProof 与宿主端口；requestGatewayTrustDbDualStoppedCreation、startGatewayTrustDbDualDatabase、startGatewayTrustDbDualNativeProbe 的独立审批仍固定拒绝。registerGatewayTrustDbDualStopped 的外部 ID 只读登记不证明真实创建来源，不可替代 request 入口。探针结果仅有双运行/退出快照与本地附着回收接口，原生认证、业务目录及 ACL 未通过。

下一增量在无 Docker 副作用的候选编排中接入固定本机镜像证据取得、宿主预检（包括同名工具）、新凭据租约、独占网络卷及数据库停止态、一次性双容器候选、受控工具创建与来源核验、数据库交接、固定探针及最终本地回收；所有实际创建与启动门禁保持拒绝，尚无可签发操作授权。必须先完成只读证据和审批准备再允许新建远端资源，不能在已知固定拒绝时先创建新数据库或占用卷。不得接收外部 JSON 自报身份、工具 ID、任意命令或审批器覆盖真实入口，不复用退役报告或旧 WeakMap 登记；按所有权独立撤销尚有效候选/登记、关闭已取得附着并释放租约，任一失败固定分类、保留远端现场、不重试或自动删除。明确验证顺序、错代次/错端口、创建来源、任一阶段失败、回收双失败及所有准入保持 false；后续原生同连接 SCRAM、只读初始目录/ACL、45 项十二表实时预览和实际初始化分别按原路线及独立操作授权实施。完整镜像原件和全量系统 ACL 仍按 §11.8.79 延期，不标为已通过。

本批仅同步维护者实机验收、审查现有接线和记录下一增量边界。重新取得 AI_MISTAKES 全文 2526 行、358746 字符，程序化筛查并复核相关 E-222/E-224/E-241/E-258/E-259/E-289/E-290/E-291；未逐段完整通读，按 AGENTS.md 不修改代码、测试或配置。协作 Node 22.16.0 可用，Git 直连 DNS 失败，缺固定 pnpm、Vite+ 与 Docker；未运行新的正式检查、真实资源或数据库操作。PR #308 保持 Draft、Assignee adui-dev，不合并。

#### 2026-12-12 · A9-07c3b2 原生工具双容器同进程候选编排

新增 `scripts/gateway-trust-db-dual-lab.mjs` 作为无 Docker 导入、无 CLI、无真实审批签发的内部编排候选；新增 `runGatewayTrustDbDualLab` 固定宿主接线，绑定原 runner.run 和同模块原生工具镜像审核对象，先双次核验工具镜像及同名工具不存在并复用 PostgreSQL 固定镜像/空资源预检，再检查现有三项独立操作门禁。当前门禁固定拒绝，不接受外部审批器、命令、资源 ID、凭据或 JSON 自报身份，不在已知审批拒绝前创建凭据、网络、卷或容器。后续各阶段仍由原宿主门禁独立核验；不得将无副作用预检视为批准。

编排候选依序进行审批后预检、独立凭据租约、租约准备后再预检、新独占网络卷及数据库停止态、同进程工具候选及固定创建来源核验、数据库引导交接与原登记复核、固定工具探针及退出快照核验。严格区分两个完整容器 ID、原镜像与创建代次；原宿主入口消费登记前后不复制、不回退单库、不自动重试。错误阶段固定脱敏；尚未消费的候选或双容器登记独立撤销，已交接的数据库本地附着与凭据租约分别回收，任一回收失败不返回成功，不将本地回收等同远端退出、资源删除或后端回收。编排完成报告只说明候选探针和本地回收，不返回凭据、原始 ID 或授权记录，认证、业务 Schema、运行隔离完整证明、完整目录/ACL、后端回收及全部准入仍 false。

协作 Linux Node.js 22.16.0 实际执行新增 `gateway-trust-db-dual-lab.cases.mjs` 8/8、零失败/取消/跳过，两个新增 MJS node --check、TypeScript 5.8.3 局部 strict checkJs 通过；首次 checkJs 发现夹具自引用类型推导 TS2502，改为直接结构注解后复验通过（E-292）。实际测试使用固定操作替身，非真实 Docker 或数据库，实测两个 Git Blob 为 f951464b19fcb4319d401a5191820e092cc03522（核心）、9dfe8a0c0892afcbfdda906140b2ee60f194d3d6（测试），已与提交候选一致。新增两项既有宿主资源夹具测试核验固定接线只读拒绝、同名工具、镜像漂移及复制对象；正式整组尚未执行。宿主专项入口追加新测试文件并同步共享配置精确断言，预计 169 项（159+10），保留 1 个既有 Windows Bash 平台跳过。

本批以现有同模块原始镜像审核对象为内部输入；从固定构建原始材料取得该对象的独立实际装配仍待接线验证，不新增外部 CLI 或任何真实创建/启动许可，不修改依赖、锁文件、数据库 Schema、原单库入口及路线编号。未运行完整 Windows Node/pnpm/Vite+、中文、共享配置、Markdown、真实 Docker/数据库；协作缺固定 pnpm、Vite+、Docker，Git 直连 DNS 失败。编码前重新取得 AI_MISTAKES 全文 2526 行、358746 字符并对全文分段程序化筛查、定向复核相关案例；未逐段人工通读，不冒称逐段完成。下一步完成原生工具固定真实身份及独立操作批准的接线准备，再开展有限双容器运行实测，仍不执行十二表初始化或 SQL 写入；完整原件及全量系统 ACL 审计继续按 §11.8.79 延期。PR #308 保持 Draft、Assignee adui-dev，不合并。

#### 2026-12-12 · A9-07c3b2 双容器候选正式回归及原生工具真实镜像身份装配

维护者 Windows 从 de003c1f 快进至 6a855d49 后先执行格式化，中文文案 778 文件、共享配置 11 个消费端、正式宿主 169 项（168 通过、1 个既有 Windows Bash 平台跳过、零失败、零取消、零 todo，15897.3541ms），含新增编排和固定接线 10/10；114 份 Markdown 及 Git 差异检查通过。Vite+ 931 个格式文件、742 个受检文件零错误但有一条 typescript(unbound-method) 警告，不能以退出码 0 或提交说明宣告零警告。维护者推送 f49b20d22283da2924a9c4988858c78b8419cbca，已核对两份 MJS 差异仅排版（47 行新增、9 行删除）。本批只将 `const original = f.operations.preflight` 改为 `f.operations.preflight.bind(f.operations)`，保留第二次/第三次预检漂移的真实断言；新增 E-293 复盘，正式零警告待复验。

依 §11.8.79、§11.8.92 和 §11.8.93 完成原生工具同进程身份候选接线。原 `reviewGatewayTrustNativeToolArchive` 返回展开后的独立报告，不能恢复 native-tool 模块 WeakMap 中的原审核对象；不以自报摘要、报告复制或历史退役记录代替。将原外层 OCI 目标、AMD64 清单、配置和构建元数据/inspect 原始字节审核提取为共享私有 `readArchiveIdentity`；新增 `reviewGatewayTrustNativeToolArchiveIdentity` 只返回原 `reviewGatewayTrustNativeToolBuildOutput` 审核对象。原完整归档后续逐层、DiffID、证明及额外 Blob 检查保持，不因独立元数据模式而放宽；元数据模式不证明镜像层内容或来源，完整原件审核仍按 §11.8.79 延期。

新增 `runGatewayTrustNativeToolIdentityExport`，复用现有固定回执复验、同一本机 Docker 端口、完整 ID 的 inspect/image save/inspect、2 MiB inspect、512 MiB 有界归档、30 秒/900 秒期限、原始字节 SHA-256、临时归档回收及原回执后置复核；仅在全部成功后返回同模块原对象与独立元数据报告。旧 `runGatewayTrustNativeToolExport` 固定完整审核模式，仍必须取得 layerDigestsVerified=true，新的独立身份报告固定 false，不接受外部审核器替代固定元数据审核。抽取 `preflightGatewayTrustDbDualHost`，现有同进程候选与新只读入口复用该检查，两次工具原对象/名册复核与 PostgreSQL 固定镜像及空资源核验。

新增独立 `pnpm run db:prisma8:gateway:lab:dual:identity --confirm-review-gateway-trust-dual-identity`，仅允许 Windows 本机，标准输入必须为独立保留的原构建报告，不自动选取最新报告、重建镜像、拉取、启动、创建或删除 Docker 资源，不读取数据库秘密。输出 GATEWAY_TRUST_DUAL_IDENTITY_PREFLIGHT_PASS、原生工具 image/manifest/config/target/buildMetadata 摘要及 buildMetadataBound、retainedEvidenceRechecked、localImageIdentityBound、archiveReclaimed、resourcesAbsent=true；layerDigestsVerified、imageContentVerified、imageSecurityVerified、toolImageApproved、全部资源变更、数据库访问和各级操作准入 false。CLI 退出后同进程审核对象不再可用；JSON 不作为未来实际创建凭据，实际双容器入口必须重新同进程装配并取得独立许可。新入口独立于 ready。若尚未保留真实原构建报告或原镜像，先按既有固定材料及独立构建确认流程准备，不重建或替换已有有效回执。

协作 Linux Node 22.16.0 从前次实测原测试和维护者实际格式差异恢复最终源码，应用唯一绑定修复；最终测试 Blob 2953ed7ee02d60fa4234845987b188018c2fa7cf 与候选逐字一致，node --check 与原生 Node 8/8（68.098326ms，0 失败/取消/跳过）通过。新增六项 `gateway-trust-db-native-archive.cases.mjs` 测试（该文件由 10 增至 16），包含三类镜像身份、WeakMap 原对象与复制拒绝、原始元数据篡改、完整层门禁不变、固定导出/漂移/回收、真实 CLI 参数/空报告拒绝。新增六项尚未实际执行。七份变更 MJS 经移除模块声明及替换 import.meta 的 V8 适配语法解析通过，不是完整 Node ESM 或正式类型检查；package JSON、新入口及共享配置精确断言、ready 排除静态核对通过。未运行完整 pnpm/Vite+/中文/文档、真实 Docker 及数据库操作；协作缺固定工具链和 Docker，Git 直连 DNS 失败。错误复盘全文重新取得 2532 行、359235 字符并分段程序筛查及相关条目复核，未逐段人工完整通读。

本轮不重复 PostgreSQL 单库空库、诊断、停止或实际退役，未改变依赖、锁文件、数据库 Schema、业务表或原路线，不新增真实创建/启动审批。维护者集中增量复验固定质量链及受影响宿主/归档/导出测试，取得真实镜像只读身份预检后再评审有限双容器操作授权与实际运行，不提前原生 SCRAM、十二表初始化、SQL 写入、角色/ACL 或生产准入。原 PR #308 保持 Draft、Assignee adui-dev，不合并。

#### 2026-12-12 · A9-07c3b2 原生工具身份装配正式质量验收及真实回执准备

维护者 Windows 从 f49b20d2 快进至 207b003829d157301606518cd2699d420ffbdfa0 后先执行 vp check --fix，再完成中文文案 779 文件、Vite+ 932 个格式文件及 743 个受检文件零警告/Lint/类型错误、共享配置 11 个 TSConfig 消费端、正式宿主 169 项（168 通过、1 个既有 Windows Bash 平台跳过、零失败/取消/todo，15909.3803ms）、原生工具归档 16 项和导出 15 项合计 31/31（2443.7712ms，零失败/取消/跳过）、114 份 Markdown 与 Git 差异检查。本次合计 200 项（199 通过、1 跳过、零失败）；关闭 §11.8.94 新增六项和 E-293 未绑定方法警告的正式质量验收。上一轮预计导出 13 项有误，实际包含原有同次独立审核两项，共 15 项，以本次真实日志为准。维护者提交并推送 f5497a19ff142d39c1b5faa8fb1ffe43320c4876，已核对远端仅 gateway-trust-db-native-archive.cases.mjs 一份测试的 18 行新增、4 行删除排版，未发现断言或逻辑变化；证据对应格式化工作区，不声称提交后重复执行完整链。

本次日志未执行 `db:prisma8:gateway:lab:dual:identity`，未包含实际 GATEWAY_TRUST_DUAL_IDENTITY_PREFLIGHT_PASS、独立真实原构建报告或工具镜像 ID，不能认定工具已经构建、没有构建或实际身份审核通过。按 §11.8.79、§11.8.94 保持真实创建、数据库启动、工具启动三道审批固定拒绝；不以测试夹具或退役记录替代真实原件，不提前初始化十二表、执行业务 SQL 或开放生产/写入/计划准入。

下一步优先使用维护者已独立保留的真实 `GATEWAY_TRUST_NATIVE_TOOL_BUILD_RECEIPT_RECORDED` 原始 JSON 与对应镜像及 `.artifacts/gateway-trust-native-tool/build-evidence-*` 四件套，不自动选择最新报告、复制文件伪造回执或重建。如果明确尚未构建且没有待诊断的旧现场，则按现有固定构建入口准备 `.artifacts/gateway-trust-native-tool/bootstrap/` 中 `pnpm-12.23.0.tgz` 与 `exe.linux-x64-12.23.0.tgz`（分别来自官方 pnpm 与 @pnpm/exe.linux-x64 的 12.23.0，严格使用 gateway-trust-db-native-build.mjs 锁定 SHA-512；已有文件不覆盖，失败停止）。固定构建器、原 Git 材料、Node 基础镜像、锁和补丁仍由现有脚本审核，不使用任意标签、升级或更换依赖。构建入口须维护者明确选择，仅调用一次 `node scripts/gateway-trust-db-native-build-run.mjs --confirm-build-gateway-trust-native-tool`，将 stdout 单独保存到独占的新 JSON 文件（避免包管理器命令横幅）；退出非零、回执不完整或既有构建证据状态不明时停止，保留现场，不自动重试、重建或删除。镜像构建不是容器启动许可。

使用已独立保存的原构建报告作为标准输入，执行 `pnpm run db:prisma8:gateway:lab:dual:identity --confirm-review-gateway-trust-dual-identity`。只接受真实 GATEWAY_TRUST_DUAL_IDENTITY_PREFLIGHT_PASS、退出 0、buildMetadataBound=true、retainedEvidenceRechecked=true、localImageIdentityBound=true、archiveReclaimed=true、resourcesAbsent=true 及原生工具 image/manifest/config/target/buildMetadata 摘要；layerDigestsVerified、imageContentVerified、imageSecurityVerified、toolImageApproved、资源创建/删除、数据库访问/写入及全部准入仍 false。该报告不是可复用原 WeakMap 对象或实际操作授权。通过后再进入原路线限定非生产双容器操作审批与同进程重新取得原对象。完整原件和全量系统 ACL 仍按 §11.8.79 延期，不标为通过。

本批只记录维护者实机质量证据、核对远端格式差异和既有实际构建/身份入口，不改代码、测试、配置、依赖、Schema 或锁；无新增宿主测试或真实 Docker 操作，未在维护者机器上检查构建文件、镜像或执行新文档检查。已通过的质量专项不重复执行，后续代码变更集中验收；原单库空库、停止、退役均不重跑。PR #308 保持 Draft、Assignee adui-dev，不合并。

#### 2026-12-12 · A9-07c3b2 真实原生工具镜像身份预检及独立操作审批评审

维护者 Windows 已完成真实固定材料核验、原生工具镜像构建和原报告输入的双容器身份预检（退出码 0）；nativeImageId/target 为 `sha256:09e3758be961e89b9109b7fcceffc62ff47b871db8fb7130fff4da0f5532429e`，manifest/config/buildMetadata 独立摘要见 [ADR-0080 第 11.8.96 节](adr/0080-gateway-trust-postgresql-transaction.md)。五项身份与空资源预检标志 true，完整层、内容、安全及工具批准、资源创建/删除、数据库访问/写入、各级准入全部 false。关闭实际构建与身份预检，按原路线评审三道独立操作审批，不重建镜像或重复已通过实验；完整原件及全量系统 ACL 仍延期，非生产候选也不等于风险或执行许可，原 Draft。

核对父提交 `c0b0a2f404cf7cf0e52674816accc3b68a385031` 的 gateway-trust-db-dual-identity-run.mjs、gateway-trust-db-dual-lab.mjs 与 gateway-trust-db-host.mjs：独立身份 CLI 退出后原审核对象失效，固定 runGatewayTrustDbDualLab 仍在创建秘密及资源前依次检查 requireDualCreationApproval、requireDualDatabaseStartupApproval、requireDualNativeProbeApproval，均固定拒绝；各阶段另有独立门禁。因此不把上述 JSON、退出码、摘要或继续研发同意转换成执行许可，不绕过现有拒绝。依 §11.8.79，完整镜像原件与全量内置系统 ACL 审计保持延期及未通过；下一阶段可评审一次性有限非生产操作，而非生产镜像批准。

独立审批候选范围（本次为设计评审，未签发许可）：

- 创建：固定 Windows 本机 Docker Desktop、原固定 PG19 AMD64 与上述原生工具候选，重新从原报告及四份证据装配同进程原审核对象，先重新核验本机镜像和空资源名册；只允许本次独占 internal 网络、全新专用数据卷、数据库和工具两个固定停止态容器。不允许已有资源接管、任意名称/ID、可变标签、拉取或重建。
- 数据库引导：仅本次真实创建来源和完整停止态双容器登记，原独立随机凭据租约、固定 PostgreSQL 引导、回环 SCRAM、专用空库及交接；明确引导会创建实验集群、专用空库等必要持久状态，不等于业务十二表初始化或只读数据库操作。不得执行正式业务初始化、业务 DDL/DML、角色授权或连接其他库。
- 工具探针：只允许同次工具容器固定 Node 探针（READY、唯一 FINISH 与 EOF、DONE、实际零退出及独立快照）；原非 root、只读根、无额外能力、固定限额、共享本次数据库网络命名空间且不挂数据库卷/秘密、无宿主端口策略不变，不连接数据库、不传任意命令或启动常驻 Shell。
- 审批与生命周期：三项各自独立确认、范围和当次实际镜像身份绑定；未来候选须在任何秘密及资源创建之前拒绝缺项，并在每阶段按实际完整资源 ID、创建代次、原 runner、镜像对象及阶段登记复核并一次性消费。不得接收调用方布尔值、可注入审批器或先前 CLI 输出作为可信审批凭据，不将测试替身或记录复制当授权。拒绝缺失、重复、错阶段、漂移、跨进程重放及额外输入；失败保留远端现场，独立回收本地附着和凭据，不自动重试、停止或删除。成功也不推定远端数据库退出、后端回收或实际认证通过。后续原生同连接 SCRAM、实时 45 项新增对象预览、十二表初始化、119 条注释、目录/ACL、事务及回收按既定顺序另行评审。

本次仅提交实机证据和下一阶段操作审批设计，不改变业务代码、测试、依赖、锁、Schema、默认 ready 或任何真实门禁。未执行新增文档质量链、真实 Docker 或数据库操作；未逐段重新通读 AI_MISTAKES 全文，故不开始修改代码。已有 199/200 正式质量结果（1 既有平台跳过、0 失败）保持，不要求重复构建、身份专项或已关闭单库实验。PR #308 保持 Draft、Assignee adui-dev，不合并。

#### 2026-12-14 · A9-07c3b2 双容器独立审批及有限实机入口候选

维护者在 §11.8.96 实际镜像身份预检通过后明确同意三项有限非生产操作的范围：创建本次专用独占网络、数据卷和两个固定容器；启动固定 PG19 并执行专用实验空库引导；启动固定 Node 工具探针并核验握手、隔离快照和退出。此为实现及有限实验范围授权，不包含业务十二表初始化、业务 DDL/DML、原生实际数据库连接、检查角色授权、生产部署或风险普遍接受。每次实际入口仍须维护者显式在 Windows 本机独占 Docker Desktop 执行三项确认，不把本段文档或聊天记录当作可重放凭据。

新增 gateway-trust-db-dual-approval.mjs 纯状态机，固定 §11.8.96 已评审的实际 image/target、manifest、config、buildMetadata 摘要及原未准入标志，不接受镜像替换、额外参数、遗漏/重复/乱序确认或其他平台。三项确认作为本次固定 CLI 输入，不接受调用方布尔审批或外部审批器；纯状态机合成对象不能被宿主导入为真实授权。新增 gateway-trust-db-dual-run.mjs，固定入口以原构建回执 STDIN 重新取得原生工具同模块审核对象及原本机 Runner，要求身份导出、原回执复核和临时归档回收通过；固定入口自身与宿主均核对三项参数，且宿主无参真实入口核对实际入口路径、每进程仅一次调用。原 runGatewayTrustDbDualLab 保持无授权拒绝，额外审批参数不生效。

宿主在任何秘密或远端资源创建之前进行固定双镜像与空资源预检、检查本次全部确认；租约前后原预检保留。资源创建前消费本次申请阶段，在真实停止态数据库登记后把私有审批绑定原数据库对象及 Runner，再由原工具创建、数据库引导及探针启动门禁各自消费。核对原镜像、原端口、完整数据库和工具 ID、创建标签（32 位小写十六进制）、真实停止态及交接对象；拒绝复制、阶段重入、端口和身份漂移。数据库交接绑定在原启动函数的附着回收保护内执行；失败不恢复登记，编排结束撤销私有审批，保留原本地附着与租约独立回收及远端保留、不重试、不自动删除语义。无可序列化授权或跨进程续接；新进程重新调用须由维护者重新显式确认且通过空资源预检，失败禁止自行重跑。完整 OCI 层/内容/安全和全量内置系统 ACL 仍按 §11.8.79 延期，不标为通过。

成功报告候选为 GATEWAY_TRUST_DUAL_LAB_PROBE_COMPLETE，limitedNonProductionOperationsConfirmed、resourcesCreated、experimentDatabaseInitialized、databaseAccessed、databaseWritten=true（真实专用空库引导本身有必要写入），resourcesRemoved、businessSchemaWritten、databaseAuthenticated、databaseBackendsReclaimed、remoteRuntimeAfterDetachVerified、reusableSession、runtimeIsolationVerified、layerDigestsVerified、imageContentVerified、imageSecurityVerified、toolImageApproved 及各级准入仍 false。原探针固定 READY/FINISH/EOF/DONE、双运行/退出快照、实际工具退出及本地附着/秘密回收边界不变；不得将本地附着关闭推断为远端 PostgreSQL 已退出或认证成功。固定工具不读取数据库秘密、不连接数据库。后续实际认证、45 项空库预览、十二表与中文注释、目录/ACL、事务及后端回收仍按原路线和独立审批推进。

协作 Linux Node.js 22.16.0 新增独立审批 9/9（285.467611ms、0 失败/取消/跳过），覆盖三项固定参数、五个摘要字段与拒绝标志、顺序、重放、复制、错误端口/创建代次、停止态及交接证据、失效和四种真实 CLI 子进程非法确认。三份新 MJS node --check、两个独立审批 MJS TypeScript 5.8.3 strict checkJs（使用已安装 ts-node 的 Node 声明目录）通过；实际本地 Git Blob 分别 cf164ffe54c136d7c64afd50ba0542d7bf450305、11f6b5d9be16670ba3762ccfd792194c825952e9、3a653a93a495d372517691f79436848d613638ae 与远端候选一致。真实 Linux 完整三确认 CLI 也在导入宿主模块前退出 1；未运行 Windows 正向入口。

从候选 Git Blob 提取原同进程编排及新增宿主接线、三道真实门禁和私有登记函数，用固定合成端口执行 V8 适配 5/5（正向顺序、默认拒绝、复制 Runner、复制交接、漂移）；无真实 Docker、凭据或数据库。四份变更 MJS 移除 ESM 声明、替换 import.meta 的 V8 语法解析通过，不是完整 Node/TS/Vite+ 检查。package JSON 与共享配置精确测试入口及实际入口排除 ready 静态核对通过。新增既有宿主两项拒绝回归尚未在真实 Node 完整仓库执行；正式宿主预计 180 项（169+9+2，保留 1 个既有 Windows Bash 跳过）。AI_MISTAKES 重新取得全文 2540 行、360024 字符并程序扫描全部条目、复核相关 E-015/016、E-169、E-263/265、E-288～293 等，不冒称逐段人工通读。协作缺 Docker、pnpm、vp，Git 直接连接 DNS 失败，未完成正式 Windows/Vite+、中文、共享配置、文档或实际双容器运行；没有新增依赖、锁、Schema、原生工具构建定义变化。原 PR #308 保持 Draft、Assignee adui-dev，不合并。

#### 2026-12-14 · A9-07c3b2 独立审批正式质量通过与双容器引导实机阻塞

维护者 Windows PowerShell 7.6.11 从 f5497a19 快进至 72ce4726，先执行 vp check --fix（746 个受检文件零警告/Lint/类型错误），随后中文文案 782 文件、Vite+ 935 个格式文件及 746 个受检文件零警告错误、共享配置 11 个 TSConfig 消费端、正式宿主 180 项（179 通过、1 个既有 Windows Bash 平台跳过、0 失败/取消/todo，15901.2378ms）、Markdown 114 份及 Git 差异检查通过，增量质量链退出 0；新增独立审批 9 项与既有宿主拒绝 2 项全部通过。维护者推送 cad7d21424ea15e85028040936e3c50aafc64566，远端比较为 72ce4726 的直接后续提交，6 份文件、160 行新增/65 行删除，逐文件核对两份文档表格与四份 MJS 仅排版，未发现执行逻辑或断言变化。正式质量证据对应格式化工作区，未声称格式提交后重复执行整组。

随后维护者使用既有原构建报告 build-report-b2813a6a71b94d908f8fe92de7e31e72.json 与三个固定确认实际执行 db:prisma8:gateway:lab:dual:probe，首次运行返回“可信采集双容器实验失败：可信采集双容器候选失败：数据库引导与交接；保留远端现场，禁止重试或自动删除”，退出码 1。按当前编排源码阶段顺序，前置身份复验、空资源检查、独立审批、凭据租约、网络/卷、数据库停止态创建、工具停止态创建及来源核验已进入后续阶段；但这是依据失败阶段的程序路径判断，未独立获取当前 Docker 目录、实际数据库启动或退出状态，不能宣称集群初始化、运行隔离或工具退出已通过。外层只保留固定“数据库引导与交接”，而 startGatewayTrustDbDualDatabase 内部还有启动前停止态复核、独立数据库审批、引导及凭据/附着、交接态双次快照、原运行审批绑定与回收等拒绝路径；本次无法由日志区分。属于 E-289 已有诊断粒度问题的同类风险；暂不编造真实故障根因或已修复的新错误记录。

下一步先通过现有 createLocalDockerRunner 的固定本机端口，仅执行本次专用项目容器、网络、卷的 ls/inspect 投影；收集两座容器是否存在、状态、启动及退出时间、PID、退出码、OOM、错误字段是否为空、同次创建标签是否一致、工具网络模式与原数据库完整 ID 是否匹配、网络成员及卷引用名册。不读取 Config.Env、日志、原始 State.Error、口令、数据库或业务数据；不使用原单库诊断/停止/退役入口接管双容器现场，不重新生成授权或恢复原进程登记。根据真实现场再定位失败发生在启动之前、启动期间或交接后复核，后续如需增加阶段分类必须独立测试固定脱敏与伪造异常拒绝；若需重新运行或处置远端资源必须另行审批，不自动重试、停止、删除、拉取、重建或执行 SQL。

本批仅记录维护者实机证据、核对远端格式差异及现有失败路径；未修改代码、测试、配置、依赖、锁、Schema 或门禁，未执行新增文档质量检查，也未连接维护者 Docker。原 180 项质量链通过（179 通过、1 跳过），不要求重复执行或重新构建镜像；真实双容器引导专项未通过，原生认证、业务十二表、业务 SQL、生产/计划/数据库写入准入保持未验收及关闭。原 PR #308 保持 Draft、Assignee adui-dev，不合并。

#### 2026-12-14 · A9-07c3b2 双容器保留现场观察与未发布端口兼容候选

维护者 Windows 固定本机只读观察返回 GATEWAY_TRUST_DUAL_RETAINED_OBSERVATION、退出 0；项目容器 2、固定数据库和工具各 1、固定网络及数据卷存在、卷引用 1、工具网络模式匹配。数据库完整 ID 52a3c7ae4673c251e39a6d0435c3afbc296c8f91edbc9973684002581e8ba286，运行态 PID 12449，StartedAt=2026-12-13T23:52:51.472839974Z（北京时间 2026-12-14 07:52:51），FinishedAt 为零值；工具完整 ID 6a1bbfed35dbfb44f6811366c8d0e7359773a805bbf93419a7945097073b175c，created、PID 0、起止时间均零值，从未启动；两座均 OOMKilled=false、Error 为空，工具 NetworkMode 为 container: 加数据库完整 ID。数据库运行态 ExitCode=0 不代表已经正常退出。诊断自身 resourcesCreated/Removed、databaseAccessed/Written、productionAdmitted 全 false，不代表此前实际实验未创建或写入专用集群。已确认固定资源及数据库容器实际启动，工具未启动；未获得进程名称、原引导帧、当次停止态快照、当前端口投影或数据库认证，不宣告实际引导或交接通过。

源码核对发现 E-294：原 registeredSnapshot 允许未发布端口空映射，而 reviewGatewayTrustDualDatabaseTransition 的 stableSnapshot 仍直接比较 container.ports；Moby 上游 daemon/container_operations.go 在端点加入时更新 NetworkSettings.Ports，daemon/network.go getEndpointPortMapInfo 为已声明而未绑定宿主端口记录 nil（核对 master 文件 Blob efa72c13f57d604a53f89a1a6259e68b6496a3d6；上游源码不等于本机确切版本证据）。旧实现对 {} 到 {"5432/tcp":null} 的合法未发布形态在实际 Node 独立探针中明确拒绝；该代码缺陷已复现，但当前现场未提供实际 Ports、原停止态快照或精确失败子阶段，不能认定它是本次真实引导失败的唯一或已证实根因。另确认外层 executeGatewayTrustDualLabCandidate 吞掉 startGatewayTrustDbDualDatabase 固定子阶段，属于 E-289 诊断粒度同类复发。

最小候选：仅在双容器数据库过渡比较中先独立拒绝不属于 null、空对象、固定 5432/tcp:null 的端口投影，再从过渡稳定比较中剔除已核验的 ports 字段；真实绑定、未知端口、空数组、缺失/非法字段均拒绝，原 HostConfig.PortBindings、PublishAllPorts、镜像身份、独占网络、持久卷、工具配置及其余原证据检查不变。宿主增加本模块私有 WeakMap 签发的失败分类，区分创建来源、停止态、审批、固定引导、运行态目录、过渡比较、再次核验、附着/租约、审批交接登记；外层只接受固定子阶段及布尔回收标志，一次读取分类字段，不信任外部异常文本或额外输入，分类失败不影响原本地回收。固定引导内部失败仍须按实际证据区分，未宣称可恢复旧进程记录。所有审批、业务 SQL/十二表、原生认证及生产门禁保持原边界；未新增依赖、锁、Schema、真实命令或清理入口。

协作 Node v22.16.0 实际恢复候选 runtime 文件并校验 Git Blob 79f7d4cf8ed96dab2d5a7fa69fe1901f3ef8f47a；由候选逆向恢复原文件并重算原 Blob 92c50394466b2b65b41c7f6a95a852724cfa4f28 一致。真实 Node 独立探针 4/4（84.571156ms、0 失败/跳过）：旧拒绝及新兼容、九种无发布组合、七种非法端口形态、宿主绑定及其他身份负例；候选 runtime 的 node --check 与 TypeScript 5.8.3 strict checkJs 使用既有 Node 声明通过。完整候选 runtime cases 本地压缩传输一次出现无效距离，未写入错误文件，不冒称正式 Node 12/12；E-171/E-272 同类验证边界保留。基于最终候选 Git Blob 的 V8 适配完整 runtime 12/12、lab 10/10（合计 22/22，Node 断言/深比较/克隆采用局部替身）；提取实际宿主函数与固定合成端口，九类子阶段含独立租约失败、回收失败及成功路径 12/12，拒绝复制异常；宿主与资源测试文件适配语法解析通过，不等于真实完整宿主 ESM、TS、Vite+ 或 Docker 验收。新增正式测试 5 项（运行态 3、编排 2），既有宿主一项增加真实分类对象及伪造异常断言；预计正式宿主 185 项（旧 180+5，保留 1 个既有平台跳过）。本轮重新取得 AI_MISTAKES 全文 2540 行、360024 字符，筛查相关 E-169、E-171、E-272、E-288～293，未逐段人工通读。Git 直连 DNS 失败，协作无 Docker/pnpm/vp，未执行完整正式 Vite+、中文、共享配置、文档、实际实验或真实现场读取。

下一步只读收集当次数据库完整 ID 的当前 NetworkSettings.Ports、HostConfig.PortBindings、Config.ExposedPorts、PublishAllPorts，并以 Docker top 的 pid/comm 投影观察原 PID 当前是否已为 postgres，核对当前两座容器的创建标签和固定网络名册；不打印环境、命令参数、日志、口令或业务数据，不执行 docker exec/SQL。即使当前为固定未发布映射及 postgres，也不能恢复已丢失的启动前快照/原附着/秘密租约或追认本次成功。当前专用资源保留；若需再次实际运行，先由维护者独立批准双容器停止及专用数据卷可丢弃，评审精确退役，不调用旧单库处置入口、不自动清理或重试。继续原 PR #308 Draft，Assignee adui-dev，不合并。

#### 2026-12-14 · A9-07c3b2 PostgreSQL 主进程与未发布端口实机证据、双容器退役评审

维护者 Windows 第二次固定只读观察返回 GATEWAY_TRUST_DUAL_HANDOFF_OBSERVATION，退出码 0。数据库 running、PID 12449，Docker top 的 pid/comm 投影确认同一 PID 主进程为 postgres；NetworkSettings.Ports={"5432/tcp":null}，HostConfig.PortBindings={}，Config.ExposedPorts={"5432/tcp":{}}，PublishAllPorts=false。原生工具仍为 created、Ports={}、PortBindings={}；同次创建标签及工具共享数据库网络模式配置匹配。本次观察 databaseAccessed、databaseWritten、resourcesModified、productionAdmitted 均 false。结合 §11.8.98～99 的真实失败和首次只读报告，确认 PostgreSQL 主进程已切换、工具未启动、无宿主端口发布；固定引导源码表明到达引导末段，不等于原附着已收到交接帧、数据库就绪或认证成功。

当前本机运行态端口形态与 E-294 已复现的未发布映射一致，支持 5188a418 的限定兼容修正；原失败时的停止态原快照及具体子阶段未保存，仍不能认定唯一根因或关闭真实回归。原执行进程已经结束，不能从只读结果恢复原附着、秘密租约及私有审批登记；不再重复同类诊断，不启动保留工具或接管已初始化集群。

现有 readRetainedRetirementSnapshot 与 observeGatewayTrustDbStoppedLab 明确要求工具名册为空，旧单库停止/退役不能直接处理当前双容器，禁止通过剥离检查绕过。下一步仅评审本次数据库完整 ID 52a3c7ae4673c251e39a6d0435c3afbc296c8f91edbc9973684002581e8ba286、工具完整 ID 6a1bbfed35dbfb44f6811366c8d0e7359773a805bbf93419a7945097073b175c、专用网络 adui-scada-gateway-trust-net 和专用卷 adui-scada-gateway-trust-data；网络模式记录 e9a26f58e47107c3c08b33a218849821c2d4b0c354de40f2d0cc9d24a9c1ea1e 尚须独立核验为实际网络 ID。停止候选应重新绑定原工具构建证据、两份镜像、两容器完整 ID、实际网络、创建标签、卷创建时刻、数据库启动代次、工具从未启动、资源名册与独占性，形成停止摘要。维护者确认后仅单次快速关闭信号与等待零退出，核验同代次、工具未启动及资源仍保留。退役另形成独立新鲜摘要，须另行明确批准专用卷永久丢弃；按从未启动工具、已退出数据库、专用卷、专用网络顺序非强制删除，每一步核验剩余资源，最终确认仅本次资源缺失且两镜像与原构建证据保留。任何漂移、外部引用、非零退出、超时或结果未知均停止，不自动重试、追加信号、强制删除、删除镜像或清理其他资源。以上为拟评审边界，非已实现入口或实际许可。

本轮只同步实机日志与处置评审，不修改代码、测试、依赖、锁、Schema、门禁或实际 Docker 资源，未执行新增文档检查。维护者尚未明确批准停止及永久删除本次专用数据卷；不得以只读日志或继续研发授权替代。正式 185 项预计回归及 Vite+ 等集中质量验收仍待执行；后续停止、退役与重跑必须各自明确确认。原 PR #308 保持 Draft，Assignee adui-dev，不合并、不重复构建、不访问业务数据库。

#### 2026-12-14 · A9-07c3b2 双容器独立停止与退役纯证据核心

维护者已批准本次双容器停止与专用数据卷永久丢弃的研发范围，实际停止与永久删除仍须分别取得新鲜摘要及明确确认。新增纯证据校验模块 `scripts/gateway-trust-db-dual-retirement.mjs` 与原生 Node 测试：独立停止/退役 SHA-256 审批摘要、数据库主进程与原启动代次、零退出、工具从未启动、固定名册及稳定身份、原构建报告/元数据摘要绑定；四阶段剩余资源按工具、数据库、卷、网络顺序单次消费，差异即关闭。纯投影不能认证真实宿主，不恢复丢失的会话或审批登记。未接入 Docker 停止或删除入口，原单库处置保持不变。

协作 Linux Node.js 22.16.0 重新执行两份 MJS node --check、实际 `node --test scripts/gateway-trust-db-dual-retirement.cases.mjs` 12/12（91.023033ms，零失败、取消、跳过）、TypeScript 5.8.3 strict checkJs，全部通过；实际本地及远端 Git Blob 分别为 f390eda3792b4acc43b3a8c572204a30b83155e6、4b87982d37ec18178a67ee04c88197f6e2c343a6。已将该组并入原 test:gateway:trust:host，保持 ready 字符串不变，同步共享配置精确断言并静态核对 JSON/命令。集中预计 197 项（原 185+12，保留 1 个既有平台跳过），仅本轮实际 12 项，不冒称全量已通过。协作环境 GitHub Git 直连 DNS 失败、缺 Docker/pnpm/vp，未执行正式 Windows、Vite+、全仓配置/中文/文档或真实 Docker/数据库。错误复盘当前父提交全文已重新获取并检索相关条目，本轮只交付上一轮已编写并实测的两份候选原件及必要配置/文档接线，未逐段重新通读全文或开始新宿主副作用实现。

下一步复用既有固定镜像与原构建回执验证、真实宿主目录及独占性核验，独立绑定实际保留的两容器及专用网络卷；分别设计只读停止计划、单次 SIGINT/等待零退出、只读退役计划与四步非强制删除入口。实际资源、镜像、原报告及所有业务/生产准入不变。PR #308 保持 Draft、Assignee adui-dev，不合并。

#### 2026-12-14 · A9-07c3b2 双容器独立停止与精确退役宿主接线候选

完成本次 §11.8.100 已取证保留双容器的独立停止与精确退役候选接线。仅固定 Windows 本机 Docker Desktop，数据库/工具完整 ID、原启动时刻和 PID 固定，网络 ID 取此前观察的网络模式标识 e9a26f58…，必须重新核验为实际精确网络 ID，若不同即拒绝，不自动更换。复用原固定 PostgreSQL 平台镜像、原工具构建回执和 OCI 元数据身份导出、独占卷与 internal 网络、容器生命周期/启动/挂载核验，工具必须从未启动；共享已评审工具镜像五项摘要约束，不恢复原进程登记或改变创建/启动审批。原构建报告以独立保留的原始 JSON 标准输入读取，每次计划及执行均重新绑定其 SHA-256，复用已有镜像，不重建、不拉取；身份导出会使用临时镜像归档并要求回收，不代表完整层或内容安全审核。

四个入口均不进入 ready：`db:prisma8:gateway:lab:dual:stop:plan`、`db:prisma8:gateway:lab:dual:stop`、`db:prisma8:gateway:lab:dual:retire:plan`、`db:prisma8:gateway:lab:dual:retire`。停止计划只读，实际停止必须使用 `--confirm-stop-retained-dual-lab` 和当次停止 SHA-256；只发送一次 SIGINT 并等待零退出，复核同启动代次和工具/卷/网络保留，PostgreSQL 可能正常持久化内部状态。退出后的退役计划另行只读生成摘要，实际退役必须使用 `--confirm-delete-disposable-retained-dual-lab` 及新的退役 SHA-256。按未启动工具、已退出数据库、专用卷、专用网络顺序非强制删除，每一步前后双次重新读取并比较实际资源、两份镜像、创建标签及原报告。其他容器只读取有限的网络/共享命名空间/卷来源/链接引用字段和实际名册，最多 128 个容器；拒绝未知、外部引用及未确认结果，不读取其他项目环境、命令或业务内容，不改其他资源。每个固定命令 30 秒预算，失败无自动重试、追加信号或补偿删除；重复读取不能抵御外部并发替换，维护者须独占 Docker。原单库入口保持原有门禁。

本轮协作 Linux Node 22.16.0 实际联合两组 23/23（89.932294ms，原证据 12、新编排 11，零失败、取消、跳过）；两组四份 MJS 语法检查、TypeScript 5.8.3 strict checkJs 通过。编排与测试实测 Blob 9644c57d9014be1df8ba1198e0db3b4f0b01da55、577d158ff00a7821227969a57e3341cc92a61d79。首轮 21/23 及类型失败见 E-295。实际候选宿主和原资源/工具审核源码、原夹具的 V8 适配新增五项 5/5（使用 Node 断言、摘要、Buffer、随机数和 Docker 替身，非完整 Node ESM）。实际恢复 CLI 与拆分镜像身份审批模块，Git Blob 7aa02e7f7b65bf10ddc9b5cb27ff0fb39854a0d9、1bcb070bbce5e21447fa96ae3cf2cbe3799a025b 字节一致，node --check 通过，审批模块局部 strict checkJs 通过；实际 Node 子进程三个拒绝探针（缺失确认、额外参数、Linux 正确计划）全部退出 1、无 stdout、固定脱敏诊断，未加载真实 Docker。新增宿主测试另含一个正式真实 CLI 子进程用例，Windows 正确参数空原报告须到达读取阶段，未在 Windows 实际运行。六份候选 MJS 的 ESM 剥离 V8 语法解析通过，新增五项适配测试字节与最终文件一致，package/共享配置精确入口静态核对通过。新增正式测试 17 项（11 编排、5 宿主、1 CLI），集中预计 214 项（原 197+17，保留 1 个既有平台跳过），不把各类替身、旧实测或三个子进程探针累加为正式专项通过。错误复盘当前父提交 2552 行已重新完整获取、程序化扫描并核对相关 E-169/E-171/E-187/E-199/E-204/E-222/E-235/E-258/E-265/E-272/E-288～294，未逐段人工重读。协作环境无法直接 Git 拉取全仓，缺 Docker/pnpm/Vite+；完整 Windows ESM、Vite+、共享配置、中文、文档、真实原回执、实际停止及退役均待验收。

维护者的此前批准仅覆盖研发范围与专用数据卷可丢弃；未执行真实停止、删除、启动、镜像导出、数据库查询或写入，未改根 .env、镜像、原构建报告、生产库、其他 Docker 项目、依赖、锁、Schema 或真实生产准入。先集中完成正式质量链（格式化后再中文检查、宿主专项、Vite+ 零警告、共享配置及文档），再取得只读停止计划并单独确认；实际停止和实际永久退役分开审批，成功退役后才进入修正后的双容器实验及原生 SCRAM。E-294 实际回归尚未关闭，PR #308 保持 Draft、Assignee adui-dev、不合并。

#### 2026-12-14 · A9-07c3b2 双容器独立停止与精确退役正式质量验收通过

维护者 Windows 于 2026-12-14 从 cad7d214 快进至 3221ba40 后，执行 vp check --fix、完整 test:gateway:trust:host、config:check、messages:check、vp check、docs:check 与 git diff --check，增量质量链完成。实际宿主专项 214 项：213 通过、0 失败、0 取消、1 个既有 Windows Bash 平台跳过、0 todo（15875.896ms）；双容器独立退役证据、11 项编排、5 项宿主替身及真实 CLI 拒绝回归均通过，E-294 固定未发布端口及宿主子阶段候选的正式回归也通过。共享配置 11 个 TSConfig 消费端、中文文案 787 个自有文件、Vite+ 940 个格式文件和 751 个受检文件零警告/Lint/类型错误、Markdown 114 份、Git 差异检查通过。维护者提交并推送 f3d5633738a90dc25be0d809945dd784f609e742（8 个文件、673 新增/180 删除）；已回读远端 PR HEAD、父阶段差异，逐个补丁核对并在忽略空白及尾随逗号后比较差异，未发现逻辑或断言变化。E-295 的正式代码质量阻塞关闭；E-294 的真实交接复验仍待完成。不重复已通过的质量链或原镜像构建。

下一步依 §11.8.102 仅将独立保留的原始构建报告以原有标准输入方式传给 `pnpm run db:prisma8:gateway:lab:dual:stop:plan`，不改报告、不重新选择镜像。该入口会重新审核原回执、导出固定本地原生镜像的临时归档并回收，复核原两容器、原数据库启动时刻和 PID、实际网络 ID、专用卷及外部引用，成功应输出 GATEWAY_TRUST_DUAL_RETAINED_STOP_PLAN、stopFingerprint（64 位十六进制）、diagnosticOnly=true、resourcesRetained=true，且数据库访问/写入、资源创建/删除及全部准入仍为 false。失败或身份不符保留现场，不自动重试或变更固定身份。只有实际计划成功并取得维护者对该摘要的独立停止确认后才允许单次 SIGINT 和等待零退出；永久退役须在停止成功后另行生成摘要和确认。不启动保留工具，不执行 SQL，不操作主开发环境、其他容器/卷/网络、镜像及根 .env。

本次仅同步正式验收记录和只读停止计划边界，不修改代码、测试、依赖、锁、Schema、准入门禁；未执行新文档的本机检查、真实停止计划、停止或永久退役、重新实验或原生 SCRAM。PR #308 保持 Draft，Assignee adui-dev，不合并。

#### 2026-12-14 · A9-07c3b2 双容器真实只读停止计划通过

维护者 Windows 于 2026-12-14 使用独立原构建报告 `.artifacts/gateway-trust-native-tool/build-report-b2813a6a71b94d908f8fe92de7e31e72.json` 经原标准输入方式执行 `pnpm run db:prisma8:gateway:lab:dual:stop:plan`，实际返回 GATEWAY_TRUST_DUAL_RETAINED_STOP_PLAN、diagnosticOnly=true、resourcesRetained=true、退出码 0。原数据库完整 ID 52a3c7ae4673c251e39a6d0435c3afbc296c8f91edbc9973684002581e8ba286、工具完整 ID 6a1bbfed35dbfb44f6811366c8d0e7359773a805bbf93419a7945097073b175c、实际网络 ID e9a26f58e47107c3c08b33a218849821c2d4b0c354de40f2d0cc9d24a9c1ea1e、专用卷 adui-scada-gateway-trust-data、创建标签 991503c5f2d2a014b44f38a665b6c3d1、数据库原启动时刻 2026-12-13T23:52:51.472839974Z。数据库镜像 sha256:3fb624f672a1cb628d0bdc0f533cffad31345421eedf16ab1f85ed1ea0d07d2e，工具镜像 sha256:09e3758be961e89b9109b7fcceffc62ff47b871db8fb7130fff4da0f5532429e，原构建元数据 sha256:4aafb9c060c0a3ca5f7f317c5cacb721dda40da9e6b031db5c269dfe75761f60，原构建报告输入字节摘要 sha256:95cb540c79ee34ff43128b5d9d390fce9db9dbeb7b4bcc0a73e6e2ddc502611f。依据已验收入口的固定检查，实际网络 ID 不确定项已消除，数据库主进程、工具从未启动、原回执、专用资源与外部引用双次核验通过。报告 databaseAccessed、databaseWritten、resourcesCreated、resourcesRemoved、clusterIdentityVerified、databaseAuthenticated、recordRecreated、reusableSession、startupAdmitted、databaseAdmissionPassed、planAdmitted、databaseWriteAdmitted、productionAdmitted 均为 false。

维护者提交以上计划日志并同意继续本次独立停止。停止审批摘要 deb1d28ad5e07f943faa3b80831bec99c3f07c2df023d0f3e79d9e071cc72581；下一步由维护者在同一独占 Windows Docker 环境、使用同一原报告输入执行 `pnpm run db:prisma8:gateway:lab:dual:stop --confirm-stop-retained-dual-lab deb1d28ad5e07f943faa3b80831bec99c3f07c2df023d0f3e79d9e071cc72581`。执行前重新核验原回执、全部资源及摘要，不匹配即拒绝；仅向固定数据库发送一次 SIGINT、等待零退出并复核原启动代次和全部保留资源。PostgreSQL 正常关闭可能持久化内部状态，不执行 SQL 或业务数据写入。成功预期 GATEWAY_TRUST_DUAL_RETAINED_LAB_STOPPED、containerStopped=true、containerExitCode=0、toolNeverStarted=true、postgresMayFlushData=true、resourcesRetained=true、resourcesRemoved=false，全部准入仍为 false。失败禁止重试、追加信号或自动清理。退役另行生成新摘要、独立确认，禁止复用停止摘要。

本次只登记维护者实际计划日志、核对当前远端固定入口及提供下一步本机命令；未执行真实停止、永久退役、工具启动、SQL、镜像构建或重新实验。未修改代码、测试、依赖、锁、Schema、主开发环境、其他 Docker 资源、镜像、原报告及根 .env。新增文档尚未执行本机文档检查；E-294 实际交接与 SCRAM 仍待验收。PR #308 保持 Draft、Assignee adui-dev，不合并。

#### 2026-12-14 · A9-07c3b2 双容器真实停止及独立永久退役计划通过

维护者 Windows 先使用原报告和 §11.8.104 停止摘要实际执行独立停止，返回 GATEWAY_TRUST_DUAL_RETAINED_LAB_STOPPED、containerStopped=true、containerExitCode=0、toolNeverStarted=true、postgresMayFlushData=true、resourcesRetained=true、resourcesRemoved=false，退出码 0。随后以同一原构建报告 `.artifacts/gateway-trust-native-tool/build-report-b2813a6a71b94d908f8fe92de7e31e72.json` 经标准输入执行 `pnpm run db:prisma8:gateway:lab:dual:retire:plan`，实际返回 GATEWAY_TRUST_DUAL_RETAINED_RETIREMENT_PLAN、diagnosticOnly=true、resourcesRetained=true、resourcesRemoved=false，退出码 0。两次报告的原两容器、实际网络、卷、创建标签、数据库启动时刻、两镜像及原构建证据摘要均与上一节一致，完整证据见 ADR-0080 §§11.8.105～106。两次报告 databaseAccessed、databaseWritten、resourcesCreated、resourcesRemoved、clusterIdentityVerified、databaseAuthenticated、recordRecreated、reusableSession、startupAdmitted、databaseAdmissionPassed、planAdmitted、databaseWriteAdmitted、productionAdmitted 均 false。真实停止及只读计划专项通过，不等于实际资源删除或业务准入。

新独立退役摘要 dd3c7c95628e1412c6b2ad49057f58adacbaae26fda48ad4160af4b7eed6de60。维护者已提交计划结果并同意继续，结合此前批准本次专用实验卷可丢弃的范围，在同一独占 Windows Docker 环境，以原报告标准输入执行 `pnpm run db:prisma8:gateway:lab:dual:retire --confirm-delete-disposable-retained-dual-lab dd3c7c95628e1412c6b2ad49057f58adacbaae26fda48ad4160af4b7eed6de60`。仅按未启动工具、零退出数据库、专用卷、专用网络顺序非强制删除，各步前后双次核验；成功预期 GATEWAY_TRUST_DUAL_RETAINED_LAB_REMOVED、resourcesRemoved=true、resourcesAbsent=true、toolRemoved=true、databaseRemoved=true、volumeRemoved=true、networkRemoved=true、imagesRetained=true、originalBuildEvidenceRetained=true、dataVolumeContentVerified=false、退出码 0，数据库访问/写入、资源创建及准入仍 false。任一失败保留剩余现场，不重试、不强制删除、不补偿清理。永久删除仅限 adui-scada-gateway-trust-data；两镜像、原构建证据、主开发环境、其他 Docker 项目及根 .env 不在处置范围。

本轮仅文档取证与后续边界，未实际执行永久退役、重新实验、数据库连接、写入或工具启动；未修改代码、测试、依赖、锁、Schema 或门禁。新增文档本机检查待执行，E-294 实际交接与原生 SCRAM 待独立复验。原 PR #308 保持 Draft、Assignee adui-dev，不合并。

#### 2026-12-14 · A9-07c3b2 双容器真实永久退役通过

维护者 Windows 使用 §11.8.106 原构建报告和新退役摘要执行固定 `pnpm run db:prisma8:gateway:lab:dual:retire --confirm-delete-disposable-retained-dual-lab` 入口并传入该摘要，实际返回 GATEWAY_TRUST_DUAL_RETAINED_LAB_REMOVED、resourcesRemoved=true、resourcesAbsent=true、toolRemoved=true、databaseRemoved=true、volumeRemoved=true、networkRemoved=true、imagesRetained=true、originalBuildEvidenceRetained=true、dataVolumeContentVerified=false、退出码 0。原两容器、网络、卷、创建标签、启动时刻、两镜像及原构建证据摘要与前一阶段逐项一致；完整边界见 ADR-0080 §11.8.107。报告数据库访问/写入、资源创建、集群身份及认证、会话恢复和全部准入仍 false。旧现场四阶段真实退役专项关闭，不重复清理或重建镜像，不声称卷内容已验证或备份。

维护者提交成功日志并同意继续修正后的有限双容器实验。使用原报告 `.artifacts/gateway-trust-native-tool/build-report-b2813a6a71b94d908f8fe92de7e31e72.json` 的标准输入，执行 `pnpm run db:prisma8:gateway:lab:dual:probe --confirm-create-gateway-trust-dual-resources --confirm-bootstrap-gateway-trust-dual-database --confirm-start-gateway-trust-dual-probe`。固定 Windows 入口重新同进程审核原回执、两镜像与空资源，重新消费三项确认；仅创建全新独占资源、引导 PG19 专用实验空库并运行固定 Node 探针。成功预期 GATEWAY_TRUST_DUAL_LAB_PROBE_COMPLETE、databaseBootstrapHandoff、toolCreationVerified、toolProbeCompleted、toolExitSnapshotMatched、databaseLocalAttachmentClosed、hostSecretLeaseReleased、resourcesCreated、experimentDatabaseInitialized、databaseAccessed、databaseWritten=true、退出码 0；实验引导会持久化必要状态。resourcesRemoved、businessSchemaWritten、databaseAuthenticated、databaseBackendsReclaimed、remoteRuntimeAfterDetachVerified、reusableSession、runtimeIsolationVerified 及全部准入仍 false。失败保留新现场，不重试、停止或自动删除；不得初始化业务十二表、执行业务 DDL/DML、授予检查角色权限或操作其他 Docker 项目、主开发环境、根 .env。

本轮仅登记实际退役结果及现有入口范围，未执行新的 Docker 实验或认证，未修改代码、测试、依赖、锁、Schema、门禁或路线。新增文档本机检查待集中执行，E-294 实际交接复验及原生 SCRAM 尚未完成。PR #308 保持 Draft、Assignee adui-dev，不合并。

#### 2026-12-14 · A9-07c3b2 修正双容器数据库交接回归通过及工具探针阻塞

维护者 Windows 实际再次执行 §11.8.107 的原报告与三项固定确认，返回“可信采集双容器候选失败：固定工具探针及退出核验；保留远端现场，禁止重试或自动删除”，退出码 1。依据远端 59095375036380f54c903ff0a6195b2aa0d7f7e1 的严格串行编排，该阶段位于数据库引导、启动前后过渡比较和交接态复核全部通过之后，E-294 数据库交接实际回归通过；整体实验未通过，工具启动、握手、退出、实际认证及后端回收仍未知。E-296 已核实工具子阶段遮蔽，并发现完整 inspect 比较未处理 Docker 共享网络合法派生字段的具体风险；尚不能证明本次唯一根因。

按 ADR-0080 §11.8.108，仅复用现有固定本机 Docker Runner 一次性读取新现场项目名册、两容器身份及生命周期、专用网络和卷、未发布端口及共享网络五项继承字段关系（只输出布尔值，不输出原路径/主机名）；不读取环境、命令、日志、秘密或卷内容，不执行 SQL 或 docker exec。依据实际观察定向修正，不将当前目录快照视为原进程握手或可复用审批。新现场原样保留，不执行旧固定 ID 退役入口、重跑、停止、删除或重建镜像；下一次真实操作另行确认。

本轮仅文档及源码核对，未访问 Docker、修改代码或执行测试；新增文档本机检查待集中执行。原生 SCRAM、业务十二表、事务及生产准入尚未验收，PR #308 保持 Draft、Assignee adui-dev，不合并。

#### 2026-12-14 · A9-07c3b2 E-296 新现场实测及定向修正候选

维护者 Windows Engine 29.10.1 实际只读观察 GATEWAY_TRUST_DUAL_NATIVE_PROBE_OBSERVATION，退出 0；新数据库 running、PID 84752，工具 exited、ExitCode=1、实际生命周期 2600ms，两者无 OOM、State.Error、重启或宿主端口发布。五项共享网络派生字段精确匹配数据库，Domainname 均为空，创建代次及专用网络和卷一致。完整新 ID、起止时刻及处置边界见 ADR-0080 §11.8.109。支持共享网络过渡拒绝优先假设，不支持工具自身 15 秒超时为直接原因，不追认未留档的具体失败子阶段或握手。

新增五项派生字段同数据库 ID/启动代次/固定网络模式绑定及严格过渡比较；宿主在启动前、双运行和退出三个阶段分别两次有限查询同一数据库投影；仅允许创建态空字段、默认自身主机名或精确继承，运行及退出态必须精确继承，其他隔离与身份不变。工具及宿主私有 WeakMap 签发固定阶段及独立回收诊断，外层白名单验证并拒绝伪造；不放宽时限。实际 Node 30/30（生命周期 8、固定探针 10、编排 12，零失败/跳过），七份语法、六份 strict checkJs 通过，Blob 逐份一致；旧 Blob 逆向恢复及合成旧拒绝/新接受通过。宿主源码 V8 语法及合成端口适配 5/5 不等于完整 Node ESM 或 Docker。新增 5 项，正式宿主预计 219 项（含原 1 个平台跳过）；Windows、Vite+、中文、共享配置、文档待集中验收。

新工具曾启动且非零退出，旧退役脚本只允许原固定 ID 及从未启动工具，不能用于本代；当前不重跑、不诊断、不启动、不停止、不删除、不重建。待维护者明确批准本代专用实验卷可丢弃，再设计新固定身份和退出证据的独立处置，实际停止与删除分别审批。原生 SCRAM、业务初始化及生产准入保持未验收/拒绝。无依赖、锁、Schema、路线或镜像变化，原 PR #308 保持 Draft、Assignee adui-dev，不合并。

#### 2026-12-14 · A9-07c3b2 E-297 质量修正及本代失败探针精确退役候选

维护者 Windows 在 12ec5292 格式化工作区正式宿主 218/219（1 既有 Bash 平台跳过，0 失败/取消，15976.4135ms），E-296 新五项通过；共享配置 11、中文 787、格式 940、文档 114、Git 差异检查及最终退出 0。两次 Vite+ 仍报告 751 个受检文件零错误、1 条 typescript(no-misused-spread) 警告，原 native-probe.cases.mjs:233:61 展开 Error 类实例；维护者格式提交 1b3250c16cc8d65d8a5057b7d0fd31718d0baadd 两份 MJS 仅排版。E-297 最小替换为明确普通对象 { message: error.message }，保留伪造错误拒绝，不改变错误分类及规则；零警告门禁尚待复验。

维护者已在明确询问后同意本代专用实验卷可永久丢弃，实际停止及删除仍须各自独立确认。依 ADR-0080 §11.8.110，固定新完整两容器和网络 ID、创建代次 9f3d86cade2754b9f4718a2f03d0fcc6、卷创建时刻、数据库 PID 与启动代次、工具实际起止及退出 1、原报告字节摘要。新失败工具专属处置审核保持原配置、镜像、引用及隔离限制，新增五项共享网络来源精确匹配；旧未启动工具退役与正常探针零退出门禁不变。新增独立用途摘要与 --confirm-stop-retained-failed-probe-lab、--confirm-delete-disposable-retained-failed-probe-lab；四个 db:prisma8:gateway:lab:dual:failed:* 固定脚本不允许任意 ID 或跨用途确认。正式质量通过后仅使用原报告标准输入运行 db:prisma8:gateway:lab:dual:failed:stop:plan；期望 GATEWAY_TRUST_DUAL_RETAINED_STOP_PLAN、toolDisposition=FAILED_PROBE_EXITED、toolNeverStarted=false、toolExitCode=1、diagnosticOnly=true、resourcesRetained=true、resourcesRemoved=false 及新 stopFingerprint。实际停止和永久退役分别另行审批，保持单次快速关闭、零退出、四阶段非强制删除及前后双读；不得扩大范围、重试、接管或自动清理。

协作实际 Node 22.16.0 生命周期 9/9、固定探针 10/10，共 19/19（1420.001911ms），四候选 Git Blob 一致、五份语法和四份 strict checkJs 通过；实际候选纯证据与编排 V8 适配 14/14、13/13（纯 JS SHA-256、深比较/克隆/断言替身），新宿主读取器合成端口适配 10/10，十一份候选 MJS 适配语法、package.json 解析通过。新增八项正式测试，集中预计 227 项（1 既有平台跳过）。完整 Windows Node 宿主、Vite+ 零警告、中文、共享配置、文档及真实 Docker 尚待验收。当前未实际执行停止、删除、重新实验、SQL、原生 SCRAM 或生产准入，不改变依赖、锁、Schema、原工具镜像、研发路线或原构建证据；PR #308 保持 Draft、Assignee adui-dev，不合并。

#### 2026-12-14 · A9-07c3b2 E-297 验收关闭及本代只读停止计划通过

维护者 Windows 从 1b3250c1 快进至 5fcf2ea5 后执行集中质量验收：宿主 227 项，226 通过、1 个既有 Bash 平台跳过、0 失败/取消（16009.5079ms），本代新增八项均通过；共享配置 11 个 TSConfig 消费端、中文文案 787 个文件、Vite+ 940 个格式文件和 751 个受检文件零警告/Lint/类型错误、114 份 Markdown 及 Git 差异检查通过，集中退出码 0。维护者随后推送格式提交 cc257da4c9f4e99c938b269825178e0a5f1123b7，实际父提交为 5fcf2ea574d69dd9ee9a61226060ef9a792f8d63，七份 MJS 差异经审阅仅排版，未发现逻辑、参数或断言变化。E-297 按本次 Windows 零警告及宿主回归关闭；E-296 的实际修正后双容器探针尚未复验。

维护者在 cc257da4 推送后使用原构建报告标准输入执行 `pnpm run db:prisma8:gateway:lab:dual:failed:stop:plan`，实际返回 GATEWAY_TRUST_DUAL_RETAINED_STOP_PLAN、退出码 0。报告数据库、工具、网络完整 ID、创建标签 9f3d86cade2754b9f4718a2f03d0fcc6、卷名、数据库启动时刻及工具起止时刻均与 §11.8.110 本代固定身份一致；toolDisposition=FAILED_PROBE_EXITED、toolNeverStarted=false、toolExitCode=1、diagnosticOnly=true、resourcesRetained=true、resourcesRemoved=false。原报告摘要 sha256:95cb540c79ee34ff43128b5d9d390fce9db9dbeb7b4bcc0a73e6e2ddc502611f 一致；实际 stopFingerprint 为 13705df5c2209d400560a2ec5b3056dc52f991f493df1daf5bf15e764ea32bfb。数据库访问、写入、资源创建、集群身份、认证、原登记恢复、可复用会话及全部准入标志均 false。此摘要仅绑定本次停止用途及已观察现场，不是永久删除审批或可恢复的会话。

下一步沿用现有固定入口 `pnpm run db:prisma8:gateway:lab:dual:failed:stop --confirm-stop-retained-failed-probe-lab`，其后须附上上述实际停止摘要，并通过原构建报告标准输入；维护者独占本机 Docker 且显式执行确认。入口重新读取并比对当前完整身份和摘要，仅在一致时向固定数据库发送一次 SIGINT、等待零退出并复核同代次及全部保留资源；预期 GATEWAY_TRUST_DUAL_RETAINED_LAB_STOPPED、containerStopped=true、containerExitCode=0、toolExitCode=1、postgresMayFlushData=true、resourcesRetained=true、resourcesRemoved=false、退出码 0。PostgreSQL 正常停止可能刷盘，不应将 databaseWritten=false 解释为物理零写入。停止成功并取得实际结果后，才生成独立只读永久退役计划；实际删除必须另行审核新摘要及独立确认。任一失败或漂移保留现场，不重试、不追加信号、不强制删除、不重建或接管。

本轮仅按维护者提交的日志和远端实际差异补录文档，未访问本机 Docker、执行停止/删除、SQL、认证或重新实验；未修改代码、依赖、锁、Schema、镜像、审批入口或路线。新文档的正式 Vite+ 与 docs:check 待维护者复验，不重复已通过的 227 项宿主回归。PR #308 保持 Draft、Assignee adui-dev，不合并；原生 SCRAM、业务十二表、完整目录 ACL 与生产准入仍未验收。

#### 2026-12-14 · A9-07c3b2 本代失败探针真实正常停止及永久退役计划

维护者 Windows 快进至 03998db22935faf859145e8898e13e17db3588a5，实际 Vite+ 940 个格式文件、751 个受检文件零警告/Lint/类型错误、114 份 Markdown 和 Git 差异检查通过。上一批六份文档的增量质量验收完成，沿用 cc257da4 的宿主 226/227（1 既有平台跳过），不重复已通过的宿主回归。

使用原构建报告标准输入及 §11.8.111 独立停止确认摘要 13705df5c2209d400560a2ec5b3056dc52f991f493df1daf5bf15e764ea32bfb，维护者实际执行本代失败探针停止入口，返回 GATEWAY_TRUST_DUAL_RETAINED_LAB_STOPPED、containerStopped=true、containerExitCode=0、toolDisposition=FAILED_PROBE_EXITED、toolNeverStarted=false、toolExitCode=1、postgresMayFlushData=true、resourcesRetained=true、resourcesRemoved=false，退出码 0。数据库完整 ID c28f760b98b2270fd4ae7bdd24a3c3e0784841838d39135599a34dcf9b1e63a1、工具完整 ID cf04ad81f7804423e297816d7312ab22ac1723bedf3d57a6ec00c24b8dcd7ceb、网络完整 ID aad85fe56e1d55096e19ee31f7d05ae03f775167f39662f06b0017c6cfcde43d、卷 adui-scada-gateway-trust-data、创建标签 9f3d86cade2754b9f4718a2f03d0fcc6、数据库原启动及工具原起止时刻、两镜像和两构建摘要与先前计划一致。本代正常停止专项按真实报告关闭，正常关闭允许必要刷盘，不证明底层物理零写入。

停止后，维护者实际执行 `pnpm run db:prisma8:gateway:lab:dual:failed:retire:plan`，返回 GATEWAY_TRUST_DUAL_RETAINED_RETIREMENT_PLAN、diagnosticOnly=true、resourcesRetained=true、resourcesRemoved=false、toolExitCode=1、退出码 0。新 retirementFingerprint 为 6af9903cb10bfcd14001265b84394a23b63920b6742186c85aeefe02e27780ef，与停止用途摘要不同。两次报告完整身份、原启动代次、工具起止时间及四项镜像/构建摘要逐项一致，原报告字节摘要仍为 sha256:95cb540c79ee34ff43128b5d9d390fce9db9dbeb7b4bcc0a73e6e2ddc502611f。数据库访问/写入、资源创建、集群身份、认证、原登记恢复、可复用会话及全部准入标志保持 false；实际永久删除尚未执行。摘要为现场绑定值，不是秘密或可复用会话，不从公开报告自行重算未输出的完整宿主投影。

维护者提供本次计划并同意继续，结合已明确批准本代专用实验卷可丢弃的记录，下一步仅允许维护者在独占本机 Docker 时以原 `.artifacts/gateway-trust-native-tool/build-report-b2813a6a71b94d908f8fe92de7e31e72.json` 标准输入，显式执行 `pnpm run db:prisma8:gateway:lab:dual:failed:retire --confirm-delete-disposable-retained-failed-probe-lab 6af9903cb10bfcd14001265b84394a23b63920b6742186c85aeefe02e27780ef`。现有固定入口先重新验证完整现场与用途摘要，再按工具容器、零退出数据库容器、专用实验卷、专用内部网络四步非强制删除，每步前后双读，任一失败即保留剩余现场，不重试、不强制、不自动补偿。预期 GATEWAY_TRUST_DUAL_RETAINED_LAB_REMOVED、resourcesRemoved、resourcesAbsent、toolRemoved、databaseRemoved、volumeRemoved、networkRemoved、imagesRetained、originalBuildEvidenceRetained=true，dataVolumeContentVerified=false、toolExitCode=1、全部准入=false，退出码 0。专用卷将不可逆丢弃，未核验或备份其内容；不允许外部并发替换、重新启动或其他项目操作，不删除镜像或原构建材料。实际退役通过后，再独立评审 E-296 修正后全新双容器有限探针，不恢复旧记录、不重建已审核镜像、不在同一命令链自动重跑。

本轮仅同步维护者实际停止及计划结果至文档，不修改退役代码、依赖、锁、Schema、镜像或研发路线，不执行本机 Docker 删除、重新实验、认证或 SQL。新增文档正式 Vite+、docs:check 待本机验证；E-296 修正后实机、原生 SCRAM、空库预览、业务十二表、完整目录与 ACL、事务和生产准入仍未验收。PR #308 保持 Draft、Assignee adui-dev，不合并。

#### 2026-12-14 · A9-07c3b2 本代失败探针永久退役完成及 E-296 实机复验

维护者 Windows 快进至 d057eb3adaeabea763dfaa92d86b89f30620a5b0，实际 Vite+ 940 个格式文件、751 个受检文件零警告/Lint/类型错误、114 份 Markdown 与 Git 差异检查通过，工作区干净、无需额外格式提交。沿用 cc257da4 的宿主 226/227（1 既有平台跳过、0 失败）正式回归结果；本次未重复运行宿主测试。

维护者使用原构建报告标准输入、本代专属永久删除确认及 §11.8.112 实际退役摘要 6af9903cb10bfcd14001265b84394a23b63920b6742186c85aeefe02e27780ef，返回 GATEWAY_TRUST_DUAL_RETAINED_LAB_REMOVED，退出码 0。resourcesRemoved、resourcesAbsent、toolRemoved、databaseRemoved、volumeRemoved、networkRemoved、imagesRetained、originalBuildEvidenceRetained 均 true；dataVolumeContentVerified=false。数据库完整 ID c28f760b98b2270fd4ae7bdd24a3c3e0784841838d39135599a34dcf9b1e63a1、工具完整 ID cf04ad81f7804423e297816d7312ab22ac1723bedf3d57a6ec00c24b8dcd7ceb、网络完整 ID aad85fe56e1d55096e19ee31f7d05ae03f775167f39662f06b0017c6cfcde43d、卷 adui-scada-gateway-trust-data、创建标签 9f3d86cade2754b9f4718a2f03d0fcc6、数据库原启动时刻、工具实际起止及非零退出 1、四项镜像/构建摘要与原计划及停止报告逐项一致。原报告字节摘要 sha256:95cb540c79ee34ff43128b5d9d390fce9db9dbeb7b4bcc0a73e6e2ddc502611f 保留，数据库访问/写入、资源创建、认证、集群身份、原登记恢复、可复用会话及全部准入标志均 false。按实际报告关闭本代真实四阶段退役及无残留专项，不重复清理；卷内容未验证或备份，不推定已安全擦除。

维护者提交实际成功报告并同意继续，依据 §11.8.107、§11.8.109 及已通过的 E-296/E-297 宿主回归，下一步仅使用同一原 `.artifacts/gateway-trust-native-tool/build-report-b2813a6a71b94d908f8fe92de7e31e72.json` 标准输入，执行现有固定入口 `pnpm run db:prisma8:gateway:lab:dual:probe --confirm-create-gateway-trust-dual-resources --confirm-bootstrap-gateway-trust-dual-database --confirm-start-gateway-trust-dual-probe`。独占本机 Docker，重新核验保留回执和本机两镜像、空名册、三项独立操作及新创建代次；仅创建新独占资源、引导 PG19 专用实验空库并运行固定 Node 探针。不复用已删除容器、卷身份或原进程审批，不重建已审核镜像，不修改正式库、根 .env 或其他项目资源。实验引导确有数据库访问及必要持久写入，但不是业务 Schema 初始化。

已核对 package.json、gateway-trust-db-dual-run.mjs、gateway-trust-db-dual-approval.mjs、gateway-trust-db-dual-lab.mjs 及 gateway-trust-db-host.mjs 现有入口与结果契约。成功预期 GATEWAY_TRUST_DUAL_LAB_PROBE_COMPLETE、databaseBootstrapHandoff、toolCreationVerified、toolProbeCompleted、toolExitSnapshotMatched、databaseLocalAttachmentClosed、hostSecretLeaseReleased、resourcesCreated、experimentDatabaseInitialized、databaseAccessed、databaseWritten=true、退出码 0；resourcesRemoved、businessSchemaWritten、databaseAuthenticated、databaseBackendsReclaimed、remoteRuntimeAfterDetachVerified、reusableSession、runtimeIsolationVerified、baselineCatalogVerified、baselineAclVerified、imageContentVerified、imageSecurityVerified、toolImageApproved 及全部准入仍 false。失败保留新现场，返回固定脱敏主阶段及适用工具宿主/管道子阶段和独立本地回收结果；不自动重试、停止、删除或复用旧退役入口。成功亦保留新资源，不声称远端 PostgreSQL 在本地附着关闭后仍运行或已经回收；后续须取得实际状态并另行评审原生同连接 SCRAM 与受控连接装配。

本轮仅同步维护者实际退役报告、锁定现有 E-296 实机复验入口及结果契约，未修改任何代码、依赖、锁、Schema、镜像、生产门禁或路线，未执行真实 Docker、数据库、SQL、凭据操作或探针。新增文档本机正式 Vite+、docs:check 尚待验证；E-296 实机修正、原生 SCRAM、空库预览、业务十二表、完整目录 ACL 与事务仍待完成。PR #308 保持 Draft、Assignee adui-dev，不合并。

#### 2026-12-14 · A9-07c3b2 E-296 实机复验二次阻塞及精确差异取证

维护者 Windows 快进至 48a2d34b42c4472a9d344ef4b7c72b68d8bddd17，实际 Vite+ 940 个格式文件、751 个受检文件零警告/Lint/类型错误、114 份 Markdown 与 Git 差异检查通过。使用 §11.8.113 原构建报告及三个固定确认重新执行真实双容器探针，返回“可信采集双容器实验失败：可信采集双容器候选失败：固定工具探针及退出核验；工具子阶段：工具运行态共享网络过渡比较；工具管道阶段：双容器运行态复验；保留远端现场，禁止重试或自动删除”，退出码 1。E-296 修正后的实机回归仍未通过；新增脱敏分类已成功保留宿主和管道子阶段。E-297 已关闭的质量门禁不回退。

核对当前 gateway-trust-db-dual-lab.mjs、gateway-trust-db-host.mjs、gateway-trust-db-native-probe.mjs 接线及 gateway-trust-db-native-lifecycle.mjs（Blob 18be8bd9a616fbcd3845f2955c89e6e7c7fc66f1）：按固定串行阶段，数据库引导/交接、工具启动前复核、实际工具进入运行态目录核验并取得单次已审核运行态快照均已越过；失败位于发送完成帧之前，不能认定工具退出状态或实际生命周期。该宿主阶段先执行 assertNetworkCurrent(bounded.run)，再执行 reviewGatewayTrustNativeProbeTransition(before, current, "running", databaseNetwork)，后者包含创建态与运行态的生命周期、固定挂载、同一数据库五项网络来源值域及其规范化后全量深比较。当前单一阶段文本不能区分来源复读失败、单快照约束失败或深比较差异，不能据此认定某一字段、工具超时或 Docker 引擎缺陷。原始运行前后快照未保存为可复用现场证据；当前失败后快照只能辅助归因，不得反推原私有登记或已丢失的完整历史差异。

复核 Moby master 的 daemon/inspect.go（Blob 37f442915a524bf833a0f4bc3597513f62b1417a）、daemon/container_operations.go（Blob d1b378e41081b84b61985113607e386b63a025a7）及 daemon/container_operations_unix.go（Blob cad3088db2cfa4d837472ff1afaed6da208dcdfa），共享网络启动确实继承原数据库主机名、域名和三个文件路径；完整 inspect 还包括 State、NetworkSettings、Config、HostConfig、存储及安全元数据等，不能将所有动态展示变化等同于五项继承字段。此前实机 Engine 29.10.1，公开 GitHub 对 v29.10.1 源码 ref 查询返回 404，未取得本次准确引擎提交；master 仅作机制参考，不作为本机根因证明。不放宽任何已有断言或无条件忽略整个字段组。

先保留全新失败现场，使用既有 createLocalDockerRunner 固定本机只读端口一次集中取证：当前实际 Engine 版本、API 版本及 GitCommit；固定项目双容器完整 ID、同次创建标签、镜像、起止时间、状态、退出码、PID、重启/OOM/Error 是否为空；网络和卷完整身份、创建时间、名册及卷引用；仅在本地比较五项共享网络继承值、网络端口/端点空值形态、Sandbox 与安全元数据的存在形态，不输出原路径、主机名、环境、凭据、命令、日志或卷内容。取证前后复读，不创建、启动、停止、删除、执行 SQL 或恢复旧登记。旧代次退役已关闭，新代次不能复用旧审批、ID、摘要或数据卷丢弃授权。

后续修正优先将当前宽泛过渡比较拆分为固定来源复读、创建态约束、运行态约束、规范化证据比较四类可区分的脱敏拒绝证据；深比较仅报告固定字段组/经审核白名单的字段路径和差异种类，不输出值、任意异常文本、动态未知键或秘密，不用打印完整 inspect 替代安全诊断。覆盖五项来源漂移、非法前置状态、合法及非法空值展示、其他安全属性漂移等负向回归，依据实际取证与可复现样本决定最小兼容修正，不能只添加通过用例或移除安全门禁。仅在新一代实际资源身份取证、独立处置评审及明确授权后继续；不盲目重试，不自动清理。

本轮仅登记实际失败、审查源码和明确下一步只读取证范围，未修改代码/依赖/锁/Schema/镜像/研发路线，未访问维护者 Docker、执行数据库、修改现场或运行正式测试。AI_MISTAKES 全文已重新取得并核对本次相关条目，未逐段重新通读，故不开始代码修改。新增文档正式检查待本机执行；E-296 实机、原生 SCRAM、空库预览、业务十二表、完整目录 ACL 与事务仍未验收，所有生产准入保持拒绝。PR #308 保持 Draft、Assignee adui-dev，不合并。

#### 2026-12-14 · A9-07c3b2 E-296 二次实机取证及精确差异诊断候选

维护者 Windows 快进至 37391b01907d782298e90c448866aa6e67fcba06，实际一次集中只读取证 GATEWAY_TRUST_DUAL_E296_OBSERVATION、退出码 0。Engine 29.10.1、API 1.57、GitCommit 54cd494；新数据库完整 ID d460c2ada0547a9c072568440d660fd1c6b8a294cfdf39686600a7cdc5802b79、running、PID 32857、StartedAt=2026-12-14T02:17:35.135001375Z，工具完整 ID 4f1510de5393c0d73b7746b4b2312c5b47e5463ebbd4bca37450466ce4c55fee、exited、PID 0、ExitCode=1、StartedAt=2026-12-14T02:17:59.042151947Z、FinishedAt=2026-12-14T02:18:01.606758376Z、生命周期 2564ms。两者无 OOM、重启、State.Error 或自动发布，工具共享网络模式精确指向本次数据库。五项继承字段均匹配，Domainname 均为空，其他四项非空；工具 Ports/Networks/Bindings 均空对象、SandboxID/Key、AppArmorProfile、MountLabel/ProcessLabel 均空字符串、Mounts 为空数组；数据库 Ports/Networks 各一项、Bindings 空对象、SandboxID/Key 非空、Mounts 一项。专用 internal 网络 ID cb28d04533793997c520af52b220480ebab13418cd28277638659ddc2167a937，仅数据库为成员；专用卷 adui-scada-gateway-trust-data、CreatedAt=2026-12-14T02:16:55Z，仅数据库引用；两容器、网络和卷创建标签 760f6b1a45312ec4ba831ea2ac9e2441 一致，项目名册恰为两容器。数据库容器 Image 为原固定索引 sha256:4ea94de574c17f0372722806c949757050fbb1cd7648410fe45d6bba275cc00e，工具为原固定镜像 sha256:09e3758be961e89b9109b7fcceffc62ff47b871db8fb7130fff4da0f5532429e。观察未修改资源、未访问或写入数据库，未扩大准入；Image 字符串不等同于独立镜像身份复验。

依据本机 GitCommit，已取得 Moby 完整提交 54cd494d0b39abfc7a958fcc876f706271f8b909（2026-11-24），其 daemon/inspect.go、daemon/container_operations.go、daemon/container_operations_unix.go 的 Blob 与先前审核机制一致，确认共享网络启动继承五项字段。退出后五项均匹配及 2.564 秒生命周期，不支持单纯 15 秒工具超时为直接解释，亦不能证明原运行态五项、其他字段或复读一定一致。原运行前后私有快照不可恢复，E-296 实际具体失败条件仍未知；不根据退出后的现状推断合法变化或放宽比较。

诊断候选保持原判断与规范化集合不变。生命周期模块新增私有 WeakMap 签发固定诊断，区分创建/运行/退出态结构、数据库及准入、工具生命周期/时间/内存挂载、共享网络身份与五项具体字段约束、非法过渡及启动代次变化；原完整 isDeepStrictEqual 失败后，仅输出固定白名单路径的差异类型（存在性、类型、值或空值形态及固定方向），同一次收集全部已列出差异，已由子路径覆盖的父级不重复，未知子键折叠为固定父级，未知根字段使用固定兜底。组合诊断限固定标签、去重、数量和 4096 字符，不输出原字段值、任意外部键、异常文本、秘密、路径或原始快照。宿主将运行/退出时的数据库共享网络来源复读单独标记，回调内保存私有过渡分类以跨越原工具附着错误包装；外层仅在相应过渡比较阶段验证并展示固定标签，未知或其他阶段标签不覆盖原阶段与独立回收结果。原工具零退出、五项字段来源、独占资源、运行预算、回收及全部准入不变；不把诊断本身视为根因修复。

协作 Linux Node 22.16.0 实际恢复最终生命周期源码与用例，Git Blob 分别为 43787f779f6133bb7b128a83aedef6ddf826eb26 和 403e2693fda00329399bdf9456fe910506985a03，均逐份一致；两份 node --check、TypeScript 5.8.3 strict checkJs（既有 Node 类型声明）通过，正式该组 Node 13/13、0 失败/取消/跳过（80.383361ms）。最终编排源码及完整测试的 V8 适配 14/14，提取实际宿主函数及合成端口接线 7/7（成功、来源漂移、前后约束、多字段差异、退出态差异及未知错误），五份候选 MJS 适配语法通过；适配使用断言、深比较、克隆或管道替身，不等于完整 Node 宿主、实际 Docker 或正式 Vite+。新增 6 项正式测试（生命周期 4、编排 2），预计宿主专项 233 项，232 通过及 1 既有 Bash 平台跳过，须本机实际复验。已重新取得 AI_MISTAKES 全文 2583 行并检索适用复盘，未逐段人工通读。Git 直连 DNS 失败，协作环境无 Docker、pnpm、Vite+，完整 Windows 质量链及实机仍待验收。

本次新代次现场仍保留，先集中验证新诊断代码及文档，不重跑、接管、启动、停止或删除。上一代专用卷丢弃授权、旧固定退役入口、ID 与摘要不适用；维护者须另行明确批准创建代次 760f6b1a45312ec4ba831ea2ac9e2441 的专用卷可永久丢弃，才推进本代精确退役候选，并分别取得新停止和永久退役计划及确认。未访问真实 Docker、执行 SQL、认证或业务初始化，不修改依赖、锁、Schema、镜像、研发路线或安全门禁。E-296 实际根因及回归、原生 SCRAM、业务十二表、目录 ACL 与事务待完成。PR #308 保持 Draft、Assignee adui-dev，不合并。

#### 2026-12-14 · A9-07c3b2 精确诊断正式验收及复验失败现场独立退役候选

维护者 Windows 快进至 ae1c1d9646de762a49293dee29db480f5b4192bb 并实际完成精确诊断集中质量链：宿主 233 项，232 通过、1 既有 Bash 平台跳过、0 失败/取消（15899.045ms）；生命周期新增四项及编排新增两项均通过。共享配置 11 个 TSConfig 消费端、中文文案 787 文件、Vite+ 940 个格式文件/751 个受检文件零警告/Lint/类型错误、114 份 Markdown、Git 差异检查及集中退出码 0。维护者随后推送 130479fa3e802e196e6cb7e46ef59dc8b9743224，已复核为两份生命周期 MJS（源码和测试）格式调整，30 新增/23 删除，无实质逻辑、参数或断言变化。精确诊断质量门禁按实际证据关闭，E-296 实际故障根因及实机回归仍待验收。

维护者提交完整验收日志并回复同意继续；按上一轮明确提出的处置范围，允许为 §11.8.115 的本代可丢弃专用实验卷准备独立退役候选，不代表已执行停止或永久删除，也不批准其他项目资源、镜像或数据库操作。固定新代次 760f6b1a45312ec4ba831ea2ac9e2441，数据库 d460c2ada0547a9c072568440d660fd1c6b8a294cfdf39686600a7cdc5802b79、PID 32857、StartedAt=2026-12-14T02:17:35.135001375Z，工具 4f1510de5393c0d73b7746b4b2312c5b47e5463ebbd4bca37450466ce4c55fee、ExitCode=1、StartedAt=2026-12-14T02:17:59.042151947Z、FinishedAt=2026-12-14T02:18:01.606758376Z，网络 cb28d04533793997c520af52b220480ebab13418cd28277638659ddc2167a937、专用卷 adui-scada-gateway-trust-data、CreatedAt=2026-12-14T02:16:55Z、原构建报告预期字节摘要 sha256:95cb540c79ee34ff43128b5d9d390fce9db9dbeb7b4bcc0a73e6e2ddc502611f。原报告仍必须实机独立复验，不以此前相同路径自报值替代。上述现场为上一轮观察，不宣称本轮已重新访问真实 Docker。

最小候选将原两组固定身份原样移入纯选择器 gateway-trust-db-dual-retirement-target.mjs，并新增唯一固定 `--failed-probe-recheck` 选择器绑定本代；CLI 在加载任何真实端口前执行现有参数解析，拒绝未知选择器、任意身份替换、混合选择器或额外参数，并按选定目标核验原报告摘要。原 `--failed-probe` 仍只绑定已删除的上一代，原未启动工具入口不变。四个新独立脚本 `db:prisma8:gateway:lab:dual:failed:recheck:stop:plan`、`db:prisma8:gateway:lab:dual:failed:recheck:stop`、`db:prisma8:gateway:lab:dual:failed:recheck:retire:plan`、`db:prisma8:gateway:lab:dual:failed:recheck:retire` 均在默认 ready 之外，config:check 固定映射并核验排除。复用失败探针类型的既有确认词，不复用旧摘要：当前完整现场（包括代次、资源身份、原证据）及 stop/retire 用途分别参与 SHA-256，旧代次或其他用途摘要不匹配时在命令前拒绝。原宿主只读核验、单次 SIGINT、零退出、四步非强制删除、逐步双读、独立镜像和构建证据、外部引用拒绝、异常终止和全部准入门禁保持不变；未改 E-296 比较或诊断逻辑。

新增四项正式测试（退役编排与选择器三项、实际 CLI 空报告/拒绝一项），预期宿主 237 项、236 通过、1 个既有平台跳过。协作 Linux Node 22.16.0 实际恢复新选择器源码，Git Blob f85005e67f3dac573325d7247ead44b8084e3c92 一致，node --check、基于原参数解析和确认函数提取的 strict checkJs 通过；独立原生选择器测试 3/3、0 失败取消跳过（114.252197ms），覆盖固定三代、四种操作及非法选择/确认/额外标识。完整候选退役编排 16/16 V8 适配（使用断言、深比较、克隆、摘要替身；初次适配遗漏 structuredClone 注入导致 5 项适配失败，修正适配后全部通过，未改生产候选），五份 MJS 适配语法与四个脚本映射/ready 排除通过。该证据不是完整 Node 宿主、真实 SHA-256 或真实 Docker 验收。Git 直连 DNS 失败且协作环境无 Docker、pnpm/vp，未运行正式 Windows 237 项、完整质量链及实际 CLI 空报告分支。重新取得 AI_MISTAKES 全文 2585 行并核对相关条目，未逐段人工通读。

维护者先集中执行 git pull --ff-only、vp check --fix、test:gateway:trust:host、config:check、messages:check、vp check、docs:check、git diff --check，并确认零警告错误。全部通过后，仅在独占本机 Docker 的条件下以原 `.artifacts/gateway-trust-native-tool/build-report-b2813a6a71b94d908f8fe92de7e31e72.json` 标准输入执行 `pnpm run db:prisma8:gateway:lab:dual:failed:recheck:stop:plan`。预期 GATEWAY_TRUST_DUAL_RETAINED_STOP_PLAN、toolDisposition=FAILED_PROBE_EXITED、toolNeverStarted=false、toolExitCode=1、resourcesRetained=true、resourcesRemoved=false、diagnosticOnly=true、全部准入 false 及退出 0。须取得实际新 stopFingerprint 后独立执行停止确认，零退出后再生成新 retirementFingerprint 并独立确认永久删除；任何漂移或失败保留现场，不重试、不强制、不恢复旧登记。成功退役后方可另行评审一次全新真实诊断回归；原镜像和报告保留，不重建、不自动重跑。

本轮未实际读取或修改维护者 Docker、未执行停止/删除、认证、SQL、业务初始化或实验重跑。未更改依赖、锁、Schema、镜像或既定路线。新候选正式质量及真实新代次停止计划尚未验收；E-296 实机根因、SCRAM、空库预览、十二表、完整目录 ACL 及事务待完成，生产准入固定拒绝。PR #308 保持 Draft、Assignee adui-dev，不合并。

#### 2026-12-14 · A9-07c3b2 本代独立退役正式质量及真实只读停止计划验收

维护者 Windows 快进至 `94c20218c56e77c9d0b548c625ed8aa63f5a2a61` 后实际完成集中验收：宿主专项 237 项，236 通过、1 既有 Windows Bash 平台跳过、0 失败/取消/待办（15893.9446ms），新增四项本代独立退役回归全部通过。共享配置 11 个 TSConfig 消费端、中文文案 788 个自有代码或配置文件、Vite+ 941 个格式文件/752 个受检文件零警告、Lint 或类型错误、114 份 Markdown、Git 差异检查及集中退出码 0。日志未包含最终工作区状态，故不宣称无本地未提交格式变化。远端 HEAD 已核对为该提交。按维护者实际日志关闭 §11.8.116 本代独立退役代码质量门禁，不重复已验收实现或完整宿主回归。

维护者使用原构建报告 `.artifacts/gateway-trust-native-tool/build-report-b2813a6a71b94d908f8fe92de7e31e72.json` 标准输入，执行 `pnpm run db:prisma8:gateway:lab:dual:failed:recheck:stop:plan`，返回 `GATEWAY_TRUST_DUAL_RETAINED_STOP_PLAN`、退出码 0、diagnosticOnly=true、resourcesRetained=true、resourcesRemoved=false。完整数据库、工具和网络 ID、卷名、创建标签 760f6b1a45312ec4ba831ea2ac9e2441、数据库原启动时刻及工具起止时刻与固定本代身份一致；toolDisposition=FAILED_PROBE_EXITED、toolNeverStarted=false、toolExitCode=1。原构建报告字节摘要 sha256:95cb540c79ee34ff43128b5d9d390fce9db9dbeb7b4bcc0a73e6e2ddc502611f，与固定目标一致。实际独立停止摘要为 `686e5c65e64e5cc3188a75cb15c644edeb4cb818a3d68fc4f140131b41cacc69`。该摘要仅绑定本代当前运行态和 stop 用途，不代表停止已执行，不适用于永久退役。报告中数据库访问/写入、资源创建/删除、集群核验、数据库认证、登记恢复、可复用会话及全部操作与生产准入均 false。按实际报告关闭本代真实只读停止计划专项。

维护者同意继续原 Draft。已核对 package.json、固定代次选择器、退役 CLI、确认解析及编排器，下一步由维护者在独占本机 Docker 环境下，以同一原构建报告标准输入，单独执行 `pnpm run db:prisma8:gateway:lab:dual:failed:recheck:stop --confirm-stop-retained-failed-probe-lab 686e5c65e64e5cc3188a75cb15c644edeb4cb818a3d68fc4f140131b41cacc69`。实际入口在操作前重审原回执、两镜像、完整身份及稳定现场，重算并匹配本代用途摘要，再只向固定数据库容器发送一次 SIGINT（PostgreSQL 快速正常关闭，可能刷写本代实验卷），等待同一容器零退出并复核原代次及全部资源。成功预期 GATEWAY_TRUST_DUAL_RETAINED_LAB_STOPPED、containerStopped=true、containerExitCode=0、toolExitCode=1、toolNeverStarted=false、postgresMayFlushData=true、resourcesRetained=true、resourcesRemoved=false、退出码 0。报告中的 databaseWritten=false 指该处置入口未执行数据库写入命令，不表示 PostgreSQL 关闭过程不刷盘。任何失败或身份漂移保留现场，不重试、不升级信号、不删除。旧代次入口和审批摘要不得复用。

真实停止成功并取得报告后，才可生成本代独立只读永久退役计划；永久删除必须使用新的 retirementFingerprint 和单独确认，按工具容器、数据库容器、专用卷、专用网络顺序执行。保留两镜像、原构建证据、根 .env、其他项目及资源。未经新现场结果核对和独立授权，不进行后续真实诊断重跑、认证或业务 Schema 初始化。

本轮仅同步维护者真实验收与现有单次停止边界，不修改代码、依赖、锁、Schema、镜像、路线或安全门禁，不访问维护者 Docker，不执行真实停止、删除、SQL、认证或实验重跑。新增文档正式 Vite+、docs:check 待本机验证。E-296 实际根因及实机回归、原生同连接 SCRAM、45 项空库新增对象预览、十二张业务表及中文注释、完整目录 ACL 与事务尚待验收。PR #308 保持 Draft、Assignee adui-dev，不合并。

#### 2026-12-14 · A9-07c3b2 复验失败现场真实独立停止验收及永久退役计划边界

维护者 Windows 快进至 `e5f27386b0592c2c51699f6d975e7a3bae6b48a6`，实际 Vite+ 941 个格式文件、752 个受检文件零警告、Lint 或类型错误，114 份 Markdown、Git 差异检查及增量验收退出码 0。沿用 §11.8.117 已验收的 237 项宿主专项（236 通过、1 既有平台跳过、0 失败），本轮仅文档变更，不重复宿主专项；未取得最终工作区状态，不宣称本地工作区干净。

维护者以原构建报告 `.artifacts/gateway-trust-native-tool/build-report-b2813a6a71b94d908f8fe92de7e31e72.json` 标准输入及 §11.8.117 本代停止摘要 `686e5c65e64e5cc3188a75cb15c644edeb4cb818a3d68fc4f140131b41cacc69`，执行独立停止入口，实际返回 `GATEWAY_TRUST_DUAL_RETAINED_LAB_STOPPED`，退出码 0。containerStopped=true、containerExitCode=0、postgresMayFlushData=true、resourcesRetained=true、resourcesRemoved=false；原生工具仍为 FAILED_PROBE_EXITED、toolNeverStarted=false、toolExitCode=1。完整数据库 ID d460c2ada0547a9c072568440d660fd1c6b8a294cfdf39686600a7cdc5802b79、工具 ID 4f1510de5393c0d73b7746b4b2312c5b47e5463ebbd4bca37450466ce4c55fee、网络 ID cb28d04533793997c520af52b220480ebab13418cd28277638659ddc2167a937、卷 adui-scada-gateway-trust-data、创建代次 760f6b1a45312ec4ba831ea2ac9e2441、数据库原启动时刻、工具实际起止时刻及四项镜像/构建摘要均与 §11.8.117 的计划报告及固定代次一致。数据库访问/写入、资源创建、集群核验、数据库认证、登记恢复、可复用会话及全部准入标志仍 false；databaseWritten=false 不排除 PostgreSQL 正常关闭刷盘。按实际报告关闭本代真实独立停止专项，不重复停止；未取得数据库实际 FinishedAt 的独立原始记录，不自行补造。

维护者同意继续原 Draft。已核对现有 package.json、退役编排及固定代次选择器，下一步仅在独占本机 Docker 环境下，以同一原构建报告标准输入执行 `pnpm run db:prisma8:gateway:lab:dual:failed:recheck:retire:plan`。现有入口复核原报告与镜像身份、固定资源、数据库零退出和原启动代次、非零退出工具及稳定现场，计算独立 retire 用途摘要；预期 GATEWAY_TRUST_DUAL_RETAINED_RETIREMENT_PLAN、diagnosticOnly=true、resourcesRetained=true、resourcesRemoved=false、toolExitCode=1、全部准入 false、退出码 0。此次维护者提交的日志未包含永久退役计划，因此尚无实际 retirementFingerprint；不得以旧停止摘要、上一代退役摘要或外部构造投影替代。计划不执行删除，也不签发可复用登记。

取得并核对新退役计划及独立永久删除确认后，才按固定四阶段非强制删除本代工具、数据库、专用卷及专用网络，并逐步复核剩余资源及最终无残留；保留两镜像、原构建证据、其他项目及根 .env。任一步失败或漂移保留剩余现场，不重试、不升级、不扩大范围；未验证卷内容或备份，不推定安全擦除。成功退役后再另行评审全新精确诊断实机复验，不复用旧代次。

本轮仅同步实际停止证据与只读计划执行边界，未修改代码、依赖、锁、Schema、镜像、路线或安全门禁，未连接维护者 Docker、执行真实停止、删除、SQL、认证或实验重跑。新增文档正式 Vite+ 与 docs:check 待本机验证。E-296 实际根因及实机回归、原生同连接 SCRAM、45 项空库新增对象预览、十二张业务表及中文注释、完整目录 ACL 与事务仍待验收。PR #308 保持 Draft、Assignee adui-dev，不合并。

#### 2026-12-14 · A9-07c3b2 复验失败现场真实永久退役计划验收及四阶段精确退役边界

维护者 Windows 快进至 `4b6f017814b2126726d94ff28a0853117ede7ae3`，实际 Vite+ 941 个格式文件、752 个受检文件零警告、Lint 或类型错误，114 份 Markdown、Git 差异检查及增量验收退出码 0。沿用 §11.8.117 已验收的 237 项宿主专项（236 通过、1 既有平台跳过、0 失败），本轮仅文档变更，不重复宿主专项；未取得最终工作区状态，不宣称本地工作区干净。

维护者以原构建报告 `.artifacts/gateway-trust-native-tool/build-report-b2813a6a71b94d908f8fe92de7e31e72.json` 标准输入执行 `pnpm run db:prisma8:gateway:lab:dual:failed:recheck:retire:plan`，实际返回 GATEWAY_TRUST_DUAL_RETAINED_RETIREMENT_PLAN、退出码 0、diagnosticOnly=true、resourcesRetained=true、resourcesRemoved=false。完整数据库 ID d460c2ada0547a9c072568440d660fd1c6b8a294cfdf39686600a7cdc5802b79、工具 ID 4f1510de5393c0d73b7746b4b2312c5b47e5463ebbd4bca37450466ce4c55fee、网络 ID cb28d04533793997c520af52b220480ebab13418cd28277638659ddc2167a937、卷 adui-scada-gateway-trust-data、创建代次 760f6b1a45312ec4ba831ea2ac9e2441、数据库原启动时刻、工具实际起止时刻及四项镜像/构建摘要与 §11.8.117–118 实际计划、停止报告及固定代次一致。工具仍为 FAILED_PROBE_EXITED、toolNeverStarted=false、toolExitCode=1；数据库零退出由现有退役计划入口重新核验，不补造未返回的独立生命周期字段。数据库访问/写入、资源创建、集群核验、数据库认证、登记恢复、可复用会话及全部准入标志仍 false。实际独立退役摘要为 `a7e285f2601a6d848d3af96b5f3331260aa311b4b44decc9d13dfa2cd8366753`，与本代停止摘要不同，不复用上一代摘要。按实际报告关闭本代真实只读永久退役计划专项；尚未执行任何删除。

维护者提交实际计划并同意继续。已核对固定 package.json 入口、代次选择器、退役编排与确认规则。本轮仅推进本代此前明确可丢弃的专用实验数据卷及关联两容器、专用内部网络的独立永久退役，其他资源、镜像、根 .env 与原构建证据保留。维护者在独占本机 Docker 环境下，以同一原构建报告标准输入，单独执行 `pnpm run db:prisma8:gateway:lab:dual:failed:recheck:retire --confirm-delete-disposable-retained-failed-probe-lab a7e285f2601a6d848d3af96b5f3331260aa311b4b44decc9d13dfa2cd8366753`。该显式确认仅对应本代、上述四项资源及 retire 用途；实际入口重新审核原回执、镜像、完整现场及摘要，在任何变更或漂移时拒绝，不接受旧停止摘要、其他代次或外部构造投影。

固定顺序仅为非强制删除原生工具容器、零退出 PostgreSQL 容器、专用已初始化数据卷、专用内部网络。每步执行前后双读稳定证据并复核完整剩余名册、引用与身份，最后复核无残留。成功预期 GATEWAY_TRUST_DUAL_RETAINED_LAB_REMOVED，resourcesRemoved=true、resourcesAbsent=true、toolRemoved=true、databaseRemoved=true、volumeRemoved=true、networkRemoved=true、imagesRetained=true、originalBuildEvidenceRetained=true、dataVolumeContentVerified=false，退出码 0，全部准入 false。任何一步失败或结果不明即保留剩余现场，不重试、不强制删除、不追加自动补偿或扩大范围；删除不可逆，不视为已备份、已核验卷内容或安全擦除。取得实际成功报告后才关闭本代真实永久退役，并另行评审 E-296 新一代真实精确诊断复验；不自动重新创建资源或运行探针。

本轮仅同步实际计划与独立永久退役执行边界，不修改代码、依赖、锁、Schema、镜像、路线或安全门禁，未连接维护者 Docker、执行真实停止、删除、SQL、认证或实验重跑。新增文档正式 Vite+ 与 docs:check 待本机验证。E-296 实际根因及实机回归、原生同连接 SCRAM、45 项空库新增对象预览、十二张业务表及中文注释、完整目录 ACL 与事务仍待验收。PR #308 保持 Draft、Assignee adui-dev，不合并。

#### 2026-12-14 · A9-07c3b2 复验失败现场永久退役完成及 E-296 精确诊断实机复验

维护者 Windows 快进至 `4f0155088374ab9e66e1597620c2ac278bb52bda`，实际 Vite+ 941 个格式文件、752 个受检文件零警告、Lint 或类型错误，114 份 Markdown、Git 差异检查及增量验收退出码 0。沿用 §11.8.117 已验收的宿主专项 237 项（236 通过、1 既有平台跳过、0 失败），本轮仅文档变更，不重复宿主专项；未取得最终工作区状态，不宣称本地工作区干净。

维护者以原构建报告标准输入及 §11.8.119 实际本代独立退役摘要 `a7e285f2601a6d848d3af96b5f3331260aa311b4b44decc9d13dfa2cd8366753` 执行四阶段精确永久退役，实际返回 GATEWAY_TRUST_DUAL_RETAINED_LAB_REMOVED、退出码 0。resourcesRemoved、resourcesAbsent、toolRemoved、databaseRemoved、volumeRemoved、networkRemoved、imagesRetained、originalBuildEvidenceRetained 均 true；dataVolumeContentVerified=false。完整数据库 ID d460c2ada0547a9c072568440d660fd1c6b8a294cfdf39686600a7cdc5802b79、工具 ID 4f1510de5393c0d73b7746b4b2312c5b47e5463ebbd4bca37450466ce4c55fee、网络 ID cb28d04533793997c520af52b220480ebab13418cd28277638659ddc2167a937、卷 adui-scada-gateway-trust-data、创建代次 760f6b1a45312ec4ba831ea2ac9e2441、数据库原启动时刻、工具起止时刻与退出 1、四项镜像/构建摘要均与 §11.8.117–119 实际报告及固定代次一致。数据库访问/写入、资源创建、集群核验、数据库认证、登记恢复、可复用会话及全部准入标志仍 false。按实际报告关闭本代真实永久退役及无残留专项；不重复清理、不复用本代审批或资源身份。卷内容未验证或备份，不推定安全擦除。

维护者提交实际成功报告并同意继续。依据 §11.8.113–117 的 E-296 历史实机阻塞、精确诊断实现及正式宿主回归，下一步仅在独占 Windows 本机 Docker 环境，以同一原构建报告 `.artifacts/gateway-trust-native-tool/build-report-b2813a6a71b94d908f8fe92de7e31e72.json` 标准输入，执行现有固定入口 `pnpm run db:prisma8:gateway:lab:dual:probe --confirm-create-gateway-trust-dual-resources --confirm-bootstrap-gateway-trust-dual-database --confirm-start-gateway-trust-dual-probe` 一次。已核对 package.json、gateway-trust-db-dual-run.mjs、gateway-trust-db-dual-approval.mjs、gateway-trust-db-host.mjs、gateway-trust-db-dual-lab.mjs 及原生生命周期诊断实现。三项独立确认只允许新一代专用实验资源创建、专用 PG19 空库引导及固定原生 Node 探针；实际引导涉及实验数据库访问及持久写入，不是业务 Schema 初始化，不涉及正式数据库。重新核验原回执、两固定镜像与空资源名册，审批及凭据准备后再次复核；不重建镜像、不复用已退役身份、不修改根 .env、其他项目或生产门禁。

成功预期 GATEWAY_TRUST_DUAL_LAB_PROBE_COMPLETE、databaseBootstrapHandoff、toolCreationVerified、toolProbeCompleted、toolExitSnapshotMatched、databaseLocalAttachmentClosed、hostSecretLeaseReleased、resourcesCreated、experimentDatabaseInitialized、databaseAccessed、databaseWritten=true、退出码 0；resourcesRemoved、businessSchemaWritten、databaseAuthenticated、databaseBackendsReclaimed、remoteRuntimeAfterDetachVerified、reusableSession、runtimeIsolationVerified、baselineCatalogVerified、baselineAclVerified、layerDigestsVerified、imageContentVerified、imageSecurityVerified、toolImageApproved 及全部准入仍 false。成功亦保留新资源，不声称远端 PostgreSQL 在本地附着关闭后仍运行或已回收；取得实际结果后另行核验，不直接进入原生认证或业务初始化。

若失败，完整保留固定脱敏主阶段、适用数据库/工具子阶段、工具管道阶段及独立本地回收结果；对于工具运行态或退出态共享网络过渡比较，若签发了合法过渡诊断则额外记录“工具过渡拒绝”固定标签。共享网络来源复验与过渡比较已分离，任何阶段未取得证据不得推测根因。不得打印原始 inspect、凭据、完整环境或路径内容，不自动重试、停止、删除或复用旧退役入口；保留本代新现场，另行只读取证。即使探针成功，也仅关闭实际验证覆盖的运行/退出路径，不推定原历史失败的精确根因或全部安全属性。

本轮仅同步实际退役报告与新一代 E-296 精确诊断实机复验边界，不修改代码、依赖、锁、Schema、镜像、路线或安全门禁，未连接维护者 Docker、执行真实资源创建、引导、探针、删除、SQL 或认证。新增文档正式 Vite+ 与 docs:check 待本机验证。E-296 实际根因及精确诊断实机回归、原生同连接 SCRAM、45 项空库新增对象预览、十二张业务表及中文注释、完整目录 ACL 与事务仍待验收。PR #308 保持 Draft、Assignee adui-dev，不合并。

#### 2026-12-14 · A9-07c3b2 E-296 精确诊断实机定位 HostConfig 深比较及定向只读取证

维护者 Windows 快进至 `6164d60f3fcc7f4e657d345a10196b8b8f29fb9c`，实际 Vite+ 941 个格式文件、752 个受检文件零警告、Lint 或类型错误，114 份 Markdown、Git 差异及增量退出码 0。以原构建报告及三个固定确认执行新一代真实双容器探针，实际返回“可信采集双容器候选失败：固定工具探针及退出核验；工具子阶段：工具运行态共享网络过渡比较；工具管道阶段：双容器运行态复验；工具过渡拒绝：深比较：tool.HostConfig，值不同；保留远端现场，禁止重试或自动删除”，退出码 1。E-296 精确差异诊断已在真实失败路径成功签发及传播，探针实机仍失败；沿用既有 237 项正式宿主质量结果，不认定业务或生产准入通过。

核对当前 gateway-trust-db-host.mjs、gateway-trust-db-native-lifecycle.mjs（Blob c20230542642b1c0bafd8a95c667eef5ab55dfec）、gateway-trust-db-native-tool.mjs 和 gateway-trust-db-dual-lab.mjs。严格串行接线已越过数据库引导、工具运行态宿主审核及数据库网络来源复验，前后固定生命周期及共享网络五项约束已通过，拒绝发生在发送完成帧前的规范化全量深比较。现有 HostConfig 子路径白名单仅 NetworkMode、PortBindings、ReadonlyRootfs、SecurityOpt、CapDrop；父级单独变化意味着至少一个未列子字段存在性、类型或值不一致，而非已知五字段差异。单侧 HostConfig 审核不等于全量过渡一致。原运行前后私有投影未保留，当前新一代实际容器 ID、卷创建时间、退出状态及准确引擎版本尚未取得，不使用上一代取证代替。

重新取得上一代实际引擎 GitCommit 对应 Moby [54cd494d0b39abfc7a958fcc876f706271f8b909](https://github.com/moby/moby/commit/54cd494d0b39abfc7a958fcc876f706271f8b909) 的 [daemon/inspect.go](https://github.com/moby/moby/blob/54cd494d0b39abfc7a958fcc876f706271f8b909/daemon/inspect.go#L79-L92)（Blob 37f442915a524bf833a0f4bc3597513f62b1417a）、[daemon/oci_linux.go](https://github.com/moby/moby/blob/54cd494d0b39abfc7a958fcc876f706271f8b909/daemon/oci_linux.go#L1093-L1107)（Blob e8147a2389f13fcc313227a30cf802dfa83dbd11）及 api/types/container/hostconfig.go（Blob 297ebc35e58867ea3c6a9453b0a813aeb9eeb7da）。inspect 在副本 HostConfig 合并默认 Ulimits，mergeUlimits 按 Go map 遍历附加缺失项，多个默认项可能产生同内容不同数组顺序；这是可检验的候选机制，不证明本机有多个默认项、实际发生顺序变化或就是原失败根因。启动期资源、运行时、网络、日志、挂载、配置持久化等源文件已局部审查，尚不能确定唯一子字段。新一代实际 GitCommit 须重新取证，禁止仅因上游机制或父级标签直接删除 HostConfig、跳过资源限制或放宽任何准入。

优先保留现有新代次，仅复用原 createLocalDockerRunner Windows 本机只读端口：核对当前 Engine/API/GitCommit、固定两容器及网络卷身份、项目/创建名册及唯一卷引用，确认并保持本次代次与生命周期；对同一实际工具固定 ID 采样 24 次 HostConfig。仅输出固定 Moby 字段名、存在/类型/空值及集合大小形态、不同读数、未知字段变化布尔值，不输出动态未知键或 HostConfig 原值。对 Ulimits 仅在 Name 唯一且 Soft/Hard 为安全整数的严格三字段记录集合中比较完整内容与原数组顺序，区分仅顺序变化与其他变化；不得以排序直接替代正式比较。前后复核身份、名册、网络卷与引擎。若同一稳定现场仅 Ulimits 顺序变化，可作为下一步定向兼容修正的重要证据，但仍不重构历史运行前后快照；若无法复现，不猜测变化，优先评审独立无业务数据库的最小受控复现方案，而不是反复退役及创建整套实验。

协作一次性只读取证脚本作为单独交付，未写入仓库或接入默认质量链；Node 22.16.0 实际 node --check 通过，五组合成端口用例（稳定、Ulimits 仅顺序、数值变化、未知键脱敏、生命周期漂移拒绝）全部通过；使用本地 runner 替身，不是真实 Docker 或完整宿主测试。重新取得 AI_MISTAKES 全文 2587 行并核对 E-294、E-296、E-297 相关条目，未逐段重新通读，故本轮不开始仓库代码修改。未访问维护者 Docker 或执行资源创建、启动、停止、删除、SQL、认证及实验重跑；新增文档正式 Vite+ 与 docs:check 待本机验证。E-296 实际根因、原生 SCRAM、空库预览、业务十二表、目录 ACL 和事务仍未验收，PR #308 保持 Draft、Assignee adui-dev，不合并。

#### 2026-12-14 · E-296 只读取证仓库交付候选

维护者因 JS/MJS 附件无法下载，要求将只读取证脚本直接纳入原 Draft PR #308。上轮仅创建两个 Git Blob，未将提交写入分支，维护者快进至 0c72d29b 后实际执行拟定入口返回 ERR_PNPM_NO_SCRIPT。此次恢复原候选 Blob，在原分支原子加入脚本、独立测试、根入口和共享配置断言，交付后必须读回分支、文件及脚本入口再提供命令。保留原现场，不改变正式 HostConfig 比较器或任何安全门禁。

固定实机入口 `pnpm run db:prisma8:gateway:lab:dual:observe`，独立离线回归 `pnpm run test:gateway:trust:host:observe`。复用 Windows 本机 Runner，仅固定 version、inspect 和 ls 查询，24 次 HostConfig 采样，前后复核代次、生命周期、引擎、名册和专用卷，输出固定字段形态与脱敏差异。两入口均独立于默认 ready；不新增依赖，不连接数据库，不创建、启动、停止或删除资源。

协作 V8 使用已恢复的两个候选 Blob，替换 Node util/assert/test 且不运行 CLI，六项合成回归 6/6（1411 次适配断言），不是 Node 原生测试或真实 Docker 验收。协作容器无法解析 GitHub 主机，未取得仓库原生运行环境；完整错误复盘已重新取得并核对相关条目，未逐段重新通读，本次限定为已有候选的交付接线，不修改生产代码。Windows 独立 Node 回归、正式 Vite+、共享配置、文档及实机只读取证待执行。E-296 实际根因及原生 SCRAM 仍未关闭；所有准入保持 false，禁止重复创建、清理和合并。

#### 2026-12-14 · A9-07c3b2 E-296 退出态取证及 OomKillDisable 启动期转换源码审查

维护者 Windows 实际快进至 d34870ac40b6f5b745b8becf785bf372cd9ec759，原生 Node 独立观察测试 6/6、零失败/取消/跳过（76.8123ms），固定实机入口返回 GATEWAY_TRUST_E296_HOSTCONFIG_OBSERVED，退出码 0。原远端交付缺失 E-298 在实际入口范围关闭。原生探针历史退出 1 不因只读观察成功改为通过；先前 237 项正式宿主结果与本批独立六项分别保留，不混计默认质量链。

本代创建标签 0b5c1577b9e24bbf852462c166380c09，实际 Engine 29.10.1、API 1.57、GitCommit 54cd494。数据库完整 ID ee41cfeb22786ec532af3e3119bdf5a1285b35e3d4ed15c6f31da6e4ecca7cb9，PID 77550，启动 UTC 2026-12-14T03:15:00.441736873Z；工具完整 ID d88652e6cdc23dbc1dd58893de35873b62c190e23a30d6376d0b26fdffbf1544，启动 UTC 2026-12-14T03:15:22.425370535Z，结束 UTC 2026-12-14T03:15:24.728086839Z，退出 1；网络 ID 15130eec8382106e1875713b96a248fba86ae84368b4280d26f67af5e6e5cb2c，专用卷创建 UTC 2026-12-14T03:14:24Z。24 次同一退出态 HostConfig 完全一致，hostConfigDifferentReads=0、changedFields=[]、unknownChanged=false、onlyUlimitOrderDifference=false、Ulimits 全部 null、OomKillDisable 全部 null、MemorySwappiness 全部 null、PidsLimit 为 number；只读、所有资源操作/数据库访问写入及六项准入均保持原报告布尔值（操作与准入均 false）。本次不支持 Ulimits 排序假设，不恢复旧创建态或运行态快照，不证明历史差异已消失。

复核同一 Moby 提交 54cd494d0b39abfc7a958fcc876f706271f8b909：[创建顺序](https://github.com/moby/moby/blob/54cd494d0b39abfc7a958fcc876f706271f8b909/daemon/create.go#L91-L126) 先 verifyContainerSettings，再 adaptContainerSettings；[创建默认值](https://github.com/moby/moby/blob/54cd494d0b39abfc7a958fcc876f706271f8b909/daemon/daemon_unix.go#L364-L369) 将 nil OomKillDisable 设为 false 指针；[启动前复验](https://github.com/moby/moby/blob/54cd494d0b39abfc7a958fcc876f706271f8b909/daemon/start.go#L69-L75) 对原 ctr.HostConfig 再调用 verifyContainerSettings，[平台资源检查接线](https://github.com/moby/moby/blob/54cd494d0b39abfc7a958fcc876f706271f8b909/daemon/daemon_unix.go#L633-L650) 传入实际 Resources 指针；[不支持时清除](https://github.com/moby/moby/blob/54cd494d0b39abfc7a958fcc876f706271f8b909/daemon/daemon_unix.go#L446-L453) 将非 nil OomKillDisable 置 nil，原值为 false 不产生该警告。[cgroup v2 内存能力](https://github.com/moby/moby/blob/54cd494d0b39abfc7a958fcc876f706271f8b909/pkg/sysinfo/cgroup2_linux.go#L77-L88) 明确 OomKillDisable=false；[Info 字段来源](https://github.com/moby/moby/blob/54cd494d0b39abfc7a958fcc876f706271f8b909/daemon/info_unix.go#L25-L39) 提供 CgroupVersion 与 OomKillDisable 能力；[inspect](https://github.com/moby/moby/blob/54cd494d0b39abfc7a958fcc876f706271f8b909/daemon/inspect.go#L140-L146) 返回 HostConfig 副本。当前工具创建未传 --oom-kill-disable；gateway-trust-db-native-tool.mjs 单侧资源审核本来允许 OomKillDisable 为 false 或 null，gateway-trust-db-native-lifecycle.mjs 规范化全量深比较不允许该变化，且固定诊断词表未列此子路径。若实际同引擎 cgroup 不支持该能力，false→null 是可由源码直接解释的高优先级候选，而非本次历史创建到运行差异的直接观测；不能据此忽略整个 HostConfig 或将其他字段归因于此。

下一步优先同一个已核验 Windows 本机 Runner 只读查询 CgroupVersion 和 OomKillDisable 支持能力及实际 Engine GitCommit。若与条件相符，再独立评审一个不连接原网络、不使用原数据库或数据卷、无凭据、无端口发布、仅本地已固定 AMD64 工具镜像的单容器有限进程复现。使用独立名称和创建标记、固定非 root 身份、只读根文件系统、cap-drop ALL、no-new-privileges、固定资源限制及 --network none、--pull never；先核对同名资源为空、固定镜像身份与本机引擎，创建后同一完整 ID 比较启动前及启动后 HostConfig（重点 false→null，其他差异仍完整脱敏报告），记录真实零退出及保留资源。此机制在共享网络初始化前触发，不必重建 PostgreSQL 实验来证实。新容器创建及启动需另行明确授权，停止/删除如有需要亦独立批准；本批不创建复现入口、不执行或提供未授权变更命令、不碰原四项资源。即使最小复现成功，也只证明本机对应转换；正式候选修复须严格限定创建到运行、同一引擎能力证据及 false→null，拒绝 true、缺失、逆向及其他差异，增加精确子字段诊断和负向回归，保留原全量比较与准入。

本批仅更新证据及源码设计文档。已重新获取错误复盘全文 2595 行并核对相关 E-296/E-298，未逐段重新通读，依 AGENTS.md 不开始代码修改。未执行协作 Node/Vite+、全仓中文/配置/文档门禁、真实 Docker 或数据库操作；维护者本批实际六项原生回归及只读观察为独立通过。E-296 实际根因、修复、完整质量及原生 SCRAM 等后续验收仍未关闭，PR #308 保持 Draft、Assignee adui-dev，不合并、不修改路线。

#### 2026-12-14 · A9-07c3b2 E-296 实机引擎能力与独立单容器复现

维护者 Windows 实际快进至 `890ce184`，固定本机引擎能力只读查询退出码 0：Engine 29.10.1、GitCommit 54cd494、cgroupVersion=2、oomKillDisableSupported=false。与 ADR-0080 §11.8.122 源码机制一致，尚未观测创建态 false 到退出态 null 的真实转换，不将历史 E-296 根因标为关闭。维护者明确同意继续独立无数据库的单容器最小复现。仅允许本机固定镜像原回执及实际镜像检查精确复验、独立名称 adui-scada-e296-oom-repro、固定新创建标签、空名册、linux/amd64、pull never、network none、非 root、只读根、无外部挂载及端口、固定资源限制，未传 oom-kill-disable，使用 Node -e 固定立即零退出程序创建并启动一次。按返回完整 ID 复核创建及零退出态、引擎、原镜像和独立名册，比较完整 HostConfig，仅输出固定已知变化字段、未知变化布尔值及 OomKillDisable 的 false/null，保留新容器。实际创建或启动失败禁止重试、停止、删除或自动补偿；不得操作原数据库双容器、网络或数据卷，不拉取或重建镜像，不访问数据库。独立复现即使成功也不是历史原运行态快照，其他差异必须保留，正式比较修复仍另行评审。

一次性人工取证命令保存在 HARNESS 文档固定围栏内，不新增仓库源码、npm 入口、依赖或默认 ready 项。实际协作 Node 22.16.0 对命令原始字节执行 node --check 通过，使用替身 Runner、镜像回执和文件读口执行九组模拟通过（仅 OOM 转换、无变化、其他已知字段变化、未知字段脱敏、引擎不符、同名残留、不安全 OOM 值、特权、启动失败）；不是 Windows Docker 实机或正式仓库源码质量验收。命令 SHA-256 为 9dfcf422b19e6ccdd39e44f15f8377f0a1ed0f269795b4aa7e027c88263f37af，Git Blob 为 3fd57afd8df4dc1aa1d13553ea9dee9285fa21a5，核对文档内实际命令字节后方可执行。已重新取得 AI_MISTAKES 全文 2597 行并核对相关条目，未逐段重读，故本批不修改仓库源码或生产比较器；仅设计记录及一次性人工命令。正式 Vite+、文档和真实复现尚待维护者验收。保持 PR #308 Draft、Assignee adui-dev、不合并，全部生产及数据库准入 false。

#### 2026-12-14 · A9-07c3b2 E-296 单容器实证及 OOM 启动转换精确修复候选

维护者 Windows 快进至 5335f7bb1d48875d09b0e2a44904249bb328f52c，固定一次性程序 SHA-256 核验和语法检查通过，实机返回 GATEWAY_TRUST_E296_OOM_REPRODUCTION_OBSERVED、退出码 0。Engine 29.10.1、API 1.57、GitCommit 54cd494、cgroupVersion=2、oomKillDisableSupported=false。独立容器完整 ID 59741c48b9958eaf0490d153e9ebae06d677eeb4cca58ce9812fd4aac72a1955，创建标签 b6fe77f8219d285cce72cb2fc931139b，原工具镜像 sha256:09e3758be961e89b9109b7fcceffc62ff47b871db8fb7130fff4da0f5532429e；创建态 OomKillDisable=false，启动 UTC 2026-12-14T03:50:54.719204898Z，退出 UTC 2026-12-14T03:50:55.135716356Z，ExitCode=0，退出态 OomKillDisable=null。conversionReproduced=true、onlyOomKillDisableChanged=true、hostConfigEqual=false、changedFields=["OomKillDisable"]、unknownChanged=false。独立资源创建并启动，容器保留，未移除、未访问或写入数据库，所有报告准入均 false。由实机单字段差异和 §11.8.122 上游源码共同支持定向修正；不追认历史双容器未留档前后快照或唯一根因已经取得，不关闭修正后真实双容器验收。

本批最小候选修改三个现有 MJS 文件。生命周期模块要求每一过渡的 OomKillDisable 均为明确存在的 false 或 null，新增固定诊断路径 tool.HostConfig.OomKillDisable。仅在 created→running、同一工具完整 ID、原本机同一 run 端口两次独立只读能力证据、固定实机 Engine 29.10.1/API 1.57/GitCommit 54cd494/linux/amd64/cgroup v2/OomKillDisable 支持=false 时，对比较副本中的前值 false 规范为 null；原始快照、指纹、其他 HostConfig、数据库、镜像、名册、网络、生命周期和准入保持原严格比较。以私有 WeakMap 绑定证据与原端口，拒绝复制、同一证据重用为两次、异端口、错工具、无证据、非法值、缺失、逆向及 running→exited 漂移。相等安全值仍按严格比较，不要求兼容证据。宿主启动前先拒绝缺失或非法值；仅创建态为 false 时执行固定 version/info，运行态实际为 null 且有前置证据时才从同一原端口复读，两次运行态查询均受原 15 秒绝对单调期限约束，不增加预算；查询失败或能力不符不给兼容证据，保留固定精确拒绝分类。未改变启动命令、审批、资源限制、网络、单库门禁、退役、业务 SQL 或依赖。

最终实际协作 Linux Node 22.16.0 对两份完整候选原始文件执行 node --check 与 node --test，20/20、零失败/取消/跳过，99.053863ms；新增七项。局部 TypeScript 5.8.3 strict checkJs（本机 Node 类型声明）两文件退出 0，不代表仓库固定 TypeScript/Vite+。实际文件 Git Blob 分别 2064b588ef5c5bfb5b56a575f97023921ecb6e33、5f766b943421fdbe2db192db061e92c3ccbf0890，与待提交候选一致。实际候选宿主启动函数及生命周期源码 V8 适配八组 8/8，覆盖合法转换、前后能力漂移、不支持引擎、相等值、退出变化、其他字段漂移、缺失及非法值启动前拒绝；Docker、登记、快照、管道、时钟、比较为替身，非完整宿主原生测试或真实 Docker。宿主候选 Blob 02ad09d2249c78da991457880036b8a590b260a6。错误复盘全量 2599 行重新获取并程序化逐节检索 292 个段落、审查相关条目，未逐段人工通读；协作容器 GitHub 直连 DNS 失败，未完整恢复工作区，正式 Windows 宿主回归、Vite+、共享配置、中文、文档与 Git 差异检查待执行。不新增依赖、锁文件或脚本入口。

本次只推进比较修复和回归。维护者需集中完成正式质量；原失败双容器及网络、卷和独立复现容器均保留，禁止自动启动、停止、删除、接管或重复运行任何实验。质量通过后，依据本代实际资源身份重新独立评审只读停止计划及后续明确处置，禁止复用上一代目标或摘要；完成相应独立授权和处置后方可评审全新双容器真实回归。独立复现容器本身也未获得删除批准。E-296 原双容器修正后实机、SCRAM、空库预览、业务十二表、目录 ACL、事务、生产准入均未关闭。保持 PR #308 Draft、Assignee adui-dev，不合并。

#### 2026-12-14 · A9-07c3b2 E-299 正式 Windows 质量关闭及本代失败现场独立处置评审

维护者 Windows 在 `b151e55d` 对应格式化工作区实际完成独立观察专项 6/6（72.6786ms，零失败、取消、跳过），中文文案 790 个自有文件、Vite+ 943 个格式文件及 754 个受检文件零警告、Lint 或类型错误、114 份 Markdown 和 Git 差异检查通过。随后四文件格式提交 `30019c0c894ef61cb8c32568c309a42458048a88` 已推送；远端与父提交的四份差异均逐份审查，未发现业务逻辑、固定命令参数、安全约束或测试断言变化。先前 `e9a4f891` 格式化工作区宿主联合专项 244 项（243 通过、1 项既有 Windows Bash 平台跳过、零失败）、七项新增 OOM 回归及 11 个共享配置消费端通过的证据分别保留，不混计独立专项、不声称格式提交重跑完整宿主。E-299 正式质量阻塞关闭，E-296 OOM 定向修复的集中代码质量门禁通过；修正后双容器真实实验仍未执行。

历史独立单容器复现的固定程序 SHA-256 `9dfcf422b19e6ccdd39e44f15f8377f0a1ed0f269795b4aa7e027c88263f37af` 和 Git Blob `3fd57afd8df4dc1aa1d13553ea9dee9285fa21a5` 仍绑定 §11.8.123 原始字节及 `5335f7bb1d48875d09b0e2a44904249bb328f52c` 实测，不绑定 30019c0c 格式化后的 HARNESS 围栏；该历史程序已实际执行一次，不重新核发摘要、不重新启动复现容器。

维护者同意继续原路线，本轮仅授权证据补录与只读处置评审，不推定本代专用卷可永久丢弃或已授权停止。核对 §11.8.122 实际取证，本代创建标签 `0b5c1577b9e24bbf852462c166380c09`；数据库完整 ID `ee41cfeb22786ec532af3e3119bdf5a1285b35e3d4ed15c6f31da6e4ecca7cb9`、PID 77550、启动 UTC 2026-12-14T03:15:00.441736873Z；工具完整 ID `d88652e6cdc23dbc1dd58893de35873b62c190e23a30d6376d0b26fdffbf1544`、启动 UTC 2026-12-14T03:15:22.425370535Z、结束 UTC 2026-12-14T03:15:24.728086839Z、退出 1；网络 ID `15130eec8382106e1875713b96a248fba86ae84368b4280d26f67af5e6e5cb2c`；专用卷 `adui-scada-gateway-trust-data`、创建 UTC 2026-12-14T03:14:24Z。以上均为已留档的历史实机身份，未执行本轮现场复核。已检查 package.json、固定目标选择器、退役 CLI 与编排器：原 `--failed-probe` 和 `--failed-probe-recheck` 绑定已处置的旧代次，不能接管本代，不执行旧入口、不复用旧用途摘要。

本代后续须先取得维护者明确确认该专用实验数据卷可永久丢弃，再依已验收的失败探针处置契约新增独立固定代次选择器、四个专用入口及旧代次/错误确认/额外参数拒绝回归，复用原只读宿主审核、固定原构建报告、镜像身份及分用途 SHA-256 门禁，不允许调用者输入资源身份。原构建报告仍为 `.artifacts/gateway-trust-native-tool/build-report-b2813a6a71b94d908f8fe92de7e31e72.json`，原报告实际字节及摘要须由新入口重新核验，不把历史记录当作本次认证。先完成新增代码的质量验收，独立只读停止计划取得本代新 stopFingerprint 后才独立确认单次 SIGINT 正常关闭；实际零退出后另行生成独立 retirementFingerprint 并确认四阶段非强制退役。失败保留现场，不重试、不强制删除、不接管、不自动重跑。独立 OOM 复现容器 `59741c48b9958eaf0490d153e9ebae06d677eeb4cca58ce9812fd4aac72a1955` 不属于本代双容器处置范围，继续保留。

本轮仅文档补录及源代码/历史证据审查，错误复盘全文已重新取得并筛查相关条目，未逐段重读，按 AGENTS 不开始代码修改。协作环境未运行正式 Vite+ 或文档检查，未访问本机 Docker、数据库、停止或删除资源，未签发实际停止计划或操作摘要；当前无本代新入口。PR #308 保持 Draft、Assignee adui-dev，全部数据库/业务写入/生产准入维持拒绝，不合并、不改变路线。

#### 2026-12-14 · A9-07c3b2 E-296 本代 HostConfig 失败现场独立固定处置入口候选

维护者在明确确认本代专用实验卷 `adui-scada-gateway-trust-data` 可永久丢弃、无需备份的请求后回复同意继续。授权仅对应 §11.8.122 实际取证的创建代次 `0b5c1577b9e24bbf852462c166380c09` 及其两容器、专用卷和专用网络，允许准备本代独立处置入口及只读停止计划，不等于已经停止或永久删除；实际停止与永久退役仍分别核验新用途摘要并独立确认。不包括独立 OOM 复现容器、镜像、其他资源、正式数据库或根 .env。

新增固定选择器 `--failed-probe-hostconfig`，绑定 §11.8.122 已留档的完整数据库、工具、网络 ID、数据库启动代次与 PID、创建标签、卷创建时间、工具起止时间以及原构建报告预期 SHA-256 `95cb540c79ee34ff43128b5d9d390fce9db9dbeb7b4bcc0a73e6e2ddc502611f`。原报告路径及历史摘要仅是固定预期，实际入口重新读取标准输入字节、审核回执与镜像、双次复核完整当前现场。原 never-started、failed-probe、failed-probe-recheck 三组固定身份不变，不开放调用方输入资源 ID、创建标签或任意命令。复用原 CLI、宿主 Reader、停止与四阶段退役编排，停止及永久退役用途 SHA-256 不互通，旧代次、错误确认及额外参数拒绝；不改变 OOM 转换、生命周期比较、数据库引导、认证、写入或生产门禁。

四个新增独立入口为 `db:prisma8:gateway:lab:dual:failed:hostconfig:stop:plan`、`db:prisma8:gateway:lab:dual:failed:hostconfig:stop`、`db:prisma8:gateway:lab:dual:failed:hostconfig:retire:plan`、`db:prisma8:gateway:lab:dual:failed:hostconfig:retire`，统一调用现有固定 CLI；共享配置检查逐项断言两组 recheck/hostconfig 的精确映射及排除默认 ready。无新增依赖或锁文件变化。

新增四项正式回归（退役编排文件三项、资源文件一项）：本代完整冻结身份及与旧代次/独立复现容器隔离，固定操作及拒绝混合选择、错误确认和额外参数，使用本代完整身份的合成投影拒绝前两代摘要与跨用途摘要且不调用命令，真实子进程空标准输入及非法参数拒绝。协作环境以实际候选源码 V8 适配执行退役编排 19/19（含新增三项），Node assert、深比较、structuredClone 和 SHA-256 使用替身（SHA-256 实现通过空串及 abc 标准向量）；六个新 CLI 参数场景使用替身 spawn，未启动真实 Node CLI。实际共享配置相关八项入口映射与 ready 排除断言通过，四份 MJS 的 ESM 适配语法解析通过；以原中文检查器逐行判定段执行四份候选文件，零失败。上述局部结果不等于原生 Node/Vite+、全仓中文和文档验收。正式宿主联合预计 248 项（原 244 + 新增 4，既有 Bash 平台跳过 1），以维护者实际日志为准。

维护者先同步提交，执行 vp check --fix、test:gateway:trust:host、config:check、messages:check、vp check、docs:check、git diff --check，确认正式零警告、零错误和新增四项通过后，再以已保留的原构建报告标准输入独立执行本代 stop:plan。原报告 `.artifacts/gateway-trust-native-tool/build-report-b2813a6a71b94d908f8fe92de7e31e72.json` 必须保持原始字节，先确认 SHA-256，再用 Windows CMD 标准输入重定向传递，避免文本管道改写编码或换行。预期 GATEWAY_TRUST_DUAL_RETAINED_STOP_PLAN、toolDisposition=FAILED_PROBE_EXITED、toolNeverStarted=false、toolExitCode=1、diagnosticOnly=true、resourcesRetained=true、resourcesRemoved=false、数据库访问/写入及全部准入 false，取得本代独立 stopFingerprint、退出 0。该摘要不是停止已执行或永久删除审批；须比对本代完整实际身份，另行确认单次 SIGINT 正常关闭，零退出后再取得新退役摘要。失败保留现场，禁止重试、强制、接管或自动清理，不复用旧入口或摘要，不重跑探针。

协作容器 Node 22.16.0 可用，但 GitHub 直连 DNS 失败，未恢复完整仓库，pnpm/Vite+ 不可用；错误复盘全文重新取得并逐节筛查相关条目，未逐段人工通读。未执行真实 Docker/数据库操作、未停止或删除资源、未签发实际停止或退役摘要。独立 OOM 复现容器继续保留；E-296 修正后实机、原生 SCRAM、后续空库及全部生产准入仍待验收。PR #308 保持 Draft、Assignee adui-dev，不合并、不改变路线。

#### 2026-12-14 · A9-07c3b2 E-300 原构建报告标准输入摘要与磁盘摘要区分

维护者 Windows 实际快进至 `f2b98f73`，完成宿主联合专项 248 项（247 通过、1 项既有 Windows Bash 平台跳过、零失败、取消，15942.3343ms），新增四项及原 OOM 七项全部通过；11 个共享配置消费端、790 个中文文案文件、943 个格式文件及 754 个 Vite+ 受检文件零警告错误、114 份 Markdown 和 Git 差异检查通过。随后实际远端 `1726da34967903400f77f6e48f83545a381863ef` 的两文件差异经核对仅为参数及字符串拼接换行，未发现行为或断言变化。关闭本代固定入口代码质量专项，不重复宿主联合检查。

真实停止计划未启动：维护者执行 §11.8.126 的人工磁盘 Get-FileHash 前置门禁，原报告存在但磁盘 SHA-256 不等于预期，脚本在进入 CMD、正式 CLI 和 Docker 前抛错。实际磁盘摘要未输出，尚不确定具体字节差异。复核 §11.8.104 等历史报告、HARNESS 的 Get-Content -Raw 管道及正式 CLI 的 readOriginalReport：固定 `95cb540c79ee34ff43128b5d9d390fce9db9dbeb7b4bcc0a73e6e2ddc502611f` 来自实际标准输入 Buffer 的 SHA-256，而非已核验的磁盘文件摘要。上一批将两者视为相同并改用 CMD 文件重定向是验收方法错误。文本管道编码、结尾换行是候选解释，尚未实机证实，不推定原文件未变或报告损坏。

撤回新增的磁盘摘要必须等于固定输入摘要的人工条件。不修改正式 CLI、固定目标、SHA-256 或原报告，不增加白名单、不重写或重建报告。恢复原 Get-Content -Raw 标准输入路径，Node 用原 2 MiB 边界读取实际字节，输出独立磁盘摘要、输入长度、输入摘要及匹配结果。仅非空、未超限且固定 SHA-256 精确匹配时，将同一 Buffer 直接传入现有固定 CLI 的 `--failed-probe-hostconfig --plan-stop`，不经第二次文本编码；CLI 仍独立核验摘要、原回执、镜像与当前现场。不匹配即退出，不猜测变换、不回显报告正文、不访问 Docker。

本轮协作 Linux Node 22.16.0 实际运行六项独立子进程夹具，均通过：真实固定预期与合成输入不匹配、空输入、匹配字节原样转交、额外换行拒绝、子进程非零退出传播、超过 2 MiB 拒绝。成功夹具核对中文与 CRLF 输入的长度、SHA-256 和完整十六进制字节，四项拒绝均无子进程；子进程为固定测试替身，未调用真实 CLI 或 Docker。测试程序 LF 文件 SHA-256 为 `c1f09e344a7448d74348ad94ed555a120533c8776f086efc9bdb1fa783de2485`，仅绑定本轮局部测试程序，不作为正式原报告摘要。协作环境无 pwsh、pnpm、Vite+，未验证 Windows 管道或全仓质量。

本轮仅更新验收文档，未修改正式代码、依赖、锁文件或审批规则；错误复盘全文重新取得并筛查相关条目，未逐段通读。原 Draft #308、Assignee adui-dev 保持。E-300 实际输入及本代只读停止计划待验收；独立停止、永久退役仍需各自确认。未执行真实 Docker、数据库访问、写入或资源处置；独立 OOM 复现容器继续保留，不合并，不重复已通过的宿主专项。

#### 2026-12-14 · A9-07c3b2 E-300 Windows 标准输入及本代只读停止计划验收通过

维护者 Windows 实际快进 `1726da34` 至 `8ceea4c5b9ca412040afc97dffb18c95e8fc66c2`，`docs:check` 114 份 Markdown 通过。原报告磁盘 SHA-256 `4629a4f7a8b5b3e478f06d0de65ef1ea0b9909c3a13b13ebf209a8c20127812e`，PowerShell 输出编码 utf-8；实际 Node 标准输入 1361 字节、SHA-256 `95cb540c79ee34ff43128b5d9d390fce9db9dbeb7b4bcc0a73e6e2ddc502611f`、expectedMatched=true。经原 Buffer 转交，正式固定 CLI 返回 GATEWAY_TRUST_DUAL_RETAINED_STOP_PLAN，最终退出 0。证实两种摘要不同，关闭 E-300 验收方法问题；未比较具体差异字节，不推定磁盘报告曾被修改或确定换行差异原因。不再重复已经通过的宿主 247/248（1 既有平台跳过）专项。

计划对应创建代次 `0b5c1577b9e24bbf852462c166380c09`、数据库 ID `ee41cfeb22786ec532af3e3119bdf5a1285b35e3d4ed15c6f31da6e4ecca7cb9`、工具 ID `d88652e6cdc23dbc1dd58893de35873b62c190e23a30d6376d0b26fdffbf1544`、网络 ID `15130eec8382106e1875713b96a248fba86ae84368b4280d26f67af5e6e5cb2c`、卷 adui-scada-gateway-trust-data、数据库启动 UTC 2026-12-14T03:15:00.441736873Z、工具起止 UTC 2026-12-14T03:15:22.425370535Z / 2026-12-14T03:15:24.728086839Z；与 §11.8.126 固定选择器一致。报告数据库镜像 sha256:3fb624f672a1cb628d0bdc0f533cffad31345421eedf16ab1f85ed1ea0d07d2e、工具镜像 sha256:09e3758be961e89b9109b7fcceffc62ff47b871db8fb7130fff4da0f5532429e、构建元数据 sha256:4aafb9c060c0a3ca5f7f317c5cacb721dda40da9e6b031db5c269dfe75761f60、原报告输入摘要均留档。toolDisposition=FAILED_PROBE_EXITED、toolNeverStarted=false、toolExitCode=1、diagnosticOnly=true、resourcesRetained=true、resourcesRemoved=false，数据库访问、写入、认证、集群登记与全部准入仍为 false。实际 stopFingerprint 为 `27f9647c3688246b660b8cbac6b98b4d7d0c2b917bf07138e510453204e9817f`，仅用于本代停止，不能用于退役。

维护者同意继续直接修改仓库。下一步仅准备本代独立实际停止：在原 Windows 仓库根目录独占本机 Docker，以 §11.8.127 已实测的输入包装器再次校验同一 Buffer，仅调用固定 CLI 的 `--failed-probe-hostconfig --stop --confirm-stop-retained-failed-probe-lab 27f9647c3688246b660b8cbac6b98b4d7d0c2b917bf07138e510453204e9817f`。正式入口再次审核原回执、镜像、完整现场，重算并核对本代停止摘要，匹配后仅对固定数据库发送一次 SIGINT，等待零退出并复核全部保留资源；预期 GATEWAY_TRUST_DUAL_RETAINED_LAB_STOPPED、containerStopped=true、containerExitCode=0、toolExitCode=1、toolNeverStarted=false、postgresMayFlushData=true、resourcesRetained=true、resourcesRemoved=false、最终退出 0。PostgreSQL 快速正常关闭可能刷写本代专用卷，databaseWritten=false 仅表示处置入口未执行 SQL 写入。任一拒绝、超时或身份漂移保留现场，禁止重试、升级信号、强制删除、重建或接管。实际停止成功并取得完整结果后，才可生成独立只读永久退役计划；须以新 retirementFingerprint 另行确认，按工具容器、数据库容器、专用卷、专用内部网络四阶段精确退役。保留镜像、原构建证据、独立 OOM 复现容器、其他资源及根 .env。

本轮只补录维护者实际日志和审查现有 package.json、固定选择器、确认解析、CLI 与编排器，不修改正式代码、依赖、锁、Schema、镜像、摘要或审批门禁。错误复盘全文已取得并筛查相关条目，未逐段通读；本轮不编写正式代码，不执行新的宿主回归、Vite+ 或全仓文档检查，不访问维护者本机 Docker，不执行停止、删除、数据库访问、认证或写入。E-296 修正后双容器实机、原生 SCRAM、空库预览、业务十二表与生产准入仍未验收。保持 PR #308 Draft、Assignee adui-dev，不合并、不改变路线。

#### 2026-12-14 · A9-07c3b2 本代 HostConfig 失败现场真实独立停止通过

维护者同意继续并在 Windows 实际执行 §11.8.128 固定独立停止命令，快进 `8ceea4c5` 至 `299d43924e707459783529abf60aa1ebfdcc7197`，`docs:check` 114 份 Markdown 通过。原报告磁盘 SHA-256 `4629a4f7a8b5b3e478f06d0de65ef1ea0b9909c3a13b13ebf209a8c20127812e`、PowerShell 输出编码 utf-8；实际标准输入仍为 1361 字节、SHA-256 `95cb540c79ee34ff43128b5d9d390fce9db9dbeb7b4bcc0a73e6e2ddc502611f`、expectedMatched=true。同一 Buffer 转交固定选择器与停止确认，使用本代 stopFingerprint `27f9647c3688246b660b8cbac6b98b4d7d0c2b917bf07138e510453204e9817f`。正式 CLI 返回 GATEWAY_TRUST_DUAL_RETAINED_LAB_STOPPED、containerStopped=true、containerExitCode=0、toolDisposition=FAILED_PROBE_EXITED、toolNeverStarted=false、toolExitCode=1、postgresMayFlushData=true、resourcesRetained=true、resourcesRemoved=false。维护者粘贴的末行仅显示“本代独立停止退出码：”，数字未完整留档；原命令仅在 Node 退出码为 0 时进入该成功输出分支。依据完整成功 JSON、数据库零退出、已进入成功分支及固定编排器的停止后复核契约，关闭本代独立停止，不重复发送信号；不冒称末行数字已独立取得。

实际报告创建代次 `0b5c1577b9e24bbf852462c166380c09`、数据库 ID `ee41cfeb22786ec532af3e3119bdf5a1285b35e3d4ed15c6f31da6e4ecca7cb9`、工具 ID `d88652e6cdc23dbc1dd58893de35873b62c190e23a30d6376d0b26fdffbf1544`、网络 ID `15130eec8382106e1875713b96a248fba86ae84368b4280d26f67af5e6e5cb2c`、卷 adui-scada-gateway-trust-data、数据库启动 UTC 2026-12-14T03:15:00.441736873Z、工具起止 UTC 2026-12-14T03:15:22.425370535Z / 2026-12-14T03:15:24.728086839Z，及数据库镜像 sha256:3fb624f672a1cb628d0bdc0f533cffad31345421eedf16ab1f85ed1ea0d07d2e、工具镜像 sha256:09e3758be961e89b9109b7fcceffc62ff47b871db8fb7130fff4da0f5532429e、构建元数据 sha256:4aafb9c060c0a3ca5f7f317c5cacb721dda40da9e6b031db5c269dfe75761f60、原构建报告输入摘要，均与 §11.8.128 已审查计划一致。实际 databaseAccessed、databaseWritten、resourcesCreated、clusterIdentityVerified、databaseAuthenticated、recordRecreated、reusableSession、startupAdmitted、databaseAdmissionPassed、planAdmitted、databaseWriteAdmitted、productionAdmitted 均为 false。databaseWritten=false 仅表示固定处置入口未执行 SQL 写入，正常关闭可能刷写实验卷，不证明物理零写入。

下一步仅执行同一固定选择器的独立只读永久退役计划 `--failed-probe-hostconfig --plan-retirement`（对应 package.json 入口 `db:prisma8:gateway:lab:dual:failed:hostconfig:retire:plan`），沿用原 Windows 仓库根目录、独占本机 Docker 和 §11.8.127 已实机验证的有界标准输入 Buffer 校验。正式 CLI 重新审核原回执、镜像及同代次完整退出态；编排器以两次一致的真实宿主投影、数据库零退出、工具固定非零退出和独立 retire 用途计算新摘要，仅返回 GATEWAY_TRUST_DUAL_RETAINED_RETIREMENT_PLAN、diagnosticOnly=true、toolDisposition=FAILED_PROBE_EXITED、toolExitCode=1、resourcesRetained=true、resourcesRemoved=false、新 retirementFingerprint 和退出 0；现有计划报告不单列 containerExitCode，退出态由内部 requireFull 审核。只读计划可能涉及原有镜像临时归档的创建和回收，不执行容器停止、删除、SQL、认证或数据库写入。不得以旧 stopFingerprint 替代新退役摘要，不复用其他代次；本轮尚未取得新摘要，永久删除须在维护者收到实际计划并独立确认后才可推进。四阶段退役仅限本代工具容器、数据库容器、专用卷、专用内部网络；保留两镜像、构建证据、独立 OOM 复现容器、根 .env 及其他资源。失败保留现场，不重试、升级信号、强制清理、重建或接管。

本轮只补录维护者实际停止证据并复核现有固定选择器、CLI、宿主 Reader、退出态比较、分用途指纹、编排器与 package.json，不修改正式代码、依赖、锁、Schema、镜像、固定摘要或审批门禁。错误复盘全文已重新取得并筛查相关条目，未逐段通读；不开始代码修改。未执行新的宿主专项、正式 Vite+ 或全仓文档检查，不访问维护者本机 Docker，不实际停止、删除或访问数据库。不重复已通过的 248 项宿主专项（247 通过、1 既有平台跳过），E-300 继续关闭。E-296 修正后真实双容器复验、原生 SCRAM、空库预览、业务十二表、完整 ACL 与生产准入仍未验收。PR #308 保持 Draft、Assignee adui-dev，不合并、不改变路线。

#### 2026-12-14 · A9-07c3b2 本代 HostConfig 失败现场真实永久退役计划通过

维护者 Windows 实际执行 §11.8.129 独立只读永久退役计划，快进 `299d4392` 至 `f19b6c896f4150d18b301351763736878812b6d7`，`docs:check` 114 份 Markdown 通过。原报告磁盘 SHA-256 `4629a4f7a8b5b3e478f06d0de65ef1ea0b9909c3a13b13ebf209a8c20127812e`、PowerShell 输出编码 utf-8；Node 实际标准输入 1361 字节、SHA-256 `95cb540c79ee34ff43128b5d9d390fce9db9dbeb7b4bcc0a73e6e2ddc502611f`、expectedMatched=true。正式 CLI 返回 GATEWAY_TRUST_DUAL_RETAINED_RETIREMENT_PLAN、diagnosticOnly=true、toolDisposition=FAILED_PROBE_EXITED、toolNeverStarted=false、toolExitCode=1、resourcesRetained=true、resourcesRemoved=false，最终退出码 0。本代新 retirementFingerprint 为 `a91aefb8bc6846e8d2bad3cda5cbcc0d200f9776b50ba2969f75434b826dd3ca`，与已使用的 stopFingerprint `27f9647c3688246b660b8cbac6b98b4d7d0c2b917bf07138e510453204e9817f` 分属不同用途；本轮仅关闭真实只读退役计划，不将摘要生成视为永久删除完成。

实际报告创建代次 `0b5c1577b9e24bbf852462c166380c09`、数据库 ID `ee41cfeb22786ec532af3e3119bdf5a1285b35e3d4ed15c6f31da6e4ecca7cb9`、工具 ID `d88652e6cdc23dbc1dd58893de35873b62c190e23a30d6376d0b26fdffbf1544`、网络 ID `15130eec8382106e1875713b96a248fba86ae84368b4280d26f67af5e6e5cb2c`、卷 adui-scada-gateway-trust-data、数据库启动 UTC 2026-12-14T03:15:00.441736873Z、工具起止 UTC 2026-12-14T03:15:22.425370535Z / 2026-12-14T03:15:24.728086839Z，及数据库镜像 sha256:3fb624f672a1cb628d0bdc0f533cffad31345421eedf16ab1f85ed1ea0d07d2e、工具镜像 sha256:09e3758be961e89b9109b7fcceffc62ff47b871db8fb7130fff4da0f5532429e、构建元数据 sha256:4aafb9c060c0a3ca5f7f317c5cacb721dda40da9e6b031db5c269dfe75761f60、原构建报告输入摘要，均与 §11.8.128～129 已审查报告及固定选择器的相应字段一致。实际 databaseAccessed、databaseWritten、resourcesCreated、clusterIdentityVerified、databaseAuthenticated、recordRecreated、reusableSession、startupAdmitted、databaseAdmissionPassed、planAdmitted、databaseWriteAdmitted、productionAdmitted 均为 false。计划成功由正式 requireFull 门禁核验数据库零退出、PID 为 0、工具固定退出 1、无 OOM/错误及精确名册；计划 JSON 不单列数据库退出码，不将未输出字段伪作本次日志。

维护者在收到本代实际只读永久退役计划后同意继续。§11.8.126 已记录本代专用实验数据卷可永久丢弃且无需备份的范围；本轮仅准备由维护者本人在原 Windows 仓库根目录、独占本机 Docker 时显式执行的独立确认命令 `--failed-probe-hostconfig --retire --confirm-delete-disposable-retained-failed-probe-lab a91aefb8bc6846e8d2bad3cda5cbcc0d200f9776b50ba2969f75434b826dd3ca`，不代为执行，不扩大授权。沿用 §11.8.127 已实机验证的同一有界标准输入 Buffer 门禁及原 CLI，不修改原报告或其固定摘要。正式入口在任何删除前重新审核原回执、镜像、完整退出态和实际名册，双次稳定读取并重算独立 retire 用途摘要；仅完全匹配时按固定工具容器、零退出数据库容器、专用数据卷、专用内部网络顺序执行四次非强制删除，每步前后双次复核且严格核验剩余资源。第三步将永久丢弃该专用实验卷数据，不涉及任何其他卷、正式数据库、两镜像、原构建证据、独立 OOM 复现容器或根 .env；若当前不再同意丢弃该卷，不得执行。任何拒绝、超时、漂移或部分删除保留剩余现场，不重试、不跳步、不强制、不另行手工清理、不重建或接管。成功预期 GATEWAY_TRUST_DUAL_RETAINED_LAB_REMOVED、resourcesRemoved=true、resourcesAbsent=true、toolRemoved=true、databaseRemoved=true、volumeRemoved=true、networkRemoved=true、imagesRetained=true、originalBuildEvidenceRetained=true、dataVolumeContentVerified=false、最终退出 0。该结果仅证明本代固定退役完成，不构成业务数据验证、数据库认证或生产准入。只有取得并审核实际成功报告后，方可独立评审下一代 OOM 修正后真实双容器复验，不自动重跑。

本轮只补录维护者实际只读计划证据并核对现有固定选择器、CLI、宿主 Reader、退出态审核、分用途指纹、四阶段编排与 package.json，不修改正式代码、依赖、锁、Schema、镜像、固定摘要或审批门禁。错误复盘全文已重新取得并筛查相关条目，未逐段通读；不开始正式代码修改。未执行新的宿主专项、正式 Vite+ 或全仓文档检查，不访问维护者本机 Docker，不实际删除、停止或访问数据库。不重复已通过的 248 项宿主专项（247 通过、1 既有平台跳过），E-300 继续关闭。E-296 修正后真实双容器复验、原生 SCRAM、空库预览、业务十二表、完整 ACL 与生产准入仍未验收。PR #308 保持 Draft、Assignee adui-dev，不合并、不改变路线。

#### 2026-12-14 · A9-07c3b2 本代 HostConfig 失败现场真实永久退役完成及 E-296 修正后双容器复验

维护者明确同意继续并在 Windows 实际执行 §11.8.130 本代固定永久退役命令，快进 `f19b6c89` 至 `2de435299eb31b8b9020e77e2a912f0ba7288138`，`docs:check` 114 份 Markdown 通过。原报告磁盘 SHA-256 `4629a4f7a8b5b3e478f06d0de65ef1ea0b9909c3a13b13ebf209a8c20127812e`、PowerShell 输出编码 utf-8；实际标准输入 1361 字节、SHA-256 `95cb540c79ee34ff43128b5d9d390fce9db9dbeb7b4bcc0a73e6e2ddc502611f`、expectedMatched=true，以同一 Buffer 传递正式入口及独立退役摘要 `a91aefb8bc6846e8d2bad3cda5cbcc0d200f9776b50ba2969f75434b826dd3ca`。实际返回 GATEWAY_TRUST_DUAL_RETAINED_LAB_REMOVED、resourcesRemoved=true、resourcesAbsent=true、toolRemoved=true、databaseRemoved=true、volumeRemoved=true、networkRemoved=true、imagesRetained=true、originalBuildEvidenceRetained=true、dataVolumeContentVerified=false、最终退出 0。关闭本代真实四阶段永久退役及固定资源无残留专项，不重复清理、不复用本代操作摘要；卷内容未验证或备份，不推定物理安全擦除。

实际报告创建代次 `0b5c1577b9e24bbf852462c166380c09`、数据库 ID `ee41cfeb22786ec532af3e3119bdf5a1285b35e3d4ed15c6f31da6e4ecca7cb9`、工具 ID `d88652e6cdc23dbc1dd58893de35873b62c190e23a30d6376d0b26fdffbf1544`、网络 ID `15130eec8382106e1875713b96a248fba86ae84368b4280d26f67af5e6e5cb2c`、卷 adui-scada-gateway-trust-data、数据库启动 UTC 2026-12-14T03:15:00.441736873Z、工具起止 UTC 2026-12-14T03:15:22.425370535Z / 2026-12-14T03:15:24.728086839Z，及数据库镜像 sha256:3fb624f672a1cb628d0bdc0f533cffad31345421eedf16ab1f85ed1ea0d07d2e、工具镜像 sha256:09e3758be961e89b9109b7fcceffc62ff47b871db8fb7130fff4da0f5532429e、构建元数据 sha256:4aafb9c060c0a3ca5f7f317c5cacb721dda40da9e6b031db5c269dfe75761f60、原构建报告输入摘要均与 §11.8.128～130 报告及固定选择器一致。toolDisposition=FAILED_PROBE_EXITED、toolNeverStarted=false、toolExitCode=1，databaseAccessed、databaseWritten、resourcesCreated、clusterIdentityVerified、databaseAuthenticated、recordRecreated、reusableSession、startupAdmitted、databaseAdmissionPassed、planAdmitted、databaseWriteAdmitted、productionAdmitted 均为 false。本代处置不包括独立 OOM 复现容器 59741c48b9958eaf0490d153e9ebae06d677eeb4cca58ce9812fd4aac72a1955；不宣称本轮独立复查该容器或其他 Docker 项目。

维护者提交实际成功报告并同意继续。依据 §11.8.124～130 已完成的单容器真实转换取证、定向修正、正式 Windows 质量及本代退役，下一步仅准备由维护者本人在原 Windows 仓库根目录、独占本机 Docker 时显式执行一次的固定双容器入口 `scripts/gateway-trust-db-dual-run.mjs --confirm-create-gateway-trust-dual-resources --confirm-bootstrap-gateway-trust-dual-database --confirm-start-gateway-trust-dual-probe`（package.json 对应 `db:prisma8:gateway:lab:dual:probe`）。沿用 §11.8.127 已实机验证的标准输入 Buffer 及原固定 SHA-256；直接以 Node 启动实际 MJS 并传入三项完整确认，避免再次经过文本管道。该入口确实创建全新独占网络、卷和两个容器、引导 PostgreSQL 19 专用实验空库并运行固定原生 Node 探针；引导涉及实验数据库访问与必要持久写入，不是业务 Schema 初始化。正式入口独立审核原回执、已评审工具镜像及数据库镜像、空资源名册，在批准及凭据准备后再次复核，新的创建代次不得复用已退役资源身份或旧处置摘要。不重建镜像、不更改正式数据库、根 .env 或其他项目；不执行业务十二表 DDL/DML、检查角色授权、真实设备或生产操作。

已核对当前 gateway-trust-db-host.mjs（Blob 02ad09d2249c78da991457880036b8a590b260a6）与 gateway-trust-db-native-lifecycle.mjs（Blob 2064b588ef5c5bfb5b56a575f97023921ecb6e33），仍为 §11.8.124 定向候选；仅在 created→running 同一工具及同一端口的两次固定能力证据均成立（Engine 29.10.1/API 1.57/GitCommit 54cd494/linux/amd64/cgroup v2/OomKillDisable 支持=false）时，比较副本允许 OomKillDisable=false→null，不改变原始快照或指纹，不放宽其他 HostConfig 字段、运行→退出过渡或任何安全门禁。若实际环境漂移导致证据不足，保持原拒绝，不扩大兼容范围。此前 248 项宿主专项 247 通过、1 既有平台跳过及 OOM 七项回归已经取得，不重复。

成功预期 GATEWAY_TRUST_DUAL_LAB_PROBE_COMPLETE、limitedNonProductionOperationsConfirmed=true、databaseBootstrapHandoff=true、toolCreationVerified=true、toolProbeCompleted=true、toolExitSnapshotMatched=true、databaseLocalAttachmentClosed=true、hostSecretLeaseReleased=true、resourcesCreated=true、experimentDatabaseInitialized=true、databaseAccessed=true、databaseWritten=true、最终退出 0；resourcesRemoved、businessSchemaWritten、databaseAuthenticated、databaseBackendsReclaimed、remoteRuntimeAfterDetachVerified、reusableSession、runtimeIsolationVerified、baselineCatalogVerified、baselineAclVerified、layerDigestsVerified、imageContentVerified、imageSecurityVerified、toolImageApproved 及全部准入仍 false。实际入口成功报告不输出单独的 OOM 转换命中标志或新资源完整 ID，不把探针通过等同于证明本次必经兼容分支或历史失败唯一根因。成功仍保留新现场，不声称关闭本地附着后远端数据库仍运行或已经回收；须独立核查真实状态与身份后再评审原生同连接 SCRAM。若失败，仅保留完整固定脱敏主阶段、数据库/工具子阶段、管道阶段、回收证据及适用工具过渡拒绝标签；不打印原始 inspect、口令或环境，不重试、停止、自动删除、重建或接管，不复用旧代次。

本轮只补录维护者实际退役证据，复核现有 package.json、双容器固定入口、三项确认解析、有限镜像评审、宿主 OOM 定向比较、原报告读取和编排结果契约；不修改正式代码、依赖、锁、Schema、镜像、固定摘要或审批门禁。错误复盘全文已重新取得并筛查相关条目，未逐段通读；不开始正式代码修改。未执行新的宿主专项、正式 Vite+ 或全仓文档检查，不访问维护者本机 Docker，不实际创建、引导、停止、删除、访问或写入数据库。E-300 继续关闭；E-296 修正后真实双容器、原生 SCRAM、45 项空库新增对象预览、业务十二表、完整 ACL、事务及生产准入仍待验收。PR #308 保持 Draft、Assignee adui-dev，不合并、不改变路线。

#### 2026-12-14 · A9-07c3b2 E-296 修正后真实双容器复验通过及成功现场只读取证

维护者 Windows 实际执行 §11.8.131 原构建报告标准输入及三项独立确认，快进 `2de43529` 至 `756a49b41ea991a1eca89ae7a4553cd829c7d59b`，`docs:check` 114 份 Markdown 通过；磁盘 SHA-256 `4629a4f7a8b5b3e478f06d0de65ef1ea0b9909c3a13b13ebf209a8c20127812e`、PowerShell 输出编码 utf-8、实际标准输入 1361 字节及固定 SHA-256 `95cb540c79ee34ff43128b5d9d390fce9db9dbeb7b4bcc0a73e6e2ddc502611f`、expectedMatched=true。正式入口返回 GATEWAY_TRUST_DUAL_LAB_PROBE_COMPLETE、databaseBootstrapHandoff=true、toolCreationVerified=true、toolProbeCompleted=true、toolExitSnapshotMatched=true、databaseLocalAttachmentClosed=true、hostSecretLeaseReleased=true、limitedNonProductionOperationsConfirmed=true、resourcesCreated=true、resourcesRemoved=false、experimentDatabaseInitialized=true、databaseAccessed=true、databaseWritten=true、最终退出码 0。按实际成功契约关闭 E-296 修正后真实双容器运行及退出路径阻塞，保留 §11.8.124 独立单容器真实 OOM 证据和正式宿主 247/248（1 既有平台跳过）质量；不重复启动或重建镜像。成功报告不单列本次 OOM 兼容分支命中标志及新资源 ID，不追认历史原始前后快照或唯一根因。

实际原生工具 nativeImageId 和 nativeTargetDigest 均为 sha256:09e3758be961e89b9109b7fcceffc62ff47b871db8fb7130fff4da0f5532429e，nativeManifestDigest=sha256:e9947f0a7b20efad7b43c0f4434aa8b067f393f26685247b84eadc811182139e，nativeConfigDigest=sha256:d68d5886e2ad2cd9ed76fd3441b4748c987a0c5d4de168388473ed55d1398498，buildMetadataDigest=sha256:4aafb9c060c0a3ca5f7f317c5cacb721dda40da9e6b031db5c269dfe75761f60；buildMetadataBound、retainedEvidenceRechecked、localImageIdentityBound、archiveReclaimed 均 true，与固定评审身份一致。layerDigestsVerified、imageContentVerified、imageSecurityVerified、toolImageApproved、remoteRuntimeAfterDetachVerified、reusableSession、databaseAuthenticated、databaseBackendsReclaimed、businessSchemaWritten、runtimeIsolationVerified、baselineCatalogVerified、baselineAclVerified、startupAdmitted、databaseAdmissionPassed、planAdmitted、databaseWriteAdmitted、productionAdmitted 均 false。实际引导写入仅为专用实验库，不属于业务十二表初始化。

维护者同意继续。依 §11.8.131 成功后独立观察边界，本轮仅准备一次新代次有限 Docker 目录观察。现有 `db:prisma8:gateway:lab:dual:observe` 的 reviewIdentity 明确要求数据库 running 且工具退出 1，不适用于本次成功工具退出 0；单容器 diagnose-retained、空资源预检和旧固定退役入口均不适用于当前成功双容器。不修改这些门禁。复用仓库现有 createLocalDockerRunner 的 Windows 本机命名管道校验，查询固定两容器、网络、卷及引擎的有限字段；同一进程两次稳定读取，核对新创建标签、原容器镜像引用、项目和创建标签名册、唯一卷引用、网络成员及未发布端口；数据库正常运行与正常退出均可如实观察，工具应为零退出。仅回显固定安全字段、完整资源 ID、时间和检查布尔值，不输出原始 inspect、环境、凭据、路径或日志，不调用 exec、top、SQL、start、stop、rm、pull 或 build。本次目录观察不需要原构建报告再次输入，也不签发任何操作授权或恢复原 WeakMap、附着及已回收的凭据租约。新代次及其卷未获得永久丢弃授权；保留独立 OOM 复现容器、两镜像、构建证据、根 .env 及其他资源。

预期 GATEWAY_TRUST_DUAL_POST_PROBE_OBSERVATION、stable=true、matched=true、rosterMatched=true、databaseLifecycleMatched=true、toolLifecycleMatched=true、networkMatched=true、portsMatched=true、readOnly=true、diagnosticOnly=true，数据库当前状态可为 running 或正常 exited，工具 exited/exitCode=0，输出新创建代次、完整 ID、实际起止时间、卷创建时间与退出码 0。matched 仅指本命令列明的有限目录条件，不等同于完整宿主安全门禁、镜像内容验证、远端 PostgreSQL 主进程就绪、集群认证、后端回收或准入；container Image 引用不是独立平台镜像复验。不匹配、异常状态、漂移或查询失败保留现场及脱敏结果，不重复执行、不接管、不重新引导、不重跑固定探针。取得新身份与实际状态后，另行评审原生同连接 SCRAM 的同进程新租约、真实身份与回收闭环；原租约不可复用。

本轮仅文档更新并复核当前正式源码，错误复盘全文重新取得、程序化分节筛查并核对相关 E-294～300 条目，未逐段通读，不修改仓库正式代码、依赖、锁、Schema、镜像或审批门禁。HARNESS 的一次性只读命令以同一程序正文在协作 V8 中去除两个 import 后使用固定端口与深比较替身验证七种场景（正常运行、正常退出、两读漂移、已退役代次拒绝、工具非零退出、额外项目容器、查询失败脱敏），7/7；不代表原生 Node ESM、真实 Docker 模板解析、Windows 或完整宿主验证。未访问维护者本机 Docker，未运行新正式宿主回归、Vite+ 或全仓 docs:check，未创建、启动、停止、删除资源或访问数据库。E-296 实机路径已通过，实际新代次远端状态、原生 SCRAM、45 项空库新增对象预览、业务十二表、完整目录 ACL、事务与生产准入仍待验收。PR #308 保持 Draft、Assignee adui-dev，不合并、不改变路线。

#### 2026-12-14 · A9-07c3b2 E-301 成功现场引擎只读取证修正（待实机复验）

维护者 Windows 快进 `756a49b4` 至 `3fd48cd7138c5dee3b6e6398a11a0bdfb4b34d43`，实际 `docs:check` 114 份 Markdown 通过；执行 §11.8.132 一次性成功现场只读观察，报告“引擎只读查询”失败，退出 1，未取得新代次 JSON。该失败发生在资源目录检查之前，不推翻已通过的 E-296 双容器运行及退出路径，也不证明数据库已停止、启动或可连接。

核对仓库 `scripts/gateway-trust-db-native-lifecycle.mjs` 及此前实机 §11.8.123：`version --format '{{json .Server}}'` 解析后使用 `server.ApiVersion`；Docker CLI 上游 Go `serverVersion` 字段是 `APIVersion`，JSON 标签才是 `ApiVersion`（[上游源码变更 bff56f04](https://github.com/docker/cli/commit/bff56f04935b5b4ec08511d15aba732204ff1278)）。原 `.Server.ApiVersion` 模板访问错误可在 Go text/template 独立结构体夹具确定复现；实际 Windows 脱敏日志未保留 Docker stderr，不将该证据冒称 Windows 唯一失败原因。恢复已实机通过的整段 Server JSON 读取，并仅投影原五个版本字段，要求三项版本字符串类型，分开版本与能力查询阶段，不回显原始 JSON 或异常。另将 `len .HostConfig.PortBindings` 改为原宿主惯用 JSON 投影及 JS 显式 null/空对象校验；端口字段也必须为 null 或对象且无发布，拒绝缺失、数组及非空绑定。此为预防性修正，非本次 Windows 已观察到的第二个故障。其他身份、生命周期、两次稳定性、名册、网络及准入门禁不变。

协作 Linux Node 22.16.0 由维护者实际粘贴的原围栏提取同一正文，原生 `node --check` 通过；新围栏 LF 正文 FNV-1a（UTF-16 码元）`5320c386` 与本地执行候选一致。独立 Go text/template 夹具实际拒绝旧字段、正确输出新 Server JSON，并正确投影 null、空和非空绑定；不是完整 Docker CLI/Windows 实测。原生 Node ESM 子进程使用固定 Docker runner 替身执行 13/13：正常运行、正常退出、双读漂移、已退役代次、工具非零、额外容器、版本查询失败、版本 JSON 失败、能力查询失败、API 缺失、非空绑定、非法绑定、端口发布，均符合退出/脱敏及适用的只读状态契约。未执行真实 Docker 或全仓正式质量链。

本轮只修订 HARNESS 原一次性观察围栏及关联证据文档；错误复盘全文已重新取得并核对相关尾部记录，未逐段通读，不修改正式 MJS、package.json、依赖、镜像、Schema、固定摘要、生产门禁或路线。允许维护者仅执行本修正版独立只读观察一次；无需原报告、构建、248 项宿主回归或双容器探针。仍须返回完整 JSON、退出 0；失败保留现场、不再次重试、不启动、停止、删除、引导、接管、访问数据库或复用凭据。新代次身份、远端实际状态、原生同连接 SCRAM、空库预览、业务十二表、完整 ACL、事务与准入仍未验收；原 PR #308 保持 Draft、Assignee adui-dev、不合并。

#### 2026-12-14 · A9-07c3b2 E-301 实机关闭及保留成功代次原生认证设计

维护者 Windows 已在 `1c191834a156240618f67e70de35691e028a9c9e` 快进并完成 114 份 Markdown 检查。随后直接复制的围栏仍为旧版本，未执行修正版；PowerShell 文本提取校验又在“观察程序不是 E-301 修正版”处拒绝，未进入 Docker 查询，具体失败条件未输出，不认定中文编码是唯一原因。维护者改用 Node 直接读取固定 Git Blob 原始 Buffer，核对 Git SHA-1、HEAD、文档 Blob `43370a3386afcc3deadb2b9d5c3a18c81bdbbd5b`、LF 正文 FNV-1a `5320c386`，以同一 UTF-8 正文 Buffer 传入原生 ESM 子进程，实际输出 VERIFIED、GATEWAY_TRUST_DUAL_POST_PROBE_OBSERVATION 及退出 0。stable、matched、rosterMatched、databaseLifecycleMatched、toolLifecycleMatched、networkMatched、portsMatched、readOnly、diagnosticOnly 均 true；resourcesCreated、resourcesRemoved、resourcesStarted、resourcesStopped、databaseAccessed、databaseWritten、reusableSession、databaseAuthenticated、productionAdmitted 均 false。关闭 E-301 修正版实机及 E-302 验收提取路径阻塞，不重复观察、原探针或引导。

实际创建代次 `69f7cf837d51a25cf627bbfa91a452eb`，数据库 ID `8ba2601f11b7e770aae7df1cb1c5f0905851bb2a3199db1edc95ad81f02ce45b`（镜像 `sha256:4ea94de574c17f0372722806c949757050fbb1cd7648410fe45d6bba275cc00e`），工具 ID `97774ad0433ec17e59de7f723e385a3132d152998eb55ccc9546806f7364c528`（镜像 `sha256:09e3758be961e89b9109b7fcceffc62ff47b871db8fb7130fff4da0f5532429e`），网络 ID `832a139eee3db21528fde8bedb818bf9e2f0dfd797c998de5e78312da272c158`，卷 `adui-scada-gateway-trust-data` 创建 UTC 2026-12-14T07:37:56Z。数据库创建/启动 UTC 2026-12-14T07:38:01.207294797Z / 2026-12-14T07:38:32.555813376Z，running、PID 84108、finishedAt 为零时间、exitCode 0；工具创建/启动/结束 UTC 2026-12-14T07:38:11.749778357Z / 2026-12-14T07:38:55.221218889Z / 2026-12-14T07:38:59.908933127Z，exited、PID 0、exitCode 0。两者 OOM=false、errorFree=true、restartCount=0；internal 网络成员仅上述数据库完整 ID。Engine 29.10.1/API 1.57/GitCommit 54cd494/linux/amd64/cgroup v2/OomKillDisable 支持=false。该报告仅证明观察时刻的有限 Docker 目录及远端容器生命周期，不是当前持续运行保证、数据库主进程就绪、集群身份、认证、空库、后端回收或完整隔离证据，也不签发或恢复运行记录。

已核对现有引导、租约、宿主、psql、固定探针与合成原生认证候选，不能恢复原运行态 WeakMap 或直接运行已退出工具。下一步按 ADR-0080 §11.8.134 开发保留成功代次的独立实际集群登记、一次性受控 owner 凭据内存交接（仅候选，须另行批准）、新认证专用工具身份及同一物理 SCRAM 连接门禁与独立后端回收证明；不改变原探针、镜像、资源或正式权限，不提前执行认证。

本轮仅补录真实观察和源码设计评审。错误复盘全文已重新取得并核对尾部相关记录，未逐段通读；按 AGENTS.md 不修改正式 MJS、依赖、镜像、配置、Schema、现有门禁或路线。重新读取远端源码并核对原文 Blob、观察围栏 FNV 与实测身份格式；未运行新的正式 Node 专项、Vite+、全仓文档检查、真实 Docker、数据库访问或资源操作。独立原生 SCRAM、45 项空库新增对象预览、业务十二表、完整目录 ACL、事务与生产准入继续未验收；本轮不是启动、密码读取、数据库访问、资源处置或合并授权。PR #308 保持 Draft、Assignee adui-dev。

### 2026-12-14 · A9-07c3b2 保留成功代次独立宿主登记候选

本批按 ADR-0080 §11.8.134 固定已取证成功代次 `69f7cf837d51a25cf627bbfa91a452eb`，新增 `scripts/gateway-trust-db-retained-auth-state.mjs` 及五项 Node 回归，并在 `gateway-trust-db-host.mjs` 接入独立 registerGatewayTrustRetainedAuthHost / consumeGatewayTrustRetainedAuthHost。旧运行记录、租约、探针、退役门禁和现有镜像、依赖不变。固定完整数据库、工具、网络 ID、卷创建时间、原标准输入报告 SHA-256 和两容器实际生命周期；复用已评审工具镜像原对象、原回执复验端口、选定平台镜像、引擎能力、registeredSnapshot、工具零退出审核、共享网络来源、PostgreSQL 主进程名和外部引用核验。只计算用途隔离 SHA-256，不输出完整目录、环境、路径、凭据或原始异常。此候选尚未装配真实 CLI 及原回执读取，未签发真实数据库访问、凭据使用或新资源操作许可。

登记与消费分别双次独立读取，指纹必须一致；同一运行端口仅允许尝试登记一次，WeakMap 仅绑定本实例原始冻结对象、原端口和读取器。复制、序列化、跨登记器、跨端口、已消费、漂移及异常拒绝；消费开始即废止原记录，失败不恢复。报告的 clusterIdentityVerified、databaseAuthenticated、databaseAccessed、databaseWritten、databaseBackendsReclaimed、recordRecreated、reusableSession、startupAdmitted、databaseAdmissionPassed、planAdmitted、databaseWriteAdmitted、productionAdmitted 均 false。进程内记录不提供跨进程、外部并发或实际 PostgreSQL 身份认证保证；无真实连接、新凭据交接或第三个容器。下一步完成新宿主完整仓库回归与独立实际集群登记候选，不把宿主证据当作 SCRAM 认证。

协作 Linux Node 22.16.0 两个完整新文件 node --check、原生 node:test 5/5（零失败、取消、跳过）、TypeScript 5.8.3 strict checkJs 通过；模块 Blob d0b887ad48e02864559b2bf7edf2ceea4b9e5681、测试 Blob 3ab68e3ed8c496fb9a3fde3b803444ba3c69dcc9 与本地实测文件一致。宿主新增接线片段 4625 个 UTF-16 码元、FNV-1a 55227227，与实际 Node 片段夹具一致；使用现有宿主依赖替身验证正常登记/消费四读、引擎/生命周期/共享网络/主进程/外部引用拒绝、回执失败、消费漂移，4/4。片段测试不是完整宿主文件或真实 Docker 实测。宿主联合脚本及共享配置精确断言同步加入新专项；未执行 Windows 全仓宿主、Vite+、中文、文档或真实 Docker/数据库操作。错误复盘全文已取得并逐节程序化扫描，结合相关防复发规则和当前源码核查；未声称逐段人工通读或正式质量链通过。PR #308 保持 Draft，不合并。

### 2026-12-14 · A9-07c3b2 保留成功代次独立集群离线候选接线

维护者 Windows 在 `7a00c92c1c5b34446f5eb32d70ff365da4c037eb` 实际独立宿主登记 5/5、Vite+ 945 个格式文件及 756 个受检文件零警告/Lint/TypeScript 错误、共享配置 11 个消费端、中文文案 792 个文件、Markdown 114 份、Git 差异检查退出 0。维护者推送 `b0605acebd3cfda8083805978c6584459bca131b`，远端差异仅 ADR-0080 JSON 数组排版，未发现业务或门禁变化。此前完整宿主联合回归及真实宿主登记仍未执行。

本批完成独立集群离线候选接线：`gateway-trust-db-retained-auth-state.mjs` 在原一次性消费基础上增加 beginCluster 范围，原 WeakMap 记录在查询前永久消费，首尾分别双次读取原指纹（含初次登记共六读），查询失败也执行末次复核，范围结束后禁止恢复。新增 `gateway-trust-db-retained-cluster-state.mjs`，绑定原端口、成功代次、宿主指纹及固定初始查询审核报告，仅接受无符号 64 位十进制集群标识和精确报告结构；并发、重复登记、复制、序列化、跨登记器、换端口及漂移拒绝。消费只返回历史冻结候选，不恢复宿主范围或签发连接许可。

新增 `gateway-trust-db-retained-cluster-session.mjs`，复用 gatewayTrustBootstrap、原成功代次完整数据库 ID、buildGatewayTrustPsqlArgs、listGatewayTrustInitialStatements 与 verifyGatewayTrustInitialConnection。仅向离线连接替身传递冻结的固定参数及语句列表，不装配 startPiped、真实 psql 执行端口或 CLI；不接受操作者指定数据库、角色、SQL 或集群 ID。实际审核器在替身连接上核对同一事务两次安装身份、集群及后端、SCRAM、回环、初始角色/四库/Schema/locale/public ACL/HBA 文件和 23 类空库目录，并确认回滚和传输关闭。宿主 createGatewayTrustRetainedClusterHostCandidate 绑定原私有登记器；候选报告 diagnosticOnly=true，clusterIdentityVerified、databaseAccessed、databaseAuthenticated、databaseWritten、databaseBackendsReclaimed、reusableSession、startupAdmitted、databaseAdmissionPassed、planAdmitted、databaseWriteAdmitted、productionAdmitted 均 false。替身事务证据不证明真实数据库状态、认证或远端后端回收。

协作 Linux Node 22.16.0 重新执行上一轮三个候选完整文件语法、TypeScript 5.8.3 strict checkJs 及原生 Node 7/7（零失败/取消/跳过），三份文件 Git Blob 与本地原件一致。固定初始审核器、空库目录、psql 参数生成器、新装配及宿主新增接线片段的 V8 适配测试 12/12，其中原初始审核 8 项、新接线 4 项（含实际宿主函数片段伪造登记拒绝）；使用离线查询、Node 断言和深比较替身，不是完整 Node 宿主文件、真实 Docker、psql 或 PostgreSQL 实测。新增核心测试接入 test:gateway:trust:host，并同步共享配置精确断言；三项初始接线测试进入原 test:gateway:trust:boundary，一项宿主接线测试进入原宿主用例。正式 Windows/Vite+、全仓中文、配置、文档及完整联合测试待验收。编码前重新取得 2636 行错误复盘全文并程序化逐节筛查相关条目，未完成逐段人工通读。无依赖、锁文件、镜像、数据库 Schema 或既有执行门禁变化。

本批未访问真实数据库、未读取口令、未恢复原凭据租约或运行记录、未创建第三个容器或操作现场。下一步在正式代码质量验收后，独立评审真实集群登记的专项访问授权、固定容器内凭据文件约束、真实 psql 传输与后端回收；未取得实际集群证据前不得进入真实原生认证或写入。原 PR #308 保持 Draft、Assignee adui-dev，不合并，不修改路线。

### 2026-12-14 · A9-07c3b2 E-303 修复与实际集群登记前置审查

维护者 Windows 在 2ad05fa9 格式化工作区实际通过 39/39（宿主 16、初始审核 11、宿主登记 5、集群候选 7；零失败、取消或跳过，1054.903ms），Vite+ 948 个格式文件、759 个受检文件零错误但一条 afterFailure 未使用警告，共享配置 11、中文 795、Markdown 114 及 Git 差异检查通过。远端 6822e966f67372b2f3d8d7ee0346f538934d0f5e 四份文件仅排版差异。新增 E-303，最小删除未使用测试变量，不改断言；协作原生 Node 7/7、语法及使用本地 Node 类型的 TypeScript 5.8.3 strict checkJs/noUnusedLocals 通过，修复 Blob 4ecb4f6afbc2930bb04ea076d4a8fbef9ea15a2f 已核对。正式 Windows 零警告尚待复验。

在正式质量门禁复验前仅完成下一阶段的固定只读实际集群登记设计审查，不增加可执行入口。按 ADR-0080 §11.8.137 将独立宿主与凭据元数据预检、专项实际连接授权、固定 owner 初始事务、独立后端回收证据分开。沿用原成功代次、原标准输入报告摘要、原镜像回执及宿主指纹；不复用历史离线候选或旧租约作为授权。引导源码固定 owner pgpass 的理论字节数为 117，实际文件存在、权限、tmpfs、单链接及内容结构未取证；不读取或输出口令，不改文件、不新增第三个容器。实际执行端口仍禁止接线，真实 SCRAM、集群身份及全部准入未验收。

本轮重新取得 2636 行错误复盘全文并逐节程序化筛查、重点审阅 E-028/E-050/E-076、E-298～302，未完成逐段人工通读；仅对维护者已指出的测试警告进行单行修复，其余为设计文档。协作无 pnpm、Vite+，GitHub 直连 DNS 失败；未执行正式全仓检查、真实 Docker 或 PostgreSQL，也未读取凭据或操作资源。PR #308 保持 Draft、Assignee adui-dev，不合并、不变更路线。

### 2026-12-14 · A9-07c3b2 保留成功代次凭据元数据离线候选

维护者 Windows 已快进至 `3ee1bfa6f0f80b4fd423e393e5bb6abc16440535`，集群登记核心定向复验 7/7（76.8939ms，零失败、取消、跳过），Vite+ 948 个文件格式正确、759 个受检文件零警告/Lint/类型错误、Markdown 114 份通过；命令链未显示 Git 差异错误，未单独打印其退出码。关闭 E-303 正式零警告阻塞，既有独立集群离线登记 39 项专项记录继续有效，不与本次 7 项重复统计；不把离线质量验收扩大为实际宿主、数据库认证或准入证据。

本批按 ADR-0080 §11.8.137 实施固定凭据元数据离线候选，新增 `scripts/gateway-trust-db-retained-credential-metadata.mjs` 和配套测试。buildGatewayTrustRetainedCredentialMetadataArgs 只构造绑定原成功代次完整数据库 ID、数值 UID:GID 999:999、清空环境、固定 Bash 程序的参数；无 TTY、交互标准输入、调用方路径或 SQL，不提供真实执行入口。固定脚本仅读取 /proc/self/mountinfo 及 stat 元数据，拒绝缺失、重复、嵌套挂载、非根 tmpfs、只读超级块及路径层级符号链接；解析端再核对精确六行结构、rw/nosuid/nodev/noexec、64 KiB 容量、独立设备及同挂载文件身份。父 /run 须由 root 所有、不可由组或其他用户写入；目录 999:999/0700，owner 文件普通类型、999:999/0600、单硬链接、理论 117 字节（固定引导源码前缀加 43 字符和 LF）。不检查 inspector 文件内容，不读取 owner 内容或摘要，不向报告公开 inode、路径、设备号及原始时间元数据；不创建、修改或删除原文件。实际固定镜像内工具版本、挂载投影及现存文件尚未实机取证，任何不符合的真实结果必须拒绝，不预先放宽约束。

verifyGatewayTrustRetainedCredentialMetadataCandidate 先消费原宿主一次性登记并完成双读，再向离线替身传两次相同冻结参数（每次 5000ms 预算参数，输出上限 2048 字符；此处不提供真实子进程超时保证），逐项验证元数据及精确前后投影一致，包括挂载 ID、设备、inode、纳秒修改/状态变更时间。失败仍执行原宿主末次双读，成功时含初始登记共六次宿主读取；任何漂移、伪造、重复消费、异常输出或非零退出拒绝并脱敏，不恢复原记录。宿主新增 verifyGatewayTrustRetainedCredentialHostCandidate 绑定原私有登记器，唯一观察端口仍为离线替身。报告 diagnosticOnly、credentialMetadataMatched、registrationConsumed 为 true，actualCredentialMetadataVerified、credentialContentsRead、credentialContentVerified、credentialAccessAdmitted、atomicOpenVerified、clusterIdentityVerified、databaseAccessed、databaseAuthenticated、databaseWritten、databaseBackendsReclaimed、reusableSession、startupAdmitted、databaseAdmissionPassed、planAdmitted、databaseWriteAdmitted、productionAdmitted 均 false。双次 stat 不是原子打开或 TOCTOU 防护，不可作为跨进程实际授权凭据；后续真实连接仍须独立审批、文件身份复核和原生同连接认证证据。

协作 Linux Node 22.16.0 实际执行完整新增核心及回归 8/8（97.08319ms，零失败/取消/跳过）；两份父依赖从 GitHub 原件还原并核对 Blob，两个新增文件本地实测 Git Blob 分别为 28f1ebb8058c706f756956ef57708841c87f4575 与 ed43d28d3b67d35eeffeecd6fc219806a7b3a2b8，远端候选一致。原生 node --check、TypeScript 5.8.3 strict checkJs/noUnusedLocals/noUnusedParameters（本地 Node 类型声明）通过。实际提取固定 Bash 程序 bash -n 通过；临时目录、合成 mountinfo 和 id/stat 替身的适配脚本 11/11（正常及可选字段、缺失/重复/嵌套、非根挂载、错误文件系统、只读超级块、缺失文件、文件/目录符号链接），不等于固定镜像内实际运行。实际宿主新增接线片段和伪造登记回归采用原登记器及真实新增模块的独立 Node 文件 1/1（96.897513ms），strict checkJs 同样通过；片段 Blob 2ce0fc0a5ddf87304a79a541ce6cad6d9fed569c、411a4c8f9f5ebe071de19cdb8c01dd119304f2b9 与候选片段完全一致。新增 8 项核心、1 项宿主接线回归；test:gateway:trust:host 与共享配置精确字符串同步，静态匹配检查通过。未执行完整宿主联合、正式 Windows Vite+、共享配置/中文/文档检查或实际 Docker/PostgreSQL。

本轮重新取得 2643 行错误复盘全文及仓库规则、路线、相关上下文、ADR、现有实现，程序化筛查并核对相关条目，未完成逐段人工通读，不能声称完整前置阅读门禁已满足。协作无 pnpm、Vite+ 且 GitHub 直连 DNS 不可用；通过 GitHub 接口更新原分支。无依赖、锁文件、镜像、Schema 或真实执行门禁变化；不连接数据库、不读取凭据、不创建第三个容器、不修改或处置任何现场资源。PR #308 保持 Draft、Assignee adui-dev，不合并。下一步正式代码质量验收后，再实现独立实际元数据观察的固定宿主入口及专项操作授权；实际只读连接、原子文件使用边界和真实后端回收继续按 §11.8.137 评审。

### 2026-12-14 · A9-07c3b2 保留成功代次实际凭据元数据观察入口候选

维护者 Windows 已快进至 `7c73dc411d4a19e9b2423a120f0618a49ac3b62f`，实际元数据离线与宿主定向专项 25/25（8 项元数据、17 项宿主，1011.6927ms，零失败、取消、跳过），Vite+ 950 个文件格式正确、761 个受检文件零警告/Lint/类型错误、共享配置 11 个消费端、中文 797 个文件及 Markdown 114 份通过。命令链未显示 Git 差异或工作区状态异常，未单独打印 Git 退出码；远端仍为该提交。关闭凭据元数据离线候选正式质量验收，不将离线证据视为真实容器、口令内容或数据库认证。

本批新增 `scripts/gateway-trust-db-retained-credential-observation.mjs` 与 `scripts/gateway-trust-db-retained-credential-observation-cli.mjs`，复用原成功代次固定宿主登记、原工具镜像身份导出及元数据审核；不改变已经通过的候选探针、宿主规则、依赖、锁文件、镜像、Schema 或 SQL。实际入口必须由维护者另行明确授权：仅 Windows 本机 Docker Desktop Linux 命名管道、精确顺序的 `--observe-retained-credential-metadata` 与 `--confirm-metadata-only-no-database-access` 两项确认，无额外参数。确认参数是本次操作请求而非跨进程授权凭据；普通研发同意、历史双容器确认和离线报告不得代替实际操作确认。CLI 在原报告读取和 Docker 装配前拒绝无效请求，再读取独立保留原构建报告标准输入 Buffer，限制 2 MiB、要求原固定 SHA-256 精确匹配；不使用磁盘摘要替代、不重新生成报告。原回执、材料、选定平台镜像与独立有界镜像归档身份审核及本地临时归档回收仍按现有入口执行，归档元数据身份不等于镜像内容或安全审核。仅装配一个固定本机 runner，原私有登记的实际宿主六次读取及观察首尾复核保持不变。

新增读取端口逐项比较已冻结原固定观察参数，最多两次、每次 5000ms，非交互、不继承输出、不接受任意命令或替换容器；退出非零、子进程错误、非空 stderr、stdout 非字符串或超过 2048 UTF-8 字节均固定脱敏拒绝并封闭该读取端口，不重试。复用既有元数据双读校验及原宿主末次复核，只有实际 CLI 全部通过才返回 GATEWAY_TRUST_RETAINED_CREDENTIAL_METADATA_OBSERVED，actualCredentialMetadataVerified 与 metadataObservationAuthorized 为 true；仅替身候选仍保持 actualCredentialMetadataVerified=false。报告仍为 diagnosticOnly=true，credentialContentsRead、credentialContentVerified、credentialAccessAdmitted、atomicOpenVerified、clusterIdentityVerified、databaseAccessed、databaseAuthenticated、databaseWritten、databaseBackendsReclaimed、reusableSession、startupAdmitted、databaseAdmissionPassed、planAdmitted、databaseWriteAdmitted、productionAdmitted 均 false；不公开路径、inode、设备号、时间元数据或外部异常。5000ms 为本机同步 Docker CLI 的单次传输预算，不是全流程截止，也不证明超时后的远端 exec 已退出；失败须保留现场、禁止自动重试或清理。双读不是原子文件打开防护，独立观察成功也不授权后续数据库访问。

协作 Linux Node 22.16.0 以三份已核对原 Git Blob 的父依赖执行新增原生 Node 回归 7/7（257.156087ms，零失败、取消、跳过）；覆盖精确确认/平台、原报告负向字节边界、固定读取次数/参数/预算、非零/超时替身/诊断/超限、宿主六读及末次漂移、实际 CLI 子进程缺少确认或额外参数及非 Windows 拒绝。实际三份新文件 node --check 通过；核心及测试使用本地 TypeScript 5.8.3 与本地 Node 类型声明执行 strict checkJs/noUnusedLocals/noUnusedParameters 通过。三份实测文件 Git Blob 分别为 d6158df1db67e18d4ea360f93de37bc59ceed80e（核心）、9ecf6d987684be9112bb3e558e3a702ef181dc3f（CLI）、7b80c0e2f428465a3e666ddc1175a12815dd58e4（测试），远端候选一致。未取得维护者原构建报告字节，正向原报告与真实 CLI 的镜像导出、宿主登记及容器观察未执行；未运行整仓 CLI 类型检查或正式 Vite+。新增用例进入 test:gateway:trust:host，独立真实脚本 db:prisma8:gateway:lab:retained:credential:observe 与共享配置精确断言同步，真实 CLI 不进入 ready 或默认宿主测试的直接执行入口；默认测试仅启动拒绝请求子进程。

本轮重新取得 2645 行错误复盘全文、仓库规则、路线、相关上下文与 ADR，程序化逐节筛查相关条目，未完成逐段通读，不能声称完整前置阅读门禁通过。协作环境缺少 pnpm/Vite+；未执行真实 Docker、PostgreSQL、凭据内容读取、容器启停或清理，未创建第三个容器。PR #308 保持 Draft、Assignee adui-dev，不合并。正式增量质量验收通过并经维护者另行明确同意后，才允许对固定成功代次执行一次实际元数据观察；不允许依据本次代码研发授权执行真实入口。实际集群身份、原子文件使用边界、统一连接预算和后端回收仍待按 §11.8.137 开发。

### 2026-12-14 · A9-07c3b2 实际凭据元数据观察入口正式验收

维护者 Windows 已快进 `3fd31733c9feb70e1758c6db367c08f056a39cf4`，完成实际凭据元数据观察入口新增专项 7/7（176.9416ms，零失败、取消、跳过），Vite+ 953 个文件格式正确、764 个受检文件零警告/Lint/类型错误、共享配置 11 个 TSConfig 消费端、中文文案 800 个自有文件及 Markdown 114 份通过。命令链已到达 git status --short，git diff --check 未报告错误，未单独打印退出码。维护者随后提交并推送 `675517c0dea41864ca2eecda2f0d098d7fc330e6`；已通过 GitHub 核对其父提交及两份 MJS 完整差异，均为换行排版调整，未发现执行逻辑、固定确认或断言变化。PR #308 远端为该提交、Draft、Assignee adui-dev。关闭实际观察入口正式代码质量验收，不重复原 25 项及本次 7 项已验收专项。

下一步仅限维护者本人独立确认后，在原 Windows 仓库根目录、独占本机 Docker Desktop Linux 环境，对成功代次 69f7cf837d51a25cf627bbfa91a452eb 执行一次 `db:prisma8:gateway:lab:retained:credential:observe` 对应固定实际 CLI，两个确认参数必须按原顺序完整传入。普通研发同意不是实际操作授权。保持原数据库容器运行及原工具容器零退出状态，不启动、停止、删除、重建、接管或自动清理现场；仅允许固定镜像身份复验、本地临时归档回收、宿主只读取证及两次固定文件元数据读取，不访问 PostgreSQL、不读取、导出、改写或重新生成凭据，不创建第三个容器。

沿用 ADR-0080 §11.8.127、§11.8.131 已实机验证的 E-300 标准输入字节边界：原报告 `.artifacts/gateway-trust-native-tool/build-report-b2813a6a71b94d908f8fe92de7e31e72.json`，历史磁盘 SHA-256 为 `4629a4f7a8b5b3e478f06d0de65ef1ea0b9909c3a13b13ebf209a8c20127812e`；实际 Node 标准输入 1361 字节、SHA-256 为 `95cb540c79ee34ff43128b5d9d390fce9db9dbeb7b4bcc0a73e6e2ddc502611f`。二者已知不同，不以磁盘摘要代替标准输入摘要，不修复、重建或直接重定向原文件；由既有 PowerShell Get-Content -Raw 管道送入有界 Node Buffer，核对实际输入，再以同一 Buffer 直接传入固定子进程。仅打印输入长度、摘要及匹配状态，不打印报告原文。实际命令见 HARNESS 对应节。

成功须实际返回 GATEWAY_TRUST_RETAINED_CREDENTIAL_METADATA_OBSERVED，diagnosticOnly、credentialMetadataMatched、registrationConsumed、actualCredentialMetadataVerified、metadataObservationAuthorized 为 true，进程退出 0；credentialContentsRead、credentialContentVerified、credentialAccessAdmitted、atomicOpenVerified、clusterIdentityVerified、databaseAccessed、databaseAuthenticated、databaseWritten、databaseBackendsReclaimed、reusableSession、startupAdmitted、databaseAdmissionPassed、planAdmitted、databaseWriteAdmitted、productionAdmitted 仍为 false。失败仅提交固定脱敏阶段及退出码，保留现场、禁止自动重试或清理。实际元数据双读不证明凭据内容、原子打开、认证或远端 exec 超时回收。

本轮仅据维护者已提供的 Windows 记录补录文档并复核当前入口、固定代次、回执字节边界及格式提交；不修改实现、依赖、锁、Schema、SQL、镜像、操作门禁或既定路线，不连接维护者 Docker/PostgreSQL，未取得真实观察报告，未执行新的正式 Vite+ 或 docs:check。当前真实观察仍待独立操作及现场证据，后续实际集群登记、同连接认证、原生预览和生产准入不提前通过。PR #308 保持 Draft，不合并。

### 2026-12-14 · A9-07c3b2 实际凭据元数据观察验收关闭

维护者 Windows 实际执行 §11.8.140 独立元数据观察命令，磁盘 SHA-256 `4629a4f7a8b5b3e478f06d0de65ef1ea0b9909c3a13b13ebf209a8c20127812e`、PowerShell 输出编码 utf-8；实际 Node 标准输入 1361 字节、SHA-256 `95cb540c79ee34ff43128b5d9d390fce9db9dbeb7b4bcc0a73e6e2ddc502611f`、expectedMatched=true，最终退出码 0。正式入口返回 GATEWAY_TRUST_RETAINED_CREDENTIAL_METADATA_OBSERVED，creationId=`69f7cf837d51a25cf627bbfa91a452eb`、databaseId=`8ba2601f11b7e770aae7df1cb1c5f0905851bb2a3199db1edc95ad81f02ce45b`、hostFingerprint=`dab372fcd041596d3398cd2e9627568cd6045916579118fa924f381b09e473a6`、metadataReadCount=2。registrationConsumed、credentialMetadataMatched、diagnosticOnly、actualCredentialMetadataVerified、metadataObservationAuthorized 均 true；credentialContentsRead、credentialContentVerified、credentialAccessAdmitted、atomicOpenVerified、clusterIdentityVerified、databaseAccessed、databaseAuthenticated、databaseWritten、databaseBackendsReclaimed、reusableSession、startupAdmitted、databaseAdmissionPassed、planAdmitted、databaseWriteAdmitted、productionAdmitted 均 false。已逐项对照当前正式 CLI、固定目标及元数据审核器的输出契约；不把维护者粘贴的 JSON 当作签名或下一进程授权。维护者未粘贴本轮本地 HEAD 或 docs:check，不能宣称本地文档提交已同步或实测通过。正式关闭本代实际凭据元数据观察专项及本次 E-300 输入路径复验，不要求重复执行已经通过的观察或离线专项。

下一步继续 ADR-0080 §11.8.137 的实际集群身份登记，不重排路线。源码核对：当前 psql 只有 openMs=8000、queryMs=8000、closeMs=3000 的独立等待预算，close 最多两次等待；初始只读事务实际 16 次 SQL（BEGIN、六次 SET、两组身份/集群/HBA/23 类空库读取及 ROLLBACK），加握手、最坏关闭等待的局部预算相加为 142 秒，未含宿主查询、事件循环阻塞及远端回收。该算式不是实测耗时或总截止保证。现有身份双读仅比较 systemIdentifier 与 backendPid；原生控制会话已提供 backendStartMicros、transactionStartMicros 和单调时钟截止设计。现有宿主 checked 单次 Docker 同步读取上限 30000ms，不允许将连接阶段截止冒充包含镜像导出及宿主核验的全流程截止。候选集群登记和真实元数据 CLI 均不具备实际集群授权。

本轮实际证据只关闭元数据专项；下一实现须先补齐离线截止、同事务四元身份、文件打开边界及独立后端回收契约，详见 ADR-0080 §11.8.141。真实连接、额外观察连接及凭据使用均尚未获独立操作授权；不向维护者提供新的实际连接命令，不启动、停止、删除、修改或重建原容器/网络/卷/镜像，不复制、读取或重新生成凭据，不创建第三个容器，不执行 DDL/DML、授权或生产操作。原保留代次和回执保持不变。

本轮重新取得当前 2645 行（304 个标题段）错误复盘全文并逐节筛查，重点重读 E-028/E-050/E-076/E-200/E-273/E-298～303；未完成逐段通读，按 AGENTS.md 不修改可执行代码。协作容器实际 Node 22.16.0；无 pnpm、Vite+，GitHub 直连 DNS 失败，通过 GitHub 接口修改原分支文档。未执行新的 Node 专项、正式 Vite+、共享配置、中文或 Markdown 检查，未访问本机现场。所述预算及回收方案仅为代码前审查，非实现或实测。PR #308 保持 Draft、Assignee adui-dev，不合并。

### 2026-12-14 · A9-07c3b2 统一连接截止与事务四元身份离线候选

维护者 Windows 已从 `675517c0` 快进至 `13ddf9e83fee46fd2e7560214b0f80066adf203f`，五份文档累计 177 insertions，实际 docs:check 114 份 Markdown 通过。远端父提交已核对，关闭实际元数据观察验收文档检查；不重复原现场观察及已验收的离线专项。

依 ADR-0080 §11.8.141 先实现连接阶段截止与四元身份离线候选，不装配真实容器连接。新增 `gateway-trust-db-retained-deadline.mjs`：单调时钟、默认候选总预算 60000ms/清理预留 12000ms、48 秒工作截止；内部仅收紧预算，最多两次串行本地传输，WeakMap 绑定原截止对象，拒绝伪造、并发、重复消费、时钟倒退及失败后继续。可选接入 `openGatewayTrustPsql` 第四参数 retainedDeadline，既有未传入参数的连接保持原局部预算行为；固定 SQL 白名单和 Docker 参数不改。工作耗尽不得新建进程或发送新查询，打开阶段扣除启动耗时；结果到达再检查单次/总工作截止，超时封闭传输；关闭两次局部等待均从剩余总预算扣减，异常只终止本次本地子进程，必须取得实际 close 才可判断本地回收，绝不据此设置 databaseBackendsReclaimed=true。截止不是 JS 同步阻塞的硬实时中断，也未覆盖宿主镜像导出或全部 Docker 同步读取。

新增 `gateway-trust-db-retained-identity.mjs`，独立固定 PostgreSQL 19 owner SELECT，沿用原生控制会话的自身 pg_stat_activity、SYSTEM_USER SCRAM、回环、事务及服务端设置投影，严格比较 systemIdentifier、backendPid、backendStartMicros、transactionStartMicros；uint64 集群标识、int32 PID、int64 正整数微秒文本及时间先后受限，拒绝缺项、额外字段、错误命令/行数及任一漂移。公开候选不输出 PID 和时间，私有 WeakMap 记录只能消费一次；不签发真实认证或准入，两个传输结果的匹配本身不证明实际同连接事务，后续须与初始审核的 BEGIN/六次 SET/两组目录和 ROLLBACK、正常关闭及真实宿主记录接线。旧 initial 报告及严格集群候选登记器未改。

协作 Linux Node 22.16.0 取得原 psql 实现 Blob `6c35d0d6cf7fa2da7c83937581bebe12de4837ef` 与原测试 Blob `5c72d8fed8ca2c18512877f6b6061651704b5277`，本地原件 Git hash-object 完全一致。实际联合 `node --test scripts/gateway-trust-db-psql.cases.mjs scripts/gateway-trust-db-retained-connection-boundary.cases.mjs` 22/22（原 7、新 15，1351.313419ms，零失败、取消、跳过），含真实本地 Node 模拟 psql 子进程、两次串行、第三次及并发拒绝、启动后预算耗尽、迟到帧、挂起、清理不足及四元身份边界。新增身份查询在同一真实本地模拟管道双读，不是实际 PG19 SQL 或 SCRAM 认证；部分截止测试采用确定性时钟。四份变更 MJS 原生 node --check 与 TypeScript 5.8.3 strict checkJs/noUnusedLocals/noUnusedParameters 通过（本地 Node 类型，不是仓库 Vite+）。首轮 strict 发现原 psql 7 处隐式 any/闭包类型诊断；已用原始 Blob 独立复现相同诊断，仅补三处中文 JSDoc 类型，非新引入错误。使用与远端 Blob `3b0b0a862ca3b15018d8fbd04cbb8f1eceb99cd9` 一致的原中文检查器，在五份代码（含旧 psql 测试）与六个空配置占位的隔离夹具实际通过 11 文件，不是全仓中文检查。

实测四份 Blob：psql `1c637fc0d1a1c8e9a1542f766bf68af770006bdc`、deadline `47650b8eab8e519117cfd7118bd6d562505a119a`、identity `6a17af0fa7fe0628f64ebd8d81c097f17f17991e`、connection-boundary.cases `4eeca54048677d78a5f0d4b244e269890fcdf89b`，候选上传均已比较相同摘要。测试纳入 test:gateway:trust:boundary，与共享配置固定入口一致，不增加实际 CLI 或依赖。

本轮重新取得 2645 行 AI_MISTAKES.md 原文，对全体条目做逐段程序化筛查、核对全部与本次超时、身份、子进程及类型相关的重点规则；并非逐段人工通读。协作无 pnpm/Vite+，GitHub 直连 DNS 失败，正式 Windows 工具链/配置/全仓中文/114 份文档检查待验收。实际初始事务四元身份接线、凭据原子使用、主与观察后端回收及完整宿主截止仍未实现或实测；候选不授权打开凭据、连接 PostgreSQL、DDL/DML、ACL、初始化或生产操作。原两容器、网络、卷、镜像及回执保持不变；不创建第三个容器，不重试、不清理。所有实际准入保持 false。PR #308 保持 Draft、Assignee adui-dev，不合并。

### 2026-12-14 · A9-07c3b2 完整初始事务及后端回收离线候选

维护者 Windows 已从 `13ddf9e8` 快进至 `ea2b1ce46615ea75438c3e8cf242c9a669e7e3ec`，正式连接阶段联合专项 22/22（原 7、新 15，1450.8141ms，零失败、取消、跳过），Vite+ 956 个格式文件、767 个受检文件零警告/Lint/类型错误，11 个 TSConfig 消费端、803 个自有代码或配置文件、114 份 Markdown 检查通过；命令链到达 git status --short，差异检查未报告错误，未单独打印退出码。维护者随后提交并推送 `05d25b1c6afa611b091279d1faef9001fe58883a`，远端父提交及四份 MJS 完整格式差异已核对，未发现执行逻辑、参数或断言变化。关闭 §11.8.142 统一截止及四元身份候选正式质量验收，不重复未改变的原 psql 七项或实际元数据观察。

依 §11.8.141、§11.8.142 继续完整初始事务与后端回收离线契约。`gateway-trust-db-retained-identity.mjs` 仅命名并导出原严格单行审核器 `reviewGatewayTrustRetainedIdentityResult`，两次审核及一次性消费沿用原实现和输出形状，旧 initial/cluster 登记器、原 psql 传输和 deadline 模块不变。新增 `gateway-trust-db-retained-recovery.mjs`，通过原宿主一次性范围消费端口和本地 StartFixture/ReadProcessFixture 装配候选，固定目标、角色与 SQL 名册，拒绝伪造、并发和失败后重复尝试，不接入真实 Docker 执行器、不增加 CLI。

主、观察连接依次共享同一 60000ms 候选截止（工作 48000ms、清理预留 12000ms），通过已验收的 `openGatewayTrustPsql` 可选 deadline 传输。每次完整只读事务 16 次 SQL：BEGIN、六次 SET、首次四元身份及存活进程、两轮既有集群/HBA/23 类空库目录审核、末次四元身份及存活进程、ROLLBACK；两次合计 32 次固定 SQL。只替换原名册的首个身份 SELECT，不复制或放宽原目录审核 SQL。首次与末次身份严格相等；每次成功须确认回滚和本地正常关闭，错误诊断仅保留模块自身固定阶段及清理失败类别，拒绝原始异常及 SQL/进程投影输出。

采用同一原初始目录审核的 noOtherClientSessions 作为观察事务内的更严格候选条件（不引入含操作者 PID 或时间的动态 SQL）；只有主传输正常关闭且独立进程证据明确为不存在，才开启至多一次观察连接。观察连接须同 systemIdentifier、新 backendPid、backendStartMicros 不早于主 transactionStartMicros，并复核同一命名空间和主进程标识。七次独立进程替身投影：主存活两读、主关闭后不存在、观察者存活两读、观察者关闭后主及观察者分别不存在。固定投影绑定 creationId、databaseId、hostFingerprint、容器内 PID、namespaceInode、postmasterPid/startTicks/name；存活仅接受父进程匹配、postgres 名称及合法启动刻度，前后全等；不存在须严格 ENOENT 投影，权限异常、PID 重用、额外字段、命名空间或主进程漂移均拒绝。内核刻度不与 PG 微秒直接比较；进程读每次从总工作截止收紧至最多 5000ms 并复核实际完成时间，不能硬中断同步替身。任何失败仍完成宿主末次复核；公开报告不含 PID、进程刻度、SQL 行或凭据。

最终候选 V8 适配实际执行 12/12 组原候选断言（840 次适配断言，32 个模拟子进程启动及关闭、489 个模拟结果帧），使用远端实际 initial、identity、deadline、psql、host registry 及固定目录源码，模拟 Node 事件、管道、进程、时钟、Buffer/断言环境；这不是实际原生 Node 子进程或真实 PostgreSQL/SCRAM 验收。新增 cases 源码本身使用 node:test 与真实本地 Node 子进程模拟 psql，待维护者实际执行。按原中文检查器 `3b0b0a862ca3b15018d8fbd04cbb8f1eceb99cd9` 提取未修改的扫描循环，对三份候选全文运行 3 文件、零缺少中文；非正式全仓文案检查。核对三份候选 LF 结尾及测试入口同步。实际候选 Blob：identity `22e6e61cf593de7104fccb3de9eb88f25ff8bc74`、recovery `62ff1e1b3f98d2a81f52364fcf1b0965292d25b9`、recovery.cases `11b7790442f189a7ad90c932baad22b88531af8e`。

本轮重新取得 2645 行错误复盘完整原件并逐节筛查相关规则，未逐段人工通读。协作 Linux Node 22.16.0，GitHub 直连 DNS 失败，无 pnpm/Vite+；一次原初始源码本地恢复字节 SHA 不匹配（E-269 同类传输问题），已拒绝且未写入错误原件。故未声称本轮原生 Node、完整 ESM 链接、TypeScript strict checkJs、正式 Vite+、共享配置、全仓中文或文档通过；须执行 Windows 集中增量验收。候选不证明真实进程映射、原子打开凭据、同 UID 原地修改防护、真实后端消失或同刻度 PID 重用防护；实际 /proc 读取器、独立实际授权、文件描述符使用及宿主全流程截止仍待完成。所有实际访问、认证、写入、回收、准入均 false，不触碰原两容器、卷、网络、镜像及回执，不创建第三个容器，不执行数据库操作或清理。PR #308 保持 Draft、Assignee adui-dev，不合并。

### 2026-12-14 · A9-07c3b2 完整初始事务候选正式验收关闭及原子使用、进程取证设计分界

维护者 Windows 在 `ba1a0892` 对应格式化工作区实际完成保留连接边界及完整初始事务/回收联合专项 27/27（15+12，1995.5118ms，零失败、取消、跳过），Vite+ 958 个文件格式正确、769 个受检文件零警告/Lint/TypeScript 错误，共享配置 11 个 TSConfig 消费端、中文文案 805 个自有代码或配置文件、114 份 Markdown 检查通过。命令链到达 git status --short，差异检查未报告错误，未单独打印退出码。维护者随后推送 `cce7b7d2e4ef5adec3722f36553e751f742cae4b`，远端父提交 `ba1a0892444faef3fdec8c17a1df2beece4b1a29` 与三份 MJS 完整差异已核对，仅排版变化。关闭 §11.8.143 正式代码质量验收，不重复原专项及实际凭据元数据观察；不等同真实数据库后端回收。

继续 §11.8.141 既定凭据原子使用及真实进程取证前置工作，不重排路线。现有元数据双读没有持有文件描述符，原 psql 按固定路径重新打开，现有恢复候选七次进程投影没有持有跨观察的内核身份。下一步先评审受控目录相对打开、实际描述符身份及不可变消费，再评审独立只读取证与同刻度 PID 复用防护；详见 ADR-0080 §11.8.144。

本次文档仅补录既有验收及设计分界，未修改可执行代码、执行新的 Node、Vite+、全仓中文、配置或文档检查。实际凭据打开/读取/使用、真实 PostgreSQL 访问/认证/写入/后端回收及全部准入继续拒绝；保留原双容器、网络、卷、镜像与回执，不安装或复制工具、不创建第三个容器、不重启、不停止或清理，不执行 DDL/DML 或 ACL。PR #308 保持 Draft、Assignee adui-dev，不合并。

### 2026-12-14 · A9-07c3b2 原子文件描述符及 pidfd 独立 Linux 合成探针

协作独立 Linux 6.18.64 x86_64、Python 3.13.5，核对本机 x86_64 openat2 系统调用号 437 及头文件解析标志。只使用临时合成文件及本次自建子进程，不连接真实 Docker、PostgreSQL、不读取实际凭据。基础探针实际 13/13（UID/GID 0:0；进程 fork 产生一条 Python 多线程弃用警告），独立改用受控子进程后进程专项 3/3、`-W error` 退出 0。另以 setpriv 数值 UID/GID 999:999 且无附加组执行独立合成探针 8/8、`-W error` 退出 0。三次探针存在重叠断言，不合并为不重复的正式用例数量。

实际证实：openat2 相对目录描述符正常、末级及祖先符号链接 ELOOP、向上穿越及既有 procfs 跨挂载 EXDEV，FIFO 仅 O_PATH 元数据识别，未读取内容；目录改名并新建同名目录后，原描述符仍固定旧目录。数值 999:999 下目录 0700、普通文件 0600、单硬链接匹配，但同 UID 原地写入可保持 dev/inode/size 不变而改变已打开文件内容。memfd 封印后写入/增长/缩小拒绝，非 root 同 UID 写入拒绝；指定继承描述符的普通子进程通过 /proc/self/fd 只读重新打开同一合成对象且无 stdout/stderr。pidfd 存活不就绪，退出未 wait 回收时可读且 /proc/stat 状态 Z；本次子进程 wait 后原 pidfd POLLIN|POLLHUP（17）且数字 PID 目录返回 ENOENT。支持 §11.8.144 候选分界，不以描述符固定、封印副本或 poll 可读推定真实凭据来源、认证或后端回收。

验证限制：三份临时独立探针未纳入仓库、未执行仓库正式 Node/Vite+/类型/配置/中文/Markdown 检查；不是固定 PostgreSQL 镜像、目标 tmpfs、实际 PID 命名空间、libpq、SCRAM、权限隔离或同刻度 PID 复用实测。未完成 AI_MISTAKES.md 2645 行逐段通读，不修改仓库可执行代码或测试入口。下一步仍须按 §11.8.144 在原路线内实现受控目录/不可变使用及原进程身份持有接口；实际访问、认证、写入、回收、启动和生产等准入保持 false。原保留现场不动，PR #308 保持 Draft、Assignee adui-dev，不合并。

### 2026-12-15 · A9-07c3b2 原子描述符及封印副本离线契约候选

维护者 Windows 已从 `cce7b7d2` 快进至 `20efe6459daf96bd02c179f05a2bdb98ad57bf53`（两笔文档提交、四文件 74 insertions），实际 Vite+ 958 个文件格式正确、769 个受检文件零警告/Lint/TypeScript 错误，114 份 Markdown 检查通过。命令链未报告 Git 差异错误或工作区修改，未单独打印其退出码。远端原 Draft HEAD、父提交及 Assignee 已重新核对，关闭 §11.8.144～145 文档质量验收，不重复原 27 项专项及实际元数据观察。

按 §11.8.144 新增 `gateway-trust-db-retained-credential-boundary.mjs`，使用原宿主登记 beginCluster、固定 owner/容器/代次及独立合成四阶段 open→seal→reopen→release；不接入真实 Docker、文件读取或 psql。WeakSet 拒绝同一端口重复及重入，冻结原请求按对象身份绑定阶段。严格普通数据字段、拒绝访问器/代理/额外字段；固定 999:999、无附加组、目录解析掩码 12（BENEATH|NO_SYMLINKS）与文件解析 13（另 NO_XDEV）、64 KiB tmpfs、挂载根、必需及允许标志、父目录非组/其他用户可写、受控目录 0700、普通源文件 0600/单硬链接、原引导派生长度 117 字节、uint64 inode/挂载和时间投影。

打开阶段三份合成句柄对象唯一，封印阶段要求原父/目录/源句柄与全部投影一致（含纳秒 mtime/ctime），独立 memfd 副本候选固定 0600/999:999/117 字节、与原源设备不同及精确四项 seal mask=15；重新打开只接受继承描述符来源、只读访问、新句柄及同副本元数据。成功必须按固定名册确认五个合成句柄释放、剩余为零；复制、稀疏数组、访问器、附加字段、原投影漂移、错误标志或未释放均拒绝。独立候选复用原 deadline 60000/12000ms（工作 48000ms、每次最多 5000ms），迟到拒绝、工作失败后尽力使用剩余清理预算，末次宿主复核必执行；未来真实装配必须共用原连接阶段截止，不能将独立候选的预算重置为额外许可。同步替身无法硬中断。公开报告仅固定脱敏诊断和候选匹配字段，不输出源/副本内容、摘要、inode、时间或句柄。

协作 Linux Node 22.16.0 本地实际执行 `node --test scripts/gateway-trust-db-retained-credential-boundary.cases.mjs` 18/18（89.316004ms，零失败、取消、跳过、todo），两份 MJS node --check、TypeScript 5.8.3 strict checkJs/noUnusedLocals/noUnusedParameters（本地 Node 类型）通过；原 bootstrap、auth-state、deadline 本地 Git Blob 分别为 `c3f9c2c945796e7f96f2ed5a8a815e08cbcd4baa`、`6cc067977558fd33a3122ee48b312cb14657c268`、`c4b4fbc8edf2f99dbda1c083febe167018756783`，与远端完全一致。首次局部类型检查发现 E-304 的测试错误断言类型过窄及随后重入回调 never 推导，修正后完整局部类型及 18 项通过。原中文检查器 `3b0b0a862ca3b15018d8fbd04cbb8f1eceb99cd9` 在五份 MJS 与六个空配置占位的隔离目录实际通过 11 文件。实测候选 Blob：实现 `94e614ceb5f99702656e9f33e726cfb830fa2a99`，cases `f9edabce0b3f8d8d78d98818f318a44c7af2e697`。新增测试接入原 test:gateway:trust:boundary 与共享配置精确入口，ready 原脚本不变，无新依赖。

本次证据为实际 Node 执行合成投影测试，不是真实文件打开、memfd 数据复制、系统调用、固定镜像、libpq 或真实凭据验收；普通对象的引用身份不是内核 FD，封印证据匹配也不证明源内容真实、复制字节一致或同 UID 原地修改已排除。实际元数据、原子打开、凭据读/验证/使用、集群、数据库访问/认证/写入/后端回收及全部实际准入保持 false。协作环境 GitHub 直连 DNS 失败、无 pnpm/Vite+，完整全仓检查未执行；已重新取得并按 Blob 校验 2645 行错误复盘原文，对全文 1079 个段落机器筛查、核对本次相关规则，并非逐段人工审阅。下一步仍需真实进程身份持有的离线契约及原生取证工具评审；不改旧传输和恢复编排，不安装工具、不创建第三个容器、不打开实际凭据、不访问数据库、不执行 DDL/DML/ACL、停止、重启、清理或生产操作。原保留现场不动，PR #308 保持 Draft、Assignee adui-dev，不合并。

### 2026-12-15 · A9-07c3b2 持续进程身份持有及回收离线契约

本轮核实原 Draft PR #308 已推进至 `7852e7425b7e8f1aee5ed049341315164743c10d`，§11.8.146 原子描述符候选已存在，仓库记录 Linux Node 18/18，维护者尚未提交该新增专项的 Windows 复验结果，不重复实现或冒称正式验收关闭。沿原路线继续 §11.8.144 的持续进程身份持有候选；保留原凭据边界、旧 recovery、identity、deadline、psql、宿主登记和固定 SQL，不修改既有实现。

新增 `gateway-trust-db-retained-process-boundary.mjs`，仅独立合成投影。消费原宿主范围、冻结请求及端口一次性尝试，复用原严格四元身份行审核器，额外先拒绝代理、访问器、隐藏及额外字段、稀疏或非普通行数组。固定七次读取：主绑定、主复核、主回收、观察绑定、观察复核、主末次消失、观察回收，再执行一次释放；主进程和两个后端各持有独立 pidfd/目录句柄替身，共六个，按引用身份防复制和跨角色重用。固定引导 exec 交接的 PID 1/父 PID 0 为本代候选约束，实际映射仍须取证；绑定 proc 文件系统、挂载 ID、读取者与主进程 PID 命名空间、postgres 名称、父进程、启动刻度、SQL 后端 PID、首次前后目录对象、存活状态 R/S/D 及 poll=0。复核允许存活状态变化，拒绝主进程或任何原句柄漂移，即使数字 PID 和刻度未变也拒绝；内核刻度不与 SQL 微秒换算。观察后端须新 PID、同 systemIdentifier、后端启动时间不早于主事务开始；仅前次主回收证据成功才进入观察阶段。回收必须同一原 pidfd/目录句柄、候选 poll=17（POLLIN|POLLHUP，依据 §11.8.145 局部实证）且前后数字 PID 查找均 ENOENT；仅退出可读、僵尸、权限失败、重新出现及同刻度替换均拒绝。成功逆序释放六句柄、关闭且剩余零；工作失败后仍尝试释放，校验密集唯一有效名册至少包含全部已登记句柄，释放异常单列诊断，末次宿主复核必执行。同步替身不保证硬中断；独立离线候选沿用 60000/12000ms 截止及每次至多 5000ms，拒绝迟到，未来真实端口必须与连接和凭据使用共用同一阶段截止及清理预算。

协作 Linux Node 22.16.0 本地实际 `node --test scripts/gateway-trust-db-retained-process-boundary.cases.mjs` 27/27（138.591437ms，零失败、取消、跳过、todo），两份 MJS node --check、TypeScript 5.8.3 strict checkJs/noUncheckedIndexedAccess/noUnusedLocals/noUnusedParameters（本地 Node 类型）通过。首轮 26/26 后更严格类型检查出现两处 TS2532，增加显式事务行存在断言，见 E-305；再加入工作失败后释放名册缺失回归，最终 27 项通过。三份真实导入本地 Git Blob 与远端一致：auth-state `6cc067977558fd33a3122ee48b312cb14657c268`、deadline `c4b4fbc8edf2f99dbda1c083febe167018756783`、identity `1ffcb5f60db0c22046807038e5855ded2445ab33`；候选实现 `439c8181e8f1e0ae4b9e329f3551c9d68decada3`、cases `d89fd198dacd67e11eb127e42438fdc74825cad4`，与 GitHub Blob 一致。原中文检查器 `3b0b0a862ca3b15018d8fbd04cbb8f1eceb99cd9` 在五份 MJS 与六个空配置占位的独立目录检查 11 文件通过。新增案例接入 test:gateway:trust:boundary 与共享配置精确入口（静态比较一致），ready 不变，无新依赖。

本次仅 Node 合成证据审核，不执行实际 /proc、pidfd 系统调用、真实身份绑定、Docker、凭据读取或数据库操作；对象引用不是内核句柄，初次绑定真实竞态、同刻度实际 PID 重用、固定镜像、权限、真实进程及端口回收、libpq 与 SCRAM 仍未验证。候选不证明实际后端回收、凭据原子使用或认证，全部实际准入字段继续 false。重新取得并核对当前 2652 行错误复盘原文（Blob `ba3496e549a009331062b97a63cd239bc2b09c2a`），对全文 785 个空行分隔段落程序化筛查并核对相关规则，未逐段人工审阅。协作环境 GitHub 直连 DNS 失败，无 pnpm/Vite+；未执行仓库正式 Vite+、全仓配置、中文、Markdown 或真实运行验收。下一步按原路线进行原生取证工具、固定镜像能力及凭据和进程持有的统一装配评审，不安装工具、不创建第三容器、不打开实际凭据、不连接数据库、不执行 DDL/DML/ACL、停止、重启、清理或生产操作。原保留现场不动，PR #308 保持 Draft、Assignee adui-dev，不合并。

### 2026-12-15 · A9-07c3b2 原生取证工具与统一装配实证评审

在原 Draft `26f80a9bc881a8c55d3fac223c52cda9098e0067` 核对自 `20efe645` 后两笔提交（7852e742、26f80a9b）、13 个变更文件；§11.8.146 原子描述符 18 项及 §11.8.147 持续进程 27 项均已存在，原仓库 Linux Node 18/18、27/27 记录保留。本轮不重做实现、不冒称新增 45 项 Windows 已验收。

独立协作 Linux 6.18.64 x86_64 实际 libpq 17.11（PQlibVersion=170011）合成专项 12/12，C 原生进程专项 8/8。二者均以数值 UID/GID 999:999、无附加组、no-new-privs=1 执行；libpq 探针另核对 CapEff=0。libpq 使用临时独占目录中的不存在 Unix Socket 路径，PQconnectStartParams 仅尝试该不存在地址并始终 CONNECTION_BAD，PQpass 只在内部比较固定合成文本，未建立数据库连接。继承封印 memfd 供 libpq 重新打开和选取合成密码成功；不继承、主机/端口/数据库/角色错配、组可读权限均拒绝。四项封印（掩码 15）拒绝写、增长、缩小，但 fchmod 仍可从 0600 变为 0640；恢复合成对象 0600 后另一独立测试子进程成功。故封印只保护数据及长度，不能代替权限复核，更不能证明原文件来源。C 探针经 cc -std=c17 -Wall -Wextra -Werror -O2 -static 实际编译为静态 x86-64 ELF，在本机验证 procfs 类型、statx AT_EMPTY_PATH 的挂载/设备/inode、两次受限相对目录查找、pidfd fdinfo 的本机 PID、可读取的子进程 PID 命名空间、僵尸和实际 waitpid 回收、旧目录无法读取已回收进程 stat，以及不可转储的同 UID 子进程命名空间读取 EACCES/EPERM 拒绝。未添加权限或修改任何外部进程。

源码审查发现 E-306：`gateway-trust-db-retained-credential-boundary.mjs` 的 handles 仅在 reopen 成功后一次性赋值；之前 open 或 seal 已核验句柄、后续阶段失败时，release 对空名册只检查 closed/remaining，不核对已登记原句柄。实际远端实现、原 cases 夹具、bootstrap、auth-state、deadline 经 V8 有限内置替身执行，正常路径 1/1，两个定向异常（seal 或 reopen 错阶段后返回空释放名册）均拒绝工作但没有附加“释放未确认”，复现诊断缺口 2/2。没有实际文件句柄或泄露，不产生成功报告。下一代码批次须先修复逐阶段登记及失败释放审核，参考现有进程候选的密集唯一名册和原句柄覆盖断言；不放宽正常释放契约或重试限制，补齐负向回归。

固定镜像与装配审查结论：原工具 Dockerfile 只装配固定 Node、Prisma 依赖、一次性探针；默认入口 /bin/false，工具 UID 10000，已退出。原 native-tool 宿主核验明确只共享网络、PidMode 为空、只读根、CapDrop ALL、no-new-privileges，既不共享 PID 命名空间，也不共享数据库凭据挂载。不得从网络共享推定可读取数据库 /proc 或凭据，不重启旧工具、不扩大权限、不复制或安装工具到当前保留数据库。当前保留数据库的固定原生 helper 是否存在、运行权限、实际内核/seccomp、真实 PG19 libpq 及镜像供应链未取证。原 credential、process 与 recovery 各自消费 beginCluster 原登记并创建独立 deadline，不能串接三份公开候选报告；统一装配须由单一内部范围消费一次原登记、在凭据打开前建立原连接阶段 60 秒截止（48 秒工作/12 秒清理），内部阶段复用私有身份与同一预算；不重复登记、签发外部凭证、重新打开不受控路径或为两个连接重置截止。新增端口和描述符关闭须计入剩余清理预算，原 psql 两次关闭最坏局部预算已经合计 12 秒，不能据此声称新增端口存在额外清理时间；需要先完成合成装配和关闭矩阵，预算不足即拒绝。 详见 ADR-0080 §11.8.148。

本轮仅提交文档、真实本机合成实验记录、源码审查和 E-306 复现；未修改仓库可执行代码（当前 2658 行 AI_MISTAKES.md 已重新取得，未完成逐段通读）。本机 GitHub 直连 DNS 失败，无 pnpm/Vite+；未重新运行原生 Node 45 项、仓库正式工具链或全仓文档检查。实验非实际 PostgreSQL 19 镜像/libpq、容器内 seccomp、真实身份竞争、同刻度 PID 重用或 SCRAM。所有实际凭据打开/读取/验证/使用、数据库访问/认证/写入、实际后端回收、启动、计划与生产准入均保持 false。原双容器、网络、卷、镜像及回执不动，不安装或复制工具，不创建第三容器、不连接真实数据库、不停止、重启、清理或执行 DDL/DML/ACL。PR #308 保持 Draft、Assignee adui-dev，不合并。

### 2026-12-15 · A9-07c3b2 E-306 凭据描述符逐阶段登记及释放门禁修正

在 §11.8.148 已复现的 E-306 基础上，最小修改 `gateway-trust-db-retained-credential-boundary.mjs` 及其 cases。原 open 审核成功立即登记父目录、受控目录和源文件三个私有句柄，seal 成功追加封印副本，reopen 成功追加重新打开句柄。无论工作是否成功，release 均核对普通密集数组、最多五项、合法冻结合成句柄、无访问器/代理/附加字段及引用唯一性，必须覆盖所有此前已登记原句柄。成功仍严格要求原五项及原顺序；失败允许有限额外合法合成句柄和不同顺序，以覆盖后续阶段可能已取得但尚未审核的对象，不从失败证据签发成功报告。未通过阶段审核的实际资源是否存在不能由合成名册证明，仍不签发真实回收或准入。释放不完整单独附加“释放未确认”；保留原阶段诊断、截止、一次性尝试、末次宿主复核及脱敏。

新增六组回归：seal 失败后空/复制/重复/缺失名册、reopen 失败后遗漏封印副本、两种失败但已登记原句柄完整释放、失败路径稀疏/访问器/代理/附加字段/非法句柄/超量名册，以及成功原顺序约束。读取实际远端原实现与测试及三个导入依赖，原 18/18（1449 次适配断言）；修复前扩展测试 21/24，三组新增负向回归复现 E-306；修复后实际候选 V8 适配 24/24（1876 次适配断言，零失败）。适配采用普通对象深比较、ASCII 字节长度、确定性时钟、同步测试断言及受跟踪 Proxy 替身，并非原生 Node、完整 ESM 链接或正式类型检查。候选 Git Blob：实现 `a3c84d39e6bc9709cdbd7facddee305a649c0e84`、cases `05e8050de08020b1c062001e02406ed0bd98fe2d`。原测试入口已同时包含两个候选文件，与共享配置断言一致，无需修改 package.json、依赖、锁文件或 ready。

协作环境 Node 22.16.0、TypeScript 5.8.3，GitHub 直连 DNS 失败，未恢复完整原件至本地，因此不声明本轮原生 Node、严格类型、Vite+、全仓中文、共享配置或文档检查通过。重新取得当前 2665 行 AI_MISTAKES.md（Blob `7c9f6d870ee86b9302f470f08459f013df898404`），程序化遍历 789 个空行分隔段落并核对相关条目，未完成人工逐段通读。E-306 仅候选局部验证通过，待 Windows 正式验收；新增凭据专项 24 项加原持续进程专项 27 项，目标 51/51。原双容器、网络、卷、镜像及回执不动；不安装/复制工具、不创建第三个容器、不读取实际凭据、不访问真实数据库、不执行 DDL/DML、ACL、停止、重启、清理或生产操作。所有实际访问、认证、写入、后端回收、原子打开及生产准入继续 false，PR #308 保持 Draft、Assignee adui-dev，不合并。统一内部范围和截止装配仍待开发。

### 2026-12-15 · A9-07c3b2 统一内部取证范围与清理预算装配评审

本批沿用原成功代次与 PR #308，在父提交 `a2a4ed09` 审核实际 retained-auth-state、retained-deadline、retained-credential-boundary、retained-process-boundary、retained-recovery、retained-identity 和 psql 源码。三个公开候选各自消费一次原宿主登记、建立独立截止，不能直接串接；凭据候选在返回前释放全部五个描述符，持续进程候选在返回前释放六个句柄，旧 recovery 则只保存数值投影。原 psql 固定参数仍指向源 pgpass 路径，不具备封印描述符继承交接。任何公开报告、原文件路径、单独 PID/启动刻度或复制对象均不能充当下一阶段的授权。

实际 Linux Node.js 22.16.0 独立专项 8/8，原 deadline 文件经 `git hash-object` 核对为 `c4b4fbc8edf2f99dbda1c083febe167018756783`，与远端一致，node --check 通过。确定性时钟专项验证单一预算扣减、两连接串行且拒绝第三次/复制、48 秒工作边界、失败后仅余清理、共享清理耗尽、时钟倒退永久拒绝、60 秒精确截止拒绝、连接完成不代表描述符释放。仅使用现有实际截止模块与临时独立断言，未运行联合装配、原仓库 51 项或完整 Node/Vite+ 质量链；GitHub 直连 DNS 失败。当前错误复盘原文 2671 行，Blob `4584928be5e4287bdde48b58665691a492bc9dea`，已程序化筛查全文及复核相关条目，但未完成逐段通读。按 AGENTS.md 本批仅更新设计和实际局部验证记录，不修改仓库可执行源码或测试。

下一代码批次保持原固定 60 秒（48 秒工作、12 秒预留清理），只消费一次原宿主范围，在原子打开之前建立唯一内部截止；原五个凭据描述符持有至两次串行连接及后端回收结束，原主进程、主后端、观察后端各一对持久句柄分别随事务身份绑定。原固定 SQL 名册、两次目录及四元身份复核、回滚与本地关闭顺序不变；原 psql 路径参数不得直接接入封印交接。详细阶段、失败与清理矩阵见 ADR-0080 §11.8.150。不得签发可复用外部句柄或连接许可，不更改总预算或固定 SQL，不将离线通过标为实际准入。Windows 正式 51 项仍待验收。本次不连接数据库、不读取实际凭据、不安装工具、不创建、启动、停止、删除容器或更改网络、卷、镜像、DDL/DML、ACL、现场与生产；所有实际访问、认证、回收、写入与准入继续 false。PR #308 保持 Draft、Assignee adui-dev，不合并。

### 2026-12-15 · A9-07c3b2 统一离线取证装配候选

在原 Draft PR #308 的 `650ae3dc` 上落实 ADR-0080 §11.8.150 的离线装配，新增 `scripts/gateway-trust-db-retained-assembly.mjs`，仅追加原凭据、持续进程及固定事务审核器的内部复用出口，不改变已有独立候选入口、固定 SQL、依赖、锁文件、数据库 Schema、既有实机入口或生产门禁。原宿主范围仅消费一次；在原子打开前建立唯一 60 秒截止（48 秒工作、12 秒预留清理），逐阶段登记五个原凭据合成句柄。两次连接使用同一冻结封印合成绑定，不构造旧源 pgpass 路径参数；直接复用原 psql 管道审核、固定六项设置、两轮初始目录和 23 类空库、两次四元身份、回滚及关闭。每次事务的首次和末次进程投影与同一管道实际查询返回的四元身份比较；主进程、主后端和观察后端原六个合成句柄持续持有，禁止与凭据句柄交叉复用。主连接关闭及独立回收成功才进入观察连接；末次审核两后端回收。进程逆序释放与凭据释放独立尝试，失败路径仍核对已登记原句柄；原统一剩余预算不足拒绝，不恢复截止或登记。末次宿主复核仍须尝试；错误仅保留固定阶段及固定事务诊断，成功报告不返回句柄、路径或授权。真实描述符继承、凭据内容、原生工具、真实数据库和实际后端回收仍未证明，全部实际准入保持 false。

原 `gateway-trust-db-retained-recovery.cases.mjs` 新增 12 组联合回归，总计 24 项；原 boundary 集中入口已包含该文件，无需改变 package.json 或共享配置。使用远端实际候选源码、原固定事务模块及原模拟程序的 V8 适配最终 24/24（原 12、新 12），2151 次适配断言、64 个模拟进程启动及关闭事件，零失败。覆盖单一原登记、同一封印绑定、双事务顺序、复制/并发、封印失败、事务/回滚/关闭失败、进程事务错配/句柄替换/跨类型复用、主后端未回收、观察连接异常、独立双释放、统一预算耗尽、失败名册覆盖及末次宿主漂移。V8 采用 Node 子进程/事件、Buffer、断言、计时器、随机数、util 等有限替身，不是原生 Node 子进程、完整 ESM 链接、类型检查或 Windows 正式验收。本轮另在 Linux Node 22.16.0 复验原截止模块独立 8/8，原 Blob c4b4fbc8edf2f99dbda1c083febe167018756783 一致；不将八项临时断言计入仓库正式测试数。

编码前通过连接器重新读取当前 AI_MISTAKES.md 全文原件（2671 行，Blob 4584928be5e4287bdde48b58665691a492bc9dea），程序化逐行筛查并复核相关条目；未进行逐段人工通读。GitHub 直连 DNS、完整原件本地恢复、固定 pnpm/Vite+ 均未具备，故本次不能宣称原生联合 Node、严格类型、正式配置/中文/文档及全仓质量通过。候选实现及测试的 Git Blob 已固定，Windows 集中增量应为凭据 24 + 持续进程 27 + 回收/联合 24 = 75 项。原 51 项尚未取得维护者正式实测，不重复已通过的无关专项。原保留双容器、网络、卷、镜像与回执不动；无实际凭据访问、数据库连接、认证、DDL/DML、ACL、启动、停止、清理或生产操作。仍需原生专用工具的来源/构建/镜像/权限/内核能力、真正继承描述符与同连接 SCRAM、实际集群身份、45 项新增对象只读预览及后续基准和准入专项。PR #308 保持 Draft、Assignee adui-dev，不合并。

### 2026-12-15 · A9-07c3b2 Windows 75 项验收关闭及原生合成能力自检候选

维护者 Windows 从 `20efe645` 快进到 `b57b8a47`，对格式化工作区执行原子描述符 24/24、持续进程身份 27/27、回收及联合装配 24/24，合计 75/75（3574.4342ms，失败、取消、跳过、todo 均为 0）；Vite+ 963 个文件格式正确、774 个受检文件零警告/Lint/类型错误、共享配置 11 个消费端、中文 810 文件、Markdown 114 份、Git 差异检查通过。维护者实际提交并推送 `05051020ebdfd58f8b4748f986ce8cb50b012e96`，远端确认其为原 `b57b8a47` 的单一后继，8 份格式化变更；对照文本及规范化差异未发现有意业务逻辑或断言变化（不是完整 AST 等价证明）。E-306 的候选释放门禁与统一离线装配正式 Windows 质量验收关闭，不重复这 75 项；不关闭真实句柄、凭据、数据库或安全准入。

新增 `scripts/gateway-trust-db-native-capabilities.c`（固定 236 行、11368 字节，Git Blob `e46f72e4e920b0ff3d44693ad3584ee47f8d1f60`，源码 SHA-256 `03891c38578423412323a0dbdda9ba07eb60fef696f17c332471509557fd1eda`），将 §11.8.148 临时实验后的独立内核能力测试固化为仓库自有、单一 `--self-test` 的合成自检源码。要求真实/有效 UID 与 GID 均为 999、无附加组、no-new-privileges=1、effective/permitted/inheritable capability 均为 0。只操作本程序自建 0700 临时目录、0600 合成文件、自建匿名 memfd 及自建子进程；固定 openat2 BENEATH/NO_SYMLINKS/NO_XDEV、statx AT_EMPTY_PATH 非零挂载 ID、同新建对象的两次描述符查找及符号链接/越界拒绝；封印 15 后验证写入/缩小/扩展均 EPERM，仍允许 chmod，恢复 0600 后 fork 子进程只重新打开本程序合成对象，比较设备、inode、权限、长度、零硬链接、封印位和固定合成字节；验证 procfs、原子相对查找、同本机子进程 PID 命名空间、pidfd 存活、退出事件、waitpid 回收及原目录 stat 不可再打开。无外部 PID/文件名/口令参数、实际凭据路径、网络、libpq、SQL、Docker 接口或实际数据库操作；仅在全部局部工作及回收检查通过时输出一行固定 JSON，失败无成功报告，退出码 2 参数、3 身份、4 文件、5 封印、6 进程。独立 Linux 实验需外部总超时监督，局部 pidfd 观察 2 秒不证明整体强制取消。仅 fork 继承，不证明 exec 继承、真实 PostgreSQL 19/libpq 或真实后端身份绑定。

新增独立构建配方 `deploy/docker/Dockerfile.gateway-trust-native-capability`（Git Blob `05b1e958d0d8c62c3c24f44beb2da76acf547c71`）：复用原固定 linux/amd64 Node 24.18.0-bookworm 基础镜像摘要 `sha256:5711a0d445a1af54af9589066c646df387d1831a608226f4cd694fc59e745059` 仅作编译阶段，专用 context 仅固定 `probe.c` 与 Dockerfile，校验源码 SHA-256、RUN network=none、严格 C17 静态编译、记录 ELF SHA-256；最终 scratch 仅装配 root:root 0555 ELF 与 0444 摘要文件、数值 USER 999:999、固定 source/scope 标签、无 shell/网络客户端/库/卷；默认空 CMD 触发参数拒绝退出 2。选择 scratch 是独立合成能力候选，避免继承 PostgreSQL 镜像的 VOLUME、入口和凭据环境；不能将该镜像未来的内核能力结论直接当成保留数据库容器证据。尚无目标编译镜像实际工具链、实际 BuildKit 输出、Image ID/平台清单/config/DiffID、归档独立 ELF 字节或 Docker Desktop seccomp/隔离运行证据；配方未执行，不能宣称已构建或镜像固定身份已核验。实际构建、镜像导出与独立隔离运行应分开授权，后续独立合成容器也不得共享保留现场 PID、网络、秘密、卷或宿主资源。禁止给旧容器安装/复制本轮本机 ELF 或增加任何 capability。

协作 Linux 6.18.64 x86_64、Debian GCC 14.2.0、glibc 2.41 使用 `cc -std=c17 -Wall -Wextra -Werror -Wpedantic -O2 -static -fno-ident -Wl,--build-id=none` 编译。初版在封印阶段实际退出 5；独立合成诊断显示 memfd statx 掩码 0x173f 含挂载 ID 位，但数值为 0，不能直接复用普通挂载 inode 的非零 ID 检查。修正后普通文件和 procfs 的 statx 约束保持，匿名 memfd 使用独立 fstat 与原对象元数据和封印审核（E-307）。最终重复两次编译所得 ELF SHA-256 均为 `0e6997518b72de103484140d0921e5a0f45a85bb30ad43f3e73a82568789fc23`，cmp 相同；readelf 实际确认为 ELF64 x86-64 EXEC，无 INTERP、无动态段。这只是协作机同工具链字节一致，不是固定 Node 编译镜像的预期 ELF 摘要。独立 10 项实际进程回归全部通过：正常及重复运行各退出 0、无/额外/错误参数各退出 2、root/错 UID/错 GID/额外附加组/缺少 no-new-privileges 各退出 3；两次成功 JSON 精确匹配预期字段，八次拒绝 stdout/stderr 均为空，所有测试 stderr 为空，10 秒外部超时均未触发，随机合成临时目录零残留。GitHub 已创建源码 Blob 与本机 git hash-object 完全相同；临时本机 ELF、调试副本和构建产物不是正式制品，不提交、不移植。

编码前重新取得当前 AGENTS、ROADMAP、PROJECT_CONTEXT、VALIDATION、ADR、相关需求/设计与仓库规范，并取得 AI_MISTAKES.md 2671 行原件（Blob `4584928be5e4287bdde48b58665691a492bc9dea`）程序化筛查全文与复核相关条目，未完成逐段人工通读。协作环境 GitHub 直连 DNS 仍失败，无 Docker、pnpm 或 Vite+；本轮不声明新增配方实机构建、镜像身份、Windows 或全仓正式质量通过。保留原双容器、网络、卷、镜像及回执不动，不实际创建第三容器、不运行旧工具、不连接数据库、不读取实际凭据、不执行 DDL/DML、ACL、清理、启动、停止、重启或生产操作。fixedImageVerified、actualCredentialAccessed、databaseAccessed、databaseAuthenticated、databaseBackendsReclaimed、productionAdmitted 等仍为 false。PR #308 保持 Draft、Assignee adui-dev，不合并。下一步先完成专用 context 与构建输出的实际固定身份和静态归档验证，再申请独立合成隔离能力运行；原保留现场的 helper 位置、权限、实际 libpq、同连接 SCRAM 和源字节真实性仍须独立证明。

### 2026-12-15 · A9-07c3b2 原生镜像独立取证候选

2026-12-15：维护者 Windows 在 ea86cbb2 完成增量静态验收（774 个文件零警告、零 Lint/类型错误，811 个中文文案文件、114 份 Markdown 通过，git diff --check 和 git status --short 无异常输出）。原 75 项正式离线回归继续有效。本批新增独立原生能力镜像构建与归档审核，不修改原保留现场。

固定 C 源与 Dockerfile 由原 Git Blob 和 SHA-256 双重绑定；专用临时 context 仅含 probe.c 和 Dockerfile。沿用本机 Docker Desktop Linux 引擎与默认构建器预检，固定 linux/amd64、构建步骤无网络、禁止代理及外部构建配置覆盖、关闭 provenance/SBOM 导出、无标签覆盖，仅加载候选镜像；基础镜像固定摘要仍可能需要获取，不将其宣称为完全离线构建。构建和归档审核使用独立显式确认。构建回执保留完整 IID、目标描述符、配置摘要（如有）、两个有序 DiffID、原 metadata/inspect 摘要；固定 .artifacts/gateway-trust-native-capability 目录拒绝覆盖和自动重试。后续审核绑定原回执、同次导出前后本地身份和原始归档 SHA-256，核对 OCI 目标/平台清单、配置、层摘要与解压后 DiffID；仅接受受限 USTAR、时间 PAX、普通或 gzip 层，固定两份 root 所有文件、0555 ELF 和 0444 摘要文件，拒绝额外载荷、链接、whiteout、动态 ELF、可写可执行段或可执行栈等。未知实际归档形态拒绝而不降级。结构和摘要审核不能代替来源真实性、安全扫描或实际运行隔离。

协作环境 Node 22.16.0 实际执行新增 10 组回归，10/10 通过，0 失败/取消/跳过/todo（最终复验 157.907024ms）；使用真实 Node、文件系统与合成 Docker 端口/OCI 归档，覆盖身份、元数据与层篡改、载荷名册/权限、ELF 结构、材料绑定、独立确认、上下文回收、失败留证、重复操作、回执及导出前后身份漂移。原 C 源与配方恢复字节均匹配远端 Git Blob；实际严格静态编译后由新增 ELF 审核器通过，ELF SHA-256 与上一批协作机结果相同（0e6997518b72de103484140d0921e5a0f45a85bb30ad43f3e73a82568789fc23）。三个 MJS 通过语法检查；核心审核模块局部 checkJs/type check 允许隐式 any，不作为正式 Vite+ 验收。协作环境无 Docker/pnpm/Vite+，未实际构建、导出镜像或运行容器；新 Windows 正式质量检查及目标 Docker 证据仍待执行。

门禁：先完成本批 Windows 增量检查，再单独执行构建确认；审核须在审阅实际构建回执后另行确认；本轮不启动任何候选容器。不修改既有数据库/工具容器、镜像、网络、卷、真实凭据，不访问/认证数据库，不执行清理、DDL/DML、ACL 或生产操作。fixedImageVerified、sourceAuthenticated、startupAdmitted、productionAdmitted 等不得提前置真。PR #308 保持 Draft、Assignee adui-dev，不合并。

### 2026-12-15 · A9-07c3b2 原生能力镜像 Windows 静态验收与实际构建失败

维护者 Windows 从 `ea86cbb2` 快进至 `7dbcc1b9`，格式化工作区新增专项 10/10（151.4002ms，零失败、取消、跳过、todo），Vite+ 966 个文件格式正确、777 个受检文件零警告/Lint/类型错误，11 个 TSConfig 消费端、中文 814 文件、Markdown 114 份及 Git 差异检查通过。维护者提交并推送 `d25593be6a6d1f5b69f14c61e6fc0b6119847a0f`；GitHub 确认为原提交的唯一直接后继，变更仅三份能力镜像 MJS。此前 75 项正式离线回归仍有效，不重复要求验收。

随后固定构建命令仅返回“可信采集原生能力镜像操作未完成，外部诊断已脱敏；保留证据，禁止自动重试”，未提供成功 JSON、实际退出码、证据目录名册或 Docker 构建阶段信息。源码显示外层仅保留 CapabilityRunError；动态导入、本机 Runner、固定材料/目录和共享构建器检查、最终回执写入等其他异常可能落入同一通用分支。构建阶段内部的受控失败通常另有固定阶段，故不能从该输出断言 Docker 已开始构建或推定具体根因。原拒绝保持，实际镜像构建、归档及隔离运行未验收。

下一步仅通过现有只读导出函数核对当前预检及固定证据目录名册，参见 VALIDATION 的本批追加说明；当前观察不追认此前的成功构建或恢复原授权。禁止重试、覆盖、删除/重命名失败证据或镜像、启动任何候选容器、操作原双容器/网络/卷、读取实际凭据、访问数据库、执行 DDL/DML/ACL 或生产操作。所有实际准入继续关闭。PR #308 保持 Draft、Assignee adui-dev，不合并。

### 2026-12-15 · A9-07c3b2 原生能力镜像只读预检通过及 E-308 分阶段诊断候选

维护者 Windows 在 `0dc61276` 完成 Vite+ 966 个格式文件、777 个受检文件零警告/Lint/类型错误、114 份 Markdown 及 Git 差异检查。执行 §11.8.154 的只读诊断，currentPreflight=通过、rejectedStage=null、evidenceDirectory=缺失；builder.commandSucceeded=true、nameCount=2、namesMatch/driverMatches/endpointMatches/statusMatches 均 true、errorFieldCount=0、driverOptionsFieldCount=0。当前本机 Docker Runner、固定材料读取/字节审核及默认内置构建器预检通过；当前固定证据目录不存在。该观察不证明上一次失败的唯一根因、未曾调用 Docker、原父目录可写或此前不存在镜像，不追认原构建回执。

E-308 最小诊断候选仅修改 `scripts/gateway-trust-db-native-capability-run.mjs` 与原 cases：固定材料分别读取及字节审核、默认构建器、证据父目录准备/身份、候选目录独占创建/身份、临时上下文创建/材料写入/复核、原始 metadata/IID 读取、镜像检查、回执审核、inspect 及最终回执写入分别标注固定阶段；真实 CLI 动态导入、Docker 预检、仓库根目录解析、构建/归档编排和结果输出不再统一吞掉异常阶段。只传播本模块内部固定错误或已知固定阶段，未知异常正文、路径、环境和 Docker 输出继续脱敏；失败不生成新的成功回执、不删除或覆盖证据，最终回执写入前重新检查父目录和候选目录。原构建参数与归档审核函数逐字相同，原材料、镜像、目录、构建器和生产安全门禁不放宽，独立确认参数及集中测试入口不变。原 10 组测试名保留，新增 4 组（前置拒绝、目录留证、原始元数据缺失、独占写入冲突），正式目标 14/14。

协作 Linux Node.js 22.16.0 实际恢复候选编排原件，Git Blob `2ba8764ebacdceeeeda579585bd557a8a5e5d844` 与 GitHub 完全一致，node --check 通过；独立临时原生 Node 探针 13/13（404.31362ms，零失败、取消、跳过、todo），使用真实文件系统、独占写入和两个真实 Node CLI 子进程；Docker 端口及镜像/材料/归档审核为固定合成替身，不是完整仓库 14 项、实际 OCI 或 Docker。测试候选 Blob `d1c90b0325b7b65a67e33e1d5f993a7e52583d70` 已逐项核对 10 个原用例名和 4 个新增用例名及 LF，未在本地执行该完整文件。GitHub 直连 DNS 失败，首次压缩传输校验失败未使用错误副本，改用原始编排文本并核对 Blob；无 pnpm/Vite+/Docker，正式全仓质量未执行。已重新获取 2686 行 AI_MISTAKES.md 全文（Blob `e293357ae10f1e00695e05ea7d29e634923eafde`），程序化遍历 795 段并审阅相关诊断、证据和交付错误条目，未逐段人工通读。E-308 诊断候选待正式复验，原构建失败根因仍未证实。

下一步仅对新修订执行 Windows 14 项定向测试、Vite+、共享配置、中文及文档检查；全部通过后由维护者显式选择一次新的固定构建确认，原目录若已存在则仍拒绝，禁止自动重试、删除/覆盖/重命名原证据或既有镜像。此次确认仅针对独立合成能力镜像，不授权归档审核或运行容器；失败返回完整固定阶段及退出码，停止并留证。构建成功也必须先审阅实际回执再独立授权归档。不操作原双容器、网络、卷或实际凭据，不访问/认证数据库、不执行 DDL/DML/ACL、启动或生产操作。PR #308 保持 Draft、Assignee adui-dev，不合并。

### 2026-12-15 · A9-07c3b2 E-308 正式质量验收与实际构建回执拒绝

维护者 Windows 在 `5f7d17e7` 格式化工作区执行原生能力镜像专项 14/14（197.0073ms，零失败、取消、跳过、todo），Vite+ 966 个格式文件、777 个受检文件零警告/Lint/类型错误、共享配置 11 个 TSConfig 消费端、中文 814 文件、Markdown 114 份及 Git 差异检查通过。维护者提交并推送 `5dc54ef104520fa66785879225e332a5b3096b18`，远端核实为原提交直接后继，两份 MJS 差异仅折行格式，无业务或断言变更。E-308 外层阶段诊断及四项新增回归正式质量验收通过，既有 75 项无需重复。

首次新构建调用因复制命令将确认参数与 `mWrite-Host` 拼接，被唯一固定确认参数门禁拒绝；不是 Docker 构建失败。维护者随后以正确独立确认参数执行，实际返回“可信采集原生能力镜像编排失败：构建回执及本地身份；外部诊断已脱敏；保留证据，禁止自动重试”，退出码 1。按当前编排源码，固定构建命令已返回 status=0、原材料后置复核、metadata/IID 有界读取和同 IID 本地 image inspect 调用已通过；在 receipt 内审核拒绝或异常，未到 inspect.json 写入及最终成功回执签发。未取得实际原始 metadata/IID 或当次 inspect 正文，不能断言具体子校验根因、候选镜像当前状态或整个构建已验收。原临时上下文回收未报额外失败不等于另有独立回收证明。

本批只读诊断复用现有固定目录、有界文件、本机 Docker Runner 及原 receipt 审核器；仅读 metadata.json、iid.txt 与当前原 IID 的两次 image inspect，输出原始证据摘要、已知审核阶段、描述符/摘要/平台/层及固定配置比较布尔值，不输出任意环境值、标签值、入口正文、路径、外部错误或完整配置。当前 inspect 不是此前未写入的原始 inspect，不能追认原成功回执，不能作为归档或运行授权。若名册、文件或镜像在观察期间变化即停止，不修改原证据。下一步依据实际投影修正确切拒绝项，并独立评审原镜像复核/留证方案；不重新构建、删除/覆盖/重命名目录、导出镜像、启动容器、操作原双容器/网络/卷、读取实际凭据、访问数据库、执行 DDL/DML/ACL 或生产操作。

本轮只追加文档及临时诊断说明，不修改仓库可执行源码或任何审核条件；当前诊断尚未在维护者本机执行，新增文档正式检查待验证。PR #308 保持 Draft、Assignee adui-dev，不合并。

### 2026-12-15 · A9-07c3b2 E-309 参数转义属性与保留镜像独立审核

维护者在 `cb4316ea` 完成 114 份 Markdown 检查及固定只读诊断，退出 0，`stable=true`。原失败目录恰有 metadata.json 和 iid.txt，未保存 inspect.json 或 build-receipt.json。本机 IID、目标描述符、Linux AMD64、双层 DiffID、固定用户/入口/标签/环境均匹配；目标 OCI manifest 长度 668，配置摘要缺省符合目标描述符模式。`firstRejectedCheck=入口运行属性`，仅 `runtimeAttributes.ArgsEscaped=false`，其余运行属性谓词均通过。此处 false 是原审核谓词结果，不是实际字段值；尚未直接取得实际字段类型或 OCI 配置原始字节。

候选修正仅在已审核 Linux AMD64、固定 exec 入口和空 CMD 的配置路径中，将 ArgsEscaped 与 Tty/OpenStdin/StdinOnce/AttachStdin/AttachStdout/AttachStderr 分开。依据 OCI [配置规范](https://github.com/opencontainers/image-spec/blob/main/config.md) 的遗留 Windows 命令行转义属性定义及 BuildKit [Dockerfile 转换实现](https://github.com/moby/buildkit/blob/master/frontend/dockerfile/dockerfile2llb/convert.go) 的 CMD 兼容赋值，接受缺省或真正布尔值，拒绝 null、字符串、数字、数组和对象；缺省按 false 投影，归档与 inspect 的布尔投影仍须一致。其他运行属性、平台、用户、入口、环境、摘要、层、文件权限、ELF 及资源门禁不放宽。固定审核子阶段仅从审核器私有 WeakMap 读取，拒绝同消息冒充，不回显任意外部异常。

增加独立唯一确认 `--confirm-review-retained-gateway-trust-native-capability`。CLI 固定本代观察四摘要，拒绝外部 IID、路径、摘要及构建器覆盖。原失败目录必须仍恰有两份原件；精确核对原件、导出前 inspect 原始字节、固定构建材料及修正后的配置审核后才执行一次有界 image save。归档长度、分块和摘要一致、导出前后 inspect 字节及原件复读一致、固定材料不变后，独占写入 `.artifacts/gateway-trust-native-capability-retained-review/observed-inspect.json` 和 `image.tar`。真实归档审核成功才独占签发 `retained-archive-receipt.json`，状态 GATEWAY_TRUST_NATIVE_CAPABILITY_RETAINED_ARCHIVE_REVIEWED；若结构审核失败，保留已写入的独立原始归档与观察，不签发成功回执。旧失败目录不写入、不改名、不删除；不生成或补造历史构建成功回执。

协作 Linux Node.js 22.16.0 将最终三个 MJS 及两份固定构建材料逐份恢复并核对 Git Blob：image `87e4be73b197463bcf3030b655d0963dc33ee87b`、run `7a749d0684aab943087cbfee7ea68a2e4dd2d012`、cases `02b68675adb292407a05788b08e16dbac56c04bd`、C `e46f72e4e920b0ff3d44693ad3584ee47f8d1f60`、Dockerfile `05b1e958d0d8c62c3c24f44beb2da76acf547c71`。三个 MJS node --check 通过；完整专项实际 20/20（320.240964ms），零失败、取消、跳过、todo；包含原 14 项及新增 6 项。使用真实 Node、文件系统、加密摘要、合成 OCI/ELF 归档与 Docker 端口替身，不等于实际 Docker 归档验收。协作环境缺 pnpm、Vite+、Docker，正式 Windows 检查、实际导出及现有镜像配置复验仍待执行。

后续仅在维护者明确选择并通过增量质量检查后执行本代独立归档确认；不得重建、重试、清理、改名或覆盖任一证据目录及原镜像，不运行容器、不操作原双容器/网络/卷、不读取实际凭据、不访问或认证数据库、不执行 DDL/DML/ACL 或生产操作。即使新审核成功，originalBuildReceiptPresent、originalBuildInspectPresent、historicalBuildReceiptRestored、originalContextReclaimVerified、fixedImageVerified、sourceAuthenticated、startupAdmitted、productionAdmitted 仍为 false，不可追认原构建成功或直接准入运行。PR #308 保持 Draft、Assignee adui-dev，不合并。

### 2026-12-15 · A9-07c3b2 保留归档实机验收及独立合成隔离计划候选

维护者 Windows 从 `3159c687` 格式化工作区完成原生能力镜像 20/20 专项（241.2898ms，零失败、取消、跳过、todo），Vite+ 966 个文件格式正确、777 个受检文件零警告/Lint/类型错误、共享配置 11 个 TSConfig 消费端、中文 814 文件、Markdown 114 份、Git 差异检查通过。维护者提交并推送 `c5c5bac1809bcb5d1842f392e1b6580a31d1d77c`，远端核实为 `3159c687` 唯一直接后继，两份 MJS 差异仅格式折行，无有意逻辑或断言变化。实际独立保留镜像审核返回 GATEWAY_TRUST_NATIVE_CAPABILITY_RETAINED_ARCHIVE_REVIEWED，退出码 0；archivePayloadVerified、staticElfStructureVerified、localImageIdentityBound、retainedEvidenceRechecked、archiveRetained 均为 true。E-309 修正及本次实际归档审核验收通过；既有 75 项和此次 20 项正式质量无需重复。原失败构建的 inspect 和成功回执仍缺失，未恢复历史回执或证明原上下文回收。

实际固定观察：imageId/targetDigest/manifestDigest `sha256:aa590d3524bd337ad3bb527ea14df6c34ed565cf320c6929507ccf9d67b39a57`，TARGET_DESCRIPTOR，reportedConfigDigest=null；configDigest `sha256:d1792bbbb60329d8e6744985b9e53bdba22e8e724612588180b6b4de390bf12f`；archiveSha256 `sha256:8c15db9682b8bafe613099d2d6b8af3eba1e77eb5df9e22c74ad6d3415ff817d`；elfSha256 `sha256:2daaf5fb7e8b2013af733f557e56ab363d72bccb1251bb7dd0688d36a74d01bb`。两个有序 DiffID 为 `sha256:35fd466ef73adfa474c3e2f197e0acaed003af85fd8986cfa1d796406a6eb3c7`、`sha256:611134c9f82ca96543f6d79ba48ff58e1361ea98cf8bc8f6b36f37241a3a01cc`；层摘要为 `sha256:b0ad6418870440c97ee1397a35dd8a47769f76b81fc917c1cdd00dfafe9bdc1b`、`sha256:c09da2332aaea396dcc6bc149b0904a95f75307820f2b5335f9448ce50a041a7`。原 metadata `sha256:50fa916c6e0489acd23e8ea4c87b3ed568dfde08c2bf65a5e771a974244c856f`、IID 文件 `sha256:e38fa0b2412ea0660d15c2db3a5eb3845dfc81dc0b9caa37a1eb766ecff968fa`、稳定 inspect `sha256:4146bbb051563f63f0c7ed2262bf8dc3c0cd2e7136bb9ee8cc32c3f27e97dba5`；固定 C/配方 SHA-256 分别 `03891c38578423412323a0dbdda9ba07eb60fef696f17c332471509557fd1eda`、`8fa92c04f79642187a8b507bcd20a94bffda38eb120901c4b9d5e47fde40d499`。目标 ELF 不要求与不同编译器/libc 的协作机 ELF 相同；结构与摘要不能证明编译来源真实性。

依据 §11.8.152、§11.8.157，新增只读 `scripts/gateway-trust-db-native-capability-isolation.mjs`，仅接受 `--confirm-plan-gateway-trust-native-capability-isolation`。CLI 绑定本代已验收固定摘要，调用原 fixedDirectory/readBounded、材料及 OCI/ELF 审核器；严格核对原失败目录两份、独立归档目录三份证据及固定 C/配方，重构原独立归档回执并按原 JSON.stringify 加 LF 的字节形式精确比较，不签发或补造历史回执。复用原 Windows 本机 Docker Desktop Runner；两次只读查询引擎 ID 的摘要、SecurityOptions（仅接受内置 seccomp 的已知形态）、完整同 IID 的 inspect 原字节和专用固定名称/标签的容器及专用标签网络/卷空基线，再复读全部固定原件，变化即拒绝。只输出绑定归档、镜像、ELF、回执摘要、引擎/安全选项摘要及候选契约的 planSha256。该摘要不具有授权语义，不等于实际 Engine 隔离或运行能力，不写入任何证据、不重新 build/save、不创建容器或触碰原双容器。

候选独立容器契约（待维护者对实际运行方案独立审批）：专用名称 adui-scada-gateway-trust-native-capability-selftest 和标签 org.adui.scada.lab=gateway-trust-native-capability-selftest；固定 Linux AMD64、999:999、原 exec 入口 /capability-selftest、唯一 --self-test，network none、独立 PID 命名空间、IPC none、独立 cgroupns、只读根、ALL cap drop、no-new-privileges、内置 seccomp，不使用 privileged/附加组、外部环境覆盖、绑定挂载、数据卷、外部设备或发布端口；唯一自建合成资源所需 /tmp tmpfs 为 rw,nosuid,nodev,noexec,size=1m,mode=1777。候选预算 16 PIDs、64 MiB 内存及同等总内存交换上限、CPU 0.5 核（contract.cpuQuota 表示核数），local 日志上限 1 MiB 单文件、restart no、pull never、不自动移除或重试，工作总截止候选 10 秒。实际创建仍需下一批独立确认、同次重新审核计划和资源空基线、停止态 HostConfig/Config/Mounts/NetworkSettings 证据和独立启动门禁；超时不能据 CLI 退出推定容器已退出或回收，不放宽 seccomp/capability，不操作旧现场。来源认证及实际镜像安全扫描仍未完成，有限合成实验不能替代真实数据库/工具隔离与生产准入。

新增 `scripts/gateway-trust-db-native-capability-isolation.cases.mjs` 共 9 组，接入 `test:gateway:trust:boundary` 及共享配置精确断言，不修改既有 20 项用例。协作 Linux Node.js 22.16.0 实际恢复并核对两个最终候选 Git Blob：实现 `b5598acc1f1049862f9b72b7f846da62487e29fa`、cases `b9a78c7559f9956edc8dd3989270b81c7b597dc7`；node --check 两份通过，新增专项实际 9/9（403.09479ms，零失败、取消、跳过、todo）。真实文件系统、加密摘要、原生 Node 和三次非法参数 CLI 子进程；Docker 端口、材料及 OCI/ELF 审核器使用合成替身，正向 CLI 实际接线、真实 Docker 只读计划与正式 Vite+/中文/文档检查未执行。协作环境 GitHub 直连 DNS 失败，无 Docker/pnpm/Vite+；重新获取当前 2709 行 AI_MISTAKES.md 全文（Blob `7ff171383548d2e11929b43902fad4edd64894b2`），按 800 段程序化筛查并复核相关错误条目，未逐段人工通读。

原失败及独立归档证据目录保持不动，不重复构建/导出、重试、清理或覆盖原镜像/证据，不创建、启动或删除任何容器、网络、卷，不读取真实凭据，不访问或认证数据库，不执行 DDL/DML/ACL。planOnly 为 true；executionAuthorized、historicalBuildReceiptRestored、fixedImageVerified、sourceAuthenticated、runtimeIsolationVerified、imageSecurityVerified、containersCreated、containersStarted、actualCredentialAccessed、databaseAccessed、databaseAuthenticated、startupAdmitted、productionAdmitted 均为 false。PR #308 保持 Draft，Assignee adui-dev，不合并。

### 2026-12-15 · A9-07c3b2 独立合成隔离计划实机通过及 E-310 中文门禁修正

维护者 Windows 从 `c5c5bac1` 快进至 `e5aa252e199a459f69cad388d282ec0fd7bc0136`，格式化后独立隔离计划专项 9/9（404.712ms，零失败、取消、跳过、todo），Vite+ 968 个文件格式正确、779 个受检文件零警告/Lint/类型错误，共享配置 11 个 TSConfig 消费端通过；中文检查报告隔离计划实现的 7 处 JSDoc 缺少中文，退出 1，后续文档、Git 差异及工作区状态检查未执行。正式整体质量验收未关闭，尚未取得格式化工作区与远端树一致性的证据。

维护者随后独立执行固定只读计划，实际返回 `GATEWAY_TRUST_NATIVE_CAPABILITY_ISOLATION_PLAN`，退出码 0。imageId `sha256:aa590d3524bd337ad3bb527ea14df6c34ed565cf320c6929507ccf9d67b39a57`、archiveSha256 `sha256:8c15db9682b8bafe613099d2d6b8af3eba1e77eb5df9e22c74ad6d3415ff817d`、elfSha256 `sha256:2daaf5fb7e8b2013af733f557e56ab363d72bccb1251bb7dd0688d36a74d01bb`、observedInspectSha256 `sha256:4146bbb051563f63f0c7ed2262bf8dc3c0cd2e7136bb9ee8cc32c3f27e97dba5`，与已验收固定身份一致；retainedReceiptSha256 `sha256:5db90215f6ae020edc505cdb498146c1c4cfffb14803aa969cb90d584b617824`、engineIdSha256 `sha256:ad2dbc4ed8903183d86703dcc6a911d5c423e8e35102a0157b7f68cd09f21480`、securityOptionsSha256 `sha256:4ee116007ae00bf2c86ad040e719a37b68c0dd08160d5667bf9458b7a5678566`、planSha256 `sha256:25acbaed73a1b4d2d78426e42c76b3b943083c81d3df78171ca2afcb16ef1c9b`。archiveReverified、retainedReceiptReverified、localImageIdentityBound、dedicatedResourcesAbsent、planOnly 均为 true；executionAuthorized、historicalBuildReceiptRestored、fixedImageVerified、sourceAuthenticated、runtimeIsolationVerified、imageSecurityVerified、containersCreated、containersStarted、actualCredentialAccessed、databaseAccessed、databaseAuthenticated、startupAdmitted、productionAdmitted 均为 false。实际只读计划验收证据单独保留，不将其视为执行授权或整体质量通过。

E-310 最小修正仅更改隔离计划实现的两段 JSDoc：为 AcceptedObservation 补充中文说明，将 IsolationPorts 的对象字面量类型改为等价的对象 typedef 与五条带中文说明的 property；原成员名、参数、返回值、可选 error 类型和观察摘要成员不变。原实现经反向替换两段注释后与父提交全文完全一致，测试文件、运行命令、固定契约、摘要和安全门禁不变。不改中文检查器、依赖、锁文件或测试断言。

协作验证：按远端中文检查器的逐行判断规则在完整目标源码复现 7 处失败，修正后 0 处；【验收证据更正】此前报告的独立 TypeScript strict checkJs、类型等价断言及候选夹具 node --check 未实际执行，撤回相应通过结论；当次实际只有中文检查规则的独立复现及源码文本对比，不属于原生 Node 或正式类型检查。维护者随后提供的实际 Windows 正式验收仍有效。未重新执行完整 9 项测试、原中文检查 CLI 全仓、正式 Vite+ 或文档门禁。已获取当前 2715 行 AI_MISTAKES 全文并程序化筛查相关条目，未逐段人工通读。

下一步仅完成中文、格式/Lint/类型、共享配置、Markdown 及 Git 差异复验；已通过的 75、20、9 项专项与实际只读计划不因注释修正而要求重复。若格式化产生未提交差异，审阅并保留，不强制覆盖。正式质量关闭后依既定路线独立审批停止态容器创建及核验，之后再独立审批启动；不将旧计划摘要用作授权，实际资源操作前须重新复验固定身份和空基线。不重复构建/导出，不删除或覆盖证据，不操作原双容器、网络、卷或实际凭据，不访问或认证数据库，不执行 DDL/DML/ACL 或生产操作。PR #308 保持 Draft，Assignee adui-dev，不合并。

### 2026-12-15 · A9-07c3b2 E-310 正式关闭及独立停止态创建候选

维护者 Windows 在 `d1a714a9` 格式化工作区实际完成中文 816 个自有文件、Vite+ 968 个格式文件/779 个受检文件零警告、Lint 和类型错误、共享配置 11 个消费端、Markdown 114 份及 Git 差异检查。已核实维护者格式化提交 `92360f5253b23cc1b1be0bd928d31354753e9708` 为直接后继，两份 MJS 差异仅折行和等价括号调整，未发现业务、参数或断言变化。E-310 正式关闭，原 9/9 和实机只读计划证据继续有效。

新增独立停止态创建候选 `scripts/gateway-trust-db-native-capability-stopped.mjs`，唯一确认 `--confirm-create-stopped-gateway-trust-native-capability`，复用原本机 Runner 和同次只读计划，要求重新计算 planSha256 精确匹配 `sha256:25acbaed73a1b4d2d78426e42c76b3b943083c81d3df78171ca2afcb16ef1c9b` 及原准入标志。固定专用镜像、名称、标签、linux/amd64、999:999、/capability-selftest --self-test、network none、私有 PID/cgroup、IPC none、只读根、ALL cap drop、no-new-privileges、内置 seccomp、1 MiB /tmp tmpfs、16 PIDs、64 MiB 内存及同等总交换上限、0.5 CPU、无重启/拉取/自动移除、local 1 MiB 单文件日志。本批另外固定 runc、init=false、禁用健康检查，均为候选限制，不改变原计划摘要或放宽权限。

预检通过后在 `.artifacts/gateway-trust-native-capability-stopped-review` 独占创建目录并以 wx 写入 `create-intent.json`；至多一次固定 docker container create（单次 CLI 截止 30 秒）。完整返回 ID 后审核两次完整 inspect 文本及 selected Config、HostConfig、Mounts、NetworkSettings 字段：created、PID 0、起止零值、未运行/暂停/重启/OOM/死亡、入口/用户/标签/环境、固定实际 OCI manifest digest/668 字节/mediaType、若提供 platform 须为 linux/amd64；所选资源隔离配置及部分默认屏蔽/只读路径，非完整内核策略。两次观察间调用新增 recheckGatewayTrustCapabilityStoppedHost，双次复验原件、当前镜像、引擎及安全选项、名称与标签仅本次 ID、专用标签网络和卷为空，末次复读原件。创建前后七项身份摘要及完整 inspect 文本一致，独占目录身份与意图字节复核后以 wx 留存 `stopped-receipt.json`，输出 GATEWAY_TRUST_NATIVE_CAPABILITY_STOPPED_CREATED。stoppedReceiptSha256 是 imageId、planSha256、containerId、inspectSha256 四元 JSON 的绑定摘要，不是回执文件摘要；不保存任意 inspect 原文。失败只输出固定脱敏阶段，保留现场；超时、创建或写入失败不证明未创建或没有不完整文件，不自动重试、删除、启动。独占证据目录不是可信跨进程锁或审批，实际操作须独占本机 Docker。

恢复上轮候选四份原件并核对 Git Blob：隔离实现 `1047e2240e5395071c2cfeafe8b61e634218e17e`、隔离 cases `e0406660a637d8b6eba58211b2acf01f7d3bb13b`、停止态实现 `ad9b3020adfbbc0dd5b290cd55997a221c3469c6`、停止态 cases `9cd51ce8b8e487a1deef0054db88c7fd6ab69e52`。Node.js 22.16.0 四份语法检查通过，真实联合 node --test 22/22（原 9、创建后复验 3、停止态 10，375.471594ms，零失败/取消/跳过/todo）。真实文件系统、加密摘要和六次非法参数 CLI 子进程；Docker、归档审核和停止态回执端口使用合成替身。原中文检查器 Blob `3b0b0a862ca3b15018d8fbd04cbb8f1eceb99cd9` 独立 10 文件夹具通过（四份原件及六个空配置占位）。TypeScript 5.8.3 strict checkJs/noUnusedLocals/noUnusedParameters 报告三个未恢复动态依赖模块六条 TS2307，非完整类型检查通过。Git 直连 DNS 失败，协作无 pnpm/Vite+/Docker，未执行正式全仓检查、真实正向 CLI、真实创建意图/回执写入或容器创建。已取得 2723 行 AI_MISTAKES 全文并筛查相关条目，未逐段人工通读。

原 boundary 测试入口和共享配置精确断言增加新 cases。正式 Windows 质量通过后须维护者明确确认一次独立停止态创建；实际 inspect 默认形态仍待本机核实。成功仅表示 containersCreated/stoppedConfigurationVerified/resourcesRetained/postHostReverified=true；containersStarted、executionAuthorized、historicalBuildReceiptRestored、fixedImageVerified、sourceAuthenticated、runtimeIsolationVerified、imageSecurityVerified、actualCredentialAccessed、databaseAccessed、databaseAuthenticated、startupAdmitted、productionAdmitted=false。内核能力实际运行须独立设计、审阅固定回执、复验及启动审批。禁止直接 docker start/run/exec、重试、删除或覆盖原证据、重建/导出镜像；不操作原双容器、网络、卷、真实凭据，不访问/认证数据库或执行 DDL/DML/ACL、生产操作。PR #308 保持 Draft、Assignee adui-dev，不合并。

### 2026-12-15 · A9-07c3b2 停止态创建候选正式质量验收通过

维护者 Windows 从 `92360f52` 快进至 `2937dbc2`，执行格式化后联合专项 22/22（原隔离计划 9 项、创建后宿主复验 3 项、停止态 10 项，436.1624ms，零失败、取消、跳过、todo），中文 818 个自有文件、Vite+ 970 个格式文件/781 个受检文件零警告、Lint 和类型错误、共享配置 11 个 TSConfig 消费端、Markdown 114 份及 Git 差异检查全部通过。维护者格式化提交 `1c4de10e43535a5874236163eba23fd9d9e5bc8d` 已推送；远端比较确认是 `2937dbc2c442f957d2c832384bcb752546822afe` 的唯一直接后继，四份 MJS 差异为折行、尾逗号和 emptyMap 返回表达式外层等价括号。按保留字符串及注释的轻量词元比较复核，未发现业务逻辑、隔离参数或断言变化。此为静态比较及维护者实测记录，不是协作机重新运行测试。

格式化后四份源码 Blob：隔离实现 `8d04b49971199c541f0883b9ea17a79ebffe8844`、隔离 cases `f692ba63706fe238d3d887fa7651bd0aa77ecb7c`、停止态实现 `90cc540c9bbd32802c84b21b00efe738d42b142b`、停止态 cases `175215797180a1faed8981ae4e98383ae7c1c65a`。正式增量质量关闭。

E-310 的历史协作机独立 TypeScript 类型等价及 Node 语法通过描述无实际执行依据，已明确撤回；本次正式质量关闭只依据维护者提交的真实 Windows 日志及远端源码身份。该更正不否定维护者此前已通过的 9 项、实际只读计划或本次 22 项实测。

维护者同意继续，下一步由维护者在独占的 Windows 本机 Docker Desktop 环境单独执行固定停止态创建确认，至多一次。沿用 ADR-0080 §11.8.160，不更改执行源码、旧计划摘要、原件或固定镜像，不重复已通过的 22/20/75 项及实际归档或只读计划。执行前由现有脚本同次重新核验固定原件、宿主身份及专用资源空基线；独占留存创建意图，创建后复验两次完整停止态及固定资源名册。若任何阶段拒绝或超时，保留现场，不自动重试、删除、启动或签发成功回执。实际停止态创建及核验尚未执行，未取得成功回执；不将质量通过或计划摘要视为启动授权或内核隔离证据。不操作原双容器、网络、卷、真实凭据或数据库，不执行 DDL/DML/ACL 和生产操作。PR #308 保持 Draft、Assignee adui-dev，不合并。

### 2026-12-15 · A9-07c3b2 停止态实机通过及独立内核能力自检候选

维护者 Windows 在 `1c4de10e` 对应已验收执行源码工作区实际执行固定 `--confirm-create-stopped-gateway-trust-native-capability`，返回 `GATEWAY_TRUST_NATIVE_CAPABILITY_STOPPED_CREATED`、退出码 0。containerId `b00efba55aad60ac8c16d49c52683696ac3c77d88e6656676748914fac48a5ef`，imageId `sha256:aa590d3524bd337ad3bb527ea14df6c34ed565cf320c6929507ccf9d67b39a57`，planSha256 `sha256:25acbaed73a1b4d2d78426e42c76b3b943083c81d3df78171ca2afcb16ef1c9b`，inspectSha256 `sha256:6bff3849b6d0a39698496f74ebe4e399229ce446dc131b4af6b2c51366f940ba`，stoppedReceiptSha256 `sha256:999fca8abb42636d833b9a92213daaa926ba2360d85b3c5634831e7d2b12a2ee`。协作实际 Node SHA-256 重算固定四元 JSON 绑定匹配，非回执文件摘要。stoppedConfigurationVerified、containersCreated、resourcesRetained、postHostReverified 为 true，其余启动、运行隔离、实际凭据、数据库、镜像安全及生产准入标志为 false。停止态实机验收关闭；未单独读取维护者本机回执文件原字节，保留固定容器及原件。

新增 `scripts/gateway-trust-db-native-capability-runtime.mjs`，唯一独立确认 `--confirm-run-gateway-trust-native-capability-selftest`。固定本次完整容器 ID、四元停止态绑定及原计划七项宿主身份，复用 Windows 本机 Runner、停止态审核及固定原件/宿主名册复验。启动前核对原目录精确两文件名册、重构原意图及回执的 JSON 加 LF 原始字节、停止态 inspect 摘要、从未启动及空日志。独占新目录 `.artifacts/gateway-trust-native-capability-runtime-review` 和 `run-intent.json`，再核对原件及停止态；只允许一次固定 ID 的 `docker container start --attach`，无交互输入。CLI 超时 10000ms，附着单调时钟耗时检查；独占 `attach-observation.json` 留存脱敏退出码、错误、耗时、固定帧匹配及有界 stdout 摘要。仅接受 C 源唯一成功 JSON 帧加 LF、空 stderr、CLI 退出 0。实际退出必须 exited、PID 0、退出 0、无 OOM/错误/重启、起止时间合法且运行不超过 10000ms（毫秒精度）；比较 ID、镜像描述符、Created、入口/参数、Config、HostConfig、Mounts、NetworkSettings，复用原审核器的静态配置判定，不篡改真实退出证据。仅在同一端口前后两次实际 version/info 匹配 E-296 固定 Engine 29.10.1/API 1.57/GitCommit 54cd494/linux/amd64/cgroup v2/不支持 OomKillDisable 时，允许 false 到 null 默认展示转换，其他字段保持严格比较。独立 logs 精确匹配附着帧，原件、固定宿主及完整退出 inspect 再次复验后独占写 `runtime-receipt.json`，返回 GATEWAY_TRUST_NATIVE_CAPABILITY_RUNTIME_REVIEWED。syntheticKernelCapabilitiesVerified、exitVerified 仅代表该固定合成程序报告及退出核验，不等于完整 runtimeIsolationVerified、真实凭据、数据库、来源认证、镜像安全或生产准入。CLI 超时不能保证远端进程强制终止；异常或超时保留现场，禁止自动重试、删除、停止或 kill，不签发成功回执，后续只读诊断及具体处置独立评审。

协作 Linux Node.js 22.16.0 实际两份新增 MJS node --check 通过；完整新增专项 6/6（226.565128ms，零失败、取消、跳过、todo）。真实 Node、加密摘要、三次真实非法参数 CLI 子进程；Docker、固定宿主、停止态审核和文件留证端口使用合成替身，非真实正向 CLI 或 Docker。覆盖独立确认、一次启动、回执与前置拒绝、附着超时/错误/帧、退出及证据漂移、固定 OOM 转换及未知引擎拒绝。本地实际测试文件与远端 Blob 完全一致：runtime `4f99fd83b3b3bcb636d0276f55932a577f9442fe`、cases `2f92dc4379ebffa5fbe66f88423c82d5da8725a7`。远端两份源码按原中文检查规则模拟筛查 0 处，C 成功帧逐字节比较一致。实际局部 TypeScript 5.8.3 strict checkJs/noUnusedLocals/noUnusedParameters 使用本机 Node 类型声明报告五个未恢复动态导入 TS2307，非完整类型检查通过。GitHub 直连 DNS 失败；协作无 pnpm、vp、Docker，未执行正式全仓质量、真实正向 CLI 或容器启动。已取得当前 AI_MISTAKES 全文 2732 行并筛查相关条目，未逐段人工通读。

先执行 Windows 新增 6 项和增量质量门禁；正式质量通过后须维护者另行明确确认一次固定合成自检。不得重复已通过的 75/20/22 项、归档、实际只读计划或停止态创建。不得直接 Docker start/run/exec、重试、删除或覆盖原证据；无并发 Docker 操作，保留独立容器及原双容器、网络、卷。不操作真实凭据或数据库，不执行 DDL/DML/ACL、生产操作。实际运行尚未取得证据，PR #308 保持 Draft、Assignee adui-dev，不合并。

### 2026-12-15 · A9-07c3b2 独立原生能力运行候选 Windows 质量验收

维护者 Windows 在 `e9df2ba8` 拉取后的工作区执行 `vp check --fix`，随后运行新增原生能力专项 6/6（238.2658ms，0 失败、取消、跳过、todo）、中文文案检查 820 个文件、`vp check` 972 个格式文件及 783 个受检文件零警告/Lint/类型错误、共享配置 11 个 TSConfig 消费端、Markdown 114 份和 `git diff --check`，均通过。两份运行核验 MJS 经格式化后由维护者提交并推送 `d4c0503f3ab2cd8874e9e0f5382722620b688f25`，提交钩子 `vp check --fix` 通过；GitHub 已核对该提交及两份变更文件。证据来自维护者提供的终端记录，非协作环境再次执行；未取得推送后本机工作区状态。Windows 新增运行候选质量门禁按证据关闭，不等于实际容器自检。

下一步仅允许维护者在原 Windows Docker Desktop 环境、确认无并发 Docker 操作后，独立执行一次既有固定合成自检入口。保留原固定容器、镜像、停止态回执、原双容器及网络和卷；不重新创建、不直接 Docker start/run/exec、不重试、不自动停止或删除、不改证据、不操作真实凭据或数据库，不执行 DDL/DML/ACL。仅通过唯一显式运行确认参数进行本机一次性操作，不将开发授权或质量通过视为实际执行证据。10 秒 CLI 截止不保证远端进程终止，任何失败均保留现场并停止后续流程。实际内核能力自检、数据库及生产准入仍未验收；PR #308 保持 Draft、Assignee adui-dev，不合并。

当前执行源码仍为维护者已格式化的 `d4c0503f` 对应版本；本轮仅同步文档，不改变执行参数、既有容器绑定、原件审核、成功帧、运行时隔离判断或准入标志。下一项实际运行仅使用 `node scripts/gateway-trust-db-native-capability-runtime.mjs --confirm-run-gateway-trust-native-capability-selftest`。成功须取得 `GATEWAY_TRUST_NATIVE_CAPABILITY_RUNTIME_REVIEWED`、退出码 0、syntheticKernelCapabilitiesVerified 与 exitVerified 为 true，并保留独占运行意图、附着观察及运行回执；完整运行隔离、实际凭据、数据库及生产准入仍为 false。

### 2026-12-15 · A9-07c3b2 独立原生能力运行前日志观察拒绝

维护者 Windows 从 `d4c0503f` 快进至 `2ac854894bb9caff5aca59276e0003ec7c4f9bcc`，`vp check` 972 个格式文件、783 个受检文件零警告/Lint/类型错误，114 份 Markdown、Git 差异检查及空工作区输出通过。随后单独执行固定原生能力自检入口，得到“可信采集原生能力运行核验失败：运行前日志观察；外部诊断已脱敏；保留现场，禁止重试、删除或直接启动”，实际退出码 1。真实自检未通过，Windows 静态质量验收仍有效。

远端 runtime Blob `708c4776d16c610aa16824a744dc6454cf3280ba` 中，`query(logs, "运行前日志观察")` 位于原件、停止态、宿主复验及 OOM 前置判断之后、独占 reserve 和附着 start 之前。该阶段拒绝覆盖命令异常、非零或空退出状态、非字符串 stdout、非空 stderr 和超限输出；若查询成功但日志非空则是另一个错误“运行前日志非空”。按控制流本次未调用 reserve、start、observe 或 retain，实际容器及目录状态仍需独立本机复验；没有运行成功回执。原始 Docker 退出码、stderr 和 error 类型未保留，不能认定具体根因或 C 程序失败。

已读取固定引擎 GitCommit `54cd494` 的 [daemon/logs.go](https://github.com/moby/moby/blob/54cd494/daemon/logs.go)、[daemon/container/container.go](https://github.com/moby/moby/blob/54cd494/daemon/container/container.go) 和 [daemon/logger/local/local.go](https://github.com/moby/moby/blob/54cd494/daemon/logger/local/local.go)：未运行容器的日志读取可调用 StartLogger，local 驱动可初始化内部日志目录和文件。因此日志查询并非保证无守护进程内部存储副作用，不能用缺少日志文件或该源码推定本次实际错误；禁止直接读取、创建或改写 Docker 私有日志文件。

暂时冻结原实际运行入口，保持原镜像、容器、停止态证据、双容器、网络和卷。只允许同一 Windows 本机受控 Runner 的固定容器观察：先核对固定完整 inspect 摘要、从未启动状态、同一引擎及运行意图目录不存在，再独立一次查询日志命令的退出码、异常分类、stdout/stderr 字节数及脱敏分类，复核观察前后状态；若前置漂移则不查询日志。该查询可能初始化 Docker 内部日志存储，但不启动容器、不写项目证据或签发回执。禁止重试原自检、直接 start/run/exec、停止、删除、覆盖、手工补证、放宽日志门禁或操作真实凭据及数据库。具体修复和首次启动的独立授权须依据实机诊断结果再评审；PR #308 保持 Draft、Assignee adui-dev，不合并。

### 2026-12-15 · A9-07c3b2 固定容器日志拒绝实机诊断

维护者 Windows 执行 §11.8.164 独立诊断，诊断程序退出码 0，engineMatched、stoppedInspectMatched、runtimeDirectoryAbsent、stable 均为 true，containerStarted、databaseAccessed、productionAdmitted 为 false。固定 `container logs` 命令实际退出码 1、logErrorCode=null、stdoutBytes=0、stderrBytes=83、stderrSha256=`sha256:73cd41bda8d98d78c6c4122d7b314135fc53d000c8fd060b86ccb721efb31ec6`；仅 daemonError=true，missingFile、permissionDenied、loggerError、localLogDirectoryError、invalidArgument、timeout、bufferExceeded 分类均为 false。此处诊断程序成功仅代表前后观察稳定，不代表日志查询或真实原生自检通过。原固定容器仍符合从未启动的完整 inspect 及停止态审核，运行意图目录不存在。

协作复核固定 Engine `54cd494` 的 daemon 日志 API、local 日志驱动和相关错误定义；对照源中已知错误及候选未启动错误文本实际计算摘要，未匹配已观察的 83 字节 stderr SHA-256。分类 false 仅代表既有正则未匹配，不能排除对应底层根因；原诊断未保留错误正文，故不能以摘要或 daemonError=true 推断确切语义，更不能按摘要直接接受失败。

下一步只为定位原错误，在同一维护者 Windows 本机受控 Runner、无并发 Docker 操作时，复核固定引擎、容器完整停止态摘要和运行意图目录不存在后，独立一次固定日志查询；观察前后保持一致，且状态 1、无子进程错误、stdout 为空、stderr 83 字节及摘要与上述实际观察完全一致时，仅在本机显示单行已绑定 Daemon 错误理由，供维护者检查并按需脱敏后提供。不采集其他容器日志、环境值或私有日志文件，不写项目证据。若证据不匹配或漂移，保留拒绝，不继续。禁止重试原自检、跳过日志门禁、直接 start/run/exec、停止、删除、重新创建、补造或覆盖证据，不访问真实凭据或数据库；修正及首次启动须根据实际错误再评审。PR #308 保持 Draft、Assignee adui-dev，不合并。

### 2026-12-15 · A9-07c3b2 日志压缩冲突根因及新一代隔离修正候选

维护者 Windows 执行 §11.8.165 固定错误理由提取，实际返回 GATEWAY_TRUST_NATIVE_CAPABILITY_LOG_REASON，stable=true、errorMatched=true、containerStarted=false、databaseAccessed=false。实际错误正文为 `Error response from daemon: compression cannot be enabled when max file count is 1`。输出中未附最后一行诊断退出码，不补记退出码。协作机实际 Python SHA-256 复算该 ASCII 正文加 LF 为 83 字节、`sha256:73cd41bda8d98d78c6c4122d7b314135fc53d000c8fd060b86ccb721efb31ec6`，与维护者前次证据完全匹配。原容器仍未启动，运行目录仍不存在；原停止态创建事实保留，实际内核能力未通过。

根因已定位：原固定隔离计划 `logDriver=local`、`logMaxSize=1m`、`logMaxFiles=1`，创建参数显式 max-file=1，但没有显式 compress。实际引擎 GitCommit `54cd494` 的 [local/local.go](https://github.com/moby/moby/blob/54cd494/daemon/logger/local/local.go) 定义 defaultCompressLogs=true，ValidateLogOpt 仅检查选项键；[local/config.go](https://github.com/moby/moby/blob/54cd494/daemon/logger/local/config.go) 的 newConfig 从默认值装配并调用 validateConfig，当压缩开启且 MaxFileCount<=1 时返回上述完全一致的错误。停止态创建及 inspect 校验通过不能证明日志驱动可初始化。原 C 程序未执行，此次不归因于内核、seccomp 或 C 实现。

同一固定引擎的 [UpdateConfig](https://github.com/moby/moby/blob/54cd494/api/types/container/hostconfig.go) 仅包含 Resources 与 RestartPolicy，不包含 LogConfig；受支持的容器更新入口无法原地更改该日志配置。不得修改 Docker Desktop 守护进程全局默认设置、私有 hostconfig.json 或内部存储，不得通过跳过日志门禁、日志驱动 none、直接启动、重命名或删除原容器规避。本轮停止使用原执行入口，保留旧固定容器 b00efba55aad60ac8c16d49c52683696ac3c77d88e6656676748914fac48a5ef 及全部原意图、回执、镜像与归档。

最小修正候选（待维护者明确批准新一代独立容器方案）：复用原固定镜像、归档、ELF、宿主身份与其余隔离参数，保持 local、max-size=1m、max-file=1，新增显式 `compress=false`，inspect 的 LogConfig 精确包含该字符串属性，隔离契约同时绑定 logCompress=false。不能原地修改旧容器；建议新一代独立名称 `adui-scada-gateway-trust-native-capability-selftest-v2`、独立 lab 标签 `org.adui.scada.lab=gateway-trust-native-capability-selftest-v2`、新证据目录（建议 gateway-trust-native-capability-stopped-review-v2 与 gateway-trust-native-capability-runtime-review-v2）。仅候选名称和目录，不视为已批准或已存在。旧名称及旧 lab 名册精确只含旧完整 ID，新名册创建前为空、创建后只含新完整 ID，两代标签网络及卷均为空；旧停止态完整 inspect、回执字节与原运行目录缺失状态在新操作前后复验。新计划绑定旧容器身份、旧计划/观察/回执、实际拒绝摘要及新完整配置，独立计算新摘要，不复用旧授权、计划摘要或伪造新容器 ID。

新一代批准后集中实现计划、停止态创建和后续运行审核候选、相应正负向回归及文档。创建阶段须在独占登记后至多一次创建新停止态容器，实际独立 `container logs` 必须退出 0、无子进程错误、stdout 与 stderr 均为空，完整停止态及配置、宿主和两代名册保持稳定，才签发新停止态成功回执；任何失败保留现场，不自动重试或删除。需覆盖漏配 compress、显式 true、类型/额外字段、非零日志结果、日志非空、旧容器/原件漂移及新旧名册冲突的拒绝。新实际容器创建与首次启动仍分别独立确认，后续运行绑定实际新完整 ID 和观察摘要，不能从外部任意参数接管。复用已验收镜像，不重新构建或导出，不操作原双容器、网络、卷、真实凭据、数据库或 DDL/DML/ACL。全量运行隔离及生产准入继续 false，PR #308 保持 Draft、Assignee adui-dev，不合并。

本轮只完成根因核实及新一代候选设计，未修改执行源码或实际创建新容器。

### 2026-12-15 · A9-07c3b2 E-312 V2 独立隔离修正实现候选

维护者明确同意 §11.8.166 的 V2 方案：原 V1 容器及全部证据保留冻结，复用固定镜像，只修正日志压缩配置与新代次身份。此次授权限于开发及仓库交付，真实 V2 创建、真实启动仍分别独立确认，不恢复 V1 运行授权。

代码提交 `c82d2459b919eb39522e087388f65042d8b8dfca`：提取原隔离契约副本构造器，复用原停止态和运行审核逻辑，V1 契约、命令及回执格式保持原语义。新增 `scripts/gateway-trust-db-native-capability-v2.mjs`，唯一固定计划及停止态创建确认分别为 `--confirm-plan-gateway-trust-native-capability-v2` 与 `--confirm-create-stopped-gateway-trust-native-capability-v2`，不提供真实启动 CLI。新独立名称及 lab 标签均以 `-v2` 结尾；保持 local、max-size=1m、max-file=1，显式 compress=false，审核精确 LogConfig 三字段，不接受缺失、true、布尔假值或额外选项。固定旧容器、旧停止态意图与回执原字节、旧运行目录缺失状态、原镜像和归档、宿主及两代专用名册前后复验。新计划绑定旧停止态四元身份、回执摘要、E-312 拒绝摘要和完整修正契约。新创建意图使用 `.artifacts/gateway-trust-native-capability-stopped-review-v2` 独占目录；创建前后复验宿主与两代名册，至多创建一次。新容器完整观察经静态审核后，独立固定日志查询必须退出 0、无子进程错误、stdout/stderr 均空，末次完整观察一致才独占写停止态回执，返回 GATEWAY_TRUST_NATIVE_CAPABILITY_STOPPED_V2_CREATED、logReadabilityVerified=true。异常保留现场，不清理、重试或启动。

V2 运行编排仅提供合成测试及未来固定实机装配候选 `runCapabilityV2Candidate`，拒绝旧 ID、旧计划及旧回执，绑定新计划、实际新停止态完整 ID 与观察摘要，复用原成功帧、10 秒附着截止、独立日志和退出配置门禁。尚无真实 V2 容器、实际新完整 ID、实际新观察摘要或运行回执，不能从外部参数接管；后续实机入口需另行绑定维护者实际验收的新身份。V1 原 CLI 和纯审核保留历史实现，当前冻结边界继续禁止实际调用 V1 创建或运行入口。

协作验证：从候选提交重新获取实际源码，在 V8 适配器（自实现 SHA-256、Buffer、深比较、断言、时钟和 Docker/文件端口替身）执行 V2 6/6、V1 停止态 9/9、V1 运行 5/5，共 20 通过、0 失败，3 项包含真实 CLI 子进程的测试未执行；另对实际 V2 参数判定函数执行 5 个纯确认/拒绝断言通过。SHA-256 适配器与标准 abc 向量及实际 E-312 错误正文摘要匹配。原计划摘要复算仍为 `sha256:25acbaed73a1b4d2d78426e42c76b3b943083c81d3df78171ca2afcb16ef1c9b`，V2 静态候选计划摘要为 `sha256:cbcbcc9aa3f4d56aa5b55ce4913633cc49ff5e402417bec54d831515ec514c49`，并非真实本机计划回执。5 份原生能力 MJS 经去除 ESM 声明及适配 import.meta 的 V8 异步函数语法解析通过，6 份变更 MJS 按原中文检查器规则投影扫描 0 处，package.json 与共享配置的 boundary 入口一致。未完成完整 Node 原生源码恢复、真实 CLI 子进程、TypeScript/Vite+、全仓中文/文档/配置检查或 Docker。协作机 Node 22.16.0 可用，但 GitHub Git 直连 DNS 失败且无 pnpm、vp、Docker。完整错误复盘 2741 行已获取并逐行程序化筛查，相关条目已核对，未完成逐段人工通读；保留该限制，不宣称完全满足人工通读或正式质量。

新增 V2 专项 7 项已接入原 `test:gateway:trust:boundary` 及共享配置精确断言。由于共享隔离/停止态/运行审核代码发生变化，正式 Windows 集中仅复验直接受影响的原 12+10+6 项及新增 7 项，共预计 35 项；不重跑此前无关 75/20 项，不重复镜像构建、归档导出或 V1 创建。质量通过后仅执行 V2 独立只读计划，取得真实计划摘要再确认实际 V2 停止态创建。原 V1 容器、原双容器、网络、卷、所有原件保留，不操作真实凭据或 PostgreSQL，不执行 DDL/DML/ACL、不扩大权限。实际日志可读性、内核能力和生产准入尚未验收；E-312 不关闭，PR #308 保持 Draft、Assignee adui-dev，不合并。

### 2026-12-15 · A9-07c3b2 E-312 V2 Windows 增量质量及实际独立只读计划通过

维护者 Windows 从 `2ac854894bb9caff5aca59276e0003ec7c4f9bcc` 快进至 `9b770869c5a3b912a7c8034c7b239fefb2d0b4bb`，执行 `vp check --fix` 后完成直接受影响的四组原生能力专项 35/35（隔离 12、停止态 10、运行 6、V2 7；零失败、取消或跳过，455.3972ms）；中文文案 822 个文件、Vite+ 974 个格式文件/785 个受检文件零警告、Lint 或类型错误、共享配置 11 个 TSConfig 消费端、Markdown 114 份及 Git 差异检查通过。维护者随后将四份格式化 MJS 提交并推送至 `736a19a5dae6c827a13e484b66f11da07bbe405d`，GitHub 已核对实际 HEAD 与该提交一致。上述验收基于维护者提供的本机命令输出，协作端未重复执行。

维护者在该提交后单独执行 `--confirm-plan-gateway-trust-native-capability-v2`，实际返回 `GATEWAY_TRUST_NATIVE_CAPABILITY_ISOLATION_V2_PLAN`、退出码 0。实际 `planSha256=sha256:cbcbcc9aa3f4d56aa5b55ce4913633cc49ff5e402417bec54d831515ec514c49` 与 §11.8.167 的静态候选一致；固定 `imageId=sha256:aa590d3524bd337ad3bb527ea14df6c34ed565cf320c6929507ccf9d67b39a57`，原停止态绑定、日志拒绝摘要、宿主及新契约一致。实际计划报告 `planOnly=true`、`originalStoppedPreserved=true`、`dedicatedResourcesAbsent=true`，`contract.logCompress=false`；`executionAuthorized`、`containersCreated`、`containersStarted`、`runtimeIsolationVerified`、`actualCredentialAccessed`、`databaseAccessed`、`databaseAuthenticated`、`startupAdmitted`、`productionAdmitted` 均为 false。计划通过不等于真实创建、日志驱动初始化或内核能力通过。

按既定路线，下一项仅限同一维护者 Windows 本机、独占 Docker 且无并发现场操作时，由维护者独立显式确认执行既有 V2 停止态创建入口 `--confirm-create-stopped-gateway-trust-native-capability-v2`。脚本重新复验原件、原容器、宿主及两代名册，独占登记意图，至多创建一个新固定停止态容器，独立日志查询成功且 stdout/stderr 为空、末次观察一致后才签发新停止态回执。真实新 ID、inspect 摘要及回执摘要必须来自该次实际结果；任何异常保留现场，不重试、不删除、不直接启动。原 V1 容器、原双容器、网络、卷、镜像及证据保持不动。不提前实现或执行真实 V2 启动入口，不访问真实凭据、PostgreSQL 或执行 DDL/DML/ACL；实际日志可读性、运行隔离及所有生产准入仍未通过，E-312 尚未关闭。PR #308 保持 Draft、Assignee `adui-dev`，不合并。本次仓库增量只更新研发/验收文档，不改变执行源码、授权或路线。

### 2026-12-15 · A9-07c3b2 E-312 V2 实机停止态通过及固定自检运行入口候选

维护者 Windows 在 `6b5ddaa2e729b1719a7b1b2da3f92d238d8daed8` 实际完成 Markdown 114 份及 Git 差异检查，随后独立执行 V2 停止态创建，返回 `GATEWAY_TRUST_NATIVE_CAPABILITY_STOPPED_V2_CREATED`，退出码 0。`stoppedConfigurationVerified`、`logReadabilityVerified`、`containersCreated`、`resourcesRetained`、`postHostReverified` 均 true；`containersStarted`、`executionAuthorized`、`actualCredentialAccessed`、`databaseAccessed`、`databaseAuthenticated`、`runtimeIsolationVerified`、`startupAdmitted`、`productionAdmitted` 均 false。V2 单文件禁压缩修正通过实机停止态日志查询，E-312 原日志可读性阻塞按此范围关闭，不宣称已实际启动或内核自检通过。实际 `imageId=sha256:aa590d3524bd337ad3bb527ea14df6c34ed565cf320c6929507ccf9d67b39a57`、`planSha256=sha256:cbcbcc9aa3f4d56aa5b55ce4913633cc49ff5e402417bec54d831515ec514c49`、`containerId=f161c21c4e2bf23da5fea61a0f63bb64f45b0be6d45baf2ff3a8c20e8ae3e8c7`、`inspectSha256=sha256:1e038b235a3616517aa48d13cba905ecb465cfdf21c730a49e958f1e194efa55`、`stoppedReceiptSha256=sha256:8a60770eb457634cc770c7c9543db44a917e221cf8e0920d2fdb7fcf355ec74c`。协作 Node.js 实际 SHA-256 复算停止态绑定与回执摘要一致。

新增 `scripts/gateway-trust-db-native-capability-runtime-v2.mjs`，独立固定确认 `--confirm-run-gateway-trust-native-capability-selftest-v2`，不接受任意 ID、镜像、命令或附加参数。绑定已实测身份，核对 V1/V2 停止态原始意图与回执字节、目录身份与精确名册，要求两代运行目录均不存在；前后复验原 V1 容器完整停止态、两代资源名册、固定镜像、归档、ELF 和宿主。独占 `.artifacts/gateway-trust-native-capability-runtime-review-v2`，仅留存 `run-intent.json`、`attach-observation.json`、`runtime-receipt.json`，登记后再次复验，固定唯一一次 `container start --attach` 及 10 秒预算。复用原运行编排的合成成功帧、零退出、独立退出日志、退出配置与末次宿主复验；异常、意图冲突、原件及附着记录漂移均拒绝，不重试、不清理。原计划/创建入口语义不变，原 V1 不恢复执行授权。两共享模块仅导出既有异常类，保留固定拒绝阶段，修正候选引用未导出类的问题（E-313），名册比较采用长度和成员核验，不依赖排序。

新增独立运行接线专项 8 项，接入 `test:gateway:trust:boundary` 和共享配置精确断言。协作 Linux Node.js 22.16.0 实际恢复并核对上一轮两个原始候选 Blob，原七项 7/7（1443.652185ms）。修正后两份新增 MJS `node --check` 通过，最终隔离目录全八项首轮 7 通过、1 因原仓库运行模块未恢复报 ERR_MODULE_NOT_FOUND；按七项明确名称筛选复验实际 7/7、0 失败取消跳过（2483.725941ms），最终实现 Blob `a362170ad95100e5f38e22ee70461c6c5ba09f7c`、测试 Blob `c45a7cd05c8f533f1d9e2309b4fb1e6c4ba2eb81` 与实测文件一致。第八项实际共享异常类导入待完整仓库验证；已静态核对两个原模块导出及测试入口一致，不计为实测通过。GitHub Git 直连 DNS 失败，协作端无 pnpm、Vite+、Docker，未执行正式类型、中文、共享配置、文档或真实 Docker 检查。错误复盘 2749 行已取得并程序化筛查相关条目，未完成逐段通读。

正式 Windows 集中增量运行直接受影响的原运行 6 项、V2 7 项、新运行 8 项，预计 21 项，执行中文、零警告 Vite+、共享配置、文档与 Git 差异检查，不重复已经通过的隔离 12/停止态 10 项、真实计划、创建、构建或归档。质量通过、格式差异审查提交且工作区干净后，仅由维护者在同一独占本机 Docker 环境独立显式确认一次固定 V2 合成自检。CLI 超时不保证远端进程已退出，异常保留现场，不自动停止、删除、重试、直接启动或补证。原 V1 容器、原双容器、网络、卷及证据保持不动，不访问真实凭据或 PostgreSQL，不执行 DDL/DML/ACL，不开放实际业务启动和生产准入。PR #308 保持 Draft、Assignee `adui-dev`，不合并。

### 2026-12-15 · A9-07c3b2 V2 实机附着自检拒绝及独立只读诊断（E-314）

维护者 Windows 从 `6b5ddaa2e729b1719a7b1b2da3f92d238d8daed8` 快进至 `350ff96a6306c0e7d3b404083a31d7ecfca2b03e`，格式化后实际原运行 6 项、V2 7 项、新运行 8 项联合 21/21（440.5315ms，零失败、取消、跳过、todo），中文 824 个文件、Vite+ 976 个格式文件/787 个受检文件零警告、Lint 或类型错误、共享配置 11 个 TSConfig 消费端、114 份 Markdown、Git 差异检查均通过。新增共享异常类导入测试实际通过，E-313 正式质量阻塞关闭。维护者格式提交 `465c2bc2637d603d55829a496ecc3ec22187d9e4` 已推送，远端核实唯一直接后继及两份 MJS 变更范围。随后独立实际 V2 自检返回“可信采集原生能力运行核验失败：附着自检失败或超时，远端退出状态未确认；外部诊断已脱敏；保留现场，禁止重试、删除或直接启动”，退出码 1。正式质量通过不等于真实自检通过。

按实际 `gateway-trust-db-native-capability-runtime.mjs` 控制流，此阶段位于前置门禁、独占运行意图及附着观察留存之后；失败谓词为子进程错误、CLI 非零退出、超过 10000ms 或固定 stdout/stderr 协议不匹配，尚未进入实际退出态审核。不能据此认定远端已正常退出、实际 C 失败阶段或具体 syscall/seccomp/内核原因。当前 `attach-observation.json` 实际内容未提供，不能假定退出码、耗时或摘要。既有 C `scripts/gateway-trust-db-native-capabilities.c` 固定入口返回 2 参数、3 identity、4 synthetic_open、5 synthetic_seal、6 synthetic_process；只有实际容器退出状态和错误/OOM 证据符合时才将对应代码解释为阶段候选，不将阶段等同具体根因。

新增 `scripts/gateway-trust-db-native-capability-failure-v2.mjs`，只接受唯一 `--confirm-observe-failed-gateway-trust-native-capability-v2`，从原固定 V2 实际绑定读取两代停止态原件、唯一运行意图与附着观察原字节，拒绝运行成功回执、额外文件或旧运行目录存在。复用原 Windows 本机 Runner、原宿主/镜像/归档/ELF 原件审核、原 V1 停止态完整摘要和两代名册；只对固定 V2 完整 ID 执行有界 inspect 及适用的 logs，运行中不查询日志。前后复验宿主、原件和完整 inspect 原字节，不稳定即拒绝。只投影绑定、附着回执摘要、CLI 退出/错误/耗时、成功帧摘要匹配、容器状态/退出码/起止时间/OOM/错误摘要、可获取日志退出码/字节数/摘要与匹配结果及原生阶段候选；不回显原始日志、inspect 或错误正文，不写入任何文件或回执，不执行 start/run/exec/stop/rm 等资源命令。`stable=true` 与诊断退出 0 只表示本次有限只读观察成功，不证明运行自检通过或全部隔离/来源/镜像安全。日志命令可能初始化 Docker 内部日志存储；不将其视为完全无底层副作用。

协作 Linux Node.js 22.16.0 实际完成新增实现和测试两份 `node --check`，原生 `node --test` 七组 7/7、零失败、取消、跳过（1983.381599ms），包括真实非法 CLI、固定意图/观察绑定、稳定退出、运行中跳过日志、守护进程错误/OOM、日志失败脱敏、原件/状态/宿主漂移拒绝。使用合成 Docker 及证据端口，不是真实 Docker 或合法确认后的完整仓库接线实测。实际源码 Git Blob `51eddc22355738672382dc75ff3bba255ea27a52`、测试 Blob `5db9098daae95a0b1da03f1df893721b39a90226` 与上传对象一致，新增七项接入原 boundary 及共享配置。GitHub Git 直连本轮实际 DNS 失败，协作端无 pnpm、Vite+ 或 Docker，未执行正式类型、全仓中文、文档或共享配置门禁；错误复盘 2758 行已取得并程序化筛查相关条目，未完成逐段人工通读。

仅补充失败只读取证，不改变正式自检、原 C、固定镜像、日志成功帧、超时、隔离、回执或准入门禁；E-314 根因待实机。维护者集中执行新增 7 项和常规增量检查，不重复原 21/35 项、计划、创建、归档或实际自检。质量通过且无并发 Docker 操作后，在同一固定 Windows 本机单独执行一次新只读观察，提供完整诊断 JSON 及退出码；若拒绝或发现仍运行，保持现场，不重试原自检、不直接启动/停止/删除/重建、不补证。原 V1、V2、双容器、网络、卷与证据保留。不读取实际凭据或访问 PostgreSQL，不执行 DDL/DML/ACL。PR #308 保持 Draft、Assignee `adui-dev`，不合并。

### 2026-12-15 · A9-07c3b2 E-314 V2 实际退出阶段与主组重复表示候选

维护者 Windows 从 `465c2bc2` 快进至 `10333ecb` 后，新增失败观察专项 7/7（245.178ms，零失败、取消、跳过、todo），中文文案 826 个文件、Vite+ 978 个格式文件/789 个受检文件零警告、Lint 或类型错误、共享配置 11 个 TSConfig 消费端、114 份 Markdown 与 Git 差异检查通过。两份 MJS 格式提交 `52498984cebf8a9b33a66685d63f2687b5d9479b` 已推送，远端核实为直接后继，PR #308 仍 Draft、Assignee `adui-dev`。未另行重跑原 21/35 项。

维护者随后执行固定失败观察，实际返回 `GATEWAY_TRUST_NATIVE_CAPABILITY_FAILURE_V2_OBSERVED`、诊断退出码 0。附着 CLI 退出 3、无子进程错误、1804ms；同一 V2 容器 `f161c21c4e2bf23da5fea61a0f63bb64f45b0be6d45baf2ff3a8c20e8ae3e8c7` 状态 exited、running=false、退出 3、oomKilled=false、dead=false、stateErrorPresent=false；原始起止 UTC 为 `2026-12-15T07:30:12.685181984Z` 至 `2026-12-15T07:30:13.217900029Z`。独立日志退出 0、stdout/stderr 各 0 字节，与附着空 stdout 一致，成功帧不匹配。附着观察摘要 `sha256:deec4ac6446638ebdabc28ca64f74d1d909ed2cf79d62d63aa9213d885e404c3`、退出观察摘要 `sha256:f06e716c019289dfecc8440ca4bc44534e7c4fe54e1a66d234d0273f3e51a182`；stable=true、diagnosticOnly=true、runtimeReceiptPresent=false、syntheticKernelCapabilitiesVerified=false、containerStartedByDiagnostic=false、executionAuthorized=false、databaseAccessed=false、productionAdmitted=false。按固定 C 的 main 控制流，退出 3 对应 identity()，未进入 synthetic_open、synthetic_seal、synthetic_process。诊断退出 0 不代表实际自检成功；原始本机进程凭据与系统调用逐项结果未留存，不能确认该次唯一失败谓词。

已重新读取固定原 C `scripts/gateway-trust-db-native-capabilities.c`、Dockerfile 及隔离契约：UID/EUID/GID/EGID 均须 999、`getgroups(0, NULL) == 0`、No New Privileges 为 1，capget 成功且 effective/permitted/inheritable 全零；原镜像 scratch、USER 999:999、无额外组请求。已通过 GitHub 读取此前实机引擎 GitCommit `54cd494` 的 [Moby daemon/oci_linux.go](https://github.com/moby/moby/blob/54cd494/daemon/oci_linux.go)，getUser 明确以 `usr.AdditionalGids = []uint32{usr.GID}` 初始化 OCI 补充组，再附加用户及显式 GroupAdd 结果。故即使 GroupAdd 为空，主 GID 999 仍可能被设置在实际补充组中；[getgroups(2)](https://man7.org/linux/man-pages/man2/getgroups.2.html) 亦说明有效 GID 是否包含于返回列表并非固定。此为与实际退出阶段高度吻合、已证实的上游行为与原谓词冲突，不是已读取该次退出进程的 Groups 或证实其他身份谓词均成功。

协作 Linux 6.18.64、GCC 14.2.0 实际将固定 C identity 谓词摘录与候选谓词分别编译到独立临时测试程序，采用原 C17、严格警告及静态链接编译参数；使用 setpriv 为新建的合成子进程配置 UID/GID、补充组、零能力及 No New Privileges。实际 9/9：空组原/候选均接受；仅 999 原拒绝、候选接受；仅 0、仅 1000、999+1000、999+999、错误 UID、错误 GID、未设置 No New Privileges 均被两者拒绝。候选核心为 `gid_t group = 0; int count = getgroups(1, &group);`，仅 `count == 0 || (count == 1 && group == 999)` 接受，错误或多个组一律拒绝。固定四个身份 ID 及原 No New Privileges、capget 三组能力判定保持不变。测试不是原完整 C、原镜像、Windows Docker Desktop 或实际凭据验证；未注入 capget 故障或非零能力的候选专项，不能声称覆盖该部分。临时文件已回收，无 Docker 操作或数据库访问。

原 C、Dockerfile、固定材料 SHA-256、原镜像/归档、V1/V2 原计划与回执均绑定原字节，禁止原地覆盖或把失败回执当作成功。保留 V1 从未启动及 V2 已退出的原件与名册、原双容器/网络/卷，不重试、不直接 start/run/exec/stop/rm，不改宿主权限、seccomp、No New Privileges、CapDrop、UID/GID、GroupAdd、资源限制或日志配置。建议由维护者明确批准独立新代次候选：新源码/配方/材料和独立证据目录，保留原入口及原摘要；身份仅兼容空补充组或唯一固定主组 999，拒绝其他组、重复/多个组及系统调用错误；另增有界固定身份子阶段诊断，不输出原始身份、凭据或环境。新代次镜像构建/审核、停止态创建及首次实际自检分别独立确认，固定新身份与前后原件复验。不得因该候选而提前恢复真实 SCRAM、实际数据库访问、DDL/DML/ACL 或生产准入。E-314 实机取证完成、根因候选强证据支持，实际修复尚未实施或验收。

本轮仅同步文档与上述独立临时进程实验，未改变仓库 C、Dockerfile、MJS、依赖或执行入口，未进行正式 Vite+、全仓中文/配置/文档检查或 Windows/Docker 复验；已取得完整错误复盘并程序化筛查相关条目，未逐段通读，故不在本轮修改代码。

### 2026-12-15 · A9-07c3b2 V3 独立原生材料与构建归档候选

维护者在 `fc746c51afe2cc14d0c13bdb0c7bfc5feea782de` 实际完成 `vp check`（978 个格式文件、789 个受检文件零警告、Lint 或类型错误）、114 份 Markdown 与 Git 差异检查命令，已明确批准 ADR-0080 §11.8.171 的 V3 独立方案并继续仓库开发。授权不等于实际构建、创建或启动授权。V1/V2 保持冻结。

新增 `scripts/gateway-trust-db-native-capabilities-v3.c`、`deploy/docker/Dockerfile.gateway-trust-native-capability-v3`，固定源码 SHA-256 `12aac96f07c82a3dbeb9fd903f221c92521670c7d89dba9129b0627e80eb613b`（Git Blob `d4655322c7ed2f81b742ebb2afbb34225d4d7f69`）、配方 SHA-256 `a37d65d929c9192adb63602bde948be7805ab1a0510fa5fab9e8b016e173a828`（Blob `cb7c088e7f9bff206003c567392d881b147e42e0`）。仅改变 identity() 的补充组判定、固定身份失败子阶段及代次成功帧，原受限打开、memfd 封印/继承及自有子进程逻辑不变。先读组数量，只接受 0 或唯一 999，第二次读数必须为 1；其他或多组拒绝。退出码 31 固定四个 ID、32 组查询、33 组策略、34 No New Privileges、35 capget 查询、36 三组能力位，原参数 2、受限打开 4、封印 5、自有子进程 6 保留。无原始身份或错误正文输出，成功帧为 `GATEWAY_TRUST_NATIVE_CAPABILITY_SELF_TEST_V3`。原 C、Dockerfile、镜像及历史摘要不变。

共享原镜像审核器增加固定 V3 材料、标签、Receipt 与 Archive 包装，私有审核仍按精确代次标签、AMD64 静态 ELF、双层 OCI 描述符/DiffID、仅两文件及其所有者权限验证，双向拒绝代次混用。复用原构建与归档编排，V3 独立目录 `.artifacts/gateway-trust-native-capability-v3`；固定 CLI `scripts/gateway-trust-db-native-capability-build-v3.mjs` 仅接受 `--confirm-build-gateway-trust-native-capability-v3` 或 `--confirm-review-gateway-trust-native-capability-v3`，拒绝额外参数和构建器环境覆盖。不新增依赖、锁文件、运行容器或任意镜像入口。构建沿用固定 default、linux/amd64、独立两文件上下文、network none、pull=false、load、无 provenance/SBOM，保留原预算；不声明缺失固定基础镜像时完全离线。构建前、构建操作前、构建后分别调用冻结历史复验；独立归档前后复验。读取 V1/V2 原件和已退出 V2 固定失败观察，严格绑定维护者完整投影 JSON.stringify 加 LF 的 SHA-256 `1579afab6bc025ebf8b378f123b528cd8f906055f66d3c67b9577b513dc0653d`（协作 Node.js 实际复算，非原始附着或 inspect 文件摘要），同时保留原附着和退出观察摘要。V3 专用名称、标签的容器/网络/卷名册必须为空，V3 停止态和运行证据目录不得存在；观察前后再核对。成功回执绑定新材料、镜像原始检查字节及旧失败身份，复读原件、复验新镜像、拒绝旧 ID/残留/目录冲突，不覆盖、重试或自动清理保留证据。原 V1/V2 独立失败观察逻辑复用，新增的历史复验会进行固定只读 inspect/logs，不启动旧容器。

协作 Linux 6.18.64 / GCC 14.2.0 实际恢复完整 V3 C 原件，重算上述源码 SHA-256 一致，以原 C17、-Wall -Wextra -Werror -Wpedantic、-O2、静态链接、-fno-ident 及无 build-id 参数编译成功。真实独立合成子进程专项 11/11：空组与仅 999 均实际完成固定 V3 成功帧（退出 0、stderr 空），root 组、其他组、多组、重复组均退出 33，错 UID/GID 均 31，无 No New Privileges 为 34，缺少/额外入口参数均 2，拒绝输出均为空。另用独立临时 GNU 链接包装替身注入组数/组读取失败、capget 失败、effective/permitted/inheritable/高 32 位非零能力 7/7，分别退出 32/35/36 且无输出；未为此赋予真实能力。两组共 18 项为局部 Linux 验证，后七项为系统调用替身，不代表 Windows Docker Desktop 运行隔离或原 V2 唯一根因。临时包装程序不进入镜像或仓库。

协作 Node.js 22.16.0 实际恢复 V3 固定入口与新 cases，Git Blob 分别为 `c0ead3ee550df6cc5c80ced7a32dadf9a46dd341`、`1a4aff9e62fdc253136a407eb889739f7524dd3c`，两份 node --check 通过，真实 node --test 新专项 7/7、0 失败/取消/跳过/todo（122.661407ms），含真实非法 CLI、唯一确认及环境覆盖拒绝、原失败投影精确匹配、固定名册与路径、前后漂移拒绝。原镜像 cases 新增 4 组（原 20 + 新 4），V2 失败观察 7 组受接线影响，连同新专项 7 组预计集中 38 项；已接入原 boundary 和共享配置精确断言。共享镜像/编排及 V2 观察回归尚未在完整工作树实际执行。

上一轮仅创建五份未关联的 Git Blob，未更新分支（E-298 同类交付缺口）；本次恢复候选、补齐固定入口、回归及文档，使用原分支单次非强制提交，必须再核对远端 PR HEAD 与 Assignee，不能仅凭对象创建认定交付。协作 Git 直连实际 DNS 失败，无 pnpm、Vite+、Docker；错误复盘全文已获取并程序化筛查相关条目，未完成逐段人工通读，正式共享代码类型、全仓中文、配置及文档门禁待维护者。不得把 Linux 实验或只读诊断视为真实 Docker 验收。

本批只交付 V3 材料、构建/归档候选及回归。尚无实际 V3 镜像、归档、ELF、计划摘要、停止态容器或回执，不实现可实际创建或启动 V3 的 CLI，不伪造新 ID。维护者先集中 38 项增量及质量检查；通过后仅在独占原本机 Docker 且另行明确授权时实施固定 V3 构建，再独立授权归档审核，依据实测新身份推进后续计划、创建和首次启动。原 V1/V2、双容器、网络、卷、原件全部保留，不重试 V2，不访问真实凭据、PostgreSQL，不执行 DDL/DML/ACL，固定生产准入拒绝。PR #308 保持 Draft、Assignee `adui-dev`，不合并。E-314 实际 Docker 修复尚未关闭。

### 2026-12-15 · A9-07c3b2 V3 Windows 集中质量验收通过，进入固定镜像构建

维护者在 `006ee47a17f4a12b0c238cdb40e5fba70f08db8b` 拉取后实际执行 `vp check --fix`、三份 Node 专项（38/38，353.9061ms，零失败、取消、跳过、todo）、中文文案 829 个自有文件、Vite+ 980 个格式文件/791 个受检文件零警告、Lint 或类型错误、共享配置 11 个 TSConfig 消费端、Markdown 114 份及 Git 差异检查，全部通过；随后提交五份 MJS 格式化变更 `44d6379cc930327e638b2f97e4620077d61fff8a` 并推送。GitHub 比较确认其为直接后继（248 新增、140 删除，无其他文件变更），PR #308 HEAD 对应该格式提交，保持 Draft、Assignee `adui-dev`。V3 原 C 与配方 Blob 仍分别为 `d4655322c7ed2f81b742ebb2afbb34225d4d7f69`、`cb7c088e7f9bff206003c567392d881b147e42e0`。

本轮协作环境实际从该固定 HEAD 读取完整 V3 C 源码、恢复 12138 字节并复算 SHA-256 `12aac96f07c82a3dbeb9fd903f221c92521670c7d89dba9129b0627e80eb613b` 一致，Linux 6.18.64、GCC 14.2.0 使用原配方 C17、-Wall -Wextra -Werror -Wpedantic、-O2、静态链接、-fno-ident、无 build-id 编译成功。通过 setpriv 仅为独立合成子进程设置测试身份：空补充组、仅主组 999 均实际退出 0，精确匹配 387 字节 V3 成功帧且 stderr 为空；root 组、其他组、多组、重复主组均退出 33，错误 UID/GID 均退出 31，未设置 No New Privileges 退出 34，缺少/额外入口参数均退出 2；各拒绝项 stdout/stderr 均为 0 字节，实测 11/11。临时目录已回收，未操作实际 Docker、数据库或设备。

证据纠正（E-311）：此前 §11.8.171 所述谓词摘录 9/9、§11.8.172 所述局部 11/11、故障注入 7/7 及协作 Node 7/7 的原始执行工具记录无法在本轮独立复核，不以这些历史数字作为独立已验收证据。本轮上述完整 C 11/11 是重新实际执行的证据；Node 38/38（含 V3 新专项 7/7）来自维护者真实 Windows 日志。此前系统调用替身 7/7 尚未在本轮重新执行或核实，保留为未核实历史记录，不宣告 capget 错误注入或非零能力位专项已正式通过。局部 Linux 自检不代表 Docker 隔离通过，不能证实 V2 失败的唯一谓词。

维护者已同意继续进入固定 V3 镜像构建。本轮只复核代码、执行独立 Linux 合成验证及记录验收，不改变运行代码、固定材料或回执。协作环境实际无 Docker/Vite+、Git 直连 DNS 失败，不代替维护者操作其 Windows Docker Desktop。只在原本机 Docker 独占条件下执行一次固定 V3 构建，继续完整复验 V1/V2 证据和固定失败投影。构建成功后提交完整 JSON 与退出码，预期状态 `GATEWAY_TRUST_NATIVE_CAPABILITY_V3_BUILD_RECORDED`、新镜像 ID、材料摘要、原始检查及元数据摘要；`archivePayloadVerified=false`、`fixedImageVerified=false`、`containersCreated=false`、`databaseAccessed=false`、`startupAdmitted=false`、`productionAdmitted=false`。独立归档审核须根据实际构建报告另行确认，不提前创建或启动容器，不伪造新计划和 ID。失败须保留证据且停止，不直接重试、删除或改 Docker 权限/配置。E-314 Docker 实际修复仍待验收。

### 2026-12-15 · A9-07c3b2 V3 实际镜像构建通过，进入独立归档审核

维护者在 `ef2eb7a6b261e5a50ec92a31724b7d02117726ee` 对应工作区实际执行固定 V3 构建入口，返回 `GATEWAY_TRUST_NATIVE_CAPABILITY_V3_BUILD_RECORDED`，PowerShell 记录退出码 0。新镜像 ID 与 targetDigest 均为 `sha256:f12ceb8bc1226fce0d352c5ab08e2214bfb8f77e525923649be2d0ed432bc331`，类型 TARGET_DESCRIPTOR，reportedConfigDigest=null。双层 DiffID 依序为 `sha256:69925eba5e75457ec6d147738e929c5fe8aa30853c3241a9c85351fb5fc9c7a2`、`sha256:27daa55fef3db0b559ef9577d555001c748d134c2223b70f0e93956d06874a09`；原始构建元数据摘要 `sha256:45c4957a0676d6f92a31d0912a9a7214d1df7b7e1b9e5ecdedb2b0eb6bb89e04`、原始镜像检查摘要 `sha256:c2e482521d7a3e6ca18a7bd3cdb9d7cebecbfc8279b42d47909a326fb7f7c0a7`。新旧镜像 ID 不同、固定 C/配方的 SHA-256 与 Git Blob 均符合既定 V3 材料，原 V2 容器、附着、退出及完整失败投影摘要均与既定冻结绑定一致。根据固定入口控制流及成功回执，构建前、操作前、构建后三次历史复验、新镜像身份复验、专用资源名册与证据独占检查已通过。

回执 contextReclaimed=true、candidateImageRetained=true；archivePayloadVerified=false、sourceAuthenticated=false、fixedImageVerified=false、productionAdmitted=false、containersCreated=false、actualCredentialAccessed=false、databaseAccessed=false、startupAdmitted=false。依据维护者实际提供的 27 字段 JSON 原文，协作 Python 实际校验紧凑 JSON 序列化相等、摘要格式、不同镜像 ID、两个不重复 DiffID 及真假标志；对该 JSON 加 LF（1676 字节）计算 SHA-256 `b82f976a96c4c44bd5b64143f850d666d9bc8d36f83f8c3ddc1919ef4c07c6d7`。该摘要是维护者提供的回执投影计算值，不是协作环境直接读取本机文件取得的摘要；下一阶段先核对实际 `build-receipt.json` 文件字节。原 C、配方及 V1/V2 原件保持冻结。

本轮仅依赖维护者 Windows 实际构建与既有 38/38 日志、GitHub 仓库固定源码及回执文本复算。此前协作 Linux 11/11 的原始执行记录目前无法独立复核，不作为本轮已核实证据；未重新执行原生程序、Docker 或全仓质量门禁，未改变任何执行源码及固定材料。

维护者同意继续，下一项仅执行既有 `--confirm-review-gateway-trust-native-capability-v3` 固定独立归档审核。仅在原本机 Docker 独占条件下运行一次；先匹配已验收构建回执的文件 SHA-256，再复验四份原始构建证据、固定材料、历史 V1/V2 及新镜像身份，使用固定本地镜像导出并审核 OCI 描述符、平台配置、双层 DiffID、唯一两份载荷及静态 ELF。预期返回 `GATEWAY_TRUST_NATIVE_CAPABILITY_V3_ARCHIVE_REVIEWED`，相同 imageId、metadataSha256、inspectSha256，并补充实际 archiveSha256、manifestDigest、configDigest、layerDigests、elfSha256；archivePayloadVerified、staticElfStructureVerified、localImageIdentityBound、retainedEvidenceRechecked、archiveRetained 均为 true，fixedImageVerified、sourceAuthenticated、imageSecurityVerified、runtimeIsolationVerified、startupAdmitted、productionAdmitted 仍为 false。不重建、不修改证据、不创建或启动容器，不访问真实凭据、数据库或设备。失败停止并保留证据，不直接重试、清理或绕开门禁。尚无实际新归档、ELF 摘要、隔离计划或停止态容器；不得据此签发运行准入，E-314 尚未关闭。

### 2026-12-15 · A9-07c3b2 V3 实际归档审核通过与固定隔离计划设计

维护者在 `5ef4e5dc79ab80637b9613eb5a5bdf1a4680ab2d` 对应工作区，先核对已验收构建回执 SHA-256，再执行既有 V3 独立归档审核，实际返回 `GATEWAY_TRUST_NATIVE_CAPABILITY_V3_ARCHIVE_REVIEWED`、退出码 0。新 imageId、targetDigest、manifestDigest 均为 `sha256:f12ceb8bc1226fce0d352c5ab08e2214bfb8f77e525923649be2d0ed432bc331`，身份类型 TARGET_DESCRIPTOR；reportedConfigDigest=null 是原构建元数据状态，不等于归档 configDigest 缺失。实际归档 configDigest 为 `sha256:1ff8fced667c9392bead689e4f21b0b25c651e412b49e9f9555f238360206cc3`，archiveSha256 为 `sha256:04362f44d67745969a67ff8c711801b75f1c305a0e26b97e188435a6043dc6fa`，elfSha256 为 `sha256:169dfeb9240fb467933c799df2ccbef699180669d4c94757cc10b0ace42860d8`；有序 layerDigests 为 `sha256:cd634f76ff9a99a24e560052ae4f268f8fe57c19fcc342046e368240db6e8173`、`sha256:4afe25d69b77c45381208144ee3de3613c44edc81bb506af47583b1d6670e8f3`。两个 DiffID、原始 metadata/inspect 摘要、固定 C/配方及 Blob、V2 容器/附着/退出/失败投影均与 §11.8.174 一致。

回执 archivePayloadVerified、staticElfStructureVerified、localImageIdentityBound、retainedEvidenceRechecked、archiveRetained、contextReclaimed、candidateImageRetained 均为 true；sourceAuthenticated、fixedImageVerified、imageSecurityVerified、runtimeIsolationVerified、containersCreated、actualCredentialAccessed、databaseAccessed、databaseAuthenticated、startupAdmitted、productionAdmitted 均为 false。协作 Python 实际校验维护者提供的 39 字段紧凑 JSON 与序列化原文相等、摘要格式、两组双层摘要不重复、目标/平台描述符一致及上述标志；原文加 LF 共 2412 字节，SHA-256 `dc1af69a287702d17c25e96fd8e39b0757a232724f006dbcc7d255971ee2b35a`。这是回执文本复算值，非直接读取 Windows 文件所得；下一阶段必须校验本机 archive-receipt.json 原始字节。实机归档通过不等于来源认证、镜像安全、内核隔离或 E-314 实机修复通过。

下一阶段保持 V3 独立只读计划与停止态创建两道门禁，先实现候选与集中质量验收，再取得实机只读计划回执并独立确认创建；首次实际启动另行确认。禁止重新构建、导出、覆盖原件、重试 V2、放宽宿主权限或接触真实凭据/数据库/设备。原 V1/V2、双容器、网络、卷及证据全部冻结。未取得 V3 实际计划摘要、容器 ID 或运行回执，不签发执行、数据库写入或生产准入。

实际隔离计划与停止态候选尚未实现；现有旧审核器硬编码原镜像和 Manifest 长度，不能直接复用其身份常量。保持 V2 禁压缩日志配置及其他隔离门禁，阶段化 V3 名册、原件、历史复验和独占登记。详见 ADR-0080 §11.8.175。本轮已读取固定父提交的 AGENTS 相关规范、路线、上下文、实际验收及相关 V2/V3 源码；错误复盘全文已获取（2805 行）但未逐段通读，依编码前强制规则不修改执行代码。本批只同步五份文档及下一阶段设计，不新增可执行入口或测试，不操作实际 Docker、数据库或凭据，不宣告正式 Vite+、文档检查或本机计划已通过。协作环境 Node.js 22.16.0 可用，无 vp、pnpm、Docker 命令。原 38 项为维护者此前 Windows 已验收证据。PR #308 保持 Draft、Assignee `adui-dev`，不合并。

### 2026-12-15 · A9-07c3b2 V3 固定只读隔离计划候选

维护者在 `b0a4cf452bd95de523c6c33f4022e7fbec65a601` 对应工作区实际完成 114 份 Markdown 检查，Git 差异检查未报告异常，随后明确同意继续。恢复上轮未关联分支的 `scripts/gateway-trust-db-native-capability-plan-v3.mjs`，只接受唯一 `--confirm-plan-gateway-trust-native-capability-v3`。锁定原两份回执字节、六文件名册、目录和普通单链接文件身份、固定 C/配方、原 OCI 归档及 ELF 复验、V1/V2 冻结失败观察、既定引擎及安全选项和新镜像实时 inspect 原字节。计划两次宿主/历史观察并复读原件，拒绝任何漂移。实际 Manifest 大小和媒体类型取自重新审核的原始目标描述符，不复制旧 668 常量；继承原隔离契约与 V2 禁压缩日志，明确 runc、init=false、禁健康检查。输出固定 `GATEWAY_TRUST_NATIVE_CAPABILITY_ISOLATION_V3_PLAN`、真实绑定的 planSha256 和全部运行/业务/生产拒绝标志。无容器创建、启动、重新构建、导出、凭据或数据库入口。

协作 Linux Node.js 22.16.0 实际恢复候选源码，Git Blob `dbed38435e124d9612fc6a4c86ade65ada277ce6` 与远端候选完全一致；新增 cases Blob `d92bb6ffa5ac531daf01c4fa679f2ef9c3e6cf40`，两份 node --check 均通过。实际 node --test 10/10、零失败/取消/跳过/todo（205.568563ms），包括固定确认、真实非法 CLI 子进程、实际回执文本正向及篡改拒绝、旧身份和资源名册、宿主漂移、实际临时目录名册和合成材料拒绝。原归档投影 39 字段/2412 字节及构建投影 27 字段/1676 字节，实际 Node SHA-256 复算均与固定值一致；未取得 Windows 原始 OCI 文件或 Docker，未运行完整成功计划。真实 CLI 六个依赖模块的八个导出名称已从固定父提交静态核对。新增专项接入 boundary 及共享配置精确断言，不改依赖、锁文件或原 V1/V2/V3 构建归档实现。

错误复盘全文 2805 行已重新取得并程序化筛查，相关 E-258、263、265、285、288～314 条目已核对，未完成逐段人工通读。本次恢复上轮候选、增加离线回归和文档；协作环境 Git 直连 DNS 失败，无 pnpm、vp、Docker，未执行正式全仓类型、Lint、中文、共享配置和文档检查。未获得实际 V3 计划摘要，停止态创建候选及实际创建入口不在本次提交，须在只读计划验收后绑定实际摘要继续；不伪造计划或容器 ID。E-314 仍待真实内核自检，不合并 PR #308，不改变 Assignee `adui-dev`。

### 2026-12-15 · A9-07c3b2 V3 实际只读计划验收与停止态创建候选

维护者 Windows 在 b8d6b5d6 格式化工作区通过计划专项 10/10（152.3496ms，零失败/取消/跳过/todo）、中文 831 文件、Vite+ 982 格式/793 受检零警告错误、共享配置 11、Markdown 114 和 Git 差异检查。格式化提交 84bafd67d8cb64b9f114fffb3a47bf3d667e77c7 已推送，远端比较仅两份 MJS 排版调整。实际 V3 固定只读计划返回 `GATEWAY_TRUST_NATIVE_CAPABILITY_ISOLATION_V3_PLAN`、退出 0、planSha256=`sha256:5443e20a2347f145cf9e1db96faca74b9c32ae61e0048eb005300d040494de9f`；新镜像及平台 Manifest 均为 `sha256:f12ceb8bc1226fce0d352c5ab08e2214bfb8f77e525923649be2d0ed432bc331`，实际 Manifest 大小 668、媒体类型 `application/vnd.oci.image.manifest.v1+json`，原 iid.txt SHA-256=`8c295a2964835741532d993684df12815f876409e86fa22592a31814423d415c`。协作 Node 实际复算 43 字段紧凑 JSON 加 LF 为 3539 字节、SHA-256 `1412c59415e4145ea493df9b9955a18e6123c04829e52c93127ae29343d5ebdb`，23 个绑定字段（含 38 字段契约）的摘要与 planSha256 一致，原归档身份逐项一致；所有创建/启动、运行、认证及准入标志仍为 false。

新增固定 `gateway-trust-db-native-capability-stopped-v3.mjs`，独立确认后重新审核完整实际计划与摘要，独占登记新意图，复用原计划内核按阶段复验六原件、V1/V2 冻结历史、宿主与名册（创建前空、创建后唯一完整新 ID）。共享停止态审核按固定代次选择身份、实际 Manifest 和标签，V1/V2 的参数、审核及原字节摘要语义保留。V3 单次固定 create，禁止拉取、额外权限及旧 ID，保持 local 日志 compress=false。首次完整 inspect、独立 logs（退出 0、stdout/stderr 均空）、创建后绑定与名册复验、末次 inspect 原字节一致后才独占留存并复读回执。意图及父/子目录身份、精确名册复验；失败保留现场，不重试、删除、接管或启动。

协作 Linux Node 22.16.0 实际新增 13 项及原 V3 计划 10 项联合 23/23（150.623685ms），零失败/取消/跳过/todo。原计划 cases 使用 b8d6b5d6 未格式化原 Blob d92bb6ffa5ac531daf01c4fa679f2ef9c3e6cf40，并非 84bafd67 格式化 Blob。四份候选 node --check 通过，实测 Blob：计划 3b033e47fac8caa6edcdaeb2ada9f07702809572、共享停止态 4a1424741e9b2ca1a94542cbd0b89d7ab496177c、新停止态 9310158715d8bca9a35feaf5be8c89470573b407、新 cases fd23c7404af032c314f149d4f5240eb44ef9f38c。局部 TypeScript 5.8.3 strict checkJs 实际发现 lstatSync 类型可含 undefined（E-315），修正后复验 23/23；最终局部类型检查仍因未恢复的六个动态导入模块报告 10 个 TS2307，不宣称完整类型通过。未运行原停止态/V2 历史专项、正式全仓质量、实际 Docker；Git 直连 DNS 不通。错误复盘全文已获取并程序化筛查，未逐段通读，本次推进候选但不视为满足全文通读前置门禁。

实际停止态创建及首次启动均未执行，E-314 尚未关闭，真实数据库、凭据、生产上行、设备写入全部拒绝。未重建或导出镜像，原 V1/V2 和双容器证据保持。PR #308 保持 Draft、Assignee adui-dev，不合并，不改变研发路线。

### 2026-12-15 · A9-07c3b2 V3 实际停止态验收与独立自检设计

维护者 Windows 从 `84bafd67` 快进至 `6d2753de`，格式化后实际四组停止态联合专项 40/40（275.5972ms，零失败、取消、跳过、todo），中文文案 833 个自有文件、Vite+ 984 个格式文件及 795 个受检文件零警告、Lint 或类型错误、共享配置 11 个 TSConfig 消费端、Markdown 114 份及 Git 差异检查全部通过。维护者格式提交 `8200d57eddfed92c615daa40c9a0902ba39cfe8c` 已推送；GitHub 比较核实其为 `6d2753de2c3a8f9228de2e117cddde97a14e2992` 的唯一直接后继，仅涉及三份停止态 MJS（360 新增、71 删除）。实际 V3 固定停止态创建返回 `GATEWAY_TRUST_NATIVE_CAPABILITY_STOPPED_V3_CREATED`、退出码 0，容器已创建且未启动，独立日志可读性和创建后宿主复验均通过。

| 固定字段             | 维护者实际值                                                              |
| -------------------- | ------------------------------------------------------------------------- |
| imageId              | `sha256:f12ceb8bc1226fce0d352c5ab08e2214bfb8f77e525923649be2d0ed432bc331` |
| planSha256           | `sha256:5443e20a2347f145cf9e1db96faca74b9c32ae61e0048eb005300d040494de9f` |
| containerId          | `709daeed641aa768a91bb7543f6311d7f54f9dcf921ebd24e4692625e3b8c9d6`        |
| inspectSha256        | `sha256:93a226d27d9e0a600597bc773a36ba41630a5c897a8b1d7bdcaaa6afd86a21ed` |
| stoppedReceiptSha256 | `sha256:5697f64209fb807f028ac2249712cc457c8aeaaf77a27e2a6202dfa4c613121b` |

协作 Linux Node.js 22.16.0 实际以维护者粘贴的 23 字段回执按原字段顺序复算：四元绑定 JSON.stringify（无 LF）的 SHA-256 等于 stoppedReceiptSha256；完整回执 JSON.stringify 加 LF 为 995 字节，SHA-256 `6f84b162e4f189be73d7070a4573626cdd504bab63fce705512136785e21fb00`；创建意图（imageId、planSha256，按该顺序紧凑 JSON 加 LF）为 173 字节，SHA-256 `eceae6b28d0144f2e56bda5b1a17207ae31a55199a4ccb5d72af8377e9e4e255`。上述两个文件摘要来自报告及确定性序列化复算，并非直接读取 Windows 原始文件。后续必须逐字节读取固定本机原件、匹配摘要、精确字段和名册，不以外部自报绑定替代。

实际回执 stoppedConfigurationVerified、containersCreated、resourcesRetained、postHostReverified、logReadabilityVerified 为 true；containersStarted、executionAuthorized、historicalBuildReceiptRestored、fixedImageVerified、startupAdmitted、runtimeIsolationVerified、actualCredentialAccessed、databaseAccessed、databaseAuthenticated、sourceAuthenticated、imageSecurityVerified、productionAdmitted 均为 false。E-315 的 Windows 正式增量质量阻塞关闭；E-314 仍待实际 V3 内核能力自检，不把停止态创建成功视为运行准入。

当前计划/创建复验内核要求运行目录不存在，不能直接套用 V2 运行端口。下一项须独立设计实现阶段化 V3 运行证据门禁、固定实际绑定、一次附着、387 字节 V3 成功帧、双退出观察和独立日志，见 ADR-0080 §11.8.178。真实启动另行确认，不进入数据库阶段。协作环境 Git 直连实际 DNS 失败，Node.js 22.16.0 可执行，未找到 pnpm、vp 或 Docker。当前父提交的 AI_MISTAKES.md 全文已获取（2811 行、410609 字符），相关 E-296、E-298、E-311～315 约束已结合目标代码核对，但未完成全文逐段阅读。依 AGENTS.md 本轮仅同步实机证据与运行设计，不修改代码、测试、配置、依赖或镜像材料，不执行正式质量链、Docker 创建/启动或数据库操作。以下是候选设计而非已实现入口，正式实现前须完成编码前必读。PR #308 保持 Draft、Assignee `adui-dev`，不合并、不改变路线。

### 2026-12-15 · A9-07c3b2 V3 独立内核能力自检接线候选

按 ADR-0080 §11.8.178 继续原固定 V3 自检。恢复上轮已上传的实现 Blob `4f80ed63486183ed0eccb6e9f23348cfc41602c7`，新增 runtime-v3 独立运行编排、runtime-evidence-v3 共享运行证据模块和 12 项 runtime-v3 专项；计划模块提取内部固定阶段边界并新增专用 recheckCapabilityRuntimeV3。保留原 plan/create 对后续运行目录必须不存在的检查；运行专用入口只接受共享模块当前登记的证据对象（私有 WeakMap 绑定根目录及验证闭包），拒绝空回调、伪造对象或其他根目录，不修改 V1/V2 运行入口。运行前同次原件、冻结历史、宿主、镜像、名册、停止态及空日志复验；独占运行意图后再次复验，固定完整容器 ID 唯一一次 attach（10000ms），附着失败/抛错/超时均留证、不重试，精确 387 字节协议、纳秒 UTC 生命周期、两次独立退出观察及独立日志审核；成功回执仍拒绝真实凭据、数据库、运行隔离和生产准入。运行证据阶段的记录要求精确字段集合，不接受额外字段。未修改 C 源码、镜像配方、依赖、锁文件或旧资源。

协作 Linux Node.js 22.16.0 已执行独立摘要复算，四元绑定 343 字节、创建意图 173 字节、完整停止态回执 995 字节、固定成功帧 387 字节，对应 §11.8.178 四项摘要全部一致；四份候选 MJS 按原中文检查规则局部扫描零问题并核对 LF。摘要复算是根据维护者报告及固定 C 协议文本进行，不是 Windows 原文件读取。此前上轮所述 10/10 属于未完成接线的历史候选；本轮不将其归为最终提交通过。当前 Git 直连 DNS 失败，尚未在协作机完整恢复全部仓库候选文件及执行最终 Node 联合专项、正式 Vite+、中文全仓、配置或文档检查。AI_MISTAKES.md 当前全文已由 GitHub 获取（2813 行、411203 字符），已核对相关复盘和实际目标代码，但未完成逐段全文审阅，仍保留此前前置规范不足的披露。正式 Windows 集中质量待验收，当前不执行实际自检启动。

继续原 PR #308 Draft，Assignee adui-dev，不合并。E-314 保持未关闭；不重复构建/导出/计划/创建，不接管或清理 V1/V2/V3 资源，不执行真实 Docker、凭据、PostgreSQL、DDL/DML/ACL 或设备写入。维护者先集中复验受影响的停止态、V2、V3 计划、V3 停止态、V3 运行五份专项及中文、Vite+、共享配置、Markdown 和差异检查，取得零警告零错误后再另行确认首次实际自检；失败保持原容器和全部证据。 详见 ADR-0080 §11.8.179。

### 2026-12-15 · A9-07c3b2 V3 独立内核自检 Windows 集中验收通过

维护者 Windows 从 `8200d57e` 快进至 `85a91253` 并执行集中增量质量链：原停止态 10/10、V2 7/7、V3 计划 10/10、V3 停止态 13/13、V3 独立运行 12/12，联合 52/52（354.5649ms，零失败、取消、跳过及 todo）。中文文案 836 个自有代码或配置文件通过；Vite+ 987 个格式文件、798 个受检文件零警告、Lint 或类型错误；共享配置 11 个 TSConfig 消费端、114 份 Markdown 及 Git 差异检查通过。维护者格式化提交 `3a476f939a8081c4e674b84c42f2e7efab1f314f` 已推送，GitHub 核实是 `85a91253343b31b6d0e47fe669adb2e553c42b2f` 唯一直接后继，仅涉及四份 MJS、三份 Markdown（563 新增、145 删除）；四份 MJS 归一化比对未发现实质逻辑变化，非完整 AST 语义证明。验收依据为维护者提供的实际 Windows 日志，不是协作机重新执行正式质量链。

下一项是在同一已验收且独占的 Windows Docker Desktop 环境，原 V3 容器及原始证据未变更、无并发 Docker 操作的前提下，执行唯一一次固定 V3 自检入口。沿用完整容器身份 `709daeed641aa768a91bb7543f6311d7f54f9dcf921ebd24e4692625e3b8c9d6` 及 ADR-0080 §11.8.178 的实际回执摘要，由脚本同次复验原件、历史、宿主、名册和停止态并独占登记后启动。不重复构建、归档、计划或创建。 实机操作和回执门禁见 ADR-0080 §11.8.180。本轮维护者确认继续原路线，只同步验收文档，不修改代码、测试、配置、依赖、镜像或已验收固定绑定。此前本地协作环境及错误复盘逐段审阅不足的历史披露保留；本轮不新增代码，不声称重新执行正式质量链或完成实机自检。PR #308 保持 Draft、Assignee `adui-dev`，不合并。E-314 保持开放，未访问真实凭据、PostgreSQL、设备或生产环境。

### 2026-12-15 · A9-07c3b2 V3 首次实机自检前置端口装配失败

维护者从 `3a476f93` 快进至 `ddd4dc9b` 后按独立确认执行唯一一次 V3 内核自检，实际 stderr 为“可信采集原生能力 V3 运行核验失败：加载固定本机端口；外部诊断已脱敏；保留现场，禁止重试、删除或直接启动”，退出码 1，未提供成功 JSON。原 Windows 52/52 及静态质量证据仍有效，不能代替实际内核能力验收。

远端运行源码 Blob `4ec87f02622496cf38b1a6134369624301a52ffa` 中该阶段覆盖 V3 计划/停止态模块导入及 loadV3PlanPorts(root)，包括依赖导入、固定 Windows 本机 Docker Runner 预检和 V2 历史观察器装配（含固定 .artifacts 目录审核）；在 assembleV3RuntimePorts 和 runCapabilityV3 之前，按源码本次调用未进入独占运行意图或附着启动。实际本机容器状态、目录存在性和唯一异常原因未独立取证，不能声称现场未变化；此处“端口”为内部操作接口，并非 TCP 监听端口。E-314 与 E-316 均开放。下一项仅限固定只读取证，详见 ADR-0080 §11.8.181 与 HARNESS。PR #308 保持 Draft、Assignee adui-dev，不合并、不重试、不删除、不直接启动或停止、不重新创建或构建、不访问凭据或数据库，不改变路线。

### 2026-12-15 · A9-07c3b2 V3 只读前置诊断通过与单次恢复审查

维护者 Windows 从 `ddd4dc9b` 快进至 `a6159901` 后实际执行 §11.8.181 固定只读诊断，返回退出码 0、diagnosticOnly=true、portsLoaded=true、runtimeDirectory=不存在、containerState=created、running=false、stoppedDigestMatches=true、stoppedReviewMatches=true、runtimeSelftestPassed=false、executionAuthorized=false、databaseAccessed=false、productionAdmitted=false，状态为“固定本机端口及停止态只读观察通过”。

该次诊断以 process.cwd() 手工分阶段装配同一组导出，并未直接调用 loadV3PlanPorts(root) 或真实运行入口，未调用冻结历史观察闭包，未核验全部运行原件或运行计划。结合原 CLI 失败发生在 assembleV3RuntimePorts/runCapabilityV3 之前，以及本次完整停止态摘要及审核匹配、运行证据目录不存在，支持原 V3 从未实际附着且未登记运行意图的判断；不能将当前观察外推为首次异常唯一根因或完整运行隔离通过。E-316 诊断缺口仍开放，E-314 实际自检仍待验收。

本轮维护者同意继续，现提出经独立审查的单次恢复调用，仅限原独占 Windows Docker Desktop、相同固定 V3 容器及原始证据无变化、无并发 Docker 操作。须由维护者另行明确确认此次恢复（亲自执行原唯一确认参数即为独立操作确认），不得自动重试。保持原已验收运行入口及所有门禁，原件、冻结历史、宿主/镜像、完整名册/计划、停止态及空日志须由脚本同次复验，再独占留存运行意图、重复核验后才可能进行唯一一次实际附着。若任何门禁、附着或回执审核失败或超时，一律保留现场，不再次调用、不直接 start/stop/rm、不重建或重复创建、不补造或移除证据；另行只读评审。若成功，按原固定成功帧及全部准入字段审核，不提前进入 PostgreSQL。

本轮仅核对维护者实际日志与远端源码、追加文档并提出恢复边界；不修改运行代码、测试、配置、依赖、镜像、固定摘要或安全门禁。错误复盘全文已获取但未完成逐段审阅，不进行代码修改；未在协作环境执行正式 Vite+、中文、共享配置、Markdown 检查或真实 Docker/数据库，不重复要求已通过的 52 项专项。PR #308 保持 Draft、Assignee adui-dev，不合并，不改变既定路线。

### 2026-12-15 · A9-07c3b2 V3 实际附着后退出静态配置拒绝与保全取证

维护者 Windows 从 `a6159901` 快进至 `ef830602` 后，按 §11.8.182 实际执行唯一一次恢复调用，返回“可信采集原生能力 V3 运行核验失败：退出静态配置漂移；外部诊断已脱敏；保留现场，禁止重试、删除或直接启动”，退出码 1，未输出成功 JSON。

实际 runtime-v3 Blob `4ec87f02622496cf38b1a6134369624301a52ffa` 中，只有通过前置原件/历史/宿主/停止态复验、独占意图、唯一附着、附着观察留存、CLI 退出 0、10000ms 门禁、精确 stdout 成功帧及空 stderr，且首次退出态的 exited/ExitCode=0/无 OOM 或其他状态异常、纳秒时长与停止态固定策略审核后，才进入该错误分支。它在独立退出日志、退出 HostConfig 完整比较、末次宿主及原件复验与运行回执留存之前拒绝。上述为源码控制流推断，不是直接读取 Windows 留存原件。原运行意图已消费，禁止再执行原入口。

本次 E-317：reviewExit 将 Id、Name、Image、ImageManifestDescriptor、Created、Path、Args、RestartCount、Config、Mounts、NetworkSettings 整体严格比较，未报告首个差异键；原启动前完整 inspect 只在进程内保留，停止态与运行意图仅保留其锁定 SHA-256，无法直接恢复逐字段原件。E-314、E-316 保持开放；不能把附着协议通过当作运行成功回执。

核对固定实机引擎的 Moby 源码提交 `54cd494d0b39abfc7a958fcc876f706271f8b909`：[container_operations.go](https://github.com/moby/moby/blob/54cd494d0b39abfc7a958fcc876f706271f8b909/daemon/container_operations.go#L362-L425) 创建默认空 EndpointSettings；[network.go](https://github.com/moby/moby/blob/54cd494d0b39abfc7a958fcc876f706271f8b909/daemon/network.go#L1140-L1163) 建立端点时填充 NetworkID；[cleanOperationalData](https://github.com/moby/moby/blob/54cd494d0b39abfc7a958fcc876f706271f8b909/daemon/container_operations.go#L643-L656) 与 [releaseNetwork](https://github.com/moby/moby/blob/54cd494d0b39abfc7a958fcc876f706271f8b909/daemon/container_operations.go#L1000-L1040) 清理运行端点和地址但不清空 NetworkID；[inspect.go](https://github.com/moby/moby/blob/54cd494d0b39abfc7a958fcc876f706271f8b909/daemon/inspect.go#L149-L169) 输出该网络投影。该生命周期变化是有源码依据的具体候选，不是本机差异已证实。启动还会建立固定容器网络路径（[container_operations_unix.go](https://github.com/moby/moby/blob/54cd494d0b39abfc7a958fcc876f706271f8b909/daemon/container_operations_unix.go#L578-L591)、[BuildHostnameFile](https://github.com/moby/moby/blob/54cd494d0b39abfc7a958fcc876f706271f8b909/daemon/container/container_unix.go#L47-L55)）；cgroup v2 的 OomKillDisable false→null 是原入口已存在的有条件兼容，不是本次静态配置失败分支。

下一项仅限同一独占 Windows Docker Desktop 的固定有限只读观察：核验停止态原件、运行意图与附着观察精确字节，确认无运行成功回执，读取固定 V3 退出状态与独立日志，复核固定策略，观察固定引擎及 none 网络。仅在固定引擎与唯一空 none 端点等谓词满足时，在内存枚举至多 32 个由已知生命周期字段组成的启动前候选（NetworkID 清空、三项与固定容器 ID 绑定的生成路径清空、OOM null→false，以及已审核的 State 时间/状态复位）；候选必须精确命中原锁定完整 inspect SHA-256 且原停止态审核通过，才报告命中的字段。禁止写出候选或将其称为直接保存的启动前原件；不匹配则保持未知，不能放宽 Config/Mounts/网络/宿主门禁。末次复读目录、证据和退出 inspect，任何漂移拒绝。当前仅有限诊断，不重复原末次完整历史/宿主审核，不生成运行回执或准入。独立日志读取可能涉及 Docker 日志驱动内部行为，不是绝对零内部副作用。

本轮只追加文档与独立临时诊断验证，不修改运行源码、测试入口、配置、依赖、镜像及既有绑定，不操作真实 Docker/数据库，不放宽原门禁。错误复盘全文已获取但未完成逐段审阅，不进行仓库运行代码修改；正式 Vite+、中文、共享配置、Markdown 门禁未重跑。E-314、E-316、E-317 均开放。PR #308 保持 Draft、Assignee adui-dev，不合并、不改变路线。

### 2026-12-15 · A9-07c3b2 V3 实际内核成功证据与独立事后审核

维护者 Windows 快进至 `f66fe670cc1b4469cacfc273059a49d502a82d21`，实际执行 §11.8.183 只读诊断，退出码 0。报告 diagnosticOnly=true、runtimeSelftestPassed=false、runtimeReceiptPresent=false、executionAuthorized=false、databaseAccessed=false、productionAdmitted=false；attach.cliExitCode=0、cliError=false、elapsedMs=1507、protocolMatched=true、stdoutBytes=387、stdoutSha256=`sha256:46aed227de13d93f2d909423a197d22b7c6edf8e19761523c43b9d51f869b117`、stderrBytes=0；attach.observationSha256=`sha256:a71c8d551503f18a8fb5eb886ba8f0ebd8c29fbdae5d2f9047f33231dad58212`。容器 exited、running=false、ExitCode=0、OOMKilled=false；startedAt=`2026-12-15T09:46:22.402666611Z`、finishedAt=`2026-12-15T09:46:22.896643639Z`、durationMs=494、exitedInspectSha256=`sha256:79fd0021908f125fc369160d0c468338c7083b1791fc5936980c8e857645f9bd`。fixedEngineMatched、exitPolicyMatched、independentLogMatched、noneOnly、networkIdPresent、networkIdMatchesNone、noActiveEndpoint、preStartDigestMatched、staticDriftExplainedByNetworkId、stable 均为 true，oomKillDisable=null，32 候选唯一命中。协作环境从维护者日志复算 726 字节附着记录 SHA-256（紧凑 JSON 加 LF），与实际摘要一致；时长 493977028ns，向上取整 494ms。完整诊断 JSON 加 LF 的复算 SHA-256=`sha256:e675c1217d14d1af0bea79c459fcf3d5ccc4ec2d53e9b58b90d73a54016a63cc`（1330 字节）。这些复算基于日志，不冒充直接读取 Windows 原件。

实际唯一命中的启动前候选包含 NetworkSettings.Networks.none.NetworkID、HostsPath、HostnamePath、ResolvConfPath、HostConfig.OomKillDisable 五项逆向变化，连同已审核 State 生命周期变化精确匹配原启动前完整摘要 `sha256:93a226d27d9e0a600597bc773a36ba41630a5c897a8b1d7bdcaaa6afd86a21ed`，并通过原停止态策略。只有 NetworkID 位于原静态键列表并引起本次拒绝；三条生成路径不在该列表，OOM false→null 在原 HostConfig 比较之前尚未执行且已有固定引擎条件兼容。原生程序成功帧与独立日志实证已通过，E-317 根因确认但原比较源码尚未修正；E-314 内核能力实证取得但完整运行审核未结束，E-316 首次端口装配异常原因仍未知。

现进入一次独立事后审核，不再次执行原自检。使用原只读端口与现有审核导出，绑定本次实际附着与退出摘要、原始四元组、原停止态回执和独占运行两文件名册；对固定退出态按本次唯一证实的五字段及 State 进行确定性内存逆向重建，匹配启动前完整 SHA-256 并执行原审核。检查固定引擎及 none 网络身份、无活动端点，独立日志精确匹配；再次审核 V3 六原件、C/配方、归档与 ELF、完整归档回执，复用原冻结 V1/V2 历史及宿主镜像安全选项、专用名册审核，重建并匹配原完整计划 SHA-256；前后原件身份、名册和字节、退出态及日志稳定性全部通过才输出独立事后证据审核状态。原 WeakMap 登记、一次性意图与保留回执接口不作接管、不绕过，原件不写入；不把本次独立复验冒称原同进程末次审核曾执行，不生成或补造原 runtime-receipt.json。

本轮仅更新文档及一次性只读操作命令，不修改正式 MJS/C、测试入口、镜像、依赖、配置或既有绑定，不操作真实 Docker/数据库，不放宽门禁。AI_MISTAKES.md 全文已获取但未完成逐段审阅，正式运行源码修正仍待满足前置规范；全仓 Vite+、中文、配置及文档门禁未重新运行。即使独立审核通过，也必须保留原失败记录及原运行目录，原 runtimeSelftestPassed=false、originalRuntimeReceiptPresent=false、运行隔离/执行/数据库/生产准入为 false；先独立审查并获维护者接受恢复证据路径，再按既定路线进入下一阶段。E-314/E-316/E-317 未正式关闭；PR #308 保持 Draft、Assignee adui-dev，不合并，不改变路线。
